/*
 * Pure Knife Throw rules and level helpers. No Phaser, no DOM: shared by the
 * scene, the session, the campaign validator and the unit tests. Ported from
 * Gaming/knife-throw.js.
 */

export const BOARD_WIDTH = 420;
export const BOARD_HEIGHT = 500;

/** Centre of the spinning log on the virtual board. */
export const CENTER_X = 210;
export const CENTER_Y = 180;
export const LOG_RADIUS = 88;
/** A knife tip sinks a little into the log's outer circle. */
export const TIP_DEPTH = LOG_RADIUS - 6;
export const KNIFE_LENGTH = 72;
/** Knife flight time in seconds (legacy FLY_S). */
export const FLY_SECONDS = 0.14;
export const THROW_Y = 420;
export const LAND_Y = CENTER_Y + TIP_DEPTH;

/** Minimum angle between two blades, in degrees. */
export const MIN_GAP = 17;
/** Extra clearance used by the auto-aim cheat (legacy MIN_GAP + 4). */
export const AIM_GAP = MIN_GAP + 4;
export const LIVES = 3;
/** Legacy slow-motion cheat factor. */
export const SLOW_FACTOR = 0.45;
/** Ambient log spin while a run is over, degrees per second. */
export const AMBIENT_SPEED = 26;

export type Direction = 1 | -1;

/** Level payload. Plain serialisable data only. */
export interface KnifeThrowLevelData {
  /** Knives the player must land to clear the level. */
  need: number;
  /** Knives already stuck in the log when the level starts. */
  pre: number;
  /** Log spin speed in degrees per second. */
  speed: number;
  /** Spin direction: 1 clockwise, -1 counter-clockwise. */
  dir: Direction;
  /** Legacy target counter (always equal to need). */
  target: number;
  /** True for generated levels 101+. */
  endless?: boolean;
  /** True when a legacy level needed a solver-proven fairness repair. */
  adjusted?: boolean;
}

export interface StuckKnife {
  /** Disc-local angle in degrees (0 = right, 90 = bottom). */
  a: number;
  /** 0 = a player knife, -1 = a pre-placed obstacle. */
  owner: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Wraps an angle into 0..360. */
export function norm(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

/** Shortest distance between two angles, in degrees. */
export function angleDist(a: number, b: number): number {
  const distance = Math.abs(norm(a - b));
  return distance > 180 ? 360 - distance : distance;
}

/** True when a blade at `angle` keeps `minGap` from every stuck blade. */
export function canStick(angle: number, angles: readonly number[], minGap = MIN_GAP): boolean {
  for (const stuck of angles) if (angleDist(angle, stuck) < minGap) return false;
  return true;
}

/** Widest free arc between stuck blades (legacy largestGap). */
export function largestGap(angles: readonly number[]): { center: number; size: number } | null {
  if (angles.length === 0) return null;
  const sorted = angles.map(norm).sort((a, b) => a - b);
  let best = { center: 0, size: 0 };
  for (let index = 0; index < sorted.length; index += 1) {
    const start = sorted[index] ?? 0;
    const end = index + 1 < sorted.length ? (sorted[index + 1] ?? 0) : (sorted[0] ?? 0) + 360;
    const size = sorted.length === 1 ? 360 : end - start;
    if (size > best.size) best = { center: norm(start + size / 2), size };
  }
  return best;
}

/**
 * Disc-local angle where a knife thrown right now would stick: the throw line
 * is the bottom of the log (screen angle 90) and the log has rotated by `rot`.
 */
export function landingAngle(rot: number): number {
  return norm(90 - rot);
}

/** Landing angle after the flight time, used by the auto-aim cheat. */
export function predictedLandingAngle(
  rot: number,
  speed: number,
  dir: Direction,
  ahead = FLY_SECONDS,
): number {
  return norm(90 - (rot + dir * speed * ahead));
}

/** Deterministic 32-bit hash for endless levels 101+ (legacy levelSeed). */
export function levelSeed(level: number): number {
  let x = (level | 0) ^ 0x6d2b79f5;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) || 1;
}

/** Deterministic linear congruential generator (legacy seededRng). */
export function seededRng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Disc-local angles of the obstacles a level starts with. Levels 1-100 use a
 * fixed offset per level; endless levels mix in the level seed.
 */
export function preplacedAngles(index: number, level: KnifeThrowLevelData): number[] {
  const count = level.pre;
  if (count <= 0) return [];
  const offset = norm(index * 53 + (level.endless ? levelSeed(index) % 360 : 0));
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) out.push(norm(offset + (i * 360) / count));
  return out;
}

/**
 * Exact number of blades that can still be added without moving the stuck
 * ones. A gap of size G between two blades hosts m more blades iff
 * G >= (m + 1) * MIN_GAP, so each gap contributes floor(G / MIN_GAP) - 1.
 * With no blades at all the full circle fits floor(360 / MIN_GAP) blades.
 */
export function gapCapacity(angles: readonly number[]): number {
  if (angles.length === 0) return Math.floor(360 / MIN_GAP);
  const sorted = angles.map(norm).sort((a, b) => a - b);
  let total = 0;
  for (let index = 0; index < sorted.length; index += 1) {
    const start = sorted[index] ?? 0;
    const end = index + 1 < sorted.length ? (sorted[index + 1] ?? 0) : (sorted[0] ?? 0) + 360;
    total += Math.max(0, Math.floor((end - start + 1e-9) / MIN_GAP) - 1);
  }
  return total;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: KnifeThrowLevelData): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.need) || level.need < 1) {
    problems.push(`Knife target ${level.need} must be a positive integer.`);
  }
  if (!Number.isInteger(level.pre) || level.pre < 0) {
    problems.push(`Pre-placed knives ${level.pre} must be a non-negative integer.`);
  }
  if (!Number.isFinite(level.speed) || level.speed <= 0) {
    problems.push(`Spin speed ${level.speed} must be positive.`);
  }
  if (level.dir !== 1 && level.dir !== -1) {
    problems.push(`Spin direction ${level.dir} must be 1 or -1.`);
  }
  if (level.target !== level.need) {
    problems.push(`Target ${level.target} must equal the knife count ${level.need}.`);
  }
  if ((level.pre + level.need) * MIN_GAP >= 360) {
    problems.push(
      `${level.pre} obstacles + ${level.need} knives do not fit around the log at a ${MIN_GAP}° gap.`,
    );
  }
  return problems;
}

/**
 * Every level is fair when the log can still host `need` more blades: the
 * pre-placed obstacles are fixed, so count the room left between them. The log
 * keeps spinning, so any reachable angle eventually passes the throw line.
 */
export function isLevelSolvable(index: number, level: KnifeThrowLevelData): boolean {
  if (!Number.isInteger(level.need) || level.need < 1) return false;
  if (!Number.isInteger(level.pre) || level.pre < 0) return false;
  return gapCapacity(preplacedAngles(index, level)) >= level.need;
}

/** 1-10 difficulty curve: ten levels per band. */
export function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}
