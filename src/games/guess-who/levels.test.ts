import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type GuessWhoCase, caseProblems, countCorrectOptions } from "./logic";
import { CAMPAIGN_LEVELS, generateEndlessLevel, guessWhoCampaign, levelConfig } from "./levels";

const validator: LevelValidator<GuessWhoCase> = {
  validate(level) {
    return caseProblems(level.data).map(
      (message): LevelProblem => ({ severity: "error", code: "guess-who/case", message }),
    );
  },
  isSolvable(level) {
    return countCorrectOptions(level.data) === 1;
  },
  countSolutions(level, limit) {
    return Math.min(countCorrectOptions(level.data), limit);
  },
};

describe("guess-who campaign", () => {
  it("validates 100 handcrafted cases plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(guessWhoCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy case table intact", () => {
    expect(guessWhoCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(guessWhoCampaign.levels[0]?.id).toBe("guess-who-001");
    expect(guessWhoCampaign.levels[0]?.data.answer).toBe("Cat");
    expect(guessWhoCampaign.levels[99]?.id).toBe("guess-who-100");
    expect(guessWhoCampaign.levels[99]?.data.answer).toBe("Tarsier");
    for (const level of guessWhoCampaign.levels) {
      expect(caseProblems(level.data), level.id).toEqual([]);
      expect(level.data.options, level.id).toContain(level.data.answer);
      expect(level.data.clues, level.id).toHaveLength(3);
      expect(countCorrectOptions(level.data), level.id).toBe(1);
    }
  });

  it("generates deterministic, valid cases past 100", () => {
    for (const index of [101, 102, 140, 141, 500]) {
      const first = guessWhoCampaign.generate(index);
      const second = guessWhoCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`guess-who-${index}`);
      expect(first.data).toEqual(generateEndlessLevel(index));
      expect(caseProblems(first.data), first.id).toEqual([]);
      expect(countCorrectOptions(first.data), first.id).toBe(1);
    }
  });

  it("falls through to the generator after the legacy table", () => {
    expect(levelConfig(1)).toEqual(guessWhoCampaign.levels[0]?.data);
    expect(levelConfig(100)).toEqual(guessWhoCampaign.levels[99]?.data);
    expect(levelConfig(101)).toEqual(generateEndlessLevel(101));
    expect(levelConfig(250)).toEqual(generateEndlessLevel(250));
  });
});
