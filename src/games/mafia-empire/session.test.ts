// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MafiaSession, STORAGE_KEY } from "./session";

describe("MafiaSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        cleared: 11,
        bestByLevel: { "4": 5000 },
      }),
    );
    const session = new MafiaSession();
    expect(session.levelIndex).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestMetric).toBeNull();
    expect(session.over).toBe(false);
    expect(session.won).toBe(false);
    expect(session.cheated).toBe(false);
    expect(session.rival).toBe(0);
    expect(session.remainingSec).toBe(session.level.timeLimitSec);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
