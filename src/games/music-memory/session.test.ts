// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MusicMemorySession } from "./session";

describe("music-memory session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("walks a level round by round to a win", () => {
    const session = new MusicMemorySession();
    session.start(1);
    expect(session.levelIndex).toBe(1);

    expect(session.beginWatch()).toEqual([0]);
    expect(session.expectedPad).toBeNull();
    session.watchComplete();
    expect(session.phase).toBe("go");
    expect(session.expectedPad).toBe(0);
    expect(session.press(0)).toBe("round-clear");
    expect(session.round).toBe(2);

    expect(session.beginWatch()).toEqual([0, 1]);
    session.watchComplete();
    expect(session.press(0)).toBe("progress");
    expect(session.press(1)).toBe("round-clear");
    expect(session.round).toBe(3);

    expect(session.beginWatch()).toEqual([0, 1, 2]);
    session.watchComplete();
    expect(session.press(0)).toBe("progress");
    expect(session.press(1)).toBe("progress");
    expect(session.press(2)).toBe("win");
    expect(session.over).toBe(true);
    expect(session.won).toBe(true);
    expect(session.score).toBe(3);
  });

  it("fails on a wrong pad unless no-fail is on", () => {
    const strict = new MusicMemorySession();
    strict.start(1);
    strict.beginWatch();
    strict.watchComplete();
    expect(strict.press(1)).toBe("wrong");
    expect(strict.over).toBe(true);
    expect(strict.won).toBe(false);

    const relaxed = new MusicMemorySession();
    relaxed.start(1);
    relaxed.toggleCheat("noFail");
    relaxed.beginWatch();
    relaxed.watchComplete();
    expect(relaxed.press(1)).toBe("no-fail");
    expect(relaxed.over).toBe(false);
    expect(relaxed.phase).toBe("idle");
    expect(relaxed.input).toEqual([]);
  });

  it("exposes the expected pad and slow timing for cheats", () => {
    const session = new MusicMemorySession();
    session.start(1);
    const normalFlash = session.flashDuration;
    const normalGap = session.gapDuration;

    expect(session.toggleCheat("slow")).toBe(true);
    expect(session.flashDuration).toBe(normalFlash * 2);
    expect(session.gapDuration).toBeGreaterThanOrEqual(normalGap * 1.6 - 1);

    session.toggleCheat("hint");
    session.beginWatch();
    expect(session.expectedPad).toBeNull();
    session.watchComplete();
    expect(session.expectedPad).toBe(0);
  });

  it("skips levels and labels endless play", () => {
    const session = new MusicMemorySession();
    session.start(100);
    expect(session.levelLabel).toBe("100/100");

    expect(session.skipLevel()).toBe(true);
    expect(session.over).toBe(true);
    expect(session.won).toBe(true);
    expect(session.skipLevel()).toBe(false);

    session.next();
    expect(session.levelIndex).toBe(101);
    expect(session.levelLabel).toBe("101+");
    expect(session.level.endless).toBe(true);
  });

  it("resets campaign progress back to level 1", () => {
    const session = new MusicMemorySession();
    session.start(42);
    session.resetProgress();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.music-memory",
      JSON.stringify({ schema: 1, unlocked: 42, bestLevel: 41 }),
    );
    const session = new MusicMemorySession();
    expect(session.levelIndex).toBe(42);
    expect(session.unlocked).toBe(42);
    session.beginWatch();
    session.watchComplete();
    session.press(0);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.round).toBe(1);
    expect(session.score).toBe(0);
    expect(session.over).toBe(false);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.music-memory") ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
  });
});
