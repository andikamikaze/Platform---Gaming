import { describe, expect, it } from "vitest";
import { canMake, DICT, MIN_LEN, rng } from "./logic";
import { BUILDER_ADAPTER, BUILDER_RACE } from "./online";

function fits(letters: string, word: string): boolean {
  const pool = letters.split("");
  for (const char of word) {
    const index = pool.indexOf(char);
    if (index < 0) return false;
    pool.splice(index, 1);
  }
  return true;
}

describe("word-builder race", () => {
  it("accepts a dictionary word made from the rack", () => {
    const question = BUILDER_RACE.createQuestion(1, () => 0.2);
    const word = DICT.find((entry) => entry.length >= MIN_LEN && fits(question.letters, entry));
    expect(word).toBeDefined();
    if (!word) return;
    expect(BUILDER_RACE.judge(question, word)).toEqual({
      correct: true,
      points: word.length * 10,
    });
    expect(BUILDER_RACE.judge(question, "ZZZZ")).toEqual({ correct: false, points: 0 });
    expect(BUILDER_ADAPTER.text?.(question)?.maxLength).toBe(question.letters.length);
  });

  it("normalises case and surrounding spaces before judging", () => {
    const question = BUILDER_RACE.createQuestion(1, () => 0.2);
    const word = DICT.find((entry) => entry.length >= MIN_LEN && canMake(entry, question.letters));
    expect(word).toBeDefined();
    if (!word) return;
    expect(BUILDER_RACE.judge(question, ` ${word.toLowerCase()} `)).toEqual({
      correct: true,
      points: word.length * 10,
    });
  });

  it("rejects short words, out-of-rack words and empty answers", () => {
    const question = BUILDER_RACE.createQuestion(1, () => 0.2);
    const outside = DICT.find(
      (entry) => entry.length >= MIN_LEN && !canMake(entry, question.letters),
    );
    expect(outside).toBeDefined();
    if (outside) {
      expect(BUILDER_RACE.judge(question, outside)).toEqual({ correct: false, points: 0 });
    }
    expect(BUILDER_RACE.judge(question, "AA")).toEqual({ correct: false, points: 0 });
    expect(BUILDER_RACE.judge(question, "")).toEqual({ correct: false, points: 0 });
  });

  it("reveals a sample word that can be built from the rack", () => {
    const question = BUILDER_RACE.createQuestion(1, () => 0.2);
    const reveal = BUILDER_RACE.reveal(question);
    expect(reveal).not.toBeNull();
    if (!reveal) return;
    expect(DICT).toContain(reveal.answer);
    expect(canMake(reveal.answer, question.letters)).toBe(true);
    expect(reveal.label).toBe(`Contoh: ${reveal.answer}`);
  });

  it("generates the same question for the same random sequence", () => {
    const first = BUILDER_RACE.createQuestion(3, rng(7));
    const second = BUILDER_RACE.createQuestion(3, rng(7));
    expect(first).toEqual(second);
    expect(BUILDER_RACE.createQuestion(4, rng(7))).not.toEqual(first);
  });
});
