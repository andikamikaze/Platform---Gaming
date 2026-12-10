import { describe, expect, it } from "vitest";
import { applyMove, isSolvable, isSolved, moveInDirection, shuffleBoard, solvedTiles } from "./logic";

describe("sliding puzzle rules", () => {
  it("moves only tiles adjacent to the gap", () => {
    const tiles = [1, 2, 3, 4, 0, 5, 6, 7, 8];
    expect(applyMove(tiles, 1, 3)).toEqual([1, 0, 3, 4, 2, 5, 6, 7, 8]);
    expect(applyMove(tiles, 0, 3)).toBeNull(); // diagonal
    expect(applyMove(tiles, 4, 3)).toBeNull(); // the gap itself
  });

  it("detects solved boards", () => {
    expect(isSolved(solvedTiles(3))).toBe(true);
    expect(isSolved([1, 2, 3, 4, 0, 5, 6, 7, 8])).toBe(false);
  });

  it("rejects impossible parity", () => {
    expect(isSolvable(solvedTiles(3), 3)).toBe(true);
    expect(isSolvable([2, 1, 0, 3, 4, 5, 6, 7, 8], 3)).toBe(false);
  });

  it("shuffles deterministically and always solvable", () => {
    const first = shuffleBoard(4, 42, 120);
    const second = shuffleBoard(4, 42, 120);
    expect(first).toEqual(second);
    expect(isSolvable(first, 4)).toBe(true);
    expect(isSolved(first)).toBe(false);
  });

  it("maps pad directions to the tile around the gap", () => {
    const tiles = [1, 2, 3, 4, 0, 5, 6, 7, 8];
    expect(moveInDirection(tiles, "left", 3)).toBe(5);
    expect(moveInDirection(tiles, "down", 3)).toBe(2);
    expect(moveInDirection(tiles, "right", 3)).toBe(4);
    expect(moveInDirection(tiles, "up", 3)).toBe(7);
  });
});
