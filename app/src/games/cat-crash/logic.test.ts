import { describe, expect, it } from "vitest";
import {
  ANCHOR,
  CAP,
  DOG_KINDS,
  GROUND,
  MATS,
  ammoOf,
  damageOf,
  embedsDog,
  explode,
  isDogReachable,
  isLevelSolvable,
  launchCat,
  levelFair,
  levelProblems,
  pullPosition,
  resolveRect,
  rng32,
  simulateShot,
  stepCat,
  trajectoryPoints,
  type BlockState,
  type CatCrashLevel,
  type CatProjectile,
  type Circle,
  type DogState,
} from "./logic";

const openLevel: CatCrashLevel = {
  name: "Open Yard",
  ammo: [3, 1, 1, 1],
  blocks: [],
  dogs: [{ x: 700, y: GROUND - DOG_KINDS.small.r, kind: "small" }],
};

function block(partial: Partial<BlockState> = {}): BlockState {
  return {
    x: 140,
    y: 80,
    w: 20,
    h: 40,
    mat: "wood",
    hp: MATS.wood.hp,
    max: MATS.wood.hp,
    dead: false,
    cool: 0,
    ...partial,
  };
}

function dog(partial: Partial<DogState> = {}): DogState {
  return {
    x: 180,
    y: 100,
    kind: "bulldog",
    r: DOG_KINDS.bulldog.r,
    hp: DOG_KINDS.bulldog.hp,
    max: DOG_KINDS.bulldog.hp,
    dead: false,
    cool: 0,
    ...partial,
  };
}

function cat(partial: Partial<CatProjectile> = {}): CatProjectile {
  return {
    x: 100,
    y: 100,
    vx: 500,
    vy: 0,
    type: "tabby",
    r: 13,
    used: false,
    fuse: -1,
    ...partial,
  };
}

describe("cat-crash logic", () => {
  it("maps the legacy ammo array and defaults missing entries", () => {
    expect(ammoOf(openLevel)).toEqual({ tabby: 3, zip: 1, chunk: 1, boom: 1 });
    expect(ammoOf({ name: "x", ammo: [2], blocks: [], dogs: [] })).toEqual({
      tabby: 2,
      zip: 0,
      chunk: 0,
      boom: 0,
    });
  });

  it("scales impact damage by speed and cat type", () => {
    expect(damageOf(800, "tabby")).toBe(10);
    expect(damageOf(800, "chunk")).toBe(22);
    expect(damageOf(1, "zip")).toBe(1);
    expect(damageOf(800, "tabby", true)).toBe(99);
  });

  it("resolves circle vs rectangle overlaps with a normal", () => {
    const circle: Circle = { x: 10, y: 10, r: 5 };
    const normal = resolveRect(circle, { x: 12, y: 0, w: 20, h: 20, mat: "wood" });
    expect(normal).toEqual({ x: -1, y: 0 });
    expect(circle.x).toBeCloseTo(6.5);

    const inside: Circle = { x: 20, y: 10, r: 5 };
    const insideNormal = resolveRect(inside, { x: 12, y: 0, w: 20, h: 20, mat: "wood" });
    expect(insideNormal).toEqual({ x: -1, y: 0 });
    expect(inside.x).toBeCloseTo(6.5);

    const free: Circle = { x: 100, y: 100, r: 5 };
    expect(resolveRect(free, { x: 12, y: 0, w: 20, h: 20, mat: "wood" })).toBeNull();
  });

  it("launches from the pulled sling with legacy speed", () => {
    const shot = launchCat({ angle: 45, power: 0.62 }, "tabby");
    const pull = pullPosition({ angle: 45, power: 0.62 });
    expect(shot.x).toBeCloseTo(pull.x);
    expect(shot.y).toBeCloseTo(pull.y);
    expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(0.62 * CAP);
    expect(Math.hypot(shot.x - ANCHOR.x, shot.y - ANCHOR.y)).toBeCloseTo(0.62 * 46);
    expect(shot.type).toBe("tabby");
    expect(shot.r).toBe(13);
    expect(shot.fuse).toBe(-1);
  });

  it("previews a trajectory that starts at the pulled cat", () => {
    const points = trajectoryPoints({ angle: 45, power: 0.62 });
    expect(points.length).toBeGreaterThan(0);
    const pull = pullPosition({ angle: 45, power: 0.62 });
    expect(points[0]?.x ?? 0).toBeGreaterThan(pull.x);
    expect(points[0]?.y ?? 0).toBeLessThan(pull.y);
  });

  it("damages a block on impact and bounces the cat", () => {
    const world = { blocks: [block()], dogs: [] };
    const projectile = cat();
    let hit = false;
    for (let step = 0; step < 20 && !hit; step += 1) {
      const events = stepCat(projectile, world, 1 / 60);
      if (events.blockHit) hit = true;
    }
    expect(hit).toBe(true);
    expect(world.blocks[0]?.hp ?? 0).toBeLessThan(MATS.wood.hp);
  });

  it("damages a dog on impact", () => {
    const world = { blocks: [], dogs: [dog()] };
    const projectile = cat({ x: 140 });
    let hit = false;
    for (let step = 0; step < 20 && !hit; step += 1) {
      const events = stepCat(projectile, world, 1 / 60);
      if (events.dogHit) hit = true;
    }
    expect(hit).toBe(true);
    expect(world.dogs[0]?.hp ?? 0).toBeLessThan(DOG_KINDS.bulldog.hp);
  });

  it("explodes with radius falloff and never hits far targets", () => {
    const near = block({ x: 200, y: 200, w: 20, h: 20 });
    const far = block({ x: 600, y: 200, w: 20, h: 20 });
    const nearDog = dog({ x: 250, y: 210 });
    const farDog = dog({ x: 700, y: 210 });
    const result = explode({ blocks: [near, far], dogs: [nearDog, farDog] }, 220, 210);
    expect(near.hp).toBeLessThan(MATS.wood.hp);
    expect(nearDog.hp).toBeLessThan(DOG_KINDS.bulldog.hp);
    expect(far.hp).toBe(MATS.wood.hp);
    expect(farDog.hp).toBe(DOG_KINDS.bulldog.hp);
    expect(result.score).toBeGreaterThanOrEqual(0);
  });

  it("simulates a full shot deterministically", () => {
    const aim = { angle: 45, power: 0.56 };
    const first = simulateShot(openLevel, aim, "tabby");
    const second = simulateShot(openLevel, aim, "tabby");
    expect(first).toEqual(second);
    expect(first.dogsKnocked).toBe(1);
    expect(first.score).toBeGreaterThanOrEqual(DOG_KINDS.small.score);
  });

  it("keeps the seeded RNG deterministic", () => {
    const a = rng32(123);
    const b = rng32(123);
    const c = rng32(124);
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    expect([c(), c(), c()]).not.toEqual(first);
  });

  it("detects embedded dogs and unfair levels", () => {
    const wall = { x: 100, y: 100, w: 60, h: 60, mat: "stone" as const };
    expect(embedsDog(wall, { x: 130, y: 130, kind: "small" })).toBe(true);
    expect(embedsDog(wall, { x: 300, y: 400, kind: "small" })).toBe(false);
    expect(levelFair({ name: "empty", ammo: [1, 1, 1, 1], blocks: [], dogs: [] })).toBe(false);
    expect(levelFair(openLevel)).toBe(true);
  });

  it("flags malformed level data", () => {
    const broken: CatCrashLevel = {
      name: "",
      ammo: [1, -2],
      blocks: [{ x: -10, y: 500, w: 0, h: 10, mat: "wood" }],
      dogs: [{ x: 5000, y: 10, kind: "small" }],
    };
    const problems = levelProblems(broken);
    expect(problems.length).toBeGreaterThan(3);
    expect(levelProblems(openLevel)).toEqual([]);
    expect(isLevelSolvable(broken)).toBe(false);
  });

  it("checks ballistic reachability of each dog", () => {
    expect(isDogReachable({ x: 700, y: GROUND - DOG_KINDS.small.r, kind: "small" })).toBe(true);
    expect(isDogReachable({ x: 5000, y: 456, kind: "small" })).toBe(false);
    expect(isLevelSolvable(openLevel)).toBe(true);
  });
});
