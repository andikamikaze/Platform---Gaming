import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, simulateReference, validateLivestockLevel, type LivestockLevel } from "./logic";
import { CAMPAIGN_LEVELS, livestockCampaign } from "./levels";

function levelProblems(level: LivestockLevel): LevelProblem[] {
  return validateLivestockLevel(level).map((message) => ({
    severity: "error" as const,
    code: "livestock/level",
    message,
  }));
}

const validator: LevelValidator<LivestockLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("livestock-empire campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(livestockCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(livestockCampaign.levels).toHaveLength(100);
    expect(livestockCampaign.levels[0]?.id).toBe("livestock-empire-001");
    expect(livestockCampaign.levels[99]?.id).toBe("livestock-empire-100");
    expect(livestockCampaign.levels[0]?.data.name).toBe("Peternakan Pertama");
    expect(livestockCampaign.levels[99]?.data.name).toBe("Kaisar Ternak");
    for (const [index, level] of livestockCampaign.levels.entries()) {
      expect(level.index).toBe(index + 1);
      expect(level.data.id).toBe(index + 1);
      expect(level.difficulty).toBeGreaterThanOrEqual(1);
      expect(level.difficulty).toBeLessThanOrEqual(10);
    }
  });

  it("keeps every static level winnable by the reference policy", () => {
    for (const level of livestockCampaign.levels) {
      expect(validateLivestockLevel(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
      // The legacy comment promises target <= 75% of the bot result.
      const margin = simulateReference({ ...level.data, targetMoney: Number.POSITIVE_INFINITY }).money;
      expect(margin, level.id).toBeGreaterThanOrEqual(level.data.targetMoney);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150]) {
      const first = livestockCampaign.generate(index);
      const second = livestockCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.id).toBe(`livestock-empire-${index}`);
      expect(first.index).toBe(index);
      expect(first.data.endless).toBe(true);
      expect(validateLivestockLevel(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
