import { describe, expect, it } from "vitest";
import { makeRng } from "./logic";
import { PATTERN_ADAPTER, PATTERN_RACE } from "./online";

describe("pattern-party race", () => {
  it("judges the answer tile and renders three options", () => {
    const question = PATTERN_RACE.createQuestion(1, () => 0.3);
    expect(question.options).toHaveLength(3);
    expect(PATTERN_RACE.judge(question, question.answerIdx)).toEqual({ correct: true, points: 100 });
    expect(PATTERN_RACE.judge(question, (question.answerIdx + 1) % 3)).toEqual({
      correct: false,
      points: 0,
    });
    expect(PATTERN_ADAPTER.choices?.(question)).toHaveLength(3);
  });

  it("reveals the answer tile and rejects out-of-range option indexes", () => {
    const question = PATTERN_RACE.createQuestion(2, makeRng(7));
    const answerTile = question.options[question.answerIdx];
    if (!answerTile) throw new Error("question has no answer tile");

    expect(PATTERN_RACE.reveal(question)).toEqual({
      answer: question.answerIdx,
      label: `${answerTile.color} ${answerTile.shape}`,
    });
    expect(PATTERN_ADAPTER.correctLabel(question)).toBe(`#${question.answerIdx + 1}`);
    expect(PATTERN_ADAPTER.answerLabel(question.answerIdx)).toBe(`#${question.answerIdx + 1}`);

    expect(PATTERN_RACE.judge(question, question.options.length)).toEqual({
      correct: false,
      points: 0,
    });
    expect(PATTERN_RACE.judge(question, -1)).toEqual({ correct: false, points: 0 });
  });

  it("generates the same question from the same random sequence", () => {
    expect(PATTERN_RACE.createQuestion(1, makeRng(42))).toEqual(
      PATTERN_RACE.createQuestion(1, makeRng(42)),
    );
  });
});
