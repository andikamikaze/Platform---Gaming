import { describe, expect, it } from "vitest";
import { MEMORY_ADAPTER, MEMORY_RACE } from "./online";

describe("music-memory race", () => {
  it("judges the repeated sequence and hides the prompt after 3s", () => {
    const question = MEMORY_RACE.createQuestion(2, () => 0.3);
    expect(question.sequence).toHaveLength(4);
    expect(MEMORY_RACE.judge(question, question.sequence.join(""))).toEqual({
      correct: true,
      points: 100,
    });
    const wrong = question.sequence.map((value, index) => (index === 0 ? (value === 1 ? 2 : 1) : value)).join("");
    expect(MEMORY_RACE.judge(question, wrong)).toEqual({ correct: false, points: 0 });
    expect(MEMORY_ADAPTER.promptHideAfterMs?.(question)).toBe(3000);
    expect(MEMORY_ADAPTER.text?.(question)?.maxLength).toBe(question.sequence.length);
  });

  it("rejects empty, short, long and mismatched answers", () => {
    const question = { sequence: [1, 2, 3] };
    expect(MEMORY_RACE.judge(question, "")).toEqual({ correct: false, points: 0 });
    expect(MEMORY_RACE.judge(question, "12")).toEqual({ correct: false, points: 0 });
    expect(MEMORY_RACE.judge(question, "1234")).toEqual({ correct: false, points: 0 });
    expect(MEMORY_RACE.judge(question, "133")).toEqual({ correct: false, points: 0 });
  });

  it("ignores characters outside the 1-4 pad range", () => {
    const question = { sequence: [1, 2, 3] };
    expect(MEMORY_RACE.judge(question, "1x2-3")).toEqual({ correct: true, points: 100 });
    expect(MEMORY_RACE.judge(question, "10203")).toEqual({ correct: true, points: 100 });
  });

  it("reveals the full sequence as the answer and a spaced label", () => {
    expect(MEMORY_RACE.reveal({ sequence: [1, 2, 3] })).toEqual({
      answer: "123",
      label: "Urutan: 1 2 3",
    });
  });

  it("grows the sequence per round and caps it at eight pads", () => {
    expect(MEMORY_RACE.createQuestion(1, () => 0.1).sequence).toHaveLength(3);
    expect(MEMORY_RACE.createQuestion(6, () => 0.1).sequence).toHaveLength(8);
    expect(MEMORY_RACE.createQuestion(10, () => 0.1).sequence).toHaveLength(8);
  });

  it("only accepts 1-4 in the text adapter", () => {
    const question = { sequence: [1, 2, 3] };
    const text = MEMORY_ADAPTER.text?.(question);
    expect(text?.allowed?.test("1")).toBe(true);
    expect(text?.allowed?.test("4")).toBe(true);
    expect(text?.allowed?.test("0")).toBe(false);
    expect(text?.allowed?.test("5")).toBe(false);
    expect(MEMORY_ADAPTER.prompt(question)).toBe("1 2 3");
    expect(MEMORY_ADAPTER.answerLabel("123")).toBe("123");
    expect(MEMORY_ADAPTER.correctLabel(question)).toBe("123");
  });
});
