import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "clash-tactic",
  name: "Clash Tactic",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Auto-battler tactics: draft units, build synergies, merge, and outlast three bot rivals.",
  art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 5 8 14v10c0 10 7 16 16 19 9-3 16-9 16-19V14z"/><path d="M16 24l5 5 11-12"/></svg>',
  bg: ["#0ea5e9", "#1e3a8a"],
};

const CAMPAIGN_KEY = "clashTacticCampaignV1";
const LEGACY_KEYS = ["clashTacticBest"];
const START_HP = 30;
const BENCH_MAX = 5;
const SHOP_SIZE = 3;

const LEVEL_TOTAL = 100;
const LEVELS = [
  {
    id: 1,
    name: "Goblin Scout",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 10,
    maxRounds: 6,
    cap: 2,
    enemyBoard: [{ defId: "slinger", level: 1, x: 3, y: 1 }],
    waves: [],
    ai: { buy: 0.2, reroll: 0 },
    objective: { type: "defeat" },
    tip: "Buy a unit and place it on your board."
  },
  {
    id: 2,
    name: "Twin Slingers",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 12,
    maxRounds: 6,
    cap: 2,
    enemyBoard: [{ defId: "slinger", level: 1, x: 2, y: 1 }, { defId: "slinger", level: 1, x: 4, y: 1 }],
    waves: [],
    ai: { buy: 0.25, reroll: 0 },
    objective: { type: "defeat" },
    tip: "Two units beat one. Fill your board."
  },
  {
    id: 3,
    name: "Wolf Pup",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 12,
    maxRounds: 6,
    cap: 2,
    enemyBoard: [{ defId: "wolf", level: 1, x: 3, y: 1 }],
    waves: [],
    ai: { buy: 0.25, reroll: 0 },
    objective: { type: "defeat" }
  },
  {
    id: 4,
    name: "Brute Force",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 14,
    maxRounds: 6,
    cap: 2,
    enemyBoard: [{ defId: "brute", level: 1, x: 3, y: 1 }],
    waves: [],
    ai: { buy: 0.3, reroll: 0 },
    objective: { type: "defeat" }
  },
  {
    id: 5,
    name: "Ranger Post",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 14,
    maxRounds: 6,
    cap: 3,
    enemyBoard: [{ defId: "archer", level: 1, x: 3, y: 1 }, { defId: "slinger", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.3, reroll: 0 },
    objective: { type: "defeat" }
  },
  {
    id: 6,
    name: "Goblin Pair",
    startElixir: 3,
    playerHp: 30,
    enemyHp: 16,
    maxRounds: 6,
    cap: 3,
    enemyBoard: [{ defId: "slinger", level: 1, x: 2, y: 1 }, { defId: "brute", level: 1, x: 4, y: 1 }],
    waves: [],
    ai: { buy: 0.3, reroll: 0 },
    objective: { type: "defeat" }
  },
  {
    id: 7,
    name: "Beast Den",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 16,
    maxRounds: 7,
    cap: 3,
    enemyBoard: [{ defId: "wolf", level: 1, x: 2, y: 1 }, { defId: "archer", level: 1, x: 4, y: 1 }],
    waves: [],
    ai: { buy: 0.35, reroll: 0 },
    objective: { type: "defeat" }
  },
  {
    id: 8,
    name: "First Wave",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 18,
    maxRounds: 7,
    cap: 3,
    enemyBoard: [{ defId: "slinger", level: 1, x: 3, y: 1 }],
    waves: [{ round: 2, units: [{ defId: "slinger", level: 1, x: 2, y: 1 }] }],
    ai: { buy: 0.35, reroll: 0 },
    objective: { type: "defeat" },
    tip: "Enemies can get reinforcements."
  },
  {
    id: 9,
    name: "Knight Squire",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 18,
    maxRounds: 7,
    cap: 3,
    enemyBoard: [{ defId: "knight", level: 1, x: 3, y: 1 }, { defId: "slinger", level: 1, x: 1, y: 1 }],
    waves: [],
    ai: { buy: 0.35, reroll: 0 },
    objective: { type: "defeat" }
  },
  {
    id: 10,
    name: "Goblin Camp",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 20,
    maxRounds: 7,
    cap: 3,
    enemyBoard: [{ defId: "slinger", level: 1, x: 2, y: 1 }, { defId: "slinger", level: 1, x: 4, y: 1 }, { defId: "brute", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.4, reroll: 0.05 },
    objective: { type: "defeat" },
    tip: "Milestone: a small goblin camp."
  },
  {
    id: 11,
    name: "Arrow Rain",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 20,
    maxRounds: 7,
    cap: 3,
    enemyBoard: [{ defId: "archer", level: 1, x: 2, y: 1 }, { defId: "archer", level: 1, x: 4, y: 1 }],
    waves: [],
    ai: { buy: 0.4, reroll: 0.05 },
    objective: { type: "defeat" }
  },
  {
    id: 12,
    name: "Shield Wall",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 22,
    maxRounds: 7,
    cap: 3,
    enemyBoard: [{ defId: "knight", level: 1, x: 3, y: 1 }, { defId: "brute", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.4, reroll: 0.05 },
    objective: { type: "defeat" }
  },
  {
    id: 13,
    name: "Wolf Pack",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 22,
    maxRounds: 7,
    cap: 3,
    enemyBoard: [{ defId: "wolf", level: 1, x: 2, y: 1 }, { defId: "wolf", level: 1, x: 4, y: 1 }, { defId: "slinger", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.4, reroll: 0.05 },
    objective: { type: "defeat" }
  },
  {
    id: 14,
    name: "Mage Apprentice",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 22,
    maxRounds: 7,
    cap: 3,
    enemyBoard: [{ defId: "mage", level: 1, x: 3, y: 1 }, { defId: "slinger", level: 1, x: 1, y: 1 }],
    waves: [],
    ai: { buy: 0.45, reroll: 0.05 },
    objective: { type: "defeat" }
  },
  {
    id: 15,
    name: "Reinforced Post",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 24,
    maxRounds: 8,
    cap: 3,
    enemyBoard: [{ defId: "brute", level: 1, x: 3, y: 1 }, { defId: "archer", level: 1, x: 5, y: 1 }],
    waves: [{ round: 3, units: [{ defId: "slinger", level: 1, x: 1, y: 1 }] }],
    ai: { buy: 0.45, reroll: 0.05 },
    objective: { type: "defeat" }
  },
  {
    id: 16,
    name: "Thrower Line",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 24,
    maxRounds: 8,
    cap: 4,
    enemyBoard: [{ defId: "slinger", level: 1, x: 1, y: 1 }, { defId: "archer", level: 1, x: 3, y: 1 }, { defId: "slinger", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.45, reroll: 0.05 },
    objective: { type: "defeat" }
  },
  {
    id: 17,
    name: "Beast & Blade",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 24,
    maxRounds: 8,
    cap: 4,
    enemyBoard: [{ defId: "wolf", level: 1, x: 2, y: 1 }, { defId: "knight", level: 1, x: 4, y: 1 }],
    waves: [],
    ai: { buy: 0.45, reroll: 0.1 },
    objective: { type: "defeat" }
  },
  {
    id: 18,
    name: "Goblin Trio",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 26,
    maxRounds: 8,
    cap: 4,
    enemyBoard: [{ defId: "slinger", level: 1, x: 1, y: 1 }, { defId: "slinger", level: 1, x: 3, y: 1 }, { defId: "brute", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.5, reroll: 0.1 },
    objective: { type: "defeat" }
  },
  {
    id: 19,
    name: "Night Raid",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 26,
    maxRounds: 8,
    cap: 4,
    enemyBoard: [{ defId: "wolf", level: 1, x: 2, y: 1 }, { defId: "wolf", level: 1, x: 4, y: 1 }],
    waves: [{ round: 2, units: [{ defId: "archer", level: 1, x: 3, y: 1 }] }],
    ai: { buy: 0.5, reroll: 0.1 },
    objective: { type: "defeat" }
  },
  {
    id: 20,
    name: "Militia Captain",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 28,
    maxRounds: 8,
    cap: 4,
    enemyBoard: [{ defId: "knight", level: 1, x: 3, y: 1 }, { defId: "archer", level: 1, x: 1, y: 1 }, { defId: "archer", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.5, reroll: 0.1 },
    objective: { type: "defeat" },
    tip: "Milestone: mixed traits."
  },
  {
    id: 21,
    name: "Spark Duo",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 28,
    maxRounds: 8,
    cap: 4,
    enemyBoard: [{ defId: "mage", level: 1, x: 2, y: 1 }, { defId: "mage", level: 1, x: 4, y: 1 }],
    waves: [],
    ai: { buy: 0.5, reroll: 0.1 },
    objective: { type: "defeat" }
  },
  {
    id: 22,
    name: "Armored Push",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 30,
    maxRounds: 8,
    cap: 4,
    enemyBoard: [{ defId: "knight", level: 1, x: 2, y: 1 }, { defId: "knight", level: 1, x: 4, y: 1 }, { defId: "slinger", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.5, reroll: 0.1 },
    objective: { type: "defeat" }
  },
  {
    id: 23,
    name: "Hunter Pack",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 30,
    maxRounds: 8,
    cap: 4,
    enemyBoard: [{ defId: "wolf", level: 1, x: 1, y: 1 }, { defId: "archer", level: 1, x: 3, y: 1 }, { defId: "wolf", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.55, reroll: 0.1 },
    objective: { type: "defeat" }
  },
  {
    id: 24,
    name: "Goblin Merge",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 30,
    maxRounds: 8,
    cap: 4,
    enemyBoard: [{ defId: "slinger", level: 2, x: 3, y: 1 }, { defId: "brute", level: 1, x: 1, y: 1 }],
    waves: [],
    ai: { buy: 0.55, reroll: 0.1 },
    objective: { type: "defeat" },
    tip: "Enemies can have merged units."
  },
  {
    id: 25,
    name: "Siege Apprentice",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 32,
    maxRounds: 8,
    cap: 4,
    enemyBoard: [{ defId: "bombard", level: 1, x: 3, y: 1 }, { defId: "brute", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.55, reroll: 0.1 },
    objective: { type: "defeat" }
  },
  {
    id: 26,
    name: "Shaman's Call",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 32,
    maxRounds: 9,
    cap: 4,
    enemyBoard: [{ defId: "shaman", level: 1, x: 3, y: 1 }, { defId: "slinger", level: 1, x: 1, y: 1 }],
    waves: [],
    ai: { buy: 0.55, reroll: 0.15 },
    objective: { type: "defeat" }
  },
  {
    id: 27,
    name: "Wave Tactics",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 32,
    maxRounds: 9,
    cap: 4,
    enemyBoard: [{ defId: "archer", level: 1, x: 2, y: 1 }, { defId: "knight", level: 1, x: 4, y: 1 }],
    waves: [{ round: 2, units: [{ defId: "wolf", level: 1, x: 3, y: 1 }] }, { round: 4, units: [{ defId: "slinger", level: 1, x: 5, y: 1 }] }],
    ai: { buy: 0.55, reroll: 0.15 },
    objective: { type: "defeat" }
  },
  {
    id: 28,
    name: "Beast Guard",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 34,
    maxRounds: 9,
    cap: 4,
    enemyBoard: [{ defId: "behemoth", level: 1, x: 3, y: 1 }],
    waves: [],
    ai: { buy: 0.6, reroll: 0.15 },
    objective: { type: "defeat" }
  },
  {
    id: 29,
    name: "Paladin Trial",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 34,
    maxRounds: 9,
    cap: 4,
    enemyBoard: [{ defId: "paladin", level: 1, x: 3, y: 1 }, { defId: "slinger", level: 1, x: 1, y: 1 }],
    waves: [],
    ai: { buy: 0.6, reroll: 0.15 },
    objective: { type: "defeat" }
  },
  {
    id: 30,
    name: "Frontline",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 36,
    maxRounds: 9,
    cap: 4,
    enemyBoard: [{ defId: "knight", level: 1, x: 2, y: 1 }, { defId: "brute", level: 1, x: 4, y: 1 }, { defId: "archer", level: 1, x: 3, y: 0 }],
    waves: [{ round: 3, units: [{ defId: "slinger", level: 1, x: 0, y: 1 }] }],
    ai: { buy: 0.6, reroll: 0.15 },
    objective: { type: "defeat" },
    tip: "Milestone: hold the frontline."
  },
  {
    id: 31,
    name: "Mage Tower",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 36,
    maxRounds: 9,
    cap: 4,
    enemyBoard: [{ defId: "mage", level: 1, x: 2, y: 1 }, { defId: "mage", level: 1, x: 4, y: 1 }, { defId: "knight", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.6, reroll: 0.15 },
    objective: { type: "defeat" }
  },
  {
    id: 32,
    name: "Bomb Squad",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 36,
    maxRounds: 9,
    cap: 4,
    enemyBoard: [{ defId: "bombard", level: 1, x: 2, y: 1 }, { defId: "bombard", level: 1, x: 4, y: 1 }],
    waves: [],
    ai: { buy: 0.6, reroll: 0.15 },
    objective: { type: "defeat" }
  },
  {
    id: 33,
    name: "Wild Hunt",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 38,
    maxRounds: 9,
    cap: 4,
    enemyBoard: [{ defId: "wolf", level: 1, x: 1, y: 1 }, { defId: "wolf", level: 1, x: 3, y: 1 }, { defId: "behemoth", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.65, reroll: 0.15 },
    objective: { type: "defeat" }
  },
  {
    id: 34,
    name: "Goblin Warband",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 38,
    maxRounds: 9,
    cap: 4,
    enemyBoard: [{ defId: "slinger", level: 2, x: 2, y: 1 }, { defId: "brute", level: 1, x: 4, y: 1 }, { defId: "shaman", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.65, reroll: 0.15 },
    objective: { type: "defeat" }
  },
  {
    id: 35,
    name: "Ranger Elite",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 38,
    maxRounds: 9,
    cap: 5,
    enemyBoard: [{ defId: "archer", level: 2, x: 3, y: 1 }, { defId: "knight", level: 1, x: 1, y: 1 }, { defId: "knight", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.65, reroll: 0.2 },
    objective: { type: "defeat" }
  },
  {
    id: 36,
    name: "Holy Line",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 40,
    maxRounds: 9,
    cap: 5,
    enemyBoard: [{ defId: "paladin", level: 1, x: 2, y: 1 }, { defId: "paladin", level: 1, x: 4, y: 1 }],
    waves: [],
    ai: { buy: 0.65, reroll: 0.2 },
    objective: { type: "defeat" }
  },
  {
    id: 37,
    name: "Ambush",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 40,
    maxRounds: 9,
    cap: 5,
    enemyBoard: [{ defId: "wolf", level: 1, x: 1, y: 1 }, { defId: "wolf", level: 1, x: 5, y: 1 }],
    waves: [{ round: 1, units: [{ defId: "brute", level: 1, x: 3, y: 1 }] }, { round: 3, units: [{ defId: "archer", level: 1, x: 2, y: 1 }] }],
    ai: { buy: 0.65, reroll: 0.2 },
    objective: { type: "defeat" }
  },
  {
    id: 38,
    name: "Arcane Guard",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 40,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "mage", level: 1, x: 2, y: 1 }, { defId: "knight", level: 1, x: 4, y: 1 }, { defId: "shaman", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.7, reroll: 0.2 },
    objective: { type: "defeat" }
  },
  {
    id: 39,
    name: "Beast Rampage",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 42,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "behemoth", level: 1, x: 3, y: 1 }, { defId: "wolf", level: 1, x: 1, y: 1 }, { defId: "wolf", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.7, reroll: 0.2 },
    objective: { type: "defeat" }
  },
  {
    id: 40,
    name: "Fortress Gate",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 42,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "knight", level: 2, x: 3, y: 1 }, { defId: "archer", level: 1, x: 1, y: 1 }, { defId: "bombard", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.7, reroll: 0.2 },
    objective: { type: "defeat" },
    tip: "Milestone: fortified enemy."
  },
  {
    id: 41,
    name: "Shaman Circle",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 42,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "shaman", level: 1, x: 2, y: 1 }, { defId: "shaman", level: 1, x: 4, y: 1 }, { defId: "slinger", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.7, reroll: 0.2 },
    objective: { type: "defeat" }
  },
  {
    id: 42,
    name: "Thrower Mastery",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 44,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "slinger", level: 2, x: 1, y: 1 }, { defId: "archer", level: 1, x: 3, y: 1 }, { defId: "bombard", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.7, reroll: 0.2 },
    objective: { type: "defeat" }
  },
  {
    id: 43,
    name: "Knight Order",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 44,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "knight", level: 1, x: 1, y: 1 }, { defId: "paladin", level: 1, x: 3, y: 1 }, { defId: "knight", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.7, reroll: 0.2 },
    objective: { type: "defeat" }
  },
  {
    id: 44,
    name: "Beast Stampede",
    startElixir: 5,
    playerHp: 28,
    enemyHp: 44,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "wolf", level: 2, x: 2, y: 1 }, { defId: "behemoth", level: 1, x: 4, y: 1 }],
    waves: [{ round: 3, units: [{ defId: "wolf", level: 1, x: 0, y: 1 }] }],
    ai: { buy: 0.72, reroll: 0.2 },
    objective: { type: "defeat" }
  },
  {
    id: 45,
    name: "Goblin Artillery",
    startElixir: 4,
    playerHp: 30,
    enemyHp: 46,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "brute", level: 2, x: 2, y: 1 }, { defId: "bombard", level: 1, x: 4, y: 1 }, { defId: "slinger", level: 1, x: 0, y: 0 }],
    waves: [],
    ai: { buy: 0.72, reroll: 0.25 },
    objective: { type: "defeat" }
  },
  {
    id: 46,
    name: "Twin Mages",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 46,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "mage", level: 2, x: 2, y: 1 }, { defId: "mage", level: 1, x: 4, y: 1 }, { defId: "knight", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.72, reroll: 0.25 },
    objective: { type: "defeat" }
  },
  {
    id: 47,
    name: "Siege Line",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 46,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "bombard", level: 1, x: 1, y: 1 }, { defId: "knight", level: 1, x: 3, y: 1 }, { defId: "bombard", level: 1, x: 5, y: 1 }, { defId: "archer", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.75, reroll: 0.25 },
    objective: { type: "defeat" }
  },
  {
    id: 48,
    name: "Night Howl",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 48,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "wolf", level: 1, x: 1, y: 1 }, { defId: "shaman", level: 1, x: 3, y: 1 }, { defId: "wolf", level: 1, x: 5, y: 1 }],
    waves: [{ round: 2, units: [{ defId: "wolf", level: 1, x: 2, y: 1 }] }, { round: 4, units: [{ defId: "behemoth", level: 1, x: 4, y: 0 }] }],
    ai: { buy: 0.75, reroll: 0.25 },
    objective: { type: "defeat" }
  },
  {
    id: 49,
    name: "Royal Guard",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 48,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "paladin", level: 1, x: 2, y: 1 }, { defId: "knight", level: 2, x: 4, y: 1 }, { defId: "mage", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.75, reroll: 0.25 },
    objective: { type: "defeat" }
  },
  {
    id: 50,
    name: "Halfway War",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 50,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "knight", level: 2, x: 2, y: 1 }, { defId: "bombard", level: 1, x: 4, y: 1 }, { defId: "shaman", level: 1, x: 3, y: 0 }, { defId: "wolf", level: 1, x: 0, y: 1 }],
    waves: [],
    ai: { buy: 0.75, reroll: 0.25 },
    objective: { type: "defeat" },
    tip: "Milestone: halfway. Enemies scale up from here."
  },
  {
    id: 51,
    name: "Goblin Generals",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 50,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "brute", level: 2, x: 2, y: 1 }, { defId: "shaman", level: 1, x: 4, y: 1 }, { defId: "slinger", level: 2, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.75, reroll: 0.25 },
    objective: { type: "defeat" }
  },
  {
    id: 52,
    name: "Beast Lords",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 52,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "behemoth", level: 1, x: 2, y: 1 }, { defId: "behemoth", level: 1, x: 4, y: 1 }, { defId: "archer", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.78, reroll: 0.25 },
    objective: { type: "defeat" }
  },
  {
    id: 53,
    name: "Arcane Storm",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 52,
    maxRounds: 10,
    cap: 5,
    enemyBoard: [{ defId: "mage", level: 2, x: 1, y: 1 }, { defId: "shaman", level: 1, x: 3, y: 1 }, { defId: "mage", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.78, reroll: 0.25 },
    objective: { type: "defeat" }
  },
  {
    id: 54,
    name: "Iron Phalanx",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 52,
    maxRounds: 10,
    cap: 6,
    enemyBoard: [{ defId: "knight", level: 2, x: 1, y: 1 }, { defId: "knight", level: 1, x: 3, y: 1 }, { defId: "paladin", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.78, reroll: 0.3 },
    objective: { type: "defeat" }
  },
  {
    id: 55,
    name: "Sniper Nest",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 54,
    maxRounds: 10,
    cap: 6,
    enemyBoard: [{ defId: "bombard", level: 2, x: 3, y: 1 }, { defId: "archer", level: 1, x: 1, y: 1 }, { defId: "archer", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.78, reroll: 0.3 },
    objective: { type: "defeat" }
  },
  {
    id: 56,
    name: "Raging Horde",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 54,
    maxRounds: 10,
    cap: 6,
    enemyBoard: [{ defId: "wolf", level: 2, x: 1, y: 1 }, { defId: "brute", level: 2, x: 3, y: 1 }, { defId: "wolf", level: 1, x: 5, y: 1 }],
    waves: [{ round: 3, units: [{ defId: "slinger", level: 1, x: 2, y: 0 }] }],
    ai: { buy: 0.8, reroll: 0.3 },
    objective: { type: "defeat" }
  },
  {
    id: 57,
    name: "Sacred Wall",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 54,
    maxRounds: 10,
    cap: 6,
    enemyBoard: [{ defId: "paladin", level: 2, x: 3, y: 1 }, { defId: "knight", level: 1, x: 1, y: 1 }, { defId: "mage", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.8, reroll: 0.3 },
    objective: { type: "defeat" }
  },
  {
    id: 58,
    name: "Deep Strike",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 56,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "wolf", level: 2, x: 2, y: 1 }, { defId: "behemoth", level: 1, x: 4, y: 1 }],
    waves: [{ round: 2, units: [{ defId: "bombard", level: 1, x: 3, y: 0 }] }, { round: 4, units: [{ defId: "wolf", level: 1, x: 5, y: 1 }] }],
    ai: { buy: 0.8, reroll: 0.3 },
    objective: { type: "defeat" }
  },
  {
    id: 59,
    name: "War Council",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 56,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "shaman", level: 2, x: 2, y: 1 }, { defId: "paladin", level: 1, x: 4, y: 1 }, { defId: "brute", level: 1, x: 0, y: 1 }, { defId: "archer", level: 1, x: 6, y: 1 }],
    waves: [],
    ai: { buy: 0.8, reroll: 0.3 },
    objective: { type: "defeat" }
  },
  {
    id: 60,
    name: "The Bulwark",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 58,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "knight", level: 2, x: 2, y: 1 }, { defId: "knight", level: 2, x: 4, y: 1 }, { defId: "bombard", level: 1, x: 3, y: 0 }, { defId: "slinger", level: 2, x: 5, y: 0 }],
    waves: [],
    ai: { buy: 0.8, reroll: 0.3 },
    objective: { type: "defeat" },
    tip: "Milestone: heavy armor ahead."
  },
  {
    id: 61,
    name: "Wildfire",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 58,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "mage", level: 2, x: 2, y: 1 }, { defId: "bombard", level: 2, x: 4, y: 1 }, { defId: "slinger", level: 1, x: 0, y: 1 }],
    waves: [],
    ai: { buy: 0.82, reroll: 0.3 },
    objective: { type: "defeat" }
  },
  {
    id: 62,
    name: "Beastmaster",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 58,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "behemoth", level: 2, x: 3, y: 1 }, { defId: "wolf", level: 2, x: 1, y: 1 }, { defId: "wolf", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.82, reroll: 0.3 },
    objective: { type: "defeat" }
  },
  {
    id: 63,
    name: "Goblin Siege",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 60,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "brute", level: 2, x: 1, y: 1 }, { defId: "shaman", level: 2, x: 3, y: 1 }, { defId: "bombard", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.82, reroll: 0.3 },
    objective: { type: "defeat" }
  },
  {
    id: 64,
    name: "Sky Hunters",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 60,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "archer", level: 2, x: 1, y: 1 }, { defId: "archer", level: 2, x: 3, y: 1 }, { defId: "bombard", level: 2, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.82, reroll: 0.35 },
    objective: { type: "defeat" }
  },
  {
    id: 65,
    name: "Paladin King",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 60,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "paladin", level: 2, x: 2, y: 1 }, { defId: "paladin", level: 1, x: 4, y: 1 }, { defId: "knight", level: 2, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.85, reroll: 0.35 },
    objective: { type: "defeat" }
  },
  {
    id: 66,
    name: "Relentless Waves",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 62,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "knight", level: 2, x: 3, y: 1 }, { defId: "archer", level: 2, x: 1, y: 1 }],
    waves: [{ round: 2, units: [{ defId: "wolf", level: 2, x: 5, y: 1 }] }, { round: 4, units: [{ defId: "mage", level: 1, x: 3, y: 0 }] }, { round: 6, units: [{ defId: "brute", level: 1, x: 2, y: 1 }] }],
    ai: { buy: 0.85, reroll: 0.35 },
    objective: { type: "defeat" }
  },
  {
    id: 67,
    name: "Doom March",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 62,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "behemoth", level: 2, x: 2, y: 1 }, { defId: "knight", level: 2, x: 4, y: 1 }, { defId: "shaman", level: 1, x: 3, y: 0 }, { defId: "slinger", level: 2, x: 0, y: 1 }],
    waves: [],
    ai: { buy: 0.85, reroll: 0.35 },
    objective: { type: "defeat" }
  },
  {
    id: 68,
    name: "Thunder Choir",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 62,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "shaman", level: 2, x: 2, y: 1 }, { defId: "mage", level: 2, x: 4, y: 1 }, { defId: "paladin", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.85, reroll: 0.35 },
    objective: { type: "defeat" }
  },
  {
    id: 69,
    name: "Feral Legion",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 64,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "wolf", level: 2, x: 0, y: 1 }, { defId: "wolf", level: 2, x: 2, y: 1 }, { defId: "behemoth", level: 2, x: 4, y: 1 }, { defId: "archer", level: 1, x: 6, y: 0 }],
    waves: [],
    ai: { buy: 0.88, reroll: 0.35 },
    objective: { type: "defeat" }
  },
  {
    id: 70,
    name: "Warlord's Camp",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 64,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "brute", level: 2, x: 1, y: 1 }, { defId: "shaman", level: 2, x: 3, y: 1 }, { defId: "knight", level: 2, x: 5, y: 1 }, { defId: "bombard", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.88, reroll: 0.35 },
    objective: { type: "defeat" },
    tip: "Milestone: warlord's camp."
  },
  {
    id: 71,
    name: "Twin Behemoths",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 64,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "behemoth", level: 2, x: 2, y: 1 }, { defId: "behemoth", level: 2, x: 4, y: 1 }, { defId: "wolf", level: 2, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.88, reroll: 0.35 },
    objective: { type: "defeat" }
  },
  {
    id: 72,
    name: "Arcane Battery",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 66,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "mage", level: 2, x: 1, y: 1 }, { defId: "mage", level: 2, x: 3, y: 1 }, { defId: "bombard", level: 2, x: 5, y: 1 }, { defId: "knight", level: 1, x: 2, y: 0 }],
    waves: [],
    ai: { buy: 0.88, reroll: 0.4 },
    objective: { type: "defeat" }
  },
  {
    id: 73,
    name: "Knightfall",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 66,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "knight", level: 3, x: 3, y: 1 }, { defId: "paladin", level: 1, x: 1, y: 1 }, { defId: "paladin", level: 1, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.9, reroll: 0.4 },
    objective: { type: "defeat" }
  },
  {
    id: 74,
    name: "Goblin Overlord",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 66,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "shaman", level: 2, x: 2, y: 1 }, { defId: "brute", level: 2, x: 4, y: 1 }, { defId: "slinger", level: 2, x: 0, y: 1 }, { defId: "bombard", level: 1, x: 6, y: 0 }],
    waves: [{ round: 3, units: [{ defId: "brute", level: 2, x: 3, y: 1 }] }],
    ai: { buy: 0.9, reroll: 0.4 },
    objective: { type: "defeat" }
  },
  {
    id: 75,
    name: "Storm Barrage",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 68,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "bombard", level: 2, x: 1, y: 1 }, { defId: "bombard", level: 2, x: 5, y: 1 }, { defId: "mage", level: 2, x: 3, y: 1 }, { defId: "knight", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.9, reroll: 0.4 },
    objective: { type: "defeat" }
  },
  {
    id: 76,
    name: "Sacred Legion",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 68,
    maxRounds: 11,
    cap: 6,
    enemyBoard: [{ defId: "paladin", level: 2, x: 1, y: 1 }, { defId: "paladin", level: 2, x: 5, y: 1 }, { defId: "knight", level: 2, x: 3, y: 1 }, { defId: "mage", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.9, reroll: 0.4 },
    objective: { type: "defeat" }
  },
  {
    id: 77,
    name: "Pack Alpha",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 68,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "behemoth", level: 2, x: 3, y: 1 }, { defId: "wolf", level: 2, x: 1, y: 1 }, { defId: "wolf", level: 2, x: 5, y: 1 }],
    waves: [{ round: 2, units: [{ defId: "archer", level: 2, x: 2, y: 0 }] }, { round: 5, units: [{ defId: "behemoth", level: 1, x: 4, y: 0 }] }],
    ai: { buy: 0.9, reroll: 0.4 },
    objective: { type: "defeat" }
  },
  {
    id: 78,
    name: "Siege Master",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 70,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "bombard", level: 2, x: 2, y: 1 }, { defId: "bombard", level: 2, x: 4, y: 1 }, { defId: "knight", level: 2, x: 3, y: 0 }, { defId: "shaman", level: 1, x: 0, y: 1 }],
    waves: [],
    ai: { buy: 0.92, reroll: 0.4 },
    objective: { type: "defeat" }
  },
  {
    id: 79,
    name: "Blood Moon",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 70,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "wolf", level: 3, x: 2, y: 1 }, { defId: "shaman", level: 2, x: 4, y: 1 }, { defId: "brute", level: 2, x: 0, y: 1 }],
    waves: [{ round: 3, units: [{ defId: "wolf", level: 2, x: 5, y: 1 }] }],
    ai: { buy: 0.92, reroll: 0.4 },
    objective: { type: "defeat" }
  },
  {
    id: 80,
    name: "Grand Army",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 72,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "knight", level: 2, x: 1, y: 1 }, { defId: "paladin", level: 2, x: 3, y: 1 }, { defId: "bombard", level: 2, x: 5, y: 1 }, { defId: "mage", level: 1, x: 2, y: 0 }, { defId: "slinger", level: 2, x: 4, y: 0 }],
    waves: [],
    ai: { buy: 0.92, reroll: 0.4 },
    objective: { type: "defeat" },
    tip: "Milestone: a full grand army."
  },
  {
    id: 81,
    name: "Doom Forge",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 72,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "brute", level: 3, x: 2, y: 1 }, { defId: "shaman", level: 2, x: 4, y: 1 }, { defId: "bombard", level: 2, x: 3, y: 0 }, { defId: "slinger", level: 2, x: 0, y: 1 }],
    waves: [],
    ai: { buy: 0.92, reroll: 0.45 },
    objective: { type: "defeat" }
  },
  {
    id: 82,
    name: "Crystal Guard",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 72,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "paladin", level: 2, x: 2, y: 1 }, { defId: "mage", level: 2, x: 4, y: 1 }, { defId: "paladin", level: 2, x: 3, y: 0 }, { defId: "knight", level: 2, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.92, reroll: 0.45 },
    objective: { type: "defeat" }
  },
  {
    id: 83,
    name: "Apex Predators",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 74,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "behemoth", level: 3, x: 3, y: 1 }, { defId: "wolf", level: 2, x: 1, y: 1 }, { defId: "wolf", level: 2, x: 5, y: 1 }, { defId: "archer", level: 2, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.94, reroll: 0.45 },
    objective: { type: "defeat" }
  },
  {
    id: 84,
    name: "Arcane Dominion",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 74,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "mage", level: 3, x: 3, y: 1 }, { defId: "shaman", level: 2, x: 1, y: 1 }, { defId: "paladin", level: 2, x: 5, y: 1 }, { defId: "archer", level: 2, x: 2, y: 0 }],
    waves: [],
    ai: { buy: 0.94, reroll: 0.45 },
    objective: { type: "defeat" }
  },
  {
    id: 85,
    name: "Iron Tempest",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 74,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "knight", level: 2, x: 1, y: 1 }, { defId: "knight", level: 2, x: 3, y: 1 }, { defId: "bombard", level: 2, x: 5, y: 1 }],
    waves: [{ round: 2, units: [{ defId: "paladin", level: 2, x: 2, y: 0 }] }, { round: 4, units: [{ defId: "bombard", level: 2, x: 4, y: 0 }] }],
    ai: { buy: 0.94, reroll: 0.45 },
    objective: { type: "defeat" }
  },
  {
    id: 86,
    name: "Warlord's Fury",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 76,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "brute", level: 2, x: 0, y: 1 }, { defId: "shaman", level: 3, x: 3, y: 1 }, { defId: "brute", level: 2, x: 6, y: 1 }, { defId: "bombard", level: 2, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.95, reroll: 0.45 },
    objective: { type: "defeat" }
  },
  {
    id: 87,
    name: "Endless Hunt",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 76,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "wolf", level: 2, x: 0, y: 1 }, { defId: "behemoth", level: 2, x: 2, y: 1 }, { defId: "behemoth", level: 2, x: 4, y: 1 }, { defId: "wolf", level: 2, x: 6, y: 1 }],
    waves: [{ round: 3, units: [{ defId: "shaman", level: 2, x: 3, y: 0 }] }],
    ai: { buy: 0.95, reroll: 0.45 },
    objective: { type: "defeat" }
  },
  {
    id: 88,
    name: "Royal Cataclysm",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 76,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "paladin", level: 3, x: 3, y: 1 }, { defId: "knight", level: 2, x: 1, y: 1 }, { defId: "mage", level: 2, x: 5, y: 1 }, { defId: "bombard", level: 1, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.95, reroll: 0.5 },
    objective: { type: "defeat" }
  },
  {
    id: 89,
    name: "Siege of Doom",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 78,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "bombard", level: 3, x: 3, y: 1 }, { defId: "knight", level: 2, x: 1, y: 1 }, { defId: "knight", level: 2, x: 5, y: 1 }, { defId: "shaman", level: 2, x: 2, y: 0 }],
    waves: [{ round: 4, units: [{ defId: "behemoth", level: 2, x: 4, y: 0 }] }],
    ai: { buy: 0.95, reroll: 0.5 },
    objective: { type: "defeat" }
  },
  {
    id: 90,
    name: "The Last Banner",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 78,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "paladin", level: 2, x: 1, y: 1 }, { defId: "knight", level: 3, x: 3, y: 1 }, { defId: "paladin", level: 2, x: 5, y: 1 }, { defId: "mage", level: 2, x: 2, y: 0 }, { defId: "archer", level: 2, x: 4, y: 0 }],
    waves: [],
    ai: { buy: 0.96, reroll: 0.5 },
    objective: { type: "defeat" },
    tip: "Milestone: the final banner."
  },
  {
    id: 91,
    name: "Nightmare Pack",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 80,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "behemoth", level: 3, x: 2, y: 1 }, { defId: "wolf", level: 2, x: 0, y: 1 }, { defId: "wolf", level: 2, x: 4, y: 1 }, { defId: "shaman", level: 2, x: 6, y: 0 }],
    waves: [{ round: 3, units: [{ defId: "wolf", level: 2, x: 3, y: 1 }] }],
    ai: { buy: 0.96, reroll: 0.5 },
    objective: { type: "defeat" }
  },
  {
    id: 92,
    name: "Arcane Emperor",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 80,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "mage", level: 3, x: 2, y: 1 }, { defId: "shaman", level: 3, x: 4, y: 1 }, { defId: "paladin", level: 2, x: 0, y: 1 }, { defId: "bombard", level: 2, x: 6, y: 0 }],
    waves: [],
    ai: { buy: 0.96, reroll: 0.5 },
    objective: { type: "defeat" }
  },
  {
    id: 93,
    name: "Unbreakable",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 82,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "knight", level: 3, x: 1, y: 1 }, { defId: "paladin", level: 3, x: 3, y: 1 }, { defId: "knight", level: 3, x: 5, y: 1 }],
    waves: [],
    ai: { buy: 0.96, reroll: 0.5 },
    objective: { type: "defeat" }
  },
  {
    id: 94,
    name: "Goblin Apocalypse",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 82,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "shaman", level: 3, x: 3, y: 1 }, { defId: "brute", level: 3, x: 1, y: 1 }, { defId: "brute", level: 2, x: 5, y: 1 }, { defId: "bombard", level: 2, x: 2, y: 0 }],
    waves: [{ round: 2, units: [{ defId: "slinger", level: 2, x: 0, y: 1 }] }, { round: 5, units: [{ defId: "shaman", level: 2, x: 4, y: 0 }] }],
    ai: { buy: 0.97, reroll: 0.5 },
    objective: { type: "defeat" }
  },
  {
    id: 95,
    name: "Storm Sovereign",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 84,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "bombard", level: 3, x: 2, y: 1 }, { defId: "mage", level: 3, x: 4, y: 1 }, { defId: "knight", level: 2, x: 0, y: 1 }, { defId: "paladin", level: 2, x: 6, y: 0 }],
    waves: [],
    ai: { buy: 0.97, reroll: 0.5 },
    objective: { type: "defeat" }
  },
  {
    id: 96,
    name: "Beast Titan",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 84,
    maxRounds: 12,
    cap: 6,
    enemyBoard: [{ defId: "behemoth", level: 3, x: 3, y: 1 }, { defId: "behemoth", level: 2, x: 1, y: 1 }, { defId: "wolf", level: 3, x: 5, y: 1 }, { defId: "shaman", level: 2, x: 3, y: 0 }],
    waves: [],
    ai: { buy: 0.97, reroll: 0.5 },
    objective: { type: "defeat" }
  },
  {
    id: 97,
    name: "The Grand Siege",
    startElixir: 4,
    playerHp: 28,
    enemyHp: 86,
    maxRounds: 13,
    cap: 6,
    enemyBoard: [{ defId: "knight", level: 3, x: 1, y: 1 }, { defId: "bombard", level: 3, x: 3, y: 1 }, { defId: "paladin", level: 2, x: 5, y: 1 }, { defId: "mage", level: 2, x: 2, y: 0 }],
    waves: [{ round: 3, units: [{ defId: "brute", level: 2, x: 0, y: 1 }] }, { round: 6, units: [{ defId: "bombard", level: 2, x: 4, y: 0 }] }],
    ai: { buy: 0.98, reroll: 0.55 },
    objective: { type: "defeat" }
  },
  {
    id: 98,
    name: "Dark Council",
    startElixir: 5,
    playerHp: 30,
    enemyHp: 88,
    maxRounds: 13,
    cap: 6,
    enemyBoard: [{ defId: "shaman", level: 3, x: 2, y: 1 }, { defId: "mage", level: 3, x: 4, y: 1 }, { defId: "paladin", level: 3, x: 0, y: 1 }, { defId: "behemoth", level: 2, x: 6, y: 0 }],
    waves: [],
    ai: { buy: 0.98, reroll: 0.55 },
    objective: { type: "defeat" }
  },
  {
    id: 99,
    name: "World Breaker",
    startElixir: 4,
    playerHp: 26,
    enemyHp: 90,
    maxRounds: 13,
    cap: 6,
    enemyBoard: [{ defId: "behemoth", level: 3, x: 1, y: 1 }, { defId: "paladin", level: 3, x: 3, y: 1 }, { defId: "shaman", level: 3, x: 5, y: 1 }, { defId: "bombard", level: 2, x: 2, y: 0 }, { defId: "wolf", level: 2, x: 4, y: 0 }],
    waves: [{ round: 4, units: [{ defId: "knight", level: 3, x: 3, y: 1 }] }],
    ai: { buy: 0.98, reroll: 0.55 },
    objective: { type: "defeat" }
  },
  {
    id: 100,
    name: "Crown of Tactics",
    startElixir: 4,
    playerHp: 26,
    enemyHp: 95,
    maxRounds: 14,
    cap: 6,
    enemyBoard: [{ defId: "knight", level: 3, x: 0, y: 1 }, { defId: "paladin", level: 3, x: 2, y: 1 }, { defId: "shaman", level: 3, x: 4, y: 1 }, { defId: "behemoth", level: 3, x: 6, y: 1 }, { defId: "bombard", level: 2, x: 3, y: 0 }],
    waves: [{ round: 3, units: [{ defId: "mage", level: 3, x: 1, y: 0 }] }, { round: 6, units: [{ defId: "wolf", level: 3, x: 5, y: 0 }] }],
    ai: { buy: 1, reroll: 0.6 },
    objective: { type: "defeat" },
    tip: "Final stage. Beat this to unlock Endless mode."
  }
];
// LEVELS_COUNT=100


function seededRand(seed) {
  let t = (seed >>> 0) || 1;
  return function() {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

function generateEndlessLevel(n) {
  const rng = seededRand(n * 2654435761);
  const tier = n - LEVEL_TOTAL; // 1+
  const names = ["Endless Skirmish", "Endless Raid", "Endless Siege", "Endless Onslaught", "Endless Warfront", "Endless Gauntlet"];
  const name = pick(rng, names) + " " + tier;
  const enemyCount = Math.min(6, 3 + Math.floor(tier / 8));
  const waveCount = Math.min(3, Math.floor(tier / 10));
  const pool = ["slinger","brute","archer","knight","wolf","mage","shaman","paladin","behemoth","bombard"];
  const board = [];
  const used = new Set();
  for (let i = 0; i < enemyCount; i++) {
    let x = Math.floor(rng() * 7);
    let y = Math.floor(rng() * 2);
    let guard = 0;
    while (used.has(x+","+y) && guard++ < 20) { x = Math.floor(rng() * 7); y = Math.floor(rng() * 2); }
    used.add(x+","+y);
    const defId = pool[Math.floor(rng() * pool.length)];
    const level = 1 + Math.floor(rng() * Math.min(3, 1 + tier / 20));
    board.push({ defId, level: Math.min(3, Math.max(1, level)), x, y });
  }
  const waves = [];
  for (let w = 0; w < waveCount; w++) {
    const round = 2 + w * 2 + Math.floor(rng() * 2);
    const units = [];
    const wu = 1 + Math.floor(rng() * 2);
    for (let i = 0; i < wu; i++) {
      units.push({ defId: pool[Math.floor(rng() * pool.length)], level: Math.min(3, 1 + Math.floor(rng() * (1 + tier / 25))), x: Math.floor(rng() * 7), y: Math.floor(rng() * 2) });
    }
    waves.push({ round, units });
  }
  const enemyHp = Math.min(140, 60 + Math.floor(tier * 1.8));
  const maxRounds = Math.min(16, 10 + Math.floor(tier / 15));
  const playerHp = Math.max(18, 30 - Math.floor(tier / 20));
  const startElixir = Math.max(3, 5 - Math.floor(tier / 30));
  const buy = Math.min(1, 0.7 + tier * 0.005);
  const reroll = Math.min(0.8, 0.25 + tier * 0.005);
  return { id: n, name, startElixir, playerHp, enemyHp, maxRounds, cap: 6, enemyBoard: board, waves, ai: { buy, reroll }, objective: { type: "defeat" }, endless: true };
}

function getLevelDef(n) {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  if (num <= LEVEL_TOTAL) return LEVELS[num - 1];
  return generateEndlessLevel(num);
}

function loadCampaign() {
  try {
    const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
    if (raw && raw.version === 1) {
      return {
        version: 1,
        maxUnlocked: clamp(Number(raw.maxUnlocked) || 1, 1, 9999),
        lastLevel: clamp(Number(raw.lastLevel) || 1, 1, 9999),
        cleared: Math.max(0, Number(raw.cleared) || 0),
      };
    }
  } catch (_) {}
  try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (_) {}
  return { version: 1, maxUnlocked: 1, lastLevel: 1, cleared: 0 };
}

function saveCampaign(prog) {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(prog)); } catch (_) {}
  try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (_) {}
}

const UNITS = [
  { id: "slinger", name: "Slinger", cost: 1, hp: 120, dmg: 18, atk: 0.9, range: 3, move: 1.2, traits: ["goblin", "thrower"] },
  { id: "brute", name: "Brute", cost: 2, hp: 220, dmg: 24, atk: 0.8, range: 1, move: 1.1, traits: ["goblin", "knight"] },
  { id: "archer", name: "Ranger", cost: 2, hp: 150, dmg: 22, atk: 1.0, range: 4, move: 1.2, traits: ["thrower", "beast"] },
  { id: "knight", name: "Guard", cost: 3, hp: 300, dmg: 28, atk: 0.75, range: 1, move: 1.0, traits: ["knight"] },
  { id: "mage", name: "Spark Mage", cost: 3, hp: 170, dmg: 34, atk: 0.9, range: 3, move: 1.1, traits: ["mage", "thrower"] },
  { id: "wolf", name: "War Wolf", cost: 2, hp: 190, dmg: 26, atk: 1.1, range: 1, move: 1.6, traits: ["beast"] },
  { id: "shaman", name: "Shaman", cost: 4, hp: 240, dmg: 38, atk: 0.85, range: 3, move: 1.0, traits: ["goblin", "mage"] },
  { id: "paladin", name: "Paladin", cost: 4, hp: 360, dmg: 32, atk: 0.7, range: 1, move: 0.95, traits: ["knight", "mage"] },
  { id: "behemoth", name: "Behemoth", cost: 5, hp: 480, dmg: 40, atk: 0.65, range: 1, move: 0.85, traits: ["beast", "knight"] },
  { id: "bombard", name: "Bombard", cost: 4, hp: 210, dmg: 44, atk: 0.7, range: 4, move: 0.9, traits: ["thrower"] },
];

const TRAITS = {
  goblin: { label: "Goblin", thresholds: [{ n: 2, atkSpd: 0.2 }, { n: 4, atkSpd: 0.5 }] },
  thrower: { label: "Thrower", thresholds: [{ n: 2, range: 1 }, { n: 4, range: 2, dmg: 0.15 }] },
  knight: { label: "Knight", thresholds: [{ n: 2, armor: 0.2 }, { n: 4, armor: 0.45 }] },
  beast: { label: "Beast", thresholds: [{ n: 2, hp: 0.15 }, { n: 4, hp: 0.35, dmg: 0.1 }] },
  mage: { label: "Mage", thresholds: [{ n: 2, dmg: 0.2 }, { n: 4, dmg: 0.45 }] },
};

const GAME_CSS = `
.game-app.ct{color:var(--gui-ink)}
.game-app.ct [data-board].ct-board{position:relative;display:flex;flex-direction:column;gap:10px;padding:64px 12px 12px;min-height:clamp(360px,62vh,720px);overflow:hidden}
.game-app.ct [data-board].ct-board:has(.gui-ov:not([hidden])){min-height:min(72dvh,720px)}
.ct-layout{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(280px,.9fr);gap:10px;min-height:0;flex:1}
.ct-arena,.ct-side{min-height:0;border:1px solid var(--gui-line);border-radius:12px;background:color-mix(in srgb,var(--gui-surface-soft) 88%,transparent)}
.ct-arena{display:flex;flex-direction:column;padding:10px;gap:8px}
.ct-arena-head,.ct-shop-head,.ct-trait-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font:700 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--gui-muted)}
.ct-arena-head b,.ct-shop-head b,.ct-trait-head b{color:var(--gui-ink);font-size:12px}
.ct-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;flex:1;min-height:220px}
.ct-cell{position:relative;min-height:52px;border:1px dashed color-mix(in srgb,var(--gui-line) 88%,transparent);border-radius:10px;background:color-mix(in srgb,var(--gui-surface) 72%,transparent);padding:4px;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:border-color .15s,background .15s}
.ct-cell:hover{border-color:var(--gui-accent)}
.ct-cell.enemy{background:color-mix(in srgb,#ef4444 8%,var(--gui-surface) 92%)}
.ct-cell.player{background:color-mix(in srgb,#22c55e 7%,var(--gui-surface) 93%)}
.ct-cell.sel{border-color:var(--gui-accent);box-shadow:inset 0 0 0 1px var(--gui-accent)}
.ct-cell .ct-empty{font:600 10px/1 ui-monospace,monospace;color:var(--gui-muted);opacity:.65}
.ct-unit{width:100%;min-height:42px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface);padding:4px 5px;display:flex;flex-direction:column;gap:2px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.ct-unit.enemy{background:color-mix(in srgb,#fee2e2 35%,var(--gui-surface))}
:root[data-theme="dark"] .ct-unit.enemy{background:color-mix(in srgb,#7f1d1d 30%,var(--gui-surface))}
.ct-unit .n{font:700 11px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ct-unit .m{font:600 10px/1 ui-monospace,monospace;color:var(--gui-muted);display:flex;justify-content:space-between;gap:4px}
.ct-stars{color:#ca8a04}
.ct-bench{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.ct-bench .ct-cell{min-height:56px}
.ct-side{display:flex;flex-direction:column;padding:10px;gap:10px;overflow:auto}
.ct-players{display:grid;gap:6px}
.ct-player{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:8px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);font:600 12px/1.2 ui-sans-serif,system-ui,sans-serif}
.ct-player.me{border-color:var(--gui-accent);background:var(--gui-accent-soft)}
.ct-player.out{opacity:.55}
.ct-dot{width:10px;height:10px;border-radius:50%;background:var(--gui-muted)}
.ct-player .hp{font:700 11px/1 ui-monospace,monospace;color:var(--gui-ink)}
.ct-traits{display:grid;gap:6px}
.ct-trait{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 8px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);font:600 12px/1.2 ui-sans-serif,system-ui,sans-serif}
.ct-trait.on{border-color:color-mix(in srgb,var(--gui-accent) 55%,var(--gui-line));color:var(--gui-accent)}
.ct-trait small{font:700 11px/1 ui-monospace,monospace;color:var(--gui-muted)}
.ct-trait.on small{color:inherit}
.ct-shop{display:grid;gap:6px}
.ct-card{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;padding:8px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);cursor:pointer;text-align:left;font:inherit;color:inherit}
.ct-card:hover:not(:disabled){border-color:var(--gui-accent)}
.ct-card:disabled{opacity:.45;cursor:not-allowed}
.ct-card .name{font:700 13px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink)}
.ct-card .meta{font:600 11px/1.3 ui-monospace,monospace;color:var(--gui-muted)}
.ct-card .cost{font:700 12px/1 ui-monospace,monospace;color:var(--gui-ink);padding:4px 8px;border-radius:999px;background:var(--gui-surface-soft);border:1px solid var(--gui-line)}
.ct-actions{display:flex;flex-wrap:wrap;gap:6px}
.ct-log{min-height:54px;max-height:120px;overflow:auto;padding:8px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);font:600 11px/1.45 ui-monospace,monospace;color:var(--gui-muted)}
.ct-log p{margin:0}
.ct-log p+p{margin-top:4px}
.ct-sel{padding:8px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.ct-sel b{color:var(--gui-ink)}
@media (max-width:920px){.ct-layout{grid-template-columns:1fr}.ct-side{max-height:none}}
@media (max-width:640px){
  .game-app.ct [data-board].ct-board{padding:88px 8px 8px;min-height:clamp(320px,58vh,640px)}
  .ct-grid{gap:4px}.ct-cell{min-height:46px;padding:3px}.ct-unit{min-height:38px;padding:3px 4px}
  .ct-unit .n{font-size:10px}.ct-unit .m{font-size:9px}.ct-bench{gap:4px}
}
`;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function uid() { return Math.random().toString(36).slice(2, 10); }
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// campaign progress replaces old best-place save (v1).

function unitDef(id) { return UNITS.find((u) => u.id === id); }
function unitCapForRound(round) { return clamp(2 + Math.ceil(round / 2), 3, 6); }
function stars(level) { return level <= 1 ? "*" : level === 2 ? "**" : "***"; }

function makeUnit(defId, level = 1) {
  const def = unitDef(defId);
  return { uid: uid(), defId, level, hpMax: 0, hp: 0, def };
}
function hydrateUnit(u) {
  const def = unitDef(u.defId);
  u.def = def;
  const mult = 1 + (u.level - 1) * 0.8;
  u.hpMax = Math.round(def.hp * mult);
  u.hp = u.hpMax;
  return u;
}

function boardKey(x, y) { return `${x},${y}`; }

function createPlayer(id, name, isHuman) {
  return {
    id, name, isHuman,
    hp: START_HP,
    elixir: 3,
    streak: 0,
    board: [], // {x,y,unit}
    bench: [], // {slot,unit}
    shop: [],
    alive: true,
    place: 0,
    lastOpponent: null,
  };
}

function countBoardUnits(p) { return p.board.length; }
function allOwnedUnits(p) { return p.board.map((b) => b.unit).concat(p.bench.map((b) => b.unit)); }

function traitBonuses(p) {
  const counts = {};
  for (const b of p.board) {
    const def = unitDef(b.unit.defId);
    for (const t of def.traits) counts[t] = (counts[t] || 0) + 1;
  }
  // unique units by defId count once per trait? PRD says "unique units with same trait"; simpler: count units on board.
  const active = {};
  for (const [tid, tdef] of Object.entries(TRAITS)) {
    const n = counts[tid] || 0;
    let bonus = { atkSpd: 0, range: 0, dmg: 0, armor: 0, hp: 0 };
    let tier = 0;
    tdef.thresholds.forEach((th, i) => { if (n >= th.n) { bonus = { ...bonus, ...th }; tier = i + 1; } });
    active[tid] = { n, tier, bonus, label: tdef.label, thresholds: tdef.thresholds };
  }
  return active;
}

function effectiveStats(unit, bonuses) {
  const def = unitDef(unit.defId);
  const mult = 1 + (unit.level - 1) * 0.8;
  let hp = def.hp * mult;
  let dmg = def.dmg * mult;
  let range = def.range;
  let atkSpd = def.atk;
  let armor = 0;
  for (const t of def.traits) {
    const b = bonuses[t]?.bonus;
    if (!b) continue;
    if (b.hp) hp *= 1 + b.hp;
    if (b.dmg) dmg *= 1 + b.dmg;
    if (b.range) range += b.range;
    if (b.atkSpd) atkSpd *= 1 + b.atkSpd;
    if (b.armor) armor += b.armor;
  }
  return { hp: Math.round(hp), dmg: Math.round(dmg), range, atkSpd, armor, move: def.move, name: def.name, cost: def.cost, traits: def.traits };
}

function makeShop() {
  const picks = [];
  for (let i = 0; i < SHOP_SIZE; i++) picks.push(UNITS[Math.floor(Math.random() * UNITS.length)].id);
  return picks;
}

function addLog(state, msg) {
  state.log.unshift(msg);
  state.log = state.log.slice(0, 30);
}

function placementLabel(place) {
  if (!place) return "-";
  if (place === 1) return "1st";
  if (place === 2) return "2nd";
  if (place === 3) return "3rd";
  return `${place}th`;
}

export function mount(root, context = {}) {
  const { category = META.category, onExit = () => {} } = context;
  ensureGameStyle(META.id, GAME_CSS);

  const prog = loadCampaign();
  const state = {
    phase: "deploy", // deploy, battle, won, lost
    round: 1,
    timer: 25,
    players: [],
    selected: null,
    log: [],
    winner: null,
    paused: false,
    pendingBattle: null,
    botsDeployedRound: 0,
    animFrame: 0,
    lastTs: 0,
    levelNum: prog.lastLevel || 1,
    levelDef: null,
    prog,
  };

  const ui = createGameShell(root, {
    prefix: "ct",
    boardClass: "ct-board",
    category,
    hud: {
      keys: { turn: "turn", gold: "gold", score: "score", best: "best" },
      values: { turn: "L1 Deploy", gold: "0", score: String(START_HP), best: "1" },
    },
    info: [
      { key: "cap", label: "CAP", value: "0/2" },
      { key: "phase", label: "PHASE", value: "Deploy" },
    ],
    controls: [
      { label: "Reroll", icon: "refresh", attrs: { "data-act": "reroll" } },
      { label: "Sell", icon: "x", attrs: { "data-act": "sell" } },
      { label: "End Deploy", icon: "skipForward", attrs: { "data-act": "enddeploy" } },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const layout = mk("div", { class: "ct-layout" }, board);
        const arena = mk("div", { class: "ct-arena" }, layout);
        const head = mk("div", { class: "ct-arena-head" }, arena);
        mk("span", { text: "Arena" }, head);
        mk("b", { "data-el": "arenaStatus", text: "Deploy your units" }, head);
        const grid = mk("div", { class: "ct-grid", "data-el": "grid" }, arena);
        const benchWrap = mk("div", { style: "display:grid;gap:6px;" }, arena);
        const benchHead = mk("div", { class: "ct-shop-head" }, benchWrap);
        mk("span", { text: "Bench" }, benchHead);
        mk("b", { "data-el": "benchStatus", text: "0/5" }, benchHead);
        const bench = mk("div", { class: "ct-bench", "data-el": "bench" }, benchWrap);

        const side = mk("div", { class: "ct-side" }, layout);
        const pHead = mk("div", { class: "ct-trait-head" }, side);
        mk("span", { text: "Stage" }, pHead);
        mk("b", { "data-el": "aliveCount", text: "Lv 1" }, pHead);
        mk("div", { class: "ct-players", "data-el": "players" }, side);

        const tHead = mk("div", { class: "ct-trait-head" }, side);
        mk("span", { text: "Traits" }, tHead);
        mk("b", { text: "Active" }, tHead);
        mk("div", { class: "ct-traits", "data-el": "traits" }, side);

        const sHead = mk("div", { class: "ct-shop-head" }, side);
        mk("span", { text: "Shop" }, sHead);
        mk("b", { "data-el": "shopHint", text: "0 elixir" }, sHead);
        mk("div", { class: "ct-shop", "data-el": "shop" }, side);
        mk("div", { class: "ct-actions" }, side);
        mk("div", { class: "ct-sel", "data-el": "selInfo", text: "Select a unit or shop card." }, side);
        mk("div", { class: "ct-log", "data-el": "log" }, side);
        return { grid, bench };
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close",
        closeAction: "help-close",
        sections: [
          { title: "Goal", paragraphs: ["Clear 100 handcrafted stages. Each stage is a 1v1 auto-battler scenario against a scripted enemy setup. Level 101+ is Endless with generated stages."] },
          { title: "Deploy phase", items: [
            "Buy units from the 3-card shop using elixir.",
            "Click a shop card to buy it, then place/move by selecting and clicking a tile.",
            "Select a placed unit to sell it, or move it by selecting then clicking an empty tile.",
            "3 same unit at same level merge into next level (max 3).",
            "Press Reroll to refresh shop for 1 elixir. End Deploy to start battle early.",
          ] },
          { title: "Battle & win", items: [
            "Battles auto-resolve against the stage enemy.",
            "Units target nearest enemy. Ranged units attack from distance.",
            "Reduce enemy HP to 0 to clear the stage. If your HP hits 0 or rounds run out, you lose.",
            "Enemy waves may reinforce on later rounds.",
          ] },
          { title: "Traits", items: [
            "Goblin: 2/+20% attack speed, 4/+50%.",
            "Thrower: 2/+1 range, 4/+2 range and +15% damage.",
            "Knight: 2/+20% armor, 4/+45% armor.",
            "Beast: 2/+15% HP, 4/+35% HP and +10% damage.",
            "Mage: 2/+20% damage, 4/+45% damage.",
          ] },
        ],
        primary: "Got it",
        primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close",
        closeAction: "cheat-close",
        note: "Cheats are for testing only.",
        cardActions: [
          { key: "cheatact", value: "elixir", label: "+5 Elixir", hint: "RUN" },
          { key: "cheatact", value: "spawn", label: "Spawn Random Unit", hint: "RUN" },
          { key: "cheatact", value: "maxlevel", label: "Max Level Selected", hint: "RUN" },
          { key: "cheatact", value: "winbattle", label: "Damage Enemy", hint: "RUN" },
          { key: "cheatact", value: "unlock", label: "Unlock Next Level", hint: "RUN" },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume",
        primaryAction: "resume",
      },
      result: {
        title: "Stage Result",
        bodyAttrs: { "data-el": "resultBody" },
        primary: "Next Stage",
        primaryAction: "nextstage",
      },
    },
  });

  const resultOverlay = ui.overlay("result");
  if (resultOverlay) {
    const actions = resultOverlay.querySelector(".gui-actions");
    if (actions) {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "gui-btn alt";
      retry.dataset.act = "restart";
      retry.textContent = "Retry";
      actions.append(retry);
      const pick = document.createElement("button");
      pick.type = "button";
      pick.className = "gui-btn alt";
      pick.dataset.act = "prevstage";
      pick.textContent = "Prev";
      actions.prepend(pick);
    }
  }

  const els = {
    grid: ui.grid,
    bench: ui.bench,
    players: root.querySelector('[data-el="players"]'),
    traits: root.querySelector('[data-el="traits"]'),
    shop: root.querySelector('[data-el="shop"]'),
    log: root.querySelector('[data-el="log"]'),
    selInfo: root.querySelector('[data-el="selInfo"]'),
    arenaStatus: root.querySelector('[data-el="arenaStatus"]'),
    benchStatus: root.querySelector('[data-el="benchStatus"]'),
    aliveCount: root.querySelector('[data-el="aliveCount"]'),
    shopHint: root.querySelector('[data-el="shopHint"]'),
    resultBody: root.querySelector('[data-el="resultBody"]'),
  };

  function player() { return state.players[0]; }
  function enemy() { return state.players[1]; }
  function currentCap() { return state.levelDef ? state.levelDef.cap : unitCapForRound(state.round); }
  function levelLabel(n) {
    const num = n || state.levelNum;
    return num > LEVEL_TOTAL ? `Endless ${num - LEVEL_TOTAL}` : `Level ${num}`;
  }

  function syncHud() {
    const p = player();
    const phaseLabel = state.phase === "deploy" ? "Deploy" : state.phase === "battle" ? "Battle" : state.phase === "won" ? "Clear" : "Lost";
    ui.setChip("turn", `${levelLabel(state.levelNum)} R${state.round}`);
    ui.setChip("gold", String(p ? p.elixir : 0));
    ui.setChip("score", String(p ? Math.max(0, p.hp) : 0));
    ui.setChip("best", String(state.prog.maxUnlocked));
    ui.setChip("cap", `${p ? countBoardUnits(p) : 0}/${currentCap()}`);
    ui.setChip("phase", phaseLabel);
  }

  function selectedUnit() {
    const s = state.selected;
    if (!s) return null;
    const p = player();
    if (!p) return null;
    if (s.type === "board") return p.board.find((b) => b.unit.uid === s.uid)?.unit || null;
    if (s.type === "bench") return p.bench.find((b) => b.unit.uid === s.uid)?.unit || null;
    return null;
  }

  function renderSelInfo() {
    const s = state.selected;
    if (!s) { els.selInfo.textContent = "Select a unit or shop card."; return; }
    if (s.type === "shop") {
      const def = unitDef(player().shop[s.index]);
      if (!def) { els.selInfo.textContent = "Select a unit or shop card."; return; }
      els.selInfo.textContent = `${def.name} | Cost ${def.cost} | HP ${def.hp} DMG ${def.dmg} RNG ${def.range} | ${def.traits.map((t) => TRAITS[t].label).join(", ")}`;
      return;
    }
    const u = selectedUnit();
    if (!u) { els.selInfo.textContent = "Select a unit or shop card."; return; }
    const st = effectiveStats(u, traitBonuses(player()));
    els.selInfo.textContent = `${st.name} ${stars(u.level)} | HP ${st.hp} DMG ${st.dmg} RNG ${st.range} | ${st.traits.map((t) => TRAITS[t].label).join(", ")} | Sell ${sellValue(u)}`;
  }

  function renderPlayers() {
    els.players.replaceChildren();
    const p = player();
    const e = enemy();
    const rows = [
      { name: p ? p.name : "You", hp: p ? p.hp : 0, hpMax: state.levelDef ? state.levelDef.playerHp : 30, me: true, out: !p || p.hp <= 0 },
      { name: e ? e.name : "Enemy", hp: e ? e.hp : 0, hpMax: state.levelDef ? state.levelDef.enemyHp : 30, me: false, out: !e || e.hp <= 0 },
    ];
    for (const pl of rows) {
      const row = document.createElement("div");
      row.className = `ct-player${pl.me ? " me" : ""}${pl.out ? " out" : ""}`;
      const dot = document.createElement("span");
      dot.className = "ct-dot";
      dot.style.background = pl.me ? "#22c55e" : "#ef4444";
      const name = document.createElement("span");
      name.textContent = pl.name;
      const hp = document.createElement("span");
      hp.className = "hp";
      hp.textContent = `${Math.max(0, pl.hp)}/${pl.hpMax}`;
      row.append(dot, name, hp);
      els.players.append(row);
    }
    const ld = state.levelDef;
    els.aliveCount.textContent = `${levelLabel(state.levelNum)}${ld && ld.endless ? " (Endless)" : ""}`;
  }

  function renderTraits() {
    els.traits.replaceChildren();
    const p = player();
    if (!p) return;
    const bonuses = traitBonuses(p);
    for (const [tid, info] of Object.entries(bonuses)) {
      if (info.n <= 0) continue;
      const row = document.createElement("div");
      row.className = `ct-trait${info.tier > 0 ? " on" : ""}`;
      const name = document.createElement("span");
      name.textContent = info.label;
      const val = document.createElement("small");
      const next = info.thresholds.find((t) => info.n < t.n);
      val.textContent = next ? `${info.n}/${next.n}` : `${info.n} (max)`;
      row.append(name, val);
      els.traits.append(row);
    }
    if (!els.traits.children.length) {
      const empty = document.createElement("div");
      empty.className = "ct-sel";
      empty.textContent = "Place units to activate traits.";
      els.traits.append(empty);
    }
  }

  function makeUnitNode(unit, friendly) {
    const def = unitDef(unit.defId);
    const node = document.createElement("div");
    node.className = `ct-unit${friendly ? "" : " enemy"}`;
    const n = document.createElement("div");
    n.className = "n";
    n.textContent = def.name;
    const m = document.createElement("div");
    m.className = "m";
    const star = document.createElement("span");
    star.className = "ct-stars";
    star.textContent = stars(unit.level);
    const cost = document.createElement("span");
    cost.textContent = `${def.cost}g`;
    m.append(star, cost);
    node.append(n, m);
    return node;
  }

  function renderGrid() {
    els.grid.replaceChildren();
    const p = player();
    const selected = state.selected;
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 7; x++) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = `ct-cell ${y < 2 ? "enemy" : "player"}`;
        cell.dataset.x = String(x);
        cell.dataset.y = String(y);
        cell.dataset.act = "cell";
        const boardUnit = p ? p.board.find((b) => b.x === x && b.y === y) : null;
        if (boardUnit) {
          cell.append(makeUnitNode(boardUnit.unit, true));
          if (selected?.type === "board" && selected.uid === boardUnit.unit.uid) cell.classList.add("sel");
        } else {
          const ep = state.pendingBattle?.enemyPreview?.find((e) => e.x === x && e.y === y);
          if (ep) cell.append(makeUnitNode(ep.unit, false));
          else {
            const empty = document.createElement("span");
            empty.className = "ct-empty";
            empty.textContent = y < 2 ? "enemy" : "tile";
            cell.append(empty);
          }
        }
        els.grid.append(cell);
      }
    }
  }

  function renderBench() {
    els.bench.replaceChildren();
    const p = player();
    els.benchStatus.textContent = `${p ? p.bench.length : 0}/${BENCH_MAX}`;
    for (let i = 0; i < BENCH_MAX; i++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "ct-cell player";
      cell.dataset.act = "bench";
      cell.dataset.slot = String(i);
      const entry = p ? p.bench.find((b) => b.slot === i) : null;
      if (entry) {
        cell.append(makeUnitNode(entry.unit, true));
        if (state.selected?.type === "bench" && state.selected.uid === entry.unit.uid) cell.classList.add("sel");
      } else {
        const empty = document.createElement("span");
        empty.className = "ct-empty";
        empty.textContent = "bench";
        cell.append(empty);
      }
      els.bench.append(cell);
    }
  }

  function renderShop() {
    els.shop.replaceChildren();
    const p = player();
    for (let i = 0; i < SHOP_SIZE; i++) {
      const defId = p ? p.shop[i] : null;
      const def = unitDef(defId);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ct-card";
      btn.dataset.act = "shop";
      btn.dataset.index = String(i);
      btn.disabled = state.phase !== "deploy" || !def || !p || p.elixir < def.cost;
      const left = document.createElement("div");
      const name = document.createElement("div");
      name.className = "name";
      name.textContent = def ? def.name : "Sold";
      const meta = document.createElement("div");
      meta.className = "meta";
      meta.textContent = def ? `${def.traits.map((t) => TRAITS[t].label).join(", ")} | HP ${def.hp} DMG ${def.dmg}` : "";
      left.append(name, meta);
      const cost = document.createElement("span");
      cost.className = "cost";
      cost.textContent = def ? `${def.cost}` : "-";
      btn.append(left, cost);
      els.shop.append(btn);
    }
    els.shopHint.textContent = `${p ? p.elixir : 0} elixir`;
  }

  function renderLog() {
    els.log.replaceChildren();
    for (const msg of state.log.slice(0, 12)) {
      const p = document.createElement("p");
      p.textContent = msg;
      els.log.append(p);
    }
  }

  function renderAll() {
    syncHud();
    renderPlayers();
    renderTraits();
    renderGrid();
    renderBench();
    renderShop();
    renderSelInfo();
    renderLog();
    els.arenaStatus.textContent = state.phase === "deploy"
      ? `Deploy - ${Math.ceil(state.timer)}s`
      : state.phase === "battle" ? "Battle resolving" : (state.phase === "won" ? "Stage cleared" : state.phase === "lost" ? "Stage failed" : "Ready");
    ui.setButton("pause", { label: state.paused ? "Resume" : "Pause", icon: state.paused ? "play" : "pause" });
  }

  function sellValue(u) { return u.level === 1 ? unitDef(u.defId).cost : unitDef(u.defId).cost * (u.level === 2 ? 3 : 5); }
  function findMerge(p) {
    const groups = {};
    for (const u of allOwnedUnits(p)) {
      if (u.level >= 3) continue;
      const k = `${u.defId}:${u.level}`;
      (groups[k] ||= []).push(u);
    }
    for (const k of Object.keys(groups)) {
      if (groups[k].length >= 3) return groups[k].slice(0, 3);
    }
    return null;
  }
  function removeOwnedUnit(p, uidToRemove) {
    let idx = p.board.findIndex((b) => b.unit.uid === uidToRemove);
    if (idx >= 0) { p.board.splice(idx, 1); return true; }
    idx = p.bench.findIndex((b) => b.unit.uid === uidToRemove);
    if (idx >= 0) { p.bench.splice(idx, 1); return true; }
    return false;
  }
  function applyMerges(p) {
    let merged = true;
    while (merged) {
      merged = false;
      const trio = findMerge(p);
      if (!trio) break;
      const [a, b, c] = trio;
      const level = a.level + 1;
      const defId = a.defId;
      const boardPos = p.board.find((x) => x.unit.uid === a.uid || x.unit.uid === b.uid || x.unit.uid === c.uid);
      const benchPos = p.bench.find((x) => x.unit.uid === a.uid || x.unit.uid === b.uid || x.unit.uid === c.uid);
      removeOwnedUnit(p, a.uid); removeOwnedUnit(p, b.uid); removeOwnedUnit(p, c.uid);
      const nu = hydrateUnit(makeUnit(defId, level));
      if (boardPos) p.board.push({ x: boardPos.x, y: boardPos.y, unit: nu });
      else if (benchPos) p.bench.push({ slot: benchPos.slot, unit: nu });
      else p.bench.push({ slot: firstBenchSlot(p), unit: nu });
      if (p.isHuman) addLog(state, `Merged ${unitDef(defId).name} to ${stars(level)}.`);
      merged = true;
    }
  }
  function firstBenchSlot(p) { for (let i = 0; i < BENCH_MAX; i++) if (!p.bench.some((b) => b.slot === i)) return i; return -1; }
  function firstBoardSlot(p) { for (let y = 5; y >= 2; y--) for (let x = 0; x < 7; x++) if (!p.board.some((b) => b.x === x && b.y === y)) return { x, y }; return null; }

  function buyCard(index) {
    if (state.phase !== "deploy") return;
    const p = player();
    const defId = p.shop[index];
    const def = unitDef(defId);
    if (!def || p.elixir < def.cost) return;
    if (countBoardUnits(p) >= currentCap() && p.bench.length >= BENCH_MAX) {
      addLog(state, "Board and bench are full."); renderAll(); return;
    }
    p.elixir -= def.cost;
    p.shop[index] = null;
    const unit = hydrateUnit(makeUnit(defId, 1));
    const pos = countBoardUnits(p) < currentCap() ? firstBoardSlot(p) : null;
    if (pos) p.board.push({ x: pos.x, y: pos.y, unit });
    else {
      const slot = firstBenchSlot(p);
      if (slot >= 0) p.bench.push({ slot, unit });
    }
    state.selected = { type: "board", uid: unit.uid };
    if (!p.board.some((b) => b.unit.uid === unit.uid)) state.selected = { type: "bench", uid: unit.uid };
    applyMerges(p);
    if (state.selected && !allOwnedUnits(p).some((u) => u.uid === state.selected.uid)) state.selected = null;
    renderAll();
  }

  function placeSelectedAt(x, y) {
    if (state.phase !== "deploy") return;
    const p = player();
    const s = state.selected;
    if (!s || (s.type !== "board" && s.type !== "bench")) return;
    if (y < 2) return;
    const srcBoardIdx = p.board.findIndex((b) => b.unit.uid === s.uid);
    const srcBenchIdx = p.bench.findIndex((b) => b.unit.uid === s.uid);
    const src = srcBoardIdx >= 0 ? p.board[srcBoardIdx] : srcBenchIdx >= 0 ? p.bench[srcBenchIdx] : null;
    if (!src) return;
    const dstIdx = p.board.findIndex((b) => b.x === x && b.y === y);
    if (dstIdx >= 0) {
      const dst = p.board[dstIdx];
      if (srcBoardIdx >= 0) { const sx = src.x, sy = src.y; src.x = dst.x; src.y = dst.y; dst.x = sx; dst.y = sy; }
      else {
        const slot = src.slot; p.bench.splice(srcBenchIdx, 1); p.board.splice(dstIdx, 1);
        p.board.push({ x, y, unit: src.unit }); p.bench.push({ slot, unit: dst.unit });
      }
    } else {
      if (srcBoardIdx >= 0) { src.x = x; src.y = y; }
      else {
        if (countBoardUnits(p) >= currentCap()) { addLog(state, "Unit cap reached."); renderAll(); return; }
        p.bench.splice(srcBenchIdx, 1);
        p.board.push({ x, y, unit: src.unit });
      }
    }
    state.selected = { type: "board", uid: src.unit.uid };
    renderAll();
  }

  function placeSelectedToBench(slot) {
    if (state.phase !== "deploy") return;
    const p = player();
    const s = state.selected;
    if (!s || (s.type !== "board" && s.type !== "bench")) return;
    const srcBoardIdx = p.board.findIndex((b) => b.unit.uid === s.uid);
    const srcBenchIdx = p.bench.findIndex((b) => b.unit.uid === s.uid);
    const src = srcBoardIdx >= 0 ? p.board[srcBoardIdx] : srcBenchIdx >= 0 ? p.bench[srcBenchIdx] : null;
    if (!src) return;
    const dstIdx = p.bench.findIndex((b) => b.slot === slot);
    if (dstIdx >= 0) {
      const dst = p.bench[dstIdx];
      if (srcBenchIdx >= 0) { const ss = src.slot; src.slot = dst.slot; dst.slot = ss; }
      else {
        p.board.splice(srcBoardIdx, 1); p.bench.splice(dstIdx, 1);
        p.bench.push({ slot, unit: src.unit }); p.board.push({ x: src.x, y: src.y, unit: dst.unit });
      }
    } else {
      if (srcBenchIdx >= 0) src.slot = slot;
      else { p.board.splice(srcBoardIdx, 1); p.bench.push({ slot, unit: src.unit }); }
    }
    state.selected = { type: "bench", uid: src.unit.uid };
    renderAll();
  }

  function sellSelected() {
    if (state.phase !== "deploy") return;
    const p = player();
    const u = selectedUnit();
    if (!u) return;
    const value = sellValue(u);
    p.elixir += value;
    removeOwnedUnit(p, u.uid);
    state.selected = null;
    addLog(state, `Sold ${unitDef(u.defId).name} for ${value} elixir.`);
    renderAll();
  }

  function rerollShop(free = false) {
    if (state.phase !== "deploy") return;
    const p = player();
    if (!free && p.elixir < 1) return;
    if (!free) p.elixir -= 1;
    p.shop = makeShop();
    renderAll();
  }

  function botDeploy(p) {
    if (!p || p.isHuman || !p.alive) return;
    const cap = currentCap();
    const ai = state.levelDef?.ai || { buy: 0.5, reroll: 0.1 };
    for (let i = 0; i < 10; i++) {
      let bought = false;
      for (let s = 0; s < p.shop.length; s++) {
        const def = unitDef(p.shop[s]);
        if (!def || p.elixir < def.cost) continue;
        if (Math.random() > ai.buy) continue;
        if (countBoardUnits(p) >= cap && p.bench.length >= BENCH_MAX) continue;
        p.elixir -= def.cost;
        p.shop[s] = null;
        const u = hydrateUnit(makeUnit(def.id, 1));
        const pos = countBoardUnits(p) < cap ? firstBoardSlot(p) : null;
        if (pos) p.board.push({ x: pos.x, y: pos.y, unit: u });
        else { const slot = firstBenchSlot(p); if (slot >= 0) p.bench.push({ slot, unit: u }); }
        applyMerges(p);
        bought = true;
        break;
      }
      if (!bought) {
        if (p.elixir >= 1 && p.shop.some(Boolean) && Math.random() < ai.reroll) { p.elixir -= 1; p.shop = makeShop(); }
        else break;
      }
    }
    for (let i = p.bench.length - 1; i >= 0; i--) {
      if (countBoardUnits(p) >= cap) break;
      const b = p.bench[i];
      const pos = firstBoardSlot(p);
      if (!pos) break;
      p.bench.splice(i, 1);
      p.board.push({ x: pos.x, y: pos.y, unit: b.unit });
    }
  }

  function makeCombatUnit(boardEntry, ownerId, side) {
    const u = boardEntry.unit;
    const p = state.players.find((pl) => pl.id === ownerId);
    const st = effectiveStats(u, traitBonuses(p));
    const x = boardEntry.x;
    const y = side === "bottom" ? boardEntry.y : 1 - (boardEntry.y - 2);
    return { ownerId, name: st.name, hp: st.hp, hpMax: st.hp, dmg: st.dmg, range: st.range, atkSpd: st.atkSpd, armor: st.armor, move: st.move, x: x + 0.5, y: y + 0.5, cd: Math.random() * 0.4, alive: true };
  }

  function simulateBattle(a, b) {
    const aUnits = a.board.map((e) => makeCombatUnit(e, a.id, "bottom"));
    const bUnits = b.board.map((e) => makeCombatUnit({ x: e.x, y: e.y, unit: e.unit }, b.id, "top"));
    const units = aUnits.concat(bUnits);
    let t = 0;
    const dt = 0.2;
    const maxT = 20;
    while (t < maxT) {
      const aliveA = units.filter((u) => u.alive && u.ownerId === a.id);
      const aliveB = units.filter((u) => u.alive && u.ownerId === b.id);
      if (!aliveA.length || !aliveB.length) break;
      for (const u of units) {
        if (!u.alive) continue;
        const enemies = units.filter((e) => e.alive && e.ownerId !== u.ownerId);
        if (!enemies.length) continue;
        let target = null; let bestD = Infinity;
        for (const e of enemies) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bestD) { bestD = d; target = e; } }
        if (!target) continue;
        if (bestD <= u.range) {
          u.cd -= dt;
          if (u.cd <= 0) {
            const raw = u.dmg * (1 - clamp(target.armor, 0, 0.75));
            target.hp -= Math.max(1, Math.round(raw));
            if (target.hp <= 0) { target.hp = 0; target.alive = false; }
            u.cd = 1 / Math.max(0.2, u.atkSpd);
          }
        } else {
          const step = u.move * dt;
          const dx = target.x - u.x; const dy = target.y - u.y; const len = Math.hypot(dx, dy) || 1;
          u.x += (dx / len) * Math.min(step, bestD - u.range + 0.1);
          u.y += (dy / len) * Math.min(step, bestD - u.range + 0.1);
          u.x = clamp(u.x, 0.5, 6.5); u.y = clamp(u.y, 0.5, 5.5);
        }
      }
      t += dt;
    }
    const aliveA = units.filter((u) => u.alive && u.ownerId === a.id);
    const aliveB = units.filter((u) => u.alive && u.ownerId === b.id);
    let winner = null;
    if (aliveA.length && !aliveB.length) winner = a.id;
    else if (aliveB.length && !aliveA.length) winner = b.id;
    else if (aliveA.length && aliveB.length) {
      const hpA = aliveA.reduce((s, u) => s + u.hp, 0);
      const hpB = aliveB.reduce((s, u) => s + u.hp, 0);
      if (hpA > hpB) winner = a.id; else if (hpB > hpA) winner = b.id;
    }
    const survivors = winner === a.id ? aliveA.length : winner === b.id ? aliveB.length : 0;
    return { winner, survivors, aliveA: aliveA.length, aliveB: aliveB.length };
  }

  function damageForLoss(survivors) { return 2 + survivors + Math.floor(state.round / 3); }

  function applyEnemyWaves() {
    const e = enemy();
    if (!e || !state.levelDef) return;
    const waves = (state.levelDef.waves || []).filter((w) => w.round === state.round);
    for (const w of waves) {
      for (const uDef of w.units) {
        const unit = hydrateUnit(makeUnit(uDef.defId, uDef.level || 1));
        // place on enemy board; avoid overlap
        let x = clamp(uDef.x, 0, 6), y = clamp(uDef.y, 0, 1);
        let guard = 0;
        while (e.board.some((b) => b.x === x && b.y === y) && guard++ < 20) { x = (x + 1) % 7; if (x === 0) y = y === 0 ? 1 : 0; }
        if (!e.board.some((b) => b.x === x && b.y === y)) e.board.push({ x, y, unit });
      }
      if (waves.length) addLog(state, `Enemy reinforcements arrived!`);
    }
  }

  function resolveBattle() {
    const p = player();
    const e = enemy();
    if (!p || !e) return;
    const res = simulateBattle(p, e);
    let dmgP = 0, dmgE = 0;
    if (res.winner === p.id) dmgE = damageForLoss(res.survivors);
    else if (res.winner === e.id) dmgP = damageForLoss(res.survivors);
    p.hp = Math.max(0, p.hp - dmgP);
    e.hp = Math.max(0, e.hp - dmgE);
    if (res.winner === p.id) { p.streak = (p.streak || 0) + 1; e.streak = 0; addLog(state, `Won round ${state.round}. Enemy -${dmgE} HP.`); }
    else if (res.winner === e.id) { e.streak = (e.streak || 0) + 1; p.streak = 0; addLog(state, `Lost round ${state.round}. You -${dmgP} HP.`); }
    else { p.streak = 0; e.streak = 0; addLog(state, `Round ${state.round} draw.`); }
  }

  function checkEnd() {
    const p = player();
    const e = enemy();
    if (!p || !e) return true;
    if (e.hp <= 0) { finishStage(true); return true; }
    if (p.hp <= 0) { finishStage(false); return true; }
    if (state.round >= (state.levelDef.maxRounds || 10)) {
      // out of rounds: enemy must be defeated
      finishStage(e.hp <= 0);
      return true;
    }
    return false;
  }

  function finishStage(won) {
    state.phase = won ? "won" : "lost";
    state.winner = won ? player().id : enemy().id;
    if (won) {
      const nextUnlock = Math.max(state.prog.maxUnlocked, state.levelNum + 1);
      state.prog.maxUnlocked = nextUnlock;
      state.prog.cleared = Math.max(state.prog.cleared || 0, state.levelNum);
      state.prog.lastLevel = Math.min(nextUnlock, state.levelNum + 1);
      saveCampaign(state.prog);
      addLog(state, `Stage cleared! ${state.levelNum >= LEVEL_TOTAL ? "Endless unlocked/continues." : "Next stage unlocked."}`);
    } else {
      state.prog.lastLevel = state.levelNum;
      saveCampaign(state.prog);
      addLog(state, "Stage failed. Retry when ready.");
    }
    showResult(won);
    renderAll();
  }

  function showResult(won) {
    const p = player();
    const e = enemy();
    const body = els.resultBody;
    body.replaceChildren();
    const makeP = (text, strong = false) => {
      const el = document.createElement("p");
      if (strong) { const b = document.createElement("b"); b.textContent = text; el.append(b); }
      else el.textContent = text;
      return el;
    };
    body.append(makeP(won ? "Stage Cleared" : "Stage Failed", true));
    body.append(makeP(`${levelLabel(state.levelNum)}: ${state.levelDef.name}`));
    body.append(makeP(`Rounds: ${state.round}/${state.levelDef.maxRounds}`));
    body.append(makeP(`Your HP: ${Math.max(0, p.hp)} / ${state.levelDef.playerHp}`));
    body.append(makeP(`Enemy HP: ${Math.max(0, e.hp)} / ${state.levelDef.enemyHp}`));
    body.append(makeP(`Unlocked up to: ${levelLabel(state.prog.maxUnlocked)}`));
    if (won && state.levelNum === LEVEL_TOTAL) body.append(makeP("Level 100 cleared. Endless stages now unlocked!"));
    const overlayTitle = ui.overlay("result")?.querySelector(".gui-head h3");
    if (overlayTitle) overlayTitle.textContent = won ? "Stage Cleared" : "Stage Failed";
    const nextBtn = ui.overlay("result")?.querySelector('[data-act="nextstage"]');
    if (nextBtn) {
      nextBtn.textContent = won ? (state.levelNum >= LEVEL_TOTAL ? "Next Endless" : "Next Stage") : "Retry Stage";
      nextBtn.dataset.act = won ? "nextstage" : "restart";
    }
    ui.show("result");
  }

  function nextRound() {
    if (checkEnd()) return;
    state.round += 1;
    state.phase = "deploy";
    state.timer = 25;
    state.selected = null;
    state.botsDeployedRound = 0;
    const p = player();
    const e = enemy();
    const income = 3 + clamp(p.streak || 0, 0, 3);
    p.elixir = clamp(p.elixir + income, 0, 99);
    p.shop = makeShop();
    if (e && e.alive !== false) {
      e.elixir = clamp((e.elixir || 0) + 3, 0, 99);
      e.shop = makeShop();
      applyEnemyWaves();
    }
    setEnemyPreview();
    addLog(state, `Round ${state.round} deploy. Income +${income}.`);
    renderAll();
  }

  function setEnemyPreview() {
    const e = enemy();
    state.pendingBattle = { enemyPreview: [] };
    if (!e) return;
    state.pendingBattle.enemyPreview = e.board.map((b) => ({ x: b.x, y: 1 - (b.y - 2), unit: b.unit }));
  }

  function startBattlePhase() {
    if (state.phase !== "deploy") return;
    if (state.botsDeployedRound !== state.round) {
      botDeploy(enemy());
      state.botsDeployedRound = state.round;
    }
    state.phase = "battle";
    state.timer = 2.2;
    state.selected = null;
    resolveBattle();
    renderAll();
  }

  function endDeploy() {
    if (state.phase !== "deploy" || state.paused) return;
    startBattlePhase();
  }

  function loadLevel(levelNum) {
    const num = clamp(Math.floor(Number(levelNum) || 1), 1, 9999);
    if (num > state.prog.maxUnlocked && num > 1) {
      // allow only unlocked or next; but keep it forgiving
    }
    const def = getLevelDef(num);
    state.levelNum = num;
    state.levelDef = def;
    state.phase = "deploy";
    state.round = 1;
    state.timer = 25;
    state.selected = null;
    state.log = [];
    state.winner = null;
    state.paused = false;
    state.pendingBattle = null;
    state.botsDeployedRound = 0;

    const p = createPlayer(0, "You", true);
    p.hp = def.playerHp;
    p.elixir = def.startElixir;
    p.shop = makeShop();

    const e = createPlayer(1, def.name || "Enemy", false);
    e.hp = def.enemyHp;
    e.elixir = def.startElixir;
    e.shop = makeShop();
    // place enemy board from level def
    for (const eu of (def.enemyBoard || [])) {
      const unit = hydrateUnit(makeUnit(eu.defId, eu.level || 1));
      const x = clamp(eu.x, 0, 6);
      const y = clamp(eu.y, 0, 1); // enemy side top rows
      if (!e.board.some((b) => b.x === x && b.y === y)) e.board.push({ x, y, unit });
    }
    // optional player starting units
    for (const pu of (def.playerStart || [])) {
      const unit = hydrateUnit(makeUnit(pu.defId, pu.level || 1));
      const x = clamp(pu.x, 0, 6);
      const y = clamp(pu.y, 2, 5);
      if (!p.board.some((b) => b.x === x && b.y === y)) p.board.push({ x, y, unit });
    }

    state.players = [p, e];
    state.prog.lastLevel = num;
    saveCampaign(state.prog);
    setEnemyPreview();
    addLog(state, `${levelLabel(num)}: ${def.name}`);
    addLog(state, `Objective: defeat the enemy. Enemy HP ${def.enemyHp}, rounds ${def.maxRounds}.`);
    if (def.tip) addLog(state, def.tip);
    if (def.endless) addLog(state, "Endless stage: generated scenario.");
    ui.hide("result");
    ui.hide("pause");
    ui.hide("help");
    ui.hide("cheats");
    renderAll();
  }

  function togglePause(force) {
    if (state.phase === "won" || state.phase === "lost") return;
    const next = typeof force === "boolean" ? force : !state.paused;
    state.paused = next;
    if (state.paused) ui.show("pause"); else ui.hide("pause");
    ui.setButton("pause", { label: state.paused ? "Resume" : "Pause", icon: state.paused ? "play" : "pause" });
  }

  function toggleHelp(force) {
    const ov = ui.overlay("help");
    const show = typeof force === "boolean" ? force : ov.hidden;
    if (show) ui.show("help"); else ui.hide("help");
  }
  function toggleCheats(force) {
    const ov = ui.overlay("cheats");
    const show = typeof force === "boolean" ? force : ov.hidden;
    if (show) ui.show("cheats"); else ui.hide("cheats");
  }

  function doCheat(kind) {
    const p = player();
    const e = enemy();
    if (kind === "elixir") { p.elixir += 5; addLog(state, "Cheat: +5 elixir."); }
    else if (kind === "spawn") {
      const def = UNITS[Math.floor(Math.random() * UNITS.length)];
      const u = hydrateUnit(makeUnit(def.id, 1));
      if (countBoardUnits(p) < currentCap()) {
        const pos = firstBoardSlot(p);
        if (pos) p.board.push({ x: pos.x, y: pos.y, unit: u });
      } else {
        const slot = firstBenchSlot(p);
        if (slot >= 0) p.bench.push({ slot, unit: u });
        else { addLog(state, "Cheat: no space."); renderAll(); return; }
      }
      applyMerges(p);
      addLog(state, `Cheat: spawned ${def.name}.`);
    } else if (kind === "maxlevel") {
      const u = selectedUnit();
      if (!u) { addLog(state, "Cheat: select a unit first."); renderAll(); return; }
      u.level = 3; hydrateUnit(u);
      addLog(state, `Cheat: ${unitDef(u.defId).name} set to level 3.`);
    } else if (kind === "winbattle") {
      if (e) { e.hp = Math.max(0, e.hp - 10); addLog(state, "Cheat: enemy took 10 damage."); if (e.hp <= 0) { finishStage(true); return; } }
    } else if (kind === "unlock") {
      state.prog.maxUnlocked = Math.max(state.prog.maxUnlocked, state.levelNum + 1);
      saveCampaign(state.prog);
      addLog(state, `Cheat: unlocked up to ${levelLabel(state.prog.maxUnlocked)}.`);
    }
    renderAll();
  }

  function handleClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const actionEl = t.closest("[data-act],[data-ui-action],[data-cheatact]");
    if (actionEl) {
      const uiAction = actionEl.getAttribute("data-ui-action");
      const act = actionEl.getAttribute("data-act") || uiAction;
      const cheat = actionEl.getAttribute("data-cheatact");
      if (cheat) { doCheat(cheat); return; }
      if (act === "help" || act === "help-close") { toggleHelp(act === "help" ? undefined : false); return; }
      if (act === "cheats" || act === "cheat-close") { toggleCheats(act === "cheats" ? undefined : false); return; }
      if (act === "pause") { togglePause(); return; }
      if (act === "resume") { togglePause(false); return; }
      if (act === "restart") { loadLevel(state.levelNum); return; }
      if (act === "nextstage") { loadLevel(state.levelNum + 1); return; }
      if (act === "prevstage") { loadLevel(Math.max(1, state.levelNum - 1)); return; }
      if (act === "exit") { onExit(); return; }
      if (act === "reroll") { rerollShop(false); return; }
      if (act === "sell") { sellSelected(); return; }
      if (act === "enddeploy") { endDeploy(); return; }
      if (act === "cell") {
        const x = Number(actionEl.dataset.x);
        const y = Number(actionEl.dataset.y);
        const p = player();
        const boardUnit = p.board.find((b) => b.x === x && b.y === y);
        if (boardUnit) {
          if (state.selected?.uid === boardUnit.unit.uid) { state.selected = null; renderAll(); return; }
          if (state.selected && (state.selected.type === "board" || state.selected.type === "bench")) { placeSelectedAt(x, y); return; }
          state.selected = { type: "board", uid: boardUnit.unit.uid }; renderAll(); return;
        }
        if (state.selected && (state.selected.type === "board" || state.selected.type === "bench") && y >= 2) { placeSelectedAt(x, y); return; }
        state.selected = null; renderAll(); return;
      }
      if (act === "bench") {
        const slot = Number(actionEl.dataset.slot);
        const p = player();
        const entry = p.bench.find((b) => b.slot === slot);
        if (entry) {
          if (state.selected?.uid === entry.unit.uid) { state.selected = null; renderAll(); return; }
          if (state.selected && (state.selected.type === "board" || state.selected.type === "bench")) { placeSelectedToBench(slot); return; }
          state.selected = { type: "bench", uid: entry.unit.uid }; renderAll(); return;
        }
        if (state.selected && (state.selected.type === "board" || state.selected.type === "bench")) { placeSelectedToBench(slot); return; }
        state.selected = null; renderAll(); return;
      }
      if (act === "shop") {
        const idx = Number(actionEl.dataset.index);
        if (state.selected?.type === "shop" && state.selected.index === idx) { state.selected = null; renderAll(); return; }
        buyCard(idx);
        return;
      }
    }
  }

  function handleKey(e) {
    if (ui.handleKey(e)) return;
    if (e.code === "Escape") {
      if (!ui.overlay("help").hidden) { ui.hide("help"); e.preventDefault(); return; }
      if (!ui.overlay("cheats").hidden) { ui.hide("cheats"); e.preventDefault(); return; }
      if (state.paused) { togglePause(false); e.preventDefault(); return; }
    }
    if (e.code === "KeyP") { togglePause(); e.preventDefault(); }
    if (e.code === "KeyR" && !e.ctrlKey && !e.metaKey) { loadLevel(state.levelNum); e.preventDefault(); }
    if (e.code === "KeyN" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); loadLevel(Math.min(state.prog.maxUnlocked, state.levelNum + 1)); }
  }

  function tick(ts) {
    if (!root.isConnected) return;
    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
    state.lastTs = ts;
    if (!state.paused && state.phase !== "won" && state.phase !== "lost") {
      state.timer -= dt;
      if (state.phase === "deploy") {
        if (state.timer <= 0) { state.timer = 0; startBattlePhase(); }
        els.arenaStatus.textContent = `Deploy - ${Math.ceil(state.timer)}s`;
        ui.setChip("turn", `${levelLabel(state.levelNum)} R${state.round}`);
      } else if (state.phase === "battle") {
        els.arenaStatus.textContent = `Battle resolving - ${Math.max(0, Math.ceil(state.timer))}s`;
        if (state.timer <= 0) { nextRound(); }
      }
    }
    state.animFrame = requestAnimationFrame(tick);
  }

  root.addEventListener("click", handleClick);
  window.addEventListener("keydown", handleKey);
  root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });

  loadLevel(state.levelNum);
  state.animFrame = requestAnimationFrame(tick);

  return {
    destroy() {
      cancelAnimationFrame(state.animFrame);
      root.removeEventListener("click", handleClick);
      window.removeEventListener("keydown", handleKey);
      removeGameStyle(META.id);
      root.replaceChildren();
    },
  };
}
