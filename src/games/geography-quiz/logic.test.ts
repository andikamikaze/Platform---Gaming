import { describe, expect, it } from "vitest";
import {
  CONTINENTS,
  COUNTRIES,
  FLAG_DESIGNS,
  FLAG_POOL,
  createSeededRandom,
  flagDesign,
  generateEndlessLevel,
  isQuestionValid,
  normalizeLevel,
  seededShuffle,
} from "./logic";
import { levelConfig } from "./levels";

describe("geography-quiz rules", () => {
  it("keeps the legacy fact bank", () => {
    expect(COUNTRIES).toHaveLength(40);
    expect(COUNTRIES[0]).toEqual({ country: "Japan", capital: "Tokyo", continent: "Asia" });
    expect(COUNTRIES[COUNTRIES.length - 1]).toEqual({
      country: "Philippines",
      capital: "Manila",
      continent: "Asia",
    });
    expect(CONTINENTS).toEqual(["Asia", "Africa", "Europe", "North America", "South America", "Oceania"]);
    expect(FLAG_POOL).toHaveLength(8);
    for (const country of FLAG_POOL) expect(FLAG_DESIGNS[country]).toBeDefined();
  });

  it("resolves the simplified flag designs", () => {
    expect(flagDesign("Japan")?.circles[0]?.color).toBe("#bc002d");
    expect(flagDesign("France")?.rects).toHaveLength(2);
    expect(flagDesign(undefined)).toBeNull();
    expect(flagDesign("Brazil")).toBeNull();
  });

  it("makes the seeded random deterministic", () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    const firstValues = Array.from({ length: 8 }, () => first());
    const secondValues = Array.from({ length: 8 }, () => second());
    expect(firstValues).toEqual(secondValues);
    expect(firstValues.every((value) => value >= 0 && value < 1)).toBe(true);
    const other = createSeededRandom(43);
    expect(Array.from({ length: 8 }, () => other())).not.toEqual(firstValues);
  });

  it("shuffles deterministically without mutating the source", () => {
    const source = [1, 2, 3, 4, 5];
    const first = seededShuffle(source, createSeededRandom(7));
    const second = seededShuffle(source, createSeededRandom(7));
    expect(first).toEqual(second);
    expect([...first].sort((a, b) => a - b)).toEqual(source);
    expect(source).toEqual([1, 2, 3, 4, 5]);
  });

  it("normalizes legacy levels with the legacy clamps", () => {
    const level = normalizeLevel({ questions: [{ q: "Q?", o: ["A", "B"], a: "A" }], time: 2 }, false);
    expect(level.timeLimit).toBe(8);
    expect(level.pass).toBe(1);
    expect(level.name).toBe("Geography");
    expect(level.topic).toBe("Geography");
    expect(level.endless).toBeUndefined();
    expect(level.questions[0]).toEqual({ prompt: "Q?", options: ["A", "B"], answer: "A", hint: "", explain: "" });
  });

  it("generates a deterministic endless level from the level number", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(first.name).toBe("Endless Expedition 1");
    expect(first.topic).toBe("Mixed Geography (Endless)");
    expect(first.questions).toHaveLength(10);
    expect(first.pass).toBe(7);
    expect(first.timeLimit).toBe(14);
    for (const question of first.questions) {
      expect(isQuestionValid(question), question.prompt).toBe(true);
      if (question.flag) expect(flagDesign(question.flag)).not.toBeNull();
    }
    expect(generateEndlessLevel(102)).not.toEqual(first);
  });

  it("escalates the endless curve", () => {
    expect(generateEndlessLevel(121).questions).toHaveLength(11);
    expect(generateEndlessLevel(141).questions).toHaveLength(12);
    expect(generateEndlessLevel(201).questions).toHaveLength(15);
    expect(generateEndlessLevel(221).questions).toHaveLength(15);
    expect(generateEndlessLevel(131).timeLimit).toBe(13);
    expect(generateEndlessLevel(161).timeLimit).toBe(12);
    expect(generateEndlessLevel(251).timeLimit).toBe(9);
    expect(generateEndlessLevel(126).pass).toBe(8);
    expect(generateEndlessLevel(151).pass).toBe(9);
    expect(generateEndlessLevel(101).name).toBe("Endless Expedition 1");
    expect(generateEndlessLevel(111).name).toBe("Endless Expedition 2");
  });

  it("keeps the static campaign ahead of the generated levels", () => {
    expect(levelConfig(1).name).toBe("World Warm-Up");
    expect(levelConfig(1).questions).toHaveLength(10);
    expect(levelConfig(100).name).toBe("World Master");
    expect(levelConfig(101).endless).toBe(true);
    expect(levelConfig(101 + 10)).toEqual(generateEndlessLevel(111));
  });
});
