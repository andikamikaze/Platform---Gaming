import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  canBuildWord,
  isSolvableLevel,
  solveGrid,
  validateWordFinderLevel,
  type WordFinderLevelData,
} from "./logic";
import { CAMPAIGN_LEVELS, wordFinderCampaign } from "./levels";
import { isDictionaryWord } from "./words";

function wordFinderProblems(level: WordFinderLevelData): LevelProblem[] {
  return validateWordFinderLevel(level).map((problem) => ({
    severity: problem.severity,
    code: problem.code,
    message: problem.message,
  }));
}

const validator: LevelValidator<WordFinderLevelData> = {
  validate: (level) => wordFinderProblems(level.data),
  isSolvable: (level) => isSolvableLevel(level.data),
};

describe("word-finder campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(wordFinderCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("ships exactly 100 static levels with stable ids", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(wordFinderCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(wordFinderCampaign.levels[0]?.id).toBe("word-finder-001");
    expect(wordFinderCampaign.levels[99]?.id).toBe("word-finder-100");
    expect(wordFinderCampaign.levels.every((level) => level.data.words.length >= 2)).toBe(true);
  });

  it("keeps every target buildable from its wheel", () => {
    for (const level of wordFinderCampaign.levels) {
      for (const word of level.data.words) {
        expect(canBuildWord(word, level.data.letters), `${level.id} ${word}`).toBe(true);
      }
    }
  });

  it("keeps solver output consistent with the wheel and dictionary", () => {
    for (const level of wordFinderCampaign.levels.slice(0, 10)) {
      const solution = solveGrid(level.data, 1)[0] ?? [];
      expect(solution.length, level.id).toBeGreaterThan(0);
      expect(new Set(solution).size, level.id).toBe(solution.length);
      for (const word of solution) {
        expect(isDictionaryWord(word), `${level.id} ${word}`).toBe(true);
        expect(canBuildWord(word, level.data.letters), `${level.id} ${word}`).toBe(true);
      }
    }
  });

  it("generates deterministic, valid, solvable levels past 100", () => {
    for (const index of [101, 102, 150, 250]) {
      const first = wordFinderCampaign.generate(index);
      const second = wordFinderCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(validateWordFinderLevel(first.data), first.id).toEqual([]);
      expect(isSolvableLevel(first.data), first.id).toBe(true);
    }
  });
});
