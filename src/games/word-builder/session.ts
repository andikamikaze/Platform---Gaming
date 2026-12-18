/*
 * Campaign session for word-builder: rack, tray, clock, score, hints, cheats
 * and saved progress. Ported from the singleplayer reducer in
 * Gaming/word-builder.js. No Phaser, no DOM.
 */
import {
  MIN_LEN,
  PASS_COST_MS,
  TARGET,
  TIME_MS,
  isFind,
  normalizeWord,
  remainingWords,
  shuffleSeeded,
  wordScore,
  type FindReason,
} from "./logic";
import { RACK_SIZE, levelConfig, type WordBuilderLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.word-builder";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export type Phase = "ready" | "playing" | "over";
export type EndReason = "target" | "time" | "exhausted" | "cheat";
export type SubmitOutcome = "ignored" | "invalid" | "claimed" | "won" | "lost";
export type PassOutcome = "ignored" | "skipped" | "lost";
export type FeedbackTone = "info" | "good" | "bad";

export interface Feedback {
  text: string;
  tone: FeedbackTone;
}

export interface Hint {
  word: string;
  reveal: number;
}

export interface LastMove {
  ok: boolean;
  word?: string;
  reason?: FindReason;
  pass?: boolean;
}

export interface WinResult {
  level: number;
  score: number;
  words: number;
  timeLeftMs: number;
  cheated: boolean;
}

export interface LoseResult {
  level: number;
  score: number;
  words: number;
  reason: EndReason;
}

export interface WordBuilderEvents {
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
  onHud?: () => void;
}

interface Progress {
  schema: number;
  maxUnlocked: number;
  bestLevel: number;
  bestScore: number;
}

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value)));
}

export function reasonText(reason: FindReason | undefined, word: string | undefined): string {
  if (reason === "short") return `Words need at least ${MIN_LEN} letters.`;
  if (reason === "dict") return `“${word ?? ""}” is not in the game dictionary.`;
  if (reason === "used") return `“${word ?? ""}” was already claimed - try another.`;
  if (reason === "tiles") return "Your tiles cannot spell that word.";
  return "Keep building words from the rack.";
}

export class WordBuilderSession {
  levelIndex = 1;
  level: WordBuilderLevel;
  letters: string[] = [];
  target = TARGET;
  timeLeftMs = TIME_MS;
  passCostMs = PASS_COST_MS;
  words: string[] = [];
  score = 0;
  wrong = 0;
  hint: Hint | null = null;
  lastMove: LastMove | null = null;
  phase: Phase = "ready";
  winner: 0 | -1 | null = null;
  endReason: EndReason | "" = "";
  tray: number[] = [];
  frozen = false;
  assisted = false;
  feedback: Feedback | null = null;
  feedbackSeq = 0;

  private progress: Progress;
  private shuffleCount = 0;
  private readonly events: WordBuilderEvents;

  constructor(events: WordBuilderEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.maxUnlocked);
    this.level = levelConfig(this.levelIndex);
    this.resetLevel();
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get maxUnlocked(): number {
    return this.progress.maxUnlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get canReveal(): boolean {
    return this.phase === "playing";
  }

  get message(): Feedback {
    if (this.feedback) return this.feedback;
    if (this.phase === "ready") return { text: "Press Start to begin.", tone: "info" };
    if (this.phase === "over") {
      return this.winner === 0
        ? { text: "Nice! Ready for the next rack?", tone: "good" }
        : { text: "Time's up. Try again!", tone: "bad" };
    }
    const move = this.lastMove;
    if (!move) return { text: `Find ${this.target} words before time runs out.`, tone: "info" };
    if (move.pass) return { text: `Skipped (-${Math.round(this.passCostMs / 1000)}s).`, tone: "info" };
    if (move.ok && move.word) return { text: `Nice! ${move.word} (+${wordScore(move.word)}).`, tone: "good" };
    return { text: reasonText(move.reason, move.word), tone: "bad" };
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.resetLevel();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  begin(): boolean {
    if (this.phase !== "ready") return false;
    this.phase = "playing";
    this.lastMove = null;
    this.events.onHud?.();
    return true;
  }

  trayWord(): string {
    return this.tray.map((index) => this.letters[index] ?? "").join("");
  }

  addTile(index: number): boolean {
    if (this.phase !== "playing") return false;
    if (index < 0 || index >= this.letters.length) return false;
    if (this.tray.includes(index)) {
      this.setFeedback("That tile is already used.", "bad");
      return false;
    }
    if (this.tray.length >= this.letters.length) return false;
    this.tray.push(index);
    return true;
  }

  addLetter(letter: string): boolean {
    if (this.phase !== "playing") return false;
    const char = letter.toUpperCase();
    const index = this.letters.findIndex((value, position) => value === char && !this.tray.includes(position));
    if (index < 0) {
      this.setFeedback(`No free “${char}” tile left.`, "bad");
      return false;
    }
    this.tray.push(index);
    return true;
  }

  removeAt(position: number): boolean {
    if (position < 0 || position >= this.tray.length) return false;
    this.tray.splice(position, 1);
    return true;
  }

  removeLast(): boolean {
    return this.removeAt(this.tray.length - 1);
  }

  clearTray(): boolean {
    if (this.tray.length === 0) return false;
    this.tray = [];
    return true;
  }

  /** Reshuffles the rack and remaps the selected tray tiles by letter. */
  shuffleRack(): void {
    if (this.phase !== "playing") return;
    const selected = this.tray.map((index) => this.letters[index] ?? "");
    this.shuffleCount += 1;
    this.letters = shuffleSeeded(this.letters, this.levelIndex * 7919 + this.shuffleCount * 104729);
    const used = new Set<number>();
    const next: number[] = [];
    for (const char of selected) {
      const index = this.letters.findIndex((value, position) => value === char && !used.has(position));
      if (index >= 0) {
        used.add(index);
        next.push(index);
      }
    }
    this.tray = next;
  }

  submit(word: string = this.trayWord()): SubmitOutcome {
    if (this.phase !== "playing") return "ignored";
    const value = normalizeWord(word, this.letters.length);
    if (!value) return "ignored";
    const result = isFind(this.words, value, this.letters.join(""));
    if (!result.ok) {
      this.wrong += 1;
      this.lastMove = { ok: false, word: value, reason: result.reason };
      this.refreshHint();
      this.feedback = null;
      this.events.onHud?.();
      return "invalid";
    }

    this.words.push(value);
    this.score += wordScore(value);
    this.wrong = 0;
    this.hint = null;
    this.lastMove = { ok: true, word: value };
    this.feedback = null;
    if (this.trayWord() === value) this.tray = [];

    if (this.words.length >= this.target) {
      this.finish(0, "target");
      return "won";
    }
    if (remainingWords(this.letters.join(""), this.words).length === 0) {
      this.finish(this.words.length >= this.target ? 0 : -1, "exhausted");
      return this.winner === 0 ? "won" : "lost";
    }
    this.events.onHud?.();
    return "claimed";
  }

  pass(): PassOutcome {
    if (this.phase !== "playing") return "ignored";
    this.timeLeftMs = Math.max(0, this.timeLeftMs - this.passCostMs);
    this.lastMove = { ok: true, pass: true };
    this.feedback = null;
    if (this.timeLeftMs <= 0) {
      this.finish(-1, "time");
      return "lost";
    }
    this.events.onHud?.();
    return "skipped";
  }

  /** Advances the clock; returns true when the level was lost on time. */
  tick(deltaMs: number): boolean {
    if (this.phase !== "playing" || this.frozen) return false;
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return false;
    this.timeLeftMs = Math.max(0, this.timeLeftMs - deltaMs);
    if (this.timeLeftMs <= 0) {
      this.finish(-1, "time");
      return true;
    }
    return false;
  }

  setFeedback(text: string, tone: FeedbackTone = "info"): void {
    this.feedback = { text, tone };
    this.feedbackSeq += 1;
  }

  clearFeedback(): void {
    this.feedback = null;
  }

  remainingWords(): string[] {
    return remainingWords(this.letters.join(""), this.words);
  }

  markAssisted(): void {
    this.assisted = true;
  }

  setFreeze(on: boolean): void {
    this.frozen = on;
    if (on) this.markAssisted();
    this.events.onHud?.();
  }

  cheatTime(): boolean {
    if (this.phase !== "playing") return false;
    this.markAssisted();
    this.timeLeftMs += 30_000;
    this.events.onHud?.();
    return true;
  }

  cheatAuto(): boolean {
    if (this.phase !== "playing") return false;
    this.markAssisted();
    const remaining = this.remainingWords();
    if (remaining.length === 0) {
      this.finish(-1, "exhausted");
      return true;
    }
    this.submit(remaining[remaining.length - 1] ?? "");
    return true;
  }

  cheatWin(): boolean {
    if (this.phase !== "playing") return false;
    this.markAssisted();
    this.finish(0, "cheat");
    return true;
  }

  private resetLevel(): void {
    const level = this.level;
    this.letters = level.letters
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, RACK_SIZE)
      .split("");
    this.target = Math.max(4, Math.floor(Number(level.target)) || TARGET);
    this.timeLeftMs = Math.max(30_000, Math.floor(Number(level.timeMs)) || TIME_MS);
    this.passCostMs = Math.max(1_000, Math.floor(Number(level.passCostMs)) || PASS_COST_MS);
    this.words = [];
    this.score = 0;
    this.wrong = 0;
    this.hint = null;
    this.lastMove = null;
    this.phase = "ready";
    this.winner = null;
    this.endReason = "";
    this.tray = [];
    this.frozen = false;
    this.assisted = false;
    this.feedback = null;
    this.shuffleCount = 0;
  }

  private refreshHint(): void {
    if (this.wrong < 2) return;
    const remaining = this.remainingWords();
    const word = remaining[0];
    if (!word) {
      this.hint = null;
      return;
    }
    this.hint = { word, reveal: Math.min(this.wrong - 1, word.length - 1) };
  }

  private finish(winner: 0 | -1, reason: EndReason): void {
    if (this.phase === "over") return;
    this.phase = "over";
    this.winner = winner;
    this.endReason = reason;
    this.frozen = false;

    if (!this.assisted) {
      if (this.score > this.progress.bestScore) this.progress.bestScore = this.score;
      if (winner === 0) {
        if (this.levelIndex >= this.progress.bestLevel) this.progress.bestLevel = this.levelIndex;
        if (this.levelIndex + 1 > this.progress.maxUnlocked) {
          this.progress.maxUnlocked = clampLevel(this.levelIndex + 1);
        }
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    if (winner === 0) {
      this.events.onWin?.({
        level: this.levelIndex,
        score: this.score,
        words: this.words.length,
        timeLeftMs: this.timeLeftMs,
        cheated: this.assisted,
      });
    } else {
      this.events.onLose?.({
        level: this.levelIndex,
        score: this.score,
        words: this.words.length,
        reason,
      });
    }
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, maxUnlocked: 1, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (raw && raw.schema === SCHEMA) {
      return {
        schema: SCHEMA,
        maxUnlocked: clampLevel(Number(raw.maxUnlocked) || 1),
        bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
        bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      };
    }
  } catch {
    /* storage blocked or malformed: start fresh */
  }
  return freshProgress();
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        maxUnlocked: clampLevel(progress.maxUnlocked),
        bestLevel: Math.max(0, Math.min(MAX_LEVEL, progress.bestLevel | 0)),
        bestScore: Math.max(0, progress.bestScore | 0),
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
