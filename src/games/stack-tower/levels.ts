/*
 * Campaign data for stack-tower. Levels 1-100 are the legacy handcrafted
 * tuning table from Gaming/stack-tower.js (verbatim); 101+ is the legacy
 * deterministic endless generator (seeded mulberry32, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type StackTowerLevel, clamp, mulberry32, simulateWinRate } from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel {
  id: number;
  target: number;
  baseW: number;
  speed0: number;
  speedInc: number;
  speedMax: number;
  tol: number;
  minW: number;
  regen: number;
  botSkill: number;
}

/* Ported verbatim from Gaming/stack-tower.js (100 handcrafted tunings). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, target: 6, baseW: 210, speed0: 75, speedInc: 5.5, speedMax: 170, tol: 7.8, minW: 10, regen: 14, botSkill: 0.42 },
  { id: 2, target: 6, baseW: 209, speed0: 76, speedInc: 5.6, speedMax: 172, tol: 7.8, minW: 10, regen: 14, botSkill: 0.42 },
  { id: 3, target: 6, baseW: 209, speed0: 77, speedInc: 5.7, speedMax: 174, tol: 7.7, minW: 10, regen: 14, botSkill: 0.43 },
  { id: 4, target: 6, baseW: 208, speed0: 78, speedInc: 5.8, speedMax: 176, tol: 7.7, minW: 10, regen: 14, botSkill: 0.43 },
  { id: 5, target: 7, baseW: 207, speed0: 79, speedInc: 5.9, speedMax: 178, tol: 7.6, minW: 10, regen: 14, botSkill: 0.44 },
  { id: 6, target: 7, baseW: 206, speed0: 80, speedInc: 6, speedMax: 180, tol: 7.6, minW: 10, regen: 14, botSkill: 0.44 },
  { id: 7, target: 7, baseW: 206, speed0: 81, speedInc: 6.8, speedMax: 182, tol: 7.6, minW: 10, regen: 14, botSkill: 0.45 },
  { id: 8, target: 7, baseW: 205, speed0: 82, speedInc: 6.2, speedMax: 183, tol: 7.5, minW: 10, regen: 14, botSkill: 0.45 },
  { id: 9, target: 7, baseW: 204, speed0: 89, speedInc: 6.3, speedMax: 185, tol: 7.5, minW: 10, regen: 14, botSkill: 0.46 },
  { id: 10, target: 9, baseW: 203, speed0: 84, speedInc: 6.5, speedMax: 187, tol: 7.5, minW: 10, regen: 14, botSkill: 0.48 },
  { id: 11, target: 7, baseW: 203, speed0: 85, speedInc: 6.6, speedMax: 201, tol: 7.4, minW: 10, regen: 14, botSkill: 0.47 },
  { id: 12, target: 8, baseW: 202, speed0: 86, speedInc: 6.7, speedMax: 191, tol: 7.4, minW: 10, regen: 14, botSkill: 0.47 },
  { id: 13, target: 8, baseW: 196, speed0: 87, speedInc: 6.8, speedMax: 193, tol: 7.3, minW: 10, regen: 14, botSkill: 0.48 },
  { id: 14, target: 8, baseW: 201, speed0: 87, speedInc: 7.6, speedMax: 195, tol: 7.3, minW: 10, regen: 14, botSkill: 0.48 },
  { id: 15, target: 8, baseW: 200, speed0: 88, speedInc: 7, speedMax: 197, tol: 7.3, minW: 10, regen: 14, botSkill: 0.49 },
  { id: 16, target: 8, baseW: 199, speed0: 89, speedInc: 7.1, speedMax: 199, tol: 7.2, minW: 10, regen: 12, botSkill: 0.49 },
  { id: 17, target: 8, baseW: 198, speed0: 90, speedInc: 7.2, speedMax: 201, tol: 7.2, minW: 10, regen: 12, botSkill: 0.5 },
  { id: 18, target: 8, baseW: 198, speed0: 97, speedInc: 7.3, speedMax: 203, tol: 7.1, minW: 10, regen: 12, botSkill: 0.5 },
  { id: 19, target: 9, baseW: 197, speed0: 92, speedInc: 7.4, speedMax: 205, tol: 7.1, minW: 10, regen: 12, botSkill: 0.51 },
  { id: 20, target: 11, baseW: 196, speed0: 93, speedInc: 7.5, speedMax: 206, tol: 6.9, minW: 10, regen: 12, botSkill: 0.53 },
  { id: 21, target: 9, baseW: 195, speed0: 94, speedInc: 8.3, speedMax: 208, tol: 7, minW: 10, regen: 12, botSkill: 0.52 },
  { id: 22, target: 9, baseW: 195, speed0: 95, speedInc: 7.7, speedMax: 222, tol: 7, minW: 10, regen: 12, botSkill: 0.52 },
  { id: 23, target: 9, baseW: 194, speed0: 96, speedInc: 7.8, speedMax: 212, tol: 7, minW: 10, regen: 12, botSkill: 0.53 },
  { id: 24, target: 9, baseW: 193, speed0: 97, speedInc: 7.9, speedMax: 214, tol: 6.9, minW: 10, regen: 12, botSkill: 0.53 },
  { id: 25, target: 9, baseW: 193, speed0: 98, speedInc: 8, speedMax: 216, tol: 6.9, minW: 8, regen: 12, botSkill: 0.54 },
  { id: 26, target: 10, baseW: 187, speed0: 99, speedInc: 8.2, speedMax: 218, tol: 6.8, minW: 8, regen: 12, botSkill: 0.54 },
  { id: 27, target: 10, baseW: 191, speed0: 106, speedInc: 8.3, speedMax: 220, tol: 6.8, minW: 8, regen: 12, botSkill: 0.55 },
  { id: 28, target: 10, baseW: 190, speed0: 101, speedInc: 9.1, speedMax: 222, tol: 6.8, minW: 8, regen: 12, botSkill: 0.55 },
  { id: 29, target: 10, baseW: 190, speed0: 102, speedInc: 8.5, speedMax: 224, tol: 6.7, minW: 8, regen: 12, botSkill: 0.56 },
  { id: 30, target: 12, baseW: 189, speed0: 103, speedInc: 8.6, speedMax: 226, tol: 6.7, minW: 8, regen: 12, botSkill: 0.58 },
  { id: 31, target: 10, baseW: 188, speed0: 104, speedInc: 8.7, speedMax: 228, tol: 6.6, minW: 8, regen: 12, botSkill: 0.57 },
  { id: 32, target: 10, baseW: 187, speed0: 105, speedInc: 8.8, speedMax: 229, tol: 6.6, minW: 8, regen: 12, botSkill: 0.57 },
  { id: 33, target: 11, baseW: 187, speed0: 106, speedInc: 8.9, speedMax: 243, tol: 6.6, minW: 8, regen: 12, botSkill: 0.58 },
  { id: 34, target: 11, baseW: 186, speed0: 107, speedInc: 9, speedMax: 233, tol: 6.5, minW: 8, regen: 12, botSkill: 0.58 },
  { id: 35, target: 11, baseW: 185, speed0: 108, speedInc: 9.8, speedMax: 235, tol: 6.5, minW: 8, regen: 12, botSkill: 0.58 },
  { id: 36, target: 11, baseW: 185, speed0: 115, speedInc: 9.2, speedMax: 237, tol: 6.5, minW: 8, regen: 10, botSkill: 0.59 },
  { id: 37, target: 11, baseW: 184, speed0: 110, speedInc: 9.3, speedMax: 239, tol: 6.4, minW: 8, regen: 10, botSkill: 0.59 },
  { id: 38, target: 11, baseW: 183, speed0: 111, speedInc: 9.4, speedMax: 241, tol: 6.4, minW: 8, regen: 10, botSkill: 0.6 },
  { id: 39, target: 11, baseW: 177, speed0: 111, speedInc: 9.5, speedMax: 243, tol: 6.3, minW: 8, regen: 10, botSkill: 0.6 },
  { id: 40, target: 14, baseW: 182, speed0: 112, speedInc: 9.6, speedMax: 245, tol: 6.1, minW: 8, regen: 10, botSkill: 0.63 },
  { id: 41, target: 12, baseW: 181, speed0: 113, speedInc: 9.7, speedMax: 247, tol: 6.3, minW: 8, regen: 10, botSkill: 0.61 },
  { id: 42, target: 12, baseW: 180, speed0: 114, speedInc: 10.5, speedMax: 249, tol: 6.2, minW: 8, regen: 10, botSkill: 0.62 },
  { id: 43, target: 12, baseW: 179, speed0: 115, speedInc: 10, speedMax: 251, tol: 6.2, minW: 8, regen: 10, botSkill: 0.62 },
  { id: 44, target: 12, baseW: 179, speed0: 116, speedInc: 10.1, speedMax: 265, tol: 6.1, minW: 8, regen: 10, botSkill: 0.63 },
  { id: 45, target: 12, baseW: 178, speed0: 123, speedInc: 10.2, speedMax: 254, tol: 6.1, minW: 8, regen: 10, botSkill: 0.63 },
  { id: 46, target: 12, baseW: 177, speed0: 118, speedInc: 10.3, speedMax: 256, tol: 6.1, minW: 8, regen: 10, botSkill: 0.64 },
  { id: 47, target: 13, baseW: 177, speed0: 119, speedInc: 10.4, speedMax: 258, tol: 6, minW: 8, regen: 10, botSkill: 0.64 },
  { id: 48, target: 13, baseW: 176, speed0: 120, speedInc: 10.5, speedMax: 260, tol: 6, minW: 8, regen: 10, botSkill: 0.65 },
  { id: 49, target: 13, baseW: 175, speed0: 121, speedInc: 11.3, speedMax: 262, tol: 6, minW: 8, regen: 10, botSkill: 0.65 },
  { id: 50, target: 15, baseW: 174, speed0: 122, speedInc: 10.7, speedMax: 264, tol: 5.9, minW: 8, regen: 10, botSkill: 0.68 },
  { id: 51, target: 13, baseW: 174, speed0: 123, speedInc: 10.8, speedMax: 266, tol: 5.9, minW: 8, regen: 10, botSkill: 0.66 },
  { id: 52, target: 13, baseW: 168, speed0: 124, speedInc: 10.9, speedMax: 268, tol: 5.8, minW: 8, regen: 10, botSkill: 0.67 },
  { id: 53, target: 13, baseW: 172, speed0: 125, speedInc: 11, speedMax: 270, tol: 5.8, minW: 8, regen: 10, botSkill: 0.67 },
  { id: 54, target: 13, baseW: 171, speed0: 132, speedInc: 11.1, speedMax: 272, tol: 5.8, minW: 8, regen: 10, botSkill: 0.68 },
  { id: 55, target: 14, baseW: 171, speed0: 127, speedInc: 11.2, speedMax: 286, tol: 5.7, minW: 8, regen: 10, botSkill: 0.68 },
  { id: 56, target: 14, baseW: 170, speed0: 128, speedInc: 12, speedMax: 276, tol: 5.7, minW: 8, regen: 10, botSkill: 0.69 },
  { id: 57, target: 14, baseW: 169, speed0: 129, speedInc: 11.4, speedMax: 277, tol: 5.7, minW: 8, regen: 10, botSkill: 0.69 },
  { id: 58, target: 14, baseW: 169, speed0: 130, speedInc: 11.5, speedMax: 279, tol: 5.6, minW: 8, regen: 10, botSkill: 0.7 },
  { id: 59, target: 14, baseW: 168, speed0: 131, speedInc: 11.7, speedMax: 281, tol: 5.6, minW: 8, regen: 10, botSkill: 0.7 },
  { id: 60, target: 16, baseW: 167, speed0: 132, speedInc: 11.8, speedMax: 283, tol: 5.3, minW: 7, regen: 10, botSkill: 0.73 },
  { id: 61, target: 14, baseW: 166, speed0: 133, speedInc: 11.9, speedMax: 285, tol: 5.5, minW: 7, regen: 8, botSkill: 0.71 },
  { id: 62, target: 15, baseW: 166, speed0: 134, speedInc: 12, speedMax: 287, tol: 5.5, minW: 7, regen: 8, botSkill: 0.72 },
  { id: 63, target: 15, baseW: 165, speed0: 140, speedInc: 12.8, speedMax: 289, tol: 5.4, minW: 7, regen: 8, botSkill: 0.72 },
  { id: 64, target: 15, baseW: 164, speed0: 135, speedInc: 12.2, speedMax: 291, tol: 5.4, minW: 7, regen: 8, botSkill: 0.73 },
  { id: 65, target: 15, baseW: 158, speed0: 136, speedInc: 12.3, speedMax: 293, tol: 5.3, minW: 7, regen: 8, botSkill: 0.73 },
  { id: 66, target: 15, baseW: 163, speed0: 137, speedInc: 12.4, speedMax: 307, tol: 5.3, minW: 7, regen: 8, botSkill: 0.74 },
  { id: 67, target: 15, baseW: 162, speed0: 138, speedInc: 12.5, speedMax: 297, tol: 5.3, minW: 7, regen: 8, botSkill: 0.74 },
  { id: 68, target: 15, baseW: 161, speed0: 139, speedInc: 12.6, speedMax: 299, tol: 5.2, minW: 7, regen: 8, botSkill: 0.74 },
  { id: 69, target: 16, baseW: 161, speed0: 140, speedInc: 12.7, speedMax: 301, tol: 5.2, minW: 7, regen: 8, botSkill: 0.75 },
  { id: 70, target: 18, baseW: 160, speed0: 141, speedInc: 13.5, speedMax: 302, tol: 5.2, minW: 7, regen: 8, botSkill: 0.77 },
  { id: 71, target: 16, baseW: 159, speed0: 142, speedInc: 12.9, speedMax: 304, tol: 5.1, minW: 7, regen: 8, botSkill: 0.76 },
  { id: 72, target: 16, baseW: 158, speed0: 149, speedInc: 13, speedMax: 306, tol: 5.1, minW: 7, regen: 8, botSkill: 0.76 },
  { id: 73, target: 16, baseW: 158, speed0: 144, speedInc: 13.1, speedMax: 308, tol: 5, minW: 7, regen: 8, botSkill: 0.77 },
  { id: 74, target: 16, baseW: 157, speed0: 145, speedInc: 13.2, speedMax: 310, tol: 5, minW: 7, regen: 8, botSkill: 0.77 },
  { id: 75, target: 16, baseW: 156, speed0: 146, speedInc: 13.3, speedMax: 312, tol: 5, minW: 7, regen: 8, botSkill: 0.78 },
  { id: 76, target: 17, baseW: 155, speed0: 147, speedInc: 13.5, speedMax: 314, tol: 4.9, minW: 7, regen: 8, botSkill: 0.78 },
  { id: 77, target: 17, baseW: 155, speed0: 148, speedInc: 14.3, speedMax: 328, tol: 4.9, minW: 7, regen: 8, botSkill: 0.79 },
  { id: 78, target: 17, baseW: 149, speed0: 149, speedInc: 13.7, speedMax: 318, tol: 4.8, minW: 7, regen: 8, botSkill: 0.79 },
  { id: 79, target: 17, baseW: 153, speed0: 150, speedInc: 13.8, speedMax: 320, tol: 4.8, minW: 7, regen: 8, botSkill: 0.8 },
  { id: 80, target: 19, baseW: 153, speed0: 151, speedInc: 13.9, speedMax: 322, tol: 4.6, minW: 7, regen: 8, botSkill: 0.82 },
  { id: 81, target: 17, baseW: 152, speed0: 158, speedInc: 14, speedMax: 324, tol: 4.7, minW: 7, regen: 8, botSkill: 0.81 },
  { id: 82, target: 17, baseW: 151, speed0: 153, speedInc: 14.1, speedMax: 325, tol: 4.7, minW: 7, regen: 8, botSkill: 0.81 },
  { id: 83, target: 18, baseW: 150, speed0: 154, speedInc: 14.2, speedMax: 327, tol: 4.7, minW: 7, regen: 8, botSkill: 0.82 },
  { id: 84, target: 18, baseW: 150, speed0: 155, speedInc: 15, speedMax: 329, tol: 4.6, minW: 7, regen: 8, botSkill: 0.82 },
  { id: 85, target: 18, baseW: 149, speed0: 156, speedInc: 14.4, speedMax: 331, tol: 4.6, minW: 7, regen: 8, botSkill: 0.83 },
  { id: 86, target: 18, baseW: 148, speed0: 157, speedInc: 14.5, speedMax: 333, tol: 4.5, minW: 7, regen: 6, botSkill: 0.83 },
  { id: 87, target: 18, baseW: 147, speed0: 158, speedInc: 14.6, speedMax: 335, tol: 4.5, minW: 7, regen: 6, botSkill: 0.84 },
  { id: 88, target: 18, baseW: 147, speed0: 158, speedInc: 14.7, speedMax: 349, tol: 4.5, minW: 7, regen: 6, botSkill: 0.84 },
  { id: 89, target: 18, baseW: 146, speed0: 159, speedInc: 14.8, speedMax: 339, tol: 4.4, minW: 7, regen: 6, botSkill: 0.85 },
  { id: 90, target: 21, baseW: 145, speed0: 166, speedInc: 14.9, speedMax: 341, tol: 4.4, minW: 6, regen: 6, botSkill: 0.87 },
  { id: 91, target: 19, baseW: 140, speed0: 161, speedInc: 15.7, speedMax: 343, tol: 4.3, minW: 6, regen: 6, botSkill: 0.86 },
  { id: 92, target: 19, baseW: 144, speed0: 162, speedInc: 15.2, speedMax: 345, tol: 4.3, minW: 6, regen: 6, botSkill: 0.86 },
  { id: 93, target: 19, baseW: 143, speed0: 163, speedInc: 15.3, speedMax: 347, tol: 4.3, minW: 6, regen: 6, botSkill: 0.87 },
  { id: 94, target: 19, baseW: 142, speed0: 164, speedInc: 15.4, speedMax: 348, tol: 4.2, minW: 6, regen: 6, botSkill: 0.87 },
  { id: 95, target: 19, baseW: 142, speed0: 165, speedInc: 15.5, speedMax: 350, tol: 4.2, minW: 6, regen: 6, botSkill: 0.88 },
  { id: 96, target: 19, baseW: 141, speed0: 166, speedInc: 15.6, speedMax: 352, tol: 4.2, minW: 6, regen: 6, botSkill: 0.88 },
  { id: 97, target: 20, baseW: 140, speed0: 167, speedInc: 15.7, speedMax: 354, tol: 4.1, minW: 6, regen: 6, botSkill: 0.89 },
  { id: 98, target: 20, baseW: 139, speed0: 168, speedInc: 16.5, speedMax: 356, tol: 4.1, minW: 6, regen: 6, botSkill: 0.89 },
  { id: 99, target: 20, baseW: 139, speed0: 175, speedInc: 15.9, speedMax: 370, tol: 4, minW: 6, regen: 6, botSkill: 0.9 },
  { id: 100, target: 24, baseW: 138, speed0: 170, speedInc: 16, speedMax: 360, tol: 3.8, minW: 6, regen: 6, botSkill: 0.92 },
];

/** Legacy seed for a campaign level number. */
export function legacySeed(id: number): number {
  return (id * 1103515245 + 12345) >>> 0;
}

function toLevel(entry: LegacyLevel): StackTowerLevel {
  return {
    target: entry.target,
    baseW: entry.baseW,
    speed0: entry.speed0,
    speedInc: entry.speedInc,
    speedMax: entry.speedMax,
    tol: entry.tol,
    minW: entry.minW,
    regen: entry.regen,
    botSkill: entry.botSkill,
    moveLimit: null,
    timeLimit: null,
    layout: "tower",
    seed: legacySeed(entry.id),
    rate: 0.95,
    objective: { type: "target-score", target: entry.target },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* ---- Endless generator 101+: deterministic by level number, fair/playable ----
   Ported from the legacy generator: it scales difficulty past level 100 and
   reuses the win-rate simulation to reject unfair tunings. */
export function generateEndlessLevel(levelNum: number): StackTowerLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum));
  const seed = (n * 1103515245 + 12345) >>> 0;
  const random = mulberry32(seed);
  const extra = Math.min(40, n - CAMPAIGN_LEVELS);
  let level: StackTowerLevel | null = null;
  for (let attempt = 0; attempt < 28; attempt += 1) {
    const t = Math.min(1, extra / 40);
    level = {
      target: Math.min(34, 20 + Math.floor(extra * 0.35) + Math.floor(random() * 3)),
      baseW: Math.max(110, Math.round(145 - t * 20 - random() * 10)),
      speed0: Math.round(150 + t * 40 + random() * 20),
      speedInc: Number((14 + t * 4 + random() * 3).toFixed(1)),
      speedMax: Math.round(320 + t * 70 + random() * 30),
      tol: Number((4.2 - t * 0.8 - random() * 0.4).toFixed(1)),
      minW: 6,
      regen: extra % 15 === 0 ? 8 : 6,
      botSkill: Number((0.82 + Math.min(0.16, t * 0.16)).toFixed(2)),
      moveLimit: null,
      timeLimit: null,
      layout: "tower",
      seed,
      rate: 0,
      endless: true,
      objective: { type: "target-score", target: 1 },
    };
    if (attempt > 8) {
      level.speedMax = Math.round(level.speedMax * 0.96);
      level.baseW = Math.min(160, level.baseW + 4);
      level.tol = Number((level.tol + 0.15).toFixed(1));
    }
    level.rate = simulateWinRate(level);
    if (level.rate >= 0.22) break;
  }
  if (!level) throw new Error("stack-tower: endless generator produced no level");
  level.rate = simulateWinRate(level);
  level.objective = { type: "target-score", target: level.target };
  return level;
}

export const stackTowerCampaign: LevelCampaign<StackTowerLevel> = {
  gameId: "stack-tower",
  levels: staticLevels("stack-tower", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `stack-tower-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): StackTowerLevel {
  return getLevel(stackTowerCampaign, index).data;
}

/** Endless tunings are clamped to the same playable ranges as the legacy table. */
export function isEndlessIndex(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return isEndlessIndex(index) ? `Endless ${index - CAMPAIGN_LEVELS}` : `Level ${clamp(index, 1, CAMPAIGN_LEVELS)}`;
}
