import { describe, expect, it } from "vitest";
import { handValue, mulberry32 } from "./logic";
import { BJ_ADAPTER, BJ_RACE } from "./online";

describe("blackjack decision race", () => {
  it("judges the basic-strategy action", () => {
    const question = BJ_RACE.createQuestion(1, () => 0.4);
    expect(question.cards).toHaveLength(2);
    expect(handValue(question.cards).total).toBeGreaterThan(0);
    expect(BJ_RACE.judge(question, question.answer)).toEqual({ correct: true, points: 100 });
    const other = question.answer === "hit" ? "stand" : "hit";
    expect(BJ_RACE.judge(question, other)).toEqual({ correct: false, points: 0 });
    expect((BJ_ADAPTER.choices?.(question) ?? []).length).toBe(question.canDouble ? 3 : 2);
  });

  it("scores only the basic-strategy action across every action", () => {
    const question = BJ_RACE.createQuestion(3, mulberry32(9));
    for (const action of ["hit", "stand", "double"] as const) {
      expect(BJ_RACE.judge(question, action)).toEqual(
        action === question.answer ? { correct: true, points: 100 } : { correct: false, points: 0 },
      );
    }
  });

  it("reveals the basic-strategy answer with adapter labels", () => {
    const question = BJ_RACE.createQuestion(2, mulberry32(11));
    expect(BJ_RACE.reveal(question)).toEqual({
      answer: question.answer,
      label: `Basic strategy: ${question.answer}`,
    });
    expect(BJ_ADAPTER.correctLabel(question)).toBe(question.answer);
    expect(BJ_ADAPTER.answerLabel(question.answer)).toBe(question.answer);
    expect(BJ_ADAPTER.prompt(question)).toContain(`(${handValue(question.cards).total})`);
  });

  it("offers double only when the question allows it", () => {
    const question = BJ_RACE.createQuestion(4, mulberry32(5));
    const withoutDouble = BJ_ADAPTER.choices?.({ ...question, canDouble: false }) ?? [];
    const withDouble = BJ_ADAPTER.choices?.({ ...question, canDouble: true }) ?? [];
    expect(withoutDouble.map((choice) => choice.value)).toEqual(["hit", "stand"]);
    expect(withDouble.map((choice) => choice.value)).toEqual(["hit", "stand", "double"]);
  });

  it("builds the same question from the same seeded random", () => {
    expect(BJ_RACE.createQuestion(1, mulberry32(42))).toEqual(
      BJ_RACE.createQuestion(1, mulberry32(42)),
    );
  });
});
