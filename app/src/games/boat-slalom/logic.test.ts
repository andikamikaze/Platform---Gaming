import { describe, expect, it } from "vitest";
import {
  BOAT_HALF,
  HALF_W,
  SEG,
  Z0,
  buildCourse,
  centerAt,
  clampBank,
  judgeGate,
  levelProblems,
  makeCourse,
  mulberry32,
  simulateRun,
  steer,
} from "./logic";
import { boatSlalomCampaign, generateEndlessLevel, levelConfig } from "./levels";

const level = (index: number) => levelConfig(index);

describe("boat-slalom seeded RNG", () => {
  it("is deterministic and stays in [0, 1)", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let i = 0; i < 20; i += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("boat-slalom course", () => {
  it("builds the same course for the same level", () => {
    const first = buildCourse(level(7));
    const second = buildCourse(level(7));
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.gates).toHaveLength(level(7).gateCount);
  });

  it("keeps every gate inside the river banks", () => {
    for (const index of [1, 25, 50, 75, 100]) {
      const course = buildCourse(level(index));
      for (const gate of course.gates) {
        const cz = centerAt(course, gate.z);
        expect(gate.cx - gate.gap / 2).toBeGreaterThanOrEqual(cz - HALF_W);
        expect(gate.cx + gate.gap / 2).toBeLessThanOrEqual(cz + HALF_W);
        expect(gate.gap).toBeGreaterThan(0);
      }
    }
  });

  it("interpolates the centreline inside the river bounds", () => {
    const course = buildCourse(level(3));
    for (let z = Z0; z < 4000; z += SEG / 3) {
      const center = centerAt(course, z);
      expect(center).toBeGreaterThanOrEqual(145);
      expect(center).toBeLessThanOrEqual(315);
    }
  });
});

describe("boat-slalom rules", () => {
  it("judges a gate as pass, hit or miss", () => {
    const gate = { z: 0, cx: 230, gap: 120 };
    expect(judgeGate(gate, 230, BOAT_HALF)).toBe("pass");
    expect(judgeGate(gate, 230 + 46, BOAT_HALF)).toBe("pass");
    expect(judgeGate(gate, 230 + 60, BOAT_HALF)).toBe("hit");
    expect(judgeGate(gate, 230 + 95, BOAT_HALF)).toBe("miss");
  });

  it("accelerates, damps and caps steering velocity", () => {
    let vx = 0;
    for (let i = 0; i < 120; i += 1) vx = steer(1 / 60, vx, 1);
    expect(vx).toBeGreaterThan(0);
    expect(vx).toBeLessThanOrEqual(240);
    const decayed = steer(1 / 60, 240, 0);
    expect(decayed).toBeLessThan(240);
  });

  it("keeps the boat between the banks", () => {
    const course = buildCourse(level(4));
    const cz = centerAt(course, 1000);
    const [left, leftVx] = clampBank(course, 1000, cz - 999, -50);
    expect(left).toBeCloseTo(cz - HALF_W + BOAT_HALF + 2, 5);
    expect(leftVx).toBe(0);
    const [right, rightVx] = clampBank(course, 1000, cz + 999, 50);
    expect(right).toBeCloseTo(cz + HALF_W - BOAT_HALF - 2, 5);
    expect(rightVx).toBe(0);
  });
});

describe("boat-slalom autopilot", () => {
  it("finishes the generated course without missing a gate", () => {
    const course = makeCourse(level(1));
    const first = simulateRun(course, false);
    const second = simulateRun(course, false);
    expect(first.done).toBe(true);
    expect(first.missed).toBe(0);
    expect(first.path.length).toBeGreaterThan(10);
    expect(second).toEqual(first);
  });

  it("produces a playable course for legacy and endless levels", () => {
    for (const index of [1, 10, 50, 100, 101, 150]) {
      const course = makeCourse(level(index));
      const run = simulateRun(course, false);
      expect(run.done, `level ${index}`).toBe(true);
      expect(run.missed, `level ${index}`).toBe(0);
      expect(course.gates.length).toBeGreaterThanOrEqual(8);
    }
  }, 120_000);

  it("makes the bot finish too, with skill-based error", () => {
    const course = makeCourse(level(12));
    const perfect = simulateRun(course, false);
    const bot = simulateRun(course, level(12).rival.skill);
    expect(bot.done).toBe(true);
    expect(bot.total).toBeGreaterThanOrEqual(perfect.total - 1);
  });
});

describe("boat-slalom level validation", () => {
  it("accepts every legacy level", () => {
    for (const envelope of boatSlalomCampaign.levels) {
      expect(levelProblems(envelope.data), envelope.id).toEqual([]);
    }
  });

  it("rejects broken tunings", () => {
    const base = level(1);
    expect(levelProblems({ ...base, gateCount: 2 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...base, gapMin: 10 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...base, rival: { ...base.rival, skill: 2 } }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...base, speedMult: 9 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...base, name: "  " }).length).toBeGreaterThan(0);
  });

  it("generates deterministic endless tunings", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(levelProblems(first)).toEqual([]);
    expect(generateEndlessLevel(500).speedMult).toBeGreaterThanOrEqual(first.speedMult);
  });
});
