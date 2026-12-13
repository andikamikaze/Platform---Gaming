import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { countSolutions, solveGrid } from "./logic";
import { CAMPAIGN_LEVELS, type SudokuLevel, sudokuCampaign } from "./levels";

const validator = createPuzzleValidator<SudokuLevel>({
  solve: (level) => countSolutions(level.data.puzzle, 1) > 0,
  countSolutions: (level, limit) => countSolutions(level.data.puzzle, limit),
});

describe("sudoku campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(sudokuCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps the legacy level table intact", () => {
    expect(sudokuCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(sudokuCampaign.levels[0]?.id).toBe("sudoku-001");
    expect(sudokuCampaign.levels[0]?.data.givens).toBe(44);
    expect(sudokuCampaign.levels[0]?.data.tier).toBe("easy");
    expect(sudokuCampaign.levels[33]?.data.tier).toBe("medium");
    expect(sudokuCampaign.levels[99]?.id).toBe("sudoku-100");
    expect(sudokuCampaign.levels[99]?.data.tier).toBe("hard");
  });

  it("keeps every given consistent with its solution", () => {
    for (const level of sudokuCampaign.levels) {
      const { puzzle, solution } = level.data;
      expect(puzzle, level.id).toHaveLength(81);
      expect(solution, level.id).toHaveLength(81);
      let givens = 0;
      for (let index = 0; index < 81; index += 1) {
        const value = puzzle[index] ?? 0;
        if (value === 0) continue;
        givens += 1;
        expect(solution[index], `${level.id} cell ${index}`).toBe(value);
      }
      expect(givens, level.id).toBe(level.data.givens);
    }
  });

  it(
    "keeps every static level solvable with exactly one solution",
    () => {
      for (const level of sudokuCampaign.levels) {
        expect(countSolutions(level.data.puzzle, 2), level.id).toBe(1);
        expect(solveGrid(level.data.puzzle), level.id).not.toBeNull();
      }
    },
    120_000,
  );

  it(
    "generates deterministic, unique, solvable levels past 100",
    () => {
      for (const index of [101, 102, 120, 121, 151, 250]) {
        const first = sudokuCampaign.generate(index);
        const second = sudokuCampaign.generate(index);
        expect(first).toEqual(second);
        expect(first.index).toBe(index);
        expect(first.id).toBe(`sudoku-${index}`);
        expect(countSolutions(first.data.puzzle, 2), first.id).toBe(1);
        const solution = solveGrid(first.data.puzzle);
        expect(solution, first.id).not.toBeNull();
        expect(solution).toEqual(first.data.solution);
      }
    },
    180_000,
  );
});
