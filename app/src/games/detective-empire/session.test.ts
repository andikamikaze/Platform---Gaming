import { describe, expect, it, vi } from "vitest";
import { DetectiveSession } from "./session";

describe("detective-empire session", () => {
  it("does not emit HUD or result events from the constructor", () => {
    const onHud = vi.fn();
    const onResult = vi.fn();
    new DetectiveSession({ onHud, onResult });
    expect(onHud).not.toHaveBeenCalled();
    expect(onResult).not.toHaveBeenCalled();
  });

  it("reports a win once and unlocks the next level", () => {
    const onResult = vi.fn();
    const session = new DetectiveSession({ onResult });
    session.state.money = session.state.targetMoney + 10000;

    session.advance();
    expect(onResult).toHaveBeenCalledTimes(1);
    const info = onResult.mock.calls[0]?.[0] as { won: boolean } | undefined;
    expect(info?.won).toBe(true);
    expect(session.unlocked).toBe(2);

    session.advance();
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it("replays the same level after a loss", () => {
    const session = new DetectiveSession();
    const level = session.levelIndex;
    session.state.money = 10;
    session.advance();
    expect(session.state.result).toBe("lose");

    session.next();
    expect(session.levelIndex).toBe(level);
    expect(session.state.money).toBe(session.level.startMoney);
    expect(session.state.gameOver).toBe(false);
  });

  it("emits HUD updates for agency actions", () => {
    const onHud = vi.fn();
    const session = new DetectiveSession({ onHud });
    session.hire();
    expect(onHud).toHaveBeenCalledTimes(1);
    expect(session.state.detectives).toHaveLength(1);
  });
});
