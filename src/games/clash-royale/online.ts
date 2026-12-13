/*
 * Online Clash Royale: host-authoritative realtime duel.
 *
 * The match is realtime: logic.ts runs a continuous fixed-step simulation
 * (elixir regen, unit movement, tower cooldowns, match clock), so player input
 * is sparse card deploys while the arena keeps advancing between them. The
 * host runs the simulation with a seeded RNG and broadcasts snapshots over the
 * WebRTC mesh; the guest only sends deploy intents and renders the latest
 * snapshot. The lobby stays on Firestore.
 */
import {
  RealtimeSession,
  type MeshLike,
  type SeatInput,
} from "../../core/rooms/realtime-session";
import type { OnlineApplyResult } from "../../core/rooms/turn-room";
import {
  DECK,
  MATCH_TIME,
  START_ELIXIR,
  TICK,
  cardById,
  deployCard,
  newMatch,
  step,
  type ClashLevel,
  type MatchState,
  type MatchWinner,
  type RandomFn,
  type Side,
} from "./logic";
import type { ClashSession } from "./session";

/** Fixed simulation step matching the offline 1/60 s tick. */
export const ONLINE_STEP_MS = TICK * 1000;
/** Snapshot cadence over the mesh. */
export const ONLINE_SNAPSHOT_MS = 100;
/** Opening seed; both peers build the same arena before the first snapshot. */
export const ONLINE_SEED = 0x5eedc1a5;

/* --------------------------------- input --------------------------------- */

/** A deploy intent: which hand card and where on the arena. */
export interface ClashOnlineInput {
  cardId: string;
  x: number;
  y: number;
}

export function isOnlineAction(value: unknown): value is ClashOnlineInput {
  if (!isRecord(value)) return false;
  return typeof value.cardId === "string" && isNumber(value.x) && isNumber(value.y);
}

/* --------------------------------- state --------------------------------- */

/**
 * Live host-authoritative state. `match.random` is the host's seeded RNG
 * cursor over `seed`, so it is rebuilt (never sent) on the guest.
 */
export interface ClashOnlineState {
  match: MatchState;
  seed: number;
  tick: number;
  over: boolean;
  winner: MatchWinner | null;
}

/** JSON-safe wire state: the match without its RNG function. */
export interface ClashOnlineSnapshot {
  match: Omit<MatchState, "random">;
  seed: number;
  tick: number;
  over: boolean;
  winner: MatchWinner | null;
}

/* --------------------------------- random --------------------------------- */

/** One mulberry32 step with the cursor kept in the state (no Math.random). */
function nextRandom(seed: number): { seed: number; value: number } {
  const state = (seed + 0x6d2b79f5) | 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { seed: state, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

function cursorRandom(holder: { seed: number }): RandomFn {
  return () => {
    const next = nextRandom(holder.seed);
    holder.seed = next.seed;
    return next.value;
  };
}

/* ------------------------------ match setup ------------------------------ */

/** Symmetric 1v1 arena: both seats share towers, elixir and the full deck. */
export function onlineLevel(): ClashLevel {
  return {
    id: 0,
    name: "Online Duel",
    objective: { type: "crowns", target: 1, text: "Destroy more towers than your rival" },
    time: MATCH_TIME,
    playerElixirStart: START_ELIXIR,
    botElixirStart: START_ELIXIR,
    elixirRateMul: 1,
    bot: { deck: [...DECK], thinkMin: 1, thinkMax: 1, aggression: 0 },
    towers: {
      playerKingHp: 2400,
      playerPrincessHp: 1400,
      enemyKingHp: 2400,
      enemyPrincessHp: 1400,
    },
    reward: 0,
  };
}

export function createOnlineState(seed = ONLINE_SEED): ClashOnlineState {
  const holder = { seed: seed >>> 0 };
  const match = newMatch(1, onlineLevel(), cursorRandom(holder));
  // Both seats are human in a room: the bot AI must not play for seat 1.
  match.botEnabled = false;
  const state: ClashOnlineState = {
    match,
    seed: holder.seed,
    tick: 0,
    over: false,
    winner: null,
  };
  match.random = cursorRandom(state);
  return state;
}

/* -------------------------------- actions -------------------------------- */

/**
 * Applies one seat's deploy intent to the host state. Seat 0 owns the player
 * side, seat 1 the enemy side, so each seat spends its own elixir and hand.
 * Mutates (like logic.ts) and never touches the RNG unless a deploy succeeds.
 */
export function applyOnlineAction(
  state: ClashOnlineState,
  seat: number,
  action: ClashOnlineInput,
): OnlineApplyResult<ClashOnlineState> {
  if (state.over || state.match.phase === "over") return { state, error: "Match is over." };
  if (seat !== 0 && seat !== 1) return { state, error: "Unknown seat." };
  if (!isOnlineAction(action)) return { state, error: "Malformed deploy." };
  const side: Side = seat === 0 ? "player" : "enemy";
  const hand = side === "player" ? state.match.hand : state.match.botHand;
  if (!hand.includes(action.cardId)) return { state, error: "Card is not in hand." };
  if (!cardById(action.cardId)) return { state, error: "Unknown card." };
  if (!deployCard(state.match, side, action.cardId, action.x, action.y)) {
    return { state, error: "Deploy rejected." };
  }
  return { state };
}

/* ---------------------------------- step --------------------------------- */

/** One fixed host step: apply queued seat inputs, then advance the arena. */
export function stepOnline(
  state: ClashOnlineState,
  inputs: readonly SeatInput<ClashOnlineInput>[],
  dtMs: number,
): ClashOnlineState {
  if (state.over || dtMs <= 0) return state;
  for (const entry of inputs) {
    if (!isOnlineAction(entry.input)) continue;
    applyOnlineAction(state, entry.seat, entry.input);
  }
  step(state.match, Math.min(dtMs, 100) / 1000);
  state.tick += 1;
  if (state.match.phase === "over") {
    state.over = true;
    state.winner = state.match.winner;
  }
  return state;
}

/* ------------------------------- snapshots ------------------------------- */

export function serializeOnlineState(state: ClashOnlineState): ClashOnlineSnapshot {
  const { random, ...match } = state.match;
  void random;
  const payload: ClashOnlineSnapshot = {
    match,
    seed: state.seed,
    tick: state.tick,
    over: state.over,
    winner: state.winner,
  };
  // Detach the snapshot from the live state and guarantee JSON-safe data.
  return JSON.parse(JSON.stringify(payload)) as ClashOnlineSnapshot;
}

/** Malformed snapshots fall back to a fresh deterministic state. */
export function deserializeOnlineState(data: unknown): ClashOnlineState {
  if (!isOnlineSnapshot(data)) return createOnlineState();
  const state: ClashOnlineState = {
    match: { ...data.match, random: () => 0 },
    seed: data.seed,
    tick: data.tick,
    over: data.over,
    winner: data.winner,
  };
  state.match.random = cursorRandom(state);
  return state;
}

/* ------------------------------- validation ------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isWinner(value: unknown): value is MatchWinner | null {
  return value === null || value === "player" || value === "enemy" || value === "draw";
}

function isMatchSnapshot(value: unknown): value is Omit<MatchState, "random"> {
  if (!isRecord(value)) return false;
  return (
    (value.phase === "play" || value.phase === "overtime" || value.phase === "over") &&
    isNumber(value.timeLeft) &&
    isNumber(value.elixir) &&
    isNumber(value.botElixir) &&
    isBoolean(value.overtime) &&
    isRecord(value.crowns) &&
    isNumber(value.crowns.player) &&
    isNumber(value.crowns.enemy) &&
    Array.isArray(value.towers) &&
    value.towers.every((tower) => isRecord(tower) && isNumber(tower.hp)) &&
    Array.isArray(value.units) &&
    value.units.every((unit) => isRecord(unit) && isNumber(unit.hp)) &&
    Array.isArray(value.buildings) &&
    Array.isArray(value.effects) &&
    Array.isArray(value.hand) &&
    value.hand.every((card) => typeof card === "string") &&
    Array.isArray(value.botHand) &&
    value.botHand.every((card) => typeof card === "string") &&
    Array.isArray(value.deckQueue) &&
    Array.isArray(value.botQueue) &&
    typeof value.next === "string" &&
    typeof value.botNext === "string" &&
    isRecord(value.level) &&
    isNumber(value.nextId) &&
    isWinner(value.winner)
  );
}

function isOnlineSnapshot(value: unknown): value is ClashOnlineSnapshot {
  if (!isRecord(value)) return false;
  return (
    isMatchSnapshot(value.match) &&
    isNumber(value.seed) &&
    isNumber(value.tick) &&
    isBoolean(value.over) &&
    isWinner(value.winner)
  );
}

/* -------------------------------- session -------------------------------- */

type OnlineMesh = MeshLike & { start?: () => Promise<void>; close?: () => void };

/**
 * RealtimeSession wiring for one seat over the WebRTC mesh: the host steps the
 * arena and broadcasts snapshots, the guest sends deploy intents and adopts
 * the latest snapshot into the play session. The lobby stays on Firestore.
 */
export class ClashOnline {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: OnlineMesh;
  private readonly session: ClashSession;
  private readonly loop: RealtimeSession<ClashOnlineState, ClashOnlineInput>;

  constructor(
    session: ClashSession,
    mesh: OnlineMesh,
    seat: 0 | 1,
    isHost: boolean,
    code: string,
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;

    this.loop = new RealtimeSession<ClashOnlineState, ClashOnlineInput>({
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

  get state(): ClashOnlineState {
    return this.loop.state;
  }

  start(): void {
    this.loop.start();
    this.session.applyOnlineState(this.loop.state);
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  /** Deploys are discrete, so every call is sent (no input dedupe). */
  sendDeploy(cardId: string, x: number, y: number): void {
    this.loop.sendInput({ cardId, x, y });
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}
