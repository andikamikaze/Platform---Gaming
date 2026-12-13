import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type CircuitLevelData, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, circuitSprintCampaign } from "./levels";

function problemsFor(level: CircuitLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "circuit-sprint/level",
    message,
  }));
}

const validator: LevelValidator<CircuitLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a race has many valid lines, not a unique solution.
};

describe("circuit-sprint campaign", () => {
  it("validates 100 legacy circuits plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(circuitSprintCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy circuit table intact", () => {
    expect(circuitSprintCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(circuitSprintCampaign.levels[0]?.id).toBe("circuit-sprint-001");
    expect(circuitSprintCampaign.levels[0]?.data.name).toBe("L1 Oval");
    expect(circuitSprintCampaign.levels[0]?.data.track.pts[0]).toEqual([242, 434]);
    expect(circuitSprintCampaign.levels[0]?.data.targetTime).toBe(62);
    expect(circuitSprintCampaign.levels[99]?.id).toBe("circuit-sprint-100");
    expect(circuitSprintCampaign.levels[99]?.data.name).toBe("L100 Apex V");
    expect(circuitSprintCampaign.levels[99]?.data.track.pts[0]).toEqual([230, 444]);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of circuitSprintCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = circuitSprintCampaign.generate(index);
      const second = circuitSprintCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`circuit-sprint-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
