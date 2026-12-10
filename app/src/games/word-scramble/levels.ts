/*
 * Campaign data for word-scramble. Levels 1-100 are the handcrafted levels
 * ported verbatim from Gaming/word-scramble.js; 101+ is the legacy
 * deterministic endless generator. Level payloads are plain serialisable data.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelProblem, LevelValidator } from "../../engine/levels/types";
import { isAnagram, rng, scrambleWord } from "./logic";

/** Game-specific payload for one Word Scramble level. */
export interface WordScrambleLevel {
  /** Target answer, uppercase A-Z. */
  word: string;
  /** Short clue shown in the hint bar. */
  clue: string;
  /** Scrambled tiles shown to the player (an anagram of `word`). */
  grid: string;
  /** Time limit in milliseconds. */
  timeMs: number;
  /** Wrong submissions allowed; 0 means unlimited (timer only). */
  attempts: number;
  endless?: boolean;
}

/** Handcrafted levels before the endless generator. */
export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/word-scramble.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly WordScrambleLevel[] = [
  { word: "LAMP", clue: "A desk light source", grid: "LPMA", timeMs: 30000, attempts: 6 },
  { word: "STAR", clue: "A bright point in the night sky", grid: "TRAS", timeMs: 30000, attempts: 6 },
  { word: "MOON", clue: "Earth lights it at night", grid: "MONO", timeMs: 30000, attempts: 6 },
  { word: "FROG", clue: "A green jumper near ponds", grid: "ORGF", timeMs: 30000, attempts: 6 },
  { word: "BOOK", clue: "Pages bound to read", grid: "KBOO", timeMs: 28000, attempts: 6 },
  { word: "FISH", clue: "It swims with fins", grid: "SHIF", timeMs: 28000, attempts: 6 },
  { word: "CAKE", clue: "A sweet birthday treat", grid: "EKAC", timeMs: 28000, attempts: 6 },
  { word: "WIND", clue: "Air moving across your face", grid: "NWDI", timeMs: 28000, attempts: 6 },
  { word: "RAIN", clue: "Water falling from clouds", grid: "AINR", timeMs: 28000, attempts: 6 },
  { word: "TREE", clue: "Tall plant with leaves and branches", grid: "REET", timeMs: 28000, attempts: 6 },
  { word: "MILK", clue: "A white drink from cows", grid: "KIML", timeMs: 26000, attempts: 6 },
  { word: "GOLD", clue: "A precious yellow metal", grid: "ODGL", timeMs: 26000, attempts: 6 },
  { word: "LEAF", clue: "A green part of a plant", grid: "LFEA", timeMs: 26000, attempts: 6 },
  { word: "BIRD", clue: "An animal with feathers and wings", grid: "DBIR", timeMs: 26000, attempts: 6 },
  { word: "DOOR", clue: "You open it to enter", grid: "OROD", timeMs: 26000, attempts: 6 },
  { word: "SNOW", clue: "Cold white flakes in winter", grid: "WONS", timeMs: 26000, attempts: 6 },
  { word: "FIRE", clue: "Hot, bright, and burning", grid: "IERF", timeMs: 26000, attempts: 6 },
  { word: "RING", clue: "Jewelry worn on a finger", grid: "GRNI", timeMs: 26000, attempts: 6 },
  { word: "SHIP", clue: "A large vessel on water", grid: "PSHI", timeMs: 26000, attempts: 6 },
  { word: "BALL", clue: "A round object used in games", grid: "ALLB", timeMs: 26000, attempts: 5 },
  { word: "BREAD", clue: "Baked food made from flour", grid: "ERADB", timeMs: 25000, attempts: 5 },
  { word: "CHAIR", clue: "A seat for one person", grid: "HIRCA", timeMs: 25000, attempts: 5 },
  { word: "CLOUD", clue: "White shape floating in the sky", grid: "DOCUL", timeMs: 25000, attempts: 5 },
  { word: "DREAM", clue: "Images you see while sleeping", grid: "RMEDA", timeMs: 25000, attempts: 5 },
  { word: "FRUIT", clue: "Sweet food that grows on plants", grid: "FURTI", timeMs: 25000, attempts: 5 },
  { word: "GRAPE", clue: "Small fruit grown in bunches", grid: "REPAG", timeMs: 25000, attempts: 5 },
  { word: "HEART", clue: "It pumps blood through your body", grid: "AERHT", timeMs: 25000, attempts: 5 },
  { word: "HOUSE", clue: "A building where people live", grid: "ESHUO", timeMs: 25000, attempts: 5 },
  { word: "JUICE", clue: "A drink squeezed from fruit", grid: "EIJUC", timeMs: 25000, attempts: 5 },
  { word: "LIGHT", clue: "What makes things visible", grid: "LHIGT", timeMs: 25000, attempts: 5 },
  { word: "MUSIC", clue: "Organized sound you listen to", grid: "CUMIS", timeMs: 24000, attempts: 5 },
  { word: "OCEAN", clue: "A vast body of salt water", grid: "NCOAE", timeMs: 24000, attempts: 5 },
  { word: "PIANO", clue: "A keyboard musical instrument", grid: "PAONI", timeMs: 24000, attempts: 5 },
  { word: "QUEEN", clue: "A female royal ruler", grid: "NUQEE", timeMs: 24000, attempts: 5 },
  { word: "RIVER", clue: "Water flowing to the sea", grid: "EVIRR", timeMs: 24000, attempts: 5 },
  { word: "SMILE", clue: "A happy facial expression", grid: "MIELS", timeMs: 24000, attempts: 5 },
  { word: "STONE", clue: "A small piece of rock", grid: "OTNES", timeMs: 24000, attempts: 5 },
  { word: "TIGER", clue: "A large striped wild cat", grid: "IRTEG", timeMs: 24000, attempts: 5 },
  { word: "WATER", clue: "Clear liquid essential for life", grid: "TWRAE", timeMs: 24000, attempts: 5 },
  { word: "ZEBRA", clue: "A striped African animal", grid: "ZEBAR", timeMs: 24000, attempts: 5 },
  { word: "APPLE", clue: "A round fruit, red or green", grid: "EPPAL", timeMs: 23000, attempts: 5 },
  { word: "BEACH", clue: "Sandy edge by the sea", grid: "ECBAH", timeMs: 23000, attempts: 5 },
  { word: "CLOCK", clue: "It tells you the time", grid: "CLCOK", timeMs: 23000, attempts: 5 },
  { word: "DANCE", clue: "Moving rhythmically to music", grid: "EDACN", timeMs: 23000, attempts: 5 },
  { word: "EAGLE", clue: "A large powerful bird of prey", grid: "EELGA", timeMs: 23000, attempts: 5 },
  { word: "FLAME", clue: "The visible part of fire", grid: "EAMFL", timeMs: 23000, attempts: 5 },
  { word: "GHOST", clue: "A spirit in spooky stories", grid: "GTHSO", timeMs: 23000, attempts: 5 },
  { word: "HORSE", clue: "A large animal people ride", grid: "RHOSE", timeMs: 23000, attempts: 5 },
  { word: "LEMON", clue: "A sour yellow citrus fruit", grid: "OLEMN", timeMs: 23000, attempts: 5 },
  { word: "MAGIC", clue: "Mysterious supernatural power", grid: "MCAGI", timeMs: 23000, attempts: 5 },
  { word: "NIGHT", clue: "The dark part of the day", grid: "HNITG", timeMs: 22000, attempts: 5 },
  { word: "PANDA", clue: "A black and white bear", grid: "PDNAA", timeMs: 22000, attempts: 5 },
  { word: "ROBOT", clue: "A machine that can act automatically", grid: "ROOTB", timeMs: 22000, attempts: 5 },
  { word: "SHARK", clue: "A sharp-toothed ocean predator", grid: "SKAHR", timeMs: 22000, attempts: 5 },
  { word: "TRAIN", clue: "Vehicles linked on railway tracks", grid: "ATNRI", timeMs: 22000, attempts: 5 },
  { word: "WHALE", clue: "A huge marine mammal", grid: "AWLHE", timeMs: 22000, attempts: 5 },
  { word: "BRAIN", clue: "The organ you think with", grid: "IRBAN", timeMs: 22000, attempts: 5 },
  { word: "CROWN", clue: "A royal headpiece", grid: "ROWCN", timeMs: 22000, attempts: 5 },
  { word: "DRUMS", clue: "Percussion instruments you hit", grid: "DMSUR", timeMs: 22000, attempts: 5 },
  { word: "FROST", clue: "Thin ice on a cold morning", grid: "TOFRS", timeMs: 22000, attempts: 5 },
  { word: "GARDEN", clue: "Where flowers and plants grow", grid: "EGANRD", timeMs: 21000, attempts: 4 },
  { word: "ISLAND", clue: "Land surrounded by water", grid: "LDNIAS", timeMs: 21000, attempts: 4 },
  { word: "JUNGLE", clue: "Dense tropical forest", grid: "GJEULN", timeMs: 21000, attempts: 4 },
  { word: "CASTLE", clue: "A fortified royal building", grid: "SACTEL", timeMs: 21000, attempts: 4 },
  { word: "DRAGON", clue: "A mythical fire-breathing creature", grid: "ADGONR", timeMs: 21000, attempts: 4 },
  { word: "FOREST", clue: "A large area full of trees", grid: "OSREFT", timeMs: 21000, attempts: 4 },
  { word: "MARKET", clue: "A place where goods are sold", grid: "MEKRTA", timeMs: 21000, attempts: 4 },
  { word: "ORANGE", clue: "A citrus fruit and a color", grid: "NGROEA", timeMs: 21000, attempts: 4 },
  { word: "PLANET", clue: "A world orbiting a star", grid: "ETPALN", timeMs: 21000, attempts: 4 },
  { word: "ROCKET", clue: "A vehicle that flies into space", grid: "ERCOKT", timeMs: 21000, attempts: 4 },
  { word: "SILVER", clue: "A shiny grey precious metal", grid: "RSVLEI", timeMs: 20000, attempts: 4 },
  { word: "SUNSET", clue: "When the sun goes below the horizon", grid: "NUSTES", timeMs: 20000, attempts: 4 },
  { word: "TURTLE", clue: "A reptile with a hard shell", grid: "LTRETU", timeMs: 20000, attempts: 4 },
  { word: "WINDOW", clue: "An opening in a wall for light", grid: "NWODWI", timeMs: 20000, attempts: 4 },
  { word: "YELLOW", clue: "The color of lemons and sun", grid: "EWYLOL", timeMs: 20000, attempts: 4 },
  { word: "BRIDGE", clue: "A structure crossing over water", grid: "IREBGD", timeMs: 20000, attempts: 4 },
  { word: "CAMERA", clue: "A device for taking photos", grid: "CEMARA", timeMs: 20000, attempts: 4 },
  { word: "DESERT", clue: "A dry, sandy barren land", grid: "SREDTE", timeMs: 20000, attempts: 4 },
  { word: "ENERGY", clue: "Power needed to do work", grid: "NEGYRE", timeMs: 20000, attempts: 4 },
  { word: "FLOWER", clue: "A colorful blooming plant part", grid: "FOWLRE", timeMs: 20000, attempts: 4 },
  { word: "GUITAR", clue: "A six-string musical instrument", grid: "RAIGUT", timeMs: 19000, attempts: 4 },
  { word: "HELMET", clue: "Protective headgear", grid: "LHMETE", timeMs: 19000, attempts: 4 },
  { word: "INSECT", clue: "A small creature with six legs", grid: "ETCSNI", timeMs: 19000, attempts: 4 },
  { word: "JACKET", clue: "A short coat worn on top", grid: "CTKAJE", timeMs: 19000, attempts: 4 },
  { word: "KITTEN", clue: "A young cat", grid: "ITETKN", timeMs: 19000, attempts: 4 },
  { word: "LIZARD", clue: "A small scaly reptile", grid: "ADIRZL", timeMs: 19000, attempts: 4 },
  { word: "MONKEY", clue: "A playful tree-climbing primate", grid: "NMYKEO", timeMs: 19000, attempts: 4 },
  { word: "NAPKIN", clue: "Cloth or paper for wiping", grid: "NNIPAK", timeMs: 19000, attempts: 4 },
  { word: "PENCIL", clue: "A tool for writing or drawing", grid: "LCNPEI", timeMs: 19000, attempts: 4 },
  { word: "RABBIT", clue: "A long-eared hopping animal", grid: "ABIBTR", timeMs: 19000, attempts: 4 },
  { word: "ANCHOR", clue: "It holds a ship in place", grid: "CAORHN", timeMs: 18000, attempts: 4 },
  { word: "BASKET", clue: "A woven container", grid: "BEATKS", timeMs: 18000, attempts: 4 },
  { word: "CANDLE", clue: "Wax with a wick that burns", grid: "DNCELA", timeMs: 18000, attempts: 4 },
  { word: "DOLPHIN", clue: "A smart, playful sea mammal", grid: "HPNLOID", timeMs: 18000, attempts: 4 },
  { word: "EMERALD", clue: "A precious green gemstone", grid: "DAERLEM", timeMs: 18000, attempts: 4 },
  { word: "FEATHER", clue: "A light covering on birds", grid: "ARFHEET", timeMs: 18000, attempts: 4 },
  { word: "GLACIER", clue: "A slow-moving river of ice", grid: "ARGLCEI", timeMs: 18000, attempts: 4 },
  { word: "HARVEST", clue: "Gathering crops from fields", grid: "ESVHRTA", timeMs: 18000, attempts: 4 },
  { word: "KINGDOM", clue: "A realm ruled by a king", grid: "GOKDMIN", timeMs: 18000, attempts: 4 },
  { word: "LANTERN", clue: "A portable light holder", grid: "ELNNATR", timeMs: 18000, attempts: 4 },
];

/* Ported verbatim from Gaming/word-scramble.js (endless word bank). */
const ENDLESS_BANK: readonly (readonly [string, string])[] = [
  ["BALLOON", "A rubber bag filled with air"],
  ["CAPTAIN", "Leader of a ship or team"],
  ["COMPASS", "Tool that points north"],
  ["CRYSTAL", "Clear, shiny mineral"],
  ["DIAMOND", "The hardest gemstone"],
  ["DOLPHIN", "A smart, playful sea mammal"],
  ["ECLIPSE", "When one celestial body blocks another"],
  ["FACTORY", "A building where goods are made"],
  ["FANTASY", "Imaginative fiction"],
  ["GARMENT", "An item of clothing"],
  ["HARMONY", "Pleasant combination of sounds"],
  ["JOURNEY", "A long trip"],
  ["KITCHEN", "Room where food is prepared"],
  ["LEATHER", "Material made from animal hide"],
  ["LIBRARY", "A place full of books"],
  ["MACHINE", "A device that does work"],
  ["MYSTERY", "Something unexplained"],
  ["NEPTUNE", "A distant blue planet"],
  ["OCTOPUS", "Sea creature with eight arms"],
  ["PACKAGE", "A wrapped parcel"],
  ["PANTHER", "A sleek big cat"],
  ["PIRATE", "A sea robber"],
  ["QUARTZ", "A common hard crystal"],
  ["RAINBOW", "Colorful arc in the sky"],
  ["SAILOR", "Person who works on a ship"],
  ["THUNDER", "Loud sound after lightning"],
  ["TORNADO", "A spinning destructive wind"],
  ["TRAFFIC", "Vehicles moving on roads"],
  ["UMBRELLA", "Keeps you dry in rain"],
  ["VILLAGE", "A small rural community"],
  ["VOLCANO", "Mountain that can erupt"],
  ["WEATHER", "Rain, sun, wind conditions"],
  ["WHISPER", "Speaking very quietly"],
  ["ZOOLOGY", "The study of animals"],
  ["ANCHOVY", "A small salty fish"],
  ["BLANKET", "A warm bed covering"],
  ["CABINET", "Storage furniture with doors"],
  ["DOLPHIN", "Intelligent ocean mammal"],
  ["ENVELOP", "To wrap around completely"],
  ["FORTUNE", "Luck or great wealth"],
];

/** Longest word the board has to fit (tile pools are sized from this). */
export const MAX_WORD_LENGTH = Math.max(
  1,
  ...LEGACY_LEVELS.map((level) => level.word.length),
  ...ENDLESS_BANK.map((entry) => entry[0].length),
);

/**
 * Legacy endless level (101+): the tier tightens the clock and, after 30
 * endless levels, drops one attempt. Word and scramble come from seeded RNG.
 */
export function generateEndlessLevel(levelNumber: number): WordScrambleLevel {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNumber));
  const tier = num - CAMPAIGN_LEVELS;
  const random = rng((num * 2654435761) ^ 0x9e3779b9);
  const bank = ENDLESS_BANK.filter((entry) => entry[0].length >= 6);
  const pick =
    bank[Math.floor(random() * bank.length)] ??
    bank[0] ?? ["BALLOON", "A rubber bag filled with air"];
  const word = pick[0];
  const clue = pick[1];
  const timeMs = Math.max(14000, 20000 - Math.min(4000, tier * 40));
  const attempts = tier < 30 ? 4 : 3;
  const grid = scrambleWord(word, rng(num * 1103515245 + 12345));
  return { word, clue, grid, timeMs, attempts, endless: true };
}

/** 1 (easy, long clock) to 10 (short clock, more attempts spent, longer word). */
function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  if (!level) return 1;
  const timePressure = Math.round((30_000 - level.timeMs) / 2_000);
  const lengthPressure = Math.max(0, level.word.length - 4);
  const attemptPressure = Math.max(0, 6 - level.attempts);
  return Math.max(1, Math.min(10, 1 + timePressure + lengthPressure + attemptPressure));
}

/** Structural + solvability checks shared by the campaign test harness. */
export const wordScrambleValidator: LevelValidator<WordScrambleLevel> = {
  validate(level) {
    const { word, clue, grid, timeMs, attempts } = level.data;
    const problems: LevelProblem[] = [];
    if (!/^[A-Z]{3,12}$/.test(word)) {
      problems.push({
        severity: "error",
        code: "word-scramble/word",
        message: `Word "${word}" must be 3-12 uppercase letters.`,
      });
    }
    if (!/^[A-Z]{3,12}$/.test(grid)) {
      problems.push({
        severity: "error",
        code: "word-scramble/grid",
        message: `Grid "${grid}" must be 3-12 uppercase letters.`,
      });
    } else if (!isAnagram(word, grid)) {
      problems.push({
        severity: "error",
        code: "word-scramble/anagram",
        message: `Grid "${grid}" is not an anagram of "${word}".`,
      });
    }
    if (!clue.trim()) {
      problems.push({ severity: "error", code: "word-scramble/clue", message: "Clue must not be empty." });
    }
    if (!Number.isFinite(timeMs) || timeMs < 5_000) {
      problems.push({
        severity: "error",
        code: "word-scramble/time",
        message: `Time ${timeMs}ms is below the 5s floor.`,
      });
    }
    if (!Number.isInteger(attempts) || attempts < 0 || attempts > 20) {
      problems.push({
        severity: "error",
        code: "word-scramble/attempts",
        message: `Attempts ${attempts} must be an integer between 0 (unlimited) and 20.`,
      });
    }
    return problems;
  },
  // The grid is an anagram of the answer, so the level always has a solution.
  isSolvable: (level) => isAnagram(level.data.word, level.data.grid),
};

export const wordScrambleCampaign: LevelCampaign<WordScrambleLevel> = {
  gameId: "word-scramble",
  levels: staticLevels("word-scramble", LEGACY_LEVELS.map((level) => ({ ...level })), {
    difficulty: difficultyFor,
  }),
  generate(index) {
    return {
      id: `word-scramble-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): WordScrambleLevel {
  return getLevel(wordScrambleCampaign, index).data;
}

/** Compact HUD label: "12/100" for the campaign, "Endless 5" past level 100. */
export function levelLabel(index: number): string {
  const num = Math.max(1, Math.floor(index));
  return num > CAMPAIGN_LEVELS ? `Endless ${num - CAMPAIGN_LEVELS}` : `${num}/${CAMPAIGN_LEVELS}`;
}
