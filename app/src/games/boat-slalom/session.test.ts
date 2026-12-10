import { describe, expect, it, vi } from "vitest";
import { BoatSlalomSession, type BoatProgress, updateProgress } from "./session";

const progress = (): BoatProgress => ({
  schema: 1,
  unlocked: 1,
  bestLevel: 0,
  bestTotals: {},
  bestTotal: null,
});

describe("boat-slalom progress", () => {
  it("unlocks the next level and saves the best total on a clean win", () => {
    const update = updateProgress(progress(), { level: 4, total: 27.5, won: true, assisted: false });
    expect(update.best).toBe(true);
    expect(update.progress.unlocked).toBe(5);
    expect(update.progress.bestLevel).toBe(4);
    expect(update.progress.bestTotals["4"]).toBe(27.5);
    expect(update.progress.bestTotal).toBe(27.5);
  });

  it("keeps a better previous total and still advances", () => {
    const start = { ...progress(), unlocked: 4, bestTotals: { "4": 25 } };
    const update = updateProgress(start, { level: 4, total: 26, won: true, assisted: false });
    expect(update.best).toBe(false);
    expect(update.progress.bestTotals["4"]).toBe(25);
    expect(update.progress.unlocked).toBe(5);
  });

  it("does not advance on a loss or an assisted win", () => {
    const loss = updateProgress(progress(), { level: 2, total: 30, won: false, assisted: false });
    expect(loss.progress.unlocked).toBe(1);
    expect(loss.progress.bestTotals["2"]).toBeUndefined();
    const assisted = updateProgress(progress(), { level: 2, total: 20, won: true, assisted: true });
    expect(assisted.progress.unlocked).toBe(1);
    expect(assisted.progress.bestTotals["2"]).toBeUndefined();
  });
});

describe("boat-slalom session", () => {
  it("does not emit HUD events from the constructor", () => {
    const onHud = vi.fn();
    const session = new BoatSlalomSession({ onHud }, { random: () => 0.9 });
    expect(onHud).not.toHaveBeenCalled();
    expect(session.levelIndex).toBe(1);
  });

  it("starts with the rival when the coin toss says so", () => {
    const session = new BoatSlalomSession({}, { random: () => 0.9 });
    expect(session.order).toEqual([1, 0]);
    expect(session.currentSeat).toBe(1);
    expect(session.startRun()).toBe(false);
    session.advance(1, { left: false, right: false, pointerDir: 0 });
    expect(session.results[1]).not.toBeNull();
    expect(session.currentSeat).toBe(0);
    expect(session.phase).toBe("ready");
  });

  it("finishes a full match with auto-steer", () => {
    const results: number[] = [];
    const session = new BoatSlalomSession(
      { onMatchEnd: () => results.push(1) },
      { random: () => 0.9 },
    );
    session.advance(1, { left: false, right: false, pointerDir: 0 });
    expect(session.startRun()).toBe(true);
    session.toggleCheat("auto");
    let guard = 0;
    while (session.phase !== "done" && guard < 3000) {
      session.advance(0.05, { left: false, right: false, pointerDir: 0 });
      guard += 1;
    }
    expect(session.phase).toBe("done");
    expect(session.results[0]?.done).toBe(true);
    expect(session.results[0]?.assisted).toBe(true);
    expect(session.results[1]?.done).toBe(true);
    expect(results).toEqual([1]);
  }, 60_000);

  it("marks a hinted run as assisted", () => {
    const session = new BoatSlalomSession({}, { random: () => 0.1 });
    expect(session.startRun()).toBe(true);
    expect(session.localRun?.assisted).toBe(false);
    expect(session.hint()).toBe(true);
    expect(session.localRun?.assisted).toBe(true);
    expect(session.localRun?.hintTime).toBeGreaterThan(0);
  });

  it("locks endless levels until they are unlocked", () => {
    const session = new BoatSlalomSession({}, { random: () => 0.1 });
    expect(session.canNavigate(100)).toBe(true);
    expect(session.canNavigate(101)).toBe(false);
    expect(session.goTo(101)).toBe(false);
    expect(session.goTo(100)).toBe(true);
    expect(session.levelIndex).toBe(100);
    expect(session.endless).toBe(false);
  });
});
