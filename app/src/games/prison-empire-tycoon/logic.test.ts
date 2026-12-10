import { describe, expect, it } from "vitest";
import {
  BASE_COSTS,
  CELL_INCOME,
  GRID_COLS,
  GRID_ROWS,
  MAX_CELLS,
  advanceDay,
  applyAction,
  applyCheat,
  checkLevelResult,
  createPrisonState,
  dailyIncome,
  levelCosts,
  processNextDay,
  referenceBotResult,
  rollDailyEvent,
  roundTarget,
  validatePrisonLevel,
  type PrisonLevel,
} from "./logic";
import { levelConfig } from "./levels";

function testLevel(overrides: Partial<PrisonLevel> = {}): PrisonLevel {
  return {
    id: 1,
    name: "Test Prison",
    startMoney: 1000,
    targetMoney: 100000,
    dayLimit: 10,
    modifiers: { incomeMul: 1, costMul: 1, eventBias: 0 },
    ai: { skill: 0, aggression: 0 },
    note: "Test level",
    ...overrides,
  };
}

describe("prison empire rules", () => {
  it("keeps the legacy board and economy numbers", () => {
    expect(GRID_COLS).toBe(12);
    expect(GRID_ROWS).toBe(6);
    expect(MAX_CELLS).toBe(72);
    expect(CELL_INCOME).toBe(50);
    expect(BASE_COSTS).toEqual({ cell: 500, guard: 200, food: 300 });
  });

  it("scales building costs with the level cost multiplier", () => {
    expect(levelCosts(testLevel())).toEqual({ cell: 500, guard: 200, food: 300 });
    expect(levelCosts(testLevel({ modifiers: { incomeMul: 1, costMul: 2, eventBias: 0 } }))).toEqual({
      cell: 1000,
      guard: 400,
      food: 600,
    });
  });

  it("computes daily income from cells, happiness and income multiplier", () => {
    const state = createPrisonState(testLevel({ modifiers: { incomeMul: 1, costMul: 1, eventBias: 0 } }));
    expect(state.cells).toBe(3);
    expect(state.happiness).toBe(80);
    expect(dailyIncome(state)).toBe(Math.floor(3 * CELL_INCOME * 0.8));

    const boosted = createPrisonState(testLevel({ modifiers: { incomeMul: 1.12, costMul: 1, eventBias: 0 } }));
    expect(dailyIncome(boosted)).toBe(Math.floor(Math.floor(3 * CELL_INCOME * 0.8) * 1.12));
  });

  it("processes one day: income, happiness decay, security and message", () => {
    const state = createPrisonState(testLevel());
    const report = processNextDay(state);
    expect(report).toMatchObject({ day: 1, income: 120, fine: 0, event: null });
    expect(state.money).toBe(1120);
    expect(state.happiness).toBe(78);
    expect(state.security).toBe(20);
    expect(state.day).toBe(2);
    expect(state.message).toBe("Hari 1: pendapatan $120.");
  });

  it("fines a guard shortage and drops happiness", () => {
    const state = createPrisonState(testLevel());
    state.guards = 0;
    const report = processNextDay(state);
    expect(report.fine).toBe(100);
    expect(state.money).toBe(1020);
    expect(state.happiness).toBe(73);
    expect(state.security).toBe(0);
    expect(state.message).toContain("Denda keamanan $100.");
  });

  it("rolls daily incidents deterministically from level and day", () => {
    const def = testLevel({
      modifiers: { incomeMul: 1, costMul: 1, eventBias: 1 },
      ai: { skill: 1, aggression: 1 },
    });
    const first = createPrisonState(def);
    first.day = 2;
    const second = createPrisonState(def);
    second.day = 2;
    const event = rollDailyEvent(first);
    expect(event).toMatchObject({ type: "donation", good: true, amount: 200 });
    expect(first.money).toBe(1200);
    expect(rollDailyEvent(second)).toEqual(event);
    expect(second.money).toBe(first.money);

    const quiet = createPrisonState(testLevel());
    expect(rollDailyEvent(quiet)).toBeNull();
  });

  it("builds cells, hires guards and improves food for their costs", () => {
    const state = createPrisonState(testLevel());
    expect(applyAction(state, "build-cell")).toMatchObject({ ok: true });
    expect(state.cells).toBe(4);
    expect(state.money).toBe(500);
    expect(state.security).toBe(25);

    expect(applyAction(state, "hire-guard")).toMatchObject({ ok: true });
    expect(state.guards).toBe(2);
    expect(state.money).toBe(300);
    expect(state.security).toBe(40);

    expect(applyAction(state, "upgrade-food")).toMatchObject({ ok: true });
    expect(state.happiness).toBe(95);
    expect(state.money).toBe(0);
  });

  it("refuses actions that cannot be afforded or have no room", () => {
    const broke = createPrisonState(testLevel({ startMoney: 0 }));
    const outcome = applyAction(broke, "build-cell");
    expect(outcome.ok).toBe(false);
    expect(outcome.message).toBe("Uang tidak cukup!");

    const full = createPrisonState(testLevel());
    full.cells = MAX_CELLS;
    expect(applyAction(full, "build-cell")).toMatchObject({ ok: false, message: "Tidak ada lahan tersisa!" });
  });

  it("applies the legacy cheat card and marks the level cheated", () => {
    const state = createPrisonState(testLevel());
    applyCheat(state, "money");
    expect(state.money).toBe(2000);
    applyCheat(state, "cells");
    expect(state.cells).toBe(6);
    applyCheat(state, "guards");
    expect(state.guards).toBe(3);
    expect(state.cheated).toBe(true);

    applyCheat(state, "win");
    expect(state.result).toMatchObject({ win: true, reason: "cheat" });
  });

  it("wins at the target and loses when the day limit runs out", () => {
    const winner = createPrisonState(testLevel({ targetMoney: 1100 }));
    advanceDay(winner);
    expect(winner.result?.win).toBe(true);
    expect(winner.result?.reason).toBe("target");

    const loser = createPrisonState(testLevel({ targetMoney: 100000, dayLimit: 2 }));
    for (let day = 0; day < 2; day += 1) advanceDay(loser);
    expect(loser.result?.win).toBe(false);
    expect(loser.result?.reason).toBe("time");
    expect(checkLevelResult(loser)).toBe(loser.result);
  });

  it("lets the reference bot clear the first campaign level", () => {
    const level = levelConfig(1);
    expect(referenceBotResult(level)).toBeGreaterThanOrEqual(level.targetMoney);
  });

  it("caps endless targets at 75% of the bot peak, minimum 100", () => {
    expect(roundTarget(1000)).toBe(750);
    expect(roundTarget(133)).toBe(100);
    expect(roundTarget(0)).toBe(100);
  });

  it("validates level data", () => {
    expect(validatePrisonLevel(testLevel())).toEqual([]);
    const broken = testLevel({
      id: 0,
      name: " ",
      startMoney: -1,
      targetMoney: -5,
      dayLimit: 0,
      modifiers: { incomeMul: 0, costMul: -1, eventBias: 9 },
      ai: { skill: 2, aggression: -1 },
      note: "",
    });
    expect(validatePrisonLevel(broken).length).toBeGreaterThan(0);
  });
});
