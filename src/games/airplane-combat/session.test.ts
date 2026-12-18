// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { AirplaneCombatSession } from "./session";

const KEY = "gamespace.v2.airplane-combat";

describe("AirplaneCombatSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and starts over at mission 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestScore: 300, bestLevel: 12, clears: 5 }),
    );
    const session = new AirplaneCombatSession();
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.storedBest).toBe(0);
    expect(session.clears).toBe(0);
    expect(session.state.phase).toBe("takeoff");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
