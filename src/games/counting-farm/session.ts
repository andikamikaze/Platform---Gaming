/*
 * Counting Farm campaign state: current round, clock, stars, cheats and
 * saved progress. Rules live in logic.ts; this file is the play session
 * around them (no Phaser, no DOM).
 */
import { type CountingFarmLevel, MAX_LEVEL, mulberry32 } from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.counting-farm";
const SCHEMA = 1;
const REVEAL_MS = 1500;
const SKIP_MS = 900;

export type CountingFarmPhase = "playing" | "reveal";
export type AnswerOutcome = "right" | "wrong" | "ignored";
export type TickResult = "none" | "timeout" | "advanced";

export interface CountingFarmPick {
  value: number | null;
  correct: boolean;
  timeout?: boolean;
  skipped?: boolean;
}

export interface CountingFarmEvents {
  onHud?: () => void;
}

interface CountingFarmProgress {
  schema: number;
  /** Next level to play; also the highest level reached. */
  unlocked: number;
  /** Total correct answers across the campaign. */
  stars: number;
  /** Fastest correct answer per level, in milliseconds. */
  best: Record<string, number>;
}

/** Campaign state around one Counting Farm run. */
export class CountingFarmSession {
  levelIndex = 1;
  level: CountingFarmLevel;
  phase: CountingFarmPhase = "playing";
  stars = 0;
  lastPick: CountingFarmPick | null = null;
  fiftyHidden: number | null = null;
  reveal = false;

  private progress: CountingFarmProgress;
  private elapsedMs = 0;
  private remainingMs = 0;
  private advanceInMs = 0;
  private practice = false;
  private readonly events: CountingFarmEvents;

  constructor(events: CountingFarmEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.stars = this.progress.stars;
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    this.resetClock();
  }

  get timeLimitMs(): number {
    return this.level.timer * 1000;
  }

  get timeLeftMs(): number {
    return Math.max(0, this.remainingMs);
  }

  get timeLeftSec(): number {
    return Math.ceil(this.timeLeftMs / 1000);
  }

  get timed(): boolean {
    return this.level.timer > 0;
  }

  get bestMs(): number | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  /** Loads a level and resets the round clock. Never emits HUD events. */
  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index) || 1));
    this.level = levelConfig(this.levelIndex);
    this.phase = "playing";
    this.lastPick = null;
    this.fiftyHidden = null;
    this.practice = false;
    this.resetClock();
  }

  /** Loads any level for practice; progress and bests are never saved. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.stars = 0;
    this.reveal = false;
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Advances the round clock and the post-answer delay. */
  tick(deltaMs: number): TickResult {
    const delta = Math.max(0, deltaMs);
    if (this.phase === "reveal") {
      this.advanceInMs -= delta;
      if (this.advanceInMs <= 0) {
        this.advance();
        return "advanced";
      }
      return "none";
    }

    this.elapsedMs += delta;
    if (this.level.timer > 0) {
      this.remainingMs -= delta;
      if (this.remainingMs <= 0) {
        this.remainingMs = 0;
        this.timeout();
        return "timeout";
      }
    }
    return "none";
  }

  answer(value: number): AnswerOutcome {
    if (this.phase !== "playing" || !this.level.options.includes(value) || value === this.fiftyHidden) {
      return "ignored";
    }
    const correct = value === this.level.correct;
    this.lastPick = { value, correct };
    this.phase = "reveal";
    this.advanceInMs = REVEAL_MS;

    if (correct && !this.practice) {
      this.stars += 1;
      this.progress.stars = this.stars;
      const key = String(this.levelIndex);
      const previous = this.progress.best[key];
      if (previous === undefined || this.elapsedMs < previous) {
        this.progress.best[key] = Math.round(this.elapsedMs);
      }
    }
    if (!this.practice) {
      this.unlockNext();
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    return correct ? "right" : "wrong";
  }

  /** Cheat: add a star to the run. */
  addStar(): void {
    if (this.practice) return;
    this.stars += 1;
    this.progress.stars = this.stars;
    saveProgress(this.progress);
    this.events.onHud?.();
  }

  /** Cheat: skip the round; it still unlocks the next level like a reveal. */
  skip(): boolean {
    if (this.phase !== "playing") return false;
    this.lastPick = { value: null, correct: false, skipped: true };
    this.phase = "reveal";
    this.advanceInMs = SKIP_MS;
    if (!this.practice) {
      this.unlockNext();
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    return true;
  }

  /** Cheat: hide one wrong option for this round. Returns the hidden value. */
  fifty(): number | null {
    if (this.phase !== "playing" || this.fiftyHidden !== null) return null;
    const wrong = this.level.options.filter((value) => value !== this.level.correct);
    if (wrong.length === 0) return null;
    const random = mulberry32((this.level.layoutSeed ^ (this.levelIndex * 2654435761)) >>> 0);
    const hidden = wrong[Math.floor(random() * wrong.length)] ?? null;
    this.fiftyHidden = hidden;
    this.events.onHud?.();
    return hidden;
  }

  /** Cheat: highlight the answer until toggled off. */
  toggleReveal(): boolean {
    this.reveal = !this.reveal;
    this.events.onHud?.();
    return this.reveal;
  }

  private resetClock(): void {
    this.elapsedMs = 0;
    this.remainingMs = this.level.timer * 1000;
    this.advanceInMs = 0;
  }

  private unlockNext(): void {
    this.progress.unlocked = Math.min(MAX_LEVEL, Math.max(this.progress.unlocked, this.levelIndex + 1));
  }

  private timeout(): void {
    this.lastPick = { value: null, correct: false, timeout: true };
    this.phase = "reveal";
    this.advanceInMs = REVEAL_MS;
    if (!this.practice) {
      this.unlockNext();
      saveProgress(this.progress);
    }
    this.events.onHud?.();
  }

  private advance(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }
}

function freshProgress(): CountingFarmProgress {
  return { schema: SCHEMA, unlocked: 1, stars: 0, best: {} };
}

function loadProgress(): CountingFarmProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<CountingFarmProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();

    const best: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      const ms = Math.floor(Number(value));
      if (Number.isFinite(ms) && ms >= 0) best[key] = ms;
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      stars: Math.max(0, Math.floor(Number(raw.stars) || 0)),
      best,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: CountingFarmProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
