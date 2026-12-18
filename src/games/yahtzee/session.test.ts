// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { YahtzeeSession } from "./session";

const KEY = "gamespace.v2.yahtzee";
const scheduler = { later: () => ({ cancel: () => {} }) };

describe("YahtzeeSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 9, bestLevel: 9, bestTotal: 250, best: { "8": 250 } }),
    );
    const session = new YahtzeeSession({}, scheduler);
    expect(session.levelIndex).toBe(9);
    expect(session.bestLevel).toBe(9);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestTotal).toBe(0);
    expect(session.bestForLevel).toBe(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
    expect(stored.best).toEqual({});
  });
});
