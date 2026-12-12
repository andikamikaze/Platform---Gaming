/*
 * Online Tennis: host-authoritative realtime duel. The host steps the match
 * with a fixed timestep and broadcasts JSON snapshots; guests only send inputs
 * and render the latest snapshot. Transport is the WebRTC mesh, the lobby
 * stays on Firestore.
 *
 * Only the host ever runs stepOnline(), so the seeded RNG cursor in the state
 * is the single source of randomness (never Math.random).
 */
import { RealtimeSession, type MeshLike, type SeatInput } from "../../core/rooms/realtime-session";
import {
  C,
  HARD,
  PSPEED,
  REACH,
  SWING_T,
  TOSS_T,
  clamp,
  hitBall,
  inServiceBox,
  isIn,
  scorePoint,
  serveBall,
  sideOf,
  stepBall,
  type Ball,
  type BallKind,
  type HitKind,
  type Seat,
  type ShotMod,
} from "./logic";
import type { MatchPhase, ServePlan, TennisSession } from "./session";

/** Fixed simulation step, matching RealtimeSession's default. */
export const ONLINE_STEP_MS = 16;
/** Snapshot cadence over the mesh. */
export const ONLINE_SNAPSHOT_MS = 100;
/** Games needed to win an online set. */
export const ONLINE_TARGET_GAMES = 4;
export const ONLINE_SEED = 0x7e22;

export interface TennisOnlinePlayer {
  x: number;
  y: number;
  /** Continuous movement intent, kept until the seat changes it. */
  dx: number;
  dy: number;
  /** Last aim requested by the seat, -1..1. */
  aim: number;
  swingT: number;
  swingDir: 1 | -1;
  shot: string;
}

/** Per-seat input: move, aim, swing or serve. */
export type TennisOnlineInput =
  | { type: "move"; dx: number; dy: number }
  | { type: "aim"; aim: number }
  | { type: "swing"; mod: ShotMod }
  | { type: "serve"; power: number; aim: number };

/** JSON-safe authoritative match state. `seed` is the host's RNG cursor. */
export interface TennisOnlineState {
  ball: Ball | null;
  ballKind: BallKind;
  players: [TennisOnlinePlayer, TennisOnlinePlayer];
  pts: [number, number];
  games: [number, number];
  server: Seat;
  serveNum: 1 | 2;
  boxLeft: boolean;
  phase: MatchPhase;
  plan: ServePlan | null;
  tossT: number;
  waitT: number;
  lastHitter: Seat | -1;
  bounces: number;
  serveFlight: boolean;
  hits: number;
  target: number;
  tick: number;
  over: boolean;
  winner: Seat | -1;
  seed: number;
  t: number;
}

/** One mulberry32 step with the cursor kept in the snapshot (no Math.random). */
function nextRandom(seed: number): { seed: number; value: number } {
  const state = (seed + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { seed: state, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

function opponent(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

function makePlayer(y: number): TennisOnlinePlayer {
  return { x: C.cx, y, dx: 0, dy: 0, aim: 0, swingT: 0, swingDir: 1, shot: "" };
}

export function createOnlineState(seed = ONLINE_SEED): TennisOnlineState {
  const draw = nextRandom(seed);
  const server: Seat = draw.value < 0.5 ? 0 : 1;
  const state: TennisOnlineState = {
    ball: null,
    ballKind: "serve",
    players: [makePlayer(660), makePlayer(140)],
    pts: [0, 0],
    games: [0, 0],
    server,
    serveNum: 1,
    boxLeft: true,
    phase: "serve",
    plan: null,
    tossT: 0,
    waitT: 0,
    lastHitter: -1,
    bounces: 0,
    serveFlight: false,
    hits: 0,
    target: ONLINE_TARGET_GAMES,
    tick: 0,
    over: false,
    winner: -1,
    seed: draw.seed,
    t: 0,
  };
  placeServe(state);
  return state;
}

function clonePlayer(player: TennisOnlinePlayer): TennisOnlinePlayer {
  return {
    x: player.x,
    y: player.y,
    dx: player.dx,
    dy: player.dy,
    aim: player.aim,
    swingT: player.swingT,
    swingDir: player.swingDir,
    shot: player.shot,
  };
}

export function cloneOnlineState(state: TennisOnlineState): TennisOnlineState {
  return {
    ball: state.ball ? { ...state.ball } : null,
    ballKind: state.ballKind,
    players: [clonePlayer(state.players[0]), clonePlayer(state.players[1])],
    pts: [state.pts[0], state.pts[1]],
    games: [state.games[0], state.games[1]],
    server: state.server,
    serveNum: state.serveNum,
    boxLeft: state.boxLeft,
    phase: state.phase,
    plan: state.plan ? { ...state.plan } : null,
    tossT: state.tossT,
    waitT: state.waitT,
    lastHitter: state.lastHitter,
    bounces: state.bounces,
    serveFlight: state.serveFlight,
    hits: state.hits,
    target: state.target,
    tick: state.tick,
    over: state.over,
    winner: state.winner,
    seed: state.seed,
    t: state.t,
  };
}

export function serializeOnlineState(state: TennisOnlineState): unknown {
  return cloneOnlineState(state);
}

/** Malformed snapshots fall back to a fresh deterministic state. */
export function deserializeOnlineState(data: unknown): TennisOnlineState {
  return isOnlineState(data) ? cloneOnlineState(data) : createOnlineState();
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isSeat(value: unknown): value is Seat {
  return value === 0 || value === 1;
}

function isPair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && isFiniteNumber(value[0]) && isFiniteNumber(value[1]);
}

function isBall(value: unknown): value is Ball {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    isFiniteNumber(record.x) &&
    isFiniteNumber(record.y) &&
    isFiniteNumber(record.z) &&
    isFiniteNumber(record.vx) &&
    isFiniteNumber(record.vy) &&
    isFiniteNumber(record.vz)
  );
}

function isBallKind(value: unknown): value is BallKind {
  return value === "serve" || value === "drive" || value === "smash" || value === "lob" || value === "drop";
}

function isPhase(value: unknown): value is MatchPhase {
  return value === "serve" || value === "toss" || value === "rally" || value === "point" || value === "over";
}

function isOnlinePlayer(value: unknown): value is TennisOnlinePlayer {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    isFiniteNumber(record.x) &&
    isFiniteNumber(record.y) &&
    isFiniteNumber(record.dx) &&
    isFiniteNumber(record.dy) &&
    isFiniteNumber(record.aim) &&
    isFiniteNumber(record.swingT) &&
    (record.swingDir === 1 || record.swingDir === -1) &&
    typeof record.shot === "string"
  );
}

function isServePlan(value: unknown): value is ServePlan {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return isFiniteNumber(record.p) && isFiniteNumber(record.aim) && isFiniteNumber(record.noiseX);
}

function isOnlineState(value: unknown): value is TennisOnlineState {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    (record.ball === null || isBall(record.ball)) &&
    isBallKind(record.ballKind) &&
    Array.isArray(record.players) &&
    record.players.length === 2 &&
    isOnlinePlayer(record.players[0]) &&
    isOnlinePlayer(record.players[1]) &&
    isPair(record.pts) &&
    isPair(record.games) &&
    isSeat(record.server) &&
    (record.serveNum === 1 || record.serveNum === 2) &&
    typeof record.boxLeft === "boolean" &&
    isPhase(record.phase) &&
    (record.plan === null || isServePlan(record.plan)) &&
    isFiniteNumber(record.tossT) &&
    isFiniteNumber(record.waitT) &&
    (record.lastHitter === -1 || isSeat(record.lastHitter)) &&
    isFiniteNumber(record.bounces) &&
    typeof record.serveFlight === "boolean" &&
    isFiniteNumber(record.hits) &&
    isFiniteNumber(record.target) &&
    isFiniteNumber(record.tick) &&
    typeof record.over === "boolean" &&
    (record.winner === -1 || isSeat(record.winner)) &&
    isFiniteNumber(record.seed) &&
    isFiniteNumber(record.t)
  );
}

export function isOnlineInput(value: unknown): value is TennisOnlineInput {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  switch (record.type) {
    case "move":
      return isFiniteNumber(record.dx) && isFiniteNumber(record.dy);
    case "aim":
      return isFiniteNumber(record.aim);
    case "swing":
      return record.mod === null || record.mod === "lob" || record.mod === "drop";
    case "serve":
      return isFiniteNumber(record.power) && isFiniteNumber(record.aim);
    default:
      return false;
  }
}

function lastSeat(state: TennisOnlineState): Seat | null {
  return state.lastHitter === 0 || state.lastHitter === 1 ? state.lastHitter : null;
}

function placeServe(state: TennisOnlineState): void {
  const even = (state.pts[0] + state.pts[1]) % 2 === 0;
  state.boxLeft = state.server === 0 ? even : !even;
  state.phase = "serve";
  state.ball = null;
  state.lastHitter = -1;
  state.bounces = 0;
  state.serveFlight = false;
  state.hits = 0;
  state.plan = null;
  state.tossT = 0;
  const srv = state.server;
  const recv = opponent(srv);
  const sp = state.players[srv];
  const rp = state.players[recv];
  sp.x = C.cx + (state.boxLeft ? 26 : -26);
  sp.y = srv === 0 ? C.y1 - 30 : C.y0 + 30;
  rp.x = state.boxLeft ? (C.x0 + C.cx) / 2 : (C.cx + C.x1) / 2;
  rp.y = recv === 0 ? 690 : 120;
  for (const player of state.players) {
    player.swingT = 0;
    player.swingDir = 1;
    player.shot = "";
  }
}

function movePlayer(state: TennisOnlineState, seat: Seat, dt: number): void {
  if ((state.phase === "serve" || state.phase === "toss") && state.server === seat) return;
  const player = state.players[seat];
  const length = Math.hypot(player.dx, player.dy);
  if (length > 0.01) {
    const scale = length > 1 ? 1 / length : 1;
    player.x += player.dx * scale * PSPEED * dt;
    player.y += player.dy * scale * PSPEED * dt;
  }
  player.x = clamp(player.x, C.x0 - 34, C.x1 + 34);
  player.y =
    seat === 0
      ? clamp(player.y, C.netY + 18, C.y1 + 30)
      : clamp(player.y, C.y0 - 30, C.netY - 18);
}

function startServe(state: TennisOnlineState, seat: Seat, power: number, aim: number): void {
  if (state.phase !== "serve" || state.server !== seat) return;
  const draw = nextRandom(state.seed);
  state.seed = draw.seed;
  const p = clamp(power, 0, 1);
  const noiseX = p > 0.85 ? (draw.value - 0.5) * 2 * (p - 0.85) * 260 : 0;
  state.plan = { p, aim: clamp(aim, -1, 1), noiseX };
  state.phase = "toss";
  state.tossT = TOSS_T;
  const player = state.players[seat];
  player.swingT = SWING_T;
  player.swingDir = 1;
  player.shot = "serve";
}

function launchServe(state: TennisOnlineState): void {
  const plan = state.plan;
  if (!plan) return;
  const srv = state.server;
  state.ball = serveBall(srv, plan.p, plan.aim, state.boxLeft, plan.noiseX);
  state.phase = "rally";
  state.serveFlight = true;
  state.bounces = 0;
  state.lastHitter = srv;
  state.hits = 1;
  state.ballKind = "serve";
  const player = state.players[srv];
  player.swingT = SWING_T;
  player.swingDir = 1;
  player.shot = "serve";
  state.plan = null;
}

function trySwing(state: TennisOnlineState, seat: Seat, mod: ShotMod): void {
  const ball = state.ball;
  if (state.phase !== "rally" || !ball) return;
  if (state.lastHitter === seat) return;
  if (state.serveFlight && state.bounces === 0) return;
  const player = state.players[seat];
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const onSide = seat === 0 ? ball.y > C.netY - 10 : ball.y < C.netY + 10;
  player.swingT = SWING_T;
  player.swingDir = dx >= 0 ? 1 : -1;
  if (dx * dx + dy * dy > REACH * REACH || ball.z > 62 || !onSide) {
    player.shot = "whiff";
    return;
  }
  const aim = clamp(player.aim === 0 ? dx / 40 : player.aim, -1, 1);
  let kind: HitKind = "drive";
  if (ball.z >= 44) kind = "smash";
  else if (mod === "lob") kind = "lob";
  else if (mod === "drop") kind = "drop";
  else if (ball.z < 10) kind = "lob";
  const quality = clamp(1.15 - Math.abs(ball.z - 26) / 30, 0.2, 1);
  state.ball = hitBall(ball.x, ball.y, ball.z, seat, aim, quality, kind);
  state.lastHitter = seat;
  state.bounces = 0;
  state.serveFlight = false;
  state.hits += 1;
  state.ballKind = kind;
  player.shot = kind;
  if (state.hits > 60) {
    state.serveNum = 1;
    placeServe(state);
  }
}

function fault(state: TennisOnlineState): void {
  if (state.serveNum === 1) {
    state.serveNum = 2;
    placeServe(state);
  } else {
    pointTo(state, opponent(state.server));
  }
}

function pointTo(state: TennisOnlineState, winner: Seat): void {
  state.phase = "point";
  state.waitT = 1.15;
  state.serveFlight = false;
  const result = scorePoint(
    { pts: state.pts, games: state.games, server: state.server },
    winner,
    state.target,
  );
  state.pts = result.g.pts;
  state.games = result.g.games;
  state.server = result.g.server;
  if (result.setWin >= 0) {
    state.winner = result.setWin as Seat;
    state.over = true;
    state.phase = "over";
  }
}

function handleBounce(state: TennisOnlineState, bx: number, by: number): void {
  const last = lastSeat(state);
  if (last === null) return;
  const bounceSide = sideOf(by);
  if (state.serveFlight && state.bounces === 0) {
    const receiver = opponent(state.server);
    if (bounceSide !== receiver || !inServiceBox(bx, by, receiver, state.boxLeft)) fault(state);
    else {
      state.serveFlight = false;
      state.bounces = 1;
    }
  } else if (bounceSide === last) {
    pointTo(state, opponent(last));
  } else if (state.bounces >= 1) {
    pointTo(state, last);
  } else if (!isIn(bx, by)) {
    pointTo(state, opponent(last));
  } else {
    state.bounces = 1;
  }
}

function advanceBall(state: TennisOnlineState, dt: number): void {
  const ball = state.ball;
  if (!ball) return;
  const step = stepBall(ball, dt, HARD);
  state.ball = step.b;
  if (step.netHit) {
    const last = lastSeat(state);
    if (state.serveFlight && state.bounces === 0) fault(state);
    else if (last !== null) pointTo(state, opponent(last));
    return;
  }
  if (step.bounced) {
    handleBounce(state, step.bx, step.by);
    if (state.phase !== "rally") return;
  }
  const next = state.ball;
  if (next && (next.x < -90 || next.x > C.W + 90 || next.y < -90 || next.y > C.H + 90)) {
    const last = lastSeat(state);
    if (last === null) return;
    if (state.bounces >= 1) pointTo(state, last);
    else pointTo(state, opponent(last));
  }
}

function applyInputs(
  state: TennisOnlineState,
  inputs: readonly SeatInput<TennisOnlineInput>[],
): void {
  for (const entry of inputs) {
    if (entry.seat !== 0 && entry.seat !== 1) continue;
    const seat = entry.seat;
    const input = entry.input;
    if (!isOnlineInput(input)) continue;
    if (input.type === "move") {
      const player = state.players[seat];
      player.dx = clamp(input.dx, -1, 1);
      player.dy = clamp(input.dy, -1, 1);
    } else if (input.type === "aim") {
      state.players[seat].aim = clamp(input.aim, -1, 1);
    } else if (input.type === "swing") {
      trySwing(state, seat, input.mod);
    } else {
      startServe(state, seat, input.power, input.aim);
    }
  }
}

/**
 * Fixed-step simulation entry. Host only: never mutates the incoming state and
 * never touches Math.random (all randomness comes from the seeded cursor).
 */
export function stepOnline(
  state: TennisOnlineState,
  inputs: readonly SeatInput<TennisOnlineInput>[],
  dtMs: number,
): TennisOnlineState {
  if (state.over || dtMs <= 0) return state;
  const next = cloneOnlineState(state);
  next.tick += 1;
  const dt = Math.min(dtMs, 50) / 1000;
  next.t += dt;
  applyInputs(next, inputs);
  for (const player of next.players) player.swingT = Math.max(0, player.swingT - dt);
  for (const seat of [0, 1] as const) movePlayer(next, seat, dt);

  if (next.phase === "toss") {
    next.tossT -= dt;
    if (next.tossT <= 0) launchServe(next);
  } else if (next.phase === "rally" && next.ball) {
    advanceBall(next, dt);
  } else if (next.phase === "point") {
    next.waitT -= dt;
    if (next.waitT <= 0) {
      next.serveNum = 1;
      placeServe(next);
    }
  }
  return next;
}

function quantize(value: number): number {
  return Math.round(clamp(value, -1, 1) * 20) / 20;
}

export class TennisOnline {
  readonly seat: Seat;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: MeshLike & { start?: () => Promise<void>; close?: () => void };
  private readonly session: TennisSession;
  private readonly loop: RealtimeSession<TennisOnlineState, TennisOnlineInput>;
  private lastMove: { dx: number; dy: number } | null = null;
  private lastAim = Number.NaN;

  constructor(
    session: TennisSession,
    mesh: MeshLike & { start?: () => Promise<void>; close?: () => void },
    seat: Seat,
    isHost: boolean,
    code: string,
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;

    this.loop = new RealtimeSession<TennisOnlineState, TennisOnlineInput>({
      transport: mesh,
      isHost,
      seat,
      createState: () => createOnlineState(),
      step: stepOnline,
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: (state) => this.session.applyOnlineState(state),
      stepMs: ONLINE_STEP_MS,
      snapshotEveryMs: ONLINE_SNAPSHOT_MS,
    });
  }

  get state(): TennisOnlineState {
    return this.loop.state;
  }

  start(): void {
    this.loop.start();
    this.session.applyOnlineState(this.loop.state);
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
    if (this.isHost) this.session.applyOnlineState(this.loop.state);
  }

  /** Streams movement and aim only when they change, to keep the channel light. */
  sendLocalInput(dx: number, dy: number, aim: number): void {
    const mx = quantize(dx);
    const my = quantize(dy);
    if (!this.lastMove || this.lastMove.dx !== mx || this.lastMove.dy !== my) {
      this.lastMove = { dx: mx, dy: my };
      this.loop.sendInput({ type: "move", dx: mx, dy: my });
    }
    this.sendAim(aim);
  }

  /** Serve when it is our turn, otherwise swing at the ball. */
  pressAction(mod: ShotMod, aim: number): void {
    const state = this.loop.state;
    if (state.phase === "serve" && state.server === this.seat) {
      this.loop.sendInput({ type: "serve", power: 0.65, aim: clamp(aim, -1, 1) });
      return;
    }
    if (state.phase === "rally") this.loop.sendInput({ type: "swing", mod });
  }

  releaseAction(aim: number): void {
    this.sendAim(aim);
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }

  private sendAim(aim: number): void {
    const value = quantize(aim);
    if (value === this.lastAim) return;
    this.lastAim = value;
    this.loop.sendInput({ type: "aim", aim: value });
  }
}
