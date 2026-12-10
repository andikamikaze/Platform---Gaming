import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type BoatSlalomLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, boatSlalomCampaign } from "./levels";

function problemsFor(level: BoatSlalomLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "boat-slalom/level",
    message,
  }));
}

const validator: LevelValidator<BoatSlalomLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a steering game has infinitely many valid runs.
};

describe("boat-slalom campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(boatSlalomCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(boatSlalomCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = boatSlalomCampaign.levels[0];
    expect(first?.id).toBe("boat-slalom-001");
    expect(first?.data.name).toBe("Calm Cove");
    expect(first?.data.seed).toBe(2654435761);
    expect(first?.data.gateCount).toBe(10);
    expect(first?.data.targetTotal).toBe(27.6);
    expect(first?.data.rival.skill).toBe(0.555);

    const last = boatSlalomCampaign.levels[99];
    expect(last?.id).toBe("boat-slalom-100");
    expect(last?.data.name).toBe("Legend Master");
    expect(last?.data.seed).toBe(3450571044);
    expect(last?.data.gateCount).toBe(13);
    expect(last?.data.rival.skill).toBe(0.95);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of boatSlalomCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 180_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = boatSlalomCampaign.generate(index);
      const second = boatSlalomCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`boat-slalom-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 180_000);
});
