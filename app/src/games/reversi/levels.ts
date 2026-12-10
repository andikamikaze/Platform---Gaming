/*
 * Campaign data for Reversi. Levels 1-100 are the handcrafted campaign table
 * ported verbatim from Gaming/reversi.js; 101+ is its deterministic endless
 * generator (seeded mulberry32, never Math.random).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import {
  BLACK,
  WHITE,
  type AiDifficulty,
  type Board,
  type Player,
  type ReversiObjective,
  applyMove,
  boardToRows,
  createStandardBoard,
  legalMoves,
  mulberry32,
  otherPlayer,
} from "./logic";

export interface ReversiLevel {
  name: string;
  /** Eight rows of eight characters: B, W or ".". Null means the standard opening. */
  board: readonly string[] | null;
  turn: Player;
  ai: AiDifficulty;
  objective: ReversiObjective;
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  name: string;
  board: readonly string[] | null;
  turn: number;
  ai: AiDifficulty;
  objective: ReversiObjective;
}

export const CAMPAIGN_LEVELS = 100;

/* Extracted verbatim from the LEVELS table in Gaming/reversi.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "First Flip", board: null, turn: 1, ai: "easy", objective: { type: "win" } },
  { id: 2, name: "Corner Curious", board: null, turn: 1, ai: "easy", objective: { type: "win" } },
  { id: 3, name: "Edge Steps", board: null, turn: 1, ai: "easy", objective: { type: "win" } },
  { id: 4, name: "Safe Moves", board: null, turn: 1, ai: "easy", objective: { type: "win" } },
  { id: 5, name: "Build Up", board: null, turn: 1, ai: "easy", objective: { type: "win" } },
  { id: 6, name: "Steady Hands", board: null, turn: 1, ai: "easy", objective: { type: "win" } },
  { id: 7, name: "Hold Center", board: null, turn: 1, ai: "easy", objective: { type: "win" } },
  { id: 8, name: "Quiet Push", board: null, turn: 1, ai: "easy", objective: { type: "win" } },
  { id: 9, name: "Clean Finish", board: null, turn: 1, ai: "easy", objective: { type: "win" } },
  { id: 10, name: "Easy Mastery", board: null, turn: 1, ai: "easy", objective: { type: "win" } },
  { id: 11, name: "Small Lead", board: null, turn: 1, ai: "easy", objective: { type: "winBy", margin: 4 } },
  { id: 12, name: "Growing Lead", board: null, turn: 1, ai: "easy", objective: { type: "winBy", margin: 4 } },
  { id: 13, name: "Comfort Gap", board: null, turn: 1, ai: "easy", objective: { type: "winBy", margin: 6 } },
  { id: 14, name: "Confident Win", board: null, turn: 1, ai: "easy", objective: { type: "winBy", margin: 6 } },
  { id: 15, name: "Wide Margin", board: null, turn: 1, ai: "easy", objective: { type: "winBy", margin: 8 } },
  { id: 16, name: "Big Swing", board: null, turn: 1, ai: "easy", objective: { type: "winBy", margin: 8 } },
  { id: 17, name: "Disc Tide", board: null, turn: 1, ai: "easy", objective: { type: "winBy", margin: 10 } },
  { id: 18, name: "Board Control", board: null, turn: 1, ai: "easy", objective: { type: "winBy", margin: 10 } },
  { id: 19, name: "Strong Finish", board: null, turn: 1, ai: "easy", objective: { type: "winBy", margin: 12 } },
  { id: 20, name: "Easy Champion", board: null, turn: 1, ai: "easy", objective: { type: "winBy", margin: 12 } },
  { id: 21, name: "Greedy Rival", board: null, turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 22, name: "Sharp Reply", board: null, turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 23, name: "Corner Fight", board: null, turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 24, name: "Mind the X", board: null, turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 25, name: "Greedy Test", board: null, turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 26, name: "Narrow Edge", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 2 } },
  { id: 27, name: "Hold Lead", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 2 } },
  { id: 28, name: "Measured Win", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 29, name: "Solid Gap", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 30, name: "Firm Control", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 31, name: "Push Ahead", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 32, name: "No Mercy", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 33, name: "Disc Harvest", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 34, name: "Corner King", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 35, name: "Board Sweep", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 36, name: "Dominant", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 37, name: "Total Control", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 38, name: "Crushing", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 39, name: "Masterclass", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 40, name: "Greedy Champion", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 16 } },
  { id: 41, name: "Opening Cross", board: ["........", "........", "..WBBB..", "...WB...", "...BW...", "........", "........", "........"], turn: 2, ai: "greedy", objective: { type: "win" } },
  { id: 42, name: "Early Edge", board: ["........", "........", "........", "...WBB..", "..WWBW..", "..BBB...", "........", "........"], turn: 2, ai: "greedy", objective: { type: "win" } },
  { id: 43, name: "North Wall", board: ["........", "...W....", "..WW....", "..WWB...", "..WWW...", "........", "........", "........"], turn: 2, ai: "greedy", objective: { type: "win" } },
  { id: 44, name: "West Side", board: ["........", "........", "..WWW...", "..BBW...", "..BBW...", "..B.....", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 2 } },
  { id: 45, name: "East Lane", board: ["........", "........", ".....B..", "...WBB..", "...WBB..", "...WWW..", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 2 } },
  { id: 46, name: "Center Hold", board: ["........", "........", "...BW...", "...WBB..", "..WWBW..", "...BB...", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 2 } },
  { id: 47, name: "Cross Roads", board: ["........", "........", "...BW...", "..BBBB..", "..WWWB..", "....W...", "........", "........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 48, name: "Wide Open", board: ["........", "..W..W..", ".BBBWW..", "..WWWW..", "..WWW...", "........", "........", "........"], turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 49, name: "Pocket Fight", board: ["........", "........", "....W...", "..BBBB..", "...BWB..", "....W...", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 50, name: "Open Ring", board: ["........", "...W....", "..WWWB..", "..BBBB..", "...BBB..", "...BW...", "........", "........"], turn: 1, ai: "greedy", objective: { type: "win" } },
  { id: 51, name: "Side Sweep", board: ["........", "....WB..", "..WWWB..", "..BBWW..", "...BWW..", "..BWWW..", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 52, name: "Clamp Down", board: ["........", ".....W..", "..WWWW..", "..WWWW..", "..WBWW..", "..B.B...", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 53, name: "Pressure Point", board: ["........", ".....W..", "..WB.W..", "..WWBW..", "..WBW...", "..B.BW..", "........", "........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 54, name: "Spiral Start", board: ["........", "....BW..", "..BBBB..", "..BWB.W.", "..BWWBB.", "...WWW..", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 55, name: "Late Push", board: ["........", ".W..BW..", ".BWWWW..", ".BBBBW..", "..WBBW..", "..B.B...", "........", "........"], turn: 2, ai: "greedy", objective: { type: "win" } },
  { id: 56, name: "Narrow Gate", board: ["........", "..BBB...", "..BBBB..", "..BBB...", "..BBBB..", "..BWWW..", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 57, name: "Counter Turn", board: ["........", "........", "..WBBB..", "..WWWW..", "..WWW...", "..WWWW..", "..WWW...", "........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 58, name: "Edge Lock", board: ["....W...", "...WW...", "..WBWB..", ".WWWWB..", "..WWWB..", "...W.W..", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 59, name: "Hard Corner", board: [".....B..", "..B..B..", "..BBWB..", "..BWBB..", "..WBBB..", "...BW...", "........", "........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 60, name: "Tough Trade", board: ["........", "........", "..WWWB..", "..BBBB..", "...BWB..", "..BWBB..", "..WBBB..", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 61, name: "Veteran", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 62, name: "Tactician", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 63, name: "Strategist", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 64, name: "Precision", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 65, name: "Calculated", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 66, name: "Iron Will", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 67, name: "Relentless", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 68, name: "No Mistakes", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 69, name: "Power Play", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 70, name: "The Wall", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 16 } },
  { id: 71, name: "Thin Margin", board: ["........", "..BWWW..", "..WBWW..", ".B.WBW..", ".WWWWW..", "..BBBW..", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 72, name: "Minefield", board: ["........", ".WWWWW..", ".BBBWW..", "..BWBW..", "..BWWW..", "..BW.W..", "........", "........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 73, name: "Storm Front", board: ["........", "..B.....", "..B.....", "..BWWW..", "...WWW..", "...W.W..", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 74, name: "Cold Edge", board: ["........", ".BBBBB..", "..WWWBW.", "..WBBWW.", "..WWWWW.", "..B.BW..", "........", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 75, name: "Grand Push", board: ["........", "........", "..WBBB..", "..BBBBB.", "..BWW.B.", "..BBBWB.", ".WWWWW..", "........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 4 } },
  { id: 76, name: "Grand Clash", board: ["........", "...WWWB.", "..WWWWB.", "...WBWB.", "..WBWBB.", "..BWWBB.", "....W...", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 6 } },
  { id: 77, name: "Grand Lock", board: ["........", "..WWWB..", "...BBWB.", "...BW.B.", "..WWBWB.", "..W.W.W.", "..WWWW..", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 78, name: "Grand Wave", board: ["........", "....WWB.", "...W.WB.", "..WWWWB.", "...WB.B.", "..WBB...", "..BWWW..", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 8 } },
  { id: 79, name: "Grand Siege", board: ["........", "..BBBW..", "..BBW...", "...BB...", "..BBWBW.", "...W.WW.", "..WWWWW.", "........"], turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 80, name: "Grand Storm", board: ["........", ".BBBBB..", "..WWWBW.", "..WBB.W.", "..WWBBW.", "..BBBBB.", "....BW..", "........"], turn: 2, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 81, name: "Expert 1", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 82, name: "Expert 2", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 83, name: "Expert 3", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 84, name: "Expert 4", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 85, name: "Expert 5", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 86, name: "Expert 6", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 16 } },
  { id: 87, name: "Expert 7", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 16 } },
  { id: 88, name: "Expert 8", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 18 } },
  { id: 89, name: "Expert 9", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 18 } },
  { id: 90, name: "Expert 10", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 20 } },
  { id: 91, name: "Master 1", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 10 } },
  { id: 92, name: "Master 2", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 12 } },
  { id: 93, name: "Master 3", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 14 } },
  { id: 94, name: "Master 4", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 16 } },
  { id: 95, name: "Master 5", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 18 } },
  { id: 96, name: "Master 6", board: null, turn: 1, ai: "greedy", objective: { type: "winBy", margin: 20 } },
  { id: 97, name: "Master 7", board: null, turn: 1, ai: "greedy", objective: { type: "minDiscs", count: 40 } },
  { id: 98, name: "Master 8", board: null, turn: 1, ai: "greedy", objective: { type: "minDiscs", count: 44 } },
  { id: 99, name: "Master 9", board: null, turn: 1, ai: "greedy", objective: { type: "minDiscs", count: 48 } },
  { id: 100, name: "Grandmaster", board: null, turn: 1, ai: "greedy", objective: { type: "minDiscs", count: 52 } },
];

function toLevel(level: LegacyLevel): ReversiLevel {
  return {
    name: level.name,
    board: level.board,
    turn: level.turn === 2 ? WHITE : BLACK,
    ai: level.ai,
    objective: level.objective,
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

/**
 * Deterministic endless level: play 6-23 seeded plies from the opening, then
 * scale the objective with the tier. Ported exactly from the legacy generator.
 */
export function generateEndlessLevel(index: number): LevelEnvelope<ReversiLevel> {
  const seed = (index * 2654435761) >>> 0;
  const random = mulberry32(seed);
  let board: Board = createStandardBoard();
  let player: Player = BLACK;
  const plies = 6 + Math.floor(random() * 18);
  for (let ply = 0; ply < plies; ply += 1) {
    let options = legalMoves(board, player);
    if (options.length === 0) {
      player = otherPlayer(player);
      options = legalMoves(board, player);
      if (options.length === 0) break;
    }
    const pick = options[Math.min(options.length - 1, Math.floor(random() * options.length))];
    if (!pick) break;
    board = applyMove(board, pick, player);
    player = otherPlayer(player);
  }

  let blackMoves = legalMoves(board, BLACK);
  const whiteMoves = legalMoves(board, WHITE);
  if (blackMoves.length === 0 && whiteMoves.length === 0) {
    board = createStandardBoard();
    blackMoves = legalMoves(board, BLACK);
  }
  let turn: Player = BLACK;
  if (blackMoves.length === 0 && whiteMoves.length > 0) turn = WHITE;
  else if (blackMoves.length > 0) turn = BLACK;
  else turn = WHITE;

  const tier = index - CAMPAIGN_LEVELS;
  let objective: ReversiObjective;
  if (tier % 5 === 0) {
    objective = { type: "minDiscs", count: Math.min(44, 34 + Math.floor(tier / 10) * 2) };
  } else if (tier % 3 === 0) {
    objective = { type: "winBy", margin: Math.min(20, 6 + Math.floor(tier / 6) * 2) };
  } else {
    objective = { type: "win" };
  }

  return {
    id: `reversi-${index}`,
    index,
    difficulty: 10,
    data: {
      name: `Endless ${index}`,
      board: boardToRows(board),
      turn,
      ai: "greedy",
      objective,
      endless: true,
    },
  };
}

export const reversiCampaign: LevelCampaign<ReversiLevel> = {
  gameId: "reversi",
  levels: staticLevels("reversi", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate: generateEndlessLevel,
};

export function levelConfig(index: number): ReversiLevel {
  return getLevel(reversiCampaign, index).data;
}
