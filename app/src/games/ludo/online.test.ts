import { describe, expect, it } from "vitest";
import { HOME_POS } from "./logic";
import { applyOnlineLudo, createOnlineLudoState } from "./online";

const six = (): number => 0.99;
const five = (): number => (5 - 0.5) / 6;
const one = (): number => (1 - 0.5) / 6;

describe("ludo online rules", () => {
  it("seats four players with per-seat scores and enforces turn order", () => {
    const start = createOnlineLudoState();
    expect(start.game.pawns).toHaveLength(4);
    expect(start.game.activeSeats).toBe(4);
    expect(start.scores).toEqual([0, 0, 0, 0]);
    expect(applyOnlineLudo(start, 1, { type: "roll" }, six).error).toBe("Bukan giliranmu.");
    expect(applyOnlineLudo(start, 4, { type: "roll" }, six).error).toBe("Seat tidak valid.");

    const rolled = applyOnlineLudo(start, 0, { type: "roll" }, six);
    expect(rolled.error).toBeUndefined();
    expect(rolled.state.game.dice).toBe(6);
    expect(rolled.state.game.phase).toBe("choose");
    expect(rolled.state.game.movable).toHaveLength(4);
  });

  it("rotates the turn across all four seats", () => {
    let state = createOnlineLudoState();
    for (const seat of [0, 1, 2, 3]) {
      const result = applyOnlineLudo(state, seat, { type: "roll" }, five);
      expect(result.error).toBeUndefined();
      state = result.state;
      expect(state.turn).toBe((seat + 1) % 4);
    }
    expect(state.game.rolls).toEqual([1, 1, 1, 1]);
  });

  it("moves the chosen pawn and keeps the turn on a six", () => {
    let state = createOnlineLudoState();
    state = applyOnlineLudo(state, 0, { type: "roll" }, six).state;
    const moved = applyOnlineLudo(state, 0, { type: "pawn", index: 0 }, six);
    expect(moved.error).toBeUndefined();
    expect(moved.state.game.pawns[0][0]).toBe(0);
    expect(moved.state.game.turn).toBe(0);
    expect(moved.state.game.phase).toBe("roll");
  });

  it("scores the winning seat and keeps seats on rematch", () => {
    const start = createOnlineLudoState();
    const game = { ...start.game, turn: 2 as const };
    game.pawns[2] = [HOME_POS, HOME_POS, HOME_POS, 55];
    const nearWin = { ...start, game, turn: 2 };

    const won = applyOnlineLudo(nearWin, 2, { type: "roll" }, one);
    expect(won.error).toBeUndefined();
    expect(won.state.over).toBe(true);
    expect(won.state.winner).toBe(2);
    expect(won.state.scores).toEqual([0, 0, 1, 0]);

    const next = applyOnlineLudo(won.state, 0, { type: "rematch" }, six);
    expect(next.error).toBeUndefined();
    expect(next.state.round).toBe(2);
    expect(next.state.scores).toEqual([0, 0, 1, 0]);
    expect(next.state.over).toBe(false);
    expect(next.state.game.pawns[2]).toEqual([-1, -1, -1, -1]);
  });

  it("rematches only after the match", () => {
    const start = createOnlineLudoState();
    expect(applyOnlineLudo(start, 0, { type: "rematch" }, six).error).toBe("Match masih berjalan.");
    const over = { ...start, over: true, round: 2, scores: [1, 0, 0, 0] };
    const next = applyOnlineLudo(over, 1, { type: "rematch" }, six);
    expect(next.state.round).toBe(3);
    expect(next.state.scores).toEqual([1, 0, 0, 0]);
  });
});
