import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type ZombieLevelData, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, zombieSurvivalCampaign } from "./levels";

function problemsFor(level: ZombieLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "zombie-survival/level",
    message,
  }));
}

const validator: LevelValidator<ZombieLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a survival run has many valid ways to win.
};

describe("zombie-survival campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(zombieSurvivalCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(zombieSurvivalCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = zombieSurvivalCampaign.levels[0];
    expect(first?.id).toBe("zombie-survival-001");
    expect(first?.data.name).toBe("First Bite");
    expect(first?.data.waves).toHaveLength(1);
    expect(first?.data.waves[0]?.count).toBe(4);
    expect(first?.data.target.kills).toBe(4);

    const last = zombieSurvivalCampaign.levels[99];
    expect(last?.id).toBe("zombie-survival-100");
    expect(last?.data.name).toBe("The Abomination's Hold");
    expect(last?.data.waves[0]?.boss).toBe(true);
    expect(last?.data.target.kills).toBe(19);
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = zombieSurvivalCampaign.generate(index);
      const second = zombieSurvivalCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`zombie-survival-${index}`);
      expect(first.data.endless).toBe(true);
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("reports malformed level data", () => {
    const broken: ZombieLevelData = {
      id: 0,
      name: " ",
      arenaSeed: -1,
      waves: [],
      target: { type: "clear", kills: 5 },
    };
    expect(problemsFor(broken).length).toBeGreaterThan(0);
  });
});
