/*
 * Campaign data for motorcycle-simulator. Levels 1-100 are the legacy
 * handcrafted missions from Gaming/motorcycle-simulator.js (the LEVELS table
 * and its reference-bot LEVEL_PAR, verbatim); 101+ is the legacy deterministic
 * endless generator (seeded by level number, never Math.random()).
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_LEVELS, type MotorcycleLevel, levelSeed } from "./logic";

export { CAMPAIGN_LEVELS };

/** [name, target, time, traffic, speed, coinChance, note?] - the legacy lv() rows. */
type LegacyRow = readonly [
  name: string,
  target: number,
  time: number,
  traffic: number,
  speed: number,
  coin: number,
  note?: string,
];

/* Ported verbatim from the 100 handcrafted missions in the legacy file. */
const LEGACY_ROWS: readonly LegacyRow[] = [
  ["First Ride", 40, 18, 0.7, 0.85, 0.4, "Tutorial: one obstacle, wide gap. Chase the score target."],
  ["Warm-Up Lap", 48, 19, 0.72, 0.87, 0.4],
  ["Weave", 56, 20, 0.74, 0.88, 0.39],
  ["Coin Line", 64, 21, 0.76, 0.9, 0.42, "Lots of coins: grab them while the road is clear."],
  ["Side Street", 72, 22, 0.78, 0.91, 0.38],
  ["First Traffic", 80, 23, 0.8, 0.93, 0.37],
  ["Night Lights", 88, 24, 0.82, 0.94, 0.36],
  ["Tight Turn", 92, 25, 0.85, 0.96, 0.35],
  ["Rush Minute", 96, 26, 0.88, 0.98, 0.34],
  ["Rookie Crown", 100, 27, 0.92, 1.0, 0.33, "Tier 1 done: traffic starts to bunch up."],
  ["Downtown Dash", 104, 28, 0.95, 1.0, 0.33],
  ["Crosswalk", 109, 28, 0.96, 1.01, 0.32],
  ["Bus Lane", 113, 29, 0.97, 1.01, 0.32],
  ["Taxi Run", 118, 29, 0.98, 1.02, 0.31],
  ["Alley Hop", 122, 30, 0.99, 1.02, 0.31],
  ["Ring Road", 127, 30, 1.0, 1.03, 0.3],
  ["Horn Row", 131, 31, 1.01, 1.03, 0.3],
  ["Red Light", 136, 31, 1.02, 1.04, 0.3],
  ["City Limit", 140, 32, 1.03, 1.04, 0.29],
  ["Commuter Crown", 145, 33, 1.05, 1.05, 0.28, "Tier 2: coins start to matter for the target."],
  ["Merge Lane", 149, 34, 1.06, 1.06, 0.3],
  ["Truck Stop", 154, 34, 1.07, 1.06, 0.29],
  ["Fast Lane", 158, 35, 1.08, 1.07, 0.29],
  ["Toll Gate", 163, 35, 1.08, 1.07, 0.29],
  ["Rest Area", 167, 35, 1.09, 1.08, 0.3, "Relaxed level: coins show up more often."],
  ["Overpass", 172, 36, 1.1, 1.08, 0.28],
  ["Rush Hour", 176, 36, 1.11, 1.09, 0.28],
  ["Beltway", 181, 37, 1.12, 1.09, 0.27],
  ["Exit Ramp", 185, 37, 1.13, 1.1, 0.27],
  ["Highway King", 190, 38, 1.14, 1.1, 0.26, "Tier 3: speed and traffic climb together."],
  ["Neon Mile", 194, 39, 1.15, 1.1, 0.28],
  ["Headlights", 199, 39, 1.15, 1.11, 0.27],
  ["Midnight Oil", 203, 40, 1.16, 1.11, 0.27],
  ["Dark Asphalt", 208, 40, 1.17, 1.11, 0.27],
  ["Streetlights", 212, 40, 1.17, 1.12, 0.28],
  ["Late Delivery", 217, 41, 1.18, 1.12, 0.26],
  ["Sleepy Lane", 221, 41, 1.19, 1.12, 0.27],
  ["Moon Run", 226, 42, 1.2, 1.13, 0.26],
  ["Graveyard Shift", 230, 42, 1.21, 1.13, 0.25],
  ["Night Crown", 235, 43, 1.22, 1.14, 0.25, "Tier 4: obstacles arrive closer together."],
  ["Halfway Marker", 239, 44, 1.23, 1.14, 0.27, "Halfway to level 100."],
  ["Long Haul", 244, 44, 1.23, 1.15, 0.26],
  ["Pothole Alley", 248, 44, 1.24, 1.15, 0.26],
  ["Roadworks", 253, 45, 1.25, 1.15, 0.26],
  ["Detour", 257, 45, 1.25, 1.16, 0.26],
  ["Service Road", 262, 45, 1.26, 1.16, 0.25],
  ["Fork Line", 266, 46, 1.27, 1.16, 0.25],
  ["Bridge Run", 271, 46, 1.28, 1.17, 0.25],
  ["Mile Marker", 275, 47, 1.29, 1.17, 0.24],
  ["Midpoint Crown", 280, 48, 1.3, 1.18, 0.24, "Tier 5 done: the second half is much faster."],
  ["Dust Road", 284, 49, 1.31, 1.18, 0.26],
  ["Old Mill", 289, 49, 1.31, 1.19, 0.25],
  ["Scrapyard", 293, 50, 1.32, 1.19, 0.25],
  ["Quarry", 298, 50, 1.33, 1.19, 0.25],
  ["Warehouse Row", 302, 50, 1.33, 1.2, 0.25],
  ["Canal Lock", 307, 51, 1.34, 1.2, 0.24],
  ["Freight Yard", 311, 51, 1.35, 1.2, 0.24],
  ["Long Road", 316, 52, 1.36, 1.21, 0.24],
  ["Countryside", 320, 52, 1.37, 1.21, 0.24],
  ["Outskirts Crown", 325, 53, 1.38, 1.22, 0.23, "Tier 6: city edge, high tempo."],
  ["Storm Front", 329, 54, 1.39, 1.22, 0.25],
  ["Headwind", 334, 54, 1.39, 1.23, 0.25],
  ["Thunder Pass", 338, 55, 1.4, 1.23, 0.24],
  ["Flash Flood", 343, 55, 1.41, 1.23, 0.24],
  ["Hail Road", 347, 55, 1.41, 1.24, 0.24],
  ["Gale", 352, 56, 1.42, 1.24, 0.24],
  ["Whiteout", 356, 56, 1.43, 1.24, 0.23],
  ["Eye of the Storm", 361, 57, 1.43, 1.25, 0.23],
  ["Lightning Row", 365, 57, 1.44, 1.25, 0.23],
  ["Storm Crown", 370, 58, 1.45, 1.26, 0.22, "Tier 7: a storm of obstacles without a break."],
  ["Summit Gate", 374, 59, 1.46, 1.26, 0.24],
  ["Thin Air", 379, 59, 1.46, 1.27, 0.24],
  ["Cliff Edge", 383, 60, 1.47, 1.27, 0.23],
  ["Ridge Line", 388, 60, 1.48, 1.27, 0.23],
  ["Avalanche", 392, 60, 1.48, 1.28, 0.23],
  ["High Pass", 397, 61, 1.49, 1.28, 0.23],
  ["Cold Snap", 401, 61, 1.5, 1.28, 0.22],
  ["Ice Peak", 406, 61, 1.5, 1.29, 0.22],
  ["Final Ridge", 410, 62, 1.51, 1.29, 0.22],
  ["Summit Crown", 415, 62, 1.52, 1.3, 0.21, "Tier 8: peak speed, thinning gaps."],
  ["Legend Gate", 419, 63, 1.53, 1.3, 0.23],
  ["Blackout", 424, 63, 1.53, 1.31, 0.23],
  ["Red Line", 428, 64, 1.54, 1.31, 0.22],
  ["Last Bridge", 433, 64, 1.55, 1.31, 0.22],
  ["Nightmare Run", 437, 64, 1.55, 1.32, 0.22],
  ["Iron Rain", 442, 65, 1.56, 1.32, 0.22],
  ["Overdrive", 446, 65, 1.57, 1.32, 0.21],
  ["Final Push", 451, 65, 1.57, 1.33, 0.21],
  ["Ninety-Nine", 455, 66, 1.58, 1.33, 0.21],
  ["Legend Crown", 460, 66, 1.59, 1.34, 0.2, "Tier 9: experienced riders only."],
  ["Apex", 464, 67, 1.6, 1.34, 0.22],
  ["Crown Fall", 469, 67, 1.6, 1.35, 0.22],
  ["Red Horizon", 473, 68, 1.61, 1.35, 0.21],
  ["No Retreat", 478, 68, 1.62, 1.35, 0.21],
  ["Death Road", 482, 69, 1.62, 1.36, 0.28],
  ["Storm King", 487, 69, 1.63, 1.36, 0.21],
  ["Overlord", 491, 69, 1.64, 1.36, 0.2],
  ["Nightmare", 496, 70, 1.64, 1.37, 0.2],
  ["Last Ride", 500, 70, 1.65, 1.38, 0.2],
  ["The Long Road", 505, 72, 1.66, 1.4, 0.2, "Level 100: clear it to open endless 101+."],
];

/* Reference-bot par per level (full score before time runs out). */
export const LEVEL_PAR: readonly number[] = [
  118, 124, 140, 176, 182, 158, 164, 170, 226, 212,
  228, 208, 194, 234, 240, 210, 216, 276, 222, 238,
  254, 234, 250, 270, 270, 316, 286, 312, 282, 268,
  284, 294, 380, 270, 340, 256, 316, 342, 362, 378,
  344, 334, 324, 420, 350, 330, 346, 376, 372, 338,
  354, 364, 390, 400, 390, 446, 436, 402, 422, 438,
  424, 444, 430, 400, 490, 426, 476, 462, 462, 478,
  514, 504, 500, 490, 540, 526, 536, 516, 552, 492,
  538, 478, 534, 584, 534, 500, 540, 600, 586, 506,
  552, 642, 528, 568, 604, 584, 564, 600, 630, 672,
];

function legacyLevel(row: LegacyRow, index: number): MotorcycleLevel {
  const [name, target, time, traffic, speed, coin, note] = row;
  const id = index + 1;
  return {
    id,
    name,
    target: { score: target },
    timeLimitSec: time,
    traffic,
    speedMul: speed,
    mods: { coinChance: coin },
    note: note ?? "",
    par: LEVEL_PAR[index] ?? 0,
    seed: levelSeed(id),
  };
}

export const LEGACY_LEVELS: readonly MotorcycleLevel[] = LEGACY_ROWS.map(legacyLevel);

/**
 * Legacy endless mission for 101+: the same tier curve, traffic, speed,
 * coin chance and conservative target estimate. Deterministic by definition.
 */
export function endlessLevel(num: number): MotorcycleLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(Number(num) || 0));
  const k = n - CAMPAIGN_LEVELS;
  const tier = Math.floor((k - 1) / 10);
  const cycle = (k - 1) % 5;
  const traffic = Math.min(1.9, 1.62 + tier * 0.012 + cycle * 0.008);
  const speedMul = Math.min(1.6, 1.42 + tier * 0.006);
  const coinChance = Math.max(0.2, 0.26 - tier * 0.004);
  const timeLimitSec = Math.min(120, 76 + tier * 2);
  /* The legacy estimate assumes an average bot of ~8.5 px/frame; the target
     deliberately sits far below it. Par is only used for the static 1-100. */
  const estPar = Math.round(timeLimitSec * (6 + 8.5 * traffic * coinChance));
  const target = Math.round(Math.min(estPar * 0.68, 500 + (k - 1) * 4));
  return {
    id: n,
    name: `Endless ${k} · Tier ${tier + 1}`,
    endless: true,
    seed: levelSeed(n),
    traffic,
    speedMul,
    mods: { coinChance },
    timeLimitSec,
    target: { score: target },
    par: 0,
    note: "Endless mission from the deterministic generator: the road keeps coming.",
  };
}

export function levelFor(num: number): MotorcycleLevel {
  const n = Math.max(1, Math.floor(Number(num) || 1));
  return n <= CAMPAIGN_LEVELS ? (LEGACY_LEVELS[n - 1] ?? endlessLevel(n)) : endlessLevel(n);
}

export const motorcycleSimulatorCampaign: LevelCampaign<MotorcycleLevel> = defineCampaign({
  gameId: "motorcycle-simulator",
  levels: staticLevels("motorcycle-simulator", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, 1 + Math.floor((index - 1) / 10)),
  }),
  generate(index) {
    return {
      id: `motorcycle-simulator-${index}`,
      index,
      difficulty: 10,
      data: endlessLevel(index),
    };
  },
});

export function levelConfig(index: number): MotorcycleLevel {
  return getLevel(motorcycleSimulatorCampaign, index).data;
}
