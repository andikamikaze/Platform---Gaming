import { describe, expect, it } from "vitest";
import {
  BOARD_CELLS,
  PIECES,
  canPlace,
  cellsFor,
  countBoardSolutions,
  emptyBoard,
  formSignature,
  isWin,
  normalizeCells,
  pieceSize,
  placeOnBoard,
  removeFromBoard,
  shuffleWith,
  starsFor,
  transformCells,
  xorshift32,
} from "./logic";
import { blockPuzzleCampaign } from "./levels";

describe("block-puzzle geometry", () => {
  it("normalizes cells to the top-left corner and sorts them", () => {
    expect(normalizeCells([[2, 3], [0, 1], [2, 2]])).toEqual([[0, 0], [2, 1], [2, 2]]);
    expect(normalizeCells([])).toEqual([]);
  });

  it("keeps rotations periodic and every piece a tetromino", () => {
    for (const piece of PIECES) {
      expect(cellsFor(piece.id, 0, 0), piece.id).toHaveLength(4);
      expect(cellsFor(piece.id, 4, 0), piece.id).toEqual(cellsFor(piece.id, 0, 0));
      expect(transformCells(piece.base, 2, 1), piece.id).toEqual(cellsFor(piece.id, 2, 1));
    }
    expect(cellsFor("GL", 0, 0)).toEqual([[0, 0], [1, 0], [2, 0], [2, 1]]);
    expect(pieceSize(cellsFor("GI", 0, 0))).toEqual({ rows: 4, cols: 1 });
  });

  it("knows which pieces are interchangeable", () => {
    expect(formSignature("GI")).toBe(formSignature("RI"));
    expect(formSignature("GL")).toBe(formSignature("RL"));
    expect(formSignature("GL")).not.toBe(formSignature("GT"));
  });
});

describe("block-puzzle board rules", () => {
  it("checks bounds and overlaps when placing", () => {
    const board = emptyBoard();
    expect(canPlace(board, cellsFor("GL", 0, 0), 0, 0)).toBe(true);
    expect(canPlace(board, cellsFor("GL", 0, 0), 6, 7)).toBe(false);
    placeOnBoard(board, "GL", cellsFor("GL", 0, 0), 0, 0);
    expect(canPlace(board, cellsFor("GT", 0, 0), 0, 0)).toBe(false);
    expect(canPlace(board, cellsFor("GT", 0, 0), 0, 0, "GL")).toBe(true);
  });

  it("places and removes a piece without leaking cells", () => {
    const board = emptyBoard();
    const cells = cellsFor("YS", 1, 1);
    placeOnBoard(board, "YS", cells, 2, 3);
    expect(board.filter((cell) => cell === "YS")).toHaveLength(4);
    removeFromBoard(board, "YS", cells, 2, 3);
    expect(board.every((cell) => cell === null)).toBe(true);
  });

  it("wins only when the board is full and the tray is empty", () => {
    const board = new Array<string | null>(BOARD_CELLS).fill("X");
    expect(isWin(board, 0)).toBe(true);
    expect(isWin(board, 1)).toBe(false);
    expect(isWin(emptyBoard(), 0)).toBe(false);
  });

  it("awards stars with the legacy rule", () => {
    expect(starsFor(0, 10, 60)).toBe(3);
    expect(starsFor(1, 10, 60)).toBe(2);
    expect(starsFor(0, 90, 60)).toBe(2);
    expect(starsFor(2, 90, 60)).toBe(2);
    expect(starsFor(2, 10, 60)).toBe(1);
  });
});

describe("block-puzzle solver", () => {
  it("finds the known solution of a handcrafted level", () => {
    const level = blockPuzzleCampaign.levels[0]?.data;
    expect(level).toBeDefined();
    if (!level) return;
    expect(countBoardSolutions(level.lockedPieces, level.trayPieces, 1)).toBeGreaterThan(0);
  });

  it("rejects boards that cannot be covered", () => {
    const level = blockPuzzleCampaign.levels[0]?.data;
    if (!level) return;
    const impossible = [...level.trayPieces, "GL"];
    expect(countBoardSolutions(level.lockedPieces, impossible, 1)).toBe(0);
  });

  it("counts several complete tilings of the empty board", () => {
    const ids = PIECES.map((piece) => piece.id);
    expect(countBoardSolutions([], ids, 2, false)).toBe(2);
  }, 20_000);
});

describe("block-puzzle endless RNG", () => {
  it("is deterministic and seed-dependent", () => {
    const a = xorshift32(12345);
    const b = xorshift32(12345);
    const c = xorshift32(54321);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(xorshift32(12345)()).not.toBe(c());
  });

  it("shuffles deterministically without losing items", () => {
    const source = ["a", "b", "c", "d", "e"];
    const first = shuffleWith(source, xorshift32(7));
    const second = shuffleWith(source, xorshift32(7));
    expect(first).toEqual(second);
    expect([...first].sort()).toEqual([...source].sort());
  });
});
