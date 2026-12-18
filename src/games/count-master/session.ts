/*
 * Count Master play session: campaign progress, best score, cheats and the
 * authoritative runner loop. Rules live in logic.ts; the scene only renders
 * this state and forwards input.
 */
import {
  CAMPAIGN_TOTAL,
  type CheatId,
  type CountMasterLevel,
  type RunEvent,
  type RunState,
  aimRun,
  applyRunCheat,
  courseFor,
  createRun,
  steerRun,
  stepRun,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.count-master";
const SCHEMA = 1;
const UNLOCKED_CAP = 9999;

export interface CountMasterProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

export interface CountMasterResult {
  level: number;
  won: boolean;
  crowd: number;
  target: number;
  boss: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
  reason: string;
}

export interface CountMasterEvents {
  onHud?: () => void;
  onEvents?: (events: readonly RunEvent[]) => void;
  onResult?: (result: CountMasterResult) => void;
}

function freshProgress(): CountMasterProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): CountMasterProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<CountMasterProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: CountMasterProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** One Count Master campaign run: steer the crowd, clear gates, beat the boss. */
export class CountMasterSession {
  levelIndex: number;
  level: CountMasterLevel;
  run: RunState;
  frozen = false;
  result: CountMasterResult | null = null;

  private progress: CountMasterProgress;
  private readonly events: CountMasterEvents;
  private finished = false;

  constructor(events: CountMasterEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    this.run = this.buildRun(this.levelIndex);
    // No HUD/result events here: the scene's session field is not assigned yet.
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get phase(): RunState["phase"] {
    return this.run.phase;
  }

  get assisted(): boolean {
    return this.run.cheated;
  }

  private buildRun(index: number): RunState {
    const level = levelConfig(index);
    return createRun(index, courseFor(level, index), level.mods);
  }

  /** Loads a level. Emits nothing so the scene syncs once after the call. */
  load(index: number): void {
    this.levelIndex = Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.run = this.buildRun(this.levelIndex);
    this.finished = false;
    this.result = null;
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  retry(): void {
    this.load(this.levelIndex);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  /** Back to the latest unlocked level after a loss. */
  newRun(): void {
    this.load(this.progress.unlocked);
  }

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1));
  }

  canNavigate(index: number): boolean {
    if (index < 1 || index > UNLOCKED_CAP) return false;
    if (index <= CAMPAIGN_TOTAL) return true;
    return index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.load(Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(index) || 1)));
    this.run.cheated = true;
  }

  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  setPaused(paused: boolean): void {
    this.run.paused = paused;
  }

  steer(value: number): void {
    steerRun(this.run, value);
  }

  aim(x: number | null): void {
    aimRun(this.run, x);
  }

  /** Advances one frame and forwards the emitted gameplay events. */
  tick(dt: number): void {
    if (this.frozen) return;
    const events = stepRun(this.run, dt);
    if (events.length > 0) {
      this.events.onEvents?.(events);
      this.events.onHud?.();
    }
    if (this.run.phase === "done" && !this.finished) this.finishRound();
  }

  applyCheat(id: CheatId): boolean {
    const ok = applyRunCheat(this.run, id);
    if (ok) this.events.onHud?.();
    return ok;
  }

  cheatEnabled(id: "inv" | "slow"): boolean {
    return id === "inv" ? this.run.inv : this.run.slow;
  }

  private finishRound(): void {
    this.finished = true;
    const runner = this.run.runner;
    const won = this.run.winner === true;
    const cheated = this.run.cheated;
    let best = false;

    if (won && !cheated) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(UNLOCKED_CAP, this.levelIndex + 1),
      );
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      if (runner.n > this.progress.bestScore) {
        this.progress.bestScore = runner.n;
        best = true;
      }
      saveProgress(this.progress);
    }

    this.result = {
      level: this.levelIndex,
      won,
      crowd: runner.n,
      target: this.run.course.boss + 1,
      boss: this.run.course.boss,
      best,
      cheated,
      campaignComplete: won && !cheated && this.levelIndex >= CAMPAIGN_TOTAL,
      reason: runner.reason,
    };
    this.events.onHud?.();
    this.events.onResult?.(this.result);
  }
}
