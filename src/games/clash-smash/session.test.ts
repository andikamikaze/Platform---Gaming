// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { ClashSession } from "./session";

const KEY = "gamespace.v2.clash-smash";

describe("ClashSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        level: 12,
        bestLevel: 12,
        bestScore: 300,
        stars: { 4: 3 },
        coins: 40,
        gems: 2,
        upHp: 2,
        upDmg: 1,
      }),
    );
    const session = new ClashSession();
    expect(session.levelIndex).toBe(12);
    expect(session.totalStars).toBe(3);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.coins).toBe(0);
    expect(session.gems).toBe(0);
    expect(session.totalStars).toBe(0);
    expect(session.run.hero.maxHp).toBe(100);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      level?: number;
      stars?: object;
    };
    expect(stored.level).toBe(1);
    expect(stored.stars).toEqual({});
  });
});
