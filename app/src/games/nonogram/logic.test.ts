import { describe, expect, it } from "vitest";
import {
  type Solution,
  cluesFrom,
  cluesOf,
  countSolutions,
  endlessSize,
  genSolutionSeeded,
  gridToSolution,
  matchesClue,
  mulberry32,
  solutionToGrid,
  solvePuzzle,
} from "./logic";

describe("nonogram rules", () => {
  it("encodes runs like the legacy game", () => {
    expect(cluesFrom([1, 1, 0, 1, 0, 0, 1, 1, 1])).toEqual([2, 1, 3]);
    expect(cluesFrom([0, 0, 0])).toEqual([]);
    // Anything that is not 1 counts as empty, including X marks.
    expect(cluesFrom([2, 1, 2])).toEqual([1]);
  });

  it("matches clues exactly", () => {
    expect(matchesClue([1, 1, 0, 1], [2, 1])).toBe(true);
    expect(matchesClue([1, 1, 0, 1], [1, 2])).toBe(false);
    expect(matchesClue([0, 0], [])).toBe(true);
  });

  it("round-trips grid strings and clue sets", () => {
    const solution = gridToSolution(["110", "101"]);
    expect(solution).toEqual([
      [1, 1, 0],
      [1, 0, 1],
    ]);
    expect(solutionToGrid(solution)).toEqual(["110", "101"]);
    const { rows, cols } = cluesOf(solution);
    expect(rows).toEqual([[2], [1, 1]]);
    expect(cols).toEqual([[2], [1], [1]]);
  });

  it("generates deterministic mirrored pictures with a seeded RNG", () => {
    const first = genSolutionSeeded(9, 9, mulberry32(42));
    const second = genSolutionSeeded(9, 9, mulberry32(42));
    expect(first).toEqual(second);
    for (const row of first) {
      expect(row).toEqual([...row].reverse());
      expect(row.some((value) => value === 1)).toBe(true);
    }
  });

  it("scales the endless board like the legacy game", () => {
    expect(endlessSize(101)).toEqual([9, 9]);
    expect(endlessSize(120)).toEqual([9, 9]);
    expect(endlessSize(121)).toEqual([10, 10]);
    expect(endlessSize(151)).toEqual([11, 11]);
    expect(endlessSize(201)).toEqual([12, 12]);
  });
});

describe("nonogram solver", () => {
  const picture: Solution = gridToSolution(["110", "101"]);
  const { rows, cols } = cluesOf(picture);

  it("solves a picture from its clues", () => {
    expect(solvePuzzle(rows, cols, 3, 2)).toEqual(picture);
  });

  it("counts solutions up to the limit", () => {
    expect(countSolutions(rows, cols, 3, 2, 2)).toBe(1);
    // Two permutation matrices satisfy this 2x2 puzzle; the count stops at the limit.
    expect(countSolutions([[1], [1]], [[1], [1]], 2, 2, 2)).toBe(2);
    expect(countSolutions([[1], [1]], [[1], [1]], 2, 2, 1)).toBe(1);
  });

  it("rejects contradictory clues", () => {
    expect(solvePuzzle([[3]], [[1]], 2, 1)).toBeNull();
    expect(countSolutions([[3]], [[1]], 2, 1, 2)).toBe(0);
  });
});
