/*
 * Campaign data for shape-merge: the 100 handcrafted levels ported verbatim
 * from the legacy atom-merge campaign, plus the deterministic endless generator used
 * from level 101 onwards.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { ARENA, SEQ, shapeAt, mulberry32 } from "./logic";

export interface StartShape {
  shape: number;
  x: number;
  y: number;
}

export interface ShapeMergeLevel extends PuzzleLevelData {
  /** Shape that must be produced by a merge to clear the level. */
  goalShape: number;
  /** Drop queue, cycled when exhausted. */
  queue: number[];
  /** Pieces already resting in the arena when the level starts. */
  start: StartShape[];
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  goalShape: number;
  queue: number[];
  start: StartShape[];
}

/* Ported verbatim from the legacy atom-merge campaign (100 handcrafted levels). */
const LEGACY_LEVELS: LegacyLevel[] = [
  // 1-10: basics - create Triangle/Quadrilateral
  { id: 1, goalShape: 1, queue: [0,0,0,0,1,1], start: [] },
  { id: 2, goalShape: 1, queue: [0,0,0,0,0,0], start: [] },
  { id: 3, goalShape: 1, queue: [0,0,1,0,0,1], start: [{ shape: 0, x: 120, y: 396 }] },
  { id: 4, goalShape: 2, queue: [0,0,1,1,0,0,1,1], start: [] },
  { id: 5, goalShape: 2, queue: [0,0,1,1,2,2], start: [] },
  { id: 6, goalShape: 2, queue: [0,0,0,0,1,1,1,1], start: [{ shape: 0, x: 260, y: 396 }] },
  { id: 7, goalShape: 2, queue: [0,1,0,1,0,1,0,1], start: [{ shape: 1, x: 100, y: 392 }] },
  { id: 8, goalShape: 2, queue: [0,0,1,1,0,0,1,1,2,2], start: [{ shape: 0, x: 420, y: 396 }] },
  { id: 9, goalShape: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [] },
  { id: 10, goalShape: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 0, x: 80, y: 396 }, { shape: 0, x: 440, y: 396 }] },
  // 11-20: Pentagon target, light preloads
  { id: 11, goalShape: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 260, y: 392 }] },
  { id: 12, goalShape: 3, queue: [0,0,0,0,1,1,2,2,1,1,2,2], start: [{ shape: 0, x: 150, y: 396 }, { shape: 1, x: 370, y: 392 }] },
  { id: 13, goalShape: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 260, y: 388 }] },
  { id: 14, goalShape: 3, queue: [0,0,1,1,0,0,1,1,2,2,2,2], start: [{ shape: 0, x: 110, y: 396 }, { shape: 0, x: 410, y: 396 }] },
  { id: 15, goalShape: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 130, y: 392 }, { shape: 1, x: 390, y: 392 }] },
  { id: 16, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [] },
  { id: 17, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 0, x: 260, y: 396 }] },
  { id: 18, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 100, y: 392 }, { shape: 1, x: 420, y: 392 }] },
  { id: 19, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 260, y: 388 }] },
  { id: 20, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 0, x: 80, y: 396 }, { shape: 0, x: 260, y: 396 }, { shape: 0, x: 440, y: 396 }] },
  // 21-30: Hexagon target, more preloads
  { id: 21, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 160, y: 392 }, { shape: 2, x: 360, y: 388 }] },
  { id: 22, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 130, y: 388 }, { shape: 2, x: 390, y: 388 }] },
  { id: 23, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 90, y: 392 }, { shape: 1, x: 260, y: 392 }, { shape: 1, x: 430, y: 392 }] },
  { id: 24, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 260, y: 384 }] },
  { id: 25, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 0, x: 70, y: 396 }, { shape: 1, x: 200, y: 392 }, { shape: 1, x: 320, y: 392 }, { shape: 0, x: 450, y: 396 }] },
  { id: 26, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 100, y: 388 }, { shape: 0, x: 260, y: 396 }, { shape: 2, x: 420, y: 388 }] },
  { id: 27, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 120, y: 392 }, { shape: 2, x: 260, y: 388 }, { shape: 1, x: 400, y: 392 }] },
  { id: 28, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 0, x: 60, y: 396 }, { shape: 0, x: 150, y: 396 }, { shape: 0, x: 370, y: 396 }, { shape: 0, x: 460, y: 396 }] },
  { id: 29, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 150, y: 384 }, { shape: 1, x: 370, y: 392 }] },
  { id: 30, goalShape: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 90, y: 388 }, { shape: 2, x: 260, y: 388 }, { shape: 2, x: 430, y: 388 }] },
  // 31-40: Pentagram target introduced
  { id: 31, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [] },
  { id: 32, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 0, x: 120, y: 396 }, { shape: 0, x: 400, y: 396 }] },
  { id: 33, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 260, y: 392 }] },
  { id: 34, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 140, y: 392 }, { shape: 1, x: 380, y: 392 }] },
  { id: 35, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 260, y: 388 }] },
  { id: 36, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 0, x: 80, y: 396 }, { shape: 1, x: 260, y: 392 }, { shape: 0, x: 440, y: 396 }] },
  { id: 37, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 120, y: 388 }, { shape: 2, x: 400, y: 388 }] },
  { id: 38, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 100, y: 392 }, { shape: 2, x: 260, y: 388 }, { shape: 1, x: 420, y: 392 }] },
  { id: 39, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 260, y: 384 }] },
  { id: 40, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 0, x: 70, y: 396 }, { shape: 0, x: 170, y: 396 }, { shape: 0, x: 350, y: 396 }, { shape: 0, x: 450, y: 396 }] },
  // 41-50: Pentagram with denser starts
  { id: 41, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 90, y: 388 }, { shape: 1, x: 260, y: 392 }, { shape: 2, x: 430, y: 388 }] },
  { id: 42, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 140, y: 384 }, { shape: 3, x: 380, y: 384 }] },
  { id: 43, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 80, y: 392 }, { shape: 1, x: 200, y: 392 }, { shape: 1, x: 320, y: 392 }, { shape: 1, x: 440, y: 392 }] },
  { id: 44, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 110, y: 388 }, { shape: 2, x: 260, y: 388 }, { shape: 2, x: 410, y: 388 }] },
  { id: 45, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 260, y: 384 }, { shape: 1, x: 120, y: 392 }, { shape: 1, x: 400, y: 392 }] },
  { id: 46, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 0, x: 60, y: 396 }, { shape: 2, x: 180, y: 388 }, { shape: 2, x: 340, y: 388 }, { shape: 0, x: 460, y: 396 }] },
  { id: 47, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 260, y: 380 }] },
  { id: 48, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 100, y: 384 }, { shape: 2, x: 260, y: 388 }, { shape: 3, x: 420, y: 384 }] },
  { id: 49, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 70, y: 392 }, { shape: 2, x: 170, y: 388 }, { shape: 2, x: 350, y: 388 }, { shape: 1, x: 450, y: 392 }] },
  { id: 50, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 80, y: 388 }, { shape: 3, x: 260, y: 384 }, { shape: 2, x: 440, y: 388 }] },
  // 51-60: tighter queues / crowded
  { id: 51, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 60, y: 392 }, { shape: 1, x: 160, y: 392 }, { shape: 1, x: 360, y: 392 }, { shape: 1, x: 460, y: 392 }] },
  { id: 52, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 120, y: 384 }, { shape: 3, x: 260, y: 384 }, { shape: 3, x: 400, y: 384 }] },
  { id: 53, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 70, y: 388 }, { shape: 2, x: 190, y: 388 }, { shape: 2, x: 330, y: 388 }, { shape: 2, x: 450, y: 388 }] },
  { id: 54, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 160, y: 380 }, { shape: 2, x: 360, y: 388 }] },
  { id: 55, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 260, y: 380 }, { shape: 1, x: 100, y: 392 }, { shape: 1, x: 420, y: 392 }] },
  { id: 56, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 90, y: 384 }, { shape: 3, x: 260, y: 384 }, { shape: 3, x: 430, y: 384 }] },
  { id: 57, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 60, y: 388 }, { shape: 3, x: 200, y: 384 }, { shape: 3, x: 320, y: 384 }, { shape: 2, x: 460, y: 388 }] },
  { id: 58, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 140, y: 380 }, { shape: 4, x: 380, y: 380 }] },
  { id: 59, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 60, y: 392 }, { shape: 2, x: 150, y: 388 }, { shape: 3, x: 260, y: 384 }, { shape: 2, x: 370, y: 388 }, { shape: 1, x: 460, y: 392 }] },
  { id: 60, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 80, y: 384 }, { shape: 4, x: 260, y: 380 }, { shape: 3, x: 440, y: 384 }] },
  // 61-70: advanced Pentagram
  { id: 61, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 60, y: 388 }, { shape: 2, x: 150, y: 388 }, { shape: 2, x: 370, y: 388 }, { shape: 2, x: 460, y: 388 }] },
  { id: 62, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 120, y: 380 }, { shape: 3, x: 260, y: 384 }, { shape: 4, x: 400, y: 380 }] },
  { id: 63, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 70, y: 384 }, { shape: 3, x: 180, y: 384 }, { shape: 3, x: 340, y: 384 }, { shape: 3, x: 450, y: 384 }] },
  { id: 64, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 100, y: 380 }, { shape: 4, x: 260, y: 380 }, { shape: 4, x: 420, y: 380 }] },
  { id: 65, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 60, y: 388 }, { shape: 3, x: 160, y: 384 }, { shape: 4, x: 260, y: 380 }, { shape: 3, x: 360, y: 384 }, { shape: 2, x: 460, y: 388 }] },
  { id: 66, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 1, x: 50, y: 392 }, { shape: 2, x: 130, y: 388 }, { shape: 3, x: 260, y: 384 }, { shape: 2, x: 390, y: 388 }, { shape: 1, x: 470, y: 392 }] },
  { id: 67, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 80, y: 380 }, { shape: 3, x: 200, y: 384 }, { shape: 3, x: 320, y: 384 }, { shape: 4, x: 440, y: 380 }] },
  { id: 68, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 60, y: 384 }, { shape: 4, x: 170, y: 380 }, { shape: 4, x: 350, y: 380 }, { shape: 3, x: 460, y: 384 }] },
  { id: 69, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 50, y: 388 }, { shape: 2, x: 140, y: 388 }, { shape: 3, x: 260, y: 384 }, { shape: 2, x: 380, y: 388 }, { shape: 2, x: 470, y: 388 }] },
  { id: 70, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 110, y: 380 }, { shape: 4, x: 260, y: 380 }, { shape: 4, x: 410, y: 380 }] },
  // 71-80: hard Pentagram
  { id: 71, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 60, y: 384 }, { shape: 3, x: 150, y: 384 }, { shape: 3, x: 370, y: 384 }, { shape: 3, x: 460, y: 384 }] },
  { id: 72, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 90, y: 380 }, { shape: 4, x: 200, y: 380 }, { shape: 4, x: 320, y: 380 }, { shape: 4, x: 430, y: 380 }] },
  { id: 73, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 50, y: 388 }, { shape: 3, x: 140, y: 384 }, { shape: 4, x: 260, y: 380 }, { shape: 3, x: 380, y: 384 }, { shape: 2, x: 470, y: 388 }] },
  { id: 74, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 70, y: 384 }, { shape: 4, x: 170, y: 380 }, { shape: 3, x: 260, y: 384 }, { shape: 4, x: 350, y: 380 }, { shape: 3, x: 450, y: 384 }] },
  { id: 75, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 70, y: 380 }, { shape: 4, x: 170, y: 380 }, { shape: 4, x: 350, y: 380 }, { shape: 4, x: 450, y: 380 }] },
  { id: 76, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 60, y: 388 }, { shape: 2, x: 140, y: 388 }, { shape: 3, x: 260, y: 384 }, { shape: 2, x: 380, y: 388 }, { shape: 2, x: 460, y: 388 }] },
  { id: 77, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 50, y: 384 }, { shape: 3, x: 140, y: 384 }, { shape: 4, x: 260, y: 380 }, { shape: 3, x: 380, y: 384 }, { shape: 3, x: 470, y: 384 }] },
  { id: 78, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 60, y: 380 }, { shape: 3, x: 160, y: 384 }, { shape: 3, x: 360, y: 384 }, { shape: 4, x: 460, y: 380 }] },
  { id: 79, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 80, y: 380 }, { shape: 4, x: 180, y: 380 }, { shape: 3, x: 320, y: 384 }, { shape: 4, x: 440, y: 380 }] },
  { id: 80, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 60, y: 384 }, { shape: 4, x: 150, y: 380 }, { shape: 4, x: 370, y: 380 }, { shape: 3, x: 460, y: 384 }] },
  // 81-90: very hard Pentagram
  { id: 81, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 60, y: 380 }, { shape: 4, x: 150, y: 380 }, { shape: 4, x: 370, y: 380 }, { shape: 4, x: 460, y: 380 }] },
  { id: 82, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 50, y: 384 }, { shape: 4, x: 140, y: 380 }, { shape: 4, x: 380, y: 380 }, { shape: 3, x: 470, y: 384 }] },
  { id: 83, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 70, y: 380 }, { shape: 3, x: 170, y: 384 }, { shape: 4, x: 260, y: 380 }, { shape: 3, x: 350, y: 384 }, { shape: 4, x: 450, y: 380 }] },
  { id: 84, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 50, y: 388 }, { shape: 3, x: 130, y: 384 }, { shape: 3, x: 260, y: 384 }, { shape: 3, x: 390, y: 384 }, { shape: 2, x: 470, y: 388 }] },
  { id: 85, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 60, y: 380 }, { shape: 4, x: 160, y: 380 }, { shape: 3, x: 260, y: 384 }, { shape: 4, x: 360, y: 380 }, { shape: 4, x: 460, y: 380 }] },
  { id: 86, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 50, y: 384 }, { shape: 3, x: 130, y: 384 }, { shape: 4, x: 260, y: 380 }, { shape: 3, x: 390, y: 384 }, { shape: 3, x: 470, y: 384 }] },
  { id: 87, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 70, y: 380 }, { shape: 4, x: 160, y: 380 }, { shape: 4, x: 360, y: 380 }, { shape: 4, x: 450, y: 380 }] },
  { id: 88, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 60, y: 384 }, { shape: 4, x: 140, y: 380 }, { shape: 4, x: 260, y: 380 }, { shape: 4, x: 380, y: 380 }, { shape: 3, x: 460, y: 384 }] },
  { id: 89, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 60, y: 380 }, { shape: 4, x: 140, y: 380 }, { shape: 4, x: 380, y: 380 }, { shape: 4, x: 460, y: 380 }] },
  { id: 90, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 50, y: 384 }, { shape: 4, x: 130, y: 380 }, { shape: 3, x: 260, y: 384 }, { shape: 4, x: 390, y: 380 }, { shape: 3, x: 470, y: 384 }] },
  // 91-100: milestone Pentagram
  { id: 91, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 50, y: 380 }, { shape: 4, x: 130, y: 380 }, { shape: 4, x: 390, y: 380 }, { shape: 4, x: 470, y: 380 }] },
  { id: 92, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 50, y: 384 }, { shape: 4, x: 130, y: 380 }, { shape: 4, x: 260, y: 380 }, { shape: 4, x: 390, y: 380 }, { shape: 3, x: 470, y: 384 }] },
  { id: 93, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 60, y: 380 }, { shape: 4, x: 140, y: 380 }, { shape: 4, x: 260, y: 380 }, { shape: 4, x: 380, y: 380 }, { shape: 4, x: 460, y: 380 }] },
  { id: 94, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 2, x: 50, y: 388 }, { shape: 3, x: 120, y: 384 }, { shape: 4, x: 200, y: 380 }, { shape: 4, x: 320, y: 380 }, { shape: 3, x: 400, y: 384 }, { shape: 2, x: 470, y: 388 }] },
  { id: 95, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 50, y: 380 }, { shape: 4, x: 130, y: 380 }, { shape: 3, x: 260, y: 384 }, { shape: 4, x: 390, y: 380 }, { shape: 4, x: 470, y: 380 }] },
  { id: 96, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 60, y: 380 }, { shape: 3, x: 140, y: 384 }, { shape: 4, x: 220, y: 380 }, { shape: 4, x: 300, y: 380 }, { shape: 3, x: 380, y: 384 }, { shape: 4, x: 460, y: 380 }] },
  { id: 97, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 50, y: 384 }, { shape: 4, x: 120, y: 380 }, { shape: 4, x: 200, y: 380 }, { shape: 4, x: 320, y: 380 }, { shape: 4, x: 400, y: 380 }, { shape: 3, x: 470, y: 384 }] },
  { id: 98, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 50, y: 380 }, { shape: 4, x: 120, y: 380 }, { shape: 4, x: 200, y: 380 }, { shape: 4, x: 320, y: 380 }, { shape: 4, x: 400, y: 380 }, { shape: 4, x: 470, y: 380 }] },
  { id: 99, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 3, x: 40, y: 384 }, { shape: 4, x: 110, y: 380 }, { shape: 4, x: 190, y: 380 }, { shape: 4, x: 330, y: 380 }, { shape: 4, x: 410, y: 380 }, { shape: 3, x: 480, y: 384 }] },
  { id: 100, goalShape: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ shape: 4, x: 50, y: 380 }, { shape: 4, x: 120, y: 380 }, { shape: 4, x: 190, y: 380 }, { shape: 3, x: 260, y: 384 }, { shape: 4, x: 330, y: 380 }, { shape: 4, x: 400, y: 380 }, { shape: 4, x: 470, y: 380 }] },
];

export const CAMPAIGN_LEVELS = LEGACY_LEVELS.length;

function toLevel(entry: LegacyLevel): ShapeMergeLevel {
  return {
    goalShape: entry.goalShape,
    queue: [...entry.queue],
    start: entry.start.map((piece) => ({ ...piece })),
    objective: { type: "merge", target: entry.goalShape },
  };
}

function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  if (!level) return 1;
  return Math.max(1, Math.min(10, level.goalShape * 2 - 1 + Math.floor((index - 1) / 25)));
}

/** Stable per-index seed: the endless generator never uses Math.random(). */
function seedFor(index: number): number {
  return (index * 2654435761) >>> 0;
}

/** Port of the legacy endless generator, byte-for-byte on the RNG calls. */
export function generateLevel(index: number): ShapeMergeLevel {
  const rng = mulberry32(seedFor(index));
  const tier = Math.min(5, 3 + Math.floor((index - 101) / 30));
  const goalShape = tier === 3 ? (rng() < 0.5 ? 4 : 5) : 5;

  const queue = [...SEQ];
  if (rng() < 0.3) queue.push(0, 0);
  if (rng() < 0.2) queue.push(1, 1);

  const count = Math.min(5, Math.floor(rng() * 4) + (index > 130 ? 1 : 0));
  const start: StartShape[] = [];
  const used: Array<{ x: number; r: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const shape = Math.min(4, 1 + Math.floor(rng() * 4));
    const radius = shapeAt(shape).radius;
    let x = 60 + Math.floor(rng() * (ARENA.width - 120));
    let tries = 0;
    while (tries < 30 && used.some((entry) => Math.abs(entry.x - x) < entry.r + radius + 6)) {
      x = 60 + Math.floor(rng() * (ARENA.width - 120));
      tries += 1;
    }
    used.push({ x, r: radius });
    start.push({ shape, x, y: ARENA.floor - radius });
  }

  return { goalShape, queue, start, endless: true, objective: { type: "merge", target: goalShape } };
}

export const shapeMergeCampaign: LevelCampaign<ShapeMergeLevel> = {
  gameId: "shape-merge",
  levels: staticLevels("shape-merge", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `shape-merge-${index}`,
      index,
      difficulty: 10,
      data: generateLevel(index),
    };
  },
};

export function levelConfig(index: number): ShapeMergeLevel {
  return getLevel(shapeMergeCampaign, index).data;
}
