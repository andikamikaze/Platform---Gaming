import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type WaveDefinition, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, shipCombatCampaign, waveDefinition } from "./levels";

function problemsFor(level: WaveDefinition): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "ship-combat/level",
    message,
  }));
}

const validator: LevelValidator<WaveDefinition> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: an arcade mission has many valid ways to win.
};

describe("ship-combat campaign", () => {
  it("validates 100 legacy missions plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(shipCombatCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 60_000);

  it("keeps the legacy mission table intact", () => {
    expect(shipCombatCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = shipCombatCampaign.levels[0];
    expect(first?.id).toBe("ship-combat-001");
    expect(first?.data).toMatchObject({
      name: "First Watch",
      hp: 52,
      gun: 8,
      rate: 2.4,
      count: 1,
      boss: false,
    });

    const tenth = shipCombatCampaign.levels[9];
    expect(tenth?.data.name).toBe("Harbor Guardian");
    expect(tenth?.data.boss).toBe(true);

    const last = shipCombatCampaign.levels[99];
    expect(last?.id).toBe("ship-combat-100");
    expect(last?.data).toMatchObject({ name: "Kraken Heart", boss: true, torp: 3 });
    expect(last?.data.foes).toHaveLength(5);
    expect(shipCombatCampaign.levels.filter((level) => level.data.boss)).toHaveLength(10);
  });

  it("generates deterministic endless missions past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = shipCombatCampaign.generate(index);
      const second = shipCombatCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`ship-combat-${index}`);
      expect(problemsFor(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("keeps waveDefinition aligned with the campaign data", () => {
    expect(waveDefinition(1)).toEqual(shipCombatCampaign.levels[0]?.data);
    expect(waveDefinition(100)).toEqual(shipCombatCampaign.levels[99]?.data);
    expect(waveDefinition(101, "frigate")).toEqual(shipCombatCampaign.generate(101).data);
    expect(waveDefinition(101, "carrier")).toEqual(waveDefinition(101, "carrier"));
    expect(waveDefinition(101, "carrier").name).toBe("Endless 1");
  });

  it("reports malformed mission data", () => {
    const base = shipCombatCampaign.levels[0]?.data;
    if (!base) throw new Error("missing first level");
    expect(problemsFor({ ...base, name: " ", hp: 0, gun: -1, rate: 0, torp: -2 })).not.toEqual([]);
    const firstFoe = base.foes[0];
    if (!firstFoe) throw new Error("missing first raider");
    const badFoe = { ...base, foes: [{ ...firstFoe, x: -10, aim: 9, hp: 0, maxHp: -1 }] };
    expect(problemsFor(badFoe)).not.toEqual([]);
  });
});
