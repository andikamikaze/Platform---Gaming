import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { hoardCash, simulateReference, validateAirportLevel, type AirportLevel } from "./logic";
import { CAMPAIGN_LEVELS, airportEmpireCampaign } from "./levels";

function levelProblems(level: AirportLevel): LevelProblem[] {
  return validateAirportLevel(level).map((message) => ({
    severity: "error" as const,
    code: "airport-empire/level",
    message,
  }));
}

const validator: LevelValidator<AirportLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => simulateReference(level.data).finalCash >= level.data.targetMoney,
};

describe("airport-empire campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(airportEmpireCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(airportEmpireCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(airportEmpireCampaign.levels[0]?.id).toBe("airport-empire-001");
    expect(airportEmpireCampaign.levels[99]?.id).toBe("airport-empire-100");
    expect(airportEmpireCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Penerbangan Perdana",
      startMoney: 300,
      targetMoney: 1610,
      timeLimitSec: 90,
    });
    expect(airportEmpireCampaign.levels[99]?.data.name).toBe("Legenda Bandara");
    for (const [position, level] of airportEmpireCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(level.data.startMoney);
      expect(level.data.timeLimitSec, level.id).toBeGreaterThan(0);
    }
  });

  it("keeps every target at or below 72% of the reference par", () => {
    for (const level of airportEmpireCampaign.levels) {
      const par = simulateReference(level.data).finalCash;
      expect(level.data.targetMoney, level.id).toBeLessThanOrEqual(Math.floor(par * 0.72));
    }
  });

  it("makes the finale require management, not just waiting", () => {
    const finale = airportEmpireCampaign.levels[CAMPAIGN_LEVELS - 1];
    if (!finale) throw new Error("missing finale");
    expect(hoardCash(finale.data)).toBeLessThan(finale.data.targetMoney);
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = airportEmpireCampaign.generate(index);
      const second = airportEmpireCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`airport-empire-${index}`);
      expect(first.data.id).toBe(index);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetMoney).toBeGreaterThan(0);
      expect(levelProblems(first.data)).toEqual([]);
    }
  });

  it("reports malformed level data", () => {
    const broken: AirportLevel = {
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
