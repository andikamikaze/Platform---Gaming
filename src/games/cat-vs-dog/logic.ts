/*
 * Pure Cat vs Dog duel rules, projectile physics, bot planner and level
 * helpers, ported 1:1 from Gaming/cat-vs-dog.js. No Phaser, no DOM: shared by
 * the play session, the Phaser scene, the campaign validator and unit tests.
 *
 * The arena is a side view: the cat stands on the left, the dog on the right,
 * a center wall blocks low shots and the wind pushes the ball sideways.
 */

/* ------------------------------- constants ------------------------------- */

export const WORLD_W = 1200;
export const VIEW_W = 900;
export const H = 420;
export const GROUND = 368;
export const BODY_Y = GROUND - 22;
export const BALL_R = 6;
export const HIT_R = 22;
export const GRAV = 360;
export const VEL = 6;
export const WIND_ACC = 6;
export const WIND_MAX = 10;
export const DT = 1 / 120;
export const HP_MAX = 100;
export const CAM_MAX = WORLD_W - VIEW_W;
export const DEFAULT_WALL_X = 600;
export const CHAR_X: Record<Side, number> = { L: 200, R: 1000 };

/* --------------------------------- types --------------------------------- */

export type Side = "L" | "R";
export type Character = "cat" | "dog";
export type RandomFn = () => number;

export const CHAR_OF: Record<Side, Character> = { L: "cat", R: "dog" };
export const NAME_OF: Record<Side, string> = { L: "Cat", R: "Dog" };

export interface AbilityDef {
  label: string;
  cd: number;
}

/** Cat: Nine Lives heals. Dog: Power Bark doubles the next throw. */
export const ABILITY: Record<Character, AbilityDef> = {
  cat: { label: "+22 HP", cd: 4 },
  dog: { label: "Double damage", cd: 3 },
};

export type WindConfig =
  | { mode: "calm" }
  | { mode: "fixed"; value: number }
  | { mode: "range"; max: number }
  | { mode: "cycle"; values: number[] };

export interface ArenaConfig {
  wallH: number;
  wallW: number;
  wallX?: number;
}

export interface AiConfig {
  errA: number;
  errP: number;
  thinkMin: number;
  thinkMax: number;
  ability: boolean;
}

export interface LoadoutConfig {
  /** null = the player picks a character before the duel. */
  char: Character | null;
  ability: boolean;
  autoAim: boolean;
}

export type TargetConfig =
  | { kind: "win" }
  | { kind: "hp"; hp: number }
  | { kind: "turns"; turns: number };

/** One campaign duel scenario, same shape as the legacy LEVELS table. */
export interface DuelLevel {
  id: number;
  name: string;
  arena: ArenaConfig;
  wind: WindConfig;
  setup: { hp: { player: number; bot: number }; first: "player" | "bot" | "random" };
  ai: AiConfig;
  loadout: LoadoutConfig;
  target: TargetConfig;
  endless?: boolean;
}

export interface WallGeom {
  x: number;
  h: number;
  w: number;
}

export const DEFAULT_AI: AiConfig = {
  errA: 2,
  errP: 5,
  thinkMin: 900,
  thinkMax: 1500,
  ability: true,
};

/* ------------------------------- utilities ------------------------------- */

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function otherSide(side: Side): Side {
  return side === "L" ? "R" : "L";
}

export function dirOf(side: Side): number {
  return side === "L" ? 1 : -1;
}

export function charOf(side: Side): Character {
  return CHAR_OF[side];
}

/** Legacy mulberry32 PRNG: deterministic levels and tests, never Math.random. */
export function mulberry32(seed: number): RandomFn {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wall geometry for a level, clamped exactly like the legacy applyLevelArena(). */
export function wallOf(level: DuelLevel): WallGeom {
  const arena = level.arena;
  return {
    x: clamp(Number(arena.wallX) || DEFAULT_WALL_X, 520, 680),
    h: clamp(Number(arena.wallH) || 0, 0, 260),
    w: clamp(Number(arena.wallW) || 16, 8, 30),
  };
}

/* ------------------------------- projectile ------------------------------ */

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export type ShotOutcome = "hit" | "wall" | "ground" | "out";

export interface TerminalResult {
  outcome: ShotOutcome;
  hitSide?: Side;
}

export interface ShotSim extends TerminalResult {
  t: number;
  x: number;
  y: number;
  speed: number;
}

export function throwVel(
  angle: number,
  power: number,
  dir: number,
): { vx: number; vy: number } {
  const a = (angle * Math.PI) / 180;
  return { vx: Math.cos(a) * power * VEL * dir, vy: -Math.sin(a) * power * VEL };
}

export function stepProjectile(p: Projectile, dt: number, wind: number): Projectile {
  return {
    x: p.x + p.vx * dt,
    y: p.y + p.vy * dt,
    vx: p.vx + wind * WIND_ACC * dt,
    vy: p.vy + GRAV * dt,
  };
}

export function originOf(side: Side): { x: number; y: number } {
  return { x: CHAR_X[side] + 20 * dirOf(side), y: BODY_Y - 10 };
}

/** First thing the ball touches: the wall, a character, the ground or off-screen. */
export function terminalAt(
  p: Projectile,
  t: number,
  from: Side,
  wall: WallGeom,
): TerminalResult | null {
  if (
    wall.h > 0 &&
    p.x > wall.x - wall.w / 2 - BALL_R &&
    p.x < wall.x + wall.w / 2 + BALL_R &&
    p.y > GROUND - wall.h - BALL_R
  ) {
    return { outcome: "wall" };
  }
  const sides: readonly Side[] = ["L", "R"];
  for (const side of sides) {
    if (side === from && t < 0.25) continue; // do not hit yourself on release
    const dx = p.x - CHAR_X[side];
    const dy = p.y - BODY_Y;
    if (dx * dx + dy * dy < HIT_R * HIT_R) return { outcome: "hit", hitSide: side };
  }
  if (p.y >= GROUND - 4) return { outcome: "ground" };
  if (p.x < -60 || p.x > WORLD_W + 60) return { outcome: "out" };
  return null;
}

/** Fixed-step flight simulation; the scene animates the very same steps. */
export function simulateShot(
  from: Side,
  angle: number,
  power: number,
  wind: number,
  wall: WallGeom,
): ShotSim {
  const origin = originOf(from);
  const velocity = throwVel(angle, power, dirOf(from));
  let p: Projectile = { x: origin.x, y: origin.y, vx: velocity.vx, vy: velocity.vy };
  let t = 0;
  for (let i = 0; i < 1500; i += 1) {
    p = stepProjectile(p, DT, wind);
    t += DT;
    const terminal = terminalAt(p, t, from, wall);
    if (terminal) return { ...terminal, t, x: p.x, y: p.y, speed: Math.hypot(p.vx, p.vy) };
  }
  return { outcome: "out", t, x: p.x, y: p.y, speed: Math.hypot(p.vx, p.vy) };
}

/**
 * Bot / auto-aim planner: binary-search the power for a few candidate angles
 * and return the first shot that lands on the opponent. errA/errP wobble the
 * result so the bot stays beatable; 0 is a precise auto-aim.
 */
export function planShot(
  from: Side,
  wind: number,
  errA: number,
  errP: number,
  rand: RandomFn,
  wall: WallGeom,
): { angle: number; power: number } {
  const target = CHAR_X[otherSide(from)];
  const dir = dirOf(from);
  const base = 44 + Math.floor(rand() * 14);
  const candidates = [base, 45, 52, 38, 58, 33, 62, 42];
  let bestA = base;
  let bestP = 60;

  for (const angle of candidates) {
    let lo = 20;
    let hi = 100;
    let best = 60;
    let found = false;
    for (let i = 0; i < 28; i += 1) {
      const mid = (lo + hi) / 2;
      const r = simulateShot(from, angle, mid, wind, wall);
      if (r.outcome === "hit" && r.hitSide === otherSide(from)) {
        best = mid;
        found = true;
        break;
      }
      if (dir === 1 ? r.x < target : r.x > target) lo = mid;
      else hi = mid;
      best = mid;
    }
    bestA = angle;
    bestP = best;
    const chk = simulateShot(from, angle, best, wind, wall);
    if (found || (chk.outcome === "hit" && chk.hitSide === otherSide(from))) break;
  }

  return {
    angle: clamp(Math.round(bestA + (rand() * 2 - 1) * errA), 10, 85),
    power: clamp(Math.round(bestP + (rand() * 2 - 1) * errP), 20, 100),
  };
}

/* --------------------------------- wind ---------------------------------- */

/** Legacy newWind(): calm/fixed/cycle follow the level, range is random per turn. */
export function windValue(
  cfg: WindConfig,
  step: number,
  rand: RandomFn,
  noWind = false,
): { value: number; step: number } {
  if (noWind) return { value: 0, step };
  if (cfg.mode === "calm") return { value: 0, step };
  if (cfg.mode === "fixed") {
    return { value: clamp(Number(cfg.value) || 0, -WIND_MAX, WIND_MAX), step };
  }
  if (cfg.mode === "cycle" && cfg.values.length > 0) {
    const value = Number(cfg.values[step % cfg.values.length]) || 0;
    return { value: clamp(value, -WIND_MAX, WIND_MAX), step: step + 1 };
  }
  const cap =
    cfg.mode === "range" && Number.isFinite(Number(cfg.max))
      ? clamp(Number(cfg.max), 0, WIND_MAX)
      : WIND_MAX;
  if (rand() < 0.15) return { value: 0, step }; // occasionally calm
  const speed = Math.round(rand() * cap * 10) / 10;
  return { value: (rand() < 0.5 ? -1 : 1) * speed, step };
}

/* -------------------------------- duel state ----------------------------- */

export type DuelPhase = "pick" | "aim" | "fly" | "over";

export interface DuelEvent {
  id: number;
  type: "hit" | "heal" | "charge" | "wall" | "ground" | "out";
  side?: Side;
  dmg?: number;
  amount?: number;
  x?: number;
  y?: number;
}

export interface ShotDef {
  id: number;
  from: Side;
  angle: number;
  power: number;
  wind: number;
}

export interface DuelState {
  seq: number;
  shotN: number;
  evN: number;
  phase: DuelPhase;
  /** sideOf[0] is the player, sideOf[1] the bot; null while picking. */
  sideOf: [Side, Side] | null;
  hp: Record<Side, number>;
  maxHp: Record<Side, number>;
  cd: Record<Side, number>;
  charged: Record<Side, boolean>;
  turn: Side;
  wind: number;
  windStep: number;
  shot: ShotDef | null;
  lastEvent: DuelEvent | null;
  winner: Side | null;
}

export interface CheatFlags {
  god: boolean;
  ohko: boolean;
  noWind: boolean;
  fullAim: boolean;
  ready: boolean;
  botMiss: boolean;
}

export const NO_CHEATS: CheatFlags = {
  god: false,
  ohko: false,
  noWind: false,
  fullAim: false,
  ready: false,
  botMiss: false,
};

export interface ResolveEnv {
  level: DuelLevel;
  cheats?: CheatFlags;
  rand?: RandomFn;
}

export function freshDuelState(): DuelState {
  return {
    seq: 0,
    shotN: 0,
    evN: 0,
    phase: "pick",
    sideOf: null,
    hp: { L: HP_MAX, R: HP_MAX },
    maxHp: { L: HP_MAX, R: HP_MAX },
    cd: { L: 0, R: 0 },
    charged: { L: false, R: false },
    turn: "L",
    wind: 0,
    windStep: 0,
    shot: null,
    lastEvent: null,
    winner: null,
  };
}

export function pickSide(char: Character): Side {
  return char === "dog" ? "R" : "L";
}

/** Starts a duel on the given sides with the level HP / first-turn setup. */
export function beginDuel(
  level: DuelLevel,
  sides: [Side, Side],
  firstMode: "player" | "bot" | "random" = "player",
  rand: RandomFn = Math.random,
): DuelState {
  const state = freshDuelState();
  state.phase = "aim";
  state.sideOf = [sides[0], sides[1]];
  const my = sides[0];
  const foe = sides[1];
  state.maxHp = { L: HP_MAX, R: HP_MAX };
  state.maxHp[my] = clamp(Math.floor(Number(level.setup.hp.player) || HP_MAX), 1, 999);
  state.maxHp[foe] = clamp(Math.floor(Number(level.setup.hp.bot) || HP_MAX), 1, 999);
  state.hp = { ...state.maxHp };
  state.turn =
    firstMode === "bot" ? foe : firstMode === "random" ? (rand() < 0.5 ? my : foe) : my;
  const wind = windValue(level.wind, 0, rand, false);
  state.wind = wind.value;
  state.windStep = wind.step;
  return state;
}

export function damageFor(speed: number, charged: boolean): number {
  const base = Math.min(32, 12 + Math.floor(speed / 40));
  return charged ? base * 2 : base;
}

/** Ability is always available to the bot; the player follows the loadout. */
export function abilityAllowed(
  level: DuelLevel,
  side: Side,
  playerSide: Side | undefined,
): boolean {
  if (!playerSide || side !== playerSide) return true;
  return level.loadout.ability !== false;
}

export function autoAimAllowed(level: DuelLevel): boolean {
  return level.loadout.autoAim !== false;
}

/** Opens a throw: stores the shot and switches to the fly phase. */
export function beginShot(state: DuelState, side: Side, angle: number, power: number): DuelState {
  state.shot = { id: state.shotN + 1, from: side, angle, power, wind: state.wind };
  state.shotN += 1;
  state.phase = "fly";
  state.seq += 1;
  return state;
}

/** Applies one ability for actor 0 (player) or 1 (bot). */
export function applyAbility(state: DuelState, actor: 0 | 1, env: ResolveEnv): DuelState {
  if (state.phase !== "aim" || !state.sideOf) return state;
  const side = state.sideOf[actor];
  if (state.turn !== side) return state;
  const character = charOf(side);
  const ability = ABILITY[character];
  const cheats = env.cheats ?? NO_CHEATS;
  const ready = state.cd[side] <= 0 || (cheats.ready && side === state.sideOf[0]);
  if (!ready) return state;
  if (actor === 0 && !abilityAllowed(env.level, side, state.sideOf[0])) return state;

  if (character === "cat") {
    const cap = state.maxHp[side];
    if (state.hp[side] >= cap) return state;
    const amount = Math.min(22, cap - state.hp[side]);
    state.hp[side] += amount;
    state.lastEvent = { id: state.evN + 1, type: "heal", side, amount };
  } else {
    if (state.charged[side]) return state;
    state.charged[side] = true;
    state.lastEvent = { id: state.evN + 1, type: "charge", side };
  }
  state.evN += 1;
  state.cd[side] = ability.cd;
  state.seq += 1;
  return state;
}

/**
 * Resolves a finished flight: damage, knock-out, turn swap, cooldown tick and
 * a fresh wind. Mutates and returns the state (the single rules reducer).
 */
export function resolveShot(state: DuelState, sim: ShotSim, env: ResolveEnv): DuelState {
  if (state.phase !== "fly" || !state.shot) return state;
  const shot = state.shot;
  state.shot = null;
  const wasCharged = state.charged[shot.from];
  state.charged[shot.from] = false;
  const cheats = env.cheats ?? NO_CHEATS;
  const playerSide = state.sideOf?.[0];
  let ended = false;

  if (sim.outcome === "hit" && sim.hitSide) {
    const target = sim.hitSide;
    let dmg = damageFor(sim.speed, wasCharged);
    if (cheats.ohko && shot.from === playerSide) dmg = 999;
    if (cheats.god && target === playerSide) dmg = 0;
    state.hp[target] = Math.max(0, state.hp[target] - dmg);
    state.lastEvent = { id: state.evN + 1, type: "hit", side: target, dmg };
    state.evN += 1;
    if (state.hp[target] <= 0) {
      state.phase = "over";
      state.winner = otherSide(target);
      ended = true;
    }
  } else {
    state.lastEvent = {
      id: state.evN + 1,
      type: sim.outcome,
      x: Math.round(sim.x),
      y: Math.round(sim.y),
    };
    state.evN += 1;
  }

  if (!ended) {
    state.turn = otherSide(shot.from);
    state.cd[state.turn] = Math.max(0, state.cd[state.turn] - 1);
    const wind = windValue(env.level.wind, state.windStep, env.rand ?? Math.random, cheats.noWind);
    state.wind = wind.value;
    state.windStep = wind.step;
    state.phase = "aim";
  }
  state.seq += 1;
  return state;
}

export function targetText(target: TargetConfig): string {
  if (target.kind === "hp") return `Win with HP \u2265 ${target.hp} left`;
  if (target.kind === "turns") return `Win in \u2264 ${target.turns} throws`;
  return "Win the duel";
}

export function targetShort(target: TargetConfig): string {
  if (target.kind === "hp") return `HP \u2265 ${target.hp}`;
  if (target.kind === "turns") return `\u2264 ${target.turns} throws`;
  return "Win duel";
}

/* ---------------------------- level validation --------------------------- */

/** Structural problems with a duel scenario (empty = valid). */
export function levelProblems(level: DuelLevel): string[] {
  const problems: string[] = [];
  const finite = (value: number): boolean => Number.isFinite(value);
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");

  const arena = level.arena;
  if (!finite(arena.wallH) || arena.wallH < 0 || arena.wallH > 260) {
    problems.push(`Wall height ${arena.wallH} is out of range.`);
  }
  if (!finite(arena.wallW) || arena.wallW < 8 || arena.wallW > 30) {
    problems.push(`Wall width ${arena.wallW} is out of range.`);
  }
  if (arena.wallX !== undefined && (!finite(arena.wallX) || arena.wallX < 520 || arena.wallX > 680)) {
    problems.push(`Wall x ${arena.wallX} is out of range.`);
  }

  const wind = level.wind;
  if (wind.mode === "fixed" && (!finite(wind.value) || Math.abs(wind.value) > WIND_MAX)) {
    problems.push(`Fixed wind ${wind.value} is out of range.`);
  } else if (wind.mode === "range" && (!finite(wind.max) || wind.max < 0 || wind.max > WIND_MAX)) {
    problems.push(`Wind range ${wind.max} is out of range.`);
  } else if (wind.mode === "cycle") {
    if (wind.values.length === 0) problems.push("Wind cycle has no values.");
    for (const value of wind.values) {
      if (!finite(value) || Math.abs(value) > WIND_MAX) {
        problems.push(`Wind cycle value ${value} is out of range.`);
      }
    }
  }

  const hp = level.setup.hp;
  if (!finite(hp.player) || hp.player < 1 || hp.player > 999) problems.push("Player HP is out of range.");
  if (!finite(hp.bot) || hp.bot < 1 || hp.bot > 999) problems.push("Bot HP is out of range.");
  if (!["player", "bot", "random"].includes(level.setup.first)) problems.push("Unknown first turn.");

  const ai = level.ai;
  if (!finite(ai.errA) || ai.errA < 0 || ai.errA > 60) problems.push(`AI angle error ${ai.errA} is out of range.`);
  if (!finite(ai.errP) || ai.errP < 0 || ai.errP > 60) problems.push(`AI power error ${ai.errP} is out of range.`);
  if (!finite(ai.thinkMin) || ai.thinkMin < 0) problems.push("AI thinkMin is invalid.");
  if (!finite(ai.thinkMax) || ai.thinkMax < ai.thinkMin) problems.push("AI thinkMax is below thinkMin.");

  const loadout = level.loadout;
  if (loadout.char !== null && loadout.char !== "cat" && loadout.char !== "dog") {
    problems.push("Loadout character must be cat, dog or null.");
  }

  const target = level.target;
  if (target.kind === "hp" && (!finite(target.hp) || target.hp < 1 || target.hp > 999)) {
    problems.push(`Target HP ${target.hp} is out of range.`);
  }
  if (target.kind === "turns" && (!Number.isInteger(target.turns) || target.turns < 1 || target.turns > 999)) {
    problems.push(`Target turns ${target.turns} is out of range.`);
  }
  return problems;
}

/**
 * Fairness check: the bot-level planner, with zero error, finds a shot from
 * the left side that reaches the opponent for this level's winds.
 */
export function canReachOpponent(level: DuelLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  const wall = wallOf(level);
  const winds: number[] = [0];
  const wind = level.wind;
  if (wind.mode === "fixed") winds.push(clamp(wind.value, -WIND_MAX, WIND_MAX));
  else if (wind.mode === "range") {
    winds.push(clamp(wind.max, 0, WIND_MAX), -clamp(wind.max, 0, WIND_MAX));
  } else if (wind.mode === "cycle") {
    for (const value of wind.values.slice(0, 2)) winds.push(clamp(value, -WIND_MAX, WIND_MAX));
  }
  for (const windSample of winds) {
    const seed = ((level.id || 1) * 2654435761 + Math.round(windSample * 100)) >>> 0;
    const plan = planShot("L", windSample, 0, 0, mulberry32(seed), wall);
    const sim = simulateShot("L", plan.angle, plan.power, windSample, wall);
    if (sim.outcome === "hit" && sim.hitSide === "R") return true;
  }
  return false;
}
