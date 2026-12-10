import { describe, expect, it } from "vitest";
import {
  ARENA_H,
  ARENA_W,
  type TruckLevelDef,
  cargoInRange,
  clampLevel,
  createTruckPose,
  destinationInRange,
  isLevelSolvable,
  levelPar,
  levelProblems,
  mulberry32,
  pathLength,
  resolveTraffic,
  stepTruck,
} from "./logic";

function makeLevel(overrides: Partial<TruckLevelDef> = {}): TruckLevelDef {
  return {
    id: 1,
    name: "Test Route",
    target: { deliveries: 1 },
    timeLimitSec: 30,
    jobs: [{ cargo: { x: 200, y: 400 }, drop: { x: 760, y: 140 } }],
    traffic: [],
    speedMul: 1,
    mods: { turn: 1 },
    note: "",
    ...overrides,
  };
}

describe("truck-simulator rules", () => {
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

  it("accelerates forward, drags to a stop and never exceeds the cap", () => {
    let pose = createTruckPose();
    expect(pose).toEqual({ x: 80, y: 80, angle: 0, speed: 0 });
    for (let i = 0; i < 60; i += 1) pose = stepTruck(pose, { up: true }, [], 1, 1, 1 / 60);
    expect(pose.speed).toBeGreaterThan(100);
    expect(pose.speed).toBeLessThanOrEqual(350);
    expect(pose.x).toBeGreaterThan(80);

    for (let i = 0; i < 600; i += 1) pose = stepTruck(pose, { up: true }, [], 1, 1, 1 / 60);
    expect(pose.speed).toBeLessThanOrEqual(350);

    for (let i = 0; i < 600; i += 1) pose = stepTruck(pose, {}, [], 1, 1, 1 / 60);
    expect(pose.speed).toBe(0);
  });

  it("only steers while moving and flips steering in reverse", () => {
    const still = stepTruck(createTruckPose(), { left: true }, [], 1, 1, 1 / 60);
    expect(still.angle).toBe(0);

    let forward = createTruckPose();
    for (let i = 0; i < 30; i += 1) forward = stepTruck(forward, { up: true }, [], 1, 1, 1 / 60);
    const turnedLeft = stepTruck(forward, { left: true }, [], 1, 1, 1 / 60);
    expect(turnedLeft.angle).toBeLessThan(forward.angle);

    let reversing = createTruckPose();
    for (let i = 0; i < 60; i += 1) reversing = stepTruck(reversing, { down: true }, [], 1, 1, 1 / 60);
    expect(reversing.speed).toBeLessThan(0);
    const reverseLeft = stepTruck(reversing, { left: true }, [], 1, 1, 1 / 60);
    expect(reverseLeft.angle).toBeGreaterThan(reversing.angle);
  });

  it("clamps the truck inside the arena", () => {
    const pose = { x: 934, y: 514, angle: 0, speed: 350 };
    const next = stepTruck(pose, { up: true }, [], 1, 1, 0.1);
    expect(next.x).toBeLessThanOrEqual(ARENA_W - 25);
    expect(next.y).toBeLessThanOrEqual(ARENA_H - 25);

    const corner = stepTruck({ x: 26, y: 26, angle: Math.PI, speed: 350 }, {}, [], 1, 1, 0.1);
    expect(corner.x).toBe(25);
    expect(corner.y).toBeGreaterThanOrEqual(25);
  });

  it("pushes the truck circle out of traffic and kills its speed", () => {
    const rect = { x: 100, y: 100, w: 100, h: 100 };
    const beside = resolveTraffic({ x: 90, y: 150, angle: 0, speed: 100 }, [rect]);
    expect(beside.x).toBeCloseTo(82);
    expect(beside.y).toBe(150);
    expect(beside.speed).toBeCloseTo(25);

    const inside = resolveTraffic({ x: 150, y: 150, angle: 0, speed: 100 }, [rect]);
    expect(inside.x).toBeCloseTo(82);
    expect(inside.speed).toBeCloseTo(25);

    const far = resolveTraffic({ x: 400, y: 400, angle: 0, speed: 100 }, [rect]);
    expect(far).toEqual({ x: 400, y: 400, angle: 0, speed: 100 });
  });

  it("detects cargo pickup and destination ranges", () => {
    expect(cargoInRange({ x: 0, y: 0 }, { x: 44, y: 0 })).toBe(true);
    expect(cargoInRange({ x: 0, y: 0 }, { x: 46, y: 0 })).toBe(false);
    expect(destinationInRange({ x: 0, y: 0 }, { x: 54, y: 0 })).toBe(true);
    expect(destinationInRange({ x: 0, y: 0 }, { x: 56, y: 0 })).toBe(false);
  });

  it("finds the shortest grid path around traffic", () => {
    const direct = pathLength({ x: 100, y: 270 }, { x: 500, y: 270 });
    expect(direct).toBe(400);

    const wall = { x: 300, y: 0, w: 20, h: ARENA_H };
    expect(pathLength({ x: 100, y: 270 }, { x: 500, y: 270 }, [wall])).toBe(-1);

    const halfWall = { x: 300, y: 0, w: 20, h: 270 };
    const detour = pathLength({ x: 100, y: 270 }, { x: 500, y: 270 }, [halfWall]);
    expect(detour).toBeGreaterThan(direct);
  });

  it("computes the legacy reference par per level", () => {
    const par = levelPar(makeLevel());
    expect(par).toBeGreaterThan(0);
    expect(Number.isFinite(par)).toBe(true);

    const blocked = levelPar(
      makeLevel({ traffic: [{ x: 400, y: 0, w: 20, h: ARENA_H }] }),
    );
    expect(blocked).toBe(Infinity);
  });

  it("accepts a fair level and flags malformed ones", () => {
    expect(levelProblems(makeLevel())).toEqual([]);
    expect(isLevelSolvable(makeLevel())).toBe(true);

    expect(levelProblems(makeLevel({ name: "" })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ target: { deliveries: 2 } })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ timeLimitSec: 0 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ timeLimitSec: 1 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ speedMul: 9 })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ mods: { turn: 9 } })).length).toBeGreaterThan(0);
    expect(levelProblems(makeLevel({ traffic: [{ x: 900, y: 0, w: 100, h: 20 }] })).length).toBeGreaterThan(0);
    expect(
      levelProblems(makeLevel({ jobs: [{ cargo: { x: 10, y: 10 }, drop: { x: 760, y: 140 } }] })).length,
    ).toBeGreaterThan(0);
    expect(
      levelProblems(
        makeLevel({
          jobs: [{ cargo: { x: 150, y: 150 }, drop: { x: 760, y: 140 } }],
          traffic: [{ x: 100, y: 100, w: 100, h: 100 }],
        }),
      ).length,
    ).toBeGreaterThan(0);
    expect(
      levelProblems(makeLevel({ traffic: [{ x: 400, y: 0, w: 20, h: ARENA_H }] })).length,
    ).toBeGreaterThan(0);
    expect(
      isLevelSolvable(makeLevel({ traffic: [{ x: 400, y: 0, w: 20, h: ARENA_H }] })),
    ).toBe(false);
  });
});
