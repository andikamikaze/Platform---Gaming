// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MonopolySession, type MonopolyResult } from "./session";

const KEY = "gamespace.v2.monopoly";

describe("monopoly session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("emits no HUD or result events from the constructor", () => {
    let hudCalls = 0;
    let result: MonopolyResult | null = null;
    const session = new MonopolySession({
      onHud: () => {
        hudCalls += 1;
      },
      onResult: (value) => {
        result = value;
      },
    });
    expect(hudCalls).toBe(0);
    expect(result).toBeNull();
    expect(session.levelIndex).toBe(1);
    expect(session.state.tiles).toHaveLength(40);
  });

  it("runs the auto clock until the human has a decision", () => {
    const session = new MonopolySession();
    session.state.turn = 0;
    session.state.phase = "roll";
    session.state.auto = null;
    expect(session.dispatchHuman({ type: "roll" })).toBe(true);
    expect(session.state.phase).toBe("rolling");
    let steps = 0;
    while (session.needsAuto && steps < 20000) {
      expect(session.runAuto()).toBe(true);
      steps += 1;
    }
    expect(steps).toBeLessThan(20000);
    expect(["buy", "roll", "over"]).toContain(session.state.phase);
  });

  it("records a cheated win and unlocks the next level", () => {
    let result: MonopolyResult | undefined;
    const session = new MonopolySession({ onResult: (value) => (result = value) });
    expect(session.dispatchHuman({ type: "cheat", op: "win" })).toBe(true);
    expect(result).toBeDefined();
    expect(result?.won).toBe(true);
    expect(result?.cheated).toBe(true);
    expect(result?.best).toBe(false);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
  });

  it("returns a hint for the current situation", () => {
    const session = new MonopolySession();
    expect(session.hint().length).toBeGreaterThan(0);
    expect(session.bestLabel).toBe("\u2014");
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 8,
        completed: 7,
        selected: 5,
        bestByLevel: { "5": 1200 },
      }),
    );
    const session = new MonopolySession();
    expect(session.levelIndex).toBe(5);
    expect(session.unlocked).toBe(8);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLabel).toBe("\u2014");
    expect(session.over).toBe(false);
    expect(session.state.tiles).toHaveLength(40);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      completed?: number;
      selected?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.completed).toBe(0);
    expect(stored.selected).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
