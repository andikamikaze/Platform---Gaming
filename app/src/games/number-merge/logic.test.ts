import { describe, expect, it } from "vitest";
import {
  COLS,
  ROWS,
  allFull,
  emptyBoard,
  genLevel,
  groupAt,
  hashBoard,
  maxTile,
  resolveDrop,
  solveLevel,
  spawnFrom,
  stepRng,
} from "./logic";
import { numberMergeCampaign, seedForLevel } from "./levels";

/** Builds a full 5x8 board from per-column values (row 0 = bottom). */
function boardFrom(columns: number[][]): number[][] {
  const board = emptyBoard();
  columns.forEach((column, c) => {
    column.forEach((value, r) => {
      const target = board[c];
      if (target) target[r] = value;
    });
  });
  return board;
}

describe("number-merge rules", () => {
  it("keeps the legacy 5x8 board shape", () => {
    const board = emptyBoard();
    expect(board).toHaveLength(COLS);
    for (const column of board) expect(column).toHaveLength(ROWS);
    expect(maxTile(board)).toBe(0);
  });

  it("flood-fills connected equal blocks in four directions", () => {
    const board = boardFrom([
      [2, 2],
      [4, 8],
    ]);
    expect(groupAt(board, 0, 0)).toHaveLength(2);
    expect(groupAt(board, 1, 1)).toHaveLength(1);
    expect(groupAt(board, 1, 0)).toHaveLength(1);
  });

  it("merges two equal blocks into double", () => {
    const result = resolveDrop(boardFrom([[2]]), 0, 2);
    expect(result.overflow).toBe(false);
    expect(result.gained).toBe(4);
    expect(result.chain).toBe(1);
    expect(result.merges).toEqual([{ c: 0, r: 0, v: 4, n: 2 }]);
    expect(result.board[0]?.[0]).toBe(4);
  });

  it("doubles once per connected block", () => {
    const result = resolveDrop(
      boardFrom([
        [2],
        [2],
      ]),
      0,
      2,
    );
    expect(result.gained).toBe(8);
    expect(result.board[0]?.[0]).toBe(8);
  });

  it("chains when the merged block touches a twin", () => {
    const result = resolveDrop(
      boardFrom([
        [2],
        [4],
      ]),
      0,
      2,
    );
    expect(result.chain).toBe(2);
    expect(result.gained).toBe(12);
    expect(maxTile(result.board)).toBe(8);
  });

  it("overflows a full column and detects a full tower", () => {
    const full = boardFrom([new Array<number>(ROWS).fill(2)]);
    expect(resolveDrop(full, 0, 2).overflow).toBe(true);

    const tower = emptyBoard();
    for (let c = 0; c < COLS; c += 1) {
      for (let r = 0; r < ROWS; r += 1) {
        const column = tower[c];
        if (column) column[r] = 2;
      }
    }
    expect(allFull(tower)).toBe(true);
  });

  it("keeps the legacy spawn table and rng", () => {
    expect(spawnFrom(0)).toBe(2);
    expect(spawnFrom(0.6)).toBe(4);
    expect(spawnFrom(0.9)).toBe(8);
    expect(spawnFrom(0.99)).toBe(16);
    expect(stepRng(123)).toEqual(stepRng(123));
    expect(stepRng(123).s).not.toBe(stepRng(124).s);
  });

  it("hashes boards consistently", () => {
    const board = boardFrom([[2, 4]]);
    expect(hashBoard(board)).toBe(hashBoard(boardFrom([[2, 4]])));
    expect(hashBoard(board)).not.toBe(hashBoard(boardFrom([[4, 2]])));
  });

  it("generates deterministic, solvable endless levels", () => {
    const seed = seedForLevel(101);
    expect(genLevel(seed, 101)).toEqual(genLevel(seed, 101));
    const campaign = numberMergeCampaign;
    expect(solveLevel(campaign.generate(101).data)).toBe(true);
    expect(solveLevel(campaign.generate(250).data)).toBe(true);
  });

  it("solves every handcrafted campaign level", () => {
    for (const level of numberMergeCampaign.levels) {
      expect(solveLevel(level.data), level.id).toBe(true);
    }
  }, 30_000);
});
