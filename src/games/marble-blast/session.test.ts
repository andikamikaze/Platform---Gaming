// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MarbleBlastSession } from "./session";

const KEY = "gamespace.v2.marble-blast";

describe("MarbleBlastSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestScore: 300, seenHelp: true }),
    );
    const session = new MarbleBlastSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(300);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.model.score).toBe(0);
    expect(session.seenHelp).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      seenHelp?: boolean;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.seenHelp).toBe(false);
  });
});
