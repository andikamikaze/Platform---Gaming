/*
 * Sword Master rules: cards, relics, potions, events, combat and campaign
 * helpers. Pure TypeScript - no Phaser, no DOM - so whole runs can be driven
 * headlessly by tests. Ported from Gaming/sword-master.js.
 */
import {
  CAMPAIGN_LEVELS,
  EVENT_COUNT,
  levelConfig,
  type EnemyPattern,
  type LevelType,
  type SwordEnemyDef,
  type SwordLevelData,
} from "./levels";
import { mulberry32, pick as pickRandom, shuffle, type RandomFn } from "./rng";

/* ------------------------------- constants -------------------------------- */

export const HP0 = 72;
export const ENERGY = 3;
export const HAND = 5;
export const ACTS = 3;
export const POT_SLOTS = 3;
export const MAX_LEVEL = 9999;

const RARITY_W: Record<Rarity, number> = { common: 60, uncommon: 30, rare: 10 };
const PRICE: Record<Rarity, number> = { common: 45, uncommon: 68, rare: 135 };

export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/* --------------------------------- types ---------------------------------- */

export type CardType = "attack" | "skill" | "power";
export type Rarity = "common" | "uncommon" | "rare";

export interface CardEffects {
  dmg?: number;
  block?: number;
  draw?: number;
  strength?: number;
  doubleStr?: number;
  metal?: number;
  demon?: number;
  vuln?: number;
  weak?: number;
  poison?: number;
  enStr?: number;
  heal?: number;
  healOnDmg?: number;
  energy?: number;
  selfDmg?: number;
  copyDiscard?: number;
  exhaust?: number;
  hits?: number;
  aoe?: number;
  xcost?: number;
  strmult?: number;
  rampage?: number;
  cost?: number;
}

export interface CardDef {
  name: string;
  type: CardType;
  cost: number;
  rarity: Rarity;
  e: CardEffects;
  up: CardEffects;
}

export interface CardInstance {
  uid: number;
  id: CardId;
  up: boolean;
  ramp: number;
}

export interface Combatant {
  hp: number;
  maxHp: number;
  block: number;
  str: number;
  vuln: number;
  weak: number;
  poison: number;
  metal: number;
  demon: number;
}

export interface EnemyState extends Combatant {
  name: string;
  dmg: number;
  pat: EnemyPattern[];
  mi: number;
  intent: EnemyPattern;
}

export interface CombatCheats {
  god: boolean;
  energy: boolean;
}

export interface CombatState {
  kind: LevelType;
  levelDef: SwordLevelData;
  byId: Record<number, CardInstance>;
  rnd: RandomFn;
  draw: number[];
  hand: number[];
  discard: number[];
  exhaust: number[];
  energy: number;
  maxEnergy: number;
  turn: number;
  target: number;
  p: Combatant;
  enemies: EnemyState[];
  phase: "player" | "enemy" | "won" | "lost";
  log: string;
  cheats: CombatCheats;
}

export interface RewardState {
  gold: number;
  cards: CardId[];
  relic: RelicId | null;
  kind: LevelType;
  picked: boolean;
  level: number;
}

export interface ShopItem {
  id: CardId;
  price: number;
  sold?: boolean;
}

export interface ShopState {
  cards: ShopItem[];
  relic: { id: RelicId; price: number; sold?: boolean } | null;
  pots: { id: PotionId; price: number; sold?: boolean }[];
  removePrice: number;
  removed: boolean;
}

export interface RestState {
  smith: boolean;
  healPct: number;
}

export interface EventState {
  idx: number;
  done: boolean;
  msg: string;
}

export type RunScreen =
  | "map"
  | "combat"
  | "reward"
  | "shop"
  | "rest"
  | "event"
  | "over"
  | "win";

export interface RunState {
  asc: number;
  hp: number;
  maxHp: number;
  gold: number;
  level: number;
  act: number;
  deck: CardInstance[];
  relics: RelicId[];
  potions: (PotionId | null)[];
  screen: RunScreen;
  combat: CombatState | null;
  reward: RewardState | null;
  shop: ShopState | null;
  rest: RestState | null;
  event: EventState | null;
  seed: number;
  removeMode: boolean;
  levelDef: SwordLevelData | null;
  nextUid: number;
  log: string;
}

/* ------------------------------ card content ------------------------------ */

/* e = efek; up = override saat upgrade. Cost X = -1. */
const CARD_TABLE = {
  strike: { name: "Strike", type: "attack", cost: 1, rarity: "common", e: { dmg: 6 }, up: { dmg: 9 } },
  defend: { name: "Defend", type: "skill", cost: 1, rarity: "common", e: { block: 5 }, up: { block: 8 } },
  bash: { name: "Bash", type: "attack", cost: 2, rarity: "common", e: { dmg: 8, vuln: 2 }, up: { dmg: 10, vuln: 3 } },
  cleave: { name: "Cleave", type: "attack", cost: 1, rarity: "common", e: { dmg: 8, aoe: 1 }, up: { dmg: 11 } },
  ironwave: { name: "Iron Wave", type: "attack", cost: 1, rarity: "common", e: { dmg: 5, block: 5 }, up: { dmg: 7, block: 7 } },
  pommel: { name: "Pommel", type: "attack", cost: 1, rarity: "common", e: { dmg: 9, draw: 1 }, up: { dmg: 10, draw: 2 } },
  twin: { name: "Twin Strike", type: "attack", cost: 1, rarity: "common", e: { dmg: 5, hits: 2 }, up: { dmg: 7 } },
  anger: { name: "Anger", type: "attack", cost: 0, rarity: "common", e: { dmg: 6, copyDiscard: 1 }, up: { dmg: 8 } },
  shrug: { name: "Shrug It Off", type: "skill", cost: 1, rarity: "common", e: { block: 8, draw: 1 }, up: { block: 11 } },
  warcry: { name: "Warcry", type: "skill", cost: 0, rarity: "common", e: { draw: 2 }, up: { draw: 3 } },
  poisonstab: { name: "Poison Stab", type: "attack", cost: 1, rarity: "common", e: { dmg: 4, poison: 3 }, up: { dmg: 6, poison: 4 } },
  clothes: { name: "Clothesline", type: "attack", cost: 2, rarity: "uncommon", e: { dmg: 12, weak: 2 }, up: { dmg: 16, weak: 3 } },
  heavy: { name: "Heavy Blade", type: "attack", cost: 2, rarity: "uncommon", e: { dmg: 14, strmult: 3 }, up: { dmg: 18 } },
  inflame: { name: "Inflame", type: "power", cost: 1, rarity: "uncommon", e: { strength: 2 }, up: { strength: 3 } },
  metal: { name: "Metallicize", type: "power", cost: 1, rarity: "uncommon", e: { metal: 3 }, up: { metal: 4 } },
  battle: { name: "Battle Trance", type: "skill", cost: 0, rarity: "uncommon", e: { draw: 3 }, up: { draw: 4 } },
  rampage: { name: "Rampage", type: "attack", cost: 1, rarity: "uncommon", e: { dmg: 8, rampage: 5 }, up: { dmg: 10, rampage: 7 } },
  deadly: { name: "Deadly Poison", type: "skill", cost: 1, rarity: "uncommon", e: { poison: 5 }, up: { poison: 7 } },
  disarm: { name: "Disarm", type: "skill", cost: 1, rarity: "uncommon", e: { enStr: 2, exhaust: 1 }, up: { enStr: 3 } },
  imperv: { name: "Impervious", type: "skill", cost: 2, rarity: "rare", e: { block: 30, exhaust: 1 }, up: { block: 40 } },
  offering: { name: "Offering", type: "skill", cost: 0, rarity: "rare", e: { selfDmg: 6, energy: 2, draw: 3, exhaust: 1 }, up: { draw: 5 } },
  demon: { name: "Demon Form", type: "power", cost: 3, rarity: "rare", e: { demon: 2 }, up: { demon: 3 } },
  limit: { name: "Limit Break", type: "skill", cost: 1, rarity: "rare", e: { doubleStr: 1, exhaust: 1 }, up: { cost: 0 } },
  whirlwind: { name: "Whirlwind", type: "attack", cost: -1, rarity: "rare", e: { dmg: 5, aoe: 1, xcost: 1 }, up: { dmg: 8 } },
  reaper: { name: "Reaper", type: "attack", cost: 2, rarity: "rare", e: { dmg: 12, aoe: 1, healOnDmg: 1, exhaust: 1 }, up: { dmg: 16 } },
  bludgeon: { name: "Bludgeon", type: "attack", cost: 3, rarity: "rare", e: { dmg: 32 }, up: { dmg: 42 } },
} satisfies Record<string, CardDef>;

export type CardId = keyof typeof CARD_TABLE;

export const CARDS: Record<CardId, CardDef> = CARD_TABLE;

export const POOL: CardId[] = (Object.keys(CARDS) as CardId[]).filter(
  (id) => !["strike", "defend", "bash"].includes(id),
);

export const STARTER: CardId[] = [
  "strike", "strike", "strike", "strike", "strike",
  "defend", "defend", "defend", "defend", "bash",
];

/* ------------------------------ relic content ----------------------------- */

export const RELICS = {
  burning: { name: "Burning Blood", text: "Heal 6 HP after combat." },
  vajra: { name: "Vajra", text: "Start combat with +1 Strength." },
  anchor: { name: "Anchor", text: "Start combat with 10 Block." },
  lantern: { name: "Lantern", text: "+1 Energy on turn 1." },
  bag: { name: "Bag of Prep", text: "Draw +2 on turn 1." },
  vial: { name: "Poison Vial", text: "Apply 2 Poison to all foes at start." },
  scales: { name: "Bronze Scales", text: "Reflect 3 damage when hit." },
  strawberry: { name: "Strawberry", text: "+7 Max HP." },
  meat: { name: "Meat on Bone", text: "Heal 12 after combat if HP < 50%." },
  cleat: { name: "Horn Cleat", text: "+14 Block on turn 2." },
  sunflower: { name: "Sunflower", text: "+1 Energy every 3rd turn." },
} satisfies Record<string, { name: string; text: string }>;

export type RelicId = keyof typeof RELICS;
export const RELIC_IDS = Object.keys(RELICS) as RelicId[];

/* ----------------------------- potion content ----------------------------- */

export const POTIONS = {
  heal: { name: "Heal Potion", text: "Heal 20 HP." },
  block: { name: "Block Potion", text: "Gain 12 Block." },
  strength: { name: "Strength Potion", text: "+2 Strength." },
  fire: { name: "Fire Bomb", text: "Deal 15 damage to ALL." },
  swift: { name: "Swift Potion", text: "Draw 3 cards." },
} satisfies Record<string, { name: string; text: string }>;

export type PotionId = keyof typeof POTIONS;
export const POTION_IDS = Object.keys(POTIONS) as PotionId[];

/* ------------------------------ enemy content ----------------------------- */

/* Legacy fallback roster for encounters that arrive without their own data. */
export const ENEMIES: Record<"small" | "elite" | "boss", SwordEnemyDef[]> = {
  small: [
    { name: "Rat", hp: 30, dmg: 8, pat: [["atk", 1], ["atk", 1], ["block", 6]] },
    { name: "Cultist", hp: 34, dmg: 7, pat: [["buff", 2], ["atk", 1], ["atk", 1]] },
    { name: "Slime", hp: 38, dmg: 9, pat: [["atk", 1], ["block", 8], ["atk", 2]] },
  ],
  elite: [
    { name: "Brute", hp: 70, dmg: 11, pat: [["atk", 1], ["buff", 2], ["atk", 2]] },
    { name: "Sentinel", hp: 80, dmg: 10, pat: [["block", 12], ["atk", 2], ["atk", 1]] },
  ],
  boss: [
    { name: "The Warden", hp: 120, dmg: 11, pat: [["atk", 1], ["block", 10], ["atk", 2], ["atk", 1]] },
    { name: "The Collector", hp: 120, dmg: 11, pat: [["atk", 1], ["buff", 2], ["atk", 2], ["block", 10]] },
    { name: "The Corrupt Heart", hp: 120, dmg: 11, pat: [["atk", 2], ["atk", 1], ["block", 12], ["buff", 3]] },
  ],
};

const ACT_HP = [1, 1, 1.2, 1.4];
const ACT_DMG = [0, 0, 1, 2];

/* --------------------------------- events --------------------------------- */

export interface SwordEventChoice {
  label: string;
  run: (run: RunState, rng: RandomFn) => string;
}

export interface SwordEvent {
  title: string;
  choices: SwordEventChoice[];
}

export const EVENTS: SwordEvent[] = [
  {
    title: "Shrine",
    choices: [
      { label: "Pray", run: (r) => { r.maxHp += 5; r.hp += 5; return "+5 Max HP."; } },
      { label: "Offer blood", run: (r, rng) => { r.hp -= 8; gainRelic(r, rng); return "-8 HP, gained a relic."; } },
      { label: "Leave", run: () => "You walk away." },
    ],
  },
  {
    title: "Buried Chest",
    choices: [
      {
        label: "Open",
        run: (r, rng) => {
          if (rng() < 0.25) {
            r.hp = Math.max(1, r.hp - 8);
            r.gold += 40;
            return "Trapped! -8 HP, +40 gold.";
          }
          r.gold += 40;
          return "+40 gold.";
        },
      },
      { label: "Leave", run: () => "Nothing ventured." },
    ],
  },
  {
    title: "Beggar",
    choices: [
      {
        label: "Give 15 gold",
        run: (r) => {
          if (r.gold >= 15) {
            r.gold -= 15;
            r.removeMode = true;
            return "Remove a card.";
          }
          return "Not enough gold.";
        },
      },
      { label: "Leave", run: () => "You keep your coin." },
    ],
  },
  {
    title: "Fountain",
    choices: [
      { label: "Drink", run: (r) => { r.hp = Math.min(r.maxHp, r.hp + 20); return "Heal 20 HP."; } },
      { label: "Leave", run: () => "The water glows, untouched." },
    ],
  },
  {
    title: "Altar",
    choices: [
      {
        label: "Sacrifice 10 HP",
        run: (r, rng) => {
          r.hp -= 10;
          addCard(r, randomCard(rng, undefined, "rare"));
          return "-10 HP, gained a rare card.";
        },
      },
      { label: "Leave", run: () => "The altar waits." },
    ],
  },
];

/* ------------------------------ card helpers ------------------------------ */

export function mkInst(run: RunState, id: CardId): CardInstance {
  const inst: CardInstance = { uid: run.nextUid, id, up: false, ramp: 0 };
  run.nextUid += 1;
  return inst;
}

export function previewInst(id: CardId): CardInstance {
  return { uid: -1, id, up: false, ramp: 0 };
}

export function eff(inst: CardInstance): CardEffects {
  const card = CARDS[inst.id];
  return { ...card.e, ...(inst.up ? card.up : {}) };
}

export function costOf(inst: CardInstance): number {
  const card = CARDS[inst.id];
  return inst.up && card.up.cost !== undefined ? card.up.cost : card.cost;
}

export function cardText(inst: CardInstance): string {
  const e = eff(inst);
  const parts: string[] = [];
  if (e.dmg) {
    parts.push(
      `Deal ${e.dmg}${e.strmult ? ` (+${e.strmult}\u00d7Str)` : ""}${e.rampage ? ` (+${e.rampage}/play)` : ""}` +
        ` dmg${e.hits && e.hits > 1 ? ` \u00d7${e.hits}` : ""}${e.aoe ? " to ALL" : ""}${e.xcost ? " \u00d7Energy" : ""}.`,
    );
  }
  if (e.block) parts.push(`Gain ${e.block} Block.`);
  if (e.draw) parts.push(`Draw ${e.draw}.`);
  if (e.strength) parts.push(`+${e.strength} Strength.`);
  if (e.doubleStr) parts.push("Double Strength.");
  if (e.metal) parts.push(`End of turn: +${e.metal} Block.`);
  if (e.demon) parts.push(`Start of turn: +${e.demon} Strength.`);
  if (e.vuln) parts.push(`Apply ${e.vuln} Vulnerable.`);
  if (e.weak) parts.push(`Apply ${e.weak} Weak.`);
  if (e.poison) parts.push(`Apply ${e.poison} Poison.`);
  if (e.enStr) parts.push(`Foe -${e.enStr} Strength.`);
  if (e.heal) parts.push(`Heal ${e.heal}.`);
  if (e.healOnDmg) parts.push("Heal = dmg dealt.");
  if (e.energy) parts.push(`+${e.energy} Energy.`);
  if (e.selfDmg) parts.push(`Lose ${e.selfDmg} HP.`);
  if (e.copyDiscard) parts.push("Copy to discard.");
  if (e.exhaust) parts.push("Exhaust.");
  return parts.join(" ");
}

export function pickRarity(rnd: RandomFn): Rarity {
  const roll = rnd() * 100;
  return roll < RARITY_W.common ? "common" : roll < RARITY_W.common + RARITY_W.uncommon ? "uncommon" : "rare";
}

export function randomCard(rnd: RandomFn, rarity?: Rarity, force?: Rarity): CardId {
  const wanted = force ?? rarity ?? pickRarity(rnd);
  const pool = POOL.filter((id) => CARDS[id].rarity === wanted);
  return pickRandom(pool, rnd) ?? POOL[0] ?? "cleave";
}

export function computeAttack(base: number, weak: boolean, vuln: boolean): number {
  let damage = base;
  if (weak) damage = Math.floor(damage * 0.75);
  if (vuln) damage = Math.floor(damage * 1.5);
  return Math.max(0, damage);
}

export function hitUnit(unit: { hp: number; block: number }, amount: number): number {
  const blocked = Math.min(unit.block, amount);
  unit.block -= blocked;
  unit.hp -= amount - blocked;
  return amount - blocked;
}

/* -------------------------------- run state ------------------------------- */

export function newRun(seed: number, asc = 0, startLevel = 1): RunState {
  const level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(startLevel) || 1));
  const run: RunState = {
    asc,
    hp: HP0,
    maxHp: HP0,
    gold: 99,
    level,
    act: levelConfig(level).act,
    deck: [],
    relics: [],
    potions: [null, null, null],
    screen: "map",
    combat: null,
    reward: null,
    shop: null,
    rest: null,
    event: null,
    seed: seed >>> 0,
    removeMode: false,
    levelDef: null,
    nextUid: 1,
    log: "",
  };
  run.deck = STARTER.map((id) => mkInst(run, id));
  if (asc >= 5) {
    run.maxHp = Math.floor(HP0 * 0.9);
    run.hp = run.maxHp;
  }
  return run;
}

export function addCard(run: RunState, id: CardId): void {
  run.deck.push(mkInst(run, id));
}

export function gainRelic(run: RunState, rnd: RandomFn): RelicId | null {
  const owned = new Set(run.relics);
  const left = RELIC_IDS.filter((id) => !owned.has(id));
  const id = pickRandom(left, rnd);
  if (!id) return null;
  run.relics.push(id);
  if (id === "strawberry") {
    run.maxHp += 7;
    run.hp += 7;
  }
  return id;
}

/* ------------------------------ combat setup ------------------------------ */

function nextIntent(enemy: EnemyState): EnemyPattern {
  return enemy.pat[enemy.mi % enemy.pat.length] ?? ["atk", 1];
}

export function aliveEnemies(combat: CombatState): EnemyState[] {
  return combat.enemies.filter((enemy) => enemy.hp > 0);
}

function makeEnemies(run: RunState, level: SwordLevelData, rnd: RandomFn): EnemyState[] {
  const scaleHp = 1 + 0.08 * run.asc;
  const scaleDmg = run.asc;
  let source = level.enemies;
  if (!source || source.length === 0) {
    const kind: "small" | "elite" | "boss" =
      level.type === "boss" ? "boss" : level.type === "elite" ? "elite" : "small";
    const base = pickRandom(ENEMIES[kind], rnd) ?? ENEMIES.small[0];
    if (!base) return [];
    const act = clamp(level.act, 1, 3);
    source = [
      {
        name: base.name,
        hp: Math.round(base.hp * (ACT_HP[act] ?? 1)),
        dmg: base.dmg + (ACT_DMG[act] ?? 0),
        pat: base.pat,
      },
    ];
  }
  return source.map((def) => {
    const hp = Math.max(1, Math.round(def.hp * scaleHp));
    const enemy: EnemyState = {
      name: def.name,
      hp,
      maxHp: hp,
      block: 0,
      str: 0,
      vuln: 0,
      weak: 0,
      poison: 0,
      metal: 0,
      demon: 0,
      dmg: Math.max(1, def.dmg + scaleDmg),
      pat: def.pat.map((pattern): EnemyPattern => [pattern[0], pattern[1]]),
      mi: 0,
      intent: ["atk", 1],
    };
    enemy.intent = nextIntent(enemy);
    return enemy;
  });
}

export function startCombat(
  run: RunState,
  rnd: RandomFn,
  cheats: CombatCheats = { god: false, energy: false },
): void {
  const def = run.levelDef ?? levelConfig(run.level);
  const byId: Record<number, CardInstance> = {};
  for (const card of run.deck) {
    card.ramp = 0;
    byId[card.uid] = card;
  }
  const draw = shuffle(run.deck.map((card) => card.uid), rnd);
  const combat: CombatState = {
    kind: def.type,
    levelDef: def,
    byId,
    rnd,
    draw,
    hand: [],
    discard: [],
    exhaust: [],
    energy: ENERGY,
    maxEnergy: ENERGY,
    turn: 0,
    target: 0,
    p: {
      hp: run.hp,
      maxHp: run.maxHp,
      block: 0,
      str: 0,
      vuln: 0,
      weak: 0,
      poison: 0,
      metal: 0,
      demon: 0,
    },
    enemies: makeEnemies(run, def, rnd),
    phase: "player",
    log: "",
    cheats,
  };
  if (run.relics.includes("vajra")) combat.p.str += 1;
  if (run.relics.includes("anchor")) combat.p.block += 10;
  if (run.relics.includes("vial")) {
    for (const enemy of combat.enemies) enemy.poison += 2;
  }
  run.combat = combat;
  run.screen = "combat";
  startPlayerTurn(run);
}

export function drawCards(run: RunState, count: number): void {
  const combat = run.combat;
  if (!combat) return;
  for (let i = 0; i < count; i += 1) {
    if (combat.draw.length === 0) {
      combat.draw = shuffle(combat.discard, combat.rnd);
      combat.discard = [];
    }
    const uid = combat.draw.pop();
    if (uid !== undefined) combat.hand.push(uid);
  }
}

export function startPlayerTurn(run: RunState): void {
  const combat = run.combat;
  if (!combat) return;
  combat.turn += 1;
  combat.p.block = 0;
  combat.p.str += combat.p.demon;
  if (combat.p.poison > 0) {
    combat.p.hp -= combat.p.poison;
    combat.p.poison -= 1;
    if (combat.p.hp <= 0) {
      loseRun(run);
      return;
    }
  }
  combat.energy = combat.maxEnergy;
  if (combat.turn === 1 && run.relics.includes("lantern")) combat.energy += 1;
  if (run.relics.includes("sunflower") && combat.turn % 3 === 0) combat.energy += 1;
  if (combat.cheats.energy) combat.energy = 99;
  drawCards(run, HAND + (combat.turn === 1 && run.relics.includes("bag") ? 2 : 0));
  if (combat.turn === 2 && run.relics.includes("cleat")) combat.p.block += 14;
  combat.phase = "player";
}

interface PlayContext {
  energy: (amount: number) => void;
  draw: (amount: number) => void;
  xhits: number;
  copy: () => void;
}

function applyCardEffects(
  inst: CardInstance,
  src: Combatant,
  targets: EnemyState[],
  ctx: PlayContext,
): void {
  const e = eff(inst);
  if (e.selfDmg) src.hp -= e.selfDmg;
  if (e.energy) ctx.energy(e.energy);
  if (e.draw) ctx.draw(e.draw);
  if (e.block) src.block += e.block;
  if (e.strength) src.str += e.strength;
  if (e.doubleStr) src.str *= 2;
  if (e.metal) src.metal += e.metal;
  if (e.demon) src.demon += e.demon;
  if (e.heal) src.hp = Math.min(src.maxHp, src.hp + e.heal);

  const primary = targets[0];
  if (!primary) return;
  if (e.enStr) primary.str -= e.enStr;
  if (e.vuln) primary.vuln += e.vuln;
  if (e.weak) primary.weak += e.weak;
  if (e.poison) primary.poison += e.poison;
  if (e.dmg) {
    const base = e.dmg + (e.strmult ? src.str * e.strmult : src.str) + (e.rampage ? inst.ramp : 0);
    const hits = e.xcost ? ctx.xhits : (e.hits ?? 1);
    const list = e.aoe ? targets : [primary];
    for (let hit = 0; hit < hits; hit += 1) {
      for (const target of list) {
        if (target.hp <= 0) continue;
        const amount = computeAttack(base, src.weak > 0, target.vuln > 0);
        const unblocked = hitUnit(target, amount);
        if (e.healOnDmg) src.hp = Math.min(src.maxHp, src.hp + unblocked);
      }
    }
  }
  if (e.rampage) inst.ramp += e.rampage;
  if (e.copyDiscard) ctx.copy();
}

export function playCard(run: RunState, uid: number): boolean {
  const combat = run.combat;
  if (!combat || combat.phase !== "player") return false;
  const index = combat.hand.indexOf(uid);
  if (index < 0) return false;
  const inst = combat.byId[uid];
  if (!inst) return false;
  const card = CARDS[inst.id];
  const xcost = card.cost === -1;
  const cost = costOf(inst);
  const pay = xcost ? combat.energy : cost;
  if (!xcost && cost > combat.energy) return false;
  if (xcost && combat.energy <= 0) return false;
  combat.energy -= pay;
  combat.hand.splice(index, 1);
  const e = eff(inst);
  (e.exhaust ? combat.exhaust : combat.discard).push(uid);
  const alive = aliveEnemies(combat);
  if (alive.length === 0) return true;
  const target = alive[Math.min(combat.target, alive.length - 1)];
  if (!target) return true;
  const targets = [target, ...alive.filter((enemy) => enemy !== target)];
  applyCardEffects(inst, combat.p, targets, {
    energy: (amount) => {
      combat.energy += amount;
    },
    draw: (amount) => drawCards(run, amount),
    xhits: pay,
    copy: () => {
      const copy = mkInst(run, inst.id);
      combat.byId[copy.uid] = copy;
      combat.discard.push(copy.uid);
    },
  });
  combat.log = `Played ${card.name}.`;
  if (combat.p.hp <= 0) {
    loseRun(run);
    return true;
  }
  if (aliveEnemies(combat).length === 0) winCombat(run);
  return true;
}

export function usePotion(run: RunState, slot: number): boolean {
  const combat = run.combat;
  if (!combat || combat.phase !== "player") return false;
  if (!Number.isInteger(slot) || slot < 0 || slot >= POT_SLOTS) return false;
  const id = run.potions[slot];
  if (!id) return false;
  const alive = aliveEnemies(combat);
  if (id === "heal") combat.p.hp = Math.min(combat.p.maxHp, combat.p.hp + 20);
  else if (id === "block") combat.p.block += 12;
  else if (id === "strength") combat.p.str += 2;
  else if (id === "swift") drawCards(run, 3);
  else if (id === "fire") {
    for (const enemy of alive) hitUnit(enemy, 15);
  }
  run.potions[slot] = null;
  combat.log = `Used ${POTIONS[id].name}.`;
  if (aliveEnemies(combat).length === 0) winCombat(run);
  return true;
}

export function endTurn(run: RunState): void {
  const combat = run.combat;
  if (!combat || combat.phase !== "player") return;
  combat.phase = "enemy";
  combat.discard.push(...combat.hand);
  combat.hand = [];
  if (combat.p.metal) combat.p.block += combat.p.metal;
  if (combat.p.vuln > 0) combat.p.vuln -= 1;
  if (combat.p.weak > 0) combat.p.weak -= 1;
  enemyTurn(run);
}

function enemyTurn(run: RunState): void {
  const combat = run.combat;
  if (!combat) return;
  for (const enemy of combat.enemies) {
    if (enemy.hp <= 0) continue;
    enemy.block = 0;
    if (enemy.poison > 0) {
      enemy.hp -= enemy.poison;
      enemy.poison -= 1;
      if (enemy.hp <= 0) continue;
    }
    const move = enemy.intent;
    if (move[0] === "atk") {
      const amount = computeAttack(enemy.dmg * move[1], enemy.weak > 0, combat.p.vuln > 0) + enemy.str;
      if (!combat.cheats.god) hitUnit(combat.p, amount);
      if (run.relics.includes("scales")) hitUnit(enemy, 3);
    } else if (move[0] === "block") {
      enemy.block += move[1];
    } else if (move[0] === "buff") {
      enemy.str += move[1];
    }
    if (enemy.vuln > 0) enemy.vuln -= 1;
    if (enemy.weak > 0) enemy.weak -= 1;
    enemy.mi += 1;
    enemy.intent = nextIntent(enemy);
    if (combat.p.hp <= 0) {
      loseRun(run);
      return;
    }
  }
  if (aliveEnemies(combat).length === 0) {
    winCombat(run);
    return;
  }
  startPlayerTurn(run);
}

export function winCombat(run: RunState): void {
  const combat = run.combat;
  if (!combat) return;
  combat.phase = "won";
  run.hp = Math.max(1, combat.p.hp);
  if (run.relics.includes("burning")) run.hp = Math.min(run.maxHp, run.hp + 6);
  if (run.relics.includes("meat") && run.hp < run.maxHp * 0.5) {
    run.hp = Math.min(run.maxHp, run.hp + 12);
  }
  const def = combat.levelDef;
  const goldBase = def.gold ?? (combat.kind === "boss" ? 60 : combat.kind === "elite" ? 30 : 15);
  const gold = Math.round(goldBase * (run.asc >= 2 ? 0.8 : 1));
  run.gold += gold;
  const cards: CardId[] = [
    randomCard(combat.rnd),
    randomCard(combat.rnd),
    randomCard(combat.rnd),
  ];
  const relic =
    def.relic || combat.kind === "elite" || combat.kind === "boss" ? gainRelic(run, combat.rnd) : null;
  run.reward = { gold, cards, relic, kind: combat.kind, picked: false, level: run.level };
  run.screen = "reward";
  run.combat = null;
}

export function loseRun(run: RunState): void {
  run.hp = 0;
  run.screen = "over";
  run.combat = null;
}

export function chooseReward(run: RunState, index: number): void {
  const reward = run.reward;
  if (!reward || reward.picked) return;
  if (index >= 0) {
    const id = reward.cards[index];
    if (id) addCard(run, id);
  }
  reward.picked = true;
  afterReward(run);
}

function afterReward(run: RunState): void {
  const reward = run.reward;
  const cleared = reward ? reward.level : run.level;
  run.reward = null;
  if (cleared === CAMPAIGN_LEVELS) {
    run.screen = "win";
    return;
  }
  advanceLevel(run);
}

export function advanceLevel(run: RunState): void {
  const cleared = run.level;
  const previousAct = run.act;
  run.level = cleared + 1;
  const next = levelConfig(run.level);
  run.act = next.act;
  run.levelDef = null;
  if (next.act !== previousAct) {
    run.hp = Math.min(run.maxHp, run.hp + Math.floor(run.maxHp * 0.25) + 15);
  }
  run.screen = "map";
}

/* --------------------------- level entry and nodes ------------------------ */

export function enterLevel(run: RunState, rng: RandomFn, cheats?: CombatCheats): void {
  const def = levelConfig(run.level);
  run.levelDef = def;
  run.act = def.act;
  if (def.type === "fight" || def.type === "elite" || def.type === "boss") {
    startCombat(run, rng, cheats);
    return;
  }
  if (def.type === "rest") {
    run.rest = { smith: false, healPct: def.healPct ?? 0.3 };
    run.screen = "rest";
    return;
  }
  if (def.type === "shop") {
    openShop(run, rng);
    return;
  }
  run.event = {
    idx: (def.eventIdx ?? Math.floor(rng() * EVENT_COUNT)) % EVENT_COUNT,
    done: false,
    msg: "",
  };
  run.screen = "event";
}

export function openShop(run: RunState, rng: RandomFn): void {
  const cards: ShopItem[] = [0, 1, 2].map(() => {
    const id = randomCard(rng);
    return { id, price: PRICE[CARDS[id].rarity] + Math.floor(rng() * 10) };
  });
  const owned = new Set(run.relics);
  const relicId = pickRandom(RELIC_IDS.filter((id) => !owned.has(id)), rng) ?? null;
  const pots: ShopState["pots"] = [
    { id: pickRandom(POTION_IDS, rng) ?? "heal", price: 50 },
    { id: pickRandom(POTION_IDS, rng) ?? "heal", price: 50 },
  ];
  run.shop = { cards, relic: relicId ? { id: relicId, price: 150 } : null, pots, removePrice: 75, removed: false };
  run.screen = "shop";
}

export function buy(
  run: RunState,
  kind: "card" | "relic" | "pot" | "remove",
  index: number,
  freeGold: boolean,
): boolean {
  const shop = run.shop;
  if (!shop) return false;
  const pay = (price: number): boolean => {
    const cost = freeGold ? 0 : price;
    if (run.gold < cost) return false;
    run.gold -= cost;
    return true;
  };
  if (kind === "card") {
    const item = shop.cards[index];
    if (item && !item.sold && pay(item.price)) {
      addCard(run, item.id);
      item.sold = true;
      return true;
    }
  } else if (kind === "relic") {
    if (shop.relic && !shop.relic.sold && pay(shop.relic.price)) {
      const id = shop.relic.id;
      run.relics.push(id);
      if (id === "strawberry") {
        run.maxHp += 7;
        run.hp += 7;
      }
      shop.relic.sold = true;
      return true;
    }
  } else if (kind === "pot") {
    const item = shop.pots[index];
    const slot = run.potions.indexOf(null);
    if (item && !item.sold && slot >= 0 && pay(item.price)) {
      run.potions[slot] = item.id;
      item.sold = true;
      return true;
    }
  } else if (kind === "remove") {
    if (!shop.removed && pay(shop.removePrice)) {
      run.removeMode = true;
      shop.removed = true;
      return true;
    }
  }
  return false;
}

export function leaveShop(run: RunState): void {
  run.shop = null;
  advanceLevel(run);
}

export function restHeal(run: RunState): void {
  const basePct = run.rest?.healPct ?? 0.3;
  const pct = run.asc >= 3 ? Math.min(basePct, 0.25) : basePct;
  run.hp = Math.min(run.maxHp, run.hp + Math.floor(run.maxHp * pct));
  run.rest = null;
  advanceLevel(run);
}

export function smith(run: RunState, uid: number): void {
  const card = run.deck.find((entry) => entry.uid === uid);
  if (card && !card.up) card.up = true;
  run.rest = null;
  advanceLevel(run);
}

export function eventChoice(run: RunState, index: number, rng: RandomFn): void {
  const event = run.event;
  if (!event || event.done) return;
  const choice = EVENTS[event.idx]?.choices[index];
  if (!choice) return;
  const msg = choice.run(run, rng);
  event.done = true;
  event.msg = msg;
  if (run.hp <= 0) {
    run.hp = 0;
    loseRun(run);
  }
}

export function leaveEvent(run: RunState): void {
  run.event = null;
  advanceLevel(run);
}

export function removeCard(run: RunState, uid: number): boolean {
  const index = run.deck.findIndex((card) => card.uid === uid);
  if (index >= 0 && run.deck.length > 1) run.deck.splice(index, 1);
  run.removeMode = false;
  return index >= 0;
}

export function cancelRemove(run: RunState): void {
  run.removeMode = false;
}

/* --------------------------------- hints ---------------------------------- */

export interface SwordHint {
  text: string;
  cardUid?: number;
  enemyIndex?: number;
}

export function hintFor(run: RunState): SwordHint {
  if (run.combat) {
    const combat = run.combat;
    const alive = aliveEnemies(combat);
    const target = alive[Math.min(combat.target, Math.max(0, alive.length - 1))];
    const enemyIndex = target ? combat.enemies.indexOf(target) : undefined;
    const playable = combat.hand
      .map((uid) => combat.byId[uid])
      .filter((inst): inst is CardInstance => Boolean(inst))
      .filter((inst) => {
        const cost = CARDS[inst.id].cost === -1 ? combat.energy : costOf(inst);
        return CARDS[inst.id].cost === -1 ? combat.energy > 0 : cost <= combat.energy;
      });
    const incoming = incomingDamage(combat);
    const scored = playable
      .map((inst) => ({ inst, score: cardScore(inst, combat, incoming) }))
      .sort((a, b) => b.score - a.score);
    const best = scored[0];
    if (best) {
      return {
        text: `Hint: play ${CARDS[best.inst.id].name}.`,
        cardUid: best.inst.uid,
        enemyIndex,
      };
    }
    return { text: "Hint: no playable cards - end the turn." };
  }
  if (run.screen === "map") return { text: "Hint: press Enter to enter the level." };
  if (run.screen === "reward") return { text: "Hint: pick a card or skip." };
  if (run.screen === "shop") return { text: "Hint: buy what you can afford, then leave." };
  if (run.screen === "rest") return { text: "Hint: rest to heal or smith to upgrade." };
  if (run.screen === "event") return { text: "Hint: choose an event option." };
  if (run.screen === "over") return { text: "Hint: start a new run." };
  if (run.screen === "win") return { text: "Hint: continue into endless or start a new run." };
  return { text: "Hint: start a new run." };
}

function incomingDamage(combat: CombatState): number {
  let total = 0;
  for (const enemy of combat.enemies) {
    if (enemy.hp <= 0) continue;
    const move = enemy.intent;
    if (move[0] === "atk") {
      total += Math.max(0, computeAttack(enemy.dmg * move[1], enemy.weak > 0, combat.p.vuln > 0) + enemy.str);
    }
  }
  return total;
}

function cardScore(inst: CardInstance, combat: CombatState, incoming: number): number {
  const e = eff(inst);
  let score = 0;
  if (e.dmg) {
    score += e.dmg * (e.hits ?? 1) * (e.aoe ? Math.max(1, aliveEnemies(combat).length) : 1);
    score += combat.p.str * (e.strmult ?? 1);
    if (e.xcost) score += combat.energy * e.dmg;
  }
  if (e.block) score += e.block * (incoming > 0 ? 1.2 : 0.25);
  if (e.draw) score += e.draw * 4;
  if (e.strength) score += e.strength * 5;
  if (e.demon) score += e.demon * 8;
  if (e.metal) score += e.metal * 2;
  if (e.vuln) score += e.vuln * 3;
  if (e.weak) score += e.weak * 2;
  if (e.poison) score += e.poison * 3;
  if (e.energy) score += e.energy * 6;
  if (e.heal) score += e.heal * 0.5;
  if (e.selfDmg) score -= e.selfDmg * 0.4;
  if (e.doubleStr) score += combat.p.str * 2;
  return score;
}

/* ------------------------------- validation ------------------------------- */

export interface SwordLevelProblem {
  code: string;
  message: string;
}

const LEVEL_TYPES: readonly LevelType[] = ["fight", "elite", "boss", "rest", "shop", "event"];
const PATTERN_KINDS: readonly string[] = ["atk", "block", "buff"];

export function levelProblems(level: SwordLevelData): SwordLevelProblem[] {
  const problems: SwordLevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ code, message });
  };
  if (!Number.isInteger(level.id) || level.id < 1) push("sword-master/id", "Level id must be a positive integer.");
  if (!Number.isInteger(level.act) || level.act < 1) push("sword-master/act", "Level act must be >= 1.");
  if (!LEVEL_TYPES.includes(level.type)) push("sword-master/type", `Unknown level type "${level.type}".`);
  if (level.gold !== undefined && (!Number.isFinite(level.gold) || level.gold < 0)) {
    push("sword-master/gold", "Gold must be a non-negative number.");
  }
  if (level.type === "fight" || level.type === "elite" || level.type === "boss") {
    if (!level.enemies || level.enemies.length === 0) {
      push("sword-master/enemies", "Combat levels need at least one enemy.");
    } else {
      level.enemies.forEach((enemy, index) => {
        const tag = `Enemy ${index + 1}`;
        if (!enemy.name.trim()) push("sword-master/enemy-name", `${tag} has no name.`);
        if (!Number.isInteger(enemy.hp) || enemy.hp < 1) push("sword-master/enemy-hp", `${tag} needs hp >= 1.`);
        if (!Number.isFinite(enemy.dmg) || enemy.dmg < 0) push("sword-master/enemy-dmg", `${tag} needs dmg >= 0.`);
        if (!Array.isArray(enemy.pat) || enemy.pat.length === 0) {
          push("sword-master/enemy-pattern", `${tag} needs at least one intent.`);
        } else {
          enemy.pat.forEach((pattern, move) => {
            if (!PATTERN_KINDS.includes(pattern[0])) {
              push("sword-master/enemy-pattern", `${tag} move ${move + 1} has unknown kind "${pattern[0]}".`);
            }
            if (!Number.isFinite(pattern[1]) || pattern[1] < 1) {
              push("sword-master/enemy-pattern", `${tag} move ${move + 1} needs value >= 1.`);
            }
          });
        }
      });
    }
  }
  if (level.type === "rest") {
    const pct = level.healPct ?? 0.3;
    if (!(pct > 0 && pct <= 1)) push("sword-master/heal", "Rest healPct must be in (0, 1].");
  }
  if (level.type === "shop" && (level.shopTier ?? 1) < 1) {
    push("sword-master/shop", "Shop tier must be >= 1.");
  }
  if (level.type === "event") {
    const idx = level.eventIdx ?? 0;
    if (!Number.isInteger(idx) || idx < 0 || idx >= EVENT_COUNT) {
      push("sword-master/event", `Event index must be 0-${EVENT_COUNT - 1}.`);
    }
  }
  return problems;
}

/**
 * Reference-run solvability: a deterministic greedy pilot plays the level with
 * a deck that grows one card per cleared level (plus relics every dozen
 * levels). Combat levels must be winnable within 60 turns, everything else is
 * a choice node and therefore always completable.
 */
export function referenceWinnable(index: number, level: SwordLevelData): boolean {
  if (level.type !== "fight" && level.type !== "elite" && level.type !== "boss") return true;
  if (levelProblems(level).length > 0) return false;
  const rng = mulberry32((0x9e3779b1 ^ (index * 0x85ebca6b)) >>> 0);
  const run = newRun(0x51ed2701 ^ index, 0, index);
  const extra = Math.min(30, Math.max(0, index - 1));
  for (let i = 0; i < extra; i += 1) addCard(run, randomCard(rng));
  for (let i = 0; i < Math.min(12, Math.floor(index / 6)); i += 1) {
    const card = run.deck[Math.floor(rng() * run.deck.length)];
    if (card) card.up = true;
  }
  for (let i = 0; i < Math.min(RELIC_IDS.length, Math.floor(index / 12)); i += 1) gainRelic(run, rng);
  run.maxHp = HP0 + (run.relics.includes("strawberry") ? 7 : 0);
  run.hp = run.maxHp;
  run.level = index;
  run.levelDef = level;
  run.act = level.act;
  startCombat(run, rng);
  for (let turn = 0; turn < 60 && run.screen === "combat"; turn += 1) {
    autoPlayTurn(run);
    if (run.screen !== "combat") break;
    endTurn(run);
  }
  return run.screen === "reward";
}

function autoPlayTurn(run: RunState): void {
  const combat = run.combat;
  if (!combat) return;
  for (let guard = 0; guard < 24; guard += 1) {
    if (run.combat !== combat || combat.phase !== "player") return;
    const incoming = incomingDamage(combat);
    let best: { uid: number; score: number } | null = null;
    for (const uid of combat.hand) {
      const inst = combat.byId[uid];
      if (!inst) continue;
      const xcost = CARDS[inst.id].cost === -1;
      const cost = xcost ? combat.energy : costOf(inst);
      if (xcost ? combat.energy <= 0 : cost > combat.energy) continue;
      const score = cardScore(inst, combat, incoming);
      if (!best || score > best.score) best = { uid, score };
    }
    if (!best || best.score <= 0) return;
    playCard(run, best.uid);
  }
}
