/*
 * Campaign data for war-of-survivors. Levels 1-100 are the handcrafted
 * scenarios from Gaming/war-of-survivors.js (extracted verbatim); 101+ reuses
 * the legacy deterministic endless generator (seeded by level number, never
 * Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { AREAS, ZONE_ORDER, type WarLevelData, rng } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/war-of-survivors.js (LEVELS table). */
const LEGACY_LEVELS: WarLevelData[] = [
  { name: "Grey District", seed: 2667021919, days: 6, start: { food: 10, wood: 12, meds: 3 }, raids: { "6": 25 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 17 } },
  { name: "Old Town", seed: 1018039436, days: 6, start: { food: 10, wood: 12, meds: 3 }, raids: { "6": 26 }, boost: "market", target: { survive: true, minAlive: 1, score: 19 } },
  { name: "Riverside", seed: 3664155389, days: 6, start: { food: 10, wood: 12, meds: 3 }, raids: { "6": 27 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 21 } },
  { name: "Northgate", seed: 2015172906, days: 6, start: { food: 10, wood: 12, meds: 3 }, raids: { "6": 28 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 23 } },
  { name: "Cinder Row", seed: 399875995, days: 7, start: { food: 10, wood: 11, meds: 3 }, raids: { "7": 29 }, boost: "market", target: { survive: true, minAlive: 1, score: 25 } },
  { name: "Ash Market", seed: 3045860808, days: 7, start: { food: 9, wood: 11, meds: 3 }, raids: { "4": 21, "7": 34 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 27 } },
  { name: "Harbor Yard", seed: 1397009465, days: 7, start: { food: 9, wood: 11, meds: 2 }, raids: { "4": 23, "7": 35 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 29 } },
  { name: "Mill Block", seed: 4051382886, days: 7, start: { food: 9, wood: 11, meds: 2 }, raids: { "4": 25, "7": 36 }, boost: "market", target: { survive: true, minAlive: 1, score: 31 } },
  { name: "Chapel Hill", seed: 2402531543, days: 8, start: { food: 9, wood: 10, meds: 2 }, raids: { "5": 27, "8": 37 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 33 } },
  { name: "Iron Bridge", seed: 787103492, days: 8, start: { food: 9, wood: 10, meds: 2 }, raids: { "5": 24, "8": 39 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 35 } },
  { name: "Grey District", seed: 3433219445, days: 7, start: { food: 9, wood: 10, meds: 2 }, raids: { "4": 30, "7": 44 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 52 } },
  { name: "Old Town", seed: 1784236962, days: 7, start: { food: 9, wood: 10, meds: 2 }, raids: { "4": 32, "7": 45 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 54 } },
  { name: "Riverside", seed: 135385619, days: 7, start: { food: 9, wood: 10, meds: 2 }, raids: { "4": 34, "7": 46 }, boost: "market", target: { survive: true, minAlive: 1, score: 56 } },
  { name: "Northgate", seed: 2814924864, days: 7, start: { food: 9, wood: 10, meds: 2 }, raids: { "4": 36, "7": 47 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 58 } },
  { name: "Cinder Row", seed: 1166073521, days: 7, start: { food: 9, wood: 10, meds: 2 }, raids: { "4": 33, "7": 48 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 60 } },
  { name: "Ash Market", seed: 3820446974, days: 8, start: { food: 9, wood: 9, meds: 2 }, raids: { "5": 35, "8": 49 }, boost: "market", target: { survive: true, minAlive: 1, score: 62 } },
  { name: "Harbor Yard", seed: 2171595567, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "5": 37, "8": 50 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 64 } },
  { name: "Mill Block", seed: 522613148, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "5": 39, "8": 51 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 66 } },
  { name: "Chapel Hill", seed: 3202283469, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "4": 41, "6": 45, "8": 56 }, boost: "market", target: { survive: true, minAlive: 2, score: 68 } },
  { name: "Iron Bridge", seed: 1553301050, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "4": 38, "6": 42, "8": 58 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 70 } },
  { name: "Grey District", seed: 4199285867, days: 9, start: { food: 8, wood: 8, meds: 2 }, raids: { "5": 40, "7": 44, "9": 59 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 72 } },
  { name: "Old Town", seed: 2550434520, days: 9, start: { food: 8, wood: 8, meds: 2 }, raids: { "5": 42, "7": 46, "9": 60 }, boost: "market", target: { survive: true, minAlive: 2, score: 74 } },
  { name: "Riverside", seed: 909840649, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { "5": 44, "7": 48, "9": 61 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 76 } },
  { name: "Northgate", seed: 3589511030, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { "5": 46, "7": 50, "9": 62 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 78 } },
  { name: "Cinder Row", seed: 1940528551, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { "5": 43, "7": 47, "9": 63 }, boost: "market", target: { survive: true, minAlive: 2, score: 80 } },
  { name: "Ash Market", seed: 291677204, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "5": 45, "8": 60 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 76 } },
  { name: "Harbor Yard", seed: 2937662021, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "5": 47, "8": 61 }, boost: "market", target: { survive: true, minAlive: 1, score: 77 } },
  { name: "Mill Block", seed: 1322365106, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "5": 49, "8": 62 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 78 } },
  { name: "Chapel Hill", seed: 3968349923, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "5": 51, "8": 63 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 79 } },
  { name: "Iron Bridge", seed: 2319498576, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "5": 48, "8": 65 }, boost: "market", target: { survive: true, minAlive: 1, score: 80 } },
  { name: "Grey District", seed: 678904705, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "5": 49, "8": 65 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 81 } },
  { name: "Old Town", seed: 3325020622, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { "4": 51, "6": 55, "8": 70 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 82 } },
  { name: "Riverside", seed: 1709592639, days: 9, start: { food: 8, wood: 9, meds: 2 }, raids: { "5": 53, "7": 57, "9": 71 }, boost: "market", target: { survive: true, minAlive: 1, score: 83 } },
  { name: "Northgate", seed: 60741228, days: 9, start: { food: 8, wood: 8, meds: 2 }, raids: { "5": 55, "7": 59, "9": 72 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 84 } },
  { name: "Cinder Row", seed: 2706726109, days: 9, start: { food: 8, wood: 8, meds: 2 }, raids: { "5": 52, "7": 56, "9": 73 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 85 } },
  { name: "Ash Market", seed: 1057874698, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { "5": 53, "7": 57, "9": 73 }, boost: "market", target: { survive: true, minAlive: 2, score: 86 } },
  { name: "Harbor Yard", seed: 3737414011, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { "5": 55, "7": 59, "9": 74 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 87 } },
  { name: "Mill Block", seed: 2096951208, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { "3": 57, "5": 61, "7": 65, "9": 79 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 88 } },
  { name: "Chapel Hill", seed: 447968793, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { "3": 59, "5": 63, "7": 67, "9": 80 }, boost: "market", target: { survive: true, minAlive: 2, score: 89 } },
  { name: "Iron Bridge", seed: 3094084678, days: 10, start: { food: 7, wood: 8, meds: 2 }, raids: { "4": 56, "6": 60, "8": 64, "10": 82 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 90 } },
  { name: "Grey District", seed: 1445102263, days: 10, start: { food: 7, wood: 8, meds: 2 }, raids: { "4": 57, "6": 61, "8": 65, "10": 82 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 91 } },
  { name: "Old Town", seed: 4124641508, days: 10, start: { food: 7, wood: 7, meds: 2 }, raids: { "4": 59, "6": 63, "8": 67, "10": 83 }, boost: "market", target: { survive: true, minAlive: 2, score: 92 } },
  { name: "Riverside", seed: 2475790165, days: 10, start: { food: 7, wood: 7, meds: 2 }, raids: { "4": 61, "6": 65, "8": 69, "10": 84 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 93 } },
  { name: "Northgate", seed: 826807682, days: 10, start: { food: 7, wood: 7, meds: 2 }, raids: { "2": 63, "4": 67, "6": 71, "8": 75, "10": 89 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 94 } },
  { name: "Cinder Row", seed: 3472923635, days: 10, start: { food: 7, wood: 7, meds: 2 }, raids: { "2": 60, "4": 64, "6": 68, "8": 72, "10": 90 }, boost: "market", target: { survive: true, minAlive: 2, score: 95 } },
  { name: "Ash Market", seed: 1832329760, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { "2": 61, "4": 65, "6": 69, "8": 73, "10": 90 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 96 } },
  { name: "Harbor Yard", seed: 217032849, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { "3": 63, "5": 67, "7": 71, "9": 75, "11": 91 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 97 } },
  { name: "Mill Block", seed: 2863017694, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { "3": 65, "5": 69, "7": 73, "9": 77, "11": 92 }, boost: "market", target: { survive: true, minAlive: 2, score: 98 } },
  { name: "Chapel Hill", seed: 1214166287, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { "3": 67, "5": 71, "7": 75, "9": 79, "11": 93 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 99 } },
  { name: "Iron Bridge", seed: 3860151164, days: 11, start: { food: 6, wood: 6, meds: 1 }, raids: { "2": 64, "4": 68, "6": 72, "8": 76, "10": 80, "11": 99 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 100 } },
  { name: "Grey District", seed: 2244854189, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { "5": 41, "7": 45, "9": 63 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 130 } },
  { name: "Old Town", seed: 595871770, days: 9, start: { food: 7, wood: 8, meds: 1 }, raids: { "5": 43, "7": 47, "9": 64 }, boost: "market", target: { survive: true, minAlive: 2, score: 131 } },
  { name: "Riverside", seed: 3250376267, days: 9, start: { food: 7, wood: 8, meds: 1 }, raids: { "5": 45, "7": 49, "9": 65 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 132 } },
  { name: "Northgate", seed: 1601393848, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { "5": 46, "7": 50, "9": 65 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 133 } },
  { name: "Cinder Row", seed: 4247509737, days: 9, start: { food: 7, wood: 8, meds: 1 }, raids: { "5": 43, "7": 47, "9": 66 }, boost: "market", target: { survive: true, minAlive: 2, score: 134 } },
  { name: "Ash Market", seed: 2632081750, days: 9, start: { food: 7, wood: 8, meds: 1 }, raids: { "5": 45, "7": 49, "9": 67 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 134 } },
  { name: "Harbor Yard", seed: 983230343, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { "5": 46, "7": 50, "9": 67 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 135 } },
  { name: "Mill Block", seed: 3629215220, days: 9, start: { food: 7, wood: 8, meds: 1 }, raids: { "5": 48, "7": 52, "9": 68 }, boost: "market", target: { survive: true, minAlive: 2, score: 136 } },
  { name: "Chapel Hill", seed: 1980363813, days: 10, start: { food: 7, wood: 8, meds: 1 }, raids: { "4": 50, "7": 54, "10": 69 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 137 } },
  { name: "Iron Bridge", seed: 364935826, days: 10, start: { food: 7, wood: 8, meds: 2 }, raids: { "4": 47, "7": 51, "10": 71 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 138 } },
  { name: "Grey District", seed: 3019309251, days: 10, start: { food: 7, wood: 7, meds: 1 }, raids: { "4": 48, "6": 52, "8": 56, "10": 75 }, boost: "market", target: { survive: true, minAlive: 2, score: 138 } },
  { name: "Old Town", seed: 1370457904, days: 10, start: { food: 7, wood: 7, meds: 1 }, raids: { "4": 50, "6": 54, "8": 58, "10": 76 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 139 } },
  { name: "Riverside", seed: 4016442721, days: 10, start: { food: 6, wood: 7, meds: 2 }, raids: { "4": 52, "6": 56, "8": 60, "10": 77 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 140 } },
  { name: "Northgate", seed: 2367591342, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { "4": 53, "6": 57, "8": 61, "10": 77 }, boost: "market", target: { survive: true, minAlive: 2, score: 141 } },
  { name: "Cinder Row", seed: 752163359, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { "4": 50, "6": 54, "8": 58, "10": 78 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 142 } },
  { name: "Ash Market", seed: 3398279244, days: 10, start: { food: 6, wood: 7, meds: 2 }, raids: { "4": 52, "6": 56, "8": 60, "10": 79 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 142 } },
  { name: "Harbor Yard", seed: 1749296829, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { "5": 53, "7": 57, "9": 61, "11": 79 }, boost: "market", target: { survive: true, minAlive: 2, score: 143 } },
  { name: "Mill Block", seed: 108834026, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { "5": 55, "7": 59, "9": 63, "11": 80 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 144 } },
  { name: "Chapel Hill", seed: 2754818907, days: 11, start: { food: 6, wood: 7, meds: 2 }, raids: { "5": 57, "7": 61, "9": 65, "11": 81 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 145 } },
  { name: "Iron Bridge", seed: 1139521928, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { "5": 54, "7": 58, "9": 62, "11": 83 }, boost: "market", target: { survive: true, minAlive: 2, score: 146 } },
  { name: "Grey District", seed: 3785506809, days: 11, start: { food: 6, wood: 6, meds: 1 }, raids: { "3": 55, "5": 59, "7": 63, "9": 67, "11": 87 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 146 } },
  { name: "Old Town", seed: 2136655398, days: 11, start: { food: 6, wood: 6, meds: 2 }, raids: { "3": 57, "5": 61, "7": 65, "9": 69, "11": 88 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 147 } },
  { name: "Riverside", seed: 487672983, days: 11, start: { food: 6, wood: 6, meds: 1 }, raids: { "3": 59, "5": 63, "7": 67, "9": 71, "11": 89 }, boost: "market", target: { survive: true, minAlive: 2, score: 148 } },
  { name: "Northgate", seed: 3167343300, days: 11, start: { food: 6, wood: 6, meds: 1 }, raids: { "3": 60, "5": 64, "7": 68, "9": 72, "11": 89 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 149 } },
  { name: "Cinder Row", seed: 1518360885, days: 12, start: { food: 5, wood: 6, meds: 2 }, raids: { "4": 57, "6": 61, "8": 65, "10": 69, "12": 90 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 150 } },
  { name: "Ash Market", seed: 4172865378, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { "4": 56, "7": 60, "10": 80 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 121 } },
  { name: "Harbor Yard", seed: 2523882963, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { "4": 58, "7": 62, "10": 81 }, boost: "market", target: { survive: true, minAlive: 2, score: 122 } },
  { name: "Mill Block", seed: 875031552, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { "4": 60, "7": 64, "10": 82 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 123 } },
  { name: "Chapel Hill", seed: 3554570865, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { "4": 62, "7": 66, "10": 83 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 124 } },
  { name: "Iron Bridge", seed: 1905719486, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { "4": 59, "7": 63, "10": 85 }, boost: "market", target: { survive: true, minAlive: 2, score: 126 } },
  { name: "Grey District", seed: 256737007, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { "4": 60, "7": 64, "10": 85 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 127 } },
  { name: "Old Town", seed: 2902721884, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { "5": 62, "7": 66, "9": 70, "11": 90 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 128 } },
  { name: "Riverside", seed: 1262259085, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { "5": 64, "7": 68, "9": 72, "11": 91 }, boost: "market", target: { survive: true, minAlive: 2, score: 129 } },
  { name: "Northgate", seed: 3941798394, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { "5": 66, "7": 70, "9": 74, "11": 92 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 130 } },
  { name: "Cinder Row", seed: 2292946987, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { "5": 63, "7": 67, "9": 71, "11": 93 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 132 } },
  { name: "Ash Market", seed: 643964568, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { "5": 64, "7": 68, "9": 72, "11": 93 }, boost: "market", target: { survive: true, minAlive: 3, score: 133 } },
  { name: "Harbor Yard", seed: 3290080457, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { "5": 66, "7": 70, "9": 74, "11": 94 }, boost: "clinic", target: { survive: true, minAlive: 3, score: 134 } },
  { name: "Mill Block", seed: 1674652470, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { "4": 68, "6": 72, "8": 76, "10": 80, "12": 99 }, boost: "ruins", target: { survive: true, minAlive: 3, score: 135 } },
  { name: "Chapel Hill", seed: 25801063, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { "4": 70, "6": 74, "8": 78, "10": 82, "12": 100 }, boost: "market", target: { survive: true, minAlive: 3, score: 136 } },
  { name: "Iron Bridge", seed: 2671785940, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { "4": 67, "6": 71, "8": 75, "10": 79, "12": 102 }, boost: "clinic", target: { survive: true, minAlive: 3, score: 138 } },
  { name: "Grey District", seed: 1031323141, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { "5": 70, "7": 74, "9": 78, "11": 100 }, boost: "market", target: { survive: true, minAlive: 2, score: 152 } },
  { name: "Old Town", seed: 3677308018, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { "5": 72, "7": 76, "9": 80, "11": 101 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 154 } },
  { name: "Riverside", seed: 2062011043, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { "5": 74, "7": 78, "9": 82, "11": 102 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 156 } },
  { name: "Northgate", seed: 413028624, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { "5": 76, "7": 80, "9": 84, "11": 103 }, boost: "market", target: { survive: true, minAlive: 2, score: 158 } },
  { name: "Cinder Row", seed: 3059144513, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { "5": 74, "7": 78, "9": 82, "11": 105 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 160 } },
  { name: "Ash Market", seed: 1410162062, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { "6": 76, "8": 80, "10": 84, "12": 106 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 162 } },
  { name: "Harbor Yard", seed: 4089832447, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { "6": 78, "8": 82, "10": 86, "12": 107 }, boost: "market", target: { survive: true, minAlive: 2, score: 164 } },
  { name: "Mill Block", seed: 2449238572, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { "6": 80, "8": 84, "10": 88, "12": 108 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 166 } },
  { name: "Chapel Hill", seed: 800387229, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { "6": 82, "8": 86, "10": 90, "12": 109 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 168 } },
  { name: "Iron Bridge", seed: 3446372042, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { "6": 80, "8": 84, "10": 88, "12": 112 }, boost: "market", target: { survive: true, minAlive: 3, score: 170 } },
];

/**
 * Deterministic endless scenario generator for 101+, ported from the legacy
 * `generateEndlessLevel`. A given index always produces the same scenario.
 */
export function generateEndlessLevel(n: number): WarLevelData {
  const id = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(n));
  const tier = id - CAMPAIGN_LEVELS;
  const seed = ((id * 2654435761) ^ 0xa11ce) >>> 0;
  const r = rng(seed);
  const days = Math.min(14, 9 + Math.floor(r() * 4) + Math.floor(Math.min(2, tier / 30)));
  const start = {
    food: Math.max(4, 7 - Math.floor(tier / 40) + Math.floor(r() * 3)),
    wood: Math.max(5, 8 - Math.floor(tier / 35) + Math.floor(r() * 3)),
    meds: Math.max(1, 2 - Math.floor(tier / 60) + Math.floor(r() * 2)),
  };
  const raids: Record<number, number> = {};
  const raidCount = Math.max(2, Math.floor(days / 3) + (tier > 20 ? 1 : 0));
  let day = 2 + Math.floor(r() * 2);
  for (let i = 0; i < raidCount; i += 1) {
    if (day > days) break;
    raids[day] = 22 + Math.round(day * 3.8) + Math.floor(r() * 8) + Math.floor(tier * 0.6);
    day += 2 + Math.floor(r() * 2);
  }
  const finale = Math.max(raids[days] ?? 0, 30 + Math.round(days * 4) + Math.floor(tier * 0.8));
  raids[days] = finale;
  const boost = ZONE_ORDER[Math.floor(r() * 3)] ?? "ruins";
  const name = AREAS[Math.floor(r() * AREAS.length)] ?? "Grey District";
  return {
    name,
    seed,
    days,
    start,
    raids,
    boost,
    target: { survive: true, minAlive: tier > 40 ? 2 : 1, score: 90 + tier * 2 },
    endless: true,
  };
}

export const warOfSurvivorsCampaign: LevelCampaign<WarLevelData> = {
  gameId: "war-of-survivors",
  levels: staticLevels("war-of-survivors", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    return {
      id: `war-of-survivors-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): WarLevelData {
  return getLevel(warOfSurvivorsCampaign, index).data;
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS} (Lv ${index})` : `${index}/${CAMPAIGN_LEVELS}`;
}
