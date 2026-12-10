import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type HillLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, hillClimbCampaign } from "./levels";

function problemsFor(level: HillLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "hill-climb/level",
    message,
  }));
}

const validator: LevelValidator<HillLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a race has many valid lines, not a unique solution.
};

describe("hill-climb campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(hillClimbCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy level table intact", () => {
    expect(hillClimbCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = hillClimbCampaign.levels[0];
    expect(first?.id).toBe("hill-climb-001");
    expect(first?.data.name).toBe("Green Hills 1");
    expect(first?.data.seed).toBe(2654435761);
    expect(first?.data.targetTime).toBe(16);
    expect(first?.data.bot).toBeCloseTo(0.683);

    const last = hillClimbCampaign.levels[99];
    expect(last?.id).toBe("hill-climb-100");
    expect(last?.data.name).toBe("Golden Run 5");
    expect(last?.data.seed).toBe(3450571044);
    expect(last?.data.bot).toBeCloseTo(0.962);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of hillClimbCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 180_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = hillClimbCampaign.generate(index);
      const second = hillClimbCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`hill-climb-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 180_000);
});
