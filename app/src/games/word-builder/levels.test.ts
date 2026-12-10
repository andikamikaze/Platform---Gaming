import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { MIN_WORDS, buildableWords } from "./logic";
import { RACK_SIZE, wordBuilderCampaign, type WordBuilderLevel } from "./levels";

function levelProblems(level: WordBuilderLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];

  if (!new RegExp(`^[A-Z]{${RACK_SIZE}}$`).test(level.letters)) {
    problems.push({
      severity: "error",
      code: "word-builder/letters",
      message: `Rack "${level.letters}" must be ${RACK_SIZE} uppercase letters.`,
    });
  }
  if (!Number.isInteger(level.target) || level.target < 3 || level.target > 12) {
    problems.push({
      severity: "error",
      code: "word-builder/target",
      message: `Target ${level.target} is outside 3-12.`,
    });
  }
  if (!Number.isFinite(level.timeMs) || level.timeMs < 30_000) {
    problems.push({
      severity: "error",
      code: "word-builder/time",
      message: `Time ${level.timeMs}ms is below the 30s floor.`,
    });
  }
  if (!Number.isFinite(level.passCostMs) || level.passCostMs < 1_000) {
    problems.push({
      severity: "error",
      code: "word-builder/pass-cost",
      message: `Skip cost ${level.passCostMs}ms is below the 1s floor.`,
    });
  }
  if (!level.theme.trim()) {
    problems.push({ severity: "error", code: "word-builder/theme", message: "Missing theme." });
  }
  if (!level.clue.trim()) {
    problems.push({ severity: "error", code: "word-builder/clue", message: "Missing clue." });
  }

  return problems;
}

const validator: LevelValidator<WordBuilderLevel> = {
  validate: (level) => levelProblems(level.data),
  // A rack is solvable when it can spell at least `target` distinct words.
  isSolvable: (level) => buildableWords(level.data.letters).length >= level.data.target,
};

describe("word-builder campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(wordBuilderCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level order and data", () => {
    expect(wordBuilderCampaign.levels).toHaveLength(100);
    expect(wordBuilderCampaign.levels[0]?.data).toMatchObject({
      theme: "Garden Start",
      letters: "ARGSDEN",
      target: 4,
      timeMs: 120_000,
    });
    expect(wordBuilderCampaign.levels[99]?.data).toMatchObject({
      theme: "Grand Finale",
      letters: "RENTAAI",
      target: 8,
      timeMs: 60_000,
    });
  });

  it("keeps every static rack winnable", () => {
    for (const level of wordBuilderCampaign.levels) {
      expect(level.data.letters, level.id).toHaveLength(RACK_SIZE);
      expect(buildableWords(level.data.letters).length, level.id).toBeGreaterThanOrEqual(level.data.target);
    }
  });

  it("generates deterministic endless levels from 101", () => {
    for (const index of [101, 102, 150, 201]) {
      const first = wordBuilderCampaign.generate(index);
      const second = wordBuilderCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`word-builder-${index}`);
      const buildable = buildableWords(first.data.letters).length;
      expect(buildable, first.id).toBeGreaterThanOrEqual(first.data.target);
      expect(buildable, first.id).toBeGreaterThanOrEqual(MIN_WORDS);
    }
  });
});
