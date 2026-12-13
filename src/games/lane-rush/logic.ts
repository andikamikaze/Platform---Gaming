/*
 * Pure Lane Rush rules, road model, traffic generator and collision physics,
 * ported from Gaming/lane-rush.js. No Phaser, no DOM: shared by the play
 * session, the Phaser scene, the campaign validator and the unit tests.
 *
 * The player drives up a four-lane road. Traffic rows are generated ahead
 * with a seeded RNG and every row always leaves one lane free, so a safe line
 * always exists. Collisions knock the car back and cost durability instead of
 * ending the run instantly.
 */

export const LANES = 4;
export const DEFAULT_DIST = 2000;
export const PX_PER_M = 10;
export const SPEED0 = 220;
export const SPEED_MAX = 520;
export const ROAD_X = 60;
export const LANE_W = 90;
export const TRACK_W = 480;
export const BOARD_H = 640;
export const SPAWN_AHEAD = 80;
export const DROP_BEHIND = 18;
export const BASE_CY = 556;
export const CAMPAIGN_LEVELS = 100;
/** Fixed simulation step used by the session and the headless solver. */
export const STEP_SECONDS = 1 / 60;

export type WeatherKind = "clear" | "rain" | "fog" | "night";
export type ObstacleKind = "normal" | "heavy" | "trucks";
export type OpponentKind = "none" | "bot-easy" | "bot" | "bot-fast";

export const WEATHERS: readonly WeatherKind[] = ["clear", "rain", "fog", "night"];
export const OBSTACLES: readonly ObstacleKind[] = ["normal", "heavy", "trucks"];
export const OPPONENTS: readonly OpponentKind[] = ["none", "bot-easy", "bot", "bot-fast"];

/** One campaign entry: the ported legacy level table shape. */
export interface LaneRushLevel {
  id: number;
  name: string;
  /** Race distance in metres. */
  dist: number;
  /** Soft par time in seconds (shown, not enforced). */
  targetTime: number;
  twoWay: boolean;
  seed: number;
  density: number;
  speedMod: number;
  weather: WeatherKind;
  obstacle: ObstacleKind;
  opp: OpponentKind;
  endless?: boolean;
}

export type RideId = "hatch" | "sport" | "muscle" | "suv" | "van";

export interface Ride {
  id: RideId;
  name: string;
  hp: number;
  top: number;
  handle: number;
  w: number;
  h: number;
  col: string;
}

/** Vehicles offered in the garage (legacy RIDES table). */
export const RIDES = [
  { id: "hatch", name: "Hatchback", hp: 100, top: 1.0, handle: 150, w: 42, h: 70, col: "#6366f1" },
  { id: "sport", name: "GT Sport", hp: 75, top: 1.14, handle: 110, w: 42, h: 66, col: "#ef4444" },
  { id: "muscle", name: "Muscle", hp: 110, top: 1.08, handle: 160, w: 44, h: 74, col: "#f59e0b" },
  { id: "suv", name: "SUV", hp: 150, top: 0.93, handle: 180, w: 46, h: 80, col: "#10b981" },
  { id: "van", name: "Van", hp: 130, top: 0.9, handle: 190, w: 46, h: 84, col: "#94a3b8" },
] as const satisfies readonly Ride[];

export function rideById(id: string): Ride {
  return RIDES.find((ride) => ride.id === id) ?? RIDES[0];
}

export interface TrafficType {
  id: string;
  w: number;
  h: number;
  f: readonly [number, number];
  mass: number;
  wt: number;
  col?: string;
}

/** Traffic mix (legacy TRAFFIC table): size, speed factor, mass and weight. */
export const TRAFFIC = [
  { id: "sedan", w: 42, h: 70, f: [0.55, 0.78], mass: 1.0, wt: 26 },
  { id: "taxi", w: 42, h: 70, f: [0.55, 0.75], mass: 1.0, wt: 12, col: "#fbbf24" },
  { id: "sport", w: 42, h: 64, f: [0.72, 0.92], mass: 0.9, wt: 10 },
  { id: "pickup", w: 44, h: 80, f: [0.5, 0.68], mass: 1.25, wt: 12 },
  { id: "van", w: 46, h: 86, f: [0.48, 0.65], mass: 1.4, wt: 12 },
  { id: "truck", w: 48, h: 112, f: [0.42, 0.58], mass: 1.9, wt: 10 },
  { id: "bus", w: 48, h: 132, f: [0.4, 0.55], mass: 2.3, wt: 8 },
  { id: "police", w: 44, h: 74, f: [0.68, 0.88], mass: 1.1, wt: 6, col: "#e5e7eb" },
] as const satisfies readonly TrafficType[];

export type TrafficKind = (typeof TRAFFIC)[number];

const PALETTE = [
  "#f87171",
  "#fb923c",
  "#fbbf24",
  "#a3e635",
  "#34d399",
  "#22d3ee",
  "#60a5fa",
  "#a78bfa",
  "#f472b6",
  "#94a3b8",
];

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Legacy one-decimal formatting for HUD times. */
export function formatTenths(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1);
}

/** Legacy mulberry32 seeded RNG. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function laneX(lane: number): number {
  return ROAD_X + LANE_W / 2 + lane * LANE_W;
}

/** Player speed in px/s at a given distance along the road. */
export function speedAt(distance: number, dist = DEFAULT_DIST): number {
  return SPEED0 + (SPEED_MAX - SPEED0) * Math.min(1, distance / Math.max(1, dist));
}

/** Vertical gap between traffic rows, shrinking as the level progresses. */
export function rowSpacing(distance: number, dist = DEFAULT_DIST): number {
  return 55 - 25 * Math.min(1, distance / Math.max(1, dist));
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function overlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function trafficOf(car: Pick<Car, "t">): TrafficType {
  return TRAFFIC[car.t] ?? TRAFFIC[0];
}

function pickType(random: () => number, obstacle: ObstacleKind): TrafficType {
  let total = 0;
  const weights = TRAFFIC.map((type) => {
    let weight = type.wt;
    if (obstacle === "heavy" && type.mass >= 1.4) weight *= 1.8;
    if (obstacle === "trucks" && (type.id === "truck" || type.id === "bus")) weight *= 2.2;
    if (obstacle === "heavy" && type.mass < 1) weight *= 0.8;
    total += weight;
    return weight;
  });
  let roll = random() * total;
  for (let index = 0; index < TRAFFIC.length; index += 1) {
    roll -= weights[index] ?? 0;
    if (roll < 0) return TRAFFIC[index] ?? TRAFFIC[0];
  }
  return TRAFFIC[0];
}

export interface CarHit {
  t: number;
  vx: number;
  vr: number;
}

export interface Car {
  id: number;
  lane: number;
  /** Distance along the road in metres. */
  d: number;
  /** Row distance this car was spawned with (used by the campaign validator). */
  row: number;
  /** Speed factor of this traffic type. */
  f: number;
  /** Index in TRAFFIC. */
  t: number;
  dir: 1 | -1;
  col: string;
  /** Current speed in px/s. */
  v: number;
  /** Knock-back offset in px. */
  hx: number;
  hit: CarHit | null;
}

export interface RacerInput {
  lane: number;
  thr: number;
}

/** One safe row recorded by the generator (used by the hint and the solver). */
export interface SafeRow {
  d: number;
  lane: number;
}

export interface Racer {
  vehicle: RideId;
  input: RacerInput;
  d: number;
  v: number;
  thr: number;
  lane: number;
  xf: number;
  lt: number;
  x: number;
  py: number;
  ang: number;
  kx: number;
  kvx: number;
  sv: number;
  hp: number;
  maxHp: number;
  inv: number;
  slow: number;
  wreck: boolean;
  wreckT: number;
  finished: boolean;
  finishT: number;
  unlockAt: number;
  cars: Car[];
  safeRows: SafeRow[];
}

export interface Fx {
  shake: number;
  flash: number;
}

export type RunPhase = "countdown" | "race" | "done";

export interface RunCheats {
  god: boolean;
  ghost: boolean;
  slow: boolean;
  auto: boolean;
}

export function emptyCheats(): RunCheats {
  return { god: false, ghost: false, slow: false, auto: false };
}

export interface RunOptions {
  level: LaneRushLevel;
  vehicle?: RideId;
  duel?: boolean;
  bot?: boolean;
  botSkill?: number;
}

interface RowGenerator {
  rng: () => number;
  nextD: number;
  path: number;
  id: number;
}

/** Bot skill per curated opponent label. */
export function botSkillFor(opp: OpponentKind): number {
  if (opp === "bot-fast") return 0.92;
  if (opp === "bot") return 0.74;
  if (opp === "bot-easy") return 0.56;
  return 0.64;
}

/**
 * One deterministic race: the player racer plus an optional bot racer, the
 * seeded traffic generators and the countdown/race/done state machine.
 */
export class LaneRushRun {
  readonly level: LaneRushLevel;
  readonly duel: boolean;
  readonly seed: number;
  racers: Racer[] = [];
  phase: RunPhase = "countdown";
  cd = 3;
  /** Race clock in milliseconds. */
  t = 0;
  winner: number | null = null;
  sides: number[] = [0];
  first = 0;
  stag = 0;
  goT = 0;
  cheats: RunCheats = emptyCheats();
  fx: Fx[] = [];

  private readonly gens: Array<RowGenerator | null>;
  private readonly botRng: () => number;
  private readonly botCd: number[];
  private readonly botSkill: number;
  private readonly botEnabled: boolean;

  constructor(options: RunOptions) {
    this.level = options.level;
    this.duel = Boolean(options.duel);
    this.seed = this.level.seed >>> 0;
    const layoutRng = mulberry32((this.seed ^ ((this.level.id * 2654435761) >>> 0)) >>> 0);
    this.sides = this.duel ? (layoutRng() < 0.5 ? [0, 1] : [1, 0]) : [0];
    this.first = layoutRng() < 0.5 ? 0 : 1;
    this.stag = 400 + Math.floor(layoutRng() * 500);
    const startLane = this.level.twoWay ? 2 + Math.floor(layoutRng() * 2) : 1 + Math.floor(layoutRng() * 2);

    const count = this.duel ? 2 : 1;
    for (let index = 0; index < count; index += 1) {
      const vehicle: RideId =
        index === 0
          ? options.vehicle ?? "hatch"
          : RIDES[((this.level.id + 2) % RIDES.length)]?.id ?? "sport";
      const ride = rideById(vehicle);
      this.racers.push({
        vehicle,
        input: { lane: startLane, thr: 0 },
        d: this.duel && index === this.first ? 6 : 0,
        v: 0,
        thr: 1,
        lane: startLane,
        xf: laneX(startLane),
        lt: 9999,
        x: laneX(startLane),
        py: BASE_CY,
        ang: 0,
        kx: 0,
        kvx: 0,
        sv: 0,
        hp: ride.hp,
        maxHp: ride.hp,
        inv: 0,
        slow: 0,
        wreck: false,
        wreckT: 0,
        finished: false,
        finishT: 0,
        unlockAt: this.duel ? (index === this.first ? 0 : this.stag) : 0,
        cars: [],
        safeRows: [],
      });
      this.fx.push({ shake: 0, flash: 0 });
    }

    this.gens = [this.makeGen(startLane), this.duel ? this.makeGen(startLane) : null];
    this.botRng = mulberry32((this.seed ^ 0x9e3779b9) >>> 0);
    this.botCd = [0, 0];
    this.botSkill = options.botSkill ?? botSkillFor(this.level.opp);
    this.botEnabled = Boolean(options.bot ?? this.duel);
  }

  get player(): Racer {
    return this.racers[0] ?? this.emptyRacer();
  }

  get done(): boolean {
    return this.phase === "done";
  }

  get rival(): Racer | null {
    return this.racers[1] ?? null;
  }

  private emptyRacer(): Racer {
    const ride = rideById("hatch");
    return {
      vehicle: "hatch",
      input: { lane: 1, thr: 0 },
      d: 0,
      v: 0,
      thr: 1,
      lane: 1,
      xf: laneX(1),
      lt: 9999,
      x: laneX(1),
      py: BASE_CY,
      ang: 0,
      kx: 0,
      kvx: 0,
      sv: 0,
      hp: ride.hp,
      maxHp: ride.hp,
      inv: 0,
      slow: 0,
      wreck: false,
      wreckT: 0,
      finished: false,
      finishT: 0,
      unlockAt: 0,
      cars: [],
      safeRows: [],
    };
  }

  private makeGen(startLane: number): RowGenerator {
    return { rng: mulberry32(this.seed), nextD: 70, path: startLane, id: 1 };
  }

  /* ------------------------------- simulation ------------------------------- */

  /** Advances the race by `dt` seconds (the session feeds fixed steps). */
  step(dt: number): void {
    if (this.phase === "countdown") {
      this.cd -= dt;
      for (const racer of this.racers) this.idleStep(racer, dt);
      if (this.cd <= 0) {
        this.cd = 0;
        this.phase = "race";
        this.t = 0;
        this.goT = 0.8;
        return;
      }
    } else if (this.phase === "race") {
      this.t += dt * 1000;
      this.racers.forEach((_racer, index) => this.stepTrack(index, dt));
      this.checkEnd();
    }

    this.goT = Math.max(0, this.goT - dt);
    for (const entry of this.fx) {
      entry.shake *= Math.pow(0.001, dt);
      entry.flash = Math.max(0, entry.flash - dt * 3);
    }
  }

  setLane(index: number, lane: number): void {
    const racer = this.racers[index];
    if (!racer) return;
    const next = clamp(Math.round(lane), 0, LANES - 1);
    racer.input.lane = next;
    if (next === racer.lane) return;
    racer.xf = racer.x - racer.kx;
    racer.lane = next;
    racer.lt = 0;
  }

  setThrottle(index: number, thr: number): void {
    const racer = this.racers[index];
    if (!racer) return;
    racer.input.thr = clamp(Math.round(thr), -1, 1);
  }

  /** Lane of the nearest not-yet-reached guaranteed-safe row. */
  nextSafeLane(index: number): number {
    const racer = this.racers[index];
    if (!racer) return 1;
    let best: SafeRow | null = null;
    for (const row of racer.safeRows) {
      if (row.d < racer.d - 6) continue;
      if (!best || row.d < best.d) best = row;
    }
    return best?.lane ?? racer.lane;
  }

  /** Upcoming safe rows inside a distance window, for the hint overlay. */
  safeRowsAhead(index: number, fromD: number, toD: number): SafeRow[] {
    const racer = this.racers[index];
    if (!racer) return [];
    return racer.safeRows.filter((row) => row.d >= fromD && row.d <= toD);
  }

  progressOf(index: number): number {
    const racer = this.racers[index];
    if (!racer) return 0;
    return clamp(Math.min(this.level.dist, racer.d) / this.level.dist, 0, 1);
  }

  hpFraction(index: number): number {
    const racer = this.racers[index];
    if (!racer || racer.maxHp <= 0) return 0;
    return clamp(racer.hp / racer.maxHp, 0, 1);
  }

  private idleStep(racer: Racer, dt: number): void {
    const ride = rideById(racer.vehicle);
    racer.lt += dt * 1000;
    const k = Math.min(1, racer.lt / ride.handle);
    const e = 1 - Math.pow(1 - k, 3);
    racer.x = clamp(
      racer.xf + (laneX(racer.lane) - racer.xf) * e,
      ROAD_X + ride.w / 2 + 2,
      ROAD_X + 360 - ride.w / 2 - 2,
    );
    racer.py = BASE_CY;
    racer.ang = 0;
    racer.v = 0;
  }

  private stepTrack(index: number, dt: number): void {
    const racer = this.racers[index];
    if (!racer) return;
    const ride = rideById(racer.vehicle);
    racer.inv = Math.max(0, racer.inv - dt * 1000);
    racer.slow = Math.max(0, racer.slow - dt * 1000);
    if (racer.finished) {
      racer.v *= Math.pow(0.1, dt);
      racer.d += racer.v * dt;
      return;
    }
    if (racer.wreck) {
      racer.wreckT = Math.max(0, racer.wreckT - dt);
      racer.v *= Math.pow(0.05, dt);
      racer.d += racer.v * dt;
      racer.ang += racer.sv * dt;
      racer.sv *= Math.pow(0.3, dt);
      return;
    }

    if (this.botEnabled && index === 1) this.botThink(index, dt, false);
    else if (index === 0 && this.cheats.auto) this.botThink(index, dt, true);

    const locked = this.t < racer.unlockAt;
    const target = 1 + 0.32 * racer.input.thr;
    racer.thr += (target - racer.thr) * Math.min(1, dt * 3.5);
    const dist = this.level.dist;
    const speedMod = this.level.speedMod;
    let speed = speedAt(racer.d, dist) * ride.top * racer.thr * speedMod * (racer.slow > 0 ? 0.55 : 1);
    if (locked) speed = 0;
    racer.v = speed / PX_PER_M;
    racer.d += racer.v * dt;
    racer.lt += dt * 1000;

    const k = Math.min(1, racer.lt / ride.handle);
    const e = 1 - Math.pow(1 - k, 3);
    racer.kvx += (-racer.kx * 26 - racer.kvx * 7) * dt;
    racer.kx += racer.kvx * dt;
    const baseX = racer.xf + (laneX(racer.lane) - racer.xf) * e;
    racer.x = clamp(
      baseX + racer.kx,
      ROAD_X + ride.w / 2 + 2,
      ROAD_X + 360 - ride.w / 2 - 2,
    );
    racer.py = clamp(BASE_CY - (racer.thr - 1) * 130, 470, 594);
    const tilt = clamp((laneX(racer.lane) - baseX) * 0.12, -14, 14);
    racer.sv += (-(racer.ang - tilt) * 30 - racer.sv * 6) * dt;
    racer.ang += racer.sv * dt;

    this.spawnRows(index, racer);
    const trafficSpeed =
      speedAt(racer.d, dist) * speedMod * (index === 0 && this.cheats.slow ? 0.45 : 1);
    this.stepTraffic(index, dt, trafficSpeed);

    if (racer.inv <= 0 && !(index === 0 && this.cheats.ghost)) {
      const rect: Rect = {
        x: racer.x - ride.w / 2 + 3,
        y: racer.py - ride.h / 2 + 3,
        w: ride.w - 6,
        h: ride.h - 6,
      };
      for (const car of racer.cars) {
        if (car.hit) continue;
        if (overlap(rect, this.trafficRect(car, racer))) {
          this.hitCar(index, racer, car);
          break;
        }
      }
    }

    const effective = racer.d + (BASE_CY - racer.py) / PX_PER_M;
    if (effective >= dist) {
      racer.finished = true;
      racer.finishT = this.t;
      racer.d = dist;
    }
    racer.cars = racer.cars.filter((car) => {
      if (car.hit) return car.hit.t < 1.1;
      return car.dir > 0 ? racer.d - car.d < DROP_BEHIND : car.d > racer.d - 30;
    });
    racer.safeRows = racer.safeRows.filter((row) => row.d > racer.d - 40);
  }

  /* --------------------------- traffic generation --------------------------- */

  private spawnRows(index: number, racer: Racer): void {
    const generator = this.gens[index];
    if (!generator) return;
    const dist = this.level.dist;
    while (generator.nextD - racer.d < SPAWN_AHEAD && generator.nextD < dist - 20) {
      const progress = generator.nextD / dist;
      const random = generator.rng;
      const roll = random();
      const stepDir = roll < 0.3 ? -1 : roll < 0.6 ? 0 : 1;
      generator.path = clamp(generator.path + stepDir, this.level.twoWay ? 2 : 0, LANES - 1);
      const density = clamp(this.level.density, 0.7, 1.7);
      const maxCars = this.level.twoWay ? 2 : progress < 0.25 ? 1 : progress < 0.65 ? 2 : 3;
      const count = Math.min(1 + Math.floor(random() * maxCars * (0.85 + density * 0.2)), maxCars);
      const others = [0, 1, 2, 3].filter((lane) => lane !== generator.path);
      for (let k = others.length - 1; k > 0; k -= 1) {
        const j = Math.floor(random() * (k + 1));
        const a = others[k];
        const b = others[j];
        if (a !== undefined && b !== undefined) {
          others[k] = b;
          others[j] = a;
        }
      }
      let lanes = others.slice(0, count);
      if (this.level.twoWay) {
        const oncoming = lanes.filter((lane) => lane < 2);
        if (oncoming.length > 1) {
          lanes = lanes.filter((lane) => lane >= 2).concat(oncoming.slice(0, 1));
        }
      }
      racer.safeRows.push({ d: generator.nextD, lane: generator.path });
      for (const lane of lanes) {
        const type = pickType(random, this.level.obstacle);
        racer.cars.push({
          id: generator.id,
          lane,
          d: generator.nextD + (random() * 6 - 3),
          row: generator.nextD,
          f: type.f[0] + random() * (type.f[1] - type.f[0]),
          t: Math.max(0, TRAFFIC.findIndex((kind) => kind.id === type.id)),
          dir: this.level.twoWay && lane < 2 ? -1 : 1,
          col: type.col ?? PALETTE[Math.floor(random() * PALETTE.length)] ?? "#94a3b8",
          v: 0,
          hx: 0,
          hit: null,
        });
        generator.id += 1;
      }
      const densityDivider = clamp(this.level.density, 0.7, 1.7);
      generator.nextD +=
        (rowSpacing(generator.nextD, dist) * (this.level.twoWay ? 1.2 : 1)) / densityDivider;
    }
  }

  private stepTraffic(index: number, dt: number, speed: number): void {
    const racer = this.racers[index];
    if (!racer) return;
    const buckets: Car[][] = Array.from({ length: 8 }, () => []);
    for (const car of racer.cars) {
      if (car.hit) continue;
      const bucket = buckets[car.lane * 2 + (car.dir > 0 ? 1 : 0)];
      bucket?.push(car);
    }
    for (let b = 0; b < 8; b += 1) {
      const queue = buckets[b];
      if (!queue) continue;
      const dir = b % 2 ? 1 : -1;
      queue.sort((a, c) => (dir > 0 ? c.d - a.d : a.d - c.d));
      for (let j = 0; j < queue.length; j += 1) {
        const car = queue[j];
        if (!car) continue;
        let v = car.f * speed * dir;
        if (j > 0) {
          const ahead = queue[j - 1];
          if (ahead) {
            const minGap = (trafficOf(ahead).h + trafficOf(car).h) / (2 * PX_PER_M) + 3;
            if (Math.abs(ahead.d - car.d) < minGap) {
              v = dir > 0 ? Math.min(v, ahead.v) : Math.max(v, ahead.v);
            }
          }
        }
        car.v = v;
        car.d += (v / PX_PER_M) * dt;
      }
    }
    for (const car of racer.cars) {
      if (!car.hit) continue;
      car.hit.t += dt;
      car.hit.vx *= Math.pow(0.05, dt);
      car.hx = clamp(car.hx + car.hit.vx * dt, -70, 70);
      car.v *= Math.pow(0.2, dt);
      car.d += (car.v / PX_PER_M) * dt;
    }
  }

  private trafficRect(car: Car, racer: Racer): Rect {
    const type = trafficOf(car);
    const cy = BASE_CY - (car.d - racer.d) * PX_PER_M;
    const cx = laneX(car.lane) + car.hx;
    return { x: cx - type.w / 2 + 3, y: cy - type.h / 2 + 3, w: type.w - 6, h: type.h - 6 };
  }

  private hitCar(index: number, racer: Racer, car: Car): void {
    const type = trafficOf(car);
    const rel = Math.abs(racer.v - car.v / PX_PER_M);
    const god = index === 0 && this.cheats.god;
    const damage = god ? 0 : clamp(Math.round(rel * type.mass * 1.2), 6, 45);
    racer.hp = Math.max(0, racer.hp - damage);
    const sign = racer.x >= laneX(car.lane) ? 1 : -1;
    racer.kvx += sign * clamp(80 + rel * 6, 80, 280);
    racer.sv += sign * clamp(120 + rel * 8, 120, 520);
    racer.slow = 650;
    racer.inv = 850;
    car.hit = {
      t: 0,
      vx: -sign * clamp(60 + rel * 4, 60, 240),
      vr: sign * (160 + rel * 6),
    };
    car.v *= 0.35;
    const fx = this.fx[index];
    if (fx) {
      fx.shake = Math.min(16, 5 + rel * 0.35);
      fx.flash = 1;
    }
    if (racer.hp <= 0) {
      racer.wreck = true;
      racer.wreckT = 0.95;
      racer.sv = sign * 560;
      if (fx) fx.shake = 18;
    }
  }

  /* ---------------------------------- bot ----------------------------------- */

  private botThink(index: number, dt: number, perfect: boolean): void {
    this.botCd[index] = (this.botCd[index] ?? 0) - dt;
    if ((this.botCd[index] ?? 0) > 0) return;
    const skill = perfect ? 1 : this.botSkill;
    this.botCd[index] =
      perfect ? 0.09 : 0.16 + (1 - skill) * 0.1 + this.botRng() * 0.14;
    const racer = this.racers[index];
    if (!racer) return;
    const threat = (lane: number): number => {
      let min = 1e9;
      for (const car of racer.cars) {
        if (car.hit || car.lane !== lane) continue;
        const gap = car.d - racer.d;
        if (gap < -4) continue;
        const closing =
          car.dir < 0
            ? racer.v + Math.abs(car.v) / PX_PER_M
            : Math.max(0.1, racer.v - car.v / PX_PER_M);
        const ttc = gap / closing;
        min = Math.min(min, car.dir < 0 ? ttc * 0.5 : ttc);
      }
      return min;
    };
    const current = threat(racer.lane);
    if (current < 2.2 && (perfect || this.botRng() > 0.07 + (1 - skill) * 0.2)) {
      let bestLane = racer.lane;
      let bestScore = current;
      for (const lane of [racer.lane - 1, racer.lane + 1]) {
        if (lane < 0 || lane > 3) continue;
        if (this.level.twoWay && lane < 2 && !perfect) continue;
        const score = threat(lane);
        if (score > bestScore + 0.4) {
          bestScore = score;
          bestLane = lane;
        }
      }
      if (bestLane !== racer.lane) this.setLane(index, bestLane);
    }
    racer.input.thr = current > 3.5 ? 1 : current < 1.1 ? -1 : 0;
  }

  /* --------------------------------- ending --------------------------------- */

  private checkEnd(): void {
    if (this.phase !== "race") return;
    if (!this.duel) {
      const player = this.racers[0];
      if (!player) return;
      if (player.finished) this.finish(0);
      else if (player.wreck && player.wreckT <= 0) this.finish(-1);
      return;
    }
    const [a, b] = this.racers;
    if (!a || !b) return;
    if (a.finished || b.finished) {
      if (a.finished && b.finished) this.finish(a.finishT <= b.finishT ? 0 : 1);
      else this.finish(a.finished ? 0 : 1);
    } else if ((a.wreck && a.wreckT <= 0) || (b.wreck && b.wreckT <= 0)) {
      this.finish(a.wreck && b.wreck ? -1 : a.wreck ? 1 : 0);
    }
  }

  private finish(winner: number): void {
    this.phase = "done";
    this.winner = winner;
  }
}

/* ------------------------------- validation -------------------------------- */

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: LaneRushLevel): string[] {
  const problems: string[] = [];
  const finite = (value: number): boolean => Number.isFinite(value);

  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!finite(level.dist) || level.dist < 400 || level.dist > 20000) {
    problems.push(`Distance ${level.dist} must be between 400 and 20000 m.`);
  }
  if (!finite(level.targetTime) || level.targetTime <= 0) {
    problems.push("Target time must be a positive number.");
  }
  if (typeof level.twoWay !== "boolean") problems.push("twoWay must be a boolean.");
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) {
    problems.push("Seed must be an unsigned 32-bit integer.");
  }
  if (!finite(level.density) || level.density < 0.7 || level.density > 1.7) {
    problems.push(`Density ${level.density} must be between 0.7 and 1.7.`);
  }
  if (!finite(level.speedMod) || level.speedMod < 0.75 || level.speedMod > 1.35) {
    problems.push(`Speed modifier ${level.speedMod} must be between 0.75 and 1.35.`);
  }
  if (!WEATHERS.includes(level.weather)) problems.push(`Unknown weather "${String(level.weather)}".`);
  if (!OBSTACLES.includes(level.obstacle)) problems.push(`Unknown obstacle "${String(level.obstacle)}".`);
  if (!OPPONENTS.includes(level.opp)) problems.push(`Unknown opponent "${String(level.opp)}".`);
  return problems;
}

export interface SimulationResult {
  finished: boolean;
  wrecked: boolean;
  timeMs: number;
  hp: number;
  maxHp: number;
  progress: number;
}

interface LaneChoice {
  lane: number;
  ttc: number;
}

/**
 * Lane choice for the diagnostic driver: prefer the guaranteed-safe lane
 * while dodging any car with a short time-to-collision. Traffic from older
 * rows can drift into the lane that is safe for a newer row, so both matter.
 */
function driverChoice(run: LaneRushRun): LaneChoice {
  const racer = run.racers[0];
  if (!racer) return { lane: 1, ttc: 0 };
  const safe = run.nextSafeLane(0);
  const ride = rideById(racer.vehicle);
  const threat = (lane: number): number => {
    let min = 1e9;
    for (const horizon of [0, 0.4, 0.8]) {
      const playerD = racer.d + (BASE_CY - racer.py) / PX_PER_M + racer.v * horizon;
      for (const car of racer.cars) {
        if (car.hit || car.lane !== lane) continue;
        const type = TRAFFIC[car.t] ?? TRAFFIC[0];
        const carD = car.d + (car.v / PX_PER_M) * horizon;
        const gap = carD - type.h / 2 / PX_PER_M - (playerD + ride.h / 2 / PX_PER_M);
        const closing =
          car.dir < 0
            ? racer.v + Math.abs(car.v) / PX_PER_M
            : Math.max(0.1, racer.v - car.v / PX_PER_M);
        min = Math.min(min, Math.max(0, gap) / closing + horizon);
      }
    }
    return min;
  };
  const score = (lane: number): number => Math.min(threat(lane), 8) + (lane === safe ? 0.4 : 0);
  let lane = racer.lane;
  let best = score(lane);
  for (let candidate = 0; candidate < LANES; candidate += 1) {
    if (Math.abs(candidate - racer.lane) > 1) continue;
    if (run.level.twoWay && candidate < 2) continue;
    const value = score(candidate);
    if (value > best + 0.05) {
      best = value;
      lane = candidate;
    }
  }
  return { lane, ttc: threat(lane) };
}

/**
 * Diagnostic headless run: a competent driver plays the level with the real
 * physics. Used by the tests to show the road is playable. A race is skill
 * based, so the campaign validator uses analyseSafeLine() instead.
 */
export function simulateLevel(level: LaneRushLevel, maxSeconds = 240): SimulationResult {
  const run = new LaneRushRun({ level, vehicle: "suv", duel: false });
  const steps = Math.ceil(maxSeconds / STEP_SECONDS);
  for (let stepIndex = 0; stepIndex < steps && !run.done; stepIndex += 1) {
    const racer = run.racers[0];
    if (!racer) break;
    const choice = driverChoice(run);
    run.setLane(0, choice.lane);
    racer.input.thr = choice.ttc < 2 ? -1 : choice.ttc < 4 ? 0 : 1;
    run.step(STEP_SECONDS);
  }
  const racer = run.racers[0];
  return {
    finished: racer?.finished ?? false,
    wrecked: racer?.wreck ?? false,
    timeMs: run.t,
    hp: racer?.hp ?? 0,
    maxHp: racer?.maxHp ?? 0,
    progress: run.progressOf(0),
  };
}

export interface SafeLineReport {
  solvable: boolean;
  rows: number;
  maxShift: number;
  minRowGap: number;
  reachedFinish: boolean;
  obstruction: boolean;
}

/**
 * Verifies the legacy fairness guarantee over the real generated traffic:
 * every row leaves at least one free lane, the safe lane shifts by at most
 * one lane per row, rows are far enough apart to change lane, and the safe
 * line spans the whole distance. Collisions are ignored (ghost) because this
 * checks the road layout, not the driver.
 */
export function analyseSafeLine(level: LaneRushLevel, maxSeconds = 240): SafeLineReport {
  const run = new LaneRushRun({ level, vehicle: "hatch", duel: false });
  run.cheats.ghost = true;
  const rows = new Map<number, number>();
  let maxShift = 0;
  let minRowGap = Number.POSITIVE_INFINITY;
  let obstruction = false;
  let previous: SafeRow | null = null;
  const steps = Math.ceil(maxSeconds / STEP_SECONDS);
  for (let stepIndex = 0; stepIndex < steps && !run.done; stepIndex += 1) {
    const racer = run.racers[0];
    if (!racer) break;
    run.setLane(0, run.nextSafeLane(0));
    racer.input.thr = 1;
    run.step(STEP_SECONDS);
    for (const row of racer.safeRows) {
      if (!rows.has(row.d)) {
        rows.set(row.d, row.lane);
        if (previous && row.d > previous.d) {
          maxShift = Math.max(maxShift, Math.abs(row.lane - previous.lane));
          minRowGap = Math.min(minRowGap, row.d - previous.d);
        }
        if (!previous || row.d > previous.d) previous = row;
      }
      const rowCars = racer.cars.filter((car) => car.row === row.d);
      if (rowCars.length >= LANES || rowCars.some((car) => car.lane === row.lane)) {
        obstruction = true;
      }
    }
  }
  const reachedFinish = run.player.finished;
  return {
    solvable: !obstruction && maxShift <= 1 && minRowGap >= 10 && reachedFinish,
    rows: rows.size,
    maxShift,
    minRowGap: Number.isFinite(minRowGap) ? minRowGap : 0,
    reachedFinish,
    obstruction,
  };
}

/**
 * A level is solvable when the generated road keeps the legacy guarantee: a
 * free lane in every row, a safe line that shifts at most one lane at a time
 * and runs the full distance. Invalid level data is never solvable.
 */
export function isLevelSolvable(level: LaneRushLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  return analyseSafeLine(level).solvable;
}

