import { describe, expect, it } from "vitest";
import {
  type Cell,
  type NumberLinkLevel,
  type NumberLinkPair,
  type Paths,
  beginPath,
  generateEndlessLevel,
  mulberry32,
  sameCell,
  solvePuzzle,
  stepToward,
  tryStep,
  validateSolution,
} from "./logic";

const cell = (r: number, c: number): Cell => [r, c];

const pair = (number: number, a: Cell, b: Cell): NumberLinkPair => ({ number, a, b });

const level = (overrides: Partial<NumberLinkLevel> = {}): NumberLinkLevel => ({
  size: 3,
  tier: "easy",
  blocked: [],
  pairs: [],
  solution: {},
  targetTimeSec: 30,
  objective: { type: "solve" },
  ...overrides,
});

describe("number-link rules", () => {
  const pairs = [pair(1, cell(0, 0), cell(2, 0)), pair(2, cell(0, 2), cell(2, 2))];

  it("starts a path at an endpoint and walks toward the pointer", () => {
    const begun = beginPath({}, pairs, cell(0, 0));
    expect(begun).not.toBeNull();
    if (!begun) return;
    expect(begun.active).toBe(1);
    expect(begun.paths[1]).toEqual([cell(0, 0)]);

    const walk = stepToward(begun.paths, pairs, begun.active, cell(1, 0), 3, []);
    expect(walk.invalidAt).toBeNull();
    expect(walk.connected).toBe(false);
    expect(walk.paths[1]).toEqual([cell(0, 0), cell(1, 0)]);
  });

  it("connects the pair when the matching endpoint is reached", () => {
    const begun = beginPath({}, pairs, cell(0, 0));
    expect(begun).not.toBeNull();
    if (!begun) return;
    const walk = stepToward(begun.paths, pairs, begun.active, cell(2, 0), 3, []);
    expect(walk.connected).toBe(true);
    expect(walk.paths[1]).toEqual([cell(0, 0), cell(1, 0), cell(2, 0)]);
  });

  it("backtracks when the path turns onto itself", () => {
    const begun = beginPath({}, pairs, cell(0, 0));
    expect(begun).not.toBeNull();
    if (!begun) return;
    const forward = stepToward(begun.paths, pairs, begun.active, cell(1, 0), 3, []);
    const back = stepToward(forward.paths, pairs, begun.active, cell(0, 0), 3, []);
    expect(back.paths[1]).toEqual([cell(0, 0)]);
  });

  it("resumes from the middle of an existing path", () => {
    const paths: Paths = { 1: [cell(0, 0), cell(0, 1), cell(0, 2)] };
    const begun = beginPath(paths, pairs, cell(0, 1));
    expect(begun?.active).toBe(1);
    expect(begun?.paths[1]).toEqual([cell(0, 0), cell(0, 1)]);
  });

  it("cuts another path when drawn over it", () => {
    const paths: Paths = { 2: [cell(0, 2), cell(1, 2), cell(2, 2)] };
    const begun = beginPath(paths, pairs, cell(0, 0));
    expect(begun).not.toBeNull();
    if (!begun) return;
    const walk = stepToward(begun.paths, pairs, begun.active, cell(1, 2), 3, []);
    expect(walk.invalidAt).toBeNull();
    expect(walk.paths[2]).toBeUndefined();
    expect(walk.paths[1]?.some((entry) => sameCell(entry, cell(1, 2)))).toBe(true);
  });

  it("rejects blocked cells, foreign endpoints and out-of-bounds steps", () => {
    const paths: Paths = { 1: [cell(1, 0)] };
    expect(tryStep(paths, pairs, 1, cell(1, 1), 3, [cell(1, 1)]).kind).toBe("invalid");
    expect(tryStep(paths, pairs, 1, cell(0, 2), 3, []).kind).toBe("invalid");
    expect(tryStep(paths, pairs, 1, cell(-1, 0), 3, []).kind).toBe("invalid");
  });
});

describe("number-link witness validation", () => {
  const pairs = [pair(1, cell(0, 0), cell(0, 2)), pair(2, cell(1, 0), cell(1, 2))];

  it("accepts a legal set of paths", () => {
    const puzzle = level({
      pairs,
      solution: { "1": [cell(0, 0), cell(0, 1), cell(0, 2)], "2": [cell(1, 0), cell(1, 1), cell(1, 2)] },
    });
    expect(validateSolution(puzzle).ok).toBe(true);
  });

  it("rejects overlaps, blocked cells, bad steps and wrong endpoints", () => {
    const overlap = level({
      pairs,
      solution: { "1": [cell(0, 0), cell(0, 1), cell(0, 2)], "2": [cell(1, 0), cell(0, 1), cell(1, 2)] },
    });
    expect(validateSolution(overlap).ok).toBe(false);

    const blocked = level({
      pairs,
      blocked: [cell(0, 1)],
      solution: { "1": [cell(0, 0), cell(0, 1), cell(0, 2)], "2": [cell(1, 0), cell(1, 1), cell(1, 2)] },
    });
    expect(validateSolution(blocked).ok).toBe(false);

    const diagonal = level({
      pairs,
      solution: { "1": [cell(0, 0), cell(1, 1), cell(0, 2)], "2": [cell(1, 0), cell(1, 2)] },
    });
    expect(validateSolution(diagonal).ok).toBe(false);

    const wrongEnds = level({
      pairs,
      solution: { "1": [cell(0, 0), cell(0, 1)], "2": [cell(1, 0), cell(1, 2)] },
    });
    expect(validateSolution(wrongEnds).ok).toBe(false);
  });
});

describe("number-link solver", () => {
  it("returns the stored witness when it is valid", () => {
    const puzzle = level({
      pairs: [pair(1, cell(0, 0), cell(0, 1))],
      solution: { "1": [cell(0, 0), cell(0, 1)] },
    });
    expect(solvePuzzle(puzzle)).toEqual({ 1: [cell(0, 0), cell(0, 1)] });
  });

  it("searches when the stored witness is broken", () => {
    const puzzle = level({
      size: 2,
      pairs: [pair(1, cell(0, 0), cell(0, 1)), pair(2, cell(1, 0), cell(1, 1))],
      solution: { "1": [cell(0, 0), cell(1, 0), cell(1, 1)] },
    });
    const solved = solvePuzzle(puzzle);
    expect(solved).not.toBeNull();
    expect(solved?.[1]).toBeDefined();
    expect(solved?.[2]).toBeDefined();
  });

  it("returns null for impossible boards", () => {
    const puzzle = level({
      size: 2,
      pairs: [pair(1, cell(0, 0), cell(0, 1))],
      blocked: [cell(0, 1)],
      solution: {},
    });
    expect(solvePuzzle(puzzle)).toBeNull();
  });
});

describe("number-link generator", () => {
  it("is deterministic per level index", () => {
    expect(generateEndlessLevel(101)).toEqual(generateEndlessLevel(101));
    expect(generateEndlessLevel(101)).not.toEqual(generateEndlessLevel(102));
  });

  it("builds a valid witness for every sampled endless level", () => {
    for (const index of [101, 102, 110, 150, 300, 500, 1000]) {
      const puzzle = generateEndlessLevel(index);
      expect(puzzle.objective.type).toBe("solve");
      expect(puzzle.pairs.length, String(index)).toBeGreaterThanOrEqual(2);
      expect(validateSolution(puzzle).errors, String(index)).toEqual([]);
    }
  });

  it("uses a seeded RNG instead of Math.random", () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    const values = Array.from({ length: 5 }, () => first());
    expect(values).toEqual(Array.from({ length: 5 }, () => second()));
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});
