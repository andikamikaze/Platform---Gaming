import { describe, expect, it } from "vitest";
import { movesFor } from "./logic";
import { applyOnlineChess, createOnlineChessState } from "./online";

describe("chess online rules", () => {
  it("enforces seat colours and applies a legal opening move", () => {
    const start = createOnlineChessState();
    const move = movesFor(start.game)[0];
    expect(move).toBeDefined();
    if (!move) return;

    expect(applyOnlineChess(start, 1, { type: "move", f: move.f, t: move.t }).error).toBe(
      "Bukan giliranmu.",
    );

    const result = applyOnlineChess(start, 0, { type: "move", f: move.f, t: move.t });
    expect(result.error).toBeUndefined();
    expect(result.state.game.turn).toBe("b");
    expect(result.state.game.b[move.t]).not.toBeNull();
    expect(result.state.game.moves).toHaveLength(1);
  });

  it("rejects an illegal move", () => {
    const start = createOnlineChessState();
    const result = applyOnlineChess(start, 0, { type: "move", f: 0, t: 63 });
    expect(result.error).toBe("Langkah tidak valid.");
  });

  it("rematches only after the round", () => {
    const start = createOnlineChessState();
    expect(applyOnlineChess(start, 0, { type: "rematch" }).error).toBe("Match masih berjalan.");
    const over = { ...start, over: true, round: 2, scores: [1, 0, 0, 0] };
    const next = applyOnlineChess(over, 1, { type: "rematch" });
    expect(next.state.round).toBe(3);
    expect(next.state.scores).toEqual([1, 0, 0, 0]);
  });
});
