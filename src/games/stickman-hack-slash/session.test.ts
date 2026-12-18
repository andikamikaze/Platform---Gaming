// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { HackSession } from "./session";

const KEY = "gamespace.v2.stickman-hack-slash";

describe("stickman-hack-slash new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, best: { "4": 300 }, bestScore: 500 }),
    );
    const session = new HackSession({}, { random: () => 0.5 });
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(500);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.bestForLevel).toBe(0);
    expect(session.phase).not.toBe("end");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.best).toEqual({});
  });
});
