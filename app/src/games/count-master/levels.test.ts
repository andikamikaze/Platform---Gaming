import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type CountMasterLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, countMasterCampaign } from "./levels";

const validator: LevelValidator<CountMasterLevel> = {
  validate: (level) =>
    levelProblems(level.data).map((message): LevelProblem => ({
      severity: "error",
      code: "count-master/level",
      message,
    })),
  isSolvable: (level) => isLevelSolvable(level.data, level.index),
  // No countSolutions: a real-time run has many valid paths.
};

describe("count-master campaign", () => {
  it("validates 100 legacy runs plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(countMasterCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy campaign table intact", () => {
    expect(countMasterCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = countMasterCampaign.levels[0];
    expect(first?.id).toBe("count-master-001");
    expect(first?.data.name).toBe("First Steps");
    expect(first?.data.boss).toBe(40);
    expect(first?.data.gates).toHaveLength(8);
    const last = countMasterCampaign.levels[99];
    expect(last?.id).toBe("count-master-100");
    expect(last?.data.name).toBe("Count Master");
    expect(last?.data.boss).toBe(139);
  });

  it("keeps every static run valid and clearable", () => {
    for (const level of countMasterCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data, level.index), level.id).toBe(true);
    }
  });

  it("generates deterministic endless runs past 100", () => {
    for (const index of [101, 102, 104, 120]) {
      const first = countMasterCampaign.generate(index);
      const second = countMasterCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`count-master-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data, index), first.id).toBe(true);
    }
  });
});
