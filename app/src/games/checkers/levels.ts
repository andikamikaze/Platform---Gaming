/*
 * Campaign data for checkers. Levels 1-100 are the handcrafted table ported
 * verbatim from Gaming/checkers.js; 101+ is its deterministic endless
 * generator (seeded mulberry32, never Math.random).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import {
  type Board,
  type BotConfig,
  type CheckersObjective,
  type Color,
  CELL_COUNT,
  boardToString,
  colorOf,
  movesFor,
  mulberry32,
  standardBoard,
} from "./logic";

export interface CheckersLevel {
  name: string;
  /** 64-character board string: r/b men, R/B kings, "." empty. */
  board: string;
  turn: Color;
  objective: CheckersObjective;
  ai: BotConfig;
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  name: string;
  board: string;
  turn: string;
  objective: { type: string; count?: number };
  ai: BotConfig;
}

export const CAMPAIGN_LEVELS = 100;

/** Legacy fallback used when a generated position is unusable (verbatim). */
const LEGACY_FALLBACK_BOARD =
  "................................bbbbbbbbbbbb........rrrrrrrrrrrr................................";

/* Extracted verbatim from the LEVELS table in Gaming/checkers.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "First Jump", board: "............................b........r..........................", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 180, rand: 0.45, ms: 40 } },
  { id: 2, name: "Two Steps", board: "..........................b........b........r...................", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 170, rand: 0.4, ms: 40 } },
  { id: 3, name: "Pick a Jump", board: ".....................................b.b......r.................", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 160, rand: 0.35, ms: 50 } },
  { id: 4, name: "Corner Trap", board: ".................................b........r........b............", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 160, rand: 0.35, ms: 50 } },
  { id: 5, name: "Crown Me", board: "..........b......r..............................................", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 150, rand: 0.3, ms: 50 } },
  { id: 6, name: "Double Jump", board: "............................b...............b........r..........", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 150, rand: 0.3, ms: 50 } },
  { id: 7, name: "No Way Out", board: ".................r...............b......r.......................", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 150, rand: 0.25, ms: 60 } },
  { id: 8, name: "Clean Up", board: ".....................b........r......b........r.................", turn: "r", objective: { type: "capture", count: 2 }, ai: { depth: 1, noise: 140, rand: 0.25, ms: 60 } },
  { id: 9, name: "Outnumbered", board: "..........................b...............r......r..............", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 140, rand: 0.25, ms: 60 } },
  { id: 10, name: "King Race", board: ".b........................................................r.....", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 130, rand: 0.2, ms: 60 } },
  { id: 11, name: "Side Step", board: "...................b........b...............r......r............", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 130, rand: 0.22, ms: 70 } },
  { id: 12, name: "The Fork", board: ".....................b........b...............r......r..........", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 125, rand: 0.2, ms: 70 } },
  { id: 13, name: "Back Row", board: "..........b...............b......................r........r.....", turn: "r", objective: { type: "win" }, ai: { depth: 1, noise: 120, rand: 0.2, ms: 80 } },
  { id: 14, name: "Lure", board: "..............b......b...............r......r...................", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 120, rand: 0.18, ms: 80 } },
  { id: 15, name: "Bridge", board: ".....b........b........b...............r......r......r..........", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 110, rand: 0.16, ms: 90 } },
  { id: 16, name: "Edge Pressure", board: ".................b...............b...............r......r.......", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 110, rand: 0.16, ms: 90 } },
  { id: 17, name: "Double Threat", board: "............b......b...............b........r...............r...", turn: "r", objective: { type: "capture", count: 2 }, ai: { depth: 2, noise: 100, rand: 0.14, ms: 100 } },
  { id: 18, name: "Safe Crown", board: "...b......b...............r......................r..............", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 100, rand: 0.14, ms: 100 } },
  { id: 19, name: "Center Hold", board: "............b......b.b.............r........r.r.................", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 95, rand: 0.12, ms: 100 } },
  { id: 20, name: "Trade Up", board: "..........b...............b.b...............r......r.r..........", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 90, rand: 0.12, ms: 110 } },
  { id: 21, name: "Sneak Attack", board: ".......b......b....b...............r......r...............r.....", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 90, rand: 0.12, ms: 110 } },
  { id: 22, name: "Pinch", board: ".....b........b......b...............r......r...............r...", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 85, rand: 0.1, ms: 120 } },
  { id: 23, name: "Open Lane", board: "...b...............b........b......r......r......r..............", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 85, rand: 0.1, ms: 120 } },
  { id: 24, name: "King Hunt", board: "..........b......B...............r.................r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 80, rand: 0.1, ms: 120 } },
  { id: 25, name: "Breakthrough", board: ".....b......b........b........b...............r......r........r.", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 80, rand: 0.1, ms: 120 } },
  { id: 26, name: "Even Fight", board: ".b.....b......b........b...............r......r......r....r.....", turn: "r", objective: { type: "win" }, ai: { depth: 2, noise: 75, rand: 0.08, ms: 140 } },
  { id: 27, name: "Crossroads", board: "...b......b........b........b......r........r......r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 3, noise: 70, rand: 0.08, ms: 150 } },
  { id: 28, name: "Red Wall", board: ".....b......b....b........b...............r......r......r...r...", turn: "r", objective: { type: "win" }, ai: { depth: 3, noise: 70, rand: 0.08, ms: 150 } },
  { id: 29, name: "Tempo", board: ".b.....b......b......b...............r........r........r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 3, noise: 65, rand: 0.07, ms: 160 } },
  { id: 30, name: "Mid Board", board: "...b........b........b........b....r........r....r...r..........", turn: "r", objective: { type: "win" }, ai: { depth: 3, noise: 65, rand: 0.07, ms: 160 } },
  { id: 31, name: "Swing", board: ".b........b........b........b....r........r........r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 3, noise: 60, rand: 0.06, ms: 170 } },
  { id: 32, name: "Trap Door", board: ".....b..b.....b........b...............r....r........r......r...", turn: "r", objective: { type: "capture", count: 3 }, ai: { depth: 3, noise: 60, rand: 0.06, ms: 170 } },
  { id: 33, name: "Split", board: "...b......b......b........b........r......r......r........r.....", turn: "r", objective: { type: "win" }, ai: { depth: 3, noise: 55, rand: 0.06, ms: 180 } },
  { id: 34, name: "The Net", board: ".b...b.b....b........b......r........r........r........r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 3, noise: 55, rand: 0.05, ms: 180 } },
  { id: 35, name: "King Maker", board: ".....b....b...b....b......r.................r....r...r..........", turn: "r", objective: { type: "win" }, ai: { depth: 3, noise: 50, rand: 0.05, ms: 190 } },
  { id: 36, name: "Pressure Point", board: "...b...b....b.b......b........r........r......r....r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 3, noise: 50, rand: 0.05, ms: 200 } },
  { id: 37, name: "Long March", board: ".b......b.b......b.b........r......r........r........r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 3, noise: 48, rand: 0.04, ms: 200 } },
  { id: 38, name: "Ambush", board: "...b.b......b.b..b........r......r........r......r........r.....", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 45, rand: 0.04, ms: 220 } },
  { id: 39, name: "Narrow Path", board: ".b.....b..b......b...b........r........r.........r.....r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 45, rand: 0.04, ms: 220 } },
  { id: 40, name: "Standoff", board: ".....b..b.....b....b...b....r........r......r......r....r.......", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 40, rand: 0.04, ms: 240 } },
  { id: 41, name: "King's Duel", board: "...b......b........B......r........r........R...................", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 40, rand: 0.03, ms: 250 } },
  { id: 42, name: "Counter Strike", board: ".....B......b........b........b..r........r......r........r.....", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 38, rand: 0.03, ms: 260 } },
  { id: 43, name: "Two Kings", board: "..........B........b........b........r........r......R..........", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 35, rand: 0.03, ms: 260 } },
  { id: 44, name: "Chain Reaction", board: ".b......b........b........b........r........r......r........r...", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 35, rand: 0.03, ms: 280 } },
  { id: 45, name: "Deep End", board: "...b......b......b........b........r......r........r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 32, rand: 0.03, ms: 280 } },
  { id: 46, name: "Forked", board: "...b...b..b...b......b......r..........r......r......r........r.", turn: "r", objective: { type: "capture", count: 3 }, ai: { depth: 4, noise: 32, rand: 0.02, ms: 300 } },
  { id: 47, name: "Royal Chase", board: ".....B...........b........b.............R........r........r.....", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 30, rand: 0.02, ms: 300 } },
  { id: 48, name: "Tight Corner", board: ".b........b......b......b........r........r......r......r.......", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 30, rand: 0.02, ms: 320 } },
  { id: 49, name: "Material Edge", board: ".......b......b......b........r......r......r........r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 28, rand: 0.02, ms: 320 } },
  { id: 50, name: "Halfway War", board: ".b.....b..b...b........b.........r.....r......r......r....r.....", turn: "r", objective: { type: "win" }, ai: { depth: 4, noise: 28, rand: 0.02, ms: 340 } },
  { id: 51, name: "Mirror", board: "...b.b......b......b......b.r......r........r......r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 5, noise: 26, rand: 0.02, ms: 350 } },
  { id: 52, name: "Red Tide", board: ".b.....bb.....b......b........r......r........r........r....r...", turn: "r", objective: { type: "win" }, ai: { depth: 5, noise: 26, rand: 0.02, ms: 350 } },
  { id: 53, name: "Sacrifice", board: "...b.b....b.b....b......r........r........r......r............r.", turn: "r", objective: { type: "win" }, ai: { depth: 5, noise: 24, rand: 0.02, ms: 360 } },
  { id: 54, name: "King's Row", board: ".b.....B......b......b.............R....r........r......r.......", turn: "r", objective: { type: "win" }, ai: { depth: 5, noise: 24, rand: 0.01, ms: 360 } },
  { id: 55, name: "Zigzag", board: "...b......b.b....b.....b......r......r......r......r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 5, noise: 22, rand: 0.01, ms: 380 } },
  { id: 56, name: "Locked Center", board: ".b......b.b...b........b......r......r......r......r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 5, noise: 22, rand: 0.01, ms: 380 } },
  { id: 57, name: "Outflank", board: ".....b.b....b.b......b........r........r......r........r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 5, noise: 20, rand: 0.01, ms: 400 } },
  { id: 58, name: "Last Stand", board: ".....b.b....b.b....b........r........r........r......r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 5, noise: 20, rand: 0.01, ms: 400 } },
  { id: 59, name: "Crossfire", board: ".b.....b..b...b......b......r..........r......r......r......r...", turn: "r", objective: { type: "capture", count: 4 }, ai: { depth: 5, noise: 18, rand: 0.01, ms: 420 } },
  { id: 60, name: "Iron Wall", board: "...b.b..b...b......b......r........r......r......r......r.......", turn: "r", objective: { type: "win" }, ai: { depth: 5, noise: 18, rand: 0.01, ms: 420 } },
  { id: 61, name: "Endgame Study", board: ".....b........b......B........r......r......R...................", turn: "r", objective: { type: "win" }, ai: { depth: 5, noise: 16, rand: 0.01, ms: 450 } },
  { id: 62, name: "King Hunt II", board: "...b......b......B........r........r...............R......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 16, rand: 0.01, ms: 450 } },
  { id: 63, name: "Break the Line", board: ".b.....bb.....b........b......r......r......r......r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 14, rand: 0.01, ms: 480 } },
  { id: 64, name: "Danger Zone", board: ".b.....b..b...b........b.........r.....r......r........r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 14, rand: 0, ms: 500 } },
  { id: 65, name: "No Mistakes", board: "...b.b......b....b...b......r........r......r........r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 12, rand: 0, ms: 500 } },
  { id: 66, name: "Royal Trap", board: "...B......b.b....b......r........r........r......R..............", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 12, rand: 0, ms: 520 } },
  { id: 67, name: "Narrow Win", board: ".b......b.b...b....b......r........r........r......r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 10, rand: 0, ms: 520 } },
  { id: 68, name: "Calculated", board: "...b.b....b.b......b......r........r......r......r........r.....", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 10, rand: 0, ms: 550 } },
  { id: 69, name: "The Squeeze", board: ".....b.b......b......b........r........r......r........r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 10, rand: 0, ms: 550 } },
  { id: 70, name: "Veteran", board: "...b.b......b.b....b........r........r......r........r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 9, rand: 0, ms: 580 } },
  { id: 71, name: "King & Pawns", board: "...b.b....b.B....b......r........r........r......r......R.......", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 9, rand: 0, ms: 600 } },
  { id: 72, name: "Tight Rope", board: ".b.....bb.....b......b........r......r......r........r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 8, rand: 0, ms: 600 } },
  { id: 73, name: "Counterplay", board: "...b.b....b.b......b........r......r......r........r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 6, noise: 8, rand: 0, ms: 620 } },
  { id: 74, name: "Hard Choice", board: "...b.b....b.b....b........r........r......r........r......r.....", turn: "r", objective: { type: "capture", count: 4 }, ai: { depth: 6, noise: 8, rand: 0, ms: 620 } },
  { id: 75, name: "Master Class", board: ".b.....b..b...b........b......r........r.........r.....r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 7, noise: 7, rand: 0, ms: 650 } },
  { id: 76, name: "Crown Duel", board: "...b......B.b......b......r........r........R........r..........", turn: "r", objective: { type: "win" }, ai: { depth: 7, noise: 7, rand: 0, ms: 650 } },
  { id: 77, name: "Grind", board: ".....b.b....b.b......b........r......r........r......r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 7, noise: 6, rand: 0, ms: 700 } },
  { id: 78, name: "Pinpoint", board: ".b.b....b.b......b........r......r......r........r......r.......", turn: "r", objective: { type: "win" }, ai: { depth: 7, noise: 6, rand: 0, ms: 700 } },
  { id: 79, name: "Endurance", board: ".b.....bb.....b........b......r........r......r........r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 7, noise: 5, rand: 0, ms: 750 } },
  { id: 80, name: "Elite", board: "...b.b......b.b....b........r......r........r......r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 7, noise: 5, rand: 0, ms: 750 } },
  { id: 81, name: "Grandmaster I", board: ".b.....b..b...b......b........r......r........r......r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 7, noise: 4, rand: 0, ms: 800 } },
  { id: 82, name: "Grandmaster II", board: ".b......b...b.b........b......r......r......r......r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 7, noise: 4, rand: 0, ms: 800 } },
  { id: 83, name: "Deep Think", board: "...b......b.b....b.....b.........r.....r......r........r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 8, noise: 4, rand: 0, ms: 850 } },
  { id: 84, name: "Cold Steel", board: ".....b.b....b.b....b........r........r........r......r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 8, noise: 3, rand: 0, ms: 850 } },
  { id: 85, name: "Two Crowns", board: "...B.b......B......b........r......r........R......R............", turn: "r", objective: { type: "win" }, ai: { depth: 8, noise: 3, rand: 0, ms: 900 } },
  { id: 86, name: "The Gauntlet", board: "...b....b.b...b..b........r......r........r......r......r.......", turn: "r", objective: { type: "win" }, ai: { depth: 8, noise: 3, rand: 0, ms: 900 } },
  { id: 87, name: "Precision", board: ".....b.b..b...b......b........r........r......r........r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 8, noise: 2, rand: 0, ms: 920 } },
  { id: 88, name: "No Mercy", board: ".b.....b....b.b......b........r......r......r......r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 8, noise: 2, rand: 0, ms: 950 } },
  { id: 89, name: "Mind Game", board: "...b.b....b......b.b......r........r........r........r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 8, noise: 2, rand: 0, ms: 950 } },
  { id: 90, name: "Final Exam", board: "...b...b..b.b......b......r........r......r......r........r.....", turn: "r", objective: { type: "win" }, ai: { depth: 8, noise: 2, rand: 0, ms: 980 } },
  { id: 91, name: "Iron Crown", board: ".b........B......b........b......r......R........r........r.....", turn: "r", objective: { type: "win" }, ai: { depth: 8, noise: 1, rand: 0, ms: 1000 } },
  { id: 92, name: "The Wall", board: "...b.b......b.b......b......r..........r......r........r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 9, noise: 1, rand: 0, ms: 1000 } },
  { id: 93, name: "Checkmate Style", board: ".....b.b......b......b........r......r......r........r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 9, noise: 1, rand: 0, ms: 1000 } },
  { id: 94, name: "Last Push", board: ".b.b....b.b......b......r..........r......r......r......r.......", turn: "r", objective: { type: "win" }, ai: { depth: 9, noise: 1, rand: 0, ms: 1000 } },
  { id: 95, name: "Brink", board: ".b......b...b.b........b......r........r......r........r......r.", turn: "r", objective: { type: "win" }, ai: { depth: 9, noise: 0, rand: 0, ms: 1000 } },
  { id: 96, name: "Master Duel", board: "...b.b........B......b......r........r......R........r..........", turn: "r", objective: { type: "win" }, ai: { depth: 9, noise: 0, rand: 0, ms: 1000 } },
  { id: 97, name: "Endgame Pro", board: "...b.b....b.b......b......r......r........r........r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 9, noise: 0, rand: 0, ms: 1100 } },
  { id: 98, name: "The Summit", board: ".b.....b......b..b.....b......r........r......r......r......r...", turn: "r", objective: { type: "win" }, ai: { depth: 9, noise: 0, rand: 0, ms: 1100 } },
  { id: 99, name: "Near Perfect", board: "...b.b......b.b....b........r......r........r......r......r.....", turn: "r", objective: { type: "win" }, ai: { depth: 9, noise: 0, rand: 0, ms: 1100 } },
  { id: 100, name: "Grand Finale", board: "...b.B....b.b........b......r........r........r........r......R.", turn: "r", objective: { type: "win" }, ai: { depth: 9, noise: 0, rand: 0, ms: 1200 } },
];

function toObjective(raw: LegacyLevel["objective"]): CheckersObjective {
  if (raw.type === "capture") {
    return { type: "capture", count: Math.max(1, Math.floor(raw.count ?? 1)) };
  }
  return { type: "win" };
}

function toLevel(entry: LegacyLevel): CheckersLevel {
  return {
    name: entry.name,
    board: entry.board,
    turn: entry.turn === "b" ? "b" : "r",
    objective: toObjective(entry.objective),
    ai: {
      depth: Math.max(1, Math.floor(entry.ai.depth)),
      noise: Math.max(0, entry.ai.noise),
      rand: Math.min(1, Math.max(0, entry.ai.rand)),
      ms: Math.max(10, entry.ai.ms),
    },
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

/**
 * Deterministic endless level, ported 1:1 from makeEndlessLevel() in
 * Gaming/checkers.js: thin out the standard army, occasionally crown a
 * piece and scale the bot with the tier.
 */
export function generateEndlessLevel(index: number): LevelEnvelope<CheckersLevel> {
  const step = index - CAMPAIGN_LEVELS;
  const random = mulberry32((index * 2654435761) >>> 0);
  const progress = Math.min(1, step / 120);
  const depth = step < 20 ? 6 : step < 60 ? 7 : step < 120 ? 8 : 9;
  const noise = Math.max(0, Math.round(18 - progress * 18 + random() * 6));
  const rand = step < 10 ? 0.01 : 0;
  const ms = Math.min(1200, 500 + Math.floor(progress * 600) + Math.floor(random() * 80));

  const board: Board = standardBoard();
  const mutable = board.slice();
  const removeCount = Math.min(10, 2 + Math.floor(step / 10));
  const dark: number[] = [];
  for (let index2 = 0; index2 < CELL_COUNT; index2 += 1) if (mutable[index2]) dark.push(index2);
  for (let i = dark.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = dark[i];
    const b = dark[j];
    if (a === undefined || b === undefined) continue;
    dark[i] = b;
    dark[j] = a;
  }

  let removedRed = 0;
  let removedBlack = 0;
  for (const square of dark) {
    if (removedRed + removedBlack >= removeCount) break;
    const piece = mutable[square];
    if (!piece) continue;
    const row = square >> 3;
    if ((piece === "r" && row === 7) || (piece === "b" && row === 0)) {
      if (random() < 0.3) {
        /* keep the back row with a small chance */
      } else {
        continue;
      }
    }
    if (piece === "r" && removedRed > removedBlack + 1) continue;
    if (piece === "b" && removedBlack > removedRed + 1) continue;
    mutable[square] = null;
    if (piece === "r") removedRed += 1;
    else removedBlack += 1;
  }

  if (step > 15 && random() < 0.35) {
    const reds: number[] = [];
    const blacks: number[] = [];
    for (let index2 = 0; index2 < CELL_COUNT; index2 += 1) {
      if (mutable[index2] === "r") reds.push(index2);
      if (mutable[index2] === "b") blacks.push(index2);
    }
    if (reds.length > 0) {
      const red = reds[Math.floor(random() * reds.length)];
      if (red !== undefined) mutable[red] = "R";
    }
    if (step > 40 && random() < 0.25 && blacks.length > 0) {
      const black = blacks[Math.floor(random() * blacks.length)];
      if (black !== undefined) mutable[black] = "B";
    }
  }

  const hasRed = mutable.some((piece) => piece !== null && colorOf(piece) === "r");
  const hasBlack = mutable.some((piece) => piece !== null && colorOf(piece) === "b");
  let usable = hasRed && hasBlack;
  if (usable) {
    usable = movesFor({ board: mutable, turn: "r", chain: -1 }).list.length > 0;
  }

  return {
    id: `checkers-${index}`,
    index,
    difficulty: 10,
    data: {
      name: `Endless ${step}`,
      board: usable ? boardToString(mutable) : LEGACY_FALLBACK_BOARD,
      turn: "r",
      objective: { type: "win" },
      ai: { depth, noise, rand, ms },
      endless: true,
    },
  };
}

export const checkersCampaign: LevelCampaign<CheckersLevel> = {
  gameId: "checkers",
  levels: staticLevels("checkers", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate: generateEndlessLevel,
};

export function levelConfig(index: number): CheckersLevel {
  return getLevel(checkersCampaign, index).data;
}
