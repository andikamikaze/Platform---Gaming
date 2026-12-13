/*
 * Pure Space Shooter rules, ported from Gaming/space-shooter.js.
 *
 * The legacy game is a vertical shooter: clear a wave of identical drones or
 * destroy the flagship, one sector per level. This file keeps the legacy
 * constants, the fairness guard that makes every wave solvable, the seeded
 * endless generator for level 101+ and the match simulation. No Phaser, no DOM:
 * the Phaser scene, the campaign validator and the unit tests share it.
 */

/* ------------------------------- constants ------------------------------- */

export const ARENA_W = 560;
export const ARENA_H = 520;
export const SHIP_Y = ARENA_H - 46;
export const PLAYER_SPEED = 300;
export const BULLET_V = 460;
export const COOLDOWN = 0.27;
export const START_HP = 100;
export const INVULN_S = 1.6;
export const FIRST_STRIKE_S = 2.2;
export const MAX_PREDEFINED = 100;

export const DMG = { enemyHit: 25, pass: 10, bomb: 18, bossHit: 35 } as const;
export const SCORE = { enemy: 15, bossHit: 5, bossKill: 300 } as const;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/* --------------------------------- levels -------------------------------- */

export interface WaveLevelData {
  id: number;
  type: "wave";
  name: string;
  count: number;
  interval: number;
  evSpeed: number;
  drift: number;
}

export interface BossLevelData {
  id: number;
  type: "boss";
  name: string;
  hp: number;
  speed: number;
  bombInt: number;
  bombV: number;
}

export type SpaceLevelData = WaveLevelData | BossLevelData;

export interface WaveConfig {
  count: number;
  interval: number;
  evSpeed: number;
  drift: number;
}

export interface BossConfig {
  hp: number;
  speed: number;
  bombInt: number;
  bombV: number;
}

export interface NormalizedLevel {
  type: "wave" | "boss";
  name: string;
  wave: WaveConfig | null;
  boss: BossConfig | null;
}

/*
 * Fairness guard from the legacy game:
 * 1. interval >= fire cooldown * 1.7 so the player's DPS covers every spawn
 * 2. at most 7 enemies on screen at once
 * 3. fall speed <= 140 px/s for reaction time
 * 4. horizontal drift below 55% of the player's speed so drones stay catchable
 * 5. 6-22 drones per sector
 */
export function isWaveFair(c: WaveConfig): boolean {
  if (![c.count, c.interval, c.evSpeed, c.drift].every(Number.isFinite)) return false;
  if (c.interval <= 0 || c.evSpeed <= 0 || c.drift < 0) return false;
  const fall = (ARENA_H + 40) / c.evSpeed;
  return (
    c.interval >= COOLDOWN * 1.7 &&
    fall / c.interval <= 7 &&
    c.evSpeed <= 140 &&
    c.drift * 2.1 <= PLAYER_SPEED * 0.55 &&
    c.count >= 6 &&
    c.count <= 22
  );
}

/*
 * Boss bombs stay dodgeable: the legacy comment targets interval >= 0.8 s and
 * bomb speed <= 230, while normalizeBoss itself clamps to 140-260 (the endless
 * generator may roll up to 250). The validator accepts the normalized range.
 */
export function isBossFair(c: BossConfig): boolean {
  if (![c.hp, c.speed, c.bombInt, c.bombV].every(Number.isFinite)) return false;
  return c.hp >= 10 && c.hp <= 60 && c.speed >= 80 && c.speed <= 260 && c.bombInt >= 0.8 && c.bombV >= 140 && c.bombV <= 260;
}

function repairWave(c: WaveConfig): void {
  c.evSpeed = Math.min(c.evSpeed, 140);
  c.interval = Math.max(c.interval, COOLDOWN * 1.7);
  const fall = (ARENA_H + 40) / c.evSpeed;
  if (fall / c.interval > 7) c.interval = (fall / 7) * 1.02;
  c.drift = Math.min(c.drift, (PLAYER_SPEED * 0.55) / 2.1);
  c.count = clamp(Math.round(c.count), 6, 22);
}

/** Repairs a wave until it passes the fairness guard (legacy normalizeWave). */
export function normalizeWave(def: WaveLevelData): WaveConfig {
  const c: WaveConfig = { count: def.count, interval: def.interval, evSpeed: def.evSpeed, drift: def.drift };
  let guard = 0;
  while (!isWaveFair(c) && guard < 8) {
    repairWave(c);
    guard += 1;
  }
  if (!isWaveFair(c)) {
    c.count = 10;
    c.interval = 1.1;
    c.evSpeed = 70;
    c.drift = 18;
  }
  return c;
}

/** Clamps a boss into the legacy playable envelope. */
export function normalizeBoss(def: BossLevelData): BossConfig {
  return {
    hp: clamp(Math.round(def.hp || 20), 10, 60),
    speed: clamp(Math.round(def.speed || 120), 80, 260),
    bombInt: Math.max(0.8, Number(def.bombInt || 1)),
    bombV: clamp(Math.round(def.bombV || 190), 140, 260),
  };
}

export function normalizeLevel(def: SpaceLevelData): NormalizedLevel {
  if (def.type === "boss") {
    return { type: "boss", name: def.name, wave: null, boss: normalizeBoss(def) };
  }
  return { type: "wave", name: def.name, wave: normalizeWave(def), boss: null };
}

/** Structural and fairness problems with one level (empty = valid). */
export function levelProblems(def: SpaceLevelData): string[] {
  const problems: string[] = [];
  const raw = def as unknown as Record<string, unknown>;
  const id = raw.id;
  const name = raw.name;
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1) problems.push("Level id must be a positive integer.");
  if (typeof name !== "string" || !name.trim()) problems.push("Level name is empty.");

  if (raw.type === "wave") {
    const wave = def as WaveLevelData;
    for (const [key, value] of [
      ["count", wave.count],
      ["interval", wave.interval],
      ["evSpeed", wave.evSpeed],
      ["drift", wave.drift],
    ] as const) {
      if (!Number.isFinite(value)) problems.push(`Wave ${key} must be a finite number.`);
    }
    if (!isWaveFair({ count: wave.count, interval: wave.interval, evSpeed: wave.evSpeed, drift: wave.drift })) {
      problems.push("Wave settings exceed the fairness guard (interval, on-screen count, fall speed or drift).");
    }
  } else if (raw.type === "boss") {
    const boss = def as BossLevelData;
    for (const [key, value] of [
      ["hp", boss.hp],
      ["speed", boss.speed],
      ["bombInt", boss.bombInt],
      ["bombV", boss.bombV],
    ] as const) {
      if (!Number.isFinite(value)) problems.push(`Boss ${key} must be a finite number.`);
    }
    if (!isBossFair({ hp: boss.hp, speed: boss.speed, bombInt: boss.bombInt, bombV: boss.bombV })) {
      problems.push("Boss settings exceed the fairness guard (HP, speed, bomb interval or bomb speed).");
    }
  } else {
    problems.push("Unknown level type.");
  }
  return problems;
}

/** A level is solvable when it is valid and its normalized setup is fair. */
export function isLevelSolvable(def: SpaceLevelData): boolean {
  if (levelProblems(def).length > 0) return false;
  return def.type === "wave" ? isWaveFair(normalizeWave(def)) : isBossFair(normalizeBoss(def));
}

/* ------------------------------ seeded RNG ------------------------------- */

/** Serializable mulberry32 state (legacy state.rngState). */
export interface Rng {
  state: number;
}

export function createRng(seed: number): Rng {
  return { state: seed >>> 0 };
}

export function nextRandom(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/* --------------------------- endless generator --------------------------- */

/**
 * Deterministic endless sector for level 101+ (legacy makeGeneratedSector).
 * Every 10th sector is a boss; the rest are repaired waves.
 */
export function generateSector(levelNum: number): SpaceLevelData {
  const n = Math.max(1, Math.floor(levelNum));
  const rng = createRng(((n * 2654435761) ^ 0x9e3779b9) >>> 0);
  const tier = Math.max(0, n - MAX_PREDEFINED);
  if (n % 10 === 0) {
    const hp = Math.min(60, 34 + Math.floor(tier / 10) * 2 + Math.round(nextRandom(rng) * 6));
    const speed = Math.min(260, 190 + Math.floor(tier / 15) * 6 + Math.round(nextRandom(rng) * 30));
    const bombInt = Math.max(0.8, 0.92 - Math.min(0.12, tier * 0.002) - nextRandom(rng) * 0.08);
    const bombV = Math.min(250, 210 + Math.round(nextRandom(rng) * 30) + Math.min(20, Math.floor(tier / 10)));
    return { id: n, type: "boss", name: `Endless Flagship ${n}`, hp, speed, bombInt, bombV };
  }
  const c: WaveConfig = {
    count: Math.round(14 + Math.min(8, tier * 0.18) + nextRandom(rng) * 5),
    interval: Math.max(0.58, 0.86 - Math.min(0.22, tier * 0.004) - nextRandom(rng) * 0.08),
    evSpeed: Math.min(138, 104 + Math.min(30, tier * 0.5) + nextRandom(rng) * 10),
    drift: Math.min(60, 34 + Math.min(22, tier * 0.35) + nextRandom(rng) * 10),
  };
  let guard = 0;
  while (!isWaveFair(c) && guard < 10) {
    repairWave(c);
    guard += 1;
  }
  if (!isWaveFair(c)) {
    c.count = 18;
    c.interval = 0.82;
    c.evSpeed = 120;
    c.drift = 44;
  }
  return { id: n, type: "wave", name: `Endless Sector ${n}`, count: c.count, interval: c.interval, evSpeed: c.evSpeed, drift: c.drift };
}

/* --------------------------------- match --------------------------------- */

export type MatchMode = "solo" | "duel";
export type MatchPhase = "intro" | "play" | "over";
export type Controller = "human" | "bot";

export interface CheatFlags {
  god: boolean;
  rapid: boolean;
  triple: boolean;
  slow: boolean;
}

export interface InputState {
  left: boolean;
  right: boolean;
  fire: boolean;
  tx: number | null;
}

export const NO_INPUT: InputState = { left: false, right: false, fire: false, tx: null };

export interface PlayerState {
  controller: Controller;
  name: string;
  x: number;
  hp: number;
  score: number;
  alive: boolean;
  cd: number;
  invuln: number;
  botT: number;
  botErr: number;
}

export interface EnemyState {
  id: number;
  x: number;
  x0: number;
  y: number;
  vy: number;
  drift: number;
  t: number;
}

export interface BulletState {
  id: number;
  x: number;
  y: number;
  vx: number;
  owner: number;
}

export interface BombState {
  id: number;
  x: number;
  y: number;
  vx: number;
}

export interface BossState {
  x: number;
  y: number;
  dir: number;
  hp: number;
  hpMax: number;
  bombT: number;
}

export interface MatchState {
  mode: MatchMode;
  phase: MatchPhase;
  phaseT: number;
  levelIndex: number;
  levelName: string;
  levelType: "wave" | "boss";
  seed: number;
  rng: Rng;
  wave: WaveConfig | null;
  bossCfg: BossConfig | null;
  spawned: number;
  spawnT: number;
  time: number;
  firstMover: number;
  firstT: number;
  players: PlayerState[];
  enemies: EnemyState[];
  bullets: BulletState[];
  bombs: BombState[];
  boss: BossState | null;
  nextId: number;
  /** Winning player index, or -1 for a loss/draw. */
  winner: number | null;
  reason: string;
  nextLevel: number;
  cheats: CheatFlags;
  cheated: boolean;
  kills: number;
  shots: number;
}

export interface MatchOptions {
  levelIndex: number;
  level: SpaceLevelData;
  mode: MatchMode;
  cheats?: Partial<CheatFlags>;
}

export function createMatch(options: MatchOptions): MatchState {
  const levelIndex = Math.max(1, Math.floor(options.levelIndex));
  const level = normalizeLevel(options.level);
  const seed = (levelIndex * 1103515245 + 12345) >>> 0;
  const rng = createRng(seed);
  const duel = options.mode === "duel";
  const players: PlayerState[] = duel
    ? [
        makePlayer("human", "You", ARENA_W * 0.3),
        makePlayer("bot", "Bot", ARENA_W * 0.7),
      ]
    : [makePlayer("human", "You", ARENA_W / 2)];
  return {
    mode: options.mode,
    phase: "intro",
    phaseT: 1.6,
    levelIndex,
    levelName: level.name || `Level ${levelIndex}`,
    levelType: level.type,
    seed,
    rng,
    wave: level.wave,
    bossCfg: level.boss,
    spawned: 0,
    spawnT: 0.55,
    time: 0,
    firstMover: duel ? (nextRandom(rng) < 0.5 ? 0 : 1) : -1,
    firstT: FIRST_STRIKE_S,
    players,
    enemies: [],
    bullets: [],
    bombs: [],
    boss: null,
    nextId: 1,
    winner: null,
    reason: "",
    nextLevel: levelIndex,
    cheats: {
      god: options.cheats?.god ?? false,
      rapid: options.cheats?.rapid ?? false,
      triple: options.cheats?.triple ?? false,
      slow: options.cheats?.slow ?? false,
    },
    cheated: false,
    kills: 0,
    shots: 0,
  };
}

function makePlayer(controller: Controller, name: string, x: number): PlayerState {
  return { controller, name, x, hp: START_HP, score: 0, alive: true, cd: 0, invuln: 0, botT: 0, botErr: 0 };
}

export function nearestPlayer(s: MatchState, x: number): number {
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < s.players.length; i += 1) {
    const p = s.players[i];
    if (!p || !p.alive) continue;
    const distance = Math.abs(p.x - x);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  return best;
}

export function damage(s: MatchState, index: number, amount: number, kind: "hit" | "pass" | "bomb"): void {
  const p = s.players[index];
  if (!p || !p.alive) return;
  if (s.cheats.god && p.controller === "human") return;
  if (kind === "hit" && p.invuln > 0) return;
  p.hp = Math.max(0, p.hp - amount);
  if (kind === "hit") p.invuln = INVULN_S;
  if (p.hp <= 0) p.alive = false;
}

export function addScore(s: MatchState, index: number, amount: number): void {
  const p = s.players[index];
  if (p) p.score += amount;
}

export function endMatch(s: MatchState, winner: number, reason: string): void {
  s.phase = "over";
  s.winner = winner;
  s.reason = reason;
  s.nextLevel = s.mode === "solo" && winner === 0 ? s.levelIndex + 1 : s.levelIndex;
}

export function checkDeaths(s: MatchState): boolean {
  if (s.phase === "over") return true;
  let anyDead = false;
  let aliveIndex = -1;
  let aliveCount = 0;
  for (let i = 0; i < s.players.length; i += 1) {
    const p = s.players[i];
    if (!p) continue;
    if (p.alive) {
      aliveCount += 1;
      aliveIndex = i;
    } else {
      anyDead = true;
    }
  }
  if (!anyDead) return false;
  if (s.mode === "solo") {
    endMatch(s, -1, "Your ship was destroyed.");
    return true;
  }
  if (aliveCount === 0) {
    endMatch(s, -1, "Both ships were destroyed.");
    return true;
  }
  const loser = s.players[aliveIndex === 0 ? 1 : 0];
  endMatch(s, aliveIndex, `${loser ? loser.name : "Ship"} was destroyed.`);
  return true;
}

export function duelWinnerByScore(s: MatchState): number {
  if (s.mode === "solo") return 0;
  const a = s.players[0]?.score ?? 0;
  const b = s.players[1]?.score ?? 0;
  return a === b ? -1 : a > b ? 0 : 1;
}

/** Ends the sector as a clear (wave wiped, flagship destroyed or cheat skip). */
export function finishSector(s: MatchState, reason?: string): void {
  if (s.phase === "over") return;
  endMatch(s, duelWinnerByScore(s), reason ?? `Sector clear. ${s.levelName} complete.`);
}

function fire(s: MatchState, index: number): void {
  const p = s.players[index];
  if (!p || p.cd > 0) return;
  const human = p.controller === "human";
  p.cd = human && s.cheats.rapid ? 0.07 : COOLDOWN;
  s.bullets.push({ id: s.nextId, x: p.x, y: SHIP_Y - 18, vx: 0, owner: index });
  s.nextId += 1;
  s.shots += 1;
  if (human && s.cheats.triple) {
    s.bullets.push({ id: s.nextId, x: p.x, y: SHIP_Y - 18, vx: -130, owner: index });
    s.nextId += 1;
    s.bullets.push({ id: s.nextId, x: p.x, y: SHIP_Y - 18, vx: 130, owner: index });
    s.nextId += 1;
  }
}

function spawnEnemy(s: MatchState, cfg: WaveConfig): void {
  const x = 30 + nextRandom(s.rng) * (ARENA_W - 60);
  s.enemies.push({
    id: s.nextId,
    x,
    x0: x,
    y: -18,
    vy: cfg.evSpeed * (0.85 + nextRandom(s.rng) * 0.3),
    drift: cfg.drift,
    t: nextRandom(s.rng) * 6,
  });
  s.nextId += 1;
  s.spawned += 1;
}

function spawnBoss(s: MatchState): void {
  const cfg = s.bossCfg;
  if (!cfg) return;
  s.boss = {
    x: ARENA_W / 2,
    y: 96,
    dir: nextRandom(s.rng) < 0.5 ? -1 : 1,
    hp: cfg.hp,
    hpMax: cfg.hp,
    bombT: 1.1,
  };
}

function dropBomb(s: MatchState): void {
  const boss = s.boss;
  if (!boss) return;
  const target = nearestPlayer(s, boss.x + (nextRandom(s.rng) * 2 - 1) * 160);
  const tx = target >= 0 ? (s.players[target]?.x ?? ARENA_W / 2) : ARENA_W / 2;
  s.bombs.push({
    id: s.nextId,
    x: boss.x,
    y: boss.y + 24,
    vx: clamp((tx - boss.x) * 0.55, -90, 90),
  });
  s.nextId += 1;
}

function botThink(s: MatchState, index: number, dt: number): InputState {
  const p = s.players[index];
  const input: InputState = { left: false, right: false, fire: false, tx: null };
  if (!p || s.phase !== "play" || !p.alive) return input;
  let threat: BombState | null = null;
  for (const bomb of s.bombs) {
    if (bomb.y > ARENA_H * 0.5 && Math.abs(bomb.x - p.x) < 64) {
      threat = bomb;
      break;
    }
  }
  if (threat) {
    input.tx = clamp(p.x + (threat.x >= p.x ? -90 : 90), 24, ARENA_W - 24);
    input.fire = true;
    return input;
  }
  let target: EnemyState | null = null;
  for (const enemy of s.enemies) {
    if (!target || enemy.y > target.y) target = enemy;
  }
  const aim = target ? target.x : s.boss ? s.boss.x : ARENA_W / 2;
  p.botT -= dt;
  if (p.botT <= 0) {
    p.botT = 0.22 + nextRandom(s.rng) * 0.1;
    p.botErr = (nextRandom(s.rng) * 2 - 1) * 18;
  }
  input.tx = clamp(aim + p.botErr, 24, ARENA_W - 24);
  input.fire = s.boss ? true : Math.abs(aim - p.x) < 30;
  return input;
}

function circleHit(x1: number, y1: number, r1: number, x2: number, y2: number, r2: number): boolean {
  const dx = x1 - x2;
  const dy = y1 - y2;
  const r = r1 + r2;
  return dx * dx + dy * dy <= r * r;
}

/**
 * Advances the match one tick. `inputs` holds one InputState per seat; bot
 * seats are driven by the ported legacy AI instead.
 */
export function stepMatch(s: MatchState, dt: number, inputs: readonly InputState[]): void {
  if (s.phase === "over") return;
  s.time += dt;
  if (s.phase === "intro") {
    s.phaseT -= dt;
    if (s.phaseT <= 0) {
      s.phase = "play";
      if (s.levelType === "boss" && !s.boss) spawnBoss(s);
    }
  }
  const playing = s.phase === "play";
  const wdt = dt * (s.cheats.slow ? 0.55 : 1);
  if (playing && s.firstT > 0) s.firstT = Math.max(0, s.firstT - dt);

  const botInputs = new Map<number, InputState>();
  if (s.mode === "duel") {
    for (let i = 0; i < s.players.length; i += 1) {
      if (s.players[i]?.controller === "bot") botInputs.set(i, botThink(s, i, dt));
    }
  }

  for (let i = 0; i < s.players.length; i += 1) {
    const p = s.players[i];
    if (!p || !p.alive) continue;
    p.cd = Math.max(0, p.cd - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    const locked = s.mode === "duel" && s.firstT > 0 && s.firstMover !== i;
    const input = locked ? NO_INPUT : (botInputs.get(i) ?? inputs[i] ?? NO_INPUT);
    let move = 0;
    if (input.left) move -= 1;
    if (input.right) move += 1;
    if (move) {
      p.x = clamp(p.x + move * PLAYER_SPEED * dt, 24, ARENA_W - 24);
    } else if (input.tx !== null) {
      const delta = input.tx - p.x;
      const step = PLAYER_SPEED * dt;
      p.x = clamp(p.x + clamp(delta, -step, step), 24, ARENA_W - 24);
    }
    if (playing && input.fire && !locked) fire(s, i);
  }

  /* spawn the wave */
  if (playing && s.levelType === "wave") {
    const cfg = s.wave;
    if (cfg && s.spawned < cfg.count) {
      s.spawnT -= wdt;
      if (s.spawnT <= 0) {
        spawnEnemy(s, cfg);
        s.spawnT = cfg.interval * (0.7 + nextRandom(s.rng) * 0.6);
      }
    } else if (s.enemies.length === 0) {
      finishSector(s);
      return;
    }
  }

  /* drones: 1 HP, sine drift, no abilities */
  for (let i = s.enemies.length - 1; i >= 0; i -= 1) {
    const enemy = s.enemies[i];
    if (!enemy) continue;
    enemy.t += wdt;
    enemy.y += enemy.vy * wdt;
    enemy.x = enemy.x0 + Math.sin(enemy.t * 2.1) * enemy.drift;
    if (enemy.y > ARENA_H - 24) {
      s.enemies.splice(i, 1);
      const target = nearestPlayer(s, enemy.x);
      if (target >= 0) damage(s, target, DMG.pass, "pass");
      continue;
    }
    let hit = -1;
    for (let j = 0; j < s.players.length; j += 1) {
      const p = s.players[j];
      if (p && p.alive && p.invuln <= 0 && circleHit(enemy.x, enemy.y, 14, p.x, SHIP_Y, 16)) {
        hit = j;
        break;
      }
    }
    if (hit >= 0) {
      s.enemies.splice(i, 1);
      damage(s, hit, DMG.enemyHit, "hit");
    }
  }
  if (checkDeaths(s)) return;

  /* flagship */
  if (playing && s.boss) {
    const boss = s.boss;
    const cfg = s.bossCfg;
    if (cfg) {
      boss.x += boss.dir * cfg.speed * wdt;
      if (boss.x > ARENA_W - 60) {
        boss.x = ARENA_W - 60;
        boss.dir = -1;
      }
      if (boss.x < 60) {
        boss.x = 60;
        boss.dir = 1;
      }
      boss.bombT -= wdt;
      if (boss.bombT <= 0) {
        dropBomb(s);
        boss.bombT = cfg.bombInt * (0.75 + nextRandom(s.rng) * 0.5);
      }
    }
    for (let j = 0; j < s.players.length; j += 1) {
      const p = s.players[j];
      if (p && p.alive && p.invuln <= 0 && circleHit(boss.x, boss.y, 30, p.x, SHIP_Y, 16)) {
        damage(s, j, DMG.bossHit, "hit");
      }
    }
    if (checkDeaths(s)) return;
  }

  /* player bullets */
  for (let i = s.bullets.length - 1; i >= 0; i -= 1) {
    const bullet = s.bullets[i];
    if (!bullet) continue;
    bullet.y -= BULLET_V * dt;
    bullet.x += bullet.vx * dt;
    let dead = bullet.y < 6 || bullet.x < 4 || bullet.x > ARENA_W - 4;
    if (!dead) {
      for (let j = s.enemies.length - 1; j >= 0; j -= 1) {
        const enemy = s.enemies[j];
        if (enemy && circleHit(bullet.x, bullet.y, 6, enemy.x, enemy.y, 14)) {
          s.enemies.splice(j, 1);
          addScore(s, bullet.owner, SCORE.enemy);
          s.kills += 1;
          dead = true;
          break;
        }
      }
    }
    if (!dead && s.boss && circleHit(bullet.x, bullet.y, 6, s.boss.x, s.boss.y, 32)) {
      s.boss.hp -= 1;
      addScore(s, bullet.owner, SCORE.bossHit);
      dead = true;
      if (s.boss.hp <= 0) {
        addScore(s, bullet.owner, SCORE.bossKill);
        s.boss = null;
        endMatch(s, duelWinnerByScore(s), "Flagship destroyed. Sector clear.");
        return;
      }
    }
    if (dead) s.bullets.splice(i, 1);
  }

  /* flagship bombs */
  for (let i = s.bombs.length - 1; i >= 0; i -= 1) {
    const bomb = s.bombs[i];
    if (!bomb) continue;
    bomb.y += (s.bossCfg?.bombV ?? 190) * wdt;
    bomb.x += bomb.vx * wdt;
    let dead = bomb.y > ARENA_H - 10 || bomb.x < 6 || bomb.x > ARENA_W - 6;
    if (!dead) {
      for (let j = 0; j < s.players.length; j += 1) {
        const p = s.players[j];
        if (p && p.alive && p.invuln <= 0 && circleHit(bomb.x, bomb.y, 5, p.x, SHIP_Y, 16)) {
          damage(s, j, DMG.bomb, "bomb");
          dead = true;
          break;
        }
      }
    }
    if (dead) s.bombs.splice(i, 1);
  }
  checkDeaths(s);
}

/** Short tactical hint for the current match (used by the Hint toggle). */
export function hintLine(s: MatchState): string {
  if (s.phase === "intro") return "Get ready: move with A/D or the pad, hold FIRE to shoot.";
  if (s.phase === "over") return s.winner === 0 ? "Sector clear. Launch the next one." : "Ship down. Replay the sector.";
  const me = s.players[0];
  if (!me) return "";
  if (s.boss) return "Flagship: dodge the red bombs and keep firing at its hull.";
  const close = s.enemies.find((enemy) => enemy.y > ARENA_H * 0.55);
  if (close) return "Drone dropping in: line up under it and hold FIRE.";
  if (me.hp <= 25) return "Hull critical: avoid collisions and leaks.";
  if (s.enemies.length > 0) return "Clear every drone to finish the sector.";
  return "Wave empty: waiting for the last spawns.";
}
