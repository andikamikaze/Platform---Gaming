import { describe, expect, it } from "vitest";
import {
  TARGET,
  evaluateSpec,
  generateEndlessQuestions,
  isQuestionValid,
  makeQuestion,
  materializeQuestion,
  mulberry32,
  shuffle,
} from "./logic";

describe("math-challenge question rules", () => {
  it("evaluates every operator with integer division", () => {
    expect(evaluateSpec([4, "+", 5])).toBe(9);
    expect(evaluateSpec([9, "-", 4])).toBe(5);
    expect(evaluateSpec([6, "*", 7])).toBe(42);
    expect(evaluateSpec([84, "/", 7])).toBe(12);
    expect(Number.isNaN(evaluateSpec([1, "/", 0]))).toBe(true);
  });

  it("materialises a prompt with four unique non-negative options", () => {
    const plus = materializeQuestion([7, "+", 8]);
    expect(plus.text).toBe("7 + 8 = ?");
    expect(plus.answer).toBe(15);
    expect(plus.options).toEqual([14, 15, 16, 17]);
    expect(plus.hint).toBe("7 + 8");

    const minus = materializeQuestion([12, "-", 5]);
    expect(minus.answer).toBe(7);
    expect(minus.options).toContain(7);

    const times = materializeQuestion([9, "*", 6]);
    expect(times.text).toBe("9 \u00d7 6 = ?");
    expect(times.answer).toBe(54);
    expect(times.options).toHaveLength(4);

    const divide = materializeQuestion([24, "/", 2]);
    expect(divide.text).toBe("24 \u00f7 2 = ?");
    expect(divide.answer).toBe(12);
    expect(divide.options).toEqual([11, 12, 13, 14]);
  });

  it("never offers negative options, even for tiny answers", () => {
    const question = materializeQuestion([1, "-", 1]);
    expect(question.answer).toBe(0);
    expect(question.options.every((option) => option >= 0)).toBe(true);
    expect(new Set(question.options).size).toBe(4);
  });

  it("accepts materialised questions and rejects broken ones", () => {
    expect(isQuestionValid(materializeQuestion([3, "+", 4]))).toBe(true);
    expect(isQuestionValid(null)).toBe(false);
    expect(isQuestionValid({ text: "", answer: 1, options: [1, 2, 3, 4], hint: "1" })).toBe(false);
    expect(isQuestionValid({ text: "1 + 1 = ?", answer: 2, options: [2, 2, 3, 4], hint: "1 + 1" })).toBe(false);
    expect(isQuestionValid({ text: "1 + 1 = ?", answer: 2, options: [1, 3, 4, 5], hint: "1 + 1" })).toBe(false);
  });

  it("keeps the legacy single-question generator deterministic with a seeded RNG", () => {
    const first = makeQuestion(7, mulberry32(42));
    const second = makeQuestion(7, mulberry32(42));
    expect(first).toEqual(second);
    expect(isQuestionValid(first)).toBe(true);
    for (let step = 0; step < 15; step += 1) {
      expect(isQuestionValid(makeQuestion(step, mulberry32(step + 1)))).toBe(true);
    }
  });

  it("has a deterministic, repeatable seeded RNG", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const left = Array.from({ length: 5 }, () => a());
    const right = Array.from({ length: 5 }, () => b());
    expect(left).toEqual(right);
    expect(left.every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it("shuffles without mutating the input", () => {
    const input = [1, 2, 3, 4];
    const output = shuffle(input, mulberry32(7));
    expect(input).toEqual([1, 2, 3, 4]);
    expect([...output].sort((x, y) => x - y)).toEqual([1, 2, 3, 4]);
    expect(shuffle(input, mulberry32(7))).toEqual(output);
  });
});

describe("math-challenge endless generator", () => {
  it("is deterministic per level and produces a full valid pack", () => {
    for (const level of [101, 102, 130, 250]) {
      const first = generateEndlessQuestions(level);
      const second = generateEndlessQuestions(level);
      expect(first).toEqual(second);
      expect(first).toHaveLength(TARGET);
      for (const question of first) expect(isQuestionValid(question)).toBe(true);
    }
  });

  it("differs between levels", () => {
    expect(generateEndlessQuestions(101)).not.toEqual(generateEndlessQuestions(102));
  });

  it("clamps below level 101", () => {
    expect(generateEndlessQuestions(5)).toEqual(generateEndlessQuestions(101));
  });
});
