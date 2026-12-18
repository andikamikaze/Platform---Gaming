// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MiniCitySession, STORAGE_KEY } from "./session";

describe("MiniCitySession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 7,
        current: 7,
        best: { "3": { score: 120, pop: 30, money: 200, rounds: 8 } },
      }),
    );
    const session = new MiniCitySession();
    expect(session.levelIndex).toBe(7);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.match.levelIndex).toBe(1);
    expect(session.match.round).toBe(0);
    expect(session.match.phase).toBe("playing");
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBeNull();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      current?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.current).toBe(1);
    expect(stored.best).toEqual({});
  });
});
