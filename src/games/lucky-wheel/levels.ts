/*
 * Lucky Wheel campaign data. Levels 1-100 are the handcrafted scenarios from
 * Gaming/lucky-wheel.js (the legacy LEVELS table, extracted verbatim); 101+ is
 * the legacy endless generator, deterministic per index.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import { generateLevelData, type LuckyWheelLevel, type LuckyWheelLevelData } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/** The 100 legacy scenarios, in their original order. */
export const LEGACY_LEVELS: readonly LuckyWheelLevelData[] = [
  { name: "First Spin", modal: 120, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 140 }, seed: 1101, script: [4,0,4,1,4,2,3,4,0,4] },
  { name: "Coin Warmup", modal: 100, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 130 }, seed: 1102, script: [4,1,4,2,0,4,3,0,4,1] },
  { name: "Lucky Start", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 140 }, seed: 1103, script: [4,4,2,4,1,4,3,0,4,0,4,2] },
  { name: "Steady Gain", modal: 110, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 150 }, seed: 1104, script: [4,4,0,4,4,2,3,4,0,0,1,4] },
  { name: "Prize Peek", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "collect", count: 2 }, seed: 1105, script: [0,4,1,3,2,3,4,0,1,2,3,4] },
  { name: "Triple Pick", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "collect", count: 3 }, seed: 1106, script: [0,1,2,4,3,3,4,0,1,2,3,4] },
  { name: "Safe Balance", modal: 130, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 160 }, seed: 1107, script: [4,4,0,4,1,2,3,4,0,4] },
  { name: "Gem Hunt", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "collect", count: 3 }, seed: 1108, script: [2,4,0,1,4,3,0,2,0,1,3,4] },
  { name: "Coin Boost", modal: 90, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 130 }, seed: 1109, script: [4,4,4,1,4,2,4,3,0,0,4,1] },
  { name: "Warmup Finale", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 160 }, seed: 1110, script: [5,0,4,1,2,4,3,0,4,0,1,2] },
  { name: "Budget Spin", modal: 100, spinCost: 10, maxSpins: 11, target: { type: "balance", value: 140 }, seed: 1201, script: [4,4,0,4,1,4,2,4,3,0,1] },
  { name: "Small Steps", modal: 90, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 130 }, seed: 1202, script: [4,4,0,4,1,4,2,4,3,0,1,2] },
  { name: "Candy Cash", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "collect", count: 3 }, seed: 1203, script: [1,0,4,2,3,3,4,1,0,2,3,4] },
  { name: "Tight Purse", modal: 80, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 120 }, seed: 1204, script: [4,4,4,4,4,1,2,3,0,1,2,4] },
  { name: "Four of a Kind", modal: 100, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 4 }, seed: 1205, script: [0,1,2,3,4,0,4,0,1,2,3,4,0,0] },
  { name: "Coin Route", modal: 100, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 150 }, seed: 1206, script: [4,4,4,0,4,1,4,2,3,4] },
  { name: "Mystery Walk", modal: 110, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 150 }, seed: 1207, script: [4,4,0,4,1,2,4,3,0,4,0,1] },
  { name: "Ticket Dash", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "collect", count: 3 }, seed: 1208, script: [3,4,0,1,2,0,4,3,0,1,2,4] },
  { name: "Lean Budget", modal: 80, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 110 }, seed: 1209, script: [4,0,4,1,4,2,3,0,4,0] },
  { name: "Double Five", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 170 }, seed: 1210, script: [5,5,4,0,1,2,3,4,0,1,2,4] },
  { name: "Collector", modal: 110, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 4 }, seed: 1211, script: [0,2,4,1,3,0,4,0,2,1,3,4,0,0] },
  { name: "Narrow Margin", modal: 90, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 130 }, seed: 1212, script: [4,4,4,4,0,2,3,0,4,1] },
  { name: "Star Saver", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "collect", count: 3 }, seed: 1213, script: [0,4,2,1,3,3,4,0,2,1,3,4] },
  { name: "Coin Ladder", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 160 }, seed: 1214, script: [5,4,0,4,1,4,2,3,0,1,4,2] },
  { name: "Checkpoint", modal: 120, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 180 }, seed: 1215, script: [5,4,4,1,2,3,4,0,0,1,2,4] },
  { name: "Tighter Spins", modal: 90, spinCost: 10, maxSpins: 9, target: { type: "balance", value: 130 }, seed: 1301, script: [4,4,4,4,1,2,3,0,4] },
  { name: "Risky Bet", modal: 80, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 130 }, seed: 1302, script: [5,0,1,4,2,3,0,4,0,1] },
  { name: "Four Corners", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "collect", count: 4 }, seed: 1303, script: [0,3,4,1,2,0,4,0,3,1,2,4] },
  { name: "Mystery Budget", modal: 90, spinCost: 10, maxSpins: 11, target: { type: "balance", value: 130 }, seed: 1304, script: [4,4,0,4,1,2,4,3,0,4,0] },
  { name: "Gem Rush", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "collect", count: 4 }, seed: 1305, script: [2,0,1,3,4,0,2,0,1,3,4,0] },
  { name: "High Cost", modal: 140, spinCost: 15, maxSpins: 10, target: { type: "balance", value: 170 }, seed: 1306, script: [4,5,0,1,2,4,3,0,4,0] },
  { name: "Slim Wallet", modal: 70, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 110 }, seed: 1307, script: [4,4,4,4,1,2,3,0,4,1] },
  { name: "Five Hunt", modal: 110, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 5 }, seed: 1308, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1] },
  { name: "Big Push", modal: 100, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 170 }, seed: 1309, script: [5,5,0,1,4,2,3,0,4,1] },
  { name: "Candy Storm", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "collect", count: 4 }, seed: 1310, script: [1,2,0,3,4,0,1,2,0,3,4,0] },
  { name: "Nerve Test", modal: 80, spinCost: 10, maxSpins: 9, target: { type: "balance", value: 120 }, seed: 1311, script: [4,4,4,4,1,2,3,0,4] },
  { name: "Prize Streak", modal: 110, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 5 }, seed: 1312, script: [3,0,1,2,4,7,3,0,1,2,4,0,3,0] },
  { name: "Costly Spins", modal: 160, spinCost: 20, maxSpins: 10, target: { type: "balance", value: 200 }, seed: 1313, script: [5,4,5,0,1,2,3,0,4,1] },
  { name: "Balance Beam", modal: 90, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 140 }, seed: 1314, script: [5,0,4,1,2,3,0,4,0,1] },
  { name: "Midway Mark", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 170 }, seed: 1315, script: [5,5,4,0,1,2,3,0,4,1,2,4] },
  { name: "Collector II", modal: 120, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 4 }, seed: 1401, script: [0,1,2,3,4,0,4,0,1,2,3,4,0,0] },
  { name: "Five Pieces", modal: 120, spinCost: 10, maxSpins: 16, target: { type: "collect", count: 5 }, seed: 1402, script: [0,1,2,3,4,7,4,0,1,2,3,4,0,0,1,2] },
  { name: "Full Set Chase", modal: 130, spinCost: 10, maxSpins: 18, target: { type: "all" }, seed: 1403, script: [0,1,2,3,4,7,4,0,1,2,3,4,0,0,1,2,3,4] },
  { name: "Ticket Run", modal: 100, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 5 }, seed: 1404, script: [3,0,2,1,4,7,3,0,2,1,4,0,3,0] },
  { name: "Mystery Set", modal: 110, spinCost: 10, maxSpins: 16, target: { type: "collect", count: 5 }, seed: 1405, script: [7,0,1,2,3,4,0,0,1,2,3,4,0,0,1,2] },
  { name: "Coin Collector", modal: 100, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 5 }, seed: 1406, script: [4,0,1,2,3,7,4,0,1,2,3,0,4,0] },
  { name: "All Six", modal: 140, spinCost: 10, maxSpins: 18, target: { type: "all" }, seed: 1407, script: [0,4,1,2,3,7,4,0,1,2,3,0,4,0,1,2,3,4] },
  { name: "Tight Collection", modal: 90, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 5 }, seed: 1408, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1] },
  { name: "Jackpot Dream", modal: 120, spinCost: 10, maxSpins: 15, target: { type: "jackpot" }, seed: 1409, script: [4,0,1,2,3,0,4,0,1,2,3,4,0,0,6] },
  { name: "Halfway Jackpot", modal: 150, spinCost: 10, maxSpins: 12, target: { type: "jackpot" }, seed: 1410, script: [4,0,1,2,3,0,4,0,1,2,3,6] },
  { name: "Pressure", modal: 80, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 120 }, seed: 1501, script: [4,4,4,4,1,2,3,0,4,1] },
  { name: "Expensive Wheel", modal: 150, spinCost: 15, maxSpins: 12, target: { type: "balance", value: 190 }, seed: 1502, script: [5,4,0,1,2,4,3,0,4,0,1,2] },
  { name: "Five Under", modal: 100, spinCost: 10, maxSpins: 13, target: { type: "collect", count: 5 }, seed: 1503, script: [0,1,2,3,7,4,0,1,2,3,4,0,0] },
  { name: "Balance Push", modal: 90, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 150 }, seed: 1504, script: [5,4,0,1,4,2,3,0,4,0] },
  { name: "All or Nothing", modal: 140, spinCost: 10, maxSpins: 16, target: { type: "all" }, seed: 1505, script: [0,1,2,3,4,7,4,0,1,2,3,4,0,0,1,2] },
  { name: "Lean Collect", modal: 90, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 5 }, seed: 1506, script: [0,2,1,3,4,7,0,2,1,3,4,0,0,2] },
  { name: "High Stakes", modal: 200, spinCost: 25, maxSpins: 10, target: { type: "balance", value: 260 }, seed: 1507, script: [5,5,5,0,1,2,3,0,4,1] },
  { name: "Quick Jackpot", modal: 120, spinCost: 10, maxSpins: 10, target: { type: "jackpot" }, seed: 1508, script: [4,0,1,2,3,0,4,0,1,6] },
  { name: "Scrimp", modal: 70, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 100 }, seed: 1509, script: [4,4,0,1,2,4,3,0,4,0] },
  { name: "Prize Marathon", modal: 130, spinCost: 10, maxSpins: 18, target: { type: "all" }, seed: 1510, script: [1,0,2,3,4,7,1,0,2,3,4,0,1,0,2,3,4,0] },
  { name: "Coin Squeeze", modal: 80, spinCost: 10, maxSpins: 9, target: { type: "balance", value: 120 }, seed: 1511, script: [5,0,4,1,2,3,0,4,0] },
  { name: "Four Fast", modal: 100, spinCost: 10, maxSpins: 10, target: { type: "collect", count: 4 }, seed: 1512, script: [0,1,2,3,4,0,4,0,1,2] },
  { name: "Bankroll Build", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 180 }, seed: 1513, script: [5,5,0,4,1,2,3,0,4,1,2,3] },
  { name: "Mystery Marathon", modal: 110, spinCost: 10, maxSpins: 16, target: { type: "collect", count: 5 }, seed: 1514, script: [7,0,1,2,3,4,0,0,1,2,3,4,0,0,1,2] },
  { name: "Edge Balance", modal: 70, spinCost: 10, maxSpins: 9, target: { type: "balance", value: 110 }, seed: 1515, script: [5,4,0,1,2,3,0,4,0] },
  { name: "Costly Hunt", modal: 140, spinCost: 15, maxSpins: 12, target: { type: "collect", count: 5 }, seed: 1601, script: [0,1,2,3,4,7,0,1,2,3,4,0] },
  { name: "Big Target", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 190 }, seed: 1602, script: [5,5,5,1,2,3,4,0,0,1,2,4] },
  { name: "All Six Tight", modal: 120, spinCost: 10, maxSpins: 16, target: { type: "all" }, seed: 1603, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1,2,3] },
  { name: "Jackpot Mid", modal: 130, spinCost: 10, maxSpins: 12, target: { type: "jackpot" }, seed: 1604, script: [4,0,1,2,3,0,4,0,1,2,6,4] },
  { name: "Thin Margin", modal: 70, spinCost: 10, maxSpins: 8, target: { type: "balance", value: 110 }, seed: 1605, script: [5,4,0,1,2,3,0,4] },
  { name: "Premium Spin", modal: 180, spinCost: 20, maxSpins: 10, target: { type: "balance", value: 240 }, seed: 1606, script: [5,5,0,1,4,2,3,0,4,1] },
  { name: "Five Sprint", modal: 100, spinCost: 10, maxSpins: 12, target: { type: "collect", count: 5 }, seed: 1607, script: [0,1,2,3,4,7,0,1,2,3,4,0] },
  { name: "Balance Grind", modal: 90, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 160 }, seed: 1608, script: [5,5,0,1,4,2,3,0,4,0,1,2] },
  { name: "Full House", modal: 140, spinCost: 10, maxSpins: 18, target: { type: "all" }, seed: 1609, script: [2,0,1,3,4,7,2,0,1,3,4,0,2,0,1,3,4,0] },
  { name: "Jackpot Pressure", modal: 100, spinCost: 10, maxSpins: 10, target: { type: "jackpot" }, seed: 1610, script: [4,0,1,2,3,0,4,0,1,6] },
  { name: "No Room", modal: 70, spinCost: 10, maxSpins: 9, target: { type: "balance", value: 120 }, seed: 1611, script: [5,4,0,4,1,2,3,0,0] },
  { name: "Collector III", modal: 110, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 5 }, seed: 1612, script: [3,1,0,2,4,7,3,1,0,2,4,0,3,1] },
  { name: "High Roller", modal: 250, spinCost: 25, maxSpins: 12, target: { type: "balance", value: 330 }, seed: 1613, script: [5,5,5,5,0,1,2,3,0,4,1,2] },
  { name: "All Six Rush", modal: 120, spinCost: 10, maxSpins: 15, target: { type: "all" }, seed: 1614, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1,2] },
  { name: "Late Jackpot", modal: 140, spinCost: 10, maxSpins: 14, target: { type: "jackpot" }, seed: 1615, script: [4,0,1,2,3,0,4,0,1,2,3,4,0,6] },
  { name: "Crunch Time", modal: 70, spinCost: 10, maxSpins: 8, target: { type: "balance", value: 110 }, seed: 1701, script: [5,4,0,4,1,2,3,0] },
  { name: "Costly Collect", modal: 150, spinCost: 15, maxSpins: 14, target: { type: "collect", count: 5 }, seed: 1702, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1] },
  { name: "Banker", modal: 100, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 180 }, seed: 1703, script: [5,5,4,0,1,2,3,0,4,0] },
  { name: "Full Set Pro", modal: 130, spinCost: 10, maxSpins: 16, target: { type: "all" }, seed: 1704, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1,2,3] },
  { name: "Jackpot Hunt", modal: 110, spinCost: 10, maxSpins: 11, target: { type: "jackpot" }, seed: 1705, script: [4,0,1,2,3,0,4,0,1,2,6] },
  { name: "Tight Bankroll", modal: 80, spinCost: 10, maxSpins: 9, target: { type: "balance", value: 130 }, seed: 1706, script: [5,4,0,4,1,2,3,0,4] },
  { name: "Expensive All", modal: 180, spinCost: 15, maxSpins: 18, target: { type: "all" }, seed: 1707, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1,2,3,4,0] },
  { name: "Big Balance", modal: 120, spinCost: 10, maxSpins: 12, target: { type: "balance", value: 210 }, seed: 1708, script: [5,5,4,0,1,2,3,0,4,0,1,2] },
  { name: "Mystery Master", modal: 100, spinCost: 10, maxSpins: 14, target: { type: "collect", count: 5 }, seed: 1709, script: [7,0,1,2,3,4,0,0,1,2,3,4,0,0] },
  { name: "Final Sprint", modal: 90, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 160 }, seed: 1710, script: [5,5,0,1,4,2,3,0,4,0] },
  { name: "Master Budget", modal: 70, spinCost: 10, maxSpins: 8, target: { type: "balance", value: 120 }, seed: 1801, script: [5,5,0,1,2,3,0,4] },
  { name: "Master Collect", modal: 110, spinCost: 10, maxSpins: 14, target: { type: "all" }, seed: 1802, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1] },
  { name: "Master Jackpot", modal: 120, spinCost: 10, maxSpins: 12, target: { type: "jackpot" }, seed: 1803, script: [4,0,1,2,3,0,4,0,1,2,3,6] },
  { name: "High Fee", modal: 200, spinCost: 25, maxSpins: 10, target: { type: "balance", value: 280 }, seed: 1804, script: [5,5,5,5,0,1,2,3,4,0] },
  { name: "Lean All", modal: 100, spinCost: 10, maxSpins: 15, target: { type: "all" }, seed: 1805, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1,2] },
  { name: "Grand Balance", modal: 100, spinCost: 10, maxSpins: 11, target: { type: "balance", value: 190 }, seed: 1806, script: [5,5,4,0,1,2,3,0,4,0,1] },
  { name: "Grand Collect", modal: 120, spinCost: 10, maxSpins: 16, target: { type: "all" }, seed: 1807, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1,2,3] },
  { name: "Grand Jackpot", modal: 150, spinCost: 15, maxSpins: 12, target: { type: "jackpot" }, seed: 1808, script: [4,0,1,2,3,0,4,0,1,2,3,6] },
  { name: "Penalty Wheel", modal: 90, spinCost: 10, maxSpins: 10, target: { type: "balance", value: 150 }, seed: 1809, script: [5,4,4,0,1,2,3,0,4,0] },
  { name: "Grand Finale", modal: 130, spinCost: 10, maxSpins: 18, target: { type: "all" }, seed: 1810, script: [0,1,2,3,4,7,0,1,2,3,4,0,0,1,2,3,4,7] },
];

const TARGET_TYPE_LABELS: Readonly<Record<string, string>> = {
  balance: "Balance target",
  collect: "Prize collection",
  all: "Full collection",
  jackpot: "Jackpot",
};

/** Target type label used by tests and help copy. */
export function targetTypeLabel(level: LuckyWheelLevelData): string {
  return TARGET_TYPE_LABELS[level.target.type] ?? "Goal";
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Rough 1-10 curve from how much each level asks of the player. */
export function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  if (!level) return 10;
  const target = level.target;
  if (target.type === "balance") return clamp(1 + Math.round(Math.max(0, target.value - level.modal) / 20), 1, 10);
  if (target.type === "collect") return clamp(3 + target.count, 1, 10);
  if (target.type === "all") return 9;
  return 8;
}

export const luckyWheelCampaign: LevelCampaign<LuckyWheelLevelData> = {
  gameId: "lucky-wheel",
  levels: staticLevels("lucky-wheel", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index: number): LevelEnvelope<LuckyWheelLevelData> {
    const n = Math.max(CAMPAIGN_LEVELS + 1, Math.trunc(index) || 0);
    return { id: `lucky-wheel-${n}`, index: n, difficulty: 10, data: generateLevelData(n) };
  },
};

/** Level for gameplay: static 1-100, seeded endless 101+. */
export function levelConfig(index: number): LuckyWheelLevel {
  const safe = Math.max(1, Math.floor(index) || 1);
  const envelope = getLevel(luckyWheelCampaign, safe);
  return { ...envelope.data, num: safe, endless: safe > CAMPAIGN_LEVELS };
}

/** Compact HUD label: "12/100" in the campaign, "E5" past it. */
export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `${index}/${CAMPAIGN_LEVELS}` : `E${index - CAMPAIGN_LEVELS}`;
}
