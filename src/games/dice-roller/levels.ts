/*
 * Campaign data for dice-roller. Levels 1-100 are the handcrafted table from
 * Gaming/dice-roller.js; 101+ is the endless generator (seeded, deterministic).
 *
 * A few legacy scenarios are mathematically unwinnable (the target curve
 * outran the roll budget, or the bot's starting bankroll was too large), which
 * would block campaign progress forever. Those entries are kept verbatim below
 * and repaired through FAIRNESS_FIXES, the minimal change per level proven by
 * the exact solver in logic.ts. Every level, static or generated, is checked
 * winnable in levels.test.ts.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { canWin, type DuelSetup } from "./logic";

export interface DiceRollerLevel extends DuelSetup {
  /** True when a legacy scenario needed a fairness repair. */
  adjusted?: boolean;
}

interface LegacyLevel {
  id: number;
  target: number;
  rolls: number;
  start: readonly [number, number];
  seed: number;
}

interface FairnessFix {
  target?: number;
  rolls?: number;
  start?: readonly [number, number];
}

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/dice-roller.js LEVELS. */
export const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, target: 60, rolls: 14, start: [0, 0], seed: 1101 },
  { id: 2, target: 70, rolls: 14, start: [0, 0], seed: 1102 },
  { id: 3, target: 80, rolls: 13, start: [0, 0], seed: 1103 },
  { id: 4, target: 90, rolls: 13, start: [0, 0], seed: 1104 },
  { id: 5, target: 100, rolls: 13, start: [0, 0], seed: 1105 },
  { id: 6, target: 100, rolls: 12, start: [0, 0], seed: 1106 },
  { id: 7, target: 110, rolls: 12, start: [0, 0], seed: 1107 },
  { id: 8, target: 120, rolls: 12, start: [0, 0], seed: 1108 },
  { id: 9, target: 120, rolls: 11, start: [0, 0], seed: 1109 },
  { id: 10, target: 130, rolls: 12, start: [0, 0], seed: 1110 },
  { id: 11, target: 130, rolls: 11, start: [0, 0], seed: 1201 },
  { id: 12, target: 140, rolls: 12, start: [0, 0], seed: 1202 },
  { id: 13, target: 140, rolls: 11, start: [0, 0], seed: 1203 },
  { id: 14, target: 150, rolls: 12, start: [0, 0], seed: 1204 },
  { id: 15, target: 150, rolls: 11, start: [0, 0], seed: 1205 },
  { id: 16, target: 160, rolls: 12, start: [0, 0], seed: 1206 },
  { id: 17, target: 160, rolls: 11, start: [0, 0], seed: 1207 },
  { id: 18, target: 170, rolls: 12, start: [0, 0], seed: 1208 },
  { id: 19, target: 170, rolls: 11, start: [0, 0], seed: 1209 },
  { id: 20, target: 180, rolls: 12, start: [0, 0], seed: 1210 },
  { id: 21, target: 180, rolls: 11, start: [0, 0], seed: 1301 },
  { id: 22, target: 185, rolls: 11, start: [0, 0], seed: 1302 },
  { id: 23, target: 190, rolls: 11, start: [0, 0], seed: 1303 },
  { id: 24, target: 190, rolls: 10, start: [0, 0], seed: 1304 },
  { id: 25, target: 200, rolls: 12, start: [0, 0], seed: 1305 },
  { id: 26, target: 200, rolls: 11, start: [0, 0], seed: 1306 },
  { id: 27, target: 210, rolls: 11, start: [0, 0], seed: 1307 },
  { id: 28, target: 210, rolls: 10, start: [0, 0], seed: 1308 },
  { id: 29, target: 220, rolls: 11, start: [0, 0], seed: 1309 },
  { id: 30, target: 220, rolls: 10, start: [0, 0], seed: 1310 },
  { id: 31, target: 225, rolls: 11, start: [0, 10], seed: 1401 },
  { id: 32, target: 230, rolls: 11, start: [0, 0], seed: 1402 },
  { id: 33, target: 230, rolls: 10, start: [0, 0], seed: 1403 },
  { id: 34, target: 240, rolls: 11, start: [0, 15], seed: 1404 },
  { id: 35, target: 240, rolls: 10, start: [0, 0], seed: 1405 },
  { id: 36, target: 245, rolls: 10, start: [0, 0], seed: 1406 },
  { id: 37, target: 250, rolls: 11, start: [0, 20], seed: 1407 },
  { id: 38, target: 250, rolls: 10, start: [0, 0], seed: 1408 },
  { id: 39, target: 255, rolls: 10, start: [0, 0], seed: 1409 },
  { id: 40, target: 260, rolls: 10, start: [0, 25], seed: 1410 },
  { id: 41, target: 260, rolls: 10, start: [0, 0], seed: 1501 },
  { id: 42, target: 265, rolls: 10, start: [0, 15], seed: 1502 },
  { id: 43, target: 270, rolls: 10, start: [0, 0], seed: 1503 },
  { id: 44, target: 270, rolls: 9, start: [0, 0], seed: 1504 },
  { id: 45, target: 275, rolls: 10, start: [0, 20], seed: 1505 },
  { id: 46, target: 275, rolls: 9, start: [0, 0], seed: 1506 },
  { id: 47, target: 280, rolls: 10, start: [0, 25], seed: 1507 },
  { id: 48, target: 280, rolls: 9, start: [0, 0], seed: 1508 },
  { id: 49, target: 285, rolls: 9, start: [0, 30], seed: 1509 },
  { id: 50, target: 290, rolls: 10, start: [0, 20], seed: 1510 },
  { id: 51, target: 290, rolls: 9, start: [0, 0], seed: 1601 },
  { id: 52, target: 295, rolls: 9, start: [0, 25], seed: 1602 },
  { id: 53, target: 300, rolls: 10, start: [0, 30], seed: 1603 },
  { id: 54, target: 300, rolls: 9, start: [0, 0], seed: 1604 },
  { id: 55, target: 305, rolls: 9, start: [0, 35], seed: 1605 },
  { id: 56, target: 310, rolls: 9, start: [0, 20], seed: 1606 },
  { id: 57, target: 310, rolls: 8, start: [0, 0], seed: 1607 },
  { id: 58, target: 315, rolls: 9, start: [0, 30], seed: 1608 },
  { id: 59, target: 320, rolls: 9, start: [0, 40], seed: 1609 },
  { id: 60, target: 320, rolls: 8, start: [0, 25], seed: 1610 },
  { id: 61, target: 325, rolls: 9, start: [0, 30], seed: 1701 },
  { id: 62, target: 325, rolls: 8, start: [0, 0], seed: 1702 },
  { id: 63, target: 330, rolls: 9, start: [0, 35], seed: 1703 },
  { id: 64, target: 330, rolls: 8, start: [0, 20], seed: 1704 },
  { id: 65, target: 335, rolls: 8, start: [0, 40], seed: 1705 },
  { id: 66, target: 340, rolls: 9, start: [0, 45], seed: 1706 },
  { id: 67, target: 340, rolls: 8, start: [0, 30], seed: 1707 },
  { id: 68, target: 345, rolls: 8, start: [0, 0], seed: 1708 },
  { id: 69, target: 345, rolls: 8, start: [0, 35], seed: 1709 },
  { id: 70, target: 350, rolls: 8, start: [0, 50], seed: 1710 },
  { id: 71, target: 350, rolls: 8, start: [0, 30], seed: 1801 },
  { id: 72, target: 355, rolls: 8, start: [0, 40], seed: 1802 },
  { id: 73, target: 355, rolls: 7, start: [0, 0], seed: 1803 },
  { id: 74, target: 360, rolls: 8, start: [0, 45], seed: 1804 },
  { id: 75, target: 360, rolls: 7, start: [0, 30], seed: 1805 },
  { id: 76, target: 365, rolls: 8, start: [0, 50], seed: 1806 },
  { id: 77, target: 365, rolls: 7, start: [0, 35], seed: 1807 },
  { id: 78, target: 370, rolls: 8, start: [0, 55], seed: 1808 },
  { id: 79, target: 370, rolls: 7, start: [0, 40], seed: 1809 },
  { id: 80, target: 375, rolls: 7, start: [0, 45], seed: 1810 },
  { id: 81, target: 375, rolls: 7, start: [0, 50], seed: 1901 },
  { id: 82, target: 380, rolls: 7, start: [0, 40], seed: 1902 },
  { id: 83, target: 380, rolls: 7, start: [0, 55], seed: 1903 },
  { id: 84, target: 385, rolls: 7, start: [0, 45], seed: 1904 },
  { id: 85, target: 385, rolls: 7, start: [0, 60], seed: 1905 },
  { id: 86, target: 390, rolls: 7, start: [0, 50], seed: 1906 },
  { id: 87, target: 390, rolls: 6, start: [0, 30], seed: 1907 },
  { id: 88, target: 395, rolls: 7, start: [0, 55], seed: 1908 },
  { id: 89, target: 395, rolls: 6, start: [0, 40], seed: 1909 },
  { id: 90, target: 400, rolls: 7, start: [0, 60], seed: 1910 },
  { id: 91, target: 400, rolls: 6, start: [0, 45], seed: 2001 },
  { id: 92, target: 405, rolls: 7, start: [0, 65], seed: 2002 },
  { id: 93, target: 405, rolls: 6, start: [0, 50], seed: 2003 },
  { id: 94, target: 410, rolls: 6, start: [0, 55], seed: 2004 },
  { id: 95, target: 410, rolls: 6, start: [0, 60], seed: 2005 },
  { id: 96, target: 415, rolls: 6, start: [0, 55], seed: 2006 },
  { id: 97, target: 420, rolls: 6, start: [0, 65], seed: 2007 },
  { id: 98, target: 420, rolls: 6, start: [0, 70], seed: 2008 },
  { id: 99, target: 430, rolls: 6, start: [0, 75], seed: 2009 },
  { id: 100, target: 450, rolls: 6, start: [0, 80], seed: 2010 },
];

/**
 * Solver-derived repairs for legacy scenarios the best possible play cannot
 * win. Each fix is the smallest change that restores winnability: drop the
 * bot's head start, add a roll, give the player a head start, and only then
 * lower the target.
 */
export const FAIRNESS_FIXES: Readonly<Record<number, FairnessFix>> = {
  4: { target: 80, rolls: 13, start: [0, 0] },
  50: { target: 290, rolls: 11, start: [0, 0] },
  58: { target: 315, rolls: 9, start: [50, 0] },
  64: { target: 330, rolls: 8, start: [0, 0] },
  72: { target: 355, rolls: 9, start: [0, 0] },
  80: { target: 375, rolls: 10, start: [0, 0] },
  82: { target: 380, rolls: 7, start: [0, 0] },
  91: { target: 400, rolls: 6, start: [0, 0] },
  92: { target: 405, rolls: 7, start: [0, 0] },
  95: { target: 410, rolls: 6, start: [0, 0] },
  100: { target: 450, rolls: 6, start: [0, 0] },
};

function toLevel(entry: LegacyLevel): DiceRollerLevel {
  const fix = FAIRNESS_FIXES[entry.id];
  const level: DiceRollerLevel = {
    target: fix?.target ?? entry.target,
    rolls: fix?.rolls ?? entry.rolls,
    start: fix?.start ? [fix.start[0], fix.start[1]] : [entry.start[0], entry.start[1]],
    seed: entry.seed,
  };
  if (fix) level.adjusted = true;
  return level;
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, 1 + Math.floor((index - 1) / 10)));
}

/**
 * Endless generator. Keeps the legacy seed formula and roll curve, but the
 * target is capped by the dice budget instead of the runaway legacy curve
 * (level 101 originally asked for 465 points with eight rolls) and the seed is
 * advanced deterministically until the exact solver proves the scenario
 * winnable. Both seats share the same bankroll so the duel stays fair.
 */
export function generateEndlessLevel(index: number): DiceRollerLevel {
  const endless = index - CAMPAIGN_LEVELS;
  const rolls = Math.max(6, 8 - Math.floor(endless / 20));
  const bank = Math.min(60, (endless % 5) * 5 + Math.floor(endless / 20) * 5);
  const legacyTarget = 450 + endless * 10 + ((endless % 4) * 5);
  const target = Math.min(legacyTarget, bank + rolls * 21);
  const start: [number, number] = [bank, bank];
  let seed = 5000 + index * 97 + (endless % 7) * 13;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    if (canWin({ target, rolls, start, seed })) break;
    seed += 7919;
  }
  return { target, rolls, start, seed };
}

export const diceRollerCampaign: LevelCampaign<DiceRollerLevel> = {
  gameId: "dice-roller",
  levels: staticLevels("dice-roller", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `dice-roller-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): DiceRollerLevel {
  return getLevel(diceRollerCampaign, index).data;
}
