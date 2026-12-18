/*
 * Periodic Quiz campaign state: current question, lives, score, countdown,
 * hints, cheat actions and saved progress. Pure TypeScript (no Phaser), so the
 * rules stay testable headlessly.
 */
import {
  LIVES,
  MAX_LIVES,
  REVEAL_BAD_MS,
  REVEAL_GOOD_MS,
  correctPick,
  createSeededRandom,
  elementFor,
  judge,
  seededShuffle,
  type PqLevelData,
  type PqPick,
  type PqQuestion,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.periodic-quiz";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  lastLevel: number;
}

export type PqPhase = "ask" | "reveal" | "over";
export type PqCheatAction = "reveal" | "fifty" | "life" | "skip" | "solve" | "hint";

/** 50:50 state: hidden MCQ indexes and/or the highlighted find row. */
export interface PqFifty {
  hidden: number[];
  row: number | null;
}

export interface PqResult {
  level: number;
  correct: number;
  answered: number;
  lives: number;
  cleared: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface PqSessionEvents {
  onHud?: () => void;
  onFinish?: (result: PqResult) => void;
}

/** Campaign state for one solo run: question, clock, cheats and progress. */
export class PqSession {
  levelIndex = 1;
  level: PqLevelData = levelConfig(1);
  phase: PqPhase = "ask";
  questionIndex = 0;
  correct = 0;
  lives = LIVES;
  answered = 0;
  picked: PqPick | null = null;
  lastGood: boolean | null = null;
  lastSkipped = false;
  lastTimeout = false;
  hintVisible = false;
  revealAnswer = false;
  fifty: PqFifty | null = null;
  cheated = false;
  reason: "lives" | "rounds" | null = null;

  private progress: Progress;
  private readonly events: PqSessionEvents;
  private readonly now: () => number;
  private deadline = 0;
  private revealDeadline = 0;
  private suspendedAt: number | null = null;
  private suspendedRemaining: number | null = null;
  private lastSecond = -1;

  constructor(events: PqSessionEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    // No onHud here: the scene is not mounted yet (see MIGRATION_BRIEF pitfalls).
    this.start(this.progress.lastLevel);
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get question(): PqQuestion | null {
    return this.level.questions[this.questionIndex] ?? null;
  }

  get total(): number {
    return this.level.questions.length;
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

  get cleared(): boolean {
    return this.phase === "over" && this.reason === "rounds" && this.lives > 0;
  }

  /** Loads a level (static 1-100 or generated 101+) and resets the run. */
  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index) || 1));
    this.level = levelConfig(this.levelIndex);
    this.phase = "ask";
    this.questionIndex = 0;
    this.correct = 0;
    this.lives = LIVES;
    this.answered = 0;
    this.picked = null;
    this.lastGood = null;
    this.lastSkipped = false;
    this.lastTimeout = false;
    this.hintVisible = false;
    this.revealAnswer = false;
    this.fifty = null;
    this.cheated = false;
    this.reason = null;
    this.suspendedAt = null;
    this.suspendedRemaining = null;
    this.progress = { ...this.progress, lastLevel: this.levelIndex };
    saveProgress(this.progress);
    this.beginQuestion();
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
    this.start(1);
    this.events.onHud?.();
  }

  nextLevel(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  startLevel(index: number): void {
    this.start(index);
    this.events.onHud?.();
  }

  /**
   * Answers the current question. Element symbol for "find", option index for
   * the multiple-choice kinds. Returns false when the pick is not playable.
   */
  answer(pick: PqPick): boolean {
    if (this.phase !== "ask") return false;
    const question = this.question;
    if (!question) return false;
    if (question.kind === "find") {
      if (typeof pick !== "string" || !elementFor(pick)) return false;
    } else if (!Number.isInteger(pick) || typeof pick !== "number" || pick < 0 || pick >= (question.options?.length ?? 0)) {
      return false;
    }
    if (this.revealAnswer || this.fifty) this.cheated = true;
    this.resolve(pick, false, false, false);
    return true;
  }

  /** Reveals the question clue and answer, and flags the run as assisted. */
  showHint(): boolean {
    if (this.phase !== "ask" || this.hintVisible) return false;
    this.hintVisible = true;
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  /** Advances past the reveal screen (auto-advance also does this). */
  advance(): boolean {
    if (this.phase !== "reveal") return false;
    if (this.lives <= 0) {
      this.finish("lives");
      return true;
    }
    if (this.questionIndex + 1 >= this.total) {
      this.finish("rounds");
      return true;
    }
    this.questionIndex += 1;
    this.picked = null;
    this.lastGood = null;
    this.lastSkipped = false;
    this.lastTimeout = false;
    this.hintVisible = false;
    this.revealAnswer = false;
    this.fifty = null;
    this.phase = "ask";
    this.beginQuestion();
    this.events.onHud?.();
    return true;
  }

  /** Runs one legacy cheat action. */
  runCheat(action: PqCheatAction): boolean {
    switch (action) {
      case "reveal": {
        if (this.phase !== "ask") return false;
        this.revealAnswer = !this.revealAnswer;
        if (this.revealAnswer) this.cheated = true;
        this.events.onHud?.();
        return true;
      }
      case "fifty":
        return this.useFifty();
      case "life": {
        if (this.phase !== "ask" || this.lives >= MAX_LIVES) return false;
        this.lives += 1;
        this.cheated = true;
        this.events.onHud?.();
        return true;
      }
      case "skip": {
        if (this.phase !== "ask") return false;
        this.cheated = true;
        this.resolve(null, true, false, true);
        return true;
      }
      case "solve": {
        if (this.phase !== "ask") return false;
        const question = this.question;
        if (!question) return false;
        this.resolve(correctPick(question), false, false, true);
        return true;
      }
      case "hint":
        return this.showHint();
      default:
        return false;
    }
  }

  /** Legacy 50:50: hide two wrong MCQ options, or highlight the right period. */
  private useFifty(): boolean {
    if (this.phase !== "ask" || this.fifty) return false;
    const question = this.question;
    if (!question) return false;
    this.cheated = true;
    if (question.kind === "find") {
      const element = elementFor(question.sym);
      this.fifty = { hidden: [], row: element ? element.row : null };
    } else {
      const wrong = (question.options ?? []).map((option, index) => (option === question.answer ? -1 : index)).filter((index) => index >= 0);
      const random = createSeededRandom((question.z * 31 + this.questionIndex + 1) >>> 0);
      this.fifty = { hidden: seededShuffle(wrong, random).slice(0, 2), row: null };
    }
    this.events.onHud?.();
    return true;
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
        this.resolve(null, false, true, false);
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

  private resolve(pick: PqPick | null, skipped: boolean, timeout: boolean, cheat: boolean): void {
    const question = this.question;
    if (!question) return;
    const good = pick !== null && judge(question, pick);
    this.picked = pick;
    this.lastGood = good;
    this.lastSkipped = skipped;
    this.lastTimeout = timeout;
    if (!skipped) {
      this.answered += 1;
      if (good) this.correct += 1;
      else this.lives = Math.max(0, this.lives - 1);
    }
    if (cheat) this.cheated = true;
    this.phase = "reveal";
    this.deadline = 0;
    this.revealDeadline = this.now() + (good ? REVEAL_GOOD_MS : REVEAL_BAD_MS);
    this.events.onHud?.();
  }

  private finish(reason: "lives" | "rounds"): void {
    this.phase = "over";
    this.reason = reason;
    this.deadline = 0;
    this.revealDeadline = 0;
    const cleared = reason === "rounds" && this.lives > 0;

    if (!this.cheated) {
      let changed = false;
      const progress = { ...this.progress };
      if (cleared) {
        const unlocked = Math.max(progress.unlocked, this.levelIndex + 1);
        const bestLevel = Math.max(progress.bestLevel, this.levelIndex);
        if (unlocked !== progress.unlocked || bestLevel !== progress.bestLevel) changed = true;
        progress.unlocked = unlocked;
        progress.bestLevel = bestLevel;
      }
      if (this.correct > progress.bestScore) {
        progress.bestScore = this.correct;
        changed = true;
      }
      if (changed) {
        this.progress = progress;
        saveProgress(progress);
      }
    }

    this.events.onHud?.();
    this.events.onFinish?.({
      level: this.levelIndex,
      correct: this.correct,
      answered: this.answered,
      lives: this.lives,
      cleared,
      endless: this.level.endless === true,
      cheated: this.cheated,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, lastLevel: 1 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const unlocked = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1)));
    return {
      schema: SCHEMA,
      unlocked,
      bestLevel: Math.max(0, Math.min(unlocked, Math.floor(Number(raw.bestLevel) || 0))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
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
