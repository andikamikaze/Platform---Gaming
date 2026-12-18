// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { NinjaSession } from "./session";

const KEY = "gamespace.v4.stickman-ninja";

describe("stickman-ninja new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        level: 9,
        unlocked: 9,
        bestScore: 500,
        bestLevel: 9,
        wins: 4,
        losses: 2,
        mode: "bot",
        muted: true,
      }),
    );
    const session = new NinjaSession({}, { random: () => 0.5 });
    expect(session.levelIndex).toBe(9);
    expect(session.bestScore).toBe(500);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.bestLevel).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);
    expect(session.mode).toBe("solo");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      level?: number;
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
