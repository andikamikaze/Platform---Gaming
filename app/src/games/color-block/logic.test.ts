import { describe, expect, it } from "vitest";
import {
  BOARD_CELLS,
  EASY_POOL,
  GRID,
  ROTATIONS_BY_FAM,
  SHAPES,
  SHAPE_BY_ID,
  bestMove,
  boardIndex,
  clearLines,
  emptyBoard,
  fitsAnywhere,
  fitsAnywhereRotated,
  fitsAt,
  mulberry32,
  nextRotation,
  openingPlayable,
  randTray,
  rotationCount,
  rotationsOf,
  shapeById,
  shapeSize,
  solveLevelGoal,
} from "./logic";
import { colorBlockCampaign } from "./levels";

describe("color-block geometry", () => {
  it("normalizes rotations to the top-left corner and removes duplicates", () => {
    const rotations = rotationsOf([[0, 0], [1, 0], [2, 0]]);
    expect(rotations).toHaveLength(2);
    expect(rotations[0]).toEqual([[0, 0], [1, 0], [2, 0]]);
    expect(rotations[1]).toEqual([[0, 0], [0, 1], [0, 2]]);
    expect(rotationsOf([[0, 0]])).toHaveLength(1);
    expect(rotationsOf([[0, 0], [1, 0], [0, 1], [1, 1]])).toHaveLength(1);
  });

  it("builds a consistent shape roster", () => {
    expect(SHAPES.length).toBeGreaterThan(40);
    const fams = new Set(SHAPES.map((shape) => shape.fam));
    expect(fams.size).toBe(27);
    for (const shape of SHAPES) {
      expect(shapeById(shape.id), shape.id).toBe(shape);
      expect(shape.cells.length, shape.id).toBeGreaterThan(0);
      expect(rotationCount(shape.id), shape.id).toBe(ROTATIONS_BY_FAM.get(shape.fam)?.length);
      const { cols, rows } = shapeSize(shape.cells);
      expect(cols, shape.id).toBeLessThanOrEqual(GRID);
      expect(rows, shape.id).toBeLessThanOrEqual(GRID);
    }
  });

  it("cycles rotations forward and back", () => {
    for (const shape of SHAPES) {
      let id = shape.id;
      for (let step = 0; step < rotationCount(shape.id); step += 1) id = nextRotation(id, 1);
      expect(id, shape.id).toBe(shape.id);
      if (rotationCount(shape.id) > 1) {
        expect(nextRotation(nextRotation(shape.id, 1), -1), shape.id).toBe(shape.id);
      } else {
        expect(nextRotation(shape.id, 1), shape.id).toBe(shape.id);
      }
    }
  });
});

describe("color-block board rules", () => {
  it("checks bounds and overlaps when fitting a piece", () => {
    const board = emptyBoard();
    const line = SHAPE_BY_ID["I2-0"]?.cells ?? [];
    expect(fitsAt(board, line, 7, 0)).toBe(true);
    expect(fitsAt(board, line, 8, 0)).toBe(false);
    expect(fitsAt(board, line, -1, 0)).toBe(false);
    board[boardIndex(0, 0)] = "#fff";
    expect(fitsAt(board, line, 0, 0)).toBe(false);
    expect(fitsAt(board, line, 1, 0)).toBe(true);
  });

  it("knows whether a piece fits anywhere in any rotation", () => {
    const board = emptyBoard();
    expect(fitsAnywhere(board, SHAPE_BY_ID["dot-0"]?.cells ?? [])).toBe(true);
    expect(fitsAnywhereRotated(board, "I6-0")).toBe(true);
    const full = new Array<string | null>(BOARD_CELLS).fill("#fff");
    expect(fitsAnywhere(full, SHAPE_BY_ID["dot-0"]?.cells ?? [])).toBe(false);
    expect(fitsAnywhereRotated(full, "I2-0")).toBe(false);
  });

  it("clears one full row", () => {
    const board = emptyBoard();
    for (let x = 0; x < GRID; x += 1) board[boardIndex(x, 0)] = "#111111";
    const result = clearLines(board);
    expect(result.lines).toBe(1);
    expect(result.gained).toBe(10);
    expect(result.cleared).toHaveLength(GRID);
    expect(result.board.every((cell) => cell === null)).toBe(true);
  });

  it("clears crossing rows and columns once, with combo score", () => {
    const board = emptyBoard();
    for (let x = 0; x < GRID; x += 1) board[boardIndex(x, 0)] = "#111111";
    for (let y = 0; y < GRID; y += 1) board[boardIndex(0, y)] = "#222222";
    const result = clearLines(board);
    expect(result.lines).toBe(2);
    expect(result.gained).toBe(10 * 2 + 5 * 2 * 1);
    expect(result.cleared).toHaveLength(GRID * 2 - 1);
    expect(result.board.every((cell) => cell === null)).toBe(true);
  });

  it("leaves the board untouched when no line is full", () => {
    const board = emptyBoard();
    board[boardIndex(0, 0)] = "#111111";
    const result = clearLines(board);
    expect(result.lines).toBe(0);
    expect(result.gained).toBe(0);
    expect(result.board[boardIndex(0, 0)]).toBe("#111111");
  });
});

describe("color-block tray RNG", () => {
  it("is deterministic and seed-dependent", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    const c = mulberry32(54321);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(mulberry32(12345)()).not.toBe(c());
  });

  it("deals the same tray for the same seed", () => {
    expect(randTray(false, mulberry32(1008))).toEqual(randTray(false, mulberry32(1008)));
    expect(randTray(false, mulberry32(1008))).not.toEqual(randTray(false, mulberry32(2008)));
  });

  it("uses only small shapes in easy mode", () => {
    const easyFamilies = new Set(EASY_POOL.map((shape) => shape.fam));
    for (let seed = 1; seed <= 25; seed += 1) {
      for (const id of randTray(true, mulberry32(seed))) {
        expect(easyFamilies.has(shapeById(id)?.fam ?? ""), id).toBe(true);
      }
    }
  });
});

describe("color-block hint AI", () => {
  it("returns a legal move on an empty board", () => {
    const move = bestMove({ board: emptyBoard(), tray: ["dot-0", "I2-0", null] });
    expect(move).not.toBeNull();
    if (!move) return;
    const shape = SHAPE_BY_ID[move.shapeId];
    expect(shape).toBeDefined();
    if (shape) expect(fitsAt(emptyBoard(), shape.cells, move.x, move.y)).toBe(true);
  });

  it("prefers completing a line", () => {
    const board = emptyBoard();
    for (let x = 0; x < GRID - 1; x += 1) board[boardIndex(x, 0)] = "#111111";
    const move = bestMove({ board, tray: ["dot-0", null, null] });
    expect(move).toEqual({ slot: 0, shapeId: "dot-0", x: GRID - 1, y: 0 });
  });

  it("returns null when the tray is empty", () => {
    expect(bestMove({ board: emptyBoard(), tray: [null, null, null] })).toBeNull();
  });
});

describe("color-block reference solver", () => {
  it("wins the first campaign level deterministically", () => {
    const level = colorBlockCampaign.levels[0];
    expect(level).toBeDefined();
    if (!level) return;
    const first = solveLevelGoal(level.data);
    const second = solveLevelGoal(level.data);
    expect(first.won).toBe(true);
    expect(first).toEqual(second);
    expect(first.score).toBeGreaterThanOrEqual(level.data.targetScore);
  });

  it("reports failure for an unreachable target within the move cap", () => {
    const result = solveLevelGoal(
      { targetScore: 1_000_000, targetLines: 0, seed: 1001 },
      { maxMoves: 30 },
    );
    expect(result.won).toBe(false);
  });

  it("treats the opening tray of every static level as playable", () => {
    for (const level of colorBlockCampaign.levels) {
      expect(openingPlayable(level.data.seed), level.id).toBe(true);
    }
  });
});
