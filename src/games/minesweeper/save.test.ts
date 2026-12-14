// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { MinesweeperSession } from "./session";

describe("minesweeper checkpoint", () => {
  it("round-trips the board and phase", () => {
    let clock = 1000;
    const session = new MinesweeperSession({}, () => clock);
    session.start(2);
    const level = session.levelIndex;
    session.phase = "playing";
    session.state.revealed[0]![0] = 1;

    const saved = session.saveState();
    session.state.revealed[0]![0] = 0;
    session.phase = "ready";
    clock = 2000;
    session.loadState(saved);

    expect(session.levelIndex).toBe(level);
    expect(session.state.revealed[0]![0]).toBe(1);
    expect(session.phase).toBe("playing");
  });
});
