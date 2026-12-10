import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, validateLevel, type TruckEmpireLevel } from "./logic";
import {
  CAMPAIGN_LEVELS,
  generateEndlessLevel,
  getLevelDef,
  levelConfig,
  truckEmpireTycoonCampaign,
} from "./levels";

function problemsFor(level: TruckEmpireLevel): LevelProblem[] {
  return validateLevel(level).map((message) => ({
    severity: "error",
    code: "truck-empire/level",
    message,
  }));
}

const validator: LevelValidator<TruckEmpireLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: the economy is an open-ended optimisation, not a puzzle
  // with a single solution.
};

describe("truck-empire-tycoon campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(truckEmpireTycoonCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(truckEmpireTycoonCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(truckEmpireTycoonCampaign.levels[0]?.id).toBe("truck-empire-tycoon-001");
    expect(truckEmpireTycoonCampaign.levels[99]?.id).toBe("truck-empire-tycoon-100");
    expect(truckEmpireTycoonCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Truk Pertama",
      startMoney: 1000,
      targetMoney: 2900,
      dayLimit: 6,
      startTrucks: [1],
    });
    expect(truckEmpireTycoonCampaign.levels[99]?.data.name).toBe("Imperium Truk");
    for (const [position, level] of truckEmpireTycoonCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(level.data.startMoney);
      expect(level.data.dayLimit, level.id).toBeGreaterThan(1);
      expect(level.data.startTrucks.length, level.id).toBeGreaterThan(0);
    }
  });

  it("has a reference fleet that can win every static level", () => {
    for (const level of truckEmpireTycoonCampaign.levels) {
      expect(isLevelSolvable(level.data), `${level.id} (${level.data.name})`).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = truckEmpireTycoonCampaign.generate(index);
      const second = truckEmpireTycoonCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`truck-empire-tycoon-${index}`);
      expect(first.data.id).toBe(index);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetMoney).toBeGreaterThan(first.data.startMoney);
      expect(problemsFor(first.data)).toEqual([]);
      expect(isLevelSolvable(first.data)).toBe(true);
    }
  });

  it("prices endless levels with the same deterministic generator", () => {
    for (const index of [101, 250, 999]) {
      expect(generateEndlessLevel(index)).toEqual(generateEndlessLevel(index));
      expect(generateEndlessLevel(index).id).toBe(index);
    }
  });

  it("reads static and generated levels through getLevelDef", () => {
    expect(getLevelDef(1).name).toBe("Truk Pertama");
    expect(getLevelDef(101)).toEqual(generateEndlessLevel(101));
    expect(getLevelDef(0).name).toBe("Truk Pertama");
    expect(getLevelDef(99999).id).toBe(9999);
    expect(levelConfig(100).name).toBe("Imperium Truk");
  });
});
