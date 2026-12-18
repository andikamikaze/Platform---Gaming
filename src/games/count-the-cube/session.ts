/*
 * Count the Cube run state: campaign level, lives, score, view rotation,
 * cheats and saved progress. Rules live in logic.ts; this file is the play
 * session around them (no Phaser, no DOM).
 */
import { CAMPAIGN_LEVELS, LIVES, MAX_ANSWER, type CountCubeLevel, rotated, total } from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.count-the-cube";
const SCHEMA = 1;
/** Highest playable campaign level (legacy: 100 predefined + endless 101+). */
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export type CountCubePhase = "play" | "verify" | "over";
export type AnswerOutcome = "correct" | "wrong" | "ignored";
export type AdvanceOutcome = "next" | "over" | "ignored";

export interface CountCubeLastAnswer {
  value: number;
  correct: boolean;
}

export interface CountCubeResult {
  level: number;
  score: number;
  lives: number;
  bestLevel: number;
  bestScore: number;
}

interface Progress {
  schema: number;
  /** Last level played; the campaign resumes here. */
  level: number;
  bestLevel: number;
  bestScore: number;
}

export interface CountCubeEvents {
  onHud?: () => void;
}

/** Campaign state around one Count the Cube run. */
export class CountCubeSession {
  levelIndex = 1;
  level: CountCubeLevel;
  phase: CountCubePhase = "play";
  score = 0;
  lives = LIVES;
  last: CountCubeLastAnswer | null = null;
  /** View-only rotation; never changes the answer. */
  viewRot = 0;
  reveal = false;
  xray = false;

  private progress: Progress;
  private practice = false;
  private readonly events: CountCubeEvents;

  constructor(events: CountCubeEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
  }

  get n(): number {
    return this.level.n;
  }

  /** The unique correct count for the current level. */
  get answer(): number {
    return total(this.level.heights);
  }

  /** Column heights as seen from the current rotation. */
  get columnHeights(): number[] {
    return rotated(this.level.heights, this.level.n, this.viewRot);
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  /** Loads a level. Never emits HUD events (the scene may not exist yet). */
  start(index: number, practice = false): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index) || 1));
    this.level = levelConfig(this.levelIndex);
    this.phase = "play";
    this.last = null;
    this.viewRot = 0;
    this.practice = practice;
    this.persist();
  }

  /** Loads any level for practice; progress and bests are never saved. */
  cheatJump(index: number): void {
    this.start(index, true);
  }

  /** Restarts the run from level 1, keeping the saved bests. */
  restart(): void {
    this.score = 0;
    this.lives = LIVES;
    this.start(1);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts a fresh run at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.score = 0;
    this.lives = LIVES;
    this.reveal = false;
    this.xray = false;
    this.start(1);
    this.events.onHud?.();
  }

  /** Leaves the verify view for the next level, or ends the run. */
  next(): AdvanceOutcome {
    if (this.phase !== "verify") return "ignored";
    if (this.lives <= 0) {
      this.phase = "over";
      this.persist();
      this.events.onHud?.();
      return "over";
    }
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
    return "next";
  }

  /** Submits a count; a correct answer scores, a wrong one costs a life. */
  submit(value: number): AnswerOutcome {
    if (this.phase !== "play") return "ignored";
    if (!Number.isInteger(value) || value < 0 || value > MAX_ANSWER) return "ignored";
    const correct = value === this.answer;
    if (correct) this.score += 1;
    else this.lives = Math.max(0, this.lives - 1);
    this.last = { value, correct };
    this.phase = "verify";
    this.persist();
    this.events.onHud?.();
    return correct ? "correct" : "wrong";
  }

  rotate(direction: number): void {
    this.viewRot = (this.viewRot + Math.trunc(direction) + 4) % 4;
  }

  /** Cheat: show the total while counting. */
  toggleReveal(): boolean {
    this.reveal = !this.reveal;
    this.events.onHud?.();
    return this.reveal;
  }

  /** Cheat: wireframe view while counting. */
  toggleXray(): boolean {
    this.xray = !this.xray;
    this.events.onHud?.();
    return this.xray;
  }

  /** Cheat: the answer for the current level. */
  autofill(): number {
    return this.answer;
  }

  result(): CountCubeResult {
    return {
      level: this.levelIndex,
      score: this.score,
      lives: this.lives,
      bestLevel: this.progress.bestLevel,
      bestScore: this.progress.bestScore,
    };
  }

  private persist(): void {
    if (this.practice) return;
    this.progress = {
      schema: SCHEMA,
      level: this.levelIndex,
      bestLevel: Math.max(this.progress.bestLevel, this.levelIndex),
      bestScore: Math.max(this.progress.bestScore, this.score),
    };
    saveProgress(this.progress);
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, level: 1, bestLevel: 1, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.level) || 1))),
      bestLevel: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 1))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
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
