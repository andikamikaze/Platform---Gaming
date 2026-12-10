import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { patternProblem, simulatePerfectMatch } from "./logic";
import { CAMPAIGN_LEVELS, type RpsLevel, rpsCampaign } from "./levels";

function levelProblems(level: RpsLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  if (!level.name.trim()) push("rps/name", "Level name is empty.");
  if (!Number.isInteger(level.target) || level.target < 1 || level.target > 20) {
    push("rps/target", `Target must be an integer 1-20, got ${String(level.target)}.`);
  }
  const pattern = patternProblem(level.pattern);
  if (pattern) push("rps/pattern", pattern);
  return problems;
}

const validator: LevelValidator<RpsLevel> = {
  validate: (level) => levelProblems(level.data),
  // A perfect reader counters each planned throw, so every level is winnable.
  isSolvable: (level) => simulatePerfectMatch(level.data, level.index),
  // Rock Paper Scissors has no unique solution line, so no countSolutions.
};

describe("rock-paper-scissors campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(rpsCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(rpsCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(rpsCampaign.levels[0]?.id).toBe("rock-paper-scissors-001");
    expect(rpsCampaign.levels[0]?.data.name).toBe("Warm Up");
    expect(rpsCampaign.levels[0]?.data.target).toBe(3);
    expect(rpsCampaign.levels[49]?.data.name).toBe("Halfway Boss");
    expect(rpsCampaign.levels[99]?.id).toBe("rock-paper-scissors-100");
    expect(rpsCampaign.levels[99]?.data.name).toBe("The Machine Mind");
    expect(rpsCampaign.levels[99]?.data.target).toBe(10);
    for (const level of rpsCampaign.levels) {
      expect(level.data.target, level.id).toBeGreaterThanOrEqual(3);
      expect(level.data.target, level.id).toBeLessThanOrEqual(10);
      expect(patternProblem(level.data.pattern), level.id).toBeNull();
    }
  });

  it("keeps a rising difficulty curve across the static campaign", () => {
    expect(rpsCampaign.levels[0]?.difficulty).toBe(1);
    expect(rpsCampaign.levels[49]?.difficulty).toBe(5);
    expect(rpsCampaign.levels[99]?.difficulty).toBe(10);
  });

  it("generates deterministic, playable levels past 100", () => {
    for (const index of [101, 102, 150, 500, 9999]) {
      const first = rpsCampaign.generate(index);
      const second = rpsCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`rock-paper-scissors-${index}`);
      expect(first.data.target).toBeGreaterThanOrEqual(7);
      expect(first.data.target).toBeLessThanOrEqual(12);
      expect(patternProblem(first.data.pattern), first.id).toBeNull();
      expect(simulatePerfectMatch(first.data, index), first.id).toBe(true);
    }
  });
});
