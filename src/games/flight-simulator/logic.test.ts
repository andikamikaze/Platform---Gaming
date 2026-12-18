import { describe, expect, it } from "vitest";
import {
  BASE_SPEED,
  CAMPAIGN_TOTAL,
  type FlightLevelDef,
  MAX_LEVEL,
  RUNWAY_CENTER_X,
  RUNWAY_WIDTH,
  ROTATE_SPEED,
  STALL_SPEEDS,
  clampNum,
  createRandom,
  cycleFlaps,
  fmtDist,
  landingRunway,
  levelProblems,
  makeRunState,
  naturalTimeSec,
  planeHits,
  simulateLevel,
  speedAt,
  stallSpeedFor,
  stepWorld,
  takeoffRunway,
  toggleGear,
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

const OPEN_LEVEL: FlightLevelDef = {
  ...TEST_LEVEL,
  target: { distance: Number.POSITIVE_INFINITY },
  timeLimitSec: Number.POSITIVE_INFINITY,
};

function runFrame(state: ReturnType<typeof makeRunState>, def: FlightLevelDef, rng = createRandom(7), input = {}): void {
  stepWorld(state, def, 1, rng, input);
}

/** A plane lined up 100 px past the destination threshold, low and slow. */
function onFinal(def: FlightLevelDef, overrides: Partial<ReturnType<typeof makeRunState>> = {}) {
  const state = makeRunState(def);
  const runway = landingRunway(def);
  Object.assign(state, {
    posX: runway.centerX,
    posY: runway.nearY - 120,
    heading: 0,
    onGround: false,
    phase: "approach",
    targetReached: true,
    airspeed: 200,
    altitude: 30,
    verticalSpeed: -120,
    gear: true,
    flaps: 2,
    runway: null,
    ...overrides,
  });
  return state;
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

  it("scales cruise speed with distance and the level multiplier", () => {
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

  it("starts on the takeoff runway, gear down, at zero speed", () => {
    const state = makeRunState(TEST_LEVEL);
    expect(state.onGround).toBe(true);
    expect(state.phase).toBe("takeoff");
    expect(state.airspeed).toBe(0);
    expect(state.altitude).toBe(0);
    expect(state.gear).toBe(true);
    expect(state.posX).toBe(RUNWAY_CENTER_X);
    expect(state.posY).toBe(takeoffRunway().nearY);
    expect(state.gameOver).toBe(false);
  });

  it("accelerates down the runway and lifts off when rotated", () => {
    const state = makeRunState(OPEN_LEVEL);
    const rng = createRandom(3);
    let frames = 0;
    while (state.onGround && frames < 600) {
      runFrame(state, OPEN_LEVEL, rng, { up: state.airspeed >= ROTATE_SPEED });
      frames += 1;
      if (!state.onGround) break;
    }
    expect(state.onGround).toBe(false);
    expect(state.airspeed).toBeGreaterThanOrEqual(ROTATE_SPEED);
    expect(state.altitude).toBeGreaterThan(0);
    expect(state.phase).toBe("cruise");
  });

  it("overruns the runway when the plane never rotates", () => {
    const state = makeRunState(OPEN_LEVEL);
    const rng = createRandom(3);
    for (let i = 0; i < 600 && !state.gameOver; i += 1) runFrame(state, OPEN_LEVEL, rng);
    expect(state.gameOver).toBe(true);
    expect(state.failReason).toContain("runway");
  });

  it("crashes when the plane steers off the runway", () => {
    const state = makeRunState(OPEN_LEVEL);
    const rng = createRandom(3);
    for (let i = 0; i < 200 && !state.gameOver; i += 1) runFrame(state, OPEN_LEVEL, rng, { right: true });
    expect(state.gameOver).toBe(true);
    expect(state.failReason).toContain("runway");
  });

  it("climbs, dives and clamps altitude to the envelope", () => {
    const state = makeRunState(OPEN_LEVEL);
    const rng = createRandom(9);
    state.onGround = false;
    state.airspeed = 300;
    state.altitude = 500;
    for (let i = 0; i < 120; i += 1) runFrame(state, OPEN_LEVEL, rng, { up: true });
    expect(state.altitude).toBeGreaterThan(500);
    for (let i = 0; i < 600; i += 1) runFrame(state, OPEN_LEVEL, rng, { down: true });
    expect(state.altitude).toBe(0);
    expect(state.gameOver).toBe(true);
  });

  it("turns with the bank and drifts with the crosswind", () => {
    const state = makeRunState(OPEN_LEVEL);
    const rng = createRandom(11);
    Object.assign(state, { onGround: false, airspeed: 300, altitude: 800 });
    const heading = state.heading;
    for (let i = 0; i < 30; i += 1) runFrame(state, OPEN_LEVEL, rng, { right: true });
    expect(state.heading).toBeGreaterThan(heading);

    const windy: FlightLevelDef = { ...OPEN_LEVEL, mods: { ...OPEN_LEVEL.mods, wind: 0.5 } };
    const drifting = makeRunState(windy);
    Object.assign(drifting, { onGround: false, airspeed: 300, altitude: 800 });
    const x = drifting.posX;
    for (let i = 0; i < 30; i += 1) runFrame(drifting, windy, rng);
    expect(drifting.posX).toBeGreaterThan(x);
  });

  it("stalls below the stall speed and recovers by diving", () => {
    const state = makeRunState(OPEN_LEVEL);
    const rng = createRandom(13);
    Object.assign(state, { onGround: false, airspeed: 120, altitude: 1200 });
    runFrame(state, OPEN_LEVEL, rng, { up: true });
    expect(state.stall).toBe(true);
    expect(state.verticalSpeed).toBeLessThan(0);
    for (let i = 0; i < 120; i += 1) runFrame(state, OPEN_LEVEL, rng, { down: true });
    expect(state.airspeed).toBeGreaterThan(120);
  });

  it("cycles flaps and lowers the stall speed with them", () => {
    expect(STALL_SPEEDS[0]).toBeGreaterThan(STALL_SPEEDS[1]);
    expect(STALL_SPEEDS[1]).toBeGreaterThan(STALL_SPEEDS[2]);
    expect(stallSpeedFor(2)).toBe(STALL_SPEEDS[2]);
    const state = makeRunState(TEST_LEVEL);
    expect(state.flaps).toBe(0);
    cycleFlaps(state);
    expect(state.flaps).toBe(1);
    cycleFlaps(state);
    expect(state.flaps).toBe(2);
    cycleFlaps(state);
    expect(state.flaps).toBe(0);
  });

  it("toggles the landing gear", () => {
    const state = makeRunState(TEST_LEVEL);
    expect(state.gear).toBe(true);
    toggleGear(state);
    expect(state.gear).toBe(false);
  });

  it("only lets a bird hit at its own altitude", () => {
    const state = makeRunState(TEST_LEVEL);
    state.onGround = false;
    state.altitude = 500;
    const bird = { kind: "bird" as const, x: state.posX, y: state.posY - 10, width: 32, height: 32, altitude: 500, drift: 0 };
    expect(planeHits(state, bird, state.posX, state.posY)).toBe(true);
    const high = { ...bird, altitude: 900 };
    expect(planeHits(state, high, state.posX, state.posY)).toBe(false);
  });

  it("lets a building hit below the roof but not above it", () => {
    const state = makeRunState(TEST_LEVEL);
    state.onGround = false;
    const building = {
      kind: "building" as const,
      x: state.posX,
      y: state.posY - 10,
      width: 80,
      height: 80,
      altitude: 300,
      drift: 0,
    };
    state.altitude = 200;
    expect(planeHits(state, building, state.posX, state.posY)).toBe(true);
    state.altitude = 400;
    expect(planeHits(state, building, state.posX, state.posY)).toBe(false);
  });

  it("lands a lined-up plane on the destination runway", () => {
    const state = onFinal(TEST_LEVEL);
    const rng = createRandom(5);
    for (let i = 0; i < 240 && !state.gameOver; i += 1) {
      stepWorld(state, TEST_LEVEL, 1, rng, { brake: state.onGround });
    }
    expect(state.cleared).toBe(true);
    expect(state.gameOver).toBe(true);
  });

  it("crashes on a hard landing", () => {
    const state = onFinal(TEST_LEVEL, { altitude: 2, verticalSpeed: -900 });
    runFrame(state, TEST_LEVEL, createRandom(5));
    expect(state.gameOver).toBe(true);
    expect(state.failReason).toContain("Hard landing");
  });

  it("crashes on a belly landing", () => {
    const state = onFinal(TEST_LEVEL, { gear: false });
    const rng = createRandom(5);
    for (let i = 0; i < 120 && !state.gameOver; i += 1) stepWorld(state, TEST_LEVEL, 1, rng, {});
    expect(state.gameOver).toBe(true);
    expect(state.failReason).toContain("gear");
  });

  it("crashes into the ground away from a runway", () => {
    const state = onFinal(TEST_LEVEL, { posX: RUNWAY_CENTER_X + RUNWAY_WIDTH, altitude: 1 });
    runFrame(state, TEST_LEVEL, createRandom(5));
    expect(state.gameOver).toBe(true);
    expect(state.failReason).toContain("ground");
  });

  it("ends the run when the time limit expires", () => {
    const timed: FlightLevelDef = { ...TEST_LEVEL, target: { distance: Number.POSITIVE_INFINITY }, timeLimitSec: 1 };
    const state = makeRunState(timed);
    const rng = createRandom(2);
    for (let i = 0; i < 400 && !state.gameOver; i += 1) {
      stepWorld(state, timed, 1, rng, { up: state.airspeed >= ROTATE_SPEED });
    }
    expect(state.gameOver).toBe(true);
    expect(state.cleared).toBe(false);
    expect(state.failReason).toBe("Time is up");
  });

  it("is deterministic for the same seed and inputs", () => {
    const run = (): ReturnType<typeof makeRunState> => {
      const state = makeRunState(TEST_LEVEL);
      const rng = createRandom(1234);
      for (let i = 0; i < 600; i += 1) {
        runFrame(state, TEST_LEVEL, rng, i % 2 ? { up: true } : {});
      }
      return state;
    };
    const a = run();
    const b = run();
    expect(a.posX).toBe(b.posX);
    expect(a.posY).toBe(b.posY);
    expect(a.altitude).toBe(b.altitude);
    expect(a.obstacles.map((obs) => [obs.x, obs.y, obs.kind])).toEqual(
      b.obstacles.map((obs) => [obs.x, obs.y, obs.kind]),
    );
  });

  it("simulates and validates a level deterministically", () => {
    const first = simulateLevel(TEST_LEVEL, 12345);
    const second = simulateLevel(TEST_LEVEL, 12345);
    expect(first).toEqual(second);
    expect(first.cleared, first.reason).toBe(true);

    const report = validateLevel(TEST_LEVEL);
    expect(report.ok, `${report.cleared}/${report.seeds} max ${report.maxTime}s`).toBe(true);
    expect(report.cleared).toBe(report.seeds);
  });

  it("keeps the reference bot in the air over the campaign table", () => {
    /* Levels 1, 10, 50 and 100 span the whole difficulty curve. */
    for (const index of [0, 9, 49, 99]) {
      const def = LEVELS[index];
      if (!def) throw new Error(`missing level ${index + 1}`);
      const result = simulateLevel(def, 987654321);
      expect(result.cleared, `level ${def.id}: ${result.reason}`).toBe(true);
    }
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
