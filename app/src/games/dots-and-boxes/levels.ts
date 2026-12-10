/*
 * Campaign data for Dots and Boxes. Levels 1-100 are the handcrafted legacy
 * campaign from Gaming/dots-and-boxes.js (ported verbatim, same order);
 * 101+ is the legacy deterministic seeded generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelProblem } from "../../engine/levels/types";
import {
  applySetup,
  clamp,
  freeKeys,
  isValidEdge,
  objectiveReachable,
  seededRandom,
  type DotsObjective,
  type DotsSetup,
  type Seat,
} from "./logic";

export interface DotsLevel extends DotsSetup {
  name: string;
  aiDumb: number;
  endless?: boolean;
}

export const CAMPAIGN_LEVELS = 100;

/* ------------------------- legacy campaign (1-100) ------------------------ */

const LEGACY_LEVELS: DotsLevel[] = [
  { name: "First Dots", size: 3, aiDumb: 0.95, turn: "p", objective: { type: "win" } },
  { name: "Tiny Square", size: 3, aiDumb: 0.9, turn: "p", objective: { type: "win" } },
  { name: "Open Grid", size: 3, aiDumb: 0.85, turn: "r", objective: { type: "win" } },
  { name: "Warm Up", size: 4, aiDumb: 0.9, turn: "p", objective: { type: "win" } },
  { name: "Easy Lines", size: 4, aiDumb: 0.85, turn: "p", objective: { type: "win" } },
  { name: "First Corner", size: 3, aiDumb: 0.8, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["v-0-0", 1]] },
  { name: "Bot Sleeps", size: 4, aiDumb: 0.85, turn: "b", objective: { type: "win" } },
  { name: "Wide Open", size: 4, aiDumb: 0.8, turn: "r", objective: { type: "win" } },
  { name: "Gifted Edge", size: 3, aiDumb: 0.75, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["h-1-0", 1], ["v-0-0", 1]], preBoxes: [[0, 0, 1]] },
  { name: "First Win", size: 4, aiDumb: 0.75, turn: "p", objective: { type: "win" } },
  { name: "Half Done", size: 3, aiDumb: 0.7, turn: "p", objective: { type: "win" }, preEdges: [["h-0-1", 2], ["h-1-1", 2], ["v-0-2", 2], ["v-0-1", 1]], preBoxes: [[0, 1, 2]] },
  { name: "Corner Fight", size: 4, aiDumb: 0.7, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["v-0-0", 1], ["h-1-0", 2]] },
  { name: "Two Boxes", size: 3, aiDumb: 0.65, turn: "r", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["h-1-0", 1], ["v-0-0", 1], ["v-0-1", 1]], preBoxes: [[0, 0, 1]] },
  { name: "Split Start", size: 4, aiDumb: 0.65, turn: "b", objective: { type: "win" }, preEdges: [["h-0-1", 1], ["h-0-2", 2], ["v-1-0", 2], ["v-2-4", 1]] },
  { name: "Chain Seed", size: 4, aiDumb: 0.6, turn: "p", objective: { type: "win" }, preEdges: [["h-1-1", 1], ["h-2-1", 1], ["v-1-1", 2], ["v-1-2", 2]] },
  { name: "Three Corners", size: 3, aiDumb: 0.6, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["v-0-0", 1], ["h-0-2", 2], ["v-0-3", 2], ["h-3-0", 2], ["v-3-0", 2]] },
  { name: "Middle Push", size: 4, aiDumb: 0.6, turn: "r", objective: { type: "win" }, preEdges: [["h-2-1", 1], ["h-2-2", 1], ["v-1-2", 2], ["v-2-2", 2], ["v-3-2", 1]] },
  { name: "Bot Ahead", size: 3, aiDumb: 0.55, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-0-2", 1], ["v-0-3", 1]], preBoxes: [[0, 0, 2]] },
  { name: "Neat Rows", size: 4, aiDumb: 0.55, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["h-0-1", 2], ["h-0-2", 1], ["h-0-3", 2]] },
  { name: "Steady Hand", size: 4, aiDumb: 0.55, turn: "b", objective: { type: "win" } },
  { name: "One Behind", size: 4, aiDumb: 0.5, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2]], preBoxes: [[0, 0, 2]] },
  { name: "Trade Off", size: 4, aiDumb: 0.5, turn: "p", objective: { type: "win" }, preEdges: [["h-0-3", 1], ["h-1-3", 1], ["v-0-3", 1], ["v-0-4", 1], ["h-3-0", 2], ["h-4-0", 2], ["v-3-0", 2], ["v-3-1", 2]], preBoxes: [[0, 3, 1], [3, 0, 2]] },
  { name: "Center Box", size: 4, aiDumb: 0.5, turn: "r", objective: { type: "win" }, preEdges: [["h-1-1", 1], ["h-2-1", 2], ["v-1-1", 2], ["v-1-2", 1], ["h-1-2", 2], ["h-2-2", 1], ["v-1-3", 1], ["v-2-1", 2]] },
  { name: "Edge Race", size: 3, aiDumb: 0.45, turn: "p", objective: { type: "win" }, preEdges: [["h-0-1", 1], ["h-1-1", 2], ["h-2-1", 1], ["h-3-1", 2]] },
  { name: "Two Ahead", size: 4, aiDumb: 0.45, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-0-1", 2], ["h-1-1", 2], ["v-0-2", 2]], preBoxes: [[0, 0, 2], [0, 1, 2]] },
  { name: "L Shape", size: 4, aiDumb: 0.45, turn: "b", objective: { type: "win" }, preEdges: [["h-2-0", 1], ["v-2-0", 1], ["v-3-0", 1], ["h-4-0", 2], ["v-2-1", 2], ["v-3-1", 1], ["h-2-1", 2]] },
  { name: "Box Hunt", size: 4, aiDumb: 0.45, turn: "p", objective: { type: "minScore", n: 9 } },
  { name: "Mirror", size: 4, aiDumb: 0.4, turn: "r", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["h-1-0", 1], ["v-0-0", 1], ["v-0-1", 1], ["h-3-3", 2], ["h-4-3", 2], ["v-3-3", 2], ["v-3-4", 2]], preBoxes: [[0, 0, 1], [3, 3, 2]] },
  { name: "Snaking", size: 4, aiDumb: 0.4, turn: "p", objective: { type: "win" }, preEdges: [["h-1-0", 1], ["h-1-1", 2], ["h-1-2", 1], ["h-1-3", 2], ["h-3-0", 2], ["h-3-1", 1], ["h-3-2", 2], ["h-3-3", 1]] },
  { name: "Close Call", size: 3, aiDumb: 0.4, turn: "b", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-2-2", 1], ["h-3-2", 1], ["v-2-2", 1], ["v-2-3", 1]], preBoxes: [[0, 0, 2], [2, 2, 1]] },
  { name: "Open Middle", size: 4, aiDumb: 0.4, turn: "p", objective: { type: "win" }, preEdges: [["v-0-2", 1], ["v-1-2", 2], ["v-2-2", 1], ["v-3-2", 2]] },
  { name: "Four Corners", size: 4, aiDumb: 0.35, turn: "r", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["v-0-0", 1], ["h-0-3", 2], ["v-0-4", 2], ["h-4-0", 2], ["v-4-0", 1], ["h-4-3", 1], ["v-4-4", 2]] },
  { name: "Bot's Turn", size: 4, aiDumb: 0.35, turn: "b", objective: { type: "win" }, preEdges: [["h-1-1", 1], ["h-1-2", 2], ["v-1-1", 1], ["v-2-3", 2]] },
  { name: "Score Nine", size: 4, aiDumb: 0.35, turn: "p", objective: { type: "minScore", n: 9 } },
  { name: "Narrow Lead", size: 4, aiDumb: 0.35, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-0-3", 1], ["h-1-3", 1], ["v-0-3", 1], ["v-0-4", 1]], preBoxes: [[0, 0, 2], [0, 3, 1]] },
  { name: "Margin Two", size: 4, aiDumb: 0.35, turn: "p", objective: { type: "winBy", n: 2 } },
  { name: "Bot Grabs", size: 4, aiDumb: 0.3, turn: "b", objective: { type: "win" }, preEdges: [["h-3-3", 2], ["h-4-3", 2], ["v-3-3", 2], ["v-3-4", 2]], preBoxes: [[3, 3, 2]] },
  { name: "Clean Board", size: 4, aiDumb: 0.3, turn: "p", objective: { type: "win" } },
  { name: "Side Lines", size: 4, aiDumb: 0.3, turn: "r", objective: { type: "win" }, preEdges: [["v-0-0", 1], ["v-1-0", 2], ["v-2-0", 1], ["v-3-0", 2], ["v-0-4", 2], ["v-1-4", 1], ["v-2-4", 2], ["v-3-4", 1]] },
  { name: "Score Ten", size: 4, aiDumb: 0.3, turn: "p", objective: { type: "minScore", n: 10 } },
  { name: "Tight Game", size: 4, aiDumb: 0.28, turn: "b", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["h-1-0", 1], ["v-0-0", 1], ["v-0-1", 1], ["h-0-3", 2], ["h-1-3", 2], ["v-0-3", 2], ["v-0-4", 2]], preBoxes: [[0, 0, 1], [0, 3, 2]] },
  { name: "Cross Roads", size: 4, aiDumb: 0.28, turn: "p", objective: { type: "win" }, preEdges: [["h-2-0", 1], ["h-2-1", 2], ["h-2-2", 1], ["h-2-3", 2], ["v-0-2", 2], ["v-1-2", 1], ["v-2-2", 2], ["v-3-2", 1]] },
  { name: "Bot Smartens", size: 4, aiDumb: 0.25, turn: "r", objective: { type: "win" } },
  { name: "Corner Trap", size: 4, aiDumb: 0.25, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-3-3", 2], ["h-4-3", 2], ["v-3-3", 2], ["v-3-4", 2]], preBoxes: [[0, 0, 2], [3, 3, 2]] },
  { name: "Win By Two", size: 4, aiDumb: 0.25, turn: "p", objective: { type: "winBy", n: 2 } },
  { name: "Zigzag", size: 4, aiDumb: 0.25, turn: "b", objective: { type: "win" }, preEdges: [["h-0-1", 1], ["h-1-2", 2], ["h-2-1", 1], ["h-3-2", 2], ["v-1-1", 2], ["v-2-3", 1]] },
  { name: "Three Claimed", size: 4, aiDumb: 0.22, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["h-1-0", 1], ["v-0-0", 1], ["v-0-1", 1], ["h-0-2", 2], ["h-1-2", 2], ["v-0-2", 2], ["v-0-3", 2], ["h-3-1", 2], ["h-4-1", 2], ["v-3-1", 2], ["v-3-2", 2]], preBoxes: [[0, 0, 1], [0, 2, 2], [3, 1, 2]] },
  { name: "Patient Play", size: 4, aiDumb: 0.22, turn: "r", objective: { type: "win" } },
  { name: "Score Eleven", size: 4, aiDumb: 0.22, turn: "p", objective: { type: "minScore", n: 11 } },
  { name: "Midpoint", size: 4, aiDumb: 0.2, turn: "b", objective: { type: "winBy", n: 2 } },
  { name: "Smart Bot", size: 4, aiDumb: 0.18, turn: "p", objective: { type: "win" } },
  { name: "Behind Start", size: 4, aiDumb: 0.18, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-0-1", 2], ["h-1-1", 2], ["v-0-2", 2]], preBoxes: [[0, 0, 2], [0, 1, 2]] },
  { name: "Diagonal", size: 4, aiDumb: 0.18, turn: "r", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["h-1-0", 1], ["v-0-0", 1], ["v-0-1", 1], ["h-1-1", 2], ["h-2-1", 2], ["v-1-1", 2], ["v-1-2", 2], ["h-2-2", 1], ["h-3-2", 1], ["v-2-2", 1], ["v-2-3", 1], ["h-3-3", 2], ["h-4-3", 2], ["v-3-3", 2], ["v-3-4", 2]], preBoxes: [[0, 0, 1], [1, 1, 2], [2, 2, 1], [3, 3, 2]] },
  { name: "Thin Margin", size: 4, aiDumb: 0.16, turn: "b", objective: { type: "win" } },
  { name: "Win By Two+", size: 4, aiDumb: 0.16, turn: "p", objective: { type: "winBy", n: 2 } },
  { name: "Trap Door", size: 4, aiDumb: 0.16, turn: "p", objective: { type: "win" }, preEdges: [["h-1-1", 1], ["h-1-2", 1], ["h-2-1", 2], ["h-2-2", 2], ["v-1-1", 2], ["v-1-3", 2], ["v-2-1", 1], ["v-2-3", 1]] },
  { name: "Bot Pressure", size: 4, aiDumb: 0.15, turn: "b", objective: { type: "win" }, preEdges: [["h-2-3", 2], ["h-3-3", 2], ["v-2-3", 2], ["v-2-4", 2]], preBoxes: [[2, 3, 2]] },
  { name: "Score Ten+", size: 4, aiDumb: 0.15, turn: "p", objective: { type: "minScore", n: 10 }, preEdges: [["h-0-2", 2], ["h-1-2", 2], ["v-0-2", 2], ["v-0-3", 2]], preBoxes: [[0, 2, 2]] },
  { name: "Long Chain", size: 4, aiDumb: 0.14, turn: "r", objective: { type: "win" }, preEdges: [["h-1-0", 1], ["h-1-1", 1], ["h-1-2", 1], ["h-1-3", 2], ["h-3-0", 2], ["h-3-1", 2], ["h-3-2", 2], ["h-3-3", 1]] },
  { name: "Even Fight", size: 4, aiDumb: 0.14, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["h-1-0", 1], ["v-0-0", 1], ["v-0-1", 1], ["h-3-3", 2], ["h-4-3", 2], ["v-3-3", 2], ["v-3-4", 2]], preBoxes: [[0, 0, 1], [3, 3, 2]] },
  { name: "No Mistakes", size: 4, aiDumb: 0.12, turn: "b", objective: { type: "win" } },
  { name: "Late Push", size: 4, aiDumb: 0.12, turn: "p", objective: { type: "win" }, preEdges: [["h-0-1", 1], ["h-0-2", 2], ["h-4-1", 2], ["h-4-2", 1], ["v-1-0", 2], ["v-2-0", 1], ["v-1-4", 1], ["v-2-4", 2]] },
  { name: "Margin Three", size: 4, aiDumb: 0.12, turn: "p", objective: { type: "winBy", n: 3 } },
  { name: "Bot Lead", size: 4, aiDumb: 0.1, turn: "r", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-0-3", 2], ["h-1-3", 2], ["v-0-3", 2], ["v-0-4", 2]], preBoxes: [[0, 0, 2], [0, 3, 2]] },
  { name: "Sharp Mind", size: 4, aiDumb: 0.1, turn: "p", objective: { type: "win" } },
  { name: "Comeback", size: 4, aiDumb: 0.1, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-2-0", 2], ["h-3-0", 2], ["v-2-0", 2], ["v-2-1", 2]], preBoxes: [[0, 0, 2], [2, 0, 2]] },
  { name: "Tiny Tactics", size: 3, aiDumb: 0.08, turn: "b", objective: { type: "win" } },
  { name: "Big Board", size: 5, aiDumb: 0.2, turn: "p", objective: { type: "win" } },
  { name: "Score Twelve", size: 4, aiDumb: 0.1, turn: "p", objective: { type: "minScore", n: 12 } },
  { name: "Bot First", size: 4, aiDumb: 0.08, turn: "b", objective: { type: "win" } },
  { name: "Split Field", size: 4, aiDumb: 0.08, turn: "r", objective: { type: "win" }, preEdges: [["h-2-0", 2], ["h-2-1", 1], ["h-2-2", 2], ["h-2-3", 1], ["v-0-2", 1], ["v-1-2", 2], ["v-2-2", 1], ["v-3-2", 2]] },
  { name: "Margin Three+", size: 4, aiDumb: 0.08, turn: "p", objective: { type: "winBy", n: 3 } },
  { name: "Big Board II", size: 5, aiDumb: 0.15, turn: "r", objective: { type: "win" } },
  { name: "Corner Siege", size: 4, aiDumb: 0.08, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-0-3", 2], ["h-1-3", 2], ["v-0-3", 2], ["v-0-4", 2], ["h-3-0", 1], ["h-4-0", 1], ["v-3-0", 1], ["v-3-1", 1]], preBoxes: [[0, 0, 2], [0, 3, 2], [3, 0, 1]] },
  { name: "No Gifts", size: 4, aiDumb: 0.06, turn: "b", objective: { type: "win" } },
  { name: "Score Thirteen", size: 5, aiDumb: 0.15, turn: "p", objective: { type: "minScore", n: 13 } },
  { name: "Tight Grid", size: 3, aiDumb: 0.05, turn: "p", objective: { type: "winBy", n: 2 } },
  { name: "Bot Fortress", size: 4, aiDumb: 0.06, turn: "r", objective: { type: "win" }, preEdges: [["h-3-2", 2], ["h-4-2", 2], ["v-3-2", 2], ["v-3-3", 2], ["h-3-3", 2], ["h-4-3", 2], ["v-3-4", 2]], preBoxes: [[3, 2, 2], [3, 3, 2]] },
  { name: "Endgame Drill", size: 4, aiDumb: 0.06, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["h-1-0", 1], ["v-0-0", 1], ["v-0-1", 1], ["h-0-1", 2], ["h-1-1", 2], ["v-0-2", 2], ["h-0-2", 1], ["h-1-2", 1], ["v-0-3", 1], ["h-0-3", 2], ["h-1-3", 2], ["v-0-4", 2], ["h-2-0", 2], ["h-3-0", 2], ["v-2-0", 2], ["v-2-1", 2]], preBoxes: [[0, 0, 1], [0, 1, 2], [0, 2, 1], [0, 3, 2], [2, 0, 2]] },
  { name: "Big Board III", size: 5, aiDumb: 0.12, turn: "b", objective: { type: "win" } },
  { name: "Expert Entry", size: 4, aiDumb: 0.05, turn: "p", objective: { type: "win" } },
  { name: "Margin Four", size: 4, aiDumb: 0.05, turn: "p", objective: { type: "winBy", n: 4 } },
  { name: "Bot Starts", size: 4, aiDumb: 0.05, turn: "b", objective: { type: "win" } },
  { name: "Big Score", size: 5, aiDumb: 0.12, turn: "p", objective: { type: "minScore", n: 14 } },
  { name: "Last Stand", size: 4, aiDumb: 0.04, turn: "r", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-0-3", 2], ["h-1-3", 2], ["v-0-3", 2], ["v-0-4", 2], ["h-3-0", 2], ["h-4-0", 2], ["v-3-0", 2], ["v-3-1", 2]], preBoxes: [[0, 0, 2], [0, 3, 2], [3, 0, 2]] },
  { name: "Five By Five", size: 5, aiDumb: 0.1, turn: "p", objective: { type: "win" } },
  { name: "Minimal Slip", size: 4, aiDumb: 0.04, turn: "p", objective: { type: "winBy", n: 2 }, preEdges: [["h-2-2", 2], ["h-3-2", 2], ["v-2-2", 2], ["v-2-3", 2]], preBoxes: [[2, 2, 2]] },
  { name: "Counterplay", size: 4, aiDumb: 0.04, turn: "b", objective: { type: "win" }, preEdges: [["h-1-0", 1], ["h-1-3", 1], ["h-3-0", 2], ["h-3-3", 2], ["v-0-1", 2], ["v-0-3", 1], ["v-3-1", 1], ["v-3-3", 2]] },
  { name: "Big Board IV", size: 5, aiDumb: 0.1, turn: "r", objective: { type: "winBy", n: 2 } },
  { name: "Precision", size: 4, aiDumb: 0.03, turn: "p", objective: { type: "minScore", n: 10 } },
  { name: "Hard Corner", size: 3, aiDumb: 0.03, turn: "b", objective: { type: "win" }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2]], preBoxes: [[0, 0, 2]] },
  { name: "Endurance", size: 5, aiDumb: 0.08, turn: "b", objective: { type: "win" } },
  { name: "Almost Perfect", size: 4, aiDumb: 0.03, turn: "p", objective: { type: "winBy", n: 4 } },
  { name: "Master Grid", size: 5, aiDumb: 0.08, turn: "p", objective: { type: "win" }, preEdges: [["h-0-0", 1], ["h-1-0", 1], ["v-0-0", 1], ["v-0-1", 1], ["h-4-4", 2], ["h-5-4", 2], ["v-4-4", 2], ["v-4-5", 2]], preBoxes: [[0, 0, 1], [4, 4, 2]] },
  { name: "The Gauntlet", size: 4, aiDumb: 0.02, turn: "b", objective: { type: "win" }, preEdges: [["h-1-1", 2], ["h-2-1", 2], ["v-1-1", 2], ["v-1-2", 2]], preBoxes: [[1, 1, 2]] },
  { name: "Penultimate", size: 4, aiDumb: 0.02, turn: "p", objective: { type: "winBy", n: 2 } },
  { name: "Big Finale Setup", size: 5, aiDumb: 0.06, turn: "r", objective: { type: "win" } },
  { name: "No Mercy", size: 4, aiDumb: 0.01, turn: "b", objective: { type: "winBy", n: 2 } },
  { name: "Grand Master", size: 5, aiDumb: 0.05, turn: "p", objective: { type: "minScore", n: 15 } },
  { name: "Centennial Box", size: 5, aiDumb: 0.04, turn: "b", objective: { type: "winBy", n: 3 }, preEdges: [["h-0-0", 2], ["h-1-0", 2], ["v-0-0", 2], ["v-0-1", 2], ["h-0-4", 1], ["h-1-4", 1], ["v-0-4", 1], ["v-0-5", 1]], preBoxes: [[0, 0, 2], [0, 4, 1]] },
];

function difficultyOf(level: { aiDumb: number; preBoxes?: readonly unknown[] }): number {
  const pressure = Math.round((1 - level.aiDumb) * 9) + 1;
  const headStart = Math.min(2, Math.floor((level.preBoxes?.length ?? 0) / 2));
  return clamp(pressure + headStart, 1, 10);
}

function toLevel(entry: DotsLevel): DotsLevel {
  return {
    name: entry.name,
    size: entry.size,
    aiDumb: entry.aiDumb,
    turn: entry.turn,
    objective: entry.objective,
    preEdges: entry.preEdges,
    preBoxes: entry.preBoxes,
  };
}

/* ------------------- endless generator (101+, legacy port) ----------------- */

function generateEndless(index: number): DotsLevel {
  const n = index - CAMPAIGN_LEVELS;
  const random = seededRandom((index * 1103515245 + 12345) >>> 0);
  const sizeRoll = random();
  const size = sizeRoll < 0.25 ? 3 : sizeRoll < 0.75 ? 4 : 5;
  const aiDumb = clamp(0.18 - n * 0.002, 0.01, 0.18);
  const turns: Array<DotsLevel["turn"]> = ["p", "b", "r"];
  const turn = turns[(index + Math.floor(random() * 3)) % 3] ?? "r";
  const objectiveRoll = random();
  let objective: DotsObjective;
  if (objectiveRoll < 0.45) objective = { type: "win" };
  else if (objectiveRoll < 0.7) objective = { type: "winBy", n: 2 + (Math.floor(n / 10) % 3) };
  else objective = { type: "minScore", n: Math.ceil(size * size * (0.56 + Math.min(0.12, n * 0.002))) };

  const totalBoxes = size * size;
  const preCount = Math.min(totalBoxes - 2, 2 + Math.floor(random() * Math.min(6, 2 + Math.floor(n / 8))));
  const indices = Array.from({ length: totalBoxes }, (_, position) => position);
  for (let position = indices.length - 1; position > 0; position -= 1) {
    const swap = Math.floor(random() * (position + 1));
    const first = indices[position] ?? 0;
    indices[position] = indices[swap] ?? 0;
    indices[swap] = first;
  }

  const preBoxes: Array<[number, number, Seat]> = [];
  let playerCount = 0;
  let botCount = 0;
  for (let order = 0; order < preCount && order < indices.length; order += 1) {
    const indexInBoard = indices[order] ?? 0;
    const row = Math.floor(indexInBoard / size);
    const col = indexInBoard % size;
    let seat: Seat;
    if (botCount < playerCount) seat = 2;
    else if (playerCount < botCount) seat = 1;
    else seat = order % 2 === 0 ? 2 : 1;
    if (seat === 2 && botCount >= Math.ceil(preCount / 2) + 1) seat = 1;
    if (seat === 1 && playerCount >= Math.ceil(preCount / 2)) seat = 2;
    preBoxes.push([row, col, seat]);
    if (seat === 1) playerCount += 1;
    else botCount += 1;
  }

  const preEdges: Array<[string, Seat]> = [];
  const looseCount = Math.floor(random() * 4);
  for (let loose = 0; loose < looseCount; loose += 1) {
    const horizontal = random() < 0.5;
    const row = horizontal ? Math.floor(random() * (size + 1)) : Math.floor(random() * size);
    const col = horizontal ? Math.floor(random() * size) : Math.floor(random() * (size + 1));
    const key = `${horizontal ? "h" : "v"}-${row}-${col}`;
    const seat: Seat = random() < 0.5 ? 1 : 2;
    if (!preEdges.some((entry) => entry[0] === key)) preEdges.push([key, seat]);
  }

  const names = ["Endless Grid", "Endless Duel", "Endless Box", "Endless Lines", "Endless Trap", "Endless Edge"];
  return {
    name: `${names[index % names.length] ?? "Endless"} ${n}`,
    size,
    aiDumb,
    turn,
    objective,
    preEdges,
    preBoxes,
    endless: true,
  };
}

function clampObjective(objective: DotsObjective, size: number): DotsObjective {
  const total = size * size;
  if (objective.type === "winBy") return { type: "winBy", n: clamp(objective.n, 1, total) };
  if (objective.type === "minScore") return { type: "minScore", n: clamp(objective.n, 1, total) };
  return objective;
}

/**
 * The legacy generator can rarely produce a finished or unwinnable position.
 * Drop the loose edges (then the pre-claimed boxes) until the position is
 * playable; as a last resort keep an empty board and clamp the objective.
 * Fully deterministic for a given index.
 */
function sanitizeEndless(data: DotsLevel): DotsLevel {
  const candidates: DotsLevel[] = [
    data,
    { ...data, preEdges: [] },
    { ...data, preEdges: [], preBoxes: [] },
  ];
  for (const candidate of candidates) {
    const state = applySetup(candidate, 1);
    if (!state.over && objectiveReachable(candidate.objective, state)) return candidate;
  }
  return { ...data, preEdges: [], preBoxes: [], objective: clampObjective(data.objective, data.size) };
}

/* ------------------------------- campaign --------------------------------- */

export const dotsAndBoxesCampaign: LevelCampaign<DotsLevel> = {
  gameId: "dots-and-boxes",
  levels: staticLevels("dots-and-boxes", LEGACY_LEVELS.map(toLevel), { difficulty: (index) => {
    const level = LEGACY_LEVELS[index - 1];
    return level ? difficultyOf(level) : 10;
  } }),
  generate(index) {
    const data = sanitizeEndless(generateEndless(index));
    return {
      id: `dots-and-boxes-${index}`,
      index,
      difficulty: difficultyOf(data),
      data,
    };
  },
};

export function levelConfig(index: number): DotsLevel {
  return getLevel(dotsAndBoxesCampaign, index).data;
}

/* ------------------------------ validation -------------------------------- */

/** Structural checks plus objective reachability for one level. */
export function dotsLevelProblems(level: DotsLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!level.name.trim()) push("dots/name", "Level name is empty.");
  if (!Number.isInteger(level.size) || level.size < 3 || level.size > 6) {
    push("dots/size", `Board size must be an integer 3-6, got ${level.size}.`);
    return problems;
  }
  const size = level.size;
  if (!Number.isFinite(level.aiDumb) || level.aiDumb < 0 || level.aiDumb > 1) {
    push("dots/ai", `Bot randomness must be 0-1, got ${level.aiDumb}.`);
  }
  if (level.turn !== "p" && level.turn !== "b" && level.turn !== "r") {
    push("dots/turn", `Unknown starter "${String(level.turn)}".`);
  }

  const objective = level.objective;
  if (!objective || typeof objective !== "object") {
    push("dots/objective", "Missing objective.");
  } else if (objective.type === "winBy" || objective.type === "minScore") {
    if (!Number.isInteger(objective.n) || objective.n < 1 || objective.n > size * size) {
      push("dots/objective-n", `Objective n must be 1-${size * size}, got ${objective.n}.`);
    }
  } else if (objective.type !== "win") {
    push("dots/objective-type", `Unknown objective "${String((objective as { type?: string }).type)}".`);
  }

  const seenEdges = new Set<string>();
  for (const entry of level.preEdges ?? []) {
    const key = entry[0];
    const seat = entry[1];
    if (typeof key !== "string" || !isValidEdge(size, key)) {
      // Two legacy levels carry off-board pre-edges; the loader ignores them.
      problems.push({
        severity: "warning",
        code: "dots/pre-edge",
        message: `Pre-edge "${String(key)}" is outside the ${size}x${size} board and is ignored.`,
      });
      continue;
    }
    if (seat !== 1 && seat !== 2) push("dots/pre-edge-seat", `Pre-edge ${key} has seat ${String(seat)}.`);
    if (seenEdges.has(key)) push("dots/pre-edge-dup", `Duplicate pre-edge ${key}.`);
    seenEdges.add(key);
  }

  const seenBoxes = new Set<number>();
  for (const entry of level.preBoxes ?? []) {
    const [row, col, seat] = entry;
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= size || col >= size) {
      push("dots/pre-box", `Pre-box ${String(row)},${String(col)} is outside the ${size}x${size} board.`);
      continue;
    }
    if (seat !== 1 && seat !== 2) push("dots/pre-box-seat", `Pre-box ${row},${col} has seat ${String(seat)}.`);
    const index = row * size + col;
    if (seenBoxes.has(index)) push("dots/pre-box-dup", `Duplicate pre-box ${row},${col}.`);
    seenBoxes.add(index);
  }

  const state = applySetup(level, 1);
  if (state.claimed > size * size) push("dots/claimed", `Setup claims ${state.claimed} of ${size * size} boxes.`);
  if (state.scores[0] + state.scores[1] !== state.claimed) {
    push("dots/scores", "Setup scores do not match the claimed boxes.");
  }
  if (state.over) {
    push("dots/finished", "Level starts with every box already claimed.");
  } else {
    if (freeKeys(state).length === 0) push("dots/no-moves", "Level starts with no free edge.");
    if (!objectiveReachable(level.objective, state)) {
      push("dots/unreachable", "Objective can no longer be reached from the starting position.");
    }
  }

  return problems;
}
