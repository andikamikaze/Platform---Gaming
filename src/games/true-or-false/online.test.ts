import { describe, expect, it } from "vitest";
import { QUESTION_BANK } from "./levels";
import { TF_RACE } from "./online";

const question = TF_RACE.createQuestion(1, () => 0.2);

describe("true-or-false race definition", () => {
  it("deals a deterministic question from the bank", () => {
    expect(TF_RACE.createQuestion(1, () => 0.2)).toBe(question);
    expect(QUESTION_BANK).toContain(question);
    expect(TF_RACE.rounds).toBe(10);
    expect(TF_RACE.timeLimitMs).toBe(15000);
  });

  it("scores the correct true/false answer at 100 points", () => {
    expect(TF_RACE.judge(question, question.a)).toEqual({ correct: true, points: 100 });
  });

  it("scores the wrong answer at zero points", () => {
    expect(TF_RACE.judge(question, !question.a)).toEqual({ correct: false, points: 0 });
  });

  it("reveals the truth value with the explanation as label", () => {
    expect(TF_RACE.reveal(question)).toEqual({ answer: question.a, label: question.w });
  });
});
