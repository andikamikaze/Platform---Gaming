import { describe, expect, it } from "vitest";
import {
  COLS,
  PLOTS,
  ROWS,
  applyCheat,
  cellReady,
  effectiveCost,
  effectiveSell,
  generateEndlessLevel,
  growthMsFor,
  interact,
  makeEmpireState,
  mulberry32,
  referenceBotResult,
  tick,
  validateEmpireLevel,
  type AgricultureLevel,
} from "./logic";
import { levelConfig } from "./levels";

describe("agriculture-empire field", () => {
  it("starts with the legacy 6x6 field, starting money and a full clock", () => {
    const level = levelConfig(1);
    const state = makeEmpireState(level);
    expect(PLOTS).toBe(COLS * ROWS);
    expect(state.grid).toHaveLength(PLOTS);
    expect(state.money).toBe(level.startMoney);
    expect(state.remainingMs).toBe(level.timeLimitSec * 1000);
    expect(state.phase).toBe("play");
    expect(state.tool).toBe("wheat");
    expect(state.result).toBeNull();
  });

  it("applies level modifiers to seed cost, sale price and growth", () => {
    const level: AgricultureLevel = {
      ...levelConfig(1),
      modifiers: { incomeMul: 1.5, costMul: 2, growthMul: 0.5 },
    };
    expect(effectiveCost(level, "wheat")).toBe(20);
    expect(effectiveSell(level, "wheat")).toBe(38);
    expect(growthMsFor(level, "wheat")).toBe(1500);
  });

  it("plants, grows and harvests for the modified sale price", () => {
    const level = levelConfig(1);
    const state = makeEmpireState(level);
    const before = state.money;

    const planted = interact(state, level, 0);
    expect(planted.ok).toBe(true);
    expect(planted.planted).toBe("wheat");
    expect(state.money).toBe(before - effectiveCost(level, "wheat"));
    expect(cellReady(state.grid[0], level, state.elapsedMs)).toBe(false);

    state.tool = "harvest";
    expect(interact(state, level, 0).ok).toBe(false);

    tick(state, level, growthMsFor(level, "wheat"));
    expect(cellReady(state.grid[0], level, state.elapsedMs)).toBe(true);

    const harvested = interact(state, level, 0);
    expect(harvested.ok).toBe(true);
    expect(harvested.sold).toBe(effectiveSell(level, "wheat"));
    expect(harvested.harvested).toBe("wheat");
    expect(state.grid[0]?.type).toBeNull();
  });

  it("refuses to plant without money or on an occupied plot", () => {
    const level = levelConfig(1);
    const state = makeEmpireState(level);
    state.money = 0;
    expect(interact(state, level, 0).ok).toBe(false);
    state.money = 1000;
    expect(interact(state, level, 0).ok).toBe(true);
    expect(interact(state, level, 0).ok).toBe(false);
  });

  it("wins when the target is reached and loses when the season expires", () => {
    const level = levelConfig(1);
    const win = makeEmpireState(level);
    win.money = level.targetMoney - 1;
    interact(win, level, 0);
    tick(win, level, growthMsFor(level, "wheat"));
    win.tool = "harvest";
    interact(win, level, 0);
    expect(win.phase).toBe("over");
    expect(win.result).toMatchObject({ won: true, reason: "target", level: level.id });

    const lose = makeEmpireState(level);
    tick(lose, level, level.timeLimitSec * 1000);
    expect(lose.remainingMs).toBe(0);
    expect(lose.phase).toBe("over");
    expect(lose.result).toMatchObject({ won: false, reason: "time", level: level.id });
  });

  it("stops the clock and growth once the run is over", () => {
    const level = levelConfig(1);
    const state = makeEmpireState(level);
    tick(state, level, level.timeLimitSec * 1000);
    const elapsed = state.elapsedMs;
    tick(state, level, 5000);
    expect(state.elapsedMs).toBe(elapsed);
  });
});

describe("agriculture-empire cheats", () => {
  it("applies the legacy cheats and marks the run", () => {
    const level = levelConfig(1);
    const state = makeEmpireState(level);
    const money = state.money;

    applyCheat(state, level, "money");
    expect(state.money).toBe(money + 100);
    expect(state.cheated).toBe(true);

    interact(state, level, 0);
    applyCheat(state, level, "grow");
    expect(cellReady(state.grid[0], level, state.elapsedMs)).toBe(true);

    const remaining = state.remainingMs;
    applyCheat(state, level, "time");
    expect(state.remainingMs).toBe(remaining + 30000);

    applyCheat(state, level, "win");
    expect(state.phase).toBe("over");
    expect(state.result).toMatchObject({ won: true, reason: "cheat" });
    expect(state.money).toBeGreaterThanOrEqual(level.targetMoney);
  });

  it("ignores cheats after the run ended", () => {
    const level = levelConfig(1);
    const state = makeEmpireState(level);
    tick(state, level, level.timeLimitSec * 1000);
    const money = state.money;
    applyCheat(state, level, "money");
    expect(state.money).toBe(money);
    expect(state.cheated).toBe(false);
  });
});

describe("agriculture-empire endless levels", () => {
  it("seeded RNG is deterministic", () => {
    const first = mulberry32(123);
    const second = mulberry32(123);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("generates the same level for the same index", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(first.id).toBe(101);
    expect(first.targetMoney).toBeGreaterThanOrEqual(100);
    expect(validateEmpireLevel(first)).toEqual([]);
  });

  it("differs between indexes and clamps below 101", () => {
    expect(generateEndlessLevel(120)).not.toEqual(generateEndlessLevel(121));
    expect(generateEndlessLevel(1).id).toBe(101);
    expect(generateEndlessLevel(0).id).toBe(101);
  });

  it("keeps every generated target inside the reference bot result", () => {
    for (let index = 101; index <= 160; index += 1) {
      const level = generateEndlessLevel(index);
      expect(validateEmpireLevel(level), `level ${index}`).toEqual([]);
      expect(level.targetMoney, `level ${index}`).toBeLessThanOrEqual(referenceBotResult(level));
    }
  });
});
