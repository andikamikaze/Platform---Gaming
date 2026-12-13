/*
 * Word Guess campaign: the 100 handcrafted levels from Gaming/word-guess.js
 * followed by its deterministic endless generator for level 101+.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope, LevelProblem, LevelValidator } from "../../engine/levels/types";
import { LIVES, createRng, isSolvable, shuffle, tierOf, type WordRecord } from "./logic";

/** Everything a Word Guess level needs to be replayed deterministically. */
export interface WordGuessLevelData {
  word: string;
  hint: string;
  category: string;
  attempts: number;
  endless?: boolean;
}

/** The 100 handcrafted words from the legacy campaign, in order. */
const LEGACY_LEVELS: readonly WordRecord[] = [
  { word: "MOON", hint: "Earth's night light", category: "space" },
  { word: "STAR", hint: "It twinkles at night", category: "space" },
  { word: "BOOK", hint: "Pages to read", category: "object" },
  { word: "CAKE", hint: "Birthday dessert", category: "food" },
  { word: "RAIN", hint: "Water from clouds", category: "weather" },
  { word: "TREE", hint: "Tall wooden plant", category: "nature" },
  { word: "SHIP", hint: "Ocean vessel", category: "travel" },
  { word: "LION", hint: "King of the jungle", category: "animal" },
  { word: "GOLD", hint: "Yellow precious metal", category: "material" },
  { word: "MILK", hint: "White dairy drink", category: "food" },
  { word: "DOOR", hint: "Room entrance", category: "object" },
  { word: "RING", hint: "Finger jewelry", category: "object" },
  { word: "SNOW", hint: "White winter fall", category: "weather" },
  { word: "LEAF", hint: "It falls in autumn", category: "nature" },
  { word: "LAMP", hint: "Desk light", category: "object" },
  { word: "KITE", hint: "Flies on a string", category: "object" },
  { word: "DRUM", hint: "Hit it with sticks", category: "music" },
  { word: "FROG", hint: "Pond jumper", category: "animal" },
  { word: "BEAR", hint: "Honey-loving mammal", category: "animal" },
  { word: "WOLF", hint: "Pack hunter that howls", category: "animal" },
  { word: "APPLE", hint: "Red or green fruit", category: "food" },
  { word: "HOUSE", hint: "Place to live", category: "place" },
  { word: "RIVER", hint: "Flowing water", category: "nature" },
  { word: "BREAD", hint: "Baked loaf", category: "food" },
  { word: "CHAIR", hint: "Seat with a back", category: "object" },
  { word: "STORM", hint: "Wild weather", category: "weather" },
  { word: "PIANO", hint: "Keyboard instrument", category: "music" },
  { word: "BEACH", hint: "Sandy shore", category: "place" },
  { word: "TRAIN", hint: "Rail cars", category: "travel" },
  { word: "TIGER", hint: "Striped big cat", category: "animal" },
  { word: "CLOUD", hint: "Sky cotton", category: "weather" },
  { word: "STONE", hint: "Small rock", category: "nature" },
  { word: "LIGHT", hint: "It ends the dark", category: "nature" },
  { word: "DREAM", hint: "Sleep movie", category: "mind" },
  { word: "EARTH", hint: "Our planet", category: "space" },
  { word: "HONEY", hint: "Bee-made sweet", category: "food" },
  { word: "OCEAN", hint: "Vast salt water", category: "nature" },
  { word: "PEARL", hint: "Gem from an oyster", category: "material" },
  { word: "ROBIN", hint: "Red-breasted bird", category: "animal" },
  { word: "TULIP", hint: "Cup-shaped flower", category: "nature" },
  { word: "ZEBRA", hint: "Striped horse cousin", category: "animal" },
  { word: "HEART", hint: "It beats in your chest", category: "body" },
  { word: "CLOCK", hint: "It tells the time", category: "object" },
  { word: "SMILE", hint: "Happy face expression", category: "mind" },
  { word: "GRAPE", hint: "Small purple fruit", category: "food" },
  { word: "BRUSH", hint: "Painting tool", category: "object" },
  { word: "FLAME", hint: "Fire tongue", category: "nature" },
  { word: "SHELL", hint: "Beach treasure casing", category: "nature" },
  { word: "CROWN", hint: "Royal headwear", category: "object" },
  { word: "SWORD", hint: "Knight's blade", category: "object" },
  { word: "PLANET", hint: "It orbits a star", category: "space" },
  { word: "GUITAR", hint: "Six-string instrument", category: "music" },
  { word: "CASTLE", hint: "Fortified royal home", category: "place" },
  { word: "ROCKET", hint: "It blasts into space", category: "space" },
  { word: "SILVER", hint: "Grey precious metal", category: "material" },
  { word: "WINTER", hint: "Coldest season", category: "weather" },
  { word: "BRIDGE", hint: "It crosses a river", category: "place" },
  { word: "PUZZLE", hint: "Problem made for fun", category: "game" },
  { word: "GALAXY", hint: "Island of stars", category: "space" },
  { word: "ENGINE", hint: "Motor of a machine", category: "machine" },
  { word: "FLOWER", hint: "Blooming plant part", category: "nature" },
  { word: "SHADOW", hint: "It follows you in sunlight", category: "nature" },
  { word: "ORANGE", hint: "Citrus fruit and a color", category: "food" },
  { word: "MARKET", hint: "Place to buy goods", category: "place" },
  { word: "LADDER", hint: "Climbing rungs", category: "object" },
  { word: "CANDLE", hint: "Wax light source", category: "object" },
  { word: "PIRATE", hint: "Sails and plunders", category: "person" },
  { word: "MEADOW", hint: "Grassy open field", category: "nature" },
  { word: "BASKET", hint: "Woven carrier", category: "object" },
  { word: "TUNNEL", hint: "Passage under ground", category: "place" },
  { word: "FROZEN", hint: "Turned to ice", category: "weather" },
  { word: "SPIDER", hint: "Eight-legged spinner", category: "animal" },
  { word: "VELVET", hint: "Soft plush fabric", category: "material" },
  { word: "ANCHOR", hint: "It holds a ship", category: "object" },
  { word: "DOMINO", hint: "Falling tile game", category: "game" },
  { word: "MOSAIC", hint: "Picture made of tiles", category: "art" },
  { word: "MAGNET", hint: "It attracts iron", category: "object" },
  { word: "GARDEN", hint: "Where plants are grown", category: "place" },
  { word: "POCKET", hint: "Small sewn pouch", category: "object" },
  { word: "WALLET", hint: "Money holder", category: "object" },
  { word: "JUNGLE", hint: "Dense wild forest", category: "nature" },
  { word: "ISLAND", hint: "Land ringed by water", category: "place" },
  { word: "SUNSET", hint: "Evening sky show", category: "weather" },
  { word: "HARVEST", hint: "Gathering the crops", category: "farm" },
  { word: "DOLPHIN", hint: "Clever ocean mammal", category: "animal" },
  { word: "THUNDER", hint: "Sound after lightning", category: "weather" },
  { word: "COMPASS", hint: "It points north", category: "object" },
  { word: "FEATHER", hint: "Light bird covering", category: "animal" },
  { word: "LIBRARY", hint: "Home of books", category: "place" },
  { word: "JOURNEY", hint: "A long trip", category: "travel" },
  { word: "PYRAMID", hint: "Pharaoh's tomb", category: "place" },
  { word: "VOLCANO", hint: "Mountain that erupts", category: "nature" },
  { word: "CRYSTAL", hint: "Clear shining mineral", category: "material" },
  { word: "LANTERN", hint: "Portable lamp", category: "object" },
  { word: "ORCHARD", hint: "Fruit-tree farm", category: "farm" },
  { word: "WHISTLE", hint: "Shrill pipe sound", category: "music" },
  { word: "BLANKET", hint: "Warm bed cover", category: "object" },
  { word: "DIAMOND", hint: "Hardest gem", category: "material" },
  { word: "GLACIER", hint: "Slow river of ice", category: "nature" },
  { word: "RAINBOW", hint: "Arc of colors", category: "weather" },
];

/** Extra dictionary entries used by the endless generator. */
const EXTRA_BANK: readonly WordRecord[] = [
  { word: "HORIZON", hint: "Where sky meets land", category: "nature" },
  { word: "KINGDOM", hint: "A king's realm", category: "place" },
  { word: "OCTOPUS", hint: "Eight-armed swimmer", category: "animal" },
  { word: "PENGUIN", hint: "Tuxedo bird that swims", category: "animal" },
  { word: "SUNRISE", hint: "Morning sky show", category: "weather" },
  { word: "TREASURE", hint: "Hidden riches", category: "object" },
  { word: "UNIVERSE", hint: "All of space", category: "space" },
  { word: "MOUNTAIN", hint: "Very tall land", category: "nature" },
  { word: "ELEPHANT", hint: "Trunk and tusks", category: "animal" },
  { word: "SANDWICH", hint: "Filling between bread", category: "food" },
  { word: "COMPUTER", hint: "Thinking machine", category: "machine" },
  { word: "DINOSAUR", hint: "Ancient giant reptile", category: "animal" },
  { word: "FESTIVAL", hint: "Big celebration", category: "event" },
  { word: "HOSPITAL", hint: "Place of healing", category: "place" },
  { word: "KANGAROO", hint: "Pouch jumper", category: "animal" },
  { word: "MIDNIGHT", hint: "Twelve at night", category: "time" },
  { word: "LANGUAGE", hint: "Words we speak", category: "mind" },
];

/** Full dictionary: campaign words plus extras, deduplicated and length-checked. */
export const WORD_BANK: readonly WordRecord[] = [...LEGACY_LEVELS, ...EXTRA_BANK].filter(
  (record, position, all) =>
    /^[A-Z]{4,8}$/.test(record.word) &&
    record.hint.length > 0 &&
    record.category.length > 0 &&
    all.findIndex((other) => other.word === record.word) === position,
);

/** Number of handcrafted levels before the endless generator. */
export const CAMPAIGN_LEVELS = LEGACY_LEVELS.length;

function difficultyOf(index: number, word: string): number {
  const base = word.length <= 4 ? 2 : word.length === 5 ? 3 : word.length === 6 ? 5 : word.length === 7 ? 7 : 9;
  const ramp = Math.min(2, Math.floor((index - 1) / 40));
  return Math.min(10, base + ramp);
}

const LEVEL_DATA: readonly WordGuessLevelData[] = LEGACY_LEVELS.map((record) => ({
  word: record.word,
  hint: record.hint,
  category: record.category,
  attempts: LIVES,
}));

/** Legacy endless generator, kept deterministic by seeding from the index. */
function generateEndlessLevel(index: number): LevelEnvelope<WordGuessLevelData> {
  const random = createRng((index * 1103515245 + 12345) >>> 0);
  const tier = index % 9 === 0 ? 3 : index % 4 === 0 ? 2 : index % 3 === 0 ? 2 : 1;
  const pool = shuffle(
    WORD_BANK.filter((record) => tierOf(record.word) === tier && isSolvable(record.word, WORD_BANK, LIVES)),
    random,
  );
  const pick = pool[(index - CAMPAIGN_LEVELS - 1) % Math.max(1, pool.length)] ?? WORD_BANK[index % WORD_BANK.length];
  if (!pick) throw new Error("word-guess: word bank is empty");
  return {
    id: `word-guess-${index}`,
    index,
    difficulty: difficultyOf(index, pick.word),
    data: {
      word: pick.word,
      hint: pick.hint,
      category: pick.category,
      attempts: LIVES,
      endless: true,
    },
  };
}

export const wordGuessCampaign: LevelCampaign<WordGuessLevelData> = {
  gameId: "word-guess",
  levels: staticLevels("word-guess", LEVEL_DATA, {
    difficulty: (index) => {
      const record = LEGACY_LEVELS[index - 1];
      return record ? difficultyOf(index, record.word) : undefined;
    },
  }),
  generate: generateEndlessLevel,
};

/** Level 1-100 from the static campaign, 101+ from the generator. */
export function getWordGuessLevel(index: number): LevelEnvelope<WordGuessLevelData> {
  return getLevel(wordGuessCampaign, index);
}

export const wordGuessValidator: LevelValidator<WordGuessLevelData> = {
  validate(level) {
    const problems: LevelProblem[] = [];
    const { word, hint, category, attempts } = level.data;
    if (!/^[A-Z]{4,8}$/.test(word)) {
      problems.push({
        severity: "error",
        code: "word-guess/word",
        message: `Word "${word}" must be 4-8 uppercase letters.`,
      });
    }
    if (!WORD_BANK.some((record) => record.word === word)) {
      problems.push({
        severity: "error",
        code: "word-guess/bank",
        message: `Word "${word}" is missing from the dictionary.`,
      });
    }
    if (!hint.trim()) {
      problems.push({ severity: "error", code: "word-guess/hint", message: "Hint must not be empty." });
    }
    if (!category.trim()) {
      problems.push({ severity: "error", code: "word-guess/category", message: "Category must not be empty." });
    }
    if (!Number.isInteger(attempts) || attempts < 1 || attempts > LIVES) {
      problems.push({
        severity: "error",
        code: "word-guess/attempts",
        message: `Attempts must be an integer between 1 and ${LIVES}.`,
      });
    }
    return problems;
  },
  isSolvable: (level) => isSolvable(level.data.word, WORD_BANK, level.data.attempts),
};
