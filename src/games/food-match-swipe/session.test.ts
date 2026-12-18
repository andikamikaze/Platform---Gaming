// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { SIZE, findMatches, swapped } from "./logic";
import { FoodMatchSession } from "./session";

const KEY = "gamespace.v2.food-match-swipe";

describe("food-match-swipe session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("deals level 1 and plays a greedy run to a win", () => {
    const session = new FoodMatchSession();
    expect(session.levelIndex).toBe(1);
    expect(session.board.flat().every((cell) => cell !== null)).toBe(true);

    let guard = 0;
    while (session.phase !== "over" && guard < 200) {
      guard += 1;
      if (session.phase === "resolving") {
        session.resolveStep();
        continue;
      }
      const move = session.hint();
      expect(move).not.toBeNull();
      if (!move) break;
      expect(session.swap(move.r1, move.c1, move.r2, move.c2)).toBe("ok");
    }

    expect(session.phase).toBe("over");
    expect(session.winner).toBe("win");
    expect(session.collected).toBeGreaterThanOrEqual(session.goal);
  });

  it("rejects a swap that makes no match without spending a move", () => {
    const session = new FoodMatchSession();
    let rejected = false;
    for (let r = 0; r < SIZE && !rejected; r += 1) {
      for (let c = 0; c < SIZE && !rejected; c += 1) {
        for (const [r2, c2] of [
          [r, c + 1],
          [r + 1, c],
        ] as const) {
          if (r2 >= SIZE || c2 >= SIZE) continue;
          if (findMatches(swapped(session.board, r, c, r2, c2)).length > 0) continue;
          const moves = session.movesLeft;
          expect(session.swap(r, c, r2, c2)).toBe("rejected");
          expect(session.movesLeft).toBe(moves);
          expect(session.message).toBe("That swap makes no match");
          rejected = true;
          break;
        }
      }
    }
    expect(rejected).toBe(true);
  });

  it("applies the legacy cheats", () => {
    const session = new FoodMatchSession();
    const moves = session.movesLeft;
    session.addMoves(5);
    expect(session.movesLeft).toBe(moves + 5);
    expect(session.cheated).toBe(true);

    expect(session.toggleUnlimited()).toBe(true);
    const move = session.hint();
    expect(move).not.toBeNull();
    if (move) {
      const before = session.movesLeft;
      expect(session.swap(move.r1, move.c1, move.r2, move.c2)).toBe("ok");
      expect(session.movesLeft).toBe(before);
    }
  });

  it("wins instantly with the win cheat and moves on to the next level", () => {
    const session = new FoodMatchSession();
    session.winCheat();
    expect(session.phase).toBe("over");
    expect(session.winner).toBe("win");
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("playing");
  });

  it("wipes saved progress and restarts at level 1 on new game", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 7, bestScore: 90 }));
    const session = new FoodMatchSession();
    expect(session.levelIndex).toBe(7);
    expect(session.bestScore).toBe(90);
    session.winCheat();
    expect(session.phase).toBe("over");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlockedLevel).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.score).toBe(0);
    expect(session.collected).toBe(0);
    expect(session.phase).toBe("playing");
    expect(session.winner).toBeNull();

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
