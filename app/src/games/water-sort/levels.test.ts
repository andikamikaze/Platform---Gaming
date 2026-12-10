import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { CAP, isSolved, solve } from "./logic";
import { type WaterSortLevel, waterSortCampaign } from "./levels";

function boardProblems(level: WaterSortLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const { bottles, colors } = level;
  if (!Array.isArray(bottles) || bottles.length < 2) {
    return [{ severity: "error", code: "water/bottles", message: "A level needs at least two bottles." }];
  }
  if (!Number.isInteger(colors) || colors < 1 || colors > 7) {
    problems.push({ severity: "error", code: "water/colors", message: `Invalid color count ${colors}.` });
  }

  const counts = new Map<number, number>();
  let empties = 0;
  bottles.forEach((bottle, index) => {
    if (!Array.isArray(bottle)) {
      problems.push({ severity: "error", code: "water/bottle", message: `Bottle ${index + 1} is not an array.` });
      return;
    }
    if (bottle.length === 0) empties += 1;
    if (bottle.length > CAP) {
      problems.push({ severity: "error", code: "water/capacity", message: `Bottle ${index + 1} overflows.` });
    }
    for (const value of bottle) {
      if (!Number.isInteger(value) || value < 0 || value >= colors) {
        problems.push({
          severity: "error",
          code: "water/color",
          message: `Bottle ${index + 1} has invalid color ${value}.`,
        });
        continue;
      }
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  });

  if (empties === 0) {
    problems.push({ severity: "error", code: "water/no-empty", message: "A level needs an empty bottle." });
  }
  for (let color = 0; color < colors; color += 1) {
    const count = counts.get(color) ?? 0;
    if (count !== CAP) {
      problems.push({
        severity: "error",
        code: "water/count",
        message: `Color ${color} appears ${count} times, expected ${CAP}.`,
      });
    }
  }
  if (!Number.isInteger(level.par) || level.par <= 0) {
    problems.push({ severity: "warning", code: "water/par", message: "Par should be a positive integer." });
  }
  return problems;
}

const validator: LevelValidator<WaterSortLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...boardProblems(level.data)],
  isSolvable: (level) => solve(level.data.bottles) !== null,
};

describe("water-sort campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(waterSortCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it(
    "keeps every static level solvable and non-trivial",
    () => {
      for (const level of waterSortCampaign.levels) {
        expect(isSolved(level.data.bottles), level.id).toBe(false);
        const path = solve(level.data.bottles);
        expect(path, level.id).not.toBeNull();
        expect(path?.length ?? 0, level.id).toBeGreaterThan(0);
      }
    },
    120_000,
  );

  it(
    "generates deterministic, solvable levels past 100",
    () => {
      for (const index of [101, 102, 150, 240]) {
        const first = waterSortCampaign.generate(index);
        const second = waterSortCampaign.generate(index);
        expect(first).toEqual(second);
        expect(first.data.bottles.length).toBeGreaterThanOrEqual(first.data.colors + 2);
        expect(solve(first.data.bottles), first.id).not.toBeNull();
      }
    },
    120_000,
  );
});
