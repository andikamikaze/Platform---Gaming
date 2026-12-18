import { levelConfig, type PetdokuLevel } from "./levels";
import {
  BOARD_CELLS,
  PETS,
  type Board,
  type PetCell,
  type PetMove,
  type PlacementCheck,
  applyMove,
  boardCells,
  cellIndex,
  emptyBoard,
  findSolution,
  hasMove,
  isBoardComplete,
  placedCount,
  safeMoves,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.petdoku";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestTimeSec: number;
}

export interface WinResult {
  level: number;
  timeSec: number;
  best: boolean;
  cheated: boolean;
}

export interface PetdokuEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
}

export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Campaign state for one solo run: board, clock, assists and progress. */
export class PetdokuSession {
  levelIndex = 1;
  level: PetdokuLevel = levelConfig(1);
  board: Board = emptyBoard();
  givens: PetCell[] = [];
  moves: PetMove[] = [];
  over = false;
  deadEnd = false;
  cheated = false;
  hintCell = -1;
  lastCell = -1;
  xray = false;

  private progress: Progress;
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private practice = false;
  private readonly events: PetdokuEvents;
  private readonly now: () => number;

  constructor(events: PetdokuEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.start(this.progress.unlocked);
  }

  get bestTimeSec(): number {
    return this.progress.bestTimeSec;
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get placed(): number {
    return placedCount(this.board);
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.givens = this.level.givens.map((given) => ({ ...given }));
    this.board = emptyBoard();
    for (const given of this.givens) this.board[cellIndex(given.r, given.c)] = given.a;
    this.moves = [];
    this.over = false;
    this.deadEnd = false;
    this.cheated = false;
    this.hintCell = -1;
    this.lastCell = -1;
    this.xray = false;
    this.startedAt = null;
    this.elapsedMs = 0;
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.practice = false;
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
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
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
    this.cheated = true;
  }

  isGiven(cell: number): boolean {
    return this.givens.some((given) => cellIndex(given.r, given.c) === cell);
  }

  /** Places a pet after full rule validation. */
  place(cell: number, pet: number): PlacementCheck {
    if (this.over) return { ok: false, reason: "Level is over" };
    if (!Number.isInteger(cell) || cell < 0 || cell >= BOARD_CELLS) {
      return { ok: false, reason: "Outside the grid" };
    }
    if ((this.board[cell] ?? -1) >= 0) return { ok: false, reason: "That cell already has a pet" };
    if (this.board.includes(pet)) {
      return { ok: false, reason: `${PETS[pet]?.name ?? "That pet"} is already placed` };
    }
    const next = applyMove(this.board, cell, pet);
    if (!next) {
      return { ok: false, reason: "That pet cannot go there" };
    }
    this.board = next;
    this.moves.push({ cell, pet });
    this.lastCell = cell;
    this.hintCell = -1;
    this.ensureClock();
    this.afterChange();
    return { ok: true, reason: "" };
  }

  remove(cell: number): boolean {
    if (this.over) return false;
    if (this.isGiven(cell)) return false;
    if ((this.board[cell] ?? -1) < 0) return false;
    this.board = this.board.slice();
    this.board[cell] = -1;
    this.moves = this.moves.filter((move) => move.cell !== cell);
    this.lastCell = -1;
    this.hintCell = -1;
    this.afterChange();
    return true;
  }

  undo(): boolean {
    if (this.over) return false;
    const move = this.moves.pop();
    if (!move) return false;
    this.board = this.board.slice();
    this.board[move.cell] = -1;
    this.lastCell = -1;
    this.hintCell = -1;
    this.markCheated();
    this.afterChange();
    return true;
  }

  /** Cheat: highlights one safe move and marks the run assisted. */
  hint(preferredPet = -1): PetMove | null {
    if (this.over) return null;
    const move = this.pickMove(safeMoves(this.board), preferredPet);
    if (!move) return null;
    this.hintCell = move.cell;
    this.markCheated();
    this.events.onHud?.();
    return move;
  }

  /** Cheat: plays one safe move and marks the run assisted. */
  safePlace(preferredPet = -1): PetMove | null {
    if (this.over) return null;
    const move = this.pickMove(safeMoves(this.board), preferredPet);
    if (!move) return null;
    this.markCheated();
    this.place(move.cell, move.pet);
    return move;
  }

  /** Cheat: reveals which cells are safe for the selected pet. */
  toggleXray(): boolean {
    if (this.over) return this.xray;
    this.xray = !this.xray;
    if (this.xray) this.markCheated();
    this.events.onHud?.();
    return this.xray;
  }

  /** Cheat: fills the remaining board from a solver solution. */
  solve(): boolean {
    if (this.over) return false;
    const solution = findSolution(boardCells(this.board));
    if (!solution) return false;
    this.board = this.board.slice();
    for (const entry of solution) {
      const cell = cellIndex(entry.r, entry.c);
      if ((this.board[cell] ?? -1) < 0) this.board[cell] = entry.a;
    }
    this.markCheated();
    this.hintCell = -1;
    this.lastCell = -1;
    this.ensureClock();
    this.finish();
    return true;
  }

  markCheated(): void {
    this.cheated = true;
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

  private ensureClock(): void {
    if (this.startedAt === null) this.startedAt = this.now();
  }

  private afterChange(): void {
    if (isBoardComplete(this.board)) {
      this.finish();
      return;
    }
    this.deadEnd = !hasMove(this.board);
    this.events.onHud?.();
  }

  private finish(): void {
    if (this.over) return;
    this.over = true;
    this.deadEnd = false;
    this.hintCell = -1;

    const timeSec = this.timeSec;
    const previousBest = this.progress.bestTimeSec;
    const best = !this.cheated && (previousBest === 0 || timeSec < previousBest);

    if (!this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (best) this.progress.bestTimeSec = timeSec;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({ level: this.levelIndex, timeSec, best, cheated: this.cheated });
  }

  private pickMove(moves: readonly PetMove[], preferredPet: number): PetMove | null {
    const preferred =
      preferredPet >= 0 ? moves.filter((move) => move.pet === preferredPet) : [];
    const pool = preferred.length > 0 ? preferred : moves;
    return pool[0] ?? null;
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestTimeSec: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestTimeSec: Math.max(0, Math.floor(Number(raw.bestTimeSec) || 0)),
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
