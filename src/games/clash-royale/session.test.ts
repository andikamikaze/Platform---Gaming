// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { ClashSession } from "./session";

const KEY = "gamespace.v2.clash-royale";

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
        trophies: 300,
        wins: 7,
        losses: 2,
      }),
    );
    const session = new ClashSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestLevel).toBe(12);
    expect(session.trophies).toBe(300);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.trophies).toBe(0);
    expect(session.record).toEqual({ wins: 0, losses: 0 });

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      level?: number;
      trophies?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.trophies).toBe(0);
  });
});
