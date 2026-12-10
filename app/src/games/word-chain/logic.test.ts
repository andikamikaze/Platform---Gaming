import { describe, expect, it } from "vitest";
import {
  DICTIONARY,
  canFinish,
  canPlay,
  candidates,
  createSeededRandom,
  findPath,
  hintFor,
  links,
  sanitizeWord,
  shuffleSeeded,
} from "./logic";

describe("word-chain logic", () => {
  it("keeps the legacy 359-word dictionary", () => {
    expect(DICTIONARY).toHaveLength(359);
    expect(new Set(DICTIONARY).size).toBe(359);
    expect(DICTIONARY).toContain("APPLE");
    expect(DICTIONARY).toContain("ZOOM");
  });

  it("links words head to tail", () => {
    expect(links("APPLE", "EAGLE")).toBe(true);
    expect(links("APPLE", "TIGER")).toBe(false);
  });

  it("validates plays like the legacy canPlay", () => {
    expect(canPlay(["APPLE"], "EA").reason).toBe("short");
    expect(canPlay(["APPLE"], "TIGER").reason).toBe("link");
    expect(canPlay(["APPLE"], "EAST").reason).toBe("dict");
    expect(canPlay(["APPLE", "EAGLE"], "EAGLE").reason).toBe("used");
    expect(canPlay(["APPLE"], "EAGLE").ok).toBe(true);
    expect(canPlay([], "APPLE").ok).toBe(true);
  });

  it("sanitizes typed input", () => {
    expect(sanitizeWord(" ea-gle! ")).toBe("EAGLE");
    expect(sanitizeWord("abcdefghijklmnop")).toBe("ABCDEFGHIJKL");
  });

  it("lists candidates from the last letter without repeats", () => {
    const options = candidates(["APPLE"]);
    expect(options.length).toBeGreaterThan(0);
    expect(options.every((word) => word.startsWith("E"))).toBe(true);
    expect(candidates(["APPLE", "EAGLE"])).not.toContain("EAGLE");
    expect(candidates([])).toEqual([]);
  });

  it("deterministically proves a chain can finish", () => {
    expect(canFinish(["APPLE"], 8)).toBe(true);
    expect(canFinish(["APPLE"], 1)).toBe(true);
    expect(canFinish(["APPLE"], 8)).toBe(canFinish(["APPLE"], 8));
  });

  it("finds a full solution path", () => {
    const path = findPath("APPLE", 8, 7);
    expect(path).not.toBeNull();
    expect(path).toHaveLength(8);
    if (!path) return;
    expect(path[0]).toBe("APPLE");
    for (let index = 1; index < path.length; index += 1) {
      const previous = path[index - 1];
      const next = path[index];
      expect(previous && next ? links(previous, next) : false).toBe(true);
    }
    expect(new Set(path).size).toBe(path.length);
  });

  it("shuffles deterministically with the seeded RNG", () => {
    const first = shuffleSeeded(["A", "B", "C", "D"], 42);
    expect(first).toEqual(shuffleSeeded(["A", "B", "C", "D"], 42));
    expect([...first].sort()).toEqual(["A", "B", "C", "D"]);
    expect(createSeededRandom(7)()).toBe(createSeededRandom(7)());
  });

  it("masks hint letters", () => {
    const hint = hintFor(["APPLE"], 2);
    expect(hint.startsWith("Hint: ")).toBe(true);
    expect(hint).toContain("\u2022");
    expect(hint).toMatch(/\(\d+ letters\)$/);
  });
});
