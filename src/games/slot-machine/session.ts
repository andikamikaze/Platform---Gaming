/*
 * Slot Machine campaign session: level progression, saved progress, best
 * score and the bridge between the Phaser scene and the headless duel rules.
 * Progress uses the gamespace.v2 namespace; legacy slotMachine* keys are
 * intentionally ignored so old random-level progress does not leak in.
 */
import {
  BET_VALUES,
  applyToState,
  canAct,
  botBet,
  hintFor,
  mulberry32,
  newRound,
  seatOf,
  type BetValue,
  type RandomFn,
  type SeatIndex,
  type SlotCheatOp,
  type SlotRoundState,
  type SlotSpinRecord,
  type SymbolId,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, levelLabel } from "./levels";

const STORAGE_KEY = "gamespace.v2.slot-machine";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  /** Highest credits reached on a non-cheat win. */
  bestWin: number;
  wins: number;
}

export interface SlotLevelResult {
  level: number;
  cleared: boolean;
  cheated: boolean;
  credits: number;
  target: number;
  bestLevel: number;
  bestWin: number;
  newBest: boolean;
  endless: boolean;
}

export interface SlotSessionEvents {
  onHud?: () => void;
  onLevelEnd?: (result: SlotLevelResult) => void;
}

export interface SlotSessionOptions {
  /** Seed source for round randomness; injectable so tests stay deterministic. */
  randomSeed?: () => number;
}

function defaultSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

export class SlotMachineSession {
  levelIndex = 1;

  private round: SlotRoundState | null = null;
  private random: RandomFn = Math.random;
  private readonly events: SlotSessionEvents;
  private readonly randomSeed: () => number;
  private progress: Progress;
  private resultSent = false;
  private practice = false;

  constructor(events: SlotSessionEvents, options: SlotSessionOptions = {}) {
    this.events = events;
    this.randomSeed = options.randomSeed ?? defaultSeed;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    // Silent setup: no HUD/result callbacks from the constructor.
    this.loadRound(this.levelIndex, null);
  }

  /* ------------------------------- read state ------------------------------ */

  get state(): SlotRoundState | null {
    return this.round;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestWin(): number {
    return this.progress.bestWin;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get wins(): number {
    return this.progress.wins;
  }

  get mySeat(): SeatIndex {
    return this.round ? seatOf(this.round, 0) : 0;
  }

  get botSeat(): SeatIndex {
    return this.round ? seatOf(this.round, 1) : 1;
  }

  get cheats() {
    return this.round?.cheats ?? { free: false, lucky: false, force: null };
  }

  get levelChip(): string {
    return levelLabel(this.levelIndex);
  }

  get canSpin(): boolean {
    const state = this.round;
    return Boolean(
      state &&
        state.phase === "playing" &&
        state.turn === this.mySeat &&
        canAct(state, this.mySeat),
    );
  }

  hint(): string {
    const state = this.round;
    if (!state) return "No round loaded.";
    return hintFor(state, this.mySeat);
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Publishes the loaded round; call from the scene once the view exists. */
  begin(): void {
    this.publish();
  }

  restart(): void {
    this.loadRound(1, null);
    this.publish();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.loadRound(1, null);
    this.publish();
  }

  next(): void {
    const state = this.round;
    if (!state || state.phase !== "over") return;
    const humanWon = state.winner === this.mySeat;
    if (state.winner === -1 || !humanWon) this.loadRound(this.levelIndex, state);
    else this.loadRound(this.levelIndex + 1, state);
    this.publish();
  }

  startAt(index: number): void {
    this.loadRound(index, null);
    this.practice = true;
    this.publish();
  }

  /** Legacy cheat: reload the same scenario as a fresh round. */
  reroll(): void {
    const state = this.round;
    if (!state) return;
    state.cheated = true;
    this.loadRound(this.levelIndex, state);
    this.publish();
  }

  /* -------------------------------- gameplay ------------------------------- */

  placeBet(value: number): boolean {
    const state = this.round;
    if (!state || state.phase !== "playing") return false;
    const seat = this.mySeat;
    if (!(BET_VALUES as readonly number[]).includes(value) || value > state.seats[seat].credits) {
      return false;
    }
    applyToState(state, { type: "bet", bet: value }, 0, this.random, false);
    this.publish();
    return true;
  }

  betStep(delta: number): void {
    const state = this.round;
    if (!state || state.phase !== "playing") return;
    const seat = this.mySeat;
    const affordable = BET_VALUES.filter((value) => value <= state.seats[seat].credits);
    if (affordable.length === 0) return;
    let position = affordable.indexOf(state.seats[seat].bet as BetValue);
    if (position < 0) position = affordable.length - 1;
    const next = affordable[Math.max(0, Math.min(affordable.length - 1, position + delta))];
    if (next !== undefined) this.placeBet(next);
  }

  betMax(): void {
    const state = this.round;
    if (!state || state.phase !== "playing") return;
    const affordable = BET_VALUES.filter((value) => value <= state.seats[this.mySeat].credits);
    const top = affordable[affordable.length - 1];
    if (top !== undefined) this.placeBet(top);
  }

  spin(bet?: number): SlotSpinRecord | null {
    const state = this.round;
    if (!state) return null;
    const before = state.spinSeq;
    applyToState(state, { type: "spin", bet }, 0, this.random, false);
    this.publish();
    return state.spinSeq > before ? state.last : null;
  }

  /** Bot takes its turn (bet + spin). Returns the spin record when it spun. */
  botTurn(): SlotSpinRecord | null {
    const state = this.round;
    if (!state || state.phase !== "playing") return null;
    const seat = this.botSeat;
    if (state.turn !== seat || !canAct(state, seat)) return null;
    const bet = botBet(state, seat, this.random);
    const before = state.spinSeq;
    applyToState(state, { type: "bet", bet }, 1, this.random, false);
    applyToState(state, { type: "spin", bet }, 1, this.random, false);
    this.publish();
    return state.spinSeq > before ? state.last : null;
  }

  /* --------------------------------- cheats -------------------------------- */

  cheat(op: SlotCheatOp, sym?: SymbolId): void {
    const state = this.round;
    if (!state) return;
    if (op === "reroll") {
      if (state.phase !== "playing") return;
      this.reroll();
      return;
    }
    applyToState(state, { type: "cheat", op, sym }, 0, this.random, false);
    this.publish();
  }

  /* -------------------------------- internals ------------------------------ */

  private loadRound(index: number, prev: SlotRoundState | null): void {
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    const level = levelConfig(this.levelIndex);
    const roundId = (prev?.roundId ?? 0) + 1;
    const seed = (this.randomSeed() ^ Math.imul(roundId, 0x9e3779b9)) >>> 0;
    this.random = mulberry32(seed);
    this.round = newRound({ prev, level, random: this.random });
    this.resultSent = false;
    this.practice = false;
  }

  private publish(): void {
    this.events.onHud?.();
    this.maybeEnd();
  }

  private maybeEnd(): void {
    const state = this.round;
    if (!state || state.phase !== "over" || this.resultSent) return;
    this.resultSent = true;
    const human = state.seats[this.mySeat];
    const won = state.winner === this.mySeat;
    let newBest = false;
    if (won && !this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, state.level.num + 1);
      if (!state.cheated) {
        this.progress.wins += 1;
        if (state.level.num > this.progress.bestLevel) {
          this.progress.bestLevel = state.level.num;
          newBest = true;
        }
        if (human.credits > this.progress.bestWin) {
          this.progress.bestWin = human.credits;
          newBest = true;
        }
      }
      saveProgress(this.progress);
    }
    this.events.onLevelEnd?.({
      level: state.level.num,
      cleared: won,
      cheated: state.cheated || this.practice,
      credits: human.credits,
      target: state.level.target,
      bestLevel: this.progress.bestLevel,
      bestWin: this.progress.bestWin,
      newBest,
      endless: state.level.num > CAMPAIGN_LEVELS,
    });
  }
}

/* --------------------------------- progress -------------------------------- */

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 1, bestWin: 0, wins: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(1, Math.floor(Number(raw.bestLevel) || 1)),
      bestWin: Math.max(0, Math.floor(Number(raw.bestWin) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
