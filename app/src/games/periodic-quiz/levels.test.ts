import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { ELEMENT_BY_SYMBOL, isQuestionValid, type PqLevelData } from "./logic";
import { CAMPAIGN_LEVELS, LEGACY_LEVELS, periodicQuizCampaign } from "./levels";

function levelProblems(data: PqLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  if (typeof data.name !== "string" || data.name.trim().length === 0) {
    problems.push({ severity: "error", code: "periodic-quiz/name", message: "Level name is empty." });
  }
  if (!Number.isInteger(data.timeLimit) || data.timeLimit < 5 || data.timeLimit > 60) {
    problems.push({
      severity: "error",
      code: "periodic-quiz/time",
      message: `Invalid per-question time limit ${data.timeLimit}.`,
    });
  }
  if (!Array.isArray(data.questions) || data.questions.length < 5) {
    problems.push({
      severity: "error",
      code: "periodic-quiz/questions",
      message: `Expected at least 5 questions, got ${Array.isArray(data.questions) ? data.questions.length : "none"}.`,
    });
    return problems;
  }

  const seen = new Set<string>();
  data.questions.forEach((question, position) => {
    const label = `Question ${position + 1}`;
    if (!isQuestionValid(question)) {
      problems.push({
        severity: "error",
        code: "periodic-quiz/question",
        message: `${label} is missing the element, prompt, options, answer, hint or explanation.`,
      });
      return;
    }
    const key = `${question.prompt}|${question.answer}`;
    if (seen.has(key)) {
      problems.push({
        severity: "warning",
        code: "periodic-quiz/duplicate",
        message: `${label} repeats "${question.prompt}" with the same answer.`,
      });
    }
    seen.add(key);
  });
  return problems;
}

const validator: LevelValidator<PqLevelData> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) =>
    level.data.questions.every((question) =>
      question.kind === "find"
        ? ELEMENT_BY_SYMBOL.has(question.answer)
        : question.options?.includes(question.answer) === true,
    ),
};

describe("periodic-quiz campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(periodicQuizCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(periodicQuizCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(LEGACY_LEVELS).toHaveLength(100);
    expect(periodicQuizCampaign.levels[0]?.id).toBe("periodic-quiz-001");
    expect(periodicQuizCampaign.levels[0]?.data.name).toBe("First Elements");
    expect(periodicQuizCampaign.levels[0]?.data.questions[0]?.prompt).toBe("Which element has atomic number 1?");
    expect(periodicQuizCampaign.levels[0]?.data.questions[0]?.answer).toBe("Hydrogen");
    expect(periodicQuizCampaign.levels[99]?.id).toBe("periodic-quiz-100");
    expect(periodicQuizCampaign.levels[99]?.data.name).toBe("Periodic Master");
    expect(periodicQuizCampaign.levels.reduce((sum, level) => sum + level.data.questions.length, 0)).toBeGreaterThan(1000);
  });

  it("keeps every static level answerable", () => {
    for (const level of periodicQuizCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 120, 121, 131, 500]) {
      const first = periodicQuizCampaign.generate(index);
      const second = periodicQuizCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`periodic-quiz-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data).filter((problem) => problem.severity === "error"), first.id).toEqual([]);
    }
  });
});
