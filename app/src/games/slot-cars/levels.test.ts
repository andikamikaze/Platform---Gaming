import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type SlotCarsLevelData, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, LEGACY_LEVELS, slotCarsCampaign } from "./levels";

function problemsFor(level: SlotCarsLevelData): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "slot-cars/level",
    message,
  }));
}

const validator: LevelValidator<SlotCarsLevelData> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a race has many valid throttle lines, not one.
};

describe("slot-cars campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(slotCarsCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy level table intact", () => {
    expect(slotCarsCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(slotCarsCampaign.levels[0]?.id).toBe("slot-cars-001");
    expect(LEGACY_LEVELS[0]?.name).toBe("Rookie Groove");
    expect(LEGACY_LEVELS[0]?.target).toEqual({ position: 3, timeSec: 41.3 });
    expect(LEGACY_LEVELS[99]?.name).toBe("Slot Car Legend");
    expect(slotCarsCampaign.levels[99]?.id).toBe("slot-cars-100");
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of slotCarsCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 120_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = slotCarsCampaign.generate(index);
      const second = slotCarsCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`slot-cars-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 120_000);
});
