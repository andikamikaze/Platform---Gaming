import { describe, expect, it } from "vitest";
import {
  CARGO_TYPES,
  TRUCKS,
  UPGRADES,
  formatClock,
  formatMoney,
  formatMoneyShort,
  freshOwned,
  freshUpgrades,
  generateOffers,
  offerPay,
  specFor,
  truckById,
  upgradeCost,
} from "./economy";
import { getWorld } from "./world";

describe("economy", () => {
  it("has unique truck and cargo ids", () => {
    expect(new Set(TRUCKS.map((t) => t.id)).size).toBe(TRUCKS.length);
    expect(new Set(CARGO_TYPES.map((c) => c.id)).size).toBe(CARGO_TYPES.length);
    expect(TRUCKS.some((t) => t.kind === "rigid")).toBe(true);
    expect(TRUCKS.some((t) => t.kind === "semi")).toBe(true);
  });

  it("turns upgrades into better specs", () => {
    const base = freshOwned("hauler");
    const tuned = freshOwned("hauler");
    tuned.upgrades = { ...freshUpgrades(), engine: 4, brakes: 2, tank: 3 };
    const a = specFor(base);
    const b = specFor(tuned);
    expect(b.power).toBeGreaterThan(a.power);
    expect(b.brake).toBeGreaterThan(a.brake);
    expect(b.tankL).toBeGreaterThan(a.tankL);
    expect(b.id).toBe(a.id);
  });

  it("prices upgrades higher each level", () => {
    for (const spec of UPGRADES) {
      expect(upgradeCost(spec.id, 1)).toBeGreaterThan(upgradeCost(spec.id, 0));
      expect(upgradeCost(spec.id, 4)).toBeGreaterThan(upgradeCost(spec.id, 1));
    }
  });

  it("pays more for longer and heavier hauls", () => {
    expect(offerPay(20, 10, 1, 0)).toBeGreaterThan(offerPay(10, 10, 1, 0));
    expect(offerPay(10, 20, 1, 0)).toBeGreaterThan(offerPay(10, 10, 1, 0));
    expect(offerPay(10, 10, 1, 3)).toBeGreaterThan(offerPay(10, 10, 1, 0));
  });

  it("generates deterministic, valid offers", () => {
    const world = getWorld();
    const a = generateOffers(world, 3, 0, 5);
    const b = generateOffers(world, 3, 0, 5);
    expect(a.length).toBeGreaterThan(0);
    expect(a.map((o) => o.id)).toEqual(b.map((o) => o.id));
    expect(a.map((o) => o.pay)).toEqual(b.map((o) => o.pay));
    /* The first offer is always a local starter run. */
    expect(a[0]!.from.city).toBe(a[0]!.to.city);
    for (const offer of a) {
      expect(offer.from.kind).toBe("warehouse");
      expect(offer.to.kind).toBe("industry");
      expect(offer.from.id).not.toBe(offer.to.id);
      expect(offer.pay).toBeGreaterThan(0);
      expect(offer.distanceKm).toBeGreaterThan(0);
      expect(offer.deadlineMin).toBeGreaterThan(offer.roadMinutes);
    }
    expect(generateOffers(world, 4, 0, 5).map((o) => o.id)).not.toEqual(a.map((o) => o.id));
  });

  it("formats money and the clock", () => {
    expect(formatMoney(1_500_000)).toBe("Rp1.500.000");
    expect(formatMoneyShort(12_500_000)).toBe("Rp12,5 jt");
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(6 * 60 + 5)).toBe("06:05");
    expect(formatClock(23 * 60 + 59)).toBe("23:59");
  });

  it("falls back to the starter truck for unknown ids", () => {
    expect(truckById("nope").id).toBe(TRUCKS[0]!.id);
  });
});
