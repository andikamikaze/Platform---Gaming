import { describe, expect, it } from "vitest";
import {
  BOARD_SIZE,
  CENTER,
  LETTER_VALUES,
  adjustScores,
  buildBag,
  emptyBoard,
  generateMoves,
  mulberry32,
  premiumAt,
  rackValue,
  validatePlacement,
  type Placement,
  type Tile,
} from "./logic";

function tile(letter: string | null, id: number): Tile {
  return { id, letter, value: letter === null ? 0 : (LETTER_VALUES[letter] ?? 0) };
}

describe("scrabble board and bag", () => {
  it("places the standard premium counts", () => {
    const counts = { TW: 0, DW: 0, TL: 0, DL: 0 };
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      for (let c = 0; c < BOARD_SIZE; c += 1) {
        const premium = premiumAt(r, c);
        if (premium) counts[premium] += 1;
      }
    }
    expect(counts).toEqual({ TW: 8, DW: 17, TL: 12, DL: 24 });
    expect(premiumAt(CENTER, CENTER)).toBe("DW");
  });

  it("builds the 100-tile bag with the official distribution", () => {
    const bag = buildBag(mulberry32(4));
    expect(bag).toHaveLength(100);
    expect(bag.filter((t) => t.letter === "e")).toHaveLength(12);
    expect(bag.filter((t) => t.letter === null)).toHaveLength(2);
    expect(bag.filter((t) => t.letter === "q")).toHaveLength(1);
    expect(rackValue([tile("q", 1), tile(null, 2)])).toBe(10);
  });
});

describe("scrabble validation and scoring", () => {
  it("requires the first word to cover the centre star", () => {
    const board = emptyBoard();
    const offCenter: Placement[] = [
      { row: 7, col: 3, letter: "c", blank: false },
      { row: 7, col: 4, letter: "a", blank: false },
      { row: 7, col: 5, letter: "t", blank: false },
    ];
    expect(validatePlacement(board, offCenter, true)).toEqual({
      ok: false,
      reason: "The first word must cover the centre star.",
    });
  });

  it("scores CAT through the centre double word", () => {
    const board = emptyBoard();
    const placements: Placement[] = [
      { row: 7, col: 6, letter: "c", blank: false },
      { row: 7, col: 7, letter: "a", blank: false },
      { row: 7, col: 8, letter: "t", blank: false },
    ];
    const result = validatePlacement(board, placements, true);
    expect(result.ok).toBe(true);
    if (result.ok) {
      // (3 + 1 + 1) letter points, centre DW doubles the word.
      expect(result.score).toBe(10);
      expect(result.words[0]?.word).toBe("cat");
    }
  });

  it("rejects disconnected and non-dictionary plays", () => {
    const board = emptyBoard();
    const c: Placement = { row: 7, col: 6, letter: "c", blank: false };
    const a: Placement = { row: 7, col: 7, letter: "a", blank: false };
    const t: Placement = { row: 7, col: 8, letter: "t", blank: false };
    // Seed the board with CAT.
    const seed = validatePlacement(board, [c, a, t], true);
    expect(seed.ok).toBe(true);
    if (seed.ok) {
      for (const p of [c, a, t]) {
        const row = board[p.row] as (typeof board)[number];
        (row as { letter: string; value: number; blank: boolean }[])[p.col] = {
          letter: p.letter,
          value: LETTER_VALUES[p.letter] ?? 0,
          blank: false,
        };
      }
    }
    const far: Placement[] = [{ row: 0, col: 0, letter: "a", blank: false }];
    expect(validatePlacement(board, far, false).ok).toBe(false);
    const nonsense: Placement[] = [
      { row: 8, col: 6, letter: "z", blank: false },
      { row: 8, col: 7, letter: "z", blank: false },
      { row: 8, col: 8, letter: "z", blank: false },
    ];
    const bad = validatePlacement(board, nonsense, false);
    expect(bad.ok).toBe(false);
  });

  it("adds the 50-point bingo bonus for using all 7 rack tiles", () => {
    const board = emptyBoard();
    const word = "creates";
    const placements: Placement[] = word.split("").map((letter, i) => ({
      row: 7,
      col: 4 + i,
      letter,
      blank: false,
    }));
    const result = validatePlacement(board, placements, true);
    expect(result.ok).toBe(true);
    if (result.ok) {
      // Letters 3+1+1+1+1+1+1 = 9, centre DW -> 18, + 50 bingo.
      expect(result.score).toBe(68);
    }
  });

  it("adjusts end-game scores for leftover tiles", () => {
    const adjusted = adjustScores(
      [100, 80],
      [[tile("q", 1)], [tile("a", 2), tile("b", 3)]],
      0,
    );
    // Seat 0 went out: 100 - 10 + (10 + 4) leftover pool = 104... pool minus
    // own leftover (10 + 4 - 10 = 4) => 100 - 10 + 4 = 94? Standard rule:
    // went-out player gains the total of opponents' leftover tiles.
    expect(adjusted[0]?.total).toBe(100 - 10 + 4);
    expect(adjusted[1]?.total).toBe(80 - 4);
  });
});

describe("scrabble move generation", () => {
  it("finds a legal opening move through the centre", () => {
    const board = emptyBoard();
    const rack = ["c", "a", "t", "q", "z", "x", "j"].map((letter, i) => tile(letter, i + 1));
    const moves = generateMoves(board, rack, true, 5);
    expect(moves.length).toBeGreaterThan(0);
    const top = moves[0] as (typeof moves)[number];
    expect(top.score).toBeGreaterThan(0);
    expect(validatePlacement(board, top.placements, true).ok).toBe(true);
  });
});
