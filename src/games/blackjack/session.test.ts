// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { BlackjackSession } from "./session";

const KEY = "gamespace.v2.blackjack";

describe("BlackjackSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestLevel: 12, bestBank: 300, handsWon: 7 }),
    );
    const session = new BlackjackSession({}, { later: () => {} });
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.bestBank).toBe(0);
    expect(session.handsWon).toBe(0);
    expect(session.state?.level.num).toBe(1);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestBank?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(1);
    expect(stored.bestBank).toBe(0);
  });
});
