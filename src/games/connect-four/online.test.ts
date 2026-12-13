import { describe, expect, it } from "vitest";
import { applyOnlineConnect, createOnlineConnectState } from "./online";

describe("connect-four online rules", () => {
  it("enforces turn order and drops into the lowest row", () => {
    const start = createOnlineConnectState();
    const wrong = applyOnlineConnect(start, 1, { type: "drop", col: 0 });
    expect(wrong.error).toBe("Bukan giliranmu.");

    const first = applyOnlineConnect(start, 0, { type: "drop", col: 0 });
    expect(first.error).toBeUndefined();
    expect(first.state.turn).toBe(1);
    expect(first.state.grid[5]?.[0]).toBe(1);
  });

  it("scores a vertical win for seat 0", () => {
    let state = createOnlineConnectState();
    const moves = [
      [0, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 0],
    ] as const;
    for (const [seat, col] of moves) {
      state = applyOnlineConnect(state, seat, { type: "drop", col }).state;
    }
    expect(state.over).toBe(true);
    expect(state.winner).toBe(0);
    expect(state.scores[0]).toBe(1);
    expect(state.winCells).not.toBeNull();
  });

  it("rejects a full column", () => {
    let state = createOnlineConnectState();
    for (const seat of [0, 1, 0, 1, 0, 1]) {
      state = applyOnlineConnect(state, seat, { type: "drop", col: 0 }).state;
    }
    const full = applyOnlineConnect(state, 0, { type: "drop", col: 0 });
    expect(full.error).toBe("Kolom tidak valid.");
  });

  it("rematches only when the round is over and keeps the score", () => {
    const start = createOnlineConnectState();
    expect(applyOnlineConnect(start, 0, { type: "rematch" }).error).toBe("Match masih berjalan.");

    const over = { ...start, over: true, winner: 0, scores: [2, 1, 0, 0], round: 4 };
    const next = applyOnlineConnect(over, 0, { type: "rematch" });
    expect(next.state.round).toBe(5);
    expect(next.state.over).toBe(false);
    expect(next.state.scores).toEqual([2, 1, 0, 0]);
  });
});
