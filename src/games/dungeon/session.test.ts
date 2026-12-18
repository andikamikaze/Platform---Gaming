// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { DungeonSession } from "./session";

const KEY = "gamespace.v2.dungeon";

describe("DungeonSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 6, best: 480 }));
    const session = new DungeonSession();
    expect(session.levelIndex).toBe(6);
    expect(session.unlocked).toBe(6);
    expect(session.best).toBe(480);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.coins).toBe(0);
    expect(session.steps).toBe(0);
    expect(session.over).toBe(false);
    expect(session.hp).toBeGreaterThan(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      best?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toBe(0);
  });
});
