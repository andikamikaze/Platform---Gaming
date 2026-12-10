import { describe, expect, it } from "vitest";
import {
  BASE_PROCESS_INCOME,
  actionCost,
  applyAction,
  applyCheat,
  createState,
  levelLabel,
  levelSeed,
  mulberry32,
  netWorth,
  tickSim,
  validatePoliceLevel,
  type PoliceLevel,
} from "./logic";

function testLevel(overrides: Partial<PoliceLevel> = {}): PoliceLevel {
  return {
    id: 1,
    name: "Test Station",
    startCapital: 1000,
    targetMoney: 100000,
    timeLimitSec: 100,
    ai: { skill: 0, aggression: 0 },
    objective: "networth",
    modifiers: { incomeMul: 1, costMul: 1, crimeBias: 0, eventBias: 0 },
    note: "test level",
    ...overrides,
  };
}

function runTicks(state: ReturnType<typeof createState>, ticks: number, rand: () => number): void {
  for (let i = 0; i < ticks; i += 1) tickSim(state, rand);
}

describe("police empire rules", () => {
  it("keeps net worth stable when buying officers or cells", () => {
    const state = createState(testLevel({ startCapital: 5000 }));
    const rand = mulberry32(1);
    const before = netWorth(state);
    expect(applyAction(state, "hire", rand)).toBe(true);
    expect(state.officers).toBe(3);
    expect(netWorth(state)).toBe(before);
    expect(applyAction(state, "build", rand)).toBe(true);
    expect(state.cells).toBe(3);
    expect(netWorth(state)).toBe(before);
  });

  it("scales action costs with the level cost multiplier", () => {
    const state = createState(testLevel({ startCapital: 10000, modifiers: { incomeMul: 1, costMul: 2, crimeBias: 0, eventBias: 0 } }));
    expect(actionCost(state, "hire")).toBe(1000);
    expect(actionCost(state, "build")).toBe(2000);
    expect(actionCost(state, "patrol")).toBe(200);
    expect(actionCost(state, "upgrade")).toBe(4000);
    const rand = mulberry32(2);
    expect(applyAction(state, "hire", rand)).toBe(true);
    expect(state.money).toBe(9000);
  });

  it("refuses actions that cannot be afforded", () => {
    const state = createState(testLevel({ startCapital: 10 }));
    const rand = mulberry32(3);
    expect(applyAction(state, "hire", rand)).toBe(false);
    expect(state.money).toBe(10);
    expect(state.officers).toBe(2);
  });

  it("patrols lower crime and fill cells up to capacity", () => {
    const state = createState(testLevel());
    state.cells = 2;
    state.crimeRate = 40;
    const rand = mulberry32(4);
    expect(applyAction(state, "patrol", rand)).toBe(true);
    expect(state.crimeRate).toBe(35);
    expect(state.prisoners).toBeGreaterThanOrEqual(1);
    expect(state.prisoners).toBeLessThanOrEqual(2);
    for (let i = 0; i < 20; i += 1) applyAction(state, "patrol", rand);
    expect(state.prisoners).toBeLessThanOrEqual(state.cells);
  });

  it("processes prisoners into income every ten ticks", () => {
    const state = createState(testLevel({ modifiers: { incomeMul: 2, costMul: 1, crimeBias: 0, eventBias: 0 } }));
    state.prisoners = 2;
    const rand = mulberry32(5);
    runTicks(state, 10, rand);
    // Two officers process one prisoner: 50 * 2 income.
    expect(state.money).toBe(1000 + BASE_PROCESS_INCOME * 2);
    expect(state.prisoners).toBe(1);
    expect(state.day).toBe(2);
    expect(state.reputation).toBe(51);
  });

  it("raises crime every five ticks", () => {
    const state = createState(testLevel());
    const rand = mulberry32(6);
    runTicks(state, 5, rand);
    expect(state.crimeRate).toBe(31);
    runTicks(state, 5, rand);
    expect(state.crimeRate).toBe(32);
  });

  it("wins when the target value is reached", () => {
    const state = createState(testLevel({ startCapital: 1000, targetMoney: 1001 }));
    state.money = 1001;
    const result = tickSim(state, mulberry32(7));
    expect(result?.win).toBe(true);
    expect(result?.reason).toBe("target");
    expect(state.phase).toBe("over");
  });

  it("loses when the clock runs out", () => {
    const state = createState(testLevel({ timeLimitSec: 10 }));
    const rand = mulberry32(8);
    let result = null;
    for (let i = 0; i < 10; i += 1) result = tickSim(state, rand);
    expect(result?.win).toBe(false);
    expect(result?.reason).toBe("time");
  });

  it("loses when reputation collapses", () => {
    const state = createState(testLevel());
    state.reputation = 0;
    const result = tickSim(state, mulberry32(9));
    expect(result?.win).toBe(false);
    expect(result?.reason).toBe("reputation");
  });

  it("applies cheats and marks the result invalid", () => {
    const state = createState(testLevel());
    applyCheat(state, "money");
    expect(state.money).toBe(2000);
    expect(state.cheated).toBe(true);
    applyCheat(state, "time");
    expect(state.def.timeLimitSec).toBe(130);
    applyCheat(state, "win");
    expect(state.phase).toBe("over");
    expect(state.result).toMatchObject({ win: true, reason: "cheat" });
  });

  it("does not mutate the shared level definition through cheats", () => {
    const level = testLevel();
    const state = createState(level);
    applyCheat(state, "time");
    expect(state.def.timeLimitSec).toBe(130);
    expect(level.timeLimitSec).toBe(100);
  });

  it("labels campaign levels and endless levels", () => {
    expect(levelLabel(1)).toBe("Level 1/100");
    expect(levelLabel(100)).toBe("Level 100/100");
    expect(levelLabel(101)).toBe("Endless 1 (Lv 101)");
  });

  it("generates deterministic RNG streams", () => {
    const first = mulberry32(levelSeed(42));
    const second = mulberry32(levelSeed(42));
    const other = mulberry32(levelSeed(43));
    const a = [first(), first(), first()];
    expect([second(), second(), second()]).toEqual(a);
    expect(other()).not.toBe(a[0]);
  });

  it("reports malformed level data", () => {
    const broken = testLevel({
      id: 0,
      name: " ",
      startCapital: -1,
      targetMoney: -5,
      timeLimitSec: 0,
      ai: { skill: 2, aggression: -1 },
      modifiers: { incomeMul: 0, costMul: -1, crimeBias: 500, eventBias: 99 },
      note: "",
    });
    expect(validatePoliceLevel(broken).length).toBeGreaterThan(0);
  });
});
