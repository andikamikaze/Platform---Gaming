import { describe, expect, it } from "vitest";
import {
  applyBite,
  biteSize,
  createSeededRandom,
  isLegalMove,
  isPoisonOnly,
  isWinningPosition,
  listLegalMoves,
  normalizeWidths,
  pickAiMove,
  remainingCount,
  stateKey,
  winningMove,
} from "./logic";

describe("chomp rules", () => {
  it("removes the bitten cell and everything above and to the right", () => {
    expect(applyBite([5, 5, 5], 1, 3)).toEqual([5, 3, 3]);
    expect(applyBite([5, 5, 5], 0, 2)).toEqual([2, 2, 2]);
    expect(applyBite([5, 5, 5], 2, 1)).toEqual([5, 5, 1]);
    expect(applyBite([4, 3, 2, 1], 1, 2)).toEqual([4, 2, 2, 1]);
  });

  it("counts the cells a bite would remove", () => {
    expect(biteSize([5, 5, 5], 1, 3)).toBe(4);
    expect(biteSize([5, 5, 5], 0, 2)).toBe(9);
    expect(biteSize([5, 5, 5], 2, 4)).toBe(1);
  });

  it("rejects moves outside the remaining chocolate", () => {
    const widths = [4, 2, 1];
    expect(isLegalMove(widths, 0, 0)).toBe(true); // poison is a legal (losing) bite
    expect(isLegalMove(widths, 0, 3)).toBe(true);
    expect(isLegalMove(widths, 0, 4)).toBe(false);
    expect(isLegalMove(widths, 1, 2)).toBe(false);
    expect(isLegalMove(widths, 3, 0)).toBe(false);
    expect(isLegalMove(widths, -1, 0)).toBe(false);
  });

  it("recognises the poison-only terminal position", () => {
    expect(isPoisonOnly([1, 0, 0])).toBe(true);
    expect(isPoisonOnly([1])).toBe(true);
    expect(isPoisonOnly([1, 1, 0])).toBe(false);
    expect(isPoisonOnly([2, 0, 0])).toBe(false);
    expect(remainingCount([4, 2, 1])).toBe(7);
  });

  it("lists moves and can exclude the poison", () => {
    expect(listLegalMoves([2, 1])).toHaveLength(3);
    const safe = listLegalMoves([2, 1], true);
    expect(safe).toHaveLength(2);
    expect(safe.some((move) => move.r === 0 && move.c === 0)).toBe(false);
  });

  it("keeps a canonical state key without trailing empty rows", () => {
    expect(stateKey([3, 0, 0])).toBe("3");
    expect(stateKey([3, 2])).toBe("3,2");
    expect(stateKey([3, 2, 0])).toBe("3,2");
  });

  it("normalises widths into a legal non-increasing shape", () => {
    expect(normalizeWidths([4, 3, 1], 3, 4)).toEqual([4, 3, 1]);
    expect(normalizeWidths([2, 9, 9], 3, 5)).toEqual([2, 2, 2]);
    expect(normalizeWidths([0], 1, 4)).toEqual([1]);
    expect(normalizeWidths(undefined, 2, 6)).toEqual([6, 6]);
  });
});

describe("chomp solver and AI", () => {
  it("solves the classic small positions", () => {
    // The L-shape [2, 1] is the smallest losing tray for the player to move.
    expect(isWinningPosition([2, 1])).toBe(false);
    expect(winningMove([2, 1])).toBeNull();
    // A full 2x2 tray is won by biting the top-right corner down to that L.
    expect(isWinningPosition([2, 2])).toBe(true);
    expect(winningMove([2, 2])).toEqual({ r: 1, c: 1 });
    // A single chocolate beside poison is an immediate win.
    expect(isWinningPosition([1, 1])).toBe(true);
    expect(winningMove([1, 1])).toEqual({ r: 1, c: 0 });
    // Biting the whole second row leaves the poison to the opponent.
    expect(isWinningPosition([1, 2])).toBe(true);
  });

  it("treats poison-only as lost for the player to move", () => {
    expect(isWinningPosition([1, 0])).toBe(false);
    expect(winningMove([1, 0])).toBeNull();
  });

  it("has the hard AI take an immediate win", () => {
    expect(pickAiMove([1, 1], "hard")).toEqual({ r: 1, c: 0 });
  });

  it("has the hard AI stay on the board when the position is lost", () => {
    const move = pickAiMove([2, 1], "hard", new Map(), () => 0);
    expect(listLegalMoves([2, 1], true)).toContainEqual(move);
    expect(move).not.toEqual({ r: 0, c: 0 });
  });

  it("never lets the easy AI eat poison while safe moves exist", () => {
    for (let seed = 1; seed <= 25; seed += 1) {
      const move = pickAiMove([5, 5, 5], "easy", new Map(), createSeededRandom(seed));
      expect(isLegalMove([5, 5, 5], move.r, move.c)).toBe(true);
      expect(move).not.toEqual({ r: 0, c: 0 });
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
