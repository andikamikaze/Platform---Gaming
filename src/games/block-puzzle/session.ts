/*
 * Block Puzzle campaign state: board, tray, undo, timer, hints, stars and
 * progress. Rules stay in logic.ts; this file adds the play session around them.
 */
import {
  type Board,
  type Cell,
  type PiecePlacement,
  boardFilled,
  canPlace,
  cellsFor,
  emptyBoard,
  placeOnBoard,
  removeFromBoard,
  starsFor,
} from "./logic";
import { type BlockPuzzleLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.block-puzzle";
const SCHEMA = 1;
export const HINTS_PER_LEVEL = 3;

export interface Progress {
  schema: number;
  unlocked: number;
  stars: Record<string, number>;
  bestScore: number;
}

export interface PlacedPiece extends PiecePlacement {
  locked: boolean;
}

export interface TrayPiece {
  id: string;
  rot: number;
  flip: number;
}

export interface BoardState {
  board: Board;
  placed: Record<string, PlacedPiece>;
  tray: Record<string, TrayPiece>;
}

export interface WinResult {
  level: number;
  stars: number;
  timeSec: number;
  hintsUsed: number;
  moves: number;
  score: number;
  best: boolean;
  cheated: boolean;
}

export interface BlockPuzzleEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
  onToast?: (message: string) => void;
}

interface UndoEntry {
  state: BoardState;
  moves: number;
  hintsUsed: number;
  hintCells: Cell[];
}

export function formatTime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function makeInitialState(level: BlockPuzzleLevel): BoardState {
  const board = emptyBoard();
  const placed: Record<string, PlacedPiece> = {};
  for (const locked of level.lockedPieces) {
    const cells = cellsFor(locked.id, locked.rot, locked.flip);
    placeOnBoard(board, locked.id, cells, locked.y, locked.x);
    placed[locked.id] = { ...locked, locked: true };
  }
  const tray: Record<string, TrayPiece> = {};
  for (const id of level.trayPieces) tray[id] = { id, rot: 0, flip: 0 };
  return { board, placed, tray };
}

export function cloneBoardState(state: BoardState): BoardState {
  return {
    board: state.board.slice(),
    placed: Object.fromEntries(Object.entries(state.placed).map(([id, piece]) => [id, { ...piece }])),
    tray: Object.fromEntries(Object.entries(state.tray).map(([id, piece]) => [id, { ...piece }])),
  };
}

export class BlockPuzzleSession {
  levelIndex = 1;
  level: BlockPuzzleLevel = levelConfig(1);
  state: BoardState = makeInitialState(this.level);
  hintCells: Cell[] = [];
  hintsUsed = 0;
  moves = 0;
  over = false;
  cheated = false;

  private progress: Progress;
  private practice = false;
  private readonly undoStack: UndoEntry[] = [];
  private startedAt: number;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private readonly events: BlockPuzzleEvents;
  private readonly now: () => number;

  constructor(events: BlockPuzzleEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.startedAt = this.now();
    this.load(this.progress.unlocked);
  }

  get trayCount(): number {
    return Object.keys(this.state.tray).length;
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get remainingHints(): number {
    return Math.max(0, HINTS_PER_LEVEL - this.hintsUsed);
  }

  /** Legacy score: one point per collected star. */
  get score(): number {
    return Object.values(this.progress.stars).reduce((total, stars) => total + stars, 0);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get levelStars(): number {
    return this.progress.stars[String(this.levelIndex)] ?? 0;
  }

  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.state = makeInitialState(this.level);
    this.undoStack.length = 0;
    this.hintCells = [];
    this.hintsUsed = 0;
    this.moves = 0;
    this.over = false;
    this.cheated = false;
    this.elapsedMs = 0;
    this.startedAt = this.now();
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.practice = false;
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.load(index);
    this.practice = true;
  }

  tick(): void {
    if (this.over || this.pausedAt !== null) return;
    this.elapsedMs = this.now() - this.startedAt;
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  /** Idempotent freeze used by pause and by open dialogs. */
  pause(frozen: boolean): void {
    const time = this.now();
    if (frozen) {
      if (this.pausedAt !== null) return;
      this.pausedAt = time;
      this.elapsedMs = time - this.startedAt;
      return;
    }
    if (this.pausedAt === null) return;
    this.startedAt += time - this.pausedAt;
    this.pausedAt = null;
  }

  pickUp(id: string): boolean {
    if (this.over) return false;
    const placed = this.state.placed[id];
    if (!placed || placed.locked) return false;
    this.snapshot();
    removeFromBoard(this.state.board, id, cellsFor(id, placed.rot, placed.flip), placed.y, placed.x);
    delete this.state.placed[id];
    this.state.tray[id] = { id, rot: placed.rot, flip: placed.flip };
    this.hintCells = [];
    this.events.onHud?.();
    return true;
  }

  place(id: string, rot: number, flip: number, y: number, x: number): boolean {
    if (this.over) return false;
    const tray = this.state.tray[id];
    if (!tray) return false;
    const cells = cellsFor(id, rot, flip);
    if (!canPlace(this.state.board, cells, y, x)) return false;
    this.snapshot();
    delete this.state.tray[id];
    placeOnBoard(this.state.board, id, cells, y, x);
    this.state.placed[id] = { id, x, y, rot, flip, locked: false };
    this.moves += 1;
    this.hintCells = [];
    this.checkWin();
    this.events.onHud?.();
    return true;
  }

  rotatePiece(id: string): boolean {
    return this.transformPiece(id, (piece) => ({ rot: (piece.rot + 1) % 4, flip: piece.flip }));
  }

  flipPiece(id: string): boolean {
    return this.transformPiece(id, (piece) => ({ rot: piece.rot, flip: piece.flip ? 0 : 1 }));
  }

  private transformPiece(
    id: string,
    change: (piece: { rot: number; flip: number }) => { rot: number; flip: number },
  ): boolean {
    if (this.over) return false;
    const tray = this.state.tray[id];
    if (tray) {
      this.snapshot();
      const next = change(tray);
      tray.rot = next.rot;
      tray.flip = next.flip;
      this.events.onHud?.();
      return true;
    }
    const placed = this.state.placed[id];
    if (!placed || placed.locked) return false;
    const next = change(placed);
    const nextCells = cellsFor(id, next.rot, next.flip);
    if (!canPlace(this.state.board, nextCells, placed.y, placed.x, id)) return false;
    this.snapshot();
    removeFromBoard(this.state.board, id, cellsFor(id, placed.rot, placed.flip), placed.y, placed.x);
    placed.rot = next.rot;
    placed.flip = next.flip;
    placeOnBoard(this.state.board, id, nextCells, placed.y, placed.x);
    this.moves += 1;
    this.hintCells = [];
    this.checkWin();
    this.events.onHud?.();
    return true;
  }

  undo(): boolean {
    if (this.over) return false;
    const entry = this.undoStack.pop();
    if (!entry) {
      this.events.onToast?.("Nothing to undo");
      return false;
    }
    this.state = entry.state;
    this.moves = entry.moves;
    this.hintsUsed = entry.hintsUsed;
    this.hintCells = entry.hintCells;
    this.events.onHud?.();
    return true;
  }

  /** Last tray piece with a known spot, preferring the selected one. */
  hint(preferredId: string | null = null): Cell[] | null {
    if (this.over) return null;
    if (this.hintsUsed >= HINTS_PER_LEVEL) {
      this.events.onToast?.("No hints left");
      return null;
    }
    const pick = this.nextSolutionPiece(preferredId);
    if (!pick) {
      this.events.onToast?.("No hint available");
      return null;
    }
    this.hintsUsed += 1;
    this.hintCells = cellsFor(pick.id, pick.rot, pick.flip).map(
      ([row, col]) => [pick.y + row, pick.x + col] as Cell,
    );
    this.events.onHud?.();
    return this.hintCells;
  }

  /** Cheat hint: same highlight, no counter and no best-score record. */
  revealCheat(preferredId: string | null = null): Cell[] | null {
    if (this.over) return null;
    const pick = this.nextSolutionPiece(preferredId);
    if (!pick) {
      this.events.onToast?.("No piece left to reveal");
      return null;
    }
    this.cheated = true;
    this.hintCells = cellsFor(pick.id, pick.rot, pick.flip).map(
      ([row, col]) => [pick.y + row, pick.x + col] as Cell,
    );
    this.events.onHud?.();
    return this.hintCells;
  }

  private nextSolutionPiece(preferredId: string | null): PiecePlacement | null {
    const candidates = this.level.solution.filter((entry) => this.state.tray[entry.id]);
    if (candidates.length === 0) return null;
    return candidates.find((entry) => entry.id === preferredId) ?? candidates[0] ?? null;
  }

  /** Cheat solve: reset to the level start and lay down the stored tiling. */
  solveCheat(): void {
    if (this.over) return;
    this.cheated = true;
    this.state = makeInitialState(this.level);
    for (const entry of this.level.solution) {
      const cells = cellsFor(entry.id, entry.rot, entry.flip);
      if (!canPlace(this.state.board, cells, entry.y, entry.x)) return;
      delete this.state.tray[entry.id];
      placeOnBoard(this.state.board, entry.id, cells, entry.y, entry.x);
      this.state.placed[entry.id] = { ...entry, locked: false };
    }
    this.hintCells = [];
    if (boardFilled(this.state.board) && this.trayCount === 0) {
      this.finish(true);
    } else {
      this.events.onToast?.("Solution does not fit - restart the level");
    }
    this.events.onHud?.();
  }

  private checkWin(): void {
    if (boardFilled(this.state.board) && this.trayCount === 0) this.finish(this.cheated);
  }

  private finish(cheated: boolean): void {
    if (this.over) return;
    this.over = true;
    const timeSec = this.timeSec;
    const stars = starsFor(this.hintsUsed, timeSec, this.level.parTimeSec);
    const cheatRun = cheated || this.practice;
    let best = false;
    if (!cheatRun) {
      const key = String(this.levelIndex);
      if (stars > (this.progress.stars[key] ?? 0)) {
        this.progress.stars[key] = stars;
        best = true;
      }
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (this.score > this.progress.bestScore) {
        this.progress.bestScore = this.score;
        best = true;
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      stars,
      timeSec,
      hintsUsed: this.hintsUsed,
      moves: this.moves,
      score: this.score,
      best,
      cheated: cheatRun,
    });
  }

  private snapshot(): void {
    this.undoStack.push({
      state: cloneBoardState(this.state),
      moves: this.moves,
      hintsUsed: this.hintsUsed,
      hintCells: this.hintCells.map(([row, col]) => [row, col] as Cell),
    });
    if (this.undoStack.length > 200) this.undoStack.shift();
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, stars: {}, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const stars: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.stars ?? {})) {
      const count = Math.max(0, Math.min(3, Math.floor(Number(value) || 0)));
      if (count > 0) stars[key] = count;
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      stars,
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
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
