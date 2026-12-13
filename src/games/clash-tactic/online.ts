/*
 * Online Clash Tactic: up to four seats draft on their own boards at the same
 * time, then the host resolves the round's auto-battles pairwise. The match is
 * action based, not a continuous simulation: every decision is a discrete
 * intent and the battle is a deterministic run of simulateBattle. The only
 * clock-driven part is the deploy/battle countdown, which the host advances
 * with a coarse "tick" action.
 *
 * Everything here is pure and JSON-serialisable so the host can publish it
 * through RoomContext. The seeded RNG is passed in; it only ever runs on the
 * host (guests never call apply).
 */
import type { OnlineApplyResult, OnlineTurnState } from "../../core/rooms/turn-room";
import {
  BENCH_MAX,
  COLS,
  PLAYER_ROW_START,
  ROWS,
  type PlayerState,
  type RandomFn,
  type Unit,
  applyMerges,
  clamp,
  countBoardUnits,
  createPlayer,
  damageForLoss,
  firstBenchSlot,
  firstBoardSlot,
  makeShop,
  makeUnit,
  removeOwnedUnit,
  seededRand,
  sellValue,
  simulateBattle,
  unitCapForRound,
  unitDef,
} from "./logic";

/** Seats in an online Clash Tactic room. */
export const ONLINE_SEATS = 4;
export const ONLINE_DEPLOY_SECONDS = 25;
export const ONLINE_BATTLE_SECONDS = 2;
/** Safety cap: after this many rounds the healthiest seat wins. */
export const ONLINE_MAX_ROUNDS = 12;

/** One seat's draft board plus its lobby-ready flag. */
export interface OnlineSeat {
  player: PlayerState;
  ready: boolean;
}

/** Published outcome of one pairwise auto-battle. */
export interface OnlineBattleLog {
  round: number;
  a: number;
  b: number;
  winner: number | null;
  survivors: number;
  damage: number;
}

export interface OnlineClashState extends OnlineTurnState {
  /**
   * "deploy" drafts together, "battle" shows the resolved fights and "over"
   * holds the final standings. `turn` is -1 while every seat may act.
   */
  phase: "deploy" | "battle" | "over";
  /** Seconds left in the current phase. */
  timer: number;
  hostSeat: number;
  /** Seat indices that joined the match (2-4, possibly non-contiguous). */
  roster: number[];
  seats: OnlineSeat[];
  /** Matchups for the current round; seats not listed have a bye. */
  pairs: Array<[number, number]>;
  lastBattles: OnlineBattleLog[];
  message: string;
  uidSeq: number;
}

export type OnlineClashAction =
  | { type: "buy"; index: number }
  | { type: "reroll" }
  | { type: "sell"; uid: string }
  | { type: "place"; uid: string; x: number; y: number }
  | { type: "bench"; uid: string; slot: number }
  | { type: "ready" }
  | { type: "tick"; ms: number }
  | { type: "rematch" };

/* --------------------------------- setup ---------------------------------- */

function seatScores(scores: readonly number[]): number[] {
  return [scores[0] ?? 0, scores[1] ?? 0, scores[2] ?? 0, scores[3] ?? 0];
}

function createSeat(index: number, active: boolean, random: RandomFn): OnlineSeat {
  const player = createPlayer(`s${index}`, `P${index + 1}`, true);
  player.alive = active;
  if (active) player.shop = makeShop(random);
  else {
    player.hp = 0;
    player.shop = [];
  }
  return { player, ready: false };
}

function activeSeats(state: OnlineClashState): number[] {
  return state.roster.filter((seat) => state.seats[seat]?.player.alive);
}

/** Unique, sorted seat indices inside 0-3; a room may have gaps after leaves. */
function normalizeRoster(roster: readonly number[]): number[] {
  const unique: number[] = [];
  for (const seat of roster) {
    if (!Number.isInteger(seat) || seat < 0 || seat >= ONLINE_SEATS) continue;
    if (!unique.includes(seat)) unique.push(seat);
  }
  unique.sort((a, b) => a - b);
  return unique.length > 0 ? unique : [0];
}

/**
 * Circle method: fix the first alive seat and rotate the rest, so four seats
 * meet (0-1, 2-3), (0-2, 3-1), (0-3, 1-2) on the first three rounds.
 */
function pairSeats(seats: readonly number[], round: number): Array<[number, number]> {
  const list = seats.slice();
  if (list.length < 2) return [];
  const head = list[0];
  if (head === undefined) return [];
  const rest = list.slice(1);
  const rotation = rest.length > 0 ? (round - 1) % rest.length : 0;
  const rotated = rest.map((_, index) => rest[(index + rotation) % rest.length]);
  const order = [head, ...rotated];
  const pairs: Array<[number, number]> = [];
  for (let index = 0; index + 1 < order.length; index += 2) {
    const a = order[index];
    const b = order[index + 1];
    if (a !== undefined && b !== undefined) pairs.push([a, b]);
  }
  return pairs;
}

export function createOnlineClashState(
  round = 1,
  scores: number[] = [0, 0, 0, 0],
  random: RandomFn = seededRand(1),
  hostSeat = 0,
  roster: readonly number[] = [0, 1, 2, 3],
): OnlineClashState {
  const seatList = normalizeRoster(roster);
  const host = seatList.includes(hostSeat) ? hostSeat : (seatList[0] ?? 0);
  const seats: OnlineSeat[] = [];
  for (let index = 0; index < ONLINE_SEATS; index += 1) {
    seats.push(createSeat(index, seatList.includes(index), random));
  }
  const state: OnlineClashState = {
    phase: "deploy",
    timer: ONLINE_DEPLOY_SECONDS,
    hostSeat: host,
    roster: seatList,
    seats,
    pairs: [],
    lastBattles: [],
    message: "Round 1 - deploy your board.",
    uidSeq: 0,
    turn: -1,
    over: false,
    winner: null,
    round,
    scores: seatScores(scores),
  };
  state.pairs = pairSeats(activeSeats(state), round);
  return state;
}

/* --------------------------------- copies --------------------------------- */

function cloneUnit(unit: Unit): Unit {
  return { ...unit };
}

function clonePlayer(player: PlayerState): PlayerState {
  return {
    ...player,
    board: player.board.map((entry) => ({ x: entry.x, y: entry.y, unit: cloneUnit(entry.unit) })),
    bench: player.bench.map((entry) => ({ slot: entry.slot, unit: cloneUnit(entry.unit) })),
    shop: player.shop.slice(),
  };
}

function cloneState(state: OnlineClashState): OnlineClashState {
  return {
    ...state,
    scores: state.scores.slice(),
    seats: state.seats.map((seat) => ({ ready: seat.ready, player: clonePlayer(seat.player) })),
    pairs: state.pairs.map((pair): [number, number] => [pair[0], pair[1]]),
    lastBattles: state.lastBattles.map((battle) => ({ ...battle })),
  };
}

function nextUid(state: OnlineClashState): string {
  state.uidSeq += 1;
  return `u${state.uidSeq}`;
}

function seatAt(state: OnlineClashState, seat: number): OnlineSeat | null {
  if (!state.roster.includes(seat)) return null;
  return state.seats[seat] ?? null;
}

/* ------------------------------ deploy moves ------------------------------ */

function buyUnit(state: OnlineClashState, seatIndex: number, index: number): string | null {
  const player = state.seats[seatIndex]?.player;
  if (!player) return "Seat tidak valid.";
  const defId = player.shop[index] ?? null;
  if (!defId) return "That card is sold.";
  const def = unitDef(defId);
  if (player.elixir < def.cost) return "Not enough elixir.";
  const cap = unitCapForRound(state.round);
  if (countBoardUnits(player) >= cap && player.bench.length >= BENCH_MAX) {
    return "Board and bench are full.";
  }
  player.elixir -= def.cost;
  player.shop[index] = null;
  const unit = makeUnit(defId, 1, nextUid(state));
  const position = countBoardUnits(player) < cap ? firstBoardSlot(player) : null;
  if (position) player.board.push({ x: position.x, y: position.y, unit });
  else {
    const slot = firstBenchSlot(player);
    if (slot >= 0) player.bench.push({ slot, unit });
  }
  applyMerges(player, () => nextUid(state));
  return null;
}

function sellUnit(player: PlayerState, uid: string): string | null {
  const unit =
    player.board.find((entry) => entry.unit.uid === uid)?.unit ??
    player.bench.find((entry) => entry.unit.uid === uid)?.unit;
  if (!unit) return "Unit not found.";
  player.elixir = clamp(player.elixir + sellValue(unit), 0, 99);
  removeOwnedUnit(player, uid);
  return null;
}

/** Board placement: move, swap with an occupied cell, or deploy from bench. */
function placeUnit(player: PlayerState, uid: string, x: number, y: number, cap: number): string | null {
  if (x < 0 || x >= COLS || y < PLAYER_ROW_START || y >= ROWS) {
    return "Deploy on your own rows.";
  }
  const boardIndex = player.board.findIndex((entry) => entry.unit.uid === uid);
  const benchIndex = player.bench.findIndex((entry) => entry.unit.uid === uid);
  if (boardIndex < 0 && benchIndex < 0) return "Unit not found.";
  const targetIndex = player.board.findIndex((entry) => entry.x === x && entry.y === y);

  if (targetIndex >= 0) {
    const target = player.board[targetIndex];
    if (!target) return null;
    if (boardIndex >= 0) {
      const source = player.board[boardIndex];
      if (!source) return null;
      const sourceX = source.x;
      const sourceY = source.y;
      source.x = target.x;
      source.y = target.y;
      target.x = sourceX;
      target.y = sourceY;
      return null;
    }
    const source = player.bench[benchIndex];
    if (!source) return null;
    const slot = source.slot;
    player.bench.splice(benchIndex, 1);
    player.board.splice(targetIndex, 1);
    player.board.push({ x, y, unit: source.unit });
    player.bench.push({ slot, unit: target.unit });
    return null;
  }

  if (boardIndex >= 0) {
    const source = player.board[boardIndex];
    if (!source) return null;
    source.x = x;
    source.y = y;
    return null;
  }

  if (countBoardUnits(player) >= cap) return "Unit cap reached.";
  const source = player.bench[benchIndex];
  if (!source) return null;
  player.bench.splice(benchIndex, 1);
  player.board.push({ x, y, unit: source.unit });
  return null;
}

/** Bench placement: move, swap slots, or store a board unit. */
function placeBench(player: PlayerState, uid: string, slot: number): string | null {
  if (slot < 0 || slot >= BENCH_MAX) return "Bench slot invalid.";
  const boardIndex = player.board.findIndex((entry) => entry.unit.uid === uid);
  const benchIndex = player.bench.findIndex((entry) => entry.unit.uid === uid);
  if (boardIndex < 0 && benchIndex < 0) return "Unit not found.";
  const targetIndex = player.bench.findIndex((entry) => entry.slot === slot);

  if (targetIndex >= 0) {
    const target = player.bench[targetIndex];
    if (!target) return null;
    if (benchIndex >= 0) {
      const source = player.bench[benchIndex];
      if (!source) return null;
      const sourceSlot = source.slot;
      source.slot = target.slot;
      target.slot = sourceSlot;
      return null;
    }
    const source = player.board[boardIndex];
    if (!source) return null;
    player.board.splice(boardIndex, 1);
    player.bench.splice(targetIndex, 1);
    player.bench.push({ slot, unit: source.unit });
    player.board.push({ x: source.x, y: source.y, unit: target.unit });
    return null;
  }

  if (benchIndex >= 0) {
    const source = player.bench[benchIndex];
    if (!source) return null;
    source.slot = slot;
    return null;
  }

  const source = player.board[boardIndex];
  if (!source) return null;
  player.board.splice(boardIndex, 1);
  player.bench.push({ slot, unit: source.unit });
  return null;
}

/* -------------------------------- resolution ------------------------------- */

function describeBattle(log: OnlineBattleLog): string {
  if (log.winner === null) return `P${log.a + 1} vs P${log.b + 1}: draw.`;
  const loser = log.winner === log.a ? log.b : log.a;
  return `P${log.winner + 1} beat P${loser + 1} (-${log.damage} HP).`;
}

function highestStanding(state: OnlineClashState, alive: readonly number[]): number | null {
  let best: number | null = null;
  for (const seat of alive) {
    const candidate = state.seats[seat];
    if (!candidate) continue;
    if (best === null) {
      best = seat;
      continue;
    }
    const leader = state.seats[best];
    if (!leader) {
      best = seat;
      continue;
    }
    if (candidate.player.hp > leader.player.hp) best = seat;
    else if (
      candidate.player.hp === leader.player.hp &&
      (state.scores[seat] ?? 0) > (state.scores[best] ?? 0)
    ) {
      best = seat;
    }
  }
  return best;
}

function resolveDeploy(state: OnlineClashState, random: RandomFn): OnlineClashState {
  const next = cloneState(state);
  next.phase = "battle";
  next.timer = ONLINE_BATTLE_SECONDS;
  const logs: OnlineBattleLog[] = [];

  for (const [aSeat, bSeat] of next.pairs) {
    const a = next.seats[aSeat];
    const b = next.seats[bSeat];
    if (!a || !b || !a.player.alive || !b.player.alive) continue;
    const result = simulateBattle(a.player, b.player, random);
    let damage = 0;
    if (result.winner === a.player.id) {
      a.player.streak += 1;
      b.player.streak = 0;
      damage = damageForLoss(result.survivors, next.round);
      b.player.hp = Math.max(0, b.player.hp - damage);
    } else if (result.winner === b.player.id) {
      b.player.streak += 1;
      a.player.streak = 0;
      damage = damageForLoss(result.survivors, next.round);
      a.player.hp = Math.max(0, a.player.hp - damage);
    } else {
      a.player.streak = 0;
      b.player.streak = 0;
    }
    const winner =
      result.winner === a.player.id ? aSeat : result.winner === b.player.id ? bSeat : null;
    if (winner !== null) next.scores[winner] = (next.scores[winner] ?? 0) + 1;
    logs.push({
      round: next.round,
      a: aSeat,
      b: bSeat,
      winner,
      survivors: result.survivors,
      damage,
    });
  }

  for (const seat of next.seats) {
    if (seat.player.hp <= 0) seat.player.alive = false;
    seat.ready = false;
  }
  next.lastBattles = logs;
  next.message = logs.length ? logs.map(describeBattle).join(" ") : "No battles this round.";

  const alive = activeSeats(next);
  if (alive.length <= 1) {
    next.over = true;
    next.phase = "over";
    next.winner = alive[0] ?? null;
    next.turn = next.winner ?? -1;
    next.message = next.winner === null ? "Match drawn." : `P${next.winner + 1} wins the match!`;
  } else if (next.round >= ONLINE_MAX_ROUNDS) {
    next.over = true;
    next.phase = "over";
    next.winner = highestStanding(next, alive);
    next.turn = next.winner ?? -1;
    next.message = `Round limit reached. P${(next.winner ?? 0) + 1} leads.`;
  }
  return next;
}

function beginRound(state: OnlineClashState, random: RandomFn): OnlineClashState {
  const next = cloneState(state);
  next.round += 1;
  next.phase = "deploy";
  next.timer = ONLINE_DEPLOY_SECONDS;
  next.pairs = pairSeats(activeSeats(next), next.round);
  next.lastBattles = [];
  for (const seat of next.seats) {
    seat.ready = false;
    if (!seat.player.alive) continue;
    const income = 3 + clamp(seat.player.streak, 0, 3);
    seat.player.elixir = clamp(seat.player.elixir + income, 0, 99);
    seat.player.shop = makeShop(random);
  }
  next.message = `Round ${next.round} - deploy your board.`;
  return next;
}

/**
 * Advances the phase clock; called from the host-only "tick" action. A delta
 * larger than the remaining phase time carries over into the next phase, so
 * one call can cross deploy -> battle -> next deploy.
 */
export function stepOnlineClash(
  state: OnlineClashState,
  dtMs: number,
  random: RandomFn,
): OnlineClashState {
  if (state.over || state.phase === "over") return state;
  let remaining = Math.max(0, Math.floor(dtMs));
  if (remaining <= 0) return state;
  let next = state;
  let guard = 0;
  while (remaining > 0 && !next.over && guard < 1000) {
    guard += 1;
    const timerMs = Math.max(0, Math.ceil(next.timer * 1000));
    if (remaining < timerMs) {
      next = { ...next, timer: next.timer - remaining / 1000 };
      remaining = 0;
    } else {
      remaining -= timerMs;
      if (timerMs > 0) next = { ...next, timer: 0 };
      next = next.phase === "deploy" ? resolveDeploy(next, random) : beginRound(next, random);
    }
  }
  return next;
}

/* --------------------------------- actions --------------------------------- */

export function applyOnlineClash(
  state: OnlineClashState,
  seat: number,
  action: OnlineClashAction,
  random: RandomFn = seededRand(1),
): OnlineApplyResult<OnlineClashState> {
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return {
      state: createOnlineClashState(
        state.round + 1,
        state.scores,
        random,
        state.hostSeat,
        state.roster,
      ),
    };
  }

  // The clock is the host's job even after the host's own seat is eliminated.
  if (action.type === "tick") {
    if (seat !== state.hostSeat) return { state, error: "Only the host advances the clock." };
    if (state.over) return { state, error: "Match sudah selesai." };
    if (!Number.isFinite(action.ms) || action.ms <= 0 || action.ms > 60_000) {
      return { state, error: "Tick tidak valid." };
    }
    return { state: stepOnlineClash(state, action.ms, random) };
  }

  const seatState = seatAt(state, seat);
  if (!seatState || !seatState.player.alive) return { state, error: "Seat tidak valid." };

  if (state.over) return { state, error: "Match sudah selesai." };
  if (state.phase !== "deploy") return { state, error: "Bukan fase deploy." };
  if (seatState.ready) return { state, error: "Kamu sudah siap." };

  const next = cloneState(state);
  const player = next.seats[seat]?.player;
  if (!player) return { state, error: "Seat tidak valid." };

  let error: string | null = null;
  switch (action.type) {
    case "buy":
      error = buyUnit(next, seat, action.index);
      break;
    case "reroll":
      if (player.elixir < 1) error = "Not enough elixir.";
      else {
        player.elixir -= 1;
        player.shop = makeShop(random);
      }
      break;
    case "sell":
      error = sellUnit(player, action.uid);
      break;
    case "place":
      error = placeUnit(player, action.uid, action.x, action.y, unitCapForRound(next.round));
      break;
    case "bench":
      error = placeBench(player, action.uid, action.slot);
      break;
    case "ready": {
      const seatRecord = next.seats[seat];
      if (seatRecord) seatRecord.ready = true;
      if (activeSeats(next).every((index) => next.seats[index]?.ready)) {
        return { state: resolveDeploy(next, random) };
      }
      next.message = `P${seat + 1} is ready.`;
      break;
    }
  }
  if (error) return { state, error };
  return { state: next };
}

/** The opponent this seat meets this round, or null on a bye. */
export function onlineOpponent(state: OnlineClashState, seat: number): number | null {
  for (const [a, b] of state.pairs) {
    if (a === seat) return b;
    if (b === seat) return a;
  }
  return null;
}

export function onlineStandings(state: OnlineClashState): string {
  const parts: string[] = [];
  for (const index of state.roster) {
    const seat = state.seats[index];
    if (!seat) continue;
    parts.push(`P${index + 1} ${Math.max(0, seat.player.hp)}`);
  }
  return parts.join(" · ");
}
