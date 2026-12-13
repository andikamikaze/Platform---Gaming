import { describe, expect, it } from "vitest";
import {
  ELEMENTS,
  ELEMENT_BY_SYMBOL,
  FAMILIES,
  LIVES,
  MAX_LIVES,
  TURN_MS,
  answerText,
  correctPick,
  createSeededRandom,
  generateEndlessLevel,
  isQuestionValid,
  judge,
  moveCursor,
  seededShuffle,
  type PqQuestion,
} from "./logic";

function question(
  overrides: Pick<PqQuestion, "kind" | "sym" | "name" | "z" | "prompt" | "options" | "answer">,
): PqQuestion {
  return { hint: "A hint.", explanation: "Why it is.", ...overrides };
}

describe("periodic-quiz logic", () => {
  it("ports the full 118-element table", () => {
    expect(ELEMENTS).toHaveLength(118);
    expect(new Set(ELEMENTS.map((element) => element.symbol)).size).toBe(118);
    expect(new Set(ELEMENTS.map((element) => element.number)).size).toBe(118);
    expect(ELEMENTS.map((element) => element.number).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 118 }, (_, index) => index + 1),
    );
    expect(ELEMENT_BY_SYMBOL.get("H")?.name).toBe("Hydrogen");
    expect(ELEMENT_BY_SYMBOL.get("Og")?.number).toBe(118);
    expect(ELEMENT_BY_SYMBOL.get("La")?.row).toBe(9);
    expect(ELEMENT_BY_SYMBOL.get("Ac")?.row).toBe(10);
    expect(FAMILIES.ng.label).toBe("Noble gas");
  });

  it("keeps the legacy constants", () => {
    expect(LIVES).toBe(3);
    expect(MAX_LIVES).toBe(5);
    expect(TURN_MS).toBe(25_000);
  });

  it("seeds the same shuffle twice", () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(seededShuffle([1, 2, 3, 4, 5], createSeededRandom(7))).toEqual(
      seededShuffle([1, 2, 3, 4, 5], createSeededRandom(7)),
    );
  });

  it("judges and explains each question kind", () => {
    const find = question({
      kind: "find",
      sym: "H",
      name: "Hydrogen",
      z: 1,
      prompt: "Tap Hydrogen (H) on the table.",
      options: null,
      answer: "H",
    });
    expect(judge(find, "H")).toBe(true);
    expect(judge(find, "He")).toBe(false);
    expect(correctPick(find)).toBe("H");
    expect(answerText(find)).toBe("Hydrogen (H)");

    const name = question({
      kind: "name",
      sym: "H",
      name: "Hydrogen",
      z: 1,
      prompt: "Which element has atomic number 1?",
      options: ["Boron", "Hydrogen", "Xenon", "Iron"],
      answer: "Hydrogen",
    });
    expect(judge(name, 1)).toBe(true);
    expect(judge(name, 0)).toBe(false);
    expect(correctPick(name)).toBe(1);
    expect(answerText(name)).toBe("Hydrogen");

    const symbol = question({
      kind: "symbol",
      sym: "O",
      name: "Oxygen",
      z: 8,
      prompt: "Which symbol belongs to Oxygen?",
      options: ["O", "He", "F", "Cf"],
      answer: "O",
    });
    expect(correctPick(symbol)).toBe(0);
    expect(answerText(symbol)).toBe("O - Oxygen");

    const number = question({
      kind: "number",
      sym: "O",
      name: "Oxygen",
      z: 8,
      prompt: "What is the atomic number of Oxygen (O)?",
      options: ["8", "9", "7", "10"],
      answer: "8",
    });
    expect(correctPick(number)).toBe(0);
    expect(answerText(number)).toBe("#8");
  });

  it("validates question payloads", () => {
    const valid = question({
      kind: "symbol",
      sym: "O",
      name: "Oxygen",
      z: 8,
      prompt: "Which symbol belongs to Oxygen?",
      options: ["O", "He", "F", "Cf"],
      answer: "O",
    });
    expect(isQuestionValid(valid)).toBe(true);
    expect(isQuestionValid({ ...valid, options: ["O", "O", "F", "Cf"] })).toBe(false);
    expect(isQuestionValid({ ...valid, answer: "He" })).toBe(false);
    expect(isQuestionValid({ ...valid, z: 9 })).toBe(false);
  });

  it("moves the cursor across rows and the f-block", () => {
    expect(moveCursor("H", 1, 0)).toBe("He");
    expect(moveCursor("He", -1, 0)).toBe("H");
    expect(moveCursor("H", 0, 1)).toBe("Li");
    expect(moveCursor("La", 0, -1)).toBe("Ra");
    expect(moveCursor("Ra", 0, 1)).toBe("La");
  });

  it("generates deterministic endless packs", () => {
    for (const index of [101, 102, 131, 400]) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first).toEqual(second);
      expect(first.endless).toBe(true);
      expect(first.timeLimit).toBe(25);
      expect(first.questions.length).toBeGreaterThanOrEqual(12);
      expect(first.questions.length).toBeLessThanOrEqual(20);
      for (const item of first.questions) expect(isQuestionValid(item), `${index}:${item.prompt}`).toBe(true);
    }
    expect([...generateEndlessLevel(101).questions.slice(0, 4).map((item) => item.kind)].sort()).toEqual([
      "find",
      "name",
      "number",
      "symbol",
    ]);
    expect(generateEndlessLevel(101)).not.toEqual(generateEndlessLevel(102));
  });
});
