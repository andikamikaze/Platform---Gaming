import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelProblem, LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { ARENA, MAX_ELEMENT, SEQ, elementAt, maxReachableElement } from "./logic";
import { type AtomMergeLevel, CAMPAIGN_LEVELS, atomMergeCampaign } from "./levels";

function levelProblems(level: AtomMergeLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  if (!Number.isInteger(level.goalEl) || level.goalEl < 1 || level.goalEl > MAX_ELEMENT) {
    problems.push({ severity: "error", code: "atom/goal", message: `Invalid goal element ${level.goalEl}.` });
  }
  if (!Array.isArray(level.queue) || level.queue.length === 0) {
    problems.push({ severity: "error", code: "atom/queue", message: "Drop queue is empty." });
  } else if (level.queue.some((el) => !Number.isInteger(el) || el < 0 || el > MAX_ELEMENT)) {
    problems.push({
      severity: "error",
      code: "atom/queue-element",
      message: "Drop queue contains an invalid element.",
    });
  }
  if (!Array.isArray(level.start)) {
    problems.push({ severity: "error", code: "atom/start", message: "Start atoms must be an array." });
    return problems;
  }
  if (level.start.length > 8) {
    problems.push({
      severity: "error",
      code: "atom/start-count",
      message: `Too many start atoms (${level.start.length}).`,
    });
  }
  level.start.forEach((atom, index) => {
    if (!Number.isInteger(atom.el) || atom.el < 0 || atom.el > MAX_ELEMENT) {
      problems.push({
        severity: "error",
        code: "atom/start-element",
        message: `Start atom ${index + 1} has an invalid element.`,
      });
      return;
    }
    const radius = elementAt(atom.el).radius;
    if (!Number.isFinite(atom.x) || atom.x < ARENA.left + radius || atom.x > ARENA.right - radius) {
      problems.push({
        severity: "error",
        code: "atom/start-x",
        message: `Start atom ${index + 1} is outside the arena walls.`,
      });
    }
    if (!Number.isFinite(atom.y) || atom.y < radius + 2 || atom.y > ARENA.floor - radius) {
      problems.push({
        severity: "error",
        code: "atom/start-y",
        message: `Start atom ${index + 1} is outside the arena floor.`,
      });
    }
  });
  return problems;
}

const validator: LevelValidator<AtomMergeLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  // Resource solver: the goal element is reachable by merging the start atoms
  // plus three passes over the (cycling) drop queue.
  isSolvable: (level) => {
    const { goalEl, queue, start } = level.data;
    const reachable = maxReachableElement(
      start.map((atom) => atom.el),
      queue.length > 0 ? queue : SEQ,
    );
    return reachable >= goalEl;
  },
};

describe("atom-merge campaign", () => {
  it(
    "validates 100 handcrafted levels plus a deterministic endless generator",
    async () => {
      const issues = await validateCampaign(atomMergeCampaign, validator);
      expect(hasErrors(issues), formatIssues(issues)).toBe(false);
    },
    120_000,
  );

  it("keeps exactly the 100 legacy handcrafted levels", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(atomMergeCampaign.levels).toHaveLength(100);
    for (const level of atomMergeCampaign.levels) {
      const objective = level.data.objective;
      expect(objective.type, level.id).toBe("merge");
      if (objective.type === "merge") expect(objective.target, level.id).toBe(level.data.goalEl);
      expect(level.data.queue.length, level.id).toBeGreaterThan(0);
      expect(level.data.goalEl, level.id).toBeGreaterThanOrEqual(1);
      expect(level.data.goalEl, level.id).toBeLessThanOrEqual(MAX_ELEMENT);
    }
  });

  it("generates deterministic, solvable levels past 100", () => {
    for (const index of [101, 102, 130, 131, 161, 240, 500]) {
      const first = atomMergeCampaign.generate(index);
      const second = atomMergeCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`atom-merge-${index}`);
      const data = first.data;
      expect(data.endless).toBe(true);
      expect(data.queue.length).toBeGreaterThanOrEqual(SEQ.length);
      const reachable = maxReachableElement(
        data.start.map((atom) => atom.el),
        data.queue,
      );
      expect(reachable, first.id).toBeGreaterThanOrEqual(data.goalEl);
      expect([4, 5], first.id).toContain(data.goalEl);
    }
  });
});
