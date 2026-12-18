/*
 * Wordle session: round flow, hints, cheats and versioned campaign progress.
 * Headless on purpose - the Phaser scene only renders the snapshot it gets.
 */
import {
  BASE_TRIES,
  MAX_TRIES,
  WORD_LENGTH,
  hintText,
  isDictionaryWord,
  keyboardStates,
  normalizeWord,
  scoreGuess,
  type TileScore,
} from "./logic";
import { getWordleLevel } from "./levels";

/** New progress namespace; legacy `wordleCampaign_v1` is intentionally ignored. */
export const PROGRESS_KEY = "gamespace.v2.wordle";
export const PROGRESS_SCHEMA = 1;
export const MAX_LEVEL = 9999;

export interface WordleRow {
  word: string;
  score: TileScore[];
}

export type WordleStatus = "playing" | "won" | "lost";

export interface WordleState {
  levelNum: number;
  answer: string;
  clue: string;
  tries: number;
  rows: WordleRow[];
  /** Letters typed into the active row. */
  current: string;
  status: WordleStatus;
  /** Board positions revealed by the cheat. */
  reveals: number[];
  cheated: boolean;
  endless: boolean;
  peeked: boolean;
  deadMarked: boolean;
  notice: string | null;
  noticeSeq: number;
}

export interface WordleProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  seenHelp: boolean;
}

/** Minimal storage surface so tests can run without a browser. */
export interface ProgressStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function freshProgress(): WordleProgress {
  return { schema: PROGRESS_SCHEMA, unlocked: 1, bestLevel: 0, seenHelp: false };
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

export function loadProgress(storage: ProgressStorage | null = defaultStorage()): WordleProgress {
  if (!storage) return freshProgress();
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PROGRESS_KEY) ?? "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return freshProgress();
    const raw = parsed as Record<string, unknown>;
    if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
    return {
      schema: PROGRESS_SCHEMA,
      unlocked: clampInt(raw.unlocked, 1, MAX_LEVEL, 1),
      bestLevel: clampInt(raw.bestLevel, 0, MAX_LEVEL, 0),
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: WordleProgress, storage: ProgressStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify({ ...progress, schema: PROGRESS_SCHEMA }));
  } catch {
    /* storage full or unavailable - progress is best effort, like the legacy game */
  }
}

export type SubmitOutcome = "ignored" | "short" | "unknown" | "scored" | "won" | "lost";

export interface WordleSessionOptions {
  storage?: ProgressStorage | null;
  /** Injectable randomness for the reveal cheat (defaults to Math.random). */
  random?: () => number;
}

export class WordleSession {
  /** Wired by the game after construction; never called from the constructor. */
  onChange: ((state: WordleState) => void) | null = null;

  private readonly storage: ProgressStorage | null;
  private readonly random: () => number;
  private progressValue: WordleProgress;
  private current: WordleState | null = null;
  private noticeCounter = 0;

  constructor(options: WordleSessionOptions = {}) {
    this.storage = options.storage === undefined ? defaultStorage() : options.storage;
    this.random = options.random ?? Math.random;
    this.progressValue = loadProgress(this.storage);
  }

  get progress(): WordleProgress {
    return this.progressValue;
  }

  get state(): WordleState | null {
    return this.current;
  }

  get bestLevel(): number {
    return this.progressValue.bestLevel;
  }

  /** Starts (or resumes) the campaign at the highest unlocked level. */
  start(): void {
    this.progressValue = loadProgress(this.storage);
    this.loadLevel(Math.max(1, this.progressValue.unlocked));
  }

  loadLevel(levelNum: number): void {
    const index = Math.max(1, Math.min(MAX_LEVEL, Math.floor(levelNum)));
    const data = getWordleLevel(index).data;
    this.noticeCounter += 1;
    this.current = {
      levelNum: index,
      answer: normalizeWord(data.answer),
      clue: data.clue,
      tries: Math.max(1, Math.min(MAX_TRIES, Math.floor(Number(data.tries)) || BASE_TRIES)),
      rows: [],
      current: "",
      status: "playing",
      reveals: [],
      cheated: false,
      endless: Boolean(data.endless),
      peeked: false,
      deadMarked: false,
      notice: null,
      noticeSeq: this.noticeCounter,
    };
    this.emit();
  }

  restart(): void {
    if (this.current) this.loadLevel(this.current.levelNum);
    else this.start();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progressValue = freshProgress();
    saveProgress(this.progressValue, this.storage);
    this.loadLevel(1);
  }

  /** Loads any level for practice; cheated so progress is never saved. */
  cheatJump(levelNum: number): void {
    this.loadLevel(levelNum);
    const state = this.current;
    if (!state) return;
    state.cheated = true;
    state.notice = "Practice run - progress is not saved.";
    this.noticeCounter += 1;
    state.noticeSeq = this.noticeCounter;
    this.emit();
  }

  next(): void {
    if (this.current) this.loadLevel(this.current.levelNum + 1);
    else this.start();
  }

  /** Routes "ENTER", "BACK"/"DEL" or a single letter. */
  press(key: string): void {
    const value = key.toUpperCase();
    if (value === "ENTER") {
      this.submit();
      return;
    }
    if (value === "BACK" || value === "BACKSPACE" || value === "DEL") {
      this.backspace();
      return;
    }
    this.typeLetter(value);
  }

  typeLetter(letter: string): boolean {
    const state = this.current;
    if (!state || state.status !== "playing") return false;
    const value = normalizeWord(letter).slice(0, 1);
    if (!/^[A-Z]$/.test(value)) return false;
    if (state.current.length >= WORD_LENGTH) return false;
    state.current += value;
    state.notice = null;
    this.emit();
    return true;
  }

  backspace(): boolean {
    const state = this.current;
    if (!state || state.status !== "playing" || state.current.length === 0) return false;
    state.current = state.current.slice(0, -1);
    this.emit();
    return true;
  }

  submit(): SubmitOutcome {
    const state = this.current;
    if (!state || state.status !== "playing") return "ignored";
    if (state.rows.length >= state.tries) {
      this.setNotice("No attempts left.");
      return "ignored";
    }
    if (state.current.length < WORD_LENGTH) {
      this.setNotice(`Need ${WORD_LENGTH - state.current.length} more letter(s).`);
      return "short";
    }
    if (!isDictionaryWord(state.current)) {
      this.setNotice("That word is not in the dictionary.");
      return "unknown";
    }

    const word = state.current;
    state.current = "";
    state.notice = null;
    state.rows.push({ word, score: scoreGuess(word, state.answer) });

    if (word === state.answer) {
      state.status = "won";
      this.finish();
      return "won";
    }
    if (state.rows.length >= state.tries) {
      state.status = "lost";
      this.emit();
      return "lost";
    }
    this.emit();
    return "scored";
  }

  /* ------------------------------- cheats ------------------------------- */

  cheatPeek(): boolean {
    const state = this.current;
    if (!state) return false;
    state.peeked = !state.peeked;
    if (state.peeked && state.status === "playing") state.cheated = true;
    this.emit();
    return true;
  }

  cheatDead(): boolean {
    const state = this.current;
    if (!state || state.status !== "playing") return false;
    state.deadMarked = !state.deadMarked;
    if (state.deadMarked) state.cheated = true;
    this.emit();
    return true;
  }

  cheatReveal(): boolean {
    const state = this.current;
    if (!state || state.status !== "playing") return false;
    const left = Array.from({ length: WORD_LENGTH }, (_, index) => index).filter(
      (index) => !state.reveals.includes(index),
    );
    const pick = left[Math.floor(this.random() * left.length)] ?? left[0];
    if (pick === undefined) {
      this.setNotice("Every position is already revealed.");
      return false;
    }
    state.reveals.push(pick);
    state.cheated = true;
    this.emit();
    return true;
  }

  cheatFill(): boolean {
    const state = this.current;
    if (!state || state.status !== "playing") return false;
    if (state.rows.length >= state.tries) {
      this.setNotice("No attempts left.");
      return false;
    }
    state.current = state.answer;
    state.cheated = true;
    this.setNotice("Answer filled - press ENTER.");
    return true;
  }

  cheatTries(): boolean {
    const state = this.current;
    if (!state || state.status !== "playing") return false;
    state.cheated = true;
    state.tries = Math.min(MAX_TRIES, state.tries + 2);
    this.emit();
    return true;
  }

  /* ------------------------------- helpers ------------------------------ */

  keyStates(): Record<string, TileScore> {
    const state = this.current;
    if (!state) return {};
    return keyboardStates(state.rows, state.answer, state.deadMarked);
  }

  /** Progressive hint for the hint control; empty once the level ended. */
  hintLine(): string {
    const state = this.current;
    if (!state || state.status !== "playing") return "";
    const wrong = state.rows.length;
    if (wrong >= 2) return hintText(state.answer, wrong);
    return `Hint unlocks after ${2 - wrong} more wrong guess(es).`;
  }

  setNotice(text: string | null): void {
    const state = this.current;
    if (!state) return;
    this.noticeCounter += 1;
    state.notice = text;
    state.noticeSeq = this.noticeCounter;
    this.emit();
  }

  /** Clears a notice only when it is still the one the caller scheduled. */
  clearNotice(seq: number): void {
    const state = this.current;
    if (!state || state.noticeSeq !== seq) return;
    state.notice = null;
    this.emit();
  }

  markHelpSeen(): void {
    if (this.progressValue.seenHelp) return;
    this.progressValue.seenHelp = true;
    saveProgress(this.progressValue, this.storage);
  }

  save(): void {
    saveProgress(this.progressValue, this.storage);
  }

  private finish(): void {
    const state = this.current;
    if (!state) return;
    if (state.status === "won" && !state.cheated) {
      this.progressValue.unlocked = Math.max(
        this.progressValue.unlocked,
        Math.min(MAX_LEVEL, state.levelNum + 1),
      );
      this.progressValue.bestLevel = Math.max(this.progressValue.bestLevel, state.levelNum);
      saveProgress(this.progressValue, this.storage);
    }
    this.emit();
  }

  private emit(): void {
    if (this.current) this.onChange?.(this.current);
  }
}
