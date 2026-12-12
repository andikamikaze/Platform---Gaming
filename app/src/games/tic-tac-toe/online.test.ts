import { describe, expect, it } from "vitest";
import { applyOnlineAction, createOnlineState, markForSeat } from "./online";

describe("tic-tac-toe online rules", () => {
  it("maps seats to marks", () => {
    expect(markForSeat(0)).toBe(1);
    expect(markForSeat(1)).toBe(2);
  });

  it("rejects a move from the wrong seat or an occupied cell", () => {
    const start = createOnlineState();
    const wrong = applyOnlineAction(start, 1, { type: "move", cell: 4 });
    expect(wrong.error).toBe("Bukan giliranmu.");
    expect(wrong.state).toBe(start);

    const first = applyOnlineAction(start, 0, { type: "move", cell: 4 });
    expect(first.error).toBeUndefined();
    const taken = applyOnlineAction(first.state, 1, { type: "move", cell: 4 });
    expect(taken.error).toBe("Langkah tidak valid.");
  });

  it("alternates turns and scores a win", () => {
    let state = createOnlineState();
    for (const [seat, cell] of [
      [0, 0],
      [1, 3],
      [0, 1],
      [1, 4],
      [0, 2],
    ] as const) {
      const result = applyOnlineAction(state, seat, { type: "move", cell });
      expect(result.error).toBeUndefined();
      state = result.state;
    }
    expect(state.over).toBe(true);
    expect(state.winner).toBe(1);
    expect(state.line).toEqual([0, 1, 2]);
    expect(state.score.p1).toBe(1);
  });

  it("only rematches after the round is over", () => {
    const start = createOnlineState();
    expect(applyOnlineAction(start, 0, { type: "rematch" }).error).toBe("Match masih berjalan.");

    const over = { ...start, over: true, winner: 0 as const, round: 3 };
    const next = applyOnlineAction(over, 0, { type: "rematch" });
    expect(next.state.round).toBe(4);
    expect(next.state.over).toBe(false);
    expect(next.state.board.every((cell) => cell === 0)).toBe(true);
  });

  it("counts a draw", () => {
    // X X O / O O X / X O X
    let state = createOnlineState();
    const moves = [
      [0, 0],
      [1, 4],
      [0, 8],
      [1, 2],
      [0, 6],
      [1, 3],
      [0, 5],
      [1, 7],
      [0, 1],
    ] as const;
    for (const [seat, cell] of moves) state = applyOnlineAction(state, seat, { type: "move", cell }).state;
    expect(state.over).toBe(true);
    expect(state.winner).toBe(0);
    expect(state.score.draws).toBe(1);
  });
});
