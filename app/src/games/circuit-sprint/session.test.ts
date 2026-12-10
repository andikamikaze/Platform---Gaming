import { describe, expect, it } from "vitest";
import { CircuitSprintSession, type CircuitResult } from "./session";

describe("circuit-sprint session", () => {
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
});
