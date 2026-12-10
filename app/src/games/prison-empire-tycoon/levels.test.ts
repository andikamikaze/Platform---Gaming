import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, validatePrisonLevel, type PrisonLevel } from "./logic";
import { CAMPAIGN_LEVELS, prisonEmpireCampaign } from "./levels";

function levelProblems(level: PrisonLevel): LevelProblem[] {
  return validatePrisonLevel(level).map((message) => ({
    severity: "error" as const,
    code: "prison/level",
    message,
  }));
}

const validator: LevelValidator<PrisonLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("prison-empire-tycoon campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(prisonEmpireCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(prisonEmpireCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(prisonEmpireCampaign.levels[0]?.id).toBe("prison-empire-tycoon-001");
    expect(prisonEmpireCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Hari Pertama",
      startMoney: 1000,
      targetMoney: 1300,
      dayLimit: 12,
      modifiers: { incomeMul: 1.12, costMul: 0.95, eventBias: 0 },
      ai: { skill: 0.05, aggression: 0.05 },
    });
    expect(prisonEmpireCampaign.levels[99]?.id).toBe("prison-empire-tycoon-100");
    expect(prisonEmpireCampaign.levels[99]?.data).toMatchObject({
      id: 100,
      name: "Puncak Kekaisaran",
      startMoney: 604,
      targetMoney: 5260,
      dayLimit: 70,
    });
    for (const [position, level] of prisonEmpireCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.id, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(level.data.startMoney);
      expect(level.data.dayLimit, level.id).toBeGreaterThan(0);
    }
  });

  it("keeps every handcrafted scenario winnable with the reference bot", () => {
    for (const level of prisonEmpireCampaign.levels) {
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = prisonEmpireCampaign.generate(index);
      const second = prisonEmpireCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`prison-empire-tycoon-${index}`);
      expect(first.data.id).toBe(index);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetMoney).toBeGreaterThan(0);
      expect(first.data.dayLimit).toBeGreaterThan(0);
      expect(levelProblems(first.data)).toEqual([]);
    }
  });

  it("ports the legacy endless generator values", () => {
    /* Expected values produced by the legacy generateEndlessLevel(). */
    expect(prisonEmpireCampaign.generate(101).data).toMatchObject({
      name: "Sel Penuh Baja #101",
      startMoney: 802,
      targetMoney: 1890,
      dayLimit: 21,
      modifiers: { incomeMul: 0.98, costMul: 1, eventBias: 0.19 },
      ai: { skill: 0.25, aggression: 0.2 },
      endless: true,
    });
    expect(prisonEmpireCampaign.generate(500).data).toMatchObject({
      name: "Sel Penuh Kaca #500",
      startMoney: 1083,
      targetMoney: 1500,
      dayLimit: 60,
      modifiers: { incomeMul: 0.75, costMul: 1.35, eventBias: 0.45 },
      ai: { skill: 0.6, aggression: 0.6 },
      endless: true,
    });
  });

  it("reports malformed level data", () => {
    const broken: PrisonLevel = {
      id: -1,
      name: "",
      startMoney: -10,
      targetMoney: -20,
      dayLimit: 0,
      modifiers: { incomeMul: 0, costMul: 0, eventBias: 9 },
      ai: { skill: 9, aggression: -1 },
      note: "",
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
