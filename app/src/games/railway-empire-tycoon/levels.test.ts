import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type RailwayLevelDef, isLevelSolvable, levelProblems, referenceRun } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, railwayEmpireTycoonCampaign } from "./levels";

function problemsFor(level: RailwayLevelDef): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error" as const,
    code: "railway-empire-tycoon/level",
    message,
  }));
}

const validator: LevelValidator<RailwayLevelDef> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: many optimal Steiner trees can connect the same cities.
};

describe("railway-empire-tycoon campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(railwayEmpireTycoonCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(railwayEmpireTycoonCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(railwayEmpireTycoonCampaign.levels[0]?.id).toBe("railway-empire-tycoon-001");
    expect(railwayEmpireTycoonCampaign.levels[0]?.data.name).toBe("Stasiun Awal");
    expect(railwayEmpireTycoonCampaign.levels[0]?.data.startCapital).toBe(2700);
    expect(railwayEmpireTycoonCampaign.levels[0]?.data.targetMoney).toBe(900);
    expect(railwayEmpireTycoonCampaign.levels[99]?.id).toBe("railway-empire-tycoon-100");
    expect(railwayEmpireTycoonCampaign.levels[99]?.data.name).toBe("Imperium Rel");
    expect(railwayEmpireTycoonCampaign.levels[99]?.data.targetMoney).toBe(300);
  });

  it("keeps every static level fair and solvable", () => {
    for (const level of railwayEmpireTycoonCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
      const run = referenceRun(level.data);
      expect(run.parTracks, level.id).toBeGreaterThan(0);
      expect(run.parLeftover, level.id).toBeGreaterThanOrEqual(level.data.targetMoney);
    }
  }, 120_000);

  it("generates deterministic endless levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500, 9999]) {
      const first = railwayEmpireTycoonCampaign.generate(index);
      const second = railwayEmpireTycoonCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`railway-empire-tycoon-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 120_000);

  it("reads static and generated levels through levelConfig", () => {
    expect(levelConfig(1).name).toBe("Stasiun Awal");
    expect(levelConfig(101).endless).toBe(true);
    expect(levelConfig(0).name).toBe("Stasiun Awal");
    expect(levelConfig(99999).endless).toBe(true);
  });
});
