import { describe, expect, it } from "vitest";
import {
  BASE_SPEED,
  CAR_Y,
  FIXED_DT,
  MIN_SPAWN_MS,
  VIEW_H,
  VIEW_W,
  type CarDrivingLevel,
  carHitsObstacle,
  createDriveState,
  levelProblems,
  mulberry32,
  referencePar,
  roadBounds,
  seedForLevel,
  simulateRun,
  spawnIntervalMs,
  spawnObstacle,
  speedGrowth,
  stepDrive,
} from "./logic";
import { levelConfig } from "./levels";

function makeLevel(overrides: Partial<CarDrivingLevel> = {}): CarDrivingLevel {
  return {
    id: 1,
    name: "Test Road",
    targetScore: 40,
    timeLimitSec: 40,
    traffic: 1,
    speedMul: 1,
    mods: [],
    note: "",
    ...overrides,
  };
}

describe("car driving rules", () => {
  it("seeds the RNG deterministically per level", () => {
    const a = mulberry32(seedForLevel(7));
    const b = mulberry32(seedForLevel(7));
    const first = [a(), a(), a()];
    const second = [b(), b(), b()];
    expect(first).toEqual(second);
    expect(seedForLevel(7)).not.toBe(seedForLevel(8));
  });

  it("pulls the road edges in on narrow levels", () => {
    expect(roadBounds(makeLevel())).toEqual({ min: 60, max: 900 });
    expect(roadBounds(makeLevel({ mods: ["narrow"] }))).toEqual({ min: 180, max: 780 });
  });

  it("spawns faster as the score grows and respects the floor", () => {
    const level = makeLevel();
    expect(spawnIntervalMs(level, 0)).toBe(1000);
    expect(spawnIntervalMs(level, 100)).toBe(840);
    expect(spawnIntervalMs(level, 5000)).toBe(MIN_SPAWN_MS);
    expect(spawnIntervalMs(makeLevel({ mods: ["rush"] }), 0)).toBe(820);
  });

  it("grows faster with the acceleration modifier", () => {
    expect(speedGrowth(makeLevel())).toBe(2);
    expect(speedGrowth(makeLevel({ mods: ["fast"] }))).toBe(4);
  });

  it("computes the legacy reference par", () => {
    const level = makeLevel({ timeLimitSec: 40, traffic: 1, speedMul: 1 });
    // First obstacle at 600/300 = 2s, then 1000ms, 984ms, 968ms ... until 40s.
    let expected = 0;
    let t = 600 / BASE_SPEED;
    let speed = BASE_SPEED;
    while (t <= level.timeLimitSec) {
      expected += 10;
      t += Math.max(MIN_SPAWN_MS, 1000 - expected * 1.6) / 1000;
      speed += 2;
    }
    expect(referencePar(level)).toBe(expected);
    expect(referencePar(level)).toBeGreaterThan(40);
  });

  it("flags malformed levels", () => {
    expect(levelProblems(makeLevel())).toEqual([]);
    expect(levelProblems(makeLevel({ name: "" })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ targetScore: 0 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ targetScore: 45 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ timeLimitSec: 5 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ traffic: 4 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ speedMul: 0.1 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ targetScore: 5000 })).length).toBeGreaterThan(0);
  });

  it("starts a run at the centre of the road", () => {
    const state = createDriveState(makeLevel({ speedMul: 1.2 }));
    expect(state.carX).toBe(VIEW_W / 2);
    expect(state.score).toBe(0);
    expect(state.speed).toBeCloseTo(BASE_SPEED * 1.2);
    expect(state.timeLeftMs).toBe(40_000);
    expect(state.obstacles).toEqual([]);
    expect(state.crashed).toBe(false);
  });

  it("steers and clamps the car to the road edges", () => {
    const level = makeLevel();
    const random = mulberry32(1);
    const dt = 50;
    const start = createDriveState(level);
    const right = stepDrive(level, start, random, { left: false, right: true }, dt);
    expect(right.carX).toBeCloseTo(VIEW_W / 2 + 25);

    let wall = { ...start, carX: 70 };
    for (let i = 0; i < 10; i += 1) wall = stepDrive(level, wall, random, { left: true, right: false }, dt);
    expect(wall.carX).toBe(60);

    const narrow = makeLevel({ mods: ["narrow"] });
    let narrowWall = { ...createDriveState(narrow), carX: VIEW_W / 2 };
    for (let i = 0; i < 40; i += 1) {
      narrowWall = stepDrive(narrow, narrowWall, random, { left: true, right: false }, dt);
    }
    expect(narrowWall.carX).toBe(180);
  });

  it("detects a collision with the player car", () => {
    const obstacle = { x: VIEW_W / 2 - 20, y: CAR_Y + 10, w: 40, h: 60, vx: 0 };
    expect(carHitsObstacle(VIEW_W / 2, obstacle)).toBe(true);
    expect(carHitsObstacle(100, obstacle)).toBe(false);

    const level = makeLevel();
    const state = { ...createDriveState(level), obstacles: [obstacle] };
    const next = stepDrive(level, state, mulberry32(1), { left: false, right: false }, 16);
    expect(next.crashed).toBe(true);
  });

  it("scores 10 and speeds up for every obstacle that leaves the screen", () => {
    const level = makeLevel();
    const state = {
      ...createDriveState(level),
      obstacles: [{ x: 100, y: VIEW_H - 2, w: 40, h: 60, vx: 0 }],
    };
    const next = stepDrive(level, state, mulberry32(1), { left: false, right: false }, FIXED_DT * 1000);
    expect(next.crashed).toBe(false);
    expect(next.score).toBe(10);
    expect(next.speed).toBeCloseTo(BASE_SPEED + 2);
    expect(next.obstacles).toEqual([]);
    expect(next.timeLeftMs).toBeLessThan(40_000);
  });

  it("spawns the same traffic for the same seed", () => {
    const level = makeLevel({ mods: ["trucks", "weave"] });
    const first = spawnObstacle(level, [], mulberry32(seedForLevel(3)));
    const second = spawnObstacle(level, [], mulberry32(seedForLevel(3)));
    expect(first).toEqual(second);
    expect(first.y).toBe(-first.h);
    expect([40, 60]).toContain(first.w);

    const normal = spawnObstacle(makeLevel(), [], mulberry32(3));
    expect(normal.w).toBe(40);
    expect(normal.h).toBe(60);
    expect(normal.vx).toBe(0);
  });

  it("keeps the autopilot solvable on a legacy level", () => {
    const level = levelConfig(1);
    const result = simulateRun(level);
    expect(result.crashed).toBe(false);
    expect(result.score).toBeGreaterThanOrEqual(level.targetScore);
    expect(result.won).toBe(true);
  });
});
