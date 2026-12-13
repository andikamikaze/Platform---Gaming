/*
 * Pure Truck Simulator rules, pathfinding and collision physics, ported from
 * Gaming/truck-simulator.js. No Phaser, no DOM: shared by the play session,
 * the Phaser scene, the campaign validator and the unit tests.
 *
 * The player drives a truck around a 960x540 arena, picks up cargo and
 * delivers it to the green destination before the timer runs out. Levels 1-100
 * are handcrafted; 101+ comes from the deterministic endless generator.
 */

export const ARENA_W = 960;
export const ARENA_H = 540;
export const TRUCK_RADIUS = 18;
export const CAMPAIGN_TOTAL = 100;
export const MAX_LEVEL = 9999;
export const PICKUP_RADIUS = 45;
export const DROP_RADIUS = 55;
/** Legacy campaign spawn point (bottom-left corner, facing right). */
export const START_X = 80;
export const START_Y = 80;
export const START_ANGLE = 0;
/** Grid cell size used by the legacy solvability pathfinder. */
export const GRID = 20;

export interface Point {
  x: number;
  y: number;
}

/** Static trailer / container blocking the arena. */
export interface TrafficRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One delivery: pick the cargo up, then drop it at the destination. */
export interface TruckJob {
  cargo: Point;
  drop: Point;
}

/** One mission definition. Levels 1-100 are static; 101+ come from the generator. */
export interface TruckLevelDef {
  id: number;
  name: string;
  target: { deliveries: number };
  timeLimitSec: number;
  jobs: TruckJob[];
  traffic: TrafficRect[];
  speedMul: number;
  mods: { turn: number };
  note: string;
  endless?: boolean;
}

export interface TruckPose {
  x: number;
  y: number;
  angle: number;
  speed: number;
}

export interface TruckInput {
  up?: boolean;
  down?: boolean;
  left?: boolean;
  right?: boolean;
}

/** Legacy clampLevel: 1..9999, NaN becomes 1. */
export function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return n < 1 ? 1 : n > MAX_LEVEL ? MAX_LEVEL : n;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/* ----------------------------- seeded RNG ------------------------------- */

/** Legacy mulberry32: deterministic stream, never Math.random(). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------- physics -------------------------------- */

export function createTruckPose(x = START_X, y = START_Y, angle = START_ANGLE): TruckPose {
  return { x, y, angle, speed: 0 };
}

/**
 * Legacy resolveTraffic: the truck is a circle (radius 18) pushed out of every
 * trailer rectangle; each contact kills most of its speed.
 */
export function resolveTraffic(pose: TruckPose, traffic: readonly TrafficRect[]): TruckPose {
  let { x, y } = pose;
  let speed = pose.speed;
  for (const r of traffic) {
    const nearestX = Math.max(r.x, Math.min(x, r.x + r.w));
    const nearestY = Math.max(r.y, Math.min(y, r.y + r.h));
    const dx = x - nearestX;
    const dy = y - nearestY;
    const dist = Math.hypot(dx, dy);
    if (dist >= TRUCK_RADIUS) continue;
    if (dist < 0.001) {
      const left = x - r.x;
      const right = r.x + r.w - x;
      const top = y - r.y;
      const bottom = r.y + r.h - y;
      const min = Math.min(left, right, top, bottom);
      if (min === left) x = r.x - TRUCK_RADIUS;
      else if (min === right) x = r.x + r.w + TRUCK_RADIUS;
      else if (min === top) y = r.y - TRUCK_RADIUS;
      else y = r.y + r.h + TRUCK_RADIUS;
    } else {
      x = nearestX + (dx / dist) * TRUCK_RADIUS;
      y = nearestY + (dy / dist) * TRUCK_RADIUS;
    }
    speed *= 0.25;
  }
  return { x, y, angle: pose.angle, speed };
}

/**
 * Legacy updatePhysics: throttle/brake, frame-rate independent drag, speed
 * caps, steering that only bites while moving, then wall and traffic
 * resolution. `dt` is in seconds.
 */
export function stepTruck(
  pose: TruckPose,
  input: TruckInput,
  traffic: readonly TrafficRect[],
  speedMul = 1,
  turnMul = 1,
  dt = 1 / 60,
): TruckPose {
  const maxSpeed = 350 * (speedMul || 1);
  const acceleration = 250 * (speedMul || 1);
  const turnSpeed = 2.8 * (turnMul || 1);
  let { x, y, angle, speed } = pose;

  if (input.up) speed += acceleration * dt;
  if (input.down) speed -= acceleration * dt;
  /* Drag is 0.99 per 60 fps frame. */
  speed *= Math.pow(0.99, dt * 60);
  if (speed > maxSpeed) speed = maxSpeed;
  if (speed < -maxSpeed / 2) speed = -maxSpeed / 2;
  if (Math.abs(speed) < 2 && !input.up && !input.down) speed = 0;

  if (Math.abs(speed) > 15) {
    const dir = speed > 0 ? 1 : -1;
    if (input.left) angle -= turnSpeed * dt * dir;
    if (input.right) angle += turnSpeed * dt * dir;
  }

  x += Math.cos(angle) * speed * dt;
  y += Math.sin(angle) * speed * dt;
  x = Math.max(25, Math.min(ARENA_W - 25, x));
  y = Math.max(25, Math.min(ARENA_H - 25, y));

  return resolveTraffic({ x, y, angle, speed }, traffic);
}

/** Legacy cargo pickup test: the truck centre is within 45 px of the cargo. */
export function cargoInRange(truck: Point, cargo: Point): boolean {
  return distance(truck, cargo) < PICKUP_RADIUS;
}

/** Legacy drop-off test: the truck centre is within 55 px of the destination. */
export function destinationInRange(truck: Point, destination: Point): boolean {
  return distance(truck, destination) < DROP_RADIUS;
}

/* ----------------------------- pathfinding ------------------------------ */

interface HeapEntry {
  d: number;
  idx: number;
}

function heapPush(heap: HeapEntry[], entry: HeapEntry): void {
  heap.push(entry);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    const a = heap[parent];
    const b = heap[i];
    if (!a || !b || a.d <= b.d) break;
    heap[parent] = b;
    heap[i] = a;
    i = parent;
  }
}

function heapPop(heap: HeapEntry[]): HeapEntry | undefined {
  const top = heap[0];
  const last = heap.pop();
  if (heap.length > 0 && last) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
      let m = i;
      const left = heap[l];
      const right = heap[r];
      const current = heap[m];
      if (left && current && left.d < current.d) m = l;
      const mid = heap[m];
      if (right && mid && right.d < mid.d) m = r;
      if (m === i) break;
      const a = heap[m];
      const b = heap[i];
      if (!a || !b) break;
      heap[m] = b;
      heap[i] = a;
      i = m;
    }
  }
  return top;
}

const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

function clampCell(value: number, max: number): number {
  const n = Math.floor(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max - 1, n));
}

/**
 * Legacy pathLength: shortest 8-directional grid path between two points,
 * treating traffic rectangles (plus clearance) as walls. Returns the path
 * length in pixels, or -1 when unreachable.
 */
export function pathLength(
  from: Point,
  to: Point,
  traffic: readonly TrafficRect[] = [],
  clearance = 26,
): number {
  const cols = Math.ceil(ARENA_W / GRID);
  const rows = Math.ceil(ARENA_H / GRID);
  const blocked = new Uint8Array(cols * rows);

  for (let cy = 0; cy < rows; cy += 1) {
    for (let cx = 0; cx < cols; cx += 1) {
      const px = cx * GRID + GRID / 2;
      const py = cy * GRID + GRID / 2;
      for (const r of traffic) {
        if (
          px > r.x - clearance &&
          px < r.x + r.w + clearance &&
          py > r.y - clearance &&
          py < r.y + r.h + clearance
        ) {
          blocked[cy * cols + cx] = 1;
          break;
        }
      }
    }
  }

  const nearestFree = (cx: number, cy: number): [number, number] | null => {
    cx = clampCell(cx, cols);
    cy = clampCell(cy, rows);
    if (!blocked[cy * cols + cx]) return [cx, cy];
    for (let radius = 1; radius <= 5; radius += 1) {
      for (let oy = -radius; oy <= radius; oy += 1) {
        for (let ox = -radius; ox <= radius; ox += 1) {
          const nx = cx + ox;
          const ny = cy + oy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          if (!blocked[ny * cols + nx]) return [nx, ny];
        }
      }
    }
    return null;
  };

  const start = nearestFree(Math.floor(from.x / GRID), Math.floor(from.y / GRID));
  const goal = nearestFree(Math.floor(to.x / GRID), Math.floor(to.y / GRID));
  if (!start || !goal) return -1;

  const dist = new Float64Array(cols * rows).fill(Infinity);
  const heap: HeapEntry[] = [];
  const startIdx = start[1] * cols + start[0];
  const goalIdx = goal[1] * cols + goal[0];
  dist[startIdx] = 0;
  heapPush(heap, { d: 0, idx: startIdx });

  while (heap.length > 0) {
    const entry = heapPop(heap);
    if (!entry) break;
    if (entry.d > (dist[entry.idx] ?? Infinity)) continue;
    if (entry.idx === goalIdx) return entry.d * GRID;
    const cx = entry.idx % cols;
    const cy = (entry.idx / cols) | 0;
    for (const [ox, oy, cost] of DIRS) {
      const nx = cx + ox;
      const ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const nIdx = ny * cols + nx;
      if (blocked[nIdx]) continue;
      const nd = entry.d + cost;
      if (nd < (dist[nIdx] ?? Infinity)) {
        dist[nIdx] = nd;
        heapPush(heap, { d: nd, idx: nIdx });
      }
    }
  }
  return -1;
}

/**
 * Legacy levelPar: reference time for the whole job chain at cruise speed,
 * plus a fixed overhead per waypoint. Infinity when any leg is blocked.
 */
export function levelPar(level: TruckLevelDef): number {
  let total = 0;
  let at: Point = { x: START_X, y: START_Y };
  for (const job of level.jobs) {
    const a = pathLength(at, job.cargo, level.traffic, 24);
    const b = pathLength(job.cargo, job.drop, level.traffic, 24);
    if (a < 0 || b < 0) return Infinity;
    total += a + b;
    at = job.drop;
  }
  const speed = 220 * (level.speedMul || 1);
  const waypoints = level.jobs.length * 2 + 1;
  return total / speed + waypoints * 1.15;
}

/* ---------------------------- level sanity ------------------------------ */

const POINT_MARGIN = 25;
const POINT_CLEARANCE = 20;

function pointInArena(point: Point): boolean {
  return (
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    point.x >= POINT_MARGIN &&
    point.x <= ARENA_W - POINT_MARGIN &&
    point.y >= POINT_MARGIN &&
    point.y <= ARENA_H - POINT_MARGIN
  );
}

function pointInsideTraffic(point: Point, traffic: readonly TrafficRect[]): boolean {
  return traffic.some(
    (r) =>
      point.x > r.x - POINT_CLEARANCE &&
      point.x < r.x + r.w + POINT_CLEARANCE &&
      point.y > r.y - POINT_CLEARANCE &&
      point.y < r.y + r.h + POINT_CLEARANCE,
  );
}

/** Structural + route problems with one level definition (empty = valid). */
export function levelProblems(level: TruckLevelDef): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1 || level.id > MAX_LEVEL) {
    problems.push(`Level id is invalid: ${level.id}.`);
  }
  if (!level.name.trim()) problems.push(`Level ${level.id} has no name.`);
  if (!Array.isArray(level.jobs) || level.jobs.length === 0) {
    problems.push(`Level ${level.id} has no jobs.`);
  } else if (level.jobs.length > 8) {
    problems.push(`Level ${level.id} has too many jobs: ${level.jobs.length}.`);
  }
  if (level.target.deliveries !== level.jobs.length) {
    problems.push(`Level ${level.id} target ${level.target.deliveries} does not match ${level.jobs.length} jobs.`);
  }
  if (!Number.isFinite(level.timeLimitSec) || level.timeLimitSec <= 0 || level.timeLimitSec > 600) {
    problems.push(`Level ${level.id} time limit is out of range: ${level.timeLimitSec}.`);
  }
  if (!(level.speedMul >= 0.5 && level.speedMul <= 2)) {
    problems.push(`Level ${level.id} speed multiplier is out of range: ${level.speedMul}.`);
  }
  if (!(level.mods.turn >= 0.5 && level.mods.turn <= 2)) {
    problems.push(`Level ${level.id} turn multiplier is out of range: ${level.mods.turn}.`);
  }

  for (const [index, rect] of level.traffic.entries()) {
    if (
      !Number.isFinite(rect.x) ||
      !Number.isFinite(rect.y) ||
      !(rect.w > 0) ||
      !(rect.h > 0) ||
      rect.x < 0 ||
      rect.y < 0 ||
      rect.x + rect.w > ARENA_W ||
      rect.y + rect.h > ARENA_H
    ) {
      problems.push(`Level ${level.id} traffic ${index} is outside the arena.`);
    }
  }

  for (const [index, job] of level.jobs.entries()) {
    for (const [kind, point] of [
      ["cargo", job.cargo],
      ["drop", job.drop],
    ] as const) {
      if (!pointInArena(point)) {
        problems.push(`Level ${level.id} job ${index} ${kind} is outside the arena.`);
      } else if (pointInsideTraffic(point, level.traffic)) {
        problems.push(`Level ${level.id} job ${index} ${kind} is blocked by traffic.`);
      }
    }
  }

  const par = levelPar(level);
  if (!Number.isFinite(par)) {
    problems.push(`Level ${level.id} has an unreachable job.`);
  } else if (Number.isFinite(level.timeLimitSec) && level.timeLimitSec < par) {
    problems.push(`Level ${level.id} time limit ${level.timeLimitSec}s is below par ${par.toFixed(1)}s.`);
  }
  return problems;
}

/** True when the level is well-formed and the reference route fits the clock. */
export function isLevelSolvable(level: TruckLevelDef): boolean {
  const par = levelPar(level);
  return Number.isFinite(par) && par <= level.timeLimitSec;
}
