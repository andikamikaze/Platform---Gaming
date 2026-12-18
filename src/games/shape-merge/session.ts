import type { ShapeMergeLevel } from "./levels";
import { levelConfig } from "./levels";
import {
  AGE_GATE,
  type Piece,
  ARENA,
  GRAVITY,
  MAX_SHAPE,
  SUBSTEPS,
  clampAim,
  clampY,
  dangerPass,
  shapeAt,
  isSettled,
  mergePass,
  queueShape,
  stepPhysics,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.shape-merge";
/** Old atom-merge key, read once so the rebrand never wipes campaign progress. */
const LEGACY_STORAGE_KEY = "gamespace.v2.atom-merge";
const SCHEMA = 1;

export type ShapeMergePhase = "playing" | "won" | "lost";

export interface ShapeMergeResult {
  level: number;
  won: boolean;
  score: number;
  bestShape: number;
  cheated: boolean;
}

export interface ShapeMergeEvents {
  onEnd?: (result: ShapeMergeResult) => void;
  onHud?: () => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  best: Record<string, number>;
}

/**
 * One Shape Merge run: pieces, physics resolution, merges, score, campaign
 * progress and the legacy cheat switches. The Phaser scene only renders it.
 */
export class ShapeMergeSession {
  levelIndex = 1;
  level: ShapeMergeLevel;
  pieces: Piece[] = [];
  score = 0;
  /** Highest shape reached in this run, -1 before the first drop. */
  bestShape = -1;
  phase: ShapeMergePhase = "playing";
  resolving = false;
  override: number | null = null;
  lowGrav = false;
  shield = false;
  cheated = false;

  private seq = 0;
  private nextId = 1;
  private resolveT = 0;
  private stableT = 0;
  private pendingAt = 0;
  private pendingWin = false;
  private pendingLose = false;
  private progress: Progress;
  private practice = false;
  private readonly events: ShapeMergeEvents;

  constructor(events: ShapeMergeEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get goalShape(): number {
    return this.level.goalShape;
  }

  get endless(): boolean {
    return this.level.endless === true;
  }

  get playing(): boolean {
    return this.phase === "playing";
  }

  get currentShape(): number {
    return this.override ?? queueShape(this.level.queue, this.seq);
  }

  get nextShape(): number {
    return queueShape(this.level.queue, this.seq + 1);
  }

  get bestScore(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.pieces = [];
    this.nextId = 1;
    for (const entry of this.level.start) {
      const shape = Math.max(0, Math.min(MAX_SHAPE, Math.trunc(entry.shape)));
      const radius = shapeAt(shape).radius;
      this.pieces.push({
        id: this.nextId,
        shape,
        x: clampAim(Number(entry.x), radius),
        y: clampY(Number(entry.y), radius),
        vx: 0,
        vy: 0,
        age: 1,
        aboveT: 0,
        pop: false,
      });
      this.nextId += 1;
    }
    this.score = 0;
    this.bestShape = -1;
    this.phase = "playing";
    this.resolving = false;
    this.override = null;
    this.lowGrav = false;
    this.shield = false;
    this.cheated = false;
    this.practice = false;
    this.seq = 0;
    this.resolveT = 0;
    this.stableT = 0;
    this.pendingAt = 0;
    this.pendingWin = false;
    this.pendingLose = false;
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts a fresh run at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    try {
      globalThis.localStorage?.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      /* storage blocked: nothing to clear */
    }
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
    this.events.onHud?.();
  }

  /** Drops the current shape at design-space x. */
  dropAt(x: number): boolean {
    if (!this.playing || this.resolving) return false;
    const shape = this.currentShape;
    const radius = shapeAt(shape).radius;
    this.pieces.push({
      id: this.nextId,
      shape,
      x: clampAim(x, radius),
      y: ARENA.dropY,
      vx: 0,
      vy: 60,
      age: 0,
      aboveT: 0,
      pop: false,
    });
    this.nextId += 1;
    if (shape > this.bestShape) this.bestShape = shape;
    this.override = null;
    this.seq += 1;
    this.resolving = true;
    this.resolveT = 0;
    this.stableT = 0;
    this.pendingAt = 0;
    this.pendingWin = false;
    this.pendingLose = false;
    this.events.onHud?.();
    return true;
  }

  /** Advances one frame of the resolution simulation. */
  tick(dt: number): void {
    if (!this.playing || !this.resolving || !(dt > 0)) return;
    const gravity = GRAVITY * (this.lowGrav ? 0.35 : 1);
    for (let step = 0; step < SUBSTEPS; step += 1) {
      stepPhysics(this.pieces, dt / SUBSTEPS, gravity);
    }

    const outcome = mergePass(this.pieces, this.nextId);
    this.pieces = outcome.pieces;
    this.nextId = outcome.nextId;
    this.score += outcome.scoreGain;
    for (const shape of outcome.produced) {
      if (shape > this.bestShape) this.bestShape = shape;
      if (!this.pendingWin && shape >= this.level.goalShape) {
        this.pendingWin = true;
        this.pendingAt = this.resolveT;
      }
    }

    if (dangerPass(this.pieces, dt, this.shield)) this.pendingLose = true;

    this.resolveT += dt;
    this.stableT = isSettled(this.pieces) ? this.stableT + dt : 0;
    const winShown = this.pendingWin && this.resolveT - this.pendingAt > 0.7;
    if (winShown || this.pendingLose || this.stableT > 0.3 || this.resolveT > 6) this.finishTurn();
  }

  /* ------------------------------ cheats ---------------------------------- */

  setOverride(shape: number): void {
    if (!this.playing || !Number.isInteger(shape) || shape < 0 || shape > MAX_SHAPE) return;
    this.override = shape;
    this.cheated = true;
    this.events.onHud?.();
  }

  toggleLowGravity(): void {
    this.lowGrav = !this.lowGrav;
    this.cheated = true;
  }

  toggleShield(): void {
    this.shield = !this.shield;
    this.cheated = true;
  }

  clearAboveLine(): void {
    this.pieces = this.pieces.filter((piece) => piece.y - shapeAt(piece.shape).radius >= ARENA.dangerY);
    this.cheated = true;
    this.events.onHud?.();
  }

  clearArena(): void {
    this.pieces = [];
    this.cheated = true;
    this.events.onHud?.();
  }

  /** Hint: x of the highest same-shape piece the next drop can merge with. */
  hintX(): number | null {
    if (!this.playing) return null;
    const shape = this.currentShape;
    let best: Piece | null = null;
    for (const piece of this.pieces) {
      if (piece.shape !== shape || piece.age <= AGE_GATE) continue;
      if (!best || piece.y < best.y) best = piece;
    }
    return best ? best.x : null;
  }

  markHint(): void {
    this.cheated = true;
  }

  winNow(): void {
    if (!this.playing) return;
    this.phase = "won";
    this.resolving = false;
    this.cheated = true;
    this.saveResult(true);
    this.events.onHud?.();
    this.events.onEnd?.(this.result());
  }

  /* ------------------------------ internals -------------------------------- */

  private finishTurn(): void {
    this.resolving = false;
    if (this.pendingWin) {
      this.phase = "won";
    } else if (this.pendingLose) {
      this.phase = "lost";
    } else {
      this.events.onHud?.();
      return;
    }
    this.saveResult(this.phase === "won");
    this.events.onHud?.();
    this.events.onEnd?.(this.result());
  }

  private result(): ShapeMergeResult {
    return {
      level: this.levelIndex,
      won: this.phase === "won",
      score: this.score,
      bestShape: this.bestShape,
      cheated: this.cheated,
    };
  }

  private saveResult(won: boolean): void {
    if (!won || this.practice) return;
    this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
    if (!this.cheated) {
      const key = String(this.levelIndex);
      this.progress.best[key] = Math.max(this.progress.best[key] ?? 0, this.score);
    }
    saveProgress(this.progress);
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, best: {} };
}

function readProgress(key: string): Progress | null {
  try {
    const stored = globalThis.localStorage?.getItem(key);
    if (!stored) return null;
    const raw = JSON.parse(stored) as Partial<Progress>;
    if (raw.schema !== SCHEMA) return null;
    const best: Record<string, number> = {};
    for (const [level, value] of Object.entries(raw.best ?? {})) {
      if (typeof value === "number" && Number.isFinite(value)) best[level] = Math.max(0, Math.floor(value));
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      best,
    };
  } catch {
    return null;
  }
}

function loadProgress(): Progress {
  const current = readProgress(STORAGE_KEY);
  if (current) return current;
  const legacy = readProgress(LEGACY_STORAGE_KEY);
  if (!legacy) return freshProgress();
  saveProgress(legacy);
  return legacy;
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
