import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { TOTAL, isQuestionValid } from "./logic";
import { CAMPAIGN_LEVELS, trueOrFalseCampaign, type TfLevelData } from "./levels";

function levelProblems(data: TfLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  if (typeof data.theme !== "string" || data.theme.trim().length === 0) {
    problems.push({ severity: "error", code: "true-or-false/theme", message: "Level theme is empty." });
  }
  if (!Number.isInteger(data.timeLimit) || data.timeLimit < 5 || data.timeLimit > 10) {
    problems.push({
      severity: "error",
      code: "true-or-false/time",
      message: `Invalid per-question time limit ${data.timeLimit}.`,
    });
  }
  if (!Array.isArray(data.questions) || data.questions.length !== TOTAL) {
    problems.push({
      severity: "error",
      code: "true-or-false/questions",
      message: `Expected ${TOTAL} questions, got ${Array.isArray(data.questions) ? data.questions.length : "none"}.`,
    });
    return problems;
  }

  const seen = new Set<string>();
  data.questions.forEach((question, position) => {
    const label = `Question ${position + 1}`;
    if (!isQuestionValid(question)) {
      problems.push({
        severity: "error",
        code: "true-or-false/question",
        message: `${label} is missing the statement, answer, difficulty, category or explanation.`,
      });
      return;
    }
    if (seen.has(question.q)) {
      problems.push({
        severity: "error",
        code: "true-or-false/duplicate",
        message: `${label} repeats "${question.q}".`,
      });
    }
    seen.add(question.q);
  });

  const facts = data.questions.filter((question) => question.a === true).length;
  if (facts !== TOTAL / 2) {
    problems.push({
      severity: "error",
      code: "true-or-false/balance",
      message: `Expected ${TOTAL / 2} facts and ${TOTAL / 2} myths, got ${facts} facts.`,
    });
  }
  return problems;
}

const validator: LevelValidator<TfLevelData> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => level.data.questions.every((question) => typeof question.a === "boolean"),
};

describe("true-or-false campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(trueOrFalseCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(trueOrFalseCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(trueOrFalseCampaign.levels[0]?.id).toBe("true-or-false-001");
    expect(trueOrFalseCampaign.levels[0]?.data.theme).toBe("Pemanasan");
    expect(trueOrFalseCampaign.levels[0]?.data.timeLimit).toBe(10);
    expect(trueOrFalseCampaign.levels[0]?.data.questions[0]?.q).toBe("Bumi berbentuk bulat sempurna.");
    expect(trueOrFalseCampaign.levels[0]?.data.questions[0]?.a).toBe(false);
    expect(trueOrFalseCampaign.levels[99]?.id).toBe("true-or-false-100");
    expect(trueOrFalseCampaign.levels[99]?.data.theme).toBe("Grand Master");
    expect(trueOrFalseCampaign.levels[99]?.data.timeLimit).toBe(6);
  });

  it("keeps every static level balanced and answerable", () => {
    for (const level of trueOrFalseCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 120, 121, 131, 500]) {
      const first = trueOrFalseCampaign.generate(index);
      const second = trueOrFalseCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`true-or-false-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.questions).toHaveLength(TOTAL);
      expect(levelProblems(first.data), first.id).toEqual([]);
    }
  });
});
