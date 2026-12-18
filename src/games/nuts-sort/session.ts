/*
 * Campaign state for nuts-sort: bolts, selection-independent moves, undo
 * history, clock, stars, hints/add-bolt budgets and saved progress. Pure
 * TypeScript (no Phaser), so it is testable.
 */
import type { NutSortLevel } from "./levels";
import { levelConfig } from "./levels";
import {
  CAP,
  applyMove,
  cloneBolts,
  hasLegalMove,
  isSolved,
  solve,
  starsFor,
  type Bolts,
  type NutMove,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.nuts-sort";
const SETTINGS_KEY = "gamespace.v2.nuts-sort.settings";
const SCHEMA = 1;
export const HINTS_PER_LEVEL = 3;

interface Progress {
  schema: number;
  unlocked: number;
  stars: Record<string, number>;
  bestMoves: Record<string, number>;
}

interface Settings {
  symbols: boolean;
}

export type NutPhase = "playing" | "won" | "lost";
export type LossReason = "time" | "limit" | "blocked" | "stuck";

export interface WinResult {
  level: number;
  moves: number;
  stars: number;
  par: number;
  moveLimit: number;
  timeSec: number;
  best: boolean;
}

export interface LoseResult {
  level: number;
  reason: LossReason;
  moves: number;
}

export interface NutsSortEvents {
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
  onHud?: () => void;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class NutsSortSession {
  levelIndex = 1;
  level: NutSortLevel;
  bolts: Bolts = [];
  moves = 0;
  history: NutMove[] = [];
  hintsLeft = HINTS_PER_LEVEL;
  addBoltLeft = 1;
  phase: NutPhase = "playing";
  lossReason: LossReason | "" = "";
  earnedStars = 0;
  symbols = false;

  private progress: Progress;
  private settings: Settings;
  private clockStart = 0;
  private pauseStart: number | null = null;
  private pauseTotal = 0;
  private lastTimeSec = -1;
  private practice = false;
  private readonly events: NutsSortEvents;
  private readonly now: () => number;

  constructor(events: NutsSortEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.settings = loadSettings();
    this.symbols = this.settings.symbols;
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get timeSec(): number {
    return Math.floor(Math.max(0, this.elapsedMs()) / 1000);
  }

  get remainingMs(): number {
    return this.level.timeLimitSec > 0 ? this.level.timeLimitSec * 1000 - this.elapsedMs() : 0;
  }

  get canUndo(): boolean {
    return this.history.length > 0 && this.lossReason !== "time";
  }

  get canAddBolt(): boolean {
    if (this.addBoltLeft <= 0) return false;
    return this.phase === "playing" || (this.phase === "lost" && (this.lossReason === "blocked" || this.lossReason === "stuck"));
  }

  get bestMoves(): number | null {
    return this.progress.bestMoves[String(this.levelIndex)] ?? null;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(1_000_000, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.bolts = cloneBolts(this.level.start);
    this.moves = 0;
    this.history = [];
    this.hintsLeft = HINTS_PER_LEVEL;
    this.addBoltLeft = this.levelIndex <= 20 ? 2 : 1;
    this.phase = "playing";
    this.lossReason = "";
    this.earnedStars = 0;
    this.clockStart = this.now();
    this.pauseStart = null;
    this.pauseTotal = 0;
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
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  /** Advances the clock; `externalPaused` covers shell pause and dialogs. */
  tick(externalPaused = false): void {
    this.setClockPaused(externalPaused || this.phase !== "playing");
    if (this.phase === "playing" && this.level.timeLimitSec > 0 && this.remainingMs <= 0) {
      this.finishLose("time");
      return;
    }
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  setClockPaused(paused: boolean): void {
    if (paused && this.pauseStart === null) {
      this.pauseStart = this.now();
    } else if (!paused && this.pauseStart !== null) {
      this.pauseTotal += this.now() - this.pauseStart;
      this.pauseStart = null;
    }
  }

  /** Places the top nut of `source` on `target`; returns the move or null. */
  place(source: number, target: number): NutMove | null {
    if (this.phase !== "playing") return null;
    const src = this.bolts[source];
    const dst = this.bolts[target];
    if (!src || !dst || source === target || src.length === 0 || dst.length >= CAP) return null;
    this.history.push([source, target]);
    this.bolts = applyMove(this.bolts, source, target);
    this.moves += 1;
    this.events.onHud?.();
    this.afterMove();
    return [source, target];
  }

  undo(): boolean {
    if (!this.canUndo) return false;
    const move = this.history.pop();
    if (!move) return false;
    this.bolts = applyMove(this.bolts, move[1], move[0]);
    this.moves = Math.max(0, this.moves - 1);
    if (this.phase !== "playing") {
      this.phase = "playing";
      this.lossReason = "";
      this.earnedStars = 0;
    }
    this.events.onHud?.();
    return true;
  }

  addBolt(): boolean {
    if (!this.canAddBolt) return false;
    this.bolts.push([]);
    this.addBoltLeft -= 1;
    if (this.phase === "lost") {
      this.phase = "playing";
      this.lossReason = "";
    }
    this.events.onHud?.();
    return true;
  }

  /** Next solver move; consumes one hint. Null when none is available. */
  hint(): NutMove | null {
    if (this.phase !== "playing" || this.hintsLeft <= 0) return null;
    const path = solve(this.bolts, { nutsPerColor: this.level.nutsPerColor, width: 40, maxDepth: 140 });
    const move = path?.[0];
    if (!move) return null;
    this.hintsLeft -= 1;
    this.events.onHud?.();
    return move;
  }

  toggleSymbols(): boolean {
    this.settings = { symbols: !this.settings.symbols };
    this.symbols = this.settings.symbols;
    saveSettings(this.settings);
    this.events.onHud?.();
    return this.symbols;
  }

  private elapsedMs(): number {
    const now = this.now();
    return now - this.clockStart - this.pauseTotal - (this.pauseStart !== null ? now - this.pauseStart : 0);
  }

  private afterMove(): void {
    if (isSolved(this.bolts, this.level.nutsPerColor)) {
      this.finishWin();
      return;
    }
    if (this.moves >= this.level.moveLimit) {
      this.finishLose("limit");
      return;
    }
    if (!hasLegalMove(this.bolts)) {
      this.finishLose(this.addBoltLeft <= 0 && this.history.length === 0 ? "stuck" : "blocked");
    }
  }

  private finishWin(): void {
    this.phase = "won";
    const stars = starsFor(this.moves, this.level.par, this.level.moveLimit);
    this.earnedStars = stars;
    const key = String(this.levelIndex);
    const practice = this.practice;
    const previousStars = this.progress.stars[key] ?? 0;
    const previousBest = this.progress.bestMoves[key] ?? 0;
    const best = !practice && (previousBest === 0 || this.moves < previousBest);
    if (!practice) {
      if (stars > previousStars) this.progress.stars[key] = stars;
      if (best) this.progress.bestMoves[key] = this.moves;
      if (this.levelIndex >= this.progress.unlocked) this.progress.unlocked = this.levelIndex + 1;
      saveProgress(this.progress);
    }
    this.events.onWin?.({
      level: this.levelIndex,
      moves: this.moves,
      stars,
      par: this.level.par,
      moveLimit: this.level.moveLimit,
      timeSec: this.timeSec,
      best,
    });
  }

  private finishLose(reason: LossReason): void {
    if (this.phase !== "playing") return;
    this.phase = "lost";
    this.lossReason = reason;
    this.events.onLose?.({ level: this.levelIndex, reason, moves: this.moves });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, stars: {}, bestMoves: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA || !Number.isFinite(raw.unlocked)) return freshProgress();
    const stars: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.stars ?? {})) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) stars[key] = Math.max(0, Math.min(3, Math.floor(parsed)));
    }
    const bestMoves: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestMoves ?? {})) {
      const parsed = Number(value);
      if (Number.isFinite(parsed) && parsed > 0) bestMoves[key] = Math.floor(parsed);
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      stars,
      bestMoves,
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

function loadSettings(): Settings {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>;
    return { symbols: raw.symbols === true };
  } catch {
    return { symbols: false };
  }
}

function saveSettings(settings: Settings): void {
  try {
    globalThis.localStorage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage blocked: the toggle still works for this session */
  }
}
