// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { AngryBirdsSession, CatCrashSession } from "./session";

const KEY = "gamespace.v2.cat-crash";

describe("angry-birds session with rigid-body physics", () => {
  it("plays a shot through flight and resolve back to the sling", () => {
    const session = new AngryBirdsSession();
    session.load(1);
    expect(session.launch({ angle: 30, power: 0.9 }, "red")).toBe(true);
    expect(session.phase).toBe("flight");
    for (let frame = 0; frame < 60 * 12 && session.phase === "flight"; frame += 1) {
      session.advance(1 / 60);
    }
    for (let frame = 0; frame < 60 * 4 && session.phase === "resolve"; frame += 1) {
      session.advance(1 / 60);
    }
    expect(["aim", "levelend", "over"]).toContain(session.phase);
  });

  it("detonates the bomb bird and removes it from the world", () => {
    const session = new AngryBirdsSession();
    session.load(1);
    expect(session.launch({ angle: 45, power: 0.8 }, "bomb")).toBe(true);
    for (let frame = 0; frame < 30; frame += 1) session.advance(1 / 60);
    expect(session.ability()).toBe(true);
    expect(session.bird).toBeNull();
    expect(session.phase).toBe("resolve");
  });
});

describe("CatCrashSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 12, best: 300 }));
    const session = new CatCrashSession();
    expect(session.levelIndex).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.score).toBe(0);
    expect(session.phase).toBe("aim");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      best?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toBe(0);
  });
});
