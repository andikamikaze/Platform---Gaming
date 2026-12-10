import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type ShipLevelDef, isLevelSolvable, levelProblems, simulateReferenceRun } from "./logic";
import { CAMPAIGN_LEVELS, shipSimulatorCampaign } from "./levels";

function problemsFor(level: ShipLevelDef): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "ship-simulator/level",
    message,
  }));
}

const validator: LevelValidator<ShipLevelDef> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a sailing run has many valid lines, not one solution.
};

describe("ship-simulator campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(shipSimulatorCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(shipSimulatorCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(shipSimulatorCampaign.levels[0]?.id).toBe("ship-simulator-001");
    expect(shipSimulatorCampaign.levels[0]?.data.name).toBe("Dermaga Tenang");
    expect(shipSimulatorCampaign.levels[0]?.data.target.score).toBe(40);
    expect(shipSimulatorCampaign.levels[0]?.data.timeLimitSec).toBe(38);
    expect(shipSimulatorCampaign.levels[0]?.data.mods).toEqual([]);
    expect(shipSimulatorCampaign.levels[3]?.data.mods).toEqual(["gold"]);
    expect(shipSimulatorCampaign.levels[99]?.id).toBe("ship-simulator-100");
    expect(shipSimulatorCampaign.levels[99]?.data.name).toBe("Raja Laut");
    expect(shipSimulatorCampaign.levels[99]?.data.target.score).toBe(350);
    expect(shipSimulatorCampaign.levels[99]?.data.timeLimitSec).toBe(90);
  });

  it("keeps targets ordered across the campaign", () => {
    let previous = 0;
    for (const level of shipSimulatorCampaign.levels) {
      expect(level.data.target.score, level.id).toBeGreaterThanOrEqual(previous);
      previous = level.data.target.score;
    }
  });

  it("generates deterministic endless levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = shipSimulatorCampaign.generate(index);
      const second = shipSimulatorCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`ship-simulator-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.id).toBe(index);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of shipSimulatorCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      const run = simulateReferenceRun(level.data, level.index);
      expect(run.cleared, level.id).toBe(true);
      expect(run.lives, level.id).toBeGreaterThan(0);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 120_000);
});
