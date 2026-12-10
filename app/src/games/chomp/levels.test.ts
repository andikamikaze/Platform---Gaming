import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isPoisonOnly, remainingCount } from "./logic";
import { CAMPAIGN_LEVELS, type ChompLevel, chompCampaign, generateEndlessLevel } from "./levels";

function levelProblems(level: ChompLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };
  const { name, rows, cols, widths, ai } = level;

  if (!name.trim()) push("chomp/name", "Level name is empty.");
  if (!Number.isInteger(rows) || rows < 3 || rows > 8) {
    push("chomp/rows", `Rows must be an integer 3-8, got ${rows}.`);
  }
  if (!Number.isInteger(cols) || cols < 4 || cols > 10) {
    push("chomp/cols", `Columns must be an integer 4-10, got ${cols}.`);
  }
  if (widths.length !== rows) {
    push("chomp/widths-length", `Expected ${rows} row widths, got ${widths.length}.`);
  }
  widths.forEach((width, row) => {
    if (!Number.isInteger(width) || width < 0 || width > cols) {
      push("chomp/width", `Row ${row} width ${width} is outside 0-${cols}.`);
    }
    if (row > 0 && width > (widths[row - 1] ?? 0)) {
      push("chomp/monotonic", `Row ${row} is wider than the row below it.`);
    }
  });
  if ((widths[0] ?? 0) < 1) push("chomp/poison", "The poison square is missing.");
  if (isPoisonOnly(widths)) push("chomp/terminal", "Level starts with only the poison square.");
  if (remainingCount(widths) < 2) {
    push("chomp/tiny", "Level needs at least one chocolate square besides poison.");
  }
  if (ai !== "easy" && ai !== "hard") push("chomp/ai", `Unknown AI difficulty "${String(ai)}".`);
  if (level.objective !== "win") push("chomp/objective", "Objective must be win.");
  return problems;
}

const validator: LevelValidator<ChompLevel> = {
  validate: (level) => levelProblems(level.data),
  // A level is playable while at least one non-poison bite exists.
  isSolvable: (level) => {
    const { widths } = level.data;
    return !isPoisonOnly(widths) && remainingCount(widths) > 1;
  },
  // Chomp has many legal continuations per position, so uniqueness is not meaningful.
};

describe("chomp campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(chompCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table intact", () => {
    expect(chompCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(chompCampaign.levels[0]?.id).toBe("chomp-001");
    expect(chompCampaign.levels[0]?.data.name).toBe("First Bite");
    expect(chompCampaign.levels[9]?.data.name).toBe("Long Ledge");
    expect(chompCampaign.levels[99]?.id).toBe("chomp-100");
    expect(chompCampaign.levels[99]?.data.name).toBe("Poison Master");
    for (const level of chompCampaign.levels) {
      const { widths, rows } = level.data;
      expect(widths, level.id).toHaveLength(rows);
      for (let row = 1; row < widths.length; row += 1) {
        expect(widths[row] ?? 0, level.id).toBeLessThanOrEqual(widths[row - 1] ?? 0);
      }
      expect(isPoisonOnly(widths), level.id).toBe(false);
    }
  });

  it("keeps a rising difficulty curve across the static campaign", () => {
    expect(chompCampaign.levels[0]?.difficulty).toBe(1);
    expect(chompCampaign.levels[49]?.difficulty).toBe(5);
    expect(chompCampaign.levels[99]?.difficulty).toBe(10);
  });

  it("generates deterministic, playable levels past 100", () => {
    const indexes = [...Array.from({ length: 30 }, (_, offset) => 101 + offset), 150, 500, 9999];
    for (const index of indexes) {
      const first = chompCampaign.generate(index);
      const second = chompCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`chomp-${index}`);
      const { widths, rows, cols } = first.data;
      expect(widths, first.id).toHaveLength(rows);
      expect(rows).toBeGreaterThanOrEqual(3);
      expect(rows).toBeLessThanOrEqual(8);
      expect(cols).toBeGreaterThanOrEqual(4);
      expect(cols).toBeLessThanOrEqual(10);
      for (const width of widths) {
        expect(width).toBeGreaterThanOrEqual(0);
        expect(width).toBeLessThanOrEqual(cols);
      }
      expect(isPoisonOnly(widths), first.id).toBe(false);
      expect(remainingCount(widths), first.id).toBeGreaterThan(1);
    }
  });

  it("matches the legacy endless generator output", () => {
    // Values produced by the original Gaming/chomp.js generateEndlessLevel.
    const expected = [
      { index: 101, rows: 8, cols: 10, widths: [10, 10, 10, 10, 10, 10, 10, 9], ai: "hard", name: "Endless 1" },
      { index: 150, rows: 7, cols: 10, widths: [1, 1, 1, 0, 0, 0, 0], ai: "hard", name: "Endless 50" },
      { index: 500, rows: 8, cols: 10, widths: [4, 0, 0, 0, 0, 0, 0, 0], ai: "hard", name: "Endless 400" },
    ] as const;
    for (const entry of expected) {
      const level = generateEndlessLevel(entry.index);
      expect(level.rows, String(entry.index)).toBe(entry.rows);
      expect(level.cols, String(entry.index)).toBe(entry.cols);
      expect(level.widths, String(entry.index)).toEqual([...entry.widths]);
      expect(level.ai, String(entry.index)).toBe(entry.ai);
      expect(level.name, String(entry.index)).toBe(entry.name);
    }
  });
});
