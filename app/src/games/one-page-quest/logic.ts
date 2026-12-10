/*
 * Pure One Page Quest rules, ported from Gaming/one-page-quest.js.
 * No Phaser, no DOM: shared by the scene, the session and the campaign tests.
 *
 * Solo dice roguelike: roll 5 dice, form Yahtzee-style combos, multiply
 * STR x ACC to beat the enemy threshold, shop between fights, survive 3 acts
 * per chapter, clear 100 handcrafted levels, then continue endless at 101+.
 */

export const CAMPAIGN_LEVELS = 100;
export const MAX_DICE = 5;

/* ================================ heroes ================================= */

export type HeroId = "adventurer" | "mercenary" | "hunter" | "scholar";

export interface HeroPerk {
  reroll?: number;
  gold?: number;
  str?: number;
  acc?: number;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  desc: string;
  perk: HeroPerk;
}

export const HEROES: readonly HeroDef[] = [
  { id: "adventurer", name: "Adventurer", desc: "+1 reroll in every fight.", perk: { reroll: 1 } },
  { id: "mercenary", name: "Mercenary", desc: "Start with +25 gold in your purse.", perk: { gold: 25 } },
  { id: "hunter", name: "Hunter", desc: "+2 STR on every die.", perk: { str: 2 } },
  { id: "scholar", name: "Scholar", desc: "+2 ACC on every die.", perk: { acc: 2 } },
];

export function heroDef(id: string): HeroDef {
  return HEROES.find((hero) => hero.id === id) ?? HEROES[0]!;
}

/* ================================= dice ================================== */

export interface FaceStats {
  str: number;
  acc: number;
  gold: number;
}

/** Value of each die face, index 1..6 (index 0 is unused). */
export const FACE_BASE: readonly (FaceStats | null)[] = [
  null,
  { str: 1, acc: 1, gold: 0 },
  { str: 2, acc: 1, gold: 0 },
  { str: 2, acc: 2, gold: 1 },
  { str: 3, acc: 2, gold: 1 },
  { str: 3, acc: 3, gold: 2 },
  { str: 4, acc: 3, gold: 3 },
];

export function freshFaces(): (FaceStats | null)[] {
  return FACE_BASE.map((value) => (value ? { ...value } : null));
}

export function cloneFaces(faces: readonly (FaceStats | null)[]): (FaceStats | null)[] {
  return faces.map((value) => (value ? { ...value } : null));
}

/* ================================ combos ================================= */

export interface ComboBonus {
  str: number;
  acc: number;
  gold: number;
}

export interface ComboDef {
  id: string;
  name: string;
  need: string;
  bonus: ComboBonus;
  dice: number;
}

/** Board order: Pair, Two Pair, Three of a Kind, Party, Full House, Four, Five. */
export const COMBOS: readonly ComboDef[] = [
  { id: "pair", name: "Pair", need: "2 matching", bonus: { str: 2, acc: 2, gold: 1 }, dice: 1 },
  { id: "twoPair", name: "Two Pair", need: "2 pairs", bonus: { str: 4, acc: 4, gold: 2 }, dice: 1 },
  { id: "three", name: "Three of a Kind", need: "3 matching", bonus: { str: 6, acc: 6, gold: 3 }, dice: 1 },
  { id: "party", name: "Party", need: "5 different", bonus: { str: 8, acc: 8, gold: 4 }, dice: 1 },
  { id: "fullHouse", name: "Full House", need: "3 + 2", bonus: { str: 10, acc: 10, gold: 5 }, dice: 1 },
  { id: "four", name: "Four of a Kind", need: "4 matching", bonus: { str: 14, acc: 14, gold: 7 }, dice: 1 },
  { id: "five", name: "Five of a Kind", need: "5 matching", bonus: { str: 20, acc: 20, gold: 10 }, dice: 2 },
];

export function freshCombos(): ComboBonus[] {
  return COMBOS.map((combo) => ({ ...combo.bonus }));
}

export function cloneCombos(combos: readonly ComboBonus[]): ComboBonus[] {
  return combos.map((bonus) => ({ ...bonus }));
}

/** Best combo index for the chosen values, or -1. */
export function comboOf(values: readonly number[]): number {
  if (values.length < 2) return -1;
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const value of values) {
    if (value >= 1 && value <= 6) counts[value] = (counts[value] ?? 0) + 1;
  }
  const groups = counts.filter(Boolean).sort((a, b) => b - a);
  const first = groups[0] ?? 0;
  const second = groups[1] ?? 0;
  if (first === 5) return 6;
  if (first === 4) return 5;
  if (first === 3 && second === 2) return 4;
  if (groups.length === 5) return 3;
  if (first === 3) return 2;
  if (first === 2 && second === 2) return 1;
  if (first === 2) return 0;
  return -1;
}

/* ================================ events ================================= */

export type EventId = "none" | "fog" | "blood" | "greed" | "haste" | "curse" | "shield" | "bounty";

export interface EventDef {
  name: string;
  note: string;
}

export const EVENT_DEFS: Record<EventId, EventDef> = {
  none: { name: "Standard", note: "A standard fight." },
  fog: { name: "Fog", note: "The first reroll of this fight is free but hidden until you pick." },
  blood: { name: "Blood Moon", note: "Odd faces give +1 bonus STR." },
  greed: { name: "Greed", note: "A win pays +5 bonus gold." },
  haste: { name: "Haste", note: "Start with +1 reroll." },
  curse: { name: "Curse", note: "Face 1 gives no gold." },
  shield: { name: "Shielded", note: "Threshold +10%, but a Critical Victory gives an extra chest." },
  bounty: { name: "Bounty", note: "A Critical Victory pays +15 gold." },
};

export function eventDef(id: EventId): EventDef {
  return EVENT_DEFS[id] ?? EVENT_DEFS.none;
}

/* ================================ levels ================================= */

export type Act = 1 | 2 | 3;

export const ACT_RULE: Record<Act, string> = {
  1: "Without a Critical Victory, lose 1 level on every combo.",
  2: "Even faces (2, 4, 6) give no ACC.",
  3: "Equipment is off this fight, or pay 40 gold to turn it on.",
};

export interface QuestLevelDef {
  act: Act;
  name: string;
  threshold: number;
  boss: boolean;
  note: string;
  reward: { gold: number; chest: boolean };
  event: EventId;
}

export interface ActiveLevel extends QuestLevelDef {
  levelNum: number;
  endless: boolean;
}

const ENDLESS_NAMES = [
  "Void Remnant",
  "Echo Beast",
  "Rift Stalker",
  "Chaos Spawn",
  "Astral Wraith",
  "Eternal Shade",
  "Time Fracture",
  "Star Husk",
  "Abyss Drifter",
  "Doom Herald",
] as const;

const ENDLESS_EVENTS: readonly EventId[] = ["none", "greed", "haste", "blood", "curse", "shield", "bounty"];

/**
 * Deterministic endless encounter for level 101+. Mirrors the legacy
 * generateEndlessLevel(): a 4.5% threshold growth per depth, a boss every
 * fourth level and cycling names/events/acts.
 */
export function generateEndlessLevel(levelNum: number, baseThreshold: number): QuestLevelDef {
  const n = Math.max(101, Math.floor(levelNum));
  const depth = n - 100;
  const cycle = depth - 1;
  const act = ((cycle % 3) + 1) as Act;
  const boss = n % 4 === 0;
  const growth = 1.045 ** depth;
  const bossMult = boss ? 1.18 : 1;
  const threshold = Math.round((baseThreshold * growth * bossMult) / 10) * 10;
  const name = `${ENDLESS_NAMES[cycle % ENDLESS_NAMES.length] ?? "Void Remnant"} ${depth}${boss ? " \u2014 Apex" : ""}`;
  const event = ENDLESS_EVENTS[cycle % ENDLESS_EVENTS.length] ?? "none";
  const reward = { gold: 40 + Math.floor(depth * 0.8) + (boss ? 20 : 0), chest: boss };
  const note = boss ? `Endless boss. ${ACT_RULE[act]}` : `Endless encounter. ${ACT_RULE[act]}`;
  return { act, name, threshold, boss, note, reward, event };
}

/** Shielded enemies raise their threshold by 10% (legacy enemyNow). */
export function activeLevel(level: ActiveLevel): ActiveLevel {
  if (level.event !== "shield") return level;
  return { ...level, threshold: Math.round(level.threshold * 1.1) };
}

/* ================================ rng ==================================== */

/** mulberry32 step over a serialisable seed, so runs and chests are replayable. */
export function nextRandom(state: { seed: number }): number {
  state.seed = (state.seed + 0x6d2b79f5) >>> 0;
  let t = state.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rollDie(state: { seed: number }): number {
  return 1 + Math.floor(nextRandom(state) * 6);
}

/* ================================ items ================================== */

export type EquipmentFx =
  | "double"
  | "cloak"
  | "pauldrons"
  | "headdress"
  | "belt"
  | "gloves"
  | "bracers"
  | "tiger"
  | "greaves"
  | "boots"
  | "pendant"
  | "totem";

export interface EquipmentDef {
  id: string;
  name: string;
  cost: number;
  text: string;
  fx: EquipmentFx;
}

/** 12 equipment pieces from the Wandering Trader. */
export const EQUIPMENT: readonly EquipmentDef[] = [
  { id: "ancient-ring", name: "Ancient Ring", cost: 15, text: "Equipment effects are doubled.", fx: "double" },
  { id: "boar-cloak", name: "Boar Cloak", cost: 12, text: "End of fight: +2 STR & +1 ACC on the combo.", fx: "cloak" },
  { id: "boar-pauldrons", name: "Boar Pauldrons", cost: 12, text: "On a Pair: +1 Pair level.", fx: "pauldrons" },
  { id: "vulture-headdress", name: "Vulture Headdress", cost: 10, text: "+4 STR per 6 outside the combo.", fx: "headdress" },
  { id: "bear-belt", name: "Bear Belt", cost: 10, text: "+4 STR when every combo die is even.", fx: "belt" },
  { id: "raven-gloves", name: "Raven Gloves", cost: 8, text: "First purchase in a shop costs 1 less.", fx: "gloves" },
  { id: "vulture-bracers", name: "Vulture Bracers", cost: 8, text: "+1 STR per die outside the combo.", fx: "bracers" },
  { id: "tiger-breastplate", name: "Tiger Breastplate", cost: 6, text: "+15 STR when every combo die is odd.", fx: "tiger" },
  { id: "serpent-greaves", name: "Serpent Greaves", cost: 6, text: "A 5 may count as a 6.", fx: "greaves" },
  { id: "boar-boots", name: "Boar Boots", cost: 6, text: "With a Full House: +1 Full House level.", fx: "boots" },
  { id: "sylvan-pendant", name: "Sylvan Pendant", cost: 15, text: "+10 ACC when 3+ faces have a total above 5.", fx: "pendant" },
  { id: "wolf-totem", name: "Wolf Totem", cost: 7, text: "+5 gold every time you win a fight.", fx: "totem" },
];

export interface PotionFx {
  faceAll?: Partial<FaceStats>;
  faceEven?: Partial<FaceStats>;
  comboAll?: Partial<ComboBonus>;
  lowestCombos?: number;
  str?: number;
  acc?: number;
  rerolls?: number;
  gold?: number;
  scoreMult?: number;
  rerollGold?: number;
  absentFaces?: number;
  rollAcc?: number;
  rollGold?: number;
  freeRoll?: boolean;
}

export interface PotionDef {
  id: string;
  name: string;
  cost: number;
  text: string;
  fx: PotionFx;
}

/** 12 one-shot potions from the Apothecary. */
export const POTIONS: readonly PotionDef[] = [
  { id: "amplified-vial", name: "Amplified Vial", cost: 9, text: "+1 STR on all faces (permanent).", fx: { faceAll: { str: 1 } } },
  { id: "radiant-brew", name: "Radiant Brew", cost: 6, text: "+2 STR & +2 ACC on the 2 lowest combos.", fx: { lowestCombos: 2, str: 2, acc: 2 } },
  { id: "cloudy-mixture", name: "Cloudy Mixture", cost: 3, text: "Roll 1 die, add it to ACC this fight.", fx: { rollAcc: 1 } },
  { id: "superior-philter", name: "Superior Philter", cost: 7, text: "Roll 2 dice, gain their total as gold.", fx: { rollGold: 2 } },
  { id: "potent-potion", name: "Potent Potion", cost: 8, text: "+3 STR on faces 2, 4 and 6 (permanent).", fx: { faceEven: { str: 3 } } },
  { id: "fleeting-elixir", name: "Fleeting Elixir", cost: 1, text: "+3 rerolls for the next fight.", fx: { rerolls: 3 } },
  { id: "ancient-fragment", name: "Ancient Fragment", cost: 6, text: "Leftover rerolls pay +10 gold (usually +5).", fx: { rerollGold: 10 } },
  { id: "forbidden-enchantment", name: "Forbidden Enchantment", cost: 13, text: "Every absent value gets +1 on its face.", fx: { absentFaces: 1 } },
  { id: "ultimate-scroll", name: "Ultimate Scroll", cost: 16, text: "Double this fight's score.", fx: { scoreMult: 2 } },
  { id: "forgotten-vellum", name: "Forgotten Vellum", cost: 5, text: "+1 reroll now and +8 gold.", fx: { rerolls: 1, gold: 8 } },
  { id: "primordial-roll", name: "Primordial Roll", cost: 15, text: "Reroll all five dice once, free.", fx: { freeRoll: true } },
  { id: "occult-seal", name: "Occult Seal", cost: 11, text: "+1 STR & +1 ACC on all combos (permanent).", fx: { comboAll: { str: 1, acc: 1 } } },
];

export interface ChestFx {
  reroll?: number;
  winGold?: number;
  faceStr?: number;
  faceAcc?: number;
  combo?: number;
  faceGold?: number;
  mult?: number;
}

export interface ChestDef {
  id: string;
  name: string;
  text: string;
  fx: ChestFx;
}

export const CHESTS: readonly ChestDef[] = [
  { id: "swift", name: "Boots of Haste", text: "+1 reroll in all fights.", fx: { reroll: 1 } },
  { id: "coinpurse", name: "Deep Purse", text: "+5 gold every win.", fx: { winGold: 5 } },
  { id: "iron", name: "Iron Dice", text: "+1 STR on all faces.", fx: { faceStr: 1 } },
  { id: "glass", name: "Glass Dice", text: "+1 ACC on all faces.", fx: { faceAcc: 1 } },
  { id: "tome", name: "Torn Tome", text: "+1 STR & +1 ACC on all combos.", fx: { combo: 1 } },
  { id: "lucky", name: "Lucky Coin", text: "+1 gold on all faces.", fx: { faceGold: 1 } },
  { id: "focus", name: "Hunter's Focus", text: "+8% to combo score.", fx: { mult: 0.08 } },
];

export function chestFx(state: RunState, key: keyof ChestFx): number {
  let value = 0;
  for (const id of state.chests) {
    const chest = CHESTS.find((entry) => entry.id === id);
    const amount = chest?.fx[key];
    if (amount !== undefined) value += amount;
  }
  return value;
}

/* ================================ run state ============================== */

export type RunPhase = "fight" | "shop" | "end";
export type ShopTab = "scribe" | "apothecary" | "trader";

export interface Die {
  v: number;
}

export interface TempMods {
  scoreMult: number;
  rollAcc: number;
  rollGold: number;
  freeRoll: number;
  rerollGold: number;
  event: EventId;
}

export interface FightResult {
  win: boolean;
  critical: boolean;
  score: number;
  threshold: number;
  gold: number;
  combo: number;
  str: number;
  acc: number;
  levelNum: number;
}

export interface RunState {
  seed: number;
  heroId: HeroId;
  gold: number;
  levelNum: number;
  faces: (FaceStats | null)[];
  combos: ComboBonus[];
  equipment: string[];
  potions: Record<string, number>;
  chests: string[];
  rerollExtra: number;
  phase: RunPhase;
  act: Act;
  dice: Die[];
  rollsLeft: number;
  chosen: number[];
  held: boolean[];
  shopDice: number[];
  shopAssign: (string | null)[];
  shopTab: ShopTab;
  equipDisabled: boolean;
  log: string[];
  lastScore: number;
  result: FightResult | null;
  cleared: number;
  won: boolean;
  campaignComplete: boolean;
  temp: TempMods;
  boughtFirst: boolean;
}

export interface ScoreBreakdown {
  combo: number;
  str: number;
  acc: number;
  gold: number;
  score: number;
  values: number[];
}

function freshTemp(event: EventId): TempMods {
  return { scoreMult: 0, rollAcc: 0, rollGold: 0, freeRoll: 0, rerollGold: 0, event };
}

export function newRun(heroId: string, seed: number): RunState {
  const hero = heroDef(heroId);
  return {
    seed: seed >>> 0,
    heroId: hero.id,
    gold: hero.perk.gold ?? 0,
    levelNum: 1,
    faces: freshFaces(),
    combos: freshCombos(),
    equipment: [],
    potions: {},
    chests: [],
    rerollExtra: hero.perk.reroll ?? 0,
    phase: "fight",
    act: 1,
    dice: [],
    rollsLeft: 0,
    chosen: [0, 1, 2, 3, 4],
    held: [false, false, false, false, false],
    shopDice: [],
    shopAssign: [],
    shopTab: "scribe",
    equipDisabled: false,
    log: [],
    lastScore: 0,
    result: null,
    cleared: 0,
    won: false,
    campaignComplete: false,
    temp: freshTemp("none"),
    boughtFirst: false,
  };
}

export function log(state: RunState, message: string): void {
  state.log.unshift(message);
  if (state.log.length > 40) state.log.length = 40;
}

/* ================================ scoring ================================ */

/**
 * Score of a chosen set of dice (indexes into state.dice). Ported 1:1 from
 * the legacy compute(): face values, combo bonus, hero perk, act/event rules,
 * chest and equipment effects, then STR x ACC x multiplier.
 */
export function compute(state: RunState, chosen: readonly number[]): ScoreBreakdown {
  const equipOn = !state.equipDisabled;
  const has = (id: string): boolean => equipOn && state.equipment.includes(id);
  const values = chosen.map((index) => {
    let value = state.dice[index]?.v ?? 0;
    if (has("serpent-greaves") && value === 5) value = 6;
    return value;
  });
  const outside = state.dice.filter((_die, index) => !chosen.includes(index));
  const combo = comboOf(values);
  const comboBonus = combo >= 0 ? (state.combos[combo] ?? { str: 0, acc: 0, gold: 0 }) : { str: 0, acc: 0, gold: 0 };
  const hero = heroDef(state.heroId);

  let str = 0;
  let acc = 0;
  let gold = 0;
  for (const value of values) {
    const face = state.faces[value];
    if (!face) continue;
    str += face.str + chestFx(state, "faceStr") + (hero.perk.str ?? 0);
    if (state.temp.event === "blood" && value % 2 === 1) str += 1;
    acc +=
      state.act === 2 && value % 2 === 0
        ? 0
        : face.acc + chestFx(state, "faceAcc") + (hero.perk.acc ?? 0);
    const goldFace = state.temp.event === "curse" && value === 1 ? 0 : face.gold;
    gold += goldFace + chestFx(state, "faceGold");
  }

  if (combo >= 0) {
    str += comboBonus.str + chestFx(state, "combo");
    acc += comboBonus.acc + chestFx(state, "combo");
    gold += comboBonus.gold;
  }
  if (state.temp.rollAcc) acc += state.temp.rollAcc;
  if (has("boar-cloak")) {
    str += 2;
    acc += 1;
  }
  if (has("boar-pauldrons") && combo === 0) str += 2;
  if (has("boar-boots") && combo === 4) {
    str += 10;
    acc += 10;
  }
  if (has("vulture-headdress")) {
    for (const die of outside) if (die.v === 6) str += 4;
  }
  if (has("vulture-bracers")) str += outside.length;
  if (has("tiger-breastplate") && values.length > 0 && values.every((value) => value % 2 === 1)) str += 15;
  if (has("bear-belt") && values.length > 0 && values.every((value) => value % 2 === 0)) str += 4;
  if (has("sylvan-pendant")) {
    const strong = state.faces.slice(1).filter((face) => face && face.str + face.acc > 5).length;
    if (strong >= 3) acc += 10;
  }
  const mult = 1 + chestFx(state, "mult") + (state.temp.scoreMult ? state.temp.scoreMult - 1 : 0);
  if (has("ancient-ring")) {
    str = Math.round(str * 1.1);
    acc = Math.round(acc * 1.1);
  }
  str = Math.max(1, str);
  acc = Math.max(1, acc);
  return { combo, str, acc, gold, score: Math.round(str * acc * mult), values };
}

/* ================================ fight flow ============================= */

export function startFight(state: RunState, level: ActiveLevel, freshLog = false): void {
  state.phase = "fight";
  state.act = level.act;
  state.dice = Array.from({ length: MAX_DICE }, () => ({ v: rollDie(state) }));
  state.held = [false, false, false, false, false];
  state.chosen = [0, 1, 2, 3, 4];
  const event = eventDef(level.event);
  state.rollsLeft =
    2 + state.rerollExtra + chestFx(state, "reroll") + (level.event === "haste" ? 1 : 0);
  state.temp = freshTemp(level.event);
  state.equipDisabled = level.act === 3;
  state.result = null;
  if (freshLog) {
    log(
      state,
      `Level ${level.levelNum}${level.endless ? " [Endless]" : `/${CAMPAIGN_LEVELS}`} \u2014 ${level.name} (threshold ${level.threshold}).`,
    );
  }
  if (level.event !== "none") log(state, `Event: ${event.name} \u2014 ${event.note}`);
}

export function rollDice(state: RunState, all = false): boolean {
  if (state.phase !== "fight") return false;
  if (state.rollsLeft <= 0 && !all) return false;
  if (!all) state.rollsLeft -= 1;
  state.dice.forEach((die, index) => {
    if (all || !state.held[index]) die.v = rollDie(state);
  });
  state.result = null;
  return true;
}

export function toggleChosen(state: RunState, index: number): void {
  if (!state.dice[index]) return;
  const at = state.chosen.indexOf(index);
  if (at >= 0) state.chosen.splice(at, 1);
  else state.chosen.push(index);
  state.result = null;
}

export function toggleHeld(state: RunState, index: number): void {
  if (index < 0 || index >= state.held.length) return;
  state.held[index] = !state.held[index];
}

export function usePotion(state: RunState, id: string): boolean {
  const count = state.potions[id] ?? 0;
  if (count <= 0) return false;
  const potion = POTIONS.find((entry) => entry.id === id);
  if (!potion) return false;
  if (count <= 1) delete state.potions[id];
  else state.potions[id] = count - 1;

  const fx = potion.fx;
  if (fx.faceAll) {
    for (let value = 1; value <= 6; value += 1) addFace(state, value, fx.faceAll);
  }
  if (fx.faceEven) {
    for (const value of [2, 4, 6]) addFace(state, value, fx.faceEven);
  }
  if (fx.comboAll) {
    for (const combo of state.combos) {
      combo.str += fx.comboAll.str ?? 0;
      combo.acc += fx.comboAll.acc ?? 0;
      combo.gold += fx.comboAll.gold ?? 0;
    }
  }
  if (fx.lowestCombos) {
    const sorted = state.combos
      .map((combo, index) => ({ combo, index }))
      .sort((a, b) => a.combo.str + a.combo.acc - (b.combo.str + b.combo.acc));
    for (let n = 0; n < fx.lowestCombos; n += 1) {
      const entry = sorted[n];
      if (!entry) continue;
      entry.combo.str += fx.str ?? 0;
      entry.combo.acc += fx.acc ?? 0;
    }
  }
  if (fx.rerolls) state.rollsLeft += fx.rerolls;
  if (fx.gold) state.gold += fx.gold;
  if (fx.scoreMult) state.temp.scoreMult = fx.scoreMult;
  if (fx.rerollGold) state.temp.rerollGold = fx.rerollGold;
  if (fx.absentFaces) {
    const seen = new Set(state.dice.map((die) => die.v));
    for (let value = 1; value <= 6; value += 1) {
      if (seen.has(value)) continue;
      const face = state.faces[value];
      if (face) face.str += fx.absentFaces;
    }
  }
  if (fx.rollAcc) {
    const rolled = rollDie(state);
    state.temp.rollAcc += rolled;
    log(state, `${potion.name}: die ${rolled} \u2192 +${rolled} ACC.`);
  }
  if (fx.rollGold) {
    let rolled = 0;
    for (let n = 0; n < fx.rollGold; n += 1) rolled += rollDie(state);
    state.temp.rollGold += rolled;
    log(state, `${potion.name}: dice ${rolled} \u2192 +${rolled} gold.`);
  }
  if (fx.freeRoll) {
    state.temp.freeRoll += 1;
    rollDice(state, true);
    return true;
  }
  log(state, `Used ${potion.name}.`);
  return true;
}

function addFace(state: RunState, value: number, delta: Partial<FaceStats>): void {
  const face = state.faces[value];
  if (!face) return;
  face.str += delta.str ?? 0;
  face.acc += delta.acc ?? 0;
  face.gold += delta.gold ?? 0;
}

export interface AttackOutcome extends FightResult {
  defeatedRun: boolean;
}

/** Resolves the current dice selection against the level. */
export function attack(state: RunState, level: ActiveLevel): AttackOutcome | null {
  if (state.phase !== "fight") return null;
  if (state.chosen.length === 0) {
    log(state, "Pick at least 2 dice for a combo.");
    return null;
  }
  const breakdown = compute(state, state.chosen);
  const score = breakdown.score;
  state.lastScore = score;
  const win = score > level.threshold;
  const critical = win && score >= level.threshold * 2;
  let goldGain =
    breakdown.gold + state.temp.rollGold + (win ? state.rollsLeft * (state.temp.rerollGold || 5) : 0);
  if (win) {
    goldGain += chestFx(state, "winGold");
    if (state.equipment.includes("wolf-totem") && !state.equipDisabled) goldGain += 5;
  }
  if (win && level.event === "greed") goldGain += 5;
  if (critical && level.event === "bounty") goldGain += 15;
  if (win) goldGain += level.reward.gold;
  state.gold += goldGain;

  if (win) {
    state.result = {
      win,
      critical,
      score,
      threshold: level.threshold,
      gold: goldGain,
      combo: breakdown.combo,
      str: breakdown.str,
      acc: breakdown.acc,
      levelNum: level.levelNum,
    };
    log(state, `${critical ? "CRITICAL VICTORY" : "Victory"}! ${score} > ${level.threshold}. +${goldGain} gold.`);
    if (level.act === 1 && !critical) {
      for (const combo of state.combos) {
        combo.str = Math.max(0, combo.str - 1);
        combo.acc = Math.max(0, combo.acc - 1);
      }
      log(state, "Act Rule 1: no Critical Victory, so every combo drops 1 level.");
    }
    if (critical) grantChest(state);
    if (critical && level.event === "shield") grantChest(state);
    state.cleared = Math.max(state.cleared, level.levelNum);
    if (level.levelNum === CAMPAIGN_LEVELS) state.campaignComplete = true;
    openShop(state, critical, level.boss);
    return { ...state.result, defeatedRun: false };
  }

  const consolation = Math.floor(breakdown.gold / 2);
  state.gold += consolation;
  state.result = {
    win,
    critical: false,
    score,
    threshold: level.threshold,
    gold: consolation,
    combo: breakdown.combo,
    str: breakdown.str,
    acc: breakdown.acc,
    levelNum: level.levelNum,
  };
  log(state, `Defeat. ${score} \u2264 ${level.threshold}. +${consolation} consolation gold.`);
  if (level.boss) {
    finishRun(state, false);
    return { ...state.result, defeatedRun: true };
  }
  return { ...state.result, defeatedRun: false };
}

export function grantChest(state: RunState): void {
  const pool = CHESTS.filter((chest) => !state.chests.includes(chest.id));
  if (pool.length === 0) {
    state.gold += 30;
    log(state, "Every chest already owned \u2192 +30 gold.");
    return;
  }
  const chest = pool[Math.floor(nextRandom(state) * pool.length)];
  if (!chest) return;
  state.chests.push(chest.id);
  if (chest.fx.reroll) state.rerollExtra += chest.fx.reroll;
  log(state, `Chest: ${chest.name} \u2014 ${chest.text}`);
}

export function openShop(state: RunState, critical: boolean, boss: boolean): void {
  state.phase = "shop";
  state.shopDice = Array.from({ length: 3 + (critical ? 1 : 0) + (boss ? 1 : 0) }, () => rollDie(state));
  state.shopAssign = state.shopDice.map(() => null);
  state.shopTab = "scribe";
  state.boughtFirst = false;
  log(state, `Merchant: ${state.shopDice.length} shopping dice. Match dice to slots to buy.`);
}

export function finishRun(state: RunState, won: boolean, silent = false): void {
  state.phase = "end";
  state.won = won;
  if (!silent) log(state, won ? "Campaign complete! Endless 101+ awaits." : "The quest ends \u2014 a boss defeated you.");
}

/* ================================ shop =================================== */

export function freeDiceOfValue(state: RunState, value: number, count = 1): number[] | null {
  const indexes: number[] = [];
  for (let index = 0; index < state.shopDice.length; index += 1) {
    if (!state.shopAssign[index] && (value === 0 || state.shopDice[index] === value)) indexes.push(index);
    if (indexes.length === count) break;
  }
  return indexes.length === count ? indexes : null;
}

export function costWithGloves(state: RunState, cost: number): number {
  if (state.equipment.includes("raven-gloves") && !state.boughtFirst) {
    state.boughtFirst = true;
    return Math.max(0, cost - 1);
  }
  return cost;
}

/** Cost shown in the shop without consuming the Raven Gloves discount. */
export function previewCost(state: RunState, cost: number): number {
  if (state.equipment.includes("raven-gloves") && !state.boughtFirst) return Math.max(0, cost - 1);
  return cost;
}

export function faceCost(value: number): number {
  return 5 + value * 3;
}

export function comboCost(index: number): number {
  return 8 + index * 6;
}

export function canBuyFace(state: RunState, value: number): boolean {
  return Boolean(freeDiceOfValue(state, value)) && state.gold >= faceCost(value);
}

export function canBuyCombo(state: RunState, index: number): boolean {
  const combo = COMBOS[index];
  if (!combo) return false;
  const value = index === 6 ? 0 : index + 1;
  return Boolean(freeDiceOfValue(state, value, combo.dice)) && state.gold >= comboCost(index);
}

export function canBuyEquipment(state: RunState, id: string): boolean {
  const item = EQUIPMENT.find((entry) => entry.id === id);
  if (!item || state.equipment.includes(id)) return false;
  return Boolean(freeDiceOfValue(state, 0, 2)) && state.gold >= item.cost;
}

export function canBuyPotion(state: RunState, id: string): boolean {
  const item = POTIONS.find((entry) => entry.id === id);
  if (!item) return false;
  return Boolean(freeDiceOfValue(state, 0)) && state.gold >= item.cost;
}

export function buyFace(state: RunState, value: number): boolean {
  const indexes = freeDiceOfValue(state, value);
  const base = faceCost(value);
  if (!indexes || state.gold < base) {
    log(state, "Failed: you need a matching die and enough gold.");
    return false;
  }
  const cost = costWithGloves(state, base);
  const first = indexes[0];
  if (first !== undefined) state.shopAssign[first] = `face${value}`;
  state.gold -= cost;
  const face = state.faces[value];
  if (face) {
    face.str += 3;
    face.acc += 3;
    face.gold += 1;
  }
  log(state, `Scribe: face ${value} upgraded (\u2212${cost} gold).`);
  return true;
}

export function buyCombo(state: RunState, index: number): boolean {
  const combo = COMBOS[index];
  if (!combo) return false;
  const indexes = freeDiceOfValue(state, index === 6 ? 0 : index + 1, combo.dice);
  const base = comboCost(index);
  if (!indexes || state.gold < base) {
    log(state, "Failed: you need matching dice and enough gold.");
    return false;
  }
  const cost = costWithGloves(state, base);
  for (const slot of indexes) state.shopAssign[slot] = `combo${index}`;
  state.gold -= cost;
  const bonus = state.combos[index];
  if (bonus) {
    bonus.str += 4;
    bonus.acc += 4;
    bonus.gold += 1;
  }
  log(state, `Apothecary: ${combo.name} upgraded (\u2212${cost} gold).`);
  return true;
}

export function buyEquipment(state: RunState, id: string): boolean {
  const item = EQUIPMENT.find((entry) => entry.id === id);
  if (!item || state.equipment.includes(id)) return false;
  const indexes = freeDiceOfValue(state, 0, 2);
  if (!indexes || state.gold < item.cost) {
    log(state, "Failed: you need 2 dice and enough gold.");
    return false;
  }
  const cost = costWithGloves(state, item.cost);
  for (const slot of indexes) state.shopAssign[slot] = `equip:${id}`;
  state.gold -= cost;
  state.equipment.push(id);
  log(state, `Trader: ${item.name} bought (\u2212${cost} gold).`);
  return true;
}

export function buyPotion(state: RunState, id: string): boolean {
  const item = POTIONS.find((entry) => entry.id === id);
  if (!item) return false;
  const indexes = freeDiceOfValue(state, 0);
  if (!indexes || state.gold < item.cost) {
    log(state, "Failed: you need 1 die and enough gold.");
    return false;
  }
  const cost = costWithGloves(state, item.cost);
  const first = indexes[0];
  if (first !== undefined) state.shopAssign[first] = `potion:${id}`;
  state.gold -= cost;
  state.potions[id] = (state.potions[id] ?? 0) + 1;
  log(state, `Apothecary: ${item.name} bought (\u2212${cost} gold).`);
  return true;
}

export function payEquipment(state: RunState): boolean {
  if (!state.equipDisabled) return false;
  if (state.gold >= 40) {
    state.gold -= 40;
    state.equipDisabled = false;
    log(state, "Paid 40 gold \u2014 equipment is active.");
    return true;
  }
  log(state, "Not enough gold to pay 40.");
  return false;
}

/* ================================ hints ================================== */

export interface Selection {
  chosen: number[];
  score: number;
  combo: number;
}

/** Best-scoring subset of the current dice (at least two dice). */
export function bestSelection(state: RunState): Selection {
  let best: Selection = { chosen: [], score: -1, combo: -1 };
  for (let mask = 1; mask < 1 << MAX_DICE; mask += 1) {
    const chosen: number[] = [];
    for (let index = 0; index < MAX_DICE; index += 1) {
      if (mask & (1 << index)) chosen.push(index);
    }
    if (chosen.length < 2) continue;
    const breakdown = compute(state, chosen);
    if (breakdown.score > best.score) {
      best = { chosen, score: breakdown.score, combo: breakdown.combo };
    }
  }
  return best;
}

export interface Hint {
  chosen: number[];
  message: string;
}

export function hint(state: RunState, level: ActiveLevel): Hint {
  if (state.phase === "shop") {
    return { chosen: [], message: `Merchant: match dice to buy upgrades. You have ${state.gold} gold.` };
  }
  if (state.phase === "end") {
    return { chosen: [], message: state.won ? "Quest complete. Continue to Endless or start a new quest." : "The run is over. Start a new quest." };
  }
  const best = bestSelection(state);
  if (best.chosen.length === 0) return { chosen: [], message: "Pick at least 2 dice." };
  const labels = best.chosen.map((index) => index + 1).join(", ");
  if (best.score > level.threshold) {
    return { chosen: best.chosen, message: `Attack dice ${labels}: ${best.score} beats ${level.threshold}.` };
  }
  if (state.rollsLeft > 0) {
    return {
      chosen: best.chosen,
      message: `Best now is ${best.score} (need >${level.threshold}). Hold the highlighted dice and reroll.`,
    };
  }
  return {
    chosen: best.chosen,
    message: `Best is ${best.score} but you need >${level.threshold}. Attack anyway or retry after a loss.`,
  };
}

/* ================================ cheats ================================= */

export type CheatKey = "gold" | "reroll" | "combos" | "win";

export const CHEATS: ReadonlyArray<readonly [CheatKey, string]> = [
  ["gold", "+100 gold"],
  ["reroll", "+5 rerolls"],
  ["combos", "+20 STR & ACC on all combos"],
  ["win", "Win current fight"],
];

export function runCheat(state: RunState, key: CheatKey, level: ActiveLevel): void {
  if (key === "gold") {
    state.gold += 100;
    log(state, "Cheat: +100 gold.");
  } else if (key === "reroll") {
    state.rollsLeft += 5;
    log(state, "Cheat: +5 rerolls.");
  } else if (key === "combos") {
    for (const combo of state.combos) {
      combo.str += 20;
      combo.acc += 20;
    }
    log(state, "Cheat: every combo +20 STR & ACC.");
  } else if (key === "win" && state.phase === "fight") {
    const score = level.threshold + 1;
    state.lastScore = score;
    state.result = {
      win: true,
      critical: false,
      score,
      threshold: level.threshold,
      gold: 0,
      combo: -1,
      str: 0,
      acc: 0,
      levelNum: level.levelNum,
    };
    grantChest(state);
    state.cleared = Math.max(state.cleared, level.levelNum);
    if (level.levelNum === CAMPAIGN_LEVELS) state.campaignComplete = true;
    openShop(state, false, level.boss);
    log(state, "Cheat: instant win.");
  }
}
