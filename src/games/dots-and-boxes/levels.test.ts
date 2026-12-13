import { describe, expect, it } from "vitest";
import type { LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import { applySetup, objectiveReachable } from "./logic";
import { dotsAndBoxesCampaign, dotsLevelProblems, type DotsLevel } from "./levels";

const validator: LevelValidator<DotsLevel> = {
  validate: (level) => dotsLevelProblems(level.data),
  // A vs-bot position is solvable while the objective is still reachable.
  isSolvable: (level) => objectiveReachable(level.data.objective, applySetup(level.data, 1)),
};

describe("dots-and-boxes campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(dotsAndBoxesCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level order and data", () => {
    expect(dotsAndBoxesCampaign.levels).toHaveLength(100);
    expect(dotsAndBoxesCampaign.levels[0]?.id).toBe("dots-and-boxes-001");
    expect(dotsAndBoxesCampaign.levels[0]?.data.name).toBe("First Dots");
    expect(dotsAndBoxesCampaign.levels[0]?.data.size).toBe(3);
    expect(dotsAndBoxesCampaign.levels[99]?.id).toBe("dots-and-boxes-100");
    expect(dotsAndBoxesCampaign.levels[99]?.data.name).toBe("Centennial Box");
    expect(dotsAndBoxesCampaign.levels[99]?.data.size).toBe(5);

    const ids = dotsAndBoxesCampaign.levels.map((level) => level.id);
    expect(new Set(ids).size).toBe(100);
    for (const level of dotsAndBoxesCampaign.levels) {
      expect(level.data.size, level.id).toBeGreaterThanOrEqual(3);
      expect(level.data.size, level.id).toBeLessThanOrEqual(5);
      expect(["p", "b", "r"], level.id).toContain(level.data.turn);
      expect(level.difficulty, level.id).toBeGreaterThanOrEqual(1);
      expect(level.difficulty, level.id).toBeLessThanOrEqual(10);
    }
  });

  it("keeps the legacy endless generator output", () => {
    const level = dotsAndBoxesCampaign.generate(101).data;
    expect(level.name).toBe("Endless Edge 1");
    expect(level.size).toBe(5);
    expect(level.aiDumb).toBeCloseTo(0.178, 6);
    expect(level.turn).toBe("p");
    expect(level.objective).toEqual({ type: "win" });
    expect(level.preEdges).toEqual([
      ["v-3-1", 2],
      ["h-2-1", 2],
      ["h-3-1", 2],
    ]);
    expect(level.preBoxes).toEqual([
      [2, 1, 2],
      [4, 3, 1],
      [4, 0, 2],
    ]);
  });

  it("generates deterministic, reachable levels past 100", () => {
    for (const index of [101, 102, 110, 150, 500]) {
      const first = dotsAndBoxesCampaign.generate(index);
      const second = dotsAndBoxesCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`dots-and-boxes-${index}`);
      expect(first.data.endless).toBe(true);
      expect(dotsLevelProblems(first.data), first.id).toEqual([]);
      const state = applySetup(first.data, 1);
      expect(state.over, first.id).toBe(false);
      expect(objectiveReachable(first.data.objective, state), first.id).toBe(true);
    }
  });
});
