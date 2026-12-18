// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { FreeCellSession, PROGRESS_KEY } from "./session";

describe("FreeCellSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ schema: 1, unlocked: 12, current: 9, best: { 5: 42 } }),
    );
    // Manual save slots must survive a new game.
    localStorage.setItem("gamespace.v2.save.freecell.1", "manual-slot");
    const session = new FreeCellSession();
    expect(session.level).toBe(9);
    expect(session.progressState.unlocked).toBe(12);
    expect(session.progressState.best).toEqual({ 5: 42 });

    session.newGame();
    expect(session.level).toBe(1);
    expect(session.progressState.unlocked).toBe(1);
    expect(session.progressState.current).toBe(1);
    expect(session.progressState.best).toEqual({});
    expect(session.bestForCurrentDeal()).toBeNull();
    expect(session.player.moves).toBe(0);
    expect(session.currentPhase).toBe("play");

    const stored = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "{}") as {
      unlocked?: number;
      current?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.current).toBe(1);
    expect(stored.best).toEqual({});
    expect(localStorage.getItem("gamespace.v2.save.freecell.1")).toBe("manual-slot");
  });
});
