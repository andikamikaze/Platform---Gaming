// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { TankCombatSession } from "./session";

const KEY = "gamespace.v2.tank-combat";

describe("TankCombatSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to the tank picker at level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestScore: 300, bestLevel: 11, clears: 7 }),
    );
    const session = new TankCombatSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(300);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.clears).toBe(0);
    expect(session.state.phase).toBe("pick");
    expect(session.state.score).toBe(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
