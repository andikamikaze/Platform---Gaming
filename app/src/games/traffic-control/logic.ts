/*
 * Pure Traffic Control rules, intersection simulation, campaign generator and
 * headless validator, ported from Gaming/traffic-control.js.
 *
 * No Phaser, no DOM: the Phaser scene renders a TrafficState, the campaign
 * test flies the autopilot through every level, and unit tests drive the same
 * functions. The legacy `Math.random()` calls are replaced by seeded
 * mulberry32 streams so a level always plays out the same way.
 */

export const VIEW_W = 960;
export const VIEW_H = 820;

export const CAR_LEN = 34;
export const CAR_W = 18;
export const GAP = 42;
/** Brakes are stronger than the engine, so a queue never overshoots. */
export const ACCEL = 3.5;
export const BRAKE = 10;
export const APPROACH_K = 2.4;
export const FOLLOW_K = 3.0;
export const RUNNER_WINDOW = 60;
export const RUNNER_MIN_V = 50;
/** Duel/online: control alternates every 12 s. */
export const SHIFT_MS = 12000;
export const MAX_PREDEFINED = 100;
export const CAMPAIGN_LEVELS = MAX_PREDEFINED;

export const LANE_KEYS = ["sb", "nb", "wb", "eb"] as const;
export type LaneKey = (typeof LANE_KEYS)[number];
export type LaneAxis = "v" | "h";
export type GreenAxis = "ns" | "ew";

export const LANE_NAME: Record<LaneKey, string> = {
  sb: "north",
  nb: "south",
  wb: "east",
  eb: "west",
};

export const CAR_COLORS: Record<LaneKey, string> = {
  sb: "#ef4444",
  nb: "#3b82f6",
  wb: "#f59e0b",
  eb: "#10b981",
};

export interface TrafficTheme {
  name: string;
  ground: string;
  block: string;
  road: string;
  line: string;
  build: string;
  tree: string;
}

/** Ported 1:1 from the legacy THEMES table. */
export const THEMES: readonly TrafficTheme[] = [
  { name: "Paper", ground: "#f3f5f7", block: "#e7ecf1", road: "#5b6472", line: "#f8fafc", build: "#d3dbe3", tree: "#9ec9a8" },
  { name: "Mint", ground: "#eef4ef", block: "#e0ebe2", road: "#5f6b63", line: "#f7faf7", build: "#cddcd2", tree: "#8fc49a" },
  { name: "Sand", ground: "#f6f1e7", block: "#ece4d4", road: "#6b6257", line: "#fbf7ee", build: "#ddd2bd", tree: "#a9c98f" },
  { name: "Slate", ground: "#e9edf3", block: "#dde3ec", road: "#4b5563", line: "#f1f5f9", build: "#c6cfdb", tree: "#93b7a0" },
];

export const NAME_A = ["Maple", "Harbor", "Cedar", "Union", "King", "Elm", "Bay", "North", "Willow", "Granite"];
export const NAME_B = ["Junction", "Crossing", "Square", "Gate", "Yard", "Corners"];

export interface TrafficBases {
  sb: number;
  nb: number;
  wb: number;
  eb: number;
}

/** Plain, serialisable campaign payload (legacy LEVELS entry). */
export interface TrafficLevelDef {
  id: number;
  name: string;
  theme: number;
  seed: number;
  roadW: number;
  pad: number;
  cx: number;
  cy: number;
  cruise: number;
  yellow: number;
  gridlock: number;
  target: number;
  bases: TrafficBases;
  burstChance: number;
  burstMax: number;
  rampMin: number;
  timeLimitMs: number;
  event: string;
}

/** Runtime map: the level payload plus viewport and campaign bookkeeping. */
export interface TrafficMap {
  seed: number;
  level: number;
  name: string;
  theme: number;
  w: number;
  h: number;
  roadW: number;
  pad: number;
  cx: number;
  cy: number;
  cruise: number;
  yellow: number;
  gridlock: number;
  target: number;
  burstChance: number;
  burstMax: number;
  rampMin: number;
  bases: TrafficBases;
  event: string;
  timeLimitMs: number;
  predefined: boolean;
}

export interface Lane {
  axis: LaneAxis;
  /** x for vertical lanes, y for horizontal lanes. */
  pos: number;
  dir: 1 | -1;
  stop: number;
  spawn: number;
}

export type LaneTable = Record<LaneKey, Lane>;

export interface Car {
  id: number;
  lane: LaneKey;
  /** Position along the lane (world px). */
  p: number;
  v: number;
  runner: boolean;
}

export interface PendingCar {
  lane: LaneKey;
  t: number;
}

export interface TrafficCheats {
  ghost: boolean;
  noJam: boolean;
  freeze: boolean;
  slow: boolean;
  auto: boolean;
}

export const CHEAT_KEYS = ["ghost", "noJam", "freeze", "slow", "auto"] as const;
export type CheatKey = (typeof CHEAT_KEYS)[number];
export type CheatAction = "pass5" | "clear" | "skip";

export type TrafficMode = "solo" | "duel";
export type TrafficPhase = "intro" | "running" | "paused" | "over";
export type OverKind = "win" | "crash" | "jam";

export interface OverInfo {
  kind: OverKind;
  fault: number;
  winner: number | null;
}

export interface CrashSpot {
  x: number;
  y: number;
}

export interface TrafficState {
  v: 1;
  phase: TrafficPhase;
  mode: TrafficMode;
  level: number;
  map: TrafficMap;
  green: GreenAxis;
  yellow: number;
  greenFor: number;
  time: number;
  cars: Car[];
  nextId: number;
  spawnIn: Record<LaneKey, number>;
  pending: PendingCar[];
  passed: number;
  scores: [number, number];
  controller: number;
  first: number;
  shiftLeft: number;
  botIn: number;
  autoIn: number;
  crash: boolean;
  gridlock: boolean;
  crashPos: CrashSpot | null;
  jamLane: LaneKey | null;
  over: OverInfo | null;
  cheated: boolean;
  cheats: TrafficCheats;
}

/** Legacy mulberry32 seeded RNG. Never Math.random in level data or generators. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------- geometry -------------------------------- */

const laneCache = new Map<string, LaneTable>();

export function lanesFor(map: Pick<TrafficMap, "seed" | "roadW" | "pad" | "cx" | "cy">): LaneTable {
  const key = `${map.seed}:${map.roadW}:${map.pad}:${map.cx}:${map.cy}`;
  const cached = laneCache.get(key);
  if (cached) return cached;
  const off = map.roadW / 4;
  const edge = map.roadW / 2;
  const lanes: LaneTable = {
    sb: { axis: "v", pos: map.cx - off, dir: 1, stop: map.cy - edge - map.pad, spawn: -70 },
    nb: { axis: "v", pos: map.cx + off, dir: -1, stop: map.cy + edge + map.pad, spawn: VIEW_H + 70 },
    wb: { axis: "h", pos: map.cy - off, dir: -1, stop: map.cx + edge + map.pad, spawn: VIEW_W + 70 },
    eb: { axis: "h", pos: map.cy + off, dir: 1, stop: map.cx - edge - map.pad, spawn: -70 },
  };
  laneCache.set(key, lanes);
  return lanes;
}

/** Positive while the car is still before its stop line. */
export function toLine(car: Pick<Car, "p">, lane: Lane): number {
  return lane.dir === 1 ? lane.stop - car.p : car.p - lane.stop;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function carRect(car: Pick<Car, "p">, lane: Lane): Rect {
  if (lane.axis === "v") {
    return {
      x: lane.pos - CAR_W / 2,
      y: lane.dir === 1 ? car.p - CAR_LEN : car.p,
      w: CAR_W,
      h: CAR_LEN,
    };
  }
  return {
    x: lane.dir === 1 ? car.p - CAR_LEN : car.p,
    y: lane.pos - CAR_W / 2,
    w: CAR_LEN,
    h: CAR_W,
  };
}

export function overlaps(a: Rect, b: Rect, tol: number): boolean {
  return a.x < b.x + b.w - tol && b.x < a.x + a.w - tol && a.y < b.y + b.h - tol && b.y < a.y + a.h - tol;
}

/* ------------------------------ map assembly ------------------------------ */

/** Legacy mapFromDef: derive the runtime map from a plain campaign entry. */
export function mapFromDef(def: TrafficLevelDef, level: number): TrafficMap {
  return {
    seed: def.seed >>> 0,
    level,
    name: def.name,
    theme: ((def.theme % THEMES.length) + THEMES.length) % THEMES.length,
    w: VIEW_W,
    h: VIEW_H,
    roadW: def.roadW,
    pad: def.pad,
    cx: def.cx,
    cy: def.cy,
    cruise: def.cruise,
    yellow: def.yellow,
    gridlock: def.gridlock,
    target: def.target,
    burstChance: def.burstChance,
    burstMax: def.burstMax,
    rampMin: def.rampMin,
    bases: { sb: def.bases.sb, nb: def.bases.nb, wb: def.bases.wb, eb: def.bases.eb },
    event: def.event || "steady",
    timeLimitMs: def.timeLimitMs || 0,
    predefined: level <= MAX_PREDEFINED,
  };
}

/* ------------------------------- game state ------------------------------- */

export interface MakeStateOptions {
  mode?: TrafficMode;
  phase?: TrafficPhase;
  level?: number;
  /** Seeded stream for the duel coin flip; defaults to the map seed. */
  rng?: () => number;
}

export function makeState(map: TrafficMap, opts: MakeStateOptions = {}): TrafficState {
  const mode = opts.mode ?? "solo";
  const duel = mode !== "solo";
  const rng = opts.rng ?? mulberry32((map.seed ^ 0x5f3759df) >>> 0);
  const first = duel ? (rng() < 0.5 ? 0 : 1) : 0;
  return {
    v: 1,
    phase: opts.phase ?? "intro",
    mode,
    level: opts.level ?? 1,
    map,
    green: "ns",
    yellow: 0,
    greenFor: 0,
    time: 0,
    cars: [],
    nextId: 1,
    spawnIn: { sb: 1200, nb: 2600, wb: 4000, eb: 5400 },
    pending: [],
    passed: 0,
    scores: [0, 0],
    controller: first,
    first,
    shiftLeft: SHIFT_MS,
    botIn: 900,
    autoIn: 300,
    crash: false,
    gridlock: false,
    crashPos: null,
    jamLane: null,
    over: null,
    cheated: false,
    cheats: { ghost: false, noJam: false, freeze: false, slow: false, auto: false },
  };
}

/* ----------------------------- pure simulation ----------------------------- */

/** True while the car's axis may cross the junction. */
export function mayEnter(state: TrafficState, car: Car, lane: Lane): boolean {
  if (car.runner) return true;
  return (lane.axis === "v") === (state.green === "ns") && state.yellow <= 0;
}

export function spawnSpace(state: TrafficState, key: LaneKey, lane: Lane, map: TrafficMap): boolean {
  const cars = state.cars.filter((car) => car.lane === key);
  if (cars.length >= map.gridlock + 1) return false;
  const head = cars[0];
  if (!head) return true;
  let tail = head;
  for (const car of cars) {
    if (car.p * lane.dir < tail.p * lane.dir) tail = car;
  }
  return (tail.p - lane.spawn) * lane.dir >= CAR_LEN + GAP + 10;
}

export function pushCar(state: TrafficState, key: LaneKey, lane: Lane, map: TrafficMap): void {
  state.cars.push({ id: state.nextId, lane: key, p: lane.spawn, v: map.cruise, runner: false });
  state.nextId += 1;
}

export function stepSpawns(
  state: TrafficState,
  map: TrafficMap,
  lanes: LaneTable,
  dt: number,
  rnd: () => number,
): void {
  for (const key of LANE_KEYS) {
    state.spawnIn[key] -= dt;
    if (state.spawnIn[key] > 0) continue;
    const lane = lanes[key];
    if (spawnSpace(state, key, lane, map)) {
      pushCar(state, key, lane, map);
      if (rnd() < map.burstChance) {
        // Occasional platoon of extra cars behind the leader.
        const count = 2 + Math.floor(rnd() * (map.burstMax - 1));
        const gapMs = ((CAR_LEN + GAP + 16) / map.cruise) * 1000;
        for (let i = 1; i < count; i += 1) state.pending.push({ lane: key, t: gapMs * i });
      }
      const pressure = Math.min(1, state.passed / map.target);
      state.spawnIn[key] = map.bases[key] * (0.6 + rnd() * 0.8) * (1 - (1 - map.rampMin) * pressure);
    } else {
      state.spawnIn[key] = 500; // road full: the car waits to enter
    }
  }
  state.pending = state.pending.filter((pending) => {
    pending.t -= dt;
    if (pending.t > 0) return true;
    const lane = lanes[pending.lane];
    if (spawnSpace(state, pending.lane, lane, map)) {
      pushCar(state, pending.lane, lane, map);
      return false;
    }
    pending.t = 300;
    return true;
  });
}

export function stepSim(state: TrafficState, map: TrafficMap, lanes: LaneTable, dtMs: number): void {
  const dt = Math.min(dtMs, 120) / 1000;
  state.time += dtMs;

  if (state.yellow > 0) {
    state.yellow -= dtMs;
    if (state.yellow <= 0) {
      state.yellow = 0;
      state.green = state.green === "ns" ? "ew" : "ns";
      state.greenFor = 0;
    }
  } else {
    state.greenFor += dtMs;
  }

  const byLane: Partial<Record<LaneKey, Car[]>> = {};
  for (const car of state.cars) (byLane[car.lane] ??= []).push(car);
  for (const key of LANE_KEYS) {
    const queue = byLane[key];
    if (queue) queue.sort((a, b) => (b.p - a.p) * lanes[key].dir);
  }

  for (const car of state.cars) {
    const lane = lanes[car.lane];
    const line = toLine(car, lane);
    const committed = line < -4;
    let target = map.cruise;
    if (!committed && !mayEnter(state, car, lane)) {
      target = line <= 2 ? 0 : Math.min(map.cruise, Math.max(0, (line - 2) * APPROACH_K));
    }
    const queue = byLane[car.lane];
    const index = queue ? queue.indexOf(car) : -1;
    if (queue && index > 0) {
      const ahead = queue[index - 1];
      if (ahead) {
        const gap = (ahead.p - car.p) * lane.dir - CAR_LEN;
        if (gap < GAP) target = Math.min(target, gap <= 2 ? 0 : Math.max(0, (gap - 2) * FOLLOW_K));
      }
    }
    const rate = target < car.v ? BRAKE : ACCEL;
    car.v += (target - car.v) * Math.min(1, rate * dt);
    if (car.v < 1 && target === 0) car.v = 0;
    car.p += car.v * dt * lane.dir;
  }

  if (!state.crash && !state.cheats.ghost) {
    for (let i = 0; i < state.cars.length && !state.crash; i += 1) {
      const a = state.cars[i];
      if (!a) continue;
      const laneA = lanes[a.lane];
      for (let j = i + 1; j < state.cars.length && !state.crash; j += 1) {
        const b = state.cars[j];
        if (!b) continue;
        const laneB = lanes[b.lane];
        if (laneA.axis === laneB.axis) continue;
        const rectA = carRect(a, laneA);
        const rectB = carRect(b, laneB);
        if (overlaps(rectA, rectB, 2)) {
          state.crash = true;
          state.crashPos = {
            x: (rectA.x + rectA.w / 2 + rectB.x + rectB.w / 2) / 2,
            y: (rectA.y + rectA.h / 2 + rectB.y + rectB.h / 2) / 2,
          };
        }
      }
    }
  }

  if (!state.gridlock && !state.cheats.noJam) {
    for (const key of LANE_KEYS) {
      const waiting = state.cars.filter((car) => car.lane === key && toLine(car, lanes[key]) > -2).length;
      if (waiting >= map.gridlock) {
        state.gridlock = true;
        state.jamLane = key;
      }
    }
  }

  state.cars = state.cars.filter((car) => {
    const lane = lanes[car.lane];
    const end = lane.axis === "v" ? map.h : map.w;
    const gone = lane.dir === 1 ? car.p - CAR_LEN > end + 70 : car.p + CAR_LEN < -70;
    if (gone) {
      state.passed += 1;
      state.scores[state.controller === 0 ? 0 : 1] += 1;
    }
    return !gone;
  });
}

/** Starts a yellow phase; fast cars near the line become yellow runners. */
export function switchLights(state: TrafficState, map: TrafficMap, lanes: LaneTable): boolean {
  if (state.yellow > 0) return false;
  state.yellow = map.yellow;
  for (const key of LANE_KEYS) {
    const lane = lanes[key];
    if ((lane.axis === "v") !== (state.green === "ns")) continue;
    const candidates = state.cars
      .filter(
        (car) =>
          car.lane === key &&
          car.v > RUNNER_MIN_V &&
          toLine(car, lane) < RUNNER_WINDOW &&
          toLine(car, lane) > -4,
      )
      .sort((a, b) => toLine(a, lane) - toLine(b, lane));
    const runner = candidates[0];
    if (runner) runner.runner = true;
  }
  return true;
}

/**
 * Shared brain used by the map validator (skill 1), the duel bot (0.95) and
 * the autopilot cheat (1). True when the red approach deserves the green.
 */
export function shouldSwitch(state: TrafficState, map: TrafficMap, lanes: LaneTable): boolean {
  if (state.yellow > 0) return false;
  const span = map.roadW + 2 * map.pad + CAR_LEN + 10;
  const greenKeys: readonly LaneKey[] = state.green === "ns" ? ["sb", "nb"] : ["wb", "eb"];
  const redKeys: readonly LaneKey[] = state.green === "ns" ? ["wb", "eb"] : ["sb", "nb"];
  for (const car of state.cars) {
    if (!greenKeys.includes(car.lane)) continue;
    const past = -toLine(car, lanes[car.lane]);
    if ((past > 4 && past < span) || (past > -100 && past <= 4 && car.v > RUNNER_MIN_V)) return false;
  }
  const demand = (keys: readonly LaneKey[]): number =>
    state.cars.filter((car) => keys.includes(car.lane) && toLine(car, lanes[car.lane]) > -2).length;
  const greenDemand = demand(greenKeys);
  const redDemand = demand(redKeys);
  let redMax = 0;
  for (const key of redKeys) {
    const count = state.cars.filter((car) => car.lane === key && toLine(car, lanes[key]) > -2).length;
    if (count > redMax) redMax = count;
  }
  return (
    (greenDemand === 0 && redDemand > 0) ||
    redDemand >= greenDemand + 2 ||
    (state.greenFor > 7000 && redDemand >= 2) ||
    (redMax >= map.gridlock - 2 && redDemand > greenDemand)
  );
}

export function decideSwitch(
  state: TrafficState,
  map: TrafficMap,
  lanes: LaneTable,
  skill: number,
  rnd: () => number,
): boolean {
  if (!shouldSwitch(state, map, lanes)) return false;
  return rnd() < skill ? switchLights(state, map, lanes) : false;
}

/* ----------------------- validator / hint controller ----------------------- */

/** Deep copy of the mutable simulation state, used for crash-safe lookahead. */
export function cloneState(state: TrafficState): TrafficState {
  return {
    ...state,
    cars: state.cars.map((car) => ({ ...car })),
    pending: state.pending.map((pending) => ({ ...pending })),
    spawnIn: { ...state.spawnIn },
    scores: [state.scores[0], state.scores[1]],
    cheats: { ...state.cheats },
  };
}

/** Red approach deserves the green (validator/hint policy). */
export function wantsSwitch(state: TrafficState, lanes: LaneTable): boolean {
  const redKeys: readonly LaneKey[] = state.green === "ns" ? ["wb", "eb"] : ["sb", "nb"];
  let redMax = 0;
  let redDemand = 0;
  for (const key of redKeys) {
    const waiting = state.cars.filter((car) => car.lane === key && toLine(car, lanes[key]) > -2).length;
    redDemand += waiting;
    if (waiting > redMax) redMax = waiting;
  }
  return redMax >= 4 || (state.greenFor >= 4000 && redDemand > 0);
}

/** Simulates the yellow + clearance window on a copy and reports a crash. */
export function switchCrashes(
  state: TrafficState,
  map: TrafficMap,
  lanes: LaneTable,
  horizonMs = map.yellow + 2400,
): boolean {
  const copy = cloneState(state);
  if (!switchLights(copy, map, lanes)) return true;
  for (let elapsed = 0; elapsed < horizonMs; elapsed += 60) {
    stepSim(copy, map, lanes, 60);
    if (copy.crash) return true;
  }
  return false;
}

/** A switch that will not produce a crash during the yellow window. */
export function safeToSwitch(state: TrafficState, map: TrafficMap, lanes: LaneTable): boolean {
  return state.yellow <= 0 && !switchCrashes(state, map, lanes);
}

/** Pure recommendation for the hint button. */
export interface Hint {
  switchNow: boolean;
  text: string;
}

export function hintFor(state: TrafficState, map: TrafficMap, lanes: LaneTable): Hint {
  if (state.phase !== "running") {
    return { switchNow: false, text: "Press Space (or Start) to open the junction." };
  }
  if (state.yellow > 0) {
    return { switchNow: false, text: "Yellow - let the crossing clear before the next switch." };
  }
  const greenLabel = state.green === "ns" ? "N-S" : "E-W";
  if (wantsSwitch(state, lanes)) {
    if (safeToSwitch(state, map, lanes)) {
      return { switchNow: true, text: `Switch now - the ${greenLabel === "N-S" ? "E-W" : "N-S"} approach is waiting.` };
    }
    return { switchNow: false, text: "Wait - a car is still crossing. Switch once the junction clears." };
  }
  return { switchNow: false, text: `Hold - ${greenLabel} has green and the other approach is light.` };
}

export function evaluateEnd(state: TrafficState): OverInfo | null {
  if (state.phase !== "running") return null;
  const map = state.map;
  const duel = state.mode !== "solo";
  let over: OverInfo | null = null;
  if (state.crash) {
    over = { kind: "crash", fault: state.controller, winner: duel ? 1 - state.controller : null };
  } else if (state.gridlock) {
    over = { kind: "jam", fault: state.controller, winner: duel ? 1 - state.controller : null };
  } else if (state.passed >= map.target) {
    over = {
      kind: "win",
      fault: -1,
      winner: duel ? (state.scores[0] === state.scores[1] ? -1 : state.scores[0] > state.scores[1] ? 0 : 1) : null,
    };
  }
  if (!over) return null;
  state.over = over;
  state.phase = "over";
  return over;
}

/** One authority tick: spawns, simulation, duel shift/bot, autopilot, end check. */
export function stepGame(state: TrafficState, dtMs: number, rnd: () => number): void {
  const map = state.map;
  const lanes = lanesFor(map);
  if (!state.cheats.freeze) stepSpawns(state, map, lanes, dtMs, rnd);
  stepSim(state, map, lanes, dtMs);
  if (state.mode !== "solo") {
    state.shiftLeft -= dtMs;
    if (state.shiftLeft <= 0) {
      state.controller = 1 - state.controller;
      state.shiftLeft += SHIFT_MS;
    }
  }
  if (state.mode === "duel" && state.controller === 1) {
    state.botIn -= dtMs;
    if (state.botIn <= 0) {
      decideSwitch(state, map, lanes, 0.95, rnd);
      state.botIn = 520 + rnd() * 420;
    }
  }
  if (state.cheats.auto && (state.mode === "solo" || state.controller === 0)) {
    state.autoIn -= dtMs;
    if (state.autoIn <= 0) {
      decideSwitch(state, map, lanes, 1, rnd);
      state.autoIn = 300;
    }
  }
  evaluateEnd(state);
}

/* ------------------------------- generation ------------------------------- */

/** Legacy genEndlessMap: deterministic endless scenario from the level number. */
export function genEndlessMap(level: number): TrafficLevelDef {
  const seed = (level * 1103515245 + 12345) >>> 0;
  const rng = mulberry32(seed);
  const t = Math.min(1, (level - 101) / 120);
  const roadW = [104, 120][Math.floor(rng() * 2)] ?? 104;
  const def: TrafficLevelDef = {
    id: level,
    name: `${NAME_A[Math.floor(rng() * NAME_A.length)] ?? "Maple"} ${NAME_B[Math.floor(rng() * NAME_B.length)] ?? "Junction"}`,
    theme: Math.floor(rng() * THEMES.length),
    seed,
    roadW,
    pad: Math.round((10 + rng() * 8) * 10) / 10,
    cx: Math.round((480 + (rng() - 0.5) * 120) * 10) / 10,
    cy: Math.round((410 + (rng() - 0.5) * 90) * 10) / 10,
    cruise: Math.round((84 + rng() * 10 + t * 8) * 10) / 10,
    yellow: Math.round(860 - t * 60 - rng() * 40),
    gridlock: rng() < 0.35 ? 5 : 6,
    target: Math.min(70, 42 + Math.floor((level - 101) * 0.6) + Math.floor(rng() * 6)),
    bases: { sb: 0, nb: 0, wb: 0, eb: 0 },
    burstChance: Math.min(0.38, 0.24 + t * 0.1 + rng() * 0.04),
    burstMax: rng() < 0.4 ? 3 : 2,
    rampMin: Math.max(0.5, 0.68 - t * 0.1),
    event: ["rush-hour", "platoon", "cross-surge", "staggered"][Math.floor(rng() * 4)] ?? "steady",
    timeLimitMs: 0,
  };
  const bias = 0.72 + rng() * 0.7;
  const hot = LANE_KEYS[Math.floor(rng() * 4)] ?? "sb";
  const baseMin = Math.round(6200 - t * 900);
  for (const key of LANE_KEYS) {
    let base = baseMin + rng() * 1800;
    if (key === "sb" || key === "nb") base *= bias;
    if (key === hot) base *= 0.78;
    def.bases[key] = Math.max(3800, Math.round(base));
  }
  return def;
}

/**
 * Headless proof: a competent controller must be able to win this map.
 * Ported from the legacy validateMap, but the controller only switches when
 * the red approach is pressing and a lookahead proves the yellow is crash-free
 * (the legacy bot gridlocked on 30 of the 100 handcrafted maps).
 */
export function validateMap(map: TrafficMap): boolean {
  const rng = mulberry32((map.seed ^ 0x9e3779b9) >>> 0);
  const lanes = lanesFor(map);
  const state = makeState(map, { mode: "solo", phase: "running", level: map.level });
  let cooldown = 0;
  while (state.time < 300000) {
    stepSpawns(state, map, lanes, 60, rng);
    stepSim(state, map, lanes, 60);
    cooldown -= 60;
    if (cooldown <= 0) {
      cooldown = 100;
      if (wantsSwitch(state, lanes) && safeToSwitch(state, map, lanes)) {
        switchLights(state, map, lanes);
      }
    }
    if (state.crash || state.gridlock) return false;
    if (state.passed >= map.target) return true;
  }
  return false;
}

/**
 * Endless 101+: generate, validate and relax until the autopilot can win,
 * exactly like the legacy buildMapForLevel. Always returns plain data.
 */
export function generateEndlessLevel(level: number): TrafficLevelDef {
  const def = genEndlessMap(level);
  for (let attempt = 0; attempt < 12; attempt += 1) {
    if (validateMap(mapFromDef(def, level))) return def;
    for (const key of LANE_KEYS) def.bases[key] = Math.round(def.bases[key] * 1.12);
    def.burstChance *= 0.8;
    def.cruise = Math.max(70, def.cruise - 2);
  }
  def.bases = { sb: 8600, nb: 8600, wb: 8600, eb: 8600 };
  def.burstChance = 0;
  def.burstMax = 2;
  def.gridlock = Math.max(def.gridlock, 6);
  return def;
}

/* -------------------------------- helpers -------------------------------- */

/** Number of cars queued before each stop line (HUD queue chip). */
export function queueCounts(state: TrafficState, lanes: LaneTable): Record<LaneKey, number> {
  const counts: Record<LaneKey, number> = { sb: 0, nb: 0, wb: 0, eb: 0 };
  for (const key of LANE_KEYS) {
    counts[key] = state.cars.filter((car) => car.lane === key && toLine(car, lanes[key]) > -2).length;
  }
  return counts;
}

export function longestQueue(state: TrafficState, lanes: LaneTable): number {
  const counts = queueCounts(state, lanes);
  return Math.max(counts.sb, counts.nb, counts.wb, counts.eb);
}

/** Legacy demandStars for the intro card. */
export function demandStars(map: TrafficMap): string {
  let util = 0;
  for (const key of LANE_KEYS) util += (1000 / map.bases[key]) * ((1.5 * (CAR_LEN + GAP)) / map.cruise);
  const n = util < 0.32 ? 1 : util < 0.45 ? 2 : 3;
  return "\u25cf".repeat(n) + "\u25cb".repeat(3 - n);
}

/* ------------------------------- validation ------------------------------- */

/** Structural problems with a campaign payload; empty when it is fine. */
export function validateTrafficLevel(def: TrafficLevelDef): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(def.id) || def.id < 1) problems.push("id must be a positive integer.");
  if (!def.name.trim()) problems.push("name is empty.");
  if (!Number.isInteger(def.theme) || def.theme < 0 || def.theme >= THEMES.length) {
    problems.push(`theme must be 0-${THEMES.length - 1}.`);
  }
  if (!Number.isFinite(def.seed)) problems.push("seed must be finite.");
  if (!Number.isFinite(def.roadW) || def.roadW < 60 || def.roadW > VIEW_W / 2) {
    problems.push("roadW must be between 60 and half the view.");
  }
  if (!Number.isFinite(def.pad) || def.pad < 0 || def.pad > 60) problems.push("pad must be 0-60.");
  if (!Number.isFinite(def.cx) || def.cx < 120 || def.cx > VIEW_W - 120) {
    problems.push("cx must stay inside the view.");
  }
  if (!Number.isFinite(def.cy) || def.cy < 120 || def.cy > VIEW_H - 120) {
    problems.push("cy must stay inside the view.");
  }
  if (!Number.isFinite(def.cruise) || def.cruise <= 0) problems.push("cruise must be > 0.");
  if (!Number.isFinite(def.yellow) || def.yellow <= 0) problems.push("yellow must be > 0.");
  if (!Number.isInteger(def.gridlock) || def.gridlock < 2) problems.push("gridlock must be >= 2.");
  if (!Number.isInteger(def.target) || def.target < 1) problems.push("target must be a positive integer.");
  for (const key of LANE_KEYS) {
    const base = def.bases[key];
    if (!Number.isFinite(base) || base <= 0) problems.push(`bases.${key} must be > 0.`);
  }
  if (!Number.isFinite(def.burstChance) || def.burstChance < 0 || def.burstChance > 1) {
    problems.push("burstChance must be 0-1.");
  }
  if (!Number.isInteger(def.burstMax) || def.burstMax < 1) problems.push("burstMax must be >= 1.");
  if (!Number.isFinite(def.rampMin) || def.rampMin < 0 || def.rampMin > 1) {
    problems.push("rampMin must be 0-1.");
  }
  if (!Number.isFinite(def.timeLimitMs) || def.timeLimitMs < 0) problems.push("timeLimitMs must be >= 0.");
  if (!def.event.trim()) problems.push("event is empty.");
  return problems;
}
