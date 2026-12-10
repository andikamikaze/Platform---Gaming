/*
 * Campaign data for Rock Paper Scissors. Levels 1-100 are the handcrafted
 * scenarios from Gaming/rock-paper-scissors.js; 101+ is the legacy endless
 * generator (seeded RNG, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type AiPattern, type Move, MOVES, clamp, mulberry32 } from "./logic";

export const CAMPAIGN_LEVELS = 100;

export interface RpsLevel {
  name: string;
  /** First to this many round wins takes the duel. */
  target: number;
  pattern: AiPattern;
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  name: string;
  target: number;
  pattern: AiPattern;
}

/* Ported verbatim from Gaming/rock-paper-scissors.js (100 handcrafted scenarios). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "Warm Up", target: 3, pattern: { type: "random" } },
  { id: 2, name: "Rock Fan", target: 3, pattern: { type: "favorite", move: "rock", weight: 0.75 } },
  { id: 3, name: "Paper Fan", target: 3, pattern: { type: "favorite", move: "paper", weight: 0.75 } },
  { id: 4, name: "Scissors Fan", target: 3, pattern: { type: "favorite", move: "scissors", weight: 0.75 } },
  { id: 5, name: "Simple Loop", target: 3, pattern: { type: "sequence", moves: ["rock", "paper", "scissors"] } },
  { id: 6, name: "Reverse Loop", target: 3, pattern: { type: "sequence", moves: ["scissors", "paper", "rock"] } },
  { id: 7, name: "Double Rock", target: 3, pattern: { type: "sequence", moves: ["rock", "rock", "paper", "scissors"] } },
  { id: 8, name: "Double Paper", target: 3, pattern: { type: "sequence", moves: ["paper", "paper", "scissors", "rock"] } },
  { id: 9, name: "Double Scissors", target: 3, pattern: { type: "sequence", moves: ["scissors", "scissors", "rock", "paper"] } },
  { id: 10, name: "First Duel", target: 4, pattern: { type: "random" } },
  { id: 11, name: "Copycat", target: 4, pattern: { type: "react", mode: "copy-last" } },
  { id: 12, name: "Sore Loser", target: 4, pattern: { type: "react", mode: "lose-last" } },
  { id: 13, name: "Rock Heavy", target: 4, pattern: { type: "weighted", rock: 6, paper: 2, scissors: 2 } },
  { id: 14, name: "Paper Heavy", target: 4, pattern: { type: "weighted", rock: 2, paper: 6, scissors: 2 } },
  { id: 15, name: "Scissors Heavy", target: 4, pattern: { type: "weighted", rock: 2, paper: 2, scissors: 6 } },
  { id: 16, name: "Two Step", target: 4, pattern: { type: "sequence", moves: ["rock", "rock", "scissors", "scissors", "paper", "paper"] } },
  { id: 17, name: "Stutter", target: 4, pattern: { type: "sequence", moves: ["paper", "scissors", "scissors", "rock", "rock", "paper"] } },
  { id: 18, name: "Counter Novice", target: 4, pattern: { type: "react", mode: "counter-last" } },
  { id: 19, name: "Mixed Signals", target: 4, pattern: { type: "mixed", modes: [{ type: "favorite", move: "rock", weight: 0.7 }, { type: "random" }] } },
  { id: 20, name: "Steady Hand", target: 4, pattern: { type: "random" } },
  { id: 21, name: "Rocky Road", target: 4, pattern: { type: "sequence", moves: ["rock", "paper", "rock", "scissors", "rock"] } },
  { id: 22, name: "Paper Trail", target: 4, pattern: { type: "sequence", moves: ["paper", "scissors", "paper", "rock", "paper"] } },
  { id: 23, name: "Blade Runner", target: 4, pattern: { type: "sequence", moves: ["scissors", "rock", "scissors", "paper", "scissors"] } },
  { id: 24, name: "Counter Punch", target: 4, pattern: { type: "react", mode: "counter-last" } },
  { id: 25, name: "Mirror Match", target: 5, pattern: { type: "react", mode: "copy-last" } },
  { id: 26, name: "Feint Left", target: 5, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["rock", "rock", "paper"] }, { type: "random" }] } },
  { id: 27, name: "Feint Right", target: 5, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["scissors", "scissors", "rock"] }, { type: "random" }] } },
  { id: 28, name: "Feint Center", target: 5, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["paper", "paper", "scissors"] }, { type: "random" }] } },
  { id: 29, name: "Adaptive Pup", target: 5, pattern: { type: "adaptive" } },
  { id: 30, name: "Rhythm Break", target: 5, pattern: { type: "sequence", moves: ["rock", "scissors", "rock", "paper", "scissors", "paper"] } },
  { id: 31, name: "Stone Wall", target: 5, pattern: { type: "favorite", move: "rock", weight: 0.6 } },
  { id: 32, name: "Paper Wall", target: 5, pattern: { type: "favorite", move: "paper", weight: 0.6 } },
  { id: 33, name: "Blade Wall", target: 5, pattern: { type: "favorite", move: "scissors", weight: 0.6 } },
  { id: 34, name: "Counter Cycle", target: 5, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "sequence", moves: ["rock", "paper", "scissors"] }] } },
  { id: 35, name: "Mind Reader", target: 5, pattern: { type: "adaptive" } },
  { id: 36, name: "Loose Cannon", target: 5, pattern: { type: "weighted", rock: 5, paper: 3, scissors: 2 } },
  { id: 37, name: "Tight Script", target: 5, pattern: { type: "sequence", moves: ["rock", "paper", "paper", "scissors", "rock", "scissors"] } },
  { id: 38, name: "Bait and Switch", target: 5, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "react", mode: "counter-last" }] } },
  { id: 39, name: "Triple Threat", target: 5, pattern: { type: "sequence", moves: ["rock", "rock", "rock", "paper", "scissors", "paper"] } },
  { id: 40, name: "Midway Trial", target: 5, pattern: { type: "random" } },
  { id: 41, name: "The Professor", target: 5, pattern: { type: "adaptive" } },
  { id: 42, name: "Clockwork", target: 5, pattern: { type: "sequence", moves: ["paper", "scissors", "rock", "rock", "scissors", "paper"] } },
  { id: 43, name: "Heavy Counter", target: 5, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "react", mode: "counter-last" }, { type: "random" }] } },
  { id: 44, name: "False Favorite", target: 5, pattern: { type: "mixed", modes: [{ type: "favorite", move: "rock", weight: 0.8 }, { type: "favorite", move: "paper", weight: 0.8 }] } },
  { id: 45, name: "Scissor Storm", target: 5, pattern: { type: "weighted", rock: 1, paper: 2, scissors: 7 } },
  { id: 46, name: "Rock Slide", target: 5, pattern: { type: "weighted", rock: 7, paper: 2, scissors: 1 } },
  { id: 47, name: "Paper Blizzard", target: 5, pattern: { type: "weighted", rock: 2, paper: 7, scissors: 1 } },
  { id: 48, name: "Echo Chamber", target: 5, pattern: { type: "react", mode: "copy-last" } },
  { id: 49, name: "Reverse Psych", target: 5, pattern: { type: "react", mode: "lose-last" } },
  { id: 50, name: "Halfway Boss", target: 6, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
  { id: 51, name: "Pattern Hunter", target: 6, pattern: { type: "adaptive" } },
  { id: 52, name: "Zigzag", target: 6, pattern: { type: "sequence", moves: ["rock", "scissors", "paper", "rock", "scissors", "paper", "rock"] } },
  { id: 53, name: "Double Bluff", target: 6, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["rock", "rock", "paper"] }, { type: "react", mode: "counter-last" }] } },
  { id: 54, name: "Weight Shift", target: 6, pattern: { type: "mixed", modes: [{ type: "weighted", rock: 6, paper: 2, scissors: 2 }, { type: "weighted", rock: 2, paper: 6, scissors: 2 }, { type: "weighted", rock: 2, paper: 2, scissors: 6 }] } },
  { id: 55, name: "Counter Master", target: 6, pattern: { type: "react", mode: "counter-last" } },
  { id: 56, name: "Slow Burn", target: 6, pattern: { type: "sequence", moves: ["rock", "rock", "paper", "paper", "scissors", "scissors", "rock"] } },
  { id: 57, name: "Chaos Light", target: 6, pattern: { type: "mixed", modes: [{ type: "random" }, { type: "sequence", moves: ["paper", "rock", "scissors"] }] } },
  { id: 58, name: "Punisher", target: 6, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
  { id: 59, name: "Mirror Trap", target: 6, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "random" }, { type: "react", mode: "copy-last" }] } },
  { id: 60, name: "Veteran", target: 6, pattern: { type: "adaptive" } },
  { id: 61, name: "Sawtooth", target: 6, pattern: { type: "sequence", moves: ["rock", "paper", "scissors", "scissors", "paper", "rock"] } },
  { id: 62, name: "Stone Rain", target: 6, pattern: { type: "mixed", modes: [{ type: "favorite", move: "rock", weight: 0.65 }, { type: "react", mode: "counter-last" }] } },
  { id: 63, name: "Paper Cut", target: 6, pattern: { type: "mixed", modes: [{ type: "favorite", move: "paper", weight: 0.65 }, { type: "react", mode: "counter-last" }] } },
  { id: 64, name: "Scissor Dance", target: 6, pattern: { type: "mixed", modes: [{ type: "favorite", move: "scissors", weight: 0.65 }, { type: "react", mode: "counter-last" }] } },
  { id: 65, name: "The Gambit", target: 6, pattern: { type: "mixed", modes: [{ type: "react", mode: "lose-last" }, { type: "react", mode: "counter-last" }, { type: "react", mode: "counter-last" }] } },
  { id: 66, name: "Cyclone", target: 6, pattern: { type: "sequence", moves: ["scissors", "rock", "paper", "paper", "rock", "scissors", "rock"] } },
  { id: 67, name: "Cold Read", target: 6, pattern: { type: "adaptive" } },
  { id: 68, name: "Rhythm Trap", target: 6, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["rock", "rock", "paper", "scissors"] }, { type: "adaptive" }] } },
  { id: 69, name: "Forked Path", target: 6, pattern: { type: "mixed", modes: [{ type: "weighted", rock: 5, paper: 4, scissors: 1 }, { type: "weighted", rock: 1, paper: 4, scissors: 5 }] } },
  { id: 70, name: "Pressure Point", target: 7, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "adaptive" }] } },
  { id: 71, name: "Iron Will", target: 7, pattern: { type: "adaptive" } },
  { id: 72, name: "Deceiver", target: 7, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }] } },
  { id: 73, name: "Turbulence", target: 7, pattern: { type: "mixed", modes: [{ type: "random" }, { type: "react", mode: "counter-last" }, { type: "random" }] } },
  { id: 74, name: "Stone Script", target: 7, pattern: { type: "sequence", moves: ["rock", "scissors", "scissors", "paper", "rock", "paper", "scissors"] } },
  { id: 75, name: "Mind Game", target: 7, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
  { id: 76, name: "Hard Counter", target: 7, pattern: { type: "react", mode: "counter-last" } },
  { id: 77, name: "Shifting Sand", target: 7, pattern: { type: "mixed", modes: [{ type: "favorite", move: "rock", weight: 0.55 }, { type: "favorite", move: "scissors", weight: 0.55 }, { type: "favorite", move: "paper", weight: 0.55 }] } },
  { id: 78, name: "Pattern Lock", target: 7, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["paper", "rock", "rock", "scissors"] }, { type: "react", mode: "counter-last" }] } },
  { id: 79, name: "The Analyst", target: 7, pattern: { type: "adaptive" } },
  { id: 80, name: "Gauntlet", target: 7, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "random" }, { type: "adaptive" }] } },
  { id: 81, name: "Blade Master", target: 7, pattern: { type: "mixed", modes: [{ type: "weighted", rock: 1, paper: 3, scissors: 6 }, { type: "react", mode: "counter-last" }] } },
  { id: 82, name: "Stone Master", target: 7, pattern: { type: "mixed", modes: [{ type: "weighted", rock: 6, paper: 3, scissors: 1 }, { type: "react", mode: "counter-last" }] } },
  { id: 83, name: "Paper Master", target: 7, pattern: { type: "mixed", modes: [{ type: "weighted", rock: 3, paper: 6, scissors: 1 }, { type: "react", mode: "counter-last" }] } },
  { id: 84, name: "Mirror Maze", target: 7, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
  { id: 85, name: "Calculated", target: 7, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "sequence", moves: ["rock", "paper", "scissors", "rock", "scissors"] }] } },
  { id: 86, name: "Relentless", target: 8, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
  { id: 87, name: "Shadow", target: 8, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "react", mode: "counter-last" }] } },
  { id: 88, name: "The Oracle", target: 8, pattern: { type: "adaptive" } },
  { id: 89, name: "Storm Cycle", target: 8, pattern: { type: "mixed", modes: [{ type: "sequence", moves: ["scissors", "scissors", "rock", "paper", "paper", "rock"] }, { type: "adaptive" }] } },
  { id: 90, name: "Endgame Tactician", target: 8, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "react", mode: "counter-last" }, { type: "random" }, { type: "adaptive" }] } },
  { id: 91, name: "Granite", target: 8, pattern: { type: "mixed", modes: [{ type: "favorite", move: "rock", weight: 0.5 }, { type: "adaptive" }] } },
  { id: 92, name: "Vellum", target: 8, pattern: { type: "mixed", modes: [{ type: "favorite", move: "paper", weight: 0.5 }, { type: "adaptive" }] } },
  { id: 93, name: "Razor", target: 8, pattern: { type: "mixed", modes: [{ type: "favorite", move: "scissors", weight: 0.5 }, { type: "adaptive" }] } },
  { id: 94, name: "False Random", target: 8, pattern: { type: "mixed", modes: [{ type: "random" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }] } },
  { id: 95, name: "Deep Read", target: 8, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
  { id: 96, name: "The Wall", target: 8, pattern: { type: "mixed", modes: [{ type: "react", mode: "counter-last" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }] } },
  { id: 97, name: "Final Feint", target: 9, pattern: { type: "mixed", modes: [{ type: "react", mode: "copy-last" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }, { type: "random" }] } },
  { id: 98, name: "Last Stand", target: 9, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }] } },
  { id: 99, name: "Grandmaster", target: 9, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }, { type: "react", mode: "counter-last" }] } },
  { id: 100, name: "The Machine Mind", target: 10, pattern: { type: "mixed", modes: [{ type: "adaptive" }, { type: "react", mode: "counter-last" }, { type: "adaptive" }, { type: "react", mode: "copy-last" }, { type: "adaptive" }] } },
];

function toLevel(entry: LegacyLevel): RpsLevel {
  return { name: entry.name, target: entry.target, pattern: entry.pattern };
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, 1 + Math.floor((index - 1) / 10)));
}

/** Legacy endless generator for 101+, ported 1:1 with the seeded mulberry32 RNG. */
export function generateEndlessLevel(levelNum: number): RpsLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
  const tier = n - CAMPAIGN_LEVELS;
  const rng = mulberry32((n * 2654435761) >>> 0);
  const patternPool: AiPattern[] = [
    { type: "adaptive" },
    { type: "react", mode: "counter-last" },
    { type: "react", mode: "copy-last" },
    { type: "random" },
    {
      type: "weighted",
      rock: 3 + Math.floor(rng() * 5),
      paper: 3 + Math.floor(rng() * 5),
      scissors: 3 + Math.floor(rng() * 5),
    },
    {
      type: "sequence",
      moves: Array.from({ length: 5 + (tier % 4) }, () => MOVES[Math.floor(rng() * MOVES.length)] ?? "rock") as Move[],
    },
  ];
  const modeCount = 2 + (tier % 4); // 2..5
  const modes: AiPattern[] = [];
  for (let i = 0; i < modeCount; i += 1) {
    const mode = patternPool[(tier + i * 2) % patternPool.length];
    if (mode) modes.push(mode);
  }
  // Ensure at least one adaptive/counter in harder endless levels.
  if (!modes.some((mode) => mode.type === "adaptive" || (mode.type === "react" && mode.mode === "counter-last"))) {
    modes[0] = { type: "adaptive" };
  }
  const target = clamp(7 + Math.floor(tier / 8), 7, 12);
  return {
    name: `Endless ${tier}`,
    target,
    pattern: modes.length === 1 ? (modes[0] ?? { type: "adaptive" }) : { type: "mixed", modes },
    endless: true,
  };
}

export const rpsCampaign: LevelCampaign<RpsLevel> = {
  gameId: "rock-paper-scissors",
  levels: staticLevels("rock-paper-scissors", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `rock-paper-scissors-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): RpsLevel {
  return getLevel(rpsCampaign, index).data;
}
