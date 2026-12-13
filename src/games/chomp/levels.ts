/*
 * Campaign data for chomp. Levels 1-100 are the handcrafted table from
 * Gaming/chomp.js; 101+ is the legacy deterministic endless generator
 * (seeded RNG, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type ChompMove,
  type Difficulty,
  applyBite,
  createSeededRandom,
  isPoisonOnly,
  listLegalMoves,
  normalizeWidths,
  remainingCount,
} from "./logic";

export interface ChompLevel {
  name: string;
  rows: number;
  cols: number;
  /** Bottom-to-top row widths; the poison sits at (0, 0). */
  widths: number[];
  ai: Difficulty;
  objective: "win";
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  rows: number;
  cols: number;
  widths: number[];
  ai: string;
  objective: string;
  name: string;
}

export const CAMPAIGN_LEVELS = 100;

const LEGACY_SIZES: ReadonlyArray<{ rows: number; cols: number }> = [
  { rows: 5, cols: 7 },
  { rows: 6, cols: 8 },
  { rows: 7, cols: 9 },
  { rows: 8, cols: 10 },
  { rows: 6, cols: 9 },
  { rows: 7, cols: 10 },
];

/* Ported verbatim from Gaming/chomp.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, rows: 3, cols: 4, widths: [4, 4, 4], ai: "easy", objective: "win", name: "First Bite" },
  { id: 2, rows: 3, cols: 4, widths: [4, 4, 3], ai: "easy", objective: "win", name: "Nibbled Corner" },
  { id: 3, rows: 3, cols: 4, widths: [4, 3, 3], ai: "easy", objective: "win", name: "Step Stool" },
  { id: 4, rows: 3, cols: 4, widths: [4, 4, 2], ai: "easy", objective: "win", name: "High Shelf" },
  { id: 5, rows: 3, cols: 4, widths: [4, 2, 2], ai: "easy", objective: "win", name: "Wide Base" },
  { id: 6, rows: 3, cols: 4, widths: [3, 3, 3], ai: "easy", objective: "win", name: "Square Snack" },
  { id: 7, rows: 3, cols: 4, widths: [4, 3, 1], ai: "easy", objective: "win", name: "Staircase" },
  { id: 8, rows: 3, cols: 4, widths: [4, 2, 1], ai: "easy", objective: "win", name: "Narrow Top" },
  { id: 9, rows: 3, cols: 4, widths: [3, 2, 1], ai: "easy", objective: "win", name: "Neat Steps" },
  { id: 10, rows: 3, cols: 4, widths: [4, 1, 1], ai: "easy", objective: "win", name: "Long Ledge" },
  { id: 11, rows: 4, cols: 5, widths: [5, 5, 5, 5], ai: "easy", objective: "win", name: "Bigger Bar" },
  { id: 12, rows: 4, cols: 5, widths: [5, 5, 5, 3], ai: "easy", objective: "win", name: "Chipped Top" },
  { id: 13, rows: 4, cols: 5, widths: [5, 5, 4, 2], ai: "easy", objective: "win", name: "Four Steps" },
  { id: 14, rows: 4, cols: 5, widths: [5, 4, 4, 4], ai: "easy", objective: "win", name: "Low Bite" },
  { id: 15, rows: 4, cols: 5, widths: [5, 4, 3, 2], ai: "easy", objective: "win", name: "Even Stair" },
  { id: 16, rows: 4, cols: 5, widths: [5, 5, 3, 1], ai: "easy", objective: "win", name: "Tall Chimney" },
  { id: 17, rows: 4, cols: 5, widths: [4, 4, 4, 4], ai: "easy", objective: "win", name: "Trimmed Block" },
  { id: 18, rows: 4, cols: 5, widths: [5, 3, 3, 1], ai: "easy", objective: "win", name: "Two Shelves" },
  { id: 19, rows: 4, cols: 5, widths: [5, 4, 2, 1], ai: "easy", objective: "win", name: "Slide" },
  { id: 20, rows: 4, cols: 5, widths: [5, 2, 2, 2], ai: "easy", objective: "win", name: "Flat Top" },
  { id: 21, rows: 5, cols: 6, widths: [6, 6, 6, 6, 6], ai: "easy", objective: "win", name: "Full Tray" },
  { id: 22, rows: 5, cols: 6, widths: [6, 6, 5, 4, 3], ai: "easy", objective: "win", name: "Gentle Slope" },
  { id: 23, rows: 5, cols: 6, widths: [6, 5, 5, 3, 1], ai: "easy", objective: "win", name: "Broken Steps" },
  { id: 24, rows: 5, cols: 6, widths: [6, 6, 4, 2, 2], ai: "hard", objective: "win", name: "First Test" },
  { id: 25, rows: 5, cols: 6, widths: [5, 5, 5, 5, 5], ai: "easy", objective: "win", name: "Square Tray" },
  { id: 26, rows: 5, cols: 6, widths: [6, 4, 4, 4, 2], ai: "hard", objective: "win", name: "Double Ledge" },
  { id: 27, rows: 5, cols: 6, widths: [6, 5, 4, 3, 2], ai: "hard", objective: "win", name: "Perfect Stair" },
  { id: 28, rows: 5, cols: 6, widths: [6, 6, 6, 2, 1], ai: "hard", objective: "win", name: "High Wall" },
  { id: 29, rows: 5, cols: 6, widths: [5, 4, 3, 2, 1], ai: "hard", objective: "win", name: "Pyramid" },
  { id: 30, rows: 5, cols: 6, widths: [6, 3, 3, 3, 3], ai: "hard", objective: "win", name: "Thick Cap" },
  { id: 31, rows: 5, cols: 7, widths: [7, 7, 7, 7, 7], ai: "hard", objective: "win", name: "Classic Bar" },
  { id: 32, rows: 5, cols: 7, widths: [7, 7, 6, 5, 4], ai: "hard", objective: "win", name: "Slow Ramp" },
  { id: 33, rows: 5, cols: 7, widths: [7, 6, 5, 4, 3], ai: "hard", objective: "win", name: "Seven Steps" },
  { id: 34, rows: 5, cols: 7, widths: [7, 7, 5, 3, 1], ai: "hard", objective: "win", name: "Jagged Edge" },
  { id: 35, rows: 5, cols: 7, widths: [6, 6, 6, 6, 2], ai: "hard", objective: "win", name: "Heavy Top" },
  { id: 36, rows: 5, cols: 7, widths: [7, 5, 5, 2, 2], ai: "hard", objective: "win", name: "Two Towers" },
  { id: 37, rows: 5, cols: 7, widths: [7, 4, 4, 4, 1], ai: "hard", objective: "win", name: "Middle Block" },
  { id: 38, rows: 5, cols: 7, widths: [6, 5, 4, 3, 2], ai: "hard", objective: "win", name: "Trim Stair" },
  { id: 39, rows: 5, cols: 7, widths: [7, 7, 3, 3, 3], ai: "hard", objective: "win", name: "Plateau" },
  { id: 40, rows: 5, cols: 7, widths: [7, 3, 2, 2, 1], ai: "hard", objective: "win", name: "Thin Spine" },
  { id: 41, rows: 6, cols: 7, widths: [7, 7, 7, 7, 7, 7], ai: "hard", objective: "win", name: "Tall Bar" },
  { id: 42, rows: 6, cols: 7, widths: [7, 7, 6, 5, 4, 3], ai: "hard", objective: "win", name: "Long Ramp" },
  { id: 43, rows: 6, cols: 7, widths: [7, 6, 6, 4, 2, 2], ai: "hard", objective: "win", name: "Terraces" },
  { id: 44, rows: 6, cols: 7, widths: [6, 6, 5, 5, 4, 4], ai: "hard", objective: "win", name: "Double Step" },
  { id: 45, rows: 6, cols: 7, widths: [7, 5, 5, 5, 3, 1], ai: "hard", objective: "win", name: "Column" },
  { id: 46, rows: 6, cols: 7, widths: [7, 7, 7, 4, 2, 1], ai: "hard", objective: "win", name: "Fortress" },
  { id: 47, rows: 6, cols: 7, widths: [7, 6, 5, 4, 3, 2], ai: "hard", objective: "win", name: "Six Steps" },
  { id: 48, rows: 6, cols: 7, widths: [6, 5, 4, 3, 2, 1], ai: "hard", objective: "win", name: "Sharp Pyramid" },
  { id: 49, rows: 6, cols: 7, widths: [7, 4, 4, 3, 3, 1], ai: "hard", objective: "win", name: "Notches" },
  { id: 50, rows: 6, cols: 7, widths: [7, 7, 3, 3, 1, 1], ai: "hard", objective: "win", name: "Halfway Mark" },
  { id: 51, rows: 6, cols: 8, widths: [8, 8, 8, 8, 8, 8], ai: "hard", objective: "win", name: "Wide Bar" },
  { id: 52, rows: 6, cols: 8, widths: [8, 7, 6, 5, 4, 3], ai: "hard", objective: "win", name: "Wide Stair" },
  { id: 53, rows: 6, cols: 8, widths: [8, 8, 6, 6, 4, 2], ai: "hard", objective: "win", name: "Big Terraces" },
  { id: 54, rows: 6, cols: 8, widths: [7, 7, 7, 5, 3, 1], ai: "hard", objective: "win", name: "Crown" },
  { id: 55, rows: 6, cols: 8, widths: [8, 6, 6, 4, 4, 2], ai: "hard", objective: "win", name: "Twin Peaks" },
  { id: 56, rows: 6, cols: 8, widths: [8, 8, 5, 5, 2, 2], ai: "hard", objective: "win", name: "Castle Wall" },
  { id: 57, rows: 6, cols: 8, widths: [7, 6, 5, 4, 3, 2], ai: "hard", objective: "win", name: "Lean Stair" },
  { id: 58, rows: 6, cols: 8, widths: [8, 5, 4, 4, 3, 1], ai: "hard", objective: "win", name: "Crooked Tower" },
  { id: 59, rows: 6, cols: 8, widths: [8, 8, 8, 3, 2, 1], ai: "hard", objective: "win", name: "Heavy Ledge" },
  { id: 60, rows: 6, cols: 8, widths: [6, 6, 4, 4, 2, 2], ai: "hard", objective: "win", name: "Even Blocks" },
  { id: 61, rows: 7, cols: 8, widths: [8, 8, 8, 8, 8, 8, 8], ai: "hard", objective: "win", name: "Grand Bar" },
  { id: 62, rows: 7, cols: 8, widths: [8, 7, 7, 6, 5, 4, 3], ai: "hard", objective: "win", name: "Grand Ramp" },
  { id: 63, rows: 7, cols: 8, widths: [8, 8, 6, 6, 4, 4, 2], ai: "hard", objective: "win", name: "Grand Terrace" },
  { id: 64, rows: 7, cols: 8, widths: [7, 7, 6, 5, 4, 3, 2], ai: "hard", objective: "win", name: "Seven Stair" },
  { id: 65, rows: 7, cols: 8, widths: [8, 6, 6, 5, 3, 2, 1], ai: "hard", objective: "win", name: "Split Peak" },
  { id: 66, rows: 7, cols: 8, widths: [8, 8, 7, 5, 3, 2, 1], ai: "hard", objective: "win", name: "Fortress Peak" },
  { id: 67, rows: 7, cols: 8, widths: [8, 5, 5, 5, 4, 2, 1], ai: "hard", objective: "win", name: "Thick Waist" },
  { id: 68, rows: 7, cols: 8, widths: [7, 6, 5, 4, 3, 2, 1], ai: "hard", objective: "win", name: "Perfect Seven" },
  { id: 69, rows: 7, cols: 8, widths: [8, 8, 4, 4, 4, 2, 2], ai: "hard", objective: "win", name: "Double Plateau" },
  { id: 70, rows: 7, cols: 8, widths: [8, 7, 5, 3, 2, 2, 1], ai: "hard", objective: "win", name: "Crag" },
  { id: 71, rows: 7, cols: 9, widths: [9, 9, 9, 9, 9, 9, 9], ai: "hard", objective: "win", name: "Royal Bar" },
  { id: 72, rows: 7, cols: 9, widths: [9, 8, 7, 6, 5, 4, 3], ai: "hard", objective: "win", name: "Royal Stair" },
  { id: 73, rows: 7, cols: 9, widths: [9, 9, 7, 7, 5, 3, 1], ai: "hard", objective: "win", name: "Royal Steps" },
  { id: 74, rows: 7, cols: 9, widths: [8, 8, 7, 6, 5, 4, 2], ai: "hard", objective: "win", name: "Narrow Crown" },
  { id: 75, rows: 7, cols: 9, widths: [9, 7, 6, 6, 4, 2, 2], ai: "hard", objective: "win", name: "Banner" },
  { id: 76, rows: 7, cols: 9, widths: [9, 9, 8, 5, 4, 2, 1], ai: "hard", objective: "win", name: "Keep" },
  { id: 77, rows: 7, cols: 9, widths: [9, 6, 6, 5, 5, 3, 1], ai: "hard", objective: "win", name: "Twin Bastions" },
  { id: 78, rows: 7, cols: 9, widths: [8, 7, 6, 5, 4, 3, 2], ai: "hard", objective: "win", name: "Tight Stair" },
  { id: 79, rows: 7, cols: 9, widths: [9, 8, 5, 5, 2, 2, 1], ai: "hard", objective: "win", name: "Gatehouse" },
  { id: 80, rows: 7, cols: 9, widths: [9, 5, 4, 4, 3, 2, 1], ai: "hard", objective: "win", name: "Needle" },
  { id: 81, rows: 8, cols: 9, widths: [9, 9, 9, 9, 9, 9, 9, 9], ai: "hard", objective: "win", name: "Titan Bar" },
  { id: 82, rows: 8, cols: 9, widths: [9, 8, 7, 7, 6, 5, 4, 3], ai: "hard", objective: "win", name: "Titan Ramp" },
  { id: 83, rows: 8, cols: 9, widths: [9, 9, 8, 6, 5, 3, 2, 1], ai: "hard", objective: "win", name: "Titan Crest" },
  { id: 84, rows: 8, cols: 9, widths: [8, 8, 7, 6, 5, 4, 3, 2], ai: "hard", objective: "win", name: "Inner Stair" },
  { id: 85, rows: 8, cols: 9, widths: [9, 7, 7, 6, 4, 4, 2, 1], ai: "hard", objective: "win", name: "Fortress Steps" },
  { id: 86, rows: 8, cols: 9, widths: [9, 9, 6, 6, 4, 4, 2, 2], ai: "hard", objective: "win", name: "Layer Cake" },
  { id: 87, rows: 8, cols: 9, widths: [9, 8, 6, 5, 4, 3, 2, 1], ai: "hard", objective: "win", name: "Steep Descent" },
  { id: 88, rows: 8, cols: 9, widths: [8, 7, 6, 5, 4, 3, 2, 1], ai: "hard", objective: "win", name: "Perfect Eight" },
  { id: 89, rows: 8, cols: 9, widths: [9, 9, 9, 5, 4, 3, 1, 1], ai: "hard", objective: "win", name: "Citadel" },
  { id: 90, rows: 8, cols: 9, widths: [9, 6, 5, 5, 4, 3, 2, 1], ai: "hard", objective: "win", name: "Spire" },
  { id: 91, rows: 8, cols: 10, widths: [10, 10, 10, 10, 10, 10, 10, 10], ai: "hard", objective: "win", name: "Final Board" },
  { id: 92, rows: 8, cols: 10, widths: [10, 9, 8, 7, 6, 5, 4, 3], ai: "hard", objective: "win", name: "Grand Stair" },
  { id: 93, rows: 8, cols: 10, widths: [10, 10, 8, 8, 6, 4, 2, 2], ai: "hard", objective: "win", name: "Grand Terrace" },
  { id: 94, rows: 8, cols: 10, widths: [9, 9, 8, 7, 6, 5, 4, 3], ai: "hard", objective: "win", name: "Trimmed Grand" },
  { id: 95, rows: 8, cols: 10, widths: [10, 8, 7, 7, 5, 4, 2, 1], ai: "hard", objective: "win", name: "Broken Crown" },
  { id: 96, rows: 8, cols: 10, widths: [10, 10, 7, 6, 5, 3, 2, 1], ai: "hard", objective: "win", name: "Summit" },
  { id: 97, rows: 8, cols: 10, widths: [10, 7, 7, 6, 5, 4, 3, 1], ai: "hard", objective: "win", name: "Iron Stair" },
  { id: 98, rows: 8, cols: 10, widths: [9, 8, 7, 6, 5, 4, 3, 2], ai: "hard", objective: "win", name: "Master Stair" },
  { id: 99, rows: 8, cols: 10, widths: [10, 9, 7, 5, 4, 3, 2, 1], ai: "hard", objective: "win", name: "Last Ascent" },
  { id: 100, rows: 8, cols: 10, widths: [10, 8, 6, 5, 4, 3, 2, 1], ai: "hard", objective: "win", name: "Poison Master" },
];

function toLevel(entry: LegacyLevel): ChompLevel {
  return {
    name: entry.name,
    rows: entry.rows,
    cols: entry.cols,
    widths: [...entry.widths],
    ai: entry.ai === "easy" ? "easy" : "hard",
    objective: "win",
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, 1 + Math.floor((index - 1) / 10)));
}

/**
 * Legacy endless generator, ported 1:1 with the seeded mulberry32 RNG:
 * start from a full tray, apply a few deterministic bites, then pick the AI.
 */
export function generateEndlessLevel(levelNumber: number): ChompLevel {
  const endlessIndex = levelNumber - CAMPAIGN_LEVELS; // 1-based endless index
  const random = createSeededRandom(levelNumber * 2654435761);
  const size = LEGACY_SIZES[Math.floor(random() * LEGACY_SIZES.length)] ?? {
    rows: 5,
    cols: 7,
  };
  const { rows, cols } = size;

  let widths = Array.from({ length: rows }, () => cols);
  const bites =
    1 + Math.floor(random() * Math.min(4 + Math.floor(endlessIndex / 8), rows + cols - 2));
  for (let i = 0; i < bites; i += 1) {
    const moves: ChompMove[] = listLegalMoves(widths, true);
    if (moves.length <= 2) break;
    const pick = moves[Math.floor(random() * moves.length)];
    if (!pick) break;
    const next = applyBite(widths, pick.r, pick.c);
    if (!isPoisonOnly(next) && remainingCount(next) >= 3) widths = next;
  }

  widths = normalizeWidths(widths, rows, cols);
  if (isPoisonOnly(widths)) widths = Array.from({ length: rows }, () => cols);

  const ai: Difficulty =
    random() < Math.min(0.25 + endlessIndex * 0.01, 0.75)
      ? "hard"
      : endlessIndex % 3 === 0
        ? "easy"
        : "hard";

  return {
    name: `Endless ${endlessIndex}`,
    rows,
    cols,
    widths,
    ai,
    objective: "win",
    endless: true,
  };
}

export const chompCampaign: LevelCampaign<ChompLevel> = {
  gameId: "chomp",
  levels: staticLevels("chomp", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `chomp-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): ChompLevel {
  return getLevel(chompCampaign, index).data;
}
