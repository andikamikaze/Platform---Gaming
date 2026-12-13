/*
 * Pure Sling Puck rules, physics and level helpers. No Phaser, no DOM: shared
 * by the scene, the campaign validator and unit tests. Ported from
 * Gaming/sling-puck.js.
 */

export const BOARD_WIDTH = 400;
export const BOARD_HEIGHT = 560;

export const ARENA_LEFT = 14;
export const ARENA_RIGHT = 386;
export const ARENA_TOP = 14;
export const ARENA_BOTTOM = 546;

export const WALL_TOP = 274;
export const WALL_BOTTOM = 286;
export const WALL_MID = 280;

export const PUCK_RADIUS = 12;
export const PUCKS_PER_SIDE = 5;

export const FRICTION = 0.982;
export const STOP_SPEED = 7;
export const REST_WALL = 0.86;
export const REST_PUCK = 0.94;
export const REST_BUMPER = 0.88;
export const FIXED_DT = 1 / 60;
export const SPEED_CAP = 700;
export const PULL_FORCE = 3.4;
export const OPEN_LOCK = 1.5;
export const GRAB_RADIUS = 34;

/** 0 = bottom half (the local player), 1 = top half. */
export type Side = 0 | 1;
export type RandomFn = () => number;

export interface Vec {
  x: number;
  y: number;
}

export interface Puck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Side that owned the puck when the round was built; used for colour only. */
  owner: Side;
}

export interface Bumper {
  x: number;
  y: number;
  r: number;
}

export interface AiParams {
  delayMin: number;
  delayMax: number;
  aimError: number;
  powerMin: number;
  powerMax: number;
}

export interface PuckSpec {
  x: number;
  y: number;
}

export interface BumperSpec {
  x: number;
  y: number;
  r: number;
}

export interface SlingPuckObjective {
  type: "clear";
  parTime: number;
  parShots: number;
}

/**
 * Half-board level definition, exactly like the legacy LEVELS entries: the
 * bottom-half pucks/bumpers are mirrored to the top half when a round starts.
 */
export interface SlingPuckLevelData {
  name: string;
  gap: { c: number; w: number };
  bumpers: readonly BumperSpec[];
  pucks: readonly PuckSpec[];
  ai: AiParams;
  objective: SlingPuckObjective;
}

export interface RoundSetup {
  gap: [number, number];
  bumpers: Bumper[];
  pucks: Puck[];
}

export interface Shot {
  index: number;
  vx: number;
  vy: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** The half a puck currently sits in, based on its centre. */
export function sideOf(y: number): Side {
  return y > WALL_MID ? 0 : 1;
}

/** Legacy clock label: m:ss. */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Mulberry32: the seeded RNG used by the legacy endless generator. */
export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Launch velocity is opposite the pull vector, capped at SPEED_CAP. */
export function launch(dx: number, dy: number): { vx: number; vy: number } {
  let vx = -dx * PULL_FORCE;
  let vy = -dy * PULL_FORCE;
  const speed = Math.hypot(vx, vy);
  if (speed > SPEED_CAP) {
    vx = (vx / speed) * SPEED_CAP;
    vy = (vy / speed) * SPEED_CAP;
  }
  return { vx, vy };
}

export function makePuck(x: number, y: number, owner: Side): Puck {
  return { x, y, vx: 0, vy: 0, r: PUCK_RADIUS, owner };
}

/** Expands a half-board definition into a mirrored, full-board round. */
export function buildRound(
  level: Pick<SlingPuckLevelData, "gap" | "bumpers" | "pucks">,
): RoundSetup {
  const gap: [number, number] = [level.gap.c - level.gap.w / 2, level.gap.c + level.gap.w / 2];
  const bumpers: Bumper[] = [];
  for (const bumper of level.bumpers) {
    bumpers.push({ x: bumper.x, y: bumper.y, r: bumper.r });
    bumpers.push({ x: BOARD_WIDTH - bumper.x, y: BOARD_HEIGHT - bumper.y, r: bumper.r });
  }
  const pucks: Puck[] = [];
  for (const puck of level.pucks) {
    pucks.push(makePuck(puck.x, puck.y, 0));
    pucks.push(makePuck(BOARD_WIDTH - puck.x, BOARD_HEIGHT - puck.y, 1));
  }
  return { gap, bumpers, pucks };
}

/**
 * One fixed physics tick: two sub-steps of movement, walls, the centre wall
 * with its gap, bumpers, puck-puck impulses, then friction. Ported 1:1 from
 * the legacy stepWorld so the migrated game feels identical.
 */
export function stepWorld(
  pucks: Puck[],
  gap: readonly [number, number],
  bumpers: readonly Bumper[],
): void {
  for (let sub = 0; sub < 2; sub += 1) {
    for (const puck of pucks) {
      if (puck.vx || puck.vy) {
        puck.x += (puck.vx * FIXED_DT) / 2;
        puck.y += (puck.vy * FIXED_DT) / 2;
      }
    }
    for (const puck of pucks) {
      const lo = ARENA_LEFT + puck.r;
      const hi = ARENA_RIGHT - puck.r;
      const top = ARENA_TOP + puck.r;
      const bottom = ARENA_BOTTOM - puck.r;
      if (puck.x < lo) {
        puck.x = lo;
        puck.vx = Math.abs(puck.vx) * REST_WALL;
      } else if (puck.x > hi) {
        puck.x = hi;
        puck.vx = -Math.abs(puck.vx) * REST_WALL;
      }
      if (puck.y < top) {
        puck.y = top;
        puck.vy = Math.abs(puck.vy) * REST_WALL;
      } else if (puck.y > bottom) {
        puck.y = bottom;
        puck.vy = -Math.abs(puck.vy) * REST_WALL;
      }

      if (!(puck.y + puck.r <= WALL_TOP || puck.y - puck.r >= WALL_BOTTOM)) {
        const segment: readonly [number, number] | null =
          puck.x < gap[0] ? [ARENA_LEFT, gap[0]] : puck.x > gap[1] ? [gap[1], ARENA_RIGHT] : null;
        if (segment) {
          const cx = clamp(puck.x, segment[0], segment[1]);
          const cy = clamp(puck.y, WALL_TOP, WALL_BOTTOM);
          const dx = puck.x - cx;
          const dy = puck.y - cy;
          const distance = Math.hypot(dx, dy);
          let nx: number | null = null;
          let ny = 0;
          if (distance === 0) {
            nx = 0;
            ny = puck.y < WALL_MID ? -1 : 1;
            puck.y = ny < 0 ? WALL_TOP - puck.r - 0.1 : WALL_BOTTOM + puck.r + 0.1;
          } else if (distance < puck.r) {
            nx = dx / distance;
            ny = dy / distance;
            puck.x = cx + nx * (puck.r + 0.1);
            puck.y = cy + ny * (puck.r + 0.1);
          }
          if (nx !== null) {
            const vn = puck.vx * nx + puck.vy * ny;
            if (vn < 0) {
              puck.vx -= (1 + REST_WALL) * vn * nx;
              puck.vy -= (1 + REST_WALL) * vn * ny;
            }
          }
        }
      }

      for (const bumper of bumpers) {
        const dx = puck.x - bumper.x;
        const dy = puck.y - bumper.y;
        const rr = puck.r + bumper.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        puck.x = bumper.x + nx * (rr + 0.1);
        puck.y = bumper.y + ny * (rr + 0.1);
        const vn = puck.vx * nx + puck.vy * ny;
        if (vn < 0) {
          puck.vx -= (1 + REST_BUMPER) * vn * nx;
          puck.vy -= (1 + REST_BUMPER) * vn * ny;
        }
      }
    }

    for (let i = 0; i < pucks.length; i += 1) {
      const a = pucks[i];
      if (!a) continue;
      for (let j = i + 1; j < pucks.length; j += 1) {
        const b = pucks[j];
        if (!b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const overlap = (rr - d) / 2;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        const relative = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (relative > 0) {
          const impulse = ((1 + REST_PUCK) * relative) / 2;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
        }
      }
    }
  }

  for (const puck of pucks) {
    if (puck.vx || puck.vy) {
      puck.vx *= FRICTION;
      puck.vy *= FRICTION;
      if (puck.vx * puck.vx + puck.vy * puck.vy < STOP_SPEED * STOP_SPEED) {
        puck.vx = 0;
        puck.vy = 0;
      }
    }
  }
}

export function allStopped(pucks: readonly Puck[]): boolean {
  return pucks.every((puck) => puck.vx === 0 && puck.vy === 0);
}

/** Number of pucks currently in each half: [bottom, top]. */
export function halfCounts(pucks: readonly Puck[]): [number, number] {
  const counts: [number, number] = [0, 0];
  for (const puck of pucks) counts[sideOf(puck.y)] += 1;
  return counts;
}

export function segmentDistance(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq ? clamp(((cx - x1) * dx + (cy - y1) * dy) / lengthSq, 0, 1) : 0;
  return Math.hypot(cx - (x1 + t * dx), cy - (y1 + t * dy));
}

/** True when the segment does not touch any bumper (with `clearance`). */
export function lineClear(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bumpers: readonly Bumper[],
  clearance: number,
): boolean {
  for (const bumper of bumpers) {
    if (segmentDistance(x1, y1, x2, y2, bumper.x, bumper.y) <= bumper.r + clearance) return false;
  }
  return true;
}

/** Points inside the centre gap that the AI aims at. */
export function gapTargets(gap: readonly [number, number]): Vec[] {
  return [
    { x: gap[0] + 18, y: WALL_MID },
    { x: (gap[0] + gap[1]) / 2, y: WALL_MID },
    { x: gap[1] - 18, y: WALL_MID },
  ];
}

/**
 * Legacy AI shot: pick a slow puck on the top half (preferring one with a
 * clear lane), aim at a visible gap target with a small error, random power.
 */
export function aiChooseShot(
  pucks: readonly Puck[],
  gap: readonly [number, number],
  bumpers: readonly Bumper[],
  ai: AiParams,
  random: RandomFn = Math.random,
): Shot | null {
  const candidates: number[] = [];
  pucks.forEach((puck, index) => {
    if (sideOf(puck.y) === 1 && puck.vx * puck.vx + puck.vy * puck.vy < 400) candidates.push(index);
  });
  if (candidates.length === 0) return null;

  const targets = gapTargets(gap);
  const visible = candidates.filter((index) => {
    const puck = pucks[index];
    return puck ? targets.some((t) => lineClear(puck.x, puck.y, t.x, t.y, bumpers, PUCK_RADIUS + 2)) : false;
  });
  const pool = visible.length ? visible : candidates;
  const index = pool[Math.floor(random() * pool.length)] ?? pool[0];
  const puck = index === undefined ? undefined : pucks[index];
  if (index === undefined || !puck) return null;

  const clearTargets = targets.filter((t) => lineClear(puck.x, puck.y, t.x, t.y, bumpers, PUCK_RADIUS + 2));
  const targetPool = clearTargets.length ? clearTargets : targets;
  const target = targetPool[Math.floor(random() * targetPool.length)] ?? targetPool[0];
  if (!target) return null;

  const error = Math.max(0.01, ai.aimError);
  const angle =
    Math.atan2(target.y - puck.y, target.x - puck.x) + (random() * 2 - 1) * error;
  const speed = Math.min(
    SPEED_CAP,
    ai.powerMin + random() * Math.max(0, ai.powerMax - ai.powerMin),
  );
  return { index, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
}

/**
 * Conservative billiard check: can a puck shot from (x, y) reach the centre
 * gap while bouncing off walls and bumpers? Used by the campaign validator.
 */
export function shotReachesGap(
  x: number,
  y: number,
  gap: readonly [number, number],
  bumpers: readonly Bumper[],
): boolean {
  const step = 1.5;
  for (let angleIndex = 0; angleIndex < 180; angleIndex += 1) {
    const angle = (angleIndex / 180) * Math.PI * 2;
    let px = x;
    let py = y;
    let dx = Math.cos(angle);
    let dy = Math.sin(angle);
    let bounces = 0;
    for (let stepIndex = 0; stepIndex < 2500; stepIndex += 1) {
      px += dx * step;
      py += dy * step;

      if (px < ARENA_LEFT + PUCK_RADIUS) {
        px = 2 * (ARENA_LEFT + PUCK_RADIUS) - px;
        dx = -dx;
        bounces += 1;
      } else if (px > ARENA_RIGHT - PUCK_RADIUS) {
        px = 2 * (ARENA_RIGHT - PUCK_RADIUS) - px;
        dx = -dx;
        bounces += 1;
      }
      if (py < ARENA_TOP + PUCK_RADIUS) {
        py = 2 * (ARENA_TOP + PUCK_RADIUS) - py;
        dy = -dy;
        bounces += 1;
      } else if (py > ARENA_BOTTOM - PUCK_RADIUS) {
        py = 2 * (ARENA_BOTTOM - PUCK_RADIUS) - py;
        dy = -dy;
        bounces += 1;
      }

      for (const bumper of bumpers) {
        const bx = px - bumper.x;
        const by = py - bumper.y;
        const distance = Math.hypot(bx, by);
        const radius = bumper.r + PUCK_RADIUS;
        if (distance < radius && distance > 0) {
          const nx = bx / distance;
          const ny = by / distance;
          const dot = dx * nx + dy * ny;
          if (dot < 0) {
            dx -= 2 * dot * nx;
            dy -= 2 * dot * ny;
          }
          px = bumper.x + nx * (radius + 0.01);
          py = bumper.y + ny * (radius + 0.01);
          bounces += 1;
        }
      }

      if (px >= gap[0] && px <= gap[1] && py >= WALL_TOP && py <= WALL_BOTTOM) return true;
      if (bounces > 30) break;
    }
  }
  return false;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: SlingPuckLevelData): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");

  const half = level.gap.w / 2;
  if (!Number.isFinite(level.gap.c) || !Number.isFinite(level.gap.w)) {
    problems.push("Gap must be numeric.");
  } else {
    if (level.gap.w < PUCK_RADIUS * 3 || level.gap.w > 300) {
      problems.push(`Gap width ${level.gap.w} is out of range.`);
    }
    if (level.gap.c - half < ARENA_LEFT + 4 || level.gap.c + half > ARENA_RIGHT - 4) {
      problems.push("Gap must sit inside the centre wall.");
    }
  }

  if (level.pucks.length !== PUCKS_PER_SIDE) {
    problems.push(`Expected ${PUCKS_PER_SIDE} pucks, got ${level.pucks.length}.`);
  }
  level.pucks.forEach((puck, index) => {
    if (
      puck.x < ARENA_LEFT + PUCK_RADIUS ||
      puck.x > ARENA_RIGHT - PUCK_RADIUS ||
      puck.y < WALL_BOTTOM + PUCK_RADIUS ||
      puck.y > ARENA_BOTTOM - PUCK_RADIUS
    ) {
      problems.push(`Puck ${index + 1} is outside the bottom half.`);
    }
  });
  for (let i = 0; i < level.pucks.length; i += 1) {
    const a = level.pucks[i];
    if (!a) continue;
    for (let j = i + 1; j < level.pucks.length; j += 1) {
      const b = level.pucks[j];
      if (!b) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < PUCK_RADIUS * 2) {
        problems.push(`Pucks ${i + 1} and ${j + 1} overlap.`);
      }
    }
  }

  level.bumpers.forEach((bumper, index) => {
    if (bumper.r < 6 || bumper.r > 30) problems.push(`Bumper ${index + 1} radius is out of range.`);
    if (
      bumper.x < ARENA_LEFT + bumper.r ||
      bumper.x > ARENA_RIGHT - bumper.r ||
      bumper.y < WALL_BOTTOM + bumper.r ||
      bumper.y > ARENA_BOTTOM - bumper.r
    ) {
      problems.push(`Bumper ${index + 1} is outside the arena.`);
    }
  });

  const ai = level.ai;
  if (
    !Number.isFinite(ai.delayMin) ||
    !Number.isFinite(ai.delayMax) ||
    ai.delayMin < 0 ||
    ai.delayMax < ai.delayMin
  ) {
    problems.push("AI delays are invalid.");
  }
  if (!Number.isFinite(ai.aimError) || ai.aimError < 0 || ai.aimError > 1) {
    problems.push("AI aim error must be between 0 and 1.");
  }
  if (
    !Number.isFinite(ai.powerMin) ||
    !Number.isFinite(ai.powerMax) ||
    ai.powerMin <= 0 ||
    ai.powerMax < ai.powerMin
  ) {
    problems.push("AI power range is invalid.");
  }

  if (level.objective.type !== "clear") problems.push("Objective must be clear.");
  if (!(level.objective.parTime > 0)) problems.push("Par time must be positive.");
  if (!(level.objective.parShots > 0)) problems.push("Par shots must be positive.");

  return problems;
}

/** Every bottom-half puck can reach the centre gap. */
export function isLevelSolvable(level: SlingPuckLevelData): boolean {
  const { gap, bumpers } = buildRound(level);
  return level.pucks.every((puck) => shotReachesGap(puck.x, puck.y, gap, bumpers));
}
