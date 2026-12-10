import { describe, expect, it } from "vitest";
import {
  BASE_TRIES,
  MAX_TRIES,
  WORD_LENGTH,
  WORDS,
  createRng,
  hintText,
  isDictionaryWord,
  keyboardStates,
  mergeKeyStates,
  normalizeWord,
  revealPattern,
  scoreGuess,
} from "./logic";

describe("wordle logic", () => {
  it("scores exact letters green and misplaced letters yellow", () => {
    expect(scoreGuess("APPLE", "APPLE")).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(scoreGuess("CRANE", "CABIN")).toEqual(["ok", "no", "near", "near", "no"]);
  });

  it("only marks duplicate letters as often as they occur in the answer", () => {
    expect(scoreGuess("EERIE", "SPEED")).toEqual(["near", "near", "no", "no", "no"]);
    expect(scoreGuess("ALLEY", "APPLE")).toEqual(["ok", "near", "no", "near", "no"]);
  });

  it("accepts dictionary words case-insensitively", () => {
    expect(isDictionaryWord("apple")).toBe(true);
    expect(isDictionaryWord("APPLE")).toBe(true);
    expect(isDictionaryWord("zzzzz")).toBe(false);
    expect(WORDS).toContain("ROCKY");
  });

  it("reveals progressive hints after wrong guesses", () => {
    expect(hintText("APPLE", 1)).toBe("");
    expect(hintText("APPLE", 2)).toContain('Starts with "A"');
    expect(hintText("APPLE", 2)).toContain("2 vowels");
    expect(hintText("APPLE", 4)).toContain('Ends with "E"');
    expect(hintText("APPLE", 4).split(" - ")).toHaveLength(3);
  });

  it("keeps the best colour per keyboard letter", () => {
    const rows = [
      { word: "ALLEY", score: ["ok", "near", "no", "near", "no"] as const },
      { word: "EAGLE", score: ["no", "ok", "no", "near", "ok"] as const },
    ];
    const states = mergeKeyStates(rows);
    expect(states.A).toBe("ok");
    expect(states.E).toBe("ok");
    expect(states.L).toBe("near");
    expect(states.Y).toBe("no");
  });

  it("marks letters missing from the answer when the cheat is on", () => {
    const states = keyboardStates([{ word: "CRANE", score: ["ok", "no", "near", "near", "no"] }], "CABIN", true);
    expect(states.C).toBe("ok");
    expect(states.R).toBe("no");
    expect(states.Z).toBe("no");
    expect(states.B).toBeUndefined();
  });

  it("keeps the legacy seeded RNG deterministic", () => {
    const a = createRng(123);
    const b = createRng(123);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(createRng(124)()).not.toBe(createRng(123)());
  });

  it("normalizes input and renders the revealed pattern", () => {
    expect(normalizeWord(" a-b!c ")).toBe("ABC");
    expect(revealPattern("APPLE", [0, 4])).toBe("A · · · E");
    expect(revealPattern("APPLE", [])).toBe("· · · · ·");
    expect(WORD_LENGTH).toBe(5);
    expect(MAX_TRIES).toBeGreaterThan(BASE_TRIES);
  });
});
