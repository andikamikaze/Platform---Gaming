/*
 * Pure sliding-puzzle rules. No Phaser, no DOM: reused by the scene, the
 * level validator and unit tests.
 */
export type Tiles = number[];
export type Direction = "up" | "down" | "left" | "right";

export function solvedTiles(size: number): Tiles {
  const tiles: Tiles = [];
  for (let value = 1; value < size * size; value += 1) tiles.push(value);
  tiles.push(0);
  return tiles;
}

export function gapIndex(tiles: Tiles): number {
  return tiles.indexOf(0);
}

export function isSolved(tiles: Tiles): boolean {
  for (let index = 0; index < tiles.length - 1; index += 1) {
    if (tiles[index] !== index + 1) return false;
  }
  return tiles[tiles.length - 1] === 0;
}

export function neighbors(index: number, size: number): number[] {
  const row = Math.floor(index / size);
  const col = index % size;
  const result: number[] = [];
  if (row > 0) result.push(index - size);
  if (row < size - 1) result.push(index + size);
  if (col > 0) result.push(index - 1);
  if (col < size - 1) result.push(index + 1);
  return result;
}

/** Slides the tile at `index` into the gap when adjacent. Returns a new array. */
export function applyMove(tiles: Tiles, index: number, size: number): Tiles | null {
  const tile = tiles[index];
  if (tile === undefined || tile === 0) return null;
  const gap = gapIndex(tiles);
  const rowDelta = Math.floor(index / size) - Math.floor(gap / size);
  const colDelta = (index % size) - (gap % size);
  if (Math.abs(rowDelta) + Math.abs(colDelta) !== 1) return null;

  const next = tiles.slice();
  next[gap] = tile;
  next[index] = 0;
  return next;
}

/** Standard parity rule: every reachable board is solvable by construction. */
export function isSolvable(tiles: Tiles, size: number): boolean {
  const values = tiles.filter((tile) => tile !== 0);
  if (values.length !== size * size - 1) return false;
  if (new Set(values).size !== values.length) return false;
  if (values.some((tile) => !Number.isInteger(tile) || tile < 1 || tile > size * size - 1)) return false;

  let inversions = 0;
  for (let i = 0; i < values.length; i += 1) {
    for (let j = i + 1; j < values.length; j += 1) {
      if ((values[i] ?? 0) > (values[j] ?? 0)) inversions += 1;
    }
  }

  if (size % 2 === 1) return inversions % 2 === 0;
  const blankRowFromBottom = size - Math.floor(gapIndex(tiles) / size);
  return (inversions + blankRowFromBottom) % 2 === 1;
}

export function createSeededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic, always-solvable shuffle: random legal moves from solved. */
export function shuffleBoard(
  size: number,
  seed: number,
  steps = Math.max(150, size * size * 18),
): Tiles {
  const random = createSeededRandom(seed);
  let tiles = solvedTiles(size);
  let previous = -1;

  for (let step = 0; step < steps; step += 1) {
    const gap = gapIndex(tiles);
    const candidates = neighbors(gap, size);
    let pool = candidates.filter((index) => tiles[index] !== previous);
    if (pool.length === 0) pool = candidates;
    const pick = pool[Math.floor(random() * pool.length)];
    if (pick === undefined) continue;
    const value = tiles[pick];
    if (value === undefined) continue;
    tiles = tiles.slice();
    tiles[gap] = value;
    tiles[pick] = 0;
    previous = value;
  }

  return isSolved(tiles) ? shuffleBoard(size, seed + 1, steps) : tiles;
}

/**
 * Legacy direction semantics: "up" moves the tile BELOW the gap up.
 * Returns the moved tile value, or null.
 */
export function moveInDirection(tiles: Tiles, direction: Direction, size: number): number | null {
  const gap = gapIndex(tiles);
  const row = Math.floor(gap / size);
  const col = gap % size;
  let index = -1;
  if (direction === "up" && row < size - 1) index = gap + size;
  else if (direction === "down" && row > 0) index = gap - size;
  else if (direction === "left" && col < size - 1) index = gap + 1;
  else if (direction === "right" && col > 0) index = gap - 1;
  if (index < 0) return null;
  const value = tiles[index];
  if (value === undefined || !applyMove(tiles, index, size)) return null;
  return value;
}

/** First misplaced tile, used by the hint cheat. */
export function hintValue(tiles: Tiles): number | null {
  for (let index = 0; index < tiles.length - 1; index += 1) {
    const value = tiles[index];
    if (value !== undefined && value !== 0 && value !== index + 1) return value;
  }
  return null;
}
