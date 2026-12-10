import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  type AlphabetLevel,
  countSolutions,
  levelProblems,
  levelTarget,
} from "./logic";
import { CAMPAIGN_LEVELS, alphabetLearningCampaign } from "./levels";

const validator: LevelValidator<AlphabetLevel> = {
  validate(level): LevelProblem[] {
    return levelProblems(level.data).map((message) => ({
      severity: "error" as const,
      code: "alphabet-learning/level",
      message,
    }));
  },
  isSolvable: (level) => countSolutions(level.data) > 0,
  countSolutions: (level) => countSolutions(level.data),
};

describe("alphabet-learning campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(alphabetLearningCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels in their original order", () => {
    expect(alphabetLearningCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(alphabetLearningCampaign.levels[0]?.id).toBe("alphabet-learning-001");
    expect(alphabetLearningCampaign.levels[0]?.data).toMatchObject({
      name: "Match A-E",
      target: 8,
    });
    expect(alphabetLearningCampaign.levels[0]?.data.items[0]).toEqual({ t: "match", c: "A" });
    expect(alphabetLearningCampaign.levels[70]?.data.name).toBe("Write A-E");
    expect(alphabetLearningCampaign.levels[70]?.data.items[0]).toEqual({ t: "write", c: "A" });
    expect(alphabetLearningCampaign.levels[99]?.id).toBe("alphabet-learning-100");
    expect(alphabetLearningCampaign.levels[99]?.data.name).toBe("Finale: Alphabet Master");
    expect(alphabetLearningCampaign.levels[99]?.data.target).toBe(15);
  });

  it("has a playable target and lesson pool for every static level", () => {
    for (const level of alphabetLearningCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(levelTarget(level.data)).toBeGreaterThanOrEqual(1);
      expect(levelTarget(level.data)).toBeLessThanOrEqual(level.data.items.length);
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 250]) {
      const first = alphabetLearningCampaign.generate(index);
      const second = alphabetLearningCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`alphabet-learning-${String(index).padStart(3, "0")}`);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(first.data.endless).toBe(true);
      expect(first.data.items.length).toBeGreaterThanOrEqual(12);
      expect(first.data.target).toBeLessThanOrEqual(first.data.items.length);
    }
  });
});
