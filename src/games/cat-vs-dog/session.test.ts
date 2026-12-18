// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { mulberry32 } from "./logic";
import { CatVsDogSession } from "./session";

const KEY = "gamespace.v2.cat-vs-dog";

beforeEach(() => {
  localStorage.clear();
});

describe("cat-vs-dog session", () => {
  it("plays a full campaign duel to the end with auto-aim", () => {
    const session = new CatVsDogSession({}, { random: mulberry32(42) });
    expect(session.state.phase).toBe("pick");
    session.pick("cat");
    expect(session.state.phase).toBe("aim");

    let guard = 0;
    while (!session.over && guard < 20000) {
      guard += 1;
      if (session.canAim) {
        session.autoAim();
        session.throwNow();
      }
      session.advance(16);
    }

    expect(guard).toBeLessThan(20000);
    expect(session.over).toBe(true);
    expect(session.state.winner).not.toBeNull();
    expect(session.campaignResult).not.toBeNull();
  });

  it("loads any campaign level and resets the duel", () => {
    const session = new CatVsDogSession({}, { random: mulberry32(7) });
    expect(session.goTo(150)).toBe(true);
    expect(session.levelIndex).toBe(150);
    expect(session.level.endless).toBe(true);
    expect(session.state.phase).toBe("aim"); // endless levels fix the character
    expect(session.goTo(0)).toBe(false);
    session.restart();
    expect(session.levelIndex).toBe(150);
    expect(session.playerThrows).toBe(0);
  });
});

describe("CatVsDogSession new game", () => {
  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, level: 12, bestLevel: 11, wins: 6, losses: 4 }),
    );
    const session = new CatVsDogSession({}, { random: mulberry32(5) });
    expect(session.levelIndex).toBe(12);
    expect(session.wins).toBe(6);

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
