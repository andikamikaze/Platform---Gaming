/*
 * Online Mini Soccer: host-authoritative realtime rooms.
 *
 * The host runs the fixed-step physics with a seeded RNG and broadcasts
 * snapshots; guests only send their seat input and render the latest
 * snapshot. The whole state is plain JSON, so a late guest catches up from
 * the next snapshot and no cross-device determinism is required.
 *
 * Seats map to outfield players: seat % 2 picks the team, floor(seat / 2)
 * picks the outfield slot. Two connected seats make it 1v1 (one outfield
 * each); four seats make it 2v2. Goalkeepers stay on the bot AI.
 */
import { RealtimeSession, type MeshLike, type SeatInput } from "../../core/rooms/realtime-session";
import {
  type HumanInput,
  type HumanSeat,
  type MatchMessage,
  type MatchPhase,
  type MatchState,
  type MessageTone,
  type PlayerState,
  type Role,
  type SoccerEvent,
  type TeamId,
  blankInput,
  clamp,
  createMatch,
  isDiffKey,
  simulate,
} from "./logic";
import type { MiniSoccerSession } from "./session";

export const ONLINE_MIN_SEATS = 2;
export const ONLINE_MAX_SEATS = 4;
export const ONLINE_SEED = 0x50cce4;
export const ONLINE_MATCH_SECONDS = 120;

/** MatchState without the RNG closure: everything here is JSON-safe. */
export type SoccerMatchData = Omit<MatchState, "random">;

/** JSON-safe authoritative match snapshot. `seed` is the host's RNG cursor. */
export interface SoccerOnlineState {
  match: SoccerMatchData;
  seed: number;
  tick: number;
  over: boolean;
  winner: number | null;
}

export type SoccerOnlineInput =
  | { type: "move"; x: number; y: number; aimX?: number; aimY?: number; hold?: boolean }
  | { type: "kick"; charge: number }
  | { type: "slide" }
  | { type: "noop" };

/** One mulberry32 step with the state kept in the snapshot (no Math.random). */
function nextRandom(seed: number): { seed: number; value: number } {
  const state = (seed + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { seed: state, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

function withoutRandom(match: MatchState): SoccerMatchData {
  const { random: _random, ...data } = match;
  void _random;
  return data;
}

function cloneMatch(match: SoccerMatchData): SoccerMatchData {
  return {
    ...match,
    players: match.players.map((player) => ({ ...player })),
    ball: { ...match.ball },
    score: [match.score[0], match.score[1]],
    msg: match.msg ? { ...match.msg } : null,
    level: match.level
      ? { ...match.level, obstacles: match.level.obstacles.map((obstacle) => ({ ...obstacle })) }
      : null,
    events: match.events.map((event) => ({ ...event })),
  };
}

function cloneState(state: SoccerOnlineState): SoccerOnlineState {
  return {
    match: cloneMatch(state.match),
    seed: state.seed,
    tick: state.tick,
    over: state.over,
    winner: state.winner,
  };
}

export function createOnlineState(
  seatCount = ONLINE_MIN_SEATS,
  seed = ONLINE_SEED,
): SoccerOnlineState {
  const seats = clamp(Math.round(seatCount), ONLINE_MIN_SEATS, ONLINE_MAX_SEATS);
  const teamSize = 1 + Math.ceil(seats / 2);
  let cursor = seed >>> 0;
  const random = (): number => {
    const roll = nextRandom(cursor);
    cursor = roll.seed;
    return roll.value;
  };
  const match = createMatch({
    type: "match",
    size: teamSize,
    diff: "normal",
    dur: ONLINE_MATCH_SECONDS,
    random,
  });
  return {
    match: withoutRandom(match),
    seed: cursor,
    tick: 0,
    over: false,
    winner: null,
  };
}

export function serializeOnlineState(state: SoccerOnlineState): unknown {
  return cloneState(state);
}

/** Malformed snapshots fall back to a fresh deterministic state. */
export function deserializeOnlineState(data: unknown): SoccerOnlineState {
  return isOnlineState(data) ? cloneState(data) : createOnlineState();
}

/* ------------------------------- validation ------------------------------ */

const PHASES: readonly MatchPhase[] = [
  "lobby",
  "toss",
  "kickoff",
  "play",
  "goal",
  "clear",
  "fail",
  "end",
];
const ROLES: readonly Role[] = ["gk", "def", "atk"];
const TONES: readonly MessageTone[] = ["ink", "blue", "red"];
const EVENT_TYPES: ReadonlyArray<SoccerEvent["type"]> = [
  "kick",
  "pass",
  "slide",
  "tackle",
  "goal",
  "clear",
  "fail",
  "end",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPairOfNumbers(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    isFiniteNumber(value[0]) &&
    isFiniteNumber(value[1])
  );
}

function isPlayer(value: unknown): value is PlayerState {
  if (!isRecord(value)) return false;
  return (
    (value.team === 0 || value.team === 1) &&
    typeof value.role === "string" &&
    (ROLES as readonly string[]).includes(value.role) &&
    isFiniteNumber(value.num) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.vx) &&
    isFiniteNumber(value.vy) &&
    isFiniteNumber(value.fx) &&
    isFiniteNumber(value.fy) &&
    isFiniteNumber(value.stun) &&
    isFiniteNumber(value.slide) &&
    isFiniteNumber(value.scd) &&
    isFiniteNumber(value.kcd) &&
    isFiniteNumber(value.charge)
  );
}

function isMessage(value: unknown): value is MatchMessage {
  return (
    isRecord(value) &&
    typeof value.text === "string" &&
    typeof value.tone === "string" &&
    (TONES as readonly string[]).includes(value.tone) &&
    isFiniteNumber(value.t)
  );
}

function isMatchData(value: unknown): value is SoccerMatchData {
  if (!isRecord(value)) return false;
  const ball = value.ball;
  const events = value.events;
  return (
    isFiniteNumber(value.v) &&
    (value.type === "match" || value.type === "level") &&
    typeof value.phase === "string" &&
    (PHASES as readonly string[]).includes(value.phase) &&
    isFiniteNumber(value.phaseT) &&
    isFiniteNumber(value.t) &&
    isFiniteNumber(value.dur) &&
    isFiniteNumber(value.size) &&
    isFiniteNumber(value.oppSize) &&
    typeof value.diff === "string" &&
    isDiffKey(value.diff) &&
    value.level === null &&
    isFiniteNumber(value.mouthHalf) &&
    Array.isArray(value.players) &&
    value.players.every(isPlayer) &&
    isRecord(ball) &&
    isFiniteNumber(ball.x) &&
    isFiniteNumber(ball.y) &&
    isFiniteNumber(ball.vx) &&
    isFiniteNumber(ball.vy) &&
    isFiniteNumber(value.owner) &&
    isFiniteNumber(value.lock) &&
    isPairOfNumbers(value.score) &&
    (value.kick === 0 || value.kick === 1) &&
    isFiniteNumber(value.ctrl) &&
    (value.msg === null || isMessage(value.msg)) &&
    (value.pend === null || value.pend === "clear") &&
    isFiniteNumber(value.seq) &&
    Array.isArray(events) &&
    events.every(
      (event) =>
        isRecord(event) &&
        typeof event.type === "string" &&
        (EVENT_TYPES as readonly string[]).includes(event.type),
    )
  );
}

function isOnlineState(value: unknown): value is SoccerOnlineState {
  if (!isRecord(value)) return false;
  return (
    isMatchData(value.match) &&
    isFiniteNumber(value.seed) &&
    isFiniteNumber(value.tick) &&
    typeof value.over === "boolean" &&
    (value.winner === null || isFiniteNumber(value.winner))
  );
}

export function isSoccerOnlineInput(value: unknown): value is SoccerOnlineInput {
  if (!isRecord(value)) return false;
  switch (value.type) {
    case "noop":
    case "slide":
      return true;
    case "move":
      return (
        isFiniteNumber(value.x) &&
        isFiniteNumber(value.y) &&
        (value.aimX === undefined || isFiniteNumber(value.aimX)) &&
        (value.aimY === undefined || isFiniteNumber(value.aimY)) &&
        (value.hold === undefined || typeof value.hold === "boolean")
      );
    case "kick":
      return isFiniteNumber(value.charge);
    default:
      return false;
  }
}

/* -------------------------------- seating -------------------------------- */

/** Player index controlled by a seat, or -1 when the seat has no outfield. */
export function seatPlayerIndex(match: SoccerMatchData, seat: number): number {
  if (!Number.isInteger(seat) || seat < 0 || seat >= ONLINE_MAX_SEATS) return -1;
  const team: TeamId = seat % 2 === 0 ? 0 : 1;
  const slot = Math.floor(seat / 2);
  const outfield: number[] = [];
  match.players.forEach((player, index) => {
    if (player.team === team && player.role !== "gk") outfield.push(index);
  });
  return outfield[slot] ?? -1;
}

/* --------------------------------- step ---------------------------------- */

/**
 * Fixed-step simulation entry, reused by the host loop. Merges every input
 * for a seat into one human control, ignores unknown seats and malformed
 * payloads, and advances the seeded RNG cursor stored in the state.
 */
export function stepOnline(
  state: SoccerOnlineState,
  inputs: readonly SeatInput<SoccerOnlineInput>[],
  dtMs: number,
): SoccerOnlineState {
  if (state.over || dtMs <= 0) return state;
  const next = cloneState(state);
  const controls = new Map<number, HumanInput>();
  const kicks = new Map<number, number>();

  for (const entry of inputs) {
    const input = entry.input;
    if (!isSoccerOnlineInput(input)) continue;
    const index = seatPlayerIndex(next.match, entry.seat);
    if (index < 0) continue;
    const human = controls.get(index) ?? blankInput();
    if (input.type === "move") {
      human.x = clamp(input.x, -1, 1);
      human.y = clamp(input.y, -1, 1);
      if (isFiniteNumber(input.aimX) && isFiniteNumber(input.aimY)) {
        human.ao = true;
        human.ax = input.aimX;
        human.ay = input.aimY;
      }
      if (input.hold) human.held = true;
    } else if (input.type === "kick") {
      human.rel = true;
      kicks.set(index, clamp(input.charge, 0, 1));
    } else if (input.type === "slide") {
      human.sl = true;
    }
    controls.set(index, human);
  }

  let cursor = next.seed;
  const random = (): number => {
    const roll = nextRandom(cursor);
    cursor = roll.seed;
    return roll.value;
  };
  const match: MatchState = { ...next.match, random };
  for (const [index, charge] of kicks) {
    const player = match.players[index];
    if (player) player.charge = charge;
  }
  const humans: HumanSeat[] = [];
  for (const [slot, inp] of controls) {
    const player = match.players[slot];
    if (player) humans.push({ team: player.team, slot, inp });
  }

  simulate(match, Math.min(100, dtMs) / 1000, humans, null);
  next.match = withoutRandom(match);
  next.seed = cursor;
  next.tick += 1;
  if (!next.over && match.phase === "end") {
    next.over = true;
    next.winner =
      match.score[0] > match.score[1] ? 0 : match.score[1] > match.score[0] ? 1 : null;
  }
  return next;
}

/* -------------------------------- session -------------------------------- */

interface SeatControl {
  move: SoccerOnlineInput;
  kick: number | null;
  slide: boolean;
}

export class MiniSoccerOnline {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: MeshLike & { start?: () => Promise<void>; close?: () => void };
  private readonly session: MiniSoccerSession;
  private readonly loop: RealtimeSession<SoccerOnlineState, SoccerOnlineInput>;
  private readonly controls = new Map<number, SeatControl>();
  private lastMove: string | null = null;

  constructor(
    session: MiniSoccerSession,
    mesh: MeshLike & { start?: () => Promise<void>; close?: () => void },
    seat: number,
    isHost: boolean,
    code: string,
    seatCount = ONLINE_MIN_SEATS,
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = clamp(Math.round(seat), 0, ONLINE_MAX_SEATS - 1);
    this.isHost = isHost;
    this.code = code;
    this.controls.set(this.seat, {
      move: { type: "move", x: 0, y: 0 },
      kick: null,
      slide: false,
    });

    this.loop = new RealtimeSession<SoccerOnlineState, SoccerOnlineInput>({
      transport: mesh,
      isHost,
      seat: this.seat,
      createState: () => createOnlineState(seatCount),
      step: (state, inputs, dtMs) => {
        for (const entry of inputs) this.absorb(entry.seat, entry.input);
        const next = stepOnline(state, this.pendingInputs(), dtMs);
        if (isHost) this.session.applyOnlineState(next.match);
        return next;
      },
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: (state) => {
        if (!isHost) this.session.applyOnlineState(state.match);
      },
      stepMs: 16,
      snapshotEveryMs: 100,
    });
  }

  start(): void {
    this.loop.start();
    this.session.applyOnlineState(this.loop.state.match);
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  /** Converts the local HumanInput into seat messages, sending only changes. */
  sendLocalInput(input: HumanInput): void {
    const move: SoccerOnlineInput = {
      type: "move",
      x: clamp(input.x, -1, 1),
      y: clamp(input.y, -1, 1),
      hold: input.held,
      ...(input.ao ? { aimX: input.ax, aimY: input.ay } : {}),
    };
    const key = JSON.stringify(move);
    if (key !== this.lastMove) {
      this.lastMove = key;
      this.loop.sendInput(move);
    }
    if (input.sl) this.loop.sendInput({ type: "slide" });
    if (input.rel) {
      const index = seatPlayerIndex(this.loop.state.match, this.seat);
      const charge = index >= 0 ? (this.loop.state.match.players[index]?.charge ?? 0) : 0;
      this.loop.sendInput({ type: "kick", charge });
    }
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }

  private absorb(seat: number, input: SoccerOnlineInput): void {
    const current = this.controls.get(seat) ?? {
      move: { type: "move", x: 0, y: 0 },
      kick: null,
      slide: false,
    };
    if (input.type === "move") {
      current.move = input;
    } else if (input.type === "kick") {
      current.kick = clamp(input.charge, 0, 1);
    } else if (input.type === "slide") {
      current.slide = true;
    }
    this.controls.set(seat, current);
  }

  private pendingInputs(): SeatInput<SoccerOnlineInput>[] {
    const pending: SeatInput<SoccerOnlineInput>[] = [];
    for (const [seat, control] of this.controls) {
      pending.push({ seat, input: control.move });
      if (control.kick !== null) {
        pending.push({ seat, input: { type: "kick", charge: control.kick } });
        control.kick = null;
      }
      if (control.slide) {
        pending.push({ seat, input: { type: "slide" } });
        control.slide = false;
      }
    }
    return pending;
  }
}
