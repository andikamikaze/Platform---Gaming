/*
 * Campaign data for Battleship. Levels 1-100 are the handcrafted fleet
 * layouts ported verbatim from Gaming/battleship.js; 101+ is the legacy
 * deterministic endless generator (seeded fleet, rising AI pressure).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { generateFleet, type ShipSpec } from "./logic";

export const CAMPAIGN_LEVELS = 100;

export interface BattleshipLevel {
  name: string;
  /** Five ship anchors in FLEET order: [row, column, 1 = horizontal]. */
  fleet: readonly ShipSpec[];
  aiMoney: number;
  playerMoney: number;
  aiMines: number;
  aiSkill: number;
  /** 0 = no limit; otherwise the player must win within this many shots. */
  shotLimit: number;
  objective: string;
  endless?: boolean;
}

interface LegacyLevel {
  name: string;
  fleet: ShipSpec[];
  aiMoney: number;
  aiMines: number;
  pMoney: number;
  aiSkill: number;
  shotLimit: number;
  objective: string;
}

/* Ported verbatim from the LEVELS table in Gaming/battleship.js. */
const LEGACY_LEVELS: LegacyLevel[] = [
  { name: "Patrol Waters", fleet: [[0, 0, 1], [2, 0, 1], [4, 0, 1], [6, 0, 1], [8, 0, 1]], aiMoney: 35, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Harbor Dawn", fleet: [[0, 5, 1], [2, 5, 1], [4, 5, 1], [6, 5, 1], [8, 5, 1]], aiMoney: 40, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "First Contact", fleet: [[0, 0, 0], [0, 2, 0], [0, 4, 0], [0, 6, 0], [0, 8, 0]], aiMoney: 30, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Coastal Line", fleet: [[0, 9, 0], [2, 7, 0], [4, 5, 0], [6, 3, 0], [8, 1, 0]], aiMoney: 35, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Shallow Bay", fleet: [[1, 1, 1], [3, 1, 1], [5, 1, 1], [7, 1, 1], [9, 1, 1]], aiMoney: 40, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Open Sea", fleet: [[0, 0, 1], [0, 6, 0], [2, 2, 1], [5, 5, 1], [8, 0, 1]], aiMoney: 30, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Reef Watch", fleet: [[9, 0, 1], [7, 5, 1], [5, 0, 1], [3, 6, 1], [1, 2, 1]], aiMoney: 35, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Morning Tide", fleet: [[0, 0, 0], [2, 2, 0], [4, 4, 0], [6, 6, 0], [8, 8, 0]], aiMoney: 40, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Blue Channel", fleet: [[0, 4, 1], [2, 0, 0], [2, 8, 0], [5, 2, 1], [8, 4, 1]], aiMoney: 30, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Safe Passage", fleet: [[1, 0, 1], [1, 6, 0], [4, 1, 1], [6, 6, 1], [9, 0, 1]], aiMoney: 35, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 68, objective: "Sink all enemy ships within 68 shots" },
  { name: "Scout Run", fleet: [[0, 2, 1], [2, 6, 1], [4, 0, 1], [6, 3, 1], [8, 7, 1]], aiMoney: 50, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Tide Turn", fleet: [[3, 0, 1], [0, 0, 1], [5, 5, 1], [0, 7, 0], [8, 2, 1]], aiMoney: 40, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "North Pier", fleet: [[0, 1, 0], [0, 3, 0], [0, 5, 0], [0, 7, 0], [0, 9, 0]], aiMoney: 45, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Fog Bank", fleet: [[2, 0, 1], [4, 5, 1], [6, 0, 1], [8, 4, 1], [0, 3, 1]], aiMoney: 50, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Iron Coast", fleet: [[0, 0, 1], [3, 4, 0], [5, 0, 1], [7, 6, 0], [9, 2, 1]], aiMoney: 40, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Wave Break", fleet: [[1, 3, 1], [3, 0, 0], [6, 2, 1], [8, 7, 1], [4, 8, 1]], aiMoney: 45, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Salt Spray", fleet: [[4, 0, 1], [0, 1, 1], [2, 6, 0], [6, 5, 1], [9, 1, 1]], aiMoney: 50, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Signal Fire", fleet: [[0, 5, 0], [5, 0, 0], [2, 2, 0], [7, 5, 1], [0, 8, 1]], aiMoney: 40, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Deep Current", fleet: [[2, 2, 1], [0, 0, 1], [5, 5, 0], [7, 0, 1], [9, 6, 1]], aiMoney: 45, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Stone Shoal", fleet: [[8, 0, 1], [0, 4, 1], [3, 1, 0], [3, 7, 0], [6, 3, 1]], aiMoney: 50, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 66, objective: "Sink all enemy ships within 66 shots" },
  { name: "Coral Run", fleet: [[0, 0, 1], [2, 5, 0], [6, 0, 1], [4, 7, 0], [9, 4, 1]], aiMoney: 40, aiMines: 1, pMoney: 85, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Windward", fleet: [[1, 4, 1], [3, 0, 1], [5, 6, 1], [7, 2, 1], [9, 7, 1]], aiMoney: 45, aiMines: 1, pMoney: 85, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Leeward", fleet: [[0, 2, 0], [0, 6, 0], [5, 0, 0], [5, 6, 1], [8, 3, 1]], aiMoney: 50, aiMines: 1, pMoney: 85, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Drift Net", fleet: [[3, 2, 1], [0, 0, 0], [0, 8, 0], [6, 0, 1], [8, 6, 1]], aiMoney: 40, aiMines: 1, pMoney: 85, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Storm Eye", fleet: [[0, 0, 1], [2, 3, 1], [4, 7, 0], [7, 0, 1], [9, 5, 1]], aiMoney: 45, aiMines: 1, pMoney: 85, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Cold Front", fleet: [[5, 0, 0], [0, 2, 1], [2, 7, 0], [7, 4, 1], [0, 8, 1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "High Noon", fleet: [[1, 0, 1], [3, 6, 1], [5, 1, 1], [7, 5, 1], [9, 0, 1]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Dusk Patrol", fleet: [[0, 3, 1], [4, 0, 0], [4, 8, 0], [6, 2, 1], [8, 6, 1]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Moon Wake", fleet: [[2, 0, 0], [0, 5, 1], [4, 4, 1], [8, 4, 1], [0, 0, 1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Starboard", fleet: [[0, 0, 1], [2, 6, 1], [5, 2, 0], [5, 8, 0], [8, 0, 0]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 64, objective: "Sink all enemy ships within 64 shots" },
  { name: "Port Side", fleet: [[1, 2, 1], [3, 0, 0], [6, 4, 1], [8, 2, 1], [8, 0, 0]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Crosswind", fleet: [[0, 4, 0], [0, 0, 0], [7, 0, 1], [2, 6, 1], [9, 6, 1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Riptide", fleet: [[2, 1, 1], [4, 6, 0], [0, 7, 1], [7, 2, 1], [9, 8, 1]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Undertow", fleet: [[0, 0, 0], [0, 5, 1], [5, 2, 1], [7, 7, 0], [9, 0, 1]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Breakwater", fleet: [[3, 3, 1], [0, 1, 1], [5, 0, 0], [7, 5, 1], [1, 7, 1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Lighthouse", fleet: [[0, 2, 1], [2, 0, 0], [4, 5, 1], [6, 3, 1], [8, 6, 1]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Beacon Point", fleet: [[1, 5, 0], [6, 0, 1], [0, 0, 1], [2, 7, 0], [8, 8, 0]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Harbor Master", fleet: [[2, 4, 1], [0, 0, 0], [5, 1, 1], [7, 6, 1], [0, 8, 1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Sea Wall", fleet: [[0, 1, 1], [3, 6, 0], [6, 0, 1], [8, 4, 1], [0, 7, 0]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Dock Yard", fleet: [[4, 2, 1], [0, 3, 1], [2, 7, 1], [7, 0, 1], [9, 6, 1]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 62, objective: "Sink all enemy ships within 62 shots" },
  { name: "Gun Deck", fleet: [[0, 0, 1], [2, 4, 0], [6, 6, 0], [7, 0, 1], [9, 3, 1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Broadside", fleet: [[1, 1, 1], [3, 5, 1], [5, 0, 0], [5, 8, 0], [8, 2, 1]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Iron Hull", fleet: [[0, 5, 1], [2, 0, 1], [4, 4, 1], [6, 8, 0], [8, 0, 1]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Steel Wake", fleet: [[3, 0, 1], [0, 6, 0], [5, 4, 1], [7, 0, 0], [9, 5, 1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Naval Line", fleet: [[0, 2, 0], [0, 8, 0], [5, 4, 1], [7, 5, 1], [9, 0, 1]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Fleet Edge", fleet: [[2, 3, 1], [4, 0, 0], [0, 0, 1], [6, 6, 1], [9, 6, 1]], aiMoney: 65, aiMines: 2, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "War Buoy", fleet: [[1, 0, 0], [0, 5, 1], [4, 2, 1], [6, 7, 0], [8, 0, 1]], aiMoney: 70, aiMines: 2, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Sonar Ping", fleet: [[0, 4, 1], [3, 1, 1], [5, 6, 0], [7, 0, 1], [9, 5, 1]], aiMoney: 60, aiMines: 2, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Depth Charge", fleet: [[2, 0, 1], [0, 7, 0], [4, 4, 0], [6, 0, 0], [8, 5, 1]], aiMoney: 65, aiMines: 2, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Mine Field", fleet: [[0, 1, 1], [2, 6, 0], [5, 0, 1], [7, 5, 1], [9, 2, 1]], aiMoney: 70, aiMines: 2, pMoney: 75, aiSkill: 2, shotLimit: 60, objective: "Sink all enemy ships within 60 shots" },
  { name: "Red Alert", fleet: [[1, 3, 1], [3, 0, 1], [5, 5, 0], [7, 1, 1], [9, 7, 1]], aiMoney: 60, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Silent Run", fleet: [[0, 0, 0], [0, 4, 1], [5, 6, 0], [6, 0, 1], [8, 4, 0]], aiMoney: 65, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Wolf Pack", fleet: [[2, 2, 1], [4, 7, 0], [0, 0, 1], [6, 1, 1], [8, 9, 0]], aiMoney: 70, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Ghost Fleet", fleet: [[0, 6, 0], [5, 0, 1], [3, 2, 1], [7, 4, 1], [9, 0, 1]], aiMoney: 60, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Dark Water", fleet: [[1, 0, 1], [3, 5, 1], [5, 0, 0], [7, 6, 1], [9, 2, 1]], aiMoney: 65, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Night Raid", fleet: [[0, 3, 1], [2, 0, 0], [4, 6, 1], [6, 2, 1], [8, 8, 0]], aiMoney: 70, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Ambush Bay", fleet: [[2, 5, 1], [0, 1, 0], [5, 0, 1], [7, 4, 1], [9, 0, 1]], aiMoney: 60, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Strike Zone", fleet: [[0, 0, 1], [3, 3, 0], [5, 7, 0], [7, 0, 0], [9, 5, 1]], aiMoney: 65, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Fire Line", fleet: [[1, 4, 1], [4, 0, 1], [6, 5, 1], [0, 0, 0], [8, 2, 1]], aiMoney: 70, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Shell Shock", fleet: [[0, 2, 0], [2, 6, 1], [5, 0, 0], [7, 6, 0], [9, 1, 1]], aiMoney: 60, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 58, objective: "Sink all enemy ships within 58 shots" },
  { name: "Torpedo Alley", fleet: [[3, 1, 1], [0, 7, 0], [5, 5, 1], [7, 0, 0], [9, 4, 1]], aiMoney: 65, aiMines: 3, pMoney: 75, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Smoke Screen", fleet: [[0, 0, 1], [2, 6, 0], [6, 1, 1], [8, 6, 1], [4, 2, 1]], aiMoney: 70, aiMines: 3, pMoney: 75, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Iron Curtain", fleet: [[1, 2, 1], [3, 7, 0], [5, 0, 1], [7, 4, 0], [9, 0, 1]], aiMoney: 60, aiMines: 3, pMoney: 75, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Battle Cape", fleet: [[0, 5, 0], [5, 2, 0], [0, 0, 1], [7, 7, 0], [1, 7, 1]], aiMoney: 65, aiMines: 3, pMoney: 75, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Siege Sea", fleet: [[2, 0, 1], [4, 5, 0], [6, 0, 0], [4, 2, 0], [0, 6, 1]], aiMoney: 70, aiMines: 3, pMoney: 75, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Thunder Head", fleet: [[0, 3, 1], [3, 0, 0], [5, 4, 1], [8, 1, 1], [9, 6, 1]], aiMoney: 70, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Squall Line", fleet: [[1, 1, 0], [0, 6, 1], [4, 3, 1], [6, 8, 0], [8, 0, 1]], aiMoney: 75, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Gale Force", fleet: [[2, 4, 1], [0, 0, 1], [5, 1, 0], [7, 5, 1], [9, 0, 1]], aiMoney: 80, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Rogue Wave", fleet: [[0, 0, 0], [2, 5, 1], [5, 4, 0], [6, 6, 0], [8, 2, 0]], aiMoney: 70, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Maelstrom", fleet: [[1, 5, 1], [3, 0, 1], [5, 6, 0], [7, 2, 1], [9, 8, 1]], aiMoney: 75, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 56, objective: "Sink all enemy ships within 56 shots" },
  { name: "Black Reef", fleet: [[0, 2, 1], [2, 0, 0], [4, 4, 1], [8, 0, 1], [8, 5, 1]], aiMoney: 80, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Shark Tooth", fleet: [[3, 3, 1], [0, 0, 1], [5, 8, 0], [7, 1, 1], [9, 6, 1]], aiMoney: 70, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Kraken Deep", fleet: [[0, 6, 0], [5, 0, 1], [2, 2, 1], [7, 5, 1], [9, 0, 1]], aiMoney: 75, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Abyss Gate", fleet: [[1, 0, 1], [3, 6, 1], [5, 2, 0], [7, 0, 0], [0, 8, 0]], aiMoney: 80, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Trench Run", fleet: [[2, 1, 1], [4, 7, 0], [0, 4, 1], [6, 0, 1], [8, 5, 0]], aiMoney: 70, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Vortex", fleet: [[0, 0, 0], [0, 5, 1], [5, 3, 1], [7, 8, 0], [9, 0, 1]], aiMoney: 75, aiMines: 4, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Dead Calm", fleet: [[1, 4, 1], [3, 0, 0], [5, 5, 1], [3, 3, 1], [9, 7, 1]], aiMoney: 80, aiMines: 4, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Last Stand", fleet: [[0, 3, 0], [2, 6, 1], [5, 0, 0], [7, 4, 1], [9, 0, 1]], aiMoney: 70, aiMines: 4, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "No Retreat", fleet: [[2, 0, 1], [4, 6, 0], [0, 2, 1], [6, 2, 1], [4, 0, 1]], aiMoney: 75, aiMines: 4, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Final Shot", fleet: [[0, 5, 1], [3, 1, 1], [5, 7, 0], [7, 0, 1], [9, 4, 1]], aiMoney: 80, aiMines: 4, pMoney: 70, aiSkill: 3, shotLimit: 54, objective: "Sink all enemy ships within 54 shots" },
  { name: "Iron Tide", fleet: [[1, 0, 0], [0, 4, 1], [4, 2, 1], [6, 7, 0], [8, 1, 1]], aiMoney: 70, aiMines: 4, pMoney: 70, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Steel Storm", fleet: [[2, 3, 1], [0, 0, 1], [5, 0, 0], [7, 5, 1], [9, 2, 1]], aiMoney: 75, aiMines: 4, pMoney: 70, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "War Horizon", fleet: [[0, 1, 1], [2, 7, 0], [4, 0, 1], [6, 4, 0], [8, 8, 0]], aiMoney: 80, aiMines: 4, pMoney: 70, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Crimson Sea", fleet: [[3, 0, 1], [0, 6, 0], [5, 5, 1], [7, 0, 0], [9, 3, 1]], aiMoney: 70, aiMines: 4, pMoney: 70, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Grim Harbor", fleet: [[0, 4, 0], [2, 0, 0], [5, 6, 1], [7, 2, 1], [9, 7, 1]], aiMoney: 75, aiMines: 4, pMoney: 70, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Ember Wake", fleet: [[1, 2, 1], [3, 0, 0], [5, 4, 1], [7, 8, 0], [9, 0, 1]], aiMoney: 90, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Ash Current", fleet: [[0, 0, 1], [2, 5, 0], [6, 1, 1], [8, 6, 1], [8, 3, 0]], aiMoney: 80, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Bone Reef", fleet: [[1, 6, 0], [6, 0, 1], [0, 1, 1], [9, 1, 1], [8, 5, 1]], aiMoney: 85, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Skull Bay", fleet: [[2, 2, 1], [0, 8, 0], [5, 0, 0], [7, 4, 1], [9, 0, 1]], aiMoney: 90, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Dread Line", fleet: [[0, 3, 1], [3, 0, 1], [5, 6, 0], [7, 2, 1], [9, 7, 1]], aiMoney: 80, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 52, objective: "Sink all enemy ships within 52 shots" },
  { name: "Ghost Current", fleet: [[1, 0, 1], [3, 5, 0], [5, 1, 1], [9, 4, 1], [9, 0, 1]], aiMoney: 85, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Phantom Fleet", fleet: [[0, 2, 0], [2, 4, 1], [4, 0, 0], [6, 5, 1], [8, 1, 1]], aiMoney: 90, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Void Water", fleet: [[0, 0, 1], [2, 6, 1], [5, 2, 0], [7, 7, 0], [9, 0, 1]], aiMoney: 80, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Night Siege", fleet: [[1, 3, 1], [3, 0, 0], [5, 5, 1], [7, 7, 1], [3, 8, 1]], aiMoney: 85, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Storm Breaker", fleet: [[2, 0, 1], [4, 5, 1], [6, 1, 0], [8, 6, 1], [0, 7, 0]], aiMoney: 90, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Admiral Wrath", fleet: [[0, 4, 1], [3, 2, 0], [5, 7, 0], [7, 0, 0], [9, 5, 1]], aiMoney: 80, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Titan Fall", fleet: [[1, 1, 1], [3, 6, 0], [5, 0, 1], [7, 4, 0], [9, 0, 1]], aiMoney: 85, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Sea Serpent", fleet: [[0, 0, 0], [2, 3, 1], [4, 8, 0], [6, 0, 1], [8, 4, 1]], aiMoney: 90, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Leviathan", fleet: [[2, 5, 1], [0, 1, 1], [5, 0, 0], [7, 6, 1], [9, 2, 1]], aiMoney: 80, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
  { name: "Endgame Waters", fleet: [[0, 2, 1], [2, 0, 0], [4, 6, 1], [6, 2, 1], [8, 7, 0]], aiMoney: 85, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 45, objective: "Sink all enemy ships within 45 shots" },
];

function toLevel(entry: LegacyLevel): BattleshipLevel {
  return {
    name: entry.name,
    fleet: entry.fleet.map((spec) => [spec[0], spec[1], spec[2]] as ShipSpec),
    aiMoney: entry.aiMoney,
    playerMoney: entry.pMoney,
    aiMines: entry.aiMines,
    aiSkill: entry.aiSkill,
    shotLimit: entry.shotLimit,
    objective: entry.objective,
  };
}

/** Rising AI skill, mines and shot limits mean a steadily harder campaign. */
function difficultyFor(index: number): number {
  const entry = LEGACY_LEVELS[index - 1];
  if (!entry) return 10;
  const curve = 1 + Math.round(((index - 1) / (CAMPAIGN_LEVELS - 1)) * 7);
  const pressure = (entry.shotLimit > 0 ? 1 : 0) + (entry.aiSkill >= 4 ? 1 : 0);
  return Math.max(1, Math.min(10, curve + pressure));
}

/* ------------------- endless generator (ported from legacy) ------------------ */

export function generateEndlessLevel(index: number): BattleshipLevel {
  const step = index - CAMPAIGN_LEVELS;
  const tier = Math.min(8, Math.floor(step / 10));
  const aiMoney = Math.min(140, 85 + tier * 5 + (step % 3) * 5);
  const aiMines = Math.min(5, 3 + Math.floor(step / 15));
  const playerMoney = Math.max(45, 65 - Math.min(20, tier * 2));
  const aiSkill = 4;
  const shotLimit = step % 5 === 0 ? Math.max(38, 50 - Math.floor(step / 10)) : 0;
  return {
    name: `Endless Sea ${step}`,
    fleet: generateFleet((index * 2654435761) >>> 0),
    aiMoney,
    playerMoney,
    aiMines,
    aiSkill,
    shotLimit,
    objective: shotLimit ? `Sink all enemy ships within ${shotLimit} shots` : "Sink the enemy fleet",
    endless: true,
  };
}

export const battleshipCampaign: LevelCampaign<BattleshipLevel> = {
  gameId: "battleship",
  levels: staticLevels("battleship", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `battleship-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): BattleshipLevel {
  return getLevel(battleshipCampaign, index).data;
}
