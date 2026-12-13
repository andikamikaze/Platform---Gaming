import { describe, expect, it } from "vitest";
import { EMOJI_ADAPTER, EMOJI_RACE } from "./online";

describe("emoji-guess race", () => {
  it("judges the right option and renders the card choices", () => {
    const question = EMOJI_RACE.createQuestion(2, () => 0.5);
    expect(EMOJI_RACE.judge(question, question.answer)).toEqual({ correct: true, points: 100 });
    expect(EMOJI_ADAPTER.choices?.(question)).toHaveLength(question.options.length);
    expect(EMOJI_ADAPTER.prompt(question)).toContain(question.pics[0]);
    expect(EMOJI_RACE.reveal(question)?.answer).toBe(question.answer);
  });

  it("judges guesses case-insensitively and ignores punctuation", () => {
    const question = EMOJI_RACE.createQuestion(4, () => 0.75);
    expect(EMOJI_RACE.judge(question, question.answer.toUpperCase())).toEqual({
      correct: true,
      points: 100,
    });
    expect(EMOJI_RACE.judge(question, `  ${question.answer.toUpperCase()}!!  `)).toEqual({
      correct: true,
      points: 100,
    });
    expect(EMOJI_RACE.judge(question, `${question.answer}x`)).toEqual({
      correct: false,
      points: 0,
    });
  });

  it("rejects empty answers instead of scoring them", () => {
    const question = EMOJI_RACE.createQuestion(5, () => 0.1);
    expect(EMOJI_RACE.judge(question, "")).toBeNull();
    expect(EMOJI_RACE.judge(question, "   ")).toBeNull();
    expect(EMOJI_RACE.judge(question, "!!!")).toBeNull();
  });

  it("reveals the answer with its explanation", () => {
    const question = EMOJI_RACE.createQuestion(6, () => 0.9);
    expect(EMOJI_RACE.reveal(question)).toEqual({
      answer: question.answer,
      label: question.explanation,
    });
    expect(EMOJI_ADAPTER.correctLabel(question)).toBe(question.answer);
  });
});
