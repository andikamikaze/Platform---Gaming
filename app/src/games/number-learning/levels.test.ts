import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { QUESTIONS, countSolutions, levelProblems, type NumberLevel } from "./logic";
import { CAMPAIGN_LEVELS, numberLearningCampaign } from "./levels";

const validator: LevelValidator<NumberLevel> = {
  validate(level): LevelProblem[] {
    return levelProblems(level.data).map((message) => ({
      severity: "error" as const,
      code: "number-learning/level",
      message,
    }));
  },
  isSolvable: (level) => countSolutions(level.data) > 0,
  countSolutions: (level) => countSolutions(level.data),
};

describe("number-learning campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(numberLearningCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels in their original order", () => {
    expect(numberLearningCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(numberLearningCampaign.levels[0]?.id).toBe("number-learning-001");
    expect(numberLearningCampaign.levels[0]?.data.id).toBe(1);
    expect(numberLearningCampaign.levels[0]?.data.items).toHaveLength(QUESTIONS);
    expect(numberLearningCampaign.levels[0]?.data.items[0]).toMatchObject({
      type: "compare",
      left: 3,
      right: 2,
      answerIndex: 0,
    });
    expect(numberLearningCampaign.levels[99]?.id).toBe("number-learning-100");
    expect(numberLearningCampaign.levels[99]?.data.id).toBe(100);
  });

  it("keeps every static level playable with 12 questions", () => {
    for (const level of numberLearningCampaign.levels) {
      expect(level.data.items, level.id).toHaveLength(QUESTIONS);
      expect(levelProblems(level.data), level.id).toEqual([]);
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 137, 250]) {
      const first = numberLearningCampaign.generate(index);
      const second = numberLearningCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`number-learning-${String(index).padStart(3, "0")}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.items).toHaveLength(QUESTIONS);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  });
});
