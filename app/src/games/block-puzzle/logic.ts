/*
 * Pure Block Puzzle rules, piece geometry and exact-cover solver, ported from
 * Gaming/block-puzzle.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */

export type Cell = readonly [row: number, col: number];
export type ShapeName = "L" | "T" | "I" | "S";
export type PieceColor = "green" | "red" | "blue" | "yellow";

export const BOARD_SIZE = 8;
export const BOARD_CELLS = BOARD_SIZE * BOARD_SIZE;

/** Legacy tetromino bases (normalized on first use). */
export const SHAPES: Readonly<Record<ShapeName, readonly Cell[]>> = {
  L: [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
  ],
  T: [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 1],
  ],
  I: [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
  S: [
    [0, 1],
    [0, 2],
    [1, 0],
    [1, 1],
  ],
};

const COLORS: readonly PieceColor[] = ["green", "red", "blue", "yellow"];
const SHAPE_NAMES: readonly ShapeName[] = ["L", "T", "I", "S"];

export interface PieceDef {
  readonly id: string;
  readonly color: PieceColor;
  readonly shape: ShapeName;
  readonly base: readonly Cell[];
}

/** The legacy roster: four colors x four shapes, 16 pieces in total. */
export const PIECES: readonly PieceDef[] = COLORS.flatMap((color) =>
  SHAPE_NAMES.map((shape) => ({
    id: `${color.charAt(0).toUpperCase()}${shape}`,
    color,
    shape,
    base: normalizeCells(SHAPES[shape]),
  })),
);

export const PIECE_BY_ID: Readonly<Record<string, PieceDef>> = Object.fromEntries(
  PIECES.map((piece) => [piece.id, piece]),
);

export function pieceById(id: string): PieceDef {
  const piece = PIECE_BY_ID[id];
  if (!piece) throw new Error(`Unknown block-puzzle piece: ${id}`);
  return piece;
}

/* ------------------------------- geometry --------------------------------- */

export function normalizeCells(cells: readonly Cell[]): Cell[] {
  if (cells.length === 0) return [];
  let minRow = Number.POSITIVE_INFINITY;
  let minCol = Number.POSITIVE_INFINITY;
  for (const [row, col] of cells) {
    if (row < minRow) minRow = row;
    if (col < minCol) minCol = col;
  }
  const normalized = cells.map(([row, col]) => [row - minRow, col - minCol] as Cell);
  normalized.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return normalized;
}

/** Clockwise quarter turn (same convention as the legacy game). */
export function rotateCells(cells: readonly Cell[]): Cell[] {
  return normalizeCells(cells.map(([row, col]) => [col, -row] as Cell));
}

export function flipCells(cells: readonly Cell[]): Cell[] {
  return normalizeCells(cells.map(([row, col]) => [row, -col] as Cell));
}

export function transformCells(cells: readonly Cell[], rot: number, flip: number): Cell[] {
  let next = cells.map(([row, col]) => [row, col] as Cell);
  if (flip) next = flipCells(next);
  const turns = ((rot % 4) + 4) % 4;
  for (let turn = 0; turn < turns; turn += 1) next = rotateCells(next);
  return normalizeCells(next);
}

export function cellsFor(id: string, rot: number, flip: number): Cell[] {
  return transformCells(pieceById(id).base, rot, flip);
}

export function pieceSize(cells: readonly Cell[]): { rows: number; cols: number } {
  let rows = 0;
  let cols = 0;
  for (const [row, col] of cells) {
    if (row + 1 > rows) rows = row + 1;
    if (col + 1 > cols) cols = col + 1;
  }
  return { rows, cols };
}

export interface PiecePlacement {
  id: string;
  x: number;
  y: number;
  rot: number;
  flip: number;
}

/** Board indexes covered by a placement (may be outside the board when invalid). */
export function placementIndexes(placement: PiecePlacement): number[] {
  return cellsFor(placement.id, placement.rot, placement.flip).map(
    ([row, col]) => (placement.y + row) * BOARD_SIZE + (placement.x + col),
  );
}

/* -------------------------------- board ----------------------------------- */

/** Row-major 8x8 board. `null` is empty, otherwise the id of the piece on it. */
export type Board = Array<string | null>;

export function boardIndex(row: number, col: number): number {
  return row * BOARD_SIZE + col;
}

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && col >= 0 && row < BOARD_SIZE && col < BOARD_SIZE;
}

export function emptyBoard(): Board {
  return new Array<string | null>(BOARD_CELLS).fill(null);
}

export function canPlace(
  board: readonly (string | null)[],
  cells: readonly Cell[],
  y: number,
  x: number,
  ignoreId: string | null = null,
): boolean {
  for (const [dr, dc] of cells) {
    const row = y + dr;
    const col = x + dc;
    if (!inBounds(row, col)) return false;
    const occupied = board[boardIndex(row, col)];
    if (occupied !== null && occupied !== undefined && occupied !== ignoreId) return false;
  }
  return true;
}

export function placeOnBoard(
  board: Board,
  id: string,
  cells: readonly Cell[],
  y: number,
  x: number,
): void {
  for (const [dr, dc] of cells) board[boardIndex(y + dr, x + dc)] = id;
}

export function removeFromBoard(
  board: Board,
  id: string,
  cells: readonly Cell[],
  y: number,
  x: number,
): void {
  for (const [dr, dc] of cells) {
    const index = boardIndex(y + dr, x + dc);
    if (board[index] === id) board[index] = null;
  }
}

export function boardFilled(board: readonly (string | null)[]): boolean {
  return board.every((cell) => cell !== null && cell !== undefined);
}

export function isWin(board: readonly (string | null)[], trayCount: number): boolean {
  return trayCount === 0 && boardFilled(board);
}

/* ------------------------------ scoring/time ------------------------------- */

/** Legacy star rule: 3 = clean and fast, 2 = one hint or slow, 1 = the rest. */
export function starsFor(hintsUsed: number, elapsedSec: number, parTimeSec: number): number {
  if (hintsUsed === 0 && elapsedSec <= parTimeSec) return 3;
  if (hintsUsed <= 1 || elapsedSec > parTimeSec) return 2;
  return 1;
}

/* -------------------------------- solver ---------------------------------- */

export interface PlacementOption extends PiecePlacement {
  /** Row-major board indexes covered by the piece. */
  cells: readonly number[];
}

function buildPlacements(): Record<string, PlacementOption[]> {
  const out: Record<string, PlacementOption[]> = {};
  for (const piece of PIECES) {
    const seenForms = new Set<string>();
    const forms: Array<{ rot: number; flip: number; cells: Cell[] }> = [];
    for (let flip = 0; flip < 2; flip += 1) {
      for (let rot = 0; rot < 4; rot += 1) {
        const cells = cellsFor(piece.id, rot, flip);
        const key = cells.map(([row, col]) => `${row},${col}`).join(";");
        if (seenForms.has(key)) continue;
        seenForms.add(key);
        forms.push({ rot, flip, cells });
      }
    }
    const options: PlacementOption[] = [];
    for (const form of forms) {
      const { rows, cols } = pieceSize(form.cells);
      for (let y = 0; y <= BOARD_SIZE - rows; y += 1) {
        for (let x = 0; x <= BOARD_SIZE - cols; x += 1) {
          options.push({
            id: piece.id,
            x,
            y,
            rot: form.rot,
            flip: form.flip,
            cells: form.cells.map(([row, col]) => boardIndex(y + row, x + col)),
          });
        }
      }
    }
    out[piece.id] = options;
  }
  return out;
}

const PLACEMENTS_BY_ID: Readonly<Record<string, readonly PlacementOption[]>> = buildPlacements();

export function placementOptions(id: string): readonly PlacementOption[] {
  return PLACEMENTS_BY_ID[id] ?? [];
}

/** Canonical set of forms: equal signatures mean the two pieces are interchangeable. */
export function formSignature(id: string): string {
  const forms = new Set<string>();
  for (let flip = 0; flip < 2; flip += 1) {
    for (let rot = 0; rot < 4; rot += 1) {
      forms.add(cellsFor(id, rot, flip).map(([row, col]) => `${row},${col}`).join(";"));
    }
  }
  return [...forms].sort().join("|");
}

/**
 * Exact-cover search over the remaining empty cells. Returns how many
 * solutions were found, capped at `limit`.
 *
 * Pieces that share a form signature are interchangeable, so for existence
 * searches only the first unused piece of each signature is branched on.
 * Counting is symmetric too: callers that want a raw count can pass
 * `pruneSymmetry: false`.
 */
export function countBoardSolutions(
  locked: readonly PiecePlacement[],
  trayIds: readonly string[],
  limit = 1,
  pruneSymmetry = true,
): number {
  if (limit <= 0) return 0;

  const board = new Uint8Array(BOARD_CELLS);
  let preFilled = 0;
  for (const piece of locked) {
    for (const [row, col] of cellsFor(piece.id, piece.rot, piece.flip)) {
      if (!inBounds(piece.y + row, piece.x + col)) return 0;
      const index = boardIndex(piece.y + row, piece.x + col);
      if (board[index] === 1) return 0;
      board[index] = 1;
      preFilled += 1;
    }
  }

  // Every piece in the roster is a tetromino.
  if (trayIds.length * 4 !== BOARD_CELLS - preFilled) return 0;

  const options: PlacementOption[][] = [];
  for (const id of trayIds) {
    const list = placementOptions(id).filter((option) => option.cells.every((index) => board[index] === 0));
    if (list.length === 0) return 0;
    options.push(list);
  }

  const byCell: number[][][] = options.map((list) => {
    const perCell: number[][] = Array.from({ length: BOARD_CELLS }, () => []);
    list.forEach((option, optionIndex) => {
      for (const index of option.cells) perCell[index]?.push(optionIndex);
    });
    return perCell;
  });
  const signatures = trayIds.map((id) => formSignature(id));
  const used = new Array<boolean>(options.length).fill(false);
  let filled = preFilled;
  let found = 0;

  const firstEmpty = (): number => {
    for (let index = 0; index < BOARD_CELLS; index += 1) if (board[index] === 0) return index;
    return -1;
  };

  const dfs = (): void => {
    if (found >= limit) return;
    if (filled === BOARD_CELLS) {
      found += 1;
      return;
    }
    const target = firstEmpty();
    if (target < 0) {
      found += 1;
      return;
    }
    const triedSignatures = new Set<string>();
    for (let piece = 0; piece < options.length; piece += 1) {
      if (used[piece]) continue;
      if (pruneSymmetry) {
        const signature = signatures[piece] ?? "";
        if (triedSignatures.has(signature)) continue;
        triedSignatures.add(signature);
      }
      const covering = byCell[piece]?.[target];
      if (!covering) continue;
      for (const optionIndex of covering) {
        const option = options[piece]?.[optionIndex];
        if (!option) continue;
        if (!option.cells.every((index) => board[index] === 0)) continue;
        used[piece] = true;
        for (const index of option.cells) board[index] = 1;
        filled += option.cells.length;
        dfs();
        filled -= option.cells.length;
        for (const index of option.cells) board[index] = 0;
        used[piece] = false;
        if (found >= limit) return;
      }
    }
  };

  dfs();
  return found;
}

export function boardIsSolvable(locked: readonly PiecePlacement[], trayIds: readonly string[]): boolean {
  return countBoardSolutions(locked, trayIds, 1) > 0;
}

/* ------------------------------ endless RNG -------------------------------- */

/** Legacy xorshift32 PRNG (bpzSeed): seed mixed with the golden-ratio constant. */
export function xorshift32(seed: number): () => number {
  let x = (seed | 0) ^ 0x9e3779b9;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/** Legacy Fisher-Yates shuffle (bpzShuffle). */
export function shuffleWith<T>(items: readonly T[], random: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }
  return out;
}
