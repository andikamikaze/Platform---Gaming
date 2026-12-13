/*
 * Pure Clash Quest rules: troop stats, merging, army power, and the
 * deterministic auto-battle simulation. No Phaser, no DOM - shared by the
 * scene, the level validator and the unit tests.
 */

export type TroopType = "barbarian" | "archer" | "giant" | "wizard";

export interface TroopCard {
  type: TroopType;
  tier: number;
}

export interface TroopSpec {
  name: string;
  role: string;
  hp: number;
  atk: number;
  spd: number;
  range: number;
  color: string;
  splash: boolean;
}

/** Ported verbatim from Gaming/clash-quest.js. */
export const TROOPS: Record<TroopType, TroopSpec> = {
  barbarian: { name: "Barbarian", role: "Melee", hp: 110, atk: 24, spd: 1.2, range: 1, color: "#f97316", splash: false },
  archer: { name: "Archer", role: "Ranged", hp: 75, atk: 20, spd: 1.1, range: 3, color: "#22c55e", splash: false },
  giant: { name: "Giant", role: "Tank", hp: 220, atk: 14, spd: 0.7, range: 1, color: "#8b5cf6", splash: false },
  wizard: { name: "Wizard", role: "Splash", hp: 70, atk: 28, spd: 0.9, range: 2, color: "#38bdf8", splash: true },
};

export const TROOP_KEYS: readonly TroopType[] = ["barbarian", "archer", "giant", "wizard"];

export const COLS = 5;
export const ROWS = 4;
export const GRID_SIZE = COLS * ROWS;
export const MAX_TIER = 4;
export const COMBO_WINDOW_MS = 3000;
export const COMBO_MAX = 5;
export const BATTLE_TICK = 0.25;
export const BATTLE_LIMIT = 60;

export interface EnemyWave {
  kind: "grunt" | "boss";
  count: number;
  hp: number;
  atk: number;
  spd: number;
  range: number;
  name: string;
  splash?: boolean;
}

export interface BattleUnit {
  id: number;
  side: "player" | "enemy";
  type: TroopType | null;
  tier: number;
  name: string;
  label: string;
  sub: string;
  hp: number;
  maxHp: number;
  atk: number;
  spd: number;
  range: number;
  splash: boolean;
  cd: number;
}

export type BattleStatus = "ongoing" | "win" | "lose";

export interface BattleOutcome {
  win: boolean;
  ticks: number;
  timeLeft: number;
  playerLeft: number;
  playerTotal: number;
  enemyLeft: number;
  enemyTotal: number;
}

export function clampTier(tier: number): number {
  const value = Math.round(Number(tier) || 1);
  return Math.max(1, Math.min(MAX_TIER, value));
}

export function tierMultiplier(tier: number): number {
  return 2 ** (clampTier(tier) - 1);
}

export function emptyGrid(): Array<TroopCard | null> {
  return Array.from({ length: GRID_SIZE }, () => null);
}

export function canMerge(a: TroopCard | null, b: TroopCard | null): boolean {
  return Boolean(a && b && a.type === b.type && a.tier === b.tier && a.tier < MAX_TIER);
}

export function mergeCards(a: TroopCard, b: TroopCard): TroopCard {
  return { type: a.type, tier: clampTier(Math.max(a.tier, b.tier) + 1) };
}

export function troopPower(type: TroopType, tier: number): number {
  const spec = TROOPS[type];
  return Math.round((spec.hp * 0.6 + spec.atk * 2.2) * tierMultiplier(tier));
}

export function armyPower(grid: readonly (TroopCard | null)[]): number {
  let power = 0;
  for (const card of grid) if (card) power += troopPower(card.type, card.tier);
  return power;
}

export function comboMultiplier(combo: number): number {
  return 1 + Math.min(COMBO_MAX, Math.max(0, combo)) * 0.2;
}

export function starsText(stars: number): string {
  const count = Math.max(0, Math.min(3, Math.floor(Number(stars) || 0)));
  return "\u2605".repeat(count) + "\u2606".repeat(3 - count);
}

/* ----------------------------- battle units ----------------------------- */

function alive(units: readonly BattleUnit[]): BattleUnit[] {
  return units.filter((unit) => unit.hp > 0);
}

function cardUnit(card: TroopCard, id: number): BattleUnit {
  const spec = TROOPS[card.type];
  const tier = clampTier(card.tier);
  const mult = tierMultiplier(tier);
  const hp = Math.round(spec.hp * mult);
  return {
    id,
    side: "player",
    type: card.type,
    tier,
    name: spec.name,
    label: spec.name.slice(0, 3),
    sub: `T${tier}`,
    hp,
    maxHp: hp,
    atk: Math.round(spec.atk * mult),
    spd: spec.spd,
    range: spec.range,
    splash: spec.splash,
    cd: 0,
  };
}

function waveUnit(wave: EnemyWave, id: number): BattleUnit {
  return {
    id,
    side: "enemy",
    type: null,
    tier: 1,
    name: wave.name,
    label: wave.kind === "boss" ? "BOSS" : wave.name.slice(0, 3),
    sub: wave.kind === "boss" ? "Boss" : "",
    hp: wave.hp,
    maxHp: wave.hp,
    atk: wave.atk,
    spd: wave.spd,
    range: wave.range,
    splash: Boolean(wave.splash),
    cd: 0,
  };
}

/** Player-side battle units for a troop grid (also used by the deploy preview). */
export function cardsToUnits(cards: readonly TroopCard[]): BattleUnit[] {
  return cards.map((card, index) => cardUnit(card, index + 1));
}

/** Enemy-side battle units for a wave list (also used by the deploy preview). */
export function wavesToUnits(waves: readonly EnemyWave[]): BattleUnit[] {
  const units: BattleUnit[] = [];
  for (const wave of waves) {
    const count = Math.max(0, Math.floor(wave.count));
    for (let i = 0; i < count; i += 1) units.push(waveUnit(wave, units.length + 1));
  }
  return units;
}

/* -------------------------------- battle -------------------------------- */

/**
 * One auto-battle. Mirrors the legacy tick exactly: every 0.25s each living
 * unit attacks the first living target on the other side; splash hits the
 * second target for 55%. Player hits are multiplied by the frozen combo.
 */
export class Battle {
  readonly player: BattleUnit[];
  readonly enemy: BattleUnit[];
  readonly timeLimit: number;
  time: number;
  private readonly combo: number;

  constructor(
    cards: readonly TroopCard[],
    waves: readonly EnemyWave[],
    combo: number,
    timeLimit: number,
  ) {
    this.combo = Math.max(1, combo);
    this.timeLimit = Math.max(1, timeLimit);
    this.time = this.timeLimit;
    this.player = cardsToUnits(cards);
    this.enemy = wavesToUnits(waves);
  }

  status(): BattleStatus {
    if (alive(this.enemy).length === 0) return "win";
    if (alive(this.player).length === 0 || this.time <= 0) return "lose";
    return "ongoing";
  }

  playerLeft(): number {
    return alive(this.player).length;
  }

  enemyLeft(): number {
    return alive(this.enemy).length;
  }

  /** Advances one 0.25s tick and returns the resulting status. */
  step(): BattleStatus {
    const before = this.status();
    if (before !== "ongoing") return before;

    this.time = Math.max(0, this.time - BATTLE_TICK);

    for (const unit of this.player) {
      if (unit.hp <= 0) continue;
      unit.cd -= BATTLE_TICK;
      if (unit.cd > 0) continue;
      const targets = alive(this.enemy);
      const first = targets[0];
      if (!first) break;
      const damage = Math.round(unit.atk * this.combo);
      first.hp -= damage;
      const second = targets[1];
      if (unit.splash && second) second.hp -= Math.round(damage * 0.55);
      unit.cd = 1 / Math.max(0.3, unit.spd);
    }

    for (const unit of this.enemy) {
      if (unit.hp <= 0) continue;
      unit.cd -= BATTLE_TICK;
      if (unit.cd > 0) continue;
      const targets = alive(this.player);
      const first = targets[0];
      if (!first) break;
      first.hp -= unit.atk;
      const second = targets[1];
      if (unit.splash && second) second.hp -= Math.round(unit.atk * 0.55);
      unit.cd = 1 / Math.max(0.3, unit.spd);
    }

    for (const unit of this.player) if (unit.hp < 0) unit.hp = 0;
    for (const unit of this.enemy) if (unit.hp < 0) unit.hp = 0;

    return this.status();
  }
}

/** Runs a battle to completion (or the time limit) and reports the result. */
export function simulateBattle(
  cards: readonly TroopCard[],
  waves: readonly EnemyWave[],
  combo: number,
  timeLimit: number,
): BattleOutcome {
  const battle = new Battle(cards, waves, combo, timeLimit);
  const maxTicks = Math.ceil(battle.timeLimit / BATTLE_TICK) + 2;
  let ticks = 0;
  let status = battle.status();
  while (status === "ongoing" && ticks < maxTicks) {
    status = battle.step();
    ticks += 1;
  }
  return {
    win: status === "win",
    ticks,
    timeLeft: battle.time,
    playerLeft: battle.playerLeft(),
    playerTotal: battle.player.length,
    enemyLeft: battle.enemyLeft(),
    enemyTotal: battle.enemy.length,
  };
}

/* ------------------------------ solvability ------------------------------ */

/**
 * The strongest deployable army: every slot is a tier-4 troop. In the deploy
 * phase recruiting is free and unlimited while merges keep freeing slots, so a
 * player can always work towards this loadout (8 tier-1 troops make one T4).
 */
export function maxArmy(): TroopCard[] {
  return Array.from({ length: GRID_SIZE }, (_, index) => ({
    type: TROOP_KEYS[index % TROOP_KEYS.length] ?? "barbarian",
    tier: MAX_TIER,
  }));
}

export interface BattleLevelShape {
  waves: readonly EnemyWave[];
  timeLimit: number;
}

/**
 * Solvability witness used by the campaign validator: a maxed army fighting at
 * the maximum bankable combo must be able to clear the level inside its timer.
 */
export function isBattleLevelSolvable(level: BattleLevelShape): boolean {
  return simulateBattle(maxArmy(), level.waves, comboMultiplier(COMBO_MAX), level.timeLimit).win;
}

/* -------------------------------- helpers -------------------------------- */

export interface MergeHint {
  kind: "merge";
  from: number;
  to: number;
}

export type GridHint = MergeHint | { kind: "recruit" } | { kind: "battle" };

/** First mergeable pair, else advice for the deploy phase. */
export function findGridHint(grid: readonly (TroopCard | null)[]): GridHint {
  for (let from = 0; from < grid.length; from += 1) {
    const a = grid[from] ?? null;
    if (!a) continue;
    for (let to = from + 1; to < grid.length; to += 1) {
      if (canMerge(a, grid[to] ?? null)) return { kind: "merge", from, to };
    }
  }
  if (grid.some((card) => card === null)) return { kind: "recruit" };
  return { kind: "battle" };
}

/* --------------------------------- random -------------------------------- */

/** One mulberry32 step plus the next cursor, so callers can serialise the RNG. */
export function nextSeededRandom(seed: number): { seed: number; value: number } {
  const value = (seed + 0x6d2b79f5) >>> 0;
  let t = value;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { seed: value, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

/** Small deterministic PRNG (mulberry32) for gameplay and tests. */
export function createSeededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    const next = nextSeededRandom(value);
    value = next.seed;
    return next.value;
  };
}

/** Legacy integer hash used by the endless level generator. */
export function hashSeed(n: number): number {
  let x = (Number(n) || 1) | 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x45d9f3b);
  x ^= x >>> 16;
  x = Math.imul(x, 0x45d9f3b);
  x ^= x >>> 16;
  return x >>> 0;
}

/** Legacy LCG RNG - the endless generator must keep producing the same picks. */
export function legacyRandom(seed: number): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function pickFrom<T>(random: () => number, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error("pickFrom: empty list");
  return item;
}
