// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { FIXED_DT, autopilotInput } from "./logic";
import { CarDrivingSession, type RunResult, freshProgress, updateProgress } from "./session";

const KEY = "gamespace.v2.car-driving-simulator";

describe("car-driving-simulator progress", () => {
  it("unlocks the next level and saves the best score on a win", () => {
    const update = updateProgress(freshProgress(), { level: 4, score: 120, won: true });
    expect(update.best).toBe(true);
    expect(update.progress.unlocked).toBe(5);
    expect(update.progress.bestLevel).toBe(4);
    expect(update.progress.bestScore).toBe(120);
    expect(update.progress.clears).toBe(1);
  });

  it("keeps a better previous score but still advances on a win", () => {
    const start = { ...freshProgress(), unlocked: 4, bestScore: 200 };
    const update = updateProgress(start, { level: 4, score: 150, won: true });
    expect(update.best).toBe(false);
    expect(update.progress.bestScore).toBe(200);
    expect(update.progress.unlocked).toBe(5);
  });

  it("does not advance on a loss but can still raise the best score", () => {
    const loss = updateProgress(freshProgress(), { level: 2, score: 90, won: false });
    expect(loss.progress.unlocked).toBe(1);
    expect(loss.progress.bestLevel).toBe(0);
    expect(loss.progress.bestScore).toBe(90);
    expect(loss.progress.clears).toBe(0);
    expect(loss.best).toBe(true);
  });
});

describe("car-driving-simulator session", () => {
  it("does not emit HUD events from the constructor", () => {
    let hudCalls = 0;
    const session = new CarDrivingSession({ onHud: () => (hudCalls += 1) });
    expect(hudCalls).toBe(0);
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("ready");
    expect(session.state).toBeNull();
  });

  it("only navigates to unlocked levels", () => {
    const session = new CarDrivingSession();
    expect(session.canNavigate(1)).toBe(true);
    expect(session.canNavigate(100)).toBe(true);
    expect(session.canNavigate(101)).toBe(false);
    expect(session.goTo(101)).toBe(false);
    expect(session.levelIndex).toBe(1);
  });

  it("starts a run and wins level 1 with the autopilot", () => {
    const results: RunResult[] = [];
    const session = new CarDrivingSession({ onResult: (result) => results.push(result) });
    expect(session.start()).toBe(true);
    expect(session.phase).toBe("running");
    expect(session.start()).toBe(false);

    let guard = 0;
    while (session.phase === "running" && guard < 5000) {
      guard += 1;
      const state = session.state;
      if (!state) break;
      session.advance(FIXED_DT, autopilotInput(session.level, state));
    }

    expect(session.phase).toBe("won");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.reason).toBe("target");
    expect(session.unlocked).toBe(2);
    expect(session.bestScore).toBeGreaterThan(0);
  });
});

describe("car-driving-simulator new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 8, bestLevel: 7, bestScore: 260, clears: 3 }),
    );
    const session = new CarDrivingSession();
    expect(session.levelIndex).toBe(8);
    expect(session.unlocked).toBe(8);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.phase).toBe("ready");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    localStorage.clear();
  });
});
