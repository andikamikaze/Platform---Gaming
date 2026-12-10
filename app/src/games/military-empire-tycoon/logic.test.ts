import { describe, expect, it } from "vitest";
import {
  BUILDING_KEYS,
  applyCampaignAction,
  applySandboxAction,
  buildCost,
  computeScore,
  createCampaignState,
  createSandboxState,
  endlessLevel,
  formatMoney,
  formatTime,
  hqMultiplier,
  makeBuildings,
  mulberry32,
  production,
  rivalMoneyAt,
  rivalReachSecond,
  simulateReference,
  stepCampaignSecond,
  stepSandbox,
  taxAmount,
  validateMilitaryLevel,
  type MilitaryLevel,
} from "./logic";

const LEVEL: MilitaryLevel = {
  id: 1,
  name: "Test Base",
  startCapital: { money: 1000, steel: 0, fuel: 0, manpower: 10 },
  targetMoney: 5000,
  timeLimitSec: 120,
  ai: { skill: 0.5, aggression: 0.5 },
  objective: "money",
  modifiers: { incomeMul: 1, costMul: 1, taxMul: 0.5 },
  note: "fixture",
};

describe("military empire economy", () => {
  it("multiplies production by HQ level", () => {
    expect(hqMultiplier(makeBuildings({ hq: 1 }))).toBe(1);
    expect(hqMultiplier(makeBuildings({ hq: 2 }))).toBe(1.5);
    expect(hqMultiplier(makeBuildings({ hq: 3 }))).toBe(2);
  });

  it("scales build costs and tax with the level modifiers", () => {
    expect(buildCost("mine")).toEqual({ money: 500, steel: 0, fuel: 0 });
    expect(buildCost("refinery")).toEqual({ money: 500, steel: 50, fuel: 0 });
    expect(buildCost("hq", LEVEL)).toEqual({ money: 5000, steel: 500, fuel: 500 });

    const expensive: MilitaryLevel = { ...LEVEL, modifiers: { ...LEVEL.modifiers, costMul: 1.2 } };
    expect(buildCost("hq", expensive)).toEqual({ money: 6000, steel: 600, fuel: 600 });
    expect(taxAmount(makeBuildings({ hq: 2 }), LEVEL)).toBe(100);
  });

  it("produces every resource line each second", () => {
    const buildings = makeBuildings({ hq: 2, mine: 2, refinery: 1, barracks: 1, trainingCamp: 2 });
    const prod = production(buildings, LEVEL);
    expect(prod.steel).toBeCloseTo(2 * 5 * 1.5);
    expect(prod.fuel).toBeCloseTo(1 * 5 * 1.5);
    expect(prod.manpower).toBeCloseTo(1 * 2 * 1.5);
    expect(prod.money).toBeCloseTo((10 + 2 * 20) * 1.5);
  });

  it("scores resources and buildings with the legacy weights", () => {
    expect(
      computeScore(
        { money: 100, steel: 2, fuel: 3, manpower: 4 },
        makeBuildings({ hq: 1, mine: 1 }),
      ),
    ).toBe(100 + 20 + 60 + 200 + 1000 + 500);
  });

  it("keeps the legacy build-menu order", () => {
    expect(BUILDING_KEYS).toEqual(["mine", "refinery", "barracks", "trainingCamp", "hq"]);
  });

  it("formats money and time like the legacy HUD", () => {
    expect(formatMoney(2670)).toBe("$2,670");
    expect(formatMoney(-5)).toBe("$0");
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(61)).toBe("1:01");
    expect(formatTime(59.2)).toBe("1:00");
  });
});

describe("deterministic support", () => {
  it("repeats the seeded RNG", () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    const other = mulberry32(43);
    expect(other()).not.toBe(second());
  });

  it("paces the rival toward the target deterministically", () => {
    const reach = rivalReachSecond(LEVEL);
    expect(reach).toBeGreaterThanOrEqual(5);
    expect(reach).toBeLessThanOrEqual(LEVEL.timeLimitSec);
    expect(rivalMoneyAt(LEVEL, 0)).toBe(LEVEL.startCapital.money);
    expect(rivalMoneyAt(LEVEL, reach)).toBe(LEVEL.targetMoney);
    expect(rivalMoneyAt(LEVEL, 12)).toBeGreaterThanOrEqual(rivalMoneyAt(LEVEL, 6));
  });

  it("runs the reference planner to a win before the rival", () => {
    const ref = simulateReference(LEVEL);
    expect(ref.reachAt).not.toBeNull();
    expect(ref.reachAt ?? Infinity).toBeLessThan(rivalReachSecond(LEVEL));
    expect(ref.finalCash).toBeGreaterThan(LEVEL.startCapital.money);
    expect(simulateReference(LEVEL)).toEqual(ref);
  });

  it("generates deterministic endless levels the reference bot can beat", () => {
    const first = endlessLevel(101, LEVEL);
    const second = endlessLevel(101, LEVEL);
    expect(first).toEqual(second);
    expect(first.id).toBe(101);
    expect(first.endless).toBe(true);
    expect(validateMilitaryLevel(first)).toEqual([]);
    const ref = simulateReference(first);
    expect(ref.reachAt).not.toBeNull();
    expect(ref.reachAt ?? Infinity).toBeLessThan(rivalReachSecond(first));
  });
});

describe("campaign state machine", () => {
  it("starts from the level capital and steps one second at a time", () => {
    const state = createCampaignState(LEVEL);
    expect(state.timeLeft).toBe(120);
    expect(state.rivalMoney).toBe(1000);
    expect(state.buildings.hq).toBe(1);

    expect(applyCampaignAction(state, { type: "build", building: "trainingCamp" })).toBe(false);
    expect(applyCampaignAction(state, { type: "build", building: "mine" })).toBe(true);
    expect(state.buildings.mine).toBe(1);
    expect(state.resources.money).toBe(500);

    const steelBefore = state.resources.steel;
    stepCampaignSecond(state);
    expect(state.resources.steel).toBeCloseTo(steelBefore + 5);
    expect(state.elapsed).toBe(1);
    expect(state.timeLeft).toBe(119);
  });

  it("wins when the money target is reached by an action", () => {
    const state = createCampaignState({ ...LEVEL, targetMoney: 1050 });
    expect(applyCampaignAction(state, { type: "collect_bonus" })).toBe(true);
    expect(state.resources.money).toBeGreaterThanOrEqual(1050);
    expect(state.over).toBe(true);
    expect(state.won).toBe(true);
    expect(state.reason).toBe("target");
  });

  it("loses when the rival reaches the target first", () => {
    const state = createCampaignState({ ...LEVEL, timeLimitSec: 60, ai: { skill: 1, aggression: 1 } });
    let guard = 0;
    while (!state.over && guard < 200) {
      stepCampaignSecond(state);
      guard += 1;
    }
    expect(state.over).toBe(true);
    expect(state.won).toBe(false);
    expect(state.reason).toBe("rival");
  });

  it("keeps the free-play sandbox economy from the legacy online mode", () => {
    const sandbox = createSandboxState();
    stepSandbox(sandbox, 2);
    expect(sandbox.resources.money).toBeCloseTo(1020);
    expect(applySandboxAction(sandbox, { type: "collect_bonus" })).toBe(true);
    expect(sandbox.resources.money).toBeCloseTo(1120);
    expect(applySandboxAction(sandbox, { type: "build", building: "mine" })).toBe(true);
    expect(sandbox.buildings.mine).toBe(1);
  });
});

describe("level validation", () => {
  it("accepts a well-formed level", () => {
    expect(validateMilitaryLevel(LEVEL)).toEqual([]);
  });

  it("reports malformed level data", () => {
    const broken: MilitaryLevel = {
      ...LEVEL,
      id: 0,
      name: "",
      startCapital: { money: -1, steel: -1, fuel: -1, manpower: -1 },
      targetMoney: -5,
      timeLimitSec: 0,
      ai: { skill: 2, aggression: -1 },
      modifiers: { incomeMul: 0, costMul: -1, taxMul: 0 },
      note: 3 as never,
    };
    expect(validateMilitaryLevel(broken).length).toBeGreaterThan(0);
  });
});
