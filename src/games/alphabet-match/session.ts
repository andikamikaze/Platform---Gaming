/*
 * Alphabet Match campaign state: current level, selection, run score and
 * saved progress. Rules live in logic.ts; this file is the play session
 * around them (no Phaser, no DOM).
 */
import {
  CAMPAIGN_LEVELS,
  type AlphabetMatchLevel,
  type Letter,
  MAX_LEVEL,
  letterForWord,
  levelLetters,
  pictureOrder,
  wordFor,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.alphabet-match";
const SCHEMA = 1;

export type PickOutcome =
  | { kind: "ignored" }
  | { kind: "selected"; letter: Letter }
  | { kind: "deselected" }
  | { kind: "match"; letter: Letter; word: string }
  | { kind: "miss"; letter: Letter; word: string }
  | { kind: "advanced"; cleared: number };

interface AlphabetMatchProgress {
  schema: number;
  /** Next level to play; also the highest level reached. */
  bestLevel: number;
  /** Highest run score reached. */
  bestScore: number;
  /** The intro help is shown once. */
  seenHelp: boolean;
}

/** Campaign state around one Alphabet Match run. */
export class AlphabetMatchSession {
  levelIndex: number;
  level: AlphabetMatchLevel;
  /** Picture words in display order; only the picture column is shuffled. */
  order: string[];
  matched: string[] = [];
  selected: Letter | null = null;
  score = 0;
  misses = 0;
  reveal = false;

  private progress: AlphabetMatchProgress;
  /** True after a cheat jump; such runs never save progress or best score. */
  private practice = false;

  constructor() {
    this.progress = loadProgress();
    this.levelIndex = this.progress.bestLevel;
    this.level = levelConfig(this.levelIndex);
    this.order = pictureOrder(this.level, this.levelIndex);
  }

  get letters(): Letter[] {
    return levelLetters(this.level);
  }

  get totalPairs(): number {
    return this.letters.length;
  }

  get matchedCount(): number {
    return this.matched.length;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return Math.max(this.progress.bestScore, this.score);
  }

  get levelLabel(): string {
    return this.levelIndex <= CAMPAIGN_LEVELS ? `${this.levelIndex}/${CAMPAIGN_LEVELS}` : `E${this.levelIndex}`;
  }

  isMatched(word: string): boolean {
    return this.matched.includes(word);
  }

  /** Loads a level and resets its board. Score and misses stay in the run. */
  start(index: number): void {
    const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number.isFinite(index) ? index : 1)));
    this.levelIndex = clamped;
    this.level = levelConfig(clamped);
    this.order = pictureOrder(this.level, clamped);
    this.matched = [];
    this.selected = null;
    this.practice = false;
  }

  /** Loads any level for practice; the run never saves progress or best score. */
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
    this.score = 0;
    this.misses = 0;
    this.start(1);
  }

  pickLetter(letter: Letter): PickOutcome {
    if (!this.letters.includes(letter) || this.isMatched(wordFor(letter))) {
      return { kind: "ignored" };
    }
    if (this.selected === letter) {
      this.selected = null;
      return { kind: "deselected" };
    }
    this.selected = letter;
    return { kind: "selected", letter };
  }

  pickPicture(word: string): PickOutcome {
    const selected = this.selected;
    if (!selected || !this.order.includes(word) || this.isMatched(word)) {
      return { kind: "ignored" };
    }
    if (letterForWord(word) === selected) {
      this.matched.push(word);
      this.score += 1;
      this.selected = null;
      const advanced = this.advanceIfComplete();
      if (advanced) return advanced;
      this.recordScore();
      return { kind: "match", letter: selected, word };
    }
    this.misses += 1;
    this.selected = null;
    return { kind: "miss", letter: selected, word };
  }

  clearSelection(): boolean {
    if (this.selected === null) return false;
    this.selected = null;
    return true;
  }

  /** Cheat: match one remaining pair and score it. */
  cheatPair(): PickOutcome {
    const letter = this.letters.find((entry) => !this.isMatched(wordFor(entry)));
    if (!letter) return { kind: "ignored" };
    const word = wordFor(letter);
    this.matched.push(word);
    this.score += 1;
    this.selected = null;
    const advanced = this.advanceIfComplete();
    if (advanced) return advanced;
    this.recordScore();
    return { kind: "match", letter, word };
  }

  /** Cheat: match every remaining pair and score each one. */
  cheatClear(): PickOutcome {
    const remaining = this.letters.filter((entry) => !this.isMatched(wordFor(entry)));
    const last = remaining[remaining.length - 1];
    if (!last) return { kind: "ignored" };
    for (const letter of remaining) this.matched.push(wordFor(letter));
    this.score += remaining.length;
    this.selected = null;
    const advanced = this.advanceIfComplete();
    if (advanced) return advanced;
    this.recordScore();
    return { kind: "match", letter: last, word: wordFor(last) };
  }

  toggleReveal(): boolean {
    this.reveal = !this.reveal;
    return this.reveal;
  }

  /** First pair a hint should point at: the selected letter, else the first open pair. */
  hintTarget(): { letter: Letter; word: string } | null {
    const selected = this.selected;
    if (selected && !this.isMatched(wordFor(selected))) {
      return { letter: selected, word: wordFor(selected) };
    }
    const letter = this.letters.find((entry) => !this.isMatched(wordFor(entry)));
    return letter ? { letter, word: wordFor(letter) } : null;
  }

  /** True once, on the first visit: the legacy game opens its guide on entry. */
  consumeHelpPrompt(): boolean {
    if (this.progress.seenHelp) return false;
    this.progress.seenHelp = true;
    saveProgress(this.progress);
    return true;
  }

  private advanceIfComplete(): PickOutcome | null {
    if (this.matched.length < this.totalPairs) return null;
    const cleared = this.levelIndex;
    const practice = this.practice;
    if (!practice) {
      this.progress.bestLevel = Math.max(this.progress.bestLevel, Math.min(MAX_LEVEL, cleared + 1));
      this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
      saveProgress(this.progress);
    }
    this.start(cleared + 1);
    this.practice = practice;
    return { kind: "advanced", cleared };
  }

  private recordScore(): void {
    if (this.practice || this.score <= this.progress.bestScore) return;
    this.progress.bestScore = this.score;
    saveProgress(this.progress);
  }
}

function freshProgress(): AlphabetMatchProgress {
  return { schema: SCHEMA, bestLevel: 1, bestScore: 0, seenHelp: false };
}

function loadProgress(): AlphabetMatchProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<AlphabetMatchProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      bestLevel: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 1))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      seenHelp: raw.seenHelp === true,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: AlphabetMatchProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
