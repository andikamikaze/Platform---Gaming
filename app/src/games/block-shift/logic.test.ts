import { describe, expect, it } from "vitest";
import {
  COLS,
  GOAL,
  ROWS,
  anchors,
  canStep,
  cloneBoard,
  endlessSpec,
  generatePuzzle,
  isWin,
  makePiece,
  moveKey,
  replaySolution,
  solveBoard,
  stateKey,
} from "./logic";

const pieces = [makePiece("R"), makePiece("V1"), makePiece("S1")];

describe("block shift rules", () => {
  it("uses a 4x5 tray", () => {
    expect(ROWS * COLS).toBe(20);
    expect(GOAL).toEqual({ r: 3, c: 1 });
  });

  it("only slides pieces through empty cells", () => {
    const board = { R: { r: 0, c: 0 }, V1: { r: 0, c: 2 }, S1: { r: 4, c: 3 } };
    expect(canStep(board, pieces, "R", 0, 1)).toBe(false);
    expect(canStep(board, pieces, "R", 1, 0)).toBe(true);
    expect(canStep(board, pieces, "R", -1, 0)).toBe(false);
    expect(canStep(board, pieces, "S1", 0, 1)).toBe(false);
  });

  it("lists every straight-line anchor for a piece", () => {
    const board = { R: { r: 2, c: 1 }, V1: { r: 0, c: 0 }, S1: { r: 0, c: 3 } };
    const spots = anchors(board, pieces, "R");
    expect(spots.some((spot) => spot.r === 0 && spot.c === 1 && spot.dr === -1)).toBe(true);
    expect(spots.some((spot) => spot.r === 3 && spot.c === 1 && spot.dr === 1)).toBe(true);
    expect(spots.every((spot) => spot.r >= 0 && spot.r < ROWS && spot.c >= 0 && spot.c < COLS)).toBe(true);
  });

  it("detects wins in both modes", () => {
    expect(isWin({ R: { ...GOAL } }, "classic")).toBe(true);
    expect(isWin({ R: { r: 2, c: 1 } }, "classic")).toBe(false);
    expect(isWin({ O1: { r: 4, c: 1 }, O2: { r: 3, c: 1 } }, "pro")).toBe(true);
    expect(isWin({ O1: { r: 3, c: 1 }, O2: { r: 3, c: 0 } }, "pro")).toBe(false);
  });

  it("builds stable canonical keys", () => {
    const board = { R: { r: 0, c: 0 }, S1: { r: 4, c: 3 } };
    const key = stateKey(board, pieces);
    expect(key).toHaveLength(20);
    expect(key.charAt(0)).toBe("R");
    expect(key.charAt(1)).toBe("-");
    expect(key).toBe(stateKey(cloneBoard(board), pieces));
    const next = moveKey(key, 0, "R", 1, 0);
    expect(next).not.toBeNull();
    expect(next?.charAt(4)).toBe("R");
  });

  it("solves a one-move board with BFS", () => {
    const start = { R: { r: 2, c: 1 } };
    const solution = solveBoard(start, [makePiece("R")], "classic");
    expect(solution).toHaveLength(1);
    const end = solution ? replaySolution(start, [makePiece("R")], solution) : null;
    expect(end && isWin(end, "classic")).toBe(true);
  });
});

describe("block shift generator", () => {
  it("is deterministic and its solution reaches the exit", () => {
    const first = generatePuzzle("classic", 0, 3);
    const second = generatePuzzle("classic", 0, 3);
    expect(second.start).toEqual(first.start);
    expect(second.pieces.map((piece) => piece.id)).toEqual(first.pieces.map((piece) => piece.id));
    expect(second.solution).toEqual(first.solution);
    expect(second.par).toBe(first.par);
    const end = replaySolution(first.start, first.pieces, first.solution);
    expect(end && isWin(end, "classic")).toBe(true);
    expect(first.par).toBe(first.solution.length);
  }, 60_000);

  it("builds a solvable Pro puzzle", () => {
    const puzzle = generatePuzzle("pro", 2, 5);
    expect(puzzle.pieces.some((piece) => piece.id === "O1")).toBe(true);
    expect(puzzle.pieces.some((piece) => piece.id === "O2")).toBe(true);
    const end = replaySolution(puzzle.start, puzzle.pieces, puzzle.solution);
    expect(end && isWin(end, "pro")).toBe(true);
  }, 60_000);

  it("maps endless levels exactly like the legacy game", () => {
    expect(endlessSpec(101)).toEqual({ mode: "classic", tier: 0, idx: 24 });
    expect(endlessSpec(102)).toEqual({ mode: "pro", tier: 0, idx: 41 });
    expect(endlessSpec(103)).toEqual({ mode: "classic", tier: 0, idx: 58 });
    expect(endlessSpec(104)).toEqual({ mode: "pro", tier: 0, idx: 1 });
    expect(endlessSpec(109)).toEqual({ mode: "classic", tier: 1, idx: 20 });
    expect(endlessSpec(110)).toEqual({ mode: "pro", tier: 1, idx: 29 });
    expect(endlessSpec(101)).toEqual(endlessSpec(101));
  });
});
