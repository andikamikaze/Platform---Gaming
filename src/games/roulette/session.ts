/*
 * Roulette campaign session: level progression, saved progress, best score
 * and the bridge between the Phaser scene and the headless table engine.
 * Progress uses the gamespace.v2 namespace; legacy roulette* keys are ignored.
 */
import {
  RouletteEngine,
  betHint,
  type Bets,
  type CheatKind,
  type RouletteLevel,
  type RouletteLevelResult as EngineLevelResult,
  type RouletteState,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, levelLabel } from "./levels";

const STORAGE_KEY = "gamespace.v2.roulette";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  /** Highest bankroll ever reached. */
  bestBank: number;
  levelsCleared: number;
}

export interface RouletteLevelResult extends EngineLevelResult {
  bestLevel: number;
  bestBank: number;
  newBest: boolean;
  endless: boolean;
}

export interface RouletteEvents {
  onHud?: () => void;
  onLevelEnd?: (result: RouletteLevelResult) => void;
}

export interface RouletteScheduler {
  later: (ms: number, fn: () => void) => void;
  clearTimers?: () => void;
}

export class RouletteSession {
  levelIndex = 1;

  private readonly engine: RouletteEngine;
  private readonly events: RouletteEvents;
  private progress: Progress;
  private practice = false;

  constructor(events: RouletteEvents, scheduler: RouletteScheduler) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.engine = new RouletteEngine({
      later: scheduler.later,
      clearTimers: scheduler.clearTimers,
      publish: () => this.events.onHud?.(),
      onLevelEnd: (result) => this.handleLevelEnd(result),
    });
    // Silent setup: the scene is not ready yet, so no HUD events fire here.
    this.engine.load(levelConfig(this.levelIndex));
  }

  /* ------------------------------- read state ------------------------------ */

  get state(): RouletteState | null {
    return this.engine.state;
  }

  get level(): RouletteLevel {
    return this.engine.state?.level ?? levelConfig(this.levelIndex);
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestBank(): number {
    return this.progress.bestBank;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get levelsCleared(): number {
    return this.progress.levelsCleared;
  }

  get cheated(): boolean {
    return this.engine.state?.cheated ?? false;
  }

  get levelChip(): string {
    return levelLabel(this.levelIndex);
  }

  mySeat(): number {
    return this.engine.mySeat();
  }

  isMyTurn(): boolean {
    return this.engine.isMyTurn();
  }

  bank(): number {
    return this.engine.bank(this.mySeat());
  }

  tableTotal(): number {
    return this.engine.tableTotal(this.mySeat());
  }

  bets(): Bets {
    return this.engine.betsFor(this.mySeat());
  }

  canSpin(): boolean {
    return this.engine.canSpin();
  }

  peekNext(): number | null {
    return this.engine.peekNext();
  }

  hint(): string | null {
    const state = this.engine.state;
    return state ? betHint(state, this.mySeat()) : null;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Publishes the loaded level; call from the scene once the view exists. */
  begin(): void {
    this.engine.begin();
  }

  restart(): void {
    this.practice = false;
    this.engine.load(levelConfig(this.levelIndex));
    this.engine.begin();
  }

  next(): void {
    this.practice = false;
    this.levelIndex += 1;
    this.engine.load(levelConfig(this.levelIndex));
    this.engine.begin();
  }

  startAt(index: number): void {
    this.practice = false;
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.engine.load(levelConfig(this.levelIndex));
    this.engine.begin();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.startAt(1);
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatGoTo(index: number): void {
    this.startAt(index);
    this.practice = true;
  }

  /* -------------------------------- gameplay ------------------------------- */

  bet(spot: string, chip: number): boolean {
    return this.engine.placeBet(spot, chip, 0);
  }

  undo(): boolean {
    return this.engine.undo(0);
  }

  remove(spot: string): boolean {
    return this.engine.remove(spot, 0);
  }

  clear(): boolean {
    return this.engine.clearBets(0);
  }

  spin(): boolean {
    return this.engine.spin(0);
  }

  /** Lets the engine schedule its own move when it is the bot's turn. */
  maybeBot(): void {
    this.engine.maybeBot();
  }

  /* --------------------------------- cheats -------------------------------- */

  cheat(kind: CheatKind): boolean {
    return this.engine.cheat(kind, 0);
  }

  /* -------------------------------- internals ------------------------------ */

  private handleLevelEnd(result: EngineLevelResult): void {
    let newBest = false;
    if (!this.practice) {
      if (result.cleared && !result.cheated) {
        this.progress.unlocked = Math.max(this.progress.unlocked, result.level + 1);
        this.progress.bestLevel = Math.max(this.progress.bestLevel, result.level);
        this.progress.levelsCleared += 1;
      }
      // Legacy roulette tracked the best bankroll on every finished level.
      if (result.bank > this.progress.bestBank) {
        this.progress.bestBank = result.bank;
        newBest = true;
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onLevelEnd?.({
      ...result,
      bestLevel: this.progress.bestLevel,
      bestBank: this.progress.bestBank,
      newBest,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
    });
  }
}

/* --------------------------------- progress -------------------------------- */

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 1, bestBank: 0, levelsCleared: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(1, Math.floor(Number(raw.bestLevel) || 1)),
      bestBank: Math.max(0, Math.floor(Number(raw.bestBank) || 0)),
      levelsCleared: Math.max(0, Math.floor(Number(raw.levelsCleared) || 0)),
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
