import { describe, expect, it } from "vitest";
import { evaluate, mulberry32 } from "./logic";
import { SLOT_ADAPTER, SLOT_RACE } from "./online";

function sequence(values: readonly number[]): () => number {
  let index = 0;
  return () => values[index++] ?? 0;
}

describe("slot-machine race", () => {
  it("judges the win/lose prediction", () => {
    const question = SLOT_RACE.createQuestion(1, () => 0.42);
    expect(SLOT_RACE.judge(question, question.win)).toEqual({ correct: true, points: 100 });
    expect(SLOT_RACE.judge(question, !question.win)).toEqual({ correct: false, points: 0 });
    expect(SLOT_RACE.reveal(question)?.answer).toBe(question.win);
    expect(SLOT_ADAPTER.choices?.(question)).toHaveLength(2);
  });

  it("keeps seeded spins deterministic and consistent with the paytable", () => {
    for (const seed of [1, 7, 2026]) {
      const a = SLOT_RACE.createQuestion(1, mulberry32(seed));
      const b = SLOT_RACE.createQuestion(1, mulberry32(seed));
      expect(a).toEqual(b);
      expect(a.symbols).toHaveLength(3);
      expect(a.payout).toBe(evaluate(a.symbols, 10));
      expect(a.win).toBe(a.payout > 0);
    }
  });

  it("labels a winning and a losing reveal", () => {
    const win = SLOT_RACE.createQuestion(1, () => 0);
    expect(win.win).toBe(true);
    expect(SLOT_RACE.reveal(win)).toEqual({
      answer: true,
      label: `${win.symbols.join(" | ")} \u2192 menang ${win.payout}`,
    });
    expect(SLOT_ADAPTER.correctLabel(win)).toBe("menang");
    expect(SLOT_ADAPTER.answerLabel(true)).toBe("menang");

    const lose = SLOT_RACE.createQuestion(1, sequence([0.3, 0.5, 0.5]));
    expect(lose.win).toBe(false);
    expect(lose.payout).toBe(0);
    expect(SLOT_RACE.reveal(lose)).toEqual({
      answer: false,
      label: `${lose.symbols.join(" | ")} \u2192 kalah`,
    });
    expect(SLOT_ADAPTER.correctLabel(lose)).toBe("kalah");
    expect(SLOT_ADAPTER.answerLabel(false)).toBe("kalah");
  });
});
