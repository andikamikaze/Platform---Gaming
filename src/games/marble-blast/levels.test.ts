import { describe, expect, it } from "vitest";
import { validatePuzzleLevel } from "../../engine/levels/categories/puzzle";
import type { LevelValidator } from "../../engine/levels/types";
import { formatIssues, hasErrors, validateCampaign } from "../../engine/levels/validate";
import {
  isLevelSolvable,
  levelProblems,
  marbleBlastCampaign,
  generateEndlessLevel,
  type MarbleBlastLevel,
} from "./levels";

const validator: LevelValidator<MarbleBlastLevel> = {
  validate: (level) => [...validatePuzzleLevel(level), ...levelProblems(level.data)],
  isSolvable: (level) => isLevelSolvable(level.data),
};

describe("marble-blast campaign", () => {
  it("validates 100 handcrafted levels plus a deterministic endless generator", async () => {
    const issues = await validateCampaign(marbleBlastCampaign, validator);
    expect(hasErrors(issues), formatIssues(issues)).toBe(false);
  });

  it("keeps the legacy level table order and fields", () => {
    expect(marbleBlastCampaign.levels).toHaveLength(100);
    const first = marbleBlastCampaign.levels[0];
    expect(first?.id).toBe("marble-blast-001");
    expect(first?.data.legacyId).toBe(1);
    expect(first?.data.path).toEqual([2.4, 184, 36, 1, 0.75]);
    expect(first?.data.counts).toEqual([6, 6, 6]);
    expect(first?.data.target).toBe(18);
    expect(first?.data.par).toBe(7);
    const last = marbleBlastCampaign.levels[99];
    expect(last?.id).toBe("marble-blast-100");
    expect(last?.data.counts).toEqual([12, 12, 12, 12, 12]);
    expect(last?.data.speed).toBe(26.5);
    expect(last?.data.spawnEvery).toBe(0.18);
  });

  it("generates deterministic levels past 100", () => {
    for (const index of [101, 102, 105, 150, 500]) {
      const first = marbleBlastCampaign.generate(index);
      const second = marbleBlastCampaign.generate(index);
      expect(first).toEqual(second);
      expect(first.index).toBe(index);
      expect(first.id).toBe(`marble-blast-${index}`);
      expect(first.data.endless).toBe(true);
      expect(levelProblems(first.data), first.id).toEqual([]);
      expect(isLevelSolvable(first.data), first.id).toBe(true);
    }
  });

  it("matches the legacy endless generator", () => {
    const expected: Record<
      number,
      { path: number[]; counts: number[]; target: number; par: number; speed: number; spawnEvery: number }
    > = {
      101: { path: [2.66, 186, 36, 1, 0.75], counts: [24, 6, 18, 6], target: 54, par: 17, speed: 26.6, spawnEvery: 0.178 },
      102: { path: [2.5, 184, 38, -1, 0.15], counts: [12, 30, 6, 6], target: 54, par: 17, speed: 26.7, spawnEvery: 0.176 },
      105: { path: [2.5, 186, 36, 1, 0.51], counts: [24, 12, 6, 6, 6], target: 54, par: 17, speed: 27.1, spawnEvery: 0.17 },
      150: { path: [2.5, 184, 38, -1, 0.15], counts: [36, 6, 6, 6, 6], target: 60, par: 19, speed: 30, spawnEvery: 0.15 },
      500: { path: [2.66, 184, 34, -1, 0.39], counts: [24, 6, 18, 6, 6], target: 60, par: 19, speed: 30, spawnEvery: 0.15 },
    };
    for (const [key, value] of Object.entries(expected)) {
      const level = generateEndlessLevel(Number(key));
      expect(level.path).toEqual(value.path);
      expect(level.counts).toEqual(value.counts);
      expect(level.target).toBe(value.target);
      expect(level.par).toBe(value.par);
      expect(level.speed).toBe(value.speed);
      expect(level.spawnEvery).toBe(value.spawnEvery);
    }
  });
});
