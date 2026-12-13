import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  generateEndlessLevel,
  isBankingLevelSolvable,
  referenceBotResult,
  validateBankingLevel,
  type BankingLevel,
} from "./logic";
import { CAMPAIGN_LEVELS, bankingEmpireCampaign } from "./levels";

function levelProblems(level: BankingLevel): LevelProblem[] {
  return validateBankingLevel(level).map((message) => ({
    severity: "error" as const,
    code: "banking-empire/level",
    message,
  }));
}

const validator: LevelValidator<BankingLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isBankingLevelSolvable(level.data),
};

describe("banking-empire campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(bankingEmpireCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(bankingEmpireCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(bankingEmpireCampaign.levels[0]?.id).toBe("banking-empire-001");
    expect(bankingEmpireCampaign.levels[99]?.id).toBe("banking-empire-100");
    expect(bankingEmpireCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Cabang Pertama",
      startCapital: 1_000_000,
      targetMoney: 70_040_000,
      dayLimit: 30,
    });
    expect(bankingEmpireCampaign.levels[99]?.data.name).toBe("Kaisar Bank");
    for (const [position, level] of bankingEmpireCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.id, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(level.data.startCapital);
      expect(level.data.dayLimit, level.id).toBeGreaterThan(0);
    }
  });

  it("keeps every target reachable by the reference bank bot", () => {
    for (const level of bankingEmpireCampaign.levels) {
      const par = referenceBotResult(level.data);
      expect(par, level.id).toBeGreaterThanOrEqual(level.data.targetMoney);
      // Legacy rule: targets sit at or below 75% of the reference result.
      expect(level.data.targetMoney, level.id).toBeLessThanOrEqual(Math.floor(par * 0.75));
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = bankingEmpireCampaign.generate(index);
      const second = bankingEmpireCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`banking-empire-${index}`);
      expect(first.data.id).toBe(index);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetMoney).toBeGreaterThanOrEqual(1_000_000);
      expect(levelProblems(first.data)).toEqual([]);
      expect(isBankingLevelSolvable(first.data)).toBe(true);
    }
  });

  it("matches the legacy endless curve for level 101", () => {
    const level = generateEndlessLevel(101);
    expect(level.name).toMatch(/ #101$/);
    expect(level.dayLimit).toBe(123);
    expect(level.startCapital).toBe(696_000);
    expect(level.ai).toEqual({ skill: 5, aggression: 4 });
  });

  it("reports malformed level data", () => {
    const broken: BankingLevel = {
      id: 0,
      name: " ",
      startCapital: -1,
      targetMoney: 0,
      dayLimit: 0,
      ai: { skill: 0, aggression: 11 },
      objective: "",
      modifiers: { revenueMul: 0, costMul: -1, growthMul: Number.NaN, eventChance: -1 },
      seed: Number.NaN,
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
