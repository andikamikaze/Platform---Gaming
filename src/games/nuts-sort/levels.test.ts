import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { CAP, MAX_COLORS, applySolution, isDoneBolt, isSolved, solve } from "./logic";
import { CAMPAIGN_LEVELS, nutSortCampaign, type NutSortLevel } from "./levels";

function boardProblems(level: NutSortLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const { start, colors, nutsPerColor, emptyBolts, par, moveLimit } = level;
  if (!Array.isArray(start) || start.length < 2) {
    return [{ severity: "error", code: "nuts/bolts", message: "A level needs at least two bolts." }];
  }
  if (!Number.isInteger(colors) || colors < 1 || colors > MAX_COLORS) {
    problems.push({ severity: "error", code: "nuts/colors", message: `Invalid color count ${colors}.` });
  }
  if (nutsPerColor !== CAP) {
    problems.push({ severity: "error", code: "nuts/per-color", message: `nutsPerColor must be ${CAP}.` });
  }
  if (!Number.isInteger(emptyBolts) || emptyBolts < 1) {
    problems.push({ severity: "error", code: "nuts/empty", message: "A level needs at least one empty bolt." });
  }
  if (start.length !== colors + emptyBolts) {
    problems.push({
      severity: "error",
      code: "nuts/bolt-count",
      message: `Expected ${colors + emptyBolts} bolts, got ${start.length}.`,
    });
  }

  const counts = new Map<number, number>();
  let empties = 0;
  start.forEach((bolt, index) => {
    if (!Array.isArray(bolt)) {
      problems.push({ severity: "error", code: "nuts/bolt", message: `Bolt ${index + 1} is not an array.` });
      return;
    }
    if (bolt.length === 0) empties += 1;
    if (bolt.length > CAP) {
      problems.push({ severity: "error", code: "nuts/capacity", message: `Bolt ${index + 1} overflows.` });
    }
    if (isDoneBolt(bolt, nutsPerColor)) {
      problems.push({ severity: "error", code: "nuts/pre-solved", message: `Bolt ${index + 1} starts finished.` });
    }
    for (const value of bolt) {
      if (!Number.isInteger(value) || value < 0 || value >= colors) {
        problems.push({
          severity: "error",
          code: "nuts/color",
          message: `Bolt ${index + 1} has invalid nut ${value}.`,
        });
        continue;
      }
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  });

  if (empties !== emptyBolts) {
    problems.push({
      severity: "error",
      code: "nuts/empties",
      message: `Expected ${emptyBolts} empty bolts, got ${empties}.`,
    });
  }
  for (let color = 0; color < colors; color += 1) {
    const count = counts.get(color) ?? 0;
    if (count !== nutsPerColor) {
      problems.push({
        severity: "error",
        code: "nuts/count",
        message: `Color ${color} appears ${count} times, expected ${nutsPerColor}.`,
      });
    }
  }
  if (isSolved(start, nutsPerColor)) {
    problems.push({ severity: "error", code: "nuts/solved", message: "The level starts solved." });
  }
  if (!Number.isInteger(par) || par <= 0) {
    problems.push({ severity: "warning", code: "nuts/par", message: "Par should be a positive integer." });
  }
  if (!Number.isInteger(moveLimit) || moveLimit <= 0) {
    problems.push({ severity: "error", code: "nuts/move-limit", message: "Move limit must be positive." });
  }
  return problems;
}

const validator: LevelValidator<NutSortLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...boardProblems(level.data)],
  isSolvable: (level) => {
    const path = solve(level.data.start, { nutsPerColor: level.data.nutsPerColor, width: 48 });
    if (!path) return false;
    return isSolved(applySolution(level.data.start, path), level.data.nutsPerColor);
  },
};

describe("nuts-sort campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(nutSortCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("ports exactly the 100 legacy level specs", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(nutSortCampaign.levels).toHaveLength(100);
    for (const level of nutSortCampaign.levels) {
      expect(level.data.colors).toBeGreaterThanOrEqual(1);
      expect(level.data.colors).toBeLessThanOrEqual(MAX_COLORS);
      expect(level.data.start.length).toBe(level.data.colors + level.data.emptyBolts);
      expect(level.difficulty).toBeGreaterThanOrEqual(1);
      expect(level.difficulty).toBeLessThanOrEqual(10);
    }
  });

  it(
    "generates deterministic, solvable levels past 100",
    () => {
      for (const index of [101, 110, 130]) {
        const first = nutSortCampaign.generate(index);
        const second = nutSortCampaign.generate(index);
        expect(first).toEqual(second);
        expect(first.index).toBe(index);
        expect(first.data.start.length).toBe(first.data.colors + first.data.emptyBolts);
        const path = solve(first.data.start, { nutsPerColor: first.data.nutsPerColor, width: 48 });
        expect(path, first.id).not.toBeNull();
        expect(isSolved(applySolution(first.data.start, path ?? []), first.data.nutsPerColor), first.id).toBe(true);
      }
    },
    180_000,
  );
});
