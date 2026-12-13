import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  WORLD_H,
  WORLD_W,
  generateWorld,
  isLevelSolvable,
  optimisticMoney,
  validateFarmLevel,
  type FarmLevel,
} from "./logic";
import { CAMPAIGN_LEVELS, farmingCampaign } from "./levels";

function levelProblems(level: FarmLevel): LevelProblem[] {
  return validateFarmLevel(level).map((message) => ({
    severity: "error" as const,
    code: "farming/level",
    message,
  }));
}

const validator: LevelValidator<FarmLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("farming-mini campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(farmingCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(farmingCampaign.levels).toHaveLength(100);
    expect(farmingCampaign.levels[0]?.id).toBe("farming-mini-001");
    expect(farmingCampaign.levels[99]?.id).toBe("farming-mini-100");
    expect(farmingCampaign.levels[0]?.data.name).toBe("Pagi Pertama");
    expect(farmingCampaign.levels[99]?.data.name).toBe("Panen Raya");
    for (const [index, level] of farmingCampaign.levels.entries()) {
      expect(level.index).toBe(index + 1);
      expect(level.data.id).toBe(index + 1);
      expect(level.difficulty).toBeGreaterThanOrEqual(1);
      expect(level.difficulty).toBeLessThanOrEqual(10);
    }
  });

  it("every static level regenerates a connected farm inside its profit ceiling", () => {
    for (const level of farmingCampaign.levels) {
      const world = generateWorld(level.data.seed >>> 0);
      expect(world.ok, level.id).toBe(true);
      expect(world.tiles, level.id).toHaveLength(WORLD_W * WORLD_H);
      expect(level.data.target, level.id).toBeLessThanOrEqual(optimisticMoney(level.data));
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150]) {
      const first = farmingCampaign.generate(index);
      const second = farmingCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.id).toBe(`farming-mini-${index}`);
      expect(first.index).toBe(index);
      expect(validateFarmLevel(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
