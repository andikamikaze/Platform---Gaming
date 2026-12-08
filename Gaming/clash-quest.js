/* ==== GAME: clash-quest.js ====
   Clash Quest - merge troops, deploy, auto-battle.
   Web MVP: solo, LocalStorage only, no backend.
*/
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "clash-quest",
  name: "Clash Quest",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Merge troops on a grid, build your army, and conquer 100 handcrafted campaign levels then endless battles.",
  bg: ["#fde68a", "#f59e0b"],
};

const SAVE_KEY = "clashQuestSave_v2";
const SAVE_SCHEMA = 2;
const LEGACY_SAVE_KEYS = ["clashQuestSave_v1"];
const COLS = 5;
const ROWS = 4;
const MAX_TIER = 4;
const COMBO_WINDOW = 3000;
const COMBO_MAX = 5;
const BATTLE_LIMIT = 60;
const MAX_PREDEFINED = 100;

const TROOPS = {
  barbarian: { name: "Barbarian", role: "Melee", cls: "cq-barb", hp: 110, atk: 24, spd: 1.2, range: 1, color: "#f97316" },
  archer: { name: "Archer", role: "Ranged", cls: "cq-arch", hp: 75, atk: 20, spd: 1.1, range: 3, color: "#22c55e" },
  giant: { name: "Giant", role: "Tank", cls: "cq-giant", hp: 220, atk: 14, spd: 0.7, range: 1, color: "#8b5cf6" },
  wizard: { name: "Wizard", role: "Splash", cls: "cq-wiz", hp: 70, atk: 28, spd: 0.9, range: 2, color: "#38bdf8", splash: true },
};
const TROOP_KEYS = Object.keys(TROOPS);

const WORLDS = [
  { id: 1, name: "Lava Isles", theme: "lava" },
  { id: 2, name: "Frost Ridge", theme: "ice" },
  { id: 3, name: "Jungle Ruins", theme: "jungle" },
  { id: 4, name: "Crystal Coast", theme: "crystal" },
  { id: 5, name: "Shadow Fen", theme: "swamp" },
  { id: 6, name: "Storm Peaks", theme: "storm" },
  { id: 7, name: "Sunken Forge", theme: "forge" },
  { id: 8, name: "Bone Desert", theme: "bone" },
  { id: 9, name: "Sky Citadel", theme: "sky" },
  { id: 10, name: "Dragon Keep", theme: "dragon" },
];

const LEVELS = [
  {
    id: 1,
    world: 1,
    name: "Ember Path",
    boss: false,
    reward: 35,
    timeLimit: 55,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 }
    ],
    waves: [{ kind: "grunt", count: 3, hp: 68, atk: 11, spd: 0.95, range: 1, name: "Raider" }],
    win: { type: "clear" }
  },
  {
    id: 2,
    world: 1,
    name: "Cinder Gate",
    boss: false,
    reward: 41,
    timeLimit: 55,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 }
    ],
    waves: [
      { kind: "grunt", count: 4, hp: 74, atk: 12, spd: 0.98, range: 1, name: "Brute" },
      { kind: "grunt", count: 3, hp: 56, atk: 10, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 3,
    world: 1,
    name: "Magma Brook",
    boss: false,
    reward: 47,
    timeLimit: 55,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 }
    ],
    waves: [
      { kind: "grunt", count: 5, hp: 80, atk: 13, spd: 1.01, range: 1, name: "Marauder" },
      { kind: "grunt", count: 2, hp: 61, atk: 11, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 4,
    world: 1,
    name: "Scoria Pit",
    boss: false,
    reward: 53,
    timeLimit: 55,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 }
    ],
    waves: [{ kind: "grunt", count: 4, hp: 85, atk: 14, spd: 1.04, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 5,
    world: 1,
    name: "Ash Crossing",
    boss: false,
    reward: 59,
    timeLimit: 55,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 }
    ],
    waves: [
      { kind: "grunt", count: 5, hp: 91, atk: 15, spd: 1.0699999999999998, range: 1, name: "Savage" },
      { kind: "grunt", count: 2, hp: 70, atk: 12, spd: 1.05, range: 2, name: "Scout" }
    ],
    win: { type: "clear" }
  },
  {
    id: 6,
    world: 1,
    name: "Lava Sunk",
    boss: false,
    reward: 65,
    timeLimit: 55,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 }
    ],
    waves: [
      { kind: "grunt", count: 6, hp: 97, atk: 16, spd: 0.95, range: 1, name: "Pillager" },
      { kind: "grunt", count: 3, hp: 74, atk: 13, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 7,
    world: 1,
    name: "Flame Ridge",
    boss: false,
    reward: 71,
    timeLimit: 55,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 }
    ],
    waves: [{ kind: "grunt", count: 3, hp: 103, atk: 17, spd: 0.98, range: 1, name: "Raider" }],
    win: { type: "clear" }
  },
  {
    id: 8,
    world: 1,
    name: "Basalt Yard",
    boss: false,
    reward: 77,
    timeLimit: 55,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 }
    ],
    waves: [
      { kind: "grunt", count: 4, hp: 108, atk: 18, spd: 1.01, range: 1, name: "Brute" },
      { kind: "grunt", count: 3, hp: 83, atk: 14, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 9,
    world: 1,
    name: "Golem Steps",
    boss: false,
    reward: 83,
    timeLimit: 55,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 }
    ],
    waves: [
      { kind: "grunt", count: 6, hp: 114, atk: 18, spd: 1.04, range: 1, name: "Marauder" },
      { kind: "grunt", count: 2, hp: 87, atk: 15, spd: 1.05, range: 2, name: "Scout" }
    ],
    win: { type: "clear" }
  },
  {
    id: 10,
    world: 1,
    name: "Lava Golem",
    boss: true,
    reward: 169,
    timeLimit: 65,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 }
    ],
    waves: [{ kind: "boss", count: 1, hp: 918, atk: 46, spd: 0.62, range: 1, name: "Lava Golem", splash: true }],
    win: { type: "clear" }
  },
  {
    id: 11,
    world: 2,
    name: "Snow Drift",
    boss: false,
    reward: 95,
    timeLimit: 57,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 }
    ],
    waves: [
      { kind: "grunt", count: 6, hp: 126, atk: 20, spd: 0.95, range: 1, name: "Savage" },
      { kind: "grunt", count: 2, hp: 96, atk: 17, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 12,
    world: 2,
    name: "Frost Gate",
    boss: false,
    reward: 101,
    timeLimit: 57,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 }
    ],
    waves: [
      { kind: "grunt", count: 7, hp: 132, atk: 21, spd: 0.98, range: 1, name: "Pillager" },
      { kind: "grunt", count: 3, hp: 101, atk: 17, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 13,
    world: 2,
    name: "Ice Hollow",
    boss: false,
    reward: 107,
    timeLimit: 57,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 }
    ],
    waves: [{ kind: "grunt", count: 4, hp: 137, atk: 22, spd: 1.01, range: 1, name: "Raider" }],
    win: { type: "clear" }
  },
  {
    id: 14,
    world: 2,
    name: "Glacier Pass",
    boss: false,
    reward: 113,
    timeLimit: 57,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 }
    ],
    waves: [
      { kind: "grunt", count: 5, hp: 143, atk: 23, spd: 1.04, range: 1, name: "Brute" },
      { kind: "grunt", count: 4, hp: 109, atk: 19, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 15,
    world: 2,
    name: "Chill Creek",
    boss: false,
    reward: 119,
    timeLimit: 57,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 }
    ],
    waves: [
      { kind: "grunt", count: 6, hp: 149, atk: 24, spd: 1.0699999999999998, range: 1, name: "Marauder" },
      { kind: "grunt", count: 3, hp: 114, atk: 20, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 16,
    world: 2,
    name: "White Fang",
    boss: false,
    reward: 125,
    timeLimit: 57,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "wizard", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 5, hp: 155, atk: 25, spd: 0.95, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 17,
    world: 2,
    name: "Rime Bridge",
    boss: false,
    reward: 131,
    timeLimit: 57,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 7, hp: 160, atk: 26, spd: 0.98, range: 1, name: "Savage" },
      { kind: "grunt", count: 3, hp: 123, atk: 21, spd: 1.05, range: 2, name: "Scout" }
    ],
    win: { type: "clear" }
  },
  {
    id: 18,
    world: 2,
    name: "Frost Vault",
    boss: false,
    reward: 137,
    timeLimit: 57,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 8, hp: 166, atk: 27, spd: 1.01, range: 1, name: "Pillager" },
      { kind: "grunt", count: 4, hp: 127, atk: 22, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 19,
    world: 2,
    name: "Frozen Throne",
    boss: false,
    reward: 143,
    timeLimit: 57,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 5, hp: 172, atk: 28, spd: 1.04, range: 1, name: "Raider" }],
    win: { type: "clear" }
  },
  {
    id: 20,
    world: 2,
    name: "Frost King",
    boss: true,
    reward: 229,
    timeLimit: 67,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 1, hp: 183, atk: 31, spd: 1, range: 1, name: "Guard" },
      { kind: "boss", count: 1, hp: 1401, atk: 68, spd: 0.62, range: 1, name: "Frost King", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 21,
    world: 3,
    name: "Vine Trail",
    boss: false,
    reward: 155,
    timeLimit: 59,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 7, hp: 184, atk: 30, spd: 0.95, range: 1, name: "Marauder" },
      { kind: "grunt", count: 3, hp: 140, atk: 24, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 1, hp: 378, atk: 43, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 22,
    world: 3,
    name: "Moss Gate",
    boss: false,
    reward: 161,
    timeLimit: 59,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 6, hp: 189, atk: 31, spd: 0.98, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 23,
    world: 3,
    name: "Fern Ambush",
    boss: false,
    reward: 167,
    timeLimit: 59,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 7, hp: 195, atk: 32, spd: 1.01, range: 1, name: "Savage" },
      { kind: "grunt", count: 3, hp: 149, atk: 26, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 24,
    world: 3,
    name: "Root Maze",
    boss: false,
    reward: 173,
    timeLimit: 59,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 8, hp: 201, atk: 33, spd: 1.04, range: 1, name: "Pillager" },
      { kind: "grunt", count: 4, hp: 154, atk: 27, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 25,
    world: 3,
    name: "Canopy Drop",
    boss: false,
    reward: 179,
    timeLimit: 59,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 6, hp: 207, atk: 33, spd: 1.0699999999999998, range: 1, name: "Raider" },
      { kind: "grunt", count: 1, hp: 426, atk: 49, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 26,
    world: 3,
    name: "Totem Glade",
    boss: false,
    reward: 185,
    timeLimit: 59,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 7, hp: 213, atk: 34, spd: 0.95, range: 1, name: "Brute" },
      { kind: "grunt", count: 5, hp: 163, atk: 28, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 27,
    world: 3,
    name: "Ruins Edge",
    boss: false,
    reward: 191,
    timeLimit: 59,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 8, hp: 218, atk: 35, spd: 0.98, range: 1, name: "Marauder" },
      { kind: "grunt", count: 4, hp: 167, atk: 29, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 28,
    world: 3,
    name: "Temple Steps",
    boss: false,
    reward: 197,
    timeLimit: 59,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 7, hp: 224, atk: 36, spd: 1.01, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 29,
    world: 3,
    name: "Idol Court",
    boss: false,
    reward: 203,
    timeLimit: 59,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 8, hp: 230, atk: 37, spd: 1.04, range: 1, name: "Savage" },
      { kind: "grunt", count: 4, hp: 176, atk: 30, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 2, hp: 473, atk: 54, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 30,
    world: 3,
    name: "Jungle Titan",
    boss: true,
    reward: 289,
    timeLimit: 69,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 1, hp: 243, atk: 42, spd: 1, range: 1, name: "Guard" },
      { kind: "boss", count: 1, hp: 1910, atk: 90, spd: 0.62, range: 1, name: "Jungle Titan", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 31,
    world: 4,
    name: "Shard Beach",
    boss: false,
    reward: 215,
    timeLimit: 61,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 6, hp: 241, atk: 39, spd: 0.95, range: 1, name: "Raider" }],
    win: { type: "clear" }
  },
  {
    id: 32,
    world: 4,
    name: "Coral Gate",
    boss: false,
    reward: 221,
    timeLimit: 61,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 7, hp: 247, atk: 40, spd: 0.98, range: 1, name: "Brute" },
      { kind: "grunt", count: 5, hp: 189, atk: 33, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 33,
    world: 4,
    name: "Tide Pool",
    boss: false,
    reward: 227,
    timeLimit: 61,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 9, hp: 253, atk: 41, spd: 1.01, range: 1, name: "Marauder" },
      { kind: "grunt", count: 4, hp: 193, atk: 33, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 2, hp: 521, atk: 60, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 34,
    world: 4,
    name: "Reef Ambush",
    boss: false,
    reward: 233,
    timeLimit: 61,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 8, hp: 259, atk: 42, spd: 1.04, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 35,
    world: 4,
    name: "Pearl Pass",
    boss: false,
    reward: 239,
    timeLimit: 61,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 9, hp: 265, atk: 43, spd: 1.0699999999999998, range: 1, name: "Savage" },
      { kind: "grunt", count: 4, hp: 202, atk: 35, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 36,
    world: 4,
    name: "Crystal Cavern",
    boss: false,
    reward: 245,
    timeLimit: 61,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 10, hp: 270, atk: 44, spd: 0.95, range: 1, name: "Pillager" },
      { kind: "grunt", count: 5, hp: 207, atk: 36, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 37,
    world: 4,
    name: "Prism Watch",
    boss: false,
    reward: 251,
    timeLimit: 61,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 7, hp: 276, atk: 45, spd: 0.98, range: 1, name: "Raider" },
      { kind: "grunt", count: 2, hp: 568, atk: 65, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 38,
    world: 4,
    name: "Mirror Shoal",
    boss: false,
    reward: 257,
    timeLimit: 61,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 8, hp: 282, atk: 46, spd: 1.01, range: 1, name: "Brute" },
      { kind: "grunt", count: 6, hp: 216, atk: 37, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 39,
    world: 4,
    name: "Geode Throne",
    boss: false,
    reward: 263,
    timeLimit: 61,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 9, hp: 288, atk: 47, spd: 1.04, range: 1, name: "Marauder" },
      { kind: "grunt", count: 5, hp: 220, atk: 38, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 40,
    world: 4,
    name: "Tide Leviathan",
    boss: true,
    reward: 349,
    timeLimit: 71,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 2, hp: 302, atk: 52, spd: 1, range: 1, name: "Guard" },
      { kind: "boss", count: 1, hp: 2446, atk: 112, spd: 0.62, range: 1, name: "Tide Leviathan", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 41,
    world: 5,
    name: "Mire Path",
    boss: false,
    reward: 275,
    timeLimit: 63,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 10, hp: 299, atk: 48, spd: 0.95, range: 1, name: "Savage" },
      { kind: "grunt", count: 5, hp: 229, atk: 40, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 2, hp: 616, atk: 70, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 42,
    world: 5,
    name: "Bog Gate",
    boss: false,
    reward: 281,
    timeLimit: 63,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 11, hp: 305, atk: 49, spd: 0.98, range: 1, name: "Pillager" },
      { kind: "grunt", count: 6, hp: 233, atk: 40, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 43,
    world: 5,
    name: "Murky Ford",
    boss: false,
    reward: 287,
    timeLimit: 63,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 8, hp: 311, atk: 50, spd: 1.01, range: 1, name: "Raider" }],
    win: { type: "clear" }
  },
  {
    id: 44,
    world: 5,
    name: "Leech Hollow",
    boss: false,
    reward: 293,
    timeLimit: 63,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 9, hp: 317, atk: 51, spd: 1.04, range: 1, name: "Brute" },
      { kind: "grunt", count: 6, hp: 242, atk: 42, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 45,
    world: 5,
    name: "Rot Crossing",
    boss: false,
    reward: 299,
    timeLimit: 63,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 10, hp: 322, atk: 52, spd: 1.0699999999999998, range: 1, name: "Marauder" },
      { kind: "grunt", count: 5, hp: 246, atk: 43, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 2, hp: 664, atk: 76, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 46,
    world: 5,
    name: "Witch Marsh",
    boss: false,
    reward: 305,
    timeLimit: 63,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 9, hp: 328, atk: 53, spd: 0.95, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 47,
    world: 5,
    name: "Gator Den",
    boss: false,
    reward: 311,
    timeLimit: 63,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 10, hp: 334, atk: 54, spd: 0.98, range: 1, name: "Savage" },
      { kind: "grunt", count: 5, hp: 255, atk: 44, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 48,
    world: 5,
    name: "Fungus Keep",
    boss: false,
    reward: 317,
    timeLimit: 63,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 11, hp: 340, atk: 55, spd: 1.01, range: 1, name: "Pillager" },
      { kind: "grunt", count: 6, hp: 260, atk: 45, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 49,
    world: 5,
    name: "Venom Throne",
    boss: false,
    reward: 323,
    timeLimit: 63,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 9, hp: 345, atk: 56, spd: 1.04, range: 1, name: "Raider" },
      { kind: "grunt", count: 2, hp: 711, atk: 81, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 50,
    world: 5,
    name: "Swamp Hydra",
    boss: true,
    reward: 409,
    timeLimit: 73,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 2, hp: 362, atk: 62, spd: 1, range: 1, name: "Guard" },
      { kind: "boss", count: 1, hp: 3008, atk: 134, spd: 0.62, range: 1, name: "Swamp Hydra", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 51,
    world: 6,
    name: "Gust Trail",
    boss: false,
    reward: 335,
    timeLimit: 65,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 11, hp: 357, atk: 58, spd: 0.95, range: 1, name: "Marauder" },
      { kind: "grunt", count: 6, hp: 273, atk: 47, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 52,
    world: 6,
    name: "Thunder Gate",
    boss: false,
    reward: 341,
    timeLimit: 65,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 10, hp: 363, atk: 59, spd: 0.98, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 53,
    world: 6,
    name: "Cloud Pass",
    boss: false,
    reward: 347,
    timeLimit: 65,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 11, hp: 369, atk: 60, spd: 1.01, range: 1, name: "Savage" },
      { kind: "grunt", count: 6, hp: 282, atk: 49, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 3, hp: 759, atk: 87, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 54,
    world: 6,
    name: "Lightning Yard",
    boss: false,
    reward: 353,
    timeLimit: 65,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 374, atk: 61, spd: 1.04, range: 1, name: "Pillager" },
      { kind: "grunt", count: 7, hp: 286, atk: 50, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 55,
    world: 6,
    name: "Squall Ridge",
    boss: false,
    reward: 359,
    timeLimit: 65,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 9, hp: 380, atk: 61, spd: 1.0699999999999998, range: 1, name: "Raider" }],
    win: { type: "clear" }
  },
  {
    id: 56,
    world: 6,
    name: "Tempest Bridge",
    boss: false,
    reward: 365,
    timeLimit: 65,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 10, hp: 386, atk: 62, spd: 0.95, range: 1, name: "Brute" },
      { kind: "grunt", count: 7, hp: 295, atk: 51, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 57,
    world: 6,
    name: "Hail Fort",
    boss: false,
    reward: 371,
    timeLimit: 65,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 392, atk: 63, spd: 0.98, range: 1, name: "Marauder" },
      { kind: "grunt", count: 6, hp: 300, atk: 52, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 3, hp: 806, atk: 92, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 58,
    world: 6,
    name: "Cyclone Keep",
    boss: false,
    reward: 377,
    timeLimit: 65,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 11, hp: 397, atk: 64, spd: 1.01, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 59,
    world: 6,
    name: "Storm Spire",
    boss: false,
    reward: 383,
    timeLimit: 65,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 403, atk: 65, spd: 1.04, range: 1, name: "Savage" },
      { kind: "grunt", count: 6, hp: 308, atk: 53, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 60,
    world: 6,
    name: "Storm Roc",
    boss: true,
    reward: 469,
    timeLimit: 75,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 3, hp: 421, atk: 72, spd: 1, range: 1, name: "Guard" },
      { kind: "boss", count: 1, hp: 3597, atk: 156, spd: 0.67, range: 1, name: "Storm Roc", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 61,
    world: 7,
    name: "Slag Road",
    boss: false,
    reward: 395,
    timeLimit: 67,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 10, hp: 415, atk: 67, spd: 0.95, range: 1, name: "Raider" },
      { kind: "grunt", count: 3, hp: 854, atk: 98, spd: 0.75, range: 1, name: "Ogre" },
      { kind: "grunt", count: 1, hp: 1586, atk: 122, spd: 0.8, range: 1, name: "Elite", splash: false }
    ],
    win: { type: "clear" }
  },
  {
    id: 62,
    world: 7,
    name: "Anvil Gate",
    boss: false,
    reward: 401,
    timeLimit: 67,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 11, hp: 421, atk: 68, spd: 0.98, range: 1, name: "Brute" },
      { kind: "grunt", count: 8, hp: 322, atk: 56, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 63,
    world: 7,
    name: "Smelt Yard",
    boss: false,
    reward: 407,
    timeLimit: 67,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 426, atk: 69, spd: 1.01, range: 1, name: "Marauder" },
      { kind: "grunt", count: 7, hp: 326, atk: 56, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 64,
    world: 7,
    name: "Coal Pit",
    boss: false,
    reward: 413,
    timeLimit: 67,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 11, hp: 432, atk: 70, spd: 1.04, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 65,
    world: 7,
    name: "Iron Crossing",
    boss: false,
    reward: 419,
    timeLimit: 67,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 438, atk: 71, spd: 1.0699999999999998, range: 1, name: "Savage" },
      { kind: "grunt", count: 7, hp: 335, atk: 58, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 3, hp: 902, atk: 103, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 66,
    world: 7,
    name: "Hammer Hall",
    boss: false,
    reward: 425,
    timeLimit: 67,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 444, atk: 72, spd: 0.95, range: 1, name: "Pillager" },
      { kind: "grunt", count: 8, hp: 339, atk: 59, spd: 1.09, range: 2, name: "Archer" },
      { kind: "grunt", count: 1, hp: 1697, atk: 131, spd: 0.8, range: 1, name: "Elite", splash: false }
    ],
    win: { type: "clear" }
  },
  {
    id: 67,
    world: 7,
    name: "Molten Press",
    boss: false,
    reward: 431,
    timeLimit: 67,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 11, hp: 449, atk: 73, spd: 0.98, range: 1, name: "Raider" }],
    win: { type: "clear" }
  },
  {
    id: 68,
    world: 7,
    name: "Steel Vault",
    boss: false,
    reward: 437,
    timeLimit: 67,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 455, atk: 74, spd: 1.01, range: 1, name: "Brute" },
      { kind: "grunt", count: 8, hp: 348, atk: 60, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 69,
    world: 7,
    name: "Foundry Throne",
    boss: false,
    reward: 443,
    timeLimit: 67,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 461, atk: 75, spd: 1.04, range: 1, name: "Marauder" },
      { kind: "grunt", count: 7, hp: 353, atk: 61, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 3, hp: 949, atk: 108, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 70,
    world: 7,
    name: "Forge Colossus",
    boss: true,
    reward: 529,
    timeLimit: 77,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 3, hp: 481, atk: 82, spd: 1, range: 1, name: "Guard" },
      { kind: "boss", count: 1, hp: 4212, atk: 178, spd: 0.67, range: 1, name: "Forge Colossus", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 71,
    world: 8,
    name: "Dust Path",
    boss: false,
    reward: 455,
    timeLimit: 69,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 473, atk: 76, spd: 0.95, range: 1, name: "Savage" },
      { kind: "grunt", count: 7, hp: 361, atk: 63, spd: 1.1300000000000001, range: 2, name: "Slinger" },
      { kind: "grunt", count: 1, hp: 1807, atk: 139, spd: 0.8, range: 1, name: "Elite", splash: false }
    ],
    win: { type: "clear" }
  },
  {
    id: 72,
    world: 8,
    name: "Rib Gate",
    boss: false,
    reward: 461,
    timeLimit: 69,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 478, atk: 77, spd: 0.98, range: 1, name: "Pillager" },
      { kind: "grunt", count: 8, hp: 366, atk: 63, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 73,
    world: 8,
    name: "Skull Dune",
    boss: false,
    reward: 467,
    timeLimit: 69,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 484, atk: 78, spd: 1.01, range: 1, name: "Raider" },
      { kind: "grunt", count: 3, hp: 997, atk: 114, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 74,
    world: 8,
    name: "Boneyard",
    boss: false,
    reward: 473,
    timeLimit: 69,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 490, atk: 79, spd: 1.04, range: 1, name: "Brute" },
      { kind: "grunt", count: 8, hp: 375, atk: 65, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 75,
    world: 8,
    name: "Fossil Pass",
    boss: false,
    reward: 479,
    timeLimit: 69,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 496, atk: 80, spd: 1.0699999999999998, range: 1, name: "Marauder" },
      { kind: "grunt", count: 8, hp: 379, atk: 66, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 76,
    world: 8,
    name: "Tomb Steps",
    boss: false,
    reward: 485,
    timeLimit: 69,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 502, atk: 81, spd: 0.95, range: 1, name: "Bandit" },
      { kind: "grunt", count: 1, hp: 1918, atk: 148, spd: 0.8, range: 1, name: "Elite", splash: false }
    ],
    win: { type: "clear" }
  },
  {
    id: 77,
    world: 8,
    name: "Crypt Yard",
    boss: false,
    reward: 491,
    timeLimit: 69,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 507, atk: 82, spd: 0.98, range: 1, name: "Savage" },
      { kind: "grunt", count: 8, hp: 388, atk: 67, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 4, hp: 1044, atk: 119, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 78,
    world: 8,
    name: "Ashen Vault",
    boss: false,
    reward: 497,
    timeLimit: 69,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 513, atk: 83, spd: 1.01, range: 1, name: "Pillager" },
      { kind: "grunt", count: 8, hp: 392, atk: 68, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 79,
    world: 8,
    name: "Bone Throne",
    boss: false,
    reward: 503,
    timeLimit: 69,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 12, hp: 519, atk: 84, spd: 1.04, range: 1, name: "Raider" }],
    win: { type: "clear" }
  },
  {
    id: 80,
    world: 8,
    name: "Bone Dragon",
    boss: true,
    reward: 589,
    timeLimit: 79,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 4, hp: 540, atk: 93, spd: 1, range: 1, name: "Guard" },
      { kind: "boss", count: 1, hp: 4854, atk: 201, spd: 0.67, range: 1, name: "Bone Dragon", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 81,
    world: 9,
    name: "Cloud Step",
    boss: false,
    reward: 515,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 530, atk: 86, spd: 0.95, range: 1, name: "Marauder" },
      { kind: "grunt", count: 8, hp: 406, atk: 70, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 4, hp: 1092, atk: 125, spd: 0.75, range: 1, name: "Ogre" },
      { kind: "grunt", count: 1, hp: 2028, atk: 156, spd: 0.8, range: 1, name: "Elite", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 82,
    world: 9,
    name: "Gale Gate",
    boss: false,
    reward: 521,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 12, hp: 536, atk: 87, spd: 0.98, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 83,
    world: 9,
    name: "Star Dock",
    boss: false,
    reward: 527,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 542, atk: 88, spd: 1.01, range: 1, name: "Savage" },
      { kind: "grunt", count: 8, hp: 414, atk: 72, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 84,
    world: 9,
    name: "Nimbus Yard",
    boss: false,
    reward: 533,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 548, atk: 89, spd: 1.04, range: 1, name: "Pillager" },
      { kind: "grunt", count: 8, hp: 419, atk: 72, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 85,
    world: 9,
    name: "Zephyr Pass",
    boss: false,
    reward: 539,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 554, atk: 90, spd: 1.0699999999999998, range: 1, name: "Raider" },
      { kind: "grunt", count: 4, hp: 1140, atk: 130, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 86,
    world: 9,
    name: "Sun Bridge",
    boss: false,
    reward: 545,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 559, atk: 90, spd: 0.95, range: 1, name: "Brute" },
      { kind: "grunt", count: 8, hp: 428, atk: 74, spd: 1.09, range: 2, name: "Archer" },
      { kind: "grunt", count: 1, hp: 2139, atk: 165, spd: 0.8, range: 1, name: "Elite", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 87,
    world: 9,
    name: "Aerie Keep",
    boss: false,
    reward: 551,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 565, atk: 91, spd: 0.98, range: 1, name: "Marauder" },
      { kind: "grunt", count: 8, hp: 432, atk: 75, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 88,
    world: 9,
    name: "Comet Watch",
    boss: false,
    reward: 557,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 12, hp: 571, atk: 92, spd: 1.01, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 89,
    world: 9,
    name: "Sky Throne",
    boss: false,
    reward: 563,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 577, atk: 93, spd: 1.04, range: 1, name: "Savage" },
      { kind: "grunt", count: 8, hp: 441, atk: 76, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 4, hp: 1187, atk: 136, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 90,
    world: 9,
    name: "Sky Seraph",
    boss: true,
    reward: 649,
    timeLimit: 80,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 4, hp: 600, atk: 103, spd: 1, range: 1, name: "Guard" },
      { kind: "boss", count: 1, hp: 5523, atk: 223, spd: 0.67, range: 1, name: "Sky Seraph", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 91,
    world: 10,
    name: "Ember March",
    boss: false,
    reward: 575,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 588, atk: 95, spd: 0.95, range: 1, name: "Raider" },
      { kind: "grunt", count: 1, hp: 2249, atk: 173, spd: 0.8, range: 1, name: "Elite", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 92,
    world: 10,
    name: "Scale Gate",
    boss: false,
    reward: 581,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 594, atk: 96, spd: 0.98, range: 1, name: "Brute" },
      { kind: "grunt", count: 8, hp: 454, atk: 79, spd: 1.17, range: 2, name: "Imp" }
    ],
    win: { type: "clear" }
  },
  {
    id: 93,
    world: 10,
    name: "Drake Pass",
    boss: false,
    reward: 587,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 600, atk: 97, spd: 1.01, range: 1, name: "Marauder" },
      { kind: "grunt", count: 8, hp: 459, atk: 79, spd: 1.05, range: 2, name: "Scout" },
      { kind: "grunt", count: 4, hp: 1235, atk: 141, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 94,
    world: 10,
    name: "Cinder Nest",
    boss: false,
    reward: 593,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [{ kind: "grunt", count: 12, hp: 606, atk: 98, spd: 1.04, range: 1, name: "Bandit" }],
    win: { type: "clear" }
  },
  {
    id: 95,
    world: 10,
    name: "Flame Yard",
    boss: false,
    reward: 599,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 611, atk: 99, spd: 1.0699999999999998, range: 1, name: "Savage" },
      { kind: "grunt", count: 8, hp: 467, atk: 81, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 96,
    world: 10,
    name: "Wyrm Bridge",
    boss: false,
    reward: 605,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 617, atk: 100, spd: 0.95, range: 1, name: "Pillager" },
      { kind: "grunt", count: 8, hp: 472, atk: 82, spd: 1.17, range: 2, name: "Imp" },
      { kind: "grunt", count: 1, hp: 2360, atk: 182, spd: 0.8, range: 1, name: "Elite", splash: true }
    ],
    win: { type: "clear" }
  },
  {
    id: 97,
    world: 10,
    name: "Claw Keep",
    boss: false,
    reward: 611,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 2 },
      { type: "archer", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 623, atk: 101, spd: 0.98, range: 1, name: "Raider" },
      { kind: "grunt", count: 4, hp: 1282, atk: 147, spd: 0.75, range: 1, name: "Ogre" }
    ],
    win: { type: "clear" }
  },
  {
    id: 98,
    world: 10,
    name: "Inferno Vault",
    boss: false,
    reward: 617,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      { type: "giant", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 629, atk: 102, spd: 1.01, range: 1, name: "Brute" },
      { kind: "grunt", count: 8, hp: 481, atk: 83, spd: 1.09, range: 2, name: "Archer" }
    ],
    win: { type: "clear" }
  },
  {
    id: 99,
    world: 10,
    name: "Dragon Throne",
    boss: false,
    reward: 623,
    timeLimit: 70,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 2 },
      { type: "wizard", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 12, hp: 634, atk: 103, spd: 1.04, range: 1, name: "Marauder" },
      { kind: "grunt", count: 8, hp: 485, atk: 84, spd: 1.1300000000000001, range: 2, name: "Slinger" }
    ],
    win: { type: "clear" }
  },
  {
    id: 100,
    world: 10,
    name: "Elder Dragon",
    boss: true,
    reward: 709,
    timeLimit: 80,
    startTroops: [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "wizard", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "giant", tier: 1 },
      { type: "wizard", tier: 2 },
      { type: "barbarian", tier: 2 }
    ],
    waves: [
      { kind: "grunt", count: 4, hp: 659, atk: 113, spd: 1, range: 1, name: "Guard" },
      { kind: "boss", count: 1, hp: 6218, atk: 245, spd: 0.67, range: 1, name: "Elder Dragon", splash: true }
    ],
    win: { type: "clear" }
  }
];
const LEVEL_COUNT = LEVELS.length;

function hashSeed(n) {
  let x = (Number(n) || 1) | 0;
  x ^= x >>> 16; x = Math.imul(x, 0x45d9f3b);
  x ^= x >>> 16; x = Math.imul(x, 0x45d9f3b);
  x ^= x >>> 16;
  return x >>> 0;
}
function rng(seed) {
  let s = hashSeed(seed) || 1;
  return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; };
}
function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }

function generateEndlessLevel(n) {
  const id = Math.max(MAX_PREDEFINED + 1, Math.floor(n));
  const i = id - 1; // 0-based
  const r = rng(id * 97 + 733);
  const world = 10 + Math.ceil((id - MAX_PREDEFINED) / 10); // virtual endless world
  const boss = (id % 10 === 0);
  const base = 1 + i * 0.085 + (id - MAX_PREDEFINED) * 0.01;
  const namesA = ["Rift", "Void", "Chaos", "Astral", "Doom", "Mythic", "Eclipse", "Abyss", "Nova", "Omega"];
  const namesB = ["Front", "Breach", "March", "Siege", "Hunt", "Clash", "Storm", "Wake", "Rift", "Crown"];
  const name = (boss ? "Endless Boss: " : "Endless ") + pick(r, namesA) + " " + pick(r, namesB) + " " + id;
  // start troops: deterministic mix, grows slightly
  const startTroops = [
    { type: "barbarian", tier: 1 }, { type: "archer", tier: 1 }, { type: "giant", tier: 1 },
    { type: "barbarian", tier: 1 }, { type: "archer", tier: 1 }, { type: "wizard", tier: 1 },
    { type: pick(r, TROOP_KEYS), tier: 1 }, { type: pick(r, TROOP_KEYS), tier: 1 },
    { type: pick(r, TROOP_KEYS), tier: 1 }, { type: pick(r, TROOP_KEYS), tier: 1 },
    { type: pick(r, TROOP_KEYS), tier: 2 }, { type: pick(r, TROOP_KEYS), tier: 2 },
    { type: pick(r, TROOP_KEYS), tier: 2 }, { type: pick(r, TROOP_KEYS), tier: 3 },
  ];
  const waves = [];
  if (boss) {
    const adds = 2 + Math.floor(r() * 3);
    waves.push({ kind: "grunt", count: adds, hp: Math.round(80 * base), atk: Math.round(14 * base), spd: 1.0, range: 1, name: "Elite Guard" });
    waves.push({ kind: "boss", count: 1, hp: Math.round(6000 * base), atk: Math.round(240 * base), spd: 0.7, range: 1, name: "Endless Titan " + id, splash: true });
  } else {
    const countA = Math.min(14, 8 + Math.floor(r() * 5) + Math.floor((id - MAX_PREDEFINED) / 20));
    const countB = Math.min(10, 4 + Math.floor(r() * 4));
    waves.push({ kind: "grunt", count: countA, hp: Math.round(72 * base), atk: Math.round(12 * base), spd: 0.95 + r() * 0.2, range: 1, name: pick(r, ["Raider", "Brute", "Marauder", "Bandit", "Savage", "Pillager"]) });
    waves.push({ kind: "grunt", count: countB, hp: Math.round(56 * base), atk: Math.round(10 * base), spd: 1.05 + r() * 0.2, range: 2, name: pick(r, ["Scout", "Archer", "Slinger", "Imp"]) });
    if (r() > 0.45) waves.push({ kind: "grunt", count: Math.min(5, 1 + Math.floor(r() * 3)), hp: Math.round(160 * base), atk: Math.round(18 * base), spd: 0.78, range: 1, name: pick(r, ["Ogre", "Brute", "Golem", "Knight"]) });
    if (r() > 0.7) waves.push({ kind: "grunt", count: 1, hp: Math.round(320 * base), atk: Math.round(24 * base), spd: 0.82, range: 1, name: "Elite", splash: id > 130 });
  }
  const timeLimit = boss ? 85 : 70;
  const reward = 120 + Math.floor((id - MAX_PREDEFINED) * 8) + (boss ? 120 : 0);
  return { id, world, name, boss, reward, timeLimit, startTroops, waves, win: { type: "clear" }, endless: true };
}

function getLevelDef(n) {
  const id = Math.max(1, Math.floor(Number(n) || 1));
  if (id <= MAX_PREDEFINED) return LEVELS[id - 1];
  return generateEndlessLevel(id);
}

const GAME_CSS = `
.cq{--cq-bg:#0f172a;--cq-panel:#111827;--cq-line:#334155;--cq-ink:#e2e8f0;--cq-mut:#94a3b8;--cq-acc:#f59e0b;--cq-good:#22c55e;--cq-bad:#ef4444}
.cq .cq-board{position:relative;display:flex;flex-direction:column;gap:10px;padding:58px 10px 10px;min-height:420px;box-sizing:border-box;overflow:hidden}
.cq .gui-board-top{z-index:3}
.cq .gui-ov{z-index:4}
.cq.game-fill > .game-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(72dvh,640px)}
.cq .cq-wrap{display:flex;flex-direction:column;gap:10px;min-height:0;flex:1}
.cq .cq-status{display:flex;flex-wrap:wrap;gap:8px;align-items:center;color:var(--gui-muted,var(--cq-mut));font:600 12px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace}
.cq .cq-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border:1px solid var(--gui-line,var(--cq-line));border-radius:999px;background:var(--gui-surface-soft,rgba(255,255,255,.04));color:var(--gui-ink,var(--cq-ink));white-space:nowrap}
.cq .cq-pill b{color:var(--gui-accent,var(--cq-acc))}
.cq .cq-arena{display:grid;grid-template-columns:1fr 1fr;gap:10px;min-height:110px}
.cq .cq-side{border:1px solid var(--gui-line,var(--cq-line));border-radius:12px;padding:8px;background:var(--gui-surface-soft,rgba(255,255,255,.03))}
.cq .cq-side h4{margin:0 0 6px;font:700 11px/1 ui-monospace,monospace;letter-spacing:.08em;color:var(--gui-muted,var(--cq-mut));text-transform:uppercase}
.cq .cq-units{display:flex;flex-wrap:wrap;gap:6px;min-height:52px;align-content:flex-start}
.cq .cq-unit{position:relative;width:48px;height:48px;border-radius:10px;border:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;align-items:center;justify-content:center;font:700 10px/1 ui-monospace,monospace;color:#fff;box-shadow:inset 0 -10px 18px rgba(0,0,0,.2)}
.cq .cq-unit small{font-size:8px;opacity:.85;margin-top:2px}
.cq .cq-hp{position:absolute;left:4px;right:4px;bottom:3px;height:4px;border-radius:999px;background:rgba(0,0,0,.35);overflow:hidden}
.cq .cq-hp i{display:block;height:100%;background:#22c55e}
.cq .cq-unit.dead{opacity:.25;filter:grayscale(.8)}
.cq .cq-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;width:min(100%,520px);margin:0 auto}
.cq .cq-cell{position:relative;aspect-ratio:1/1;border:1px dashed var(--gui-line,var(--cq-line));border-radius:12px;background:var(--gui-surface-soft,rgba(255,255,255,.02));display:flex;align-items:center;justify-content:center;user-select:none;touch-action:none;overflow:hidden}
.cq .cq-cell.sel{outline:2px solid var(--gui-accent,var(--cq-acc));outline-offset:1px}
.cq .cq-cell.target{border-color:var(--gui-accent,var(--cq-acc));background:rgba(245,158,11,.12)}
.cq .cq-cell.drop{background:rgba(56,189,248,.12);border-color:#38bdf8}
.cq .cq-card{width:calc(100% - 8px);height:calc(100% - 8px);border-radius:10px;border:1px solid rgba(255,255,255,.16);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;color:#fff;font:700 11px/1 ui-monospace,monospace;cursor:grab;box-shadow:0 4px 12px rgba(0,0,0,.2)}
.cq .cq-card:active{cursor:grabbing}
.cq .cq-card .cq-tier{font-size:9px;opacity:.9}
.cq .cq-card .cq-role{font-size:8px;opacity:.75}
.cq .cq-barb{background:linear-gradient(180deg,#fb923c,#ea580c)}
.cq .cq-arch{background:linear-gradient(180deg,#4ade80,#16a34a)}
.cq .cq-giant{background:linear-gradient(180deg,#a78bfa,#7c3aed)}
.cq .cq-wiz{background:linear-gradient(180deg,#67e8f9,#0284c7)}
.cq .cq-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.cq .cq-actions .gui-btn{min-width:110px}
.cq .cq-note{margin:0;text-align:center;font:600 12px/1.5 ui-monospace,monospace;color:var(--gui-muted,var(--cq-mut))}
.cq .cq-map{display:grid;gap:8px}
.cq .cq-world{border:1px solid var(--gui-line,var(--cq-line));border-radius:12px;padding:10px;background:var(--gui-surface-soft,rgba(255,255,255,.02))}
.cq .cq-world h4{margin:0 0 8px;font:700 11px/1 ui-monospace,monospace;letter-spacing:.08em;color:var(--gui-muted,var(--cq-mut));text-transform:uppercase}
.cq .cq-levels{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.cq .cq-lvl{padding:10px 8px;border:1px solid var(--gui-line,var(--cq-line));border-radius:10px;background:var(--gui-surface,#111827);color:var(--gui-ink,var(--cq-ink));font:700 11px/1.2 ui-monospace,monospace;cursor:pointer;text-align:center}
.cq .cq-lvl[disabled]{opacity:.45;cursor:not-allowed}
.cq .cq-lvl .cq-stars{display:block;margin-top:4px;color:#f59e0b;font-size:11px;min-height:14px}
.cq .cq-lvl .cq-lname{display:block;margin-top:4px;font-weight:600;font-size:10px;color:var(--gui-muted,var(--cq-mut));line-height:1.3}
.cq .cq-lvl.is-cur{border-color:var(--gui-accent,var(--cq-acc));box-shadow:0 0 0 1px var(--gui-accent,var(--cq-acc))}
.cq .cq-banner{padding:10px 12px;border-radius:12px;border:1px solid var(--gui-line,var(--cq-line));background:var(--gui-surface-soft,rgba(255,255,255,.03));font:600 12px/1.5 ui-monospace,monospace;color:var(--gui-ink,var(--cq-ink))}
.cq .cq-banner.win{border-color:rgba(34,197,94,.45)}
.cq .cq-banner.lose{border-color:rgba(239,68,68,.45)}
.cq .cq-float{position:absolute;right:12px;top:64px;padding:4px 8px;border-radius:999px;background:rgba(245,158,11,.18);color:#fbbf24;font:700 11px/1 ui-monospace,monospace;pointer-events:none;opacity:0;transform:translateY(0);transition:opacity .2s,transform .2s}
.cq .cq-float.show{opacity:1;transform:translateY(-4px)}
@media (max-width:640px){
.cq .cq-board{padding-top:56px;min-height:360px}
.cq .cq-arena{grid-template-columns:1fr;min-height:0}
.cq .cq-unit{width:42px;height:42px}
.cq .cq-grid{gap:6px}
.cq .cq-actions .gui-btn{min-width:0;flex:1}
}
`;
export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { onExit = () => {}, category = META.category } = context;

  const ui = createGameShell(root, {
    prefix: "cq",
    category,
    hud: {},
    info: [],
    controls: [
      { label: "Recruit", icon: "plus", attrs: { "data-act": "recruit" } },
      { label: "Battle", icon: "swords", attrs: { "data-act": "battle" }, variant: "primary" },
      { label: "Map", icon: "map", attrs: { "data-act": "map" } },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const wrap = mk("div", { class: "cq-wrap", "data-wrap": "" }, board);
        const status = mk("div", { class: "cq-status", "data-status": "" }, wrap);
        const arena = mk("div", { class: "cq-arena", "data-arena": "" }, wrap);
        const pSide = mk("div", { class: "cq-side" }, arena);
        mk("h4", { text: "Your Army" }, pSide);
        mk("div", { class: "cq-units", "data-punits": "" }, pSide);
        const eSide = mk("div", { class: "cq-side" }, arena);
        mk("h4", { text: "Enemies" }, eSide);
        mk("div", { class: "cq-units", "data-eunits": "" }, eSide);
        const grid = mk("div", { class: "cq-grid", "data-grid": "", role: "grid", "aria-label": "Troop grid" }, wrap);
        for (let i = 0; i < COLS * ROWS; i++) {
          const cell = mk("button", { type: "button", class: "cq-cell", "data-cell": String(i), "aria-label": `Cell ${i + 1}` }, grid);
          cell.dataset.idx = String(i);
        }
        const note = mk("p", { class: "cq-note", "data-note": "" }, wrap);
        const float = mk("div", { class: "cq-float", "data-float": "" }, board);
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close",
        closeAction: "help-close",
        sections: [
          { title: "Goal", items: ["Merge troops, build a stronger army, and defeat all enemies before the timer ends across 100 handcrafted campaign levels."] },
          { title: "Deploy", items: ["Drag a troop onto an identical troop of the same tier to merge.", "Merges create the next tier up to Tier 4.", "Tap Recruit to add random Tier 1 troops to empty slots.", "Press Battle when your army is ready."] },
          { title: "Combo & Battle", items: ["Merge within 3 seconds to build combo: +20% attack per level, max x5.", "Battles are automatic. Troops target nearest enemies.", "Every 10th level is a boss. Clear Level 100 to unlock endless mode (101+)."] },
        ],
        note: "Press H to reopen this guide. C opens cheats.",
        primary: "Got it",
        primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close",
        closeAction: "cheat-close",
        cardActions: [
          { key: "cheatact", value: "coins", label: "+500 Coins" },
          { key: "cheatact", value: "spawn", label: "Spawn High Tier" },
          { key: "cheatact", value: "refill", label: "Refill Grid" },
          { key: "cheatact", value: "win", label: "Instant Win" },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume",
        primaryAction: "resume",
      },
      over: {
        title: "Battle Result",
        stats: [
          { label: "Stars", key: "stars", value: "0" },
          { label: "Coins", key: "coins", value: "0" },
          { label: "Score", key: "score", value: "0" },
        ],
        primary: "Continue",
        primaryAction: "over-primary",
        actions: [{ label: "Map", attrs: ' data-act="map"' }],
      },
    },
  });

  const $ = (s, r = root) => r.querySelector(s);
  const $$ = (s, r = root) => Array.from(r.querySelectorAll(s));
  const wrap = $("[data-wrap]");
  const statusEl = $("[data-status]");
  const pUnitsEl = $("[data-punits]");
  const eUnitsEl = $("[data-eunits]");
  const gridEl = $("[data-grid]");
  const noteEl = $("[data-note]");
  const floatEl = $("[data-float]");
  const cellEls = $$("[data-cell]");

  let save = loadSave();
  clearLegacyProgress();
  let screen = "map"; // map | play
  let levelId = Math.max(1, save.unlocked || 1);
  let grid = emptyGrid();
  let phase = "deploy"; // deploy | battle | win | lose
  let combo = 0;
  let maxCombo = 0;
  let lastMergeAt = 0;
  let battleTime = BATTLE_LIMIT;
  let battleTick = 0;
  let timerId = 0;
  let battleUnits = { player: [], enemy: [] };
  let sel = -1;
  let dragIdx = -1;
  let floatTimer = 0;
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;
  let overOpen = false;
  let lastResult = null;
  let seenTutorial = !!save.tutorialSeen;

  function loadSave() {
    try {
      // versioned key: ignore legacy unversioned/random progress
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { schema: SAVE_SCHEMA, coins: 0, unlocked: 1, stars: {}, best: 0, tutorialSeen: false };
      const s = JSON.parse(raw);
      if (!s || s.schema !== SAVE_SCHEMA) {
        return { schema: SAVE_SCHEMA, coins: 0, unlocked: 1, stars: {}, best: 0, tutorialSeen: false };
      }
      return {
        schema: SAVE_SCHEMA,
        coins: Number(s.coins) || 0,
        unlocked: Math.max(1, Math.floor(Number(s.unlocked) || 1)),
        stars: s && typeof s.stars === "object" && s.stars ? s.stars : {},
        best: Number(s.best) || 0,
        tutorialSeen: !!s.tutorialSeen,
      };
    } catch {
      return { schema: SAVE_SCHEMA, coins: 0, unlocked: 1, stars: {}, best: 0, tutorialSeen: false };
    }
  }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...save, schema: SAVE_SCHEMA })); } catch {}
  }
  function clearLegacyProgress() {
    try { for (const k of LEGACY_SAVE_KEYS) localStorage.removeItem(k); } catch {}
  }
  function emptyGrid() { return Array(COLS * ROWS).fill(null); }
  function levelById(id) { return getLevelDef(id); }
  function starsText(n) { const k = Math.max(0, Math.min(3, Number(n) || 0)); return "★".repeat(k) + "☆".repeat(3 - k); }
  function armyPower() {
    let p = 0;
    for (const c of grid) if (c) p += troopPower(c.type, c.tier);
    return p;
  }
  function troopPower(type, tier) {
    const t = TROOPS[type]; const m = Math.pow(2, tier - 1);
    return Math.round((t.hp * 0.6 + t.atk * 2.2) * m);
  }
  function comboMult() { return 1 + Math.min(COMBO_MAX, combo) * 0.2; }
  function showFloat(msg) {
    floatEl.textContent = msg;
    floatEl.classList.add("show");
    clearTimeout(floatTimer);
    floatTimer = setTimeout(() => floatEl.classList.remove("show"), 900);
  }

  function setHud() {
    const lv = levelById(levelId);
    const worldIdx = lv.id <= MAX_PREDEFINED ? (((lv.id - 1) % 10) + 1) : (lv.id - MAX_PREDEFINED);
    ui.setChip("turn", screen === "map" ? "Map" : (phase === "deploy" ? (lv.id > MAX_PREDEFINED ? `E${worldIdx}` : `W${lv.world}-${worldIdx}`) : phase === "battle" ? "Battle" : phase.toUpperCase()));
    ui.setChip("gold", save.coins);
    ui.setChip("score", screen === "play" ? armyPower() : (save.best || 0));
    ui.setChip("best", save.best || 0);
  }

  function renderMap() {
    screen = "map";
    phase = "deploy";
    stopBattle();
    overOpen = false; ui.hide("over");
    wrap.dataset.screen = "map";
    statusEl.innerHTML = "";
    pUnitsEl.innerHTML = ""; eUnitsEl.innerHTML = "";
    gridEl.style.display = "none";
    noteEl.textContent = "Pick a level. Merge troops, then press Battle. 100 handcrafted levels, then endless from 101+.";
    // Build map in statusEl
    const map = document.createElement("div");
    map.className = "cq-map";
    for (const w of WORLDS) {
      const worldLevels = LEVELS.filter(x => x.world === w.id);
      const unlockedInWorld = worldLevels.some(lv => lv.id <= save.unlocked);
      const wb = document.createElement("div");
      wb.className = "cq-world";
      const h = document.createElement("h4");
      const cleared = worldLevels.filter(lv => (save.stars[String(lv.id)] || 0) > 0).length;
      h.textContent = `World ${w.id}: ${w.name} (${cleared}/${worldLevels.length})`;
      wb.appendChild(h);
      const lvls = document.createElement("div");
      lvls.className = "cq-levels";
      for (const lv of worldLevels) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cq-lvl" + (lv.id === levelId ? " is-cur" : "");
        btn.dataset.act = "start-level";
        btn.dataset.level = String(lv.id);
        const locked = lv.id > save.unlocked;
        btn.disabled = locked;
        const st = save.stars[String(lv.id)] || 0;
        btn.innerHTML = `<span>Lv ${lv.id}${lv.boss ? " B" : ""}</span><span class="cq-stars">${locked ? "🔒" : starsText(st)}</span><span class="cq-lname">${lv.name}</span>`;
        lvls.appendChild(btn);
      }
      wb.appendChild(lvls);
      if (!unlockedInWorld && w.id > Math.ceil(Math.min(save.unlocked, MAX_PREDEFINED) / 10) + 1) {
        wb.style.opacity = "0.65";
      }
      map.appendChild(wb);
    }
    // Endless entry
    const endW = document.createElement("div");
    endW.className = "cq-world";
    const endH = document.createElement("h4");
    endH.textContent = "Endless (101+)";
    endW.appendChild(endH);
    const endRow = document.createElement("div");
    endRow.className = "cq-levels";
    const endlessUnlocked = save.unlocked > MAX_PREDEFINED;
    const startEndless = Math.max(MAX_PREDEFINED + 1, save.unlocked > MAX_PREDEFINED ? save.unlocked : MAX_PREDEFINED + 1);
    const candidates = [];
    if (endlessUnlocked) {
      for (let k = 0; k < 3; k++) candidates.push(startEndless + k);
    } else {
      candidates.push(MAX_PREDEFINED + 1);
    }
    for (const id of candidates) {
      const lv = getLevelDef(id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cq-lvl" + (lv.id === levelId ? " is-cur" : "");
      btn.dataset.act = "start-level";
      btn.dataset.level = String(lv.id);
      const locked = lv.id > save.unlocked;
      btn.disabled = locked;
      const st = save.stars[String(lv.id)] || 0;
      btn.innerHTML = `<span>Lv ${lv.id}${lv.boss ? " B" : ""}</span><span class="cq-stars">${locked ? "🔒" : (st ? starsText(st) : "•")}</span><span class="cq-lname">${lv.name}</span>`;
      endRow.appendChild(btn);
    }
    endW.appendChild(endRow);
    const endNote = document.createElement("p");
    endNote.className = "cq-note";
    endNote.style.marginTop = "8px";
    endNote.textContent = endlessUnlocked ? "Endless mode: deterministic seeded levels keep scaling after 100." : "Clear Level 100 to unlock endless mode.";
    endW.appendChild(endNote);
    map.appendChild(endW);
    statusEl.appendChild(map);
    updateControls();
    setHud();
  }
  function startLevel(id) {
    levelId = Math.max(1, Math.min(9, Number(id) || 1));
    if (levelId > save.unlocked) levelId = save.unlocked;
    screen = "play";
    phase = "deploy";
    grid = emptyGrid();
    combo = 0; maxCombo = 0; lastMergeAt = 0;
    battleTime = BATTLE_LIMIT;
    battleUnits = { player: [], enemy: [] };
    sel = -1; dragIdx = -1; overOpen = false; lastResult = null;
    stopBattle();
    ui.hide("over");
    seedGrid();
    gridEl.style.display = "";
    if (!seenTutorial && levelId <= 2) {
      seenTutorial = true; save.tutorialSeen = true; persist();
      helpOpen = true; ui.show("help");
    }
    renderPlay();
  }

  function seedGrid() {
    // Start with a small set of T1 troops.
    const count = 6;
    for (let i = 0; i < count; i++) spawnRandomTroop(1);
  }
  function randomTroopType() { return TROOP_KEYS[Math.floor(Math.random() * TROOP_KEYS.length)]; }
  function spawnRandomTroop(tier) {
    const empties = [];
    for (let i = 0; i < grid.length; i++) if (!grid[i]) empties.push(i);
    if (!empties.length) return false;
    const idx = empties[Math.floor(Math.random() * empties.length)];
    grid[idx] = { type: randomTroopType(), tier: Math.max(1, Math.min(MAX_TIER, tier)) };
    return true;
  }
  function recruit() {
    if (screen !== "play" || phase !== "deploy") { showFloat("Recruit in deploy phase"); return; }
    let added = 0;
    for (let i = 0; i < 3; i++) if (spawnRandomTroop(1)) added++;
    if (!added) showFloat("Grid is full");
    else showFloat(`+${added} troops`);
    renderPlay();
  }

  function renderPlay() {
    const lv = levelById(levelId);
    statusEl.innerHTML = "";
    const info = document.createElement("div");
    info.className = "cq-banner";
    const worldName = (WORLDS[lv.world - 1] && WORLDS[lv.world - 1].name) || (lv.world > 10 ? "Endless Rift" : "Unknown");
    const modeLabel = lv.id > MAX_PREDEFINED ? "Endless" : ("World " + lv.world + " " + worldName);
    info.innerHTML = `<b>Lv ${lv.id}: ${lv.name}</b> ? ${modeLabel}` +
      ` ? ${lv.boss ? "Boss" : "Battle"} ? ${phase === "battle" ? `Time ${Math.ceil(battleTime)}s` : "Deploy phase"}` +
      ` ? Combo <b>x${Math.max(1, comboMult().toFixed(1).replace(/\.0$/, ""))}</b>`;
    statusEl.appendChild(info);
    renderArena();
    renderGrid();
    const hint = phase === "deploy"
      ? "Drag one troop onto the same type and tier to merge. Build combo by merging within 3 seconds."
      : phase === "battle"
      ? "Auto-battle in progress... Troops attack nearest enemies."
      : lastResult ? lastResult.msg : "";
    noteEl.textContent = hint;
    updateControls();
    setHud();
  }

  function renderArena() {
    pUnitsEl.innerHTML = "";
    eUnitsEl.innerHTML = "";
    const mkUnit = (u, side) => {
      const d = document.createElement("div");
      const t = u.type ? TROOPS[u.type] : null;
      d.className = "cq-unit" + (u.hp <= 0 ? " dead" : "") + (t ? ` ${t.cls}` : "");
      if (!t) d.style.background = "linear-gradient(180deg,#64748b,#334155)";
      const pct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
      d.innerHTML = `<span>${u.label}</span><small>${u.sub || ""}</small><span class="cq-hp"><i style="width:${pct}%"></i></span>`;
      d.title = `${u.name} ${Math.max(0, Math.ceil(u.hp))}/${u.maxHp}`;
      return d;
    };
    const pu = battleUnits.player.length ? battleUnits.player : grid.filter(Boolean).map(g => gridToBattleUnit(g));
    const eu = battleUnits.enemy.length ? battleUnits.enemy : previewEnemies();
    for (const u of pu) pUnitsEl.appendChild(mkUnit(u, "p"));
    for (const u of eu) eUnitsEl.appendChild(mkUnit(u, "e"));
  }

  function gridToBattleUnit(g) {
    const t = TROOPS[g.type];
    const m = Math.pow(2, g.tier - 1);
    return { name: t.name, label: t.name.slice(0, 3), sub: `T${g.tier}`, type: g.type, tier: g.tier, hp: Math.round(t.hp * m), maxHp: Math.round(t.hp * m), atk: Math.round(t.atk * m), spd: t.spd, range: t.range, splash: !!t.splash, cd: 0 };
  }
  function previewEnemies() {
    const lv = levelById(levelId);
    const arr = [];
    for (const w of lv.waves) {
      for (let i = 0; i < w.count; i++) {
        arr.push({ name: w.name, label: w.kind === "boss" ? "BOSS" : w.name.slice(0, 3), sub: w.kind === "boss" ? "Boss" : "", hp: w.hp, maxHp: w.hp, atk: w.atk, spd: w.spd, range: w.range, splash: !!w.splash, cd: 0 });
      }
    }
    return arr;
  }

  function renderGrid() {
    for (let i = 0; i < cellEls.length; i++) {
      const cell = cellEls[i];
      const g = grid[i];
      cell.className = "cq-cell" + (i === sel ? " sel" : "");
      cell.innerHTML = "";
      if (g) {
        const t = TROOPS[g.type];
        const card = document.createElement("div");
        card.className = `cq-card ${t.cls}`;
        card.draggable = phase === "deploy";
        card.dataset.idx = String(i);
        card.innerHTML = `<span>${t.name.slice(0, 3).toUpperCase()}</span><span class="cq-tier">Tier ${g.tier}</span><span class="cq-role">${t.role}</span>`;
        cell.appendChild(card);
      }
    }
  }
  function doMerge(from, to) {
    const a = grid[from], b = grid[to];
    if (!a || !b) return false;
    if (a.type !== b.type || a.tier !== b.tier || a.tier >= MAX_TIER) return false;
    const now = Date.now();
    if (lastMergeAt && (now - lastMergeAt) <= COMBO_WINDOW) combo = Math.min(COMBO_MAX, combo + 1);
    else combo = 1;
    lastMergeAt = now;
    maxCombo = Math.max(maxCombo, combo);
    grid[to] = { type: a.type, tier: a.tier + 1 };
    grid[from] = null;
    sel = -1;
    showFloat(`Merge! T${a.tier + 1} x${comboMult().toFixed(1).replace(/\.0$/, "")}`);
    renderPlay();
    return true;
  }
  function doMoveOrSwap(from, to) {
    if (from === to) { sel = -1; renderGrid(); return; }
    const a = grid[from], b = grid[to];
    if (!a) return;
    if (b && a.type === b.type && a.tier === b.tier && a.tier < MAX_TIER) { doMerge(from, to); return; }
    // swap or move
    grid[to] = a;
    grid[from] = b;
    sel = -1;
    renderPlay();
  }

  function startBattle() {
    if (screen !== "play" || phase !== "deploy") return;
    const players = grid.filter(Boolean).map(gridToBattleUnit);
    if (!players.length) { showFloat("Add troops first"); return; }
    const lv = levelById(levelId);
    battleUnits.player = players;
    battleUnits.enemy = previewEnemies();
    phase = "battle";
    battleTime = Number(lv.timeLimit) || BATTLE_LIMIT;
    battleTick = 0;
    sel = -1;
    lastMergeAt = 0; // combo frozen for battle bonus
    renderPlay();
    stopBattle();
    timerId = setInterval(tickBattle, 250);
  }

  function stopBattle() {
    if (timerId) { clearInterval(timerId); timerId = 0; }
  }

  function alive(arr) { return arr.filter(u => u.hp > 0); }
  function tickBattle() {
    if (phase !== "battle" || paused || helpOpen || cheatsOpen || overOpen) return;
    battleTime -= 0.25;
    if (battleTime < 0) battleTime = 0;
    const dt = 0.25;
    const pAlive = alive(battleUnits.player);
    const eAlive = alive(battleUnits.enemy);
    // attacks
    for (const u of pAlive) {
      u.cd -= dt;
      if (u.cd > 0) continue;
      const targets = alive(battleUnits.enemy);
      if (!targets.length) break;
      const dmg = Math.round(u.atk * comboMult());
      const t = targets[0];
      t.hp -= dmg;
      if (u.splash && targets[1]) targets[1].hp -= Math.round(dmg * 0.55);
      u.cd = 1 / Math.max(0.3, u.spd);
    }
    for (const u of eAlive) {
      u.cd -= dt;
      if (u.cd > 0) continue;
      const targets = alive(battleUnits.player);
      if (!targets.length) break;
      const t = targets[0];
      t.hp -= u.atk;
      if (u.splash && targets[1]) targets[1].hp -= Math.round(u.atk * 0.55);
      u.cd = 1 / Math.max(0.3, u.spd);
    }
    for (const u of battleUnits.player) if (u.hp < 0) u.hp = 0;
    for (const u of battleUnits.enemy) if (u.hp < 0) u.hp = 0;

    const pLeft = alive(battleUnits.player).length;
    const eLeft = alive(battleUnits.enemy).length;
    if (eLeft <= 0) { endBattle(true); return; }
    if (pLeft <= 0 || battleTime <= 0) { endBattle(false); return; }
    renderPlay();
  }

  function endBattle(win) {
    stopBattle();
    const lv = levelById(levelId);
    const pTotal = battleUnits.player.length || 1;
    const pLeft = alive(battleUnits.player).length;
    let stars = 0;
    let coins = 0;
    let scoreGain = 0;
    if (win) {
      stars = 1;
      if (pLeft > pTotal * 0.5) stars = 2;
      if (maxCombo >= 3) stars = 3;
      coins = lv.reward + pLeft * 5 + maxCombo * 8;
      scoreGain = armyPower() + coins + stars * 50;
      const key = String(lv.id);
      save.stars[key] = Math.max(save.stars[key] || 0, stars);
      save.coins += coins;
      // Unlock next level (no cap; 101+ endless continues)
      save.unlocked = Math.max(save.unlocked, lv.id + 1);
      save.best = Math.max(save.best || 0, scoreGain);
      persist();
      phase = "win";
      const clearedMsg = lv.id === MAX_PREDEFINED ? " Level 100 cleared! Endless mode unlocked." : "";
      lastResult = { win: true, stars, coins, scoreGain, msg: `Victory! ${starsText(stars)} +${coins} coins.${clearedMsg}` };
    } else {
      coins = Math.max(5, Math.floor(lv.reward * 0.15));
      scoreGain = Math.max(0, armyPower());
      save.coins += coins;
      save.best = Math.max(save.best || 0, scoreGain);
      persist();
      phase = "lose";
      const reason = battleTime <= 0 ? "Time ran out." : "Your army was defeated.";
      lastResult = { win: false, stars: 0, coins, scoreGain, msg: `${reason} Try merging to higher tiers before battle.` };
    }
    showOver(lastResult);
    renderPlay();
  }

  function showOver(res) {
    overOpen = true;
    const t = $("[data-ov='over'] .gui-head h3");
    if (t) t.textContent = res.win ? "Victory" : "Defeat";
    const setStat = (k, v) => { const el = $(`[data-ov='over'] [data-out='${k}']`); if (el) el.textContent = v; };
    setStat("stars", res.win ? starsText(res.stars) : "-");
    setStat("coins", `+${res.coins}`);
    setStat("score", res.scoreGain);
    const primary = $("[data-ov='over'] [data-ui-action='over-primary'], [data-ov='over'] [data-over-primary]");
    if (primary) {
      if (res.win) primary.textContent = (levelId >= MAX_PREDEFINED ? "Next Endless" : "Next Level");
      else primary.textContent = "Retry";
    }
    ui.show("over");
  }

  function onOverPrimary() {
    ui.hide("over"); overOpen = false;
    if (lastResult && lastResult.win) {
      // Continue campaign (including 100 -> 101+ endless)
      startLevel(levelId + 1);
    } else {
      startLevel(levelId);
    }
  }

  function closeOverlays() {
    helpOpen = false; cheatsOpen = false; paused = false;
    ui.hide("help"); ui.hide("cheats"); ui.hide("pause");
  }
  function toggleHelp(force) {
    helpOpen = typeof force === "boolean" ? force : !helpOpen;
    if (helpOpen) { cheatsOpen = false; paused = false; ui.hide("cheats"); ui.hide("pause"); ui.show("help"); }
    else ui.hide("help");
  }
  function toggleCheats(force) {
    cheatsOpen = typeof force === "boolean" ? force : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; paused = false; ui.hide("help"); ui.hide("pause"); ui.show("cheats"); }
    else ui.hide("cheats");
  }
  function togglePause(force) {
    if (screen !== "play") return;
    paused = typeof force === "boolean" ? force : !paused;
    if (paused) { helpOpen = false; cheatsOpen = false; ui.hide("help"); ui.hide("cheats"); ui.show("pause"); }
    else ui.hide("pause");
  }

  function updateControls() {
    const inPlay = screen === "play";
    const deploy = inPlay && phase === "deploy";
    const recruitBtn = $("[data-act='recruit']");
    const battleBtn = $("[data-act='battle']");
    if (recruitBtn) recruitBtn.disabled = !deploy;
    if (battleBtn) {
      battleBtn.disabled = !inPlay || phase === "battle";
      const label = battleBtn.querySelector(".gui-btn-label, span");
      if (label) label.textContent = phase === "battle" ? "Fighting" : "Battle";
    }
  }
  function onCellClick(idx) {
    if (screen !== "play" || phase !== "deploy" || paused || helpOpen || cheatsOpen || overOpen) return;
    const g = grid[idx];
    if (sel < 0) {
      if (g) { sel = idx; renderGrid(); }
      return;
    }
    if (sel === idx) { sel = -1; renderGrid(); return; }
    doMoveOrSwap(sel, idx);
  }

  function handleCheat(val) {
    if (val === "coins") { save.coins += 500; persist(); showFloat("+500 coins"); }
    else if (val === "spawn") {
      if (screen !== "play") startLevel(levelId);
      const empties = grid.map((g, i) => g ? -1 : i).filter(i => i >= 0);
      if (!empties.length) { showFloat("No empty slot"); }
      else {
        const idx = empties[Math.floor(Math.random() * empties.length)];
        const type = randomTroopType();
        grid[idx] = { type, tier: 4 };
        showFloat(`Spawned T4 ${TROOPS[type].name}`);
      }
    } else if (val === "refill") {
      if (screen !== "play") startLevel(levelId);
      for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = { type: randomTroopType(), tier: 1 };
      showFloat("Grid refilled");
    } else if (val === "win") {
      if (screen !== "play") startLevel(levelId);
      stopBattle();
      battleUnits.player = grid.filter(Boolean).map(gridToBattleUnit);
      if (!battleUnits.player.length) { spawnRandomTroop(2); battleUnits.player = grid.filter(Boolean).map(gridToBattleUnit); }
      battleUnits.enemy = [];
      phase = "battle";
      battleTime = Math.max(1, battleTime);
      maxCombo = Math.max(maxCombo, 3);
      endBattle(true);
      return;
    }
    if (screen === "play") renderPlay(); else { updateControls(); setHud(); }
  }

  function restart() {
    if (screen === "play") startLevel(levelId);
    else renderMap();
  }

  function onOverPrimary() {
    ui.hide("over"); overOpen = false;
    if (lastResult && lastResult.win) {
      if (levelId < 9) startLevel(levelId + 1);
      else renderMap();
    } else {
      startLevel(levelId);
    }
  }

  function handleClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;

    const cheatAct = t.closest("[data-cheatact]");
    if (cheatAct) { handleCheat(cheatAct.getAttribute("data-cheatact")); return; }

    const uiAct = t.closest("[data-ui-action]");
    if (uiAct) {
      const a = uiAct.getAttribute("data-ui-action");
      if (a === "help" || a === "help-close") { toggleHelp(a === "help" ? undefined : false); return; }
      if (a === "cheats" || a === "cheat-close") { toggleCheats(a === "cheats" ? undefined : false); return; }
      if (a === "pause" || a === "resume") { togglePause(a === "pause" ? undefined : false); return; }
      if (a === "restart") { restart(); return; }
      if (a === "exit") { onExit(); return; }
      if (a === "over-primary") { onOverPrimary(); return; }
    }

    const act = t.closest("[data-act]");
    if (act) {
      const a = act.getAttribute("data-act");
      if (a === "recruit") { recruit(); return; }
      if (a === "battle") { startBattle(); return; }
      if (a === "map") { ui.hide("over"); overOpen = false; renderMap(); return; }
      if (a === "start-level") { startLevel(Number(act.getAttribute("data-level") || 1)); return; }
    }

    const cell = t.closest("[data-cell]");
    if (cell) { onCellClick(Number(cell.getAttribute("data-cell"))); return; }
  }

  function onKey(e) {
    if (e.key === "Escape") {
      if (helpOpen) { toggleHelp(false); e.preventDefault(); return; }
      if (cheatsOpen) { toggleCheats(false); e.preventDefault(); return; }
      if (paused) { togglePause(false); e.preventDefault(); return; }
    }
    if (e.key === "h" || e.key === "H") { toggleHelp(); e.preventDefault(); return; }
    if (e.key === "c" || e.key === "C") { toggleCheats(); e.preventDefault(); return; }
    if (e.key === "p" || e.key === "P") { togglePause(); e.preventDefault(); return; }
    if (e.key === "r" || e.key === "R") { if (!helpOpen && !cheatsOpen) { restart(); e.preventDefault(); } return; }
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", onKey);

  renderMap();
  // Auto-show tutorial for first-time players
  if (!seenTutorial) { toggleHelp(true); }

  return {
    destroy() {
      stopBattle();
      clearTimeout(floatTimer);
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", onKey);
      removeGameStyle(META.id);
    },
  };
}
