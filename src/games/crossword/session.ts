/*
 * Campaign state for crossword: selection, letters, score, misses,
 * peeks, cheats and saved progress. Pure TypeScript (no Phaser), testable.
 */
import {
  CELL_COUNT,
  GRID_SIZE,
  type CrosswordPuzzle,
  type CrosswordSlot,
  type Direction,
  type SlotMaps,
  emptyCells,
  isSolved,
  puzzleFromSolution,
  slotMaps,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type CrosswordMiniLevel } from "./levels";

export const STORAGE_KEY = "gamespace.v2.crossword";
export const PEEK_MS = 2000;
const SCHEMA = 1;

export interface CrosswordBest {
  score: number;
  misses: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  completed: number;
  best: Record<string, CrosswordBest>;
}

export interface WinResult {
  level: number;
  score: number;
  misses: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface PlaceResult {
  kind: "correct" | "wrong" | "ignored";
  /** Cell the letter was tried on. */
  index: number;
}

export interface CrosswordEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
}

export class CrosswordMiniSession {
  levelIndex = 1;
  level: CrosswordMiniLevel = levelConfig(1);
  puzzle: CrosswordPuzzle = puzzleFromSolution(this.level.sol);
  maps: SlotMaps = slotMaps(this.puzzle);
  filled: string[] = new Array<string>(CELL_COUNT).fill("");
  score = 0;
  misses = 0;
  over = false;
  cheated = false;
  sel = 0;
  dir: Direction = "across";
  peekUntil = 0;
  lastWrong: number | null = null;

  private progress: Progress;
  private pauseOffset = 0;
  private pausedAt: number | null = null;
  private practice = false;
  private readonly events: CrosswordEvents;
  private readonly now: () => number;

  constructor(events: CrosswordEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.start(this.progress.unlocked);
  }

  /* ------------------------------- getters ------------------------------- */

  get best(): CrosswordBest | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  get bestLabel(): string {
    const best = this.best;
    return best ? String(best.score) : "—";
  }

  get levelLabel(): string {
    return this.levelIndex > CAMPAIGN_LEVELS ? `ENDLESS ${this.levelIndex}` : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  get statusLabel(): string {
    return this.over ? "Complete" : "Solving";
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get completed(): number {
    return this.progress.completed;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  start(index: number): void {
    this.levelIndex = clampIndex(index);
    this.level = levelConfig(this.levelIndex);
    this.puzzle = puzzleFromSolution(this.level.sol);
    this.maps = slotMaps(this.puzzle);
    this.filled = new Array<string>(CELL_COUNT).fill("");
    this.score = 0;
    this.misses = 0;
    this.over = false;
    this.cheated = false;
    this.practice = false;
    this.peekUntil = 0;
    this.lastWrong = null;
    this.dir = "across";
    const first = this.puzzle.solution.findIndex((cell) => cell !== null);
    this.sel = first >= 0 ? first : 0;
    this.selectCell(this.sel);
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; progress and bests are never saved. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  /* ------------------------------- clock -------------------------------- */

  /** Pause-aware clock so a peek does not expire while paused. */
  private clockNow(): number {
    return (this.pausedAt ?? this.now()) - this.pauseOffset;
  }

  pause(paused: boolean): void {
    if (paused) {
      if (this.pausedAt === null) this.pausedAt = this.now();
      return;
    }
    if (this.pausedAt === null) return;
    this.pauseOffset += this.now() - this.pausedAt;
    this.pausedAt = null;
  }

  isPeeking(): boolean {
    return this.clockNow() < this.peekUntil;
  }

  peekRemainingMs(): number {
    return Math.max(0, this.peekUntil - this.clockNow());
  }

  /* ----------------------------- selection ------------------------------ */

  currentSlot(): CrosswordSlot | null {
    const slotIndex = this.maps[this.dir][this.sel] ?? -1;
    if (slotIndex < 0) return null;
    return this.puzzle[this.dir][slotIndex] ?? null;
  }

  firstEmptyOf(slot: CrosswordSlot): number {
    for (const cell of slot.cells) if (!this.filled[cell]) return cell;
    return slot.cells[0] ?? 0;
  }

  selectCell(index: number, preferred?: Direction): void {
    if (!Number.isInteger(index) || index < 0 || index >= CELL_COUNT) return;
    this.sel = index;
    if (preferred && (this.maps[preferred][index] ?? -1) >= 0) this.dir = preferred;
    const other: Direction = this.dir === "across" ? "down" : "across";
    if ((this.maps[this.dir][index] ?? -1) < 0 && (this.maps[other][index] ?? -1) >= 0) this.dir = other;
  }

  toggleDir(): void {
    const other: Direction = this.dir === "across" ? "down" : "across";
    if ((this.maps[other][this.sel] ?? -1) >= 0) this.dir = other;
  }

  advance(): void {
    const slot = this.currentSlot();
    if (!slot) return;
    const position = slot.cells.indexOf(this.sel);
    for (let step = 1; step <= slot.cells.length; step += 1) {
      const cell = slot.cells[(position + step) % slot.cells.length];
      if (cell !== undefined && !this.filled[cell]) {
        this.sel = cell;
        return;
      }
    }
  }

  retreat(): void {
    const slot = this.currentSlot();
    if (!slot) return;
    const position = slot.cells.indexOf(this.sel);
    const cell = slot.cells[(position - 1 + slot.cells.length) % slot.cells.length];
    if (cell !== undefined) this.sel = cell;
  }

  moveSelection(rowDelta: number, colDelta: number): void {
    let row = Math.floor(this.sel / GRID_SIZE);
    let col = this.sel % GRID_SIZE;
    for (let step = 0; step < GRID_SIZE; step += 1) {
      row += rowDelta;
      col += colDelta;
      if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return;
      const index = row * GRID_SIZE + col;
      if (this.puzzle.solution[index] !== null) {
        this.selectCell(index, rowDelta !== 0 ? "down" : "across");
        return;
      }
    }
  }

  nextWord(back = false): void {
    const list = this.puzzle[this.dir];
    if (!list.length) return;
    let slotIndex = this.maps[this.dir][this.sel] ?? -1;
    if (slotIndex < 0) slotIndex = 0;
    slotIndex = (slotIndex + (back ? -1 : 1) + list.length) % list.length;
    const slot = list[slotIndex];
    if (slot) this.sel = this.firstEmptyOf(slot);
  }

  /* ------------------------------- letters ------------------------------ */

  emptyCells(): number[] {
    return emptyCells(this.puzzle, this.filled);
  }

  left(): number {
    return this.emptyCells().length;
  }

  place(letter: string): PlaceResult {
    const startIndex = this.sel;
    if (this.over) return { kind: "ignored", index: startIndex };
    const ch = letter.toUpperCase();
    if (!/^[A-Z]$/.test(ch)) return { kind: "ignored", index: startIndex };
    if (this.puzzle.solution[startIndex] === null) return { kind: "ignored", index: startIndex };

    if (this.filled[startIndex]) {
      this.advance();
      if (this.filled[this.sel]) {
        const remaining = this.emptyCells();
        if (!remaining.length) return { kind: "ignored", index: startIndex };
        this.sel = remaining[0] ?? this.sel;
      }
    }

    const index = this.sel;
    if (this.puzzle.solution[index] === ch) {
      this.filled[index] = ch;
      this.score += 1;
      this.advance();
      if (isSolved(this.puzzle, this.filled)) this.finish();
      else this.events.onHud?.();
      return { kind: "correct", index };
    }

    this.misses += 1;
    this.lastWrong = index;
    this.events.onHud?.();
    return { kind: "wrong", index };
  }

  /* -------------------------------- cheats ------------------------------- */

  /** Reveals one missing letter, preferring the selected cell. */
  revealLetter(index = this.sel): number | null {
    if (this.over) return null;
    let target = index;
    if (this.puzzle.solution[target] === null || this.filled[target]) {
      const remaining = this.emptyCells();
      if (!remaining.length) return null;
      target = remaining[0] ?? -1;
    }
    const letter = this.puzzle.solution[target];
    if (target < 0 || !letter) return null;

    this.cheated = true;
    this.filled[target] = letter;
    if (isSolved(this.puzzle, this.filled)) this.finish();
    else this.events.onHud?.();
    return target;
  }

  /** Reveals every missing cell of the selected word. */
  revealWord(dir: Direction = this.dir, index = this.sel): number[] {
    if (this.over) return [];
    const slotIndex = this.maps[dir][index] ?? -1;
    let targets: number[] = [];
    if (slotIndex >= 0) {
      const slot = this.puzzle[dir][slotIndex];
      if (slot) targets = slot.cells.filter((cell) => !this.filled[cell]);
    }
    if (!targets.length) {
      const remaining = this.emptyCells();
      if (remaining.length) targets = [remaining[0] ?? -1];
    }
    targets = targets.filter((cell) => cell >= 0);
    if (!targets.length) return [];

    this.cheated = true;
    for (const cell of targets) this.filled[cell] = this.puzzle.solution[cell] ?? "";
    if (isSolved(this.puzzle, this.filled)) this.finish();
    else this.events.onHud?.();
    return targets;
  }

  /** Shows the solution for two seconds. Returns the peek duration. */
  peek(): number {
    if (this.over) return 0;
    this.cheated = true;
    this.peekUntil = this.clockNow() + PEEK_MS;
    this.events.onHud?.();
    return PEEK_MS;
  }

  solveGrid(): void {
    if (this.over) return;
    this.cheated = true;
    for (let cell = 0; cell < CELL_COUNT; cell += 1) {
      if (this.puzzle.solution[cell] !== null) this.filled[cell] = this.puzzle.solution[cell] ?? "";
    }
    this.finish();
  }

  /* ------------------------------- internals ----------------------------- */

  private finish(): void {
    this.over = true;
    this.peekUntil = 0;
    const score = this.score;
    const previous = this.best;
    const best =
      !this.practice &&
      !this.cheated &&
      (!previous || score > previous.score || (score === previous.score && this.misses < previous.misses));

    if (!this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.completed = Math.max(this.progress.completed, this.levelIndex);
      if (best) this.progress.best[String(this.levelIndex)] = { score, misses: this.misses };
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      score,
      misses: this.misses,
      best,
      cheated: this.cheated || this.practice,
      campaignComplete: !this.practice && this.levelIndex === CAMPAIGN_LEVELS,
    });
  }
}

function clampIndex(value: number): number {
  return Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, completed: 0, best: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();

    const best: Record<string, CrosswordBest> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      if (!value || typeof value !== "object") continue;
      best[key] = { score: Number(value.score) || 0, misses: Number(value.misses) || 0 };
    }
    return {
      schema: SCHEMA,
      unlocked: clampIndex(Number(raw.unlocked) || 1),
      completed: Math.max(0, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.completed) || 0))),
      best,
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
