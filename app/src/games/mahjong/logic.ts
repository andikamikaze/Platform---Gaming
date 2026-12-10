/*
 * Pure Mahjong Solitaire rules, solvability search and dealing, ported from
 * Gaming/mahjong.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 *
 * Positions live on a half-unit grid: one tile occupies 2x2 units, so every
 * col/row is an even number. A tile is free when nothing on a higher layer
 * overlaps it and at least one of its left/right neighbours is open.
 */

export const MAX_SYMBOLS = 18;

export interface MahjongPosition {
  col: number;
  row: number;
  layer: number;
}

export interface MahjongTile extends MahjongPosition {
  id: string;
  sym: number;
}

/** Indexes into a tile list. */
export type Pair = [number, number];

/** Same rule as the legacy isFree(). Works on positions or full tiles. */
export function isFree(tiles: readonly MahjongPosition[], index: number): boolean {
  const tile = tiles[index];
  if (!tile) return false;
  let left = false;
  let right = false;
  for (let other = 0; other < tiles.length; other += 1) {
    if (other === index) continue;
    const neighbour = tiles[other];
    if (!neighbour) continue;
    const rowDelta = Math.abs(neighbour.row - tile.row);
    if (neighbour.layer > tile.layer && rowDelta < 2 && Math.abs(neighbour.col - tile.col) < 2) {
      return false;
    }
    if (neighbour.layer === tile.layer && rowDelta < 2) {
      if (neighbour.col === tile.col - 2) left = true;
      else if (neighbour.col === tile.col + 2) right = true;
    }
  }
  return !(left && right);
}

export function freeIndexes(tiles: readonly MahjongPosition[]): number[] {
  const out: number[] = [];
  for (let index = 0; index < tiles.length; index += 1) {
    if (isFree(tiles, index)) out.push(index);
  }
  return out;
}

/** Every removable matching pair on the current board. */
export function allPairs(tiles: readonly MahjongTile[]): Pair[] {
  const free = freeIndexes(tiles);
  const out: Pair[] = [];
  for (let x = 0; x < free.length; x += 1) {
    for (let y = x + 1; y < free.length; y += 1) {
      const a = free[x];
      const b = free[y];
      if (a === undefined || b === undefined) continue;
      if (tiles[a]?.sym === tiles[b]?.sym) out.push([a, b]);
    }
  }
  return out;
}

export function findPair(tiles: readonly MahjongTile[]): Pair | null {
  return allPairs(tiles)[0] ?? null;
}

/** Face value of a symbol: dots 1-9 then bamboo 1-9. */
export function pairValue(sym: number): number {
  return (sym % 9) + 1;
}

export function symbolNumber(sym: number): number {
  return (sym % 9) + 1;
}

export function symbolKind(sym: number): "dot" | "bamboo" {
  return sym < 9 ? "dot" : "bamboo";
}

/* ------------------------------- seeded RNG ------------------------------- */

/** Legacy LCG used by the endless layout generator. */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export function shuffleWith<T>(items: readonly T[], random: () => number): T[] {
  const out = items.slice();
  for (let index = out.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const a = out[index];
    const b = out[swap];
    if (a === undefined || b === undefined) continue;
    out[index] = b;
    out[swap] = a;
  }
  return out;
}

/* ----------------------------- solvability -------------------------------- */

/**
 * Finds a pair-removal order that clears the layout, or null when the
 * geometry is a dead end. The optional RNG only varies which valid order is
 * found; the result is always checked by the search itself.
 */
export function findRemovalOrder(
  layout: readonly MahjongPosition[],
  random?: () => number,
): Pair[] | null {
  if (layout.length === 0 || layout.length % 2 !== 0) return null;
  const failed = new Set<string>();
  const order: Pair[] = [];

  const search = (alive: readonly number[]): boolean => {
    if (alive.length === 0) return true;
    const key = alive.join(",");
    if (failed.has(key)) return false;

    const positions = alive.map((index) => layout[index] as MahjongPosition);
    const free: number[] = [];
    for (let slot = 0; slot < positions.length; slot += 1) {
      if (isFree(positions, slot)) free.push(slot);
    }
    if (free.length < 2) {
      failed.add(key);
      return false;
    }

    const candidates: Pair[] = [];
    for (let a = 0; a < free.length; a += 1) {
      for (let b = a + 1; b < free.length; b += 1) {
        const first = free[a];
        const second = free[b];
        if (first !== undefined && second !== undefined) candidates.push([first, second]);
      }
    }
    const pool = random ? shuffleWith(candidates, random) : candidates;

    for (const [a, b] of pool) {
      const tileA = alive[a];
      const tileB = alive[b];
      if (tileA === undefined || tileB === undefined) continue;
      order.push([tileA, tileB]);
      const next = alive.filter((_, slot) => slot !== a && slot !== b);
      if (search(next)) return true;
      order.pop();
    }

    failed.add(key);
    return false;
  };

  return search(layout.map((_, index) => index)) ? order.slice() : null;
}

export function layoutIsSolvable(layout: readonly MahjongPosition[]): boolean {
  return findRemovalOrder(layout) !== null;
}

/**
 * Replays a solution against a dealt board: every pair must still be free
 * and matching when it is removed, and the board must end empty.
 */
export function verifySolution(tiles: readonly MahjongTile[], solution: readonly Pair[]): boolean {
  const current = tiles.map((tile) => ({ col: tile.col, row: tile.row, layer: tile.layer }));
  const alive = tiles.map((_, index) => index);

  for (const [a, b] of solution) {
    if (tiles[a]?.sym !== tiles[b]?.sym) return false;
    const slotA = alive.indexOf(a);
    const slotB = alive.indexOf(b);
    if (slotA < 0 || slotB < 0) return false;
    if (!isFree(current, slotA) || !isFree(current, slotB)) return false;
    const high = Math.max(slotA, slotB);
    const low = Math.min(slotA, slotB);
    current.splice(high, 1);
    current.splice(low, 1);
    alive.splice(high, 1);
    alive.splice(low, 1);
  }

  return current.length === 0;
}

/* -------------------------------- dealing --------------------------------- */

export interface MahjongDeal {
  tiles: MahjongTile[];
  solution: Pair[];
}

/** Shuffled symbol pool: 0..pairCount-1 wrapped around the 18 symbols. */
export function freshPool(random: () => number, pairCount: number): number[] {
  const pool: number[] = [];
  for (let index = 0; index < Math.max(1, Math.floor(pairCount)); index += 1) {
    pool.push(index % MAX_SYMBOLS);
  }
  return shuffleWith(pool, random);
}

/**
 * Reverse deal: find a removal order first, then hand each removed pair the
 * next symbol from the pool. The returned solution is therefore guaranteed.
 */
export function dealBoard(layout: readonly MahjongPosition[], seed: number): MahjongDeal | null {
  if (layout.length === 0 || layout.length % 2 !== 0) return null;
  const random = createSeededRandom(seed);
  const order = findRemovalOrder(layout, random);
  if (!order) return null;

  const pool = freshPool(random, layout.length / 2);
  const symbols = new Array<number>(layout.length).fill(-1);
  order.forEach(([a, b], step) => {
    const sym = pool[step] ?? 0;
    symbols[a] = sym;
    symbols[b] = sym;
  });

  const tiles = layout.map((position, index) => ({
    col: position.col,
    row: position.row,
    layer: position.layer,
    sym: symbols[index] ?? 0,
    id: `t${index}`,
  }));
  return { tiles, solution: order };
}

/** Re-deals the symbols of the remaining tiles without moving them. */
export function reshuffleTiles(tiles: readonly MahjongTile[], seed: number): MahjongTile[] | null {
  if (tiles.length < 2 || tiles.length % 2 !== 0) return null;
  const random = createSeededRandom(seed);
  const layout = tiles.map(({ col, row, layer }) => ({ col, row, layer }));
  const order = findRemovalOrder(layout, random);
  if (!order) return null;

  const counts = new Map<number, number>();
  for (const tile of tiles) counts.set(tile.sym, (counts.get(tile.sym) ?? 0) + 1);
  const pool: number[] = [];
  for (const [sym, count] of counts) {
    for (let pair = 0; pair < Math.floor(count / 2); pair += 1) pool.push(sym);
  }
  if (pool.length !== tiles.length / 2) return null;
  shuffleWith(pool, random);

  const symbols = new Array<number>(tiles.length).fill(-1);
  order.forEach(([a, b], step) => {
    const sym = pool[step] ?? 0;
    symbols[a] = sym;
    symbols[b] = sym;
  });
  return tiles.map((tile, index) => ({ ...tile, sym: symbols[index] ?? 0 }));
}

/** Flat fallback grid (legacy repack): 12 tiles per row, centred. */
export function repackLayout(count: number): MahjongPosition[] {
  const perRow = 12;
  const rows = Math.ceil(count / perRow);
  const out: MahjongPosition[] = [];
  for (let index = 0; index < count; index += 1) {
    const rowIndex = Math.floor(index / perRow);
    const colIndex = index % perRow;
    const rowWidth = Math.min(perRow, count - rowIndex * perRow);
    out.push({
      col: 10 - (rowWidth - 1) + 2 * colIndex,
      row: 4 - (rows - 1) + 2 * rowIndex,
      layer: 0,
    });
  }
  // Shift to the origin but keep the half-tile parity legacy repack produces.
  let minCol = Number.POSITIVE_INFINITY;
  let minRow = Number.POSITIVE_INFINITY;
  for (const position of out) {
    minCol = Math.min(minCol, position.col);
    minRow = Math.min(minRow, position.row);
  }
  return out.map((position) => ({
    col: position.col - minCol,
    row: position.row - minRow,
    layer: position.layer,
  }));
}

/** Shifts a layout so its top-left tile starts at (0,0). */
export function normalizePositions(positions: readonly MahjongPosition[]): MahjongPosition[] {
  if (positions.length === 0) return [];
  let minCol = Number.POSITIVE_INFINITY;
  let minRow = Number.POSITIVE_INFINITY;
  for (const position of positions) {
    if (position.col < minCol) minCol = position.col;
    if (position.row < minRow) minRow = position.row;
  }
  minCol = Math.floor(minCol / 2) * 2;
  minRow = Math.floor(minRow / 2) * 2;
  return positions.map((position) => ({
    col: position.col - minCol,
    row: position.row - minRow,
    layer: position.layer,
  }));
}

/* --------------------------------- hints ---------------------------------- */

/**
 * Hint pair, legacy priority: a pair that touches the selected tile first,
 * otherwise the highest-value pair.
 */
export function hintPair(tiles: readonly MahjongTile[], selectedId: string | null): Pair | null {
  const pairs = allPairs(tiles);
  if (pairs.length === 0) return null;
  if (selectedId !== null) {
    const selected = tiles.findIndex((tile) => tile.id === selectedId);
    const hit = pairs.find(([a, b]) => a === selected || b === selected);
    if (hit) return hit;
  }
  let best = pairs[0] ?? null;
  let bestValue = -1;
  for (const pair of pairs) {
    const tile = tiles[pair[0]];
    if (!tile) continue;
    const value = pairValue(tile.sym);
    if (value > bestValue) {
      bestValue = value;
      best = pair;
    }
  }
  return best;
}
