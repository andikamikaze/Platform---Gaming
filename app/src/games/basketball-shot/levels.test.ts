import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, levelProblems, type BasketballLevel } from "./logic";
import { CAMPAIGN_LEVELS, basketballShotCampaign } from "./levels";

function problemsFor(level: BasketballLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "basketball-shot/level",
    message,
  }));
}

const validator: LevelValidator<BasketballLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a match has many valid ways to score.
};

describe("basketball-shot campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(basketballShotCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 600_000);

  it("keeps the legacy campaign table intact", () => {
    expect(basketballShotCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = basketballShotCampaign.levels[0];
    expect(first?.id).toBe("basketball-shot-001");
    expect(first?.data.name).toBe("Layup Drill");
    expect(first?.data.rounds).toBe(3);
    expect(first?.data.spots).toHaveLength(3);

    const last = basketballShotCampaign.levels[99];
    expect(last?.id).toBe("basketball-shot-100");
    expect(last?.data.name).toBe("Hall of Fame");
    expect(last?.data.rounds).toBe(6);
    expect(last?.data.arena.label).toBe("Championship");
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of basketballShotCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  }, 600_000);

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = basketballShotCampaign.generate(index);
      const second = basketballShotCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`basketball-shot-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  }, 600_000);
});
