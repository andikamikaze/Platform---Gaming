import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type TrainLevelDef, isLevelSolvable, levelProblems } from "./logic";
import {
  CAMPAIGN_LEVELS,
  generateEndlessLevel,
  getLevelDef,
  levelConfig,
  trainSimulatorCampaign,
} from "./levels";

function problemsFor(level: TrainLevelDef): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "train-simulator/level",
    message,
  }));
}

const validator: LevelValidator<TrainLevelDef> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a braking run has many valid lines, not one solution.
};

describe("train-simulator campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(trainSimulatorCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(trainSimulatorCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(trainSimulatorCampaign.levels[0]?.id).toBe("train-simulator-001");
    expect(trainSimulatorCampaign.levels[0]?.data.name).toBe("Kereta Pertama");
    expect(trainSimulatorCampaign.levels[0]?.data.targetMoney).toBe(440);
    expect(trainSimulatorCampaign.levels[0]?.data.platformHalfWidth).toBe(70);
    expect(trainSimulatorCampaign.levels[99]?.id).toBe("train-simulator-100");
    expect(trainSimulatorCampaign.levels[99]?.data.name).toBe("Legenda Rel Nusantara");
    expect(trainSimulatorCampaign.levels[99]?.data.targetMoney).toBe(1421);
  });

  it("keeps every static route fair and solvable", () => {
    for (const level of trainSimulatorCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 120_000);

  it("generates deterministic endless levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = trainSimulatorCampaign.generate(index);
      const second = trainSimulatorCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`train-simulator-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("reads static and generated levels through getLevelDef", () => {
    expect(getLevelDef(1).name).toBe("Kereta Pertama");
    expect(getLevelDef(101)).toEqual(generateEndlessLevel(101));
    expect(getLevelDef(0).name).toBe("Kereta Pertama");
    expect(getLevelDef(99999).id).toBe(9999);
    expect(levelConfig(100).name).toBe("Legenda Rel Nusantara");
    expect(levelConfig(101).endless).toBe(true);
  });
});
