import { describe, expect, it } from "vitest";
import { freshRun, mulberry32, resolveLeg, runScore } from "./logic";
import { MudikSession } from "./session";

describe("mudik-survival logic/session", () => {
  it("locked vehicles cannot be picked until unlocked", () => {
    const s = new MudikSession();
    expect(s.pickVehicle("bus")).toBe(false);
    expect(s.pickVehicle("motor")).toBe(true);
    expect(s.phase).toBe("pickDestination");
    s.pickDestination("nelayan");
    expect(s.phase).toBe("pickGoal");
    s.pickGoal("reuni");
    expect(s.run?.legsTotal).toBe(12);
  });

  it("bekal restores stamina when food is available", () => {
    const run = freshRun("mobil", "reuni");
    const before = run.stamina;
    const next = resolveLeg(run, "bekal", mulberry32(9));
    expect(next.stamina).toBeGreaterThan(before);
    expect(next.food).toBeLessThan(80);
    expect(next.pos).toBe(0);
  });

  it("offline shortcut moves two legs and spends more fuel", () => {
    const rng = mulberry32(7);
    const next = resolveLeg(freshRun("motor", "reuni"), "pintasan", rng);
    expect(next.pos).toBe(2);
    expect(next.fuel).toBeLessThan(100);
  });

  it("a careful run can reach the village and unlocks the bus", () => {
    const s = new MudikSession();
    expect(s.pickVehicle("mobil")).toBe(true);
    s.pickDestination("kampung");
    s.pickGoal("orangtua");
    let guard = 0;
    while (s.phase === "run" && guard < 60) {
      guard += 1;
      // Alternate tol (safe progress) with rest to restore stamina.
      s.act(guard % 3 === 0 ? "istirahat" : "tol");
    }
    expect(s.phase).toBe("done");
    expect(s.run?.won).toBe(true);
    expect(s.isUnlocked("bus")).toBe(true);
    expect(s.score).toBeGreaterThan(0);
  });

  it("score is zero when the run fails", () => {
    const run = freshRun("motor", "oleholeh");
    run.stamina = 1;
    const rng = mulberry32(3);
    const next = resolveLeg(run, "pintasan", rng);
    if (!next.over) runScore(next);
    expect(runScore({ ...next, won: false })).toBe(0);
  });
});
