import { describe, expect, it } from "vitest";
import { COIN_ADAPTER, COIN_RACE } from "./online";

describe("coin-flip race", () => {
  it("judges the flipped face", () => {
    const question = COIN_RACE.createQuestion(1, () => 0.2);
    expect(question.result).toBe("heads");
    expect(COIN_RACE.judge(question, "heads")).toEqual({ correct: true, points: 100 });
    expect(COIN_RACE.judge(question, "tails")).toEqual({ correct: false, points: 0 });
    expect(COIN_RACE.reveal(question)?.answer).toBe("heads");
    expect(COIN_ADAPTER.choices?.(question)).toHaveLength(2);
  });

  it("splits heads and tails at the 0.5 draw boundary", () => {
    expect(COIN_RACE.createQuestion(1, () => 0).result).toBe("heads");
    expect(COIN_RACE.createQuestion(1, () => 0.499).result).toBe("heads");
    expect(COIN_RACE.createQuestion(1, () => 0.5).result).toBe("tails");
    expect(COIN_RACE.createQuestion(1, () => 0.999).result).toBe("tails");
  });

  it("scores both faces and reveals the flipped result", () => {
    const question = COIN_RACE.createQuestion(1, () => 0.9);
    expect(question.result).toBe("tails");

    expect(COIN_RACE.judge(question, "tails")).toEqual({ correct: true, points: 100 });
    expect(COIN_RACE.judge(question, "heads")).toEqual({ correct: false, points: 0 });
    expect(COIN_RACE.reveal(question)).toEqual({ answer: "tails", label: "Koin: tails" });

    expect(COIN_ADAPTER.choices?.(question)?.map((choice) => choice.value)).toEqual([
      "heads",
      "tails",
    ]);
    expect(COIN_ADAPTER.answerLabel("tails")).toBe("tails");
    expect(COIN_ADAPTER.correctLabel(question)).toBe("tails");
  });
});
