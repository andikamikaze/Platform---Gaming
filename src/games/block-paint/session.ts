/*
 * Campaign state for Block Paint: puck, painted cells, moves, score and saved
 * progress. Rules live in logic.ts; this file is the play session around them.
 *
 * Progress lives in the gamespace.v2 namespace; legacy gamespace_* keys are
 * intentionally ignored.
 */
import type { Cell, Direction, RouteStep } from "./logic";
import { applySlide, bestMove, canPaint, paintedCount, solveRoute } from "./logic";
import { CAMPAIGN_LEVELS, type BlockPaintLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.block-paint";
const SCHEMA = 1;

export interface LevelBest {
  moves: number;
  score: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  best: Record<string, LevelBest>;
}

export type BlockPaintPhase = "playing" | "won" | "stuck";

export interface WinResult {
  level: number;
  won: boolean;
  moves: number;
  score: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface BlockPaintEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
}

export class BlockPaintSession {
  levelIndex = 1;
  level: BlockPaintLevel = levelConfig(1);
  start: Cell = { x: 0, y: 0 };
  puck: Cell = { x: 0, y: 0 };
  painted: number[] = [];
  moves = 0;
  phase: BlockPaintPhase = "playing";
  cheated = false;

  private progress: Progress;
  private practice = false;
  private readonly events: BlockPaintEvents;

  constructor(events: BlockPaintEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.load(this.progress.unlocked);
  }

  get over(): boolean {
    return this.phase !== "playing";
  }

  get paintedTotal(): number {
    return paintedCount(this.painted);
  }

  get score(): number {
    return Math.max(0, this.level.free * 100 - this.moves * 8);
  }

  get best(): LevelBest | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  /** Live state for hints, the route solver and the scene. */
  get state(): { board: BlockPaintLevel; puck: Cell; painted: readonly number[] } {
    return { board: this.level, puck: this.puck, painted: this.painted };
  }

  /** Starts a level; never emits events (safe from the constructor). */
  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.level = levelConfig(this.levelIndex);
    const start = {
      x: this.level.start % this.level.width,
      y: Math.floor(this.level.start / this.level.width),
    };
    this.start = start;
    this.puck = { ...start };
    this.painted = new Array<number>(this.level.width * this.level.height).fill(0);
    this.painted[this.level.start] = 1;
    this.moves = 0;
    this.phase = "playing";
    this.cheated = false;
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

  /** Skip cheat: move on without unlocking or saving anything. */
  skip(): void {
    this.load(this.levelIndex + 1);
  }

  /** Slides the puck; every crossed cell gets painted. */
  move(dir: Direction): boolean {
    if (this.phase !== "playing") return false;
    const applied = applySlide(this.state, dir);
    if (!applied) return false;
    this.puck = applied.state.puck;
    this.painted = [...applied.state.painted];
    this.moves += 1;
    this.checkEnd();
    return true;
  }

  /** First direction of a full solution route (hint), or null. */
  hint(): Direction | null {
    if (this.phase !== "playing") return null;
    const steps = this.route();
    if (steps && steps.length > 0) return steps[0]?.dir ?? null;
    return this.bestMove();
  }

  route(): RouteStep[] | null {
    if (this.phase !== "playing") return null;
    return solveRoute(this.state);
  }

  bestMove(): Direction | null {
    if (this.phase !== "playing") return null;
    return bestMove(this.state)?.dir ?? null;
  }

  /** Cheat: paint the first `count` still-open cells (reading order). */
  paintSome(count: number): number {
    if (this.phase !== "playing") return 0;
    let painted = 0;
    for (let index = 0; index < this.painted.length && painted < count; index += 1) {
      if (this.painted[index] !== 0) continue;
      if (this.isWall(index)) continue;
      this.painted[index] = 1;
      painted += 1;
    }
    if (painted > 0) this.cheated = true;
    this.checkEnd();
    return painted;
  }

  /** Cheat: paint every remaining cell and finish the level. */
  paintAll(): void {
    if (this.phase !== "playing") return;
    for (let index = 0; index < this.painted.length; index += 1) {
      if (this.painted[index] === 0 && !this.isWall(index)) this.painted[index] = 1;
    }
    this.cheated = true;
    this.finish(true);
  }

  private isWall(index: number): boolean {
    return this.level.walls.includes(index);
  }

  private checkEnd(): void {
    if (this.paintedTotal >= this.level.free) {
      this.finish(true);
    } else if (!canPaint(this.state)) {
      this.finish(false);
    }
  }

  private finish(won: boolean): void {
    this.phase = won ? "won" : "stuck";
    const score = this.score;
    const previous = this.best;
    const practice = this.practice;
    const best = won && !this.cheated && !practice && (!previous || score > previous.score);

    if (won && !practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (best) this.progress.best[String(this.levelIndex)] = { moves: this.moves, score };
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      won,
      moves: this.moves,
      score,
      best,
      cheated: this.cheated || practice,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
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
        score: Math.max(0, Math.floor(Number(value.score) || 0)),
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
