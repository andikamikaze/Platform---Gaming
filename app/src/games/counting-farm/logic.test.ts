import { describe, expect, it } from "vitest";
import {
  MAX_ANIMALS,
  type AnimalKind,
  generateEndlessLevel,
  isValidLevel,
  levelProblems,
  mulberry32,
  placeAnimals,
  solutionOptions,
  targetCount,
} from "./logic";
import { countingFarmCampaign } from "./levels";

describe("counting-farm rules", () => {
  it("keeps the legacy mulberry32 sequence deterministic", () => {
    const first = mulberry32(123);
    const second = mulberry32(123);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("places animals deterministically inside the paddock", () => {
    const first = placeAnimals(["cow", "pig", "sheep"], 101);
    const second = placeAnimals(["cow", "pig", "sheep"], 101);
    expect(first).toEqual(second);
    expect(first.placed).toHaveLength(3);
    for (const animal of first.placed) {
      expect(animal.x).toBeGreaterThanOrEqual(40);
      expect(animal.x).toBeLessThanOrEqual(600);
      expect(animal.y).toBeGreaterThanOrEqual(40);
      expect(animal.y).toBeLessThanOrEqual(380);
    }
  });

  it("scales animals down as the herd grows", () => {
    const small = placeAnimals(["cow"], 1).scale;
    const herd: AnimalKind[] = Array.from({ length: 9 }, () => "cow");
    const large = placeAnimals(herd, 1).scale;
    expect(small).toBeGreaterThan(large);
  });

  it("counts the target kind or the whole herd", () => {
    const base = {
      animals: ["cow", "cow", "sheep", "duck"] as AnimalKind[],
      options: [2, 3, 4],
      correct: 2,
      timer: 0,
      layoutSeed: 5,
    };
    expect(targetCount({ ...base, target: null })).toBe(4);
    expect(targetCount({ ...base, target: "cow" })).toBe(2);
    expect(solutionOptions({ ...base, target: "cow" })).toEqual([2]);
  });

  it("has exactly one correct option in every static level", () => {
    for (const level of countingFarmCampaign.levels) {
      expect(solutionOptions(level.data), level.id).toHaveLength(1);
      expect(isValidLevel(level.data), level.id).toBe(true);
    }
  });

  it("generates valid, deterministic endless rounds from 101", () => {
    for (let index = 101; index <= 160; index += 1) {
      const first = generateEndlessLevel(index, index);
      const second = generateEndlessLevel(index, index);
      expect(first).toEqual(second);
      expect(isValidLevel(first), `level ${index}`).toBe(true);
      expect(first.animals.length).toBeLessThanOrEqual(MAX_ANIMALS);
      expect(first.timer).toBeGreaterThan(0);
    }
  });

  it("rejects broken level data", () => {
    const level = countingFarmCampaign.levels[0]?.data;
    expect(level).toBeDefined();
    if (!level) return;
    expect(isValidLevel({ ...level, correct: 99 })).toBe(false);
    expect(levelProblems({ ...level, options: [3, 3, 3] }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...level, animals: [], target: null }).length).toBeGreaterThan(0);
  });
});
