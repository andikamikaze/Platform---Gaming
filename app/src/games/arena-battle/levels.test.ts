import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type ArenaLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, arenaBattleCampaign } from "./levels";

function problemsFor(level: ArenaLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "arena-battle/level",
    message,
  }));
}

const validator: LevelValidator<ArenaLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a match has many valid ways to win.
};

describe("arena-battle campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(arenaBattleCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(arenaBattleCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = arenaBattleCampaign.levels[0];
    expect(first?.id).toBe("arena-battle-001");
    expect(first?.data.name).toBe("Pemanasan");
    expect(first?.data.arena).toBe(0);
    expect(first?.data.roundsToWin).toBe(1);
    expect(first?.data.enemyHp).toBe(0.82);
    expect(first?.data.foe).toEqual([1, 3]);

    const last = arenaBattleCampaign.levels[99];
    expect(last?.id).toBe("arena-battle-100");
    expect(last?.data.name).toBe("Grand Final");
    expect(last?.data.arena).toBe(3);
    expect(last?.data.enemyHp).toBe(1.27);
    expect(last?.data.foe).toEqual([0, 1]);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of arenaBattleCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = arenaBattleCampaign.generate(index);
      const second = arenaBattleCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`arena-battle-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
