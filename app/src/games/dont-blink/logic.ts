/*
 * Pure Dont Blink rules ported from Gaming/dont-blink.js. No Phaser, no DOM:
 * reused by the scene, the level validator and unit tests.
 *
 * One round shows a seeded grid during "watch", blinks, then changes exactly
 * one cell (color, shape or size). The player has to spot that cell.
 */

export const SHAPE_IDS = ["circle", "square", "triangle", "diamond", "star", "hexagon"] as const;
export type ShapeId = (typeof SHAPE_IDS)[number];

export const COLORS = ["#ef4444", "#f59e0b", "#34d399", "#38bdf8", "#a78bfa", "#f472b6"] as const;

export const CHANGE_KINDS = ["color", "shape", "size"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

/** Legacy constants from Gaming/dont-blink.js. */
export const LIVES = 3;
export const FIND_MS = 15_000;
export const BLINK_MS = 460;
export const CHANGE_MS = 150;
export const REVEAL_MS = 1250;
export const SLOW_FACTOR = 2.5;
export const AUTO_SPOT_MS = 350;

const DEFAULT_SHAPE: ShapeId = "circle";
const DEFAULT_COLOR = "#ef4444";

export interface DontBlinkCell {
  shape: ShapeId;
  color: string;
  big: boolean;
}

/** Everything needed to rebuild one deterministic round. */
export interface DontBlinkSpec {
  n: number;
  kind: ChangeKind;
  /** How long the grid is shown before the blink. */
  watchMs: number;
  /** How long the player has to spot the change. */
  findMs: number;
  seed: number;
}

export interface DontBlinkRound {
  n: number;
  kind: ChangeKind;
  /** The grid after the blink (one cell changed). */
  cells: DontBlinkCell[];
  /** The grid the player memorized; identical to cells except at the target. */
  watched: DontBlinkCell[];
  /** Index of the one cell that changes. */
  target: number;
  watchMs: number;
  findMs: number;
}

/** mulberry32 - the legacy seeded PRNG, ported verbatim. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(values: readonly T[], random: () => number, fallback: T): T {
  const value = values[Math.floor(random() * values.length) % values.length];
  return value ?? fallback;
}

export function isPaletteColor(color: string): boolean {
  return (COLORS as readonly string[]).includes(color);
}

export function isValidCell(cell: { shape: string; color: string; big: boolean }): boolean {
  return (
    (SHAPE_IDS as readonly string[]).includes(cell.shape) &&
    isPaletteColor(cell.color) &&
    typeof cell.big === "boolean"
  );
}

/**
 * Builds one round from a level spec. The RNG call order matches the legacy
 * game exactly, so every ported level renders the same grid as before.
 */
export function makeRound(spec: DontBlinkSpec, slow = false): DontBlinkRound {
  const random = mulberry32(spec.seed >>> 0);
  const n = Math.max(2, Math.floor(spec.n));
  const cells: DontBlinkCell[] = [];
  for (let index = 0; index < n * n; index += 1) {
    cells.push({
      shape: pick(SHAPE_IDS, random, DEFAULT_SHAPE),
      color: pick(COLORS, random, DEFAULT_COLOR),
      big: false,
    });
  }

  const target = Math.floor(random() * cells.length);
  const watched = cells.map((cell) => ({ ...cell }));
  const changed = cells[target];

  if (changed) {
    if (spec.kind === "color") {
      let color = pick(COLORS, random, DEFAULT_COLOR);
      while (color === changed.color) color = pick(COLORS, random, DEFAULT_COLOR);
      changed.color = color;
    } else if (spec.kind === "shape") {
      let shape = pick(SHAPE_IDS, random, DEFAULT_SHAPE);
      while (shape === changed.shape) shape = pick(SHAPE_IDS, random, DEFAULT_SHAPE);
      changed.shape = shape;
    } else {
      changed.big = true;
    }
  }

  return {
    n,
    kind: spec.kind,
    cells,
    watched,
    target,
    watchMs: Math.round(Math.max(900, spec.watchMs) * (slow ? SLOW_FACTOR : 1)),
    findMs: Math.max(1000, spec.findMs),
  };
}

/** Copy of the grid as it looked during the watch phase. */
export function beforeCells(round: DontBlinkRound): DontBlinkCell[] {
  return round.watched.map((cell) => ({ ...cell }));
}

/** Every cell index whose appearance differs between watch and find. */
export function changedIndices(round: DontBlinkRound): number[] {
  const changed: number[] = [];
  round.cells.forEach((cell, index) => {
    const old = round.watched[index];
    if (!old) return;
    if (old.shape !== cell.shape || old.color !== cell.color || old.big !== cell.big) changed.push(index);
  });
  return changed;
}

/**
 * Solvable = exactly one cell changed, it is the target, and the change
 * matches the declared kind (color, shape or a bigger shape).
 */
export function isSolvable(round: DontBlinkRound | null | undefined): boolean {
  if (!round || !Array.isArray(round.cells) || !Array.isArray(round.watched)) return false;
  if (round.cells.length !== round.n * round.n || round.watched.length !== round.cells.length) return false;
  if (!Number.isInteger(round.target) || round.target < 0 || round.target >= round.cells.length) return false;
  const changed = changedIndices(round);
  if (changed.length !== 1 || changed[0] !== round.target) return false;
  const after = round.cells[round.target];
  const before = round.watched[round.target];
  if (!after || !before) return false;
  if (round.kind === "color") {
    return after.color !== before.color && after.shape === before.shape && after.big === before.big;
  }
  if (round.kind === "shape") {
    return after.shape !== before.shape && after.color === before.color && after.big === before.big;
  }
  return after.big && !before.big && after.shape === before.shape && after.color === before.color;
}
