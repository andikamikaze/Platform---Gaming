/*
 * True or False campaign state: current question, lives, score, per-question
 * countdown, cheats and saved progress. Pure TypeScript (no Phaser), so the
 * rules stay testable headlessly.
 */
import { LIVES, REVEAL_AUTO_MS, TOTAL } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type TfLevelData } from "./levels";

const STORAGE_KEY = "gamespace.v2.true-or-false";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
}

export type TfPhase = "ask" | "reveal" | "over";
export type TfCheatKey = "reveal" | "freeze" | "lives" | "auto";
export type TfWinner = "win" | "lose" | null;

export interface TfCheats {
  reveal: boolean;
  freeze: boolean;
  lives: boolean;
  auto: boolean;
}

export interface TfWinResult {
  level: number;
  correct: number;
  lives: number;
  campaignComplete: boolean;
  cheated: boolean;
}

export interface TfLoseResult {
  level: number;
  correct: number;
  reason: "lives";
}

export interface TfSessionEvents {
  onWin?: (result: TfWinResult) => void;
  onLose?: (result: TfLoseResult) => void;
  onHud?: () => void;
}

/** Campaign state for one solo run: question, clock, cheats and progress. */
export class TfSession {
  levelIndex = 1;
  level: TfLevelData = levelConfig(1);
  phase: TfPhase = "ask";
  questionIndex = 0;
  correct = 0;
  lives = LIVES;
  picked: boolean | null = null;
  lastGood: boolean | null = null;
  winner: TfWinner = null;
  reason: "clear" | "lives" | "" = "";
  cheated = false;
  hintVisible = false;
  cheats: TfCheats = { reveal: false, freeze: false, lives: false, auto: false };

  private progress: Progress;
  private readonly events: TfSessionEvents;
  private readonly now: () => number;
  private deadline = 0;
  private revealDeadline = 0;
  private askStartedAt = 0;
  private suspendedAt: number | null = null;
  private suspendedRemaining: number | null = null;
  private frozenLeft: number | null = null;
  private lastSecond = -1;

  constructor(events: TfSessionEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    // No onHud here: the scene is not mounted yet (see MIGRATION_BRIEF pitfalls).
    this.start(this.progress.unlocked);
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get question() {
    return this.level.questions[this.questionIndex] ?? null;
  }

  get timeLimitMs(): number {
    return Math.max(1, this.level.timeLimit) * 1000;
  }

  get remainingMs(): number {
    if (this.phase !== "ask") return 0;
    if (this.suspendedRemaining !== null) return this.suspendedRemaining;
    if (this.cheats.freeze && this.frozenLeft !== null) return this.frozenLeft;
    return Math.max(0, this.deadline - this.now());
  }

  get remainingSec(): number {
    return Math.ceil(this.remainingMs / 1000);
  }

  get cheatActive(): boolean {
    return this.cheats.reveal || this.cheats.freeze || this.cheats.lives || this.cheats.auto;
  }

  /** The answer is exposed by the one-shot hint or the reveal cheat. */
  get answerRevealed(): boolean {
    return this.hintVisible || this.cheats.reveal;
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get campaignComplete(): boolean {
    return this.levelIndex === CAMPAIGN_LEVELS && this.winner === "win";
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.phase = "ask";
    this.questionIndex = 0;
    this.correct = 0;
    this.lives = LIVES;
    this.picked = null;
    this.lastGood = null;
    this.winner = null;
    this.reason = "";
    this.cheated = false;
    this.hintVisible = false;
    this.frozenLeft = null;
    this.suspendedAt = null;
    this.suspendedRemaining = null;
    this.beginQuestion();
  }

  /** Retries the current level, keeping cheat toggles like the legacy restart. */
  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  nextLevel(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Answers the current statement; null is a timeout. */
  answer(value: boolean | null): boolean {
    if (this.phase !== "ask") return false;
    this.resolve(value);
    return true;
  }

  /** Reveals the answer for this question only and flags the run assisted. */
  hint(): boolean {
    if (this.phase !== "ask") return false;
    if (this.answerRevealed) return false;
    this.hintVisible = true;
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  /** Legacy cheat: drops the current question without points or life loss. */
  skip(): boolean {
    if (this.phase !== "ask") return false;
    this.cheated = true;
    this.advance();
    return true;
  }

  next(): boolean {
    if (this.phase !== "reveal") return false;
    this.advance();
    return true;
  }

  toggleCheat(key: TfCheatKey): boolean {
    const now = this.now();
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) {
      this.cheated = true;
      if (key === "freeze" && this.phase === "ask") this.frozenLeft = this.remainingMs;
      if (key === "auto" && this.phase === "ask") this.askStartedAt = now;
    } else if (key === "freeze" && this.frozenLeft !== null) {
      if (this.phase === "ask") this.deadline = now + this.frozenLeft;
      this.frozenLeft = null;
    }
    this.events.onHud?.();
    return this.cheats[key];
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
    if (this.askStartedAt > 0) this.askStartedAt += delta;
  }

  get suspended(): boolean {
    return this.suspendedAt !== null;
  }

  /** Drives the countdown, auto-advance, auto-answer and timeouts. */
  tick(): void {
    if (this.suspended || this.phase === "over") return;
    const now = this.now();
    if (this.phase === "ask") {
      if (this.cheats.auto && now - this.askStartedAt >= 900) {
        this.resolve(this.question?.a ?? null);
        return;
      }
      if (!this.cheats.freeze && now >= this.deadline) {
        this.resolve(null);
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
    const now = this.now();
    this.askStartedAt = now;
    this.deadline = now + this.timeLimitMs;
    this.revealDeadline = 0;
    this.lastSecond = -1;
  }

  private resolve(value: boolean | null): void {
    const item = this.question;
    if (!item) return;
    const good = value !== null && value === item.a;
    this.picked = value;
    this.lastGood = good;
    if (good) this.correct += 1;
    else if (!this.cheats.lives) this.lives = Math.max(0, this.lives - 1);
    this.phase = "reveal";
    this.deadline = 0;
    this.revealDeadline = this.now() + REVEAL_AUTO_MS;
    this.events.onHud?.();
  }

  private advance(): void {
    if (this.lives <= 0) {
      this.finish("lose");
      return;
    }
    if (this.questionIndex >= TOTAL - 1) {
      this.finish("win");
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
    this.reason = winner === "win" ? "clear" : "lives";
    this.phase = "over";
    this.deadline = 0;
    this.revealDeadline = 0;

    const cheated = this.cheated || this.cheatActive;
    if (winner === "win" && !cheated) {
      const unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      const bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      if (unlocked !== this.progress.unlocked || bestLevel !== this.progress.bestLevel) {
        this.progress = { schema: SCHEMA, unlocked, bestLevel };
        saveProgress(this.progress);
      }
    }

    this.events.onHud?.();
    if (winner === "win") {
      this.events.onWin?.({
        level: this.levelIndex,
        correct: this.correct,
        lives: this.lives,
        campaignComplete: this.levelIndex === CAMPAIGN_LEVELS,
        cheated,
      });
    } else {
      this.events.onLose?.({
        level: this.levelIndex,
        correct: this.correct,
        reason: "lives",
      });
    }
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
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
