/*
 * Pure block-fill rules: one-stroke path over a rectangular grid plus the
 * DFS completion solver used by hints, auto-finish and the level validator.
 * No Phaser, no DOM: safe to run headlessly in tests.
 */

/** Serializable board shape shared by level data, session and validator. */
export interface BlockFillBoard {
  width: number;
  height: number;
  /** Row-major cell indexes that are blocked. */
  walls: readonly number[];
  start: number;
  end: number;
  /** Number of unblocked cells (the path length of a solved board). */
  free: number;
  /** Known solution, when the level ships one. */
  solution?: readonly number[];
}

export function cellCount(board: Pick<BlockFillBoard, "width" | "height">): number {
  return board.width * board.height;
}

export function inBounds(cell: number, board: Pick<BlockFillBoard, "width" | "height">): boolean {
  return Number.isInteger(cell) && cell >= 0 && cell < cellCount(board);
}

/** Orthogonal neighbours of a cell, in reading order. */
export function neighboursOf(index: number, width: number, height: number): number[] {
  const x = index % width;
  const y = Math.floor(index / width);
  const out: number[] = [];
  if (x > 0) out.push(index - 1);
  if (x < width - 1) out.push(index + 1);
  if (y > 0) out.push(index - width);
  if (y < height - 1) out.push(index + width);
  return out;
}

/** True when two cells are orthogonally adjacent on a `width`-wide board. */
export function adjacent(a: number, b: number, width: number): boolean {
  return Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width)) === 1;
}

/**
 * Legacy rule for extending a path: the first cell must be START, every next
 * cell must be an unvisited, unblocked orthogonal neighbour, and END only
 * opens once it is the final cell.
 */
export function canExtend(
  path: readonly number[],
  cell: number,
  board: BlockFillBoard,
  walls: ReadonlySet<number> = new Set(board.walls),
): boolean {
  if (path.length === 0) return cell === board.start;
  if (!inBounds(cell, board)) return false;
  if (walls.has(cell) || path.includes(cell)) return false;
  const head = path[path.length - 1];
  if (head === undefined || !adjacent(head, cell, board.width)) return false;
  if (cell === board.end && path.length + 1 !== board.free) return false;
  return true;
}

/** A completed one-stroke fill: every free cell once, from START to END. */
export function isComplete(path: readonly number[], board: BlockFillBoard): boolean {
  return (
    path.length === board.free &&
    path[0] === board.start &&
    path[path.length - 1] === board.end
  );
}

/**
 * Strict structural check used by the level validator: the path covers every
 * free cell exactly once, moves orthogonally, and matches START/END.
 */
export function isValidSolution(path: readonly number[], board: BlockFillBoard): boolean {
  const size = cellCount(board);
  const walls = new Set(board.walls);
  if (walls.size !== board.walls.length) return false;
  if (board.walls.some((cell) => !inBounds(cell, board))) return false;
  if (board.free !== size - walls.size) return false;
  if (path.length !== board.free) return false;
  if (path[0] !== board.start || path[path.length - 1] !== board.end) return false;
  if (!inBounds(board.start, board) || !inBounds(board.end, board)) return false;
  if (walls.has(board.start) || walls.has(board.end)) return false;

  const seen = new Set<number>();
  for (let position = 0; position < path.length; position += 1) {
    const cell = path[position];
    if (cell === undefined || !inBounds(cell, board) || walls.has(cell) || seen.has(cell)) return false;
    seen.add(cell);
    const previous = path[position - 1];
    if (previous !== undefined && !adjacent(previous, cell, board.width)) return false;
  }
  return true;
}

/**
 * Port of the legacy DFS completion with dead-cell and connectivity pruning.
 * Returns a full path that begins with `prefix`, or null when none was found
 * within `maxSteps` (the legacy safety budget).
 */
export function completion(
  prefix: readonly number[],
  board: BlockFillBoard,
  maxSteps = 50000,
): number[] | null {
  const width = board.width;
  const height = board.height;
  const size = width * height;
  const free = board.free;
  const stored = board.solution;

  if (prefix.length === 0) return stored ? [...stored] : null;
  if (
    stored &&
    prefix.length <= stored.length &&
    prefix.every((value, position) => value === stored[position])
  ) {
    return [...stored];
  }
  for (let position = 1; position < prefix.length; position += 1) {
    const previous = prefix[position - 1];
    const cell = prefix[position];
    if (previous === undefined || cell === undefined || !adjacent(previous, cell, width)) return null;
  }
  const last = prefix[prefix.length - 1];
  if (last === undefined) return null;
  if (prefix.length >= free) return last === board.end ? [...prefix] : null;

  const wallSet = new Set(board.walls);
  const neighbours: number[][] = [];
  for (let cell = 0; cell < size; cell += 1) {
    neighbours.push(wallSet.has(cell) ? [] : neighboursOf(cell, width, height).filter((next) => !wallSet.has(next)));
  }

  const seen = new Uint8Array(size);
  for (const cell of prefix) {
    if (!inBounds(cell, board) || wallSet.has(cell) || seen[cell]) return null;
    seen[cell] = 1;
  }

  const path = [...prefix];
  let steps = 0;

  const dfs = (current: number): boolean => {
    if (path.length === free) return current === board.end;
    steps += 1;
    if (steps > maxSteps) return false;

    const remaining: number[] = [];
    for (let cell = 0; cell < size; cell += 1) {
      if (!wallSet.has(cell) && !seen[cell]) remaining.push(cell);
    }

    const candidates: number[] = [];
    for (const next of neighbours[current] ?? []) {
      if (seen[next]) continue;
      if (next === board.end && path.length + 1 !== free) continue;
      candidates.push(next);
    }
    if (candidates.length === 0) return false;

    const candidateSet = new Set(candidates);
    const degree = new Map<number, number>();
    let looseEnds = 0;
    for (const cell of remaining) {
      let count = 0;
      for (const next of neighbours[cell] ?? []) if (!seen[next]) count += 1;
      degree.set(cell, count);
      if (count === 0) {
        if (!(remaining.length === 1 && candidateSet.has(cell))) return false;
      } else if (count === 1 && !candidateSet.has(cell)) {
        looseEnds += 1;
        if (looseEnds > 1) return false;
      }
    }

    const available = new Set(remaining);
    available.add(current);
    const first = remaining[0];
    if (first === undefined) return false;
    const stack = [first];
    const visited = new Set([first]);
    while (stack.length) {
      const cell = stack.pop();
      if (cell === undefined) continue;
      for (const next of neighbours[cell] ?? []) {
        if (available.has(next) && !visited.has(next)) {
          visited.add(next);
          stack.push(next);
        }
      }
    }
    for (const cell of remaining) if (!visited.has(cell)) return false;

    candidates.sort((a, b) => (degree.get(a) ?? 0) - (degree.get(b) ?? 0));
    for (const next of candidates) {
      seen[next] = 1;
      path.push(next);
      if (dfs(next)) return true;
      path.pop();
      seen[next] = 0;
    }
    return false;
  };

  return dfs(last) ? [...path] : null;
}

/** Mulberry32-style seeded RNG, identical to the legacy generator. */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
