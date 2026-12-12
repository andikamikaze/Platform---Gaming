import { describe, expect, it } from "vitest";
import { RaceRoom, type RaceAction, type RaceState } from "../../core/rooms/race-room";
import { createTestRoomPair } from "../../core/rooms/testing-room";
import { mulberry32, type MathQuestion } from "./logic";
import { MATH_ADAPTER, MATH_RACE } from "./online";

describe("math-challenge race", () => {
  it("judges the correct option", () => {
    const question = MATH_RACE.createQuestion(1, () => 0.4);
    expect(MATH_RACE.judge(question, question.answer)).toEqual({ correct: true, points: 100 });
    const wrong = question.options.find((value) => value !== question.answer) ?? question.answer + 1;
    expect(MATH_RACE.judge(question, wrong)).toEqual({ correct: false, points: 0 });
  });

  it("renders four choices and the answer label", () => {
    const question = MATH_RACE.createQuestion(3, () => 0.7);
    const choices = MATH_ADAPTER.choices?.(question) ?? [];
    expect(choices).toHaveLength(4);
    expect(choices.map((choice) => choice.value)).toEqual(question.options);
    expect(MATH_ADAPTER.correctLabel(question)).toBe(String(question.answer));
    expect(MATH_RACE.reveal(question)?.answer).toBe(question.answer);
  });

  it("reveals on the host clock when the answer window times out", () => {
    const pair = createTestRoomPair<RaceState<MathQuestion, number>, RaceAction<number>>({
      gameId: "math-challenge",
    });
    const options = { ...MATH_RACE, rounds: 2, random: mulberry32(7), onChange: () => {} };
    const host = new RaceRoom<MathQuestion, number>(pair.host, options);
    const guest = new RaceRoom<MathQuestion, number>(pair.guest, options);
    host.start();
    const question = host.state.question;
    if (!question) throw new Error("host did not open a question");

    guest.submit(question.answer);
    host.tick(Date.now() + MATH_RACE.timeLimitMs + 1);

    expect(host.state.phase).toBe("reveal");
    expect(host.state.answers[0]?.points).toBe(100);
    expect(host.state.scores).toEqual([0, 100, 0, 0]);
    expect(guest.state.phase).toBe("reveal");
    expect(guest.state.scores).toEqual(host.state.scores);
  });
});
