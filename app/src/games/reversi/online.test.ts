import { describe, expect, it } from "vitest";
import { BLACK, legalMoves } from "./logic";
import { applyOnlineReversi, createOnlineReversiState, seatDisc } from "./online";

describe("reversi online rules", () => {
  it("enforces turn order and flips discs", () => {
    const start = createOnlineReversiState();
    expect(applyOnlineReversi(start, 1, { type: "move", row: 2, col: 3 }).error).toBe(
      "Bukan giliranmu.",
    );

    const result = applyOnlineReversi(start, 0, { type: "move", row: 2, col: 3 });
    expect(result.error).toBeUndefined();
    expect(result.state.turn).toBe(1);
    expect(result.state.board[3]?.[3]).toBe(BLACK);
  });

  it("rejects a move that flips nothing", () => {
    const start = createOnlineReversiState();
    const result = applyOnlineReversi(start, 0, { type: "move", row: 0, col: 0 });
    expect(result.error).toBe("Langkah tidak valid.");
  });

  it("plays a full game to an end, handling passes", () => {
    let state = createOnlineReversiState();
    let guard = 0;
    while (!state.over && guard < 200) {
      guard += 1;
      const moves = legalMoves(state.board, seatDisc(state.turn));
      const move = moves[0];
      if (!move) break;
      const result = applyOnlineReversi(state, state.turn, {
        type: "move",
        row: move.row,
        col: move.col,
      });
      expect(result.error).toBeUndefined();
      state = result.state;
    }
    expect(state.over).toBe(true);
    expect(state.scores.reduce((sum, value) => sum + value, 0)).toBeLessThanOrEqual(1);
  });

  it("rematches only after the round", () => {
    const start = createOnlineReversiState();
    expect(applyOnlineReversi(start, 0, { type: "rematch" }).error).toBe("Match masih berjalan.");
    const over = { ...start, over: true, round: 2, scores: [1, 0, 0, 0] };
    const next = applyOnlineReversi(over, 1, { type: "rematch" });
    expect(next.state.round).toBe(3);
    expect(next.state.scores).toEqual([1, 0, 0, 0]);
  });
});
