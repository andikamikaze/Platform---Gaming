import { describe, expect, it } from "vitest";
import {
  BASE_SPEED,
  CAMPAIGN_TOTAL,
  type FlightLevelDef,
  MAX_LEVEL,
  OBS_SIZE,
  PLANE_MAX_Y,
  PLANE_MIN_Y,
  PLANE_X,
  botInput,
  clampNum,
  createRandom,
  fmtDist,
  levelProblems,
  makeRunState,
  naturalTimeSec,
  planeHits,
  simulateLevel,
  speedAt,
  stepWorld,
  validateLevel,
  windAt,
} from "./logic";
import { LEVELS } from "./levels";

const TEST_LEVEL: FlightLevelDef = {
  id: 1,
  name: "Test",
  target: { distance: 1200 },
  timeLimitSec: 30,
  traffic: 1,
  speedMul: 1,
  mods: { bird: 0.5, gap: 180, wind: 0, gust: 0 },
  note: "",
};

function runFrame(state: ReturnType<typeof makeRunState>, def: FlightLevelDef, rng = createRandom(7), input = {}): void {
  stepWorld(state, def, 1, rng, input);
}

describe("flight-simulator pure rules", () => {
  it("clamps numbers like the legacy clampNum", () => {
    expect(clampNum(25, 0, 10)).toBe(10);
    expect(clampNum(-5, 0, 10)).toBe(0);
    expect(clampNum(Number.NaN, 40, 460)).toBe(40);
    expect(clampNum(Number.POSITIVE_INFINITY, 40, 460)).toBe(460);
    expect(clampNum(Number.NEGATIVE_INFINITY, 40, 460)).toBe(40);
  });

  it("produces the same mulberry32 sequence for the same seed", () => {
    const a = createRandom(42);
    const b = createRandom(42);
    expect([a(), a(), a(), a()]).toEqual([b(), b(), b(), b()]);
    expect(createRandom(1)()).not.toBe(createRandom(2)());
  });

  it("scales scroll speed with distance and the level multiplier", () => {
    expect(speedAt(TEST_LEVEL, 0)).toBe(BASE_SPEED);
    expect(speedAt(TEST_LEVEL, 1000)).toBe(BASE_SPEED + 1);
    expect(speedAt(TEST_LEVEL, 2500)).toBe(BASE_SPEED + 2);
    const faster: FlightLevelDef = { ...TEST_LEVEL, speedMul: 1.2 };
    expect(speedAt(faster, 1000)).toBeCloseTo((BASE_SPEED + 1) * 1.2);
  });

  it("computes natural time and formats distances", () => {
    expect(naturalTimeSec(0)).toBe(0);
    expect(naturalTimeSec(5000)).toBeGreaterThan(0);
    expect(naturalTimeSec(5000)).toBeLessThan(naturalTimeSec(10000));
    expect(fmtDist(999)).toBe("999 m");
    expect(fmtDist(1000)).toBe("1 km");
    expect(fmtDist(5200)).toBe("5.2 km");
    expect(fmtDist(Number.POSITIVE_INFINITY)).toBe("\u221e");
  });

  it("combines constant wind with a sinusoidal gust", () => {
    expect(windAt(TEST_LEVEL, 0)).toBe(0);
    const windy: FlightLevelDef = { ...TEST_LEVEL, mods: { ...TEST_LEVEL.mods, wind: 0.5, gust: 0.2 } };
    expect(windAt(windy, 0)).toBeCloseTo(0.5);
    expect(windAt(windy, 1)).not.toBeCloseTo(windAt(windy, 0));
    expect(Math.abs(windAt(windy, 0) - windAt(windy, Math.PI / 4.4))).toBeGreaterThan(0.1);
  });

  it("creates the legacy run state", () => {
    const state = makeRunState(TEST_LEVEL);
    expect(state.planeY).toBe(270);
    expect(state.planeVelY).toBe(0);
    expect(state.obstacles).toEqual([]);
    expect(state.speed).toBe(BASE_SPEED);
    expect(state.elapsed).toBe(0);
    expect(state.gameOver).toBe(false);
  });

  it("detects plane/obstacle overlap including the swept span", () => {
    const state = makeRunState(TEST_LEVEL);
    state.planeY = 100;
    const overlapping = { x: PLANE_X - 10, y: 90, width: OBS_SIZE, height: OBS_SIZE, type: "cloud" as const };
    expect(planeHits(state, overlapping, overlapping.x)).toBe(true);

    const farAway = { x: 700, y: 90, width: OBS_SIZE, height: OBS_SIZE, type: "cloud" as const };
    expect(planeHits(state, farAway, farAway.x)).toBe(false);

    /* At the current position the obstacle is behind the plane, but the swept span catches it. */
    const swept = { x: 90, y: 90, width: OBS_SIZE, height: OBS_SIZE, type: "cloud" as const };
    expect(planeHits(state, swept, 140)).toBe(true);
    expect(planeHits(state, swept, 90)).toBe(false);
  });

  it("moves the plane up and down and clamps to the arena", () => {
    const open: FlightLevelDef = {
      ...TEST_LEVEL,
      target: { distance: Number.POSITIVE_INFINITY },
      timeLimitSec: Number.POSITIVE_INFINITY,
    };
    const state = makeRunState(open);
    /* A stream that never spawns keeps the clamp test free of collisions. */
    const quiet = (): number => 1;
    runFrame(state, open, quiet, { up: true });
    expect(state.planeY).toBe(270 - 6);
    runFrame(state, open, quiet, { down: true });
    expect(state.planeY).toBe(270);

    for (let i = 0; i < 200; i += 1) runFrame(state, open, quiet, { up: true });
    expect(state.planeY).toBe(PLANE_MIN_Y);
    for (let i = 0; i < 400; i += 1) runFrame(state, open, quiet, { down: true });
    expect(state.planeY).toBe(PLANE_MAX_Y);
  });

  it("advances distance, score, speed and elapsed time", () => {
    const state = makeRunState(TEST_LEVEL);
    const rng = createRandom(5);
    runFrame(state, TEST_LEVEL, rng);
    expect(state.distance).toBe(BASE_SPEED);
    expect(state.score).toBe(0);
    expect(state.elapsed).toBeCloseTo(1 / 60);

    for (let i = 0; i < 300; i += 1) runFrame(state, TEST_LEVEL, rng);
    expect(state.distance).toBeGreaterThan(1000);
    expect(state.speed).toBeGreaterThan(BASE_SPEED);
    expect(state.score).toBe(Math.floor(state.distance / 10));
  });

  it("applies wind push when there is no input", () => {
    const windy: FlightLevelDef = { ...TEST_LEVEL, mods: { ...TEST_LEVEL.mods, wind: 1 } };
    const state = makeRunState(windy);
    runFrame(state, windy, createRandom(1));
    expect(state.planeY).toBeGreaterThan(270);
  });

  it("keeps spawns inside the arena with a flyable vertical gap", () => {
    const state = makeRunState(TEST_LEVEL);
    const rng = createRandom(99);
    for (let i = 0; i < 1200; i += 1) runFrame(state, TEST_LEVEL, rng);
    expect(state.obstacles.length).toBeGreaterThan(0);
    for (const obs of state.obstacles) {
      expect(obs.y).toBeGreaterThanOrEqual(PLANE_MIN_Y);
      expect(obs.y).toBeLessThanOrEqual(PLANE_MAX_Y - OBS_SIZE);
      expect(["bird", "cloud"]).toContain(obs.type);
    }
    /* Horizontal separation keeps two spawns from forming a wall. */
    for (let i = 1; i < state.obstacles.length; i += 1) {
      const previous = state.obstacles[i - 1];
      const current = state.obstacles[i];
      if (!previous || !current) continue;
      expect(current.x - previous.x).toBeGreaterThanOrEqual(70);
    }
  });

  it("is deterministic for the same seed and inputs", () => {
    const run = (): ReturnType<typeof makeRunState> => {
      const state = makeRunState(TEST_LEVEL);
      const rng = createRandom(1234);
      for (let i = 0; i < 600; i += 1) runFrame(state, TEST_LEVEL, rng, i % 2 ? { up: true } : {});
      return state;
    };
    const a = run();
    const b = run();
    expect(a.planeY).toBe(b.planeY);
    expect(a.distance).toBe(b.distance);
    expect(a.obstacles.map((obs) => [obs.x, obs.y, obs.type])).toEqual(b.obstacles.map((obs) => [obs.x, obs.y, obs.type]));
  });

  it("ends the run on a collision", () => {
    const state = makeRunState(TEST_LEVEL);
    state.planeY = 200;
    state.obstacles.push({ x: PLANE_X - 10, y: 190, width: OBS_SIZE, height: OBS_SIZE, type: "cloud" });
    runFrame(state, TEST_LEVEL, createRandom(2));
    expect(state.gameOver).toBe(true);
    expect(state.failReason).toContain("obstacle");
  });

  it("ends the run when the time limit expires", () => {
    const timed: FlightLevelDef = { ...TEST_LEVEL, target: { distance: Number.POSITIVE_INFINITY }, timeLimitSec: 1 };
    const state = makeRunState(timed);
    const rng = createRandom(2);
    for (let i = 0; i < 61; i += 1) runFrame(state, timed, rng);
    expect(state.gameOver).toBe(true);
    expect(state.cleared).toBe(false);
    expect(state.failReason).toBe("Time is up");
  });

  it("clears the level when the target distance is reached", () => {
    const state = makeRunState(TEST_LEVEL);
    const rng = createRandom(7);
    let guard = 0;
    while (!state.gameOver && guard < 4000) {
      stepWorld(state, TEST_LEVEL, 1, rng, botInput(state, TEST_LEVEL));
      guard += 1;
    }
    expect(state.cleared).toBe(true);
    expect(state.distance).toBeGreaterThanOrEqual(TEST_LEVEL.target.distance);
  });

  it("steers the reference bot toward the nearest safe gap", () => {
    const state = makeRunState(TEST_LEVEL);
    state.planeY = 100;
    state.obstacles.push({ x: PLANE_X + 30, y: 0, width: OBS_SIZE, height: OBS_SIZE, type: "cloud" });
    expect(botInput(state, TEST_LEVEL)).toEqual({ down: true });

    state.planeY = 400;
    expect(botInput(state, TEST_LEVEL)).toEqual({ up: true });
  });

  it("simulates and validates a level deterministically", () => {
    const first = simulateLevel(TEST_LEVEL, 12345);
    const second = simulateLevel(TEST_LEVEL, 12345);
    expect(first).toEqual(second);
    expect(first.cleared).toBe(true);

    const report = validateLevel(TEST_LEVEL);
    expect(report.ok, `${report.cleared}/${report.seeds} max ${report.maxTime}s`).toBe(true);
    expect(report.cleared).toBe(report.seeds);
  });

  it("accepts the whole legacy level table structurally", () => {
    expect(LEVELS).toHaveLength(CAMPAIGN_TOTAL);
    for (const def of LEVELS) expect(levelProblems(def), `level ${def.id}`).toEqual([]);
  });

  it("rejects malformed level definitions", () => {
    const broken: FlightLevelDef = {
      ...TEST_LEVEL,
      id: -1,
      name: "",
      target: { distance: 10 },
      timeLimitSec: 1,
      traffic: 0,
      speedMul: 9,
      mods: { bird: 3, gap: 1, wind: 9, gust: 9 },
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
    const clamped: FlightLevelDef = { ...TEST_LEVEL, target: { distance: MAX_LEVEL * 1000 } };
    expect(levelProblems(clamped).length).toBeGreaterThan(0);
  });
});
