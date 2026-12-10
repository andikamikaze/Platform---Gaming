import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  countClueSolutions,
  puzzleFromSolution,
  solveFromClues,
  validateCrosswordPuzzle,
} from "./logic";
import { CAMPAIGN_LEVELS, crosswordMiniCampaign, type CrosswordMiniLevel } from "./levels";

function crosswordProblems(level: CrosswordMiniLevel): LevelProblem[] {
  return validateCrosswordPuzzle(puzzleFromSolution(level.sol)).map((problem) => ({
    severity: problem.severity,
    code: problem.code,
    message: problem.message,
  }));
}

const validator: LevelValidator<CrosswordMiniLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...crosswordProblems(level.data)],
  isSolvable: (level) => solveFromClues(puzzleFromSolution(level.data.sol), 1).length > 0,
  countSolutions: (level, limit) => countClueSolutions(puzzleFromSolution(level.data.sol), limit),
};

describe("crossword-mini campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(crosswordMiniCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps the legacy level order and data", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(crosswordMiniCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(crosswordMiniCampaign.levels[0]?.data.sol).toBe("BAG.OE.OILA.A.DRULE......");
    expect(crosswordMiniCampaign.levels[99]?.data.sol).toBe("LUNCHO..A.TOOTH.I..OSLEEP");
  });

  it("keeps every static level uniquely solvable from its clues", () => {
    for (const level of crosswordMiniCampaign.levels) {
      expect(countClueSolutions(puzzleFromSolution(level.data.sol), 2), level.id).toBe(1);
    }
  });

  it(
    "generates deterministic, valid, solvable levels past 100",
    () => {
      for (const index of [101, 102, 150, 250]) {
        const first = crosswordMiniCampaign.generate(index);
        const second = crosswordMiniCampaign.generate(index);
        expect(first).toEqual(second);
        expect(first.index).toBe(index);
        expect(first.data.sol).toHaveLength(25);
        expect(validateCrosswordPuzzle(puzzleFromSolution(first.data.sol)), first.id).toEqual([]);
        expect(countClueSolutions(puzzleFromSolution(first.data.sol), 2)).toBeGreaterThanOrEqual(1);
      }
    },
    120_000,
  );
});
