/*
 * Word Guess session: level flow, score, cheats and versioned progress.
 * Headless on purpose - the Phaser scene only renders the state it receives.
 */
import { HINT_AT, LIVES, SOLVE_BONUS, applyGuess, countHits, isSolvable } from "./logic";
import { WORD_BANK, getWordGuessLevel } from "./levels";

/** New progress namespace; legacy `gamespace_*` keys are intentionally ignored. */
export const PROGRESS_KEY = "gamespace.v2.word-guess";
export const PROGRESS_SCHEMA = 2;
/** Handcrafted levels before the endless generator. */
export const CAMPAIGN_LEVELS = 100;

export interface WordGuessWord {
  word: string;
  hint: string;
  category: string;
  attempts: number;
}

export interface WordGuessLast {
  letter: string;
  hit: boolean;
  count?: number;
  cheat?: boolean;
}

export interface WordGuessBetween {
  type: "solved" | "fail";
  word: string;
  bonus?: number;
}

export type WordGuessPhase = "playing" | "between";

export interface WordGuessState {
  phase: WordGuessPhase;
  levelNum: number;
  word: WordGuessWord;
  guessed: string[];
  wrongs: string[];
  score: number;
  last: WordGuessLast | null;
  notice: string | null;
  between: WordGuessBetween | null;
  cheatsUsed: boolean;
}

export interface WordGuessProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  bestLevel: number;
  solved: Record<string, boolean>;
  seenHelp: boolean;
}

/** Minimal storage surface so tests can run without a browser. */
export interface ProgressStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function freshProgress(): WordGuessProgress {
  return { schema: PROGRESS_SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 1, solved: {}, seenHelp: false };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Math.floor(Number(value));
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function defaultStorage(): ProgressStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadProgress(storage: ProgressStorage | null = defaultStorage()): WordGuessProgress {
  if (!storage) return freshProgress();
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PROGRESS_KEY) ?? "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return freshProgress();
    const raw = parsed as Record<string, unknown>;
    if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();

    const solved: Record<string, boolean> = {};
    if (raw.solved && typeof raw.solved === "object" && !Array.isArray(raw.solved)) {
      for (const [key, value] of Object.entries(raw.solved as Record<string, unknown>)) {
        if (value) solved[key] = true;
      }
    }

    return {
      schema: PROGRESS_SCHEMA,
      unlocked: clampInt(raw.unlocked, 1, 9999, 1),
      bestScore: clampInt(raw.bestScore, 0, Number.MAX_SAFE_INTEGER, 0),
      bestLevel: clampInt(raw.bestLevel, 1, 9999, 1),
      solved,
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: WordGuessProgress, storage: ProgressStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify({ ...progress, schema: PROGRESS_SCHEMA }));
  } catch {
    /* storage full or unavailable - progress is best effort, like the legacy game */
  }
}

export interface WordGuessSessionOptions {
  storage?: ProgressStorage | null;
  /** Injectable randomness for the reveal/skip cheats (defaults to Math.random). */
  random?: () => number;
}

export class WordGuessSession {
  /** Wired by the game after construction; never called from the constructor. */
  onChange: ((state: WordGuessState) => void) | null = null;

  private readonly storage: ProgressStorage | null;
  private readonly random: () => number;
  private progressValue: WordGuessProgress;
  private current: WordGuessState | null = null;
  private practice = false;

  constructor(options: WordGuessSessionOptions = {}) {
    this.storage = options.storage === undefined ? defaultStorage() : options.storage;
    this.random = options.random ?? Math.random;
    this.progressValue = loadProgress(this.storage);
  }

  get progress(): WordGuessProgress {
    return this.progressValue;
  }

  get state(): WordGuessState | null {
    return this.current;
  }

  get bestScore(): number {
    return this.progressValue.bestScore;
  }

  /** Starts (or resumes) the campaign at the highest unlocked level. */
  start(): void {
    this.progressValue = loadProgress(this.storage);
    this.loadLevel(this.progressValue.unlocked, false);
  }

  loadLevel(levelNum: number, keepScore: boolean): void {
    const index = Math.max(1, Math.floor(levelNum));
    const data = getWordGuessLevel(index).data;
    this.current = {
      phase: "playing",
      levelNum: index,
      word: {
        word: data.word,
        hint: data.hint,
        category: data.category,
        attempts: Math.max(1, Number(data.attempts) || LIVES),
      },
      guessed: [],
      wrongs: [],
      score: keepScore && this.current ? this.current.score : 0,
      last: null,
      notice: null,
      between: null,
      cheatsUsed: false,
    };
    this.practice = false;
    this.emit();
  }

  /** Loads any level for practice; the run never saves progress or best score. */
  cheatJump(levelNum: number): void {
    this.loadLevel(levelNum, false);
    this.practice = true;
    if (this.current) this.current.cheatsUsed = true;
  }

  retry(): void {
    if (!this.current) {
      this.start();
      return;
    }
    this.loadLevel(this.current.levelNum, false);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progressValue = freshProgress();
    saveProgress(this.progressValue, this.storage);
    this.loadLevel(1, false);
  }

  next(): void {
    if (!this.current) {
      this.start();
      return;
    }
    this.loadLevel(this.current.levelNum + 1, false);
  }

  /** Returns true when the letter was consumed. */
  guess(letter: string): boolean {
    const state = this.current;
    if (!state || state.phase !== "playing") return false;
    const value = letter.toUpperCase();
    if (!/^[A-Z]$/.test(value)) return false;
    if (state.guessed.includes(value) || state.wrongs.includes(value)) return false;

    const result = applyGuess(state.word.word, state.guessed, value);
    state.notice = null;

    if (result.wrong) {
      state.wrongs.push(value);
      state.last = { letter: value, hit: false };
      if (state.wrongs.length >= state.word.attempts) this.finish("fail");
    } else {
      const hits = countHits(state.word.word, value);
      state.guessed = result.guessed;
      state.score += hits;
      state.last = { letter: value, hit: true, count: hits };
      if (result.solved) {
        state.score += SOLVE_BONUS;
        this.finish("solved", SOLVE_BONUS);
      }
    }

    this.emit();
    return true;
  }

  /** Cheat: reveal one still-hidden letter. */
  revealLetter(): boolean {
    const state = this.current;
    if (!state || state.phase !== "playing") return false;
    const remaining = [...new Set(state.word.word)].filter((ch) => !state.guessed.includes(ch));
    if (remaining.length === 0) return false;
    const letter = remaining[Math.floor(this.random() * remaining.length)];
    if (!letter) return false;

    const result = applyGuess(state.word.word, state.guessed, letter);
    const hits = countHits(state.word.word, letter);
    state.guessed = result.guessed;
    state.score += hits;
    state.cheatsUsed = true;
    state.last = { letter, hit: true, count: hits, cheat: true };
    if (result.solved) {
      state.score += SOLVE_BONUS;
      this.finish("solved", SOLVE_BONUS);
    }
    this.emit();
    return true;
  }

  /** Cheat: remove the most recent miss. */
  eraseMiss(): boolean {
    const state = this.current;
    if (!state || state.phase !== "playing" || state.wrongs.length === 0) return false;
    state.wrongs.pop();
    state.cheatsUsed = true;
    state.notice = "Cheat: erased a miss";
    this.emit();
    return true;
  }

  /** Cheat: deal another solvable word for this level. */
  skipWord(): boolean {
    const state = this.current;
    if (!state || state.phase !== "playing") return false;
    const rest = WORD_BANK.filter(
      (record) => record.word !== state.word.word && isSolvable(record.word, WORD_BANK, state.word.attempts),
    );
    const pick = rest[Math.floor(this.random() * rest.length)];
    if (!pick) return false;

    state.word = { word: pick.word, hint: pick.hint, category: pick.category, attempts: state.word.attempts };
    state.guessed = [];
    state.wrongs = [];
    state.last = null;
    state.notice = "Cheat: new word dealt";
    state.cheatsUsed = true;
    this.emit();
    return true;
  }

  /** Cheat: mark the clear assisted and hand back the word to display. */
  peek(): string | null {
    const state = this.current;
    if (!state || state.phase !== "playing") return null;
    state.cheatsUsed = true;
    this.emit();
    return state.word.word;
  }

  hintUnlocked(): boolean {
    const state = this.current;
    if (!state) return false;
    return state.wrongs.length >= HINT_AT || state.phase === "between";
  }

  setNotice(message: string | null): void {
    if (!this.current) return;
    this.current.notice = message;
    this.emit();
  }

  markHelpSeen(): void {
    if (this.progressValue.seenHelp) return;
    this.progressValue.seenHelp = true;
    saveProgress(this.progressValue, this.storage);
  }

  clearedCount(): number {
    return Object.keys(this.progressValue.solved).filter((key) => Number(key) <= CAMPAIGN_LEVELS).length;
  }

  save(): void {
    saveProgress(this.progressValue, this.storage);
  }

  private finish(type: "solved" | "fail", bonus?: number): void {
    const state = this.current;
    if (!state) return;
    state.phase = "between";
    state.between = bonus === undefined ? { type, word: state.word.word } : { type, word: state.word.word, bonus };

    if (type === "solved" && !this.practice) {
      this.progressValue.solved[String(state.levelNum)] = true;
      this.progressValue.unlocked = Math.max(this.progressValue.unlocked, state.levelNum + 1);
      this.progressValue.bestLevel = Math.max(this.progressValue.bestLevel, state.levelNum + 1);
      if (!state.cheatsUsed && state.score > this.progressValue.bestScore) {
        this.progressValue.bestScore = state.score;
      }
    }
    if (!this.practice) saveProgress(this.progressValue, this.storage);
  }

  private emit(): void {
    if (this.current) this.onChange?.(this.current);
  }
}
