import { CELLS, candidateMask, peerIndexes } from "./logic";
import { levelConfig, type SudokuLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.sudoku";
const SCHEMA = 1;
export const MAX_MISTAKES = 3;
export const START_HINTS = 3;

interface Progress {
  schema: number;
  unlocked: number;
  best: Record<string, number>;
}

export interface WinResult {
  level: number;
  timeSec: number;
  best: boolean;
  cheated: boolean;
  solved: boolean;
}

export interface SudokuEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
}

export type PlaceOutcome = "placed" | "wrong" | "ignored" | "locked" | "solved" | "lost";

export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Campaign state for one solo run: board, notes, clock, assists and progress. */
export class SudokuSession {
  levelIndex = 1;
  level: SudokuLevel = levelConfig(1);
  grid: number[] = [];
  notes: number[] = [];
  hinted: boolean[] = [];
  selected = -1;
  notesMode = false;
  reveal = false;
  mistakes = 0;
  hints = START_HINTS;
  over = false;
  solved = false;
  cheated = false;
  lastCell = -1;
  hintCell = -1;

  private progress: Progress;
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private practice = false;
  private readonly events: SudokuEvents;
  private readonly now: () => number;

  constructor(events: SudokuEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.start(this.progress.unlocked);
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  /** Best clean time for the current level, 0 when none is recorded. */
  get bestTimeSec(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  get filled(): number {
    let count = 0;
    for (const value of this.grid) if (value > 0) count += 1;
    return count;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.grid = this.level.puzzle.slice();
    this.notes = new Array<number>(CELLS).fill(0);
    this.hinted = new Array<boolean>(CELLS).fill(false);
    this.selected = -1;
    this.notesMode = false;
    this.reveal = false;
    this.mistakes = 0;
    this.hints = START_HINTS;
    this.over = false;
    this.solved = false;
    this.cheated = false;
    this.lastCell = -1;
    this.hintCell = -1;
    this.startedAt = null;
    this.elapsedMs = 0;
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.practice = false;
  }

  /** Loads any level for practice; the run never saves progress, best or unlock. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
    this.cheated = true;
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  tick(): void {
    if (this.startedAt === null || this.over || this.pausedAt !== null) return;
    this.elapsedMs = this.now() - this.startedAt;
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  pause(paused: boolean): void {
    const now = this.now();
    if (paused) {
      if (this.pausedAt === null) this.pausedAt = now;
      return;
    }
    if (this.pausedAt === null) return;
    if (this.startedAt !== null) this.startedAt += now - this.pausedAt;
    this.pausedAt = null;
  }

  isGiven(index: number): boolean {
    return (this.level.puzzle[index] ?? 0) !== 0;
  }

  select(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= CELLS) return;
    this.selected = index;
  }

  /** Legacy D-pad semantics: clamp at the board edges, start from the centre. */
  moveSelection(direction: "up" | "down" | "left" | "right"): void {
    let row = this.selected >= 0 ? Math.floor(this.selected / 9) : 4;
    let col = this.selected >= 0 ? this.selected % 9 : 4;
    if (direction === "left") col = Math.max(0, col - 1);
    else if (direction === "right") col = Math.min(8, col + 1);
    else if (direction === "up") row = Math.max(0, row - 1);
    else row = Math.min(8, row + 1);
    this.selected = row * 9 + col;
  }

  placeDigit(digit: number): PlaceOutcome {
    if (this.over) return "ignored";
    if (this.selected < 0) return "ignored";
    if (digit < 1 || digit > 9) return "ignored";
    const index = this.selected;
    if (this.isGiven(index) || (this.grid[index] ?? 0) !== 0) return "locked";

    this.ensureClock();
    if (this.level.solution[index] !== digit) {
      this.mistakes += 1;
      this.lastCell = -1;
      if (this.mistakes >= MAX_MISTAKES) {
        this.finish(false);
        return "lost";
      }
      this.events.onHud?.();
      return "wrong";
    }

    this.fill(index, false);
    if (this.isComplete()) {
      this.finish(true);
      return "solved";
    }
    this.events.onHud?.();
    return "placed";
  }

  /** Toggles one pencil mark; only digits still possible in that cell. */
  toggleNote(digit: number): boolean {
    if (this.over || this.selected < 0 || digit < 1 || digit > 9) return false;
    const index = this.selected;
    if (this.isGiven(index) || (this.grid[index] ?? 0) !== 0) return false;
    if (!(candidateMask(this.grid, index) & (1 << digit))) return false;
    this.notes[index] = (this.notes[index] ?? 0) ^ (1 << digit);
    return true;
  }

  eraseNotes(): boolean {
    if (this.over || this.selected < 0) return false;
    if ((this.notes[this.selected] ?? 0) === 0) return false;
    this.notes[this.selected] = 0;
    return true;
  }

  /** Limited hint (legacy: three per run, +3 through cheats). */
  useHint(): number {
    if (this.over || this.hints <= 0) return -1;
    const empty: number[] = [];
    for (let index = 0; index < CELLS; index += 1) {
      if ((this.grid[index] ?? 0) === 0) empty.push(index);
    }
    if (empty.length === 0) return -1;
    const index = empty[Math.floor(Math.random() * empty.length)] ?? -1;
    if (index < 0) return -1;
    this.ensureClock();
    this.hints -= 1;
    this.fill(index, true);
    this.hintCell = index;
    this.selected = index;
    if (this.isComplete()) this.finish(true);
    else this.events.onHud?.();
    return index;
  }

  /* -------------------------------- cheats -------------------------------- */

  toggleReveal(): boolean {
    if (this.over) return this.reveal;
    this.reveal = !this.reveal;
    if (this.reveal) this.markCheated();
    return this.reveal;
  }

  fillSelected(): boolean {
    if (this.over || this.selected < 0) return false;
    if (this.isGiven(this.selected) || (this.grid[this.selected] ?? 0) !== 0) return false;
    this.ensureClock();
    this.markCheated();
    this.fill(this.selected, false);
    if (this.isComplete()) this.finish(true);
    return true;
  }

  fillFive(): number {
    if (this.over) return 0;
    const empty: number[] = [];
    for (let index = 0; index < CELLS; index += 1) {
      if ((this.grid[index] ?? 0) === 0) empty.push(index);
    }
    if (empty.length === 0) return 0;
    this.ensureClock();
    this.markCheated();
    let filled = 0;
    while (filled < 5 && empty.length > 0) {
      const pick = Math.floor(Math.random() * empty.length);
      const index = empty.splice(pick, 1)[0];
      if (index === undefined) continue;
      this.fill(index, false);
      filled += 1;
    }
    if (this.isComplete()) this.finish(true);
    return filled;
  }

  autoNotes(): boolean {
    if (this.over) return false;
    this.markCheated();
    for (let index = 0; index < CELLS; index += 1) {
      if ((this.grid[index] ?? 0) === 0) this.notes[index] = candidateMask(this.grid, index);
    }
    return true;
  }

  resetMistakes(): void {
    if (this.over) return;
    this.mistakes = 0;
    this.markCheated();
  }

  addHints(): void {
    if (this.over) return;
    this.hints = Math.min(9, this.hints + 3);
    this.markCheated();
  }

  solveAll(): boolean {
    if (this.over) return false;
    this.ensureClock();
    this.markCheated();
    for (let index = 0; index < CELLS; index += 1) {
      if ((this.grid[index] ?? 0) === 0) this.fill(index, false);
    }
    this.finish(true);
    return true;
  }

  markCheated(): void {
    if (this.cheated) return;
    this.cheated = true;
    this.events.onHud?.();
  }

  /* ------------------------------- internals ------------------------------ */

  private fill(index: number, fromHint: boolean): void {
    const value = this.level.solution[index] ?? 0;
    this.grid[index] = value;
    this.hinted[index] = fromHint;
    this.notes[index] = 0;
    const keep = ~(1 << value);
    for (const peer of peerIndexes(index)) {
      this.notes[peer] = (this.notes[peer] ?? 0) & keep;
    }
    this.lastCell = index;
    this.hintCell = -1;
  }

  private isComplete(): boolean {
    for (let index = 0; index < CELLS; index += 1) {
      if ((this.grid[index] ?? 0) === 0) return false;
    }
    return true;
  }

  private ensureClock(): void {
    if (this.startedAt === null) this.startedAt = this.now() - this.elapsedMs;
  }

  private finish(solved: boolean): void {
    if (this.over) return;
    // Freeze the clock first: tick() may not have run since the last move.
    if (this.startedAt !== null && this.pausedAt === null) this.elapsedMs = this.now() - this.startedAt;
    this.over = true;
    this.solved = solved;
    this.hintCell = -1;

    const timeSec = this.timeSec;
    const previous = this.bestTimeSec;
    const best = solved && !this.cheated && (previous === 0 || timeSec < previous);
    if (solved && !this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (best) this.progress.best[String(this.levelIndex)] = timeSec;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      timeSec,
      best,
      cheated: this.cheated,
      solved,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, best: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds > 0) best[key] = Math.floor(seconds);
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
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
