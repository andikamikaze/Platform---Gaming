/*
 * Online Snake: host-authoritative realtime duel. The host steps the grid
 * simulation with a seeded RNG and broadcasts snapshots; guests render the
 * latest snapshot and send direction input. Transport is the WebRTC mesh, the
 * lobby stays on Firestore.
 *
 * The whole simulation state is plain JSON, so a snapshot fully describes the
 * match and a late guest catches up from the next one.
 */
import { RealtimeSession, type MeshLike, type SeatInput } from "../../core/rooms/realtime-session";
import {
  DIR_VECTORS,
  DIRS,
  OPPOSITE,
  START_LEN,
  type Dir,
  type SnakeBoardState,
  type SnakeLevelDef,
  canStep,
  generateArena,
  spawnFood,
  spawnFor,
  spawnSides,
  tickDelay,
} from "./logic";
import { levelConfig } from "./levels";
import type { SnakeSession } from "./session";

/** Snake is a two-snake duel, so a room seats exactly two players. */
export const ONLINE_SEATS = 2;
export const ONLINE_COUNTDOWN_MS = 3000;
export const ONLINE_TARGET_FOOD = 15;

export type SnakeOnlineInput = { type: "dir"; dir: Dir } | { type: "noop" };
export const NO_INPUT: SnakeOnlineInput = { type: "noop" };

/** JSON-safe authoritative match state. `seed` is the host's RNG cursor. */
export interface SnakeOnlineState {
  size: number;
  walls: number[];
  wrap: boolean;
  snakes: [number[], number[]];
  alive: [boolean, boolean];
  dirs: [Dir, Dir];
  pending: [Dir[], Dir[]];
  food: number;
  scores: [number, number];
  target: number;
  tick: number;
  countMs: number;
  accumulator: number;
  seed: number;
  over: boolean;
  winner: number | null;
}

const ONLINE_LEVEL = levelConfig(1);
const ONLINE_RULES: Pick<SnakeLevelDef, "speed" | "mods"> = { speed: "normal", mods: [] };
const ONLINE_SEED = 0x5a4e;

/** One mulberry32 step with the state kept in the snapshot (no Math.random). */
function nextRandom(seed: number): { seed: number; value: number } {
  const state = (seed + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { seed: state, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

export function createOnlineState(seed = ONLINE_SEED): SnakeOnlineState {
  const sides = spawnSides(ONLINE_LEVEL, true);
  const arena = generateArena(ONLINE_LEVEL, sides);
  const snakes: [number[], number[]] = [[], []];
  const dirs: [Dir, Dir] = ["R", "L"];
  for (const seat of [0, 1] as const) {
    const spawn = spawnFor(arena.size, sides[seat] ?? 0);
    const vector = DIR_VECTORS[spawn.dir];
    const body: number[] = [];
    for (let i = 0; i < START_LEN; i += 1) {
      body.push((spawn.y - vector[1] * i) * arena.size + (spawn.x - vector[0] * i));
    }
    snakes[seat] = body;
    dirs[seat] = spawn.dir;
  }
  const first = nextRandom((seed ^ 0x51ed270b) >>> 0);
  const food = spawnFood(arena.size, new Set(arena.walls), snakes, () => first.value);
  return {
    size: arena.size,
    walls: [...arena.walls],
    wrap: arena.wrap,
    snakes,
    alive: [true, true],
    dirs,
    pending: [[], []],
    food,
    scores: [0, 0],
    target: START_LEN + ONLINE_TARGET_FOOD,
    tick: 0,
    countMs: ONLINE_COUNTDOWN_MS,
    accumulator: 0,
    seed: first.seed,
    over: false,
    winner: null,
  };
}

export function isSnakeOnlineInput(value: unknown): value is SnakeOnlineInput {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record.type === "noop") return true;
  if (record.type !== "dir") return false;
  return isDir(record.dir);
}

function isDir(value: unknown): value is Dir {
  return typeof value === "string" && (DIRS as readonly string[]).includes(value);
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "number");
}

function isDirArray(value: unknown): value is Dir[] {
  return Array.isArray(value) && value.every(isDir);
}

function isPair<T>(value: unknown, check: (entry: unknown) => entry is T): value is [T, T] {
  return Array.isArray(value) && value.length === 2 && check(value[0]) && check(value[1]);
}

function isOnlineState(value: unknown): value is SnakeOnlineState {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.size === "number" &&
    Array.isArray(record.walls) &&
    record.walls.every((wall) => typeof wall === "number") &&
    typeof record.wrap === "boolean" &&
    isPair(record.snakes, isNumberArray) &&
    isPair(record.alive, (entry): entry is boolean => typeof entry === "boolean") &&
    isPair(record.dirs, isDir) &&
    isPair(record.pending, isDirArray) &&
    typeof record.food === "number" &&
    isPair(record.scores, (entry): entry is number => typeof entry === "number") &&
    typeof record.target === "number" &&
    typeof record.tick === "number" &&
    typeof record.countMs === "number" &&
    typeof record.accumulator === "number" &&
    typeof record.seed === "number" &&
    typeof record.over === "boolean" &&
    (record.winner === null || typeof record.winner === "number")
  );
}

function cloneState(state: SnakeOnlineState): SnakeOnlineState {
  return {
    size: state.size,
    walls: [...state.walls],
    wrap: state.wrap,
    snakes: [[...state.snakes[0]], [...state.snakes[1]]],
    alive: [state.alive[0], state.alive[1]],
    dirs: [state.dirs[0], state.dirs[1]],
    pending: [[...state.pending[0]], [...state.pending[1]]],
    food: state.food,
    scores: [state.scores[0], state.scores[1]],
    target: state.target,
    tick: state.tick,
    countMs: state.countMs,
    accumulator: state.accumulator,
    seed: state.seed,
    over: state.over,
    winner: state.winner,
  };
}

export function serializeOnlineState(state: SnakeOnlineState): unknown {
  return cloneState(state);
}

/** Malformed snapshots fall back to a fresh deterministic state. */
export function deserializeOnlineState(data: unknown): SnakeOnlineState {
  return isOnlineState(data) ? cloneState(data) : createOnlineState();
}

function boardOf(state: SnakeOnlineState): SnakeBoardState {
  return {
    size: state.size,
    walls: new Set(state.walls),
    wrap: state.wrap,
    snakes: state.snakes,
    alive: state.alive,
    dirs: state.dirs,
    food: state.food,
  };
}

function delayFor(state: SnakeOnlineState): number {
  const eaten = state.snakes[0].length + state.snakes[1].length - START_LEN * ONLINE_SEATS;
  return tickDelay(ONLINE_RULES, Math.max(0, eaten));
}

function nextFood(state: SnakeOnlineState): void {
  const next = nextRandom(state.seed);
  state.seed = next.seed;
  state.food = spawnFood(state.size, new Set(state.walls), state.snakes, () => next.value);
}

function queueDirection(state: SnakeOnlineState, seat: 0 | 1, dir: Dir): void {
  if (!state.alive[seat] || state.snakes[seat].length === 0) return;
  const queue = state.pending[seat];
  const last = queue.length > 0 ? (queue[queue.length - 1] ?? state.dirs[seat]) : state.dirs[seat];
  if (dir === last || dir === OPPOSITE[last]) return;
  if (queue.length < 2) queue.push(dir);
}

function finish(state: SnakeOnlineState, winner: number): void {
  state.over = true;
  state.winner = winner;
}

/** One grid move, reusing the legacy canStep() rules. Mutates the clone. */
function tickOnline(state: SnakeOnlineState): void {
  state.tick += 1;
  for (const seat of [0, 1] as const) {
    if (!state.alive[seat] || state.snakes[seat].length === 0) continue;
    const pick = state.pending[seat].shift();
    if (pick && pick !== OPPOSITE[state.dirs[seat]]) state.dirs[seat] = pick;
    const rivalWillMove = seat === 0 && state.alive[1];
    const check = canStep(boardOf(state), seat, state.dirs[seat], rivalWillMove, false);
    if (check.die) {
      state.alive[seat] = false;
      continue;
    }
    const head = check.ni ?? state.snakes[seat][0] ?? 0;
    state.snakes[seat].unshift(head);
    if (check.eat) {
      state.scores[seat] += 10;
      nextFood(state);
    } else {
      state.snakes[seat].pop();
    }
    if (state.snakes[seat].length >= state.target) {
      finish(state, seat);
      return;
    }
  }

  const [alive0, alive1] = state.alive;
  const length0 = state.snakes[0].length;
  const length1 = state.snakes[1].length;
  if (!alive0 && !alive1) {
    finish(
      state,
      length0 > length1
        ? 0
        : length1 > length0
          ? 1
          : state.scores[0] > state.scores[1]
            ? 0
            : state.scores[1] > state.scores[0]
              ? 1
              : -1,
    );
    return;
  }
  if (!alive0) {
    finish(state, 1);
    return;
  }
  if (!alive1) {
    finish(state, 0);
    return;
  }
  if (state.food < 0) {
    finish(state, length0 > length1 ? 0 : length1 > length0 ? 1 : -1);
  }
}

/**
 * Fixed-step simulation entry: buffers inputs, runs the countdown and advances
 * whole grid moves on the host's clock. Never mutates the incoming state.
 */
export function stepOnline(
  state: SnakeOnlineState,
  inputs: readonly SeatInput<SnakeOnlineInput>[],
  dtMs: number,
): SnakeOnlineState {
  if (state.over || dtMs <= 0) return state;
  const next = cloneState(state);
  for (const entry of inputs) {
    const seat = entry.seat;
    if (seat !== 0 && seat !== 1) continue;
    const input = entry.input;
    if (!isSnakeOnlineInput(input) || input.type !== "dir") continue;
    queueDirection(next, seat, input.dir);
  }

  if (next.countMs > 0) {
    next.countMs = Math.max(0, next.countMs - dtMs);
    if (next.countMs > 0) return next;
    next.accumulator = 0;
  }

  next.accumulator += dtMs;
  let guard = 0;
  while (!next.over && guard < 8 && next.accumulator >= delayFor(next)) {
    next.accumulator -= delayFor(next);
    guard += 1;
    tickOnline(next);
  }
  return next;
}

export class SnakeOnline {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: MeshLike & { start?: () => Promise<void>; close?: () => void };
  private readonly session: SnakeSession;
  private readonly loop: RealtimeSession<SnakeOnlineState, SnakeOnlineInput>;
  private lastSent: Dir | null = null;

  constructor(
    session: SnakeSession,
    mesh: MeshLike & { start?: () => Promise<void>; close?: () => void },
    seat: 0 | 1,
    isHost: boolean,
    code: string,
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;

    this.loop = new RealtimeSession<SnakeOnlineState, SnakeOnlineInput>({
      transport: mesh,
      isHost,
      seat,
      createState: () => createOnlineState(),
      step: stepOnline,
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: (state) => this.session.applyOnlineState(state),
      stepMs: 16,
      snapshotEveryMs: 100,
    });
  }

  start(): void {
    this.loop.start();
    this.session.applyOnlineState(this.loop.state);
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  /** Sends only when the requested direction changes, to keep the channel light. */
  sendLocalInput(dir: Dir): void {
    if (dir === this.lastSent) return;
    this.lastSent = dir;
    this.loop.sendInput({ type: "dir", dir });
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}
