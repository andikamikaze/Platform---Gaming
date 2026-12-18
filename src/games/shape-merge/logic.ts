/*
 * Pure Shape Merge rules: shape ladder, arena geometry, deterministic
 * Suika-style physics and merge resolution. No Phaser, no DOM: shared by the
 * scene, the level campaign validator and unit tests.
 *
 * Rebranded from the legacy atom-merge implementation; the physics numbers are
 * kept verbatim so the feel of the original game is preserved.
 */

export interface ShapeSpec {
  /** Full name from the polygon table. */
  name: string;
  /** Compact label for HUD chips and small plates. */
  short: string;
  /** Straight sides; 0 for the circle, 10 for the five-point star. */
  sides: number;
  radius: number;
  color: string;
  ink: string;
  score: number;
}

const CIRCLE: ShapeSpec = {
  name: "Circle",
  short: "CIR",
  sides: 0,
  radius: 14,
  color: "#f2a0a0",
  ink: "#c05050",
  score: 10,
};

/**
 * The six-tier merge ladder: one more side per tier, closed by the pentagram.
 * Radii and scores match the legacy atom ladder so every level keeps its feel.
 */
export const SHAPES: readonly ShapeSpec[] = [
  CIRCLE,
  { name: "Triangle", short: "TRI", sides: 3, radius: 18, color: "#f2cd84", ink: "#b07d2a", score: 20 },
  { name: "Quadrilateral", short: "QUAD", sides: 4, radius: 22, color: "#bcd98f", ink: "#6d8f3a", score: 30 },
  { name: "Pentagon", short: "PENT", sides: 5, radius: 26, color: "#8fd8b8", ink: "#2f8f6b", score: 40 },
  { name: "Hexagon", short: "HEX", sides: 6, radius: 30, color: "#8fd2e0", ink: "#2f8fa3", score: 50 },
  { name: "Pentagram", short: "STAR", sides: 10, radius: 34, color: "#b9a7ee", ink: "#7a5fc0", score: 60 },
];

export const MAX_SHAPE = SHAPES.length - 1;

export function shapeAt(index: number): ShapeSpec {
  return SHAPES[index] ?? CIRCLE;
}

/** Fixed pair cycle used when a level has no queue of its own. */
export const SEQ: readonly number[] = [0, 0, 1, 1, 2, 2];

/** Legacy arena in design units; the Phaser view scales this to fit. */
export const ARENA = {
  width: 520,
  height: 420,
  left: 10,
  right: 510,
  floor: 410,
  dangerY: 88,
  dropY: 42,
} as const;

export const DESIGN_WIDTH = ARENA.width;
export const DESIGN_HEIGHT = ARENA.height;

export const GRAVITY = 1500;
export const REST_WALL = 0.45;
export const REST_PAIR = 0.4;
export const ITERATIONS = 6;
export const SUBSTEPS = 2;
export const AGE_GATE = 0.25;
export const SETTLE_SPEED = 45;
export const DANGER_TIME = 2.5;
export const MERGE_RATIO = 0.85;

export interface Piece {
  id: number;
  shape: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  aboveT: number;
  pop: boolean;
}

export interface MergeOutcome {
  pieces: Piece[];
  /** Next unused piece id. */
  nextId: number;
  scoreGain: number;
  /** Shapes produced by this pass, used for goal checks and best tracking. */
  produced: number[];
}

/** Clamp a drop position so the piece fits between the arena walls. */
export function clampAim(x: number, radius: number): number {
  const min = ARENA.left + radius + 2;
  const max = ARENA.right - radius - 2;
  if (!Number.isFinite(x)) return (min + max) / 2;
  return Math.max(min, Math.min(max, x));
}

export function clampY(y: number, radius: number): number {
  const value = Number.isFinite(y) ? y : ARENA.floor - radius;
  return Math.max(radius + 2, Math.min(ARENA.floor - radius, value));
}

export function clampWall(piece: Piece): void {
  const radius = shapeAt(piece.shape).radius;
  if (piece.x < ARENA.left + radius) {
    piece.x = ARENA.left + radius;
    if (piece.vx < 0) piece.vx = -piece.vx * REST_WALL;
  }
  if (piece.x > ARENA.right - radius) {
    piece.x = ARENA.right - radius;
    if (piece.vx > 0) piece.vx = -piece.vx * REST_WALL;
  }
  if (piece.y > ARENA.floor - radius) {
    piece.y = ARENA.floor - radius;
    if (piece.vy > 0) piece.vy = -piece.vy * REST_WALL;
    piece.vx *= 0.94;
  }
  if (piece.y < radius + 2) {
    piece.y = radius + 2;
    if (piece.vy < 0) piece.vy = -piece.vy * REST_WALL;
  }
}

/**
 * Deterministic physics advance. Same-shape pairs older than AGE_GATE skip
 * collision so they can sink into each other and merge.
 */
export function stepPhysics(pieces: Piece[], dt: number, gravity: number): Piece[] {
  for (const piece of pieces) {
    piece.vy += gravity * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.age += dt;
  }

  for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
    for (let i = 0; i < pieces.length; i += 1) {
      const a = pieces[i];
      if (!a) continue;
      for (let j = i + 1; j < pieces.length; j += 1) {
        const b = pieces[j];
        if (!b) continue;
        if (a.shape === b.shape && a.age > AGE_GATE && b.age > AGE_GATE) continue;

        const ra = shapeAt(a.shape).radius;
        const rb = shapeAt(b.shape).radius;
        const min = ra + rb;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d2 = dx * dx + dy * dy;
        if (d2 === 0) {
          dx = 0.01;
          dy = 0.01;
          d2 = 0.0002;
        }
        if (d2 >= min * min) continue;

        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const overlap = min - d;
        const ma = ra * ra;
        const mb = rb * rb;
        const total = ma + mb;

        a.x -= nx * overlap * (mb / total);
        a.y -= ny * overlap * (mb / total);
        b.x += nx * overlap * (ma / total);
        b.y += ny * overlap * (ma / total);

        if (iteration === 0) {
          const relativeNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (relativeNormal < 0) {
            const impulse = (-(1 + REST_PAIR) * relativeNormal) / (1 / ma + 1 / mb);
            a.vx -= (impulse * nx) / ma;
            a.vy -= (impulse * ny) / ma;
            b.vx += (impulse * nx) / mb;
            b.vy += (impulse * ny) / mb;
          }
        }
      }
    }
    for (const piece of pieces) clampWall(piece);
  }

  return pieces;
}

/**
 * Merge every touching same-shape pair once. Two Pentagrams annihilate for a
 * bonus instead of spawning anything. New pieces get ids from `startId`.
 */
export function mergePass(pieces: readonly Piece[], startId: number): MergeOutcome {
  const dead = new Set<number>();
  const spawned: Piece[] = [];
  const produced: number[] = [];
  let scoreGain = 0;
  let nextId = startId;

  for (let i = 0; i < pieces.length; i += 1) {
    const a = pieces[i];
    if (!a || dead.has(a.id)) continue;
    for (let j = i + 1; j < pieces.length; j += 1) {
      const b = pieces[j];
      if (!b || dead.has(b.id) || b.shape !== a.shape) continue;
      if (a.age <= AGE_GATE || b.age <= AGE_GATE) continue;

      const radius = shapeAt(a.shape).radius;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const need = radius * 2 * MERGE_RATIO;
      if (dx * dx + dy * dy > need * need) continue;

      dead.add(a.id);
      dead.add(b.id);
      if (a.shape >= MAX_SHAPE) {
        scoreGain += 150;
      } else {
        const nextShape = a.shape + 1;
        scoreGain += shapeAt(nextShape).score;
        produced.push(nextShape);
        spawned.push({
          id: nextId,
          shape: nextShape,
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          vx: (a.vx + b.vx) * 0.25,
          vy: (a.vy + b.vy) * 0.25,
          age: 0,
          aboveT: 0,
          pop: true,
        });
        nextId += 1;
      }
      break;
    }
  }

  const kept = dead.size === 0 ? [...pieces] : pieces.filter((piece) => !dead.has(piece.id)).concat(spawned);
  return { pieces: kept, nextId, scoreGain, produced };
}

/** Accumulates overflow time for resting pieces above the danger line. */
export function dangerPass(pieces: Piece[], dt: number, shield: boolean): boolean {
  let overflow = false;
  for (const piece of pieces) {
    const speed2 = piece.vx * piece.vx + piece.vy * piece.vy;
    if (!shield && piece.age > 0.5 && speed2 < SETTLE_SPEED * SETTLE_SPEED && piece.y < ARENA.dangerY) {
      piece.aboveT += dt;
      if (piece.aboveT > DANGER_TIME) overflow = true;
    } else {
      piece.aboveT = 0;
    }
  }
  return overflow;
}

export function isSettled(pieces: readonly Piece[]): boolean {
  return pieces.every(
    (piece) => piece.age > 0.35 && piece.vx * piece.vx + piece.vy * piece.vy < SETTLE_SPEED * SETTLE_SPEED,
  );
}

/** Queue shape for a drop counter; the queue cycles when exhausted. */
export function queueShape(queue: readonly number[], seq: number): number {
  const length = queue.length;
  if (length === 0) return 0;
  const index = ((seq % length) + length) % length;
  return queue[index] ?? 0;
}

/** Legacy mulberry32 seeded RNG: deterministic, never Math.random(). */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Resource solver: highest shape reachable by merging the start pieces plus
 * `cycles` passes over the drop queue. Used to validate that a level's goal is
 * attainable without running the full physics simulation.
 */
export function maxReachableShape(
  startShapes: readonly number[],
  queue: readonly number[],
  cycles = 3,
): number {
  const counts = new Array<number>(SHAPES.length).fill(0);
  for (const shape of startShapes) {
    if (shape >= 0 && shape < counts.length) counts[shape] = (counts[shape] ?? 0) + 1;
  }
  for (let cycle = 0; cycle < cycles; cycle += 1) {
    for (const shape of queue) {
      if (shape >= 0 && shape < counts.length) counts[shape] = (counts[shape] ?? 0) + 1;
    }
  }
  for (let shape = 0; shape < MAX_SHAPE; shape += 1) {
    const merges = Math.floor((counts[shape] ?? 0) / 2);
    counts[shape + 1] = (counts[shape + 1] ?? 0) + merges;
  }
  for (let shape = MAX_SHAPE; shape >= 0; shape -= 1) {
    if ((counts[shape] ?? 0) > 0) return shape;
  }
  return 0;
}
