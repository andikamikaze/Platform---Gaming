import { describe, expect, it } from "vitest";
import { TruckSession, type TruckResult, formatTime, freshProgress } from "./session";

describe("truck-simulator progress", () => {
  it("starts from a fresh progress and formats time like the legacy HUD", () => {
    expect(freshProgress()).toEqual({ schema: 1, unlocked: 1, bestScore: 0, bestLevel: 0, clears: 0 });
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(9.2)).toBe("0:10");
    expect(formatTime(61)).toBe("1:01");
    expect(formatTime(-3)).toBe("0:00");
  });

  it("does not emit HUD events from the constructor", () => {
    let calls = 0;
    const session = new TruckSession({ onHud: () => (calls += 1) });
    expect(calls).toBe(0);
    expect(session.phase).toBe("intro");
    expect(session.levelIndex).toBe(1);
    expect(session.state.timeLeftSec).toBe(session.level.timeLimitSec);
  });

  it("starts only from the intro and delivers level 1 cargo", () => {
    const results: TruckResult[] = [];
    const session = new TruckSession({ onResult: (result) => results.push(result) });
    expect(session.start()).toBe(true);
    expect(session.start()).toBe(false);
    expect(session.phase).toBe("running");

    const job = session.level.jobs[0];
    if (!job) throw new Error("missing job");
    session.state.truck.x = job.cargo.x;
    session.state.truck.y = job.cargo.y;
    session.advance(1 / 60, {});
    expect(session.state.cargo.collected).toBe(true);

    session.state.truck.x = job.drop.x;
    session.state.truck.y = job.drop.y;
    session.advance(1 / 60, {});
    expect(session.phase).toBe("won");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.reason).toBe("delivered");
    expect(results[0]?.score).toBeGreaterThanOrEqual(100);
    expect(session.unlocked).toBe(2);
  });

  it("fails when the clock hits zero", () => {
    const results: TruckResult[] = [];
    const session = new TruckSession({ onResult: (result) => results.push(result) });
    session.start();
    session.state.timeLeftSec = 0.05;
    session.advance(0.1, {});
    expect(session.phase).toBe("lost");
    expect(results[0]?.reason).toBe("time");
  });

  it("restarts into the running phase and advances levels on demand", () => {
    const session = new TruckSession();
    session.restart();
    expect(session.phase).toBe("running");
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("running");
    expect(session.state.delivered).toBe(0);
  });
});
