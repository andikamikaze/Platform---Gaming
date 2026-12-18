// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { FIXED_DT, shipSpeed } from "./logic";
import { ShipSimulatorSession } from "./session";
import { WORLD } from "./world";

const KEY = "gamespace.v2.ship-simulator";

function dockAt(session: ShipSimulatorSession, portIndex: number): void {
  const berth = WORLD.ports[portIndex]!.berths[0]!;
  session.ship.x = berth.x;
  session.ship.y = berth.y;
  session.ship.heading = berth.angle;
  session.ship.vx = 0;
  session.ship.vy = 0;
  session.requestDocking();
  session.tryMoor();
}

describe("ShipSimulatorSession", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts a fresh company off Merak", () => {
    const session = new ShipSimulatorSession();
    expect(session.money).toBe(25000);
    expect(session.reputation).toBe(0);
    expect(session.contract).toBeNull();
    expect(session.dockedPort).toBeNull();
    expect(session.ship.hull).toBe(100);
  });

  it("docks, takes a contract, delivers it and gets paid", () => {
    const session = new ShipSimulatorSession();
    dockAt(session, 0);
    expect(session.dockedPort).toBe(WORLD.ports[0]!.id);

    const offer = session.offersFor(WORLD.ports[0]!.id)[0]!;
    expect(session.acceptOffer(offer.id)).toBe(true);
    expect(session.ship.cargoTons).toBe(offer.tons);

    session.castOff();
    const destIndex = WORLD.ports.findIndex((port) => port.id === offer.toPort);
    dockAt(session, destIndex);
    expect(session.deliveryReady).toBe(true);

    const before = session.money;
    const result = session.deliverContract();
    expect(result).not.toBeNull();
    expect(session.money).toBeGreaterThan(before);
    expect(session.contract).toBeNull();
    expect(session.ship.cargoTons).toBe(0);
    expect(session.reputation).toBe(1);
  });

  it("buys fuel, repairs and upgrades while docked", () => {
    const session = new ShipSimulatorSession();
    dockAt(session, 0);
    session.ship.fuel = 100;
    session.ship.hull = 50;
    const money = session.money;

    expect(session.buyFuel()).toBe(true);
    expect(session.ship.fuel).toBe(session.fuelCapacity);
    expect(session.money).toBeLessThan(money);

    const afterFuel = session.money;
    expect(session.repairHull()).toBe(true);
    expect(session.ship.hull).toBe(100);
    expect(session.money).toBeLessThan(afterFuel);

    const afterRepair = session.money;
    expect(session.buyUpgrade("engine")).toBe(true);
    expect(session.upgrades.engine).toBe(1);
    expect(session.money).toBeLessThan(afterRepair);
  });

  it("refuses port services out at sea", () => {
    const session = new ShipSimulatorSession();
    session.ship.fuel = 10;
    expect(session.buyFuel()).toBe(false);
    expect(session.buyUpgrade("engine")).toBe(false);
  });

  it("persists the company and reloads it", () => {
    const session = new ShipSimulatorSession();
    session.cheatMoney(500);
    session.persist();
    const next = new ShipSimulatorSession();
    expect(next.money).toBe(25500);
  });

  it("wipes everything on a new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 2,
        money: 90000,
        reputation: 4,
        fuel: 300,
        hull: 40,
        upgrades: { engine: 3, rudder: 2, tank: 1, radar: 1, hull: 2 },
        contract: null,
        pos: null,
        clockMin: 5000,
        stats: { deliveries: 12, failed: 1, distance: 9000, earnings: 65000 },
      }),
    );
    const session = new ShipSimulatorSession();
    expect(session.money).toBe(90000);
    expect(session.upgrades.engine).toBe(3);
    session.newGame();
    expect(session.money).toBe(25000);
    expect(session.upgrades.engine).toBe(0);
    expect(session.reputation).toBe(0);
    expect(session.contract).toBeNull();
  });

  it("drives the ship forward through the fixed-step loop", () => {
    const session = new ShipSimulatorSession();
    session.telegraph(4);
    for (let i = 0; i < 600; i += 1) session.advance(FIXED_DT);
    expect(shipSpeed(session.ship)).toBeGreaterThan(2);
  });

  it("ignores a schema-1 save from the old arcade game", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 12, bestScore: 300 }));
    const session = new ShipSimulatorSession();
    expect(session.money).toBe(25000);
  });
});
