/*
 * Pure Atom Merge rules: element table, arena geometry, deterministic
 * Suika-style physics and merge resolution. No Phaser, no DOM: shared by the
 * scene, the level campaign validator and unit tests.
 *
 * Ported from the legacy Gaming/atom-merge.js implementation; the numbers are
 * kept verbatim so the feel of the original game is preserved.
 */

export interface ElementSpec {
  symbol: string;
  radius: number;
  color: string;
  ink: string;
  score: number;
}

const HYDROGEN: ElementSpec = { symbol: "H", radius: 14, color: "#f2a0a0", ink: "#c05050", score: 10 };

export const ELEMENTS: readonly ElementSpec[] = [
  HYDROGEN,
  { symbol: "He", radius: 18, color: "#f2cd84", ink: "#b07d2a", score: 20 },
  { symbol: "Li", radius: 22, color: "#bcd98f", ink: "#6d8f3a", score: 30 },
  { symbol: "Be", radius: 26, color: "#8fd8b8", ink: "#2f8f6b", score: 40 },
  { symbol: "B", radius: 30, color: "#8fd2e0", ink: "#2f8fa3", score: 50 },
  { symbol: "C", radius: 34, color: "#b9a7ee", ink: "#7a5fc0", score: 60 },
];

export const MAX_ELEMENT = ELEMENTS.length - 1;

export function elementAt(index: number): ElementSpec {
  return ELEMENTS[index] ?? HYDROGEN;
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

export interface Atom {
  id: number;
  el: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  aboveT: number;
  pop: boolean;
}

export interface MergeOutcome {
  atoms: Atom[];
  /** Next unused atom id. */
  nextId: number;
  scoreGain: number;
  /** Elements produced by this pass, used for goal checks and best tracking. */
  produced: number[];
}

/** Clamp a drop position so the atom fits between the arena walls. */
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

export function labelSize(spec: ElementSpec): number {
  return Math.max(10, Math.round(spec.radius * (spec.symbol.length > 1 ? 0.82 : 0.98)));
}

export function clampWall(atom: Atom): void {
  const radius = elementAt(atom.el).radius;
  if (atom.x < ARENA.left + radius) {
    atom.x = ARENA.left + radius;
    if (atom.vx < 0) atom.vx = -atom.vx * REST_WALL;
  }
  if (atom.x > ARENA.right - radius) {
    atom.x = ARENA.right - radius;
    if (atom.vx > 0) atom.vx = -atom.vx * REST_WALL;
  }
  if (atom.y > ARENA.floor - radius) {
    atom.y = ARENA.floor - radius;
    if (atom.vy > 0) atom.vy = -atom.vy * REST_WALL;
    atom.vx *= 0.94;
  }
  if (atom.y < radius + 2) {
    atom.y = radius + 2;
    if (atom.vy < 0) atom.vy = -atom.vy * REST_WALL;
  }
}

/**
 * Deterministic physics advance. Same-element pairs older than AGE_GATE skip
 * collision so they can sink into each other and merge.
 */
export function stepPhysics(atoms: Atom[], dt: number, gravity: number): Atom[] {
  for (const atom of atoms) {
    atom.vy += gravity * dt;
    atom.x += atom.vx * dt;
    atom.y += atom.vy * dt;
    atom.age += dt;
  }

  for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
    for (let i = 0; i < atoms.length; i += 1) {
      const a = atoms[i];
      if (!a) continue;
      for (let j = i + 1; j < atoms.length; j += 1) {
        const b = atoms[j];
        if (!b) continue;
        if (a.el === b.el && a.age > AGE_GATE && b.age > AGE_GATE) continue;

        const ra = elementAt(a.el).radius;
        const rb = elementAt(b.el).radius;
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
    for (const atom of atoms) clampWall(atom);
  }

  return atoms;
}

/**
 * Merge every touching same-element pair once. Two Carbons annihilate for a
 * bonus instead of spawning anything. New atoms get ids from `startId`.
 */
export function mergePass(atoms: readonly Atom[], startId: number): MergeOutcome {
  const dead = new Set<number>();
  const spawned: Atom[] = [];
  const produced: number[] = [];
  let scoreGain = 0;
  let nextId = startId;

  for (let i = 0; i < atoms.length; i += 1) {
    const a = atoms[i];
    if (!a || dead.has(a.id)) continue;
    for (let j = i + 1; j < atoms.length; j += 1) {
      const b = atoms[j];
      if (!b || dead.has(b.id) || b.el !== a.el) continue;
      if (a.age <= AGE_GATE || b.age <= AGE_GATE) continue;

      const radius = elementAt(a.el).radius;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const need = radius * 2 * MERGE_RATIO;
      if (dx * dx + dy * dy > need * need) continue;

      dead.add(a.id);
      dead.add(b.id);
      if (a.el >= MAX_ELEMENT) {
        scoreGain += 150;
      } else {
        const nextEl = a.el + 1;
        scoreGain += elementAt(nextEl).score;
        produced.push(nextEl);
        spawned.push({
          id: nextId,
          el: nextEl,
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

  const kept = dead.size === 0 ? [...atoms] : atoms.filter((atom) => !dead.has(atom.id)).concat(spawned);
  return { atoms: kept, nextId, scoreGain, produced };
}

/** Accumulates overflow time for resting atoms above the danger line. */
export function dangerPass(atoms: Atom[], dt: number, shield: boolean): boolean {
  let overflow = false;
  for (const atom of atoms) {
    const speed2 = atom.vx * atom.vx + atom.vy * atom.vy;
    if (!shield && atom.age > 0.5 && speed2 < SETTLE_SPEED * SETTLE_SPEED && atom.y < ARENA.dangerY) {
      atom.aboveT += dt;
      if (atom.aboveT > DANGER_TIME) overflow = true;
    } else {
      atom.aboveT = 0;
    }
  }
  return overflow;
}

export function isSettled(atoms: readonly Atom[]): boolean {
  return atoms.every(
    (atom) => atom.age > 0.35 && atom.vx * atom.vx + atom.vy * atom.vy < SETTLE_SPEED * SETTLE_SPEED,
  );
}

/** Queue element for a drop counter; the queue cycles when exhausted. */
export function queueElement(queue: readonly number[], seq: number): number {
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
 * Resource solver: highest element reachable by merging the start atoms plus
 * `cycles` passes over the drop queue. Used to validate that a level's goal is
 * attainable without running the full physics simulation.
 */
export function maxReachableElement(
  startElements: readonly number[],
  queue: readonly number[],
  cycles = 3,
): number {
  const counts = new Array<number>(ELEMENTS.length).fill(0);
  for (const el of startElements) {
    if (el >= 0 && el < counts.length) counts[el] = (counts[el] ?? 0) + 1;
  }
  for (let cycle = 0; cycle < cycles; cycle += 1) {
    for (const el of queue) {
      if (el >= 0 && el < counts.length) counts[el] = (counts[el] ?? 0) + 1;
    }
  }
  for (let el = 0; el < MAX_ELEMENT; el += 1) {
    const merges = Math.floor((counts[el] ?? 0) / 2);
    counts[el + 1] = (counts[el + 1] ?? 0) + merges;
  }
  for (let el = MAX_ELEMENT; el >= 0; el -= 1) {
    if ((counts[el] ?? 0) > 0) return el;
  }
  return 0;
}
