import { describe, expect, it } from "vitest";
import {
  EAST,
  NORTH,
  SOUTH,
  WEST,
  type PipeBoard,
  botPick,
  canOrient,
  createSeededRandom,
  flowCells,
  hasSolution,
  isSolutionReachable,
  isSolved,
  makeLevel,
  rotate,
} from "./logic";

function corridor(middleMask: number): PipeBoard {
  const grid = [
    [EAST, middleMask, WEST, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
  ];
  return {
    grid,
    sol: grid.map((row) => row.slice()),
    src: [0, 0],
    dst: [0, 2],
    srcSide: "L",
    dstSide: "R",
  };
}

describe("pipe-connect rules", () => {
  it("rotates arm masks clockwise", () => {
    expect(rotate(NORTH, 1)).toBe(EAST);
    expect(rotate(EAST, 1)).toBe(SOUTH);
    expect(rotate(SOUTH, 1)).toBe(WEST);
    expect(rotate(WEST, 1)).toBe(NORTH);
    expect(rotate(NORTH | SOUTH, 2)).toBe(NORTH | SOUTH);
    expect(canOrient(NORTH | SOUTH, EAST | WEST)).toBe(true);
    expect(canOrient(NORTH | EAST, NORTH | SOUTH)).toBe(false);
  });

  it("flows water from START through matching arms", () => {
    const solvedBoard = corridor(EAST | WEST);
    expect(flowCells(solvedBoard).has(0 * 6 + 2)).toBe(true);
    expect(isSolved(solvedBoard)).toBe(true);

    const broken = corridor(NORTH | SOUTH);
    expect(flowCells(broken).has(2)).toBe(false);
    expect(isSolved(broken)).toBe(false);
  });

  it("solves by rotating the broken pipe, and rejects a walled-off board", () => {
    expect(hasSolution(corridor(NORTH | SOUTH))).toBe(true);
    const walled = corridor(-1);
    expect(hasSolution(walled)).toBe(false);
  });

  it("generates deterministic boards whose stored solution connects", () => {
    const first = makeLevel(createSeededRandom(1234));
    const second = makeLevel(createSeededRandom(1234));
    expect(first).toEqual(second);
    expect(isSolutionReachable(first)).toBe(true);
    expect(hasSolution(first)).toBe(true);
  });

  it("picks a movable non-endpoint pipe for the bot", () => {
    const level = makeLevel(createSeededRandom(99));
    const move = botPick(level, createSeededRandom(7));
    expect(move).not.toBeNull();
    if (!move) return;
    expect(level.grid[move.r]?.[move.c] ?? 0).toBeGreaterThan(0);
    const isEnd =
      (move.r === level.src[0] && move.c === level.src[1]) ||
      (move.r === level.dst[0] && move.c === level.dst[1]);
    expect(isEnd).toBe(false);
  });
});
