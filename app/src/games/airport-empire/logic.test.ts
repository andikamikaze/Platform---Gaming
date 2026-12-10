import { describe, expect, it } from "vitest";
import {
  ECON,
  activeEventEffects,
  applyCampaignAction,
  applyEconomyAction,
  buildCost,
  collectRevenue,
  createLevelState,
  formatMoney,
  formatTime,
  levelEvents,
  makeBuildings,
  passengerRate,
  rivalMoneyAt,
  rivalReachSecond,
  shopMultiplier,
  simulateReference,
  stepCampaignSecond,
  validateAirportLevel,
  type AirportLevel,
} from "./logic";
import { generateEndlessLevel, levelConfig } from "./levels";
import { AirportEmpireSession, type AirportResult } from "./session";

function testLevel(overrides: Partial<AirportLevel> = {}): AirportLevel {
  return {
    id: 501,
    name: "Test Field",
    startMoney: 100,
    targetMoney: 100,
    timeLimitSec: 30,
    modifiers: { incomeMul: 1, costMul: 1, eventBias: 0 },
    ai: { skill: 0.5, aggression: 0.5 },
    ...overrides,
  };
}

describe("airport-empire economy", () => {
  it("counts passengers from runways and terminals", () => {
    expect(passengerRate(makeBuildings())).toBe(ECON.paxPerRunway + ECON.paxPerTerminal);
    expect(passengerRate(makeBuildings({ runway: 3, terminal: 2 }))).toBe(
      3 * ECON.paxPerRunway + 2 * ECON.paxPerTerminal,
    );
  });

  it("multiplies cash-in value with shops", () => {
    expect(shopMultiplier(makeBuildings())).toBe(1);
    expect(shopMultiplier(makeBuildings({ shop: 2 }))).toBeCloseTo(1 + 2 * ECON.shopBonus);
    expect(collectRevenue(100, makeBuildings({ shop: 2 }))).toBe(Math.floor(100 * 0.5 * 1.4));
  });

  it("scales upgrade costs with building level and the level cost modifier", () => {
    const def = levelConfig(1);
    expect(buildCost("runway", makeBuildings(), def)).toBe(
      Math.max(1, Math.round(ECON.cost.runway * 1 * def.modifiers.costMul)),
    );
    expect(buildCost("shop", makeBuildings({ shop: 2 }), def)).toBe(
      Math.max(1, Math.round(ECON.cost.shop * 3 * def.modifiers.costMul)),
    );
    expect(buildCost("tower", makeBuildings())).toBe(ECON.cost.tower);
  });
});

describe("airport-empire events", () => {
  it("scripts events deterministically per level", () => {
    const def = levelConfig(1);
    expect(levelEvents(def)).toEqual(levelEvents(def));
    expect(levelEvents(def).length).toBeGreaterThanOrEqual(2);
    const other = levelConfig(2);
    expect(levelEvents(other)).toEqual(levelEvents(other));
  });

  it("applies event effects only inside their window", () => {
    const events = [{ at: 10, type: "rush" as const, dur: 15, amount: 0 }];
    expect(activeEventEffects(events, 0)).toEqual({ paxMul: 1, incomeMul: 1, label: "" });
    expect(activeEventEffects(events, 9).label).toBe("");
    expect(activeEventEffects(events, 10).paxMul).toBeCloseTo(1.5);
    expect(activeEventEffects(events, 24).paxMul).toBeCloseTo(1.5);
    expect(activeEventEffects(events, 25).paxMul).toBe(1);
  });
});

describe("airport-empire reference bot and rival", () => {
  it("proves the first level is winnable and deterministic", () => {
    const def = levelConfig(1);
    const first = simulateReference(def);
    expect(first).toEqual(simulateReference(def));
    expect(first.reachAt).not.toBeNull();
    expect(first.finalCash).toBeGreaterThanOrEqual(def.targetMoney);
    expect(first.finalCash).toBeGreaterThan(def.startMoney);
  });

  it("paces the rival deterministically toward the same target", () => {
    const def = levelConfig(1);
    expect(rivalReachSecond(def)).toBeGreaterThanOrEqual(5);
    expect(rivalReachSecond(def)).toBeLessThanOrEqual(def.timeLimitSec);
    expect(rivalMoneyAt(def, 0)).toBe(def.startMoney);
    expect(rivalMoneyAt(def, def.timeLimitSec)).toBe(def.targetMoney);
    expect(rivalMoneyAt(def, 5)).toBeGreaterThanOrEqual(rivalMoneyAt(def, 1));
  });
});

describe("airport-empire level state", () => {
  it("wins as soon as cash reaches the target", () => {
    const state = createLevelState(testLevel({ startMoney: 100, targetMoney: 100 }));
    stepCampaignSecond(state);
    expect(state.over).toBe(true);
    expect(state.won).toBe(true);
    expect(state.reason).toBe("target");
  });

  it("loses when the rival reaches the target first", () => {
    const state = createLevelState(
      testLevel({ id: 502, startMoney: 0, targetMoney: 1000, timeLimitSec: 200, ai: { skill: 1, aggression: 1 } }),
    );
    let guard = 0;
    while (!state.over && guard < 250) {
      stepCampaignSecond(state);
      guard += 1;
    }
    expect(state.over).toBe(true);
    expect(state.won).toBe(false);
    expect(state.reason).toBe("rival");
  });

  it("ends on time when neither side reaches the target", () => {
    const state = createLevelState(
      testLevel({ id: 503, targetMoney: 1_000_000, timeLimitSec: 3, startMoney: 10 }),
    );
    for (let second = 0; second < 3; second += 1) stepCampaignSecond(state);
    expect(state.over).toBe(true);
    expect(state.reason).toBe("time");
    expect(state.timeLeft).toBe(0);
  });

  it("applies events and event multipliers while stepping", () => {
    const state = createLevelState(testLevel({ targetMoney: 1_000_000 }));
    state.events = [{ at: 1, type: "rush", dur: 15, amount: 0, fired: false }];
    const before = state.passengers;
    stepCampaignSecond(state);
    expect(state.passengers).toBeCloseTo(before + passengerRate(state.buildings) * 1.5);
    expect(state.activeEvent).toBe("Passenger rush");

    const feeState = createLevelState(testLevel({ id: 504, targetMoney: 1_000_000, startMoney: 100 }));
    feeState.events = [{ at: 1, type: "fee", dur: 0, amount: 40, fired: false }];
    stepCampaignSecond(feeState);
    expect(feeState.money).toBe(60);
    expect(feeState.activeEvent).toBe("Maintenance fee -$40");
  });
});

describe("airport-empire actions", () => {
  it("buys upgrades, cashes passengers and rejects unaffordable actions", () => {
    const def = levelConfig(1);
    const state = createLevelState(def);
    const runwayCost = buildCost("runway", state.buildings, def);
    state.money = runwayCost;
    expect(applyEconomyAction(state, { type: "build_runway" }, def)).toBe(true);
    expect(state.buildings.runway).toBe(2);
    expect(state.money).toBe(0);
    expect(applyEconomyAction(state, { type: "build_runway" }, def)).toBe(false);
    expect(applyEconomyAction(state, { type: "build_unknown" }, def)).toBe(false);

    state.passengers = 100;
    const revenue = collectRevenue(100, state.buildings, def);
    expect(applyEconomyAction(state, { type: "collect_revenue" }, def)).toBe(true);
    expect(state.passengers).toBe(0);
    expect(state.money).toBe(revenue);
    expect(applyEconomyAction(state, { type: "collect_revenue" }, def)).toBe(false);
  });

  it("wins the campaign when a cash-in crosses the target", () => {
    const def = levelConfig(1);
    const state = createLevelState(def);
    state.money = def.targetMoney - 1;
    state.passengers = 10;
    applyCampaignAction(state, { type: "collect_revenue" });
    expect(state.over).toBe(true);
    expect(state.won).toBe(true);
    expect(state.reason).toBe("target");
  });
});

describe("airport-empire formatting and levels", () => {
  it("formats money and time like the legacy HUD", () => {
    expect(formatMoney(1_234_567)).toBe("$1,234,567");
    expect(formatMoney(-5)).toBe("$0");
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(65)).toBe("1:05");
    expect(formatTime(59.2)).toBe("1:00");
  });

  it("generates endless levels past 100", () => {
    const endless = generateEndlessLevel(101);
    expect(endless.name).toBe("Endless Hub 1");
    expect(endless.id).toBe(101);
    expect(endless.endless).toBe(true);
    expect(generateEndlessLevel(101)).toEqual(endless);
    expect(validateAirportLevel(endless)).toEqual([]);
    expect(levelConfig(101)).toEqual(endless);
  });
});

describe("airport-empire session", () => {
  it("does not emit HUD events from the constructor", () => {
    let calls = 0;
    const session = new AirportEmpireSession({ onHud: () => (calls += 1) });
    expect(calls).toBe(0);
    session.start(3);
    expect(calls).toBe(1);
  });

  it("marks assisted wins without unlocking progress", () => {
    const results: AirportResult[] = [];
    const session = new AirportEmpireSession({ onResult: (result) => results.push(result) });
    session.start(1);
    const unlockedBefore = session.unlocked;
    session.cheat("win");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(session.unlocked).toBe(unlockedBefore);
  });

  it("unlocks the next level and saves the best cash on a real win", () => {
    const results: AirportResult[] = [];
    const session = new AirportEmpireSession({ onResult: (result) => results.push(result) });
    session.start(1);
    session.state.money = session.level.targetMoney;
    session.tick(1000);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(false);
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
    expect(session.best).toBeGreaterThanOrEqual(session.level.targetMoney);
  });

  it("freezes the clock with the freeze cheat", () => {
    const session = new AirportEmpireSession();
    session.start(1);
    session.cheat("freeze");
    const elapsed = session.state.elapsed;
    session.tick(3000);
    expect(session.state.elapsed).toBe(elapsed);
  });

  it("ends the shift when the clock runs out", () => {
    const session = new AirportEmpireSession();
    session.start(1);
    session.state.bonusTime = -1000;
    session.tick(1000);
    expect(session.state.over).toBe(true);
    expect(session.state.reason).toBe("time");
  });

  it("rejects unaffordable upgrades and accepts a first runway", () => {
    const session = new AirportEmpireSession();
    session.start(1);
    expect(session.act({ type: "build_tower" })).toBe(false);
    expect(session.act({ type: "collect_revenue" })).toBe(false);
    expect(session.act({ type: "build_runway" })).toBe(true);
  });
});
