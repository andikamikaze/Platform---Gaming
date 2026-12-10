import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isQuestionValid, type GqLevelData } from "./logic";
import { CAMPAIGN_LEVELS, LEGACY_LEVELS, geographyQuizCampaign } from "./levels";

function levelProblems(data: GqLevelData): LevelProblem[] {
  const problems: LevelProblem[] = [];
  if (typeof data.name !== "string" || data.name.trim().length === 0) {
    problems.push({ severity: "error", code: "geography-quiz/name", message: "Level name is empty." });
  }
  if (typeof data.topic !== "string" || data.topic.trim().length === 0) {
    problems.push({ severity: "error", code: "geography-quiz/topic", message: "Level topic is empty." });
  }
  if (!Number.isInteger(data.timeLimit) || data.timeLimit < 8 || data.timeLimit > 60) {
    problems.push({
      severity: "error",
      code: "geography-quiz/time",
      message: `Invalid per-question time limit ${data.timeLimit}.`,
    });
  }
  if (!Array.isArray(data.questions) || data.questions.length < 5) {
    problems.push({
      severity: "error",
      code: "geography-quiz/questions",
      message: `Expected at least 5 questions, got ${Array.isArray(data.questions) ? data.questions.length : "none"}.`,
    });
    return problems;
  }
  if (!Number.isInteger(data.pass) || data.pass < 1 || data.pass > data.questions.length) {
    problems.push({
      severity: "error",
      code: "geography-quiz/pass",
      message: `Pass mark ${data.pass} is outside 1..${data.questions.length}.`,
    });
  }

  const seen = new Set<string>();
  data.questions.forEach((question, position) => {
    const label = `Question ${position + 1}`;
    if (!isQuestionValid(question)) {
      problems.push({
        severity: "error",
        code: "geography-quiz/question",
        message: `${label} is missing a prompt, unique options, the answer, hint, explanation or flag design.`,
      });
      return;
    }
    const key = `${question.prompt}|${question.answer}`;
    if (seen.has(key)) {
      problems.push({
        severity: "warning",
        code: "geography-quiz/duplicate",
        message: `${label} repeats "${question.prompt}" with the same answer.`,
      });
    }
    seen.add(key);
  });
  return problems;
}

const validator: LevelValidator<GqLevelData> = {
  validate: (level) => levelProblems(level.data),
  isSolvable: (level) => level.data.questions.every((question) => question.options.includes(question.answer)),
};

describe("geography-quiz campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(geographyQuizCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(geographyQuizCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(LEGACY_LEVELS).toHaveLength(100);
    expect(geographyQuizCampaign.levels[0]?.id).toBe("geography-quiz-001");
    expect(geographyQuizCampaign.levels[0]?.data.name).toBe("World Warm-Up");
    expect(geographyQuizCampaign.levels[0]?.data.questions[0]?.prompt).toBe("What is the capital of Japan?");
    expect(geographyQuizCampaign.levels[0]?.data.questions[0]?.answer).toBe("Tokyo");
    expect(geographyQuizCampaign.levels[99]?.id).toBe("geography-quiz-100");
    expect(geographyQuizCampaign.levels[99]?.data.name).toBe("World Master");
    expect(geographyQuizCampaign.levels.reduce((sum, level) => sum + level.data.questions.length, 0)).toBe(1000);
  });

  it("keeps every static level answerable", () => {
    for (const level of geographyQuizCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
    }
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 120, 121, 131, 500]) {
      const first = geographyQuizCampaign.generate(index);
      const second = geographyQuizCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`geography-quiz-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data).filter((problem) => problem.severity === "error"), first.id).toEqual([]);
    }
  });
});
