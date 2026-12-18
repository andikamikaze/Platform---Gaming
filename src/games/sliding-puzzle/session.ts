import type { SlidingPuzzleLevel } from "./levels";
import { levelConfig } from "./levels";
import {
  type Direction,
  applyMove,
  hintValue,
  isSolved,
  moveInDirection,
  shuffleBoard,
  solvedTiles,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.sliding-puzzle";
const SCHEMA = 1;

export interface LevelBest {
  moves: number;
  timeSec: number;
  score: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  best: Record<string, LevelBest>;
}

export interface WinResult {
  level: number;
  moves: number;
  timeSec: number;
  score: number;
  best: boolean;
  cheated: boolean;
}

export interface SlidingPuzzleEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
}

export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Campaign state: board, clock, moves, score and campaign progress. */
export class SlidingPuzzleSession {
  levelIndex = 1;
  level: SlidingPuzzleLevel;
  tiles: number[] = [];
  moves = 0;
  over = false;

  private progress: Progress;
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private practice = false;
  private readonly events: SlidingPuzzleEvents;
  private readonly now: () => number;

  constructor(events: SlidingPuzzleEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get size(): number {
    return this.level.size;
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get score(): number {
    return Math.max(0, this.size * this.size * 40 - this.moves * 8 - this.timeSec * 3);
  }

  get best(): LevelBest | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.tiles = [...this.level.tiles];
    this.moves = 0;
    this.over = false;
    this.startedAt = null;
    this.elapsedMs = 0;
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.practice = false;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  tick(): void {
    if (this.startedAt === null || this.over || this.pausedAt !== null) return;
    this.elapsedMs = this.now() - this.startedAt;
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  pause(paused: boolean): void {
    const now = this.now();
    if (paused) {
      if (this.pausedAt === null) this.pausedAt = now;
      return;
    }
    if (this.pausedAt === null) return;
    if (this.startedAt !== null) this.startedAt += now - this.pausedAt;
    this.pausedAt = null;
  }

  move(index: number): boolean {
    if (this.over) return false;
    const next = applyMove(this.tiles, index, this.size);
    if (!next) return false;
    this.tiles = next;
    this.moves += 1;
    this.ensureClock();
    if (isSolved(this.tiles)) this.finish(false);
    else this.events.onHud?.();
    return true;
  }

  moveDirection(direction: Direction): number | null {
    if (this.over) return null;
    const value = moveInDirection(this.tiles, direction, this.size);
    if (value === null) return null;
    return this.move(this.tiles.indexOf(value)) ? value : null;
  }

  hint(): number | null {
    return hintValue(this.tiles);
  }

  solveCheat(): void {
    if (this.over) return;
    this.tiles = solvedTiles(this.size);
    this.finish(true);
  }

  shuffleCheat(): void {
    this.tiles = shuffleBoard(this.size, Date.now() % 2 ** 31, 200);
    this.moves = 0;
    this.over = false;
    this.startedAt = null;
    this.elapsedMs = 0;
    this.pausedAt = null;
    this.events.onHud?.();
  }

  resetTime(): void {
    this.elapsedMs = 0;
    if (this.startedAt !== null && this.pausedAt === null) this.startedAt = this.now();
    this.events.onHud?.();
  }

  private ensureClock(): void {
    if (this.startedAt === null) this.startedAt = this.now() - this.elapsedMs;
  }

  private finish(cheated: boolean): void {
    this.over = true;
    const score = this.score;
    const previous = this.best;
    const cheatRun = cheated || this.practice;
    const best = !cheatRun && (!previous || score > previous.score);

    if (!cheatRun) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (best) {
        this.progress.best[String(this.levelIndex)] = { moves: this.moves, timeSec: this.timeSec, score };
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      moves: this.moves,
      timeSec: this.timeSec,
      score,
      best,
      cheated: cheatRun,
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
      best[key] = {
        moves: Number(value.moves) || 0,
        timeSec: Number(value.timeSec) || 0,
        score: Number(value.score) || 0,
      };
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
