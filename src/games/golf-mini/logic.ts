/*
 * Pure Golf Mini rules, physics and geometry. No Phaser, no DOM: shared by the
 * scene, the campaign validator and unit tests. Ported from Gaming/golf-mini.js
 * (top-down mini golf: walls reflect at any angle, water costs a stroke, sand
 * slows the roll, the cup captures slow balls, wind nudges the ball).
 */

export const VIEW_W = 560;
export const VIEW_H = 400;
/** The legacy SVG cropped the course to this vertical window. */
export const VIEW_Y = 40;
export const VIEW_H_VISIBLE = 340;

export const BALL_R = 7;
export const CUP_R_DEFAULT = 11;
export const CAPTURE_SPEED = 115;
export const WALL_RESTITUTION = 0.85;
export const FRICTION_BASE = 26;
export const FRICTION_K = 0.8;
export const SAND_MULT_DEFAULT = 3.4;
export const STOP_SPEED = 8;
export const MIN_SHOT = 60;
export const MAX_SHOT = 440;
export const STROKE_CAP = 8;

export interface Vec {
  x: number;
  y: number;
}

/** `[x, y, width, height]` - water and sand patches. */
export type RectSpec = readonly [number, number, number, number];
/** `[x1, y1, x2, y2]` - wall segments. */
export type WallSpec = readonly [number, number, number, number];
export type PolyPoint = readonly [number, number];

export interface GolfHole {
  name: string;
  par: number;
  poly: readonly PolyPoint[];
  walls: readonly WallSpec[];
  water: readonly RectSpec[];
  sand: readonly RectSpec[];
  tee: Vec;
  cup: Vec;
}

export interface GolfArena {
  frictionMult: number;
  sandMult: number;
  windX: number;
  windY: number;
  cupR: number;
}

export interface GolfAi {
  name: string;
  level: number;
  target: number;
}

export interface GolfLevelData {
  id: number;
  name: string;
  par: number;
  targetStrokes: number;
  ai: GolfAi;
  arena: GolfArena;
  hole: GolfHole;
}

/** Mutable ball used by the fixed-step physics. */
export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  holed: boolean;
  walls: readonly WallSpec[];
  waters: readonly RectSpec[];
  sands: readonly RectSpec[];
  cup: Vec;
  arena?: Partial<GolfArena>;
}

export type BallEvent = "" | "water" | "cup";

export interface GolfShot {
  /** Degrees; 0 = right, 90 = down (screen coordinates). */
  angle: number;
  power: number;
}

export interface HoleResult {
  strokes: number;
  holed: boolean;
  capped: boolean;
  splashes: number;
  x: number;
  y: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Launch speed for a 0-1 charge, exactly like the legacy power bar. */
export function shotSpeed(power: number): number {
  return MIN_SHOT + (MAX_SHOT - MIN_SHOT) * clamp01(power);
}

export function closestOnSeg(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): Vec {
  const abx = bx - ax;
  const aby = by - ay;
  const len = abx * abx + aby * aby;
  let t = len > 0 ? ((px - ax) * abx + (py - ay) * aby) / len : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return { x: ax + abx * t, y: ay + aby * t };
}

export function rectContains(rect: RectSpec, x: number, y: number): boolean {
  return x > rect[0] && x < rect[0] + rect[2] && y > rect[1] && y < rect[1] + rect[3];
}

export function pointInPolygon(x: number, y: number, poly: readonly PolyPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i];
    const b = poly[j];
    if (!a || !b) continue;
    const xi = a[0];
    const yi = a[1];
    const xj = b[0];
    const yj = b[1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Builds the mutable ball for a hole. */
export function createBall(hole: GolfHole, arena?: Partial<GolfArena>): BallState {
  return {
    x: hole.tee.x,
    y: hole.tee.y,
    vx: 0,
    vy: 0,
    holed: false,
    walls: hole.walls,
    waters: hole.water,
    sands: hole.sand,
    cup: hole.cup,
    arena,
  };
}

/**
 * Shared physics step: friction, wind, wall reflections at any angle, water
 * detection and cup capture. Mutates `st` and returns what happened.
 * Ported 1:1 from the legacy stepBall.
 */
export function stepBall(st: BallState, dtMs: number): BallEvent {
  const dt = Math.max(0, Math.min(100, dtMs)) / 1000;
  const n = Math.max(1, Math.ceil(dt * 120));
  const h = dt / n;
  const arena = st.arena ?? {};
  const frictionMult = typeof arena.frictionMult === "number" ? arena.frictionMult : 1;
  const sandMult = typeof arena.sandMult === "number" ? arena.sandMult : SAND_MULT_DEFAULT;
  const windX = typeof arena.windX === "number" ? arena.windX : 0;
  const windY = typeof arena.windY === "number" ? arena.windY : 0;
  const cupR = typeof arena.cupR === "number" ? arena.cupR : CUP_R_DEFAULT;

  for (let i = 0; i < n; i += 1) {
    if (st.holed) return "cup";
    st.vx += windX * h;
    st.vy += windY * h;
    st.x += st.vx * h;
    st.y += st.vy * h;

    for (const w of st.walls) {
      const q = closestOnSeg(st.x, st.y, w[0], w[1], w[2], w[3]);
      let dx = st.x - q.x;
      let dy = st.y - q.y;
      let d = Math.hypot(dx, dy);
      if (d < BALL_R) {
        if (d < 0.0001) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        const nx = dx / d;
        const ny = dy / d;
        st.x = q.x + nx * BALL_R;
        st.y = q.y + ny * BALL_R;
        const vn = st.vx * nx + st.vy * ny;
        if (vn < 0) {
          st.vx -= (1 + WALL_RESTITUTION) * vn * nx;
          st.vy -= (1 + WALL_RESTITUTION) * vn * ny;
        }
      }
    }

    for (const r of st.waters) {
      if (rectContains(r, st.x, st.y)) {
        st.vx = 0;
        st.vy = 0;
        return "water";
      }
    }

    const cd = Math.hypot(st.x - st.cup.x, st.y - st.cup.y);
    const sp = Math.hypot(st.vx, st.vy);
    if (cd < cupR && sp < CAPTURE_SPEED) {
      st.vx = 0;
      st.vy = 0;
      st.holed = true;
      st.x = st.cup.x;
      st.y = st.cup.y;
      return "cup";
    }

    let inSand = false;
    for (const s of st.sands) {
      if (rectContains(s, st.x, st.y)) {
        inSand = true;
        break;
      }
    }
    const dec = (FRICTION_BASE * frictionMult + FRICTION_K * sp) * (inSand ? sandMult : 1) * h;
    const ns = Math.max(0, sp - dec);
    if (ns < STOP_SPEED) {
      st.vx = 0;
      st.vy = 0;
    } else if (sp > 0) {
      const f = ns / sp;
      st.vx *= f;
      st.vy *= f;
    }
  }
  return "";
}

/**
 * Plays a hole with scripted shots (fixed 16 ms steps, deterministic) exactly
 * like the legacy simulateHole. Water adds a penalty stroke and resets the ball
 * to where the shot started.
 */
export function simulateHole(
  hole: GolfHole,
  shots: readonly GolfShot[],
  arena?: Partial<GolfArena>,
): HoleResult {
  const st = createBall(hole, arena);
  let strokes = 0;
  let splashes = 0;
  let capped = false;

  for (const shot of shots) {
    if (st.holed) break;
    strokes += 1;
    const speed = shotSpeed(shot.power);
    const angle = (shot.angle * Math.PI) / 180;
    const startX = st.x;
    const startY = st.y;
    st.vx = Math.cos(angle) * speed;
    st.vy = Math.sin(angle) * speed;
    let guard = 0;
    while (guard < 2500) {
      guard += 1;
      const event = stepBall(st, 16);
      if (event === "cup") break;
      if (event === "water") {
        strokes += 1;
        splashes += 1;
        st.x = startX;
        st.y = startY;
        st.vx = 0;
        st.vy = 0;
        break;
      }
      if (st.vx === 0 && st.vy === 0) break;
    }
    if (!st.holed && strokes >= STROKE_CAP) {
      capped = true;
      break;
    }
  }

  return { strokes, holed: st.holed, capped, splashes, x: st.x, y: st.y };
}

/**
 * Distance a free roll travels for a given charge, using the same friction
 * integration as stepBall (no walls, no sand). Used to turn a planned segment
 * length into a sensible power value.
 */
export function rollDistance(power: number, arena?: Partial<GolfArena>): number {
  const frictionMult = arena?.frictionMult ?? 1;
  const windX = arena?.windX ?? 0;
  const windY = arena?.windY ?? 0;
  let speed = shotSpeed(power);
  let x = 0;
  let y = 0;
  let vx = speed;
  let vy = 0;
  const dt = 0.016;
  const h = dt / Math.max(1, Math.ceil(dt * 120));
  for (let step = 0; step < 2500; step += 1) {
    vx += windX * h;
    vy += windY * h;
    x += vx * h;
    y += vy * h;
    const sp = Math.hypot(vx, vy);
    const ns = Math.max(0, sp - (FRICTION_BASE * frictionMult + FRICTION_K * sp) * h);
    if (ns < STOP_SPEED) break;
    const f = ns / sp;
    vx *= f;
    vy *= f;
  }
  return Math.hypot(x, y);
}

/** Smallest charge that rolls at least `distance` px (binary search, monotone). */
export function powerForDistance(distance: number, arena?: Partial<GolfArena>): number {
  if (!(distance > 0)) return 0.05;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 18; i += 1) {
    const mid = (lo + hi) / 2;
    if (rollDistance(mid, arena) < distance) lo = mid;
    else hi = mid;
  }
  return clamp((lo + hi) / 2, 0.05, 1);
}

/* ------------------------- geometry for the planner ------------------------ */

function orient(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);
  return (o1 > 0) !== (o2 > 0) && (o3 > 0) !== (o4 > 0);
}

export function pointSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const q = closestOnSeg(px, py, ax, ay, bx, by);
  return Math.hypot(px - q.x, py - q.y);
}

/** Shortest distance between two segments (0 when they cross). */
export function segmentDistance(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): number {
  if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return 0;
  return Math.min(
    pointSegmentDistance(ax, ay, cx, cy, dx, dy),
    pointSegmentDistance(bx, by, cx, cy, dx, dy),
    pointSegmentDistance(cx, cy, ax, ay, bx, by),
    pointSegmentDistance(dx, dy, ax, ay, bx, by),
  );
}

/** True when a ball rolling along the segment never touches a wall or water. */
export function pathClear(
  hole: GolfHole,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): boolean {
  const clearance = BALL_R + 0.5;
  for (const w of hole.walls) {
    if (segmentDistance(x1, y1, x2, y2, w[0], w[1], w[2], w[3]) <= clearance) return false;
  }
  for (const r of hole.water) {
    const rx = r[0];
    const ry = r[1];
    const rw = r[2];
    const rh = r[3];
    if (
      segmentDistance(x1, y1, x2, y2, rx, ry, rx + rw, ry) === 0 ||
      segmentDistance(x1, y1, x2, y2, rx + rw, ry, rx + rw, ry + rh) === 0 ||
      segmentDistance(x1, y1, x2, y2, rx + rw, ry + rh, rx, ry + rh) === 0 ||
      segmentDistance(x1, y1, x2, y2, rx, ry + rh, rx, ry) === 0
    ) {
      return false;
    }
    if (rectContains(r, x1, y1) || rectContains(r, x2, y2)) return false;
  }
  return true;
}

/* ----------------------------- campaign planner ---------------------------- */

const PLAN_GRID = 10;
/** Conservative straight-roll length: full power clears this even with max friction. */
export const PLAN_MAX_TRAVEL = 330;

interface Cell {
  cx: number;
  cy: number;
}

function cellCenter(index: number, cols: number): Vec {
  return { x: (index % cols) * PLAN_GRID, y: Math.floor(index / cols) * PLAN_GRID };
}

function cellFree(hole: GolfHole, x: number, y: number): boolean {
  if (x < BALL_R || x > VIEW_W - BALL_R || y < BALL_R || y > VIEW_H - BALL_R) return false;
  if (!pointInPolygon(x, y, hole.poly)) return false;
  for (const r of hole.water) if (rectContains(r, x, y)) return false;
  return true;
}

function nearestFreeCell(
  hole: GolfHole,
  cols: number,
  rows: number,
  target: Vec,
): number | null {
  let best: number | null = null;
  let bestDistance = Infinity;
  for (let cy = 0; cy < rows; cy += 1) {
    for (let cx = 0; cx < cols; cx += 1) {
      const x = cx * PLAN_GRID;
      const y = cy * PLAN_GRID;
      if (!cellFree(hole, x, y)) continue;
      if (!pathClear(hole, target.x, target.y, x, y)) continue;
      const distance = Math.hypot(target.x - x, target.y - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = cy * cols + cx;
      }
    }
  }
  return best;
}

/**
 * Plans a sequence of straight putts from tee to cup on a 10 px grid. Each
 * segment is clear of walls (ball radius included) and water and short enough
 * for the legacy friction, so a real player can follow the plan. Returns null
 * when no route within `maxShots` exists. Used by the campaign validator and
 * the in-game hint.
 */
export function planShots(level: GolfLevelData, maxShots = STROKE_CAP): GolfShot[] | null {
  const hole = level.hole;
  const cols = Math.floor(VIEW_W / PLAN_GRID) + 1;
  const rows = Math.floor(VIEW_H / PLAN_GRID) + 1;
  const start = nearestFreeCell(hole, cols, rows, hole.tee);
  const goal = nearestFreeCell(hole, cols, rows, hole.cup);
  if (start === null || goal === null) return null;

  const cameFrom = new Int32Array(cols * rows).fill(-1);
  const queue: number[] = [start];
  cameFrom[start] = start;
  let head = 0;
  while (head < queue.length && cameFrom[goal] === -1) {
    const current = queue[head];
    head += 1;
    if (current === undefined) continue;
    const { x, y } = cellCenter(current, cols);
    const neighbours = [
      current - 1,
      current + 1,
      current - cols,
      current + cols,
    ];
    const neighbourCells: Cell[] = [
      { cx: x - PLAN_GRID, cy: y },
      { cx: x + PLAN_GRID, cy: y },
      { cx: x, cy: y - PLAN_GRID },
      { cx: x, cy: y + PLAN_GRID },
    ];
    for (let n = 0; n < neighbours.length; n += 1) {
      const next = neighbours[n];
      const cell = neighbourCells[n];
      if (next === undefined || cell === undefined) continue;
      if (next < 0 || next >= cols * rows) continue;
      if (cameFrom[next] !== -1) continue;
      if (Math.abs(cell.cx - x) === PLAN_GRID && Math.floor(next / cols) !== Math.floor(current / cols)) {
        continue;
      }
      if (!cellFree(hole, cell.cx, cell.cy)) continue;
      if (!pathClear(hole, x, y, cell.cx, cell.cy)) continue;
      cameFrom[next] = current;
      queue.push(next);
    }
  }
  if (cameFrom[goal] === -1) return null;

  const path: Vec[] = [];
  for (let node = goal; node !== start; node = cameFrom[node] ?? start) {
    path.push(cellCenter(node, cols));
    if (path.length > cols * rows) return null;
  }
  path.push(cellCenter(start, cols));
  path.reverse();

  const shots: GolfShot[] = [];
  let pos: Vec = { x: hole.tee.x, y: hole.tee.y };
  let index = 0;

  while (shots.length < maxShots) {
    const toCup = Math.hypot(hole.cup.x - pos.x, hole.cup.y - pos.y);
    if (toCup <= PLAN_MAX_TRAVEL && pathClear(hole, pos.x, pos.y, hole.cup.x, hole.cup.y)) {
      shots.push({
        angle: (Math.atan2(hole.cup.y - pos.y, hole.cup.x - pos.x) * 180) / Math.PI,
        power: powerForDistance(toCup, level.arena),
      });
      return shots;
    }

    let next = -1;
    for (let j = path.length - 1; j >= index; j -= 1) {
      const point = path[j];
      if (!point) continue;
      const distance = Math.hypot(point.x - pos.x, point.y - pos.y);
      if (distance < PLAN_GRID * 0.5 || distance > PLAN_MAX_TRAVEL) continue;
      if (pathClear(hole, pos.x, pos.y, point.x, point.y)) {
        next = j;
        break;
      }
    }
    if (next < 0) return null;
    const point = path[next];
    if (!point) return null;
    const distance = Math.hypot(point.x - pos.x, point.y - pos.y);
    shots.push({
      angle: (Math.atan2(point.y - pos.y, point.x - pos.x) * 180) / Math.PI,
      power: powerForDistance(distance, level.arena),
    });
    pos = { x: point.x, y: point.y };
    index = next + 1;
  }
  return null;
}

export function isLevelSolvable(level: GolfLevelData): boolean {
  return planShots(level) !== null;
}

/* ------------------------------- validation -------------------------------- */

function inBounds(x: number, y: number, margin = 0): boolean {
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= margin &&
    x <= VIEW_W - margin &&
    y >= margin &&
    y <= VIEW_H - margin
  );
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: GolfLevelData): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.par) || level.par < 1 || level.par > 12) {
    problems.push(`Par ${level.par} is out of range.`);
  }
  if (!Number.isInteger(level.targetStrokes) || level.targetStrokes < 1 || level.targetStrokes > 30) {
    problems.push(`Target strokes ${level.targetStrokes} is out of range.`);
  }
  if (!level.ai.name.trim()) problems.push("Rival name is empty.");
  if (!Number.isInteger(level.ai.level) || level.ai.level < 1 || level.ai.level > 10) {
    problems.push(`Rival level ${level.ai.level} is out of range.`);
  }
  if (!Number.isInteger(level.ai.target) || level.ai.target < 1 || level.ai.target > 30) {
    problems.push(`Rival target ${level.ai.target} is out of range.`);
  }

  const arena = level.arena;
  if (!(Number.isFinite(arena.frictionMult) && arena.frictionMult >= 0.5 && arena.frictionMult <= 3)) {
    problems.push(`Friction multiplier ${arena.frictionMult} is out of range.`);
  }
  if (!(Number.isFinite(arena.sandMult) && arena.sandMult >= 1 && arena.sandMult <= 10)) {
    problems.push(`Sand multiplier ${arena.sandMult} is out of range.`);
  }
  if (!(Number.isFinite(arena.cupR) && arena.cupR >= 5 && arena.cupR <= 20)) {
    problems.push(`Cup radius ${arena.cupR} is out of range.`);
  }
  for (const [axis, wind] of [
    ["x", arena.windX],
    ["y", arena.windY],
  ] as const) {
    if (!(Number.isFinite(wind) && Math.abs(wind) <= 50)) {
      problems.push(`Wind ${axis} ${wind} is out of range.`);
    }
  }

  const hole = level.hole;
  if (!hole.name.trim()) problems.push("Hole name is empty.");
  if (!Number.isInteger(hole.par) || hole.par < 1 || hole.par > 12) {
    problems.push(`Hole par ${hole.par} is out of range.`);
  }
  if (hole.poly.length < 3) {
    problems.push("Hole outline needs at least 3 points.");
  }
  for (const point of hole.poly) {
    if (!inBounds(point[0], point[1])) problems.push(`Hole outline point ${point[0]},${point[1]} is out of bounds.`);
  }
  if (!inBounds(hole.tee.x, hole.tee.y)) problems.push("Tee is out of bounds.");
  if (!inBounds(hole.cup.x, hole.cup.y)) problems.push("Cup is out of bounds.");
  if (hole.poly.length >= 3) {
    if (!pointInPolygon(hole.tee.x, hole.tee.y, hole.poly)) problems.push("Tee is outside the course outline.");
    if (!pointInPolygon(hole.cup.x, hole.cup.y, hole.poly)) problems.push("Cup is outside the course outline.");
  }
  if (Math.hypot(hole.cup.x - hole.tee.x, hole.cup.y - hole.tee.y) < arena.cupR + BALL_R + 10) {
    problems.push("Tee and cup are too close together.");
  }
  if (hole.walls.length < 3) {
    problems.push("Hole needs at least 3 wall segments.");
  }
  for (const wall of hole.walls) {
    if (!inBounds(wall[0], wall[1]) || !inBounds(wall[2], wall[3])) {
      problems.push(`Wall ${wall.join(",")} is out of bounds.`);
    }
  }
  for (const [kind, rects] of [
    ["Water", hole.water],
    ["Sand", hole.sand],
  ] as const) {
    for (const rect of rects) {
      if (!(rect[2] > 0 && rect[3] > 0)) problems.push(`${kind} patch ${rect.join(",")} has no area.`);
      if (
        !inBounds(rect[0], rect[1], 0) ||
        !inBounds(rect[0] + rect[2], rect[1] + rect[3], 0)
      ) {
        problems.push(`${kind} patch ${rect.join(",")} is out of bounds.`);
      }
      if (kind === "Water" && rectContains(rect, hole.cup.x, hole.cup.y)) {
        problems.push("Cup sits inside water.");
      }
      if (kind === "Water" && rectContains(rect, hole.tee.x, hole.tee.y)) {
        problems.push("Tee sits inside water.");
      }
    }
  }

  return problems;
}
