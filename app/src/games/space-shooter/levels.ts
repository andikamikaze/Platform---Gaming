/*
 * Campaign data for space-shooter. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/space-shooter.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator (seeded by level number, never
 * Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { MAX_PREDEFINED, type SpaceLevelData, generateSector } from "./logic";

export const CAMPAIGN_LEVELS = MAX_PREDEFINED;

/* Ported verbatim from Gaming/space-shooter.js (LEVELS table). */
const LEGACY_LEVELS: readonly SpaceLevelData[] = [
  { id: 1, type: "wave", name: "First Contact", count: 6, interval: 1.35, evSpeed: 60, drift: 10 },
  { id: 2, type: "wave", name: "Wide Lane", count: 7, interval: 1.3, evSpeed: 62, drift: 12 },
  { id: 3, type: "wave", name: "Steady Drift", count: 8, interval: 1.28, evSpeed: 64, drift: 14 },
  { id: 4, type: "wave", name: "Scout Pack", count: 7, interval: 1.22, evSpeed: 68, drift: 16 },
  { id: 5, type: "wave", name: "Double Row", count: 9, interval: 1.24, evSpeed: 66, drift: 12 },
  { id: 6, type: "wave", name: "Faster Slip", count: 8, interval: 1.16, evSpeed: 72, drift: 18 },
  { id: 7, type: "wave", name: "Crowded Sky", count: 10, interval: 1.2, evSpeed: 70, drift: 15 },
  { id: 8, type: "wave", name: "Side Sweep", count: 9, interval: 1.12, evSpeed: 76, drift: 20 },
  { id: 9, type: "wave", name: "Final Drill", count: 11, interval: 1.15, evSpeed: 74, drift: 17 },
  { id: 10, type: "boss", name: "Sentinel Wasp", hp: 16, speed: 100, bombInt: 1.3, bombV: 170 },
  { id: 11, type: "wave", name: "Amber Drift", count: 9, interval: 1.15, evSpeed: 74, drift: 18 },
  { id: 12, type: "wave", name: "Crosswind", count: 10, interval: 1.1, evSpeed: 78, drift: 22 },
  { id: 13, type: "wave", name: "Tight Gap", count: 11, interval: 1.12, evSpeed: 76, drift: 16 },
  { id: 14, type: "wave", name: "Quick Stream", count: 9, interval: 1.02, evSpeed: 84, drift: 24 },
  { id: 15, type: "wave", name: "Zigzag Run", count: 12, interval: 1.1, evSpeed: 78, drift: 28 },
  { id: 16, type: "wave", name: "Dense Lane", count: 13, interval: 1.12, evSpeed: 76, drift: 20 },
  { id: 17, type: "wave", name: "Fast Current", count: 10, interval: 0.98, evSpeed: 88, drift: 24 },
  { id: 18, type: "wave", name: "Offset Swarm", count: 12, interval: 1.05, evSpeed: 82, drift: 30 },
  { id: 19, type: "wave", name: "Pre-Boss Rush", count: 14, interval: 1.08, evSpeed: 80, drift: 22 },
  { id: 20, type: "boss", name: "Iron Moth", hp: 20, speed: 120, bombInt: 1.15, bombV: 185 },
  { id: 21, type: "wave", name: "Red Wake", count: 10, interval: 1, evSpeed: 86, drift: 24 },
  { id: 22, type: "wave", name: "S-Curve", count: 12, interval: 1.02, evSpeed: 84, drift: 34 },
  { id: 23, type: "wave", name: "Heavy Count", count: 15, interval: 1.08, evSpeed: 82, drift: 20 },
  { id: 24, type: "wave", name: "Narrow Window", count: 11, interval: 0.94, evSpeed: 92, drift: 26 },
  { id: 25, type: "wave", name: "Rolling Tide", count: 13, interval: 1, evSpeed: 86, drift: 32 },
  { id: 26, type: "wave", name: "Slipstream", count: 10, interval: 0.9, evSpeed: 96, drift: 28 },
  { id: 27, type: "wave", name: "Mirror Drift", count: 14, interval: 1.02, evSpeed: 88, drift: 36 },
  { id: 28, type: "wave", name: "Pulse Wave", count: 12, interval: 0.92, evSpeed: 94, drift: 30 },
  { id: 29, type: "wave", name: "Gate Breaker", count: 16, interval: 1.05, evSpeed: 84, drift: 24 },
  { id: 30, type: "boss", name: "Crimson Kite", hp: 22, speed: 135, bombInt: 1.05, bombV: 195 },
  { id: 31, type: "wave", name: "Hot Descent", count: 11, interval: 0.95, evSpeed: 96, drift: 22 },
  { id: 32, type: "wave", name: "Lateral Push", count: 12, interval: 0.96, evSpeed: 94, drift: 38 },
  { id: 33, type: "wave", name: "Meteor Shower", count: 14, interval: 0.98, evSpeed: 92, drift: 26 },
  { id: 34, type: "wave", name: "Quick Step", count: 10, interval: 0.86, evSpeed: 104, drift: 30 },
  { id: 35, type: "wave", name: "Twin Lanes", count: 15, interval: 1, evSpeed: 90, drift: 28 },
  { id: 36, type: "wave", name: "Hard Angle", count: 12, interval: 0.9, evSpeed: 100, drift: 40 },
  { id: 37, type: "wave", name: "Pressure Line", count: 13, interval: 0.88, evSpeed: 102, drift: 32 },
  { id: 38, type: "wave", name: "Fast Weave", count: 14, interval: 0.92, evSpeed: 98, drift: 42 },
  { id: 39, type: "wave", name: "Storm Front", count: 16, interval: 0.96, evSpeed: 94, drift: 30 },
  { id: 40, type: "boss", name: "Violet Fang", hp: 24, speed: 145, bombInt: 1, bombV: 200 },
  { id: 41, type: "wave", name: "Swarm Net", count: 16, interval: 0.98, evSpeed: 92, drift: 28 },
  { id: 42, type: "wave", name: "Drift Field", count: 14, interval: 0.94, evSpeed: 98, drift: 44 },
  { id: 43, type: "wave", name: "Packed Orbit", count: 17, interval: 1, evSpeed: 90, drift: 26 },
  { id: 44, type: "wave", name: "Side Rush", count: 13, interval: 0.86, evSpeed: 106, drift: 38 },
  { id: 45, type: "wave", name: "Thick Belt", count: 18, interval: 1.02, evSpeed: 88, drift: 24 },
  { id: 46, type: "wave", name: "Swing Arc", count: 14, interval: 0.88, evSpeed: 104, drift: 46 },
  { id: 47, type: "wave", name: "Count Pressure", count: 17, interval: 0.96, evSpeed: 96, drift: 32 },
  { id: 48, type: "wave", name: "Fast Scatter", count: 15, interval: 0.84, evSpeed: 110, drift: 36 },
  { id: 49, type: "wave", name: "Last Barrage", count: 18, interval: 0.98, evSpeed: 94, drift: 30 },
  { id: 50, type: "boss", name: "Azure Hammer", hp: 26, speed: 155, bombInt: 0.95, bombV: 205 },
  { id: 51, type: "wave", name: "Razor Rain", count: 14, interval: 0.86, evSpeed: 108, drift: 34 },
  { id: 52, type: "wave", name: "Wide Swing", count: 13, interval: 0.88, evSpeed: 106, drift: 48 },
  { id: 53, type: "wave", name: "Dense Drop", count: 18, interval: 0.96, evSpeed: 98, drift: 28 },
  { id: 54, type: "wave", name: "Viper Lane", count: 15, interval: 0.84, evSpeed: 112, drift: 40 },
  { id: 55, type: "wave", name: "Cross Fire", count: 16, interval: 0.9, evSpeed: 104, drift: 44 },
  { id: 56, type: "wave", name: "Hail Burst", count: 14, interval: 0.8, evSpeed: 116, drift: 36 },
  { id: 57, type: "wave", name: "Heavy Swing", count: 17, interval: 0.92, evSpeed: 102, drift: 46 },
  { id: 58, type: "wave", name: "Tight Stream", count: 15, interval: 0.82, evSpeed: 114, drift: 38 },
  { id: 59, type: "wave", name: "Siege Wave", count: 19, interval: 0.96, evSpeed: 100, drift: 32 },
  { id: 60, type: "boss", name: "Ember Crown", hp: 28, speed: 165, bombInt: 0.92, bombV: 210 },
  { id: 61, type: "wave", name: "Redline", count: 15, interval: 0.82, evSpeed: 114, drift: 40 },
  { id: 62, type: "wave", name: "Big Drift", count: 14, interval: 0.84, evSpeed: 112, drift: 52 },
  { id: 63, type: "wave", name: "Mass Assault", count: 19, interval: 0.94, evSpeed: 102, drift: 34 },
  { id: 64, type: "wave", name: "Fast Veer", count: 16, interval: 0.8, evSpeed: 118, drift: 44 },
  { id: 65, type: "wave", name: "Overcrowd", count: 20, interval: 0.96, evSpeed: 100, drift: 30 },
  { id: 66, type: "wave", name: "Shear Wind", count: 15, interval: 0.78, evSpeed: 120, drift: 50 },
  { id: 67, type: "wave", name: "Hammer Fall", count: 17, interval: 0.84, evSpeed: 114, drift: 42 },
  { id: 68, type: "wave", name: "Knife Edge", count: 16, interval: 0.78, evSpeed: 122, drift: 46 },
  { id: 69, type: "wave", name: "No Mercy", count: 20, interval: 0.92, evSpeed: 106, drift: 38 },
  { id: 70, type: "boss", name: "Night Reaper", hp: 30, speed: 175, bombInt: 0.88, bombV: 215 },
  { id: 71, type: "wave", name: "Iron Rain", count: 17, interval: 0.8, evSpeed: 120, drift: 44 },
  { id: 72, type: "wave", name: "Wide Cut", count: 16, interval: 0.8, evSpeed: 118, drift: 54 },
  { id: 73, type: "wave", name: "Swarm Prime", count: 20, interval: 0.9, evSpeed: 108, drift: 36 },
  { id: 74, type: "wave", name: "Drop Zone", count: 18, interval: 0.78, evSpeed: 124, drift: 46 },
  { id: 75, type: "wave", name: "Max Drift", count: 16, interval: 0.82, evSpeed: 118, drift: 56 },
  { id: 76, type: "wave", name: "Blitz Run", count: 17, interval: 0.76, evSpeed: 126, drift: 42 },
  { id: 77, type: "wave", name: "Crowd Surge", count: 21, interval: 0.92, evSpeed: 106, drift: 34 },
  { id: 78, type: "wave", name: "Lateral Storm", count: 18, interval: 0.78, evSpeed: 124, drift: 52 },
  { id: 79, type: "wave", name: "Break Point", count: 19, interval: 0.8, evSpeed: 122, drift: 48 },
  { id: 80, type: "boss", name: "Phantom Dread", hp: 32, speed: 185, bombInt: 0.85, bombV: 220 },
  { id: 81, type: "wave", name: "Hell Stream", count: 18, interval: 0.76, evSpeed: 126, drift: 46 },
  { id: 82, type: "wave", name: "Saber Drift", count: 17, interval: 0.78, evSpeed: 124, drift: 56 },
  { id: 83, type: "wave", name: "Flood Gate", count: 21, interval: 0.9, evSpeed: 110, drift: 38 },
  { id: 84, type: "wave", name: "Rapid Fall", count: 18, interval: 0.74, evSpeed: 130, drift: 44 },
  { id: 85, type: "wave", name: "Chaos Weave", count: 19, interval: 0.78, evSpeed: 126, drift: 54 },
  { id: 86, type: "wave", name: "Full Pressure", count: 20, interval: 0.82, evSpeed: 120, drift: 48 },
  { id: 87, type: "wave", name: "Meteor Wall", count: 18, interval: 0.72, evSpeed: 132, drift: 42 },
  { id: 88, type: "wave", name: "Wild Swing", count: 19, interval: 0.76, evSpeed: 128, drift: 58 },
  { id: 89, type: "wave", name: "Last Stand", count: 21, interval: 0.86, evSpeed: 116, drift: 46 },
  { id: 90, type: "boss", name: "Void Serpent", hp: 34, speed: 195, bombInt: 0.82, bombV: 225 },
  { id: 91, type: "wave", name: "Apex Drift", count: 19, interval: 0.74, evSpeed: 130, drift: 50 },
  { id: 92, type: "wave", name: "Crimson Storm", count: 20, interval: 0.76, evSpeed: 128, drift: 56 },
  { id: 93, type: "wave", name: "Dense Inferno", count: 22, interval: 0.86, evSpeed: 118, drift: 44 },
  { id: 94, type: "wave", name: "Razor Gale", count: 19, interval: 0.72, evSpeed: 134, drift: 52 },
  { id: 95, type: "wave", name: "Gravity Well", count: 20, interval: 0.74, evSpeed: 132, drift: 58 },
  { id: 96, type: "wave", name: "Final Swarm", count: 22, interval: 0.84, evSpeed: 122, drift: 48 },
  { id: 97, type: "wave", name: "Sky Breaker", count: 20, interval: 0.72, evSpeed: 136, drift: 54 },
  { id: 98, type: "wave", name: "Relentless", count: 21, interval: 0.74, evSpeed: 134, drift: 60 },
  { id: 99, type: "wave", name: "Edge of Void", count: 22, interval: 0.76, evSpeed: 132, drift: 56 },
  { id: 100, type: "boss", name: "Flagship Omega", hp: 38, speed: 210, bombInt: 0.8, bombV: 230 },
];

export const spaceShooterCampaign: LevelCampaign<SpaceLevelData> = {
  gameId: "space-shooter",
  levels: staticLevels("space-shooter", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    return {
      id: `space-shooter-${index}`,
      index,
      difficulty: 10,
      data: generateSector(index),
    };
  },
};

export function levelConfig(index: number): SpaceLevelData {
  return getLevel(spaceShooterCampaign, index).data;
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}
