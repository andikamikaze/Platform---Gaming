import { describe, expect, it } from "vitest";
import {
  CITIES,
  PACKAGE_TYPES,
  VEHICLE_TYPES,
  beginLevel,
  buyVehicle,
  cityById,
  createCourierState,
  dispatchAll,
  formatClock,
  formatRp,
  searchCost,
  spawnPackage,
  tickCourier,
  vehicleCost,
  validateCourierLevel,
  type CourierLevel,
} from "./logic";
import { generateEndlessLevel, levelConfig } from "./levels";

function testLevel(overrides: Partial<CourierLevel> = {}): CourierLevel {
  return {
    id: 1,
    name: "Test",
    seed: 12345,
    startMoney: 10000,
    targetMoney: 100000,
    timeLimitSec: 600,
    modifiers: { incomeMul: 1, costMul: 1, eventBias: 0 },
    ai: { skill: 0.5, aggression: 0.3 },
    note: "",
    ...overrides,
  };
}

function playingState(level: CourierLevel = testLevel()) {
  const state = createCourierState(level);
  beginLevel(state);
  return state;
}

describe("courier-company-empire logic", () => {
  it("formats rupiah and the countdown clock like the legacy HUD", () => {
    expect(formatRp(0)).toBe("Rp0");
    expect(formatRp(2000)).toBe("Rp2.000");
    expect(formatRp(1234567)).toBe("Rp1.234.567");
    expect(formatRp(-1500)).toBe("Rp-1.500");
    expect(formatClock(45000)).toBe("0:45");
    expect(formatClock(61000)).toBe("1:01");
    expect(formatClock(0)).toBe("0:00");
  });

  it("starts a level ready with one motor in Jakarta", () => {
    const state = createCourierState(testLevel());
    expect(state.phase).toBe("ready");
    expect(state.money).toBe(10000);
    expect(state.target).toBe(100000);
    expect(state.timeLeftMs).toBe(600000);
    expect(state.vehicles).toHaveLength(1);
    expect(state.vehicles[0]?.type).toBe("motor");
    expect(state.vehicles[0]?.x).toBe(CITIES[0]?.x);
    expect(state.vehicles[0]?.y).toBe(CITIES[0]?.y);
    expect(beginLevel(state)).toBe(true);
    expect(beginLevel(state)).toBe(false);
    expect(state.phase).toBe("play");
  });

  it("charges the level-modified search cost and spawns deterministic packages", () => {
    const level = testLevel({ modifiers: { incomeMul: 1, costMul: 1.5, eventBias: 0 } });
    const first = playingState(level);
    const second = playingState(level);
    expect(searchCost(first)).toBe(150);

    expect(spawnPackage(first)).toBe(true);
    expect(first.money).toBe(10000 - 150);
    expect(first.stats.spent).toBe(150);
    expect(first.availablePackages).toHaveLength(1);

    spawnPackage(second);
    expect(second.availablePackages).toEqual(first.availablePackages);
    const pkg = first.availablePackages[0];
    expect(pkg?.fromId).not.toBe(pkg?.toId);
    expect(pkg?.reward).toBeGreaterThan(0);
    expect(pkg?.capacity).toBe(PACKAGE_TYPES[pkg?.size ?? "small"].capacity);
    expect(pkg?.timeLeft).toBeGreaterThanOrEqual(30);
  });

  it("refuses to search packages without cash", () => {
    const state = playingState(testLevel({ startMoney: 50 }));
    state.money = 50;
    expect(spawnPackage(state)).toBe(false);
    expect(state.availablePackages).toHaveLength(0);
    expect(state.money).toBe(50);
  });

  it("buys vehicles with the level cost multiplier", () => {
    const state = playingState(testLevel({ modifiers: { incomeMul: 1, costMul: 2, eventBias: 0 } }));
    expect(vehicleCost(state, "motor")).toBe(2000);
    expect(vehicleCost(state, "truk")).toBe(20000);
    expect(buyVehicle(state, "motor")).toBe(true);
    expect(state.money).toBe(8000);
    expect(state.vehicles).toHaveLength(2);
    state.money = 10;
    expect(buyVehicle(state, "truk")).toBe(false);
    expect(state.vehicles).toHaveLength(2);
  });

  it("dispatches packages to idle vehicles with matching capacity", () => {
    const state = playingState();
    state.availablePackages.push(
      { id: "pkg_a", fromId: "jkt", toId: "bdg", size: "small", capacity: 1, reward: 500, timeLeft: 100 },
      { id: "pkg_b", fromId: "sby", toId: "mks", size: "large", capacity: 4, reward: 900, timeLeft: 100 },
    );
    expect(dispatchAll(state)).toBe(1);
    expect(state.availablePackages).toHaveLength(1);
    expect(state.availablePackages[0]?.id).toBe("pkg_b");
    expect(state.packages).toHaveLength(1);
    expect(state.packages[0]?.assignedVehicleId).toBe(state.vehicles[0]?.id);
    expect(state.vehicles[0]?.targetCityId).toBe("bdg");
    expect(state.vehicles[0]?.carrying).toBe(1);
    expect(dispatchAll(state)).toBe(0);
  });

  it("lets one truck take several packages and keeps the legacy last-target quirk", () => {
    const state = playingState();
    buyVehicle(state, "truk");
    const truck = state.vehicles[1];
    expect(truck?.type).toBe("truk");
    state.availablePackages.push(
      { id: "pkg_a", fromId: "jkt", toId: "bdg", size: "small", capacity: 1, reward: 100, timeLeft: 100 },
      { id: "pkg_b", fromId: "smg", toId: "sby", size: "medium", capacity: 2, reward: 200, timeLeft: 100 },
      { id: "pkg_c", fromId: "sby", toId: "mks", size: "large", capacity: 4, reward: 300, timeLeft: 100 },
    );
    expect(dispatchAll(state)).toBe(3);
    // Motor took the small parcel; the truck took medium + large (2 + 4 = 6).
    expect(state.vehicles[0]?.carrying).toBe(1);
    expect(truck?.carrying).toBe(6);
    expect(truck?.targetCityId).toBe("mks");
  });

  it("moves vehicles toward the destination and pays rewards on arrival", () => {
    const state = playingState();
    state.availablePackages.push({
      id: "pkg_a",
      fromId: "jkt",
      toId: "bdg",
      size: "small",
      capacity: 1,
      reward: 500,
      timeLeft: 500,
    });
    dispatchAll(state);
    const moneyBefore = state.money;
    let ticks = 0;
    while (state.packages.length > 0 && ticks < 500) {
      tickCourier(state);
      ticks += 1;
    }
    expect(ticks).toBeGreaterThan(0);
    expect(state.packages).toHaveLength(0);
    expect(state.money).toBe(moneyBefore + 500);
    expect(state.stats.delivered).toBe(1);
    expect(state.stats.earned).toBe(500);
    const vehicle = state.vehicles[0];
    expect(vehicle?.targetCityId).toBeNull();
    expect(vehicle?.carrying).toBe(0);
    expect(vehicle?.x).toBe(cityById("bdg")?.x);
    expect(vehicle?.y).toBe(cityById("bdg")?.y);
  });

  it("expires packages that stay too long on the market", () => {
    const state = playingState();
    state.availablePackages.push({
      id: "pkg_a",
      fromId: "jkt",
      toId: "bdg",
      size: "small",
      capacity: 1,
      reward: 500,
      timeLeft: 3,
    });
    tickCourier(state);
    expect(state.availablePackages).toHaveLength(1);
    tickCourier(state);
    tickCourier(state);
    expect(state.availablePackages).toHaveLength(0);
  });

  it("wins when the money target is reached", () => {
    const state = playingState(testLevel({ startMoney: 1000, targetMoney: 1500 }));
    state.money = 1600;
    tickCourier(state);
    expect(state.phase).toBe("over");
    expect(state.result).toEqual({ win: true, reason: "target", level: 1 });
  });

  it("loses when the campaign clock runs out", () => {
    const state = playingState();
    state.timeLeftMs = 100;
    tickCourier(state);
    expect(state.phase).toBe("over");
    expect(state.result?.win).toBe(false);
    expect(state.result?.reason).toBe("time");
    expect(state.timeLeftMs).toBe(0);
  });

  it("auto-spawns market packages on the legacy cadence", () => {
    const state = playingState(testLevel({ startMoney: 10000, targetMoney: 1_000_000 }));
    expect(state.spawnEvery).toBe(500);
    for (let index = 0; index < 500; index += 1) tickCourier(state);
    expect(state.availablePackages).toHaveLength(1);
  });

  it("biases the spawn cadence with eventBias", () => {
    const busy = createCourierState(testLevel({ modifiers: { incomeMul: 1, costMul: 1, eventBias: 0.5 } }));
    const quiet = createCourierState(testLevel({ modifiers: { incomeMul: 1, costMul: 1, eventBias: -0.5 } }));
    expect(busy.spawnEvery).toBe(435);
    expect(quiet.spawnEvery).toBe(588);
  });

  it("advances the in-game day every 600 ticks", () => {
    const state = playingState(testLevel({ targetMoney: 1_000_000 }));
    for (let index = 0; index < 600; index += 1) tickCourier(state);
    expect(state.day).toBe(2);
  });

  it("validates level payloads and rejects malformed data", () => {
    expect(validateCourierLevel(testLevel())).toEqual([]);
    const broken = testLevel({
      id: 0,
      name: " ",
      seed: -1,
      startMoney: -5,
      targetMoney: -1,
      timeLimitSec: 1,
      modifiers: { incomeMul: 0, costMul: -1, eventBias: 3 },
      ai: { skill: 2, aggression: -1 },
    });
    expect(validateCourierLevel(broken).length).toBeGreaterThan(0);
  });

  it("ports the endless generator formulas for 101+", () => {
    const endless = generateEndlessLevel(101);
    expect(endless.id).toBe(101);
    expect(endless.endless).toBe(true);
    expect(endless.timeLimitSec).toBe(150);
    expect(endless.startMoney).toBe(11400);
    expect(endless.targetMoney % 500).toBe(0);
    expect(endless.targetMoney).toBeGreaterThanOrEqual(969500);
    expect(endless.modifiers).toEqual({ incomeMul: 2, costMul: 1.8, eventBias: 0.5 });
    expect(endless.ai).toEqual({ skill: 0.85, aggression: 0.95 });
    expect(generateEndlessLevel(101)).toEqual(endless);
    expect(generateEndlessLevel(120).targetMoney).toBeGreaterThan(endless.targetMoney);
    expect(levelConfig(101)).toEqual(endless);
  });

  it("exposes the legacy vehicle catalogue", () => {
    expect(VEHICLE_TYPES.motor.capacity).toBe(1);
    expect(VEHICLE_TYPES.mobil.speed).toBeGreaterThan(VEHICLE_TYPES.truk.speed);
    expect(VEHICLE_TYPES.truk.capacity).toBe(6);
  });
});
