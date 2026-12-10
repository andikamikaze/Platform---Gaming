/*
 * Campaign data for atom-merge: the 100 handcrafted levels ported verbatim
 * from Gaming/atom-merge.js, plus the deterministic endless generator used
 * from level 101 onwards.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { ARENA, SEQ, elementAt, mulberry32 } from "./logic";

export interface StartAtom {
  el: number;
  x: number;
  y: number;
}

export interface AtomMergeLevel extends PuzzleLevelData {
  /** Element that must be produced by a merge to clear the level. */
  goalEl: number;
  /** Drop queue, cycled when exhausted. */
  queue: number[];
  /** Atoms already resting in the arena when the level starts. */
  start: StartAtom[];
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  goalEl: number;
  queue: number[];
  start: StartAtom[];
}

/* Ported verbatim from Gaming/atom-merge.js (100 handcrafted levels). */
const LEGACY_LEVELS: LegacyLevel[] = [
  // 1-10: basics - create He/Li
  { id: 1, goalEl: 1, queue: [0,0,0,0,1,1], start: [] },
  { id: 2, goalEl: 1, queue: [0,0,0,0,0,0], start: [] },
  { id: 3, goalEl: 1, queue: [0,0,1,0,0,1], start: [{ el: 0, x: 120, y: 396 }] },
  { id: 4, goalEl: 2, queue: [0,0,1,1,0,0,1,1], start: [] },
  { id: 5, goalEl: 2, queue: [0,0,1,1,2,2], start: [] },
  { id: 6, goalEl: 2, queue: [0,0,0,0,1,1,1,1], start: [{ el: 0, x: 260, y: 396 }] },
  { id: 7, goalEl: 2, queue: [0,1,0,1,0,1,0,1], start: [{ el: 1, x: 100, y: 392 }] },
  { id: 8, goalEl: 2, queue: [0,0,1,1,0,0,1,1,2,2], start: [{ el: 0, x: 420, y: 396 }] },
  { id: 9, goalEl: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [] },
  { id: 10, goalEl: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 80, y: 396 }, { el: 0, x: 440, y: 396 }] },
  // 11-20: Be target, light preloads
  { id: 11, goalEl: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 260, y: 392 }] },
  { id: 12, goalEl: 3, queue: [0,0,0,0,1,1,2,2,1,1,2,2], start: [{ el: 0, x: 150, y: 396 }, { el: 1, x: 370, y: 392 }] },
  { id: 13, goalEl: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 260, y: 388 }] },
  { id: 14, goalEl: 3, queue: [0,0,1,1,0,0,1,1,2,2,2,2], start: [{ el: 0, x: 110, y: 396 }, { el: 0, x: 410, y: 396 }] },
  { id: 15, goalEl: 3, queue: [0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 130, y: 392 }, { el: 1, x: 390, y: 392 }] },
  { id: 16, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [] },
  { id: 17, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 260, y: 396 }] },
  { id: 18, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 100, y: 392 }, { el: 1, x: 420, y: 392 }] },
  { id: 19, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 260, y: 388 }] },
  { id: 20, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 80, y: 396 }, { el: 0, x: 260, y: 396 }, { el: 0, x: 440, y: 396 }] },
  // 21-30: B target, more preloads
  { id: 21, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 160, y: 392 }, { el: 2, x: 360, y: 388 }] },
  { id: 22, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 130, y: 388 }, { el: 2, x: 390, y: 388 }] },
  { id: 23, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 90, y: 392 }, { el: 1, x: 260, y: 392 }, { el: 1, x: 430, y: 392 }] },
  { id: 24, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 260, y: 384 }] },
  { id: 25, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 70, y: 396 }, { el: 1, x: 200, y: 392 }, { el: 1, x: 320, y: 392 }, { el: 0, x: 450, y: 396 }] },
  { id: 26, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 100, y: 388 }, { el: 0, x: 260, y: 396 }, { el: 2, x: 420, y: 388 }] },
  { id: 27, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 120, y: 392 }, { el: 2, x: 260, y: 388 }, { el: 1, x: 400, y: 392 }] },
  { id: 28, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 60, y: 396 }, { el: 0, x: 150, y: 396 }, { el: 0, x: 370, y: 396 }, { el: 0, x: 460, y: 396 }] },
  { id: 29, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 150, y: 384 }, { el: 1, x: 370, y: 392 }] },
  { id: 30, goalEl: 4, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 90, y: 388 }, { el: 2, x: 260, y: 388 }, { el: 2, x: 430, y: 388 }] },
  // 31-40: Carbon target introduced
  { id: 31, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [] },
  { id: 32, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 120, y: 396 }, { el: 0, x: 400, y: 396 }] },
  { id: 33, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 260, y: 392 }] },
  { id: 34, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 140, y: 392 }, { el: 1, x: 380, y: 392 }] },
  { id: 35, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 260, y: 388 }] },
  { id: 36, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 80, y: 396 }, { el: 1, x: 260, y: 392 }, { el: 0, x: 440, y: 396 }] },
  { id: 37, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 120, y: 388 }, { el: 2, x: 400, y: 388 }] },
  { id: 38, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 100, y: 392 }, { el: 2, x: 260, y: 388 }, { el: 1, x: 420, y: 392 }] },
  { id: 39, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 260, y: 384 }] },
  { id: 40, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 70, y: 396 }, { el: 0, x: 170, y: 396 }, { el: 0, x: 350, y: 396 }, { el: 0, x: 450, y: 396 }] },
  // 41-50: Carbon with denser starts
  { id: 41, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 90, y: 388 }, { el: 1, x: 260, y: 392 }, { el: 2, x: 430, y: 388 }] },
  { id: 42, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 140, y: 384 }, { el: 3, x: 380, y: 384 }] },
  { id: 43, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 80, y: 392 }, { el: 1, x: 200, y: 392 }, { el: 1, x: 320, y: 392 }, { el: 1, x: 440, y: 392 }] },
  { id: 44, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 110, y: 388 }, { el: 2, x: 260, y: 388 }, { el: 2, x: 410, y: 388 }] },
  { id: 45, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 260, y: 384 }, { el: 1, x: 120, y: 392 }, { el: 1, x: 400, y: 392 }] },
  { id: 46, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 0, x: 60, y: 396 }, { el: 2, x: 180, y: 388 }, { el: 2, x: 340, y: 388 }, { el: 0, x: 460, y: 396 }] },
  { id: 47, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 260, y: 380 }] },
  { id: 48, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 100, y: 384 }, { el: 2, x: 260, y: 388 }, { el: 3, x: 420, y: 384 }] },
  { id: 49, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 70, y: 392 }, { el: 2, x: 170, y: 388 }, { el: 2, x: 350, y: 388 }, { el: 1, x: 450, y: 392 }] },
  { id: 50, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 80, y: 388 }, { el: 3, x: 260, y: 384 }, { el: 2, x: 440, y: 388 }] },
  // 51-60: tighter queues / crowded
  { id: 51, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 60, y: 392 }, { el: 1, x: 160, y: 392 }, { el: 1, x: 360, y: 392 }, { el: 1, x: 460, y: 392 }] },
  { id: 52, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 120, y: 384 }, { el: 3, x: 260, y: 384 }, { el: 3, x: 400, y: 384 }] },
  { id: 53, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 70, y: 388 }, { el: 2, x: 190, y: 388 }, { el: 2, x: 330, y: 388 }, { el: 2, x: 450, y: 388 }] },
  { id: 54, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 160, y: 380 }, { el: 2, x: 360, y: 388 }] },
  { id: 55, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 260, y: 380 }, { el: 1, x: 100, y: 392 }, { el: 1, x: 420, y: 392 }] },
  { id: 56, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 90, y: 384 }, { el: 3, x: 260, y: 384 }, { el: 3, x: 430, y: 384 }] },
  { id: 57, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 60, y: 388 }, { el: 3, x: 200, y: 384 }, { el: 3, x: 320, y: 384 }, { el: 2, x: 460, y: 388 }] },
  { id: 58, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 140, y: 380 }, { el: 4, x: 380, y: 380 }] },
  { id: 59, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 60, y: 392 }, { el: 2, x: 150, y: 388 }, { el: 3, x: 260, y: 384 }, { el: 2, x: 370, y: 388 }, { el: 1, x: 460, y: 392 }] },
  { id: 60, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 80, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 440, y: 384 }] },
  // 61-70: advanced C
  { id: 61, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 60, y: 388 }, { el: 2, x: 150, y: 388 }, { el: 2, x: 370, y: 388 }, { el: 2, x: 460, y: 388 }] },
  { id: 62, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 120, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 400, y: 380 }] },
  { id: 63, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 70, y: 384 }, { el: 3, x: 180, y: 384 }, { el: 3, x: 340, y: 384 }, { el: 3, x: 450, y: 384 }] },
  { id: 64, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 100, y: 380 }, { el: 4, x: 260, y: 380 }, { el: 4, x: 420, y: 380 }] },
  { id: 65, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 60, y: 388 }, { el: 3, x: 160, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 360, y: 384 }, { el: 2, x: 460, y: 388 }] },
  { id: 66, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 1, x: 50, y: 392 }, { el: 2, x: 130, y: 388 }, { el: 3, x: 260, y: 384 }, { el: 2, x: 390, y: 388 }, { el: 1, x: 470, y: 392 }] },
  { id: 67, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 80, y: 380 }, { el: 3, x: 200, y: 384 }, { el: 3, x: 320, y: 384 }, { el: 4, x: 440, y: 380 }] },
  { id: 68, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 60, y: 384 }, { el: 4, x: 170, y: 380 }, { el: 4, x: 350, y: 380 }, { el: 3, x: 460, y: 384 }] },
  { id: 69, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 50, y: 388 }, { el: 2, x: 140, y: 388 }, { el: 3, x: 260, y: 384 }, { el: 2, x: 380, y: 388 }, { el: 2, x: 470, y: 388 }] },
  { id: 70, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 110, y: 380 }, { el: 4, x: 260, y: 380 }, { el: 4, x: 410, y: 380 }] },
  // 71-80: hard C
  { id: 71, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 60, y: 384 }, { el: 3, x: 150, y: 384 }, { el: 3, x: 370, y: 384 }, { el: 3, x: 460, y: 384 }] },
  { id: 72, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 90, y: 380 }, { el: 4, x: 200, y: 380 }, { el: 4, x: 320, y: 380 }, { el: 4, x: 430, y: 380 }] },
  { id: 73, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 50, y: 388 }, { el: 3, x: 140, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 380, y: 384 }, { el: 2, x: 470, y: 388 }] },
  { id: 74, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 70, y: 384 }, { el: 4, x: 170, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 350, y: 380 }, { el: 3, x: 450, y: 384 }] },
  { id: 75, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 70, y: 380 }, { el: 4, x: 170, y: 380 }, { el: 4, x: 350, y: 380 }, { el: 4, x: 450, y: 380 }] },
  { id: 76, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 60, y: 388 }, { el: 2, x: 140, y: 388 }, { el: 3, x: 260, y: 384 }, { el: 2, x: 380, y: 388 }, { el: 2, x: 460, y: 388 }] },
  { id: 77, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 3, x: 140, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 380, y: 384 }, { el: 3, x: 470, y: 384 }] },
  { id: 78, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 3, x: 160, y: 384 }, { el: 3, x: 360, y: 384 }, { el: 4, x: 460, y: 380 }] },
  { id: 79, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 80, y: 380 }, { el: 4, x: 180, y: 380 }, { el: 3, x: 320, y: 384 }, { el: 4, x: 440, y: 380 }] },
  { id: 80, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 60, y: 384 }, { el: 4, x: 150, y: 380 }, { el: 4, x: 370, y: 380 }, { el: 3, x: 460, y: 384 }] },
  // 81-90: very hard C
  { id: 81, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 4, x: 150, y: 380 }, { el: 4, x: 370, y: 380 }, { el: 4, x: 460, y: 380 }] },
  { id: 82, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 4, x: 140, y: 380 }, { el: 4, x: 380, y: 380 }, { el: 3, x: 470, y: 384 }] },
  { id: 83, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 70, y: 380 }, { el: 3, x: 170, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 350, y: 384 }, { el: 4, x: 450, y: 380 }] },
  { id: 84, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 50, y: 388 }, { el: 3, x: 130, y: 384 }, { el: 3, x: 260, y: 384 }, { el: 3, x: 390, y: 384 }, { el: 2, x: 470, y: 388 }] },
  { id: 85, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 4, x: 160, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 360, y: 380 }, { el: 4, x: 460, y: 380 }] },
  { id: 86, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 3, x: 130, y: 384 }, { el: 4, x: 260, y: 380 }, { el: 3, x: 390, y: 384 }, { el: 3, x: 470, y: 384 }] },
  { id: 87, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 70, y: 380 }, { el: 4, x: 160, y: 380 }, { el: 4, x: 360, y: 380 }, { el: 4, x: 450, y: 380 }] },
  { id: 88, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 60, y: 384 }, { el: 4, x: 140, y: 380 }, { el: 4, x: 260, y: 380 }, { el: 4, x: 380, y: 380 }, { el: 3, x: 460, y: 384 }] },
  { id: 89, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 4, x: 140, y: 380 }, { el: 4, x: 380, y: 380 }, { el: 4, x: 460, y: 380 }] },
  { id: 90, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 4, x: 130, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 390, y: 380 }, { el: 3, x: 470, y: 384 }] },
  // 91-100: milestone C
  { id: 91, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 50, y: 380 }, { el: 4, x: 130, y: 380 }, { el: 4, x: 390, y: 380 }, { el: 4, x: 470, y: 380 }] },
  { id: 92, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 4, x: 130, y: 380 }, { el: 4, x: 260, y: 380 }, { el: 4, x: 390, y: 380 }, { el: 3, x: 470, y: 384 }] },
  { id: 93, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 4, x: 140, y: 380 }, { el: 4, x: 260, y: 380 }, { el: 4, x: 380, y: 380 }, { el: 4, x: 460, y: 380 }] },
  { id: 94, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 2, x: 50, y: 388 }, { el: 3, x: 120, y: 384 }, { el: 4, x: 200, y: 380 }, { el: 4, x: 320, y: 380 }, { el: 3, x: 400, y: 384 }, { el: 2, x: 470, y: 388 }] },
  { id: 95, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 50, y: 380 }, { el: 4, x: 130, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 390, y: 380 }, { el: 4, x: 470, y: 380 }] },
  { id: 96, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 60, y: 380 }, { el: 3, x: 140, y: 384 }, { el: 4, x: 220, y: 380 }, { el: 4, x: 300, y: 380 }, { el: 3, x: 380, y: 384 }, { el: 4, x: 460, y: 380 }] },
  { id: 97, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 50, y: 384 }, { el: 4, x: 120, y: 380 }, { el: 4, x: 200, y: 380 }, { el: 4, x: 320, y: 380 }, { el: 4, x: 400, y: 380 }, { el: 3, x: 470, y: 384 }] },
  { id: 98, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 50, y: 380 }, { el: 4, x: 120, y: 380 }, { el: 4, x: 200, y: 380 }, { el: 4, x: 320, y: 380 }, { el: 4, x: 400, y: 380 }, { el: 4, x: 470, y: 380 }] },
  { id: 99, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 3, x: 40, y: 384 }, { el: 4, x: 110, y: 380 }, { el: 4, x: 190, y: 380 }, { el: 4, x: 330, y: 380 }, { el: 4, x: 410, y: 380 }, { el: 3, x: 480, y: 384 }] },
  { id: 100, goalEl: 5, queue: [0,0,1,1,2,2,0,0,1,1,2,2,0,0,1,1,2,2], start: [{ el: 4, x: 50, y: 380 }, { el: 4, x: 120, y: 380 }, { el: 4, x: 190, y: 380 }, { el: 3, x: 260, y: 384 }, { el: 4, x: 330, y: 380 }, { el: 4, x: 400, y: 380 }, { el: 4, x: 470, y: 380 }] },
];

export const CAMPAIGN_LEVELS = LEGACY_LEVELS.length;

function toLevel(entry: LegacyLevel): AtomMergeLevel {
  return {
    goalEl: entry.goalEl,
    queue: [...entry.queue],
    start: entry.start.map((atom) => ({ ...atom })),
    objective: { type: "merge", target: entry.goalEl },
  };
}

function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  if (!level) return 1;
  return Math.max(1, Math.min(10, level.goalEl * 2 - 1 + Math.floor((index - 1) / 25)));
}

/** Stable per-index seed: the endless generator never uses Math.random(). */
function seedFor(index: number): number {
  return (index * 2654435761) >>> 0;
}

/** Port of the legacy endless generator, byte-for-byte on the RNG calls. */
export function generateLevel(index: number): AtomMergeLevel {
  const rng = mulberry32(seedFor(index));
  const tier = Math.min(5, 3 + Math.floor((index - 101) / 30));
  const goalEl = tier === 3 ? (rng() < 0.5 ? 4 : 5) : 5;

  const queue = [...SEQ];
  if (rng() < 0.3) queue.push(0, 0);
  if (rng() < 0.2) queue.push(1, 1);

  const count = Math.min(5, Math.floor(rng() * 4) + (index > 130 ? 1 : 0));
  const start: StartAtom[] = [];
  const used: Array<{ x: number; r: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const el = Math.min(4, 1 + Math.floor(rng() * 4));
    const radius = elementAt(el).radius;
    let x = 60 + Math.floor(rng() * (ARENA.width - 120));
    let tries = 0;
    while (tries < 30 && used.some((entry) => Math.abs(entry.x - x) < entry.r + radius + 6)) {
      x = 60 + Math.floor(rng() * (ARENA.width - 120));
      tries += 1;
    }
    used.push({ x, r: radius });
    start.push({ el, x, y: ARENA.floor - radius });
  }

  return { goalEl, queue, start, endless: true, objective: { type: "merge", target: goalEl } };
}

export const atomMergeCampaign: LevelCampaign<AtomMergeLevel> = {
  gameId: "atom-merge",
  levels: staticLevels("atom-merge", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `atom-merge-${index}`,
      index,
      difficulty: 10,
      data: generateLevel(index),
    };
  },
};

export function levelConfig(index: number): AtomMergeLevel {
  return getLevel(atomMergeCampaign, index).data;
}
