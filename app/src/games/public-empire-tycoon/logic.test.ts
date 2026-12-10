import { describe, expect, it } from "vitest";
import {
  ROUTE_LAYOUT,
  SIM,
  STOP_LAYOUT,
  createSim,
  dispatchCostOf,
  formatMoney,
  formatTime,
  isLevelSolvable,
  levelSeed,
  mulberry32,
  referenceBotResult,
  routeDemand,
  simDispatch,
  simUpgrade,
  stepSim,
  upgradeCostOf,
  validatePublicEmpireLevel,
  type PublicEmpireLevel,
} from "./logic";
import { levelConfig } from "./levels";
import { PublicEmpireSession, STORAGE_KEY, type PublicEmpireResult } from "./session";

describe("public-empire-tycoon helpers", () => {
  it("produces the same mulberry32 sequence for the same seed", () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("seeds levels from their numeric id", () => {
    expect(levelSeed(0)).toBe(levelSeed(1));
    expect(levelSeed(1)).toBe(2654435761);
    expect(levelSeed(2)).not.toBe(levelSeed(1));
  });

  it("formats money and seconds like the legacy HUD", () => {
    expect(formatMoney(1234.9)).toBe("$1234");
    expect(formatMoney(-5)).toBe("$0");
    expect(formatTime(0)).toBe("0s");
    expect(formatTime(4.2)).toBe("5s");
  });

  it("keeps the legacy stop and route layout", () => {
    expect(STOP_LAYOUT).toHaveLength(6);
    expect(ROUTE_LAYOUT.map((route) => route.stopIds)).toEqual([
      [1, 2, 3],
      [4, 5, 6],
      [1, 5, 3],
    ]);
  });
});

describe("public-empire-tycoon sim", () => {
  it("starts from the level money with an empty city", () => {
    const level = levelConfig(1);
    const sim = createSim(level, mulberry32(1));
    expect(sim.money).toBe(level.startMoney);
    expect(sim.reputation).toBe(100);
    expect(sim.time).toBe(0);
    expect(sim.buses).toEqual([]);
    expect(sim.stops.every((stop) => stop.passengers === 0)).toBe(true);
  });

  it("is deterministic for the same seed and level", () => {
    const level = levelConfig(5);
    const a = createSim(level, mulberry32(42));
    const b = createSim(level, mulberry32(42));
    for (let tick = 0; tick < 300; tick += 1) {
      stepSim(a);
      stepSim(b);
    }
    expect(a.stops.map((stop) => stop.passengers)).toEqual(b.stops.map((stop) => stop.passengers));
    expect(a.reputation).toBe(b.reputation);
    expect(a.time).toBe(300);
  });

  it("charges the dispatch cost and blocks a second bus at the same start", () => {
    const sim = createSim(levelConfig(1), () => 0.99);
    const cost = dispatchCostOf(sim);
    expect(simDispatch(sim, 1)).toBe(true);
    expect(sim.money).toBe(sim.def.startMoney - cost);
    expect(sim.buses).toHaveLength(1);
    expect(simDispatch(sim, 1)).toBe(false);
    expect(simDispatch(sim, 99)).toBe(false);
    sim.money = 0;
    expect(simDispatch(sim, 2)).toBe(false);
  });

  it("boards passengers and pays the fare after the wait", () => {
    const sim = createSim(levelConfig(1), () => 0.99);
    const stop = sim.stops.find((item) => item.id === 1);
    if (!stop) throw new Error("missing stop 1");
    stop.passengers = 10;
    expect(simDispatch(sim, 1)).toBe(true);
    const before = sim.money;
    for (let tick = 0; tick < SIM.WAIT_TICKS; tick += 1) stepSim(sim);
    expect(stop.passengers).toBe(0);
    expect(sim.money).toBe(before + Math.round(10 * SIM.FARE * sim.def.modifiers.incomeMul));
  });

  it("upgrades every stop and scales costs with the level modifier", () => {
    const sim = createSim(levelConfig(5), () => 0.99);
    const capacities = sim.stops.map((stop) => stop.capacity);
    const cost = upgradeCostOf(sim);
    expect(cost).toBe(Math.round(SIM.UPGRADE_COST * sim.def.modifiers.costMul));
    sim.money = cost;
    expect(simUpgrade(sim)).toBe(true);
    expect(sim.money).toBe(0);
    sim.stops.forEach((stop, index) => {
      expect(stop.capacity).toBe((capacities[index] ?? 0) + SIM.UPGRADE_CAP);
    });
    expect(simUpgrade(sim)).toBe(false);
  });

  it("drains reputation when every stop is full", () => {
    const sim = createSim(levelConfig(1), () => 0);
    for (const stop of sim.stops) stop.passengers = stop.capacity;
    const before = sim.reputation;
    stepSim(sim);
    expect(sim.reputation).toBeLessThan(before);
  });

  it("redirects overflow to a free stop instead of draining reputation", () => {
    const sim = createSim(levelConfig(1), () => 0);
    const first = sim.stops[0];
    if (!first) throw new Error("missing first stop");
    first.passengers = first.capacity;
    const before = sim.reputation;
    stepSim(sim);
    expect(sim.reputation).toBe(before);
  });

  it("sums waiting passengers per route", () => {
    const sim = createSim(levelConfig(1), () => 0.99);
    const stop = sim.stops.find((item) => item.id === 1);
    if (!stop) throw new Error("missing stop 1");
    stop.passengers = 7;
    expect(routeDemand(sim, 1)).toBe(7);
    expect(routeDemand(sim, 999)).toBe(0);
  });
});

describe("public-empire-tycoon reference bot", () => {
  it("clears level 1 deterministically", () => {
    const level = levelConfig(1);
    const first = referenceBotResult(level);
    expect(first).toEqual(referenceBotResult(level));
    expect(first.clearedAtSec).not.toBeNull();
    expect(first.peakMoney).toBeGreaterThanOrEqual(level.targetMoney);
    expect(first.dead).toBe(false);
  });

  it("cannot clear an impossible target in time", () => {
    const level: PublicEmpireLevel = {
      ...levelConfig(1),
      targetMoney: 1_000_000_000,
      timeLimitSec: 5,
    };
    expect(isLevelSolvable(level)).toBe(false);
    expect(isLevelSolvable(levelConfig(1))).toBe(true);
  });
});

describe("public-empire-tycoon validation", () => {
  it("accepts legacy levels and reports malformed data", () => {
    const good = levelConfig(1);
    expect(validatePublicEmpireLevel(good)).toEqual([]);
    const broken: PublicEmpireLevel = {
      id: 0,
      name: " ",
      startMoney: -1,
      targetMoney: 0,
      timeLimitSec: 0,
      modifiers: { incomeMul: 0, costMul: -1, eventBias: Number.NaN },
      ai: { skill: 2, aggression: -1 },
    };
    expect(validatePublicEmpireLevel(broken).length).toBeGreaterThan(0);
  });
});

describe("public-empire-tycoon session", () => {
  it("does not emit HUD events from the constructor", () => {
    let calls = 0;
    const session = new PublicEmpireSession({ onHud: () => (calls += 1) });
    expect(calls).toBe(0);
    session.start(3);
    expect(calls).toBe(1);
  });

  it("uses the v2 progress namespace", () => {
    expect(STORAGE_KEY).toBe("gamespace.v2.public-empire-tycoon");
  });

  it("dispatches buses while money allows", () => {
    const session = new PublicEmpireSession();
    session.start(1);
    const money = session.state.money;
    const cost = dispatchCostOf(session.state);
    expect(session.dispatch(1)).toBe(true);
    expect(session.state.money).toBe(money - cost);
    expect(session.state.buses).toHaveLength(1);
    expect(session.dispatch(1)).toBe(false);
  });

  it("marks assisted wins without unlocking progress", () => {
    const results: PublicEmpireResult[] = [];
    const session = new PublicEmpireSession({ onResult: (result) => results.push(result) });
    session.start(1);
    const unlocked = session.unlocked;
    session.cheat("win");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(session.unlocked).toBe(unlocked);
  });

  it("unlocks the next level and saves the best money on a real win", () => {
    const results: PublicEmpireResult[] = [];
    const session = new PublicEmpireSession({ onResult: (result) => results.push(result) });
    session.start(1);
    session.state.money = session.level.targetMoney;
    session.tick(SIM.TICK_MS);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(false);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
    expect(session.best).toBeGreaterThanOrEqual(session.level.targetMoney);
  });

  it("ends the shift when the clock runs out", () => {
    const session = new PublicEmpireSession();
    session.start(1);
    session.ticksLeft = 1;
    session.tick(SIM.TICK_MS);
    expect(session.over).toBe(true);
    expect(session.won).toBe(false);
    expect(session.reason).toBe("time");
  });

  it("ends the shift when reputation hits zero", () => {
    const session = new PublicEmpireSession();
    session.start(1);
    session.state.reputation = 0;
    session.tick(SIM.TICK_MS);
    expect(session.over).toBe(true);
    expect(session.reason).toBe("reputation");
  });

  it("pauses the clock and rejects actions while paused", () => {
    const session = new PublicEmpireSession();
    session.start(1);
    session.setPaused(true);
    const time = session.state.time;
    session.tick(SIM.TICK_MS * 5);
    expect(session.state.time).toBe(time);
    expect(session.dispatch(1)).toBe(false);
    session.setPaused(false);
    session.tick(SIM.TICK_MS);
    expect(session.state.time).toBe(time + 1);
  });
});
