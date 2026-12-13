import { describe, expect, it } from "vitest";
import { SIZE, findMatches, swapped } from "./logic";
import { FoodMatchSession } from "./session";

describe("food-match-swipe session", () => {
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
});
