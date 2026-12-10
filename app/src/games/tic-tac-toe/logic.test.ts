import { describe, expect, it } from "vitest";
import {
  type Board,
  bestMoveFor,
  countMarks,
  createSeededRandom,
  emptyBoard,
  forcedWinFor,
  generatePuzzleFromRng,
  isLegalPosition,
  otherPlayer,
  winnerOf,
} from "./logic";

function boardOf(cells: number[]): Board {
  return cells.map((cell) => (cell === 1 || cell === 2 ? cell : 0));
}

describe("tic tac toe rules", () => {
  it("detects row, column and diagonal wins", () => {
    const row = winnerOf(boardOf([1, 1, 1, 2, 2, 0, 0, 0, 0]));
    expect(row?.player).toBe(1);
    expect(row?.line).toEqual([0, 1, 2]);

    const column = winnerOf(boardOf([2, 1, 0, 2, 1, 0, 2, 0, 0]));
    expect(column?.player).toBe(2);
    expect(column?.line).toEqual([0, 3, 6]);

    const diagonal = winnerOf(boardOf([1, 2, 0, 0, 1, 2, 0, 0, 1]));
    expect(diagonal?.player).toBe(1);
    expect(diagonal?.line).toEqual([0, 4, 8]);

    const antiDiagonal = winnerOf(boardOf([0, 0, 2, 0, 2, 0, 2, 1, 1]));
    expect(antiDiagonal?.player).toBe(2);
    expect(antiDiagonal?.line).toEqual([2, 4, 6]);
  });

  it("reports an open board as unfinished and a full board as a draw", () => {
    expect(winnerOf(emptyBoard())).toBeNull();
    const draw = winnerOf(boardOf([1, 2, 1, 1, 2, 2, 2, 1, 1]));
    expect(draw).toEqual({ player: 0, line: null });
  });

  it("counts marks and alternates players", () => {
    expect(countMarks(boardOf([1, 0, 2, 1, 0, 0, 2, 1, 0]))).toEqual({ x: 3, o: 2 });
    expect(otherPlayer(1)).toBe(2);
    expect(otherPlayer(2)).toBe(1);
  });

  it("accepts only positions whose counts fit the mover", () => {
    expect(isLegalPosition(boardOf([1, 2, 0, 0, 0, 0, 0, 0, 0]), 1)).toBe(true);
    expect(isLegalPosition(boardOf([1, 2, 0, 0, 0, 0, 0, 0, 0]), 2)).toBe(false);
    expect(isLegalPosition(boardOf([1, 2, 1, 0, 0, 0, 0, 0, 0]), 2)).toBe(true);
    expect(isLegalPosition(boardOf([1, 1, 1, 2, 2, 0, 0, 0, 0]), 2)).toBe(false);
    expect(isLegalPosition([1, 2] as Board, 1)).toBe(false);
  });
});

describe("tic tac toe AI", () => {
  it("takes an immediate win", () => {
    expect(bestMoveFor(boardOf([1, 1, 0, 2, 2, 0, 0, 0, 0]), 1, () => 0)).toBe(2);
    expect(bestMoveFor(boardOf([2, 0, 2, 1, 0, 1, 0, 0, 0]), 2, () => 0)).toBe(1);
  });

  it("blocks the opponent's immediate win", () => {
    expect(bestMoveFor(boardOf([2, 2, 0, 0, 0, 0, 0, 0, 0]), 1, () => 0)).toBe(2);
  });

  it("finds a winning fork and never loses as X from the classic corner fork", () => {
    const fork = boardOf([1, 0, 0, 0, 2, 0, 0, 0, 1]);
    expect(forcedWinFor(fork, 1)).toBe(true);
    const move = bestMoveFor(fork, 1, () => 0);
    expect([2, 6]).toContain(move);
  });

  it("knows the empty board is a draw with perfect play", () => {
    expect(forcedWinFor(emptyBoard(), 1)).toBe(false);
    expect(forcedWinFor(emptyBoard(), 2)).toBe(false);
  });
});

describe("tic tac toe generator", () => {
  it("seeds the legacy LCG deterministically", () => {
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

  it("deals deterministic, legal, forced-win puzzles", () => {
    for (const seed of [1, 7, 42, 101, 500]) {
      const first = generatePuzzleFromRng(createSeededRandom(seed), 3);
      const second = generatePuzzleFromRng(createSeededRandom(seed), 3);
      expect(first).toEqual(second);
      expect(isLegalPosition(first.board, first.mover)).toBe(true);
      expect(forcedWinFor(first.board, first.mover)).toBe(true);
    }
  });

  it("keeps the verified fallback fork winnable", () => {
    expect(forcedWinFor(boardOf([1, 0, 0, 0, 2, 0, 0, 0, 1]), 1)).toBe(true);
  });
});
