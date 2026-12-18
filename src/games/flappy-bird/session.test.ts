// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { CLEAR_DELAY, DEATH_DELAY, STEP } from "./logic";
import { FlappyBirdSession, type FlapResult } from "./session";

const KEY = "gamespace.v2.flappy-bird";

function results(): { list: FlapResult[]; session: FlappyBirdSession } {
  const list: FlapResult[] = [];
  const session = new FlappyBirdSession({ onResult: (result) => list.push(result) });
  return { list, session };
}

function forceClear(session: FlappyBirdSession): void {
  session.state.passed = session.target;
  session.state.phase = "clear";
  session.state.clearT = CLEAR_DELAY;
  session.advance(STEP);
}

function forceDeath(session: FlappyBirdSession, passed: number): void {
  session.state.passed = passed;
  session.state.phase = "over";
  session.state.bird.alive = false;
  session.state.deadT = DEATH_DELAY;
  session.advance(STEP);
}

describe("FlappyBirdSession progress", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts fresh without a save", () => {
    const { session } = results();
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.bestLevel).toBe(0);
    expect(session.clears).toBe(0);
    expect(session.muted).toBe(false);
  });

  it("resumes a saved campaign", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestLevel: 11, bestScore: 300, clears: 7, muted: true }),
    );
    const { session } = results();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(300);
    expect(session.bestLevel).toBe(11);
    expect(session.clears).toBe(7);
    expect(session.muted).toBe(true);
  });

  it("ignores a save from another schema", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 99, unlocked: 50, bestScore: 900 }));
    const { session } = results();
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
  });

  it("unlocks the next level and saves the best on a clear", () => {
    const { list, session } = results();
    forceClear(session);
    expect(list).toHaveLength(1);
    expect(list[0]?.kind).toBe("clear");
    expect(list[0]?.cleared).toBe(true);
    expect(session.levelIndex).toBe(1);
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      clears?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(2);
    expect(stored.clears).toBe(1);
    expect(stored.bestScore).toBe(session.target);
  });

  it("does not save a cheated clear to best", () => {
    const { list, session } = results();
    session.toggleCheat("god");
    forceClear(session);
    expect(list[0]?.cheated).toBe(true);
    expect(session.bestScore).toBe(0);
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { bestScore?: number };
    expect(stored.bestScore).toBe(0);
  });

  it("does not save practice jumps", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 5, clears: 2, muted: false }));
    const { session } = results();
    session.cheatGoTo(20);
    forceClear(session);
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { unlocked?: number; clears?: number };
    expect(stored.unlocked).toBe(5);
    expect(stored.clears).toBe(2);
  });

  it("records the endless best and medal", () => {
    const { list, session } = results();
    session.start("endless");
    forceDeath(session, 26);
    expect(list[0]?.endless).toBe(true);
    expect(list[0]?.medal).toBe("silver");
    expect(session.bestScore).toBe(26);
  });

  it("keeps campaign medals out of the result", () => {
    const { list, session } = results();
    forceDeath(session, 12);
    expect(list[0]?.medal).toBeNull();
    expect(session.bestScore).toBe(12);
  });

  it("wipes progress on new game but keeps the mute setting", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 9, bestLevel: 8, bestScore: 120, clears: 4, muted: true }),
    );
    const { session } = results();
    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.bestLevel).toBe(0);
    expect(session.clears).toBe(0);
    expect(session.muted).toBe(true);
  });

  it("persists the mute toggle", () => {
    const { session } = results();
    expect(session.toggleMuted()).toBe(true);
    expect(session.muted).toBe(true);
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { muted?: boolean };
    expect(stored.muted).toBe(true);
  });
});
