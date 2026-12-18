// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { ImposterSession } from "./session";

const KEY = "gamespace.v2.imposter";

describe("ImposterSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, highestCleared: 7, endlessBest: 100 }),
    );
    const session = new ImposterSession();
    expect(session.levelNum).toBe(8);
    expect(session.highestCleared).toBe(7);

    session.newGame();
    expect(session.levelNum).toBe(1);
    expect(session.highestCleared).toBe(0);
    expect(session.phase).toBe("reveal");
    expect(session.game.level.id).toBe(1);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      highestCleared?: number;
      endlessBest?: number;
    };
    expect(stored.highestCleared).toBe(0);
    expect(stored.endlessBest).toBe(100);
  });
});
