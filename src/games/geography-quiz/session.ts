/*
 * Geography Quiz campaign state: current question, score, per-question
 * countdown, hints, cheat actions and saved progress. Pure TypeScript (no
 * Phaser), so the rules stay testable headlessly.
 */
import { REVEAL_AUTO_MS, type GqLevelData, type GqQuestion } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.geography-quiz";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  lastLevel: number;
}

export type GqPhase = "ask" | "reveal" | "over";
export type GqCheatAction = "reveal" | "time" | "correct" | "skip" | "pass";

export interface GqResult {
  level: number;
  correct: number;
  total: number;
  pass: number;
  passed: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface GqSessionEvents {
  onFinish?: (result: GqResult) => void;
  onHud?: () => void;
}

/** Campaign state for one solo run: question, clock, hint and progress. */
export class GqSession {
  levelIndex = 1;
  level: GqLevelData = levelConfig(1);
  phase: GqPhase = "ask";
  questionIndex = 0;
  correct = 0;
  /** Chosen option index for the current question, null on timeout. */
  picked: number | null = null;
  lastGood: boolean | null = null;
  hintVisible = false;
  cheated = false;

  private progress: Progress;
  private readonly events: GqSessionEvents;
  private readonly now: () => number;
  private practice = false;
  private deadline = 0;
  private revealDeadline = 0;
  private suspendedAt: number | null = null;
  private suspendedRemaining: number | null = null;
  private lastSecond = -1;

  constructor(events: GqSessionEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    // No onHud here: the scene is not mounted yet (see MIGRATION_BRIEF pitfalls).
    this.start(this.progress.lastLevel);
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get question(): GqQuestion | null {
    return this.level.questions[this.questionIndex] ?? null;
  }

  get total(): number {
    return this.level.questions.length;
  }

  get passMark(): number {
    return this.level.pass;
  }

  get timeLimitMs(): number {
    return Math.max(1, this.level.timeLimit) * 1000;
  }

  get remainingMs(): number {
    if (this.phase !== "ask") return 0;
    if (this.suspendedRemaining !== null) return this.suspendedRemaining;
    return Math.max(0, this.deadline - this.now());
  }

  get remainingSec(): number {
    return Math.ceil(this.remainingMs / 1000);
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get passed(): boolean {
    return this.correct >= this.passMark;
  }

  get campaignComplete(): boolean {
    return this.levelIndex === CAMPAIGN_LEVELS && this.phase === "over" && this.passed;
  }

  /** Loads a level (static 1-100 or generated 101+) and resets the run. */
  start(index: number, practice = false): void {
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.level = levelConfig(this.levelIndex);
    this.phase = "ask";
    this.questionIndex = 0;
    this.correct = 0;
    this.picked = null;
    this.lastGood = null;
    this.hintVisible = false;
    this.suspendedAt = null;
    this.suspendedRemaining = null;
    this.practice = practice;
    if (practice) this.cheated = true;
    if (!practice) {
      this.progress = { ...this.progress, lastLevel: this.levelIndex };
      saveProgress(this.progress);
    }
    this.beginQuestion();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index, true);
  }

  /** Retries the current level, keeping progress. */
  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.cheated = false;
    this.start(1);
    this.events.onHud?.();
  }

  nextLevel(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Answers the current question by option index; null is a timeout. */
  answer(optionIndex: number | null): boolean {
    if (this.phase !== "ask") return false;
    const item = this.question;
    if (!item) return false;
    this.picked = optionIndex;
    this.lastGood = optionIndex !== null && item.options[optionIndex] === item.answer;
    if (this.lastGood) this.correct += 1;
    this.phase = "reveal";
    this.deadline = 0;
    this.revealDeadline = this.now() + REVEAL_AUTO_MS;
    this.events.onHud?.();
    return true;
  }

  /** Reveals the answer once and flags the run as assisted. */
  hint(): boolean {
    if (this.phase !== "ask" || this.hintVisible) return false;
    this.hintVisible = true;
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  /** Advances past the reveal screen (auto-advance also does this). */
  next(): boolean {
    if (this.phase !== "reveal") return false;
    this.advance();
    return true;
  }

  /** Legacy "time" cheat: refills the countdown for this question. */
  resetTimer(): boolean {
    if (this.phase !== "ask") return false;
    this.deadline = this.now() + this.timeLimitMs;
    this.lastSecond = -1;
    this.events.onHud?.();
    return true;
  }

  /** Legacy "correct" cheat: adds one correct answer. */
  addCorrect(): boolean {
    if (this.phase === "over") return false;
    this.cheated = true;
    this.correct = Math.min(this.total, this.correct + 1);
    this.events.onHud?.();
    return true;
  }

  /** Legacy "skip" cheat: drops the question as a timeout. */
  skip(): boolean {
    if (this.phase !== "ask") return false;
    this.cheated = true;
    return this.answer(null);
  }

  /** Legacy "pass" cheat: reaches the pass mark and ends the level. */
  instantPass(): boolean {
    if (this.phase === "over") return false;
    this.cheated = true;
    this.correct = Math.max(this.correct, this.passMark);
    this.finish();
    return true;
  }

  /** Runs one legacy cheat action. */
  runCheat(action: GqCheatAction): boolean {
    switch (action) {
      case "reveal":
        return this.hint();
      case "time":
        return this.resetTimer();
      case "correct":
        return this.addCorrect();
      case "skip":
        return this.skip();
      case "pass":
        return this.instantPass();
      default:
        return false;
    }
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

  /** Drives the countdown, timeouts and reveal auto-advance. */
  tick(): void {
    if (this.suspended || this.phase === "over") return;
    const now = this.now();
    if (this.phase === "ask") {
      if (now >= this.deadline) {
        this.answer(null);
        return;
      }
      const second = this.remainingSec;
      if (second !== this.lastSecond) {
        this.lastSecond = second;
        this.events.onHud?.();
      }
    } else if (this.phase === "reveal" && now >= this.revealDeadline) {
      this.advance();
    }
  }

  private beginQuestion(): void {
    this.deadline = this.now() + this.timeLimitMs;
    this.revealDeadline = 0;
    this.lastSecond = -1;
  }

  private advance(): void {
    if (this.questionIndex >= this.total - 1) {
      this.finish();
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

  private finish(): void {
    this.phase = "over";
    this.deadline = 0;
    this.revealDeadline = 0;

    const passed = this.passed;
    if (passed && !this.practice) {
      const bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      const unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress = { schema: SCHEMA, unlocked, bestLevel, lastLevel: this.levelIndex };
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onFinish?.({
      level: this.levelIndex,
      correct: this.correct,
      total: this.total,
      pass: this.passMark,
      passed,
      endless: this.level.endless === true,
      cheated: this.cheated,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, lastLevel: 1 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const unlocked = Math.max(1, Math.floor(Number(raw.unlocked) || 1));
    return {
      schema: SCHEMA,
      unlocked,
      bestLevel: Math.max(0, Math.min(unlocked, Math.floor(Number(raw.bestLevel) || 0))),
      lastLevel: Math.max(1, Math.min(unlocked, Math.floor(Number(raw.lastLevel) || 1))),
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
