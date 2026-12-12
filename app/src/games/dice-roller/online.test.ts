import { describe, expect, it } from "vitest";
import { createSeededRandom } from "./logic";
import { DICE_ADAPTER, DICE_RACE, type DiceQuestion } from "./online";

describe("dice-roller race", () => {
  it("judges the parity of the hidden roll", () => {
    const question = DICE_RACE.createQuestion(1, () => 0.42);
    const parity = question.sum % 2 === 0 ? "even" : "odd";
    expect(DICE_RACE.judge(question, parity)).toEqual({ correct: true, points: 100 });
    expect(DICE_RACE.judge(question, parity === "even" ? "odd" : "even")).toEqual({
      correct: false,
      points: 0,
    });
    expect(DICE_RACE.reveal(question)?.answer).toBe(parity);
    expect(DICE_ADAPTER.choices?.(question)).toHaveLength(2);
  });

  it("rolls two dice from the injected random and keeps the sum consistent", () => {
    const question = DICE_RACE.createQuestion(1, createSeededRandom(2026));
    expect(question.dice).toHaveLength(2);
    for (const die of question.dice) {
      expect(die).toBeGreaterThanOrEqual(1);
      expect(die).toBeLessThanOrEqual(6);
    }
    expect(question.sum).toBe(question.dice.reduce((total, value) => total + value, 0));
  });

  it("judges even and odd sums and reveals the matching label", () => {
    const even: DiceQuestion = { dice: [2, 4], sum: 6 };
    const odd: DiceQuestion = { dice: [1, 2], sum: 3 };

    expect(DICE_RACE.judge(even, "even")).toEqual({ correct: true, points: 100 });
    expect(DICE_RACE.judge(even, "odd")).toEqual({ correct: false, points: 0 });
    expect(DICE_RACE.judge(odd, "odd")).toEqual({ correct: true, points: 100 });
    expect(DICE_RACE.judge(odd, "even")).toEqual({ correct: false, points: 0 });

    expect(DICE_RACE.reveal(even)).toEqual({ answer: "even", label: "2 + 4 = 6 (even)" });
    expect(DICE_RACE.reveal(odd)).toEqual({ answer: "odd", label: "1 + 2 = 3 (odd)" });

    expect(DICE_ADAPTER.correctLabel(even)).toBe("even");
    expect(DICE_ADAPTER.correctLabel(odd)).toBe("odd");
    expect(DICE_ADAPTER.answerLabel("odd")).toBe("odd");
  });
});
