import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type SoccerLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, miniSoccerCampaign } from "./levels";

function problemsFor(level: SoccerLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "mini-soccer/level",
    message,
  }));
}

const validator: LevelValidator<SoccerLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a match has many valid ways to score.
};

describe("mini-soccer campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(miniSoccerCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(miniSoccerCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = miniSoccerCampaign.levels[0];
    expect(first?.id).toBe("mini-soccer-001");
    expect(first?.data.n).toBe(1);
    expect(first?.data.diff).toBe("easy");
    expect(first?.data.target).toBe(1);
    expect(first?.data.time).toBe(60);
    expect(first?.data.defs).toBe(1);
    expect(first?.data.obstacles).toEqual([]);

    const last = miniSoccerCampaign.levels[99];
    expect(last?.id).toBe("mini-soccer-100");
    expect(last?.data.n).toBe(100);
    expect(last?.data.diff).toBe("hard");
    expect(last?.data.target).toBe(5);
    expect(last?.data.time).toBe(40);
    expect(last?.data.defs).toBe(4);
    expect(last?.data.obstacles).toHaveLength(5);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of miniSoccerCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = miniSoccerCampaign.generate(index);
      const second = miniSoccerCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`mini-soccer-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
