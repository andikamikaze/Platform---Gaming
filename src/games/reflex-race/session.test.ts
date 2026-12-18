// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { ReflexRaceSession } from "./session";

const KEY = "gamespace.v2.reflex-race";

describe("ReflexRaceSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        bestLevel: 12,
        wins: 10,
        sound: false,
        vibration: false,
        seenHelp: true,
      }),
    );
    const session = new ReflexRaceSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestLevel).toBe(12);
    session.toggleCheat("slowBot");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.wins).toBe(0);
    expect(session.cheats.slowBot).toBe(false);
    expect(session.scores).toEqual([0, 0]);
    expect(session.phase).toBe("playing");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      wins?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.wins).toBe(0);
  });
});
