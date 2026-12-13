import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type CarDrivingLevel, isLevelSolvable, levelProblems, referencePar } from "./logic";
import { CAMPAIGN_LEVELS, carDrivingCampaign } from "./levels";

function problemsFor(level: CarDrivingLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "car-driving-simulator/level",
    message,
  }));
}

const validator: LevelValidator<CarDrivingLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a driving run has many valid lines, not one solution.
};

describe("car-driving-simulator campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(carDrivingCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(carDrivingCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(carDrivingCampaign.levels[0]?.id).toBe("car-driving-simulator-001");
    expect(carDrivingCampaign.levels[0]?.data.name).toBe("Mulai Menyetir");
    expect(carDrivingCampaign.levels[0]?.data.targetScore).toBe(40);
    expect(carDrivingCampaign.levels[0]?.data.timeLimitSec).toBe(40);
    expect(carDrivingCampaign.levels[99]?.id).toBe("car-driving-simulator-100");
    expect(carDrivingCampaign.levels[99]?.data.name).toBe("Jalan Legenda");
    expect(carDrivingCampaign.levels[99]?.data.targetScore).toBe(1100);
    expect(carDrivingCampaign.levels[99]?.data.mods).toEqual(["rush", "fast", "trucks"]);
  });

  it("keeps targets ordered and below 70% of par", () => {
    let previous = 0;
    for (const level of carDrivingCampaign.levels) {
      expect(level.data.targetScore, level.id).toBeGreaterThanOrEqual(previous);
      expect(level.data.targetScore, level.id).toBeLessThanOrEqual(referencePar(level.data) * 0.7);
      previous = level.data.targetScore;
    }
  });

  it("generates deterministic endless levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = carDrivingCampaign.generate(index);
      const second = carDrivingCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`car-driving-simulator-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetScore).toBeGreaterThanOrEqual(1100);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of carDrivingCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 120_000);
});
