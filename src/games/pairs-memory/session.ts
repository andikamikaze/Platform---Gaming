import {
  type FlipEventType,
  type MemoryRound,
  closeMiss,
  findHintPair,
  findMatchPair,
  flipCard,
  isWin,
  newRound,
  pairsFound,
} from "./logic";
import { type PairsMemoryLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.pairs-memory";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export interface LevelBest {
  moves: number;
  timeSec: number;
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
  best: boolean;
  cheated: boolean;
}

export interface LoseResult {
  level: number;
  moves: number;
  timeSec: number;
  reason: string;
}

export interface PairsMemoryEvents {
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

/** Campaign state: card table, clock, moves and saved progress. */
export class PairsMemorySession {
  levelIndex = 1;
  level: PairsMemoryLevel;
  round: MemoryRound;
  over = false;
  won = false;

  private progress: Progress;
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private practice = false;
  private readonly events: PairsMemoryEvents;
  private readonly now: () => number;

  constructor(events: PairsMemoryEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.round = newRound(this.level.cols, this.level.rows, this.level.seed);
    this.start(this.progress.unlocked);
  }

  get cols(): number {
    return this.level.cols;
  }

  get rows(): number {
    return this.level.rows;
  }

  get deck(): readonly number[] {
    return this.round.deck;
  }

  get open(): readonly number[] {
    return this.round.open;
  }

  get matched(): readonly number[] {
    return this.round.matched;
  }

  get moves(): number {
    return this.round.moves;
  }

  get moveLimit(): number {
    return this.level.moves;
  }

  get timeLimit(): number {
    return this.level.time;
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get timeLeft(): number {
    return Math.max(0, this.timeLimit - this.timeSec);
  }

  get pairsTotal(): number {
    return Math.floor((this.level.cols * this.level.rows) / 2);
  }

  get pairsMatched(): number {
    return pairsFound(this.round);
  }

  get best(): LevelBest | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.round = newRound(this.level.cols, this.level.rows, this.level.seed);
    this.over = false;
    this.won = false;
    this.startedAt = this.now();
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
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; wins never save progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  tick(): void {
    if (this.over || this.startedAt === null || this.pausedAt !== null) return;
    this.elapsedMs = this.now() - this.startedAt;
    this.round.time = this.timeSec;
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
    if (seconds >= this.timeLimit) {
      this.finish(false, false, `Time ran out with ${this.pairsTotal - this.pairsMatched} pairs still hidden.`);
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

  flip(index: number): FlipEventType {
    if (this.over) return "locked";
    const result = flipCard(this.round, index);
    this.round = result.round;
    const type = result.event.type;
    if (type === "win") this.finish(true, this.practice);
    else this.events.onHud?.();
    return type;
  }

  /** Closes a mismatched pair and applies the move-budget loss check. */
  resolveMiss(): void {
    this.round = closeMiss(this.round);
    if (this.over) return;
    if (this.round.moves >= this.moveLimit) {
      this.finish(false, false, `Move budget used up with ${this.pairsTotal - this.pairsMatched} pairs still hidden.`);
      return;
    }
    this.events.onHud?.();
  }

  hintPair(): [number, number] | null {
    return this.over ? null : findHintPair(this.round);
  }

  /** Matches one hidden pair; a win this way is flagged as cheated. */
  matchPairCheat(): boolean {
    if (this.over) return false;
    const pair = findMatchPair(this.round);
    if (!pair) return false;
    for (const index of pair) {
      this.round = flipCard(this.round, index).round;
    }
    if (isWin(this.round)) this.finish(true, true);
    else this.events.onHud?.();
    return true;
  }

  addTime(seconds: number): void {
    this.elapsedMs = Math.max(0, this.elapsedMs - seconds * 1000);
    if (this.startedAt !== null && this.pausedAt === null) this.startedAt = this.now() - this.elapsedMs;
    this.round.time = this.timeSec;
    this.events.onHud?.();
  }

  resetMoves(): void {
    this.round.moves = 0;
    this.events.onHud?.();
  }

  private finish(won: boolean, cheated: boolean, reason = ""): void {
    if (this.over) return;
    this.over = true;
    this.won = won;
    const moves = this.moves;
    const timeSec = this.timeSec;
    let best = false;

    if (won && !cheated) {
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      const key = String(this.levelIndex);
      const previous = this.progress.best[key];
      if (!previous || moves < previous.moves || (moves === previous.moves && timeSec < previous.timeSec)) {
        this.progress.best[key] = { moves, timeSec };
        best = true;
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    if (won) {
      this.events.onWin?.({ level: this.levelIndex, moves, timeSec, best, cheated });
    } else {
      this.events.onLose?.({ level: this.levelIndex, moves, timeSec, reason });
    }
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
        moves: Math.max(0, Math.floor(Number(value.moves) || 0)),
        timeSec: Math.max(0, Math.floor(Number(value.timeSec) || 0)),
      };
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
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
