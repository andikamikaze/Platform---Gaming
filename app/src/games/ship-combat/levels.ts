/*
 * Campaign data for ship-combat. Levels 1-100 are the handcrafted LEVELS table
 * from Gaming/ship-combat.js (extracted verbatim); 101+ reuses the legacy
 * deterministic wave generator (seeded by level number, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type LegacyWaveRow,
  type ShipKey,
  type WaveDefinition,
  buildCampaignWave,
  generateWave,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/ship-combat.js (LEVELS table). */
const LEGACY_LEVELS: readonly LegacyWaveRow[] = [
  // 1-10 - Coastal Patrol
  { name: "First Watch", foes: 1, hp: 52, gun: 8, rate: 2.4, aim: 0.4, gap: 28, torp: 0 },
  { name: "Buoy Line", foes: 1, hp: 56, gun: 8.2, rate: 2.39, aim: 0.41, gap: 28, torp: 0 },
  { name: "Twin Sails", foes: 2, hp: 41, gun: 8.4, rate: 2.38, aim: 0.42, gap: 28, torp: 0 },
  { name: "Harbor Mouth", foes: 2, hp: 44, gun: 8.5, rate: 2.37, aim: 0.43, gap: 28, torp: 0 },
  { name: "First Blood", foes: 2, hp: 47, gun: 8.7, rate: 2.36, aim: 0.44, gap: 28, torp: 10 },
  { name: "Torpedo Wake", foes: 2, hp: 50, gun: 8.9, rate: 2.34, aim: 0.44, gap: 28, torp: 9.6 },
  { name: "Crossfire", foes: 2, hp: 53, gun: 9.1, rate: 2.33, aim: 0.45, gap: 28, torp: 9.2 },
  { name: "Three Hulls", foes: 3, hp: 40, gun: 9.2, rate: 2.32, aim: 0.46, gap: 28, torp: 8.8 },
  { name: "Narrow Passage", foes: 3, hp: 47, gun: 9.4, rate: 2.31, aim: 0.47, gap: 28, torp: 8.4 },
  { name: "Harbor Guardian", foes: 2, hp: 117, gun: 10.8, rate: 2.2, aim: 0.5, gap: 44, torp: 8, boss: true },
  // 11-20 - Blockade Runners
  { name: "Blockade", foes: 2, hp: 89, gun: 9.8, rate: 2.32, aim: 0.48, gap: 27, torp: 8.2 },
  { name: "Fast Escort", foes: 3, hp: 60, gun: 10, rate: 2.31, aim: 0.49, gap: 27, torp: 8 },
  { name: "Supply Line", foes: 3, hp: 62, gun: 10.1, rate: 2.3, aim: 0.5, gap: 27, torp: 7.8 },
  { name: "Night Runner", foes: 3, hp: 63, gun: 10.3, rate: 2.29, aim: 0.51, gap: 27, torp: 7.7 },
  { name: "Smoke Screen", foes: 3, hp: 65, gun: 10.4, rate: 2.28, aim: 0.52, gap: 27, torp: 7.5 },
  { name: "Four Contacts", foes: 4, hp: 50, gun: 10.6, rate: 2.28, aim: 0.52, gap: 27, torp: 7.3 },
  { name: "Tight Formation", foes: 4, hp: 52, gun: 10.7, rate: 2.27, aim: 0.53, gap: 27, torp: 7.1 },
  { name: "Running Guns", foes: 4, hp: 53, gun: 10.9, rate: 2.26, aim: 0.54, gap: 27, torp: 7 },
  { name: "Last Gap", foes: 4, hp: 56, gun: 11, rate: 2.25, aim: 0.55, gap: 27, torp: 6.8 },
  { name: "Iron Net", foes: 2, hp: 127, gun: 12.4, rate: 2.14, aim: 0.58, gap: 44, torp: 6.3, boss: true },
  // 21-30 - Minefield Waters
  { name: "Minefield Edge", foes: 3, hp: 79, gun: 11.4, rate: 2.26, aim: 0.54, gap: 25, torp: 6.6 },
  { name: "Sweeper", foes: 3, hp: 80, gun: 11.5, rate: 2.25, aim: 0.55, gap: 25, torp: 6.4 },
  { name: "Drifting Mines", foes: 4, hp: 61, gun: 11.7, rate: 2.24, aim: 0.55, gap: 25, torp: 6.2 },
  { name: "Narrow Channel", foes: 4, hp: 62, gun: 11.8, rate: 2.23, aim: 0.56, gap: 25, torp: 6.1 },
  { name: "Magnetic Wake", foes: 4, hp: 63, gun: 11.9, rate: 2.22, aim: 0.57, gap: 25, torp: 5.9 },
  { name: "Deep Charge", foes: 4, hp: 64, gun: 12.1, rate: 2.22, aim: 0.57, gap: 25, torp: 5.7 },
  { name: "Five Shadows", foes: 5, hp: 53, gun: 12.2, rate: 2.21, aim: 0.58, gap: 25, torp: 5.5 },
  { name: "Pressure Hull", foes: 5, hp: 54, gun: 12.3, rate: 2.2, aim: 0.59, gap: 25, torp: 5.4 },
  { name: "Chain Reaction", foes: 5, hp: 55, gun: 12.5, rate: 2.19, aim: 0.59, gap: 25, torp: 5.2 },
  { name: "Minelayer", foes: 3, hp: 106, gun: 13.8, rate: 2.08, aim: 0.62, gap: 44, torp: 4.7, boss: true },
  // 31-40 - Storm Front
  { name: "Squall", foes: 4, hp: 74, gun: 12.6, rate: 2.2, aim: 0.58, gap: 24, torp: 5.2 },
  { name: "Rough Seas", foes: 4, hp: 74, gun: 12.8, rate: 2.19, aim: 0.59, gap: 24, torp: 5.1 },
  { name: "Crosswind", foes: 4, hp: 74, gun: 12.9, rate: 2.18, aim: 0.59, gap: 24, torp: 5 },
  { name: "Heavy Swell", foes: 5, hp: 59, gun: 13.1, rate: 2.17, aim: 0.6, gap: 24, torp: 4.9 },
  { name: "White Caps", foes: 5, hp: 60, gun: 13.2, rate: 2.16, aim: 0.6, gap: 24, torp: 4.8 },
  { name: "Thunderhead", foes: 5, hp: 60, gun: 13.4, rate: 2.16, aim: 0.61, gap: 24, torp: 4.7 },
  { name: "Eye Wall", foes: 5, hp: 61, gun: 13.5, rate: 2.15, aim: 0.61, gap: 24, torp: 4.6 },
  { name: "Lightning Run", foes: 5, hp: 61, gun: 13.7, rate: 2.14, aim: 0.62, gap: 24, torp: 4.5 },
  { name: "Capsize", foes: 5, hp: 61, gun: 13.8, rate: 2.13, aim: 0.62, gap: 24, torp: 4.4 },
  { name: "Storm Admiral", foes: 3, hp: 115, gun: 15.2, rate: 2.02, aim: 0.65, gap: 44, torp: 4, boss: true },
  // 41-50 - Deep Fog
  { name: "Fog Bank", foes: 4, hp: 74, gun: 14, rate: 2.12, aim: 0.6, gap: 22, torp: 4.5 },
  { name: "Blind Radar", foes: 4, hp: 75, gun: 14.1, rate: 2.11, aim: 0.6, gap: 22, torp: 4.4 },
  { name: "Ghost Contact", foes: 5, hp: 60, gun: 14.2, rate: 2.1, aim: 0.61, gap: 22, torp: 4.3 },
  { name: "Silent Running", foes: 5, hp: 61, gun: 14.2, rate: 2.09, aim: 0.61, gap: 22, torp: 4.2 },
  { name: "Echo Sounder", foes: 5, hp: 62, gun: 14.3, rate: 2.08, aim: 0.62, gap: 22, torp: 4.1 },
  { name: "No Horizon", foes: 5, hp: 63, gun: 14.4, rate: 2.08, aim: 0.62, gap: 22, torp: 4.1 },
  { name: "Dead Reckoning", foes: 5, hp: 63, gun: 14.5, rate: 2.07, aim: 0.63, gap: 22, torp: 4 },
  { name: "Fathom Line", foes: 5, hp: 64, gun: 14.5, rate: 2.06, aim: 0.63, gap: 22, torp: 3.9 },
  { name: "Zero Visibility", foes: 5, hp: 65, gun: 14.6, rate: 2.05, aim: 0.64, gap: 22, torp: 3.8 },
  { name: "Fog Phantom", foes: 3, hp: 123, gun: 15.9, rate: 1.94, aim: 0.66, gap: 44, torp: 3.4, boss: true },
  // 51-60 - Iron Armada
  { name: "Iron Line", foes: 5, hp: 61, gun: 14.7, rate: 2.04, aim: 0.62, gap: 21, torp: 3.9 },
  { name: "Gun Deck", foes: 5, hp: 62, gun: 14.8, rate: 2.03, aim: 0.62, gap: 21, torp: 3.8 },
  { name: "Armor Belt", foes: 5, hp: 63, gun: 14.9, rate: 2.02, aim: 0.63, gap: 21, torp: 3.7 },
  { name: "Heavy Cruiser", foes: 5, hp: 64, gun: 14.9, rate: 2.01, aim: 0.63, gap: 21, torp: 3.7 },
  { name: "Salvo Line", foes: 5, hp: 65, gun: 15, rate: 2, aim: 0.63, gap: 21, torp: 3.6 },
  { name: "Six Guns", foes: 6, hp: 55, gun: 15.1, rate: 2, aim: 0.64, gap: 21, torp: 3.5 },
  { name: "Broadside", foes: 6, hp: 56, gun: 15.2, rate: 1.99, aim: 0.64, gap: 21, torp: 3.4 },
  { name: "Steel Rain", foes: 6, hp: 57, gun: 15.2, rate: 1.98, aim: 0.64, gap: 21, torp: 3.4 },
  { name: "Dreadnought Wake", foes: 6, hp: 58, gun: 15.3, rate: 1.97, aim: 0.65, gap: 21, torp: 3.3 },
  { name: "Armada Flagship", foes: 4, hp: 100, gun: 16.6, rate: 1.86, aim: 0.67, gap: 44, torp: 3, boss: true },
  // 61-70 - Riptide
  { name: "Riptide", foes: 5, hp: 67, gun: 15.4, rate: 1.96, aim: 0.64, gap: 19, torp: 3.4 },
  { name: "Undertow", foes: 5, hp: 67, gun: 15.5, rate: 1.95, aim: 0.64, gap: 19, torp: 3.3 },
  { name: "Whirlpool", foes: 6, hp: 57, gun: 15.5, rate: 1.95, aim: 0.65, gap: 19, torp: 3.2 },
  { name: "Maul", foes: 6, hp: 58, gun: 15.6, rate: 1.94, aim: 0.65, gap: 19, torp: 3.2 },
  { name: "Breakwater", foes: 6, hp: 59, gun: 15.7, rate: 1.93, aim: 0.65, gap: 19, torp: 3.1 },
  { name: "Spring Tide", foes: 6, hp: 61, gun: 15.7, rate: 1.93, aim: 0.66, gap: 19, torp: 3 },
  { name: "Overfall", foes: 6, hp: 62, gun: 15.8, rate: 1.92, aim: 0.66, gap: 19, torp: 3 },
  { name: "Ebb and Flow", foes: 6, hp: 63, gun: 15.9, rate: 1.91, aim: 0.66, gap: 19, torp: 3 },
  { name: "The Race", foes: 6, hp: 64, gun: 15.9, rate: 1.91, aim: 0.67, gap: 19, torp: 3 },
  { name: "Riptide Warlord", foes: 4, hp: 111, gun: 17.2, rate: 1.8, aim: 0.69, gap: 44, torp: 3, boss: true },
  // 71-80 - Hurricane
  { name: "Hurricane Eye", foes: 6, hp: 61, gun: 16, rate: 1.9, aim: 0.66, gap: 18, torp: 3 },
  { name: "Gale Force", foes: 6, hp: 62, gun: 16.1, rate: 1.89, aim: 0.66, gap: 18, torp: 3 },
  { name: "Storm Surge", foes: 6, hp: 63, gun: 16.1, rate: 1.89, aim: 0.67, gap: 18, torp: 3 },
  { name: "Crescent", foes: 6, hp: 64, gun: 16.2, rate: 1.88, aim: 0.67, gap: 18, torp: 3 },
  { name: "Seven Seas", foes: 7, hp: 56, gun: 16.2, rate: 1.88, aim: 0.67, gap: 18, torp: 3 },
  { name: "Monsoon", foes: 7, hp: 57, gun: 16.3, rate: 1.87, aim: 0.68, gap: 18, torp: 3 },
  { name: "Typhoon", foes: 7, hp: 59, gun: 16.3, rate: 1.87, aim: 0.68, gap: 18, torp: 3 },
  { name: "Cyclone", foes: 7, hp: 60, gun: 16.4, rate: 1.86, aim: 0.68, gap: 18, torp: 3 },
  { name: "Perfect Storm", foes: 7, hp: 62, gun: 16.4, rate: 1.86, aim: 0.69, gap: 18, torp: 3 },
  { name: "Hurricane Tyrant", foes: 4, hp: 124, gun: 17.7, rate: 1.75, aim: 0.71, gap: 44, torp: 3, boss: true },
  // 81-90 - The Abyss
  { name: "Abyss Gate", foes: 6, hp: 69, gun: 16.5, rate: 1.85, aim: 0.68, gap: 16, torp: 3 },
  { name: "Black Water", foes: 6, hp: 69, gun: 16.6, rate: 1.84, aim: 0.68, gap: 16, torp: 3 },
  { name: "Pressure Drop", foes: 6, hp: 71, gun: 16.6, rate: 1.84, aim: 0.69, gap: 16, torp: 3 },
  { name: "Drowned Fleet", foes: 6, hp: 72, gun: 16.7, rate: 1.83, aim: 0.69, gap: 16, torp: 3 },
  { name: "Kraken Wake", foes: 7, hp: 63, gun: 16.7, rate: 1.83, aim: 0.69, gap: 16, torp: 3 },
  { name: "Tentacle", foes: 7, hp: 64, gun: 16.8, rate: 1.82, aim: 0.7, gap: 16, torp: 3 },
  { name: "Sunless Sea", foes: 7, hp: 66, gun: 16.8, rate: 1.82, aim: 0.7, gap: 16, torp: 3 },
  { name: "Midnight Trench", foes: 7, hp: 67, gun: 16.9, rate: 1.81, aim: 0.7, gap: 16, torp: 3 },
  { name: "The Maw", foes: 7, hp: 69, gun: 16.9, rate: 1.81, aim: 0.71, gap: 16, torp: 3 },
  { name: "Abyss Sovereign", foes: 5, hp: 112, gun: 18.2, rate: 1.7, aim: 0.73, gap: 44, torp: 3, boss: true },
  // 91-100 - Kraken Fleet
  { name: "Kraken Gate", foes: 6, hp: 76, gun: 17, rate: 1.8, aim: 0.7, gap: 15, torp: 3 },
  { name: "Leviathan", foes: 6, hp: 77, gun: 17.1, rate: 1.79, aim: 0.7, gap: 15, torp: 3 },
  { name: "Behemoth", foes: 6, hp: 79, gun: 17.1, rate: 1.79, aim: 0.71, gap: 15, torp: 3 },
  { name: "Tidal Horror", foes: 6, hp: 80, gun: 17.2, rate: 1.78, aim: 0.71, gap: 15, torp: 3 },
  { name: "Dread Tide", foes: 7, hp: 71, gun: 17.2, rate: 1.78, aim: 0.71, gap: 15, torp: 3 },
  { name: "Black Armada", foes: 7, hp: 72, gun: 17.3, rate: 1.77, aim: 0.72, gap: 15, torp: 3 },
  { name: "Crown of Waves", foes: 7, hp: 74, gun: 17.3, rate: 1.77, aim: 0.72, gap: 15, torp: 3 },
  { name: "Kraken Chosen", foes: 7, hp: 76, gun: 17.4, rate: 1.76, aim: 0.72, gap: 15, torp: 3 },
  { name: "The Last Watch", foes: 7, hp: 78, gun: 17.4, rate: 1.76, aim: 0.73, gap: 15, torp: 3 },
  { name: "Kraken Heart", foes: 5, hp: 126, gun: 18.7, rate: 1.65, aim: 0.75, gap: 44, torp: 3, boss: true },
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

function endlessWave(index: number, shipKey: ShipKey): WaveDefinition {
  const gen = generateWave(index, (index * 2654435761) >>> 0, shipKey);
  return {
    ...gen,
    name: `Endless ${index - CAMPAIGN_LEVELS}`,
    endless: true,
    boss: false,
    torp: index >= 3 ? 6 : 0,
  };
}

export const shipCombatCampaign: LevelCampaign<WaveDefinition> = {
  gameId: "ship-combat",
  levels: staticLevels("ship-combat", LEGACY_LEVELS.map((row, position) => buildCampaignWave(row, position + 1)), {
    difficulty: difficultyFor,
  }),
  generate(index) {
    const level = Math.max(1, Math.floor(Number(index) || 1));
    return {
      id: `ship-combat-${level}`,
      index: level,
      difficulty: 10,
      data: endlessWave(level, "frigate"),
    };
  },
};

export function levelConfig(index: number): WaveDefinition {
  return getLevel(shipCombatCampaign, Math.max(1, Math.floor(Number(index) || 1))).data;
}

/**
 * The wave a run actually plays. Levels 1-100 are static; 101+ is generated
 * deterministically from the level number, tuned for the chosen ship like the
 * legacy waveDef().
 */
export function waveDefinition(n: number, shipKey: ShipKey = "frigate"): WaveDefinition {
  const level = Math.max(1, Math.floor(Number(n) || 1));
  if (level <= CAMPAIGN_LEVELS) return levelConfig(level);
  return endlessWave(level, shipKey);
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}
