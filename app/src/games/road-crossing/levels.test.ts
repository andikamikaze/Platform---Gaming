import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type RoadLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, roadCrossingCampaign } from "./levels";

function problemsFor(level: RoadLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "road-crossing/level",
    message,
  }));
}

const validator: LevelValidator<RoadLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a real-time race has infinitely many valid runs.
};

describe("road-crossing campaign", () => {
  it("validates 100 legacy treks plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(roadCrossingCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(roadCrossingCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);

    const first = roadCrossingCampaign.levels[0];
    expect(first?.id).toBe("road-crossing-001");
    expect(first?.data.name).toBe("First Steps");
    expect(first?.data.target).toBe(16);
    expect(first?.data.lives).toBe(4);
    expect(first?.data.checkpoints).toEqual([8]);
    expect(first?.data.seed).toBe(2654435769);

    const last = roadCrossingCampaign.levels[99];
    expect(last?.id).toBe("road-crossing-100");
    expect(last?.data.name).toBe("The Long Walk");
    expect(last?.data.target).toBe(86);
    expect(last?.data.checkpoints).toEqual([43, 66, 80]);
    expect(last?.data.seed).toBe(3450571844);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of roadCrossingCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 120_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = roadCrossingCampaign.generate(index);
      const second = roadCrossingCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`road-crossing-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 120_000);
});
