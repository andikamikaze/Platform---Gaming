import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { validateCityLevel, type CityLevel } from "./logic";
import { CAMPAIGN_LEVELS, miniCityBuilderCampaign } from "./levels";

function levelProblems(level: CityLevel): LevelProblem[] {
  return validateCityLevel(level).map((message) => ({
    severity: "error" as const,
    code: "city/level",
    message,
  }));
}

/*
 * The legacy table is kept verbatim, including its 71-100 scenarios, which the
 * legacy simulation cannot actually grow to (they used to fall back to a fixed
 * map). The validator therefore checks structure and the campaign harness
 * checks generator determinism rather than claiming a win those levels.
 */
const validator: LevelValidator<CityLevel> = {
  validate: (level) => levelProblems(level.data),
};

describe("mini-city-builder campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(miniCityBuilderCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(miniCityBuilderCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(miniCityBuilderCampaign.levels[0]?.id).toBe("mini-city-builder-001");
    expect(miniCityBuilderCampaign.levels[99]?.id).toBe("mini-city-builder-100");
    expect(miniCityBuilderCampaign.levels[0]?.data).toMatchObject({
      name: "First Blocks",
      targetPop: 25,
      rounds: 40,
      startMoney: 200,
      mapSeed: 2654435761,
    });
    expect(miniCityBuilderCampaign.levels[99]?.data.name).toBe("Metropolis");
    for (const [position, level] of miniCityBuilderCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.targetPop, level.id).toBeGreaterThan(0);
      expect(level.data.rounds, level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = miniCityBuilderCampaign.generate(index);
      const second = miniCityBuilderCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`mini-city-builder-${index}`);
      expect(first.data.targetPop).toBeGreaterThanOrEqual(173);
      expect(levelProblems(first.data)).toEqual([]);
    }
  });

  it("reports malformed level data", () => {
    const broken: CityLevel = {
      name: "",
      targetPop: -1,
      rounds: 0,
      strikes: 0,
      startMoney: -5,
      startPop: -1,
      mapSeed: -1,
      events: [{ atRound: -1, type: "boom" as never, amount: -1, text: "" }],
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
