/*
 * Campaign state for minesweeper: board, flags, clock, cheats and saved
 * progress. Pure TypeScript (no Phaser), so it is testable headlessly.
 */
import type { MinesweeperLevel } from "./levels";
import { levelConfig } from "./levels";
import {
  type Cell,
  type MineState,
  buildBoard,
  countCells,
  floodReveal,
  hintCell,
  isCleared,
  makeState,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.minesweeper";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  /** Best time in seconds per level index. */
  completed: Record<string, number>;
}

export type MinesweeperPhase = "ready" | "playing" | "won" | "lost";

export interface WinResult {
  level: number;
  timeSec: number;
  cleared: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface LoseResult {
  level: number;
  timeSec: number;
}

export interface MinesweeperEvents {
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
  onHud?: () => void;
}

export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class MinesweeperSession {
  levelIndex = 1;
  level: MinesweeperLevel;
  state: MineState;
  phase: MinesweeperPhase = "ready";
  flagMode = false;
  cheatXray = false;
  cheatFreeze = false;
  cheated = false;
  deadX = -1;
  deadY = -1;

  private progress: Progress;
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private holdAt: number | null = null;
  private paused = false;
  private lastTimeSec = -1;
  private practice = false;
  private readonly events: MinesweeperEvents;
  private readonly now: () => number;

  constructor(events: MinesweeperEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.state = makeState(this.level.cols, this.level.rows);
    this.start(this.progress.unlocked);
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get cleared(): number {
    return countCells(this.state.revealed);
  }

  get minesLeft(): number {
    const total = this.phase === "ready" ? this.level.mines : countCells(this.state.mines);
    return Math.max(0, total - countCells(this.state.flags));
  }

  get best(): number | null {
    return this.progress.completed[String(this.levelIndex)] ?? null;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get over(): boolean {
    return this.phase === "won" || this.phase === "lost";
  }

  start(index: number, force = false): void {
    this.levelIndex = Math.max(1, force ? Math.floor(index) : Math.min(this.unlocked, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.state = makeState(this.level.cols, this.level.rows);
    this.phase = "ready";
    this.flagMode = false;
    this.cheatXray = false;
    this.cheatFreeze = false;
    this.cheated = false;
    this.deadX = -1;
    this.deadY = -1;
    this.startedAt = null;
    this.elapsedMs = 0;
    this.holdAt = null;
    this.paused = false;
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
    this.start(Math.min(this.unlocked, this.levelIndex + 1));
  }

  previous(): void {
    this.start(this.levelIndex - 1);
  }

  /** Loads any level for practice; progress, best and unlocks are never saved. */
  cheatJump(index: number): void {
    this.start(index, true);
    this.practice = true;
    this.cheated = true;
    this.events.onHud?.();
  }

  /** Checkpoint for the shared pause menu. */
  saveState(): unknown {
    return {
      levelIndex: this.levelIndex,
      state: {
        cols: this.state.cols,
        rows: this.state.rows,
        mines: this.state.mines.map((row) => [...row]),
        revealed: this.state.revealed.map((row) => [...row]),
        flags: this.state.flags.map((row) => [...row]),
      },
      phase: this.phase,
      flagMode: this.flagMode,
      cheatXray: this.cheatXray,
      cheatFreeze: this.cheatFreeze,
      cheated: this.cheated,
      deadX: this.deadX,
      deadY: this.deadY,
      elapsedMs: this.elapsedMs,
    };
  }

  loadState(state: unknown): void {
    if (!state || typeof state !== "object") return;
    const saved = state as {
      levelIndex?: number;
      state?: MineState;
      phase?: MinesweeperPhase;
      flagMode?: boolean;
      cheatXray?: boolean;
      cheatFreeze?: boolean;
      cheated?: boolean;
      deadX?: number;
      deadY?: number;
      elapsedMs?: number;
    };
    if (!saved.state || !Array.isArray(saved.state.mines)) return;

    this.levelIndex = Math.max(1, Math.floor(saved.levelIndex ?? this.levelIndex));
    this.level = levelConfig(this.levelIndex);
    this.state = {
      cols: saved.state.cols,
      rows: saved.state.rows,
      mines: saved.state.mines.map((row) => [...row]),
      revealed: saved.state.revealed.map((row) => [...row]),
      flags: saved.state.flags.map((row) => [...row]),
    };
    this.phase = saved.phase ?? "ready";
    this.flagMode = Boolean(saved.flagMode);
    this.cheatXray = Boolean(saved.cheatXray);
    this.cheatFreeze = Boolean(saved.cheatFreeze);
    this.cheated = Boolean(saved.cheated);
    this.deadX = saved.deadX ?? -1;
    this.deadY = saved.deadY ?? -1;
    this.elapsedMs = Math.max(0, saved.elapsedMs ?? 0);
    this.startedAt = this.phase === "playing" ? this.now() - this.elapsedMs : null;
    this.holdAt = null;
    this.paused = false;
    this.lastTimeSec = -1;
    this.events.onHud?.();
  }

  tick(): void {
    if (this.startedAt === null || this.phase !== "playing") return;
    if (this.paused || this.holdAt !== null) return;
    this.elapsedMs = this.now() - this.startedAt;
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  pause(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    const stamp = this.now();
    if (paused) {
      if (this.holdAt === null) this.holdAt = stamp;
      return;
    }
    if (this.holdAt !== null && !this.cheatFreeze) {
      if (this.startedAt !== null) this.startedAt += stamp - this.holdAt;
      this.holdAt = null;
    }
  }

  /** Reveals (x, y). Returns "ignored" | "revealed" | "won" | "lost". */
  reveal(x: number, y: number): "ignored" | "revealed" | "won" | "lost" {
    if (this.phase === "won" || this.phase === "lost") return "ignored";
    if (x < 0 || y < 0 || x >= this.level.cols || y >= this.level.rows) return "ignored";
    if (this.state.revealed[y]?.[x] || this.state.flags[y]?.[x]) return "ignored";

    if (this.phase === "ready") {
      // Mines go in AFTER the first reveal: the clicked 3x3 zone is safe.
      const mines = buildBoard(this.level, x, y);
      this.state = makeState(this.level.cols, this.level.rows, mines);
      this.phase = "playing";
      this.startedAt = this.now() - this.elapsedMs;
      this.holdAt = this.cheatFreeze ? this.now() : null;
    }

    if (this.state.mines[y]?.[x]) {
      this.state.revealed[y]![x] = 1;
      this.lose(x, y);
      return "lost";
    }

    this.state = floodReveal(this.state, x, y);
    this.events.onHud?.();
    if (isCleared(this.state)) {
      this.win();
      return "won";
    }
    return "revealed";
  }

  toggleFlag(x: number, y: number): boolean {
    if (this.over) return false;
    if (x < 0 || y < 0 || x >= this.level.cols || y >= this.level.rows) return false;
    if (this.state.revealed[y]?.[x]) return false;
    this.state.flags[y]![x] = this.state.flags[y]?.[x] ? 0 : 1;
    this.events.onHud?.();
    return true;
  }

  toggleFlagMode(): boolean {
    this.flagMode = !this.flagMode;
    this.events.onHud?.();
    return this.flagMode;
  }

  /** Hint: a proven-safe cell, else the first hidden safe cell. */
  hint(): Cell | null {
    if (this.over) return null;
    if (this.phase === "ready") {
      return { x: Math.floor(this.level.cols / 2), y: Math.floor(this.level.rows / 2) };
    }
    const proven = hintCell(this.state, this.level.mines);
    if (proven) return proven;
    for (let y = 0; y < this.level.rows; y += 1) {
      for (let x = 0; x < this.level.cols; x += 1) {
        if (!this.state.revealed[y]?.[x] && !this.state.flags[y]?.[x] && !this.state.mines[y]?.[x]) {
          return { x, y };
        }
      }
    }
    return null;
  }

  toggleXray(): boolean {
    this.cheatXray = !this.cheatXray;
    this.cheated = true;
    this.events.onHud?.();
    return this.cheatXray;
  }

  toggleFreeze(): boolean {
    this.cheatFreeze = !this.cheatFreeze;
    this.cheated = true;
    const stamp = this.now();
    if (this.cheatFreeze) {
      if (this.holdAt === null) this.holdAt = stamp;
    } else if (this.holdAt !== null && !this.paused) {
      if (this.startedAt !== null) this.startedAt += stamp - this.holdAt;
      this.holdAt = null;
    }
    this.events.onHud?.();
    return this.cheatFreeze;
  }

  /** Cheat: ensure the board exists, then flag every mine. */
  flagAll(): boolean {
    if (this.over) return false;
    this.ensureBoard();
    for (let y = 0; y < this.level.rows; y += 1) {
      for (let x = 0; x < this.level.cols; x += 1) {
        if (this.state.mines[y]?.[x]) this.state.flags[y]![x] = 1;
      }
    }
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  /** Cheat: ensure the board exists, reveal every safe cell and win. */
  revealAll(safe?: Cell): "ignored" | "won" {
    if (this.over) return "ignored";
    this.ensureBoard(safe);
    for (let y = 0; y < this.level.rows; y += 1) {
      for (let x = 0; x < this.level.cols; x += 1) {
        if (!this.state.mines[y]?.[x]) this.state.revealed[y]![x] = 1;
      }
    }
    this.cheated = true;
    this.win();
    return "won";
  }

  private ensureBoard(safe?: Cell): void {
    if (this.phase !== "ready") return;
    const x = safe?.x ?? Math.floor(this.level.cols / 2);
    const y = safe?.y ?? Math.floor(this.level.rows / 2);
    const mines = buildBoard(this.level, x, y);
    this.state = makeState(this.level.cols, this.level.rows, mines);
    this.phase = "playing";
    this.startedAt = this.now() - this.elapsedMs;
    this.holdAt = this.cheatFreeze ? this.now() : null;
  }

  private refreshClock(): void {
    if (this.startedAt !== null && this.holdAt === null && !this.paused) {
      this.elapsedMs = this.now() - this.startedAt;
    }
  }

  private win(): void {
    this.refreshClock();
    this.phase = "won";
    for (let y = 0; y < this.level.rows; y += 1) {
      for (let x = 0; x < this.level.cols; x += 1) {
        if (this.state.mines[y]?.[x]) this.state.flags[y]![x] = 1;
      }
    }

    const timeSec = this.timeSec;
    const previous = this.best;
    const best = !this.cheated && (previous === null || timeSec < previous);

    if (!this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (best) this.progress.completed[String(this.levelIndex)] = timeSec;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      timeSec,
      cleared: this.cleared,
      best,
      cheated: this.cheated,
      campaignComplete: this.levelIndex === 100,
    });
  }

  private lose(x: number, y: number): void {
    this.refreshClock();
    this.phase = "lost";
    this.deadX = x;
    this.deadY = y;
    this.events.onHud?.();
    this.events.onLose?.({ level: this.levelIndex, timeSec: this.timeSec });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, completed: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const completed: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.completed ?? {})) {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) completed[key] = value;
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      completed,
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
