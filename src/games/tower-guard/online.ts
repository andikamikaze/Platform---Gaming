/*
 * Online Tower Guard: host-authoritative realtime room play.
 *
 * The match is continuous - enemies walk every tick, towers fire on cooldowns
 * and waves spawn over time - so per-tick traffic runs over the WebRTC mesh
 * (createRoomMesh + RealtimeSession) instead of the Firestore RoomContext.
 * Firestore only keeps the lobby; the host owns the seeded RNG and the
 * simulation, guests send build/sell/ready intents and render snapshots.
 *
 * Both seats are human: they share the gate's lives (co-op defense) while each
 * keeps its own kill gold (friendly duel score), exactly as logic.ts already
 * models seat 0 / seat 1.
 */
import {
  RealtimeSession,
  type MeshLike,
  type SeatInput,
} from "../../core/rooms/realtime-session";
import {
  COLS,
  ROWS,
  TOWER_KEYS,
  applyAction,
  newMatch,
  stepSim,
  waveCleared,
  waveIsCleared,
  type Cheats,
  type Coord,
  type Enemy,
  type MatchState,
  type Seat,
  type Shot,
  type Tower,
  type TowerGuardAction,
  type TowerType,
} from "./logic";
import { levelData } from "./levels";
import type { TowerGuardSession } from "./session";

/** Tower Guard seats exactly two players, like the legacy duel. */
export const ONLINE_SEATS = 2;
/** 40ms matches the offline SIM_STEP_MS so online and solo waves feel the same. */
export const ONLINE_STEP_MS = 40;
export const ONLINE_SNAPSHOT_MS = 100;
export const ONLINE_DEFAULT_LEVEL = 1;

/** JSON-safe authoritative state. `match` is the full logic.ts match. */
export interface TowerGuardOnlineState {
  tick: number;
  match: MatchState;
}

/** Fresh room match. newMatch() is seeded (mulberry32), never Math.random. */
export function createOnlineState(levelIndex = ONLINE_DEFAULT_LEVEL): TowerGuardOnlineState {
  const index = Math.max(1, Math.floor(Number(levelIndex) || ONLINE_DEFAULT_LEVEL));
  return { tick: 0, match: newMatch(levelData(index), index) };
}

export function isSeat(value: unknown): value is Seat {
  return value === 0 || value === 1;
}

function isTowerType(value: unknown): value is TowerType {
  return typeof value === "string" && (TOWER_KEYS as readonly string[]).includes(value);
}

function isCell(value: unknown, max: number): value is number {
  return (
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value < max
  );
}

/**
 * Wire-safe intents. Cheats stay offline: a room never lets one seat buff or
 * skip the shared match.
 */
export function isOnlineAction(value: unknown): value is TowerGuardAction {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  switch (record.type) {
    case "build":
      return isTowerType(record.t) && isCell(record.c, COLS) && isCell(record.r, ROWS);
    case "sell":
      return typeof record.id === "number" && Number.isInteger(record.id) && record.id > 0;
    case "ready":
    case "shuffle":
      return true;
    default:
      return false;
  }
}

function cloneMatch(state: MatchState): MatchState {
  return {
    ...state,
    gold: [state.gold[0], state.gold[1]],
    earned: [state.earned[0], state.earned[1]],
    ready: [state.ready[0], state.ready[1]],
    cheats: { ...state.cheats },
    towers: state.towers.map((tower) => ({ ...tower })),
    enemies: state.enemies.map((enemy) => ({ ...enemy })),
    shots: state.shots.map((shot) => ({ ...shot })),
    waypoints: state.waypoints.map(([c, r]) => [c, r] as Coord),
  };
}

/** Applies one validated intent for a seat without mutating the input state. */
export function applyOnlineAction(
  state: TowerGuardOnlineState,
  seat: number,
  action: unknown,
): TowerGuardOnlineState {
  if (!isSeat(seat) || !isOnlineAction(action) || state.match.over) return state;
  const match = cloneMatch(state.match);
  applyAction(match, action, seat);
  return { tick: state.tick, match };
}

/**
 * One fixed host tick: apply every queued intent, then advance the wave
 * simulation and settle a cleared wave. Pure: the incoming state is untouched.
 */
export function stepOnline(
  state: TowerGuardOnlineState,
  inputs: readonly SeatInput<TowerGuardAction>[],
  dtMs: number,
): TowerGuardOnlineState {
  if (state.match.over) return state;
  if (!Number.isFinite(dtMs) || dtMs <= 0) return state;
  let match = cloneMatch(state.match);
  for (const entry of inputs) {
    if (!isSeat(entry.seat) || !isOnlineAction(entry.input)) continue;
    applyAction(match, entry.input, entry.seat);
  }
  if (!match.over && match.phase === "wave") {
    match = stepSim(match, Math.min(dtMs, 100));
    if (waveIsCleared(match)) waveCleared(match);
  }
  return { tick: state.tick + 1, match };
}

/* ------------------------------ serialisation ------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPair<T>(value: unknown, check: (entry: unknown) => entry is T): value is [T, T] {
  return Array.isArray(value) && value.length === 2 && check(value[0]) && check(value[1]);
}

function isArrayOf<T>(value: unknown, check: (entry: unknown) => entry is T): value is T[] {
  return Array.isArray(value) && value.every(check);
}

function isCoord(value: unknown): value is Coord {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    isFiniteNumber(value[0]) &&
    isFiniteNumber(value[1])
  );
}

function isTower(value: unknown): value is Tower {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.id) &&
    isCell(value.c, COLS) &&
    isCell(value.r, ROWS) &&
    isTowerType(value.type) &&
    isSeat(value.owner) &&
    isFiniteNumber(value.cd)
  );
}

function isEnemy(value: unknown): value is Enemy {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.id) &&
    isFiniteNumber(value.d) &&
    isFiniteNumber(value.hp) &&
    isFiniteNumber(value.maxHp) &&
    isFiniteNumber(value.speed) &&
    isFiniteNumber(value.gold) &&
    (value.kind === "grunt" || value.kind === "runner" || value.kind === "tank") &&
    isFiniteNumber(value.slowT) &&
    isFiniteNumber(value.hitBy)
  );
}

function isShot(value: unknown): value is Shot {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.x1) &&
    isFiniteNumber(value.y1) &&
    isFiniteNumber(value.x2) &&
    isFiniteNumber(value.y2) &&
    typeof value.color === "string"
  );
}

function isCheats(value: unknown): value is Cheats {
  if (!isRecord(value)) return false;
  return (
    typeof value.free === "boolean" &&
    typeof value.rapid === "boolean" &&
    typeof value.power === "boolean" &&
    typeof value.slow === "boolean"
  );
}

function isLevelData(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.id) &&
    typeof value.name === "string" &&
    isFiniteNumber(value.map) &&
    isFiniteNumber(value.startGold) &&
    isFiniteNumber(value.lives) &&
    Array.isArray(value.wavePlan)
  );
}

function isMatchState(value: unknown): value is MatchState {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.levelNum) &&
    typeof value.levelName === "string" &&
    isLevelData(value.level) &&
    typeof value.endless === "boolean" &&
    typeof value.mapName === "string" &&
    isArrayOf(value.waypoints, isCoord) &&
    (value.phase === "build" || value.phase === "wave") &&
    isFiniteNumber(value.wave) &&
    isFiniteNumber(value.waveCount) &&
    isFiniteNumber(value.spacingMs) &&
    isFiniteNumber(value.spawned) &&
    isFiniteNumber(value.spawnT) &&
    isPair(value.gold, isFiniteNumber) &&
    isPair(value.earned, isFiniteNumber) &&
    isFiniteNumber(value.lives) &&
    isFiniteNumber(value.maxLives) &&
    isFiniteNumber(value.startGold) &&
    isSeat(value.firstSeat) &&
    isSeat(value.turn) &&
    isPair(value.ready, (entry): entry is boolean => typeof entry === "boolean") &&
    isArrayOf(value.towers, isTower) &&
    isArrayOf(value.enemies, isEnemy) &&
    isArrayOf(value.shots, isShot) &&
    isFiniteNumber(value.nextTowerId) &&
    isCheats(value.cheats) &&
    typeof value.cheatsUsed === "boolean" &&
    typeof value.over === "boolean" &&
    typeof value.won === "boolean" &&
    isFiniteNumber(value.winner) &&
    isFiniteNumber(value.seed) &&
    typeof value.toast === "string"
  );
}

export function isOnlineState(value: unknown): value is TowerGuardOnlineState {
  if (!isRecord(value)) return false;
  return isFiniteNumber(value.tick) && value.tick >= 0 && isMatchState(value.match);
}

export function serializeOnlineState(state: TowerGuardOnlineState): unknown {
  return { tick: state.tick, match: cloneMatch(state.match) };
}

export function deserializeOnlineState(data: unknown): TowerGuardOnlineState {
  if (!isOnlineState(data)) throw new Error("Malformed Tower Guard online snapshot.");
  return { tick: data.tick, match: cloneMatch(data.match) };
}

/* -------------------------------- room loop -------------------------------- */

type OnlineMesh = MeshLike & { start?: () => Promise<void>; close?: () => void };

export interface TowerGuardOnlineOptions {
  levelIndex?: number;
}

/**
 * Wires one seat into a room: the host steps and broadcasts, the guest sends
 * intents and adopts snapshots. Mirrors the Pong/Snake online controllers.
 */
export class TowerGuardOnline {
  readonly seat: Seat;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: OnlineMesh;
  private readonly session: TowerGuardSession;
  private readonly loop: RealtimeSession<TowerGuardOnlineState, TowerGuardAction>;

  constructor(
    session: TowerGuardSession,
    mesh: OnlineMesh,
    seat: Seat,
    isHost: boolean,
    code: string,
    options: TowerGuardOnlineOptions = {},
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;

    this.loop = new RealtimeSession<TowerGuardOnlineState, TowerGuardAction>({
      transport: mesh,
      isHost,
      seat,
      createState: () => createOnlineState(options.levelIndex ?? ONLINE_DEFAULT_LEVEL),
      step: (state, inputs, dtMs) => {
        const next = stepOnline(state, inputs, dtMs);
        this.session.applyOnlineState(next.match, false);
        return next;
      },
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: (state) => {
        if (!isHost) this.session.applyOnlineState(state.match);
      },
      stepMs: ONLINE_STEP_MS,
      snapshotEveryMs: ONLINE_SNAPSHOT_MS,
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

  /** Queues a build/sell/ready intent; the host applies it on the next tick. */
  sendAction(action: TowerGuardAction): void {
    this.loop.sendInput(action);
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}
