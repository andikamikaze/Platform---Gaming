// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { mulberry32 } from "./logic";
import { ArenaSession } from "./session";

const STORAGE_KEY = "gamespace.v2.arena-battle";

describe("arena-battle session", () => {
  beforeEach(() => localStorage.clear());

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: 1,
        level: 12,
        bestLevel: 12,
        bestStreak: 4,
        wins: 8,
        losses: 2,
      }),
    );
    const session = new ArenaSession({}, { random: mulberry32(1) });
    expect(session.levelIndex).toBe(12);
    expect(session.bestStreak).toBe(4);
    expect(session.record).toEqual({ wins: 8, losses: 2 });

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.level.id).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestStreak).toBe(0);
    expect(session.record).toEqual({ wins: 0, losses: 0 });
    expect(session.state.phase).not.toBe("done");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      level?: number;
      bestLevel?: number;
      wins?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.bestLevel).toBe(1);
    expect(stored.wins).toBe(0);
  });
});
