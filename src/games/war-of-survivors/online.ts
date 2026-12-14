/*
 * Online War of Survivors: host-authoritative two-seat co-op over a room.
 *
 * The match is turn/action based, not continuous: one day at a time. Both
 * seats plan the shared shelter and mark themselves ready; when every seat is
 * ready the host resolves the day with logic.resolveDay() and publishes the
 * result. resolveDay draws only from seeded mulberry32 streams derived from
 * the level seed and day, so the host is the only peer that steps the rules
 * and guests can trust the snapshot. Nothing here uses Math.random().
 */
import type { OnlineApplyResult, OnlineTurnState } from "../../core/rooms/turn-room";
import {
  ALL_ACTS,
  BUNKER_ROOMS,
  FACILITY_ORDER,
  ZONE_ORDER,
  type ActionType,
  type BunkerState,
  type FacilityId,
  type Survivor,
  type SurvivorAction,
  type WarState,
  type ZoneId,
  newGame,
  resolveDay,
  sanitizeAction,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

/** Seat tokens stored inside WarState.seats/scores; index = room seat. */
export const ONLINE_SEAT_TOKENS: readonly string[] = ["P1", "P2"];
export const ONLINE_MAX_PLAYERS = ONLINE_SEAT_TOKENS.length;

/** Shared online state: the turn bookkeeping plus the authoritative run. */
export interface OnlineWarState extends OnlineTurnState {
  war: WarState;
  /** Per-seat "day is planned" flags; the day resolves when all are true. */
  ended: boolean[];
}

export type OnlineWarAction =
  | { type: "assign"; pid: string; action: SurvivorAction }
  | { type: "end" }
  | { type: "rematch" };

/* ------------------------------ level picking ------------------------------ */

/**
 * The room code picks the scenario, so both peers agree before any state is
 * published. It is a plain deterministic hash, never Math.random().
 */
export function levelForCode(code: string): number {
  let hash = 2166136261;
  for (let index = 0; index < code.length; index += 1) {
    hash ^= code.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return 1 + ((hash >>> 0) % CAMPAIGN_LEVELS);
}

/* -------------------------------- state ---------------------------------- */

function clampLevel(value: number): number {
  return Math.max(1, Math.floor(Number(value) || 1));
}

function scoresOf(war: WarState): number[] {
  return ONLINE_SEAT_TOKENS.map((token) => war.scores[token] ?? 0);
}

/** Carries a running total into a fresh run so rematches keep the tally. */
function seedScores(war: WarState, scores: readonly number[]): void {
  ONLINE_SEAT_TOKENS.forEach((token, index) => {
    war.scores[token] = Math.max(0, Math.floor(scores[index] ?? 0));
  });
}

export function createOnlineWarState(
  levelIndex = 1,
  round = 1,
  scores: readonly number[] = [],
): OnlineWarState {
  const index = clampLevel(levelIndex);
  const war = newGame(levelConfig(index), index, ONLINE_SEAT_TOKENS);
  seedScores(war, scores);
  return {
    war,
    ended: ONLINE_SEAT_TOKENS.map(() => false),
    turn: 0,
    over: false,
    winner: null,
    round: Math.max(1, Math.floor(round) || 1),
    scores: scoresOf(war),
  };
}

/* ------------------------------ validation -------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isZone(value: unknown): value is ZoneId {
  return typeof value === "string" && ZONE_ORDER.includes(value as ZoneId);
}

function isFacility(value: unknown): value is FacilityId {
  return typeof value === "string" && FACILITY_ORDER.includes(value as FacilityId);
}

function isSurvivorAction(value: unknown): value is SurvivorAction {
  if (!isRecord(value)) return false;
  if (typeof value.type !== "string" || !ALL_ACTS.includes(value.type as ActionType)) return false;
  if (value.zone !== null && value.zone !== undefined && !isZone(value.zone)) return false;
  if (value.facility !== null && value.facility !== undefined && !isFacility(value.facility)) {
    return false;
  }
  if (
    value.room !== null &&
    value.room !== undefined &&
    (!Number.isInteger(value.room) ||
      (value.room as number) < 0 ||
      (value.room as number) >= BUNKER_ROOMS)
  ) {
    return false;
  }
  return true;
}

/** Shape-checks a wire action so a malformed guest intent cannot crash the host. */
export function isOnlineWarAction(value: unknown): value is OnlineWarAction {
  if (!isRecord(value)) return false;
  if (value.type === "end" || value.type === "rematch") return true;
  if (value.type !== "assign") return false;
  return typeof value.pid === "string" && isSurvivorAction(value.action);
}

function isSurvivor(value: unknown): value is Survivor {
  if (!isRecord(value)) return false;
  if (typeof value.id !== "string" || typeof value.name !== "string") return false;
  if (!isFiniteNumber(value.hp) || !isFiniteNumber(value.hunger) || !isFiniteNumber(value.fatigue)) {
    return false;
  }
  if (typeof value.alive !== "boolean" || !isFiniteNumber(value.deathDay)) return false;
  return isSurvivorAction(value.action);
}

function isBunkerState(value: unknown): value is BunkerState {
  if (!isRecord(value)) return false;
  if (!Array.isArray(value.rooms) || value.rooms.length !== BUNKER_ROOMS) return false;
  for (const room of value.rooms) {
    if (!isRecord(room)) return false;
    if (
      typeof room.dug !== "boolean" ||
      typeof room.damaged !== "boolean" ||
      typeof room.cache !== "boolean"
    ) {
      return false;
    }
    if (room.facility !== null && !isFacility(room.facility)) return false;
  }
  if (typeof value.scouted !== "boolean") return false;
  return value.readyDay === null || isFiniteNumber(value.readyDay);
}

function isWarState(value: unknown): value is WarState {
  if (!isRecord(value)) return false;
  if (value.v !== 3 || !isFiniteNumber(value.seed) || !isFiniteNumber(value.day)) return false;
  if (!isRecord(value.level)) return false;
  if (!Array.isArray(value.party) || !value.party.every(isSurvivor)) return false;
  if (!isRecord(value.inv) || !isFiniteNumber(value.security)) return false;
  if (!isBunkerState(value.bunker)) return false;
  if (value.phase !== "play" && value.phase !== "won" && value.phase !== "lost") return false;
  if (!Array.isArray(value.seats) || !value.seats.every((seat) => typeof seat === "string")) {
    return false;
  }
  if (!isRecord(value.scores) || !isRecord(value.cheats)) return false;
  if (!Array.isArray(value.report) || !Array.isArray(value.log)) return false;
  return true;
}

function isOnlineWarState(value: unknown): value is OnlineWarState {
  if (!isRecord(value)) return false;
  if (!isWarState(value.war)) return false;
  if (
    !Array.isArray(value.ended) ||
    value.ended.length !== ONLINE_MAX_PLAYERS ||
    !value.ended.every((flag) => typeof flag === "boolean")
  ) {
    return false;
  }
  if (!isFiniteNumber(value.turn) || !isFiniteNumber(value.round)) return false;
  if (typeof value.over !== "boolean") return false;
  if (value.winner !== null && !isFiniteNumber(value.winner)) return false;
  return Array.isArray(value.scores) && value.scores.every(isFiniteNumber);
}

/* --------------------------- serialisation -------------------------------- */

export function serializeOnlineWar(state: OnlineWarState): string {
  const text = JSON.stringify(state);
  if (text === undefined) throw new Error("War of Survivors snapshot could not be encoded.");
  return text;
}

export function deserializeOnlineWar(data: unknown): OnlineWarState {
  if (typeof data !== "string") throw new Error("War of Survivors snapshot must be encoded JSON.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    throw new Error("War of Survivors snapshot is not valid JSON.");
  }
  if (!isOnlineWarState(parsed)) throw new Error("Malformed War of Survivors online snapshot.");
  return parsed;
}

/* ------------------------------ apply / step ------------------------------ */

function seatExists(seat: number): boolean {
  return Number.isInteger(seat) && seat >= 0 && seat < ONLINE_MAX_PLAYERS;
}

function cloneWar(war: WarState): WarState {
  return JSON.parse(JSON.stringify(war)) as WarState;
}

/**
 * Pure step: resolves the current day on the authoritative run. The host
 * calls this only after every seat marked the day ready.
 */
export function resolveOnlineDay(state: OnlineWarState): OnlineWarState {
  const resolution = resolveDay(state.war, { god: false });
  const war = resolution.next;
  for (const line of resolution.report) war.log.push({ d: war.day - 1, t: line });
  if (war.log.length > 12) war.log.splice(0, war.log.length - 12);
  return {
    ...state,
    war,
    ended: ONLINE_SEAT_TOKENS.map(() => false),
    turn: 0,
    round: war.day,
    over: war.phase !== "play",
    winner: null,
    scores: scoresOf(war),
  };
}

function rematch(state: OnlineWarState): OnlineWarState {
  const next = state.war.phase === "won" ? state.war.levelNum + 1 : state.war.levelNum;
  return createOnlineWarState(next, state.round + 1, state.scores);
}

/**
 * Host-only rules entry point used by OnlineTurnRoom. The host applies every
 * action (its own and the guest's) and publishes the returned state; guests
 * never call this. Returns the unchanged state plus an error for rejected
 * intents so the controller can stay silent.
 */
export function applyOnlineWar(
  state: OnlineWarState,
  seat: number,
  action: OnlineWarAction,
): OnlineApplyResult<OnlineWarState> {
  if (!seatExists(seat)) return { state, error: "Seat tidak dikenal." };
  if (!isOnlineWarAction(action)) return { state, error: "Aksi tidak valid." };

  if (state.over) {
    if (action.type === "rematch") return { state: rematch(state) };
    return { state, error: "Ronde sudah selesai." };
  }

  if (action.type === "rematch") return { state, error: "Ronde masih berjalan." };

  if (action.type === "assign") {
    if (state.ended[seat]) return { state, error: "Kamu sudah mengakhiri hari ini." };
    const war = cloneWar(state.war);
    const survivor = war.party.find((member) => member.id === action.pid && member.alive);
    if (!survivor) return { state, error: "Penyintas tidak dikenal." };
    survivor.action = sanitizeAction(action.action);
    return { state: { ...state, war } };
  }

  if (state.ended[seat]) return { state, error: "Kamu sudah siap." };
  const ended = state.ended.map((ready, index) => (index === seat ? true : ready));
  if (!ended.every(Boolean)) {
    const nextSeat = ended.findIndex((ready) => !ready);
    return { state: { ...state, ended, turn: nextSeat < 0 ? 0 : nextSeat } };
  }
  return { state: resolveOnlineDay({ ...state, ended }) };
}
