import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { referenceBotResult, validateMafiaLevel, type MafiaLevel } from "./logic";
import { CAMPAIGN_LEVELS, MAFIA_LEVELS, mafiaEmpireCampaign } from "./levels";

function levelProblems(level: MafiaLevel): LevelProblem[] {
  return validateMafiaLevel(level).map((message) => ({
    severity: "error" as const,
    code: "mafia/level",
    message,
  }));
}

/*
 * The legacy table ships its own balancing contract (targetMoney <= 75% of the
 * reference-bot result, rival not yet winning), so the solver hook can actually
 * prove every static level instead of only checking structure.
 */
const validator: LevelValidator<MafiaLevel> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => referenceBotResult(level.data).won,
};

describe("mafia-empire campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(mafiaEmpireCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(MAFIA_LEVELS).toHaveLength(100);
    expect(mafiaEmpireCampaign.levels).toHaveLength(100);
    expect(mafiaEmpireCampaign.levels[0]?.id).toBe("mafia-empire-001");
    expect(mafiaEmpireCampaign.levels[99]?.id).toBe("mafia-empire-100");
    expect(mafiaEmpireCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Pemerasan Pertama",
      startCapital: 110,
      targetMoney: 2350,
      timeLimitSec: 45,
      objective: "money",
    });
    expect(MAFIA_LEVELS[99]).toMatchObject({
      id: 100,
      name: "Kerajaan Kriminal",
      targetMoney: 79600,
      timeLimitSec: 106,
    });
    for (const [position, entry] of MAFIA_LEVELS.entries()) {
      expect(entry.id, entry.name).toBe(position + 1);
      expect(entry.name.length, entry.name).toBeGreaterThan(0);
      expect(entry.timeLimitSec, entry.name).toBeGreaterThan(0);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = mafiaEmpireCampaign.generate(index);
      const second = mafiaEmpireCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`mafia-empire-${index}`);
      expect(first.data.id).toBe(index);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data)).toEqual([]);
    }
  });

  it("reports malformed level data", () => {
    const broken: MafiaLevel = {
      id: 0,
      name: "",
      startCapital: -1,
      targetMoney: 0,
      timeLimitSec: 0,
      ai: { skill: 2, aggression: -1, rivalEtaSec: -1 },
      objective: "cash" as never,
      modifiers: { extortMul: 0, passiveMul: 0, costMul: 0, territoryMul: 2 },
      note: 3 as never,
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
