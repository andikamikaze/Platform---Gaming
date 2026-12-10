import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { CELL_COUNT, COLORS, replaySolution } from "./logic";
import { type BlockPopLevel, blockPopCampaign } from "./levels";

function levelProblems(level: BlockPopLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!Number.isInteger(level.moves) || level.moves <= 0) {
    push("block-pop/moves", `Invalid move limit ${level.moves}.`);
  }
  if (!Number.isInteger(level.colors) || level.colors < 3 || level.colors > COLORS.length) {
    push("block-pop/colors", `Invalid color count ${level.colors}.`);
  }
  if (!Number.isInteger(level.seed)) {
    push("block-pop/seed", `Invalid seed ${level.seed}.`);
  }
  if (level.goals.length === 0) {
    push("block-pop/goals", "A level needs at least one goal.");
  }
  for (const goal of level.goals) {
    if (!Number.isFinite(goal.value) || goal.value <= 0) {
      push("block-pop/goal-value", `Invalid goal value ${goal.value}.`);
    }
    if (goal.type === "collect" && !COLORS.some((color) => color.id === goal.color)) {
      push("block-pop/goal-color", `Unknown goal color ${goal.color}.`);
    }
  }

  if (level.solution.length === 0) {
    push("block-pop/solution", "Level has no verified solution.");
  } else if (
    level.solution.some((index) => !Number.isInteger(index) || index < 0 || index >= CELL_COUNT)
  ) {
    push("block-pop/solution-cell", "Solution taps a cell outside the board.");
  } else {
    const replay = replaySolution(level, level.solution);
    if (!replay.ok) push("block-pop/solution-illegal", "Solution contains an illegal tap.");
    else if (replay.wonAtMove === null) {
      push("block-pop/solution-incomplete", "Solution does not complete the goals.");
    }
  }

  return problems;
}

const validator: LevelValidator<BlockPopLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => {
    const replay = replaySolution(level.data, level.data.solution);
    return replay.ok && replay.wonAtMove !== null;
  },
};

describe("block-pop campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(blockPopCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table order and fields", () => {
    expect(blockPopCampaign.levels).toHaveLength(100);
    const first = blockPopCampaign.levels[0];
    expect(first?.id).toBe("block-pop-001");
    expect(first?.data.moves).toBe(22);
    expect(first?.data.colors).toBe(4);
    expect(first?.data.seed).toBe(101);
    expect(first?.data.goals).toEqual([{ type: "score", value: 1120 }]);
    const last = blockPopCampaign.levels[99];
    expect(last?.id).toBe("block-pop-100");
    expect(last?.data.moves).toBe(12);
    expect(last?.data.seed).toBe(200);
    for (const level of blockPopCampaign.levels) {
      expect(level.data.objective.type, level.id).toBe("clear");
      expect(level.data.limits?.moves, level.id).toBe(level.data.moves);
      expect(level.data.solution.length, level.id).toBeGreaterThan(0);
    }
  });

  it("replays every static solution to a win", () => {
    for (const level of blockPopCampaign.levels) {
      const replay = replaySolution(level.data, level.data.solution);
      expect(replay.ok, level.id).toBe(true);
      expect(replay.wonAtMove, level.id).not.toBeNull();
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = blockPopCampaign.generate(index);
      const second = blockPopCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`block-pop-${index}`);
      expect(first.data.endless).toBe(true);
      expect(first.data.goals.length).toBeGreaterThan(0);
      const replay = replaySolution(first.data, first.data.solution);
      expect(replay.ok, first.id).toBe(true);
      expect(replay.wonAtMove, first.id).not.toBeNull();
    }
  });
});
