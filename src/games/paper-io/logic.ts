/*
 * Paper.io rules: claim territory by looping out and back, cut rival trails
 * and survive the clock. Ported from Gaming/paper-io.js; no Phaser, no DOM.
 */

export const GRID_W = 34;
export const GRID_H = 34;
export const CELL_COUNT = GRID_W * GRID_H;
export const SPEED = 5;
export const TIME_LIMIT = 120;

/** R D L U */
export const DX = [1, 0, -1, 0] as const;
export const DY = [0, 1, 0, -1] as const;
export type Dir = 0 | 1 | 2 | 3;
export const DIRS: readonly Dir[] = [0, 1, 2, 3];

export const reverseDir = (dir: Dir): Dir => ((dir + 2) % 4) as Dir;

export type PaperIoModifier = "calm" | "normal" | "greedy" | "relentless";

export interface ModifierProfile {
  label: string;
  excursion: number;
  homeBias: number;
  reckless: number;
}

export const MODIFIERS: Record<PaperIoModifier, ModifierProfile> = {
  calm: { label: "Calm", excursion: -1, homeBias: 2, reckless: -0.01 },
  normal: { label: "Standard", excursion: 0, homeBias: 0, reckless: 0 },
  greedy: { label: "Greedy", excursion: 2, homeBias: -1, reckless: 0.02 },
  relentless: { label: "Relentless", excursion: 2, homeBias: 1, reckless: 0.01 },
};

export const MODIFIER_IDS: readonly PaperIoModifier[] = ["calm", "normal", "greedy", "relentless"];

/** One campaign arena: everything needed to rebuild a match deterministically. */
export interface PaperIoLevel {
  name: string;
  seed: number;
  time: number;
  target: number;
  bots: number;
  skill: number;
  mod: PaperIoModifier;
}

export interface PlanLeg {
  dir: Dir;
  len: number;
}

export interface PaperIoPlayer {
  id: number;
  x: number;
  y: number;
  cx: number;
  cy: number;
  dir: Dir;
  alive: boolean;
  trail: number[];
  trailSet: Set<number>;
  plan: PlanLeg[];
  leg: number;
  isBot: boolean;
  skill: number;
  hidden: boolean;
}

export interface PaperIoState {
  grid: Int8Array;
  players: PaperIoPlayer[];
  t: number;
  over: boolean;
  seed: number;
  rnd: () => number;
  kills: number[];
  timeLimit: number;
  modifier: PaperIoModifier;
}

export interface NewGameOptions {
  skill?: number;
  time?: number;
  modifier?: PaperIoModifier;
}

export interface SpawnSpot {
  x: number;
  y: number;
  dir: Dir;
}

/** Corner homes, matching the legacy arena. R D L U. */
export const SPAWNS: readonly SpawnSpot[] = [
  { x: 5, y: 28, dir: 3 },
  { x: 28, y: 28, dir: 2 },
  { x: 5, y: 5, dir: 0 },
  { x: 28, y: 5, dir: 1 },
];
export const HOME_RADIUS = 2;

export const idx = (x: number, y: number): number => y * GRID_W + x;

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && x < GRID_W && y >= 0 && y < GRID_H;
}

/** The legacy seeded RNG (mulberry32). Never Math.random. */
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

export function newGame(seed: number, options: NewGameOptions = {}): PaperIoState {
  const rnd = mulberry32(seed);
  const grid = new Int8Array(CELL_COUNT).fill(-1);
  const skill = Math.max(0, Math.min(1, options.skill ?? 0.25));
  const players: PaperIoPlayer[] = [];

  for (const [id, spot] of SPAWNS.entries()) {
    for (let y = spot.y - HOME_RADIUS; y <= spot.y + HOME_RADIUS; y += 1) {
      for (let x = spot.x - HOME_RADIUS; x <= spot.x + HOME_RADIUS; x += 1) {
        if (inBounds(x, y)) grid[idx(x, y)] = id;
      }
    }
    players.push({
      id,
      x: spot.x + 0.5,
      y: spot.y + 0.5,
      cx: spot.x,
      cy: spot.y,
      dir: spot.dir,
      alive: true,
      trail: [],
      trailSet: new Set<number>(),
      plan: [],
      leg: 0,
      isBot: id > 0,
      skill: id > 0 ? skill : 1,
      hidden: false,
    });
  }

  return {
    grid,
    players,
    t: 0,
    over: false,
    seed,
    rnd,
    kills: [0, 0, 0, 0],
    timeLimit: Math.max(20, options.time ?? TIME_LIMIT),
    modifier: options.modifier ?? "normal",
  };
}

export function areaOf(g: PaperIoState, id: number): number {
  let n = 0;
  for (let k = 0; k < g.grid.length; k += 1) if (g.grid[k] === id) n += 1;
  return n;
}

/*
 * Trail closure: trail cells become territory, plus any pocket enclosed by
 * the new territory (flood from the border).
 */
export function closeTrail(g: PaperIoState, p: PaperIoPlayer): number {
  for (const c of p.trail) g.grid[c] = p.id;
  p.trail = [];
  p.trailSet.clear();

  const mark = new Uint8Array(CELL_COUNT);
  const queue: number[] = [];
  const seed = (c: number): void => {
    if (g.grid[c] !== p.id && !mark[c]) {
      mark[c] = 1;
      queue.push(c);
    }
  };
  for (let x = 0; x < GRID_W; x += 1) {
    seed(idx(x, 0));
    seed(idx(x, GRID_H - 1));
  }
  for (let y = 0; y < GRID_H; y += 1) {
    seed(idx(0, y));
    seed(idx(GRID_W - 1, y));
  }
  while (queue.length > 0) {
    const c = queue.pop();
    if (c === undefined) break;
    const x = c % GRID_W;
    const y = (c / GRID_W) | 0;
    for (const d of DIRS) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (!inBounds(nx, ny)) continue;
      const nc = idx(nx, ny);
      if (g.grid[nc] !== p.id && !mark[nc]) {
        mark[nc] = 1;
        queue.push(nc);
      }
    }
  }

  let gained = 0;
  for (let c = 0; c < CELL_COUNT; c += 1) {
    if (g.grid[c] !== p.id && !mark[c]) {
      g.grid[c] = p.id;
      gained += 1;
    }
  }
  return gained;
}

export function kill(g: PaperIoState, p: PaperIoPlayer, deaths: number[]): void {
  for (let c = 0; c < g.grid.length; c += 1) if (g.grid[c] === p.id) g.grid[c] = -1;
  p.alive = false;
  p.trail = [];
  p.trailSet.clear();
  p.plan = [];
  deaths.push(p.id);
}

/*
 * Entering a fresh cell: die on walls and your own trail, cut rivals, drop
 * trail outside home, close loops back home.
 */
export function processEnter(
  g: PaperIoState,
  p: PaperIoPlayer,
  nx: number,
  ny: number,
  deaths: number[],
): void {
  if (!inBounds(nx, ny)) {
    kill(g, p, deaths);
    return;
  }
  const c = idx(nx, ny);
  if (p.trailSet.has(c)) {
    kill(g, p, deaths);
    return;
  }
  for (const q of g.players) {
    if (q !== p && q.alive && q.trailSet.has(c)) {
      kill(g, q, deaths);
      if (p.alive && p.id === 0) g.kills[0] = (g.kills[0] ?? 0) + 1;
    }
  }
  if (!p.alive) return;
  if (g.grid[c] === p.id) {
    if (p.trail.length > 0) closeTrail(g, p);
  } else {
    p.trail.push(c);
    p.trailSet.add(c);
  }
}

/* ------------------------------ bot brains ------------------------------ */

export function deadlyAhead(_g: PaperIoState, p: PaperIoPlayer, d: Dir): boolean {
  const nx = p.cx + DX[d];
  const ny = p.cy + DY[d];
  if (!inBounds(nx, ny)) return true;
  return p.trailSet.has(idx(nx, ny));
}

export function safeDir(g: PaperIoState, p: PaperIoPlayer, d: number): boolean {
  if (d < 0 || d > 3) return false;
  const dir = d as Dir;
  return reverseDir(dir) !== p.dir && !deadlyAhead(g, p, dir);
}

export function nearestHomeDir(g: PaperIoState, p: PaperIoPlayer): number {
  let tx = -1;
  let ty = -1;
  let bd = 1e9;
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      if (g.grid[idx(x, y)] === p.id) {
        const dd = Math.abs(x - p.cx) + Math.abs(y - p.cy);
        if (dd < bd) {
          bd = dd;
          tx = x;
          ty = y;
        }
      }
    }
  }
  if (tx < 0) return -1;
  const sx = Math.sign(tx - p.cx);
  const sy = Math.sign(ty - p.cy);
  const dx = sx > 0 ? 0 : sx < 0 ? 2 : -1;
  const dy = sy > 0 ? 1 : sy < 0 ? 3 : -1;
  const cand: number[] = [];
  if (Math.abs(tx - p.cx) >= Math.abs(ty - p.cy)) {
    if (dx >= 0) cand.push(dx);
    if (dy >= 0) cand.push(dy);
  } else {
    if (dy >= 0) cand.push(dy);
    if (dx >= 0) cand.push(dx);
  }
  for (const d of cand) if (safeDir(g, p, d)) return d;
  for (const d of cand) {
    if (d !== reverseDir(p.dir) && !deadlyAhead(g, p, d as Dir)) return d;
  }
  return -1;
}

export function makePlan(g: PaperIoState, p: PaperIoPlayer): void {
  const rev = reverseDir(p.dir);
  let bestD = -1;
  let bestS = -1;
  for (const d of DIRS) {
    if (d === rev || deadlyAhead(g, p, d)) continue;
    let s = 0;
    for (let k = 1; k <= 7; k += 1) {
      const nx = p.cx + DX[d] * k;
      const ny = p.cy + DY[d] * k;
      if (!inBounds(nx, ny)) break;
      if (g.grid[idx(nx, ny)] !== p.id) s += 1;
    }
    s += g.rnd() * 0.9;
    if (s > bestS) {
      bestS = s;
      bestD = d;
    }
  }
  if (bestD < 0) {
    for (const d of DIRS) {
      if (d !== rev && !deadlyAhead(g, p, d)) {
        bestD = d;
        break;
      }
    }
  }
  if (bestD < 0) bestD = p.dir;
  const d1 = bestD as Dir;
  const side = g.rnd() < 0.5 ? 1 : 3;
  let d2 = ((d1 + side) % 4) as Dir;
  if (d2 === reverseDir(d1)) d2 = ((d1 + 3) % 4) as Dir;
  const mod = MODIFIERS[g.modifier] ?? MODIFIERS.normal;
  const span = Math.max(2, 4 + Math.round(p.skill * 2) + mod.excursion);
  const l1 = (3 + Math.floor(g.rnd() * span)) * 4;
  const l2 = (2 + Math.floor(g.rnd() * span)) * 4;
  p.plan = [
    { dir: d1, len: l1 },
    { dir: d2, len: l2 },
    { dir: reverseDir(d1), len: l1 + 8 },
    { dir: reverseDir(d2), len: l2 + 8 },
  ];
  p.leg = 0;
}

export function botDir(g: PaperIoState, p: PaperIoPlayer): number {
  const home = g.grid[idx(p.cx, p.cy)] === p.id;
  if (home && p.trail.length === 0) {
    if (p.plan.length === 0 || p.leg >= p.plan.length) makePlan(g, p);
  }
  if (p.trail.length > 0) {
    const mod = MODIFIERS[g.modifier] ?? MODIFIERS.normal;
    const homeLimit = Math.max(6, 10 + Math.round((1 - p.skill) * 6) - mod.homeBias);
    if (p.trail.length > homeLimit || g.rnd() < 0.08 - p.skill * 0.03 + mod.reckless) {
      const hd = nearestHomeDir(g, p);
      if (hd >= 0) return hd;
    }
  }
  if (p.plan.length > 0 && p.leg < p.plan.length) {
    let guard = 0;
    while (p.leg < p.plan.length && (p.plan[p.leg]?.len ?? 0) <= 0) p.leg += 1;
    while (p.leg < p.plan.length && guard < 6) {
      guard += 1;
      const leg = p.plan[p.leg];
      if (!leg) break;
      if (leg.len <= 0) {
        p.leg += 1;
        continue;
      }
      if (safeDir(g, p, leg.dir)) {
        leg.len -= 1;
        return leg.dir;
      }
      p.plan = [];
      break;
    }
  }
  if (p.trail.length > 0) {
    const hd = nearestHomeDir(g, p);
    if (hd >= 0) return hd;
  }
  const choices: Dir[] = [p.dir, ((p.dir + 1) % 4) as Dir, ((p.dir + 3) % 4) as Dir];
  for (const d of choices) if (safeDir(g, p, d)) return d;
  for (const d of choices) if (!deadlyAhead(g, p, d)) return d;
  return p.dir;
}

/* -------------------------------- stepping ------------------------------- */

export interface StepResult {
  deaths: number[];
  over: boolean;
}

/**
 * Advance the world by dt seconds. want[id] is that player's desired
 * direction (or -1). Returns this step's events.
 */
export function stepGame(g: PaperIoState, dt: number, want: readonly number[] = []): StepResult {
  const deaths: number[] = [];
  if (g.over) return { deaths, over: g.over };
  g.t += dt;

  for (const p of g.players) {
    if (!p.alive || p.isBot) continue;
    const wd = want[p.id] ?? -1;
    if (wd >= 0 && wd <= 3) {
      const dir = wd as Dir;
      if (dir !== p.dir && reverseDir(dir) !== p.dir) p.dir = dir;
    }
  }

  /* Sub-step so no cell boundary is ever skipped. */
  let rem = dt;
  while (rem > 1e-9 && !g.over) {
    const sub = Math.min(rem, 0.18);
    rem -= sub;
    for (const p of g.players) {
      if (!p.alive) continue;
      p.x += DX[p.dir] * SPEED * sub;
      p.y += DY[p.dir] * SPEED * sub;
      const nx = Math.floor(p.x);
      const ny = Math.floor(p.y);
      if (nx !== p.cx || ny !== p.cy) {
        p.cx = nx;
        p.cy = ny;
        processEnter(g, p, nx, ny, deaths);
        /* Bots decide once per cell, not once per frame: plan legs and
         * trail limits are measured in cells. */
        if (p.alive && p.isBot) {
          const wd = botDir(g, p);
          if (wd >= 0 && wd <= 3) {
            const dir = wd as Dir;
            if (dir !== p.dir && reverseDir(dir) !== p.dir) p.dir = dir;
          }
        }
      }
    }
  }

  if (g.t >= g.timeLimit) g.over = true;
  return { deaths, over: g.over };
}

/* --------------------------------- hints --------------------------------- */

/** Nearest route back home (or a few cells ahead when already home). */
export function hintPath(g: PaperIoState, id: number, limit = 24): number[] {
  const p = g.players[id];
  if (!p || !p.alive) return [];

  if (p.trail.length === 0) {
    const d = hintDirection(g, id);
    if (d === null) return [];
    const cells: number[] = [];
    let x = p.cx;
    let y = p.cy;
    for (let i = 0; i < Math.min(3, limit); i += 1) {
      x += DX[d];
      y += DY[d];
      if (!inBounds(x, y)) break;
      cells.push(idx(x, y));
    }
    return cells;
  }

  const start = idx(p.cx, p.cy);
  const prev = new Int32Array(CELL_COUNT).fill(-2);
  prev[start] = -1;
  const queue: number[] = [start];
  let found = -1;
  for (let qi = 0; qi < queue.length && found < 0; qi += 1) {
    const c = queue[qi];
    if (c === undefined) break;
    const x = c % GRID_W;
    const y = (c / GRID_W) | 0;
    for (const d of DIRS) {
      if (c === start && d === reverseDir(p.dir)) continue;
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (!inBounds(nx, ny)) continue;
      const nc = idx(nx, ny);
      if (prev[nc] !== -2 || p.trailSet.has(nc)) continue;
      prev[nc] = c;
      if (g.grid[nc] === p.id) {
        found = nc;
        break;
      }
      queue.push(nc);
    }
  }
  if (found < 0) return [];

  const path: number[] = [];
  let cursor = found;
  while (cursor !== start && cursor >= 0 && path.length < limit) {
    path.push(cursor);
    cursor = prev[cursor] ?? -1;
  }
  path.reverse();
  return path;
}

/** Best safe direction to open new land; pure, never mutates the game. */
export function hintDirection(g: PaperIoState, id: number): Dir | null {
  const p = g.players[id];
  if (!p || !p.alive) return null;
  const back = reverseDir(p.dir);
  let best: Dir | null = null;
  let bestScore = -1;
  for (const d of DIRS) {
    if (d === back || deadlyAhead(g, p, d)) continue;
    let score = 0;
    for (let k = 1; k <= 7; k += 1) {
      const nx = p.cx + DX[d] * k;
      const ny = p.cy + DY[d] * k;
      if (!inBounds(nx, ny)) break;
      if (g.grid[idx(nx, ny)] !== p.id) score += 1;
    }
    if (d === p.dir) score += 0.75;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

/* ----------------------------- level checks ------------------------------ */

export function levelProblems(level: PaperIoLevel): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.seed) || level.seed < 0) problems.push("Seed must be a non-negative integer.");
  if (!Number.isFinite(level.time) || level.time < 20 || level.time > 600) {
    problems.push("Time must be between 20 and 600 seconds.");
  }
  if (!Number.isInteger(level.target) || level.target < 1 || level.target > 100) {
    problems.push("Target must be 1-100% land.");
  }
  if (!Number.isInteger(level.bots) || level.bots < 1 || level.bots > 3) {
    problems.push("Bots must be 1-3.");
  }
  if (!Number.isFinite(level.skill) || level.skill < 0 || level.skill > 1) {
    problems.push("Skill must be between 0 and 1.");
  }
  if (!Object.prototype.hasOwnProperty.call(MODIFIERS, level.mod)) {
    problems.push(`Unknown modifier "${String(level.mod)}".`);
  }
  for (const spot of SPAWNS) {
    if (
      spot.x - HOME_RADIUS < 0 ||
      spot.y - HOME_RADIUS < 0 ||
      spot.x + HOME_RADIUS >= GRID_W ||
      spot.y + HOME_RADIUS >= GRID_H
    ) {
      problems.push("A spawn home leaves the arena.");
    }
  }
  for (let i = 0; i < SPAWNS.length; i += 1) {
    for (let j = i + 1; j < SPAWNS.length; j += 1) {
      const a = SPAWNS[i];
      const b = SPAWNS[j];
      if (!a || !b) continue;
      if (Math.abs(a.x - b.x) <= HOME_RADIUS * 2 && Math.abs(a.y - b.y) <= HOME_RADIUS * 2) {
        problems.push("Two spawn homes overlap.");
      }
    }
  }
  return problems;
}

/** Arcade levels have no single solution; playable means structurally sound. */
export function isLevelPlayable(level: PaperIoLevel): boolean {
  return levelProblems(level).length === 0;
}
