/*
 * Block Shift play session: board state, move history, hint path, timer,
 * campaign progress and best scores. Rules stay in logic.ts; the scene only
 * renders this state and forwards input.
 */
import { type BlockShiftLevel, CAMPAIGN_LEVEL_COUNT, levelConfig } from "./levels";
import {
  type Anchor,
  type BlockShiftMode,
  type Board,
  type Move,
  type PieceDef,
  GOAL,
  GOAL2,
  allMoves,
  anchors,
  canStep,
  cloneBoard,
  defaultSelection,
  isWin,
  stepPiece,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.block-shift";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVEL_COUNT + 9999;

export interface BlockShiftResult {
  level: number;
  won: boolean;
  moves: number;
  par: number | null;
  limit: number;
  best: boolean;
  cheated: boolean;
  timeSec: number;
}

export interface BlockShiftEvents {
  onResult?: (result: BlockShiftResult) => void;
  onHud?: () => void;
  onToast?: (message: string) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, number>;
}

interface HistoryEntry {
  board: Board;
  path: Move[];
  moves: number;
}

export function formatTime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export class BlockShiftSession {
  levelIndex = 1;
  level: BlockShiftLevel = levelConfig(1);
  board: Board = cloneBoard(this.level.start);
  pieces: PieceDef[] = this.level.pieces.map((piece) => ({ ...piece }));
  byId: Record<string, PieceDef> = Object.fromEntries(this.pieces.map((piece) => [piece.id, piece]));
  moves = 0;
  winner: -1 | 0 | 1 = -1;
  path: Move[] = this.level.solution.map((move) => ({ ...move }));
  selected = defaultSelection(this.level.mode);
  limit = this.level.moveLimit;
  cheated = false;
  hintOn = false;
  ghostOn = false;

  private progress: Progress;
  private practice = false;
  private history: HistoryEntry[] = [];
  private startedAt: number;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private readonly events: BlockShiftEvents;
  private readonly now: () => number;

  constructor(events: BlockShiftEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.startedAt = this.now();
    // No HUD/result events here: the scene's session field is not assigned yet.
    this.load(Math.max(1, Math.min(this.progress.unlocked, CAMPAIGN_LEVEL_COUNT + 1)));
  }

  get mode(): BlockShiftMode {
    return this.level.mode;
  }

  get par(): number | null {
    return this.level.par;
  }

  get best(): number {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? 0;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get over(): boolean {
    return this.winner >= 0;
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  /** Loads a level and resets the run. Emits nothing so callers update the HUD once. */
  load(index: number): void {
    const next = Math.max(1, Math.floor(index));
    this.levelIndex = next;
    this.level = levelConfig(next);
    this.board = cloneBoard(this.level.start);
    this.pieces = this.level.pieces.map((piece) => ({ ...piece }));
    this.byId = Object.fromEntries(this.pieces.map((piece) => [piece.id, piece]));
    this.limit = this.level.moveLimit;
    this.moves = 0;
    this.winner = -1;
    this.path = this.level.solution.map((move) => ({ ...move }));
    this.selected = defaultSelection(this.level.mode);
    this.cheated = false;
    this.hintOn = false;
    this.ghostOn = false;
    this.history = [];
    this.startedAt = this.now();
    this.elapsedMs = 0;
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

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1));
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.load(index);
    this.practice = true;
  }

  /** Campaign levels are always reachable; endless levels need progress. */
  canNavigate(index: number): boolean {
    if (index < 1) return false;
    if (index <= CAMPAIGN_LEVEL_COUNT) return true;
    return index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    return true;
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

  select(id: string): boolean {
    if (this.over || !this.byId[id]) return false;
    this.selected = id;
    return true;
  }

  cycleSelection(): string {
    const ids = this.pieces.map((piece) => piece.id);
    const current = ids.indexOf(this.selected);
    for (let offset = 1; offset <= ids.length; offset += 1) {
      const id = ids[(current + offset) % ids.length];
      if (id) {
        this.selected = id;
        return id;
      }
    }
    return this.selected;
  }

  anchorTargets(): Anchor[] {
    return anchors(this.board, this.pieces, this.selected);
  }

  /** Slides the selected piece as far as the tapped anchor allows. */
  gotoAnchor(r: number, c: number): number {
    const at = this.board[this.selected];
    if (!at) return 0;
    const spot = anchors(this.board, this.pieces, this.selected).find(
      (entry) => entry.r === r && entry.c === c,
    );
    if (!spot) return 0;
    return this.applySteps(this.selected, spot.dr, spot.dc, Math.abs(spot.r - at.r) + Math.abs(spot.c - at.c));
  }

  moveSelected(dr: number, dc: number): number {
    return this.applySteps(this.selected, dr, dc, 1);
  }

  /** Applies up to `count` single-cell steps. Returns how many happened. */
  applySteps(id: string, dr: number, dc: number, count: number): number {
    if (this.over) return 0;
    let done = 0;
    for (let index = 0; index < count; index += 1) {
      if (!canStep(this.board, this.pieces, id, dr, dc)) break;
      this.history.push({
        board: cloneBoard(this.board),
        path: this.path.map((move) => ({ ...move })),
        moves: this.moves,
      });
      if (this.history.length > 400) this.history.shift();
      stepPiece(this.board, id, dr, dc);
      this.trackPath({ id, dr, dc });
      this.moves += 1;
      done += 1;
    }
    if (done === 0) return 0;
    if (isWin(this.board, this.level.mode)) {
      this.finish();
    } else if (this.moves >= this.limit || allMoves(this.board, this.pieces).length === 0) {
      this.lose();
    } else {
      this.events.onHud?.();
    }
    return done;
  }

  undo(): boolean {
    if (this.over) return false;
    const entry = this.history.pop();
    if (!entry) return false;
    this.board = entry.board;
    this.path = entry.path;
    this.moves = entry.moves;
    this.events.onHud?.();
    return true;
  }

  hintMove(): Move | null {
    const move = this.path[0];
    return move && canStep(this.board, this.pieces, move.id, move.dr, move.dc) ? move : null;
  }

  toggleHint(): boolean {
    this.cheated = true;
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  toggleGhost(): boolean {
    this.cheated = true;
    this.ghostOn = !this.ghostOn;
    this.events.onHud?.();
    return this.ghostOn;
  }

  /** Runs the next move of the known solution. */
  autoStep(): boolean {
    const hint = this.hintMove();
    if (!hint) return false;
    this.cheated = true;
    this.selected = hint.id;
    return this.applySteps(hint.id, hint.dr, hint.dc, 1) > 0;
  }

  addLimit(extra = 20): void {
    this.cheated = true;
    this.limit += extra;
    this.events.onHud?.();
  }

  /** Walks the stored solution to the exit; used by the solve cheat. */
  solveNow(): void {
    if (this.over) return;
    this.cheated = true;
    this.limit = Math.max(this.limit, this.moves + this.path.length + 1);
    let guard = 0;
    while (!isWin(this.board, this.level.mode) && guard < 500) {
      guard += 1;
      const hint = this.hintMove();
      if (!hint) break;
      this.applySteps(hint.id, hint.dr, hint.dc, 1);
      if (this.over && this.winner === 1) return;
    }
    if (isWin(this.board, this.level.mode)) return;
    // Last resort: snap the targets onto the exit.
    if (this.mode === "pro") {
      this.board.O1 = { ...GOAL };
      this.board.O2 = { ...GOAL2 };
    } else if (this.board.R) {
      this.board.R = { ...GOAL };
    }
    this.finish();
  }

  private trackPath(move: Move): void {
    const first = this.path[0];
    if (first && first.id === move.id && first.dr === move.dr && first.dc === move.dc) {
      this.path.shift();
    } else {
      this.path.unshift({ id: move.id, dr: -move.dr, dc: -move.dc });
    }
  }

  private finish(): void {
    this.winner = 1;
    const best = this.recordResult();
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won: true,
      moves: this.moves,
      par: this.par,
      limit: this.limit,
      best,
      cheated: this.cheated,
      timeSec: this.timeSec,
    });
  }

  private lose(): void {
    this.winner = 0;
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won: false,
      moves: this.moves,
      par: this.par,
      limit: this.limit,
      best: false,
      cheated: this.cheated,
      timeSec: this.timeSec,
    });
  }

  private recordResult(): boolean {
    if (this.cheated || this.practice) return false;
    const key = String(this.levelIndex);
    const previous = this.progress.bestByLevel[key] ?? 0;
    const best = previous === 0 || this.moves < previous;
    if (best) this.progress.bestByLevel[key] = this.moves;
    this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(this.levelIndex + 1, UNLOCKED_CAP));
    saveProgress(this.progress);
    return best;
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const level = Math.floor(Number(key));
      const moves = Math.floor(Number(value));
      if (level >= 1 && moves > 0) bestByLevel[level] = moves;
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestByLevel,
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
