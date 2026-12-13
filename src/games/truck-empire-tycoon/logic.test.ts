import { describe, expect, it } from "vitest";
import {
  CITIES,
  ROUTES,
  applyAction,
  checkEnd,
  createInitialState,
  deliveryStep,
  daysToComplete,
  formatMoney,
  grantTruck,
  isLevelSolvable,
  levelHash,
  levelLabel,
  normalizeLevel,
  payoutOf,
  referenceMoney,
  runReferenceBot,
  truckPrice,
  upgradePrice,
  validateLevel,
  type TruckEmpireLevel,
  type TruckEmpireState,
} from "./logic";
import { generateEndlessLevel, levelConfig } from "./levels";
import { TruckEmpireSession, type TruckEmpireResult } from "./session";

function testLevel(overrides: Partial<TruckEmpireLevel> = {}): TruckEmpireLevel {
  return {
    id: 900,
    name: "Test Depot",
    startMoney: 1000,
    targetMoney: 1_000_000,
    dayLimit: 50,
    startTrucks: [1],
    modifiers: { incomeMul: 1, costMul: 1, routeMul: [1, 1, 1, 1, 1] },
    note: "",
    endless: false,
    ...overrides,
  };
}

function freshState(level: TruckEmpireLevel = testLevel()): TruckEmpireState {
  return createInitialState(level);
}

describe("truck-empire-tycoon map and data", () => {
  it("keeps the legacy cities and routes", () => {
    expect(Object.keys(CITIES)).toEqual(["jakarta", "bandung", "semarang", "surabaya", "malang"]);
    expect(ROUTES).toHaveLength(5);
    expect(ROUTES[0]).toMatchObject({ id: "r1", payout: 300, duration: 2, requiredLevel: 1 });
    expect(ROUTES[2]).toMatchObject({ id: "r3", payout: 800, duration: 4, requiredLevel: 2 });
    expect(ROUTES[4]).toMatchObject({ id: "r5", payout: 600, duration: 3, requiredLevel: 2 });
  });

  it("normalizes and clamps raw legacy level rows", () => {
    const level = normalizeLevel(
      {
        id: 0,
        name: "",
        startMoney: -5,
        targetMoney: 0,
        dayLimit: 999,
        startTrucks: [0, 99, 3, 3, 3, 3, 3],
        modifiers: { incomeMul: 99, costMul: 0.1, routeMul: [10, 0, 0.1, 2] },
      },
      7,
    );
    expect(level.id).toBe(7);
    expect(level.name).toBe("Level 7");
    expect(level.startMoney).toBe(0);
    expect(level.targetMoney).toBe(2000);
    expect(level.dayLimit).toBe(60);
    expect(level.startTrucks).toEqual([1, 20, 3, 3, 3, 3]);
    expect(level.modifiers.incomeMul).toBe(5);
    expect(level.modifiers.costMul).toBe(0.5);
    expect(level.modifiers.routeMul).toEqual([5, 1, 0.5, 2, 1]);
    expect(level.endless).toBe(false);
  });

  it("hashes level numbers deterministically into [0, 1)", () => {
    for (const salt of [0, 1, 4]) {
      const first = levelHash(123, salt);
      expect(first).toBe(levelHash(123, salt));
      expect(first).toBeGreaterThanOrEqual(0);
      expect(first).toBeLessThan(1);
    }
    expect(levelHash(123, 0)).not.toBe(levelHash(124, 0));
  });
});

describe("truck-empire-tycoon fleet economy", () => {
  it("scales delivery speed with route duration and truck level", () => {
    const short = ROUTES[1];
    const long = ROUTES[0];
    expect(short && deliveryStep(short, 1)).toBe(100);
    expect(long && deliveryStep(long, 1)).toBe(50);
    expect(long && deliveryStep(long, 2)).toBe(62.5);
    expect(long && daysToComplete(long, 1)).toBe(2);
    expect(long && daysToComplete(long, 5)).toBe(1);
  });

  it("applies route and income modifiers to payouts", () => {
    const route = ROUTES[0];
    if (!route) throw new Error("missing route");
    expect(payoutOf(route, 0, testLevel())).toBe(300);
    expect(payoutOf(route, 0, null)).toBe(300);
    const boosted = testLevel({
      modifiers: { incomeMul: 1.5, costMul: 1, routeMul: [2, 1, 1, 1, 1] },
    });
    expect(payoutOf(route, 0, boosted)).toBe(900);
  });

  it("prices trucks and upgrades from the cost modifier", () => {
    expect(truckPrice(testLevel())).toBe(500);
    expect(truckPrice(testLevel({ modifiers: { incomeMul: 1, costMul: 2, routeMul: [1, 1, 1, 1, 1] } }))).toBe(1000);
    expect(upgradePrice(1, testLevel())).toBe(200);
    expect(upgradePrice(3, testLevel())).toBe(600);
    expect(upgradePrice(3, null)).toBe(600);
  });

  it("starts a level from the legacy initial state", () => {
    const state = freshState(testLevel({ startTrucks: [2, 1] }));
    expect(state.money).toBe(1000);
    expect(state.day).toBe(1);
    expect(state.message).toContain("Test Depot");
    expect(state.trucks).toHaveLength(2);
    expect(state.trucks[0]).toMatchObject({ id: 1, name: "Truk #1", level: 2, status: "idle" });
    expect(state.trucks[1]).toMatchObject({ id: 2, level: 1, routeId: null, progress: 0 });
  });

  it("formats money and level labels like the legacy HUD", () => {
    expect(formatMoney(1_234_567)).toBe("$1.234.567");
    expect(formatMoney(0)).toBe("$0");
    expect(formatMoney(-500)).toBe("$0");
    expect(levelLabel(1)).toBe("1/100");
    expect(levelLabel(100)).toBe("100/100");
    expect(levelLabel(101)).toBe("101+");
    expect(levelLabel(9999)).toBe("9999+");
  });
});

describe("truck-empire-tycoon actions", () => {
  it("buys a truck only when affordable", () => {
    const state = freshState();
    expect(applyAction(state, testLevel(), { type: "buy-truck" }).ok).toBe(true);
    expect(state.money).toBe(500);
    expect(state.trucks).toHaveLength(2);
    expect(state.trucks[1]).toMatchObject({ id: 2, level: 1, status: "idle" });
    state.money = 0;
    expect(applyAction(state, testLevel(), { type: "buy-truck" }).ok).toBe(false);
    expect(state.trucks).toHaveLength(2);
  });

  it("assigns the first eligible idle truck to a route", () => {
    const state = freshState();
    expect(applyAction(state, testLevel(), { type: "assign", routeId: "r2" }).ok).toBe(true);
    expect(state.trucks[0]).toMatchObject({ status: "delivering", routeId: "r2", progress: 0 });
    // r3 needs a level-2 truck and the only truck is busy.
    expect(applyAction(state, testLevel(), { type: "assign", routeId: "r3" }).ok).toBe(false);
    expect(applyAction(state, testLevel(), { type: "assign", routeId: "nope" }).ok).toBe(false);
  });

  it("respects the route level requirement", () => {
    const state = freshState(testLevel());
    expect(applyAction(state, testLevel(), { type: "assign", routeId: "r3" }).ok).toBe(false);
    state.trucks[0] = { ...state.trucks[0]!, level: 2 };
    expect(applyAction(state, testLevel(), { type: "assign", routeId: "r3" }).ok).toBe(true);
  });

  it("upgrades idle trucks and refuses busy ones", () => {
    const state = freshState();
    expect(applyAction(state, testLevel(), { type: "upgrade", truckId: 1 }).ok).toBe(true);
    expect(state.money).toBe(800);
    expect(state.trucks[0]?.level).toBe(2);
    applyAction(state, testLevel(), { type: "assign", routeId: "r2" });
    expect(applyAction(state, testLevel(), { type: "upgrade", truckId: 1 }).ok).toBe(false);
    state.money = 0;
    state.trucks[0] = { ...state.trucks[0]!, status: "idle" };
    expect(applyAction(state, testLevel(), { type: "upgrade", truckId: 1 }).ok).toBe(false);
  });

  it("delivers cargo on the next day and pays the route", () => {
    const state = freshState();
    applyAction(state, testLevel(), { type: "assign", routeId: "r2" });
    applyAction(state, testLevel(), { type: "next-day" });
    expect(state.day).toBe(2);
    expect(state.money).toBe(1250);
    expect(state.trucks[0]).toMatchObject({ status: "idle", routeId: null, progress: 0 });
    expect(state.message).toContain("selesai mengirim");
  });

  it("keeps a truck on a multi-day route until progress reaches 100", () => {
    const state = freshState();
    applyAction(state, testLevel(), { type: "assign", routeId: "r1" });
    applyAction(state, testLevel(), { type: "next-day" });
    expect(state.trucks[0]?.progress).toBe(50);
    expect(state.trucks[0]?.status).toBe("delivering");
    applyAction(state, testLevel(), { type: "next-day" });
    expect(state.trucks[0]?.status).toBe("idle");
    expect(state.money).toBe(1300);
  });

  it("grants cheat trucks through the shared helper", () => {
    const state = freshState();
    const truck = grantTruck(state);
    expect(truck.id).toBe(2);
    expect(state.trucks).toHaveLength(2);
  });

  it("checks the win and lose conditions with win priority", () => {
    const level = testLevel({ targetMoney: 2000, dayLimit: 5 });
    const state = freshState(level);
    expect(checkEnd(state, level)).toBeNull();
    state.money = 2000;
    expect(checkEnd(state, level)).toBe("win");
    state.money = 0;
    state.day = 5;
    expect(checkEnd(state, level)).toBe("lose");
    state.money = 2000;
    expect(checkEnd(state, level)).toBe("win");
  });
});

describe("truck-empire-tycoon reference fleet", () => {
  it("reaches the first level target deterministically", () => {
    const level = levelConfig(1);
    const first = referenceMoney(level);
    expect(referenceMoney(level)).toBe(first);
    expect(first).toBeGreaterThanOrEqual(level.targetMoney);
    const run = runReferenceBot(level);
    expect(run.won).toBe(true);
    expect(run.targetDay).toBeGreaterThan(0);
    expect(run.daysPlayed).toBe(level.dayLimit - 1);
  });

  it("proves every static level is solvable", () => {
    for (const index of [1, 25, 50, 75, 100]) {
      const level = levelConfig(index);
      expect(isLevelSolvable(level), `level ${index}`).toBe(true);
    }
  });

  it("prices generated endless levels below the reference result", () => {
    const level = generateEndlessLevel(101);
    expect(level.targetMoney).toBeGreaterThan(level.startMoney);
    expect(level.targetMoney).toBeLessThanOrEqual(referenceMoney(level));
  });

  it("validates level payloads", () => {
    expect(validateLevel(levelConfig(1))).toEqual([]);
    expect(validateLevel(generateEndlessLevel(101))).toEqual([]);
    const broken: TruckEmpireLevel = {
      id: 0,
      name: " ",
      startMoney: -1,
      targetMoney: 0,
      dayLimit: 0,
      startTrucks: [],
      modifiers: { incomeMul: 0, costMul: -1, routeMul: [] },
      note: "",
      endless: false,
    };
    expect(validateLevel(broken).length).toBeGreaterThan(0);
  });
});

describe("truck-empire-tycoon session", () => {
  it("does not emit HUD events from the constructor", () => {
    let calls = 0;
    const session = new TruckEmpireSession({ onHud: () => (calls += 1) });
    expect(calls).toBe(0);
    session.start(3);
    expect(calls).toBe(1);
  });

  it("buys, assigns and advances days through act()", () => {
    const session = new TruckEmpireSession();
    session.start(1);
    expect(session.act({ type: "buy-truck" }).ok).toBe(true);
    expect(session.state.trucks).toHaveLength(2);
    expect(session.act({ type: "assign", routeId: "r2" }).ok).toBe(true);
    const day = session.state.day;
    expect(session.act({ type: "next-day" }).ok).toBe(true);
    expect(session.state.day).toBe(day + 1);
  });

  it("refuses actions while paused or after the level ends", () => {
    const session = new TruckEmpireSession();
    session.start(1);
    session.setPaused(true);
    expect(session.act({ type: "next-day" }).ok).toBe(false);
    session.setPaused(false);
    session.level = { ...session.level, dayLimit: session.state.day + 1 };
    session.act({ type: "next-day" });
    expect(session.over).toBe(true);
    expect(session.act({ type: "next-day" }).ok).toBe(false);
  });

  it("marks assisted wins without unlocking progress", () => {
    const results: TruckEmpireResult[] = [];
    const session = new TruckEmpireSession({ onResult: (result) => results.push(result) });
    session.start(1);
    const unlockedBefore = session.unlocked;
    session.state.money = session.level.targetMoney - 500;
    session.cheat("money");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(session.unlocked).toBe(unlockedBefore);
  });

  it("adds a truck with the fleet cheat", () => {
    const session = new TruckEmpireSession();
    session.start(1);
    const fleet = session.state.trucks.length;
    session.cheat("truck");
    expect(session.state.trucks).toHaveLength(fleet + 1);
    expect(session.cheated).toBe(true);
  });

  it("unlocks the next level and saves the best money on a real win", () => {
    const results: TruckEmpireResult[] = [];
    const session = new TruckEmpireSession({ onResult: (result) => results.push(result) });
    session.start(1);
    session.state.money = session.level.targetMoney + 5000;
    session.act({ type: "next-day" });
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(false);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
    expect(session.best).toBeGreaterThanOrEqual(session.level.targetMoney);
  });

  it("loads the next campaign level after a win", () => {
    const session = new TruckEmpireSession();
    session.start(1);
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.level.id).toBe(2);
    session.prev();
    expect(session.levelIndex).toBe(1);
    session.restart();
    expect(session.levelIndex).toBe(1);
    expect(session.state.day).toBe(1);
  });
});
