/*
 * Pure Color Block rules, piece geometry, tray RNG and score-attack solver,
 * ported from Gaming/color-block.js. No Phaser, no DOM: reused by the scene,
 * the level campaign and the unit tests.
 */

/** Legacy cells are [x, y] pairs (x = column, y = row). */
export type Cell = readonly [x: number, y: number];
export type BoardCell = string | null;
export type Board = BoardCell[];

export const GRID = 9;
export const BOARD_CELLS = GRID * GRID;
export const TRAY_SIZE = 3;
export const NEIGHBORS: readonly Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export interface ShapeFamily {
  readonly fam: string;
  readonly color: string;
  readonly cells: readonly Cell[];
}

export interface Shape {
  readonly id: string;
  readonly fam: string;
  readonly color: string;
  readonly cells: readonly Cell[];
  readonly index: number;
}

export interface ClearedCell {
  x: number;
  y: number;
  color: string;
}

export interface ClearResult {
  board: Board;
  cleared: ClearedCell[];
  lines: number;
  gained: number;
}

export interface BoardState {
  board: Board;
  tray: readonly (string | null)[];
}

export interface MoveHint {
  slot: number;
  shapeId: string;
  x: number;
  y: number;
}

/* ------------------------------ shape roster ------------------------------ */

/* Ported verbatim from the legacy FAMILIES table. */
export const FAMILIES: readonly ShapeFamily[] = [
  { fam: "dot", color: "#06b6d4", cells: [[0, 0]] },
  { fam: "I2", color: "#eab308", cells: [[0, 0], [1, 0]] },
  { fam: "I3", color: "#8b5cf6", cells: [[0, 0], [1, 0], [2, 0]] },
  { fam: "I4", color: "#3b82f6", cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { fam: "I5", color: "#0ea5e9", cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },
  { fam: "O2", color: "#22c55e", cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  {
    fam: "O3",
    color: "#ef4444",
    cells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
  },
  { fam: "R23", color: "#60a5fa", cells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
  { fam: "L3", color: "#f97316", cells: [[0, 0], [1, 0], [0, 1]] },
  { fam: "L4", color: "#fb923c", cells: [[0, 0], [0, 1], [0, 2], [1, 2]] },
  { fam: "J4", color: "#f472b6", cells: [[1, 0], [1, 1], [1, 2], [0, 2]] },
  { fam: "T4", color: "#a78bfa", cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
  { fam: "S4", color: "#34d399", cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { fam: "Z4", color: "#f87171", cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  { fam: "C3", color: "#14b8a6", cells: [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]] },
  { fam: "X5", color: "#d946ef", cells: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]] },
  { fam: "I6", color: "#0284c7", cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]] },
  { fam: "L5", color: "#ea580c", cells: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]] },
  { fam: "J5", color: "#db2777", cells: [[1, 0], [1, 1], [1, 2], [1, 3], [0, 3]] },
  { fam: "T5", color: "#7c3aed", cells: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]] },
  { fam: "U5", color: "#0891b2", cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1], [2, 0]] },
  { fam: "P5", color: "#65a30d", cells: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]] },
  { fam: "S5", color: "#059669", cells: [[1, 0], [2, 0], [0, 1], [1, 1], [0, 2]] },
  { fam: "Z5", color: "#e11d48", cells: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]] },
  {
    fam: "R24",
    color: "#2563eb",
    cells: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1]],
  },
  { fam: "V5", color: "#d97706", cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
  { fam: "W5", color: "#ae8b0d", cells: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]] },
];

const EASY_FAMILIES = new Set(["dot", "I2", "L3", "O2"]);

/** All unique rotations of a shape, normalized to the top-left corner. */
export function rotationsOf(cells: readonly Cell[]): Cell[][] {
  const out: Cell[][] = [];
  const seen = new Set<string>();
  let cur: Cell[] = cells.map(([x, y]) => [x, y] as Cell);
  for (let turn = 0; turn < 4; turn += 1) {
    const minX = Math.min(...cur.map((cell) => cell[0]));
    const minY = Math.min(...cur.map((cell) => cell[1]));
    const norm: Cell[] = cur.map(([x, y]) => [x - minX, y - minY] as Cell);
    const key = norm
      .slice()
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .map((cell) => cell.join(","))
      .join(";");
    if (!seen.has(key)) {
      seen.add(key);
      out.push(norm);
    }
    cur = norm.map(([x, y]) => [-y, x] as Cell);
  }
  return out;
}

function buildRoster(): { shapes: Shape[]; rotations: Map<string, Shape[]> } {
  const shapes: Shape[] = [];
  const rotations = new Map<string, Shape[]>();
  for (const family of FAMILIES) {
    const list = rotationsOf(family.cells).map(
      (cells, index): Shape => ({
        id: `${family.fam}-${index}`,
        fam: family.fam,
        color: family.color,
        cells,
        index,
      }),
    );
    rotations.set(family.fam, list);
    shapes.push(...list);
  }
  return { shapes, rotations };
}

const roster = buildRoster();

export const SHAPES: readonly Shape[] = roster.shapes;
export const SHAPE_BY_ID: Readonly<Record<string, Shape>> = Object.fromEntries(
  SHAPES.map((shape) => [shape.id, shape]),
);
export const ROTATIONS_BY_FAM: ReadonlyMap<string, readonly Shape[]> = roster.rotations;
export const EASY_POOL: readonly Shape[] = SHAPES.filter((shape) => EASY_FAMILIES.has(shape.fam));

export function shapeById(id: string): Shape | undefined {
  return SHAPE_BY_ID[id];
}

/** Bounding box of a shape in cells. */
export function shapeSize(cells: readonly Cell[]): { cols: number; rows: number } {
  let cols = 0;
  let rows = 0;
  for (const [x, y] of cells) {
    if (x + 1 > cols) cols = x + 1;
    if (y + 1 > rows) rows = y + 1;
  }
  return { cols, rows };
}

/** Next (dir = 1) or previous (dir = -1) rotation id of a shape. */
export function nextRotation(id: string, dir: 1 | -1): string {
  const shape = SHAPE_BY_ID[id];
  if (!shape) return id;
  const list = ROTATIONS_BY_FAM.get(shape.fam);
  if (!list || list.length < 2) return id;
  const next = list[(shape.index + dir + list.length) % list.length];
  return next ? next.id : id;
}

export function rotationCount(id: string): number {
  const shape = SHAPE_BY_ID[id];
  if (!shape) return 0;
  return ROTATIONS_BY_FAM.get(shape.fam)?.length ?? 0;
}

/* -------------------------------- geometry -------------------------------- */

export function boardIndex(x: number, y: number): number {
  return y * GRID + x;
}

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < GRID && y < GRID;
}

export function emptyBoard(): Board {
  return new Array<BoardCell>(BOARD_CELLS).fill(null);
}

export function fitsAt(board: readonly BoardCell[], cells: readonly Cell[], gx: number, gy: number): boolean {
  for (const [cx, cy] of cells) {
    const x = gx + cx;
    const y = gy + cy;
    if (!inBounds(x, y)) return false;
    if (board[boardIndex(x, y)]) return false;
  }
  return true;
}

export function fitsAnywhere(board: readonly BoardCell[], cells: readonly Cell[]): boolean {
  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (fitsAt(board, cells, x, y)) return true;
    }
  }
  return false;
}

/** Every unique rotation of a shape id (at least the shape itself). */
export function variantsOf(id: string): readonly Shape[] {
  const shape = SHAPE_BY_ID[id];
  if (!shape) return [];
  return ROTATIONS_BY_FAM.get(shape.fam) ?? [shape];
}

/** True when any rotation of the shape fits the board. */
export function fitsAnywhereRotated(board: readonly BoardCell[], id: string): boolean {
  return variantsOf(id).some((shape) => fitsAnywhere(board, shape.cells));
}

/** Clears every full row and column at once; reports the wiped cells for FX. */
export function clearLines(board: Board): ClearResult {
  const rows: number[] = [];
  const cols: number[] = [];
  for (let y = 0; y < GRID; y += 1) {
    let full = true;
    for (let x = 0; x < GRID; x += 1) {
      if (!board[boardIndex(x, y)]) {
        full = false;
        break;
      }
    }
    if (full) rows.push(y);
  }
  for (let x = 0; x < GRID; x += 1) {
    let full = true;
    for (let y = 0; y < GRID; y += 1) {
      if (!board[boardIndex(x, y)]) {
        full = false;
        break;
      }
    }
    if (full) cols.push(x);
  }
  const lines = rows.length + cols.length;
  if (lines === 0) return { board, cleared: [], lines: 0, gained: 0 };

  const next = board.slice();
  const cleared: ClearedCell[] = [];
  const wipe = (x: number, y: number): void => {
    const color = next[boardIndex(x, y)];
    if (color) {
      cleared.push({ x, y, color });
      next[boardIndex(x, y)] = null;
    }
  };
  for (const y of rows) for (let x = 0; x < GRID; x += 1) wipe(x, y);
  for (const x of cols) for (let y = 0; y < GRID; y += 1) wipe(x, y);
  return { board: next, cleared, lines, gained: 10 * lines + 5 * lines * (lines - 1) };
}

/* ---------------------------------- RNG ----------------------------------- */

/** Legacy mulberry32 PRNG. */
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

/** Three deterministic tray pieces; `easy` restricts the pool like the cheat. */
export function randTray(easy: boolean, rng: () => number): string[] {
  const pool = easy ? EASY_POOL : SHAPES;
  const tray: string[] = [];
  for (let slot = 0; slot < TRAY_SIZE; slot += 1) {
    const pick = pool[Math.floor(rng() * pool.length)];
    tray.push(pick ? pick.id : "dot-0");
  }
  return tray;
}

/**
 * Necessary playability check for a level seed: every piece of the opening
 * tray has at least one rotation that fits the empty board. A score-attack
 * level has no enumerable solution set, so this is the structural guard used
 * by the campaign validator.
 */
export function openingPlayable(seed: number): boolean {
  const rng = mulberry32((seed || 1) + 7);
  const tray = randTray(false, rng);
  const board = emptyBoard();
  return tray.every((id) => fitsAnywhereRotated(board, id));
}

/* --------------------------------- hint AI -------------------------------- */

export interface MoveWeights {
  size: number;
  gain: number;
  mobility: number;
  holes: number;
}

export const DEFAULT_MOVE_WEIGHTS: MoveWeights = { size: 1, gain: 1.4, mobility: 0.3, holes: 0.15 };

/**
 * Heuristic "best move" ported from the legacy cheat: reward piece size,
 * cleared-line score and remaining tray mobility, punish enclosed holes.
 * Deterministic tie-breaking (slot, then row, then column) replaces the jitter.
 */
export function bestMove(
  state: BoardState,
  weights: MoveWeights = DEFAULT_MOVE_WEIGHTS,
  allowRotation = false,
): MoveHint | null {
  let best: MoveHint | null = null;
  let bestValue = Number.NEGATIVE_INFINITY;

  state.tray.forEach((id, slot) => {
    const shape = id ? SHAPE_BY_ID[id] : undefined;
    if (!shape) return;
    const variants = allowRotation ? (ROTATIONS_BY_FAM.get(shape.fam) ?? [shape]) : [shape];
    for (const variant of variants) {
      for (let gy = 0; gy < GRID; gy += 1) {
        for (let gx = 0; gx < GRID; gx += 1) {
          if (!fitsAt(state.board, variant.cells, gx, gy)) continue;
          const next = state.board.slice();
          for (const [cx, cy] of variant.cells) next[boardIndex(gx + cx, gy + cy)] = shape.color;
          const result = clearLines(next);

          let rest = 0;
          state.tray.forEach((otherId, otherSlot) => {
            if (otherSlot === slot || !otherId) return;
            const other = SHAPE_BY_ID[otherId];
            if (other && fitsAnywhere(result.board, other.cells)) rest += 1;
          });

          let holes = 0;
          for (let y = 0; y < GRID; y += 1) {
            for (let x = 0; x < GRID; x += 1) {
              if (result.board[boardIndex(x, y)]) continue;
              const closed = NEIGHBORS.every(([dx, dy]) => {
                const nx = x + dx;
                const ny = y + dy;
                return nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || Boolean(result.board[boardIndex(nx, ny)]);
              });
              if (closed) holes += 1;
            }
          }

          const value =
            variant.cells.length * weights.size +
            result.gained * weights.gain +
            rest * weights.mobility -
            holes * weights.holes;
          if (value > bestValue) {
            bestValue = value;
            best = { slot, shapeId: variant.id, x: gx, y: gy };
          }
        }
      }
    }
  });

  return best;
}

/* --------------------------------- solver --------------------------------- */

/** Score-attack goal: reach the target score (and line count) before deadlocking. */
export interface LevelGoal {
  targetScore: number;
  targetLines: number;
  seed: number;
}

export interface PlayPolicy {
  size: number;
  gain: number;
  progress: number;
  bottom: number;
  contact: number;
  holes: number;
}

export interface PlayResult {
  won: boolean;
  score: number;
  lines: number;
  moves: number;
  policyIndex: number;
}

/** Deterministic greedy policies tried in order by the solver. */
export const PLAY_POLICIES: readonly PlayPolicy[] = [
  { size: 1, gain: 10, progress: 20, bottom: 1, contact: 0.5, holes: 6 },
  { size: 0.5, gain: 4, progress: 10, bottom: 2, contact: 0.3, holes: 8 },
  { size: 1, gain: 2, progress: 5, bottom: 3, contact: 1, holes: 12 },
  { size: 0.5, gain: 6, progress: 20, bottom: 0, contact: 0, holes: 6 },
  { size: 0.5, gain: 8, progress: 10, bottom: 1, contact: 1, holes: 4 },
  { size: 1, gain: 8, progress: 30, bottom: 2, contact: 0.8, holes: 10 },
  { size: 2, gain: 12, progress: 15, bottom: 1.5, contact: 0.6, holes: 8 },
];

function playWithPolicy(goal: LevelGoal, policy: PlayPolicy, maxMoves: number): Omit<PlayResult, "policyIndex"> {
  const board = emptyBoard();
  const rowCount = new Array<number>(GRID).fill(0);
  const colCount = new Array<number>(GRID).fill(0);
  const rng = mulberry32((goal.seed || 1) + 7);
  const tray: Array<string | null> = [...randTray(false, rng)];
  let score = 0;
  let lines = 0;
  let moves = 0;

  const levelComplete = (): boolean =>
    score >= goal.targetScore && (goal.targetLines <= 0 || lines >= goal.targetLines);
  const hasAnyFit = (): boolean =>
    tray.some((id) => {
      const shape = id ? SHAPE_BY_ID[id] : undefined;
      if (!shape) return false;
      const variants = ROTATIONS_BY_FAM.get(shape.fam) ?? [shape];
      return variants.some((variant) => fitsAnywhere(board, variant.cells));
    });

  while (moves < maxMoves) {
    if (levelComplete()) return { won: true, score, lines, moves };
    if (!hasAnyFit()) return { won: false, score, lines, moves };

    let bestSlot = -1;
    let bestShapeId: string | null = null;
    let bestX = 0;
    let bestY = 0;
    let bestValue = Number.NEGATIVE_INFINITY;

    for (let slot = 0; slot < tray.length; slot += 1) {
      const id = tray[slot];
      const shape = id ? SHAPE_BY_ID[id] : undefined;
      if (!shape) continue;
      // A player may rotate a tray piece before placing it.
      const variants = ROTATIONS_BY_FAM.get(shape.fam) ?? [shape];
      for (const variant of variants) {
        for (let gy = 0; gy < GRID; gy += 1) {
          for (let gx = 0; gx < GRID; gx += 1) {
            if (!fitsAt(board, variant.cells, gx, gy)) continue;
            const rowAdded = new Map<number, number>();
            const colAdded = new Map<number, number>();
            for (const [cx, cy] of variant.cells) {
              rowAdded.set(gy + cy, (rowAdded.get(gy + cy) ?? 0) + 1);
              colAdded.set(gx + cx, (colAdded.get(gx + cx) ?? 0) + 1);
            }
            let completed = 0;
            let progressDelta = 0;
            for (const [row, added] of rowAdded) {
              const before = rowCount[row] ?? 0;
              const after = before + added;
              if (after === GRID) completed += 1;
              progressDelta += (after / GRID) ** 2 - (before / GRID) ** 2;
            }
            for (const [col, added] of colAdded) {
              const before = colCount[col] ?? 0;
              const after = before + added;
              if (after === GRID) completed += 1;
              progressDelta += (after / GRID) ** 2 - (before / GRID) ** 2;
            }
            const gained = completed > 0 ? 10 * completed + 5 * completed * (completed - 1) : 0;

            let sumY = 0;
            let contact = 0;
            const newHoles = new Set<number>();
            for (const [cx, cy] of variant.cells) {
              const x = gx + cx;
              const y = gy + cy;
              sumY += y;
              for (const [dx, dy] of NEIGHBORS) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
                if (board[boardIndex(nx, ny)]) {
                  contact += 1;
                  continue;
                }
                const index = boardIndex(nx, ny);
                if (newHoles.has(index)) continue;
                let closed = true;
                for (const [ex, ey] of NEIGHBORS) {
                  const ox = nx + ex;
                  const oy = ny + ey;
                  if (ox < 0 || oy < 0 || ox >= GRID || oy >= GRID) continue;
                  if (!board[boardIndex(ox, oy)]) {
                    closed = false;
                    break;
                  }
                }
                if (closed) newHoles.add(index);
              }
            }
            const bottom = sumY / variant.cells.length / (GRID - 1);
            const contactScore = contact / (variant.cells.length * 4);

            const value =
              variant.cells.length * policy.size +
              gained * policy.gain +
              progressDelta * policy.progress +
              bottom * policy.bottom +
              contactScore * policy.contact -
              newHoles.size * policy.holes;
            if (value > bestValue) {
              bestValue = value;
              bestSlot = slot;
              bestShapeId = variant.id;
              bestX = gx;
              bestY = gy;
            }
          }
        }
      }
    }

    if (bestSlot < 0) return { won: false, score, lines, moves };
    const shape = bestShapeId ? SHAPE_BY_ID[bestShapeId] : undefined;
    if (!shape) return { won: false, score, lines, moves };

    for (const [cx, cy] of shape.cells) {
      const x = bestX + cx;
      const y = bestY + cy;
      board[boardIndex(x, y)] = shape.color;
      rowCount[y] = (rowCount[y] ?? 0) + 1;
      colCount[x] = (colCount[x] ?? 0) + 1;
    }
    score += shape.cells.length;

    const fullRows: number[] = [];
    for (let y = 0; y < GRID; y += 1) if (rowCount[y] === GRID) fullRows.push(y);
    const fullCols: number[] = [];
    for (let x = 0; x < GRID; x += 1) if (colCount[x] === GRID) fullCols.push(x);
    const cleared = fullRows.length + fullCols.length;
    for (const y of fullRows) {
      for (let x = 0; x < GRID; x += 1) {
        const index = boardIndex(x, y);
        if (board[index]) {
          board[index] = null;
          rowCount[y] = (rowCount[y] ?? 0) - 1;
          colCount[x] = (colCount[x] ?? 0) - 1;
        }
      }
    }
    for (const x of fullCols) {
      for (let y = 0; y < GRID; y += 1) {
        const index = boardIndex(x, y);
        if (board[index]) {
          board[index] = null;
          rowCount[y] = (rowCount[y] ?? 0) - 1;
          colCount[x] = (colCount[x] ?? 0) - 1;
        }
      }
    }
    score += 10 * cleared + 5 * cleared * (cleared - 1);
    lines += cleared;

    tray[bestSlot] = null;
    moves += 1;
    let trayEmpty = true;
    for (const piece of tray) {
      if (piece !== null) {
        trayEmpty = false;
        break;
      }
    }
    if (trayEmpty && !levelComplete()) {
      const refill = randTray(false, rng);
      for (let slot = 0; slot < tray.length; slot += 1) tray[slot] = refill[slot] ?? null;
    }
  }

  return { won: levelComplete(), score, lines, moves };
}

/**
 * Tries deterministic greedy policies until one reaches the goal. A `won`
 * result is a concrete witness playthrough; `false` means no policy found one.
 */
export function solveLevelGoal(
  goal: LevelGoal,
  options: { maxMoves?: number; policies?: readonly PlayPolicy[] } = {},
): PlayResult {
  const maxMoves = options.maxMoves ?? 1600;
  const policies = options.policies ?? PLAY_POLICIES;
  let best: PlayResult = { won: false, score: 0, lines: 0, moves: 0, policyIndex: -1 };
  for (let index = 0; index < policies.length; index += 1) {
    const policy = policies[index];
    if (!policy) continue;
    const result = playWithPolicy(goal, policy, maxMoves);
    const candidate: PlayResult = { ...result, policyIndex: index };
    if (candidate.won) return candidate;
    if (candidate.score > best.score) best = candidate;
  }
  return best;
}
