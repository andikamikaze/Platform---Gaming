import { describe, expect, it } from "vitest";
import { accessibleScrews, solveState } from "./logic";
import { ScrewOutSession } from "./session";

describe("screw-out session", () => {
  it("starts a solo run on the requested level", () => {
    const session = new ScrewOutSession();
    expect(session.phase).toBe("ready");
    session.start("solo", 1);
    expect(session.phase).toBe("playing");
    expect(session.levelIndex).toBe(1);
    expect(session.timeLeft).toBeGreaterThan(0);
    expect(session.panels.length).toBeGreaterThan(0);
  });

  it("turns an accessible screw into score and tray state", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    const move = accessibleScrews(session.boardState)[0];
    expect(move).toBeDefined();
    if (!move) return;
    const result = session.pick(move.pi, move.si);
    expect(result.ok).toBe(true);
    expect(session.scores[0]).toBeGreaterThan(0);
  });

  it("counts down and ends when the clock hits zero", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    const total = session.timeLeft;
    session.tick(1000);
    expect(session.timeLeft).toBeLessThan(total);
    session.tick(total * 1000);
    expect(session.phase).toBe("over");
    expect(session.endReason).toBe("time");
  });

  it("freezes the clock while paused or timer-frozen", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    const before = session.timeLeft;
    session.pause(true);
    session.tick(5000);
    expect(session.timeLeft).toBe(before);
    session.pause(false);
    session.tick(5000);
    expect(session.timeLeft).toBeLessThan(before);

    session.toggleFreeze();
    const frozen = session.timeLeft;
    session.tick(5000);
    expect(session.timeLeft).toBe(frozen);
  });

  it("spends hints and applies the tray/time cheats", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    expect(session.hint()).not.toBeNull();
    expect(session.hintsLeft).toBe(2);
    const before = session.timeLeft;
    session.addTime();
    expect(session.timeLeft).toBeGreaterThan(before);
    session.emptyTray();
    expect(session.slots).toEqual([]);
    expect(session.cheated).toBe(true);
  });

  it("skips ahead and unlocks the next level", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    session.skipLevel();
    expect(session.levelIndex).toBe(2);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
    expect(session.phase).toBe("playing");
  });

  it("clears a whole level by following the solver", () => {
    const session = new ScrewOutSession();
    session.start("solo", 1);
    for (let guard = 0; guard < 200 && session.phase === "playing"; guard += 1) {
      const info = solveState(session.boardState);
      expect(info.solvable).toBe(true);
      const move = info.firstMove;
      if (!move) break;
      expect(session.pick(move.pi, move.si).ok).toBe(true);
    }
    expect(session.phase).toBe("between");
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
  });

  it("alternates turns in vs-bot games", () => {
    const session = new ScrewOutSession();
    session.start("bot", 1);
    expect(session.turn).toBe(0);
    const move = accessibleScrews(session.boardState)[0];
    if (move) session.pick(move.pi, move.si);
    if (session.phase === "playing") expect(session.turn).toBe(1);
  });
});
