/*
 * Pure Ship Combat rules, ported from Gaming/ship-combat.js.
 *
 * The legacy game is an arcade naval battle: sail a ship along a scrolling sea,
 * aim the turret and sink raider waves with shells, torpedoes, depth charges,
 * landing craft and air strikes. This file keeps the legacy constants, the
 * seeded wave generator, the campaign-wave builder and the solo simulation.
 * No Phaser, no DOM: the scene, the campaign validator and the unit tests share
 * it. The online duel of the legacy file is deferred to the shared room layer.
 */

/* ------------------------------- constants ------------------------------- */

export const W = 640;
export const H = 400;
export const WATER = 250;
export const GRAV = 240;
/** Side-scrolling world width (solo). */
export const SEA_W = 1600;
/** Set-sail animation seconds. */
export const SAIL_DUR = 2.2;
export const SHELL_V = 330;
export const FOE_SHELL_V = 320;
export const TORP_V = 260;

export type ShipKey = "frigate" | "destroyer" | "submarine" | "lsd" | "carrier";
export type SpecialKind = "torpedo" | "depth" | "dive" | "craft" | "strike";

export interface ShipSpec {
  label: string;
  hp: number;
  armor: number;
  spd: number;
  gun: number;
  grate: number;
  special: SpecialKind;
  sDmg: number;
  sCd: number;
  col: string;
  blurb: string;
}

export const SHIPS: Record<ShipKey, ShipSpec> = {
  frigate: {
    label: "Frigate",
    hp: 110,
    armor: 3,
    spd: 120,
    gun: 16,
    grate: 1.6,
    special: "torpedo",
    sDmg: 32,
    sCd: 3.0,
    col: "#67e8f9",
    blurb: "Balanced hull - torpedo special",
  },
  destroyer: {
    label: "Destroyer",
    hp: 140,
    armor: 5,
    spd: 100,
    gun: 20,
    grate: 1.9,
    special: "depth",
    sDmg: 26,
    sCd: 3.2,
    col: "#fbbf24",
    blurb: "Heavy guns - depth-charge salvo",
  },
  submarine: {
    label: "Submarine",
    hp: 90,
    armor: 2,
    spd: 80,
    gun: 30,
    grate: 2.4,
    special: "dive",
    sDmg: 0,
    sCd: 6.0,
    col: "#a5b4fc",
    blurb: "Torpedo primary - dive special",
  },
  lsd: {
    label: "Dock Landing Ship",
    hp: 180,
    armor: 6,
    spd: 70,
    gun: 14,
    grate: 2.2,
    special: "craft",
    sDmg: 24,
    sCd: 6.0,
    col: "#f9a8d4",
    blurb: "Tanky hull - explosive landing craft",
  },
  carrier: {
    label: "Aircraft Carrier",
    hp: 200,
    armor: 7,
    spd: 60,
    gun: 10,
    grate: 2.6,
    special: "strike",
    sDmg: 42,
    sCd: 8.0,
    col: "#86efac",
    blurb: "Flagship hull - air strike",
  },
};

export const SHIP_KEYS: readonly ShipKey[] = ["frigate", "destroyer", "submarine", "lsd", "carrier"];

/** Player-facing names for each special weapon, used by the Shipyard table. */
export const SPECIAL_LABEL: Record<SpecialKind, string> = {
  torpedo: "TORPEDO",
  depth: "DEPTH CHARGE",
  dive: "DIVE",
  craft: "LANDING CRAFT",
  strike: "AIR STRIKE",
};

/* One single enemy archetype - difficulty scales by wave, never by type. */
export const ENEMY = {
  label: "Raider",
  armor: 2,
  spd: 95,
  col: "#fb923c",
  band: [150, 330] as const,
};

export const CHEATS = [
  { id: "god", label: "God mode - immune to damage" },
  { id: "rapid", label: "Rapid fire - 4x gun speed" },
  { id: "instant", label: "Instant special - no cooldown" },
  { id: "power", label: "Overcharged - 3x damage" },
  { id: "slow", label: "Slow raiders - half speed, lazy guns" },
] as const;

export type CheatId = (typeof CHEATS)[number]["id"];
export type Cheats = Record<CheatId, boolean>;

export function newCheats(): Cheats {
  return { god: false, rapid: false, instant: false, power: false, slow: false };
}

/* --------------------------------- helpers -------------------------------- */

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

export function num(v: number | undefined | null, d: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : d;
}

export function aimClamp(a: number | undefined): number {
  return clamp(num(a, 0.5), 0.12, 1.25);
}

export function easeOut(t: number): number {
  const k = clamp(num(t, 0), 0, 1);
  return 1 - Math.pow(1 - k, 3);
}

export function effDamage(dmg: number | undefined, armor: number | undefined): number {
  const d = num(dmg, 0);
  if (d <= 0) return 0;
  return Math.max(1, Math.round((d * 10) / (10 + Math.max(0, num(armor, 0)))));
}

export type WeaponKind = "shell" | "bomb" | "torpedo" | "depth";

/** Shells and bombs miss a dived submarine; torpedoes and depth blasts do not. */
export function canHit(weapon: WeaponKind, dived: boolean): boolean {
  if (weapon === "shell" || weapon === "bomb") return !dived;
  if (weapon === "torpedo" || weapon === "depth") return true;
  return false;
}

export function bandDir(dist: number): number {
  const d = Math.max(0, num(dist, ENEMY.band[0]));
  if (d < ENEMY.band[0]) return 1;
  if (d > ENEMY.band[1]) return -1;
  return 0;
}

export interface ShellLike {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export function shellStep<T extends ShellLike>(s: T, dt: number): T {
  const d = num(dt, 0);
  if (d > 0) {
    s.x += s.vx * d;
    s.vy += GRAV * d;
    s.y += s.vy * d;
  }
  return s;
}

export interface TorpedoLike {
  x: number;
  y: number;
  vx: number;
  arm: number;
}

export function torpedoStep<T extends TorpedoLike>(tp: T, dt: number): T {
  const d = num(dt, 0);
  if (d > 0) {
    tp.x += tp.vx * d;
    tp.y = WATER + 16;
    tp.arm = num(tp.arm, 0) + d;
  }
  return tp;
}

export function turretGeom(x: number, a: number, flip: boolean): { bx: number; by: number } {
  const dir = flip ? -1 : 1;
  return { bx: x + dir * Math.cos(a) * 20, by: WATER - 18 - Math.sin(a) * 20 };
}

export function hullCy(p: { ship: ShipKey; dived: boolean }): number {
  return p.ship === "submarine" ? (p.dived ? WATER + 16 : WATER + 4) : WATER - 4;
}

export function deepCy(p: { ship: ShipKey; dived: boolean }): number {
  return p.ship === "submarine" ? (p.dived ? WATER + 16 : WATER + 8) : WATER + 2;
}

export function rollFirst(r: () => number): number {
  return r() < 0.5 ? 0 : 1;
}

export function rollSides(r: () => number): [number, number] {
  return r() < 0.5 ? [0, 1] : [1, 0];
}

/* ------------------------------ seeded RNG ------------------------------- */

/** Legacy mulberry32 stream; never Math.random for level data. */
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

/* ------------------------------ wave data -------------------------------- */

export interface WaveFoe {
  x: number;
  hp: number;
  maxHp: number;
  aim: number;
  cd: number;
  torpCd: number;
  wake: number;
  boss?: boolean;
}

/** Generated wave payload (legacy generateWave return shape). */
export interface GeneratedWave {
  foes: WaveFoe[];
  hp: number;
  gun: number;
  rate: number;
  count: number;
  solvable: boolean;
  margin: number;
}

/** A complete mission payload: generated stats plus campaign metadata. */
export interface WaveDefinition extends GeneratedWave {
  name: string;
  endless: boolean;
  boss: boolean;
  torp: number;
}

/** One handcrafted LEVELS row from the legacy file. */
export interface LegacyWaveRow {
  name: string;
  foes: number;
  hp: number;
  gun: number;
  rate: number;
  aim: number;
  gap: number;
  torp: number;
  boss?: boolean;
}

/** Player damage per second used by the legacy solvability budget. */
export function playerDps(spec: ShipSpec): number {
  return (
    (spec.gun / spec.grate + (spec.sDmg > 0 ? spec.sDmg / spec.sCd : 0)) *
    (10 / (10 + ENEMY.armor)) *
    0.7
  );
}

export interface WaveBudget {
  tKill: number;
  tDie: number;
  ok: boolean;
  margin: number;
}

/** Legacy budget(): estimated time-to-clear must stay under time-to-sink. */
export function waveBudget(wave: Pick<GeneratedWave, "count" | "hp" | "gun" | "rate">, shipKey: ShipKey): WaveBudget {
  const spec = SHIPS[shipKey];
  const pDps = playerDps(spec);
  const shooters = Math.min(wave.count, 2);
  const tKill = (wave.hp * wave.count) / Math.max(1, pDps);
  const eDps = shooters * (wave.gun / wave.rate) * (10 / (10 + spec.armor)) * 0.5;
  const tDie = spec.hp / Math.max(0.5, eDps);
  return { tKill, tDie, ok: tKill < tDie * 0.8, margin: tDie / Math.max(0.1, tKill) };
}

/**
 * Random wave generator with a solvability budget, ported from the legacy game.
 * Level 101+ hands off to this generator.
 */
export function generateWave(wave: number, seed: number, shipKey: ShipKey): GeneratedWave {
  const r = rng(seed >>> 0);
  const wv = Math.max(1, Math.round(num(wave, 1)));
  let count = clamp(1 + Math.floor((wv + 1) / 2) + (r() < 0.3 ? 1 : 0), 1, 5);
  let hp = Math.round(52 + wv * 9 + r() * 14);
  let gun = Math.round(9 + wv * 1.15);
  let rate = Math.max(1.2, 2.35 - wv * 0.06);

  const budget = (): WaveBudget => waveBudget({ count, hp, gun, rate }, shipKey);
  let guard = 0;
  while (!budget().ok && guard++ < 40) {
    hp = Math.max(30, Math.round(hp * 0.9));
    gun = Math.max(5, Math.round(gun * 0.92));
    rate = Math.min(3, rate * 1.05);
    if (guard % 4 === 0 && count > 1) count -= 1;
  }

  const foes: WaveFoe[] = [];
  let x = 640 + r() * 60;
  for (let i = 0; i < count; i += 1) {
    foes.push({
      x: clamp(x, 600, SEA_W - 60),
      hp,
      maxHp: hp,
      aim: 0.45 + r() * 0.2,
      cd: 1.2 + r() * 1.4,
      torpCd: 5 + r() * 4,
      wake: i * 1.7,
    });
    x += 90 + r() * 70;
  }
  const b = budget();
  return { foes, hp, gun, rate, count, solvable: b.ok, margin: b.margin };
}

/** Turns one handcrafted LEVELS row into the same wave shape generateWave returns. */
export function buildCampaignWave(level: LegacyWaveRow, n: number): WaveDefinition {
  const count = clamp(Math.round(num(level.foes, 1)), 1, 12);
  const hp = Math.max(1, Math.round(num(level.hp, 50)));
  const torp = Math.max(0, num(level.torp, 0));
  const gap = num(level.gap, 24);
  const foes: WaveFoe[] = [];
  let x = 620;
  for (let i = 0; i < count; i += 1) {
    foes.push({
      x: clamp(x, 600, SEA_W - 60),
      hp,
      maxHp: hp,
      aim: clamp(num(level.aim, 0.45) + i * 0.015, 0.12, 1.25),
      cd: 1.2 + i * 0.55,
      torpCd: torp > 0 ? torp + i * 0.9 : 0,
      wake: i * 1.7,
      boss: Boolean(level.boss),
    });
    x += 90 + gap;
  }
  return {
    foes,
    hp,
    gun: num(level.gun, 10),
    rate: Math.max(0.8, num(level.rate, 2.2)),
    count,
    solvable: true,
    margin: Number.POSITIVE_INFINITY,
    torp,
    name: level.name || `Mission ${n}`,
    endless: false,
    boss: Boolean(level.boss),
  };
}

/* ---------------------------- level validation ---------------------------- */

/**
 * Structural problems with one mission payload (empty = valid). The
 * handcrafted table is the legacy data, so this checks sane bounds instead of a
 * new difficulty guard that would reject the original campaign.
 */
export function levelProblems(def: WaveDefinition): string[] {
  const problems: string[] = [];
  if (typeof def.name !== "string" || !def.name.trim()) problems.push("Mission name is empty.");
  if (!Number.isFinite(def.hp) || def.hp <= 0) problems.push("Raider hull must be a positive number.");
  if (!Number.isFinite(def.gun) || def.gun <= 0) problems.push("Raider gun damage must be positive.");
  if (!Number.isFinite(def.rate) || def.rate < 0.8) problems.push("Raider fire rate must be at least 0.8 s.");
  if (!Number.isFinite(def.torp) || def.torp < 0) problems.push("Raider torpedo interval cannot be negative.");
  if (!Number.isInteger(def.count) || def.count < 1 || def.count > 12) problems.push("Mission raider count must be 1-12.");
  if (def.count !== def.foes.length) problems.push("Mission raider count must match the spawn table.");
  if (def.foes.length < 1 || def.foes.length > 12) problems.push("A mission needs 1-12 raiders.");
  for (const foe of def.foes) {
    if (!Number.isFinite(foe.x) || foe.x < 0 || foe.x > SEA_W) problems.push("Raider x is outside the sea.");
    if (!Number.isFinite(foe.hp) || foe.hp <= 0) problems.push("Raider hp must be positive.");
    if (!Number.isFinite(foe.maxHp) || foe.maxHp < foe.hp) problems.push("Raider maxHp must cover hp.");
    if (!Number.isFinite(foe.aim) || foe.aim < 0.12 || foe.aim > 1.25)
      problems.push("Raider aim is outside the turret clamp.");
    if (!Number.isFinite(foe.cd) || foe.cd < 0) problems.push("Raider cooldown cannot be negative.");
    if (!Number.isFinite(foe.torpCd) || foe.torpCd < 0) problems.push("Raider torpedo cooldown cannot be negative.");
    if (!Number.isFinite(foe.wake) || foe.wake < 0) problems.push("Raider wake cannot be negative.");
  }
  return problems;
}

/**
 * Kite margin: a mission is considered winnable when the best ship's
 * estimated time-to-clear is at most this many times its time-to-sink. The sea
 * is 1600 px wide, shells are dodgeable and a clear repairs 20% hull, so a
 * long fight is still winnable; the margin only rejects absurd data.
 */
export const SOLVE_MARGIN = 6;

export function isLevelSolvable(def: WaveDefinition): boolean {
  if (levelProblems(def).length > 0) return false;
  return SHIP_KEYS.some((key) => {
    const budget = waveBudget(def, key);
    return budget.tKill <= budget.tDie * SOLVE_MARGIN;
  });
}

/* -------------------------------- state ---------------------------------- */

export type Phase = "lobby" | "sailing" | "battle" | "cleared" | "over";

export interface PlayerState {
  ship: ShipKey;
  name: string;
  side: 0;
  x: number;
  hp: number;
  maxHp: number;
  aim: number;
  cd: number;
  sCd: number;
  dived: boolean;
  diveT: number;
  diveCd: number;
  wake: number;
  sailFrom: number;
  sailTo: number;
}

export interface FoeState extends WaveFoe {
  id: number;
  dead?: boolean;
}

export type ShellOwner = number | "e";

export interface ShellState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  who: ShellOwner;
  dmg: number;
  bomb?: boolean;
  dead?: boolean;
}

export interface TorpedoState {
  id: number;
  x: number;
  y: number;
  vx: number;
  arm: number;
  who: ShellOwner;
  dmg: number;
  dead?: boolean;
}

export interface ChargeState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuse: number;
  who: ShellOwner;
  dmg: number;
  dead?: boolean;
}

export interface CraftState {
  id: number;
  x: number;
  dir: number;
  who: ShellOwner;
  dmg: number;
  dead?: boolean;
}

export interface PlaneState {
  id: number;
  x: number;
  y: number;
  vx: number;
  who: ShellOwner;
  dmg: number;
  dropped: boolean;
  tx: number;
  dead?: boolean;
}

export type EffectKind = "boom" | "splash" | "muzzle" | "flash";

export interface EffectState {
  x: number;
  y: number;
  t: number;
  kind: EffectKind;
  color: string;
}

export interface ToastState {
  text: string;
  t: number;
  dur: number;
}

export interface WaveStats {
  gun: number;
  rate: number;
  torp: number;
}

export interface InputState {
  l: boolean;
  r: boolean;
  u: boolean;
  d: boolean;
  f: boolean;
}

export const NO_INPUT: InputState = { l: false, r: false, u: false, d: false, f: false };

export interface SoloState {
  mode: "solo";
  phase: Phase;
  wave: number;
  levelName: string;
  endless: boolean;
  score: number;
  best: number;
  newBest: boolean;
  nid: number;
  camX: number;
  sailT: number;
  wakeAcc: number;
  toast: ToastState | null;
  first: number;
  winner: number | null;
  reason: string;
  lastBonus: number;
  waveStats: WaveStats;
  players: PlayerState[];
  cheats: Cheats;
  cheatUsed: boolean;
  foes: FoeState[];
  shells: ShellState[];
  torps: TorpedoState[];
  charges: ChargeState[];
  crafts: CraftState[];
  planes: PlaneState[];
  effects: EffectState[];
}

export function fullPlayer(ship: ShipKey, name: string, x: number): PlayerState {
  const spec = SHIPS[ship] ?? SHIPS.frigate;
  return {
    ship,
    name,
    side: 0,
    x,
    hp: spec.hp,
    maxHp: spec.hp,
    aim: 0.5,
    cd: 0,
    sCd: 0,
    dived: false,
    diveT: 0,
    diveCd: 0,
    wake: 0,
    sailFrom: x,
    sailTo: x,
  };
}

export function blankArrays(st: SoloState): void {
  st.foes = [];
  st.shells = [];
  st.torps = [];
  st.charges = [];
  st.crafts = [];
  st.planes = [];
  st.effects = [];
}

export function createSoloState(name: string): SoloState {
  const st: SoloState = {
    mode: "solo",
    phase: "lobby",
    wave: 0,
    levelName: "",
    endless: false,
    score: 0,
    best: 0,
    newBest: false,
    nid: 1,
    camX: 0,
    sailT: 0,
    wakeAcc: 0,
    toast: null,
    first: 0,
    winner: null,
    reason: "",
    lastBonus: 0,
    waveStats: { gun: 10, rate: 2.2, torp: 0 },
    players: [fullPlayer("frigate", name || "Player", 40)],
    cheats: newCheats(),
    cheatUsed: false,
    foes: [],
    shells: [],
    torps: [],
    charges: [],
    crafts: [],
    planes: [],
    effects: [],
  };
  return st;
}

export function fx(st: SoloState, x: number, y: number, kind: EffectKind, color: string): void {
  if (st.effects.length > 60) st.effects.shift();
  st.effects.push({ x, y, t: 0, kind, color });
}

/** Loads one wave into the state and plays the set-sail intro. */
export function beginWave(st: SoloState, n: number, def: WaveDefinition, r: () => number): void {
  const prev = st.players[0];
  const ship = prev?.ship ?? "frigate";
  const wv = Math.max(1, Math.floor(Number(n) || 1));
  const oldWave = st.wave;
  blankArrays(st);
  st.wave = wv;
  st.levelName = def.name;
  st.endless = def.endless;
  st.waveStats = { gun: def.gun, rate: def.rate, torp: def.torp };
  st.foes = def.foes.map((f) => ({ ...f, id: st.nid++ }));
  const p = fullPlayer(ship, prev?.name || "Player", 40);
  if (wv === oldWave + 1 && prev && typeof prev.hp === "number" && prev.hp > 0) {
    p.hp = Math.min(p.maxHp, Math.round(prev.hp));
  }
  p.sailFrom = 40;
  p.sailTo = 260;
  st.players = [p];
  st.phase = "sailing";
  st.sailT = SAIL_DUR;
  st.camX = 0;
  st.wakeAcc = 0;
  st.first = rollFirst(r);
  st.winner = null;
  st.reason = "";
  st.newBest = false;
  st.toast = {
    text: `LEVEL ${wv} - ${def.endless ? "ENDLESS" : def.name.toUpperCase()}`,
    t: 0,
    dur: 2.0,
  };
}

/** Coin-flip handoff from the set-sail intro to the battle. */
export function startBattle(st: SoloState): void {
  st.phase = "battle";
  const p = st.players[0];
  if (!p) return;
  if (st.first === 0) {
    p.cd = 0;
    for (const f of st.foes) f.cd += 1.2;
    st.toast = { text: "Coin flip: you fire first!", t: 0, dur: 1.7 };
  } else {
    p.cd = 1.2;
    st.toast = { text: "Coin flip: raiders fire first!", t: 0, dur: 1.7 };
  }
}

export function nearestFoe(st: SoloState, x: number): FoeState | null {
  let best: FoeState | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const f of st.foes) {
    if (f.dead) continue;
    const distance = Math.abs(f.x - x);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = f;
    }
  }
  return best;
}

export function hurtFoe(st: SoloState, f: FoeState, dmg: number, weapon: WeaponKind): boolean {
  if (f.dead || !canHit(weapon, false)) return false;
  f.hp = Math.max(0, f.hp - effDamage(dmg, ENEMY.armor));
  fx(st, f.x, WATER - 8, "boom", "#f97316");
  if (f.hp <= 0) {
    f.dead = true;
    st.score += 20 + st.wave * 3;
    fx(st, f.x, WATER + 2, "boom", ENEMY.col);
    fx(st, f.x + 14, WATER + 6, "splash", "#e2e8f0");
  }
  return true;
}

export function hurtPlayer(st: SoloState, i: number, dmg: number, weapon: WeaponKind): boolean {
  const p = st.players[i];
  if (!p || p.hp <= 0 || !canHit(weapon, p.dived)) return false;
  if (i === 0 && st.cheats.god) {
    fx(st, p.x, WATER - 10, "muzzle", "#22d3ee");
    return false;
  }
  const spec = SHIPS[p.ship];
  p.hp = Math.max(0, p.hp - effDamage(dmg, spec.armor));
  fx(st, p.x, WATER - 8, "boom", "#ef4444");
  fx(st, 0, 0, "flash", "#ef4444");
  return true;
}

export function blast(
  st: SoloState,
  x: number,
  y: number,
  dmg: number,
  who: ShellOwner,
  weapon: WeaponKind,
): void {
  const radius = 58;
  fx(st, x, Math.min(y, WATER + 22), "boom", "#e2e8f0");
  if (who === 0) {
    for (const f of st.foes) {
      if (!f.dead && Math.hypot(f.x - x, WATER + 2 - y) < radius) hurtFoe(st, f, dmg, weapon);
    }
  } else {
    const p = st.players[0];
    if (p && Math.hypot(p.x - x, deepCy(p) - y) < radius) hurtPlayer(st, 0, dmg, weapon);
  }
}

export function firePrimary(st: SoloState, i: number): void {
  const p = st.players[i];
  if (!p || p.hp <= 0) return;
  const spec = SHIPS[p.ship];
  const dir = 1;
  const pow = st.cheats.power ? 3 : 1;
  if (p.ship === "submarine") {
    st.torps.push({ id: st.nid++, x: p.x + dir * 30, y: WATER + 16, vx: dir * TORP_V, arm: 0, who: i, dmg: spec.gun * pow });
  } else {
    const b = turretGeom(p.x, p.aim, false);
    st.shells.push({
      id: st.nid++,
      x: b.bx,
      y: b.by,
      vx: dir * Math.cos(p.aim) * SHELL_V,
      vy: -Math.sin(p.aim) * SHELL_V,
      who: i,
      dmg: spec.gun * pow,
    });
    fx(st, b.bx, b.by, "muzzle", "#fde047");
  }
  p.cd = spec.grate * (st.cheats.rapid ? 0.25 : 1);
}

export function doSpecial(st: SoloState, i: number): boolean {
  if (st.phase !== "battle") return false;
  const p = st.players[i];
  if (!p || p.hp <= 0) return false;
  const spec = SHIPS[p.ship];
  const ch = st.cheats;
  if (p.sCd > 0 && !ch.instant) return false;
  if (p.dived && spec.special !== "dive") return false;
  const dir = 1;
  const pow = ch.power ? 3 : 1;
  if (spec.special === "torpedo") {
    st.torps.push({ id: st.nid++, x: p.x + dir * 34, y: WATER + 16, vx: dir * 250, arm: 0, who: i, dmg: spec.sDmg * pow });
    p.sCd = spec.sCd;
  } else if (spec.special === "depth") {
    st.charges.push({ id: st.nid++, x: p.x + dir * 26, y: WATER - 10, vx: dir * 150, vy: -40, fuse: 1.3, who: i, dmg: spec.sDmg * pow });
    st.charges.push({ id: st.nid++, x: p.x + dir * 26, y: WATER - 10, vx: dir * 195, vy: -60, fuse: 1.55, who: i, dmg: spec.sDmg * pow });
    p.sCd = spec.sCd;
  } else if (spec.special === "dive") {
    if (p.dived || p.diveCd > 0) return false;
    p.dived = true;
    p.diveT = 4;
    fx(st, p.x, WATER, "splash", "#38bdf8");
  } else if (spec.special === "craft") {
    st.crafts.push({ id: st.nid++, x: p.x + dir * 30, dir, who: i, dmg: spec.sDmg * pow });
    p.sCd = spec.sCd;
  } else if (spec.special === "strike") {
    let tx = p.x + dir * 420;
    const target = nearestFoe(st, p.x);
    if (target) tx = target.x;
    st.planes.push({ id: st.nid++, x: p.x, y: 150, vx: dir * 200, who: i, dmg: spec.sDmg * pow, dropped: false, tx });
    p.sCd = spec.sCd;
  }
  if (ch.instant) p.sCd = 0;
  return true;
}

function foeShell(st: SoloState, f: FoeState, dmg: number, r: () => number): void {
  const b = turretGeom(f.x, f.aim, true);
  const a = Math.PI - f.aim + (r() - 0.5) * 0.08;
  st.shells.push({ id: st.nid++, x: b.bx, y: b.by, vx: Math.cos(a) * FOE_SHELL_V, vy: -Math.sin(a) * FOE_SHELL_V, who: "e", dmg });
  fx(st, b.bx, b.by, "muzzle", "#fb923c");
}

function stepFoes(st: SoloState, dt: number, r: () => number, ch: Cheats): void {
  const p = st.players[0];
  if (!p) return;
  const ws = st.waveStats;
  const spd = ENEMY.spd * (ch.slow ? 0.5 : 1);
  const rate = ws.rate * (ch.slow ? 1.8 : 1);
  const torpBase = Math.max(0, ws.torp || 0);
  for (let fi = 0; fi < st.foes.length; fi += 1) {
    const f = st.foes[fi];
    if (!f || f.dead) continue;
    f.wake = Math.max(0, (f.wake || 0) - dt);
    const dist = Math.abs(f.x - p.x);
    const dir = bandDir(dist);
    if (dir !== 0) f.x = clamp(f.x + dir * spd * dt, Math.max(p.x + 70, 380), SEA_W - 40);
    f.cd -= dt;
    if (f.wake <= 0 && f.cd <= 0 && dist < 560 && !p.dived) {
      f.cd = rate;
      const desired = clamp(0.22 + (dist / 640) * 0.55, 0.2, 0.9);
      f.aim += clamp(desired - f.aim, -dt, dt);
      foeShell(st, f, ws.gun, r);
    }
    /* Only the two lead raiders carry torpedo tubes - keeps salvos dodgeable. */
    if (torpBase > 0 && fi < 2) {
      f.torpCd -= dt;
      if (f.wake <= 0 && f.torpCd <= 0 && dist < 520) {
        f.torpCd = torpBase + r() * 2.5;
        st.torps.push({ id: st.nid++, x: f.x - 30, y: WATER + 16, vx: -240, arm: 0, who: "e", dmg: Math.round(ws.gun * 1.3) });
      }
    }
  }
}

function stepShells(st: SoloState, dt: number): void {
  for (const sh of st.shells) {
    if (sh.dead) continue;
    shellStep(sh, dt);
    if (sh.y > WATER + 2) {
      sh.dead = true;
      if (sh.bomb) blast(st, sh.x, WATER + 4, sh.dmg, sh.who, "bomb");
      else fx(st, sh.x, WATER + 2, "splash", "#7dd3fc");
      continue;
    }
    if (sh.x < -40 || sh.x > SEA_W + 40) {
      sh.dead = true;
      continue;
    }
    if (sh.who === "e") {
      const p = st.players[0];
      if (p && p.hp > 0 && canHit("shell", p.dived) && Math.hypot(p.x - sh.x, hullCy(p) - sh.y) < 34) {
        sh.dead = true;
        hurtPlayer(st, 0, sh.dmg, "shell");
      }
    } else {
      for (const f of st.foes) {
        if (f.dead) continue;
        if (Math.hypot(f.x - sh.x, WATER - 4 - sh.y) < 34) {
          sh.dead = true;
          hurtFoe(st, f, sh.dmg, "shell");
          break;
        }
      }
    }
  }
}

function stepTorps(st: SoloState, dt: number): void {
  for (const tp of st.torps) {
    if (tp.dead) continue;
    torpedoStep(tp, dt);
    if (tp.x < -40 || tp.x > SEA_W + 40) {
      tp.dead = true;
      continue;
    }
    if (tp.arm < 0.12) continue;
    if (tp.who === "e") {
      const p = st.players[0];
      if (p && p.hp > 0 && Math.abs(p.x - tp.x) < 30 && Math.abs(deepCy(p) - (WATER + 16)) < 26) {
        tp.dead = true;
        hurtPlayer(st, 0, tp.dmg, "torpedo");
      }
    } else {
      for (const f of st.foes) {
        if (f.dead) continue;
        /* Legacy hit test: the raider hull sits 2 px above the waterline, the torpedo 16 px
           below it; the vertical gap is always inside the 26 px tolerance. */
        if (Math.abs(f.x - tp.x) < 30 && Math.abs(WATER + 2 - (WATER + 16)) < 26) {
          tp.dead = true;
          hurtFoe(st, f, tp.dmg, "torpedo");
          break;
        }
      }
    }
  }
}

function stepCharges(st: SoloState, dt: number): void {
  for (const c of st.charges) {
    if (c.dead) continue;
    if (c.y < WATER + 6) c.vy += GRAV * 0.6 * dt;
    else {
      c.vy = 34;
      c.vx *= Math.max(0, 1 - 3 * dt);
    }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.fuse -= dt;
    if (c.fuse <= 0) c.dead = true;
    else if (c.who === 0) {
      for (const f of st.foes) {
        if (!f.dead && Math.hypot(f.x - c.x, WATER + 2 - c.y) < 40) {
          c.dead = true;
          break;
        }
      }
    }
    if (c.dead) {
      fx(st, c.x, Math.min(c.y, WATER + 22), "splash", "#e2e8f0");
      blast(st, c.x, c.y, c.dmg, c.who, "depth");
    }
  }
}

function stepCrafts(st: SoloState, dt: number): void {
  for (const cr of st.crafts) {
    if (cr.dead) continue;
    const target = nearestFoe(st, cr.x);
    if (target) cr.dir = Math.sign(target.x - cr.x) || cr.dir;
    cr.x += cr.dir * 95 * dt;
    if (target && target.hp > 0 && Math.abs(target.x - cr.x) < 34) {
      cr.dead = true;
      fx(st, cr.x, WATER + 2, "boom", "#f9a8d4");
      hurtFoe(st, target, cr.dmg, "shell");
    }
    if (cr.x < -40 || cr.x > SEA_W + 40) cr.dead = true;
  }
}

function stepPlanes(st: SoloState, dt: number): void {
  for (const pl of st.planes) {
    if (pl.dead) continue;
    pl.x += pl.vx * dt;
    const tx = pl.tx;
    if (!pl.dropped && Math.abs(pl.x - tx) < 26) {
      pl.dropped = true;
      st.shells.push({ id: st.nid++, x: pl.x, y: pl.y + 10, vx: pl.vx * 0.25, vy: 40, who: pl.who, dmg: pl.dmg, bomb: true });
    }
    if (pl.x < -60 || pl.x > SEA_W + 60) pl.dead = true;
  }
}

export function moveBounds(_st: SoloState, _p: PlayerState): [number, number] {
  return [40, SEA_W - 40];
}

export function stepBattle(st: SoloState, input: InputState, dt: number, r: () => number): void {
  const ch = st.cheats;
  const p = st.players[0];
  if (p && p.hp > 0) {
    const spec = SHIPS[p.ship];
    const dir = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    const b = moveBounds(st, p);
    p.x = clamp(p.x + dir * spec.spd * (p.dived ? 0.6 : 1) * dt, b[0], b[1]);
    if (!p.dived) {
      if (input.u) p.aim = aimClamp(p.aim + 1.1 * dt);
      if (input.d) p.aim = aimClamp(p.aim - 1.1 * dt);
    }
    if (p.dived) {
      p.diveT -= dt;
      if (p.diveT <= 0) {
        p.dived = false;
        p.diveCd = ch.instant ? 0 : spec.sCd;
        fx(st, p.x, WATER, "splash", "#e2e8f0");
      }
    } else if (p.diveCd > 0) {
      p.diveCd = Math.max(0, p.diveCd - dt);
    }
    p.sCd = Math.max(0, p.sCd - dt);
    p.cd -= dt;
    if (input.f && p.cd <= 0 && !(p.dived && p.ship !== "submarine")) firePrimary(st, 0);
    if (dir !== 0) {
      p.wake = (p.wake || 0) + dt;
      if (p.wake > 0.18) {
        p.wake = 0;
        fx(st, p.x - 26, WATER + 2, "splash", "#38bdf8");
      }
    }
  }

  stepFoes(st, dt, r, ch);
  stepShells(st, dt);
  stepTorps(st, dt);
  stepCharges(st, dt);
  stepCrafts(st, dt);
  stepPlanes(st, dt);
  st.shells = st.shells.filter((x) => !x.dead);
  st.torps = st.torps.filter((x) => !x.dead);
  st.charges = st.charges.filter((x) => !x.dead);
  st.crafts = st.crafts.filter((x) => !x.dead);
  st.planes = st.planes.filter((x) => !x.dead);
  st.foes = st.foes.filter((f) => !f.dead);

  const me = st.players[0];
  if (me && me.hp <= 0) {
    st.phase = "over";
    st.winner = null;
    st.reason =
      `Your ${SHIPS[me.ship].label} sank on level ${st.wave}` +
      (st.endless ? " (endless)" : ` - ${st.levelName || "unknown waters"}`) +
      ".";
    fx(st, me.x, WATER, "boom", "#f97316");
  } else if (me && st.foes.length === 0) {
    st.phase = "cleared";
    st.lastBonus = 100 + st.wave * 25;
    st.score += st.lastBonus;
    me.hp = Math.min(me.maxHp, me.hp + Math.round(me.maxHp * 0.2));
  }
}

export function stepWorld(st: SoloState, input: InputState, dt: number, r: () => number): SoloState {
  if (!(dt > 0)) return st;
  if (st.toast) {
    st.toast.t += dt;
    if (st.toast.t >= st.toast.dur) st.toast = null;
  }
  for (const f of st.effects) f.t += dt;
  st.effects = st.effects.filter((f) => f.t < 0.6);

  if (st.phase === "sailing") {
    st.sailT = Math.max(0, st.sailT - dt);
    const k = easeOut(1 - st.sailT / SAIL_DUR);
    for (const p of st.players) p.x = p.sailFrom + (p.sailTo - p.sailFrom) * k;
    st.wakeAcc += dt;
    if (st.wakeAcc > 0.1) {
      st.wakeAcc = 0;
      for (const p of st.players) fx(st, p.x - 30, WATER + 2, "splash", "#7dd3fc");
    }
    if (st.sailT <= 0) startBattle(st);
  } else if (st.phase === "battle") {
    stepBattle(st, input, dt, r);
  }

  const me = st.players[0];
  const mx = me && typeof me.x === "number" ? me.x : 200;
  const target = clamp(mx - 220, 0, SEA_W - W);
  st.camX += (target - st.camX) * Math.min(1, dt * 6);
  return st;
}
