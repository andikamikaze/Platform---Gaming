/*
 * Pure word-chain rules ported from Gaming/word-chain.js. No Phaser, no DOM:
 * reused by the scene, the level validator and unit tests.
 *
 * The 359-word dictionary is the legacy DICT, kept verbatim (same order) so the
 * deterministic DFS and the endless generator pick the same words as before.
 */

export const MIN_WORD_LENGTH = 3;
export const MAX_WORD_LENGTH = 12;
export const DEFAULT_CHAIN_TARGET = 8;
export const DEFAULT_TURN_MS = 20000;
export const DEFAULT_SKIPS = 2;

/** Legacy DICT: the built-in word list (359 words). */
export const DICTIONARY: readonly string[] = [
  "ABLE", "ACORN", "ACTOR", "ADAPT", "AFTER", "AGENT", "ANGEL", "ANKLE", "APPLE", "APRON",
  "ARENA", "ARGUE", "ARISE", "ARMOR", "AROMA", "ARRAY", "ARROW", "ATLAS", "AUDIO", "AVOID",
  "AWAKE", "AWARD", "BADGE", "BAKER", "BANANA", "BANJO", "BARGE", "BEACH", "BENCH", "BERRY",
  "BLAZE", "BLISS", "BOARD", "BONUS", "BRAVE", "BREAD", "BRICK", "BROOM", "BUDGE", "BUNCH",
  "CABIN", "CABLE", "CACTUS", "CANDLE", "CANOE", "CARGO", "CAROL", "CHAIR", "CHALK", "CHARM",
  "CHESS", "CHIME", "CLOUD", "CLOVER", "COMET", "CORAL", "CRANE", "CRISP", "CRUST", "CUPID",
  "DAIRY", "DAISY", "DANCE", "DAWN", "DECAY", "DECOR", "DELTA", "DENSE", "DIARY", "DIGIT",
  "DINNER", "DODGE", "DONOR", "DOUGH", "EAGER", "EAGLE", "EARTH", "ECHO", "EDGE", "ELBOW",
  "ELDER", "EMPTY", "ENEMY", "ENJOY", "EQUAL", "ERUPT", "ESSAY", "EVENT", "EXTRA", "FABLE",
  "FAIRY", "FEAST", "FENCE", "FERRY", "FETCH", "FIBER", "FLAME", "FLEET", "FLINT", "FLOAT",
  "FLOUR", "FLUTE", "FOCUS", "FORGE", "FROST", "FUDGE", "FUNGI", "GARLIC", "GENTLE", "GIANT",
  "GLASS", "GLOBE", "GRAIN", "GRAPE", "GRAVE", "GRAVY", "GREED", "GRILL", "GROVE", "GROWL",
  "GUEST", "HALO", "HATCH", "HAVEN", "HAZEL", "HELM", "HINGE", "HONOR", "HORDE", "HOUSE",
  "HUMID", "HURRY", "ICED", "IDEA", "IDLE", "IGLOO", "IMAGE", "INDEX", "INPUT", "IRIS",
  "IRON", "IVORY", "JELLY", "JEWEL", "JOLLY", "JUDGE", "JUICE", "JUMBO", "KAYAK", "KETTLE",
  "KIOSK", "KNEEL", "KNIFE", "KOALA", "LABEL", "LADDER", "LAGOON", "LATTE", "LAUGH", "LAYER",
  "LEDGE", "LEMON", "LIGHT", "LILAC", "LINEN", "LODGE", "LOGIC", "LOYAL", "LUNCH", "LYRIC",
  "MANGO", "MAPLE", "MARSH", "MEDAL", "MELON", "MERCY", "MERGE", "MINOR", "MODEL", "MOIST",
  "MOTEL", "MOUNT", "MOUSE", "MUSIC", "MUSTY", "NAPKIN", "NICHE", "NIGHT", "NOBLE", "NOISE",
  "NORTH", "NUDGE", "NUMBER", "OASIS", "OBEY", "OCEAN", "OFFER", "OLIVE", "ONION", "ORBIT",
  "ORGAN", "OTTER", "OUNCE", "OVAL", "OVEN", "OWNER", "PANDA", "PANIC", "PAPER", "PARKA",
  "PARTY", "PASTA", "PATCH", "PEARL", "PEDAL", "PIANO", "PITCH", "PIVOT", "PIXEL", "PLAZA",
  "PLUCK", "POUCH", "POUND", "PRIZE", "PULSE", "PUPIL", "PUNCH", "QUAIL", "QUEST", "QUICK",
  "QUIET", "QUOTA", "QUOTE", "RABBIT", "RADAR", "RALLY", "RANCH", "RAPID", "RATIO", "RAVEN",
  "REACT", "REBEL", "REIGN", "RELAX", "RELAY", "REPLY", "RHYME", "RIDER", "RIFLE", "RINSE",
  "ROBIN", "ROBOT", "RODEO", "ROUND", "RUGBY", "RULER", "RUMOR", "SADDLE", "SALSA", "SAUCE",
  "SCARF", "SCENE", "SCOUT", "SEDAN", "SHACK", "SHELF", "SHINE", "SHRUB", "SIEGE", "SIREN",
  "SKATE", "SKIRT", "SLICE", "SLOPE", "SMASH", "SNACK", "SNAIL", "SOLAR", "SPARK", "SPICE",
  "SPIKE", "SPOON", "SQUAD", "STAGE", "STEAM", "STOVE", "SUGAR", "SUITE", "SWAMP", "SWORD",
  "SYRUP", "TABLE", "TANGO", "TEACH", "TEMPO", "TENOR", "THEFT", "THORN", "TIARA", "TIGER",
  "TIMBER", "TOAST", "TOKEN", "TOMATO", "TORCH", "TOTAL", "TOWEL", "TOXIC", "TRACK", "TRAIL",
  "TRIBE", "TRUCE", "TRUCK", "TRUST", "TRUTH", "TULIP", "TUNIC", "TURBO", "TUTOR", "TWIST",
  "UDDER", "ULCER", "UNCLE", "UNDER", "UNITE", "URBAN", "USUAL", "UTTER", "VAGUE", "VALVE",
  "VAPOR", "VENOM", "VERSE", "VIGOR", "VIRUS", "VISIT", "VODKA", "VOTER", "VOWEL", "WAFER",
  "WAGON", "WALTZ", "WATCH", "WATER", "WHISK", "WIDOW", "WINDOW", "WISDOM", "WOMAN", "WORTH",
  "YACHT", "YIELD", "YOUNG", "YOUTH", "XENON", "XYLEM", "ZEBRA", "ZONE", "ZOOM",
];

const WORD_SET = new Set(DICTIONARY);
const BY_FIRST_LETTER = new Map<string, string[]>();
for (const word of DICTIONARY) {
  const key = word.charAt(0);
  const list = BY_FIRST_LETTER.get(key);
  if (list) list.push(word);
  else BY_FIRST_LETTER.set(key, [word]);
}

export function lastLetter(word: string): string {
  return word.charAt(word.length - 1);
}

/** Head-to-tail rule: the previous word ends with the next word's first letter. */
export function links(previous: string, next: string): boolean {
  return lastLetter(previous) === next.charAt(0);
}

/** Legacy sanitize: uppercase A-Z only, capped at 12 characters. */
export function sanitizeWord(value: string): string {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, MAX_WORD_LENGTH);
}

export function isDictionaryWord(word: string): boolean {
  return WORD_SET.has(word);
}

export type PlayReason = "" | "short" | "link" | "dict" | "used";

export interface PlayCheck {
  ok: boolean;
  reason: PlayReason;
}

export function canPlay(chain: readonly string[], word: string): PlayCheck {
  if (!word || word.length < MIN_WORD_LENGTH) return { ok: false, reason: "short" };
  const previous = chain[chain.length - 1];
  if (previous && !links(previous, word)) return { ok: false, reason: "link" };
  if (!WORD_SET.has(word)) return { ok: false, reason: "dict" };
  if (chain.includes(word)) return { ok: false, reason: "used" };
  return { ok: true, reason: "" };
}

export function missText(chain: readonly string[], word: string, reason: PlayReason): string {
  if (reason === "short") return `"${word}" needs at least ${MIN_WORD_LENGTH} letters.`;
  if (reason === "link") {
    const previous = chain[chain.length - 1] ?? "";
    return `"${word}" must start with "${lastLetter(previous)}".`;
  }
  if (reason === "dict") return `"${word}" is not in the word list.`;
  return `"${word}" is already in the chain.`;
}

/** Words that may follow the current chain (legacy candidates). */
export function candidates(chain: readonly string[]): string[] {
  const previous = chain[chain.length - 1];
  if (!previous) return [];
  const used = new Set(chain);
  return (BY_FIRST_LETTER.get(lastLetter(previous)) ?? []).filter((word) => !used.has(word));
}

/** Legacy mulberry32-style RNG: same seed, same sequence. */
export function createSeededRandom(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle driven by the seeded RNG (deterministic levels only). */
export function shuffleSeeded<T>(values: readonly T[], seed: number): T[] {
  const result = values.slice();
  const random = createSeededRandom(seed);
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

/**
 * Legacy canFinish: can this chain still reach the target without reusing a
 * word? The search is deterministic (dictionary order) and budgeted so a
 * pathological chain can never hang the UI.
 */
export function canFinish(chain: readonly string[], target: number = DEFAULT_CHAIN_TARGET): boolean {
  if (chain.length >= target) return true;
  const path = chain.slice();
  const used = new Set(path);
  let budget = 4000;

  const search = (): boolean => {
    if (path.length >= target) return true;
    if (budget-- <= 0) return false;
    const previous = path[path.length - 1];
    const options = previous ? (BY_FIRST_LETTER.get(lastLetter(previous)) ?? []) : [];
    for (const word of options) {
      if (used.has(word)) continue;
      used.add(word);
      path.push(word);
      if (search()) return true;
      path.pop();
      used.delete(word);
      if (budget <= 0) return false;
    }
    return false;
  };

  return search();
}

/** Picks a next word that still leaves the chain completable, when possible. */
export function bestNext(chain: readonly string[], target: number = DEFAULT_CHAIN_TARGET): string | null {
  const options = candidates(chain);
  for (const word of options) {
    if (canFinish([...chain, word], target)) return word;
  }
  return options[0] ?? null;
}

/** Builds a full solution path with the legacy seeded DFS (used by tests). */
export function findPath(
  start: string,
  target: number = DEFAULT_CHAIN_TARGET,
  seed = 1,
): string[] | null {
  const path = [start];
  const used = new Set(path);
  let budget = 20000;

  const search = (): boolean => {
    if (path.length >= target) return true;
    if (budget-- <= 0) return false;
    const previous = path[path.length - 1] ?? "";
    const options = shuffleSeeded(
      (BY_FIRST_LETTER.get(lastLetter(previous)) ?? []).filter((word) => !used.has(word)),
      seed + path.length,
    );
    for (const word of options) {
      used.add(word);
      path.push(word);
      if (search()) return true;
      path.pop();
      used.delete(word);
      if (budget <= 0) return false;
    }
    return false;
  };

  return search() ? path : null;
}

/** Legacy hint text: prefix of a safe next word, masked, with its length. */
export function hintFor(
  chain: readonly string[],
  misses: number,
  target: number = DEFAULT_CHAIN_TARGET,
): string {
  const word = bestNext(chain, target);
  if (!word) return "No valid link exists from here.";
  const reveal = Math.max(1, Math.min(misses, word.length - 1));
  return `Hint: ${word.slice(0, reveal)}${"\u2022".repeat(word.length - reveal)}  (${word.length} letters)`;
}
