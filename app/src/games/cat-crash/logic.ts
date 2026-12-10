/*
 * Pure Cat Crash rules, physics and scoring. No Phaser, no DOM: shared by the
 * scene, the campaign validator and unit tests. Ported from Gaming/cat-crash.js
 * (Angry-Birds-style slingshot: ballistic cats, destructible kennels, dogs).
 */

export const VIEW_W = 960;
export const VIEW_H = 540;
export const WORLD_W = 1760;
export const GROUND = 470;
export const GRAV = 980;
export const CAP = 1250;
export const ANCHOR = { x: 150, y: 352 } as const;
export const CAM_MAX = WORLD_W - VIEW_W;

export type CatType = "tabby" | "zip" | "chunk" | "boom";
export const CAT_KEYS: readonly CatType[] = ["tabby", "zip", "chunk", "boom"];

export interface CatSpec {
  r: number;
  mul: number;
  damp: number;
  rest: number;
  fill: string;
  line: string;
}

export const CATS: Record<CatType, CatSpec> = {
  tabby: { r: 13, mul: 1, damp: 0.6, rest: 0.35, fill: "#f59e0b", line: "#b45309" },
  zip: { r: 11, mul: 0.85, damp: 0.55, rest: 0.4, fill: "#475569", line: "#1e293b" },
  chunk: { r: 17, mul: 2.2, damp: 0.82, rest: 0.15, fill: "#a8a29e", line: "#57534e" },
  boom: { r: 15, mul: 0.9, damp: 0.5, rest: 0.35, fill: "#fafaf9", line: "#64748b" },
};

export type DogKind = "small" | "bulldog" | "boss";

export interface DogKindSpec {
  r: number;
  hp: number;
  score: number;
  fill: string;
  line: string;
  gold?: boolean;
}

export const DOG_KINDS: Record<DogKind, DogKindSpec> = {
  small: { r: 14, hp: 2, score: 500, fill: "#d6d3d1", line: "#78716c" },
  bulldog: { r: 16, hp: 4, score: 800, fill: "#a8a29e", line: "#57534e" },
  boss: { r: 18, hp: 6, score: 1500, fill: "#fbbf24", line: "#b45309", gold: true },
};

export type Material = "wood" | "glass" | "stone";

export interface MaterialSpec {
  hp: number;
  score: number;
  fill: string;
  line: string;
}

export const MATS: Record<Material, MaterialSpec> = {
  wood: { hp: 3, score: 50, fill: "#e8cfa7", line: "#caa06b" },
  glass: { hp: 1, score: 30, fill: "#dbeafe", line: "#93c5fd" },
  stone: { hp: 6, score: 80, fill: "#e2e8f0", line: "#94a3b8" },
};

export interface Vec {
  x: number;
  y: number;
}

export interface Velocity {
  vx: number;
  vy: number;
}

export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** A destructible rectangle as authored in level data. */
export interface BlockSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  mat: Material;
}

/** A dog as authored in level data (the radius comes from its kind). */
export interface DogPlacement {
  x: number;
  y: number;
  kind: DogKind;
}

export interface Ammo {
  tabby: number;
  zip: number;
  chunk: number;
  boom: number;
}

export interface CatCrashLevel {
  name: string;
  ammo: readonly number[];
  blocks: readonly BlockSpec[];
  dogs: readonly DogPlacement[];
  endless?: boolean;
}

/** Mutable block during a level. */
export interface BlockState extends BlockSpec {
  hp: number;
  max: number;
  dead: boolean;
  cool: number;
}

/** Mutable dog during a level. */
export interface DogState extends DogPlacement {
  r: number;
  hp: number;
  max: number;
  dead: boolean;
  cool: number;
}

export interface CatProjectile extends Circle {
  vx: number;
  vy: number;
  type: CatType;
  used: boolean;
  /** Seconds until the boom cat explodes; -1 while unlit. */
  fuse: number;
}

export interface ShotAim {
  angle: number;
  power: number;
}

export interface CheatFlags {
  ammo: boolean;
  onehit: boolean;
  power: boolean;
  slow: boolean;
  arc: boolean;
}

export const CHEAT_KEYS: readonly (keyof CheatFlags)[] = ["ammo", "onehit", "power", "slow", "arc"];

export type CheatKey = keyof CheatFlags;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Legacy ammo array `[tabby, zip, chunk, boom]` to a named record. */
export function ammoOf(level: CatCrashLevel): Ammo {
  const raw = Array.isArray(level.ammo) ? level.ammo : [1, 1, 1, 1];
  return {
    tabby: (raw[0] ?? 0) | 0,
    zip: (raw[1] ?? 0) | 0,
    chunk: (raw[2] ?? 0) | 0,
    boom: (raw[3] ?? 0) | 0,
  };
}

export function createWorld(level: CatCrashLevel): { blocks: BlockState[]; dogs: DogState[] } {
  return {
    blocks: level.blocks.map((block) => ({
      ...block,
      hp: MATS[block.mat].hp,
      max: MATS[block.mat].hp,
      dead: false,
      cool: 0,
    })),
    dogs: level.dogs.map((dog) => {
      const spec = DOG_KINDS[dog.kind];
      return { ...dog, r: spec.r, hp: spec.hp, max: spec.hp, dead: false, cool: 0 };
    }),
  };
}

/** Impact damage from the speed at the moment of contact, per cat type. */
export function damageOf(speed: number, type: CatType, onehit = false): number {
  if (onehit) return 99;
  return Math.max(1, Math.round(Math.max(1, Math.floor(speed / 80)) * CATS[type].mul));
}

export function reflect(vx: number, vy: number, nx: number, ny: number, rest: number): Velocity {
  const dot = vx * nx + vy * ny;
  return { vx: vx - (1 + rest) * dot * nx, vy: vy - (1 + rest) * dot * ny };
}

/**
 * Pushes a circle out of a block and returns the collision normal, or null.
 * Ported 1:1 from the legacy resolveRect.
 */
export function resolveRect(circle: Circle, block: BlockSpec): Vec | null {
  const nx = clamp(circle.x, block.x, block.x + block.w);
  const ny = clamp(circle.y, block.y, block.y + block.h);
  const dx = circle.x - nx;
  const dy = circle.y - ny;
  const distance = Math.hypot(dx, dy);
  if (distance > circle.r) return null;
  if (distance > 1e-6) {
    const push = circle.r - distance + 0.5;
    const ux = dx / distance;
    const uy = dy / distance;
    circle.x += ux * push;
    circle.y += uy * push;
    return { x: ux, y: uy };
  }
  const left = circle.x - block.x;
  const right = block.x + block.w - circle.x;
  const top = circle.y - block.y;
  const bottom = block.y + block.h - circle.y;
  const min = Math.min(left, right, top, bottom);
  if (min === left) {
    circle.x = block.x - circle.r - 0.5;
    return { x: -1, y: 0 };
  }
  if (min === right) {
    circle.x = block.x + block.w + circle.r + 0.5;
    return { x: 1, y: 0 };
  }
  if (min === top) {
    circle.y = block.y - circle.r - 0.5;
    return { x: 0, y: -1 };
  }
  circle.y = block.y + block.h + circle.r + 0.5;
  return { x: 0, y: 1 };
}

/** Position of the cat in the sling for an aim (legacy pullPos). */
export function pullPosition(aim: ShotAim): Vec {
  const theta = (clamp(aim.angle, 2, 88) * Math.PI) / 180;
  const pull = clamp(aim.power, 0.12, 1) * 46;
  return { x: ANCHOR.x - Math.cos(theta) * pull, y: ANCHOR.y + Math.sin(theta) * pull };
}

export function launchCat(aim: ShotAim, type: CatType, opts: { power?: boolean } = {}): CatProjectile {
  const cap = CAP * (opts.power ? 1.35 : 1);
  const angle = clamp(aim.angle, 2, 88);
  const power = clamp(aim.power, 0.12, 1);
  const theta = (angle * Math.PI) / 180;
  const speed = power * cap;
  const direction = { x: Math.cos(theta), y: -Math.sin(theta) };
  const pull = power * 46;
  return {
    x: ANCHOR.x - direction.x * pull,
    y: ANCHOR.y - direction.y * pull,
    vx: direction.x * speed,
    vy: direction.y * speed,
    type,
    r: CATS[type].r,
    used: false,
    fuse: -1,
  };
}

/** Aim preview dots, exactly like the legacy renderAim integration. */
export function trajectoryPoints(
  aim: ShotAim,
  opts: { power?: boolean; longArc?: boolean } = {},
): Vec[] {
  const cap = CAP * (opts.power ? 1.35 : 1);
  const theta = (clamp(aim.angle, 2, 88) * Math.PI) / 180;
  const speed = clamp(aim.power, 0.12, 1) * cap;
  const start = pullPosition(aim);
  const points: Vec[] = [];
  let x = start.x;
  let y = start.y;
  let vx = Math.cos(theta) * speed;
  let vy = -Math.sin(theta) * speed;
  const count = opts.longArc ? 70 : 26;
  for (let index = 0; index < count; index += 1) {
    x += vx * 0.05;
    y += vy * 0.05;
    vy += GRAV * 0.05;
    if (y > GROUND - 4) break;
    points.push({ x, y });
  }
  return points;
}

export function damageBlock(block: BlockState, damage: number): boolean {
  if (block.dead) return false;
  block.hp -= damage;
  block.cool = 0.12;
  if (block.hp <= 0) {
    block.dead = true;
    return true;
  }
  return false;
}

export function damageDog(dog: DogState, damage: number): boolean {
  if (dog.dead) return false;
  dog.hp -= damage;
  dog.cool = 0.12;
  if (dog.hp <= 0) {
    dog.dead = true;
    return true;
  }
  return false;
}

export interface ExplosionResult {
  killedBlocks: BlockState[];
  killedDogs: DogState[];
  score: number;
}

/** Boom-cat blast: blocks within 140 px, dogs within 130 px (legacy explode). */
export function explode(
  world: { blocks: BlockState[]; dogs: DogState[] },
  x: number,
  y: number,
): ExplosionResult {
  const result: ExplosionResult = { killedBlocks: [], killedDogs: [], score: 0 };
  for (const block of world.blocks) {
    if (block.dead) continue;
    const distance = Math.hypot(block.x + block.w / 2 - x, block.y + block.h / 2 - y);
    if (distance >= 140) continue;
    if (damageBlock(block, Math.max(2, Math.ceil(7 * (1 - distance / 140))))) {
      result.killedBlocks.push(block);
      result.score += MATS[block.mat].score;
    }
  }
  for (const dog of world.dogs) {
    if (dog.dead) continue;
    const distance = Math.hypot(dog.x - x, dog.y - y);
    if (distance >= 130) continue;
    if (damageDog(dog, Math.max(2, Math.ceil(6 * (1 - distance / 140))))) {
      result.killedDogs.push(dog);
      result.score += DOG_KINDS[dog.kind].score;
    }
  }
  return result;
}

/** Zip-cat ability: accelerate along the current heading (legacy triggerAbility). */
export function boostZip(cat: CatProjectile): void {
  const speed = Math.hypot(cat.vx, cat.vy) || 1;
  const factor = Math.min(1500 / speed, 1.55);
  cat.vx *= factor;
  cat.vy *= factor;
  cat.used = true;
}

export interface StepEvents {
  blockHit: BlockState | null;
  dogHit: DogState | null;
  killedBlocks: BlockState[];
  killedDogs: DogState[];
  explosion: Vec | null;
  score: number;
  ended: boolean;
}

/**
 * Advances one cat by `dt` seconds with 4 substeps, exactly like the legacy
 * sim(): block/circle collisions, dog hits, ground bounce and the boom fuse.
 * Mutates the cat and the world.
 */
export function stepCat(
  cat: CatProjectile,
  world: { blocks: BlockState[]; dogs: DogState[] },
  dt: number,
  opts: { onehit?: boolean } = {},
): StepEvents {
  const events: StepEvents = {
    blockHit: null,
    dogHit: null,
    killedBlocks: [],
    killedDogs: [],
    explosion: null,
    score: 0,
    ended: false,
  };
  const substeps = 4;
  const h = dt / substeps;
  for (let step = 0; step < substeps; step += 1) {
    cat.x += cat.vx * h;
    cat.y += cat.vy * h;
    cat.vy += GRAV * h;
    const spec = CATS[cat.type];

    for (const block of world.blocks) {
      if (block.dead) continue;
      block.cool = Math.max(0, block.cool - h);
      const normal = resolveRect(cat, block);
      if (!normal) continue;
      const speed = Math.hypot(cat.vx, cat.vy);
      events.blockHit = block;
      if (block.cool <= 0 && damageBlock(block, damageOf(speed, cat.type, opts.onehit))) {
        events.killedBlocks.push(block);
        events.score += MATS[block.mat].score;
      }
      if (cat.vx * normal.x + cat.vy * normal.y < 0) {
        const bounced = reflect(cat.vx, cat.vy, normal.x, normal.y, spec.rest);
        cat.vx = bounced.vx * spec.damp;
        cat.vy = bounced.vy * spec.damp;
      }
      if (cat.type === "boom" && cat.fuse < 0) cat.fuse = 0.3;
      break;
    }

    for (const dog of world.dogs) {
      if (dog.dead) continue;
      dog.cool = Math.max(0, dog.cool - h);
      const dx = cat.x - dog.x;
      const dy = cat.y - dog.y;
      const distance = Math.hypot(dx, dy);
      const radii = cat.r + dog.r;
      if (distance >= radii) continue;
      const ux = distance > 1e-6 ? dx / distance : 0;
      const uy = distance > 1e-6 ? dy / distance : -1;
      cat.x = dog.x + ux * (radii + 0.5);
      cat.y = dog.y + uy * (radii + 0.5);
      const speed = Math.hypot(cat.vx, cat.vy);
      events.dogHit = dog;
      if (dog.cool <= 0 && damageDog(dog, damageOf(speed, cat.type, opts.onehit))) {
        events.killedDogs.push(dog);
        events.score += DOG_KINDS[dog.kind].score;
      }
      if (cat.vx * ux + cat.vy * uy < 0) {
        const bounced = reflect(cat.vx, cat.vy, ux, uy, 0.45);
        cat.vx = bounced.vx * 0.65;
        cat.vy = bounced.vy * 0.65;
      }
      if (cat.type === "boom" && cat.fuse < 0) cat.fuse = 0.3;
      break;
    }

    if (cat.y >= GROUND - cat.r) {
      cat.y = GROUND - cat.r;
      if (cat.vy > 0) {
        cat.vy = -cat.vy * 0.3;
        cat.vx *= 0.72;
      }
      if (cat.type === "boom" && cat.fuse < 0 && Math.abs(cat.vy) > 60) cat.fuse = 0.3;
    }

    if (cat.type === "boom" && cat.fuse >= 0) {
      cat.fuse -= h;
      if (cat.fuse <= 0) {
        const blast = explode(world, cat.x, cat.y);
        events.killedBlocks.push(...blast.killedBlocks);
        events.killedDogs.push(...blast.killedDogs);
        events.score += blast.score;
        events.explosion = { x: cat.x, y: cat.y };
        events.ended = true;
        return events;
      }
    }
  }
  return events;
}

export interface ShotOutcome {
  blocksDestroyed: number;
  dogsKnocked: number;
  score: number;
  ended: boolean;
  x: number;
  y: number;
}

/** Deterministic full-shot simulation at a fixed 60 Hz, used by tests. */
export function simulateShot(
  level: CatCrashLevel,
  aim: ShotAim,
  type: CatType,
  opts: { onehit?: boolean } = {},
): ShotOutcome {
  const world = createWorld(level);
  const cat = launchCat(aim, type);
  const dt = 1 / 60;
  let flight = 0;
  let score = 0;
  while (flight < 9) {
    const events = stepCat(cat, world, dt, opts);
    score += events.score;
    flight += dt;
    if (events.ended) break;
    const speed = Math.hypot(cat.vx, cat.vy);
    if ((speed < 60 && cat.y >= GROUND - cat.r - 1) || cat.x < -40 || cat.x > WORLD_W + 40) break;
  }
  return {
    blocksDestroyed: world.blocks.filter((block) => block.dead).length,
    dogsKnocked: world.dogs.filter((dog) => dog.dead).length,
    score,
    ended: flight < 9,
    x: cat.x,
    y: cat.y,
  };
}

/** Legacy mulberry32-style seeded RNG (never Math.random). */
export function rng32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True when a dog's body sits inside a block (legacy embedsDog). */
export function embedsDog(block: BlockSpec, dog: DogPlacement): boolean {
  const spec = DOG_KINDS[dog.kind];
  const nx = clamp(dog.x, block.x, block.x + block.w);
  const ny = clamp(dog.y, block.y, block.y + block.h);
  return Math.hypot(dog.x - nx, dog.y - ny) < spec.r - 0.5;
}

/** Legacy levelFair: enough ammo, one exposed dog, in bounds, not embedded. */
export function levelFair(level: CatCrashLevel): boolean {
  if (level.dogs.length === 0) return false;
  const shots = level.ammo.reduce((total, value) => total + value, 0);
  const hp = level.dogs.reduce((total, dog) => total + DOG_KINDS[dog.kind].hp, 0);
  if (shots < Math.ceil(hp / 3) + 1) return false;
  const exposed = level.dogs.some(
    (dog) =>
      !level.blocks.some(
        (block) =>
          dog.x >= block.x - 4 &&
          dog.x <= block.x + block.w + 4 &&
          block.y + block.h < dog.y &&
          dog.y - (block.y + block.h) < 140,
      ),
  );
  if (!exposed) return false;
  for (const dog of level.dogs) {
    if (dog.x < 560 || dog.x > WORLD_W - 60) return false;
    if (dog.y < 120 || dog.y > GROUND - DOG_KINDS[dog.kind].r + 1) return false;
    if (level.blocks.some((block) => embedsDog(block, dog))) return false;
  }
  return true;
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: CatCrashLevel): string[] {
  const problems: string[] = [];
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Array.isArray(level.ammo) || level.ammo.length !== 4) {
    problems.push("Ammo needs exactly 4 entries.");
  } else {
    level.ammo.forEach((value, index) => {
      if (!Number.isInteger(value) || value < 0) {
        problems.push(`Ammo ${index + 1} must be a non-negative integer.`);
      }
    });
    if (level.ammo.reduce((total, value) => total + value, 0) <= 0) {
      problems.push("Ammo is empty.");
    }
  }
  if (level.dogs.length === 0) problems.push("Level needs at least one dog.");

  for (const block of level.blocks) {
    if (!(block.mat in MATS)) problems.push(`Unknown material ${String(block.mat)}.`);
    if (![block.x, block.y, block.w, block.h].every((value) => Number.isFinite(value))) {
      problems.push("Block has a non-finite coordinate.");
    }
    if (!(block.w > 0 && block.h > 0)) problems.push("Block has no area.");
    if (block.x < 0 || block.x + block.w > WORLD_W) {
      problems.push("Block is outside the world horizontally.");
    }
    if (block.y < 0 || block.y + block.h > GROUND) {
      problems.push("Block is outside the arena vertically.");
    }
  }

  for (const dog of level.dogs) {
    const spec = DOG_KINDS[dog.kind];
    if (!spec) {
      problems.push(`Unknown dog kind ${String(dog.kind)}.`);
      continue;
    }
    if (!Number.isFinite(dog.x) || !Number.isFinite(dog.y)) {
      problems.push("Dog has a non-finite position.");
    }
    if (dog.x < 40 || dog.x > WORLD_W - 40) problems.push("Dog is outside the world horizontally.");
    if (dog.y < spec.r || dog.y > GROUND - spec.r + 1) {
      problems.push("Dog is outside the arena vertically.");
    }
    if (level.blocks.some((block) => embedsDog(block, dog))) {
      problems.push(`Dog at ${dog.x} is embedded in a block.`);
    }
  }
  return problems;
}

/**
 * True when at least one slingshot arc passes within striking distance of the
 * dog. Cover is destructible, so block occlusion is not treated as permanent.
 */
export function isDogReachable(dog: DogPlacement): boolean {
  const spec = DOG_KINDS[dog.kind];
  const reach = CATS.tabby.r + spec.r + 1;
  for (let angle = 5; angle <= 85; angle += 5) {
    for (let power = 0.15; power <= 1.0001; power += 0.05) {
      const theta = (angle * Math.PI) / 180;
      const speed = clamp(power, 0.12, 1) * CAP;
      const start = pullPosition({ angle, power });
      let x = start.x;
      let y = start.y;
      let vx = Math.cos(theta) * speed;
      let vy = -Math.sin(theta) * speed;
      const h = 0.02;
      for (let step = 0; step < 300; step += 1) {
        x += vx * h;
        y += vy * h;
        vy += GRAV * h;
        if (y > GROUND) break;
        if (Math.hypot(x - dog.x, y - dog.y) <= reach) return true;
      }
    }
  }
  return false;
}

/** Fairness/solvability heuristic used by the campaign validator. */
export function isLevelSolvable(level: CatCrashLevel): boolean {
  if (level.dogs.length === 0) return false;
  if (levelProblems(level).length > 0) return false;
  return level.dogs.every((dog) => isDogReachable(dog));
}
