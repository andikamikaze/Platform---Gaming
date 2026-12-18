// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { BeatMakerSession, freshProgress } from "./session";

describe("beat-maker session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts on the saved level and scores a target recreation", () => {
    const session = new BeatMakerSession();
    expect(session.levelIndex).toBe(1);
    expect(session.campaignMode).toBe(true);
    expect(session.level.name).toBe("First Pulse");
    expect(session.seq).toEqual([]);

    for (const cell of session.level.seq) session.toggle(cell.r, cell.s);
    const outcome = session.check();
    expect(outcome).not.toBeNull();
    expect(outcome?.score).toBe(100);
    expect(outcome?.passed).toBe(true);
    expect(session.best).toBe(100);
    expect(session.unlocked).toBe(2);

    session.nextLevel();
    expect(session.levelIndex).toBe(2);
    expect(session.seq).toEqual([]);
  });

  it("keeps the legacy scoring when pads are missing or wrong", () => {
    const session = new BeatMakerSession();
    const target = session.level.seq;
    const first = target[0];
    if (first) session.toggle(first.r, first.s);
    const partial = session.check();
    expect(partial?.passed).toBe(false);
    expect(partial?.score).toBe(25);

    session.toggle(7, 15); // one wrong pad
    const withWrong = session.check();
    expect(withWrong?.score).toBe(13);
  });

  it("toggles free play without losing the campaign level", () => {
    const session = new BeatMakerSession();
    session.setMode(false);
    expect(session.campaignMode).toBe(false);
    expect(session.hint()).toBeNull();
    session.setMode(true);
    expect(session.campaignMode).toBe(true);
    expect(session.levelIndex).toBe(1);
  });

  it("starts from a fresh progress record", () => {
    expect(freshProgress()).toEqual({
      schema: 1,
      unlocked: 1,
      completed: {},
      bestScore: {},
      lastLevel: 1,
    });
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.beat-maker",
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        completed: { 4: true },
        bestScore: { 4: 90 },
        lastLevel: 12,
      }),
    );
    const session = new BeatMakerSession();
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.seq).toEqual([]);
    expect(session.campaignMode).toBe(true);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.beat-maker") ?? "{}") as {
      unlocked?: number;
      lastLevel?: number;
      bestScore?: Record<string, number>;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.lastLevel).toBe(1);
    expect(stored.bestScore).toEqual({});
  });
});
