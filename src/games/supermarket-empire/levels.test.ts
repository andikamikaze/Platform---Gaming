import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, validateSupermarketLevel, type SupermarketLevel } from "./logic";
import { CAMPAIGN_LEVELS, supermarketEmpireCampaign } from "./levels";

function levelProblems(level: SupermarketLevel): LevelProblem[] {
  return validateSupermarketLevel(level).map((message) => ({
    severity: "error" as const,
    code: "supermarket/level",
    message,
  }));
}

const validator: LevelValidator<SupermarketLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("supermarket-empire campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", { timeout: 60000 }, async () => {
    const issues = await validateCampaign(supermarketEmpireCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(supermarketEmpireCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(supermarketEmpireCampaign.levels[0]?.id).toBe("supermarket-empire-001");
    expect(supermarketEmpireCampaign.levels[99]?.id).toBe("supermarket-empire-100");
    expect(supermarketEmpireCampaign.levels[0]?.data).toMatchObject({
      name: "Buka Toko",
      startMoney: 400,
      targetMoney: 470,
      dayLimit: 5,
      rent: 15,
      shelfSpace: 50,
      marketingLevel: 1,
      startRep: 55,
    });
    expect(supermarketEmpireCampaign.levels[99]?.data.name).toBe("Festival Supermarket");
    for (const [position, level] of supermarketEmpireCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(0);
      expect(level.data.dayLimit, level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = supermarketEmpireCampaign.generate(index);
      const second = supermarketEmpireCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`supermarket-empire-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetMoney).toBeGreaterThanOrEqual(2060);
      expect(levelProblems(first.data)).toEqual([]);
    }
  });

  it("reports malformed level data", () => {
    const broken: SupermarketLevel = {
      id: 0,
      name: " ",
      note: "",
      endless: false,
      startMoney: -5,
      targetMoney: 0,
      dayLimit: 0,
      rent: -1,
      shelfSpace: 5,
      marketingLevel: 0,
      startRep: 200,
      startStock: { apple: -1, bread: 0, milk: 0, electronics: 0 },
      modifiers: { incomeMul: 0, costMul: 0, spawnMul: 0, eventBias: 9 },
      ai: { skill: 2, aggression: -1 },
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
