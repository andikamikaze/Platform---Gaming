import { describe, expect, it } from "vitest";
import {
  GATES,
  STEP_MS,
  VIEW_H,
  VIEW_W,
  buildTrack,
  emptyCheats,
  isLevelSolvable,
  levelProblems,
  makeKarts,
  mulberry32,
  nearest,
  pointAt,
  raceOrder,
  racePosition,
  stepRace,
  trackIndexAt,
  type CircuitLevelData,
  type Kart,
} from "./logic";
import { generateEndless, generateTrackPoints, levelConfig } from "./levels";

const idle = { up: false, down: false, steer: 0 };

function kartAt(prog: number, fin = false, finMs = 0): Kart {
  return {
    x: 0,
    y: 0,
    h: 0,
    sp: 0,
    steer: 0,
    lap: 0,
    gate: 1,
    idx: 0,
    s: 0,
    off: 0,
    prog,
    fin,
    finMs,
    top: 260,
  };
}

describe("track geometry", () => {
  const level = levelConfig(1);
  const track = buildTrack(level.track);

  it("builds a closed racing line with 10 gates", () => {
    expect(track.m).toBe(level.track.pts.length * 26);
    expect(track.L).toBeGreaterThan(800);
    expect(track.gates).toHaveLength(GATES);
    const start = pointAt(track, 0);
    const wrapped = pointAt(track, track.L);
    expect(wrapped.x).toBeCloseTo(start.x, 6);
    expect(wrapped.y).toBeCloseTo(start.y, 6);
  });

  it("wraps arc-length queries around the loop", () => {
    expect(trackIndexAt(track, -5)).toBe(trackIndexAt(track, track.L - 5));
    const a = pointAt(track, -20);
    const b = pointAt(track, track.L - 20);
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.y).toBeCloseTo(b.y, 6);
  });

  it("finds the nearest sample around a hint index", () => {
    const sample = track.pts[100];
    expect(sample).toBeDefined();
    if (!sample) return;
    const found = nearest(track, sample.x, sample.y, 100);
    expect(found.i).toBe(100);
    expect(found.d).toBeLessThan(0.001);
  });

  it("starts the grid behind the start line on the clockwise line", () => {
    const karts = makeKarts(track, level, mulberry32(7));
    expect(karts).toHaveLength(3);
    for (const kart of karts) {
      expect(kart.prog).toBeLessThan(0);
      expect(kart.gate).toBe(1);
    }
  });
});

describe("kart physics", () => {
  it("accelerates a human kart and keeps it inside the world", () => {
    const level = levelConfig(1);
    const track = buildTrack(level.track);
    const karts = makeKarts(track, level, mulberry32(7));
    const kart = karts[0];
    expect(kart).toBeDefined();
    if (!kart) return;
    const cheats = emptyCheats();
    for (let i = 0; i < 120 * 5; i += 1) {
      stepRace(
        { track, laps: level.laps, raceMs: (i + 1) * STEP_MS, cheats, humanIndex: 0 },
        karts,
        { up: true, down: false, steer: 0 },
        STEP_MS / 1000,
      );
    }
    expect(kart.sp).toBeGreaterThan(100);
    expect(kart.x).toBeGreaterThanOrEqual(12);
    expect(kart.x).toBeLessThanOrEqual(VIEW_W - 12);
    expect(kart.y).toBeGreaterThanOrEqual(12);
    expect(kart.y).toBeLessThanOrEqual(VIEW_H - 12);
  });

  it("completes a lap under the autopilot", () => {
    const level = levelConfig(1);
    const track = buildTrack(level.track);
    const karts = makeKarts(track, level, mulberry32(11)).slice(0, 1);
    const cheats = emptyCheats();
    cheats.auto = true;
    let finished = false;
    for (let step = 0; step < 120 * 90 && !finished; step += 1) {
      finished = stepRace(
        { track, laps: 1, raceMs: (step + 1) * STEP_MS, cheats, humanIndex: 0 },
        karts,
        idle,
        STEP_MS / 1000,
      );
    }
    expect(karts[0]?.fin, "autopilot must pass all gates and complete a lap").toBe(true);
  }, 60_000);

  it("orders finishers by time and ranks positions", () => {
    const karts = [kartAt(100), kartAt(300), kartAt(200, true, 5000)];
    expect(raceOrder(karts)).toEqual([2, 1, 0]);
    expect(racePosition(karts, 0)).toBe(3);
    expect(racePosition(karts, 1)).toBe(1);
    expect(racePosition(karts, 2)).toBe(2);
  });
});

describe("level validation", () => {
  it("accepts the legacy levels", () => {
    expect(levelProblems(levelConfig(1))).toEqual([]);
    expect(isLevelSolvable(levelConfig(1))).toBe(true);
  });

  it("rejects malformed level data", () => {
    const base = levelConfig(1);
    const bad: CircuitLevelData = {
      ...base,
      name: "",
      laps: 0,
      targetTime: 0,
      targetPos: 9,
      rivals: [],
      track: { ...base.track, pts: [[10, 10], [20, 20], [30, 30]] },
    };
    const problems = levelProblems(bad);
    expect(problems.length).toBeGreaterThan(4);
    expect(isLevelSolvable(bad)).toBe(false);
  });

  it("rejects target times below the physical minimum", () => {
    const level = levelConfig(1);
    expect(isLevelSolvable({ ...level, targetTime: 0.5 })).toBe(false);
  });

  it("generates deterministic endless tracks", () => {
    expect(generateTrackPoints(1234)).toEqual(generateTrackPoints(1234));
    const first = generateEndless(150);
    const second = generateEndless(150);
    expect(first).toEqual(second);
    expect(levelProblems(first)).toEqual([]);
    expect(isLevelSolvable(first)).toBe(true);
  });
});
