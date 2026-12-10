import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { cluesOf, countSolutions, gridToSolution, solvePuzzle } from "./logic";
import { type NonogramLevel, nonogramCampaign } from "./levels";

function nonogramProblems(level: NonogramLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const { width, height, grid } = level;

  if (!Number.isInteger(width) || width < 1 || width > 64) {
    problems.push({ severity: "error", code: "nonogram/width", message: `Invalid width ${width}.` });
  }
  if (!Number.isInteger(height) || height < 1 || height > 64) {
    problems.push({ severity: "error", code: "nonogram/height", message: `Invalid height ${height}.` });
  }
  if (!Array.isArray(grid) || grid.length !== height) {
    problems.push({
      severity: "error",
      code: "nonogram/rows",
      message: `Expected ${height} rows, got ${Array.isArray(grid) ? grid.length : "none"}.`,
    });
    return problems;
  }

  grid.forEach((row, index) => {
    if (typeof row !== "string" || row.length !== width) {
      problems.push({
        severity: "error",
        code: "nonogram/row-width",
        message: `Row ${index + 1} must be ${width} characters.`,
      });
    } else if (!/^[01]+$/.test(row)) {
      problems.push({
        severity: "error",
        code: "nonogram/row-chars",
        message: `Row ${index + 1} may only contain 0 and 1.`,
      });
    }
  });

  if (!grid.some((row) => row.includes("1"))) {
    problems.push({ severity: "error", code: "nonogram/empty", message: "The picture is empty." });
  }
  return problems;
}

function cluesFor(level: NonogramLevel): { rows: number[][]; cols: number[][] } {
  return cluesOf(gridToSolution(level.grid));
}

const validator: LevelValidator<NonogramLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...nonogramProblems(level.data)],
  isSolvable: (level) => {
    const { rows, cols } = cluesFor(level.data);
    return solvePuzzle(rows, cols, level.data.width, level.data.height) !== null;
  },
  countSolutions: (level, limit) => {
    const { rows, cols } = cluesFor(level.data);
    return countSolutions(rows, cols, level.data.width, level.data.height, limit);
  },
};

describe("nonogram campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      // 12 legacy pictures have a second solution; they are kept verbatim, so
      // uniqueness is documented in the dedicated test below instead.
      const issues = await validateCampaign(nonogramCampaign, validator, { checkUniqueSolutions: false });
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps the legacy level order and data", () => {
    expect(nonogramCampaign.levels).toHaveLength(100);
    expect(nonogramCampaign.levels[0]?.data.name).toBe("Plus");
    expect(nonogramCampaign.levels[0]?.data.grid).toEqual([
      "00100",
      "00100",
      "11111",
      "00100",
      "00100",
    ]);
    expect(nonogramCampaign.levels[99]?.data.name).toBe("Grand Master");
  });

  it(
    "keeps every static level solvable",
    () => {
      for (const level of nonogramCampaign.levels) {
        const { rows, cols } = cluesFor(level.data);
        expect(solvePuzzle(rows, cols, level.data.width, level.data.height), level.id).not.toBeNull();
      }
    },
    120_000,
  );

  it(
    "documents the ambiguous legacy pictures",
    () => {
      const ambiguous: string[] = [];
      for (const level of nonogramCampaign.levels) {
        const { rows, cols } = cluesFor(level.data);
        const count = countSolutions(rows, cols, level.data.width, level.data.height, 2);
        expect(count, level.id).toBeGreaterThanOrEqual(1);
        if (count > 1) ambiguous.push(level.id);
      }
      // The handcrafted artwork is ported as-is; exactly 12 pictures admit a
      // second solution. They stay because the intended picture is level data.
      expect(ambiguous).toHaveLength(12);
    },
    120_000,
  );

  it(
    "generates deterministic, solvable, correctly sized levels past 100",
    () => {
      for (const index of [101, 102, 120, 121, 151, 250]) {
        const first = nonogramCampaign.generate(index);
        const second = nonogramCampaign.generate(index);
        expect(first).toEqual(second);
        expect(first.index).toBe(index);
        expect(first.data.grid).toHaveLength(first.data.height);
        for (const row of first.data.grid) expect(row).toHaveLength(first.data.width);

        const { rows, cols } = cluesFor(first.data);
        expect(solvePuzzle(rows, cols, first.data.width, first.data.height), first.id).not.toBeNull();
      }
    },
    120_000,
  );
});
