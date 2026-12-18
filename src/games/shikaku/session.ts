/*
 * Shikaku campaign state: board, timer, score, hints, cheats and progress.
 * Rules live in logic.ts; this file is the play session around them.
 */
import { type BoardState, type Rect, boardComplete, findMoves, validateRect } from "./logic";
import { CAMPAIGN_LEVELS, type ShikakuLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.shikaku";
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
  hintsUsed: number;
}

export interface ShikakuEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
  onToast?: (message: string) => void;
}

export function formatTime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export class ShikakuSession {
  levelIndex = 1;
  level: ShikakuLevel = levelConfig(1);
  placed: Rect[] = [];
  moves = 0;
  hintsUsed = 0;
  cheated = false;
  over = false;
  won = false;

  private progress: Progress;
  private practice = false;
  private startedAt: number;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private readonly events: ShikakuEvents;
  private readonly now: () => number;

  constructor(events: ShikakuEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.startedAt = this.now();
    this.load(this.progress.unlocked);
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get totalRects(): number {
    return this.level.solution.length;
  }

  /** Fewer moves, faster finishes and fewer hints score higher. */
  get score(): number {
    const area = this.level.w * this.level.h;
    return Math.max(0, area * 10 - this.moves * 6 - this.timeSec * 2 - this.hintsUsed * 25);
  }

  get best(): LevelBest | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  get state(): BoardState {
    return { w: this.level.w, h: this.level.h, clues: this.level.clues, placed: this.placed };
  }

  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.placed = [];
    this.moves = 0;
    this.hintsUsed = 0;
    this.cheated = false;
    this.practice = false;
    this.over = false;
    this.won = false;
    this.elapsedMs = 0;
    this.startedAt = this.now();
    this.pausedAt = null;
    this.lastTimeSec = -1;
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatJump(index: number): void {
    this.load(index);
    this.practice = true;
  }

  /** Skip cheat: move on without unlocking or saving anything. */
  skip(): void {
    this.load(this.levelIndex + 1);
  }

  tick(): void {
    if (this.over || this.pausedAt !== null) return;
    this.elapsedMs = this.now() - this.startedAt;
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  /** Idempotent freeze used by pause and by open dialogs. */
  pause(frozen: boolean): void {
    const time = this.now();
    if (frozen) {
      if (this.pausedAt !== null) return;
      this.pausedAt = time;
      this.elapsedMs = time - this.startedAt;
      return;
    }
    if (this.pausedAt === null) return;
    this.startedAt += time - this.pausedAt;
    this.pausedAt = null;
  }

  place(rect: Rect): boolean {
    if (this.over) return false;
    const check = validateRect(this.state, rect);
    if (!check.ok) {
      this.events.onToast?.(check.reason);
      return false;
    }
    this.applyRect(rect);
    this.moves += 1;
    if (boardComplete(this.state)) {
      this.finish();
    } else if (findMoves(this.state).length === 0) {
      this.events.onToast?.("No legal moves left - undo or restart.");
    }
    this.events.onHud?.();
    return true;
  }

  removeAt(cell: { r: number; c: number }): boolean {
    if (this.over) return false;
    const index = this.placed.findIndex(
      (rect) =>
        cell.r >= rect.y && cell.r < rect.y + rect.h && cell.c >= rect.x && cell.c < rect.x + rect.w,
    );
    if (index < 0) {
      this.events.onToast?.("No box on that cell.");
      return false;
    }
    this.placed.splice(index, 1);
    this.moves = Math.max(0, this.moves - 1);
    this.events.onHud?.();
    return true;
  }

  undo(): boolean {
    if (this.over) return false;
    if (this.placed.length === 0) {
      this.events.onToast?.("Nothing to undo.");
      return false;
    }
    this.placed.pop();
    this.moves = Math.max(0, this.moves - 1);
    this.events.onHud?.();
    return true;
  }

  clear(): boolean {
    if (this.over) return false;
    this.placed = [];
    this.moves = 0;
    this.hintsUsed = 0;
    this.cheated = false;
    this.elapsedMs = 0;
    this.startedAt = this.now();
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.events.onToast?.("Board cleared.");
    this.events.onHud?.();
    return true;
  }

  /** Highlights one correct box without placing it. */
  hint(): Rect | null {
    if (this.over) return null;
    const rect = this.nextPlaceableRect();
    if (!rect) {
      this.events.onToast?.("No hint available.");
      return null;
    }
    this.hintsUsed += 1;
    this.events.onHud?.();
    return rect;
  }

  /** Cheat: place one correct box. */
  stepCheat(): Rect | null {
    if (this.over) return null;
    const rect = this.nextPlaceableRect();
    if (!rect) {
      this.events.onToast?.("No move left to place.");
      return null;
    }
    this.cheated = true;
    this.applyRect(rect);
    this.moves += 1;
    if (boardComplete(this.state)) this.finish();
    else this.events.onHud?.();
    return rect;
  }

  /** Cheat: reset the board and lay down the stored solution. */
  solveCheat(): void {
    if (this.over) return;
    this.cheated = true;
    this.placed = [];
    for (const rect of this.level.solution) this.applyRect(rect);
    this.moves = this.level.solution.length;
    this.events.onHud?.();
    this.finish();
  }

  /** A solution box that still fits the board, else the biggest legal move. */
  private nextPlaceableRect(): Rect | null {
    for (const rect of this.level.solution) {
      if (this.placed.some((placed) => sameRect(placed, rect))) continue;
      if (validateRect(this.state, rect).ok) return rect;
    }
    const moves = findMoves(this.state);
    let best: Rect | null = null;
    for (const move of moves) {
      if (!best || move.w * move.h > best.w * best.h) best = move;
    }
    return best;
  }

  private applyRect(rect: Rect): void {
    this.placed.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h });
  }

  private finish(): void {
    if (this.over) return;
    const end = this.pausedAt ?? this.now();
    this.elapsedMs = Math.max(this.elapsedMs, end - this.startedAt);
    this.over = true;
    this.won = true;
    const score = this.score;
    const previous = this.best;
    const cheatRun = this.cheated || this.practice;
    const best = !cheatRun && (!previous || score > previous.score);

    if (!cheatRun) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (best) {
        this.progress.best[String(this.levelIndex)] = {
          moves: this.moves,
          timeSec: this.timeSec,
          score,
        };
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
      hintsUsed: this.hintsUsed,
    });
  }
}

function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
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
        moves: Math.max(0, Math.floor(Number(value.moves) || 0)),
        timeSec: Math.max(0, Math.floor(Number(value.timeSec) || 0)),
        score: Math.max(0, Math.floor(Number(value.score) || 0)),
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

/** Level label used by the HUD: "12/100" inside the campaign, "101+" after. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}
