import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type LaneRushLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, laneRushCampaign } from "./levels";

function problemsFor(level: LaneRushLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "lane-rush/level",
    message,
  }));
}

const validator: LevelValidator<LaneRushLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a driving game has infinitely many valid runs.
};

describe("lane-rush campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(laneRushCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(laneRushCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);

    const first = laneRushCampaign.levels[0];
    expect(first?.id).toBe("lane-rush-001");
    expect(first?.data.name).toBe("City Warmup 1");
    expect(first?.data.dist).toBe(1600);
    expect(first?.data.targetTime).toBe(9.4);
    expect(first?.data.twoWay).toBe(false);
    expect(first?.data.seed).toBe(((1 * 1103515245 + 12345) >>> 0));
    expect(first?.data.density).toBe(0.82);
    expect(first?.data.opp).toBe("none");

    const last = laneRushCampaign.levels[99];
    expect(last?.id).toBe("lane-rush-100");
    expect(last?.data.name).toBe("Metro Loop 100");
    expect(last?.data.dist).toBe(2300);
    expect(last?.data.twoWay).toBe(true);
    expect(last?.data.seed).toBe(((100 * 1103515245 + 12345) >>> 0));
    expect(last?.data.opp).toBe("bot-fast");
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of laneRushCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 180_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = laneRushCampaign.generate(index);
      const second = laneRushCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`lane-rush-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 180_000);
});
