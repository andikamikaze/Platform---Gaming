import { describe, expect, it } from "vitest";
import {
  PICTOGRAMS,
  createSeededRandom,
  hiddenLetters,
  isSolvable,
  maskWord,
  normalizeGuess,
  revealLetter,
  shuffleSeeded,
  uniqueLetters,
  type EmojiGuessCard,
} from "./logic";

const card: EmojiGuessCard = {
  word: "sunflower",
  pics: ["sun", "flower"],
  cat: "Nature",
  question: "What word do these pictograms form?",
  options: ["sunflower", "rainflower", "sunlight", "moonflower"],
  answer: "sunflower",
  explanation: "A sunflower turns toward the sun.",
};

describe("emoji-guess logic", () => {
  it("normalizes guesses like the legacy input", () => {
    expect(normalizeGuess(" Sun Flower! ")).toBe("sunflower");
    expect(normalizeGuess("cup-cake")).toBe("cupcake");
    expect(normalizeGuess("???")).toBe("");
  });

  it("keeps the legacy solvability rule", () => {
    expect(isSolvable(card)).toBe(true);
    expect(isSolvable({ ...card, pics: ["sun", "nope"] })).toBe(false);
    expect(isSolvable({ ...card, word: "abc" })).toBe(false);
    expect(isSolvable({ ...card, word: "aaaa" })).toBe(false);
  });

  it("ships the pictogram library used by the cards", () => {
    expect(Object.keys(PICTOGRAMS).length).toBeGreaterThanOrEqual(60);
    expect(PICTOGRAMS.sun).toBeDefined();
    expect(PICTOGRAMS.wheel).toBeDefined();
  });

  it("is deterministic with the seeded RNG", () => {
    const first = shuffleSeeded([1, 2, 3, 4, 5], 42);
    const second = shuffleSeeded([1, 2, 3, 4, 5], 42);
    expect(first).toEqual(second);
    expect([...first].sort()).toEqual([1, 2, 3, 4, 5]);
    expect(createSeededRandom(7)()).toBe(createSeededRandom(7)());
  });

  it("reveals only hidden letters and stays reproducible", () => {
    expect(uniqueLetters("bookkeeper")).toEqual(["b", "o", "k", "e", "p", "r"]);
    expect(hiddenLetters("sun", ["u"])).toEqual(["s", "n"]);

    const first = revealLetter("sunflower", [], 123);
    expect(first).not.toBeNull();
    expect(revealLetter("sunflower", [], 123)).toBe(first);
    expect(revealLetter("sun", ["s", "u", "n"], 1)).toBeNull();
    if (first) expect(revealLetter("sunflower", [first], 123)).not.toBe(first);
  });

  it("masks duplicate letters once a letter is revealed", () => {
    expect(maskWord("book", [])).toEqual(["", "", "", ""]);
    expect(maskWord("book", ["o"])).toEqual(["", "o", "o", ""]);
  });
});
