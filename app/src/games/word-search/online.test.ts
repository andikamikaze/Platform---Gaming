import { describe, expect, it } from "vitest";
import { SEARCH_ADAPTER, SEARCH_RACE } from "./online";

describe("word-search race", () => {
  it("accepts any word from the grid", () => {
    const question = SEARCH_RACE.createQuestion(1, () => 0.2);
    const word = question.words[0]?.word ?? "";
    expect(word).not.toBe("");
    expect(SEARCH_RACE.judge(question, word.toLowerCase())).toEqual({
      correct: true,
      points: 100,
    });
    expect(SEARCH_RACE.judge(question, "ZZZZ")).toEqual({ correct: false, points: 0 });
    expect(SEARCH_ADAPTER.text?.(question)?.maxLength).toBe(12);
    expect(SEARCH_ADAPTER.prompt(question).split("\n")).toHaveLength(10);
  });

  it("judges case-insensitively and ignores surrounding whitespace", () => {
    const question = SEARCH_RACE.createQuestion(3, () => 0.55);
    const word = question.words[1]?.word ?? "";
    expect(word).not.toBe("");
    expect(SEARCH_RACE.judge(question, `  ${word.toLowerCase()}  `)).toEqual({
      correct: true,
      points: 100,
    });
  });

  it("rejects words that are not on the board", () => {
    const question = SEARCH_RACE.createQuestion(2, () => 0.4);
    expect(SEARCH_RACE.judge(question, "NOTAWORD")).toEqual({ correct: false, points: 0 });
    expect(SEARCH_RACE.judge(question, "")).toEqual({ correct: false, points: 0 });
  });

  it("reveals the first word and labels every word", () => {
    const question = SEARCH_RACE.createQuestion(5, () => 0.7);
    expect(SEARCH_RACE.reveal(question)).toEqual({
      answer: question.words[0]?.word,
      label: question.words.map((entry) => entry.word).join(", "),
    });
    expect(SEARCH_ADAPTER.correctLabel(question)).toBe(question.words[0]?.word);
  });

  it("creates the same question for the same random sequence", () => {
    expect(SEARCH_RACE.createQuestion(4, () => 0.31)).toEqual(
      SEARCH_RACE.createQuestion(4, () => 0.31),
    );
  });
});
