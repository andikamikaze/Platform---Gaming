import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type IslandLevelDef, islandProblems, isSolvableIsland } from "./logic";
import { CAMPAIGN_LEVELS, lostIslandCampaign } from "./levels";

function problemsFor(level: IslandLevelDef): LevelProblem[] {
  return islandProblems(level).map((message) => ({
    severity: "error" as const,
    code: "lost-island/level",
    message,
  }));
}

const validator: LevelValidator<IslandLevelDef> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isSolvableIsland(level.data),
  // No countSolutions: an open island has many valid routes.
};

describe("lost-island campaign", () => {
  it(
    "validates 100 handcrafted islands plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(lostIslandCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps all 100 legacy islands in order", () => {
    expect(lostIslandCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(lostIslandCampaign.levels[0]?.id).toBe("lost-island-001");
    expect(lostIslandCampaign.levels[0]?.data.name).toBe("Driftwood Shore 1");
    expect(lostIslandCampaign.levels[99]?.id).toBe("lost-island-100");
    expect(lostIslandCampaign.levels[99]?.data.name).toBe("Helipad Rush 10");
    for (const level of lostIslandCampaign.levels) {
      expect(level.data.grid, level.id).toHaveLength(11);
      expect(level.data.spawns, level.id).toHaveLength(2);
      expect(level.data.objective.length, level.id).toBeGreaterThan(0);
    }
  });

  it("makes every static island completable", () => {
    for (const level of lostIslandCampaign.levels) {
      expect(islandProblems(level.data), level.id).toEqual([]);
      expect(isSolvableIsland(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic, completable islands past 100", () => {
    for (const index of [101, 102, 105, 150]) {
      const first = lostIslandCampaign.generate(index);
      const second = lostIslandCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`lost-island-${index}`);
      expect(first.data.name).toBe(`Endless Island ${index}`);
      expect(islandProblems(first.data), first.id).toEqual([]);
      expect(isSolvableIsland(first.data), first.id).toBe(true);
    }
  });
});
