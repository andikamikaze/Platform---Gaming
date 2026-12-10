import { describe, expect, it } from "vitest";
import {
  BLACK,
  BOARD_SIZE,
  DIRECTIONS,
  WHITE,
  applyMove,
  bestMove,
  boardToRows,
  chooseAiMove,
  countDiscs,
  createStandardBoard,
  flipsFor,
  legalMoves,
  mulberry32,
  objectiveMet,
  parseBoardRows,
  playOut,
} from "./logic";

function emptyBoard() {
  const board = parseBoardRows(Array.from({ length: BOARD_SIZE }, () => "........"));
  if (!board) throw new Error("empty board failed to parse");
  return board;
}

describe("reversi rules", () => {
  it("opens with the four standard black moves", () => {
    const board = createStandardBoard();
    const moves = legalMoves(board, BLACK)
      .map((move) => `${move.row},${move.col}`)
      .sort();
    expect(moves).toEqual(["2,3", "3,2", "4,5", "5,4"]);
    expect(legalMoves(board, WHITE).map((move) => `${move.row},${move.col}`).sort()).toEqual([
      "2,4",
      "3,5",
      "4,2",
      "5,3",
    ]);
  });

  it("flips a trapped disc and updates the counts", () => {
    const board = createStandardBoard();
    const flips = flipsFor(board, 2, 3, BLACK);
    expect(flips).toEqual([{ row: 3, col: 3 }]);
    const move = { row: 2, col: 3, flips: flips ?? [] };
    const after = applyMove(board, move, BLACK);
    expect(countDiscs(after)).toEqual({ black: 4, white: 1 });
    expect(after[2]?.[3]).toBe(BLACK);
    expect(after[3]?.[3]).toBe(BLACK);
  });

  it("rejects a move that flips nothing", () => {
    expect(flipsFor(createStandardBoard(), 0, 0, BLACK)).toBeNull();
    expect(flipsFor(createStandardBoard(), 3, 3, BLACK)).toBeNull();
  });

  it("flips in all eight directions at once", () => {
    const board = emptyBoard();
    for (const [dr, dc] of DIRECTIONS) {
      const first = board[4 + dr];
      if (first) first[4 + dc] = WHITE;
      const second = board[4 + dr * 2];
      if (second) second[4 + dc * 2] = BLACK;
    }
    const flips = flipsFor(board, 4, 4, BLACK);
    expect(flips).toHaveLength(8);
    const after = applyMove(board, { row: 4, col: 4, flips: flips ?? [] }, BLACK);
    expect(countDiscs(after)).toEqual({ black: 17, white: 0 });
  });

  it("has no moves on a full board", () => {
    const board = emptyBoard();
    for (const row of board) row.fill(BLACK);
    expect(legalMoves(board, BLACK)).toEqual([]);
    expect(legalMoves(board, WHITE)).toEqual([]);
  });

  it("round-trips row strings", () => {
    const rows = ["........", "..WBBB..", "........", "...WB...", "...BW...", "........", "........", "........"];
    const board = parseBoardRows(rows);
    expect(board).not.toBeNull();
    if (board) expect(boardToRows(board)).toEqual(rows);
    expect(parseBoardRows(["........"])).toBeNull();
  });
});

describe("reversi AI and objective", () => {
  it("prefers corners over weighted inner squares", () => {
    const corner = { row: 0, col: 0, flips: [] };
    const inner = {
      row: 3,
      col: 3,
      flips: Array.from({ length: 10 }, (_, index) => ({ row: 0, col: index })),
    };
    expect(bestMove([inner, corner])).toBe(corner);
  });

  it("keeps the easy AI on legal moves", () => {
    const board = createStandardBoard();
    for (const roll of [0, 0.25, 0.5, 0.99]) {
      const move = chooseAiMove(board, BLACK, "easy", () => roll);
      expect(move).not.toBeNull();
      if (move) expect(flipsFor(board, move.row, move.col, BLACK)).not.toBeNull();
    }
    expect(chooseAiMove(board, BLACK, "greedy")).not.toBeNull();
  });

  it("generates repeatable seeded numbers", () => {
    const first = mulberry32(12345);
    const second = mulberry32(12345);
    const third = mulberry32(54321);
    const a = [first(), first(), first()];
    const b = [second(), second(), second()];
    expect(a).toEqual(b);
    expect(a).not.toEqual([third(), third(), third()]);
    for (const value of a) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("plays a standard game to a terminal position", () => {
    const result = playOut(createStandardBoard(), BLACK);
    expect(result.moves).toBeGreaterThan(0);
    expect(result.black + result.white).toBeLessThanOrEqual(BOARD_SIZE * BOARD_SIZE);
  });

  it("checks objectives like the legacy game", () => {
    expect(objectiveMet({ type: "win" }, 33, 31)).toBe(true);
    expect(objectiveMet({ type: "win" }, 32, 32)).toBe(false);
    expect(objectiveMet({ type: "win" }, 30, 34)).toBe(false);
    expect(objectiveMet({ type: "winBy", margin: 4 }, 33, 29)).toBe(true);
    expect(objectiveMet({ type: "winBy", margin: 4 }, 33, 30)).toBe(false);
    expect(objectiveMet({ type: "minDiscs", count: 40 }, 40, 24)).toBe(true);
    expect(objectiveMet({ type: "minDiscs", count: 40 }, 39, 25)).toBe(false);
    expect(objectiveMet({ type: "minDiscs", count: 40 }, 40, 25)).toBe(true);
  });
});
