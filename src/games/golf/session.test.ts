// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { GolfSession, STORAGE_KEY } from "./session";

describe("golf session", () => {
  beforeEach(() => localStorage.clear());

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 9, best: { "3": 2 }, seenHelp: true }),
    );
    const session = new GolfSession();
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(9);
    expect(session.seenHelp).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();
    expect(session.seenHelp).toBe(false);
    expect(session.strokes).toBe(0);
    expect(session.phase).toBe("aim");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
      unlocked: number;
      best: Record<string, number>;
    } | null;
    expect(stored?.unlocked).toBe(1);
    expect(stored?.best).toEqual({});
  });
});
