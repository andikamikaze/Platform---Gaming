/*
 * Pure Stickman Shooter rules, arena generation, duel simulation and bot AI,
 * ported from Gaming/stickman-shooter.js. No Phaser, no DOM: shared by the play
 * session, the Phaser scene, the campaign validator and unit tests.
 *
 * The legacy game is a real-time 2D side-scrolling shoot duel against a bot:
 * two stickmen trade bullets over destructible crates, the first player is
 * drawn every round, and a round ends on a K.O. or when the timer expires.
 * Campaign levels 1-100 are handcrafted; 101+ reuse the legacy fair arena
 * generator seeded by the level number.
 */

/* ------------------------------- constants ------------------------------- */

export const VIEW_W = 960;
export const VIEW_H = 420;
export const WORLD_W = 1920;
export const GROUND = 356;
export const GRAV = 1500;
export const MOVE = 250;
export const JUMP = 580;
export const P_H = 56;
export const P_HW = 10;
export const COYOTE = 0.08;
export const JBUF = 0.1;
export const B_SPD = 640;
export const B_R = 5;
export const B_DMG = 12;
export const FIRE_CD = 0.18;
export const ROUND_TIME = 60;
export const INIT_TIME = 1.3;
export const WIN_TARGET = 3;
export const SPAWN: readonly [number, number] = [150, WORLD_W - 150];
export const STEP = 1 / 60;
/** Peak jump height (JUMP^2 / 2GRAV ≈ 112 px); crates are at most 88 px tall. */
export const MAX_JUMP_HEIGHT = (JUMP * JUMP) / (2 * GRAV);

export type Side = 0 | 1;
export type RandomFn = () => number;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function other(side: Side): Side {
  return side === 0 ? 1 : 0;
}

export function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return n < 1 ? 1 : n;
}

/** Legacy mulberry32 stream: deterministic RNG for arenas and the endless campaign. */
export function rng(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Serializable RNG state carried by the match so combat and the bot replay exactly. */
export interface RngState {
  rngState: number;
}

/** Advances the match RNG (never Math.random) so a duel is deterministic. */
export function rnd(state: RngState): number {
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rngState ^ (state.rngState >>> 15), 1 | state.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/* --------------------------------- arena --------------------------------- */

export interface Crate {
  x: number;
  w: number;
  h: number;
  hp: number;
  max: number;
}

export interface Arena {
  seed: number;
  crates: Crate[];
}

/**
 * Fair random arena, ported from the legacy generator:
 * - every crate is at most 88 px tall (jump height is ~112 px);
 * - gaps are at least 64 px so the player always fits between crates;
 * - the left/right spawn lanes stay free (crates live in 400..1600).
 */
export function genArena(seed: number): Arena {
  const random = rng(seed);
  const crates: Crate[] = [];
  let x = 400 + random() * 80;
  while (x < 1440 && crates.length < 8) {
    const tall = random() < 0.38;
    const w = Math.round(tall ? 40 + random() * 12 : 56 + random() * 20);
    const h = tall ? 88 : 44;
    const hp = tall ? 60 : 40;
    crates.push({ x: Math.round(x), w, h, hp, max: hp });
    x += w + 64 + random() * 150;
  }
  if (crates.length > 0 && !crates.some((crate) => crate.h === 88)) {
    const crate = crates[Math.floor(random() * crates.length)];
    if (crate) {
      crate.h = 88;
      crate.w = Math.min(crate.w, 52);
      crate.hp = 60;
      crate.max = 60;
    }
  }
  let lows = crates.filter((crate) => crate.h === 44).length;
  for (let index = 0; index < crates.length && lows < 2; index += 1) {
    const crate = crates[index];
    if (crate && crate.h === 88) {
      crate.h = 44;
      crate.hp = 40;
      crate.max = 40;
      lows += 1;
    }
  }
  return { seed, crates };
}

/** One handcrafted arena row: [x, width, height]. */
export type ArenaSpecRow = readonly [number, number, number];
export type ArenaSpec = readonly ArenaSpecRow[];

/**
 * Builds a campaign arena from the legacy spec table. Normalization keeps the
 * same invariants as the generator: crates stay in the 400..1600 band, gaps are
 * at least 64 px and heights snap to 44/88.
 */
export function arenaFromSpec(spec: ArenaSpec, id: number): Arena {
  const crates: Crate[] = [];
  for (const row of spec) {
    const h = row[2] >= 70 ? 88 : 44;
    const w = clamp(Math.round(row[1]), 36, 110);
    let x = clamp(Math.round(row[0]), 400, 1600 - w);
    const previous = crates[crates.length - 1];
    if (previous) x = Math.max(x, previous.x + previous.w + 64);
    if (x + w > 1600) break;
    crates.push({ x, w, h, hp: h === 88 ? 60 : 40, max: h === 88 ? 60 : 40 });
  }
  return { seed: seedForLevel(id), crates };
}

/* --------------------------------- levels -------------------------------- */

export type LevelMod = "botFirst" | "toughCrates" | "noInitiative";

export interface EnemyTuning {
  /** Aim error in radians. */
  err: number;
  /** Fire cooldown in seconds. */
  cd: number;
  /** Movement speed multiplier. */
  spd: number;
  /** Chance to dodge an incoming bullet. */
  dodge: number;
  /** Initial reaction delay in seconds. */
  react: number;
}

export interface LevelTarget {
  wins: number;
  time: number;
}

/** One campaign duel: arena, bot tuning, rounds to win and round timer. */
export interface StickmanShooterLevel {
  id: number;
  name: string;
  arena: Arena;
  enemy: EnemyTuning;
  target: LevelTarget;
  playerHp: number;
  mods: LevelMod[];
  endless?: boolean;
}

export function seedForLevel(n: number): number {
  return (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
}

export function isLevelMod(value: unknown): value is LevelMod {
  return value === "botFirst" || value === "toughCrates" || value === "noInitiative";
}

/** Fresh arena for a round; toughCrates levels get 1.5x crate HP. */
export function arenaForLevel(level: StickmanShooterLevel): Arena {
  const arena: Arena = {
    seed: level.arena.seed,
    crates: level.arena.crates.map((crate) => ({ ...crate })),
  };
  if (level.mods.includes("toughCrates")) {
    for (const crate of arena.crates) {
      crate.hp = Math.round(crate.max * 1.5);
      crate.max = crate.hp;
    }
  }
  return arena;
}

/** Endless bot profile: ramps slowly, then caps so the duel stays fair. */
export function endlessEnemy(k: number): EnemyTuning {
  const pressure = Math.min(1, (Math.max(1, k) - 1) / 60);
  return {
    err: Math.max(0.05, 0.055 - pressure * 0.005),
    cd: Math.max(0.2, 0.21 - pressure * 0.01),
    spd: Math.min(1.35, 1.16 + pressure * 0.14),
    dodge: 0.09,
    react: Math.max(0.15, 0.16 - pressure * 0.01),
  };
}

/**
 * Deterministic endless duel for level 101+, ported from the legacy
 * generateEndlessLevel: a fair generated arena, the endless bot profile and
 * periodic modifiers.
 */
export function generateEndlessLevel(n: number): StickmanShooterLevel {
  const num = Math.max(101, Math.floor(Number(n) || 101));
  const k = num - 100;
  const mods: LevelMod[] = [];
  if (k % 5 === 0) mods.push("toughCrates");
  if (k % 7 === 0) mods.push("botFirst");
  if (k % 11 === 0) mods.push("noInitiative");
  return {
    id: num,
    name: `Endless ${k}`,
    arena: genArena(seedForLevel(num)),
    enemy: endlessEnemy(k),
    target: { wins: WIN_TARGET, time: Math.max(35, 40 - Math.floor((k - 1) / 25)) },
    playerHp: 100,
    mods,
    endless: true,
  };
}

/** Structural and fairness problems with one level (empty = valid). */
export function levelProblems(level: StickmanShooterLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");

  const arena = level.arena;
  if (!arena || !Array.isArray(arena.crates)) {
    problems.push("Arena crates are missing.");
  } else {
    if (!Number.isInteger(arena.seed) || arena.seed < 0 || arena.seed > 0xffffffff) {
      problems.push(`Arena seed ${arena.seed} must be a uint32.`);
    }
    if (arena.crates.length < 1 || arena.crates.length > 8) {
      problems.push(`Arena needs 1-8 crates, got ${arena.crates.length}.`);
    }
    let previous: Crate | null = null;
    for (const [index, crate] of arena.crates.entries()) {
      if (![crate.x, crate.w, crate.h, crate.hp, crate.max].every(Number.isFinite)) {
        problems.push(`Crate ${index + 1} has non-finite values.`);
        previous = crate;
        continue;
      }
      if (crate.w < 36 || crate.w > 110) problems.push(`Crate ${index + 1} width ${crate.w} is out of range (36-110).`);
      if (crate.h !== 44 && crate.h !== 88) {
        problems.push(`Crate ${index + 1} height ${crate.h} must be 44 or 88 (jump reaches ${Math.round(MAX_JUMP_HEIGHT)}).`);
      }
      if (crate.hp <= 0 || crate.max < crate.hp) problems.push(`Crate ${index + 1} HP is invalid.`);
      if (crate.x < 400 || crate.x + crate.w > 1600) {
        problems.push(`Crate ${index + 1} leaves the free spawn lanes (400-1600).`);
      }
      if (previous && crate.x < previous.x + previous.w + 64) {
        problems.push(`Crate ${index + 1} is closer than 64 px to the previous crate.`);
      }
      previous = crate;
    }
  }

  const enemy = level.enemy;
  if (!enemy || ![enemy.err, enemy.cd, enemy.spd, enemy.dodge, enemy.react].every(Number.isFinite)) {
    problems.push("Enemy tuning must be finite numbers.");
  } else {
    if (enemy.err < 0 || enemy.err > 0.6) problems.push(`Enemy aim error ${enemy.err} is out of range (0-0.6).`);
    if (enemy.cd < 0.15 || enemy.cd > 1) problems.push(`Enemy cooldown ${enemy.cd} is out of range (0.15-1).`);
    if (enemy.spd < 0.5 || enemy.spd > 2) problems.push(`Enemy speed ${enemy.spd} is out of range (0.5-2).`);
    if (enemy.dodge < 0 || enemy.dodge > 0.2) problems.push(`Enemy dodge ${enemy.dodge} is out of range (0-0.2).`);
    if (enemy.react < 0 || enemy.react > 1) problems.push(`Enemy reaction ${enemy.react} is out of range (0-1).`);
  }

  if (!Number.isInteger(level.target?.wins) || level.target.wins < 1 || level.target.wins > 3) {
    problems.push(`Rounds to win ${level.target?.wins} must be 1-3.`);
  }
  if (!Number.isFinite(level.target?.time) || level.target.time < 20 || level.target.time > 180) {
    problems.push(`Round time ${level.target?.time} is out of range (20-180 seconds).`);
  }
  if (!Number.isFinite(level.playerHp) || level.playerHp < 40 || level.playerHp > 100) {
    problems.push(`Player HP ${level.playerHp} is out of range (40-100).`);
  }
  for (const mod of level.mods) {
    if (!isLevelMod(mod)) problems.push(`Unknown level modifier "${String(mod)}".`);
  }
  return problems;
}

/**
 * Real-time duel solvability: the ground lane is always walkable, every crate
 * is below jump height and the spawn lanes are free, so a skilled player can
 * always win a round. Structurally valid levels are considered solvable.
 */
export function isLevelSolvable(level: StickmanShooterLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  return level.target.wins >= 1 && level.target.time >= 20;
}

/* ------------------------------ match state ------------------------------- */

export type MatchPhase = "lobby" | "countdown" | "play" | "roundEnd" | "matchEnd";

export interface InputState {
  l: boolean;
  r: boolean;
  j: boolean;
  f: boolean;
  /** Manual aim in radians (math convention, up positive), or null for auto-aim. */
  aim: number | null;
}

export const EMPTY_INPUT: InputState = { l: false, r: false, j: false, f: false, aim: null };

export function sanitizeInput(input: Partial<InputState> | null | undefined): InputState {
  const aim = typeof input?.aim === "number" && Number.isFinite(input.aim) ? clamp(input.aim, -3.2, 3.2) : null;
  return { l: !!input?.l, r: !!input?.r, j: !!input?.j, f: !!input?.f, aim };
}

export interface ShooterPlayer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  aim: number;
  face: number;
  cd: number;
  recoil: number;
  hurt: number;
  walk: number;
  onGround: boolean;
  coy: number;
  jBuf: number;
  jPrev: boolean;
  dead: boolean;
  deadT: number;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  o: Side;
  d: number;
}

export type SimEventKind =
  | "round"
  | "first"
  | "shot"
  | "hit"
  | "shield"
  | "crate"
  | "break"
  | "puff"
  | "jump"
  | "land"
  | "death"
  | "heal"
  | "ko"
  | "time"
  | "draw"
  | "match";

export interface SimEvent {
  k: SimEventKind;
  i: number;
  x?: number;
  y?: number;
  seat?: Side;
  d?: number;
  n?: number;
  w?: number;
  h?: number;
}

export interface BotState {
  t: number;
  strafe: number;
  band: number;
  react: number;
}

export interface ShooterCheats {
  god: boolean;
  rapid: boolean;
  oneshot: boolean;
  speed: boolean;
  slowbot: boolean;
  aimbot: boolean;
  trigger: boolean;
}

export type ShooterCheatKey = keyof ShooterCheats;

export function freshCheats(): ShooterCheats {
  return { god: false, rapid: false, oneshot: false, speed: false, slowbot: false, aimbot: false, trigger: false };
}

export function toggleCheat(cheats: ShooterCheats, key: ShooterCheatKey): boolean {
  cheats[key] = !cheats[key];
  return cheats[key];
}

export function anyCheat(cheats: ShooterCheats): boolean {
  return Object.values(cheats).some(Boolean);
}

export interface BotDifficulty {
  err: number;
  cd: number;
  spd: number;
  lead: number;
  dodge: number;
  range: number;
  react: number;
}

/** Per-round bot tuning: the campaign level sets the base, each round sharpens it. */
export function diffFor(round: number, base: EnemyTuning | null): BotDifficulty {
  const r = Math.max(1, round);
  if (base) {
    return {
      err: Math.max(0.05, base.err - 0.004 * (r - 1)),
      cd: Math.max(0.2, base.cd - 0.006 * (r - 1)),
      spd: Math.min(1.35, base.spd + 0.02 * (r - 1)),
      lead: 0.3,
      dodge: Math.min(0.09, base.dodge + 0.004 * (r - 1)),
      range: 600,
      react: Math.max(0.15, base.react - 0.02 * (r - 1)),
    };
  }
  return {
    err: Math.max(0.07, 0.19 - 0.01 * (r - 1)),
    cd: Math.max(0.22, 0.33 - 0.01 * (r - 1)),
    spd: Math.min(1.2, 1 + 0.04 * (r - 1)),
    lead: 0.3,
    dodge: Math.min(0.06, 0.02 + 0.008 * (r - 1)),
    range: 600,
    react: 0.5,
  };
}

export interface SimEnv {
  vsBot: boolean;
  cheats: ShooterCheats;
  diff: BotDifficulty;
}

export interface MatchOptions {
  level: StickmanShooterLevel | null;
  seed: number;
}

export interface MatchState extends RngState {
  phase: MatchPhase;
  round: number;
  wins: [number, number];
  score: [number, number];
  first: Side;
  t: number;
  initT: number;
  roundT: number;
  tGlobal: number;
  seed: number;
  arena: Arena;
  players: [ShooterPlayer, ShooterPlayer];
  bullets: Bullet[];
  nextBulletId: number;
  ev: SimEvent[];
  evId: number;
  bot: BotState;
  level: number;
  levelDef: StickmanShooterLevel | null;
  winTarget: number;
  roundTime: number;
  playerHp: number;
  mods: LevelMod[];
  matchWinner: Side | null;
}

function mkPlayer(seat: Side, hp = 100): ShooterPlayer {
  return {
    x: SPAWN[seat],
    y: GROUND,
    vx: 0,
    vy: 0,
    hp,
    aim: seat === 0 ? 0 : Math.PI,
    face: seat === 0 ? 1 : -1,
    cd: 0,
    recoil: 0,
    hurt: 0,
    walk: 0,
    onGround: true,
    coy: 0,
    jBuf: 0,
    jPrev: false,
    dead: false,
    deadT: 0,
  };
}

function pushEv(st: MatchState, ev: Omit<SimEvent, "i">): void {
  st.evId += 1;
  st.ev.push({ ...ev, i: st.evId });
  if (st.ev.length > 24) st.ev.shift();
}

export function createMatch(options: MatchOptions): MatchState {
  const def = options.level;
  const seed = (options.seed >>> 0) || 1;
  const roundTime = def ? def.target.time : ROUND_TIME;
  return {
    phase: "lobby",
    round: 0,
    wins: [0, 0],
    score: [0, 0],
    first: 0,
    t: 0,
    initT: 0,
    roundT: roundTime,
    tGlobal: 0,
    seed,
    rngState: seed,
    arena: def ? arenaForLevel(def) : genArena(seed),
    players: [mkPlayer(0, def ? def.playerHp : 100), mkPlayer(1)],
    bullets: [],
    nextBulletId: 0,
    ev: [],
    evId: 0,
    bot: { t: 0, strafe: 1, band: 340, react: 0 },
    level: def ? def.id : 0,
    levelDef: def,
    winTarget: def ? def.target.wins : WIN_TARGET,
    roundTime,
    playerHp: def ? def.playerHp : 100,
    mods: def ? [...def.mods] : [],
    matchWinner: null,
  };
}

/** Sets up one round: fresh arena, players, coin-flip initiative and countdown. */
export function beginRound(st: MatchState, n: number): void {
  st.round = n;
  if (st.levelDef) {
    const def = st.levelDef;
    st.seed = def.arena.seed;
    st.arena = arenaForLevel(def);
    st.players = [mkPlayer(0, st.playerHp || 100), mkPlayer(1)];
    st.first = n === 1 && st.mods.includes("botFirst") ? 1 : rnd(st) < 0.5 ? 0 : 1;
  } else {
    st.seed = (rnd(st) * 1e9) | 0;
    st.arena = genArena(st.seed);
    st.players = [mkPlayer(0), mkPlayer(1)];
    st.first = rnd(st) < 0.5 ? 0 : 1;
  }
  st.bullets = [];
  st.phase = "countdown";
  st.t = 2.4;
  st.initT = 0;
  st.roundT = st.roundTime || ROUND_TIME;
  st.bot.react = 0;
  pushEv(st, { k: "round", n });
}

/* ------------------------------- line of sight ------------------------------ */

export function losClear(st: MatchState, x1: number, y1: number, x2: number, y2: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const n = Math.max(2, Math.ceil(Math.hypot(dx, dy) / 12));
  for (let i = 1; i < n; i += 1) {
    const x = x1 + (dx * i) / n;
    const y = y1 + (dy * i) / n;
    for (const crate of st.arena.crates) {
      if (x > crate.x && x < crate.x + crate.w && y > GROUND - crate.h && y < GROUND) return false;
    }
  }
  return true;
}

export function crateAhead(st: MatchState, x: number, y: number): boolean {
  for (const crate of st.arena.crates) {
    if (x > crate.x - 4 && x < crate.x + crate.w + 4 && y > GROUND - crate.h + 1) return true;
  }
  return false;
}

/* ---------------------------------- bot AI --------------------------------- */

/** Bot: keeps its preferred distance, hops crates, dodges bullets and fires with line of sight. */
export function botThink(st: MatchState, dt: number, diff: BotDifficulty, slowbot = false): InputState {
  const bot = st.bot;
  const me = st.players[1];
  const foe = st.players[0];
  const input: InputState = { ...EMPTY_INPUT };
  bot.react = Math.max(0, bot.react - dt);
  if (st.phase !== "play" || bot.react > 0 || me.dead || foe.dead) return input;
  const slow = slowbot ? 0.55 : 1;
  const dx = foe.x - me.x;
  const dist = Math.abs(dx);
  const toward = dx > 0 ? 1 : -1;
  bot.t -= dt;
  if (bot.t <= 0) {
    bot.t = 0.5 + rnd(st) * 0.7;
    bot.strafe = rnd(st) < 0.5 ? -1 : 1;
    bot.band = 280 + rnd(st) * 200;
  }
  let move = 0;
  if (dist > bot.band + 70) move = toward;
  else if (dist < bot.band - 70) move = -toward;
  else move = bot.strafe;
  if (me.x < 70) move = 1;
  if (me.x > WORLD_W - 70) move = -1;
  if (move !== 0 && me.onGround && crateAhead(st, me.x + move * 26, me.y)) input.j = true;
  const los = losClear(st, me.x, me.y - 36, foe.x, foe.y - 36);
  if (!los && me.onGround && rnd(st) < 0.02) input.j = true;
  for (const bullet of st.bullets) {
    if (bullet.o !== 0) continue;
    if (
      (me.x - bullet.x) * bullet.vx > 0 &&
      Math.abs(bullet.x - me.x) < 130 &&
      Math.abs(bullet.y - (me.y - 30)) < 26 &&
      me.onGround &&
      rnd(st) < diff.dodge * slow
    ) {
      input.j = true;
      break;
    }
  }
  input.l = move < 0;
  input.r = move > 0;
  const base = Math.atan2(me.y - 36 - (foe.y - 36), foe.x - me.x);
  if (los && dist < diff.range) {
    const lead = foe.vx * (dist / B_SPD) * diff.lead;
    input.aim = Math.atan2(me.y - 36 - (foe.y - 36), foe.x + lead - me.x) + ((rnd(st) * 2 - 1) * diff.err) / slow;
    input.f = true;
  } else {
    input.aim = base;
  }
  return input;
}

/** Aimbot / auto-trigger cheats for the human seat. */
export function applyCheats(st: MatchState, input: InputState, env: SimEnv): InputState {
  const cheats = env.cheats;
  if (!cheats.aimbot && !cheats.trigger) return input;
  const me = st.players[0];
  const foe = st.players[1];
  let aim = input.aim;
  let fire = input.f;
  if (cheats.aimbot) {
    const travel = Math.abs(foe.x - me.x) / B_SPD;
    aim = Math.atan2(me.y - 36 - (foe.y - 36), foe.x + foe.vx * travel * 0.85 - me.x);
  }
  if (cheats.trigger && losClear(st, me.x, me.y - 36, foe.x, foe.y - 36)) fire = true;
  return { ...input, aim, f: fire };
}

/* -------------------------------- physics --------------------------------- */

function landPhysics(st: MatchState, p: ShooterPlayer, prevY: number, dt: number, landedEvent: boolean): void {
  p.vy += GRAV * dt;
  p.y += p.vy * dt;
  p.onGround = false;
  if (p.y >= GROUND) {
    p.y = GROUND;
    p.vy = 0;
    p.onGround = true;
  }
  for (const crate of st.arena.crates) {
    const top = GROUND - crate.h;
    if (
      p.x + P_HW - 2 > crate.x &&
      p.x - P_HW + 2 < crate.x + crate.w &&
      p.vy >= 0 &&
      prevY <= top + 0.6 &&
      p.y >= top
    ) {
      p.y = top;
      p.vy = 0;
      p.onGround = true;
    }
  }
  if (landedEvent && p.onGround) pushEv(st, { k: "land", x: p.x, y: p.y });
}

function settle(st: MatchState, p: ShooterPlayer, dt: number): void {
  p.vx = 0;
  const prevY = p.y;
  const was = p.onGround;
  landPhysics(st, p, prevY, dt, !was);
  p.cd = Math.max(0, p.cd - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  p.recoil = Math.max(0, p.recoil - dt);
  if (p.dead) p.deadT += dt;
}

function movePlayer(st: MatchState, p: ShooterPlayer, seat: Side, input: InputState, dt: number, env: SimEnv): void {
  const foe = st.players[other(seat)];
  let speedMul = 1;
  if (env.vsBot && seat === 0 && env.cheats.speed) speedMul = 1.55;
  if (env.vsBot && seat === 1) speedMul = env.diff.spd * (env.cheats.slowbot ? 0.55 : 1);
  const move = (input.r ? 1 : 0) - (input.l ? 1 : 0);
  p.vx = move * MOVE * speedMul;
  const prevX = p.x;
  const prevY = p.y;
  p.x = clamp(p.x + p.vx * dt, 30, WORLD_W - 30);
  for (const crate of st.arena.crates) {
    const top = GROUND - crate.h;
    if (p.y > top + 1 && p.x + P_HW > crate.x && p.x - P_HW < crate.x + crate.w) {
      if (prevX <= crate.x) p.x = crate.x - P_HW;
      else if (prevX >= crate.x + crate.w) p.x = crate.x + crate.w + P_HW;
      else p.x = p.x < crate.x + crate.w / 2 ? crate.x - P_HW : crate.x + crate.w + P_HW;
      p.vx = 0;
    }
  }
  p.coy = p.onGround ? COYOTE : Math.max(0, p.coy - dt);
  if (input.j && !p.jPrev) p.jBuf = JBUF;
  p.jPrev = input.j;
  p.jBuf = Math.max(0, p.jBuf - dt);
  if (p.jBuf > 0 && (p.onGround || p.coy > 0)) {
    p.vy = -JUMP;
    p.onGround = false;
    p.coy = 0;
    p.jBuf = 0;
    pushEv(st, { k: "jump", x: p.x, y: p.y });
  }
  const was = p.onGround;
  landPhysics(st, p, prevY, dt, !was);
  if (p.onGround) p.walk += Math.abs(p.vx) * dt * 0.055;
  const aim =
    typeof input.aim === "number" && Number.isFinite(input.aim)
      ? input.aim
      : Math.atan2(p.y - 36 - (foe.y - 36), foe.x - p.x);
  p.aim = aim;
  p.face = Math.cos(aim) >= 0 ? 1 : -1;
  p.cd -= dt;
  const cd = env.vsBot && seat === 0 && env.cheats.rapid ? 0.07 : env.vsBot && seat === 1 ? env.diff.cd : FIRE_CD;
  if (input.f && p.cd <= 0 && !p.dead) {
    p.cd = cd;
    p.recoil = 0.1;
    const dmg = env.vsBot && seat === 0 && env.cheats.oneshot ? 99 : B_DMG;
    const muzzleX = p.x + Math.cos(aim) * 30;
    const muzzleY = p.y - 36 - Math.sin(aim) * 30;
    st.bullets.push({
      id: (st.nextBulletId += 1),
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(aim) * B_SPD,
      vy: -Math.sin(aim) * B_SPD,
      o: seat,
      d: dmg,
    });
    if (st.bullets.length > 40) st.bullets.shift();
    pushEv(st, { k: "shot", x: muzzleX, y: muzzleY, seat });
  }
}

/* --------------------------------- combat --------------------------------- */

export function hurt(st: MatchState, seat: Side, dmg: number, from: Side, x: number, y: number, god: boolean): void {
  if (st.phase !== "play") return;
  const p = st.players[seat];
  if (p.dead) return;
  if (seat === 0 && god) {
    pushEv(st, { k: "shield", x, y });
    return;
  }
  p.hp = Math.max(0, p.hp - dmg);
  p.hurt = 0.3;
  st.score[from] += dmg;
  pushEv(st, { k: "hit", x, y, seat, d: dmg });
  if (p.hp <= 0) {
    p.dead = true;
    p.deadT = 0;
    pushEv(st, { k: "death", x: p.x, y: p.y - 30, seat });
    resolveRound(st, other(seat));
  }
}

export function resolveRound(st: MatchState, winner: Side | null): void {
  if (st.phase !== "play") return;
  if (winner === null) {
    pushEv(st, { k: "draw" });
  } else {
    st.wins[winner] += 1;
    st.score[winner] += 100 + Math.ceil(st.players[winner].hp);
    pushEv(st, { k: "ko", seat: winner });
  }
  st.phase = "roundEnd";
  st.t = 2.5;
}

function stepBullets(st: MatchState, dt: number, env: SimEnv, canHurt: boolean): void {
  const alive: Bullet[] = [];
  for (const bullet of st.bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    let dead = false;
    if (bullet.x < -20 || bullet.x > WORLD_W + 20 || bullet.y > GROUND - 2 || bullet.y < -60) {
      dead = true;
      if (bullet.y > GROUND - 2) pushEv(st, { k: "puff", x: bullet.x, y: GROUND - 3 });
    }
    if (!dead) {
      for (const crate of st.arena.crates) {
        if (
          bullet.x + B_R > crate.x &&
          bullet.x - B_R < crate.x + crate.w &&
          bullet.y + B_R > GROUND - crate.h &&
          bullet.y - B_R < GROUND
        ) {
          dead = true;
          crate.hp -= bullet.d;
          if (crate.hp <= 0) {
            pushEv(st, { k: "break", x: crate.x + crate.w / 2, y: GROUND - crate.h / 2, w: crate.w, h: crate.h });
          } else {
            pushEv(st, { k: "crate", x: bullet.x, y: bullet.y });
          }
          break;
        }
      }
    }
    if (!dead && canHurt) {
      for (const seat of [0, 1] as const) {
        if (seat === bullet.o) continue;
        const p = st.players[seat];
        if (p.dead) continue;
        const hitBody =
          Math.hypot(bullet.x - p.x, bullet.y - (p.y - 52)) < 8 + B_R ||
          Math.hypot(bullet.x - p.x, bullet.y - (p.y - 36)) < 12 + B_R ||
          Math.hypot(bullet.x - p.x, bullet.y - (p.y - 14)) < 12 + B_R;
        if (hitBody) {
          dead = true;
          hurt(st, seat, bullet.d, bullet.o, bullet.x, bullet.y, env.vsBot && env.cheats.god);
          break;
        }
      }
    }
    if (!dead) alive.push(bullet);
  }
  st.bullets = alive;
  st.arena.crates = st.arena.crates.filter((crate) => crate.hp > 0);
}

/**
 * Advances the duel one fixed step. `inputs` holds one InputState per seat;
 * in vsBot mode seat 1 is driven by the ported legacy AI instead.
 */
export function stepSim(st: MatchState, inputs: readonly InputState[], dt: number, env: SimEnv): void {
  if (st.phase === "lobby" || st.phase === "matchEnd") return;
  st.tGlobal += dt;
  if (st.phase === "countdown") {
    st.t -= dt;
    for (const p of st.players) settle(st, p, dt);
    if (st.t <= 0) {
      st.phase = "play";
      st.initT = st.mods.includes("noInitiative") ? 0 : INIT_TIME;
      st.roundT = st.roundTime || ROUND_TIME;
      st.bot.react = env.diff.react;
      if (st.initT > 0) pushEv(st, { k: "first", seat: st.first });
    }
    return;
  }
  if (st.phase === "roundEnd") {
    st.t -= dt;
    for (const p of st.players) settle(st, p, dt);
    stepBullets(st, dt, env, false);
    if (st.t <= 0) {
      if (st.wins[0] >= st.winTarget || st.wins[1] >= st.winTarget) {
        st.phase = "matchEnd";
        st.matchWinner = st.wins[0] > st.wins[1] ? 0 : 1;
        pushEv(st, { k: "match", seat: st.matchWinner });
      } else {
        beginRound(st, st.round + 1);
      }
    }
    return;
  }
  /* phase === "play" */
  st.initT = Math.max(0, st.initT - dt);
  st.roundT -= dt;
  const seatInputs: readonly InputState[] = env.vsBot
    ? [inputs[0] ?? EMPTY_INPUT, botThink(st, dt, env.diff, env.cheats.slowbot)]
    : inputs;
  for (const seat of [0, 1] as const) {
    const p = st.players[seat];
    const allowed = st.initT <= 0 || seat === st.first;
    let input = allowed && !p.dead ? (seatInputs[seat] ?? EMPTY_INPUT) : EMPTY_INPUT;
    if (env.vsBot && seat === 0) input = applyCheats(st, input, env);
    movePlayer(st, p, seat, input, dt, env);
    p.hurt = Math.max(0, p.hurt - dt);
    p.recoil = Math.max(0, p.recoil - dt);
  }
  stepBullets(st, dt, env, true);
  if (st.phase !== "play") return;
  if (st.roundT <= 0) {
    pushEv(st, { k: "time" });
    const a = st.players[0].hp;
    const b = st.players[1].hp;
    resolveRound(st, a === b ? null : a > b ? 0 : 1);
  }
}

/* ---------------------------------- cheats --------------------------------- */

export function cheatHeal(st: MatchState): void {
  if (st.phase !== "play") return;
  st.players[0].hp = 100;
  pushEv(st, { k: "heal", x: st.players[0].x, y: st.players[0].y - 40 });
}

/** Instantly wins the current round (only during a fight). */
export function cheatWinRound(st: MatchState): void {
  if (st.phase !== "play") return;
  hurt(st, 1, 999, 0, st.players[1].x, st.players[1].y - 36, false);
}
