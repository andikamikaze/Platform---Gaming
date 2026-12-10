import { describe, expect, it } from "vitest";
import { applyGuess, countHits, createRng, isSolvable, maskWord, tierOf, type WordRecord } from "./logic";

describe("word-guess logic", () => {
  it("reveals every matching letter and detects a solved word", () => {
    const first = applyGuess("MOON", [], "O");
    expect(first).toEqual({ wrong: false, solved: false, guessed: ["O"] });
    expect(maskWord("MOON", first.guessed)).toBe("_OO_");

    const second = applyGuess("MOON", first.guessed, "N");
    const third = applyGuess("MOON", second.guessed, "M");
    expect(third.solved).toBe(true);
    expect(maskWord("MOON", third.guessed)).toBe("MOON");
  });

  it("rejects a letter that is not in the word without adding it", () => {
    expect(applyGuess("MOON", ["O"], "Z")).toEqual({ wrong: true, solved: false, guessed: ["O"] });
  });

  it("does not duplicate a repeated guess", () => {
    const result = applyGuess("MOON", ["O"], "O");
    expect(result.guessed).toEqual(["O"]);
    expect(result.solved).toBe(false);
  });

  it("counts repeated letters", () => {
    expect(countHits("MOON", "O")).toBe(2);
    expect(countHits("MOON", "Z")).toBe(0);
  });

  it("tiers words by length", () => {
    expect(tierOf("MOON")).toBe(1);
    expect(tierOf("PLANET")).toBe(2);
    expect(tierOf("RAINBOW")).toBe(3);
  });

  it("creates a deterministic seeded RNG", () => {
    const a = createRng(123);
    const b = createRng(123);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(createRng(124)()).not.toBe(createRng(123)());
  });

  it("solves words the dictionary lets it narrow down", () => {
    const bank: WordRecord[] = [
      { word: "MOON", hint: "", category: "" },
      { word: "STAR", hint: "", category: "" },
      { word: "TREE", hint: "", category: "" },
    ];
    expect(isSolvable("MOON", bank, 6)).toBe(true);
  });

  it("gives up when the dictionary misleads it past the miss limit", () => {
    const bank: WordRecord[] = [
      { word: "ZZZZ", hint: "", category: "" },
      { word: "AAAA", hint: "", category: "" },
      { word: "BBBB", hint: "", category: "" },
    ];
    expect(isSolvable("ZZZZ", bank, 1)).toBe(false);
  });
});
