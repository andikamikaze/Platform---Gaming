import { beforeEach, describe, expect, it } from "vitest";
import { growthMsFor } from "./logic";
import { AgricultureSession, type EmpireResultInfo } from "./session";

beforeEach(() => {
  globalThis.localStorage?.clear();
});

function winCleanly(session: AgricultureSession, results: EmpireResultInfo[]): void {
  session.state.money = session.level.targetMoney + 100;
  session.selectTool("wheat");
  session.interactAt(0);
  session.tick(growthMsFor(session.level, "wheat"));
  session.selectTool("harvest");
  session.interactAt(0);
  expect(results).toHaveLength(1);
}

describe("agriculture-empire session", () => {
  it("stays silent in the constructor (the scene is not attached yet)", () => {
    let hud = 0;
    const session = new AgricultureSession({ onHud: () => (hud += 1) });
    expect(hud).toBe(0);
    expect(session.levelIndex).toBe(1);
    expect(session.state.phase).toBe("play");
    expect(session.endless).toBe(false);
  });

  it("records a best and unlocks the next level on a clean win", () => {
    const results: EmpireResultInfo[] = [];
    const session = new AgricultureSession({ onResult: (info) => results.push(info) });
    winCleanly(session, results);
    const result = results[0];
    expect(result?.won).toBe(true);
    expect(result?.reason).toBe("target");
    expect(result?.cheated).toBe(false);
    expect(result?.newBest).toBe(true);
    expect(session.unlocked).toBe(2);
    expect(session.best).toBe(result?.money);
  });

  it("does not record progress after a cheated win", () => {
    const results: EmpireResultInfo[] = [];
    const session = new AgricultureSession({ onResult: (info) => results.push(info) });
    session.applyCheat("win");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();
  });

  it("reports a lost season without unlocking", () => {
    const results: EmpireResultInfo[] = [];
    const session = new AgricultureSession({ onResult: (info) => results.push(info) });
    session.tick(session.level.timeLimitSec * 1000);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(false);
    expect(results[0]?.reason).toBe("time");
    expect(session.unlocked).toBe(1);
  });

  it("restarts the same level and moves on to the next one", () => {
    const session = new AgricultureSession();
    session.state.money = 1;
    session.restart();
    expect(session.state.money).toBe(session.level.startMoney);
    session.next();
    expect(session.levelIndex).toBe(2);
    session.prev();
    expect(session.levelIndex).toBe(1);
  });
});
