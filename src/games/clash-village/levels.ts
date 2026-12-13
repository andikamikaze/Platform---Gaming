/*
 * Clash Village campaign: the 100 handcrafted missions from
 * Gaming/clash-village.js (CAMPAIGN_LEVELS, extracted verbatim) plus the
 * legacy endless generator for 101+.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { ARCH, DISTRICTS, GRID, LVLMAX, type VillageMode } from "./logic";

export const CAMPAIGN_LEVELS = 100;

export interface MissionDef {
  id: number;
  name: string;
  mode: VillageMode;
  hall: number;
  district: string;
  arch: string;
  seed: string;
  objective: { starsMin: number; pctMin: number };
  startGold: number;
  startElixir: number;
  lootMult: number;
  enemyScale: number;
  endless?: boolean;
}

/* Ported verbatim from Gaming/clash-village.js CAMPAIGN_LEVELS. */
export const LEGACY_MISSIONS: MissionDef[] = [
  { id: 1, name: "Village Scout", mode: "hv", hall: 1, district: "peak", arch: "ring", seed: "cv-m01-ring-hv1", objective: { starsMin: 1, pctMin: 20 }, startGold: 1030, startElixir: 1030, lootMult: 0.91, enemyScale: 0.61 },
  { id: 2, name: "Farmyard Raid", mode: "hv", hall: 1, district: "peak", arch: "comp", seed: "cv-m02-comp-hv1", objective: { starsMin: 1, pctMin: 25 }, startGold: 1060, startElixir: 1060, lootMult: 0.92, enemyScale: 0.63 },
  { id: 3, name: "Broken Fence", mode: "hv", hall: 1, district: "peak", arch: "anti2", seed: "cv-m03-anti2-hv1", objective: { starsMin: 1, pctMin: 30 }, startGold: 1090, startElixir: 1090, lootMult: 0.93, enemyScale: 0.65 },
  { id: 4, name: "Goblin Outpost", mode: "hv", hall: 1, district: "peak", arch: "antiground", seed: "cv-m04-antiground-hv1", objective: { starsMin: 1, pctMin: 35 }, startGold: 1120, startElixir: 1120, lootMult: 0.94, enemyScale: 0.66 },
  { id: 5, name: "Cannon Yard", mode: "hv", hall: 2, district: "peak", arch: "ring", seed: "cv-m05-ring-hv2", objective: { starsMin: 1, pctMin: 40 }, startGold: 1150, startElixir: 1150, lootMult: 0.95, enemyScale: 0.67 },
  { id: 6, name: "Storehouse Hit", mode: "hv", hall: 2, district: "peak", arch: "comp", seed: "cv-m06-comp-hv2", objective: { starsMin: 1, pctMin: 20 }, startGold: 1180, startElixir: 1180, lootMult: 0.96, enemyScale: 0.69 },
  { id: 7, name: "Wall Gap", mode: "hv", hall: 2, district: "peak", arch: "anti2", seed: "cv-m07-anti2-hv2", objective: { starsMin: 1, pctMin: 25 }, startGold: 1210, startElixir: 1210, lootMult: 0.97, enemyScale: 0.7 },
  { id: 8, name: "Archer Post", mode: "hv", hall: 2, district: "peak", arch: "antiground", seed: "cv-m08-antiground-hv2", objective: { starsMin: 1, pctMin: 30 }, startGold: 1240, startElixir: 1240, lootMult: 0.98, enemyScale: 0.72 },
  { id: 9, name: "River Camp", mode: "hv", hall: 3, district: "peak", arch: "ring", seed: "cv-m09-ring-hv3", objective: { starsMin: 1, pctMin: 35 }, startGold: 1270, startElixir: 1270, lootMult: 0.99, enemyScale: 0.73 },
  { id: 10, name: "Supply Run", mode: "hv", hall: 3, district: "peak", arch: "comp", seed: "cv-m10-comp-hv3", objective: { starsMin: 2, pctMin: 40 }, startGold: 1300, startElixir: 1300, lootMult: 1, enemyScale: 0.75 },
  { id: 11, name: "Twin Cannons", mode: "hv", hall: 3, district: "peak", arch: "anti2", seed: "cv-m11-anti2-hv3", objective: { starsMin: 2, pctMin: 20 }, startGold: 1330, startElixir: 1330, lootMult: 1.01, enemyScale: 0.76 },
  { id: 12, name: "Mortar Hill", mode: "hv", hall: 3, district: "peak", arch: "antiground", seed: "cv-m12-antiground-hv3", objective: { starsMin: 2, pctMin: 25 }, startGold: 1360, startElixir: 1360, lootMult: 1.02, enemyScale: 0.78 },
  { id: 13, name: "Gold Grab", mode: "hv", hall: 4, district: "peak", arch: "ring", seed: "cv-m13-ring-hv4", objective: { starsMin: 2, pctMin: 30 }, startGold: 1390, startElixir: 1390, lootMult: 1.03, enemyScale: 0.79 },
  { id: 14, name: "Elixir Rush", mode: "hv", hall: 4, district: "peak", arch: "comp", seed: "cv-m14-comp-hv4", objective: { starsMin: 2, pctMin: 35 }, startGold: 1420, startElixir: 1420, lootMult: 1.04, enemyScale: 0.81 },
  { id: 15, name: "Watchtower", mode: "hv", hall: 4, district: "peak", arch: "anti2", seed: "cv-m15-anti2-hv4", objective: { starsMin: 2, pctMin: 40 }, startGold: 1450, startElixir: 1450, lootMult: 1.05, enemyScale: 0.82 },
  { id: 16, name: "Barracks Raid", mode: "hv", hall: 4, district: "peak", arch: "antiground", seed: "cv-m16-antiground-hv4", objective: { starsMin: 2, pctMin: 20 }, startGold: 1480, startElixir: 1480, lootMult: 1.06, enemyScale: 0.84 },
  { id: 17, name: "Stone Ring", mode: "hv", hall: 5, district: "peak", arch: "ring", seed: "cv-m17-ring-hv5", objective: { starsMin: 2, pctMin: 25 }, startGold: 1510, startElixir: 1510, lootMult: 1.07, enemyScale: 0.85 },
  { id: 18, name: "Hidden Trap", mode: "hv", hall: 5, district: "peak", arch: "comp", seed: "cv-m18-comp-hv5", objective: { starsMin: 2, pctMin: 30 }, startGold: 1540, startElixir: 1540, lootMult: 1.08, enemyScale: 0.87 },
  { id: 19, name: "Outer Yard", mode: "hv", hall: 5, district: "peak", arch: "anti2", seed: "cv-m19-anti2-hv5", objective: { starsMin: 2, pctMin: 35 }, startGold: 1570, startElixir: 1570, lootMult: 1.09, enemyScale: 0.89 },
  { id: 20, name: "Hall Probe", mode: "hv", hall: 5, district: "peak", arch: "antiground", seed: "cv-m20-antiground-hv5", objective: { starsMin: 2, pctMin: 40 }, startGold: 1600, startElixir: 1600, lootMult: 1.1, enemyScale: 0.9 },
  { id: 21, name: "Northern Ridge", mode: "hv", hall: 5, district: "peak", arch: "noring", seed: "cv-m21-noring-hv5", objective: { starsMin: 1, pctMin: 30 }, startGold: 1440, startElixir: 1440, lootMult: 1.01, enemyScale: 0.76 },
  { id: 22, name: "Sand Wall", mode: "hv", hall: 5, district: "peak", arch: "df", seed: "cv-m22-df-hv5", objective: { starsMin: 1, pctMin: 35 }, startGold: 1480, startElixir: 1480, lootMult: 1.02, enemyScale: 0.77 },
  { id: 23, name: "Bomb Alley", mode: "hv", hall: 5, district: "peak", arch: "ring", seed: "cv-m23-ring-hv5", objective: { starsMin: 1, pctMin: 40 }, startGold: 1520, startElixir: 1520, lootMult: 1.03, enemyScale: 0.79 },
  { id: 24, name: "Air Scout", mode: "hv", hall: 5, district: "peak", arch: "comp", seed: "cv-m24-comp-hv5", objective: { starsMin: 1, pctMin: 45 }, startGold: 1560, startElixir: 1560, lootMult: 1.04, enemyScale: 0.8 },
  { id: 25, name: "Spring Trap", mode: "hv", hall: 6, district: "peak", arch: "anti2", seed: "cv-m25-anti2-hv6", objective: { starsMin: 1, pctMin: 50 }, startGold: 1600, startElixir: 1600, lootMult: 1.05, enemyScale: 0.81 },
  { id: 26, name: "Tesla Corner", mode: "hv", hall: 6, district: "peak", arch: "antiground", seed: "cv-m26-antiground-hv6", objective: { starsMin: 1, pctMin: 55 }, startGold: 1640, startElixir: 1640, lootMult: 1.06, enemyScale: 0.82 },
  { id: 27, name: "Wizard Post", mode: "hv", hall: 6, district: "peak", arch: "antiair", seed: "cv-m27-antiair-hv6", objective: { starsMin: 1, pctMin: 30 }, startGold: 1680, startElixir: 1680, lootMult: 1.07, enemyScale: 0.83 },
  { id: 28, name: "Crossfire", mode: "hv", hall: 6, district: "peak", arch: "spread", seed: "cv-m28-spread-hv6", objective: { starsMin: 1, pctMin: 35 }, startGold: 1720, startElixir: 1720, lootMult: 1.08, enemyScale: 0.85 },
  { id: 29, name: "Split Base", mode: "hv", hall: 7, district: "peak", arch: "noring", seed: "cv-m29-noring-hv7", objective: { starsMin: 1, pctMin: 40 }, startGold: 1760, startElixir: 1760, lootMult: 1.09, enemyScale: 0.86 },
  { id: 30, name: "Balloon Bait", mode: "hv", hall: 7, district: "peak", arch: "df", seed: "cv-m30-df-hv7", objective: { starsMin: 2, pctMin: 45 }, startGold: 1800, startElixir: 1800, lootMult: 1.1, enemyScale: 0.87 },
  { id: 31, name: "Giant Push", mode: "hv", hall: 7, district: "peak", arch: "ring", seed: "cv-m31-ring-hv7", objective: { starsMin: 2, pctMin: 50 }, startGold: 1840, startElixir: 1840, lootMult: 1.11, enemyScale: 0.88 },
  { id: 32, name: "Archer Rain", mode: "hv", hall: 7, district: "peak", arch: "comp", seed: "cv-m32-comp-hv7", objective: { starsMin: 2, pctMin: 55 }, startGold: 1880, startElixir: 1880, lootMult: 1.12, enemyScale: 0.89 },
  { id: 33, name: "Mining Camp", mode: "hv", hall: 8, district: "peak", arch: "anti2", seed: "cv-m33-anti2-hv8", objective: { starsMin: 2, pctMin: 30 }, startGold: 1920, startElixir: 1920, lootMult: 1.13, enemyScale: 0.91 },
  { id: 34, name: "Storages Out", mode: "hv", hall: 8, district: "peak", arch: "antiground", seed: "cv-m34-antiground-hv8", objective: { starsMin: 2, pctMin: 35 }, startGold: 1960, startElixir: 1960, lootMult: 1.14, enemyScale: 0.92 },
  { id: 35, name: "Ring Trap", mode: "hv", hall: 8, district: "peak", arch: "antiair", seed: "cv-m35-antiair-hv8", objective: { starsMin: 2, pctMin: 40 }, startGold: 2000, startElixir: 2000, lootMult: 1.15, enemyScale: 0.93 },
  { id: 36, name: "Open Core", mode: "hv", hall: 8, district: "peak", arch: "spread", seed: "cv-m36-spread-hv8", objective: { starsMin: 2, pctMin: 45 }, startGold: 2040, startElixir: 2040, lootMult: 1.16, enemyScale: 0.94 },
  { id: 37, name: "Double Mortar", mode: "hv", hall: 9, district: "peak", arch: "noring", seed: "cv-m37-noring-hv9", objective: { starsMin: 2, pctMin: 50 }, startGold: 2080, startElixir: 2080, lootMult: 1.17, enemyScale: 0.95 },
  { id: 38, name: "Sweeper Lane", mode: "hv", hall: 9, district: "peak", arch: "df", seed: "cv-m38-df-hv9", objective: { starsMin: 2, pctMin: 55 }, startGold: 2120, startElixir: 2120, lootMult: 1.18, enemyScale: 0.97 },
  { id: 39, name: "XBow Test", mode: "hv", hall: 9, district: "peak", arch: "ring", seed: "cv-m39-ring-hv9", objective: { starsMin: 2, pctMin: 30 }, startGold: 2160, startElixir: 2160, lootMult: 1.19, enemyScale: 0.98 },
  { id: 40, name: "Queen Yard", mode: "hv", hall: 9, district: "peak", arch: "comp", seed: "cv-m40-comp-hv9", objective: { starsMin: 2, pctMin: 35 }, startGold: 2200, startElixir: 2200, lootMult: 1.2, enemyScale: 0.99 },
  { id: 41, name: "War Entry", mode: "hv", hall: 9, district: "peak", arch: "antiair", seed: "cv-m41-antiair-hv9", objective: { starsMin: 1, pctMin: 35 }, startGold: 1835, startElixir: 1835, lootMult: 1.21, enemyScale: 0.96 },
  { id: 42, name: "Anti Hog", mode: "hv", hall: 9, district: "peak", arch: "spread", seed: "cv-m42-spread-hv9", objective: { starsMin: 1, pctMin: 40 }, startGold: 1870, startElixir: 1870, lootMult: 1.22, enemyScale: 0.97 },
  { id: 43, name: "Lava Bait", mode: "hv", hall: 9, district: "peak", arch: "noring", seed: "cv-m43-noring-hv9", objective: { starsMin: 1, pctMin: 45 }, startGold: 1905, startElixir: 1905, lootMult: 1.24, enemyScale: 0.98 },
  { id: 44, name: "Inferno Edge", mode: "hv", hall: 9, district: "peak", arch: "df", seed: "cv-m44-df-hv9", objective: { starsMin: 2, pctMin: 50 }, startGold: 1940, startElixir: 1940, lootMult: 1.25, enemyScale: 0.99 },
  { id: 45, name: "Core Vault", mode: "bb", hall: 2, district: "peak", arch: "ring", seed: "cv-m45-ring-bb2", objective: { starsMin: 1, pctMin: 55 }, startGold: 1975, startElixir: 1975, lootMult: 1.26, enemyScale: 1 },
  { id: 46, name: "Scatter Shot", mode: "hv", hall: 10, district: "peak", arch: "comp", seed: "cv-m46-comp-hv10", objective: { starsMin: 1, pctMin: 60 }, startGold: 2010, startElixir: 2010, lootMult: 1.27, enemyScale: 1.01 },
  { id: 47, name: "Eagle Nest", mode: "hv", hall: 10, district: "peak", arch: "anti2", seed: "cv-m47-anti2-hv10", objective: { starsMin: 1, pctMin: 65 }, startGold: 2045, startElixir: 2045, lootMult: 1.28, enemyScale: 1.02 },
  { id: 48, name: "Hero Dive", mode: "hv", hall: 10, district: "peak", arch: "antiground", seed: "cv-m48-antiground-hv10", objective: { starsMin: 2, pctMin: 35 }, startGold: 2080, startElixir: 2080, lootMult: 1.3, enemyScale: 1.03 },
  { id: 49, name: "Grand Warden", mode: "hv", hall: 10, district: "peak", arch: "antiair", seed: "cv-m49-antiair-hv10", objective: { starsMin: 1, pctMin: 40 }, startGold: 2115, startElixir: 2115, lootMult: 1.31, enemyScale: 1.04 },
  { id: 50, name: "Capital Gate", mode: "bb", hall: 2, district: "peak", arch: "spread", seed: "cv-m50-spread-bb2", objective: { starsMin: 1, pctMin: 45 }, startGold: 2150, startElixir: 2150, lootMult: 1.32, enemyScale: 1.05 },
  { id: 51, name: "Builder Trial", mode: "hv", hall: 11, district: "peak", arch: "noring", seed: "cv-m51-noring-hv11", objective: { starsMin: 1, pctMin: 50 }, startGold: 2185, startElixir: 2185, lootMult: 1.33, enemyScale: 1.06 },
  { id: 52, name: "Clockwork Yard", mode: "hv", hall: 11, district: "peak", arch: "df", seed: "cv-m52-df-hv11", objective: { starsMin: 2, pctMin: 55 }, startGold: 2220, startElixir: 2220, lootMult: 1.34, enemyScale: 1.07 },
  { id: 53, name: "Crusher Lane", mode: "hv", hall: 11, district: "peak", arch: "ring", seed: "cv-m53-ring-hv11", objective: { starsMin: 1, pctMin: 60 }, startGold: 2255, startElixir: 2255, lootMult: 1.36, enemyScale: 1.08 },
  { id: 54, name: "Gem Mine", mode: "hv", hall: 11, district: "peak", arch: "comp", seed: "cv-m54-comp-hv11", objective: { starsMin: 1, pctMin: 65 }, startGold: 2290, startElixir: 2290, lootMult: 1.37, enemyScale: 1.09 },
  { id: 55, name: "Double Perimeter", mode: "bb", hall: 3, district: "peak", arch: "anti2", seed: "cv-m55-anti2-bb3", objective: { starsMin: 1, pctMin: 35 }, startGold: 2325, startElixir: 2325, lootMult: 1.38, enemyScale: 1.1 },
  { id: 56, name: "Raged Barb", mode: "hv", hall: 12, district: "peak", arch: "antiground", seed: "cv-m56-antiground-hv12", objective: { starsMin: 2, pctMin: 40 }, startGold: 2360, startElixir: 2360, lootMult: 1.39, enemyScale: 1.11 },
  { id: 57, name: "Archer Tower Duo", mode: "hv", hall: 12, district: "peak", arch: "antiair", seed: "cv-m57-antiair-hv12", objective: { starsMin: 1, pctMin: 45 }, startGold: 2395, startElixir: 2395, lootMult: 1.4, enemyScale: 1.12 },
  { id: 58, name: "Multi Mortar", mode: "hv", hall: 12, district: "peak", arch: "spread", seed: "cv-m58-spread-hv12", objective: { starsMin: 1, pctMin: 50 }, startGold: 2430, startElixir: 2430, lootMult: 1.42, enemyScale: 1.13 },
  { id: 59, name: "Air Bomb Run", mode: "hv", hall: 12, district: "peak", arch: "noring", seed: "cv-m59-noring-hv12", objective: { starsMin: 1, pctMin: 55 }, startGold: 2465, startElixir: 2465, lootMult: 1.43, enemyScale: 1.14 },
  { id: 60, name: "Builder Hall Push", mode: "bb", hall: 3, district: "peak", arch: "df", seed: "cv-m60-df-bb3", objective: { starsMin: 2, pctMin: 60 }, startGold: 2500, startElixir: 2500, lootMult: 1.44, enemyScale: 1.15 },
  { id: 61, name: "Capital Peak", mode: "hv", hall: 12, district: "peak", arch: "anti2", seed: "cv-m61-anti2-hv12", objective: { starsMin: 1, pctMin: 40 }, startGold: 2230, startElixir: 2230, lootMult: 1.51, enemyScale: 1.06 },
  { id: 62, name: "Barbarian Camp", mode: "hv", hall: 12, district: "peak", arch: "antiground", seed: "cv-m62-antiground-hv12", objective: { starsMin: 1, pctMin: 45 }, startGold: 2260, startElixir: 2260, lootMult: 1.53, enemyScale: 1.07 },
  { id: 63, name: "Dragon Cliffs", mode: "bb", hall: 5, district: "peak", arch: "antiair", seed: "cv-m63-antiair-bb5", objective: { starsMin: 2, pctMin: 50 }, startGold: 2290, startElixir: 2290, lootMult: 1.54, enemyScale: 1.08 },
  { id: 64, name: "Balloon Lagoon", mode: "cc", hall: 2, district: "balloon", arch: "spread", seed: "cv-m64-spread-cc2", objective: { starsMin: 1, pctMin: 55 }, startGold: 2320, startElixir: 2320, lootMult: 1.56, enemyScale: 1.09 },
  { id: 65, name: "Builder Workshop", mode: "hv", hall: 12, district: "peak", arch: "noring", seed: "cv-m65-noring-hv12", objective: { starsMin: 1, pctMin: 60 }, startGold: 2350, startElixir: 2350, lootMult: 1.57, enemyScale: 1.1 },
  { id: 66, name: "Goblin Valley", mode: "bb", hall: 5, district: "peak", arch: "df", seed: "cv-m66-df-bb5", objective: { starsMin: 2, pctMin: 65 }, startGold: 2380, startElixir: 2380, lootMult: 1.59, enemyScale: 1.11 },
  { id: 67, name: "Capital Forge", mode: "hv", hall: 12, district: "peak", arch: "ring", seed: "cv-m67-ring-hv12", objective: { starsMin: 1, pctMin: 40 }, startGold: 2410, startElixir: 2410, lootMult: 1.6, enemyScale: 1.12 },
  { id: 68, name: "Clan Barracks", mode: "cc", hall: 2, district: "barbarian", arch: "comp", seed: "cv-m68-comp-cc2", objective: { starsMin: 1, pctMin: 45 }, startGold: 2440, startElixir: 2440, lootMult: 1.62, enemyScale: 1.13 },
  { id: 69, name: "Super Giant", mode: "bb", hall: 6, district: "peak", arch: "anti2", seed: "cv-m69-anti2-bb6", objective: { starsMin: 2, pctMin: 50 }, startGold: 2470, startElixir: 2470, lootMult: 1.64, enemyScale: 1.14 },
  { id: 70, name: "Rocket Spear", mode: "hv", hall: 13, district: "peak", arch: "antiground", seed: "cv-m70-antiground-hv13", objective: { starsMin: 1, pctMin: 55 }, startGold: 2500, startElixir: 2500, lootMult: 1.65, enemyScale: 1.15 },
  { id: 71, name: "Inferno Capital", mode: "hv", hall: 13, district: "peak", arch: "antiair", seed: "cv-m71-antiair-hv13", objective: { starsMin: 1, pctMin: 60 }, startGold: 2530, startElixir: 2530, lootMult: 1.67, enemyScale: 1.16 },
  { id: 72, name: "Raid Capital", mode: "cc", hall: 3, district: "goblin", arch: "spread", seed: "cv-m72-spread-cc3", objective: { starsMin: 2, pctMin: 65 }, startGold: 2560, startElixir: 2560, lootMult: 1.68, enemyScale: 1.17 },
  { id: 73, name: "Mega Mine", mode: "hv", hall: 13, district: "peak", arch: "noring", seed: "cv-m73-noring-hv13", objective: { starsMin: 1, pctMin: 40 }, startGold: 2590, startElixir: 2590, lootMult: 1.7, enemyScale: 1.18 },
  { id: 74, name: "Hog Raider", mode: "hv", hall: 13, district: "peak", arch: "df", seed: "cv-m74-df-hv13", objective: { starsMin: 1, pctMin: 45 }, startGold: 2620, startElixir: 2620, lootMult: 1.71, enemyScale: 1.19 },
  { id: 75, name: "Power PEKKA", mode: "bb", hall: 7, district: "peak", arch: "ring", seed: "cv-m75-ring-bb7", objective: { starsMin: 2, pctMin: 50 }, startGold: 2650, startElixir: 2650, lootMult: 1.73, enemyScale: 1.2 },
  { id: 76, name: "War Base Alpha", mode: "cc", hall: 3, district: "balloon", arch: "comp", seed: "cv-m76-comp-cc3", objective: { starsMin: 1, pctMin: 55 }, startGold: 2680, startElixir: 2680, lootMult: 1.74, enemyScale: 1.21 },
  { id: 77, name: "War Base Beta", mode: "hv", hall: 14, district: "peak", arch: "anti2", seed: "cv-m77-anti2-hv14", objective: { starsMin: 1, pctMin: 60 }, startGold: 2710, startElixir: 2710, lootMult: 1.75, enemyScale: 1.22 },
  { id: 78, name: "War Base Gamma", mode: "bb", hall: 7, district: "peak", arch: "antiground", seed: "cv-m78-antiground-bb7", objective: { starsMin: 2, pctMin: 65 }, startGold: 2740, startElixir: 2740, lootMult: 1.77, enemyScale: 1.23 },
  { id: 79, name: "War Base Delta", mode: "hv", hall: 14, district: "peak", arch: "antiair", seed: "cv-m79-antiair-hv14", objective: { starsMin: 1, pctMin: 40 }, startGold: 2770, startElixir: 2770, lootMult: 1.78, enemyScale: 1.24 },
  { id: 80, name: "War Base Epsilon", mode: "cc", hall: 4, district: "barbarian", arch: "spread", seed: "cv-m80-spread-cc4", objective: { starsMin: 1, pctMin: 45 }, startGold: 2800, startElixir: 2800, lootMult: 1.8, enemyScale: 1.25 },
  { id: 81, name: "Siege Yard", mode: "cc", hall: 6, district: "peak", arch: "antiground", seed: "cv-m81-antiground-cc6", objective: { starsMin: 2, pctMin: 45 }, startGold: 2625, startElixir: 2625, lootMult: 1.82, enemyScale: 1.16 },
  { id: 82, name: "Dark Elixir", mode: "bb", hall: 8, district: "peak", arch: "antiair", seed: "cv-m82-antiair-bb8", objective: { starsMin: 2, pctMin: 50 }, startGold: 2650, startElixir: 2650, lootMult: 1.84, enemyScale: 1.17 },
  { id: 83, name: "Scatter Maze", mode: "hv", hall: 14, district: "peak", arch: "spread", seed: "cv-m83-spread-hv14", objective: { starsMin: 2, pctMin: 55 }, startGold: 2675, startElixir: 2675, lootMult: 1.86, enemyScale: 1.19 },
  { id: 84, name: "Monolith Gate", mode: "cc", hall: 6, district: "balloon", arch: "noring", seed: "cv-m84-noring-cc6", objective: { starsMin: 2, pctMin: 60 }, startGold: 2700, startElixir: 2700, lootMult: 1.88, enemyScale: 1.2 },
  { id: 85, name: "Spell Tower", mode: "hv", hall: 14, district: "peak", arch: "df", seed: "cv-m85-df-hv14", objective: { starsMin: 2, pctMin: 65 }, startGold: 2725, startElixir: 2725, lootMult: 1.9, enemyScale: 1.21 },
  { id: 86, name: "Hero Hall", mode: "bb", hall: 8, district: "peak", arch: "ring", seed: "cv-m86-ring-bb8", objective: { starsMin: 2, pctMin: 70 }, startGold: 2750, startElixir: 2750, lootMult: 1.92, enemyScale: 1.22 },
  { id: 87, name: "Multi Inferno", mode: "cc", hall: 6, district: "peak", arch: "comp", seed: "cv-m87-comp-cc6", objective: { starsMin: 2, pctMin: 75 }, startGold: 2775, startElixir: 2775, lootMult: 1.94, enemyScale: 1.23 },
  { id: 88, name: "Ricochet Lane", mode: "bb", hall: 8, district: "peak", arch: "anti2", seed: "cv-m88-anti2-bb8", objective: { starsMin: 2, pctMin: 80 }, startGold: 2800, startElixir: 2800, lootMult: 1.96, enemyScale: 1.25 },
  { id: 89, name: "Firespitter", mode: "hv", hall: 14, district: "peak", arch: "antiground", seed: "cv-m89-antiground-hv14", objective: { starsMin: 2, pctMin: 45 }, startGold: 2825, startElixir: 2825, lootMult: 1.98, enemyScale: 1.26 },
  { id: 90, name: "Poison Trap", mode: "cc", hall: 7, district: "balloon", arch: "antiair", seed: "cv-m90-antiair-cc7", objective: { starsMin: 2, pctMin: 50 }, startGold: 2850, startElixir: 2850, lootMult: 2, enemyScale: 1.27 },
  { id: 91, name: "Champion Yard", mode: "hv", hall: 15, district: "peak", arch: "spread", seed: "cv-m91-spread-hv15", objective: { starsMin: 2, pctMin: 55 }, startGold: 2875, startElixir: 2875, lootMult: 2.02, enemyScale: 1.28 },
  { id: 92, name: "Legend Raid", mode: "bb", hall: 9, district: "peak", arch: "noring", seed: "cv-m92-noring-bb9", objective: { starsMin: 2, pctMin: 60 }, startGold: 2900, startElixir: 2900, lootMult: 2.04, enemyScale: 1.29 },
  { id: 93, name: "Master League", mode: "cc", hall: 7, district: "peak", arch: "df", seed: "cv-m93-df-cc7", objective: { starsMin: 2, pctMin: 65 }, startGold: 2925, startElixir: 2925, lootMult: 2.06, enemyScale: 1.31 },
  { id: 94, name: "Titan Push", mode: "bb", hall: 9, district: "peak", arch: "ring", seed: "cv-m94-ring-bb9", objective: { starsMin: 2, pctMin: 70 }, startGold: 2950, startElixir: 2950, lootMult: 2.08, enemyScale: 1.32 },
  { id: 95, name: "Warden Walk", mode: "hv", hall: 15, district: "peak", arch: "comp", seed: "cv-m95-comp-hv15", objective: { starsMin: 2, pctMin: 75 }, startGold: 2975, startElixir: 2975, lootMult: 2.1, enemyScale: 1.33 },
  { id: 96, name: "Electro Siege", mode: "cc", hall: 8, district: "balloon", arch: "anti2", seed: "cv-m96-anti2-cc8", objective: { starsMin: 2, pctMin: 80 }, startGold: 3000, startElixir: 3000, lootMult: 2.12, enemyScale: 1.34 },
  { id: 97, name: "Dragon Lair", mode: "hv", hall: 15, district: "peak", arch: "antiground", seed: "cv-m97-antiground-hv15", objective: { starsMin: 2, pctMin: 45 }, startGold: 3025, startElixir: 3025, lootMult: 2.14, enemyScale: 1.35 },
  { id: 98, name: "Smash & Grab", mode: "bb", hall: 10, district: "peak", arch: "antiair", seed: "cv-m98-antiair-bb10", objective: { starsMin: 2, pctMin: 50 }, startGold: 3050, startElixir: 3050, lootMult: 2.16, enemyScale: 1.37 },
  { id: 99, name: "Final Stand", mode: "cc", hall: 8, district: "peak", arch: "spread", seed: "cv-m99-spread-cc8", objective: { starsMin: 2, pctMin: 55 }, startGold: 3075, startElixir: 3075, lootMult: 2.18, enemyScale: 1.38 },
  { id: 100, name: "Eternal Siege", mode: "bb", hall: 10, district: "peak", arch: "noring", seed: "cv-m100-noring-bb10", objective: { starsMin: 2, pctMin: 60 }, startGold: 3100, startElixir: 3100, lootMult: 2.2, enemyScale: 1.39 },
];

/* Ported from generateMission() in Gaming/clash-village.js. */
export function generateMission(n: number): MissionDef {
  const index = Math.max(0, Math.floor(n) - 101);
  const modes: readonly VillageMode[] = ["hv", "bb", "cc"];
  const mode = modes[index % 3] ?? "hv";
  const hallMax = LVLMAX[mode] || 10;
  const hall = Math.max(1, Math.min(hallMax, 1 + (Math.floor(index / 3) % hallMax)));
  const arch = ARCH[(index + Math.floor(index / 3)) % ARCH.length]?.id ?? "ring";
  const district = mode === "cc" ? (DISTRICTS[index % DISTRICTS.length]?.id ?? "peak") : "peak";
  const starsMin = index % 4 === 0 ? 2 : 1;
  const pctMin = Math.min(95, 35 + ((index * 7) % 55));
  const lootMult = Number((1.8 + Math.min(2.5, index * 0.01)).toFixed(2));
  const startGold = 2600 + (index % 6) * 120;
  const startElixir = 2600 + ((index + 2) % 6) * 120;
  const enemyScale = Number((1.15 + Math.min(1.2, index * 0.004)).toFixed(2));
  return {
    id: n,
    name: `Endless Raid ${n}`,
    mode,
    hall,
    district,
    arch,
    seed: `cv-endless-${n}-${arch}-${mode}${hall}`,
    objective: { starsMin, pctMin: Math.max(pctMin, starsMin >= 2 ? 50 : pctMin) },
    startGold,
    startElixir,
    lootMult,
    enemyScale,
    endless: true,
  };
}

function difficultyFor(mission: MissionDef): number {
  return Math.max(1, Math.min(10, Math.ceil(mission.hall / 2)));
}

export const clashVillageCampaign: LevelCampaign<MissionDef> = {
  gameId: "clash-village",
  levels: staticLevels("clash-village", LEGACY_MISSIONS, {
    difficulty: (index) => {
      const mission = LEGACY_MISSIONS[index - 1];
      return mission ? difficultyFor(mission) : undefined;
    },
  }),
  generate(index) {
    const mission = generateMission(index);
    return {
      id: `clash-village-${index}`,
      index,
      difficulty: 10,
      data: mission,
    };
  },
};

export function levelConfig(index: number): MissionDef {
  return getLevel(clashVillageCampaign, index).data;
}

/** True when the mission points at a grid the engine knows. */
export function missionModeValid(mission: MissionDef): boolean {
  return mission.mode in GRID;
}
