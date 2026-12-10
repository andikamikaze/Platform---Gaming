import { describe, expect, it } from "vitest";
import {
  BASE_PRICES,
  ITEM_IDS,
  applyActionToState,
  createCampaignState,
  demandWeights,
  formatMoney,
  marketingUpgradeCost,
  maxPriceFor,
  mulberry32,
  normalizeLevel,
  restockCostFor,
  shelfUpgradeCost,
  simulateReferenceBot,
  stepSimulation,
  totalStock,
  type SupermarketState,
} from "./logic";

const quiet = (): number => 0.99;

function baseLevel() {
  return normalizeLevel({ id: 1, name: "Test Store", targetMoney: 99999, dayLimit: 5 });
}

function baseState(): SupermarketState {
  return createCampaignState(baseLevel());
}

describe("supermarket empire rules", () => {
  it("normalizes legacy level defaults and clamps modifiers", () => {
    const level = normalizeLevel({ id: 7, name: "Raw", modifiers: { costMul: 0, eventBias: 5 }, ai: { skill: 4 } });
    expect(level.id).toBe(7);
    expect(level.dayLimit).toBe(8);
    expect(level.shelfSpace).toBe(50);
    expect(level.startStock.apple).toBe(10);
    expect(level.modifiers.costMul).toBe(0.1);
    expect(level.modifiers.eventBias).toBe(1);
    expect(level.ai.skill).toBe(1);
  });

  it("restocks only with enough money and shelf space", () => {
    const level = baseLevel();
    const state = baseState();
    state.money = 100;
    expect(applyActionToState(state, level, { type: "restock", item: "apple" })).toBe(true);
    expect(state.inventory.apple).toBe(20);
    expect(state.money).toBe(100 - restockCostFor(level, "apple"));

    const before = state.money;
    state.shelfSpace = totalStock(state.inventory);
    expect(applyActionToState(state, level, { type: "restock", item: "bread" })).toBe(false);
    expect(state.money).toBe(before);

    state.shelfSpace = 500;
    state.money = 0;
    expect(applyActionToState(state, level, { type: "restock", item: "milk" })).toBe(false);
  });

  it("moves prices by one unit and never below cost", () => {
    const level = baseLevel();
    const state = baseState();
    expect(applyActionToState(state, level, { type: "change_price", item: "apple", delta: -1 })).toBe(true);
    expect(state.prices.apple).toBe(1);
    expect(applyActionToState(state, level, { type: "change_price", item: "apple", delta: -1 })).toBe(false);
    expect(state.prices.apple).toBe(1);

    const before = state.prices.electronics;
    expect(applyActionToState(state, level, { type: "change_price", item: "electronics", delta: 1 })).toBe(true);
    expect(state.prices.electronics).toBe(before + 1);
  });

  it("buys shelf and marketing upgrades when affordable", () => {
    const level = baseLevel();
    const state = baseState();
    state.money = 1000;
    expect(applyActionToState(state, level, { type: "upgrade_shelf" })).toBe(true);
    expect(state.shelfSpace).toBe(level.shelfSpace + 50);
    expect(state.money).toBe(1000 - shelfUpgradeCost(level));

    const beforeMarketing = state.marketingLevel;
    expect(applyActionToState(state, level, { type: "upgrade_marketing" })).toBe(true);
    expect(state.marketingLevel).toBe(beforeMarketing + 1);
    expect(state.money).toBe(1000 - shelfUpgradeCost(level) - marketingUpgradeCost(level));

    state.money = 0;
    expect(applyActionToState(state, level, { type: "upgrade_shelf" })).toBe(false);
    expect(applyActionToState(state, level, { type: "upgrade_marketing" })).toBe(false);
  });

  it("biases demand toward expensive goods with a positive event bias", () => {
    const staples = demandWeights(normalizeLevel({ id: 1, name: "Staples", modifiers: { eventBias: -0.5 } }));
    const luxury = demandWeights(normalizeLevel({ id: 1, name: "Luxury", modifiers: { eventBias: 0.5 } }));
    expect(staples.apple).toBeGreaterThan(staples.electronics);
    expect(luxury.electronics).toBeGreaterThan(luxury.apple);
  });

  it("raises the accepted price with customer skill", () => {
    const picky = normalizeLevel({ id: 1, name: "Picky", ai: { skill: 0 } });
    const vip = normalizeLevel({ id: 1, name: "VIP", ai: { skill: 1 } });
    expect(maxPriceFor(vip, "electronics")).toBeGreaterThan(maxPriceFor(picky, "electronics"));
    expect(maxPriceFor(picky, "apple")).toBeGreaterThanOrEqual(Math.ceil(1));
  });

  it("serves a customer: money, stock, reputation and served count", () => {
    const level = baseLevel();
    const state = baseState();
    state.customers.push({ id: 1, x: 175, y: 150, targetItem: "apple", state: "buying", timer: 1 });
    state.prices.apple = BASE_PRICES.apple;
    const money = state.money;
    const rep = state.reputation;
    const stock = state.inventory.apple;

    stepSimulation(state, level, quiet);

    expect(state.money).toBe(money + BASE_PRICES.apple);
    expect(state.inventory.apple).toBe(stock - 1);
    expect(state.reputation).toBe(rep + 1);
    expect(state.served).toBe(1);
    expect(state.customers[0]?.state).toBe("happy");
  });

  it("punishes overpricing and empty shelves with reputation loss", () => {
    const level = baseLevel();
    const pricey = baseState();
    pricey.customers.push({ id: 1, x: 175, y: 150, targetItem: "apple", state: "buying", timer: 1 });
    pricey.prices.apple = maxPriceFor(level, "apple") + 1;
    const repBefore = pricey.reputation;
    stepSimulation(pricey, level, quiet);
    expect(pricey.reputation).toBeLessThan(repBefore);
    expect(pricey.customers[0]?.state).toBe("angry");

    const empty = baseState();
    empty.inventory.apple = 0;
    empty.customers.push({ id: 1, x: 175, y: 150, targetItem: "apple", state: "buying", timer: 1 });
    const emptyRep = empty.reputation;
    stepSimulation(empty, level, quiet);
    expect(empty.reputation).toBeLessThan(emptyRep);
    expect(empty.customers[0]?.state).toBe("angry");
  });

  it("spawns customers from the rng stream", () => {
    const level = baseLevel();
    const state = baseState();
    stepSimulation(state, level, () => 0);
    expect(state.customers).toHaveLength(1);
    const customer = state.customers[0];
    expect(ITEM_IDS).toContain(customer?.targetItem);
    expect(customer?.targetItem).toBe("apple");
    expect(customer?.state).toBe("walking");
    expect(customer?.x).toBeGreaterThanOrEqual(100);
    expect(customer?.y).toBeLessThanOrEqual(500);
  });

  it("charges rent on rollover and loses after the last day", () => {
    const level = normalizeLevel({ id: 1, name: "Short", targetMoney: 99999, dayLimit: 2, rent: 15 });
    const state = createCampaignState(level);
    state.day = 2;
    state.time = 99.8;
    const money = state.money;

    const result = stepSimulation(state, level, quiet);

    expect(result).toBe("lost");
    expect(state.day).toBe(3);
    expect(state.money).toBe(money - 15);
  });

  it("wins as soon as the money target is reached", () => {
    const level = normalizeLevel({ id: 1, name: "Win", targetMoney: 500 });
    const state = createCampaignState(level);
    state.money = 500;
    expect(stepSimulation(state, level, quiet)).toBe("won");
  });

  it("keeps the reference bot deterministic", () => {
    const level = baseLevel();
    const first = simulateReferenceBot(level, 7);
    const second = simulateReferenceBot(level, 7);
    expect(first.maxMoney).toBe(second.maxMoney);
    expect(first.served).toBe(second.served);
    expect(first.maxMoney).toBeGreaterThanOrEqual(level.startMoney);
  });

  it("generates the same seeded random stream twice", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const c = mulberry32(4321);
    const seqA = [a(), a(), a()];
    const seqB = [b(), b(), b()];
    const seqC = [c(), c(), c()];
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("formats money like the legacy HUD", () => {
    expect(formatMoney(400)).toBe("$400");
    expect(formatMoney(1234.6)).toBe("$1,235");
    expect(formatMoney(Number.NaN)).toBe("$0");
  });
});
