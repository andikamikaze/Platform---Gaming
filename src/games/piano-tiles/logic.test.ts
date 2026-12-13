import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_LEVELS,
  botMissForLevel,
  distAt,
  generateEndlessLevel,
  isLevelSolvable,
  isSolvableChart,
  judge,
  levelProblems,
  makeChart,
  mulberry32,
  normalizeLevel,
  sanitizeSequence,
} from "./logic";
import { levelConfig } from "./levels";

describe("piano-tiles rules", () => {
  it("builds seeded random streams deterministically", () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 6; i += 1) expect(a()).toBe(b());
    expect(mulberry32(8)()).not.toBe(mulberry32(9)());
  });

  it("sanitizes charts like the legacy game", () => {
    expect(sanitizeSequence([0, 0, 0, 0])).toEqual([0, 1, 0, 1]);
    expect(sanitizeSequence([5, -1, 2])).toEqual([1, 3, 2]);
    // More than two wide (0<->3) jumps in a row get flattened.
    expect(sanitizeSequence([0, 3, 0, 3, 0])).toEqual([0, 3, 0, 1, 0]);
  });

  it("makes deterministic charts with no repeated lane", () => {
    const chart = makeChart(1234, 40);
    expect(chart).toEqual(makeChart(1234, 40));
    expect(chart).toHaveLength(40);
    for (let i = 1; i < chart.length; i += 1) expect(chart[i]).not.toBe(chart[i - 1]);
    expect(isSolvableChart(chart, { gap: 200, speedMax: 400, window: { good: 60 } })).toBe(true);
  });

  it("rejects unplayable charts", () => {
    expect(isSolvableChart([], { gap: 200, speedMax: 400 })).toBe(false);
    expect(isSolvableChart([0, 0], { gap: 200, speedMax: 400 })).toBe(false);
    expect(isSolvableChart([0, 3, 0, 3, 0], { gap: 200, speedMax: 400 })).toBe(false);
    // Too fast for the legacy minimum interval / judge window.
    expect(isSolvableChart([0, 1, 2], { gap: 10, speedMax: 500, window: { good: 10 } })).toBe(false);
  });

  it("normalizes legacy level data", () => {
    const level = normalizeLevel(
      {
        sequence: [5, -1, 2.4],
        bpm: 500,
        window: { perfect: 0, good: 0 },
        targetScore: 0,
        gap: 0,
        speed0: 0,
        rate: 0,
        speedMax: 0,
      },
      7,
    );
    expect(level.id).toBe(7);
    expect(level.levelNum).toBe(7);
    expect(level.sequence).toEqual([1, 3, 2]);
    expect(level.song).toBe(3);
    expect(level.bpm).toBe(500);
    expect(level.window).toEqual({ perfect: 24, good: 60 });
    expect(level.targetScore).toBe(240);
    expect(level.gap).toBe(180);
    expect(level.speed0).toBe(220);
    expect(level.rate).toBe(6);
    expect(level.speedMax).toBe(360);
    expect(level.endless).toBe(false);
    expect(level.objective).toEqual({ type: "target-score", target: 240 });

    const empty = normalizeLevel({}, 5);
    expect(empty.sequence).toEqual([]);
    expect(empty.song).toBe(0);
    expect(empty.bpm).toBe(120);
    expect(empty.targetScore).toBe(100);
    expect(empty.speedMax).toBe(360);
  });

  it("keeps the legacy distance curve (pure function of time)", () => {
    const cfg = { speed0: 170, rate: 3, speedMax: 260 };
    expect(distAt(-1, cfg)).toBe(0);
    expect(distAt(0, cfg)).toBe(0);
    expect(distAt(1, cfg)).toBeCloseTo(171.5, 6);
    // Speed caps after 30s: 170*30 + 0.5*3*900 = 6450.
    expect(distAt(30, cfg)).toBeCloseTo(6450, 6);
    expect(distAt(40, cfg)).toBeCloseTo(6450 + 2600, 6);
    expect(distAt(40, cfg)).toBeGreaterThan(distAt(39, cfg));
  });

  it("judges perfect / good / miss like the legacy windows", () => {
    expect(judge(0)).toBe("perfect");
    expect(judge(-24)).toBe("perfect");
    expect(judge(25)).toBe("good");
    expect(judge(-60)).toBe("good");
    expect(judge(61)).toBe("miss");
    expect(judge(30, 1.8)).toBe("perfect");
    expect(judge(100, 1.8)).toBe("good");
    expect(judge(11, 1, { perfect: 10, good: 20 })).toBe("good");
  });

  it("scales the bot miss chance from early to endless levels", () => {
    expect(botMissForLevel(1)).toBeCloseTo(0.16, 6);
    expect(botMissForLevel(71)).toBeCloseTo(0.105, 6);
    expect(botMissForLevel(141)).toBeCloseTo(0.05, 6);
    expect(botMissForLevel(999)).toBeCloseTo(0.05, 6);
  });

  it("generates deterministic endless levels", () => {
    for (const index of [101, 150, 500]) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first).toEqual(second);
      expect(first.endless).toBe(true);
      expect(first.levelNum).toBe(index);
      expect(isLevelSolvable(first), `level ${index}`).toBe(true);
    }
    const first = generateEndlessLevel(101);
    expect(first.song).toBe(64);
    expect(first.bpm).toBe(181);
    expect(first.gap).toBe(150);
    expect(first.speedMax).toBe(522);
    expect(generateEndlessLevel(500).song).toBe(96);
    expect(generateEndlessLevel(101).sequence).not.toEqual(generateEndlessLevel(102).sequence);
  });

  it("reads static levels and falls through to the generator", () => {
    expect(levelConfig(1).levelNum).toBe(1);
    expect(levelConfig(1).endless).toBe(false);
    expect(levelConfig(CAMPAIGN_LEVELS + 1).endless).toBe(true);
  });

  it("reports broken level data", () => {
    const base = levelConfig(1);
    expect(levelProblems(base)).toEqual([]);
    expect(levelProblems({ ...base, sequence: [0, 0], song: 2 }).length).toBeGreaterThan(0);
    expect(
      levelProblems({ ...base, targetScore: 99999, objective: { type: "target-score", target: 99999 } }).length,
    ).toBeGreaterThan(0);
    expect(levelProblems({ ...base, objective: { type: "clear" } }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...base, song: 3 }).length).toBeGreaterThan(0);
    expect(isLevelSolvable(base)).toBe(true);
  });
});
