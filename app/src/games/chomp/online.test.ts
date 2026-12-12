import { describe, expect, it } from "vitest";
import { applyOnlineChomp, createOnlineChompState } from "./online";

describe("chomp online rules", () => {
  it("enforces turn order and removes the bitten cells", () => {
    const start = createOnlineChompState(4, 6);
    expect(applyOnlineChomp(start, 1, { type: "bite", r: 3, c: 5 }).error).toBe("Bukan giliranmu.");

    const result = applyOnlineChomp(start, 0, { type: "bite", r: 3, c: 5 });
    expect(result.error).toBeUndefined();
    expect(result.state.widths[3]).toBe(5);
    expect(result.state.turn).toBe(1);
  });

  it("loses the seat that eats the poison", () => {
    const start = createOnlineChompState(2, 2);
    const result = applyOnlineChomp(start, 0, { type: "bite", r: 0, c: 0 });
    expect(result.state.over).toBe(true);
    expect(result.state.winner).toBe(1);
    expect(result.state.scores[1]).toBe(1);
  });

  it("wins by leaving only the poison to the rival", () => {
    const start = { ...createOnlineChompState(2, 3), widths: [1, 1] };
    const result = applyOnlineChomp(start, 0, { type: "bite", r: 1, c: 0 });
    expect(result.state.widths).toEqual([1, 0]);
    expect(result.state.over).toBe(true);
    expect(result.state.winner).toBe(0);
  });

  it("rematches only after the round and keeps the score", () => {
    const start = createOnlineChompState(3, 4);
    expect(applyOnlineChomp(start, 0, { type: "rematch" }).error).toBe("Match masih berjalan.");
    const over = { ...start, over: true, scores: [2, 1, 0, 0], round: 5 };
    const next = applyOnlineChomp(over, 1, { type: "rematch" });
    expect(next.state.round).toBe(6);
    expect(next.state.scores).toEqual([2, 1, 0, 0]);
    expect(next.state.widths).toEqual([4, 4, 4]);
  });
});
