import { describe, expect, it } from "vitest";
import { CROSSWORD_ADAPTER, CROSSWORD_RACE } from "./online";

describe("crossword-mini race", () => {
  it("judges the slot answer", () => {
    const question = CROSSWORD_RACE.createQuestion(1, () => 0.2);
    expect(CROSSWORD_RACE.judge(question, question.word.toLowerCase())).toEqual({
      correct: true,
      points: 100,
    });
    expect(CROSSWORD_RACE.judge(question, "ZZZZZ")).toEqual({ correct: false, points: 0 });
    expect(CROSSWORD_ADAPTER.text?.(question)?.maxLength).toBe(question.len);
  });

  it("trims and uppercases before judging, and scores misses at zero", () => {
    const question = CROSSWORD_RACE.createQuestion(1, () => 0.2);
    expect(CROSSWORD_RACE.judge(question, `  ${question.word.toLowerCase()}  `)).toEqual({
      correct: true,
      points: 100,
    });
    expect(CROSSWORD_RACE.judge(question, "")).toEqual({ correct: false, points: 0 });
    expect(CROSSWORD_RACE.judge(question, question.word.slice(0, -1))).toEqual({
      correct: false,
      points: 0,
    });
  });

  it("reveals the word with its clue and labels answers", () => {
    const question = CROSSWORD_RACE.createQuestion(1, () => 0.2);
    expect(CROSSWORD_RACE.reveal(question)).toEqual({
      answer: question.word,
      label: `${question.word} \u2014 ${question.clue}`,
    });
    expect(CROSSWORD_ADAPTER.prompt(question)).toContain(question.clue);
    expect(CROSSWORD_ADAPTER.meta?.(question)).toBe(`Crossword mini \u00b7 #${question.n}`);
    expect(CROSSWORD_ADAPTER.answerLabel(question.word.toLowerCase())).toBe(question.word);
    expect(CROSSWORD_ADAPTER.correctLabel(question)).toBe(question.word);
  });
});
