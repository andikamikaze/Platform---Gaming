/*
 * Pure Tap Match rules, greedy solver simulation and level generator, ported
 * from Gaming/tap-match.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */

export const SIZE = 8;
export const GROUP_MIN = 2;
export const DEFAULT_COLORS = 4;
export const DEFAULT_MOVES = 10;
export const DEFAULT_TARGET = 850;

export interface Tile {
  id: number;
  /** Color index, 0..colorCount-1. */
  k: number;
}

/** Row-major 8x8 grid; every cell is filled during play. */
export type Tiles = Tile[][];

/** [row, col]. */
export type Cell = readonly [number, number];

export interface BoardState {
  tiles: Tiles;
  /** mulberry32 state used for refills and shuffles. */
  rng: number;
  nextId: number;
}

export interface CollapseResult {
  state: BoardState;
  points: number;
}

/** mulberry32 step with explicit state, so levels can persist it. */
export function nextRandom(state: number): { value: number; state: number } {
  let a = state | 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: a };
}

export function randInt(state: number, n: number): { value: number; state: number } {
  const next = nextRandom(state);
  return { value: Math.floor(next.value * n), state: next.state };
}

/** Legacy scoring: n*10 plus a quadratic bonus for groups above two. */
export function groupPoints(n: number): number {
  const bonus = Math.max(0, n - GROUP_MIN);
  return n * 10 + bonus * bonus * 5;
}

export function tileAt(tiles: readonly (readonly Tile[])[], r: number, c: number): Tile | undefined {
  if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return undefined;
  return tiles[r]?.[c];
}

/** Flood-fills the 4-connected same-color group around (r, c). */
export function findGroup(tiles: readonly (readonly Tile[])[], r: number, c: number): Cell[] {
  const start = tileAt(tiles, r, c);
  if (!start) return [];
  const color = start.k;
  const seen = new Set<number>([r * SIZE + c]);
  const stack: Cell[] = [[r, c]];
  const out: Cell[] = [];
  while (stack.length > 0) {
    const cell = stack.pop();
    if (!cell) continue;
    out.push(cell);
    const [rr, cc] = cell;
    const neighbours: Cell[] = [
      [rr - 1, cc],
      [rr + 1, cc],
      [rr, cc - 1],
      [rr, cc + 1],
    ];
    for (const [nr, nc] of neighbours) {
      if (nr < 0 || nc < 0 || nr >= SIZE || nc >= SIZE) continue;
      const key = nr * SIZE + nc;
      if (seen.has(key)) continue;
      const tile = tileAt(tiles, nr, nc);
      if (!tile || tile.k !== color) continue;
      seen.add(key);
      stack.push([nr, nc]);
    }
  }
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return out;
}

/** Every tappable group, biggest first (legacy ordering). */
export function allGroups(tiles: readonly (readonly Tile[])[]): Cell[][] {
  const seen = new Set<number>();
  const groups: Cell[][] = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const key = r * SIZE + c;
      const tile = tileAt(tiles, r, c);
      if (seen.has(key) || !tile) continue;
      const group = findGroup(tiles, r, c);
      for (const [gr, gc] of group) seen.add(gr * SIZE + gc);
      if (group.length >= GROUP_MIN) groups.push(group);
    }
  }
  groups.sort((a, b) => b.length - a.length);
  return groups;
}

/** True when two neighbouring tiles share a color (the board is playable). */
export function hasMove(tiles: readonly (readonly Tile[])[]): boolean {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const tile = tileAt(tiles, r, c);
      if (!tile) continue;
      const down = tileAt(tiles, r + 1, c);
      const right = tileAt(tiles, r, c + 1);
      if (down && down.k === tile.k) return true;
      if (right && right.k === tile.k) return true;
    }
  }
  return false;
}

export function cloneTiles(tiles: readonly (readonly Tile[])[]): Tiles {
  return tiles.map((row) => row.map((tile) => ({ id: tile.id, k: tile.k })));
}

/**
 * Removes the group, lets the remaining tiles fall and refills from the top
 * with seeded tiles. Returns the new state and the legacy score for the group.
 */
export function collapse(state: BoardState, group: readonly Cell[], colorCount: number): CollapseResult {
  const tiles = cloneTiles(state.tiles);
  let rng = state.rng;
  let nextId = state.nextId;
  const gone = new Set(group.map(([r, c]) => r * SIZE + c));

  for (let c = 0; c < SIZE; c += 1) {
    let write = SIZE - 1;
    for (let r = SIZE - 1; r >= 0; r -= 1) {
      if (gone.has(r * SIZE + c)) continue;
      const source = tileAt(tiles, r, c);
      const target = tiles[write];
      if (!source || !target) continue;
      target[c] = source;
      write -= 1;
    }
    for (; write >= 0; write -= 1) {
      const draw = randInt(rng, colorCount);
      rng = draw.state;
      const row = tiles[write];
      if (row) row[c] = { id: nextId, k: draw.value };
      nextId += 1;
    }
  }

  return { state: { tiles, rng, nextId }, points: groupPoints(group.length) };
}

/** Shuffles existing tiles until a move exists (legacy reshuffle fallback). */
export function reshuffleBoard(state: BoardState, colorCount: number): BoardState {
  const tiles = cloneTiles(state.tiles);
  let rng = state.rng;
  const flat: Tile[] = [];
  for (const row of tiles) for (const tile of row) flat.push(tile);

  for (let tries = 0; tries < 60; tries += 1) {
    for (let i = flat.length - 1; i > 0; i -= 1) {
      const draw = randInt(rng, i + 1);
      rng = draw.state;
      const j = draw.value;
      const a = flat[i];
      const b = flat[j];
      if (a === undefined || b === undefined) continue;
      flat[i] = b;
      flat[j] = a;
    }
    let index = 0;
    for (let r = 0; r < SIZE; r += 1) {
      const row = tiles[r];
      if (!row) continue;
      for (let c = 0; c < SIZE; c += 1) {
        const tile = flat[index];
        index += 1;
        if (tile) row[c] = tile;
      }
    }
    if (hasMove(tiles)) return { tiles, rng, nextId: state.nextId };
  }

  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const draw = randInt(rng, colorCount);
      rng = draw.state;
      const tile = tileAt(tiles, r, c);
      if (tile) tile.k = draw.value;
    }
  }
  if (!hasMove(tiles)) {
    const first = tileAt(tiles, 0, 0);
    const second = tileAt(tiles, 0, 1);
    if (first && second) second.k = first.k;
  }
  return { tiles, rng, nextId: state.nextId };
}

/**
 * Greedy player simulation used as solvability evidence: always clears the
 * biggest group. Deterministic for a given state.
 */
export function simulateGreedy(state: BoardState, moves: number, colorCount: number): number {
  let current: BoardState = { tiles: cloneTiles(state.tiles), rng: state.rng, nextId: state.nextId };
  let total = 0;
  for (let step = 0; step < moves; step += 1) {
    let groups = allGroups(current.tiles);
    if (groups.length === 0) {
      current = reshuffleBoard(current, colorCount);
      groups = allGroups(current.tiles);
    }
    const group = groups[0];
    if (!group) break;
    const result = collapse(current, group, colorCount);
    total += result.points;
    current = result.state;
  }
  return total;
}

export function boardFromFlat(flat: readonly number[], rng: number, nextId = SIZE * SIZE + 1): BoardState {
  let id = 1;
  const tiles: Tiles = [];
  for (let r = 0; r < SIZE; r += 1) {
    const row: Tile[] = [];
    for (let c = 0; c < SIZE; c += 1) {
      row.push({ id, k: flat[r * SIZE + c] ?? 0 });
      id += 1;
    }
    tiles.push(row);
  }
  return { tiles, rng: rng >>> 0, nextId };
}

export function flattenTiles(tiles: readonly (readonly Tile[])[]): number[] {
  const flat: number[] = [];
  for (const row of tiles) for (const tile of row) flat.push(tile.k);
  return flat;
}

function randomBoard(seed: number, colorCount: number): BoardState {
  let rng = seed >>> 0;
  let nextId = 1;
  const tiles: Tiles = [];
  for (let r = 0; r < SIZE; r += 1) {
    const row: Tile[] = [];
    for (let c = 0; c < SIZE; c += 1) {
      const draw = randInt(rng, colorCount);
      rng = draw.state;
      row.push({ id: nextId, k: draw.value });
      nextId += 1;
    }
    tiles.push(row);
  }
  return { tiles, rng, nextId };
}

function ensureMove(tiles: Tiles): void {
  if (hasMove(tiles)) return;
  const first = tiles[0]?.[0];
  const second = tiles[0]?.[1];
  if (first && second) second.k = first.k;
}

export interface GenerateOptions {
  colors?: number;
  moves?: number;
  target?: number;
}

export interface GeneratedLevel {
  /** Row-major 8x8 colors. */
  board: number[];
  colors: number;
  moves: number;
  target: number;
  /** RNG state used to continue refills during play. */
  seed: number;
  nextId: number;
  /** Score the greedy simulation reached (solvability evidence). */
  potential: number;
}

/**
 * Legacy verified generator: deterministic seeded boards, accepted only when
 * the greedy simulation reaches the target. The best attempt is kept and its
 * target lowered when nothing reaches it.
 */
export function generateLevel(seed: number, options: GenerateOptions = {}): GeneratedLevel {
  const colorCount = options.colors ?? DEFAULT_COLORS;
  const movesEach = options.moves ?? DEFAULT_MOVES;
  const targetScore = options.target ?? DEFAULT_TARGET;
  const candidates: GeneratedLevel[] = [];

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const attemptSeed = (seed + attempt * 0x9e3779b1) >>> 0;
    const state = randomBoard(attemptSeed, colorCount);
    ensureMove(state.tiles);
    const potential = simulateGreedy(state, movesEach, colorCount);
    const candidate: GeneratedLevel = {
      board: flattenTiles(state.tiles),
      colors: colorCount,
      moves: movesEach,
      target: targetScore,
      seed: state.rng,
      nextId: state.nextId,
      potential,
    };
    candidates.push(candidate);
    if (potential >= targetScore) return candidate;
  }

  const best = candidates.reduce((a, b) => (b.potential > a.potential ? b : a));
  if (best.potential < targetScore) best.target = Math.max(100, Math.floor((best.potential * 0.9) / 10) * 10);
  return best;
}

/** Bot pick: usually the biggest group, sometimes a random one (legacy 65%). */
export function chooseBotTap(
  tiles: readonly (readonly Tile[])[],
  rng: number,
): { cell: Cell; rng: number } | null {
  const groups = allGroups(tiles);
  if (groups.length === 0) return null;
  const roll = randInt(rng, 100);
  let state = roll.state;
  const group = roll.value < 65 ? groups[0] : groups[Math.floor((roll.value / 100) * groups.length)];
  if (!group) return null;
  const pick = randInt(state, group.length);
  state = pick.state;
  const cell = group[pick.value];
  if (!cell) return null;
  return { cell, rng: state };
}
