import { describe, expect, it } from "vitest";
import {
  adjacent,
  canExtend,
  completion,
  createSeededRandom,
  isComplete,
  isValidSolution,
  neighboursOf,
} from "./logic";

/*
 * 3x3 ring around a wall in the middle. The ring graph has exactly one
 * one-stroke fill from the top-left corner to the cell below it.
 */
const ring = {
  width: 3,
  height: 3,
  walls: [4],
  start: 0,
  end: 3,
  free: 8,
  solution: [0, 1, 2, 5, 8, 7, 6, 3],
};

/* Fully open 3x3 board with several possible one-stroke fills. */
const open = {
  width: 3,
  height: 3,
  walls: [],
  start: 0,
  end: 2,
  free: 9,
  solution: [0, 1, 4, 3, 6, 7, 8, 5, 2],
};

describe("block-fill rules", () => {
  it("only starts on START and never revisits or crosses walls", () => {
    expect(canExtend([], 0, ring)).toBe(true);
    expect(canExtend([], 1, ring)).toBe(false);
    expect(canExtend([0], 1, ring)).toBe(true);
    expect(canExtend([0], 3, ring)).toBe(false); // 3 is END: closed until the last cell
    expect(canExtend([0], 2, ring)).toBe(false); // not adjacent
    expect(canExtend([0, 1], 0, ring)).toBe(false); // revisit
    expect(canExtend([1], 4, ring)).toBe(false); // wall
  });

  it("keeps END closed until the final cell", () => {
    expect(canExtend([0], 3, ring)).toBe(false);
    expect(canExtend(ring.solution.slice(0, -1), 3, ring)).toBe(true);
    const short = { ...ring, end: 1 };
    expect(canExtend([0], 1, short)).toBe(false);
  });

  it("detects a complete one-stroke fill", () => {
    expect(isComplete(ring.solution, ring)).toBe(true);
    expect(isComplete(ring.solution.slice(0, -1), ring)).toBe(false);
    expect(isComplete([0, 1, 2, 5, 8, 7, 6], ring)).toBe(false);
  });

  it("validates solution structure", () => {
    expect(isValidSolution(ring.solution, ring)).toBe(true);
    expect(isValidSolution([...ring.solution].reverse(), ring)).toBe(false); // wrong start/end
    expect(isValidSolution(ring.solution.slice(0, -1), ring)).toBe(false); // short
    expect(isValidSolution([0, 1, 2, 5, 8, 7, 3, 6], ring)).toBe(false); // 7 -> 3 not adjacent
    expect(isValidSolution([0, 1, 2, 5, 8, 7, 6, 6], ring)).toBe(false); // duplicate
  });

  it("completes an alternative prefix with the DFS solver", () => {
    const full = completion([0, 3], open);
    expect(full).not.toBeNull();
    expect(full?.slice(0, 2)).toEqual([0, 3]);
    expect(isComplete(full ?? [], open)).toBe(true);
  });

  it("returns null for an impossible prefix", () => {
    expect(completion([0, 1, 5], ring)).toBeNull(); // 1 -> 5 is diagonal
    expect(completion([0, 4], ring)).toBeNull(); // wall
  });

  it("shares the legacy seeded RNG", () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(createSeededRandom(42)()).toBe(createSeededRandom(42)());
  });

  it("computes orthogonal neighbours", () => {
    expect(neighboursOf(0, 3, 3)).toEqual([1, 3]);
    expect([...neighboursOf(4, 3, 3)].sort((a, b) => a - b)).toEqual([1, 3, 5, 7]);
    expect(adjacent(0, 1, 3)).toBe(true);
    expect(adjacent(0, 3, 3)).toBe(true);
    expect(adjacent(0, 2, 3)).toBe(false);
  });
});
