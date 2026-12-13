import { describe, expect, it } from "vitest";
import {
  applyOnlineSnakes,
  createOnlineSnakesState,
  type OnlineSnakesState,
  type Seat,
} from "./online";

const zero = (): number => 0;
const seats: Seat[] = [0, 1, 2, 3];

function rollAndFinish(state: OnlineSnakesState, seat: Seat): OnlineSnakesState {
  const rolled = applyOnlineSnakes(state, seat, { type: "roll" }, zero);
  expect(rolled.error).toBeUndefined();
  const done = applyOnlineSnakes(rolled.state, seat, { type: "done" }, zero);
  expect(done.error).toBeUndefined();
  return done.state;
}

describe("snakes-and-ladders online rules", () => {
  it("seats four players at the start square", () => {
    const start = createOnlineSnakesState();
    expect(start.positions).toEqual([1, 1, 1, 1]);
    expect(start.rolls).toEqual([0, 0, 0, 0]);
    expect(start.scores).toHaveLength(4);
    expect(start.turn).toBe(0);
  });

  it("enforces turn order and rotates across all four seats", () => {
    let state = createOnlineSnakesState();
    expect(applyOnlineSnakes(state, 1, { type: "roll" }, zero).error).toBe("Bukan giliranmu.");

    for (const seat of seats) {
      expect(state.turn).toBe(seat);
      const before = state.positions;
      const rolled = applyOnlineSnakes(state, seat, { type: "roll" }, zero);
      expect(rolled.state.phase).toBe("anim");
      expect(rolled.state.turn).toBe((seat + 1) % 4);
      expect(rolled.state.rolls[seat]).toBe(1);
      expect(rolled.state.positions[seat]).toBe(2);
      for (const other of seats) {
        if (other !== seat) expect(rolled.state.positions[other]).toBe(before[other]);
      }
      state = rollAndFinish(state, seat);
      expect(state.phase).toBe("roll");
    }

    expect(state.turn).toBe(0);
    expect(state.rolls).toEqual([1, 1, 1, 1]);
  });

  it("declares a winner and scores the seat", () => {
    const start: OnlineSnakesState = {
      ...createOnlineSnakesState(),
      positions: [99, 1, 1, 1],
    };
    const rolled = applyOnlineSnakes(start, 0, { type: "roll" }, zero);
    expect(rolled.state.winner).toBe(0);

    const done = applyOnlineSnakes(rolled.state, 1, { type: "done" }, zero);
    expect(done.state.over).toBe(true);
    expect(done.state.scores).toEqual([1, 0, 0, 0]);

    const lastSeat: OnlineSnakesState = {
      ...createOnlineSnakesState(),
      turn: 3,
      positions: [1, 1, 1, 99],
    };
    const rolledLast = applyOnlineSnakes(lastSeat, 3, { type: "roll" }, zero);
    expect(rolledLast.state.winner).toBe(3);
    const doneLast = applyOnlineSnakes(rolledLast.state, 0, { type: "done" }, zero);
    expect(doneLast.state.scores).toEqual([0, 0, 0, 1]);
  });

  it("rejects rolls after the match is over", () => {
    const over: OnlineSnakesState = {
      ...createOnlineSnakesState(),
      over: true,
      winner: 2,
      scores: [0, 0, 1, 0],
    };
    expect(applyOnlineSnakes(over, 0, { type: "roll" }, zero).error).toBe("Bukan fase roll.");
  });

  it("rematches only after the match and keeps seat scores", () => {
    const start = createOnlineSnakesState();
    expect(applyOnlineSnakes(start, 0, { type: "rematch" }, zero).error).toBe(
      "Match masih berjalan.",
    );
    const over: OnlineSnakesState = { ...start, over: true, round: 2, scores: [1, 0, 0, 1] };
    const next = applyOnlineSnakes(over, 1, { type: "rematch" }, zero);
    expect(next.state.round).toBe(3);
    expect(next.state.scores).toEqual([1, 0, 0, 1]);
    expect(next.state.positions).toEqual([1, 1, 1, 1]);
    expect(next.state.turn).toBe(0);
  });
});
