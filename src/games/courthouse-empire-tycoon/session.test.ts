// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { CourthouseSession, STORAGE_KEY } from "./session";

describe("CourthouseSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 6,
        current: 6,
        best: { "2": { days: 9, reputation: 20, money: 1400 } },
        bestRep: 20,
      }),
    );
    const session = new CourthouseSession();
    expect(session.levelIndex).toBe(6);
    expect(session.bestRep).toBe(20);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestRep).toBe(0);
    expect(session.best).toBeNull();
    expect(session.state.phase).toBe("play");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      current?: number;
      best?: object;
      bestRep?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.current).toBe(1);
    expect(stored.best).toEqual({});
    expect(stored.bestRep).toBe(0);
  });
});
