/*
 * Pure Stickman Fighter rules, arena generation, combat simulation, bot AI and
 * campaign math, ported 1:1 from Gaming/stickman-fighter.js. No Phaser, no DOM:
 * shared by the play session, the Phaser scene, the campaign validator and
 * unit tests.
 *
 * The duel is a 2D side-scrolling arena: two stickmen move, jump, punch, kick,
 * block and fire a hero special. Every round a fresh arena is generated from a
 * seeded RNG; the first 100 campaign levels carry handcrafted arenas and enemy
 * tuning extracted from the legacy LEVELS table.
 */

/* ------------------------------- constants ------------------------------- */

export const VW = 960;
export const VH = 420;
export const GROUND = 352;
export const GRAV = 1500;
export const JUMPV = 560;
export const BASE_SPD = 185;
export const ROUND_TIME = 60;
export const WINS_NEEDED = 2;
/** Peak jump height: JUMPV^2 / (2 * GRAV) ~= 104.5 px. Platforms must be reachable. */
export const MAX_JUMP_HEIGHT = (JUMPV * JUMPV) / (2 * GRAV);

export type Side = 0 | 1;
export type RandomFn = () => number;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function other(side: number): Side {
  return side === 0 ? 1 : 0;
}

export function clampLevel(n: number): number {
  const value = Math.floor(Number(n) || 1);
  return value < 1 ? 1 : value;
}

/* --------------------------------- heroes -------------------------------- */

export type HeroKey = "blaze" | "frost" | "volt";

export interface HeroDef {
  key: HeroKey;
  name: string;
  color: string;
  sp: string;
  spDesc: string;
  spDmg: number;
  spCd: number;
}

export const HEROES: readonly HeroDef[] = [
  { key: "blaze", name: "Blaze", color: "#fb923c", sp: "Fireball", spDesc: "Bola api jarak jauh (16 dmg)", spDmg: 16, spCd: 6 },
  { key: "frost", name: "Frost", color: "#38bdf8", sp: "Frost Burst", spDesc: "Es pembeku 1,1 detik (10 dmg)", spDmg: 10, spCd: 7 },
  { key: "volt", name: "Volt", color: "#facc15", sp: "Dash Strike", spDesc: "Terjang menembus lawan (15 dmg)", spDmg: 15, spCd: 5 },
];

export function heroAt(index: number): HeroDef {
  return HEROES[clamp(Math.trunc(index) || 0, 0, HEROES.length - 1)] ?? HEROES[0]!;
}

export function heroIndex(key: HeroKey): number {
  const index = HEROES.findIndex((hero) => hero.key === key);
  return index >= 0 ? index : 0;
}

/* --------------------------------- moves --------------------------------- */

export type MoveKind = "punch" | "kick";

export interface MoveDef {
  dmg: number;
  reach: number;
  wind: number;
  act: number;
  rec: number;
  gap: number;
  kb: number;
  lunge: number;
}

export const MOVES: Record<MoveKind, MoveDef> = {
  punch: { dmg: 8, reach: 60, wind: 0.06, act: 0.12, rec: 0.12, gap: 0.08, kb: 14, lunge: 80 },
  kick: { dmg: 13, reach: 76, wind: 0.1, act: 0.14, rec: 0.18, gap: 0.14, kb: 30, lunge: 120 },
};

/** Hold ATTACK to chain this combo automatically. */
export const COMBO: readonly MoveKind[] = ["punch", "punch", "kick"];

/* --------------------------- styles & resources --------------------------- */

/** Aliran styles absorbed from Pencak Silat: they tune speed, damage and regen. */
export type StyleId = "tenang" | "gesit" | "kuat";

export interface StyleDef {
  id: StyleId;
  name: string;
  desc: string;
  speedMul: number;
  punchMul: number;
  kickMul: number;
  regenMul: number;
}

export const STYLES: readonly StyleDef[] = [
  { id: "tenang", name: "Aliran Tenang", desc: "Stamina pulih cepat, pukulan lebih ringan.", speedMul: 0.94, punchMul: 0.9, kickMul: 1, regenMul: 1.7 },
  { id: "gesit", name: "Aliran Gesit", desc: "Bergerak paling cepat di antara tiga gaya.", speedMul: 1.18, punchMul: 1, kickMul: 1.15, regenMul: 1 },
  { id: "kuat", name: "Aliran Kuat", desc: "Pukulan & tendangan paling keras, gerak lebih berat.", speedMul: 0.88, punchMul: 1.35, kickMul: 1.2, regenMul: 0.85 },
];

export function styleAt(id: StyleId | string | null | undefined): StyleDef {
  return STYLES.find((style) => style.id === id) ?? STYLES[1]!;
}

/** Stamina drains on attacks and regenerates over time (faster while blocking). */
export const STAM_MAX = 100;
export const STAM_REGEN = 20;
export const STAM_REGEN_BLOCK = 32;
export const STAM_COST: Record<MoveKind, number> = { punch: 10, kick: 16 };

/** Focus builds from landed hits and pays for the hero special. */
export const FOCUS_MAX = 100;
export const FOCUS_COST = 50;
export const FOCUS_GAIN_HIT = 10;
export const FOCUS_GAIN_BLOCK = 4;

/* ------------------------------- difficulty ------------------------------- */

export interface DiffDef {
  name: string;
  react: number;
  aggr: number;
  block: number;
  sp: number;
  spd: number;
  mul: number;
}

export const DIFFS: readonly DiffDef[] = [
  { name: "Santai", react: 0.55, aggr: 0.55, block: 0.22, sp: 0.3, spd: 0.85, mul: 0.8 },
  { name: "Normal", react: 0.34, aggr: 0.75, block: 0.38, sp: 0.45, spd: 1.0, mul: 1.0 },
  { name: "Sengit", react: 0.2, aggr: 0.9, block: 0.55, sp: 0.6, spd: 1.12, mul: 1.2 },
];

export function diffAt(index: number): DiffDef {
  return DIFFS[clamp(Math.trunc(index) || 0, 0, DIFFS.length - 1)] ?? DIFFS[1]!;
}

/* ---------------------------------- arena --------------------------------- */

export interface Platform {
  x: number;
  y: number;
  w: number;
}

export interface Arena {
  worldW: number;
  plats: Platform[];
}

/** Mulberry32: deterministic RNG shared by arena generation and level data. */
export function mulberry(seed: number): RandomFn {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Random arena generator, ported from the legacy game. Every platform is
 * 52-87 px over the ground (below the ~104 px jump height), one-way, and the
 * ground lane is always open, so a duel is always finishable whatever the seed.
 */
export function genArena(seed: number): Arena {
  const r = mulberry(seed);
  const worldW = 1500 + Math.floor(r() * 700);
  const plats: Platform[] = [];
  const want = 3 + Math.floor(r() * 3);
  let guard = 0;
  while (plats.length < want && guard++ < 90) {
    const w = 90 + Math.floor(r() * 70);
    const x = 140 + Math.floor(r() * (worldW - 280 - w));
    const h = 52 + Math.floor(r() * 36);
    const y = GROUND - h;
    if (x < 340 || x + w > worldW - 340) continue;
    if (plats.some((p) => x < p.x + p.w + 34 && x + w > p.x - 34 && Math.abs(p.y - y) < 46)) continue;
    plats.push({ x, y, w });
  }
  return { worldW, plats };
}

/* -------------------------------- fighters -------------------------------- */

export interface AttackState {
  kind: MoveKind;
  t: number;
  hit: boolean;
  step: number;
}

export interface Fighter {
  hero: number;
  name: string;
  color: string;
  x: number;
  y: number;
  vy: number;
  face: number;
  hp: number;
  maxHp: number;
  stam: number;
  stamMax: number;
  focus: number;
  focusMax: number;
  style: StyleId;
  spd: number;
  mul: number;
  blk: boolean;
  atk: AttackState | null;
  combo: number;
  comboT: number;
  cd: number;
  sp: number;
  spMax: number;
  spPose: number;
  frz: number;
  dash: number;
  dashHit: boolean;
  lock: number;
  flash: number;
  walk: number;
  onG: boolean;
  ko: boolean;
}

export function makeFighter(
  heroIdx: number,
  x: number,
  face: number,
  name: string,
  spd: number,
  mul: number,
  hp = 100,
): Fighter {
  const hero = heroAt(heroIdx);
  const maxHp = Math.max(40, hp | 0) || 100;
  return {
    hero: clamp(Math.trunc(heroIdx) || 0, 0, HEROES.length - 1),
    name,
    color: hero.color,
    x,
    y: GROUND,
    vy: 0,
    face,
    hp: maxHp,
    maxHp,
    stam: STAM_MAX,
    stamMax: STAM_MAX,
    focus: 0,
    focusMax: FOCUS_MAX,
    style: "gesit",
    spd: BASE_SPD * spd,
    mul,
    blk: false,
    atk: null,
    combo: -1,
    comboT: 0,
    cd: 0,
    sp: 0,
    spMax: hero.spCd,
    spPose: 0,
    frz: 0,
    dash: 0,
    dashHit: false,
    lock: 0,
    flash: 0,
    walk: 0,
    onG: true,
    ko: false,
  };
}

/* ---------------------------------- input --------------------------------- */

export interface InputState {
  l: boolean;
  r: boolean;
  j: boolean;
  a: boolean;
  b: boolean;
  s: boolean;
  /** Sadarkan the downed opponent (reputation up). */
  spare: boolean;
  /** Kalahkan the downed opponent (reputation down, more XP). */
  finish: boolean;
}

export const EMPTY_IN: InputState = {
  l: false,
  r: false,
  j: false,
  a: false,
  b: false,
  s: false,
  spare: false,
  finish: false,
};

export function sanitizeIn(input: Partial<InputState> | null | undefined): InputState {
  const out: InputState = { ...EMPTY_IN };
  for (const key of ["l", "r", "j", "a", "b", "s", "spare", "finish"] as const) out[key] = !!input?.[key];
  return out;
}

/* -------------------------------- campaign -------------------------------- */

export interface LevelEnemy {
  hero: HeroKey;
  name: string;
  diff: number;
  hp: number;
  spd: number;
  mul: number;
}

export interface LevelRules {
  wins: number;
  time: number;
}

/** One campaign tuning entry (handcrafted or generated endless). */
export interface StickmanLevel {
  id: number;
  name: string;
  arena: Arena;
  enemy: LevelEnemy;
  rules: LevelRules;
  seed: number;
  endless?: boolean;
}

/** Resolves the arena carried by a level definition (falls back to genArena). */
export function levelArena(levelDef: StickmanLevel | null | undefined): Arena {
  if (levelDef?.arena && Array.isArray(levelDef.arena.plats) && levelDef.arena.plats.length) {
    return {
      worldW: (levelDef.arena.worldW | 0) || 1600,
      plats: levelDef.arena.plats.map((p) => ({ x: p.x | 0, y: p.y | 0, w: p.w | 0 })),
    };
  }
  return genArena(levelDef?.seed || 1);
}

/* ------------------------------- match state ------------------------------ */

export type Phase = "menu" | "intro" | "fight" | "ko" | "roundend" | "matchend";

export interface Projectile {
  o: Side;
  x: number;
  y: number;
  vx: number;
  kind: HeroKey;
  dmg: number;
  dead: boolean;
}

export type EventKind = "hit" | "block" | "land" | "dust" | "trail" | "freeze" | "sp" | "ko";

export interface SimEvent {
  k: EventKind;
  x: number;
  y: number;
  d?: number;
  c?: string;
}

export interface BotState {
  t: number;
  act: "approach" | "attack" | "block" | "jump" | "special";
  hold: number;
}

export interface CheatFlags {
  god: boolean;
  onehit: boolean;
  nocd: boolean;
  speed: boolean;
  botoff: boolean;
}

export function freshCheats(): CheatFlags {
  return { god: false, onehit: false, nocd: false, speed: false, botoff: false };
}

export type CheatKey = keyof CheatFlags;

export interface SimState {
  phase: Phase;
  t: number;
  phaseT: number;
  round: number;
  wins: [number, number];
  timer: number;
  seed: number;
  /** Serializable RNG state used by combat and the bot (never Math.random). */
  rngS: number;
  worldW: number;
  plats: Platform[];
  heroes: [number, number];
  names: [string, string];
  diff: number;
  hostSlot: Side;
  vsBot: boolean;
  first: Side;
  matchWinner: number;
  f: [Fighter, Fighter];
  pr: Projectile[];
  ev: SimEvent[];
  pIn: [InputState, InputState];
  banner: string;
  sub: string;
  bot: BotState;
  campaign: boolean;
  levelNum: number;
  levelDef: StickmanLevel | null;
  winsNeeded: number;
  roundTime: number;
  style: StyleId;
  /** Reputation 0-100: sparing raises it, finishing lowers it. */
  rep: number;
  /** A KO just happened and G/F can still resolve it. */
  pendingSpare: boolean;
  /** What the player chose for the last KO, if anything. */
  spareResult: "spare" | "finish" | null;
}

export interface MatchOptions {
  seed: number;
  heroes: [number, number];
  names: [string, string];
  diff: number;
  hostSlot: number;
  vsBot: boolean;
  levelDef?: StickmanLevel | null;
  style?: StyleId;
}

/** Deterministic combat RNG: state lives in S.rngS so it stays serialisable. */
export function rnd(S: SimState): number {
  S.rngS = (S.rngS + 0x6d2b79f5) | 0;
  let t = Math.imul(S.rngS ^ (S.rngS >>> 15), 1 | S.rngS);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Applies the chosen aliran to a fighter (speed here, damage/regen in the step). */
function applyStyle(f: Fighter, id: StyleId): void {
  const style = styleAt(id);
  f.style = style.id;
  f.spd *= style.speedMul;
}

export function createMatch(options: MatchOptions): SimState {
  const seed = (options.seed >>> 0) || 1;
  const levelDef = options.levelDef ?? null;
  const a = levelDef ? levelArena(levelDef) : genArena(seed);
  const S: SimState = {
    phase: "menu",
    t: 0,
    phaseT: 0,
    round: 1,
    wins: [0, 0],
    timer: ROUND_TIME,
    seed,
    rngS: seed,
    worldW: a.worldW,
    plats: a.plats,
    heroes: [options.heroes[0], options.heroes[1]],
    names: [options.names[0], options.names[1]],
    diff: clamp(options.diff | 0, 0, 2),
    hostSlot: options.hostSlot === 1 ? 1 : 0,
    vsBot: !!options.vsBot,
    first: 0,
    matchWinner: -1,
    f: [
      makeFighter(options.heroes[0], 240, 1, options.names[0], 1, 1, 100),
      makeFighter(options.heroes[1], a.worldW - 240, -1, options.names[1], 1, 1, 100),
    ],
    pr: [],
    ev: [],
    pIn: [{ ...EMPTY_IN }, { ...EMPTY_IN }],
    banner: "",
    sub: "",
    bot: { t: 0, act: "approach", hold: 0 },
    campaign: !!options.vsBot,
    levelNum: clampLevel(levelDef?.id ?? 1),
    levelDef,
    winsNeeded: levelDef?.rules?.wins ?? WINS_NEEDED,
    roundTime: levelDef?.rules?.time ?? ROUND_TIME,
    style: styleAt(options.style).id,
    rep: 50,
    pendingSpare: false,
    spareResult: null,
  };
  S.timer = S.roundTime;
  applyStyle(S.f[0], S.style);
  if (levelDef) {
    const en = levelDef.enemy;
    S.heroes[1] = heroIndex(en.hero);
    S.names[1] = en.name || S.names[1] || "CPU";
    S.diff = clamp(en.diff | 0, 0, 2);
    S.f[1] = makeFighter(S.heroes[1], S.worldW - 240, -1, S.names[1], en.spd || 1, en.mul || 1, en.hp || 100);
  }
  return S;
}

export function resetToMenu(S: SimState): void {
  S.phase = "menu";
  S.banner = "";
  S.sub = "";
  S.wins = [0, 0];
  S.round = 1;
  S.matchWinner = -1;
  S.timer = ROUND_TIME;
  S.pr = [];
  S.ev = [];
  S.pIn = [{ ...EMPTY_IN }, { ...EMPTY_IN }];
  S.f = [
    makeFighter(S.heroes[0], 240, 1, S.names[0], 1, 1, 100),
    makeFighter(S.heroes[1], S.worldW - 240, -1, S.names[1], 1, 1, 100),
  ];
  applyStyle(S.f[0], S.style);
  S.rep = 50;
  S.pendingSpare = false;
  S.spareResult = null;
}

export function startMatch(S: SimState): void {
  S.wins = [0, 0];
  S.round = 1;
  S.matchWinner = -1;
  startRound(S);
}

export function startRound(S: SimState): void {
  S.seed = (S.seed + 0x9e3779b9) >>> 0;
  // Round 1 of a campaign level uses the handcrafted arena; later rounds get the
  // legacy "fresh random arena every round" treatment, seeded deterministically.
  const a = S.levelDef && S.round === 1 ? levelArena(S.levelDef) : genArena((S.seed ^ (S.round * 7919)) >>> 0);
  S.worldW = a.worldW;
  S.plats = a.plats;
  const d = diffAt(S.diff);
  const enemy = S.levelDef?.enemy;
  S.f = [
    makeFighter(S.heroes[0], 240, 1, S.names[0], 1, 1, 100),
    makeFighter(
      S.heroes[1],
      S.worldW - 240,
      -1,
      S.names[1],
      S.vsBot ? (enemy?.spd ?? d.spd) : 1,
      S.vsBot ? (enemy?.mul ?? d.mul) : 1,
      S.vsBot && enemy ? enemy.hp : 100,
    ),
  ];
  applyStyle(S.f[0], S.style);
  S.pr = [];
  S.ev = [];
  S.pIn = [{ ...EMPTY_IN }, { ...EMPTY_IN }];
  S.timer = S.roundTime;
  S.first = rnd(S) < 0.5 ? 0 : 1;
  S.f[other(S.first)].lock = 0.8;
  S.bot = { t: 0, act: "approach", hold: 0 };
  S.pendingSpare = false;
  S.spareResult = null;
  S.phase = "intro";
  S.phaseT = 1.6;
  S.banner = `RONDE ${S.round}`;
  S.sub = `${S.names[S.first]} dapat serangan pertama!`;
}

/* -------------------------------- physics -------------------------------- */

export function floorAt(S: SimState, f: Fighter): number {
  let fy = GROUND;
  for (const p of S.plats) {
    if (f.x >= p.x - 6 && f.x <= p.x + p.w + 6 && p.y >= f.y - 1 && p.y < fy) fy = p.y;
  }
  return fy;
}

export function physics(S: SimState, f: Fighter, dt: number): void {
  if (f.onG) {
    const fy = floorAt(S, f);
    if (f.y < fy - 0.5) {
      f.onG = false;
      f.vy = 0;
    } else {
      f.y = fy;
    }
  }
  if (!f.onG) {
    const px = f.y;
    f.vy += GRAV * dt;
    f.y += f.vy * dt;
    if (f.vy > 0) {
      for (const p of S.plats) {
        if (px <= p.y + 0.01 && f.y >= p.y && f.x >= p.x - 6 && f.x <= p.x + p.w + 6) {
          f.y = p.y;
          f.vy = 0;
          f.onG = true;
          S.ev.push({ k: "land", x: f.x, y: f.y });
          break;
        }
      }
      if (!f.onG && f.y >= GROUND) {
        f.y = GROUND;
        f.vy = 0;
        f.onG = true;
        S.ev.push({ k: "land", x: f.x, y: f.y });
      }
    }
  }
}

/* -------------------------------- combat --------------------------------- */

export function hit(S: SimState, attI: Side, base: number, kb: number, mods: CheatFlags | null): void {
  const att = S.f[attI];
  const def = S.f[other(attI)];
  const defGod = !!mods?.god && other(attI) === 0;
  const oh = !!mods?.onehit && attI === 0;
  let dmg = Math.max(1, Math.round(base * att.mul * (def.blk ? 0.2 : 1) * (oh ? 99 : 1)));
  if (defGod) dmg = 0;
  def.hp = Math.max(0, def.hp - dmg);
  def.flash = 0.18;
  def.x = clamp(def.x + att.face * kb * (def.blk ? 0.4 : 1), 24, S.worldW - 24);
  att.focus = Math.min(att.focusMax, att.focus + (def.blk ? FOCUS_GAIN_BLOCK : FOCUS_GAIN_HIT));
  S.ev.push({ k: def.blk ? "block" : "hit", x: def.x, y: def.y - 52, d: dmg, c: att.color });
  if (def.hp <= 0) ko(S, attI);
}

/** Applies the spare/finish choice after a KO; reputation moves either way. */
export function resolveSpare(S: SimState, choice: "spare" | "finish"): void {
  if (!S.pendingSpare) return;
  S.pendingSpare = false;
  S.spareResult = choice;
  if (choice === "spare") {
    S.rep = clamp(S.rep + 12, 0, 100);
    S.sub = "Lawan disadarkan. Reputasimu naik.";
  } else {
    S.rep = clamp(S.rep - 10, 0, 100);
    S.sub = "Lawan dikalahkan. Warga mulai segan, bukan hormat.";
  }
}

export function ko(S: SimState, winner: Side): void {
  if (S.phase !== "fight") return;
  const loser = S.f[other(winner)];
  S.wins[winner]++;
  S.matchWinner = S.wins[winner] >= S.winsNeeded ? winner : -1;
  loser.ko = true;
  loser.blk = false;
  loser.atk = null;
  loser.frz = 0;
  loser.dash = 0;
  loser.vy = -300;
  loser.onG = false;
  S.pr = [];
  S.pIn = [{ ...EMPTY_IN }, { ...EMPTY_IN }];
  S.phase = "ko";
  S.phaseT = winner === 0 ? 2.4 : 1.25;
  S.pendingSpare = winner === 0;
  S.spareResult = null;
  S.banner = "K.O.!";
  S.sub = winner === 0 ? "G Sadarkan \u00b7 F Kalahkan" : `${S.names[winner]} memenangkan ronde ${S.round}`;
  S.ev.push({ k: "ko", x: loser.x, y: loser.y - 40 });
}

export function fighterStep(
  S: SimState,
  i: Side,
  input: InputState,
  dt: number,
  mods: CheatFlags | null,
): void {
  const f = S.f[i];
  const op = S.f[other(i)];
  const style = i === 0 ? styleAt(f.style) : null;
  f.flash = Math.max(0, f.flash - dt);
  f.spPose = Math.max(0, f.spPose - dt);
  f.cd = Math.max(0, f.cd - dt);
  f.sp = Math.max(0, f.sp - dt);
  f.lock = Math.max(0, f.lock - dt);
  f.comboT = Math.max(0, f.comboT - dt);
  if (f.comboT <= 0) f.combo = -1;
  f.stam = Math.min(
    f.stamMax,
    f.stam + dt * (f.blk ? STAM_REGEN_BLOCK : STAM_REGEN) * (style?.regenMul ?? 1),
  );
  if (mods?.nocd && i === 0) {
    f.sp = 0;
    f.focus = f.focusMax;
  }
  if (f.frz > 0) {
    f.frz -= dt;
    f.blk = false;
    f.atk = null;
    physics(S, f, dt);
    S.pIn[i] = { ...input };
    return;
  }
  if (f.dash > 0) {
    f.dash -= dt;
    f.x = clamp(f.x + f.face * 900 * dt, 24, S.worldW - 24);
    S.ev.push({ k: "trail", x: f.x, y: f.y - 30, c: f.color });
    if (!f.dashHit && Math.abs(f.x - op.x) < 40 && Math.abs(f.y - op.y) < 74) {
      f.dashHit = true;
      hit(S, i, heroAt(f.hero).spDmg, 26, mods);
    }
    physics(S, f, dt);
    S.pIn[i] = { ...input };
    return;
  }
  const prev = S.pIn[i] ?? EMPTY_IN;
  const jPress = input.j && !prev.j;
  const sPress = input.s && !prev.s;
  S.pIn[i] = {
    l: !!input.l,
    r: !!input.r,
    j: !!input.j,
    a: !!input.a,
    b: !!input.b,
    s: !!input.s,
    spare: false,
    finish: false,
  };
  physics(S, f, dt);
  f.blk = !!input.b && f.onG && !f.atk;
  let mv = (input.r ? 1 : 0) - (input.l ? 1 : 0);
  if (f.blk) mv = 0;
  const spd = f.spd * (mods?.speed && i === 0 ? 1.55 : 1) * (f.onG ? 1 : 0.82);
  if (mv !== 0) {
    f.x = clamp(f.x + mv * spd * dt, 24, S.worldW - 24);
    f.walk += dt;
    if (!f.atk) f.face = mv;
  } else if (!f.atk) {
    f.face = op.x >= f.x ? 1 : -1;
  }
  if (jPress && f.onG && !f.atk) {
    f.vy = -JUMPV;
    f.onG = false;
    S.ev.push({ k: "dust", x: f.x, y: f.y });
  }
  if (input.a && f.cd <= 0 && !f.atk && !f.blk && f.lock <= 0) {
    const next = (f.combo + 1) % COMBO.length;
    const kind = COMBO[next] ?? "punch";
    const m = MOVES[kind];
    if (f.stam >= STAM_COST[kind]) {
      f.stam -= STAM_COST[kind];
      f.combo = next;
      f.atk = { kind, t: 0, hit: false, step: f.combo };
      f.cd = m.wind + m.act + m.rec + m.gap;
      f.comboT = 1;
      f.face = op.x >= f.x ? 1 : -1;
    }
  }
  if (sPress && f.sp <= 0 && f.focus >= FOCUS_COST && !f.atk && f.lock <= 0) {
    const h = heroAt(f.hero);
    f.sp = f.spMax;
    f.focus -= FOCUS_COST;
    f.spPose = 0.35;
    f.face = op.x >= f.x ? 1 : -1;
    if (h.key === "volt") {
      f.dash = 0.24;
      f.dashHit = false;
    } else {
      S.pr.push({
        o: i,
        x: f.x + f.face * 26,
        y: f.y - 46,
        vx: f.face * (h.key === "blaze" ? 360 : 260),
        kind: h.key,
        dmg: h.spDmg,
        dead: false,
      });
    }
    S.ev.push({ k: "sp", x: f.x, y: f.y - 46, c: f.color });
  }
  if (f.atk) {
    const m = MOVES[f.atk.kind];
    f.atk.t += dt;
    if (f.atk.t < m.wind + m.act) f.x = clamp(f.x + f.face * m.lunge * dt, 24, S.worldW - 24);
    if (!f.atk.hit && f.atk.t >= m.wind && f.atk.t <= m.wind + m.act) {
      const dx = op.x - f.x;
      if (dx * f.face > -12 && Math.abs(dx) <= m.reach && Math.abs(op.y - f.y) < 74) {
        f.atk.hit = true;
        const styleMul = style ? (f.atk.kind === "punch" ? style.punchMul : style.kickMul) : 1;
        hit(S, i, m.dmg * styleMul, m.kb, mods);
      }
    }
    if (f.atk.t >= m.wind + m.act + m.rec) f.atk = null;
  }
}

export function stepSim(
  S: SimState,
  ins: readonly InputState[],
  dt: number,
  mods: CheatFlags | null,
): void {
  S.t += dt;
  S.ev = [];
  if (S.phase === "intro") {
    S.phaseT -= dt;
    if (S.phaseT <= 0) {
      S.phase = "fight";
      S.banner = "";
      S.sub = "";
    }
    return;
  }
  if (S.phase === "ko") {
    const choice = ins[0] ?? EMPTY_IN;
    if (S.pendingSpare) {
      if (choice.spare) resolveSpare(S, "spare");
      else if (choice.finish) resolveSpare(S, "finish");
    }
    S.phaseT -= dt;
    for (const f of S.f) physics(S, f, dt * 0.4);
    if (S.phaseT <= 0) {
      S.pendingSpare = false;
      if (S.matchWinner >= 0) {
        S.phase = "matchend";
        S.banner = "";
        S.sub = "";
      } else {
        S.phase = "roundend";
        S.phaseT = 2;
        S.banner = S.sub;
        S.sub = "Ronde berikutnya...";
      }
    }
    return;
  }
  if (S.phase === "roundend") {
    S.phaseT -= dt;
    if (S.phaseT <= 0) {
      S.round++;
      startRound(S);
    }
    return;
  }
  if (S.phase !== "fight") return;
  S.timer -= dt;
  fighterStep(S, 0, ins[0] ?? EMPTY_IN, dt, mods);
  if (S.phase === "fight") fighterStep(S, 1, ins[1] ?? EMPTY_IN, dt, mods);
  for (const p of S.pr) {
    p.x += p.vx * dt;
    const target = S.f[other(p.o)];
    if (!p.dead && target.hp > 0 && Math.abs(p.x - target.x) < 26 && Math.abs(p.y - (target.y - 46)) < 46) {
      p.dead = true;
      const god = !!mods?.god && other(p.o) === 0;
      hit(S, p.o, p.dmg, 18, mods);
      if (p.kind === "frost" && target.hp > 0 && S.phase === "fight" && !god) {
        target.frz = 1.1;
        S.ev.push({ k: "freeze", x: target.x, y: target.y - 40 });
      }
    }
    if (p.x < -40 || p.x > S.worldW + 40) p.dead = true;
  }
  S.pr = S.pr.filter((p) => !p.dead);
  if (S.timer <= 0 && S.phase === "fight") {
    const r0 = S.f[0].hp / S.f[0].maxHp;
    const r1 = S.f[1].hp / S.f[1].maxHp;
    ko(S, r0 === r1 ? (rnd(S) < 0.5 ? 0 : 1) : r0 > r1 ? 0 : 1);
  }
}

/* --------------------------------- bot AI --------------------------------- */

/** Simple bot: approach, hold attack, reactively block/jump, use special. */
export function botInput(S: SimState, dt: number): InputState {
  const input: InputState = { ...EMPTY_IN };
  const f = S.f[1];
  const op = S.f[0];
  const d = diffAt(S.diff);
  const B = S.bot;
  if (S.phase !== "fight" || f.hp <= 0 || f.frz > 0) return input;
  B.t -= dt;
  B.hold -= dt;
  const dist = Math.abs(f.x - op.x);
  const dir = op.x > f.x ? 1 : -1;
  const threat = S.pr.some(
    (p) => p.o === 0 && Math.sign(p.vx) === Math.sign(f.x - p.x) && Math.abs(p.x - f.x) < 170,
  );
  if (B.t <= 0) {
    B.t = d.react * (0.7 + rnd(S) * 0.7);
    const r = rnd(S);
    if (threat && r < 0.6) {
      B.act = r < 0.35 ? "jump" : "block";
      B.hold = 0.35;
    } else if (op.atk && dist < 95 && r < d.block) {
      B.act = "block";
      B.hold = 0.3 + rnd(S) * 0.3;
    } else if (f.sp <= 0 && f.focus >= FOCUS_COST && dist < 340 && r < d.sp) {
      B.act = "special";
    } else if (dist > 72) {
      B.act = r < 0.08 ? "jump" : "approach";
    } else {
      B.act = r < d.aggr ? "attack" : "approach";
      B.hold = 0.3 + rnd(S) * 0.35;
    }
  }
  if (B.act === "approach") {
    if (dist > 62) {
      input.l = dir < 0;
      input.r = dir > 0;
    }
  } else if (B.act === "attack") {
    input.a = B.hold > 0;
    if (dist > 54) {
      input.l = dir < 0;
      input.r = dir > 0;
    }
    if (B.hold <= 0) B.act = "approach";
  } else if (B.act === "block") {
    input.b = B.hold > 0;
    if (B.hold <= 0) B.act = "approach";
  } else if (B.act === "jump") {
    input.j = true;
    input.l = dir < 0;
    input.r = dir > 0;
    B.act = "approach";
  } else if (B.act === "special") {
    input.s = true;
    B.act = "approach";
  }
  return input;
}

/* -------------------------------- cheats --------------------------------- */

export function toggleCheat(cheats: CheatFlags, key: CheatKey): boolean {
  cheats[key] = !cheats[key];
  return cheats[key];
}

export function anyCheat(cheats: CheatFlags): boolean {
  return cheats.god || cheats.onehit || cheats.nocd || cheats.speed || cheats.botoff;
}

/** Full-heal cheat: only affects the player fighter. */
export function cheatHeal(S: SimState): void {
  if (S.phase !== "fight") return;
  S.f[0].hp = S.f[0].maxHp;
}

/** Instantly wins the current round (only during a fight). */
export function cheatWinRound(S: SimState): void {
  if (S.phase === "fight") ko(S, 0);
}

/* ---------------------------------- hint ---------------------------------- */

export function hintLine(S: SimState): string {
  const me = S.f[0];
  const foe = S.f[1];
  if (S.phase === "menu") return "Pilih jagoan & aliran, lalu mulai duel. Tahan SERANG untuk combo otomatis.";
  if (S.phase === "intro") return `Ronde ${S.round}: ${S.names[S.first]} dapat serangan pertama. Siap-siap!`;
  if (S.pendingSpare) return "Lawan tumbang! G untuk menyadarkan (reputasi naik) atau F untuk mengalahkan (reputasi turun).";
  if (S.phase === "ko" || S.phase === "roundend") return "Ronde selesai. Menang 2 ronde untuk juara (sesuai aturan level).";
  if (S.phase === "matchend") return S.matchWinner === 0 ? "Kamu juara! Lanjut ke level berikutnya atau ulangi." : "Kalah. Coba ganti jagoan, blokir lebih sering, atau ulangi level.";
  const dist = Math.abs(me.x - foe.x);
  if (me.stam < 20) return "Stamina tipis! Tahan blokir untuk memulihkannya lebih cepat, lalu serang lagi.";
  if (me.focus >= FOCUS_COST && me.sp <= 0) return "Fokus cukup! Tekan JURUS untuk melepas serangan spesial jagoanmu.";
  if (me.hp / me.maxHp < 0.3) return "HP rendah! Bertahan dengan TAHAN (blokir 80%) dan serang setelah lawan meleset.";
  if (foe.atk) return "Lawan menyerang - tahan blokir atau lompat menjauh!";
  if (me.sp <= 0) return "Jurus siap! Tekan JURUS untuk melepas serangan spesial jagoanmu.";
  if (dist > 220) return "Dekati lawan. Lompat melewati pijakan untuk bergerak cepat.";
  if (dist > 90) return "Masih jauh - maju terus, lalu tahan SERANG saat dekat.";
  return "Dekat! Tahan SERANG untuk combo pukulan-pukulan-tendangan, atau TAHAN untuk menangkis.";
}

/* ------------------------------ level checks ------------------------------ */

/** Structural problems with a level definition (empty = valid). */
export function levelProblems(level: StickmanLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!level.arena || !Array.isArray(level.arena.plats)) {
    problems.push("Arena platforms are missing.");
  } else {
    if (!Number.isFinite(level.arena.worldW) || level.arena.worldW < VW || level.arena.worldW > 4000) {
      problems.push(`Arena width ${level.arena.worldW} is out of range (${VW}-4000).`);
    }
    if (level.arena.plats.length < 1 || level.arena.plats.length > 8) {
      problems.push(`Arena needs 1-8 platforms, got ${level.arena.plats.length}.`);
    }
    for (const [index, p] of level.arena.plats.entries()) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.w)) {
        problems.push(`Platform ${index + 1} has non-finite coordinates.`);
        continue;
      }
      if (p.w < 40 || p.w > 400) problems.push(`Platform ${index + 1} width ${p.w} is out of range (40-400).`);
      if (p.x < 0 || p.x + p.w > level.arena.worldW) problems.push(`Platform ${index + 1} leaves the arena.`);
      if (p.y > GROUND - 20 || p.y < GROUND - MAX_JUMP_HEIGHT) {
        problems.push(`Platform ${index + 1} at y=${p.y} is not reachable from the ground.`);
      }
    }
  }
  const enemy = level.enemy;
  if (!enemy || !HEROES.some((hero) => hero.key === enemy.hero)) problems.push(`Unknown enemy hero "${enemy?.hero}".`);
  if (!enemy?.name?.trim()) problems.push("Enemy name is empty.");
  if (!Number.isInteger(enemy?.diff) || (enemy?.diff ?? -1) < 0 || (enemy?.diff ?? 9) > 2) {
    problems.push(`Enemy difficulty ${enemy?.diff} must be 0, 1 or 2.`);
  }
  if (!Number.isFinite(enemy?.hp) || (enemy?.hp ?? 0) < 40 || (enemy?.hp ?? 0) > 400) {
    problems.push(`Enemy HP ${enemy?.hp} is out of range (40-400).`);
  }
  if (!Number.isFinite(enemy?.spd) || (enemy?.spd ?? 0) < 0.5 || (enemy?.spd ?? 0) > 2) {
    problems.push(`Enemy speed ${enemy?.spd} is out of range (0.5-2).`);
  }
  if (!Number.isFinite(enemy?.mul) || (enemy?.mul ?? 0) < 0.5 || (enemy?.mul ?? 0) > 2.5) {
    problems.push(`Enemy damage multiplier ${enemy?.mul} is out of range (0.5-2.5).`);
  }
  if (!Number.isInteger(level.rules?.wins) || level.rules.wins < 1 || level.rules.wins > 3) {
    problems.push(`Rounds to win ${level.rules?.wins} must be 1-3.`);
  }
  if (!Number.isFinite(level.rules?.time) || level.rules.time < 20 || level.rules.time > 180) {
    problems.push(`Round time ${level.rules?.time} is out of range (20-180 seconds).`);
  }
  if (!Number.isInteger(level.seed) || level.seed < 0 || level.seed > 0xffffffff) {
    problems.push(`Seed ${level.seed} must be a uint32.`);
  }
  return problems;
}

/**
 * Real-time duel solvability: the ground lane is always open and every
 * platform is within jump height (checked above), while enemy HP/speed/damage
 * are capped by levelProblems. That leaves a real path to a round win for a
 * skilled player, so a structurally valid level is considered solvable.
 */
export function isLevelSolvable(level: StickmanLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  return level.rules.wins >= 1 && level.rules.time >= 20;
}

/* ------------------------------- jalanan mode ------------------------------ */

/**
 * "Jalanan" gauntlet: area progression absorbed from Pencak Silat. Each area
 * is three street fighters followed by a local boss, played as chained 1v1
 * duels with HP carried between bouts and +35 HP after each area.
 */
export interface JalananFoe {
  name: string;
  hero: HeroKey;
  hp: number;
  spd: number;
  mul: number;
  diff: number;
}

export interface JalananArea {
  name: string;
  minions: readonly JalananFoe[];
  boss: JalananFoe;
}

export const JALANAN_AREAS: readonly JalananArea[] = [
  {
    name: "Pasar",
    minions: [
      { name: "Preman Pasar", hero: "blaze", hp: 60, spd: 0.8, mul: 0.8, diff: 0 },
      { name: "Anak Pasar", hero: "frost", hp: 64, spd: 0.82, mul: 0.82, diff: 0 },
      { name: "Penjaga Pasar", hero: "volt", hp: 72, spd: 0.84, mul: 0.85, diff: 0 },
    ],
    boss: { name: "Mandor Pasar", hero: "volt", hp: 110, spd: 0.9, mul: 1, diff: 1 },
  },
  {
    name: "Terminal",
    minions: [
      { name: "Preman Terminal", hero: "volt", hp: 70, spd: 0.85, mul: 0.85, diff: 1 },
      { name: "Calo Nakal", hero: "blaze", hp: 75, spd: 0.87, mul: 0.88, diff: 1 },
      { name: "Penjaga Terminal", hero: "frost", hp: 80, spd: 0.89, mul: 0.9, diff: 1 },
    ],
    boss: { name: "Raja Terminal", hero: "blaze", hp: 130, spd: 0.95, mul: 1.1, diff: 1 },
  },
  {
    name: "Pelabuhan",
    minions: [
      { name: "Preman Pelabuhan", hero: "frost", hp: 80, spd: 0.9, mul: 0.9, diff: 2 },
      { name: "Anak Buah Galak", hero: "volt", hp: 85, spd: 0.92, mul: 0.92, diff: 2 },
      { name: "Penjaga Dermaga", hero: "blaze", hp: 92, spd: 0.94, mul: 0.95, diff: 2 },
    ],
    boss: { name: "Mandor Pelabuhan", hero: "volt", hp: 160, spd: 1, mul: 1.2, diff: 2 },
  },
];

/** Bouts per area: three minions then the boss. */
export const JALANAN_BOUTS = 4;

export function jalananArea(index: number): JalananArea {
  return JALANAN_AREAS[clamp(Math.trunc(index) || 0, 0, JALANAN_AREAS.length - 1)] ?? JALANAN_AREAS[0]!;
}

export function jalananIsBoss(boutIndex: number): boolean {
  return boutIndex >= JALANAN_BOUTS - 1;
}

/** Builds the level definition for one gauntlet bout. */
export function jalananLevel(areaIndex: number, boutIndex: number): StickmanLevel {
  const area = jalananArea(areaIndex);
  const bout = clamp(Math.trunc(boutIndex) || 0, 0, JALANAN_BOUTS - 1);
  const boss = bout >= area.minions.length;
  const foe = boss ? area.boss : (area.minions[bout] ?? area.minions[0]!);
  const seed = (((areaIndex + 1) * 0x9e3779b9 + bout * 0x85ebca6b) >>> 0) || 1;
  return {
    id: areaIndex * JALANAN_BOUTS + bout + 1,
    name: `${area.name} ${bout + 1}/${JALANAN_BOUTS} \u00b7 ${foe.name}`,
    arena: genArena(seed),
    enemy: { hero: foe.hero, name: foe.name, diff: foe.diff, hp: foe.hp, spd: foe.spd, mul: foe.mul },
    rules: { wins: 1, time: boss ? 75 : 55 },
    seed,
  };
}
