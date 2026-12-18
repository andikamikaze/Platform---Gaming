/*
 * Number Connect campaign state: board, round, score and progress. Rules live
 * in logic.ts; this file is the play session around them (no Phaser, no DOM).
 */
import {
  CAMPAIGN_LEVELS,
  type Cell,
  type Grid,
  type Pair,
  applyMerge,
  bestMove,
  generateBoard,
  hasAnyMove,
  makeRng,
} from "./logic";
import { type NumberConnectLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.number-connect";
const SCHEMA = 1;

export interface RoundResult {
  level: number;
  target: number;
  reason: "target" | "freeze";
  score: number;
  moves: number;
  best: boolean;
}

export interface NumberConnectEvents {
  onHud?: () => void;
  onRound?: (result: RoundResult) => void;
  onToast?: (message: string) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestScore: number;
}

/** Campaign state around one Number Connect run. */
export class NumberConnectSession {
  levelIndex = 1;
  level: NumberConnectLevel;
  grid: Grid = [];
  target = 0;
  round = 0;
  moves = 0;
  score = 0;
  status: "playing" | "round" = "playing";
  reason: "" | "target" | "freeze" = "";
  last: { r: number; c: number; seq: number } | null = null;

  private progress: Progress;
  private practice = false;
  private readonly events: NumberConnectEvents;

  constructor(events: NumberConnectEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get over(): boolean {
    return this.status === "round";
  }

  get bestScore(): number {
    return Math.max(this.progress.bestScore, this.score);
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  /** Loads a level and begins a fresh round. Never emits HUD events. */
  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.grid = this.level.grid.map((row) => [...row]);
    this.target = this.level.target;
    this.round += 1;
    this.moves = 0;
    this.status = "playing";
    this.reason = "";
    this.last = null;
    this.practice = false;
  }

  restart(): void {
    this.score = 0;
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.score = 0;
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  /** Skip cheat: move on without unlocking or saving the level. */
  skip(): void {
    this.start(this.levelIndex + 1);
  }

  /** Applies a valid chain. Returns true when the board changed. */
  merge(path: readonly Cell[]): boolean {
    if (this.status !== "playing") return false;
    const result = applyMerge(this.grid, path);
    if (!result.at) return false;
    this.grid = result.grid;
    this.score += result.gained;
    this.moves += 1;
    this.last = { r: result.at.r, c: result.at.c, seq: this.round * 1000 + this.moves };
    this.events.onHud?.();
    if (result.gained >= this.target) this.endRound("target");
    else if (!hasAnyMove(this.grid)) this.endRound("freeze");
    return true;
  }

  /** First move of a verified solution, used by the hint and best-move cheats. */
  hint(): Pair | null {
    if (this.status !== "playing") return null;
    const rng = makeRng(this.levelIndex * 7919 + this.moves + this.round);
    const move = bestMove(this.grid, this.target, rng);
    if (!move) return null;
    const [a, b] = move;
    if (!a || !b) return null;
    return { a, b, v: this.grid[a.r]?.[a.c] ?? 0 };
  }

  /** Cheat: plays the hinted pair. */
  playBest(): boolean {
    const pair = this.hint();
    if (!pair) return false;
    return this.merge([pair.a, pair.b]);
  }

  /** Cheat: doubles the tile under the cursor. */
  doubleAt(cell: Cell): boolean {
    if (this.status !== "playing") return false;
    const row = this.grid[cell.r];
    const value = row?.[cell.c];
    if (!row || value === undefined) return false;
    const next = value * 2;
    row[cell.c] = next;
    this.score += next;
    this.moves += 1;
    this.last = { r: cell.r, c: cell.c, seq: this.round * 1000 + this.moves };
    this.events.onHud?.();
    if (next >= this.target) this.endRound("target");
    else if (!hasAnyMove(this.grid)) this.endRound("freeze");
    return true;
  }

  /** Cheat: free score. */
  addScore(points = 500): void {
    if (this.status !== "playing") return;
    this.score += points;
    this.events.onHud?.();
  }

  /** Cheat: drops the target tile under the cursor and wins the round. */
  placeTarget(cell: Cell): boolean {
    if (this.status !== "playing") return false;
    const row = this.grid[cell.r];
    if (!row || row[cell.c] === undefined) return false;
    row[cell.c] = this.target;
    this.score += this.target;
    this.moves += 1;
    this.last = { r: cell.r, c: cell.c, seq: this.round * 1000 + this.moves };
    this.endRound("target");
    return true;
  }

  /** Cheat: replaces the board with a freshly generated solvable one. */
  reshuffle(): void {
    if (this.status !== "playing") return;
    const rng = makeRng(this.levelIndex * 104729 + this.round * 31 + this.moves);
    const generated = generateBoard(this.levelIndex, this.target, rng);
    this.grid = generated.grid;
    this.last = null;
    this.events.onHud?.();
  }

  private endRound(reason: "target" | "freeze"): void {
    this.status = "round";
    this.reason = reason;
    const previousBest = this.progress.bestScore;
    if (!this.practice) {
      if (reason === "target") {
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          Math.min(CAMPAIGN_LEVELS + 1, this.levelIndex + 1),
        );
      }
      this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onRound?.({
      level: this.levelIndex,
      target: this.target,
      reason,
      score: this.score,
      moves: this.moves,
      best: !this.practice && this.score > previousBest,
    });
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
