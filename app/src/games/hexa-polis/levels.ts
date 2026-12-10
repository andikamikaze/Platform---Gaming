import { defineCampaign, staticLevels } from "../../engine/levels";
import type {
  LevelCampaign,
  LevelEnvelope,
  LevelProblem,
  LevelValidator,
} from "../../engine/levels";
import {
  FACTION_IDS,
  botTurn,
  checkEnd,
  generateMap,
  hexNeighbors,
  key,
  mulberry32,
  newGame,
  passTurn,
  playerAt,
} from "./logic";
import type { HexaLevelData, Qr, Terrain } from "./logic";

export const GAME_ID = "hexa-polis";
export const LEGACY_LEVEL_COUNT = 100;

/*
 * The 100 handcrafted levels are the legacy campaign table, extracted verbatim
 * from `Gaming/hexa-polis.js` in its original order (level 1 "First Claim" ...
 * level 100 "Hexa Throne"). The legacy file already ships a complete campaign,
 * so nothing had to be extended.
 */
export const HEXA_LEVELS: readonly HexaLevelData[] = [
  { id: 1, name: "First Claim", seed: 126664, playerFaction: "imperia", botFaction: "sylvari", startGold: 34, botStartGold: 11, botCap: 2, botAggro: 0.31, extraEnemy: 0, extraPlayer: 1, targetTurns: 40, neutralGuards: true },
  { id: 2, name: "Border Post", seed: 252319, playerFaction: "crimson", botFaction: "nomad", startGold: 33, botStartGold: 12, botCap: 2, botAggro: 0.32, extraEnemy: 0, extraPlayer: 1, targetTurns: 39, neutralGuards: true },
  { id: 3, name: "Green March", seed: 377974, playerFaction: "sylvari", botFaction: "imperia", startGold: 32, botStartGold: 13, botCap: 2, botAggro: 0.33, extraEnemy: 0, extraPlayer: 1, targetTurns: 39, neutralGuards: true },
  { id: 4, name: "River Watch", seed: 503629, playerFaction: "nomad", botFaction: "crimson", startGold: 31, botStartGold: 14, botCap: 3, botAggro: 0.34, extraEnemy: 0, extraPlayer: 0, targetTurns: 38, neutralGuards: true },
  { id: 5, name: "Hill Camp", seed: 564249, playerFaction: "imperia", botFaction: "sylvari", startGold: 30, botStartGold: 15, botCap: 3, botAggro: 0.35, extraEnemy: 0, extraPlayer: 0, targetTurns: 38, neutralGuards: true },
  { id: 6, name: "Twin Paths", seed: 689904, playerFaction: "crimson", botFaction: "nomad", startGold: 29, botStartGold: 16, botCap: 3, botAggro: 0.36, extraEnemy: 0, extraPlayer: 0, targetTurns: 37, neutralGuards: true },
  { id: 7, name: "Forest Edge", seed: 82456, playerFaction: "sylvari", botFaction: "imperia", startGold: 28, botStartGold: 17, botCap: 3, botAggro: 0.37, extraEnemy: 0, extraPlayer: 0, targetTurns: 37, neutralGuards: true },
  { id: 8, name: "Stone Gate", seed: 208111, playerFaction: "nomad", botFaction: "crimson", startGold: 27, botStartGold: 18, botCap: 4, botAggro: 0.38, extraEnemy: 0, extraPlayer: 0, targetTurns: 36, neutralGuards: true },
  { id: 9, name: "Scout Run", seed: 333766, playerFaction: "imperia", botFaction: "sylvari", startGold: 26, botStartGold: 19, botCap: 4, botAggro: 0.39, extraEnemy: 0, extraPlayer: 0, targetTurns: 36, neutralGuards: true },
  { id: 10, name: "Capital Road", seed: 394386, playerFaction: "crimson", botFaction: "nomad", startGold: 25, botStartGold: 20, botCap: 4, botAggro: 0.4, extraEnemy: 0, extraPlayer: 0, targetTurns: 35, neutralGuards: true },
  { id: 11, name: "Amber Ford", seed: 520041, playerFaction: "sylvari", botFaction: "imperia", startGold: 28, botStartGold: 18, botCap: 3, botAggro: 0.41, extraEnemy: 0, extraPlayer: 0, targetTurns: 38, neutralGuards: true },
  { id: 12, name: "Cold Ridge", seed: 645696, playerFaction: "nomad", botFaction: "crimson", startGold: 28, botStartGold: 19, botCap: 3, botAggro: 0.42, extraEnemy: 0, extraPlayer: 0, targetTurns: 38, neutralGuards: true },
  { id: 13, name: "Misty Woods", seed: 771351, playerFaction: "imperia", botFaction: "sylvari", startGold: 27, botStartGold: 19, botCap: 3, botAggro: 0.42, extraEnemy: 0, extraPlayer: 0, targetTurns: 37, neutralGuards: true },
  { id: 14, name: "Broken Pass", seed: 163903, playerFaction: "crimson", botFaction: "nomad", startGold: 27, botStartGold: 20, botCap: 3, botAggro: 0.43, extraEnemy: 0, extraPlayer: 0, targetTurns: 37, neutralGuards: true },
  { id: 15, name: "Iron Hook", seed: 224523, playerFaction: "sylvari", botFaction: "imperia", startGold: 27, botStartGold: 20, botCap: 4, botAggro: 0.44, extraEnemy: 0, extraPlayer: 0, targetTurns: 37, neutralGuards: true },
  { id: 16, name: "Red Creek", seed: 350178, playerFaction: "nomad", botFaction: "crimson", startGold: 26, botStartGold: 21, botCap: 4, botAggro: 0.45, extraEnemy: 0, extraPlayer: 0, targetTurns: 36, neutralGuards: true },
  { id: 17, name: "Sun Mesa", seed: 475833, playerFaction: "imperia", botFaction: "sylvari", startGold: 26, botStartGold: 21, botCap: 4, botAggro: 0.46, extraEnemy: 0, extraPlayer: 0, targetTurns: 36, neutralGuards: true },
  { id: 18, name: "Wolf Den", seed: 601488, playerFaction: "crimson", botFaction: "nomad", startGold: 26, botStartGold: 22, botCap: 4, botAggro: 0.46, extraEnemy: 0, extraPlayer: 0, targetTurns: 36, neutralGuards: true },
  { id: 19, name: "Pine Wall", seed: 727143, playerFaction: "sylvari", botFaction: "imperia", startGold: 25, botStartGold: 22, botCap: 4, botAggro: 0.47, extraEnemy: 0, extraPlayer: 0, targetTurns: 35, neutralGuards: true },
  { id: 20, name: "East Watch", seed: 787763, playerFaction: "nomad", botFaction: "crimson", startGold: 25, botStartGold: 23, botCap: 5, botAggro: 0.48, extraEnemy: 1, extraPlayer: 0, targetTurns: 35, neutralGuards: true },
  { id: 21, name: "Dust Trail", seed: 180315, playerFaction: "imperia", botFaction: "sylvari", startGold: 25, botStartGold: 23, botCap: 5, botAggro: 0.49, extraEnemy: 1, extraPlayer: 0, targetTurns: 35, neutralGuards: true },
  { id: 22, name: "Storm Hill", seed: 305970, playerFaction: "crimson", botFaction: "nomad", startGold: 24, botStartGold: 24, botCap: 5, botAggro: 0.5, extraEnemy: 1, extraPlayer: 0, targetTurns: 34, neutralGuards: true },
  { id: 23, name: "Quiet Valley", seed: 431625, playerFaction: "sylvari", botFaction: "imperia", startGold: 24, botStartGold: 24, botCap: 5, botAggro: 0.5, extraEnemy: 1, extraPlayer: 0, targetTurns: 34, neutralGuards: true },
  { id: 24, name: "Granite Step", seed: 557280, playerFaction: "nomad", botFaction: "crimson", startGold: 24, botStartGold: 25, botCap: 5, botAggro: 0.51, extraEnemy: 1, extraPlayer: 0, targetTurns: 34, neutralGuards: true },
  { id: 25, name: "Fallen Bridge", seed: 617900, playerFaction: "imperia", botFaction: "sylvari", startGold: 23, botStartGold: 25, botCap: 6, botAggro: 0.52, extraEnemy: 1, extraPlayer: 0, targetTurns: 33, neutralGuards: true },
  { id: 26, name: "North Bend", seed: 743555, playerFaction: "crimson", botFaction: "nomad", startGold: 24, botStartGold: 22, botCap: 4, botAggro: 0.53, extraEnemy: 1, extraPlayer: 0, targetTurns: 35, neutralGuards: true },
  { id: 27, name: "Silver Grove", seed: 869210, playerFaction: "sylvari", botFaction: "imperia", startGold: 24, botStartGold: 23, botCap: 4, botAggro: 0.53, extraEnemy: 1, extraPlayer: 0, targetTurns: 35, neutralGuards: true },
  { id: 28, name: "Ash Field", seed: 261762, playerFaction: "nomad", botFaction: "crimson", startGold: 24, botStartGold: 23, botCap: 4, botAggro: 0.54, extraEnemy: 1, extraPlayer: 0, targetTurns: 35, neutralGuards: true },
  { id: 29, name: "Long March", seed: 387417, playerFaction: "imperia", botFaction: "sylvari", startGold: 23, botStartGold: 24, botCap: 4, botAggro: 0.54, extraEnemy: 1, extraPlayer: 0, targetTurns: 34, neutralGuards: true },
  { id: 30, name: "Twin Rivers", seed: 448037, playerFaction: "crimson", botFaction: "nomad", startGold: 23, botStartGold: 24, botCap: 5, botAggro: 0.55, extraEnemy: 1, extraPlayer: 0, targetTurns: 34, neutralGuards: true },
  { id: 31, name: "Crow Pass", seed: 573692, playerFaction: "sylvari", botFaction: "imperia", startGold: 23, botStartGold: 25, botCap: 5, botAggro: 0.56, extraEnemy: 1, extraPlayer: 0, targetTurns: 34, neutralGuards: true },
  { id: 32, name: "Fog Basin", seed: 699347, playerFaction: "nomad", botFaction: "crimson", startGold: 23, botStartGold: 25, botCap: 5, botAggro: 0.56, extraEnemy: 1, extraPlayer: 0, targetTurns: 34, neutralGuards: true },
  { id: 33, name: "Ironwood", seed: 825002, playerFaction: "imperia", botFaction: "sylvari", startGold: 22, botStartGold: 26, botCap: 5, botAggro: 0.57, extraEnemy: 1, extraPlayer: 0, targetTurns: 33, neutralGuards: true },
  { id: 34, name: "High Saddle", seed: 950657, playerFaction: "crimson", botFaction: "nomad", startGold: 22, botStartGold: 26, botCap: 5, botAggro: 0.57, extraEnemy: 1, extraPlayer: 0, targetTurns: 33, neutralGuards: true },
  { id: 35, name: "Dry Ford", seed: 278174, playerFaction: "sylvari", botFaction: "imperia", startGold: 22, botStartGold: 27, botCap: 6, botAggro: 0.58, extraEnemy: 1, extraPlayer: 0, targetTurns: 33, neutralGuards: true },
  { id: 36, name: "Blue Crag", seed: 403829, playerFaction: "nomad", botFaction: "crimson", startGold: 22, botStartGold: 27, botCap: 6, botAggro: 0.59, extraEnemy: 1, extraPlayer: 0, targetTurns: 33, neutralGuards: true },
  { id: 37, name: "Thorn Field", seed: 529484, playerFaction: "imperia", botFaction: "sylvari", startGold: 21, botStartGold: 28, botCap: 6, botAggro: 0.59, extraEnemy: 1, extraPlayer: 0, targetTurns: 32, neutralGuards: true },
  { id: 38, name: "Old Quarry", seed: 655139, playerFaction: "crimson", botFaction: "nomad", startGold: 21, botStartGold: 28, botCap: 6, botAggro: 0.6, extraEnemy: 1, extraPlayer: 0, targetTurns: 32, neutralGuards: true },
  { id: 39, name: "Wind Gate", seed: 780794, playerFaction: "sylvari", botFaction: "imperia", startGold: 21, botStartGold: 29, botCap: 6, botAggro: 0.6, extraEnemy: 1, extraPlayer: 0, targetTurns: 32, neutralGuards: true },
  { id: 40, name: "Ember Rise", seed: 841414, playerFaction: "nomad", botFaction: "crimson", startGold: 21, botStartGold: 29, botCap: 7, botAggro: 0.61, extraEnemy: 1, extraPlayer: 0, targetTurns: 32, neutralGuards: true },
  { id: 41, name: "Shale Road", seed: 967069, playerFaction: "imperia", botFaction: "sylvari", startGold: 20, botStartGold: 26, botCap: 5, botAggro: 0.61, extraEnemy: 0, extraPlayer: 0, targetTurns: 32, neutralGuards: true },
  { id: 42, name: "Bramble Line", seed: 359621, playerFaction: "crimson", botFaction: "nomad", startGold: 20, botStartGold: 27, botCap: 5, botAggro: 0.61, extraEnemy: 0, extraPlayer: 0, targetTurns: 32, neutralGuards: true },
  { id: 43, name: "Stone Market", seed: 485276, playerFaction: "sylvari", botFaction: "imperia", startGold: 20, botStartGold: 27, botCap: 5, botAggro: 0.62, extraEnemy: 0, extraPlayer: 0, targetTurns: 32, neutralGuards: true },
  { id: 44, name: "Frost Hollow", seed: 610931, playerFaction: "nomad", botFaction: "crimson", startGold: 20, botStartGold: 28, botCap: 5, botAggro: 0.62, extraEnemy: 0, extraPlayer: 0, targetTurns: 32, neutralGuards: true },
  { id: 45, name: "Sunken Pass", seed: 671551, playerFaction: "imperia", botFaction: "sylvari", startGold: 19, botStartGold: 28, botCap: 6, botAggro: 0.63, extraEnemy: 0, extraPlayer: 0, targetTurns: 31, neutralGuards: true },
  { id: 46, name: "Raven Hill", seed: 797206, playerFaction: "crimson", botFaction: "nomad", startGold: 19, botStartGold: 29, botCap: 6, botAggro: 0.63, extraEnemy: 0, extraPlayer: 0, targetTurns: 31, neutralGuards: true },
  { id: 47, name: "Copper Vale", seed: 922861, playerFaction: "sylvari", botFaction: "imperia", startGold: 19, botStartGold: 29, botCap: 6, botAggro: 0.64, extraEnemy: 0, extraPlayer: 0, targetTurns: 31, neutralGuards: true },
  { id: 48, name: "Dark Pine", seed: 1048516, playerFaction: "nomad", botFaction: "crimson", startGold: 19, botStartGold: 30, botCap: 6, botAggro: 0.64, extraEnemy: 1, extraPlayer: 0, targetTurns: 31, neutralGuards: true },
  { id: 49, name: "Siege Drill", seed: 441068, playerFaction: "imperia", botFaction: "sylvari", startGold: 19, botStartGold: 30, botCap: 6, botAggro: 0.65, extraEnemy: 1, extraPlayer: 0, targetTurns: 31, neutralGuards: true },
  { id: 50, name: "Frontier War", seed: 501688, playerFaction: "crimson", botFaction: "nomad", startGold: 18, botStartGold: 31, botCap: 7, botAggro: 0.65, extraEnemy: 1, extraPlayer: 0, targetTurns: 30, neutralGuards: true },
  { id: 51, name: "King's Road", seed: 627343, playerFaction: "sylvari", botFaction: "imperia", startGold: 18, botStartGold: 31, botCap: 7, botAggro: 0.66, extraEnemy: 1, extraPlayer: 0, targetTurns: 30, neutralGuards: true },
  { id: 52, name: "Broken Crown", seed: 752998, playerFaction: "nomad", botFaction: "crimson", startGold: 18, botStartGold: 32, botCap: 7, botAggro: 0.66, extraEnemy: 1, extraPlayer: 0, targetTurns: 30, neutralGuards: true },
  { id: 53, name: "Scar Ridge", seed: 878653, playerFaction: "imperia", botFaction: "sylvari", startGold: 18, botStartGold: 32, botCap: 7, botAggro: 0.67, extraEnemy: 1, extraPlayer: 0, targetTurns: 30, neutralGuards: true },
  { id: 54, name: "War Drum", seed: 1004308, playerFaction: "crimson", botFaction: "nomad", startGold: 18, botStartGold: 33, botCap: 7, botAggro: 0.67, extraEnemy: 1, extraPlayer: 0, targetTurns: 30, neutralGuards: true },
  { id: 55, name: "Black Marsh", seed: 1064928, playerFaction: "sylvari", botFaction: "imperia", startGold: 17, botStartGold: 33, botCap: 8, botAggro: 0.68, extraEnemy: 1, extraPlayer: 0, targetTurns: 29, neutralGuards: true },
  { id: 56, name: "Iron Tide", seed: 457480, playerFaction: "nomad", botFaction: "crimson", startGold: 18, botStartGold: 32, botCap: 6, botAggro: 0.68, extraEnemy: 2, extraPlayer: 0, targetTurns: 30, neutralGuards: true },
  { id: 57, name: "Red Banner", seed: 583135, playerFaction: "imperia", botFaction: "sylvari", startGold: 18, botStartGold: 33, botCap: 6, botAggro: 0.69, extraEnemy: 2, extraPlayer: 0, targetTurns: 30, neutralGuards: true },
  { id: 58, name: "Last Ford", seed: 708790, playerFaction: "crimson", botFaction: "nomad", startGold: 18, botStartGold: 33, botCap: 6, botAggro: 0.69, extraEnemy: 2, extraPlayer: 0, targetTurns: 30, neutralGuards: true },
  { id: 59, name: "Storm Crown", seed: 834445, playerFaction: "sylvari", botFaction: "imperia", startGold: 18, botStartGold: 34, botCap: 6, botAggro: 0.7, extraEnemy: 2, extraPlayer: 0, targetTurns: 30, neutralGuards: true },
  { id: 60, name: "Grim Valley", seed: 895065, playerFaction: "nomad", botFaction: "crimson", startGold: 17, botStartGold: 34, botCap: 6, botAggro: 0.7, extraEnemy: 2, extraPlayer: 0, targetTurns: 29, neutralGuards: true },
  { id: 61, name: "Wolf March", seed: 1020720, playerFaction: "imperia", botFaction: "sylvari", startGold: 17, botStartGold: 35, botCap: 7, botAggro: 0.7, extraEnemy: 2, extraPlayer: 0, targetTurns: 29, neutralGuards: true },
  { id: 62, name: "Ashen Gate", seed: 1146375, playerFaction: "crimson", botFaction: "nomad", startGold: 17, botStartGold: 35, botCap: 7, botAggro: 0.71, extraEnemy: 2, extraPlayer: 0, targetTurns: 29, neutralGuards: true },
  { id: 63, name: "Blood Hill", seed: 538927, playerFaction: "sylvari", botFaction: "imperia", startGold: 17, botStartGold: 36, botCap: 7, botAggro: 0.71, extraEnemy: 2, extraPlayer: 0, targetTurns: 29, neutralGuards: true },
  { id: 64, name: "Stone Siege", seed: 664582, playerFaction: "nomad", botFaction: "crimson", startGold: 17, botStartGold: 36, botCap: 7, botAggro: 0.72, extraEnemy: 2, extraPlayer: 0, targetTurns: 29, neutralGuards: true },
  { id: 65, name: "Night Watch", seed: 725202, playerFaction: "imperia", botFaction: "sylvari", startGold: 16, botStartGold: 37, botCap: 7, botAggro: 0.72, extraEnemy: 2, extraPlayer: 0, targetTurns: 28, neutralGuards: true },
  { id: 66, name: "Burnt Grove", seed: 850857, playerFaction: "crimson", botFaction: "nomad", startGold: 16, botStartGold: 37, botCap: 7, botAggro: 0.72, extraEnemy: 2, extraPlayer: 0, targetTurns: 28, neutralGuards: true },
  { id: 67, name: "Eagle Pass", seed: 976512, playerFaction: "sylvari", botFaction: "imperia", startGold: 16, botStartGold: 38, botCap: 8, botAggro: 0.73, extraEnemy: 2, extraPlayer: 0, targetTurns: 28, neutralGuards: true },
  { id: 68, name: "Iron Fist", seed: 1102167, playerFaction: "nomad", botFaction: "crimson", startGold: 16, botStartGold: 38, botCap: 8, botAggro: 0.73, extraEnemy: 2, extraPlayer: 0, targetTurns: 28, neutralGuards: true },
  { id: 69, name: "Deep Reach", seed: 1227822, playerFaction: "imperia", botFaction: "sylvari", startGold: 16, botStartGold: 39, botCap: 8, botAggro: 0.74, extraEnemy: 2, extraPlayer: 0, targetTurns: 28, neutralGuards: true },
  { id: 70, name: "Shattered Plain", seed: 555339, playerFaction: "crimson", botFaction: "nomad", startGold: 15, botStartGold: 39, botCap: 8, botAggro: 0.74, extraEnemy: 2, extraPlayer: 0, targetTurns: 27, neutralGuards: true },
  { id: 71, name: "Dragon Back", seed: 680994, playerFaction: "sylvari", botFaction: "imperia", startGold: 16, botStartGold: 38, botCap: 7, botAggro: 0.74, extraEnemy: 1, extraPlayer: 0, targetTurns: 28, neutralGuards: true },
  { id: 72, name: "Skull Ford", seed: 806649, playerFaction: "nomad", botFaction: "crimson", startGold: 16, botStartGold: 39, botCap: 7, botAggro: 0.75, extraEnemy: 1, extraPlayer: 0, targetTurns: 28, neutralGuards: true },
  { id: 73, name: "Thunder Step", seed: 932304, playerFaction: "imperia", botFaction: "sylvari", startGold: 16, botStartGold: 39, botCap: 7, botAggro: 0.75, extraEnemy: 1, extraPlayer: 0, targetTurns: 28, neutralGuards: true },
  { id: 74, name: "Grave Hill", seed: 1057959, playerFaction: "crimson", botFaction: "nomad", startGold: 16, botStartGold: 40, botCap: 7, botAggro: 0.75, extraEnemy: 1, extraPlayer: 0, targetTurns: 28, neutralGuards: true },
  { id: 75, name: "Steel Rain", seed: 1118579, playerFaction: "sylvari", botFaction: "imperia", startGold: 15, botStartGold: 40, botCap: 7, botAggro: 0.76, extraEnemy: 1, extraPlayer: 0, targetTurns: 27, neutralGuards: true },
  { id: 76, name: "Doom Gate", seed: 1244234, playerFaction: "nomad", botFaction: "crimson", startGold: 15, botStartGold: 41, botCap: 7, botAggro: 0.76, extraEnemy: 1, extraPlayer: 0, targetTurns: 27, neutralGuards: true },
  { id: 77, name: "Warlord's Run", seed: 636786, playerFaction: "imperia", botFaction: "sylvari", startGold: 15, botStartGold: 41, botCap: 7, botAggro: 0.76, extraEnemy: 1, extraPlayer: 0, targetTurns: 27, neutralGuards: true },
  { id: 78, name: "Crimson Tide", seed: 762441, playerFaction: "crimson", botFaction: "nomad", startGold: 15, botStartGold: 42, botCap: 8, botAggro: 0.76, extraEnemy: 2, extraPlayer: 0, targetTurns: 27, neutralGuards: true },
  { id: 79, name: "Final Ridge", seed: 888096, playerFaction: "sylvari", botFaction: "imperia", startGold: 15, botStartGold: 42, botCap: 8, botAggro: 0.77, extraEnemy: 2, extraPlayer: 0, targetTurns: 27, neutralGuards: true },
  { id: 80, name: "Iron Crown", seed: 948716, playerFaction: "nomad", botFaction: "crimson", startGold: 14, botStartGold: 43, botCap: 8, botAggro: 0.77, extraEnemy: 2, extraPlayer: 0, targetTurns: 26, neutralGuards: true },
  { id: 81, name: "Black Summit", seed: 1074371, playerFaction: "imperia", botFaction: "sylvari", startGold: 14, botStartGold: 43, botCap: 8, botAggro: 0.77, extraEnemy: 2, extraPlayer: 0, targetTurns: 26, neutralGuards: true },
  { id: 82, name: "Ash Throne", seed: 1200026, playerFaction: "crimson", botFaction: "nomad", startGold: 14, botStartGold: 44, botCap: 8, botAggro: 0.78, extraEnemy: 2, extraPlayer: 0, targetTurns: 26, neutralGuards: true },
  { id: 83, name: "Storm Break", seed: 1325681, playerFaction: "sylvari", botFaction: "imperia", startGold: 14, botStartGold: 44, botCap: 8, botAggro: 0.78, extraEnemy: 2, extraPlayer: 0, targetTurns: 26, neutralGuards: true },
  { id: 84, name: "Bone Valley", seed: 718233, playerFaction: "nomad", botFaction: "crimson", startGold: 14, botStartGold: 45, botCap: 8, botAggro: 0.78, extraEnemy: 2, extraPlayer: 0, targetTurns: 26, neutralGuards: true },
  { id: 85, name: "Dire March", seed: 778853, playerFaction: "imperia", botFaction: "sylvari", startGold: 13, botStartGold: 45, botCap: 8, botAggro: 0.79, extraEnemy: 2, extraPlayer: 0, targetTurns: 25, neutralGuards: true },
  { id: 86, name: "Hell Pass", seed: 904508, playerFaction: "crimson", botFaction: "nomad", startGold: 14, botStartGold: 45, botCap: 8, botAggro: 0.8, extraEnemy: 3, extraPlayer: 0, targetTurns: 26, neutralGuards: true },
  { id: 87, name: "Ruin Gate", seed: 1030163, playerFaction: "sylvari", botFaction: "imperia", startGold: 14, botStartGold: 46, botCap: 8, botAggro: 0.81, extraEnemy: 3, extraPlayer: 0, targetTurns: 26, neutralGuards: true },
  { id: 88, name: "War Forge", seed: 1155818, playerFaction: "nomad", botFaction: "crimson", startGold: 14, botStartGold: 46, botCap: 8, botAggro: 0.81, extraEnemy: 3, extraPlayer: 0, targetTurns: 26, neutralGuards: true },
  { id: 89, name: "Last Stand", seed: 1281473, playerFaction: "imperia", botFaction: "sylvari", startGold: 14, botStartGold: 47, botCap: 8, botAggro: 0.82, extraEnemy: 3, extraPlayer: 0, targetTurns: 26, neutralGuards: true },
  { id: 90, name: "Titan Field", seed: 1342093, playerFaction: "crimson", botFaction: "nomad", startGold: 13, botStartGold: 47, botCap: 9, botAggro: 0.82, extraEnemy: 3, extraPlayer: 0, targetTurns: 25, neutralGuards: true },
  { id: 91, name: "Dread Crown", seed: 734645, playerFaction: "sylvari", botFaction: "imperia", startGold: 13, botStartGold: 48, botCap: 9, botAggro: 0.82, extraEnemy: 3, extraPlayer: 0, targetTurns: 25, neutralGuards: true },
  { id: 92, name: "Iron Abyss", seed: 860300, playerFaction: "nomad", botFaction: "crimson", startGold: 13, botStartGold: 48, botCap: 9, botAggro: 0.83, extraEnemy: 3, extraPlayer: 0, targetTurns: 25, neutralGuards: true },
  { id: 93, name: "Scorched Realm", seed: 985955, playerFaction: "imperia", botFaction: "sylvari", startGold: 13, botStartGold: 49, botCap: 9, botAggro: 0.83, extraEnemy: 3, extraPlayer: 0, targetTurns: 25, neutralGuards: false },
  { id: 94, name: "Blood Throne", seed: 1111610, playerFaction: "crimson", botFaction: "nomad", startGold: 13, botStartGold: 49, botCap: 9, botAggro: 0.84, extraEnemy: 3, extraPlayer: 0, targetTurns: 25, neutralGuards: false },
  { id: 95, name: "World Break", seed: 1172230, playerFaction: "sylvari", botFaction: "imperia", startGold: 12, botStartGold: 50, botCap: 10, botAggro: 0.84, extraEnemy: 3, extraPlayer: 0, targetTurns: 24, neutralGuards: false },
  { id: 96, name: "Eternal Siege", seed: 1297885, playerFaction: "nomad", botFaction: "crimson", startGold: 11, botStartGold: 57, botCap: 9, botAggro: 0.87, extraEnemy: 3, extraPlayer: 0, targetTurns: 23, neutralGuards: false },
  { id: 97, name: "Doomsday Gate", seed: 1423540, playerFaction: "imperia", botFaction: "sylvari", startGold: 10, botStartGold: 59, botCap: 9, botAggro: 0.88, extraEnemy: 3, extraPlayer: 0, targetTurns: 22, neutralGuards: false },
  { id: 98, name: "Final Empire", seed: 816092, playerFaction: "crimson", botFaction: "nomad", startGold: 9, botStartGold: 61, botCap: 10, botAggro: 0.89, extraEnemy: 3, extraPlayer: 0, targetTurns: 21, neutralGuards: false },
  { id: 99, name: "Grand Warlord", seed: 941747, playerFaction: "sylvari", botFaction: "imperia", startGold: 8, botStartGold: 63, botCap: 10, botAggro: 0.9, extraEnemy: 4, extraPlayer: 0, targetTurns: 20, neutralGuards: false },
  { id: 100, name: "Hexa Throne", seed: 1002367, playerFaction: "nomad", botFaction: "crimson", startGold: 8, botStartGold: 65, botCap: 10, botAggro: 0.91, extraEnemy: 4, extraPlayer: 0, targetTurns: 19, neutralGuards: false },
];

/** Deterministic endless generator for 101+, ported from the legacy `generateEndlessLevel`. */
export function generateEndlessLevel(n: number): HexaLevelData {
  const i = n - 100; // 1-based endless index
  const rng = mulberry32(((n * 2654435761) ^ 0x9e3779b9) >>> 0);
  const pick = <T>(arr: readonly T[], fallback: T): T =>
    arr[Math.floor(rng() * arr.length)] ?? fallback;
  const factions = FACTION_IDS;
  const playerFaction = factions[(n - 1) % factions.length] ?? "imperia";
  const botFaction = pick(
    factions.filter((f) => f !== playerFaction),
    "crimson",
  );
  const scale = Math.min(30, i);
  const startGold = Math.max(6, 12 - Math.floor(scale / 5) - Math.floor(rng() * 2));
  const botStartGold = Math.min(120, 65 + scale * 2 + Math.floor(rng() * 6));
  const botCap = Math.min(14, 10 + Math.floor(scale / 6));
  const botAggro = Math.min(0.98, Number((0.9 + scale * 0.002 + rng() * 0.02).toFixed(2)));
  const extraEnemy = Math.min(6, 4 + Math.floor(scale / 8) + Math.floor(rng() * 2));
  const extraPlayer = 0;
  const targetTurns = Math.max(10, 18 - Math.floor(scale / 6));
  const neutralGuards = i % 4 !== 0; // occasional no-guard pressure waves
  const seed =
    ((n * 7919) ^ ((i * 104729) >>> 0) ^ Math.floor(rng() * 0x7fffffff)) >>> 0;
  const names = [
    "Endless War",
    "Rift March",
    "Ash Frontier",
    "Storm Siege",
    "Iron Rift",
    "Broken Realm",
    "Wild Hex",
    "Shadow Crown",
  ];
  const name = `${pick(names, "Endless War")} ${n}`;
  return {
    id: n,
    name,
    seed,
    playerFaction,
    botFaction,
    startGold,
    botStartGold,
    botCap,
    botAggro,
    extraEnemy,
    extraPlayer,
    targetTurns,
    neutralGuards,
    endless: true,
  };
}

/** Level payload for a 1-based campaign index (static 1-100, generated 101+). */
export function levelFor(index: number): HexaLevelData {
  const level = Math.max(1, Math.floor(index) || 1);
  if (level <= HEXA_LEVELS.length) {
    const data = HEXA_LEVELS[level - 1];
    if (!data) throw new Error(`Missing static level ${level}`);
    return data;
  }
  return generateEndlessLevel(level);
}

export function levelLabel(index: number): string {
  const data = levelFor(index);
  return `Level ${data.id} - ${data.name}${data.endless ? " (endless)" : ""}`;
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const hexaPolisCampaign: LevelCampaign<HexaLevelData> = defineCampaign({
  gameId: GAME_ID,
  levels: staticLevels(GAME_ID, HEXA_LEVELS, { difficulty: difficultyFor }),
  generate(index: number): LevelEnvelope<HexaLevelData> {
    return {
      id: `${GAME_ID}-endless-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
});

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function inRange(value: unknown, min: number, max: number): boolean {
  return isFiniteNumber(value) && value >= min && value <= max;
}

/** Structural checks shared by static and generated levels. */
export function validateHexaLevel(data: HexaLevelData, index: number): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (
    code: string,
    message: string,
    severity: LevelProblem["severity"] = "error",
  ): void => {
    problems.push({ severity, code, message });
  };

  if (!Number.isInteger(data.id) || data.id !== index) {
    push("hexa/id", `Level id ${data.id} does not match index ${index}.`);
  }
  if (typeof data.name !== "string" || data.name.trim() === "") {
    push("hexa/name", "Level name is empty.");
  }
  if (!Number.isInteger(data.seed) || data.seed < 0 || data.seed > 0xffffffff) {
    push("hexa/seed", `Seed ${data.seed} is not a uint32.`);
  }
  if (!FACTION_IDS.includes(data.playerFaction)) {
    push("hexa/player-faction", `Unknown player faction ${String(data.playerFaction)}.`);
  }
  if (!FACTION_IDS.includes(data.botFaction)) {
    push("hexa/bot-faction", `Unknown bot faction ${String(data.botFaction)}.`);
  }
  if (data.playerFaction === data.botFaction) {
    push("hexa/factions", "Player and bot factions must differ.");
  }
  if (!inRange(data.startGold, 0, 500)) {
    push("hexa/start-gold", `startGold ${data.startGold} outside 0..500.`);
  }
  if (!inRange(data.botStartGold, 0, 500)) {
    push("hexa/bot-start-gold", `botStartGold ${data.botStartGold} outside 0..500.`);
  }
  if (!inRange(data.botCap, 1, 20)) {
    push("hexa/bot-cap", `botCap ${data.botCap} outside 1..20.`);
  }
  if (!inRange(data.botAggro, 0, 1)) {
    push("hexa/bot-aggro", `botAggro ${data.botAggro} outside 0..1.`);
  }
  if (!inRange(data.extraEnemy, 0, 10)) {
    push("hexa/extra-enemy", `extraEnemy ${data.extraEnemy} outside 0..10.`);
  }
  if (!inRange(data.extraPlayer, 0, 10)) {
    push("hexa/extra-player", `extraPlayer ${data.extraPlayer} outside 0..10.`);
  }
  if (!inRange(data.targetTurns, 1, 500)) {
    push("hexa/target-turns", `targetTurns ${data.targetTurns} outside 1..500.`);
  }
  if (typeof data.neutralGuards !== "boolean") {
    push("hexa/neutral-guards", "neutralGuards must be a boolean.");
  }
  return problems;
}

const PASSABLE = (t: Terrain): boolean => t !== "w" && t !== "m";

/**
 * A level is solvable when its seeded map connects both capitals and the free
 * cities, both sides start with their capital, and a short deterministic bot
 * simulation leaves the state healthy. The map generator already guarantees
 * connectivity; this re-checks the actual level board.
 */
export function isHexaLevelSolvable(data: HexaLevelData): boolean {
  try {
    const map = generateMap(data.seed >>> 0);
    const a = map.caps[0];
    const b = map.caps[1];
    if (key(a[0], a[1]) === key(b[0], b[1])) return false;
    const seen = new Set<string>();
    const stack: Qr[] = [a];
    seen.add(key(a[0], a[1]));
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!cur) continue;
      for (const n of hexNeighbors(cur[0], cur[1])) {
        const k = key(n[0], n[1]);
        const cell = map.hexes[k];
        if (!cell || seen.has(k) || !PASSABLE(cell.t)) continue;
        seen.add(k);
        stack.push(n);
      }
    }
    if (!seen.has(key(b[0], b[1]))) return false;
    for (const n of map.neutrals) {
      if (!seen.has(key(n[0], n[1]))) return false;
    }
    const passable = Object.values(map.hexes).filter((cell) => PASSABLE(cell.t)).length;
    if (passable < 50) return false;

    const state = newGame(data);
    for (const cap of state.cities) {
      if (cap.cap === null) continue;
      if (cap.owner !== cap.cap) return false;
    }
    if (state.units.length < 2) return false;
    const rng = mulberry32((data.seed ^ 0xa5a5a5a5) >>> 0);
    for (let step = 0; step < 6; step += 1) {
      const slot = state.current;
      if (playerAt(state, slot).bot) {
        botTurn(state, slot, rng);
        checkEnd(state);
      }
      if (state.phase === "over") break;
      passTurn(state);
    }
    return state.units.every((u) => Number.isFinite(u.hp) && u.hp >= 0);
  } catch {
    return false;
  }
}

export const hexaLevelValidator: LevelValidator<HexaLevelData> = {
  validate(level) {
    return validateHexaLevel(level.data, level.index);
  },
  isSolvable(level) {
    return isHexaLevelSolvable(level.data);
  },
  // No countSolutions: a hex conquest match has many valid ways to win.
};
