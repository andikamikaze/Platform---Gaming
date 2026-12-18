/*
 * Word Chain campaign session: chain state, countdown, skips, hints, cheats and
 * saved progress. Ported from the singleplayer reducer in
 * Gaming/word-chain.js. No Phaser, no DOM.
 */
import {
  DEFAULT_SKIPS,
  DEFAULT_TURN_MS,
  MAX_WORD_LENGTH,
  bestNext,
  canFinish,
  canPlay,
  candidates,
  hintFor,
  lastLetter,
  missText,
  sanitizeWord,
  shuffleSeeded,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type WordChainLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.word-chain";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

interface Progress {
  schema: number;
  unlocked: number;
  bestScore: number;
  bestLevel: number;
}

export type FeedbackKind = "info" | "good" | "bad" | "cheat";

export interface Feedback {
  kind: FeedbackKind;
  text: string;
}

export type EndReason = "complete" | "timeout" | "stuck";
export type CheatKind = "reveal" | "hint" | "autoplay" | "time" | "freeze" | "skips";

export interface RevealState {
  round: number;
  length: number;
  word: string;
  prefix: number;
  source: "cheat" | "hint";
}

export interface WinResult {
  level: number;
  score: number;
  best: number;
  unlocked: number;
  cheated: boolean;
}

export interface LoseResult {
  level: number;
  reason: Exclude<EndReason, "complete">;
  score: number;
}

export interface WordChainEvents {
  onHud?: () => void;
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
  onMessage?: (feedback: Feedback) => void;
}

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value)));
}

export class WordChainSession {
  levelIndex = 1;
  level: WordChainLevel;
  chain: string[] = [];
  typed = "";
  score = 0;
  skips = DEFAULT_SKIPS;
  misses = 0;
  cheated = false;
  phase: "play" | "over" = "play";
  won = false;
  endReason: EndReason | null = null;
  frozen = false;
  remainingMs = DEFAULT_TURN_MS;
  reveal: RevealState | null = null;
  round = 0;
  feedback: Feedback = { kind: "info", text: "" };

  private progress: Progress;
  private readonly events: WordChainEvents;
  private lastSecond = -1;
  private replaceTyped = false;

  constructor(events: WordChainEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    const index = clampLevel(this.progress.unlocked);
    // begin() never emits events, so a constructor call is safe.
    this.level = levelConfig(index);
    this.begin(index);
  }

  /* ------------------------------- labels ------------------------------- */

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get levelLabel(): string {
    return this.levelIndex <= CAMPAIGN_LEVELS
      ? `${this.levelIndex}/${CAMPAIGN_LEVELS}`
      : `E${this.levelIndex - CAMPAIGN_LEVELS}`;
  }

  get chainTarget(): number {
    return this.level.chainTarget;
  }

  get nextLetter(): string {
    const last = this.chain[this.chain.length - 1];
    return last ? lastLetter(last) : "";
  }

  get timerRatio(): number {
    const total = Math.max(1, this.level.turnMs);
    return Math.max(0, Math.min(1, this.remainingMs / total));
  }

  get secondsLeft(): number {
    return Math.max(0, Math.ceil(this.remainingMs / 1000));
  }

  /* -------------------------------- flow -------------------------------- */

  /** Loads a level. Never emits HUD events (callers refresh after). */
  begin(index: number): void {
    this.round += 1;
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.chain = [this.level.start];
    this.typed = "";
    this.score = 0;
    this.skips = Math.max(0, this.level.skips);
    this.misses = 0;
    this.cheated = false;
    this.phase = "play";
    this.won = false;
    this.endReason = null;
    this.frozen = false;
    this.remainingMs = this.level.turnMs;
    this.reveal = null;
    this.lastSecond = -1;
    this.replaceTyped = false;
    const tag =
      this.levelIndex <= CAMPAIGN_LEVELS ? `Level ${this.levelIndex}` : `Endless ${this.levelIndex}`;
    const theme = this.level.theme.startsWith("Endless ") ? "" : ` - ${this.level.theme}`;
    this.feedback = {
      kind: "info",
      text: `${tag}${theme}. Build the chain to ${this.level.chainTarget} words.`,
    };
  }

  restart(): void {
    this.begin(this.levelIndex);
    this.events.onHud?.();
  }

  next(): void {
    this.begin(this.levelIndex + 1);
    this.events.onHud?.();
  }

  retry(): void {
    this.begin(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.begin(1);
    this.events.onHud?.();
  }

  /* -------------------------------- clock ------------------------------- */

  /** Advances the per-word countdown. Returns true when the shown second changed. */
  tick(deltaMs: number): boolean {
    if (this.phase !== "play" || this.frozen || deltaMs <= 0) return false;
    this.remainingMs = Math.max(0, this.remainingMs - Math.min(deltaMs, 1000));
    const second = this.secondsLeft;
    if (second !== this.lastSecond) {
      this.lastSecond = second;
      this.events.onHud?.();
    }
    if (this.remainingMs <= 0) {
      this.finish("timeout");
      return true;
    }
    return false;
  }

  /* -------------------------------- input ------------------------------- */

  typeChar(value: string): boolean {
    if (this.phase !== "play") return false;
    const clean = value.toUpperCase().replace(/[^A-Z]/g, "");
    if (!clean) return false;
    const base = this.replaceTyped ? "" : this.typed;
    const next = (base + clean).slice(0, MAX_WORD_LENGTH);
    this.replaceTyped = false;
    if (next === this.typed) return false;
    this.typed = next;
    return true;
  }

  backspace(): boolean {
    if (this.phase !== "play") return false;
    this.replaceTyped = false;
    if (this.typed.length === 0) return false;
    this.typed = this.typed.slice(0, -1);
    return true;
  }

  clearTyped(): void {
    this.typed = "";
    this.replaceTyped = false;
  }

  /** Clicking the last tile seeds the input with its final letter. */
  seedFromLast(): string {
    if (this.phase !== "play") return this.typed;
    this.typed = this.nextLetter.slice(0, MAX_WORD_LENGTH);
    this.replaceTyped = false;
    return this.typed;
  }

  /** Returns the outcome so the scene can decide what to re-render. */
  submit(): "ignored" | "invalid" | "played" {
    if (this.phase !== "play") return "ignored";
    const word = sanitizeWord(this.typed);
    if (!word) return "ignored";
    const check = canPlay(this.chain, word);
    if (!check.ok) {
      this.misses += 1;
      this.typed = word;
      this.replaceTyped = true;
      this.feedback = { kind: "bad", text: missText(this.chain, word, check.reason) };
      this.events.onMessage?.(this.feedback);
      return "invalid";
    }
    this.chain.push(word);
    this.score += word.length * 10;
    this.typed = "";
    this.replaceTyped = false;
    this.feedback = { kind: "good", text: `Played ${word} (+${word.length * 10}).` };
    this.afterMove();
    return "played";
  }

  /* -------------------------------- skips ------------------------------- */

  skip(): boolean {
    if (this.phase !== "play" || this.skips <= 0) return false;
    const options = candidates(this.chain);
    if (options.length === 0) {
      this.feedback = { kind: "bad", text: "No link available to skip to." };
      return false;
    }
    const shuffled = shuffleSeeded(options, this.levelIndex * 1009 + this.chain.length * 131 + this.round);
    const pick =
      shuffled.find((word) => canFinish([...this.chain, word], this.level.chainTarget)) ??
      shuffled[0];
    if (!pick) return false;
    this.skips -= 1;
    this.chain.push(pick);
    this.score += 5;
    this.misses = 0;
    this.typed = "";
    this.replaceTyped = false;
    this.feedback = { kind: "good", text: `Skipped to ${pick} (+5).` };
    this.afterMove();
    return true;
  }

  /* -------------------------------- hints ------------------------------- */

  hintText(): string {
    if (this.phase !== "play") return "";
    const reveal = this.reveal;
    if (reveal && reveal.round === this.round && reveal.length === this.chain.length) {
      const shown = reveal.word.slice(0, Math.max(1, Math.min(reveal.prefix, reveal.word.length)));
      const masked = shown + "\u2022".repeat(Math.max(0, reveal.word.length - shown.length));
      return `${reveal.source === "cheat" ? "Cheat word" : "Hint"}: ${masked}  (${reveal.word.length} letters)`;
    }
    if (this.misses >= 2) return hintFor(this.chain, this.misses, this.level.chainTarget);
    return "";
  }

  /* -------------------------------- cheats ------------------------------ */

  cheat(kind: CheatKind): boolean {
    if (this.phase !== "play") return false;
    this.cheated = true;

    if (kind === "reveal" || kind === "hint") {
      const word = bestNext(this.chain, this.level.chainTarget);
      if (!word) {
        this.feedback = { kind: "bad", text: "No valid word to reveal." };
        return false;
      }
      this.reveal = {
        round: this.round,
        length: this.chain.length,
        word,
        prefix: kind === "hint" ? 1 : word.length,
        source: kind === "hint" ? "hint" : "cheat",
      };
      this.feedback = {
        kind: "cheat",
        text: kind === "hint" ? "Cheat used: a hint was shown." : "Cheat used: a word was revealed.",
      };
      return true;
    }

    if (kind === "autoplay") {
      const word = bestNext(this.chain, this.level.chainTarget);
      if (!word) {
        this.feedback = { kind: "bad", text: "No valid word to auto-play." };
        return false;
      }
      this.chain.push(word);
      this.feedback = { kind: "cheat", text: `Cheat used: auto-played ${word} (+0).` };
      this.afterMove();
      return true;
    }

    if (kind === "time") {
      this.remainingMs += 15000;
      this.lastSecond = -1;
      this.feedback = { kind: "cheat", text: "Cheat used: +15 seconds." };
      return true;
    }

    if (kind === "freeze") {
      this.frozen = !this.frozen;
      this.feedback = {
        kind: "cheat",
        text: this.frozen ? "Cheat used: timer frozen." : "Cheat used: timer resumed.",
      };
      return true;
    }

    this.skips += 2;
    this.feedback = { kind: "cheat", text: "Cheat used: +2 skips." };
    return true;
  }

  /* ------------------------------- helpers ------------------------------ */

  private afterMove(): void {
    if (this.chain.length >= this.level.chainTarget) {
      this.finish("complete");
      return;
    }
    this.misses = 0;
    this.remainingMs = this.level.turnMs;
    this.lastSecond = -1;
    if (candidates(this.chain).length === 0) this.finish("stuck");
  }

  private finish(reason: EndReason): void {
    this.phase = "over";
    this.endReason = reason;
    this.frozen = false;
    this.won = reason === "complete";
    const level = this.levelIndex;

    if (reason === "complete") {
      if (!this.cheated) {
        this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
        this.progress.bestLevel = Math.max(this.progress.bestLevel, level);
        this.progress.unlocked = Math.max(this.progress.unlocked, clampLevel(level + 1));
        saveProgress(this.progress);
      }
      const suffix =
        level + 1 <= CAMPAIGN_LEVELS
          ? ` Level ${level + 1} unlocked.`
          : ` Endless level ${level + 1} is ready.`;
      this.feedback = {
        kind: "good",
        text: `Level ${level} complete! You scored ${this.score} points.${suffix}`,
      };
      this.events.onWin?.({
        level,
        score: this.score,
        best: this.progress.bestScore,
        unlocked: this.progress.unlocked,
        cheated: this.cheated,
      });
      return;
    }

    this.feedback = {
      kind: "bad",
      text:
        reason === "timeout"
          ? `Time's up on level ${level} - the round ended at ${this.score} points.`
          : `No valid link left on level ${level} - the round ended at ${this.score} points.`,
    };
    this.events.onLose?.({ level, reason, score: this.score });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (raw && raw.schema === SCHEMA) {
      return {
        schema: SCHEMA,
        unlocked: clampLevel(Number(raw.unlocked) || 1),
        bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
        bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      };
    }
  } catch {
    /* storage blocked or malformed: start fresh */
  }
  return freshProgress();
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
