import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type StickmanLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, stickmanFighterCampaign } from "./levels";

function problemsFor(level: StickmanLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "stickman-fighter/level",
    message,
  }));
}

const validator: LevelValidator<StickmanLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a realtime duel has many ways to win a round.
};

describe("stickman-fighter campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(stickmanFighterCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(stickmanFighterCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = stickmanFighterCampaign.levels[0];
    expect(first?.id).toBe("stickman-fighter-001");
    expect(first?.data.name).toBe("L1 Rookie Brawler");
    expect(first?.data.arena.worldW).toBe(1480);
    expect(first?.data.enemy.hero).toBe("blaze");
    expect(first?.data.enemy.hp).toBe(82);
    expect(first?.data.rules).toEqual({ wins: 1, time: 70 });

    const last = stickmanFighterCampaign.levels[99];
    expect(last?.id).toBe("stickman-fighter-100");
    expect(last?.data.name).toBe("L100 Grand Champion");
    expect(last?.data.enemy.hp).toBe(220);
    expect(last?.data.enemy.mul).toBe(1.7);
    expect(last?.data.rules).toEqual({ wins: 2, time: 55 });
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of stickmanFighterCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = stickmanFighterCampaign.generate(index);
      const second = stickmanFighterCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`stickman-fighter-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
