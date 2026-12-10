/*
 * Campaign data for bowling. Levels 1-100 are the handcrafted LEVELS table
 * ported verbatim from Gaming/bowling.js; 101+ is the legacy deterministic
 * endless generator (seeded LCG, never Math.random()).
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { clamp, lcg, type BowlingLevelData } from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyBowlingLevel {
  id: number;
  name: string;
  target: number;
  ai: { skill: number; errX: number; errP: number; hook: number };
  arena: { oil: number; bite: number };
}

/* Ported verbatim from the LEVELS table in Gaming/bowling.js. */
const LEGACY_LEVELS: readonly LegacyBowlingLevel[] = [
  { id: 1, name: "Open Lanes", target: 40, ai: { skill: 0.08, errX: 60, errP: 0.32, hook: 0 }, arena: { oil: 1, bite: 0.9 } },
  { id: 2, name: "First Spare", target: 55, ai: { skill: 0.1, errX: 56, errP: 0.3, hook: 0.02 }, arena: { oil: 1, bite: 0.92 } },
  { id: 3, name: "Straight Shot", target: 65, ai: { skill: 0.12, errX: 52, errP: 0.28, hook: 0.02 }, arena: { oil: 1, bite: 0.94 } },
  { id: 4, name: "Pocket Practice", target: 70, ai: { skill: 0.14, errX: 48, errP: 0.27, hook: 0.04 }, arena: { oil: 1, bite: 0.96 } },
  { id: 5, name: "Light Oil", target: 75, ai: { skill: 0.16, errX: 46, errP: 0.26, hook: 0.04 }, arena: { oil: 0.96, bite: 1 } },
  { id: 6, name: "Pin Scatter", target: 80, ai: { skill: 0.18, errX: 44, errP: 0.25, hook: 0.05 }, arena: { oil: 0.98, bite: 1 } },
  { id: 7, name: "Lane Warmup", target: 85, ai: { skill: 0.2, errX: 42, errP: 0.24, hook: 0.05 }, arena: { oil: 1, bite: 1 } },
  { id: 8, name: "Steady Roll", target: 90, ai: { skill: 0.22, errX: 40, errP: 0.23, hook: 0.06 }, arena: { oil: 1.02, bite: 1 } },
  { id: 9, name: "Corner Pin", target: 95, ai: { skill: 0.24, errX: 38, errP: 0.22, hook: 0.06 }, arena: { oil: 1.02, bite: 1.02 } },
  { id: 10, name: "First Match", target: 100, ai: { skill: 0.26, errX: 36, errP: 0.21, hook: 0.08 }, arena: { oil: 1.04, bite: 1.02 } },
  { id: 11, name: "Alley Rookie", target: 100, ai: { skill: 0.28, errX: 34, errP: 0.2, hook: 0.08 }, arena: { oil: 1.04, bite: 1.04 } },
  { id: 12, name: "Clean Frames", target: 105, ai: { skill: 0.3, errX: 33, errP: 0.2, hook: 0.08 }, arena: { oil: 1, bite: 1.05 } },
  { id: 13, name: "Double Trouble", target: 105, ai: { skill: 0.31, errX: 32, errP: 0.19, hook: 0.1 }, arena: { oil: 1, bite: 1.05 } },
  { id: 14, name: "Oil Slick", target: 110, ai: { skill: 0.32, errX: 31, errP: 0.19, hook: 0.1 }, arena: { oil: 1.1, bite: 0.96 } },
  { id: 15, name: "Hook Lesson", target: 110, ai: { skill: 0.33, errX: 30, errP: 0.18, hook: 0.12 }, arena: { oil: 1.06, bite: 1.08 } },
  { id: 16, name: "Split Watch", target: 115, ai: { skill: 0.34, errX: 29, errP: 0.18, hook: 0.12 }, arena: { oil: 1.04, bite: 1.06 } },
  { id: 17, name: "Mid Lane", target: 115, ai: { skill: 0.35, errX: 28, errP: 0.17, hook: 0.12 }, arena: { oil: 1.02, bite: 1.06 } },
  { id: 18, name: "Spare Hunt", target: 120, ai: { skill: 0.36, errX: 27, errP: 0.17, hook: 0.14 }, arena: { oil: 1.02, bite: 1.06 } },
  { id: 19, name: "Dry Boards", target: 120, ai: { skill: 0.37, errX: 27, errP: 0.16, hook: 0.14 }, arena: { oil: 0.92, bite: 1.12 } },
  { id: 20, name: "League Night", target: 125, ai: { skill: 0.38, errX: 26, errP: 0.16, hook: 0.14 }, arena: { oil: 1, bite: 1.08 } },
  { id: 21, name: "Pin Deck", target: 125, ai: { skill: 0.39, errX: 25, errP: 0.16, hook: 0.15 }, arena: { oil: 1, bite: 1.08 } },
  { id: 22, name: "Fast Approach", target: 130, ai: { skill: 0.4, errX: 24, errP: 0.15, hook: 0.15 }, arena: { oil: 0.98, bite: 1.1 } },
  { id: 23, name: "Gutter Guard", target: 130, ai: { skill: 0.41, errX: 24, errP: 0.15, hook: 0.15 }, arena: { oil: 1.06, bite: 1 } },
  { id: 24, name: "Seven-Ten Scare", target: 132, ai: { skill: 0.42, errX: 23, errP: 0.15, hook: 0.16 }, arena: { oil: 1.04, bite: 1.04 } },
  { id: 25, name: "House Shot", target: 135, ai: { skill: 0.43, errX: 22, errP: 0.14, hook: 0.16 }, arena: { oil: 1, bite: 1.1 } },
  { id: 26, name: "Amateur Cup", target: 135, ai: { skill: 0.44, errX: 22, errP: 0.14, hook: 0.16 }, arena: { oil: 1, bite: 1.1 } },
  { id: 27, name: "Back End Bite", target: 138, ai: { skill: 0.45, errX: 21, errP: 0.14, hook: 0.17 }, arena: { oil: 0.94, bite: 1.16 } },
  { id: 28, name: "Heavy Oil", target: 138, ai: { skill: 0.46, errX: 21, errP: 0.13, hook: 0.17 }, arena: { oil: 1.14, bite: 0.94 } },
  { id: 29, name: "Pocket Angle", target: 140, ai: { skill: 0.47, errX: 20, errP: 0.13, hook: 0.18 }, arena: { oil: 1.02, bite: 1.1 } },
  { id: 30, name: "Spin Control", target: 140, ai: { skill: 0.48, errX: 20, errP: 0.13, hook: 0.18 }, arena: { oil: 1.06, bite: 1.08 } },
  { id: 31, name: "Frame Builder", target: 142, ai: { skill: 0.49, errX: 19, errP: 0.13, hook: 0.18 }, arena: { oil: 1, bite: 1.1 } },
  { id: 32, name: "Clean Sheet", target: 145, ai: { skill: 0.5, errX: 19, errP: 0.12, hook: 0.19 }, arena: { oil: 1, bite: 1.1 } },
  { id: 33, name: "Bumperless", target: 145, ai: { skill: 0.51, errX: 18, errP: 0.12, hook: 0.19 }, arena: { oil: 1.08, bite: 1.02 } },
  { id: 34, name: "Strike Line", target: 148, ai: { skill: 0.52, errX: 18, errP: 0.12, hook: 0.2 }, arena: { oil: 1, bite: 1.12 } },
  { id: 35, name: "Messenger Pin", target: 150, ai: { skill: 0.53, errX: 17, errP: 0.12, hook: 0.2 }, arena: { oil: 1.02, bite: 1.12 } },
  { id: 36, name: "Alley Echo", target: 150, ai: { skill: 0.54, errX: 17, errP: 0.11, hook: 0.2 }, arena: { oil: 1.04, bite: 1.1 } },
  { id: 37, name: "Pressure Frame", target: 152, ai: { skill: 0.55, errX: 16, errP: 0.11, hook: 0.21 }, arena: { oil: 1.04, bite: 1.1 } },
  { id: 38, name: "Lane Shift", target: 154, ai: { skill: 0.56, errX: 16, errP: 0.11, hook: 0.21 }, arena: { oil: 1.1, bite: 1 } },
  { id: 39, name: "Night Match", target: 155, ai: { skill: 0.57, errX: 15, errP: 0.11, hook: 0.22 }, arena: { oil: 1, bite: 1.14 } },
  { id: 40, name: "Amateur Final", target: 158, ai: { skill: 0.58, errX: 15, errP: 0.1, hook: 0.22 }, arena: { oil: 1, bite: 1.12 } },
  { id: 41, name: "League Opener", target: 158, ai: { skill: 0.59, errX: 15, errP: 0.1, hook: 0.22 }, arena: { oil: 1.02, bite: 1.12 } },
  { id: 42, name: "Oil Pattern A", target: 160, ai: { skill: 0.6, errX: 14, errP: 0.1, hook: 0.22 }, arena: { oil: 1.12, bite: 0.98 } },
  { id: 43, name: "Oil Pattern B", target: 160, ai: { skill: 0.61, errX: 14, errP: 0.1, hook: 0.23 }, arena: { oil: 0.94, bite: 1.16 } },
  { id: 44, name: "Spare Master", target: 162, ai: { skill: 0.62, errX: 14, errP: 0.1, hook: 0.23 }, arena: { oil: 1.04, bite: 1.1 } },
  { id: 45, name: "Strike Chase", target: 164, ai: { skill: 0.63, errX: 13, errP: 0.09, hook: 0.23 }, arena: { oil: 1, bite: 1.14 } },
  { id: 46, name: "Split Conversion", target: 165, ai: { skill: 0.64, errX: 13, errP: 0.09, hook: 0.24 }, arena: { oil: 1.06, bite: 1.08 } },
  { id: 47, name: "Power Roll", target: 166, ai: { skill: 0.65, errX: 13, errP: 0.09, hook: 0.24 }, arena: { oil: 0.96, bite: 1.18 } },
  { id: 48, name: "Finesse Roll", target: 168, ai: { skill: 0.66, errX: 12, errP: 0.09, hook: 0.24 }, arena: { oil: 1.08, bite: 1.04 } },
  { id: 49, name: "Lane Captain", target: 170, ai: { skill: 0.67, errX: 12, errP: 0.09, hook: 0.25 }, arena: { oil: 1.02, bite: 1.12 } },
  { id: 50, name: "Halfway Hero", target: 172, ai: { skill: 0.68, errX: 12, errP: 0.08, hook: 0.25 }, arena: { oil: 1, bite: 1.14 } },
  { id: 51, name: "League Pressure", target: 172, ai: { skill: 0.69, errX: 12, errP: 0.08, hook: 0.25 }, arena: { oil: 1.04, bite: 1.1 } },
  { id: 52, name: "Ten Pin Test", target: 174, ai: { skill: 0.7, errX: 11, errP: 0.08, hook: 0.26 }, arena: { oil: 1, bite: 1.14 } },
  { id: 53, name: "Kingpin Row", target: 176, ai: { skill: 0.71, errX: 11, errP: 0.08, hook: 0.26 }, arena: { oil: 1.06, bite: 1.08 } },
  { id: 54, name: "Dry Heat", target: 176, ai: { skill: 0.72, errX: 11, errP: 0.08, hook: 0.26 }, arena: { oil: 0.9, bite: 1.2 } },
  { id: 55, name: "League Final", target: 178, ai: { skill: 0.73, errX: 11, errP: 0.08, hook: 0.26 }, arena: { oil: 1, bite: 1.14 } },
  { id: 56, name: "Pro Trial", target: 180, ai: { skill: 0.74, errX: 10, errP: 0.07, hook: 0.27 }, arena: { oil: 1.02, bite: 1.14 } },
  { id: 57, name: "Pro Approach", target: 182, ai: { skill: 0.75, errX: 10, errP: 0.07, hook: 0.27 }, arena: { oil: 1.04, bite: 1.12 } },
  { id: 58, name: "Oil Wall", target: 182, ai: { skill: 0.76, errX: 10, errP: 0.07, hook: 0.27 }, arena: { oil: 1.16, bite: 0.96 } },
  { id: 59, name: "Sharp Hook", target: 184, ai: { skill: 0.76, errX: 10, errP: 0.07, hook: 0.28 }, arena: { oil: 0.96, bite: 1.2 } },
  { id: 60, name: "Pro Circuit", target: 185, ai: { skill: 0.77, errX: 9, errP: 0.07, hook: 0.28 }, arena: { oil: 1, bite: 1.16 } },
  { id: 61, name: "Arena Lights", target: 186, ai: { skill: 0.78, errX: 9, errP: 0.07, hook: 0.28 }, arena: { oil: 1.02, bite: 1.16 } },
  { id: 62, name: "Crowd Noise", target: 188, ai: { skill: 0.78, errX: 9, errP: 0.07, hook: 0.28 }, arena: { oil: 1.06, bite: 1.1 } },
  { id: 63, name: "Precision Line", target: 188, ai: { skill: 0.79, errX: 9, errP: 0.06, hook: 0.29 }, arena: { oil: 1, bite: 1.18 } },
  { id: 64, name: "Power House", target: 190, ai: { skill: 0.79, errX: 9, errP: 0.06, hook: 0.29 }, arena: { oil: 0.94, bite: 1.22 } },
  { id: 65, name: "Pro Duel", target: 192, ai: { skill: 0.8, errX: 8, errP: 0.06, hook: 0.29 }, arena: { oil: 1, bite: 1.18 } },
  { id: 66, name: "Slick Track", target: 192, ai: { skill: 0.8, errX: 8, errP: 0.06, hook: 0.3 }, arena: { oil: 1.14, bite: 1 } },
  { id: 67, name: "Late Break", target: 194, ai: { skill: 0.81, errX: 8, errP: 0.06, hook: 0.3 }, arena: { oil: 1.08, bite: 1.12 } },
  { id: 68, name: "Full Rack", target: 195, ai: { skill: 0.81, errX: 8, errP: 0.06, hook: 0.3 }, arena: { oil: 1, bite: 1.18 } },
  { id: 69, name: "Pin Storm", target: 196, ai: { skill: 0.82, errX: 8, errP: 0.06, hook: 0.3 }, arena: { oil: 0.98, bite: 1.2 } },
  { id: 70, name: "Pro Final", target: 198, ai: { skill: 0.82, errX: 7, errP: 0.06, hook: 0.3 }, arena: { oil: 1.02, bite: 1.18 } },
  { id: 71, name: "Master Class", target: 200, ai: { skill: 0.83, errX: 7, errP: 0.05, hook: 0.31 }, arena: { oil: 1, bite: 1.2 } },
  { id: 72, name: "Iron Nerves", target: 200, ai: { skill: 0.83, errX: 7, errP: 0.05, hook: 0.31 }, arena: { oil: 1.06, bite: 1.14 } },
  { id: 73, name: "Tough Oil", target: 202, ai: { skill: 0.84, errX: 7, errP: 0.05, hook: 0.31 }, arena: { oil: 1.18, bite: 0.98 } },
  { id: 74, name: "Dry Thunder", target: 204, ai: { skill: 0.84, errX: 7, errP: 0.05, hook: 0.32 }, arena: { oil: 0.9, bite: 1.24 } },
  { id: 75, name: "Master Duel", target: 205, ai: { skill: 0.85, errX: 7, errP: 0.05, hook: 0.32 }, arena: { oil: 1, bite: 1.2 } },
  { id: 76, name: "Frame by Frame", target: 206, ai: { skill: 0.85, errX: 6, errP: 0.05, hook: 0.32 }, arena: { oil: 1.04, bite: 1.16 } },
  { id: 77, name: "No Mercy", target: 208, ai: { skill: 0.86, errX: 6, errP: 0.05, hook: 0.32 }, arena: { oil: 1.02, bite: 1.2 } },
  { id: 78, name: "Pinpoint", target: 210, ai: { skill: 0.86, errX: 6, errP: 0.05, hook: 0.33 }, arena: { oil: 1, bite: 1.22 } },
  { id: 79, name: "Crank Shot", target: 210, ai: { skill: 0.87, errX: 6, errP: 0.04, hook: 0.33 }, arena: { oil: 0.96, bite: 1.24 } },
  { id: 80, name: "Master Final", target: 212, ai: { skill: 0.87, errX: 6, errP: 0.04, hook: 0.33 }, arena: { oil: 1, bite: 1.22 } },
  { id: 81, name: "Champion Gate", target: 214, ai: { skill: 0.88, errX: 6, errP: 0.04, hook: 0.33 }, arena: { oil: 1.04, bite: 1.18 } },
  { id: 82, name: "Arena Pro", target: 215, ai: { skill: 0.88, errX: 5, errP: 0.04, hook: 0.34 }, arena: { oil: 1.02, bite: 1.2 } },
  { id: 83, name: "Cold Oil", target: 216, ai: { skill: 0.89, errX: 5, errP: 0.04, hook: 0.34 }, arena: { oil: 1.18, bite: 1 } },
  { id: 84, name: "Hot Lanes", target: 218, ai: { skill: 0.89, errX: 5, errP: 0.04, hook: 0.34 }, arena: { oil: 0.92, bite: 1.24 } },
  { id: 85, name: "Champion Duel", target: 220, ai: { skill: 0.9, errX: 5, errP: 0.04, hook: 0.34 }, arena: { oil: 1, bite: 1.22 } },
  { id: 86, name: "Grand Series", target: 222, ai: { skill: 0.9, errX: 5, errP: 0.04, hook: 0.35 }, arena: { oil: 1.06, bite: 1.18 } },
  { id: 87, name: "Pressure Cooker", target: 224, ai: { skill: 0.91, errX: 5, errP: 0.04, hook: 0.35 }, arena: { oil: 1, bite: 1.24 } },
  { id: 88, name: "Elite Oil", target: 225, ai: { skill: 0.91, errX: 4, errP: 0.03, hook: 0.35 }, arena: { oil: 1.14, bite: 1.06 } },
  { id: 89, name: "Elite Dry", target: 226, ai: { skill: 0.92, errX: 4, errP: 0.03, hook: 0.35 }, arena: { oil: 0.92, bite: 1.26 } },
  { id: 90, name: "Champion Run", target: 228, ai: { skill: 0.92, errX: 4, errP: 0.03, hook: 0.36 }, arena: { oil: 1, bite: 1.24 } },
  { id: 91, name: "Clutch Spare", target: 230, ai: { skill: 0.92, errX: 4, errP: 0.03, hook: 0.36 }, arena: { oil: 1.04, bite: 1.2 } },
  { id: 92, name: "Strike Storm", target: 232, ai: { skill: 0.93, errX: 4, errP: 0.03, hook: 0.36 }, arena: { oil: 0.98, bite: 1.26 } },
  { id: 93, name: "Golden Frame", target: 234, ai: { skill: 0.93, errX: 4, errP: 0.03, hook: 0.36 }, arena: { oil: 1.02, bite: 1.22 } },
  { id: 94, name: "Champion Final", target: 236, ai: { skill: 0.94, errX: 3, errP: 0.03, hook: 0.37 }, arena: { oil: 1, bite: 1.24 } },
  { id: 95, name: "Legend Entry", target: 238, ai: { skill: 0.94, errX: 3, errP: 0.03, hook: 0.37 }, arena: { oil: 1.06, bite: 1.18 } },
  { id: 96, name: "Legend Oil", target: 240, ai: { skill: 0.95, errX: 3, errP: 0.02, hook: 0.37 }, arena: { oil: 1.16, bite: 1.04 } },
  { id: 97, name: "Legend Dry", target: 242, ai: { skill: 0.95, errX: 3, errP: 0.02, hook: 0.38 }, arena: { oil: 0.9, bite: 1.28 } },
  { id: 98, name: "Perfect Pace", target: 245, ai: { skill: 0.96, errX: 3, errP: 0.02, hook: 0.38 }, arena: { oil: 1, bite: 1.26 } },
  { id: 99, name: "Almost Perfect", target: 250, ai: { skill: 0.97, errX: 2, errP: 0.02, hook: 0.38 }, arena: { oil: 1.02, bite: 1.24 } },
  { id: 100, name: "Perfect Game", target: 260, ai: { skill: 0.98, errX: 2, errP: 0.02, hook: 0.4 }, arena: { oil: 1, bite: 1.28 } },
];

function toLevel(entry: LegacyBowlingLevel): BowlingLevelData {
  return {
    name: entry.name,
    target: entry.target,
    ai: { ...entry.ai },
    arena: { ...entry.arena },
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

const ENDLESS_NAMES = [
  "Endless League",
  "Endless Oil",
  "Endless Dry",
  "Endless Duel",
  "Endless Pro",
  "Endless Master",
] as const;

/**
 * Legacy endless generator, ported 1:1: the seed comes from the level number,
 * so level 101+ is always the same challenge.
 */
export function generateEndless(index: number): BowlingLevelData {
  const n = Math.max(101, Math.floor(index));
  const k = Math.max(1, n - 100);
  const seed = (n * 1103515245 + 12345) >>> 0;
  const random = lcg(seed);
  const wave = Math.floor((k - 1) / 10);
  const target = Math.min(285, 180 + Math.floor(k * 1.1) + Math.floor(random() * 18) + wave * 2);
  const skill = clamp(0.55 + k * 0.0025 + random() * 0.08, 0.55, 0.99);
  const errX = clamp(18 - k * 0.04 + random() * 4, 2, 20);
  const errP = clamp(0.12 - k * 0.0004 + random() * 0.02, 0.015, 0.14);
  const hook = clamp(0.18 + (k % 7) * 0.015 + random() * 0.05, 0.18, 0.45);
  const oil = clamp(0.88 + random() * 0.32, 0.88, 1.22);
  const bite = clamp(0.96 + random() * 0.34, 0.96, 1.32);
  return {
    name: `${ENDLESS_NAMES[k % ENDLESS_NAMES.length] ?? "Endless"} ${n}`,
    target,
    ai: { skill, errX, errP, hook },
    arena: { oil, bite },
    endless: true,
  };
}

export const bowlingCampaign: LevelCampaign<BowlingLevelData> = defineCampaign({
  gameId: "bowling",
  levels: staticLevels("bowling", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `bowling-${index}`,
      index,
      difficulty: 10,
      data: generateEndless(index),
    };
  },
});

export function levelConfig(index: number): BowlingLevelData {
  return getLevel(bowlingCampaign, index).data;
}
