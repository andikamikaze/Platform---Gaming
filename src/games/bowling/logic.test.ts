import { describe, expect, it } from "vitest";
import {
  AIM_LIMIT,
  BowlingSim,
  allPins,
  botPlan,
  clamp,
  currentFrameRolls,
  frameMarks,
  isSplit,
  lcg,
  levelProblems,
  scoreGame,
  suggestRoll,
  tenthAllowed,
  type BowlingLevelData,
  type FrameScore,
} from "./logic";

describe("bowling scoring", () => {
  it("scores a perfect game at 300", () => {
    const game = scoreGame(Array.from({ length: 12 }, () => 10));
    expect(game.total).toBe(300);
    expect(game.complete).toBe(true);
    expect(game.frames).toHaveLength(10);
    expect(game.frames[9]?.cum).toBe(300);
  });

  it("scores ten spares at 150", () => {
    const rolls = Array.from({ length: 21 }, () => 5);
    expect(scoreGame(rolls).total).toBe(150);
  });

  it("scores open frames without bonuses", () => {
    const rolls = Array.from({ length: 20 }, (_, index) => (index % 2 === 0 ? 3 : 4));
    expect(scoreGame(rolls).total).toBe(70);
  });

  it("keeps cumulative scores pending until bonuses are known", () => {
    const game = scoreGame([10]);
    expect(game.total).toBe(0);
    expect(game.complete).toBe(false);
    expect(game.frames[0]?.cum).toBeNull();
    expect(game.frames[9]?.rolls).toEqual([]);
  });

  it("scores a strike followed by an open frame", () => {
    const game = scoreGame([10, 3, 4]);
    expect(game.frames[0]?.cum).toBe(17);
    expect(game.frames[1]?.cum).toBe(24);
  });
});

describe("bowling frame helpers", () => {
  it("marks strikes, spares and misses", () => {
    expect(frameMarks({ rolls: [10], cum: null })).toEqual([{ t: "X", c: "x" }]);
    expect(frameMarks({ rolls: [7, 3], cum: null })).toEqual([
      { t: "7", c: "num" },
      { t: "/", c: "sp" },
    ]);
    expect(frameMarks({ rolls: [0, 4], cum: 4 })).toEqual([
      { t: "\u2013", c: "miss" },
      { t: "4", c: "num" },
    ]);
    const tenth: FrameScore = { rolls: [10, 10, 10], cum: 300, tenth: true };
    expect(frameMarks(tenth).map((mark) => mark.t)).toEqual(["X", "X", "X"]);
  });

  it("slices the rolls belonging to the current frame", () => {
    expect(currentFrameRolls([10, 7, 3, 5], 0)).toEqual([10, 7, 3, 5]);
    expect(currentFrameRolls([10, 7, 3, 5], 1)).toEqual([7, 3, 5]);
    expect(currentFrameRolls([4, 5, 7, 3, 5], 2)).toEqual([5]);
    expect(currentFrameRolls([10, 4, 5, 7, 3, 5], 2)).toEqual([7, 3, 5]);
  });

  it("allows a third roll in the tenth after a strike or spare", () => {
    expect(tenthAllowed([10])).toBe(3);
    expect(tenthAllowed([7, 3])).toBe(3);
    expect(tenthAllowed([7, 2])).toBe(2);
  });

  it("detects splits but not the head pin", () => {
    expect(isSplit([1, 2])).toBe(false);
    expect(isSplit([6, 9])).toBe(true);
    expect(isSplit([0, 1])).toBe(false);
    expect(isSplit([1])).toBe(false);
  });
});

describe("bowling simulation", () => {
  const run = (sim: BowlingSim, max = 900): BowlingSim => {
    let steps = 0;
    while (!sim.done && steps < max) {
      sim.step();
      steps += 1;
    }
    return sim;
  };

  it("is deterministic for the same seed and inputs", () => {
    const params = { x0: 0, hook: 0, power: 0.85, seed: 1234 };
    const first = run(new BowlingSim(params, allPins(), false, null));
    const second = run(new BowlingSim(params, allPins(), false, null));
    expect(first.knocked()).toEqual(second.knocked());
    expect(first.time).toBe(second.time);
    expect(first.downCount).toBe(second.downCount);
  });

  it("knocks the whole rack with the auto-strike cheat", () => {
    const sim = run(new BowlingSim({ x0: 0, hook: 0, power: 0.85, seed: 7 }, allPins(), true, null));
    expect(sim.knocked()).toEqual(allPins());
  });

  it("sends a steered ball into the gutter", () => {
    const sim = new BowlingSim(
      { x0: 60, hook: 0, power: 0.9, seed: 3, steerEvents: [{ step: 0, v: 1 }] },
      allPins(),
      false,
      null,
    );
    run(sim, 400);
    expect(sim.ball.gutter).toBe(true);
  });

  it("hooks back toward the pocket with the dry backend bite", () => {
    const straight = run(new BowlingSim({ x0: 0, hook: 0, power: 0.9, seed: 9 }, allPins(), false, null));
    const hooked = run(new BowlingSim({ x0: 0, hook: 1, power: 0.9, seed: 9 }, allPins(), false, null));
    expect(hooked.ball.x).toBeGreaterThan(straight.ball.x + 1);
  });
});

describe("bowling bot", () => {
  const ai = { skill: 0.6, errX: 14, errP: 0.1, hook: 0.22 };

  it("returns clamped, deterministic plans for a seeded RNG", () => {
    const first = botPlan(allPins(), ai, false, lcg(42));
    const second = botPlan(allPins(), ai, false, lcg(42));
    expect(first).toEqual(second);
    expect(Math.abs(first.x0)).toBeLessThanOrEqual(AIM_LIMIT);
    expect(first.power).toBeGreaterThanOrEqual(0.18);
    expect(first.power).toBeLessThanOrEqual(0.99);
    expect([-1, 0, 1]).toContain(first.hook);
  });

  it("aims at the spare centroid when pins are left", () => {
    const plan = botPlan([6, 9], { ...ai, skill: 0.9, errX: 0 }, false, lcg(5));
    expect(plan.x0).toBeCloseTo(0);
  });

  it("suggests a hint line that actually knocks pins", () => {
    const hint = suggestRoll(allPins(), null);
    const sim = new BowlingSim({ ...hint, seed: 4242 }, allPins(), false, null);
    let steps = 0;
    while (!sim.done && steps < 900) {
      sim.step();
      steps += 1;
    }
    expect(sim.knocked().length).toBeGreaterThan(0);
    expect(clamp(hint.power, 0, 1)).toBe(hint.power);
  });
});

describe("bowling level validation", () => {
  const validLevel = (): BowlingLevelData => ({
    name: "Test lane",
    target: 80,
    ai: { skill: 0.4, errX: 20, errP: 0.15, hook: 0.1 },
    arena: { oil: 1, bite: 1 },
  });

  it("accepts a well-formed level", () => {
    expect(levelProblems(validLevel())).toEqual([]);
  });

  it("rejects an impossible target and out-of-range tuning", () => {
    const level = validLevel();
    level.target = 301;
    level.ai = { skill: 1.4, errX: -2, errP: 2, hook: -1 };
    level.arena = { oil: 0, bite: 3 };
    const problems = levelProblems(level);
    expect(problems.length).toBeGreaterThanOrEqual(6);
    expect(problems.some((problem) => problem.includes("Target"))).toBe(true);
    expect(problems.some((problem) => problem.includes("oil"))).toBe(true);
  });
});
