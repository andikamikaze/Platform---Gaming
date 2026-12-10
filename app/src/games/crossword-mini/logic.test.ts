import { describe, expect, it } from "vitest";
import {
  CELL_COUNT,
  WORDS,
  buildPuzzle,
  countClueSolutions,
  crisscross,
  generatePuzzle,
  mulberry32,
  puzzleFromSolution,
  slotMaps,
  solutionToSol,
  solveFromClues,
  validateCrosswordPuzzle,
} from "./logic";

describe("crossword-mini rules", () => {
  it("builds standard crossword numbering and slots", () => {
    const puzzle = buildPuzzle(new Array<string>(CELL_COUNT).fill("A"));
    expect(puzzle.total).toBe(25);
    expect(puzzle.numbers[0]).toBe(1);
    expect(puzzle.numbers[1]).toBe(2);
    expect(puzzle.numbers[5]).toBe(6);
    expect(puzzle.across).toHaveLength(5);
    expect(puzzle.down).toHaveLength(5);
    expect(puzzle.across.every((slot) => slot.len === 5)).toBe(true);
    expect(puzzle.down.every((slot) => slot.cells.length === 5)).toBe(true);
  });

  it("round-trips the legacy solution strings", () => {
    const sol = "BAG.OE.OILA.A.DRULE......";
    const puzzle = puzzleFromSolution(sol);
    expect(solutionToSol(puzzle.solution)).toBe(sol);
    expect(puzzle.total).toBe(15);
  });

  it("maps cells to their slots", () => {
    const puzzle = puzzleFromSolution("BAG.OE.OILA.A.DRULE......");
    const maps = slotMaps(puzzle);
    expect(maps.across[0]).toBe(0);
    expect(maps.across[3]).toBe(-1);
    expect(maps.down[4]).toBeGreaterThanOrEqual(0);
  });

  it("clues every white cell with a dictionary word", () => {
    const puzzle = puzzleFromSolution("BAG.OE.OILA.A.DRULE......");
    expect(validateCrosswordPuzzle(puzzle)).toEqual([]);
    for (const slot of [...puzzle.across, ...puzzle.down]) {
      expect(WORDS[slot.word], slot.word).toBeTruthy();
    }
  });

  it("solves the puzzle from its clues", () => {
    const puzzle = puzzleFromSolution("BRAINU..N.DESK...P..IVY..");
    const solved = solveFromClues(puzzle, 1)[0];
    expect(solved).toEqual(puzzle.solution);
    expect(countClueSolutions(puzzle, 2)).toBe(1);
  });

  it("generates deterministic interlocked grids", () => {
    const first = generatePuzzle(mulberry32(42));
    const second = generatePuzzle(mulberry32(42));
    expect(first.solution).toEqual(second.solution);
    expect(first.total).toBeGreaterThanOrEqual(13);
    expect(first.across.length).toBeGreaterThanOrEqual(2);
    expect(first.down.length).toBeGreaterThanOrEqual(2);

    const attempt = crisscross(mulberry32(7), 10);
    expect(attempt.placed.length).toBeGreaterThanOrEqual(3);
    expect(attempt.whites).toBeGreaterThan(0);
  });

  it("rejects a grid whose cells contradict its slots", () => {
    const puzzle = puzzleFromSolution("BAG.OE.OILA.A.DRULE......");
    const broken = { ...puzzle, solution: puzzle.solution.map((cell) => (cell === "A" ? "B" : cell)) };
    expect(validateCrosswordPuzzle(broken).length).toBeGreaterThan(0);
  });
});
