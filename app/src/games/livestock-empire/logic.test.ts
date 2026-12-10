import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_MAX,
  FEED_BATCH,
  applyAction,
  buyCost,
  feedUnitCost,
  generateEndlessLevel,
  isLevelSolvable,
  makeLivestockState,
  mulberry32,
  sellPrice,
  simulateReference,
  validateLivestockLevel,
  type LevelModifiers,
  type LivestockLevel,
} from "./logic";
import { levelConfig } from "./levels";

const flat: LevelModifiers = { incomeMul: 1, costMul: 1 };

const custom: LivestockLevel = {
  id: 1,
  name: "Test Barn",
  startMoney: 1000,
  startFeed: 100,
  targetMoney: 1_000_000,
  dayLimit: 5,
  salesPerDay: 1,
  species: ["chicken", "cow", "sheep"],
  modifiers: flat,
  note: "Test scenario.",
};

describe("livestock economy prices", () => {
  it("applies level modifiers to buy, sell and feed prices", () => {
    expect(buyCost("chicken", flat)).toBe(10);
    expect(buyCost("chicken", { incomeMul: 1, costMul: 1.2 })).toBe(12);
    // Same float behaviour as the legacy Math.ceil(100 * 1.1).
    expect(buyCost("cow", { incomeMul: 1, costMul: 1.1 })).toBe(111);
    expect(sellPrice("chicken", flat)).toBe(25);
    expect(sellPrice("chicken", { incomeMul: 0.9, costMul: 1 })).toBe(23);
    expect(sellPrice("chicken", { incomeMul: 0.01, costMul: 1 })).toBe(1);
    expect(feedUnitCost(flat)).toBe(2);
    expect(feedUnitCost({ incomeMul: 1, costMul: 1.1 })).toBe(3);
  });
});

describe("barn actions", () => {
  it("buys, feeds to 100% and sells the whole herd", () => {
    const state = makeLivestockState(levelConfig(1));
    applyAction(state, { type: "buy", kind: "chicken", amount: 6 });
    expect(state.money).toBe(40);
    applyAction(state, { type: "feed", amount: FEED_BATCH });
    expect(state.maturity.chicken).toBe(50);
    applyAction(state, { type: "buyFeed", amount: FEED_BATCH });
    expect(state.money).toBe(20);
    applyAction(state, { type: "feed", amount: FEED_BATCH });
    expect(state.maturity.chicken).toBe(100);
    applyAction(state, { type: "sell", kind: "chicken" });
    expect(state.livestock.chicken).toBe(0);
    expect(state.money).toBe(170);
    expect(state.phase).toBe("won");
  });

  it("buys the maximum herd while reserving feed money", () => {
    const state = makeLivestockState(levelConfig(1));
    applyAction(state, { type: "buy", kind: "chicken", max: true });
    // 20 feed needed to mature, 10 owned -> 10 more = $20 reserve.
    expect(state.livestock.chicken).toBe(8);
    expect(state.money).toBe(20);
  });

  it("shares one maturity bar per species and feeds deterministically", () => {
    const first = makeLivestockState(custom);
    const second = makeLivestockState(custom);
    for (const state of [first, second]) {
      applyAction(state, { type: "buy", kind: "chicken", amount: 2 });
      applyAction(state, { type: "buy", kind: "cow", amount: 1 });
      applyAction(state, { type: "feed", amount: 20 });
    }
    expect(first.maturity).toEqual(second.maturity);
    expect(first.maturity.chicken + first.maturity.cow).toBe(100);
    expect(first.rngState).toBe(second.rngState);
  });

  it("stops feeding a herd once it is mature", () => {
    const state = makeLivestockState(custom);
    applyAction(state, { type: "buy", kind: "chicken", amount: 1 });
    state.feed = 100;
    state.maturity.chicken = 95;
    applyAction(state, { type: "feed", amount: 10 });
    expect(state.maturity.chicken).toBe(100);
    expect(state.feed).toBe(90);
  });

  it("limits sales per day and unlocks the next day", () => {
    const state = makeLivestockState(custom);
    applyAction(state, { type: "buy", kind: "chicken", amount: 1 });
    applyAction(state, { type: "feed", amount: 20 });
    applyAction(state, { type: "sell", kind: "chicken" });
    expect(state.salesToday).toBe(1);
    expect(state.soldToday.chicken).toBe(true);
    applyAction(state, { type: "sell", kind: "chicken" });
    expect(state.notice).toContain("already sold today");
    applyAction(state, { type: "nextDay" });
    expect(state.salesToday).toBe(0);
    expect(state.soldToday.chicken).toBe(false);
  });

  it("locks species the level does not allow", () => {
    const state = makeLivestockState(levelConfig(1));
    applyAction(state, { type: "buy", kind: "cow", amount: 1 });
    expect(state.livestock.cow).toBe(0);
    expect(state.notice).toContain("not available");
  });

  it("charges feed at the end of the day and starves when short", () => {
    const fed = makeLivestockState(custom);
    applyAction(fed, { type: "buy", kind: "cow", amount: 1 });
    fed.feed = 5;
    applyAction(fed, { type: "nextDay" });
    expect(fed.day).toBe(2);
    expect(fed.feed).toBe(0);
    expect(fed.maturity.cow).toBe(2);

    const hungry = makeLivestockState(custom);
    applyAction(hungry, { type: "buy", kind: "cow", amount: 1 });
    hungry.feed = 1;
    hungry.maturity.cow = 50;
    applyAction(hungry, { type: "nextDay" });
    expect(hungry.feed).toBe(0);
    expect(hungry.maturity.cow).toBe(45);
  });

  it("loses when the day limit is exceeded", () => {
    const state = makeLivestockState(levelConfig(1));
    applyAction(state, { type: "nextDay" });
    expect(state.day).toBe(2);
    expect(state.phase).toBe("play");
    applyAction(state, { type: "nextDay" });
    expect(state.phase).toBe("lost");
    expect(state.day).toBe(2);
  });

  it("ignores actions after the level ends", () => {
    const state = makeLivestockState(levelConfig(1));
    state.money = state.targetMoney;
    applyAction(state, { type: "nextDay" });
    expect(state.phase).toBe("won");
    const money = state.money;
    applyAction(state, { type: "buy", kind: "chicken", amount: 1 });
    expect(state.money).toBe(money);
  });
});

describe("reference policy and endless generator", () => {
  it("beats the first level", () => {
    const level = levelConfig(1);
    const result = simulateReference(level);
    expect(result.win).toBe(true);
    expect(result.money).toBeGreaterThanOrEqual(level.targetMoney);
    expect(result.log.length).toBeGreaterThan(0);
  });

  it("generates deterministic endless levels from 101", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.id).toBe(101);
    expect(first.endless).toBe(true);
    expect(first.species.length).toBeGreaterThan(0);
    expect(isLevelSolvable(first)).toBe(true);
    expect(generateEndlessLevel(1).id).toBe(101);
  });

  it("serves the legacy table for 1-100 and the generator after", () => {
    expect(levelConfig(1).name).toBe("Peternakan Pertama");
    expect(levelConfig(CAMPAIGN_MAX).id).toBe(100);
    expect(levelConfig(101).id).toBe(101);
    expect(levelConfig(101).endless).toBe(true);
  });
});

describe("level validation", () => {
  it("rejects broken level payloads", () => {
    const level = levelConfig(1);
    expect(validateLivestockLevel(level)).toEqual([]);
    expect(validateLivestockLevel({ ...level, targetMoney: 0 })).not.toEqual([]);
    expect(validateLivestockLevel({ ...level, species: [] })).not.toEqual([]);
    expect(validateLivestockLevel({ ...level, dayLimit: 0 })).not.toEqual([]);
    expect(validateLivestockLevel({ ...level, modifiers: { incomeMul: 0, costMul: 1 } })).not.toEqual([]);
  });

  it("seeds the shared RNG deterministically", () => {
    const first = mulberry32(123);
    const second = mulberry32(123);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });
});
