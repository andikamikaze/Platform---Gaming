/*
 * Pure Zombie Survival rules, ported from Gaming/zombie-survival.js.
 *
 * The legacy game is a roguelite arena: connected procedural arenas, zombie
 * waves with telegraphed strikes, stackable skill drafts, weapon/item drops
 * and a boss with stomp/charge/summon attacks. This module keeps the legacy
 * constants and simulation (combat, AI, waves, draft, cheats, hint) and the
 * seeded arena generator. No Phaser, no DOM: the scene, the session, the
 * campaign validator and the unit tests all share it.
 */

/* ------------------------------- helpers -------------------------------- */

export const TAU = Math.PI * 2;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export const hyp = Math.hypot;

/** Deterministic mulberry32 generator (same stream as the legacy game). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Serializable RNG holder used by the run state. */
export interface RngHolder {
  rngState: number;
}

/** Advances a serializable mulberry32 stream (`RunState` implements the shape). */
export function nextRandom(holder: RngHolder): number {
  holder.rngState = (holder.rngState + 0x6d2b79f5) | 0;
  let t = holder.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** One straight chase step (used when line of sight is clear). */
export function chaseStep(
  zx: number,
  zy: number,
  px: number,
  py: number,
  spd: number,
  dt: number,
): { x: number; y: number } {
  const dx = px - zx;
  const dy = py - zy;
  const d = hyp(dx, dy);
  if (d < 0.0001) return { x: zx, y: zy };
  return { x: zx + (dx / d) * spd * dt, y: zy + (dy / d) * spd * dt };
}

/** Is (tx,ty) inside a swing arc centred on (px,py) facing `f`? */
export function inSwingArc(
  px: number,
  py: number,
  f: number,
  tx: number,
  ty: number,
  radius: number,
  halfDeg: number,
): boolean {
  const dx = tx - px;
  const dy = ty - py;
  if (dx * dx + dy * dy > radius * radius) return false;
  let a = Math.atan2(dy, dx) - f;
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return Math.abs(a) <= (halfDeg * Math.PI) / 180;
}

/* ---------------------------- arena & levels ----------------------------- */

export const W = 600;
export const H = 480;
export const CELL = 40;
export const COLS = W / CELL;
export const ROWS = H / CELL;

export const PADS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [COLS - 2, 1],
  [1, ROWS - 2],
  [COLS - 2, ROWS - 2],
];
export const PAD_NAMES = ["NW", "NE", "SW", "SE"] as const;

/** Blocked/open cell indexes of one generated arena. Plain serialisable data. */
export interface ArenaMap {
  blocked: number[];
  open: number[];
}

/**
 * Legacy connected arena generator: the border ring and spawn pads always
 * stay open, a flood fill from the centre carves L corridors to disconnected
 * pads/ring cells and unreachable pockets become obstacles.
 */
export function generateLevel(seed: number): ArenaMap {
  const rnd = mulberry32(seed);
  const open = new Uint8Array(COLS * ROWS).fill(1);
  const idx = (c: number, r: number): number => r * COLS + c;
  const cc = COLS >> 1;
  const cr = ROWS >> 1;
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const border = c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1;
      const nearCenter = Math.abs(c - cc) <= 1 && Math.abs(r - cr) <= 1;
      const pad = PADS.some(([pc, pr]) => pc === c && pr === r);
      if (!border && !nearCenter && !pad && rnd() < 0.17) open[idx(c, r)] = 0;
    }
  }
  const bfs = (): Int16Array => {
    const d = new Int16Array(COLS * ROWS).fill(-1);
    const q = [idx(cc, cr)];
    d[q[0] ?? 0] = 0;
    for (let h = 0; h < q.length; h += 1) {
      const i = q[h] ?? 0;
      const c = i % COLS;
      const r = (i / COLS) | 0;
      const nb: ReadonlyArray<readonly [number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dc, dr] of nb) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const ni = idx(nc, nr);
        if (open[ni] && (d[ni] ?? -1) < 0) {
          d[ni] = (d[i] ?? 0) + 1;
          q.push(ni);
        }
      }
    }
    return d;
  };
  const carve = (c: number, r: number): void => {
    let x = cc;
    let y = cr;
    while (x !== c) {
      open[idx(x, y)] = 1;
      x += Math.sign(c - x);
    }
    while (y !== r) {
      open[idx(x, y)] = 1;
      y += Math.sign(r - y);
    }
    open[idx(c, r)] = 1;
  };
  let d = bfs();
  for (const [pc, pr] of PADS) if ((d[idx(pc, pr)] ?? -1) < 0) carve(pc, pr);
  d = bfs();
  for (let c = 0; c < COLS; c += 1) {
    for (const r of [0, ROWS - 1]) if (open[idx(c, r)] && (d[idx(c, r)] ?? -1) < 0) carve(c, r);
  }
  for (let r = 0; r < ROWS; r += 1) {
    for (const c of [0, COLS - 1]) if (open[idx(c, r)] && (d[idx(c, r)] ?? -1) < 0) carve(c, r);
  }
  d = bfs();
  for (let i = 0; i < open.length; i += 1) if (open[i] && (d[i] ?? -1) < 0) open[i] = 0;
  const cells: number[] = [];
  for (let i = 0; i < open.length; i += 1) if (!open[i]) cells.push(i);
  return { blocked: cells, open: Array.from(open) };
}

/** True when every open cell and every spawn pad is reachable from the centre. */
export function arenaConnected(arena: ArenaMap): boolean {
  const start = (ROWS >> 1) * COLS + (COLS >> 1);
  if (!arena.open[start]) return false;
  const seen = new Uint8Array(COLS * ROWS);
  const q = [start];
  seen[start] = 1;
  let reached = 0;
  while (q.length) {
    const i = q.pop() ?? 0;
    reached += 1;
    const c = i % COLS;
    const r = (i / COLS) | 0;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const ni = nr * COLS + nc;
      if (arena.open[ni] && !seen[ni]) {
        seen[ni] = 1;
        q.push(ni);
      }
    }
  }
  let total = 0;
  for (const value of arena.open) total += value;
  if (reached !== total) return false;
  return PADS.every(([pc, pr]) => arena.open[pr * COLS + pc] === 1);
}

/* ------------------------------ game data ------------------------------- */

export const PLAYER_BASE = { hp: 100, spd: 190, r: 12, dashCd: 2, dashDur: 0.16 } as const;
export const WAVE_HEAL = 12;

export const PLAYER_PALETTES: ReadonlyArray<{ body: string; edge: string; hood: string; name: string }> = [
  { body: "#3b82f6", edge: "#bfdbfe", hood: "#1d4ed8", name: "Blue" },
  { body: "#f97316", edge: "#fed7aa", hood: "#c2410c", name: "Orange" },
];

export type WeaponKey = "bat" | "katana" | "hammer" | "spear" | "pistol" | "shotgun" | "smg" | "rifle";

export interface WeaponDef {
  name: string;
  kind: "melee" | "gun";
  dmg: number;
  cd: number;
  range: number;
  half: number;
  kb: number;
  color: string;
  glyph: string;
  speed: number;
  ammo: number;
  spread: number;
  pellets: number;
  pierce: number;
}

export const WEAPONS: Record<WeaponKey, WeaponDef> = {
  bat: { name: "Bat", kind: "melee", dmg: 16, cd: 0.45, range: 46, half: 55, kb: 180, color: "#fbbf24", glyph: "B", speed: 0, ammo: 0, spread: 0, pellets: 0, pierce: 0 },
  katana: { name: "Katana", kind: "melee", dmg: 22, cd: 0.3, range: 58, half: 62, kb: 150, color: "#e2e8f0", glyph: "K", speed: 0, ammo: 0, spread: 0, pellets: 0, pierce: 0 },
  hammer: { name: "War Hammer", kind: "melee", dmg: 40, cd: 0.85, range: 52, half: 75, kb: 340, color: "#94a3b8", glyph: "H", speed: 0, ammo: 0, spread: 0, pellets: 0, pierce: 0 },
  spear: { name: "Spear", kind: "melee", dmg: 26, cd: 0.5, range: 86, half: 22, kb: 230, color: "#fb923c", glyph: "S", speed: 0, ammo: 0, spread: 0, pellets: 0, pierce: 0 },
  pistol: { name: "Pistol", kind: "gun", dmg: 14, cd: 0.26, range: 0, half: 0, kb: 120, color: "#60a5fa", glyph: "P", speed: 430, ammo: 48, spread: 0.05, pellets: 0, pierce: 0 },
  shotgun: { name: "Shotgun", kind: "gun", dmg: 9, cd: 0.85, range: 0, half: 0, kb: 260, color: "#f472b6", glyph: "G", speed: 400, ammo: 20, spread: 0.3, pellets: 5, pierce: 0 },
  smg: { name: "SMG", kind: "gun", dmg: 7, cd: 0.11, range: 0, half: 0, kb: 80, color: "#34d399", glyph: "M", speed: 460, ammo: 110, spread: 0.14, pellets: 0, pierce: 0 },
  rifle: { name: "Rail Rifle", kind: "gun", dmg: 34, cd: 0.7, range: 0, half: 0, kb: 200, color: "#a78bfa", glyph: "R", speed: 560, ammo: 14, spread: 0.01, pellets: 0, pierce: 3 },
};

export const WEAPON_KEYS = Object.keys(WEAPONS) as WeaponKey[];

export const RARITY_ORDER = ["common", "uncommon", "rare", "epic", "legendary"] as const;

export type Rarity = (typeof RARITY_ORDER)[number];

/**
 * One table for draw weights, tag colours and pop text. `w` is a share of 100;
 * `bg`/`fg` are the flat tag pair and `pop` is the bright canvas colour.
 */
export const RARITY: Record<
  Rarity,
  { w: number; label: string; pips: number; bg: string; fg: string; pop: string }
> = {
  common: { w: 50, label: "Common", pips: 0, bg: "#c0c0c0", fg: "#000000", pop: "#c0c0c0" },
  uncommon: { w: 28, label: "Uncommon", pips: 1, bg: "#008000", fg: "#ffffff", pop: "#00ff00" },
  rare: { w: 14, label: "Rare", pips: 2, bg: "#000080", fg: "#ffffff", pop: "#00ffff" },
  epic: { w: 6, label: "Epic", pips: 3, bg: "#800080", fg: "#ffffff", pop: "#ff00ff" },
  legendary: { w: 2, label: "Legendary", pips: 4, bg: "#ffff00", fg: "#000000", pop: "#ffff00" },
};

export interface SummonSpec {
  count: number;
  behavior: "melee" | "ranged" | "heal" | "explode";
  life: number;
  rate: number;
  damage: number;
  range: number;
  color: string;
  icon: string;
  slow?: number;
  burn?: number;
}

export interface AbilityDef {
  id: string;
  name: string;
  icon: string;
  cooldown: number;
  damage: number;
  radius: number;
  desc: string;
  /** How the cast resolves; the parameters below refine the primitive. */
  kind: "projectile" | "nova" | "dash" | "chain" | "buff" | "multi" | "execute" | "summon";
  count?: number;
  spread?: number;
  speed?: number;
  pierce?: number;
  explode?: number;
  color?: string;
  burn?: number;
  slow?: number;
  poison?: number;
  shake?: number;
  chain?: number;
  dash?: number;
  freeze?: number;
  invuln?: number;
  fury?: number;
  furyMul?: number;
  /** Centre the burst on the aim point or nearest enemy instead of the player. */
  atTarget?: boolean;
  /** Repeat a nova this many times at small offsets. */
  bursts?: number;
  /** Pay HP before the cast resolves. */
  hpCost?: number;
  /** Heal after the cast resolves. */
  heal?: number;
  /** Drag nearby zombies toward the burst centre before it explodes. */
  pull?: boolean;
  /** Seconds of invisibility. */
  cloak?: number;
  /** Seconds of the coffee speed boost. */
  coffee?: number;
  /** Steer the projectile toward the nearest enemy. */
  homing?: boolean;
  /** Ricochets after the first hit. */
  bounce?: number;
  /** Child projectiles spawned on impact. */
  split?: number;
  /** Fly out, then curve back to the caster. */
  boomerang?: boolean;
  /** Seconds of counter-attack stance. */
  counter?: number;
  /** Temporary orbiting blades and their duration. */
  orbits?: number;
  orbitTime?: number;
  /** Summoned helpers for summon-kind abilities. */
  summon?: SummonSpec;
}

/** Active abilities granted by drafted skills, cast from three toolbar slots. */
export const ABILITIES = {
  fireball: {
    id: "fireball",
    name: "Fireball",
    icon: "flame",
    cooldown: 3.5,
    damage: 26,
    radius: 40,
    desc: "Launch a fireball that explodes on impact.",
    kind: "projectile",
    explode: 26,
    speed: 300,
    color: "#ff6b35",
  },
  "triple-shot": {
    id: "triple-shot",
    name: "Triple Shot",
    icon: "send",
    cooldown: 3,
    damage: 12,
    radius: 0,
    desc: "Fire three bolts in a fan.",
    kind: "projectile",
    count: 3,
    spread: 0.28,
    speed: 340,
    color: "#fde68a",
  },
  "piercing-bolt": {
    id: "piercing-bolt",
    name: "Piercing Bolt",
    icon: "arrowRight",
    cooldown: 3.5,
    damage: 22,
    radius: 0,
    desc: "A bolt that pierces up to four enemies.",
    kind: "projectile",
    pierce: 4,
    speed: 420,
    color: "#22d3ee",
  },
  "heavy-cannon": {
    id: "heavy-cannon",
    name: "Heavy Cannon",
    icon: "circle",
    cooldown: 5,
    damage: 18,
    radius: 46,
    desc: "A slow shell that explodes for heavy damage.",
    kind: "projectile",
    explode: 40,
    speed: 240,
    color: "#f97316",
  },
  "chain-lightning": {
    id: "chain-lightning",
    name: "Chain Lightning",
    icon: "cloudLightning",
    cooldown: 4,
    damage: 16,
    radius: 150,
    desc: "Lightning jumps between up to three enemies.",
    kind: "chain",
    chain: 3,
  },
  "ice-storm": {
    id: "ice-storm",
    name: "Ice Storm",
    icon: "cloudSnow",
    cooldown: 5.5,
    damage: 18,
    radius: 120,
    desc: "A freezing burst that slows everything it hits.",
    kind: "nova",
    slow: 0.3,
  },
  "poison-cloud": {
    id: "poison-cloud",
    name: "Poison Cloud",
    icon: "droplet",
    cooldown: 5,
    damage: 10,
    radius: 110,
    desc: "A toxic burst that poisons nearby enemies.",
    kind: "nova",
    poison: 4,
  },
  earthquake: {
    id: "earthquake",
    name: "Earthquake",
    icon: "activity",
    cooldown: 6,
    damage: 26,
    radius: 130,
    desc: "A shockwave that shakes the whole arena.",
    kind: "nova",
    shake: 0.5,
  },
  "whirlwind-slash": {
    id: "whirlwind-slash",
    name: "Whirlwind Slash",
    icon: "rotateCw",
    cooldown: 3.5,
    damage: 24,
    radius: 72,
    desc: "Spin once, cutting everything around you.",
    kind: "nova",
  },
  "dash-strike": {
    id: "dash-strike",
    name: "Dash Strike",
    icon: "wind",
    cooldown: 4,
    damage: 30,
    radius: 50,
    desc: "Dash forward and slam the landing point.",
    kind: "dash",
    dash: 96,
  },
  "berserk-mode": {
    id: "berserk-mode",
    name: "Berserk Mode",
    icon: "flame",
    cooldown: 10,
    damage: 0,
    radius: 0,
    desc: "Five seconds of +60% damage.",
    kind: "buff",
    fury: 5,
    furyMul: 1.6,
  },
  "time-freeze": {
    id: "time-freeze",
    name: "Time Freeze",
    icon: "clock",
    cooldown: 12,
    damage: 0,
    radius: 0,
    desc: "Freeze every zombie for three seconds.",
    kind: "buff",
    freeze: 3,
  },
  "divine-shield": {
    id: "divine-shield",
    name: "Divine Shield",
    icon: "shieldCheck",
    cooldown: 14,
    damage: 0,
    radius: 0,
    desc: "Become invulnerable for three seconds.",
    kind: "buff",
    invuln: 3,
  },
  "ground-slam": {
    id: "ground-slam",
    name: "Ground Slam",
    icon: "arrowDown",
    cooldown: 5,
    damage: 30,
    radius: 100,
    desc: "Shockwave that damages and knocks back nearby zombies.",
    kind: "nova",
    shake: 0.3,
  },
  "flame-nova": {
    id: "flame-nova",
    name: "Flame Nova",
    icon: "sparkles",
    cooldown: 6,
    damage: 34,
    radius: 120,
    desc: "A ring of fire burns everything around you.",
    kind: "nova",
    burn: 6,
  },
  "spiral-shot": {
    id: "spiral-shot",
    name: "Spiral Shot",
    icon: "orbit",
    cooldown: 4,
    damage: 10,
    radius: 0,
    desc: "Fire a full ring of bolts.",
    kind: "projectile",
    count: 8,
    spread: 6.283,
    speed: 300,
    color: "#a5b4fc",
  },
  uppercut: {
    id: "uppercut",
    name: "Uppercut",
    icon: "arrowUp",
    cooldown: 3.5,
    damage: 34,
    radius: 56,
    desc: "A rising blow that throws enemies back.",
    kind: "nova",
    shake: 0.2,
  },
  apocalypse: {
    id: "apocalypse",
    name: "Apocalypse",
    icon: "sun",
    cooldown: 20,
    damage: 60,
    radius: 320,
    desc: "A screen-wide energy blast.",
    kind: "nova",
    shake: 0.7,
  },
  "meteor-strike": {
    id: "meteor-strike",
    name: "Meteor Strike",
    icon: "arrowDown",
    cooldown: 7,
    damage: 40,
    radius: 90,
    desc: "Call a meteor onto the aimed area.",
    kind: "nova",
    atTarget: true,
    shake: 0.3,
  },
  "shadow-explosion": {
    id: "shadow-explosion",
    name: "Shadow Explosion",
    icon: "moon",
    cooldown: 5,
    damage: 32,
    radius: 80,
    desc: "A dark blast at the aimed area.",
    kind: "nova",
    atTarget: true,
  },
  "holy-rain": {
    id: "holy-rain",
    name: "Holy Rain",
    icon: "cloudSun",
    cooldown: 8,
    damage: 20,
    radius: 60,
    desc: "Five holy bursts rain across the arena.",
    kind: "nova",
    bursts: 5,
  },
  "thunder-field": {
    id: "thunder-field",
    name: "Thunder Field",
    icon: "cloudLightning",
    cooldown: 6,
    damage: 18,
    radius: 110,
    desc: "A static burst that chains to nearby enemies.",
    kind: "nova",
    chain: 3,
  },
  "blade-dance": {
    id: "blade-dance",
    name: "Blade Dance",
    icon: "swords",
    cooldown: 4.5,
    damage: 25,
    radius: 160,
    desc: "Strike the three nearest enemies.",
    kind: "multi",
    count: 3,
  },
  "execution-strike": {
    id: "execution-strike",
    name: "Execution Strike",
    icon: "alertOctagon",
    cooldown: 5,
    damage: 45,
    radius: 200,
    desc: "Finish the weakest enemy in range.",
    kind: "execute",
  },
  "blood-sacrifice": {
    id: "blood-sacrifice",
    name: "Blood Sacrifice",
    icon: "heart",
    cooldown: 7,
    damage: 55,
    radius: 150,
    desc: "Spend 15 HP for a massive blast.",
    kind: "nova",
    hpCost: 15,
    shake: 0.35,
  },
  "soul-drain": {
    id: "soul-drain",
    name: "Soul Drain",
    icon: "droplet",
    cooldown: 6,
    damage: 20,
    radius: 100,
    desc: "Drain nearby enemies and heal 12 HP.",
    kind: "nova",
    heal: 12,
  },
  "gravity-well": {
    id: "gravity-well",
    name: "Gravity Well",
    icon: "circleDot",
    cooldown: 7,
    damage: 22,
    radius: 120,
    desc: "Pull enemies in, then detonate.",
    kind: "nova",
    pull: true,
  },
  invisibility: {
    id: "invisibility",
    name: "Invisibility",
    icon: "eyeOff",
    cooldown: 12,
    damage: 0,
    radius: 0,
    desc: "Vanish for four seconds.",
    kind: "buff",
    cloak: 4,
  },
  "time-warp": {
    id: "time-warp",
    name: "Time Warp",
    icon: "clock",
    cooldown: 12,
    damage: 0,
    radius: 0,
    desc: "Slow enemies and speed yourself up.",
    kind: "buff",
    freeze: 1.5,
    coffee: 6,
  },
  "dragon-transformation": {
    id: "dragon-transformation",
    name: "Dragon Transformation",
    icon: "flame",
    cooldown: 16,
    damage: 26,
    radius: 110,
    desc: "Take dragon form: fury, speed and a fiery burst.",
    kind: "buff",
    fury: 6,
    furyMul: 1.6,
    burn: 5,
    coffee: 4,
  },
  "homing-missile": {
    id: "homing-missile",
    name: "Homing Missile",
    icon: "navigation",
    cooldown: 3.5,
    damage: 20,
    radius: 0,
    desc: "A missile that tracks the nearest enemy.",
    kind: "projectile",
    homing: true,
    speed: 260,
    color: "#f472b6",
  },
  "ricochet-arrow": {
    id: "ricochet-arrow",
    name: "Ricochet Arrow",
    icon: "cornerDownRight",
    cooldown: 4,
    damage: 16,
    radius: 0,
    desc: "An arrow that ricochets to three more enemies.",
    kind: "projectile",
    bounce: 3,
    speed: 380,
    color: "#fde68a",
  },
  "split-projectile": {
    id: "split-projectile",
    name: "Split Projectile",
    icon: "share2",
    cooldown: 4.5,
    damage: 24,
    radius: 0,
    desc: "A shell that splits into three on impact.",
    kind: "projectile",
    split: 1,
    speed: 320,
    color: "#a5b4fc",
  },
  "boomerang-blade": {
    id: "boomerang-blade",
    name: "Boomerang Blade",
    icon: "rotateCcw",
    cooldown: 4,
    damage: 18,
    radius: 0,
    desc: "A blade that flies out and returns, cutting on the way.",
    kind: "projectile",
    boomerang: true,
    pierce: 6,
    speed: 300,
    color: "#e5e7eb",
  },
  "shadow-dash": {
    id: "shadow-dash",
    name: "Shadow Dash",
    icon: "wind",
    cooldown: 4,
    damage: 28,
    radius: 60,
    desc: "Blink forward in a burst of shadow.",
    kind: "dash",
    dash: 90,
    color: "#a78bfa",
  },
  "phantom-slash": {
    id: "phantom-slash",
    name: "Phantom Slash",
    icon: "swords",
    cooldown: 5,
    damage: 30,
    radius: 100,
    desc: "Shadow blades cut from every direction.",
    kind: "nova",
    color: "#a78bfa",
  },
  "spin-attack": {
    id: "spin-attack",
    name: "Spin Attack",
    icon: "rotateCw",
    cooldown: 3.5,
    damage: 28,
    radius: 80,
    desc: "A spinning strike that knocks enemies back.",
    kind: "nova",
  },
  "counter-attack": {
    id: "counter-attack",
    name: "Counter Attack",
    icon: "shield",
    cooldown: 8,
    damage: 42,
    radius: 140,
    desc: "For three seconds, the next hit you take explodes back.",
    kind: "buff",
    counter: 3,
  },
  "spinning-blades": {
    id: "spinning-blades",
    name: "Spinning Blades",
    icon: "orbit",
    cooldown: 9,
    damage: 0,
    radius: 0,
    desc: "Two extra orbiting blades for eight seconds.",
    kind: "buff",
    orbits: 2,
    orbitTime: 8,
  },
  "void-rift": {
    id: "void-rift",
    name: "Void Rift",
    icon: "circleDot",
    cooldown: 8,
    damage: 26,
    radius: 160,
    desc: "A rift drags enemies in and collapses twice.",
    kind: "nova",
    pull: true,
    bursts: 2,
  },
  "spirit-wolves": {
    id: "spirit-wolves",
    name: "Spirit Wolves",
    icon: "ghost",
    cooldown: 10,
    damage: 0,
    radius: 0,
    desc: "Summon a spirit wolf that hunts nearby enemies.",
    kind: "summon",
    summon: { count: 1, behavior: "melee", life: 12, rate: 0.9, damage: 16, range: 180, color: "#a5b4fc", icon: "ghost" },
  },
  "skeleton-army": {
    id: "skeleton-army",
    name: "Skeleton Army",
    icon: "users",
    cooldown: 11,
    damage: 0,
    radius: 0,
    desc: "Summon three skeletons that fight for you.",
    kind: "summon",
    summon: { count: 3, behavior: "melee", life: 12, rate: 1.1, damage: 10, range: 160, color: "#e5e7eb", icon: "users" },
  },
  "fire-turret": {
    id: "fire-turret",
    name: "Fire Turret",
    icon: "circleDot",
    cooldown: 9,
    damage: 0,
    radius: 0,
    desc: "Deploy a turret that fires flaming bolts.",
    kind: "summon",
    summon: { count: 1, behavior: "ranged", life: 14, rate: 0.8, damage: 12, range: 260, color: "#f97316", icon: "circleDot" },
  },
  "ice-golem": {
    id: "ice-golem",
    name: "Ice Golem",
    icon: "shield",
    cooldown: 11,
    damage: 0,
    radius: 0,
    desc: "A golem that hits hard and chills enemies.",
    kind: "summon",
    summon: { count: 1, behavior: "melee", life: 14, rate: 1.2, damage: 20, range: 170, color: "#22d3ee", icon: "shield", slow: 0.3 },
  },
  "shadow-clone": {
    id: "shadow-clone",
    name: "Shadow Clone",
    icon: "copy",
    cooldown: 10,
    damage: 0,
    radius: 0,
    desc: "A clone that echoes your attacks.",
    kind: "summon",
    summon: { count: 1, behavior: "ranged", life: 10, rate: 0.7, damage: 14, range: 220, color: "#a78bfa", icon: "copy" },
  },
  "lightning-familiar": {
    id: "lightning-familiar",
    name: "Lightning Familiar",
    icon: "cloudLightning",
    cooldown: 9,
    damage: 0,
    radius: 0,
    desc: "A familiar that zaps nearby enemies.",
    kind: "summon",
    summon: { count: 1, behavior: "ranged", life: 12, rate: 0.9, damage: 12, range: 240, color: "#facc15", icon: "cloudLightning" },
  },
  "healing-fairy": {
    id: "healing-fairy",
    name: "Healing Fairy",
    icon: "heart",
    cooldown: 10,
    damage: 0,
    radius: 0,
    desc: "A fairy that restores HP over time.",
    kind: "summon",
    summon: { count: 1, behavior: "heal", life: 12, rate: 1.5, damage: 4, range: 0, color: "#4ade80", icon: "heart" },
  },
  "phantom-archer": {
    id: "phantom-archer",
    name: "Phantom Archer",
    icon: "target",
    cooldown: 9,
    damage: 0,
    radius: 0,
    desc: "Two phantom archers fire from range.",
    kind: "summon",
    summon: { count: 2, behavior: "ranged", life: 12, rate: 1, damage: 11, range: 260, color: "#c4b5fd", icon: "target" },
  },
  "explosive-drone": {
    id: "explosive-drone",
    name: "Explosive Drone",
    icon: "spark",
    cooldown: 10,
    damage: 0,
    radius: 0,
    desc: "Drones that dive into enemies and explode.",
    kind: "summon",
    summon: { count: 2, behavior: "explode", life: 8, rate: 1.2, damage: 28, range: 200, color: "#f87171", icon: "spark" },
  },
  "guardian-spirit": {
    id: "guardian-spirit",
    name: "Guardian Spirit",
    icon: "shieldCheck",
    cooldown: 12,
    damage: 0,
    radius: 0,
    desc: "A guardian that strikes anything near you.",
    kind: "summon",
    summon: { count: 1, behavior: "melee", life: 14, rate: 1, damage: 18, range: 150, color: "#38bdf8", icon: "shieldCheck" },
  },
} as const satisfies Record<string, AbilityDef>;

export type AbilityId = keyof typeof ABILITIES;

export interface SkillDef {
  id: string;
  name: string;
  icon: string;
  rarity: Rarity;
  desc: string;
  /** Per-stack stat deltas. Keys ending in `Mul` multiply, the rest add. */
  mods?: Partial<Record<keyof PlayerStats, number>>;
  /** Hard stack limit for unique and legendary upgrades. */
  maxStacks?: number;
  /** One-off shield charges granted when the skill is drafted. */
  grantsShield?: number;
  /** Active ability added to the player's cast bar. */
  ability?: AbilityId;
}

/** Every entry is repeatable unless `maxStacks` says otherwise. */
export const SKILLS = [
  // Common: small, always useful.
  { id: "power", name: "Brutal Swings", icon: "swords", rarity: "common", desc: "+18% damage.", mods: { dmgMul: 1.18 } },
  { id: "swift", name: "Swift Boots", icon: "footprints", rarity: "common", desc: "+8% move speed.", mods: { spdMul: 1.08 } },
  { id: "wide", name: "Wide Arc", icon: "moon", rarity: "common", desc: "+10\u00B0 swing arc and +5 reach.", mods: { arcAdd: 10, rangeAdd: 5 } },
  { id: "vital", name: "Vitality Stone", icon: "heart", rarity: "common", desc: "+20 max HP and heal 20.", mods: { maxHp: 20 } },
  { id: "force", name: "Heavy Hands", icon: "move", rarity: "common", desc: "+35% knockback force.", mods: { kbMul: 0.35 } },
  { id: "magnet", name: "Experience Magnet", icon: "circleDot", rarity: "common", desc: "+15 pickup radius.", mods: { pickup: 15 } },
  { id: "gold", name: "Treasure Hunter", icon: "coins", rarity: "common", desc: "+25% score gain.", mods: { scoreMul: 0.25 } },
  { id: "iron-skin", name: "Iron Skin", icon: "shield", rarity: "common", desc: "Take 4% less damage.", mods: { damageReduction: 0.04 } },

  // Uncommon: a bonus plus a small extra effect.
  { id: "lucky", name: "Lucky Charm", icon: "sprout", rarity: "uncommon", desc: "+10% loot drop chance.", mods: { dropBonus: 0.1 } },
  { id: "dash", name: "Quickstep", icon: "wind", rarity: "uncommon", desc: "Dash cooldown \u00D70.85.", mods: { dashCd: 0.85 } },
  { id: "frenzy", name: "Cooldown Engine", icon: "timer", rarity: "uncommon", desc: "Attack and ability cooldowns \u00D70.90.", mods: { cdMul: 0.9 } },
  { id: "thorns", name: "Thorns Armor", icon: "asterisk", rarity: "uncommon", desc: "Attackers take 5 damage.", mods: { thorns: 5 } },
  { id: "regen", name: "Regeneration Core", icon: "activity", rarity: "uncommon", desc: "+0.6 HP/s regen.", mods: { regen: 0.6 } },
  { id: "quick-hands", name: "Quick Hands", icon: "lightning", rarity: "uncommon", desc: "Attack cooldown \u00D70.96.", mods: { cdMul: 0.96 } },
  { id: "critical-lens", name: "Critical Lens", icon: "zoomIn", rarity: "uncommon", desc: "+4% crit chance and +10% crit damage.", mods: { crit: 0.04, critMul: 0.1 } },
  { id: "heavy-impact", name: "Heavy Impact", icon: "move", rarity: "uncommon", desc: "+20% knockback and +5% damage.", mods: { kbMul: 0.2, dmgMul: 1.05 } },
  { id: "last-stand", name: "Last Stand", icon: "shieldCheck", rarity: "uncommon", desc: "Take 12% less damage below 30% HP.", mods: { lastStand: 0.12 } },
  { id: "healing-harvest", name: "Healing Harvest", icon: "heart", rarity: "uncommon", desc: "Heal 3 HP per kill.", mods: { healOnKill: 3 } },
  { id: "extended-power", name: "Extended Power", icon: "hourglass", rarity: "uncommon", desc: "Burn and slow last 20% longer.", mods: { durationMul: 1.2 } },
  { id: "fortune-core", name: "Fortune Core", icon: "coins", rarity: "uncommon", desc: "+8% loot drop chance.", mods: { fortune: 0.08 } },
  { id: "resource-saver", name: "Resource Saver", icon: "package", rarity: "uncommon", desc: "20% chance a shot costs no ammo.", mods: { ammoSave: 0.2 } },
  { id: "burning-soul", name: "Burning Soul", icon: "flame", rarity: "uncommon", desc: "25% chance a hit ignites the enemy.", mods: { burnChance: 0.25 } },
  { id: "frozen-curse", name: "Frozen Curse", icon: "cloudSnow", rarity: "uncommon", desc: "12% chance a hit freezes the enemy.", mods: { freezeChance: 0.12 } },

  // Rare: strong effects or synergies.
  { id: "vamp", name: "Vampire Fang", icon: "droplet", rarity: "rare", desc: "+2 HP per kill.", mods: { vamp: 2 } },
  { id: "crit", name: "Deadeye", icon: "target", rarity: "rare", desc: "+8% crit chance (\u00D72 damage).", mods: { crit: 0.08 } },
  { id: "burn", name: "Ember Edge", icon: "flame", rarity: "rare", desc: "Hits burn: +3 dps for 2s.", mods: { burnDps: 3 } },
  { id: "frost", name: "Frost Heart", icon: "cloudSnow", rarity: "rare", desc: "Hits slow +15% (max 60%).", mods: { slow: 0.15 } },
  { id: "fire-essence", name: "Fire Essence", icon: "spark", rarity: "rare", desc: "+2 burn damage.", mods: { burnDps: 2 } },
  { id: "evasion-boots", name: "Evasion Boots", icon: "footprints", rarity: "rare", desc: "+4% chance to dodge a hit.", mods: { evade: 0.04 } },
  { id: "range-amplifier", name: "Range Amplifier", icon: "expand", rarity: "rare", desc: "+8 attack and skill reach.", mods: { rangeAdd: 8 } },
  { id: "deadly-precision", name: "Deadly Precision", icon: "target", rarity: "rare", desc: "+30% critical damage.", mods: { critMul: 0.3 } },
  { id: "executioner-mark", name: "Executioner Mark", icon: "alertTriangle", rarity: "rare", desc: "+30% damage to enemies below 30% HP.", mods: { execute: 0.3 } },
  { id: "shadow-essence", name: "Shadow Essence", icon: "moon", rarity: "rare", desc: "+15% damage.", mods: { dmgMul: 1.15 } },
  { id: "armor-breaker", name: "Armor Breaker", icon: "wrench", rarity: "rare", desc: "Hits make enemies take +10% damage for 2s.", mods: { armorBreak: 0.1 } },
  { id: "momentum-drive", name: "Momentum Drive", icon: "move", rarity: "rare", desc: "Move speed builds while you keep moving.", mods: { momentum: 0.05 } },
  { id: "piercing-soul", name: "Piercing Soul", icon: "arrowUpRight", rarity: "rare", desc: "Ignore 25% of enemy armor.", mods: { armorPen: 0.25 } },
  { id: "thunder-core", name: "Thunder Core", icon: "cloudLightning", rarity: "rare", desc: "30% chance a hit zaps a nearby enemy.", mods: { zap: 8 } },
  { id: "venom-blood", name: "Venom Blood", icon: "droplet", rarity: "rare", desc: "Hits poison for 3 damage per second.", mods: { poisonDps: 3 } },
  { id: "combo-master", name: "Combo Master", icon: "layers", rarity: "rare", desc: "+1% damage per consecutive hit (max 10).", mods: { comboDmg: 0.01 } },
  { id: "chain-reaction", name: "Chain Reaction", icon: "share2", rarity: "rare", desc: "20% chance to spread burn or slow to nearby zombies.", mods: { chain: 0.2 } },
  { id: "fireball", name: "Fireball", icon: "flame", rarity: "rare", desc: "Cast: a fireball that explodes on impact.", maxStacks: 1, ability: "fireball" },
  { id: "ground-slam", name: "Ground Slam", icon: "arrowDown", rarity: "rare", desc: "Cast: shockwave that knocks back nearby zombies.", maxStacks: 1, ability: "ground-slam" },

  // Epic: changes how the run plays.
  { id: "boom", name: "Corpse Bomb", icon: "spark", rarity: "epic", desc: "Kills explode: 12 AoE damage.", mods: { boom: 12, boomR: 4 } },
  { id: "wind", name: "Second Chance", icon: "rotateCcw", rarity: "epic", desc: "+1 revive per run.", mods: { revives: 1 } },
  { id: "glass-cannon", name: "Glass Cannon", icon: "triangle", rarity: "epic", desc: "+30% damage, -20 max HP.", mods: { dmgMul: 1.3, maxHp: -20 } },
  { id: "berserker-core", name: "Berserker Core", icon: "activity", rarity: "epic", desc: "+25% damage while below half HP.", mods: { berserk: 0.25 } },
  { id: "elemental-mastery", name: "Elemental Mastery", icon: "sparkles", rarity: "epic", desc: "Burn and slow effects are stronger.", mods: { burnDps: 2, slow: 0.05 } },
  { id: "energy-shield", name: "Energy Shield", icon: "shieldCheck", rarity: "epic", desc: "Gain a shield charge that blocks one hit.", maxStacks: 3, grantsShield: 1 },
  { id: "elemental-overload", name: "Elemental Overload", icon: "sparkles", rarity: "epic", desc: "Burn and slow effects are much stronger.", mods: { burnDps: 3, slow: 0.08 } },
  { id: "bloodlust", name: "Bloodlust", icon: "flame", rarity: "epic", desc: "+2% damage per kill for 3s (max 5).", mods: { bloodlust: 0.02 } },
  { id: "explosive-blood", name: "Explosive Blood", icon: "spark", rarity: "epic", desc: "When hit, explode for 15 damage.", mods: { retaliate: 15 } },
  { id: "flame-nova", name: "Flame Nova", icon: "sun", rarity: "epic", desc: "Cast: a ring of fire burns everything around you.", maxStacks: 1, ability: "flame-nova" },
  { id: "echo-soul", name: "Echo Soul", icon: "repeat", rarity: "epic", desc: "20% chance an ability fires twice.", mods: { echo: 0.2 } },
  { id: "combo-evolution", name: "Combo Evolution", icon: "layers", rarity: "epic", desc: "At 5 and 10 combo, gain rage and heal.", mods: { comboEvo: 1 } },
  { id: "doppelganger", name: "Doppelganger", icon: "users", rarity: "epic", desc: "25% chance a hit echoes for half damage.", mods: { clone: 0.25 } },
  { id: "overcharge", name: "Overcharge", icon: "batteryCharging", rarity: "epic", desc: "Every 5 kills makes the next hit deal double damage.", mods: { overcharge: 1 } },

  // Legendary: build-defining, limited stacks.
  { id: "orbit", name: "Orbit Blade", icon: "orbit", rarity: "legendary", desc: "+1 orbiting blade.", mods: { orbits: 1 } },
  { id: "aegis-protocol", name: "Aegis Protocol", icon: "crown", rarity: "legendary", desc: "+1 revive, +8% damage reduction, +1 shield.", maxStacks: 1, grantsShield: 1, mods: { revives: 1, damageReduction: 0.08 } },
  { id: "temporal-aura", name: "Temporal Aura", icon: "clock", rarity: "legendary", desc: "Zombies move 10% slower and you move 5% faster.", maxStacks: 3, mods: { enemySpdMul: 0.9, spdMul: 1.05 } },
  { id: "overclock", name: "Overclock", icon: "cpu", rarity: "legendary", desc: "Faster attacks, movement and damage.", maxStacks: 1, mods: { cdMul: 0.8, spdMul: 1.12, dmgMul: 1.1 } },
  { id: "soul-collector", name: "Soul Collector", icon: "droplet", rarity: "legendary", desc: "Kills grant soul: +2% damage each for 4s.", mods: { soulGain: 0.02 } },
  { id: "adaptation-core", name: "Adaptation Core", icon: "shield", rarity: "legendary", desc: "+3% damage reduction per hit taken (max 5).", mods: { adapt: 0.03 } },
  { id: "spirit-companion", name: "Spirit Companion", icon: "ghost", rarity: "legendary", desc: "A spirit strikes the nearest enemy every 1.6s.", mods: { companion: 8 } },
  { id: "chaos-relic", name: "Chaos Relic", icon: "sparkles", rarity: "legendary", desc: "Every 6s: a random buff, or a small penalty.", maxStacks: 1, mods: { chaos: 1 } },

  // Active ability grants: one castable skill per entry.
  { id: "triple-shot", name: "Triple Shot", icon: "send", rarity: "uncommon", desc: "Cast: fire three bolts in a fan.", maxStacks: 1, ability: "triple-shot" },
  { id: "whirlwind-slash", name: "Whirlwind Slash", icon: "rotateCw", rarity: "uncommon", desc: "Cast: spin and cut everything around you.", maxStacks: 1, ability: "whirlwind-slash" },
  { id: "dash-strike", name: "Dash Strike", icon: "wind", rarity: "uncommon", desc: "Cast: dash forward and slam the landing point.", maxStacks: 1, ability: "dash-strike" },
  { id: "piercing-bolt", name: "Piercing Bolt", icon: "arrowRight", rarity: "rare", desc: "Cast: a bolt that pierces four enemies.", maxStacks: 1, ability: "piercing-bolt" },
  { id: "heavy-cannon", name: "Heavy Cannon", icon: "circle", rarity: "rare", desc: "Cast: a slow shell with a heavy explosion.", maxStacks: 1, ability: "heavy-cannon" },
  { id: "chain-lightning", name: "Chain Lightning", icon: "cloudLightning", rarity: "rare", desc: "Cast: lightning that jumps between three enemies.", maxStacks: 1, ability: "chain-lightning" },
  { id: "poison-cloud", name: "Poison Cloud", icon: "droplet", rarity: "rare", desc: "Cast: a toxic burst that poisons nearby enemies.", maxStacks: 1, ability: "poison-cloud" },
  { id: "ice-storm", name: "Ice Storm", icon: "cloudSnow", rarity: "epic", desc: "Cast: a freezing burst that slows everything.", maxStacks: 1, ability: "ice-storm" },
  { id: "earthquake", name: "Earthquake", icon: "activity", rarity: "epic", desc: "Cast: a shockwave that shakes the arena.", maxStacks: 1, ability: "earthquake" },
  { id: "berserk-mode", name: "Berserk Mode", icon: "flame", rarity: "epic", desc: "Cast: +60% damage for five seconds.", maxStacks: 1, ability: "berserk-mode" },
  { id: "time-freeze", name: "Time Freeze", icon: "clock", rarity: "legendary", desc: "Cast: freeze every zombie for three seconds.", maxStacks: 1, ability: "time-freeze" },
  { id: "divine-shield", name: "Divine Shield", icon: "shieldCheck", rarity: "legendary", desc: "Cast: become invulnerable for three seconds.", maxStacks: 1, ability: "divine-shield" },
  { id: "time-warp", name: "Time Warp", icon: "clock", rarity: "legendary", desc: "Cast: slow enemies and speed yourself up.", maxStacks: 1, ability: "time-warp" },
  { id: "dragon-transformation", name: "Dragon Transformation", icon: "flame", rarity: "legendary", desc: "Cast: dragon form with fury, speed and a fiery burst.", maxStacks: 1, ability: "dragon-transformation" },
  { id: "spiral-shot", name: "Spiral Shot", icon: "orbit", rarity: "rare", desc: "Cast: fire a full ring of bolts.", maxStacks: 1, ability: "spiral-shot" },
  { id: "uppercut", name: "Uppercut", icon: "arrowUp", rarity: "uncommon", desc: "Cast: a rising blow that throws enemies back.", maxStacks: 1, ability: "uppercut" },
  { id: "meteor-strike", name: "Meteor Strike", icon: "arrowDown", rarity: "epic", desc: "Cast: call a meteor onto the aimed area.", maxStacks: 1, ability: "meteor-strike" },
  { id: "shadow-explosion", name: "Shadow Explosion", icon: "moon", rarity: "epic", desc: "Cast: a dark blast at the aimed area.", maxStacks: 1, ability: "shadow-explosion" },
  { id: "holy-rain", name: "Holy Rain", icon: "cloudSun", rarity: "epic", desc: "Cast: five holy bursts rain across the arena.", maxStacks: 1, ability: "holy-rain" },
  { id: "thunder-field", name: "Thunder Field", icon: "cloudLightning", rarity: "rare", desc: "Cast: a static burst that chains to nearby enemies.", maxStacks: 1, ability: "thunder-field" },
  { id: "blade-dance", name: "Blade Dance", icon: "swords", rarity: "rare", desc: "Cast: strike the three nearest enemies.", maxStacks: 1, ability: "blade-dance" },
  { id: "execution-strike", name: "Execution Strike", icon: "alertOctagon", rarity: "epic", desc: "Cast: finish the weakest enemy in range.", maxStacks: 1, ability: "execution-strike" },
  { id: "blood-sacrifice", name: "Blood Sacrifice", icon: "heart", rarity: "rare", desc: "Cast: spend 15 HP for a massive blast.", maxStacks: 1, ability: "blood-sacrifice" },
  { id: "soul-drain", name: "Soul Drain", icon: "droplet", rarity: "rare", desc: "Cast: drain nearby enemies and heal 12 HP.", maxStacks: 1, ability: "soul-drain" },
  { id: "gravity-well", name: "Gravity Well", icon: "circleDot", rarity: "epic", desc: "Cast: pull enemies in, then detonate.", maxStacks: 1, ability: "gravity-well" },
  { id: "invisibility", name: "Invisibility", icon: "eyeOff", rarity: "rare", desc: "Cast: vanish for four seconds.", maxStacks: 1, ability: "invisibility" },
  { id: "apocalypse", name: "Apocalypse", icon: "sun", rarity: "legendary", desc: "Cast: a screen-wide energy blast.", maxStacks: 1, ability: "apocalypse" },
  { id: "homing-missile", name: "Homing Missile", icon: "navigation", rarity: "rare", desc: "Cast: a missile that tracks the nearest enemy.", maxStacks: 1, ability: "homing-missile" },
  { id: "ricochet-arrow", name: "Ricochet Arrow", icon: "cornerDownRight", rarity: "rare", desc: "Cast: an arrow that ricochets three times.", maxStacks: 1, ability: "ricochet-arrow" },
  { id: "split-projectile", name: "Split Projectile", icon: "share2", rarity: "rare", desc: "Cast: a shell that splits into three.", maxStacks: 1, ability: "split-projectile" },
  { id: "boomerang-blade", name: "Boomerang Blade", icon: "rotateCcw", rarity: "rare", desc: "Cast: a blade that flies out and returns.", maxStacks: 1, ability: "boomerang-blade" },
  { id: "shadow-dash", name: "Shadow Dash", icon: "wind", rarity: "rare", desc: "Cast: blink forward in a burst of shadow.", maxStacks: 1, ability: "shadow-dash" },
  { id: "phantom-slash", name: "Phantom Slash", icon: "swords", rarity: "epic", desc: "Cast: shadow blades cut from every direction.", maxStacks: 1, ability: "phantom-slash" },
  { id: "spin-attack", name: "Spin Attack", icon: "rotateCw", rarity: "uncommon", desc: "Cast: a spinning strike that knocks enemies back.", maxStacks: 1, ability: "spin-attack" },
  { id: "counter-attack", name: "Counter Attack", icon: "shield", rarity: "epic", desc: "Cast: for three seconds, the next hit explodes back.", maxStacks: 1, ability: "counter-attack" },
  { id: "spinning-blades", name: "Spinning Blades", icon: "orbit", rarity: "epic", desc: "Cast: two extra orbiting blades for eight seconds.", maxStacks: 1, ability: "spinning-blades" },
  { id: "void-rift", name: "Void Rift", icon: "circleDot", rarity: "epic", desc: "Cast: a rift drags enemies in and collapses twice.", maxStacks: 1, ability: "void-rift" },
  { id: "spirit-wolves", name: "Spirit Wolves", icon: "ghost", rarity: "epic", desc: "Cast: summon a spirit wolf.", maxStacks: 1, ability: "spirit-wolves" },
  { id: "skeleton-army", name: "Skeleton Army", icon: "users", rarity: "epic", desc: "Cast: summon three skeletons.", maxStacks: 1, ability: "skeleton-army" },
  { id: "fire-turret", name: "Fire Turret", icon: "circleDot", rarity: "rare", desc: "Cast: deploy a flaming turret.", maxStacks: 1, ability: "fire-turret" },
  { id: "ice-golem", name: "Ice Golem", icon: "shield", rarity: "epic", desc: "Cast: summon a chilling golem.", maxStacks: 1, ability: "ice-golem" },
  { id: "shadow-clone", name: "Shadow Clone", icon: "copy", rarity: "epic", desc: "Cast: summon a clone that echoes attacks.", maxStacks: 1, ability: "shadow-clone" },
  { id: "lightning-familiar", name: "Lightning Familiar", icon: "cloudLightning", rarity: "rare", desc: "Cast: summon a zapping familiar.", maxStacks: 1, ability: "lightning-familiar" },
  { id: "healing-fairy", name: "Healing Fairy", icon: "heart", rarity: "rare", desc: "Cast: summon a fairy that heals you.", maxStacks: 1, ability: "healing-fairy" },
  { id: "phantom-archer", name: "Phantom Archer", icon: "target", rarity: "rare", desc: "Cast: summon two phantom archers.", maxStacks: 1, ability: "phantom-archer" },
  { id: "explosive-drone", name: "Explosive Drone", icon: "spark", rarity: "rare", desc: "Cast: summon drones that dive and explode.", maxStacks: 1, ability: "explosive-drone" },
  { id: "guardian-spirit", name: "Guardian Spirit", icon: "shieldCheck", rarity: "legendary", desc: "Cast: summon a guardian that strikes nearby enemies.", maxStacks: 1, ability: "guardian-spirit" },
] as const satisfies readonly SkillDef[];

export type SkillId = (typeof SKILLS)[number]["id"];

export const SKILL_BY_ID = Object.fromEntries(
  SKILLS.map((skill) => [skill.id, skill]),
) as Record<SkillId, SkillDef>;

export type SkillCounts = Partial<Record<SkillId, number>>;

/** Same entries widened to the interface, for code that needs optional fields. */
const ALL_SKILLS: readonly SkillDef[] = SKILLS;

/** Unique upgrades stop being offered once their stack limit is reached. */
export function skillAvailable(skill: SkillDef, owned: number): boolean {
  return skill.maxStacks === undefined || owned < skill.maxStacks;
}

export interface PlayerStats {
  dmgMul: number;
  spdMul: number;
  arcAdd: number;
  rangeAdd: number;
  maxHp: number;
  cdMul: number;
  vamp: number;
  crit: number;
  critMul: number;
  thorns: number;
  kbMul: number;
  pickup: number;
  boom: number;
  boomR: number;
  burnDps: number;
  slow: number;
  revives: number;
  orbits: number;
  dropBonus: number;
  dashCd: number;
  regen: number;
  scoreMul: number;
  damageReduction: number;
  evade: number;
  berserk: number;
  enemySpdMul: number;
  bloodlust: number;
  comboDmg: number;
  chain: number;
  retaliate: number;
  execute: number;
  lastStand: number;
  healOnKill: number;
  durationMul: number;
  fortune: number;
  ammoSave: number;
  burnChance: number;
  freezeChance: number;
  armorBreak: number;
  echo: number;
  momentum: number;
  comboEvo: number;
  chaos: number;
  armorPen: number;
  zap: number;
  poisonDps: number;
  clone: number;
  overcharge: number;
  companion: number;
  soulGain: number;
  adapt: number;
}

/** Starting values before any skill stack. */
export const BASE_STATS: PlayerStats = {
  dmgMul: 1,
  spdMul: 1,
  arcAdd: 0,
  rangeAdd: 0,
  maxHp: PLAYER_BASE.hp,
  cdMul: 1,
  vamp: 0,
  crit: 0,
  critMul: 2,
  thorns: 0,
  kbMul: 1,
  pickup: 30,
  boom: 0,
  boomR: 40,
  burnDps: 0,
  slow: 0,
  revives: 0,
  orbits: 0,
  dropBonus: 0,
  dashCd: PLAYER_BASE.dashCd,
  regen: 0,
  scoreMul: 1,
  damageReduction: 0,
  evade: 0,
  berserk: 0,
  enemySpdMul: 1,
  bloodlust: 0,
  comboDmg: 0,
  chain: 0,
  retaliate: 0,
  execute: 0,
  lastStand: 0,
  healOnKill: 0,
  durationMul: 1,
  fortune: 0,
  ammoSave: 0,
  burnChance: 0,
  freezeChance: 0,
  armorBreak: 0,
  echo: 0,
  momentum: 0,
  comboEvo: 0,
  chaos: 0,
  armorPen: 0,
  zap: 0,
  poisonDps: 0,
  clone: 0,
  overcharge: 0,
  companion: 0,
  soulGain: 0,
  adapt: 0,
};

/** Hard limits that keep stacked percentage stats playable. */
export const STAT_CAPS = {
  spdMul: 2.2,
  cdMul: 0.25,
  crit: 0.75,
  critMul: 5,
  slow: 0.6,
  dashCd: 0.5,
  orbits: 6,
  damageReduction: 0.6,
  evade: 0.35,
  enemySpdMul: 0.7,
  minHp: 20,
} as const;

const MULTIPLICATIVE: ReadonlySet<keyof PlayerStats> = new Set([
  "dmgMul",
  "spdMul",
  "cdMul",
  "dashCd",
  "enemySpdMul",
  "durationMul",
]);

export function computeStats(sk: SkillCounts): PlayerStats {
  const stats: PlayerStats = { ...BASE_STATS };
  for (const skill of ALL_SKILLS) {
    const stacks = sk[skill.id as SkillId] ?? 0;
    if (stacks <= 0 || !skill.mods) continue;
    for (const [key, value] of Object.entries(skill.mods) as Array<[keyof PlayerStats, number]>) {
      if (MULTIPLICATIVE.has(key)) stats[key] *= Math.pow(value, stacks);
      else stats[key] += value * stacks;
    }
  }
  stats.maxHp = Math.max(STAT_CAPS.minHp, stats.maxHp);
  stats.spdMul = Math.min(STAT_CAPS.spdMul, stats.spdMul);
  stats.cdMul = Math.max(STAT_CAPS.cdMul, stats.cdMul);
  stats.crit = Math.min(STAT_CAPS.crit, stats.crit);
  stats.critMul = Math.min(STAT_CAPS.critMul, stats.critMul);
  stats.slow = Math.min(STAT_CAPS.slow, stats.slow);
  stats.dashCd = Math.max(STAT_CAPS.dashCd, stats.dashCd);
  stats.orbits = Math.min(STAT_CAPS.orbits, stats.orbits);
  stats.damageReduction = Math.min(STAT_CAPS.damageReduction, stats.damageReduction);
  stats.evade = Math.min(STAT_CAPS.evade, stats.evade);
  stats.enemySpdMul = Math.max(STAT_CAPS.enemySpdMul, stats.enemySpdMul);
  return stats;
}

/** Rolls one rarity from the 50/28/14/6/2 table. */
export function pickRarity(rnd: () => number): Rarity {
  let roll = rnd() * 100;
  for (const rarity of RARITY_ORDER) {
    roll -= RARITY[rarity].w;
    if (roll < 0) return rarity;
  }
  return "common";
}

/**
 * Drafts three unique skills. Rarity is rolled first so the table stays exact
 * regardless of how many skills each tier holds; an empty tier falls back to
 * the nearest lower tier, then upward, then any remaining skill.
 */
export function pickDraft(
  rnd: () => number,
  available: (skill: SkillDef) => boolean = () => true,
): SkillId[] {
  const pool = ALL_SKILLS.filter(available);
  const out: SkillId[] = [];
  while (out.length < 3 && pool.length) {
    const rarity = pickRarity(rnd);
    let candidates = pool.filter((skill) => skill.rarity === rarity);
    if (candidates.length === 0) {
      const start = RARITY_ORDER.indexOf(rarity);
      for (let i = start - 1; i >= 0 && candidates.length === 0; i -= 1) {
        candidates = pool.filter((skill) => skill.rarity === RARITY_ORDER[i]);
      }
      for (let i = start + 1; i < RARITY_ORDER.length && candidates.length === 0; i += 1) {
        candidates = pool.filter((skill) => skill.rarity === RARITY_ORDER[i]);
      }
      if (candidates.length === 0) candidates = pool;
    }
    const picked = candidates[Math.floor(rnd() * candidates.length)];
    if (!picked) break;
    out.push(picked.id as SkillId);
    pool.splice(pool.indexOf(picked), 1);
  }
  return out;
}

export type ZombieType = "walker" | "runner" | "brute" | "boss";

export interface ZombieTypeDef {
  r: number;
  hpMul: number;
  spdMul: number;
  dmg: number;
  fill: string;
  stroke: string;
  score: number;
  windup: number;
  kbRes: number;
  /** Fraction of incoming damage ignored by the body. */
  armor: number;
}

export const ZTYPES: Record<ZombieType, ZombieTypeDef> = {
  walker: { r: 12, hpMul: 1, spdMul: 1, dmg: 9, fill: "#8fae4e", stroke: "#3f5222", score: 10, windup: 0.5, kbRes: 1, armor: 0 },
  runner: { r: 10, hpMul: 0.6, spdMul: 1.55, dmg: 7, fill: "#c9cf4a", stroke: "#5c5f1d", score: 12, windup: 0.34, kbRes: 1.15, armor: 0 },
  brute: { r: 17, hpMul: 2.4, spdMul: 0.68, dmg: 14, fill: "#5f7a3d", stroke: "#2c3a1c", score: 18, windup: 0.65, kbRes: 0.5, armor: 0.2 },
  boss: { r: 24, hpMul: 1, spdMul: 1, dmg: 22, fill: "#8b5cf6", stroke: "#ddd6fe", score: 250, windup: 0.7, kbRes: 0.85, armor: 0 },
};

export const BOSS_HP = 380;

export interface WaveSpec {
  count: number;
  hp: number;
  spd: number;
  mix: Partial<Record<ZombieType, number>>;
  boss: boolean;
  eliteChance: number;
  pace: number;
}

/** Clamps a wave definition into the legacy playable envelope. */
export function makeWaveSpec(
  count: number,
  hp: number,
  spd: number,
  mix: Partial<Record<ZombieType, number>>,
  boss: boolean,
  eliteChance: number,
  pace: number,
): WaveSpec {
  return {
    count: Math.max(1, Math.floor(count)),
    hp: Math.max(10, Math.floor(hp)),
    spd: Math.max(30, Math.floor(spd)),
    mix: { ...mix },
    boss: Boolean(boss),
    eliteChance: Math.max(0, Math.min(0.6, eliteChance || 0)),
    pace: Math.max(0.28, pace || 0.6),
  };
}

/** Legacy fallback wave table (also used by tests). */
export const WAVES: readonly WaveSpec[] = [
  { count: 5, hp: 30, spd: 56, mix: { walker: 1 }, boss: false, eliteChance: 0, pace: 0.6 },
  { count: 7, hp: 34, spd: 60, mix: { walker: 0.7, runner: 0.3 }, boss: false, eliteChance: 0, pace: 0.6 },
  { count: 9, hp: 38, spd: 64, mix: { walker: 0.55, runner: 0.3, brute: 0.15 }, boss: false, eliteChance: 0, pace: 0.6 },
  { count: 11, hp: 44, spd: 68, mix: { walker: 0.45, runner: 0.35, brute: 0.2 }, boss: false, eliteChance: 0, pace: 0.6 },
  { count: 8, hp: 46, spd: 70, mix: { walker: 0.5, runner: 0.3, brute: 0.2 }, boss: true, eliteChance: 0, pace: 0.6 },
];

export interface ZombieLevelData {
  id: number;
  name: string;
  arenaSeed: number;
  waves: WaveSpec[];
  target: { type: "clear"; kills: number };
  note?: string;
  endless?: boolean;
}

/** Total enemy spawns (boss included) for a level. */
export function levelKillTarget(waves: readonly WaveSpec[]): number {
  return waves.reduce((sum, wave) => sum + wave.count + (wave.boss ? 1 : 0), 0);
}

/* ------------------------------- validation ------------------------------ */

/** Structural problems with a level definition (empty = valid). */
export function levelProblems(level: ZombieLevelData): string[] {
  const problems: string[] = [];
  const push = (message: string): void => {
    problems.push(message);
  };
  if (!Number.isInteger(level.id) || level.id < 1) push("Level id must be a positive integer.");
  if (!level.name.trim()) push("Level name is empty.");
  if (!Number.isInteger(level.arenaSeed) || level.arenaSeed < 0 || level.arenaSeed > 0xffffffff) {
    push(`Arena seed ${level.arenaSeed} must be a uint32.`);
  }
  if (!Array.isArray(level.waves) || level.waves.length < 1 || level.waves.length > 4) {
    push(`Level needs 1-4 waves, got ${level.waves?.length ?? 0}.`);
  } else {
    level.waves.forEach((wave, index) => {
      const tag = `Wave ${index + 1}`;
      if (!Number.isInteger(wave.count) || wave.count < 1 || wave.count > 24) {
        push(`${tag} count ${wave.count} must be 1-24.`);
      }
      if (!Number.isFinite(wave.hp) || wave.hp < 10 || wave.hp > 220) {
        push(`${tag} hp ${wave.hp} must be 10-220.`);
      }
      if (!Number.isFinite(wave.spd) || wave.spd < 30 || wave.spd > 140) {
        push(`${tag} speed ${wave.spd} must be 30-140.`);
      }
      const mixKeys = Object.keys(wave.mix);
      if (!mixKeys.length) push(`${tag} mix is empty.`);
      let mixTotal = 0;
      for (const key of mixKeys) {
        const weight = wave.mix[key as ZombieType];
        if (!(key in ZTYPES)) push(`${tag} mix has unknown zombie "${key}".`);
        if (typeof weight !== "number" || !Number.isFinite(weight) || weight <= 0) {
          push(`${tag} mix weight for "${key}" must be positive.`);
        } else {
          mixTotal += weight;
        }
      }
      if (mixKeys.length && mixTotal <= 0) push(`${tag} mix weights sum to zero.`);
      if (typeof wave.boss !== "boolean") push(`${tag} boss flag must be boolean.`);
      if (!Number.isFinite(wave.eliteChance) || wave.eliteChance < 0 || wave.eliteChance > 0.6) {
        push(`${tag} elite chance ${wave.eliteChance} must be 0-0.6.`);
      }
      if (!Number.isFinite(wave.pace) || wave.pace < 0.2 || wave.pace > 1.2) {
        push(`${tag} pace ${wave.pace} must be 0.2-1.2.`);
      }
    });
    if (level.target?.type !== "clear") {
      push("Target must be a clear objective.");
    } else if (level.target.kills !== levelKillTarget(level.waves)) {
      push(`Target kills ${level.target.kills} does not match the ${levelKillTarget(level.waves)} spawns.`);
    }
  }
  return problems;
}

/**
 * A level is solvable when it is structurally valid and its seeded arena keeps
 * the legacy generator guarantees: connected open space and reachable pads.
 */
export function isLevelSolvable(level: ZombieLevelData): boolean {
  if (levelProblems(level).length > 0) return false;
  return arenaConnected(generateLevel(level.arenaSeed));
}

/* ------------------------------- run state ------------------------------- */

export type AimMode = "auto" | "mouse";

export interface InputState {
  mx: number;
  my: number;
  aim: number | null;
  atk: boolean;
  aimMode: AimMode;
  /** Ability slot pressed this step (0-2), or null. Consumed once. */
  cast: number | null;
}

export const NO_INPUT: InputState = {
  mx: 0,
  my: 0,
  aim: null,
  atk: false,
  aimMode: "auto",
  cast: null,
};

/** A short-lived helper orbiting its owner. */
export interface SummonState {
  id: number;
  ability: AbilityId;
  angle: number;
  x: number;
  y: number;
  t: number;
  cd: number;
}

export interface PlayerState {
  id: number;
  owner: number;
  corner: number;
  color: number;
  name: string;
  x: number;
  y: number;
  face: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  /** Collision radius (PLAYER_BASE.r). */
  r: number;
  weapon: WeaponKey;
  ammo: number;
  cd: number;
  swingT: number;
  dashCd: number;
  dashT: number;
  dashDx: number;
  dashDy: number;
  inv: number;
  shield: number;
  coffee: number;
  skills: SkillCounts;
  stats: PlayerStats;
  /** Kill streak from Bloodlust: short damage window. */
  rage: number;
  rageT: number;
  /** Consecutive hits from Combo Master, reset by taking damage. */
  combo: number;
  comboT: number;
  /** Seconds of continuous movement, for Momentum Drive. */
  momentum: number;
  /** Chaos Relic's next random buff timer. */
  chaosT: number;
  /** Overcharge kills stored, spent on the next hit at five. */
  charge: number;
  /** Soul Collector stacks and their remaining lifetime. */
  soul: number;
  soulT: number;
  /** Spirit Companion's next strike timer. */
  companionT: number;
  /** Adaptation Core stacks gained from taking hits. */
  adapt: number;
  /** Berserk Mode: remaining seconds and damage multiplier. */
  furyT: number;
  furyMul: number;
  /** Invisibility remaining; zombies cannot target a cloaked survivor. */
  cloakT: number;
  /** Counter Attack stance remaining. */
  counterT: number;
  /** Temporary orbit blades and their remaining time. */
  orbitT: number;
  orbitBonus: number;
  /** Temporary summoned helpers. */
  summons: SummonState[];
  /** Drafted active abilities, in cast-bar order. */
  abilities: AbilityId[];
  /** Remaining cooldown per ability id. */
  abilityCd: Partial<Record<AbilityId, number>>;
  input: InputState;
}

export type ZombieStateName =
  | "rise"
  | "chase"
  | "windup"
  | "strike"
  | "recover"
  | "stompTele"
  | "chargeTele"
  | "charge";

export interface ZombieState {
  id: number;
  type: ZombieType;
  elite: boolean;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  spd: number;
  dmg: number;
  st: ZombieStateName;
  t: number;
  dir: number;
  kx: number;
  ky: number;
  stun: number;
  hitT: number;
  atkCd: number;
  orbitCd: number;
  burnT: number;
  burnDps: number;
  slowT: number;
  slowPct: number;
  /** Armor-break debuff: extra damage taken while it lasts. */
  vulnT: number;
  vulnPct: number;
  /** Venom Blood damage over time. */
  poisonT: number;
  poisonDps: number;
  didHit: boolean;
  chargeHit: boolean;
  lastHit: number;
  stompCd: number;
  chargeCd: number;
  summonCd: number;
  dead: boolean;
}

export type ItemKind = "weapon" | "medkit" | "ammo" | "gem" | "nuke" | "shield" | "coffee";

export interface ItemState {
  id: number;
  type: ItemKind;
  x: number;
  y: number;
  t: number;
  r: number;
  wkey: WeaponKey | null;
  dead: boolean;
}

export interface ShotState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  pierce: number;
  owner: number;
  life: number;
  hits: number[];
  c: string;
  kb: number;
  /** Explosion damage applied on impact; 0 for a plain shot. */
  explode: number;
  /** Steering strength toward the nearest enemy, 0 for a straight shot. */
  homing: number;
  /** Remaining ricochets after the first hit. */
  bounce: number;
  /** Child projectiles spawned on impact. */
  split: number;
  /** Owner id while the blade is returning, 0 otherwise. */
  boomerang: number;
  dead: boolean;
}

export interface PopState {
  id: number;
  x: number;
  y: number;
  txt: string;
  c: string;
  size: number;
  t: number;
}

export interface RingState {
  id: number;
  x: number;
  y: number;
  c: string;
  r0: number;
  r1: number;
  dur: number;
  w: number;
  fill: boolean;
  t: number;
}

export type DraftNextAction = { type: "nextWave" } | { type: "nextLevel"; levelNum: number };

export interface DraftState {
  options: SkillId[];
  picks: Record<number, SkillId>;
  timer: number;
  nextAction: DraftNextAction;
}

export type RunPhase = "fight" | "draft" | "over";

export interface CheatFlags {
  god: boolean;
  onehit: boolean;
  ammo: boolean;
  slowmo: boolean;
  freeze: boolean;
}

export interface RunOver {
  win: boolean;
  reason: string;
  score: number;
  kills: number;
  levelNum: number;
  skills: number;
  cheated: boolean;
}

export interface SpawnEntry {
  at: number;
  type: ZombieType;
  elite: boolean;
}

export interface RunState extends RngHolder {
  phase: RunPhase;
  seed: number;
  levelNum: number;
  levelDef: ZombieLevelData;
  waveIndex: number;
  wave: number;
  activeWaveCfg: WaveSpec | null;
  kills: number;
  /** Kills inside the current level (reset when a level starts). */
  levelKills: number;
  score: number;
  time: number;
  cheated: boolean;
  banner: { txt: string; sub: string; t: number; dur: number } | null;
  freezeP: number;
  freezeZ: number;
  waveT: number;
  players: PlayerState[];
  zombies: ZombieState[];
  items: ItemState[];
  shots: ShotState[];
  pops: PopState[];
  rings: RingState[];
  draft: DraftState | null;
  spawnQueue: SpawnEntry[];
  open: number[];
  blocked: number[];
  field: number[];
  fieldT: number;
  bossId: number | null;
  shake: number;
  nextId: number;
  cheats: CheatFlags;
  over: RunOver | null;
  /** Set when the current level is cleared so the session can persist progress. */
  clearedLevel: number | null;
  /** Set when the draft advances to the next level; the session starts it. */
  pendingLevel: number | null;
  /** Short-lived sound/notification events drained by the scene. */
  events: string[];
}

export interface RunOptions {
  level: ZombieLevelData;
  levelNum: number;
  seed: number;
  cheats?: Partial<CheatFlags>;
}

function pushEvent(run: RunState, kind: string): void {
  run.events.push(kind);
  if (run.events.length > 32) run.events.shift();
}

function pop(run: RunState, x: number, y: number, txt: string, c: string, size = 11): void {
  run.pops.push({ id: run.nextId++, x, y, txt, c, size, t: 0 });
}

function ring(
  run: RunState,
  x: number,
  y: number,
  c: string,
  r0: number,
  r1: number,
  dur: number,
  w: number,
  fill = false,
): void {
  run.rings.push({ id: run.nextId++, x, y, c, r0, r1, dur, w, fill, t: 0 });
}

function ageFx(run: RunState, dt: number): void {
  for (const p of run.pops) p.t += dt;
  run.pops = run.pops.filter((p) => p.t < 0.6);
  for (const r of run.rings) r.t += dt;
  run.rings = run.rings.filter((r) => r.t < r.dur);
}

function makePlayer(id: number, owner: number, corner: number, color: number): PlayerState {
  const pad = PADS[corner] ?? PADS[0]!;
  const stats = computeStats({});
  return {
    id,
    owner,
    corner,
    color,
    name: owner === 0 ? "P1" : "P2",
    x: pad[0] * CELL + CELL / 2,
    y: pad[1] * CELL + CELL / 2,
    face: -Math.PI / 2,
    hp: PLAYER_BASE.hp,
    maxHp: PLAYER_BASE.hp,
    alive: true,
    r: PLAYER_BASE.r,
    weapon: "bat",
    ammo: 0,
    cd: 0,
    swingT: 0,
    dashCd: 0,
    dashT: 0,
    dashDx: 0,
    dashDy: 0,
    inv: 0,
    shield: 0,
    coffee: 0,
    skills: {},
    stats,
    rage: 0,
    rageT: 0,
    combo: 0,
    comboT: 0,
    momentum: 0,
    chaosT: 0,
    charge: 0,
    soul: 0,
    soulT: 0,
    companionT: 0,
    adapt: 0,
    furyT: 0,
    furyMul: 1,
    cloakT: 0,
    counterT: 0,
    orbitT: 0,
    orbitBonus: 0,
    summons: [],
    abilities: [],
    abilityCd: {},
    input: { ...NO_INPUT },
  };
}

/** Creates a fresh run at level 1 of the given level definition. */
export function createRun(options: RunOptions): RunState {
  const seed = options.seed >>> 0;
  const run: RunState = {
    phase: "fight",
    seed,
    rngState: seed,
    levelNum: Math.max(1, Math.floor(options.levelNum || 1)),
    levelDef: options.level,
    waveIndex: 0,
    wave: 0,
    activeWaveCfg: null,
    kills: 0,
    levelKills: 0,
    score: 0,
    time: 0,
    cheated: false,
    banner: null,
    freezeP: 0,
    freezeZ: 0,
    waveT: 0,
    players: [],
    zombies: [],
    items: [],
    shots: [],
    pops: [],
    rings: [],
    draft: null,
    spawnQueue: [],
    open: [],
    blocked: [],
    field: [],
    fieldT: 0,
    bossId: null,
    shake: 0,
    nextId: 1,
    cheats: {
      god: options.cheats?.god ?? false,
      onehit: options.cheats?.onehit ?? false,
      ammo: options.cheats?.ammo ?? false,
      slowmo: options.cheats?.slowmo ?? false,
      freeze: options.cheats?.freeze ?? false,
    },
    over: null,
    clearedLevel: null,
    pendingLevel: null,
    events: [],
  };
  const corner = Math.floor(nextRandom(run) * 4);
  run.players = [makePlayer(0, 0, corner, 0)];
  beginWave(run, 0);
  return run;
}

/** Switches the run to another level, keeping score, kills and drafted skills. */
export function startLevel(run: RunState, level: ZombieLevelData, levelNum: number): void {
  run.levelNum = Math.max(1, Math.floor(levelNum || 1));
  run.levelDef = level;
  run.levelKills = 0;
  run.pendingLevel = null;
  run.clearedLevel = null;
  beginWave(run, 0);
}

/** Starts one wave: new arena layout, reset entities, spawn queue and banner. */
export function beginWave(run: RunState, waveIndex: number): void {
  run.waveIndex = Math.max(0, Math.floor(waveIndex));
  run.wave = run.waveIndex + 1;
  const def = run.levelDef;
  const cfg = def.waves[Math.min(run.waveIndex, def.waves.length - 1)] ?? WAVES[0]!;
  run.activeWaveCfg = cfg;
  const arena = generateLevel((def.arenaSeed ^ ((run.waveIndex + 1) * 0x9e3779b9)) >>> 0);
  run.open = arena.open;
  run.blocked = arena.blocked;
  run.field = [];
  run.fieldT = 0;
  run.zombies = [];
  run.items = [];
  run.shots = [];
  run.spawnQueue = [];
  for (const p of run.players) {
    const pad = PADS[p.corner] ?? PADS[0]!;
    p.x = pad[0] * CELL + CELL / 2;
    p.y = pad[1] * CELL + CELL / 2;
    p.inv = 1;
    p.cd = 0;
    p.dashT = 0;
    if (!p.alive) {
      p.alive = true;
      p.hp = Math.round(p.maxHp * 0.45);
      pushEvent(run, "revive");
    } else if (run.waveIndex > 0 || run.levelNum > 1) {
      p.hp = Math.min(p.maxHp, p.hp + WAVE_HEAL);
    }
  }
  let delay = 1.2;
  for (let i = 0; i < cfg.count; i += 1) {
    const elite = cfg.eliteChance > 0 && nextRandom(run) < cfg.eliteChance;
    run.spawnQueue.push({ at: delay, type: pickType(cfg.mix, () => nextRandom(run)), elite });
    delay += cfg.pace + nextRandom(run) * cfg.pace * 0.6;
  }
  if (cfg.boss) run.spawnQueue.push({ at: delay + 0.8, type: "boss", elite: false });
  run.waveT = 0;
  run.phase = "fight";
  const totalWaves = def.waves.length;
  const waveLabel = totalWaves > 1 ? `WAVE ${run.waveIndex + 1}/${totalWaves}` : `LEVEL ${run.levelNum}`;
  const bossTxt = cfg.boss ? " \u00B7 BOSS" : "";
  run.banner = { txt: waveLabel + bossTxt, sub: cfg.boss ? "Defeat The Abomination" : def.name, t: 2.2, dur: 2.2 };
  pushEvent(run, "wave");
}

function pickType(mix: Partial<Record<ZombieType, number>>, rnd: () => number): ZombieType {
  const roll = rnd();
  let acc = 0;
  for (const key of Object.keys(mix) as ZombieType[]) {
    acc += mix[key] ?? 0;
    if (roll <= acc) return key;
  }
  return "walker";
}

function spawnZombie(run: RunState, type: ZombieType, elite: boolean, atX?: number, atY?: number): void {
  const def = ZTYPES[type];
  const cfg = run.activeWaveCfg ?? WAVES[0]!;
  let x = 0;
  let y = 0;
  if (atX !== undefined && atY !== undefined) {
    x = atX;
    y = atY;
  } else {
    let tries = 0;
    do {
      const side = Math.floor(nextRandom(run) * 4);
      if (side === 0) {
        x = 20 + nextRandom(run) * (W - 40);
        y = 20;
      } else if (side === 1) {
        x = W - 20;
        y = 20 + nextRandom(run) * (H - 40);
      } else if (side === 2) {
        x = 20 + nextRandom(run) * (W - 40);
        y = H - 20;
      } else {
        x = 20;
        y = 20 + nextRandom(run) * (H - 40);
      }
      tries += 1;
    } while (tries < 30 && run.players.some((p) => p.alive && hyp(p.x - x, p.y - y) < 130));
  }
  const hp =
    type === "boss"
      ? BOSS_HP + 70 * (run.players.length - 1)
      : Math.round(cfg.hp * def.hpMul * (elite ? 1.7 : 1));
  const zombie: ZombieState = {
    id: run.nextId++,
    type,
    elite,
    x,
    y,
    r: def.r + (elite ? 2 : 0),
    hp,
    maxHp: hp,
    spd: (type === "boss" ? 46 : cfg.spd * def.spdMul) * (elite ? 1.08 : 1) * (0.9 + nextRandom(run) * 0.2),
    dmg: def.dmg + (elite ? 2 : 0),
    st: "rise",
    t: 0,
    dir: 0,
    kx: 0,
    ky: 0,
    stun: 0,
    hitT: 0,
    atkCd: 0,
    orbitCd: 0,
    burnT: 0,
    burnDps: 0,
    slowT: 0,
    slowPct: 0,
    vulnT: 0,
    vulnPct: 0,
    poisonT: 0,
    poisonDps: 0,
    didHit: false,
    chargeHit: false,
    lastHit: 0,
    stompCd: 5,
    chargeCd: 8,
    summonCd: 6,
    dead: false,
  };
  if (type === "boss" && run.bossId === null) run.bossId = zombie.id;
  run.zombies.push(zombie);
  collideWorld(zombie, run.open);
  ring(run, zombie.x, zombie.y, "#a3e635", 4, zombie.r + 10, 0.4, 2);
}

function spawnItem(run: RunState, type: ItemKind, x: number, y: number, wkey?: WeaponKey): void {
  const item: ItemState = {
    id: run.nextId++,
    type,
    x: x + (nextRandom(run) - 0.5) * 12,
    y: y + (nextRandom(run) - 0.5) * 12,
    t: 0,
    r: 8,
    wkey: wkey ?? null,
    dead: false,
  };
  collideWorld(item, run.open);
  run.items.push(item);
}

function dropLoot(run: RunState, zombie: ZombieState): void {
  const player = playerById(run, zombie.lastHit) ?? run.players[0];
  if (zombie.type === "boss") {
    spawnItem(run, "nuke", zombie.x - 20, zombie.y);
    spawnItem(run, "medkit", zombie.x + 20, zombie.y);
    spawnItem(run, "gem", zombie.x, zombie.y - 20);
    spawnItem(run, "gem", zombie.x, zombie.y + 20);
    return;
  }
  const chance =
    Math.min(0.85, 0.22 + (player ? player.stats.dropBonus + player.stats.fortune : 0)) +
    (zombie.elite ? 1 : 0);
  if (nextRandom(run) >= chance) return;
  if (nextRandom(run) < 0.3) {
    const key = WEAPON_KEYS[1 + Math.floor(nextRandom(run) * (WEAPON_KEYS.length - 1))] ?? "bat";
    spawnItem(run, "weapon", zombie.x, zombie.y, key);
  } else {
    const itemTypes: ReadonlyArray<{ id: Exclude<ItemKind, "weapon">; w: number }> = [
      { id: "gem", w: 32 },
      { id: "medkit", w: 22 },
      { id: "ammo", w: 16 },
      { id: "coffee", w: 12 },
      { id: "shield", w: 10 },
      { id: "nuke", w: 5 },
    ];
    let total = 0;
    for (const entry of itemTypes) total += entry.w;
    let roll = nextRandom(run) * total;
    let picked: Exclude<ItemKind, "weapon"> = "gem";
    for (const entry of itemTypes) {
      roll -= entry.w;
      if (roll <= 0) {
        picked = entry.id;
        break;
      }
    }
    spawnItem(run, picked, zombie.x, zombie.y);
  }
}

export function playerById(run: RunState, id: number): PlayerState | null {
  return run.players.find((p) => p.id === id) ?? null;
}

export function nearestZombie(run: RunState, x: number, y: number, maxD: number): ZombieState | null {
  let best: ZombieState | null = null;
  let bestD = maxD;
  for (const zombie of run.zombies) {
    if (zombie.dead) continue;
    const d = hyp(zombie.x - x, zombie.y - y);
    if (d < bestD) {
      bestD = d;
      best = zombie;
    }
  }
  return best;
}

function nearestAlivePlayer(run: RunState, x: number, y: number): PlayerState | null {
  let best: PlayerState | null = null;
  let bestD = 1e9;
  for (const player of run.players) {
    if (!player.alive || player.cloakT > 0) continue;
    const d = hyp(player.x - x, player.y - y);
    if (d < bestD) {
      bestD = d;
      best = player;
    }
  }
  return best;
}

/* -------------------------------- combat -------------------------------- */

export interface HitOptions {
  canCrit?: boolean;
  proc?: boolean;
}

export function hitZombie(
  run: RunState,
  zombie: ZombieState,
  base: number,
  dirx: number,
  diry: number,
  kb: number,
  attacker: PlayerState | null,
  options: HitOptions = {},
): void {
  if (zombie.dead) return;
  let dmg = base * (attacker ? attacker.stats.dmgMul : 1);
  let crit = false;
  if (options.canCrit && attacker && nextRandom(run) < attacker.stats.crit) {
    dmg *= attacker.stats.critMul;
    crit = true;
  }
  if (attacker && attacker.stats.berserk > 0 && attacker.hp < attacker.maxHp * 0.5) {
    dmg *= 1 + attacker.stats.berserk;
  }
  if (attacker) {
    const combo = Math.min(10, attacker.combo) * attacker.stats.comboDmg;
    const rage = Math.min(5, attacker.rage) * attacker.stats.bloodlust;
    const soul = Math.min(10, attacker.soul) * attacker.stats.soulGain;
    if (combo > 0 || rage > 0 || soul > 0) dmg *= 1 + combo + rage + soul;
  }
  if (attacker && attacker.stats.overcharge > 0 && attacker.charge >= 5) {
    dmg *= 1 + attacker.stats.overcharge;
  }
  if (attacker && attacker.furyT > 0) dmg *= attacker.furyMul;
  if (attacker && attacker.stats.execute > 0 && zombie.hp < zombie.maxHp * 0.3) {
    dmg *= 1 + attacker.stats.execute;
  }
  if (zombie.vulnPct > 0) dmg *= 1 + zombie.vulnPct;
  const armor = ZTYPES[zombie.type].armor * (1 - Math.min(1, attacker?.stats.armorPen ?? 0));
  if (armor > 0) dmg *= 1 - armor;
  if (run.cheats.onehit) dmg = 99999;
  dmg = Math.max(1, Math.round(dmg));
  zombie.hp -= dmg;
  if (attacker && attacker.stats.overcharge > 0 && attacker.charge >= 5) attacker.charge = 0;
  zombie.hitT = 0.12;
  if (attacker) zombie.lastHit = attacker.id;
  const km = (attacker ? attacker.stats.kbMul : 1) * ZTYPES[zombie.type].kbRes;
  zombie.kx += dirx * kb * km;
  zombie.ky += diry * kb * km;
  if (zombie.type !== "boss") {
    zombie.stun = Math.max(zombie.stun, 0.12);
    if (zombie.st === "windup") {
      zombie.st = "chase";
      zombie.atkCd = Math.max(zombie.atkCd, 0.3);
    }
  }
  if (options.proc !== false && attacker) {
    if (attacker.stats.burnDps > 0) {
      zombie.burnT = 2 * attacker.stats.durationMul;
      zombie.burnDps = Math.max(zombie.burnDps, attacker.stats.burnDps);
    }
    if (attacker.stats.slow > 0) {
      zombie.slowT = 1.2 * attacker.stats.durationMul;
      zombie.slowPct = Math.max(zombie.slowPct, attacker.stats.slow);
    }
    if (attacker.stats.chain > 0 && nextRandom(run) < attacker.stats.chain) {
      for (const other of run.zombies) {
        if (other.dead || other === zombie) continue;
        if (hyp(other.x - zombie.x, other.y - zombie.y) > 90) continue;
        if (zombie.burnT > 0) {
          other.burnT = Math.max(other.burnT, 1.2);
          other.burnDps = Math.max(other.burnDps, zombie.burnDps);
        }
        if (zombie.slowT > 0) {
          other.slowT = Math.max(other.slowT, 1);
          other.slowPct = Math.max(other.slowPct, zombie.slowPct);
        }
        ring(run, other.x, other.y, "#facc15", 2, 14, 0.2, 1);
      }
    }
    if (attacker.stats.burnChance > 0 && nextRandom(run) < attacker.stats.burnChance) {
      zombie.burnT = Math.max(zombie.burnT, 2 * attacker.stats.durationMul);
      zombie.burnDps = Math.max(zombie.burnDps, 4);
    }
    if (attacker.stats.freezeChance > 0 && nextRandom(run) < attacker.stats.freezeChance) {
      zombie.stun = Math.max(zombie.stun, 0.6);
    }
    if (attacker.stats.armorBreak > 0) {
      zombie.vulnT = 2 * attacker.stats.durationMul;
      zombie.vulnPct = Math.max(zombie.vulnPct, attacker.stats.armorBreak);
    }
    if (attacker.stats.poisonDps > 0) {
      zombie.poisonT = 2 * attacker.stats.durationMul;
      zombie.poisonDps = Math.max(zombie.poisonDps, attacker.stats.poisonDps);
    }
    if (attacker.stats.zap > 0 && nextRandom(run) < 0.3) {
      let target: ZombieState | null = null;
      let best = 140;
      for (const other of run.zombies) {
        if (other.dead || other === zombie) continue;
        const d = hyp(other.x - zombie.x, other.y - zombie.y);
        if (d < best) {
          best = d;
          target = other;
        }
      }
      if (target) {
        hitZombie(run, target, attacker.stats.zap, 0, 0, 0, attacker, {
          canCrit: false,
          proc: false,
        });
        ring(run, target.x, target.y, "#22d3ee", 2, 16, 0.2, 2);
      }
    }
    const beforeCombo = attacker.combo;
    attacker.combo = Math.min(10, attacker.combo + 1);
    attacker.comboT = 2;
    if (
      attacker.stats.comboEvo > 0 &&
      attacker.combo !== beforeCombo &&
      (attacker.combo === 5 || attacker.combo === 10)
    ) {
      attacker.rage = Math.min(5, attacker.rage + 1);
      attacker.rageT = 3;
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + 2);
      ring(run, attacker.x, attacker.y, "#facc15", 2, 18, 0.25, 2);
    }
    if (attacker.stats.clone > 0 && nextRandom(run) < attacker.stats.clone && !zombie.dead) {
      const ghost = Math.max(1, Math.round(dmg * 0.5));
      zombie.hp -= ghost;
      zombie.hitT = 0.12;
      pop(run, zombie.x, zombie.y - zombie.r - 14, `${ghost}`, "#a5b4fc", 10);
      if (zombie.hp <= 0) killZombie(run, zombie, attacker);
    }
  }
  pop(run, zombie.x, zombie.y - zombie.r - 6, `${dmg}${crit ? "!" : ""}`, crit ? "#fb923c" : "#ffffff", crit ? 14 : 11);
  if (zombie.hp <= 0) killZombie(run, zombie, attacker);
}

export function killZombie(run: RunState, zombie: ZombieState, attacker: PlayerState | null): void {
  if (zombie.dead) return;
  zombie.dead = true;
  const player = attacker ?? playerById(run, zombie.lastHit);
  const mul = player ? player.stats.scoreMul : 1;
  run.score += Math.round(ZTYPES[zombie.type].score * (zombie.elite ? 1.5 : 1) * mul);
  run.kills += 1;
  run.levelKills += 1;
  if (player && player.alive && player.stats.vamp > 0) {
    player.hp = Math.min(player.maxHp, player.hp + player.stats.vamp);
  }
  if (player && player.alive && player.stats.healOnKill > 0) {
    player.hp = Math.min(player.maxHp, player.hp + player.stats.healOnKill);
  }
  if (player && player.stats.bloodlust > 0) {
    player.rage = Math.min(5, player.rage + 1);
    player.rageT = 3;
  }
  if (player && player.stats.overcharge > 0) {
    player.charge = Math.min(5, player.charge + 1);
  }
  if (player && player.stats.soulGain > 0) {
    player.soul = Math.min(10, player.soul + 1);
    player.soulT = 4;
  }
  ring(run, zombie.x, zombie.y, "#a3e635", 4, zombie.r + 14, 0.35, 3);
  if (zombie.type === "boss") {
    ring(run, zombie.x, zombie.y, "#a78bfa", 10, 90, 0.6, 5);
    run.shake = Math.max(run.shake, 0.35);
    if (run.bossId === zombie.id) run.bossId = null;
    pushEvent(run, "boss");
  } else {
    pushEvent(run, "kill");
  }
  dropLoot(run, zombie);
  if (player && player.stats.boom > 0) explode(run, zombie.x, zombie.y, player.stats.boom, player.stats.boomR, player);
}

export function explode(
  run: RunState,
  x: number,
  y: number,
  dmg: number,
  r: number,
  attacker: PlayerState | null,
): void {
  ring(run, x, y, "#fb923c", 8, Math.min(r, 160), 0.4, 4, true);
  for (const zombie of run.zombies) {
    if (zombie.dead) continue;
    const d = hyp(zombie.x - x, zombie.y - y);
    if (d < r + zombie.r) {
      const dd = d || 1;
      hitZombie(run, zombie, dmg, (zombie.x - x) / dd, (zombie.y - y) / dd, 120, attacker, {
        canCrit: false,
        proc: false,
      });
    }
  }
}

export function damagePlayer(
  run: RunState,
  player: PlayerState,
  dmg: number,
  sx: number,
  sy: number,
  kb: number,
): void {
  if (!player.alive || player.inv > 0) return;
  if (run.cheats.god) {
    if (nextRandom(run) < 0.3) pop(run, player.x, player.y - 18, "IMMUNE", "#a3e635", 9);
    return;
  }
  if (player.stats.evade > 0 && nextRandom(run) < player.stats.evade) {
    player.inv = 0.2;
    pop(run, player.x, player.y - 18, "DODGE", "#38bdf8", 10);
    return;
  }
  if (player.shield > 0) {
    player.shield -= 1;
    player.inv = 0.3;
    pop(run, player.x, player.y - 18, "BLOCK", "#38bdf8", 10);
    pushEvent(run, "click");
    return;
  }
  const final = Math.max(
    1,
    Math.round(
      dmg *
        (1 -
          Math.min(
            0.85,
            player.stats.damageReduction +
              Math.min(5, player.adapt) * player.stats.adapt +
              (player.hp < player.maxHp * 0.3 ? player.stats.lastStand : 0),
          )),
    ),
  );
  if (player.stats.adapt > 0) player.adapt = Math.min(5, player.adapt + 1);
  if (player.counterT > 0) {
    player.counterT = 0;
    const counter = ABILITIES["counter-attack"];
    explode(run, player.x, player.y, counter.damage, counter.radius, player);
    ring(run, player.x, player.y, "#38bdf8", 8, counter.radius, 0.4, 4, true);
    run.shake = Math.max(run.shake, 0.2);
  }
  player.hp -= final;
  player.inv = 0.4;
  run.shake = Math.max(run.shake, 0.25);
  pop(run, player.x, player.y - 18, `-${final}`, "#f87171", 12);
  ring(run, player.x, player.y, "#f87171", 4, 20, 0.3, 2.5);
  pushEvent(run, "hurt");
  player.combo = 0;
  player.comboT = 0;
  if (player.stats.retaliate > 0) explode(run, player.x, player.y, player.stats.retaliate, 60, player);
  const d = hyp(player.x - sx, player.y - sy) || 1;
  player.x += ((player.x - sx) / d) * kb;
  player.y += ((player.y - sy) / d) * kb;
  collideWorld(player, run.open);
  if (player.hp <= 0) {
    if (player.stats.revives > 0) {
      // Consume one revive from whichever skill granted it.
      const source = ALL_SKILLS.find(
        (skill) => (skill.mods?.revives ?? 0) > 0 && (player.skills[skill.id as SkillId] ?? 0) > 0,
      );
      if (source) {
        const sourceId = source.id as SkillId;
        player.skills[sourceId] = (player.skills[sourceId] ?? 0) - 1;
      }
      player.stats = computeStats(player.skills);
      player.hp = Math.round(player.maxHp * 0.5);
      player.inv = 2;
      pop(run, player.x, player.y - 24, "REVIVED", "#a3e635", 12);
      ring(run, player.x, player.y, "#a3e635", 8, 50, 0.5, 3);
      pushEvent(run, "wave");
    } else {
      player.hp = 0;
      player.alive = false;
      pushEvent(run, "hurt");
      if (!run.players.some((q) => q.alive)) endRun(run, false, "The zombies got you.");
    }
  }
}

export function tryDash(run: RunState, player: PlayerState | null): void {
  if (!run || !player || !player.alive || player.dashCd > 0 || run.phase !== "fight" || run.freezeP > 0) return;
  player.dashCd = player.stats.dashCd;
  player.dashT = PLAYER_BASE.dashDur;
  player.inv = Math.max(player.inv, 0.22);
  let dx = player.input.mx;
  let dy = player.input.my;
  const d = hyp(dx, dy);
  if (d < 0.01) {
    dx = Math.cos(player.face);
    dy = Math.sin(player.face);
  } else {
    dx /= d;
    dy /= d;
  }
  player.dashDx = dx;
  player.dashDy = dy;
  pushEvent(run, "dash");
}

export function doAttack(run: RunState, player: PlayerState): void {
  const weapon = WEAPONS[player.weapon];
  player.cd = Math.max(0.08, weapon.cd * player.stats.cdMul);
  player.swingT = weapon.kind === "melee" ? 0.16 : 0.1;
  if (player.input.aimMode !== "mouse") {
    const target = nearestZombie(
      run,
      player.x,
      player.y,
      weapon.kind === "melee" ? weapon.range + player.stats.rangeAdd + 28 : 340,
    );
    if (target) player.face = Math.atan2(target.y - player.y, target.x - player.x);
  }
  if (weapon.kind === "melee") {
    const range = weapon.range + player.stats.rangeAdd;
    const half = weapon.half + player.stats.arcAdd;
    let hit = false;
    for (const zombie of run.zombies) {
      if (zombie.dead) continue;
      if (inSwingArc(player.x, player.y, player.face, zombie.x, zombie.y, range + zombie.r, half)) {
        const d = hyp(zombie.x - player.x, zombie.y - player.y) || 1;
        hitZombie(run, zombie, weapon.dmg, (zombie.x - player.x) / d, (zombie.y - player.y) / d, weapon.kb, player, {
          canCrit: true,
        });
        hit = true;
      }
    }
    if (hit) pushEvent(run, "hit");
  } else {
    const pellets = weapon.pellets || 1;
    for (let i = 0; i < pellets; i += 1) {
      const a =
        player.face +
        (pellets > 1
          ? (i / (pellets - 1) - 0.5) * weapon.spread * 2
          : (nextRandom(run) - 0.5) * weapon.spread * 2);
      run.shots.push({
        id: run.nextId++,
        x: player.x + Math.cos(a) * 16,
        y: player.y + Math.sin(a) * 16,
        vx: Math.cos(a) * weapon.speed,
        vy: Math.sin(a) * weapon.speed,
        dmg: weapon.dmg,
        pierce: weapon.pierce,
        owner: player.id,
        life: 1.1,
        hits: [],
        c: weapon.color,
        kb: weapon.kb,
        explode: 0,
        homing: 0,
        bounce: 0,
        split: 0,
        boomerang: 0,
        dead: false,
      });
    }
    ring(run, player.x + Math.cos(player.face) * 20, player.y + Math.sin(player.face) * 20, "#fde68a", 1, 7, 0.12, 2);
    pushEvent(run, "shot");
    if (!run.cheats.ammo) {
      if (player.stats.ammoSave <= 0 || nextRandom(run) >= player.stats.ammoSave) {
        player.ammo -= 1;
        if (player.ammo <= 0) {
          player.weapon = "bat";
          player.ammo = 0;
          pushEvent(run, "click");
        }
      }
    }
  }
}

function pickupItem(run: RunState, player: PlayerState, item: ItemState): void {
  if (item.type === "weapon" && item.wkey) {
    player.weapon = item.wkey;
    player.ammo = WEAPONS[item.wkey].ammo;
    ring(run, player.x, player.y, WEAPONS[item.wkey].color, 6, 26, 0.4, 2.5);
  } else if (item.type === "medkit") {
    player.hp = Math.min(player.maxHp, player.hp + 30);
    pop(run, player.x, player.y - 18, "+30", "#4ade80", 12);
  } else if (item.type === "ammo") {
    const weapon = WEAPONS[player.weapon];
    if (weapon.kind === "gun") {
      player.ammo = Math.min(Math.round(weapon.ammo * 1.5), player.ammo + Math.ceil(weapon.ammo * 0.5));
      pop(run, player.x, player.y - 18, "+AMMO", "#fbbf24", 10);
    } else {
      const value = Math.round(15 * player.stats.scoreMul);
      run.score += value;
      pop(run, player.x, player.y - 18, `+${value}`, "#fbbf24", 10);
    }
  } else if (item.type === "gem") {
    const value = Math.round(40 * player.stats.scoreMul);
    run.score += value;
    pop(run, player.x, player.y - 18, `+${value}`, "#22d3ee", 11);
  } else if (item.type === "nuke") {
    explode(run, item.x, item.y, 140, 9999, player);
    ring(run, item.x, item.y, "#ef4444", 20, 240, 0.6, 6, true);
    run.shake = 0.5;
    pushEvent(run, "boss");
  } else if (item.type === "shield") {
    player.shield = Math.min(4, player.shield + 2);
    pop(run, player.x, player.y - 18, "SHIELD", "#38bdf8", 10);
  } else if (item.type === "coffee") {
    player.coffee = 6;
    pop(run, player.x, player.y - 18, "SPEED!", "#a16207", 10);
  }
  pushEvent(run, "pick");
}

/* ------------------------------ world physics ---------------------------- */

export interface WorldEntity {
  x: number;
  y: number;
  r: number;
}

export function collideWorld(entity: WorldEntity, open: readonly number[]): void {
  const c0 = clamp(Math.floor((entity.x - entity.r) / CELL), 0, COLS - 1);
  const c1 = clamp(Math.floor((entity.x + entity.r) / CELL), 0, COLS - 1);
  const r0 = clamp(Math.floor((entity.y - entity.r) / CELL), 0, ROWS - 1);
  const r1 = clamp(Math.floor((entity.y + entity.r) / CELL), 0, ROWS - 1);
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      if (open[r * COLS + c]) continue;
      const rx = c * CELL + 3;
      const ry = r * CELL + 3;
      const rw = CELL - 6;
      const nx = clamp(entity.x, rx, rx + rw);
      const ny = clamp(entity.y, ry, ry + rw);
      const dx = entity.x - nx;
      const dy = entity.y - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 >= entity.r * entity.r) continue;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        entity.x = nx + (dx / d) * entity.r;
        entity.y = ny + (dy / d) * entity.r;
      } else {
        const left = entity.x - rx;
        const right = rx + rw - entity.x;
        const top = entity.y - ry;
        const bottom = ry + rw - entity.y;
        const m = Math.min(left, right, top, bottom);
        if (m === left) entity.x = rx - entity.r;
        else if (m === right) entity.x = rx + rw + entity.r;
        else if (m === top) entity.y = ry - entity.r;
        else entity.y = ry + rw + entity.r;
      }
    }
  }
  entity.x = clamp(entity.x, entity.r + 2, W - entity.r - 2);
  entity.y = clamp(entity.y, entity.r + 2, H - entity.r - 2);
}

export function los(open: readonly number[], ax: number, ay: number, bx: number, by: number): boolean {
  const d = hyp(bx - ax, by - ay);
  const steps = Math.ceil(d / 10);
  for (let i = 1; i < steps; i += 1) {
    const x = ax + ((bx - ax) * i) / steps;
    const y = ay + ((by - ay) * i) / steps;
    const c = clamp(Math.floor(x / CELL), 0, COLS - 1);
    const r = clamp(Math.floor(y / CELL), 0, ROWS - 1);
    if (!open[r * COLS + c]) return false;
  }
  return true;
}

function buildField(run: RunState): void {
  const field = new Array<number>(COLS * ROWS).fill(-1);
  const q: number[] = [];
  for (const player of run.players) {
    if (!player.alive) continue;
    const c = clamp(Math.floor(player.x / CELL), 0, COLS - 1);
    const r = clamp(Math.floor(player.y / CELL), 0, ROWS - 1);
    const i = r * COLS + c;
    if ((field[i] ?? -1) < 0) {
      field[i] = 0;
      q.push(i);
    }
  }
  for (let h = 0; h < q.length; h += 1) {
    const i = q[h] ?? 0;
    const c = i % COLS;
    const r = (i / COLS) | 0;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const ni = nr * COLS + nc;
      if (run.open[ni] && (field[ni] ?? -1) < 0) {
        field[ni] = (field[i] ?? 0) + 1;
        q.push(ni);
      }
    }
  }
  run.field = field;
}

function steer(run: RunState, zombie: ZombieState, target: { x: number; y: number }): { x: number; y: number } {
  const dx = target.x - zombie.x;
  const dy = target.y - zombie.y;
  const d = hyp(dx, dy) || 1;
  if (los(run.open, zombie.x, zombie.y, target.x, target.y)) return { x: dx / d, y: dy / d };
  const c = clamp(Math.floor(zombie.x / CELL), 0, COLS - 1);
  const r = clamp(Math.floor(zombie.y / CELL), 0, ROWS - 1);
  let bestD = run.field[r * COLS + c] ?? -1;
  let bc = c;
  let br = r;
  for (const [dc, dr] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const nc = c + dc;
    const nr = r + dr;
    if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
    const ni = nr * COLS + nc;
    const value = run.field[ni] ?? -1;
    if (run.open[ni] && value >= 0 && (bestD < 0 || value < bestD)) {
      bestD = value;
      bc = nc;
      br = nr;
    }
  }
  const tx = bc * CELL + CELL / 2;
  const ty = br * CELL + CELL / 2;
  const td = hyp(tx - zombie.x, ty - zombie.y) || 1;
  return { x: (tx - zombie.x) / td, y: (ty - zombie.y) / td };
}

/* ------------------------------- simulation ------------------------------ */

/** Fires the ability in one cast slot; returns false when empty or cooling. */
export function castAbility(run: RunState, player: PlayerState, slot: number): boolean {
  const id = player.abilities[slot];
  if (!id) return false;
  const def: AbilityDef = ABILITIES[id];
  if ((player.abilityCd[id] ?? 0) > 0) return false;
  player.abilityCd[id] = def.cooldown * player.stats.cdMul;

  let angle = player.input.aim ?? player.face;
  if (player.input.aim === null) {
    const target = nearestZombie(run, player.x, player.y, 360);
    if (target) angle = Math.atan2(target.y - player.y, target.x - player.x);
  }

  const chainZap = (fromX: number, fromY: number, count: number, radius: number, damage: number): void => {
    let from = { x: fromX, y: fromY };
    const hit = new Set<number>();
    for (let i = 0; i < count; i += 1) {
      let target: ZombieState | null = null;
      let best = radius;
      for (const zombie of run.zombies) {
        if (zombie.dead || hit.has(zombie.id)) continue;
        const d = hyp(zombie.x - from.x, zombie.y - from.y);
        if (d < best) {
          best = d;
          target = zombie;
        }
      }
      if (!target) break;
      hit.add(target.id);
      hitZombie(run, target, damage, 0, 0, 0, player, { canCrit: false, proc: false });
      ring(run, target.x, target.y, "#22d3ee", 2, 16, 0.2, 2);
      from = { x: target.x, y: target.y };
    }
  };

  const perform = (): void => {
    if (def.kind === "projectile") {
      const count = def.count ?? 1;
      const spread = def.spread ?? 0;
      for (let i = 0; i < count; i += 1) {
        const a = count > 1 ? angle + (i / (count - 1) - 0.5) * spread : angle;
        run.shots.push({
          id: run.nextId++,
          x: player.x + Math.cos(a) * 16,
          y: player.y + Math.sin(a) * 16,
          vx: Math.cos(a) * (def.speed ?? 300),
          vy: Math.sin(a) * (def.speed ?? 300),
          dmg: def.damage,
          pierce: def.pierce ?? 0,
          owner: player.id,
          life: 1.4,
          hits: [],
          c: def.color ?? "#ff6b35",
          kb: 80,
          explode: def.explode ?? 0,
          homing: def.homing ? 5 : 0,
          bounce: def.bounce ?? 0,
          split: def.split ?? 0,
          boomerang: def.boomerang ? player.id : 0,
          dead: false,
        });
      }
      ring(
        run,
        player.x + Math.cos(angle) * 20,
        player.y + Math.sin(angle) * 20,
        "#fde68a",
        2,
        9,
        0.15,
        2,
      );
    } else if (def.kind === "nova") {
      let nx = player.x;
      let ny = player.y;
      if (def.atTarget) {
        const target = nearestZombie(run, player.x, player.y, 320);
        if (target) {
          nx = target.x;
          ny = target.y;
        } else {
          nx = clamp(player.x + Math.cos(angle) * 140, 0, W);
          ny = clamp(player.y + Math.sin(angle) * 140, 0, H);
        }
      }
      if (def.pull) {
        for (const zombie of run.zombies) {
          if (zombie.dead) continue;
          const d = hyp(zombie.x - nx, zombie.y - ny);
          if (d > def.radius || d < 1) continue;
          const k = Math.min(40, Math.max(0, d - zombie.r));
          zombie.x += ((nx - zombie.x) / d) * k;
          zombie.y += ((ny - zombie.y) / d) * k;
          collideWorld(zombie, run.open);
        }
      }
      if (def.hpCost) player.hp = Math.max(1, player.hp - def.hpCost);
      const bursts = def.bursts ?? 1;
      for (let b = 0; b < bursts; b += 1) {
        const bx = bursts > 1 ? clamp(nx + (nextRandom(run) - 0.5) * def.radius * 1.6, 0, W) : nx;
        const by = bursts > 1 ? clamp(ny + (nextRandom(run) - 0.5) * def.radius * 1.6, 0, H) : ny;
        explode(run, bx, by, def.damage, def.radius, player);
        ring(run, bx, by, def.color ?? "#fbbf24", 8, def.radius, 0.4, 5, true);
        if (def.slow || def.poison || def.burn) {
          for (const zombie of run.zombies) {
            if (zombie.dead) continue;
            if (hyp(zombie.x - bx, zombie.y - by) > def.radius + zombie.r) continue;
            if (def.slow) {
              zombie.slowT = Math.max(zombie.slowT, 2 * player.stats.durationMul);
              zombie.slowPct = Math.max(zombie.slowPct, def.slow);
            }
            if (def.poison) {
              zombie.poisonT = Math.max(zombie.poisonT, 2 * player.stats.durationMul);
              zombie.poisonDps = Math.max(zombie.poisonDps, def.poison);
            }
            if (def.burn) {
              zombie.burnT = Math.max(zombie.burnT, 2 * player.stats.durationMul);
              zombie.burnDps = Math.max(zombie.burnDps, def.burn);
            }
          }
        }
      }
      if (def.heal) player.hp = Math.min(player.maxHp, player.hp + def.heal);
      if (def.chain) chainZap(nx, ny, def.chain, def.radius, Math.round(def.damage * 0.5));
      if (def.shake) run.shake = Math.max(run.shake, def.shake);
    } else if (def.kind === "dash") {
      const distance = def.dash ?? 80;
      player.x += Math.cos(angle) * distance;
      player.y += Math.sin(angle) * distance;
      collideWorld(player, run.open);
      explode(run, player.x, player.y, def.damage, def.radius, player);
      ring(run, player.x, player.y, def.color ?? "#22d3ee", 6, def.radius, 0.35, 4, true);
    } else if (def.kind === "chain") {
      chainZap(player.x, player.y, def.chain ?? 3, def.radius, def.damage);
    } else if (def.kind === "buff") {
      if (def.freeze) run.freezeZ = Math.max(run.freezeZ, def.freeze);
      if (def.invuln) player.inv = Math.max(player.inv, def.invuln);
      if (def.cloak) player.cloakT = Math.max(player.cloakT, def.cloak);
      if (def.coffee) player.coffee = Math.max(player.coffee, def.coffee);
      if (def.counter) player.counterT = Math.max(player.counterT, def.counter);
      if (def.orbits) {
        player.orbitT = def.orbitTime ?? 8;
        player.orbitBonus = def.orbits;
      }
      if (def.fury) {
        player.furyT = def.fury;
        player.furyMul = def.furyMul ?? 1.5;
      }
      if (def.burn) {
        for (const zombie of run.zombies) {
          if (zombie.dead) continue;
          if (hyp(zombie.x - player.x, zombie.y - player.y) > def.radius + zombie.r) continue;
          zombie.burnT = Math.max(zombie.burnT, 2 * player.stats.durationMul);
          zombie.burnDps = Math.max(zombie.burnDps, def.burn);
        }
      }
      ring(run, player.x, player.y, "#a3e635", 8, 50, 0.4, 3);
    } else if (def.kind === "summon") {
      const spec = def.summon;
      if (spec) {
        for (let i = 0; i < spec.count; i += 1) {
          player.summons.push({
            id: run.nextId++,
            ability: id,
            angle: (i / Math.max(1, spec.count)) * TAU,
            x: player.x,
            y: player.y,
            t: spec.life,
            cd: 0.2 + i * 0.15,
          });
        }
        ring(run, player.x, player.y, spec.color, 6, 40, 0.35, 3);
      }
    } else if (def.kind === "multi") {
      const targets = run.zombies
        .filter((zombie) => !zombie.dead)
        .sort(
          (a, b) =>
            hyp(a.x - player.x, a.y - player.y) - hyp(b.x - player.x, b.y - player.y),
        );
      for (let i = 0; i < Math.min(def.count ?? 1, targets.length); i += 1) {
        const zombie = targets[i];
        if (!zombie) continue;
        if (hyp(zombie.x - player.x, zombie.y - player.y) > def.radius) break;
        hitZombie(run, zombie, def.damage, 0, 0, 40, player, { canCrit: true });
        ring(run, zombie.x, zombie.y, "#e5e7eb", 2, 18, 0.2, 2);
      }
    } else if (def.kind === "execute") {
      let target: ZombieState | null = null;
      let lowest = Number.POSITIVE_INFINITY;
      for (const zombie of run.zombies) {
        if (zombie.dead) continue;
        if (hyp(zombie.x - player.x, zombie.y - player.y) > def.radius) continue;
        if (zombie.hp < lowest) {
          lowest = zombie.hp;
          target = zombie;
        }
      }
      if (target) {
        hitZombie(run, target, def.damage, 0, 0, 80, player, { canCrit: true });
        ring(run, target.x, target.y, "#f87171", 4, 26, 0.25, 3);
      }
    }
  };
  perform();
  if (player.stats.echo > 0 && nextRandom(run) < player.stats.echo) {
    ring(run, player.x, player.y, "#a3e635", 6, 34, 0.3, 2);
    perform();
  }
  pushEvent(run, "hit");
  return true;
}

function updatePlayers(run: RunState, dt: number): void {
  for (const player of run.players) {
    if (!player.alive) continue;
    player.cd = Math.max(0, player.cd - dt);
    player.dashCd = Math.max(0, player.dashCd - dt);
    player.inv = Math.max(0, player.inv - dt);
    player.swingT = Math.max(0, player.swingT - dt);
    player.coffee = Math.max(0, player.coffee - dt);
    for (const id of Object.keys(player.abilityCd) as AbilityId[]) {
      player.abilityCd[id] = Math.max(0, (player.abilityCd[id] ?? 0) - dt);
    }
    if (player.input.cast !== null) {
      castAbility(run, player, player.input.cast);
      player.input.cast = null;
    }
    if (player.rageT > 0) {
      player.rageT -= dt;
      if (player.rageT <= 0) player.rage = 0;
    }
    if (player.comboT > 0) {
      player.comboT -= dt;
      if (player.comboT <= 0) player.combo = 0;
    }
    if (player.soulT > 0) {
      player.soulT -= dt;
      if (player.soulT <= 0) player.soul = 0;
    }
    player.furyT = Math.max(0, player.furyT - dt);
    player.cloakT = Math.max(0, player.cloakT - dt);
    player.counterT = Math.max(0, player.counterT - dt);
    if (player.orbitT > 0) {
      player.orbitT -= dt;
      if (player.orbitT <= 0) player.orbitBonus = 0;
    }
    if (player.stats.chaos > 0) {
      player.chaosT -= dt;
      if (player.chaosT <= 0) {
        player.chaosT = 6;
        const roll = nextRandom(run);
        if (roll < 0.3) {
          player.hp = Math.min(player.maxHp, player.hp + 8);
          pop(run, player.x, player.y - 24, "CHAOS +8 HP", "#a3e635", 10);
        } else if (roll < 0.6) {
          player.rage = Math.min(5, player.rage + 2);
          player.rageT = 3;
          pop(run, player.x, player.y - 24, "CHAOS RAGE", "#f97316", 10);
        } else if (roll < 0.8) {
          player.coffee = Math.max(player.coffee, 2);
          pop(run, player.x, player.y - 24, "CHAOS SPEED", "#38bdf8", 10);
        } else {
          player.hp = Math.max(1, player.hp - 4);
          pop(run, player.x, player.y - 24, "CHAOS -4", "#f87171", 10);
        }
      }
    }
    if (player.stats.companion > 0) {
      player.companionT -= dt;
      if (player.companionT <= 0) {
        player.companionT = 1.6;
        const target = nearestZombie(run, player.x, player.y, 220);
        if (target) {
          hitZombie(run, target, player.stats.companion, 0, 0, 30, player, {
            canCrit: false,
            proc: false,
          });
          ring(run, target.x, target.y, "#a5b4fc", 2, 18, 0.25, 2);
        }
      }
    }
    if (player.stats.regen > 0 && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + player.stats.regen * dt);
    }
    if (run.freezeP > 0) continue;
    const input = player.input;
    let mx = clamp(input.mx, -1, 1);
    let my = clamp(input.my, -1, 1);
    const ml = hyp(mx, my);
    if (ml > 1) {
      mx /= ml;
      my /= ml;
    }
    if (ml > 0.01) player.momentum = Math.min(3, player.momentum + dt);
    else player.momentum = 0;
    if (player.dashT > 0) {
      player.dashT -= dt;
      const ds = PLAYER_BASE.spd * player.stats.spdMul * 3.2 * dt;
      player.x += player.dashDx * ds;
      player.y += player.dashDy * ds;
      ring(run, player.x, player.y, PLAYER_PALETTES[player.color]?.body ?? "#3b82f6", 2, 10, 0.22, 1.5);
    } else if (ml > 0.01) {
      const momentumMul = 1 + Math.min(0.25, player.momentum * player.stats.momentum);
      const sp = PLAYER_BASE.spd * player.stats.spdMul * (player.coffee > 0 ? 1.35 : 1) * momentumMul;
      player.x += mx * sp * dt;
      player.y += my * sp * dt;
    }
    collideWorld(player, run.open);
    if (input.aimMode === "mouse" && input.aim !== null && Number.isFinite(input.aim)) {
      player.face = input.aim;
    } else if (ml > 0.01) {
      player.face = Math.atan2(my, mx);
    }
    if (input.atk && player.cd <= 0) doAttack(run, player);
  }
}

function updateSummons(run: RunState, dt: number): void {
  for (const player of run.players) {
    if (!player.alive) continue;
    for (let i = player.summons.length - 1; i >= 0; i -= 1) {
      const summon = player.summons[i];
      if (!summon) continue;
      summon.t -= dt;
      if (summon.t <= 0) {
        player.summons.splice(i, 1);
        continue;
      }
      summon.angle += dt * 1.4;
      summon.x = player.x + Math.cos(summon.angle) * 34;
      summon.y = player.y + Math.sin(summon.angle) * 24;
      summon.cd -= dt;
      if (summon.cd > 0) continue;
      const spec = (ABILITIES[summon.ability] as AbilityDef).summon;
      if (!spec) continue;

      if (spec.behavior === "heal") {
        if (player.hp < player.maxHp) {
          player.hp = Math.min(player.maxHp, player.hp + spec.damage);
          summon.cd = spec.rate;
          ring(run, player.x, player.y, spec.color, 2, 16, 0.2, 1.5);
        }
        continue;
      }

      const target = nearestZombie(run, summon.x, summon.y, spec.range);
      if (!target) continue;
      summon.cd = spec.rate;
      if (spec.behavior === "explode") {
        explode(run, summon.x, summon.y, spec.damage, 50, player);
        summon.t = 0;
      } else {
        hitZombie(run, target, spec.damage, 0, 0, 30, player, { canCrit: false, proc: false });
        if (spec.slow) {
          target.slowT = Math.max(target.slowT, 2);
          target.slowPct = Math.max(target.slowPct, spec.slow);
        }
        if (spec.burn) {
          target.burnT = Math.max(target.burnT, 2);
          target.burnDps = Math.max(target.burnDps, spec.burn);
        }
        ring(run, target.x, target.y, spec.color, 2, 14, 0.2, 1.5);
      }
    }
    player.summons = player.summons.filter((summon) => summon.t > 0);
  }
}

function updateZombies(run: RunState, dt: number): void {
  const frozen = run.freezeZ > 0 || run.cheats.freeze;
  // Stacked Time Warp slows every enemy movement, including lunges and charges.
  const auraSlow = run.players.reduce(
    (value, player) => (player.alive ? Math.min(value, player.stats.enemySpdMul) : value),
    1,
  );
  for (const zombie of run.zombies) {
    if (zombie.dead || frozen) continue;
    zombie.hitT = Math.max(0, zombie.hitT - dt);
    zombie.orbitCd -= dt;
    zombie.atkCd -= dt;
    zombie.stun -= dt;
    if (zombie.burnT > 0) {
      zombie.burnT -= dt;
      zombie.hp -= zombie.burnDps * dt;
      if (zombie.hp <= 0) {
        killZombie(run, zombie, playerById(run, zombie.lastHit));
        continue;
      }
    }
    if (zombie.poisonT > 0) {
      zombie.poisonT -= dt;
      zombie.hp -= zombie.poisonDps * dt;
      if (zombie.hp <= 0) {
        killZombie(run, zombie, playerById(run, zombie.lastHit));
        continue;
      }
    }
    if (zombie.slowT > 0) zombie.slowT -= dt;
    if (zombie.vulnT > 0) {
      zombie.vulnT -= dt;
      if (zombie.vulnT <= 0) zombie.vulnPct = 0;
    }
    if (Math.abs(zombie.kx) > 1 || Math.abs(zombie.ky) > 1) {
      zombie.x += zombie.kx * dt;
      zombie.y += zombie.ky * dt;
      const f = Math.exp(-dt * 9);
      zombie.kx *= f;
      zombie.ky *= f;
      collideWorld(zombie, run.open);
    }
    if (zombie.stun > 0) continue;
    const target = nearestAlivePlayer(run, zombie.x, zombie.y);
    if (!target) continue;
    const d = hyp(target.x - zombie.x, target.y - zombie.y);
    const slowMul = (zombie.slowT > 0 ? 1 - zombie.slowPct : 1) * auraSlow;
    if (zombie.st === "rise") {
      zombie.t += dt;
      if (zombie.t >= 0.5) {
        zombie.st = "chase";
        zombie.t = 0;
      }
    } else if (zombie.st === "chase") {
      if (zombie.type === "boss") {
        zombie.stompCd -= dt;
        zombie.chargeCd -= dt;
        zombie.summonCd -= dt;
        if (zombie.stompCd <= 0 && d < 170) {
          zombie.st = "stompTele";
          zombie.t = 0;
          zombie.stompCd = 8 + nextRandom(run) * 3;
          continue;
        }
        if (zombie.chargeCd <= 0 && d > 120) {
          zombie.st = "chargeTele";
          zombie.t = 0;
          zombie.dir = Math.atan2(target.y - zombie.y, target.x - zombie.x);
          zombie.chargeCd = 11 + nextRandom(run) * 4;
          continue;
        }
        if (zombie.summonCd <= 0 && run.zombies.length < 16) {
          zombie.summonCd = 9;
          spawnZombie(run, "walker", false, zombie.x - 30, zombie.y);
          spawnZombie(run, "walker", false, zombie.x + 30, zombie.y);
          ring(run, zombie.x, zombie.y, "#a78bfa", 10, 60, 0.5, 3);
          pushEvent(run, "boss");
        }
      }
      if (d < zombie.r + target.r + 13 && zombie.atkCd <= 0) {
        zombie.st = "windup";
        zombie.t = 0;
        zombie.dir = Math.atan2(target.y - zombie.y, target.x - zombie.x);
        continue;
      }
      const dir = steer(run, zombie, target);
      zombie.x += dir.x * zombie.spd * slowMul * dt;
      zombie.y += dir.y * zombie.spd * slowMul * dt;
      zombie.dir = Math.atan2(dir.y, dir.x);
      collideWorld(zombie, run.open);
      for (const player of run.players) {
        if (!player.alive) continue;
        const pd = hyp(zombie.x - player.x, zombie.y - player.y);
        const min = zombie.r + player.r;
        if (pd < min && pd > 0.01) {
          zombie.x = player.x + ((zombie.x - player.x) / pd) * min;
          zombie.y = player.y + ((zombie.y - player.y) / pd) * min;
          collideWorld(zombie, run.open);
        }
      }
    } else if (zombie.st === "windup") {
      zombie.t += dt;
      if (zombie.t >= ZTYPES[zombie.type].windup) {
        zombie.st = "strike";
        zombie.t = 0;
        zombie.didHit = false;
      }
    } else if (zombie.st === "strike") {
      zombie.t += dt;
      const ls = (zombie.type === "boss" ? 340 : 280) * dt * auraSlow;
      zombie.x += Math.cos(zombie.dir) * ls;
      zombie.y += Math.sin(zombie.dir) * ls;
      collideWorld(zombie, run.open);
      if (!zombie.didHit && zombie.t >= 0.05) {
        for (const player of run.players) {
          if (!player.alive) continue;
          if (hyp(player.x - zombie.x, player.y - zombie.y) < zombie.r + player.r + 7) {
            damagePlayer(run, player, zombie.dmg, zombie.x, zombie.y, 26);
            if (player.stats.thorns > 0 && !zombie.dead) {
              const td = hyp(zombie.x - player.x, zombie.y - player.y) || 1;
              hitZombie(run, zombie, player.stats.thorns, (zombie.x - player.x) / td, (zombie.y - player.y) / td, 80, player, {
                canCrit: false,
                proc: false,
              });
            }
          }
        }
        zombie.didHit = true;
      }
      if (zombie.t >= 0.14) {
        zombie.st = "recover";
        zombie.t = 0;
        zombie.atkCd = 0.9;
      }
    } else if (zombie.st === "recover") {
      zombie.t += dt;
      if (zombie.t >= 0.55) {
        zombie.st = "chase";
        zombie.t = 0;
      }
    } else if (zombie.st === "stompTele") {
      zombie.t += dt;
      if (zombie.t >= 0.8) {
        for (const player of run.players) {
          if (player.alive && hyp(player.x - zombie.x, player.y - zombie.y) < 95 + player.r) {
            damagePlayer(run, player, 25, zombie.x, zombie.y, 70);
          }
        }
        ring(run, zombie.x, zombie.y, "#ef4444", 20, 95, 0.35, 5, true);
        run.shake = 0.4;
        pushEvent(run, "boss");
        zombie.st = "recover";
        zombie.t = 0;
      }
    } else if (zombie.st === "chargeTele") {
      zombie.t += dt;
      if (zombie.t >= 0.6) {
        zombie.st = "charge";
        zombie.t = 0;
        zombie.chargeHit = false;
      }
    } else if (zombie.st === "charge") {
      zombie.t += dt;
      const ox = zombie.x;
      const oy = zombie.y;
      zombie.x += Math.cos(zombie.dir) * 330 * dt * auraSlow;
      zombie.y += Math.sin(zombie.dir) * 330 * dt * auraSlow;
      collideWorld(zombie, run.open);
      if (!zombie.chargeHit) {
        for (const player of run.players) {
          if (player.alive && hyp(player.x - zombie.x, player.y - zombie.y) < zombie.r + player.r + 4) {
            damagePlayer(run, player, 20, zombie.x, zombie.y, 50);
            zombie.chargeHit = true;
          }
        }
      }
      if (zombie.t >= 0.55 || hyp(zombie.x - ox, zombie.y - oy) < 330 * dt * 0.3) {
        zombie.st = "recover";
        zombie.t = 0;
        run.shake = Math.max(run.shake, 0.15);
      }
    }
  }
  /* separation so zombies do not stack */
  for (let i = 0; i < run.zombies.length; i += 1) {
    const a = run.zombies[i];
    if (!a || a.dead) continue;
    for (let j = i + 1; j < run.zombies.length; j += 1) {
      const b = run.zombies[j];
      if (!b || b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.01 && d2 < min * min) {
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        collideWorld(a, run.open);
        collideWorld(b, run.open);
      }
    }
  }
}

function updateOrbits(run: RunState): void {
  for (const player of run.players) {
    if (!player.alive) continue;
    const n = player.stats.orbits + (player.orbitT > 0 ? player.orbitBonus : 0);
    if (n <= 0) continue;
    for (let i = 0; i < n; i += 1) {
      const a = run.time * 3.2 + (i * TAU) / n;
      const bx = player.x + Math.cos(a) * 34;
      const by = player.y + Math.sin(a) * 34;
      for (const zombie of run.zombies) {
        if (zombie.dead || zombie.orbitCd > 0) continue;
        if (hyp(zombie.x - bx, zombie.y - by) < zombie.r + 8) {
          zombie.orbitCd = 0.4;
          const d = hyp(zombie.x - player.x, zombie.y - player.y) || 1;
          hitZombie(run, zombie, 10, (zombie.x - player.x) / d, (zombie.y - player.y) / d, 90, player, {
            canCrit: false,
            proc: false,
          });
        }
      }
    }
  }
}

function updateShots(run: RunState, dt: number): void {
  const spawned: ShotState[] = [];
  for (const shot of run.shots) {
    if (shot.dead) continue;
    shot.life -= dt;
    if (shot.life <= 0) {
      shot.dead = true;
      continue;
    }

    // Homing missiles track the nearest enemy; boomerangs curve home late.
    if (shot.homing > 0 || shot.boomerang > 0) {
      const owner = shot.boomerang > 0 ? playerById(run, shot.boomerang) : null;
      const returning = shot.boomerang > 0 && shot.life < 1.05;
      const target = returning ? owner : nearestZombie(run, shot.x, shot.y, 320);
      if (target) {
        const desired = Math.atan2(target.y - shot.y, target.x - shot.x);
        const current = Math.atan2(shot.vy, shot.vx);
        let diff = desired - current;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        const turn = clamp(diff, -dt * 6, dt * 6);
        const speed = hyp(shot.vx, shot.vy) || 1;
        shot.vx = Math.cos(current + turn) * speed;
        shot.vy = Math.sin(current + turn) * speed;
      }
      if (returning && owner && hyp(owner.x - shot.x, owner.y - shot.y) < 20) {
        shot.dead = true;
        continue;
      }
    }

    for (let step = 0; step < 2 && !shot.dead; step += 1) {
      shot.x += (shot.vx * dt) / 2;
      shot.y += (shot.vy * dt) / 2;
      if (shot.x < 4 || shot.x > W - 4 || shot.y < 4 || shot.y > H - 4) {
        shot.dead = true;
        break;
      }
      const c = clamp(Math.floor(shot.x / CELL), 0, COLS - 1);
      const r = clamp(Math.floor(shot.y / CELL), 0, ROWS - 1);
      if (!run.open[r * COLS + c]) {
        shot.dead = true;
        ring(run, shot.x, shot.y, "#d6d3d1", 1, 6, 0.15, 1.5);
        if (shot.explode > 0) explode(run, shot.x, shot.y, shot.explode, 46, playerById(run, shot.owner));
        break;
      }
      for (const zombie of run.zombies) {
        if (zombie.dead || shot.hits.includes(zombie.id)) continue;
        if (hyp(zombie.x - shot.x, zombie.y - shot.y) < zombie.r + 4) {
          shot.hits.push(zombie.id);
          const vd = hyp(shot.vx, shot.vy) || 1;
          hitZombie(run, zombie, shot.dmg, shot.vx / vd, shot.vy / vd, shot.kb, playerById(run, shot.owner), {
            canCrit: true,
          });
          if (shot.explode > 0) {
            explode(run, zombie.x, zombie.y, shot.explode, 46, playerById(run, shot.owner));
            shot.dead = true;
            break;
          }
          if (shot.bounce > 0) {
            shot.bounce -= 1;
            let next: ZombieState | null = null;
            let best = 260;
            for (const other of run.zombies) {
              if (other.dead || other === zombie || shot.hits.includes(other.id)) continue;
              const d = hyp(other.x - shot.x, other.y - shot.y);
              if (d < best) {
                best = d;
                next = other;
              }
            }
            if (next) {
              const angle = Math.atan2(next.y - shot.y, next.x - shot.x);
              const speed = hyp(shot.vx, shot.vy) || 1;
              shot.vx = Math.cos(angle) * speed;
              shot.vy = Math.sin(angle) * speed;
              shot.life = Math.max(shot.life, 0.45);
            } else {
              shot.dead = true;
            }
          } else if (shot.split > 0) {
            const speed = hyp(shot.vx, shot.vy) || 1;
            const heading = Math.atan2(shot.vy, shot.vx);
            for (let i = 0; i < 3; i += 1) {
              const angle = heading + (i - 1) * 0.5;
              spawned.push({
                ...shot,
                id: run.nextId++,
                x: shot.x,
                y: shot.y,
                vx: Math.cos(angle) * speed * 0.8,
                vy: Math.sin(angle) * speed * 0.8,
                dmg: Math.max(1, Math.round(shot.dmg * 0.5)),
                hits: [],
                homing: 0,
                bounce: 0,
                split: 0,
                boomerang: 0,
                dead: false,
              });
            }
            shot.dead = true;
          } else if (shot.pierce > 0) {
            shot.pierce -= 1;
          } else {
            shot.dead = true;
          }
          break;
        }
      }
    }
  }
  if (spawned.length > 0) run.shots.push(...spawned);
  run.shots = run.shots.filter((shot) => !shot.dead);
}

function updateItems(run: RunState, dt: number): void {
  for (const item of run.items) {
    item.t += dt;
    if (item.t > 22) {
      item.dead = true;
      continue;
    }
    for (const player of run.players) {
      if (!player.alive) continue;
      const d = hyp(player.x - item.x, player.y - item.y);
      if (d < player.stats.pickup && d > player.r + 11) {
        const pull = 260 * dt * (1.3 - d / player.stats.pickup);
        item.x += ((player.x - item.x) / d) * pull;
        item.y += ((player.y - item.y) / d) * pull;
      }
      if (d < player.r + 11) {
        pickupItem(run, player, item);
        item.dead = true;
        break;
      }
    }
  }
  run.items = run.items.filter((item) => !item.dead);
}

/* ------------------------------- draft flow ------------------------------ */

function applySkill(run: RunState, player: PlayerState, id: SkillId): void {
  const def = SKILL_BY_ID[id];
  const current = player.skills[id] ?? 0;
  if (!skillAvailable(def, current)) return;
  const beforeMaxHp = player.maxHp;
  player.skills[id] = current + 1;
  player.stats = computeStats(player.skills);
  player.maxHp = player.stats.maxHp;
  if (player.maxHp > beforeMaxHp) {
    player.hp = Math.min(player.maxHp, player.hp + (player.maxHp - beforeMaxHp));
  } else {
    player.hp = Math.min(player.hp, player.maxHp);
  }
  if (def.grantsShield) player.shield = Math.min(3, player.shield + def.grantsShield);
  if (def.mods?.chaos) player.chaosT = 6;
  if (def.ability && !player.abilities.includes(def.ability) && player.abilities.length < 3) {
    player.abilities.push(def.ability);
  }
  pop(run, player.x, player.y - 26, def.name, RARITY[def.rarity].pop, 10);
}

export function openDraft(run: RunState, nextAction: DraftNextAction): void {
  run.phase = "draft";
  run.draft = {
    options: pickDraft(
      () => nextRandom(run),
      // Shared draft: offer a unique upgrade while any seat can still take it.
      (skill) =>
        run.players.some(
          (player) =>
            skillAvailable(skill, player.skills[skill.id as SkillId] ?? 0) &&
            (!skill.ability || player.abilities.length < 3),
        ),
    ),
    picks: {},
    timer: 25,
    nextAction,
  };
  pushEvent(run, "wave");
}

/** Applies every seat's pick, then starts the next wave or requests the next level. */
export function completeDraft(run: RunState): void {
  const draft = run.draft;
  if (!draft) return;
  for (const player of run.players) {
    const id = draft.picks[player.owner];
    if (!id) continue;
    applySkill(run, player, id);
  }
  const action = draft.nextAction;
  run.draft = null;
  if (action.type === "nextLevel") {
    run.pendingLevel = action.levelNum;
    run.phase = "fight";
  } else {
    beginWave(run, run.waveIndex + 1);
  }
}

/** Picks one drafted skill (used by the UI). */
export function pickDraftOption(run: RunState, id: SkillId): boolean {
  if (run.phase !== "draft" || !run.draft) return false;
  const player = run.players[0];
  if (!player) return false;
  if (!run.draft.options.includes(id) || run.draft.picks[player.owner] !== undefined) return false;
  run.draft.picks[player.owner] = id;
  completeDraft(run);
  return true;
}

export function endRun(run: RunState, win: boolean, reason: string): void {
  run.phase = "over";
  const skills = run.players.reduce(
    (sum, player) => sum + Object.values(player.skills).reduce((a, b) => a + (b ?? 0), 0),
    0,
  );
  run.over = {
    win,
    reason,
    score: run.score,
    kills: run.kills,
    levelNum: run.levelNum,
    skills,
    cheated: run.cheated,
  };
  run.banner = null;
  pushEvent(run, win ? "win" : "lose");
}

/* ------------------------------- main step ------------------------------- */

/** Advances the run one tick. Mutates `run` (plain data) for cheap 60 Hz steps. */
export function stepRun(run: RunState, dtReal: number, input: InputState = NO_INPUT): void {
  if (run.phase === "over") return;
  const dt = clamp(dtReal, 0, 0.05) * (run.cheats.slowmo ? 0.5 : 1);
  if (dt <= 0) return;
  run.time += dt;
  if (run.shake > 0) run.shake = Math.max(0, run.shake - dt);
  if (run.banner) {
    run.banner.t -= dt;
    if (run.banner.t <= 0) run.banner = null;
  }
  ageFx(run, dt);
  if (run.phase === "draft") {
    if (run.draft) {
      run.draft.timer -= dt;
      if (run.draft.timer <= 0) {
        for (const player of run.players) {
          if (run.draft.picks[player.owner] === undefined) {
            const options = run.draft.options;
            run.draft.picks[player.owner] = options[Math.floor(nextRandom(run) * options.length)] ?? "power";
          }
        }
        completeDraft(run);
      }
    }
    return;
  }
  if (run.phase !== "fight" || run.pendingLevel !== null) return;
  const me = run.players[0];
  if (me) me.input = input;
  run.waveT += dt;
  run.freezeP = Math.max(0, run.freezeP - dt);
  run.freezeZ = Math.max(0, run.freezeZ - dt);
  while (run.spawnQueue.length && (run.spawnQueue[0]?.at ?? 0) <= run.waveT) {
    const spawn = run.spawnQueue.shift();
    if (spawn) spawnZombie(run, spawn.type, spawn.elite);
  }
  run.fieldT -= dt;
  if (run.fieldT <= 0) {
    buildField(run);
    run.fieldT = 0.3;
  }
  updatePlayers(run, dt);
  updateSummons(run, dt);
  updateZombies(run, dt);
  if (run.phase !== "fight") return;
  updateOrbits(run);
  updateShots(run, dt);
  updateItems(run, dt);
  run.zombies = run.zombies.filter((zombie) => !zombie.dead);
  if (!run.zombies.length && !run.spawnQueue.length) {
    run.score += 100;
    const lastWave = run.waveIndex >= run.levelDef.waves.length - 1;
    if (!lastWave) {
      openDraft(run, { type: "nextWave" });
    } else {
      run.clearedLevel = run.levelNum;
      openDraft(run, { type: "nextLevel", levelNum: run.levelNum + 1 });
    }
  }
}

/* --------------------------------- cheats -------------------------------- */

export type CheatKey = keyof CheatFlags;
export type CheatAction = "heal" | "score" | "skip" | "boss" | "weapon" | "skill" | "reroll";

export function markCheated(run: RunState): void {
  if (!run.cheated) {
    run.cheated = true;
    pushEvent(run, "click");
  }
}

export function toggleCheat(run: RunState, key: CheatKey): boolean {
  if (run.phase === "over") return run.cheats[key];
  run.cheats[key] = !run.cheats[key];
  if (run.cheats[key]) markCheated(run);
  return run.cheats[key];
}

/**
 * Applies one cheat action. Returns true when the action ran; the scene keeps
 * the "level jump" navigation cheat separate because it starts a new run.
 */
export function cheatAction(run: RunState, action: CheatAction): boolean {
  if (run.phase === "over") return false;
  markCheated(run);
  const me = run.players[0] ?? null;
  if (action === "heal") {
    for (const player of run.players) if (player.alive) player.hp = player.maxHp;
    return true;
  }
  if (action === "score") {
    run.score += 500;
    return true;
  }
  if (action === "skip") {
    if (run.phase !== "fight") return false;
    run.spawnQueue.length = 0;
    for (const zombie of run.zombies.slice()) killZombie(run, zombie, me);
    return true;
  }
  if (action === "boss") {
    if (run.phase !== "fight") return false;
    if (run.bossId !== null) return false;
    spawnZombie(run, "boss", false);
    return true;
  }
  if (action === "weapon") {
    if (!me) return false;
    const index = (WEAPON_KEYS.indexOf(me.weapon) + 1) % WEAPON_KEYS.length;
    me.weapon = WEAPON_KEYS[index] ?? "bat";
    me.ammo = WEAPONS[me.weapon].ammo;
    return true;
  }
  if (action === "skill") {
    if (!me) return false;
    const skill = ALL_SKILLS[Math.floor(nextRandom(run) * ALL_SKILLS.length)] ?? ALL_SKILLS[0]!;
    applySkill(run, me, skill.id as SkillId);
    return true;
  }
  if (action === "reroll") {
    const arena = generateLevel(Math.floor(nextRandom(run) * 0xffffffff) >>> 0);
    run.open = arena.open;
    run.blocked = arena.blocked;
    run.field = [];
    run.fieldT = 0;
    for (const player of run.players) collideWorld(player, run.open);
    for (const zombie of run.zombies) collideWorld(zombie, run.open);
    return true;
  }
  return false;
}

/* ---------------------------------- hint --------------------------------- */

/** Contextual hint for the current run (shown by the Hint control). */
export function hintLine(run: RunState): string {
  if (run.phase === "over") {
    return run.over?.win ? "Run complete. Start the next one." : "You fell. Restart and try a different draft.";
  }
  if (run.phase === "draft" && run.draft) {
    const me = run.players[0];
    if (me && me.hp < me.maxHp * 0.45) return "Low HP: grab Vitality or Adrenaline from the draft.";
    if (me && (me.skills.power ?? 0) === 0) return "Brutal Swings stacks damage - a safe first pick.";
    return "Stack one skill line: burn + frost + corpse bombs clear waves fastest.";
  }
  const me = run.players[0];
  if (!me) return "";
  const boss = run.bossId !== null ? run.zombies.find((zombie) => zombie.id === run.bossId) : null;
  if (boss) return "Boss: sidestep the stomp ring and dash out of the charge lane.";
  if (me.hp <= me.maxHp * 0.3) return "Critical HP: kite the horde, grab a medkit, or dash to safety.";
  if (run.zombies.some((zombie) => zombie.st === "windup")) return "A zombie is winding up - step back or dash before it strikes.";
  if (!run.zombies.length && run.spawnQueue.length) return "Wave incoming: keep moving and hold attack to auto-aim.";
  if (run.items.length) return "Loot on the floor: walk over weapons and medkits to pick them up.";
  return "Clear the wave, then draft a skill. Every skill stacks.";
}
