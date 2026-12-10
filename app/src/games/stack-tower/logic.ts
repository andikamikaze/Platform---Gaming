/*
 * Pure Stack Tower rules, timing and level helpers, ported from
 * Gaming/stack-tower.js. No Phaser, no DOM: shared by the scene, the level
 * campaign and the unit tests.
 *
 * Two seats alternate dropping a moving block onto a shared tower. The
 * overhang is cut away, a perfect drop keeps the width, and a drop with too
 * little overlap collapses the tower. The first seat to reach the target
 * height wins; a miss hands the win to the opponent.
 */
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";

export const VIEW_W = 340;
export const VIEW_H = 480;
export const BLOCK_H = 24;
export const PAD = 6;
export const VISIBLE_BLOCKS = 12;
export const CENTER_X = VIEW_W / 2;

export type Seat = 0 | 1;
export type SpawnSide = "L" | "R";
export type RandomFn = () => number;

export interface StackTowerLevel extends PuzzleLevelData {
  target: number;
  baseW: number;
  speed0: number;
  speedInc: number;
  speedMax: number;
  /** Perfect-drop tolerance in pixels. */
  tol: number;
  /** A drop with less overlap than this collapses the tower. */
  minW: number;
  /** Width restored on every third perfect drop in a row. */
  regen: number;
  /** Bot accuracy, 0-1. */
  botSkill: number;
  moveLimit: number | null;
  timeLimit: number | null;
  layout: "tower";
  /** Seeded RNG seed (campaign + endless generator). */
  seed: number;
  /** Simulated win rate from the legacy generator (fairness hint). */
  rate: number;
  endless?: boolean;
}

export interface Block {
  x: number;
  w: number;
  /** -1 for the base block, otherwise the seat that placed it. */
  by: -1 | Seat;
  perfect: boolean;
}

export interface Spawn {
  side: SpawnSide;
  w: number;
  speed: number;
}

export interface Landed {
  x: number;
  w: number;
  perfect: boolean;
}

export type DropEventType = "miss" | "cut" | "perfect";

/** What happened on the last drop; the scene turns this into animations. */
export interface DropEvent {
  type: DropEventType;
  /** The moving block's left edge at drop time. */
  x: number;
  w: number;
  /** The surviving part, null on a miss. */
  kept: { x: number; w: number } | null;
  /** Tower row of the event (0 = base). */
  row: number;
  by: Seat;
  /** Monotonic marker so the view can play each event once. */
  at: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Legacy mulberry32 seeded RNG. */
export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box-Muller normal sample (the legacy bot / simulator noise). */
export function gauss(random: RandomFn): number {
  let u = 0;
  let v = 0;
  while (!u) u = random();
  while (!v) v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Moving speed for the current tower height. */
export function speedAt(
  level: Pick<StackTowerLevel, "speed0" | "speedInc" | "speedMax">,
  drops: number,
): number {
  return Math.min(level.speedMax, level.speed0 + drops * level.speedInc);
}

/**
 * Resolves a drop against the block below: a perfectly aligned drop keeps the
 * previous block, otherwise only the overlapping part survives. Returns null
 * when the overlap is below minW (the tower collapses).
 */
export function resolveDrop(
  level: Pick<StackTowerLevel, "tol" | "minW">,
  prev: Pick<Block, "x" | "w">,
  x: number,
  w: number,
): Landed | null {
  if (
    Math.abs(prev.x - x) <= level.tol &&
    Math.abs(prev.x + prev.w - (x + w)) <= Math.max(level.tol * 2, 10)
  ) {
    return { x: prev.x, w: prev.w, perfect: true };
  }
  const left = Math.max(x, prev.x);
  const right = Math.min(x + w, prev.x + prev.w);
  if (right - left < level.minW) return null;
  return { x: left, w: right - left, perfect: false };
}

/**
 * Deterministic triangle-wave position of the moving block, based on elapsed
 * time. Every client computes the same position from the same turn data.
 */
export function movingX(
  spawn: Pick<Spawn, "w" | "speed" | "side">,
  turnStartedAt: number,
  now: number,
  factor = 1,
): number {
  const minX = PAD;
  const maxX = VIEW_W - PAD - spawn.w;
  const range = Math.max(1, maxX - minX);
  const t = Math.max(0, (now - turnStartedAt) / 1000) * spawn.speed * factor;
  const m = t % (2 * range);
  const offset = m <= range ? m : 2 * range - m;
  return spawn.side === "L" ? minX + offset : maxX - offset;
}

/**
 * Legacy fairness simulation: a bot-like player with Gaussian aim noise tries
 * to complete the level. Used by the endless generator to reject unfair levels.
 */
export function simulateWinRate(level: StackTowerLevel): number {
  const random = mulberry32((level.seed ^ 0x9e3779b9) >>> 0);
  const samples = 90;
  let wins = 0;
  for (let sample = 0; sample < samples; sample += 1) {
    let prev: Block = { x: CENTER_X - level.baseW / 2, w: level.baseW, by: -1, perfect: false };
    let streak = 0;
    let done = 0;
    for (let drop = 0; drop < level.target; drop += 1) {
      const speed = speedAt(level, drop);
      const x = prev.x + gauss(random) * (speed * 0.05 + 1.5);
      const landed = resolveDrop(level, prev, x, prev.w);
      if (!landed) break;
      if (landed.perfect) {
        streak += 1;
        if (level.regen > 0 && streak % 3 === 0 && landed.w < level.baseW) {
          const grow = Math.min(level.regen, level.baseW - landed.w);
          landed.x = clamp(landed.x - grow / 2, PAD, VIEW_W - PAD - landed.w - grow);
          landed.w += grow;
        }
      } else {
        streak = 0;
      }
      prev = { ...landed, by: -1, perfect: landed.perfect };
      done += 1;
    }
    if (done >= level.target) wins += 1;
  }
  return wins / samples;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: StackTowerLevel): string[] {
  const problems: string[] = [];
  const finite = (value: number): boolean => Number.isFinite(value);

  if (!Number.isInteger(level.target) || level.target < 1 || level.target > 60) {
    problems.push(`Target height ${level.target} must be an integer between 1 and 60.`);
  }
  if (!finite(level.baseW) || level.baseW <= 0 || level.baseW > VIEW_W - PAD * 2) {
    problems.push(`Base width ${level.baseW} is out of range.`);
  }
  if (!finite(level.speed0) || level.speed0 <= 0) problems.push("Start speed must be positive.");
  if (!finite(level.speedInc) || level.speedInc < 0) problems.push("Speed increment must not be negative.");
  if (!finite(level.speedMax) || level.speedMax < level.speed0) {
    problems.push("Max speed must be at least the start speed.");
  }
  if (!finite(level.tol) || level.tol <= 0 || level.tol > 40) {
    problems.push(`Tolerance ${level.tol} is out of range.`);
  }
  if (!finite(level.minW) || level.minW <= 0 || level.minW > level.baseW) {
    problems.push(`Minimum width ${level.minW} is out of range.`);
  }
  if (!finite(level.regen) || level.regen < 0) problems.push("Regen width must not be negative.");
  if (!finite(level.botSkill) || level.botSkill < 0 || level.botSkill > 1) {
    problems.push("Bot skill must be between 0 and 1.");
  }
  if (level.layout !== "tower") problems.push(`Unknown layout "${String(level.layout)}".`);
  if (!Number.isInteger(level.seed) || level.seed < 0) problems.push("Seed must be a 32-bit integer.");
  if (!finite(level.rate) || level.rate < 0 || level.rate > 1) {
    problems.push("Simulated win rate must be between 0 and 1.");
  }
  if (level.objective.type !== "target-score") {
    problems.push(`Objective must be target-score, got "${level.objective.type}".`);
  } else if (!(Number(level.objective.target) > 0)) {
    problems.push("Objective target must be positive.");
  }
  return problems;
}

/**
 * A level is solvable when perfect play can reach the target: every perfect
 * drop keeps the width, so the tower never collapses. Levels with invalid
 * geometry are not solvable.
 */
export function isLevelSolvable(level: StackTowerLevel): boolean {
  if (level.target < 1 || level.baseW <= 0 || level.minW <= 0) return false;
  if (level.baseW > VIEW_W - PAD * 2) return false;
  let prev: Block = { x: CENTER_X - level.baseW / 2, w: level.baseW, by: -1, perfect: false };
  for (let drop = 0; drop < level.target; drop += 1) {
    const landed = resolveDrop(level, prev, prev.x, prev.w);
    if (!landed || !landed.perfect) return false;
    prev = { ...landed, by: -1, perfect: true };
  }
  return true;
}
