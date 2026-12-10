import { describe, expect, it } from "vitest";
import {
  CAPTURE_SPEED,
  MAX_SHOT,
  MIN_SHOT,
  SAND_MULT_DEFAULT,
  STROKE_CAP,
  createBall,
  isLevelSolvable,
  levelProblems,
  planShots,
  powerForDistance,
  rollDistance,
  shotSpeed,
  simulateHole,
  stepBall,
  type GolfHole,
  type GolfLevelData,
} from "./logic";
import { CLASSIC_HOLES, CLASSIC_SOLUTIONS, golfMiniCampaign } from "./levels";

function firstLevel(): GolfLevelData {
  const level = golfMiniCampaign.levels[0];
  if (!level) throw new Error("campaign has no levels");
  return level.data;
}

const FLAT_HOLE: GolfHole = {
  name: "Flat",
  par: 1,
  poly: [
    [20, 20],
    [540, 20],
    [540, 380],
    [20, 380],
  ],
  walls: [
    [20, 20, 540, 20],
    [540, 20, 540, 380],
    [540, 380, 20, 380],
    [20, 380, 20, 20],
  ],
  water: [],
  sand: [],
  tee: { x: 100, y: 200 },
  cup: { x: 400, y: 200 },
};

describe("golf-mini physics", () => {
  it("maps charge to launch speed", () => {
    expect(shotSpeed(0)).toBe(MIN_SHOT);
    expect(shotSpeed(1)).toBe(MAX_SHOT);
    expect(shotSpeed(2)).toBe(MAX_SHOT);
    expect(shotSpeed(-1)).toBe(MIN_SHOT);
  });

  it("bounces off walls", () => {
    const ball = createBall(FLAT_HOLE);
    ball.x = 100;
    ball.y = 100;
    ball.vx = 0;
    ball.vy = -260;
    for (let i = 0; i < 40; i += 1) stepBall(ball, 16);
    expect(ball.vy).toBeGreaterThan(0);
    expect(ball.y).toBeGreaterThanOrEqual(20 + 7 - 0.5);
  });

  it("reports water and stops the ball", () => {
    const hole: GolfHole = { ...FLAT_HOLE, water: [[80, 180, 60, 60]] };
    const ball = createBall(hole);
    ball.x = 110;
    ball.y = 210;
    ball.vx = 120;
    const event = stepBall(ball, 16);
    expect(event).toBe("water");
    expect(ball.vx).toBe(0);
    expect(ball.vy).toBe(0);
  });

  it("captures a slow ball at the cup but not a fast one", () => {
    const slow = createBall(FLAT_HOLE);
    slow.x = FLAT_HOLE.cup.x - 5;
    slow.y = FLAT_HOLE.cup.y;
    slow.vx = 40;
    expect(stepBall(slow, 16)).toBe("cup");
    expect(slow.holed).toBe(true);
    expect(slow.x).toBe(FLAT_HOLE.cup.x);

    const fast = createBall(FLAT_HOLE);
    fast.x = FLAT_HOLE.cup.x - 30;
    fast.y = FLAT_HOLE.cup.y;
    fast.vx = 300;
    expect(stepBall(fast, 16)).toBe("");
    expect(fast.holed).toBe(false);
    expect(Math.hypot(fast.vx, fast.vy)).toBeGreaterThan(CAPTURE_SPEED);
  });

  it("slows the ball in sand", () => {
    const green = createBall(FLAT_HOLE);
    green.x = 200;
    green.y = 150;
    green.vx = 200;
    const sandy = createBall({ ...FLAT_HOLE, sand: [[190, 140, 120, 60]] });
    sandy.x = 200;
    sandy.y = 150;
    sandy.vx = 200;
    for (let i = 0; i < 10; i += 1) {
      stepBall(green, 16);
      stepBall(sandy, 16);
    }
    expect(Math.hypot(sandy.vx, sandy.vy)).toBeLessThan(Math.hypot(green.vx, green.vy));
  });

  it("is deterministic", () => {
    const shots = [{ angle: 0, power: 0.6 }];
    expect(simulateHole(FLAT_HOLE, shots)).toEqual(simulateHole(FLAT_HOLE, shots));
  });
});

describe("golf-mini legacy physics regression", () => {
  it("still holes out the scripted completions of the classic course", () => {
    CLASSIC_HOLES.forEach((hole, index) => {
      const shots = CLASSIC_SOLUTIONS[index];
      expect(shots, `classic hole ${index}`).toBeDefined();
      if (!shots) return;
      const result = simulateHole(hole, shots);
      expect(result.holed, `classic hole ${index} (${hole.name})`).toBe(true);
      expect(result.strokes).toBeLessThan(STROKE_CAP);
    });
  });

  it("keeps every classic hole solvable by the planner", () => {
    CLASSIC_HOLES.forEach((hole, index) => {
      const level: GolfLevelData = {
        ...firstLevel(),
        hole,
        arena: { frictionMult: 1, sandMult: SAND_MULT_DEFAULT, windX: 0, windY: 0, cupR: 11 },
        par: hole.par,
        targetStrokes: hole.par + 2,
      };
      expect(planShots(level), `classic hole ${index}`).not.toBeNull();
    });
  });
});

describe("golf-mini planner", () => {
  it("finds a route on a flat hole", () => {
    const level: GolfLevelData = { ...firstLevel(), hole: FLAT_HOLE };
    const plan = planShots(level);
    expect(plan).not.toBeNull();
    expect(plan?.length ?? 0).toBeGreaterThan(0);
    expect(planShots(level)).toEqual(plan);
  });

  it("reports an enclosed cup as unsolvable", () => {
    const base = firstLevel();
    const cup = base.hole.cup;
    const hole: GolfHole = {
      ...base.hole,
      walls: [
        ...base.hole.walls,
        [cup.x - 30, cup.y - 30, cup.x + 30, cup.y - 30],
        [cup.x + 30, cup.y - 30, cup.x + 30, cup.y + 30],
        [cup.x + 30, cup.y + 30, cup.x - 30, cup.y + 30],
        [cup.x - 30, cup.y + 30, cup.x - 30, cup.y - 30],
      ],
    };
    expect(isLevelSolvable({ ...base, hole })).toBe(false);
  });

  it("turns a distance into a matching power", () => {
    const power = powerForDistance(200);
    expect(rollDistance(power)).toBeCloseTo(200, 0);
    expect(powerForDistance(1)).toBeLessThan(powerForDistance(300));
  });
});

describe("golf-mini level checks", () => {
  it("accepts the first campaign level", () => {
    expect(levelProblems(firstLevel())).toEqual([]);
  });

  it("rejects broken course data", () => {
    const base = firstLevel();
    const broken: GolfLevelData = {
      ...base,
      name: " ",
      targetStrokes: 0,
      arena: { ...base.arena, cupR: 200, windX: 500 },
      hole: { ...base.hole, poly: [[0, 0]], tee: { x: -50, y: 10 } },
    };
    const problems = levelProblems(broken);
    expect(problems.length).toBeGreaterThan(3);
    expect(problems).toContain("Level name is empty.");
  });

  it("flags a cup inside water", () => {
    const base = firstLevel();
    const hole: GolfHole = {
      ...base.hole,
      water: [[base.hole.cup.x - 20, base.hole.cup.y - 20, 40, 40]],
    };
    expect(levelProblems({ ...base, hole })).toContain("Cup sits inside water.");
  });
});
