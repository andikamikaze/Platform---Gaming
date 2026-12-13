import { describe, expect, it } from "vitest";
import { cleanWord, isAnagram, rng, roundScore, scrambleWord, shuffle } from "./logic";

describe("word-scramble logic", () => {
  it("is deterministic with the seeded RNG", () => {
    const first = rng(42);
    const second = rng(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(rng(42)()).not.toBe(rng(43)());
  });

  it("shuffles deterministically while keeping the same tiles", () => {
    const first = shuffle([..."LANTERN"], rng(7));
    const second = shuffle([..."LANTERN"], rng(7));
    expect(first).toEqual(second);
    expect(first.join("")).not.toBe("LANTERN");
    expect([...first].sort().join("")).toBe([..."LANTERN"].sort().join(""));
  });

  it("scrambles into a different anagram of the same letters", () => {
    for (const word of ["LAMP", "MOON", "DOLPHIN", "UMBRELLA", "BANANA"]) {
      const first = scrambleWord(word, rng(123));
      const second = scrambleWord(word, rng(123));
      expect(first).toBe(second);
      expect(isAnagram(first, word), `${word} -> ${first}`).toBe(true);
      expect(first, word).not.toBe(word);
    }
  });

  it("keeps a deterministic fallback for repeated letters", () => {
    const out = scrambleWord("AAAA", rng(5));
    expect(out).toBe("AAAA");
  });

  it("scores 100 base points plus time bonus", () => {
    expect(roundScore(0, 30_000)).toBe(100);
    expect(roundScore(15_000, 30_000)).toBe(130);
    expect(roundScore(30_000, 30_000)).toBe(160);
    expect(roundScore(29_999, 30_000)).toBe(158);
    expect(roundScore(0, 0)).toBe(100);
  });

  it("normalizes typed text to uppercase A-Z", () => {
    expect(cleanWord(" lamp! ")).toBe("LAMP");
    expect(cleanWord("la-mp 2")).toBe("LAMP");
    expect(cleanWord("")).toBe("");
  });

  it("compares letter multisets", () => {
    expect(isAnagram("MOON", "MONO")).toBe(true);
    expect(isAnagram("MOON", "MONOS")).toBe(false);
    expect(isAnagram("MOON", "MNOO")).toBe(true);
    expect(isAnagram("MOON", "MNOX")).toBe(false);
  });
});
