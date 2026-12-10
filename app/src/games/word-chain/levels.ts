/*
 * Campaign data for word-chain. Levels 1-100 are the handcrafted levels ported
 * verbatim from Gaming/word-chain.js; 101+ is the legacy deterministic endless
 * generator. Level payloads are plain serialisable data.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { DICTIONARY, canFinish } from "./logic";

export interface WordChainLevel {
  /** First word of the chain. */
  start: string;
  theme: string;
  /** Chain length (words including the start) needed to clear the level. */
  chainTarget: number;
  /** Time allowed per word, in milliseconds. */
  turnMs: number;
  /** Legacy skips for this level. */
  skips: number;
}

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/word-chain.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly WordChainLevel[] = [
  { start: "APPLE", theme: "Fruit Start", chainTarget: 8, turnMs: 20000, skips: 2 }, // 1
  { start: "TIGER", theme: "Wild Cat", chainTarget: 8, turnMs: 20000, skips: 2 }, // 2
  { start: "MUSIC", theme: "Sound Wave", chainTarget: 8, turnMs: 20000, skips: 2 }, // 3
  { start: "BREAD", theme: "Bakery", chainTarget: 8, turnMs: 20000, skips: 2 }, // 4
  { start: "LEMON", theme: "Citrus", chainTarget: 8, turnMs: 20000, skips: 2 }, // 5
  { start: "OCEAN", theme: "Deep Blue", chainTarget: 8, turnMs: 20000, skips: 2 }, // 6
  { start: "SUGAR", theme: "Sweet", chainTarget: 8, turnMs: 20000, skips: 2 }, // 7
  { start: "NIGHT", theme: "After Dark", chainTarget: 8, turnMs: 20000, skips: 2 }, // 8
  { start: "ABLE", theme: "Ready", chainTarget: 8, turnMs: 20000, skips: 2 }, // 9
  { start: "HOUSE", theme: "Home", chainTarget: 8, turnMs: 20000, skips: 2 }, // 10
  { start: "CLOUD", theme: "Sky High", chainTarget: 8, turnMs: 19000, skips: 2 }, // 11
  { start: "PIANO", theme: "Keys", chainTarget: 8, turnMs: 19000, skips: 2 }, // 12
  { start: "ACORN", theme: "Oak Nut", chainTarget: 8, turnMs: 19000, skips: 2 }, // 13
  { start: "LIGHT", theme: "Bright", chainTarget: 8, turnMs: 19000, skips: 2 }, // 14
  { start: "ACTOR", theme: "Stage Star", chainTarget: 8, turnMs: 19000, skips: 2 }, // 15
  { start: "ADAPT", theme: "Change", chainTarget: 8, turnMs: 19000, skips: 2 }, // 16
  { start: "AFTER", theme: "Later", chainTarget: 8, turnMs: 19000, skips: 2 }, // 17
  { start: "AGENT", theme: "Spy", chainTarget: 8, turnMs: 19000, skips: 2 }, // 18
  { start: "FLAME", theme: "Fire", chainTarget: 8, turnMs: 19000, skips: 2 }, // 19
  { start: "BRAVE", theme: "Courage", chainTarget: 8, turnMs: 19000, skips: 2 }, // 20
  { start: "ANGEL", theme: "Heaven", chainTarget: 8, turnMs: 18000, skips: 2 }, // 21
  { start: "FROST", theme: "Cold", chainTarget: 8, turnMs: 18000, skips: 2 }, // 22
  { start: "CORAL", theme: "Reef", chainTarget: 8, turnMs: 18000, skips: 2 }, // 23
  { start: "ANKLE", theme: "Joint", chainTarget: 8, turnMs: 18000, skips: 2 }, // 24
  { start: "TRAIL", theme: "Path", chainTarget: 8, turnMs: 18000, skips: 2 }, // 25
  { start: "SPARK", theme: "Ignite", chainTarget: 8, turnMs: 18000, skips: 2 }, // 26
  { start: "APRON", theme: "Kitchen", chainTarget: 8, turnMs: 18000, skips: 2 }, // 27
  { start: "PEARL", theme: "Treasure", chainTarget: 8, turnMs: 18000, skips: 2 }, // 28
  { start: "ARENA", theme: "Stadium", chainTarget: 8, turnMs: 18000, skips: 2 }, // 29
  { start: "CRANE", theme: "Lift", chainTarget: 8, turnMs: 18000, skips: 2 }, // 30
  { start: "SWORD", theme: "Blade", chainTarget: 8, turnMs: 17000, skips: 2 }, // 31
  { start: "MAPLE", theme: "Forest", chainTarget: 8, turnMs: 17000, skips: 2 }, // 32
  { start: "ROBIN", theme: "Bird", chainTarget: 8, turnMs: 17000, skips: 2 }, // 33
  { start: "ARGUE", theme: "Debate", chainTarget: 8, turnMs: 17000, skips: 2 }, // 34
  { start: "ARISE", theme: "Wake Up", chainTarget: 8, turnMs: 17000, skips: 2 }, // 35
  { start: "ARMOR", theme: "Shield", chainTarget: 8, turnMs: 17000, skips: 2 }, // 36
  { start: "AROMA", theme: "Scent", chainTarget: 8, turnMs: 17000, skips: 2 }, // 37
  { start: "QUEST", theme: "Adventure", chainTarget: 8, turnMs: 17000, skips: 2 }, // 38
  { start: "FAIRY", theme: "Magic", chainTarget: 8, turnMs: 17000, skips: 2 }, // 39
  { start: "SHINE", theme: "Glow", chainTarget: 8, turnMs: 17000, skips: 2 }, // 40
  { start: "ARRAY", theme: "Order", chainTarget: 8, turnMs: 16000, skips: 2 }, // 41
  { start: "OLIVE", theme: "Grove", chainTarget: 8, turnMs: 16000, skips: 2 }, // 42
  { start: "NOBLE", theme: "Honor", chainTarget: 8, turnMs: 16000, skips: 2 }, // 43
  { start: "SPICE", theme: "Flavor", chainTarget: 8, turnMs: 16000, skips: 2 }, // 44
  { start: "ROBOT", theme: "Machine", chainTarget: 8, turnMs: 16000, skips: 2 }, // 45
  { start: "GRAPE", theme: "Vine", chainTarget: 8, turnMs: 16000, skips: 2 }, // 46
  { start: "ARROW", theme: "Aim", chainTarget: 8, turnMs: 16000, skips: 2 }, // 47
  { start: "ATLAS", theme: "World Map", chainTarget: 8, turnMs: 16000, skips: 2 }, // 48
  { start: "RANCH", theme: "Country", chainTarget: 8, turnMs: 16000, skips: 2 }, // 49
  { start: "CHESS", theme: "Strategy", chainTarget: 8, turnMs: 16000, skips: 2 }, // 50
  { start: "AUDIO", theme: "Sound", chainTarget: 9, turnMs: 16000, skips: 1 }, // 51
  { start: "BEACH", theme: "Coast", chainTarget: 9, turnMs: 16000, skips: 1 }, // 52
  { start: "AVOID", theme: "Dodge", chainTarget: 9, turnMs: 16000, skips: 1 }, // 53
  { start: "DANCE", theme: "Rhythm", chainTarget: 9, turnMs: 16000, skips: 1 }, // 54
  { start: "EAGLE", theme: "Soar", chainTarget: 9, turnMs: 16000, skips: 1 }, // 55
  { start: "FERRY", theme: "Crossing", chainTarget: 9, turnMs: 16000, skips: 1 }, // 56
  { start: "GIANT", theme: "Huge", chainTarget: 9, turnMs: 16000, skips: 1 }, // 57
  { start: "AWAKE", theme: "Alert", chainTarget: 9, turnMs: 16000, skips: 1 }, // 58
  { start: "IVORY", theme: "Rare", chainTarget: 9, turnMs: 16000, skips: 1 }, // 59
  { start: "JEWEL", theme: "Gem", chainTarget: 9, turnMs: 16000, skips: 1 }, // 60
  { start: "KNIFE", theme: "Sharp", chainTarget: 9, turnMs: 15000, skips: 1 }, // 61
  { start: "LODGE", theme: "Cabin", chainTarget: 9, turnMs: 15000, skips: 1 }, // 62
  { start: "MANGO", theme: "Tropical", chainTarget: 9, turnMs: 15000, skips: 1 }, // 63
  { start: "NORTH", theme: "Compass", chainTarget: 9, turnMs: 15000, skips: 1 }, // 64
  { start: "ORBIT", theme: "Space", chainTarget: 9, turnMs: 15000, skips: 1 }, // 65
  { start: "PANDA", theme: "Bamboo", chainTarget: 9, turnMs: 15000, skips: 1 }, // 66
  { start: "QUAIL", theme: "Bird", chainTarget: 9, turnMs: 15000, skips: 1 }, // 67
  { start: "RADAR", theme: "Signal", chainTarget: 9, turnMs: 15000, skips: 1 }, // 68
  { start: "SALSA", theme: "Dance", chainTarget: 9, turnMs: 15000, skips: 1 }, // 69
  { start: "TABLE", theme: "Dining", chainTarget: 9, turnMs: 15000, skips: 1 }, // 70
  { start: "UNCLE", theme: "Family", chainTarget: 9, turnMs: 14000, skips: 1 }, // 71
  { start: "VAPOR", theme: "Mist", chainTarget: 9, turnMs: 14000, skips: 1 }, // 72
  { start: "WAGON", theme: "Wheels", chainTarget: 9, turnMs: 14000, skips: 1 }, // 73
  { start: "YACHT", theme: "Sail", chainTarget: 9, turnMs: 14000, skips: 1 }, // 74
  { start: "ZEBRA", theme: "Stripes", chainTarget: 9, turnMs: 14000, skips: 1 }, // 75
  { start: "AWARD", theme: "Trophy", chainTarget: 9, turnMs: 14000, skips: 1 }, // 76
  { start: "BLISS", theme: "Joy", chainTarget: 9, turnMs: 14000, skips: 1 }, // 77
  { start: "BADGE", theme: "Emblem", chainTarget: 9, turnMs: 14000, skips: 1 }, // 78
  { start: "DELTA", theme: "River Mouth", chainTarget: 9, turnMs: 14000, skips: 1 }, // 79
  { start: "BAKER", theme: "Oven", chainTarget: 9, turnMs: 14000, skips: 1 }, // 80
  { start: "FLUTE", theme: "Melody", chainTarget: 10, turnMs: 14000, skips: 1 }, // 81
  { start: "GRAIN", theme: "Field", chainTarget: 10, turnMs: 14000, skips: 1 }, // 82
  { start: "HAVEN", theme: "Safe", chainTarget: 10, turnMs: 14000, skips: 1 }, // 83
  { start: "INDEX", theme: "List", chainTarget: 10, turnMs: 14000, skips: 1 }, // 84
  { start: "JUMBO", theme: "Big", chainTarget: 10, turnMs: 14000, skips: 1 }, // 85
  { start: "KOALA", theme: "Australia", chainTarget: 10, turnMs: 14000, skips: 1 }, // 86
  { start: "LILAC", theme: "Purple", chainTarget: 10, turnMs: 14000, skips: 1 }, // 87
  { start: "MERCY", theme: "Kind", chainTarget: 10, turnMs: 14000, skips: 1 }, // 88
  { start: "BANANA", theme: "Tropical", chainTarget: 10, turnMs: 14000, skips: 1 }, // 89
  { start: "BANJO", theme: "Strings", chainTarget: 10, turnMs: 14000, skips: 1 }, // 90
  { start: "PRIZE", theme: "Winner", chainTarget: 10, turnMs: 12000, skips: 1 }, // 91
  { start: "QUOTA", theme: "Limit", chainTarget: 10, turnMs: 12000, skips: 1 }, // 92
  { start: "BARGE", theme: "Canal", chainTarget: 10, turnMs: 12000, skips: 1 }, // 93
  { start: "SOLAR", theme: "Sun", chainTarget: 10, turnMs: 12000, skips: 1 }, // 94
  { start: "TULIP", theme: "Spring", chainTarget: 10, turnMs: 12000, skips: 1 }, // 95
  { start: "URBAN", theme: "City", chainTarget: 10, turnMs: 12000, skips: 1 }, // 96
  { start: "BENCH", theme: "Park Seat", chainTarget: 10, turnMs: 12000, skips: 1 }, // 97
  { start: "WALTZ", theme: "Dance", chainTarget: 10, turnMs: 12000, skips: 1 }, // 98
  { start: "XENON", theme: "Element", chainTarget: 10, turnMs: 12000, skips: 1 }, // 99
  { start: "YOUTH", theme: "Energy", chainTarget: 10, turnMs: 12000, skips: 1 }, // 100
];

function cloneLevel(level: WordChainLevel): WordChainLevel {
  return { ...level };
}

function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  if (!level) return 1;
  const timePressure = (20000 - level.turnMs) / 2000;
  const longerChain = (level.chainTarget - 8) * 2;
  return Math.max(1, Math.min(10, Math.round(1 + timePressure + longerChain)));
}

/**
 * Legacy endless generator (101+): target length and clock tighten with the
 * tier. The start word is deterministic; if it ever cannot finish the target we
 * walk the dictionary forward to the next start that can.
 */
export function generateLevel(levelNumber: number): WordChainLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNumber));
  const tier = n - CAMPAIGN_LEVELS;
  const chainTarget = tier >= 40 ? 11 : tier >= 15 ? 10 : 9;
  const turnMs = Math.max(11000, 14000 - Math.floor(tier / 10) * 300);
  const skips = tier >= 30 ? 0 : 1;
  const pick = Math.abs((n * 1103515245 + 12345) >>> 0) % DICTIONARY.length;
  let start = DICTIONARY[pick] ?? DICTIONARY[0] ?? "APPLE";
  for (let offset = 0; offset < DICTIONARY.length; offset += 1) {
    const candidate = DICTIONARY[(pick + offset) % DICTIONARY.length];
    if (candidate && canFinish([candidate], chainTarget)) {
      start = candidate;
      break;
    }
  }
  return { start, theme: `Endless ${tier}`, chainTarget, turnMs, skips };
}

export const wordChainCampaign: LevelCampaign<WordChainLevel> = {
  gameId: "word-chain",
  levels: staticLevels("word-chain", LEGACY_LEVELS.map(cloneLevel), { difficulty: difficultyFor }),
  generate(index) {
    return { id: `word-chain-${index}`, index, difficulty: 10, data: generateLevel(index) };
  },
};

export function levelConfig(index: number): WordChainLevel {
  return getLevel(wordChainCampaign, index).data;
}
