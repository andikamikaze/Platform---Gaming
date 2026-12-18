// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { CircuitSprintSession, type CircuitResult } from "./session";

const KEY = "gamespace.v2.circuit-sprint";

describe("circuit-sprint session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("runs countdown, race and result without throwing", () => {
    let result: CircuitResult | null = null;
    const session = new CircuitSprintSession({ onResult: (value) => (result = value) });
    expect(session.phase).toBe("count");
    session.cheats.auto = true;

    for (let ms = 0; ms < 120_000 && !result; ms += 16) {
      session.advance(16);
    }

    expect(result).not.toBeNull();
    expect(session.phase).toBe("over");
    const finished = result as CircuitResult | null;
    expect(finished?.order).toHaveLength(3);
    expect(finished?.position).toBeGreaterThanOrEqual(1);
    expect(finished?.position).toBeLessThanOrEqual(3);
  }, 60_000);

  it("only navigates to unlocked levels", () => {
    const session = new CircuitSprintSession();
    expect(session.canNavigate(1)).toBe(true);
    expect(session.canNavigate(0)).toBe(false);
    expect(session.canNavigate(session.unlocked + 1)).toBe(false);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        cleared: 11,
        bestByLevel: { "5": 42.5 },
        bestOverall: 40.2,
      }),
    );
    const session = new CircuitSprintSession();
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);
    expect(session.bestOverall).toBe(40.2);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.cleared).toBe(0);
    expect(session.bestOverall).toBeNull();
    expect(session.bestForLevel(5)).toBeNull();

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { unlocked?: number };
    expect(stored.unlocked).toBe(1);
  });
});
