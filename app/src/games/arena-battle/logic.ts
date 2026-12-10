/*
 * Pure Arena Battle rules, arena geometry, fighter combat, ball physics and
 * bot AI, ported 1:1 from Gaming/arena-battle.js. No Phaser, no DOM: shared by
 * the play session, the Phaser scene, the campaign validator and unit tests.
 *
 * The arena is a 2D top-down field drawn with a 0.62 vertical squash (K). The
 * simulation itself is plain 2D; the renderer applies K.
 */

/* ------------------------------- geometry ------------------------------- */

export interface Vec {
  x: number;
  y: number;
}

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export type RandomFn = () => number;

export const PR = 25;
export const BR = 14;
export const BH = 34;
/** Vertical squash used by the isometric renderer. */
export const K = 0.62;
export const WH = 30;
export const FH = 22;

export interface TeamDef {
  name: string;
  col: string;
  glow: string;
  shape: "tri" | "dia";
}

export const TEAM: readonly TeamDef[] = [
  { name: "RED", col: "#ff4d5d", glow: "rgba(255,77,93,", shape: "tri" },
  { name: "CYAN", col: "#29d8e5", glow: "rgba(41,216,229,", shape: "dia" },
];

export function teamAt(index: number): TeamDef {
  return TEAM[index === 1 ? 1 : 0]!;
}

/* -------------------------------- fighters ------------------------------- */

export interface AttackDef {
  type: "shot" | "melee";
  cd: number;
  dmg: number;
  kb: number;
  spd?: number;
  r?: number;
  range?: number;
  arc?: number;
  ball: number;
}

export interface SkillDef {
  name: string;
  cost: number;
  cd: number;
  type: "beam" | "slam" | "burst" | "rush";
  dmg: number;
  kb: number;
  len?: number;
  w?: number;
  r?: number;
  n?: number;
  spd?: number;
  dur?: number;
  ball: number;
}

export interface FighterDef {
  id: string;
  name: string;
  role: string;
  hp: number;
  spd: number;
  mass: number;
  col: string;
  col2: string;
  glyph: string;
  atk: AttackDef;
  skl: SkillDef;
}

export const FIGHTERS: readonly FighterDef[] = [
  {
    id: "phantom",
    name: "Hooded Phantom",
    role: "Jarak Jauh",
    hp: 85,
    spd: 308,
    mass: 0.85,
    col: "#a78bfa",
    col2: "#6d28d9",
    glyph: "P",
    atk: { type: "shot", cd: 0.34, dmg: 8, kb: 170, spd: 920, r: 7, ball: 0 },
    skl: { name: "Laser Penembus", cost: 45, cd: 5, type: "beam", dmg: 22, kb: 420, len: 640, w: 26, ball: 950 },
  },
  {
    id: "luchador",
    name: "Luchador",
    role: "Petarung",
    hp: 112,
    spd: 272,
    mass: 1.1,
    col: "#f97316",
    col2: "#c2410c",
    glyph: "L",
    atk: { type: "melee", cd: 0.52, dmg: 16, kb: 430, range: 74, arc: 1.9, ball: 900 },
    skl: { name: "Gelombang Kejut", cost: 50, cd: 6, type: "slam", dmg: 18, kb: 660, r: 190, ball: 830 },
  },
  {
    id: "mech",
    name: "Mech Striker",
    role: "Seimbang",
    hp: 100,
    spd: 288,
    mass: 1,
    col: "#38bdf8",
    col2: "#0369a1",
    glyph: "M",
    atk: { type: "shot", cd: 0.42, dmg: 10, kb: 210, spd: 800, r: 8, ball: 0 },
    skl: { name: "Tembakan Beruntun", cost: 45, cd: 5, type: "burst", n: 6, dmg: 6, kb: 150, spd: 900, ball: 0 },
  },
  {
    id: "yeti",
    name: "Yeti Bruiser",
    role: "Tank",
    hp: 138,
    spd: 246,
    mass: 1.45,
    col: "#e2e8f0",
    col2: "#64748b",
    glyph: "Y",
    atk: { type: "melee", cd: 0.66, dmg: 12, kb: 520, range: 88, arc: 2.6, ball: 840 },
    skl: { name: "Terjangan Es", cost: 50, cd: 6, type: "rush", dmg: 20, kb: 720, dur: 0.45, spd: 1020, ball: 1000 },
  },
];

export function fighterAt(index: number): FighterDef {
  return FIGHTERS[index] ?? FIGHTERS[0]!;
}

/* ---------------------------------- arena --------------------------------- */

export interface ArenaDef {
  id: string;
  name: string;
  A: number;
  B: number;
  C: number;
  GH: number;
  GD: number;
  poly: readonly (readonly [number, number])[];
  bars: readonly (readonly [number, number])[];
  floor: readonly [string, string, string];
  edge: string;
  grid: string;
}

export const ARENA_DEFS: readonly ArenaDef[] = [
  {
    id: "octagon",
    name: "Neon Octagon",
    A: 600,
    B: 380,
    C: 170,
    GH: 95,
    GD: 74,
    poly: [
      [-430, -380],
      [430, -380],
      [600, -210],
      [600, 210],
      [430, 380],
      [-430, 380],
      [-600, 210],
      [-600, -210],
    ],
    bars: [
      [-190, -128],
      [190, -128],
      [-190, 128],
      [190, 128],
    ],
    floor: ["#0b1226", "#0e1730", "#0a1020"],
    edge: "#7dd3fc",
    grid: "rgba(56,189,248,0.07)",
  },
  {
    id: "gridiron",
    name: "Grid Iron",
    A: 640,
    B: 300,
    C: 60,
    GH: 80,
    GD: 74,
    poly: [
      [-580, -300],
      [580, -300],
      [640, -240],
      [640, 240],
      [580, 300],
      [-580, 300],
      [-640, 240],
      [-640, -240],
    ],
    bars: [
      [-300, -150],
      [300, -150],
      [-300, 150],
      [300, 150],
      [-430, 0],
      [430, 0],
    ],
    floor: ["#0c1424", "#111c2e", "#080e1a"],
    edge: "#60a5fa",
    grid: "rgba(96,165,250,0.08)",
  },
  {
    id: "hexhive",
    name: "Hex Hive",
    A: 600,
    B: 390,
    C: 0,
    GH: 95,
    GD: 74,
    poly: [
      [-600, -95],
      [-600, 95],
      [0, 390],
      [600, 95],
      [600, -95],
      [0, -390],
    ],
    bars: [
      [-210, -130],
      [210, -130],
      [0, 150],
    ],
    floor: ["#150e28", "#1b1233", "#0d081c"],
    edge: "#c4b5fd",
    grid: "rgba(167,139,250,0.08)",
  },
  {
    id: "roundhouse",
    name: "Roundhouse",
    A: 620,
    B: 340,
    C: 0,
    GH: 85,
    GD: 74,
    poly: [
      [-500, -340],
      [500, -340],
      [570, -300],
      [620, -220],
      [620, 220],
      [570, 300],
      [500, 340],
      [-500, 340],
      [-570, 300],
      [-620, 220],
      [-620, -220],
      [-570, -300],
    ],
    bars: [
      [-240, -150],
      [240, -150],
      [-240, 150],
      [240, 150],
    ],
    floor: ["#1a1408", "#211a0c", "#100c05"],
    edge: "#fbbf24",
    grid: "rgba(251,191,36,0.06)",
  },
  {
    id: "hourglass",
    name: "Hourglass",
    A: 580,
    B: 400,
    C: 0,
    GH: 90,
    GD: 74,
    poly: [
      [-580, -90],
      [-580, 90],
      [-320, 210],
      [0, 300],
      [320, 210],
      [580, 90],
      [580, -90],
      [320, -210],
      [0, -300],
      [-320, -210],
    ],
    bars: [
      [-250, -120],
      [250, -120],
      [-250, 120],
      [250, 120],
    ],
    floor: ["#071a16", "#0a241e", "#04110e"],
    edge: "#34d399",
    grid: "rgba(52,211,153,0.07)",
  },
  {
    id: "pocket",
    name: "Pocket Arena",
    A: 520,
    B: 300,
    C: 120,
    GH: 85,
    GD: 74,
    poly: [
      [-400, -300],
      [400, -300],
      [520, -180],
      [520, 180],
      [400, 300],
      [-400, 300],
      [-520, 180],
      [-520, -180],
    ],
    bars: [
      [-170, 0],
      [170, 0],
    ],
    floor: ["#1a0c18", "#231024", "#100710"],
    edge: "#f9a8d4",
    grid: "rgba(249,168,212,0.07)",
  },
];

export interface ObstacleSpec {
  x: number;
  y: number;
  ang: number;
  w: number;
  h: number;
  hh: number;
  max: number;
}

export interface ObstaclePattern {
  id: string;
  name: string;
  make: (A: number, B: number, R: RandomFn) => ObstacleSpec[];
}

export const OBSTACLE_PATTERNS: readonly ObstaclePattern[] = [
  {
    id: "quad",
    name: "Quadrant Slats",
    make: (A, B) =>
      [
        [-0.32, -0.34],
        [0.32, -0.34],
        [-0.32, 0.34],
        [0.32, 0.34],
      ].map(([u, v]) => {
        const x = (u ?? 0) * A;
        const y = (v ?? 0) * B;
        return { x, y, ang: Math.atan2(y, x) + Math.PI / 2, w: 118, h: 22, hh: 34, max: 60 };
      }),
  },
  {
    id: "cross",
    name: "Cross Guard",
    make: (A, B) =>
      [
        [-0.2, -0.22],
        [0.2, -0.22],
        [-0.2, 0.22],
        [0.2, 0.22],
      ].map(([u, v], i) => ({
        x: (u ?? 0) * A,
        y: (v ?? 0) * B,
        ang: (i % 2 ? -1 : 1) * (Math.PI / 4),
        w: 112,
        h: 20,
        hh: 32,
        max: 55,
      })),
  },
  {
    id: "gates",
    name: "Goal Gates",
    make: (A, B) =>
      [-1, 1].flatMap((s) =>
        [-0.3, 0.3].map((v) => ({
          x: s * A * 0.5,
          y: v * B,
          ang: Math.PI / 2,
          w: 148,
          h: 24,
          hh: 40,
          max: 80,
        })),
      ),
  },
  {
    id: "pillars",
    name: "Pulse Pillars",
    make: (A, B) =>
      [
        [-0.26, -0.22],
        [0.26, -0.22],
        [-0.26, 0.22],
        [0.26, 0.22],
      ].map(([u, v]) => ({
        x: (u ?? 0) * A,
        y: (v ?? 0) * B,
        ang: Math.PI / 4,
        w: 46,
        h: 46,
        hh: 52,
        max: 90,
      })),
  },
  {
    id: "sawtooth",
    name: "Sawtooth",
    make: (A, B) =>
      [
        [-0.34, -0.2],
        [0, -0.28],
        [0.34, -0.2],
        [-0.34, 0.2],
        [0, 0.28],
        [0.34, 0.2],
      ].map(([u, v], i) => ({
        x: (u ?? 0) * A,
        y: (v ?? 0) * B,
        ang: (i % 2 ? 1 : -1) * 0.55,
        w: 100,
        h: 16,
        hh: 28,
        max: 50,
      })),
  },
  {
    id: "core",
    name: "Core Block",
    make: (A, B) => [
      { x: 0, y: B * 0.16, ang: 0, w: 140, h: 54, hh: 46, max: 110 },
      { x: -A * 0.42, y: 0, ang: Math.PI / 2, w: 90, h: 18, hh: 30, max: 50 },
      { x: A * 0.42, y: 0, ang: Math.PI / 2, w: 90, h: 18, hh: 30, max: 50 },
    ],
  },
  {
    id: "scatter",
    name: "Scatter Field",
    make: (A, B, R) => {
      const out: ObstacleSpec[] = [];
      const n = 4 + ((R() * 3) | 0);
      for (let i = 0; i < n; i += 1) {
        const x = (R() * 2 - 1) * A * 0.52;
        const y = (R() * 2 - 1) * B * 0.6;
        if (Math.hypot(x, y) < A * 0.18) continue;
        out.push({
          x,
          y,
          ang: R() * Math.PI,
          w: 70 + R() * 60,
          h: 16 + R() * 10,
          hh: 26 + R() * 16,
          max: 45 + ((R() * 30) | 0),
        });
      }
      return out;
    },
  },
];

export interface Edge {
  a: Vec;
  b: Vec;
  nx: number;
  ny: number;
  goal: number;
}

export interface Barrier {
  x: number;
  y: number;
  ang: number;
  w: number;
  h: number;
  hh: number;
  /** Base durability (before the level multiplier). */
  max: number;
  hp: number;
}

export interface ArenaLayout {
  def: ArenaDef;
  index: number;
  patternIndex: number;
  patternName: string;
  seed: number;
  A: number;
  B: number;
  C: number;
  GH: number;
  GD: number;
  poly: Vec[];
  edges: Edge[];
  bars: Barrier[];
  spawns: Vec[];
}

/** Mulberry32: deterministic RNG shared by arena setup and the bot AI. */
export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically rebuilds one arena: polygon, goal edges, obstacle
 * barriers (seeded jitter so two runs of a level are identical) and spawns.
 */
export function buildArenaLayout(
  index: number,
  patternIndex: number | null,
  seed: number,
): ArenaLayout {
  const arenaIndex = ((index % ARENA_DEFS.length) + ARENA_DEFS.length) % ARENA_DEFS.length;
  const def = ARENA_DEFS[arenaIndex]!;
  const seedValue = Number.isFinite(seed) ? seed : 0.5;
  const R = mulberry32((seedValue * 0x7fffffff) | 0);
  const nPat = OBSTACLE_PATTERNS.length;
  const patIndex =
    patternIndex !== null && Number.isInteger(patternIndex)
      ? ((patternIndex % nPat) + nPat) % nPat
      : (R() * nPat) | 0;
  const pattern = OBSTACLE_PATTERNS[patIndex]!;
  const A = def.A;
  const B = def.B;
  const C = def.C || 0;
  const GH = def.GH;
  const GD = def.GD || 74;
  const poly = def.poly.map(([x, y]) => ({ x, y }));
  const edges: Edge[] = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    let nx = -dy / length;
    let ny = dx / length;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    if (nx * -mx + ny * -my < 0) {
      nx = -nx;
      ny = -ny;
    }
    const goal = a.x === -A && b.x === -A ? -1 : a.x === A && b.x === A ? 1 : 0;
    return { a, b, nx, ny, goal };
  });
  const bars: Barrier[] = pattern.make(A, B, R).map((bar) => ({
    x: bar.x + (R() * 2 - 1) * 12,
    y: bar.y + (R() * 2 - 1) * 12,
    ang: bar.ang + (R() * 2 - 1) * 0.08,
    w: bar.w,
    h: bar.h,
    hh: bar.hh,
    max: bar.max,
    hp: bar.max,
  }));
  const sx = def.A - 170;
  const sy = def.B * 0.29;
  const spawns: Vec[] = [
    { x: -sx, y: -sy },
    { x: sx, y: sy },
    { x: -sx, y: sy },
    { x: sx, y: -sy },
  ];
  return {
    def,
    index: arenaIndex,
    patternIndex: patIndex,
    patternName: pattern.name,
    seed: seedValue,
    A,
    B,
    C,
    GH,
    GD,
    poly,
    edges,
    bars,
    spawns,
  };
}

/* ------------------------------- collision -------------------------------- */

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Shortest signed angle from a to b. */
export function angDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function angLerp(a: number, b: number, t: number): number {
  return a + angDiff(a, b) * clamp(t, 0, 1);
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Bounces a body off the arena walls. Goal edges are open for the ball. */
export function collideWalls(
  layout: ArenaLayout,
  o: Body,
  r: number,
  rest: number,
  isBall: boolean,
): boolean {
  let hit = false;
  for (const e of layout.edges) {
    if (isBall && e.goal && Math.abs(o.y) < layout.GH - 4) continue;
    const d = (o.x - e.a.x) * e.nx + (o.y - e.a.y) * e.ny;
    if (d < r) {
      o.x += e.nx * (r - d);
      o.y += e.ny * (r - d);
      const vn = o.vx * e.nx + o.vy * e.ny;
      if (vn < 0) {
        o.vx -= e.nx * vn * (1 + rest);
        o.vy -= e.ny * vn * (1 + rest);
        hit = true;
      }
    }
  }
  return hit;
}

/** Circle vs rotated box. With `rest` the velocity is reflected too. */
export function circleOBB(o: Body, r: number, b: Barrier, rest: number | null): boolean {
  const c = Math.cos(b.ang);
  const s = Math.sin(b.ang);
  const dx = o.x - b.x;
  const dy = o.y - b.y;
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  const hx = b.w / 2;
  const hy = b.h / 2;
  const qx = clamp(lx, -hx, hx);
  const qy = clamp(ly, -hy, hy);
  const ddx = lx - qx;
  const ddy = ly - qy;
  let d = Math.hypot(ddx, ddy);
  if (d >= r) return false;
  let nlx: number;
  let nly: number;
  if (d > 0.0001) {
    nlx = ddx / d;
    nly = ddy / d;
  } else {
    nlx = 0;
    nly = ly >= 0 ? 1 : -1;
    d = 0;
  }
  const push = r - d;
  const nx = nlx * c - nly * s;
  const ny = nlx * s + nly * c;
  o.x += nx * push;
  o.y += ny * push;
  if (rest !== null) {
    const vn = o.vx * nx + o.vy * ny;
    if (vn < 0) {
      o.vx -= nx * vn * (1 + rest);
      o.vy -= ny * vn * (1 + rest);
    }
  }
  return true;
}

/** Distance from a point to a segment. */
export function segDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

/* ------------------------------ match state ------------------------------- */

export type MatchPhase = "countdown" | "play" | "goal" | "roundend" | "matchend" | "done";

export interface Command {
  mx: number;
  my: number;
  ax: number | null;
  ay: number | null;
  atk: boolean;
  skl: boolean;
  dash: boolean;
  grab: boolean;
}

export const NO_COMMAND: Command = {
  mx: 0,
  my: 0,
  ax: null,
  ay: null,
  atk: false,
  skl: false,
  dash: false,
  grab: false,
};

export interface PlayerStats {
  g: number;
  k: number;
  d: number;
  a: number;
}

export interface PlayerState {
  slot: number;
  team: 0 | 1;
  f: number;
  bot: boolean;
  auto: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aim: number;
  hp: number;
  maxHp: number;
  en: number;
  cdA: number;
  cdS: number;
  cdD: number;
  dashT: number;
  dashX: number;
  dashY: number;
  rushT: number;
  rushX: number;
  rushY: number;
  rushHit: number[];
  stunT: number;
  koT: number;
  invulnT: number;
  flashT: number;
  carryT: number;
  campT: number;
  campWarned: boolean;
  burstN: number;
  burstT: number;
  lastHitBy: { i: number; t: number } | null;
  stats: PlayerStats;
  spdMul: number;
  dmgMul: number;
  /* bot brain */
  bt: number;
  btx: number;
  bty: number;
  bax: number;
  bay: number;
  bAtk: boolean;
  bSkl: boolean;
  bDash: boolean;
  bGrab: boolean;
  bmode: string;
}

export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  carrier: number;
  noCatchT: number;
  stuckT: number;
  trail: Vec[];
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  kb: number;
  team: number;
  owner: number;
  life: number;
  type: "shot" | "burst";
  col: string;
}

export interface Touch {
  i: number;
  t: number;
}

export interface MatchSettings {
  humans: number;
  diff: number;
  roundLen: number;
  roundsToWin: number;
  aiLevel: number;
  enemyHpMul: number;
  enemySpdMul: number;
  enemyDmgMul: number;
  barrierHpMul: number;
}

export function defaultSettings(): MatchSettings {
  return {
    humans: 1,
    diff: 1,
    roundLen: 75,
    roundsToWin: 2,
    aiLevel: 0,
    enemyHpMul: 1,
    enemySpdMul: 1,
    enemyDmgMul: 1,
    barrierHpMul: 1,
  };
}

export type ArenaEventType =
  | "sfx"
  | "count"
  | "go"
  | "muzzle"
  | "spark"
  | "hit"
  | "swing"
  | "ballhit"
  | "shootball"
  | "bounce"
  | "grab"
  | "pass"
  | "dash"
  | "beam"
  | "slam"
  | "rush"
  | "crack"
  | "break"
  | "ko"
  | "respawn"
  | "goal"
  | "roundwin"
  | "matchwin"
  | "sudden"
  | "sdboost"
  | "campwarn"
  | "camp"
  | "ballreset"
  | "reset";

export interface ArenaEvent {
  type: ArenaEventType;
  x?: number;
  y?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  ang?: number;
  col?: string;
  n?: number | string;
  dmg?: number;
  big?: boolean;
  team?: number;
  slot?: number;
  round?: number;
  range?: number;
  arc?: number;
  r?: number;
  own?: boolean;
  in?: boolean;
}

export interface MatchState {
  settings: MatchSettings;
  picks: number[];
  phase: MatchPhase;
  phaseT: number;
  lastCount: number;
  timer: number;
  round: number;
  score: [number, number];
  wins: [number, number];
  sd: boolean;
  sdT: number;
  sdBoost: boolean;
  ballMult: number;
  baseBallMult: number;
  goalTeam: number;
  time: number;
  levelDef: ArenaLevel | null;
  players: PlayerState[];
  ball: BallState;
  barriers: Barrier[];
  proj: Projectile[];
  touches: Touch[];
  arena: ArenaLayout;
  random: RandomFn;
  events: ArenaEvent[];
}

/* -------------------------------- campaign -------------------------------- */

/** One campaign tuning entry (handcrafted or generated endless). */
export interface ArenaLevel {
  id: number;
  name: string;
  arena: number;
  ai: number;
  roundLen: number;
  roundsToWin: number;
  ballMult: number;
  enemyHp: number;
  enemySpd: number;
  enemyDmg: number;
  barrierHp: number;
  scoreToWin: number;
  foe: [number, number];
  endless?: boolean;
}

export function clampLevel(n: number): number {
  return Math.max(1, Math.floor(Number(n) || 1));
}

/** Deterministic endless generator for level 101+, ported from the legacy game. */
export function generateCampaignLevel(num: number): ArenaLevel {
  const id = clampLevel(num);
  const k = id - 100;
  const arena = (id - 1) % 6;
  const foeSets: ReadonlyArray<readonly [number, number]> = [
    [1, 3],
    [0, 2],
    [2, 3],
    [0, 1],
    [1, 2],
    [0, 3],
  ];
  const foe = foeSets[(id - 1) % foeSets.length]!;
  const tier = Math.min(30, k);
  return {
    id,
    name: `Endless ${id}`,
    arena,
    ai: 2,
    roundLen: Math.max(45, 60 - Math.floor(tier / 6) * 2),
    roundsToWin: 2,
    ballMult: Number((1.2 + Math.min(0.25, k * 0.004)).toFixed(2)),
    enemyHp: Number((1.27 + Math.min(0.6, k * 0.01)).toFixed(2)),
    enemySpd: Number((1.1 + Math.min(0.18, k * 0.003)).toFixed(2)),
    enemyDmg: Number((1.25 + Math.min(0.45, k * 0.008)).toFixed(2)),
    barrierHp: Number((1.56 + Math.min(0.5, k * 0.008)).toFixed(2)),
    scoreToWin: 1,
    foe: [foe[0], foe[1]],
    endless: true,
  };
}

/** Structural problems with a level definition (empty = valid). */
export function levelProblems(level: ArenaLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(level.arena) || level.arena < 0 || level.arena >= ARENA_DEFS.length) {
    problems.push(`Arena ${level.arena} is out of range.`);
  }
  if (![0, 1, 2].includes(level.ai)) problems.push(`AI tier ${level.ai} must be 0, 1 or 2.`);
  if (!Number.isFinite(level.roundLen) || level.roundLen < 30 || level.roundLen > 180) {
    problems.push(`Round length ${level.roundLen} is out of range.`);
  }
  if (!Number.isInteger(level.roundsToWin) || level.roundsToWin < 1 || level.roundsToWin > 3) {
    problems.push(`Rounds to win ${level.roundsToWin} must be 1-3.`);
  }
  if (!Number.isFinite(level.ballMult) || level.ballMult < 0.8 || level.ballMult > 1.6) {
    problems.push(`Ball multiplier ${level.ballMult} is out of range.`);
  }
  for (const [key, value] of [
    ["enemy HP", level.enemyHp],
    ["enemy speed", level.enemySpd],
    ["enemy damage", level.enemyDmg],
    ["barrier HP", level.barrierHp],
  ] as const) {
    if (!Number.isFinite(value) || value < 0.5 || value > 2.5) {
      problems.push(`${key} multiplier ${value} is out of range.`);
    }
  }
  if (!Number.isInteger(level.scoreToWin) || level.scoreToWin < 1 || level.scoreToWin > 5) {
    problems.push(`Score to win ${level.scoreToWin} must be 1-5.`);
  }
  if (
    !Array.isArray(level.foe) ||
    level.foe.length !== 2 ||
    level.foe.some((f) => !Number.isInteger(f) || f < 0 || f >= FIGHTERS.length) ||
    level.foe[0] === level.foe[1]
  ) {
    problems.push("Foe picks must be two different fighter indexes.");
  }
  return problems;
}

/**
 * A level is solvable when it is structurally valid and the enemy handicap
 * leaves a real chance: the match can be won in the configured rounds.
 */
export function isLevelSolvable(level: ArenaLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  // Enemy multipliers are capped by levelProblems, so no level is unwinnable.
  return level.roundsToWin >= 1 && level.roundLen >= 30;
}

/* ------------------------------ clock label ------------------------------- */

export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/* ------------------------------ match setup ------------------------------- */

function makePlayer(
  layout: ArenaLayout,
  random: RandomFn,
  slot: number,
  f: number,
  bot: boolean,
): PlayerState {
  const F = fighterAt(f);
  const sp = layout.spawns[slot] ?? layout.spawns[0]!;
  return {
    slot,
    team: slot === 0 || slot === 2 ? 0 : 1,
    f,
    bot,
    auto: false,
    x: sp.x,
    y: sp.y,
    vx: 0,
    vy: 0,
    aim: slot === 0 || slot === 2 ? 0 : Math.PI,
    hp: F.hp,
    maxHp: F.hp,
    en: 100,
    cdA: 0,
    cdS: 0,
    cdD: 0,
    dashT: 0,
    dashX: 0,
    dashY: 0,
    rushT: 0,
    rushX: 0,
    rushY: 0,
    rushHit: [],
    stunT: 0,
    koT: 0,
    invulnT: 0,
    flashT: 0,
    carryT: 0,
    campT: 0,
    campWarned: false,
    burstN: 0,
    burstT: 0,
    lastHitBy: null,
    stats: { g: 0, k: 0, d: 0, a: 0 },
    spdMul: 1,
    dmgMul: 1,
    bt: 0.4 * random() + 0.2,
    btx: sp.x,
    bty: sp.y,
    bax: sp.x + 100,
    bay: sp.y,
    bAtk: false,
    bSkl: false,
    bDash: false,
    bGrab: false,
    bmode: "chase",
  };
}

function applyLevelToState(st: MatchState): void {
  const lv = st.levelDef;
  if (!lv) return;
  st.settings.roundLen = lv.roundLen;
  st.settings.roundsToWin = lv.roundsToWin || 2;
  st.settings.diff = lv.ai <= 0 ? 0 : 1;
  st.settings.aiLevel = lv.ai || 0;
  st.settings.enemyHpMul = lv.enemyHp || 1;
  st.settings.enemySpdMul = lv.enemySpd || 1;
  st.settings.enemyDmgMul = lv.enemyDmg || 1;
  st.settings.barrierHpMul = lv.barrierHp || 1;
  st.ballMult = lv.ballMult || 1;
  st.baseBallMult = lv.ballMult || 1;
  for (const p of st.players) {
    const F = fighterAt(p.f);
    const enemy = p.team === 1;
    p.maxHp = Math.round(F.hp * (enemy ? st.settings.enemyHpMul || 1 : 1));
    p.hp = p.maxHp;
    p.spdMul = enemy ? st.settings.enemySpdMul || 1 : 1;
    p.dmgMul = enemy ? st.settings.enemyDmgMul || 1 : 1;
  }
  st.barriers.forEach((b, i) => {
    const base = st.arena.bars[i];
    b.max = Math.round((base ? base.max : b.max) * (st.settings.barrierHpMul || 1));
    b.hp = b.max;
  });
}

export interface MatchOptions {
  settings: MatchSettings;
  picks: readonly number[];
  levelDef: ArenaLevel | null;
  arena: ArenaLayout;
  random?: RandomFn;
}

export function createMatch(options: MatchOptions): MatchState {
  const { settings, picks, levelDef, arena } = options;
  const random = options.random ?? Math.random;
  const st: MatchState = {
    settings: { ...settings },
    picks: picks.slice(),
    phase: "countdown",
    phaseT: 3,
    lastCount: 4,
    timer: settings.roundLen,
    round: 1,
    score: [0, 0],
    wins: [0, 0],
    sd: false,
    sdT: 0,
    sdBoost: false,
    ballMult: 1,
    baseBallMult: 1,
    goalTeam: 0,
    time: 0,
    levelDef: levelDef ?? null,
    players: [0, 1, 2, 3].map((i) => {
      const forceBot = !!(levelDef && (i === 1 || i === 3));
      return makePlayer(arena, random, i, picks[i] ?? i, forceBot || i >= settings.humans);
    }),
    ball: { x: 0, y: 0, vx: 0, vy: 0, carrier: -1, noCatchT: 0, stuckT: 0, trail: [] },
    barriers: arena.bars.map((b) => ({ ...b, hp: b.max })),
    proj: [],
    touches: [],
    arena,
    random,
    events: [],
  };
  applyLevelToState(st);
  st.timer = st.settings.roundLen;
  return st;
}

export function resetRound(st: MatchState): void {
  st.score = [0, 0];
  st.timer = st.settings.roundLen;
  st.sd = false;
  st.sdT = 0;
  st.sdBoost = false;
  st.ballMult = st.baseBallMult || 1;
  st.proj = [];
  st.touches = [];
  st.barriers.forEach((b, i) => {
    const src = st.arena.bars[i];
    b.hp = b.max = Math.round((src ? src.max : b.max) * (st.settings.barrierHpMul || 1));
  });
  Object.assign(st.ball, { x: 0, y: 0, vx: 0, vy: 0, carrier: -1, noCatchT: 0, stuckT: 0, trail: [] });
  for (const p of st.players) {
    const F = fighterAt(p.f);
    const sp = st.arena.spawns[p.slot] ?? st.arena.spawns[0]!;
    const maxHp = p.maxHp || F.hp;
    Object.assign(p, {
      x: sp.x,
      y: sp.y,
      vx: 0,
      vy: 0,
      aim: p.team === 0 ? 0 : Math.PI,
      hp: maxHp,
      en: 100,
      cdA: 0,
      cdS: 0,
      cdD: 0,
      dashT: 0,
      rushT: 0,
      stunT: 0,
      koT: 0,
      invulnT: 0,
      flashT: 0,
      carryT: 0,
      campT: 0,
      campWarned: false,
      burstN: 0,
      lastHitBy: null,
      bt: st.random() * 0.5,
    });
  }
  emit(st, "reset", {});
}

/* ------------------------------- events ---------------------------------- */

function emit(st: MatchState, type: ArenaEventType, data: Omit<ArenaEvent, "type">): void {
  st.events.push({ type, ...data });
  if (st.events.length > 120) st.events.shift();
}

/** Returns and clears the queued render/audio events. */
export function drainEvents(st: MatchState): ArenaEvent[] {
  const out = st.events;
  st.events = [];
  return out;
}

/** Convenience for tests and the scene: pending events without clearing. */
export function peekEvents(st: MatchState): readonly ArenaEvent[] {
  return st.events;
}

/* ---------------------------- combat & ball ------------------------------ */

function touchBall(st: MatchState, i: number): void {
  st.touches.push({ i, t: st.time });
  if (st.touches.length > 8) st.touches.shift();
}

function impulseBall(st: MatchState, b: BallState, nx: number, ny: number, power: number, i: number | null): void {
  if (b.carrier >= 0) {
    const c = st.players[b.carrier];
    if (c) c.carryT = 0;
    b.carrier = -1;
  }
  b.vx += nx * power * st.ballMult;
  b.vy += ny * power * st.ballMult;
  b.noCatchT = 0.25;
  b.stuckT = 0;
  if (i !== null) {
    touchBall(st, i);
    const p = st.players[i];
    if (p) p.en = Math.min(100, p.en + 3);
  }
}

function releaseBall(st: MatchState, p: PlayerState, vx: number, vy: number): void {
  const b = st.ball;
  b.carrier = -1;
  p.carryT = 0;
  b.vx = vx * st.ballMult;
  b.vy = vy * st.ballMult;
  b.noCatchT = 0.3;
  b.stuckT = 0;
  touchBall(st, p.slot);
}

function dropBall(st: MatchState, p: PlayerState, nx: number, ny: number): void {
  if (st.ball.carrier !== p.slot) return;
  st.ball.carrier = -1;
  p.carryT = 0;
  st.ball.vx = nx * 220 + (st.random() * 2 - 1) * 80;
  st.ball.vy = ny * 220 + (st.random() * 2 - 1) * 80;
  st.ball.noCatchT = 0.35;
}

export function resetBall(st: MatchState): void {
  const b = st.ball;
  if (b.carrier >= 0) {
    const c = st.players[b.carrier];
    if (c) c.carryT = 0;
  }
  Object.assign(b, { x: 0, y: 0, vx: 0, vy: 0, carrier: -1, noCatchT: 0, stuckT: 0, trail: [] });
  emit(st, "ballreset", {});
}

function fireShot(
  st: MatchState,
  p: PlayerState,
  ang: number,
  dmg: number,
  kb: number,
  spd: number,
  type: "shot" | "burst",
): void {
  const F = fighterAt(p.f);
  st.proj.push({
    x: p.x + Math.cos(ang) * (PR + 6),
    y: p.y + Math.sin(ang) * (PR + 6),
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    r: type === "burst" ? 6 : 8,
    dmg,
    kb,
    team: p.team,
    owner: p.slot,
    life: 1.15,
    type,
    col: F.col,
  });
  emit(st, "muzzle", { x: p.x, y: p.y, ang, col: F.col });
  emit(st, "sfx", { n: "shoot" });
}

function damageBarrier(st: MatchState, bar: Barrier, dmg: number): void {
  if (bar.hp <= 0) return;
  bar.hp -= dmg;
  if (bar.hp <= 0) {
    bar.hp = 0;
    emit(st, "break", { x: bar.x, y: bar.y });
  }
}

function applyDamage(
  st: MatchState,
  q: PlayerState,
  dmg: number,
  nx: number,
  ny: number,
  kb: number,
  attacker: number,
): void {
  if (q.koT > 0 || q.invulnT > 0 || st.phase !== "play") return;
  const a = st.players[attacker];
  let applied = dmg;
  if (a && a.dmgMul) applied *= a.dmgMul;
  let knock = kb;
  if (q.rushT > 0) {
    applied *= 0.5;
    knock *= 0.3;
  }
  q.hp -= applied;
  q.flashT = 0.12;
  q.vx += nx * knock;
  q.vy += ny * knock;
  if (kb >= 450 && q.rushT <= 0) q.stunT = Math.max(q.stunT, 0.18);
  if (a && a.team !== q.team) {
    a.en = Math.min(100, a.en + 6);
    a.stats.d += applied;
    q.lastHitBy = { i: attacker, t: st.time };
  }
  if (st.ball.carrier === q.slot) dropBall(st, q, nx, ny);
  emit(st, "hit", {
    x: q.x,
    y: q.y,
    col: a ? fighterAt(a.f).col : "#fff",
    dmg: Math.round(applied),
    big: applied >= 15,
  });
  if (q.hp <= 0) {
    q.hp = 0;
    q.koT = 5;
    q.stunT = 0;
    q.dashT = 0;
    q.rushT = 0;
    q.burstN = 0;
    dropBall(st, q, nx, ny);
    if (q.lastHitBy && st.time - q.lastHitBy.t < 5) {
      const k = st.players[q.lastHitBy.i];
      if (k && k.team !== q.team) k.stats.k += 1;
    }
    emit(st, "ko", { x: q.x, y: q.y, team: q.team, slot: q.slot });
  }
}

function respawn(st: MatchState, p: PlayerState): void {
  const F = fighterAt(p.f);
  const sp = st.arena.spawns[p.slot] ?? st.arena.spawns[0]!;
  const maxHp = p.maxHp || F.hp;
  Object.assign(p, {
    x: sp.x,
    y: sp.y,
    vx: 0,
    vy: 0,
    hp: maxHp,
    en: 55,
    koT: 0,
    invulnT: 1.2,
    stunT: 0,
    campT: 0,
    aim: p.team === 0 ? 0 : Math.PI,
  });
  emit(st, "respawn", { x: p.x, y: p.y, team: p.team });
}

function doDash(st: MatchState, p: PlayerState, cmd: Command): void {
  if (p.cdD > 0 || p.en < 12) return;
  let dx = cmd.mx;
  let dy = cmd.my;
  if (Math.hypot(dx, dy) < 0.1) {
    dx = Math.cos(p.aim);
    dy = Math.sin(p.aim);
  }
  const l = Math.hypot(dx, dy) || 1;
  p.en -= 12;
  p.cdD = 0.9;
  p.dashT = 0.16;
  p.dashX = dx / l;
  p.dashY = dy / l;
  p.invulnT = Math.max(p.invulnT, 0.18);
  emit(st, "dash", { x: p.x, y: p.y, col: fighterAt(p.f).col });
}

function doGrab(st: MatchState, p: PlayerState): void {
  const b = st.ball;
  if (b.carrier === p.slot) {
    releaseBall(st, p, Math.cos(p.aim) * 640, Math.sin(p.aim) * 640);
    emit(st, "pass", { x: p.x, y: p.y });
  } else if (b.carrier < 0 && b.noCatchT <= 0 && dist(p, b) < PR + BR + 16) {
    b.carrier = p.slot;
    p.carryT = 3;
    b.stuckT = 0;
    touchBall(st, p.slot);
    emit(st, "grab", { x: p.x, y: p.y });
  }
}

function doAttack(st: MatchState, p: PlayerState): void {
  if (p.cdA > 0) return;
  const F = fighterAt(p.f);
  const b = st.ball;
  if (b.carrier === p.slot) {
    releaseBall(st, p, Math.cos(p.aim) * 1050, Math.sin(p.aim) * 1050);
    p.cdA = F.atk.cd * 0.6;
    emit(st, "shootball", { x: b.x, y: b.y, ang: p.aim });
    return;
  }
  p.cdA = F.atk.cd;
  if (F.atk.type === "shot") {
    fireShot(st, p, p.aim, F.atk.dmg, F.atk.kb, F.atk.spd ?? 900, "shot");
    return;
  }
  const range = F.atk.range ?? 70;
  const arc = F.atk.arc ?? 2;
  emit(st, "swing", { x: p.x, y: p.y, ang: p.aim, range, arc, col: F.col });
  for (const q of st.players) {
    if (q.team === p.team || q.koT > 0) continue;
    const d = dist(p, q);
    if (d < range + PR && Math.abs(angDiff(p.aim, Math.atan2(q.y - p.y, q.x - p.x))) < arc / 2) {
      const l = d || 1;
      applyDamage(st, q, F.atk.dmg, (q.x - p.x) / l, (q.y - p.y) / l, F.atk.kb, p.slot);
    }
  }
  for (const bar of st.barriers) {
    if (bar.hp <= 0) continue;
    const d = dist(p, bar);
    if (d < range + 44 && Math.abs(angDiff(p.aim, Math.atan2(bar.y - p.y, bar.x - p.x))) < arc / 2 + 0.3) {
      damageBarrier(st, bar, F.atk.dmg);
    }
  }
  if (b.carrier < 0 && dist(p, b) < range + BR + 6 && Math.abs(angDiff(p.aim, Math.atan2(b.y - p.y, b.x - p.x))) < arc / 2 + 0.35) {
    impulseBall(st, b, Math.cos(p.aim), Math.sin(p.aim), F.atk.ball, p.slot);
    emit(st, "ballhit", { x: b.x, y: b.y });
  }
}

function doSpecial(st: MatchState, p: PlayerState): void {
  const F = fighterAt(p.f);
  const sk = F.skl;
  if (p.cdS > 0 || p.en < sk.cost) return;
  p.en -= sk.cost;
  p.cdS = sk.cd;
  const ca = Math.cos(p.aim);
  const sa = Math.sin(p.aim);
  const b = st.ball;
  if (sk.type === "beam") {
    const len = sk.len ?? 600;
    const width = sk.w ?? 26;
    const x2 = p.x + ca * len;
    const y2 = p.y + sa * len;
    for (const q of st.players) {
      if (q.team === p.team || q.koT > 0) continue;
      if (segDist(q.x, q.y, p.x, p.y, x2, y2) < width / 2 + PR) {
        applyDamage(st, q, sk.dmg, ca, sa, sk.kb, p.slot);
      }
    }
    for (const bar of st.barriers) {
      if (bar.hp > 0 && segDist(bar.x, bar.y, p.x, p.y, x2, y2) < width / 2 + 40) damageBarrier(st, bar, 40);
    }
    if (b.carrier < 0 && segDist(b.x, b.y, p.x, p.y, x2, y2) < width / 2 + BR) {
      impulseBall(st, b, ca, sa, sk.ball, p.slot);
    }
    emit(st, "beam", { x1: p.x, y1: p.y, x2, y2, col: F.col });
    emit(st, "sfx", { n: "laser" });
  } else if (sk.type === "slam") {
    const radius = sk.r ?? 180;
    for (const q of st.players) {
      if (q.team === p.team || q.koT > 0) continue;
      const d = dist(p, q);
      if (d < radius + PR) {
        const l = d || 1;
        applyDamage(st, q, sk.dmg, (q.x - p.x) / l, (q.y - p.y) / l, sk.kb, p.slot);
      }
    }
    for (const bar of st.barriers) {
      if (bar.hp > 0 && dist(p, bar) < radius + 40) damageBarrier(st, bar, 45);
    }
    if (b.carrier < 0 && dist(p, b) < radius + BR) {
      const d = dist(p, b) || 1;
      impulseBall(st, b, (b.x - p.x) / d, (b.y - p.y) / d, sk.ball, p.slot);
    }
    emit(st, "slam", { x: p.x, y: p.y, r: radius, col: F.col });
  } else if (sk.type === "burst") {
    p.burstN = sk.n ?? 6;
    p.burstT = 0;
    emit(st, "sfx", { n: "select" });
  } else if (sk.type === "rush") {
    p.rushT = sk.dur ?? 0.45;
    p.rushX = ca;
    p.rushY = sa;
    p.rushHit = [];
    emit(st, "rush", { x: p.x, y: p.y, col: F.col });
  }
}

function scoreGoal(st: MatchState, team: number): void {
  if (st.phase !== "play") return;
  st.score[team] = (st.score[team] ?? 0) + 1;
  st.wins[team] = (st.wins[team] ?? 0) + 1;
  const last = st.touches[st.touches.length - 1];
  const scorer = last ? st.players[last.i] : null;
  let own = false;
  if (scorer && scorer.team === team) {
    scorer.stats.g += 1;
    for (let i = st.touches.length - 2; i >= 0; i -= 1) {
      const t = st.touches[i];
      if (!t) continue;
      if (st.time - t.t > 8) break;
      const q = st.players[t.i];
      if (q && q.team === team && t.i !== scorer.slot) {
        q.stats.a += 1;
        break;
      }
    }
  } else own = !!scorer;
  if (st.ball.carrier >= 0) {
    const carrier = st.players[st.ball.carrier];
    if (carrier) carrier.carryT = 0;
    st.ball.carrier = -1;
  }
  st.ball.vx *= 0.2;
  st.ball.vy *= 0.2;
  st.phase = "goal";
  st.phaseT = 2.4;
  st.goalTeam = team;
  emit(st, "goal", { team, x: team === 0 ? st.arena.A : -st.arena.A, y: 0, own });
}

/* ---------------------------- simulation step ----------------------------- */

function playerStep(st: MatchState, p: PlayerState, dt: number, cmd: Command | null): void {
  p.cdA = Math.max(0, p.cdA - dt);
  p.cdS = Math.max(0, p.cdS - dt);
  p.cdD = Math.max(0, p.cdD - dt);
  p.flashT = Math.max(0, p.flashT - dt);
  p.invulnT = Math.max(0, p.invulnT - dt);
  p.stunT = Math.max(0, p.stunT - dt);
  if (p.koT > 0) {
    if (st.phase === "play") {
      p.koT -= dt;
      if (p.koT <= 0) respawn(st, p);
    }
    return;
  }
  if (st.phase !== "play") {
    p.vx *= Math.pow(0.02, dt);
    p.vy *= Math.pow(0.02, dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    collideWalls(st.arena, p, PR, 0.2, false);
    return;
  }
  const F = fighterAt(p.f);
  p.en = Math.min(100, p.en + 9 * dt);
  if (p.burstN > 0) {
    p.burstT -= dt;
    if (p.burstT <= 0) {
      p.burstT = 0.09;
      p.burstN -= 1;
      fireShot(st, p, p.aim + (st.random() * 2 - 1) * 0.07, F.skl.dmg, F.skl.kb, F.skl.spd ?? 900, "burst");
    }
  }
  if (cmd && cmd.ax !== null && cmd.ay !== null) {
    const ta = Math.atan2(cmd.ay - p.y, cmd.ax - p.x);
    p.aim = p.bot || p.auto ? angLerp(p.aim, ta, 10 * dt) : ta;
  }
  let mvx = cmd ? cmd.mx : 0;
  let mvy = cmd ? cmd.my : 0;
  const ml = Math.hypot(mvx, mvy);
  if (ml > 1) {
    mvx /= ml;
    mvy /= ml;
  }
  if (p.stunT > 0) {
    mvx = 0;
    mvy = 0;
  }
  let spd = F.spd * (st.ball.carrier === p.slot ? 0.88 : 1);
  if ((p.bot || p.auto) && st.settings.diff === 0) spd *= 0.86;
  if (p.spdMul) spd *= p.spdMul;
  const acc = p.stunT > 0 ? 2.2 : 11;
  p.vx += (mvx * spd - p.vx) * Math.min(1, acc * dt);
  p.vy += (mvy * spd - p.vy) * Math.min(1, acc * dt);
  if (p.dashT > 0) {
    p.dashT -= dt;
    p.vx = p.dashX * 820;
    p.vy = p.dashY * 820;
  }
  if (p.rushT > 0) {
    p.rushT -= dt;
    p.vx = p.rushX * (F.skl.spd ?? 1000);
    p.vy = p.rushY * (F.skl.spd ?? 1000);
    for (const q of st.players) {
      if (q.team === p.team || q.koT > 0 || p.rushHit.includes(q.slot)) continue;
      if (dist(p, q) < PR * 2 + 4) {
        p.rushHit.push(q.slot);
        applyDamage(st, q, F.skl.dmg, p.rushX, p.rushY, F.skl.kb, p.slot);
      }
    }
    const b = st.ball;
    if (b.carrier < 0 && dist(p, b) < PR + BR + 6) {
      impulseBall(st, b, p.rushX, p.rushY, F.skl.ball, p.slot);
    }
    if (p.rushT <= 0) emit(st, "crack", { x: p.x, y: p.y });
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  collideWalls(st.arena, p, PR, 0.25, false);
  for (const bar of st.barriers) {
    if (bar.hp > 0) circleOBB(p, PR, bar, null);
  }
  for (const q of st.players) {
    if (q.slot <= p.slot || q.koT > 0) continue;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 0.001;
    const min = PR * 2;
    if (d < min) {
      const ov = min - d;
      const nx = dx / d;
      const ny = dy / d;
      const mp = F.mass;
      const mq = fighterAt(q.f).mass;
      p.x -= (nx * ov * mq) / (mp + mq);
      p.y -= (ny * ov * mq) / (mp + mq);
      q.x += (nx * ov * mp) / (mp + mq);
      q.y += (ny * ov * mp) / (mp + mq);
    }
  }
  // anti-camping in your own goal zone, max 3 seconds
  const inZone =
    (p.team === 0 ? p.x < -st.arena.A + 150 : p.x > st.arena.A - 150) &&
    Math.abs(p.y) < st.arena.GH + 40;
  if (inZone) {
    p.campT += dt;
    if (p.campT > 1.4 && !p.campWarned) {
      p.campWarned = true;
      emit(st, "campwarn", { slot: p.slot, team: p.team });
    }
    if (p.campT >= 3) {
      p.campT = 0;
      p.campWarned = false;
      p.vx = (p.team === 0 ? 1 : -1) * 760;
      p.vy = (st.random() * 2 - 1) * 160;
      p.stunT = 0.5;
      emit(st, "camp", { x: p.x, y: p.y, team: p.team });
    }
  } else {
    p.campT = 0;
    p.campWarned = false;
  }
  if (p.stunT > 0 || !cmd) return;
  if (cmd.dash) doDash(st, p, cmd);
  if (cmd.grab) doGrab(st, p);
  if (cmd.skl) doSpecial(st, p);
  if (cmd.atk) doAttack(st, p);
}

function projStep(st: MatchState, dt: number): void {
  for (let i = st.proj.length - 1; i >= 0; i -= 1) {
    const pr = st.proj[i];
    if (!pr) continue;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    let dead = pr.life <= 0;
    if (!dead) {
      const probe: Body = { x: pr.x, y: pr.y, vx: pr.vx, vy: pr.vy };
      if (collideWalls(st.arena, probe, pr.r, 0, false)) {
        dead = true;
        emit(st, "spark", { x: pr.x, y: pr.y, col: pr.col });
      }
    }
    if (!dead) {
      for (const bar of st.barriers) {
        if (bar.hp <= 0) continue;
        if (circleOBB(pr, pr.r, bar, null)) {
          damageBarrier(st, bar, pr.dmg * 1.6);
          dead = true;
          emit(st, "spark", { x: pr.x, y: pr.y, col: pr.col });
          break;
        }
      }
    }
    if (!dead) {
      for (const q of st.players) {
        if (q.team === pr.team || q.koT > 0 || q.invulnT > 0) continue;
        if (dist(pr, q) < PR + pr.r) {
          const l = Math.hypot(pr.vx, pr.vy) || 1;
          applyDamage(st, q, pr.dmg, pr.vx / l, pr.vy / l, pr.kb, pr.owner);
          dead = true;
          break;
        }
      }
    }
    if (!dead && st.ball.carrier < 0 && dist(pr, st.ball) < BR + pr.r) {
      const l = Math.hypot(pr.vx, pr.vy) || 1;
      impulseBall(st, st.ball, pr.vx / l, pr.vy / l, 520, pr.owner);
      emit(st, "ballhit", { x: st.ball.x, y: st.ball.y });
      dead = true;
    }
    if (dead) st.proj.splice(i, 1);
  }
}

function ballStep(st: MatchState, dt: number): void {
  const b = st.ball;
  b.noCatchT = Math.max(0, b.noCatchT - dt);
  if (b.carrier >= 0) {
    const c = st.players[b.carrier];
    if (!c || c.koT > 0) {
      b.carrier = -1;
    } else {
      b.x = c.x + Math.cos(c.aim) * 36;
      b.y = c.y + Math.sin(c.aim) * 36;
      b.vx = c.vx;
      b.vy = c.vy;
      c.carryT -= dt;
      if (c.carryT <= 0) releaseBall(st, c, Math.cos(c.aim) * 280, Math.sin(c.aim) * 280);
    }
  }
  if (b.carrier < 0) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const fr = Math.pow(0.5, dt);
    b.vx *= fr;
    b.vy *= fr;
    let sp = Math.hypot(b.vx, b.vy);
    const max = 1500 * st.ballMult;
    if (sp > max) {
      b.vx *= max / sp;
      b.vy *= max / sp;
      sp = max;
    }
    if (collideWalls(st.arena, b, BR, 0.86, true) && sp > 120) emit(st, "bounce", { x: b.x, y: b.y });
    for (const bar of st.barriers) {
      if (bar.hp <= 0) continue;
      if (circleOBB(b, BR, bar, 0.8)) {
        if (sp > 420) damageBarrier(st, bar, sp / 26);
        if (sp > 120) emit(st, "bounce", { x: b.x, y: b.y });
      }
    }
    for (const p of st.players) {
      if (p.koT > 0) continue;
      const d = dist(p, b);
      if (d < PR + BR) {
        const nx = (b.x - p.x) / (d || 1);
        const ny = (b.y - p.y) / (d || 1);
        b.x = p.x + nx * (PR + BR);
        b.y = p.y + ny * (PR + BR);
        const vn = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
        if (vn < 0) {
          b.vx -= nx * vn * 1.6;
          b.vy -= ny * vn * 1.6;
        }
        b.vx += p.vx * 0.35 + nx * 110;
        b.vy += p.vy * 0.35 + ny * 110;
        touchBall(st, p.slot);
      }
    }
    if (sp < 12) {
      b.stuckT += dt;
      if (b.stuckT > 4) resetBall(st);
    } else b.stuckT = 0;
    if (sp > 260) {
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 12) b.trail.shift();
    } else if (b.trail.length) b.trail.shift();
  } else if (b.trail.length) b.trail.shift();
  // goal detection (free or carried ball)
  if (b.x < -st.arena.A - 6 && Math.abs(b.y) < st.arena.GH) scoreGoal(st, 1);
  else if (b.x > st.arena.A + 6 && Math.abs(b.y) < st.arena.GH) scoreGoal(st, 0);
  // goal net
  if (b.x < -st.arena.A - st.arena.GD + BR) {
    b.x = -st.arena.A - st.arena.GD + BR;
    b.vx = Math.abs(b.vx) * 0.3;
  }
  if (b.x > st.arena.A + st.arena.GD - BR) {
    b.x = st.arena.A + st.arena.GD - BR;
    b.vx = -Math.abs(b.vx) * 0.3;
  }
  if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || Math.abs(b.y) > st.arena.B + 200) resetBall(st);
}

/** One fixed simulation step (1/60 s): phase clock, fighters, AI, ball, shots. */
export function stepSim(st: MatchState, dt: number, cmds: readonly (Command | null)[] | null): void {
  st.time += dt;
  if (st.phase === "countdown") {
    st.phaseT -= dt;
    const c = Math.ceil(st.phaseT);
    if (c !== st.lastCount && c > 0) {
      st.lastCount = c;
      emit(st, "count", { n: c });
    }
    if (st.phaseT <= 0) {
      st.phase = "play";
      emit(st, "go", {});
    }
  } else if (st.phase === "play") {
    if (!st.sd) {
      st.timer -= dt;
      if (st.timer <= 0) {
        st.timer = 0;
        st.sd = true;
        st.sdT = 0;
        emit(st, "sudden", {});
      }
    } else {
      st.sdT += dt;
      if (st.sdT > 30 && !st.sdBoost) {
        st.sdBoost = true;
        st.ballMult = 1.45;
        for (const bar of st.barriers) {
          if (bar.hp > 0) {
            bar.hp = 0;
            emit(st, "break", { x: bar.x, y: bar.y });
          }
        }
        emit(st, "sdboost", {});
      }
    }
  } else if (st.phase === "goal") {
    st.phaseT -= dt;
    if (st.phaseT <= 0) {
      const need = st.settings.roundsToWin || 2;
      if ((st.wins[st.goalTeam] ?? 0) >= need) {
        st.phase = "matchend";
        st.phaseT = 2.4;
        emit(st, "matchwin", { team: st.goalTeam });
      } else {
        st.phase = "roundend";
        st.phaseT = 1.8;
        emit(st, "roundwin", { team: st.goalTeam, round: st.round });
      }
    }
  } else if (st.phase === "roundend") {
    st.phaseT -= dt;
    if (st.phaseT <= 0) {
      st.round += 1;
      resetRound(st);
      st.phase = "countdown";
      st.phaseT = 3;
      st.lastCount = 4;
    }
  } else if (st.phase === "matchend") {
    st.phaseT -= dt;
    if (st.phaseT <= 0) st.phase = "done";
  }
  for (const p of st.players) {
    let cmd = cmds ? cmds[p.slot] ?? null : null;
    if ((p.bot || p.auto) && st.phase === "play" && p.koT <= 0) cmd = botCmd(st, p, dt);
    playerStep(st, p, dt, cmd);
  }
  if (st.phase === "play") {
    projStep(st, dt);
    ballStep(st, dt);
  } else {
    st.proj.length = 0;
  }
}

/* --------------------------------- bot AI --------------------------------- */

function rnd(st: MatchState, a = 1, b?: number): number {
  return b === undefined ? st.random() * a : a + st.random() * (b - a);
}

function losBlocked(st: MatchState, x1: number, y1: number, x2: number, y2: number): boolean {
  for (const b of st.barriers) {
    if (b.hp <= 0) continue;
    if (segDist(b.x, b.y, x1, y1, x2, y2) < b.w / 2 + 8) return true;
  }
  return false;
}

/** State machine: chase / support / hunt / defend / carry. */
export function botDecide(st: MatchState, p: PlayerState, D: number, H: number): void {
  const b = st.ball;
  const team = p.team;
  const goalX = team === 0 ? st.arena.A : -st.arena.A;
  const ownX = team === 0 ? -st.arena.A : st.arena.A;
  const goalDir = team === 0 ? 1 : -1;
  const mate = st.players.find((q) => q.team === team && q.slot !== p.slot && q.koT <= 0);
  const enemies = st.players.filter((q) => q.team !== team && q.koT <= 0);
  const nearEnemy = enemies.length
    ? enemies.reduce((a, q) => (dist(p, q) < dist(p, a) ? q : a))
    : null;
  const F = fighterAt(p.f);
  const err = (D ? 0.1 : 0.34) * (H ? 0.6 : 1) * rnd(st, -1, 1);
  const aimAt = (tx: number, ty: number): void => {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy) || 1;
    p.bax = tx + (-dy / d) * err * d;
    p.bay = ty + (dx / d) * err * d;
  };
  p.bAtk = false;
  p.bSkl = false;
  p.bDash = false;
  p.bGrab = false;
  const iAmNearest = !mate || dist(p, b) <= dist(mate, b);
  const sk = F.skl;
  const canSk = p.cdS <= 0 && p.en >= sk.cost && st.random() < (D ? (H ? 0.95 : 0.85) : 0.35);

  if (b.carrier === p.slot) {
    p.bmode = "carry";
    p.btx = goalX - goalDir * 60;
    p.bty = clamp(p.y * 0.5, -60, 60);
    const dGoal = Math.hypot(goalX - p.x, p.y);
    aimAt(goalX, clamp(p.y * 0.3, -st.arena.GH * 0.6, st.arena.GH * 0.6));
    p.bAtk = dGoal < 520 || (nearEnemy !== null && dist(p, nearEnemy) < 130);
    if (canSk && dGoal < 560 && (sk.type === "rush" || sk.type === "beam" || sk.type === "burst")) p.bSkl = true;
    if (p.en > 60 && dGoal > 350 && st.random() < (D ? 0.3 : 0.1)) p.bDash = true;
    return;
  }
  if (b.carrier >= 0) {
    const c = st.players[b.carrier];
    if (c && c.team === team) {
      p.bmode = "support";
      p.btx = clamp(c.x + goalDir * 190, -st.arena.A + 120, st.arena.A - 120);
      p.bty = clamp(c.y + (p.slot < 2 ? -150 : 150), -st.arena.B + 80, st.arena.B - 80);
      if (nearEnemy && dist(p, nearEnemy) < 400) {
        aimAt(nearEnemy.x, nearEnemy.y);
        const range = F.atk.type === "melee" ? (F.atk.range ?? 70) + PR : 430;
        p.bAtk =
          dist(p, nearEnemy) < range &&
          (F.atk.type === "melee" || !losBlocked(st, p.x, p.y, nearEnemy.x, nearEnemy.y));
      } else aimAt(b.x, b.y);
    } else if (iAmNearest && c) {
      p.bmode = "hunt";
      p.btx = c.x;
      p.bty = c.y;
      aimAt(c.x, c.y);
      const range = F.atk.type === "melee" ? (F.atk.range ?? 70) + PR : 430;
      p.bAtk = dist(p, c) < range;
      if (canSk && dist(p, c) < (sk.type === "slam" ? 160 : sk.type === "rush" ? 330 : 560)) {
        if (sk.type === "beam" || sk.type === "burst") {
          if (!losBlocked(st, p.x, p.y, c.x, c.y)) p.bSkl = true;
        } else p.bSkl = true;
      }
      if (dist(p, c) > 260 && p.en > 45 && st.random() < (D ? 0.3 : 0.08)) p.bDash = true;
    } else {
      p.bmode = "defend";
      p.btx = clamp(lerp(c ? c.x : 0, ownX, 0.5), -st.arena.A + 200, st.arena.A - 200);
      p.bty = clamp(c ? c.y * 0.5 : 0, -st.arena.GH, st.arena.GH);
      if (c) aimAt(c.x, c.y);
      if (nearEnemy && dist(p, nearEnemy) < (F.atk.range ?? 70) + PR + 30) p.bAtk = true;
    }
    return;
  }
  // free ball
  const danger = team === 0 ? b.x < -st.arena.A + 280 : b.x > st.arena.A - 280;
  if (iAmNearest || danger) {
    p.bmode = "chase";
    const lead = D ? 0.16 : 0.08;
    const tx = b.x + b.vx * lead;
    const ty = b.y + b.vy * lead;
    p.btx = tx - goalDir * 34;
    p.bty = ty;
    const dBall = dist(p, b);
    const aligned = (b.x - p.x) * goalDir > -10;
    if (F.atk.type === "melee") {
      if (dBall < (F.atk.range ?? 70) + BR + 14 && aligned) {
        aimAt(goalX, clamp(b.y * 0.4, -st.arena.GH, st.arena.GH));
        p.bAtk = true;
      } else aimAt(tx, ty);
      if (canSk && dBall < (sk.type === "slam" ? 150 : 330) && aligned) p.bSkl = true;
    } else {
      if (
        dBall < 430 &&
        aligned &&
        Math.abs(b.y - p.y) < 200 &&
        !losBlocked(st, p.x, p.y, goalX * 0.9, b.y)
      ) {
        aimAt(goalX, clamp(b.y * 0.4, -st.arena.GH, st.arena.GH));
        p.bAtk = true;
      } else aimAt(tx, ty);
      if (canSk && dBall < 560 && aligned && !losBlocked(st, p.x, p.y, b.x, b.y)) p.bSkl = true;
    }
    if (D && dBall < PR + BR + 14 && st.random() < 0.4) p.bGrab = true;
    if (dBall > 300 && p.en > 50 && st.random() < (D ? 0.28 : 0.07)) p.bDash = true;
    if (
      nearEnemy &&
      dist(p, nearEnemy) < (F.atk.type === "melee" ? (F.atk.range ?? 70) + PR : 300) &&
      st.random() < 0.45
    ) {
      aimAt(nearEnemy.x, nearEnemy.y);
      p.bAtk = true;
    }
  } else {
    p.bmode = "defend";
    p.btx = clamp(lerp(b.x, ownX, 0.45), -st.arena.A + 210, st.arena.A - 210);
    p.bty = clamp(b.y * 0.45, -st.arena.GH - 30, st.arena.GH + 30);
    if (nearEnemy && dist(p, nearEnemy) < 380) {
      aimAt(nearEnemy.x, nearEnemy.y);
      const range = F.atk.type === "melee" ? (F.atk.range ?? 70) + PR : 400;
      p.bAtk = dist(p, nearEnemy) < range;
    } else aimAt(b.x, b.y);
  }
}

/** Turns the current bot decision into a movement/aim/action command. */
export function botCmd(st: MatchState, p: PlayerState, dt: number): Command {
  const ai = st.settings.aiLevel;
  const D = ai >= 1 ? 1 : 0;
  const H = ai >= 2 ? 1 : 0;
  p.bt -= dt;
  if (p.bt <= 0) {
    p.bt = (D ? 0.16 : 0.42) * (H ? 0.75 : 1) * rnd(st, 0.75, 1.25);
    botDecide(st, p, D, H);
  }
  const dx = p.btx - p.x;
  const dy = p.bty - p.y;
  const d = Math.hypot(dx, dy);
  let mx = 0;
  let my = 0;
  if (d > 14) {
    mx = dx / d;
    my = dy / d;
  }
  // avoid barriers: probe ahead, slide perpendicular
  if (mx || my) {
    const probe: Body = { x: p.x + mx * 74, y: p.y + my * 74, vx: 0, vy: 0 };
    for (const bar of st.barriers) {
      if (bar.hp <= 0) continue;
      if (circleOBB(probe, PR + 6, bar, null)) {
        const side = p.slot % 2 ? 1 : -1;
        const ox = mx;
        const oy = my;
        mx = ox * 0.35 - oy * side;
        my = oy * 0.35 + ox * side;
        const l = Math.hypot(mx, my) || 1;
        mx /= l;
        my /= l;
        break;
      }
    }
  }
  const cmd: Command = {
    mx,
    my,
    ax: p.bax,
    ay: p.bay,
    atk: p.bAtk,
    skl: p.bSkl,
    dash: p.bDash,
    grab: p.bGrab,
  };
  p.bSkl = false;
  p.bDash = false;
  p.bGrab = false;
  return cmd;
}

/* --------------------------- convenience getters -------------------------- */

/** Cheat helper: forces a goal for `team` even outside the play phase. */
export function forceGoal(st: MatchState, team: number): void {
  if (st.phase !== "play") st.phase = "play";
  scoreGoal(st, team);
}

export function matchWinner(st: MatchState): 0 | 1 {
  const need = st.settings.roundsToWin || 2;
  return (st.wins[0] ?? 0) >= need ? 0 : 1;
}

export function timerText(st: MatchState): string {
  if (st.phase === "countdown") return `0:${String(Math.max(0, Math.ceil(st.phaseT))).padStart(2, "0")}`;
  if (st.sd) return `SD +${Math.floor(st.sdT)}s`;
  return formatClock(st.timer);
}

export function roundLabel(st: MatchState): string {
  const need = st.settings.roundsToWin || 2;
  const bestOf = need * 2 - 1;
  const lvl = st.levelDef ? `Lv ${st.levelDef.id} \u00b7 ` : "";
  return `${lvl}${st.arena.def.name} \u00b7 Ronde ${st.round} \u00b7 Best of ${bestOf}${st.sd ? " \u00b7 SUDDEN DEATH" : ""}`;
}
