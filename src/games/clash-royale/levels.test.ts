import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type ClashLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, clashRoyaleCampaign } from "./levels";

function problemsFor(level: ClashLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "clash-royale/level",
    message,
  }));
}

const validator: LevelValidator<ClashLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a battle has many valid ways to win.
};

describe("clash-royale campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(clashRoyaleCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(clashRoyaleCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = clashRoyaleCampaign.levels[0];
    expect(first?.id).toBe("clash-royale-001");
    expect(first?.data.name).toBe("Training Camp");
    expect(first?.data.time).toBe(180);
    expect(first?.data.playerElixirStart).toBe(6);
    expect(first?.data.bot.aggression).toBe(0.15);
    expect(first?.data.towers.enemyKingHp).toBe(1500);

    const last = clashRoyaleCampaign.levels[99];
    expect(last?.id).toBe("clash-royale-100");
    expect(last?.data.name).toBe("Arena Legend");
    expect(last?.data.objective.type).toBe("destroy_king");
    expect(last?.data.reward).toBe(100);
    expect(last?.data.towers.enemyKingHp).toBe(3080);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of clashRoyaleCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = clashRoyaleCampaign.generate(index);
      const second = clashRoyaleCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`clash-royale-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
