/*
 * Alphabet Learning campaign state: current lesson item, level progress,
 * cheats and saved progress. Rules live in logic.ts; this file is the play
 * session around them (no Phaser, no DOM).
 */
import {
  type AlphabetLevel,
  type Question,
  WRITE_PASS,
  buildQuestionForLevel,
  isCorrect,
  letterIndex,
  levelTarget,
  rng,
} from "./logic";
import { MAX_LEVEL, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.alphabet-learning";
const SCHEMA = 1;
const ADVANCE_MS = 750;
const SKIP_MS = 400;

export type AlphabetPhase = "playing" | "reveal" | "cleared";
export type CheatKey = "reveal" | "auto" | "sound";

export interface Cheats {
  reveal: boolean;
  auto: boolean;
  sound: boolean;
}

export interface LastAnswer {
  seq: number;
  index: number;
  good: boolean;
  skip?: boolean;
}

export interface AnswerOutcome {
  accepted: boolean;
  correct: boolean;
  cleared: boolean;
  skipped: boolean;
  question: Question | null;
}

interface Progress {
  schema: number;
  unlocked: number;
  /** Highest level cleared. */
  best: number;
  seenHelp: boolean;
}

const REJECTED: AnswerOutcome = {
  accepted: false,
  correct: false,
  cleared: false,
  skipped: false,
  question: null,
};

/** One run through the 100-level campaign and the endless generator after it. */
export class AlphabetLearningSession {
  levelIndex: number;
  level: AlphabetLevel;
  itemIndex = 0;
  seq = 1;
  question: Question;
  correct = 0;
  slips = 0;
  phase: AlphabetPhase = "playing";
  last: LastAnswer | null = null;
  learned: boolean[] = new Array(26).fill(false);
  cheats: Cheats = { reveal: false, auto: false, sound: true };

  private progress: Progress;
  private advanceInMs = 0;
  /** True after a cheat jump; such runs never save progress or best level. */
  private practice = false;

  constructor() {
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    this.question = this.buildQuestion();
  }

  get target(): number {
    return levelTarget(this.level);
  }

  get best(): number {
    return this.progress.best;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get seenHelp(): boolean {
    return this.progress.seenHelp;
  }

  /** Loads a campaign level. Never emits events (see the migration brief). */
  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index) || 1));
    this.level = levelConfig(this.levelIndex);
    this.itemIndex = 0;
    this.seq = 1;
    this.correct = 0;
    this.slips = 0;
    this.phase = "playing";
    this.last = null;
    this.learned = new Array(26).fill(false);
    this.advanceInMs = 0;
    this.practice = false;
    this.question = this.buildQuestion();
  }

  /** Loads any level for practice; the run never saves progress or best level. */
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
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    saveProgress(this.progress);
  }

  /** Multiple-choice answer by option index. */
  answer(index: number): AnswerOutcome {
    if (this.phase !== "playing" || this.question.type === "write") return REJECTED;
    const choice = this.question.options[index];
    if (choice === undefined) return REJECTED;
    return this.resolve(isCorrect(this.question, choice), index);
  }

  /** Tracing answer: passes at WRITE_PASS coverage. */
  writeAnswer(coverage: number): AnswerOutcome {
    if (this.phase !== "playing" || this.question.type !== "write") return REJECTED;
    return this.resolve(coverage >= WRITE_PASS, -1);
  }

  skip(): boolean {
    if (this.phase !== "playing") return false;
    this.last = { seq: this.seq, index: -1, good: false, skip: true };
    this.phase = "reveal";
    this.advanceInMs = SKIP_MS;
    return true;
  }

  /** Advances the post-answer delay; true when the next question is ready. */
  tick(deltaMs: number): boolean {
    if (this.phase !== "reveal") return false;
    this.advanceInMs -= Math.max(0, deltaMs);
    if (this.advanceInMs > 0) return false;
    this.advance();
    return true;
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    return this.cheats[key];
  }

  clearCheats(): void {
    this.cheats = { reveal: false, auto: false, sound: this.cheats.sound };
  }

  /** Cheat: count five correct answers (marks letters as learned too). */
  cheatLearn(count = 5): boolean {
    if (this.phase !== "playing") return false;
    for (const letter of this.level.items) {
      if (this.correct >= this.target) break;
      this.learned[letterIndex(letter.c)] = true;
    }
    this.correct = Math.min(this.target, this.correct + count);
    if (this.correct >= this.target) this.clearLevel();
    return true;
  }

  /** Cheat: clear the level immediately. */
  cheatWin(): boolean {
    if (this.phase !== "playing") return false;
    this.correct = this.target;
    this.clearLevel();
    return true;
  }

  private resolve(good: boolean, index: number): AnswerOutcome {
    this.last = { seq: this.seq, index, good };
    if (!good) {
      this.slips += 1;
      return { accepted: true, correct: false, cleared: false, skipped: false, question: this.question };
    }

    this.correct += 1;
    this.learned[letterIndex(this.question.target)] = true;
    if (this.correct >= this.target) {
      this.clearLevel();
    } else {
      this.phase = "reveal";
      this.advanceInMs = ADVANCE_MS;
    }
    return {
      accepted: true,
      correct: true,
      cleared: this.phase === "cleared",
      skipped: false,
      question: this.question,
    };
  }

  private advance(): void {
    this.seq += 1;
    const size = Math.max(1, this.level.items.length);
    this.itemIndex = (this.itemIndex + 1) % size;
    this.question = this.buildQuestion();
    this.last = null;
    this.phase = "playing";
    this.advanceInMs = 0;
  }

  private clearLevel(): void {
    if (this.phase === "cleared") return;
    this.phase = "cleared";
    if (this.practice) return;
    this.progress.best = Math.max(this.progress.best, this.levelIndex);
    this.progress.unlocked = Math.max(
      this.progress.unlocked,
      Math.min(MAX_LEVEL, this.levelIndex + 1),
    );
    saveProgress(this.progress);
  }

  /** Same seeded stream as the legacy campaign (level number + sequence). */
  private buildQuestion(): Question {
    const seed = (this.levelIndex * 2654435761 + this.seq * 1013904223) >>> 0;
    return buildQuestionForLevel(this.level, this.itemIndex, rng(seed));
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, best: 0, seenHelp: false };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      best: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.best) || 0))),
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
