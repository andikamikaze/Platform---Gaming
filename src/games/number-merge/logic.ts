/*
 * Pure Number Merge rules. No Phaser, no DOM: shared by the scene, the level
 * campaign validator and unit tests.
 *
 * The board keeps the legacy shape: board[column][row], 5 columns x 8 rows,
 * row 0 is the bottom row and 0 means an empty cell.
 */

export const COLS = 5;
export const ROWS = 8;
export const LEVEL_TARGETS = [128, 256, 512, 1024, 2048] as const;

export type Board = number[][];

export interface MergeStep {
  c: number;
  r: number;
  v: number;
  n: number;
}

export interface DropResult {
  board: Board;
  overflow: boolean;
  gained: number;
  chain: number;
  landing: number;
  merges: MergeStep[];
  final: { c: number; r: number } | null;
}

export interface EvalMove {
  c: number;
  score: number;
  res: DropResult;
}

export interface RngStep {
  r: number;
  s: number;
}

export interface SimStep {
  c: number;
  v: number;
  h: number;
}

export interface GeneratedLevel {
  board: Board;
  witness: SimStep[];
  queue: number[];
  spawnPtr: number;
  target: number;
}

/** Anything that can be solved: campaign data or a live session snapshot. */
export interface SolverLevel {
  columns: Board;
  queue: readonly number[];
  seed: number;
  target: number;
  witness?: readonly SimStep[];
  spawnPtr?: number;
}

/* ------------------------------------------------------------------ board */

export function emptyBoard(): Board {
  return Array.from({ length: COLS }, () => new Array<number>(ROWS).fill(0));
}

export function cloneBoard(board: Board): Board {
  return board.map((column) => column.slice());
}

export function height(board: Board, c: number): number {
  let h = 0;
  while (h < ROWS && board[c]?.[h]) h += 1;
  return h;
}

export function maxTile(board: Board): number {
  let max = 0;
  for (let c = 0; c < COLS; c += 1) {
    for (let r = 0; r < ROWS; r += 1) {
      const value = board[c]?.[r] ?? 0;
      if (value > max) max = value;
    }
  }
  return max;
}

export function allFull(board: Board): boolean {
  for (let c = 0; c < COLS; c += 1) if (height(board, c) < ROWS) return false;
  return true;
}

/** Flood fill in 4 directions: every connected block with the same value. */
export function groupAt(board: Board, c: number, r: number): Array<[number, number]> {
  const value = board[c]?.[r] ?? 0;
  if (!value) return [];
  const seen = new Set<string>([`${c},${r}`]);
  const stack: Array<[number, number]> = [[c, r]];
  const out: Array<[number, number]> = [[c, r]];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  while (stack.length) {
    const cur = stack.pop();
    if (!cur) continue;
    for (const [dx, dy] of dirs) {
      const nx = cur[0] + dx;
      const ny = cur[1] + dy;
      const key = `${nx},${ny}`;
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS || seen.has(key)) continue;
      if (board[nx]?.[ny] === value) {
        seen.add(key);
        out.push([nx, ny]);
        stack.push([nx, ny]);
      }
    }
  }
  return out;
}

function compactInPlace(board: Board): void {
  for (let c = 0; c < COLS; c += 1) {
    const column = board[c];
    if (!column) continue;
    const values = column.filter((value) => value !== 0);
    for (let r = 0; r < ROWS; r += 1) column[r] = values[r] ?? 0;
  }
}

/** Removes holes so every column sits on the floor. Returns a new board. */
export function compactBoard(board: Board): Board {
  const next = cloneBoard(board);
  compactInPlace(next);
  return next;
}

/* ------------------------------------------------------------------ drops */

/**
 * Drops `v` into column `c`. The new block joins EVERY connected equal block
 * (up, down, left, right): each matching block doubles the value
 * (n blocks -> v * 2^(n-1)). The merged block falls to the lowest cell,
 * gravity is applied, then the cascade is checked again from the result.
 */
export function resolveDrop(board: Board, c: number, v: number): DropResult {
  const b = cloneBoard(board);
  const landing = height(b, c);
  if (landing >= ROWS) {
    return { board: b, overflow: true, gained: 0, chain: 0, landing, merges: [], final: null };
  }

  const column = b[c];
  if (!column) {
    return { board: b, overflow: true, gained: 0, chain: 0, landing, merges: [], final: null };
  }
  column[landing] = v;

  let pc = c;
  let pr = landing;
  let gained = 0;
  let chain = 0;
  const merges: MergeStep[] = [];

  for (let guard = 0; guard < 40; guard += 1) {
    const group = groupAt(b, pc, pr);
    if (group.length < 2) break;

    const base = b[pc]?.[pr] ?? 0;
    const nextValue = base * 2 ** (group.length - 1);

    let tc = group[0]?.[0] ?? pc;
    let tr = group[0]?.[1] ?? pr;
    for (const cell of group) {
      const [x, y] = cell;
      if (y < tr || (y === tr && Math.abs(x - pc) < Math.abs(tc - pc))) {
        tc = x;
        tr = y;
      }
    }

    for (const [x, y] of group) {
      const groupColumn = b[x];
      if (groupColumn) groupColumn[y] = 0;
    }
    const targetColumn = b[tc];
    if (targetColumn) targetColumn[tr] = nextValue;

    gained += nextValue;
    chain += 1;
    merges.push({ c: tc, r: tr, v: nextValue, n: group.length });

    let below = 0;
    for (let y = 0; y < tr; y += 1) if (b[tc]?.[y]) below += 1;

    compactInPlace(b);
    pc = tc;
    pr = below;
  }

  return { board: b, overflow: false, gained, chain, landing, merges, final: { c: pc, r: pr } };
}

/* ------------------------------------------------- heuristic and helpers */

/** Legacy heuristic used by the bot, hint and level generator. */
export function evalMove(board: Board, c: number, v: number, target: number): EvalMove | null {
  if (height(board, c) >= ROWS) return null;
  const res = resolveDrop(board, c, v);
  const heights: number[] = [];
  for (let i = 0; i < COLS; i += 1) heights.push(height(res.board, i));

  let tallest = 0;
  let sum = 0;
  let smooth = 0;
  for (let i = 0; i < COLS; i += 1) {
    const h = heights[i] ?? 0;
    tallest = Math.max(tallest, h);
    sum += h;
    if (i > 0) smooth += Math.abs(h - (heights[i - 1] ?? 0));
  }

  let score = res.gained * 6 - tallest * 8 - sum * 1.2 - smooth * 1.5 - Math.abs(c - 2) * 0.3;
  if (allFull(res.board)) score -= 2000;
  if (maxTile(res.board) >= target) score += 100000;
  return { c, score, res };
}

export function bestMove(board: Board, v: number, target: number): EvalMove | null {
  let best: EvalMove | null = null;
  for (let c = 0; c < COLS; c += 1) {
    const move = evalMove(board, c, v, target);
    if (move && (!best || move.score > best.score)) best = move;
  }
  return best;
}

export function hashBoard(board: Board): number {
  let h = 5381;
  for (let c = 0; c < COLS; c += 1) {
    for (let r = 0; r < ROWS; r += 1) {
      h = (Math.imul(h, 33) ^ (board[c]?.[r] ?? 0)) >>> 0;
    }
  }
  return h;
}

/** One mulberry32 step with the state kept outside (serializable). */
export function stepRng(seed: number): RngStep {
  const a = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { r: ((t ^ (t >>> 14)) >>> 0) / 4294967296, s: a };
}

export function spawnFrom(r: number): number {
  if (r < 0.55) return 2;
  if (r < 0.85) return 4;
  if (r < 0.97) return 8;
  return 16;
}

/* -------------------------------------------------------------- generator */

/**
 * Simulates a greedy game from an empty board until the target is reached and
 * records every drop as a witness solution (legacy generator).
 */
export function simLevel(seed: number, target: number): SimStep[] | null {
  let rngState = seed | 0;
  let board = emptyBoard();
  const steps: SimStep[] = [];

  for (let move = 0; move < 650; move += 1) {
    const spawn = stepRng(rngState);
    rngState = spawn.s;
    const value = spawnFrom(spawn.r);

    const options: EvalMove[] = [];
    for (let c = 0; c < COLS; c += 1) {
      const option = evalMove(board, c, value, target);
      if (option) options.push(option);
    }
    if (!options.length) return null;

    const noise = stepRng(rngState);
    rngState = noise.s;
    let pick = options[0];
    if (!pick) return null;
    if (noise.r < 0.9) {
      for (const option of options) if (option.score > pick.score) pick = option;
    } else {
      const jitter = stepRng(rngState);
      rngState = jitter.s;
      const index = Math.floor(jitter.r * options.length) % options.length;
      pick = options[index] ?? pick;
    }

    steps.push({ c: pick.c, v: value, h: hashBoard(board) });
    board = pick.res.board;
    if (maxTile(board) >= target) return steps;
  }
  return null;
}

/** Board after `cut` witness moves, plus the remaining witness and its queue. */
export function buildLevel(steps: readonly SimStep[], cut: number, target: number): GeneratedLevel {
  let board = emptyBoard();
  for (let i = 0; i < cut; i += 1) {
    const step = steps[i];
    if (!step) break;
    board = resolveDrop(board, step.c, step.v).board;
  }
  const witness = steps.slice(cut);
  const queue = [witness[0]?.v ?? 2, witness[1]?.v ?? 2];
  return { board, witness: [...witness], queue, spawnPtr: 2, target };
}

/** Fallback deterministic ladder: 8 -> 16 -> 32 -> 64 -> 128. */
export function ladderSteps(): SimStep[] {
  const raw: Array<[number, number]> = [
    [2, 8],
    [2, 16],
    [2, 32],
    [2, 64],
  ];
  let board = emptyBoard();
  const out: SimStep[] = [];
  for (const [c, v] of raw) {
    out.push({ c, v, h: hashBoard(board) });
    board = resolveDrop(board, c, v).board;
  }
  return out;
}

export function genLevel(seed: number, level: number): GeneratedLevel {
  const want = Math.min(level - 1, LEVEL_TARGETS.length - 1);
  for (let targetIndex = want; targetIndex >= 0; targetIndex -= 1) {
    const target = LEVEL_TARGETS[targetIndex] ?? 128;
    const tries = targetIndex === want ? 24 : 10;
    for (let k = 0; k < tries; k += 1) {
      const steps = simLevel((seed + k * 7919 + targetIndex * 104729) >>> 0, target);
      if (steps) {
        const fraction = Math.min(0.5, Math.max(0.12, 0.5 - level * 0.04));
        const cut = Math.min(steps.length - 1, Math.floor(steps.length * fraction));
        return buildLevel(steps, cut, target);
      }
    }
  }
  return buildLevel(ladderSteps(), 0, 128);
}

/* ----------------------------------------------------------------- solver */

/**
 * Replays a stored witness solution. Generated campaign levels carry one, so
 * their solvability is proven by construction.
 */
export function replayWitness(level: SolverLevel): boolean {
  const witness = level.witness;
  if (!witness?.length) return false;

  let board = cloneBoard(level.columns);
  let rngState = level.seed >>> 0;
  let spawnPtr = level.spawnPtr ?? 2;
  const queue = [...level.queue];

  for (const step of witness) {
    if ((queue[0] ?? 2) !== step.v) return false;
    const result = resolveDrop(board, step.c, step.v);
    if (result.overflow) return false;
    board = result.board;

    queue.shift();
    if (spawnPtr < witness.length) {
      queue.push(witness[spawnPtr]?.v ?? 2);
      spawnPtr += 1;
    } else {
      const spawn = stepRng(rngState);
      rngState = spawn.s;
      queue.push(spawnFrom(spawn.r));
    }

    if (maxTile(board) >= level.target) return true;
  }
  return maxTile(board) >= level.target;
}

interface PolicyWeights {
  max: number;
  gain: number;
  tallest: number;
  sum: number;
  smooth: number;
  holes: number;
}

/* Weights tuned against the 100 legacy levels: this policy reaches every target. */
const SOLVER_POLICY: PolicyWeights = { max: 50, gain: 6, tallest: 8, sum: 1.2, smooth: 1.5, holes: 5 };
const SOLVER_MOVE_LIMIT = 2000;

function policyScore(board: Board, res: DropResult, c: number, weights: PolicyWeights): number {
  const heights: number[] = [];
  for (let i = 0; i < COLS; i += 1) heights.push(height(board, i));

  let tallest = 0;
  let sum = 0;
  let smooth = 0;
  for (let i = 0; i < COLS; i += 1) {
    const h = heights[i] ?? 0;
    tallest = Math.max(tallest, h);
    sum += h;
    if (i > 0) smooth += Math.abs(h - (heights[i - 1] ?? 0));
  }

  let holes = 0;
  for (let i = 0; i < COLS; i += 1) {
    let seen = false;
    for (let r = ROWS - 1; r >= 0; r -= 1) {
      if (board[i]?.[r]) seen = true;
      else if (seen) holes += 1;
    }
  }

  return (
    maxTile(board) * weights.max +
    res.gained * weights.gain -
    tallest * weights.tallest -
    sum * weights.sum -
    smooth * weights.smooth -
    holes * weights.holes -
    Math.abs(c - 2) * 0.3
  );
}

function policyPlay(level: SolverLevel, weights: PolicyWeights, limit: number): boolean {
  let board = cloneBoard(level.columns);
  const queue = [...level.queue];
  const witness = level.witness ?? [];
  let spawnPtr = level.spawnPtr ?? 2;
  let rngState = level.seed >>> 0;

  for (let move = 0; move < limit; move += 1) {
    const value = queue[0] ?? 2;
    let pick: { c: number; score: number; res: DropResult } | null = null;
    for (let c = 0; c < COLS; c += 1) {
      if (height(board, c) >= ROWS) continue;
      const res = resolveDrop(board, c, value);
      const score = policyScore(res.board, res, c, weights);
      if (!pick || score > pick.score) pick = { c, score, res };
    }
    if (!pick) return false;

    board = pick.res.board;
    queue.shift();
    if (spawnPtr < witness.length) {
      queue.push(witness[spawnPtr]?.v ?? 2);
      spawnPtr += 1;
    } else {
      const spawn = stepRng(rngState);
      rngState = spawn.s;
      queue.push(spawnFrom(spawn.r));
    }

    if (maxTile(board) >= level.target) return true;
    if (allFull(board)) return false;
  }
  return false;
}

/**
 * True when the level can be beaten. Uses the stored witness when present,
 * otherwise a deterministic greedy policy that is known to clear the legacy
 * campaign. A successful run is a real witness: the spawn sequence is seeded.
 */
export function solveLevel(level: SolverLevel, limit = SOLVER_MOVE_LIMIT): boolean {
  if (replayWitness(level)) return true;
  return policyPlay(level, SOLVER_POLICY, limit);
}
