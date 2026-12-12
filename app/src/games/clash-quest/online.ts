/*
 * Online Clash Quest rules: a host-authoritative 1v1 race on one level.
 *
 * Input is action-based (merge taps, recruits and battle starts are discrete
 * intents the host applies and publishes), while the auto-battle is a
 * deterministic fixed-step simulation: the host advances every running Battle
 * on the 250ms logic tick. The whole state is plain JSON and the recruit RNG is
 * a seeded cursor, so guests render the exact host state and reconnect from the
 * latest snapshot. No Math.random is used anywhere in the online path.
 */
import type { OnlineApplyResult } from "../../core/rooms/turn-room";
import type { RoomAction, RoomContext } from "../../core/rooms/types";
import {
  BATTLE_TICK,
  Battle,
  type BattleStatus,
  COMBO_MAX,
  COMBO_WINDOW_MS,
  GRID_SIZE,
  TROOP_KEYS,
  type TroopCard,
  canMerge,
  clampTier,
  comboMultiplier,
  emptyGrid,
  mergeCards,
  nextSeededRandom,
} from "./logic";
import { type ClashQuestLevel, levelConfig } from "./levels";

export const ONLINE_SEATS = 2;
export const ONLINE_LEVEL = 1;
export const ONLINE_SEED = 0x0c1a5;
export const BATTLE_TICK_MS = BATTLE_TICK * 1000;

export type OnlineSeatPhase = "deploy" | "battle" | "win" | "lose";

export type OnlineClashAction =
  | { type: "tap"; index: number }
  | { type: "recruit" }
  | { type: "battle" }
  | { type: "rematch" };

/** A running battle as plain data; the Battle instance is rebuilt by replay. */
export interface OnlineBattleState {
  cards: TroopCard[];
  /** Frozen merge combo at battle start (raw count, not the multiplier). */
  combo: number;
  /** Number of 250ms Battle.step() calls already applied. */
  ticks: number;
  status: BattleStatus;
}

export interface OnlineSeatState {
  grid: Array<TroopCard | null>;
  selected: number | null;
  combo: number;
  maxCombo: number;
  /** Match clock (ms) of the last merge, for the combo window. */
  lastMergeAt: number;
  phase: OnlineSeatPhase;
  battle: OnlineBattleState | null;
}

/** Serialisable authoritative match state. */
export interface OnlineClashState {
  level: number;
  /** Host-only RNG cursor for recruits. */
  seed: number;
  clockMs: number;
  /** Left-over time towards the next 250ms battle tick. */
  battleAcc: number;
  seats: [OnlineSeatState, OnlineSeatState];
  over: boolean;
  winner: number | null;
  round: number;
  scores: [number, number];
}

/* ------------------------------ construction ------------------------------ */

function createSeat(level: ClashQuestLevel): OnlineSeatState {
  const grid = emptyGrid();
  for (let index = 0; index < level.startTroops.length && index < GRID_SIZE; index += 1) {
    const card = level.startTroops[index];
    if (card) grid[index] = { type: card.type, tier: clampTier(card.tier) };
  }
  return {
    grid,
    selected: null,
    combo: 0,
    maxCombo: 0,
    lastMergeAt: -COMBO_WINDOW_MS,
    phase: "deploy",
    battle: null,
  };
}

export function createOnlineState(level = ONLINE_LEVEL, seed = ONLINE_SEED): OnlineClashState {
  const index = Math.max(1, Math.floor(Number(level) || 1));
  const data = levelConfig(index);
  return {
    level: index,
    seed: seed >>> 0,
    clockMs: 0,
    battleAcc: 0,
    seats: [createSeat(data), createSeat(data)],
    over: false,
    winner: null,
    round: 1,
    scores: [0, 0],
  };
}

/* -------------------------------- cloning -------------------------------- */

function cloneCard(card: TroopCard | null): TroopCard | null {
  return card ? { type: card.type, tier: card.tier } : null;
}

function cloneBattle(battle: OnlineBattleState | null): OnlineBattleState | null {
  if (!battle) return null;
  return {
    cards: battle.cards.map((card) => ({ type: card.type, tier: card.tier })),
    combo: battle.combo,
    ticks: battle.ticks,
    status: battle.status,
  };
}

function cloneSeat(seat: OnlineSeatState): OnlineSeatState {
  return {
    grid: seat.grid.map(cloneCard),
    selected: seat.selected,
    combo: seat.combo,
    maxCombo: seat.maxCombo,
    lastMergeAt: seat.lastMergeAt,
    phase: seat.phase,
    battle: cloneBattle(seat.battle),
  };
}

export function cloneOnlineState(state: OnlineClashState): OnlineClashState {
  return {
    level: state.level,
    seed: state.seed,
    clockMs: state.clockMs,
    battleAcc: state.battleAcc,
    seats: [cloneSeat(state.seats[0]), cloneSeat(state.seats[1])],
    over: state.over,
    winner: state.winner,
    round: state.round,
    scores: [state.scores[0], state.scores[1]],
  };
}

/* -------------------------------- actions -------------------------------- */

export function isOnlineAction(value: unknown): value is OnlineClashAction {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record.type === "tap") return typeof record.index === "number";
  return record.type === "recruit" || record.type === "battle" || record.type === "rematch";
}

function registerMerge(seat: OnlineSeatState, clockMs: number): void {
  seat.combo =
    clockMs - seat.lastMergeAt <= COMBO_WINDOW_MS ? Math.min(COMBO_MAX, seat.combo + 1) : 1;
  seat.lastMergeAt = clockMs;
  seat.maxCombo = Math.max(seat.maxCombo, seat.combo);
}

function applyTap(
  state: OnlineClashState,
  seat: OnlineSeatState,
  index: number,
): OnlineApplyResult<OnlineClashState> {
  if (seat.phase !== "deploy") return { state, error: "Bukan fase deploy." };
  if (!Number.isInteger(index) || index < 0 || index >= GRID_SIZE) {
    return { state, error: "Slot tidak valid." };
  }
  const target = seat.grid[index] ?? null;
  if (seat.selected === null) {
    if (!target) return { state, error: "Slot kosong." };
    seat.selected = index;
    return { state };
  }
  if (seat.selected === index) {
    seat.selected = null;
    return { state };
  }
  const from = seat.selected;
  seat.selected = null;
  const source = seat.grid[from] ?? null;
  if (!source) return { state };
  if (target && canMerge(source, target)) {
    seat.grid[index] = mergeCards(source, target);
    seat.grid[from] = null;
    registerMerge(seat, state.clockMs);
  } else {
    seat.grid[index] = source;
    seat.grid[from] = target;
  }
  return { state };
}

function applyRecruit(
  state: OnlineClashState,
  seat: OnlineSeatState,
): OnlineApplyResult<OnlineClashState> {
  if (seat.phase !== "deploy") return { state, error: "Bukan fase deploy." };
  let seed = state.seed;
  for (let spawn = 0; spawn < 3; spawn += 1) {
    const empties: number[] = [];
    for (let index = 0; index < seat.grid.length; index += 1) {
      if (!seat.grid[index]) empties.push(index);
    }
    if (empties.length === 0) break;
    const slotDraw = nextSeededRandom(seed);
    seed = slotDraw.seed;
    const slot = empties[Math.floor(slotDraw.value * empties.length)];
    const typeDraw = nextSeededRandom(seed);
    seed = typeDraw.seed;
    const type = TROOP_KEYS[Math.floor(typeDraw.value * TROOP_KEYS.length)];
    if (slot === undefined || !type) break;
    seat.grid[slot] = { type, tier: 1 };
  }
  state.seed = seed;
  return { state };
}

function applyBattle(
  state: OnlineClashState,
  seat: OnlineSeatState,
): OnlineApplyResult<OnlineClashState> {
  if (seat.phase !== "deploy") return { state, error: "Bukan fase deploy." };
  const cards: TroopCard[] = [];
  for (const card of seat.grid) if (card) cards.push({ type: card.type, tier: card.tier });
  if (cards.length === 0) return { state, error: "Tambahkan troop dulu." };
  seat.battle = { cards, combo: seat.combo, ticks: 0, status: "ongoing" };
  seat.phase = "battle";
  return { state };
}

/**
 * Host-only rules step: validates one seat intent, applies it to a clone and
 * returns the next state. Errors leave the state untouched.
 */
export function applyOnline(
  state: OnlineClashState,
  seatIndex: number,
  action: OnlineClashAction,
): OnlineApplyResult<OnlineClashState> {
  if (seatIndex !== 0 && seatIndex !== 1) return { state, error: "Kursi tidak dikenal." };
  if (!isOnlineAction(action)) return { state, error: "Aksi tidak dikenal." };
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    const next = createOnlineState(state.level, (state.seed ^ 0x9e3779b9) >>> 0);
    next.round = state.round + 1;
    next.scores = [state.scores[0], state.scores[1]];
    return { state: next };
  }
  if (state.over) return { state, error: "Match sudah selesai." };

  const next = cloneOnlineState(state);
  const seat = next.seats[seatIndex];
  if (!seat) return { state, error: "Kursi tidak dikenal." };
  const result =
    action.type === "tap"
      ? applyTap(next, seat, action.index)
      : action.type === "recruit"
        ? applyRecruit(next, seat)
        : applyBattle(next, seat);
  // Errors never leak the partially cloned state.
  return result.error ? { state, error: result.error } : result;
}

/* --------------------------------- battle --------------------------------- */

/** Replays the deterministic Battle from tick 0 (at most 240 ticks). */
function replayBattle(level: ClashQuestLevel, battle: OnlineBattleState): Battle {
  const instance = new Battle(
    battle.cards,
    level.waves,
    comboMultiplier(battle.combo),
    level.timeLimit,
  );
  for (let tick = 0; tick < battle.ticks; tick += 1) {
    if (instance.step() !== "ongoing") break;
  }
  return instance;
}

/** Read-only battle for rendering one seat; null before the battle starts. */
export function battleView(state: OnlineClashState, seatIndex: number): Battle | null {
  if (seatIndex !== 0 && seatIndex !== 1) return null;
  const battle = state.seats[seatIndex].battle;
  if (!battle) return null;
  return replayBattle(levelConfig(state.level), battle);
}

function addScore(state: OnlineClashState, seat: 0 | 1): void {
  state.scores[seat] = (state.scores[seat] ?? 0) + 1;
}

function settle(state: OnlineClashState, winner: 0 | 1): void {
  state.over = true;
  state.winner = winner;
  addScore(state, winner);
}

function outcomeValue(level: number, battle: OnlineBattleState | null): number {
  if (!battle) return -1;
  const view = replayBattle(levelConfig(level), battle);
  const kills = view.enemy.length - view.enemyLeft();
  return kills * 1000 + view.playerLeft() * 10 + Math.round(view.time);
}

function settleDraw(state: OnlineClashState): void {
  const [first, second] = state.seats;
  if (first.phase !== "lose" || second.phase !== "lose") return;
  const firstValue = outcomeValue(state.level, first.battle);
  const secondValue = outcomeValue(state.level, second.battle);
  const winner = firstValue > secondValue ? 0 : secondValue > firstValue ? 1 : null;
  state.over = true;
  state.winner = winner;
  if (winner !== null) addScore(state, winner);
}

/**
 * Fixed-step host clock: advances every running battle by whole 250ms ticks,
 * settles the first winner (or the better loser when both armies fall) and
 * keeps the match clock running for the combo window. Never mutates the input.
 */
export function stepOnline(state: OnlineClashState, dtMs: number): OnlineClashState {
  if (state.over || !Number.isFinite(dtMs) || dtMs <= 0) return state;
  const next = cloneOnlineState(state);
  next.clockMs += dtMs;
  const running = next.seats.some(
    (seat) => seat.phase === "battle" && seat.battle?.status === "ongoing",
  );
  if (!running) return next;

  next.battleAcc += dtMs;
  let guard = 0;
  while (next.battleAcc >= BATTLE_TICK_MS && guard < 8 && !next.over) {
    next.battleAcc -= BATTLE_TICK_MS;
    guard += 1;
    for (const seatIndex of [0, 1] as const) {
      const seat = next.seats[seatIndex];
      if (seat.phase !== "battle" || !seat.battle || seat.battle.status !== "ongoing") continue;
      seat.battle.ticks += 1;
      const status = replayBattle(levelConfig(next.level), seat.battle).status();
      seat.battle.status = status;
      if (status === "win") {
        seat.phase = "win";
        settle(next, seatIndex);
        break;
      }
      if (status === "lose") seat.phase = "lose";
    }
    if (!next.over) settleDraw(next);
  }
  return next;
}

/* -------------------------------- controller ------------------------------- */

export interface ClashOnlineOptions {
  level?: number;
  seed?: number;
  onChange?: (state: OnlineClashState) => void;
}

function battleChanged(before: OnlineClashState, after: OnlineClashState): boolean {
  if (before.over !== after.over) return true;
  for (const seatIndex of [0, 1] as const) {
    const previous = before.seats[seatIndex];
    const current = after.seats[seatIndex];
    if (previous.phase !== current.phase) return true;
    if ((previous.battle?.ticks ?? -1) !== (current.battle?.ticks ?? -1)) return true;
  }
  return false;
}

/**
 * Bridges one seat to a RoomContext. The host applies every action (its own
 * included) and publishes the next state; guests only send intents. The host
 * also owns the battle clock: the scene calls tick() each frame and only
 * snapshots that advanced a battle tick (or changed a phase) are published.
 */
export class ClashOnline {
  state: OnlineClashState;
  /** Bumped on every accepted local or remote state so scenes can redraw. */
  version = 0;
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;

  private readonly room: RoomContext<OnlineClashState, OnlineClashAction>;
  private readonly options: ClashOnlineOptions;
  private readonly stops: Array<() => void> = [];
  private started = false;

  constructor(
    room: RoomContext<OnlineClashState, OnlineClashAction>,
    options: ClashOnlineOptions = {},
  ) {
    this.room = room;
    this.options = options;
    this.seat = room.seat;
    this.isHost = room.isHost;
    this.code = room.code;
    this.state = createOnlineState(options.level ?? ONLINE_LEVEL, options.seed ?? ONLINE_SEED);

    this.stops.push(
      room.onState((state) => {
        this.state = state;
        this.started = true;
        this.version += 1;
        this.options.onChange?.(state);
      }),
      room.onAction((action) => this.handleAction(action)),
    );
  }

  start(): void {
    if (!this.isHost || this.started || this.room.players().length < ONLINE_SEATS) return;
    this.started = true;
    this.room.publishState(this.state);
  }

  send(action: OnlineClashAction): void {
    if (!this.started) return;
    this.room.sendAction(action.type, action);
  }

  /** Host clock: call every frame. Guests ignore it. */
  tick(dtMs: number): void {
    if (!this.isHost || !this.started || this.state.over) return;
    const before = this.state;
    const next = stepOnline(before, dtMs);
    if (next === before) return;
    this.state = next;
    if (!battleChanged(before, next)) return;
    this.version += 1;
    this.room.publishState(next);
    this.options.onChange?.(next);
  }

  destroy(): void {
    for (const stop of this.stops) stop();
    this.stops.length = 0;
  }

  private handleAction(action: RoomAction<OnlineClashAction>): void {
    if (!this.isHost || !this.started) return;
    const result = applyOnline(this.state, action.seat, action.payload);
    if (result.error) return;
    this.state = result.state;
    this.version += 1;
    this.room.publishState(this.state);
    this.options.onChange?.(this.state);
  }
}
