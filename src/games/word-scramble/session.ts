/*
 * Campaign session for Word Scramble: entry, clock, score, hints, cheats and
 * saved progress. Ported from the singleplayer state machine in
 * Gaming/word-scramble.js. No Phaser, no DOM.
 */
import { REVEAL_MS, WRONG_FOR_HINT, roundScore } from "./logic";
import { levelConfig, type WordScrambleLevel } from "./levels";

/** New progress namespace; legacy `wordScramble*` keys are intentionally ignored. */
export const PROGRESS_KEY = "gamespace.v2.word-scramble";
export const PROGRESS_SCHEMA = 1;
const MAX_LEVEL = 9999;

export type Phase = "ready" | "playing" | "reveal" | "cleared" | "failed";
export type CheatKind = "reveal" | "solve" | "time" | "freeze" | "hint";
export type SubmitOutcome = "ignored" | "incomplete" | "wrong" | "solved" | "failed";
export type LoseReason = "skip" | "timeout" | "attempts";

export type LastEvent =
  | { kind: "start" }
  | { kind: "wrong"; n: number; guess: string }
  | { kind: "incomplete" }
  | { kind: "solve"; pts: number }
  | { kind: "skip" }
  | { kind: "timeout" }
  | { kind: "attempts" };

export type Tone = "" | "good" | "bad";

export interface Message {
  text: string;
  tone: Tone;
}

export interface HintView {
  text: string;
  /** True when the text came from the reveal cheat (styled differently). */
  cheat: boolean;
}

export interface WinResult {
  level: number;
  score: number;
  pts: number;
  cheated: boolean;
}

export interface LoseResult {
  level: number;
  score: number;
  reason: LoseReason;
}

export interface SessionEvents {
  onHud?: () => void;
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
}

export interface WordScrambleProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

/** Minimal storage surface so tests can run without a browser. */
export interface ProgressStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value)));
}

function defaultStorage(): ProgressStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function freshProgress(): WordScrambleProgress {
  return { schema: PROGRESS_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

export function loadProgress(storage: ProgressStorage | null = defaultStorage()): WordScrambleProgress {
  if (!storage) return freshProgress();
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PROGRESS_KEY) ?? "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return freshProgress();
    const raw = parsed as Record<string, unknown>;
    if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
    return {
      schema: PROGRESS_SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(
  progress: WordScrambleProgress,
  storage: ProgressStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        schema: PROGRESS_SCHEMA,
        unlocked: clampLevel(progress.unlocked),
        bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(progress.bestLevel))),
        bestScore: Math.max(0, Math.floor(progress.bestScore)),
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class WordScrambleSession {
  levelIndex = 1;
  level: WordScrambleLevel;
  phase: Phase = "ready";
  /** Tile indexes (into `level.grid`) picked so far, in slot order. */
  entry: number[] = [];
  score = 0;
  solved = 0;
  wrong = 0;
  timeLeftMs = 0;
  frozen = false;
  cheated = false;
  cheatReveal = false;
  revealWord: string | null = null;
  last: LastEvent | null = null;

  private frozenLeftMs = 0;
  private revealLeftMs = 0;
  private revealNext: "cleared" | "failed" = "failed";
  private progressValue: WordScrambleProgress;
  private readonly storage: ProgressStorage | null;
  private readonly events: SessionEvents;

  constructor(events: SessionEvents = {}, storage: ProgressStorage | null = defaultStorage()) {
    this.events = events;
    this.storage = storage;
    this.progressValue = loadProgress(storage);
    this.levelIndex = clampLevel(this.progressValue.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.resetLevel();
  }

  get progress(): WordScrambleProgress {
    return this.progressValue;
  }

  get bestScore(): number {
    return this.progressValue.bestScore;
  }

  get maxUnlocked(): number {
    return this.progressValue.unlocked;
  }

  get bestLevel(): number {
    return this.progressValue.bestLevel;
  }

  get canEdit(): boolean {
    return this.phase === "playing";
  }

  get maxAttempts(): number {
    return Math.max(0, Math.floor(this.level.attempts));
  }

  get timeRatio(): number {
    const limit = Math.max(1, this.level.timeMs);
    return Math.max(0, Math.min(1, this.timeLeftMs / limit));
  }

  /** Starts the round at the highest unlocked level. */
  start(index: number = this.levelIndex): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.resetLevel();
  }

  /** Header restart: back to the ready screen for the same level. */
  restart(): void {
    this.resetLevel();
    this.events.onHud?.();
  }

  /** Result-screen retry: restart and immediately begin the round. */
  retry(): void {
    this.resetLevel();
    this.begin();
  }

  /** Result-screen next: load the following level and begin it. */
  next(): void {
    this.levelIndex = clampLevel(this.levelIndex + 1);
    this.level = levelConfig(this.levelIndex);
    this.resetLevel();
    this.begin();
  }

  begin(): boolean {
    if (this.phase !== "ready") return false;
    this.phase = "playing";
    this.last = { kind: "start" };
    this.events.onHud?.();
    return true;
  }

  entryWord(): string {
    return this.entry.map((index) => this.level.grid.charAt(index)).join("");
  }

  addTile(index: number): boolean {
    if (!this.canEdit) return false;
    if (index < 0 || index >= this.level.grid.length) return false;
    if (this.entry.includes(index)) return false;
    if (this.entry.length >= this.level.word.length) return false;
    this.entry.push(index);
    return true;
  }

  addLetter(letter: string): boolean {
    if (!this.canEdit) return false;
    const char = letter.toUpperCase();
    if (!/^[A-Z]$/.test(char)) return false;
    if (this.entry.length >= this.level.word.length) return false;
    for (let index = 0; index < this.level.grid.length; index += 1) {
      if (this.level.grid.charAt(index) === char && !this.entry.includes(index)) {
        this.entry.push(index);
        return true;
      }
    }
    return false;
  }

  removeAt(position: number): boolean {
    if (position < 0 || position >= this.entry.length) return false;
    this.entry.splice(position, 1);
    return true;
  }

  removeLast(): boolean {
    return this.removeAt(this.entry.length - 1);
  }

  clearEntry(): boolean {
    if (this.entry.length === 0) return false;
    this.entry = [];
    return true;
  }

  submit(): SubmitOutcome {
    if (!this.canEdit) return "ignored";
    if (this.entry.length < this.level.word.length) {
      this.last = { kind: "incomplete" };
      this.events.onHud?.();
      return "incomplete";
    }
    const guess = this.entryWord();
    if (guess === this.level.word) {
      this.solveWord();
      return "solved";
    }

    this.wrong += 1;
    this.last = { kind: "wrong", n: this.wrong, guess };
    if (this.maxAttempts > 0 && this.wrong >= this.maxAttempts) {
      this.beginReveal("failed", { kind: "attempts" });
      return "failed";
    }
    this.events.onHud?.();
    return "wrong";
  }

  /** Legacy "Reveal" button: shows the answer and fails the level. */
  skip(): boolean {
    if (!this.canEdit) return false;
    this.beginReveal("failed", { kind: "skip" });
    return true;
  }

  cheat(kind: CheatKind): boolean {
    if (!this.canEdit) return false;
    this.cheated = true;
    if (kind === "reveal") {
      this.cheatReveal = true;
    } else if (kind === "solve") {
      this.solveWord();
    } else if (kind === "time") {
      if (this.frozen) this.frozenLeftMs += 15_000;
      else this.timeLeftMs += 15_000;
    } else if (kind === "freeze") {
      if (this.frozen) {
        this.timeLeftMs = this.frozenLeftMs;
        this.frozen = false;
      } else {
        this.frozenLeftMs = this.timeLeftMs;
        this.frozen = true;
      }
    } else if (kind === "hint") {
      this.wrong = Math.max(this.wrong, WRONG_FOR_HINT);
    }
    this.events.onHud?.();
    return true;
  }

  /**
   * Advances the clock or the reveal pause. Returns true when the phase
   * changed so the view knows it has to re-render.
   */
  tick(deltaMs: number): boolean {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return false;
    if (this.phase === "reveal") {
      this.revealLeftMs = Math.max(0, this.revealLeftMs - deltaMs);
      if (this.revealLeftMs > 0) return false;
      this.completeReveal();
      return true;
    }
    if (this.phase !== "playing" || this.frozen) return false;
    this.timeLeftMs = Math.max(0, this.timeLeftMs - deltaMs);
    if (this.timeLeftMs > 0) return false;
    this.beginReveal("failed", { kind: "timeout" });
    return true;
  }

  /** Clue, unlocked hint or cheat reveal for the hint bar. */
  hintView(): HintView | null {
    if (this.phase !== "playing") return null;
    if (this.cheatReveal) {
      return { text: `Cheat reveal: the word is ${this.level.word}.`, cheat: true };
    }
    if (this.wrong >= WRONG_FOR_HINT) {
      return {
        text: `Hint: ${this.level.clue} It starts with ${this.level.word.charAt(0)}.`,
        cheat: false,
      };
    }
    return { text: `Clue: ${this.level.clue}`, cheat: false };
  }

  /** Toast line, mirroring the legacy toastFromState() switch. */
  message(): Message {
    const last = this.last;
    if (!last) {
      if (this.phase === "ready") return { text: "Press start when you are ready.", tone: "" };
      if (this.phase === "cleared") return { text: "Level cleared!", tone: "good" };
      if (this.phase === "failed") return { text: "Try this level again.", tone: "bad" };
      return { text: "Unscramble the tiles before time runs out.", tone: "" };
    }
    if (last.kind === "start") return { text: "Go! Unscramble the word.", tone: "good" };
    if (last.kind === "wrong") {
      const base = `"${last.guess}" is not it - try again.`;
      return { text: this.wrong === WRONG_FOR_HINT ? `${base} Hint unlocked!` : base, tone: "bad" };
    }
    if (last.kind === "incomplete") return { text: "Use all the letters first.", tone: "bad" };
    if (last.kind === "solve") return { text: `Correct! +${last.pts} points`, tone: "good" };
    if (last.kind === "skip") {
      return { text: `Revealed - it was ${this.revealWord ?? this.level.word}.`, tone: "bad" };
    }
    if (last.kind === "timeout") {
      return { text: `Time is up - it was ${this.revealWord ?? this.level.word}.`, tone: "bad" };
    }
    if (last.kind === "attempts") {
      return { text: `Out of attempts - it was ${this.revealWord ?? this.level.word}.`, tone: "bad" };
    }
    return { text: "", tone: "" };
  }

  private resetLevel(): void {
    this.phase = "ready";
    this.entry = [];
    this.score = 0;
    this.solved = 0;
    this.wrong = 0;
    this.timeLeftMs = Math.max(1_000, Math.floor(this.level.timeMs));
    this.frozen = false;
    this.frozenLeftMs = 0;
    this.cheated = false;
    this.cheatReveal = false;
    this.revealWord = null;
    this.last = null;
    this.revealLeftMs = 0;
    this.revealNext = "failed";
  }

  private solveWord(): void {
    const pts = roundScore(this.timeLeftMs, this.level.timeMs);
    this.score += pts;
    this.solved += 1;
    this.beginReveal("cleared", { kind: "solve", pts });
  }

  private beginReveal(next: "cleared" | "failed", last: LastEvent): void {
    this.phase = "reveal";
    this.revealNext = next;
    this.revealWord = this.level.word;
    this.last = last;
    this.revealLeftMs = REVEAL_MS;
    this.frozen = false;
    this.events.onHud?.();
  }

  private completeReveal(): void {
    const next = this.revealNext;
    this.phase = next;
    if (next === "cleared") {
      const level = this.levelIndex;
      if (level >= this.progressValue.bestLevel) {
        this.progressValue.bestLevel = Math.max(this.progressValue.bestLevel, level);
      }
      if (level >= this.progressValue.unlocked) {
        this.progressValue.unlocked = clampLevel(level + 1);
      }
      if (!this.cheated && this.score > this.progressValue.bestScore) {
        this.progressValue.bestScore = this.score;
      }
      saveProgress(this.progressValue, this.storage);
      this.events.onWin?.({
        level,
        score: this.score,
        pts: this.last?.kind === "solve" ? this.last.pts : 0,
        cheated: this.cheated,
      });
    } else {
      const reason: LoseReason =
        this.last?.kind === "timeout" ? "timeout" : this.last?.kind === "attempts" ? "attempts" : "skip";
      this.events.onLose?.({ level: this.levelIndex, score: this.score, reason });
    }
    this.events.onHud?.();
  }
}
