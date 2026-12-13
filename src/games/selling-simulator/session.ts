/*
 * Selling Simulator campaign session: level lifecycle, saved progress, best
 * score and day reports. Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; legacy sellingSim* keys are
 * intentionally ignored.
 */
import {
  applyCheat,
  applySellingAction,
  beginDay,
  createInitialState,
  dailyServeTarget,
  dailyTarget,
  hint,
  stepGame,
  type SellingAction,
  type SellingLevelData,
  type SellingState,
} from "./logic";
import { SELLING_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.selling-simulator";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

interface Progress {
  schema: number;
  unlocked: number;
  bestProfit: number;
}

export interface SellingResult {
  level: number;
  levelName: string;
  endless: boolean;
  dayEarned: number;
  daySpent: number;
  profit: number;
  dayServed: number;
  targetProfit: number;
  targetServed: number;
  passed: boolean;
  best: boolean;
  cheated: boolean;
  bestProfit: number;
}

export interface SellingSessionEvents {
  onHud?: () => void;
  onEnd?: (result: SellingResult) => void;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestProfit: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestProfit: Math.max(0, Math.floor(Number(raw.bestProfit) || 0)),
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

export class SellingSession {
  levelIndex = 1;
  state: SellingState;
  paused = false;

  private progress: Progress;
  private reported = false;
  private snapshot: SellingState | null = null;
  private readonly events: SellingSessionEvents;

  constructor(events: SellingSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene attaches after construction.
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.state = this.build();
    this.snapshot = cloneState(this.state);
  }

  get level(): SellingLevelData {
    return levelConfig(this.levelIndex);
  }

  get endless(): boolean {
    return this.levelIndex > SELLING_LEVELS;
  }

  get bestProfit(): number {
    return this.progress.bestProfit;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex}` : `Level ${this.levelIndex}/${SELLING_LEVELS}`;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.reported = false;
    this.state = this.build();
    this.snapshot = cloneState(this.state);
    this.events.onHud?.();
  }

  /** Replays the current day from its start, keeping the tycoon state from before it. */
  restart(): void {
    this.reported = false;
    this.state = this.snapshot ? cloneState(this.snapshot) : this.build();
    this.events.onHud?.();
  }

  /** Moves on to the next day with the shop's money, upgrades and stats carried over. */
  next(): void {
    if (!this.state.over) {
      this.start(this.levelIndex + 1);
      return;
    }
    this.levelIndex = clampLevel(this.levelIndex + 1);
    this.reported = false;
    beginDay(this.state, levelConfig(this.levelIndex), this.levelIndex);
    this.snapshot = cloneState(this.state);
    this.events.onHud?.();
  }

  prev(): void {
    this.start(Math.max(1, this.levelIndex - 1));
  }

  /** Advances the simulation by `dt` seconds and settles when the day ends. */
  tick(dt: number): void {
    if (this.paused || this.reported || this.state.over || this.state.phoneOpen) return;
    stepGame(this.state, dt);
    if (this.state.over) this.settle();
  }

  apply(action: SellingAction): void {
    if (this.paused) return;
    applySellingAction(this.state, action);
    if (this.state.over) this.settle();
    this.events.onHud?.();
  }

  cheat(id: string): void {
    applyCheat(this.state, id);
    this.events.onHud?.();
  }

  hint(): string {
    return hint(this.state);
  }

  private build(): SellingState {
    const state = createInitialState(levelConfig(this.levelIndex), this.levelIndex, this.levelIndex * 7919 + 13);
    state.best = this.progress.bestProfit;
    return state;
  }  private settle(): void {
    if (this.reported) return;
    this.reported = true;
    const state = this.state;
    const targetProfit = dailyTarget(state);
    const targetServed = dailyServeTarget(state);
    const passed = state.dayEarned >= targetProfit && state.dayServed >= targetServed;
    let best = false;
    if (!state.cheated) {
      if (passed) {
        this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      }
      if (state.dayEarned > this.progress.bestProfit) {
        this.progress.bestProfit = state.dayEarned;
        best = true;
      }
      saveProgress(this.progress);
    }
    state.best = Math.max(state.best, this.progress.bestProfit);
    this.events.onHud?.();
    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: state.levelName,
      endless: state.levelEndless,
      dayEarned: state.dayEarned,
      daySpent: state.daySpent,
      profit: state.dayEarned - state.daySpent,
      dayServed: state.dayServed,
      targetProfit,
      targetServed,
      passed,
      best,
      cheated: state.cheated,
      bestProfit: this.progress.bestProfit,
    });
  }
}

export { STORAGE_KEY };

function cloneState(state: SellingState): SellingState {
  return JSON.parse(JSON.stringify(state)) as SellingState;
}
