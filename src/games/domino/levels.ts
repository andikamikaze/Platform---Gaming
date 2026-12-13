/*
 * Campaign data for Domino. Levels 1-100 are the legacy handcrafted table
 * (extracted from the LEVELS array in Gaming/domino.js); 101+ is the legacy
 * deterministic endless generator (seeded, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type DominoAi,
  type DominoMode,
  type DominoObjective,
  type PlayoutSetup,
  type PlayoutSummary,
  type Seat,
  playOutRound,
} from "./logic";

export interface DominoLevel {
  name: string;
  mode: DominoMode;
  ai: DominoAi;
  seed: number;
  /** 0 = the human seat opens, 1 = the bot opens. */
  turn: Seat;
  objective: DominoObjective;
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  name: string;
  mode: DominoMode;
  ai: DominoAi;
  seed: number;
  turn: number;
  objective: DominoObjective;
}

export const CAMPAIGN_LEVELS = 100;

/* Extracted programmatically from Gaming/domino.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "First Draw", mode: "draw", ai: "easy", seed: 1001, turn: 0, objective: { type: "win" } },
  { id: 2, name: "Open Hand", mode: "draw", ai: "easy", seed: 1018, turn: 0, objective: { type: "win" } },
  { id: 3, name: "Double Start", mode: "draw", ai: "easy", seed: 1035, turn: 0, objective: { type: "win" } },
  { id: 4, name: "Clean Match", mode: "draw", ai: "easy", seed: 1052, turn: 0, objective: { type: "win" } },
  { id: 5, name: "Easy Yard", mode: "draw", ai: "easy", seed: 1069, turn: 0, objective: { type: "win" } },
  { id: 6, name: "Steady Play", mode: "draw", ai: "easy", seed: 1086, turn: 0, objective: { type: "win" } },
  { id: 7, name: "Low Pips", mode: "draw", ai: "easy", seed: 1103, turn: 0, objective: { type: "win" } },
  { id: 8, name: "Quick Domino", mode: "draw", ai: "easy", seed: 1120, turn: 0, objective: { type: "win" } },
  { id: 9, name: "Safe Pass", mode: "draw", ai: "easy", seed: 1137, turn: 0, objective: { type: "win" } },
  { id: 10, name: "Warm Up", mode: "draw", ai: "easy", seed: 1154, turn: 0, objective: { type: "win" } },
  { id: 11, name: "Block Intro", mode: "block", ai: "easy", seed: 2001, turn: 0, objective: { type: "win" } },
  { id: 12, name: "No Yard", mode: "block", ai: "easy", seed: 2020, turn: 1, objective: { type: "win" } },
  { id: 13, name: "Tight Block", mode: "block", ai: "easy", seed: 2039, turn: 0, objective: { type: "win" } },
  { id: 14, name: "Hold Line", mode: "block", ai: "easy", seed: 2058, turn: 1, objective: { type: "win" } },
  { id: 15, name: "Close Ends", mode: "block", ai: "easy", seed: 2077, turn: 0, objective: { type: "win" } },
  { id: 16, name: "Block Patience", mode: "block", ai: "normal", seed: 2096, turn: 1, objective: { type: "win" } },
  { id: 17, name: "Narrow Path", mode: "block", ai: "normal", seed: 2115, turn: 0, objective: { type: "win" } },
  { id: 18, name: "Double Block", mode: "block", ai: "normal", seed: 2134, turn: 1, objective: { type: "win" } },
  { id: 19, name: "End Control", mode: "block", ai: "normal", seed: 2153, turn: 0, objective: { type: "win" } },
  { id: 20, name: "Block Test", mode: "block", ai: "normal", seed: 2172, turn: 1, objective: { type: "win" } },
  { id: 21, name: "Draw Duel", mode: "draw", ai: "normal", seed: 3001, turn: 1, objective: { type: "win" } },
  { id: 22, name: "Mid Yard", mode: "draw", ai: "normal", seed: 3024, turn: 0, objective: { type: "win" } },
  { id: 23, name: "Pip Race", mode: "draw", ai: "normal", seed: 3047, turn: 0, objective: { type: "win" } },
  { id: 24, name: "Chain Builder", mode: "draw", ai: "normal", seed: 3070, turn: 1, objective: { type: "win" } },
  { id: 25, name: "Smart Draw", mode: "draw", ai: "normal", seed: 3093, turn: 0, objective: { type: "win" } },
  { id: 26, name: "Turn Swing", mode: "draw", ai: "normal", seed: 3116, turn: 0, objective: { type: "win" } },
  { id: 27, name: "Mixed Hand", mode: "draw", ai: "normal", seed: 3139, turn: 1, objective: { type: "win" } },
  { id: 28, name: "Double Trouble", mode: "draw", ai: "normal", seed: 3162, turn: 0, objective: { type: "win" } },
  { id: 29, name: "Draw Pressure", mode: "draw", ai: "normal", seed: 3185, turn: 0, objective: { type: "win" } },
  { id: 30, name: "Midgame", mode: "draw", ai: "normal", seed: 3208, turn: 1, objective: { type: "win" } },
  { id: 31, name: "Clean Win", mode: "draw", ai: "normal", seed: 4001, turn: 0, objective: { type: "win_margin", margin: 5 } },
  { id: 32, name: "Pip Margin", mode: "draw", ai: "normal", seed: 4030, turn: 0, objective: { type: "win_margin", margin: 7 } },
  { id: 33, name: "Wide Gap", mode: "draw", ai: "normal", seed: 4059, turn: 0, objective: { type: "win_margin", margin: 9 } },
  { id: 34, name: "Big Domino", mode: "draw", ai: "normal", seed: 4088, turn: 0, objective: { type: "win_margin", margin: 11 } },
  { id: 35, name: "Strong Finish", mode: "draw", ai: "normal", seed: 4117, turn: 0, objective: { type: "win_margin", margin: 13 } },
  { id: 36, name: "Fives Intro", mode: "fives", ai: "normal", seed: 5001, turn: 0, objective: { type: "win" } },
  { id: 37, name: "Count Five", mode: "fives", ai: "normal", seed: 5032, turn: 1, objective: { type: "win" } },
  { id: 38, name: "Score Ten", mode: "fives", ai: "normal", seed: 5063, turn: 0, objective: { type: "win" } },
  { id: 39, name: "End Sum", mode: "fives", ai: "normal", seed: 5094, turn: 1, objective: { type: "win" } },
  { id: 40, name: "Fives Flow", mode: "fives", ai: "normal", seed: 5125, turn: 0, objective: { type: "win" } },
  { id: 41, name: "Board Math", mode: "fives", ai: "normal", seed: 5156, turn: 1, objective: { type: "win" } },
  { id: 42, name: "Five Patch", mode: "fives", ai: "normal", seed: 5187, turn: 0, objective: { type: "win" } },
  { id: 43, name: "Pip Count", mode: "fives", ai: "normal", seed: 5218, turn: 1, objective: { type: "win" } },
  { id: 44, name: "Fives Duel", mode: "fives", ai: "normal", seed: 5249, turn: 0, objective: { type: "win" } },
  { id: 45, name: "Score Rush", mode: "fives", ai: "normal", seed: 5280, turn: 1, objective: { type: "win" } },
  { id: 46, name: "Score 10", mode: "fives", ai: "normal", seed: 6001, turn: 0, objective: { type: "score_round", points: 10 } },
  { id: 47, name: "Score 15", mode: "fives", ai: "normal", seed: 6038, turn: 0, objective: { type: "score_round", points: 15 } },
  { id: 48, name: "Score 20", mode: "fives", ai: "normal", seed: 6075, turn: 0, objective: { type: "score_round", points: 20 } },
  { id: 49, name: "Score 25", mode: "fives", ai: "normal", seed: 6112, turn: 0, objective: { type: "score_round", points: 25 } },
  { id: 50, name: "Score 30", mode: "fives", ai: "normal", seed: 6149, turn: 0, objective: { type: "score_round", points: 30 } },
  { id: 51, name: "Hard Block", mode: "block", ai: "normal", seed: 7001, turn: 1, objective: { type: "win" } },
  { id: 52, name: "No Rescue", mode: "block", ai: "normal", seed: 7042, turn: 0, objective: { type: "win" } },
  { id: 53, name: "Tight Yardless", mode: "block", ai: "normal", seed: 7083, turn: 1, objective: { type: "win" } },
  { id: 54, name: "Locked Gate", mode: "block", ai: "normal", seed: 7124, turn: 0, objective: { type: "win" } },
  { id: 55, name: "Block Mind", mode: "block", ai: "hard", seed: 7165, turn: 1, objective: { type: "win" } },
  { id: 56, name: "End Trap", mode: "block", ai: "hard", seed: 7206, turn: 0, objective: { type: "win" } },
  { id: 57, name: "Cold Block", mode: "block", ai: "hard", seed: 7247, turn: 1, objective: { type: "win" } },
  { id: 58, name: "Block Wall", mode: "block", ai: "hard", seed: 7288, turn: 0, objective: { type: "win" } },
  { id: 59, name: "Dead End", mode: "block", ai: "hard", seed: 7329, turn: 1, objective: { type: "win" } },
  { id: 60, name: "Block Master", mode: "block", ai: "hard", seed: 7370, turn: 0, objective: { type: "win" } },
  { id: 61, name: "Block Margin", mode: "block", ai: "hard", seed: 8001, turn: 0, objective: { type: "win_margin", margin: 4 } },
  { id: 62, name: "Pip Squeeze", mode: "block", ai: "hard", seed: 8044, turn: 0, objective: { type: "win_margin", margin: 6 } },
  { id: 63, name: "Lean Win", mode: "block", ai: "hard", seed: 8087, turn: 0, objective: { type: "win_margin", margin: 8 } },
  { id: 64, name: "Tight Margin", mode: "block", ai: "hard", seed: 8130, turn: 0, objective: { type: "win_margin", margin: 10 } },
  { id: 65, name: "Block Crush", mode: "block", ai: "hard", seed: 8173, turn: 0, objective: { type: "win_margin", margin: 12 } },
  { id: 66, name: "Hard Draw", mode: "draw", ai: "hard", seed: 9001, turn: 0, objective: { type: "win" } },
  { id: 67, name: "Deep Yard", mode: "draw", ai: "hard", seed: 9048, turn: 1, objective: { type: "win" } },
  { id: 68, name: "Bot Pressure", mode: "draw", ai: "hard", seed: 9095, turn: 0, objective: { type: "win" } },
  { id: 69, name: "Long Chain", mode: "draw", ai: "hard", seed: 9142, turn: 1, objective: { type: "win" } },
  { id: 70, name: "Draw Grind", mode: "draw", ai: "hard", seed: 9189, turn: 0, objective: { type: "win" } },
  { id: 71, name: "Late Draw", mode: "draw", ai: "hard", seed: 9236, turn: 1, objective: { type: "win" } },
  { id: 72, name: "Risky Yard", mode: "draw", ai: "hard", seed: 9283, turn: 0, objective: { type: "win" } },
  { id: 73, name: "Hard Hand", mode: "draw", ai: "hard", seed: 9330, turn: 1, objective: { type: "win" } },
  { id: 74, name: "Draw Storm", mode: "draw", ai: "hard", seed: 9377, turn: 0, objective: { type: "win" } },
  { id: 75, name: "Endgame Draw", mode: "draw", ai: "hard", seed: 9424, turn: 1, objective: { type: "win" } },
  { id: 76, name: "Hard Margin", mode: "draw", ai: "hard", seed: 10001, turn: 0, objective: { type: "win_margin", margin: 8 } },
  { id: 77, name: "Pip Master", mode: "draw", ai: "hard", seed: 10054, turn: 0, objective: { type: "win_margin", margin: 10 } },
  { id: 78, name: "Big Gap", mode: "draw", ai: "hard", seed: 10107, turn: 0, objective: { type: "win_margin", margin: 12 } },
  { id: 79, name: "Dominant", mode: "draw", ai: "hard", seed: 10160, turn: 0, objective: { type: "win_margin", margin: 14 } },
  { id: 80, name: "Crushing Win", mode: "draw", ai: "hard", seed: 10213, turn: 0, objective: { type: "win_margin", margin: 16 } },
  { id: 81, name: "Fives Hard", mode: "fives", ai: "hard", seed: 11001, turn: 1, objective: { type: "win" } },
  { id: 82, name: "Sharp Count", mode: "fives", ai: "hard", seed: 11060, turn: 0, objective: { type: "win" } },
  { id: 83, name: "Fives Trap", mode: "fives", ai: "hard", seed: 11119, turn: 1, objective: { type: "win" } },
  { id: 84, name: "Score Fight", mode: "fives", ai: "hard", seed: 11178, turn: 0, objective: { type: "win" } },
  { id: 85, name: "Hard Fives", mode: "fives", ai: "hard", seed: 11237, turn: 1, objective: { type: "win" } },
  { id: 86, name: "Score 20 Hard", mode: "fives", ai: "hard", seed: 11296, turn: 0, objective: { type: "score_round", points: 20 } },
  { id: 87, name: "Score 25 Hard", mode: "fives", ai: "hard", seed: 11355, turn: 1, objective: { type: "score_round", points: 25 } },
  { id: 88, name: "Score 30 Hard", mode: "fives", ai: "hard", seed: 11414, turn: 0, objective: { type: "score_round", points: 30 } },
  { id: 89, name: "Fives Edge", mode: "fives", ai: "hard", seed: 11473, turn: 1, objective: { type: "win" } },
  { id: 90, name: "Fives Pro", mode: "fives", ai: "hard", seed: 11532, turn: 0, objective: { type: "win" } },
  { id: 91, name: "Final Draw", mode: "draw", ai: "hard", seed: 12001, turn: 1, objective: { type: "win" } },
  { id: 92, name: "Final Block", mode: "block", ai: "hard", seed: 12062, turn: 0, objective: { type: "win" } },
  { id: 93, name: "Final Fives", mode: "fives", ai: "hard", seed: 12123, turn: 1, objective: { type: "win" } },
  { id: 94, name: "Margin Test", mode: "draw", ai: "hard", seed: 12184, turn: 0, objective: { type: "win_margin", margin: 12 } },
  { id: 95, name: "Block Siege", mode: "block", ai: "hard", seed: 12245, turn: 1, objective: { type: "win_margin", margin: 10 } },
  { id: 96, name: "Score 35", mode: "fives", ai: "hard", seed: 12306, turn: 0, objective: { type: "score_round", points: 35 } },
  { id: 97, name: "Last Draw", mode: "draw", ai: "hard", seed: 12367, turn: 1, objective: { type: "win" } },
  { id: 98, name: "Last Block", mode: "block", ai: "hard", seed: 12428, turn: 0, objective: { type: "win" } },
  { id: 99, name: "Last Fives", mode: "fives", ai: "hard", seed: 12489, turn: 1, objective: { type: "score_round", points: 30 } },
  { id: 100, name: "Grand Domino", mode: "draw", ai: "hard", seed: 12550, turn: 0, objective: { type: "win_margin", margin: 15 } },
];

function toLevel(entry: LegacyLevel): DominoLevel {
  return {
    name: entry.name,
    mode: entry.mode,
    ai: entry.ai,
    seed: entry.seed,
    turn: entry.turn === 1 ? 1 : 0,
    objective: entry.objective,
  };
}

/** Rough 1-10 curve from the legacy AI tier and objective pressure. */
function difficultyFor(index: number): number {
  const entry = LEGACY_LEVELS[index - 1];
  if (!entry) return 10;
  const aiBase = entry.ai === "easy" ? 2 : entry.ai === "normal" ? 5 : 8;
  const objectiveBonus =
    entry.objective.type === "win" ? 0 : entry.objective.type === "win_margin" ? 1 : 1;
  return Math.max(1, Math.min(10, aiBase + objectiveBonus));
}

/** Legacy endless generator, ported 1:1 from makeEndlessLevel() in domino.js. */
export function generateEndlessLevel(index: number): DominoLevel {
  const step = index - 101;
  const modes: readonly DominoMode[] = ["draw", "block", "fives"];
  const mode = modes[step % 3] ?? "draw";
  const ai: DominoAi = step % 5 === 0 ? "hard" : step % 2 === 0 ? "hard" : "normal";
  const turn: Seat = step % 2 === 0 ? 0 : 1;
  const seed = 20000 + index * 97;
  let objective: DominoObjective = { type: "win" };
  if (mode === "fives" && step % 4 === 1) {
    objective = { type: "score_round", points: Math.min(60, 20 + Math.floor(step / 3) * 5) };
  } else if (step % 4 === 3) {
    objective = { type: "win_margin", margin: Math.min(25, 6 + Math.floor(step / 4) * 2) };
  }
  return { name: `Endless ${index}`, mode, ai, seed, turn, objective, endless: true };
}

export const dominoCampaign: LevelCampaign<DominoLevel> = {
  gameId: "domino",
  levels: staticLevels("domino", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `domino-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): DominoLevel {
  return getLevel(dominoCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

export function playoutForLevel(level: DominoLevel): PlayoutSummary {
  const setup: PlayoutSetup = {
    mode: level.mode,
    seed: level.seed,
    turn: level.turn,
    ai: level.ai,
  };
  return playOutRound(setup);
}
