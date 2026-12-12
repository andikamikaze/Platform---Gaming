/*
 * Online Alien Siege: host-authoritative realtime co-op defense.
 *
 * The match is continuous (a 30 Hz RTS simulation), so per-tick input and
 * snapshots ride the WebRTC mesh through RealtimeSession; the Firestore room
 * is only the lobby. The host owns the seeded RNG and the single GameState,
 * applies both seats' PlayerActions and broadcasts JSON snapshots. Guests send
 * actions and render the latest snapshot; they never step the simulation.
 */
import { RealtimeSession, type MeshLike, type SeatInput } from "../../core/rooms/realtime-session";
import {
  type AlienSiegeConfig,
  type Entity,
  type GameState,
  type PlayerAction,
  DEFS,
  MH,
  MW,
  N,
  STEP,
  TS,
  applyAction,
  coastMap,
  createGame,
  generateMap,
  mulberry,
  stepGame,
} from "./logic";
import { levelConfig } from "./levels";
import type { AlienSiegeSession } from "./session";

export type OnlineSeat = 0 | 1;

/** Rooms always play the first campaign level until the lobby carries a choice. */
export const ONLINE_LEVEL = 1;
export const ONLINE_STEP_MS = 16;
export const ONLINE_SNAPSHOT_MS = 100;

const STEP_MS = STEP * 1000;
const MAX_DT_MS = 50;
const MAX_STEPS = 4;

/** Actions a seat may send; "cheat" is deliberately absent. */
const ACTION_TYPES: ReadonlySet<string> = new Set([
  "build",
  "prod",
  "cq",
  "order",
  "unload",
  "rsch",
  "sell",
  "ai",
  "upg",
  "rally",
  "pri",
  "abil",
  "power",
  "ping",
  "chat",
  "give",
  "early",
]);

/* ---------------------------------- state --------------------------------- */

/**
 * Authoritative online state: the host simulates `game` in place and the
 * accumulator keeps the 30 Hz logic step aligned with the 16 ms mesh tick.
 */
export interface AlienOnlineState {
  accMs: number;
  game: GameState;
}

/** Two-player shared-base co-op: both seats command the same colony. */
export function onlineConfig(levelIndex = ONLINE_LEVEL): AlienSiegeConfig {
  const level = levelConfig(levelIndex);
  return {
    seed: level.seed,
    diff: level.diff,
    mission: level.mission,
    first: level.first,
    coop: true,
    base: "shared",
    slots: [0, 1],
    levelNum: levelIndex,
    levelDef: level,
  };
}

/** Fresh deterministic room state; host and guest build the same opening. */
export function createOnlineState(levelIndex = ONLINE_LEVEL): AlienOnlineState {
  return { accMs: 0, game: createGame(onlineConfig(levelIndex)) };
}

/* -------------------------------- validation ------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isSeat(value: unknown): value is OnlineSeat {
  return value === 0 || value === 1;
}

/** Shape-checks a wire action so malformed guest input cannot crash the host. */
export function isPlayerAction(value: unknown): value is PlayerAction {
  if (!isRecord(value)) return false;
  if (typeof value.t !== "string" || !ACTION_TYPES.has(value.t)) return false;
  for (const key of ["x", "y", "b", "i", "id", "v", "m", "n"] as const) {
    const field = value[key];
    if (field !== undefined && !isFiniteNumber(field)) return false;
  }
  for (const key of ["k", "u", "c", "p"] as const) {
    const field = value[key];
    if (field !== undefined && typeof field !== "string") return false;
  }
  if (value.ids !== undefined && (!Array.isArray(value.ids) || !value.ids.every(isFiniteNumber))) {
    return false;
  }
  if (value.o !== undefined) {
    const order = value.o;
    if (!isRecord(order) || typeof order.k !== "string") return false;
    for (const key of ["x", "y", "id", "ax", "ay"] as const) {
      const field = order[key];
      if (field !== undefined && !isFiniteNumber(field)) return false;
    }
  }
  return true;
}

function isEntity(value: unknown): value is Entity {
  if (!isRecord(value)) return false;
  if (typeof value.t !== "string" || !DEFS[value.t]) return false;
  if (!isFiniteNumber(value.id) || !isFiniteNumber(value.x) || !isFiniteNumber(value.y)) return false;
  if (!isFiniteNumber(value.hp) || !isFiniteNumber(value.mh)) return false;
  if (value.tm !== "h" && value.tm !== "a") return false;
  if (value.k !== "u" && value.k !== "b") return false;
  if (!Array.isArray(value.q) || !Array.isArray(value.cargo)) return false;
  if (value.path != null && !Array.isArray(value.path)) return false;
  if (value.ord != null && !isRecord(value.ord)) return false;
  return true;
}

/* ------------------------------- apply / step ------------------------------ */

/**
 * Applies one seat action to the authoritative state. Returns true when the
 * action passed validation and reached the rules; the rules may still reject
 * it (cost, placement, ownership). Cheats are never accepted online.
 */
export function applyOnlineAction(state: AlienOnlineState, seat: unknown, action: unknown): boolean {
  if (state.game.over || !isSeat(seat) || !isPlayerAction(action)) return false;
  applyAction(state.game, action, seat);
  return true;
}

/**
 * One fixed host tick: apply buffered seat actions, then advance the
 * simulation in whole 1/30 s steps. Mutates and returns the host state;
 * guests only consume snapshots and never call this.
 */
export function stepOnline(
  state: AlienOnlineState,
  inputs: readonly SeatInput<PlayerAction>[],
  dtMs: number,
): AlienOnlineState {
  if (!Number.isFinite(dtMs) || dtMs <= 0) return state;
  const dt = Math.min(dtMs, MAX_DT_MS);
  if (!state.game.over) {
    for (const entry of inputs) applyOnlineAction(state, entry.seat, entry.input);
  }
  if (state.game.over) {
    state.accMs = 0;
    return state;
  }
  state.accMs += dt;
  let steps = 0;
  while (state.accMs >= STEP_MS && steps < MAX_STEPS) {
    stepGame(state.game, STEP);
    state.accMs -= STEP_MS;
    steps += 1;
    if (state.game.over) {
      state.accMs = 0;
      break;
    }
  }
  if (steps >= MAX_STEPS) state.accMs = 0;
  return state;
}

/* ------------------------------ serialisation ----------------------------- */

/**
 * Everything the guest needs to render and keep acting. Derived runtime fields
 * (map, cdist, occ, rng, byid, hum, ali, kids) are rebuilt on arrival: the map
 * from the level seed, occupancy from the buildings, indexes from the entities.
 */
export type AlienGameSnapshot = Omit<
  GameState,
  "map" | "cdist" | "occ" | "rng" | "byid" | "hum" | "ali" | "kids"
>;

interface WireOnlineState {
  accMs: number;
  game: AlienGameSnapshot;
}

function snapshotGame(S: GameState): AlienGameSnapshot {
  return {
    cfg: S.cfg,
    shared: S.shared,
    t: S.t,
    tick: S.tick,
    id: S.id,
    ents: S.ents,
    res: S.res,
    rs: S.rs,
    rq: S.rq,
    wave: S.wave,
    ms: S.ms,
    over: S.over,
    omsg: S.omsg,
    kills: S.kills,
    cheats: S.cheats,
    aic: S.aic,
    caps: S.caps,
    msg: S.msg,
    ua: S.ua,
    score: S.score,
    cheated: S.cheated,
    pw: S.pw,
    ev: S.ev,
    pings: S.pings,
    rb: S.rb,
    lostU: S.lostU,
    lostB: S.lostB,
    stars: S.stars,
    early: S.early,
    levelNum: S.levelNum,
    levelDef: S.levelDef,
    fx: S.fx,
    pathBudget: S.pathBudget,
  };
}

export function serializeOnlineState(state: AlienOnlineState): string {
  const wire: WireOnlineState = { accMs: state.accMs, game: snapshotGame(state.game) };
  const text = JSON.stringify(wire);
  if (text === undefined) throw new Error("Alien Siege snapshot could not be encoded.");
  return text;
}

export function deserializeOnlineState(data: unknown): AlienOnlineState {
  if (typeof data !== "string") throw new Error("Alien Siege snapshot must be encoded JSON.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    throw new Error("Alien Siege snapshot is not valid JSON.");
  }
  if (!isWireOnlineState(parsed)) throw new Error("Malformed Alien Siege online snapshot.");
  return { accMs: parsed.accMs, game: restoreGame(parsed.game) };
}

function isWireOnlineState(value: unknown): value is WireOnlineState {
  if (!isRecord(value)) return false;
  if (!isFiniteNumber(value.accMs) || value.accMs < 0) return false;
  return isGameSnapshot(value.game);
}

function isGameSnapshot(value: unknown): value is AlienGameSnapshot {
  if (!isRecord(value)) return false;
  const cfg = value.cfg;
  if (!isRecord(cfg) || !isFiniteNumber(cfg.seed) || !Array.isArray(cfg.slots)) return false;
  if (typeof value.shared !== "boolean") return false;
  if (!isFiniteNumber(value.t) || !isFiniteNumber(value.tick) || !isFiniteNumber(value.id)) return false;
  if (!Array.isArray(value.ents) || !value.ents.every(isEntity)) return false;
  if (!Array.isArray(value.res) || value.res.length === 0 || !value.res.every(isRecord)) return false;
  if (!Array.isArray(value.rs) || !Array.isArray(value.rq)) return false;
  if (!isRecord(value.wave) || !isRecord(value.ms)) return false;
  if (value.over !== null && value.over !== "win" && value.over !== "lose") return false;
  if (typeof value.omsg !== "string") return false;
  if (!isFiniteNumber(value.kills) || !isFiniteNumber(value.score)) return false;
  if (!isRecord(value.cheats) || !isRecord(value.aic) || !isRecord(value.msg)) return false;
  if (!Array.isArray(value.caps) || !Array.isArray(value.pw)) return false;
  if (!Array.isArray(value.ev) || !Array.isArray(value.pings) || !Array.isArray(value.rb)) return false;
  if (!Array.isArray(value.fx) || !isFiniteNumber(value.pathBudget)) return false;
  if (!isFiniteNumber(value.levelNum) || !isFiniteNumber(value.early)) return false;
  if (value.levelDef !== null && !isRecord(value.levelDef)) return false;
  return true;
}

function restoreGame(snapshot: AlienGameSnapshot): GameState {
  const map = generateMap(snapshot.cfg.seed);
  if (!map) throw new Error(`Alien Siege could not rebuild the map for seed ${snapshot.cfg.seed}.`);
  const game: GameState = {
    ...snapshot,
    map,
    cdist: coastMap(map.t),
    occ: new Uint8Array(N),
    rng: mulberry((snapshot.cfg.seed ^ 0x9e3779b9) >>> 0),
    byid: new Map<number, Entity>(),
    hum: [],
    ali: [],
    kids: new Map<number, number>(),
  };
  rebuildOccupancy(game);
  reindex(game);
  return game;
}

/** Mirrors logic.ts rebuildOcc() for a restored snapshot. */
function rebuildOccupancy(S: GameState): void {
  S.occ.fill(0);
  for (const e of S.ents) {
    if (e.k !== "b" || e.dead) continue;
    const d = DEFS[e.t]!;
    const ox = Math.round(e.x / TS - (d.sz ?? 0) / 2);
    const oy = Math.round(e.y / TS - (d.sz ?? 0) / 2);
    for (let y = oy; y < oy + (d.sz ?? 0); y += 1) {
      for (let x = ox; x < ox + (d.sz ?? 0); x += 1) {
        if (x >= 0 && y >= 0 && x < MW && y < MH) S.occ[y * MW + x] = 1;
      }
    }
  }
}

/** Rebuilds the lookup lists stepGame() maintains for the rules and views. */
function reindex(S: GameState): void {
  S.byid.clear();
  S.hum.length = 0;
  S.ali.length = 0;
  S.kids.clear();
  for (const e of S.ents) {
    S.byid.set(e.id, e);
    if (e.inside) continue;
    if (e.tm === "h") {
      S.hum.push(e);
    } else {
      S.ali.push(e);
      if (e.par !== undefined) S.kids.set(e.par, (S.kids.get(e.par) ?? 0) + 1);
    }
  }
}

/* --------------------------------- room loop -------------------------------- */

type OnlineMesh = MeshLike & { start?: () => Promise<void>; close?: () => void };

export interface AlienOnlineOptions {
  levelIndex?: number;
  /** Injected clock for deterministic tests. */
  now?: () => number;
}

/**
 * Bridges one seat to the room: the host steps and broadcasts, the guest sends
 * actions and renders snapshots. The mesh is built with createRoomMesh().
 */
export class AlienSiegeOnline {
  readonly seat: OnlineSeat;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: OnlineMesh;
  private readonly session: AlienSiegeSession;
  private readonly loop: RealtimeSession<AlienOnlineState, PlayerAction>;

  constructor(
    session: AlienSiegeSession,
    mesh: OnlineMesh,
    seat: OnlineSeat,
    isHost: boolean,
    code: string,
    options: AlienOnlineOptions = {},
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;
    const levelIndex = options.levelIndex ?? ONLINE_LEVEL;
    this.loop = new RealtimeSession<AlienOnlineState, PlayerAction>({
      transport: mesh,
      isHost,
      seat,
      createState: () => createOnlineState(levelIndex),
      step: stepOnline,
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: (state) => this.session.applyOnlineState(state),
      stepMs: ONLINE_STEP_MS,
      snapshotEveryMs: ONLINE_SNAPSHOT_MS,
      now: options.now,
    });
    this.session.applyOnlineState(this.loop.state);
  }

  start(): void {
    this.loop.start();
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  /** Local command; the host applies it on the next tick. */
  sendAction(action: PlayerAction): void {
    this.loop.sendInput(action);
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}
