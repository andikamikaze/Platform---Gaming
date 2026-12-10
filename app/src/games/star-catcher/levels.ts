/*
 * Campaign data for star-catcher. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/star-catcher.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator (seeded by level number, never
 * Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type AsteroidMix,
  CAMPAIGN_TOTAL,
  DEFAULT_MIX,
  type StarCatcherLevelData,
  makeLevel,
} from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

/*
 * Ported verbatim from Gaming/star-catcher.js (LEVELS table). One row is one
 * mission: target stars, time limit, asteroid cadence/ramp, speed multiplier,
 * live asteroid cap and the spawn mix [rock, ice, iron, comet].
 */
const LEGACY_LEVELS: readonly StarCatcherLevelData[] = [
  { id: 1, name: "First Flight", target: 6, timeMs: 48000, spawnStart: 1800, spawnFloor: 1050, ramp: 5, speedMul: 0.72, maxAsts: 4, mix: [70, 15, 10, 5] },
  { id: 2, name: "Drifting Dust", target: 6, timeMs: 46000, spawnStart: 1760, spawnFloor: 1030, ramp: 6, speedMul: 0.73, maxAsts: 4, mix: [68, 16, 11, 5] },
  { id: 3, name: "Rock Dodger", target: 7, timeMs: 49000, spawnStart: 1720, spawnFloor: 1010, ramp: 7, speedMul: 0.74, maxAsts: 5, mix: [66, 17, 12, 5] },
  { id: 4, name: "Twin Stars", target: 7, timeMs: 48000, spawnStart: 1680, spawnFloor: 990, ramp: 8, speedMul: 0.75, maxAsts: 5, mix: [64, 18, 12, 6] },
  { id: 5, name: "Narrow Field", target: 8, timeMs: 51000, spawnStart: 1640, spawnFloor: 970, ramp: 9, speedMul: 0.76, maxAsts: 5, mix: [62, 19, 13, 6] },
  { id: 6, name: "Ice Ahead", target: 8, timeMs: 50000, spawnStart: 1600, spawnFloor: 950, ramp: 10, speedMul: 0.77, maxAsts: 6, mix: [60, 20, 13, 7] },
  { id: 7, name: "Comet Trail", target: 9, timeMs: 53000, spawnStart: 1560, spawnFloor: 930, ramp: 11, speedMul: 0.78, maxAsts: 6, mix: [58, 21, 14, 7] },
  { id: 8, name: "Iron Drift", target: 9, timeMs: 52000, spawnStart: 1520, spawnFloor: 910, ramp: 12, speedMul: 0.79, maxAsts: 6, mix: [56, 22, 14, 8] },
  { id: 9, name: "Star Sweep", target: 10, timeMs: 55000, spawnStart: 1480, spawnFloor: 890, ramp: 13, speedMul: 0.8, maxAsts: 7, mix: [54, 23, 15, 8] },
  { id: 10, name: "Meteor Shower", target: 10, timeMs: 54000, spawnStart: 1440, spawnFloor: 870, ramp: 14, speedMul: 0.81, maxAsts: 7, mix: [52, 24, 16, 8] },
  { id: 11, name: "Deep Space", target: 10, timeMs: 54000, spawnStart: 1420, spawnFloor: 860, ramp: 15, speedMul: 0.82, maxAsts: 7, mix: [50, 24, 16, 10] },
  { id: 12, name: "Fast Lane", target: 11, timeMs: 57000, spawnStart: 1400, spawnFloor: 850, ramp: 16, speedMul: 0.83, maxAsts: 8, mix: [48, 25, 17, 10] },
  { id: 13, name: "Frozen Rocks", target: 11, timeMs: 56000, spawnStart: 1380, spawnFloor: 840, ramp: 17, speedMul: 0.84, maxAsts: 8, mix: [46, 25, 18, 11] },
  { id: 14, name: "Double Comet", target: 12, timeMs: 59000, spawnStart: 1360, spawnFloor: 830, ramp: 18, speedMul: 0.85, maxAsts: 8, mix: [44, 26, 18, 12] },
  { id: 15, name: "Gravity Well", target: 12, timeMs: 58000, spawnStart: 1340, spawnFloor: 820, ramp: 19, speedMul: 0.86, maxAsts: 9, mix: [42, 26, 19, 13] },
  { id: 16, name: "Iron Curtain", target: 13, timeMs: 61000, spawnStart: 1320, spawnFloor: 810, ramp: 20, speedMul: 0.87, maxAsts: 9, mix: [40, 27, 20, 13] },
  { id: 17, name: "Star Chase", target: 13, timeMs: 60000, spawnStart: 1300, spawnFloor: 800, ramp: 21, speedMul: 0.88, maxAsts: 9, mix: [38, 27, 21, 14] },
  { id: 18, name: "Cold Front", target: 14, timeMs: 63000, spawnStart: 1280, spawnFloor: 790, ramp: 22, speedMul: 0.89, maxAsts: 10, mix: [36, 28, 22, 14] },
  { id: 19, name: "Heavy Field", target: 14, timeMs: 62000, spawnStart: 1260, spawnFloor: 780, ramp: 23, speedMul: 0.9, maxAsts: 10, mix: [34, 28, 23, 15] },
  { id: 20, name: "Comet Storm", target: 15, timeMs: 65000, spawnStart: 1240, spawnFloor: 770, ramp: 24, speedMul: 0.91, maxAsts: 10, mix: [32, 29, 24, 15] },
  { id: 21, name: "Outer Ring", target: 15, timeMs: 64000, spawnStart: 1220, spawnFloor: 760, ramp: 25, speedMul: 0.91, maxAsts: 10, mix: [34, 28, 24, 14] },
  { id: 22, name: "Ice Field", target: 15, timeMs: 64000, spawnStart: 1200, spawnFloor: 750, ramp: 26, speedMul: 0.92, maxAsts: 11, mix: [32, 29, 24, 15] },
  { id: 23, name: "Broken Belt", target: 16, timeMs: 67000, spawnStart: 1180, spawnFloor: 740, ramp: 27, speedMul: 0.92, maxAsts: 11, mix: [30, 29, 25, 16] },
  { id: 24, name: "Meteor Rain", target: 16, timeMs: 66000, spawnStart: 1160, spawnFloor: 730, ramp: 28, speedMul: 0.93, maxAsts: 11, mix: [28, 30, 26, 16] },
  { id: 25, name: "Tight Orbit", target: 16, timeMs: 66000, spawnStart: 1140, spawnFloor: 720, ramp: 29, speedMul: 0.93, maxAsts: 12, mix: [27, 30, 26, 17] },
  { id: 26, name: "Iron Cluster", target: 17, timeMs: 69000, spawnStart: 1120, spawnFloor: 710, ramp: 30, speedMul: 0.94, maxAsts: 12, mix: [26, 30, 27, 17] },
  { id: 27, name: "Comet Cross", target: 17, timeMs: 68000, spawnStart: 1100, spawnFloor: 700, ramp: 31, speedMul: 0.94, maxAsts: 12, mix: [25, 30, 28, 17] },
  { id: 28, name: "Frostbite", target: 17, timeMs: 68000, spawnStart: 1080, spawnFloor: 690, ramp: 32, speedMul: 0.95, maxAsts: 12, mix: [24, 30, 28, 18] },
  { id: 29, name: "Asteroid Alley", target: 18, timeMs: 71000, spawnStart: 1060, spawnFloor: 680, ramp: 33, speedMul: 0.95, maxAsts: 13, mix: [23, 30, 29, 18] },
  { id: 30, name: "Belt Runner", target: 18, timeMs: 70000, spawnStart: 1040, spawnFloor: 670, ramp: 34, speedMul: 0.96, maxAsts: 13, mix: [22, 30, 30, 18] },
  { id: 31, name: "Solar Wind", target: 18, timeMs: 70000, spawnStart: 1020, spawnFloor: 660, ramp: 35, speedMul: 0.96, maxAsts: 13, mix: [24, 29, 29, 18] },
  { id: 32, name: "Shard Field", target: 18, timeMs: 70000, spawnStart: 1000, spawnFloor: 650, ramp: 36, speedMul: 0.96, maxAsts: 13, mix: [23, 29, 30, 18] },
  { id: 33, name: "Cold Comets", target: 18, timeMs: 70000, spawnStart: 980, spawnFloor: 640, ramp: 36, speedMul: 0.97, maxAsts: 13, mix: [22, 29, 30, 19] },
  { id: 34, name: "Iron Hail", target: 19, timeMs: 73000, spawnStart: 960, spawnFloor: 630, ramp: 37, speedMul: 0.97, maxAsts: 14, mix: [21, 29, 31, 19] },
  { id: 35, name: "Starved Sky", target: 19, timeMs: 72000, spawnStart: 940, spawnFloor: 625, ramp: 38, speedMul: 0.97, maxAsts: 14, mix: [20, 29, 32, 19] },
  { id: 36, name: "Glass Field", target: 19, timeMs: 72000, spawnStart: 920, spawnFloor: 620, ramp: 39, speedMul: 0.98, maxAsts: 14, mix: [19, 29, 32, 20] },
  { id: 37, name: "Comet Lattice", target: 19, timeMs: 72000, spawnStart: 900, spawnFloor: 615, ramp: 40, speedMul: 0.98, maxAsts: 14, mix: [18, 29, 33, 20] },
  { id: 38, name: "Frozen Belt", target: 19, timeMs: 72000, spawnStart: 880, spawnFloor: 610, ramp: 41, speedMul: 0.98, maxAsts: 14, mix: [17, 29, 34, 20] },
  { id: 39, name: "Meteor Wall", target: 20, timeMs: 75000, spawnStart: 860, spawnFloor: 605, ramp: 42, speedMul: 0.99, maxAsts: 14, mix: [16, 29, 35, 20] },
  { id: 40, name: "Deep Field", target: 20, timeMs: 74000, spawnStart: 845, spawnFloor: 600, ramp: 43, speedMul: 0.99, maxAsts: 14, mix: [15, 29, 36, 20] },
  { id: 41, name: "Warp Dust", target: 20, timeMs: 74000, spawnStart: 830, spawnFloor: 595, ramp: 44, speedMul: 0.99, maxAsts: 14, mix: [18, 28, 34, 20] },
  { id: 42, name: "Ice Gauntlet", target: 20, timeMs: 74000, spawnStart: 815, spawnFloor: 590, ramp: 45, speedMul: 1, maxAsts: 14, mix: [17, 28, 35, 20] },
  { id: 43, name: "Iron Storm", target: 20, timeMs: 74000, spawnStart: 800, spawnFloor: 585, ramp: 46, speedMul: 1, maxAsts: 14, mix: [16, 28, 36, 20] },
  { id: 44, name: "Comet Corridor", target: 18, timeMs: 68000, spawnStart: 780, spawnFloor: 580, ramp: 47, speedMul: 1, maxAsts: 13, mix: [15, 28, 37, 20] },
  { id: 45, name: "Star Vortex", target: 20, timeMs: 74000, spawnStart: 770, spawnFloor: 575, ramp: 48, speedMul: 1, maxAsts: 14, mix: [14, 28, 38, 20] },
  { id: 46, name: "Shattered Belt", target: 20, timeMs: 73000, spawnStart: 760, spawnFloor: 570, ramp: 49, speedMul: 1.01, maxAsts: 14, mix: [13, 28, 39, 20] },
  { id: 47, name: "Frozen Hail", target: 20, timeMs: 73000, spawnStart: 750, spawnFloor: 565, ramp: 50, speedMul: 1.01, maxAsts: 14, mix: [12, 28, 40, 20] },
  { id: 48, name: "Comet Grid", target: 19, timeMs: 71000, spawnStart: 740, spawnFloor: 560, ramp: 51, speedMul: 1.01, maxAsts: 14, mix: [11, 28, 41, 20] },
  { id: 49, name: "Iron Ring", target: 20, timeMs: 72000, spawnStart: 730, spawnFloor: 555, ramp: 52, speedMul: 1.01, maxAsts: 14, mix: [10, 28, 42, 20] },
  { id: 50, name: "Halfway Mark", target: 20, timeMs: 72000, spawnStart: 720, spawnFloor: 550, ramp: 53, speedMul: 1.02, maxAsts: 14, mix: [12, 27, 41, 20] },
  { id: 51, name: "Neutron Drift", target: 20, timeMs: 72000, spawnStart: 710, spawnFloor: 548, ramp: 54, speedMul: 1.02, maxAsts: 14, mix: [14, 27, 39, 20] },
  { id: 52, name: "Ice Tempest", target: 20, timeMs: 72000, spawnStart: 700, spawnFloor: 545, ramp: 55, speedMul: 1.02, maxAsts: 14, mix: [16, 27, 37, 20] },
  { id: 53, name: "Comet Ladder", target: 20, timeMs: 71000, spawnStart: 690, spawnFloor: 542, ramp: 56, speedMul: 1.02, maxAsts: 14, mix: [18, 27, 35, 20] },
  { id: 54, name: "Iron Veil", target: 19, timeMs: 69000, spawnStart: 680, spawnFloor: 540, ramp: 57, speedMul: 1.03, maxAsts: 14, mix: [20, 27, 33, 20] },
  { id: 55, name: "Meteor Tide", target: 20, timeMs: 71000, spawnStart: 670, spawnFloor: 538, ramp: 58, speedMul: 1.03, maxAsts: 14, mix: [22, 26, 32, 20] },
  { id: 56, name: "Cold Vacuum", target: 20, timeMs: 71000, spawnStart: 660, spawnFloor: 536, ramp: 59, speedMul: 1.03, maxAsts: 14, mix: [24, 26, 30, 20] },
  { id: 57, name: "Star Shards", target: 20, timeMs: 71000, spawnStart: 650, spawnFloor: 534, ramp: 60, speedMul: 1.03, maxAsts: 14, mix: [26, 26, 28, 20] },
  { id: 58, name: "Comet Sieve", target: 20, timeMs: 70000, spawnStart: 640, spawnFloor: 532, ramp: 61, speedMul: 1.04, maxAsts: 14, mix: [28, 26, 26, 20] },
  { id: 59, name: "Iron Maze", target: 20, timeMs: 70000, spawnStart: 630, spawnFloor: 530, ramp: 62, speedMul: 1.04, maxAsts: 14, mix: [30, 26, 24, 20] },
  { id: 60, name: "Belt Breaker", target: 20, timeMs: 70000, spawnStart: 620, spawnFloor: 528, ramp: 63, speedMul: 1.04, maxAsts: 14, mix: [20, 28, 30, 22] },
  { id: 61, name: "Solar Flare", target: 20, timeMs: 70000, spawnStart: 615, spawnFloor: 526, ramp: 64, speedMul: 1.04, maxAsts: 14, mix: [18, 28, 32, 22] },
  { id: 62, name: "Ice Shrapnel", target: 20, timeMs: 70000, spawnStart: 610, spawnFloor: 524, ramp: 65, speedMul: 1.05, maxAsts: 14, mix: [16, 28, 34, 22] },
  { id: 63, name: "Comet Alley", target: 20, timeMs: 70000, spawnStart: 605, spawnFloor: 522, ramp: 66, speedMul: 1.05, maxAsts: 14, mix: [14, 28, 36, 22] },
  { id: 64, name: "Iron Squall", target: 19, timeMs: 68000, spawnStart: 600, spawnFloor: 520, ramp: 67, speedMul: 1.05, maxAsts: 14, mix: [12, 28, 38, 22] },
  { id: 65, name: "Zero-G", target: 20, timeMs: 70000, spawnStart: 595, spawnFloor: 518, ramp: 68, speedMul: 1.05, maxAsts: 14, mix: [20, 27, 31, 22] },
  { id: 66, name: "Frozen Shards", target: 20, timeMs: 70000, spawnStart: 590, spawnFloor: 516, ramp: 69, speedMul: 1.06, maxAsts: 14, mix: [18, 27, 33, 22] },
  { id: 67, name: "Comet Weave", target: 20, timeMs: 70000, spawnStart: 585, spawnFloor: 514, ramp: 70, speedMul: 1.06, maxAsts: 14, mix: [16, 27, 35, 22] },
  { id: 68, name: "Iron Coil", target: 20, timeMs: 70000, spawnStart: 580, spawnFloor: 512, ramp: 71, speedMul: 1.06, maxAsts: 14, mix: [14, 27, 37, 22] },
  { id: 69, name: "Meteor Gauntlet", target: 20, timeMs: 70000, spawnStart: 575, spawnFloor: 510, ramp: 72, speedMul: 1.06, maxAsts: 14, mix: [12, 27, 39, 22] },
  { id: 70, name: "Deep Space II", target: 20, timeMs: 70000, spawnStart: 570, spawnFloor: 508, ramp: 73, speedMul: 1.07, maxAsts: 14, mix: [10, 27, 41, 22] },
  { id: 71, name: "White Dwarf", target: 20, timeMs: 70000, spawnStart: 565, spawnFloor: 506, ramp: 74, speedMul: 1.07, maxAsts: 14, mix: [12, 26, 40, 22] },
  { id: 72, name: "Ice Needle", target: 20, timeMs: 70000, spawnStart: 560, spawnFloor: 504, ramp: 75, speedMul: 1.07, maxAsts: 12, mix: [14, 26, 38, 22] },
  { id: 73, name: "Comet Fan", target: 20, timeMs: 70000, spawnStart: 555, spawnFloor: 502, ramp: 76, speedMul: 1.07, maxAsts: 14, mix: [16, 26, 36, 22] },
  { id: 74, name: "Iron Web", target: 19, timeMs: 67000, spawnStart: 550, spawnFloor: 500, ramp: 77, speedMul: 1.08, maxAsts: 14, mix: [18, 26, 34, 22] },
  { id: 75, name: "Star Storm", target: 20, timeMs: 70000, spawnStart: 545, spawnFloor: 500, ramp: 78, speedMul: 1.08, maxAsts: 14, mix: [20, 26, 32, 22] },
  { id: 76, name: "Frozen Storm", target: 20, timeMs: 70000, spawnStart: 540, spawnFloor: 500, ramp: 79, speedMul: 1.08, maxAsts: 14, mix: [22, 26, 30, 22] },
  { id: 77, name: "Comet Rail", target: 20, timeMs: 70000, spawnStart: 535, spawnFloor: 500, ramp: 80, speedMul: 1.08, maxAsts: 14, mix: [24, 26, 28, 22] },
  { id: 78, name: "Iron Tide", target: 20, timeMs: 70000, spawnStart: 530, spawnFloor: 500, ramp: 81, speedMul: 1.08, maxAsts: 14, mix: [26, 26, 26, 22] },
  { id: 79, name: "Meteor Maze", target: 20, timeMs: 70000, spawnStart: 525, spawnFloor: 500, ramp: 82, speedMul: 1.09, maxAsts: 14, mix: [28, 26, 24, 22] },
  { id: 80, name: "Event Horizon", target: 20, timeMs: 70000, spawnStart: 520, spawnFloor: 500, ramp: 83, speedMul: 1.09, maxAsts: 14, mix: [18, 28, 30, 24] },
  { id: 81, name: "Pulsar", target: 20, timeMs: 70000, spawnStart: 515, spawnFloor: 500, ramp: 84, speedMul: 1.09, maxAsts: 14, mix: [16, 28, 32, 24] },
  { id: 82, name: "Ice Shard", target: 20, timeMs: 70000, spawnStart: 510, spawnFloor: 500, ramp: 85, speedMul: 1.09, maxAsts: 12, mix: [14, 28, 34, 24] },
  { id: 83, name: "Comet Barrage", target: 20, timeMs: 70000, spawnStart: 505, spawnFloor: 500, ramp: 86, speedMul: 1.09, maxAsts: 14, mix: [12, 28, 36, 24] },
  { id: 84, name: "Iron Wall", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 87, speedMul: 1.1, maxAsts: 14, mix: [10, 28, 38, 24] },
  { id: 85, name: "Star Nova", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 88, speedMul: 1.1, maxAsts: 14, mix: [20, 27, 29, 24] },
  { id: 86, name: "Frozen Void", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 89, speedMul: 1.1, maxAsts: 14, mix: [18, 27, 31, 24] },
  { id: 87, name: "Comet Sieve II", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 90, speedMul: 1.1, maxAsts: 14, mix: [16, 27, 33, 24] },
  { id: 88, name: "Iron Vortex", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 91, speedMul: 1.1, maxAsts: 14, mix: [14, 27, 35, 24] },
  { id: 89, name: "Meteor Finale", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 92, speedMul: 1.1, maxAsts: 14, mix: [12, 27, 37, 24] },
  { id: 90, name: "Singularity", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 93, speedMul: 1.11, maxAsts: 14, mix: [10, 27, 39, 24] },
  { id: 91, name: "Red Giant", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 94, speedMul: 1.11, maxAsts: 14, mix: [12, 26, 38, 24] },
  { id: 92, name: "Ice Comet", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 95, speedMul: 1.11, maxAsts: 12, mix: [14, 26, 36, 24] },
  { id: 93, name: "Comet Swarm", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 96, speedMul: 1.11, maxAsts: 14, mix: [16, 26, 34, 24] },
  { id: 94, name: "Iron Fortress", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 97, speedMul: 1.11, maxAsts: 14, mix: [18, 26, 32, 24] },
  { id: 95, name: "Star Collapse", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 98, speedMul: 1.11, maxAsts: 14, mix: [10, 28, 38, 24] },
  { id: 96, name: "Frozen End", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 99, speedMul: 1.11, maxAsts: 13, mix: [12, 28, 36, 24] },
  { id: 97, name: "Comet Lattice II", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 100, speedMul: 1.11, maxAsts: 14, mix: [14, 28, 34, 24] },
  { id: 98, name: "Iron Crown", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 101, speedMul: 1.11, maxAsts: 14, mix: [16, 28, 32, 24] },
  { id: 99, name: "Last Light", target: 20, timeMs: 70000, spawnStart: 500, spawnFloor: 500, ramp: 102, speedMul: 1.11, maxAsts: 14, mix: [18, 28, 30, 24] },
  { id: 100, name: "Star Catcher", target: 20, timeMs: 72000, spawnStart: 500, spawnFloor: 500, ramp: 104, speedMul: 1.11, maxAsts: 14, mix: [10, 28, 36, 26] },
];

/** Stable per-level seed from the legacy endless generator. */
export function endlessSeed(n: number): number {
  return ((n * 2654435761) ^ 0x9e3779b9) >>> 0;
}

export const starCatcherCampaign: LevelCampaign<StarCatcherLevelData> = {
  gameId: "star-catcher",
  levels: staticLevels("star-catcher", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    const cfg = makeLevel(index, endlessSeed(index));
    const mix: AsteroidMix = cfg.mix ?? [...DEFAULT_MIX];
    return {
      id: `star-catcher-${index}`,
      index,
      difficulty: 10,
      data: { ...cfg, id: index, name: `Endless ${index - CAMPAIGN_TOTAL}`, mix },
    };
  },
};

export function levelConfig(index: number): StarCatcherLevelData {
  return getLevel(starCatcherCampaign, index).data;
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}
