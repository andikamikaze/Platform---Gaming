/*
 * Prison Empire campaign session: level lifecycle, saved progress and pause
 * bookkeeping. Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy "prisonEmpireCampaignV1"
 * and "prisonEmpireBestMoney" keys are intentionally ignored (old progress is
 * reset by design).
 */
import {
  MAX_LEVEL,
  MAX_PREDEFINED,
  advanceDay,
  applyAction,
  applyCheat,
  createPrisonState,
  type DailyReport,
  type EndReason,
  type PrisonAction,
  type PrisonCheatId,
  type PrisonState,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.prison-empire-tycoon";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  current: number;
  cleared: number;
  best: number;
  bestByLevel: Record<string, number>;
}

export interface PrisonLevelResult {
  level: number;
  levelName: string;
  won: boolean;
  reason: EndReason;
  daysPlayed: number;
  dayLimit: number;
  money: number;
  target: number;
  cells: number;
  guards: number;
  happiness: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface PrisonSessionEvents {
  onHud?: () => void;
  onEnd?: (result: PrisonLevelResult) => void;
}

export interface ActionOutcome {
  ok: boolean;
  msg: string;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, current: 1, cleared: 0, best: 0, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, entry] of Object.entries(raw.bestByLevel)) {
        const value = Math.max(0, Math.floor(Number(entry) || 0));
        if (value > 0) bestByLevel[key] = value;
      }
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      current: clampLevel(Number(raw.current) || Number(raw.unlocked) || 1),
      cleared: Math.max(0, Math.floor(Number(raw.cleared) || 0)),
      best: Math.max(0, Math.floor(Number(raw.best) || 0)),
      bestByLevel,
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

export class PrisonSession {
  levelIndex = 1;
  state: PrisonState;
  paused = false;

  private progress: Progress;
  private ended = false;
  private readonly events: PrisonSessionEvents;

  constructor(events: PrisonSessionEvents = {}, options: { level?: number } = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene attaches after construction.
    this.levelIndex = clampLevel(options.level ?? this.progress.unlocked);
    this.state = createPrisonState(levelConfig(this.levelIndex));
  }

  get endless(): boolean {
    return this.levelIndex > MAX_PREDEFINED;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get best(): number {
    return this.progress.best;
  }

  get bestForLevel(): number {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? 0;
  }

  get label(): string {
    return this.endless ? `Endless ${this.levelIndex - MAX_PREDEFINED} (Lv ${this.levelIndex})` : `Level ${this.levelIndex}/${MAX_PREDEFINED}`;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  canAct(): boolean {
    return !this.paused && this.state.result === null;
  }

  start(index: number, practice = false): void {
    this.levelIndex = clampLevel(index);
    this.state = createPrisonState(levelConfig(this.levelIndex));
    this.ended = false;
    this.paused = false;
    if (practice) {
      this.state.cheated = true;
    } else {
      this.progress.current = this.levelIndex;
      saveProgress(this.progress);
    }
    this.events.onHud?.();
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatLoad(index: number): void {
    this.start(index, true);
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  goto(index: number): void {
    this.start(Math.max(1, Math.min(this.progress.unlocked, index)));
  }

  /** One paid prison action (build cell, hire guard, improve food). */
  act(action: PrisonAction): ActionOutcome {
    if (!this.canAct()) return { ok: false, msg: this.paused ? "Jeda." : "Level selesai." };
    const result = applyAction(this.state, action);
    this.events.onHud?.();
    return { ok: result.ok, msg: result.message };
  }

  /** Processes one day; settles the level when target or day limit is reached. */
  nextDay(): DailyReport | null {
    if (!this.canAct()) return null;
    const report = advanceDay(this.state);
    this.events.onHud?.();
    if (this.state.result) this.settle();
    return report;
  }

  cheat(id: PrisonCheatId): void {
    if (this.state.result) return;
    applyCheat(this.state, id);
    this.events.onHud?.();
    if (this.state.result) this.settle();
  }

  private settle(): void {
    if (this.ended) return;
    this.ended = true;
    const state = this.state;
    const result = state.result;
    if (!result) return;

    let best = false;
    if (!state.cheated) {
      if (result.win) {
        this.progress.cleared = Math.max(this.progress.cleared, this.levelIndex);
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          Math.min(MAX_LEVEL, this.levelIndex + 1),
        );
        const key = String(this.levelIndex);
        const previous = this.progress.bestByLevel[key] ?? 0;
        if (state.money > previous) {
          this.progress.bestByLevel[key] = state.money;
          best = true;
        }
        this.progress.best = Math.max(this.progress.best, state.money);
      }
      saveProgress(this.progress);
    }

    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: state.name,
      won: result.win,
      reason: result.reason,
      daysPlayed: Math.min(state.day - 1, state.dayLimit),
      dayLimit: state.dayLimit,
      money: state.money,
      target: state.targetMoney,
      cells: state.cells,
      guards: state.guards,
      happiness: state.happiness,
      best,
      cheated: state.cheated,
      endless: this.endless,
    });
  }
}

export { STORAGE_KEY };
