import { afterEach, describe, expect, it } from "vitest";
import { freshProgress, isNight, loadProgress, saveProgress, weatherAt, TruckSession, type DeliveryOutcome } from "./session";
import { poiById } from "./world";

const IDLE = { throttle: false, brake: false, steer: 0 as const, handbrake: true };

function fakeStorage(): void {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: Storage }).localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as Storage;
}

afterEach(() => {
  delete (globalThis as { localStorage?: Storage }).localStorage;
});

describe("truck session", () => {
  it("starts a fresh career without a save", () => {
    const session = new TruckSession();
    expect(session.money).toBeGreaterThan(0);
    expect(session.debt).toBeGreaterThan(0);
    expect(session.stage).toBe("none");
    expect(session.offers.length).toBeGreaterThan(0);
    expect(Number.isFinite(session.rig.x)).toBe(true);
    expect(session.traffic.cars.length).toBeGreaterThan(0);
  });

  it("runs a full delivery and pays out", () => {
    const results: DeliveryOutcome[] = [];
    const session = new TruckSession({ onResult: (r) => results.push(r) });
    const offer = session.offers[0]!;
    expect(session.acceptOffer(offer)).toBe(true);
    expect(session.stage).toBe("toPickup");

    const from = poiById(session.world, offer.from.id)!;
    session.rig.x = from.dock!.x;
    session.rig.y = from.dock!.y;
    session.rig.speed = 0;
    expect(session.prompt()?.kind).toBe("load");
    session.beginLoading();
    for (let i = 0; i < 4 * 60; i += 1) session.advance(1 / 60, IDLE);
    expect(session.stage).toBe("toDropoff");
    expect(session.job?.loaded).toBe(true);

    const to = poiById(session.world, offer.to.id)!;
    session.rig.x = to.dock!.x;
    session.rig.y = to.dock!.y;
    session.rig.speed = 0;
    expect(session.prompt()?.kind).toBe("unload");
    const moneyBefore = session.money;
    session.beginUnloading();
    for (let i = 0; i < 4 * 60; i += 1) session.advance(1 / 60, IDLE);

    expect(results.length).toBe(1);
    expect(results[0]!.total).toBeGreaterThan(0);
    expect(session.money).toBeGreaterThan(moneyBefore);
    expect(session.stage).toBe("none");
    expect(session.job).toBeNull();
  });

  it("refuels, repairs and rests", () => {
    const session = new TruckSession();
    session.money = 10_000_000;
    session.rig.fuelL = 0;
    const liters = session.refuel(60);
    expect(liters).toBeGreaterThan(0);
    expect(session.rig.fuelL).toBeGreaterThan(0);

    session.rig.damage = 20;
    expect(session.repairCost()).toBeGreaterThan(0);
    expect(session.repair()).toBe(true);
    expect(session.rig.damage).toBe(0);

    session.fatigue = 50;
    const clock = session.clockMin;
    session.rest(45);
    expect(session.fatigue).toBeLessThan(50);
    expect(session.clockMin).toBeGreaterThan(clock);
  });

  it("round-trips the career save", () => {
    fakeStorage();
    const session = new TruckSession();
    session.money = 12_345_678;
    session.clockMin = 2000;
    session.save();
    const loaded = loadProgress();
    expect(loaded.money).toBe(12_345_678);
    expect(loaded.clockMin).toBe(2000);
    expect(loaded.owned.length).toBeGreaterThan(0);
  });

  it("keeps the weather deterministic", () => {
    expect(weatherAt(600, 991).kind).toBe(weatherAt(600, 991).kind);
    expect(weatherAt(600, 991).grip).toBeGreaterThan(0);
    expect(weatherAt(600, 991).grip).toBeLessThanOrEqual(1);
    expect(isNight(2 * 60)).toBe(true);
    expect(isNight(12 * 60)).toBe(false);
    expect(isNight(20 * 60)).toBe(true);
  });

  it("marks a fresh progress as day one", () => {
    const p = freshProgress();
    expect(p.schema).toBe(2);
    expect(p.owned.length).toBe(1);
    expect(p.clockMin).toBe(360);
  });

  it("saves through progress without localStorage", () => {
    expect(() => saveProgress(freshProgress())).not.toThrow();
  });
});
