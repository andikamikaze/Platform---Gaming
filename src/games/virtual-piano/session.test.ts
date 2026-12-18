// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChallengeSession, freshProgress, loadProgress, saveProgress } from "./session";

afterEach(() => vi.unstubAllGlobals());

describe("virtual-piano challenge session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("clears a level when the melody is repeated", () => {
    const wins: number[] = [];
    const session = new ChallengeSession({ onWin: (result) => wins.push(result.level) });
    session.start(1);
    expect(session.targetNote).toBe("C4");
    expect(session.press("C4")).toBe("progress");
    expect(session.press("D4")).toBe("progress");
    expect(session.press("E4")).toBe("progress");
    expect(session.press("F4")).toBe("win");
    expect(session.over).toBe(true);
    expect(session.won).toBe(true);
    expect(session.accuracy).toBe(100);
    expect(wins).toEqual([1]);
  });

  it("fails after more than the allowed misses", () => {
    const loses: number[] = [];
    const session = new ChallengeSession({ onLose: (result) => loses.push(result.level) });
    session.start(1);
    expect(session.allowed).toBe(2);
    expect(session.press("D4")).toBe("wrong");
    expect(session.press("D4")).toBe("wrong");
    expect(session.over).toBe(false);
    expect(session.press("D4")).toBe("lose");
    expect(session.over).toBe(true);
    expect(session.won).toBe(false);
    expect(loses).toEqual([1]);
  });

  it("ignores presses after the level is over", () => {
    const session = new ChallengeSession();
    session.start(1);
    for (const note of ["C4", "D4", "E4", "F4"]) session.press(note);
    expect(session.press("C4")).toBe("ignored");
  });

  it("supports the no-wrong cheat", () => {
    const session = new ChallengeSession();
    session.start(1);
    expect(session.toggleCheat("noWrong")).toBe(true);
    expect(session.press("D4")).toBe("no-wrong");
    expect(session.mistakes).toBe(0);
    expect(session.progress).toBe(0);
  });

  it("skips levels, advances and labels endless play", () => {
    const session = new ChallengeSession();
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

  it("saves and reloads campaign progress", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
    });

    expect(loadProgress()).toEqual(freshProgress());
    saveProgress({ schema: 1, level: 12, bestLevel: 11, bestScore: 87 });
    const loaded = loadProgress();
    expect(loaded.level).toBe(12);
    expect(loaded.bestLevel).toBe(11);
    expect(loaded.bestScore).toBe(87);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.virtual-piano",
      JSON.stringify({ schema: 1, level: 12, bestLevel: 11, bestScore: 87 }),
    );
    const session = new ChallengeSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestLevel).toBe(11);
    expect(session.bestScore).toBe(87);
    session.press(session.targetNote ?? "");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.progress).toBe(0);
    expect(session.mistakes).toBe(0);
    expect(session.over).toBe(false);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.virtual-piano") ?? "{}") as {
      level?: number;
      bestLevel?: number;
      bestScore?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.bestLevel).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
