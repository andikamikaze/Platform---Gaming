import { describe, expect, it } from "vitest";
import {
  type MineGrid,
  buildBoard,
  countCells,
  deduce,
  firstClickSeed,
  floodReveal,
  hintCell,
  isCleared,
  makeState,
  mulberry32,
  neighborCount,
  placeMines,
  solveBoard,
} from "./logic";

function total(grid: MineGrid): number {
  return grid.reduce((sum, row) => sum + row.reduce((rowSum, value) => rowSum + value, 0), 0);
}

describe("minesweeper rules", () => {
  it("counts mines in the 8 neighbours only", () => {
    const grid = [
      [1, 0, 0],
      [0, 0, 0],
      [0, 0, 1],
    ];
    expect(neighborCount(grid, 1, 1)).toBe(2);
    expect(neighborCount(grid, 0, 0)).toBe(0);
    expect(neighborCount(grid, 2, 2)).toBe(0);
    expect(neighborCount(grid, 1, 0)).toBe(1);
  });

  it("places the legacy mine count with a safe 3x3 zone, deterministically", () => {
    const first = placeMines(9, 9, 10, 4, 4, mulberry32(42));
    const second = placeMines(9, 9, 10, 4, 4, mulberry32(42));
    expect(first).toEqual(second);
    expect(total(first)).toBe(10);
    for (let y = 3; y <= 5; y += 1) {
      for (let x = 3; x <= 5; x += 1) expect(first[y]?.[x]).toBe(0);
    }
  });

  it("falls back to protecting only the clicked cell on tiny boards", () => {
    const grid = placeMines(3, 3, 8, 1, 1, mulberry32(7));
    expect(grid[1]?.[1]).toBe(0);
    expect(total(grid)).toBe(8);
  });

  it("floods zero regions without mutating the input state", () => {
    const mines: MineGrid = [
      [1, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    const state = makeState(3, 3, mines);
    const next = floodReveal(state, 2, 2);
    expect(next).not.toBe(state);
    expect(state.revealed[2]?.[2]).toBe(0);
    // (2,2) is far from the only mine, so the whole safe area opens.
    expect(countCells(next.revealed)).toBe(8);
    expect(next.mines).toBe(mines);
  });

  it("ignores reveals on mines, flags and open cells", () => {
    const mines: MineGrid = [
      [1, 0],
      [0, 0],
    ];
    const state = makeState(2, 2, mines);
    expect(floodReveal(state, 0, 0)).toBe(state);
    const flagged = makeState(2, 2, mines);
    flagged.flags[1]![1] = 1;
    expect(floodReveal(flagged, 1, 1)).toBe(flagged);
  });

  it("matches the legacy first-click seed formula", () => {
    const seed = 2654435761;
    for (const [x, y] of [
      [0, 0],
      [4, 4],
      [15, 13],
    ] as const) {
      const expected = ((seed >>> 0) ^ (((y * 131 + x) * 0x9e3779b1) >>> 0)) >>> 0;
      expect(firstClickSeed(seed, x, y)).toBe(expected);
    }
  });

  it("builds the same board for the same level and first click, and a different one elsewhere", () => {
    const level = { cols: 9, rows: 9, mines: 10, seed: 2654435761 };
    const a = buildBoard(level, 4, 4);
    const b = buildBoard(level, 4, 4);
    const c = buildBoard(level, 0, 0);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(countCells(a)).toBe(10);
    expect(a[4]?.[4]).toBe(0);
  });

  it("detects a cleared board", () => {
    const mines: MineGrid = [
      [1, 0],
      [0, 0],
    ];
    const state = makeState(2, 2, mines);
    expect(isCleared(state)).toBe(false);
    state.revealed[0]![1] = 1;
    state.revealed[1]![0] = 1;
    state.revealed[1]![1] = 1;
    expect(isCleared(state)).toBe(true);
  });
});

describe("minesweeper solver", () => {
  it("deduces and clears a mine wall without guessing", () => {
    const mines: MineGrid = Array.from({ length: 6 }, () =>
      Array.from({ length: 6 }, (_, x) => (x === 3 ? 1 : 0)),
    );
    const result = solveBoard(mines, 0, 0);
    expect(result.solved).toBe(true);
    expect(result.revealedSafe).toBe(result.totalSafe);
  });

  it("reports a stuck position instead of claiming a win", () => {
    const mines: MineGrid = [
      [1, 0],
      [0, 0],
    ];
    const result = solveBoard(mines, 1, 1);
    expect(result.solved).toBe(false);
    expect(result.revealedSafe).toBeLessThan(result.totalSafe);
  });

  it("deduces mines and safe cells from revealed numbers", () => {
    const mines: MineGrid = [
      [1, 1, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    let state = makeState(3, 3, mines);
    state = floodReveal(state, 2, 2);
    const deduction = deduce(state, 2);
    expect(deduction.mines.length + deduction.safe.length).toBeGreaterThan(0);
    for (const cell of deduction.safe) expect(mines[cell.y]?.[cell.x]).toBe(0);
    for (const cell of deduction.mines) expect(mines[cell.y]?.[cell.x]).toBe(1);
  });

  it("hints a proven-safe cell, or nothing when a guess is required", () => {
    const guessy: MineGrid = [
      [1, 0],
      [0, 0],
    ];
    const state = makeState(2, 2, guessy);
    state.revealed[1]![1] = 1;
    expect(hintCell(state, 1)).toBeNull();

    const wall: MineGrid = Array.from({ length: 6 }, () =>
      Array.from({ length: 6 }, (_, x) => (x === 3 ? 1 : 0)),
    );
    let open = makeState(6, 6, wall);
    open = floodReveal(open, 0, 0);
    const hint = hintCell(open, 6);
    expect(hint).not.toBeNull();
    if (hint) expect(wall[hint.y]?.[hint.x]).toBe(0);
  });
});
