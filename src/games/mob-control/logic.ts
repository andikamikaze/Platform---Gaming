/*
 * Pure Mob Control rules and simulation, ported from Gaming/mob-control.js.
 * No Phaser, no DOM: shared by the scene, the level campaign and the tests.
 *
 * Two cannons (bottom = player, top = bot) stream mobs toward the enemy base.
 * Gates at mid-field clone (x2/x3), birth (+5/+10) or eat (-3) mobs. Mobs steer
 * into nearby enemy troops and trade hits on contact; mobs and bullets damage
 * the opposing base, and the first base to fall loses. Sudden death drains both
 * bases after the configured time so a passive match cannot stall.
 */
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";

export const VIEW_W = 400;
export const VIEW_H = 560;
export const GATE_Y = 300;
/** Cannon rail Y per side: side 0 is the bottom, side 1 the top. */
export const RAIL = [482, 78] as const;
/** Forward direction per side. */
export const DIR = [-1, 1] as const;
/** Base damage line per side. */
export const BASE_LINE = [506, 54] as const;
export const TURRET_Y = [500, 58] as const;
export const TURRET_X = [140, 260] as const;
/** Performance cap and online snapshot size. */
export const MAX_UNITS = 200;
export const OPENING = 3;
export const SUDDEN_T = 150;
export const SUDDEN_DPS = 3;
export const SPEED_MOB = 92;
export const SPEED_CHAMP = 78;
export const SPEED_BULLET = 150;
export const SPEED_CANNON = 150;
/** Mob aggro: detection radius and steering weight toward the nearest enemy ahead. */
export const AGGRO_R = 120;
export const STEER = 0.5;
export const FIRE_INT = 0.3;
export const CHAMP_CD = 12;
export const CHAMP_LEFT = 3;
export const GATE_HW = 34;

export type Side = 0 | 1;
export type GateOp = "x2" | "x3" | "add5" | "add10" | "sub3";

export const GATE_LABEL: Record<GateOp, string> = {
  x2: "\u00d72",
  x3: "\u00d73",
  add5: "+5",
  add10: "+10",
  sub3: "\u22123",
};
export const GATE_WEIGHT: Record<GateOp, number> = {
  x3: 3.2,
  x2: 2.2,
  add10: 2.6,
  add5: 1.6,
  sub3: -5,
};
export const GATE_OPS: readonly GateOp[] = ["x2", "x3", "add5", "add10", "sub3"];
export const SIDE_NAME = ["BLUE", "RED"] as const;
export const SIDE_COL = ["#38bdf8", "#fb7185"] as const;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function other(side: Side): Side {
  return side === 0 ? 1 : 0;
}

/** Legacy mulberry32 seeded RNG. */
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

export function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = (random() * (i + 1)) | 0;
    const swap = items[i];
    const otherItem = items[j];
    if (swap === undefined || otherItem === undefined) continue;
    items[i] = otherItem;
    items[j] = swap;
  }
  return items;
}

/* ------------------------------- level shape ------------------------------- */

export interface GateDef {
  op: GateOp;
  baseX: number;
  /** Horizontal slide amplitude. */
  range: number;
  omega: number;
  phase: number;
}

export interface LevelMods {
  playerFire?: number;
  champLeft?: number;
  champCd?: number;
  opening?: number;
  sudden?: number;
}

/**
 * One Mob Control level. Extends the shared puzzle envelope with the legacy
 * arcade tuning fields; `objective` is target-score against the enemy base.
 */
export interface MobLevel extends PuzzleLevelData {
  name: string;
  /** Enemy base HP (both bases start with it). */
  hp: number;
  /** Turret fire interval. */
  turretEvery: number;
  /** Bot accuracy / tempo, 0-1. */
  skill: number;
  /** Bot cannon fire interval. */
  botFire: number;
  /** 0 = player fires first, 1 = bot gets the opening head start. */
  first: Side;
  seed: number;
  gates: GateDef[];
  mods?: LevelMods;
  endless?: boolean;
}

export interface SimConfig {
  hp: number;
  turretEvery: number;
  skill: number;
  botFire: number;
  gates: GateDef[];
  seed: number;
  mods?: LevelMods;
}

export interface CheatState {
  god: boolean;
  freeze: boolean;
  rapid: boolean;
  infchamp: boolean;
  slowmo: boolean;
  power: boolean;
}

export const DEFAULT_MODS: Required<LevelMods> = {
  playerFire: FIRE_INT,
  champLeft: CHAMP_LEFT,
  champCd: CHAMP_CD,
  opening: OPENING,
  sudden: SUDDEN_T,
};

/* -------------------------------- sim state -------------------------------- */

export interface Cannon {
  x: number;
  aim: number;
  left: number;
  cd: number;
  fireT: number;
}

export interface Bot {
  decideT: number;
  gate: number;
  jit: number;
  cycleT: number;
  on: boolean;
}

export interface InputState {
  move: number;
  aim: number;
  firing: boolean;
}

export interface BotOutput extends InputState {
  champ: boolean;
}

export interface Unit {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  side: Side;
  dir: number;
  champ: boolean;
  hp: number;
  r: number;
  gated: boolean;
  cc: number;
  dead: boolean;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: Side;
  dead: boolean;
}

export type SimPhase = "ready" | "opening" | "battle" | "end";

export interface Sim {
  li: number;
  cfg: SimConfig;
  rnd: () => number;
  first: Side;
  pvp: boolean;
  cheats: CheatState | null;
  mySide: Side;
  phase: SimPhase;
  t: number;
  openT: number;
  winner: Side | null;
  mods: Required<LevelMods>;
  hp: [number, number];
  score: [number, number];
  baseScore: [number, number];
  gates: GateState[];
  units: Unit[];
  bullets: Bullet[];
  uid: number;
  bid: number;
  cannons: [Cannon, Cannon];
  inputs: [InputState, InputState];
  bots: [Bot, Bot];
  turretT: [number, number];
}

export interface GateState extends GateDef {
  x: number;
  budget: number;
}

export interface SimOptions {
  score?: [number, number];
  first?: Side;
  cheats?: CheatState | null;
  mySide?: Side;
}

function mkCannon(left: number): Cannon {
  return { x: 200, aim: 0, left, cd: 0, fireT: 0 };
}

function mkBot(): Bot {
  return { decideT: 0, gate: 0, jit: 0, cycleT: 0, on: true };
}

function mkInput(): InputState {
  return { move: 0, aim: 0, firing: false };
}

export function createSim(li: number, cfg: SimConfig, seed: number, opts: SimOptions = {}): Sim {
  const score = opts.score ?? [0, 0];
  const mods: Required<LevelMods> = { ...DEFAULT_MODS, ...(cfg.mods ?? {}) };
  return {
    li,
    cfg,
    rnd: rng(seed),
    first: opts.first ?? 0,
    pvp: false,
    cheats: opts.cheats ?? null,
    mySide: opts.mySide ?? 0,
    phase: "ready",
    t: 0,
    openT: mods.opening,
    winner: null,
    mods,
    hp: [cfg.hp, cfg.hp],
    score: [score[0], score[1]],
    baseScore: [score[0], score[1]],
    gates: cfg.gates.map((gate) => ({ ...gate, x: gate.baseX, budget: 3 })),
    units: [],
    bullets: [],
    uid: 1,
    bid: 1,
    cannons: [mkCannon(mods.champLeft), mkCannon(mods.champLeft)],
    inputs: [mkInput(), mkInput()],
    bots: [mkBot(), mkBot()],
    turretT: [1.0, 1.4],
  };
}

/* ------------------------------ world helpers ------------------------------ */

export function spawnMob(
  sim: Sim,
  side: Side,
  champ: boolean,
  x: number,
  y: number,
  dx: number,
  dy: number,
  gated: boolean,
): void {
  if (sim.units.length >= MAX_UNITS) return;
  sim.units.push({
    id: sim.uid++,
    x,
    y,
    dx,
    dy,
    side,
    dir: DIR[side],
    champ,
    hp: champ ? 3 : 1,
    r: champ ? 12 : 6.5,
    gated,
    cc: 0,
    dead: false,
  });
}

export function fireCannon(sim: Sim, side: Side, champ: boolean): void {
  const cannon = sim.cannons[side];
  spawnMob(
    sim,
    side,
    champ,
    cannon.x,
    RAIL[side] + DIR[side] * 22,
    Math.sin(cannon.aim),
    DIR[side] * Math.cos(cannon.aim),
    false,
  );
}

export function tryChamp(sim: Sim, side: Side): boolean {
  if (sim.phase !== "opening" && sim.phase !== "battle") return false;
  if (sim.phase === "opening" && sim.first !== side) return false;
  const cannon = sim.cannons[side];
  const cheats = sim.cheats;
  const infinite = Boolean(cheats?.infchamp) && side === sim.mySide;
  if (!infinite && (cannon.left <= 0 || cannon.cd > 0)) return false;
  fireCannon(sim, side, true);
  if (!infinite) {
    cannon.left -= 1;
    cannon.cd = sim.mods.champCd;
  }
  return true;
}

export function homeDir(sim: Sim, unit: Unit): readonly [number, number] {
  const tx = 130 + sim.rnd() * 140;
  const ty = BASE_LINE[other(unit.side)];
  const hx = tx - unit.x;
  const hy = ty - unit.y;
  const n = Math.hypot(hx, hy) || 1;
  return [hx / n, hy / n];
}

/*
 * A gate is a troop factory: x2/x3 clone the mob, +5/+10 birth extra troops,
 * -3 eats mobs per second (budget regenerates, the gate fades while recharging).
 */
export function hitGate(sim: Sim, unit: Unit, gate: GateState): void {
  unit.gated = true;
  const random = sim.rnd;
  if (gate.op === "sub3" && gate.budget >= 1) {
    gate.budget -= 1;
    unit.dead = true;
    return;
  }
  const [hx, hy] = homeDir(sim, unit);
  if (gate.op !== "sub3") {
    const n =
      gate.op === "x2" ? 1 : gate.op === "x3" ? 2 : gate.op === "add5" ? 5 : gate.op === "add10" ? 10 : 0;
    const baseAng = Math.atan2(hx, hy * unit.dir);
    for (let i = 0; i < n; i += 1) {
      if (sim.units.length >= MAX_UNITS) break;
      const ang = baseAng + (i - (n - 1) / 2) * 0.06 + (random() - 0.5) * 0.05;
      const px = gate.x + (i - (n - 1) / 2) * 7 + (random() - 0.5) * 6;
      spawnMob(
        sim,
        unit.side,
        false,
        px,
        GATE_Y + unit.dir * 8,
        Math.sin(ang),
        unit.dir * Math.cos(ang),
        true,
      );
    }
  }
  unit.dx = hx;
  unit.dy = hy;
}

/*
 * Bot: aims at the best positive gate, follows it and fires in bursts.
 * `skill` drives accuracy and tempo. The same routine is the reference
 * player used to prove campaign levels solvable.
 */
export function botThink(sim: Sim, side: Side, dt: number, skill: number): BotOutput {
  const bot = sim.bots[side];
  const cannon = sim.cannons[side];
  const random = sim.rnd;
  bot.decideT -= dt;
  if (bot.decideT <= 0) {
    bot.decideT = 0.7 + random() * 0.6;
    let best = 0;
    let bestWeight = -1e9;
    sim.gates.forEach((gate, index) => {
      const weight = (GATE_WEIGHT[gate.op] || 0) + random() * 0.6;
      if (weight > bestWeight) {
        bestWeight = weight;
        best = index;
      }
    });
    bot.gate = best;
    bot.jit = (random() - 0.5) * (0.22 - 0.16 * skill);
  }
  bot.cycleT -= dt;
  if (bot.cycleT <= 0) {
    bot.on = !bot.on;
    bot.cycleT = bot.on ? 0.9 + 0.9 * skill : 1.5 - 1.05 * skill;
  }
  const gate = sim.gates[bot.gate];
  if (!gate) return { move: 0, aim: 0, firing: false, champ: false };
  const diff = gate.x - cannon.x;
  const move = Math.abs(diff) <= 7 ? 0 : Math.sign(diff);
  const forward = (GATE_Y - RAIL[side]) * DIR[side];
  const aim = clamp(Math.atan2(gate.x + (random() - 0.5) * 10 - cannon.x, forward) + bot.jit, -1.02, 1.02);
  const champ = bot.on && cannon.left > 0 && cannon.cd <= 0 && random() < dt * 0.25;
  return { move, aim, firing: bot.on, champ };
}

/* --------------------------------- stepping -------------------------------- */

/** Nearest living enemy of `side` to a point, or null when the field is clear. */
export function nearestEnemy(sim: Sim, x: number, y: number, side: Side): Unit | null {
  let target: Unit | null = null;
  let bestD2 = Infinity;
  for (const unit of sim.units) {
    if (unit.dead || unit.side === side) continue;
    const dx = unit.x - x;
    const dy = unit.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      target = unit;
    }
  }
  return target;
}

/*
 * Troops engage each other: a mob steers toward the nearest enemy inside
 * AGGRO_R that lies ahead of its heading. The base stays the fallback target,
 * so the stream keeps advancing when the field ahead is clear.
 */
export function seekDir(sim: Sim, unit: Unit): readonly [number, number] {
  let target: Unit | null = null;
  let bestD2 = AGGRO_R * AGGRO_R;
  for (const enemy of sim.units) {
    if (enemy.dead || enemy.side === unit.side) continue;
    const ex = enemy.x - unit.x;
    const ey = enemy.y - unit.y;
    if (ex * unit.dx + ey * unit.dy <= 0) continue;
    const d2 = ex * ex + ey * ey;
    if (d2 < bestD2) {
      bestD2 = d2;
      target = enemy;
    }
  }
  if (!target) return [unit.dx, unit.dy];
  const tx = target.x - unit.x;
  const ty = target.y - unit.y;
  const tn = Math.hypot(tx, ty) || 1;
  const mx = unit.dx * (1 - STEER) + (tx / tn) * STEER;
  const my = unit.dy * (1 - STEER) + (ty / tn) * STEER;
  const mn = Math.hypot(mx, my) || 1;
  return [mx / mn, my / mn];
}

export function stepSim(sim: Sim, dt: number, maxSub = 0.02): void {
  if (sim.phase === "ready" || sim.phase === "end") return;
  let remaining = dt;
  while (remaining > 1e-9 && sim.phase !== "end") {
    const sub = Math.min(remaining, maxSub);
    remaining -= sub;
    sim.t += sub;
    if (sim.phase === "opening") {
      sim.openT -= sub;
      if (sim.openT <= 0) {
        sim.openT = 0;
        sim.phase = "battle";
      }
    }
    const cheats = sim.cheats;
    /* Gates slide left-right (sinusoidal, each inside its own lane). */
    for (const gate of sim.gates) {
      gate.x = gate.baseX + Math.sin(sim.t * gate.omega + gate.phase) * gate.range;
      gate.budget = Math.min(3, gate.budget + 3 * sub);
    }
    /* Cannons: slide the rail, aim, fire (in the opening only the coin-toss winner). */
    for (const side of [0, 1] as const) {
      const cannon = sim.cannons[side];
      const input = sim.inputs[side];
      cannon.x = clamp(cannon.x + input.move * SPEED_CANNON * sub, 46, 354);
      cannon.aim = clamp(input.aim, -1.05, 1.05);
      cannon.cd = Math.max(0, cannon.cd - sub);
      cannon.fireT -= sub;
      const mine = side === sim.mySide;
      const allowed =
        (sim.phase === "battle" || sim.first === side) &&
        input.firing &&
        !(cheats?.freeze && side !== sim.mySide);
      if (allowed && cannon.fireT <= 0) {
        fireCannon(sim, side, false);
        cannon.fireT =
          mine && cheats?.rapid ? 0.1 : side === 1 && !sim.pvp ? sim.cfg.botFire : sim.mods.playerFire;
      }
    }
    /* Both base turrets: each barrel auto-aims at its nearest enemy. */
    for (const side of [0, 1] as const) {
      sim.turretT[side] -= sub;
      if (sim.turretT[side] <= 0) {
        sim.turretT[side] = sim.cfg.turretEvery;
        if (sim.phase === "battle" && !(cheats?.freeze && side !== sim.mySide)) {
          for (const tx of TURRET_X) {
            const target = nearestEnemy(sim, tx, TURRET_Y[side], side);
            if (!target) continue;
            const dx = target.x - tx;
            const dy = target.y - TURRET_Y[side];
            const d = Math.hypot(dx, dy) || 1;
            sim.bullets.push({
              id: sim.bid++,
              x: tx,
              y: TURRET_Y[side],
              vx: (dx / d) * SPEED_BULLET,
              vy: (dy / d) * SPEED_BULLET,
              owner: side,
              dead: false,
            });
          }
        }
      }
    }
    /* Mobs: steer at nearby enemies, fly, trigger a gate while crossing, then home in on the enemy base. */
    for (const unit of sim.units) {
      if (unit.dead) continue;
      const speed = unit.champ ? SPEED_CHAMP : SPEED_MOB;
      const prevY = unit.y;
      const [mx, my] = seekDir(sim, unit);
      unit.x += mx * speed * sub;
      unit.y += my * speed * sub;
      unit.cc = Math.max(0, unit.cc - sub);
      if (!unit.gated) {
        const crossed =
          unit.dir < 0 ? prevY > GATE_Y && unit.y <= GATE_Y : prevY < GATE_Y && unit.y >= GATE_Y;
        if (crossed) {
          for (const gate of sim.gates) {
            if (Math.abs(unit.x - gate.x) <= GATE_HW) {
              hitGate(sim, unit, gate);
              break;
            }
          }
        }
      }
    }
    for (const bullet of sim.bullets) {
      bullet.x += bullet.vx * sub;
      bullet.y += bullet.vy * sub;
    }
    /* Bullets vs enemy mobs. */
    for (const bullet of sim.bullets) {
      if (bullet.dead) continue;
      for (const unit of sim.units) {
        if (unit.dead || unit.side === bullet.owner) continue;
        const dx = bullet.x - unit.x;
        const dy = bullet.y - unit.y;
        const rr = unit.r + 3.5;
        if (dx * dx + dy * dy < rr * rr) {
          bullet.dead = true;
          unit.hp -= 1;
          if (unit.hp <= 0) unit.dead = true;
          break;
        }
      }
    }
    /* Mob vs mob: both lose 1 HP (champions have 3). */
    for (let i = 0; i < sim.units.length; i += 1) {
      const a = sim.units[i];
      if (!a || a.dead || a.cc > 0) continue;
      for (let j = i + 1; j < sim.units.length; j += 1) {
        const b = sim.units[j];
        if (!b || b.dead || b.cc > 0 || b.side === a.side) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < rr * rr) {
          a.hp -= 1;
          b.hp -= 1;
          a.cc = 0.3;
          b.cc = 0.3;
          if (a.hp <= 0) a.dead = true;
          if (b.hp <= 0) b.dead = true;
          const d = Math.sqrt(d2) || 1;
          const push = (rr - d) / 2 + 1;
          a.x += (dx / d) * push;
          a.y += (dy / d) * push;
          b.x -= (dx / d) * push;
          b.y -= (dy / d) * push;
          if (a.dead || a.cc > 0) break;
        }
      }
    }
    /* Base impact and cleanup. */
    for (const unit of sim.units) {
      if (unit.dead) continue;
      const line = BASE_LINE[other(unit.side)];
      const hit = unit.dir < 0 ? unit.y <= line : unit.y >= line;
      if (hit) {
        unit.dead = true;
        let dmg = unit.champ ? 6 : 1;
        if (cheats?.power && unit.side === sim.mySide) dmg *= 5;
        if (cheats?.god && other(unit.side) === sim.mySide) dmg = 0;
        sim.hp[other(unit.side)] -= dmg;
        sim.score[unit.side] += dmg;
      } else if (unit.x < -24 || unit.x > VIEW_W + 24 || unit.y < -24 || unit.y > VIEW_H + 24) {
        unit.dead = true;
      }
    }
    sim.units = sim.units.filter((unit) => !unit.dead);
    sim.bullets = sim.bullets.filter(
      (bullet) =>
        !bullet.dead &&
        bullet.x > -10 &&
        bullet.x < VIEW_W + 10 &&
        bullet.y > -10 &&
        bullet.y < VIEW_H + 10,
    );
    /* Sudden death avoids a stalemate between two passive players. */
    if (sim.t > sim.mods.sudden) {
      for (const side of [0, 1] as const) {
        if (!(cheats?.god && side === sim.mySide)) sim.hp[side] -= SUDDEN_DPS * sub;
      }
    }
    if (sim.hp[0] <= 0 || sim.hp[1] <= 0) {
      sim.phase = "end";
      sim.winner = sim.hp[1] <= 0 ? 0 : 1;
      sim.score[sim.winner] += 200 + Math.round((Math.max(0, sim.hp[sim.winner]) / sim.cfg.hp) * 100);
    }
  }
}

/* ------------------------------ level helpers ------------------------------ */

export function levelToCfg(level: MobLevel): SimConfig {
  return {
    hp: level.hp,
    turretEvery: level.turretEvery,
    skill: level.skill,
    botFire: level.botFire,
    gates: level.gates.map((gate) => ({ ...gate })),
    seed: level.seed >>> 0,
    mods: level.mods ? { ...level.mods } : undefined,
  };
}

/*
 * Proves a configuration is beatable with a headless reference player
 * (skill 0.92) against the level bot. `first` is the worst case by default:
 * the enemy fires first. One deterministic run is brittle in a chaotic
 * real-time battle, so "beatable" means any of a few derived RNG streams wins.
 */
export function isSolvable(cfg: SimConfig, seed: number, first: Side = 1, maxSeconds = 240): boolean {
  const salts = [0, 0x9e37, 0x51ed];
  return salts.some((salt) => {
    const sim = createSim(0, cfg, (seed ^ salt) >>> 0, { first });
    sim.phase = "opening";
    let t = 0;
    while (sim.winner === null && t < maxSeconds) {
      const a = botThink(sim, 0, 0.1, 0.92);
      const b = botThink(sim, 1, 0.1, cfg.skill);
      if (a.champ) tryChamp(sim, 0);
      if (b.champ) tryChamp(sim, 1);
      sim.inputs[0] = { move: a.move, aim: a.aim, firing: a.firing };
      sim.inputs[1] = { move: b.move, aim: b.aim, firing: b.firing };
      stepSim(sim, 0.1, 0.05);
      t += 0.1;
    }
    return sim.winner === 0;
  });
}

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: MobLevel): string[] {
  const problems: string[] = [];
  const finite = (value: number): boolean => Number.isFinite(value);

  if (typeof level.name !== "string" || !level.name.trim()) problems.push("Level name is empty.");
  if (!finite(level.hp) || level.hp <= 0) problems.push(`Base HP ${level.hp} must be positive.`);
  if (!finite(level.turretEvery) || level.turretEvery <= 0) {
    problems.push("Turret interval must be positive.");
  }
  if (!finite(level.skill) || level.skill < 0 || level.skill > 1) {
    problems.push("Bot skill must be between 0 and 1.");
  }
  if (!finite(level.botFire) || level.botFire <= 0) problems.push("Bot fire interval must be positive.");
  if (level.first !== 0 && level.first !== 1) problems.push("First shooter must be side 0 or 1.");
  if (!Number.isInteger(level.seed) || level.seed < 0) problems.push("Seed must be a 32-bit integer.");

  if (!Array.isArray(level.gates) || level.gates.length === 0) {
    problems.push("A level needs at least one gate.");
  } else {
    let positive = 0;
    level.gates.forEach((gate, index) => {
      if (!GATE_OPS.includes(gate.op)) problems.push(`Gate ${index + 1} has unknown op "${String(gate.op)}".`);
      if (GATE_WEIGHT[gate.op] > 0) positive += 1;
      if (!finite(gate.baseX) || gate.baseX < GATE_HW || gate.baseX > VIEW_W - GATE_HW) {
        problems.push(`Gate ${index + 1} baseX ${gate.baseX} is outside the field.`);
      }
      if (!finite(gate.range) || gate.range < 0 || gate.range > 40) {
        problems.push(`Gate ${index + 1} range ${gate.range} is out of range.`);
      }
      if (!finite(gate.omega)) problems.push(`Gate ${index + 1} omega is not finite.`);
      if (!finite(gate.phase)) problems.push(`Gate ${index + 1} phase is not finite.`);
    });
    if (positive < 2) problems.push("At least 2 gates must be positive.");
  }

  if (level.mods) {
    for (const [key, value] of Object.entries(level.mods)) {
      if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
        problems.push(`Mod "${key}" must be a positive number.`);
      }
    }
  }

  if (level.objective.type !== "target-score") {
    problems.push(`Objective must be target-score, got "${level.objective.type}".`);
  } else if (!(Number(level.objective.target) > 0)) {
    problems.push("Objective target must be positive.");
  }
  return problems;
}

/** A campaign level is solvable when the reference player can beat it. */
export function isLevelSolvable(level: MobLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  return isSolvable(levelToCfg(level), (level.seed ^ 0x51ab) >>> 0, level.first);
}
