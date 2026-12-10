import { describe, expect, it } from "vitest";
import {
  DICT,
  MIN_WORDS,
  SEEDS,
  buildableWords,
  canMake,
  generateLevel,
  hintPattern,
  isFind,
  normalizeWord,
  remainingWords,
  rng,
  shuffleSeeded,
  wordScore,
} from "./logic";

describe("word-builder logic", () => {
  it("builds words only when every tile is available", () => {
    expect(canMake("GARDEN", "ARGSDEN")).toBe(true);
    expect(canMake("GARDENS", "ARGSDEN")).toBe(true);
    expect(canMake("GARDENS", "ARGDEN")).toBe(false);
    expect(canMake("EEL", "EELS")).toBe(true);
    expect(canMake("EEL", "ELMS")).toBe(false);
  });

  it("lists only dictionary words the rack can spell", () => {
    const words = buildableWords("ARGSDEN");
    expect(words).toContain("GARDEN");
    expect(words).toContain("DANGER");
    for (const word of words) {
      expect(canMake(word, "ARGSDEN"), word).toBe(true);
      expect(DICT, word).toContain(word);
    }
  });

  it("validates submissions like the legacy game", () => {
    expect(isFind([], "AT", "ARGSDEN")).toEqual({ ok: false, reason: "short" });
    expect(isFind([], "ZZZ", "ARGSDEN").reason).toBe("dict");
    expect(isFind(["GARDEN"], "GARDEN", "ARGSDEN").reason).toBe("used");
    expect(isFind([], "GARDENS", "ARGDENX").reason).toBe("tiles");
    expect(isFind([], "GARDEN", "ARGSDEN")).toEqual({ ok: true, reason: "" });
  });

  it("scores by word length", () => {
    expect(wordScore("AT")).toBe(20);
    expect(wordScore("GARDEN")).toBe(60);
  });

  it("normalizes typed words to uppercase A-Z", () => {
    expect(normalizeWord(" garden! ")).toBe("GARDEN");
    expect(normalizeWord("gar-den", 3)).toBe("GAR");
    expect(normalizeWord("123")).toBe("");
  });

  it("is deterministic with the seeded RNG", () => {
    const first = rng(42);
    const second = rng(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    const other = rng(43);
    expect(rng(42)()).not.toBe(other());
  });

  it("shuffles deterministically while keeping the same tiles", () => {
    const first = shuffleSeeded([..."ARGSDEN"], 7);
    const second = shuffleSeeded([..."ARGSDEN"], 7);
    expect(first).toEqual(second);
    expect([...first].sort().join("")).toBe("ADEGNRS");
  });

  it("generates deterministic, solvable racks", () => {
    for (const seed of [1, 101, 987654321]) {
      const first = generateLevel(seed);
      const second = generateLevel(seed);
      expect(first).toEqual(second);
      expect(first.letters).toHaveLength(7);
      expect(SEEDS).toContain(first.seedWord);
      expect(buildableWords(first.letters).length).toBeGreaterThanOrEqual(MIN_WORDS);
    }
  });

  it("ranks remaining words easiest first and hides claimed ones", () => {
    const remaining = remainingWords("ARGSDEN", ["GARDEN"]);
    expect(remaining).not.toContain("GARDEN");
    for (let index = 1; index < remaining.length; index += 1) {
      const previous = remaining[index - 1] ?? "";
      const current = remaining[index] ?? "";
      expect(previous.length < current.length || (previous.length === current.length && previous < current)).toBe(true);
    }
  });

  it("masks hint letters", () => {
    expect(hintPattern("GARDEN", 0)).toBe("_ _ _ _ _ _");
    expect(hintPattern("GARDEN", 2)).toBe("G A _ _ _ _");
    expect(hintPattern("GARDEN", 6)).toBe("G A R D E N");
  });
});
