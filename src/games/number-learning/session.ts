/*
 * Number Learning campaign state: current question, lives, score, typed
 * answer buffer, cheats and saved progress. Rules live in logic.ts; this file
 * is the play session around them (no Phaser, no DOM).
 */
import {
  LIVES,
  QUESTIONS,
  correctValue,
  isCorrect,
  type NumberQuestion,
} from "./logic";
import { MAX_LEVEL, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.number-learning";
const SCHEMA = 1;
/** Legacy auto-advance delays after an answer is revealed. */
const ADVANCE_CORRECT_MS = 1100;
const ADVANCE_WRONG_MS = 1700;
const ADVANCE_SKIP_MS = 800;

export type NumberPhase = "playing" | "over";
export type NumberWinner = "win" | "lose" | null;
export type CheatKey = "reveal" | "lives" | "auto";

export interface Cheats {
  reveal: boolean;
  lives: boolean;
  auto: boolean;
}

export interface LastAnswer {
  value: number | null;
  correct: boolean;
  skipped: boolean;
  /** A wrong answer that the lives cheat kept from costing a heart. */
  protected: boolean;
}

export interface AnswerOutcome {
  accepted: boolean;
  correct: boolean;
  skipped: boolean;
  question: NumberQuestion | null;
}

interface Progress {
  schema: number;
  unlocked: number;
  /** Highest level cleared (legacy bestLevel). */
  bestLevel: number;
  bestScoreByLevel: Record<string, number>;
  seenHelp: boolean;
}

const REJECTED: AnswerOutcome = {
  accepted: false,
  correct: false,
  skipped: false,
  question: null,
};

/** One run through the 100-level campaign and the endless generator after it. */
export class NumberLearningSession {
  levelIndex = 1;
  questions: NumberQuestion[] = [];
  qi = 0;
  score = 0;
  lives = LIVES;
  phase: NumberPhase = "playing";
  winner: NumberWinner = null;
  reason = "";
  answered: LastAnswer | null = null;
  cheats: Cheats = { reveal: false, lives: false, auto: false };
  /** Digits typed for a "write" question (at most two). */
  buffer = "";
  /** Any cheat was used this run, so the best score is not recorded. */
  cheated = false;

  private progress: Progress;
  private advanceInMs = 0;
  private practice = false;

  constructor() {
    this.progress = loadProgress();
    // No HUD events here: the scene is not mounted yet (see MIGRATION_BRIEF).
    this.start(this.progress.unlocked);
  }

  get question(): NumberQuestion {
    return this.questions[Math.min(this.qi, QUESTIONS - 1)] ?? this.questions[0] ?? EMPTY_QUESTION;
  }

  get target(): number {
    return QUESTIONS;
  }

  get best(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestScore(): number {
    return this.progress.bestScoreByLevel[String(this.levelIndex)] ?? 0;
  }

  get seenHelp(): boolean {
    return this.progress.seenHelp;
  }

  get over(): boolean {
    return this.phase === "over";
  }

  /** True while an answer is shown and the next question is pending. */
  get revealing(): boolean {
    return this.answered !== null;
  }

  /** Loads a campaign level. Never emits events (see the migration brief). */
  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index) || 1));
    const level = levelConfig(this.levelIndex);
    this.questions = level.items.map((question) => ({
      ...question,
      options: question.options ? [...question.options] : undefined,
      seq: question.seq ? [...question.seq] : undefined,
      coins: question.coins ? [...question.coins] : undefined,
    }));
    this.qi = 0;
    this.score = 0;
    this.lives = LIVES;
    this.phase = "playing";
    this.winner = null;
    this.reason = "";
    this.answered = null;
    this.buffer = "";
    this.advanceInMs = 0;
    this.practice = false;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.cheats = { reveal: false, lives: false, auto: false };
    this.cheated = false;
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

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    saveProgress(this.progress);
  }

  /* --------------------------------- answers --------------------------------- */

  /** Multiple-choice answer by option index. */
  answer(index: number): AnswerOutcome {
    if (this.phase !== "playing" || this.answered || this.question.type === "write") return REJECTED;
    const options = this.question.options ?? [];
    if (!Number.isInteger(index) || index < 0 || index >= options.length) return REJECTED;
    return this.resolve(index);
  }

  /** Appends a digit to the write buffer (max two digits). */
  typeDigit(digit: string): boolean {
    if (!/^[0-9]$/.test(digit)) return false;
    if (this.phase !== "playing" || this.answered || this.question.type !== "write") return false;
    if (this.buffer.length >= 2) return false;
    this.buffer += digit;
    return true;
  }

  backspace(): boolean {
    if (this.phase !== "playing" || this.answered || this.question.type !== "write") return false;
    if (this.buffer.length === 0) return false;
    this.buffer = this.buffer.slice(0, -1);
    return true;
  }

  /** Submits the typed number for a write question. */
  submitWrite(): AnswerOutcome {
    if (this.phase !== "playing" || this.answered || this.question.type !== "write") return REJECTED;
    if (this.buffer.length === 0) return REJECTED;
    return this.resolve(Number(this.buffer));
  }

  /** Cheat: skip the question without costing a life. */
  skip(): boolean {
    if (this.phase !== "playing" || this.answered) return false;
    this.cheated = true;
    this.answered = { value: null, correct: false, skipped: true, protected: false };
    this.advanceInMs = ADVANCE_SKIP_MS;
    return true;
  }

  /** Cheat: answer the current question correctly. */
  cheatSolve(): boolean {
    if (this.phase !== "playing" || this.answered) return false;
    this.cheated = true;
    this.resolve(correctValue(this.question));
    return true;
  }

  /** Advances the post-answer delay; true when the board should rebuild. */
  tick(deltaMs: number): boolean {
    if (this.phase !== "playing" || !this.answered) return false;
    this.advanceInMs -= Math.max(0, deltaMs);
    if (this.advanceInMs > 0) return false;
    this.advance();
    return true;
  }

  private resolve(value: number): AnswerOutcome {
    const question = this.question;
    const good = isCorrect(question, value);
    const guarded = this.cheats.lives && !good;
    if (good) this.score += 1;
    else if (!guarded) this.lives = Math.max(0, this.lives - 1);
    this.answered = { value, correct: good, skipped: false, protected: guarded };
    this.advanceInMs = good ? ADVANCE_CORRECT_MS : ADVANCE_WRONG_MS;
    return {
      accepted: true,
      correct: good,
      skipped: false,
      question,
    };
  }

  private advance(): void {
    this.advanceInMs = 0;
    if (this.lives <= 0) {
      this.finish("lose", `Nyawa habis di soal ${this.qi + 1}.`);
      return;
    }
    this.qi += 1;
    if (this.qi >= QUESTIONS) {
      const win = this.score >= Math.ceil(QUESTIONS * 0.6);
      this.finish(win ? "win" : "lose", `Skor akhir ${this.score}/${QUESTIONS}.`);
      return;
    }
    this.answered = null;
    this.buffer = "";
  }

  private finish(winner: "win" | "lose", reason: string): void {
    if (this.phase === "over") return;
    this.phase = "over";
    this.winner = winner;
    this.reason = reason;
    this.saveBest();
  }

  /** Legacy saveBest(): cheated or practice runs never touch the record. */
  private saveBest(): void {
    if (this.cheated || this.practice) return;
    if (this.winner === "win") {
      this.markLevelCleared(this.levelIndex, this.score);
      return;
    }
    const key = String(this.levelIndex);
    const previous = this.progress.bestScoreByLevel[key] ?? 0;
    if (this.score > previous) {
      this.progress.bestScoreByLevel[key] = this.score;
      saveProgress(this.progress);
    }
  }

  private markLevelCleared(levelNum: number, score: number): void {
    const key = String(levelNum);
    const previous = this.progress.bestScoreByLevel[key] ?? 0;
    if (score > previous) this.progress.bestScoreByLevel[key] = score;
    this.progress.bestLevel = Math.max(this.progress.bestLevel, levelNum);
    this.progress.unlocked = Math.max(
      this.progress.unlocked,
      Math.min(MAX_LEVEL, levelNum + 1),
    );
    saveProgress(this.progress);
  }

  /* ---------------------------------- cheats ---------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.cheated = true;
    return this.cheats[key];
  }

  clearCheats(): void {
    this.cheats = { reveal: false, lives: false, auto: false };
  }
}

const EMPTY_QUESTION: NumberQuestion = {
  type: "count",
  prompt: "",
  hint: "",
  n: 1,
  options: [1, 2, 3, 4],
  answerIndex: 0,
};

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScoreByLevel: {}, seenHelp: false };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const scores: Record<string, number> = {};
    if (raw.bestScoreByLevel && typeof raw.bestScoreByLevel === "object") {
      for (const [key, value] of Object.entries(raw.bestScoreByLevel)) {
        if (Number.isFinite(Number(value))) scores[key] = Math.max(0, Math.floor(Number(value)));
      }
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      bestScoreByLevel: scores,
      seenHelp: raw.seenHelp === true,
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
