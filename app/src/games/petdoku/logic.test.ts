import { describe, expect, it } from "vitest";
import {
  BOARD_SIZE,
  PETS,
  PET_COUNT,
  applyMove,
  boardCells,
  cellIndex,
  countSolutions,
  createSeededRandom,
  emptyBoard,
  findSolution,
  generateEndlessGivens,
  generateSolution,
  hasMove,
  legalMoves,
  safeMoves,
  shuffleWith,
  validatePlacement,
} from "./logic";

describe("petdoku rules", () => {
  it("accepts a solver-produced full placement", () => {
    const solution = findSolution([]);
    expect(solution).not.toBeNull();
    expect(solution ?? []).toHaveLength(PET_COUNT);
    expect(validatePlacement(solution ?? []).ok).toBe(true);
    const pets = new Set((solution ?? []).map((entry) => entry.a));
    expect(pets.size).toBe(PET_COUNT);
  });

  it("rejects duplicate pets, rows and columns", () => {
    expect(validatePlacement([{ r: 0, c: 0, a: 0 }, { r: 1, c: 2, a: 0 }]).ok).toBe(false);
    expect(validatePlacement([{ r: 0, c: 0, a: 0 }, { r: 0, c: 2, a: 1 }]).ok).toBe(false);
    expect(validatePlacement([{ r: 0, c: 0, a: 0 }, { r: 2, c: 0, a: 1 }]).ok).toBe(false);
  });

  it("rejects touching pets, diagonals included", () => {
    expect(validatePlacement([{ r: 0, c: 0, a: 0 }, { r: 1, c: 2, a: 1 }]).ok).toBe(true);
    expect(validatePlacement([{ r: 0, c: 0, a: 0 }, { r: 1, c: 1, a: 1 }]).reason).toBe(
      "Too close to another pet",
    );
    expect(validatePlacement([{ r: 0, c: 0, a: 0 }, { r: 1, c: 1, a: 1 }]).ok).toBe(false);
    expect(validatePlacement([{ r: 0, c: 0, a: 0 }, { r: 2, c: 1, a: 1 }]).ok).toBe(true);
  });

  it("rejects entries outside the grid", () => {
    expect(validatePlacement([{ r: -1, c: 0, a: 0 }]).reason).toBe("Outside the grid");
    expect(validatePlacement([{ r: 0, c: BOARD_SIZE, a: 0 }]).reason).toBe("Outside the grid");
    expect(validatePlacement([{ r: 0, c: 0, a: PET_COUNT }]).ok).toBe(false);
  });

  it("uses exactly the legacy color budget on a full board", () => {
    const solution = findSolution([]) ?? [];
    const kinds = { brown: 0, grey: 0, white: 0, orange: 0 };
    for (const entry of solution) {
      const meta = PETS[entry.a];
      if (meta) kinds[meta.kind] += 1;
    }
    expect(kinds).toEqual({ brown: 2, grey: 1, white: 2, orange: 1 });
  });
});

describe("petdoku solver", () => {
  it("extends a partial board into a full solution", () => {
    const givens = [
      { r: 2, c: 0, a: 0 },
      { r: 5, c: 1, a: 1 },
    ];
    const solution = findSolution(givens);
    expect(solution).not.toBeNull();
    for (const given of givens) {
      expect(solution).toContainEqual(given);
    }
    expect(validatePlacement(solution ?? []).ok).toBe(true);
  });

  it("counts solutions up to the requested limit", () => {
    expect(countSolutions([], 1)).toBe(1);
    expect(countSolutions([], 2)).toBe(2);
    const givens = (findSolution([]) ?? []).slice(0, 2);
    expect(countSolutions(givens, 1)).toBe(1);
  });

  it("only reports safe moves that stay solvable", () => {
    const board = emptyBoard();
    const safe = safeMoves(board);
    expect(safe.length).toBeGreaterThan(0);
    for (const move of safe) {
      const next = applyMove(board, move.cell, move.pet);
      expect(next).not.toBeNull();
      expect(findSolution(boardCells(next ?? []))).not.toBeNull();
    }
  });

  it("detects a trapped board", () => {
    const board = emptyBoard();
    const placed: Array<[number, number]> = [
      [cellIndex(0, 1), 0],
      [cellIndex(1, 3), 1],
      [cellIndex(2, 0), 2],
      [cellIndex(3, 2), 3],
      [cellIndex(4, 4), 4],
    ];
    for (const [cell, pet] of placed) board[cell] = pet;
    expect(validatePlacement(boardCells(board)).ok).toBe(true);
    expect(hasMove(board)).toBe(false);
    expect(legalMoves(board)).toHaveLength(0);
  });

  it("rejects illegal placements through applyMove", () => {
    const board = emptyBoard();
    expect(applyMove(board, 0, 0)).not.toBeNull();
    const placed = applyMove(board, 0, 0) ?? board;
    expect(applyMove(placed, 0, 1)).toBeNull();
    expect(applyMove(placed, cellIndex(0, 2), 0)).toBeNull();
    expect(applyMove(placed, cellIndex(0, 1), 1)).toBeNull();
    expect(applyMove(placed, 36, 1)).toBeNull();
  });
});

describe("petdoku endless generator", () => {
  it("is deterministic per level index", () => {
    expect(generateEndlessGivens(101)).toEqual(generateEndlessGivens(101));
    expect(generateEndlessGivens(137)).toEqual(generateEndlessGivens(137));
    expect(generateEndlessGivens(500)).toEqual(generateEndlessGivens(500));
  });

  it("follows the legacy given-count curve", () => {
    expect(generateEndlessGivens(101)).toHaveLength(2);
    expect(generateEndlessGivens(120)).toHaveLength(2);
    expect(generateEndlessGivens(121)).toHaveLength(1);
    expect(generateEndlessGivens(160)).toHaveLength(1);
    expect(generateEndlessGivens(161)).toHaveLength(0);
  });

  it("produces valid, solvable givens", () => {
    for (const index of [101, 110, 121, 150, 161, 999]) {
      const givens = generateEndlessGivens(index);
      expect(validatePlacement(givens).ok, String(index)).toBe(true);
      expect(findSolution(givens), String(index)).not.toBeNull();
    }
  });

  it("keeps the seeded RNG reproducible", () => {
    const first = shuffleWith([0, 1, 2, 3, 4, 5], createSeededRandom(42));
    const second = shuffleWith([0, 1, 2, 3, 4, 5], createSeededRandom(42));
    expect(first).toEqual(second);
    expect([...first].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(generateSolution(createSeededRandom(7))).toEqual(generateSolution(createSeededRandom(7)));
    expect(PETS).toHaveLength(PET_COUNT);
  });
});
