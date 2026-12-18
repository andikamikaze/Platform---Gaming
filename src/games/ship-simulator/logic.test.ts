import { describe, expect, it } from "vitest";
import {
  FIXED_DT,
  START_CLOCK,
  acceptOffer,
  cargoSpec,
  checkBerth,
  clockLabel,
  createShip,
  darkness,
  generateOffers,
  isNight,
  payoutFor,
  shipDraft,
  shipKnots,
  shipSpeed,
  stepShip,
  upgradeCost,
  weatherAt,
  type ShipState,
  type StepContext,
} from "./logic";
import { WORLD } from "./world";

const OPEN = { x: 2300, y: 2150 };

function context(): StepContext {
  return { world: WORLD, weather: weatherAt(START_CLOCK, 991), elapsed: 1, traffic: [] };
}

function advance(ship: ShipState, seconds: number, input = { left: false, right: false }, ctx = context()): void {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i += 1) stepShip(ship, FIXED_DT, input, ctx);
}

describe("ship physics", () => {
  it("spools the telegraph gradually and builds real speed", () => {
    const ship = createShip(OPEN.x, OPEN.y, 0);
    ship.order = 4;
    advance(ship, 2);
    const early = shipSpeed(ship);
    advance(ship, 12);
    expect(shipSpeed(ship)).toBeGreaterThan(early);
    expect(shipKnots(ship)).toBeGreaterThan(3);
    expect(ship.power).toBeGreaterThan(0.9);
  });

  it("keeps momentum after the engine is ordered to stop", () => {
    const ship = createShip(OPEN.x, OPEN.y, 0);
    ship.order = 4;
    advance(ship, 14);
    const cruise = shipSpeed(ship);
    ship.order = 0;
    advance(ship, 1);
    expect(shipSpeed(ship)).toBeGreaterThan(cruise * 0.6);
  });

  it("sails astern with a negative forward speed", () => {
    const ship = createShip(OPEN.x, OPEN.y, 0);
    ship.order = -2;
    advance(ship, 12);
    expect(ship.vx).toBeLessThan(0);
  });

  it("turns only while water flows past the rudder", () => {
    const still = createShip(OPEN.x, OPEN.y, 0);
    advance(still, 3, { left: false, right: true });
    expect(Math.abs(still.heading)).toBeLessThan(0.02);

    const moving = createShip(OPEN.x, OPEN.y, 0);
    moving.order = 3;
    advance(moving, 6);
    const before = moving.heading;
    advance(moving, 6, { left: false, right: true });
    expect(moving.heading).toBeGreaterThan(before + 0.05);
  });

  it("grounds on an island and damages the hull when driven fast", () => {
    const island = WORLD.islands[0]!;
    const ship = createShip(island.cx, island.cy, 0);
    ship.vx = 25;
    const report = stepShip(ship, FIXED_DT, { left: false, right: false }, context());
    expect(report.grounded).toBe(true);
    expect(ship.hull).toBeLessThan(100);
  });

  it("damages the hull when ramming a breakwater", () => {
    const arm = WORLD.ports[0]!.breakwaters[0]!;
    const mx = (arm.ax + arm.bx) / 2;
    const my = (arm.ay + arm.by) / 2;
    const dx = arm.bx - arm.ax;
    const dy = arm.by - arm.ay;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    const ship = createShip(mx + nx * 20, my + ny * 20, Math.atan2(-ny, -nx));
    ship.vx = -nx * 30;
    ship.vy = -ny * 30;
    let impact = 0;
    for (let i = 0; i < 30; i += 1) impact = Math.max(impact, stepShip(ship, FIXED_DT, { left: false, right: false }, context()).impact);
    expect(impact).toBeGreaterThan(0);
    expect(ship.hull).toBeLessThan(100);
  });

  it("grows the draft with cargo", () => {
    const light = createShip(OPEN.x, OPEN.y, 0);
    const loaded = createShip(OPEN.x, OPEN.y, 0);
    loaded.cargoTons = 400;
    expect(shipDraft(loaded)).toBeGreaterThan(shipDraft(light));
  });
});

describe("berthing", () => {
  it("accepts a slow, aligned ship inside the berth box", () => {
    const berth = WORLD.ports[0]!.berths[0]!;
    const ship = createShip(berth.x, berth.y, berth.angle);
    expect(checkBerth(berth, ship).ok).toBe(true);
    ship.vx = 10;
    expect(checkBerth(berth, ship).speedOk).toBe(false);
    ship.vx = 0;
    ship.heading = berth.angle + Math.PI / 2;
    expect(checkBerth(berth, ship).angleOk).toBe(false);
  });
});

describe("weather & clock", () => {
  it("is deterministic for a clock value and seed", () => {
    expect(weatherAt(120, 7)).toEqual(weatherAt(120, 7));
    const a = weatherAt(0, 3);
    expect(a.waveHeight).toBeGreaterThan(0);
    expect(a.waveHeight).toBeLessThanOrEqual(1);
    expect(["clear", "cloudy", "fog", "rain", "storm"]).toContain(a.state);
  });

  it("labels the clock with day names", () => {
    expect(clockLabel(0)).toBe("Sen 00:00");
    expect(clockLabel(6 * 60)).toBe("Sen 06:00");
    expect(clockLabel(1440 + 75)).toBe("Sel 01:15");
  });

  it("knows when it is night and how dark", () => {
    expect(isNight(0)).toBe(true);
    expect(isNight(12 * 60)).toBe(false);
    expect(isNight(20 * 60)).toBe(true);
    expect(darkness(0)).toBeGreaterThan(darkness(12 * 60));
    expect(darkness(12 * 60)).toBeLessThan(0.2);
  });
});

describe("contracts & economy", () => {
  it("generates stable, payable offers that never target the offering port", () => {
    const a = generateOffers(WORLD, "merak", 6 * 60, 0);
    const b = generateOffers(WORLD, "merak", 6 * 60, 0);
    expect(a).toEqual(b);
    expect(a.length).toBe(3);
    for (const offer of a) {
      expect(offer.toPort).not.toBe("merak");
      expect(offer.reward).toBeGreaterThan(0);
      expect(offer.distance).toBeGreaterThan(0);
      expect(cargoSpec(offer.cargo).name.length).toBeGreaterThan(0);
    }
  });

  it("pays less for late or damaged cargo", () => {
    const offer = generateOffers(WORLD, "merak", 6 * 60, 0)[0]!;
    const contract = acceptOffer(offer, 0, 1);
    const clean = payoutFor(contract, contract.deadlineAt - 10, 1);
    const late = payoutFor(contract, contract.deadlineAt + 120, 1);
    const damaged = payoutFor(contract, contract.deadlineAt - 10, 0.4);
    expect(clean.onTime).toBe(true);
    expect(late.onTime).toBe(false);
    expect(late.totalPay).toBeLessThan(clean.totalPay);
    expect(damaged.totalPay).toBeLessThan(clean.totalPay);
  });

  it("makes each upgrade level pricier", () => {
    expect(upgradeCost("engine", 1)).toBeGreaterThan(upgradeCost("engine", 0));
    expect(upgradeCost("engine", 3)).toBeGreaterThan(upgradeCost("engine", 2));
  });
});
