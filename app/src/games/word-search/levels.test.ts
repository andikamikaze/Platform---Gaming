import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { findWord, validateWordSearchPuzzle } from "./logic";
import { CAMPAIGN_LEVELS, wordSearchCampaign, type WordSearchLevel } from "./levels";

function wordSearchProblems(level: WordSearchLevel): LevelProblem[] {
  return validateWordSearchPuzzle(level).map((problem) => ({
    severity: problem.severity,
    code: problem.code,
    message: problem.message,
  }));
}

const validator: LevelValidator<WordSearchLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...wordSearchProblems(level.data)],
  isSolvable: (level) => level.data.words.every((entry) => findWord(level.data.grid, entry.word).length > 0),
};

describe("word-search campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(wordSearchCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps the legacy campaign order and data", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(wordSearchCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(wordSearchCampaign.levels[0]?.data.theme).toBe("Farm Animals");
    expect(wordSearchCampaign.levels[0]?.data.words.map((entry) => entry.word)).toEqual([
      "CAT",
      "COW",
      "PIG",
      "HEN",
      "DUCK",
      "GOAT",
    ]);
    expect(wordSearchCampaign.levels[99]?.data.theme).toBe("Grand Finale");
    expect(wordSearchCampaign.levels[99]?.data.words.map((entry) => entry.word)).toEqual([
      "VICTORY",
      "TRIUMPH",
      "PUZZLE",
      "SEARCH",
      "WISDOM",
      "GENIUS",
    ]);
  });

  it("has every word present in its grid", () => {
    for (const level of wordSearchCampaign.levels) {
      expect(level.data.grid).toHaveLength(10);
      for (const entry of level.data.words) {
        expect(findWord(level.data.grid, entry.word), `${level.id} ${entry.word}`).not.toHaveLength(0);
      }
    }
  });

  it("generates deterministic, valid, solvable levels past 100", () => {
    for (const index of [101, 102, 150, 250]) {
      const first = wordSearchCampaign.generate(index);
      const second = wordSearchCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(wordSearchProblems(first.data)).toEqual([]);
      for (const entry of first.data.words) {
        expect(findWord(first.data.grid, entry.word), `${first.id} ${entry.word}`).not.toHaveLength(0);
      }
    }
  });
});
