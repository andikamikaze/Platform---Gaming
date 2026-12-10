/*
 * Pure Cats Wars rules: destructible terrain, cat physics, the 60-weapon
 * arsenal, projectile and walker simulation, bot AI and level checks, ported
 * from Gaming/cats-wars.js. No Phaser, no DOM: shared by the play session,
 * the Phaser scene, the campaign validator and unit tests.
 *
 * The battlefield is a 960x540 side view. Two teams of cats trade turns on a
 * destructible mask terrain; wind bends rockets, falling into the water kills,
 * and the campaign adds an enemy HP / turn budget on top.
 */

/* ------------------------------- constants ------------------------------- */

export const W = 960;
export const H = 540;
/** Water line: everything below is the sea. */
export const WL = H - 30;
/** Fixed simulation step (seconds). */
export const DT = 1 / 60;
export const GRAVITY = 0.2;
export const AIM_MIN = -60;
export const AIM_MAX = 85;
export const CAMPAIGN_LEVELS = 100;

export type RandomFn = () => number;

export interface TeamDef {
  name: string;
  color: string;
  shade: string;
}

export const TEAMS: readonly TeamDef[] = [
  { name: "Oranye", color: "#f97316", shade: "#ea580c" },
  { name: "Teal", color: "#0d9488", shade: "#0f766e" },
];

export const CAT_NAMES: readonly string[] = [
  "Mochi",
  "Luna",
  "Oreo",
  "Simba",
  "Milo",
  "Nala",
  "Tiger",
  "Kiki",
  "Boba",
  "Coco",
  "Felix",
  "Pixel",
  "Ziggy",
  "Momo",
  "Garfy",
  "Whiskers",
  "Shadow",
  "Storm",
  "Blaze",
  "Frost",
];

/* ------------------------------- weapons --------------------------------- */

export interface WeaponDef {
  id: string;
  name: string;
  icon: string;
  /** -1 = infinite. */
  ammo: number;
  line: number;
  category: string;
  description: string;
  shots?: number;
  damage?: number;
}

/** Full legacy arsenal (12 lines x 5 slots = 60 weapons). */
export const WEAPONS: readonly WeaponDef[] = [
  // Line 1: rockets & guided
  { id: "bazooka", name: "Bazoka", icon: "\u{1F680}", ammo: -1, line: 1, category: "projectile", description: "Rocket bent by the wind" },
  { id: "homing_missile", name: "Homing Missile", icon: "\u{1F3AF}", ammo: 2, line: 1, category: "homing", description: "Guided missile that chases a target" },
  { id: "mortar", name: "Mortar", icon: "\u{1F4A5}", ammo: 2, line: 1, category: "mortar", description: "Missile that bursts into mini-bombs" },
  { id: "homing_pigeon", name: "Homing Pigeon", icon: "\u{1F426}", ammo: 2, line: 1, category: "homing_power", description: "Stronger homing bird" },
  { id: "sheep_launcher", name: "Sheep Launcher", icon: "\u{1F411}", ammo: 3, line: 1, category: "sheep_launch", description: "Launch a sheep, press SPACE to blow it up" },

  // Line 2: grenades & melee
  { id: "grenade", name: "Grenade", icon: "\u{1F4A3}", ammo: 5, line: 2, category: "thrown", description: "Grenade, explodes after 3 seconds" },
  { id: "cluster_grenade", name: "Cluster Grenade", icon: "\u{1F9E8}", ammo: 3, line: 2, category: "cluster", description: "Bursts into small grenades" },
  { id: "banana", name: "Banana", icon: "\u{1F34C}", ammo: 2, line: 2, category: "banana", description: "Strong banana bomb, bursts into mini bananas" },
  { id: "battleaxe", name: "Battleaxe", icon: "\u{1FA93}", ammo: -1, line: 2, category: "melee", description: "Close-range melee weapon" },
  { id: "earthquake", name: "Earthquake", icon: "\u{1F30B}", ammo: 2, line: 2, category: "earthquake", description: "Shakes every cat on the map" },

  // Line 3: firearms
  { id: "shotgun", name: "Shotgun", icon: "\u{1F52B}", ammo: 6, line: 3, category: "firearm", description: "2 shots, 25 damage", shots: 2, damage: 25 },
  { id: "pistol", name: "Pistol", icon: "\u{1F52B}", ammo: 8, line: 3, category: "firearm", description: "6 shots, 3 damage", shots: 6, damage: 3 },
  { id: "uzi", name: "Uzi", icon: "\u{1F52B}", ammo: 4, line: 3, category: "firearm", description: "8 fast shots, 5 damage", shots: 8, damage: 5 },
  { id: "minigun", name: "Minigun", icon: "\u2699\uFE0F", ammo: 2, line: 3, category: "firearm", description: "15 brutal shots", shots: 15, damage: 4 },
  { id: "bow", name: "Bow", icon: "\u{1F3F9}", ammo: 6, line: 3, category: "firearm", description: "Medieval arrow, 2 shots 15 damage", shots: 2, damage: 15 },

  // Line 4: melee & push
  { id: "punch", name: "Punch", icon: "\u{1F44A}", ammo: -1, line: 4, category: "melee_push", description: "Punch and knock upward" },
  { id: "dragon_ball", name: "Dragon Ball", icon: "\u{1F409}", ammo: 3, line: 4, category: "melee_strong", description: "Strong shove, easy to throw into water" },
  { id: "kamikaze", name: "Kamikaze", icon: "\u2620\uFE0F", ammo: 1, line: 4, category: "suicide_dir", description: "Fly in 8 directions then explode" },
  { id: "suicide_bomb", name: "Suicide Bomb", icon: "\u{1F480}", ammo: 2, line: 4, category: "suicide_poison", description: "Explodes and poisons the enemy" },
  { id: "pusher", name: "Pusher", icon: "\u{1F449}", ammo: -1, line: 4, category: "push_light", description: "Small push" },

  // Line 5: placed & walkers
  { id: "dynamite", name: "Dynamite", icon: "\u{1F9E8}", ammo: 2, line: 5, category: "placed", description: "Drop dynamite, then run!" },
  { id: "mine", name: "Mine", icon: "\u{1F4A3}", ammo: 3, line: 5, category: "placed_delay", description: "Mine, explodes when stepped on" },
  { id: "sheep", name: "Sheep", icon: "\u{1F411}", ammo: 3, line: 5, category: "walker", description: "Walking sheep, press SPACE to blow it up" },
  { id: "super_sheep", name: "Super Sheep", icon: "\u{1F9B8}", ammo: 2, line: 5, category: "flyer", description: "Flying sheep you can steer" },
  { id: "mole_bomb", name: "Mole Bomb", icon: "\u{1F994}", ammo: 2, line: 5, category: "digger", description: "Mole that digs through the ground" },

  // Line 6: air strikes
  { id: "airstrike", name: "Air Strike", icon: "\u2708\uFE0F", ammo: 2, line: 6, category: "air", description: "Missiles from the sky" },
  { id: "napalm", name: "Napalm Strike", icon: "\u{1F525}", ammo: 2, line: 6, category: "air_fire", description: "Fire strike, bent by the wind" },
  { id: "postal_strike", name: "Postal Strike", icon: "\u{1F4EC}", ammo: 2, line: 6, category: "air_paper", description: "Exploding paper from the sky" },
  { id: "mine_rain", name: "Mine Rain", icon: "\u{1F4A3}", ammo: 2, line: 6, category: "air_mines", description: "Bouncing mines rain down" },
  { id: "mole_squad", name: "Mole Squadron", icon: "\u{1F994}", ammo: 2, line: 6, category: "air_moles", description: "Squad of digging moles" },

  // Line 7: utility
  { id: "blowtorch", name: "Blowtorch", icon: "\u{1F525}", ammo: 3, line: 7, category: "utility_dig", description: "Burn through terrain" },
  { id: "drill", name: "Drill", icon: "\u2692\uFE0F", ammo: 3, line: 7, category: "utility_hide", description: "Dig a hole to hide in" },
  { id: "beam", name: "Beam", icon: "\u{1F309}", ammo: 3, line: 7, category: "utility_bridge", description: "Build a bridge" },
  { id: "baseball_bat", name: "Baseball Bat", icon: "\u{1F3CF}", ammo: -1, line: 7, category: "melee_knockback", description: "Hard swing, sometimes a home run" },
  { id: "triple_beam", name: "Triple Beam", icon: "\u{1F309}", ammo: 2, line: 7, category: "utility_bridge3", description: "Three bridges at once" },

  // Line 8: mobility
  { id: "rope", name: "Rope", icon: "\u{1FA62}", ammo: 5, line: 8, category: "utility_rope", description: "Rope to swing with" },
  { id: "bungee", name: "Bungee", icon: "\u{1FA82}", ammo: 3, line: 8, category: "utility_bungee", description: "Elastic rope against falls" },
  { id: "parachute", name: "Parachute", icon: "\u{1FA82}", ammo: 3, line: 8, category: "utility_parachute", description: "Rescue parachute" },
  { id: "teleport", name: "Teleport", icon: "\u2728", ammo: 2, line: 8, category: "utility_teleport", description: "Move anywhere" },
  { id: "scales", name: "Scales of Justice", icon: "\u2696\uFE0F", ammo: 1, line: 8, category: "utility_scales", description: "Swap HP with the enemy" },

  // Line 9: special
  { id: "super_banana", name: "Super Banana", icon: "\u{1F34C}", ammo: 2, line: 9, category: "banana_manual", description: "Banana you detonate by hand" },
  { id: "holy_grenade", name: "Holy Grenade", icon: "\u271D\uFE0F", ammo: 1, line: 9, category: "thrown_holy", description: "Very powerful holy grenade" },
  { id: "flamethrower", name: "Flamethrower", icon: "\u{1F525}", ammo: 3, line: 9, category: "flame", description: "Spray of fire" },
  { id: "salvation_army", name: "Salvation Army", icon: "\u{1F941}", ammo: 1, line: 9, category: "walker_music", description: "Beaver marching band" },
  { id: "mb_bomb", name: "MB Bomb", icon: "\u{1F4A3}", ammo: 1, line: 9, category: "bomb_giant", description: "Giant wind-blown bomb" },

  // Line 10: exotic
  { id: "gasoline", name: "Gasoline Pump", icon: "\u26FD", ammo: 2, line: 10, category: "fire_long", description: "Long-lasting fire" },
  { id: "skunk", name: "Skunk", icon: "\u{1F9A8}", ammo: 2, line: 10, category: "walker_stink", description: "Skunk that makes them sick" },
  { id: "ming_vase", name: "Ming Vase", icon: "\u{1F3FA}", ammo: 2, line: 10, category: "glass_bomb", description: "Bursts into glass shards" },
  { id: "cattle_attack", name: "Cattle Attack", icon: "\u{1F404}", ammo: 2, line: 10, category: "air_cattle", description: "Flaming flying cattle attack" },
  { id: "carpet_bomb", name: "Carpet Bomb", icon: "\u{1F32F}", ammo: 2, line: 10, category: "air_burritos", description: "Rain of red burritos" },

  // Line 11: ultimate
  { id: "mad_cow", name: "Mad Cow", icon: "\u{1F404}", ammo: 2, line: 11, category: "herd", description: "1-5 mad cows that explode" },
  { id: "old_lady", name: "Old Lady", icon: "\u{1F475}", ammo: 2, line: 11, category: "walker_granny", description: "Walking granny that explodes" },
  { id: "concrete_donkey", name: "Concrete Donkey", icon: "\u{1FACF}", ammo: 1, line: 11, category: "air_donkey", description: "Giant concrete donkey from the sky" },
  { id: "nuke_test", name: "Nuke Test", icon: "\u2622\uFE0F", ammo: 1, line: 11, category: "nuke", description: "MEGA weapon, poisons everyone" },
  { id: "armageddon", name: "Armageddon", icon: "\u{1F480}", ammo: 1, line: 11, category: "armageddon", description: "Bomb rain that wrecks 80% of the map" },

  // Line 12: utility & special
  { id: "skip", name: "Skip Turn", icon: "\u23ED\uFE0F", ammo: -1, line: 12, category: "utility_skip", description: "Skip the turn" },
  { id: "surrender", name: "Surrender", icon: "\u{1F3F3}\uFE0F", ammo: -1, line: 12, category: "utility_surrender", description: "Give up" },
  { id: "select_worm", name: "Select Cat", icon: "\u{1F504}", ammo: -1, line: 12, category: "utility_switch", description: "Switch the active cat" },
  { id: "freeze", name: "Freeze", icon: "\u2744\uFE0F", ammo: 2, line: 12, category: "utility_freeze", description: "Freeze yourself, immune to damage" },
  { id: "magic_bullet", name: "Magic Bullet", icon: "\u2728", ammo: 1, line: 12, category: "homing_magic", description: "Very strong homing magic bullet" },
];

export const WEAPON_CATEGORIES: Readonly<Record<string, readonly number[]>> = {
  "Roket & Peluru": [0, 1, 2, 3, 4],
  "Granat & Bom": [5, 6, 7, 8, 9],
  "Senjata Api": [10, 11, 12, 13, 14],
  Melee: [15, 16, 17, 18, 19],
  Walker: [20, 21, 22, 23, 24],
  "Air Strike": [25, 26, 27, 28, 29],
  Utilitas: [30, 31, 32, 33, 34],
  Mobilitas: [35, 36, 37, 38, 39],
  Spesial: [40, 41, 42, 43, 44],
  Eksotis: [45, 46, 47, 48, 49],
  Pamungkas: [50, 51, 52, 53, 54],
  Lainnya: [55, 56, 57, 58, 59],
};

export function weaponById(id: string): WeaponDef | undefined {
  return WEAPONS.find((weapon) => weapon.id === id);
}

export function weaponIndexById(id: string): number {
  return WEAPONS.findIndex((weapon) => weapon.id === id);
}

export function isAirWeapon(weapon: WeaponDef | undefined): boolean {
  return Boolean(weapon && weapon.category.startsWith("air"));
}

/* --------------------------------- types --------------------------------- */

export type Difficulty = "easy" | "medium" | "hard";
export type Weather = "clear" | "rain" | "snow";
export type Phase = "aim" | "resolve" | "over";
export type GameMode = "ai" | "local";

export const DIFFICULTIES: readonly Difficulty[] = ["easy", "medium", "hard"];
export const WEATHERS: readonly Weather[] = ["clear", "rain", "snow"];

/** One campaign battle scenario, same shape as the legacy LEVELS table. */
export interface CatsWarsLevel {
  id: number;
  name: string;
  seed: number;
  /** Cats per team (1-8). */
  cats: number;
  time: number;
  difficulty: Difficulty;
  enemyHp: number;
  targetTurns: number;
  enemyAmmo: Record<string, number>;
  weather: Weather;
  endless?: boolean;
  tier?: number;
}

export interface MissionTarget {
  name: string;
  turnsLeft: number;
  turnsTotal: number;
}

export interface TerrainTheme {
  top: string;
  mid: string;
  deep: string;
}

export interface Terrain {
  width: number;
  height: number;
  /** 1 = solid ground. */
  mask: Uint8Array;
  theme: TerrainTheme;
}

export interface CatStatus {
  frozen: number;
  poisoned: number;
  burning: number;
}

export interface Cat {
  id: number;
  team: number;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  dir: number;
  alive: boolean;
  /** Legacy `g`: standing on ground. */
  grounded: boolean;
  status: CatStatus;
}

export interface BoomOptions {
  burn?: number;
  poison?: number;
  attacker?: number;
  weapon?: number;
}

export interface Projectile {
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  fuse?: number;
  damage?: number;
  /** Cat index that fired it. */
  shooter?: number;
  weapon?: number;
  /** Cat index for homing projectiles. */
  target?: number;
  mini?: boolean;
  detonate?: boolean;
  flying?: boolean;
  big?: boolean;
  life?: number;
  boomOptions?: BoomOptions;
}

export interface WalkerUnit {
  type: string;
  x: number;
  y: number;
  dir: number;
  age: number;
  vx?: number;
  vy?: number;
  digging?: boolean;
  digTimer?: number;
  digCount?: number;
  launched?: boolean;
  flying?: boolean;
  detonate?: boolean;
  armed?: boolean;
  shooter?: number;
  weapon?: number;
}

export interface Crate {
  kind: "h" | "a" | "w";
  x: number;
  y: number;
  vy: number;
  weapon: number;
}

export type PendingTask =
  | {
      at: number;
      kind: "bullet";
      cat: number;
      angle: number;
      spread: number;
      speed: number;
      damage: number;
      projectile: "bullet" | "arrow";
      weapon: number;
    }
  | { at: number; kind: "flame"; cat: number; weapon: number }
  | { at: number; kind: "armageddon"; cat: number; weapon: number }
  | { at: number; kind: "kamikaze"; cat: number; weapon: number };

export type GameEventKind = "boom" | "splash" | "shot" | "hit" | "pick" | "melee" | "jump";

export interface GameEvent {
  seq: number;
  kind: GameEventKind;
  x: number;
  y: number;
  radius?: number;
}

export interface Keys {
  l: number;
  r: number;
  u: number;
  d: number;
}

export interface CheatFlags {
  /** -1 = off, otherwise the protected team. */
  god: number;
  inf: boolean;
  freeze: boolean;
  noWind: boolean;
  max: boolean;
  big: boolean;
  tp: boolean;
  nuke: boolean;
}

export const NO_CHEATS: CheatFlags = {
  god: -1,
  inf: false,
  freeze: false,
  noWind: false,
  max: false,
  big: false,
  tp: false,
  nuke: false,
};

export function freshCheats(): CheatFlags {
  return { ...NO_CHEATS };
}

export interface CatsWarsState {
  seed: number;
  levelNum: number;
  level: CatsWarsLevel | null;
  mission: MissionTarget | null;
  terrain: Terrain;
  terrainRevision: number;
  cats: Cat[];
  projs: Projectile[];
  walkers: WalkerUnit[];
  crates: Crate[];
  pending: PendingTask[];
  turnTeam: number;
  cur: number;
  phase: Phase;
  timer: number;
  cfgTime: number;
  wind: number;
  weapon: number;
  aim: number;
  power: number;
  charging: boolean;
  airX: number;
  ammo: [number[], number[]];
  keys: [Keys, Keys];
  next: [number, number];
  retreat: number;
  settle: number;
  winner: number | null;
  banner: string;
  bannerTime: number;
  weather: Weather;
  events: GameEvent[];
  eventSeq: number;
  nukeMode: boolean;
  turnNumber: number;
  mode: GameMode;
  cheats: CheatFlags;
}

export interface BotShot {
  weapon: number;
  aim: number;
  power: number;
  dir: number;
  airX?: number;
}

export interface BotMemory {
  state: string;
  wait: number;
  moveTime: number;
  lastX: number;
  lastTurnTime: number;
  flee: number;
  target: number;
  goalX: number;
  shot: BotShot | null;
}

export function newBotMemory(): BotMemory {
  return { state: "wait", wait: 0.9, moveTime: 0, lastX: 0, lastTurnTime: 0, flee: 0, target: -1, goalX: 0, shot: null };
}

/* -------------------------------- helpers -------------------------------- */

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Legacy mulberry32 PRNG: deterministic levels and tests, never Math.random. */
export function mulberry32(seed: number): RandomFn {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function emptyKeys(): Keys {
  return { l: 0, r: 0, u: 0, d: 0 };
}

export function otherTeam(team: number): number {
  return team === 0 ? 1 : 0;
}

/* -------------------------------- terrain -------------------------------- */

export const TERRAIN_THEMES: readonly TerrainTheme[] = [
  { top: "#8b9467", mid: "#6b7a4a", deep: "#4a5233" }, // Green
  { top: "#c4956a", mid: "#a67c52", deep: "#7a5c3a" }, // Desert
  { top: "#8a8a8a", mid: "#666666", deep: "#444444" }, // Stone
  { top: "#b8d4e3", mid: "#8ab4c9", deep: "#5a8fa8" }, // Ice
  { top: "#9b6b4a", mid: "#7a4f33", deep: "#5a3822" }, // Dirt
];

export interface HeightsResult {
  heights: Float32Array;
  theme: TerrainTheme;
}

/** Legacy genHeights(): layered sine waves, 1px slope clamp, theme roll. */
export function generateHeights(seed: number): HeightsResult {
  const random = mulberry32(seed);
  const heights = new Float32Array(W);
  const base = H * 0.52 + (random() - 0.5) * 60;
  const waves = [0, 1, 2, 3].map((i) => ({
    a: (46 - i * 9) * (0.5 + random()),
    f: ((1 + i * 1.7) * (0.8 + random() * 0.4) * Math.PI * 2) / W,
    p: random() * 6.28,
  }));
  for (let x = 0; x < W; x += 1) {
    let value = base;
    for (const wave of waves) value += wave.a * Math.sin(wave.f * x + wave.p);
    heights[x] = value;
  }
  for (let x = 1; x < W; x += 1) heights[x] = clamp(heights[x]!, (heights[x - 1] ?? 0) - 1, (heights[x - 1] ?? 0) + 1);
  for (let x = W - 2; x >= 0; x -= 1) heights[x] = clamp(heights[x]!, (heights[x + 1] ?? 0) - 1, (heights[x + 1] ?? 0) + 1);
  for (let x = 0; x < W; x += 1) heights[x] = clamp(heights[x]!, 150, WL - 50);
  const theme = TERRAIN_THEMES[Math.floor(random() * TERRAIN_THEMES.length)] ?? TERRAIN_THEMES[0]!;
  return { heights, theme };
}

export function buildTerrain(seed: number): Terrain {
  const { heights, theme } = generateHeights(seed);
  const mask = new Uint8Array(W * H);
  for (let x = 0; x < W; x += 1) {
    const top = Math.ceil(heights[x] ?? H);
    for (let y = top; y < H; y += 1) mask[y * W + x] = 1;
  }
  return { width: W, height: H, mask, theme };
}

export function cloneTerrain(terrain: Terrain): Terrain {
  return { width: terrain.width, height: terrain.height, mask: terrain.mask.slice(), theme: terrain.theme };
}

export function solid(terrain: Terrain, x: number, y: number): boolean {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || ix >= terrain.width || iy < 0 || iy >= terrain.height) return false;
  return terrain.mask[iy * terrain.width + ix] === 1;
}

/** First solid pixel in a column, or the terrain height when empty. */
export function surfaceY(terrain: Terrain, x: number): number {
  const ix = clamp(Math.floor(x), 0, terrain.width - 1);
  for (let y = 0; y < terrain.height; y += 1) if (terrain.mask[y * terrain.width + ix] === 1) return y;
  return terrain.height;
}

/** Removes a circular crater. Returns true when anything changed. */
export function carve(terrain: Terrain, x: number, y: number, radius: number): boolean {
  const cx = Math.round(x);
  const cy = Math.round(y);
  const r = Math.max(0, radius);
  const r2 = r * r;
  let changed = false;
  for (let yy = Math.max(0, cy - r); yy < Math.min(terrain.height, cy + r + 1); yy += 1) {
    for (let xx = Math.max(0, cx - r); xx < Math.min(terrain.width, cx + r + 1); xx += 1) {
      if ((xx - cx) ** 2 + (yy - cy) ** 2 > r2) continue;
      const index = yy * terrain.width + xx;
      if (terrain.mask[index] === 1) {
        terrain.mask[index] = 0;
        changed = true;
      }
    }
  }
  return changed;
}

/** Legacy paintBridge(): a 4px tall column of ground at x. */
export function paintBridge(terrain: Terrain, x: number, y: number): void {
  const ix = Math.floor(x);
  if (ix < 0 || ix >= terrain.width) return;
  for (let yy = Math.max(0, Math.floor(y) - 1); yy <= Math.min(terrain.height - 1, Math.floor(y) + 2); yy += 1) {
    terrain.mask[yy * terrain.width + ix] = 1;
  }
}

export function solidCount(terrain: Terrain): number {
  let count = 0;
  for (let i = 0; i < terrain.mask.length; i += 1) count += terrain.mask[i] ?? 0;
  return count;
}

/* ------------------------------ level checks ----------------------------- */

/** Structural problems with a battle scenario (empty = valid). */
export function levelProblems(level: CatsWarsLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isFinite(level.seed) || level.seed <= 0) problems.push(`Level seed ${level.seed} is invalid.`);
  if (!Number.isInteger(level.cats) || level.cats < 1 || level.cats > 8) {
    problems.push(`Cats per team ${level.cats} is out of range (1-8).`);
  }
  if (!Number.isFinite(level.time) || level.time < 5 || level.time > 300) {
    problems.push(`Turn time ${level.time}s is out of range (5-300).`);
  }
  if (!DIFFICULTIES.includes(level.difficulty)) problems.push(`Unknown difficulty "${level.difficulty}".`);
  if (!Number.isFinite(level.enemyHp) || level.enemyHp < 10 || level.enemyHp > 5000) {
    problems.push(`Enemy HP ${level.enemyHp} is out of range.`);
  }
  if (!Number.isInteger(level.targetTurns) || level.targetTurns < 1) {
    problems.push(`Turn target ${level.targetTurns} must be a positive integer.`);
  }
  if (!WEATHERS.includes(level.weather)) problems.push(`Unknown weather "${level.weather}".`);
  for (const [id, count] of Object.entries(level.enemyAmmo ?? {})) {
    if (!weaponById(id)) problems.push(`Enemy ammo references unknown weapon "${id}".`);
    if (!Number.isInteger(count) || count < 0) problems.push(`Enemy ammo for "${id}" must be a non-negative integer.`);
  }
  return problems;
}

/**
 * Solvability for a battle scenario: the seeded terrain must be a real
 * battlefield (surface above the water line on both flanks, some relief) so
 * cats can spawn and fight. Terrain generation is deterministic per seed.
 */
export function canPlayLevel(level: CatsWarsLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  const { heights } = generateHeights(level.seed);
  let min = Infinity;
  let max = -Infinity;
  for (let x = 0; x < W; x += 1) {
    const value = heights[x] ?? H;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return min > 0 && max < WL && max - min > 20;
}

/* ------------------------------ state creation --------------------------- */

export interface BattleOptions {
  mode?: GameMode;
  cheats?: CheatFlags;
  bot?: BotMemory;
}

function pushEvent(state: CatsWarsState, kind: GameEventKind, x: number, y: number, radius?: number): void {
  state.eventSeq += 1;
  state.events.push({ seq: state.eventSeq, kind, x: Math.round(x), y: Math.round(y), radius });
  if (state.events.length > 60) state.events.shift();
}

export function teamCats(state: CatsWarsState, team: number): Cat[] {
  return state.cats.filter((cat) => cat.team === team);
}

export function aliveCats(state: CatsWarsState, team: number): Cat[] {
  return state.cats.filter((cat) => cat.team === team && cat.alive);
}

export function teamHp(state: CatsWarsState, team: number): number {
  return teamCats(state, team).reduce((sum, cat) => sum + Math.max(0, cat.hp), 0);
}

export function teamMaxHp(state: CatsWarsState, team: number): number {
  return teamCats(state, team).reduce((sum, cat) => sum + (cat.maxHp || 100), 0);
}

export function ammoOf(state: CatsWarsState, team: number): number[] {
  return state.ammo[team === 0 ? 0 : 1];
}

/** Builds terrain, cats and the opening turn for a campaign level. */
export function createBattleState(level: CatsWarsLevel, random: RandomFn, options: BattleOptions = {}): CatsWarsState {
  const terrain = buildTerrain(level.seed);
  const setupRandom = mulberry32((level.seed ^ 0x5bd1) >>> 0);
  const n = Math.max(1, Math.floor(level.cats));
  const teams: number[] = [];
  for (let i = 0; i < n; i += 1) teams.push(0, 1);
  for (let i = teams.length - 1; i > 0; i -= 1) {
    const j = Math.floor(setupRandom() * (i + 1));
    const a = teams[i];
    const b = teams[j];
    if (a !== undefined && b !== undefined) {
      teams[i] = b;
      teams[j] = a;
    }
  }
  const names = [...CAT_NAMES].sort(() => setupRandom() - 0.5);
  const cats: Cat[] = teams.map((team, index) => {
    const x = Math.round(70 + ((W - 140) * (index + 0.5)) / teams.length + (setupRandom() - 0.5) * 20);
    const y = Math.ceil(heightsAt(terrain, x));
    return {
      id: index,
      team,
      name: names[index % names.length] ?? `Cat ${index + 1}`,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: 100,
      maxHp: 100,
      dir: x < W / 2 ? 1 : -1,
      alive: true,
      grounded: true,
      status: { frozen: 0, poisoned: 0, burning: 0 },
    };
  });

  const state: CatsWarsState = {
    seed: level.seed,
    levelNum: level.id,
    level,
    mission: { name: level.name, turnsLeft: level.targetTurns, turnsTotal: level.targetTurns },
    terrain,
    terrainRevision: 0,
    cats,
    projs: [],
    walkers: [],
    crates: [],
    pending: [],
    turnTeam: 0,
    cur: 0,
    phase: "aim",
    timer: level.time,
    cfgTime: level.time,
    wind: 0,
    weapon: 0,
    aim: 35,
    power: 0,
    charging: false,
    airX: W / 2,
    ammo: [WEAPONS.map((weapon) => weapon.ammo), WEAPONS.map((weapon) => weapon.ammo)],
    keys: [emptyKeys(), emptyKeys()],
    next: [0, 0],
    retreat: 0,
    settle: 0,
    winner: null,
    banner: "",
    bannerTime: 0,
    weather: level.weather,
    events: [],
    eventSeq: 0,
    nukeMode: false,
    turnNumber: 0,
    mode: options.mode ?? "ai",
    cheats: options.cheats ?? freshCheats(),
  };

  for (const cat of state.cats) {
    if (cat.team !== 1) continue;
    cat.maxHp = level.enemyHp;
    cat.hp = level.enemyHp;
  }
  for (const [weaponId, add] of Object.entries(level.enemyAmmo ?? {})) {
    const index = weaponIndexById(weaponId);
    if (index < 0) continue;
    const enemyAmmo = ammoOf(state, 1);
    const current = enemyAmmo[index];
    if (current !== undefined && current >= 0) enemyAmmo[index] = current + add;
  }

  startTurn(state, 0, random, options.bot);
  return state;
}

function heightsAt(terrain: Terrain, x: number): number {
  return surfaceY(terrain, x);
}

/* ------------------------------ turn management -------------------------- */

export function startTurn(state: CatsWarsState, team: number, random: RandomFn, bot?: BotMemory): void {
  state.turnTeam = team;
  state.turnNumber += 1;
  state.pending = [];
  if (team === 0 && state.mode === "ai" && state.mission) {
    if (state.mission.turnsLeft <= 0) {
      finishMatch(state, 1);
      return;
    }
    state.mission.turnsLeft -= 1;
  }
  const list = aliveCats(state, team);
  if (list.length === 0) {
    finishMatch(state, otherTeam(team));
    return;
  }
  const cat = list[state.next[team === 0 ? 0 : 1]++ % list.length];
  state.cur = cat ? state.cats.indexOf(cat) : 0;
  state.phase = "aim";
  state.timer = state.cfgTime;
  state.weapon = 0;
  state.power = 0;
  state.charging = false;
  state.retreat = 0;
  state.settle = 0;
  state.keys = [emptyKeys(), emptyKeys()];
  state.wind = state.cheats.noWind ? 0 : Math.round(random() * 20 - 10);
  const who = state.mode === "ai" ? (team === 0 ? "Your turn" : "Bot turn") : `Team ${TEAMS[team]?.name ?? team}`;
  state.banner = `${who} \u00b7 ${cat?.name ?? ""}`;
  state.bannerTime = 1.8;
  if (random() < 0.35) spawnCrate(state, random);
  if (bot) resetBot(bot);
}

export function endTurn(state: CatsWarsState, random: RandomFn, bot?: BotMemory): void {
  const counts = [aliveCats(state, 0).length, aliveCats(state, 1).length];
  if (!counts[0] || !counts[1]) {
    finishMatch(state, counts[0] ? 0 : counts[1] ? 1 : -1);
    return;
  }
  startTurn(state, counts[1 - state.turnTeam] ? otherTeam(state.turnTeam) : state.turnTeam, random, bot);
}

export function finishMatch(state: CatsWarsState, winner: number): void {
  if (state.phase === "over") return;
  state.phase = "over";
  state.winner = winner;
  state.charging = false;
  state.power = 0;
}

/** Phase check that survives mutations done inside step helpers. */
export function isMatchOver(state: CatsWarsState): boolean {
  return state.phase === "over";
}

export function spawnCrate(state: CatsWarsState, random: RandomFn): void {
  const x = Math.round(40 + random() * (W - 80));
  if (surfaceY(state.terrain, x) >= WL - 20) return;
  const types: Crate["kind"][] = ["h", "a", "w"];
  const kind = types[Math.floor(random() * (random() < 0.3 ? 3 : 2))] ?? "h";
  state.crates.push({ kind, x, y: 0, vy: 0, weapon: Math.floor(random() * WEAPONS.length) });
}

/* -------------------------------- physics -------------------------------- */

export function groundAt(terrain: Terrain, x: number, y: number): boolean {
  return solid(terrain, x, y) || solid(terrain, x - 3, y) || solid(terrain, x + 3, y);
}

export function bodyHit(terrain: Terrain, x: number, y: number): boolean {
  return (
    solid(terrain, x, y - 1) ||
    solid(terrain, x, y - 7) ||
    solid(terrain, x, y - 13) ||
    solid(terrain, x - 4, y - 7) ||
    solid(terrain, x + 4, y - 7) ||
    solid(terrain, x - 4, y - 13) ||
    solid(terrain, x + 4, y - 13)
  );
}

export function hurt(state: CatsWarsState, cat: Cat, damage: number, attacker: number | null = null, weapon = -1): void {
  if (!cat.alive || damage <= 0 || state.cheats.god === cat.team) return;
  cat.hp -= damage;
  if (cat.hp <= 0) {
    cat.hp = 0;
    cat.alive = false;
    pushEvent(state, "boom", cat.x, cat.y - 7, 16);
  } else {
    pushEvent(state, "hit", cat.x, cat.y - 8);
  }
  void attacker;
  void weapon;
}

export function stepCat(state: CatsWarsState, cat: Cat, dt: number, random: RandomFn): void {
  if (!cat.alive) return;
  const terrain = state.terrain;

  if (cat.status.burning > 0) {
    cat.status.burning -= dt;
    if (random() < 0.05) hurt(state, cat, 1);
  }
  if (cat.status.poisoned > 0) {
    cat.status.poisoned -= dt;
    if (random() < 0.02) hurt(state, cat, 1);
  }
  if (cat.status.frozen > 0) {
    cat.status.frozen -= dt;
    cat.vx *= 0.5;
  }

  if (Math.abs(cat.vx) > 0.05) {
    let remaining = Math.abs(cat.vx);
    const sign = Math.sign(cat.vx);
    while (remaining > 0) {
      const stepSize = Math.min(1, remaining);
      const nx = cat.x + sign * stepSize;
      let ok = false;
      const maxLift = cat.grounded ? 6 : 2;
      for (let k = 0; k <= maxLift && !ok; k += 1) {
        if (!bodyHit(terrain, nx, cat.y - k)) {
          cat.x = nx;
          cat.y -= k;
          ok = true;
        }
      }
      if (!ok) {
        cat.vx *= -0.25;
        break;
      }
      remaining -= stepSize;
    }
  }
  cat.vx *= cat.grounded ? 0.82 : 0.995;
  if (Math.abs(cat.vx) < 0.05) cat.vx = 0;

  if (cat.vy < 0) {
    const steps = Math.ceil(-cat.vy);
    for (let i = 0; i < steps; i += 1) {
      if (bodyHit(terrain, cat.x, cat.y - 1)) {
        cat.vy = 0;
        break;
      }
      cat.y -= 1;
    }
    cat.vy += GRAVITY;
    cat.grounded = false;
  } else if (groundAt(terrain, cat.x, cat.y)) {
    if (!cat.grounded && cat.vy > 6.5) {
      const fallDamage = Math.floor((cat.vy - 6.5) * 6);
      hurt(state, cat, fallDamage);
    }
    cat.grounded = true;
    cat.vy = 0;
  } else {
    let landed = false;
    if (cat.grounded && cat.vy === 0) {
      for (let k = 1; k <= 4; k += 1) {
        if (groundAt(terrain, cat.x, cat.y + k)) {
          cat.y += k;
          landed = true;
          break;
        }
      }
    }
    if (!landed) {
      cat.grounded = false;
      cat.vy = Math.min(cat.vy + GRAVITY, 12);
      const steps = Math.ceil(cat.vy);
      for (let i = 0; i < steps; i += 1) {
        if (groundAt(terrain, cat.x, cat.y)) break;
        cat.y += 1;
      }
    }
  }

  if (cat.y > WL + 6 || cat.x < -20 || cat.x > W + 20) {
    cat.alive = false;
    cat.hp = 0;
    pushEvent(state, "splash", clamp(cat.x, 0, W), WL);
  }
}

export function walk(state: CatsWarsState, cat: Cat, dir: number): void {
  cat.dir = dir;
  if (!cat.grounded) return;
  const nx = cat.x + dir * 1.1;
  for (let k = 0; k <= 6; k += 1) {
    if (!bodyHit(state.terrain, nx, cat.y - k)) {
      cat.x = nx;
      cat.y -= k;
      return;
    }
  }
}

/* ------------------------------- explosions ------------------------------ */

export function explode(
  state: CatsWarsState,
  x: number,
  y: number,
  radius: number,
  damage: number,
  knockback: number,
  options: BoomOptions = {},
): void {
  let r = radius;
  let dmg = damage;
  if (state.cheats.big && state.turnTeam === (state.mode === "ai" ? 0 : state.turnTeam)) {
    r *= 1.5;
    dmg *= 1.5;
  }
  carve(state.terrain, x, y, r);
  state.terrainRevision += 1;
  pushEvent(state, "boom", x, y, r);

  const R = r + 12;
  for (const cat of state.cats) {
    if (!cat.alive) continue;
    const dx = cat.x - x;
    const dy = cat.y - 7 - y;
    const distance = Math.hypot(dx, dy);
    if (distance >= R) continue;
    const falloff = 1 - distance / R;
    const angle = Math.atan2(dy, dx);
    hurt(state, cat, Math.round(dmg * falloff), options.attacker ?? null, options.weapon ?? -1);
    cat.vx += Math.cos(angle) * knockback * falloff;
    cat.vy += Math.sin(angle) * knockback * falloff - 1.2 * falloff;
    cat.grounded = false;
    if (options.burn) cat.status.burning = Math.max(cat.status.burning, options.burn);
    if (options.poison) cat.status.poisoned = Math.max(cat.status.poisoned, options.poison);
  }

  for (let i = state.crates.length - 1; i >= 0; i -= 1) {
    const crate = state.crates[i];
    if (crate && Math.hypot(crate.x - x, crate.y - y) <= r) state.crates.splice(i, 1);
  }
  for (let i = state.walkers.length - 1; i >= 0; i -= 1) {
    const walker = state.walkers[i];
    if (walker && Math.hypot(walker.x - x, walker.y - y) <= r + 10) state.walkers.splice(i, 1);
  }
}

export function hitsCat(state: CatsWarsState, x: number, y: number, me: number): boolean {
  return state.cats.some(
    (cat, index) => cat.alive && index !== me && Math.hypot(cat.x - x, cat.y - 7 - y) < 8,
  );
}

/* ------------------------------- projectiles ----------------------------- */

export function stepProjectiles(state: CatsWarsState, dt: number, random: RandomFn): void {
  for (let i = state.projs.length - 1; i >= 0; i -= 1) {
    const p = state.projs[i];
    if (!p) continue;
    p.age += 1;
    let gone = false;

    if (p.kind === "rocket" || p.kind === "homing" || p.kind === "homing_power" || p.kind === "magic") {
      if ((p.kind === "homing" || p.kind === "homing_power" || p.kind === "magic") && p.target !== undefined) {
        const target = state.cats[p.target];
        if (target) {
          const dx = target.x - p.x;
          const dy = target.y - 7 - p.y;
          const distance = Math.hypot(dx, dy);
          if (distance > 5) {
            const targetAngle = Math.atan2(dy, dx);
            const currentAngle = Math.atan2(p.vy, p.vx);
            const turnRate = p.kind === "magic" ? 0.15 : 0.08;
            let diff = targetAngle - currentAngle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const newAngle = currentAngle + clamp(diff, -turnRate, turnRate);
            const speed = Math.hypot(p.vx, p.vy);
            p.vx = Math.cos(newAngle) * speed;
            p.vy = Math.sin(newAngle) * speed;
          }
        }
      }

      p.vy += p.kind === "rocket" ? 0.15 : 0.05;
      if (p.kind === "rocket") p.vx += state.wind * 0.0012;

      const steps = Math.ceil(Math.hypot(p.vx, p.vy));
      for (let j = 0; j < steps; j += 1) {
        p.x += p.vx / steps;
        p.y += p.vy / steps;
        if (solid(state.terrain, p.x, p.y) || (p.age > 12 && hitsCat(state, p.x, p.y, p.shooter ?? -1))) {
          const damageMult = p.kind === "homing_power" ? 1.5 : p.kind === "magic" ? 2 : 1;
          const radiusMult = p.kind === "magic" ? 1.3 : 1;
          explode(state, p.x, p.y, 34 * radiusMult, 45 * damageMult, 6 * damageMult, {
            ...p.boomOptions,
            attacker: p.shooter,
            weapon: p.weapon,
          });
          gone = true;
          break;
        }
      }
      if (!gone && (p.x < -80 || p.x > W + 80 || p.y > WL)) {
        if (p.y > WL && p.x > 0 && p.x < W) pushEvent(state, "splash", p.x, WL);
        gone = true;
      }
    } else if (p.kind === "mortar") {
      p.vy += 0.1;
      p.vx += state.wind * 0.0008;
      const steps = Math.ceil(Math.hypot(p.vx, p.vy));
      for (let j = 0; j < steps; j += 1) {
        p.x += p.vx / steps;
        p.y += p.vy / steps;
        if (solid(state.terrain, p.x, p.y) || p.y > WL - 5) {
          explode(state, p.x, p.y, 28, 35, 5, { attacker: p.shooter, weapon: p.weapon });
          for (let k = 0; k < 4; k += 1) {
            const angle = (k / 4) * Math.PI * 2 + random() * 0.5;
            state.projs.push({
              kind: "grenade",
              x: p.x,
              y: p.y - 10,
              vx: Math.cos(angle) * 3,
              vy: -4 - random() * 2,
              fuse: 1.5 + random(),
              age: 0,
              mini: true,
              shooter: p.shooter,
              weapon: p.weapon,
            });
          }
          gone = true;
          break;
        }
      }
      if (!gone && (p.x < -80 || p.x > W + 80)) gone = true;
    } else if (p.kind === "sheep") {
      if (p.flying) {
        const keys = state.keys[state.turnTeam] ?? emptyKeys();
        if (keys.l) p.vx -= 0.3;
        if (keys.r) p.vx += 0.3;
        if (keys.u) p.vy -= 0.3;
        if (keys.d) p.vy += 0.3;
        p.vx = clamp(p.vx, -8, 8);
        p.vy = clamp(p.vy, -8, 5);
        p.vy += 0.02;
      } else {
        p.vy += GRAVITY * 0.8;
      }
      p.x += p.vx;
      p.y += p.vy;
      if (p.detonate || (solid(state.terrain, p.x, p.y) && !p.flying)) {
        explode(state, p.x, p.y, 36, 50, 6, { attacker: p.shooter, weapon: p.weapon });
        gone = true;
      } else if (p.y > WL) {
        pushEvent(state, "splash", p.x, WL);
        gone = true;
      }
    } else if (
      p.kind === "g" ||
      p.kind === "grenade" ||
      p.kind === "cluster" ||
      p.kind === "banana" ||
      p.kind === "banana_manual" ||
      p.kind === "holy"
    ) {
      p.fuse = (p.fuse ?? 3) - dt;
      p.vy += GRAVITY * 0.75;
      const bounce = p.kind === "holy" ? 0.3 : 0.55;
      const steps = Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy), 1));
      for (let j = 0; j < steps; j += 1) {
        const nx = p.x + p.vx / steps;
        const ny = p.y + p.vy / steps;
        if (solid(state.terrain, nx, ny)) {
          let sx = 0;
          let sy = 0;
          for (let oy = -3; oy <= 3; oy += 1) {
            for (let ox = -3; ox <= 3; ox += 1) {
              if (!solid(state.terrain, p.x + ox, p.y + oy)) {
                sx += ox;
                sy += oy;
              }
            }
          }
          let magnitude = Math.hypot(sx, sy);
          if (!magnitude) {
            sx = 0;
            sy = -1;
            magnitude = 1;
          }
          sx /= magnitude;
          sy /= magnitude;
          const dot = p.vx * sx + p.vy * sy;
          if (dot < 0) {
            p.vx -= (1 + bounce) * dot * sx;
            p.vy -= (1 + bounce) * dot * sy;
          }
          p.vx *= 0.8;
          if (Math.hypot(p.vx, p.vy) < 0.5) {
            p.vx = 0;
            p.vy = 0;
          }
          break;
        }
        p.x = nx;
        p.y = ny;
      }

      if (p.fuse <= 0 || p.detonate) {
        if (p.kind === "cluster") {
          explode(state, p.x, p.y, 25, 30, 4, { attacker: p.shooter, weapon: p.weapon });
          for (let k = 0; k < 5; k += 1) {
            state.projs.push({
              kind: "grenade",
              x: p.x,
              y: p.y - 5,
              vx: (random() - 0.5) * 6,
              vy: -5 - random() * 4,
              fuse: 2 + random(),
              age: 0,
              mini: true,
              shooter: p.shooter,
              weapon: p.weapon,
            });
          }
        } else if (p.kind === "banana" || p.kind === "banana_manual") {
          explode(state, p.x, p.y, 45, 70, 8, { attacker: p.shooter, weapon: p.weapon });
          for (let k = 0; k < 3; k += 1) {
            state.projs.push({
              kind: "grenade",
              x: p.x,
              y: p.y - 5,
              vx: (random() - 0.5) * 5,
              vy: -6 - random() * 3,
              fuse: 2,
              age: 0,
              mini: true,
              damage: 40,
              shooter: p.shooter,
              weapon: p.weapon,
            });
          }
        } else if (p.kind === "holy") {
          explode(state, p.x, p.y, 70, 100, 10, { attacker: p.shooter, weapon: p.weapon });
        } else {
          const damage = p.mini ? 25 : p.damage ?? 55;
          const radius = p.mini ? 20 : 42;
          explode(state, p.x, p.y, radius, damage, p.mini ? 4 : 7, {
            attacker: p.shooter,
            weapon: p.weapon,
          });
        }
        gone = true;
      } else if (p.y > WL) {
        pushEvent(state, "splash", p.x, WL);
        gone = true;
      }
    } else if (p.kind === "dynamite" || p.kind === "mine") {
      p.fuse = (p.fuse ?? 4) - dt;
      p.vy += GRAVITY;
      p.x += p.vx;
      p.y += p.vy;
      if (groundAt(state.terrain, p.x, p.y + 5)) {
        p.vy = 0;
        p.vx *= 0.8;
      }
      if (p.fuse <= 0 || p.detonate) {
        const radius = p.kind === "mine" ? 50 : 58;
        const damage = p.kind === "mine" ? 70 : 80;
        explode(state, p.x, p.y, radius, damage, 8, { attacker: p.shooter, weapon: p.weapon });
        gone = true;
      }
    } else if (
      p.kind === "missile" ||
      p.kind === "napalm" ||
      p.kind === "cattle" ||
      p.kind === "burrito" ||
      p.kind === "donkey"
    ) {
      p.vy += p.kind === "donkey" ? 0.3 : 0.05;
      if (p.kind === "napalm") p.vx += state.wind * 0.0015;
      const steps = Math.ceil(Math.hypot(p.vx, p.vy));
      for (let j = 0; j < steps; j += 1) {
        p.x += p.vx / steps;
        p.y += p.vy / steps;
        if (solid(state.terrain, p.x, p.y) || hitsCat(state, p.x, p.y, p.shooter ?? -1)) {
          let damage = 40;
          let radius = 26;
          const options: BoomOptions = {};
          if (p.kind === "napalm") {
            damage = 35;
            radius = 35;
            options.burn = 3;
          } else if (p.kind === "cattle") {
            damage = 50;
            radius = 30;
            options.burn = 2;
          } else if (p.kind === "donkey") {
            damage = 120;
            radius = 60;
          } else if (p.kind === "burrito") {
            damage = 35;
            radius = 25;
          }
          explode(state, p.x, p.y, radius, damage, 6, {
            ...options,
            attacker: p.shooter,
            weapon: p.weapon,
          });
          gone = true;
          break;
        }
      }
      if (!gone && p.y > WL) {
        if (p.x > 0 && p.x < W) pushEvent(state, "splash", p.x, WL);
        gone = true;
      }
    } else if (p.kind === "bullet" || p.kind === "arrow") {
      const steps = Math.ceil(Math.hypot(p.vx, p.vy));
      for (let j = 0; j < steps; j += 1) {
        p.x += p.vx / steps;
        p.y += p.vy / steps;
        const targetIndex = state.cats.findIndex(
          (cat, index) => index !== p.shooter && cat.alive && Math.hypot(cat.x - p.x, cat.y - 7 - p.y) < 7,
        );
        const target = targetIndex >= 0 ? state.cats[targetIndex] : undefined;
        if (target) {
          hurt(state, target, p.damage ?? 10, p.shooter ?? null, p.weapon ?? -1);
          target.vx += Math.sign(p.vx) * 2;
          target.vy = -2;
          target.grounded = false;
          pushEvent(state, "hit", p.x, p.y);
          gone = true;
          break;
        }
        if (solid(state.terrain, p.x, p.y)) {
          pushEvent(state, "hit", p.x, p.y);
          gone = true;
          break;
        }
        if (p.x < 0 || p.x > W || p.y > WL) {
          gone = true;
          break;
        }
      }
    } else if (p.kind === "fire") {
      p.life = (p.life ?? 0.5) - dt;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.05;
      for (const cat of state.cats) {
        if (cat.alive && state.cats.indexOf(cat) !== p.shooter && Math.hypot(cat.x - p.x, cat.y - 7 - p.y) < 12) {
          cat.status.burning = Math.max(cat.status.burning, 2);
        }
      }
      if (p.life <= 0) gone = true;
    }

    if (gone) state.projs.splice(i, 1);
  }
}

/* ------------------------------ walkers & crates ------------------------- */

export function stepWalkers(state: CatsWarsState, dt: number, random: RandomFn): void {
  const snapshot = [...state.walkers];
  for (const walker of snapshot) {
    if (!state.walkers.includes(walker)) continue;
    walker.age += dt;

    if (walker.type === "sheep" || walker.type === "granny" || walker.type === "skunk" || walker.type === "salvation") {
      walker.x += walker.dir * 0.8;
      if (!groundAt(state.terrain, walker.x, walker.y + 5) || bodyHit(state.terrain, walker.x + walker.dir * 10, walker.y)) {
        walker.dir *= -1;
      }
      if (groundAt(state.terrain, walker.x, walker.y + 5)) walker.y = surfaceY(state.terrain, walker.x) - 3;

      let shouldExplode = walker.detonate ?? false;
      if (walker.type === "granny" && walker.age > 5) shouldExplode = true;
      if (walker.type === "skunk" && walker.age > 5) {
        for (const cat of state.cats) {
          if (cat.alive && Math.abs(cat.x - walker.x) < 80) cat.status.poisoned = Math.max(cat.status.poisoned, 3);
        }
        if (walker.age > 6) shouldExplode = true;
      }
      if (walker.type === "salvation" && walker.detonate) shouldExplode = true;

      if (shouldExplode) {
        let damage = 50;
        let radius = 40;
        if (walker.type === "granny") {
          damage = 60;
          radius = 45;
        }
        if (walker.type === "salvation") {
          damage = 55;
          radius = 50;
          for (let k = 0; k < 6; k += 1) {
            state.projs.push({
              kind: "grenade",
              x: walker.x,
              y: walker.y - 5,
              vx: (random() - 0.5) * 8,
              vy: -6 - random() * 4,
              fuse: 2,
              age: 0,
              mini: true,
              shooter: walker.shooter,
              weapon: walker.weapon,
            });
          }
        }
        explode(state, walker.x, walker.y, radius, damage, 7, { attacker: walker.shooter, weapon: walker.weapon });
        removeWalker(state, walker);
      } else if (walker.y > WL || walker.x < -20 || walker.x > W + 20) {
        removeWalker(state, walker);
      }
    } else if (walker.type === "super_sheep") {
      if (!walker.flying) continue;
      const keys = state.keys[state.turnTeam] ?? emptyKeys();
      if (keys.l) walker.vx = (walker.vx ?? 0) - 0.2;
      if (keys.r) walker.vx = (walker.vx ?? 0) + 0.2;
      walker.vy = (walker.vy ?? 0) + 0.01;
      walker.x += walker.vx ?? 0;
      walker.y += walker.vy;
      if (walker.detonate || solid(state.terrain, walker.x, walker.y)) {
        explode(state, walker.x, walker.y, 50, 70, 8, { attacker: walker.shooter, weapon: walker.weapon });
        removeWalker(state, walker);
      } else if (walker.y > WL) {
        removeWalker(state, walker);
      }
    } else if (walker.type === "mole") {
      if (walker.digging) {
        walker.digTimer = (walker.digTimer ?? 0) + dt;
        if (walker.digTimer > 0.5) {
          carve(state.terrain, walker.x, walker.y, 8);
          state.terrainRevision += 1;
          walker.y += 5;
          walker.digTimer = 0;
          walker.digCount = (walker.digCount ?? 0) + 1;
          if (walker.digCount > 5) {
            walker.digging = false;
            walker.launched = true;
            walker.vy = -8;
            walker.vx = walker.dir * 4;
          }
        }
      } else if (walker.launched) {
        walker.vy = (walker.vy ?? 0) + GRAVITY;
        walker.x += walker.vx ?? 0;
        walker.y += walker.vy;
        if (solid(state.terrain, walker.x, walker.y) || walker.y > WL) {
          explode(state, walker.x, walker.y, 35, 45, 6, { attacker: walker.shooter, weapon: walker.weapon });
          removeWalker(state, walker);
        }
      }
    } else if (walker.type === "cow") {
      walker.x += walker.dir * 1.5;
      if (bodyHit(state.terrain, walker.x + walker.dir * 10, walker.y) || !groundAt(state.terrain, walker.x + walker.dir * 5, walker.y + 5)) {
        walker.dir *= -1;
      }
      let hitCat = false;
      for (const cat of state.cats) {
        if (cat.alive && Math.hypot(cat.x - walker.x, cat.y - 7 - walker.y) < 15) {
          explode(state, walker.x, walker.y, 35, 50, 7, { attacker: walker.shooter, weapon: walker.weapon });
          removeWalker(state, walker);
          hitCat = true;
          break;
        }
      }
      if (hitCat) continue;
      if (walker.age > 8 || walker.x < -20 || walker.x > W + 20) {
        explode(state, walker.x, walker.y, 30, 40, 5, { attacker: walker.shooter, weapon: walker.weapon });
        removeWalker(state, walker);
      }
    }
  }
}

function removeWalker(state: CatsWarsState, walker: WalkerUnit): void {
  const index = state.walkers.indexOf(walker);
  if (index >= 0) state.walkers.splice(index, 1);
}

export function stepCrates(state: CatsWarsState, random: RandomFn): void {
  for (const crate of [...state.crates]) {
    if (!state.crates.includes(crate)) continue;
    if (!solid(state.terrain, crate.x, crate.y + 6) && !solid(state.terrain, crate.x - 5, crate.y + 6) && !solid(state.terrain, crate.x + 5, crate.y + 6)) {
      crate.vy = Math.min(crate.vy + 0.1, 3);
      crate.y += crate.vy;
    } else {
      crate.vy = 0;
    }
    if (crate.y > WL) {
      removeCrate(state, crate);
      continue;
    }
    const cat = state.cats.find((entry) => entry.alive && Math.abs(entry.x - crate.x) < 12 && Math.abs(entry.y - 7 - crate.y) < 14);
    if (!cat) continue;
    if (crate.kind === "h") {
      cat.hp = Math.min(cat.maxHp || 100, cat.hp + 30);
      pushEvent(state, "pick", crate.x, crate.y);
    } else if (crate.kind === "a") {
      const ammo = ammoOf(state, cat.team);
      const current = ammo[crate.weapon];
      if (current !== undefined && current >= 0) ammo[crate.weapon] = current + 2;
      pushEvent(state, "pick", crate.x, crate.y);
    } else {
      const powerful = [1, 2, 4, 10, 20, 30, 40, 50];
      const index = powerful[Math.floor(random() * powerful.length)] ?? 1;
      const ammo = ammoOf(state, cat.team);
      const current = ammo[index];
      if (current !== undefined && current >= 0) ammo[index] = current + 1;
      pushEvent(state, "pick", crate.x, crate.y);
    }
    state.banner = `${cat.name} got an item!`;
    state.bannerTime = 1.4;
    removeCrate(state, crate);
  }
}

function removeCrate(state: CatsWarsState, crate: Crate): void {
  const index = state.crates.indexOf(crate);
  if (index >= 0) state.crates.splice(index, 1);
}

function stepMines(state: CatsWarsState): void {
  for (const walker of [...state.walkers]) {
    if (!state.walkers.includes(walker)) continue;
    if (walker.type !== "mine_placed") continue;
    if (!walker.armed && walker.age >= 2) walker.armed = true;
    if (!walker.armed) continue;
    for (const cat of state.cats) {
      if (cat.alive && Math.hypot(cat.x - walker.x, cat.y - walker.y) < 15) {
        explode(state, walker.x, walker.y, 45, 60, 8, { attacker: walker.shooter, weapon: walker.weapon });
        removeWalker(state, walker);
        break;
      }
    }
  }
}

/* -------------------------------- pending -------------------------------- */

export function stepPending(state: CatsWarsState, dt: number, random: RandomFn): void {
  for (let i = state.pending.length - 1; i >= 0; i -= 1) {
    const task = state.pending[i];
    if (!task) continue;
    task.at -= dt;
    if (task.at > 0) continue;
    state.pending.splice(i, 1);
    runPending(state, task, random);
  }
}

function runPending(state: CatsWarsState, task: PendingTask, random: RandomFn): void {
  const cat = state.cats[task.cat];
  if (task.kind === "bullet") {
    if (!cat || !cat.alive) return;
    const angle = task.angle + (random() - 0.5) * task.spread;
    const dx = cat.dir * Math.cos(angle);
    const dy = -Math.sin(angle);
    state.projs.push({
      kind: task.projectile,
      x: cat.x + dx * 10,
      y: cat.y - 8 + dy * 10,
      vx: dx * task.speed,
      vy: dy * task.speed,
      damage: task.damage,
      age: 0,
      shooter: task.cat,
      weapon: task.weapon,
    });
    pushEvent(state, "shot", cat.x, cat.y - 8);
  } else if (task.kind === "flame") {
    if (!cat || !cat.alive) return;
    state.projs.push({
      kind: "fire",
      x: cat.x + cat.dir * 10,
      y: cat.y - 8,
      vx: cat.dir * (4 + random() * 3),
      vy: (random() - 0.5) * 2,
      life: 0.5,
      age: 0,
      shooter: task.cat,
      weapon: task.weapon,
    });
  } else if (task.kind === "armageddon") {
    state.projs.push({
      kind: "missile",
      x: random() * W,
      y: -20 - random() * 100,
      vx: 0,
      vy: 4,
      age: 0,
      shooter: task.cat,
      weapon: task.weapon,
    });
  } else if (task.kind === "kamikaze") {
    if (!cat || !cat.alive) return;
    explode(state, cat.x, cat.y - 7, 45, 60, 8, { attacker: task.cat, weapon: task.weapon });
    cat.alive = false;
    cat.hp = 0;
  }
}

/* ------------------------------- firing ---------------------------------- */

export function fireWeapon(state: CatsWarsState, random: RandomFn): void {
  if (state.phase !== "aim") return;
  const cat = state.cats[state.cur];
  if (!cat || !cat.alive) return;
  const weapon = WEAPONS[state.weapon];
  if (!weapon) return;
  const team = state.turnTeam;
  const teamAmmo = ammoOf(state, team);
  const ammo = teamAmmo[state.weapon];
  if (ammo === 0) {
    state.charging = false;
    state.power = 0;
    return;
  }
  if (ammo !== undefined && ammo > 0 && !state.cheats.inf) teamAmmo[state.weapon] = ammo - 1;

  const angle = (state.aim * Math.PI) / 180;
  const dx = cat.dir * Math.cos(angle);
  const dy = -Math.sin(angle);
  const speed = 2 + state.power * 0.08;
  const ox = cat.x + dx * 12;
  const oy = cat.y - 8 + dy * 12;
  const shooter = state.cur;
  const weaponIndex = state.weapon;
  const projectilesBefore = state.projs.length;
  const walkersBefore = state.walkers.length;

  pushEvent(state, "shot", ox, oy);
  const id = weapon.id;

  if (id === "bazooka") {
    state.projs.push({ kind: "rocket", x: ox, y: oy, vx: dx * speed, vy: dy * speed, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "homing_missile") {
    state.projs.push({ kind: "homing", x: ox, y: oy, vx: dx * speed * 0.8, vy: dy * speed * 0.8, age: 0, target: nearestEnemyIndex(state, cat), shooter, weapon: weaponIndex });
  } else if (id === "mortar") {
    state.projs.push({ kind: "mortar", x: ox, y: oy, vx: dx * speed * 1.2, vy: dy * speed * 1.2 - 2, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "homing_pigeon") {
    state.projs.push({ kind: "homing_power", x: ox, y: oy, vx: dx * speed, vy: dy * speed, age: 0, target: nearestEnemyIndex(state, cat), shooter, weapon: weaponIndex });
  } else if (id === "sheep_launcher") {
    state.projs.push({ kind: "sheep", x: ox, y: oy, vx: dx * speed, vy: dy * speed - 3, age: 0, flying: true, shooter, weapon: weaponIndex });
  } else if (id === "grenade") {
    state.projs.push({ kind: "grenade", x: ox, y: oy, vx: dx * speed, vy: dy * speed, fuse: 3, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "cluster_grenade") {
    state.projs.push({ kind: "cluster", x: ox, y: oy, vx: dx * speed, vy: dy * speed, fuse: 2.5, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "banana") {
    state.projs.push({ kind: "banana", x: ox, y: oy, vx: dx * speed, vy: dy * speed, fuse: 3, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "battleaxe") {
    for (const other of state.cats) {
      if (other === cat || !other.alive) continue;
      const rel = (other.x - cat.x) * cat.dir;
      if (rel > -5 && rel < 25 && Math.abs(other.y - cat.y) < 18) {
        hurt(state, other, 35);
        other.vx += cat.dir * 3;
        other.vy = -2;
        other.grounded = false;
      }
    }
    pushEvent(state, "melee", cat.x, cat.y - 8);
  } else if (id === "earthquake") {
    for (const other of state.cats) {
      if (!other.alive) continue;
      other.vx += (random() - 0.5) * 8;
      other.vy = -5 - random() * 5;
      other.grounded = false;
      hurt(state, other, 10 + Math.floor(random() * 15));
    }
  } else if (id === "shotgun" || id === "pistol" || id === "uzi" || id === "minigun" || id === "bow") {
    const shots = weapon.shots ?? 1;
    const damage = weapon.damage ?? 10;
    const spread = id === "shotgun" ? 0.15 : id === "bow" ? 0.02 : 0.05;
    const delay = id === "minigun" ? 50 : id === "uzi" ? 80 : 150;
    for (let i = 0; i < shots; i += 1) {
      state.pending.push({
        at: (i * delay) / 1000,
        kind: "bullet",
        cat: shooter,
        angle,
        spread,
        speed: id === "bow" ? speed * 1.5 : speed * 2,
        damage,
        projectile: id === "bow" ? "arrow" : "bullet",
        weapon: weaponIndex,
      });
    }
  } else if (id === "punch") {
    for (const other of state.cats) {
      if (other === cat || !other.alive) continue;
      const rel = (other.x - cat.x) * cat.dir;
      if (rel > -4 && rel < 22 && Math.abs(other.y - cat.y) < 16) {
        hurt(state, other, 25);
        other.vx += cat.dir * 3;
        other.vy = -4;
        other.grounded = false;
      }
    }
    pushEvent(state, "melee", cat.x, cat.y - 8);
  } else if (id === "dragon_ball") {
    for (const other of state.cats) {
      if (other === cat || !other.alive) continue;
      const rel = (other.x - cat.x) * cat.dir;
      if (rel > -4 && rel < 30 && Math.abs(other.y - cat.y) < 20) {
        hurt(state, other, 30);
        other.vx += cat.dir * 8;
        other.vy = -3;
        other.grounded = false;
      }
    }
    pushEvent(state, "melee", cat.x + cat.dir * 20, cat.y - 8);
  } else if (id === "kamikaze") {
    const direction = Math.floor(random() * 8);
    const flyAngle = (direction / 8) * Math.PI * 2;
    cat.vx = Math.cos(flyAngle) * 10;
    cat.vy = Math.sin(flyAngle) * 10 - 3;
    cat.grounded = false;
    state.retreat = 3;
    state.pending.push({ at: 1.5, kind: "kamikaze", cat: shooter, weapon: weaponIndex });
  } else if (id === "suicide_bomb") {
    explode(state, cat.x, cat.y - 7, 30, 0, 0, { poison: 5, attacker: shooter, weapon: weaponIndex });
    for (const other of state.cats) {
      if (other === cat || !other.alive) continue;
      if (Math.hypot(other.x - cat.x, other.y - cat.y) < 60) other.status.poisoned = 5;
    }
    cat.alive = false;
    cat.hp = 0;
  } else if (id === "pusher") {
    for (const other of state.cats) {
      if (other === cat || !other.alive) continue;
      const rel = (other.x - cat.x) * cat.dir;
      if (rel > -4 && rel < 25 && Math.abs(other.y - cat.y) < 16) other.vx += cat.dir * 2;
    }
    pushEvent(state, "melee", cat.x, cat.y - 8);
  } else if (id === "dynamite") {
    state.projs.push({ kind: "dynamite", x: cat.x, y: cat.y - 6, vx: cat.dir * 0.8, vy: -1, fuse: 4, age: 0, shooter, weapon: weaponIndex });
    state.retreat = 4.5;
  } else if (id === "mine") {
    state.walkers.push({ type: "mine_placed", x: cat.x, y: cat.y - 3, dir: 1, age: 0, armed: false, shooter, weapon: weaponIndex });
    state.retreat = 1;
  } else if (id === "sheep") {
    state.walkers.push({ type: "sheep", x: cat.x + cat.dir * 10, y: cat.y - 3, dir: cat.dir, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "super_sheep") {
    state.walkers.push({ type: "super_sheep", x: cat.x + cat.dir * 10, y: cat.y - 10, dir: cat.dir, vx: 0, vy: -2, age: 0, flying: true, shooter, weapon: weaponIndex });
  } else if (id === "mole_bomb") {
    state.walkers.push({ type: "mole", x: cat.x + cat.dir * 10, y: cat.y, dir: cat.dir, age: 0, digging: true, digTimer: 0, shooter, weapon: weaponIndex });
  } else if (id === "airstrike") {
    for (let i = 0; i < 5; i += 1) {
      state.projs.push({ kind: "missile", x: state.airX + (i - 2) * 30 + (random() - 0.5) * 10, y: -20 - i * 45, vx: 0, vy: 3, age: 0, shooter, weapon: weaponIndex });
    }
  } else if (id === "napalm") {
    for (let i = 0; i < 5; i += 1) {
      state.projs.push({ kind: "napalm", x: state.airX + (i - 2) * 25 + (random() - 0.5) * 15, y: -20 - i * 40, vx: 0, vy: 3.5, age: 0, shooter, weapon: weaponIndex });
    }
  } else if (id === "postal_strike") {
    for (let i = 0; i < 8; i += 1) {
      state.projs.push({ kind: "grenade", x: state.airX + (random() - 0.5) * 100, y: -20 - i * 20, vx: state.wind * 0.02 + (random() - 0.5) * 2, vy: 2 + random() * 2, fuse: 3, age: 0, shooter, weapon: weaponIndex });
    }
  } else if (id === "mine_rain") {
    for (let i = 0; i < 6; i += 1) {
      state.projs.push({ kind: "grenade", x: state.airX + (i - 2.5) * 40 + (random() - 0.5) * 20, y: -20 - i * 30, vx: 0, vy: 4, fuse: 2.5, age: 0, damage: 40, shooter, weapon: weaponIndex });
    }
  } else if (id === "mole_squad") {
    for (let i = 0; i < 4; i += 1) {
      const x = state.airX + (i - 1.5) * 50;
      state.walkers.push({ type: "mole", x, y: surfaceY(state.terrain, x) - 5, dir: random() > 0.5 ? 1 : -1, age: 0, digging: true, digTimer: 0, shooter, weapon: weaponIndex });
    }
  } else if (id === "blowtorch") {
    for (let d = 5; d < 40; d += 3) {
      carve(state.terrain, cat.x + cat.dir * d, cat.y - 7, 6);
    }
    state.terrainRevision += 1;
  } else if (id === "drill") {
    for (let d = 0; d < 50; d += 3) carve(state.terrain, cat.x, cat.y + d, 5);
    state.terrainRevision += 1;
    cat.y += 30;
  } else if (id === "beam" || id === "triple_beam") {
    const count = id === "triple_beam" ? 3 : 1;
    for (let i = 0; i < count; i += 1) {
      const bx = cat.x + cat.dir * (20 + i * 40);
      const by = surfaceY(state.terrain, bx) - 2;
      for (let x = bx - 20; x < bx + 20; x += 1) {
        if (x < 0 || x >= W) continue;
        if (surfaceY(state.terrain, x) > by) paintBridge(state.terrain, x, by);
      }
    }
    state.terrainRevision += 1;
  } else if (id === "baseball_bat") {
    for (const other of state.cats) {
      if (other === cat || !other.alive) continue;
      const rel = (other.x - cat.x) * cat.dir;
      if (rel > -4 && rel < 25 && Math.abs(other.y - cat.y) < 18) {
        hurt(state, other, 20);
        other.vx += cat.dir * 12;
        other.vy = -10;
        other.grounded = false;
      }
    }
    pushEvent(state, "melee", cat.x, cat.y - 8);
  } else if (id === "teleport") {
    cat.x = clamp(state.airX, 20, W - 20);
    cat.y = surfaceY(state.terrain, cat.x) - 5;
    cat.vx = 0;
    cat.vy = 0;
  } else if (id === "scales") {
    const enemy = aliveCats(state, otherTeam(team))[0];
    if (enemy) {
      const temp = cat.hp;
      cat.hp = enemy.hp;
      enemy.hp = temp;
    }
  } else if (id === "super_banana") {
    state.projs.push({ kind: "banana_manual", x: ox, y: oy, vx: dx * speed, vy: dy * speed, fuse: 10, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "holy_grenade") {
    state.projs.push({ kind: "holy", x: ox, y: oy, vx: dx * speed, vy: dy * speed, fuse: 4, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "flamethrower") {
    for (let i = 0; i < 10; i += 1) {
      state.pending.push({ at: (i * 50) / 1000, kind: "flame", cat: shooter, weapon: weaponIndex });
    }
  } else if (id === "salvation_army") {
    state.walkers.push({ type: "salvation", x: cat.x + cat.dir * 10, y: cat.y - 3, dir: cat.dir, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "mb_bomb") {
    state.projs.push({ kind: "grenade", x: ox, y: oy, vx: dx * speed * 0.7, vy: dy * speed * 0.7 - 2, fuse: 5, age: 0, damage: 120, big: true, shooter, weapon: weaponIndex });
  } else if (id === "gasoline") {
    state.projs.push({ kind: "grenade", x: ox, y: oy, vx: dx * speed, vy: dy * speed, fuse: 3, age: 0, shooter, weapon: weaponIndex, boomOptions: { burn: 4 } });
  } else if (id === "skunk") {
    state.walkers.push({ type: "skunk", x: cat.x + cat.dir * 10, y: cat.y - 3, dir: cat.dir, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "ming_vase") {
    state.projs.push({ kind: "grenade", x: ox, y: oy, vx: dx * speed, vy: dy * speed, fuse: 3, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "cattle_attack") {
    for (let i = 0; i < 4; i += 1) {
      state.projs.push({ kind: "cattle", x: state.airX + (i - 1.5) * 40, y: -20 - i * 30, vx: (random() - 0.5) * 2, vy: 4, age: 0, shooter, weapon: weaponIndex });
    }
  } else if (id === "carpet_bomb") {
    for (let i = 0; i < 8; i += 1) {
      state.projs.push({ kind: "burrito", x: state.airX + (i - 3.5) * 25, y: -10 - i * 15, vx: 0, vy: 4 + random(), age: 0, shooter, weapon: weaponIndex });
    }
  } else if (id === "mad_cow") {
    const count = 1 + Math.floor(random() * 5);
    for (let i = 0; i < count; i += 1) {
      state.walkers.push({ type: "cow", x: cat.x + cat.dir * (15 + i * 20), y: cat.y - 3, dir: cat.dir, age: i * 0.3, shooter, weapon: weaponIndex });
    }
  } else if (id === "old_lady") {
    state.walkers.push({ type: "granny", x: cat.x + cat.dir * 10, y: cat.y - 3, dir: cat.dir, age: 0, shooter, weapon: weaponIndex });
  } else if (id === "concrete_donkey") {
    for (let i = 0; i < 3; i += 1) {
      state.projs.push({ kind: "donkey", x: state.airX + (i - 1) * 50, y: -50 - i * 60, vx: 0, vy: 2 + i * 0.5, age: 0, shooter, weapon: weaponIndex });
    }
  } else if (id === "nuke_test") {
    for (const other of state.cats) {
      if (other.team !== team && other.alive) {
        other.status.poisoned = 10;
        hurt(state, other, 30);
      }
    }
    state.nukeMode = true;
  } else if (id === "armageddon") {
    for (let i = 0; i < 20; i += 1) {
      state.pending.push({ at: (i * 200) / 1000, kind: "armageddon", cat: shooter, weapon: weaponIndex });
    }
  } else if (id === "skip") {
    state.timer = 0;
    state.charging = false;
    state.power = 0;
    state.phase = "resolve";
    state.settle = 0;
    return;
  } else if (id === "surrender") {
    for (const other of state.cats) {
      if (other.team !== team) continue;
      other.alive = false;
      other.hp = 0;
    }
    state.phase = "resolve";
    state.settle = 0;
    return;
  } else if (id === "freeze") {
    cat.status.frozen = 3;
  } else if (id === "magic_bullet") {
    state.projs.push({
      kind: "magic",
      x: ox,
      y: oy,
      vx: dx * speed * 1.2,
      vy: dy * speed * 1.2,
      age: 0,
      target: nearestEnemyIndex(state, cat),
      shooter,
      weapon: weaponIndex,
      boomOptions: { burn: 2 },
    });
  }

  for (let i = projectilesBefore; i < state.projs.length; i += 1) {
    const projectile = state.projs[i];
    if (!projectile) continue;
    if (projectile.shooter === undefined) projectile.shooter = shooter;
    if (projectile.weapon === undefined) projectile.weapon = weaponIndex;
  }
  for (let i = walkersBefore; i < state.walkers.length; i += 1) {
    const walker = state.walkers[i];
    if (!walker) continue;
    if (walker.shooter === undefined) walker.shooter = shooter;
    if (walker.weapon === undefined) walker.weapon = weaponIndex;
  }

  state.charging = false;
  state.power = 0;
  state.phase = "resolve";
  state.settle = 0;
}

export function nearestEnemyIndex(state: CatsWarsState, cat: Cat): number | undefined {
  const enemies = state.cats
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.alive && entry.team !== cat.team);
  if (enemies.length === 0) return undefined;
  let best = enemies[0]!;
  let bestDistance = Infinity;
  for (const candidate of enemies) {
    const distance = Math.hypot(candidate.entry.x - cat.x, candidate.entry.y - cat.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }
  return best.index;
}

/* --------------------------------- actions ------------------------------- */

export type GameAction =
  | { type: "keys"; l: number; r: number; u: number; d: number }
  | { type: "jump" }
  | { type: "weapon"; w: number }
  | { type: "aim"; dir: number; a: number }
  | { type: "airx"; x: number }
  | { type: "charge" }
  | { type: "release" };

export function applyAction(state: CatsWarsState, action: GameAction, actor: number, random: RandomFn): void {
  if (state.phase !== "aim" && state.phase !== "resolve") return;
  if (actor !== state.turnTeam) return;
  const cat = state.cats[state.cur];
  if (!cat || !cat.alive) return;
  const aiming = state.phase === "aim";

  if (action.type === "keys") {
    state.keys[actor] = { l: action.l ? 1 : 0, r: action.r ? 1 : 0, u: action.u ? 1 : 0, d: action.d ? 1 : 0 };
  } else if (action.type === "jump") {
    if (cat.grounded && (aiming || state.retreat > 0)) {
      cat.vy = -4.2;
      cat.vx = cat.dir * 1.6;
      cat.grounded = false;
      pushEvent(state, "jump", cat.x, cat.y);
    }
  } else if (action.type === "weapon") {
    if (aiming && !state.charging) state.weapon = clamp(Math.round(action.w), 0, WEAPONS.length - 1);
  } else if (action.type === "aim") {
    if (aiming) {
      cat.dir = action.dir > 0 ? 1 : -1;
      state.aim = clamp(Number(action.a) || 0, AIM_MIN, AIM_MAX);
    }
  } else if (action.type === "airx") {
    if (aiming) state.airX = clamp(Number(action.x) || 0, 10, W - 10);
  } else if (action.type === "charge") {
    if (aiming && !state.charging) {
      const ammo = ammoOf(state, actor)[state.weapon];
      if (ammo !== 0) {
        state.charging = true;
        state.power = state.cheats.max ? 100 : 0;
      }
    }
  } else if (action.type === "release") {
    if (aiming && state.charging) {
      fireWeapon(state, random);
    } else if (state.phase === "resolve") {
      for (const projectile of state.projs) {
        if (projectile.kind === "sheep" || projectile.kind === "banana_manual") projectile.detonate = true;
      }
      for (const walker of state.walkers) {
        if (walker.type === "sheep" || walker.type === "salvation" || walker.type === "super_sheep") walker.detonate = true;
      }
    }
  }
}

export function control(state: CatsWarsState, dt: number): void {
  const keys = state.keys[state.turnTeam === 0 ? 0 : 1] ?? emptyKeys();
  const cat = state.cats[state.cur];
  if (!cat || !cat.alive) return;
  if (state.phase === "aim") {
    if (!state.charging) {
      const weapon = WEAPONS[state.weapon];
      if (isAirWeapon(weapon) || weapon?.id === "teleport") {
        if (keys.l) state.airX = clamp(state.airX - 4, 10, W - 10);
        if (keys.r) state.airX = clamp(state.airX + 4, 10, W - 10);
      } else if (keys.l) {
        walk(state, cat, -1);
      } else if (keys.r) {
        walk(state, cat, 1);
      }
    }
    if (keys.u) state.aim = clamp(state.aim + 60 * dt, AIM_MIN, AIM_MAX);
    if (keys.d) state.aim = clamp(state.aim - 60 * dt, AIM_MIN, AIM_MAX);
  } else if (state.phase === "resolve" && state.retreat > 0) {
    if (keys.l) walk(state, cat, -1);
    else if (keys.r) walk(state, cat, 1);
  }
}

/* ---------------------------------- bot ---------------------------------- */

export function resetBot(bot: BotMemory): void {
  bot.state = "wait";
  bot.wait = 0.9;
  bot.moveTime = 0;
  bot.lastX = 0;
  bot.lastTurnTime = 0;
  bot.flee = 0;
  bot.target = -1;
  bot.goalX = 0;
  bot.shot = null;
}

function simRocket(state: CatsWarsState, x: number, y: number, vx: number, vy: number, wind: number, tx: number, ty: number, me: number): number {
  for (let i = 0; i < 500; i += 1) {
    vy += 0.15;
    vx += wind * 0.0012;
    const steps = Math.ceil(Math.hypot(vx, vy));
    for (let j = 0; j < steps; j += 1) {
      x += vx / steps;
      y += vy / steps;
      if (solid(state.terrain, x, y) || hitsCat(state, x, y, me)) {
        let penalty = 0;
        const meCat = state.cats[me];
        for (const other of state.cats) {
          if (other.alive && other !== meCat && meCat && other.team === meCat.team && Math.hypot(other.x - x, other.y - 7 - y) < 40) penalty += 150;
        }
        if (meCat && Math.hypot(meCat.x - x, meCat.y - 7 - y) < 48) penalty += 250;
        return Math.hypot(x - tx, y - ty) + penalty;
      }
    }
    if (x < -50 || x > W + 50 || y > H) return 1e9;
  }
  return 1e9;
}

export interface RocketPlan {
  distance: number;
  angle: number;
  power: number;
}

export function solveRocket(state: CatsWarsState, catIndex: number, dir: number, targetX: number, targetY: number, wind: number): RocketPlan {
  const cat = state.cats[catIndex];
  let best: RocketPlan = { distance: 1e9, angle: 30, power: 60 };
  if (!cat) return best;
  for (let angle = -15; angle <= 80; angle += 2.5) {
    for (let power = 20; power <= 100; power += 4) {
      const radians = (angle * Math.PI) / 180;
      const speed = 2 + power * 0.08;
      const distance = simRocket(
        state,
        cat.x + dir * Math.cos(radians) * 12,
        cat.y - 8 - Math.sin(radians) * 12,
        dir * Math.cos(radians) * speed,
        -Math.sin(radians) * speed,
        wind,
        targetX,
        targetY - 7,
        catIndex,
      );
      if (distance < best.distance) best = { distance, angle, power };
    }
  }
  return best;
}

function planBot(state: CatsWarsState, bot: BotMemory): void {
  const cat = state.cats[state.cur];
  if (!cat) return;
  const difficulty = state.level?.difficulty ?? "medium";
  const enemies = aliveCats(state, 0);
  const score = (target: Cat): number =>
    Math.abs(target.x - cat.x) + (difficulty === "easy" ? 0 : target.hp * (difficulty === "medium" ? 1.2 : 2.5));
  const sorted = [...enemies].sort((a, b) => score(a) - score(b));
  const target = sorted[0];
  bot.target = target ? state.cats.indexOf(target) : -1;
  if (!target) return;
  const dx = target.x - cat.x;
  const distance = Math.abs(dx);
  let goalX = cat.x;
  if (distance > 380) goalX = cat.x + Math.sign(dx) * (distance - 340);
  else if (difficulty !== "easy" && distance > 60) {
    let bestY = surfaceY(state.terrain, cat.x);
    let bestX = cat.x;
    for (let x = cat.x - 90; x <= cat.x + 90; x += 6) {
      if (x < 20 || x > W - 20) continue;
      const y = surfaceY(state.terrain, x);
      if (y < bestY - 10) {
        bestY = y;
        bestX = x;
      }
    }
    goalX = bestX;
  }
  bot.goalX = clamp(goalX, 16, W - 16);
  bot.state = "move";
  bot.moveTime = 0;
  bot.lastX = cat.x;
  bot.lastTurnTime = 0;
}

function solveBot(state: CatsWarsState, bot: BotMemory, random: RandomFn): void {
  const cat = state.cats[state.cur];
  if (!cat) return;
  const target = bot.target >= 0 ? state.cats[bot.target] : undefined;
  const liveTarget = target && target.alive ? target : aliveCats(state, 0)[0];
  if (!liveTarget) {
    bot.shot = { weapon: 0, aim: 30, power: 50, dir: cat.dir };
    return;
  }
  const dx = liveTarget.x - cat.x;
  const dy = cat.y - 8 - (liveTarget.y - 7);
  const distance = Math.abs(dx);
  const dir = dx >= 0 ? 1 : -1;
  const difficulty = state.level?.difficulty ?? "medium";
  const error: readonly [number, number] =
    difficulty === "easy" ? [10, 18] : difficulty === "medium" ? [4, 7] : [1.2, 2];
  const rnd = (): number => random() * 2 - 1;
  const has = (weapon: number): boolean => {
    const ammo = ammoOf(state, 1)[weapon];
    return ammo !== undefined && ammo !== 0;
  };
  let shot: BotShot | null = null;

  if (distance < 22 && Math.abs(dy) < 16) shot = { weapon: 15, aim: 0, power: 1, dir };
  else if (distance < 35 && has(16) && random() < 0.7) shot = { weapon: 16, aim: 0, power: 1, dir };
  else if (distance < 48 && difficulty !== "easy" && has(20) && random() < 0.7) shot = { weapon: 20, aim: 0, power: 1, dir };
  else if (distance < 150 && has(10) && random() < 0.5) shot = { weapon: 10, aim: clamp((Math.atan2(dy, distance) * 180) / Math.PI + rnd() * (error[0] ?? 0), AIM_MIN, AIM_MAX), power: 1, dir };
  else if (distance < 240 && has(2) && random() < 0.45) shot = { weapon: 2, aim: clamp((Math.atan2(dy, distance) * 180) / Math.PI + rnd() * (error[0] ?? 0), AIM_MIN, AIM_MAX), power: 1, dir };
  else if (distance > 220 && has(25) && difficulty !== "easy" && random() < 0.4) shot = { weapon: 25, aim: 0, power: 1, dir, airX: clamp(liveTarget.x + rnd() * (error[0] ?? 0) * 8, 10, W - 10) };
  else if (distance > 160 && has(26) && random() < 0.3) shot = { weapon: 26, aim: 0, power: 1, dir, airX: clamp(liveTarget.x + rnd() * (error[0] ?? 0) * 6, 10, W - 10) };
  else if (distance > 120 && has(1) && random() < 0.28) shot = { weapon: 1, aim: clamp((Math.atan2(dy, distance) * 180) / Math.PI + rnd() * (error[0] ?? 0), AIM_MIN, AIM_MAX), power: 1, dir };
  else if (distance < 280 && has(41) && random() < 0.2) shot = { weapon: 41, aim: clamp((Math.atan2(dy, distance) * 180) / Math.PI + rnd() * (error[0] ?? 0), AIM_MIN, AIM_MAX), power: clamp(45 + random() * 35, 20, 100), dir };
  if (!shot) {
    const plan = solveRocket(state, state.cur, dir, liveTarget.x, liveTarget.y, state.wind);
    shot = {
      weapon: 0,
      aim: clamp(plan.angle + rnd() * (error[0] ?? 0), AIM_MIN, AIM_MAX),
      power: clamp(plan.power * (1 + (rnd() * (error[1] ?? 0)) / 100), 10, 100),
      dir,
    };
  }
  bot.shot = shot;
}

export function botStep(state: CatsWarsState, bot: BotMemory, dt: number, random: RandomFn): void {
  if (state.mode !== "ai" || state.turnTeam !== 1) return;
  const cat = state.cats[state.cur];
  if (!cat || !cat.alive) return;
  const keys: Keys = { l: 0, r: 0, u: 0, d: 0 };
  state.keys[1] = keys;
  if (state.phase === "resolve") {
    if (state.retreat > 0 && bot.flee) {
      if (bot.flee > 0) keys.r = 1;
      else keys.l = 1;
    }
    return;
  }
  if (state.phase !== "aim") return;
  if (state.timer < 1.5 && bot.state !== "shoot") {
    solveBot(state, bot, random);
    bot.state = "shoot";
  }
  if (bot.state === "wait") {
    bot.wait -= dt;
    if (bot.wait <= 0) planBot(state, bot);
    return;
  }
  if (bot.state === "move") {
    const dx = bot.goalX - cat.x;
    bot.moveTime += dt;
    if (Math.abs(dx) < 5 || bot.moveTime > 7) {
      solveBot(state, bot, random);
      bot.state = "shoot";
      return;
    }
    if (dx > 0) keys.r = 1;
    else keys.l = 1;
    bot.lastTurnTime += dt;
    if (bot.lastTurnTime > 0.5) {
      if (Math.abs(cat.x - bot.lastX) < 3) applyAction(state, { type: "jump" }, 1, random);
      bot.lastX = cat.x;
      bot.lastTurnTime = 0;
    }
    return;
  }
  if (bot.state === "shoot") {
    const shot = bot.shot;
    if (!shot) return;
    cat.dir = shot.dir;
    state.weapon = shot.weapon;
    if (shot.airX !== undefined) state.airX = shot.airX;
    const delta = shot.aim - state.aim;
    if (Math.abs(delta) > 1.2) {
      state.aim += Math.sign(delta) * Math.min(Math.abs(delta), 70 * dt);
      return;
    }
    state.aim = shot.aim;
    if (!state.charging) {
      applyAction(state, { type: "charge" }, 1, random);
      return;
    }
    if (state.power >= shot.power) {
      if (shot.weapon === 20) bot.flee = -shot.dir;
      applyAction(state, { type: "release" }, 1, random);
      bot.state = "done";
    }
  }
}

/* ------------------------------- main step ------------------------------- */

export interface StepContext {
  dt: number;
  random: RandomFn;
  bot?: BotMemory;
}

export function stepGame(state: CatsWarsState, ctx: StepContext): void {
  const { dt, random } = ctx;
  if (state.phase === "over") return;

  if (state.bannerTime > 0) state.bannerTime -= dt;

  for (const cat of state.cats) stepCat(state, cat, dt, random);
  stepWalkers(state, dt, random);
  stepCrates(state, random);
  stepMines(state);
  stepPending(state, dt, random);
  stepProjectiles(state, dt, random);
  if (isMatchOver(state)) return;

  if (ctx.bot) botStep(state, ctx.bot, dt, random);
  control(state, dt);
  if (state.charging) {
    state.power = Math.min(100, state.power + 70 * dt);
    if (state.power >= 100) fireWeapon(state, random);
  }
  if (state.phase === "aim") {
    if (!state.cheats.freeze) state.timer -= dt;
    const cat = state.cats[state.cur];
    if (state.timer <= 0 || !cat || !cat.alive) {
      state.timer = 0;
      state.charging = false;
      state.power = 0;
      state.phase = "resolve";
      state.settle = 0;
    }
  } else if (state.phase === "resolve") {
    if (state.retreat > 0) state.retreat -= dt;
    const busy =
      state.projs.length > 0 ||
      state.walkers.length > 0 ||
      state.pending.length > 0 ||
      state.cats.some((cat) => cat.alive && (!cat.grounded || Math.abs(cat.vx) > 0.1)) ||
      state.crates.some((crate) => crate.vy > 0);
    if (!busy && state.retreat <= 0) {
      state.settle += dt;
      if (state.settle > 0.8) endTurn(state, random, ctx.bot);
    } else {
      state.settle = 0;
    }
  }
}

/* -------------------------------- preview -------------------------------- */

export interface PreviewPoint {
  x: number;
  y: number;
}

/** Rough dotted trajectory for the aim guide (rocket physics). */
export function previewTrajectory(state: CatsWarsState, steps = 48): PreviewPoint[] {
  const cat = state.cats[state.cur];
  if (!cat) return [];
  const angle = (state.aim * Math.PI) / 180;
  const dx = cat.dir * Math.cos(angle);
  const dy = -Math.sin(angle);
  const speed = 2 + state.power * 0.08;
  let x = cat.x + dx * 12;
  let y = cat.y - 8 + dy * 12;
  let vx = dx * speed;
  let vy = dy * speed;
  const points: PreviewPoint[] = [];
  for (let i = 0; i < steps; i += 1) {
    vy += 0.15;
    vx += state.wind * 0.0012;
    x += vx;
    y += vy;
    if (x < 0 || x > W || y > WL) break;
    if (solid(state.terrain, x, y)) break;
    points.push({ x, y });
  }
  return points;
}

/** True when the current weapon targets the sky (air strike / teleport). */
export function airSelected(state: CatsWarsState): boolean {
  const weapon = WEAPONS[state.weapon];
  return isAirWeapon(weapon) || weapon?.id === "teleport";
}

/** Descriptive wind label used by the HUD. */
export function windLabel(wind: number): string {
  if (!wind) return "0";
  return `${wind > 0 ? "\u2192" : "\u2190"} ${Math.abs(wind)}`;
}
