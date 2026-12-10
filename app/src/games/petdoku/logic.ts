/*
 * Pure Petdoku rules, solver and endless generator, ported from
 * Gaming/petdoku.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 *
 * Board: 6x6. Place six pets, each exactly once, one per row and one per
 * column, never orthogonally or diagonally adjacent. Color budgets:
 * brown <= 2, grey <= 1, white <= 2, orange <= 1.
 */

export const BOARD_SIZE = 6;
export const PET_COUNT = 6;
export const BOARD_CELLS = BOARD_SIZE * BOARD_SIZE;

export type PetKind = "brown" | "grey" | "white" | "orange";

export interface Pet {
  key: string;
  name: string;
  kind: PetKind;
}

export const PETS: readonly Pet[] = [
  { key: "dog", name: "Dog", kind: "brown" },
  { key: "bear", name: "Bear", kind: "brown" },
  { key: "cat", name: "Cat", kind: "grey" },
  { key: "rabbit", name: "Rabbit", kind: "white" },
  { key: "fox", name: "Fox", kind: "orange" },
  { key: "panda", name: "Panda", kind: "white" },
];

export const COLORS_BUDGET: Readonly<Record<PetKind, number>> = {
  brown: 2,
  grey: 1,
  white: 2,
  orange: 1,
};

/** One pet sitting on the grid. `a` is the pet index (0-5). */
export interface PetCell {
  r: number;
  c: number;
  a: number;
}

/** Row-major 36-cell board; -1 is empty, otherwise the pet index. */
export type Board = number[];

export interface PetMove {
  cell: number;
  pet: number;
}

export interface PlacementCheck {
  ok: boolean;
  reason: string;
}

export const OK: PlacementCheck = { ok: true, reason: "" };

export function cellRow(index: number): number {
  return Math.floor(index / BOARD_SIZE);
}

export function cellCol(index: number): number {
  return index % BOARD_SIZE;
}

export function cellIndex(row: number, col: number): number {
  return row * BOARD_SIZE + col;
}

export function coordName(index: number): string {
  return `${"ABCDEF"[cellCol(index)] ?? "?"}${cellRow(index) + 1}`;
}

export function emptyBoard(): Board {
  return new Array<number>(BOARD_CELLS).fill(-1);
}

export function boardCells(board: readonly number[]): PetCell[] {
  const cells: PetCell[] = [];
  for (let index = 0; index < board.length; index += 1) {
    const pet = board[index];
    if (pet !== undefined && pet >= 0) {
      cells.push({ r: cellRow(index), c: cellCol(index), a: pet });
    }
  }
  return cells;
}

export function placedCount(board: readonly number[]): number {
  let count = 0;
  for (const value of board) if ((value ?? -1) >= 0) count += 1;
  return count;
}

export function isBoardComplete(board: readonly number[]): boolean {
  return placedCount(board) === PET_COUNT;
}

/** True when nothing on the board sits next to (r, c), diagonals included. */
export function fitsAt(board: readonly number[], row: number, col: number): boolean {
  for (let r = Math.max(0, row - 1); r <= Math.min(BOARD_SIZE - 1, row + 1); r += 1) {
    for (let c = Math.max(0, col - 1); c <= Math.min(BOARD_SIZE - 1, col + 1); c += 1) {
      if ((board[cellIndex(r, c)] ?? -1) >= 0) return false;
    }
  }
  return true;
}

/** Pure validator, same rules as the legacy game. */
export function validatePlacement(cells: readonly PetCell[]): PlacementCheck {
  const rows = new Set<number>();
  const cols = new Set<number>();
  const pets = new Set<number>();
  const kinds: Record<PetKind, number> = { brown: 0, grey: 0, white: 0, orange: 0 };
  const accepted: PetCell[] = [];

  for (const entry of cells) {
    if (!entry || !Number.isInteger(entry.r) || !Number.isInteger(entry.c) || !Number.isInteger(entry.a)) {
      return { ok: false, reason: "Invalid pet entry" };
    }
    if (entry.r < 0 || entry.r >= BOARD_SIZE || entry.c < 0 || entry.c >= BOARD_SIZE) {
      return { ok: false, reason: "Outside the grid" };
    }
    if (entry.a < 0 || entry.a >= PET_COUNT) return { ok: false, reason: "Outside the grid" };
    const pet = PETS[entry.a];
    if (!pet) return { ok: false, reason: "Unknown pet" };
    if (pets.has(entry.a)) return { ok: false, reason: "Each pet can be used once" };
    if (rows.has(entry.r)) return { ok: false, reason: "Row already has a pet" };
    if (cols.has(entry.c)) return { ok: false, reason: "Column already has a pet" };
    if (kinds[pet.kind] >= COLORS_BUDGET[pet.kind]) return { ok: false, reason: "Color limit reached" };
    rows.add(entry.r);
    cols.add(entry.c);
    pets.add(entry.a);
    kinds[pet.kind] += 1;
    accepted.push({ r: entry.r, c: entry.c, a: entry.a });
  }

  for (let i = 0; i < accepted.length; i += 1) {
    for (let j = i + 1; j < accepted.length; j += 1) {
      const first = accepted[i];
      const second = accepted[j];
      if (!first || !second) continue;
      if (Math.abs(first.r - second.r) <= 1 && Math.abs(first.c - second.c) <= 1) {
        return { ok: false, reason: "Too close to another pet" };
      }
    }
  }
  return OK;
}

/* ------------------------- deterministic solver ------------------------- */

interface SearchState {
  board: Board;
  rows: boolean[];
  cols: boolean[];
  pets: boolean[];
  kinds: Record<PetKind, number>;
  placed: number;
}

function makeSearchState(givens: readonly PetCell[]): SearchState | null {
  if (!validatePlacement(givens).ok) return null;
  const state: SearchState = {
    board: emptyBoard(),
    rows: new Array<boolean>(BOARD_SIZE).fill(false),
    cols: new Array<boolean>(BOARD_SIZE).fill(false),
    pets: new Array<boolean>(PET_COUNT).fill(false),
    kinds: { brown: 0, grey: 0, white: 0, orange: 0 },
    placed: 0,
  };
  for (const entry of givens) {
    const pet = PETS[entry.a];
    if (!pet) return null;
    state.board[cellIndex(entry.r, entry.c)] = entry.a;
    state.rows[entry.r] = true;
    state.cols[entry.c] = true;
    state.pets[entry.a] = true;
    state.kinds[pet.kind] += 1;
    state.placed += 1;
  }
  return state;
}

function place(state: SearchState, cell: number, pet: number): void {
  const row = cellRow(cell);
  const col = cellCol(cell);
  const meta = PETS[pet];
  state.board[cell] = pet;
  state.rows[row] = true;
  state.cols[col] = true;
  state.pets[pet] = true;
  if (meta) state.kinds[meta.kind] += 1;
  state.placed += 1;
}

function unplace(state: SearchState, cell: number, pet: number): void {
  const row = cellRow(cell);
  const col = cellCol(cell);
  const meta = PETS[pet];
  state.board[cell] = -1;
  state.rows[row] = false;
  state.cols[col] = false;
  state.pets[pet] = false;
  if (meta) state.kinds[meta.kind] -= 1;
  state.placed -= 1;
}

/** Candidate cells for one pet: free row/column, no neighbours, color room. */
function candidateCells(state: SearchState, pet: number): number[] {
  const meta = PETS[pet];
  if (!meta) return [];
  if (state.kinds[meta.kind] >= COLORS_BUDGET[meta.kind]) return [];
  const cells: number[] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    if (state.rows[row]) continue;
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if (state.cols[col]) continue;
      if (!fitsAt(state.board, row, col)) continue;
      cells.push(cellIndex(row, col));
    }
  }
  return cells;
}

/** Backtracking with fewest-options-first; collects at most `limit` solutions. */
function search(
  state: SearchState,
  limit: number,
  random: (() => number) | null,
  out: PetCell[][],
): void {
  if (out.length >= limit) return;
  if (state.placed === PET_COUNT) {
    out.push(boardCells(state.board));
    return;
  }

  let chosenPet = -1;
  let chosenOptions: number[] | null = null;
  for (let pet = 0; pet < PET_COUNT; pet += 1) {
    if (state.pets[pet]) continue;
    const options = candidateCells(state, pet);
    if (options.length === 0) return;
    if (chosenOptions === null || options.length < chosenOptions.length) {
      chosenPet = pet;
      chosenOptions = options;
    }
  }
  if (chosenPet < 0 || chosenOptions === null) return;

  const ordered = random ? shuffleWith(chosenOptions, random) : chosenOptions;
  for (const cell of ordered) {
    place(state, cell, chosenPet);
    search(state, limit, random, out);
    unplace(state, cell, chosenPet);
    if (out.length >= limit) return;
  }
}

/**
 * Extends the current placement into a full valid solution (or null).
 * Deterministic by default; pass a seeded RNG to vary the solution.
 */
export function findSolution(
  cells: readonly PetCell[],
  random: (() => number) | null = null,
): PetCell[] | null {
  const state = makeSearchState(cells);
  if (!state) return null;
  const out: PetCell[][] = [];
  search(state, 1, random, out);
  return out[0] ?? null;
}

/** Counts distinct completions up to `limit` (2 is enough for uniqueness). */
export function countSolutions(cells: readonly PetCell[], limit = 2): number {
  if (limit <= 0) return 0;
  const state = makeSearchState(cells);
  if (!state) return 0;
  const out: PetCell[][] = [];
  search(state, limit, null, out);
  return out.length;
}

/* --------------------------- seeded randomness --------------------------- */

/** mulberry32: small, fast, deterministic across runs and platforms. */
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

export function shuffleWith<T>(items: readonly T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

/* ------------------------- moves, hints and bots ------------------------- */

/** Legal (cell, pet) pairs; unsafe pairs that trap the board are included. */
export function legalMoves(board: readonly number[]): PetMove[] {
  const cells = boardCells(board);
  const used = new Set(cells.map((entry) => entry.a));
  const rows = new Set(cells.map((entry) => entry.r));
  const cols = new Set(cells.map((entry) => entry.c));
  const kinds: Record<PetKind, number> = { brown: 0, grey: 0, white: 0, orange: 0 };
  for (const entry of cells) {
    const meta = PETS[entry.a];
    if (meta) kinds[meta.kind] += 1;
  }

  const moves: PetMove[] = [];
  for (let pet = 0; pet < PET_COUNT; pet += 1) {
    if (used.has(pet)) continue;
    const meta = PETS[pet];
    if (!meta || kinds[meta.kind] >= COLORS_BUDGET[meta.kind]) continue;
    for (let cell = 0; cell < BOARD_CELLS; cell += 1) {
      if ((board[cell] ?? -1) >= 0) continue;
      const row = cellRow(cell);
      const col = cellCol(cell);
      if (rows.has(row) || cols.has(col)) continue;
      if (!fitsAt(board, row, col)) continue;
      moves.push({ cell, pet });
    }
  }
  return moves;
}

export function hasMove(board: readonly number[]): boolean {
  return legalMoves(board).length > 0;
}

/** Legal moves that still leave a full solution reachable. */
export function safeMoves(board: readonly number[]): PetMove[] {
  const cells = boardCells(board);
  return legalMoves(board).filter((move) => {
    const candidate = cells.concat({ r: cellRow(move.cell), c: cellCol(move.cell), a: move.pet });
    return findSolution(candidate) !== null;
  });
}

/** Immutable placement with full rule validation. */
export function applyMove(board: readonly number[], cell: number, pet: number): Board | null {
  if (!Number.isInteger(cell) || cell < 0 || cell >= BOARD_CELLS) return null;
  if (!Number.isInteger(pet) || pet < 0 || pet >= PET_COUNT) return null;
  if ((board[cell] ?? -1) >= 0) return null;
  const candidate = boardCells(board);
  candidate.push({ r: cellRow(cell), c: cellCol(cell), a: pet });
  if (!validatePlacement(candidate).ok) return null;
  const next = board.slice();
  next[cell] = pet;
  return next;
}

/* ----------------------------- level helpers ----------------------------- */

/** Legacy fallback used when the random solver somehow fails. */
const FALLBACK_SOLUTION: readonly PetCell[] = [
  { r: 0, c: 0, a: 0 },
  { r: 1, c: 2, a: 1 },
  { r: 2, c: 4, a: 2 },
  { r: 3, c: 1, a: 3 },
  { r: 4, c: 3, a: 4 },
  { r: 5, c: 5, a: 5 },
];

/** One complete valid placement; deterministic when given a seeded RNG. */
export function generateSolution(random: () => number): PetCell[] {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const solution = findSolution([], random);
    if (solution) return solution;
  }
  return FALLBACK_SOLUTION.map((entry) => ({ ...entry }));
}

export function normalizeGivens(givens: readonly PetCell[]): PetCell[] {
  const out: PetCell[] = [];
  for (const entry of givens) {
    if (!Number.isInteger(entry.r) || !Number.isInteger(entry.c) || !Number.isInteger(entry.a)) continue;
    if (out.some((kept) => kept.a === entry.a || kept.r === entry.r || kept.c === entry.c)) continue;
    out.push({ r: entry.r, c: entry.c, a: entry.a });
  }
  return validatePlacement(out).ok ? out : [];
}

/**
 * Endless givens for level 101+: two fixed pets for the first twenty endless
 * levels, one for the next forty, then the open board. Seeded by level number,
 * so the same index always yields the same level.
 */
export function generateEndlessGivens(levelNum: number): PetCell[] {
  const tier = Math.max(0, levelNum - 101);
  const giveCount = tier < 20 ? 2 : tier < 60 ? 1 : 0;
  const random = createSeededRandom((levelNum * 2654435761) >>> 0);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const solution = generateSolution(random);
    const picked = shuffleWith(solution, random)
      .slice(0, giveCount)
      .map((entry) => ({ r: entry.r, c: entry.c, a: entry.a }));
    const givens = normalizeGivens(picked);
    if (givens.length !== giveCount) continue;
    if (findSolution(givens) !== null) return givens;
  }
  return [];
}
