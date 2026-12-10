import { describe, expect, it } from "vitest";
import {
  MIN_GAP,
  angleDist,
  canStick,
  difficultyFor,
  gapCapacity,
  isLevelSolvable,
  largestGap,
  landingAngle,
  levelProblems,
  levelSeed,
  norm,
  predictedLandingAngle,
  preplacedAngles,
  seededRng,
  type KnifeThrowLevelData,
} from "./logic";

const LEVEL: KnifeThrowLevelData = { need: 3, pre: 0, speed: 52, dir: 1, target: 3 };

describe("knife-throw rules", () => {
  it("wraps angles and measures them the short way around", () => {
    expect(norm(-30)).toBe(330);
    expect(norm(390)).toBe(30);
    expect(angleDist(350, 10)).toBe(20);
    expect(angleDist(10, 200)).toBe(170);
  });

  it("sticks only when clear of every blade by the minimum gap", () => {
    expect(canStick(0, [])).toBe(true);
    expect(canStick(MIN_GAP, [0])).toBe(true);
    expect(canStick(360 - MIN_GAP, [0])).toBe(true);
    expect(canStick(MIN_GAP - 0.1, [0])).toBe(false);
    expect(canStick(180, [0, 90])).toBe(true);
    expect(canStick(100, [0, 90])).toBe(false);
  });

  it("finds the widest free arc", () => {
    expect(largestGap([])).toBeNull();
    expect(largestGap([0])).toEqual({ center: 180, size: 360 });
    expect(largestGap([0, 30])).toEqual({ center: 195, size: 330 });
    expect(largestGap([0, 90, 180])?.size).toBe(180);
  });

  it("maps the log rotation to the landing angle at the bottom of the log", () => {
    expect(landingAngle(0)).toBe(90);
    expect(landingAngle(90)).toBe(0);
    expect(landingAngle(45)).toBe(45);
    expect(landingAngle(350)).toBe(100);
  });

  it("predicts where a knife thrown now will land after the flight time", () => {
    expect(predictedLandingAngle(0, 100, 1, 0.1)).toBe(80);
    expect(predictedLandingAngle(0, 100, -1, 0.1)).toBe(100);
    expect(predictedLandingAngle(0, 0, 1)).toBe(90);
  });

  it("hashes level numbers deterministically", () => {
    expect(levelSeed(101)).toBe(levelSeed(101));
    expect(levelSeed(101)).toBeGreaterThan(0);
    expect(levelSeed(101)).not.toBe(levelSeed(102));
  });

  it("generates the same random sequence for the same seed", () => {
    const first = seededRng(42);
    const second = seededRng(42);
    for (let draw = 0; draw < 5; draw += 1) expect(first()).toBe(second());
    expect(seededRng(7)()).not.toBe(seededRng(8)());
  });

  it("spreads pre-placed obstacles evenly and deterministically", () => {
    const three = preplacedAngles(5, { ...LEVEL, pre: 3 });
    expect(three).toHaveLength(3);
    expect(three).toEqual([265, 25, 145]);
    expect(preplacedAngles(5, { ...LEVEL, pre: 3 })).toEqual(three);
    expect(preplacedAngles(5, { ...LEVEL, pre: 0 })).toEqual([]);

    const endless = preplacedAngles(5, { ...LEVEL, pre: 2, endless: true });
    const offset = norm(5 * 53 + (levelSeed(5) % 360));
    expect(endless).toEqual([offset, norm(offset + 180)]);
  });

  it("rejects broken level data", () => {
    expect(levelProblems(LEVEL)).toEqual([]);
    expect(levelProblems({ ...LEVEL, need: 0, target: 0 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...LEVEL, pre: -1 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...LEVEL, speed: 0 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...LEVEL, dir: 0 as 1 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...LEVEL, target: 9 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...LEVEL, pre: 20, need: 10, target: 10 }).length).toBeGreaterThan(0);
  });

  it("checks solvability from the actual obstacle layout", () => {
    expect(isLevelSolvable(1, { ...LEVEL, pre: 0, need: 21, target: 21 })).toBe(true);
    expect(isLevelSolvable(1, { ...LEVEL, pre: 0, need: 22, target: 22 })).toBe(false);
    // Legacy level 81: 9 evenly spaced obstacles leave room for only 9 more.
    expect(isLevelSolvable(81, { ...LEVEL, pre: 9, need: 12, target: 12 })).toBe(false);
    expect(isLevelSolvable(81, { ...LEVEL, pre: 7, need: 12, target: 12 })).toBe(true);
  });

  it("counts room for more blades between stuck ones", () => {
    expect(gapCapacity([])).toBe(21);
    expect(gapCapacity([0, 20])).toBe(19);
    expect(gapCapacity([0, 90, 180, 270])).toBe(16);
  });

  it("maps levels to ten difficulty bands", () => {
    expect(difficultyFor(1)).toBe(1);
    expect(difficultyFor(10)).toBe(1);
    expect(difficultyFor(11)).toBe(2);
    expect(difficultyFor(100)).toBe(10);
    expect(difficultyFor(500)).toBe(10);
  });
});
