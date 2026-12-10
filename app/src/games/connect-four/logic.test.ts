import { describe, expect, it } from "vitest";
import {
  analyzeThreats,
  bestColumn,
  canForceWin,
  createSeededRandom,
  dropDisc,
  emptyGrid,
  legalColumns,
  lowRow,
  winnerOf,
} from "./logic";
import type { Grid, Player } from "./logic";

function play(grid: Grid, col: number, player: Player, times = 1): Grid {
  let current = grid;
  for (let index = 0; index < times; index += 1) {
    const outcome = dropDisc(current, col, player);
    if (!outcome) break;
    current = outcome.grid;
  }
  return current;
}

describe("connect four rules", () => {
  it("drops discs to the lowest free row", () => {
    const first = dropDisc(emptyGrid(), 3, 1);
    expect(first).not.toBeNull();
    if (!first) return;
    expect(first.row).toBe(5);
    expect(first.winCells).toBeNull();
    expect(lowRow(first.grid, 3)).toBe(4);

    const second = dropDisc(first.grid, 3, 2);
    expect(second?.row).toBe(4);
    expect(second?.player).toBe(2);
  });

  it("rejects full columns and out-of-range columns", () => {
    let grid = emptyGrid();
    for (let index = 0; index < 6; index += 1) {
      grid = play(grid, 0, index % 2 === 0 ? 1 : 2);
    }
    expect(lowRow(grid, 0)).toBe(-1);
    expect(dropDisc(grid, 0, 1)).toBeNull();
    expect(dropDisc(emptyGrid(), -1, 1)).toBeNull();
    expect(dropDisc(emptyGrid(), 7, 1)).toBeNull();
  });

  it("detects horizontal, vertical and diagonal wins", () => {
    let grid = emptyGrid();
    for (const col of [0, 1, 2]) grid = play(grid, col, 1);
    const horizontal = dropDisc(grid, 3, 1);
    expect(horizontal?.winCells).toHaveLength(4);
    if (horizontal) expect(winnerOf(horizontal.grid)).toBe(1);

    grid = play(emptyGrid(), 0, 2, 3);
    const vertical = dropDisc(grid, 0, 2);
    expect(vertical?.winCells).toHaveLength(4);
    if (vertical) expect(winnerOf(vertical.grid)).toBe(2);

    grid = emptyGrid();
    grid = play(grid, 0, 1);
    grid = play(grid, 1, 1, 2);
    grid = play(grid, 2, 1, 3);
    grid = play(grid, 3, 2, 3);
    const diagonal = dropDisc(grid, 3, 1);
    expect(diagonal?.winCells).toHaveLength(4);
    if (diagonal) expect(winnerOf(diagonal.grid)).toBe(1);
  });

  it("reports no winner on an empty board", () => {
    expect(winnerOf(emptyGrid())).toBe(0);
  });

  it("takes an immediate win before anything else", () => {
    let grid = emptyGrid();
    grid = play(grid, 0, 2);
    grid = play(grid, 1, 2);
    grid = play(grid, 2, 2);
    grid = play(grid, 6, 1);
    expect(bestColumn(grid, 2, 4, true, () => 0)).toBe(3);
  });

  it("blocks the rival's immediate win when it has no faster threat", () => {
    let grid = emptyGrid();
    grid = play(grid, 0, 1);
    grid = play(grid, 1, 1);
    grid = play(grid, 2, 1);
    grid = play(grid, 6, 2);
    const threats = analyzeThreats(grid, 3);
    expect(threats[1].get(3)).toBe(1);
    const blue = threats[2];
    const pick = bestColumn(grid, 2, 4, true, () => 0);
    if (blue.size === 0) expect(pick).toBe(3);
    else expect([...blue.keys()]).toContain(pick);
  });

  it("scans forced wins for both seats", () => {
    let grid = emptyGrid();
    grid = play(grid, 0, 1);
    grid = play(grid, 1, 1);
    grid = play(grid, 2, 1);
    const threats = analyzeThreats(grid, 3);
    expect(threats[1].get(3)).toBe(1);
    expect(threats[2].has(3)).toBe(false);
    expect(canForceWin(grid, 1, 1)).toBe(true);
    expect(canForceWin(emptyGrid(), 2, 1)).toBe(false);
  });

  it("always answers easy AI with a legal column", () => {
    for (const seed of [1, 7, 42]) {
      const pick = bestColumn(emptyGrid(), 2, 1, false, createSeededRandom(seed));
      expect(legalColumns(emptyGrid())).toContain(pick);
    }
  });

  it("seeds its RNG deterministically", () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    const other = createSeededRandom(43);
    const sequence = [first(), first(), first()];
    expect(sequence).toEqual([second(), second(), second()]);
    expect(sequence).not.toEqual([other(), other(), other()]);
    for (const value of sequence) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
