import { describe, expect, it } from "vitest";
import {
  MAX_HEIGHT,
  answer,
  countSolutions,
  generateEndlessLevel,
  hasHidden,
  isValidLevel,
  levelProblems,
  makeRng,
  rotateHeights,
  rotated,
  total,
} from "./logic";
import { countTheCubeCampaign } from "./levels";

describe("count-the-cube rules", () => {
  it("keeps the legacy LCG deterministic", () => {
    const first = makeRng(123);
    const second = makeRng(123);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("rotates the view four times back to the start", () => {
    const heights = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(rotated(heights, 3, 4)).toEqual(heights);
    expect(rotateHeights(heights, 3)).not.toEqual(heights);
    for (let turn = 0; turn < 4; turn += 1) {
      expect(total(rotated(heights, 3, turn))).toBe(total(heights));
    }
  });

  it("detects occluded columns", () => {
    expect(hasHidden([1, 0, 0, 2, 0, 0, 0, 0, 0], 3)).toBe(true);
    expect(hasHidden([1, 0, 0, 0, 0, 0, 0, 0, 0], 3)).toBe(false);
  });

  it("counts every cube as the sum of the columns", () => {
    const level = countTheCubeCampaign.levels[0]?.data;
    expect(level).toBeDefined();
    if (!level) return;
    expect(answer(level)).toBe(8);
    expect(answer(level)).toBe(total(level.heights));
    expect(countSolutions(level)).toBe(1);
  });

  it("has one solution in every static level", () => {
    for (const level of countTheCubeCampaign.levels) {
      expect(isValidLevel(level.data), level.id).toBe(true);
      expect(countSolutions(level.data), level.id).toBe(1);
    }
  });

  it("generates valid, deterministic endless stacks from 101", () => {
    for (let index = 101; index <= 160; index += 1) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first).toEqual(second);
      expect(isValidLevel(first), `level ${index}`).toBe(true);
      expect(first.n).toBe(5);
      expect(first.heights).toHaveLength(25);
      expect(first.heights.every((value) => value >= 0 && value <= MAX_HEIGHT)).toBe(true);
    }
  });

  it("rejects broken level data", () => {
    const level = countTheCubeCampaign.levels[0]?.data;
    expect(level).toBeDefined();
    if (!level) return;
    expect(levelProblems({ ...level, n: 2 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...level, heights: [] }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...level, heights: level.heights.map(() => 0) }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...level, hint: "" }).length).toBeGreaterThan(0);
    expect(isValidLevel({ ...level, heights: [...level.heights, 1] })).toBe(false);
    expect(isValidLevel({ ...level, heights: [...level.heights.slice(0, -1), -1] })).toBe(false);
  });
});
