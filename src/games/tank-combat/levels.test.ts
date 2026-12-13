import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type TankCombatLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, tankCombatCampaign } from "./levels";

function problemsFor(level: TankCombatLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "tank-combat/level",
    message,
  }));
}

const validator: LevelValidator<TankCombatLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: an artillery battle has many winning lines.
};

describe("tank-combat campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(tankCombatCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 120_000);

  it("keeps the legacy campaign table intact", () => {
    expect(tankCombatCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);

    const first = tankCombatCampaign.levels[0];
    expect(first?.id).toBe("tank-combat-001");
    expect(first?.data).toMatchObject({
      id: 1,
      name: "Kontak Pertama",
      terrain: 101,
      target: "eliminate",
    });
    expect(first?.data.mix).toEqual([{ t: "light", elite: 0 }]);

    const last = tankCombatCampaign.levels[99];
    expect(last?.id).toBe("tank-combat-100");
    expect(last?.data.name).toBe("Bos Agung");
    expect(last?.data.mods).toEqual({ hp: 160, dmg: 155, ehp: 140, edmg: 120 });
    expect(last?.data.mix?.[0]).toEqual({ t: "bunker", elite: 0 });

    const bosses = tankCombatCampaign.levels.filter((level) =>
      level.data.mix?.some((entry) => entry.t === "bunker"),
    );
    expect(bosses).toHaveLength(17);
  });

  it("generates deterministic endless levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = tankCombatCampaign.generate(index);
      const second = tankCombatCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`tank-combat-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.mix).toBeNull();
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("reports malformed level data", () => {
    const base = tankCombatCampaign.levels[0]?.data;
    if (!base) throw new Error("missing first level");
    const broken: TankCombatLevel = { ...base, id: 0, name: " ", terrain: Number.NaN, mix: [] };
    expect(problemsFor(broken).length).toBeGreaterThan(0);
    expect(isLevelSolvable(broken)).toBe(false);
  });
});
