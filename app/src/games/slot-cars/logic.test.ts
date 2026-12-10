import { describe, expect, it } from "vitest";
import {
  type SlotCarsLevelData,
  TRACK_TEMPLATES,
  autoGas,
  brakeDistance,
  buildTrackPath,
  levelProblems,
  lookahead,
  makeCar,
  mulberry32,
  nextCurve,
  pointAt,
  simulateLevel,
  stepCar,
  trackQuality,
} from "./logic";

describe("slot-cars track geometry", () => {
  it("builds closed loops from the legacy templates", () => {
    const segments = TRACK_TEMPLATES.oval();
    const track = buildTrackPath({ segments });
    expect(track.closed).toBe(true);
    expect(track.L).toBeGreaterThan(0);
    expect(track.m).toBeGreaterThan(0);
    expect(track.spans).toHaveLength(segments.length);
    expect(trackQuality({ segments }).closed).toBe(true);
  });

  it("wraps arc-length lookups around the loop", () => {
    const track = buildTrackPath({ segments: TRACK_TEMPLATES.oval() });
    const a = pointAt(track, 10);
    const b = pointAt(track, 10 + track.L);
    expect(b.x).toBeCloseTo(a.x, 6);
    expect(b.y).toBeCloseTo(a.y, 6);
  });

  it("finds the next curve, its safe speed and the lookahead limit", () => {
    const track = buildTrackPath({
      segments: [
        { type: "straight", len: 200, safeSpeed: 250 },
        { type: "curve", len: 50, safeSpeed: 120, radius: 40, dir: 1 },
        { type: "straight", len: 200, safeSpeed: 250 },
        { type: "curve", len: 50, safeSpeed: 90, radius: 40, dir: 1 },
      ],
    });
    const curve = nextCurve(track, 0);
    expect(curve).not.toBeNull();
    expect(curve?.safeSpeed).toBe(120);
    expect(curve?.dist).toBeCloseTo(track.spans[1]?.startS ?? 0, 5);
    expect(lookahead(track, 0, track.L).limit).toBe(90);
    expect(brakeDistance(250, 100)).toBeGreaterThan(0);
  });
});

describe("slot-cars car physics", () => {
  it("accelerates on gas, coasts off it and caps inside a curve", () => {
    const track = buildTrackPath({ segments: TRACK_TEMPLATES.oval() });
    const car = makeCar(0, { top: 250 });
    stepCar(car, track, 0.1, true, {});
    expect(car.speed).toBeCloseTo(15, 5);
    stepCar(car, track, 0.1, false, {});
    expect(car.speed).toBeCloseTo(3.2, 5);

    const curve = track.spans.find((span) => span.type === "curve");
    expect(curve).toBeDefined();
    if (!curve) return;
    car.spanIdx = curve.index;
    car.s = curve.startS + 1;
    car.speed = 250;
    stepCar(car, track, 0.01, true, {});
    expect(car.speed).toBeLessThanOrEqual(curve.safeSpeed);
  });

  it("deslots when entering a curve too fast and freezes during the crash", () => {
    const track = buildTrackPath({
      segments: [
        { type: "straight", len: 300, safeSpeed: 250 },
        { type: "curve", len: 60, safeSpeed: 100, radius: 40, dir: 1 },
      ],
    });
    const car = makeCar(0, { top: 250 });
    car.spanIdx = 0;
    car.s = (track.spans[0]?.endS ?? 100) - 1;
    car.speed = 240;
    let crashed = false;
    stepCar(car, track, 0.05, true, {
      shouldCrash: (candidate, span) => candidate.speed > span.safeSpeed,
      onCrash: () => {
        crashed = true;
      },
    });
    expect(crashed).toBe(true);
    expect(car.crashes).toBe(1);
    expect(car.crashMs).toBe(2000);
    const frozenAt = car.s;
    stepCar(car, track, 0.5, true, {});
    expect(car.s).toBe(frozenAt);
    expect(car.speed).toBe(0);
  });

  it("feeds gas on a straight and lifts for a tight curve", () => {
    const track = buildTrackPath({
      segments: [
        { type: "straight", len: 600, safeSpeed: 250 },
        { type: "curve", len: 80, safeSpeed: 80, radius: 40, dir: 1 },
      ],
    });
    const curveStart = track.spans[1]?.startS ?? 0;
    const car = makeCar(0);
    car.spanIdx = 0;
    car.s = Math.max(0, curveStart - 100);
    car.speed = 240;
    expect(autoGas(car, track)).toBe(false);
    car.speed = 30;
    expect(autoGas(car, track)).toBe(true);
  });
});

describe("slot-cars determinism and level data", () => {
  it("seeds the RNG deterministically", () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("simulates the reference race deterministically", () => {
    const level: SlotCarsLevelData = {
      id: 1,
      name: "Test oval",
      track: { segments: TRACK_TEMPLATES.oval() },
      laps: 2,
      bots: { count: 3, skill: 0.8, deslotRate: 0.1 },
      target: { position: 3, timeSec: 90 },
    };
    const first = simulateLevel(level, { seed: 7 });
    const second = simulateLevel(level, { seed: 7 });
    expect(first).toEqual(second);
    expect(first.finished).toBe(true);
    expect(first.position).toBeGreaterThanOrEqual(1);
    expect(first.position).toBeLessThanOrEqual(4);
    expect(levelProblems(level)).toEqual([]);
  });

  it("flags broken level data and open tracks", () => {
    const broken: SlotCarsLevelData = {
      id: 0,
      name: "",
      track: { segments: [] },
      laps: 0,
      bots: { count: 0, skill: 2, deslotRate: 1 },
      target: { position: 0, timeSec: 0 },
    };
    expect(levelProblems(broken).length).toBeGreaterThan(3);

    const open: SlotCarsLevelData = {
      id: 1,
      name: "Open",
      track: { segments: [{ type: "straight", len: 100, safeSpeed: 250 }] },
      laps: 1,
      bots: { count: 1, skill: 0.8, deslotRate: 0.1 },
      target: { position: 1, timeSec: 10 },
    };
    expect(levelProblems(open).some((problem) => problem.includes("close"))).toBe(true);
  });
});
