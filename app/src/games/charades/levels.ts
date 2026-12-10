/*
 * Campaign data for charades. Levels 1-100 are the handcrafted legacy levels
 * from Gaming/charades.js; 101+ is the legacy endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type {
  LevelCampaign,
  LevelProblem,
  LevelValidator,
} from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  CATEGORY_IDS,
  buildSession,
  generateEndlessConfig,
  sessionReport,
  type CategoryId,
  type CharadesConfig,
} from "./logic";

export { CAMPAIGN_LEVELS };

/** Everything one campaign level needs: the legacy session recipe. */
export type CharadesLevelData = CharadesConfig;

interface LegacyLevel {
  id: number;
  name: string;
  categoryPool: CategoryId[];
  difficulty: number;
  timerSec: number;
  targetCorrect: number;
  passLimit: number;
  bot: { clueQuality: number; hintsPerWord: number };
}

/* Ported verbatim from Gaming/charades.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "Warm-Up 1", categoryPool: ["animals"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 2, name: "Warm-Up 2", categoryPool: ["fruits"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 3, name: "Warm-Up 3", categoryPool: ["vegetables"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 4, name: "Warm-Up 4", categoryPool: ["sports"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 5, name: "Warm-Up 5", categoryPool: ["animals", "fruits"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 6, name: "Warm-Up 6", categoryPool: ["vegetables", "sports"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 7, name: "Warm-Up 7", categoryPool: ["animals", "vehicles"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 8, name: "Warm-Up 8", categoryPool: ["fruits", "music"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 9, name: "Warm-Up 9", categoryPool: ["sports", "professions"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 10, name: "Warm-Up 10", categoryPool: ["animals", "fruits", "vegetables", "sports"], difficulty: 1, timerSec: 90, targetCorrect: 3, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 3 } },
  { id: 11, name: "Double Trouble 1", categoryPool: ["animals", "vehicles"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 12, name: "Double Trouble 2", categoryPool: ["fruits", "movies"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 13, name: "Double Trouble 3", categoryPool: ["sports", "music"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 14, name: "Double Trouble 4", categoryPool: ["professions", "cities"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 15, name: "Double Trouble 5", categoryPool: ["vegetables", "countries"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 16, name: "Double Trouble 6", categoryPool: ["animals", "countries"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 17, name: "Double Trouble 7", categoryPool: ["movies", "music"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 18, name: "Double Trouble 8", categoryPool: ["cities", "famous"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 19, name: "Double Trouble 9", categoryPool: ["vehicles", "professions"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 20, name: "Double Trouble 10", categoryPool: ["animals", "fruits", "sports", "music", "movies", "cities"], difficulty: 1, timerSec: 75, targetCorrect: 4, passLimit: 3, bot: { clueQuality: 3, hintsPerWord: 2 } },
  { id: 21, name: "Riddle Steps 1", categoryPool: ["animals", "fruits", "vegetables"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 22, name: "Riddle Steps 2", categoryPool: ["sports", "vehicles", "professions"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 23, name: "Riddle Steps 3", categoryPool: ["music", "movies", "cities"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 24, name: "Riddle Steps 4", categoryPool: ["countries", "cities", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 25, name: "Riddle Steps 5", categoryPool: ["animals", "countries", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 26, name: "Riddle Steps 6", categoryPool: ["fruits", "vegetables", "music"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 27, name: "Riddle Steps 7", categoryPool: ["sports", "movies", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 28, name: "Riddle Steps 8", categoryPool: ["vehicles", "professions", "cities"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 29, name: "Riddle Steps 9", categoryPool: ["animals", "music", "movies"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 30, name: "Riddle Steps 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 4, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 31, name: "Tighter Clock 1", categoryPool: ["animals", "fruits", "sports"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 32, name: "Tighter Clock 2", categoryPool: ["vegetables", "vehicles", "professions"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 33, name: "Tighter Clock 3", categoryPool: ["music", "movies", "countries"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 34, name: "Tighter Clock 4", categoryPool: ["cities", "famous", "animals"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 35, name: "Tighter Clock 5", categoryPool: ["fruits", "music", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 36, name: "Tighter Clock 6", categoryPool: ["sports", "countries", "cities"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 37, name: "Tighter Clock 7", categoryPool: ["professions", "movies", "vehicles"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 38, name: "Tighter Clock 8", categoryPool: ["animals", "vegetables", "music"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 39, name: "Tighter Clock 9", categoryPool: ["movies", "cities", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 40, name: "Tighter Clock 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 2, timerSec: 60, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 2 } },
  { id: 41, name: "Fewer Hints 1", categoryPool: ["animals", "fruits", "vegetables"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 42, name: "Fewer Hints 2", categoryPool: ["sports", "vehicles", "professions"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 43, name: "Fewer Hints 3", categoryPool: ["music", "movies", "countries"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 44, name: "Fewer Hints 4", categoryPool: ["cities", "famous", "animals"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 45, name: "Fewer Hints 5", categoryPool: ["fruits", "vegetables", "cities"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 46, name: "Fewer Hints 6", categoryPool: ["sports", "music", "movies"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 47, name: "Fewer Hints 7", categoryPool: ["professions", "countries", "famous"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 48, name: "Fewer Hints 8", categoryPool: ["vehicles", "animals", "music"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 49, name: "Fewer Hints 9", categoryPool: ["movies", "countries", "cities"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 50, name: "Fewer Hints 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 3, timerSec: 45, targetCorrect: 5, passLimit: 2, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 51, name: "Pressure 1", categoryPool: ["animals", "fruits", "vegetables", "sports"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 52, name: "Pressure 2", categoryPool: ["vehicles", "professions", "music", "movies"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 53, name: "Pressure 3", categoryPool: ["countries", "cities", "famous", "animals"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 54, name: "Pressure 4", categoryPool: ["fruits", "vegetables", "countries", "cities"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 55, name: "Pressure 5", categoryPool: ["sports", "vehicles", "professions", "movies"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 56, name: "Pressure 6", categoryPool: ["music", "movies", "famous", "countries"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 57, name: "Pressure 7", categoryPool: ["animals", "music", "cities", "famous"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 58, name: "Pressure 8", categoryPool: ["professions", "countries", "cities", "movies"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 59, name: "Pressure 9", categoryPool: ["fruits", "animals", "vehicles", "music"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 60, name: "Pressure 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 3, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 2, hintsPerWord: 1 } },
  { id: 61, name: "Sharp Clues 1", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 62, name: "Sharp Clues 2", categoryPool: ["professions", "music", "movies", "countries", "cities"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 63, name: "Sharp Clues 3", categoryPool: ["countries", "cities", "famous", "animals", "fruits"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 64, name: "Sharp Clues 4", categoryPool: ["sports", "vehicles", "professions", "music", "movies"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 65, name: "Sharp Clues 5", categoryPool: ["animals", "vegetables", "countries", "famous", "movies"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 66, name: "Sharp Clues 6", categoryPool: ["fruits", "music", "cities", "famous", "countries"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 67, name: "Sharp Clues 7", categoryPool: ["sports", "professions", "cities", "animals", "music"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 68, name: "Sharp Clues 8", categoryPool: ["vehicles", "movies", "countries", "cities", "famous"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 69, name: "Sharp Clues 9", categoryPool: ["vegetables", "animals", "music", "movies", "professions"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 70, name: "Sharp Clues 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 4, timerSec: 45, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 71, name: "Quick Fire 1", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 72, name: "Quick Fire 2", categoryPool: ["music", "movies", "countries", "cities", "famous", "animals"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 73, name: "Quick Fire 3", categoryPool: ["sports", "vehicles", "professions", "music", "movies", "cities"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 74, name: "Quick Fire 4", categoryPool: ["countries", "cities", "famous", "animals", "fruits", "vegetables"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 75, name: "Quick Fire 5", categoryPool: ["animals", "sports", "music", "movies", "famous", "countries"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 76, name: "Quick Fire 6", categoryPool: ["fruits", "vegetables", "vehicles", "professions", "cities", "music"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 77, name: "Quick Fire 7", categoryPool: ["animals", "movies", "countries", "famous", "sports", "vehicles"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 78, name: "Quick Fire 8", categoryPool: ["professions", "music", "movies", "cities", "famous", "vegetables"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 79, name: "Quick Fire 9", categoryPool: ["fruits", "sports", "animals", "countries", "music", "movies"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 80, name: "Quick Fire 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 4, timerSec: 30, targetCorrect: 6, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 81, name: "Expert 1", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 82, name: "Expert 2", categoryPool: ["movies", "countries", "cities", "famous", "animals", "music", "sports"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 83, name: "Expert 3", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 84, name: "Expert 4", categoryPool: ["countries", "cities", "famous", "movies", "music", "professions", "vehicles"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 85, name: "Expert 5", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 86, name: "Expert 6", categoryPool: ["cities", "famous", "movies", "music", "animals", "sports", "vegetables"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 87, name: "Expert 7", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 88, name: "Expert 8", categoryPool: ["famous", "movies", "music", "animals", "fruits", "sports", "cities"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 89, name: "Expert 9", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 90, name: "Expert 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 91, name: "Grand Finale 1", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 92, name: "Grand Finale 2", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 93, name: "Grand Finale 3", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 94, name: "Grand Finale 4", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 95, name: "Grand Finale 5", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 7, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 96, name: "Grand Finale 6", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 8, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 97, name: "Grand Finale 7", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 8, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 98, name: "Grand Finale 8", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 8, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 99, name: "Grand Finale 9", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 8, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
  { id: 100, name: "Grand Finale 10", categoryPool: ["animals", "fruits", "vegetables", "sports", "vehicles", "professions", "music", "movies", "countries", "cities", "famous"], difficulty: 5, timerSec: 30, targetCorrect: 8, passLimit: 1, bot: { clueQuality: 1, hintsPerWord: 1 } },
];

function toLevelData(entry: LegacyLevel): CharadesLevelData {
  return {
    name: entry.name,
    categoryPool: [...entry.categoryPool],
    difficulty: entry.difficulty,
    timerSec: entry.timerSec,
    targetCorrect: entry.targetCorrect,
    passLimit: entry.passLimit,
    bot: { ...entry.bot },
  };
}

/** Legacy difficulty is 1-5; the campaign envelope uses the shared 1-10 scale. */
function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, (LEGACY_LEVELS[index - 1]?.difficulty ?? 1) * 2));
}

export const charadesCampaign: LevelCampaign<CharadesLevelData> = {
  gameId: "charades",
  levels: staticLevels("charades", LEGACY_LEVELS.map(toLevelData), { difficulty: difficultyFor }),
  generate(index) {
    const data = generateEndlessConfig(index);
    return {
      id: `charades-${index}`,
      index,
      difficulty: Math.min(10, Math.max(1, data.difficulty * 2)),
      data,
    };
  },
};

/** Level 1-100 from the static campaign, 101+ from the generator. */
export function levelConfig(index: number): CharadesLevelData {
  return getLevel(charadesCampaign, index).data;
}

export const charadesValidator: LevelValidator<CharadesLevelData> = {
  validate(level) {
    const problems: LevelProblem[] = [];
    const data = level.data;

    if (!data.name.trim()) {
      problems.push({ severity: "error", code: "charades/name", message: "Level name must not be empty." });
    }
    if (data.categoryPool.length === 0) {
      problems.push({
        severity: "error",
        code: "charades/categories",
        message: "Level needs at least one category.",
      });
    }
    for (const category of data.categoryPool) {
      if (!CATEGORY_IDS.includes(category)) {
        problems.push({
          severity: "error",
          code: "charades/category",
          message: `Unknown category "${String(category)}".`,
        });
      }
    }
    if (!Number.isInteger(data.difficulty) || data.difficulty < 1 || data.difficulty > 5) {
      problems.push({
        severity: "error",
        code: "charades/difficulty",
        message: "Difficulty must be an integer between 1 and 5.",
      });
    }
    if (!Number.isInteger(data.timerSec) || data.timerSec < 5 || data.timerSec > 300) {
      problems.push({
        severity: "error",
        code: "charades/timer",
        message: "Timer must be an integer between 5 and 300 seconds.",
      });
    }
    if (!Number.isInteger(data.targetCorrect) || data.targetCorrect < 1) {
      problems.push({
        severity: "error",
        code: "charades/target",
        message: "targetCorrect must be a positive integer.",
      });
    }
    if (!Number.isInteger(data.passLimit) || data.passLimit < 0) {
      problems.push({
        severity: "error",
        code: "charades/passes",
        message: "passLimit must be a non-negative integer.",
      });
    }
    for (const key of ["clueQuality", "hintsPerWord"] as const) {
      const value = data.bot[key];
      if (!Number.isInteger(value) || value < 1 || value > 3) {
        problems.push({
          severity: "error",
          code: `charades/bot-${key}`,
          message: `bot.${key} must be an integer between 1 and 3.`,
        });
      }
    }

    const plan = buildSession(data, level.index);
    if (plan.rounds.length < data.targetCorrect) {
      problems.push({
        severity: "error",
        code: "charades/rounds",
        message: `Only ${plan.rounds.length} rounds for a target of ${data.targetCorrect}.`,
      });
    }
    for (const [position, round] of plan.rounds.entries()) {
      if (round.clues.length === 0) {
        problems.push({
          severity: "error",
          code: "charades/clues",
          message: `Round ${position + 1} has no clues.`,
        });
      }
      const optionWords = new Set(round.options.map((option) => option.w));
      if (round.options.length !== 4 || optionWords.size !== 4) {
        problems.push({
          severity: "error",
          code: "charades/options",
          message: `Round ${position + 1} needs four distinct options.`,
        });
      }
      if (!optionWords.has(round.word.w)) {
        problems.push({
          severity: "error",
          code: "charades/answer",
          message: `Round ${position + 1} is missing its answer among the options.`,
        });
      }
    }

    return problems;
  },
  isSolvable: (level) => {
    const report = sessionReport(level.data, level.index);
    return report.score >= level.data.targetCorrect;
  },
};
