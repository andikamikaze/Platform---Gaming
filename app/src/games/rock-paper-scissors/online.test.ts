import { describe, expect, it } from "vitest";
import { RPS_ADAPTER, RPS_RACE } from "./online";

const answers = (first: "rock" | "paper" | "scissors", second: "rock" | "paper" | "scissors") => [
  { seat: 0, answer: first, at: 1 },
  { seat: 1, answer: second, at: 2 },
];

describe("rock-paper-scissors race", () => {
  it("scores a win, a loss and a draw", () => {
    const win = RPS_RACE.judgeRound?.({ round: 1 }, answers("rock", "scissors"));
    expect(win).toEqual([
      { seat: 0, correct: true, points: 3 },
      { seat: 1, correct: false, points: 0 },
    ]);
    const loss = RPS_RACE.judgeRound?.({ round: 1 }, answers("scissors", "rock"));
    expect(loss).toEqual([
      { seat: 0, correct: false, points: 0 },
      { seat: 1, correct: true, points: 3 },
    ]);
    const draw = RPS_RACE.judgeRound?.({ round: 1 }, answers("paper", "paper"));
    expect(draw).toEqual([
      { seat: 0, correct: true, points: 1 },
      { seat: 1, correct: true, points: 1 },
    ]);
  });

  it("renders three choices", () => {
    expect(RPS_ADAPTER.choices?.({ round: 1 })).toHaveLength(3);
  });
});
