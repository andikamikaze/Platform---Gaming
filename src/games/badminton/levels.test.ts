import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type BadmintonLevel, isLevelSolvable, levelProblems } from "./logic";
import { CAMPAIGN_LEVELS, badmintonCampaign } from "./levels";

function problemsFor(level: BadmintonLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "badminton/level",
    message,
  }));
}

const validator: LevelValidator<BadmintonLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a match has many valid ways to win.
};

describe("badminton campaign", () => {
  it("validates 100 legacy levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(badmintonCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  }, 180_000);

  it("keeps the legacy campaign table intact", () => {
    expect(badmintonCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    const first = badmintonCampaign.levels[0];
    expect(first?.id).toBe("badminton-001");
    expect(first?.data.name).toBe("First Rally");
    expect(first?.data.target).toBe(5);
    expect(first?.data.cap).toBe(8);
    expect(first?.data.ai.speed).toBe(130);
    expect(first?.data.ai.miss).toBe(0.45);

    const last = badmintonCampaign.levels[99];
    expect(last?.id).toBe("badminton-100");
    expect(last?.data.name).toBe("Champion");
    expect(last?.data.ai.speed).toBe(395);
    expect(last?.data.ai.reach).toBe(65);

    const comeback = badmintonCampaign.levels[92];
    expect(comeback?.data.name).toBe("Comeback Crown");
    expect(comeback?.data.start).toEqual([0, 7]);
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of badmintonCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = badmintonCampaign.generate(index);
      const second = badmintonCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`badminton-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });
});
