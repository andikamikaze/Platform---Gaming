/*
 * Pure Space Invaders rules, ported from Gaming/space-invaders.js.
 *
 * The legacy game is a formation shooter: a fleet of invaders marches sideways,
 * drops a row on every wall bounce, and rains bombs while the player ship tries
 * to wipe it out. This file keeps the legacy constants, the pattern/shape
 * builders, the fairness guard, the seeded endless generator (level 101+) and
 * the match simulation. No Phaser, no DOM: the scene, the campaign validator
 * and the unit tests share it.
 */

/* ------------------------------- constants ------------------------------- */

export const ARENA_W = 560;
export const ARENA_H = 520;
export const SHIP_Y = ARENA_H - 44;
export const CELL_W = 44;
export const CELL_H = 34;
export const MAX_ROWS = 6;
export const MAX_COLS = 10;
export const PLAYER_SPEED = 270;
export const BULLET_V = 430;
export const FIRE_COOLDOWN = 0.3;
export const RAPID_COOLDOWN = 0.09;
export const TURN_TIME = 18;
export const TURNS_TOTAL = 6;
export const START_LIVES = 3;
export const CAMPAIGN_TOTAL = 100;
export const FORMATION_TOP = 64;
export const ENEMY_HW = 11;
export const ENEMY_HH = 8;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** The single invader sprite, 11 x 8 bitmap cells (legacy ENEMY_MAP). */
export const ENEMY_MAP: readonly string[] = [
  "00100000100",
  "00010001000",
  "00111111100",
  "01101110110",
  "11111111111",
  "10111111101",
  "10100000101",
  "00011011000",
];

export const PATTERNS: readonly string[] = ["FULL", "CHECKER", "PYRAMID", "DIAMOND", "PILLARS", "SWARM", "ZIGZAG"];

/* Handcrafted shape rows (6x10 grid, read row by row, clipped to rows/cols). */
export const SHAPE_ROWS: Readonly<Record<string, readonly string[]>> = {
  X: ["#        #", " #      # ", "  #    #  ", "  #    #  ", " #      # ", "#        #"],
  HOURGLASS: ["#        #", " #      # ", "  #    #  ", "  #    #  ", " #      # ", "#        #"],
  RINGS: ["#        #", " #      # ", "  #    #  ", "  #    #  ", " #      # ", "##########"],
  GATE: ["#        #", "#  #  #  #", "#        #", "#  #  #  #", "#        #", "#        #"],
  WINGS: ["#        #", "#        #", "##  ##  ##", " #  ##  # ", "#        #", " #      # "],
  SKULL: ["  ##  ##  ", " #  ##  # ", " #      # ", "  # ## #  ", "   #  #   ", "  #    #  "],
  HEART: [" ##    ## ", "#  #  #  #", "#        #", " #      # ", "  #    #  ", "   ####   "],
  HEART_FULL: [" ##    ## ", "##########", "##########", " ######## ", "  ######  ", "   ####   "],
  INVADER: ["  #    #  ", "   ####   ", "  # ## #  ", " ## ## ## ", "  #    #  ", " #  ##  # "],
};

/* ------------------------------ seeded RNG ------------------------------- */

/** Serializable mulberry32 state (legacy mulberry32 closure, explicit state). */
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

/** Legacy mulberry32 factory, used by the deterministic pattern builders. */
export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedForLevel(n: number): number {
  return (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
}

/* ----------------------------- formation data ----------------------------- */

/** Cells for one procedural pattern (legacy buildCells). */
export function buildCells(pat: string, rows: number, cols: number, rnd: () => number): number[] {
  const cells = new Array<number>(rows * cols).fill(0);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      let v = 1;
      if (pat === "CHECKER") v = (r + c) % 2 === 0 ? 1 : 0;
      else if (pat === "PYRAMID") {
        const span = Math.max(2, Math.round((cols * (r + 1)) / rows));
        const st = ((cols - span) / 2) | 0;
        v = c >= st && c < st + span ? 1 : 0;
      } else if (pat === "DIAMOND") {
        const mid = (rows - 1) / 2;
        const d = Math.abs(r - mid) / (mid || 1);
        const span = Math.max(2, Math.round(cols * (1 - d * 0.8)));
        const st = ((cols - span) / 2) | 0;
        v = c >= st && c < st + span ? 1 : 0;
      } else if (pat === "PILLARS") v = c % 3 === 2 ? 0 : 1;
      else if (pat === "ZIGZAG") v = (c + r * 2) % 4 === 3 ? 0 : 1;
      else if (pat === "SWARM") {
        if (c >= (((cols + 1) / 2) | 0)) continue;
        v = rnd() < 0.72 ? 1 : 0;
        cells[r * cols + (cols - 1 - c)] = v; /* mirrored */
      }
      cells[r * cols + c] = v;
    }
  }
  return cells;
}

/** Cells for one handcrafted shape, clipped to the level grid. */
export function shapeCells(shape: readonly string[], rows: number, cols: number): number[] {
  const cells = new Array<number>(rows * cols).fill(0);
  for (let r = 0; r < rows; r += 1) {
    const line = shape[r] ?? "";
    for (let c = 0; c < cols; c += 1) if (line[c] === "#") cells[r * cols + c] = 1;
  }
  return cells;
}

/* ------------------------------ level schema ------------------------------ */

/** Plain, serialisable campaign level definition (one formation). */
export interface InvaderLevelData {
  id: number;
  name: string;
  rows: number;
  cols: number;
  pat: string;
  speed: number;
  descent: number;
  bombInt: number;
  bombV: number;
  maxBombs: number;
  mods: string[];
  /** Pre-built formation for generated endless levels. */
  cells?: number[];
  endless?: boolean;
}

/** Runtime formation: cells can be mutated as invaders are shot. */
export interface InvaderLevel {
  n: number;
  name: string;
  rows: number;
  cols: number;
  cells: number[];
  count: number;
  pat: string;
  top: number;
  left: number;
  base: number;
  descent: number;
  bombInt: number;
  bombV: number;
  maxBombs: number;
  mods: string[];
  target: number;
  endless: boolean;
}

export interface LevelModifier {
  bombInt?: number;
  bombV?: number;
  maxBombs?: number;
  descent?: number;
  speed?: number;
}

export const LEVEL_MODS: Readonly<Record<string, LevelModifier>> = {
  rush: { bombInt: 0.82 },
  swarm: { maxBombs: 1 },
  drift: { descent: 1 },
  sniper: { bombV: 18 },
  chaos: { bombInt: 0.78, maxBombs: 1 },
};

export interface TunedLevel {
  speed: number;
  descent: number;
  bombInt: number;
  bombV: number;
  maxBombs: number;
}

/** Applies the mission modifiers and clamps to the legacy playable envelope. */
export function applyLevelMods(def: InvaderLevelData): TunedLevel {
  let speed = def.speed;
  let descent = def.descent;
  let bombInt = def.bombInt;
  let bombV = def.bombV;
  let maxBombs = def.maxBombs;
  for (const name of def.mods ?? []) {
    const mod = LEVEL_MODS[name];
    if (!mod) continue;
    if (mod.bombInt) bombInt *= mod.bombInt;
    if (mod.bombV) bombV += mod.bombV;
    if (mod.maxBombs) maxBombs += mod.maxBombs;
    if (mod.descent) descent += mod.descent;
    if (mod.speed) speed *= mod.speed;
  }
  return {
    speed: clamp(speed, 18, 66),
    descent: clamp(descent, 8, 18),
    bombInt: clamp(bombInt, 0.42, 2),
    bombV: clamp(bombV, 110, 240),
    maxBombs: clamp(maxBombs, 1, 6),
  };
}

/** Builds a fresh runtime formation from a level definition (legacy makeCampaignLevel). */
export function buildInvaderLevel(def: InvaderLevelData): InvaderLevel {
  const tuned = applyLevelMods(def);
  const rnd = mulberry32((0x5eed0000 ^ Math.imul(def.id, 0x9e3779b1)) >>> 0);
  const shape = SHAPE_ROWS[def.pat];
  let cells: number[];
  if (def.cells && def.cells.length === def.rows * def.cols) cells = def.cells.slice();
  else if (shape) cells = shapeCells(shape, def.rows, def.cols);
  else cells = buildCells(def.pat, def.rows, def.cols, rnd);
  const count = cells.reduce((a, b) => a + b, 0);
  return {
    n: def.id,
    name: def.name,
    rows: def.rows,
    cols: def.cols,
    cells,
    count,
    pat: def.pat,
    top: FORMATION_TOP,
    left: (ARENA_W - def.cols * CELL_W) / 2,
    base: tuned.speed,
    descent: tuned.descent,
    bombInt: tuned.bombInt,
    bombV: tuned.bombV,
    maxBombs: tuned.maxBombs,
    mods: [...(def.mods ?? [])],
    target: count,
    endless: def.endless ?? false,
  };
}

/** The fleet speeds up as its invaders are shot (legacy fleetSpeed). */
export function fleetSpeed(lvl: InvaderLevel, aliveN: number): number {
  return lvl.base * (1 + 2.2 * (1 - aliveN / Math.max(1, lvl.count)));
}

export interface Fairness {
  tBottom: number;
  tClear: number;
  ratio: number;
}

/**
 * Legacy fairness estimate: the time the formation needs to reach the bottom
 * must be at least 1.35x the time needed to clear it.
 */
export function levelFairness(lvl: InvaderLevel): Fairness {
  const formW = lvl.cols * CELL_W;
  const margin = ARENA_W - 16 - formW;
  const bounceT = Math.max(margin / (lvl.base * 2.1), 0.3);
  const gap = SHIP_Y - 12 - (lvl.top + lvl.rows * CELL_H);
  const steps = Math.max(Math.floor(gap / lvl.descent), 1);
  const tBottom = (steps + 0.5) * bounceT;
  const tClear = lvl.count * (FIRE_COOLDOWN + 0.1) + 2;
  return { tBottom, tClear, ratio: tBottom / Math.max(tClear, 0.001) };
}

/** Structural and fairness problems with one level (empty = valid). */
export function levelProblems(def: InvaderLevelData): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(def.id) || def.id < 1) problems.push("Level id must be a positive integer.");
  if (typeof def.name !== "string" || !def.name.trim()) problems.push("Level name is empty.");
  if (!Number.isInteger(def.rows) || def.rows < 3 || def.rows > MAX_ROWS) problems.push(`Rows must be 3-${MAX_ROWS}.`);
  if (!Number.isInteger(def.cols) || def.cols < 6 || def.cols > MAX_COLS) problems.push(`Cols must be 6-${MAX_COLS}.`);
  if (!PATTERNS.includes(def.pat) && !(def.pat in SHAPE_ROWS)) problems.push(`Unknown formation pattern "${def.pat}".`);
  for (const [key, value] of [
    ["speed", def.speed],
    ["descent", def.descent],
    ["bombInt", def.bombInt],
    ["bombV", def.bombV],
    ["maxBombs", def.maxBombs],
  ] as const) {
    if (!Number.isFinite(value)) problems.push(`${key} must be a finite number.`);
  }
  for (const mod of def.mods ?? []) if (!(mod in LEVEL_MODS)) problems.push(`Unknown modifier "${mod}".`);
  if (def.cells && (def.cells.length !== def.rows * def.cols || def.cells.some((v) => v !== 0 && v !== 1))) {
    problems.push("Prebuilt cells must be a 0/1 grid matching rows x cols.");
  }

  const lvl = buildInvaderLevel(def);
  if (lvl.count < 8) problems.push("Formation needs at least 8 invaders.");
  const fair = levelFairness(lvl);
  if (fair.ratio < 1.35 - 1e-9) {
    problems.push(
      `Formation is unfair: reaching the bottom in ${fair.tBottom.toFixed(1)}s vs ` +
        `${fair.tClear.toFixed(1)}s to clear (ratio ${fair.ratio.toFixed(2)} < 1.35).`,
    );
  }
  return problems;
}

/** A level is solvable when it is valid and passes the fairness guard. */
export function isLevelSolvable(def: InvaderLevelData): boolean {
  return levelProblems(def).length === 0;
}

/* --------------------------- endless generator --------------------------- */

/**
 * Deterministic endless formation for level 101+ (legacy genLevel). The guard
 * loosens rows/cols/descent/speed/pattern until the fairness check passes and
 * falls back to a safe formation that always passes.
 */
export function genLevel(n: number, seed: number): InvaderLevelData {
  const rnd = mulberry32((seed ^ Math.imul(n, 0x9e3779b9)) >>> 0);
  let rows = clamp(3 + ((n - 1) >> 1) + (rnd() < 0.35 ? 1 : 0), 3, MAX_ROWS);
  let cols = clamp(6 + (((n - 1) / 3) | 0) + (rnd() < 0.4 ? 1 : 0), 6, MAX_COLS);
  let pat = PATTERNS[(rnd() * PATTERNS.length) | 0] ?? "FULL";
  let base = Math.min(24 + n * 2.4, 56);
  let descent = clamp(11 + n * 0.7, 11, 17);
  const bombInt = Math.max(1.3 - n * 0.055, 0.62);
  const bombV = Math.min(128 + n * 6, 205);
  const maxBombs = Math.min(2 + ((n / 3) | 0), 4);

  for (let guard = 0; guard < 40; guard += 1) {
    const cells = buildCells(pat, rows, cols, rnd);
    const count = cells.reduce((a, b) => a + b, 0);
    const formW = cols * CELL_W;
    const margin = ARENA_W - 16 - formW;
    const bounceT = Math.max(margin / (base * 2.1), 0.3);
    const gap = SHIP_Y - 12 - (FORMATION_TOP + rows * CELL_H);
    const steps = Math.max(Math.floor(gap / descent), 1);
    const tBottom = (steps + 0.5) * bounceT;
    const tClear = count * (FIRE_COOLDOWN + 0.1) + 2;
    if (count >= 8 && tBottom >= tClear * 1.35) {
      return {
        id: n,
        name: `Endless ${Math.max(1, n - CAMPAIGN_TOTAL)}`,
        rows,
        cols,
        pat,
        speed: base,
        descent,
        bombInt,
        bombV,
        maxBombs,
        mods: [],
        cells,
        endless: true,
      };
    }
    const m = guard % 4;
    if (m === 0 && rows > 3) rows -= 1;
    else if (m === 1 && cols > 6) cols -= 1;
    else if (m === 2 && descent > 10) descent -= 1.5;
    else {
      base = Math.max(base - 4, 20);
      pat = "CHECKER";
    }
  }
  /* Safe fallback: mathematically always passes the fairness guard. */
  const cells = buildCells("FULL", 4, 7, rnd);
  return {
    id: n,
    name: `Endless ${Math.max(1, n - CAMPAIGN_TOTAL)}`,
    rows: 4,
    cols: 7,
    pat: "FULL",
    speed: 26,
    descent: 12,
    bombInt: 1.1,
    bombV: 140,
    maxBombs: 3,
    mods: [],
    cells,
    endless: true,
  };
}

/** Level 101+ entry point: deterministic per level number. */
export function generateEndlessLevel(n: number): InvaderLevelData {
  const num = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(n));
  return genLevel(num, seedForLevel(num));
}

/* --------------------------------- match --------------------------------- */

export type InvaderMode = "solo" | "bot" | "duel";
export type InvaderPhase = "intro" | "play" | "turnend" | "flip" | "over";

export interface CheatFlags {
  god: boolean;
  rapid: boolean;
  slow: boolean;
  nobombs: boolean;
  x2: boolean;
}

export function defaultCheats(): CheatFlags {
  return { god: false, rapid: false, slow: false, nobombs: false, x2: false };
}

export function anyCheats(cheats: CheatFlags): boolean {
  return cheats.god || cheats.rapid || cheats.slow || cheats.nobombs || cheats.x2;
}

export interface InputState {
  left: boolean;
  right: boolean;
  fire: boolean;
  tx: number | null;
}

export const NO_INPUT: InputState = { left: false, right: false, fire: false, tx: null };

export interface InvaderSlot {
  name: string;
  score: number;
  lives: number;
  x: number;
  invuln: number;
  out: boolean;
  cd: number;
}

export interface InvaderBullet {
  x: number;
  y: number;
  owner: number;
}

export interface InvaderBomb {
  x: number;
  y: number;
}

export interface InvaderMatch {
  mode: InvaderMode;
  phase: InvaderPhase;
  level: number;
  lvl: InvaderLevel;
  ox: number;
  oy: number;
  dir: number;
  aliveN: number;
  slots: [InvaderSlot, InvaderSlot];
  first: number;
  turnIdx: number;
  turnT: number;
  active: number;
  bullets: InvaderBullet[];
  bombs: InvaderBomb[];
  winner: number;
  reason: string;
  cheated: boolean;
  msg: string;
  msg2: string;
  msgT: number;
  cheats: CheatFlags;
  rng: Rng;
  bombT: number;
  time: number;
  cleared: boolean;
  kills: number;
  shots: number;
  botT: number;
  botErr: number;
  botErrT: number;
  botInput: InputState;
}

export interface MatchOptions {
  mode: InvaderMode;
  levelIndex: number;
  level: InvaderLevelData;
  seed?: number;
  cheats?: Partial<CheatFlags>;
}

export function slotName(mode: InvaderMode, slot: number): string {
  if (mode === "solo") return slot === 0 ? "You" : "P2";
  if (mode === "bot") return slot === 0 ? "You" : "Bot";
  return `P${slot + 1}`;
}

export function turnLabel(s: InvaderMatch, slot: number): string {
  if (s.mode === "bot") return slot === 0 ? "YOUR TURN" : "BOT TURN";
  if (s.mode === "duel") return `P${slot + 1} TURN`;
  return "YOUR TURN";
}

function makeSlot(name: string, x: number): InvaderSlot {
  return { name, score: 0, lives: START_LIVES, x, invuln: 0, out: false, cd: 0 };
}

function slotAt(s: InvaderMatch, index: number): InvaderSlot {
  return s.slots[index === 1 ? 1 : 0];
}

/** Cell centre helpers shared by the simulation and the scene. */
export function cellX(lvl: InvaderLevel, c: number, ox: number): number {
  return lvl.left + c * CELL_W + CELL_W / 2 + ox;
}

export function cellY(lvl: InvaderLevel, r: number, oy: number): number {
  return lvl.top + r * CELL_H + CELL_H / 2 + oy;
}

export function levelIntro(s: InvaderMatch): void {
  s.phase = "intro";
  const tag = s.level > CAMPAIGN_TOTAL ? `ENDLESS ${s.level}` : `LEVEL ${s.level}/${CAMPAIGN_TOTAL}`;
  s.msg = tag;
  s.msg2 = `${s.lvl.name || s.lvl.pat} \u00b7 ${s.aliveN} enemies`;
  s.msgT = 1.2;
}

export function startTurn(s: InvaderMatch): void {
  s.active = (s.first + s.turnIdx) % 2;
  s.turnT = TURN_TIME;
  slotAt(s, s.active).invuln = 1.2;
  s.bullets.length = 0;
  s.bombs.length = 0;
  s.bombT = 0.8;
  s.botT = 0;
  s.botInput = { ...NO_INPUT };
  s.phase = "intro";
  s.msg = turnLabel(s, s.active);
  s.msg2 = `Level ${s.level} \u00b7 ${TURN_TIME} seconds`;
  s.msgT = 1.2;
}

export function createMatch(options: MatchOptions): InvaderMatch {
  const levelIndex = Math.max(1, Math.floor(options.levelIndex));
  const lvl = buildInvaderLevel(options.level);
  const seed = options.seed ?? ((Math.imul(levelIndex, 2654435761) ^ 0x9e3779b9) >>> 0);
  const rng = createRng(seed);
  const solo = options.mode === "solo";
  const slots: [InvaderSlot, InvaderSlot] = [
    makeSlot(slotName(options.mode, 0), solo ? ARENA_W / 2 : ARENA_W * 0.35),
    makeSlot(slotName(options.mode, 1), solo ? ARENA_W / 2 : ARENA_W * 0.65),
  ];
  const state: InvaderMatch = {
    mode: options.mode,
    phase: "intro",
    level: levelIndex,
    lvl,
    ox: 0,
    oy: 0,
    dir: 1,
    aliveN: lvl.count,
    slots,
    first: 0,
    turnIdx: 0,
    turnT: TURN_TIME,
    active: 0,
    bullets: [],
    bombs: [],
    winner: -1,
    reason: "",
    cheated: false,
    msg: "",
    msg2: "",
    msgT: 0,
    cheats: { ...defaultCheats(), ...options.cheats },
    rng,
    bombT: 0.9,
    time: 0,
    cleared: false,
    kills: 0,
    shots: 0,
    botT: 0,
    botErr: 0,
    botErrT: 0,
    botInput: { ...NO_INPUT },
  };
  state.cheated = anyCheats(state.cheats);
  if (solo) {
    levelIntro(state);
  } else {
    state.first = nextRandom(rng) < 0.5 ? 0 : 1;
    state.active = state.first;
    state.phase = "flip";
    state.msg = "COIN TOSS";
    state.msg2 = `${turnLabel(state, state.first)} goes first`;
    state.msgT = 1.6;
  }
  return state;
}

function addScore(s: InvaderMatch, slot: number, basePts: number): number {
  const mult = s.cheats.x2 ? 2 : 1;
  slotAt(s, slot).score += basePts * mult;
  return basePts * mult;
}

export function finish(s: InvaderMatch, reason: string): void {
  if (s.phase === "over") return;
  s.phase = "over";
  s.reason = reason;
  s.msgT = 0;
  const a = s.slots[0];
  const b = s.slots[1];
  if (s.mode === "solo") s.winner = a.lives > 0 ? 0 : -1;
  else if (a.out && !b.out) s.winner = 1;
  else if (b.out && !a.out) s.winner = 0;
  else if (a.score !== b.score) s.winner = a.score > b.score ? 0 : 1;
  else if (a.lives !== b.lives) s.winner = a.lives > b.lives ? 0 : 1;
  else s.winner = 2;
}

export function endTurn(s: InvaderMatch): void {
  s.turnIdx += 1;
  if (s.turnIdx >= TURNS_TOTAL || s.slots[0].out || s.slots[1].out) {
    finish(s, `Match finished (${TURNS_TOTAL} turns).`);
    return;
  }
  s.phase = "turnend";
  s.msg = "TURN CHANGE";
  s.msg2 = turnLabel(s, (s.first + s.turnIdx) % 2);
  s.msgT = 0.9;
}

export function hitPlayer(s: InvaderMatch, index: number): void {
  const sl = slotAt(s, index);
  sl.lives -= 1;
  if (s.mode === "solo") {
    if (sl.lives <= 0) finish(s, "Your ship was destroyed.");
    else sl.invuln = 1.8;
  } else if (sl.lives <= 0) {
    sl.out = true;
    finish(s, `${sl.name} ran out of lives.`);
  } else {
    sl.invuln = 0;
    endTurn(s);
  }
}

export function breach(s: InvaderMatch): void {
  s.oy = 0;
  if (s.cheats.god) {
    s.msg = "THEY BROKE THROUGH";
    s.msg2 = "God mode: formation reset";
    s.msgT = 1;
    return;
  }
  hitPlayer(s, s.active);
  if (s.phase === "play") {
    s.msg = "THEY BROKE THROUGH";
    s.msg2 = "Formation reset";
    s.msgT = 1;
  }
}

export function clearLevel(s: InvaderMatch): void {
  const pts = addScore(s, s.active, 50);
  s.level += 1;
  s.cleared = true;
  s.msg = `LEVEL CLEAR +${pts}`;
  s.msg2 = `Level ${s.level}`;
  s.msgT = 1.1;
}

function killInvader(s: InvaderMatch, r: number, c: number): boolean {
  const lvl = s.lvl;
  lvl.cells[r * lvl.cols + c] = 0;
  s.aliveN -= 1;
  addScore(s, s.active, 10);
  s.kills += 1;
  if (s.aliveN <= 0) {
    clearLevel(s);
    return true;
  }
  return false;
}

function spawnBullet(s: InvaderMatch): void {
  const sl = slotAt(s, s.active);
  s.bullets.push({ x: sl.x, y: SHIP_Y - 12, owner: s.active });
  s.shots += 1;
}

function dropBomb(s: InvaderMatch): void {
  const lvl = s.lvl;
  const candidates: Array<[number, number]> = [];
  for (let c = 0; c < lvl.cols; c += 1) {
    for (let r = lvl.rows - 1; r >= 0; r -= 1) {
      if (lvl.cells[r * lvl.cols + c]) {
        candidates.push([r, c]);
        break;
      }
    }
  }
  if (candidates.length === 0) return;
  const pick = candidates[(nextRandom(s.rng) * candidates.length) | 0];
  if (!pick) return;
  s.bombs.push({ x: cellX(lvl, pick[1], s.ox), y: cellY(lvl, pick[0], s.oy) + 10 });
}

function botThink(s: InvaderMatch, dt: number): InputState {
  const sl = s.slots[1];
  s.botErrT -= dt;
  if (s.botErrT <= 0) {
    s.botErrT = 0.35;
    s.botErr = (nextRandom(s.rng) * 2 - 1) * 10;
  }
  s.botT -= dt;
  if (s.botT > 0) return s.botInput;
  s.botT = 0.1 + nextRandom(s.rng) * 0.08;
  /* Dodge incoming bombs. */
  for (const bomb of s.bombs) {
    if (bomb.y > ARENA_H * 0.42 && Math.abs(bomb.x - sl.x) < 30) {
      let d = sl.x >= bomb.x ? 1 : -1;
      if (sl.x > ARENA_W - 60) d = -1;
      if (sl.x < 60) d = 1;
      s.botInput = { left: d < 0, right: d > 0, fire: true, tx: null };
      return s.botInput;
    }
  }
  /* Aim at the nearest column, with a small error. */
  const travel = (SHIP_Y - 150) / BULLET_V;
  const spd = fleetSpeed(s.lvl, s.aliveN);
  let bx = sl.x;
  let bd = Number.POSITIVE_INFINITY;
  for (let c = 0; c < s.lvl.cols; c += 1) {
    for (let r = s.lvl.rows - 1; r >= 0; r -= 1) {
      if (!s.lvl.cells[r * s.lvl.cols + c]) continue;
      const px = cellX(s.lvl, c, s.ox) + s.dir * spd * travel;
      const d = Math.abs(px - sl.x);
      if (d < bd) {
        bd = d;
        bx = px;
      }
      break;
    }
  }
  const aim = clamp(bx + s.botErr, 22, ARENA_W - 22);
  s.botInput = { left: sl.x > aim + 5, right: sl.x < aim - 5, fire: true, tx: null };
  return s.botInput;
}

function updateBullets(s: InvaderMatch, dt: number): void {
  const lvl = s.lvl;
  for (let i = s.bullets.length - 1; i >= 0; i -= 1) {
    const b = s.bullets[i];
    if (!b) continue;
    let rem = BULLET_V * dt;
    let dead = false;
    while (rem > 0 && !dead) {
      const h = Math.min(rem, 8);
      b.y -= h;
      rem -= h;
      if (b.y < 6) {
        dead = true;
        break;
      }
      for (let r = 0; r < lvl.rows && !dead; r += 1) {
        for (let c = 0; c < lvl.cols; c += 1) {
          if (!lvl.cells[r * lvl.cols + c]) continue;
          const cx = cellX(lvl, c, s.ox);
          const cy = cellY(lvl, r, s.oy);
          if (b.x > cx - 13.5 && b.x < cx + 13.5 && b.y < cy + 9 && b.y + 10 > cy - 9) {
            if (killInvader(s, r, c)) return; /* level cleared: session rebuilds the fleet */
            dead = true;
            break;
          }
        }
      }
    }
    if (dead) s.bullets.splice(i, 1);
  }
}

function updateBombs(s: InvaderMatch, dt: number): void {
  const lvl = s.lvl;
  const sl = slotAt(s, s.active);
  for (let i = s.bombs.length - 1; i >= 0; i -= 1) {
    const b = s.bombs[i];
    if (!b) continue;
    let rem = lvl.bombV * dt;
    let dead = false;
    while (rem > 0 && !dead) {
      const h = Math.min(rem, 8);
      b.y += h;
      rem -= h;
      if (b.y > ARENA_H - 12) {
        dead = true;
        break;
      }
      if (
        sl.invuln <= 0 &&
        !s.cheats.god &&
        b.x > sl.x - 16 &&
        b.x < sl.x + 16 &&
        b.y + 10 > SHIP_Y + 2 &&
        b.y < SHIP_Y + 21
      ) {
        dead = true;
        hitPlayer(s, s.active);
        break;
      }
    }
    if (dead) s.bombs.splice(i, 1);
    if (s.phase !== "play") return;
  }
}

/**
 * Advances one fixed tick. `input` drives the active human seat; the bot seat of
 * a VS Bot match is driven by the ported legacy AI instead.
 */
export function stepMatch(s: InvaderMatch, dt: number, input: InputState): void {
  if (s.phase === "over" || s.cleared) return;
  s.time += dt;
  if (s.msgT > 0) s.msgT -= dt;
  if (s.phase === "flip" && s.msgT <= 0) startTurn(s);
  else if (s.phase === "intro" && s.msgT <= 0) s.phase = "play";
  else if (s.phase === "turnend" && s.msgT <= 0) startTurn(s);
  if (s.phase !== "play") return;

  const active = s.active;
  const sl = slotAt(s, active);
  const controls: InputState = s.mode === "bot" && active === 1 ? botThink(s, dt) : { ...input };

  /* Player movement. */
  let move = 0;
  if (controls.left) move -= 1;
  if (controls.right) move += 1;
  if (move) {
    sl.x = clamp(sl.x + move * PLAYER_SPEED * dt, 22, ARENA_W - 22);
    controls.tx = null;
  } else if (controls.tx !== null) {
    const delta = controls.tx - sl.x;
    const step = PLAYER_SPEED * dt;
    sl.x = clamp(sl.x + (Math.abs(delta) <= step ? delta : delta > 0 ? step : -step), 22, ARENA_W - 22);
  }

  /* Fire. */
  sl.cd -= dt;
  if (controls.fire && sl.cd <= 0) {
    sl.cd = s.cheats.rapid ? RAPID_COOLDOWN : FIRE_COOLDOWN;
    spawnBullet(s);
  }

  /* Fleet march. */
  const marchSpeed = fleetSpeed(s.lvl, s.aliveN) * (s.cheats.slow ? 0.4 : 1);
  s.ox += s.dir * marchSpeed * dt;
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let r = 0; r < s.lvl.rows; r += 1) {
    for (let c = 0; c < s.lvl.cols; c += 1) {
      if (!s.lvl.cells[r * s.lvl.cols + c]) continue;
      const cx = cellX(s.lvl, c, s.ox);
      const cy = cellY(s.lvl, r, s.oy);
      if (cx - ENEMY_HW < minX) minX = cx - ENEMY_HW;
      if (cx + ENEMY_HW > maxX) maxX = cx + ENEMY_HW;
      if (cy + ENEMY_HH > maxY) maxY = cy + ENEMY_HH;
    }
  }
  if (s.dir > 0 && maxX >= ARENA_W - 8) {
    s.dir = -1;
    s.oy += s.lvl.descent;
  } else if (s.dir < 0 && minX <= 8) {
    s.dir = 1;
    s.oy += s.lvl.descent;
  }
  if (maxY >= SHIP_Y - 10) {
    breach(s);
    if (s.phase !== "play") return;
  }

  /* Bombs. */
  if (s.cheats.nobombs) s.bombs.length = 0;
  else {
    s.bombT -= dt;
    if (s.bombT <= 0 && s.bombs.length < s.lvl.maxBombs && s.aliveN > 0) {
      dropBomb(s);
      s.bombT = s.lvl.bombInt * (0.55 + nextRandom(s.rng) * 0.9);
    }
  }
  updateBombs(s, dt);
  if (s.phase !== "play") return;
  updateBullets(s, dt);
  if (s.phase !== "play" || s.cleared) return;

  /* Invulnerability and duel turn clock. */
  for (const slot of s.slots) if (slot.invuln > 0) slot.invuln -= dt;
  if (s.mode !== "solo") {
    s.turnT -= dt;
    if (s.turnT <= 0) endTurn(s);
  }
}

/** Short tactical hint for the current match (Hint toggle). */
export function hintLine(s: InvaderMatch): string {
  if (s.phase === "over") {
    if (s.mode === "solo") return s.winner === 0 ? "Run complete. Launch another one." : "Ship down. Replay the level.";
    return s.winner === 2 ? "Draw. Rematch?" : `${slotName(s.mode, s.winner)} wins. Rematch?`;
  }
  if (s.phase === "flip") return "Coin toss: the first turn is decided.";
  if (s.phase === "turnend") return "Turn over: pass the controls.";
  if (s.phase === "intro") {
    return s.mode === "solo"
      ? "Get ready: move with A/D or the pad, hold FIRE to shoot."
      : "Get ready: clear the formation before the turn clock runs out.";
  }
  let lowest = 0;
  for (let r = 0; r < s.lvl.rows; r += 1) {
    for (let c = 0; c < s.lvl.cols; c += 1) {
      if (s.lvl.cells[r * s.lvl.cols + c]) lowest = Math.max(lowest, cellY(s.lvl, r, s.oy));
    }
  }
  if (lowest >= SHIP_Y - 90) return "Formation near the bottom: keep firing, don't let it land.";
  if (s.bombs.length > 0) return "Bomb incoming: step aside, then line up again.";
  if (s.aliveN <= 3) return "Last invaders: the fleet speeds up as it thins.";
  if (s.mode !== "solo" && s.turnT < 5) return "Turn clock almost out: make every shot count.";
  return "Line up under the lowest invader and hold FIRE.";
}
