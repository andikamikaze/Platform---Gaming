import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { validateKosLevel, type KosLevel } from "./logic";
import { KOS_LEVELS, kelolaKosCampaign } from "./levels";

function levelProblems(level: KosLevel): LevelProblem[] {
  return validateKosLevel(level).map((message) => ({
    severity: "error" as const,
    code: "kos/level",
    message,
  }));
}

/*
 * The legacy level table is kept verbatim. It is a timed economy scenario, so
 * the validator checks structure (not a solver): every level must have a
 * positive start/target/time and sane modifiers.
 */
const validator: LevelValidator<KosLevel> = {
  validate: (level) => levelProblems(level.data),
};

describe("kelola-kos campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(kelolaKosCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy 100-level table intact", () => {
    expect(KOS_LEVELS).toBe(100);
    expect(kelolaKosCampaign.levels).toHaveLength(KOS_LEVELS);
    expect(kelolaKosCampaign.levels[0]?.id).toBe("kelola-kos-001");
    expect(kelolaKosCampaign.levels[99]?.id).toBe("kelola-kos-100");
    expect(kelolaKosCampaign.levels[0]?.data).toMatchObject({
      id: 1,
      name: "Kamar Pertama",
      startMoney: 1200000,
      targetMoney: 4750000,
      timeLimitSec: 60,
      modifiers: { incomeMul: 1, costMul: 1, eventBias: 1 },
    });
    expect(kelolaKosCampaign.levels[99]?.data.name).toBe("Raja Kos");
    for (const [position, level] of kelolaKosCampaign.levels.entries()) {
      expect(level.index, level.id).toBe(position + 1);
      expect(level.data.targetMoney, level.id).toBeGreaterThan(0);
      expect(level.data.timeLimitSec, level.id).toBeGreaterThan(0);
      expect(level.difficulty, level.id).toBeGreaterThanOrEqual(1);
      expect(level.difficulty, level.id).toBeLessThanOrEqual(10);
    }
  });

  it("generates deterministic endless levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = kelolaKosCampaign.generate(index);
      const second = kelolaKosCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`kelola-kos-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetMoney).toBeGreaterThan(0);
      expect(validateKosLevel(first.data)).toEqual([]);
    }
  });

  it("reports malformed level data", () => {
    const broken: KosLevel = {
      id: 0,
      name: "",
      startMoney: -1,
      targetMoney: -1,
      timeLimitSec: 0,
      modifiers: { incomeMul: 0, costMul: 0, eventBias: 0 },
      ai: { skill: 2, aggression: -1 },
      note: "",
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});
