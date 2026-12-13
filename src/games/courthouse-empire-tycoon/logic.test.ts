import { describe, expect, it } from "vitest";
import {
  BASE_CAPACITY,
  BASE_COSTS,
  BASE_INCOME,
  GRID_COLS,
  GRID_ROWS,
  applyCheat,
  build,
  buildingCost,
  canBuild,
  capacityNow,
  createCourthouseState,
  cycleSpeed,
  referenceRun,
  tickDay,
  timeLimit,
  validateCourthouseLevel,
  type CourthouseLevel,
} from "./logic";
import { levelConfig } from "./levels";

function testLevel(overrides: Partial<CourthouseLevel> = {}): CourthouseLevel {
  return {
    name: "Test Court",
    startMoney: 1000,
    targetMoney: 100000,
    timeLimitSec: 10,
    modifiers: { incomeMul: 1, costMul: 1, eventBias: 0 },
    ai: { skill: 0, aggression: 0 },
    note: "Test level",
    ...overrides,
  };
}

describe("courthouse empire rules", () => {
  it("keeps the legacy board and building numbers", () => {
    expect(GRID_COLS).toBe(12);
    expect(GRID_ROWS).toBe(6);
    expect(BASE_INCOME).toBe(50);
    expect(BASE_COSTS).toEqual({ courtroom: 500, cell: 300, office: 400 });
    expect(BASE_CAPACITY).toEqual({ courtroom: 5, cell: 3 });
  });

  it("charges the modified building cost and blocks unaffordable builds", () => {
    const state = createCourthouseState(
      testLevel({ startMoney: 1000, modifiers: { incomeMul: 1, costMul: 2, eventBias: 0 } }),
      1,
    );
    expect(buildingCost(state, "courtroom")).toBe(1000);
    expect(build(state, "courtroom", 0, 0)).toBe(true);
    expect(state.money).toBe(0);
    expect(build(state, "cell", 1, 0)).toBe(false);
    expect(canBuild(state, "cell", 1, 0).reason).toBe("money");
    expect(canBuild(state, "cell", 0, 0).reason).toBe("occupied");
    expect(canBuild(state, "cell", GRID_COLS, 0).reason).toBe("bounds");
  });

  it("counts capacity with AI bureaucracy friction", () => {
    const state = createCourthouseState(testLevel({ ai: { skill: 0.5, aggression: 0 } }), 1);
    state.buildings.push({ type: "courtroom", x: 0, y: 0 });
    state.buildings.push({ type: "courtroom", x: 1, y: 0 });
    state.buildings.push({ type: "cell", x: 2, y: 0 });
    expect(capacityNow(state)).toBe(Math.floor((5 + 5 + 3) * 0.9));
  });

  it("processes cases, earns income and grows reputation", () => {
    const state = createCourthouseState(testLevel(), 1);
    build(state, "courtroom", 0, 0);
    const before = state.money;
    const report = tickDay(state);
    expect(report).not.toBeNull();
    if (!report) return;
    expect(state.day).toBe(1);
    expect(report.capacity).toBe(5);
    expect(report.processed).toBe(Math.min(report.arrivals, 5));
    expect(report.income).toBe(report.processed * BASE_INCOME);
    expect(state.money).toBe(before + report.income);
    expect(state.reputation).toBe(10 + Math.floor(report.processed / 5));
  });

  it("applies the backlog penalty when the queue outgrows capacity", () => {
    const state = createCourthouseState(
      testLevel({
        modifiers: { incomeMul: 1, costMul: 1, eventBias: 3 },
        ai: { skill: 0, aggression: 1 },
        targetMoney: 1000000,
        timeLimitSec: 100,
      }),
      1,
    );
    build(state, "cell", 0, 0);
    let penalised = false;
    for (let day = 0; day < 20 && !penalised; day += 1) {
      const report = tickDay(state);
      if (report && report.backlogPenalty > 0) penalised = true;
    }
    expect(penalised).toBe(true);
    expect(state.reputation).toBeLessThan(10);
  });

  it("wins at the target and loses when the day limit runs out", () => {
    const winner = createCourthouseState(testLevel({ targetMoney: 1050 }), 1);
    build(winner, "courtroom", 0, 0);
    while (winner.phase === "play") tickDay(winner);
    expect(winner.result?.win).toBe(true);
    expect(winner.result?.reason).toBe("target");

    const loser = createCourthouseState(testLevel({ targetMoney: 100000, timeLimitSec: 3 }), 1);
    for (let day = 0; day < 3; day += 1) tickDay(loser);
    expect(loser.phase).toBe("over");
    expect(loser.result?.win).toBe(false);
    expect(loser.result?.reason).toBe("time");
  });

  it("ports the cheat card and extends the day limit", () => {
    const state = createCourthouseState(testLevel({ timeLimitSec: 10 }), 1);
    applyCheat(state, "time");
    expect(state.cheated).toBe(true);
    expect(timeLimit(state)).toBe(40);

    applyCheat(state, "win");
    expect(state.phase).toBe("over");
    expect(state.result).toMatchObject({ win: true, reason: "cheat" });
  });

  it("replays the seeded arrival stream identically", () => {
    const level = levelConfig(7);
    const first = createCourthouseState(level, 7);
    const second = createCourthouseState(level, 7);
    for (let day = 0; day < 15; day += 1) {
      tickDay(first);
      tickDay(second);
    }
    expect(second).toEqual(first);
    expect(second.rng).not.toBe(createCourthouseState(level, 7).rng);
  });

  it("toggles build mode and cycles 1x/2x/3x speed", () => {
    const state = createCourthouseState(testLevel(), 1);
    state.buildMode = "cell";
    expect(cycleSpeed(state)).toBe(2);
    expect(cycleSpeed(state)).toBe(3);
    expect(cycleSpeed(state)).toBe(1);
  });

  it("lets the reference player clear the first campaign level", () => {
    const run = referenceRun(levelConfig(1), 1);
    expect(run.won).toBe(true);
    expect(run.days).toBeGreaterThan(0);
    expect(run.days).toBeLessThanOrEqual(levelConfig(1).timeLimitSec);
  });

  it("validates level data", () => {
    expect(validateCourthouseLevel(testLevel())).toEqual([]);
    const broken = testLevel({
      name: "",
      startMoney: -1,
      targetMoney: -5,
      timeLimitSec: 0,
      modifiers: { incomeMul: 0, costMul: -1, eventBias: 9 },
      ai: { skill: 2, aggression: -1 },
      note: "",
    });
    expect(validateCourthouseLevel(broken).length).toBeGreaterThan(0);
  });
});
