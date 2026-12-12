import { describe, expect, it } from "vitest";
import { WORD_GUESS_ADAPTER, WORD_GUESS_RACE } from "./online";

describe("word-guess race", () => {
  it("judges the hidden word and exposes a text field", () => {
    const question = WORD_GUESS_RACE.createQuestion(1, () => 0.2);
    expect(WORD_GUESS_RACE.judge(question, question.word)).toEqual({ correct: true, points: 100 });
    expect(WORD_GUESS_RACE.judge(question, "ZZZZ")).toEqual({ correct: false, points: 0 });
    expect(WORD_GUESS_ADAPTER.text?.(question)?.maxLength).toBe(question.word.length + 1);
    expect(WORD_GUESS_RACE.reveal(question)?.answer).toBe(question.word);
  });

  it("judges case-insensitively after trimming and rejects near misses", () => {
    const question = WORD_GUESS_RACE.createQuestion(2, () => 0.4);
    const messy = `  ${question.word.toLowerCase()}  `;
    expect(WORD_GUESS_RACE.judge(question, messy)).toEqual({ correct: true, points: 100 });
    expect(WORD_GUESS_RACE.judge(question, `${question.word}X`)).toEqual({
      correct: false,
      points: 0,
    });
    expect(WORD_GUESS_RACE.judge(question, "   ")).toEqual({ correct: false, points: 0 });
  });

  it("reveals the word with its hint and renders the adapter labels", () => {
    const question = WORD_GUESS_RACE.createQuestion(3, () => 0.5);
    expect(WORD_GUESS_RACE.reveal(question)).toEqual({
      answer: question.word,
      label: `${question.word} \u2014 ${question.hint}`,
    });
    expect(WORD_GUESS_ADAPTER.prompt(question)).toContain(String(question.word.length));
    expect(WORD_GUESS_ADAPTER.prompt(question)).toContain(question.category);
    expect(WORD_GUESS_ADAPTER.meta?.(question)).toBe(question.hint);
    expect(WORD_GUESS_ADAPTER.answerLabel("moon")).toBe("MOON");
    expect(WORD_GUESS_ADAPTER.correctLabel(question)).toBe(question.word);
    const text = WORD_GUESS_ADAPTER.text?.(question);
    expect(text?.allowed?.test("a")).toBe(true);
    expect(text?.allowed?.test("1")).toBe(false);
  });
});
