// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { CaveSession } from "./session";

const KEY = "gamespace.v2.cave-explorer";

describe("CaveSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 7, bestTimes: { "2": 45 }, bestTime: 45 }),
    );
    const session = new CaveSession();
    expect(session.levelIndex).toBe(7);
    expect(session.unlocked).toBe(7);
    expect(session.bestTime).toBe(45);

    session.toggleCheat("god");
    expect(session.cheats.god).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestTime).toBeNull();
    expect(session.bestForLevel).toBeNull();
    expect(session.cheats.god).toBe(false);
    expect(session.gems).toBe(0);
    expect(session.over).toBe(false);
    expect(session.hp).toBeGreaterThan(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestTimes?: object;
      bestTime?: number | null;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestTimes).toEqual({});
    expect(stored.bestTime).toBeNull();
  });
});
