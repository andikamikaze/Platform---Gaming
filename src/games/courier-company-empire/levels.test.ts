import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { validateCourierLevel, type CourierLevel } from "./logic";
import { CAMPAIGN_LEVELS, courierCompanyEmpireCampaign } from "./levels";

function levelProblems(level: CourierLevel): LevelProblem[] {
  return validateCourierLevel(level).map((message) => ({
    severity: "error" as const,
    code: "courier/level",
    message,
  }));
}

const validator: LevelValidator<CourierLevel> = {
  validate: (level) => levelProblems(level.data),
};

describe("courier-company-empire campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(courierCompanyEmpireCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(courierCompanyEmpireCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(courierCompanyEmpireCampaign.levels[0]?.id).toBe("courier-company-empire-001");
    expect(courierCompanyEmpireCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Kantor Pertama",
      seed: 3249904181,
      startMoney: 2000,
      targetMoney: 4000,
      timeLimitSec: 45,
    });
    expect(courierCompanyEmpireCampaign.levels[99]?.id).toBe("courier-company-empire-100");
    expect(courierCompanyEmpireCampaign.levels[99]?.data.name).toBe("Kaisar Kurir");
    for (const [position, level] of courierCompanyEmpireCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(level.data.startMoney);
      expect(level.data.timeLimitSec, level.id).toBeGreaterThanOrEqual(30);
      expect(level.difficulty, level.id).toBeGreaterThanOrEqual(1);
      expect(level.difficulty, level.id).toBeLessThanOrEqual(10);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = courierCompanyEmpireCampaign.generate(index);
      const second = courierCompanyEmpireCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`courier-company-empire-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetMoney).toBeGreaterThanOrEqual(969500);
      expect(levelProblems(first.data)).toEqual([]);
    }
  });

  it("reports malformed level data", () => {
    const broken: CourierLevel = {
      id: 0,
      name: " ",
      seed: -1,
      startMoney: -5,
      targetMoney: -1,
      timeLimitSec: 1,
      modifiers: { incomeMul: 0, costMul: -1, eventBias: 3 },
      ai: { skill: 2, aggression: -1 },
      note: "",
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
