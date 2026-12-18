// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { CatsWarsSession, seededRandom } from "./session";

const KEY = "gamespace.v2.cats-wars";

describe("CatsWarsSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, level: 9, bestLevel: 8, wins: 5, losses: 2 }),
    );
    const session = new CatsWarsSession({}, { random: seededRandom(7) });
    expect(session.levelIndex).toBe(9);
    expect(session.wins).toBe(5);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.wins).toBe(0);
    expect(session.losses).toBe(0);
    expect(session.over).toBe(false);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      level?: number;
      wins?: number;
    };
    expect(stored.level).toBe(1);
    expect(stored.wins).toBe(0);
  });
});
