import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { runReferenceBot, validatePortLevel, type PortLevel } from "./logic";
import { CAMPAIGN_LEVELS, generateEndlessLevel, portEmpireTycoonCampaign } from "./levels";

function levelProblems(level: PortLevel): LevelProblem[] {
  return validatePortLevel(level).map((message) => ({
    severity: "error" as const,
    code: "port-empire/level",
    message,
  }));
}

const validator: LevelValidator<PortLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => runReferenceBot(level.data).won,
};

describe("port-empire-tycoon campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(portEmpireTycoonCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(portEmpireTycoonCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(portEmpireTycoonCampaign.levels[0]?.id).toBe("port-empire-tycoon-001");
    expect(portEmpireTycoonCampaign.levels[99]?.id).toBe("port-empire-tycoon-100");
    expect(portEmpireTycoonCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "First Light",
      startMoney: 5000,
      targetMoney: 8400,
      dayLimit: 10,
    });
    expect(portEmpireTycoonCampaign.levels[99]?.data.name).toBe("The Hundredth Harbor");
    for (const [position, level] of portEmpireTycoonCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(level.data.startMoney);
      expect(level.data.dayLimit, level.id).toBeGreaterThan(0);
    }
  });

  it("has a reference policy that can win every static level", () => {
    for (const level of portEmpireTycoonCampaign.levels) {
      const reference = runReferenceBot(level.data);
      expect(reference.won, `${level.id} (${level.data.name})`).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = portEmpireTycoonCampaign.generate(index);
      const second = portEmpireTycoonCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`port-empire-tycoon-${index}`);
      expect(first.data.id).toBe(index);
      expect(first.data.targetMoney).toBeGreaterThan(first.data.startMoney);
      expect(levelProblems(first.data)).toEqual([]);
    }
  });

  it("prices endless levels with the same deterministic generator", () => {
    for (const index of [101, 250, 999]) {
      expect(generateEndlessLevel(index)).toEqual(generateEndlessLevel(index));
      expect(generateEndlessLevel(index).id).toBe(index);
    }
  });

  it("reports malformed level data", () => {
    const broken: PortLevel = {
      id: 0,
      name: " ",
      startMoney: -1,
      targetMoney: 0,
      dayLimit: 0,
      modifiers: { incomeMul: 0, costMul: -1, eventBias: Number.NaN },
      ai: { skill: 101, aggression: -1 },
      seed: -1,
      start: { docks: 0, cranes: -1, warehouses: 0, reputation: 0 },
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
