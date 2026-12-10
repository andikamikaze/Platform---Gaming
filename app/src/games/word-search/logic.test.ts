import { describe, expect, it } from "vitest";
import {
  SIZE,
  WORD_COUNT,
  findWord,
  genPuzzle,
  genSolvable,
  isWordInGrid,
  lineCells,
  matchLine,
  rng,
  shuffle,
  validateWordSearchPuzzle,
  verifyPuzzle,
} from "./logic";

const GRID = ["CATXXXXXXX", "XXXXXXXXXX", "XXXXXXXDOG", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX"];

describe("word-search rules", () => {
  it("builds straight lines only", () => {
    expect(lineCells(0, 0, 0, 2)).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
    ]);
    expect(lineCells(2, 2, 0, 0)).toEqual([
      [2, 2],
      [1, 1],
      [0, 0],
    ]);
    expect(lineCells(0, 2, 2, 0)).toHaveLength(3);
    expect(lineCells(3, 3, 3, 3)).toBeNull();
    expect(lineCells(0, 0, 1, 3)).toBeNull();
  });

  it("matches a selected line forwards or backwards and skips found words", () => {
    expect(matchLine(GRID, 0, 0, 0, 2, [{ word: "CAT" }])?.word).toBe("CAT");
    expect(matchLine(GRID, 0, 2, 0, 0, [{ word: "CAT" }])?.word).toBe("CAT");
    expect(matchLine(GRID, 0, 2, 0, 0, [{ word: "CAT", found: true }])).toBeNull();
    expect(matchLine(GRID, 0, 0, 0, 2, [{ word: "DOG" }])).toBeNull();
  });

  it("finds every straight occurrence of a word", () => {
    expect(findWord(GRID, "CAT")).toHaveLength(1);
    expect(findWord(GRID, "DOG")).toHaveLength(1);
    expect(findWord(GRID, "XYZ")).toHaveLength(0);
    expect(isWordInGrid(GRID, "CAT")).toBe(true);
    expect(isWordInGrid(GRID, "COW")).toBe(false);
  });

  it("keeps the seeded RNG and shuffle deterministic", () => {
    const first = rng(42);
    const second = rng(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(rng(7)()).not.toBe(rng(8)());

    const words = ["ONE", "TWO", "THREE", "FOUR", "FIVE"];
    expect(shuffle(words, rng(5))).toEqual(shuffle(words, rng(5)));
    expect(shuffle(words, rng(5))).not.toEqual(shuffle(words, rng(6)));
    expect(words).toEqual(["ONE", "TWO", "THREE", "FOUR", "FIVE"]);
  });

  it("generates 10x10 puzzles that verify", () => {
    const puzzle = genPuzzle(1234, 90, ["MONKEY", "PENCIL", "SAILOR", "WIZARD", "TREASURE", "VOLCANO"], WORD_COUNT);
    expect(puzzle.grid).toHaveLength(SIZE);
    for (const row of puzzle.grid) expect(row).toHaveLength(SIZE);
    expect(verifyPuzzle(puzzle, WORD_COUNT)).toBe(true);
    expect(JSON.stringify(genPuzzle(1234, 90, ["MONKEY", "PENCIL", "SAILOR", "WIZARD", "TREASURE", "VOLCANO"], WORD_COUNT))).toBe(
      JSON.stringify(puzzle),
    );
  });

  it("generates solvable endless puzzles deterministically", () => {
    const first = genSolvable(99);
    const second = genSolvable(99);
    expect(first).toEqual(second);
    expect(first.placed).toHaveLength(WORD_COUNT);
    expect(verifyPuzzle(first, WORD_COUNT)).toBe(true);
    for (const placement of first.placed) {
      expect(isWordInGrid(first.grid.map((row) => row.join("")), placement.word)).toBe(true);
    }
  });

  it("accepts a valid level and rejects broken data", () => {
    const valid = {
      grid: GRID,
      words: [{ word: "CAT" }, { word: "DOG" }],
      placements: [
        { word: "CAT", cells: [[0, 0] as const, [0, 1] as const, [0, 2] as const] },
        { word: "DOG", cells: [[2, 7] as const, [2, 8] as const, [2, 9] as const] },
      ],
    };
    expect(validateWordSearchPuzzle(valid)).toEqual([]);

    const wrongLetter = {
      ...valid,
      placements: [{ word: "CAT", cells: [[0, 0] as const, [0, 1] as const, [0, 3] as const] }],
    };
    expect(validateWordSearchPuzzle(wrongLetter).length).toBeGreaterThan(0);

    const missingWord = { ...valid, words: [{ word: "CAT" }, { word: "COW" }] };
    expect(validateWordSearchPuzzle(missingWord).map((problem) => problem.code)).toContain(
      "word-search/missing-in-grid",
    );

    const shortRow = { ...valid, grid: ["CAT", ...GRID.slice(1)] };
    expect(validateWordSearchPuzzle(shortRow).map((problem) => problem.code)).toContain("word-search/row-width");
  });
});
