import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { TARGET, type MathQuestion } from "./logic";
import { CAMPAIGN_LEVELS, mathChallengeCampaign, type MathLevelData } from "./levels";

const PROMPT = /^(\d+) ([+\-\u00d7\u00f7]) (\d+) = \?$/;

/** Recomputes the answer from the rendered prompt (independent of materializeQuestion). */
function expectedAnswer(text: string): number | null {
  const match = PROMPT.exec(text);
  if (!match) return null;
  const aRaw = match[1];
  const op = match[2];
  const bRaw = match[3];
  if (aRaw === undefined || op === undefined || bRaw === undefined) return null;
  const a = Number(aRaw);
  const b = Number(bRaw);
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "\u00d7":
      return a * b;
    case "\u00f7":
      return b > 0 && a % b === 0 ? a / b : null;
    default:
      return null;
  }
}

function questionProblems(question: MathQuestion | undefined, position: number): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const label = `Question ${position + 1}`;
  if (!question) {
    problems.push({ severity: "error", code: "math/question", message: `${label} is missing.` });
    return problems;
  }
  const expected = expectedAnswer(question.text);
  if (expected === null) {
    problems.push({ severity: "error", code: "math/prompt", message: `${label} has an unreadable prompt "${question.text}".` });
  } else if (expected !== question.answer) {
    problems.push({
      severity: "error",
      code: "math/answer",
      message: `${label} says ${question.answer} but "${question.text}" evaluates to ${expected}.`,
    });
  }
  if (!Number.isInteger(question.answer) || question.answer < 0) {
    problems.push({ severity: "error", code: "math/negative", message: `${label} has a non-natural answer ${question.answer}.` });
  }
  if (!Array.isArray(question.options) || question.options.length !== 4) {
    problems.push({ severity: "error", code: "math/options", message: `${label} needs exactly 4 options.` });
  } else {
    if (new Set(question.options).size !== 4) {
      problems.push({ severity: "error", code: "math/options-unique", message: `${label} has duplicate options.` });
    }
    if (!question.options.every((option) => Number.isInteger(option) && option >= 0)) {
      problems.push({ severity: "error", code: "math/options-range", message: `${label} has a non-natural option.` });
    }
    if (!question.options.includes(question.answer)) {
      problems.push({ severity: "error", code: "math/options-answer", message: `${label} does not contain its answer.` });
    }
    const correct = question.options.filter((option) => option === question.answer).length;
    if (correct !== 1) {
      problems.push({ severity: "error", code: "math/options-single", message: `${label} has ${correct} correct options.` });
    }
  }
  if (typeof question.hint !== "string" || question.hint.trim().length === 0) {
    problems.push({ severity: "error", code: "math/hint", message: `${label} has no hint.` });
  }
  return problems;
}

function levelProblems(data: MathLevelData, index?: number): LevelProblem[] {
  const problems: LevelProblem[] = [];
  if (typeof data.name !== "string" || data.name.trim().length === 0) {
    problems.push({ severity: "error", code: "math/name", message: "Level name is empty." });
  }
  if (typeof data.desc !== "string" || data.desc.trim().length === 0) {
    problems.push({ severity: "error", code: "math/desc", message: "Level description is empty." });
  }
  if (!Array.isArray(data.questions) || data.questions.length !== TARGET) {
    problems.push({
      severity: "error",
      code: "math/questions",
      message: `Expected ${TARGET} questions, got ${Array.isArray(data.questions) ? data.questions.length : "none"}.`,
    });
    return problems;
  }
  data.questions.forEach((question, position) => problems.push(...questionProblems(question, position)));

  // Handcrafted packs should not repeat an exercise; generated packs may.
  if (index !== undefined && index <= CAMPAIGN_LEVELS) {
    const seen = new Set<string>();
    for (const question of data.questions) {
      if (seen.has(question.text)) {
        problems.push({ severity: "error", code: "math/duplicate", message: `Repeated question "${question.text}".` });
      }
      seen.add(question.text);
    }
  }
  return problems;
}

const validator: LevelValidator<MathLevelData> = {
  validate: (level) => levelProblems(level.data, level.index),
  isSolvable: (level) =>
    level.data.questions.length === TARGET && level.data.questions.every((question) => question.options.includes(question.answer)),
};

describe("math-challenge campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(mathChallengeCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy level packs intact", () => {
    expect(mathChallengeCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(mathChallengeCampaign.levels[0]?.id).toBe("math-challenge-001");
    expect(mathChallengeCampaign.levels[0]?.data.name).toBe("First Sums");
    expect(mathChallengeCampaign.levels[0]?.data.questions[0]?.text).toBe("1 + 1 = ?");
    expect(mathChallengeCampaign.levels[0]?.data.questions[0]?.answer).toBe(2);
    expect(mathChallengeCampaign.levels[99]?.id).toBe("math-challenge-100");
    expect(mathChallengeCampaign.levels[99]?.data.name).toBe("Level 100 Finale");
    for (const level of mathChallengeCampaign.levels) {
      expect(level.data.questions, level.id).toHaveLength(TARGET);
      expect(level.data.endless, level.id).toBeUndefined();
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 120, 150, 500]) {
      const first = mathChallengeCampaign.generate(index);
      const second = mathChallengeCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`math-challenge-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.questions).toHaveLength(TARGET);
      expect(levelProblems(first.data, index), first.id).toEqual([]);
    }
  });
});
