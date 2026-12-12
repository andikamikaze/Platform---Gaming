/*
 * Online Pool: host-authoritative 8-ball duel over the realtime mesh.
 *
 * Only the host runs the physics: it applies both seats' shot inputs to the
 * fixed H_STEP simulation and broadcasts JSON snapshots. Guests send a shot
 * (aim angle + power) and render the latest snapshot, so no cross-device
 * determinism is required. The lobby stays on Firestore; the mesh carries
 * ticks only.
 */
import { RealtimeSession, type MeshLike, type SeatInput } from "../../core/rooms/realtime-session";
import {
  BR,
  FOUL_MAX,
  H,
  H_STEP,
  POCKETS,
  PR,
  SPEED_MIN,
  SPEED_RANGE,
  W,
  WALL,
  allStopped,
  clamp,
  groupOfSeat,
  inGroup,
  physicsStep,
  r2,
  rackFallback,
  type Ball,
  type Group,
} from "./logic";

/** Pool is a two-player duel, so a room seats exactly two players. */
export const ONLINE_SEATS = 2;
export const ONLINE_SEED = 0x8ba11;
/** Physics steps a single shot may run before it is force-settled. */
const SHOT_STEP_CAP = 3600;

/** One shot from a seat: aim direction in radians plus 0..1 power. */
export interface PoolOnlineInput {
  angle: number;
  power: number;
}

export type PoolOnlinePhase = "aim" | "shooting" | "over";

/**
 * JSON-safe authoritative match state. `seed` is the host's RNG cursor (cue
 * respawn only); `potted` buffers the current shot until settle.
 */
export interface PoolOnlineState {
  balls: Ball[];
  turn: 0 | 1;
  groups: [Group, Group];
  /** Every ball potted so far, in order. */
  pocketed: number[];
  fouls: [number, number];
  /** Group balls left on the table per seat. */
  remaining: [number, number];
  tick: number;
  phase: PoolOnlinePhase;
  accumulator: number;
  /** Balls potted by the shot in flight, merged into `pocketed` on settle. */
  potted: number[];
  seed: number;
  over: boolean;
  winner: number | null;
  reason: string;
}

function countGroup(balls: readonly Ball[], group: Group): number {
  return balls.filter((ball) => inGroup(ball.n, group)).length;
}

/** One mulberry32 step with the cursor kept in the state (no Math.random). */
function nextRandom(seed: number): { seed: number; value: number } {
  const state = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { seed: state >>> 0, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

/** Classic triangle rack; seat 0 plays solids and seat 1 plays stripes. */
export function createOnlineState(seed = ONLINE_SEED): PoolOnlineState {
  const rack = rackFallback([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 8]);
  const balls: Ball[] = rack.map((ball) => ({
    n: ball.n,
    x: r2(ball.x),
    y: r2(ball.y),
    vx: 0,
    vy: 0,
  }));
  const groups: [Group, Group] = [groupOfSeat(0), groupOfSeat(1)];
  return {
    balls,
    turn: 0,
    groups,
    pocketed: [],
    fouls: [0, 0],
    remaining: [countGroup(balls, groups[0]), countGroup(balls, groups[1])],
    tick: 0,
    phase: "aim",
    accumulator: 0,
    potted: [],
    seed: seed >>> 0,
    over: false,
    winner: null,
    reason: "",
  };
}

export function isPoolOnlineInput(value: unknown): value is PoolOnlineInput {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.angle === "number" &&
    Number.isFinite(record.angle) &&
    typeof record.power === "number" &&
    Number.isFinite(record.power)
  );
}

function isBall(value: unknown): value is Ball {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.n === "number" &&
    Number.isInteger(record.n) &&
    record.n >= 0 &&
    record.n <= 15 &&
    typeof record.x === "number" &&
    Number.isFinite(record.x) &&
    typeof record.y === "number" &&
    Number.isFinite(record.y) &&
    typeof record.vx === "number" &&
    Number.isFinite(record.vx) &&
    typeof record.vy === "number" &&
    Number.isFinite(record.vy)
  );
}

function isNumberPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "number" &&
    Number.isFinite(value[0]) &&
    typeof value[1] === "number" &&
    Number.isFinite(value[1])
  );
}

function isGroup(value: unknown): value is Group {
  return value === "solids" || value === "stripes";
}

function isGroupPair(value: unknown): value is [Group, Group] {
  return Array.isArray(value) && value.length === 2 && isGroup(value[0]) && isGroup(value[1]);
}

function isNumberList(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((entry) => typeof entry === "number" && Number.isInteger(entry) && entry >= 0 && entry <= 15)
  );
}

function isOnlineState(value: unknown): value is PoolOnlineState {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    Array.isArray(record.balls) &&
    record.balls.every(isBall) &&
    (record.turn === 0 || record.turn === 1) &&
    isGroupPair(record.groups) &&
    isNumberList(record.pocketed) &&
    isNumberPair(record.fouls) &&
    isNumberPair(record.remaining) &&
    typeof record.tick === "number" &&
    Number.isFinite(record.tick) &&
    (record.phase === "aim" || record.phase === "shooting" || record.phase === "over") &&
    typeof record.accumulator === "number" &&
    Number.isFinite(record.accumulator) &&
    isNumberList(record.potted) &&
    typeof record.seed === "number" &&
    Number.isFinite(record.seed) &&
    typeof record.over === "boolean" &&
    (record.winner === null || typeof record.winner === "number") &&
    typeof record.reason === "string"
  );
}

function cloneState(state: PoolOnlineState): PoolOnlineState {
  return {
    balls: state.balls.map((ball) => ({
      n: ball.n,
      x: ball.x,
      y: ball.y,
      vx: ball.vx,
      vy: ball.vy,
    })),
    turn: state.turn,
    groups: [state.groups[0], state.groups[1]],
    pocketed: [...state.pocketed],
    fouls: [state.fouls[0], state.fouls[1]],
    remaining: [state.remaining[0], state.remaining[1]],
    tick: state.tick,
    phase: state.phase,
    accumulator: state.accumulator,
    potted: [...state.potted],
    seed: state.seed,
    over: state.over,
    winner: state.winner,
    reason: state.reason,
  };
}

export function serializeOnlineState(state: PoolOnlineState): unknown {
  return cloneState(state);
}

/** Malformed snapshots fall back to a fresh deterministic rack. */
export function deserializeOnlineState(data: unknown): PoolOnlineState {
  return isOnlineState(data) ? cloneState(data) : createOnlineState();
}

/** Puts the cue back on the table after a scratch, using the seeded RNG only. */
function respawnCue(list: Ball[], seed: number): number {
  let cursor = seed;
  let x = 120;
  let y = H / 2;
  let guard = 0;
  const free = (px: number, py: number): boolean =>
    list.every((ball) => (ball.x - px) ** 2 + (ball.y - py) ** 2 > (2 * BR + 4) ** 2) &&
    POCKETS.every((pocket) => (pocket.x - px) ** 2 + (pocket.y - py) ** 2 > (PR + BR + 6) ** 2);
  while (!free(x, y) && guard < 300) {
    guard += 1;
    const rx = nextRandom(cursor);
    cursor = rx.seed;
    const ry = nextRandom(cursor);
    cursor = ry.seed;
    x = WALL + BR + 6 + rx.value * (W / 2 - WALL);
    y = WALL + BR + 6 + ry.value * (H - 2 * WALL - 12);
  }
  list.push({ n: 0, x: r2(x), y: r2(y), vx: 0, vy: 0 });
  return cursor;
}

function shoot(state: PoolOnlineState, seat: 0 | 1, input: PoolOnlineInput): void {
  const cue = state.balls.find((ball) => ball.n === 0);
  if (!cue) return;
  const power = clamp(input.power, 0.05, 1);
  const speed = SPEED_MIN + power * SPEED_RANGE;
  cue.vx = Math.cos(input.angle) * speed;
  cue.vy = Math.sin(input.angle) * speed;
  state.turn = seat;
  state.phase = "shooting";
  state.accumulator = 0;
  state.potted = [];
  state.reason = "";
}

/** Resolves the finished shot: groups, fouls, turn and the 8-ball outcome. */
function settle(state: PoolOnlineState): void {
  const by = state.turn;
  const potted = state.potted.slice();
  state.potted = [];
  state.pocketed.push(...potted);

  const cuePotted = potted.includes(0);
  const eight = potted.includes(8);
  const group = state.groups[by];
  const own = potted.filter((n) => n !== 0 && n !== 8 && inGroup(n, group)).length;
  const leftOwn = countGroup(state.balls, group);

  let foul = false;
  let reason = "";
  if (cuePotted) {
    foul = true;
    reason = "Scratch!";
    state.seed = respawnCue(state.balls, state.seed);
  }
  if (foul) state.fouls[by] = Math.min(FOUL_MAX, state.fouls[by] + 1);

  let winner: number | null = null;
  if (eight) {
    if (leftOwn > 0) {
      winner = 1 - by;
      reason = "8-ball potted too early.";
    } else if (cuePotted) {
      winner = 1 - by;
      reason = "Scratch on the 8-ball.";
    } else {
      winner = by;
      reason = `Player ${by + 1} cleared the table.`;
    }
  }
  if (winner === null && state.fouls[by] >= FOUL_MAX) {
    winner = 1 - by;
    reason = `${FOUL_MAX} fouls - rack lost.`;
  }

  if (winner !== null) {
    state.over = true;
    state.winner = winner;
    state.phase = "over";
    state.reason = reason;
  } else {
    state.phase = "aim";
    state.turn = own > 0 && !foul ? by : ((1 - by) as 0 | 1);
    if (!reason) {
      reason = own > 0 ? `${own} ball${own === 1 ? "" : "s"} potted.` : "No ball potted.";
    }
    state.reason = reason;
  }
  state.remaining = [
    countGroup(state.balls, state.groups[0]),
    countGroup(state.balls, state.groups[1]),
  ];
}

/**
 * Fixed-step simulation entry: applies the current seat's shot, then runs the
 * shared H_STEP physics until every ball stops. Never mutates the input state.
 */
export function stepOnline(
  state: PoolOnlineState,
  inputs: readonly SeatInput<PoolOnlineInput>[],
  dtMs: number,
): PoolOnlineState {
  if (state.over || dtMs <= 0) return state;
  const next = cloneState(state);

  if (next.phase === "aim") {
    for (const entry of inputs) {
      if (entry.seat !== next.turn) continue;
      if (!isPoolOnlineInput(entry.input)) continue;
      shoot(next, entry.seat, entry.input);
      break;
    }
  }

  if (next.phase === "shooting") {
    const stepMs = H_STEP * 1000;
    next.accumulator += dtMs;
    let guard = 0;
    while (next.phase === "shooting" && next.accumulator >= stepMs && guard < SHOT_STEP_CAP) {
      next.accumulator -= stepMs;
      next.tick += 1;
      guard += 1;
      next.balls = physicsStep(next.balls, H_STEP, next.potted);
      if (allStopped(next.balls) || guard >= SHOT_STEP_CAP) settle(next);
    }
  }
  return next;
}

/** Realtime loop wrapper: host steps and broadcasts, guest sends shots. */
export class PoolOnline {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: MeshLike & { start?: () => Promise<void>; close?: () => void };
  private readonly loop: RealtimeSession<PoolOnlineState, PoolOnlineInput>;

  constructor(
    mesh: MeshLike & { start?: () => Promise<void>; close?: () => void },
    seat: 0 | 1,
    isHost: boolean,
    code: string,
  ) {
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;
    this.loop = new RealtimeSession<PoolOnlineState, PoolOnlineInput>({
      transport: mesh,
      isHost,
      seat,
      createState: () => createOnlineState(),
      step: stepOnline,
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: () => {
        /* The scene pulls the latest state each frame. */
      },
      stepMs: 16,
      snapshotEveryMs: 100,
    });
  }

  get state(): PoolOnlineState {
    return this.loop.state;
  }

  start(): void {
    this.loop.start();
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  sendLocalInput(input: PoolOnlineInput): void {
    this.loop.sendInput(input);
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}
