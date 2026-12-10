import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type TetrisLevelDef, isLevelSolvable, levelProblems, wellColumn } from "./logic";
import { CAMPAIGN_LEVELS, tetrisCampaign } from "./levels";

function problemsFor(level: TetrisLevelDef): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "tetris/level",
    message,
  }));
}

const validator: LevelValidator<TetrisLevelDef> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a real-time arcade level has no single solution.
};

describe("tetris campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(tetrisCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps the legacy campaign table intact", () => {
    expect(tetrisCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(tetrisCampaign.levels[0]?.id).toBe("tetris-001");
    expect(tetrisCampaign.levels[0]?.data.name).toBe("First Drops");
    expect(tetrisCampaign.levels[0]?.data.opening).toBe("I");
    expect(tetrisCampaign.levels[0]?.data.goal).toBe(3);
    expect(tetrisCampaign.levels[0]?.data.tick).toBe(820);
    expect(tetrisCampaign.levels[99]?.id).toBe("tetris-100");
    expect(tetrisCampaign.levels[99]?.data.name).toBe("Boss · Tetris Master");
    expect(tetrisCampaign.levels[99]?.data.goal).toBe(34);
    expect(tetrisCampaign.levels[99]?.data.garbage).toHaveLength(10);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of tetrisCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("keeps a well column open through every garbage layout", () => {
    for (const level of tetrisCampaign.levels) {
      expect(wellColumn(level.data.garbage), level.id).toBeGreaterThanOrEqual(0);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = tetrisCampaign.generate(index);
      const second = tetrisCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`tetris-${index}`);
      expect(first.data.name).toBe(`Endless ${index - CAMPAIGN_LEVELS}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
