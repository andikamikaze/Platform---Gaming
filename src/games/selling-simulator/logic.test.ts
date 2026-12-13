import { describe, expect, it } from "vitest";
import {
  DENOMS,
  applyCheat,
  applySellingAction,
  beginDay,
  createInitialState,
  dishQuality,
  endDay,
  hint,
  spawnCustomer,
  stepGame,
  type SellingState,
} from "./logic";
import { levelConfig } from "./levels";

function fresh(index = 1): SellingState {
  return createInitialState(levelConfig(index), index, 12345);
}

function withCustomer(state: SellingState, items: string[] = ["nasi", "ayam"]): void {
  state.customer = { name: "Tes", items, bungkus: false, patience: 100, big: false };
  state.phase = "prep";
}

function serveExact(state: SellingState, items: string[]): void {
  withCustomer(state, items);
  for (const id of items) applySellingAction(state, { type: "pick", id });
  applySellingAction(state, { type: "cook" });
  state.markerT = 0.5;
  applySellingAction(state, { type: "stop", pos: 0.5 });
}

function payExact(state: SellingState): void {
  while (state.change && state.change.given < state.change.due) {
    const remaining = state.change.due - state.change.given;
    const denom = [...DENOMS].reverse().find((d) => d <= remaining);
    if (!denom) break;
    applySellingAction(state, { type: "denom", value: denom });
  }
  applySellingAction(state, { type: "giveChange" });
}

describe("selling-simulator logic", () => {
  it("applies the level start conditions", () => {
    const state = fresh(1);
    expect(state.day).toBe(1);
    expect(state.levelName).toBe("Warung Pertama");
    expect(state.money).toBe(300000);
    expect(state.rep).toBe(50);
    expect(state.energy).toBe(100);
    expect(state.time).toBe(360);
    expect(state.weather).toBe("Cerah");
    expect(state.stock.nasi).toBe(6);
    expect(state.phase).toBe("between");
  });

  it("picks menu into the plate, then undoes and clears it", () => {
    const state = fresh();
    withCustomer(state, ["nasi", "ayam"]);
    const nasi = state.stock.nasi ?? 0;
    applySellingAction(state, { type: "pick", id: "nasi" });
    expect(state.plate).toEqual(["nasi"]);
    expect(state.stock.nasi).toBe(nasi - 1);
    applySellingAction(state, { type: "undo" });
    expect(state.plate).toEqual([]);
    expect(state.stock.nasi).toBe(nasi);

    applySellingAction(state, { type: "pick", id: "nasi" });
    applySellingAction(state, { type: "pick", id: "ayam" });
    applySellingAction(state, { type: "clear" });
    expect(state.plate).toEqual([]);

    state.stock.nasi = 0;
    applySellingAction(state, { type: "pick", id: "nasi" });
    expect(state.plate).toEqual([]);
  });

  it("scores dish quality from ingredients and timing", () => {
    const exact = dishQuality(["nasi", "ayam"], ["nasi", "ayam"], 0.5);
    expect(exact.ing).toBe(100);
    expect(exact.timing).toBe(100);
    expect(exact.quality).toBe(100);

    const offCentre = dishQuality(["nasi", "ayam"], ["nasi", "ayam"], 0.1);
    expect(offCentre.timing).toBe(20);
    expect(offCentre.quality).toBe(60);

    const extra = dishQuality(["nasi"], ["nasi", "ayam"], 0.5);
    expect(extra.ing).toBe(85);
  });

  it("serves a customer and runs the change minigame", () => {
    const state = fresh();
    const money = state.money;
    serveExact(state, ["nasi", "ikan", "ayam", "kentang", "tempe"]);
    expect(state.stats.served).toBe(1);
    expect(state.dayServed).toBe(1);
    expect(state.money).toBeGreaterThan(money);
    expect(state.phase).toBe("change");
    expect(state.change).not.toBeNull();
    payExact(state);
    expect(state.change).toBeNull();
    expect(state.stats.changePerfect).toBe(1);
    expect(state.phase).toBe("between");
  });

  it("times the wok and burns mistimed food", () => {
    const state = fresh();
    state.stock.ayam = 0;
    applySellingAction(state, { type: "cookTray", id: "ayam" });
    expect(state.frying?.id).toBe("ayam");
    expect(state.phase).toBe("fry");
    if (state.frying) state.frying.t = 80;
    applySellingAction(state, { type: "fryStop" });
    expect(state.frying).toBeNull();
    expect(state.stock.ayam).toBe(3); // 2 portions + perfect bonus

    state.stock.ayam = 0;
    applySellingAction(state, { type: "cookTray", id: "ayam" });
    if (state.frying) state.frying.t = 40;
    applySellingAction(state, { type: "fryStop" });
    expect(state.stock.ayam).toBe(0);
    expect(state.last.kind).toBe("fryBad");
  });

  it("loses patience and leaves when ignored", () => {
    const state = fresh();
    withCustomer(state);
    if (state.customer) state.customer.patience = 0.5;
    const rep = state.rep;
    for (let i = 0; i < 5; i += 1) stepGame(state, 0.1);
    expect(state.customer).toBeNull();
    expect(state.rep).toBe(rep - 3);
    expect(state.last.kind).toBe("angry");
  });

  it("ends the day and carries into the next level", () => {
    const state = fresh(1);
    endDay(state, true);
    expect(state.over).toBe(true);
    expect(state.phase).toBe("dayend");
    beginDay(state, levelConfig(2), 2);
    expect(state.over).toBe(false);
    expect(state.day).toBe(2);
    expect(state.levelName).toBe("Sarapan Tetangga");
    expect(state.time).toBe(360);
    expect(state.phase).toBe("between");
  });

  it("spawns the same customer for the same seed", () => {
    const first = fresh();
    const second = fresh();
    spawnCustomer(first);
    spawnCustomer(second);
    expect(first.customer).toEqual(second.customer);
    expect(first.customer?.items[0]).toBe("nasi");
  });

  it("hints the next shop action", () => {
    const state = fresh();
    withCustomer(state, ["nasi", "ayam"]);
    const text = hint(state);
    expect(text).toContain("Nasi Putih");
    expect(text).toContain("Ayam Goreng");
  });

  it("buys ingredients and wraps leftovers into sellable packs", () => {
    const state = fresh();
    state.ing.ayam = 0;
    const money = state.money;
    applySellingAction(state, { type: "buyIng", id: "ayam" });
    expect(state.ing.ayam).toBe(2);
    expect(state.money).toBeLessThan(money);

    withCustomer(state, ["nasi", "ayam"]);
    applySellingAction(state, { type: "pick", id: "nasi" });
    applySellingAction(state, { type: "pick", id: "ayam" });
    applySellingAction(state, { type: "wrap" });
    expect(state.plate).toEqual([]);
    expect(state.packs).toHaveLength(1);
    const packMoney = state.money;
    applySellingAction(state, { type: "sellPack", index: 0 });
    expect(state.packs).toHaveLength(0);
    expect(state.money).toBeGreaterThan(packMoney);
  });

  it("applies cheat toggles and flags the run", () => {
    const state = fresh();
    applyCheat(state, "perfect");
    expect(state.cheat.perfect).toBe(true);
    expect(state.cheated).toBe(true);
    applyCheat(state, "perfect");
    expect(state.cheat.perfect).toBe(false);
  });

  it("plays a full day without crashing", () => {
    const state = fresh(5);
    let steps = 0;
    while (!state.over && steps < 20000) {
      steps += 1;
      stepGame(state, 0.05);
      if (state.change) {
        while (state.change.given < state.change.due) {
          const remaining = state.change.due - state.change.given;
          const denom = [...DENOMS].reverse().find((d) => d <= remaining);
          if (!denom) break;
          applySellingAction(state, { type: "denom", value: denom });
        }
        applySellingAction(state, { type: "giveChange" });
      } else if (state.customer && state.phase === "prep") {
        for (const id of state.customer.items) {
          if ((state.stock[id] ?? 0) <= 0) applySellingAction(state, { type: "cookTray", id });
          applySellingAction(state, { type: "pick", id });
        }
        if (state.customer && state.plate.slice().sort().join() === state.customer.items.slice().sort().join()) {
          applySellingAction(state, { type: "cook" });
        }
      } else if (state.phase === "cook") {
        applySellingAction(state, { type: "stop", pos: state.markerT });
      } else if (state.frying && state.frying.t >= 70) {
        applySellingAction(state, { type: "fryStop" });
      }
    }
    expect(state.over).toBe(true);
    expect(steps).toBeLessThan(20000);
  });
});
