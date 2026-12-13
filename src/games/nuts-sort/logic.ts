/*
 * Pure Nuts Sort rules, solver and starting-board builder, ported from
 * Gaming/nuts-sort.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 *
 * A bolt holds up to CAP nuts. A move takes the TOP nut of one bolt and puts
 * it on any other bolt with free space (colors do not have to match). A level
 * is solved when every color sits gathered on one full bolt and the other
 * bolts are empty.
 */

export const CAP = 4;
export const MAX_COLORS = 16;

export interface NutColor {
  name: string;
  hex: string;
  sym: string;
}

/** Legacy 16-color palette with symbols for the colorblind mode. */
export const NUT_COLORS: readonly NutColor[] = [
  { name: "Red", hex: "#ef4444", sym: "●" },
  { name: "Orange", hex: "#f97316", sym: "▲" },
  { name: "Yellow", hex: "#facc15", sym: "■" },
  { name: "Lime", hex: "#84cc16", sym: "◆" },
  { name: "Green", hex: "#16a34a", sym: "★" },
  { name: "Teal", hex: "#0d9488", sym: "♥" },
  { name: "Cyan", hex: "#06b6d4", sym: "✚" },
  { name: "Blue", hex: "#3b82f6", sym: "◉" },
  { name: "Indigo", hex: "#4f46e5", sym: "◼" },
  { name: "Purple", hex: "#9333ea", sym: "✦" },
  { name: "Magenta", hex: "#d946ef", sym: "⬟" },
  { name: "Pink", hex: "#f472b6", sym: "◒" },
  { name: "Rose", hex: "#e11d48", sym: "⌗" },
  { name: "Brown", hex: "#92400e", sym: "☰" },
  { name: "Gray", hex: "#64748b", sym: "◐" },
  { name: "Navy", hex: "#1e293b", sym: "◗" },
];

export type Bolts = number[][];
/** [source bolt, destination bolt]. */
export type NutMove = readonly [source: number, target: number];

/** One handcrafted level definition (ported verbatim from the legacy file). */
export interface NutLevelSpec {
  id: number;
  name: string;
  colors: number;
  nutsPerColor: number;
  bolts: number;
  emptyBolts: number;
  moveLimit: number;
  timeLimitSec: number;
  seed: number;
  par: number;
}

export interface SolveOptions {
  nutsPerColor?: number;
  width?: number;
  maxDepth?: number;
}

/** Seeded RNG (mulberry32) so every starting layout is reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleInPlace<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = items[i];
    const b = items[j];
    if (a === undefined || b === undefined) continue;
    items[i] = b;
    items[j] = a;
  }
  return items;
}

export function cloneBolts(bolts: readonly (readonly number[])[]): Bolts {
  return bolts.map((bolt) => bolt.slice());
}

/** Canonical key: bolt order does not matter. */
export function stateKey(bolts: readonly (readonly number[])[]): string {
  return bolts
    .map((bolt) => bolt.join(","))
    .sort()
    .join("|");
}

export function isDoneBolt(bolt: readonly number[], per = CAP): boolean {
  const first = bolt[0];
  return bolt.length === per && first !== undefined && bolt.every((value) => value === first);
}

export function isSolved(bolts: readonly (readonly number[])[], per = CAP): boolean {
  const seen = new Set<number>();
  for (const bolt of bolts) {
    if (bolt.length === 0) continue;
    const first = bolt[0];
    if (first === undefined) continue;
    if (bolt.some((value) => value !== first)) return false;
    if (bolt.length !== per) return false;
    if (seen.has(first)) return false;
    seen.add(first);
  }
  return true;
}

export function legalMoves(bolts: readonly (readonly number[])[]): NutMove[] {
  const moves: NutMove[] = [];
  for (let source = 0; source < bolts.length; source += 1) {
    const src = bolts[source];
    if (!src || src.length === 0) continue;
    for (let target = 0; target < bolts.length; target += 1) {
      if (source === target) continue;
      const dst = bolts[target];
      if (!dst || dst.length >= CAP) continue;
      moves.push([source, target]);
    }
  }
  return moves;
}

export function hasLegalMove(bolts: readonly (readonly number[])[]): boolean {
  return legalMoves(bolts).length > 0;
}

/** Immutable move: the top nut travels from `source` to `target`. */
export function applyMove(bolts: Bolts, source: number, target: number): Bolts {
  const next = cloneBolts(bolts);
  const src = next[source];
  const dst = next[target];
  if (!src || !dst) return next;
  const value = src.pop();
  if (value !== undefined) dst.push(value);
  return next;
}

export function applySolution(bolts: Bolts, path: readonly NutMove[]): Bolts {
  let next = cloneBolts(bolts);
  for (const [source, target] of path) next = applyMove(next, source, target);
  return next;
}

/** Admissible heuristic: per color, missing nuts on its fullest bolt. */
function nutHeuristic(bolts: readonly (readonly number[])[], per: number): number {
  const colors = new Set<number>();
  for (const bolt of bolts) for (const value of bolt) colors.add(value);
  let total = 0;
  for (const color of colors) {
    let max = 0;
    for (const bolt of bolts) {
      let count = 0;
      for (const value of bolt) if (value === color) count += 1;
      if (count > max) max = count;
    }
    total += per - max;
  }
  return total;
}

/** Solver moves: never take apart a bolt that is already finished. */
function solverMoves(bolts: readonly (readonly number[])[], per: number): NutMove[] {
  const moves: NutMove[] = [];
  for (let source = 0; source < bolts.length; source += 1) {
    const src = bolts[source];
    if (!src || src.length === 0 || isDoneBolt(src, per)) continue;
    for (let target = 0; target < bolts.length; target += 1) {
      if (target === source) continue;
      const dst = bolts[target];
      if (!dst || dst.length >= CAP) continue;
      moves.push([source, target]);
    }
  }
  return moves;
}

interface SearchNode {
  bolts: Bolts;
  path: NutMove[];
}

interface ScoredNode extends SearchNode {
  score: number;
}

/**
 * Deterministic beam search with the admissible heuristic, ported from the
 * legacy solver. Returns a move list or null when the board is not solved
 * within the beam/depth budget.
 */
export function solve(start: readonly (readonly number[])[], options: SolveOptions = {}): NutMove[] | null {
  const per = options.nutsPerColor ?? CAP;
  const width = options.width ?? 40;
  const maxDepth = options.maxDepth ?? 200;
  const startBolts = cloneBolts(start);
  if (isSolved(startBolts, per)) return [];

  let layer: SearchNode[] = [{ bolts: startBolts, path: [] }];
  const seen = new Set<string>([stateKey(startBolts)]);

  for (let depth = 0; depth < maxDepth; depth += 1) {
    const candidates: ScoredNode[] = [];
    for (const node of layer) {
      for (const [source, target] of solverMoves(node.bolts, per)) {
        const next = applyMove(node.bolts, source, target);
        const key = stateKey(next);
        if (seen.has(key)) continue;
        seen.add(key);
        const path: NutMove[] = [...node.path, [source, target]];
        if (isSolved(next, per)) return path;
        candidates.push({ bolts: next, path, score: nutHeuristic(next, per) });
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.score - b.score);
    layer = candidates.slice(0, width).map(({ bolts, path }) => ({ bolts, path }));
  }
  return null;
}

/** Starting bolt lengths: total nuts spread evenly, at least one per bolt. */
function boltLengths(nonEmpty: number, total: number, cap: number): number[] {
  if (nonEmpty <= 0) return [];
  const lengths = Array<number>(nonEmpty).fill(cap);
  let deficit = nonEmpty * cap - total;
  let index = 0;
  let guard = 0;
  while (deficit > 0 && guard < 10_000) {
    const slot = index % nonEmpty;
    const current = lengths[slot] ?? 1;
    if (current > 1) {
      lengths[slot] = current - 1;
      deficit -= 1;
    }
    index += 1;
    guard += 1;
  }
  return lengths;
}

function fallbackStart(
  colors: number,
  per: number,
  nonEmpty: number,
  emptyBolts: number,
  rng: () => number,
): Bolts {
  const out: Bolts = [];
  for (let color = 0; color < colors; color += 1) out.push(Array<number>(per).fill(color));
  while (out.length < nonEmpty) out.push([]);
  for (let empty = 0; empty < emptyBolts; empty += 1) out.push([]);
  for (let step = 0; step < colors * per * 2; step += 1) {
    const a = Math.floor(rng() * nonEmpty);
    const b = Math.floor(rng() * nonEmpty);
    if (a === b) continue;
    const boltA = out[a];
    const boltB = out[b];
    if (!boltA?.length || !boltB?.length) continue;
    const indexA = Math.floor(rng() * boltA.length);
    const indexB = Math.floor(rng() * boltB.length);
    const valueA = boltA[indexA];
    const valueB = boltB[indexB];
    if (valueA === undefined || valueB === undefined) continue;
    boltA[indexA] = valueB;
    boltB[indexB] = valueA;
  }
  return out;
}

/**
 * Deterministic starting layout from a level spec. Rejected layouts are
 * already solved, hold a finished bolt, or are too uniform.
 */
export function makeStart(spec: NutLevelSpec): Bolts {
  const colors = Math.max(1, spec.colors | 0);
  const per = Math.max(1, Math.min(CAP, spec.nutsPerColor || CAP));
  const emptyBolts = Math.max(0, spec.emptyBolts | 0);
  const totalBolts = Math.max(colors + emptyBolts, spec.bolts | 0);
  const nonEmpty = totalBolts - emptyBolts;
  const total = colors * per;
  const rng = mulberry32((spec.seed >>> 0) || 1);
  const lengths = boltLengths(nonEmpty, total, CAP);
  const minMixed = Math.ceil(nonEmpty * 0.7);

  for (let attempt = 0; attempt < 500; attempt += 1) {
    const pool: number[] = [];
    for (let color = 0; color < colors; color += 1) {
      for (let unit = 0; unit < per; unit += 1) pool.push(color);
    }
    shuffleInPlace(pool, rng);
    const out: Bolts = [];
    let index = 0;
    for (const length of lengths) {
      out.push(pool.slice(index, index + length));
      index += length;
    }
    for (let empty = 0; empty < emptyBolts; empty += 1) out.push([]);
    if (isSolved(out, per)) continue;
    if (out.some((bolt) => isDoneBolt(bolt, per))) continue;
    const mixed = out.filter((bolt) => new Set(bolt).size > 1).length;
    if (mixed < minMixed) continue;
    return out;
  }
  return fallbackStart(colors, per, nonEmpty, emptyBolts, rng);
}

/** Legacy star rule: 3 within par+20%, 2 within par+50%, 1 within the limit. */
export function starsFor(moves: number, par: number, moveLimit: number): number {
  if (moves <= Math.ceil(par * 1.2)) return 3;
  if (moves <= Math.ceil(par * 1.5)) return 2;
  if (moves <= moveLimit) return 1;
  return 0;
}

/** Endless difficulty curve: 6 colors at 101, one more every six levels. */
export function endlessColors(index: number): number {
  return Math.min(MAX_COLORS, 6 + Math.floor((index - 101) / 6));
}
