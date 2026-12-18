// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PROGRESS_KEY, PlantsVsZombiesSession } from "./session";

describe("PlantsVsZombiesSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and starts the campaign at level 1", () => {
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        cleared: 11,
        bestLevel: 11,
        endlessUnlocked: 112,
        wins: 5,
        losses: 2,
        helpSeen: true,
        sound: false,
        randomSeed: 77,
      }),
    );
    const session = new PlantsVsZombiesSession();
    expect(session.unlocked).toBe(12);
    expect(session.helpSeen).toBe(true);

    session.newGame();
    expect(session.mode).toBe("campaign");
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.cleared).toBe(0);
    expect(session.bestLevel).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);
    expect(session.randomSeed).toBe(1234);

    const stored = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "{}") as {
      unlocked?: number;
      wins?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.wins).toBe(0);
  });
});
