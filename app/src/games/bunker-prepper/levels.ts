/*
 * Campaign data for bunker-prepper. Levels 1-100 are the handcrafted
 * scenarios from Gaming/bunker-prepper.js (extracted verbatim); 101+ reuses
 * the legacy deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import type { BunkerLevelData, EventKind, ResourceMap } from "./logic";

export const BUNKER_LEVELS = 100;

/* Ported from Gaming/bunker-prepper.js (LEVELS table). */
const LEGACY_LEVELS: BunkerLevelData[] = [
  { name: "First Shovel", days: 9, dig: 4, targets: { food: 8, wood: 6, metal: 4, stone: 4 }, startInv: { wood: 2, metal: 1, stone: 1, food: 6 }, start: { hunger: 10, energy: 100, health: 100 }, nodeMul: 1.25, events: ["calm", "calm", "windfall", "calm", "calm", "windfall", "calm", "calm"], seed: 1001 },
  { name: "Supply Basics", days: 9, dig: 4, targets: { food: 8, wood: 7, metal: 5, stone: 5 }, startInv: { wood: 1, metal: 1, stone: 1, food: 5 }, start: { hunger: 12, energy: 100, health: 100 }, nodeMul: 1.2, events: ["calm", "windfall", "calm", "calm", "windfall", "calm", "calm", "calm"], seed: 1002 },
  { name: "Wood First", days: 8, dig: 4, targets: { food: 9, wood: 8, metal: 5, stone: 5 }, startInv: { wood: 0, metal: 1, stone: 1, food: 5 }, start: { hunger: 12, energy: 100, health: 100 }, nodeMul: 1.2, events: ["calm", "calm", "calm", "windfall", "calm", "calm", "calm"], seed: 1003 },
  { name: "Stone Yard", days: 8, dig: 5, targets: { food: 9, wood: 8, metal: 5, stone: 7 }, startInv: { wood: 1, metal: 0, stone: 0, food: 5 }, start: { hunger: 14, energy: 100, health: 100 }, nodeMul: 1.18, events: ["calm", "windfall", "calm", "calm", "calm", "windfall", "calm"], seed: 1004 },
  { name: "Metal Hunt", days: 8, dig: 5, targets: { food: 10, wood: 8, metal: 7, stone: 6 }, startInv: { wood: 1, metal: 0, stone: 1, food: 5 }, start: { hunger: 14, energy: 100, health: 100 }, nodeMul: 1.15, events: ["calm", "calm", "windfall", "calm", "calm", "calm", "windfall"], seed: 1005 },
  { name: "First Raid", days: 8, dig: 5, targets: { food: 10, wood: 9, metal: 7, stone: 7 }, startInv: { wood: 1, metal: 0, stone: 1, food: 5 }, start: { hunger: 15, energy: 100, health: 100 }, nodeMul: 1.15, events: ["calm", "raid", "calm", "windfall", "calm", "calm", "calm"], seed: 1006 },
  { name: "Long Walk", days: 8, dig: 5, targets: { food: 10, wood: 9, metal: 7, stone: 7 }, startInv: { wood: 0, metal: 0, stone: 0, food: 5 }, start: { hunger: 15, energy: 100, health: 100 }, nodeMul: 1.18, events: ["calm", "calm", "calm", "windfall", "calm", "raid", "calm"], seed: 1007 },
  { name: "Pantry Plan", days: 8, dig: 5, targets: { food: 12, wood: 9, metal: 7, stone: 7 }, startInv: { wood: 1, metal: 1, stone: 1, food: 4 }, start: { hunger: 16, energy: 100, health: 100 }, nodeMul: 1.15, events: ["windfall", "calm", "calm", "calm", "raid", "calm", "calm"], seed: 1008 },
  { name: "Dusty Morning", days: 8, dig: 6, targets: { food: 11, wood: 10, metal: 8, stone: 8 }, startInv: { wood: 1, metal: 0, stone: 1, food: 4 }, start: { hunger: 16, energy: 100, health: 100 }, nodeMul: 1.12, events: ["calm", "calm", "storm", "calm", "windfall", "calm", "calm"], seed: 1009 },
  { name: "Ready Check", days: 8, dig: 6, targets: { food: 12, wood: 10, metal: 8, stone: 8 }, startInv: { wood: 0, metal: 0, stone: 0, food: 4 }, start: { hunger: 18, energy: 100, health: 100 }, nodeMul: 1.1, events: ["calm", "raid", "calm", "calm", "windfall", "calm", "storm"], seed: 1010 },
  { name: "Supply Run", days: 8, dig: 6, targets: { food: 12, wood: 10, metal: 8, stone: 8 }, startInv: { wood: 0, metal: 0, stone: 0, food: 4 }, start: { hunger: 18, energy: 100, health: 100 }, nodeMul: 1.08, events: ["calm", "windfall", "raid", "calm", "calm", "calm", "storm"], seed: 1011 },
  { name: "Scrap Shortage", days: 8, dig: 6, targets: { food: 12, wood: 10, metal: 9, stone: 8 }, startInv: { wood: 1, metal: 0, stone: 0, food: 4 }, start: { hunger: 18, energy: 100, health: 100 }, nodeMul: 1.08, events: ["raid", "calm", "calm", "windfall", "calm", "storm", "calm"], seed: 1012 },
  { name: "Heavy Stones", days: 8, dig: 6, targets: { food: 12, wood: 10, metal: 8, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 4 }, start: { hunger: 18, energy: 98, health: 100 }, nodeMul: 1.08, events: ["calm", "calm", "raid", "calm", "windfall", "calm", "storm"], seed: 1013 },
  { name: "Hungry Dawn", days: 8, dig: 6, targets: { food: 13, wood: 10, metal: 8, stone: 8 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 22, energy: 100, health: 100 }, nodeMul: 1.1, events: ["windfall", "calm", "calm", "raid", "calm", "calm", "storm"], seed: 1014 },
  { name: "Timber Crunch", days: 8, dig: 6, targets: { food: 12, wood: 12, metal: 8, stone: 8 }, startInv: { wood: 0, metal: 1, stone: 0, food: 4 }, start: { hunger: 18, energy: 100, health: 100 }, nodeMul: 1.06, events: ["calm", "raid", "windfall", "calm", "calm", "storm", "calm"], seed: 1015 },
  { name: "Double Trouble", days: 8, dig: 6, targets: { food: 12, wood: 10, metal: 9, stone: 9 }, startInv: { wood: 0, metal: 0, stone: 0, food: 4 }, start: { hunger: 20, energy: 100, health: 100 }, nodeMul: 1.06, events: ["raid", "calm", "calm", "raid", "windfall", "calm", "calm"], seed: 1016 },
  { name: "Cold Storage", days: 8, dig: 6, targets: { food: 13, wood: 11, metal: 8, stone: 9 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 20, energy: 100, health: 100 }, nodeMul: 1.06, events: ["calm", "storm", "calm", "windfall", "raid", "calm", "calm"], seed: 1017 },
  { name: "Ration Day", days: 7, dig: 6, targets: { food: 12, wood: 10, metal: 8, stone: 8 }, startInv: { wood: 0, metal: 0, stone: 0, food: 4 }, start: { hunger: 20, energy: 100, health: 100 }, nodeMul: 1.1, events: ["calm", "windfall", "calm", "raid", "calm", "storm"], seed: 1018 },
  { name: "Windy Yard", days: 7, dig: 6, targets: { food: 12, wood: 10, metal: 8, stone: 9 }, startInv: { wood: 0, metal: 0, stone: 0, food: 4 }, start: { hunger: 20, energy: 100, health: 100 }, nodeMul: 1.08, events: ["storm", "calm", "windfall", "calm", "raid", "calm"], seed: 1019 },
  { name: "Checkpoint", days: 7, dig: 6, targets: { food: 13, wood: 11, metal: 9, stone: 9 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 20, energy: 95, health: 100 }, nodeMul: 1.08, events: ["calm", "raid", "calm", "windfall", "storm", "calm"], seed: 1020 },
  { name: "Tight Schedule", days: 7, dig: 6, targets: { food: 13, wood: 11, metal: 9, stone: 9 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 22, energy: 100, health: 100 }, nodeMul: 1.05, events: ["raid", "calm", "windfall", "calm", "storm", "calm"], seed: 1021 },
  { name: "Cave Echo", days: 7, dig: 6, targets: { food: 13, wood: 11, metal: 9, stone: 9 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 22, energy: 100, health: 100 }, nodeMul: 1.05, events: ["calm", "cavein", "calm", "windfall", "raid", "calm"], seed: 1022 },
  { name: "Loose Soil", days: 7, dig: 7, targets: { food: 13, wood: 11, metal: 9, stone: 9 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 22, energy: 100, health: 100 }, nodeMul: 1.06, events: ["cavein", "calm", "raid", "calm", "windfall", "calm"], seed: 1023 },
  { name: "Night Nerves", days: 7, dig: 6, targets: { food: 13, wood: 12, metal: 9, stone: 9 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 22, energy: 95, health: 100 }, nodeMul: 1.04, events: ["storm", "calm", "raid", "calm", "windfall", "cavein"], seed: 1024 },
  { name: "Scavenger", days: 7, dig: 6, targets: { food: 14, wood: 11, metal: 10, stone: 9 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 100, health: 100 }, nodeMul: 1.05, events: ["calm", "raid", "windfall", "cavein", "calm", "storm"], seed: 1025 },
  { name: "Lean Pantry", days: 7, dig: 6, targets: { food: 14, wood: 12, metal: 9, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 100, health: 100 }, nodeMul: 1.08, events: ["windfall", "calm", "raid", "calm", "storm", "calm"], seed: 1026 },
  { name: "Rust & Dust", days: 7, dig: 7, targets: { food: 13, wood: 12, metal: 10, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 22, energy: 100, health: 100 }, nodeMul: 1.04, events: ["calm", "raid", "cavein", "calm", "windfall", "storm"], seed: 1027 },
  { name: "Double Raid", days: 7, dig: 6, targets: { food: 14, wood: 12, metal: 10, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 100, health: 100 }, nodeMul: 1.06, events: ["raid", "calm", "windfall", "raid", "calm", "storm"], seed: 1028 },
  { name: "Storm Watch", days: 7, dig: 6, targets: { food: 13, wood: 12, metal: 10, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 22, energy: 100, health: 100 }, nodeMul: 1.04, events: ["storm", "calm", "raid", "windfall", "storm", "calm"], seed: 1029 },
  { name: "Halfway Hut", days: 7, dig: 7, targets: { food: 14, wood: 12, metal: 10, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 95, health: 100 }, nodeMul: 1.04, events: ["calm", "cavein", "raid", "windfall", "calm", "storm"], seed: 1030 },
  { name: "Storm Season", days: 7, dig: 7, targets: { food: 14, wood: 12, metal: 10, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 100, health: 100 }, nodeMul: 1.03, events: ["storm", "calm", "raid", "calm", "storm", "windfall"], seed: 1031 },
  { name: "Wet Boots", days: 7, dig: 7, targets: { food: 14, wood: 12, metal: 11, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 100, health: 100 }, nodeMul: 1.03, events: ["calm", "storm", "windfall", "raid", "calm", "storm"], seed: 1032 },
  { name: "Hail Mary", days: 7, dig: 7, targets: { food: 15, wood: 12, metal: 10, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 100, health: 100 }, nodeMul: 1.05, events: ["storm", "raid", "calm", "windfall", "calm", "storm"], seed: 1033 },
  { name: "Flood Risk", days: 7, dig: 7, targets: { food: 14, wood: 13, metal: 10, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 95, health: 100 }, nodeMul: 1.02, events: ["calm", "storm", "cavein", "raid", "windfall", "calm"], seed: 1034 },
  { name: "Thunder Run", days: 7, dig: 7, targets: { food: 14, wood: 12, metal: 11, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 100, health: 100 }, nodeMul: 1.02, events: ["raid", "storm", "calm", "windfall", "storm", "calm"], seed: 1035 },
  { name: "Muddy Cache", days: 7, dig: 7, targets: { food: 15, wood: 13, metal: 10, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 100, health: 100 }, nodeMul: 1.04, events: ["calm", "cavein", "storm", "windfall", "raid", "calm"], seed: 1036 },
  { name: "Cracked Roof", days: 7, dig: 7, targets: { food: 14, wood: 13, metal: 11, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 95, health: 98 }, nodeMul: 1.02, events: ["storm", "calm", "raid", "cavein", "windfall", "storm"], seed: 1037 },
  { name: "Aftershock", days: 7, dig: 7, targets: { food: 15, wood: 12, metal: 11, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 100, health: 100 }, nodeMul: 1.03, events: ["cavein", "storm", "calm", "raid", "windfall", "calm"], seed: 1038 },
  { name: "Grey Skies", days: 6, dig: 7, targets: { food: 14, wood: 12, metal: 10, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 100, health: 100 }, nodeMul: 1.06, events: ["storm", "calm", "raid", "windfall", "storm"], seed: 1039 },
  { name: "Eye of Storm", days: 6, dig: 7, targets: { food: 14, wood: 13, metal: 11, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 95, health: 100 }, nodeMul: 1.04, events: ["calm", "storm", "raid", "windfall", "storm"], seed: 1040 },
  { name: "Raider Country", days: 7, dig: 7, targets: { food: 15, wood: 13, metal: 11, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 100, health: 100 }, nodeMul: 1.02, events: ["raid", "calm", "raid", "windfall", "calm", "storm"], seed: 1041 },
  { name: "Road Tax", days: 7, dig: 7, targets: { food: 15, wood: 13, metal: 11, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 100, health: 100 }, nodeMul: 1.03, events: ["calm", "raid", "calm", "raid", "windfall", "storm"], seed: 1042 },
  { name: "Ambush", days: 7, dig: 7, targets: { food: 15, wood: 13, metal: 12, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 100, health: 100 }, nodeMul: 1.02, events: ["raid", "raid", "calm", "windfall", "calm", "storm"], seed: 1043 },
  { name: "Noisy Night", days: 7, dig: 7, targets: { food: 15, wood: 14, metal: 11, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 95, health: 100 }, nodeMul: 1.02, events: ["calm", "raid", "storm", "raid", "windfall", "calm"], seed: 1044 },
  { name: "Lockdown", days: 7, dig: 7, targets: { food: 16, wood: 13, metal: 11, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 100, health: 100 }, nodeMul: 1.04, events: ["raid", "calm", "windfall", "raid", "storm", "calm"], seed: 1045 },
  { name: "Broken Fence", days: 6, dig: 7, targets: { food: 14, wood: 12, metal: 10, stone: 10 }, startInv: { wood: 0, metal: 0, stone: 0, food: 3 }, start: { hunger: 24, energy: 100, health: 100 }, nodeMul: 1.06, events: ["raid", "calm", "windfall", "raid", "storm"], seed: 1046 },
  { name: "Smoke Signal", days: 7, dig: 7, targets: { food: 15, wood: 14, metal: 11, stone: 12 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 100, health: 100 }, nodeMul: 1.02, events: ["calm", "raid", "cavein", "raid", "windfall", "storm"], seed: 1047 },
  { name: "Salvage Run", days: 7, dig: 7, targets: { food: 15, wood: 13, metal: 12, stone: 12 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 100, health: 100 }, nodeMul: 1.02, events: ["raid", "windfall", "calm", "storm", "raid", "calm"], seed: 1048 },
  { name: "Siege Eve", days: 7, dig: 7, targets: { food: 16, wood: 14, metal: 12, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 95, health: 100 }, nodeMul: 1.02, events: ["raid", "calm", "raid", "storm", "windfall", "cavein"], seed: 1049 },
  { name: "Midpoint Militia", days: 6, dig: 7, targets: { food: 14, wood: 13, metal: 11, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 100, health: 100 }, nodeMul: 1.04, events: ["raid", "storm", "windfall", "raid", "calm"], seed: 1050 },
  { name: "Deep Dig", days: 7, dig: 8, targets: { food: 15, wood: 14, metal: 11, stone: 12 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 100, health: 100 }, nodeMul: 1.02, events: ["calm", "raid", "cavein", "windfall", "raid", "calm"], seed: 1051 },
  { name: "Lower Bunker", days: 7, dig: 8, targets: { food: 15, wood: 14, metal: 12, stone: 12 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 100, health: 100 }, nodeMul: 1.01, events: ["cavein", "calm", "raid", "windfall", "storm", "raid"], seed: 1052 },
  { name: "Buried Cache", days: 7, dig: 8, targets: { food: 16, wood: 14, metal: 12, stone: 12 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 100, health: 100 }, nodeMul: 1.02, events: ["calm", "cavein", "raid", "calm", "windfall", "storm"], seed: 1053 },
  { name: "Hard Rock", days: 7, dig: 8, targets: { food: 15, wood: 14, metal: 11, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 95, health: 100 }, nodeMul: 1.01, events: ["raid", "calm", "cavein", "windfall", "raid", "storm"], seed: 1054 },
  { name: "Tunnel Rats", days: 7, dig: 8, targets: { food: 16, wood: 15, metal: 12, stone: 12 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 100, health: 100 }, nodeMul: 1.01, events: ["cavein", "raid", "calm", "windfall", "cavein", "storm"], seed: 1055 },
  { name: "Thin Air", days: 6, dig: 7, targets: { food: 14, wood: 13, metal: 11, stone: 11 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 26, energy: 95, health: 100 }, nodeMul: 1.03, events: ["cavein", "raid", "windfall", "storm", "calm"], seed: 1056 },
  { name: "Fault Line", days: 7, dig: 8, targets: { food: 16, wood: 14, metal: 12, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 100, health: 100 }, nodeMul: 1.01, events: ["cavein", "calm", "raid", "cavein", "windfall", "storm"], seed: 1057 },
  { name: "Bedrock", days: 7, dig: 8, targets: { food: 16, wood: 15, metal: 12, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 95, health: 100 }, nodeMul: 1, events: ["raid", "cavein", "calm", "windfall", "storm", "raid"], seed: 1058 },
  { name: "Deep Stores", days: 7, dig: 8, targets: { food: 17, wood: 15, metal: 12, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 30, energy: 100, health: 100 }, nodeMul: 1.02, events: ["calm", "raid", "cavein", "windfall", "storm", "cavein"], seed: 1059 },
  { name: "The Cellar", days: 6, dig: 8, targets: { food: 15, wood: 14, metal: 11, stone: 12 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 95, health: 100 }, nodeMul: 1.02, events: ["cavein", "raid", "windfall", "storm", "raid"], seed: 1060 },
  { name: "Lean Times", days: 7, dig: 8, targets: { food: 16, wood: 15, metal: 12, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 30, energy: 100, health: 100 }, nodeMul: 1.03, events: ["windfall", "raid", "calm", "cavein", "storm", "calm"], seed: 1061 },
  { name: "Empty Pockets", days: 7, dig: 8, targets: { food: 16, wood: 15, metal: 13, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 30, energy: 95, health: 100 }, nodeMul: 1.02, events: ["raid", "calm", "cavein", "windfall", "raid", "storm"], seed: 1062 },
  { name: "Dry Well", days: 7, dig: 8, targets: { food: 17, wood: 15, metal: 12, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 100, health: 100 }, nodeMul: 1.03, events: ["calm", "raid", "storm", "windfall", "cavein", "raid"], seed: 1063 },
  { name: "Scrap Hunger", days: 7, dig: 8, targets: { food: 16, wood: 15, metal: 13, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 90, health: 100 }, nodeMul: 1, events: ["raid", "storm", "calm", "windfall", "cavein", "raid"], seed: 1064 },
  { name: "Last Can", days: 6, dig: 8, targets: { food: 15, wood: 14, metal: 12, stone: 12 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 100, health: 100 }, nodeMul: 1.05, events: ["windfall", "raid", "storm", "cavein", "calm"], seed: 1065 },
  { name: "Cold Rations", days: 7, dig: 8, targets: { food: 17, wood: 15, metal: 13, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 95, health: 100 }, nodeMul: 1.01, events: ["storm", "raid", "calm", "windfall", "raid", "cavein"], seed: 1066 },
  { name: "No Margin", days: 6, dig: 8, targets: { food: 15, wood: 14, metal: 12, stone: 12 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 90, health: 100 }, nodeMul: 1.02, events: ["raid", "cavein", "windfall", "storm", "raid"], seed: 1067 },
  { name: "Brittle", days: 7, dig: 8, targets: { food: 17, wood: 16, metal: 13, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 30, energy: 90, health: 95 }, nodeMul: 1.01, events: ["cavein", "raid", "storm", "windfall", "calm", "raid"], seed: 1068 },
  { name: "Famine Watch", days: 7, dig: 8, targets: { food: 18, wood: 15, metal: 13, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 34, energy: 100, health: 100 }, nodeMul: 1.03, events: ["windfall", "raid", "calm", "raid", "storm", "cavein"], seed: 1069 },
  { name: "Hollow Day", days: 6, dig: 8, targets: { food: 16, wood: 14, metal: 12, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 95, health: 100 }, nodeMul: 1.02, events: ["raid", "storm", "windfall", "cavein", "raid"], seed: 1070 },
  { name: "Blackout", days: 7, dig: 8, targets: { food: 17, wood: 16, metal: 13, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 85, health: 100 }, nodeMul: 1, events: ["storm", "raid", "cavein", "windfall", "storm", "raid"], seed: 1071 },
  { name: "Powerless", days: 7, dig: 8, targets: { food: 17, wood: 16, metal: 13, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 85, health: 100 }, nodeMul: 1, events: ["calm", "storm", "raid", "windfall", "cavein", "storm"], seed: 1072 },
  { name: "Long Night", days: 6, dig: 8, targets: { food: 16, wood: 14, metal: 12, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 80, health: 100 }, nodeMul: 1.02, events: ["storm", "raid", "windfall", "storm", "cavein"], seed: 1073 },
  { name: "Generator Run", days: 7, dig: 8, targets: { food: 17, wood: 16, metal: 14, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 30, energy: 90, health: 100 }, nodeMul: 1, events: ["raid", "storm", "calm", "windfall", "raid", "cavein"], seed: 1074 },
  { name: "Battery Low", days: 7, dig: 8, targets: { food: 17, wood: 16, metal: 13, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 2 }, start: { hunger: 28, energy: 80, health: 95 }, nodeMul: 1, events: ["storm", "cavein", "raid", "windfall", "storm", "calm"], seed: 1075 },
  { name: "Flicker", days: 6, dig: 8, targets: { food: 16, wood: 15, metal: 12, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 30, energy: 85, health: 100 }, nodeMul: 1.01, events: ["raid", "storm", "windfall", "cavein", "raid"], seed: 1076 },
  { name: "Dead Grid", days: 7, dig: 8, targets: { food: 18, wood: 16, metal: 14, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 85, health: 100 }, nodeMul: 1, events: ["storm", "raid", "storm", "windfall", "cavein", "raid"], seed: 1077 },
  { name: "Cold Core", days: 7, dig: 8, targets: { food: 18, wood: 16, metal: 14, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 85, health: 95 }, nodeMul: 1, events: ["cavein", "storm", "raid", "windfall", "storm", "raid"], seed: 1078 },
  { name: "Dark Week", days: 6, dig: 8, targets: { food: 16, wood: 15, metal: 13, stone: 13 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 80, health: 100 }, nodeMul: 1.01, events: ["storm", "raid", "windfall", "raid", "storm"], seed: 1079 },
  { name: "No Signal", days: 6, dig: 8, targets: { food: 16, wood: 15, metal: 13, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 30, energy: 80, health: 95 }, nodeMul: 1, events: ["raid", "storm", "cavein", "windfall", "raid"], seed: 1080 },
  { name: "Siege", days: 7, dig: 8, targets: { food: 18, wood: 16, metal: 14, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 30, energy: 90, health: 100 }, nodeMul: 1, events: ["raid", "raid", "storm", "windfall", "cavein", "raid"], seed: 1081 },
  { name: "Breach", days: 7, dig: 8, targets: { food: 18, wood: 16, metal: 14, stone: 15 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 90, health: 100 }, nodeMul: 1, events: ["raid", "cavein", "raid", "windfall", "storm", "raid"], seed: 1082 },
  { name: "Barrage", days: 6, dig: 8, targets: { food: 16, wood: 15, metal: 13, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 30, energy: 90, health: 100 }, nodeMul: 1.02, events: ["raid", "storm", "raid", "windfall", "cavein"], seed: 1083 },
  { name: "Crossfire", days: 7, dig: 8, targets: { food: 18, wood: 17, metal: 14, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 85, health: 95 }, nodeMul: 1, events: ["raid", "raid", "cavein", "windfall", "storm", "raid"], seed: 1084 },
  { name: "Iron Test", days: 7, dig: 8, targets: { food: 18, wood: 16, metal: 15, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 30, energy: 90, health: 100 }, nodeMul: 1, events: ["cavein", "raid", "storm", "windfall", "raid", "storm"], seed: 1085 },
  { name: "Collapse", days: 6, dig: 8, targets: { food: 16, wood: 15, metal: 13, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 30, energy: 85, health: 95 }, nodeMul: 1.01, events: ["cavein", "raid", "cavein", "windfall", "raid"], seed: 1086 },
  { name: "Relentless", days: 7, dig: 8, targets: { food: 18, wood: 17, metal: 14, stone: 15 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 85, health: 95 }, nodeMul: 1, events: ["raid", "storm", "raid", "cavein", "windfall", "raid"], seed: 1087 },
  { name: "No Quarter", days: 6, dig: 8, targets: { food: 17, wood: 15, metal: 13, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 85, health: 95 }, nodeMul: 1, events: ["raid", "raid", "storm", "windfall", "cavein"], seed: 1088 },
  { name: "Ash Fall", days: 7, dig: 8, targets: { food: 18, wood: 17, metal: 15, stone: 15 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 85, health: 95 }, nodeMul: 0.99, events: ["storm", "raid", "cavein", "windfall", "raid", "storm"], seed: 1089 },
  { name: "The Grind", days: 6, dig: 8, targets: { food: 17, wood: 16, metal: 13, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 80, health: 95 }, nodeMul: 1, events: ["raid", "cavein", "storm", "windfall", "raid"], seed: 1090 },
  { name: "Last Stand I", days: 7, dig: 8, targets: { food: 19, wood: 17, metal: 15, stone: 15 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 34, energy: 85, health: 95 }, nodeMul: 0.99, events: ["raid", "storm", "raid", "cavein", "windfall", "storm"], seed: 1091 },
  { name: "Last Stand II", days: 6, dig: 8, targets: { food: 17, wood: 16, metal: 14, stone: 14 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 32, energy: 85, health: 95 }, nodeMul: 1, events: ["raid", "cavein", "raid", "windfall", "storm"], seed: 1092 },
  { name: "Last Stand III", days: 7, dig: 8, targets: { food: 19, wood: 17, metal: 15, stone: 15 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 34, energy: 80, health: 95 }, nodeMul: 0.99, events: ["storm", "raid", "cavein", "raid", "windfall", "raid"], seed: 1093 },
  { name: "Last Stand IV", days: 6, dig: 8, targets: { food: 17, wood: 16, metal: 14, stone: 15 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 34, energy: 80, health: 90 }, nodeMul: 0.99, events: ["raid", "storm", "cavein", "windfall", "raid"], seed: 1094 },
  { name: "Last Stand V", days: 7, dig: 8, targets: { food: 19, wood: 18, metal: 15, stone: 15 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 34, energy: 80, health: 95 }, nodeMul: 0.98, events: ["raid", "cavein", "storm", "raid", "windfall", "storm"], seed: 1095 },
  { name: "Last Stand VI", days: 6, dig: 8, targets: { food: 18, wood: 16, metal: 14, stone: 15 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 34, energy: 80, health: 90 }, nodeMul: 0.99, events: ["cavein", "raid", "storm", "windfall", "raid"], seed: 1096 },
  { name: "Last Stand VII", days: 7, dig: 8, targets: { food: 20, wood: 18, metal: 15, stone: 16 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 35, energy: 80, health: 90 }, nodeMul: 0.98, events: ["raid", "storm", "raid", "cavein", "windfall", "raid"], seed: 1097 },
  { name: "Last Stand VIII", days: 6, dig: 8, targets: { food: 18, wood: 17, metal: 15, stone: 15 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 35, energy: 75, health: 90 }, nodeMul: 0.98, events: ["raid", "cavein", "storm", "windfall", "raid"], seed: 1098 },
  { name: "Last Stand IX", days: 6, dig: 8, targets: { food: 19, wood: 17, metal: 15, stone: 16 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 35, energy: 75, health: 90 }, nodeMul: 0.98, events: ["storm", "raid", "cavein", "raid", "windfall"], seed: 1099 },
  { name: "The Final Shelter", days: 7, dig: 8, targets: { food: 20, wood: 18, metal: 16, stone: 16 }, startInv: { wood: 0, metal: 0, stone: 0, food: 1 }, start: { hunger: 35, energy: 75, health: 90 }, nodeMul: 0.98, events: ["raid", "storm", "cavein", "raid", "windfall", "raid"], seed: 1100 },
];

/**
 * Deterministic endless scenario generator for 101+. Ported from the legacy
 * `endlessLevel(n)` so a given index always produces the same scenario.
 */
export function endlessLevel(n: number): BunkerLevelData {
  const k = n - 100;
  const base = (n * 1103515245 + 12345) >>> 0;
  const r = (i: number): number => {
    let t = (base + i * 0x9e3779b9) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (arr: readonly EventKind[], i: number): EventKind => arr[Math.floor(r(i) * arr.length)] ?? "storm";
  const days = 6 + (k % 3 === 0 ? 1 : 0);
  const dig = 8;
  const bump = Math.min(6, Math.floor(k / 6));
  const targets: ResourceMap = {
    food: Math.min(24, 18 + (k % 5) + Math.floor(bump / 2)),
    wood: Math.min(22, 16 + ((k + 1) % 5) + Math.floor(bump / 2)),
    metal: Math.min(20, 14 + ((k + 2) % 4) + Math.floor(bump / 3)),
    stone: Math.min(20, 14 + ((k + 3) % 5) + Math.floor(bump / 3)),
  };
  const startInv: ResourceMap = { wood: 0, metal: 0, stone: 0, food: k % 4 === 0 ? 2 : 1 };
  const start = {
    hunger: Math.min(40, 30 + (k % 6)),
    energy: Math.max(70, 90 - (k % 4) * 5),
    health: Math.max(85, 100 - Math.floor(k / 10) * 2),
  };
  const nodeMul = Math.max(0.9, Number((1.02 - k * 0.002).toFixed(2)));
  const events: EventKind[] = [];
  for (let i = 0; i < days; i += 1) {
    const roll = r(100 + i);
    if (i === 0) events.push(roll < 0.5 ? "raid" : "storm");
    else if (i === Math.floor(days / 2)) events.push("windfall");
    else if (roll < 0.3) events.push("raid");
    else if (roll < 0.52) events.push("storm");
    else if (roll < 0.68) events.push("cavein");
    else if (roll < 0.78) events.push("windfall");
    else events.push("calm");
  }
  if (!events.includes("raid")) events[0] = "raid";
  if (!events.includes("storm") && !events.includes("cavein")) {
    events[events.length - 1] = pick(["storm", "cavein"], 77);
  }
  return { name: `Endless ${k}`, days, dig, targets, startInv, start, nodeMul, events, seed: (2000 + n * 37) >>> 0 };
}

export const bunkerPrepperCampaign: LevelCampaign<BunkerLevelData> = {
  gameId: "bunker-prepper",
  levels: staticLevels("bunker-prepper", LEGACY_LEVELS),
  generate(index) {
    return {
      id: `bunker-prepper-${index}`,
      index,
      difficulty: 10,
      data: endlessLevel(index),
    };
  },
};

export function levelConfig(index: number): BunkerLevelData {
  return getLevel(bunkerPrepperCampaign, index).data;
}
