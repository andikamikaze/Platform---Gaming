import { describe, expect, it } from "vitest";
import {
  type Clue,
  type Rect,
  countSolutions,
  findMoves,
  generateEndlessPuzzle,
  mulberry32,
  sameRect,
  solvePuzzle,
  validateRect,
} from "./logic";

const clue = (r: number, c: number, n: number): Clue => ({ r, c, n });

function tiles(w: number, h: number, rects: readonly Rect[]): boolean {
  const grid = Array.from({ length: h }, () => Array<number>(w).fill(0));
  for (const rect of rects) {
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        const row = grid[y];
        if (!row || row[x] !== 0) return false;
        row[x] = 1;
      }
    }
  }
  return grid.every((row) => row.every((value) => value === 1));
}

describe("shikaku rules", () => {
  it("accepts a box with one clue and matching area", () => {
    const state = { w: 2, h: 2, clues: [clue(0, 0, 4)], placed: [] };
    expect(validateRect(state, { x: 0, y: 0, w: 2, h: 2 }).ok).toBe(true);
  });

  it("rejects overlapping, out-of-bounds, empty and mismatched boxes", () => {
    const state = {
      w: 2,
      h: 2,
      clues: [clue(0, 0, 4)],
      placed: [{ x: 0, y: 0, w: 1, h: 1 }],
    };
    expect(validateRect(state, null).ok).toBe(false);
    expect(validateRect(state, { x: 0, y: 0, w: 2, h: 2 }).ok).toBe(false);
    expect(validateRect(state, { x: 1, y: 1, w: 2, h: 1 }).ok).toBe(false);
    expect(validateRect(state, { x: 1, y: 0, w: 1, h: 1 }).ok).toBe(false);
    expect(validateRect(state, { x: 0, y: 1, w: 2, h: 1 }).ok).toBe(false);
  });

  it("rejects a box that holds two clues", () => {
    const state = { w: 3, h: 1, clues: [clue(0, 0, 3), clue(0, 2, 1)], placed: [] };
    expect(validateRect(state, { x: 0, y: 0, w: 3, h: 1 }).ok).toBe(false);
  });

  it("lists every legal placement and none after the board fills", () => {
    const state = { w: 2, h: 2, clues: [clue(0, 0, 4)], placed: [] };
    const moves = findMoves(state);
    expect(moves).toHaveLength(1);
    expect(moves[0] && sameRect(moves[0], { x: 0, y: 0, w: 2, h: 2 })).toBe(true);

    const full = { ...state, placed: moves };
    expect(findMoves(full)).toHaveLength(0);
  });
});

describe("shikaku solver", () => {
  it("finds the unique tiling of a single clue", () => {
    const solution = solvePuzzle(2, 2, [clue(0, 0, 4)]);
    expect(solution).not.toBeNull();
    expect(solution && tiles(2, 2, solution)).toBe(true);
    expect(countSolutions(2, 2, [clue(0, 0, 4)], 2)).toBe(1);
  });

  it("counts symmetric alternatives up to the limit", () => {
    const clues = [clue(0, 0, 2), clue(1, 1, 2)];
    expect(countSolutions(2, 2, clues, 2)).toBe(2);
    expect(countSolutions(2, 2, clues, 10)).toBe(2);
  });

  it("returns zero for impossible or malformed boards", () => {
    expect(countSolutions(2, 2, [clue(0, 0, 3)], 2)).toBe(0);
    expect(countSolutions(2, 2, [], 2)).toBe(0);
    expect(countSolutions(0, 0, [clue(0, 0, 1)], 2)).toBe(0);
    expect(solvePuzzle(2, 2, [clue(0, 0, 3)])).toBeNull();
  });
});

describe("shikaku generator", () => {
  it("is deterministic per level index", () => {
    expect(generateEndlessPuzzle(101)).toEqual(generateEndlessPuzzle(101));
    expect(generateEndlessPuzzle(101)).not.toEqual(generateEndlessPuzzle(102));
  });

  it("builds a valid, uniquely solvable partition for every sampled level", () => {
    for (const index of [101, 102, 103, 110, 150, 300, 500, 1000]) {
      const puzzle = generateEndlessPuzzle(index);
      expect(puzzle.w * puzzle.h, String(index)).toBe(
        puzzle.clues.reduce((sum, item) => sum + item.n, 0),
      );
      expect(tiles(puzzle.w, puzzle.h, puzzle.solution), String(index)).toBe(true);
      for (const rect of puzzle.solution) {
        const inside = puzzle.clues.filter(
          (item) =>
            item.r >= rect.y &&
            item.r < rect.y + rect.h &&
            item.c >= rect.x &&
            item.c < rect.x + rect.w,
        );
        expect(inside, `${index} ${rect.x},${rect.y}`).toHaveLength(1);
        expect(inside[0]?.n, `${index} ${rect.x},${rect.y}`).toBe(rect.w * rect.h);
      }
      expect(countSolutions(puzzle.w, puzzle.h, puzzle.clues, 2), String(index)).toBe(1);
    }
  });

  it("uses a seeded RNG instead of Math.random", () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    const values = Array.from({ length: 5 }, () => first());
    expect(values).toEqual(Array.from({ length: 5 }, () => second()));
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});
