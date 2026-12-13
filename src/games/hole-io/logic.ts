/*
 * Hole.io rules: steer a growing hole through the city, swallow everything
 * that fits, outgrow the rival holes and hit the level's score target before
 * the clock runs out. Ported from Gaming/hole-io.js; no Phaser, no DOM, so the
 * whole simulation is deterministic and testable headlessly.
 */

export const VIEW_W = 800;
export const VIEW_H = 520;
export const WORLD_W = 1600;
export const WORLD_H = 1000;
export const TIME_MS = 90000;
export const WAVE_BONUS_MS = 15000;
export const WAVE_BONUS_SCORE = 150;
export const HEADSTART_MS = 2200;
export const PLAYER_SPEED = 172;
export const BOT_SPEED: readonly number[] = [128, 118, 124, 112];
export const SEAT_COLORS: readonly string[] = ["#6366f1", "#ef4444", "#f59e0b", "#10b981"];
export const SEAT_NAMES: readonly string[] = ["Indigo", "Red", "Amber", "Green"];
export const MAX_TIME_BONUS_MS = 180000;

export type ThemeId = "suburb" | "downtown" | "park" | "industrial";
export type HoleIoMod = "rival" | "rush" | "first" | "nohead" | "fast" | "double";

export const THEME_IDS: readonly ThemeId[] = ["suburb", "downtown", "park", "industrial"];
export const HOLE_MODS: readonly HoleIoMod[] = ["rival", "rush", "first", "nohead", "fast", "double"];

export interface ObjectType {
  id: string;
  r: number;
  score: number;
  n: number;
}

export const TYPES: readonly ObjectType[] = [
  { id: "hydrant", r: 8, score: 10, n: 26 },
  { id: "person", r: 7, score: 15, n: 22 },
  { id: "tree", r: 13, score: 20, n: 20 },
  { id: "car", r: 19, score: 40, n: 16 },
  { id: "bus", r: 29, score: 80, n: 9 },
  { id: "house", r: 42, score: 150, n: 10 },
];

/* City themes multiply the object counts so each level band feels different. */
export const THEMES: Record<ThemeId, Record<string, number>> = {
  suburb: { hydrant: 0.9, person: 1.05, tree: 1.1, car: 0.9, bus: 0.7, house: 1.15 },
  downtown: { hydrant: 1.0, person: 1.2, tree: 0.7, car: 1.25, bus: 1.3, house: 0.8 },
  park: { hydrant: 0.8, person: 1.15, tree: 1.5, car: 0.7, bus: 0.5, house: 0.7 },
  industrial: { hydrant: 1.3, person: 0.9, tree: 0.6, car: 1.1, bus: 1.25, house: 1.0 },
};

export interface HoleIoObjective {
  type: "target-score";
  target: number;
}

/** One campaign arena: everything needed to rebuild a match deterministically. */
export interface HoleIoLevel {
  name: string;
  theme: ThemeId;
  arena: readonly [number, number];
  time: number;
  target: number;
  speed: number;
  density: number;
  waveBonus: number;
  mods: readonly HoleIoMod[];
  seed: number;
  objective: HoleIoObjective;
}

export interface Point {
  x: number;
  y: number;
}

export interface Hole {
  x: number;
  y: number;
  r: number;
  score: number;
}

export interface CityObject {
  x: number;
  y: number;
  r: number;
  score: number;
  type: string;
}

export interface Tier {
  id: string;
  r: number;
  score: number;
  n: number;
}

export interface HeadStart {
  first: number;
  ms: number;
}

export interface HoleIoState {
  seed: number;
  wave: number;
  phase: "play" | "over";
  cleared: boolean;
  /** Remaining time in milliseconds (the legacy state uses ms too). */
  timeLeft: number;
  worldW: number;
  worldH: number;
  density: number;
  theme: ThemeId | null;
  botSpeedMul: number;
  waveBonusMs: number;
  mods: readonly HoleIoMod[];
  headStart: HeadStart;
  holes: Hole[];
  objs: CityObject[];
  taken: number[];
  spawns: Point[];
  botCool: number[];
  level: number;
  target: number;
  rnd: () => number;
}

export interface NewGameOptions {
  level?: HoleIoLevel;
  levelNumber?: number;
}

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** The legacy seeded RNG (mulberry32). Never Math.random. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function radiusFor(score: number): number {
  return 16 + 2.2 * Math.sqrt(Math.max(0, score));
}

export function canSwallow(holeR: number, objR: number): boolean {
  return holeR >= objR * 1.5 + 2;
}

export function waveSeed(seed: number, wave: number): number {
  return (seed + Math.imul(wave, 0x9e3779b9)) >>> 0;
}

/** The legacy per-level seed: same level number, same city, every run. */
export function seedForLevel(levelNumber: number): number {
  return (Math.imul(levelNumber | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
}

export function waveCounts(wave: number, density = 1, theme: ThemeId | null = null, rush = false): Tier[] {
  const grow = rush ? 0.3 : 0.22;
  const cap = rush ? 2.5 : 2;
  const factor = Math.min(cap, 1 + grow * (wave - 1)) * (density || 1);
  const mix = theme ? THEMES[theme] : null;
  return TYPES.map((type) => ({
    id: type.id,
    r: type.r,
    score: type.score,
    n: Math.max(1, Math.round(type.n * factor * (mix?.[type.id] ?? 1))),
  }));
}

/*
 * The legacy solvability proof: the cumulative score of the smallest tiers
 * must be enough to grow the hole until it can swallow the next tier.
 */
export function citySolvable(tiers: readonly Tier[]): boolean {
  const sorted = [...tiers].sort((a, b) => a.r - b.r);
  let cumulative = 0;
  for (const tier of sorted) {
    const needScore = Math.max(0, (tier.r * 1.5 + 2 - 16) / 2.2) ** 2;
    if (cumulative + 1e-9 < needScore) return false;
    cumulative += tier.score * tier.n;
  }
  return true;
}

export function ensureSolvable(tiers: readonly Tier[]): Tier[] {
  const copy = tiers.map((tier) => ({ ...tier }));
  let guard = 0;
  while (!citySolvable(copy) && guard < 500) {
    const first = copy[0];
    if (!first) break;
    first.n += 2;
    guard += 1;
  }
  return copy;
}

/** Corner spawns in the legacy order (top-left, top-right, bottom-left, bottom-right), shuffled by seed. */
export function makeSpawns(rnd: () => number, w = WORLD_W, h = WORLD_H): Point[] {
  const corners: [number, number][] = [
    [0.22, 0.25],
    [0.78, 0.25],
    [0.22, 0.75],
    [0.78, 0.75],
  ];
  for (let i = corners.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const a = corners[i];
    const b = corners[j];
    if (a && b) {
      corners[i] = b;
      corners[j] = a;
    }
  }
  return corners.map(([fx, fy]) => ({
    x: Math.round(fx * w + (rnd() * 2 - 1) * 70),
    y: Math.round(fy * h + (rnd() * 2 - 1) * 60),
  }));
}

/*
 * City generator: every object is guaranteed to be placed (the collision gap
 * shrinks step by step), spawn areas are kept clear, and the result is
 * identical for the same seed on every device.
 */
export function makeCity(
  rnd: () => number,
  wave: number,
  spawns: readonly Point[],
  w = WORLD_W,
  h = WORLD_H,
  density = 1,
  theme: ThemeId | null = null,
  rush = false,
): CityObject[] {
  const tiers = ensureSolvable(waveCounts(wave, density, theme, rush));
  const objs: CityObject[] = [];
  for (const tier of tiers) {
    for (let i = 0; i < tier.n; i += 1) {
      let placed: CityObject | null = null;
      for (const gap of [10, 6, 2, 0]) {
        for (let tries = 0; tries < 200 && !placed; tries += 1) {
          const x = tier.r + 14 + rnd() * (w - 2 * (tier.r + 14));
          const y = tier.r + 14 + rnd() * (h - 2 * (tier.r + 14));
          let ok = true;
          for (const spawn of spawns) {
            if (Math.hypot(spawn.x - x, spawn.y - y) < tier.r + 95) {
              ok = false;
              break;
            }
          }
          if (ok) {
            for (const obj of objs) {
              if (Math.hypot(obj.x - x, obj.y - y) < obj.r + tier.r + gap) {
                ok = false;
                break;
              }
            }
          }
          if (ok) placed = { x: Math.round(x), y: Math.round(y), r: tier.r, score: tier.score, type: tier.id };
        }
        if (placed) break;
      }
      if (!placed) {
        placed = {
          x: Math.round(tier.r + 14 + rnd() * (w - 2 * (tier.r + 14))),
          y: Math.round(tier.r + 14 + rnd() * (h - 2 * (tier.r + 14))),
          r: tier.r,
          score: tier.score,
          type: tier.id,
        };
      }
      objs.push(placed);
    }
  }
  return objs;
}

/** Rebuilds one wave of a campaign level exactly as the session does. */
export function cityForLevel(level: HoleIoLevel, wave = 1): CityObject[] {
  const [w, h] = level.arena;
  const spawns = makeSpawns(rng(level.seed), w, h);
  return makeCity(rng(waveSeed(level.seed, wave)), wave, spawns, w, h, level.density, level.theme, level.mods.includes("rush"));
}

export function newGame(seed: number, options: NewGameOptions = {}): HoleIoState {
  const level = options.level;
  const worldW = level?.arena[0] ?? WORLD_W;
  const worldH = level?.arena[1] ?? WORLD_H;
  const mods = level?.mods ?? [];
  const density = level?.density ?? 1;
  const theme = level?.theme ?? null;
  const time = Math.max(20, level?.time ?? TIME_MS / 1000);
  const rnd = rng(seed);
  const spawns = makeSpawns(rnd, worldW, worldH);

  /* Seat shuffle from the legacy multiplayer setup: kept so the head-start roll stays identical. */
  const pool = [0, 1, 2, 3];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const a = pool[i] ?? 0;
    pool[i] = pool[j] ?? 0;
    pool[j] = a;
  }

  let first = Math.floor(rnd() * 4);
  if (mods.includes("first")) first = 0;
  else if (mods.includes("rival")) first = 1 + Math.floor(rnd() * 3);

  const objs = makeCity(rng(waveSeed(seed, 1)), 1, spawns, worldW, worldH, density, theme, mods.includes("rush"));

  return {
    seed,
    wave: 1,
    phase: "play",
    cleared: false,
    timeLeft: time * 1000,
    worldW,
    worldH,
    density,
    theme,
    botSpeedMul: level?.speed ?? 1,
    waveBonusMs: (level?.waveBonus ?? WAVE_BONUS_MS / 1000) * 1000,
    mods,
    headStart: { first, ms: mods.includes("nohead") ? 0 : HEADSTART_MS },
    holes: spawns.map((spawn) => ({ x: spawn.x, y: spawn.y, r: radiusFor(0), score: 0 })),
    objs,
    taken: objs.map(() => 0),
    spawns,
    botCool: [0, 0, 0, 0],
    level: options.levelNumber ?? 0,
    target: level?.target ?? 0,
    rnd,
  };
}

export function nearestEdible(objs: readonly CityObject[], taken: readonly number[], hole: Hole): CityObject | null {
  let best: CityObject | null = null;
  let bestDistance = Infinity;
  for (let i = 0; i < objs.length; i += 1) {
    if (taken[i]) continue;
    const obj = objs[i];
    if (!obj || !canSwallow(hole.r, obj.r)) continue;
    const distance = Math.hypot(obj.x - hole.x, obj.y - hole.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = obj;
    }
  }
  return best;
}

export function nearestAny(objs: readonly CityObject[], taken: readonly number[], hole: Hole): CityObject | null {
  let best: CityObject | null = null;
  let bestDistance = Infinity;
  for (let i = 0; i < objs.length; i += 1) {
    if (taken[i]) continue;
    const obj = objs[i];
    if (!obj) continue;
    const distance = Math.hypot(obj.x - hole.x, obj.y - hole.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = obj;
    }
  }
  return best;
}

export function moveToward(hole: Hole, tx: number, ty: number, speed: number, dt: number): void {
  const dx = tx - hole.x;
  const dy = ty - hole.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 2) return;
  hole.x += (dx / distance) * speed * dt;
  hole.y += (dy / distance) * speed * dt;
}

export function clampHole(hole: Hole, w = WORLD_W, h = WORLD_H): void {
  hole.x = clamp(hole.x, 24, w - 24);
  hole.y = clamp(hole.y, 24, h - 24);
}

export interface HoleInput {
  dx: number;
  dy: number;
  tx: number;
  ty: number;
  hasTarget: boolean;
}

export const IDLE_INPUT: HoleInput = { dx: 0, dy: 0, tx: 0, ty: 0, hasTarget: false };

export interface SimCheats {
  speed?: boolean;
  size?: boolean;
  any?: boolean;
  freeze?: boolean;
  slow?: boolean;
}

export interface StepEvents {
  ate: number;
  waveUp: boolean;
  waveBonusMs: number;
  cleared: boolean;
  over: boolean;
}

/** Swallows every nearby object the hole can fit; grows the hole as it eats. */
export function eat(objs: readonly CityObject[], taken: number[], hole: Hole, ignoreSize: boolean): number {
  let eaten = 0;
  for (let i = 0; i < objs.length; i += 1) {
    if (taken[i]) continue;
    const obj = objs[i];
    if (!obj) continue;
    if (!ignoreSize && !canSwallow(hole.r, obj.r)) continue;
    if (Math.hypot(obj.x - hole.x, obj.y - hole.y) < hole.r * 0.9) {
      taken[i] = 1;
      hole.score += obj.score;
      hole.r = radiusFor(hole.score);
      eaten += 1;
    }
  }
  return eaten;
}

/** Ranking of hole ids by score, highest first (ties keep seat order). */
export function rankHoles(holes: readonly Hole[]): number[] {
  return [0, 1, 2, 3].sort((a, b) => {
    const sa = holes[a]?.score ?? 0;
    const sb = holes[b]?.score ?? 0;
    return sb - sa || a - b;
  });
}

/**
 * Advance the world by dt seconds. `input` is the local player's intent and
 * `cheats` only affect the local hole, matching the legacy solo cheat set.
 */
export function stepGame(
  g: HoleIoState,
  dt: number,
  input: HoleInput = IDLE_INPUT,
  cheats: SimCheats = {},
): StepEvents {
  const events: StepEvents = { ate: 0, waveUp: false, waveBonusMs: 0, cleared: false, over: false };
  if (g.phase !== "play") return events;

  if (g.headStart.ms > 0) g.headStart.ms = Math.max(0, g.headStart.ms - dt * 1000);
  g.timeLeft -= dt * 1000 * (cheats.slow ? 0.25 : 1);
  if (g.timeLeft <= 0) {
    g.timeLeft = 0;
    g.phase = "over";
    g.cleared = false;
    events.over = true;
    return events;
  }

  for (let i = 0; i < g.holes.length; i += 1) {
    const hole = g.holes[i];
    if (!hole) continue;
    if (g.headStart.ms > 0 && i !== g.headStart.first) continue;

    if (i === 0) {
      const speed = PLAYER_SPEED * (cheats.speed ? 2 : 1);
      if (input.dx || input.dy) {
        const length = Math.hypot(input.dx, input.dy) || 1;
        hole.x += (input.dx / length) * speed * dt;
        hole.y += (input.dy / length) * speed * dt;
      } else if (input.hasTarget) {
        moveToward(hole, input.tx, input.ty, speed, dt);
      }
    } else {
      if (cheats.freeze) continue;
      g.botCool[i] = Math.max(0, (g.botCool[i] ?? 0) - dt);
      const target = nearestEdible(g.objs, g.taken, hole) ?? nearestAny(g.objs, g.taken, hole);
      if (target) {
        const wx = target.x + Math.sin(g.timeLeft / 650 + i * 2.1) * 8;
        const wy = target.y + Math.cos(g.timeLeft / 720 + i * 1.7) * 8;
        const botMul = g.botSpeedMul * (g.mods.includes("fast") ? 1.15 : 1);
        const botSpeed = Math.min(PLAYER_SPEED * 0.92, (BOT_SPEED[i] ?? 118) * botMul);
        moveToward(hole, wx, wy, botSpeed * ((g.botCool[i] ?? 0) > 0 ? 0.35 : 1), dt);
      }
    }
    clampHole(hole, g.worldW, g.worldH);
  }

  /* Eating order is shuffled every step so no hole gets a permanent first pick. */
  const order = Math.floor(g.rnd() * 4);
  let lastEater = -1;
  for (let k = 0; k < 4; k += 1) {
    const i = (order + k) % 4;
    if (g.headStart.ms > 0 && i !== g.headStart.first) continue;
    const hole = g.holes[i];
    if (!hole) continue;
    const eaten = eat(g.objs, g.taken, hole, Boolean(cheats.any) && i === 0);
    if (eaten > 0) {
      lastEater = i;
      events.ate += eaten;
      if (i > 0) g.botCool[i] = 0.45 + eaten * 0.12;
    }
  }

  if (cheats.size) {
    const me = g.holes[0];
    if (me) me.r = Math.max(me.r, 120);
  }

  /* City cleared: bonus score to the last eater, time bonus, denser next wave. */
  if (g.taken.every((value) => value)) {
    if (lastEater >= 0) {
      const eater = g.holes[lastEater];
      if (eater) {
        eater.score += WAVE_BONUS_SCORE;
        eater.r = radiusFor(eater.score);
      }
    }
    const bonus = g.waveBonusMs * (g.mods.includes("double") ? 2 : 1);
    g.timeLeft = Math.min(g.timeLeft + bonus, MAX_TIME_BONUS_MS);
    g.wave += 1;
    g.objs = makeCity(rng(waveSeed(g.seed, g.wave)), g.wave, g.spawns, g.worldW, g.worldH, g.density, g.theme, g.mods.includes("rush"));
    g.taken = g.objs.map(() => 0);
    events.waveUp = true;
    events.waveBonusMs = bonus;
  }

  const me = g.holes[0];
  if (g.target > 0 && me && me.score >= g.target && g.phase === "play") {
    g.phase = "over";
    g.cleared = true;
    events.cleared = true;
    events.over = true;
  }

  return events;
}

/* ----------------------------- level checks ------------------------------ */

export function levelProblems(level: HoleIoLevel): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!THEME_IDS.includes(level.theme)) problems.push(`Unknown theme "${String(level.theme)}".`);

  const [w, h] = level.arena;
  if (!Number.isFinite(w) || w < 800 || w > 2600) problems.push("Arena width must be 800-2600.");
  if (!Number.isFinite(h) || h < 600 || h > 1800) problems.push("Arena height must be 600-1800.");

  if (!Number.isFinite(level.time) || level.time < 20 || level.time > 600) {
    problems.push("Time must be between 20 and 600 seconds.");
  }
  if (!Number.isInteger(level.target) || level.target < 1) problems.push("Target must be a positive integer.");
  if (!Number.isFinite(level.speed) || level.speed < 0.4 || level.speed > 2) {
    problems.push("Bot speed multiplier must be between 0.4 and 2.");
  }
  if (!Number.isFinite(level.density) || level.density < 0.4 || level.density > 2.5) {
    problems.push("Density must be between 0.4 and 2.5.");
  }
  if (!Number.isFinite(level.waveBonus) || level.waveBonus < 0 || level.waveBonus > 60) {
    problems.push("Wave bonus must be between 0 and 60 seconds.");
  }
  if (new Set(level.mods).size !== level.mods.length) problems.push("Modifiers must not repeat.");
  for (const mod of level.mods) {
    if (!HOLE_MODS.includes(mod)) problems.push(`Unknown modifier "${String(mod)}".`);
  }
  if (!Number.isInteger(level.seed) || level.seed < 0) problems.push("Seed must be a non-negative integer.");
  if (level.objective.type !== "target-score" || level.objective.target !== level.target) {
    problems.push("Objective must mirror the score target.");
  }

  const tiers = ensureSolvable(waveCounts(1, level.density, level.theme, level.mods.includes("rush")));
  const smallest = [...tiers].sort((a, b) => a.r - b.r)[0];
  if (!smallest || !canSwallow(radiusFor(0), smallest.r)) {
    problems.push("The starting hole cannot swallow the smallest object tier.");
  }
  if (!citySolvable(tiers)) problems.push("The city tiers cannot grow the hole through every object.");

  return problems;
}

/** Arcade levels have no single solution; playable means structurally sound. */
export function isLevelPlayable(level: HoleIoLevel): boolean {
  return levelProblems(level).length === 0;
}
