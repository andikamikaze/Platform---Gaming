// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { CountingFarmSession } from "./session";

const KEY = "gamespace.v2.counting-farm";

describe("counting-farm session", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  it("starts at level 1 and enters reveal after a correct answer", () => {
    const session = new CountingFarmSession();
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("playing");
    expect(session.answer(session.level.correct)).toBe("right");
    expect(session.stars).toBe(1);
    expect(session.phase).toBe("reveal");
    expect(session.lastPick?.correct).toBe(true);
  });

  it("advances to the next level after the reveal delay", () => {
    const session = new CountingFarmSession();
    session.answer(session.level.correct);
    expect(session.tick(1000)).toBe("none");
    expect(session.tick(600)).toBe("advanced");
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("playing");
    expect(session.lastPick).toBeNull();
  });

  it("times out a timed round", () => {
    const session = new CountingFarmSession();
    session.start(36);
    expect(session.timed).toBe(true);
    expect(session.tick(session.timeLimitMs)).toBe("timeout");
    expect(session.lastPick?.timeout).toBe(true);
    expect(session.phase).toBe("reveal");
  });

  it("hides one wrong option with 50:50", () => {
    const session = new CountingFarmSession();
    const hidden = session.fifty();
    expect(hidden).not.toBeNull();
    expect(hidden).not.toBe(session.level.correct);
    expect(session.fifty()).toBeNull();
    if (hidden !== null) expect(session.answer(hidden)).toBe("ignored");
  });

  it("skips a round and still moves on", () => {
    const session = new CountingFarmSession();
    expect(session.skip()).toBe(true);
    expect(session.lastPick?.skipped).toBe(true);
    expect(session.tick(900)).toBe("advanced");
    expect(session.levelIndex).toBe(2);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, stars: 30, best: { "3": 500 } }),
    );
    const session = new CountingFarmSession();
    expect(session.levelIndex).toBe(12);
    expect(session.stars).toBe(30);
    session.start(3);
    session.answer(session.level.correct);
    session.toggleReveal();
    expect(session.phase).toBe("reveal");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.stars).toBe(0);
    expect(session.unlocked).toBe(1);
    expect(session.bestMs).toBeNull();
    expect(session.phase).toBe("playing");
    expect(session.reveal).toBe(false);
    expect(session.lastPick).toBeNull();

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      stars?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.stars).toBe(0);
    expect(stored.best).toEqual({});
  });
});
