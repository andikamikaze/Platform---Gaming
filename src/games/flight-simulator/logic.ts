/*
 * Pure Flight Simulator rules: a top-down flight model with a full mission
 * cycle - takeoff roll, en-route cruise, approach and landing.
 *
 * The plane flies over a world seen from above. Its position lives in world
 * pixels (1 px = 1 m of route), its altitude is a separate scalar in feet, and
 * the level's old side-scroller parameters still drive the sky: `traffic`
 * scales obstacle density, `bird` the bird share, `gap` the spawn spacing,
 * `wind`/`gust` the crosswind. A mission clears only after a safe touchdown
 * and a full stop on a runway; reaching the target distance just opens the
 * landing phase.
 *
 * No Phaser, no DOM: the scene, the campaign validator and the unit tests
 * share this file.
 */

/* ------------------------------- constants ------------------------------- */

export const ARENA_W = 960;
export const ARENA_H = 540;
export const CAMPAIGN_TOTAL = 100;
export const MAX_LEVEL = 9999;

/** Runways run north (up the route) and share the route centreline. */
export const RUNWAY_CENTER_X = ARENA_W / 2;
export const RUNWAY_WIDTH = 116;
export const TAKEOFF_RUNWAY_LEN = 640;
export const LANDING_RUNWAY_LEN = 1500;

/** Legacy base scroll speed in px per 60 fps frame (kept for level timing). */
export const BASE_SPEED = 5;
export const SPAWN_RATE = 0.015;

/* Flight envelope, in px/s for ground speed and ft/s for vertical speed. */
export const ROTATE_SPEED = 165;
export const APPROACH_SPEED = 200;
export const MAX_TOUCHDOWN_SPEED = 260;
export const TAXI_SPEED = 16;
export const HARD_LANDING_VS = -520;
export const SMOOTH_LANDING_VS = -260;
export const STALL_SPEEDS = [180, 165, 150] as const;
export const CRUISE_ALT = 700;
export const MAX_ALT = 2200;
export const CLIMB_RATE = 420;
export const BASE_SINK = 150;
export const TURN_RATE = 1.35;
export const CROSSWIND_SCALE = 90;
export const SPAWN_AHEAD = 620;
export const APPROACH_MARGIN = 1100;
export const PLANE_RADIUS = 12;

/**
 * Route metres per world pixel. The top-down world is drawn at half scale so
 * the later legacy levels stay flyable at the airspeed the flight model can
 * support: a 23 km mission is 11.5 km of visible world, not 23.
 */
export const ROUTE_SCALE = 2;

/** Distance at which the plane starts lining up: a full margin for long routes, less for short ones. */
export function approachDistance(def: FlightLevelDef): number {
  const target = def.target.distance;
  if (!Number.isFinite(target)) return Number.POSITIVE_INFINITY;
  const thresholdPx = target / ROUTE_SCALE;
  const marginPx = Math.min(APPROACH_MARGIN, Math.max(300, thresholdPx * 0.45));
  return Math.max(0, thresholdPx - marginPx) * ROUTE_SCALE;
}

/** Legacy clampNum: clamps Number(v), treating NaN as 0 and keeping Infinity at the bound. */
export function clampNum(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, Number(v) || 0));
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

/** Wraps an angle to (-PI, PI]. */
export function wrapAngle(angle: number): number {
  const turn = Math.PI * 2;
  let value = ((angle + Math.PI) % turn + turn) % turn - Math.PI;
  if (value <= -Math.PI) value += turn;
  return value;
}

/* ----------------------------- seeded RNG ------------------------------- */

/** Legacy mulberry32: deterministic stream, never Math.random(). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------ level shape ----------------------------- */

export interface FlightMods {
  /** Chance a spawned airborne obstacle is a bird instead of a cloud (0-1). */
  bird: number;
  /** Minimum spacing between consecutive spawns (px). */
  gap: number;
  /** Crosswind strength. */
  wind: number;
  /** Sinusoidal crosswind amplitude. */
  gust: number;
}

export interface FlightTarget {
  distance: number;
}

/** One mission definition. Levels 1-100 are static; 101+ come from the generator. */
export interface FlightLevelDef {
  id: number;
  name: string;
  target: FlightTarget;
  timeLimitSec: number;
  traffic: number;
  speedMul: number;
  mods: FlightMods;
  note: string;
  endless?: boolean;
}

/* -------------------------------- runways -------------------------------- */

export interface Runway {
  centerX: number;
  /** South threshold (larger y). */
  nearY: number;
  /** North end (smaller y). */
  farY: number;
  width: number;
}

export function takeoffRunway(): Runway {
  return { centerX: RUNWAY_CENTER_X, nearY: 0, farY: -TAKEOFF_RUNWAY_LEN, width: RUNWAY_WIDTH };
}

/** Destination strip: starts at the target distance and runs 1.5 km north. */
export function landingRunway(def: FlightLevelDef): Runway {
  const nearY = Number.isFinite(def.target.distance) ? -(def.target.distance / ROUTE_SCALE) : -1e9;
  return { centerX: RUNWAY_CENTER_X, nearY, farY: nearY - LANDING_RUNWAY_LEN, width: RUNWAY_WIDTH };
}

export function onRunway(runway: Runway, x: number, y: number): boolean {
  return Math.abs(x - runway.centerX) <= runway.width / 2 && y <= runway.nearY && y >= runway.farY;
}

/** The runway under a point, takeoff strip first, or null. */
export function runwayAt(def: FlightLevelDef, x: number, y: number): Runway | null {
  const take = takeoffRunway();
  if (onRunway(take, x, y)) return take;
  const land = landingRunway(def);
  if (onRunway(land, x, y)) return land;
  return null;
}

/* ------------------------------- physics -------------------------------- */

/** Legacy speedAt: cruise speed grows by 1 px per 1000 m, scaled by the level. */
export function speedAt(def: FlightLevelDef, distance: number): number {
  return (BASE_SPEED + Math.floor(distance / 1000)) * (def.speedMul || 1);
}

/** Legacy naturalTimeSec: seconds needed to cover `distance` at the base speed curve. */
export function naturalTimeSec(distance: number, speedMul = 1): number {
  const d = Math.max(0, Number(distance) || 0);
  return (1000 / (60 * speedMul)) * Math.log((BASE_SPEED + d / 1000) / BASE_SPEED);
}

/** Legacy windAt: constant wind plus a sinusoidal gust. */
export function windAt(def: FlightLevelDef, elapsed: number): number {
  const m = def.mods;
  return (Number(m.wind) || 0) + Math.sin(elapsed * 2.2) * (Number(m.gust) || 0);
}

/** Legacy fmtDist: "850 m", "5.2 km" or the infinity glyph. */
export function fmtDist(meters: number): string {
  const n = Number(meters);
  if (!Number.isFinite(n)) return "\u221e";
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")} km`;
  return `${Math.round(n)} m`;
}

export function stallSpeedFor(flaps: number): number {
  const index = clamp(Math.round(flaps), 0, 2);
  return STALL_SPEEDS[index] ?? STALL_SPEEDS[0];
}

/* ------------------------------ run state -------------------------------- */

export type ObstacleKind = "bird" | "cloud" | "building";
/** Legacy alias kept for the scene and tests. */
export type ObstacleType = ObstacleKind;

export interface Obstacle {
  kind: ObstacleKind;
  /** World centre in route pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Bird/cloud altitude in feet; building top height in feet. */
  altitude: number;
  /** Bird lateral drift in px/s. */
  drift: number;
}

export type FlightPhase = "takeoff" | "cruise" | "approach" | "rollout" | "done";

export interface RunState {
  posX: number;
  posY: number;
  /** Radians, 0 = north, positive = clockwise (east). */
  heading: number;
  bank: number;
  airspeed: number;
  altitude: number;
  verticalSpeed: number;
  throttle: number;
  /** Elevator input, smoothed: +1 nose up, -1 nose down. */
  pitch: number;
  flaps: number;
  gear: boolean;
  onGround: boolean;
  phase: FlightPhase;
  /** Runway the wheels are on (takeoff or the one just landed on). */
  runway: Runway | null;
  obstacles: Obstacle[];
  landingBonus: number;
  score: number;
  distance: number;
  targetReached: boolean;
  gameOver: boolean;
  cleared: boolean;
  failReason: string;
  /** Seconds counted against the level limit (wheels-up until the target). */
  elapsed: number;
  /** Total airborne seconds, never reset by the target. */
  flightTime: number;
  lastSpawnY: number | null;
  stall: boolean;
  turbulence: number;
  /** Current crosswind drift in px/s. */
  wind: number;
  touchdown: number;
  /** Short caution message for the HUD. */
  warn: string;
}

export interface FlightInput {
  left?: boolean;
  right?: boolean;
  up?: boolean;
  down?: boolean;
  brake?: boolean;
}

export const NO_INPUT: FlightInput = {};

/** Fresh run: engine off at the south threshold of the takeoff runway, gear down. */
export function makeRunState(def: FlightLevelDef): RunState {
  const runway = takeoffRunway();
  void def;
  return {
    posX: runway.centerX,
    posY: runway.nearY,
    heading: 0,
    bank: 0,
    airspeed: 0,
    altitude: 0,
    verticalSpeed: 0,
    throttle: 0,
    pitch: 0,
    flaps: 0,
    gear: true,
    onGround: true,
    phase: "takeoff",
    runway,
    obstacles: [],
    landingBonus: 0,
    score: 0,
    distance: 0,
    targetReached: false,
    gameOver: false,
    cleared: false,
    failReason: "",
    elapsed: 0,
    flightTime: 0,
    lastSpawnY: null,
    stall: false,
    turbulence: 0,
    wind: 0,
    touchdown: 0,
    warn: "",
  };
}

/* --------------------------- cockpit controls ----------------------------- */

export function setFlaps(state: RunState, flaps: number): void {
  state.flaps = clamp(Math.round(flaps), 0, 2);
}

export function cycleFlaps(state: RunState): void {
  setFlaps(state, state.flaps >= 2 ? 0 : state.flaps + 1);
}

export function setGear(state: RunState, down: boolean): void {
  state.gear = down;
}

export function toggleGear(state: RunState): void {
  state.gear = !state.gear;
}

/* ------------------------------- collision ------------------------------- */

/** Segment/circle test so fast frames cannot tunnel through a bird. */
function segmentHitsCircle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  radius: number,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 0 ? clamp(((cx - ax) * dx + (cy - ay) * dy) / lenSq, 0, 1) : 0;
  const px = ax + dx * t;
  const py = ay + dy * t;
  const ox = cx - px;
  const oy = cy - py;
  return ox * ox + oy * oy <= radius * radius;
}

/** Segment/AABB test (slab method) for buildings. */
function segmentHitsRect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): boolean {
  let tMin = 0;
  let tMax = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const axes: ReadonlyArray<readonly [number, number, number, number]> = [
    [ax, dx, left, right],
    [ay, dy, top, bottom],
  ];
  for (const [origin, delta, min, max] of axes) {
    if (Math.abs(delta) < 1e-9) {
      if (origin < min || origin > max) return false;
      continue;
    }
    const t1 = (min - origin) / delta;
    const t2 = (max - origin) / delta;
    tMin = Math.max(tMin, Math.min(t1, t2));
    tMax = Math.min(tMax, Math.max(t1, t2));
    if (tMin > tMax) return false;
  }
  return true;
}

/**
 * True when the plane's swept path overlaps an obstacle: birds only inside
 * their altitude band, buildings only below their roof, clouds never lethal.
 */
export function planeHits(state: RunState, obs: Obstacle, prevX: number, prevY: number): boolean {
  if (obs.kind === "cloud") return false;
  if (obs.kind === "bird") {
    if (Math.abs(state.altitude - obs.altitude) > 90) return false;
    return segmentHitsCircle(prevX, prevY, state.posX, state.posY, obs.x, obs.y, 26);
  }
  if (state.altitude > obs.altitude) return false;
  const halfW = obs.width / 2 + PLANE_RADIUS;
  const halfH = obs.height / 2 + PLANE_RADIUS;
  return segmentHitsRect(
    prevX,
    prevY,
    state.posX,
    state.posY,
    obs.x - halfW,
    obs.y - halfH,
    obs.x + halfW,
    obs.y + halfH,
  );
}

/** True when the plane is inside a cloud (turbulence, not a crash). */
function insideCloud(state: RunState, obs: Obstacle): boolean {
  if (obs.kind !== "cloud") return false;
  if (Math.abs(state.altitude - obs.altitude) > 160) return false;
  const rx = Math.max(1, obs.width / 2);
  const ry = Math.max(1, obs.height / 2);
  const nx = (state.posX - obs.x) / rx;
  const ny = (state.posY - obs.y) / ry;
  return nx * nx + ny * ny <= 1;
}

/* ------------------------------ spawner ---------------------------------- */

/** Keep the strips and the whole final approach clear of traffic. */
function nearRunway(def: FlightLevelDef, y: number): boolean {
  const take = takeoffRunway();
  if (y < take.nearY + 220 && y > take.farY - 220) return true;
  const land = landingRunway(def);
  if (Number.isFinite(land.nearY) && y < land.nearY + 1200 && y > land.farY - 120) return true;
  return false;
}

/**
 * One spawn roll per frame. Airborne traffic stays bird/cloud like the legacy
 * sky; ground traffic adds buildings you must climb over or steer around.
 */
export function spawnTick(state: RunState, def: FlightLevelDef, dt: number, rng: () => number): void {
  const traffic = def.traffic || 1;
  if (rng() >= SPAWN_RATE * traffic * dt) return;

  const y = state.posY - SPAWN_AHEAD;
  if (nearRunway(def, y)) return;

  /* Minimum spacing along the route so two spawns never form a wall. */
  const minSep = Math.max(70, 130 / Math.sqrt(traffic));
  if (state.lastSpawnY !== null && Math.abs(y - state.lastSpawnY) < minSep) return;

  const gap = clampNum(def.mods.gap === undefined ? 180 : def.mods.gap, 0, 300);
  if (state.lastSpawnY !== null && Math.abs(y - state.lastSpawnY) < gap) return;
  state.lastSpawnY = y;

  const birdChance = clampNum(def.mods.bird === undefined ? 0.6 : def.mods.bird, 0, 1);
  const spread = 820;
  const roll = rng();
  if (roll < 0.16) {
    const width = 46 + rng() * 80;
    const height = 46 + rng() * 110;
    state.obstacles.push({
      kind: "building",
      x: state.posX + (rng() - 0.5) * spread,
      y,
      width,
      height,
      altitude: 120 + rng() * 300,
      drift: 0,
    });
    return;
  }
  if (rng() < birdChance) {
    state.obstacles.push({
      kind: "bird",
      x: state.posX + (rng() - 0.5) * spread,
      y,
      width: 32,
      height: 32,
      /* Traffic shares the player's altitude band, so climbing is a dodge,
       * not an escape: there is no safe ceiling to camp at. */
      altitude: clampNum(state.altitude + (rng() - 0.5) * 520, 100, MAX_ALT - 100),
      drift: (rng() - 0.5) * 55,
    });
    return;
  }
  state.obstacles.push({
    kind: "cloud",
    x: state.posX + (rng() - 0.5) * spread,
    y,
    width: 90 + rng() * 90,
    height: 60 + rng() * 40,
    altitude: clampNum(state.altitude + (rng() - 0.5) * 900, 300, MAX_ALT),
    drift: 0,
  });
}

/* ------------------------------- step ------------------------------------ */

function setWarning(state: RunState): void {
  if (state.stall) state.warn = "STALL";
  else if (!state.gear && state.phase !== "rollout") state.warn = "GEAR UP";
  else if (state.phase === "approach" && state.altitude < 140 && state.verticalSpeed < -360) state.warn = "SINK RATE";
  else if (state.altitude < 160 && state.verticalSpeed < -120 && state.phase !== "rollout") state.warn = "PULL UP";
  else state.warn = "";
}

function crash(state: RunState, reason: string): void {
  state.gameOver = true;
  state.cleared = false;
  state.phase = "done";
  state.failReason = reason;
}

function clearMission(state: RunState): void {
  state.gameOver = true;
  state.cleared = true;
  state.phase = "done";
}

function touchdown(state: RunState, runway: Runway): void {
  state.touchdown = state.verticalSpeed;
  const aligned = Math.abs(wrapAngle(state.heading)) <= 0.5;
  const centred = Math.abs(state.posX - runway.centerX) <= runway.width / 2 - 6;
  if (!state.gear) {
    crash(state, "Belly landing - the gear was up");
    return;
  }
  if (state.verticalSpeed < HARD_LANDING_VS) {
    crash(state, "Hard landing - too steep a descent");
    return;
  }
  if (state.airspeed > MAX_TOUCHDOWN_SPEED) {
    crash(state, "Landed too fast");
    return;
  }
  if (!aligned) {
    crash(state, "Touched down sideways");
    return;
  }
  if (!centred) {
    crash(state, "Touched down off the runway");
    return;
  }

  state.onGround = true;
  state.altitude = 0;
  state.verticalSpeed = 0;
  state.runway = runway;
  state.warn = "";

  /* A shallow bounce back onto the departure strip is an aborted takeoff,
   * not a landing: let the plane roll and try again. */
  const take = takeoffRunway();
  if (!state.targetReached && onRunway(take, state.posX, state.posY)) {
    state.phase = "takeoff";
  } else {
    state.phase = "rollout";
    state.landingBonus = state.touchdown > SMOOTH_LANDING_VS ? 300 : 120;
  }
}

/**
 * One frame of flight. `dt` is in 60 fps frame units (the scene passes
 * delta/16.67 clamped to 3, the validator passes 1).
 */
export function stepWorld(
  state: RunState,
  def: FlightLevelDef,
  dt: number,
  rng: () => number,
  input: FlightInput = {},
): RunState {
  if (!state || state.gameOver) return state;

  const sec = dt / 60;
  const prevX = state.posX;
  const prevY = state.posY;
  const target = def.target.distance;
  const wind = windAt(def, state.elapsed);
  state.wind = wind * CROSSWIND_SCALE;
  state.flightTime += sec;

  /* ------------------------------ controls ------------------------------ */
  const turn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  state.bank += (turn - state.bank) * Math.min(1, 0.18 * dt);
  const pitchTarget = (input.up ? 1 : 0) - (input.down ? 1 : 0);
  state.pitch += (pitchTarget - state.pitch) * Math.min(1, 0.2 * dt);

  /* ------------------------------- ground -------------------------------- */
  if (state.onGround) {
    const runway = state.runway ?? takeoffRunway();
    const takingOff = state.phase === "takeoff";

    if (takingOff) {
      state.throttle = input.brake ? 0 : 1;
      state.airspeed = clamp(
        state.airspeed + (input.brake ? -120 : 130) * sec,
        0,
        MAX_TOUCHDOWN_SPEED + 40,
      );
    } else {
      state.throttle = 0;
      state.airspeed = Math.max(0, state.airspeed - (input.brake ? 190 : 45) * sec);
    }

    state.heading += turn * 1.1 * sec * Math.min(1, state.airspeed / 110);
    state.bank = clamp(state.bank, -1, 1);
    state.posX += Math.sin(state.heading) * state.airspeed * sec;
    state.posY -= Math.cos(state.heading) * state.airspeed * sec;
    state.altitude = 0;
    state.verticalSpeed = 0;
    state.stall = false;

    if (!onRunway(runway, state.posX, state.posY)) {
      crash(state, takingOff ? "Veered off the runway" : "Rolled off the runway");
      return state;
    }
    if (state.posY < runway.farY) {
      crash(state, takingOff ? "Overran the runway - lift off sooner" : "Runway overrun - brake harder");
      return state;
    }
    if (state.posY > runway.nearY + 1) {
      crash(state, "Rolled backwards off the runway");
      return state;
    }

    if (takingOff) {
      if (state.airspeed >= ROTATE_SPEED && input.up) {
        state.onGround = false;
        state.altitude = 10;
        state.verticalSpeed = 300;
        state.pitch = Math.max(state.pitch, 0.8);
        state.phase = "cruise";
        state.warn = "";
      }
      return state;
    }

    /* Landing rollout: stop on the strip. */
    if (state.airspeed <= TAXI_SPEED) {
      if (state.targetReached) clearMission(state);
      else crash(state, "Back on the ground before the route was flown");
    }
    return state;
  }

  /* -------------------------------- airborne ----------------------------- */
  /* Keep cruise speed until the approach, then bleed to landing speed. */
  const slowing = state.targetReached || state.phase === "approach";
  const cruiseTarget = slowing ? APPROACH_SPEED * 0.95 : speedAt(def, state.distance) * 60;
  const drag = 1 + state.flaps * 0.16 + (state.gear ? 0.14 : 0);
  const accel = ((cruiseTarget - state.airspeed) * 2.2) / drag - state.pitch * 90;
  state.airspeed = clamp(state.airspeed + accel * sec, 0, 560);
  state.throttle = clamp((cruiseTarget - state.airspeed) / 80 + 0.55, 0, 1);

  state.heading = wrapAngle(state.heading + state.bank * TURN_RATE * sec);
  state.posX += Math.sin(state.heading) * state.airspeed * sec + state.wind * sec;
  state.posY -= Math.cos(state.heading) * state.airspeed * sec;

  const stallSpeed = stallSpeedFor(state.flaps);
  state.stall = state.airspeed < stallSpeed;
  let targetVs: number;
  if (state.stall) {
    targetVs = -650;
    state.pitch = Math.min(state.pitch, 0) - 0.03 * dt;
  } else {
    targetVs = state.pitch * CLIMB_RATE - BASE_SINK - Math.abs(state.bank) * 90;
    if (state.airspeed < stallSpeed * 1.15) targetVs -= 90;
  }
  state.verticalSpeed += (targetVs - state.verticalSpeed) * Math.min(1, 0.12 * dt);
  state.altitude = clamp(state.altitude + state.verticalSpeed * sec, 0, MAX_ALT);

  /* Clouds buffet the plane (deterministic, driven by flight time). */
  state.turbulence = 0;
  for (const obs of state.obstacles) {
    if (insideCloud(state, obs)) {
      state.turbulence = 1;
      break;
    }
  }
  if (state.turbulence) {
    state.bank = clamp(state.bank + Math.sin(state.flightTime * 13.7) * 0.3 * sec, -1, 1);
    state.verticalSpeed += Math.sin(state.flightTime * 17.3) * 220 * sec;
    state.altitude = clamp(state.altitude + Math.sin(state.flightTime * 17.3) * 220 * sec * sec, 0, MAX_ALT);
  }

  /* ------------------------------ runway contact ------------------------- */
  if (state.altitude <= 0) {
    state.altitude = 0;
    const runway = runwayAt(def, state.posX, state.posY);
    if (!runway) crash(state, "Flew into the ground");
    else touchdown(state, runway);
    return state;
  }
  if (state.posY < 0 && state.posY > -TAKEOFF_RUNWAY_LEN && state.altitude < 40) {
    state.warn = "LOW ALT";
  }

  /* ------------------------------- obstacles ------------------------------ */
  for (let i = state.obstacles.length - 1; i >= 0; i -= 1) {
    const obs = state.obstacles[i];
    if (!obs) continue;
    if (obs.kind === "bird") obs.x += obs.drift * sec;
    if (planeHits(state, obs, prevX, prevY)) {
      crash(state, obs.kind === "bird" ? "Hit a bird" : "Flew into a building");
      return state;
    }
    if (obs.y > state.posY + 280) state.obstacles.splice(i, 1);
  }
  spawnTick(state, def, dt, rng);

  /* --------------------------- progress and target ------------------------ */
  state.distance = Math.max(0, -state.posY) * ROUTE_SCALE;
  state.score = Math.floor(state.distance / 10) + state.landingBonus;
  if (!state.targetReached) {
    state.elapsed += sec;
    if (Number.isFinite(target) && state.distance >= target) state.targetReached = true;
    if (!state.targetReached && Number.isFinite(def.timeLimitSec) && state.elapsed >= def.timeLimitSec) {
      crash(state, "Time is up");
      return state;
    }
  }
  if (state.phase === "cruise" && state.distance >= approachDistance(def)) {
    state.phase = "approach";
  }

  setWarning(state);
  return state;
}

/* --------------------------- reference bot ------------------------------- */

function steerHeading(state: RunState, desired: number, input: FlightInput): void {
  const error = wrapAngle(desired - state.heading);
  if (error > 0.04) input.right = true;
  else if (error < -0.04) input.left = true;
}

function steerToX(state: RunState, x: number, lookahead: number, input: FlightInput): void {
  /* Position error minus the current lateral velocity: damps the turn
   * before the plane overshoots the centreline. */
  const vx = Math.sin(state.heading) * state.airspeed + state.wind;
  const desired = clamp(
    Math.atan2((x - state.posX) * 2.6 - vx * 1.4, Math.max(120, lookahead)),
    -0.55,
    0.55,
  );
  steerHeading(state, desired, input);
}

function botTakeoff(state: RunState, input: FlightInput): void {
  steerToX(state, RUNWAY_CENTER_X, 300, input);
  if (state.airspeed >= ROTATE_SPEED) input.up = true;
}

function botApproach(state: RunState, def: FlightLevelDef, input: FlightInput): void {
  if (!state.gear) setGear(state, true);
  if (state.flaps < 2) setFlaps(state, 2);

  const runway = landingRunway(def);
  const toThreshold = state.posY - runway.nearY; // > 0 before the threshold
  steerToX(state, runway.centerX, Math.max(200, toThreshold + 200), input);

  /* Bird on a collision course: trade a little glide path for separation. */
  for (const obs of state.obstacles) {
    if (obs.kind !== "bird") continue;
    const ahead = state.posY - obs.y;
    if (ahead < -20 || ahead > 380) continue;
    if (Math.abs(obs.x - state.posX) > 90) continue;
    if (Math.abs(obs.altitude - state.altitude) > 120) continue;
    if (obs.altitude <= state.altitude && state.altitude < MAX_ALT - 260) input.up = true;
    else if (state.altitude > 140) input.down = true;
    else steerToX(state, obs.x > state.posX ? obs.x - 130 : obs.x + 130, 260, input);
    return;
  }

  /* Hold a safe height until the threshold is under the nose, then settle. */
  const desiredAlt = toThreshold > 30 ? clamp(toThreshold * 0.45, 20, 640) : 0;

  /* Vertical-speed tracking instead of raw pitch: gentle descents only. */
  const altError = desiredAlt - state.altitude;
  const targetVs = clamp(altError * 2.2, -260, 160);
  if (state.verticalSpeed < targetVs - 40) input.up = true;
  else if (state.verticalSpeed > targetVs + 40) input.down = true;
}

function botCruise(state: RunState, input: FlightInput): void {
  let targetAlt = CRUISE_ALT;
  let targetX = RUNWAY_CENTER_X;
  const horizon = 520;

  for (const obs of state.obstacles) {
    const ahead = state.posY - obs.y;
    if (ahead < -20 || ahead > horizon) continue;
    const seconds = ahead / Math.max(1, state.airspeed);
    if (seconds > 3.2) continue;
    if (obs.kind === "building") {
      if (Math.abs(obs.x - state.posX) < obs.width / 2 + 60) {
        targetAlt = Math.max(targetAlt, obs.altitude + 240);
      }
      continue;
    }
    if (obs.kind !== "bird") continue;
    const band = 100;
    if (Math.abs(obs.x - state.posX) > 110) continue;
    if (Math.abs(obs.altitude - state.altitude) > band + 60) continue;
    if (obs.altitude <= state.altitude && state.altitude < MAX_ALT - 320) {
      targetAlt = Math.max(targetAlt, obs.altitude + 220);
    } else if (obs.altitude > state.altitude && state.altitude > 300) {
      targetAlt = Math.min(targetAlt, Math.max(160, obs.altitude - 240));
    } else {
      targetX = obs.x > state.posX ? obs.x - 170 : obs.x + 170;
    }
  }

  steerToX(state, targetX, 600, input);
  if (state.altitude < targetAlt - 25) input.up = true;
  else if (state.altitude > targetAlt + 25) input.down = true;
}

/**
 * Reference autopilot: take off, dodge the sky, then line up and land. Used
 * only to validate level data, never by the player.
 */
export function botInput(state: RunState, def: FlightLevelDef): FlightInput {
  const input: FlightInput = {};
  if (state.phase === "takeoff") {
    botTakeoff(state, input);
    return input;
  }
  if (state.phase === "rollout") {
    input.brake = true;
    steerToX(state, state.runway?.centerX ?? RUNWAY_CENTER_X, 150, input);
    return input;
  }
  const approach = state.targetReached || state.distance >= approachDistance(def);
  if (approach) {
    botApproach(state, def, input);
    return input;
  }
  botCruise(state, input);
  return input;
}

/* --------------------------- level simulation ---------------------------- */

export interface SimulationResult {
  cleared: boolean;
  distance: number;
  score: number;
  timeSec: number;
  reason: string;
}

/** Runs the reference bot over one level and seed, exactly like the legacy check. */
export function simulateLevel(def: FlightLevelDef, seed: number): SimulationResult {
  const state = makeRunState(def);
  const rng = createRandom((seed >>> 0) || 1);
  const limit = Number.isFinite(def.timeLimitSec) ? def.timeLimitSec : 300;
  const maxFrames = Math.ceil(60 * (limit + 90));
  let frames = 0;
  while (!state.gameOver && frames < maxFrames) {
    stepWorld(state, def, 1, rng, botInput(state, def));
    frames += 1;
  }
  return {
    cleared: state.cleared,
    distance: Math.floor(state.distance),
    score: state.score,
    timeSec: frames / 60,
    reason: state.failReason,
  };
}

export interface LevelValidationReport {
  id: number;
  cleared: number;
  seeds: number;
  ok: boolean;
  maxTime: number;
  natural: number;
  limit: number;
}

/** Legacy validateLevel: 8 seeded bot runs must all land well inside the limit. */
export function validateLevel(def: FlightLevelDef, options: { seeds?: number } = {}): LevelValidationReport {
  const seeds = Math.max(1, options.seeds ?? 8);
  const results: SimulationResult[] = [];
  for (let i = 0; i < seeds; i += 1) {
    results.push(simulateLevel(def, (i + 1) * 2654435761 + 12345));
  }
  const cleared = results.filter((result) => result.cleared).length;
  const maxTime = Math.max(...results.map((result) => result.timeSec));
  const natural = naturalTimeSec(def.target.distance, def.speedMul || 1);
  return {
    id: def.id,
    cleared,
    seeds,
    ok: cleared === seeds && maxTime <= def.timeLimitSec + 60,
    maxTime: Math.round(maxTime * 10) / 10,
    natural: Math.round(natural * 10) / 10,
    limit: def.timeLimitSec,
  };
}

/**
 * Structural fairness envelope, ported from the per-level checks in the
 * legacy validateCampaign. Applies to static and generated missions alike.
 */
export function levelProblems(def: FlightLevelDef): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(def.id) || def.id < 1 || def.id > MAX_LEVEL) {
    problems.push(`Level id is invalid: ${def.id}.`);
  }
  if (!def.name) problems.push(`Level ${def.id} has no name.`);
  const target = def.target.distance;
  if (!(target >= 1000 && target <= 100000)) {
    problems.push(`Level ${def.id} target is out of range: ${target}.`);
  }
  if (!(def.timeLimitSec >= 10 && def.timeLimitSec <= 400)) {
    problems.push(`Level ${def.id} time limit is out of range: ${def.timeLimitSec}.`);
  }
  if (!(def.traffic >= 0.5 && def.traffic <= 3)) {
    problems.push(`Level ${def.id} traffic is out of range: ${def.traffic}.`);
  }
  if (!(def.speedMul >= 0.8 && def.speedMul <= 1.5)) {
    problems.push(`Level ${def.id} speed multiplier is out of range: ${def.speedMul}.`);
  }
  const mods = def.mods;
  if (!(mods.gap >= 90 && mods.gap <= 260)) {
    problems.push(`Level ${def.id} gap is out of range: ${mods.gap}.`);
  }
  if (!(Math.abs(mods.wind || 0) <= 1) || !((mods.gust || 0) >= 0 && (mods.gust || 0) <= 0.5)) {
    problems.push(`Level ${def.id} wind/gust is out of range.`);
  }
  if (!(def.timeLimitSec > naturalTimeSec(target, def.speedMul || 1) * 1.1)) {
    problems.push(`Level ${def.id} time limit is too tight.`);
  }
  return problems;
}

/** True when the level passes the structural envelope and the bot can fly it. */
export function isLevelPlayable(def: FlightLevelDef): boolean {
  return levelProblems(def).length === 0 && validateLevel(def).ok;
}
