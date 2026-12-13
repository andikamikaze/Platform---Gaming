/*
 * Campaign data for connect-four. Levels 1-100 are the handcrafted boards
 * ported from Gaming/connect-four.js; 101+ is the legacy deterministic
 * endless generator (seeded, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  COLS,
  type Cell,
  type Grid,
  type Player,
  ROWS,
  cellAt,
  cloneGrid,
  createSeededRandom,
  emptyGrid,
  lowRow,
  setCell,
  winCellsAt,
} from "./logic";

export interface WinObjective {
  type: "win";
}

export interface WinInObjective {
  type: "win_in";
  moves: number;
}

export type ConnectFourObjective = WinObjective | WinInObjective;

export interface ConnectFourLevel {
  name: string;
  turn: Player;
  ai: "easy" | "hard";
  objective: ConnectFourObjective;
  grid: Grid;
}

interface LegacyLevel {
  id: number;
  name: string;
  turn: number;
  ai: string;
  objective: { type: string; moves?: number };
  grid: number[][];
}

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/connect-four.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "First Connect", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[1,1,1,0,2,2,0]] },
  { id: 2, name: "Stack Up", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[1,0,0,0,0,0,0],[1,0,0,2,0,0,0],[1,0,0,2,0,0,0]] },
  { id: 3, name: "Diagonal Rise", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,2,0,0],[0,0,1,2,2,0,0],[0,1,2,1,1,0,0]] },
  { id: 4, name: "Right Edge", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,2,2],[0,0,0,0,1,1,1]] },
  { id: 5, name: "High Column", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,1,0,0],[0,0,0,0,1,0,0],[0,2,0,2,1,0,0]] },
  { id: 6, name: "Drop the Middle", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,2,0,0],[0,0,1,1,1,2,0]] },
  { id: 7, name: "Diagonal Fall", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,1,2,2,0,0,0],[0,1,1,1,2,2,0]] },
  { id: 8, name: "Top Row Setup", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,2,2,0,0,0,0],[2,1,1,1,0,0,0]] },
  { id: 9, name: "Gap Finder", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[2,0,0,0,0,0,2],[1,1,0,1,1,2,2]] },
  { id: 10, name: "Corner Threat", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,1],[0,0,0,0,0,2,1],[0,0,0,0,2,2,1]] },
  { id: 11, name: "Lean Left", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[2,0,0,0,0,0,0],[1,1,1,0,2,2,0]] },
  { id: 12, name: "Lean Right", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,2],[0,2,2,0,1,1,1]] },
  { id: 13, name: "Second Row Win", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,1,1,1,0,2,0],[1,2,2,2,1,2,0]] },
  { id: 14, name: "Center Column", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,0,1,2,0,0],[0,0,0,1,2,0,0]] },
  { id: 15, name: "Diagonal Left", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[1,1,1,0,2,2,0]] },
  { id: 16, name: "Bridge Gap", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,2,0,0],[1,1,0,1,1,2,0]] },
  { id: 17, name: "Rising Diag", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,2,0,0],[0,1,1,1,2,2,0]] },
  { id: 18, name: "Backslash", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,0,0,0,0],[0,0,1,2,0,0,0],[0,0,1,2,2,1,0]] },
  { id: 19, name: "Quiet Threat", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,2,1,0,2,0,0],[0,1,1,1,2,2,0]] },
  { id: 20, name: "Last Slot", turn: 1, ai: "easy", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,2,0,0],[2,2,1,0,1,1,1]] },
  { id: 21, name: "Warmup Match", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]] },
  { id: 22, name: "Easy Going", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]] },
  { id: 23, name: "Friendly Start", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0]] },
  { id: 24, name: "Blue Opens", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0]] },
  { id: 25, name: "Side Start", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[1,0,0,0,0,0,2]] },
  { id: 26, name: "Center Claim", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,0,2,0,0]] },
  { id: 27, name: "Two by Two", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,1,2,0,2]] },
  { id: 28, name: "Open Field", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]] },
  { id: 29, name: "Small Skirmish", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,0,2,1,0,0]] },
  { id: 30, name: "Easy Finish", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0],[0,0,1,1,2,0,0]] },
  { id: 31, name: "Helping Hand", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,1,1,0,0,2,2]] },
  { id: 32, name: "Head Start", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,2,1,2,0,0]] },
  { id: 33, name: "Good Base", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,0,0,0,0],[0,1,2,0,2,0,0]] },
  { id: 34, name: "Three Pillars", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[1,0,1,2,1,0,2]] },
  { id: 35, name: "Double Line", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,1,0,0,0],[0,0,2,2,0,0,1]] },
  { id: 36, name: "Safe Corner", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[1,0,0,0,0,0,0],[1,2,0,0,0,0,2]] },
  { id: 37, name: "Build Up", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,1,0,0],[0,0,2,1,2,0,1]] },
  { id: 38, name: "Wide Base", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[1,1,0,0,2,2,1]] },
  { id: 39, name: "Center Hold", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[2,0,0,1,2,2,0]] },
  { id: 40, name: "Easy Control", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,0,0,0,2],[0,0,1,2,0,0,1]] },
  { id: 41, name: "Blue Pressure", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0],[0,0,1,2,1,0,0]] },
  { id: 42, name: "Split Threat", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,2,0,0],[0,0,1,1,2,1,0]] },
  { id: 43, name: "Hold the Line", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0],[0,1,1,2,2,1,0]] },
  { id: 44, name: "Counter Play", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,2,0,0],[0,2,1,1,1,2,0]] },
  { id: 45, name: "Side Pressure", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[2,0,0,0,0,0,0],[1,2,2,0,0,1,1]] },
  { id: 46, name: "Middle Fight", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,2,0,0],[0,0,2,1,1,2,0]] },
  { id: 47, name: "Blue Stack", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0],[0,0,0,2,1,0,0],[0,0,1,1,2,0,0]] },
  { id: 48, name: "Narrow Lane", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[2,2,1,0,2,1,1]] },
  { id: 49, name: "Block and Build", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,2,0,0,0,0],[1,2,1,0,0,1,2]] },
  { id: 50, name: "Easy Milestone", turn: 1, ai: "easy", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,2,0,0,0],[0,1,2,1,1,2,0]] },
  { id: 51, name: "Hard Intro", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0]] },
  { id: 52, name: "Hard but Fair", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,0,2,0,0]] },
  { id: 53, name: "Center Edge", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,0,1,2,0,0]] },
  { id: 54, name: "Red Advantage", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,1,2,2,0,1]] },
  { id: 55, name: "Twin Columns", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,0,1,0,0],[0,0,2,1,2,0,0]] },
  { id: 56, name: "Prepared Ground", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,1,0,0],[0,0,2,2,2,0,1]] },
  { id: 57, name: "Strong Base", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,1,0,0,0],[0,2,1,2,2,0,1]] },
  { id: 58, name: "Smart Opening", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,1,0,0],[0,0,1,2,2,0,0]] },
  { id: 59, name: "Hold Center", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[2,0,1,2,1,0,0]] },
  { id: 60, name: "Hard Milestone", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,1,0,0,2,0,0]] },
  { id: 61, name: "Hard Match I", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]] },
  { id: 62, name: "Hard Match II", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0]] },
  { id: 63, name: "Hard Match III", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[2,0,0,0,0,0,1]] },
  { id: 64, name: "Hard Match IV", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,2,0,1,0,0]] },
  { id: 65, name: "Hard Match V", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0],[0,0,0,1,1,0,0]] },
  { id: 66, name: "Hard Match VI", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,0,2,2,0,0]] },
  { id: 67, name: "Hard Match VII", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,1,2,2,0]] },
  { id: 68, name: "Hard Match VIII", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[1,2,0,0,0,0,2]] },
  { id: 69, name: "Hard Match IX", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,1,0,0,0,0],[0,0,2,1,0,0,0]] },
  { id: 70, name: "Hard Match X", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,0,2,0,0,0],[0,0,1,2,1,0,0]] },
  { id: 71, name: "Pressure Cooker", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,2,0,0],[0,0,1,1,1,2,0]] },
  { id: 72, name: "Tight Space", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,2,0,0],[0,0,0,1,1,0,0],[0,0,2,2,1,2,1]] },
  { id: 73, name: "Blue Ahead", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0],[0,0,0,2,1,0,0],[0,0,1,1,2,1,0]] },
  { id: 74, name: "Counter Strike", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,2,0,1,0,0],[1,1,2,0,2,1,0]] },
  { id: 75, name: "Narrow Win", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,0,2,2,0,0],[0,1,1,2,2,1,0]] },
  { id: 76, name: "Defense First", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,2,2,0,0,0],[0,1,1,1,2,2,0]] },
  { id: 77, name: "Thin Margin", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,1,0,0],[0,0,0,2,2,0,0],[1,2,1,1,2,1,0]] },
  { id: 78, name: "Late Game", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,2,0,0],[0,0,0,2,1,0,0],[0,2,1,1,2,1,2]] },
  { id: 79, name: "Crowded Board", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,1,0,0],[0,0,0,2,2,0,0],[0,0,1,1,1,0,0],[2,2,1,2,2,1,1]] },
  { id: 80, name: "Hard Push", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0],[0,0,1,1,2,0,0],[2,1,1,2,2,1,0]] },
  { id: 81, name: "Hidden Vertical", turn: 1, ai: "hard", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,0,1,0,0,0],[2,0,0,1,2,0,0],[2,1,1,2,2,0,0]] },
  { id: 82, name: "Hidden Horizontal", turn: 1, ai: "hard", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,2,2,0,0,1,0],[2,1,1,1,0,1,2]] },
  { id: 83, name: "Diagonal Sneak", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,2,1,2,1,0,0],[0,1,2,1,2,1,0]] },
  { id: 84, name: "Back Diagonal", turn: 1, ai: "hard", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[2,0,0,1,2,0,0],[1,2,0,1,1,2,2]] },
  { id: 85, name: "Crowded Win", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,1,0,0],[1,2,2,2,1,0,0],[2,1,1,1,2,2,0]] },
  { id: 86, name: "High Diagonal", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,2,0,0],[0,0,2,1,2,0,0],[0,2,1,2,1,1,2]] },
  { id: 87, name: "Edge Squeeze", turn: 1, ai: "hard", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[2,0,0,0,0,0,0],[2,1,1,1,0,0,2]] },
  { id: 88, name: "Middle Trap", turn: 1, ai: "hard", objective: { type: "win_in", moves: 1 }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,1,0,0],[0,0,2,1,2,0,0],[1,1,2,1,2,2,2]] },
  { id: 89, name: "Almost Full", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,1,0,0,2,0,0],[1,2,0,1,1,0,2],[2,1,1,2,2,0,1],[1,2,2,1,1,2,2]] },
  { id: 90, name: "Final Puzzle", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[2,0,0,2,1,0,0],[1,2,1,2,2,0,0],[2,1,1,1,2,1,2]] },
  { id: 91, name: "Master Match I", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,2,2,1,0,0]] },
  { id: 92, name: "Master Match II", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,2,0,0],[0,1,1,2,2,1,2]] },
  { id: 93, name: "Master Match III", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,0,2,1,0,0],[0,2,0,1,2,1,0]] },
  { id: 94, name: "Master Match IV", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0],[0,0,1,1,1,0,0],[0,2,2,1,2,1,0]] },
  { id: 95, name: "Master Match V", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,1,0,0],[0,0,0,2,2,0,0],[0,0,1,1,1,0,0],[0,2,1,2,2,1,0]] },
  { id: 96, name: "Grand Setup", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,2,0,0],[0,0,0,2,1,0,0],[0,1,2,1,1,2,0]] },
  { id: 97, name: "Deep Think", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,0,0,0],[0,0,0,1,1,0,0],[0,0,1,2,2,0,0],[2,1,1,2,1,2,0]] },
  { id: 98, name: "The Gauntlet", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,2,1,0,0],[0,0,1,1,2,0,0],[0,2,2,1,1,2,1]] },
  { id: 99, name: "Almost Legend", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,1,0,0],[0,0,0,2,2,0,0],[0,0,2,1,1,0,0],[1,2,1,2,2,1,0]] },
  { id: 100, name: "Connect Four Legend", turn: 1, ai: "hard", objective: { type: "win" }, grid: [[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,1,0,0,0],[0,0,0,2,2,0,0],[0,0,1,2,1,0,0],[2,1,1,2,2,1,0]] },
];

function toGrid(rows: readonly (readonly number[])[]): Grid {
  return rows.map((row) =>
    row.map((value): Cell => (value === 1 || value === 2 ? value : 0)),
  );
}

function toObjective(raw: LegacyLevel["objective"]): ConnectFourObjective {
  if (raw.type === "win_in" && typeof raw.moves === "number") {
    return { type: "win_in", moves: Math.max(1, Math.floor(raw.moves)) };
  }
  return { type: "win" };
}

function toLevel(entry: LegacyLevel): ConnectFourLevel {
  return {
    name: entry.name,
    turn: entry.turn === 2 ? 2 : 1,
    ai: entry.ai === "easy" ? "easy" : "hard",
    objective: toObjective(entry.objective),
    grid: toGrid(entry.grid),
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, 1 + Math.floor((index - 1) / 10)));
}

/**
 * Legacy endless generator, ported 1:1 with the seeded mulberry32 RNG.
 * Every fifth endless level is a win-in-1 puzzle, the rest are AI matches.
 */
function generateEndless(levelNumber: number): ConnectFourLevel {
  const random = createSeededRandom(Math.imul(levelNumber, 2654435761) >>> 0);
  const tier = levelNumber - CAMPAIGN_LEVELS;

  if (tier % 5 === 0) {
    // Win-in-1 puzzle: build a three-in-a-row with supports underneath.
    const grid = emptyGrid();
    const col = Math.floor(random() * 4);
    const row = 5 - Math.floor(random() * 2);
    for (let c = col; c < col + 3; c += 1) {
      for (let r = ROWS - 1; r > row; r -= 1) {
        if (!cellAt(grid, r, c)) setCell(grid, r, c, random() < 0.5 ? 1 : 2);
      }
      if (!cellAt(grid, row, c)) setCell(grid, row, c, 1);
    }

    let fillers = 2 + Math.floor(random() * 4);
    let guard = 0;
    while (fillers > 0 && guard < 200) {
      guard += 1;
      const c = Math.floor(random() * COLS);
      const r = lowRow(grid, c);
      if (r < 0) continue;
      if (c >= col && c < col + 3 && r === row) continue;
      if (c === col + 3 && r === row) continue;
      setCell(grid, r, c, 2);
      if (winCellsAt(grid, r, c)) {
        setCell(grid, r, c, 0);
        continue;
      }
      fillers -= 1;
    }

    const test = cloneGrid(grid);
    const solutionRow = lowRow(test, col + 3);
    let solutionWorks = false;
    if (solutionRow === row) {
      setCell(test, solutionRow, col + 3, 1);
      solutionWorks = Boolean(winCellsAt(test, solutionRow, col + 3));
    }

    let existingWinner = 0;
    let red = 0;
    let blue = 0;
    for (let rr = 0; rr < ROWS; rr += 1) {
      for (let cc = 0; cc < COLS; cc += 1) {
        const value = cellAt(grid, rr, cc);
        if (value === 1) red += 1;
        else if (value === 2) blue += 1;
        if (value && winCellsAt(grid, rr, cc)) existingWinner = value;
      }
    }

    if (!solutionWorks || existingWinner || Math.abs(red - blue) > 2) {
      const fallback = emptyGrid();
      for (const [c, value] of [
        [0, 1],
        [1, 1],
        [2, 1],
        [4, 2],
        [5, 2],
      ] as const) {
        setCell(fallback, ROWS - 1, c, value);
      }
      return {
        name: `Endless Puzzle ${tier}`,
        turn: 1,
        ai: "hard",
        objective: { type: "win_in", moves: 1 },
        grid: fallback,
      };
    }

    return {
      name: `Endless Puzzle ${tier}`,
      turn: 1,
      ai: tier % 10 === 0 ? "hard" : "easy",
      objective: { type: "win_in", moves: 1 },
      grid,
    };
  }

  // AI match setup: alternate discs without making an accidental four.
  const grid = emptyGrid();
  const pieces = Math.min(10, 2 + Math.floor(random() * 6) + Math.floor(tier / 10));
  let placed = 0;
  let guard = 0;
  while (placed < pieces && guard < 300) {
    guard += 1;
    const c = Math.floor(random() * COLS);
    const r = lowRow(grid, c);
    if (r < 0) continue;
    const player: Player = placed % 2 === 0 ? 1 : 2;
    setCell(grid, r, c, player);
    if (winCellsAt(grid, r, c)) {
      setCell(grid, r, c, 0);
      continue;
    }
    placed += 1;
  }
  const ai = tier % 3 === 1 ? "easy" : "hard";
  return {
    name: `Endless Match ${tier}`,
    turn: 1,
    ai,
    objective: { type: "win" },
    grid,
  };
}

export const connectFourCampaign: LevelCampaign<ConnectFourLevel> = {
  gameId: "connect-four",
  levels: staticLevels("connect-four", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `connect-four-${index}`,
      index,
      difficulty: 10,
      data: generateEndless(index),
    };
  },
};

export function levelConfig(index: number): ConnectFourLevel {
  return getLevel(connectFourCampaign, index).data;
}
