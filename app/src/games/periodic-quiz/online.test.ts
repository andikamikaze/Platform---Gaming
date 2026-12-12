import { describe, expect, it } from "vitest";
import { createSeededRandom } from "./logic";
import { PERIODIC_ADAPTER, PERIODIC_RACE } from "./online";

describe("periodic-quiz race", () => {
  it("picks a multiple-choice question and judges it", () => {
    const question = PERIODIC_RACE.createQuestion(1, () => 0.4);
    expect(question.options).not.toBeNull();
    expect(question.options).toContain(question.answer);
    expect(PERIODIC_RACE.judge(question, question.answer)).toEqual({ correct: true, points: 100 });
    expect(PERIODIC_ADAPTER.choices?.(question)).toHaveLength(question.options?.length ?? 0);
  });

  it("scores a wrong answer zero and reveals the explanation", () => {
    const question = PERIODIC_RACE.createQuestion(1, () => 0.4);
    const wrong = question.options?.find((option) => option !== question.answer);
    if (wrong === undefined) throw new Error("question has no wrong option");
    expect(PERIODIC_RACE.judge(question, wrong)).toEqual({ correct: false, points: 0 });
    expect(PERIODIC_RACE.reveal(question)).toEqual({
      answer: question.answer,
      label: question.explanation || question.hint,
    });
  });

  it("falls back to the hint when a question has no explanation", () => {
    const question = { ...PERIODIC_RACE.createQuestion(1, () => 0.4), explanation: "" };
    expect(PERIODIC_RACE.reveal(question)).toEqual({ answer: question.answer, label: question.hint });
  });

  it("creates judgeable multiple-choice questions across rounds", () => {
    const random = createSeededRandom(2026);
    for (let round = 1; round <= 10; round += 1) {
      const question = PERIODIC_RACE.createQuestion(round, random);
      expect(question.options).not.toBeNull();
      expect(question.options).toContain(question.answer);
      expect(PERIODIC_RACE.judge(question, question.answer)).toEqual({ correct: true, points: 100 });
    }
  });
});
