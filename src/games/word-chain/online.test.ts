import { describe, expect, it } from "vitest";
import { DICTIONARY, createSeededRandom, isDictionaryWord, lastLetter, links } from "./logic";
import { CHAIN_ADAPTER, CHAIN_RACE } from "./online";

describe("word-chain race", () => {
  it("accepts a linking dictionary word and rejects a broken chain", () => {
    const question = CHAIN_RACE.createQuestion(1, () => 0.2);
    const next = DICTIONARY.find((word) => word.length >= 3 && links(question.start, word));
    expect(next).toBeDefined();
    if (!next) return;
    expect(CHAIN_RACE.judge(question, next)).toEqual({ correct: true, points: 100 });
    expect(CHAIN_RACE.judge(question, "ZZZZ")).toEqual({ correct: false, points: 0 });
    expect(CHAIN_ADAPTER.text?.(question)?.maxLength).toBe(12);
  });

  it("sanitizes the answer before judging", () => {
    const question = CHAIN_RACE.createQuestion(1, () => 0.2);
    const next = DICTIONARY.find((word) => word.length >= 3 && links(question.start, word));
    if (!next) throw new Error("no linking word");
    expect(CHAIN_RACE.judge(question, ` ${next.toLowerCase()}! `)).toEqual({
      correct: true,
      points: 100,
    });
  });

  it("rejects empty, linking non-word and broken-link answers", () => {
    const question = CHAIN_RACE.createQuestion(1, () => 0.2);
    expect(CHAIN_RACE.judge(question, "")).toEqual({ correct: false, points: 0 });
    const linkingNonWord = `${lastLetter(question.start)}ZZZ`;
    expect(isDictionaryWord(linkingNonWord)).toBe(false);
    expect(CHAIN_RACE.judge(question, linkingNonWord)).toEqual({ correct: false, points: 0 });
    const broken = DICTIONARY.find((word) => !links(question.start, word));
    if (!broken) throw new Error("no broken-link word");
    expect(CHAIN_RACE.judge(question, broken)).toEqual({ correct: false, points: 0 });
  });

  it("reveals a dictionary sample that continues the chain", () => {
    const question = CHAIN_RACE.createQuestion(1, () => 0.2);
    const reveal = CHAIN_RACE.reveal(question);
    expect(reveal).not.toBeNull();
    if (!reveal) return;
    expect(isDictionaryWord(reveal.answer)).toBe(true);
    expect(links(question.start, reveal.answer)).toBe(true);
    expect(reveal.label).toBe(`Contoh: ${question.start} \u2192 ${reveal.answer}`);
  });

  it("picks the same question for the same seeded random", () => {
    expect(CHAIN_RACE.createQuestion(4, createSeededRandom(99))).toEqual(
      CHAIN_RACE.createQuestion(4, createSeededRandom(99)),
    );
  });
});
