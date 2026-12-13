/*
 * Campaign data for imposter. Levels 1-100 are the handcrafted match setups
 * ported verbatim from Gaming/imposter.js; 101+ is the legacy deterministic
 * endless generator (seeded tables, rising bot skill and modifiers).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  CATEGORIES,
  type CampaignLevel,
  type Mod,
  mulberry32,
  seedFor,
  seededShuffle,
} from "./logic";

export { CAMPAIGN_LEVELS };

export type ImposterLevel = CampaignLevel;

interface LegacyLevel {
  id: number;
  name: string;
  botCount: number;
  botSkill: number;
  imposterCount: number;
  categoryPool: string[];
  clueRounds: number;
  discussionSec: number;
  mods: Mod[];
}

/* Ported verbatim from the LEVELS table in Gaming/imposter.js.
   One level = one full match. botSkill 1-10 drives clue quality and vote
   accuracy; imposterCount 2 is only used with enough players; categoryPool
   narrows toward less common categories at higher levels. mods:
   humanImposter | noDiscussion | sharpBots | sloppyBots. */
const LEGACY_LEVELS: LegacyLevel[] = [
    { id: 1, name: "First Look", botCount: 3, botSkill: 1, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 20, mods: [] },
    { id: 2, name: "Two Faces", botCount: 3, botSkill: 1, imposterCount: 1, categoryPool: ["Animals", "Sports"], clueRounds: 1, discussionSec: 20, mods: [] },
    { id: 3, name: "Common Ground", botCount: 3, botSkill: 1, imposterCount: 1, categoryPool: ["Fruits", "Vegetables"], clueRounds: 1, discussionSec: 19, mods: [] },
    { id: 4, name: "The Quiet Table", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Fruits", "Sports"], clueRounds: 1, discussionSec: 19, mods: [] },
    { id: 5, name: "Odd One Out", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Professions"], clueRounds: 1, discussionSec: 19, mods: [] },
    { id: 6, name: "Straight Face", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Fruits", "Sports", "Vehicles"], clueRounds: 1, discussionSec: 18, mods: [] },
    { id: 7, name: "Wild Guess", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 18, mods: ["sloppyBots"] },
    { id: 8, name: "Read the Room", botCount: 3, botSkill: 1, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 18, mods: ["humanImposter"] },
    { id: 9, name: "Crossed Wires", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Sports", "Professions"], clueRounds: 1, discussionSec: 18, mods: [] },
    { id: 10, name: "First Vote", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Fruits", "Sports"], clueRounds: 1, discussionSec: 18, mods: [] },
    { id: 11, name: "Mixed Signals", botCount: 3, botSkill: 2, imposterCount: 1, categoryPool: ["Countries", "Cities"], clueRounds: 1, discussionSec: 17, mods: [] },
    { id: 12, name: "Loose Lips", botCount: 4, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Movies"], clueRounds: 2, discussionSec: 17, mods: [] },
    { id: 13, name: "The Echo", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 17, mods: [] },
    { id: 14, name: "Too Specific", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Fruits", "Vehicles"], clueRounds: 1, discussionSec: 17, mods: [] },
    { id: 15, name: "Under the Table", botCount: 4, botSkill: 5, imposterCount: 1, categoryPool: ["Professions", "Sports"], clueRounds: 1, discussionSec: 16, mods: ["sloppyBots"] },
    { id: 16, name: "Side Eye", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Countries", "Famous People"], clueRounds: 1, discussionSec: 16, mods: [] },
    { id: 17, name: "Blank Stare", botCount: 4, botSkill: 2, imposterCount: 1, categoryPool: ["Animals", "Cities"], clueRounds: 1, discussionSec: 16, mods: ["humanImposter"] },
    { id: 18, name: "Overexplained", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 16, mods: [] },
    { id: 19, name: "The Mimic", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Fruits", "Vegetables"], clueRounds: 1, discussionSec: 16, mods: [] },
    { id: 20, name: "Split Vote", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Animals", "Countries", "Sports"], clueRounds: 1, discussionSec: 16, mods: [] },
    { id: 21, name: "Cold Read", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Cities", "Famous People"], clueRounds: 1, discussionSec: 15, mods: [] },
    { id: 22, name: "Warm Seat", botCount: 4, botSkill: 3, imposterCount: 1, categoryPool: ["Movies", "Music", "Professions"], clueRounds: 1, discussionSec: 15, mods: [] },
    { id: 23, name: "Doubt Circle", botCount: 4, botSkill: 4, imposterCount: 1, categoryPool: ["Countries", "Cities"], clueRounds: 1, discussionSec: 15, mods: [] },
    { id: 24, name: "The Pause", botCount: 4, botSkill: 4, imposterCount: 1, categoryPool: ["Animals", "Vehicles"], clueRounds: 2, discussionSec: 15, mods: [] },
    { id: 25, name: "Fuzzy Logic", botCount: 4, botSkill: 5, imposterCount: 1, categoryPool: ["Fruits", "Vegetables"], clueRounds: 1, discussionSec: 15, mods: ["sloppyBots"] },
    { id: 26, name: "Narrow Eyes", botCount: 5, botSkill: 3, imposterCount: 1, categoryPool: ["Animals", "Movies"], clueRounds: 1, discussionSec: 15, mods: ["humanImposter"] },
    { id: 27, name: "Fast Talker", botCount: 4, botSkill: 4, imposterCount: 1, categoryPool: ["Sports", "Music"], clueRounds: 1, discussionSec: 14, mods: [] },
    { id: 28, name: "The Diplomat", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Countries", "Famous People"], clueRounds: 1, discussionSec: 14, mods: [] },
    { id: 29, name: "Honest Mistake", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Cities", "Professions"], clueRounds: 1, discussionSec: 14, mods: [] },
    { id: 30, name: "Table Talk", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 14, mods: ["noDiscussion"] },
    { id: 31, name: "Quiet Storm", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Animals", "Vegetables"], clueRounds: 1, discussionSec: 13, mods: [] },
    { id: 32, name: "The Accuser", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Fruits", "Countries"], clueRounds: 1, discussionSec: 13, mods: [] },
    { id: 33, name: "Defensive Play", botCount: 5, botSkill: 4, imposterCount: 1, categoryPool: ["Sports", "Vehicles"], clueRounds: 1, discussionSec: 13, mods: ["sloppyBots"] },
    { id: 34, name: "Soft Tell", botCount: 5, botSkill: 5, imposterCount: 1, categoryPool: ["Cities", "Movies"], clueRounds: 1, discussionSec: 13, mods: [] },
    { id: 35, name: "Hard Sell", botCount: 5, botSkill: 5, imposterCount: 1, categoryPool: ["Famous People", "Music"], clueRounds: 1, discussionSec: 13, mods: [] },
    { id: 36, name: "The Chorus", botCount: 5, botSkill: 5, imposterCount: 1, categoryPool: ["Animals", "Countries", "Professions"], clueRounds: 2, discussionSec: 13, mods: [] },
    { id: 37, name: "Copycat", botCount: 6, botSkill: 4, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 12, mods: ["humanImposter"] },
    { id: 38, name: "Half Truth", botCount: 5, botSkill: 5, imposterCount: 1, categoryPool: ["Fruits", "Vegetables"], clueRounds: 1, discussionSec: 12, mods: [] },
    { id: 39, name: "Full Circle", botCount: 6, botSkill: 5, imposterCount: 1, categoryPool: ["Cities", "Famous People"], clueRounds: 1, discussionSec: 12, mods: [] },
    { id: 40, name: "Pressure Test", botCount: 6, botSkill: 5, imposterCount: 1, categoryPool: ["Animals", "Sports", "Vehicles"], clueRounds: 1, discussionSec: 12, mods: [] },
    { id: 41, name: "The Interrogation", botCount: 6, botSkill: 5, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 11, mods: [] },
    { id: 42, name: "Cross Talk", botCount: 6, botSkill: 5, imposterCount: 1, categoryPool: ["Countries", "Cities"], clueRounds: 1, discussionSec: 11, mods: [] },
    { id: 43, name: "Dead Air", botCount: 6, botSkill: 5, imposterCount: 1, categoryPool: ["Famous People", "Professions"], clueRounds: 1, discussionSec: 11, mods: [] },
    { id: 44, name: "The Alibi", botCount: 6, botSkill: 4, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 11, mods: ["humanImposter"] },
    { id: 45, name: "Double Blind", botCount: 6, botSkill: 6, imposterCount: 1, categoryPool: ["Movies", "Music", "Sports"], clueRounds: 1, discussionSec: 11, mods: ["sharpBots"] },
    { id: 46, name: "Twin Shadows", botCount: 6, botSkill: 7, imposterCount: 2, categoryPool: ["Countries", "Cities"], clueRounds: 2, discussionSec: 11, mods: [] },
    { id: 47, name: "The Long Con", botCount: 6, botSkill: 6, imposterCount: 1, categoryPool: ["Famous People", "Movies"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 48, name: "Split Focus", botCount: 6, botSkill: 6, imposterCount: 1, categoryPool: ["Music", "Professions"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 49, name: "Two Tickets", botCount: 7, botSkill: 6, imposterCount: 2, categoryPool: ["Animals", "Vehicles"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 50, name: "The Frame", botCount: 7, botSkill: 6, imposterCount: 2, categoryPool: ["Cities", "Famous People"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 51, name: "Cold Case", botCount: 6, botSkill: 6, imposterCount: 1, categoryPool: ["Countries", "Movies"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 52, name: "Silent Partner", botCount: 6, botSkill: 7, imposterCount: 1, categoryPool: ["Music", "Cities"], clueRounds: 1, discussionSec: 10, mods: [] },
    { id: 53, name: "The Handoff", botCount: 7, botSkill: 6, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 9, mods: ["humanImposter"] },
    { id: 54, name: "Bluff Call", botCount: 7, botSkill: 7, imposterCount: 1, categoryPool: ["Famous People", "Movies"], clueRounds: 1, discussionSec: 9, mods: [] },
    { id: 55, name: "Layered Lies", botCount: 7, botSkill: 7, imposterCount: 2, categoryPool: ["Countries", "Cities", "Music"], clueRounds: 1, discussionSec: 9, mods: [] },
    { id: 56, name: "The Decoy", botCount: 7, botSkill: 6, imposterCount: 1, categoryPool: ["Vegetables", "Professions"], clueRounds: 1, discussionSec: 9, mods: ["sloppyBots"] },
    { id: 57, name: "Quick Draw", botCount: 7, botSkill: 7, imposterCount: 1, categoryPool: ["Sports", "Vehicles"], clueRounds: 1, discussionSec: 9, mods: [] },
    { id: 58, name: "The Jury", botCount: 7, botSkill: 7, imposterCount: 1, categoryPool: ["Movies", "Famous People"], clueRounds: 1, discussionSec: 9, mods: ["noDiscussion"] },
    { id: 59, name: "Sharp Eyes", botCount: 7, botSkill: 8, imposterCount: 1, categoryPool: ["Cities", "Countries"], clueRounds: 1, discussionSec: 9, mods: [] },
    { id: 60, name: "Hung Vote", botCount: 8, botSkill: 7, imposterCount: 2, categoryPool: ["Animals", "Music"], clueRounds: 2, discussionSec: 9, mods: [] },
    { id: 61, name: "The Filter", botCount: 7, botSkill: 7, imposterCount: 1, categoryPool: ["Famous People", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 62, name: "Pattern Break", botCount: 8, botSkill: 7, imposterCount: 1, categoryPool: ["Fruits", "Animals"], clueRounds: 1, discussionSec: 8, mods: ["humanImposter"] },
    { id: 63, name: "The Outsider", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Countries", "Cities"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 64, name: "Double Back", botCount: 8, botSkill: 8, imposterCount: 2, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 65, name: "The Whisper", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Famous People", "Professions"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 66, name: "No Tell", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Animals", "Vegetables"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 67, name: "The Anchor", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Cities", "Sports"], clueRounds: 1, discussionSec: 8, mods: ["sharpBots"] },
    { id: 68, name: "Fault Line", botCount: 8, botSkill: 9, imposterCount: 1, categoryPool: ["Movies", "Countries"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 69, name: "Last Word", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Music", "Famous People"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 70, name: "High Table", botCount: 8, botSkill: 9, imposterCount: 2, categoryPool: ["Cities", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 71, name: "The Veteran", botCount: 8, botSkill: 8, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 8, mods: ["humanImposter"] },
    { id: 72, name: "Mind Maze", botCount: 8, botSkill: 9, imposterCount: 1, categoryPool: ["Famous People", "Music"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 73, name: "The Perfect Clue", botCount: 9, botSkill: 8, imposterCount: 1, categoryPool: ["Movies", "Countries"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 74, name: "Glass House", botCount: 8, botSkill: 9, imposterCount: 1, categoryPool: ["Vegetables", "Professions"], clueRounds: 1, discussionSec: 8, mods: ["sloppyBots"] },
    { id: 75, name: "The Inquisitor", botCount: 9, botSkill: 9, imposterCount: 2, categoryPool: ["Cities", "Famous People"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 76, name: "Thin Ice", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Music", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 77, name: "The Final Read", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Countries", "Animals"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 78, name: "Checkmate", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Famous People", "Cities"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 79, name: "The Magician", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 8, mods: ["noDiscussion"] },
    { id: 80, name: "Deep Cover", botCount: 9, botSkill: 9, imposterCount: 2, categoryPool: ["Countries", "Cities"], clueRounds: 2, discussionSec: 8, mods: [] },
    { id: 81, name: "The Puppet", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 8, mods: ["humanImposter"] },
    { id: 82, name: "Smoke Screen", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Famous People", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 83, name: "The Collector", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Music", "Cities"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 84, name: "Blind Spot", botCount: 9, botSkill: 9, imposterCount: 1, categoryPool: ["Vegetables", "Animals"], clueRounds: 1, discussionSec: 8, mods: ["humanImposter"] },
    { id: 85, name: "The Architect", botCount: 9, botSkill: 10, imposterCount: 2, categoryPool: ["Movies", "Famous People"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 86, name: "Vanishing Act", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Countries", "Music"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 87, name: "The Tightrope", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Cities", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 88, name: "Last Chance", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Famous People", "Countries"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 89, name: "The Oracle", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Music", "Animals"], clueRounds: 1, discussionSec: 8, mods: ["sharpBots"] },
    { id: 90, name: "Mastermind", botCount: 9, botSkill: 10, imposterCount: 2, categoryPool: ["Movies", "Cities"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 91, name: "The Ghost", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Famous People", "Music"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 92, name: "Endgame", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Countries", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 93, name: "Perfect Crime", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Animals", "Fruits"], clueRounds: 1, discussionSec: 8, mods: ["humanImposter"] },
    { id: 94, name: "The Long Night", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Cities", "Famous People"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 95, name: "Zero Doubt", botCount: 9, botSkill: 10, imposterCount: 2, categoryPool: ["Movies", "Music"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 96, name: "The Final Table", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Countries", "Cities"], clueRounds: 2, discussionSec: 8, mods: [] },
    { id: 97, name: "Close Call", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Famous People", "Movies"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 98, name: "The Last Imposter", botCount: 9, botSkill: 10, imposterCount: 2, categoryPool: ["Music", "Animals"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 99, name: "Final Whistle", botCount: 9, botSkill: 10, imposterCount: 1, categoryPool: ["Sports", "Cities"], clueRounds: 1, discussionSec: 8, mods: [] },
    { id: 100, name: "Grand Finale", botCount: 9, botSkill: 10, imposterCount: 2, categoryPool: ["Famous People", "Movies", "Music"], clueRounds: 2, discussionSec: 8, mods: [] },
];

function toLevel(entry: LegacyLevel): ImposterLevel {
  return { ...entry, categoryPool: entry.categoryPool.slice(), mods: entry.mods.slice() };
}

/** Rising skills, more bots, second imposters and mods mean a harder table. */
function difficultyFor(index: number): number {
  const entry = LEGACY_LEVELS[index - 1];
  if (!entry) return 10;
  const curve = 1 + Math.round(((index - 1) / (CAMPAIGN_LEVELS - 1)) * 8);
  const pressure = (entry.imposterCount > 1 ? 1 : 0) + (entry.botSkill >= 8 ? 1 : 0);
  return Math.max(1, Math.min(10, curve + pressure));
}

/* ------------------- endless generator (ported from legacy) ------------------ */

export function generateEndlessLevel(index: number): ImposterLevel {
  const tier = Math.max(1, index - CAMPAIGN_LEVELS);
  const rng = mulberry32(seedFor(index));
  const botCount = Math.min(9, 4 + Math.floor(tier / 6));
  let botSkill = Math.min(10, 6 + Math.floor(tier / 10));
  const imposterCount = botCount + 1 >= 6 && tier % 3 === 0 ? 2 : 1;
  const categoryPool = seededShuffle(CATEGORIES, rng).slice(0, 3);
  const clueRounds = imposterCount === 2 || tier % 4 === 0 || tier % 7 === 0 ? 2 : 1;
  const discussionSec = Math.max(8, 16 - Math.floor(tier / 10));
  const mods: Mod[] = [];
  if (tier % 7 === 0) {
    mods.push("humanImposter");
    botSkill = Math.max(4, botSkill - 2);
  }
  if (tier % 5 === 0) mods.push("sharpBots");
  return {
    id: index,
    name: `Endless ${tier}`,
    botCount,
    botSkill,
    imposterCount,
    categoryPool,
    clueRounds,
    discussionSec,
    mods,
    endless: true,
  };
}

export const imposterCampaign: LevelCampaign<ImposterLevel> = {
  gameId: "imposter",
  levels: staticLevels("imposter", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `imposter-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): ImposterLevel {
  return getLevel(imposterCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}
