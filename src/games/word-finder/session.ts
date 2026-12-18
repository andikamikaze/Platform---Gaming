/*
 * Word Finder session: wheel selection, word submissions, coins, hints,
 * campaign progress and settings. Pure TypeScript (no Phaser), persisted
 * after every accepted word under gamespace.v2.word-finder.
 */
import { isDictionaryWord } from "./words";
import {
  CAMPAIGN_LEVELS,
  MIN_WORD_LENGTH,
  type WordFinderLevelData,
  bonusWords,
  canBuildWord,
  createSeededRandom,
  shuffleWith,
  targetSet,
  wheelCounts,
  wordCells,
} from "./logic";
import { levelConfig } from "./levels";

export const STORAGE_KEY = "gamespace.v2.word-finder";
export const HINT_LETTER_COST = 15;
export const HINT_WORD_COST = 40;
export const REWARD_LEVEL = 10;
export const REWARD_BONUS = 2;
export const REWARD_NO_HINT = 5;
export const REWARD_ALL_BONUS = 10;
const SCHEMA = 2;

export interface WordFinderSettings {
  sound: boolean;
  vibration: boolean;
  reducedMotion: boolean;
}

export type SubmitKind = "short" | "invalid" | "target" | "bonus" | "repeat";

export interface SubmitResult {
  kind: SubmitKind;
  word: string;
  /** Coins gained by this submission. */
  coins: number;
  /** True when this submission completed the grid. */
  completed: boolean;
}

export interface WinResult {
  level: number;
  coins: number;
  bonus: number;
  hints: number;
  noHint: boolean;
  allBonus: boolean;
  firstClear: boolean;
  campaignComplete: boolean;
}

export interface HintResult {
  kind: "letter" | "word" | "none";
  word?: string;
  cell?: number;
  cost: number;
  reason?: "complete" | "unaffordable";
}

export interface WordFinderEvents {
  onHud?: () => void;
  onWin?: (result: WinResult) => void;
}

export interface LevelRecord {
  /** Target words found in the current attempt. */
  found: string[];
  /** Bonus words found in the current attempt. */
  bonus: string[];
  /** Hints used in the current attempt (0 keeps the no-hint bonus alive). */
  hints: number;
  /** Grid cells revealed by letter hints in this attempt. */
  revealedCells: number[];
  completed: boolean;
  rewarded: boolean;
  noHintPaid: boolean;
  allBonusPaid: boolean;
  /** Bonus words that already paid coins, ever. */
  bonusPaid: string[];
}

interface Progress {
  schema: number;
  unlocked: number;
  coins: number;
  levels: Record<string, LevelRecord>;
  settings: WordFinderSettings;
}

function freshSettings(): WordFinderSettings {
  return { sound: true, vibration: true, reducedMotion: false };
}

function freshRecord(): LevelRecord {
  return {
    found: [],
    bonus: [],
    hints: 0,
    revealedCells: [],
    completed: false,
    rewarded: false,
    noHintPaid: false,
    allBonusPaid: false,
    bonusPaid: [],
  };
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, coins: 0, levels: {}, settings: freshSettings() };
}

function clampIndex(value: number): number {
  return Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(value) || 1));
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function sanitizeRecord(value: unknown): LevelRecord {
  const record = (value ?? {}) as Partial<LevelRecord>;
  return {
    found: strings(record.found),
    bonus: strings(record.bonus),
    hints: Math.max(0, Math.floor(Number(record.hints) || 0)),
    revealedCells: Array.isArray(record.revealedCells)
      ? record.revealedCells.filter((cell): cell is number => Number.isInteger(cell) && cell >= 0)
      : [],
    completed: Boolean(record.completed),
    rewarded: Boolean(record.rewarded),
    noHintPaid: Boolean(record.noHintPaid),
    allBonusPaid: Boolean(record.allBonusPaid),
    bonusPaid: strings(record.bonusPaid),
  };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const levels: Record<string, LevelRecord> = {};
    for (const [key, value] of Object.entries(raw.levels ?? {})) {
      if (!/^\d+$/.test(key)) continue;
      levels[key] = sanitizeRecord(value);
    }
    const settings = (raw.settings ?? {}) as Partial<WordFinderSettings>;
    return {
      schema: SCHEMA,
      unlocked: clampIndex(Number(raw.unlocked) || 1),
      coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
      levels,
      settings: {
        sound: settings.sound !== false,
        vibration: settings.vibration !== false,
        reducedMotion: settings.reducedMotion === true,
      },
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

/** Rules, rewards, hints and campaign progress for one Word Finder run. */
export class WordFinderSession {
  levelIndex = 1;
  level: WordFinderLevelData;
  /** Wheel letters in display order. */
  wheel: string[] = [];
  /** Selected wheel positions, in the order they were swiped. */
  selection: number[] = [];
  found = new Set<string>();
  bonusFound = new Set<string>();
  bonusPool: string[] = [];
  coins = 0;
  hints = 0;
  over = false;

  private targets = new Set<string>();
  private cellsByWord = new Map<string, number[]>();
  private revealedCells = new Set<number>();
  private shuffleCount = 1;
  private practice = false;
  private progress: Progress;
  private readonly events: WordFinderEvents;

  constructor(events: WordFinderEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.coins = this.progress.coins;
    this.level = levelConfig(1);
    this.start(this.progress.unlocked);
  }

  /* ------------------------------- getters ------------------------------- */

  get settings(): WordFinderSettings {
    return this.progress.settings;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get levelLabel(): string {
    return this.levelIndex <= CAMPAIGN_LEVELS ? `${this.levelIndex}/${CAMPAIGN_LEVELS}` : `${this.levelIndex}+`;
  }

  get targetCount(): number {
    return this.targets.size;
  }

  get foundCount(): number {
    return this.found.size;
  }

  get bonusTotal(): number {
    return this.bonusPool.length;
  }

  isTarget(word: string): boolean {
    return this.targets.has(word.toUpperCase());
  }

  isCompleted(index: number): boolean {
    return this.progress.levels[String(index)]?.completed ?? false;
  }

  isUnlocked(index: number): boolean {
    return index >= 1 && index <= this.progress.unlocked;
  }

  cellsFor(word: string): number[] {
    return this.cellsByWord.get(word.toUpperCase()) ?? [];
  }

  /** Flat cell index -> letter currently shown in the grid. */
  filledCells(): Map<number, string> {
    const filled = new Map<number, string>();
    const width = this.level.grid[0]?.length ?? 0;
    for (const cell of this.revealedCells) {
      const row = Math.floor(cell / width);
      const col = cell % width;
      filled.set(cell, this.level.grid[row]?.[col] ?? "");
    }
    for (const word of this.found) {
      for (const cell of this.cellsFor(word)) {
        const row = Math.floor(cell / width);
        const col = cell % width;
        filled.set(cell, this.level.grid[row]?.[col] ?? "");
      }
    }
    return filled;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  start(index: number): void {
    const next = clampIndex(index);
    this.levelIndex = next;
    this.level = levelConfig(next);
    this.wheel = [...this.level.letters];
    this.selection = [];
    this.targets = targetSet(this.level);
    this.cellsByWord = wordCells(this.level);
    this.bonusPool = bonusWords(this.level).sort();
    this.revealedCells = new Set();

    const record = this.record();
    this.found = new Set(record.found.filter((word) => this.targets.has(word)));
    this.bonusFound = new Set(record.bonus);
    this.hints = record.hints;
    this.revealedCells = new Set(record.revealedCells);
    this.over = this.found.size === this.targets.size;
    this.practice = false;
  }

  /** Loads any level for practice; the run never saves progress, coins or unlocks. */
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
    this.coins = 0;
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Clears the attempt (not the paid rewards) so a finished level can be replayed. */
  replay(): void {
    const record = this.record();
    record.found = [];
    record.bonus = [];
    record.hints = 0;
    record.revealedCells = [];
    this.save();
    this.start(this.levelIndex);
  }

  pause(paused: boolean): void {
    if (paused) this.clearSelection();
  }

  /* ------------------------------ selection ------------------------------ */

  selectionWord(): string {
    return this.selection.map((index) => this.wheel[index] ?? "").join("").toUpperCase();
  }

  /** Count of each wheel letter already used by the selection. */
  private usedCounts(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const index of this.selection) {
      const ch = this.wheel[index] ?? "";
      counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    return counts;
  }

  /** Appends a wheel letter when the wheel still has an unused copy. */
  appendWheel(index: number): boolean {
    if (this.over) return false;
    const ch = this.wheel[index];
    if (ch === undefined) return false;
    const available = wheelCounts(this.level.letters).get(ch) ?? 0;
    const used = this.usedCounts().get(ch) ?? 0;
    if (used >= available) return false;
    this.selection.push(index);
    this.events.onHud?.();
    return true;
  }

  removeLast(): boolean {
    if (!this.selection.length) return false;
    this.selection.pop();
    this.events.onHud?.();
    return true;
  }

  clearSelection(): void {
    if (!this.selection.length) return;
    this.selection = [];
    this.events.onHud?.();
  }

  /**
   * Drag backtracking: re-entering a letter already in the path keeps it and
   * drops everything after it.
   */
  trimTo(index: number): boolean {
    const position = this.selection.indexOf(index);
    if (position < 0 || position >= this.selection.length - 1) return false;
    this.selection = this.selection.slice(0, position + 1);
    this.events.onHud?.();
    return true;
  }

  toggleWheel(index: number): boolean {
    const position = this.selection.indexOf(index);
    if (position >= 0 && position === this.selection.length - 1) {
      this.removeLast();
      return true;
    }
    return this.appendWheel(index);
  }

  shuffle(): void {
    if (this.wheel.length < 2) return;
    const previous = this.wheel.join("");
    const seed = (Math.imul(this.levelIndex + 1, 0x85ebca6b) ^ this.shuffleCount++) >>> 0;
    let next = shuffleWith(this.wheel, createSeededRandom(seed));
    if (next.join("") === previous) next = [...next.slice(1), ...next.slice(0, 1)];
    this.wheel = next;
    this.selection = [];
    this.events.onHud?.();
  }

  /* ------------------------------- submit -------------------------------- */

  submit(): SubmitResult {
    const word = this.selectionWord();
    this.selection = [];
    if (this.over) return { kind: "repeat", word, coins: 0, completed: false };
    if (word.length < MIN_WORD_LENGTH) {
      this.events.onHud?.();
      return { kind: "short", word, coins: 0, completed: false };
    }
    if (!canBuildWord(word, this.level.letters) || !isDictionaryWord(word)) {
      this.events.onHud?.();
      return { kind: "invalid", word, coins: 0, completed: false };
    }

    const record = this.record();
    if (this.targets.has(word)) {
      if (this.found.has(word)) {
        this.events.onHud?.();
        return { kind: "repeat", word, coins: 0, completed: false };
      }
      this.found.add(word);
      for (const cell of this.cellsFor(word)) this.revealedCells.delete(cell);
      record.found = [...this.found];
      record.revealedCells = [...this.revealedCells];
      this.save();
      const completed = this.finishIfComplete();
      this.events.onHud?.();
      return { kind: "target", word, coins: 0, completed };
    }

    const bonus = word.toLowerCase();
    if (this.bonusFound.has(bonus)) {
      this.events.onHud?.();
      return { kind: "repeat", word, coins: 0, completed: false };
    }
    this.bonusFound.add(bonus);
    record.bonus = [...this.bonusFound];
    let coins = 0;
    if (!record.bonusPaid.includes(bonus)) {
      record.bonusPaid.push(bonus);
      coins = REWARD_BONUS;
      this.coins += coins;
      this.progress.coins = this.coins;
    }
    this.save();
    this.events.onHud?.();
    return { kind: "bonus", word, coins, completed: false };
  }

  private finishIfComplete(): boolean {
    if (this.found.size < this.targets.size || this.over) return false;
    this.over = true;
    if (this.practice) {
      this.events.onHud?.();
      this.events.onWin?.({
        level: this.levelIndex,
        coins: 0,
        bonus: this.bonusFound.size,
        hints: this.hints,
        noHint: false,
        allBonus: false,
        firstClear: false,
        campaignComplete: false,
      });
      return true;
    }
    const record = this.record();
    const firstClear = !record.rewarded;
    const noHint = this.hints === 0;
    const allBonus = this.bonusPool.length > 0 && this.bonusFound.size >= this.bonusPool.length;
    let coins = 0;
    /* Completion bonuses are first-clear only: replays never pay extra coins. */
    if (firstClear) {
      record.rewarded = true;
      coins += REWARD_LEVEL;
      if (noHint && !record.noHintPaid) {
        record.noHintPaid = true;
        coins += REWARD_NO_HINT;
      }
      if (allBonus && !record.allBonusPaid) {
        record.allBonusPaid = true;
        coins += REWARD_ALL_BONUS;
      }
    }
    record.completed = true;
    this.coins += coins;
    this.progress.coins = this.coins;
    this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
    this.save();
    this.events.onWin?.({
      level: this.levelIndex,
      coins,
      bonus: this.bonusFound.size,
      hints: this.hints,
      noHint,
      allBonus,
      firstClear,
      campaignComplete: this.levelIndex === CAMPAIGN_LEVELS,
    });
    return true;
  }

  /* -------------------------------- hints -------------------------------- */

  hintLetter(): HintResult {
    if (this.over) return { kind: "none", cost: 0, reason: "complete" };
    if (this.coins < HINT_LETTER_COST) return { kind: "none", cost: HINT_LETTER_COST, reason: "unaffordable" };
    const filled = this.filledCells();
    let target: string | undefined;
    let cell: number | undefined;
    for (const word of this.level.words) {
      if (this.found.has(word)) continue;
      const open = this.cellsFor(word).filter((index) => !filled.has(index));
      if (open.length) {
        target = word;
        cell = open[0];
        break;
      }
    }
    if (target === undefined || cell === undefined) return { kind: "none", cost: 0, reason: "complete" };
    this.revealedCells.add(cell);
    this.record().revealedCells = [...this.revealedCells];
    this.spend(HINT_LETTER_COST);
    return { kind: "letter", word: target, cell, cost: HINT_LETTER_COST };
  }

  hintWord(): HintResult {
    if (this.over) return { kind: "none", cost: 0, reason: "complete" };
    if (this.coins < HINT_WORD_COST) return { kind: "none", cost: HINT_WORD_COST, reason: "unaffordable" };
    const word = this.level.words.find((target) => !this.found.has(target));
    if (!word) return { kind: "none", cost: 0, reason: "complete" };
    this.found.add(word);
    for (const cell of this.cellsFor(word)) this.revealedCells.delete(cell);
    this.record().found = [...this.found];
    this.record().revealedCells = [...this.revealedCells];
    this.spend(HINT_WORD_COST);
    this.finishIfComplete();
    this.events.onHud?.();
    return { kind: "word", word, cost: HINT_WORD_COST };
  }

  private spend(cost: number): void {
    this.coins = Math.max(0, this.coins - cost);
    this.progress.coins = this.coins;
    this.hints += 1;
    this.record().hints = this.hints;
    this.save();
    this.events.onHud?.();
  }

  /* -------------------------------- cheats ------------------------------- */

  /** Fills the grid without rewards or unlocking (cheat menu). */
  solveCheat(): void {
    for (const word of this.level.words) this.found.add(word);
    this.selection = [];
    this.over = true;
    const record = this.record();
    record.completed = true;
    record.found = [...this.found];
    this.save();
    this.events.onHud?.();
  }

  grantCoins(amount: number): void {
    const coins = Math.max(0, Math.floor(amount));
    if (!coins) return;
    this.coins += coins;
    this.progress.coins = this.coins;
    this.save();
    this.events.onHud?.();
  }

  unlockNext(): void {
    this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
    this.save();
    this.events.onHud?.();
  }

  /* ------------------------------- rewards ------------------------------ */

  private record(): LevelRecord {
    const key = String(this.levelIndex);
    const existing = this.progress.levels[key];
    if (existing) return existing;
    const record = freshRecord();
    this.progress.levels[key] = record;
    return record;
  }

  private save(): void {
    this.progress.coins = this.coins;
    this.progress.unlocked = Math.max(1, this.progress.unlocked);
    saveProgress(this.progress);
  }

  /* ------------------------------- settings ----------------------------- */

  setSound(value: boolean): void {
    this.setSettings({ ...this.settings, sound: value });
  }

  setVibration(value: boolean): void {
    this.setSettings({ ...this.settings, vibration: value });
  }

  setReducedMotion(value: boolean): void {
    this.setSettings({ ...this.settings, reducedMotion: value });
  }

  private setSettings(settings: WordFinderSettings): void {
    this.progress.settings = settings;
    saveProgress(this.progress);
  }
}
