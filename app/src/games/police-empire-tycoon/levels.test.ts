import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, validatePoliceLevel, type PoliceLevel } from "./logic";
import { CAMPAIGN_LEVELS, policeEmpireTycoonCampaign } from "./levels";

function levelProblems(level: PoliceLevel): LevelProblem[] {
  return validatePoliceLevel(level).map((message) => ({
    severity: "error" as const,
    code: "police/level",
    message,
  }));
}

const validator: LevelValidator<PoliceLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("police-empire-tycoon campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(policeEmpireTycoonCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(policeEmpireTycoonCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(policeEmpireTycoonCampaign.levels[0]?.id).toBe("police-empire-tycoon-001");
    expect(policeEmpireTycoonCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Pos Pertama",
      startCapital: 1000,
      targetMoney: 2050,
      timeLimitSec: 60,
    });
    expect(policeEmpireTycoonCampaign.levels[99]?.id).toBe("police-empire-tycoon-100");
    expect(policeEmpireTycoonCampaign.levels[99]?.data).toMatchObject({
      id: 100,
      name: "Polisi Legendaris",
      startCapital: 2458,
      targetMoney: 4720,
      timeLimitSec: 214,
    });
    for (const [position, level] of policeEmpireTycoonCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.id, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(level.data.startCapital);
    }
  });

  it("keeps every handcrafted scenario winnable with the reference bot", () => {
    for (const level of policeEmpireTycoonCampaign.levels) {
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = policeEmpireTycoonCampaign.generate(index);
      const second = policeEmpireTycoonCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`police-empire-tycoon-${index}`);
      expect(first.data.id).toBe(index);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetMoney).toBeGreaterThan(0);
      expect(first.data.timeLimitSec).toBeGreaterThan(0);
    }
    // Around the middle of the endless curve the legacy target formula falls
    // below the start capital (an auto-win quirk kept verbatim for parity).
    for (const index of [101, 102, 105, 150]) {
      expect(levelProblems(policeEmpireTycoonCampaign.generate(index).data)).toEqual([]);
    }
  });

  it("reports malformed level data", () => {
    const broken: PoliceLevel = {
      id: -1,
      name: "",
      startCapital: -10,
      targetMoney: -20,
      timeLimitSec: 0,
      ai: { skill: 9, aggression: -1 },
      objective: "networth",
      modifiers: { incomeMul: 0, costMul: 0, crimeBias: -500, eventBias: 50 },
      note: "",
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
