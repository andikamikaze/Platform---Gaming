import { describe, expect, it } from "vitest";
import { createPuzzleValidator } from "../../engine/levels/categories/puzzle";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { TYPES, dealLevel, findMatches, hasAnyMove } from "./logic";
import { CAMPAIGN_LEVELS, type FoodMatchLevel, foodMatchSwipeCampaign } from "./levels";

const validator = createPuzzleValidator<FoodMatchLevel>({
  solve: (level) => {
    const data = level.data;
    if (!Number.isInteger(data.target) || data.target < 0 || data.target >= TYPES) return false;
    if (!Number.isInteger(data.goal) || data.goal <= 0) return false;
    if (!Number.isInteger(data.moves) || data.moves <= 0) return false;
    if (!Number.isInteger(data.seed) || data.seed < 0) return false;
    const dealt = dealLevel(data.seed, data.target, data.goal, data.moves);
    return dealt.reached >= data.goal;
  },
});

describe("food-match-swipe campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(foodMatchSwipeCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table order and fields", () => {
    expect(foodMatchSwipeCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = foodMatchSwipeCampaign.levels[0];
    expect(first?.id).toBe("food-match-swipe-001");
    expect(first?.data).toMatchObject({ target: 0, goal: 8, moves: 24, seed: 10007 });
    const last = foodMatchSwipeCampaign.levels[99];
    expect(last?.id).toBe("food-match-swipe-100");
    expect(last?.data).toMatchObject({ target: 4, goal: 30, moves: 12, seed: 1126519759 });
    for (const level of foodMatchSwipeCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("clear");
      expect(level.data.limits?.moves, level.id).toBe(level.data.moves);
    }
  });

  it("deals every static level without starting matches and with a legal move", () => {
    for (const level of foodMatchSwipeCampaign.levels) {
      const { goal, moves, seed, target } = level.data;
      const dealt = dealLevel(seed, target, goal, moves);
      expect(findMatches(dealt.grid), level.id).toEqual([]);
      expect(hasAnyMove(dealt.grid), level.id).toBe(true);
      expect(dealt.reached, level.id).toBeGreaterThanOrEqual(goal);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = foodMatchSwipeCampaign.generate(index);
      const second = foodMatchSwipeCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`food-match-swipe-${index}`);
      const dealt = dealLevel(first.data.seed, first.data.target, first.data.goal, first.data.moves);
      expect(dealt.reached, first.id).toBeGreaterThanOrEqual(first.data.goal);
      expect(findMatches(dealt.grid), first.id).toEqual([]);
      expect(hasAnyMove(dealt.grid), first.id).toBe(true);
    }
  });
});
