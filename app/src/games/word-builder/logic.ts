/*
 * Pure word-builder rules ported from Gaming/word-builder.js. No Phaser, no DOM:
 * reused by the scene, the level campaign and unit tests.
 */

/** Words needed to win when a level does not specify its own target. */
export const TARGET = 6;
/** Chess-clock bank per level when a level does not specify its own time. */
export const TIME_MS = 90_000;
/** Shortest word that can be claimed. */
export const MIN_LEN = 3;
/** A generated rack must allow at least this many words (2 x TARGET + buffer). */
export const MIN_WORDS = 16;
export const PASS_COST_MS = 5_000;
export const COMMON = "AEIORSTLN";

/** Seed pool: every entry yields >= MIN_WORDS buildable words. */
export const SEEDS: readonly string[] = [
  "GARDENS", "PLAYERS", "SILENCE", "ORANGES", "NETWORK", "STRANGE",
  "PAINTER", "PAINTED", "PARENTS", "PLASTER", "STAPLER", "ANTLERS",
  "RENTALS", "ENTRAPS", "GRANITE", "INGRATE", "TEARING", "GARNETS",
  "NEGATOR", "ONAGERS", "SENATOR", "TREASON", "ATONERS", "ORNATES",
  "ORIENTS", "PROTEIN", "POINTER", "PERTAIN", "PASTERN", "PANTERS",
  "TREPANS", "ARPENTS", "PANTHER", "SPANNER", "SNAPPER", "SEALING",
  "LEASING", "ANGLERS", "GLEANER", "SEARING", "REGAINS", "SEAGIRT",
  "GAITERS", "TRIAGES", "LARGEST", "STINGER",
];

/* Ported verbatim from Gaming/word-builder.js (DICT). */
const DICTIONARY_WORDS: readonly string[] = [
  /* original dictionary */
  "AGE", "AGENT", "AGENTS", "AGES", "AGO", "ANGER", "ANGERS", "ANT", "APES", "ARE",
  "ARGON", "ARSON", "ART", "ASP", "DANGER", "DANGERS", "DARE", "DEAN", "DEANS", "DEAR",
  "DEN", "DENS", "EAR", "EARLS", "EARN", "EARNS", "EARS", "EAT", "EEL", "EELS",
  "EGO", "ELSE", "EON", "EONS", "ERA", "ERAS", "ERGO", "GARDEN", "GARDENS", "GARNET",
  "GAS", "GATE", "GATES", "GEAR", "GEARS", "GET", "GONE", "GORE", "GRAND", "GRANDS",
  "GRANT", "GRANTS", "GRATE", "GRATES", "GROAN", "GROANS", "KEN", "KNEW", "KNOT", "LASER",
  "LAYER", "LAYERS", "LEAP", "LEAPS", "LEI", "LEIS", "LENS", "LIE", "LIEN", "LIES",
  "LINE", "LINES", "LYRE", "NAG", "NAGS", "NEAR", "NEARS", "NET", "NETWORK", "NEW",
  "NEWT", "NICE", "NIECE", "NIL", "NOR", "NOTE", "NOW", "OAR", "OARS", "ONE",
  "ONES", "ORANGE", "ORANGES", "ORE", "ORGAN", "ORGANS", "OWE", "PAL", "PALE", "PALS",
  "PAR", "PARE", "PARES", "PARLEY", "PARSE", "PAY", "PAYER", "PAYS", "PEA", "PEAL",
  "PEALS", "PEAR", "PEARL", "PEARLS", "PEAS", "PLAY", "PLAYER", "PLAYERS", "PLAYS", "PRAY",
  "PRAYS", "PRY", "RAGE", "RAGES", "RAN", "RANGE", "RANGES", "RANT", "RANTS", "RASP",
  "RAT", "RATES", "RATS", "RAY", "RAYS", "READ", "READS", "REAP", "REAPS", "REASON",
  "RED", "REDS", "RELAY", "REPLAY", "ROE", "ROSE", "ROT", "ROTE", "ROW", "SAD",
  "SAG", "SAGE", "SALE", "SANE", "SANER", "SAND", "SANDER", "SAY", "SCENE", "SEA",
  "SEAR", "SEEN", "SEE", "SEND", "SET", "ICE", "ICES", "SIN", "SINCE", "SINE",
  "SILENCE", "SLAP", "SLICE", "SNAG", "SNARE", "SON", "SONAR", "SONG", "SORE", "SPA",
  "SPARE", "STAGE", "STARE", "STRANGE", "TAG", "TAN", "TAR", "TEA", "TEARS", "TEN",
  "TENOR", "TERN", "TOE", "TOKEN", "TON", "TONE", "TONER", "TORE", "TOW", "TOWER",
  "TREK", "TWO", "NOT", "RENT", "WET", "WOKEN", "WOK", "WON", "WORE", "WORT",
  "WREN", "WROTE", "YAP", "YAPS", "YEA", "YES",
  /* expanded dictionary (more solvable racks, fewer "that's a word!" moments) */
  "ANTE", "ANTES", "ARTS", "EAST", "EATS", "EATEN", "NEAT", "GNAT", "GNATS", "GNAW",
  "GNAWS", "LATE", "LATER", "LEAN", "LEANS", "LANE", "LANES", "ELAN", "LEARN", "LEARNS",
  "RENAL", "SNARL", "SNARLS", "REGAL", "LAGER", "LARGE", "GLARE", "GALE", "GALES", "GRAN",
  "GRANS", "RANG", "SANG", "TANG", "TANGS", "ANGST", "DARN", "DARNS", "NERD", "NERDS",
  "PANE", "PANES", "PANT", "PANTS", "PAST", "PASTE", "PATE", "PATES", "PELT", "PELTS",
  "PET", "PETS", "RATE", "SATE", "SEAT", "SEATS", "STAR", "TARE", "TARES", "TARS",
  "TEAR", "TEAS", "TERNS", "RENTS", "LICE", "CEIL", "CEILS", "LENSE", "LEE", "LEES",
  "NILS", "SIC", "NAP", "NAPS", "PAN", "PANS", "SNAP", "SPAN", "TAP", "TAPS",
  "PAT", "PATS", "APT", "PEAT", "PEATS", "TAPE", "TAPES", "TRAP", "TRAPS", "PART",
  "PARTS", "TARP", "TARPS", "RAPT", "PASTEL", "STAPLE", "STAPLER", "PLASTER", "ALTER",
  "ALTERS", "ALERT", "ALERTS", "SALT", "SALTS", "SLAT", "SLATS", "LAST", "LATS", "ALT",
  "ALTS", "SEAL", "SEALS", "LEASE", "EASEL", "LEAST", "SLATE", "STALE", "STEAL", "STEALS",
  "TALE", "TALES", "TEAL", "TEALS", "OWN", "OWNS", "OWNER", "OWNERS", "TOWN", "TOWNS",
  "WONT", "WONK", "KENO", "TOKENS", "WORK", "WORKS", "TREKS", "NEWTS", "WETS", "TOWS",
  "ROWS", "OWES", "ROES", "ROTS", "TOES", "TONS", "TONES", "TONERS", "TORES", "TENS",
  "TENORS", "NETS", "WOKS", "WORTS", "WRENS", "APE", "APER", "APERS", "ARES", "AYE",
  "AYES", "LAPSE", "PALSY", "PARLEYS", "PARSLEY", "PAYERS", "PERT", "PERTS", "PLEA", "PLEAS",
  "PREY", "PREYS", "PYRE", "PYRES", "RELY", "REP", "REPS", "RYE", "RYES", "SAP",
  "SAYER", "SLAY", "SLAYER", "SPLAY", "SPRAY", "SPRY", "YELP", "YELPS", "LYRES", "PALER",
  "PALES", "GOER", "GOERS", "GONER", "GONERS", "GORES", "NOES", "NOSE", "OGRE", "OGRES",
  "SENOR", "SENORS", "SENORA", "SNORE", "ARGONS", "EGOS", "ONAGER", "AND", "ANDS", "DEARS",
  "DREG", "DREGS", "GRADE", "GRADES", "GRAD", "GRADS", "SNARED", "RANGED", "DRAG", "DRAGS",
  "DANG", "DANGS", "GNAR", "GNARS", "RAGED", "RAG", "RAGS", "END", "ENDS", "SEDAN",
  "RAND", "ASTER", "TASER", "RETAG", "STERN", "NEST", "SENT", "SAT", "ATE", "STAG",
  "STAGS", "GETS", "TAGS", "TANS", "ANTS", "GARNETS", "STAGES", "TARN", "TARNS", "GREAT",
  "GREATS", "CENSE", "LIENS", "SNOG", "SAGO",
];

/** Sorted, de-duplicated dictionary used by the game (legacy DICT). */
export const DICT: readonly string[] = Array.from(new Set(DICTIONARY_WORDS)).sort();
const DICT_INDEX = new Set(DICT);

export type FindReason = "short" | "dict" | "used" | "tiles" | "";

export interface FindResult {
  ok: boolean;
  reason: FindReason;
}

/** Legacy mulberry32-style RNG: same seed, same sequence. */
export function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle driven by a supplied RNG (legacy shuffle). */
export function shuffle<T>(values: readonly T[], random: () => number): T[] {
  const result = values.slice();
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

export function shuffleSeeded<T>(values: readonly T[], seed: number): T[] {
  return shuffle(values, rng(seed));
}

/** True when the rack contains every letter of the word (each tile once). */
export function canMake(word: string, letters: string): boolean {
  const bag = new Map<string, number>();
  for (const ch of letters) bag.set(ch, (bag.get(ch) ?? 0) + 1);
  for (const ch of word) {
    const left = bag.get(ch) ?? 0;
    if (left <= 0) return false;
    bag.set(ch, left - 1);
  }
  return true;
}

export function buildableWords(letters: string): string[] {
  return DICT.filter((word) => canMake(word, letters));
}

/** Remaining claimable words, easiest first (shortest, then alphabetical). */
export function remainingWords(letters: string, used: readonly string[]): string[] {
  const claimed = new Set(used);
  return buildableWords(letters)
    .filter((word) => !claimed.has(word))
    .sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
}

/** Legacy validation for a submitted word. */
export function isFind(found: readonly string[], word: string, letters: string): FindResult {
  if (word.length < MIN_LEN) return { ok: false, reason: "short" };
  if (!DICT_INDEX.has(word)) return { ok: false, reason: "dict" };
  if (found.includes(word)) return { ok: false, reason: "used" };
  if (!canMake(word, letters)) return { ok: false, reason: "tiles" };
  return { ok: true, reason: "" };
}

export function wordScore(word: string): number {
  return word.length * 10;
}

export function normalizeWord(value: string, maxLength = 7): string {
  return String(value)
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, Math.max(0, maxLength));
}

export interface GeneratedRack {
  letters: string;
  seedWord: string;
}

/**
 * Random rack generator - guaranteed solvable. Picks a seed, optionally
 * mutates one letter, then verifies the rack allows >= MIN_WORDS words.
 */
export function generateLevel(levelSeed: number): GeneratedRack {
  const random = rng(levelSeed >>> 0);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const base = SEEDS[Math.floor(random() * SEEDS.length)] ?? SEEDS[0] ?? "GARDENS";
    const letters = base.split("");
    if (random() < 0.5) {
      const position = Math.floor(random() * letters.length);
      const common = COMMON[Math.floor(random() * COMMON.length)] ?? "";
      if (common && position >= 0) letters[position] = common;
    }
    const rack = shuffle(letters, random).join("");
    if (buildableWords(rack).length >= MIN_WORDS) return { letters: rack, seedWord: base };
  }
  const base = SEEDS[Math.floor(random() * SEEDS.length)] ?? SEEDS[0] ?? "GARDENS";
  return { letters: shuffle(base.split(""), random).join(""), seedWord: base };
}

/** "G A _ _ _ _" style hint mask. */
export function hintPattern(word: string, reveal: number): string {
  return word
    .split("")
    .map((letter, index) => (index < reveal ? letter : "_"))
    .join(" ");
}
