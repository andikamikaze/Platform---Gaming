/*
 * Pure Stickman Hack Slash rules, platforming physics, boss combat and level
 * generation. No Phaser, no DOM: shared by the play session, the Phaser scene,
 * the campaign validator and the unit tests.
 *
 * A level is a side-scrolling route built deterministically from a seed:
 * a chain of platforms (all reachable by the jump envelope), patrolling
 * grunts/brutes, healing hearts, a checkpoint, and a boss arena on the last
 * platform. The player crosses the route and defeats the AI boss with three
 * lives.
 */

/* ------------------------------- constants ------------------------------- */

export const G = 2200; // gravity px/s^2
export const JUMP = 820; // jump velocity (apex ~152px)
export const SPD = 260; // player run speed
export const WORLD_H = 560; // logical world height
export const KILL_Y = 640; // below this = pit penalty
export const PLAYER_HP = 100;
export const SWING = { dmg: 12, cd: 0.32, t: 0.18, range: 80 } as const;
export const COUNT_T = 1.6;
export const MAX_LIVES = 3;
/** Dash: quick dodge burst with brief invulnerability. */
export const DASH = { spd: 640, t: 0.16, cd: 1.1 } as const;
/** Whirlwind special, powered by the SP meter. */
export const SPECIAL = { cost: 50, dmg: 2.2, radius: 130, t: 0.4, gain: 10, max: 100 } as const;
/** Focus heal: hold to trade SP for HP. */
export const FOCUS = { cost: 33, heal: 25, t: 0.8 } as const;
/** Spell costs, damage and shapes. The neutral cast is the whirlwind. */
export const SPELLS = {
  spirit: { cost: 33, dmg: 26, speed: 520 },
  dive: { cost: 40, dmg: 40, radius: 140 },
  wraiths: { cost: 40, dmg: 34, reach: 170, width: 96 },
} as const;
/** Pogo: a downward slash that bounces off what it hits. */
export const POGO = { dmg: 0.8, bounce: -560, range: 96 } as const;
/** Charged Nail Art: hold attack, release to strike. */
export const CHARGE = { t: 0.5 } as const;
/** Crystal Heart super dash: hold dash in the air to launch forward. */
export const SUPER = { hold: 0.3, spd: 900, t: 0.4, cd: 1.5 } as const;
/** Minimum width of the boss arena carved out of the last platform. */
export const BOSS_ARENA_MIN = 560;
/** How far into the arena the player must go before the boss wakes. */
export const BOSS_ACTIVATE = 90;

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

/* ---------------------------------- boss ---------------------------------- */

export type BossType = "gruntKing" | "bruteWarden" | "shadowKnight";

export interface BossSpec {
  name: string;
  /** Flavour title shown under the boss name. */
  title: string;
  /** Base HP before the level hp multiplier. */
  hp: number;
  /** Speed multiplier for walking, dashing and leaps. */
  spd: number;
  /** Contact/attack damage. */
  dmg: number;
  /** Stickman draw scale. */
  scale: number;
}

export const BOSS_SPEC: Record<BossType, BossSpec> = {
  gruntKing: { name: "Grunt King", title: "Raja Reruntuhan", hp: 220, spd: 1.05, dmg: 14, scale: 1.55 },
  bruteWarden: { name: "Brute Warden", title: "Penjaga Gerbang", hp: 340, spd: 0.7, dmg: 20, scale: 1.9 },
  shadowKnight: { name: "Shadow Knight", title: "Bayangan Abyss", hp: 260, spd: 0.9, dmg: 16, scale: 1.7 },
};

const BOSS_TYPES: readonly BossType[] = ["gruntKing", "bruteWarden", "shadowKnight"];

/** Deterministic boss type for a level definition. */
export function bossTypeFor(def: HackLevelDef): BossType {
  const roll = mulberry32(((def.seed | 0) ^ (Math.max(1, def.id) * 0x9e3779b9)) >>> 0)();
  const brute = clamp(def.bruteChance || 0, 0, 0.85);
  if (roll < 0.34) return "gruntKing";
  if (roll < 0.68 + brute * 0.15) return "bruteWarden";
  return "shadowKnight";
}

export type BossAction =
  | "idle"
  | "telegraph"
  | "dash"
  | "leap"
  | "slam"
  | "volley"
  | "summon"
  | "blink"
  | "rain"
  | "spin"
  | "stagger";

export interface BossState {
  type: BossType;
  name: string;
  /** Mini-boss levels (every 10th) get a stronger, crowned version. */
  elite: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  action: BossAction;
  /** Action chosen by the telegraph and executed when it expires. */
  next: BossAction;
  /** Seconds left in the current action. */
  t: number;
  /** Idle cooldown before the next telegraph. */
  cd: number;
  /** Cooldown before the next arena hazard (phase 3). */
  hazardCd: number;
  dashDir: number;
  atkT: number;
  hurtT: number;
  onGround: boolean;
  run: number;
  /** Spawn position, restored when the player respawns. */
  homeX: number;
}

export interface ShotState {
  id: number;
  /** 0 = player spell, 1 = boss attack. */
  owner: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  dmg: number;
}

export interface WaveState {
  id: number;
  x: number;
  y: number;
  dir: number;
  t: number;
  dmg: number;
  hit: boolean;
}

/** Arena hazard: floor spikes with a short telegraph, then a damage window. */
export interface HazardState {
  x: number;
  y: number;
  t: number;
  /** Seconds before it becomes dangerous. */
  warn: number;
  /** Seconds it stays dangerous after the warning. */
  life: number;
  hit: boolean;
}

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

/** Deterministic arena dressing for a level. */
export type ArenaLayout = "open" | "tiers" | "pillar" | "ledge";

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
  lastPi: number;
  /** Boss arena carved out of the last platform. */
  arenaX: number;
  arenaW: number;
  arenaLayout: ArenaLayout;
  bossX: number;
  bossY: number;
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
 * Builds the level geometry for a campaign entry. The route is ported 1:1
 * from the legacy `genLevel` (seeded RNG, six deterministic attempts, flat
 * fallback); the last platform is widened into the boss arena.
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
    last.w = Math.max(last.w, BOSS_ARENA_MIN);
    if (!canReachPath(plats)) continue;

    const worldW = last.x + last.w + 40;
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

    // Arena dressing: floating platforms above the floor, one variant per
    // level. The floor stays at lastPi; extras are appended after it.
    const floorPi = plats.length - 1;
    const layoutRoll = rnd();
    const arenaLayout: ArenaLayout =
      layoutRoll < 0.4 ? "open" : layoutRoll < 0.65 ? "tiers" : layoutRoll < 0.85 ? "pillar" : "ledge";
    const above = (rise: number): number => Math.max(150, last.y - rise);
    if (arenaLayout === "tiers") {
      plats.push({ x: last.x + Math.round(last.w * 0.2), y: above(110), w: 150 });
      plats.push({ x: last.x + Math.round(last.w * 0.58), y: above(185), w: 140 });
    } else if (arenaLayout === "pillar") {
      plats.push({ x: last.x + Math.round(last.w / 2) - 70, y: above(90), w: 140 });
    } else if (arenaLayout === "ledge") {
      plats.push({ x: last.x + 50, y: above(145), w: 180 });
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
      lastPi: floorPi,
      arenaLayout,
      arenaX: last.x,
      arenaW: last.w,
      bossX: last.x + last.w - 140,
      bossY: last.y,
    };
  }
  // Ultra-safe fallback: one flat ground with the boss at the far end.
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
    lastPi: 0,
    arenaLayout: "open",
    arenaX: 900,
    arenaW: w - 940,
    bossX: w - 160,
    bossY: 470,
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
  /** Dash / dodge. */
  d: boolean;
  /** Whirlwind special. */
  s: boolean;
  /** Down: aims the sword at the floor for a pogo bounce. */
  dn: boolean;
  /** Up: aims the sword at the ceiling. */
  up: boolean;
  /** Focus heal (hold). */
  f: boolean;
}

export const IDLE_INPUT: HackInput = {
  l: false,
  r: false,
  j: false,
  a: false,
  d: false,
  s: false,
  dn: false,
  up: false,
  f: false,
};

export interface CheatState {
  god: boolean;
  onehit: boolean;
  speed: boolean;
  fly: boolean;
  freeze: boolean;
  slow: boolean;
  /** Ignores the campaign milestones and allows every ability. */
  unlockAll: boolean;
}

export type CheatKey = keyof CheatState;

/** Abilities unlocked as the campaign progresses. */
export interface AbilitySet {
  dash: boolean;
  doubleJump: boolean;
  wallJump: boolean;
  spirit: boolean;
  dive: boolean;
  wraiths: boolean;
  whirlwind: boolean;
  nailArt: boolean;
}

export const ALL_ABILITIES: AbilitySet = {
  dash: true,
  doubleJump: true,
  wallJump: true,
  spirit: true,
  dive: true,
  wraiths: true,
  whirlwind: true,
  nailArt: true,
};

/** Milestones shown in the result dialog and the help book. */
export const ABILITY_UNLOCKS: ReadonlyArray<{ level: number; id: keyof AbilitySet; label: string }> = [
  { level: 10, id: "dash", label: "Dash (Mothwing Cloak)" },
  { level: 20, id: "doubleJump", label: "Lompat Ganda (Monarch Wings)" },
  { level: 30, id: "wallJump", label: "Wall Cling (Mantis Claw)" },
  { level: 40, id: "spirit", label: "Vengeful Spirit" },
  { level: 50, id: "dive", label: "Desolate Dive" },
  { level: 60, id: "wraiths", label: "Howling Wraiths" },
  { level: 70, id: "whirlwind", label: "Cyclone / Whirlwind" },
  { level: 80, id: "nailArt", label: "Nail Art" },
];

/** Ability set available on a 1-based campaign level (everything past 100). */
export function abilitiesFor(level: number): AbilitySet {
  const n = Math.max(1, Math.floor(level) || 1);
  if (n >= 100) return { ...ALL_ABILITIES };
  return {
    dash: n >= 10,
    doubleJump: n >= 20,
    wallJump: n >= 30,
    spirit: n >= 40,
    dive: n >= 50,
    wraiths: n >= 60,
    whirlwind: n >= 70,
    nailArt: n >= 80,
  };
}

/** Recomputes the ability set after the unlock-all cheat toggles. */
export function syncAbilities(sim: HackSim): void {
  sim.abilities = sim.cheats.unlockAll ? { ...ALL_ABILITIES } : abilitiesFor(sim.levelNum);
  const me = sim.players[0];
  if (me) refreshAirJumps(sim, me);
}

/** Bonuses granted by the equipped charms (resolved by the charm store). */
export interface CharmMods {
  /** Extra max HP on top of PLAYER_HP. */
  maxHp: number;
  /** Sword damage multiplier. */
  dmgMul: number;
  /** Dash cooldown multiplier (lower = faster). */
  dashCdMul: number;
  /** SP gain multiplier. */
  spGainMul: number;
  /** Extra air jumps. */
  airJumps: number;
  /** HP recovered per hit on a minion or boss. */
  lifesteal: number;
  /** Extra HP per focus heal. */
  focusHeal: number;
  /** Damage-taken multiplier. */
  damageTakenMul: number;
}

export const NO_CHARMS: CharmMods = {
  maxHp: 0,
  dmgMul: 1,
  dashCdMul: 1,
  spGainMul: 1,
  airJumps: 0,
  lifesteal: 0,
  focusHeal: 0,
  damageTakenMul: 1,
};

/** Attack profile granted by the equipped crest (Silksong-style stance). */
export interface CrestMods {
  /** Swing cooldown multiplier. */
  cdMul: number;
  /** Sword range multiplier. */
  rangeMul: number;
  /** Sword damage multiplier. */
  dmgMul: number;
}

export const NO_CREST: CrestMods = { cdMul: 1, rangeMul: 1, dmgMul: 1 };

/** Current swing profile: cooldown, reach and damage multiplier. */
function melee(sim: HackSim): { cd: number; range: number; mul: number } {
  return {
    cd: SWING.cd * sim.crest.cdMul,
    range: SWING.range * sim.crest.rangeMul,
    mul: sim.charms.dmgMul * sim.crest.dmgMul,
  };
}

export type SimPhase = "menu" | "count" | "play" | "end";

export interface RacerState {
  slot: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  hp: number;
  maxHp: number;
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
  /** Dash cooldown and active timer. */
  dashCd: number;
  dashT: number;
  dashDir: number;
  /** Air jumps left before touching the ground again. */
  airJumps: number;
  /** Special meter (0..SPECIAL.max) and active whirlwind timer. */
  sp: number;
  spT: number;
  /** Downward-slash animation timer (pogo). */
  downT: number;
  /** Upward-slash animation timer.
   */
  upT: number;
  /** Side of the wall touched last frame: -1 left, 0 none, 1 right. */
  wallDir: number;
  /** Time left of the post-wall-jump push away from the wall. */
  wallJumpT: number;
  /** Time spent running in one direction (sprint ramp). */
  runT: number;
  /** Focus heal charge and whether the player is focusing right now. */
  focusT: number;
  focusing: boolean;
  /** Desolate Dive: slamming down until landing. */
  dive: boolean;
  diveT: number;
  /** Attack hold timer for the charged Nail Art. */
  chargeT: number;
  /** Dash hold timer (super dash) and its active window. */
  dashHold: number;
  superT: number;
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
  | "win"
  | "boss"
  | "phase"
  | "dash"
  | "special"
  | "focus"
  | "art";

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
  /** -1 while running, 0 when the player wins, 1 when the player is beaten. */
  winner: number;
  players: RacerState[];
  boss: BossState;
  /** True while the player is inside the boss arena. */
  bossActive: boolean;
  shots: ShotState[];
  waves: WaveState[];
  hazards: HazardState[];
  enemies: EnemyState[];
  hearts: HeartState[];
  lives: number;
  score: number;
  ev: SimEvent[];
  nextEv: number;
  nextId: number;
  cheats: CheatState;
  charms: CharmMods;
  crest: CrestMods;
  abilities: AbilitySet;
  input: HackInput;
  rnd: RandomFn;
}

export interface CreateSimOptions {
  seed?: number;
  cheats?: Partial<CheatState>;
  charms?: Partial<CharmMods>;
  crest?: Partial<CrestMods>;
}

function makeRacer(slot: number, maxHp: number, airJumps: number): RacerState {
  return {
    slot,
    x: 64 + slot * 44,
    y: 470,
    vx: 0,
    vy: 0,
    face: 1,
    hp: maxHp,
    maxHp,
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
    dashCd: 0,
    dashT: 0,
    dashDir: 1,
    airJumps,
    sp: 0,
    spT: 0,
    downT: 0,
    upT: 0,
    wallDir: 0,
    wallJumpT: 0,
    runT: 0,
    focusT: 0,
    focusing: false,
    dive: false,
    diveT: 0,
    chargeT: 0,
    dashHold: 0,
    superT: 0,
  };
}

function makeEnemy(id: number, type: FoeType, pi: number, x: number, y: number, hpMul: number, dir: number): EnemyState {
  const spec = SPEC[type];
  const hp = Math.max(1, Math.round(spec.hp * (hpMul || 1)));
  return {
    id,
    type,
    pi,
    x,
    y,
    hp,
    maxHp: hp,
    spd: spec.spd,
    dmg: spec.dmg,
    face: -1,
    dir,
    run: 0,
    atkCd: 0.6,
    atkT: 0,
    hurtT: 0,
    kb: 0,
  };
}

/**
 * Creates a fresh round: generated route, the player, the boss waiting in its
 * arena, foes scaled by the level hp multiplier, hearts and three lives.
 */
export function createSim(def: HackLevelDef, options: CreateSimOptions = {}): HackSim {
  const rnd = mulberry32((options.seed ?? 0x9e3779b9) >>> 0);
  const level = genLevel(def);
  const charms: CharmMods = { ...NO_CHARMS, ...options.charms };
  const crest: CrestMods = { ...NO_CREST, ...options.crest };
  const abilities = options.cheats?.unlockAll ? { ...ALL_ABILITIES } : abilitiesFor(def.id);
  const maxHp = PLAYER_HP + Math.max(0, charms.maxHp);
  const players: RacerState[] = [
    makeRacer(0, maxHp, (abilities.doubleJump ? 1 : 0) + Math.max(0, Math.round(charms.airJumps))),
  ];
  const enemies: EnemyState[] = level.foes.map((foe, index) => {
    const plat = level.plats[foe.pi];
    return makeEnemy(index + 1, foe.type, foe.pi, foe.x, plat ? plat.y : 470, def.hpMul || 1, rnd() < 0.5 ? -1 : 1);
  });
  const type = bossTypeFor(def);
  const spec = BOSS_SPEC[type];
  // Every tenth level is a mini-boss: tougher, crowned version.
  const elite = def.id % 10 === 0;
  const bossHp = Math.max(40, Math.round(spec.hp * (def.hpMul || 1) * (elite ? 1.35 : 1)));
  const boss: BossState = {
    type,
    name: elite ? `Elite ${spec.name}` : spec.name,
    elite,
    x: level.bossX,
    y: level.bossY,
    vx: 0,
    vy: 0,
    face: -1,
    hp: bossHp,
    maxHp: bossHp,
    phase: 1,
    action: "idle",
    next: "dash",
    t: 0,
    cd: 1.2,
    hazardCd: 4,
    dashDir: -1,
    atkT: 0,
    hurtT: 0,
    onGround: true,
    run: 0,
    homeX: level.bossX,
  };
  return {
    levelNum: def.id,
    def,
    level,
    phase: "menu",
    countT: 0,
    winner: -1,
    players,
    boss,
    bossActive: false,
    shots: [],
    waves: [],
    hazards: [],
    enemies,
    hearts: level.hearts.map((heart, index) => ({
      id: index + 1,
      x: heart.x,
      y: level.plats[heart.pi]?.y ?? 470,
      taken: false,
    })),
    lives: MAX_LIVES,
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
      unlockAll: options.cheats?.unlockAll ?? false,
    },
    charms,
    crest,
    abilities,
    input: { ...IDLE_INPUT },
    rnd,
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
  p.hp = p.maxHp;
  p.vy = 0;
  p.stun = 0;
  p.invuln = 1.5;
  p.dashT = 0;
  p.dashCd = 0;
  p.spT = 0;
  p.dive = false;
  p.diveT = 0;
  p.chargeT = 0;
  p.dashHold = 0;
  p.superT = 0;
  refreshAirJumps(sim, p);
  p.x = p.cp ? p.cp.x : 64 + p.slot * 44;
  p.y = p.cp ? p.cp.y : 470;
  p.pi = p.cp ? sim.level.cpPi : 0;
  // The boss keeps the damage it already took, but the arena resets so the
  // player can walk back in.
  sim.bossActive = false;
  sim.boss.action = "idle";
  sim.boss.next = "dash";
  sim.boss.t = 0;
  sim.boss.cd = 1.2;
  sim.boss.x = sim.boss.homeX;
  sim.boss.y = sim.level.bossY;
  sim.boss.vx = 0;
  sim.boss.vy = 0;
  sim.shots = [];
  sim.waves = [];
  sim.hazards = [];
  pushEvent(sim, "spawn", p.x, p.y, { slot: p.slot });
}

/** Refills air jumps from the unlocked double jump plus the wing charm. */
function refreshAirJumps(sim: HackSim, p: RacerState): void {
  p.airJumps = (sim.abilities.doubleJump ? 1 : 0) + Math.max(0, Math.round(sim.charms.airJumps));
}

function damageRacer(sim: HackSim, p: RacerState, damage: number): void {
  if (p.dead || p.invuln > 0) return;
  if (p.slot === 0 && sim.cheats.god) return;
  const taken = Math.max(1, Math.round(damage * sim.charms.damageTakenMul));
  p.hp -= taken;
  p.hurtT = 0.15;
  p.invuln = 0.6;
  pushEvent(sim, "hurt", p.x, p.y - 40, { slot: p.slot });
  if (p.hp <= 0) {
    p.hp = 0;
    p.dead = true;
    p.deadT = 1.2;
    sim.lives -= 1;
    pushEvent(sim, "dead", p.x, p.y - 20, { slot: p.slot });
    if (sim.lives <= 0) loseRound(sim);
  }
}

/** Adds SP for a landed hit, scaled by the soul charm. */
function gainSp(sim: HackSim, p: RacerState): void {
  p.sp = Math.min(SPECIAL.max, p.sp + SPECIAL.gain * sim.charms.spGainMul);
}

/** Leech HP from a landed hit when the leech charm is equipped. */
function leech(sim: HackSim, p: RacerState): void {
  if (sim.charms.lifesteal > 0) p.hp = Math.min(p.maxHp, p.hp + sim.charms.lifesteal);
}

/** Applies sword damage to one minion and handles its death rewards. */
function damageEnemy(sim: HackSim, p: RacerState, e: EnemyState, dmg: number): void {
  e.hp -= dmg;
  e.hurtT = 0.12;
  e.kb = p.face * 170;
  gainSp(sim, p);
  leech(sim, p);
  pushEvent(sim, "hit", e.x, e.y - 30, { n: dmg });
  if (e.hp <= 0) {
    e.hp = 0;
    p.kills += 1;
    sim.score += 10;
    pushEvent(sim, "die", e.x, e.y - 20, { c: SPEC[e.type].color });
    if (sim.rnd() < 0.3) {
      sim.hearts.push({ id: sim.nextId++, x: e.x, y: e.y, taken: false });
    }
  }
}

/** Applies sword damage to the boss and ends the round when it falls. */
function damageBoss(sim: HackSim, p: RacerState, dmg: number, staggerMul = 1): void {
  const boss = sim.boss;
  if (!sim.bossActive || boss.hp <= 0) return;
  const total = Math.max(1, Math.round(dmg * staggerMul));
  boss.hp = Math.max(0, boss.hp - total);
  boss.hurtT = 0.12;
  gainSp(sim, p);
  leech(sim, p);
  sim.score += total;
  pushEvent(sim, "hit", boss.x, boss.y - 60, { n: total });
  if (boss.hp <= 0) {
    pushEvent(sim, "die", boss.x, boss.y - 40);
    winRound(sim, 0);
  }
}

function doSwing(sim: HackSim, p: RacerState): void {
  const m = melee(sim);
  p.atkCd = m.cd;
  p.atkT = SWING.t;
  let hit = false;
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    const dx = (e.x - p.x) * p.face;
    if (dx > -8 && dx < m.range && Math.abs(e.y - p.y) < 62) {
      const dmg =
        p.slot === 0 && sim.cheats.onehit ? 9999 : Math.round(SWING.dmg * comboMul(p.combo) * m.mul);
      damageEnemy(sim, p, e, dmg);
      hit = true;
    }
  }
  const boss = sim.boss;
  if (sim.bossActive && boss.hp > 0) {
    const dx = (boss.x - p.x) * p.face;
    if (dx > -20 && dx < m.range + 26 && Math.abs(boss.y - p.y) < 84) {
      const dmg =
        p.slot === 0 && sim.cheats.onehit ? 9999 : SWING.dmg * comboMul(p.combo) * m.mul;
      damageBoss(sim, p, dmg, boss.action === "stagger" ? 1.5 : 1);
      hit = true;
    }
  }
  if (hit) {
    p.combo = Math.min(12, p.combo + 1);
    p.comboT = 1.5;
  }
}

/** Radial whirlwind: hits everything around the player. */
function doSpecial(sim: HackSim, p: RacerState): void {
  pushEvent(sim, "special", p.x, p.y - 30, { slot: p.slot });
  const dmg = Math.round(SWING.dmg * SPECIAL.dmg * comboMul(p.combo) * melee(sim).mul);
  let hit = false;
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) < SPECIAL.radius) {
      damageEnemy(sim, p, e, p.slot === 0 && sim.cheats.onehit ? 9999 : dmg);
      hit = true;
    }
  }
  const boss = sim.boss;
  if (sim.bossActive && boss.hp > 0 && Math.hypot(boss.x - p.x, boss.y - p.y) < SPECIAL.radius + 30) {
    damageBoss(sim, p, p.slot === 0 && sim.cheats.onehit ? 9999 : dmg, boss.action === "stagger" ? 1.5 : 1);
    hit = true;
  }
  if (hit) {
    p.combo = Math.min(12, p.combo + 2);
    p.comboT = 1.5;
  }
}

/** Downward slash in the air: hits below the player and bounces on a hit. */
function doPogo(sim: HackSim, p: RacerState): void {
  const m = melee(sim);
  p.atkCd = m.cd * 0.9;
  p.atkT = SWING.t;
  p.downT = SWING.t;
  let hit = false;
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    if (Math.abs(e.x - p.x) < 46 && e.y - p.y > 4 && e.y - p.y < POGO.range) {
      const dmg =
        p.slot === 0 && sim.cheats.onehit
          ? 9999
          : Math.round(SWING.dmg * POGO.dmg * comboMul(p.combo) * m.mul);
      damageEnemy(sim, p, e, dmg);
      hit = true;
    }
  }
  const boss = sim.boss;
  if (
    sim.bossActive &&
    boss.hp > 0 &&
    Math.abs(boss.x - p.x) < 60 &&
    boss.y - p.y > -10 &&
    boss.y - p.y < POGO.range + 20
  ) {
    const dmg =
      p.slot === 0 && sim.cheats.onehit ? 9999 : SWING.dmg * POGO.dmg * comboMul(p.combo) * m.mul;
    damageBoss(sim, p, dmg, boss.action === "stagger" ? 1.5 : 1);
    hit = true;
  }
  if (hit) {
    p.vy = POGO.bounce;
    refreshAirJumps(sim, p);
    p.combo = Math.min(12, p.combo + 1);
    p.comboT = 1.5;
  }
}

/** Upward stab: hits what is above the player. */
function doUpSlash(sim: HackSim, p: RacerState): void {
  const m = melee(sim);
  p.atkCd = m.cd;
  p.atkT = SWING.t;
  p.upT = SWING.t;
  let hit = false;
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    const dy = p.y - e.y;
    if (Math.abs(e.x - p.x) < 50 && dy > -12 && dy < 104) {
      const dmg =
        p.slot === 0 && sim.cheats.onehit
          ? 9999
          : Math.round(SWING.dmg * comboMul(p.combo) * m.mul);
      damageEnemy(sim, p, e, dmg);
      hit = true;
    }
  }
  const boss = sim.boss;
  if (sim.bossActive && boss.hp > 0) {
    const dy = p.y - boss.y;
    if (Math.abs(boss.x - p.x) < 64 && dy > -24 && dy < 140) {
      const dmg =
        p.slot === 0 && sim.cheats.onehit ? 9999 : SWING.dmg * comboMul(p.combo) * m.mul;
      damageBoss(sim, p, dmg, boss.action === "stagger" ? 1.5 : 1);
      hit = true;
    }
  }
  if (hit) {
    p.combo = Math.min(12, p.combo + 1);
    p.comboT = 1.5;
  }
}

/** Charged Nail Art: Great Slash on the ground, Cyclone in the air, Dash Slash while dashing. */
function doNailArt(sim: HackSim, p: RacerState): void {
  const art = p.dashT > 0 ? "dash" : p.onGround ? "great" : "cyclone";
  const m = melee(sim);
  p.atkCd = m.cd;
  p.atkT = SWING.t * 1.4;
  if (art === "dash") p.dashT = Math.max(p.dashT, 0.12);
  pushEvent(sim, "art", p.x, p.y - 34, { slot: p.slot });
  const mul = art === "great" ? 2.2 : art === "dash" ? 2 : 1.6;
  const range = art === "great" ? m.range + 40 : m.range + 14;
  const dmg = Math.round(SWING.dmg * mul * comboMul(p.combo) * m.mul);
  let hit = false;
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    const ahead = (e.x - p.x) * p.face;
    const inRange =
      art === "cyclone"
        ? Math.hypot(e.x - p.x, e.y - p.y) < 130
        : ahead > -10 && ahead < range && Math.abs(e.y - p.y) < 74;
    if (!inRange) continue;
    damageEnemy(sim, p, e, p.slot === 0 && sim.cheats.onehit ? 9999 : dmg);
    hit = true;
  }
  const boss = sim.boss;
  if (sim.bossActive && boss.hp > 0) {
    const ahead = (boss.x - p.x) * p.face;
    const inRange =
      art === "cyclone"
        ? Math.hypot(boss.x - p.x, boss.y - p.y) < 160
        : ahead > -24 && ahead < range + 30 && Math.abs(boss.y - p.y) < 96;
    if (inRange) {
      damageBoss(sim, p, p.slot === 0 && sim.cheats.onehit ? 9999 : dmg, boss.action === "stagger" ? 1.5 : 1);
      hit = true;
    }
  }
  if (hit) {
    p.combo = Math.min(12, p.combo + 2);
    p.comboT = 1.5;
  }
}

/**
 * Casts a spell aimed by the held direction: neutral whirlwind, forward
 * Vengeful Spirit, upward Howling Wraiths, downward Desolate Dive.
 */
function castSpell(sim: HackSim, p: RacerState, aim: "neutral" | "dir" | "up" | "down", inp: HackInput): boolean {
  if (aim === "dir") {
    if (!sim.abilities.spirit || p.sp < SPELLS.spirit.cost) return false;
    p.sp -= SPELLS.spirit.cost;
    p.spT = 0.3;
    p.atkT = 0.3;
    if (inp.l && !inp.r) p.face = -1;
    else if (inp.r && !inp.l) p.face = 1;
    sim.shots.push({
      id: sim.nextId++,
      owner: 0,
      x: p.x + p.face * 20,
      y: p.y - 34,
      vx: p.face * SPELLS.spirit.speed,
      vy: 0,
      t: 0,
      dmg: Math.round(SPELLS.spirit.dmg * sim.charms.dmgMul),
    });
    pushEvent(sim, "special", p.x, p.y - 30, { slot: p.slot });
    return true;
  }
  if (aim === "up") {
    if (!sim.abilities.wraiths || p.sp < SPELLS.wraiths.cost) return false;
    p.sp -= SPELLS.wraiths.cost;
    p.spT = 0.35;
    p.atkT = 0.35;
    p.invuln = Math.max(p.invuln, 0.4);
    const dmg = Math.round(SPELLS.wraiths.dmg * sim.charms.dmgMul);
    let hit = false;
    for (const e of sim.enemies) {
      if (e.hp <= 0) continue;
      const dy = p.y - e.y;
      if (Math.abs(e.x - p.x) < SPELLS.wraiths.width && dy > -20 && dy < SPELLS.wraiths.reach) {
        damageEnemy(sim, p, e, dmg);
        hit = true;
      }
    }
    const boss = sim.boss;
    if (sim.bossActive && boss.hp > 0) {
      const dy = p.y - boss.y;
      if (Math.abs(boss.x - p.x) < SPELLS.wraiths.width + 20 && dy > -30 && dy < SPELLS.wraiths.reach + 40) {
        damageBoss(sim, p, dmg, boss.action === "stagger" ? 1.5 : 1);
        hit = true;
      }
    }
    pushEvent(sim, "special", p.x, p.y - 40, { slot: p.slot });
    if (hit) {
      p.combo = Math.min(12, p.combo + 1);
      p.comboT = 1.5;
    }
    return true;
  }
  if (aim === "down") {
    if (!sim.abilities.dive || p.sp < SPELLS.dive.cost) return false;
    p.sp -= SPELLS.dive.cost;
    p.dive = true;
    p.diveT = 0.9;
    p.vy = 1000;
    p.vx = 0;
    p.invuln = Math.max(p.invuln, 0.5);
    p.spT = 0.4;
    pushEvent(sim, "special", p.x, p.y - 30, { slot: p.slot });
    return true;
  }
  if (!sim.abilities.whirlwind || p.sp < SPECIAL.cost) return false;
  p.sp -= SPECIAL.cost;
  p.spT = SPECIAL.t;
  p.invuln = Math.max(p.invuln, SPECIAL.t + 0.1);
  doSpecial(sim, p);
  return true;
}

/** Landing burst of Desolate Dive. */
function diveExplode(sim: HackSim, p: RacerState): void {
  p.dive = false;
  p.diveT = 0;
  p.invuln = Math.max(p.invuln, 0.4);
  const dmg = Math.round(SPELLS.dive.dmg * sim.charms.dmgMul);
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) < SPELLS.dive.radius) damageEnemy(sim, p, e, dmg);
  }
  const boss = sim.boss;
  if (sim.bossActive && boss.hp > 0 && Math.hypot(boss.x - p.x, boss.y - p.y) < SPELLS.dive.radius + 30) {
    damageBoss(sim, p, dmg, boss.action === "stagger" ? 1.5 : 1);
  }
  pushEvent(sim, "special", p.x, p.y - 10, { slot: p.slot });
}

/** Ends the round with the player as the winner (boss defeated). */
export function winRound(sim: HackSim, slot: number): void {
  if (sim.phase !== "play") return;
  sim.winner = slot;
  sim.phase = "end";
  if (slot === 0) sim.score += 200 + Math.ceil(sim.players[0]?.hp ?? 0);
  pushEvent(sim, "win", sim.boss.x, sim.boss.y - 50, { slot });
}

/** Ends the round with the player beaten (all lives lost). */
function loseRound(sim: HackSim): void {
  if (sim.phase !== "play") return;
  sim.winner = 1;
  sim.phase = "end";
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
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.dashT = Math.max(0, p.dashT - dt);
  p.spT = Math.max(0, p.spT - dt);
  p.downT = Math.max(0, p.downT - dt);
  p.upT = Math.max(0, p.upT - dt);
  p.wallJumpT = Math.max(0, p.wallJumpT - dt);
  p.diveT = Math.max(0, p.diveT - dt);
  p.superT = Math.max(0, p.superT - dt);
  p.comboT -= dt;
  if (p.comboT <= 0) p.combo = 0;
  if (p.dead) {
    p.deadT -= dt;
    if (p.deadT <= 0) respawn(sim, p);
    return;
  }

  const mine = p.slot === 0;
  const dir = p.stun > 0 ? 0 : (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
  // Sprint ramp: keep heading one way and the run speed picks up.
  if (dir !== 0) p.runT += dt;
  else p.runT = 0;
  const sprint = p.onGround && p.runT > 0.6 ? 1.25 : 1;
  const spd = SPD * sprint * (mine && sim.cheats.speed ? 1.5 : 1);

  // Dash: fixed burst with brief invulnerability, overrides normal movement.
  if (sim.abilities.dash && inp.d && p.dashCd <= 0 && p.dashT <= 0 && p.stun <= 0) {
    p.dashT = DASH.t;
    p.dashCd = DASH.cd * sim.charms.dashCdMul;
    p.dashDir = p.face;
    p.invuln = Math.max(p.invuln, DASH.t + 0.06);
    pushEvent(sim, "dash", p.x, p.y - 20, { slot: p.slot });
  }
  p.dashHold = inp.d ? p.dashHold + dt : 0;
  // Crystal Heart: holding dash in the air launches a long super dash.
  if (sim.abilities.dash && !p.onGround && inp.d && p.dashHold >= SUPER.hold && p.superT <= 0 && p.dashT <= 0 && p.stun <= 0) {
    p.superT = SUPER.t;
    p.dashHold = 0;
    p.dashDir = p.face;
    p.invuln = Math.max(p.invuln, SUPER.t + 0.05);
    pushEvent(sim, "dash", p.x, p.y - 20, { slot: p.slot });
  }
  p.vx = dir * spd;
  if (dir !== 0) p.face = dir;
  if (p.superT > 0) {
    p.face = p.dashDir;
    p.vx = p.dashDir * SUPER.spd;
  } else if (p.dashT > 0) {
    p.face = p.dashDir;
    p.vx = p.dashDir * DASH.spd * (mine && sim.cheats.speed ? 1.5 : 1);
  } else if (p.wallJumpT > 0 && p.wallDir !== 0) {
    p.vx = -p.wallDir * SPD * 1.1;
  }
  if (p.dive) {
    // Desolate Dive: rooted horizontally and slamming straight down.
    p.vx = 0;
    p.vy = Math.max(p.vy, 1000);
    if (p.diveT <= 0) p.dive = false;
  }
  if (p.onGround && Math.abs(p.vx) > 10) p.run += Math.abs(p.vx) * dt * 0.055;

  const fly = mine && sim.cheats.fly;
  // Cling to a wall while pushing into it (Mantis Claw).
  const clinging =
    sim.abilities.wallJump &&
    !p.onGround &&
    p.wallDir !== 0 &&
    ((p.wallDir < 0 && inp.l) || (p.wallDir > 0 && inp.r));
  // Ground jump, wall jump, air jump and fly share the key.
  const wantJ =
    inp.j &&
    !p.jPrev &&
    !inp.s &&
    p.stun <= 0 &&
    (p.onGround || clinging || p.airJumps > 0 || (fly && p.airCd <= 0));
  if (wantJ) {
    if (clinging) {
      p.face = -p.wallDir;
      p.vx = -p.wallDir * SPD * 1.1;
      p.wallJumpT = 0.14;
      p.vy = -JUMP * 0.92;
      refreshAirJumps(sim, p);
    } else {
      if (!p.onGround && !(fly && p.airCd <= 0)) p.airJumps -= 1;
      p.vy = -JUMP;
    }
    p.onGround = false;
    p.airCd = 0.2;
    pushEvent(sim, "jump", p.x, p.y, { slot: p.slot });
  }
  p.jPrev = inp.j;
  // Hold attack to charge a Nail Art; releasing fires it.
  if (inp.a && sim.abilities.nailArt) p.chargeT = Math.min(CHARGE.t, p.chargeT + dt);
  else {
    if (p.chargeT >= CHARGE.t) doNailArt(sim, p);
    p.chargeT = 0;
  }
  if (p.stun > 0) p.chargeT = 0;
  if (inp.a && p.chargeT < CHARGE.t && p.atkCd <= 0 && p.stun <= 0 && p.dashT <= 0) {
    // Up stabs the ceiling; down in the air pogos off what is below.
    if (inp.up) doUpSlash(sim, p);
    else if (!p.onGround && inp.dn) doPogo(sim, p);
    else doSwing(sim, p);
  }

  // Spell cast: aim with up/down/left-right; neutral casts the whirlwind.
  if (inp.s && p.spT <= 0 && p.stun <= 0 && !p.dive) {
    const aim = inp.up ? "up" : inp.dn ? "down" : inp.l || inp.r ? "dir" : "neutral";
    castSpell(sim, p, aim, inp);
  }

  // Focus heal: hold to trade SP for HP, rooted while focusing.
  if (inp.f && p.sp >= FOCUS.cost && p.spT <= 0 && p.stun <= 0 && p.onGround) {
    p.focusT += dt;
    p.focusing = true;
    p.vx = 0;
    if (p.focusT >= FOCUS.t) {
      p.focusT = 0;
      p.sp -= FOCUS.cost;
      p.hp = Math.min(p.maxHp, p.hp + FOCUS.heal + sim.charms.focusHeal);
      pushEvent(sim, "focus", p.x, p.y - 40, { slot: p.slot });
    }
  } else {
    p.focusing = false;
    p.focusT = 0;
  }

  const prevX = p.x;
  const prevY = p.y;
  p.x = clamp(p.x + p.vx * dt, 10, level.w - 10);
  p.blocked = false;
  p.wallDir = 0;
  // Side walls of platforms (stairs up / pit edges).
  for (const pl of level.plats) {
    if (p.y > pl.y + 4 && p.y < pl.y + 72) {
      if (prevX + 8 <= pl.x && p.x + 8 > pl.x) {
        p.x = pl.x - 8;
        p.blocked = true;
        p.wallDir = 1;
      }
      if (prevX - 8 >= pl.x + pl.w && p.x - 8 < pl.x + pl.w) {
        p.x = pl.x + pl.w + 8;
        p.blocked = true;
        p.wallDir = -1;
      }
    }
  }
  p.vy = Math.min(1500, p.vy + G * dt);
  if (p.superT > 0) p.vy = 0;
  else if (clinging && p.vy > 0) p.vy = Math.min(p.vy, 55);
  // Drifter's cloak: hold jump while falling with no air jumps left to glide.
  if (sim.abilities.doubleJump && !p.onGround && p.vy > 0 && inp.j && p.airJumps <= 0 && p.superT <= 0) {
    p.vy = Math.min(p.vy, 90);
  }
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
      refreshAirJumps(sim, p);
      if (p.dive) diveExplode(sim, p);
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
      p.dive = false;
      p.diveT = 0;
      pushEvent(sim, "spawn", p.x, p.y, { slot: p.slot });
    }
  }
  // Checkpoint (a bench): saves the respawn point and restores HP + SP.
  if (!p.cpSet && Math.abs(p.x - level.cpX) < 22 && Math.abs(p.y - level.cpY) < 40) {
    p.cpSet = true;
    p.cp = { x: level.cpX, y: level.cpY };
    p.hp = p.maxHp;
    p.sp = SPECIAL.max;
    pushEvent(sim, "cp", level.cpX, level.cpY, { slot: p.slot });
  }
  // Hearts.
  for (const heart of sim.hearts) {
    if (!heart.taken && Math.abs(p.x - heart.x) < 26 && Math.abs(p.y - heart.y) < 54) {
      heart.taken = true;
      p.hp = Math.min(p.maxHp, p.hp + 25);
      pushEvent(sim, "heal", heart.x, heart.y, { slot: p.slot });
    }
  }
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

/* --------------------------------- boss AI -------------------------------- */

/** Wakes the boss when the player steps into the arena, then locks the gate. */
function syncBossArena(sim: HackSim): void {
  const me = sim.players[0];
  const level = sim.level;
  if (!me || me.dead) return;
  if (!sim.bossActive && me.x > level.arenaX + BOSS_ACTIVATE && me.y >= level.bossY - 90) {
    sim.bossActive = true;
    sim.boss.cd = Math.min(sim.boss.cd, 0.9);
    pushEvent(sim, "boss", sim.boss.x, sim.boss.y - 60);
  }
  if (sim.bossActive) {
    me.x = clamp(me.x, level.arenaX + 20, level.arenaX + level.arenaW - 20);
  }
}

function chooseBossAction(sim: HackSim, b: BossState): BossAction {
  const me = sim.players[0];
  const dist = me ? Math.abs(me.x - b.x) : 0;
  const r = sim.rnd();
  const cap = Math.max(2, Math.min(6, sim.def.maxFoes));
  const canSummon = sim.enemies.length < cap;
  if (b.phase === 3) {
    if (r < 0.3) return "spin";
    if (r > 0.78) return "rain";
  }
  if (b.type === "gruntKing") {
    if (dist > 200 && r < 0.6) return "dash";
    if (r < 0.7) return "leap";
    if (canSummon && r > 0.92) return "summon";
    return "dash";
  }
  if (b.type === "bruteWarden") {
    if (r < 0.55) return "leap";
    if (canSummon && r > 0.82) return "summon";
    return "dash";
  }
  if (b.type === "shadowKnight") {
    if (canSummon && r > 0.9) return "summon";
    if (b.phase === 2 && r > 0.78) return "rain";
    if (r < 0.5) return "blink";
    return "volley";
  }
  return "dash";
}

function spawnWaves(sim: HackSim, b: BossState): void {
  const y = sim.level.bossY;
  sim.waves.push({ id: sim.nextId++, x: b.x, y, dir: -1, t: 0, dmg: Math.round(BOSS_SPEC[b.type].dmg * 0.7), hit: false });
  sim.waves.push({ id: sim.nextId++, x: b.x, y, dir: 1, t: 0, dmg: Math.round(BOSS_SPEC[b.type].dmg * 0.7), hit: false });
}

function spawnShot(sim: HackSim, b: BossState, index: number, total: number): void {
  const me = sim.players[0];
  const sx = b.x + b.face * 24;
  const sy = b.y - 62;
  const tx = me?.x ?? b.x;
  const ty = (me?.y ?? b.y) - 30;
  const t = clamp(0.55 + Math.abs(tx - sx) / 420, 0.55, 1.5);
  const spread = (index - (total - 1) / 2) * 55;
  sim.shots.push({
    id: sim.nextId++,
    owner: 1,
    x: sx,
    y: sy,
    vx: (tx - sx) / t + spread,
    vy: (ty - sy - 0.5 * 520 * t * t) / t,
    t: 0,
    dmg: Math.round(BOSS_SPEC[b.type].dmg * 0.6),
  });
}

function summonAdds(sim: HackSim, b: BossState): void {
  const cap = Math.max(2, Math.min(6, sim.def.maxFoes));
  const room = cap - sim.enemies.length;
  if (room <= 0) return;
  const count = Math.min(room, b.phase === 2 ? 2 : 1);
  const level = sim.level;
  for (let i = 0; i < count; i += 1) {
    const type: FoeType = sim.rnd() < sim.def.bruteChance ? "brute" : "grunt";
    const x = clamp(b.x + (i === 0 ? -70 : 70), level.arenaX + 40, level.arenaX + level.arenaW - 40);
    sim.enemies.push(makeEnemy(sim.nextId++, type, level.lastPi, x, level.bossY, sim.def.hpMul || 1, x < b.x ? 1 : -1));
  }
}

function startBossAction(sim: HackSim, b: BossState): void {
  const me = sim.players[0];
  const spec = BOSS_SPEC[b.type];
  b.action = b.next;
  b.atkT = 0.2;
  switch (b.action) {
    case "dash":
      b.dashDir = me ? Math.sign(me.x - b.x) || b.face : b.face;
      b.face = b.dashDir;
      b.t = 0.34;
      break;
    case "leap":
      b.vx = me ? clamp((me.x - b.x) * 1.4, -380, 380) : 0;
      b.vy = -JUMP * 0.85;
      b.y -= 2;
      b.onGround = false;
      b.t = 1.4;
      break;
    case "volley": {
      b.t = 0.5;
      const n = b.phase >= 2 ? 3 : 2;
      for (let i = 0; i < n; i += 1) spawnShot(sim, b, i, n);
      break;
    }
    case "summon":
      b.t = 0.6;
      summonAdds(sim, b);
      break;
    case "spin":
      b.t = 0.7;
      break;
    case "blink": {
      const side = me ? (me.x > b.x ? -1 : 1) : -b.face;
      if (me) {
        b.x = clamp(
          me.x + side * 70,
          sim.level.arenaX + 40,
          sim.level.arenaX + sim.level.arenaW - 40,
        );
        b.face = Math.sign(me.x - b.x) || b.face;
      }
      b.t = 0.24;
      pushEvent(sim, "spawn", b.x, b.y - 40);
      break;
    }
    case "rain": {
      b.t = 0.6;
      const n = b.phase >= 2 ? 5 : 3;
      for (let i = 0; i < n; i += 1) {
        const x = sim.level.arenaX + 80 + sim.rnd() * (sim.level.arenaW - 160);
        sim.shots.push({
          id: sim.nextId++,
          owner: 1,
          x,
          y: sim.level.bossY - 320,
          vx: (sim.rnd() - 0.5) * 40,
          vy: 160,
          t: 0,
          dmg: Math.max(4, Math.round(spec.dmg * 0.5)),
        });
      }
      break;
    }
    default:
      b.t = 0.4;
  }
}

function finishBossAction(b: BossState, cd: number): void {
  b.action = "idle";
  b.t = 0;
  b.cd = b.phase >= 2 ? cd * (b.phase === 3 ? 0.55 : 0.7) : cd;
}

function bossTouch(sim: HackSim, b: BossState, damage: number): void {
  const me = sim.players[0];
  if (!me || me.dead) return;
  const sc = BOSS_SPEC[b.type].scale;
  if (Math.abs(me.x - b.x) < 30 * sc && Math.abs(me.y - b.y) < 70) damageRacer(sim, me, damage);
}

function stepBoss(sim: HackSim, b: BossState, dt: number): void {
  if (sim.cheats.freeze) return;
  const spec = BOSS_SPEC[b.type];
  const me = sim.players[0];
  const groundY = sim.level.bossY;
  b.hurtT = Math.max(0, b.hurtT - dt);
  b.atkT = Math.max(0, b.atkT - dt);
  b.t -= dt;
  b.cd -= dt;
  b.hazardCd -= dt;
  const spd = spec.spd * (sim.def.botSpd || 0.9) * (b.phase === 2 ? 1.2 : b.phase === 3 ? 1.35 : 1);

  // Phase two at half HP, phase three at a quarter: stagger, then faster.
  if (b.phase === 1 && b.hp <= b.maxHp / 2 && b.hp > 0) {
    b.phase = 2;
    b.action = "stagger";
    b.t = 1.2;
    b.cd = 0.6;
    pushEvent(sim, "phase", b.x, b.y - 60, { n: 2 });
  } else if (b.phase === 2 && b.hp <= b.maxHp / 4 && b.hp > 0) {
    b.phase = 3;
    b.action = "stagger";
    b.t = 1.1;
    b.cd = 0.5;
    pushEvent(sim, "phase", b.x, b.y - 60, { n: 3 });
  }

  // Phase three: the arena itself joins the fight with timed spike hazards.
  if (b.phase === 3 && b.hazardCd <= 0) {
    b.hazardCd = 4.5;
    for (let i = 0; i < 2; i += 1) {
      const x = sim.level.arenaX + 60 + sim.rnd() * (sim.level.arenaW - 120);
      sim.hazards.push({ x, y: sim.level.bossY, t: 0, warn: 0.5, life: 0.9, hit: false });
    }
  }

  switch (b.action) {
    case "idle": {
      if (me && !me.dead) {
        const dir = Math.sign(me.x - b.x) || b.face;
        b.face = dir;
        b.x += dir * 55 * spd * dt;
        b.run += 55 * spd * dt * 0.05;
      }
      if (b.cd <= 0) {
        b.next = chooseBossAction(sim, b);
        b.action = "telegraph";
        b.t = b.phase === 2 ? 0.3 : 0.45;
      }
      break;
    }
    case "telegraph": {
      b.atkT = Math.max(b.atkT, 0.05);
      if (b.t <= 0) startBossAction(sim, b);
      break;
    }
    case "dash": {
      b.x += b.dashDir * 480 * spd * dt;
      b.run += 480 * spd * dt * 0.05;
      bossTouch(sim, b, spec.dmg);
      if (b.t <= 0) finishBossAction(b, 0.7);
      break;
    }
    case "leap": {
      b.vy += G * dt;
      b.y += b.vy * dt;
      b.x += b.vx * dt;
      b.run += Math.abs(b.vx) * dt * 0.05;
      bossTouch(sim, b, spec.dmg);
      if (b.y >= groundY && b.vy > 0) {
        b.y = groundY;
        b.vy = 0;
        b.onGround = true;
        b.action = "slam";
        b.t = 0.35;
        pushEvent(sim, "land", b.x, b.y);
        spawnWaves(sim, b);
      }
      break;
    }
    case "blink":
      bossTouch(sim, b, spec.dmg);
      if (b.t <= 0) finishBossAction(b, 0.6);
      break;
    case "spin":
      b.run += 26 * dt;
      bossTouch(sim, b, spec.dmg * 0.8);
      if (b.t <= 0) finishBossAction(b, 0.7);
      break;
    case "slam":
    case "volley":
    case "summon":
    case "rain":
      if (b.t <= 0) finishBossAction(b, b.action === "slam" ? 0.6 : 0.8);
      break;
    case "stagger":
      if (b.t <= 0) {
        b.action = "idle";
        b.cd = 0.4;
      }
      break;
    default:
      break;
  }
  b.x = clamp(b.x, sim.level.arenaX + 30, sim.level.arenaX + sim.level.arenaW - 30);
  if (b.y > groundY) b.y = groundY;
}

function stepShots(sim: HackSim, dt: number): void {
  const me = sim.players[0];
  const boss = sim.boss;
  for (const shot of sim.shots) {
    shot.t += dt;
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    if (shot.owner === 1) shot.vy += 520 * dt;
    if (shot.owner === 0) {
      // Player spell: pierces minions, stops on the boss.
      for (const e of sim.enemies) {
        if (e.hp <= 0) continue;
        if (Math.abs(shot.x - e.x) < 26 && Math.abs(shot.y - (e.y - 24)) < 44) {
          if (me) damageEnemy(sim, me, e, shot.dmg);
          shot.t = 99;
          break;
        }
      }
      if (
        shot.t < 99 &&
        sim.bossActive &&
        boss.hp > 0 &&
        Math.abs(shot.x - boss.x) < 44 &&
        Math.abs(shot.y - (boss.y - 40)) < 80
      ) {
        if (me) damageBoss(sim, me, shot.dmg, boss.action === "stagger" ? 1.5 : 1);
        shot.t = 99;
      }
    } else if (me && !me.dead && Math.abs(shot.x - me.x) < 18 && Math.abs(shot.y - (me.y - 30)) < 42) {
      // Shade Cloak: a dash phases through projectiles instead of taking them.
      if (me.dashT <= 0) damageRacer(sim, me, shot.dmg);
      shot.t = 99;
    }
  }
  sim.shots = sim.shots.filter(
    (shot) =>
      shot.t < (shot.owner === 0 ? 1.5 : 3) &&
      shot.x > -80 &&
      shot.x < sim.level.w + 80,
  );
}

function stepWaves(sim: HackSim, dt: number): void {
  const me = sim.players[0];
  for (const wave of sim.waves) {
    wave.t += dt;
    wave.x += wave.dir * 300 * dt;
    if (!wave.hit && me && !me.dead && Math.abs(wave.x - me.x) < 22 && Math.abs(me.y - wave.y) < 70) {
      wave.hit = true;
      damageRacer(sim, me, wave.dmg);
    }
  }
  sim.waves = sim.waves.filter(
    (wave) =>
      wave.t < 1.6 &&
      wave.x > sim.level.arenaX - 40 &&
      wave.x < sim.level.arenaX + sim.level.arenaW + 40,
  );
}

function stepHazards(sim: HackSim, dt: number): void {
  const me = sim.players[0];
  for (const hazard of sim.hazards) {
    hazard.t += dt;
    const active = hazard.t > hazard.warn;
    if (
      active &&
      !hazard.hit &&
      me &&
      !me.dead &&
      Math.abs(me.x - hazard.x) < 26 &&
      Math.abs(me.y - hazard.y) < 44
    ) {
      hazard.hit = true;
      damageRacer(sim, me, 12);
    }
  }
  sim.hazards = sim.hazards.filter((hazard) => hazard.t < hazard.warn + hazard.life);
}

/**
 * Auto-pilot used by the headless solvability proof: walks the route, jumps
 * gaps like the legacy bot, then hunts and slashes the boss in its arena.
 */
export function botInput(sim: HackSim, p: RacerState): HackInput {
  const inp: HackInput = { l: false, r: true, j: false, a: false, d: false, s: false, dn: false, up: false, f: false };
  if (p.dead || p.stun > 0) return { ...IDLE_INPUT };
  const level = sim.level;

  if (sim.bossActive) {
    const boss = sim.boss;
    const dx = boss.x - p.x;
    inp.r = dx > 0;
    inp.l = dx < 0;
    if (Math.abs(dx) < 56 && p.chargeT < CHARGE.t) inp.a = true;
    if (boss.y < p.y - 40 && p.onGround) inp.j = true;
    return inp;
  }

  const n = level.plats.length;
  if (p.onGround && p.pi < n - 1) {
    const pl = level.plats[p.pi];
    const nx = level.plats[p.pi + 1];
    if (pl && nx) {
      const gap = nx.x - (pl.x + pl.w);
      const rise = pl.y - nx.y;
      const walk = SPD * Math.sqrt((2 * Math.max(0, -rise)) / G);
      if ((rise > 4 || gap > walk - 8) && p.x > pl.x + pl.w - 2) inp.j = true;
      if (p.blocked) inp.j = true;
    }
  }
  const next = level.plats[p.pi + 1];
  if (!p.onGround && p.pi < n - 1 && next && p.x >= next.x + 10) inp.r = false;
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    const dx = (e.x - p.x) * p.face;
    if (dx > -6 && dx < 85 && Math.abs(e.y - p.y) < 60 && p.chargeT < CHARGE.t) {
      inp.a = true;
      break;
    }
  }
  return inp;
}

/** Advances the world one frame: countdown, player, enemies, boss, shots. */
export function stepSim(sim: HackSim, dt: number): void {
  if (sim.phase === "count") {
    sim.countT -= dt;
    if (sim.countT <= 0) sim.phase = "play";
    return;
  }
  if (sim.phase !== "play") return;
  const slow = sim.cheats.slow ? 0.45 : 1;
  for (const p of sim.players) {
    stepRacer(sim, p, sim.input, dt);
    if (sim.phase !== "play") return;
  }
  for (const e of sim.enemies) if (e.hp > 0) stepEnemy(sim, e, dt * slow);
  sim.enemies = sim.enemies.filter((e) => e.hp > 0);
  syncBossArena(sim);
  if (sim.bossActive) stepBoss(sim, sim.boss, dt * slow);
  stepShots(sim, dt * slow);
  stepWaves(sim, dt * slow);
  stepHazards(sim, dt * slow);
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
  // Only the main route chain is checked for reachability; the arena
  // dressing above the floor is optional geometry reached with double jump.
  const chain = built.plats.slice(0, built.lastPi + 1);
  let previousEnd = -1;
  for (const [index, plat] of chain.entries()) {
    if (!Number.isFinite(plat.x) || !Number.isFinite(plat.y) || !Number.isFinite(plat.w) || plat.w <= 0) {
      problems.push(`Platform ${index} is invalid.`);
      continue;
    }
    if (plat.x < previousEnd - 1) problems.push(`Platform ${index} overlaps the previous one.`);
    if (plat.y < 280 || plat.y > 470) problems.push(`Platform ${index} y ${plat.y} is outside the world band.`);
    previousEnd = plat.x + plat.w;
  }
  if (!canReachPath(chain)) problems.push("Platform chain is not reachable with the jump envelope.");
  if (built.cpPi < 0 || built.cpPi >= built.plats.length) problems.push(`Checkpoint platform ${built.cpPi} is out of range.`);
  if (built.lastPi < 1) problems.push("Boss arena floor is missing.");
  if (built.arenaW < BOSS_ARENA_MIN) problems.push(`Boss arena is narrower than ${BOSS_ARENA_MIN}px.`);
  if (built.bossX < built.arenaX + 20 || built.bossX > built.arenaX + built.arenaW - 20) {
    problems.push("Boss spawn is outside the arena.");
  }
  for (const [offset, plat] of built.plats.slice(built.lastPi + 1).entries()) {
    if (!Number.isFinite(plat.x) || !Number.isFinite(plat.y) || !Number.isFinite(plat.w) || plat.w <= 0) {
      problems.push(`Arena platform ${offset} is invalid.`);
      continue;
    }
    if (plat.x < built.arenaX || plat.x + plat.w > built.arenaX + built.arenaW) {
      problems.push(`Arena platform ${offset} is outside the arena.`);
    }
    if (plat.y >= built.bossY || plat.y < 100) problems.push(`Arena platform ${offset} is not above the arena floor.`);
  }
  if (!BOSS_TYPES.includes(bossTypeFor(def))) problems.push("Boss type is invalid.");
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
 * Deterministic headless run of the level with the auto-pilot steering the
 * player and god mode on (so the proof is about traversal and boss damage,
 * not combat luck). Fixed 60 Hz steps, seeded RNG.
 */
export function autoRun(def: HackLevelDef, maxSeconds = 240): AutoRunResult {
  const sim = createSim(def, {
    seed: (0x51c0ffee ^ (def.id * 2654435761)) >>> 0,
    cheats: { god: true },
  });
  const racer = sim.players[0];
  beginRound(sim);
  const dt = 1 / 60;
  let elapsed = 0;
  while (sim.phase !== "end" && elapsed < maxSeconds) {
    if (racer) sim.input = botInput(sim, racer);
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
 * A level is solvable when it is structurally valid and the deterministic
 * auto-pilot run defeats the boss. Generated levels 101+ are checked the same
 * way.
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
  me.hp = me.maxHp;
  pushEvent(sim, "heal", me.x, me.y, { slot: me.slot });
}

/** Kills every minion on the field and awards their score (cheat action). */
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

/** Instantly defeats the boss (cheat action). */
export function cheatSkip(sim: HackSim): boolean {
  if (sim.phase !== "play") return false;
  sim.boss.hp = 0;
  winRound(sim, 0);
  return true;
}

/** Contextual hint line for the current run. */
export function hintLine(sim: HackSim): string {
  const me = sim.players[0];
  if (sim.phase === "menu") return `Level ${sim.levelNum}: ${sim.def.name} - tekan Enter / Mulai untuk bertarung.`;
  if (sim.phase === "count") return "Bersiap...";
  if (sim.phase === "end") {
    return sim.winner === 0 ? "Boss tumbang! Lanjut level berikutnya." : "Nyawa habis. Coba lagi!";
  }
  if (!me) return "Susuri rute, lalu kalahkan boss di ujungnya.";
  if (me.dead) return `Kamu tumbang - nyawa tersisa ${sim.lives}. Respawn di checkpoint.`;
  if (sim.bossActive) {
    const boss = sim.boss;
    if (me.sp >= SPECIAL.cost) return "Meter SP siap - tekan Spesial (Q/L) untuk whirlwind.";
    if (boss.action === "telegraph") return "Boss bersiap menyerang - dash (Shift/K) atau lompat untuk menghindar.";
    if (boss.action === "stagger") return "Boss terhuyung! Serang sekarang, damage lebih besar.";
    if (boss.phase === 2) return "Boss marah (fase 2) - pola lebih cepat. Dash, lalu serang balik.";
    return "Serang boss saat dia diam. Lompati dash dan shockwave.";
  }
  if (me.hp < 40) return "HP rendah! Cari hati merah atau hindari musuh.";
  const foe = sim.enemies.find((e) => Math.abs(e.x - me.x) < 140 && Math.abs(e.y - me.y) < 90);
  if (foe) return "Musuh dekat: tahan serang untuk combo damage lebih besar.";
  return "Lari ke kanan, lompati jurang, lalu kalahkan boss di arena ujung rute.";
}
