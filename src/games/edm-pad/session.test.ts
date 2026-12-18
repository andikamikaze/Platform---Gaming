// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { EdmPadSession } from "./session";

describe("edm-pad session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts from saved progress", () => {
    localStorage.setItem(
      "gamespace.v2.edm-pad",
      JSON.stringify({ schema: 1, unlocked: 9, bestLevel: 8, bestScore: 55, loops: [] }),
    );
    const session = new EdmPadSession();
    expect(session.levelIndex).toBe(9);
    expect(session.bestLevel).toBe(8);
    expect(session.bestScore).toBe(55);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.edm-pad",
      JSON.stringify({
        schema: 1,
        unlocked: 9,
        bestLevel: 8,
        bestScore: 55,
        loops: [{ id: 1, name: "Loop 1", hits: [{ step: 0, pad: 0 }] }],
      }),
    );
    const session = new EdmPadSession();
    expect(session.levelIndex).toBe(9);
    expect(session.savedLoops).toHaveLength(1);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.savedLoops).toHaveLength(0);
    expect(session.mode).toBe("battle");
    expect(session.lives).toBe(3);
    expect(session.score).toBe(0);
    expect(session.phase).toBe("preview");

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.edm-pad") ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestScore?: number;
      loops?: unknown[];
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
    expect(stored.bestScore).toBe(0);
    expect(stored.loops).toEqual([]);
  });
});
