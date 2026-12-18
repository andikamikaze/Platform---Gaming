// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MiniBattleRoyaleSession } from "./session";

const KEY = "gamespace.v2.battle-royale";

describe("MiniBattleRoyaleSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and starts over at level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        level: 12,
        unlocked: 12,
        cleared: 11,
        best: 900,
        coins: 500,
        matches: 10,
        wins: 4,
        hero: "ted",
        heroXp: { max: 10, ted: 20, tani: 30 },
        heroUnlocked: { tani: true },
        frags: 5,
      }),
    );
    const session = new MiniBattleRoyaleSession();
    expect(session.levelIndex).toBe(12);
    expect(session.coins).toBe(500);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.coins).toBe(0);
    expect(session.best).toBe(0);
    expect(session.matches).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.frags).toBe(0);
    expect(session.cleared).toBe(0);
    expect(session.hero).toBe("max");
    expect(session.isHeroUnlocked("tani")).toBe(false);
    expect(session.phase).toBe("playing");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      level?: number;
      coins?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.coins).toBe(0);
  });
});
