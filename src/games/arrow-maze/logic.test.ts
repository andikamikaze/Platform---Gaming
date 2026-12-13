import { describe, expect, it } from "vitest";
import {
  type ArrowSpec,
  type Board,
  bestArrow,
  createBoard,
  createSeededRandom,
  dirBetween,
  fireAt,
  isRemovable,
  laneClear,
  pointAt,
  railCumulative,
  railSlice,
  removableIds,
  solveBoard,
} from "./logic";

function board(w: number, h: number, arrows: ArrowSpec[]): Board {
  return createBoard({ w, h, arrows });
}

describe("arrow-maze rules", () => {
  it("lets an arrow leave only when its exit lane is clear", () => {
    const single = board(5, 5, [{ cells: [10], dir: 0, palette: 0 }]);
    expect(isRemovable(single, 1)).toBe(true);

    const blocked = board(5, 5, [
      { cells: [10], dir: 0, palette: 0 },
      { cells: [5], dir: 1, palette: 1 },
    ]);
    expect(isRemovable(blocked, 1)).toBe(false);
    expect(isRemovable(blocked, 2)).toBe(true);
  });

  it("never lets an arrow exit through its own body", () => {
    const selfBlocked = board(5, 5, [{ cells: [5, 6], dir: 3, palette: 0 }]);
    expect(isRemovable(selfBlocked, 1)).toBe(false);

    const clear = board(5, 5, [{ cells: [5, 6], dir: 1, palette: 0 }]);
    expect(isRemovable(clear, 1)).toBe(true);
  });

  it("ignores the checked arrow's own grid entries", () => {
    const grid = new Array<number>(25).fill(0);
    grid[11] = 7;
    expect(laneClear(grid, 5, 5, [5, 6], 2, 7)).toBe(true);
    expect(laneClear(grid, 5, 5, [5, 6], 2, 0)).toBe(false);
  });

  it("removes free arrows and leaves blocked ones in place", () => {
    const state = board(5, 5, [
      { cells: [0, 1], dir: 1, palette: 0 },
      { cells: [2], dir: 1, palette: 1 },
    ]);
    expect(fireAt(state, 0)).toMatchObject({ kind: "blocked", id: 1 });
    expect(state.arrows.size).toBe(2);
    expect(state.grid[2]).toBe(2);

    expect(fireAt(state, 2)).toMatchObject({ kind: "removed", id: 2, cleared: false });
    expect(state.grid[2]).toBe(0);
    expect(fireAt(state, 0)).toMatchObject({ kind: "removed", id: 1, cleared: true });
    expect(state.arrows.size).toBe(0);
  });

  it("solves chains and rejects deadlocked cycles", () => {
    const chain = board(3, 3, [
      { cells: [0], dir: 1, palette: 0 },
      { cells: [1], dir: 1, palette: 1 },
    ]);
    expect(removableIds(chain)).toEqual([2]);
    expect(solveBoard(chain)).toEqual([2, 1]);

    const cycle = board(3, 3, [
      { cells: [0], dir: 1, palette: 0 },
      { cells: [1], dir: 3, palette: 1 },
    ]);
    expect(removableIds(cycle)).toEqual([]);
    expect(solveBoard(cycle)).toBeNull();
  });

  it("hints the longest removable arrow", () => {
    const state = board(5, 5, [
      { cells: [20], dir: 2, palette: 0 },
      { cells: [21, 22, 17], dir: 1, palette: 1 },
    ]);
    expect(bestArrow(state)).toBe(2);
  });

  it("maps adjacent cells to directions", () => {
    expect(dirBetween(0, 1, 5)).toBe(1);
    expect(dirBetween(1, 0, 5)).toBe(3);
    expect(dirBetween(0, 5, 5)).toBe(2);
    expect(dirBetween(5, 0, 5)).toBe(0);
  });
});

describe("rail math", () => {
  const rail = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];
  const cumulative = railCumulative(rail);

  it("accumulates arc length", () => {
    expect(cumulative).toEqual([0, 10, 20]);
  });

  it("finds points along the rail", () => {
    expect(pointAt(rail, cumulative, 0)).toEqual({ x: 0, y: 0 });
    expect(pointAt(rail, cumulative, 15)).toEqual({ x: 10, y: 5 });
    expect(pointAt(rail, cumulative, 99)).toEqual({ x: 10, y: 10 });
  });

  it("slices the visible snake between two distances", () => {
    expect(railSlice(rail, cumulative, 5, 15)).toEqual([
      { x: 5, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
    ]);
    expect(railSlice(rail, cumulative, 8, 8)).toHaveLength(1);
  });
});

describe("seeded random", () => {
  it("is deterministic per seed and different across seeds", () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    const other = createSeededRandom(43);
    const a = [first(), first(), first()];
    expect([second(), second(), second()]).toEqual(a);
    expect(other()).not.toBe(a[0]);
    for (const value of a) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
