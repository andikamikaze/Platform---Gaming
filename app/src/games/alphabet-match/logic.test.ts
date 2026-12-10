import { describe, expect, it } from "vitest";
import {
  ALL_LETTERS,
  CAMPAIGN_LEVELS,
  type AlphabetMatchLevel,
  MAX_PAIRS,
  difficultyFor,
  generateEndlessLevel,
  isSolvable,
  isValidLevel,
  levelLetters,
  levelProblems,
  letterForWord,
  pictureOrder,
  seededRandom,
  solutionCount,
  wordFor,
} from "./logic";
import { alphabetMatchCampaign, levelConfig } from "./levels";

describe("alphabet-match rules", () => {
  it("maps every letter to a unique picture word and back", () => {
    const words = ALL_LETTERS.map(wordFor);
    expect(new Set(words).size).toBe(ALL_LETTERS.length);
    for (const letter of ALL_LETTERS) expect(letterForWord(wordFor(letter))).toBe(letter);
    expect(letterForWord("not-a-word")).toBeNull();
  });

  it("keeps the legacy seeded RNG sequence deterministic", () => {
    const first = seededRandom(123);
    const second = seededRandom(123);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("shuffles the pictures deterministically per level", () => {
    const level = levelConfig(1);
    const first = pictureOrder(level, 1);
    const second = pictureOrder(level, 1);
    expect(first).toEqual(second);
    expect([...first].sort()).toEqual(levelLetters(level).map(wordFor).sort());
    expect(pictureOrder(levelConfig(14), 14)).toHaveLength(3);
    const variants = new Set(
      [14, 15, 16, 17, 18].map((seed) => pictureOrder(levelConfig(14), seed).join(",")),
    );
    expect(variants.size).toBeGreaterThan(1);
  });

  it("keeps the legacy level tables intact", () => {
    expect(alphabetMatchCampaign.levels).toHaveLength(CAMPAIGN_LEVELS);
    for (const level of alphabetMatchCampaign.levels) {
      expect(isValidLevel(level.data), level.id).toBe(true);
      expect(isSolvable(level.data), level.id).toBe(true);
      expect(solutionCount(level.data), level.id).toBe(1);
      expect(level.data.endless, level.id).toBeUndefined();
    }
  });

  it("generates valid deterministic endless levels from 101", () => {
    for (let index = 101; index <= 160; index += 1) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first).toEqual(second);
      expect(isValidLevel(first), `level ${index}`).toBe(true);
      expect(first.endless).toBe(true);
      const pairs = levelLetters(first).length;
      expect(pairs, `level ${index}`).toBeGreaterThanOrEqual(6);
      expect(pairs, `level ${index}`).toBeLessThanOrEqual(MAX_PAIRS);
    }
  });

  it("rejects broken level data", () => {
    const base: AlphabetMatchLevel = { letters: "AB" };
    expect(levelProblems(base)).toEqual([]);
    expect(levelProblems({ letters: "AA" }).length).toBeGreaterThan(0);
    expect(levelProblems({ letters: "A1" }).length).toBeGreaterThan(0);
    expect(levelProblems({ letters: "" }).length).toBeGreaterThan(0);
    expect(levelProblems({ letters: ALL_LETTERS.join("") }).length).toBeGreaterThan(0);
    expect(solutionCount({ letters: "AA" })).not.toBe(1);
  });

  it("ramps difficulty with the number of pairs", () => {
    expect(difficultyFor({ letters: "AB" })).toBe(1);
    expect(difficultyFor({ letters: "ABCD" })).toBe(3);
    expect(difficultyFor({ letters: "ABCDEFGH" })).toBe(10);
    for (const level of alphabetMatchCampaign.levels) {
      const difficulty = difficultyFor(level.data);
      expect(difficulty).toBeGreaterThanOrEqual(1);
      expect(difficulty).toBeLessThanOrEqual(10);
    }
  });
});
