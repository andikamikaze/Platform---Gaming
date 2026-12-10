import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { referenceRun, validateCourthouseLevel, type CourthouseLevel } from "./logic";
import { COURTHOUSE_LEVELS, courthouseEmpireCampaign } from "./levels";

function levelProblems(level: CourthouseLevel): LevelProblem[] {
  return validateCourthouseLevel(level).map((message) => ({
    severity: "error" as const,
    code: "courthouse/level",
    message,
  }));
}

const validator: LevelValidator<CourthouseLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => referenceRun(level.data, level.index).won,
};

describe("courthouse-empire-tycoon campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(courthouseEmpireCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(COURTHOUSE_LEVELS).toBe(100);
    expect(courthouseEmpireCampaign.levels).toHaveLength(COURTHOUSE_LEVELS);
    expect(courthouseEmpireCampaign.levels[0]?.id).toBe("courthouse-empire-tycoon-001");
    expect(courthouseEmpireCampaign.levels[99]?.id).toBe("courthouse-empire-tycoon-100");
    expect(courthouseEmpireCampaign.levels[0]?.data).toMatchObject({
      name: "Hari Pertama",
      startMoney: 1000,
      targetMoney: 1200,
      timeLimitSec: 30,
    });
    expect(courthouseEmpireCampaign.levels[99]?.data.name).toBe("Mahkamah Emas");
    for (const [position, level] of courthouseEmpireCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(level.data.startMoney);
      expect(level.data.timeLimitSec, level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = courthouseEmpireCampaign.generate(index);
      const second = courthouseEmpireCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`courthouse-empire-tycoon-${index}`);
      expect(first.data.targetMoney).toBeGreaterThan(0);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data)).toEqual([]);
    }
  });

  it("ports the legacy endless generator values", () => {
    /* Expected values produced by the legacy generateEndlessLevel(). */
    expect(courthouseEmpireCampaign.generate(101).data).toMatchObject({
      name: "Distrik Pusat #101",
      startMoney: 695,
      targetMoney: 18000,
      timeLimitSec: 271,
      modifiers: { incomeMul: 0.95, costMul: 1.38, eventBias: 1 },
      ai: { skill: 0.61, aggression: 1 },
      note: "Biaya tinggi: beli bangunan hanya saat benar-benar perlu. Skenario endless seeded.",
      endless: true,
    });
    expect(courthouseEmpireCampaign.generate(500).data).toMatchObject({
      name: "Hakim Baja #500",
      startMoney: 580,
      targetMoney: 20650,
      timeLimitSec: 320,
      modifiers: { incomeMul: 0.88, costMul: 1.6, eventBias: 2 },
      ai: { skill: 0.9, aggression: 1 },
      endless: true,
    });
  });

  it("reports malformed level data", () => {
    const broken: CourthouseLevel = {
      name: "",
      startMoney: -1,
      targetMoney: -5,
      timeLimitSec: 0,
      modifiers: { incomeMul: 0, costMul: -1, eventBias: 9 },
      ai: { skill: 2, aggression: -1 },
      note: "",
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
