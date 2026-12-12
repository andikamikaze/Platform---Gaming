/*
 * Pure Clash Royale rules, arena simulation and bot AI, ported 1:1 from
 * Gaming/clash-royale.js. No Phaser, no DOM: shared by the play session, the
 * Phaser scene, the campaign validator and unit tests.
 *
 * The arena is the legacy portrait field (540 x 960) with the river across the
 * middle and two bridges. The simulation runs at a fixed 1/60 s tick.
 */

/* ------------------------------- constants ------------------------------- */

export const W = 540;
export const H = 960;
export const RIVER_Y = H / 2;
export const BRIDGE_W = 92;
export const BRIDGES: readonly [number, number] = [W * 0.28, W * 0.72];
export const MATCH_TIME = 180;
export const DOUBLE_TIME = 60;
export const OVERTIME_TIME = 120;
export const TICK = 1 / 60;
export const MAX_ELIXIR = 10;
export const START_ELIXIR = 5;
export const ELIXIR_RATE = 1 / 2.8;
export const ELIXIR_RATE_X2 = 1 / 1.4;
/** Static handcrafted campaign levels; 101+ comes from the endless generator. */
export const CAMPAIGN_LEVELS = 100;

export type Side = "player" | "enemy";
export type CardType = "troop" | "spell" | "building";
export type Lane = "left" | "right";
export type RandomFn = () => number;

/* --------------------------------- cards --------------------------------- */

export interface CardDef {
  id: string;
  name: string;
  type: CardType;
  cost: number;
  hp?: number;
  dmg: number;
  hit?: number;
  speed?: number;
  range?: number;
  radius: number;
  color: string;
  count?: number;
  splash?: number;
  towerOnly?: boolean;
  life?: number;
  desc: string;
}

export const CARDS: Readonly<Record<string, CardDef>> = {
  knight: {
    id: "knight",
    name: "Knight",
    type: "troop",
    cost: 3,
    hp: 420,
    dmg: 45,
    hit: 1.1,
    speed: 42,
    range: 24,
    radius: 16,
    color: "#60a5fa",
    desc: "Tough melee fighter.",
  },
  archers: {
    id: "archers",
    name: "Archers",
    type: "troop",
    cost: 3,
    hp: 160,
    dmg: 28,
    hit: 1,
    speed: 44,
    range: 120,
    radius: 13,
    color: "#f472b6",
    count: 2,
    desc: "Two ranged shooters.",
  },
  spears: {
    id: "spears",
    name: "Spearmen",
    type: "troop",
    cost: 2,
    hp: 140,
    dmg: 22,
    hit: 0.9,
    speed: 58,
    range: 22,
    radius: 12,
    color: "#34d399",
    count: 3,
    desc: "Fast cheap swarm.",
  },
  giant: {
    id: "giant",
    name: "Giant",
    type: "troop",
    cost: 5,
    hp: 980,
    dmg: 70,
    hit: 1.5,
    speed: 28,
    range: 24,
    radius: 20,
    color: "#fb923c",
    towerOnly: true,
    desc: "Slow tower crusher.",
  },
  bomber: {
    id: "bomber",
    name: "Bomber",
    type: "troop",
    cost: 3,
    hp: 170,
    dmg: 65,
    hit: 1.4,
    speed: 40,
    range: 95,
    radius: 14,
    color: "#f87171",
    splash: 45,
    desc: "Area damage thrower.",
  },
  fireball: {
    id: "fireball",
    name: "Fireball",
    type: "spell",
    cost: 4,
    dmg: 170,
    radius: 58,
    color: "#f97316",
    desc: "Area spell damage.",
  },
  arrows: {
    id: "arrows",
    name: "Arrows",
    type: "spell",
    cost: 3,
    dmg: 95,
    radius: 72,
    color: "#a78bfa",
    desc: "Wide area spell.",
  },
  cannon: {
    id: "cannon",
    name: "Cannon",
    type: "building",
    cost: 3,
    hp: 420,
    dmg: 55,
    hit: 0.9,
    range: 125,
    radius: 22,
    life: 24,
    color: "#94a3b8",
    desc: "Defensive building.",
  },
};

export const DECK: readonly string[] = [
  "knight",
  "archers",
  "spears",
  "giant",
  "bomber",
  "fireball",
  "arrows",
  "cannon",
];

export function cardById(id: string): CardDef | undefined {
  return CARDS[id];
}

/* --------------------------------- levels --------------------------------- */

export interface TowerConfig {
  playerKingHp: number;
  playerPrincessHp: number;
  enemyKingHp: number;
  enemyPrincessHp: number;
}

export interface BotConfig {
  deck: string[];
  thinkMin: number;
  thinkMax: number;
  aggression: number;
}

export interface LevelObjective {
  type: "crowns" | "destroy_king";
  target?: number;
  text: string;
}

/** One campaign tuning entry (handcrafted or generated endless). */
export interface ClashLevel {
  id: number;
  name: string;
  objective: LevelObjective;
  time: number;
  playerElixirStart: number;
  botElixirStart: number;
  elixirRateMul: number;
  bot: BotConfig;
  towers: TowerConfig;
  reward: number;
  endless?: boolean;
}

/* --------------------------------- random --------------------------------- */

/** Legacy seeded RNG (level generator), byte-identical to the old game. */
export function seededRand(seed: number): RandomFn {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mulberry32: deterministic RNG used by tests and match setup. */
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

function pick<T>(items: readonly T[], random: RandomFn): T {
  return items[Math.floor(random() * items.length)] as T;
}

export function shuffle<T>(items: readonly T[], random: RandomFn = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return out;
}

/* ------------------------------- utilities ------------------------------- */

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function sideSign(side: Side): number {
  return side === "player" ? -1 : 1;
}

export function enemySide(side: Side): Side {
  return side === "player" ? "enemy" : "player";
}

export function laneForX(x: number): Lane {
  return x < W / 2 ? "left" : "right";
}

export function bridgeX(lane: Lane): number {
  return lane === "left" ? BRIDGES[0] : BRIDGES[1];
}

/* ----------------------------- endless levels ----------------------------- */

/**
 * Deterministic endless generator for level 101+, ported from the legacy game.
 * The legacy index is 1-based and seeded by level number, never Math.random().
 */
export function generateEndlessLevel(levelNum: number): ClashLevel {
  const n = Math.max(1, Math.floor(levelNum || 1));
  const random = seededRand(n * 2654435761);
  const tier = n - CAMPAIGN_LEVELS; // 1-based endless index
  const namesA = [
    "Endless Siege",
    "Endless Arena",
    "Endless Assault",
    "Endless War",
    "Endless Onslaught",
    "Endless Gauntlet",
    "Endless Rift",
  ];
  const namesB = [
    "North",
    "South",
    "East",
    "West",
    "Prime",
    "Alpha",
    "Omega",
    "Storm",
    "Iron",
    "Crimson",
  ];
  const name = `${pick(namesA, random)} ${pick(namesB, random)} ${n}`;
  const enemyKing = Math.floor(2800 + tier * 18 + random() * 120);
  const enemyPrincess = Math.floor(1750 + tier * 12 + random() * 80);
  const playerKing = Math.max(1700, Math.floor(2200 - Math.min(300, tier * 3)));
  const playerPrincess = Math.max(950, Math.floor(1250 - Math.min(180, tier * 2)));
  const time = tier % 3 === 0 ? 150 : tier % 3 === 1 ? 160 : 170;
  const pStart = 5;
  const bStart = Math.min(7, 5 + Math.floor(tier / 20));
  const thinkMin = +(Math.max(0.35, 0.75 - Math.min(0.25, tier * 0.004))).toFixed(2);
  const thinkMax = +(Math.max(0.75, 1.35 - Math.min(0.35, tier * 0.005))).toFixed(2);
  const aggression = +(Math.min(0.99, 0.75 + Math.min(0.24, tier * 0.003))).toFixed(2);
  const deckPool = [
    ["giant", "bomber", "fireball", "archers", "knight", "arrows", "cannon", "spears"],
    ["giant", "fireball", "bomber", "knight", "archers", "arrows", "cannon", "spears"],
    ["bomber", "giant", "knight", "archers", "fireball", "arrows", "spears", "cannon"],
    ["giant", "knight", "bomber", "archers", "fireball", "arrows", "cannon", "spears"],
  ];
  const baseDeck = pick(deckPool, random).slice();
  for (let i = baseDeck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = baseDeck[i] as string;
    baseDeck[i] = baseDeck[j] as string;
    baseDeck[j] = tmp;
  }
  const objectiveRoll = Math.floor(random() * 10);
  let objective: LevelObjective;
  if (objectiveRoll === 0) {
    objective = { type: "destroy_king", text: "Endless challenge: destroy the King Tower" };
  } else if (objectiveRoll === 1) {
    objective = { type: "crowns", target: 2, text: "Endless challenge: win by 2+ crowns" };
  } else {
    objective = { type: "crowns", target: 1, text: "Endless challenge: win the battle" };
  }
  const reward = 30 + Math.floor(tier / 2);
  return {
    id: n,
    name,
    objective,
    time,
    playerElixirStart: pStart,
    botElixirStart: bStart,
    elixirRateMul: 1,
    bot: { deck: baseDeck, thinkMin, thinkMax, aggression },
    towers: {
      playerKingHp: playerKing,
      playerPrincessHp: playerPrincess,
      enemyKingHp: enemyKing,
      enemyPrincessHp: enemyPrincess,
    },
    reward,
    endless: true,
  };
}

/* --------------------------- level validation ---------------------------- */

const OBJECTIVE_TYPES: readonly string[] = ["crowns", "destroy_king"];

/** Structural problems with a level definition (empty = valid). */
export function levelProblems(level: ClashLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name.trim()) problems.push("Level name is empty.");
  if (!OBJECTIVE_TYPES.includes(level.objective?.type ?? "")) {
    problems.push(`Objective type "${level.objective?.type ?? ""}" is unknown.`);
  }
  if (level.objective?.type === "crowns") {
    const target = level.objective.target;
    if (!Number.isInteger(target) || (target ?? 0) < 1 || (target ?? 0) > 3) {
      problems.push("Crown objective target must be 1-3.");
    }
  }
  if (!level.objective?.text.trim()) problems.push("Objective text is empty.");
  if (!Number.isFinite(level.time) || level.time < 30 || level.time > 300) {
    problems.push(`Match time ${level.time} is out of range (30-300).`);
  }
  for (const [key, value] of [
    ["player elixir start", level.playerElixirStart],
    ["bot elixir start", level.botElixirStart],
  ] as const) {
    if (!Number.isFinite(value) || value < 0 || value > MAX_ELIXIR) {
      problems.push(`${key} ${value} must be 0-${MAX_ELIXIR}.`);
    }
  }
  if (!Number.isFinite(level.elixirRateMul) || level.elixirRateMul < 0.5 || level.elixirRateMul > 3) {
    problems.push(`Elixir rate multiplier ${level.elixirRateMul} is out of range (0.5-3).`);
  }
  if (!Array.isArray(level.bot?.deck) || level.bot.deck.length !== 8) {
    problems.push("Bot deck must contain exactly 8 cards.");
  } else {
    const seen = new Set<string>();
    for (const cardId of level.bot.deck) {
      if (!CARDS[cardId]) problems.push(`Bot deck card "${cardId}" is unknown.`);
      if (seen.has(cardId)) problems.push(`Bot deck card "${cardId}" is duplicated.`);
      seen.add(cardId);
    }
  }
  if (!Number.isFinite(level.bot?.thinkMin) || level.bot.thinkMin <= 0) {
    problems.push("Bot thinkMin must be positive.");
  }
  if (!Number.isFinite(level.bot?.thinkMax) || level.bot.thinkMax < (level.bot?.thinkMin ?? 0)) {
    problems.push("Bot thinkMax must be >= thinkMin.");
  }
  if (!Number.isFinite(level.bot?.aggression) || level.bot.aggression < 0 || level.bot.aggression > 1) {
    problems.push(`Bot aggression ${level.bot?.aggression} must be 0-1.`);
  }
  for (const [key, value] of [
    ["player king HP", level.towers?.playerKingHp],
    ["player princess HP", level.towers?.playerPrincessHp],
    ["enemy king HP", level.towers?.enemyKingHp],
    ["enemy princess HP", level.towers?.enemyPrincessHp],
  ] as const) {
    if (!Number.isFinite(value) || value < 100 || value > 12000) {
      problems.push(`${key} ${value} is out of range (100-12000).`);
    }
  }
  if (!Number.isFinite(level.reward) || level.reward < 0) problems.push("Reward must be >= 0.");
  return problems;
}

/**
 * A level is solvable when it is structurally valid and the arena leaves a
 * real chance: both sides have towers, a deck and enough time for a push.
 */
export function isLevelSolvable(level: ClashLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  return (
    level.time >= 30 &&
    level.towers.playerKingHp > 0 &&
    level.towers.playerPrincessHp > 0 &&
    level.towers.enemyKingHp > 0 &&
    level.towers.enemyPrincessHp > 0
  );
}

/* ------------------------------ match state ------------------------------ */

export interface Tower {
  id: string;
  side: Side;
  kind: "king" | "princess";
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  range: number;
  dmg: number;
  hit: number;
  cd: number;
  active: boolean;
  dead: boolean;
  radius: number;
}

export interface Unit {
  id: string;
  side: Side;
  card: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dmg: number;
  hit: number;
  cd: number;
  speed: number;
  range: number;
  radius: number;
  splash: number;
  towerOnly: boolean;
  color: string;
  lane: Lane;
}

export interface Building {
  id: string;
  side: Side;
  card: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dmg: number;
  hit: number;
  cd: number;
  range: number;
  radius: number;
  life: number;
  color: string;
}

export interface Effect {
  type: "ring" | "pulse" | "hit";
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  color: string;
}

export interface ClashStats {
  deployed: number;
  spells: number;
  towers: number;
}

export type MatchPhase = "play" | "overtime" | "over";
export type MatchWinner = "player" | "enemy" | "draw";

export interface MatchState {
  phase: MatchPhase;
  levelNum: number;
  level: ClashLevel;
  timeLeft: number;
  overtime: boolean;
  elixir: number;
  botElixir: number;
  crowns: { player: number; enemy: number };
  towers: Tower[];
  units: Unit[];
  buildings: Building[];
  effects: Effect[];
  deckQueue: string[];
  hand: string[];
  next: string;
  botQueue: string[];
  botHand: string[];
  botNext: string;
  selected: number | null;
  winner: MatchWinner | null;
  reason: string;
  botTimer: number;
  botThinkMin: number;
  botThinkMax: number;
  botAggression: number;
  /** False in online duels where both sides are human: skips the bot AI. */
  botEnabled?: boolean;
  elixirRateMul: number;
  frozen: boolean;
  random: RandomFn;
  stats: ClashStats;
  nextId: number;
}

function makeTower(
  side: Side,
  kind: "king" | "princess",
  x: number,
  y: number,
  hpOverride: number,
): Tower {
  const isKing = kind === "king";
  return {
    id: `${side}-${kind}-${Math.round(x)}`,
    side,
    kind,
    x,
    y,
    hp: hpOverride,
    maxHp: hpOverride,
    range: isKing ? 130 : 120,
    dmg: isKing ? 55 : 45,
    hit: 0.9,
    cd: 0,
    active: !isKing,
    dead: false,
    radius: isKing ? 34 : 28,
  };
}

export function initialTowers(config: Partial<TowerConfig> = {}): Tower[] {
  const playerKing = config.playerKingHp ?? 2400;
  const playerPrincess = config.playerPrincessHp ?? 1400;
  const enemyKing = config.enemyKingHp ?? 2400;
  const enemyPrincess = config.enemyPrincessHp ?? 1400;
  return [
    makeTower("player", "princess", W * 0.22, H - 210, playerPrincess),
    makeTower("player", "king", W * 0.5, H - 105, playerKing),
    makeTower("player", "princess", W * 0.78, H - 210, playerPrincess),
    makeTower("enemy", "princess", W * 0.22, 210, enemyPrincess),
    makeTower("enemy", "king", W * 0.5, 105, enemyKing),
    makeTower("enemy", "princess", W * 0.78, 210, enemyPrincess),
  ];
}

export function newMatch(levelNum: number, level: ClashLevel, random: RandomFn = Math.random): MatchState {
  const deck = shuffle(DECK, random);
  const botDeckBase =
    Array.isArray(level.bot?.deck) && level.bot.deck.length === 8 ? level.bot.deck.slice() : DECK.slice();
  const botDeck = shuffle(botDeckBase, random);
  return {
    phase: "play",
    levelNum: Math.max(1, Math.floor(levelNum)),
    level,
    timeLeft: level.time ?? MATCH_TIME,
    overtime: false,
    elixir: clamp(level.playerElixirStart ?? START_ELIXIR, 0, MAX_ELIXIR),
    botElixir: clamp(level.botElixirStart ?? START_ELIXIR, 0, MAX_ELIXIR),
    crowns: { player: 0, enemy: 0 },
    towers: initialTowers(level.towers ?? {}),
    units: [],
    buildings: [],
    effects: [],
    deckQueue: deck.slice(4),
    hand: deck.slice(0, 4),
    next: deck[4] as string,
    botQueue: botDeck.slice(4),
    botHand: botDeck.slice(0, 4),
    botNext: botDeck[4] as string,
    selected: null,
    winner: null,
    reason: "",
    botTimer: 1.2,
    botThinkMin: level.bot?.thinkMin ?? 0.9,
    botThinkMax: level.bot?.thinkMax ?? 1.8,
    botAggression: level.bot?.aggression ?? 0.35,
    botEnabled: true,
    elixirRateMul: level.elixirRateMul ?? 1,
    frozen: false,
    random,
    stats: { deployed: 0, spells: 0, towers: 0 },
    nextId: 1,
  };
}

/* ------------------------------ deployment ------------------------------- */

export function canDeploy(state: MatchState, side: Side, cardId: string, x: number, y: number): boolean {
  const card = cardById(cardId);
  if (!card || state.phase === "over") return false;
  const elixir = side === "player" ? state.elixir : state.botElixir;
  if (elixir < card.cost) return false;
  const px = clamp(x, 40, W - 40);
  const py = clamp(y, 60, H - 60);
  if (card.type === "spell") return true;
  const lane = laneForX(px);
  const foe = enemySide(side);
  const enemyPrincessDead = state.towers.some(
    (tower) =>
      tower.side === foe &&
      tower.kind === "princess" &&
      tower.dead &&
      ((lane === "left" && tower.x < W / 2) || (lane === "right" && tower.x > W / 2)),
  );
  if (side === "player") {
    const limit = enemyPrincessDead ? RIVER_Y - 70 : RIVER_Y + 8;
    if (py < limit) return false;
  } else {
    const limit = enemyPrincessDead ? RIVER_Y + 70 : RIVER_Y - 8;
    if (py > limit) return false;
  }
  return true;
}

function spendElixir(state: MatchState, side: Side, amount: number): void {
  if (side === "player") state.elixir = clamp(state.elixir - amount, 0, MAX_ELIXIR);
  else state.botElixir = clamp(state.botElixir - amount, 0, MAX_ELIXIR);
}

function cycleHand(state: MatchState, side: Side, cardId: string): void {
  const hand = side === "player" ? state.hand : state.botHand;
  const queue = side === "player" ? state.deckQueue : state.botQueue;
  const index = hand.indexOf(cardId);
  if (index < 0) return;
  const nextCard = queue.shift() ?? cardId;
  queue.push(cardId);
  hand[index] = nextCard;
  if (side === "player") state.next = state.deckQueue[0] ?? cardId;
  else state.botNext = state.botQueue[0] ?? cardId;
}

function spawnTroop(state: MatchState, side: Side, card: CardDef, x: number, y: number): void {
  const count = card.count ?? 1;
  for (let i = 0; i < count; i += 1) {
    const ox = count === 1 ? 0 : (i - (count - 1) / 2) * 18;
    const oy = count === 1 ? 0 : i % 2 === 0 ? -8 : 8;
    state.units.push({
      id: `u${state.nextId++}`,
      side,
      card: card.id,
      x: clamp(x + ox, 30, W - 30),
      y: clamp(y + oy, 40, H - 40),
      hp: card.hp ?? 1,
      maxHp: card.hp ?? 1,
      dmg: card.dmg,
      hit: card.hit ?? 1,
      cd: state.random() * 0.3,
      speed: card.speed ?? 0,
      range: card.range ?? 0,
      radius: card.radius,
      splash: card.splash ?? 0,
      towerOnly: Boolean(card.towerOnly),
      color: card.color,
      lane: laneForX(x),
    });
  }
}

function spawnBuilding(state: MatchState, side: Side, card: CardDef, x: number, y: number): void {
  state.buildings.push({
    id: `b${state.nextId++}`,
    side,
    card: card.id,
    x: clamp(x, 40, W - 40),
    y: clamp(y, 60, H - 60),
    hp: card.hp ?? 1,
    maxHp: card.hp ?? 1,
    dmg: card.dmg,
    hit: card.hit ?? 1,
    cd: 0,
    range: card.range ?? 0,
    radius: card.radius,
    life: card.life ?? 20,
    color: card.color,
  });
}

export function damageTower(state: MatchState, tower: Tower, dmg: number): void {
  if (tower.dead) return;
  tower.hp -= dmg;
  if (tower.kind === "king" && !tower.active) tower.active = true;
  if (tower.hp <= 0) {
    tower.hp = 0;
    tower.dead = true;
    state.stats.towers += 1;
    state.crowns[tower.side === "player" ? "enemy" : "player"] += 1;
    state.effects.push({ type: "ring", x: tower.x, y: tower.y, r: 20, maxR: 70, life: 0.8, color: "#fbbf24" });
    if (tower.kind === "princess") {
      const king = state.towers.find((entry) => entry.side === tower.side && entry.kind === "king");
      if (king) king.active = true;
    }
    if (tower.kind === "king") {
      const winner: MatchWinner = tower.side === "player" ? "enemy" : "player";
      endMatch(state, winner, "King tower destroyed");
    }
  }
}

function applySpell(state: MatchState, side: Side, card: CardDef, x: number, y: number): void {
  const foe = enemySide(side);
  for (const unit of state.units) {
    if (unit.side !== foe) continue;
    if (dist(x, y, unit.x, unit.y) <= card.radius) unit.hp -= card.dmg;
  }
  for (const building of state.buildings) {
    if (building.side !== foe) continue;
    if (dist(x, y, building.x, building.y) <= card.radius + building.radius) building.hp -= card.dmg;
  }
  for (const tower of state.towers) {
    if (tower.side !== foe || tower.dead) continue;
    if (dist(x, y, tower.x, tower.y) <= card.radius + tower.radius) damageTower(state, tower, card.dmg);
  }
  state.effects.push({ type: "ring", x, y, r: 10, maxR: card.radius, life: 0.45, color: card.color });
}

export function deployCard(state: MatchState, side: Side, cardId: string, x: number, y: number): boolean {
  if (!canDeploy(state, side, cardId, x, y)) return false;
  const card = cardById(cardId);
  if (!card) return false;
  spendElixir(state, side, card.cost);
  cycleHand(state, side, cardId);
  if (side === "player") {
    if (card.type === "spell") state.stats.spells += 1;
    else state.stats.deployed += 1;
  }
  if (card.type === "spell") {
    applySpell(state, side, card, x, y);
  } else if (card.type === "building") {
    spawnBuilding(state, side, card, x, y);
  } else {
    spawnTroop(state, side, card, x, y);
  }
  state.effects.push({
    type: "pulse",
    x,
    y,
    r: 8,
    maxR: 28,
    life: 0.3,
    color: side === "player" ? "#60a5fa" : "#f87171",
  });
  return true;
}

/* ------------------------------- simulation ------------------------------ */

type Target =
  | { type: "unit"; obj: Unit }
  | { type: "building"; obj: Building }
  | { type: "tower"; obj: Tower };

function targetFor(unit: Unit, state: MatchState): Target | null {
  const foe = enemySide(unit.side);
  const candidates: Target[] = [];
  if (!unit.towerOnly) {
    for (const other of state.units) {
      if (other.side === foe && other.hp > 0) candidates.push({ type: "unit", obj: other });
    }
    for (const building of state.buildings) {
      if (building.side === foe && building.hp > 0) candidates.push({ type: "building", obj: building });
    }
  }
  for (const tower of state.towers) {
    if (tower.side === foe && !tower.dead && (tower.kind !== "king" || tower.active)) {
      candidates.push({ type: "tower", obj: tower });
    }
  }
  if (candidates.length === 0) {
    for (const tower of state.towers) {
      if (tower.side === foe && !tower.dead) candidates.push({ type: "tower", obj: tower });
    }
  }
  let best: Target | null = null;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const distance = dist(unit.x, unit.y, candidate.obj.x, candidate.obj.y) - (candidate.obj.radius || 0);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }
  return best;
}

function moveUnit(unit: Unit, state: MatchState, dt: number): void {
  const target = targetFor(unit, state);
  if (!target) return;
  const obj = target.obj;
  const distance = dist(unit.x, unit.y, obj.x, obj.y) - (obj.radius || 0);
  if (distance <= unit.range) return;
  let tx = obj.x;
  let ty = obj.y;
  const needBridge =
    (unit.side === "player" && unit.y > RIVER_Y && obj.y < RIVER_Y) ||
    (unit.side === "enemy" && unit.y < RIVER_Y && obj.y > RIVER_Y);
  if (needBridge) {
    const bx = bridgeX(unit.lane || laneForX(unit.x));
    const onBridgeY = unit.side === "player" ? RIVER_Y + 20 : RIVER_Y - 20;
    const pastBridgeY = unit.side === "player" ? RIVER_Y - 20 : RIVER_Y + 20;
    const atBridgeX = Math.abs(unit.x - bx) < 26;
    if (!atBridgeX) {
      tx = bx;
      ty = onBridgeY;
    } else if (
      (unit.side === "player" && unit.y > pastBridgeY) ||
      (unit.side === "enemy" && unit.y < pastBridgeY)
    ) {
      tx = bx;
      ty = obj.y;
    }
  }
  const dx = tx - unit.x;
  const dy = ty - unit.y;
  const length = Math.hypot(dx, dy) || 1;
  unit.x = clamp(unit.x + (dx / length) * unit.speed * dt, 24, W - 24);
  unit.y = clamp(unit.y + (dy / length) * unit.speed * dt, 24, H - 24);
}

function attackTarget(state: MatchState, attacker: Unit, target: Target, dt: number): void {
  attacker.cd -= dt;
  if (attacker.cd > 0) return;
  const obj = target.obj;
  const distance = dist(attacker.x, attacker.y, obj.x, obj.y) - (obj.radius || 0);
  if (distance > attacker.range) return;
  attacker.cd = attacker.hit;
  if (target.type === "unit") {
    const hitUnit = target.obj;
    hitUnit.hp -= attacker.dmg;
    if (attacker.splash) {
      for (const other of state.units) {
        if (other.side !== hitUnit.side || other === hitUnit) continue;
        if (dist(hitUnit.x, hitUnit.y, other.x, other.y) <= attacker.splash) {
          other.hp -= attacker.dmg * 0.7;
        }
      }
    }
  } else if (target.type === "building") {
    target.obj.hp -= attacker.dmg;
  } else {
    damageTower(state, target.obj, attacker.dmg);
  }
  state.effects.push({ type: "hit", x: obj.x, y: obj.y, r: 8, maxR: 8, life: 0.18, color: attacker.color });
}

function updateUnits(state: MatchState, dt: number): void {
  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    const target = targetFor(unit, state);
    if (target) {
      const distance = dist(unit.x, unit.y, target.obj.x, target.obj.y) - (target.obj.radius || 0);
      if (distance <= unit.range) attackTarget(state, unit, target, dt);
      else moveUnit(unit, state, dt);
    } else {
      unit.y += sideSign(unit.side) * unit.speed * dt;
    }
  }
  state.units = state.units.filter((unit) => unit.hp > 0);
}

function updateBuildings(state: MatchState, dt: number): void {
  for (const building of state.buildings) {
    building.life -= dt;
    if (building.life <= 0) {
      building.hp = 0;
      continue;
    }
    building.cd -= dt;
    if (building.cd > 0) continue;
    const foe = enemySide(building.side);
    let best: Unit | null = null;
    let bestDistance = Infinity;
    for (const unit of state.units) {
      if (unit.side !== foe || unit.hp <= 0) continue;
      const distance = dist(building.x, building.y, unit.x, unit.y);
      if (distance <= building.range && distance < bestDistance) {
        bestDistance = distance;
        best = unit;
      }
    }
    if (best) {
      building.cd = building.hit;
      best.hp -= building.dmg;
      state.effects.push({ type: "hit", x: best.x, y: best.y, r: 6, maxR: 6, life: 0.15, color: building.color });
    }
  }
  state.buildings = state.buildings.filter((building) => building.hp > 0);
}

function updateTowers(state: MatchState, dt: number): void {
  for (const tower of state.towers) {
    if (tower.dead || !tower.active) continue;
    tower.cd -= dt;
    if (tower.cd > 0) continue;
    const foe = enemySide(tower.side);
    let best: Unit | Building | null = null;
    let bestDistance = Infinity;
    const consider = (obj: Unit | Building): void => {
      const distance = dist(tower.x, tower.y, obj.x, obj.y);
      if (distance <= tower.range && distance < bestDistance) {
        bestDistance = distance;
        best = obj;
      }
    };
    for (const unit of state.units) if (unit.side === foe && unit.hp > 0) consider(unit);
    for (const building of state.buildings) if (building.side === foe && building.hp > 0) consider(building);
    if (best) {
      const target = best as Unit | Building;
      tower.cd = tower.hit;
      target.hp -= tower.dmg;
      state.effects.push({ type: "hit", x: target.x, y: target.y, r: 6, maxR: 6, life: 0.15, color: "#fde68a" });
    }
  }
  state.units = state.units.filter((unit) => unit.hp > 0);
  state.buildings = state.buildings.filter((building) => building.hp > 0);
}

export function endMatch(state: MatchState, winner: MatchWinner, reason: string): void {
  if (state.phase === "over") return;
  state.phase = "over";
  state.winner = winner;
  state.reason = reason;
}

export function checkTimerEnd(state: MatchState): void {
  if (state.phase === "over") return;
  if (state.timeLeft > 0) return;
  if (!state.overtime) {
    if (state.crowns.player !== state.crowns.enemy) {
      endMatch(
        state,
        state.crowns.player > state.crowns.enemy ? "player" : "enemy",
        "Time over",
      );
      return;
    }
    state.overtime = true;
    state.phase = "overtime";
    state.timeLeft = OVERTIME_TIME;
    return;
  }
  const lowest = (side: Side): number => {
    const values = state.towers.filter((tower) => tower.side === side && !tower.dead).map((tower) => tower.hp);
    return values.length ? Math.min(...values) : 0;
  };
  const playerLow = lowest("player");
  const enemyLow = lowest("enemy");
  if (playerLow === enemyLow) endMatch(state, "draw", "Draw");
  else endMatch(state, playerLow > enemyLow ? "player" : "enemy", "Tiebreaker");
}

function updateElixir(state: MatchState, dt: number): void {
  const base = state.timeLeft <= DOUBLE_TIME || state.overtime ? ELIXIR_RATE_X2 : ELIXIR_RATE;
  const rate = base * (state.elixirRateMul || 1);
  state.elixir = clamp(state.elixir + rate * dt, 0, MAX_ELIXIR);
  state.botElixir = clamp(state.botElixir + rate * dt, 0, MAX_ELIXIR);
}

function botThink(state: MatchState, dt: number): void {
  if (state.botEnabled === false) return;
  state.botTimer -= dt;
  if (state.botTimer > 0 || state.phase === "over") return;
  const thinkMin = state.botThinkMin ?? 0.9;
  const thinkMax = state.botThinkMax ?? 1.8;
  state.botTimer = thinkMin + state.random() * Math.max(0.1, thinkMax - thinkMin);
  const playable = state.botHand.filter((id) => (cardById(id)?.cost ?? Infinity) <= state.botElixir);
  if (playable.length === 0) {
    state.botTimer = 0.35;
    return;
  }
  let threat: Unit | null = null;
  let threatDistance = Infinity;
  for (const unit of state.units) {
    if (unit.side !== "player") continue;
    if (unit.y < RIVER_Y) {
      const distance = RIVER_Y - unit.y;
      if (distance < threatDistance) {
        threatDistance = distance;
        threat = unit;
      }
    }
  }
  let cardId = playable[Math.floor(state.random() * playable.length)] as string;
  const aggression = state.botAggression ?? 0.35;
  if (threat) {
    const defPool = ["cannon", "spears", "archers", "knight", "bomber", "arrows", "fireball", "giant"];
    const defence = playable.find((id) => defPool.includes(id));
    if (defence) cardId = defence;
    if (state.random() < aggression * 0.35) {
      const spell = playable.find((id) => id === "fireball" || id === "arrows");
      if (spell) cardId = spell;
    }
  } else {
    const pushPool = ["giant", "knight", "archers", "bomber", "spears", "fireball", "arrows", "cannon"];
    const push = playable.find((id) => pushPool.includes(id));
    if (push && (state.botElixir >= 5 || state.random() < aggression)) cardId = push;
    if (state.random() < aggression * 0.25) {
      const heavy = playable.find((id) => id === "giant" || id === "bomber");
      if (heavy) cardId = heavy;
    }
  }
  const card = cardById(cardId);
  if (!card) return;
  let x = W * (0.3 + state.random() * 0.4);
  let y = 260;
  if (card.type === "spell") {
    let tx = W / 2;
    let ty = H - 260;
    let best = 0;
    for (const unit of state.units) {
      if (unit.side !== "player") continue;
      let count = 0;
      for (const other of state.units) {
        if (other.side === "player" && dist(unit.x, unit.y, other.x, other.y) < card.radius) count += 1;
      }
      if (count > best) {
        best = count;
        tx = unit.x;
        ty = unit.y;
      }
    }
    if (best === 0) {
      tx = W / 2;
      ty = H - 220;
    }
    x = tx;
    y = ty;
  } else if (threat) {
    x = clamp(threat.x + (state.random() - 0.5) * 40, 60, W - 60);
    y = clamp(threat.y - 40, 120, RIVER_Y - 30);
    if (card.type === "building") y = clamp(threat.y - 70, 140, RIVER_Y - 40);
  } else {
    const lane: Lane = state.random() < 0.5 ? "left" : "right";
    x = bridgeX(lane) + (state.random() - 0.5) * 30;
    y = card.type === "building" ? 300 : 260;
    if (card.id === "giant") y = 170;
  }
  deployCard(state, "enemy", cardId, x, y);
}

function updateEffects(state: MatchState, dt: number): void {
  for (const effect of state.effects) {
    effect.life -= dt;
    if (effect.type === "ring" || effect.type === "pulse") effect.r = lerp(effect.r, effect.maxR, 0.18);
  }
  state.effects = state.effects.filter((effect) => effect.life > 0);
}

/** One fixed simulation step (1/60 s): timer, elixir, bot, units, towers, effects. */
export function step(state: MatchState, dt: number): void {
  if (state.phase === "over") return;
  if (!state.frozen) state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    checkTimerEnd(state);
  }
  updateElixir(state, dt);
  botThink(state, dt);
  updateUnits(state, dt);
  updateBuildings(state, dt);
  updateTowers(state, dt);
  updateEffects(state, dt);
  if (state.overtime && state.winner === null) {
    if (state.crowns.player !== state.crowns.enemy) {
      endMatch(
        state,
        state.crowns.player > state.crowns.enemy ? "player" : "enemy",
        "Sudden death tower",
      );
    }
  }
}

/**
 * Applies the campaign objective to a finished match. Ported from the legacy
 * `finishIfOver`: a "2+ crowns" level is a loss when the player did not meet it.
 */
export function enforceObjective(state: MatchState): void {
  if (state.phase !== "over") return;
  const objective = state.level.objective;
  if (
    state.winner === "player" &&
    objective.type === "crowns" &&
    objective.target === 2 &&
    state.reason !== "King tower destroyed" &&
    state.reason !== "Sudden death tower"
  ) {
    if (state.crowns.player < 2 || state.crowns.player <= state.crowns.enemy) {
      state.winner = "enemy";
      state.reason = "Objective failed (need 2+ crowns)";
    }
  }
}
