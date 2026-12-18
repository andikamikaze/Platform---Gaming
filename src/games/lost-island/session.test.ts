// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { LostIslandSession } from "./session";

const KEY = "gamespace.v2.lost-island";

describe("LostIslandSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 9,
        current: 6,
        completed: { "1": true },
        bestTimes: { "1": 100 },
        bestTime: 100,
      }),
    );
    const session = new LostIslandSession();
    expect(session.levelIndex).toBe(6);
    expect(session.unlocked).toBe(9);
    expect(session.bestTime).toBe(100);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestTime).toBeNull();
    expect(session.bestForLevel).toBeNull();
    expect(session.over).toBe(false);
    expect(session.cheated).toBe(false);
    expect(session.player.hp).toBeGreaterThan(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      current?: number;
      completed?: object;
      bestTimes?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.current).toBe(1);
    expect(stored.completed).toEqual({});
    expect(stored.bestTimes).toEqual({});
  });
});
