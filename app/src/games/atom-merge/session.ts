import type { AtomMergeLevel } from "./levels";
import { levelConfig } from "./levels";
import {
  AGE_GATE,
  type Atom,
  ARENA,
  GRAVITY,
  MAX_ELEMENT,
  SUBSTEPS,
  clampAim,
  clampY,
  dangerPass,
  elementAt,
  isSettled,
  mergePass,
  queueElement,
  stepPhysics,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.atom-merge";
const SCHEMA = 1;

export type AtomMergePhase = "playing" | "won" | "lost";

export interface AtomMergeResult {
  level: number;
  won: boolean;
  score: number;
  bestEl: number;
  cheated: boolean;
}

export interface AtomMergeEvents {
  onEnd?: (result: AtomMergeResult) => void;
  onHud?: () => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  best: Record<string, number>;
}

/**
 * One Atom Merge run: atoms, physics resolution, merges, score, campaign
 * progress and the legacy cheat switches. The Phaser scene only renders it.
 */
export class AtomMergeSession {
  levelIndex = 1;
  level: AtomMergeLevel;
  atoms: Atom[] = [];
  score = 0;
  /** Highest element reached in this run, -1 before the first drop. */
  bestEl = -1;
  phase: AtomMergePhase = "playing";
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
  private readonly events: AtomMergeEvents;

  constructor(events: AtomMergeEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get goalEl(): number {
    return this.level.goalEl;
  }

  get endless(): boolean {
    return this.level.endless === true;
  }

  get playing(): boolean {
    return this.phase === "playing";
  }

  get currentEl(): number {
    return this.override ?? queueElement(this.level.queue, this.seq);
  }

  get nextEl(): number {
    return queueElement(this.level.queue, this.seq + 1);
  }

  get bestScore(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.atoms = [];
    this.nextId = 1;
    for (const entry of this.level.start) {
      const el = Math.max(0, Math.min(MAX_ELEMENT, Math.trunc(entry.el)));
      const radius = elementAt(el).radius;
      this.atoms.push({
        id: this.nextId,
        el,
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
    this.bestEl = -1;
    this.phase = "playing";
    this.resolving = false;
    this.override = null;
    this.lowGrav = false;
    this.shield = false;
    this.cheated = false;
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

  next(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Drops the current element at design-space x. */
  dropAt(x: number): boolean {
    if (!this.playing || this.resolving) return false;
    const el = this.currentEl;
    const radius = elementAt(el).radius;
    this.atoms.push({
      id: this.nextId,
      el,
      x: clampAim(x, radius),
      y: ARENA.dropY,
      vx: 0,
      vy: 60,
      age: 0,
      aboveT: 0,
      pop: false,
    });
    this.nextId += 1;
    if (el > this.bestEl) this.bestEl = el;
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
      stepPhysics(this.atoms, dt / SUBSTEPS, gravity);
    }

    const outcome = mergePass(this.atoms, this.nextId);
    this.atoms = outcome.atoms;
    this.nextId = outcome.nextId;
    this.score += outcome.scoreGain;
    for (const el of outcome.produced) {
      if (el > this.bestEl) this.bestEl = el;
      if (!this.pendingWin && el >= this.level.goalEl) {
        this.pendingWin = true;
        this.pendingAt = this.resolveT;
      }
    }

    if (dangerPass(this.atoms, dt, this.shield)) this.pendingLose = true;

    this.resolveT += dt;
    this.stableT = isSettled(this.atoms) ? this.stableT + dt : 0;
    const winShown = this.pendingWin && this.resolveT - this.pendingAt > 0.7;
    if (winShown || this.pendingLose || this.stableT > 0.3 || this.resolveT > 6) this.finishTurn();
  }

  /* ------------------------------ cheats ---------------------------------- */

  setOverride(el: number): void {
    if (!this.playing || !Number.isInteger(el) || el < 0 || el > MAX_ELEMENT) return;
    this.override = el;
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
    this.atoms = this.atoms.filter((atom) => atom.y - elementAt(atom.el).radius >= ARENA.dangerY);
    this.cheated = true;
    this.events.onHud?.();
  }

  clearArena(): void {
    this.atoms = [];
    this.cheated = true;
    this.events.onHud?.();
  }

  /** Hint: x of the highest same-element atom the next drop can merge with. */
  hintX(): number | null {
    if (!this.playing) return null;
    const el = this.currentEl;
    let best: Atom | null = null;
    for (const atom of this.atoms) {
      if (atom.el !== el || atom.age <= AGE_GATE) continue;
      if (!best || atom.y < best.y) best = atom;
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

  private result(): AtomMergeResult {
    return {
      level: this.levelIndex,
      won: this.phase === "won",
      score: this.score,
      bestEl: this.bestEl,
      cheated: this.cheated,
    };
  }

  private saveResult(won: boolean): void {
    if (!won) return;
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

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      if (typeof value === "number" && Number.isFinite(value)) best[key] = Math.max(0, Math.floor(value));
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
