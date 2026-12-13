import { describe, expect, it } from "vitest";
import { createSeededRandom } from "./logic";
import { SHAPE_ADAPTER, SHAPE_RACE } from "./online";

describe("shape-sorter race", () => {
  it("judges the matching bin", () => {
    const question = SHAPE_RACE.createQuestion(1, () => 0.3);
    expect(question.answer).toBeGreaterThanOrEqual(0);
    expect(SHAPE_RACE.judge(question, question.answer)).toEqual({ correct: true, points: 100 });
    expect(SHAPE_RACE.judge(question, (question.answer + 1) % question.bins.length)).toEqual({
      correct: false,
      points: 0,
    });
    expect(SHAPE_ADAPTER.choices?.(question)).toHaveLength(question.bins.length);
  });

  it("accepts only the answer bin and scores nothing for the rest", () => {
    const question = SHAPE_RACE.createQuestion(7, () => 0.62);
    question.bins.forEach((_bin, index) => {
      const expected =
        index === question.answer ? { correct: true, points: 100 } : { correct: false, points: 0 };
      expect(SHAPE_RACE.judge(question, index), `bin ${index + 1}`).toEqual(expected);
    });
  });

  it("reveals the answer bin and its label", () => {
    const question = SHAPE_RACE.createQuestion(3, () => 0.18);
    const bin = question.bins[question.answer];
    if (!bin) throw new Error("answer bin missing");
    expect(SHAPE_RACE.reveal(question)).toEqual({ answer: question.answer, label: bin.label });
  });

  it("creates the same question from the same random stream", () => {
    expect(SHAPE_RACE.createQuestion(5, createSeededRandom(99))).toEqual(
      SHAPE_RACE.createQuestion(5, createSeededRandom(99)),
    );
  });

  it("labels choices and answers for the shared race scene", () => {
    const question = SHAPE_RACE.createQuestion(2, () => 0.4);
    expect(SHAPE_ADAPTER.prompt(question)).toBe(question.prompt);
    expect(SHAPE_ADAPTER.meta?.(question)).toBe(question.hint);
    expect(SHAPE_ADAPTER.choices?.(question)).toHaveLength(question.bins.length);
    expect(SHAPE_ADAPTER.answerLabel(2)).toBe("#3");
    expect(SHAPE_ADAPTER.correctLabel(question)).toBe(`#${question.answer + 1}`);
  });
});
