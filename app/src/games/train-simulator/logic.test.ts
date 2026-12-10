import { describe, expect, it } from "vitest";
import {
  BASE_FRICTION,
  type TrainLevelDef,
  advanceTrain,
  botParMoney,
  brakeDistance,
  brakeSpeed,
  clampLevel,
  computeEarnings,
  evaluateStop,
  eventProfile,
  formatClock,
  formatMoney,
  gasSpeed,
  isLevelSolvable,
  levelProblems,
  mulberry32,
  operatingCost,
  precisionScore,
  projectedBalance,
  simulateBot,
} from "./logic";
import { levelConfig } from "./levels";

function makeLevel(overrides: Partial<TrainLevelDef> = {}): TrainLevelDef {
  return {
    id: 1,
    name: "Test Line",
    startMoney: 100,
    targetMoney: 440,
    timeLimitSec: 120,
    distance: 1500,
    maxSpeed: 100,
    platformHalfWidth: 60,
    modifiers: { incomeMul: 1, costMul: 1, eventBias: 0 },
    ai: { skill: 0.8, aggression: 0.5 },
    note: "",
    ...overrides,
  };
}

describe("train-simulator rules", () => {
  it("clamps level numbers like the legacy helper", () => {
    expect(clampLevel(0)).toBe(1);
    expect(clampLevel(Number.NaN)).toBe(1);
    expect(clampLevel(42.9)).toBe(42);
    expect(clampLevel(99999)).toBe(9999);
  });

  it("produces the same mulberry32 sequence for the same seed", () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("maps event bias to the legacy weather profiles", () => {
    expect(eventProfile(0).key).toBe("clear");
    expect(eventProfile(0.7).key).toBe("storm");
    expect(eventProfile(0.4).key).toBe("rain");
    expect(eventProfile(0.2).key).toBe("fog");
    expect(eventProfile(-0.2).key).toBe("breeze");
    expect(eventProfile(-0.4).key).toBe("tailwind");
    expect(eventProfile(-0.8).key).toBe("night");
    expect(eventProfile(9).key).toBe("storm");
    expect(eventProfile(Number.NaN).key).toBe("clear");
    expect(eventProfile(0.7).brakeMul).toBeLessThan(eventProfile(0).brakeMul);
  });

  it("needs more distance to stop at higher speed or in a storm", () => {
    const clear = eventProfile(0);
    expect(brakeDistance(0, clear)).toBe(0);
    expect(brakeDistance(60, clear)).toBeGreaterThan(0);
    expect(brakeDistance(120, clear)).toBeGreaterThan(brakeDistance(60, clear));
    expect(brakeDistance(100, eventProfile(0.7))).toBeGreaterThan(brakeDistance(100, clear));
  });

  it("runs the reference bot onto the platform in time", () => {
    const level = levelConfig(1);
    const bot = simulateBot(level);
    expect(Math.abs(bot.errorM)).toBeLessThanOrEqual(level.platformHalfWidth);
    expect(bot.timeSec).toBeLessThanOrEqual(level.timeLimitSec);
    expect(bot.timeSec).toBeGreaterThan(0);
  });

  it("computes the legacy earnings breakdown", () => {
    const level = makeLevel();
    const perfect = computeEarnings(level, 0, 60);
    expect(perfect.accBonus).toBe(320);
    expect(perfect.fare).toBe(Math.round(240 + 1500 * 0.14));
    expect(perfect.punctual).toBe(Math.round((120 - 60) * 1.5));
    expect(perfect.cost).toBe(operatingCost(60, 1500, level));
    expect(perfect.money).toBe(
      Math.round(100 + perfect.fare + perfect.accBonus + perfect.punctual - perfect.cost),
    );

    const offCentre = computeEarnings(level, level.platformHalfWidth, 60);
    expect(offCentre.accBonus).toBe(0);
    const late = computeEarnings(level, 0, 200);
    expect(late.punctual).toBe(0);
  });

  it("grows operating cost with time, distance and cost multiplier", () => {
    const level = makeLevel();
    expect(operatingCost(0, 0, level)).toBe(0);
    expect(operatingCost(10, 0, level)).toBeGreaterThan(operatingCost(5, 0, level));
    expect(operatingCost(0, 1000, level)).toBeGreaterThan(operatingCost(0, 500, level));
    expect(operatingCost(10, 500, makeLevel({ modifiers: { ...level.modifiers, costMul: 2 } }))).toBe(
      operatingCost(10, 500, level) * 2,
    );
  });

  it("scores precision from 1000 at the centre to 0 past two tolerances", () => {
    const level = makeLevel({ platformHalfWidth: 50 });
    expect(precisionScore(level, 0)).toBe(1000);
    expect(precisionScore(level, 50)).toBe(500);
    expect(precisionScore(level, 100)).toBe(0);
    expect(precisionScore(level, 300)).toBe(0);
  });

  it("projects the HUD balance if the train stopped now", () => {
    const level = makeLevel();
    const onStation = projectedBalance(level, level.distance, 0, 100);
    expect(onStation).toBeGreaterThan(100);
    expect(projectedBalance(level, level.distance, 30, 100)).toBeLessThan(onStation);
    expect(projectedBalance(level, level.distance - 40, 0, 100)).toBeLessThan(onStation);
  });

  it("applies gas and brake steps, capped and weather-aware", () => {
    const level = makeLevel({ maxSpeed: 12 });
    expect(gasSpeed(level, 0)).toBe(5);
    expect(gasSpeed(level, 10)).toBe(12);
    expect(brakeSpeed(makeLevel(), 30)).toBe(20);
    expect(brakeSpeed(makeLevel(), 5)).toBe(0);
    expect(brakeSpeed(makeLevel({ modifiers: { incomeMul: 1, costMul: 1, eventBias: 0.7 } }), 30)).toBe(22);
  });

  it("advances the train with friction and distance integration", () => {
    const level = makeLevel();
    const tick = advanceTrain(level, { speed: 36, distance: 100, time: 5 }, 0.1);
    expect(tick.motion.speed).toBeCloseTo(36 - BASE_FRICTION * 0.1);
    expect(tick.motion.distance).toBeGreaterThan(100);
    expect(tick.motion.time).toBeCloseTo(5.1);
    expect(tick.outcome).toBe("playing");

    const idle = advanceTrain(level, { speed: 0, distance: 100, time: 5 }, 0.1);
    expect(idle.motion.speed).toBe(0);
    expect(idle.motion.distance).toBe(100);
  });

  it("detects stopping on the platform, overshooting and timing out", () => {
    const level = makeLevel();

    const stopped = advanceTrain(level, { speed: 0, distance: 1510, time: 50 }, 0.1);
    expect(stopped.outcome).toBe("stopped");
    expect(stopped.errorM).toBeCloseTo(10);

    const behind = advanceTrain(level, { speed: 0, distance: 1400, time: 50 }, 0.1);
    expect(behind.outcome).toBe("playing");

    const past = advanceTrain(level, { speed: 0, distance: 1600, time: 50 }, 0.1);
    expect(past.outcome).toBe("overshoot");

    const missed = advanceTrain(level, { speed: 100, distance: 1740, time: 50 }, 0.1);
    expect(missed.outcome).toBe("overshoot");

    const timeout = advanceTrain(level, { speed: 20, distance: 500, time: 119.95 }, 0.1);
    expect(timeout.outcome).toBe("timeout");
  });

  it("settles a stop with earnings and score", () => {
    const level = makeLevel();
    const stop = evaluateStop(level, 10, 60);
    expect(stop.earnings).toEqual(computeEarnings(level, 10, 60));
    expect(stop.money).toBe(stop.earnings.money);
    expect(stop.score).toBe(precisionScore(level, 10));
  });

  it("accepts a fair level and flags malformed ones", () => {
    const level = makeLevel();
    expect(levelProblems(level)).toEqual([]);
    expect(isLevelSolvable(level)).toBe(true);
    expect(botParMoney(makeLevel({ targetMoney: 0 }))).toBeNull();
    expect(botParMoney(level)).toBeGreaterThan(level.targetMoney);

    expect(levelProblems(makeLevel({ name: "" })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ distance: 0 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ maxSpeed: 999 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ platformHalfWidth: 0 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ timeLimitSec: 0 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ startMoney: -1 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ targetMoney: 0 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ modifiers: { incomeMul: 9, costMul: 1, eventBias: 0 } })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ modifiers: { incomeMul: 1, costMul: 1, eventBias: 2 } })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ ai: { skill: 2, aggression: 0.5 } })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ ai: { skill: 0.5, aggression: -1 } })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ targetMoney: 5000 })).length).toBeGreaterThan(0);
    expect(isLevelSolvable(makeLevel({ targetMoney: 5000 }))).toBe(false);
  });

  it("formats money and clocks like the legacy helpers", () => {
    expect(formatMoney(0)).toBe("Rp0");
    expect(formatMoney(1234)).toBe("Rp1.234");
    expect(formatMoney(1234567)).toBe("Rp1.234.567");
    expect(formatMoney(-500)).toBe("-Rp500");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(61.2)).toBe("1:02");
    expect(formatClock(-5)).toBe("0:00");
  });
});
