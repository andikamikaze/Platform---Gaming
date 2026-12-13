import { describe, expect, it } from "vitest";
import {
  SIZE,
  TYPES,
  type Grid,
  bestMove,
  clearCells,
  createRandom,
  createRngState,
  dealLevel,
  fallFill,
  findMatches,
  generateSolvableLevel,
  gridToTiles,
  hasAnyMove,
  makeBoard,
  nextRandom,
  resolveBoard,
  swapped,
  typeOf,
} from "./logic";

function grid(rows: number[][]): Grid {
  return rows.map((row) => [...row]);
}

/** r+c modulo 3: no matches and no swap can create one. */
function deadBoard(): Grid {
  return grid(Array.from({ length: SIZE }, (_, r) => Array.from({ length: SIZE }, (_, c) => (r + c) % 3)));
}

describe("food-match-swipe rules", () => {
  it("finds horizontal and vertical runs of three or more", () => {
    const board = grid([
      [0, 0, 0, 1, 2, 3, 4],
      [1, 2, 3, 4, 0, 1, 4],
      [2, 3, 4, 0, 1, 2, 4],
      [3, 4, 0, 1, 2, 3, 0],
      [4, 0, 1, 2, 3, 4, 1],
      [0, 1, 2, 3, 4, 0, 2],
      [1, 2, 3, 4, 0, 1, 3],
    ]);
    expect(findMatches(board)).toEqual([0, 1, 2, 6, 13, 20]);
  });

  it("reads either plain type numbers or tiles", () => {
    expect(typeOf(3)).toBe(3);
    expect(typeOf({ t: 1, id: 9 })).toBe(1);
    expect(typeOf(null)).toBeNull();
    expect(typeOf(undefined)).toBeNull();
  });

  it("swaps two cells without mutating the source", () => {
    const board = grid([
      [0, 1, 2],
      [3, 4, 5],
      [6, 0, 0],
    ]);
    const next = swapped(board, 0, 0, 1, 1);
    expect(next[0]?.[0]).toBe(4);
    expect(next[1]?.[1]).toBe(0);
    expect(board[0]?.[0]).toBe(0);
  });

  it("detects when no swap can match", () => {
    expect(hasAnyMove(deadBoard())).toBe(false);

    const live = deadBoard();
    const row = live[0];
    if (row) row.splice(0, 4, 0, 0, 1, 0);
    expect(hasAnyMove(live)).toBe(true);
  });

  it("clears cells and refills columns from the top", () => {
    const board = grid([
      [0, 1, 0, 0, 0, 0, 0],
      [2, 3, 0, 0, 0, 0, 0],
      [4, 5, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
    ]);
    const cleared = clearCells(board, [0, 1]);
    expect(cleared[0]?.[0]).toBeNull();
    expect(cleared[0]?.[1]).toBeNull();

    let next = 0;
    const filled = fallFill(cleared, () => {
      next += 1;
      return 100 + next;
    });
    expect(filled.flat().every((value) => value !== null)).toBe(true);
    expect(filled[2]?.[0]).toBe(4);
    expect(filled[1]?.[0]).toBe(2);
  });

  it("resolves cascades until the board has no matches", () => {
    const board = grid([
      [0, 0, 0, 1, 2, 3, 4],
      [1, 2, 3, 4, 0, 1, 2],
      [2, 3, 4, 0, 1, 2, 3],
      [3, 4, 0, 1, 2, 3, 4],
      [4, 0, 1, 2, 3, 4, 0],
      [0, 1, 2, 3, 4, 0, 1],
      [1, 2, 3, 4, 0, 1, 2],
    ]);
    const random = createRandom(1234);
    const result = resolveBoard(board, random);
    expect(findMatches(result.board)).toEqual([]);
    expect(result.cascades).toBeGreaterThanOrEqual(1);
    expect(result.cleared).toBeGreaterThanOrEqual(3);
    expect(result.byType.reduce((sum, count) => sum + count, 0)).toBe(result.cleared);
    expect(result.board.flat().every((value) => value !== null)).toBe(true);
  });

  it("picks an adjacent swap that creates a match", () => {
    const board = deadBoard();
    const row = board[0];
    if (row) row.splice(0, 4, 0, 0, 1, 0);
    const move = bestMove(board, 0, createRandom(7));
    expect(move).not.toBeNull();
    if (!move) return;
    expect(Math.abs(move.r1 - move.r2) + Math.abs(move.c1 - move.c2)).toBe(1);
    expect(findMatches(swapped(board, move.r1, move.c1, move.r2, move.c2)).length).toBeGreaterThan(0);
  });

  it("deals boards with no starting matches and a legal move", () => {
    const random = createRandom(42);
    const board = makeBoard(random);
    expect(findMatches(board)).toEqual([]);
    expect(hasAnyMove(board)).toBe(true);
    expect(board.flat().every((value) => value !== null && value >= 0 && value < TYPES)).toBe(true);
  });

  it("generates deterministic solvable boards", () => {
    const first = generateSolvableLevel(10007, 0, 8, 24);
    const second = generateSolvableLevel(10007, 0, 8, 24);
    expect(first).toEqual(second);
    expect(findMatches(first)).toEqual([]);
    expect(hasAnyMove(first)).toBe(true);
  });

  it("deals deterministic levels that reach the goal", () => {
    const first = dealLevel(10007, 0, 8, 24);
    const second = dealLevel(10007, 0, 8, 24);
    expect(first.grid).toEqual(second.grid);
    expect(first.seed).toBe(second.seed);
    expect(first.reached).toBe(second.reached);
    expect(first.reached).toBeGreaterThanOrEqual(8);
  });

  it("wraps a grid into uniquely identified tiles", () => {
    const tiles = gridToTiles(generateSolvableLevel(10007, 0, 8, 24), 1);
    const ids = tiles.board.flat().map((cell) => cell?.id ?? -1);
    expect(new Set(ids).size).toBe(SIZE * SIZE);
    expect(tiles.nextId).toBe(SIZE * SIZE + 1);
  });

  it("keeps the mulberry32 stream identical to the legacy closure", () => {
    const closure = createRandom(99);
    const state = createRngState(99);
    for (let i = 0; i < 8; i += 1) {
      expect(closure()).toBe(nextRandom(state));
    }
  });
});
