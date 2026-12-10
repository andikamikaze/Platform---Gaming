import { describe, expect, it } from "vitest";
import {
  BR,
  H,
  POCKETS,
  W,
  WALL,
  findBestShot,
  generateLevel,
  groupLabel,
  groupOfSeat,
  inGroup,
  isStripe,
  levelProblems,
  mulberry32,
  physicsStep,
  pottable,
  raycast,
  type Ball,
  type PoolLevelData,
} from "./logic";

function validLevel(): PoolLevelData {
  return {
    name: "Test level",
    pattern: "custom",
    cue: { x: 100, y: 150 },
    spawn: [
      { n: 1, x: 300, y: 150 },
      { n: 8, x: 350, y: 150 },
    ],
    target: { type: "clear", solids: 1, stripes: 0 },
    limits: { shots: 5, fouls: 3 },
  };
}

describe("pool groups", () => {
  it("maps ball numbers to groups", () => {
    expect(isStripe(9)).toBe(true);
    expect(isStripe(7)).toBe(false);
    expect(inGroup(3, "solids")).toBe(true);
    expect(inGroup(3, "stripes")).toBe(false);
    expect(inGroup(12, "stripes")).toBe(true);
    expect(inGroup(8, "solids")).toBe(false);
    expect(groupOfSeat(0)).toBe("solids");
    expect(groupOfSeat(1)).toBe("stripes");
    expect(groupLabel("stripes")).toBe("Stripe");
  });
});

describe("pool physics", () => {
  it("pockets a ball that reaches a pocket", () => {
    const pocket = POCKETS[0];
    if (!pocket) throw new Error("missing pocket");
    const ball: Ball = { n: 3, x: pocket.x, y: pocket.y, vx: 0, vy: 0 };
    const potted: number[] = [];
    const rest = physicsStep([ball], 1 / 120, potted);
    expect(potted).toContain(3);
    expect(rest).toHaveLength(0);
  });

  it("keeps a fast ball inside the cushions", () => {
    const ball: Ball = { n: 2, x: 100, y: 150, vx: -900, vy: 0 };
    let list: Ball[] = [ball];
    for (let step = 0; step < 30; step += 1) list = physicsStep(list, 1 / 120, []);
    expect(list).toHaveLength(1);
    expect(ball.x).toBeGreaterThanOrEqual(WALL + BR - 0.001);
    expect(ball.x).toBeLessThanOrEqual(W - WALL - BR + 0.001);
  });

  it("transfers speed between colliding balls", () => {
    const cue: Ball = { n: 0, x: 100, y: 150, vx: 300, vy: 0 };
    const target: Ball = { n: 1, x: 170, y: 150, vx: 0, vy: 0 };
    let list: Ball[] = [cue, target];
    for (let step = 0; step < 60; step += 1) list = physicsStep(list, 1 / 120, []);
    expect(target.vx).toBeGreaterThan(0);
    expect(Math.hypot(target.vx, target.vy)).toBeGreaterThan(0);
  });

  it("settles a slow ball to rest", () => {
    const ball: Ball = { n: 4, x: 240, y: 150, vx: 100, vy: 0 };
    for (let step = 0; step < 1200; step += 1) physicsStep([ball], 1 / 120, []);
    expect(ball.vx).toBe(0);
    expect(ball.vy).toBe(0);
  });

  it("raycasts to the first ball in the path", () => {
    const cue = { n: 0, x: 100, y: 150 };
    const target = { n: 5, x: 200, y: 150 };
    const hit = raycast(cue, { x: 1, y: 0 }, [cue, target]);
    expect(hit.ball?.n).toBe(5);
    expect(hit.t).toBeCloseTo(100 - 2 * BR, 5);
  });

  it("raycasts to the cushion when nothing is in the way", () => {
    const cue = { n: 0, x: 100, y: 150 };
    const hit = raycast(cue, { x: 0, y: 1 }, [cue]);
    expect(hit.ball).toBeNull();
    expect(hit.y).toBeCloseTo(H - WALL - BR, 5);
  });
});

describe("pool pot detection", () => {
  it("finds a direct pot for an open ball", () => {
    const ball = { n: 1, x: 100, y: 100 };
    expect(pottable(ball, [ball])).toBe(true);
  });

  it("rejects a ball boxed in on every pocket line", () => {
    const target = { n: 9, x: 240, y: 150 };
    const ring = Array.from({ length: 8 }, (_, index) => ({
      n: index + 1,
      x: 240 + 20 * Math.cos((index * Math.PI) / 4),
      y: 150 + 20 * Math.sin((index * Math.PI) / 4),
    }));
    expect(pottable(target, [target, ...ring])).toBe(false);
  });

  it("keeps the seeded RNG deterministic", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let index = 0; index < 8; index += 1) expect(a()).toBe(b());
  });

  it("generates the same endless table for the same seed", () => {
    const first = generateLevel(12345, 101, "solo");
    const second = generateLevel(12345, 101, "solo");
    expect(first).toEqual(second);
    expect(first.some((ball) => ball.n === 0)).toBe(true);
    expect(first.filter((ball) => ball.n !== 0).length).toBeGreaterThan(0);
  });
});

describe("pool AI", () => {
  it("finds a pot from the opening level layout", () => {
    const balls = [
      { n: 0, x: 105.87, y: 131.83 },
      { n: 1, x: 305.75, y: 149.27 },
      { n: 2, x: 325.65, y: 139.97 },
      { n: 8, x: 299.12, y: 102.09 },
    ];
    const shot = findBestShot(balls, "solids");
    expect(shot).not.toBeNull();
    if (!shot) return;
    expect(shot.targetN === 1 || shot.targetN === 2).toBe(true);
    expect(shot.power).toBeGreaterThanOrEqual(0.05);
    expect(shot.power).toBeLessThanOrEqual(1);
  });

  it("falls back to the 8-ball when the group is clear", () => {
    const balls = [
      { n: 0, x: 105.87, y: 131.83 },
      { n: 8, x: 299.12, y: 102.09 },
    ];
    const shot = findBestShot(balls, "solids");
    if (shot) expect(shot.targetN).toBe(8);
  });
});

describe("pool level validation", () => {
  it("accepts a well-formed level", () => {
    expect(levelProblems(validLevel())).toEqual([]);
  });

  it("rejects out-of-bounds and overlapping balls", () => {
    const level = validLevel();
    level.spawn = [
      { n: 1, x: 5, y: 150 },
      { n: 2, x: 305, y: 150 },
      { n: 8, x: 308, y: 150 },
    ];
    level.target = { type: "clear", solids: 2, stripes: 0 };
    const problems = levelProblems(level);
    expect(problems.some((problem) => problem.includes("outside the table"))).toBe(true);
    expect(problems.some((problem) => problem.includes("overlap"))).toBe(true);
  });

  it("rejects duplicate balls and mismatched targets", () => {
    const level = validLevel();
    level.spawn = [
      { n: 1, x: 300, y: 150 },
      { n: 1, x: 350, y: 150 },
      { n: 8, x: 400, y: 150 },
    ];
    level.target = { type: "clear", solids: 1, stripes: 2 };
    const problems = levelProblems(level);
    expect(problems.some((problem) => problem.includes("duplicated"))).toBe(true);
    expect(problems.some((problem) => problem.includes("stripes"))).toBe(true);
  });

  it("requires exactly one 8-ball and positive limits", () => {
    const level = validLevel();
    level.spawn = [{ n: 1, x: 300, y: 150 }];
    level.target = { type: "clear", solids: 1, stripes: 0 };
    level.limits = { shots: 0, fouls: 0 };
    const problems = levelProblems(level);
    expect(problems.some((problem) => problem.includes("8-ball"))).toBe(true);
    expect(problems.some((problem) => problem.includes("Shot limit"))).toBe(true);
    expect(problems.some((problem) => problem.includes("Foul limit"))).toBe(true);
  });
});
