import { describe, expect, it } from "vitest";
import { BALLOON_ADAPTER, BALLOON_RACE } from "./online";

describe("balloon-pop race", () => {
  it("counts only target-colour balloons", () => {
    const question = BALLOON_RACE.createQuestion(1, () => 0.3);
    const expected = question.items.filter((item) => item.color === question.target).length;
    expect(question.correct).toBe(expected);
    expect(question.options).toContain(expected);
    expect(BALLOON_RACE.judge(question, expected)).toEqual({ correct: true, points: 100 });
    expect(BALLOON_ADAPTER.choices?.(question)).toHaveLength(question.options.length);
  });

  it("scores a wrong count as zero and reveals the target count", () => {
    const question = BALLOON_RACE.createQuestion(1, () => 0.3);
    const wrong =
      question.options.find((option) => option !== question.correct) ?? question.correct + 1;
    expect(BALLOON_RACE.judge(question, wrong)).toEqual({ correct: false, points: 0 });
    expect(BALLOON_RACE.reveal(question)).toEqual({
      answer: question.correct,
      label: `${question.correct} balon ${question.target}`,
    });
    expect(BALLOON_ADAPTER.correctLabel(question)).toBe(String(question.correct));
    expect(BALLOON_ADAPTER.answerLabel(question.correct)).toBe(String(question.correct));
  });

  it("offers unique non-negative options that include the answer", () => {
    for (const round of [1, 2, 5, 10]) {
      const question = BALLOON_RACE.createQuestion(round, () => 0);
      expect(new Set(question.options).size).toBe(question.options.length);
      expect(question.options).toContain(question.correct);
      expect(question.options.every((option) => option >= 0)).toBe(true);
      expect(question.options.length).toBeGreaterThan(1);
      expect(question.options.length).toBeLessThanOrEqual(4);
    }
  });
});
