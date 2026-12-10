import { describe, expect, it } from "vitest";
import {
  HAND_Y,
  MAX_STEPS,
  THREE_X,
  V_MAX,
  V_MIN,
  findPowerForAngle,
  findSolution,
  isLevelSolvable,
  launchSpeed,
  levelProblems,
  makeBall,
  makeCourse,
  mulberry32,
  pointsFor,
  simStep,
  simulateShot,
  spotsForLevel,
  type BasketballLevel,
} from "./logic";

const sampleLevel: BasketballLevel = {
  name: "Sample",
  rounds: 3,
  ai: { make: 0.3, thinkMin: 1200, thinkMax: 1700, jitterA: 9, jitterP: 0.12 },
  handicap: { player: 0, bot: 0 },
  arena: { label: "Street Court", threeX: 945 },
  target: { kind: "win" },
  spots: [{ x: 1140 }, { x: 1015 }, { x: 1170 }],
};

describe("basketball-shot physics", () => {
  it("scores three inside the arc and two behind it", () => {
    expect(pointsFor(THREE_X - 1)).toBe(3);
    expect(pointsFor(THREE_X)).toBe(2);
    expect(pointsFor(1200, 930)).toBe(2);
    expect(pointsFor(900, 930)).toBe(3);
  });

  it("scales launch speed with power and clamps", () => {
    expect(launchSpeed(0)).toBe(V_MIN);
    expect(launchSpeed(1)).toBe(V_MAX);
    expect(launchSpeed(-2)).toBe(V_MIN);
    expect(launchSpeed(4)).toBe(V_MAX);
    expect(launchSpeed(0.5)).toBeGreaterThan(launchSpeed(0.4));
  });

  it("finds a scoring solution and the same shot scores in the simulation", () => {
    const solution = findSolution(1140);
    expect(solution).not.toBeNull();
    if (!solution) return;
    expect(simulateShot(1140, HAND_Y, solution.angle, solution.power).made).toBe(true);
  }, 30_000);

  it("finds a power for an arbitrary angle", () => {
    const power = findPowerForAngle(1140, 60);
    if (power !== null) {
      expect(simulateShot(1140, HAND_Y, 60, power).made).toBe(true);
    }
  }, 30_000);

  it("does not score when the ball never reaches the rim", () => {
    const result = simulateShot(1000, HAND_Y, 15, 0);
    expect(result.made).toBe(false);
    expect(result.steps).toBeLessThanOrEqual(MAX_STEPS);
  });

  it("ends a shot within the legacy step budget", () => {
    const ball = makeBall(1000, HAND_Y, 30, 0.35);
    let event = "";
    let steps = 0;
    for (; steps < 240 * 8 && !event; steps += 1) {
      const result = simStep(ball);
      if (result === "rest" || result === "out" || result === "made") event = result;
    }
    expect(event).not.toBe("");
    expect(steps).toBeLessThan(240 * 8);
  });
});

describe("basketball-shot determinism and spots", () => {
  it("produces the same mulberry32 sequence for a seed", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let index = 0; index < 8; index += 1) expect(a()).toBe(b());
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("resolves one live spot per round inside the playable range", () => {
    const spots = spotsForLevel(sampleLevel);
    expect(spots).toHaveLength(sampleLevel.rounds);
    for (const spot of spots) {
      expect(spot.x).toBeGreaterThanOrEqual(760);
      expect(spot.x).toBeLessThanOrEqual(1240);
      expect(spot.pts).toBe(pointsFor(spot.x, sampleLevel.arena.threeX));
    }
  }, 60_000);

  it("generates a deterministic, solvable course", () => {
    const first = makeCourse(mulberry32(7), 3);
    const second = makeCourse(mulberry32(7), 3);
    expect(first).toEqual(second);
    for (const spot of first) expect(findSolution(spot.x)).not.toBeNull();
  }, 120_000);
});

describe("basketball-shot level checks", () => {
  it("accepts the sample level and finds it solvable", () => {
    expect(levelProblems(sampleLevel)).toEqual([]);
    expect(isLevelSolvable(sampleLevel)).toBe(true);
  }, 120_000);

  it("rejects broken level data", () => {
    expect(
      levelProblems({
        ...sampleLevel,
        name: " ",
        rounds: 0,
        spots: [{ x: 10 }],
        ai: { ...sampleLevel.ai, make: 2, thinkMin: 5000, thinkMax: 1000 },
        handicap: { player: -1, bot: 200 },
        arena: { label: "", threeX: 500 },
      }),
    ).not.toHaveLength(0);
  });
});
