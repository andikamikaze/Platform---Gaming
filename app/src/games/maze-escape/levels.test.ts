import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { isSolvable, parseMaze, validateMaze } from "./logic";
import { type MazeLevel, mazeEscapeCampaign } from "./levels";

const validator: LevelValidator<MazeLevel> = {
  validate: (level) => {
    const problems: LevelProblem[] = [...validatePuzzleLevel(level)];
    for (const message of validateMaze(level.data)) {
      problems.push({ severity: "error", code: "maze/invalid", message });
    }
    return problems;
  },
  isSolvable: (level) => {
    try {
      return isSolvable(parseMaze(level.data));
    } catch {
      return false;
    }
  },
};

describe("maze-escape campaign", () => {
  it(
    "validates 100 handcrafted mazes plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(mazeEscapeCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    180_000,
  );

  it("keeps all 100 legacy mazes in order", () => {
    expect(mazeEscapeCampaign.levels).toHaveLength(100);
    expect(mazeEscapeCampaign.levels[0]?.id).toBe("maze-escape-001");
    expect(mazeEscapeCampaign.levels[0]?.data.name).toBe("The Hallway");
    expect(mazeEscapeCampaign.levels[99]?.id).toBe("maze-escape-100");
    expect(mazeEscapeCampaign.levels[99]?.data.name).toBe("Master Maze");
    for (const level of mazeEscapeCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("solve");
      expect(level.data.map.length, level.id).toBeGreaterThan(0);
    }
  });

  it("solves every static maze from start to key to exit", () => {
    for (const level of mazeEscapeCampaign.levels) {
      const maze = parseMaze(level.data);
      expect(isSolvable(maze), level.id).toBe(true);
      expect(maze.gems.length, level.id).toBeGreaterThan(0);
      expect(maze.ghosts.length, level.id).toBeGreaterThan(0);
    }
  });

  it("generates deterministic, solvable mazes past 100", () => {
    for (const index of [101, 102, 105, 150]) {
      const first = mazeEscapeCampaign.generate(index);
      const second = mazeEscapeCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`maze-escape-${index}`);
      const maze = parseMaze(first.data);
      expect(isSolvable(maze), first.id).toBe(true);
      expect(maze.gems.length, first.id).toBeGreaterThan(0);
      expect(maze.ghosts.length, first.id).toBeGreaterThan(0);
    }
  });
});
