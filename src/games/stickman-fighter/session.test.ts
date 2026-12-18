// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { FighterSession } from "./session";

const KEY = "gamespace.v2.stickman-fighter";

describe("stickman-fighter new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to campaign level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        level: 7,
        bestLevel: 7,
        bestScore: 9,
        wins: 5,
        losses: 2,
        gauntletBest: 1200,
      }),
    );
    const session = new FighterSession({}, { random: () => 0.5 });
    expect(session.levelIndex).toBe(7);
    expect(session.bestScore).toBe(9);
    expect(session.gauntletBest).toBe(1200);

    session.setMode("jalanan");
    session.jalananScore = 5;

    session.newGame();
    expect(session.mode).toBe("campaign");
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.bestLevel).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);
    expect(session.gauntletBest).toBe(0);
    expect(session.jalananScore).toBe(0);
    expect(session.state.phase).toBe("intro");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      level?: number;
      bestScore?: number;
      gauntletBest?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.gauntletBest).toBe(0);
  });
});
