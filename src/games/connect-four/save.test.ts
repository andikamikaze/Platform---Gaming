// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { ConnectFourSession } from "./session";

describe("connect-four checkpoint", () => {
  it("round-trips the board, turn and level", () => {
    const session = new ConnectFourSession();
    session.start(4);
    session.grid[5]![0] = 1;
    session.turn = 2;
    session.moves = 1;

    const saved = session.saveState();
    session.grid[5]![0] = 2;
    session.turn = 1;
    session.moves = 0;
    session.loadState(saved);

    expect(session.levelIndex).toBe(4);
    expect(session.grid[5]![0]).toBe(1);
    expect(session.turn).toBe(2);
    expect(session.moves).toBe(1);
  });

  it("ignores malformed checkpoints", () => {
    const session = new ConnectFourSession();
    session.start(2);
    const before = session.saveState();
    session.loadState({ grid: "nope" });
    expect(session.saveState()).toEqual(before);
  });
});
