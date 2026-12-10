import { describe, expect, it } from "vitest";
import {
  PAD,
  VIEW_W,
  gauss,
  isLevelSolvable,
  levelProblems,
  movingX,
  mulberry32,
  resolveDrop,
  speedAt,
} from "./logic";
import { levelConfig, stackTowerCampaign } from "./levels";

const rules = { tol: 7.8, minW: 10 };

describe("stack-tower drop rules", () => {
  it("keeps the block when it lands perfectly", () => {
    expect(resolveDrop(rules, { x: 100, w: 80 }, 100, 80)).toEqual({ x: 100, w: 80, perfect: true });
  });

  it("treats a small offset as perfect", () => {
    const landed = resolveDrop(rules, { x: 100, w: 80 }, 106, 80);
    expect(landed).toEqual({ x: 100, w: 80, perfect: true });
  });

  it("cuts the overhang when the block is off", () => {
    expect(resolveDrop(rules, { x: 100, w: 80 }, 130, 80)).toEqual({ x: 130, w: 50, perfect: false });
    expect(resolveDrop(rules, { x: 100, w: 80 }, 70, 80)).toEqual({ x: 100, w: 50, perfect: false });
  });

  it("collapses when the overlap is below minW", () => {
    expect(resolveDrop(rules, { x: 100, w: 80 }, 190, 80)).toBeNull();
  });

  it("never grows on a cut", () => {
    const landed = resolveDrop(rules, { x: 100, w: 80 }, 130, 80);
    expect(landed?.w).toBeLessThan(80);
  });
});

describe("stack-tower speed and movement", () => {
  const level = { speed0: 75, speedInc: 5.5, speedMax: 170 };

  it("ramps the speed with the tower height and clamps it", () => {
    expect(speedAt(level, 0)).toBe(75);
    expect(speedAt(level, 10)).toBe(130);
    expect(speedAt(level, 100)).toBe(170);
  });

  it("bounces the block as a triangle wave", () => {
    const spawn = { w: 100, speed: 100, side: "L" as const };
    const range = VIEW_W - PAD - spawn.w - PAD;
    const started = 1000;
    expect(movingX(spawn, started, started)).toBe(PAD);
    expect(movingX(spawn, started, started + (range / 100) * 1000)).toBeCloseTo(VIEW_W - PAD - spawn.w, 5);
    expect(movingX(spawn, started, started + 2 * (range / 100) * 1000)).toBeCloseTo(PAD, 5);
  });

  it("starts from the right edge on an R spawn", () => {
    const spawn = { w: 100, speed: 100, side: "R" as const };
    expect(movingX(spawn, 0, 0)).toBe(VIEW_W - PAD - spawn.w);
  });

  it("halves the distance with the slow-motion factor", () => {
    const spawn = { w: 100, speed: 100, side: "L" as const };
    expect(movingX(spawn, 0, 1000, 0.5)).toBeCloseTo(PAD + 50, 5);
    expect(movingX(spawn, 0, 1000, 1)).toBeCloseTo(PAD + 100, 5);
  });
});

describe("stack-tower randomness", () => {
  it("mulberry32 is deterministic", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    for (let index = 0; index < 20; index += 1) expect(a()).toBe(b());
  });

  it("gauss is deterministic for a seeded RNG", () => {
    const a = mulberry32(99);
    const b = mulberry32(99);
    for (let index = 0; index < 10; index += 1) expect(gauss(a)).toBeCloseTo(gauss(b), 12);
  });
});

describe("stack-tower levels", () => {
  it("accepts the legacy level table", () => {
    expect(levelProblems(levelConfig(1))).toEqual([]);
    expect(levelProblems(levelConfig(100))).toEqual([]);
    expect(isLevelSolvable(levelConfig(1))).toBe(true);
  });

  it("rejects broken tunings", () => {
    const level = { ...levelConfig(1), target: 0, baseW: 0, tol: -1, minW: 0, botSkill: 2 };
    const problems = levelProblems(level);
    expect(problems.length).toBeGreaterThanOrEqual(5);
    expect(isLevelSolvable(level)).toBe(false);
  });

  it("keeps 100 static levels with unique seeds", () => {
    const seeds = new Set(stackTowerCampaign.levels.map((level) => level.data.seed));
    expect(seeds.size).toBe(stackTowerCampaign.levels.length);
  });
});
