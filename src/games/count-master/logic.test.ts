import { describe, expect, it } from "vitest";
import {
  type CountMasterLevel,
  type Course,
  MAX_CAP,
  START_CROWD,
  TRACK_W,
  applyOp,
  applyRunCheat,
  bestRun,
  bestWeapon,
  courseFromLevel,
  createRun,
  endlessLevel,
  isGoodOp,
  levelProblems,
  makeCourse,
  rng,
  stepRun,
} from "./logic";
import { levelConfig } from "./levels";

function testCourse(overrides: Partial<Course> = {}): Course {
  return {
    gates: [],
    obstacles: [],
    enemies: [],
    boss: 50,
    bossType: "shadow",
    len: 1000,
    start: START_CROWD,
    ...overrides,
  };
}

function startRun(course: Course, level = 1) {
  const run = createRun(level, course, { start: START_CROWD, speed: 1, time: 120 });
  run.phase = "running";
  return run;
}

describe("count-master gate math", () => {
  it("applies add, subtract, multiply and divide ops with caps", () => {
    expect(applyOp(10, "+6")).toBe(16);
    expect(applyOp(10, "x2")).toBe(20);
    expect(applyOp(9, "/2")).toBe(4);
    expect(applyOp(10, "-50")).toBe(0);
    expect(applyOp(200, "x2")).toBe(MAX_CAP);
  });

  it("marks growth ops as good and shrink ops as bad", () => {
    expect(isGoodOp("+5")).toBe(true);
    expect(isGoodOp("x2")).toBe(true);
    expect(isGoodOp("-5")).toBe(false);
    expect(isGoodOp("/2")).toBe(false);
  });

  it("computes the best possible run through a course", () => {
    const course = testCourse({
      gates: [
        { d: 10, left: "+10", right: "-5", weapon: null },
        { d: 20, left: "x2", right: "+1", weapon: null },
      ],
      enemies: [{ d: 30, n: 5, type: "melee" }],
    });
    // 10 -> max(20, 5) = 20 -> max(40, 21) = 40 -> fight 5 = 35
    expect(bestRun(course)).toBe(35);
  });

  it("uses a deterministic seeded RNG", () => {
    const a = rng(42);
    const b = rng(42);
    for (let index = 0; index < 20; index += 1) expect(a()).toBe(b());
  });
});

describe("count-master courses", () => {
  it("expands a campaign row deterministically with sorted entities", () => {
    const level = levelConfig(3);
    const first = courseFromLevel(level, 3);
    const second = courseFromLevel(level, 3);
    expect(first).toEqual(second);
    expect(first.gates.length).toBe(level.gates.length);
    expect(first.obstacles).toHaveLength(level.obstacles.length);
    for (let index = 1; index < first.gates.length; index += 1) {
      expect(first.gates[index]?.d ?? 0).toBeGreaterThan(first.gates[index - 1]?.d ?? 0);
    }
    for (const obstacle of first.obstacles) {
      expect(obstacle.x).toBeGreaterThanOrEqual(26);
      expect(obstacle.x).toBeLessThanOrEqual(TRACK_W - 26);
    }
  });

  it("alternates which side holds the better gate", () => {
    for (const levelIndex of [1, 2, 7]) {
      const course = courseFromLevel(levelConfig(levelIndex), levelIndex);
      let previous: boolean | null = null;
      for (const gate of course.gates) {
        const goodOnLeft = isGoodOp(gate.left);
        const goodOnRight = isGoodOp(gate.right);
        if (goodOnLeft !== goodOnRight) {
          if (previous !== null) expect(goodOnLeft).toBe(!previous);
          previous = goodOnLeft;
        }
      }
    }
  });

  it("generates the same endless course for the same seed and keeps it fair", () => {
    const first = makeCourse(rng(7), 5);
    const second = makeCourse(rng(7), 5);
    expect(first).toEqual(second);
    expect(first.gates.length).toBeGreaterThanOrEqual(8);
    expect(bestRun(first)).toBeGreaterThan(first.boss);
    for (const gate of first.gates) {
      expect(isGoodOp(gate.left) || isGoodOp(gate.right)).toBe(true);
    }
  });

  it("builds deterministic endless level data", () => {
    const first = endlessLevel(101);
    const second = endlessLevel(101);
    expect(first).toEqual(second);
    expect(first.course).toBeDefined();
    if (!first.course) throw new Error("expected a generated course");
    expect(bestRun(first.course)).toBeGreaterThan(first.course.boss);
    expect(first.mods.time).toBeGreaterThanOrEqual(75);
  });

  it("rejects malformed level data", () => {
    const broken: CountMasterLevel = { ...levelConfig(1), gates: ["oops|-2"] };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
  });
});

describe("count-master runner", () => {
  it("waits for the countdown before moving", () => {
    const run = createRun(1, testCourse(), { start: START_CROWD, speed: 1, time: 120 });
    stepRun(run, 1);
    expect(run.phase).toBe("count");
    stepRun(run, 2.1);
    expect(run.phase).toBe("running");
  });

  it("applies the chosen side of a gate", () => {
    const course = testCourse({
      gates: [{ d: 0, left: "+5", right: "-5", weapon: null }],
    });
    const good = startRun(course);
    good.runner.x = 10;
    stepRun(good, 0.01);
    expect(good.runner.n).toBe(15);
    expect(good.events.some((event) => event.type === "gate" && event.good)).toBe(true);

    const bad = startRun(course);
    bad.runner.x = TRACK_W - 10;
    stepRun(bad, 0.01);
    expect(bad.runner.n).toBe(5);
  });

  it("drops weapons from good gates", () => {
    const run = startRun(
      testCourse({ gates: [{ d: 0, left: "x2", right: "-1", weapon: "sword" }] }),
    );
    run.runner.x = 10;
    stepRun(run, 0.01);
    expect(run.runner.n).toBe(20);
    expect(run.runner.weapons.sword).toBe(4);
    expect(bestWeapon(run.runner)).toBe("sword");
  });

  it("loses a fifth of the crowd to a trap hit and nothing when far", () => {
    const course = testCourse({ obstacles: [{ d: 0, x: 100, type: "hammer" }] });
    const hit = startRun(course);
    hit.runner.x = 100;
    stepRun(hit, 0.01);
    expect(hit.runner.n).toBe(8);

    const safe = startRun(course);
    safe.runner.x = 300;
    stepRun(safe, 0.01);
    expect(safe.runner.n).toBe(10);
  });

  it("fights enemy squads with weapon bonuses", () => {
    const course = testCourse({ enemies: [{ d: 0, n: 5, type: "melee" }] });
    const plain = startRun(course);
    stepRun(plain, 0.01);
    expect(plain.runner.n).toBe(5);
    expect(plain.runner.alive).toBe(true);

    const armed = startRun(course);
    armed.runner.weapons.magic = 1;
    stepRun(armed, 0.01);
    expect(armed.runner.n).toBe(8); // 10 + floor(10 * 0.3) - 5
  });

  it("ends the run when an enemy squad overruns the crowd", () => {
    const run = startRun(testCourse({ enemies: [{ d: 0, n: 40, type: "armored" }] }));
    stepRun(run, 0.01);
    expect(run.runner.alive).toBe(false);
    expect(run.runner.reason).toContain("overran");
  });

  it("wins only when the crowd beats the boss", () => {
    const win = startRun(testCourse({ len: 0, boss: 5 }));
    stepRun(win, 0.01);
    expect(win.runner.finished).toBe(true);
    expect(win.phase).toBe("done");
    expect(win.winner).toBe(true);

    const lose = startRun(testCourse({ len: 0, boss: 30 }));
    stepRun(lose, 0.01);
    expect(lose.runner.finished).toBe(false);
    expect(lose.phase).toBe("done");
    expect(lose.winner).toBe(false);
    expect(lose.runner.reason).toContain("boss");
  });

  it("lets an invincible run beat any boss", () => {
    const run = startRun(testCourse({ len: 0, boss: 200 }));
    run.inv = true;
    stepRun(run, 0.01);
    expect(run.winner).toBe(true);
  });

  it("ends the run on the level timer", () => {
    const run = createRun(1, testCourse(), { start: START_CROWD, speed: 1, time: 0.01 });
    run.phase = "running";
    stepRun(run, 0.05);
    expect(run.runner.alive).toBe(false);
    expect(run.runner.reason).toBe("Time up");
    expect(run.winner).toBe(false);
  });
});

describe("count-master cheats", () => {
  it("adds, doubles and arms the crowd", () => {
    const run = startRun(testCourse());
    expect(applyRunCheat(run, "plus")).toBe(true);
    expect(run.runner.n).toBe(35);
    expect(run.cheated).toBe(true);
    expect(applyRunCheat(run, "double")).toBe(true);
    expect(run.runner.n).toBe(70);
    expect(applyRunCheat(run, "weapon")).toBe(true);
    expect(run.runner.weapons.sword).toBe(10);
  });

  it("toggles invincible and slow motion", () => {
    const run = startRun(testCourse());
    applyRunCheat(run, "inv");
    expect(run.inv).toBe(true);
    applyRunCheat(run, "inv");
    expect(run.inv).toBe(false);
    applyRunCheat(run, "slow");
    expect(run.slow).toBe(true);
  });

  it("skips ahead to the boss and past resolved entities", () => {
    const course = testCourse({
      gates: [
        { d: 100, left: "+1", right: "+1", weapon: null },
        { d: 300, left: "+1", right: "+1", weapon: null },
        { d: 700, left: "+1", right: "+1", weapon: null },
      ],
      len: 1000,
    });
    const run = startRun(course);
    expect(applyRunCheat(run, "skip")).toBe(true);
    expect(run.runner.dist).toBe(620);
    expect(run.runner.gateIdx).toBe(2);
  });
});
