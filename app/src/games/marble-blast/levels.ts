/*
 * Campaign data for Marble Blast.
 *
 * Levels 1-100 are the legacy handcrafted table from Gaming/marble-blast.js
 * (spiral path, marble counts, target, par and chain cadence), extracted
 * programmatically so no level is retyped by hand. Level 101+ uses the legacy
 * deterministic endless generator, seeded by level index.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign, LevelProblem } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  MARBLE_SPACING,
  buildPath,
  mulberry32,
  type MarbleLevelRules,
  type SpiralConfig,
} from "./logic";

export { CAMPAIGN_LEVELS };

/** `[turns, outer radius, inner radius, direction, start turn]` */
export type SpiralTuple = [number, number, number, number, number];

export interface MarbleBlastLevel extends PuzzleLevelData {
  legacyId: number;
  path: SpiralTuple;
  counts: number[];
  target: number;
  par: number;
  speed: number;
  spawnEvery: number;
  endless?: boolean;
}

interface LegacyLevelDef {
  id: number;
  path: SpiralTuple;
  counts: number[];
  target: number;
  par: number;
  mods: { speed: number; spawnEvery: number };
}

/* Extracted verbatim from the legacy LEVELS table (100 handcrafted levels). */
const LEGACY_LEVELS: LegacyLevelDef[] = [
  { id: 1, path: [2.4, 184, 36, 1, 0.75], counts: [6, 6, 6], target: 18, par: 7, mods: { speed: 10, spawnEvery: 0.55 } },
  { id: 2, path: [2.3, 178, 34, -1, 0.6], counts: [6, 6, 6], target: 18, par: 7, mods: { speed: 10.2, spawnEvery: 0.546 } },
  { id: 3, path: [2.4, 184, 36, 1, 0.75], counts: [12, 6, 6], target: 24, par: 9, mods: { speed: 10.3, spawnEvery: 0.542 } },
  { id: 4, path: [2.2, 170, 32, 1, 0.9], counts: [6, 12, 6], target: 24, par: 9, mods: { speed: 10.5, spawnEvery: 0.538 } },
  { id: 5, path: [2.3, 178, 34, -1, 0.6], counts: [12, 12, 6], target: 30, par: 10, mods: { speed: 10.7, spawnEvery: 0.534 } },
  { id: 6, path: [2.4, 184, 36, 1, 0.75], counts: [6, 12, 12], target: 30, par: 10, mods: { speed: 10.8, spawnEvery: 0.53 } },
  { id: 7, path: [2.5, 186, 38, -1, 0.5], counts: [12, 6, 12], target: 30, par: 10, mods: { speed: 11, spawnEvery: 0.526 } },
  { id: 8, path: [2.2, 170, 32, 1, 0.9], counts: [12, 12, 12], target: 36, par: 12, mods: { speed: 11.2, spawnEvery: 0.522 } },
  { id: 9, path: [2.3, 178, 34, -1, 0.6], counts: [18, 12, 6], target: 36, par: 12, mods: { speed: 11.3, spawnEvery: 0.518 } },
  { id: 10, path: [2.4, 184, 36, 1, 0.75], counts: [12, 18, 12], target: 42, par: 14, mods: { speed: 11.5, spawnEvery: 0.514 } },
  { id: 11, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 6, 6], target: 36, par: 12, mods: { speed: 11.7, spawnEvery: 0.51 } },
  { id: 12, path: [2.2, 170, 32, 1, 0.9], counts: [6, 12, 12, 6], target: 36, par: 12, mods: { speed: 11.8, spawnEvery: 0.506 } },
  { id: 13, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 6], target: 42, par: 14, mods: { speed: 12, spawnEvery: 0.502 } },
  { id: 14, path: [2.3, 178, 34, -1, 0.6], counts: [12, 6, 12, 12], target: 42, par: 14, mods: { speed: 12.2, spawnEvery: 0.498 } },
  { id: 15, path: [2.5, 186, 38, -1, 0.5], counts: [18, 12, 6, 6], target: 42, par: 14, mods: { speed: 12.3, spawnEvery: 0.494 } },
  { id: 16, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 12, 6], target: 42, par: 14, mods: { speed: 12.5, spawnEvery: 0.49 } },
  { id: 17, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 12.7, spawnEvery: 0.486 } },
  { id: 18, path: [2.35, 180, 33, -1, 0.8], counts: [18, 6, 12, 12], target: 48, par: 15, mods: { speed: 12.8, spawnEvery: 0.482 } },
  { id: 19, path: [2.3, 178, 34, -1, 0.6], counts: [12, 18, 12, 6], target: 48, par: 15, mods: { speed: 13, spawnEvery: 0.478 } },
  { id: 20, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 13.2, spawnEvery: 0.474 } },
  { id: 21, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 6], target: 42, par: 14, mods: { speed: 13.3, spawnEvery: 0.47 } },
  { id: 22, path: [2.2, 170, 32, 1, 0.9], counts: [18, 12, 6, 6], target: 42, par: 14, mods: { speed: 13.5, spawnEvery: 0.466 } },
  { id: 23, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 12, 6], target: 48, par: 15, mods: { speed: 13.7, spawnEvery: 0.462 } },
  { id: 24, path: [2.3, 178, 34, -1, 0.6], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 13.8, spawnEvery: 0.458 } },
  { id: 25, path: [2.35, 180, 33, -1, 0.8], counts: [18, 12, 12, 6], target: 48, par: 15, mods: { speed: 14, spawnEvery: 0.454 } },
  { id: 26, path: [2.1, 164, 32, 1, 0.25], counts: [24, 6, 6, 6], target: 42, par: 14, mods: { speed: 14.2, spawnEvery: 0.45 } },
  { id: 27, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 18, 6], target: 48, par: 15, mods: { speed: 14.3, spawnEvery: 0.446 } },
  { id: 28, path: [2.45, 182, 36, 1, 0.15], counts: [18, 18, 6, 6], target: 48, par: 15, mods: { speed: 14.5, spawnEvery: 0.442 } },
  { id: 29, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 14.7, spawnEvery: 0.438 } },
  { id: 30, path: [2.6, 188, 40, 1, 0.35], counts: [18, 12, 12, 12], target: 54, par: 17, mods: { speed: 14.8, spawnEvery: 0.434 } },
  { id: 31, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 15, spawnEvery: 0.43 } },
  { id: 32, path: [2.3, 178, 34, -1, 0.6], counts: [18, 6, 12, 12], target: 48, par: 15, mods: { speed: 15.2, spawnEvery: 0.426 } },
  { id: 33, path: [2.2, 170, 32, 1, 0.9], counts: [18, 12, 12, 6], target: 48, par: 15, mods: { speed: 15.3, spawnEvery: 0.422 } },
  { id: 34, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 12, 12], target: 54, par: 17, mods: { speed: 15.5, spawnEvery: 0.418 } },
  { id: 35, path: [2.45, 182, 36, 1, 0.15], counts: [12, 12, 18, 12], target: 54, par: 17, mods: { speed: 15.7, spawnEvery: 0.414 } },
  { id: 36, path: [2.1, 164, 32, 1, 0.25], counts: [18, 6, 12, 6], target: 42, par: 14, mods: { speed: 15.8, spawnEvery: 0.41 } },
  { id: 37, path: [2.4, 184, 36, 1, 0.75], counts: [18, 18, 12, 6], target: 54, par: 17, mods: { speed: 16, spawnEvery: 0.406 } },
  { id: 38, path: [2.6, 188, 40, 1, 0.35], counts: [18, 12, 12, 12], target: 54, par: 17, mods: { speed: 16.2, spawnEvery: 0.402 } },
  { id: 39, path: [2.45, 182, 36, 1, 0.15], counts: [12, 18, 18, 6], target: 54, par: 17, mods: { speed: 16.3, spawnEvery: 0.398 } },
  { id: 40, path: [2.5, 186, 38, -1, 0.5], counts: [18, 18, 12, 12], target: 60, par: 19, mods: { speed: 16.5, spawnEvery: 0.394 } },
  { id: 41, path: [2.3, 178, 34, -1, 0.6], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 16.7, spawnEvery: 0.39 } },
  { id: 42, path: [2.4, 184, 36, 1, 0.75], counts: [18, 12, 12, 12], target: 54, par: 17, mods: { speed: 16.8, spawnEvery: 0.386 } },
  { id: 43, path: [2.2, 170, 32, 1, 0.9], counts: [18, 18, 6, 6], target: 48, par: 15, mods: { speed: 17, spawnEvery: 0.382 } },
  { id: 44, path: [2.5, 186, 38, -1, 0.5], counts: [18, 12, 18, 6], target: 54, par: 17, mods: { speed: 17.2, spawnEvery: 0.378 } },
  { id: 45, path: [2.45, 182, 36, 1, 0.15], counts: [12, 18, 12, 12], target: 54, par: 17, mods: { speed: 17.3, spawnEvery: 0.374 } },
  { id: 46, path: [2.1, 164, 32, 1, 0.25], counts: [12, 12, 12, 6], target: 42, par: 14, mods: { speed: 17.5, spawnEvery: 0.37 } },
  { id: 47, path: [2.4, 184, 36, 1, 0.75], counts: [18, 18, 12, 6], target: 54, par: 17, mods: { speed: 17.7, spawnEvery: 0.366 } },
  { id: 48, path: [2.6, 188, 40, 1, 0.35], counts: [18, 18, 12, 12], target: 60, par: 19, mods: { speed: 17.8, spawnEvery: 0.362 } },
  { id: 49, path: [2.45, 182, 36, 1, 0.15], counts: [12, 18, 18, 6], target: 54, par: 17, mods: { speed: 18, spawnEvery: 0.358 } },
  { id: 50, path: [2.5, 186, 38, -1, 0.5], counts: [18, 12, 18, 12], target: 60, par: 19, mods: { speed: 18.2, spawnEvery: 0.354 } },
  { id: 51, path: [2.4, 184, 36, 1, 0.75], counts: [12, 18, 12, 12], target: 54, par: 17, mods: { speed: 18.3, spawnEvery: 0.35 } },
  { id: 52, path: [2.45, 182, 36, 1, 0.15], counts: [18, 12, 12, 12], target: 54, par: 17, mods: { speed: 18.5, spawnEvery: 0.346 } },
  { id: 53, path: [2.5, 186, 38, -1, 0.5], counts: [18, 18, 6, 12], target: 54, par: 17, mods: { speed: 18.7, spawnEvery: 0.342 } },
  { id: 54, path: [2.6, 188, 40, 1, 0.35], counts: [18, 12, 12, 12], target: 54, par: 17, mods: { speed: 18.8, spawnEvery: 0.338 } },
  { id: 55, path: [2.45, 182, 36, 1, 0.15], counts: [12, 18, 12, 12], target: 54, par: 17, mods: { speed: 19, spawnEvery: 0.334 } },
  { id: 56, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 18, 12], target: 54, par: 17, mods: { speed: 19.2, spawnEvery: 0.33 } },
  { id: 57, path: [2.5, 186, 38, -1, 0.5], counts: [18, 12, 18, 6], target: 54, par: 17, mods: { speed: 19.3, spawnEvery: 0.326 } },
  { id: 58, path: [2.6, 188, 40, 1, 0.35], counts: [18, 18, 12, 12], target: 60, par: 19, mods: { speed: 19.5, spawnEvery: 0.322 } },
  { id: 59, path: [2.4, 184, 36, 1, 0.75], counts: [24, 12, 12, 6], target: 54, par: 17, mods: { speed: 19.7, spawnEvery: 0.318 } },
  { id: 60, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 18, 12], target: 60, par: 19, mods: { speed: 19.8, spawnEvery: 0.314 } },
  { id: 61, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 12, 6], target: 54, par: 17, mods: { speed: 20, spawnEvery: 0.31 } },
  { id: 62, path: [2.45, 182, 36, 1, 0.15], counts: [6, 12, 12, 12, 12], target: 54, par: 17, mods: { speed: 20.2, spawnEvery: 0.306 } },
  { id: 63, path: [2.5, 186, 38, -1, 0.5], counts: [12, 6, 12, 12, 12], target: 54, par: 17, mods: { speed: 20.3, spawnEvery: 0.302 } },
  { id: 64, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 6, 12, 12], target: 54, par: 17, mods: { speed: 20.5, spawnEvery: 0.298 } },
  { id: 65, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 6, 12], target: 54, par: 17, mods: { speed: 20.7, spawnEvery: 0.294 } },
  { id: 66, path: [2.45, 182, 36, 1, 0.15], counts: [6, 12, 12, 12, 12], target: 54, par: 17, mods: { speed: 20.8, spawnEvery: 0.29 } },
  { id: 67, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 12, 6, 6], target: 54, par: 17, mods: { speed: 21, spawnEvery: 0.286 } },
  { id: 68, path: [2.6, 188, 40, 1, 0.35], counts: [6, 18, 12, 6, 12], target: 54, par: 17, mods: { speed: 21.2, spawnEvery: 0.282 } },
  { id: 69, path: [2.4, 184, 36, 1, 0.75], counts: [18, 12, 6, 12, 6], target: 54, par: 17, mods: { speed: 21.3, spawnEvery: 0.278 } },
  { id: 70, path: [2.45, 182, 36, 1, 0.15], counts: [12, 12, 12, 12, 6], target: 54, par: 17, mods: { speed: 21.5, spawnEvery: 0.274 } },
  { id: 71, path: [2.4, 184, 36, 1, 0.75], counts: [18, 12, 6, 12, 6], target: 54, par: 17, mods: { speed: 21.7, spawnEvery: 0.27 } },
  { id: 72, path: [2.45, 182, 36, 1, 0.15], counts: [6, 18, 12, 6, 12], target: 54, par: 17, mods: { speed: 21.8, spawnEvery: 0.266 } },
  { id: 73, path: [2.5, 186, 38, -1, 0.5], counts: [12, 6, 18, 12, 6], target: 54, par: 17, mods: { speed: 22, spawnEvery: 0.262 } },
  { id: 74, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 12, 12, 12], target: 60, par: 19, mods: { speed: 22.2, spawnEvery: 0.258 } },
  { id: 75, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 12, 12, 6], target: 54, par: 17, mods: { speed: 22.3, spawnEvery: 0.254 } },
  { id: 76, path: [2.5, 186, 38, -1, 0.5], counts: [18, 12, 6, 12, 12], target: 60, par: 19, mods: { speed: 22.5, spawnEvery: 0.25 } },
  { id: 77, path: [2.45, 182, 36, 1, 0.15], counts: [6, 18, 12, 6, 12], target: 54, par: 17, mods: { speed: 22.7, spawnEvery: 0.246 } },
  { id: 78, path: [2.6, 188, 40, 1, 0.35], counts: [12, 18, 6, 12, 12], target: 60, par: 19, mods: { speed: 22.8, spawnEvery: 0.242 } },
  { id: 79, path: [2.4, 184, 36, 1, 0.75], counts: [18, 6, 12, 12, 6], target: 54, par: 17, mods: { speed: 23, spawnEvery: 0.238 } },
  { id: 80, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 12, 12, 12], target: 60, par: 19, mods: { speed: 23.2, spawnEvery: 0.234 } },
  { id: 81, path: [2.5, 186, 38, -1, 0.5], counts: [18, 6, 12, 12, 12], target: 60, par: 19, mods: { speed: 23.3, spawnEvery: 0.23 } },
  { id: 82, path: [2.6, 188, 40, 1, 0.35], counts: [6, 18, 12, 12, 12], target: 60, par: 19, mods: { speed: 23.5, spawnEvery: 0.226 } },
  { id: 83, path: [2.4, 184, 36, 1, 0.75], counts: [12, 6, 12, 18, 6], target: 54, par: 17, mods: { speed: 23.7, spawnEvery: 0.222 } },
  { id: 84, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 18, 12, 6], target: 60, par: 19, mods: { speed: 23.8, spawnEvery: 0.218 } },
  { id: 85, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 6, 12, 12], target: 60, par: 19, mods: { speed: 24, spawnEvery: 0.214 } },
  { id: 86, path: [2.45, 182, 36, 1, 0.15], counts: [18, 12, 12, 6, 6], target: 54, par: 17, mods: { speed: 24.2, spawnEvery: 0.21 } },
  { id: 87, path: [2.6, 188, 40, 1, 0.35], counts: [6, 12, 12, 18, 12], target: 60, par: 19, mods: { speed: 24.3, spawnEvery: 0.206 } },
  { id: 88, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 6, 18, 12], target: 60, par: 19, mods: { speed: 24.5, spawnEvery: 0.202 } },
  { id: 89, path: [2.6, 188, 40, 1, 0.35], counts: [18, 12, 12, 12, 6], target: 60, par: 19, mods: { speed: 24.7, spawnEvery: 0.198 } },
  { id: 90, path: [2.5, 186, 38, -1, 0.5], counts: [12, 6, 18, 12, 12], target: 60, par: 19, mods: { speed: 24.8, spawnEvery: 0.194 } },
  { id: 91, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 6, 12, 12], target: 60, par: 19, mods: { speed: 25, spawnEvery: 0.19 } },
  { id: 92, path: [2.6, 188, 40, 1, 0.35], counts: [18, 6, 12, 12, 12], target: 60, par: 19, mods: { speed: 25.2, spawnEvery: 0.19 } },
  { id: 93, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 18, 6, 12], target: 60, par: 19, mods: { speed: 25.3, spawnEvery: 0.188 } },
  { id: 94, path: [2.6, 188, 40, 1, 0.35], counts: [6, 12, 18, 12, 12], target: 60, par: 19, mods: { speed: 25.5, spawnEvery: 0.188 } },
  { id: 95, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 12, 6, 18], target: 60, par: 19, mods: { speed: 25.7, spawnEvery: 0.186 } },
  { id: 96, path: [2.6, 188, 40, 1, 0.35], counts: [18, 12, 6, 12, 12], target: 60, par: 19, mods: { speed: 25.8, spawnEvery: 0.186 } },
  { id: 97, path: [2.5, 186, 38, -1, 0.5], counts: [12, 6, 12, 18, 12], target: 60, par: 19, mods: { speed: 26, spawnEvery: 0.184 } },
  { id: 98, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 6, 12, 18], target: 60, par: 19, mods: { speed: 26.2, spawnEvery: 0.184 } },
  { id: 99, path: [2.5, 186, 38, -1, 0.5], counts: [6, 18, 12, 12, 12], target: 60, par: 19, mods: { speed: 26.3, spawnEvery: 0.182 } },
  { id: 100, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 12, 12, 12], target: 60, par: 19, mods: { speed: 26.5, spawnEvery: 0.18 } },
];

/* ------------------------------- level rules ------------------------------ */

export function spiralConfigOf(level: MarbleBlastLevel): SpiralConfig {
  const [turns, outer, inner, dir, start] = level.path;
  return { turns, outer, inner, dir, start };
}

export function rulesOf(level: MarbleBlastLevel): MarbleLevelRules {
  return {
    path: spiralConfigOf(level),
    counts: level.counts,
    target: level.target,
    par: level.par,
    speed: level.speed,
    spawnEvery: level.spawnEvery,
  };
}

/** Deterministic per-level seed: same level always deals the same chain. */
export function levelSeed(index: number): number {
  return (Math.max(1, Math.floor(index)) * 2654435761) >>> 0;
}

function toLevel(entry: LegacyLevelDef): MarbleBlastLevel {
  return {
    legacyId: entry.id,
    path: entry.path.slice() as SpiralTuple,
    counts: [...entry.counts],
    target: entry.target,
    par: entry.par,
    speed: entry.mods.speed,
    spawnEvery: entry.mods.spawnEvery,
    objective: { type: "clear" },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* ----------------------------- endless 101+ ------------------------------ */

/**
 * Ported legacy endless generator: deterministic spiral, colour mix and
 * cadence for level 101+. Every colour count stays a multiple of 6.
 */
export function generateEndlessLevel(n: number): MarbleBlastLevel {
  const index = Math.max(101, Math.floor(n));
  const k = Math.max(1, index - CAMPAIGN_LEVELS);
  const rnd = mulberry32((index * 2654435761) >>> 0);
  const colors = k < 3 ? 4 : 5;
  const units = Math.min(10, 9 + Math.min(1, Math.floor((k - 1) / 10)));
  let left = units;
  const counts: number[] = [];
  for (let c = 0; c < colors; c += 1) {
    const slotsLeft = colors - c;
    const take =
      c === colors - 1 ? left : 1 + Math.floor(rnd() * Math.max(1, left - (slotsLeft - 1)));
    counts.push(take * 6);
    left -= take;
  }
  const target = units * 6;
  const turns = Math.round((2.5 + (index % 3) * 0.08) * 100) / 100;
  const outer = 184 + (index % 2) * 2;
  const inner = 34 + (index % 4) * 2;
  const dir = index % 2 === 0 ? -1 : 1;
  const start = Math.round((0.15 + (index % 6) * 0.12) * 100) / 100;
  const speed = Math.round(Math.min(30, 26.5 + k * 0.12) * 10) / 10;
  const spawnEvery = Math.round(Math.max(0.15, 0.18 - k * 0.002) * 1000) / 1000;
  return {
    legacyId: index,
    path: [turns, outer, inner, dir, start],
    counts,
    target,
    par: Math.ceil(target / 3.4) + 1,
    speed,
    spawnEvery,
    endless: true,
    objective: { type: "clear" },
  };
}

/* -------------------------------- checks ---------------------------------- */

/** Structural problems with a level definition (empty array = valid). */
export function levelProblems(level: MarbleBlastLevel): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  const path = level.path;
  if (!Array.isArray(path) || path.length !== 5 || path.some((value) => !Number.isFinite(value))) {
    push("marble/path", "Path must be [turns, outer, inner, direction, start].");
  } else {
    const [turns, outer, inner, dir, start] = path;
    if (turns < 0.5 || turns > 8) push("marble/path-turns", `Turns ${turns} is out of range.`);
    if (outer < 80 || outer > 300) push("marble/path-outer", `Outer radius ${outer} is out of range.`);
    if (inner < 16 || inner >= outer - 30) push("marble/path-inner", `Inner radius ${inner} is out of range.`);
    if (dir !== 1 && dir !== -1) push("marble/path-dir", `Direction ${dir} must be 1 or -1.`);
    if (start < 0 || start > 1) push("marble/path-start", `Start ${start} must be within one turn.`);
    if (problems.length === 0) {
      const total = buildPath({ turns, outer, inner, dir, start }).total;
      if (total < MARBLE_SPACING * 6) push("marble/path-length", `Spiral is too short (${Math.round(total)}px).`);
    }
  }

  if (!Array.isArray(level.counts) || level.counts.length === 0) {
    push("marble/counts", "Marble counts are empty.");
  } else {
    if (level.counts.length > 5) push("marble/colors", "At most five marble colours are supported.");
    level.counts.forEach((count, color) => {
      if (!Number.isInteger(count) || count <= 0) push("marble/count", `Colour ${color} count ${count} is invalid.`);
      else if (count % 3 !== 0) push("marble/count-run", `Colour ${color} count ${count} is not a multiple of 3.`);
    });
    const total = level.counts.reduce((sum, count) => sum + count, 0);
    if (total !== level.target) push("marble/target", `Target ${level.target} != marble total ${total}.`);
  }

  if (!Number.isInteger(level.par) || level.par <= 0) push("marble/par", `Par ${level.par} must be positive.`);
  if (!Number.isFinite(level.speed) || level.speed <= 0) push("marble/speed", `Speed ${level.speed} must be positive.`);
  if (!Number.isFinite(level.spawnEvery) || level.spawnEvery <= 0) {
    push("marble/spawn-every", `Spawn interval ${level.spawnEvery} must be positive.`);
  }
  return problems;
}

/**
 * Legacy solvability guarantee: every colour count is a multiple of 6 and the
 * shooter only offers colours present in the chain, so each colour can always
 * be matched away in triples before the spiral drains.
 */
export function isLevelSolvable(level: MarbleBlastLevel): boolean {
  if (levelProblems(level).length > 0) return false;
  const total = level.counts.reduce((sum, count) => sum + count, 0);
  if (total !== level.target || total <= 0) return false;
  return level.counts.every((count) => count % 3 === 0);
}

/* -------------------------------- campaign -------------------------------- */

export const marbleBlastCampaign: LevelCampaign<MarbleBlastLevel> = {
  gameId: "marble-blast",
  levels: staticLevels("marble-blast", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `marble-blast-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): MarbleBlastLevel {
  return getLevel(marbleBlastCampaign, index).data;
}
