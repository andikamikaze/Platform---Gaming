import { describe, expect, it } from "vitest";
import { makeRng, SEGMENTS } from "./logic";
import { WHEEL_ADAPTER, WHEEL_RACE } from "./online";

describe("lucky-wheel race", () => {
  it("offers four segments including the landing one", () => {
    const question = WHEEL_RACE.createQuestion(1, () => 0.3);
    expect(question.options).toHaveLength(4);
    expect(question.options).toContain(question.index);
    expect(WHEEL_RACE.judge(question, question.index)).toEqual({ correct: true, points: 100 });
    expect(WHEEL_RACE.judge(question, (question.index + 1) % SEGMENTS.length)).toEqual({
      correct: false,
      points: 0,
    });
    expect(WHEEL_ADAPTER.choices?.(question)).toHaveLength(4);
  });

  it("keeps four unique in-range options across many seeded rounds", () => {
    const random = makeRng(7);
    for (let round = 1; round <= 40; round += 1) {
      const question = WHEEL_RACE.createQuestion(round, random);
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.options).toContain(question.index);
      for (const option of question.options) {
        expect(option).toBeGreaterThanOrEqual(0);
        expect(option).toBeLessThan(SEGMENTS.length);
      }
    }
  });

  it("reveals the landed segment and labels out-of-range answers", () => {
    const question = WHEEL_RACE.createQuestion(1, makeRng(11));
    const segment = SEGMENTS[question.index];
    if (!segment) throw new Error(`Unknown wheel segment ${question.index}`);

    expect(WHEEL_RACE.reveal(question)).toEqual({ answer: question.index, label: segment.label });
    expect(WHEEL_ADAPTER.answerLabel(question.index)).toBe(segment.label);
    expect(WHEEL_ADAPTER.correctLabel(question)).toBe(segment.label);

    const unknown = SEGMENTS.length;
    expect(WHEEL_ADAPTER.answerLabel(unknown)).toBe(`#${unknown}`);
    expect(WHEEL_ADAPTER.correctLabel({ index: unknown, options: [] })).toBe("?");
  });
});
