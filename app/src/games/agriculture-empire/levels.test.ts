import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  isEmpireLevelSolvable,
  referenceBotResult,
  validateEmpireLevel,
  type AgricultureLevel,
} from "./logic";
import { CAMPAIGN_LEVELS, agricultureCampaign } from "./levels";

function levelProblems(level: AgricultureLevel): LevelProblem[] {
  return validateEmpireLevel(level).map((message) => ({
    severity: "error" as const,
    code: "agriculture/level",
    message,
  }));
}

const validator: LevelValidator<AgricultureLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isEmpireLevelSolvable(level.data),
};

describe("agriculture-empire campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(agricultureCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(agricultureCampaign.levels).toHaveLength(100);
    expect(agricultureCampaign.levels[0]?.id).toBe("agriculture-empire-001");
    expect(agricultureCampaign.levels[99]?.id).toBe("agriculture-empire-100");
    expect(agricultureCampaign.levels[0]?.data).toMatchObject({
      name: "Lahan Pertama",
      startMoney: 120,
      targetMoney: 250,
      timeLimitSec: 45,
    });
    expect(agricultureCampaign.levels[99]?.data).toMatchObject({
      name: "Panen Raya",
      startMoney: 25,
      targetMoney: 3520,
      timeLimitSec: 85,
    });
    for (const [position, level] of agricultureCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.id, level.id).toBe(position + 1);
      expect(level.difficulty, level.id).toBeGreaterThanOrEqual(1);
      expect(level.difficulty, level.id).toBeLessThanOrEqual(10);
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(referenceBotResult(level.data), level.id).toBeGreaterThanOrEqual(level.data.targetMoney);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = agricultureCampaign.generate(index);
      const second = agricultureCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`agriculture-empire-${index}`);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isEmpireLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("reports malformed level data", () => {
    const broken: AgricultureLevel = {
      id: 0,
      name: "",
      startMoney: -1,
      targetMoney: 0,
      timeLimitSec: 1,
      modifiers: { incomeMul: 0, costMul: -1, growthMul: Number.NaN },
      note: "",
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
    expect(isEmpireLevelSolvable(broken)).toBe(false);
  });
});
