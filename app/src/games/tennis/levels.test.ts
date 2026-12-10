import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isLevelSolvable, levelProblems, type TennisLevel } from "./logic";
import { CAMPAIGN_LEVELS, tennisCampaign } from "./levels";

function problemsFor(level: TennisLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "tennis/level",
    message,
  }));
}

const validator: LevelValidator<TennisLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a tennis set has many valid ways to win.
};

describe("tennis campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(tennisCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(tennisCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = tennisCampaign.levels[0];
    expect(first?.id).toBe("tennis-001");
    expect(first?.data.name).toBe("Rally Pertama");
    expect(first?.data.surf).toBe("hard");
    expect(first?.data.target).toBe(2);
    expect(first?.data.speed).toBe(100);

    const last = tennisCampaign.levels[99];
    expect(last?.id).toBe("tennis-100");
    expect(last?.data.name).toBe("Grand Champion");
    expect(last?.data.speed).toBe(161);
    expect(last?.data.target).toBe(5);
    expect(last?.data.style).toBe("All-Court");
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of tennisCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = tennisCampaign.generate(index);
      const second = tennisCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`tennis-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
