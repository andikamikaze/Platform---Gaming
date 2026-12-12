import { describe, expect, it } from "vitest";
import { rng } from "./logic";
import { SCRAMBLE_ADAPTER, SCRAMBLE_RACE } from "./online";

describe("word-scramble race", () => {
  it("accepts the answer case-insensitively and exposes a text field", () => {
    const question = SCRAMBLE_RACE.createQuestion(1, () => 0.2);
    expect(SCRAMBLE_RACE.judge(question, question.word.toLowerCase())).toEqual({
      correct: true,
      points: 100,
    });
    expect(SCRAMBLE_RACE.judge(question, "ZZZZ")).toEqual({ correct: false, points: 0 });
    const text = SCRAMBLE_ADAPTER.text?.(question);
    expect(text?.maxLength).toBeGreaterThanOrEqual(question.word.length);
    expect(SCRAMBLE_RACE.reveal(question)?.answer).toBe(question.word);
  });

  it("normalises punctuation and spacing before judging", () => {
    const question = SCRAMBLE_RACE.createQuestion(1, () => 0.2);
    const messy = ` ${question.word.toLowerCase()}! `;
    expect(SCRAMBLE_RACE.judge(question, messy)).toEqual({ correct: true, points: 100 });
    expect(SCRAMBLE_RACE.judge(question, "")).toEqual({ correct: false, points: 0 });
    expect(SCRAMBLE_RACE.judge(question, "1234")).toEqual({ correct: false, points: 0 });
  });

  it("reveals the word with its clue and generates deterministic questions", () => {
    const first = SCRAMBLE_RACE.createQuestion(1, rng(7));
    const again = SCRAMBLE_RACE.createQuestion(1, rng(7));
    expect(again).toEqual(first);
    expect(SCRAMBLE_RACE.reveal(first)).toEqual({
      answer: first.word,
      label: `${first.word} \u2014 ${first.clue}`,
    });
    const nextRound = SCRAMBLE_RACE.createQuestion(2, rng(7));
    expect(nextRound).toEqual(SCRAMBLE_RACE.createQuestion(2, rng(7)));
  });

  it("restricts the text field to letters", () => {
    const question = SCRAMBLE_RACE.createQuestion(1, () => 0.2);
    const allowed = SCRAMBLE_ADAPTER.text?.(question)?.allowed;
    expect(allowed?.test("A")).toBe(true);
    expect(allowed?.test("z")).toBe(true);
    expect(allowed?.test("1")).toBe(false);
  });
});
