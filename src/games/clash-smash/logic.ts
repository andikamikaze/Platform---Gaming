/*
 * Pure Clash Smash rules, arena simulation, enemy AI and campaign generation,
 * ported 1:1 from Gaming/clash-smash.js. No Phaser, no DOM: shared by the play
 * session, the Phaser scene, the campaign validator and unit tests.
 *
 * The arena is a 720x960 top-down field. The hero is a circle that dashes in a
 * slingshot direction; bees hover, minions chase and the spider boss changes
 * phase, shoots web slow-zones and spawns bees.
 */

/* ------------------------------- geometry ------------------------------- */

export const W = 720;
export const H = 960;
export const TAU = Math.PI * 2;
export const ARENA_PAD = 30;
export const HERO_SPAWN = { x: W / 2, y: H - 140 } as const;
export const GATE = { x: W / 2, y: 70, w: 140, h: 44 } as const;

export type RandomFn = () => number;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Deterministic RNG, identical to the legacy makeRng (seeded by level). */
export function makeRng(seed: number): RandomFn {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------- enemies -------------------------------- */

export const ENEMY_TYPES = ["bee", "minion", "boss", "dummy", "tank", "spawner", "skill"] as const;
export type EnemyType = (typeof ENEMY_TYPES)[number];

export function isEnemyType(value: string): value is EnemyType {
  return (ENEMY_TYPES as readonly string[]).includes(value);
}

export interface EnemyDef {
  r: number;
  hp: number;
  speed: number;
  dmg: number;
  score: number;
  coins: number;
  color: string;
  knock: number;
}

export const ENEMY_DEF: Record<EnemyType, EnemyDef> = {
  bee: { r: 22, hp: 28, speed: 145, dmg: 10, score: 20, coins: 4, color: "#facc15", knock: 1.1 },
  minion: { r: 26, hp: 55, speed: 95, dmg: 14, score: 35, coins: 7, color: "#a78bfa", knock: 0.9 },
  boss: { r: 52, hp: 320, speed: 60, dmg: 22, score: 250, coins: 40, color: "#7f1d1d", knock: 0.35 },
  dummy: { r: 24, hp: 45, speed: 0, dmg: 8, score: 15, coins: 2, color: "#94a3b8", knock: 0.7 },
  tank: { r: 30, hp: 150, speed: 55, dmg: 18, score: 65, coins: 12, color: "#a16207", knock: 0.55 },
  spawner: { r: 28, hp: 95, speed: 50, dmg: 12, score: 70, coins: 14, color: "#7c3aed", knock: 0.7 },
  skill: { r: 24, hp: 65, speed: 115, dmg: 16, score: 55, coins: 10, color: "#dc2626", knock: 0.9 },
};

/* --------------------------------- levels -------------------------------- */

export interface EnemySpec {
  type: EnemyType;
  x: number;
  y: number;
}

export interface WaveSpec {
  enemies: EnemySpec[];
}

export interface BushSpec {
  type: "bush";
  x: number;
  y: number;
  r: number;
}

export interface WallSpec {
  type: "wall";
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BlockSpec {
  type: "block";
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
}

export interface BumperSpec {
  type: "bumper";
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ObstacleSpec = BushSpec | WallSpec | BlockSpec | BumperSpec;
export type ObstacleType = ObstacleSpec["type"];

export interface ClashLevel {
  id: number;
  name: string;
  /** Seconds for the third star. */
  timeTarget: number;
  /** True when the exit gate must be reached after the last wave. */
  gate: boolean;
  waves: WaveSpec[];
  obstacles: ObstacleSpec[];
  endless?: boolean;
  seed?: number;
}

export function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.max(1, n);
}

/**
 * Deterministic endless generator for 101+, ported from the legacy game.
 * Uses a seeded RNG only - never Math.random() - so the same level number
 * always produces the same arena.
 */
export function generateLevel(levelNum: number): ClashLevel {
  const n = Math.max(101, Math.floor(levelNum) || 101);
  const rng = makeRng(n * 2654435761);
  const rint = (a: number, b: number): number => Math.floor(rng() * (b - a + 1)) + a;

  const tier = n - 100; // 1..infinity
  const difficulty = Math.min(3.5, 1 + tier * 0.03);
  const waveCount = clamp(2 + Math.floor(tier / 8) + (rng() < 0.35 ? 1 : 0), 2, 4);
  const hasBoss = n % 5 === 0 || (tier > 10 && rng() < 0.35);
  const gate = !hasBoss;

  const waves: WaveSpec[] = [];
  for (let w = 0; w < waveCount; w += 1) {
    const enemies: EnemySpec[] = [];
    const isBossWave = hasBoss && w === waveCount - 1;
    if (isBossWave) {
      enemies.push({ type: "boss", x: 360, y: 250 + rint(-20, 30) });
      const extra = clamp(Math.floor(difficulty) + (rng() < 0.5 ? 1 : 0), 1, 3);
      for (let i = 0; i < extra; i += 1) {
        enemies.push({
          type: rng() < 0.6 ? "bee" : "minion",
          x: 140 + i * 220 + rint(-20, 20),
          y: 420 + rint(-40, 40),
        });
      }
    } else {
      const count = clamp(3 + Math.floor(difficulty * 0.8) + rint(0, 2) - (w === 0 ? 0 : 1), 3, 7);
      const minions = clamp(
        Math.floor(count * clamp(0.25 + tier * 0.01, 0.25, 0.55)) + (rng() < 0.3 ? 1 : 0),
        0,
        count - 1,
      );
      for (let i = 0; i < count; i += 1) {
        const type: EnemyType = i < minions ? "minion" : "bee";
        const lane = (i + rint(0, 2)) % 3;
        const x = clamp(140 + lane * 220 + rint(-60, 60), 90, W - 90);
        const y = clamp(240 + Math.floor(i / 3) * 90 + rint(-35, 35), 180, 520);
        enemies.push({ type, x, y });
      }
      // Small shuffle by deterministic swaps (legacy behaviour).
      for (let i = enemies.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const a = enemies[i];
        const b = enemies[j];
        if (!a || !b) continue;
        const tmp = a.type;
        a.type = b.type;
        b.type = tmp;
      }
    }
    waves.push({ enemies });
  }

  const obstacles: ObstacleSpec[] = [];
  const bushCount = rint(1, 3);
  for (let i = 0; i < bushCount; i += 1) {
    obstacles.push({
      type: "bush",
      x: 140 + i * ((W - 280) / Math.max(1, bushCount - 1)) + rint(-20, 20),
      y: 600 + rint(-40, 40),
      r: rint(42, 58),
    });
  }
  const blockCount = rint(0, 2);
  for (let i = 0; i < blockCount; i += 1) {
    obstacles.push({ type: "block", x: 220 + i * 280 + rint(-30, 30), y: 480 + rint(-60, 80), w: 72, h: 72, hp: 2 });
  }
  const wallCount = rint(0, 2);
  const wallPresets = [
    { x: 360, y: 520, w: 260, h: 34 },
    { x: 200, y: 560, w: 36, h: 180 },
    { x: 520, y: 560, w: 36, h: 180 },
    { x: 360, y: 460, w: 180, h: 32 },
  ];
  for (let i = 0; i < wallCount; i += 1) {
    const preset = wallPresets[Math.floor(rng() * wallPresets.length)];
    if (!preset) continue;
    obstacles.push({
      type: "wall",
      x: clamp(preset.x + rint(-20, 20), 120, W - 120),
      y: clamp(preset.y + rint(-20, 20), 320, 640),
      w: preset.w,
      h: preset.h,
    });
  }

  // Objective/time target scales with the wave and enemy count.
  const enemyCount = waves.reduce((sum, wave) => sum + wave.enemies.length, 0);
  const timeTarget = clamp(Math.round(55 + enemyCount * 6 + (hasBoss ? 35 : 0) + tier * 0.8), 70, 220);

  return {
    id: n,
    name: `Endless ${n}`,
    timeTarget,
    gate,
    waves,
    obstacles,
    endless: true,
    seed: n,
  };
}

/* ------------------------------ level checks ----------------------------- */

function insideArena(x: number, y: number, margin = 0): boolean {
  return Number.isFinite(x) && Number.isFinite(y) && x >= margin && x <= W - margin && y >= margin && y <= H - margin;
}

/** Structural problems with one level (empty = valid). */
export function levelProblems(level: ClashLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.timeTarget) || level.timeTarget < 10 || level.timeTarget > 600) {
    problems.push(`Time target ${level.timeTarget} is out of range.`);
  }
  if (!Array.isArray(level.waves) || level.waves.length === 0) {
    problems.push("Level has no waves.");
  } else {
    let total = 0;
    level.waves.forEach((wave, index) => {
      if (!Array.isArray(wave.enemies) || wave.enemies.length === 0) {
        problems.push(`Wave ${index + 1} has no enemies.`);
        return;
      }
      for (const enemy of wave.enemies) {
        total += 1;
        if (!isEnemyType(enemy.type)) problems.push(`Wave ${index + 1} has unknown enemy "${enemy.type}".`);
        if (!insideArena(enemy.x, enemy.y, 20)) {
          problems.push(`Wave ${index + 1} enemy ${enemy.type} is outside the arena (${enemy.x}, ${enemy.y}).`);
        }
      }
    });
    if (total === 0) problems.push("Level has no enemies.");
  }
  if (!Array.isArray(level.obstacles)) {
    problems.push("Obstacles must be an array.");
  } else {
    level.obstacles.forEach((obstacle, index) => {
      const where = `Obstacle ${index + 1} (${obstacle.type})`;
      if (!insideArena(obstacle.x, obstacle.y)) problems.push(`${where} is outside the arena.`);
      if (obstacle.type === "bush") {
        if (!Number.isFinite(obstacle.r) || obstacle.r < 16 || obstacle.r > 120) {
          problems.push(`${where} radius ${obstacle.r} is out of range.`);
        }
      } else {
        if (!Number.isFinite(obstacle.w) || obstacle.w < 8 || obstacle.w > 480) {
          problems.push(`${where} width ${obstacle.w} is out of range.`);
        }
        if (!Number.isFinite(obstacle.h) || obstacle.h < 8 || obstacle.h > 480) {
          problems.push(`${where} height ${obstacle.h} is out of range.`);
        }
        if (obstacle.type === "block" && (!Number.isInteger(obstacle.hp) || obstacle.hp < 1 || obstacle.hp > 10)) {
          problems.push(`${where} hp ${obstacle.hp} is out of range.`);
        }
        const spawnHit = circleRectResolve(HERO_SPAWN.x, HERO_SPAWN.y, 24, obstacle);
        if (spawnHit) problems.push(`${where} overlaps the hero spawn.`);
      }
    });
  }
  return problems;
}

/**
 * A level is solvable when it is structurally valid. Clash Smash is a realtime
 * action arena: any valid wave set can be cleared with dashes, and gate levels
 * always expose the top gate, so there is no separate solver.
 */
export function isLevelSolvable(level: ClashLevel): boolean {
  return levelProblems(level).length === 0;
}

/* ------------------------------- run state ------------------------------- */

export interface TrailPoint {
  x: number;
  y: number;
  life: number;
}

export interface HeroState {
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  dmg: number;
  vx: number;
  vy: number;
  dashCd: number;
  dashTime: number;
  dashing: boolean;
  iframe: number;
  face: number;
  trail: TrailPoint[];
  inBush: boolean;
  bushBoost: number;
  /** Seconds until the shockwave is ready again. */
  shockCd: number;
}

export interface EnemyState {
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  score: number;
  coins: number;
  color: string;
  knock: number;
  dead: boolean;
  hitCd: number;
  atkCd: number;
  phase: number;
  webCd: number;
  spawnCd: number;
  wobble: number;
  slow: number;
  /** Seconds spent pinned against an obstacle. */
  steerTimer: number;
  /** Preferred way around a wall: 1 or -1. */
  steer: number;
}

export interface ObstacleState {
  type: ObstacleType;
  x: number;
  y: number;
  r: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  dead: boolean;
}

export interface Particle {
  type?: "web" | "shock";
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  r?: number;
  life: number;
  max: number;
  color: string;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  vy: number;
}

export type RunPhase = "play" | "win" | "lose";

export interface RunState {
  levelNum: number;
  level: ClashLevel;
  phase: RunPhase;
  time: number;
  score: number;
  coinsRun: number;
  combo: number;
  comboTimer: number;
  comboHits: number;
  waveIndex: number;
  enemies: EnemyState[];
  obstacles: ObstacleState[];
  particles: Particle[];
  floaters: Floater[];
  gateOpen: boolean;
  gate: { x: number; y: number; w: number; h: number };
  cheated: boolean;
  god: boolean;
  hero: HeroState;
  starsEarned: number;
  overReason: string;
  random: RandomFn;
}

export interface RunOptions {
  random?: RandomFn;
  /** Saved hero upgrades (0-5). */
  upHp?: number;
  upDmg?: number;
  god?: boolean;
}

export function makeEnemy(run: RunState, def: EnemySpec, x: number, y: number): EnemyState {
  const base = ENEMY_DEF[def.type];
  const rand = (a: number, b: number): number => a + run.random() * (b - a);
  return {
    type: def.type,
    x,
    y,
    vx: 0,
    vy: 0,
    r: base.r,
    hp: base.hp,
    maxHp: base.hp,
    speed: base.speed,
    dmg: base.dmg,
    score: base.score,
    coins: base.coins,
    color: base.color,
    knock: base.knock,
    dead: false,
    hitCd: 0,
    atkCd: rand(0.2, 0.8),
    phase: 0,
    webCd: 2.5,
    spawnCd: 4.5,
    wobble: rand(0, TAU),
    slow: 0,
    steerTimer: 0,
    steer: 1,
  };
}

export function makeObstacle(spec: ObstacleSpec): ObstacleState {
  if (spec.type === "bush") {
    return { type: "bush", x: spec.x, y: spec.y, r: spec.r, w: 0, h: 0, hp: 0, maxHp: 0, dead: false };
  }
  if (spec.type === "wall") {
    return { type: "wall", x: spec.x, y: spec.y, r: 0, w: spec.w, h: spec.h, hp: 0, maxHp: 0, dead: false };
  }
  if (spec.type === "bumper") {
    return { type: "bumper", x: spec.x, y: spec.y, r: 0, w: spec.w, h: spec.h, hp: 0, maxHp: 0, dead: false };
  }
  return {
    type: "block",
    x: spec.x,
    y: spec.y,
    r: 0,
    w: spec.w,
    h: spec.h,
    hp: spec.hp,
    maxHp: spec.hp,
    dead: false,
  };
}

export function createRun(level: ClashLevel, options: RunOptions = {}): RunState {
  const upHp = clamp(Math.floor(options.upHp ?? 0), 0, 5);
  const upDmg = clamp(Math.floor(options.upDmg ?? 0), 0, 5);
  const maxHp = 100 + upHp * 15;
  const run: RunState = {
    levelNum: level.id,
    level,
    phase: "play",
    time: 0,
    score: 0,
    coinsRun: 0,
    combo: 0,
    comboTimer: 0,
    comboHits: 0,
    waveIndex: 0,
    enemies: [],
    obstacles: level.obstacles.map(makeObstacle),
    particles: [],
    floaters: [],
    gateOpen: false,
    gate: { x: GATE.x, y: GATE.y, w: GATE.w, h: GATE.h },
    cheated: false,
    god: options.god ?? false,
    hero: {
      x: HERO_SPAWN.x,
      y: HERO_SPAWN.y,
      r: 24,
      hp: maxHp,
      maxHp,
      dmg: 24 + upDmg * 4,
      vx: 0,
      vy: 0,
      dashCd: 0,
      dashTime: 0,
      dashing: false,
      iframe: 0,
      face: -Math.PI / 2,
      trail: [],
      inBush: false,
      bushBoost: 0,
      shockCd: 0,
    },
    starsEarned: 0,
    overReason: "",
    random: options.random ?? Math.random,
  };
  spawnWave(run, 0);
  return run;
}

export function spawnWave(run: RunState, index: number): void {
  const wave = run.level.waves[index];
  if (!wave) return;
  for (const enemy of wave.enemies) {
    run.enemies.push(makeEnemy(run, enemy, enemy.x, enemy.y));
  }
  run.waveIndex = index;
}

/* --------------------------------- effects -------------------------------- */

export function addFloater(run: RunState, x: number, y: number, text: string, color: string): void {
  run.floaters.push({ x, y, text, color, life: 0.9, vy: -42 });
}

export function addParticles(run: RunState, x: number, y: number, color: string, count = 8, speed = 120): void {
  for (let i = 0; i < count; i += 1) {
    const angle = run.random() * TAU;
    const sp = speed * 0.3 + run.random() * speed * 0.7;
    run.particles.push({
      x,
      y,
      vx: Math.cos(angle) * sp,
      vy: Math.sin(angle) * sp,
      life: 0.25 + run.random() * 0.45,
      max: 0.7,
      r: 2 + run.random() * 3,
      color,
    });
  }
}

/* --------------------------------- combat -------------------------------- */

export function damageHero(run: RunState, amount: number): void {
  if (run.phase !== "play") return;
  const hero = run.hero;
  if (hero.iframe > 0) return;
  if (run.god) return;
  hero.hp -= amount;
  hero.iframe = 0.35;
  addParticles(run, hero.x, hero.y, "#f87171", 10, 160);
  addFloater(run, hero.x, hero.y - 20, `-${Math.round(amount)}`, "#fca5a5");
  if (hero.hp <= 0) {
    hero.hp = 0;
    run.overReason = "HP reached 0.";
    finishRun(run, false);
  }
}

export function killEnemy(run: RunState, enemy: EnemyState, cause: "dash" | "cheat" | "wall" = "dash"): void {
  if (enemy.dead) return;
  enemy.dead = true;
  run.score += enemy.score;
  run.coinsRun += enemy.coins;
  addParticles(run, enemy.x, enemy.y, enemy.color, enemy.type === "boss" ? 28 : 12, enemy.type === "boss" ? 220 : 150);
  addFloater(run, enemy.x, enemy.y - enemy.r, `+${enemy.score}`, "#fde68a");
  if (cause === "dash") {
    run.comboHits += 1;
    const hits = run.comboHits;
    let mult = 1;
    if (hits >= 6) mult = 2;
    else if (hits >= 4) mult = 1.5;
    else if (hits >= 3) mult = 1.2;
    run.combo = mult;
    run.comboTimer = 1.2;
    if (hits >= 3) {
      const bonus = Math.round(enemy.coins * (mult - 1));
      if (bonus > 0) {
        run.coinsRun += bonus;
        addFloater(run, enemy.x, enemy.y - enemy.r - 18, `Combo x${mult.toFixed(1)}`, "#93c5fd");
      }
    }
  }
}

export function applyDamageToEnemy(
  run: RunState,
  enemy: EnemyState,
  dmg: number,
  knockX: number,
  knockY: number,
  knockScale = 1,
): void {
  if (enemy.dead) return;
  enemy.hp -= dmg;
  enemy.vx += knockX * knockScale * enemy.knock;
  enemy.vy += knockY * knockScale * enemy.knock;
  addParticles(run, enemy.x, enemy.y, "#ffffff", 4, 80);
  addFloater(run, enemy.x, enemy.y - enemy.r, `${Math.round(dmg)}`, "#ffffff");
  if (enemy.hp <= 0) killEnemy(run, enemy, "dash");
}

/* -------------------------------- collision ------------------------------- */

export interface RectLike {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CircleRectHit {
  nx: number;
  ny: number;
  overlap: number;
}

/** Circle vs axis-aligned rectangle; returns the push-out normal or null. */
export function circleRectResolve(cx: number, cy: number, r: number, rect: RectLike): CircleRectHit | null {
  const hw = rect.w / 2;
  const hh = rect.h / 2;
  const nx = clamp(cx, rect.x - hw, rect.x + hw);
  const ny = clamp(cy, rect.y - hh, rect.y + hh);
  const dx = cx - nx;
  const dy = cy - ny;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;
  let d = Math.sqrt(d2);
  let px = dx;
  let py = dy;
  if (d < 0.0001) {
    // Center inside the rect: push out along the shortest axis.
    const left = Math.abs(cx - (rect.x - hw));
    const right = Math.abs(rect.x + hw - cx);
    const top = Math.abs(cy - (rect.y - hh));
    const bottom = Math.abs(rect.y + hh - cy);
    const m = Math.min(left, right, top, bottom);
    if (m === left) {
      px = -1;
      py = 0;
    } else if (m === right) {
      px = 1;
      py = 0;
    } else if (m === top) {
      px = 0;
      py = -1;
    } else {
      px = 0;
      py = 1;
    }
    d = 1;
  }
  return { nx: px / d, ny: py / d, overlap: r - d };
}

export function heroInBush(run: RunState): boolean {
  const hero = run.hero;
  for (const obstacle of run.obstacles) {
    if (obstacle.dead || obstacle.type !== "bush") continue;
    if (dist2(hero.x, hero.y, obstacle.x, obstacle.y) <= (obstacle.r - 8) * (obstacle.r - 8)) return true;
  }
  return false;
}

export function obstacleBlocks(obstacle: ObstacleState): boolean {
  return (
    !obstacle.dead &&
    (obstacle.type === "wall" || obstacle.type === "block" || obstacle.type === "bumper")
  );
}

/* ------------------------------ hero update ------------------------------- */

export function updateHero(run: RunState, dt: number): void {
  const hero = run.hero;
  hero.dashCd = Math.max(0, hero.dashCd - dt);
  hero.iframe = Math.max(0, hero.iframe - dt);
  hero.bushBoost = Math.max(0, hero.bushBoost - dt);
  hero.shockCd = Math.max(0, hero.shockCd - dt);

  if (hero.dashing) {
    hero.dashTime -= dt;
    hero.x += hero.vx * dt;
    hero.y += hero.vy * dt;
    hero.trail.push({ x: hero.x, y: hero.y, life: 0.18 });
    if (hero.trail.length > 18) hero.trail.shift();
    if (hero.dashTime <= 0) {
      hero.dashing = false;
      hero.vx = 0;
      hero.vy = 0;
      hero.dashCd = 0.7;
    }
  } else {
    hero.vx *= Math.pow(0.001, dt);
    hero.vy *= Math.pow(0.001, dt);
    for (const point of hero.trail) point.life -= dt;
    hero.trail = hero.trail.filter((point) => point.life > 0);
  }

  // Arena bounds.
  if (hero.x < ARENA_PAD) {
    hero.x = ARENA_PAD;
    if (hero.dashing) hero.vx = Math.abs(hero.vx) * 0.6;
  }
  if (hero.x > W - ARENA_PAD) {
    hero.x = W - ARENA_PAD;
    if (hero.dashing) hero.vx = -Math.abs(hero.vx) * 0.6;
  }
  if (hero.y < ARENA_PAD) {
    hero.y = ARENA_PAD;
    if (hero.dashing) hero.vy = Math.abs(hero.vy) * 0.6;
  }
  if (hero.y > H - ARENA_PAD) {
    hero.y = H - ARENA_PAD;
    if (hero.dashing) hero.vy = -Math.abs(hero.vy) * 0.6;
  }

  // Obstacle collisions.
  for (const obstacle of run.obstacles) {
    if (!obstacleBlocks(obstacle)) continue;
    const hit = circleRectResolve(hero.x, hero.y, hero.r, obstacle);
    if (!hit) continue;
    hero.x += hit.nx * hit.overlap;
    hero.y += hit.ny * hit.overlap;
    if (hero.dashing) {
      const dot = hero.vx * hit.nx + hero.vy * hit.ny;
      hero.vx -= 2 * dot * hit.nx;
      hero.vy -= 2 * dot * hit.ny;
      // Bumpers keep the dash alive; ordinary obstacles bleed it off.
      const damping = obstacle.type === "bumper" ? 1.25 : 0.75;
      hero.vx *= damping;
      hero.vy *= damping;
      if (obstacle.type === "bumper") {
        addParticles(run, obstacle.x, obstacle.y, "#38bdf8", 10, 180);
      }
      if (obstacle.type === "block") {
        obstacle.hp -= 1;
        addParticles(run, obstacle.x, obstacle.y, "#d97706", 6, 100);
        if (obstacle.hp <= 0) {
          obstacle.dead = true;
          addParticles(run, obstacle.x, obstacle.y, "#f59e0b", 14, 180);
        }
      }
    }
  }

  const inBush = heroInBush(run);
  if (hero.inBush && !inBush && hero.dashCd > 0.55) hero.bushBoost = 1;
  hero.inBush = inBush;
}

/** Starts a dash. Returns true when the dash was accepted. */
export function beginDash(run: RunState, dx: number, dy: number, power: number): boolean {
  const hero = run.hero;
  if (hero.dashing || hero.dashCd > 0 || run.phase !== "play") return false;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const p = clamp(power, 0, 1);
  const speed = lerp(500, 980, p);
  hero.dashing = true;
  hero.dashTime = lerp(0.16, 0.28, p);
  hero.vx = nx * speed;
  hero.vy = ny * speed;
  hero.iframe = Math.max(hero.iframe, 0.2);
  hero.face = Math.atan2(ny, nx);
  hero.trail = [];
  run.comboHits = 0;
  run.combo = 1;
  run.comboTimer = 0;
  if (hero.inBush) hero.bushBoost = 1;
  addParticles(run, hero.x, hero.y, "#93c5fd", 8, 120);
  return true;
}

/* ------------------------------- shockwave ------------------------------- */

export const SHOCK = { radius: 170, damage: 45, cooldown: 6 } as const;

/** Radial burst around the hero; returns false while on cooldown. */
export function useShockwave(run: RunState): boolean {
  if (run.phase !== "play" || run.hero.shockCd > 0) return false;
  const hero = run.hero;
  hero.shockCd = SHOCK.cooldown;
  addFloater(run, hero.x, hero.y - 36, "SHOCKWAVE", "#93c5fd");
  run.particles.push({
    type: "shock",
    x: hero.x,
    y: hero.y,
    r: SHOCK.radius,
    life: 0.35,
    max: 0.35,
    color: "#93c5fd",
  });
  // Copy first: a kill can touch the array while we iterate.
  for (const enemy of [...run.enemies]) {
    if (enemy.dead) continue;
    const dx = enemy.x - hero.x;
    const dy = enemy.y - hero.y;
    const distance = Math.hypot(dx, dy) || 1;
    if (distance > SHOCK.radius + enemy.r) continue;
    const falloff = clamp(1 - distance / (SHOCK.radius + enemy.r), 0.4, 1);
    applyDamageToEnemy(
      run,
      enemy,
      Math.round(SHOCK.damage * falloff),
      (dx / distance) * 320,
      (dy / distance) * 320,
      1.2,
    );
  }
  return true;
}

/* ----------------------------- enemy update ------------------------------ */

export function updateEnemies(run: RunState, dt: number): void {
  const hero = run.hero;
  const heroHidden = hero.inBush && !hero.dashing;

  for (const enemy of run.enemies) {
    if (enemy.dead) continue;
    enemy.hitCd = Math.max(0, enemy.hitCd - dt);
    enemy.atkCd = Math.max(0, enemy.atkCd - dt);
    enemy.slow = Math.max(0, enemy.slow - dt);
    enemy.steerTimer = Math.max(0, enemy.steerTimer - dt);
    enemy.wobble += dt * 3;

    // Knockback velocity decay.
    enemy.vx *= Math.pow(0.001, dt);
    enemy.vy *= Math.pow(0.001, dt);
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;

    const toHeroX = hero.x - enemy.x;
    const toHeroY = hero.y - enemy.y;
    const dHero = Math.hypot(toHeroX, toHeroY) || 1;
    const speedMul = enemy.slow > 0 ? 0.45 : 1;

    if (enemy.type === "bee") {
      const hover = 130;
      let mx = 0;
      let my = 0;
      if (!heroHidden) {
        if (dHero > hover) {
          mx += (toHeroX / dHero) * enemy.speed;
          my += (toHeroY / dHero) * enemy.speed;
        } else {
          mx += (toHeroX / dHero) * enemy.speed * 0.7;
          my += (toHeroY / dHero) * enemy.speed * 0.7;
        }
      }
      mx += Math.cos(enemy.wobble * 2.1) * 55;
      my += Math.sin(enemy.wobble * 1.7) * 55;
      enemy.x += mx * dt * speedMul * 0.6;
      enemy.y += my * dt * speedMul * 0.6;
    } else if (enemy.type === "minion" || enemy.type === "tank") {
      if (!heroHidden) {
        enemy.x += (toHeroX / dHero) * enemy.speed * dt * speedMul;
        enemy.y += (toHeroY / dHero) * enemy.speed * dt * speedMul;
      } else {
        enemy.x += Math.cos(enemy.wobble) * 20 * dt;
        enemy.y += Math.sin(enemy.wobble) * 20 * dt;
      }
    } else if (enemy.type === "dummy") {
      // Stationary training dummy: it wobbles and takes hits, nothing else.
    } else if (enemy.type === "spawner") {
      const keep = 250;
      if (!heroHidden) {
        if (dHero > keep + 40) {
          enemy.x += (toHeroX / dHero) * enemy.speed * dt * speedMul;
          enemy.y += (toHeroY / dHero) * enemy.speed * dt * speedMul;
        } else if (dHero < keep - 40) {
          enemy.x -= (toHeroX / dHero) * enemy.speed * dt * speedMul;
          enemy.y -= (toHeroY / dHero) * enemy.speed * dt * speedMul;
        } else {
          enemy.x += (-toHeroY / dHero) * enemy.speed * 0.6 * dt;
          enemy.y += (toHeroX / dHero) * enemy.speed * 0.6 * dt;
        }
      }
      enemy.spawnCd -= dt;
      if (
        enemy.spawnCd <= 0 &&
        run.enemies.filter((other) => !other.dead && other.type === "bee").length < 5
      ) {
        enemy.spawnCd = 4.5;
        run.enemies.push(
          makeEnemy(
            run,
            { type: "bee", x: enemy.x, y: enemy.y },
            clamp(enemy.x + (run.random() * 80 - 40), 60, W - 60),
            clamp(enemy.y + 50, 60, H - 60),
          ),
        );
      }
    } else if (enemy.type === "skill") {
      if (!heroHidden) {
        if (enemy.atkCd <= 0) {
          // Charge burst toward the hero.
          enemy.vx += (toHeroX / dHero) * 420;
          enemy.vy += (toHeroY / dHero) * 420;
          enemy.atkCd = 2.8;
        } else if (enemy.atkCd <= 2.3) {
          enemy.x += (toHeroX / dHero) * enemy.speed * dt * 0.4;
          enemy.y += (toHeroY / dHero) * enemy.speed * dt * 0.4;
        }
        // atkCd > 2.3 is the wind-up telegraph: hold still.
      }
    } else if (enemy.type === "boss") {
      // Boss phases at 100/66/33.
      const hpRatio = enemy.hp / enemy.maxHp;
      enemy.phase = hpRatio > 0.66 ? 1 : hpRatio > 0.33 ? 2 : 3;
      const bossSpeed = enemy.speed + (enemy.phase - 1) * 18;
      if (!heroHidden) {
        const keep = 180;
        if (dHero > keep) {
          enemy.x += (toHeroX / dHero) * bossSpeed * dt * speedMul;
          enemy.y += (toHeroY / dHero) * bossSpeed * dt * speedMul;
        } else if (dHero < 130) {
          enemy.x -= (toHeroX / dHero) * bossSpeed * 0.7 * dt * speedMul;
          enemy.y -= (toHeroY / dHero) * bossSpeed * 0.7 * dt * speedMul;
        } else {
          enemy.x += Math.cos(enemy.wobble * 0.8) * bossSpeed * 0.7 * dt;
          enemy.y += Math.sin(enemy.wobble * 0.6) * bossSpeed * 0.3 * dt;
        }
      }
      enemy.webCd -= dt;
      enemy.spawnCd -= dt;
      if (enemy.webCd <= 0) {
        enemy.webCd = enemy.phase === 1 ? 3.2 : enemy.phase === 2 ? 2.4 : 1.8;
        const tx = hero.x + (run.random() * 2 - 1) * 40;
        const ty = hero.y + (run.random() * 2 - 1) * 40;
        run.particles.push({ type: "web", x: tx, y: ty, r: 60, life: 2.2, max: 2.2, color: "rgba(255,255,255,0.25)" });
      }
      if (enemy.spawnCd <= 0 && run.enemies.filter((other) => !other.dead && other.type === "bee").length < 6) {
        enemy.spawnCd = enemy.phase === 3 ? 5.5 : 7;
        const side = run.random() < 0.5 ? -1 : 1;
        run.enemies.push(
          makeEnemy(run, { type: "bee", x: enemy.x, y: enemy.y }, clamp(enemy.x + side * 70, 60, W - 60), clamp(enemy.y + 60, 60, H - 60)),
        );
      }
    }

    // Bounds match the hero's arena, so no band is unreachable.
    enemy.x = clamp(enemy.x, ARENA_PAD, W - ARENA_PAD);
    enemy.y = clamp(enemy.y, ARENA_PAD, H - ARENA_PAD);

    // Obstacle collision (plus a wall-slam bonus when knocked hard).
    for (const obstacle of run.obstacles) {
      if (!obstacleBlocks(obstacle)) continue;
      const hit = circleRectResolve(enemy.x, enemy.y, enemy.r, obstacle);
      if (hit) {
        enemy.x += hit.nx * hit.overlap;
        enemy.y += hit.ny * hit.overlap;
        enemy.vx += hit.nx * 40;
        enemy.vy += hit.ny * 40;
        if (Math.hypot(enemy.vx, enemy.vy) > 160) {
          enemy.hp -= 2 * dt * 60;
          if (enemy.hp <= 0) killEnemy(run, enemy, "wall");
        }
      }

      // Keep sliding while hugging the wall. The side is held for a moment so
      // the tangent does not flip back after passing the hero's axis.
      const near = hit ?? circleRectResolve(enemy.x, enemy.y, enemy.r + 2, obstacle);
      if (!near) continue;
      if (enemy.steerTimer <= 0) {
        const towardX = hero.x - enemy.x;
        const towardY = hero.y - enemy.y;
        const dot = -near.ny * towardX + near.nx * towardY;
        enemy.steer = dot >= 0 ? 1 : -1;
        enemy.steerTimer = 1.2;
      }
      const slide = enemy.speed * dt * 1.4;
      enemy.x += -near.ny * enemy.steer * slide;
      enemy.y += near.nx * enemy.steer * slide;
    }

    // Re-clamp after sliding so steering cannot leave the arena.
    enemy.x = clamp(enemy.x, ARENA_PAD, W - ARENA_PAD);
    enemy.y = clamp(enemy.y, ARENA_PAD, H - ARENA_PAD);

    // Re-clamp after sliding so steering cannot leave the arena.
    enemy.x = clamp(enemy.x, ARENA_PAD, W - ARENA_PAD);
    enemy.y = clamp(enemy.y, ARENA_PAD, H - ARENA_PAD);

    // Contact with the hero.
    const rr = enemy.r + hero.r;
    if (dist2(enemy.x, enemy.y, hero.x, hero.y) <= rr * rr) {
      if (hero.dashing) {
        const dx = enemy.x - hero.x;
        const dy = enemy.y - hero.y;
        const dl = Math.hypot(dx, dy) || 1;
        const power = hero.bushBoost > 0 ? 1.25 : 1;
        applyDamageToEnemy(run, enemy, hero.dmg * power, (dx / dl) * 280, (dy / dl) * 280, 1);
        enemy.hitCd = 0.2;
      } else if (enemy.hitCd <= 0 && hero.iframe <= 0) {
        damageHero(run, enemy.dmg);
        enemy.hitCd = 0.8;
        const dx = hero.x - enemy.x;
        const dy = hero.y - enemy.y;
        const dl = Math.hypot(dx, dy) || 1;
        hero.x += (dx / dl) * 18;
        hero.y += (dy / dl) * 18;
      }
    }
  }

  // Enemy separation.
  for (let i = 0; i < run.enemies.length; i += 1) {
    const a = run.enemies[i];
    if (!a || a.dead) continue;
    for (let j = i + 1; j < run.enemies.length; j += 1) {
      const b = run.enemies[j];
      if (!b || b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const rr = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 < rr * rr) {
        const d = Math.sqrt(d2);
        const overlap = (rr - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        const rel = Math.hypot(a.vx - b.vx, a.vy - b.vy);
        if (rel > 140) {
          a.hp -= 4;
          b.hp -= 4;
          if (a.hp <= 0) killEnemy(run, a, "dash");
          if (b.hp <= 0) killEnemy(run, b, "dash");
        }
      }
    }
  }
}

/* ---------------------------- particles update --------------------------- */

export function updateParticles(run: RunState, dt: number): void {
  for (const particle of run.particles) {
    particle.life -= dt;
    if (particle.type === "web") continue;
    particle.x += (particle.vx ?? 0) * dt;
    particle.y += (particle.vy ?? 0) * dt;
    if (particle.vx) particle.vx *= 0.92;
    if (particle.vy) particle.vy *= 0.92;
  }
  run.particles = run.particles.filter((particle) => particle.life > 0);

  for (const floater of run.floaters) {
    floater.life -= dt;
    floater.y += floater.vy * dt;
  }
  run.floaters = run.floaters.filter((floater) => floater.life > 0);

  // Web slow zones affect the dashing hero.
  const hero = run.hero;
  for (const particle of run.particles) {
    if (particle.type !== "web") continue;
    const radius = particle.r ?? 0;
    if (dist2(hero.x, hero.y, particle.x, particle.y) <= radius * radius) {
      if (hero.dashing) {
        hero.vx *= 0.985;
        hero.vy *= 0.985;
      }
    }
  }
}

/* ------------------------------ run lifecycle ----------------------------- */

export function finishRun(run: RunState, win: boolean): void {
  if (run.phase !== "play") return;
  run.phase = win ? "win" : "lose";
  const hpRatio = run.hero.maxHp > 0 ? run.hero.hp / run.hero.maxHp : 0;
  let stars = 0;
  if (win) {
    stars = 1;
    if (hpRatio >= 0.5) stars += 1;
    if (run.time <= run.level.timeTarget) stars += 1;
  }
  run.starsEarned = stars;
}

export function checkWaveProgress(run: RunState): void {
  const alive = run.enemies.some((enemy) => !enemy.dead);
  if (alive) return;
  const nextWave = run.waveIndex + 1;
  if (nextWave < run.level.waves.length) {
    spawnWave(run, nextWave);
  } else if (run.level.gate) {
    run.gateOpen = true;
  } else {
    finishRun(run, true);
  }
}

export function checkGate(run: RunState): void {
  if (!run.gateOpen || !run.level.gate) return;
  const hero = run.hero;
  const gate = run.gate;
  if (
    hero.x > gate.x - gate.w / 2 &&
    hero.x < gate.x + gate.w / 2 &&
    hero.y > gate.y - gate.h / 2 &&
    hero.y < gate.y + gate.h / 2 + 30
  ) {
    finishRun(run, true);
  }
}

/** One simulation step: hero, enemies, effects, wave and gate progress. */
export function stepRun(run: RunState, dt: number): void {
  if (run.phase !== "play" || !(dt > 0)) return;
  run.time += dt;

  if (run.comboTimer > 0) {
    run.comboTimer -= dt;
    if (run.comboTimer <= 0) {
      run.combo = 1;
      run.comboHits = 0;
    }
  }

  updateHero(run, dt);
  updateEnemies(run, dt);
  updateParticles(run, dt);
  checkWaveProgress(run);
  checkGate(run);
}

/* --------------------------------- cheats -------------------------------- */

export function cheatHeal(run: RunState): void {
  run.cheated = true;
  run.hero.hp = run.hero.maxHp;
  addFloater(run, run.hero.x, run.hero.y - 30, "FULL HP", "#86efac");
}

export function cheatKillAll(run: RunState): void {
  run.cheated = true;
  for (const enemy of run.enemies) {
    if (!enemy.dead) {
      enemy.hp = 0;
      killEnemy(run, enemy, "cheat");
    }
  }
}
