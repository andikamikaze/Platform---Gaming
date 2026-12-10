/*
 * Pure Clash Tactic rules: unit stats, trait synergies, merging, the
 * auto-battler simulation and the endless level generator. No Phaser, no DOM,
 * no storage - shared by the session, the Phaser scene, the level validator
 * and the unit tests. Ported from Gaming/clash-tactic.js.
 */

export type UnitId =
  | "slinger"
  | "brute"
  | "archer"
  | "knight"
  | "mage"
  | "wolf"
  | "shaman"
  | "paladin"
  | "behemoth"
  | "bombard";

export type TraitId = "goblin" | "thrower" | "knight" | "beast" | "mage";

export type RandomFn = () => number;

export interface TraitThreshold {
  n: number;
  atkSpd?: number;
  range?: number;
  dmg?: number;
  armor?: number;
  hp?: number;
}

export interface TraitDef {
  label: string;
  thresholds: readonly TraitThreshold[];
}

export interface UnitDef {
  id: UnitId;
  name: string;
  cost: number;
  hp: number;
  dmg: number;
  atk: number;
  range: number;
  move: number;
  traits: readonly TraitId[];
}

/* -------------------------------- constants ------------------------------- */

export const COLS = 7;
export const ROWS = 6;
/** The enemy holds the top two rows; the player deploys on the bottom four. */
export const ENEMY_ROWS = 2;
export const PLAYER_ROW_START = ENEMY_ROWS;
export const BENCH_MAX = 5;
export const SHOP_SIZE = 3;
export const MAX_UNIT_LEVEL = 3;
export const START_HP = 30;
export const LEVEL_TOTAL = 100;
export const DEPLOY_SECONDS = 25;
export const BATTLE_SECONDS = 2.2;

/* --------------------------------- units ---------------------------------- */

/* Ported verbatim from Gaming/clash-tactic.js. */
export const UNITS: readonly UnitDef[] = [
  { id: "slinger", name: "Slinger", cost: 1, hp: 120, dmg: 18, atk: 0.9, range: 3, move: 1.2, traits: ["goblin", "thrower"] },
  { id: "brute", name: "Brute", cost: 2, hp: 220, dmg: 24, atk: 0.8, range: 1, move: 1.1, traits: ["goblin", "knight"] },
  { id: "archer", name: "Ranger", cost: 2, hp: 150, dmg: 22, atk: 1.0, range: 4, move: 1.2, traits: ["thrower", "beast"] },
  { id: "knight", name: "Guard", cost: 3, hp: 300, dmg: 28, atk: 0.75, range: 1, move: 1.0, traits: ["knight"] },
  { id: "mage", name: "Spark Mage", cost: 3, hp: 170, dmg: 34, atk: 0.9, range: 3, move: 1.1, traits: ["mage", "thrower"] },
  { id: "wolf", name: "War Wolf", cost: 2, hp: 190, dmg: 26, atk: 1.1, range: 1, move: 1.6, traits: ["beast"] },
  { id: "shaman", name: "Shaman", cost: 4, hp: 240, dmg: 38, atk: 0.85, range: 3, move: 1.0, traits: ["goblin", "mage"] },
  { id: "paladin", name: "Paladin", cost: 4, hp: 360, dmg: 32, atk: 0.7, range: 1, move: 0.95, traits: ["knight", "mage"] },
  { id: "behemoth", name: "Behemoth", cost: 5, hp: 480, dmg: 40, atk: 0.65, range: 1, move: 0.85, traits: ["beast", "knight"] },
  { id: "bombard", name: "Bombard", cost: 4, hp: 210, dmg: 44, atk: 0.7, range: 4, move: 0.9, traits: ["thrower"] },
];

export const UNIT_IDS: readonly UnitId[] = UNITS.map((unit) => unit.id);

function indexUnits(): Record<UnitId, UnitDef> {
  const table = {} as Record<UnitId, UnitDef>;
  for (const unit of UNITS) table[unit.id] = unit;
  return table;
}

const UNIT_BY_ID = indexUnits();

export function unitDef(id: UnitId): UnitDef {
  return UNIT_BY_ID[id];
}

export const TRAITS: Record<TraitId, TraitDef> = {
  goblin: { label: "Goblin", thresholds: [{ n: 2, atkSpd: 0.2 }, { n: 4, atkSpd: 0.5 }] },
  thrower: { label: "Thrower", thresholds: [{ n: 2, range: 1 }, { n: 4, range: 2, dmg: 0.15 }] },
  knight: { label: "Knight", thresholds: [{ n: 2, armor: 0.2 }, { n: 4, armor: 0.45 }] },
  beast: { label: "Beast", thresholds: [{ n: 2, hp: 0.15 }, { n: 4, hp: 0.35, dmg: 0.1 }] },
  mage: { label: "Mage", thresholds: [{ n: 2, dmg: 0.2 }, { n: 4, dmg: 0.45 }] },
};

export const TRAIT_IDS: readonly TraitId[] = ["goblin", "thrower", "knight", "beast", "mage"];

/* -------------------------------- helpers --------------------------------- */

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampUnitLevel(level: number): number {
  return clamp(Math.round(Number(level) || 1), 1, MAX_UNIT_LEVEL);
}

export function unitCapForRound(round: number): number {
  return clamp(2 + Math.ceil(round / 2), 3, 6);
}

export function stars(level: number): string {
  return level <= 1 ? "*" : level === 2 ? "**" : "***";
}

export function levelMultiplier(level: number): number {
  return 1 + (clampUnitLevel(level) - 1) * 0.8;
}

/** Legacy mulberry-style RNG (seededRand in Gaming/clash-tactic.js). */
export function seededRand(seed: number): RandomFn {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickFrom<T>(rng: RandomFn, items: readonly T[]): T {
  const item = items[Math.floor(rng() * items.length)];
  if (item === undefined) throw new Error("pickFrom: empty list");
  return item;
}

/* ------------------------------- unit model -------------------------------- */

export interface Unit {
  uid: string;
  defId: UnitId;
  level: number;
  hpMax: number;
  hp: number;
}

export function hydrateUnit(unit: Unit): Unit {
  const def = unitDef(unit.defId);
  unit.level = clampUnitLevel(unit.level);
  unit.hpMax = Math.round(def.hp * levelMultiplier(unit.level));
  unit.hp = unit.hpMax;
  return unit;
}

export function makeUnit(defId: UnitId, level: number, uid: string): Unit {
  return hydrateUnit({ uid, defId, level: clampUnitLevel(level), hpMax: 0, hp: 0 });
}

export interface BoardEntry {
  x: number;
  y: number;
  unit: Unit;
}

export interface BenchEntry {
  slot: number;
  unit: Unit;
}

export interface PlayerState {
  id: string;
  name: string;
  isHuman: boolean;
  hp: number;
  elixir: number;
  streak: number;
  board: BoardEntry[];
  bench: BenchEntry[];
  shop: Array<UnitId | null>;
  alive: boolean;
}

export function createPlayer(id: string, name: string, isHuman: boolean): PlayerState {
  return {
    id,
    name,
    isHuman,
    hp: START_HP,
    elixir: 3,
    streak: 0,
    board: [],
    bench: [],
    shop: [],
    alive: true,
  };
}

export function countBoardUnits(player: PlayerState): number {
  return player.board.length;
}

export function allOwnedUnits(player: PlayerState): Unit[] {
  return player.board.map((entry) => entry.unit).concat(player.bench.map((entry) => entry.unit));
}

export interface TraitBonus {
  atkSpd: number;
  range: number;
  dmg: number;
  armor: number;
  hp: number;
}

export interface TraitInfo {
  n: number;
  tier: number;
  bonus: TraitBonus;
  label: string;
  thresholds: readonly TraitThreshold[];
}

/** Trait counts and active bonuses for the units currently on the board. */
export function traitBonuses(player: PlayerState): Record<TraitId, TraitInfo> {
  const counts: Record<TraitId, number> = { goblin: 0, thrower: 0, knight: 0, beast: 0, mage: 0 };
  for (const entry of player.board) {
    for (const trait of unitDef(entry.unit.defId).traits) counts[trait] += 1;
  }
  const active = {} as Record<TraitId, TraitInfo>;
  for (const traitId of TRAIT_IDS) {
    const def = TRAITS[traitId];
    const n = counts[traitId];
    const bonus: TraitBonus = { atkSpd: 0, range: 0, dmg: 0, armor: 0, hp: 0 };
    let tier = 0;
    def.thresholds.forEach((threshold, index) => {
      if (n < threshold.n) return;
      if (threshold.atkSpd !== undefined) bonus.atkSpd = threshold.atkSpd;
      if (threshold.range !== undefined) bonus.range = threshold.range;
      if (threshold.dmg !== undefined) bonus.dmg = threshold.dmg;
      if (threshold.armor !== undefined) bonus.armor = threshold.armor;
      if (threshold.hp !== undefined) bonus.hp = threshold.hp;
      tier = index + 1;
    });
    active[traitId] = { n, tier, bonus, label: def.label, thresholds: def.thresholds };
  }
  return active;
}

export interface EffectiveStats {
  hp: number;
  dmg: number;
  range: number;
  atkSpd: number;
  armor: number;
  move: number;
  name: string;
  cost: number;
  traits: readonly TraitId[];
}

export function effectiveStats(
  unit: Unit,
  bonuses: Record<TraitId, TraitInfo>,
): EffectiveStats {
  const def = unitDef(unit.defId);
  const mult = levelMultiplier(unit.level);
  let hp = def.hp * mult;
  let dmg = def.dmg * mult;
  let range = def.range;
  let atkSpd = def.atk;
  let armor = 0;
  for (const trait of def.traits) {
    const bonus = bonuses[trait].bonus;
    if (bonus.hp) hp *= 1 + bonus.hp;
    if (bonus.dmg) dmg *= 1 + bonus.dmg;
    if (bonus.range) range += bonus.range;
    if (bonus.atkSpd) atkSpd *= 1 + bonus.atkSpd;
    if (bonus.armor) armor += bonus.armor;
  }
  return {
    hp: Math.round(hp),
    dmg: Math.round(dmg),
    range,
    atkSpd,
    armor,
    move: def.move,
    name: def.name,
    cost: def.cost,
    traits: def.traits,
  };
}

export function sellValue(unit: Unit): number {
  const cost = unitDef(unit.defId).cost;
  return unit.level === 1 ? cost : cost * (unit.level === 2 ? 3 : 5);
}

/* -------------------------------- placement -------------------------------- */

export function firstBenchSlot(player: PlayerState): number {
  for (let slot = 0; slot < BENCH_MAX; slot += 1) {
    if (!player.bench.some((entry) => entry.slot === slot)) return slot;
  }
  return -1;
}

export function firstBoardSlot(player: PlayerState): { x: number; y: number } | null {
  for (let y = ROWS - 1; y >= PLAYER_ROW_START; y -= 1) {
    for (let x = 0; x < COLS; x += 1) {
      if (!player.board.some((entry) => entry.x === x && entry.y === y)) return { x, y };
    }
  }
  return null;
}

export function boardHas(player: PlayerState, x: number, y: number): boolean {
  return player.board.some((entry) => entry.x === x && entry.y === y);
}

/**
 * Places a unit on a board side. Waves rotate to the next free cell like the
 * legacy game; initial setups simply skip occupied cells.
 */
export function addUnitToBoard(
  player: PlayerState,
  unit: Unit,
  x: number,
  y: number,
  side: "enemy" | "player",
  rotate = false,
): boolean {
  const minY = side === "enemy" ? 0 : PLAYER_ROW_START;
  const maxY = side === "enemy" ? ENEMY_ROWS - 1 : ROWS - 1;
  let cx = clamp(Math.floor(x), 0, COLS - 1);
  let cy = clamp(Math.floor(y), minY, maxY);
  let guard = 0;
  while (boardHas(player, cx, cy) && guard < 20) {
    guard += 1;
    if (!rotate) return false;
    cx = (cx + 1) % COLS;
    if (cx === 0) cy = cy === minY ? maxY : cy - 1;
  }
  if (boardHas(player, cx, cy)) return false;
  player.board.push({ x: cx, y: cy, unit });
  return true;
}

/* --------------------------------- merges ---------------------------------- */

export function removeOwnedUnit(player: PlayerState, uid: string): boolean {
  const boardIndex = player.board.findIndex((entry) => entry.unit.uid === uid);
  if (boardIndex >= 0) {
    player.board.splice(boardIndex, 1);
    return true;
  }
  const benchIndex = player.bench.findIndex((entry) => entry.unit.uid === uid);
  if (benchIndex >= 0) {
    player.bench.splice(benchIndex, 1);
    return true;
  }
  return false;
}

/** Three units with the same type and level merge into the next level. */
export function findMerge(player: PlayerState): Unit[] | null {
  const groups = new Map<string, Unit[]>();
  for (const unit of allOwnedUnits(player)) {
    if (unit.level >= MAX_UNIT_LEVEL) continue;
    const key = `${unit.defId}:${unit.level}`;
    const group = groups.get(key);
    if (group) group.push(unit);
    else groups.set(key, [unit]);
  }
  for (const group of groups.values()) {
    if (group.length >= 3) return group.slice(0, 3);
  }
  return null;
}

/** Applies every available merge and returns the human-readable log lines. */
export function applyMerges(player: PlayerState, nextUid: () => string): string[] {
  const messages: string[] = [];
  for (;;) {
    const trio = findMerge(player);
    if (!trio) break;
    const [first, second, third] = trio;
    if (!first || !second || !third) break;
    const level = first.level + 1;
    const defId = first.defId;
    const boardPos = player.board.find((entry) =>
      [first.uid, second.uid, third.uid].includes(entry.unit.uid),
    );
    const benchPos = player.bench.find((entry) =>
      [first.uid, second.uid, third.uid].includes(entry.unit.uid),
    );
    removeOwnedUnit(player, first.uid);
    removeOwnedUnit(player, second.uid);
    removeOwnedUnit(player, third.uid);
    const merged = makeUnit(defId, level, nextUid());
    if (boardPos) player.board.push({ x: boardPos.x, y: boardPos.y, unit: merged });
    else if (benchPos) player.bench.push({ slot: benchPos.slot, unit: merged });
    else {
      const slot = firstBenchSlot(player);
      if (slot >= 0) player.bench.push({ slot, unit: merged });
    }
    messages.push(`Merged ${unitDef(defId).name} to ${stars(level)}.`);
  }
  return messages;
}

/* ---------------------------------- shop ----------------------------------- */

export function makeShop(rng: RandomFn): Array<UnitId | null> {
  const picks: Array<UnitId | null> = [];
  for (let i = 0; i < SHOP_SIZE; i += 1) {
    const def = UNITS[Math.floor(rng() * UNITS.length)];
    picks.push(def ? def.id : null);
  }
  return picks;
}

/* --------------------------------- battle ---------------------------------- */

export interface CombatUnit {
  ownerId: string;
  name: string;
  hp: number;
  hpMax: number;
  dmg: number;
  range: number;
  atkSpd: number;
  armor: number;
  move: number;
  x: number;
  y: number;
  cd: number;
  alive: boolean;
}

export interface BattleResult {
  winner: string | null;
  survivors: number;
  aliveA: number;
  aliveB: number;
}

function makeCombatUnit(
  entry: BoardEntry,
  ownerId: string,
  side: "bottom" | "top",
  bonuses: Record<TraitId, TraitInfo>,
  rng: RandomFn,
): CombatUnit {
  const stats = effectiveStats(entry.unit, bonuses);
  const y = side === "bottom" ? entry.y : 1 - (entry.y - PLAYER_ROW_START);
  return {
    ownerId,
    name: stats.name,
    hp: stats.hp,
    hpMax: stats.hp,
    dmg: stats.dmg,
    range: stats.range,
    atkSpd: stats.atkSpd,
    armor: stats.armor,
    move: stats.move,
    x: entry.x + 0.5,
    y: y + 0.5,
    cd: rng() * 0.4,
    alive: true,
  };
}

export function damageForLoss(survivors: number, round: number): number {
  return 2 + survivors + Math.floor(round / 3);
}

/**
 * Deterministic auto-battle: units walk toward the nearest enemy and attack
 * when in range, for at most 20 simulated seconds. Mirrors the legacy loop
 * (0.2s steps, armour caps at 75%, ties decided by total remaining HP).
 */
export function simulateBattle(a: PlayerState, b: PlayerState, rng: RandomFn): BattleResult {
  const bonusesA = traitBonuses(a);
  const bonusesB = traitBonuses(b);
  const aUnits = a.board.map((entry) => makeCombatUnit(entry, a.id, "bottom", bonusesA, rng));
  const bUnits = b.board.map((entry) => makeCombatUnit(entry, b.id, "top", bonusesB, rng));
  const units = aUnits.concat(bUnits);
  const dt = 0.2;
  const maxTime = 20;
  let time = 0;

  while (time < maxTime) {
    const aliveA = units.filter((unit) => unit.alive && unit.ownerId === a.id);
    const aliveB = units.filter((unit) => unit.alive && unit.ownerId === b.id);
    if (!aliveA.length || !aliveB.length) break;
    for (const unit of units) {
      if (!unit.alive) continue;
      const enemies = units.filter((other) => other.alive && other.ownerId !== unit.ownerId);
      if (!enemies.length) continue;
      let target: CombatUnit | null = null;
      let bestDistance = Infinity;
      for (const enemy of enemies) {
        const distance = Math.hypot(enemy.x - unit.x, enemy.y - unit.y);
        if (distance < bestDistance) {
          bestDistance = distance;
          target = enemy;
        }
      }
      if (!target) continue;
      if (bestDistance <= unit.range) {
        unit.cd -= dt;
        if (unit.cd <= 0) {
          const raw = unit.dmg * (1 - clamp(target.armor, 0, 0.75));
          target.hp -= Math.max(1, Math.round(raw));
          if (target.hp <= 0) {
            target.hp = 0;
            target.alive = false;
          }
          unit.cd = 1 / Math.max(0.2, unit.atkSpd);
        }
      } else {
        const step = unit.move * dt;
        const dx = target.x - unit.x;
        const dy = target.y - unit.y;
        const length = Math.hypot(dx, dy) || 1;
        const travel = Math.min(step, bestDistance - unit.range + 0.1);
        unit.x += (dx / length) * travel;
        unit.y += (dy / length) * travel;
        unit.x = clamp(unit.x, 0.5, COLS - 0.5);
        unit.y = clamp(unit.y, 0.5, ROWS - 0.5);
      }
    }
    time += dt;
  }

  const aliveA = units.filter((unit) => unit.alive && unit.ownerId === a.id);
  const aliveB = units.filter((unit) => unit.alive && unit.ownerId === b.id);
  let winner: string | null = null;
  if (aliveA.length && !aliveB.length) winner = a.id;
  else if (aliveB.length && !aliveA.length) winner = b.id;
  else if (aliveA.length && aliveB.length) {
    const hpA = aliveA.reduce((sum, unit) => sum + unit.hp, 0);
    const hpB = aliveB.reduce((sum, unit) => sum + unit.hp, 0);
    if (hpA > hpB) winner = a.id;
    else if (hpB > hpA) winner = b.id;
  }
  const survivors = winner === a.id ? aliveA.length : winner === b.id ? aliveB.length : 0;
  return { winner, survivors, aliveA: aliveA.length, aliveB: aliveB.length };
}

/* ----------------------------- level definition ----------------------------- */

export interface SpawnSpec {
  defId: UnitId;
  level?: number;
  x: number;
  y: number;
}

export interface Wave {
  round: number;
  units: SpawnSpec[];
}

export interface ClashTacticLevelData {
  legacyId: number;
  name: string;
  startElixir: number;
  playerHp: number;
  enemyHp: number;
  maxRounds: number;
  cap: number;
  enemyBoard: SpawnSpec[];
  waves: Wave[];
  ai: { buy: number; reroll: number };
  objective: { type: "defeat" };
  tip?: string;
  playerStart?: SpawnSpec[];
  endless?: boolean;
}

/* ---------------------------- endless generator ----------------------------- */

/**
 * Endless stages 101+, ported from the legacy generator. The seed is derived
 * from the level index, so every run produces exactly the same stage.
 *
 * Tuning note: the legacy scaling was not beatable past the campaign - the
 * player's board is capped at 6 units of level 3, while endless enemies kept
 * growing in count, level and waves (validated indexes 140, 150 and 250 were
 * impossible even for a maxed witness army). Like the clash-quest migration,
 * the shape and seeding of the legacy generator are kept but the growth is
 * gentler, so every generated stage stays solvable while still scaling.
 */
export function generateEndlessLevel(n: number): ClashTacticLevelData {
  const index = Math.max(LEVEL_TOTAL + 1, Math.floor(Number(n) || LEVEL_TOTAL + 1));
  const rng = seededRand(index * 2654435761);
  const tier = index - LEVEL_TOTAL; // 1+
  const names = [
    "Endless Skirmish",
    "Endless Raid",
    "Endless Siege",
    "Endless Onslaught",
    "Endless Warfront",
    "Endless Gauntlet",
  ];
  const name = `${pickFrom(rng, names)} ${tier}`;
  const enemyCount = Math.min(5, 3 + Math.floor(tier / 10));
  const waveCount = Math.min(2, Math.floor(tier / 15));
  const pool: readonly UnitId[] = [
    "slinger",
    "brute",
    "archer",
    "knight",
    "wolf",
    "mage",
    "shaman",
    "paladin",
    "behemoth",
    "bombard",
  ];
  const board: SpawnSpec[] = [];
  const used = new Set<string>();
  for (let i = 0; i < enemyCount; i += 1) {
    let x = Math.floor(rng() * COLS);
    let y = Math.floor(rng() * ENEMY_ROWS);
    let guard = 0;
    while (used.has(`${x},${y}`) && guard < 20) {
      guard += 1;
      x = Math.floor(rng() * COLS);
      y = Math.floor(rng() * ENEMY_ROWS);
    }
    used.add(`${x},${y}`);
    const defId = pickFrom(rng, pool);
    const level = 1 + Math.floor(rng() * Math.min(3, 1 + tier / 30));
    board.push({ defId, level: Math.min(MAX_UNIT_LEVEL, Math.max(1, level)), x, y });
  }
  const waves: Wave[] = [];
  for (let w = 0; w < waveCount; w += 1) {
    const round = 2 + w * 2 + Math.floor(rng() * 2);
    const units: SpawnSpec[] = [];
    units.push({
      defId: pickFrom(rng, pool),
      level: Math.min(2, 1 + Math.floor(rng() * (1 + tier / 30))),
      x: Math.floor(rng() * COLS),
      y: Math.floor(rng() * ENEMY_ROWS),
    });
    waves.push({ round, units });
  }
  const enemyHp = Math.min(120, 55 + Math.floor(tier * 1.2));
  const maxRounds = Math.min(16, 10 + Math.floor(tier / 12));
  const playerHp = Math.max(18, 30 - Math.floor(tier / 20));
  const startElixir = Math.max(3, 5 - Math.floor(tier / 30));
  const buy = Math.min(1, 0.7 + tier * 0.005);
  const reroll = Math.min(0.8, 0.25 + tier * 0.005);
  return {
    legacyId: index,
    name,
    startElixir,
    playerHp,
    enemyHp,
    maxRounds,
    cap: 6,
    enemyBoard: board,
    waves,
    ai: { buy, reroll },
    objective: { type: "defeat" },
    endless: true,
  };
}

/* ------------------------------- solvability -------------------------------- */

/**
 * Solvability witness for the campaign validator: a maxed board (every slot
 * at the level cap, all units at level 3) fights the scripted enemy board and
 * waves for the whole stage. If even that army cannot clear the enemy HP in
 * time, the level is not beatable. Bot shop purchases are ignored, so this is
 * an optimistic upper bound - exactly like the max-army witness in clash-quest.
 */
export function isStageSolvable(level: ClashTacticLevelData): boolean {
  const rng = seededRand(level.legacyId * 7919 + 13);
  let uid = 0;
  const nextUid = (): string => `w${(uid += 1)}`;
  const player = createPlayer("witness", "Witness", true);
  player.hp = level.playerHp;
  const cap = clamp(Math.floor(level.cap) || 1, 1, 6);
  for (let i = 0; i < cap; i += 1) {
    const slot = firstBoardSlot(player);
    if (!slot) break;
    player.board.push({ x: slot.x, y: slot.y, unit: makeUnit("behemoth", MAX_UNIT_LEVEL, nextUid()) });
  }
  const enemy = createPlayer("enemy", "Enemy", false);
  enemy.hp = level.enemyHp;
  for (const spawn of level.enemyBoard) {
    addUnitToBoard(enemy, makeUnit(spawn.defId, spawn.level ?? 1, nextUid()), spawn.x, spawn.y, "enemy");
  }

  let playerHp = level.playerHp;
  let enemyHp = level.enemyHp;
  for (let round = 1; round <= level.maxRounds; round += 1) {
    for (const wave of level.waves) {
      if (wave.round !== round) continue;
      for (const spawn of wave.units) {
        addUnitToBoard(
          enemy,
          makeUnit(spawn.defId, spawn.level ?? 1, nextUid()),
          spawn.x,
          spawn.y,
          "enemy",
          true,
        );
      }
    }
    const result = simulateBattle(player, enemy, rng);
    if (result.winner === player.id) enemyHp -= damageForLoss(result.survivors, round);
    else if (result.winner === enemy.id) playerHp -= damageForLoss(result.survivors, round);
    if (enemyHp <= 0) return true;
    if (playerHp <= 0) return false;
  }
  return false;
}
