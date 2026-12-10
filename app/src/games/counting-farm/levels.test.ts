import { describe, expect, it } from "vitest";
import type { LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  CAMPAIGN_LEVELS,
  type CountingFarmLevel,
  isValidLevel,
  levelProblems,
  solutionOptions,
} from "./logic";
import { countingFarmCampaign } from "./levels";

const validator: LevelValidator<CountingFarmLevel> = {
  validate: (level) =>
    levelProblems(level.data).map((message) => ({
      severity: "error" as const,
      code: "counting-farm/level",
      message,
    })),
  isSolvable: (level) => solutionOptions(level.data).length > 0,
  countSolutions: (level) => solutionOptions(level.data).length,
};

describe("counting-farm campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(countingFarmCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps every legacy level first", () => {
    expect(countingFarmCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(countingFarmCampaign.levels[0]?.data).toMatchObject({
      target: null,
      animals: ["cow", "cow", "sheep"],
      correct: 3,
      timer: 0,
      layoutSeed: 101,
    });
    expect(countingFarmCampaign.levels[35]?.data).toMatchObject({ correct: 7, timer: 25 });
    expect(countingFarmCampaign.levels[99]?.data).toMatchObject({
      target: "chicken",
      correct: 6,
      timer: 11,
      layoutSeed: 200,
    });
  });

  it("extends past 100 with deterministic generated levels", () => {
    for (const index of [101, 102, 150, 250]) {
      const first = countingFarmCampaign.generate(index);
      const second = countingFarmCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`counting-farm-${String(index).padStart(3, "0")}`);
      expect(isValidLevel(first.data), first.id).toBe(true);
    }
  });
});
