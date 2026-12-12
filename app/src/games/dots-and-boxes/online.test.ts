import { describe, expect, it } from "vitest";
import { applyOnlineDots, createOnlineDotsState } from "./online";

describe("dots-and-boxes online rules", () => {
  it("enforces turn order and rejects a used edge", () => {
    const start = createOnlineDotsState();
    expect(applyOnlineDots(start, 1, { type: "edge", key: "h-0-0" }).error).toBe("Bukan giliranmu.");

    const first = applyOnlineDots(start, 0, { type: "edge", key: "h-0-0" });
    expect(first.error).toBeUndefined();
    expect(first.state.turn).toBe(1);
    const used = applyOnlineDots(first.state, 1, { type: "edge", key: "h-0-0" });
    expect(used.error).toBe("Garis sudah dipakai.");
  });

  it("keeps the turn after completing a box", () => {
    let state = createOnlineDotsState();
    state = applyOnlineDots(state, 0, { type: "edge", key: "h-0-0" }).state;
    state = applyOnlineDots(state, 1, { type: "edge", key: "h-1-0" }).state;
    state = applyOnlineDots(state, 0, { type: "edge", key: "v-0-0" }).state;
    state = applyOnlineDots(state, 1, { type: "edge", key: "v-0-1" }).state;

    expect(state.board.boxes[0]).toBe(2);
    expect(state.turn).toBe(1);
  });

  it("rematches only after the round", () => {
    const start = createOnlineDotsState();
    expect(applyOnlineDots(start, 0, { type: "rematch" }).error).toBe("Match masih berjalan.");
    const over = { ...start, over: true, round: 2, scores: [3, 1, 0, 0] };
    const next = applyOnlineDots(over, 1, { type: "rematch" });
    expect(next.state.round).toBe(3);
    expect(next.state.scores).toEqual([3, 1, 0, 0]);
  });
});
