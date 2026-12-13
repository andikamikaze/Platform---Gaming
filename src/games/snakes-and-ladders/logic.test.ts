import { describe, expect, it } from "vitest";
import {
  BOARD_STYLE_KEYS,
  CLASSIC_BOARD,
  LAST_SQUARE,
  type Board,
  boardCell,
  canReachFinish,
  cellSquare,
  createSeededRandom,
  generateBoard,
  hintRoll,
  isSolvable,
  jumpAt,
  pathFor,
  resolveRoll,
} from "./logic";

const EMPTY_BOARD: Board = { ladders: [], snakes: [] };

describe("snakes and ladders rules", () => {
  it("maps squares onto a boustrophedon 10x10 board", () => {
    expect(boardCell(1)).toEqual({ row: 0, col: 0 });
    expect(boardCell(10)).toEqual({ row: 0, col: 9 });
    expect(boardCell(11)).toEqual({ row: 1, col: 9 });
    expect(boardCell(20)).toEqual({ row: 1, col: 0 });
    expect(boardCell(100)).toEqual({ row: 9, col: 0 });
    for (let square = 1; square <= LAST_SQUARE; square += 1) {
      const { row, col } = boardCell(square);
      expect(cellSquare(row, col)).toBe(square);
    }
  });

  it("climbs a ladder and slides down a snake", () => {
    const ladder = resolveRoll(CLASSIC_BOARD, 3, 1);
    expect(ladder.landing).toBe(4);
    expect(ladder.jump).toEqual({ kind: "ladder", from: 4, to: 25 });
    expect(ladder.final).toBe(25);

    const snake = resolveRoll(CLASSIC_BOARD, 26, 1);
    expect(snake.landing).toBe(27);
    expect(snake.jump).toEqual({ kind: "snake", from: 27, to: 5 });
    expect(snake.final).toBe(5);

    expect(jumpAt(CLASSIC_BOARD, 50)).toEqual({ kind: "ladder", to: 69 });
    expect(jumpAt(CLASSIC_BOARD, 99)).toEqual({ kind: "snake", to: 41 });
    expect(jumpAt(CLASSIC_BOARD, 7)).toBeNull();
  });

  it("lets the snake shield block a bite", () => {
    const shielded = resolveRoll(CLASSIC_BOARD, 26, 1, { shield: true });
    expect(shielded.jump).toBeNull();
    expect(shielded.shielded).toBe(true);
    expect(shielded.final).toBe(27);
  });

  it("wins only by landing exactly on 100", () => {
    const exact = resolveRoll(CLASSIC_BOARD, 97, 3);
    expect(exact.landing).toBe(100);
    expect(exact.won).toBe(true);
    expect(exact.final).toBe(100);
  });

  it("bounces back when the roll overshoots the finish", () => {
    expect(pathFor(98, 5)).toEqual([99, 100, 99, 98, 97]);
    const overshoot = resolveRoll(EMPTY_BOARD, 98, 5);
    expect(overshoot.bounced).toBe(true);
    expect(overshoot.landing).toBe(97);
    expect(overshoot.final).toBe(97);
    expect(overshoot.won).toBe(false);
    expect(pathFor(1, 4)).toEqual([2, 3, 4, 5]);
  });

  it("proves the classic board is solvable from every square", () => {
    expect(isSolvable(CLASSIC_BOARD)).toBe(true);
    expect(isSolvable(EMPTY_BOARD)).toBe(true);
    expect(canReachFinish(CLASSIC_BOARD)).toBe(true);
  });

  it("detects a board that can trap a token", () => {
    const trapped: Board = {
      ladders: [],
      snakes: [94, 95, 96, 97, 98, 99].map((from) => ({ from, to: 1 })),
    };
    expect(isSolvable(trapped)).toBe(false);
    expect(canReachFinish(trapped)).toBe(false);
    expect(isSolvable({ ladders: CLASSIC_BOARD.ladders, snakes: CLASSIC_BOARD.snakes })).toBe(true);
  });

  it("hints the face that reaches the highest square", () => {
    const hint = hintRoll(CLASSIC_BOARD, 1);
    expect(hint.die).toBe(3);
    expect(hint.outcome.final).toBe(25);
  });

  it("seeds its RNG deterministically", () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    const other = createSeededRandom(43);
    const sequence = [first(), first(), first()];
    expect(sequence).toEqual([second(), second(), second()]);
    expect(sequence).not.toEqual([other(), other(), other()]);
  });
});

describe("board generator", () => {
  it("matches the legacy generator for known seeds", () => {
    expect(generateBoard(12345, "classic")).toEqual({
      ladders: [
        { from: 28, to: 63 },
        { from: 73, to: 95 },
        { from: 32, to: 55 },
        { from: 68, to: 79 },
        { from: 23, to: 49 },
        { from: 58, to: 88 },
      ],
      snakes: [
        { from: 29, to: 8 },
        { from: 37, to: 19 },
        { from: 39, to: 10 },
        { from: 24, to: 7 },
        { from: 71, to: 61 },
        { from: 16, to: 3 },
        { from: 81, to: 67 },
      ],
    });
    expect(generateBoard(42, "chaos").ladders[0]).toEqual({ from: 41, to: 77 });
  });

  it("is deterministic and always solvable with unique endpoints", () => {
    for (const style of BOARD_STYLE_KEYS) {
      for (const seed of [0, 1, 42, 777, 0xdeadbeef]) {
        const first = generateBoard(seed, style);
        const second = generateBoard(seed, style);
        expect(first).toEqual(second);
        expect(isSolvable(first), `${style}/${seed}`).toBe(true);
        const starts = new Set<number>();
        const ends = new Set<number>();
        for (const pair of [...first.ladders, ...first.snakes]) {
          expect(pair.from).toBeGreaterThanOrEqual(2);
          expect(pair.from).toBeLessThanOrEqual(99);
          expect(pair.to).toBeGreaterThanOrEqual(2);
          expect(pair.to).toBeLessThanOrEqual(99);
          expect(starts.has(pair.from)).toBe(false);
          expect(ends.has(pair.to)).toBe(false);
          starts.add(pair.from);
          ends.add(pair.to);
        }
        for (const start of starts) expect(ends.has(start)).toBe(false);
      }
    }
  });
});
