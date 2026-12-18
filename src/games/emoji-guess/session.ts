/*
 * Campaign session for emoji-guess: card state, tries, hints, cheats and the
 * saved progress. Ported from the singleplayer reducer in Gaming/emoji-guess.js.
 * No Phaser, no DOM.
 */
import {
  HINTS,
  MAX_TYPED,
  TRIES,
  normalizeGuess,
  revealLetter,
  uniqueLetters,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, levelLabel, type EmojiGuessLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.emoji-guess";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

interface Progress {
  schema: number;
  highestCleared: number;
  endlessBest: number;
}

export type FeedbackTone = "info" | "good" | "bad";

export interface Feedback {
  tone: FeedbackTone;
  text: string;
}

export type GuessEvent = "ignored" | "wrong" | "correct" | "failed";
export type CheatAction = "reveal" | "solve" | "hint" | "tries";

export interface WinResult {
  level: number;
  cleared: number;
  cheated: boolean;
}

export interface LoseResult {
  level: number;
  answer: string;
}

export interface EmojiGuessEvents {
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
  onHud?: () => void;
}

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value)));
}

/** Resume where the legacy campaign loader resumed: next uncleared level. */
function resumeIndex(progress: Progress): number {
  if (progress.highestCleared >= CAMPAIGN_LEVELS) {
    return clampLevel(Math.max(CAMPAIGN_LEVELS + 1, progress.endlessBest));
  }
  return clampLevel(progress.highestCleared + 1);
}

export class EmojiGuessSession {
  levelIndex: number;
  level: EmojiGuessLevel;
  tries = TRIES;
  hints = HINTS;
  revealed: string[] = [];
  typed = "";
  feedback: Feedback | null = null;
  phase: "play" | "over" = "play";
  overKind: "cleared" | "failed" | null = null;
  cleared = 0;
  cheated = false;

  private progress: Progress;
  private hintSeed = 0;
  private readonly events: EmojiGuessEvents;

  constructor(events: EmojiGuessEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.cleared = this.progress.highestCleared;
    this.levelIndex = resumeIndex(this.progress);
    this.level = levelConfig(this.levelIndex);
    this.feedback = { tone: "info", text: "Guess the word from the two pictograms" };
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get label(): string {
    return levelLabel(this.levelIndex);
  }

  /** Legacy best label: cleared campaign count, then endless progress. */
  get bestLabel(): string {
    const campaign = Math.max(0, Math.min(CAMPAIGN_LEVELS, this.progress.highestCleared));
    if (campaign >= CAMPAIGN_LEVELS) {
      return `100+${Math.max(0, this.progress.endlessBest - CAMPAIGN_LEVELS)}`;
    }
    return String(campaign);
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.tries = TRIES;
    this.hints = HINTS;
    this.revealed = [];
    this.typed = "";
    this.phase = "play";
    this.overKind = null;
    this.cheated = false;
    this.hintSeed = 0;
    this.feedback = {
      tone: "info",
      text:
        this.levelIndex === 1
          ? "Guess the word from the two pictograms"
          : `Level ${this.label} - guess the word`,
    };
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.cleared = 0;
    this.start(1);
  }

  retry(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; clears never save progress. */
  cheatGoTo(index: number): void {
    this.start(index);
    this.cheated = true;
  }

  typeChar(value: string): boolean {
    if (this.phase !== "play") return false;
    const clean = value.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!clean || this.typed.length >= MAX_TYPED) return false;
    this.typed = (this.typed + clean).slice(0, MAX_TYPED);
    return true;
  }

  backspace(): boolean {
    if (this.phase !== "play" || this.typed.length === 0) return false;
    this.typed = this.typed.slice(0, -1);
    return true;
  }

  guess(): GuessEvent {
    if (this.phase !== "play") return "ignored";
    const value = normalizeGuess(this.typed);
    if (!value) return "ignored";

    if (value === normalizeGuess(this.level.word)) {
      this.revealed = uniqueLetters(this.level.word);
      this.phase = "over";
      this.overKind = "cleared";
      this.feedback = { tone: "good", text: `Correct - "${this.level.word}"` };
      if (!this.cheated) this.cleared += 1;
      this.recordClear();
      this.events.onHud?.();
      this.events.onWin?.({ level: this.levelIndex, cleared: this.cleared, cheated: this.cheated });
      return "correct";
    }

    this.tries = Math.max(0, this.tries - 1);
    if (this.tries === 0) {
      this.revealed = uniqueLetters(this.level.word);
      this.phase = "over";
      this.overKind = "failed";
      this.feedback = { tone: "bad", text: `Missed - it was "${this.level.word}"` };
      this.events.onHud?.();
      this.events.onLose?.({ level: this.levelIndex, answer: this.level.word });
      return "failed";
    }

    this.feedback = { tone: "bad", text: `Not it - ${this.tries} tries left` };
    this.events.onHud?.();
    return "wrong";
  }

  hint(): boolean {
    if (this.phase !== "play" || this.hints <= 0) return false;
    const letter = this.nextLetter();
    if (!letter) return false;
    this.revealed = [...this.revealed, letter];
    this.hints -= 1;
    this.feedback = { tone: "info", text: "Revealed a letter" };
    this.events.onHud?.();
    return true;
  }

  cheat(action: CheatAction): boolean {
    if (this.phase !== "play") return false;
    if (action === "solve") {
      this.revealed = uniqueLetters(this.level.word);
      this.cheated = true;
      this.phase = "over";
      this.overKind = "cleared";
      this.feedback = { tone: "good", text: `Solved "${this.level.word}" (cheat)` };
      this.events.onHud?.();
      this.events.onWin?.({ level: this.levelIndex, cleared: this.cleared, cheated: true });
      return true;
    }

    if (action === "reveal") {
      this.revealed = uniqueLetters(this.level.word);
      this.feedback = { tone: "info", text: "Cheat: answer revealed" };
    } else if (action === "hint") {
      const letter = this.nextLetter();
      if (!letter) return false;
      this.revealed = [...this.revealed, letter];
      this.feedback = { tone: "info", text: "Cheat: free letter" };
    } else {
      this.tries = TRIES;
      this.feedback = { tone: "info", text: "Cheat: tries refilled" };
    }
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  private nextLetter(): string | null {
    this.hintSeed += 1;
    return revealLetter(this.level.word, this.revealed, this.levelIndex * 97 + this.hintSeed);
  }

  private recordClear(): void {
    if (this.cheated) return;
    if (this.levelIndex <= CAMPAIGN_LEVELS) {
      this.progress.highestCleared = Math.max(this.progress.highestCleared, this.levelIndex);
    } else {
      this.progress.highestCleared = Math.max(this.progress.highestCleared, CAMPAIGN_LEVELS);
      this.progress.endlessBest = Math.max(this.progress.endlessBest, this.levelIndex);
    }
    saveProgress(this.progress);
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, highestCleared: 0, endlessBest: CAMPAIGN_LEVELS };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (raw && raw.schema === SCHEMA) {
      return {
        schema: SCHEMA,
        highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, Math.floor(Number(raw.highestCleared) || 0))),
        endlessBest: Math.max(CAMPAIGN_LEVELS, Math.floor(Number(raw.endlessBest) || CAMPAIGN_LEVELS)),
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
        highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, progress.highestCleared | 0)),
        endlessBest: Math.max(CAMPAIGN_LEVELS, progress.endlessBest | 0),
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
