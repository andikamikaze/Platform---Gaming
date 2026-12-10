import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { openingPlayable } from "./logic";
import { type ColorBlockLevel, colorBlockCampaign, legacyLevelCount } from "./levels";

function levelProblems(level: ColorBlockLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(level.targetScore) || level.targetScore <= 0) {
    push("color-block/target-score", `Target score must be a positive integer, got ${level.targetScore}.`);
  }
  if (!Number.isInteger(level.targetLines) || level.targetLines < 0) {
    push("color-block/target-lines", `Target lines must be a non-negative integer, got ${level.targetLines}.`);
  }
  if (!Number.isInteger(level.seed) || level.seed < 0) {
    push("color-block/seed", `Seed must be a non-negative integer, got ${level.seed}.`);
  }
  if (level.objective.type !== "target-score") {
    push("color-block/objective", `Expected a target-score objective, got "${level.objective.type}".`);
  } else if (level.objective.target !== level.targetScore) {
    push(
      "color-block/objective-target",
      `Objective target ${level.objective.target} does not match target score ${level.targetScore}.`,
    );
  }

  return problems;
}

const validator: LevelValidator<ColorBlockLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  // Score attack with an endless tray stream: there is no enumerable solution
  // set, so the necessary condition is that the opening tray is playable.
  // The reference hint/solver AI is exercised in logic.test.ts instead.
  isSolvable: (level) => openingPlayable(level.data.seed),
};

describe("color-block campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(colorBlockCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps all 100 legacy levels intact", () => {
    expect(legacyLevelCount()).toBe(100);
    expect(colorBlockCampaign.levels).toHaveLength(100);
    expect(colorBlockCampaign.levels[0]?.id).toBe("color-block-001");
    expect(colorBlockCampaign.levels[0]?.data.targetScore).toBe(60);
    expect(colorBlockCampaign.levels[0]?.data.seed).toBe(1001);
    expect(colorBlockCampaign.levels[99]?.id).toBe("color-block-100");
    expect(colorBlockCampaign.levels[99]?.data.targetScore).toBe(3450);
    expect(colorBlockCampaign.levels[99]?.data.targetLines).toBe(14);
    expect(colorBlockCampaign.levels[99]?.data.seed).toBe(1100);
    for (const level of colorBlockCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("target-score");
      if (level.data.objective.type === "target-score") {
        expect(level.data.objective.target, level.id).toBe(level.data.targetScore);
      }
      expect(level.data.targetScore, level.id).toBeGreaterThan(0);
      expect(level.data.targetLines, level.id).toBeGreaterThanOrEqual(0);
    }
  });

  it("generates deterministic endless levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = colorBlockCampaign.generate(index);
      const second = colorBlockCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`color-block-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.targetScore).toBeGreaterThanOrEqual(3450);
      expect(first.data.seed).toBe(2000 + index * 37);
      expect(first.data.targetLines === 0 || first.data.targetLines >= 14).toBe(true);
      expect(openingPlayable(first.data.seed), first.id).toBe(true);
    }
  });

  it("keeps the legacy target curve monotonic", () => {
    const scores = colorBlockCampaign.levels.map((level) => level.data.targetScore);
    for (let index = 1; index < scores.length; index += 1) {
      expect(scores[index] ?? 0, `level ${index + 1}`).toBeGreaterThanOrEqual(scores[index - 1] ?? 0);
    }
  });
});
