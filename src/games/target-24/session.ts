/*
 * Target 24 campaign state: tiles, merges, undo history, countdown and
 * progress. Rules live in logic.ts; this file is the play session around them
 * (no Phaser, no DOM).
 */
import {
  CAMPAIGN_LEVELS,
  EPS,
  TARGET,
  TIME_LIMIT_SECONDS,
  type Op,
  applyOp,
  fmt,
  solveExpr,
  solveSteps,
} from "./logic";
import { type Target24Level, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.target-24";
const SCHEMA = 1;
const TIME_LIMIT_MS = TIME_LIMIT_SECONDS * 1000;
/** Legacy mercy window after a wrong final answer or a failed clock. */
const MERCY_MS = 20_000;

export interface Tile {
  v: number;
  expr: string;
}

export type SessionStatus = "playing" | "cleared" | "failed";
export type FeedbackTone = "" | "good" | "bad";

export interface LevelResult {
  kind: "cleared" | "failed";
  level: number;
  reason: string;
  cleared: number;
  best: boolean;
}

export interface HintStep {
  a: number;
  b: number;
  op: Op;
}

export interface Target24Events {
  onHud?: () => void;
  onResult?: (result: LevelResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestCleared: number;
}

/** One Target 24 run: current puzzle, merge history, clock and progress. */
export class Target24Session {
  levelIndex = 1;
  level: Target24Level;
  tiles: Tile[] = [];
  history: Tile[][] = [];
  selectedTile = -1;
  selectedOp: Op | null = null;
  cleared = 0;
  status: SessionStatus = "playing";
  remainingMs = TIME_LIMIT_MS;
  started = false;
  feedback = "";
  feedbackTone: FeedbackTone = "";

  private progress: Progress;
  private readonly events: Target24Events;
  private lastSecond = -1;
  private practice = false;

  constructor(events: Target24Events = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.begin(this.progress.unlocked);
  }

  get bestCleared(): number {
    return Math.max(this.progress.bestCleared, this.cleared);
  }

  get timeLeftSec(): number {
    return Math.max(0, Math.ceil(this.remainingMs / 1000));
  }

  get timerRatio(): number {
    return Math.max(0, Math.min(1, this.remainingMs / TIME_LIMIT_MS));
  }

  get statusLabel(): string {
    if (this.status === "cleared") return "Cleared";
    if (this.status === "failed") return "Failed";
    return this.started ? "Playing" : "Ready";
  }

  get levelLabel(): string {
    return this.levelIndex <= CAMPAIGN_LEVELS
      ? `${this.levelIndex}/${CAMPAIGN_LEVELS}`
      : `${this.levelIndex}+`;
  }

  /* -------------------------------- flow -------------------------------- */

  /** Loads a level. Never emits HUD events (callers refresh after). */
  begin(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.tiles = this.level.numbers.map((v) => ({ v, expr: "" }));
    this.history = [];
    this.selectedTile = -1;
    this.selectedOp = null;
    this.status = "playing";
    this.remainingMs = TIME_LIMIT_MS;
    this.started = false;
    this.feedback = "";
    this.feedbackTone = "";
    this.lastSecond = -1;
    this.practice = false;
  }

  /** Pause-menu "Replay" (legacy R key): back to the first unlocked level. */
  restartRun(): void {
    this.cleared = 0;
    this.begin(this.progress.unlocked);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts a fresh run at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.cleared = 0;
    this.begin(1);
  }

  retry(): void {
    this.begin(this.levelIndex);
    this.events.onHud?.();
  }

  next(): void {
    this.begin(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /* -------------------------------- clock -------------------------------- */

  /** Advances the countdown; starts on the first tile/operator tap. */
  tick(deltaMs: number): void {
    if (this.status !== "playing" || !this.started || deltaMs <= 0) return;
    const dt = Math.min(1000, deltaMs);
    this.remainingMs = Math.max(0, this.remainingMs - dt);
    const second = this.timeLeftSec;
    if (second !== this.lastSecond) {
      this.lastSecond = second;
      this.events.onHud?.();
    }
    if (this.remainingMs <= 0) this.fail("Out of time");
  }

  /* ------------------------------- moves -------------------------------- */

  tapTile(index: number): void {
    if (this.status !== "playing") return;
    const tile = this.tiles[index];
    if (!tile) return;
    this.started = true;
    if (this.selectedOp === null) {
      if (this.selectedTile === index) {
        this.clearSelection();
        return;
      }
      this.selectedTile = index;
      return;
    }
    if (this.selectedTile === -1) {
      this.selectedTile = index;
      return;
    }
    if (this.selectedTile === index) {
      this.clearSelection();
      return;
    }
    this.merge(this.selectedTile, index, this.selectedOp);
  }

  tapOp(op: Op): void {
    if (this.status !== "playing") return;
    this.started = true;
    this.selectedOp = op;
  }

  /** Merges two tiles. Returns true when the board changed. */
  merge(i: number, j: number, op: Op): boolean {
    if (this.status !== "playing" || i === j) return false;
    const a = this.tiles[i];
    const b = this.tiles[j];
    if (!a || !b) return false;
    if (op === "/" && Math.abs(b.v) < EPS) {
      this.feedback = "Cannot divide by zero.";
      this.feedbackTone = "bad";
      this.clearSelection();
      return false;
    }

    this.history.push(this.tiles.map((tile) => ({ ...tile })));
    const value = applyOp(a.v, b.v, op);
    const expr = `(${a.expr || fmt(a.v)} ${op} ${b.expr || fmt(b.v)})`;
    const rest = this.tiles.filter((_, k) => k !== i && k !== j);
    this.tiles = [...rest, { v: value, expr }];
    this.clearSelection();
    this.feedback = "";
    this.feedbackTone = "";
    if (this.tiles.length === 1) this.resolve();
    return true;
  }

  undo(): boolean {
    if (this.status === "cleared") return false;
    const previous = this.history.pop();
    if (!previous) return false;
    this.tiles = previous.map((tile) => ({ ...tile }));
    if (this.status === "failed") {
      this.status = "playing";
      this.remainingMs = Math.max(this.remainingMs, MERCY_MS);
    }
    this.clearSelection();
    this.feedback = "";
    this.feedbackTone = "";
    this.events.onHud?.();
    return true;
  }

  /** Legacy Reset: restores the original four numbers (or reloads the level). */
  reset(): void {
    if (this.status !== "playing" || this.history.length === 0) {
      this.begin(this.levelIndex);
    } else {
      const first = this.history[0];
      if (first) this.tiles = first.map((tile) => ({ ...tile }));
      this.history = [];
      this.clearSelection();
      this.feedback = "";
      this.feedbackTone = "";
    }
    this.events.onHud?.();
  }

  skip(): void {
    if (this.status === "playing") {
      this.fail("Skipped");
    } else if (this.status === "failed") {
      this.begin(this.levelIndex);
      this.events.onHud?.();
    } else {
      this.begin(this.levelIndex + 1);
      this.events.onHud?.();
    }
  }

  /* -------------------------------- hints ------------------------------- */

  hint(): HintStep | null {
    if (this.status !== "playing") return null;
    const steps = solveSteps(this.tiles.map((tile) => tile.v));
    const first = steps?.[0];
    return first ? { a: first.a, b: first.b, op: first.op } : null;
  }

  reveal(): string {
    return solveExpr(this.tiles.map((tile) => tile.v));
  }

  /* -------------------------------- cheats ------------------------------ */

  solveCheat(): void {
    if (this.status === "cleared") return;
    this.status = "playing";
    this.tiles = [{ v: TARGET, expr: "24 (cheat)" }];
    this.history = [];
    this.clearSelection();
    this.resolve();
  }

  resetTimerCheat(): void {
    this.remainingMs = TIME_LIMIT_MS;
    this.lastSecond = -1;
    this.events.onHud?.();
  }

  levelUpCheat(): void {
    if (this.status !== "cleared") {
      this.cleared += 1;
      this.progress.bestCleared = Math.max(this.progress.bestCleared, this.cleared);
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      saveProgress(this.progress);
    }
    this.begin(this.levelIndex + 1);
    this.events.onHud?.();
  }

  gotoLevel(level: number): void {
    this.begin(level);
    this.practice = true;
    this.events.onHud?.();
  }

  /* ------------------------------- helpers ------------------------------ */

  clearSelection(): void {
    this.selectedTile = -1;
    this.selectedOp = null;
  }

  private resolve(): void {
    const finalTile = this.tiles[0];
    if (!finalTile) return;
    if (Math.abs(finalTile.v - TARGET) < EPS) {
      this.status = "cleared";
      const best = !this.practice && this.cleared + 1 > this.progress.bestCleared;
      if (!this.practice) {
        this.cleared += 1;
        this.progress.bestCleared = Math.max(this.progress.bestCleared, this.cleared);
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        saveProgress(this.progress);
      }
      this.feedback = `24! ${finalTile.expr} = 24`;
      this.feedbackTone = "good";
      this.events.onHud?.();
      this.events.onResult?.({
        kind: "cleared",
        level: this.levelIndex,
        reason: "Solved",
        cleared: this.cleared,
        best,
      });
      return;
    }
    this.feedback = `That makes ${fmt(finalTile.v)}, not 24. Undo and retry!`;
    this.feedbackTone = "bad";
    this.remainingMs = Math.max(this.remainingMs, MERCY_MS);
  }

  private fail(reason: string): void {
    if (this.status !== "playing") return;
    this.status = "failed";
    this.clearSelection();
    this.feedback = `${reason} - try again.`;
    this.feedbackTone = "bad";
    this.events.onHud?.();
    this.events.onResult?.({ kind: "failed", level: this.levelIndex, reason, cleared: this.cleared, best: false });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestCleared: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestCleared: Math.max(0, Math.floor(Number(raw.bestCleared) || 0)),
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
