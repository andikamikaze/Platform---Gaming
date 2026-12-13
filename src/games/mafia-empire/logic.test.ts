import { describe, expect, it } from "vitest";
import {
  ACTION_ORDER,
  DEFAULT_MODIFIERS,
  EXPAND_INFLUENCE,
  MAX_TERRITORIES,
  RANK_BASE,
  TERRITORY_SLOTS,
  aiTierName,
  applyAction,
  bribeCost,
  canAfford,
  expandCost,
  extortIncome,
  formatMoney,
  formatTime,
  generateEndlessLevel,
  launderingCost,
  makeInitialState,
  metricOf,
  mulberry32,
  netWorth,
  passiveIncome,
  rankOf,
  recruitCost,
  referenceBotResult,
  rivalEtaOf,
  rivalRate,
  suggestAction,
  territoryBonus,
  validateMafiaLevel,
  weaponCost,
  type MafiaLevel,
} from "./logic";
import { levelConfig } from "./levels";

function level(overrides: Partial<MafiaLevel> = {}): MafiaLevel {
  return {
    id: 1,
    name: "Test Level",
    startCapital: 100,
    targetMoney: 1000,
    timeLimitSec: 60,
    ai: { skill: 0.1, aggression: 0.1, rivalEtaSec: 70 },
    objective: "money",
    modifiers: { ...DEFAULT_MODIFIERS },
    note: "",
    ...overrides,
  };
}

describe("mafia-empire logic", () => {
  it("exposes a deterministic seeded RNG in [0, 1)", () => {
    const first = mulberry32(123);
    const second = mulberry32(123);
    for (let index = 0; index < 30; index += 1) {
      const value = first();
      expect(value).toBe(second());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("starts the gang with the legacy default state", () => {
    const state = makeInitialState(250);
    expect(state).toMatchObject({
      money: 250,
      thugs: 2,
      influence: 0,
      day: 1,
      territories: 0,
      rank: RANK_BASE,
      upgrades: { weapons: 0, laundering: 0 },
    });
    expect(TERRITORY_SLOTS).toBe(10);
  });

  it("maps territories to ranks exactly like the legacy updateRank", () => {
    expect(rankOf(0)).toBe("Geng Jalanan");
    expect(rankOf(1)).toBe("Sindikat Lokal");
    expect(rankOf(2)).toBe("Sindikat Lokal");
    expect(rankOf(3)).toBe("Keluarga Mafia");
    expect(rankOf(5)).toBe("Kerajaan Kriminal");
    expect(rankOf(9)).toBe("Kerajaan Kriminal");
  });

  it("scales costs, income and territory bonus with level modifiers", () => {
    const scenario = level({
      modifiers: { extortMul: 1.1, passiveMul: 1.2, costMul: 1.5, territoryMul: 0.2 },
    });
    const state = makeInitialState(1000);
    expect(recruitCost(scenario)).toBe(75);
    expect(bribeCost(scenario)).toBe(150);
    expect(weaponCost(state, scenario)).toBe(750);
    expect(launderingCost(state, scenario)).toBe(1500);
    expect(expandCost(scenario)).toBe(750);
    expect(territoryBonus(state, scenario)).toBe(1);

    state.territories = 2;
    expect(territoryBonus(state, scenario)).toBeCloseTo(1.4);
    expect(extortIncome(state, scenario)).toBe(Math.floor((10 + 2 * 5) * 1.1 * 1.4));
    expect(passiveIncome(state, scenario)).toBe(Math.floor(2 * 2 * 1.2 * 1.4));
  });

  it("applies every legacy action and updates the rank", () => {
    const scenario = level();
    const state = makeInitialState(100);
    const firstExtort = extortIncome(state, scenario);

    expect(applyAction(state, "extort", scenario)).toBe(true);
    expect(state.money).toBe(100 + firstExtort);

    expect(applyAction(state, "recruit", scenario)).toBe(true);
    expect(state.thugs).toBe(3);
    expect(state.money).toBe(100 + firstExtort - recruitCost(scenario));

    state.money += 200;
    const cash = state.money;
    expect(applyAction(state, "bribe", scenario)).toBe(true);
    expect(state.influence).toBe(10);
    expect(state.money).toBe(cash - bribeCost(scenario));

    state.money = 10_000;
    expect(applyAction(state, "weapons", scenario)).toBe(true);
    expect(state.upgrades.weapons).toBe(1);
    expect(applyAction(state, "laundering", scenario)).toBe(true);
    expect(state.upgrades.laundering).toBe(1);

    state.influence = EXPAND_INFLUENCE;
    expect(applyAction(state, "expand", scenario)).toBe(true);
    expect(state.territories).toBe(1);
    expect(state.rank).toBe("Sindikat Lokal");
  });

  it("rejects unaffordable actions but never blocks extortion", () => {
    const scenario = level();
    const state = makeInitialState(0);
    for (const action of ["recruit", "bribe", "weapons", "laundering", "expand"] as const) {
      expect(applyAction(state, action, scenario), action).toBe(false);
      expect(canAfford(state, action, scenario), action).toBe(false);
    }
    expect(canAfford(state, "extort", scenario)).toBe(true);
    expect(applyAction(state, "extort", scenario)).toBe(true);
  });

  it("caps expansion at ten territories and 50 influence", () => {
    const scenario = level();
    const state = makeInitialState(1_000_000);
    state.influence = 1000;
    state.territories = MAX_TERRITORIES;
    expect(applyAction(state, "expand", scenario)).toBe(false);

    state.territories = 0;
    state.influence = EXPAND_INFLUENCE - 1;
    expect(applyAction(state, "expand", scenario)).toBe(false);
  });

  it("computes net worth and the objective metric", () => {
    const state = makeInitialState(1000);
    state.thugs = 4;
    state.influence = 20;
    state.territories = 2;
    state.upgrades.weapons = 1;
    state.upgrades.laundering = 2;
    expect(netWorth(state)).toBe(Math.floor(1000 + 4 * 50 + 20 * 10 + 2 * 500 + 1 * 250 + 2 * 500));
    expect(metricOf(state, "money")).toBe(1000);
    expect(metricOf(state, "networth")).toBe(netWorth(state));
  });

  it("ramps rival pressure over time and slows it with territories", () => {
    const scenario = level({ timeLimitSec: 60, ai: { skill: 0.2, aggression: 0.5, rivalEtaSec: 60 } });
    const fresh = makeInitialState();
    expect(rivalRate(fresh, scenario, 60)).toBeGreaterThan(rivalRate(fresh, scenario, 0));

    const fortified = makeInitialState();
    fortified.territories = 5;
    expect(rivalRate(fortified, scenario, 30)).toBeLessThan(rivalRate(fresh, scenario, 30));

    expect(rivalEtaOf(level({ ai: { skill: 0, aggression: 0, rivalEtaSec: 0 }, timeLimitSec: 50 }))).toBe(50);
    expect(rivalEtaOf(level({ ai: { skill: 0, aggression: 0, rivalEtaSec: 1 } }))).toBe(12);
  });

  it("names rival tiers from skill", () => {
    expect(aiTierName(0)).toBe("Rookie");
    expect(aiTierName(0.2)).toBe("Preman");
    expect(aiTierName(0.5)).toBe("Capo");
    expect(aiTierName(0.8)).toBe("Don");
    expect(aiTierName(1)).toBe("Legenda");
  });

  it("proves the first campaign level with the reference bot", () => {
    const result = referenceBotResult(levelConfig(1));
    expect(result.won).toBe(true);
    expect(result.targetReachedAt).not.toBeNull();
    expect(result.rivalAtTarget ?? 1).toBeLessThan(1);
  });

  it("generates deterministic endless levels from the legacy formulas", () => {
    const first = generateEndlessLevel(101);
    expect(generateEndlessLevel(101)).toEqual(first);
    expect(first.id).toBe(101);
    expect(first.endless).toBe(true);
    expect(first.targetMoney).toBeGreaterThan(0);
    expect(first.ai.rivalEtaSec).toBeGreaterThanOrEqual(15);
    expect(validateMafiaLevel(first)).toEqual([]);
    expect(generateEndlessLevel(150).targetMoney).toBeGreaterThan(0);
    expect(generateEndlessLevel(101).name).toContain("#101");
  });

  it("matches the legacy endless generator numbers", () => {
    expect(generateEndlessLevel(101)).toMatchObject({
      name: "Markas Rahasia Pusat #101",
      startCapital: 65,
      targetMoney: 67000,
      timeLimitSec: 104,
      objective: "money",
      ai: { skill: 0.9, aggression: 0.86, rivalEtaSec: 167 },
      modifiers: { extortMul: 0.87, passiveMul: 1.7, costMul: 1.2, territoryMul: 0.12 },
    });
    expect(generateEndlessLevel(150)).toMatchObject({
      name: "Distrik Hitam Utara #150",
      startCapital: 55,
      targetMoney: 74600,
      timeLimitSec: 112,
      objective: "money",
      ai: { skill: 0.99, aggression: 0.96, rivalEtaSec: 188 },
      modifiers: { extortMul: 1.01, passiveMul: 1.12, costMul: 1.35, territoryMul: 0.16 },
    });
  });

  it("validates level payloads and rejects malformed data", () => {
    expect(validateMafiaLevel(level())).toEqual([]);
    const broken = level({
      id: 0,
      name: " ",
      startCapital: -1,
      targetMoney: 0,
      timeLimitSec: 0,
      ai: { skill: 2, aggression: -1, rivalEtaSec: -1 },
      objective: "cash" as never,
      modifiers: { extortMul: 0, passiveMul: 0, costMul: 0, territoryMul: 5 },
      note: 5 as never,
    });
    expect(validateMafiaLevel(broken).length).toBeGreaterThan(5);
  });

  it("suggests a legal next action", () => {
    const hint = suggestAction(makeInitialState(1000), level(), 40, 0.1);
    expect(ACTION_ORDER).toContain(hint.action);
    expect(hint.text.length).toBeGreaterThan(0);

    const rushed = suggestAction(makeInitialState(0), level(), 5, 0.9);
    expect(rushed.action).toBe("extort");

    const boss = makeInitialState(1000);
    boss.influence = EXPAND_INFLUENCE;
    const fortified = suggestAction(boss, level(), 40, 0.8);
    expect(fortified.action).toBe("expand");
  });

  it("formats money and time", () => {
    expect(formatMoney(12345)).toBe("12,345");
    expect(formatMoney(-4)).toBe("-4");
    expect(formatTime(65)).toBe("1:05");
    expect(formatTime(-3)).toBe("0:00");
  });
});
