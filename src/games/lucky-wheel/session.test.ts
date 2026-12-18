// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { LuckyWheelSession } from "./session";

const KEY = "gamespace.v2.lucky-wheel";

describe("LuckyWheelSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 9, bestLevel: 9, bestCoins: 400 }),
    );
    const session = new LuckyWheelSession();
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(9);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.bestCoins).toBe(0);
    expect(session.level.num).toBe(1);
    expect(session.phase).toBe("idle");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestCoins?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(1);
    expect(stored.bestCoins).toBe(0);
  });
});
