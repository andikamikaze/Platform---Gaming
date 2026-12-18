// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { RouletteSession } from "./session";

const KEY = "gamespace.v2.roulette";

describe("RouletteSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 9, bestLevel: 9, bestBank: 400, levelsCleared: 5 }),
    );
    const session = new RouletteSession({}, { later: () => {} });
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(9);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.bestBank).toBe(0);
    expect(session.levelsCleared).toBe(0);
    expect(session.state?.level.num).toBe(1);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestBank?: number;
      levelsCleared?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(1);
    expect(stored.bestBank).toBe(0);
    expect(stored.levelsCleared).toBe(0);
  });
});
