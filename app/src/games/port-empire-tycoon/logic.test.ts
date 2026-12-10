import { describe, expect, it } from "vitest";
import {
  applyBuildAction,
  cargoCapacity,
  createInitialState,
  craneCost,
  dailyUpkeep,
  formatMoney,
  levelLabel,
  nextRandom,
  processDay,
  referencePolicy,
  rivalDailyFor,
  runReferenceBot,
  shipsByStatus,
  validatePortLevel,
  warehouseCost,
  type PortLevel,
  type Ship,
} from "./logic";
import { generateEndlessLevel, levelConfig } from "./levels";
import { PortEmpireSession, type PortSessionResult } from "./session";

function testLevel(overrides: Partial<PortLevel> = {}): PortLevel {
  return {
    id: 900,
    name: "Test Harbor",
    startMoney: 1000,
    targetMoney: 1_000_000,
    dayLimit: 50,
    modifiers: { incomeMul: 1, costMul: 1, eventBias: 0 },
    ai: { skill: 0, aggression: 0 },
    seed: 1,
    ...overrides,
  };
}

function makeShip(overrides: Partial<Ship> = {}): Ship {
  return {
    id: 1,
    name: "Test Ship",
    cargoToUnload: 0,
    cargoToLoad: 0,
    status: "docked",
    daysWaiting: 0,
    daysInPort: 1,
    noDockDay: 0,
    ...overrides,
  };
}

describe("port-empire-tycoon RNG and setup", () => {
  it("exposes a deterministic RNG in [0, 1)", () => {
    const first = { rngSeed: 12345 };
    const second = { rngSeed: 12345 };
    for (let index = 0; index < 30; index += 1) {
      const value = nextRandom(first);
      expect(value).toBe(nextRandom(second));
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    expect(first.rngSeed).toBe(second.rngSeed);
  });

  it("starts from the legacy defaults and applies level overrides", () => {
    const state = createInitialState(levelConfig(1));
    expect(state.money).toBe(5000);
    expect(state.day).toBe(1);
    expect(state.daysPlayed).toBe(0);
    expect(state.docks).toBe(3);
    expect(state.cranes).toBe(2);
    expect(state.warehouses).toBe(2);
    expect(state.reputation).toBe(100);
    expect(state.targetMoney).toBe(8400);
    expect(state.dayLimit).toBe(10);
    expect(state.rivalEnabled).toBe(true);
    expect(state.rivalMoney).toBe(5000);
    expect(cargoCapacity(state)).toBe(200);

    const custom = createInitialState(
      testLevel({ start: { docks: 2, cranes: 4, warehouses: 1, reputation: 70 } }),
    );
    expect(custom.docks).toBe(2);
    expect(custom.cranes).toBe(4);
    expect(custom.warehouses).toBe(1);
    expect(custom.reputation).toBe(70);
  });

  it("prices builds and upkeep from the level cost modifier", () => {
    expect(craneCost({ costMul: 1 })).toBe(1500);
    expect(warehouseCost({ costMul: 1 })).toBe(2000);
    expect(craneCost({ costMul: 1.25 })).toBe(1875);
    expect(warehouseCost({ costMul: 1.25 })).toBe(2500);
    expect(dailyUpkeep({ cranes: 2, warehouses: 2, costMul: 1 })).toBe(300);
    expect(dailyUpkeep({ cranes: 2, warehouses: 2, costMul: 2 })).toBe(Math.round(300 * 1.35));
  });

  it("paces the rival deterministically from ai skill", () => {
    const level = levelConfig(1);
    expect(rivalDailyFor(level)).toBeGreaterThan(0);
    expect(rivalDailyFor({ ...level, ai: { skill: 100, aggression: 0 } })).toBeGreaterThan(
      rivalDailyFor({ ...level, ai: { skill: 0, aggression: 0 } }),
    );
    expect(rivalDailyFor({ ...level, targetMoney: level.startMoney })).toBe(0);
  });
});

describe("port-empire-tycoon day processing", () => {
  it("unloads cargo, pays the departure bonus and charges upkeep", () => {
    const state = createInitialState(testLevel());
    state.ships = [makeShip({ cargoToUnload: 10 })];
    state.cranes = 1;
    state.warehouses = 2;
    const result = processDay(state);
    expect(result).toBeNull();
    expect(state.money).toBe(1000 + 10 * 10 + 500 - 250);
    expect(state.reputation).toBe(102);
    expect(shipsByStatus(state, "docked")).toHaveLength(0);
    expect(state.message).toContain("departed");
  });

  it("caps unloading at the warehouse capacity", () => {
    const state = createInitialState(testLevel());
    state.ships = [makeShip({ cargoToUnload: 20 })];
    state.cranes = 2;
    state.warehouses = 1;
    state.portCargo = 95;
    processDay(state);
    expect(state.portCargo).toBe(100);
    expect(state.money).toBe(1000 + 5 * 10 - 200);
    expect(shipsByStatus(state, "docked")[0]?.cargoToUnload).toBe(15);
  });

  it("loads cargo from the shared warehouse stock", () => {
    const state = createInitialState(testLevel());
    state.ships = [makeShip({ cargoToUnload: 0, cargoToLoad: 10 })];
    state.portCargo = 30;
    state.cranes = 1;
    state.warehouses = 2;
    processDay(state);
    expect(state.portCargo).toBe(20);
    expect(state.money).toBe(1000 + 10 * 15 + 500 - 250);
  });

  it("releases a berth when there is nothing to unload and no stock to load", () => {
    const state = createInitialState(testLevel());
    state.ships = [makeShip({ cargoToUnload: 0, cargoToLoad: 20 })];
    state.cranes = 2;
    processDay(state);
    const ship = state.ships.find((entry) => entry.id === 1);
    expect(ship?.status).toBe("waiting");
    expect(ship?.noDockDay).toBe(state.day);
  });

  it("docks waiting ships up to the dock count", () => {
    const state = createInitialState(testLevel({ start: { docks: 1 } }));
    state.ships = [
      makeShip({ id: 1, status: "waiting" }),
      makeShip({ id: 2, status: "waiting" }),
    ];
    state.cranes = 0;
    processDay(state);
    expect(shipsByStatus(state, "docked")).toHaveLength(1);
  });

  it("makes impatient ships leave with a reputation hit and a rival gain", () => {
    const state = createInitialState(testLevel());
    state.ships = [makeShip({ status: "waiting", daysWaiting: 5 })];
    state.reputation = 40;
    state.rivalMoney = 100;
    const gain = Math.round(60 + state.aiAggression * 2.2);
    const daily = state.rivalDaily;
    processDay(state);
    expect(state.reputation).toBe(25);
    expect(state.rivalMoney).toBe(100 + gain + daily);
    expect(state.ships.some((ship) => ship.name === "Test Ship")).toBe(false);
  });

  it("spawns the same traffic for the same seed", () => {
    const first = createInitialState(testLevel());
    const second = createInitialState(testLevel());
    processDay(first);
    processDay(second);
    const snapshot = (ships: Ship[]): string =>
      ships.map((ship) => `${ship.name}:${ship.cargoToUnload}:${ship.cargoToLoad}`).join("|");
    expect(snapshot(first.ships)).toBe(snapshot(second.ships));
    expect(first.ships.length).toBeGreaterThan(0);
  });

  it("wins when the money target is reached", () => {
    const state = createInitialState(testLevel({ targetMoney: 2000 }));
    state.money = 5000;
    expect(processDay(state)).toBe("won");
    expect(state.gameOver).toBe(true);
  });

  it("times out at the day limit", () => {
    const state = createInitialState(testLevel({ targetMoney: 1_000_000, dayLimit: 1 }));
    expect(processDay(state)).toBe("timeout");
    expect(state.daysPlayed).toBe(1);
  });

  it("loses when the rival port reaches the target", () => {
    const state = createInitialState(testLevel({ startMoney: 100, targetMoney: 1000 }));
    state.rivalMoney = 999;
    state.rivalDaily = 10;
    expect(processDay(state)).toBe("rival");
  });

  it("goes bankrupt when reputation hits zero", () => {
    const state = createInitialState(testLevel());
    state.reputation = 10;
    state.ships = [makeShip({ status: "waiting", daysWaiting: 5 })];
    expect(processDay(state)).toBe("bankrupt");
  });

  it("does not process days after the level is over", () => {
    const state = createInitialState(testLevel());
    state.gameOver = true;
    state.result = "timeout";
    expect(processDay(state)).toBe("timeout");
    expect(state.daysPlayed).toBe(0);
  });
});

describe("port-empire-tycoon actions and reference policy", () => {
  it("buys cranes and warehouses only when affordable", () => {
    const state = createInitialState(levelConfig(1));
    expect(applyBuildAction(state, "build_crane")).toBe(true);
    expect(state.cranes).toBe(3);
    expect(state.money).toBe(3500);
    expect(applyBuildAction(state, "build_warehouse")).toBe(true);
    expect(state.warehouses).toBe(3);
    expect(state.money).toBe(1500);
    expect(applyBuildAction(state, "build_unknown")).toBe(false);
    state.money = 0;
    expect(applyBuildAction(state, "build_warehouse")).toBe(false);
    state.gameOver = true;
    expect(applyBuildAction(state, "build_crane")).toBe(false);
  });

  it("proves the first level is winnable and deterministic", () => {
    const level = levelConfig(1);
    const first = runReferenceBot(level);
    expect(first).toEqual(runReferenceBot(level));
    expect(first.won).toBe(true);
    expect(first.targetDay).toBeGreaterThan(0);
    expect(first.peakMoney).toBeGreaterThan(level.startMoney);
  });

  it("suggests an investment only while the level is running", () => {
    const state = createInitialState(levelConfig(1));
    state.money = 100_000;
    expect(referencePolicy(state).length).toBe(1);
    state.gameOver = true;
    expect(referencePolicy(state)).toEqual([]);
  });

  it("formats money and level labels", () => {
    expect(formatMoney(1_234_567)).toBe("$1,234,567");
    expect(formatMoney(-500)).toBe("-$500");
    expect(formatMoney(0)).toBe("$0");
    expect(levelLabel(1)).toBe("1/100");
    expect(levelLabel(100)).toBe("100/100");
    expect(levelLabel(101)).toBe("101 \u221e");
  });

  it("validates level payloads", () => {
    expect(validatePortLevel(levelConfig(1))).toEqual([]);
    expect(validatePortLevel(generateEndlessLevel(101))).toEqual([]);
    expect(validatePortLevel(testLevel({ targetMoney: 0 }))).not.toEqual([]);
  });
});

describe("port-empire-tycoon session", () => {
  it("does not emit HUD events from the constructor", () => {
    let calls = 0;
    const session = new PortEmpireSession({ onHud: () => (calls += 1) });
    expect(calls).toBe(0);
    session.start(3);
    expect(calls).toBe(1);
  });

  it("builds and advances days through act()", () => {
    const session = new PortEmpireSession();
    session.start(1);
    expect(session.act("build_crane").ok).toBe(true);
    expect(session.state.cranes).toBe(3);
    const day = session.state.day;
    expect(session.act("next_day").ok).toBe(true);
    expect(session.state.day).toBe(day + 1);
  });

  it("rejects unaffordable builds", () => {
    const session = new PortEmpireSession();
    session.start(1);
    session.state.money = 0;
    expect(session.act("build_warehouse")).toMatchObject({ ok: false });
    expect(session.act("not_an_action")).toMatchObject({ ok: false });
  });

  it("marks assisted wins without unlocking progress", () => {
    const results: PortSessionResult[] = [];
    const session = new PortEmpireSession({ onResult: (result) => results.push(result) });
    session.start(1);
    const unlockedBefore = session.unlocked;
    session.cheat("win");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(session.unlocked).toBe(unlockedBefore);
  });

  it("unlocks the next level and saves the best money on a real win", () => {
    const results: PortSessionResult[] = [];
    const session = new PortEmpireSession({ onResult: (result) => results.push(result) });
    session.start(1);
    session.state.money = session.level.targetMoney + 5000;
    session.act("next_day");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(false);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
    expect(session.best).toBeGreaterThanOrEqual(session.level.targetMoney);
  });

  it("ends the run at the day limit and refuses further actions", () => {
    const results: PortSessionResult[] = [];
    const session = new PortEmpireSession({ onResult: (result) => results.push(result) });
    session.start(1);
    session.state.dayLimit = 1;
    session.act("next_day");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(false);
    expect(results[0]?.result).toBe("timeout");
    expect(session.act("next_day")).toMatchObject({ ok: false });
    expect(session.cheat).toBeTypeOf("function");
  });
});
