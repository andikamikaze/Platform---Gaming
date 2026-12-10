import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  isLevelSolvable,
  referenceBotResult,
  validatePublicEmpireLevel,
  type PublicEmpireLevel,
} from "./logic";
import { CAMPAIGN_LEVELS, generateEndlessLevel, levelConfig, publicEmpireCampaign } from "./levels";

function levelProblems(level: PublicEmpireLevel): LevelProblem[] {
  return validatePublicEmpireLevel(level).map((message) => ({
    severity: "error" as const,
    code: "public-empire-tycoon/level",
    message,
  }));
}

const validator: LevelValidator<PublicEmpireLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("public-empire-tycoon campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(publicEmpireCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(publicEmpireCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(publicEmpireCampaign.levels[0]?.id).toBe("public-empire-tycoon-001");
    expect(publicEmpireCampaign.levels[99]?.id).toBe("public-empire-tycoon-100");
    expect(publicEmpireCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Terminal Awal",
      startMoney: 1000,
      targetMoney: 1500,
      timeLimitSec: 60,
    });
    expect(publicEmpireCampaign.levels[99]?.data.name).toBe("Kaisar Transportasi");
    for (const [position, level] of publicEmpireCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(level.data.startMoney);
      expect(level.data.timeLimitSec, level.id).toBeGreaterThan(0);
    }
  });

  it("keeps every target reachable by the reference bot within the time limit", () => {
    for (const level of publicEmpireCampaign.levels) {
      const bot = referenceBotResult(level.data);
      expect(bot.clearedAtSec, level.id).not.toBeNull();
      expect(bot.clearedAtSec ?? Infinity, level.id).toBeLessThanOrEqual(level.data.timeLimitSec);
      expect(level.data.targetMoney, level.id).toBeLessThanOrEqual(bot.peakMoney);
    }
  }, 60_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = publicEmpireCampaign.generate(index);
      const second = publicEmpireCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`public-empire-tycoon-${index}`);
      expect(first.data.id).toBe(index);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetMoney).toBeGreaterThan(0);
      expect(levelProblems(first.data)).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
      expect(first.data).toEqual(generateEndlessLevel(index));
    }
  });

  it("reads static and generated levels through the campaign helper", () => {
    expect(levelConfig(1).name).toBe("Terminal Awal");
    expect(levelConfig(100).name).toBe("Kaisar Transportasi");
    expect(levelConfig(101)).toEqual(generateEndlessLevel(101));
  });

  it("reports malformed level data", () => {
    const broken: PublicEmpireLevel = {
      id: 0,
      name: " ",
      startMoney: -1,
      targetMoney: 0,
      timeLimitSec: 0,
      modifiers: { incomeMul: 0, costMul: -1, eventBias: Number.NaN },
      ai: { skill: 2, aggression: -1 },
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
