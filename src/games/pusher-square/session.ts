/*
 * Pusher Square campaign state: board, undo history, hints, cheats and
 * progress. Rules and the solver live in logic.ts; this file is the play
 * session around them.
 */
import {
  type BoardState,
  type Direction,
  type SokobanPush,
  cloneGrid,
  isWon,
  move,
  parseMap,
  solveLevel,
  starsForMoves,
} from "./logic";
import { CAMPAIGN_LEVELS, type PusherLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.pusher-square";
const SCHEMA = 1;

export interface LevelBest {
  moves: number;
  stars: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  best: Record<string, LevelBest>;
}

export interface WinResult {
  level: number;
  moves: number;
  par: number;
  stars: number;
  best: boolean;
  cheated: boolean;
}

export interface PusherEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
  onToast?: (message: string) => void;
}

interface HistoryEntry {
  state: BoardState;
  moves: number;
}

export function starsText(stars: number): string {
  const filled = Math.max(0, Math.min(3, Math.floor(stars)));
  return "★".repeat(filled) + "☆".repeat(3 - filled);
}

/** Level label used by the HUD: "12/100" inside the campaign, "101/∞" after. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}/∞` : `${index}/${CAMPAIGN_LEVELS}`;
}

export class PusherSession {
  levelIndex = 1;
  level: PusherLevel;
  state: BoardState;
  moves = 0;
  history: HistoryEntry[] = [];
  won = false;
  hintsUsed = 0;
  cheated = false;

  private progress: Progress;
  private readonly events: PusherEvents;

  constructor(events: PusherEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = Math.max(1, this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.state = parseMap(this.level.map);
  }

  get best(): LevelBest | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  get stars(): number {
    return this.best?.stars ?? 0;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  bestMovesFor(index: number): number | null {
    return this.progress.best[String(index)]?.moves ?? null;
  }

  starsFor(index: number): number {
    return this.progress.best[String(index)]?.stars ?? 0;
  }

  completedCount(): number {
    let count = 0;
    for (let index = 1; index <= CAMPAIGN_LEVELS; index += 1) {
      if (this.starsFor(index) > 0) count += 1;
    }
    return count;
  }

  load(index: number): void {
    const maxIndex = Math.max(CAMPAIGN_LEVELS, this.progress.unlocked);
    this.start(Math.max(1, Math.min(maxIndex, Math.floor(index))));
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.start(Math.max(1, Math.floor(index)));
    this.cheated = true;
  }

  restart(): void {
    this.start(this.levelIndex);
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

  private start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.state = parseMap(this.level.map);
    this.moves = 0;
    this.history = [];
    this.won = false;
    this.hintsUsed = 0;
    this.cheated = false;
  }

  move(direction: Direction): boolean {
    if (this.won) return false;
    const outcome = move(this.state, direction);
    if (!outcome.moved) return false;
    this.history.push({ state: this.state, moves: this.moves });
    this.state = outcome.state;
    this.moves += 1;
    if (isWon(this.state)) this.finish();
    else this.events.onHud?.();
    return true;
  }

  undo(): boolean {
    if (this.won) return false;
    const previous = this.history.pop();
    if (!previous) {
      this.events.onToast?.("Nothing to undo.");
      return false;
    }
    this.state = previous.state;
    this.moves = previous.moves;
    this.events.onHud?.();
    return true;
  }

  /** Solves the current board and returns the next push, for the hint action. */
  hint(): SokobanPush | null {
    if (this.won) return null;
    const result = solveLevel(this.state, 250_000);
    const first = result.path[0];
    if (!result.solved || !first) {
      this.events.onToast?.("No hint available from here.");
      return null;
    }
    this.hintsUsed += 1;
    return first;
  }

  unlockAll(): void {
    this.progress.unlocked = Math.max(this.progress.unlocked, CAMPAIGN_LEVELS);
    saveProgress(this.progress);
    this.events.onHud?.();
  }

  skip(): void {
    this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
    saveProgress(this.progress);
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Cheat: snap every block onto a target and complete the level. */
  solveCheat(): void {
    if (this.won) return;
    this.cheated = true;
    const grid = cloneGrid(this.state.grid);
    for (const row of grid) {
      for (const cell of row) cell.block = cell.target;
    }
    this.state = { ...this.state, grid };
    this.finish();
  }

  private finish(): void {
    if (this.won) return;
    this.won = true;
    const stars = starsForMoves(this.moves, this.level.par);
    const previous = this.best;
    const best = !this.cheated && (!previous || this.moves < previous.moves);

    if (!this.cheated) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.best[String(this.levelIndex)] = {
        moves: previous ? Math.min(previous.moves, this.moves) : this.moves,
        stars: Math.max(previous?.stars ?? 0, stars),
      };
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      moves: this.moves,
      par: this.level.par,
      stars,
      best,
      cheated: this.cheated,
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
    const best: Record<string, LevelBest> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      if (!value || typeof value !== "object") continue;
      best[key] = {
        moves: Math.max(0, Math.floor(Number(value.moves) || 0)),
        stars: Math.max(0, Math.min(3, Math.floor(Number(value.stars) || 0))),
      };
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
