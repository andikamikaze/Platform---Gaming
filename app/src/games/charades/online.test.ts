import { describe, expect, it } from "vitest";
import { MAX_TYPED, categoryLabel, createSeededRandom } from "./logic";
import {
  CHARADES_ADAPTER,
  CHARADES_RACE,
  CHARADES_RACE_ROUNDS,
  CHARADES_RACE_TIME_MS,
} from "./online";

describe("charades online race", () => {
  it("builds the same seeded riddle for the same host seed", () => {
    const first = CHARADES_RACE.createQuestion(1, createSeededRandom(2026));
    const second = CHARADES_RACE.createQuestion(1, createSeededRandom(2026));
    expect(first).toEqual(second);
    expect(first.clues.length).toBeGreaterThan(0);
    expect(CHARADES_RACE.rounds).toBe(CHARADES_RACE_ROUNDS);
    expect(CHARADES_RACE.timeLimitMs).toBe(CHARADES_RACE_TIME_MS);
  });

  it("judges answers with the campaign normalization and rejects empty input", () => {
    const question = CHARADES_RACE.createQuestion(2, createSeededRandom(7));
    expect(CHARADES_RACE.judge(question, question.word.w)).toEqual({ correct: true, points: 100 });
    expect(CHARADES_RACE.judge(question, ` ${question.word.w.toLowerCase()}! `)).toEqual({
      correct: true,
      points: 100,
    });
    expect(CHARADES_RACE.judge(question, "zzzz")).toEqual({ correct: false, points: 0 });
    expect(CHARADES_RACE.judge(question, "   ")).toBeNull();
  });

  it("reveals the word with its first clue and renders the adapter labels", () => {
    const question = CHARADES_RACE.createQuestion(3, createSeededRandom(11));
    const clue = question.clues[0] ?? "";
    expect(CHARADES_RACE.reveal(question)).toEqual({
      answer: question.word.w,
      label: clue ? `${question.word.w} \u2014 ${clue}` : question.word.w,
    });
    expect(CHARADES_ADAPTER.prompt(question)).toBe(question.clues.join(" "));
    expect(CHARADES_ADAPTER.meta?.(question)).toBe(categoryLabel(question.word.cat).toUpperCase());
    expect(CHARADES_ADAPTER.answerLabel("moon")).toBe("MOON");
    expect(CHARADES_ADAPTER.correctLabel(question)).toBe(question.word.w);
    const text = CHARADES_ADAPTER.text?.(question);
    expect(text?.maxLength).toBe(MAX_TYPED);
    expect(text?.allowed?.test("a")).toBe(true);
    expect(text?.allowed?.test("1")).toBe(false);
  });
});
