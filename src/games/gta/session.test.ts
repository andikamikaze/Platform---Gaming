// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MiniGtaSession, SAVE_KEY, STORAGE_KEY, emptyProgress, saveProgress } from "./session";

describe("gta new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes campaign progress and the quick save, then starts at level 1", () => {
    saveProgress({ ...emptyProgress(), unlocked: 7, best: { "3": 42 }, helpSeen: true });
    localStorage.setItem(SAVE_KEY, "quick-save");

    const session = new MiniGtaSession(5);
    expect(session.unlocked).toBe(7);
    expect(session.levelIndex).toBe(7);

    session.newGame();
    expect(session.unlocked).toBe(1);
    expect(session.levelIndex).toBe(1);
    expect(session.bestSeconds).toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
