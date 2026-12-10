import { describe, expect, it } from "vitest";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { type PacLevel, isLevelSolvable, levelProblems, mazeRows, ROWS, COLS } from "./logic";
import { CAMPAIGN_LEVELS, pacManCampaign } from "./levels";

function problemsFor(level: PacLevel): LevelProblem[] {
  return levelProblems(level).map((message) => ({
    severity: "error",
    code: "pac-man/level",
    message,
  }));
}

const validator: LevelValidator<PacLevel> = {
  validate: (level) => problemsFor(level.data),
  isSolvable: (level) => isLevelSolvable(level.data),
  // No countSolutions: a real-time arcade level has no single solution to count.
};

describe("pac-man campaign", () => {
  it(
    "validates 100 handcrafted mazes plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(pacManCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps all 100 legacy mazes in order", () => {
    expect(pacManCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    expect(pacManCampaign.levels[0]?.id).toBe("pac-man-001");
    expect(pacManCampaign.levels[99]?.id).toBe("pac-man-100");
    expect(pacManCampaign.levels[0]?.data.target).toBe(131);
    expect(pacManCampaign.levels[99]?.data.target).toBe(125);
    for (const level of pacManCampaign.levels) {
      expect(level.data.maze, level.id).toHaveLength(COLS * ROWS);
      expect(mazeRows(level.data.maze), level.id).toHaveLength(ROWS);
      expect(level.data.spawns, level.id).toHaveLength(2);
    }
  });

  it("keeps every static level valid and solvable", () => {
    for (const level of pacManCampaign.levels) {
      expect(levelProblems(level.data), level.id).toEqual([]);
      expect(isLevelSolvable(level.data), level.id).toBe(true);
    }
  });

  it("generates deterministic, solvable mazes past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = pacManCampaign.generate(index);
      const second = pacManCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`pac-man-${index}`);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("ramps endless ghosts down to the legacy speed floor", () => {
    const finalStatic = pacManCampaign.levels[99]?.data.ghost.ms ?? 112;
    expect(pacManCampaign.generate(101).data.ghost.ms).toBeLessThanOrEqual(finalStatic);
    expect(pacManCampaign.generate(1000).data.ghost.ms).toBe(104);
  });
});
