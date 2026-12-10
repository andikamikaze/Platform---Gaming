import { describe, expect, it } from "vitest";
import {
  PADS,
  checkInput,
  clampLevelWindowMs,
  countLevelSolutions,
  flashMs,
  generateLevel,
  isWellFormedLevel,
  levelFlashMs,
  levelGapMs,
  makeSequence,
  normalizeLevelDef,
  seededRand,
} from "./logic";

describe("music-memory rules", () => {
  it("checks input prefixes like the legacy game", () => {
    const seq = [0, 1, 2];
    expect(checkInput([], seq)).toBe(-2);
    expect(checkInput([0], seq)).toBe(-2);
    expect(checkInput([0, 1], seq)).toBe(-2);
    expect(checkInput([0, 1, 2], seq)).toBe(-1);
    expect(checkInput([0, 2], seq)).toBe(1);
    expect(checkInput([0, 1, 2, 3], seq)).toBe(3);
  });

  it("builds pad sequences from a seeded RNG", () => {
    const a = makeSequence(12, seededRand(7));
    const b = makeSequence(12, seededRand(7));
    expect(a).toEqual(b);
    expect(a).toHaveLength(12);
    expect(a.every((note) => Number.isInteger(note) && note >= 0 && note < PADS)).toBe(true);
  });

  it("keeps the legacy timing curve", () => {
    expect(clampLevelWindowMs(100)).toBe(180);
    expect(clampLevelWindowMs(500)).toBe(500);
    expect(clampLevelWindowMs(2000)).toBe(900);

    const level = normalizeLevelDef({ sequence: [0, 1, 2], windowMs: 620, bpm: 100 }, 1);
    expect(levelFlashMs(level, 1)).toBe(620);
    expect(levelFlashMs(level, 2)).toBeLessThan(620);
    expect(levelFlashMs(level, 99)).toBe(180);
    expect(levelFlashMs(null, 1)).toBe(520);
    expect(levelGapMs(level)).toBe(210);
    expect(levelGapMs(null)).toBe(210);

    expect(flashMs(3)).toBe(484);
    expect(flashMs(level, 1)).toBe(620);
  });

  it("normalizes raw level data into a playable level", () => {
    const level = normalizeLevelDef(
      { sequence: [5, -1, 2.4], bpm: 500, windowMs: 50, targetScore: 99 },
      17,
    );
    expect(level.sequence).toEqual([1, 3, 2]);
    expect(level.bpm).toBe(220);
    expect(level.windowMs).toBe(180);
    expect(level.targetScore).toBe(3);
    expect(level.name).toBe("Level 17");
    expect(level.endless).toBe(false);

    const empty = normalizeLevelDef({}, 5);
    expect(empty.sequence).toEqual([0, 1, 2]);
    expect(empty.bpm).toBe(100);
    expect(empty.windowMs).toBe(520);
    expect(empty.targetScore).toBe(3);
    expect(empty.name).toBe("Level 5");

    const endless = normalizeLevelDef({}, 105);
    expect(endless.endless).toBe(true);
    expect(endless.name).toBe("Endless 5");
  });

  it("generates deterministic endless levels within bounds", () => {
    for (const n of [101, 102, 150, 250, 999]) {
      const a = generateLevel(n);
      const b = generateLevel(n);
      expect(a).toEqual(b);
      expect(isWellFormedLevel(a)).toBe(true);
      expect(a.sequence.length).toBeGreaterThanOrEqual(8);
      expect(a.sequence.length).toBeLessThanOrEqual(16);
      expect(a.targetScore).toBe(a.sequence.length);
    }
    expect(generateLevel(101)).not.toEqual(generateLevel(102));
  });

  it("validates level shape and counts one solution", () => {
    const good = normalizeLevelDef(
      { sequence: [0, 1, 2, 3], bpm: 120, windowMs: 400, targetScore: 4, name: "Test" },
      1,
    );
    expect(isWellFormedLevel(good)).toBe(true);
    expect(countLevelSolutions(good)).toBe(1);

    expect(isWellFormedLevel({ ...good, sequence: [0, 4] })).toBe(false);
    expect(isWellFormedLevel({ ...good, bpm: 10 })).toBe(false);
    expect(isWellFormedLevel({ ...good, windowMs: 50 })).toBe(false);
    expect(isWellFormedLevel({ ...good, targetScore: 0 })).toBe(false);
    expect(isWellFormedLevel({ ...good, targetScore: 9 })).toBe(false);
    expect(isWellFormedLevel({ ...good, name: " " })).toBe(false);
    expect(countLevelSolutions({ ...good, sequence: [] })).toBe(0);
  });
});
