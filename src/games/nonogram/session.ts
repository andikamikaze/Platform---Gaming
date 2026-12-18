/*
 * Campaign state for nonogram: board marks, mistakes, clock, score, cheats
 * and saved progress. Pure TypeScript (no Phaser), so it is testable.
 */
import { cluesOf, gridToSolution, type Marks, type Solution } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type NonogramLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.nonogram";
const SCHEMA = 1;
export const MAX_MISTAKES = 5;

export type NonogramPhase = "playing" | "won" | "lost";
export type MarkResult = "filled" | "cleared" | "marked" | "wrong" | "ignored";

export interface NonogramBest {
  score: number;
  timeSec: number;
  mistakes: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  best: Record<string, NonogramBest>;
}

export interface WinResult {
  level: number;
  name: string;
  timeSec: number;
  mistakes: number;
  score: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface NonogramEvents {
  onWin?: (result: WinResult) => void;
  onLose?: () => void;
  onHud?: () => void;
}

export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class NonogramSession {
  levelIndex = 1;
  level: NonogramLevel;
  solution: Solution = [];
  rowClues: number[][] = [];
  colClues: number[][] = [];
  marks: Marks = [];
  mistakes = 0;
  phase: NonogramPhase = "playing";
  cheated = false;
  xMode = false;

  private progress: Progress;
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private practice = false;
  private readonly events: NonogramEvents;
  private readonly now: () => number;

  constructor(events: NonogramEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get width(): number {
    return this.level.width;
  }

  get height(): number {
    return this.level.height;
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get filledCount(): number {
    let count = 0;
    for (const row of this.marks) for (const mark of row) if (mark === 1) count += 1;
    return count;
  }

  get score(): number {
    return Math.max(0, this.width * this.height * 12 - this.timeSec * 3 - this.mistakes * 60);
  }

  get best(): NonogramBest | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  /** Highest level reached on this device (legacy bestLevel). */
  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get levelLabel(): string {
    return this.levelIndex > CAMPAIGN_LEVELS ? `Endless ${this.levelIndex}` : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.solution = gridToSolution(this.level.grid);
    const clues = cluesOf(this.solution);
    this.rowClues = clues.rows;
    this.colClues = clues.cols;
    this.marks = Array.from({ length: this.height }, () => new Array<number>(this.width).fill(0));
    this.mistakes = 0;
    this.phase = "playing";
    this.cheated = false;
    this.startedAt = null;
    this.elapsedMs = 0;
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.practice = false;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  markAt(x: number, y: number): number {
    return this.marks[y]?.[x] ?? 0;
  }

  /** Left click / tap in fill mode: fill, clear, or count a mistake. */
  fill(x: number, y: number): MarkResult {
    if (this.phase !== "playing") return "ignored";
    this.ensureClock();
    const mark = this.markAt(x, y);
    if (mark === 1 || mark === 2) {
      this.setMark(x, y, 0);
      this.afterChange();
      return "cleared";
    }
    if (this.solution[y]?.[x] === 1) {
      this.setMark(x, y, 1);
      this.afterChange();
      return "filled";
    }
    this.wrongFill(x, y);
    return "wrong";
  }

  /** X mode click / right click: cycle blank -> X -> blank, fill -> blank. */
  mark(x: number, y: number): MarkResult {
    if (this.phase !== "playing") return "ignored";
    this.ensureClock();
    const mark = this.markAt(x, y);
    this.setMark(x, y, mark === 2 ? 0 : mark === 1 ? 0 : 2);
    this.afterChange();
    return "marked";
  }

  act(x: number, y: number, forceMark = false): MarkResult {
    return forceMark || this.xMode ? this.mark(x, y) : this.fill(x, y);
  }

  toggleXMode(): boolean {
    this.xMode = !this.xMode;
    this.events.onHud?.();
    return this.xMode;
  }

  tick(): void {
    if (this.startedAt === null || this.phase !== "playing" || this.pausedAt !== null) return;
    this.elapsedMs = this.now() - this.startedAt;
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  pause(paused: boolean): void {
    const stamp = this.now();
    if (paused) {
      if (this.pausedAt === null) this.pausedAt = stamp;
      return;
    }
    if (this.pausedAt === null) return;
    if (this.startedAt !== null) this.startedAt += stamp - this.pausedAt;
    this.pausedAt = null;
  }

  /* --------------------------------- cheats --------------------------------- */

  /** Reveal the first correct cell that is still missing. Returns it. */
  revealCell(): { x: number; y: number } | null {
    if (this.phase !== "playing") return null;
    this.cheated = true;
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        if (this.solution[y]?.[x] === 1 && this.markAt(x, y) !== 1) {
          this.setMark(x, y, 1);
          this.afterChange();
          return { x, y };
        }
      }
    }
    this.events.onHud?.();
    return null;
  }

  /** Complete the first row that still has a missing picture cell. */
  completeRow(): number | null {
    if (this.phase !== "playing") return null;
    for (let y = 0; y < this.height; y += 1) {
      let missing = false;
      for (let x = 0; x < this.width; x += 1) {
        if (this.solution[y]?.[x] === 1 && this.markAt(x, y) !== 1) {
          missing = true;
          break;
        }
      }
      if (!missing) continue;
      this.cheated = true;
      for (let x = 0; x < this.width; x += 1) {
        this.setMark(x, y, this.solution[y]?.[x] === 1 ? 1 : 2);
      }
      this.afterChange();
      return y;
    }
    return null;
  }

  solvePicture(): void {
    if (this.phase !== "playing") return;
    this.cheated = true;
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        this.setMark(x, y, this.solution[y]?.[x] === 1 ? 1 : 0);
      }
    }
    this.afterChange();
  }

  clearMistakes(): void {
    if (this.phase !== "playing") return;
    this.cheated = true;
    this.mistakes = 0;
    this.events.onHud?.();
  }

  resetTime(): void {
    if (this.phase !== "playing") return;
    this.cheated = true;
    this.elapsedMs = 0;
    if (this.startedAt !== null && this.pausedAt === null) this.startedAt = this.now();
    this.events.onHud?.();
  }

  /* --------------------------------- internals ------------------------------ */

  private setMark(x: number, y: number, value: number): void {
    const row = this.marks[y];
    if (row) row[x] = value;
  }

  private wrongFill(x: number, y: number): void {
    this.mistakes += 1;
    this.setMark(x, y, 2);
    if (this.mistakes >= MAX_MISTAKES) {
      this.refreshClock();
      this.phase = "lost";
      this.events.onHud?.();
      this.events.onLose?.();
      return;
    }
    // A rejected fill never completes the picture (legacy behavior).
    this.events.onHud?.();
  }

  private afterChange(): void {
    if (this.phase !== "playing") return;
    if (this.checkWin()) {
      this.finish();
      return;
    }
    this.events.onHud?.();
  }

  private checkWin(): boolean {
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const wanted = this.solution[y]?.[x] === 1;
        const filled = this.markAt(x, y) === 1;
        if (wanted !== filled) return false;
      }
    }
    return true;
  }

  private finish(): void {
    this.refreshClock();
    this.phase = "won";
    const score = this.score;
    const previous = this.best;
    const practice = this.practice;
    const best = !practice && !this.cheated && (!previous || score > previous.score);

    if (!practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      if (best) {
        this.progress.best[String(this.levelIndex)] = {
          score,
          timeSec: this.timeSec,
          mistakes: this.mistakes,
        };
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      name: this.level.name,
      timeSec: this.timeSec,
      mistakes: this.mistakes,
      score,
      best,
      cheated: this.cheated || practice,
      campaignComplete: this.levelIndex === CAMPAIGN_LEVELS,
    });
  }

  private ensureClock(): void {
    if (this.startedAt === null) this.startedAt = this.now() - this.elapsedMs;
  }

  private refreshClock(): void {
    if (this.startedAt !== null && this.pausedAt === null) this.elapsedMs = this.now() - this.startedAt;
  }
}

function clampIndex(value: number): number {
  return Math.max(1, Math.min(CAMPAIGN_LEVELS + 999, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 1, best: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();

    const best: Record<string, NonogramBest> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      if (!value || typeof value !== "object") continue;
      best[key] = {
        score: Number(value.score) || 0,
        timeSec: Number(value.timeSec) || 0,
        mistakes: Number(value.mistakes) || 0,
      };
    }
    return {
      schema: SCHEMA,
      unlocked: clampIndex(Number(raw.unlocked) || 1),
      bestLevel: clampIndex(Number(raw.bestLevel) || 1),
      best,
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
