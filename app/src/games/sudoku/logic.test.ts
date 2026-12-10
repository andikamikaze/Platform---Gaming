import { describe, expect, it } from "vitest";
import {
  ALL_DIGITS_MASK,
  CELLS,
  candidateMask,
  countSolutions,
  createSeededRandom,
  generatePuzzle,
  generateSolution,
  gridToText,
  isSolvedGrid,
  isValidGrid,
  parseGrid,
  peerIndexes,
  solveGrid,
} from "./logic";

const EASY_PUZZLE =
  "009305000008040015502791830140860002023509460900014083054937108280050300000408600";
const EASY_SOLUTION =
  "419385276738642915562791834145863792823579461976214583654937128287156349391428657";

describe("sudoku grid helpers", () => {
  it("parses and serialises legacy 81-character grids", () => {
    const grid = parseGrid(EASY_PUZZLE);
    expect(grid).toHaveLength(CELLS);
    expect(grid[0]).toBe(0);
    expect(grid[2]).toBe(9);
    expect(gridToText(grid)).toBe(EASY_PUZZLE);
  });

  it("detects duplicate digits in rows, columns and boxes", () => {
    const valid = parseGrid(EASY_PUZZLE);
    expect(isValidGrid(valid)).toBe(true);
    const rowClash = valid.slice();
    rowClash[0] = 3; // same digit as cell 3 in row 0
    expect(isValidGrid(rowClash)).toBe(false);
    const colClash = valid.slice();
    colClash[0] = 1; // 1 already sits in column 0
    expect(isValidGrid(colClash)).toBe(false);
    const boxClash = valid.slice();
    boxClash[0] = 8; // 8 already sits in the top-left box
    expect(isValidGrid(boxClash)).toBe(false);
  });

  it("only accepts a complete valid board as solved", () => {
    expect(isSolvedGrid(parseGrid(EASY_SOLUTION))).toBe(true);
    expect(isSolvedGrid(parseGrid(EASY_PUZZLE))).toBe(false);
  });

  it("computes candidate masks for an empty cell", () => {
    const grid = parseGrid(EASY_PUZZLE);
    const empty = grid.findIndex((value) => value === 0);
    const mask = candidateMask(grid, empty);
    expect(mask & ~ALL_DIGITS_MASK).toBe(0);
    expect(mask).toBeGreaterThan(0);
    for (let digit = 1; digit <= 9; digit += 1) {
      if (!(mask & (1 << digit))) continue;
      const copy = grid.slice();
      copy[empty] = digit;
      expect(isValidGrid(copy)).toBe(true);
    }
    expect(candidateMask(grid, 2)).toBe(0); // filled cells have no candidates
  });

  it("lists the twenty peers of a cell without itself", () => {
    const peers = peerIndexes(40);
    expect(peers).toHaveLength(20);
    expect(peers).not.toContain(40);
    expect(new Set(peers).size).toBe(20);
  });
});

describe("sudoku solver", () => {
  it("solves the legacy easy puzzle", () => {
    const solution = solveGrid(parseGrid(EASY_PUZZLE));
    expect(solution).not.toBeNull();
    expect(gridToText(solution ?? [])).toBe(EASY_SOLUTION);
    expect(countSolutions(parseGrid(EASY_PUZZLE), 2)).toBe(1);
  });

  it("counts multiple solutions on an open board", () => {
    expect(countSolutions(new Array<number>(CELLS).fill(0), 2)).toBe(2);
  });

  it("rejects contradictory givens", () => {
    const grid = new Array<number>(CELLS).fill(0);
    grid[0] = 5;
    grid[1] = 5;
    expect(countSolutions(grid, 2)).toBe(0);
    expect(solveGrid(grid)).toBeNull();
  });
});

describe("sudoku generator", () => {
  it("keeps the seeded RNG reproducible", () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    const a = [first(), first(), first()];
    const b = [second(), second(), second()];
    expect(a).toEqual(b);
  });

  it("generates a complete valid solution", () => {
    const solution = generateSolution(createSeededRandom(7));
    expect(isSolvedGrid(solution)).toBe(true);
  });

  it("is deterministic per seed and always unique", () => {
    const first = generatePuzzle(1234, 40);
    const second = generatePuzzle(1234, 40);
    expect(first.puzzle).toEqual(second.puzzle);
    expect(first.solution).toEqual(second.solution);
    expect(first.givens).toBe(second.givens);
    expect(isSolvedGrid(first.solution)).toBe(true);
    expect(countSolutions(first.puzzle, 2)).toBe(1);
    for (let index = 0; index < CELLS; index += 1) {
      const given = first.puzzle[index] ?? 0;
      if (given !== 0) expect(first.solution[index]).toBe(given);
    }
  });
});
