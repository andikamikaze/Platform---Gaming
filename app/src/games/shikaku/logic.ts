/*
 * Pure Shikaku rules, solver and level generator, ported from
 * Gaming/shikaku.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */

/** Handcrafted levels shipped before the endless generator takes over. */
export const CAMPAIGN_LEVEL_COUNT = 100;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Clue {
  r: number;
  c: number;
  n: number;
}

/** Live board state used by the rules (placed rectangles included). */
export interface BoardState {
  w: number;
  h: number;
  clues: readonly Clue[];
  placed: readonly Rect[];
}

export interface ShikakuPuzzle {
  w: number;
  h: number;
  clues: Clue[];
  solution: Rect[];
}

export function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function clueInRect(clue: Clue, rect: Rect): boolean {
  return clue.r >= rect.y && clue.r < rect.y + rect.h && clue.c >= rect.x && clue.c < rect.x + rect.w;
}

export interface RectCheck {
  ok: boolean;
  reason: string;
}

/** Pure validation against the current board (legacy validateRect). */
export function validateRect(state: BoardState, rect: Rect | null): RectCheck {
  if (!rect || rect.w < 1 || rect.h < 1) return { ok: false, reason: "Empty box." };
  if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > state.w || rect.y + rect.h > state.h) {
    return { ok: false, reason: "The box must stay inside the grid." };
  }
  for (const placed of state.placed) {
    if (rectsOverlap(rect, placed)) return { ok: false, reason: "Boxes cannot overlap." };
  }
  const inside = state.clues.filter((clue) => clueInRect(clue, rect));
  if (inside.length !== 1) return { ok: false, reason: "A box must hold exactly one number." };
  const clue = inside[0];
  if (!clue || clue.n !== rect.w * rect.h) {
    return { ok: false, reason: "The box area must equal its number." };
  }
  return { ok: true, reason: "" };
}

/** Every legal placement on the current board (bot, hint and dead-end detection). */
export function findMoves(state: BoardState): Rect[] {
  const result: Rect[] = [];
  for (const clue of state.clues) {
    if (state.placed.some((placed) => clueInRect(clue, placed))) continue;
    for (let w = 1; w <= clue.n; w += 1) {
      if (clue.n % w !== 0) continue;
      const h = clue.n / w;
      const x0 = Math.max(0, clue.c - w + 1);
      const x1 = Math.min(clue.c, state.w - w);
      const y0 = Math.max(0, clue.r - h + 1);
      const y1 = Math.min(clue.r, state.h - h);
      for (let x = x0; x <= x1; x += 1) {
        for (let y = y0; y <= y1; y += 1) {
          const rect: Rect = { x, y, w, h };
          if (state.placed.some((placed) => rectsOverlap(rect, placed))) continue;
          if (state.clues.filter((other) => clueInRect(other, rect)).length !== 1) continue;
          result.push(rect);
        }
      }
    }
  }
  return result;
}

/** Every cell is covered by exactly one placed box. */
export function coveredArea(placed: readonly Rect[]): number {
  return placed.reduce((sum, rect) => sum + rect.w * rect.h, 0);
}

export function boardComplete(state: BoardState): boolean {
  return coveredArea(state.placed) === state.w * state.h;
}

interface SearchResult {
  count: number;
  solutions: Rect[][];
}

/**
 * Exhaustive tiling search. Counts full-board solutions up to `limit` and
 * keeps the solution lists when `collect` is set (used by solvePuzzle).
 */
function searchSolutions(
  w: number,
  h: number,
  clues: readonly Clue[],
  limit: number,
  collect: boolean,
): SearchResult {
  const candidates: Rect[][] = clues.map((clue) => {
    const list: Rect[] = [];
    for (let rw = 1; rw <= clue.n; rw += 1) {
      if (clue.n % rw !== 0) continue;
      const rh = clue.n / rw;
      const x0 = Math.max(0, clue.c - rw + 1);
      const x1 = Math.min(clue.c, w - rw);
      const y0 = Math.max(0, clue.r - rh + 1);
      const y1 = Math.min(clue.r, h - rh);
      for (let x = x0; x <= x1; x += 1) {
        for (let y = y0; y <= y1; y += 1) {
          const rect: Rect = { x, y, w: rw, h: rh };
          let blocked = false;
          for (const other of clues) {
            if (other === clue) continue;
            if (clueInRect(other, rect)) {
              blocked = true;
              break;
            }
          }
          if (!blocked) list.push(rect);
        }
      }
    }
    return list;
  });

  const order = clues
    .map((_, index) => index)
    .sort((a, b) => (candidates[a]?.length ?? 0) - (candidates[b]?.length ?? 0));
  const grid: number[][] = Array.from({ length: h }, () => Array<number>(w).fill(-1));
  const target = w * h;
  const solutions: Rect[][] = [];
  const chosen: Rect[] = [];
  let count = 0;
  let covered = 0;

  const canPlace = (rect: Rect): boolean => {
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        if (grid[y]?.[x] !== -1) return false;
      }
    }
    return true;
  };
  const paint = (rect: Rect, value: number): void => {
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        const row = grid[y];
        if (row) row[x] = value;
      }
    }
  };

  const dfs = (depth: number): void => {
    if (count >= limit) return;
    if (depth === order.length) {
      if (covered === target) {
        count += 1;
        if (collect && solutions.length < limit) solutions.push(chosen.slice());
      }
      return;
    }
    const clueIndex = order[depth];
    if (clueIndex === undefined) return;
    for (const rect of candidates[clueIndex] ?? []) {
      if (count >= limit) return;
      if (!canPlace(rect)) continue;
      paint(rect, clueIndex);
      covered += rect.w * rect.h;
      chosen.push(rect);
      dfs(depth + 1);
      chosen.pop();
      covered -= rect.w * rect.h;
      paint(rect, -1);
    }
  };

  dfs(0);
  return { count, solutions };
}

/** Counts full-board solutions up to `limit` (legacy countSolutions). */
export function countSolutions(w: number, h: number, clues: readonly Clue[], limit = 2): number {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) return 0;
  if (clues.length === 0) return 0;
  return searchSolutions(w, h, clues, Math.max(1, limit), false).count;
}

/** One full solution tiling, or null when the clues are impossible. */
export function solvePuzzle(w: number, h: number, clues: readonly Clue[]): Rect[] | null {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || clues.length === 0) return null;
  const result = searchSolutions(w, h, clues, 1, true);
  return result.solutions[0] ?? null;
}

/* -------------------------------------------------------------------------- */
/* Deterministic generator (mulberry32 + legacy partition helpers)             */
/* -------------------------------------------------------------------------- */

export function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;

const randomInt = (rng: Rng, n: number): number => Math.floor(rng() * n);
const pick = <T>(rng: Rng, items: readonly T[]): T | undefined =>
  items[randomInt(rng, items.length)];

interface GeneratorConfig {
  w: number;
  h: number;
  min: number;
  max: number;
  side: number;
  style: "split" | "pin";
}

type Feasibility = (w: number, h: number) => boolean;

const terminalOK = (w: number, h: number, config: GeneratorConfig): boolean => {
  const area = w * h;
  return area >= config.min && area <= config.max && Math.max(w, h) <= config.side;
};

/** Memo feasibility: can W x H be partitioned into valid boxes? */
function makeFeasibility(config: GeneratorConfig): Feasibility {
  const memo = new Map<string, boolean>();
  const feasible = (w: number, h: number): boolean => {
    const key = `${w}x${h}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    memo.set(key, false);
    const area = w * h;
    let ok = terminalOK(w, h, config);
    if (!ok && area >= config.min * 2) {
      for (let split = 1; split < w && !ok; split += 1) {
        if (feasible(split, h) && feasible(w - split, h)) ok = true;
      }
      for (let split = 1; split < h && !ok; split += 1) {
        if (feasible(w, split) && feasible(w, h - split)) ok = true;
      }
    }
    memo.set(key, ok);
    return ok;
  };
  return feasible;
}

/** Recursive binary partition with a random bias per puzzle (legacy splitPartition). */
function splitPartition(
  w: number,
  h: number,
  config: GeneratorConfig,
  feasible: Feasibility,
  rng: Rng,
): Rect[] {
  const rects: Rect[] = [];
  const partitionThreshold = 0.35 + rng() * 0.5;
  const niceBias = 0.4 + rng() * 0.5;

  const options = (width: number, height: number): Array<{ vert: boolean; k: number; nice: boolean }> => {
    const list: Array<{ vert: boolean; k: number; nice: boolean }> = [];
    for (let split = 1; split < width; split += 1) {
      if (feasible(split, height) && feasible(width - split, height)) {
        list.push({
          vert: true,
          k: split,
          nice: terminalOK(split, height, config) && terminalOK(width - split, height, config),
        });
      }
    }
    for (let split = 1; split < height; split += 1) {
      if (feasible(width, split) && feasible(width, height - split)) {
        list.push({
          vert: false,
          k: split,
          nice: terminalOK(width, split, config) && terminalOK(width, height - split, config),
        });
      }
    }
    return list;
  };

  const recurse = (x: number, y: number, width: number, height: number): void => {
    const area = width * height;
    if (terminalOK(width, height, config)) {
      const stopChance = area <= 5 ? 0.9 : area <= 8 ? 0.5 : partitionThreshold;
      if (rng() < stopChance) {
        rects.push({ x, y, w: width, h: height });
        return;
      }
    }
    const opts = options(width, height);
    if (opts.length === 0) {
      rects.push({ x, y, w: width, h: height });
      return;
    }
    const nice = opts.filter((option) => option.nice);
    const pool = nice.length > 0 && rng() < niceBias ? nice : opts;
    const choice = pick(rng, pool);
    if (!choice) return;
    if (choice.vert) {
      recurse(x, y, choice.k, height);
      recurse(x + choice.k, y, width - choice.k, height);
    } else {
      recurse(x, y, width, choice.k);
      recurse(x, y + choice.k, width, height - choice.k);
    }
  };

  recurse(0, 0, w, h);
  return rects;
}

/** Pinwheel (non-guillotine) partition, then each arm is partitioned again. */
function pinwheelPartition(
  w: number,
  h: number,
  config: GeneratorConfig,
  feasible: Feasibility,
  rng: Rng,
): Rect[] | null {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const cx = 1 + randomInt(rng, w - 2);
    const cw = 1 + randomInt(rng, w - 1 - cx);
    const cy = 1 + randomInt(rng, h - 2);
    const ch = 1 + randomInt(rng, h - 1 - cy);
    if (!terminalOK(cw, ch, config)) continue;
    const arms = [
      { ox: 0, oy: 0, W: cx + cw, H: cy },
      { ox: cx + cw, oy: 0, W: w - cx - cw, H: cy + ch },
      { ox: cx, oy: cy + ch, W: w - cx, H: h - cy - ch },
      { ox: 0, oy: cy, W: cx, H: h - cy },
    ];
    if (!arms.every((arm) => feasible(arm.W, arm.H))) continue;
    const rects: Rect[] = [{ x: cx, y: cy, w: cw, h: ch }];
    for (const arm of arms) {
      for (const rect of splitPartition(arm.W, arm.H, config, feasible, rng)) {
        rects.push({ x: arm.ox + rect.x, y: arm.oy + rect.y, w: rect.w, h: rect.h });
      }
    }
    return rects;
  }
  return null;
}

const FALLBACK_CONFIG: GeneratorConfig = { w: 6, h: 6, min: 3, max: 12, side: 4, style: "split" };

function randomConfig(rng: Rng): GeneratorConfig {
  const side = 4 + randomInt(rng, 3);
  return {
    w: 6 + randomInt(rng, 4),
    h: 6 + randomInt(rng, 4),
    min: 2 + randomInt(rng, 3),
    max: Math.min(12 + randomInt(rng, 13), side * side),
    side,
    style: rng() < 0.35 ? "pin" : "split",
  };
}

/** Difficulty curve for the endless campaign (legacy endlessCfg). */
export function endlessConfig(level: number): GeneratorConfig {
  const n = level - CAMPAIGN_LEVEL_COUNT;
  const tier = Math.floor(n / 25);
  const w = Math.min(12, 8 + (tier % 3));
  const h = Math.min(12, 8 + ((tier + 1) % 3));
  const side = Math.min(6, 4 + Math.floor(tier / 2));
  return {
    w,
    h,
    min: 2 + (tier % 2),
    max: Math.min(side * side, 16 + tier * 2),
    side,
    style: n % 3 === 0 ? "pin" : "split",
  };
}

function totalArea(rects: readonly Rect[]): number {
  return rects.reduce((sum, rect) => sum + rect.w * rect.h, 0);
}

function hasDuplicateClueCells(clues: readonly Clue[]): boolean {
  const seen = new Set<string>();
  for (const clue of clues) {
    const key = `${clue.r},${clue.c}`;
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

/**
 * Deterministic endless puzzle: constructive partition (a solution always
 * exists), then clue placement verified to have exactly one solution.
 */
export function generateEndlessPuzzle(level: number): ShikakuPuzzle {
  const index = Math.max(1, Math.floor(level));
  const rng = mulberry32((index * 2654435761) >>> 0);
  let config = endlessConfig(index);
  let feasible = makeFeasibility(config);

  for (let tries = 0; !feasible(config.w, config.h) && tries < 30; tries += 1) {
    config = randomConfig(rng);
    feasible = makeFeasibility(config);
  }
  if (!feasible(config.w, config.h)) {
    config = { ...FALLBACK_CONFIG };
    feasible = makeFeasibility(config);
  }

  for (let attempt = 0; attempt < 80; attempt += 1) {
    let rects: Rect[] | null = null;
    if (config.style === "pin") rects = pinwheelPartition(config.w, config.h, config, feasible, rng);
    if (!rects) rects = splitPartition(config.w, config.h, config, feasible, rng);
    if (totalArea(rects) !== config.w * config.h) continue;
    for (let placement = 0; placement < 12; placement += 1) {
      const clues: Clue[] = rects.map((rect) => ({
        r: rect.y + randomInt(rng, rect.h),
        c: rect.x + randomInt(rng, rect.w),
        n: rect.w * rect.h,
      }));
      if (hasDuplicateClueCells(clues)) continue;
      if (countSolutions(config.w, config.h, clues, 2) === 1) {
        return { w: config.w, h: config.h, clues, solution: rects };
      }
    }
  }

  // Guaranteed-unique fallback: every cell is a 1x1 box with clue 1.
  const clues: Clue[] = [];
  const solution: Rect[] = [];
  for (let y = 0; y < config.h; y += 1) {
    for (let x = 0; x < config.w; x += 1) {
      clues.push({ r: y, c: x, n: 1 });
      solution.push({ x, y, w: 1, h: 1 });
    }
  }
  return { w: config.w, h: config.h, clues, solution };
}
