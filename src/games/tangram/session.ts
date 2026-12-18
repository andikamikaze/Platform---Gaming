import {
  distance,
  matchesSolution,
  normRot,
  polyArea,
  polysOverlap,
  rasterCheck,
  transformPoly,
  type TangramPiece,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type TangramLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.tangram";
const SCHEMA = 1;
const HINT_MAX = 3;
const MAX_LEVEL = 9999;

export interface PieceState extends TangramPiece {
  x: number;
  y: number;
  rot: number;
  flip: boolean;
  placed: boolean;
  inTray: boolean;
  traySlot: number;
}

interface PieceSnapshot {
  id: number;
  x: number;
  y: number;
  rot: number;
  flip: boolean;
  placed: boolean;
  inTray: boolean;
}

interface HistoryEntry {
  pieces: PieceSnapshot[];
  moves: number;
  selectedId: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  solved: Record<string, boolean>;
  hintUsed: Record<string, number>;
  bestScore: number;
}

export interface WinResult {
  level: number;
  moves: number;
  timeSec: number;
  score: number;
  best: boolean;
  cheated: boolean;
}

export interface TangramEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Campaign state: pieces, selection, clock, hints and saved progress. */
export class TangramSession {
  levelIndex = 1;
  level: TangramLevel;
  pieces: PieceState[] = [];
  selectedId = -1;
  moves = 0;
  solved = false;
  cheated = false;

  private progress: Progress;
  private history: HistoryEntry[] = [];
  private startedAt: number | null = null;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private finalScore = 0;
  private readonly events: TangramEvents;
  private readonly now: () => number;

  constructor(events: TangramEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get score(): number {
    if (this.solved && this.finalScore > 0) return this.finalScore;
    return Math.max(100, 5000 - this.timeSec * 5 - this.moves * 10 - this.hintsUsed * 100);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get hintsUsed(): number {
    return this.progress.hintUsed[String(this.levelIndex)] ?? 0;
  }

  get hintsLeft(): number {
    return Math.max(0, HINT_MAX - this.hintsUsed);
  }

  get selectedPiece(): PieceState | null {
    return this.pieces.find((piece) => piece.id === this.selectedId) ?? null;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.history = [];
    this.moves = 0;
    this.solved = false;
    this.cheated = false;
    this.finalScore = 0;
    this.startedAt = this.now();
    this.elapsedMs = 0;
    this.pausedAt = null;
    this.lastTimeSec = -1;
    this.resetPieces();
  }

  restart(): void {
    this.start(this.levelIndex);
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
  }

  tick(): void {
    if (this.startedAt === null || this.solved || this.pausedAt !== null) return;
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

  select(id: number): void {
    this.selectedId = id;
  }

  pieceById(id: number): PieceState | null {
    return this.pieces.find((piece) => piece.id === id) ?? null;
  }

  beginMove(id: number): PieceState | null {
    const piece = this.pieceById(id);
    if (!piece || this.solved) return null;
    this.pushHistory();
    this.selectedId = id;
    piece.inTray = false;
    piece.placed = false;
    return piece;
  }

  moveTo(id: number, x: number, y: number): void {
    const piece = this.pieceById(id);
    if (!piece) return;
    piece.x = x;
    piece.y = y;
  }

  endMove(id: number): boolean {
    const piece = this.pieceById(id);
    if (!piece || this.solved) return false;
    this.moves += 1;
    this.trySnap(piece);
    const won = this.checkWin();
    if (won) this.finish(false);
    else this.events.onHud?.();
    return won;
  }

  rotateSelected(direction = 1): void {
    const piece = this.selectedPiece;
    if (!piece || this.solved) return;
    this.pushHistory();
    piece.rot = normRot(piece.rot + direction * this.level.rotStep);
    piece.placed = false;
    this.moves += 1;
    this.trySnap(piece);
    this.afterChange();
  }

  flipSelected(): void {
    const piece = this.selectedPiece;
    if (!piece || !piece.flippable || this.solved) return;
    this.pushHistory();
    piece.flip = !piece.flip;
    piece.placed = false;
    this.moves += 1;
    this.trySnap(piece);
    this.afterChange();
  }

  undo(): boolean {
    if (this.solved) return false;
    const entry = this.history.pop();
    if (!entry) return false;
    for (const snapshot of entry.pieces) {
      const piece = this.pieceById(snapshot.id);
      if (piece) Object.assign(piece, snapshot);
    }
    this.moves = entry.moves;
    this.selectedId = entry.selectedId;
    this.events.onHud?.();
    return true;
  }

  hint(): PieceState | null {
    if (this.solved) return null;
    if (this.hintsLeft <= 0) return null;
    const candidate = this.pieces.find((piece) => !matchesSolution(piece, piece.solution));
    if (!candidate) return null;
    this.progress.hintUsed[String(this.levelIndex)] = this.hintsUsed + 1;
    saveProgress(this.progress);
    this.selectedId = candidate.id;
    this.events.onHud?.();
    return candidate;
  }

  solveCheat(): void {
    if (this.solved) return;
    this.pushHistory();
    for (const piece of this.pieces) {
      piece.x = piece.solution.x;
      piece.y = piece.solution.y;
      piece.rot = normRot(piece.solution.rot);
      piece.flip = piece.solution.flip;
      piece.placed = true;
      piece.inTray = false;
    }
    this.cheated = true;
    this.finish(true);
  }

  unlockAllCheat(): void {
    for (let index = 1; index <= CAMPAIGN_LEVELS; index += 1) {
      this.progress.solved[String(index)] = true;
    }
    this.progress.unlocked = Math.max(this.progress.unlocked, CAMPAIGN_LEVELS + 1);
    saveProgress(this.progress);
    this.events.onHud?.();
  }

  resetProgressCheat(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  jumpToLevel(index: number): void {
    this.start(index);
    // Practice run: a jumped level never saves progress or a best score.
    this.cheated = true;
  }

  private resetPieces(): void {
    const slots = shuffledSlots(this.level);
    this.pieces = this.level.pieces.map((piece, index) => ({
      ...piece,
      x: 0,
      y: 0,
      rot: (index * 2) % 8,
      flip: false,
      placed: false,
      inTray: true,
      traySlot: slots[index] ?? index,
    }));
    this.selectedId = -1;
  }

  private pushHistory(): void {
    this.history.push({
      pieces: this.pieces.map((piece) => ({
        id: piece.id,
        x: piece.x,
        y: piece.y,
        rot: piece.rot,
        flip: piece.flip,
        placed: piece.placed,
        inTray: piece.inTray,
      })),
      moves: this.moves,
      selectedId: this.selectedId,
    });
    if (this.history.length > 60) this.history.shift();
  }

  private afterChange(): void {
    const won = this.checkWin();
    if (won) this.finish(false);
    else this.events.onHud?.();
  }

  private trySnap(piece: PieceState): boolean {
    const solution = piece.solution;
    if (matchesSolution(piece, solution)) {
      this.snapTo(piece, solution.x, solution.y, normRot(solution.rot), solution.flip);
      return true;
    }
    // Identical shapes may swap slots (legacy behaviour).
    for (const other of this.level.pieces) {
      if (other.id === piece.id) continue;
      const sameShape =
        other.shape.length === piece.shape.length && Math.abs(polyArea(other.shape) - polyArea(piece.shape)) < 1;
      if (!sameShape) continue;
      const occupied = this.pieces.some(
        (candidate) =>
          candidate.id !== piece.id &&
          candidate.placed &&
          distance(candidate.x, candidate.y, other.solution.x, other.solution.y) < 2,
      );
      if (occupied) continue;
      if (matchesSolution(piece, other.solution)) {
        this.snapTo(piece, other.solution.x, other.solution.y, normRot(other.solution.rot), other.solution.flip);
        return true;
      }
    }
    piece.placed = false;
    return false;
  }

  private snapTo(piece: PieceState, x: number, y: number, rot: number, flip: boolean): void {
    piece.x = x;
    piece.y = y;
    piece.rot = rot;
    piece.flip = flip;
    piece.placed = true;
    piece.inTray = false;
  }

  private checkWin(): boolean {
    if (!this.pieces.every((piece) => !piece.inTray)) return false;
    const polys = this.pieces.map((piece) => transformPoly(piece.shape, piece));
    for (let i = 0; i < polys.length; i += 1) {
      for (let j = i + 1; j < polys.length; j += 1) {
        const a = polys[i];
        const b = polys[j];
        if (a && b && polysOverlap(a, b)) return false;
      }
    }
    return rasterCheck(this.level.silhouette, polys).ok;
  }

  private finish(forcedCheat: boolean): void {
    if (this.solved) return;
    this.solved = true;
    this.cheated = this.cheated || forcedCheat;
    this.finalScore = Math.max(
      100,
      5000 - this.timeSec * 5 - this.moves * 10 - this.hintsUsed * 100,
    );
    const previousBest = this.progress.bestScore;
    let best = false;
    if (!this.cheated) {
      this.progress.solved[String(this.levelIndex)] = true;
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(MAX_LEVEL, this.levelIndex + 1),
      );
      best = this.finalScore > previousBest;
      if (best) this.progress.bestScore = this.finalScore;
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      moves: this.moves,
      timeSec: this.timeSec,
      score: this.finalScore,
      best,
      cheated: this.cheated,
    });
  }
}

/** Deterministic tray order so every piece is reachable without overlaps. */
function shuffledSlots(level: TangramLevel): number[] {
  const slots = level.pieces.map((_, index) => index);
  let seed = 0;
  for (const char of `${level.name}:${level.pack}`) seed = (seed + char.charCodeAt(0)) % 100000;
  for (let i = slots.length - 1; i > 0; i -= 1) {
    const j = (seed * (i + 7) * 13) % (i + 1);
    const a = slots[i];
    const b = slots[j];
    if (a === undefined || b === undefined) continue;
    slots[i] = b;
    slots[j] = a;
  }
  return slots;
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, solved: {}, hintUsed: {}, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const solved: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(raw.solved ?? {})) {
      if (value) solved[key] = true;
    }
    const hintUsed: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.hintUsed ?? {})) {
      hintUsed[key] = Math.max(0, Math.floor(Number(value) || 0));
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      solved,
      hintUsed,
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
