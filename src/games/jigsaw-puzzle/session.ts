/*
 * Campaign session for jigsaw-puzzle: pieces, selection, clock, score and
 * saved progress. Pure TypeScript (no Phaser) so it can be unit tested.
 */
import { levelConfig, type JigsawLevel } from "./levels";
import { createPieces, isAccepted, normRot, type JigsawPiece } from "./logic";

const STORAGE_KEY = "gamespace.v2.jigsaw-puzzle";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export type JigsawPhase = "reference" | "playing" | "complete";

export type RotateResult = "rotated" | "no-selection" | "rotation-off" | "blocked";
export type PlaceResult = "placed" | "miss" | "ignored";

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

export interface WinResult {
  level: number;
  pieces: number;
  misses: number;
  timeSec: number;
  score: number;
  best: boolean;
  cheated: boolean;
}

export interface JigsawEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class JigsawSession {
  levelIndex = 1;
  level: JigsawLevel;
  pieces: JigsawPiece[] = [];
  /** Tray order of piece ids. */
  order: string[] = [];
  selectedId: string | null = null;
  cursorCol = 0;
  cursorRow = 0;
  phase: JigsawPhase = "reference";
  misses = 0;
  peek = false;
  cheated = false;

  private variant = 0;
  private progress: Progress;
  private practice = false;
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private finalScore = 0;
  private readonly events: JigsawEvents;
  private readonly now: () => number;

  constructor(events: JigsawEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    // Initial setup must stay silent: the scene is not attached yet.
    this.load(this.progress.unlocked);
  }

  get total(): number {
    return this.pieces.length;
  }

  get placedCount(): number {
    return this.pieces.filter((piece) => piece.placed).length;
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get score(): number {
    if (this.phase === "complete") return this.finalScore;
    return Math.max(0, this.placedCount * 100 - this.misses * 20 - this.timeSec * 2);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get selectedPiece(): JigsawPiece | null {
    return this.selectedId ? this.pieceById(this.selectedId) : null;
  }

  get paused(): boolean {
    return this.pausedAt !== null;
  }

  pieceById(id: string): JigsawPiece | null {
    return this.pieces.find((piece) => piece.id === id) ?? null;
  }

  placedAt(col: number, row: number): JigsawPiece | null {
    return this.pieces.find((piece) => piece.placed && piece.homeCol === col && piece.homeRow === row) ?? null;
  }

  start(index: number): void {
    this.load(index);
    this.events.onHud?.();
  }

  restart(): void {
    this.load(this.levelIndex);
    this.begin();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never saves progress or a best score. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  skip(): void {
    this.start(this.levelIndex + 1);
  }

  shuffle(): void {
    if (this.phase !== "reference") return;
    this.variant += 1;
    this.resetPieces();
    this.events.onHud?.();
  }

  begin(): void {
    if (this.phase !== "reference") return;
    this.phase = "playing";
    this.pausedAt = null;
    this.startedAt = this.now() - this.elapsedMs;
    this.lastTimeSec = -1;
    this.events.onHud?.();
  }

  tick(): void {
    if (this.startedAt === null || this.phase !== "playing" || this.pausedAt !== null) return;
    this.elapsedMs = Math.max(0, this.now() - this.startedAt);
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  pause(paused: boolean): void {
    if (this.phase !== "playing") {
      this.pausedAt = null;
      return;
    }
    const now = this.now();
    if (paused) {
      if (this.pausedAt === null) this.pausedAt = now;
      return;
    }
    if (this.pausedAt === null) return;
    if (this.startedAt !== null) this.startedAt += now - this.pausedAt;
    this.pausedAt = null;
  }

  select(id: string | null): void {
    this.selectedId = id;
  }

  setCursor(col: number, row: number): void {
    this.cursorCol = Math.max(0, Math.min(this.level.cols - 1, Math.floor(col)));
    this.cursorRow = Math.max(0, Math.min(this.level.rows - 1, Math.floor(row)));
  }

  moveCursor(dx: number, dy: number): void {
    this.setCursor(this.cursorCol + dx, this.cursorRow + dy);
  }

  rotateSelected(): RotateResult {
    if (this.phase !== "playing") return "blocked";
    const piece = this.selectedPiece;
    if (!piece) return "no-selection";
    if (!this.level.rotation) return "rotation-off";
    piece.rot = normRot(piece.rot + 90);
    this.events.onHud?.();
    return "rotated";
  }

  placeSelectedAt(col: number, row: number): PlaceResult {
    if (this.phase !== "playing") return "ignored";
    const piece = this.selectedPiece;
    if (!piece) return "ignored";
    if (col < 0 || row < 0 || col >= this.level.cols || row >= this.level.rows) return "ignored";
    if (this.placedAt(col, row)) return "ignored";

    if (isAccepted(piece, col, row)) {
      piece.placed = true;
      this.selectedId = null;
      if (this.pieces.every((candidate) => candidate.placed)) this.finish(false);
      else this.events.onHud?.();
      return "placed";
    }

    this.misses += 1;
    this.events.onHud?.();
    return "miss";
  }

  hintPiece(): JigsawPiece | null {
    for (const id of this.order) {
      const piece = this.pieceById(id);
      if (piece && !piece.placed) return piece;
    }
    return null;
  }

  togglePeek(): boolean {
    this.peek = !this.peek;
    return this.peek;
  }

  straightenAll(): void {
    if (this.phase !== "playing") return;
    for (const piece of this.pieces) {
      if (!piece.placed) piece.rot = 0;
    }
    this.events.onHud?.();
  }

  /** Places the first tray piece; returns its id for the pop animation. */
  placeOneCheat(): string | null {
    if (this.phase !== "playing") return null;
    const piece = this.hintPiece();
    if (!piece) return null;
    piece.rot = 0;
    piece.placed = true;
    this.selectedId = null;
    if (this.pieces.every((candidate) => candidate.placed)) this.finish(true);
    else this.events.onHud?.();
    return piece.id;
  }

  finishCheat(): void {
    if (this.phase !== "playing") return;
    for (const piece of this.pieces) {
      if (!piece.placed) {
        piece.rot = 0;
        piece.placed = true;
      }
    }
    this.finish(true);
  }

  clearMisses(): void {
    this.misses = 0;
    this.events.onHud?.();
  }

  private load(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.variant = 0;
    this.resetPieces();
    this.phase = "reference";
    this.misses = 0;
    this.peek = false;
    this.cheated = false;
    this.practice = false;
    this.selectedId = null;
    this.cursorCol = 0;
    this.cursorRow = 0;
    this.elapsedMs = 0;
    this.startedAt = null;
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.finalScore = 0;
  }

  private resetPieces(): void {
    const setup = createPieces(this.level, this.levelIndex + this.variant * 1000);
    this.pieces = setup.pieces;
    this.order = setup.order;
  }

  private finish(forcedCheat: boolean): void {
    if (this.phase === "complete") return;
    if (this.startedAt !== null && this.pausedAt === null) {
      this.elapsedMs = Math.max(0, this.now() - this.startedAt);
    }
    this.cheated = this.cheated || forcedCheat;
    // Compute before switching phase: the getter returns finalScore once complete.
    this.finalScore = Math.max(0, this.placedCount * 100 - this.misses * 20 - this.timeSec * 2);
    this.phase = "complete";

    const previousBest = this.progress.bestScore;
    let best = false;
    if (!this.cheated && !this.practice) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(MAX_LEVEL, this.levelIndex + 1),
      );
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      best = this.finalScore > previousBest;
      if (best) this.progress.bestScore = this.finalScore;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      pieces: this.total,
      misses: this.misses,
      timeSec: this.timeSec,
      score: this.finalScore,
      best,
      cheated: this.cheated || this.practice,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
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
