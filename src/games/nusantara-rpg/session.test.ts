// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { START } from "./logic";
import { NusantaraSession } from "./session";

const KEY = "gamespace.v2.nusantara-rpg";

describe("NusantaraSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and starts the story over", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, bestScore: 720, victories: 4 }));
    const session = new NusantaraSession();
    expect(session.bestScore).toBe(720);

    session.stage = 2;
    session.score = 999;
    session.mode = "done";
    session.clueKnown = true;
    session.herbs = 3;

    session.newGame();
    expect(session.bestScore).toBe(0);
    expect(session.stage).toBe(1);
    expect(session.score).toBe(0);
    expect(session.mode).toBe("explore");
    expect(session.pos).toEqual({ ...START });
    expect(session.clueKnown).toBe(false);
    expect(session.herbs).toBe(1);
    expect(session.battle).toBeNull();

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      bestScore?: number;
      victories?: number;
    };
    expect(stored.bestScore).toBe(0);
    expect(stored.victories).toBe(0);
  });
});
