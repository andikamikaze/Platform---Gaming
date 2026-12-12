/*
 * Online City Take Over: host-authoritative realtime conquest duel.
 *
 * The match is continuous - troops travel every tick and cities produce
 * troops per second - so per-tick traffic uses the WebRTC mesh through
 * RealtimeSession: the host applies both seats' intents, steps the
 * simulation with the seeded RNG and broadcasts snapshots; guests render the
 * latest snapshot and send intents. The Firestore room stays the lobby only.
 *
 * All state is plain JSON and every rule reuses `logic.ts`. No Math.random:
 * the map layout and first-move roll come from the seeded mulberry32 used by
 * `newGame()`; stepping with `withAI = false` never touches the RNG again.
 */
import { RealtimeSession, type MeshLike, type SeatInput } from "../../core/rooms/realtime-session";
import {
  type CityAiConfig,
  type CityLevelData,
  type CityNode,
  type CityObjective,
  type FloatingText,
  type GameState,
  type Troop,
  newGame,
  recruit,
  sendTroop,
  stepGame,
  upgradeCity,
} from "./logic";
import { levelDataFor } from "./levels";

/** City Take Over is a 1v1 duel, so a room seats exactly two players. */
export const ONLINE_SEATS = 2;
/** Fallback seed when a caller does not derive one from the room code. */
export const ONLINE_SEED = 0x0c17a5;

export type OnlineCityInput =
  | { type: "send"; from: number; to: number; frac: number }
  | { type: "recruit"; index: number }
  | { type: "upgrade"; index: number }
  | { type: "noop" };

export const NO_INPUT: OnlineCityInput = { type: "noop" };

/** JSON-safe authoritative match state. `game` is the shared logic state. */
export interface OnlineCityState {
  game: GameState;
  /** Fixed steps applied so far; snapshots carry it for ordering/diagnostics. */
  tick: number;
}

/** Deterministic per-room seed, so no Math.random is needed online. */
export function seedFromCode(code: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < code.length; i += 1) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function createOnlineState(
  level: CityLevelData = levelDataFor(1),
  seed = ONLINE_SEED,
): OnlineCityState {
  const game = newGame(seed, level);
  // Both seats are human: no bot, no boost asymmetry, no AI timer.
  game.aiOn = false;
  game.aiT = 0;
  game.boost = 1;
  return { game, tick: 0 };
}

export function isOnlineCityInput(value: unknown): value is OnlineCityInput {
  if (!isRecord(value)) return false;
  switch (value.type) {
    case "noop":
      return true;
    case "send":
      return (
        Number.isInteger(value.from) &&
        Number.isInteger(value.to) &&
        isFiniteNumber(value.frac)
      );
    case "recruit":
    case "upgrade":
      return Number.isInteger(value.index);
    default:
      return false;
  }
}

export function cloneOnlineState(state: OnlineCityState): OnlineCityState {
  return { game: cloneGameState(state.game), tick: state.tick };
}

export function serializeOnlineState(state: OnlineCityState): unknown {
  return cloneOnlineState(state);
}

/** Malformed snapshots fall back to a fresh deterministic state. */
export function deserializeOnlineState(data: unknown): OnlineCityState {
  return isOnlineCityState(data) ? cloneOnlineState(data) : createOnlineState();
}

/**
 * Applies one seat intent without advancing the clock. Pure: invalid seats,
 * malformed payloads and finished matches return the same state unchanged.
 */
export function applyOnlineInput(
  state: OnlineCityState,
  seat: number,
  input: OnlineCityInput,
): OnlineCityState {
  if (state.game.over) return state;
  if (seat !== 0 && seat !== 1) return state;
  if (!isOnlineCityInput(input)) return state;
  const next = cloneOnlineState(state);
  applyInput(next.game, seat, input);
  return next;
}

/**
 * One fixed step: apply both seats' buffered intents, then advance the shared
 * simulation. Never mutates the incoming state, so the host can keep the old
 * snapshot while the next one is being computed.
 */
export function stepOnline(
  state: OnlineCityState,
  inputs: readonly SeatInput<OnlineCityInput>[],
  dtMs: number,
): OnlineCityState {
  if (state.game.over || dtMs <= 0) return state;
  let next = state;
  for (const entry of inputs) next = applyOnlineInput(next, entry.seat, entry.input);
  const stepped = cloneOnlineState(next);
  stepGame(stepped.game, dtMs / 1000, false);
  stepped.tick += 1;
  return stepped;
}

/** Bridges the realtime loop to one room seat. */
export interface CityOnlineOptions {
  seat: 0 | 1;
  isHost: boolean;
  code: string;
  /** Campaign level used by the host for the online map. */
  levelIndex?: number;
  onState?: (state: OnlineCityState) => void;
  /** Injected clock for deterministic tests. */
  now?: () => number;
}

export class CityOnline {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: MeshLike & { start?: () => Promise<void>; close?: () => void };
  private readonly onState: (state: OnlineCityState) => void;
  private readonly loop: RealtimeSession<OnlineCityState, OnlineCityInput>;

  constructor(
    mesh: MeshLike & { start?: () => Promise<void>; close?: () => void },
    options: CityOnlineOptions,
  ) {
    this.mesh = mesh;
    this.seat = options.seat;
    this.isHost = options.isHost;
    this.code = options.code;
    this.onState = options.onState ?? (() => {});
    const level = levelDataFor(Math.max(1, Math.floor(options.levelIndex ?? 1)));
    const seed = seedFromCode(options.code);

    this.loop = new RealtimeSession<OnlineCityState, OnlineCityInput>({
      transport: mesh,
      isHost: options.isHost,
      seat: options.seat,
      createState: () => createOnlineState(level, seed),
      step: stepOnline,
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: (state) => this.onState(state),
      stepMs: 16,
      snapshotEveryMs: 100,
      now: options.now,
    });
  }

  get state(): OnlineCityState {
    return this.loop.state;
  }

  start(): void {
    this.loop.start();
    this.onState(this.loop.state);
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  sendLocalInput(input: OnlineCityInput): void {
    if (input.type === "noop") return;
    this.loop.sendInput(input);
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}

function applyInput(game: GameState, side: number, input: OnlineCityInput): void {
  if (input.type === "send") {
    sendTroop(game, side, input.from, input.to, input.frac);
  } else if (input.type === "recruit") {
    recruit(game, side, input.index);
  } else if (input.type === "upgrade") {
    upgradeCity(game, side, input.index);
  }
}

function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    b: state.b.map((city) => ({ ...city })),
    troops: state.troops.map((troop) => ({ ...troop })),
    fx: state.fx.map((fx) => ({ ...fx })),
    aiCfg: { ...state.aiCfg },
    objective: { ...state.objective },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isArrayOf<T>(value: unknown, guard: (entry: unknown) => entry is T): value is T[] {
  return Array.isArray(value) && value.every((entry) => guard(entry));
}

function isCityNode(value: unknown): value is CityNode {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.s) &&
    isFiniteNumber(value.owner) &&
    isFiniteNumber(value.u) &&
    isFiniteNumber(value.rc)
  );
}

function isTroop(value: unknown): value is Troop {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.id) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.from) &&
    isFiniteNumber(value.to) &&
    isFiniteNumber(value.owner) &&
    isFiniteNumber(value.n) &&
    isFiniteNumber(value.dx) &&
    isFiniteNumber(value.dy) &&
    isFiniteNumber(value.left) &&
    isFiniteNumber(value.dist) &&
    (value.done === undefined || typeof value.done === "boolean")
  );
}

function isFloatingText(value: unknown): value is FloatingText {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    typeof value.txt === "string" &&
    typeof value.c === "string" &&
    isFiniteNumber(value.born)
  );
}

function isAiConfig(value: unknown): value is CityAiConfig {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.d) &&
    isFiniteNumber(value.j) &&
    isFiniteNumber(value.a) &&
    isFiniteNumber(value.ub) &&
    isFiniteNumber(value.sm)
  );
}

function isObjective(value: unknown): value is CityObjective {
  return isRecord(value) && value.type === "conquer_all";
}

function isGameState(value: unknown): value is GameState {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.seed) &&
    isFiniteNumber(value.rs) &&
    isFiniteNumber(value.t) &&
    typeof value.over === "boolean" &&
    isFiniteNumber(value.winner) &&
    isFiniteNumber(value.first) &&
    isArrayOf(value.b, isCityNode) &&
    isArrayOf(value.troops, isTroop) &&
    isArrayOf(value.fx, isFloatingText) &&
    isFiniteNumber(value.nextId) &&
    isFiniteNumber(value.aiT) &&
    typeof value.aiOn === "boolean" &&
    isFiniteNumber(value.boost) &&
    isFiniteNumber(value.levelNum) &&
    typeof value.levelName === "string" &&
    isAiConfig(value.aiCfg) &&
    isObjective(value.objective) &&
    typeof value.endless === "boolean"
  );
}

function isOnlineCityState(value: unknown): value is OnlineCityState {
  return isRecord(value) && isFiniteNumber(value.tick) && isGameState(value.game);
}
