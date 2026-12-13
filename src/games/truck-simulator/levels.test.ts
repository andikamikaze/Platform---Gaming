import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type TruckLevelDef, isLevelSolvable, levelPar, levelProblems } from "./logic";
import {
  CAMPAIGN_LEVELS,
  generateEndlessLevel,
  getLevelDef,
  levelConfig,
  truckSimulatorCampaign,
} from "./levels";

function problemsFor(level: TruckLevelDef): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "truck-simulator/level",
    message,
  }));
}

const validator: LevelValidator<TruckLevelDef> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a driving route has many valid lines, not one solution.
};

describe("truck-simulator campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(truckSimulatorCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(truckSimulatorCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(truckSimulatorCampaign.levels[0]?.id).toBe("truck-simulator-001");
    expect(truckSimulatorCampaign.levels[0]?.data.name).toBe("Pengiriman Pertama");
    expect(truckSimulatorCampaign.levels[0]?.data.timeLimitSec).toBe(21);
    expect(truckSimulatorCampaign.levels[0]?.data.jobs).toEqual([
      { cargo: { x: 200, y: 400 }, drop: { x: 760, y: 140 } },
    ]);
    expect(truckSimulatorCampaign.levels[99]?.id).toBe("truck-simulator-100");
    expect(truckSimulatorCampaign.levels[99]?.data.name).toBe("Legenda Truk");
    expect(truckSimulatorCampaign.levels[99]?.data.target.deliveries).toBe(6);
  });

  it("keeps every static level reachable and inside its time limit", () => {
    for (const level of truckSimulatorCampaign.levels) {
      const par = levelPar(level.data);
      expect(Number.isFinite(par), level.id).toBe(true);
      expect(par, level.id).toBeLessThanOrEqual(level.data.timeLimitSec);
    }
  });

  it("generates deterministic endless levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first, `level ${index}`).toEqual(second);
      expect(first.endless, `level ${index}`).toBe(true);
      expect(levelProblems(first), `level ${index}`).toEqual([]);
      expect(isLevelSolvable(first), `level ${index}`).toBe(true);
      expect(truckSimulatorCampaign.generate(index).id).toBe(`truck-simulator-${index}`);
      expect(truckSimulatorCampaign.generate(index)).toEqual(truckSimulatorCampaign.generate(index));
    }
  });

  it("reads static and generated levels through getLevelDef", () => {
    expect(getLevelDef(1).name).toBe("Pengiriman Pertama");
    expect(getLevelDef(101)).toEqual(generateEndlessLevel(101));
    expect(getLevelDef(0).name).toBe("Pengiriman Pertama");
    expect(getLevelDef(99999).id).toBe(9999);
    expect(levelConfig(100).name).toBe("Legenda Truk");
  });
});
