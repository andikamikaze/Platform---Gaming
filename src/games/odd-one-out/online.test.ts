import { describe, expect, it } from "vitest";
import { ODD_ADAPTER, ODD_RACE } from "./online";

describe("odd-one-out race", () => {
  it("judges the odd item and renders every item as a choice", () => {
    const question = ODD_RACE.createQuestion(1, () => 0.3);
    expect(question.oddIndex).toBeGreaterThanOrEqual(0);
    expect(ODD_RACE.judge(question, question.oddIndex)).toEqual({ correct: true, points: 100 });
    expect(ODD_RACE.judge(question, (question.oddIndex + 1) % question.items.length)).toEqual({
      correct: false,
      points: 0,
    });
    expect(ODD_ADAPTER.choices?.(question)).toHaveLength(question.items.length);
  });

  it("rejects out-of-range answers and reveals the odd item", () => {
    const question = ODD_RACE.createQuestion(2, () => 0.6);
    expect(ODD_RACE.judge(question, -1)).toEqual({ correct: false, points: 0 });
    expect(ODD_RACE.judge(question, question.items.length)).toEqual({ correct: false, points: 0 });
    expect(ODD_RACE.reveal(question)).toEqual({
      answer: question.oddIndex,
      label: `Item #${question.oddIndex + 1} (${question.attr})`,
    });
    expect(ODD_ADAPTER.answerLabel(question.oddIndex)).toBe(`#${question.oddIndex + 1}`);
    expect(ODD_ADAPTER.correctLabel(question)).toBe(`#${question.oddIndex + 1}`);
  });

  it("generates the same question for the same round and random source", () => {
    expect(ODD_RACE.createQuestion(1, () => 0.3)).toEqual(ODD_RACE.createQuestion(1, () => 0.3));
  });
});
