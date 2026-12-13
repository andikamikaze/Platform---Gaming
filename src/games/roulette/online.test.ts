import { describe, expect, it } from "vitest";
import { pocketColor } from "./logic";
import { ROULETTE_ADAPTER, ROULETTE_RACE } from "./online";

describe("roulette race", () => {
  it("pays green more than a normal colour", () => {
    const zero = ROULETTE_RACE.createQuestion(1, () => 0);
    expect(zero.pocket).toBe(0);
    expect(ROULETTE_RACE.judge(zero, "green")).toEqual({ correct: true, points: 500 });
    expect(ROULETTE_RACE.judge(zero, "red")).toEqual({ correct: false, points: 0 });

    const other = ROULETTE_RACE.createQuestion(1, () => 0.1);
    const color = pocketColor(other.pocket);
    expect(ROULETTE_RACE.judge(other, color)).toEqual({ correct: true, points: 100 });
    expect(ROULETTE_ADAPTER.choices?.(other)).toHaveLength(3);
  });

  it("pays black like red and reveals the winning colour", () => {
    const black = ROULETTE_RACE.createQuestion(1, () => 0.06);
    expect(black.pocket).toBe(2);
    expect(ROULETTE_RACE.judge(black, "black")).toEqual({ correct: true, points: 100 });
    expect(ROULETTE_RACE.judge(black, "red")).toEqual({ correct: false, points: 0 });
    expect(ROULETTE_RACE.reveal(black)).toEqual({
      answer: "black",
      label: "Pocket 2 (black)",
    });
    expect(ROULETTE_ADAPTER.correctLabel(black)).toBe("black");

    const zero = ROULETTE_RACE.createQuestion(1, () => 0);
    expect(ROULETTE_RACE.judge(zero, "black")).toEqual({ correct: false, points: 0 });
    expect(ROULETTE_RACE.reveal(zero)).toEqual({ answer: "green", label: "Pocket 0 (green)" });
    expect(ROULETTE_ADAPTER.correctLabel(zero)).toBe("green");
  });
});
