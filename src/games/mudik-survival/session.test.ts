// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MudikSession } from "./session";

const KEY = "gamespace.v2.mudik-survival";

describe("MudikSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to the vehicle picker", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        bestScore: 350,
        runs: 5,
        finishes: 2,
        unlocked: ["motor", "mobil", "bus", "kereta"],
      }),
    );
    localStorage.setItem(`${KEY}.seed`, "42");
    const session = new MudikSession();
    expect(session.bestScore).toBe(350);
    expect(session.isUnlocked("bus")).toBe(true);

    session.newGame();
    expect(session.bestScore).toBe(0);
    expect(session.isUnlocked("bus")).toBe(false);
    expect(session.isUnlocked("kereta")).toBe(false);
    expect(session.phase).toBe("pickVehicle");
    expect(session.run).toBeNull();
    expect(session.score).toBe(0);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      bestScore?: number;
      unlocked?: string[];
    };
    expect(stored.bestScore).toBe(0);
    expect(stored.unlocked).toEqual(["motor", "mobil"]);
    expect(localStorage.getItem(`${KEY}.seed`)).toBeNull();
  });
});
