/*
 * Campaign session for odd-one-out: level, per-round countdown, score and the
 * saved best level. Ported from the singleplayer state machine in
 * Gaming/odd-one-out.js. No Phaser, no DOM.
 */
import { CAMPAIGN_LEVELS, type OddOneOutLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.odd-one-out";
const SCHEMA = 1;
const MAX_LEVEL = 9999;
const MAX_TIMER_MS = 120_000;

export interface OddProgress {
  schema: number;
  highestCleared: number;
  endlessBest: number;
}

export interface OddReveal {
  picked: number;
  correct: boolean;
  oddIndex: number;
  /** Timestamp when the reveal is over. */
  until: number;
  nextLevel: number;
  /** Timer fraction captured at answer time, so the bar stops during reveal. */
  fraction: number;
  /** True once the retry dialog has been handed to the scene. */
  dialogShown: boolean;
}

export type OddTick = "timeout" | "advance" | "result" | null;
export type OddPick = "correct" | "wrong" | "ignored";

export interface OddOneOutSessionOptions {
  now?: () => number;
}

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value)));
}

/** Resume on the next uncleared level, like the other migrated campaigns. */
function resumeIndex(progress: OddProgress): number {
  if (progress.highestCleared >= CAMPAIGN_LEVELS) {
    return clampLevel(Math.max(CAMPAIGN_LEVELS + 1, progress.endlessBest));
  }
  return clampLevel(progress.highestCleared + 1);
}

/** One round of Odd One Out: 4-6 pictures, exactly one odd, one countdown. */
export class OddOneOutSession {
  levelIndex: number;
  level: OddOneOutLevel;
  phase: "playing" | "reveal" = "playing";
  score = 0;
  cheated = false;
  frozen = false;
  reveal: OddReveal | null = null;

  private progress: OddProgress;
  private deadline: number;
  private frozenLeft: number;
  private pausedAt: number | null = null;
  private practice = false;
  private readonly now: () => number;

  constructor(options: OddOneOutSessionOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.progress = loadProgress();
    this.levelIndex = resumeIndex(this.progress);
    this.level = levelConfig(this.levelIndex);
    this.deadline = this.now() + this.level.timerMs;
    this.frozenLeft = this.level.timerMs;
  }

  get bestLevel(): number {
    if (this.progress.highestCleared >= CAMPAIGN_LEVELS) {
      return Math.max(CAMPAIGN_LEVELS, this.progress.endlessBest);
    }
    return this.progress.highestCleared;
  }

  get remainingMs(): number {
    if (this.frozen) return this.frozenLeft;
    return Math.max(0, this.deadline - this.now());
  }

  get timeLeftSec(): number {
    return Math.ceil(this.remainingMs / 1000);
  }

  get timeFraction(): number {
    const total = this.level.timerMs || 1;
    return Math.max(0, Math.min(1, this.remainingMs / total));
  }

  get paused(): boolean {
    return this.pausedAt !== null;
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.phase = "playing";
    this.reveal = null;
    this.frozen = false;
    this.frozenLeft = this.level.timerMs;
    this.deadline = this.now() + this.level.timerMs;
    this.pausedAt = null;
    this.practice = false;
  }

  /** Loads any level for practice; cleared rounds never save progress. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.score = 0;
    this.cheated = false;
    this.start(1);
  }

  retry(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Picks a cell (0-based). Returns what happened. */
  pick(index: number): OddPick {
    if (this.phase !== "playing" || this.paused) return "ignored";
    if (!Number.isInteger(index) || index < 0 || index >= this.level.items.length) return "ignored";
    if (!this.frozen && this.now() > this.deadline + 300) return "ignored";
    return this.resolve(index);
  }

  /** Advances the countdown / reveal. The scene calls this once per frame. */
  tick(): OddTick {
    if (this.paused) return null;
    const now = this.now();
    if (this.phase === "playing") {
      if (!this.frozen && now >= this.deadline) {
        this.resolve(-1);
        return "timeout";
      }
      return null;
    }

    const reveal = this.reveal;
    if (!reveal || now < reveal.until) return null;
    if (reveal.correct) {
      this.start(reveal.nextLevel);
      return "advance";
    }
    if (!reveal.dialogShown) {
      reveal.dialogShown = true;
      return "result";
    }
    return null;
  }

  /** Freezes the deadline while a dialog or the pause overlay is open. */
  pause(paused: boolean): void {
    const now = this.now();
    if (paused) {
      if (this.pausedAt === null) this.pausedAt = now;
      return;
    }
    if (this.pausedAt === null) return;
    const held = now - this.pausedAt;
    this.pausedAt = null;
    if (!this.frozen) this.deadline += held;
  }

  /** Cheat: stop / resume the countdown. */
  freezeCheat(): void {
    if (this.phase !== "playing") return;
    const now = this.now();
    if (this.frozen) {
      this.deadline = now + this.frozenLeft;
      this.frozen = false;
    } else {
      this.frozenLeft = Math.max(0, Math.min(MAX_TIMER_MS, this.deadline - now));
      this.frozen = true;
    }
    this.cheated = true;
  }

  /** Cheat: +10 seconds (also while frozen). */
  addTimeCheat(ms = 10_000): void {
    if (this.phase !== "playing") return;
    const now = this.now();
    if (this.frozen) this.frozenLeft = Math.min(MAX_TIMER_MS, this.frozenLeft + ms);
    else this.deadline = Math.min(now + MAX_TIMER_MS, this.deadline + ms);
    this.cheated = true;
  }

  /** Cheat: answer the round automatically. */
  autoCheat(): OddPick {
    if (this.phase !== "playing") return "ignored";
    this.cheated = true;
    return this.resolve(this.level.oddIndex);
  }

  markAssisted(): void {
    this.cheated = true;
  }

  private resolve(picked: number): OddPick {
    const now = this.now();
    const correct = picked === this.level.oddIndex;
    const fraction = this.timeFraction;
    if (correct) {
      this.score += 1;
      this.persistClear(this.levelIndex);
    }
    this.phase = "reveal";
    this.reveal = {
      picked,
      correct,
      oddIndex: this.level.oddIndex,
      until: now + (correct ? 900 : 1500),
      nextLevel: correct ? this.levelIndex + 1 : this.levelIndex,
      fraction,
      dialogShown: false,
    };
    return correct ? "correct" : "wrong";
  }

  private persistClear(level: number): void {
    if (this.practice) return;
    if (level <= CAMPAIGN_LEVELS) {
      this.progress.highestCleared = Math.max(this.progress.highestCleared, level);
    } else {
      this.progress.highestCleared = Math.max(this.progress.highestCleared, CAMPAIGN_LEVELS);
      this.progress.endlessBest = Math.max(this.progress.endlessBest, level);
    }
    saveProgress(this.progress);
  }
}

function freshProgress(): OddProgress {
  return { schema: SCHEMA, highestCleared: 0, endlessBest: CAMPAIGN_LEVELS };
}

function loadProgress(): OddProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<OddProgress> | null;
    if (raw && raw.schema === SCHEMA) {
      return {
        schema: SCHEMA,
        highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, Math.floor(Number(raw.highestCleared) || 0))),
        endlessBest: Math.max(CAMPAIGN_LEVELS, Math.floor(Number(raw.endlessBest) || CAMPAIGN_LEVELS)),
      };
    }
  } catch {
    /* storage blocked or malformed: start fresh */
  }
  return freshProgress();
}

function saveProgress(progress: OddProgress): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, progress.highestCleared | 0)),
        endlessBest: Math.max(CAMPAIGN_LEVELS, progress.endlessBest | 0),
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
