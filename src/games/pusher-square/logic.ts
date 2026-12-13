/*
 * Pure Sokoban rules, solver and seeded endless generator, ported from
 * Gaming/pusher-square.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */

export type Direction = "up" | "down" | "left" | "right";

export interface DirectionDelta {
  dr: number;
  dc: number;
}

export const DIRECTIONS: Record<Direction, DirectionDelta> = {
  up: { dr: -1, dc: 0 },
  down: { dr: 1, dc: 0 },
  left: { dr: 0, dc: -1 },
  right: { dr: 0, dc: 1 },
};

export const DIRECTION_ORDER: readonly Direction[] = ["up", "down", "left", "right"];

export interface Cell {
  wall: boolean;
  target: boolean;
  block: boolean;
}

export interface Position {
  r: number;
  c: number;
}

export interface BoardState {
  rows: number;
  cols: number;
  grid: Cell[][];
  pusher: Position;
  targets: number;
}

export interface MoveOutcome {
  state: BoardState;
  moved: boolean;
  pushed: boolean;
}

export function cloneGrid(grid: ReadonlyArray<ReadonlyArray<Cell>>): Cell[][] {
  return grid.map((row) => row.map((cell) => ({ ...cell })));
}

export function cloneState(state: BoardState): BoardState {
  return {
    rows: state.rows,
    cols: state.cols,
    grid: cloneGrid(state.grid),
    pusher: { r: state.pusher.r, c: state.pusher.c },
    targets: state.targets,
  };
}

/**
 * Legacy map format: `#` wall, `.`/space floor, `@` pusher, `$` block,
 * `*` target, `+` pusher on target, `&` block on target.
 */
export function parseMap(map: readonly string[]): BoardState {
  if (map.length === 0) throw new Error("Level map is empty.");
  const rows = map.length;
  const cols = Math.max(...map.map((row) => row.length));
  const grid: Cell[][] = [];
  let pusher: Position | null = null;
  let targets = 0;

  for (let r = 0; r < rows; r += 1) {
    const line = map[r] ?? "";
    const row: Cell[] = [];
    for (let c = 0; c < cols; c += 1) {
      const ch = line[c] ?? " ";
      const cell: Cell = { wall: false, target: false, block: false };
      switch (ch) {
        case "#":
          cell.wall = true;
          break;
        case "@":
          pusher = { r, c };
          break;
        case "$":
          cell.block = true;
          break;
        case "*":
          cell.target = true;
          targets += 1;
          break;
        case "+":
          cell.target = true;
          targets += 1;
          pusher = { r, c };
          break;
        case "&":
          cell.target = true;
          cell.block = true;
          targets += 1;
          break;
        default:
          break;
      }
      row.push(cell);
    }
    grid.push(row);
  }

  if (!pusher) throw new Error("Level missing pusher.");
  return { rows, cols, grid, pusher, targets };
}

export function inside(state: Pick<BoardState, "rows" | "cols">, r: number, c: number): boolean {
  return r >= 0 && c >= 0 && r < state.rows && c < state.cols;
}

export function cellAt(state: BoardState, r: number, c: number): Cell | null {
  return state.grid[r]?.[c] ?? null;
}

/** Applies one step. Blocks can be pushed but never pulled. */
export function move(state: BoardState, direction: Direction): MoveOutcome {
  const dir = DIRECTIONS[direction];
  const nr = state.pusher.r + dir.dr;
  const nc = state.pusher.c + dir.dc;
  const blocked: MoveOutcome = { state, moved: false, pushed: false };
  if (!inside(state, nr, nc)) return blocked;
  const dest = cellAt(state, nr, nc);
  if (!dest || dest.wall) return blocked;

  const grid = cloneGrid(state.grid);
  let pushed = false;

  if (dest.block) {
    const br = nr + dir.dr;
    const bc = nc + dir.dc;
    if (!inside(state, br, bc)) return blocked;
    const behind = grid[br]?.[bc];
    if (!behind || behind.wall || behind.block) return blocked;
    const from = grid[nr]?.[nc];
    if (from) from.block = false;
    behind.block = true;
    pushed = true;
  }

  return {
    state: {
      grid,
      pusher: { r: nr, c: nc },
      rows: state.rows,
      cols: state.cols,
      targets: state.targets,
    },
    moved: true,
    pushed,
  };
}

export function isWon(state: BoardState): boolean {
  for (let r = 0; r < state.rows; r += 1) {
    const row = state.grid[r];
    if (!row) continue;
    for (let c = 0; c < state.cols; c += 1) {
      const cell = row[c];
      if (cell?.target && !cell.block) return false;
    }
  }
  return true;
}

export function countBlocksOnTargets(state: BoardState): number {
  let count = 0;
  for (const row of state.grid) {
    for (const cell of row) {
      if (cell.target && cell.block) count += 1;
    }
  }
  return count;
}

export function countBlocks(state: BoardState): number {
  let count = 0;
  for (const row of state.grid) {
    for (const cell of row) {
      if (cell.block) count += 1;
    }
  }
  return count;
}

export function starsForMoves(moves: number, par: number): number {
  if (moves <= par) return 3;
  if (moves <= Math.ceil(par * 1.25)) return 2;
  return 1;
}

/* =============================================================
 * Solver (A* over push states with static deadlock pruning)
 * ============================================================= */

export interface SokobanPush {
  direction: Direction;
  from: number;
  to: number;
}

export interface SolveResult {
  solved: boolean;
  pushes: number;
  /** Push sequence; only box moves are included (walking is implicit). */
  path: SokobanPush[];
  nodes: number;
}

interface SearchNode {
  f: number;
  g: number;
  boxes: number[];
  player: number;
  key: string;
  parent: SearchNode | null;
  push: SokobanPush | null;
}

class MinHeap {
  private readonly items: SearchNode[] = [];

  get size(): number {
    return this.items.length;
  }

  push(node: SearchNode): void {
    const items = this.items;
    items.push(node);
    let index = items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      const current = items[index];
      const above = items[parent];
      if (!current || !above || above.f <= current.f) break;
      items[parent] = current;
      items[index] = above;
      index = parent;
    }
  }

  pop(): SearchNode | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0 && last) {
      items[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        const a = items[smallest];
        const l = items[left];
        const r = items[right];
        if (l && a && l.f < a.f) smallest = left;
        const b = items[smallest];
        if (r && b && r.f < b.f) smallest = right;
        if (smallest === index) break;
        const current = items[index];
        const swap = items[smallest];
        if (!current || !swap) break;
        items[index] = swap;
        items[smallest] = current;
        index = smallest;
      }
    }
    return top;
  }
}

interface BoardAnalysis {
  dist: Int32Array;
  live: Uint8Array;
  walls: Uint8Array;
  targets: Set<number>;
}

function analyzeBoard(state: BoardState): BoardAnalysis {
  const size = state.rows * state.cols;
  const cols = state.cols;
  const walls = new Uint8Array(size);
  for (let r = 0; r < state.rows; r += 1) {
    const row = state.grid[r];
    if (!row) continue;
    for (let c = 0; c < cols; c += 1) {
      if (row[c]?.wall) walls[r * cols + c] = 1;
    }
  }
  const isFloor = (index: number): boolean => walls[index] === 0;

  const targets = new Set<number>();
  for (let r = 0; r < state.rows; r += 1) {
    const row = state.grid[r];
    if (!row) continue;
    for (let c = 0; c < cols; c += 1) {
      if (row[c]?.target) targets.add(r * cols + c);
    }
  }

  const dist = new Int32Array(size).fill(-1);
  const distQueue: number[] = [];
  for (const target of targets) {
    dist[target] = 0;
    distQueue.push(target);
  }
  for (let head = 0; head < distQueue.length; head += 1) {
    const current = distQueue[head];
    if (current === undefined) continue;
    const r = Math.floor(current / cols);
    const c = current % cols;
    for (const direction of DIRECTION_ORDER) {
      const delta = DIRECTIONS[direction];
      const nr = r + delta.dr;
      const nc = c + delta.dc;
      if (nr < 0 || nc < 0 || nr >= state.rows || nc >= cols) continue;
      const next = nr * cols + nc;
      if (!isFloor(next) || dist[next] !== -1) continue;
      dist[next] = (dist[current] ?? 0) + 1;
      distQueue.push(next);
    }
  }

  // Reverse-pull reachability: a box on a square that cannot be pushed to any
  // target (ignoring other boxes) is a dead square.
  const live = new Uint8Array(size);
  const liveQueue: number[] = [];
  for (const target of targets) {
    if (!live[target]) {
      live[target] = 1;
      liveQueue.push(target);
    }
  }
  for (let head = 0; head < liveQueue.length; head += 1) {
    const current = liveQueue[head];
    if (current === undefined) continue;
    const r = Math.floor(current / cols);
    const c = current % cols;
    for (const direction of DIRECTION_ORDER) {
      const delta = DIRECTIONS[direction];
      // The box at `current` came from `previous`; the pusher stood one
      // further back before the push.
      const pr = r - delta.dr;
      const pc = c - delta.dc;
      const sr = pr - delta.dr;
      const sc = pc - delta.dc;
      if (pr < 0 || pc < 0 || pr >= state.rows || pc >= cols) continue;
      if (sr < 0 || sc < 0 || sr >= state.rows || sc >= cols) continue;
      const previous = pr * cols + pc;
      if (!isFloor(previous) || !isFloor(sr * cols + sc) || live[previous]) continue;
      live[previous] = 1;
      liveQueue.push(previous);
    }
  }

  return { dist, live, walls, targets };
}

function reachableRegion(state: BoardState, player: number, boxes: ReadonlySet<number>): {
  seen: Uint8Array;
  min: number;
} {
  const size = state.rows * state.cols;
  const cols = state.cols;
  const seen = new Uint8Array(size);
  const queue: number[] = [player];
  seen[player] = 1;
  let min = player;
  const isFloor = (index: number): boolean => {
    const r = Math.floor(index / cols);
    const c = index % cols;
    const cell = state.grid[r]?.[c];
    return Boolean(cell && !cell.wall);
  };

  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current === undefined) continue;
    if (current < min) min = current;
    const r = Math.floor(current / cols);
    const c = current % cols;
    for (const direction of DIRECTION_ORDER) {
      const delta = DIRECTIONS[direction];
      const nr = r + delta.dr;
      const nc = c + delta.dc;
      if (nr < 0 || nc < 0 || nr >= state.rows || nc >= cols) continue;
      const next = nr * cols + nc;
      if (seen[next] || !isFloor(next) || boxes.has(next)) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return { seen, min };
}

function isDeadlocked(boxes: ReadonlySet<number>, analysis: BoardAnalysis, cols: number): boolean {
  for (const box of boxes) {
    if (analysis.targets.has(box)) continue;
    if (!analysis.live[box]) return true;
  }

  // Simple freeze deadlock: a 2x2 square made only of walls and boxes can
  // never be unpacked, so any off-target box in it is dead.
  for (const box of boxes) {
    const r = Math.floor(box / cols);
    const c = box % cols;
    for (const [dr, dc] of [
      [0, 0],
      [-1, 0],
      [0, -1],
      [-1, -1],
    ] as const) {
      const r0 = r + dr;
      const c0 = c + dc;
      if (r0 < 0 || c0 < 0) continue;
      let blocked = true;
      let anyBox = false;
      let allTargets = true;
      for (let rr = r0; rr <= r0 + 1 && blocked; rr += 1) {
        for (let cc = c0; cc <= c0 + 1; cc += 1) {
          const index = rr * cols + cc;
          if (boxes.has(index)) {
            anyBox = true;
            if (!analysis.targets.has(index)) allTargets = false;
          } else if (analysis.walls[index] === 0) {
            blocked = false;
            break;
          }
        }
      }
      if (blocked && anyBox && !allTargets) return true;
    }
  }
  return false;
}

/**
 * Finds the shortest push sequence with A* (boxes-to-targets distance
 * heuristic). Returns `solved: false` when the budget runs out or the level
 * is provably dead.
 */
export function solveLevel(state: BoardState, budget = 500_000): SolveResult {
  const cols = state.cols;
  const analysis = analyzeBoard(state);

  const boxes: number[] = [];
  for (let r = 0; r < state.rows; r += 1) {
    const row = state.grid[r];
    if (!row) continue;
    for (let c = 0; c < cols; c += 1) {
      const cell = row[c];
      if (!cell) continue;
      const index = r * cols + c;
      if (cell.block) boxes.push(index);
    }
  }
  boxes.sort((a, b) => a - b);

  const startPlayer = state.pusher.r * cols + state.pusher.c;
  const startBoxes: number[] = boxes;
  if (startBoxes.length !== analysis.targets.size) {
    return { solved: false, pushes: 0, path: [], nodes: 0 };
  }

  const heuristic = (boxList: readonly number[]): number => {
    let total = 0;
    for (const box of boxList) {
      if (analysis.targets.has(box)) continue;
      const d = analysis.dist[box] ?? -1;
      if (d < 0) return Number.POSITIVE_INFINITY;
      total += d;
    }
    return total;
  };

  const region = reachableRegion(state, startPlayer, new Set(startBoxes));
  const startKey = `${startBoxes.join(",")}|${region.min}`;
  const open = new MinHeap();
  open.push({
    f: heuristic(startBoxes),
    g: 0,
    boxes: startBoxes,
    player: startPlayer,
    key: startKey,
    parent: null,
    push: null,
  });
  const best = new Map<string, number>([[startKey, 0]]);
  let nodes = 0;

  while (open.size > 0) {
    const node = open.pop();
    if (!node) break;
    if (node.g > (best.get(node.key) ?? Number.POSITIVE_INFINITY)) continue;
    nodes += 1;
    if (nodes > budget) break;

    let onTarget = 0;
    for (const box of node.boxes) if (analysis.targets.has(box)) onTarget += 1;
    if (onTarget === analysis.targets.size) {
      const path: SokobanPush[] = [];
      let current: SearchNode | null = node;
      while (current?.parent) {
        if (current.push) path.push(current.push);
        current = current.parent;
      }
      path.reverse();
      return { solved: true, pushes: node.g, path, nodes };
    }

    const boxSet = new Set(node.boxes);
    const reach = reachableRegion(state, node.player, boxSet);

    for (const box of node.boxes) {
      const br = Math.floor(box / cols);
      const bc = box % cols;
      for (const direction of DIRECTION_ORDER) {
        const delta = DIRECTIONS[direction];
        const dr = br + delta.dr;
        const dc = bc + delta.dc;
        const behindR = br - delta.dr;
        const behindC = bc - delta.dc;
        if (dr < 0 || dc < 0 || dr >= state.rows || dc >= cols) continue;
        if (behindR < 0 || behindC < 0 || behindR >= state.rows || behindC >= cols) continue;
        const dest = dr * cols + dc;
        const behind = behindR * cols + behindC;
        if (boxSet.has(dest) || !reach.seen[behind]) continue;
        const destCell = state.grid[dr]?.[dc];
        if (!destCell || destCell.wall) continue;

        const nextBoxes = node.boxes.filter((entry) => entry !== box).concat(dest).sort((a, b) => a - b);
        const nextSet = new Set(nextBoxes);
        if (isDeadlocked(nextSet, analysis, cols)) continue;

        const nextRegion = reachableRegion(state, box, nextSet);
        const key = `${nextBoxes.join(",")}|${nextRegion.min}`;
        const g = node.g + 1;
        if (g >= (best.get(key) ?? Number.POSITIVE_INFINITY)) continue;
        best.set(key, g);
        open.push({
          f: g + heuristic(nextBoxes),
          g,
          boxes: nextBoxes,
          player: box,
          key,
          parent: node,
          push: { direction, from: box, to: dest },
        });
      }
    }
  }

  return { solved: false, pushes: 0, path: [], nodes };
}

/* =============================================================
 * Seeded RNG + endless generator (level 101+), ported from the legacy game.
 * Reverse-pull generation guarantees solvability.
 * ============================================================= */

export function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function levelSeed(levelNum: number): number {
  let hash = 2166136261 ^ (levelNum * 2654435761);
  hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return (hash ^ (hash >>> 16)) >>> 0;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = items[i];
    const b = items[j];
    if (a === undefined || b === undefined) continue;
    items[i] = b;
    items[j] = a;
  }
  return items;
}

function inBoundsGrid(grid: readonly (readonly Cell[])[], r: number, c: number): boolean {
  return r >= 0 && c >= 0 && r < grid.length && c < (grid[0]?.length ?? 0);
}

function isFreeForPull(grid: readonly (readonly Cell[])[], r: number, c: number): boolean {
  if (!inBoundsGrid(grid, r, c)) return false;
  const cell = grid[r]?.[c];
  return Boolean(cell && !cell.wall && !cell.block);
}

function randomReverseMove(grid: Cell[][], pusher: Position, random: () => number): boolean {
  const directions = shuffle(DIRECTION_ORDER.slice(), random);
  for (const direction of directions) {
    const delta = DIRECTIONS[direction];
    const nr = pusher.r + delta.dr;
    const nc = pusher.c + delta.dc;
    if (!inBoundsGrid(grid, nr, nc)) continue;
    const next = grid[nr]?.[nc];
    if (!next || next.wall) continue;
    if (next.block) {
      const br = pusher.r - delta.dr;
      const bc = pusher.c - delta.dc;
      if (isFreeForPull(grid, br, bc)) {
        next.block = false;
        const here = grid[pusher.r]?.[pusher.c];
        if (here) here.block = true;
        pusher.r = br;
        pusher.c = bc;
        return true;
      }
    } else {
      pusher.r = nr;
      pusher.c = nc;
      return true;
    }
  }
  return false;
}

function countOnTargets(grid: readonly (readonly Cell[])[]): number {
  let count = 0;
  for (const row of grid) for (const cell of row) if (cell.target && cell.block) count += 1;
  return count;
}

function countTargets(grid: readonly (readonly Cell[])[]): number {
  let count = 0;
  for (const row of grid) for (const cell of row) if (cell.target) count += 1;
  return count;
}

export function gridToMap(grid: readonly (readonly Cell[])[], pusher: Position): string[] {
  return grid.map((row, r) =>
    row
      .map((cell, c) => {
        if (cell.wall) return "#";
        const isPusher = pusher.r === r && pusher.c === c;
        if (cell.target && cell.block) return "&";
        if (cell.target && isPusher) return "+";
        if (cell.target) return "*";
        if (cell.block) return "$";
        if (isPusher) return "@";
        return " ";
      })
      .join(""),
  );
}

function hasDeadCorner(grid: readonly (readonly Cell[])[]): boolean {
  for (let r = 0; r < grid.length; r += 1) {
    const row = grid[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c += 1) {
      const cell = row[c];
      if (!cell || !cell.block || cell.target) continue;
      const up = !inBoundsGrid(grid, r - 1, c) || Boolean(grid[r - 1]?.[c]?.wall);
      const down = !inBoundsGrid(grid, r + 1, c) || Boolean(grid[r + 1]?.[c]?.wall);
      const left = !inBoundsGrid(grid, r, c - 1) || Boolean(grid[r]?.[c - 1]?.wall);
      const right = !inBoundsGrid(grid, r, c + 1) || Boolean(grid[r]?.[c + 1]?.wall);
      if ((up || down) && (left || right)) return true;
    }
  }
  return false;
}

export interface GeneratedLevel {
  id: number;
  name: string;
  par: number;
  map: string[];
  endless: true;
}

export function generateEndlessLevel(levelNum: number): GeneratedLevel {
  const n = Math.max(101, Math.floor(levelNum));
  const random = mulberry32(levelSeed(n));
  const tier = n - 101;
  const width = 7 + Math.min(4, Math.floor(tier / 20));
  const height = 7 + Math.min(4, Math.floor((tier + 10) / 20));
  const boxCount = 2 + Math.min(4, Math.floor(tier / 15));
  const innerWalls = Math.min(8, 1 + Math.floor(tier / 10));
  const scrambleSteps = 80 + tier * 8;

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const grid: Cell[][] = [];
    for (let r = 0; r < height; r += 1) {
      const row: Cell[] = [];
      for (let c = 0; c < width; c += 1) {
        row.push({
          wall: r === 0 || c === 0 || r === height - 1 || c === width - 1,
          target: false,
          block: false,
        });
      }
      grid.push(row);
    }

    let placedWalls = 0;
    let wallTries = 0;
    while (placedWalls < innerWalls && wallTries < 200) {
      wallTries += 1;
      const r = 1 + Math.floor(random() * (height - 2));
      const c = 1 + Math.floor(random() * (width - 2));
      const cell = grid[r]?.[c];
      if (!cell || cell.wall) continue;
      cell.wall = true;
      let openNeighbours = 0;
      for (const direction of DIRECTION_ORDER) {
        const delta = DIRECTIONS[direction];
        const nr = r + delta.dr;
        const nc = c + delta.dc;
        if (inBoundsGrid(grid, nr, nc) && !grid[nr]?.[nc]?.wall) openNeighbours += 1;
      }
      if (openNeighbours < 2) {
        cell.wall = false;
        continue;
      }
      placedWalls += 1;
    }

    const floorCells: Position[] = [];
    for (let r = 1; r < height - 1; r += 1) {
      for (let c = 1; c < width - 1; c += 1) {
        if (!grid[r]?.[c]?.wall) floorCells.push({ r, c });
      }
    }
    if (floorCells.length < boxCount + 2) continue;
    shuffle(floorCells, random);

    const targets = floorCells.slice(0, boxCount);
    for (const target of targets) {
      const cell = grid[target.r]?.[target.c];
      if (!cell) continue;
      cell.target = true;
      cell.block = true;
    }
    const pusherCell = floorCells[boxCount];
    if (!pusherCell) continue;
    const pusher: Position = { r: pusherCell.r, c: pusherCell.c };

    for (let step = 0; step < scrambleSteps; step += 1) randomReverseMove(grid, pusher, random);

    const onTargets = countOnTargets(grid);
    const totalTargets = countTargets(grid);
    if (totalTargets !== boxCount) continue;
    if (onTargets === totalTargets) continue;
    if (hasDeadCorner(grid)) continue;
    if (grid[pusher.r]?.[pusher.c]?.block) continue;

    return {
      id: n,
      name: `Endless ${n - 100}`,
      par: Math.max(8, Math.round(scrambleSteps * 0.35 + boxCount * 4)),
      map: gridToMap(grid, pusher),
      endless: true,
    };
  }

  // Fallback: simple guaranteed room.
  const size = 7;
  const grid: Cell[][] = [];
  for (let r = 0; r < size; r += 1) {
    const row: Cell[] = [];
    for (let c = 0; c < size; c += 1) {
      row.push({
        wall: r === 0 || c === 0 || r === size - 1 || c === size - 1,
        target: false,
        block: false,
      });
    }
    grid.push(row);
  }
  const first = grid[2]?.[2];
  const second = grid[2]?.[4];
  if (first) {
    first.target = true;
    first.block = true;
  }
  if (second) {
    second.target = true;
    second.block = true;
  }
  const pusher: Position = { r: 4, c: 3 };
  const fallbackRandom = mulberry32(levelSeed(n) ^ 0x9e3779b9);
  for (let i = 0; i < 120; i += 1) randomReverseMove(grid, pusher, fallbackRandom);
  return { id: n, name: `Endless ${n - 100}`, par: 30, map: gridToMap(grid, pusher), endless: true };
}
