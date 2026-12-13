/*
 * Campaign data for lane-rush. Levels 1-100 are the legacy handcrafted
 * campaign from Gaming/lane-rush.js (the same deterministic table the old
 * game built at load time); 101+ is the legacy endless generator, seeded by
 * level number and never Math.random().
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  type LaneRushLevel,
  type ObstacleKind,
  type OpponentKind,
  type WeatherKind,
  clamp,
} from "./logic";

export { CAMPAIGN_LEVELS };

const TRACK_NAMES = [
  "City Warmup",
  "Harbor Dash",
  "Sunset Strip",
  "Market Mile",
  "Blue Bridge",
  "Neon Run",
  "Coast Line",
  "Downtown Sprint",
  "Tunnel Rush",
  "Ridge Road",
  "Desert Drift",
  "Canyon Pass",
  "Rainy Mile",
  "Fog Harbor",
  "Night Circuit",
  "Cargo Route",
  "Expressway",
  "Mountain Cut",
  "River Bend",
  "Metro Loop",
];

/** Legacy weather weighting (the pool, not the validator's unique list). */
const WEATHER_POOL: readonly WeatherKind[] = ["clear", "clear", "clear", "rain", "fog", "night"];

/** Ported 1:1 from the legacy handcraftedLevel(i). */
export function handcraftedLevel(i: number): LaneRushLevel {
  const n = i + 1;
  const tier = Math.floor(i / 10);
  const inTier = i % 10;
  const twoWay = tier >= 3 ? inTier % 3 === 0 || tier >= 7 : tier === 2 && inTier >= 7;
  const dist = 1600 + tier * 60 + (inTier % 5) * 40;
  const baseTarget = dist / 170 + tier * 2.2 + inTier * 0.35;
  const targetTime = Math.round((baseTarget + (twoWay ? 4 : 0)) * 10) / 10;
  const density = Math.round((0.82 + tier * 0.045 + inTier * 0.008 + (twoWay ? 0.08 : 0)) * 100) / 100;
  const speedMod = Math.round((1 + tier * 0.012 + inTier * 0.002) * 100) / 100;
  const weather =
    tier < 2 ? "clear" : WEATHER_POOL[(tier + inTier) % WEATHER_POOL.length] ?? "clear";
  const obstacle: ObstacleKind =
    tier >= 5 ? (inTier % 4 === 0 ? "heavy" : inTier % 4 === 2 ? "trucks" : "normal") : "normal";
  const opp: OpponentKind =
    tier === 0 && inTier < 4 ? "none" : tier >= 8 ? "bot-fast" : tier >= 4 ? "bot" : "bot-easy";
  const seed = (n * 1103515245 + 12345) >>> 0;
  const name = `${TRACK_NAMES[i % TRACK_NAMES.length] ?? "Track"} ${n}`;
  return { id: n, name, dist, targetTime, twoWay, seed, density, speedMod, weather, obstacle, opp };
}

/** The 100 legacy campaign entries. */
const LEGACY_LEVELS: readonly LaneRushLevel[] = Array.from({ length: CAMPAIGN_LEVELS }, (_, i) =>
  handcraftedLevel(i),
);

/** Ported 1:1 from the legacy generateEndlessLevel(n) for 101+. */
export function generateEndlessLevel(n: number): LaneRushLevel {
  const i = Math.max(0, n - 101);
  const tier = 10 + Math.floor(i / 15);
  const twoWay = i % 2 === 0 || tier > 12;
  const dist = 1800 + (i % 12) * 50;
  const density = Math.min(1.55, 1.15 + i * 0.004);
  const speedMod = Math.min(1.25, 1.1 + i * 0.0015);
  const targetTime =
    Math.round((dist / 165 + 18 + i * 0.25 + (twoWay ? 4 : 0)) * 10) / 10;
  const weather = WEATHER_POOL[(i + 3) % WEATHER_POOL.length] ?? "clear";
  const obstacle: ObstacleKind = i % 3 === 0 ? "heavy" : i % 3 === 1 ? "trucks" : "normal";
  const opp: OpponentKind = i % 5 === 0 ? "none" : "bot-fast";
  const seed = (n * 1664525 + 1013904223) >>> 0;
  return {
    id: n,
    name: `Endless ${n}`,
    dist,
    targetTime,
    twoWay,
    seed,
    density,
    speedMod,
    weather,
    obstacle,
    opp,
    endless: true,
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const laneRushCampaign: LevelCampaign<LaneRushLevel> = defineCampaign({
  gameId: "lane-rush",
  levels: staticLevels("lane-rush", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `lane-rush-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
});

export function levelConfig(index: number): LaneRushLevel {
  return getLevel(laneRushCampaign, clamp(Math.floor(index), 1, Number.MAX_SAFE_INTEGER)).data;
}
