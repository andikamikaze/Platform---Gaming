/*
 * Campaign state for block-fill: path, clock, score and saved progress.
 * Pure TypeScript (no Phaser), so it is testable headlessly.
 *
 * Progress lives in the gamespace.v2 namespace; legacy gamespace_* keys are
 * intentionally ignored.
 */
import type { BlockFillLevel } from "./levels";
import { levelConfig } from "./levels";
import { canExtend, completion, isComplete } from "./logic";

const STORAGE_KEY = "gamespace.v2.block-fill";
const SCHEMA = 1;

export interface LevelBest {
  score: number;
  timeSec: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  best: Record<string, LevelBest>;
}

export type BlockFillPhase = "playing" | "won";

export interface WinResult {
  level: number;
  timeSec: number;
  score: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface BlockFillEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
}

export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class BlockFillSession {
  levelIndex = 1;
  level: BlockFillLevel;
  path: number[] = [];
  phase: BlockFillPhase = "playing";
  ghost = false;
  undos = 0;
  cheated = false;

  private progress: Progress;
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private practice = false;
  private readonly events: BlockFillEvents;
  private readonly now: () => number;

  constructor(events: BlockFillEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get score(): number {
    return Math.max(0, this.level.free * 100 - this.timeSec * 2);
  }

  get best(): LevelBest | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  get over(): boolean {
    return this.phase === "won";
  }

  /** Starts a level; never emits events (safe from the constructor). */
  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.path = [];
    this.phase = "playing";
    this.undos = 0;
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

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.start(index);
    this.practice = true;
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

  /** Extends the path by one legal cell. Returns false when the move is illegal. */
  extend(cell: number): boolean {
    if (this.phase !== "playing") return false;
    if (!canExtend(this.path, cell, this.level)) return false;
    this.path.push(cell);
    this.ensureClock();
    if (isComplete(this.path, this.level)) this.finish(false);
    else this.events.onHud?.();
    return true;
  }

  undo(): boolean {
    if (this.phase !== "playing" || this.path.length === 0) return false;
    this.path.pop();
    this.undos += 1;
    this.events.onHud?.();
    return true;
  }

  /** Legacy click-a-previous-cell rewind. */
  rewind(index: number): boolean {
    if (this.phase !== "playing") return false;
    if (index < 0 || index >= this.path.length - 1) return false;
    this.path = this.path.slice(0, index + 1);
    this.undos += 1;
    this.events.onHud?.();
    return true;
  }

  clearPath(): boolean {
    if (this.phase !== "playing" || this.path.length === 0) return false;
    this.path = [];
    this.events.onHud?.();
    return true;
  }

  /** Next cell of a completion for the current path, or null on a dead end. */
  hint(): number | null {
    if (this.phase !== "playing") return null;
    const full = completion(this.path, this.level);
    if (!full) return null;
    return full[this.path.length] ?? null;
  }

  /** Hint cheat from the legacy game: play the next best move. */
  playHint(): boolean {
    const next = this.hint();
    return next === null ? false : this.extend(next);
  }

  /** Auto-finish cheat: completes the level and flags the run as cheated. */
  solve(): boolean {
    if (this.phase !== "playing") return false;
    const full = completion(this.path, this.level);
    if (!full) return false;
    this.path = full;
    this.ensureClock();
    this.finish(true);
    return true;
  }

  skip(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  toggleGhost(): boolean {
    this.ghost = !this.ghost;
    this.events.onHud?.();
    return this.ghost;
  }

  private ensureClock(): void {
    if (this.startedAt === null) this.startedAt = this.now() - this.elapsedMs;
  }

  private refreshClock(): void {
    if (this.startedAt !== null && this.pausedAt === null) this.elapsedMs = this.now() - this.startedAt;
  }

  private finish(cheated: boolean): void {
    this.refreshClock();
    this.phase = "won";
    if (cheated) this.cheated = true;

    const score = this.score;
    const previous = this.best;
    const practice = this.practice;
    const best = !this.cheated && !practice && (!previous || score > previous.score);

    if (!practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (best) this.progress.best[String(this.levelIndex)] = { score, timeSec: this.timeSec };
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      timeSec: this.timeSec,
      score,
      best,
      cheated: this.cheated || practice,
      campaignComplete: this.levelIndex === 100,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, best: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, LevelBest> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      if (!value || typeof value !== "object") continue;
      best[key] = { score: Number(value.score) || 0, timeSec: Number(value.timeSec) || 0 };
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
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
