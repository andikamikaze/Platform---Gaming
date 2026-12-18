// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PairsMemorySession } from "./session";

function fakeClock(): { now: () => number; advance: (ms: number) => void } {
  let current = 0;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

function flipMiss(session: PairsMemorySession): void {
  const deck = session.deck;
  const first = deck.findIndex((_, index) => !session.matched.includes(index) && !session.open.includes(index));
  const card = deck[first];
  const second = deck.findIndex(
    (value, index) =>
      index > first && value !== card && !session.matched.includes(index) && !session.open.includes(index),
  );
  session.flip(first);
  session.flip(second);
  session.resolveMiss();
}

describe("pairs memory session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("matches every pair and records a win with a best score", () => {
    const clock = fakeClock();
    const wins: number[] = [];
    const session = new PairsMemorySession({ onWin: (result) => wins.push(result.level) }, clock.now);

    const pairs = new Map<number, number[]>();
    session.deck.forEach((card, index) => {
      const list = pairs.get(card) ?? [];
      list.push(index);
      pairs.set(card, list);
    });
    for (const [a, b] of pairs.values()) {
      if (a === undefined || b === undefined) continue;
      session.flip(a);
      session.flip(b);
    }

    expect(session.over).toBe(true);
    expect(session.won).toBe(true);
    expect(wins).toEqual([1]);
    expect(session.best?.moves).toBe(2);
  });

  it("loses when the clock runs out", () => {
    const clock = fakeClock();
    const reasons: string[] = [];
    const session = new PairsMemorySession({ onLose: (result) => reasons.push(result.reason) }, clock.now);
    clock.advance(46_000);
    session.tick();
    expect(session.over).toBe(true);
    expect(reasons[0]).toContain("Time ran out");
  });

  it("loses when the move budget is used up", () => {
    const clock = fakeClock();
    let loses = 0;
    const session = new PairsMemorySession({ onLose: () => { loses += 1; } }, clock.now);
    for (let attempt = 0; attempt < session.moveLimit; attempt += 1) flipMiss(session);
    expect(session.over).toBe(true);
    expect(loses).toBe(1);
  });

  it("does not advance the clock while paused", () => {
    const clock = fakeClock();
    const session = new PairsMemorySession({}, clock.now);
    clock.advance(10_000);
    session.tick();
    session.pause(true);
    clock.advance(30_000);
    session.pause(false);
    session.tick();
    expect(session.timeSec).toBe(10);
  });

  it("flags a cheat win and keeps progress locked", () => {
    const clock = fakeClock();
    const results: boolean[] = [];
    const session = new PairsMemorySession({ onWin: (result) => results.push(result.cheated) }, clock.now);
    session.matchPairCheat();
    session.matchPairCheat();
    expect(session.over).toBe(true);
    expect(results).toEqual([true]);
    expect(session.best).toBeNull();
  });

  it("applies the time and move cheats", () => {
    const clock = fakeClock();
    const session = new PairsMemorySession({}, clock.now);
    clock.advance(20_000);
    session.tick();
    expect(session.timeSec).toBe(20);
    session.addTime(30);
    expect(session.timeSec).toBe(0);

    flipMiss(session);
    expect(session.moves).toBe(1);
    session.resetMoves();
    expect(session.moves).toBe(0);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.pairs-memory",
      JSON.stringify({ schema: 1, unlocked: 9, best: { 3: { moves: 4, timeSec: 9 } } }),
    );
    const clock = fakeClock();
    const session = new PairsMemorySession({}, clock.now);
    expect(session.levelIndex).toBe(9);
    clock.advance(5_000);
    session.tick();
    expect(session.timeSec).toBe(5);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.best).toBeNull();
    expect(session.timeSec).toBe(0);
    expect(session.over).toBe(false);
    expect(session.matched).toEqual([]);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.pairs-memory") ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
