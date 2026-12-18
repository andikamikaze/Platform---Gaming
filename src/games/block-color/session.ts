/*
 * Block Color campaign state: board, tray, score/lines, hints, cheats and
 * progress. Rules stay in logic.ts; this file is the play session around them.
 */
import {
  type Board,
  type ClearedCell,
  type MoveHint,
  SHAPE_BY_ID,
  bestMove,
  clearLines,
  emptyBoard,
  fitsAnywhereRotated,
  fitsAt,
  mulberry32,
  nextRotation,
  randTray,
  rotationCount,
} from "./logic";
import { CAMPAIGN_LEVELS, type ColorBlockLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.block-color";
const SCHEMA = 1;

export type Phase = "playing" | "won" | "over";

export interface Progress {
  schema: number;
  unlocked: number;
  bestScore: number;
}

export interface WinResult {
  level: number;
  won: boolean;
  score: number;
  lines: number;
  moves: number;
  best: boolean;
  cheated: boolean;
  hintsUsed: number;
}

export interface PlaceOutcome {
  placed: Array<{ x: number; y: number; color: string }>;
  cleared: ClearedCell[];
  lines: number;
  gained: number;
}

export interface ColorBlockEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
  onToast?: (message: string) => void;
}

export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `${index}/${CAMPAIGN_LEVELS}` : `${index}+`;
}

export function goalText(level: ColorBlockLevel): string {
  const parts = [`Score ${level.targetScore}`];
  if (level.targetLines > 0) parts.push(`${level.targetLines} lines`);
  return parts.join(" + ");
}

export class ColorBlockSession {
  levelIndex = 1;
  level: ColorBlockLevel = levelConfig(1);
  board: Board = emptyBoard();
  tray: Array<string | null> = [];
  score = 0;
  lines = 0;
  moves = 0;
  hintsUsed = 0;
  phase: Phase = "playing";
  easy = false;
  cheated = false;
  hint: MoveHint | null = null;

  private progress: Progress;
  private trayRng: () => number = mulberry32(1);
  private practice = false;
  private readonly events: ColorBlockEvents;

  constructor(events: ColorBlockEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // Silent load: the scene assigns itself only after construction, so no
    // onHud/onWin may fire from here (see MIGRATION_BRIEF pitfalls).
    this.load(this.progress.unlocked);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get trayCount(): number {
    return this.tray.filter((id) => id !== null).length;
  }

  get hintShapeId(): string | null {
    return this.hint?.shapeId ?? null;
  }

  levelComplete(): boolean {
    return (
      this.score >= this.level.targetScore &&
      (this.level.targetLines <= 0 || this.lines >= this.level.targetLines)
    );
  }

  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.board = emptyBoard();
    this.trayRng = mulberry32((this.level.seed || this.levelIndex) + 7);
    this.tray = randTray(false, this.trayRng);
    this.score = 0;
    this.lines = 0;
    this.moves = 0;
    this.hintsUsed = 0;
    this.phase = "playing";
    this.easy = false;
    this.cheated = false;
    this.hint = null;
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

  shapeFor(slot: number): string | null {
    return this.tray[slot] ?? null;
  }

  fits(slot: number, x: number, y: number): boolean {
    const id = this.tray[slot];
    const shape = id ? SHAPE_BY_ID[id] : undefined;
    return shape ? fitsAt(this.board, shape.cells, x, y) : false;
  }

  /** True when the tray piece fits somewhere in any rotation. */
  fitsAnywhereRotated(slot: number): boolean {
    const id = this.tray[slot];
    return id ? fitsAnywhereRotated(this.board, id) : false;
  }

  place(slot: number, x: number, y: number, shapeId?: string): PlaceOutcome | null {
    if (this.phase !== "playing") return null;
    const id = shapeId ?? this.tray[slot];
    const shape = id ? SHAPE_BY_ID[id] : undefined;
    if (!shape || !fitsAt(this.board, shape.cells, x, y)) return null;

    const placed = shape.cells.map(([cx, cy]) => ({ x: x + cx, y: y + cy, color: shape.color }));
    for (const cell of placed) this.board[cell.y * 9 + cell.x] = cell.color;
    this.score += shape.cells.length;

    const result = clearLines(this.board);
    this.board = result.board;
    this.score += result.gained;
    this.lines += result.lines;

    this.tray[slot] = null;
    if (this.tray.every((piece) => piece === null) && !this.levelComplete()) {
      this.tray = randTray(this.easy, this.trayRng);
    }
    this.moves += 1;
    this.hint = null;
    this.checkEnd();
    return { placed, cleared: result.cleared, lines: result.lines, gained: result.gained };
  }

  rotate(slot: number, dir: 1 | -1 = 1): boolean {
    if (this.phase !== "playing") return false;
    const id = this.tray[slot];
    if (!id || rotationCount(id) < 2) return false;
    this.tray[slot] = nextRotation(id, dir);
    this.hint = null;
    return true;
  }

  /** Reference hint: rotate/select the piece and highlight a strong placement. */
  hintMove(): MoveHint | null {
    if (this.phase !== "playing") return null;
    const move = bestMove({ board: this.board, tray: this.tray }, undefined, true);
    if (!move) {
      this.events.onToast?.("No hint available");
      return null;
    }
    this.tray[move.slot] = move.shapeId;
    this.hintsUsed += 1;
    this.hint = move;
    return move;
  }

  cheat(kind: "wipe" | "score" | "reroll" | "easy" | "best"): PlaceOutcome | null {
    if (this.phase !== "playing") return null;
    this.cheated = true;
    this.hint = null;
    if (kind === "wipe") {
      const cleared: ClearedCell[] = [];
      for (let y = 0; y < 9; y += 1) {
        for (let x = 0; x < 9; x += 1) {
          const color = this.board[y * 9 + x];
          if (color) {
            cleared.push({ x, y, color });
            this.board[y * 9 + x] = null;
          }
        }
      }
      this.moves += 1;
      return { placed: [], cleared, lines: 0, gained: 0 };
    }
    if (kind === "score") {
      this.score += 100;
      this.checkEnd();
      return null;
    }
    if (kind === "reroll") {
      this.tray = randTray(this.easy, this.trayRng);
      this.checkEnd();
      return null;
    }
    if (kind === "easy") {
      this.easy = !this.easy;
      return null;
    }
    const move = bestMove({ board: this.board, tray: this.tray }, undefined, true);
    if (!move) return null;
    return this.place(move.slot, move.x, move.y, move.shapeId);
  }

  private checkEnd(): void {
    if (this.phase !== "playing") return;
    if (this.levelComplete()) {
      this.phase = "won";
      this.finish(true);
      return;
    }
    const alive = this.tray.some((id) => (id ? fitsAnywhereRotated(this.board, id) : false));
    if (!alive) {
      this.phase = "over";
      this.finish(false);
    }
  }

  private finish(won: boolean): void {
    const previousBest = this.progress.bestScore;
    const practice = this.practice;
    if (!practice) {
      if (won) {
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      }
      this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
      saveProgress(this.progress);
    }
    const result: WinResult = {
      level: this.levelIndex,
      won,
      score: this.score,
      lines: this.lines,
      moves: this.moves,
      best: !practice && this.score > previousBest,
      cheated: this.cheated || practice,
      hintsUsed: this.hintsUsed,
    };
    this.events.onHud?.();
    this.events.onWin?.(result);
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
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
