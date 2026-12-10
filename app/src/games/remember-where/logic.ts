/*
 * Pure remember-where rules: level shape, solvability checks, the endless
 * generator, scoring and seeded randomness. No Phaser, no DOM.
 */
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";

export const SHAPES = ["circle", "square", "triangle", "diamond", "hexagon", "ring"] as const;
export type ShapeId = (typeof SHAPES)[number];

const SHAPE_COLORS: readonly string[] = [
  "#f87171",
  "#fbbf24",
  "#34d399",
  "#38bdf8",
  "#a78bfa",
  "#f472b6",
];

export const PREDEFINED_LEVELS = 100;
export const START_LIVES = 3;
export const MAX_LIVES = 5;
export const PLACEMENT_POINTS = 10;
/** Fixed seed keeps generated levels 101+ identical between runs and clients. */
export const ENDLESS_SEED = 0x5eed2024;

export interface RememberObject {
  shape: ShapeId;
  cell: number;
}

/** Campaign payload: the legacy { grid, objects, tray } board plus the shared puzzle envelope. */
export interface RememberWhereLevelData extends PuzzleLevelData {
  grid: number;
  objects: RememberObject[];
  tray: ShapeId[];
}

export interface RoundObject {
  id: ShapeId;
  shape: ShapeId;
  color: string;
  cell: number;
}

/** A normalized, ready-to-play round. */
export interface RememberRound {
  grid: number;
  k: number;
  objects: RoundObject[];
  tray: ShapeId[];
  levelNum: number;
  isEndless: boolean;
}

/** Minimal board description accepted by the validator and generator. */
export interface SolvableShape {
  grid: number;
  objects: readonly { shape: string; cell: number }[];
  tray: readonly string[];
}

export function isShapeId(value: string): value is ShapeId {
  return (SHAPES as readonly string[]).includes(value);
}

export function shapeColor(shape: ShapeId): string {
  const index = SHAPES.indexOf(shape);
  return SHAPE_COLORS[index] ?? "#f87171";
}

/** 2s + 0.4s per shape, straight from the legacy memorize timer. */
export function memorizeMs(k: number): number {
  return 2000 + 400 * Math.max(0, k);
}

/** Small deterministic PRNG (mulberry32), same algorithm as the legacy game. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const current = result[i];
    const target = result[j];
    if (current === undefined || target === undefined) continue;
    result[i] = target;
    result[j] = current;
  }
  return result;
}

/*
 * Legacy validator: every shape unique, every cell unique and inside the
 * grid, and the tray is a permutation of the object ids. Unique shapes mean
 * one shape-to-cell mapping, so every accepted level has exactly one solution.
 */
export function isSolvable(level: SolvableShape): boolean {
  const { grid, objects, tray } = level;
  if (!Number.isInteger(grid) || grid < 2 || grid > 8) return false;
  const cellCount = grid * grid;
  if (objects.length < 1 || objects.length > Math.min(cellCount, SHAPES.length)) return false;
  if (tray.length !== objects.length) return false;

  const cells = new Set<number>();
  const shapes = new Set<string>();
  for (const object of objects) {
    if (!isShapeId(object.shape)) return false;
    if (!Number.isInteger(object.cell) || object.cell < 0 || object.cell >= cellCount) return false;
    if (cells.has(object.cell) || shapes.has(object.shape)) return false;
    cells.add(object.cell);
    shapes.add(object.shape);
  }

  const traySeen = new Set<string>();
  for (const id of tray) {
    if (!shapes.has(id) || traySeen.has(id)) return false;
    traySeen.add(id);
  }
  return true;
}

export function normalizeLevel(level: RememberWhereLevelData, levelNum: number): RememberRound {
  const objects: RoundObject[] = level.objects.map((object) => ({
    id: object.shape,
    shape: object.shape,
    color: shapeColor(object.shape),
    cell: object.cell,
  }));
  const ids = objects.map((object) => object.id);
  const tray = level.tray.length === objects.length ? [...level.tray] : [...ids].reverse();
  return {
    grid: level.grid,
    k: objects.length,
    objects,
    tray,
    levelNum,
    isEndless: levelNum > PREDEFINED_LEVELS,
  };
}

/* Endless generator for 101+: same tiers and attempt loop as the legacy game. */
export function generateEndlessLevel(levelNum: number, seed: number): RememberRound {
  const tier = Math.max(1, levelNum - PREDEFINED_LEVELS);
  const size = tier <= 30 ? 5 : 6;
  const k = Math.min(SHAPES.length, size * size);

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const random = mulberry32((seed + levelNum * 7919 + attempt * 0x9e3779b9) >>> 0);
    const cells = Array.from({ length: size * size }, (_, index) => index);
    for (let i = 0; i < k; i += 1) {
      const j = i + Math.floor(random() * (cells.length - i));
      const current = cells[i];
      const target = cells[j];
      if (current === undefined || target === undefined) continue;
      cells[i] = target;
      cells[j] = current;
    }

    const shapes = shuffle(SHAPES, random);
    const objects: RoundObject[] = shapes.slice(0, k).map((shape, position) => ({
      id: shape,
      shape,
      color: shapeColor(shape),
      cell: cells[position] ?? position,
    }));
    const tray = shuffle(
      objects.map((object) => object.id),
      random,
    );
    const round: RememberRound = { grid: size, k, objects, tray, levelNum, isEndless: true };
    if (isSolvable(round)) return round;
  }

  /* Deterministic fallback, mirroring the legacy one. */
  const objects: RoundObject[] = SHAPES.slice(0, k).map((shape, position) => ({
    id: shape,
    shape,
    color: shapeColor(shape),
    cell: position % (size * size),
  }));
  return {
    grid: size,
    k,
    objects,
    tray: objects.map((object) => object.id).reverse(),
    levelNum,
    isEndless: true,
  };
}

/** Fast-finish bonus: 10 points per shape minus 2 points per second spent. */
export function speedBonus(k: number, seconds: number): number {
  return Math.max(0, Math.ceil(PLACEMENT_POINTS * k - 2 * seconds));
}

/** Bot memory accuracy decays with the level, floored at 55% like the legacy AI. */
export function botAccuracy(level: number): number {
  return Math.max(0.55, 0.85 - 0.04 * (level - 1));
}

export function buildBotMemory(
  objects: readonly RoundObject[],
  accuracy: number,
  cellCount: number,
  random: () => number,
): Partial<Record<ShapeId, number>> {
  const memory: Partial<Record<ShapeId, number>> = {};
  for (const object of objects) {
    if (random() < accuracy) {
      memory[object.shape] = object.cell;
    } else {
      let cell = Math.floor(random() * cellCount);
      if (cell === object.cell) cell = (cell + 1) % cellCount;
      memory[object.shape] = cell;
    }
  }
  return memory;
}
