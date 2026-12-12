import { describe, expect, it } from "vitest";
import { movesFor } from "./logic";
import { applyOnlineCheckers, createOnlineCheckersState } from "./online";

describe("checkers online rules", () => {
  it("enforces the seat to move and applies a legal step", () => {
    const start = createOnlineCheckersState();
    const move = movesFor(start.game).list[0];
    expect(move).toBeDefined();
    if (!move) return;

    expect(applyOnlineCheckers(start, 1, { type: "step", f: move.f, t: move.t }).error).toBe(
      "Bukan giliranmu.",
    );

    const result = applyOnlineCheckers(start, 0, { type: "step", f: move.f, t: move.t });
    expect(result.error).toBeUndefined();
    expect(result.state.game.board[move.f]).toBeNull();
    expect(result.state.game.board[move.t]).not.toBeNull();
  });

  it("rejects an illegal step", () => {
    const start = createOnlineCheckersState();
    const result = applyOnlineCheckers(start, 0, { type: "step", f: 0, t: 63 });
    expect(result.error).toBe("Langkah tidak valid.");
  });

  it("rematches only after the round", () => {
    const start = createOnlineCheckersState();
    expect(applyOnlineCheckers(start, 0, { type: "rematch" }).error).toBe("Match masih berjalan.");
    const over = { ...start, over: true, round: 2, scores: [1, 0, 0, 0] };
    const next = applyOnlineCheckers(over, 0, { type: "rematch" });
    expect(next.state.round).toBe(3);
    expect(next.state.scores).toEqual([1, 0, 0, 0]);
  });
});
