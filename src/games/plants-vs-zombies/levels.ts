/*
 * Campaign data for plants-vs-zombies. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/sprout-defense.js (kept in legacy order); 101+ reuses the
 * legacy seeded endless generator, which verifies every generated level with
 * the reference bot before it is returned.
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type {
  LevelCampaign,
  LevelEnvelope,
  LevelProblem,
  LevelValidator,
} from "../../engine/levels/types";
import {
  PLANT_KINDS,
  PLANTS,
  SUN_INC,
  ZOMBIES,
  ZOMBIE_KINDS,
  mulberry32,
  verifyLevel,
  type PlantKind,
  type Side,
  type WaveSpawn,
  type ZombieKind,
} from "./logic";

export const GAME_ID = "plants-vs-zombies";
export const CAMPAIGN_LEVELS = 100;

/** Expanded, fully playable level (waves already timed, lanes already picked). */
export interface PlantsVsZombiesLevel {
  name: string;
  lanes: number;
  plants: PlantKind[];
  zombies: ZombieKind[];
  sun: number;
  waves: WaveSpawn[];
  seed: number;
  target: number;
  hpMul: number;
  spdMul: number;
  sunInc: number;
  first: Side;
  endless: boolean;
  level: number;
}

/** Static row shape used by the legacy LEVELS table. */
interface LegacyLevelDef {
  name: string;
  lanes: number;
  sun: number;
  plants: string;
  zombies: string;
  script: string;
  target: number;
  mods: number[];
  seed: number;
  first: string;
}

/* Ported verbatim from Gaming/sprout-defense.js (LEVELS table). */
const LEGACY_LEVELS: readonly LegacyLevelDef[] = [
    /* 1-10 · Training Garden */
    { name: "First Sprout", lanes: 1, sun: 150, plants: "seed", zombies: "walker", script: "walker*2 | walker*3 | walker*3", target: 8, mods: [100, 100, 10], seed: 1001, first: "plants" },
    { name: "Two Rows", lanes: 3, sun: 150, plants: "seed bloom", zombies: "walker", script: "walker*2 | walker*3 | walker*4", target: 9, mods: [100, 100, 10], seed: 1002, first: "plants" },
    { name: "Garden Wall", lanes: 3, sun: 150, plants: "seed bloom bark", zombies: "walker runner", script: "walker*2 runner | walker*3 | runner*2 walker", target: 9, mods: [100, 100, 10], seed: 1003, first: "plants" },
    { name: "Quick Steps", lanes: 3, sun: 150, plants: "seed bloom bark", zombies: "walker runner", script: "runner*2 | walker*2 runner*2 | runner*3", target: 9, mods: [100, 100, 10], seed: 1004, first: "plants" },
    { name: "Frost Bite", lanes: 3, sun: 150, plants: "seed bloom bark frost", zombies: "walker runner tank", script: "walker*2 runner | tank walker*2 | runner*2 tank", target: 9, mods: [100, 100, 10], seed: 1005, first: "zombies" },
    { name: "Five Rows", lanes: 5, sun: 150, plants: "seed bloom bark frost", zombies: "walker runner tank", script: "walker*2 | runner*2 walker | tank walker*2 | runner*2 tank", target: 11, mods: [100, 100, 10], seed: 1006, first: "plants" },
    { name: "Leaper Watch", lanes: 5, sun: 150, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*2 leaper | runner*2 | leaper walker*2 | tank leaper", target: 10, mods: [100, 100, 10], seed: 1007, first: "plants" },
    { name: "Bomb Squad", lanes: 5, sun: 150, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*3 | runner*3 | tank*2 walker | leaper*2 runner", target: 12, mods: [100, 100, 10], seed: 1008, first: "plants" },
    { name: "Tight Garden", lanes: 5, sun: 150, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*3 runner | tank runner*2 | leaper*2 walker | runner*2 tank", target: 13, mods: [100, 100, 10], seed: 1009, first: "plants" },
    { name: "First Siege", lanes: 5, sun: 150, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*2 | runner*2 | tank leaper | walker*2 runner | tank leaper", target: 11, mods: [100, 100, 10], seed: 1010, first: "plants" },
    /* 11-20 · Hedge Patrol */
    { name: "Morning Rush", lanes: 5, sun: 160, plants: "seed bloom bark", zombies: "walker runner", script: "walker*2 | runner*2 | tank walker*2 | leaper*2 runner | walker*2 tank", target: 13, mods: [106, 102, 11], seed: 1011, first: "plants" },
    { name: "Runner Alley", lanes: 5, sun: 160, plants: "seed bloom bark frost", zombies: "walker runner", script: "runner*2 | walker runner | tank runner | leaper walker | tank walker", target: 10, mods: [106, 102, 11], seed: 1012, first: "plants" },
    { name: "Berry Line", lanes: 5, sun: 160, plants: "seed bloom bark frost bomb", zombies: "walker runner tank", script: "walker*2 | tank | runner*2 leaper | walker leaper | tank runner | walker", target: 11, mods: [106, 102, 11], seed: 1013, first: "plants" },
    { name: "Twin Lanes", lanes: 5, sun: 160, plants: "seed bloom bark frost", zombies: "walker runner tank leaper", script: "runner*3 | walker*2 tank | leaper runner | tank walker | leaper runner", target: 12, mods: [106, 102, 11], seed: 1014, first: "plants" },
    { name: "Slow Harvest", lanes: 5, sun: 160, plants: "seed bloom bark frost", zombies: "walker runner tank leaper", script: "walker*3 | tank walker | runner*2 leaper | tank | walker*2 runner | leaper", target: 13, mods: [106, 102, 11], seed: 1015, first: "zombies" },
    { name: "Wall of Bark", lanes: 5, sun: 160, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*2 | runner*2 tank | leaper walker | tank runner | walker*2 | tank leaper", target: 13, mods: [106, 102, 11], seed: 1016, first: "plants" },
    { name: "Leaper Nest", lanes: 5, sun: 160, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "leaper | walker*2 leaper | runner*2 | leaper*2 tank | walker*2 runner | leaper tank", target: 14, mods: [106, 102, 11], seed: 1017, first: "plants" },
    { name: "Tank Column", lanes: 5, sun: 160, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank | walker*3 | tank runner | leaper walker | tank runner | tank leaper", target: 12, mods: [106, 102, 11], seed: 1018, first: "plants" },
    { name: "Mixed Bed", lanes: 5, sun: 160, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*2 | runner*2 | tank leaper | walker*2 tank | leaper*2 runner | tank walker", target: 14, mods: [106, 102, 11], seed: 1019, first: "plants" },
    { name: "Hedgekeeper", lanes: 5, sun: 160, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*2 | tank leaper | runner*2 | tank walker | leaper*2 runner | tank leaper runner", target: 14, mods: [106, 102, 11], seed: 1020, first: "plants" },
    /* 21-30 · Greenhouse Wars */
    { name: "Greenhouse Gate", lanes: 5, sun: 170, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*3 | runner*3 tank | leaper*2 | tank walker | runner*2 leaper | tank", target: 15, mods: [112, 104, 12], seed: 1021, first: "plants" },
    { name: "Sprinkler Row", lanes: 5, sun: 170, plants: "seed bloom bark frost", zombies: "walker runner tank leaper", script: "runner*3 | walker*3 | tank leaper | runner*2 tank | walker*2 leaper | tank runner", target: 16, mods: [112, 104, 12], seed: 1022, first: "plants" },
    { name: "Compost Pit", lanes: 5, sun: 170, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*3 | tank | leaper*2 runner | walker*2 tank | runner*2 leaper | tank walker", target: 15, mods: [112, 104, 12], seed: 1023, first: "plants" },
    { name: "Vine Lattice", lanes: 5, sun: 170, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "leaper*2 | walker*3 runner | tank leaper | runner*3 tank | walker*2 leaper | tank runner", target: 17, mods: [112, 104, 12], seed: 1024, first: "plants" },
    { name: "Pollen Cloud", lanes: 5, sun: 170, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*3 | tank walker*2 | leaper*2 | walker*3 tank | runner*2 leaper | tank walker", target: 17, mods: [112, 104, 12], seed: 1173, first: "zombies" },
    { name: "Root Cellar", lanes: 5, sun: 170, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*3 | tank runner | leaper*3 | walker*2 tank | runner*3 leaper | tank walker", target: 17, mods: [112, 104, 12], seed: 1026, first: "plants" },
    { name: "Thorn Hedge", lanes: 5, sun: 170, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*3 leaper | walker*3 | tank | leaper*2 tank | walker*3 runner | tank leaper", target: 17, mods: [112, 104, 12], seed: 1064, first: "plants" },
    { name: "Glass Roof", lanes: 5, sun: 170, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*3 | tank leaper | runner*3 | walker*3 tank | leaper*2 runner | tank walker", target: 17, mods: [112, 104, 12], seed: 1028, first: "plants" },
    { name: "Seed Vault", lanes: 5, sun: 170, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "leaper*3 | tank walker | runner*3 | walker*3 tank | leaper*2 tank | runner*2 walker", target: 18, mods: [112, 104, 12], seed: 1029, first: "plants" },
    { name: "Greenhouse Boss", lanes: 5, sun: 170, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*3 | tank*2 leaper | runner*3 | tank walker*2 | leaper*2 runner | tank*2 leaper walker", target: 19, mods: [112, 104, 12], seed: 1030, first: "plants" },
    /* 31-40 · Orchard Siege */
    { name: "Apple Row", lanes: 5, sun: 180, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*3 | runner*3 | tank leaper | walker*3 tank | leaper*2 runner*2 | tank walker", target: 18, mods: [118, 106, 13], seed: 1031, first: "plants" },
    { name: "Cider Press", lanes: 5, sun: 180, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*2 | walker*3 runner | leaper*2 | runner*3 tank | walker*2 leaper | tank runner", target: 17, mods: [118, 106, 13], seed: 1032, first: "plants" },
    { name: "Pear Ladder", lanes: 5, sun: 180, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*3 leaper | walker*3 | tank | leaper*3 tank | walker*3 runner*2 | tank leaper", target: 19, mods: [118, 106, 13], seed: 1033, first: "plants" },
    { name: "Plum Shadows", lanes: 5, sun: 180, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*3 | tank leaper | runner*3 | walker*3 tank | leaper*3 runner | tank*2 walker", target: 19, mods: [118, 106, 13], seed: 1034, first: "plants" },
    { name: "Cherry Bomb", lanes: 5, sun: 180, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank | runner*3 leaper | walker*3 | leaper*3 tank | walker*3 runner*2 | tank*2 leaper", target: 20, mods: [118, 106, 13], seed: 1035, first: "zombies" },
    { name: "Peach Guard", lanes: 5, sun: 180, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*4 | runner*3 | tank leaper | walker*3 tank | leaper*3 runner*2 | tank*2 walker", target: 21, mods: [118, 106, 13], seed: 1036, first: "plants" },
    { name: "Lemon Grove", lanes: 5, sun: 180, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*4 | tank walker | leaper*3 | walker*3 tank | runner*3 leaper*2 | tank*2 runner", target: 21, mods: [118, 106, 13], seed: 1037, first: "plants" },
    { name: "Fig Maze", lanes: 5, sun: 180, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*4 | leaper*2 tank | runner*3 | tank*2 walker | leaper*2 runner*2 | tank walker*2", target: 20, mods: [118, 106, 13], seed: 1038, first: "plants" },
    { name: "Olive Press", lanes: 5, sun: 180, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*2 | walker*4 runner | leaper*3 | runner*3 tank | walker*3 leaper*2 | tank*2 runner", target: 22, mods: [118, 106, 13], seed: 1039, first: "plants" },
    { name: "Orchard Keeper", lanes: 5, sun: 180, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*3 | tank*2 leaper | runner*3 | tank*2 walker*2 | leaper*3 runner*2 | tank*2 leaper*2 walker", target: 23, mods: [118, 106, 13], seed: 1040, first: "plants" },
    /* 41-50 · Night Garden */
    { name: "Moonrise", lanes: 5, sun: 190, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*4 | runner*4 | tank leaper | walker*3 tank | leaper*2 runner*2 | tank*2 walker", target: 21, mods: [124, 108, 14], seed: 1041, first: "plants" },
    { name: "Firefly Path", lanes: 5, sun: 190, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*4 leaper | walker*4 | tank*2 | leaper*3 tank | walker*3 runner*2 | tank leaper*2", target: 23, mods: [124, 108, 14], seed: 1042, first: "plants" },
    { name: "Owl Watch", lanes: 5, sun: 190, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*2 | walker*4 runner | leaper*3 | runner*4 tank | walker*3 leaper*2 | tank*2 runner", target: 23, mods: [124, 108, 14], seed: 1043, first: "plants" },
    { name: "Bat Swarm", lanes: 5, sun: 190, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "leaper*3 | walker*4 | tank runner | walker*3 tank | runner*3 leaper*2 | tank*2 walker*2", target: 22, mods: [124, 108, 14], seed: 1044, first: "plants" },
    { name: "Deer Crossing", lanes: 5, sun: 190, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*4 | runner*4 tank | leaper*2 | tank*2 walker | leaper*3 runner*2 | tank walker*2", target: 22, mods: [124, 108, 14], seed: 1045, first: "zombies" },
    { name: "Wolf Howl", lanes: 5, sun: 190, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*4 | tank*2 | walker*4 leaper | tank runner*2 | walker*3 leaper*3 | tank*2 walker", target: 23, mods: [124, 108, 14], seed: 1046, first: "plants" },
    { name: "Midnight Fog", lanes: 5, sun: 190, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*4 | leaper*3 tank | runner*4 | tank*2 walker | leaper*2 runner*2 | tank walker*2", target: 22, mods: [124, 108, 14], seed: 1047, first: "plants" },
    { name: "Starless Sky", lanes: 5, sun: 190, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*2 leaper | walker*4 | runner*4 tank | leaper*3 | walker*3 tank | runner*3 leaper*2", target: 24, mods: [124, 108, 14], seed: 1048, first: "plants" },
    { name: "Cricket Chorus", lanes: 5, sun: 190, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*5 | runner*4 leaper | tank*2 | walker*3 tank | leaper*3 runner*2 | tank*2 walker", target: 24, mods: [124, 108, 14], seed: 1049, first: "plants" },
    { name: "Night Gardener", lanes: 5, sun: 190, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*4 | tank*2 leaper | runner*4 | tank*2 walker*2 | leaper*3 runner*2 | tank*2 leaper*2 walker", target: 25, mods: [124, 108, 14], seed: 1050, first: "plants" },
    /* 51-60 · Frostfield */
    { name: "First Frost", lanes: 5, sun: 200, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*4 | runner*4 | tank*2 leaper | walker*3 tank | leaper*3 runner*2 | tank*2 walker*2", target: 24, mods: [130, 110, 15], seed: 1051, first: "plants" },
    { name: "Ice Path", lanes: 5, sun: 200, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*4 | walker*4 tank | leaper*3 | tank*2 runner | walker*3 leaper*3 | tank walker*3", target: 25, mods: [130, 110, 15], seed: 1052, first: "plants" },
    { name: "Snow Fence", lanes: 5, sun: 200, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*2 | walker*5 runner | leaper*3 | runner*4 tank | walker*3 leaper*2 | tank*2 runner*2", target: 25, mods: [130, 110, 15], seed: 1053, first: "plants" },
    { name: "Powder Drift", lanes: 5, sun: 200, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*4 | leaper*4 | tank runner*2 | walker*4 tank | runner*4 leaper*2 | tank*2 walker*2", target: 26, mods: [130, 110, 15], seed: 1054, first: "plants" },
    { name: "Frozen Pond", lanes: 5, sun: 200, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*5 | tank*2 walker | leaper*4 | walker*4 tank | leaper*4 runner*2 | tank*2 walker", target: 26, mods: [130, 110, 15], seed: 1129, first: "zombies" },
    { name: "Icicle Row", lanes: 5, sun: 200, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*5 | tank*2 | runner*5 leaper | walker*3 tank | leaper*4 runner*2 | tank*3 walker", target: 27, mods: [130, 110, 15], seed: 1056, first: "plants" },
    { name: "Blizzard Edge", lanes: 5, sun: 200, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 | walker*4 runner | leaper*4 | runner*4 tank | walker*4 leaper*2 | tank*2 runner*2", target: 27, mods: [130, 110, 15], seed: 1094, first: "plants" },
    { name: "Whiteout", lanes: 5, sun: 200, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*5 | runner*5 | tank*2 leaper | walker*4 tank | leaper*4 runner*2 | tank*3 walker", target: 28, mods: [130, 110, 15], seed: 1058, first: "plants" },
    { name: "Glacier Gate", lanes: 5, sun: 200, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 leaper | walker*5 | runner*5 tank | leaper*4 | walker*4 tank | runner*3 leaper*2", target: 29, mods: [130, 110, 15], seed: 1059, first: "plants" },
    { name: "Frost Warden", lanes: 5, sun: 200, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*5 | tank*2 leaper | runner*5 | tank*2 walker*2 | leaper*3 runner*2 | tank*3 leaper*2 walker", target: 28, mods: [130, 110, 15], seed: 1060, first: "plants" },
    /* 61-70 · Iron Hedge */
    { name: "Iron Gate", lanes: 5, sun: 210, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*5 | runner*5 | tank*2 leaper | walker*4 tank | leaper*4 runner*2 | tank*3 walker*2", target: 29, mods: [136, 112, 16], seed: 1061, first: "plants" },
    { name: "Rust Row", lanes: 5, sun: 210, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 | walker*5 runner | leaper*4 | runner*5 tank | walker*4 leaper*3 | tank*2 runner*2", target: 30, mods: [136, 112, 16], seed: 1062, first: "plants" },
    { name: "Anvil Alley", lanes: 5, sun: 210, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*5 | tank*2 walker | leaper*4 | walker*5 tank | runner*4 leaper*2 | tank*3 walker*2", target: 29, mods: [136, 112, 16], seed: 1063, first: "plants" },
    { name: "Steel Thorns", lanes: 5, sun: 210, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*5 | leaper*5 | tank*2 runner | walker*4 tank | runner*5 leaper*2 | tank*3 walker", target: 29, mods: [136, 112, 16], seed: 1064, first: "plants" },
    { name: "Forge Yard", lanes: 5, sun: 210, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 leaper | walker*5 | runner*5 tank | leaper*4 | walker*4 tank | runner*3 leaper*3", target: 30, mods: [136, 112, 16], seed: 1065, first: "zombies" },
    { name: "Hammerfall", lanes: 5, sun: 210, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | runner*5 | tank*3 leaper | walker*4 tank | leaper*4 runner*3 | tank*3 walker", target: 31, mods: [136, 112, 16], seed: 1066, first: "plants" },
    { name: "Iron Lattice", lanes: 5, sun: 210, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 | walker*5 runner | leaper*4 | runner*5 tank | walker*4 leaper*3 | tank*2 runner*3", target: 31, mods: [136, 112, 16], seed: 1067, first: "plants" },
    { name: "Rivet Maze", lanes: 5, sun: 210, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | leaper*4 tank | runner*5 | tank*3 walker | leaper*4 runner*3 | tank*3 walker*2", target: 32, mods: [136, 112, 16], seed: 1068, first: "plants" },
    { name: "Cauldron", lanes: 5, sun: 210, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 | walker*5 | runner*5 leaper | walker*4 tank | leaper*4 runner*3 | tank*3 walker", target: 30, mods: [136, 112, 16], seed: 1069, first: "plants" },
    { name: "Iron Warden", lanes: 5, sun: 210, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*5 | tank*3 leaper | runner*5 | tank*2 walker*2 | leaper*4 runner*2 | tank*3 leaper*2 walker", target: 30, mods: [136, 112, 16], seed: 1070, first: "plants" },
    /* 71-80 · Wild Thicket */
    { name: "Overgrowth", lanes: 5, sun: 220, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | runner*5 | tank*3 leaper | walker*4 tank | leaper*4 runner*3 | tank*3 walker*2", target: 32, mods: [142, 114, 17], seed: 1071, first: "plants" },
    { name: "Bramble Path", lanes: 5, sun: 220, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 | walker*6 runner | leaper*4 | runner*5 tank | walker*4 leaper*3 | tank*3 runner*2", target: 32, mods: [142, 114, 17], seed: 1072, first: "plants" },
    { name: "Wild Vines", lanes: 5, sun: 220, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*6 | tank*3 walker | leaper*4 | walker*5 tank | runner*4 leaper*3 | tank*3 walker*2", target: 32, mods: [142, 114, 17], seed: 1073, first: "plants" },
    { name: "Thistle Field", lanes: 5, sun: 220, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | leaper*5 | tank*3 runner | walker*5 tank | runner*5 leaper*3 | tank*3 walker", target: 33, mods: [142, 114, 17], seed: 1074, first: "plants" },
    { name: "Mossy Ruins", lanes: 5, sun: 220, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 leaper | walker*6 | runner*6 tank | leaper*4 | walker*4 tank | runner*4 leaper*3", target: 33, mods: [142, 114, 17], seed: 1075, first: "zombies" },
    { name: "Fern Hollow", lanes: 5, sun: 220, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | runner*6 | tank*3 leaper | walker*5 tank | leaper*4 runner*2 | tank*2 walker*2", target: 32, mods: [142, 114, 17], seed: 1076, first: "plants" },
    { name: "Root Tangle", lanes: 5, sun: 220, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 | walker*6 runner | leaper*5 | runner*6 tank | walker*4 leaper*3 | tank*3 runner*3", target: 35, mods: [142, 114, 17], seed: 1077, first: "plants" },
    { name: "Beast Trail", lanes: 5, sun: 220, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | leaper*5 tank | runner*6 | tank*3 walker | leaper*4 runner*2 | tank*3 walker*2", target: 33, mods: [142, 114, 17], seed: 1078, first: "plants" },
    { name: "Dark Canopy", lanes: 5, sun: 220, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 | walker*6 | runner*6 leaper | walker*5 tank | leaper*5 runner*3 | tank*3 walker", target: 34, mods: [142, 114, 17], seed: 1079, first: "plants" },
    { name: "Thicket Heart", lanes: 5, sun: 220, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | tank*3 leaper | runner*6 | tank*3 walker*2 | leaper*5 runner*2 | tank*3 leaper*2 walker", target: 34, mods: [142, 114, 17], seed: 1080, first: "plants" },
    /* 81-90 · Storm Garden */
    { name: "Wind Rise", lanes: 5, sun: 230, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | runner*6 | tank*3 leaper | walker*5 tank | leaper*5 runner*3 | tank*3 walker*2", target: 35, mods: [148, 116, 18], seed: 1081, first: "plants" },
    { name: "Rain Barrage", lanes: 5, sun: 230, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 | walker*6 runner | leaper*5 | runner*6 tank | walker*5 leaper*3 | tank*3 runner*2", target: 35, mods: [148, 116, 18], seed: 1082, first: "plants" },
    { name: "Thunder Row", lanes: 5, sun: 230, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*6 | tank*3 walker | leaper*5 | walker*6 tank | runner*5 leaper*3 | tank*3 walker*2", target: 35, mods: [148, 116, 18], seed: 1083, first: "plants" },
    { name: "Hailstorm", lanes: 5, sun: 230, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | leaper*6 | tank*3 runner | walker*5 tank | runner*6 leaper*3 | tank*3 walker", target: 35, mods: [148, 116, 18], seed: 1121, first: "plants" },
    { name: "Gale Force", lanes: 5, sun: 230, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 leaper | walker*6 | runner*6 tank | leaper*5 | walker*5 tank | runner*4 leaper*3", target: 35, mods: [148, 116, 18], seed: 1085, first: "zombies" },
    { name: "Lightning Lane", lanes: 5, sun: 230, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*7 | runner*6 | tank*3 leaper | walker*6 tank | leaper*5 runner*3 | tank*3 walker*2", target: 37, mods: [148, 116, 18], seed: 1086, first: "plants" },
    { name: "Storm Drain", lanes: 5, sun: 230, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 | walker*6 runner | leaper*6 | runner*6 tank | walker*5 leaper*3 | tank*3 runner*3", target: 37, mods: [148, 116, 18], seed: 1087, first: "plants" },
    { name: "Cloudburst", lanes: 5, sun: 230, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*7 | leaper*6 tank | runner*6 | tank*3 walker | leaper*5 runner*2 | tank*3 walker*2", target: 36, mods: [148, 116, 18], seed: 1088, first: "plants" },
    { name: "Eye of Storm", lanes: 5, sun: 230, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 | walker*7 | runner*7 leaper | walker*6 tank | leaper*6 runner*3 | tank*3 walker", target: 38, mods: [148, 116, 18], seed: 1126, first: "plants" },
    { name: "Storm Warden", lanes: 5, sun: 230, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | tank*4 leaper | runner*6 | tank*3 walker*2 | leaper*5 runner*2 | tank*4 leaper*2 walker", target: 36, mods: [148, 116, 18], seed: 1090, first: "plants" },
    /* 91-100 · Final Bloom */
    { name: "Last Seed", lanes: 5, sun: 240, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*7 | runner*6 | tank*3 leaper | walker*6 tank | leaper*6 runner*3 | tank*3 walker*2", target: 38, mods: [154, 118, 19], seed: 1091, first: "plants" },
    { name: "Wilted Path", lanes: 5, sun: 240, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*4 | walker*7 runner | leaper*6 | runner*6 tank | walker*6 leaper*3 | tank*3 runner*2", target: 39, mods: [154, 118, 19], seed: 1092, first: "plants" },
    { name: "Thorn Crown", lanes: 5, sun: 240, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "runner*7 | tank*3 walker | leaper*6 | walker*6 tank | runner*6 leaper*3 | tank*3 walker*2", target: 38, mods: [154, 118, 19], seed: 1093, first: "plants" },
    { name: "Petal Storm", lanes: 5, sun: 240, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*7 | leaper*6 | tank*3 runner | walker*6 tank | runner*6 leaper*3 | tank*3 walker", target: 37, mods: [154, 118, 19], seed: 1094, first: "plants" },
    { name: "Root of Ruin", lanes: 5, sun: 240, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*3 leaper | walker*6 | runner*6 tank | leaper*5 | walker*5 tank | runner*4 leaper*2", target: 34, mods: [154, 118, 19], seed: 1206, first: "zombies" },
    { name: "Sunless Sky", lanes: 5, sun: 240, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*8 | runner*7 | tank*4 leaper | walker*6 tank | leaper*6 runner*3 | tank*3 walker*2", target: 41, mods: [154, 118, 19], seed: 1096, first: "plants" },
    { name: "Briar Heart", lanes: 5, sun: 240, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*4 | walker*7 runner | leaper*6 | runner*7 tank | walker*6 leaper*3 | tank*3 runner*3", target: 41, mods: [154, 118, 19], seed: 1134, first: "plants" },
    { name: "Last Harvest", lanes: 5, sun: 240, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*7 | leaper*6 tank | runner*7 | tank*4 walker | leaper*5 runner*2 | tank*4 walker*2", target: 39, mods: [154, 118, 19], seed: 1098, first: "plants" },
    { name: "The Brink", lanes: 5, sun: 240, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "tank*4 | walker*7 | runner*7 leaper | walker*7 tank | leaper*7 runner*3 | tank*3 walker", target: 41, mods: [154, 118, 19], seed: 1099, first: "plants" },
    { name: "Final Bloom", lanes: 5, sun: 240, plants: "seed bloom bark frost bomb", zombies: "walker runner tank leaper", script: "walker*6 | tank*3 leaper | runner*6 | tank*3 walker*2 | leaper*5 runner*2 | tank*3 leaper*2 walker", target: 34, mods: [154, 118, 19], seed: 1211, first: "zombies" },
];

/* "walker*3 runner" -> ["walker","walker","walker","runner"] */
export function parseWaveTokens(src: string): ZombieKind[] {
  const out: ZombieKind[] = [];
  for (const token of String(src ?? "").trim().split(/\s+/)) {
    if (!token) continue;
    const match = token.match(/^([a-z]+)(?:\*(\d+))?$/);
    const kind = match?.[1] as ZombieKind | undefined;
    if (!kind || !(kind in ZOMBIES)) continue;
    const count = Math.max(1, Math.min(20, Number.parseInt(match?.[2] ?? "1", 10) || 1));
    for (let i = 0; i < count; i += 1) out.push(kind);
  }
  return out;
}

function unitList<K extends string>(value: string | readonly K[] | undefined, defs: Record<K, unknown>): K[] {
  const keys = Array.isArray(value) ? [...value] : String(value ?? "").trim().split(/\s+/);
  const out = keys.filter((key): key is K => Object.prototype.hasOwnProperty.call(defs, key));
  return out.length ? out : (Object.keys(defs) as K[]);
}

/**
 * LEVELS row -> playable level. Deterministic: the same row always yields the
 * same lanes, timings and spawn jitter (legacy `expandLevel`).
 */
export function expandLevel(def: LegacyLevelDef, index: number): PlantsVsZombiesLevel {
  const lanes = def.lanes === 1 ? 1 : def.lanes === 3 ? 3 : 5;
  const rng = mulberry32((def.seed >>> 0) || 1);
  const adapt = Math.min(0.26, 0.06 + index * 0.002);
  const gap = Math.max(9, 14 - index * 0.04);
  const waves: WaveSpawn[] = [];
  String(def.script ?? "")
    .split("|")
    .forEach((line, waveIndex) => {
      let t = waveIndex * gap + 2;
      for (const kind of parseWaveTokens(line)) {
        waves.push({ t: Number(t.toFixed(2)), kind, lane: rng() < adapt ? -1 : Math.floor(rng() * lanes) });
        t += 0.8;
      }
    });
  waves.sort((a, b) => a.t - b.t);
  const mods = def.mods ?? [100, 100, SUN_INC];
  return {
    name: def.name || `Level ${index}`,
    lanes,
    plants: unitList(def.plants, PLANTS),
    zombies: unitList(def.zombies, ZOMBIES),
    sun: def.sun || 150,
    waves,
    seed: def.seed,
    target: def.target || waves.length,
    hpMul: (mods[0] ?? 100) / 100,
    spdMul: (mods[1] ?? 100) / 100,
    sunInc: mods[2] ?? SUN_INC,
    first: def.first === "zombies" ? "zombies" : "plants",
    endless: false,
    level: index,
  };
}

/* ----------------------------- endless generator ---------------------------- */

export interface GeneratorParams {
  lanes: number;
  plants: readonly PlantKind[];
  zombies: readonly ZombieKind[];
  waves: number;
  diff: number;
  seed: number;
  sun: number;
  hpMul?: number;
  spdMul?: number;
  sunInc?: number;
  first?: Side;
}

export interface GeneratedLevel extends PlantsVsZombiesLevel {
  verified: boolean;
}

function pickZ(pool: readonly ZombieKind[], waveIndex: number, rng: () => number): ZombieKind {
  const weights: number[] = pool.map((kind) =>
    kind === "walker"
      ? 3
      : kind === "runner"
        ? waveIndex >= 1
          ? 1.5
          : 0
        : kind === "tank"
          ? waveIndex >= 2
            ? 1.2
            : 0
          : waveIndex >= 3
            ? 1
            : 0,
  );
  let x = rng() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < pool.length; i += 1) {
    x -= weights[i] ?? 0;
    if (x < 0) return pool[i] ?? "walker";
  }
  return pool[0] ?? "walker";
}

/** Legacy `makeWaves`: threat-budgeted waves with lane jitter and adaptation. */
export function makeWaves(params: GeneratorParams, diff: number, rng: () => number): WaveSpawn[] {
  const lanes = params.lanes;
  const factor = lanes === 1 ? 1 : lanes === 3 ? 2.2 : 3.4;
  const gap = 13 - 5 * diff;
  const adapt = 0.1 + 0.5 * diff;
  const out: WaveSpawn[] = [];
  for (let i = 0; i < params.waves; i += 1) {
    let budget = factor * (1 + 0.42 * i) * (0.65 + 0.7 * diff);
    if (i === params.waves - 1) budget *= 1.5;
    let guard = 0;
    do {
      const kind = pickZ(params.zombies, i, rng);
      budget -= ZOMBIES[kind].threat;
      out.push({
        t: Number((i * gap + rng() * 5).toFixed(2)),
        kind,
        lane: rng() < adapt ? -1 : Math.floor(rng() * lanes),
      });
      guard += 1;
    } while (budget > 0.5 && guard < 80);
  }
  return out.sort((a, b) => a.t - b.t);
}

/**
 * Legacy `genLevel`: retries the wave script with a slightly lower difficulty
 * until the reference bot clears it. Never uses Math.random.
 */
export function genLevel(params: GeneratorParams): GeneratedLevel {
  let diff = params.diff;
  let last: GeneratedLevel | null = null;
  for (let i = 0; i < 18; i += 1) {
    const waves = makeWaves(params, diff, mulberry32(params.seed + i * 7919));
    const candidate: GeneratedLevel = {
      name: `Seed #${params.seed}`,
      lanes: params.lanes,
      plants: [...params.plants],
      zombies: [...params.zombies],
      sun: params.sun,
      waves,
      seed: params.seed,
      target: waves.length,
      hpMul: params.hpMul ?? 1,
      spdMul: params.spdMul ?? 1,
      sunInc: params.sunInc ?? SUN_INC,
      // Legacy verify() defaults to "zombies" when a generated level has no
      // first side, so generation and play must agree on that default.
      first: params.first ?? "zombies",
      endless: false,
      level: 0,
      verified: false,
    };
    last = candidate;
    if (verifyLevel(candidate)) {
      candidate.verified = true;
      break;
    }
    diff = Math.max(0, diff - 0.06);
  }
  if (!last) throw new Error("Plants vs. Zombies generator produced no level");
  return last;
}

/** Legacy `randParams`: deterministic random-mode setup from a seed. */
export function randParams(seed: number): GeneratorParams {
  const rng = mulberry32(seed);
  const lanes = [3, 5, 5][Math.floor(rng() * 3)] ?? 5;
  const plants = PLANT_KINDS.filter((kind) => kind === "seed" || kind === "bloom" || rng() < 0.75);
  const zombies = ZOMBIE_KINDS.filter((kind) => kind === "walker" || rng() < 0.7);
  return {
    lanes,
    plants,
    zombies,
    waves: 6 + Math.floor(rng() * 5),
    diff: 0.3 + rng() * 0.55,
    seed,
    sun: 150,
  };
}

function baseLevel(source: PlantsVsZombiesLevel): PlantsVsZombiesLevel {
  return {
    name: source.name,
    lanes: source.lanes,
    plants: [...source.plants],
    zombies: [...source.zombies],
    sun: source.sun,
    waves: source.waves.map((wave) => ({ ...wave })),
    seed: source.seed,
    target: source.target,
    hpMul: source.hpMul,
    spdMul: source.spdMul,
    sunInc: source.sunInc,
    first: source.first,
    endless: source.endless,
    level: source.level,
  };
}

const endlessCache = new Map<number, PlantsVsZombiesLevel>();

/**
 * Level 101+ generator. Same verified generator as the legacy endless mode,
 * seeded by the level number and scaled by tier.
 */
export function endlessLevel(index: number): PlantsVsZombiesLevel {
  const levelNumber = Math.max(CAMPAIGN_LEVELS + 1, Math.round(index) || CAMPAIGN_LEVELS + 1);
  const cached = endlessCache.get(levelNumber);
  if (cached) return cached;
  const tier = levelNumber - CAMPAIGN_LEVELS;
  const rng = mulberry32((levelNumber * 2654435761) >>> 0);
  const lanes = rng() < 0.25 ? 3 : 5;
  const plants = PLANT_KINDS.filter((kind) => kind === "seed" || kind === "bloom" || rng() < 0.86);
  const zombies = ZOMBIE_KINDS.filter((kind) => kind === "walker" || rng() < 0.86);
  let params: GeneratorParams = {
    lanes,
    plants,
    zombies,
    waves: 8 + Math.min(10, Math.floor(tier / 5)),
    diff: Math.min(0.9, 0.55 + tier * 0.008),
    seed: (levelNumber * 1103515245 + 12345) >>> 0,
    sun: 150 + Math.min(100, Math.floor(tier / 5) * 10),
    hpMul: 1 + Math.min(0.6, tier * 0.01),
    spdMul: 1 + Math.min(0.2, tier * 0.003),
    sunInc: SUN_INC,
  };
  let generated = genLevel(params);
  /* High tiers fall back gradually so the generator always stays solver-verified. */
  for (let i = 0; i < 12 && !generated.verified; i += 1) {
    params = {
      ...params,
      waves: Math.max(6, params.waves - 1),
      hpMul: Math.max(1, Number(((params.hpMul ?? 1) - 0.05).toFixed(2))),
      spdMul: Math.max(1, Number(((params.spdMul ?? 1) - 0.02).toFixed(2))),
      diff: Math.max(0.25, Number((params.diff - 0.05).toFixed(2))),
    };
    generated = genLevel(params);
  }
  const level: PlantsVsZombiesLevel = {
    ...baseLevel(generated),
    name: `Endless ${tier}`,
    target: generated.waves.length,
    first: "zombies",
    endless: true,
    level: levelNumber,
  };
  endlessCache.set(levelNumber, level);
  return level;
}

/** Seeded random level for the "random level" mode (always solver-verified). */
export function randomLevel(seed: number): PlantsVsZombiesLevel {
  const normalized = Math.abs(Math.floor(Number(seed) || 1234)) || 1234;
  const generated = genLevel(randParams(normalized));
  const first: Side = mulberry32((normalized ^ 0x9e3779b9) >>> 0)() < 0.5 ? "plants" : "zombies";
  return { ...baseLevel(generated), name: `Seed #${normalized}`, first };
}

export function levelConfig(index: number): PlantsVsZombiesLevel {
  return getLevel(plantsVsZombiesCampaign, Math.max(1, Math.floor(Number(index) || 1))).data;
}

export function levelLabel(index: number): string {
  const data = levelConfig(index);
  return index > CAMPAIGN_LEVELS ? `Endless ${index} - ${data.name}` : `Level ${index} - ${data.name}`;
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

/* --------------------------------- validator -------------------------------- */

export function validatePlantsVsZombiesLevel(data: PlantsVsZombiesLevel, index: number): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string, severity: LevelProblem["severity"] = "error"): void => {
    problems.push({ severity, code, message });
  };

  if (typeof data.name !== "string" || data.name.trim() === "") push("plants-vs-zombies/name", "Level name is empty.");
  if (![1, 3, 5].includes(data.lanes)) push("plants-vs-zombies/lanes", `lanes ${String(data.lanes)} must be 1, 3 or 5.`);
  if (!Number.isInteger(data.level) || data.level < 1) push("plants-vs-zombies/level", `level ${String(data.level)} is invalid.`);
  if (data.level !== index) push("plants-vs-zombies/level-index", `level ${data.level} does not match index ${index}.`);
  if (!Number.isFinite(data.sun) || data.sun < 0 || data.sun > 999) push("plants-vs-zombies/sun", `sun ${String(data.sun)} outside 0..999.`);
  if (!Number.isFinite(data.sunInc) || data.sunInc < 0 || data.sunInc > 100) {
    push("plants-vs-zombies/sun-inc", `sun income ${String(data.sunInc)} outside 0..100.`);
  }
  if (!Number.isFinite(data.hpMul) || data.hpMul < 0.1 || data.hpMul > 10) {
    push("plants-vs-zombies/hp", `hp multiplier ${String(data.hpMul)} outside 0.1..10.`);
  }
  if (!Number.isFinite(data.spdMul) || data.spdMul < 0.1 || data.spdMul > 10) {
    push("plants-vs-zombies/speed", `speed multiplier ${String(data.spdMul)} outside 0.1..10.`);
  }
  if (data.first !== "plants" && data.first !== "zombies") push("plants-vs-zombies/first", `first ${String(data.first)} is invalid.`);
  if (!Number.isInteger(data.target) || data.target < 0) push("plants-vs-zombies/target", `target ${String(data.target)} is invalid.`);

  if (!data.plants.length) push("plants-vs-zombies/plants", "Level offers no plant cards.");
  if (new Set(data.plants).size !== data.plants.length) push("plants-vs-zombies/plants-dup", "Duplicate plant cards.");
  for (const kind of data.plants) {
    if (!PLANT_KINDS.includes(kind)) push("plants-vs-zombies/plant", `Unknown plant "${String(kind)}".`);
  }
  if (!data.zombies.length) push("plants-vs-zombies/zombies", "Level offers no zombie cards.");
  if (new Set(data.zombies).size !== data.zombies.length) push("plants-vs-zombies/zombies-dup", "Duplicate zombie cards.");
  for (const kind of data.zombies) {
    if (!ZOMBIE_KINDS.includes(kind)) push("plants-vs-zombies/zombie", `Unknown zombie "${String(kind)}".`);
  }

  if (!Array.isArray(data.waves) || data.waves.length === 0) {
    push("plants-vs-zombies/waves", "Wave script is empty.");
  } else {
    let previous = -1;
    data.waves.forEach((wave, position) => {
      const tag = `wave ${position + 1}`;
      if (!Number.isFinite(wave.t) || wave.t < 0) push("plants-vs-zombies/wave-time", `${tag}: time ${String(wave.t)} is invalid.`);
      if (wave.t < previous) push("plants-vs-zombies/wave-order", `${tag}: waves must be sorted by time.`);
      previous = wave.t;
      if (!(wave.kind in ZOMBIES)) push("plants-vs-zombies/wave-kind", `${tag}: unknown zombie "${String(wave.kind)}".`);
      if (!Number.isInteger(wave.lane) || wave.lane < -1 || wave.lane >= data.lanes) {
        push("plants-vs-zombies/wave-lane", `${tag}: lane ${String(wave.lane)} outside -1..${data.lanes - 1}.`);
      }
    });
  }
  return problems;
}

export function isPlantsVsZombiesLevelSolvable(data: PlantsVsZombiesLevel): boolean {
  if (validatePlantsVsZombiesLevel(data, data.level).some((problem) => problem.severity === "error")) return false;
  return verifyLevel(data);
}

export const plantsVsZombiesValidator: LevelValidator<PlantsVsZombiesLevel> = {
  validate(level) {
    return validatePlantsVsZombiesLevel(level.data, level.index);
  },
  isSolvable(level) {
    return isPlantsVsZombiesLevelSolvable(level.data);
  },
  // No countSolutions: a lane-defense match has many valid ways to win.
};

export const plantsVsZombiesCampaign: LevelCampaign<PlantsVsZombiesLevel> = defineCampaign({
  gameId: GAME_ID,
  levels: staticLevels(
    GAME_ID,
    LEGACY_LEVELS.map((def, position) => expandLevel(def, position + 1)),
    { difficulty: difficultyFor },
  ),
  generate(index): LevelEnvelope<PlantsVsZombiesLevel> {
    return {
      id: `${GAME_ID}-endless-${index}`,
      index,
      difficulty: 10,
      data: endlessLevel(index),
    };
  },
});
