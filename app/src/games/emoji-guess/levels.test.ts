import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { hasPictogram, isSolvable, normalizeGuess } from "./logic";
import { emojiGuessCampaign, generateLevel, type EmojiGuessLevel } from "./levels";

function cardProblems(level: EmojiGuessLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const { word, pics, cat, question, options, answer, explanation } = level;

  if (!/^[a-z]{4,14}$/.test(word)) {
    problems.push({ severity: "error", code: "emoji/word", message: `Unusable word "${word}".` });
  }
  if (!cat.trim()) {
    problems.push({ severity: "error", code: "emoji/category", message: "Missing category." });
  }
  if (!question.trim()) {
    problems.push({ severity: "error", code: "emoji/question", message: "Missing question." });
  }
  if (!explanation.trim()) {
    problems.push({ severity: "error", code: "emoji/explanation", message: "Missing explanation." });
  }
  if (normalizeGuess(answer) !== word) {
    problems.push({ severity: "error", code: "emoji/answer", message: `Answer "${answer}" does not match "${word}".` });
  }
  if (!Array.isArray(pics) || pics.length !== 2) {
    problems.push({ severity: "error", code: "emoji/pics", message: "Exactly two pictograms are required." });
  } else {
    for (const key of pics) {
      if (!hasPictogram(key)) {
        problems.push({ severity: "error", code: "emoji/pic", message: `Unknown pictogram "${key}".` });
      }
    }
  }
  if (options.length < 2 || !options.includes(answer)) {
    problems.push({ severity: "error", code: "emoji/options", message: "Options must include the answer." });
  }

  return problems;
}

const validator: LevelValidator<EmojiGuessLevel> = {
  validate: (level) => cardProblems(level.data),
  isSolvable: (level) => isSolvable(level.data),
  // The answer is one exact word, so a solvable card has exactly one solution.
  countSolutions: (level) => (isSolvable(level.data) ? 1 : 0),
};

describe("emoji-guess campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(emojiGuessCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level order and data", () => {
    expect(emojiGuessCampaign.levels).toHaveLength(100);
    expect(emojiGuessCampaign.levels[0]?.data).toMatchObject({
      word: "sunflower",
      pics: ["sun", "flower"],
      cat: "Nature",
    });
    expect(emojiGuessCampaign.levels[99]?.data.word).toBe("handwheel");
  });

  it("keeps every legacy card solvable", () => {
    for (const level of emojiGuessCampaign.levels) {
      expect(isSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 201]) {
      const first = emojiGuessCampaign.generate(index);
      const second = emojiGuessCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`emoji-guess-${index}`);
      expect(isSolvable(first.data), first.id).toBe(true);
      expect(first.data.options).toContain(first.data.answer);
    }
  });

  it("moves through the endless pool without repeating adjacent tiers", () => {
    expect(generateLevel(101).word).not.toBe(generateLevel(102).word);
    expect(generateLevel(101)).toEqual(generateLevel(101));
  });
});
