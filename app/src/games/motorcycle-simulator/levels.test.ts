import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type MotorcycleLevel, isLevelSolvable, levelProblems, levelSeed } from "./logic";
import {
  CAMPAIGN_LEVELS,
  LEGACY_LEVELS,
  LEVEL_PAR,
  motorcycleSimulatorCampaign,
} from "./levels";

function problemsFor(level: MotorcycleLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "motorcycle-simulator/level",
    message,
  }));
}

const validator: LevelValidator<MotorcycleLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a dodge run has many valid lines, not one solution.
};

describe("motorcycle-simulator campaign", () => {
  it("validates 100 legacy missions plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(motorcycleSimulatorCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy mission table intact", () => {
    expect(motorcycleSimulatorCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(LEGACY_LEVELS).toHaveLength(100);
    expect(LEVEL_PAR).toHaveLength(100);

    const first = motorcycleSimulatorCampaign.levels[0];
    expect(first?.id).toBe("motorcycle-simulator-001");
    expect(first?.data.name).toBe("First Ride");
    expect(first?.data.target.score).toBe(40);
    expect(first?.data.timeLimitSec).toBe(18);
    expect(first?.data.traffic).toBe(0.7);
    expect(first?.data.speedMul).toBe(0.85);
    expect(first?.data.mods.coinChance).toBe(0.4);
    expect(first?.data.par).toBe(118);
    expect(first?.data.seed).toBe(levelSeed(1));

    const last = motorcycleSimulatorCampaign.levels[99];
    expect(last?.id).toBe("motorcycle-simulator-100");
    expect(last?.data.name).toBe("The Long Road");
    expect(last?.data.target.score).toBe(505);
    expect(last?.data.timeLimitSec).toBe(72);
    expect(last?.data.par).toBe(672);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of motorcycleSimulatorCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 120_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = motorcycleSimulatorCampaign.generate(index);
      const second = motorcycleSimulatorCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`motorcycle-simulator-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 120_000);
});
