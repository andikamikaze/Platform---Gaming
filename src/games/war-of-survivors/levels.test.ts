import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { ZONE_ORDER, type WarLevelData, levelProblems, verifyLevel } from "./logic";
import { CAMPAIGN_LEVELS, warOfSurvivorsCampaign } from "./levels";

function problemsFor(level: WarLevelData): LevelProblem[] {
  return levelProblems(level).map((problem) => ({
    severity: "error",
    code: problem.code,
    message: problem.message,
  }));
}

const validator: LevelValidator<WarLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => verifyLevel(level.data),
  // No countSolutions: a survival run has many valid ways to win.
};

describe("war-of-survivors campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(warOfSurvivorsCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy level table intact", () => {
    expect(warOfSurvivorsCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = warOfSurvivorsCampaign.levels[0];
    expect(first?.id).toBe("war-of-survivors-001");
    expect(first?.data.name).toBe("Grey District");
    expect(first?.data.days).toBe(6);
    expect(first?.data.raids[6]).toBe(25);
    expect(first?.data.target.score).toBe(17);

    const last = warOfSurvivorsCampaign.levels[99];
    expect(last?.id).toBe("war-of-survivors-100");
    expect(last?.data.name).toBe("Iron Bridge");
    expect(last?.data.days).toBe(12);
    expect(last?.data.target.minAlive).toBe(3);
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = warOfSurvivorsCampaign.generate(index);
      const second = warOfSurvivorsCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`war-of-survivors-${index}`);
      expect(first.data.endless).toBe(true);
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(verifyLevel(first.data), first.id).toBe(true);
      expect(ZONE_ORDER).toContain(first.data.boost);
    }
  });

  it("reports malformed level data", () => {
    const broken: WarLevelData = {
      name: " ",
      seed: -1,
      days: 0,
      start: { food: -1, wood: 99, meds: 0 },
      raids: { "0": 0 },
      boost: "nowhere" as WarLevelData["boost"],
      target: { survive: true, minAlive: 9, score: -5 },
    };
    expect(problemsFor(broken).length).toBeGreaterThan(0);
  });
});
