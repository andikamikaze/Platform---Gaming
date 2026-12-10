import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  isEmpireLevelSolvable,
  referenceAgencyResult,
  validateEmpireLevel,
  type DetectiveLevelData,
} from "./logic";
import { CAMPAIGN_LEVELS, detectiveCampaign, generateEndlessLevel } from "./levels";

function levelProblems(level: DetectiveLevelData): LevelProblem[] {
  return validateEmpireLevel(level).map((message) => ({
    severity: "error" as const,
    code: "detective-empire/level",
    message,
  }));
}

const validator: LevelValidator<DetectiveLevelData> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isEmpireLevelSolvable(level.data),
};

describe("detective-empire campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(detectiveCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(detectiveCampaign.levels).toHaveLength(100);
    expect(detectiveCampaign.levels[0]?.id).toBe("detective-empire-001");
    expect(detectiveCampaign.levels[99]?.id).toBe("detective-empire-100");
    expect(detectiveCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Kantor Ruko",
      startMoney: 1000,
      targetMoney: 7000,
      dayLimit: 10,
    });
    expect(detectiveCampaign.levels[99]?.data).toMatchObject({
      id: 100,
      name: "Mahkota Detektif",
      startMoney: 1015,
      targetMoney: 310000,
      dayLimit: 48,
    });

    for (const [position, level] of detectiveCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.id, level.id).toBe(position + 1);
      expect(level.difficulty, level.id).toBeGreaterThanOrEqual(1);
      expect(level.difficulty, level.id).toBeLessThanOrEqual(10);
      expect(levelProblems(level.data), level.id).toEqual([]);
      const reference = referenceAgencyResult(level.data);
      expect(reference.won, level.id).toBe(true);
      expect(reference.peak, level.id).toBeGreaterThanOrEqual(level.data.targetMoney);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first).toEqual(second);
      expect(first.id).toBe(index);
      expect(first.endless).toBe(true);
      expect(levelProblems(first), `level ${index}`).toEqual([]);
      expect(isEmpireLevelSolvable(first), `level ${index}`).toBe(true);
    }
    expect(generateEndlessLevel(0).id).toBe(101);
  });

  it("reports malformed level data", () => {
    const broken: DetectiveLevelData = {
      id: 0,
      name: "",
      startMoney: -1,
      targetMoney: 0,
      dayLimit: 0,
      modifiers: { incomeMul: 0, costMul: -1, difficultyBias: Number.NaN, caseFlow: 0 },
      note: "",
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
    expect(isEmpireLevelSolvable(broken)).toBe(false);
  });
});
