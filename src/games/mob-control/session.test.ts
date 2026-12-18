// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { type MobResult, MobSession, updateProgress } from "./session";

describe("mob-control session", () => {
  it("starts ready on an unlocked level", () => {
    const session = new MobSession();
    expect(session.phase).toBe("ready");
    expect(session.levelIndex).toBeGreaterThanOrEqual(1);
    expect(session.sim.units).toEqual([]);
  });

  it("begins the opening phase", () => {
    const session = new MobSession();
    session.begin();
    expect(session.phase).toBe("opening");
    expect(session.sim.first).toBe(session.level.first);
  });

  it("does not advance while frozen", () => {
    const session = new MobSession();
    session.begin();
    session.setFrozen(true);
    const before = session.sim.t;
    session.update(0.5, { move: 0, aim: 0, firing: false });
    expect(session.sim.t).toBe(before);
    session.setFrozen(false);
    session.update(0.1, { move: 0, aim: 0, firing: false });
    expect(session.sim.t).toBeGreaterThan(before);
  });

  it("finishes the round when the enemy base falls", () => {
    const results: MobResult[] = [];
    const session = new MobSession({ onResult: (result) => results.push(result) });
    session.begin();
    session.applyCheatAction("winmap");
    session.update(0.05, { move: 0, aim: 0, firing: false });
    expect(session.phase).toBe("end");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.winner).toBe(0);
    expect(results[0]?.cheated).toBe(true);
    expect(session.result?.cheated).toBe(true);
  });

  it("marks cheat runs as assisted", () => {
    const session = new MobSession();
    expect(session.assisted).toBe(false);
    expect(session.toggleCheat("rapid")).toBe(true);
    expect(session.assisted).toBe(true);
    expect(session.cheatEnabled("rapid")).toBe(true);
    expect(session.toggleCheat("rapid")).toBe(false);
    // The cheat was used this round even though it is off again.
    expect(session.assisted).toBe(true);
  });

  it("navigates campaign and endless levels within the unlocked range", () => {
    const session = new MobSession();
    expect(session.canNavigate(1)).toBe(true);
    expect(session.canNavigate(100)).toBe(true);
    expect(session.canNavigate(101)).toBe(false);
    expect(session.goTo(101)).toBe(false);
    expect(session.goTo(3)).toBe(true);
    expect(session.levelIndex).toBe(3);
    session.next();
    expect(session.levelIndex).toBe(4);
  });
});

describe("mob-control new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      "gamespace.v2.mob-control",
      JSON.stringify({ schema: 1, unlocked: 12, bestLevel: 11, bestScore: 300 }),
    );
    const session = new MobSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(300);
    session.toggleCheat("rapid");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.cheats.rapid).toBe(false);
    expect(session.sim.score[0]).toBe(0);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.mob-control") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});

describe("mob-control progress", () => {
  const base = { schema: 1, unlocked: 3, bestLevel: 2, bestScore: 100 };

  it("unlocks the next level on a win", () => {
    const update = updateProgress(base, { level: 3, score: 150, won: true, cheated: false });
    expect(update.progress.unlocked).toBe(4);
    expect(update.progress.bestLevel).toBe(3);
    expect(update.progress.bestScore).toBe(150);
    expect(update.best).toBe(true);
  });

  it("does not unlock on a loss but records the best score", () => {
    const update = updateProgress(base, { level: 3, score: 120, won: false, cheated: false });
    expect(update.progress.unlocked).toBe(3);
    expect(update.progress.bestLevel).toBe(2);
    expect(update.progress.bestScore).toBe(120);
  });

  it("never saves a cheat run", () => {
    const update = updateProgress(base, { level: 3, score: 9999, won: true, cheated: true });
    expect(update.progress).toEqual(base);
    expect(update.best).toBe(false);
  });
});
