import { describe, expect, it } from "vitest";
import type { WordleLevelData } from "./levels";
import { WORDLE_ADAPTER, WORDLE_RACE } from "./online";

const APPLE: WordleLevelData = { answer: "APPLE", clue: "Buah renyah", tries: 6 };
const HAPPY: WordleLevelData = { answer: "HAPPY", clue: "Perasaan senang", tries: 6 };

describe("wordle race", () => {
  it("judges the five-letter answer", () => {
    const question = WORDLE_RACE.createQuestion(1, () => 0.2);
    expect(WORDLE_RACE.judge(question, question.answer.toLowerCase())).toEqual({
      correct: true,
      points: 100,
    });
    expect(WORDLE_RACE.judge(question, "ZZZZZ")).toEqual({ correct: false, points: 0 });
    expect(WORDLE_ADAPTER.text?.(question)?.maxLength).toBe(5);
  });

  it("rejects an empty guess", () => {
    expect(WORDLE_RACE.judge(APPLE, "")).toBeNull();
    expect(WORDLE_RACE.judge(APPLE, "   ")).toBeNull();
    expect(WORDLE_RACE.judge(APPLE, "12345")).toBeNull();
  });

  it("judges an invalid word as incorrect without points", () => {
    expect(WORDLE_RACE.judge(APPLE, "ZZZZZ")).toEqual({ correct: false, points: 0 });
    expect(WORDLE_RACE.judge(APPLE, "APPL")).toEqual({ correct: false, points: 0 });
  });

  it("handles repeated letters without accepting a reordered guess", () => {
    expect(WORDLE_RACE.judge(APPLE, "APPLE")).toEqual({ correct: true, points: 100 });
    expect(WORDLE_RACE.judge(APPLE, "PAPLE")).toEqual({ correct: false, points: 0 });
    expect(WORDLE_RACE.judge(HAPPY, "HAPPY")).toEqual({ correct: true, points: 100 });
    expect(WORDLE_RACE.judge(HAPPY, "HAPY")).toEqual({ correct: false, points: 0 });
  });

  it("reveals the answer together with the clue", () => {
    expect(WORDLE_RACE.reveal(APPLE)).toEqual({ answer: "APPLE", label: "APPLE \u2014 Buah renyah" });
    expect(WORDLE_RACE.reveal(HAPPY)?.answer).toBe("HAPPY");
  });
});
