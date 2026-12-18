import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import type { CatCrashLevel } from "./logic";
import { isLevelSolvable, levelFair, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, catCrashCampaign, generateEndlessLevel } from "./levels";

function problemsFor(level: CatCrashLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "cat-crash/level",
    message,
  }));
}

const validator: LevelValidator<CatCrashLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a slingshot arena has many valid shot lines.
};

describe("cat-crash campaign", () => {
  it("validates 100 legacy stages plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(catCrashCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(catCrashCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(catCrashCampaign.levels[0]?.id).toBe("cat-crash-001");
    expect(catCrashCampaign.levels[0]?.data.name).toBe("First Paw");
    expect(catCrashCampaign.levels[0]?.data.dogs).toHaveLength(1);
    expect(catCrashCampaign.levels[0]?.data.ammo).toEqual([1, 1, 1, 1]);
    expect(catCrashCampaign.levels[44]?.data.name).toBe("The Big Kennel");
    expect(catCrashCampaign.levels[44]?.data.dogs).toHaveLength(6);
    expect(catCrashCampaign.levels[99]?.id).toBe("cat-crash-100");
    expect(catCrashCampaign.levels[99]?.data.name).toBe("Final Crash");
    expect(catCrashCampaign.levels[99]?.data.ammo).toEqual([4, 3, 2, 4]);
  });

  it("keeps every static stage valid and solvable", () => {
    for (const level of catCrashCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic, fair levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = catCrashCampaign.generate(index);
      const second = catCrashCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`cat-crash-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelFair(first.data), first.id).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("matches the direct endless generator", () => {
    expect(catCrashCampaign.generate(137).data).toEqual(generateEndlessLevel(137));
  });

  it("reports malformed level data", () => {
    const broken: CatCrashLevel = { name: " ", ammo: [], blocks: [], dogs: [] };
    expect(problemsFor(broken).length).toBeGreaterThan(0);
    expect(isLevelSolvable(broken)).toBe(false);
  });
});
