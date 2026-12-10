/*
 * Pure Stickman Hack Slash rules, platforming physics, combat and level
 * generation, ported 1:1 from Gaming/stickman-hack-slash.js. No Phaser, no
 * DOM: shared by the play session, the Phaser scene, the campaign validator
 * and the unit tests.
 *
 * A level is a side-scrolling route built deterministically from a seed:
 * a chain of platforms (all reachable by the jump envelope), patrolling
 * grunts/brutes, healing hearts, a checkpoint and a finish flag. Two racers
 * (player + bot) slash their way to the flag; whoever arrives first wins.
 */

/* ------------------------------- constants ------------------------------- */

export const G = 2200; // gravity px/s^2
export const JUMP = 820; // jump velocity (apex ~152px)
export const SPD = 260; // player run speed
export const WORLD_H = 560; // logical world height
export const KILL_Y = 640; // below this = pit penalty
export const PLAYER_HP = 100;
export const SWING = { dmg: 12, cd: 0.32, t: 0.18, range: 80 } as const;
export const SLOT_COLOR: readonly [string, string] = ["#7dd3fc", "#fda4af"];

export type FoeType = "grunt" | "brute";

export interface FoeSpec {
  hp: number;
  spd: number;
  dmg: number;
  color: string;
  scale: number;
}

export const SPEC: Record<FoeType, FoeSpec> = {
  grunt: { hp: 30, spd: 70, dmg: 10, color: "#f87171", scale: 1 },
  brute: { hp: 70, spd: 46, dmg: 18, color: "#a78bfa", scale: 1.28 },
};

export const COUNT_T = 1.6;
export const START_STUN = 1.1;

export type RandomFn = () => number;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Combo damage multiplier, exactly the legacy curve (max +60%). */
export function comboMul(combo: number): number {
  if (!Number.isFinite(combo) || combo < 1) return 1;
  return 1 + Math.min(combo, 10) * 0.06;
}

/** Deterministic mulberry32 RNG (same sequence as the legacy game). */
export function mulberry32(seed: number): RandomFn {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------- campaign ------------------------------- */

/** One campaign tuning entry: the legacy LEVELS shape (handcrafted or endless). */
export interface HackLevelDef {
  id: number;
  name: string;
  seed: number;
  /** Route length in px. */
  target: number;
  maxFoes: number;
  /** 0..1 chance a foe is a brute instead of a grunt. */
  bruteChance: number;
  hpMul: number;
  hearts: number;
  gapMax: number;
  riseMax: number;
  botSpd: number;
  endless?: boolean;
}

/**
 * Deterministic endless generator for 101+, ported from the legacy
 * `generateCampaignLevel`: stable per level number, no Math.random.
 */
export function generateCampaignLevel(n: number): HackLevelDef {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  const i = num - 100;
  const seed = (num * 1103515245 + 12345) >>> 0;
  return {
    id: num,
    name: "Endless Siege " + i,
    seed,
    target: 4200,
    maxFoes: 14,
    bruteChance: Math.min(0.85, 0.6 + i * 0.003),
    hpMul: Math.min(8, Number((4.4 + i * 0.06).toFixed(2))),
    hearts: i % 5 === 0 ? 2 : 1,
    gapMax: 140,
    riseMax: 120,
    botSpd: Math.min(1.35, Number((1.15 + i * 0.002).toFixed(2))),
    endless: true,
  };
}

/* ------------------------------ level build ------------------------------ */

export interface Platform {
  x: number;
  y: number;
  w: number;
}

export interface FoeSpawn {
  type: FoeType;
  pi: number;
  x: number;
}

export interface HeartSpawn {
  pi: number;
  x: number;
}

/** Fully generated, plain-data level geometry. */
export interface BuiltLevel {
  def: HackLevelDef;
  w: number;
  plats: Platform[];
  foes: FoeSpawn[];
  hearts: HeartSpawn[];
  cpX: number;
  cpY: number;
  cpPi: number;
  flagX: number;
  flagY: number;
  lastPi: number;
}

/**
 * Analytic reachability check: every platform in the chain is reachable with
 * the jump envelope. Ported verbatim from the legacy `canReachPath`.
 */
export function canReachPath(plats: readonly Platform[]): boolean {
  const apex = (JUMP * JUMP) / (2 * G);
  for (let i = 0; i < plats.length - 1; i += 1) {
    const a = plats[i];
    const b = plats[i + 1];
    if (!a || !b) return false;
    const gap = b.x - (a.x + a.w);
    const rise = a.y - b.y;
    if (gap <= 0) {
      if (rise > apex - 4) return false;
      continue;
    }
    const t = gap / SPD;
    if (JUMP * t - 0.5 * G * t * t < rise - 2) return false;
  }
  return true;
}

/**
 * Builds the level geometry for a campaign entry. Ported 1:1 from the legacy
 * `genLevel`, including the seeded RNG, the six deterministic attempts and the
 * flat fallback. The same def always yields the same level.
 */
export function genLevel(def: HackLevelDef): BuiltLevel {
  const levelNum = Math.max(1, Math.floor(def.id) || 1);
  const target = clamp(def.target || 2200, 1200, 4200);
  const maxFoes = clamp(def.maxFoes || 6, 2, 14);
  const bruteChance = clamp(def.bruteChance || 0.2, 0, 0.85);
  const heartCount = clamp(def.hearts || 2, 1, 5);
  const gapMax = clamp(def.gapMax || 100, 60, 140);
  const riseMax = clamp(def.riseMax || 100, 60, 120);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const rnd = mulberry32(((def.seed | 0) + attempt * 7919) ^ (levelNum * 0x9e3779b9));
    const plats: Platform[] = [{ x: 0, y: 470, w: 360 }];
    let x = 360;
    let y = 470;
    while (x < target) {
      const gap = rnd() < 0.42 ? 0 : 40 + rnd() * gapMax;
      let rise = (rnd() * 2 - 1) * riseMax;
      if (gap > 90) rise = Math.min(rise, 30);
      if (gap === 0) rise = Math.min(rise, 95);
      const ny = clamp(y - rise, 280, 470);
      const w = 150 + rnd() * 220;
      plats.push({ x: x + gap, y: ny, w });
      x = x + gap + w;
      y = ny;
    }
    const last = plats[plats.length - 1];
    if (!last) continue;
    last.w = Math.max(last.w, 260);
    if (!canReachPath(plats)) continue;

    const worldW = last.x + last.w + 40;
    const flagX = last.x + last.w - 60;
    const cpPi = Math.max(1, Math.floor(plats.length / 2));
    const cpPlat = plats[cpPi] ?? last;
    const cpX = cpPlat.x + cpPlat.w / 2;

    // Foes only on platforms that can be stood on, far from spawn.
    const foes: FoeSpawn[] = [];
    for (let i = 1; i < plats.length && foes.length < maxFoes; i += 1) {
      const p = plats[i];
      if (!p || p.x < 420) continue;
      if (rnd() < 0.5 + Math.min(levelNum * 0.003, 0.25)) {
        const type: FoeType = rnd() < bruteChance ? "brute" : "grunt";
        foes.push({ type, pi: i, x: p.x + 30 + rnd() * (p.w - 60) });
      }
    }
    if (foes.length < 2 && plats.length > 4) {
      const p2 = plats[2];
      const p4 = plats[4];
      if (p2) foes.push({ type: "grunt", pi: 2, x: p2.x + p2.w / 2 });
      if (p4) foes.push({ type: "grunt", pi: 4, x: p4.x + p4.w / 2 });
    }

    const hearts: HeartSpawn[] = [];
    for (let k = 0; k < heartCount; k += 1) {
      const i = 1 + Math.floor(rnd() * (plats.length - 2));
      const p = plats[i] ?? last;
      hearts.push({ pi: i, x: p.x + 24 + rnd() * (p.w - 48) });
    }
    return {
      def,
      w: worldW,
      plats,
      foes,
      hearts,
      cpX,
      cpY: cpPlat.y,
      cpPi,
      flagX,
      flagY: last.y,
      lastPi: plats.length - 1,
    };
  }
  // Ultra-safe fallback: one flat ground.
  const w = 2600;
  return {
    def,
    w,
    plats: [{ x: 0, y: 470, w: w - 40 }],
    foes: [
      { type: "grunt", pi: 0, x: 900 },
      { type: "grunt", pi: 0, x: 1600 },
    ],
    hearts: [{ pi: 0, x: 1200 }],
    cpX: 1300,
    cpY: 470,
    cpPi: 0,
    flagX: w - 120,
    flagY: 470,
    lastPi: 0,
  };
}

export interface Star {
  x: number;
  y: number;
  r: number;
  p: number;
}

/** Deterministic star field for the night sky. */
export function genStars(seed: number): Star[] {
  const rnd = mulberry32(seed ^ 0x51ab);
  const stars: Star[] = [];
  for (let i = 0; i < 70; i += 1) {
    stars.push({ x: rnd() * 3000, y: rnd() * 260, r: 0.6 + rnd() * 1.4, p: rnd() * 6 });
  }
  return stars;
}

/* -------------------------------- combat -------------------------------- */

export interface HackInput {
  l: boolean;
  r: boolean;
  j: boolean;
  a: boolean;
}

export const IDLE_INPUT: HackInput = { l: false, r: false, j: false, a: false };

export interface CheatState {
  god: boolean;
  onehit: boolean;
  speed: boolean;
  fly: boolean;
  freeze: boolean;
  slow: boolean;
}

export type CheatKey = keyof CheatState;

export type SimPhase = "menu" | "count" | "play" | "end";

export interface RacerState {
  slot: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  hp: number;
  run: number;
  onGround: boolean;
  pi: number;
  atkCd: number;
  atkT: number;
  combo: number;
  comboT: number;
  stun: number;
  invuln: number;
  hurtT: number;
  landT: number;
  airCd: number;
  jPrev: boolean;
  blocked: boolean;
  dead: boolean;
  deadT: number;
  cpSet: boolean;
  cp: { x: number; y: number } | null;
  kills: number;
  brain: "human" | "bot";
  botSpd: number;
}

export interface EnemyState {
  id: number;
  type: FoeType;
  pi: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  spd: number;
  dmg: number;
  face: number;
  dir: number;
  run: number;
  atkCd: number;
  atkT: number;
  hurtT: number;
  kb: number;
}

export interface HeartState {
  id: number;
  x: number;
  y: number;
  taken: boolean;
}

export type SimEventKind =
  | "jump"
  | "land"
  | "hit"
  | "die"
  | "hurt"
  | "dead"
  | "heal"
  | "cp"
  | "spawn"
  | "win";

export interface SimEvent {
  i: number;
  k: SimEventKind;
  x: number;
  y: number;
  n?: number;
  c?: string;
  slot?: number;
}

export interface HackSim {
  levelNum: number;
  def: HackLevelDef;
  level: BuiltLevel;
  phase: SimPhase;
  countT: number;
  winner: number;
  first: number;
  assign: [number, number];
  players: RacerState[];
  enemies: EnemyState[];
  hearts: HeartState[];
  score: number;
  ev: SimEvent[];
  nextEv: number;
  nextId: number;
  cheats: CheatState;
  input: HackInput;
  rnd: RandomFn;
  solo: boolean;
}

export interface CreateSimOptions {
  solo?: boolean;
  seed?: number;
  first?: 0 | 1;
  cheats?: Partial<CheatState>;
}

function makeRacer(slot: number, def: HackLevelDef, brain: "human" | "bot"): RacerState {
  return {
    slot,
    x: 64 + slot * 44,
    y: 470,
    vx: 0,
    vy: 0,
    face: 1,
    hp: PLAYER_HP,
    run: 0,
    onGround: true,
    pi: 0,
    atkCd: 0,
    atkT: 0,
    combo: 0,
    comboT: 0,
    stun: 0,
    invuln: 0,
    hurtT: 0,
    landT: 0,
    airCd: 0,
    jPrev: false,
    blocked: false,
    dead: false,
    deadT: 0,
    cpSet: false,
    cp: null,
    kills: 0,
    brain,
    botSpd: def.botSpd || 0.9,
  };
}

/**
 * Creates a fresh round: generated geometry, two racers (or one for the
 * headless proof), foes scaled by the level hp multiplier, hearts, and the
 * coin-toss that decides who runs first.
 */
export function createSim(def: HackLevelDef, options: CreateSimOptions = {}): HackSim {
  const rnd = mulberry32((options.seed ?? 0x9e3779b9) >>> 0);
  const level = genLevel(def);
  const solo = options.solo ?? false;
  const first = options.first ?? (rnd() < 0.5 ? 0 : 1);
  const players: RacerState[] = [makeRacer(0, def, "human")];
  if (!solo) players.push(makeRacer(1, def, "bot"));
  const enemies: EnemyState[] = level.foes.map((foe, index) => {
    const spec = SPEC[foe.type];
    const plat = level.plats[foe.pi];
    const hp = Math.max(1, Math.round(spec.hp * (def.hpMul || 1)));
    return {
      id: index + 1,
      type: foe.type,
      pi: foe.pi,
      x: foe.x,
      y: plat ? plat.y : 470,
      hp,
      maxHp: hp,
      spd: spec.spd,
      dmg: spec.dmg,
      face: -1,
      dir: rnd() < 0.5 ? -1 : 1,
      run: 0,
      atkCd: 0.6,
      atkT: 0,
      hurtT: 0,
      kb: 0,
    };
  });
  return {
    levelNum: def.id,
    def,
    level,
    phase: "menu",
    countT: 0,
    winner: -1,
    first,
    assign: [0, 1],
    players,
    enemies,
    hearts: level.hearts.map((heart, index) => ({
      id: index + 1,
      x: heart.x,
      y: level.plats[heart.pi]?.y ?? 470,
      taken: false,
    })),
    score: 0,
    ev: [],
    nextEv: 1,
    nextId: level.foes.length + 1,
    cheats: {
      god: options.cheats?.god ?? false,
      onehit: options.cheats?.onehit ?? false,
      speed: options.cheats?.speed ?? false,
      fly: options.cheats?.fly ?? false,
      freeze: options.cheats?.freeze ?? false,
      slow: options.cheats?.slow ?? false,
    },
    input: { ...IDLE_INPUT },
    rnd,
    solo,
  };
}

/** Leaves the menu and starts the 1.6s countdown. */
export function beginRound(sim: HackSim): void {
  if (sim.phase !== "menu") return;
  sim.phase = "count";
  sim.countT = COUNT_T;
}

function pushEvent(sim: HackSim, k: SimEventKind, x: number, y: number, extra: Partial<SimEvent> = {}): void {
  sim.ev.push({ i: sim.nextEv++, k, x: Math.round(x), y: Math.round(y), ...extra });
  if (sim.ev.length > 40) sim.ev.splice(0, sim.ev.length - 40);
}

function respawn(sim: HackSim, p: RacerState): void {
  p.dead = false;
  p.hp = PLAYER_HP;
  p.vy = 0;
  p.stun = 0;
  p.invuln = 1.5;
  p.x = p.cp ? p.cp.x : 64 + p.slot * 44;
  p.y = p.cp ? p.cp.y : 470;
  p.pi = p.cp ? sim.level.cpPi : 0;
  pushEvent(sim, "spawn", p.x, p.y, { slot: p.slot });
}

function damageRacer(sim: HackSim, p: RacerState, damage: number): void {
  if (p.dead || p.invuln > 0) return;
  if (p.slot === 0 && sim.cheats.god) return;
  p.hp -= damage;
  p.hurtT = 0.15;
  p.invuln = 0.6;
  pushEvent(sim, "hurt", p.x, p.y - 40, { slot: p.slot });
  if (p.hp <= 0) {
    p.hp = 0;
    p.dead = true;
    p.deadT = 1.2;
    pushEvent(sim, "dead", p.x, p.y - 20, { slot: p.slot });
  }
}

function doSwing(sim: HackSim, p: RacerState): void {
  p.atkCd = SWING.cd;
  p.atkT = SWING.t;
  let hit = false;
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    const dx = (e.x - p.x) * p.face;
    if (dx > -8 && dx < SWING.range && Math.abs(e.y - p.y) < 62) {
      const dmg = p.slot === 0 && sim.cheats.onehit ? 9999 : Math.round(SWING.dmg * comboMul(p.combo));
      e.hp -= dmg;
      e.hurtT = 0.12;
      e.kb = p.face * 170;
      hit = true;
      pushEvent(sim, "hit", e.x, e.y - 30, { n: dmg });
      if (e.hp <= 0) {
        p.kills += 1;
        sim.score += 10;
        pushEvent(sim, "die", e.x, e.y - 20, { c: SPEC[e.type].color });
        if (sim.rnd() < 0.3) {
          sim.hearts.push({ id: sim.nextId++, x: e.x, y: e.y, taken: false });
        }
      }
    }
  }
  if (hit) {
    p.combo = Math.min(12, p.combo + 1);
    p.comboT = 1.5;
  }
}

/** Ends the round when a racer reaches the flag. */
export function winRound(sim: HackSim, slot: number): void {
  if (sim.phase !== "play") return;
  const racer = sim.players.find((p) => p.slot === slot);
  sim.winner = slot;
  sim.phase = "end";
  sim.score += 100 + Math.ceil(racer?.hp ?? 0);
  pushEvent(sim, "win", sim.level.flagX, sim.level.flagY - 50, { slot });
}

function stepRacer(sim: HackSim, p: RacerState, inp: HackInput, dt: number): void {
  const level = sim.level;
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.landT = Math.max(0, p.landT - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.stun = Math.max(0, p.stun - dt);
  p.atkCd = Math.max(0, p.atkCd - dt);
  p.atkT = Math.max(0, p.atkT - dt);
  p.airCd = Math.max(0, p.airCd - dt);
  p.comboT -= dt;
  if (p.comboT <= 0) p.combo = 0;
  if (p.dead) {
    p.deadT -= dt;
    if (p.deadT <= 0) respawn(sim, p);
    return;
  }

  const mine = p.slot === 0;
  const spd = SPD * (p.brain === "bot" ? p.botSpd : 1) * (mine && sim.cheats.speed ? 1.5 : 1);
  const dir = p.stun > 0 ? 0 : (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
  p.vx = dir * spd;
  if (dir !== 0) p.face = dir;
  if (p.onGround && Math.abs(p.vx) > 10) p.run += Math.abs(p.vx) * dt * 0.055;

  const fly = mine && sim.cheats.fly;
  const wantJ = inp.j && p.stun <= 0 && (p.onGround ? !p.jPrev : fly && p.airCd <= 0);
  if (wantJ) {
    p.vy = -JUMP;
    p.onGround = false;
    p.airCd = 0.2;
    pushEvent(sim, "jump", p.x, p.y, { slot: p.slot });
  }
  p.jPrev = inp.j;
  if (inp.a && p.atkCd <= 0 && p.stun <= 0) doSwing(sim, p);

  const prevX = p.x;
  const prevY = p.y;
  p.x = clamp(p.x + p.vx * dt, 10, level.w - 10);
  p.blocked = false;
  // Side walls of platforms (stairs up / pit edges).
  for (const pl of level.plats) {
    if (p.y > pl.y + 4 && p.y < pl.y + 72) {
      if (prevX + 8 <= pl.x && p.x + 8 > pl.x) {
        p.x = pl.x - 8;
        p.blocked = true;
      }
      if (prevX - 8 >= pl.x + pl.w && p.x - 8 < pl.x + pl.w) {
        p.x = pl.x + pl.w + 8;
        p.blocked = true;
      }
    }
  }
  p.vy = Math.min(1500, p.vy + G * dt);
  p.y += p.vy * dt;
  const wasGround = p.onGround;
  p.onGround = false;
  if (p.vy >= 0) {
    let bestPl: Platform | null = null;
    let bestI = -1;
    for (let i = 0; i < level.plats.length; i += 1) {
      const pl = level.plats[i];
      if (!pl) continue;
      if (p.x >= pl.x - 6 && p.x <= pl.x + pl.w + 6 && prevY <= pl.y + 1 && p.y >= pl.y) {
        if (!bestPl || pl.y < bestPl.y) {
          bestPl = pl;
          bestI = i;
        }
      }
    }
    if (bestPl) {
      if (!wasGround) {
        p.landT = 0.12;
        pushEvent(sim, "land", p.x, bestPl.y, { slot: p.slot });
      }
      p.y = bestPl.y;
      p.vy = 0;
      p.onGround = true;
      p.pi = bestI;
    }
  }
  // Pit.
  if (p.y > KILL_Y) {
    damageRacer(sim, p, 25);
    if (!p.dead) {
      p.x = p.cp ? p.cp.x : 64 + p.slot * 44;
      p.y = p.cp ? p.cp.y : 470;
      p.vy = 0;
      p.invuln = 1;
      p.pi = p.cp ? level.cpPi : 0;
      pushEvent(sim, "spawn", p.x, p.y, { slot: p.slot });
    }
  }
  // Checkpoint.
  if (!p.cpSet && Math.abs(p.x - level.cpX) < 22 && Math.abs(p.y - level.cpY) < 40) {
    p.cpSet = true;
    p.cp = { x: level.cpX, y: level.cpY };
    pushEvent(sim, "cp", level.cpX, level.cpY, { slot: p.slot });
  }
  // Hearts.
  for (const heart of sim.hearts) {
    if (!heart.taken && Math.abs(p.x - heart.x) < 26 && Math.abs(p.y - heart.y) < 54) {
      heart.taken = true;
      p.hp = Math.min(PLAYER_HP, p.hp + 25);
      pushEvent(sim, "heal", heart.x, heart.y, { slot: p.slot });
    }
  }
  // Finish!
  if (p.onGround && p.pi === level.lastPi && p.x >= level.flagX - 6) winRound(sim, p.slot);
}

function stepEnemy(sim: HackSim, e: EnemyState, dt: number): void {
  e.atkCd = Math.max(0, e.atkCd - dt);
  e.atkT = Math.max(0, e.atkT - dt);
  e.hurtT = Math.max(0, e.hurtT - dt);
  e.x += e.kb * dt;
  e.kb -= e.kb * Math.min(1, 8 * dt);
  if (sim.cheats.freeze) return;
  const plat = sim.level.plats[e.pi];
  if (!plat) return;
  const lo = plat.x + 12;
  const hi = plat.x + plat.w - 12;
  let tgt: RacerState | null = null;
  let bestDist = 1e9;
  for (const p of sim.players) {
    if (p.dead) continue;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d < bestDist) {
      bestDist = d;
      tgt = p;
    }
  }
  if (tgt && bestDist < 240 && Math.abs(tgt.y - e.y) < 80) {
    const dir = Math.sign(tgt.x - e.x) || 1;
    e.face = dir;
    e.x += dir * e.spd * dt;
    e.run += e.spd * dt * 0.05;
    if (Math.abs(tgt.x - e.x) < 26 && Math.abs(tgt.y - e.y) < 46 && e.atkCd <= 0) {
      e.atkCd = 0.9;
      e.atkT = 0.2;
      damageRacer(sim, tgt, e.dmg);
    }
  } else {
    e.x += e.dir * e.spd * 0.5 * dt;
    e.run += e.spd * 0.5 * dt * 0.05;
    if (e.x < lo) {
      e.x = lo;
      e.dir = 1;
    }
    if (e.x > hi) {
      e.x = hi;
      e.dir = -1;
    }
    e.face = e.dir;
  }
  e.x = clamp(e.x, lo, hi);
}

/**
 * Bot controller, ported from the legacy `botInput`: jumps only when needed
 * and brakes in the air so it does not overshoot platforms.
 */
export function botInput(sim: HackSim, p: RacerState): HackInput {
  const inp: HackInput = { l: false, r: true, j: false, a: false };
  if (p.dead || p.stun > 0) return { l: false, r: false, j: false, a: false };
  const level = sim.level;
  const n = level.plats.length;
  if (p.onGround && p.pi < n - 1) {
    const pl = level.plats[p.pi];
    const nx = level.plats[p.pi + 1];
    if (pl && nx) {
      const gap = nx.x - (pl.x + pl.w);
      const rise = pl.y - nx.y;
      const walk = p.botSpd * SPD * Math.sqrt((2 * Math.max(0, -rise)) / G);
      if ((rise > 4 || gap > walk - 8) && p.x > pl.x + pl.w - 14) inp.j = true;
      if (p.blocked) inp.j = true;
    }
  }
  const next = level.plats[p.pi + 1];
  if (!p.onGround && p.pi < n - 1 && next && p.x >= next.x + 10) inp.r = false;
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    const dx = (e.x - p.x) * p.face;
    if (dx > -6 && dx < 85 && Math.abs(e.y - p.y) < 60) {
      inp.a = true;
      break;
    }
  }
  return inp;
}

/** Advances the world one frame: countdown, racers, enemies and cleanup. */
export function stepSim(sim: HackSim, dt: number): void {
  if (sim.phase === "count") {
    sim.countT -= dt;
    if (sim.countT <= 0) {
      sim.phase = "play";
      const loser = sim.players.find((p) => p.slot === 1 - sim.first);
      if (loser) loser.stun = START_STUN; // coin-toss loser waits 1.1s
    }
    return;
  }
  if (sim.phase !== "play") return;
  const slow = sim.cheats.slow ? 0.45 : 1;
  for (const p of sim.players) {
    const inp = p.brain === "bot" ? botInput(sim, p) : sim.input;
    stepRacer(sim, p, inp, p.brain === "bot" ? dt * slow : dt);
    if (sim.phase !== "play") break;
  }
  if (sim.phase === "play") {
    for (const e of sim.enemies) if (e.hp > 0) stepEnemy(sim, e, dt * slow);
    sim.enemies = sim.enemies.filter((e) => e.hp > 0);
  }
}

/* ------------------------------ validation ------------------------------ */

const LEVEL_RANGES: ReadonlyArray<readonly [keyof HackLevelDef, number, number]> = [
  ["target", 1200, 4200],
  ["maxFoes", 2, 14],
  ["bruteChance", 0, 0.85],
  ["hpMul", 0.5, 8],
  ["hearts", 1, 5],
  ["gapMax", 60, 140],
  ["riseMax", 60, 120],
  ["botSpd", 0.7, 1.5],
];

/** Structural and geometric problems with a level definition (empty = valid). */
export function levelProblems(def: HackLevelDef): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(def.id) || def.id < 1) problems.push("Level id must be a positive integer.");
  if (!def.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(def.seed) || def.seed < 0) problems.push(`Invalid seed ${def.seed}.`);
  for (const [key, min, max] of LEVEL_RANGES) {
    const value = def[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
      problems.push(`${key} ${String(value)} is out of range (${min}-${max}).`);
    }
  }
  const built = genLevel(def);
  if (built.plats.length < 2) problems.push("Level has fewer than two platforms.");
  let previousEnd = -1;
  for (const [index, plat] of built.plats.entries()) {
    if (!Number.isFinite(plat.x) || !Number.isFinite(plat.y) || !Number.isFinite(plat.w) || plat.w <= 0) {
      problems.push(`Platform ${index} is invalid.`);
      continue;
    }
    if (plat.x < previousEnd - 1) problems.push(`Platform ${index} overlaps the previous one.`);
    if (plat.y < 280 || plat.y > 470) problems.push(`Platform ${index} y ${plat.y} is outside the world band.`);
    previousEnd = plat.x + plat.w;
  }
  if (!canReachPath(built.plats)) problems.push("Platform chain is not reachable with the jump envelope.");
  if (built.cpPi < 0 || built.cpPi >= built.plats.length) problems.push(`Checkpoint platform ${built.cpPi} is out of range.`);
  if (built.lastPi !== built.plats.length - 1) problems.push("Finish platform is not the last platform.");
  const last = built.plats[built.lastPi];
  if (last && (built.flagX < last.x || built.flagX > last.x + last.w)) problems.push("Finish flag is outside the last platform.");
  for (const foe of built.foes) {
    if (foe.pi < 0 || foe.pi >= built.plats.length) problems.push(`Foe platform ${foe.pi} is out of range.`);
  }
  for (const heart of built.hearts) {
    if (heart.pi < 0 || heart.pi >= built.plats.length) problems.push(`Heart platform ${heart.pi} is out of range.`);
  }
  return problems;
}

export interface AutoRunResult {
  won: boolean;
  time: number;
  x: number;
  hp: number;
}

/**
 * Deterministic headless run of the level with the bot brain steering the
 * player and god mode on (so the proof is about traversal, not combat luck).
 * Fixed 60 Hz steps, seeded RNG.
 */
export function autoRun(def: HackLevelDef, maxSeconds = 240): AutoRunResult {
  const sim = createSim(def, {
    solo: true,
    seed: (0x51c0ffee ^ (def.id * 2654435761)) >>> 0,
    first: 0,
    cheats: { god: true },
  });
  const racer = sim.players[0];
  if (racer) racer.brain = "bot";
  beginRound(sim);
  const dt = 1 / 60;
  let elapsed = 0;
  while (sim.phase !== "end" && elapsed < maxSeconds) {
    stepSim(sim, dt);
    elapsed += dt;
  }
  return {
    won: sim.phase === "end" && sim.winner === 0,
    time: elapsed,
    x: sim.players[0]?.x ?? 0,
    hp: sim.players[0]?.hp ?? 0,
  };
}

const solvableCache = new Map<string, boolean>();

/**
 * A level is solvable when it is structurally valid and the deterministic bot
 * run reaches the flag. Generated levels 101+ are checked the same way.
 */
export function isLevelSolvable(def: HackLevelDef): boolean {
  if (levelProblems(def).length > 0) return false;
  const key = JSON.stringify(def);
  const cached = solvableCache.get(key);
  if (cached !== undefined) return cached;
  const result = autoRun(def).won;
  solvableCache.set(key, result);
  return result;
}

/* ------------------------------- cheats --------------------------------- */

/** Full HP for the player (cheat action). */
export function cheatHeal(sim: HackSim): void {
  const me = sim.players[0];
  if (!me) return;
  me.hp = PLAYER_HP;
  pushEvent(sim, "heal", me.x, me.y, { slot: me.slot });
}

/** Kills every foe on the field and awards their score (cheat action). */
export function cheatKillAll(sim: HackSim): number {
  const me = sim.players[0];
  let killed = 0;
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    e.hp = 0;
    killed += 1;
    if (me) me.kills += 1;
    sim.score += 10;
    pushEvent(sim, "die", e.x, e.y - 20, { c: SPEC[e.type].color });
  }
  sim.enemies = [];
  return killed;
}

/** Instantly wins the current round (cheat action). */
export function cheatSkip(sim: HackSim): boolean {
  if (sim.phase !== "play") return false;
  winRound(sim, 0);
  return true;
}

/** Contextual hint line for the current race. */
export function hintLine(sim: HackSim): string {
  const me = sim.players[0];
  if (sim.phase === "menu") return `Level ${sim.levelNum}: ${sim.def.name} - tekan Enter / Mulai untuk bertarung.`;
  if (sim.phase === "count") return "Bersiap... yang kalah undian koin diam 1,1 detik.";
  if (sim.phase === "end") return sim.winner === 0 ? "Kamu mencapai bendera! Lanjut level berikutnya." : "Bot sampai duluan. Coba lagi!";
  if (!me) return "Capai bendera sebelum bot.";
  if (me.dead) return "Kamu tumbang - respawn sebentar lagi.";
  if (me.hp < 40) return "HP rendah! Cari hati merah atau hindari musuh.";
  const foe = sim.enemies.find((e) => Math.abs(e.x - me.x) < 140 && Math.abs(e.y - me.y) < 90);
  if (foe) return "Musuh dekat: tahan serang untuk combo damage lebih besar.";
  return "Lari ke kanan, lompati jurang, capai bendera.";
}
