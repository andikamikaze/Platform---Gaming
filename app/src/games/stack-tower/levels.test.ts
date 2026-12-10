import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type StackTowerLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, stackTowerCampaign } from "./levels";

function problemsFor(level: StackTowerLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "stack-tower/level",
    message,
  }));
}

const validator: LevelValidator<StackTowerLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a timing game has infinitely many valid drop times.
};

describe("stack-tower campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(stackTowerCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(stackTowerCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(stackTowerCampaign.levels[0]?.id).toBe("stack-tower-001");
    expect(stackTowerCampaign.levels[0]?.data.target).toBe(6);
    expect(stackTowerCampaign.levels[0]?.data.baseW).toBe(210);
    expect(stackTowerCampaign.levels[0]?.data.botSkill).toBe(0.42);
    expect(stackTowerCampaign.levels[99]?.id).toBe("stack-tower-100");
    expect(stackTowerCampaign.levels[99]?.data.target).toBe(24);
    expect(stackTowerCampaign.levels[99]?.data.tol).toBe(3.8);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of stackTowerCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = stackTowerCampaign.generate(index);
      const second = stackTowerCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`stack-tower-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 120_000);
});
