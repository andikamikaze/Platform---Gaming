// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { NO_INPUT } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { STORAGE_KEY, ZombieSession } from "./session";

describe("zombie session modes", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("saves campaign progress after a campaign clear", () => {
    const session = new ZombieSession();
    session.start(1);
    session.runCheat("skip");
    session.advance(1 / 60, NO_INPUT);

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as { unlocked?: number };
    expect(saved.unlocked).toBeGreaterThanOrEqual(2);
  });

  it("starts endless tiers without touching campaign progress", () => {
    const session = new ZombieSession();
    session.startEndless();
    expect(session.levelIndex).toBe(CAMPAIGN_LEVELS + 1);
    expect(session.endless).toBe(true);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    session.runCheat("skip");
    session.advance(1 / 60, NO_INPUT);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 5, bestLevel: 5, bestScore: 800 }),
    );
    const session = new ZombieSession();
    expect(session.levelIndex).toBe(5);
    expect(session.bestScore).toBe(800);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
