import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { ARENA, MAX_SHAPE, SEQ, shapeAt, maxReachableShape } from "./logic";
import { type ShapeMergeLevel, CAMPAIGN_LEVELS, shapeMergeCampaign } from "./levels";

function levelProblems(level: ShapeMergeLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  if (!Number.isInteger(level.goalShape) || level.goalShape < 1 || level.goalShape > MAX_SHAPE) {
    problems.push({ severity: "error", code: "shape/goal", message: `Invalid goal element ${level.goalShape}.` });
  }
  if (!Array.isArray(level.queue) || level.queue.length === 0) {
    problems.push({ severity: "error", code: "shape/queue", message: "Drop queue is empty." });
  } else if (level.queue.some((shape) => !Number.isInteger(shape) || shape < 0 || shape > MAX_SHAPE)) {
    problems.push({
      severity: "error",
      code: "shape/queue-shape",
      message: "Drop queue contains an invalid shape.",
    });
  }
  if (!Array.isArray(level.start)) {
    problems.push({ severity: "error", code: "shape/start", message: "Start pieces must be an array." });
    return problems;
  }
  if (level.start.length > 8) {
    problems.push({
      severity: "error",
      code: "shape/start-count",
      message: `Too many start pieces (${level.start.length}).`,
    });
  }
  level.start.forEach((piece, index) => {
    if (!Number.isInteger(piece.shape) || piece.shape < 0 || piece.shape > MAX_SHAPE) {
      problems.push({
        severity: "error",
        code: "shape/start-shape",
        message: `Start piece ${index + 1} has an invalid shape.`,
      });
      return;
    }
    const radius = shapeAt(piece.shape).radius;
    if (!Number.isFinite(piece.x) || piece.x < ARENA.left + radius || piece.x > ARENA.right - radius) {
      problems.push({
        severity: "error",
        code: "shape/start-x",
        message: `Start piece ${index + 1} is outside the arena walls.`,
      });
    }
    if (!Number.isFinite(piece.y) || piece.y < radius + 2 || piece.y > ARENA.floor - radius) {
      problems.push({
        severity: "error",
        code: "shape/start-y",
        message: `Start piece ${index + 1} is outside the arena floor.`,
      });
    }
  });
  return problems;
}

const validator: LevelValidator<ShapeMergeLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  // Resource solver: the goal shape is reachable by merging the start pieces
  // plus three passes over the (cycling) drop queue.
  isSolvable: (level) => {
    const { goalShape, queue, start } = level.data;
    const reachable = maxReachableShape(
      start.map((piece) => piece.shape),
      queue.length > 0 ? queue : SEQ,
    );
    return reachable >= goalShape;
  },
};

describe("shape-merge campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(shapeMergeCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps exactly the 100 legacy handcrafted levels", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(shapeMergeCampaign.levels).toHaveLength(100);
    for (const level of shapeMergeCampaign.levels) {
      const objective = level.data.objective;
      expect(objective.type, level.id).toBe("merge");
      if (objective.type === "merge") expect(objective.target, level.id).toBe(level.data.goalShape);
      expect(level.data.queue.length, level.id).toBeGreaterThan(0);
      expect(level.data.goalShape, level.id).toBeGreaterThanOrEqual(1);
      expect(level.data.goalShape, level.id).toBeLessThanOrEqual(MAX_SHAPE);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 130, 131, 161, 240, 500]) {
      const first = shapeMergeCampaign.generate(index);
      const second = shapeMergeCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`shape-merge-${index}`);
      const data = first.data;
      expect(data.endless).toBe(true);
      expect(data.queue.length).toBeGreaterThanOrEqual(SEQ.length);
      const reachable = maxReachableShape(
        data.start.map((piece) => piece.shape),
        data.queue,
      );
      expect(reachable, first.id).toBeGreaterThanOrEqual(data.goalShape);
      expect([4, 5], first.id).toContain(data.goalShape);
    }
  });
});
