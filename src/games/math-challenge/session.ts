/*
 * Math Challenge campaign state: current question, lives, score, countdown,
 * cheats and saved progress. Rules live in logic.ts; this file is the play
 * session around them (no Phaser, no DOM).
 */
import { LIVES, TARGET, TIME_LIMIT, type MathQuestion } from "./logic";
import { CAMPAIGN_LEVELS, type MathLevelData, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.math-challenge";
const SCHEMA = 1;
/** Legacy auto-advance delays after an answer is revealed. */
const REVEAL_CORRECT_MS = 700;
const REVEAL_WRONG_MS = 1100;
const REVEAL_LOSE_MS = 900;

export type MathPhase = "ask" | "reveal" | "over";
export type MathWinner = "win" | "lose" | null;

export interface MathWinResult {
  level: number;
  solved: number;
  lives: number;
  score: number;
  bestScore: number;
  newBest: boolean;
  campaignComplete: boolean;
  cheated: boolean;
}

export interface MathLoseResult {
  level: number;
  solved: number;
  score: number;
}

export interface MathSessionEvents {
  onHud?: () => void;
  onWin?: (result: MathWinResult) => void;
  onLose?: (result: MathLoseResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  /** Highest level ever cleared (legacy campaign "completed"). */
  completed: number;
  bestScore: number;
  bestLevel: number;
}

/** Campaign state for one solo run: question, clock, cheats and progress. */
export class MathChallengeSession {
  levelIndex = 1;
  level: MathLevelData = levelConfig(1);
  phase: MathPhase = "ask";
  questionIndex = 0;
  solved = 0;
  lives = LIVES;
  score = 0;
  /** Index of the picked option, null when the clock ran out. */
  picked: number | null = null;
  lastGood: boolean | null = null;
  /** Points earned by the last correct answer (10 + speed bonus). */
  lastGain = 0;
  winner: MathWinner = null;
  cheated = false;
  hintVisible = false;

  private progress: Progress;
  private readonly events: MathSessionEvents;
  private readonly now: () => number;
  private deadline = 0;
  private revealDeadline = 0;
  private suspendedAt: number | null = null;
  private suspendedRemaining: number | null = null;
  private lastSecond = -1;
  private practice = false;

  constructor(events: MathSessionEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    // No onHud here: the scene is not mounted yet (see MIGRATION_BRIEF pitfalls).
    this.start(this.progress.unlocked);
  }

  get question(): MathQuestion | null {
    return this.level.questions[this.questionIndex] ?? null;
  }

  get timeLimitMs(): number {
    return TIME_LIMIT * 1000;
  }

  get remainingMs(): number {
    if (this.phase !== "ask") return 0;
    if (this.suspendedRemaining !== null) return this.suspendedRemaining;
    return Math.max(0, this.deadline - this.now());
  }

  get remainingSec(): number {
    return Math.ceil(this.remainingMs / 1000);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get campaignComplete(): boolean {
    return this.levelIndex === CAMPAIGN_LEVELS && this.winner === "win";
  }

  get answerRevealed(): boolean {
    return this.hintVisible;
  }

  /** Loads a level and begins a fresh run. Never emits HUD events. */
  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.phase = "ask";
    this.questionIndex = 0;
    this.solved = 0;
    this.lives = LIVES;
    this.score = 0;
    this.picked = null;
    this.lastGood = null;
    this.lastGain = 0;
    this.winner = null;
    this.cheated = false;
    this.hintVisible = false;
    this.suspendedAt = null;
    this.suspendedRemaining = null;
    this.practice = false;
    this.beginQuestion();
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts a fresh run at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  nextLevel(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Loads any level for practice; progress, best and unlocks are never saved. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
    this.cheated = true;
    this.events.onHud?.();
  }

  /** Answers by option index; -1 is a timeout, exactly like the legacy answer(-1). */
  answer(optionIndex: number): boolean {
    if (this.phase !== "ask") return false;
    this.resolve(optionIndex);
    return true;
  }

  /** Leaves the reveal screen early. */
  next(): boolean {
    if (this.phase !== "reveal") return false;
    this.advance();
    return true;
  }

  /** Reveals the answer for this question only and flags the run assisted. */
  hint(): boolean {
    if (this.phase !== "ask" || this.hintVisible) return false;
    this.hintVisible = true;
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  /** Legacy cheat: refill the question clock. */
  addTime(): boolean {
    if (this.phase !== "ask") return false;
    this.cheated = true;
    this.deadline = this.now() + this.timeLimitMs;
    this.lastSecond = -1;
    this.events.onHud?.();
    return true;
  }

  /** Legacy cheat: auto-answer the current question correctly. */
  solveQuestion(): boolean {
    const item = this.question;
    if (this.phase !== "ask" || !item) return false;
    this.cheated = true;
    return this.answer(item.options.indexOf(item.answer));
  }

  /** Pauses the countdown while a dialog or the pause overlay is open. */
  setSuspended(suspended: boolean): void {
    if (suspended) {
      if (this.suspendedAt !== null) return;
      this.suspendedRemaining = this.remainingMs;
      this.suspendedAt = this.now();
      return;
    }
    if (this.suspendedAt === null) return;
    const delta = this.now() - this.suspendedAt;
    this.suspendedAt = null;
    this.suspendedRemaining = null;
    if (delta <= 0) return;
    if (this.deadline > 0) this.deadline += delta;
    if (this.revealDeadline > 0) this.revealDeadline += delta;
  }

  get suspended(): boolean {
    return this.suspendedAt !== null;
  }

  /** Drives the countdown, timeouts and the post-answer auto-advance. */
  tick(): void {
    if (this.suspended || this.phase === "over") return;
    const now = this.now();
    if (this.phase === "ask") {
      if (now >= this.deadline) {
        this.resolve(-1);
        return;
      }
      const second = this.remainingSec;
      if (second !== this.lastSecond) {
        this.lastSecond = second;
        this.events.onHud?.();
      }
    } else if (now >= this.revealDeadline) {
      this.advance();
    }
  }

  private beginQuestion(): void {
    this.deadline = this.now() + this.timeLimitMs;
    this.revealDeadline = 0;
    this.lastSecond = -1;
  }

  private resolve(optionIndex: number): void {
    const item = this.question;
    if (!item) return;
    const picked = optionIndex >= 0 ? optionIndex : null;
    const good = picked !== null && item.options[picked] === item.answer;
    this.picked = picked;
    this.lastGood = good;
    this.phase = "reveal";
    this.deadline = 0;
    if (good) {
      this.lastGain = 10 + Math.max(0, this.remainingSec);
      this.solved += 1;
      this.score += this.lastGain;
      this.revealDeadline = this.now() + REVEAL_CORRECT_MS;
      this.events.onHud?.();
      if (this.solved >= TARGET) this.finish("win");
      return;
    }

    this.lastGain = 0;
    this.lives = Math.max(0, this.lives - 1);
    this.revealDeadline = this.now() + (this.lives <= 0 ? REVEAL_LOSE_MS : REVEAL_WRONG_MS);
    this.events.onHud?.();
  }

  private advance(): void {
    if (this.lives <= 0) {
      this.finish("lose");
      return;
    }
    this.questionIndex += 1;
    this.picked = null;
    this.lastGood = null;
    this.hintVisible = false;
    this.phase = "ask";
    this.beginQuestion();
    this.events.onHud?.();
  }

  private finish(winner: "win" | "lose"): void {
    this.winner = winner;
    this.phase = "over";
    this.deadline = 0;
    this.revealDeadline = 0;

    let newBest = false;
    if (!this.practice) {
      if (!this.cheated && this.score > this.progress.bestScore) {
        this.progress.bestScore = this.score;
        newBest = true;
      }
      if (winner === "win") {
        this.progress.completed = Math.max(this.progress.completed, this.levelIndex);
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    if (winner === "win") {
      this.events.onWin?.({
        level: this.levelIndex,
        solved: this.solved,
        lives: this.lives,
        score: this.score,
        bestScore: this.progress.bestScore,
        newBest,
        campaignComplete: this.levelIndex === CAMPAIGN_LEVELS,
        cheated: this.cheated,
      });
    } else {
      this.events.onLose?.({
        level: this.levelIndex,
        solved: this.solved,
        score: this.score,
      });
    }
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, completed: 0, bestScore: 0, bestLevel: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      completed: Math.max(0, Math.floor(Number(raw.completed) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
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
