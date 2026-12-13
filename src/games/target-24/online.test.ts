import { describe, expect, it } from "vitest";
import { TARGET24_ADAPTER, TARGET24_RACE } from "./online";

describe("target-24 race", () => {
  it("offers four expressions including the correct one", () => {
    const question = TARGET24_RACE.createQuestion(1, () => 0.4);
    expect(question.options).toHaveLength(4);
    expect(question.options).toContain(question.answer);
    expect(TARGET24_RACE.judge(question, question.answer)).toEqual({ correct: true, points: 150 });
    expect(TARGET24_ADAPTER.choices?.(question)).toHaveLength(4);
  });

  it("gives zero points to every non-winning or invalid expression", () => {
    const question = TARGET24_RACE.createQuestion(4, () => 0.6);
    for (const option of question.options.filter((value) => value !== question.answer)) {
      expect(TARGET24_RACE.judge(question, option)).toEqual({ correct: false, points: 0 });
    }
    expect(TARGET24_RACE.judge(question, "2 + 2")).toEqual({ correct: false, points: 0 });
    expect(TARGET24_RACE.judge(question, "(((")).toEqual({ correct: false, points: 0 });
    expect(TARGET24_RACE.judge(question, "")).toEqual({ correct: false, points: 0 });
  });

  it("reveals the winning expression with its value", () => {
    const question = TARGET24_RACE.createQuestion(2, () => 0.2);
    expect(TARGET24_RACE.reveal(question)).toEqual({
      answer: question.answer,
      label: `${question.answer} = 24`,
    });
  });
});
