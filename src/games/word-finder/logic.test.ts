import { describe, expect, it } from "vitest";
import {
  canBuildWord,
  createSeededRandom,
  generateLevel,
  gridRuns,
  levelShape,
  shuffleWheelOrder,
  solveGrid,
  validateWordFinderLevel,
  wordCells,
  type WordFinderLevelData,
} from "./logic";
import { LEVELS } from "./levels";
import { isDictionaryWord, wordsFromLetters } from "./words";

const SAMPLE: WordFinderLevelData = {
  letters: "stone",
  grid: ["STONE", "##N##", "##E##"],
  words: ["STONE", "ONE"],
};

describe("word finder rules", () => {
  it("builds words from the wheel without reusing letters", () => {
    expect(canBuildWord("stone", "stone")).toBe(true);
    expect(canBuildWord("nest", "stone")).toBe(true);
    expect(canBuildWord("tones", "stone")).toBe(true);
    expect(canBuildWord("tense", "stone")).toBe(false); // needs two e's
    expect(canBuildWord("stool", "stone")).toBe(false); // needs two o's
  });

  it("finds every dictionary word the wheel can spell", () => {
    const words = wordsFromLetters("stone");
    expect(words).toContain("stone");
    expect(words).toContain("one");
    expect(words).toContain("note");
    expect(words.every((word) => canBuildWord(word, "stone"))).toBe(true);
    expect(isDictionaryWord("STONE")).toBe(true);
    expect(isDictionaryWord("zzzz")).toBe(false);
  });

  it("reads the crossword runs and the cells each target fills", () => {
    const runs = gridRuns(SAMPLE.grid);
    expect(runs.map((run) => run.text).sort()).toEqual(["ONE", "STONE"]);
    const cells = wordCells(SAMPLE);
    expect(cells.get("STONE")).toEqual([0, 1, 2, 3, 4]);
    expect(cells.get("ONE")).toEqual([2, 7, 12]);
  });

  it("accepts a consistent level and rejects broken ones", () => {
    expect(validateWordFinderLevel(SAMPLE)).toEqual([]);
    const shortWheel = validateWordFinderLevel({ ...SAMPLE, letters: "ston" });
    expect(shortWheel.some((problem) => problem.code === "word-finder/word-wheel")).toBe(true);
    const fakeWord = validateWordFinderLevel({ ...SAMPLE, words: ["STONE", "ZZZ"] });
    expect(fakeWord.some((problem) => problem.code === "word-finder/word-dictionary")).toBe(true);
    const missingTarget = validateWordFinderLevel({ ...SAMPLE, words: ["STONE"] });
    expect(missingTarget.some((problem) => problem.code === "word-finder/run")).toBe(true);
    const brokenRow = validateWordFinderLevel({ ...SAMPLE, grid: ["STONE", "##N##", "###E"] });
    expect(brokenRow.some((problem) => problem.code === "word-finder/row-width")).toBe(true);
  });

  it("solves the grid with the intended words and counts alternatives", () => {
    const solutions = solveGrid(SAMPLE, 3);
    expect(solutions.length).toBeGreaterThanOrEqual(1);
    expect(solutions.some((solution) => solution.includes("stone") && solution.includes("one"))).toBe(true);
    expect(solutions.every((solution) => new Set(solution).size === solution.length)).toBe(true);
  });

  it("generates deterministic, valid endless levels", () => {
    for (const index of [101, 137, 250]) {
      const first = generateLevel(index);
      const second = generateLevel(index);
      expect(first).toEqual(second);
      expect(first.letters.length).toBeGreaterThanOrEqual(3);
      expect(first.letters.length).toBeLessThanOrEqual(7);
      expect(validateWordFinderLevel(first)).toEqual([]);
      expect(first.words.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("shuffles the wheel without losing letters", () => {
    const random = createSeededRandom(7);
    const shuffled = shuffleWheelOrder("stone", random);
    expect([...shuffled].sort()).toEqual([...("stone")].sort());
  });

  it("ramps static levels and varies endless ones", () => {
    expect(levelShape(1)).toEqual({ wheelSize: 3, targetCount: 2 });
    expect(levelShape(100)).toEqual({ wheelSize: 7, targetCount: 6 });
    expect(levelShape(101).wheelSize).toBeGreaterThanOrEqual(5);
    expect(levelShape(102).wheelSize).toBeLessThanOrEqual(7);
  });

  it("ships 100 static levels that all validate", () => {
    expect(LEVELS).toHaveLength(100);
    for (const level of LEVELS) {
      expect(validateWordFinderLevel(level), level.letters).toEqual([]);
    }
  });
});
