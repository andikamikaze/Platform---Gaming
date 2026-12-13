/*
 * Campaign data for piano-tiles. Levels 1-100 are the 100 handcrafted charts
 * from Gaming/piano-tiles.js (kept verbatim, in order); 101+ is the legacy
 * seeded endless generator in logic.ts.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  type PianoTilesLevel,
  type RawPianoTilesLevel,
  clamp,
  generateEndlessLevel,
  normalizeLevel,
} from "./logic";

/* Legacy table: lane sequence, tempo, timing window, target, tile gap and speed ramp. */
const LEGACY_LEVELS: readonly RawPianoTilesLevel[] = [
  { sequence: [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3], bpm: 72, window: { perfect: 26, good: 64 }, targetScore: 1020, gap: 220, speed0: 170, rate: 3, speedMax: 260 },
  { sequence: [3, 2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0], bpm: 73, window: { perfect: 26, good: 64 }, targetScore: 1110, gap: 219, speed0: 172, rate: 3.09, speedMax: 263 },
  { sequence: [0, 1, 0, 1, 2, 3, 2, 3, 2, 1, 2, 1], bpm: 74, window: { perfect: 26, good: 64 }, targetScore: 1114, gap: 219, speed0: 173, rate: 3.18, speedMax: 265 },
  { sequence: [0, 1, 0, 1, 2, 3, 2, 3, 1, 2, 1, 2], bpm: 75, window: { perfect: 26, good: 63 }, targetScore: 1205, gap: 218, speed0: 175, rate: 3.27, speedMax: 268 },
  { sequence: [1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0], bpm: 76, window: { perfect: 26, good: 63 }, targetScore: 1210, gap: 217, speed0: 177, rate: 3.36, speedMax: 271 },
  { sequence: [0, 2, 1, 3, 0, 2, 1, 3, 0, 2, 1, 3], bpm: 77, window: { perfect: 26, good: 63 }, targetScore: 1302, gap: 216, speed0: 179, rate: 3.45, speedMax: 273 },
  { sequence: [3, 1, 2, 0, 3, 1, 2, 0, 3, 1, 2, 0], bpm: 79, window: { perfect: 26, good: 63 }, targetScore: 1307, gap: 216, speed0: 180, rate: 3.55, speedMax: 276 },
  { sequence: [0, 1, 2, 1, 0, 1, 2, 3, 2, 1, 2, 3], bpm: 80, window: { perfect: 25, good: 63 }, targetScore: 1400, gap: 215, speed0: 182, rate: 3.64, speedMax: 278 },
  { sequence: [2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3], bpm: 81, window: { perfect: 25, good: 63 }, targetScore: 1405, gap: 214, speed0: 184, rate: 3.73, speedMax: 281 },
  { sequence: [0, 3, 1, 2, 0, 3, 2, 1, 0, 3, 1, 2], bpm: 82, window: { perfect: 25, good: 62 }, targetScore: 1425, gap: 214, speed0: 185, rate: 3.82, speedMax: 284 },
  { sequence: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2], bpm: 83, window: { perfect: 25, good: 62 }, targetScore: 1505, gap: 213, speed0: 187, rate: 3.91, speedMax: 286 },
  { sequence: [3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2], bpm: 84, window: { perfect: 25, good: 62 }, targetScore: 1600, gap: 212, speed0: 189, rate: 4, speedMax: 289 },
  { sequence: [0, 2, 1, 3, 2, 0, 1, 2, 1, 3, 2, 0, 1, 2, 1, 3, 2, 0], bpm: 85, window: { perfect: 25, good: 62 }, targetScore: 1606, gap: 212, speed0: 191, rate: 4.09, speedMax: 292 },
  { sequence: [1, 0, 2, 3, 1, 2, 1, 0, 2, 3, 1, 2, 1, 0, 2, 3, 1, 2, 1], bpm: 86, window: { perfect: 25, good: 62 }, targetScore: 1702, gap: 211, speed0: 192, rate: 4.18, speedMax: 294 },
  { sequence: [0, 1, 3, 2, 0, 1, 0, 1, 3, 2, 0, 1, 0, 1, 3, 2, 0, 1, 0], bpm: 87, window: { perfect: 25, good: 61 }, targetScore: 1709, gap: 210, speed0: 194, rate: 4.27, speedMax: 297 },
  { sequence: [2, 3, 1, 0, 2, 3, 2, 3, 1, 0, 2, 3, 2, 3, 1, 0, 2, 3, 2, 3], bpm: 88, window: { perfect: 25, good: 61 }, targetScore: 1806, gap: 209, speed0: 196, rate: 4.36, speedMax: 299 },
  { sequence: [1, 3, 0, 2, 1, 3, 1, 3, 0, 2, 1, 3, 1, 3, 0, 2, 1, 3, 1, 3], bpm: 89, window: { perfect: 25, good: 61 }, targetScore: 1813, gap: 209, speed0: 197, rate: 4.45, speedMax: 302 },
  { sequence: [0, 2, 3, 1, 0, 2, 0, 2, 3, 1, 0, 2, 0, 2, 3, 1, 0, 2, 0, 2, 3], bpm: 91, window: { perfect: 25, good: 61 }, targetScore: 1911, gap: 208, speed0: 199, rate: 4.55, speedMax: 305 },
  { sequence: [3, 1, 0, 2, 3, 1, 3, 1, 0, 2, 3, 1, 3, 1, 0, 2, 3, 1, 3, 1, 0], bpm: 92, window: { perfect: 25, good: 61 }, targetScore: 1919, gap: 207, speed0: 201, rate: 4.64, speedMax: 307 },
  { sequence: [2, 0, 3, 1, 2, 0, 2, 0, 3, 1, 2, 0, 2, 0, 3, 1, 2, 0, 2, 0, 3, 1], bpm: 93, window: { perfect: 24, good: 61 }, targetScore: 2018, gap: 207, speed0: 203, rate: 4.73, speedMax: 310 },
  { sequence: [1, 2, 0, 3, 1, 2, 1, 2, 0, 3, 1, 2, 1, 2, 0, 3, 1, 2, 1, 2, 0, 3, 1], bpm: 94, window: { perfect: 24, good: 60 }, targetScore: 2118, gap: 206, speed0: 204, rate: 4.82, speedMax: 313 },
  { sequence: [0, 3, 2, 1, 0, 3, 0, 1, 2, 1, 0, 3, 0, 1, 2, 1, 0, 3, 0, 1, 2, 1, 0], bpm: 95, window: { perfect: 24, good: 60 }, targetScore: 2126, gap: 205, speed0: 206, rate: 4.91, speedMax: 315 },
  { sequence: [3, 0, 1, 2, 3, 0, 3, 1, 2, 3, 0, 1, 3, 0, 1, 2, 3, 0, 3, 1, 2, 3, 0, 1], bpm: 96, window: { perfect: 24, good: 60 }, targetScore: 2227, gap: 204, speed0: 208, rate: 5, speedMax: 318 },
  { sequence: [2, 1, 3, 0, 2, 1, 2, 1, 3, 0, 2, 1, 2, 1, 3, 0, 2, 1, 2, 1, 3, 0, 2, 1], bpm: 97, window: { perfect: 24, good: 60 }, targetScore: 2235, gap: 204, speed0: 209, rate: 5.09, speedMax: 320 },
  { sequence: [1, 0, 3, 2, 1, 0, 1, 0, 3, 2, 1, 0, 1, 0, 3, 2, 1, 0, 1, 0, 3, 2, 1, 0, 1], bpm: 98, window: { perfect: 24, good: 60 }, targetScore: 2337, gap: 203, speed0: 211, rate: 5.18, speedMax: 323 },
  { sequence: [0, 2, 1, 3, 0, 2, 3, 0, 1, 2, 1, 3, 0, 2, 3, 0, 1, 2, 1, 3, 0, 2, 3, 0, 1], bpm: 99, window: { perfect: 24, good: 59 }, targetScore: 2346, gap: 202, speed0: 213, rate: 5.27, speedMax: 326 },
  { sequence: [1, 3, 2, 0, 1, 3, 0, 1, 2, 3, 2, 0, 1, 3, 0, 1, 2, 3, 2, 0, 1, 3, 0, 1, 2, 3], bpm: 100, window: { perfect: 24, good: 59 }, targetScore: 2449, gap: 202, speed0: 215, rate: 5.36, speedMax: 328 },
  { sequence: [0, 1, 3, 2, 1, 0, 2, 1, 0, 1, 3, 2, 1, 0, 2, 1, 0, 1, 3, 2, 1, 0, 2, 1, 0, 1], bpm: 101, window: { perfect: 24, good: 59 }, targetScore: 2458, gap: 201, speed0: 216, rate: 5.45, speedMax: 331 },
  { sequence: [2, 0, 3, 1, 2, 0, 1, 2, 3, 0, 3, 1, 2, 0, 1, 2, 3, 0, 3, 1, 2, 0, 1, 2, 3, 0, 3], bpm: 103, window: { perfect: 24, good: 59 }, targetScore: 2562, gap: 200, speed0: 218, rate: 5.55, speedMax: 334 },
  { sequence: [3, 1, 2, 0, 3, 2, 1, 2, 3, 1, 2, 0, 3, 2, 1, 2, 3, 1, 2, 0, 3, 2, 1, 2, 3, 1, 2], bpm: 104, window: { perfect: 24, good: 59 }, targetScore: 2572, gap: 199, speed0: 220, rate: 5.64, speedMax: 336 },
  { sequence: [0, 3, 1, 2, 3, 0, 2, 3, 0, 3, 1, 2, 3, 0, 2, 3, 0, 3, 1, 2, 3, 0, 2, 3, 0, 3, 1, 2], bpm: 105, window: { perfect: 24, good: 59 }, targetScore: 2677, gap: 199, speed0: 222, rate: 5.73, speedMax: 339 },
  { sequence: [1, 2, 0, 3, 2, 1, 3, 2, 1, 2, 0, 3, 2, 1, 3, 2, 1, 2, 0, 3, 2, 1, 3, 2, 1, 2, 0, 3], bpm: 106, window: { perfect: 23, good: 58 }, targetScore: 2687, gap: 198, speed0: 223, rate: 5.82, speedMax: 341 },
  { sequence: [2, 3, 0, 1, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3], bpm: 107, window: { perfect: 23, good: 58 }, targetScore: 2793, gap: 197, speed0: 225, rate: 5.91, speedMax: 344 },
  { sequence: [0, 2, 3, 1, 0, 3, 2, 3, 0, 2, 3, 1, 0, 3, 2, 3, 0, 2, 3, 1, 0, 3, 2, 3, 0, 2, 3, 1, 0], bpm: 108, window: { perfect: 23, good: 58 }, targetScore: 2803, gap: 197, speed0: 227, rate: 6, speedMax: 347 },
  { sequence: [1, 0, 3, 2, 0, 1, 2, 1, 2, 0, 3, 2, 0, 1, 2, 1, 2, 0, 3, 2, 0, 1, 2, 1, 2, 0, 3, 2, 0, 1], bpm: 109, window: { perfect: 23, good: 58 }, targetScore: 2911, gap: 196, speed0: 228, rate: 6.09, speedMax: 349 },
  { sequence: [3, 2, 0, 1, 2, 3, 1, 2, 3, 2, 0, 1, 2, 3, 1, 2, 3, 2, 0, 1, 2, 3, 1, 2, 3, 2, 0, 1, 2, 3], bpm: 110, window: { perfect: 23, good: 58 }, targetScore: 2921, gap: 195, speed0: 230, rate: 6.18, speedMax: 352 },
  { sequence: [2, 1, 0, 3, 1, 2, 3, 2, 3, 1, 0, 3, 1, 2, 3, 2, 3, 1, 0, 3, 1, 2, 3, 2, 3, 1, 0, 3, 1, 2, 3], bpm: 111, window: { perfect: 23, good: 57 }, targetScore: 3030, gap: 195, speed0: 232, rate: 6.27, speedMax: 355 },
  { sequence: [0, 1, 2, 3, 1, 0, 3, 0, 1, 2, 3, 0, 1, 0, 3, 0, 1, 2, 3, 0, 1, 0, 3, 0, 1, 2, 3, 0, 1, 0, 3], bpm: 112, window: { perfect: 23, good: 57 }, targetScore: 3041, gap: 194, speed0: 234, rate: 6.36, speedMax: 357 },
  { sequence: [3, 0, 2, 1, 0, 3, 1, 0, 3, 0, 2, 1, 0, 3, 1, 0, 3, 0, 2, 1, 0, 3, 1, 0, 3, 0, 2, 1, 0, 3, 1, 0], bpm: 113, window: { perfect: 23, good: 57 }, targetScore: 3150, gap: 193, speed0: 235, rate: 6.45, speedMax: 360 },
  { sequence: [1, 3, 0, 2, 3, 1, 2, 3, 1, 3, 0, 2, 3, 1, 2, 3, 1, 3, 0, 2, 3, 1, 2, 3, 1, 3, 0, 2, 3, 1, 2, 3], bpm: 115, window: { perfect: 23, good: 57 }, targetScore: 3161, gap: 192, speed0: 237, rate: 6.55, speedMax: 362 },
  { sequence: [2, 0, 1, 3, 0, 2, 3, 0, 2, 0, 1, 3, 0, 2, 3, 0, 2, 0, 1, 3, 0, 2, 3, 0, 2, 0, 1, 3, 0, 2, 3, 0, 2], bpm: 116, window: { perfect: 23, good: 57 }, targetScore: 3272, gap: 192, speed0: 239, rate: 6.64, speedMax: 365 },
  { sequence: [0, 3, 2, 0, 1, 3, 2, 3, 0, 3, 2, 0, 1, 3, 2, 3, 0, 3, 2, 0, 1, 3, 2, 3, 0, 3, 2, 0, 1, 3, 2, 3, 0, 3], bpm: 117, window: { perfect: 23, good: 57 }, targetScore: 3383, gap: 191, speed0: 240, rate: 6.73, speedMax: 368 },
  { sequence: [1, 2, 3, 0, 2, 1, 0, 1, 2, 3, 0, 1, 2, 1, 0, 1, 2, 3, 0, 1, 2, 1, 0, 1, 2, 3, 0, 1, 2, 1, 0, 1, 2, 3], bpm: 118, window: { perfect: 23, good: 56 }, targetScore: 3395, gap: 190, speed0: 242, rate: 6.82, speedMax: 370 },
  { sequence: [3, 1, 0, 2, 1, 3, 2, 3, 0, 1, 0, 2, 1, 3, 2, 3, 0, 1, 0, 2, 1, 3, 2, 3, 0, 1, 0, 2, 1, 3, 2, 3, 0, 1, 0], bpm: 119, window: { perfect: 23, good: 56 }, targetScore: 3507, gap: 190, speed0: 244, rate: 6.91, speedMax: 373 },
  { sequence: [2, 3, 1, 0, 3, 2, 0, 3, 2, 3, 1, 0, 3, 2, 0, 3, 2, 3, 1, 0, 3, 2, 0, 3, 2, 3, 1, 0, 3, 2, 0, 3, 2, 3, 1], bpm: 120, window: { perfect: 22, good: 56 }, targetScore: 3519, gap: 189, speed0: 246, rate: 7, speedMax: 376 },
  { sequence: [0, 3, 1, 2, 0, 1, 2, 1, 0, 2, 0, 3, 0, 2, 0, 3, 2, 1, 0, 1, 0, 3, 1, 2, 0, 3, 0, 1, 0, 2, 0, 3, 1, 0, 1, 3], bpm: 121, window: { perfect: 22, good: 56 }, targetScore: 3633, gap: 188, speed0: 247, rate: 7.09, speedMax: 378 },
  { sequence: [1, 2, 0, 3, 1, 2, 3, 2, 1, 3, 1, 2, 3, 0, 1, 0, 3, 2, 1, 2, 1, 2, 0, 3, 1, 0, 1, 2, 1, 3, 1, 2, 0, 1, 2, 0], bpm: 122, window: { perfect: 22, good: 56 }, targetScore: 3645, gap: 187, speed0: 249, rate: 7.18, speedMax: 381 },
  { sequence: [2, 1, 3, 0, 2, 1, 0, 1, 2, 0, 2, 1, 2, 0, 2, 3, 0, 1, 2, 3, 2, 1, 3, 0, 2, 3, 2, 1, 2, 0, 2, 1, 3, 2, 3, 0, 1], bpm: 123, window: { perfect: 22, good: 55 }, targetScore: 3760, gap: 187, speed0: 251, rate: 7.27, speedMax: 383 },
  { sequence: [3, 0, 2, 1, 3, 2, 1, 2, 3, 1, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 3, 1, 2, 1, 3, 0, 3, 2, 3, 1, 3, 0, 2, 3, 0, 1, 2], bpm: 124, window: { perfect: 22, good: 55 }, targetScore: 3773, gap: 186, speed0: 252, rate: 7.36, speedMax: 386 },
  { sequence: [0, 2, 3, 0, 1, 2, 3, 0, 1, 3, 0, 2, 1, 0, 1, 3, 2, 0, 1, 2, 0, 2, 3, 0, 1, 3, 0, 1, 2, 3, 0, 2, 3, 2, 1, 3, 2, 0], bpm: 125, window: { perfect: 22, good: 55 }, targetScore: 3888, gap: 185, speed0: 254, rate: 7.45, speedMax: 389 },
  { sequence: [1, 3, 2, 0, 3, 0, 1, 2, 3, 0, 1, 3, 0, 1, 3, 1, 0, 2, 3, 2, 1, 3, 2, 0, 3, 1, 2, 3, 0, 1, 2, 3, 2, 3, 0, 1, 0, 2], bpm: 127, window: { perfect: 22, good: 55 }, targetScore: 3902, gap: 185, speed0: 256, rate: 7.55, speedMax: 391 },
  { sequence: [2, 0, 1, 3, 0, 1, 2, 3, 0, 2, 3, 0, 3, 1, 0, 2, 1, 3, 0, 1, 2, 0, 1, 3, 0, 2, 3, 0, 1, 2, 3, 0, 1, 2, 0, 2, 1, 3, 0], bpm: 128, window: { perfect: 22, good: 55 }, targetScore: 4018, gap: 184, speed0: 258, rate: 7.64, speedMax: 394 },
  { sequence: [3, 1, 0, 2, 1, 2, 0, 2, 1, 0, 3, 1, 2, 3, 1, 3, 0, 2, 1, 2, 3, 1, 0, 2, 1, 3, 2, 3, 1, 0, 3, 1, 0, 1, 2, 3, 0, 2, 1], bpm: 129, window: { perfect: 22, good: 55 }, targetScore: 4032, gap: 183, speed0: 259, rate: 7.73, speedMax: 397 },
  { sequence: [0, 1, 3, 0, 2, 1, 2, 0, 2, 3, 0, 1, 2, 0, 2, 3, 1, 0, 2, 1, 0, 1, 3, 0, 2, 3, 0, 1, 2, 3, 0, 1, 3, 2, 3, 0, 1, 0, 2, 3], bpm: 130, window: { perfect: 22, good: 54 }, targetScore: 4149, gap: 183, speed0: 261, rate: 7.82, speedMax: 399 },
  { sequence: [1, 0, 2, 3, 0, 3, 1, 2, 0, 3, 1, 0, 1, 3, 0, 1, 3, 2, 0, 1, 2, 0, 2, 3, 0, 1, 2, 3, 0, 3, 1, 0, 2, 1, 0, 1, 3, 2, 0, 3], bpm: 131, window: { perfect: 22, good: 54 }, targetScore: 4164, gap: 182, speed0: 263, rate: 7.91, speedMax: 402 },
  { sequence: [2, 3, 1, 0, 3, 0, 1, 2, 3, 0, 2, 3, 0, 1, 3, 2, 0, 1, 3, 2, 3, 0, 1, 0, 3, 2, 3, 1, 3, 0, 2, 3, 1, 2, 3, 2, 0, 1, 3, 0, 1], bpm: 132, window: { perfect: 22, good: 54 }, targetScore: 4282, gap: 181, speed0: 264, rate: 8, speedMax: 404 },
  { sequence: [3, 2, 0, 1, 2, 1, 2, 0, 2, 1, 3, 2, 3, 1, 2, 3, 1, 0, 2, 3, 0, 2, 0, 1, 2, 3, 0, 1, 2, 1, 3, 2, 0, 3, 2, 3, 1, 0, 2, 1, 2], bpm: 133, window: { perfect: 21, good: 54 }, targetScore: 4297, gap: 180, speed0: 266, rate: 8.09, speedMax: 407 },
  { sequence: [0, 3, 2, 1, 0, 1, 3, 1, 0, 3, 0, 1, 0, 1, 0, 2, 3, 1, 0, 1, 0, 3, 2, 1, 0, 2, 1, 2, 0, 3, 0, 1, 2, 3, 0, 2, 3, 1, 0, 3, 2, 3], bpm: 134, window: { perfect: 21, good: 54 }, targetScore: 4416, gap: 180, speed0: 268, rate: 8.18, speedMax: 410 },
  { sequence: [1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 1, 2, 1, 0, 1, 3, 2, 0, 1, 0, 1, 2, 3, 0, 1, 3, 0, 1, 2, 3, 1, 2, 3, 2, 1, 3, 2, 0, 1, 2, 3, 2], bpm: 135, window: { perfect: 21, good: 53 }, targetScore: 4431, gap: 179, speed0: 270, rate: 8.27, speedMax: 412 },
  { sequence: [2, 1, 0, 3, 2, 3, 1, 3, 2, 1, 2, 1, 2, 3, 2, 0, 1, 3, 2, 3, 2, 1, 0, 3, 2, 0, 3, 0, 2, 1, 2, 1, 0, 1, 2, 0, 1, 3, 2, 1, 0, 1, 0], bpm: 136, window: { perfect: 21, good: 53 }, targetScore: 4552, gap: 178, speed0: 271, rate: 8.36, speedMax: 415 },
  { sequence: [3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 3, 1, 3, 2, 3, 1, 0, 2, 3, 2, 3, 0, 1, 2, 3, 1, 2, 3, 0, 1, 3, 0, 1, 0, 3, 1, 0, 2, 3, 0, 1, 0, 1, 2], bpm: 137, window: { perfect: 21, good: 53 }, targetScore: 4673, gap: 178, speed0: 273, rate: 8.45, speedMax: 418 },
  { sequence: [0, 2, 1, 3, 2, 3, 0, 1, 2, 0, 1, 2, 3, 0, 2, 0, 3, 1, 2, 3, 0, 2, 1, 3, 2, 0, 1, 2, 3, 0, 1, 2, 1, 2, 3, 0, 3, 1, 2, 0, 2, 3, 1, 3], bpm: 139, window: { perfect: 21, good: 53 }, targetScore: 4689, gap: 177, speed0: 275, rate: 8.55, speedMax: 420 },
  { sequence: [1, 3, 0, 2, 3, 0, 2, 0, 3, 1, 2, 3, 2, 3, 0, 1, 2, 0, 3, 0, 1, 3, 0, 2, 3, 1, 0, 1, 3, 1, 2, 3, 0, 1, 3, 1, 2, 0, 3, 1, 3, 0, 1, 2, 3], bpm: 140, window: { perfect: 21, good: 53 }, targetScore: 4811, gap: 176, speed0: 276, rate: 8.64, speedMax: 423 },
  { sequence: [2, 0, 3, 1, 0, 1, 2, 3, 0, 2, 3, 0, 1, 2, 0, 2, 1, 3, 0, 1, 2, 0, 3, 1, 0, 2, 3, 0, 1, 2, 3, 0, 3, 1, 0, 2, 1, 3, 0, 2, 0, 1, 3, 1, 0], bpm: 141, window: { perfect: 21, good: 53 }, targetScore: 4827, gap: 175, speed0: 278, rate: 8.73, speedMax: 425 },
  { sequence: [3, 1, 2, 0, 1, 2, 0, 2, 1, 3, 0, 1, 0, 1, 2, 3, 0, 2, 1, 2, 3, 1, 2, 0, 1, 3, 2, 3, 1, 3, 0, 1, 2, 3, 1, 3, 0, 2, 1, 3, 1, 2, 3, 0, 1, 3], bpm: 142, window: { perfect: 21, good: 52 }, targetScore: 4951, gap: 175, speed0: 280, rate: 8.82, speedMax: 428 },
  { sequence: [0, 3, 1, 0, 2, 1, 2, 3, 0, 3, 1, 3, 0, 1, 2, 3, 1, 2, 0, 1, 0, 3, 1, 0, 2, 3, 0, 2, 0, 3, 0, 1, 2, 3, 2, 3, 1, 2, 0, 3, 2, 3, 1, 0, 2, 3], bpm: 143, window: { perfect: 21, good: 52 }, targetScore: 4967, gap: 174, speed0: 282, rate: 8.91, speedMax: 431 },
  { sequence: [1, 0, 3, 2, 1, 2, 3, 0, 1, 0, 1, 0, 1, 2, 1, 0, 2, 3, 1, 2, 1, 0, 3, 2, 1, 0, 1, 3, 1, 0, 1, 0, 3, 0, 1, 0, 2, 3, 1, 0, 3, 0, 1, 2, 1, 0, 2], bpm: 144, window: { perfect: 21, good: 52 }, targetScore: 5092, gap: 173, speed0: 283, rate: 9, speedMax: 433 },
  { sequence: [2, 3, 0, 1, 2, 1, 2, 0, 2, 3, 2, 3, 2, 1, 2, 3, 1, 0, 2, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 2, 3, 0, 3, 2, 3, 1, 0, 2, 3, 0, 3, 1, 2, 3, 0, 1], bpm: 145, window: { perfect: 21, good: 52 }, targetScore: 5108, gap: 173, speed0: 285, rate: 9.09, speedMax: 436 },
  { sequence: [3, 2, 1, 0, 3, 0, 2, 0, 3, 2, 3, 2, 3, 0, 3, 1, 2, 0, 3, 0, 1, 2, 1, 0, 3, 1, 0, 1, 3, 2, 3, 2, 1, 2, 3, 1, 2, 0, 3, 2, 1, 2, 1, 0, 3, 1, 2, 3], bpm: 146, window: { perfect: 21, good: 52 }, targetScore: 5234, gap: 172, speed0: 287, rate: 9.18, speedMax: 439 },
  { sequence: [0, 1, 2, 0, 3, 0, 1, 3, 0, 1, 0, 1, 0, 1, 3, 2, 1, 3, 0, 3, 1, 2, 3, 0, 3, 2, 3, 0, 1, 2, 0, 1, 2, 3, 0, 2, 1, 3, 0, 1, 2, 1, 2, 0, 3, 2, 1, 2], bpm: 147, window: { perfect: 20, good: 51 }, targetScore: 5251, gap: 171, speed0: 288, rate: 9.27, speedMax: 441 },
  { sequence: [0, 2, 1, 3, 2, 1, 2, 3, 0, 2, 3, 0, 1, 2, 1, 3, 2, 1, 2, 3, 0, 2, 3, 0, 1, 2, 1, 3, 2, 1, 2, 3, 0, 2, 3, 0, 1, 2, 1, 3, 2, 1, 2, 3, 0, 2, 3, 0, 1], bpm: 148, window: { perfect: 20, good: 51 }, targetScore: 5378, gap: 171, speed0: 290, rate: 9.36, speedMax: 444 },
  { sequence: [3, 1, 2, 0, 1, 2, 1, 0, 3, 1, 0, 1, 3, 1, 2, 0, 1, 2, 1, 0, 3, 1, 0, 1, 3, 1, 2, 0, 1, 2, 1, 0, 3, 1, 0, 1, 3, 1, 2, 0, 1, 2, 1, 0, 3, 1, 0, 1, 3], bpm: 149, window: { perfect: 20, good: 51 }, targetScore: 5395, gap: 170, speed0: 292, rate: 9.45, speedMax: 446 },
  { sequence: [1, 3, 0, 2, 3, 0, 3, 2, 1, 3, 2, 3, 1, 3, 0, 2, 3, 0, 3, 2, 1, 3, 2, 3, 1, 3, 0, 2, 3, 0, 3, 2, 1, 3, 2, 3, 1, 3, 0, 2, 3, 0, 3, 2, 1, 3, 2, 3, 1, 3], bpm: 151, window: { perfect: 20, good: 51 }, targetScore: 5523, gap: 169, speed0: 294, rate: 9.55, speedMax: 449 },
  { sequence: [2, 0, 3, 1, 0, 3, 0, 1, 2, 0, 1, 2, 3, 0, 3, 1, 0, 3, 0, 1, 2, 0, 1, 2, 3, 0, 3, 1, 0, 3, 0, 1, 2, 0, 1, 2, 3, 0, 3, 1, 0, 3, 0, 1, 2, 0, 1, 2, 3, 0], bpm: 152, window: { perfect: 20, good: 51 }, targetScore: 5540, gap: 168, speed0: 295, rate: 9.64, speedMax: 452 },
  { sequence: [0, 3, 2, 0, 3, 2, 3, 1, 0, 3, 0, 1, 0, 3, 2, 0, 3, 2, 3, 1, 0, 3, 0, 1, 0, 3, 2, 0, 3, 2, 3, 1, 0, 3, 0, 1, 0, 3, 2, 0, 3, 2, 3, 1, 0, 3, 0, 1, 0, 3, 2], bpm: 153, window: { perfect: 20, good: 51 }, targetScore: 5669, gap: 168, speed0: 297, rate: 9.73, speedMax: 454 },
  { sequence: [1, 2, 0, 3, 0, 1, 0, 3, 1, 2, 0, 3, 1, 2, 0, 3, 0, 1, 0, 3, 1, 2, 0, 3, 1, 2, 0, 3, 0, 1, 0, 3, 1, 2, 0, 3, 1, 2, 0, 3, 0, 1, 0, 3, 1, 2, 0, 3, 1, 2, 0], bpm: 154, window: { perfect: 20, good: 50 }, targetScore: 5687, gap: 167, speed0: 299, rate: 9.82, speedMax: 457 },
  { sequence: [2, 1, 3, 0, 3, 2, 3, 0, 2, 1, 3, 0, 2, 1, 3, 0, 3, 2, 3, 0, 2, 1, 3, 0, 2, 1, 3, 0, 3, 2, 3, 0, 2, 1, 3, 0, 2, 1, 3, 0, 3, 2, 3, 0, 2, 1, 3, 0, 2, 1, 3, 0], bpm: 155, window: { perfect: 20, good: 50 }, targetScore: 5817, gap: 166, speed0: 301, rate: 9.91, speedMax: 460 },
  { sequence: [3, 0, 1, 3, 0, 1, 2, 3, 0, 1, 3, 2, 3, 0, 1, 3, 0, 1, 2, 3, 0, 1, 3, 2, 3, 0, 1, 3, 0, 1, 2, 3, 0, 1, 3, 2, 3, 0, 1, 3, 0, 1, 2, 3, 0, 1, 3, 2, 3, 0, 1, 3], bpm: 156, window: { perfect: 20, good: 50 }, targetScore: 5836, gap: 166, speed0: 302, rate: 10, speedMax: 462 },
  { sequence: [0, 1, 3, 2, 0, 3, 1, 2, 0, 1, 3, 2, 0, 1, 3, 2, 0, 3, 1, 2, 0, 1, 3, 2, 0, 1, 3, 2, 0, 3, 1, 2, 0, 1, 3, 2, 0, 1, 3, 2, 0, 3, 1, 2, 0, 1, 3, 2, 0, 1, 3, 2, 0], bpm: 157, window: { perfect: 20, good: 50 }, targetScore: 5967, gap: 165, speed0: 304, rate: 10.09, speedMax: 465 },
  { sequence: [1, 0, 2, 3, 1, 2, 0, 3, 1, 0, 2, 3, 1, 0, 2, 3, 1, 2, 0, 3, 1, 0, 2, 3, 1, 0, 2, 3, 1, 2, 0, 3, 1, 0, 2, 3, 1, 0, 2, 3, 1, 2, 0, 3, 1, 0, 2, 3, 1, 0, 2, 3, 1], bpm: 158, window: { perfect: 20, good: 50 }, targetScore: 5985, gap: 164, speed0: 306, rate: 10.18, speedMax: 467 },
  { sequence: [2, 3, 1, 0, 2, 1, 3, 0, 2, 3, 1, 0, 2, 3, 1, 0, 2, 1, 3, 0, 2, 3, 1, 0, 2, 3, 1, 0, 2, 1, 3, 0, 2, 3, 1, 0, 2, 3, 1, 0, 2, 1, 3, 0, 2, 3, 1, 0, 2, 3, 1, 0, 2, 1], bpm: 159, window: { perfect: 20, good: 49 }, targetScore: 6117, gap: 163, speed0: 307, rate: 10.27, speedMax: 470 },
  { sequence: [3, 2, 0, 1, 3, 0, 2, 1, 3, 2, 0, 1, 3, 2, 0, 1, 3, 0, 2, 1, 3, 2, 0, 1, 3, 2, 0, 1, 3, 0, 2, 1, 3, 2, 0, 1, 3, 2, 0, 1, 3, 0, 2, 1, 3, 2, 0, 1, 3, 2, 0, 1, 3, 0, 2], bpm: 160, window: { perfect: 19, good: 49 }, targetScore: 6250, gap: 163, speed0: 309, rate: 10.36, speedMax: 473 },
  { sequence: [0, 2, 3, 1, 0, 1, 2, 3, 0, 2, 1, 2, 0, 2, 3, 1, 0, 1, 2, 3, 0, 2, 1, 2, 0, 2, 3, 1, 0, 1, 2, 3, 0, 2, 1, 2, 0, 2, 3, 1, 0, 1, 2, 3, 0, 2, 1, 2, 0, 2, 3, 1, 0, 1, 2], bpm: 161, window: { perfect: 19, good: 49 }, targetScore: 6269, gap: 162, speed0: 311, rate: 10.45, speedMax: 475 },
  { sequence: [1, 3, 2, 0, 1, 2, 0, 2, 1, 3, 0, 1, 2, 3, 2, 0, 1, 2, 0, 2, 1, 3, 0, 1, 2, 3, 2, 0, 1, 2, 0, 2, 1, 3, 0, 1, 2, 3, 2, 0, 1, 2, 0, 2, 1, 3, 0, 1, 2, 3, 2, 0, 1, 2, 0, 2], bpm: 163, window: { perfect: 19, good: 49 }, targetScore: 6403, gap: 161, speed0: 313, rate: 10.55, speedMax: 478 },
  { sequence: [2, 0, 1, 3, 2, 3, 0, 1, 2, 0, 3, 0, 2, 0, 1, 3, 2, 3, 0, 1, 2, 0, 3, 0, 2, 0, 1, 3, 2, 3, 0, 1, 2, 0, 3, 0, 2, 0, 1, 3, 2, 3, 0, 1, 2, 0, 3, 0, 2, 0, 1, 3, 2, 3, 0, 1], bpm: 164, window: { perfect: 19, good: 49 }, targetScore: 6423, gap: 161, speed0: 314, rate: 10.64, speedMax: 481 },
  { sequence: [3, 1, 0, 2, 3, 0, 2, 0, 3, 1, 2, 3, 0, 1, 0, 2, 3, 0, 2, 0, 3, 1, 2, 3, 0, 1, 0, 2, 3, 0, 2, 0, 3, 1, 2, 3, 0, 1, 0, 2, 3, 0, 2, 0, 3, 1, 2, 3, 0, 1, 0, 2, 3, 0, 2, 0, 3], bpm: 165, window: { perfect: 19, good: 49 }, targetScore: 6558, gap: 160, speed0: 316, rate: 10.73, speedMax: 483 },
  { sequence: [0, 3, 1, 2, 1, 0, 2, 1, 0, 3, 1, 2, 0, 3, 1, 2, 1, 0, 2, 1, 0, 3, 1, 2, 0, 3, 1, 2, 1, 0, 2, 1, 0, 3, 1, 2, 0, 3, 1, 2, 1, 0, 2, 1, 0, 3, 1, 2, 0, 3, 1, 2, 1, 0, 2, 1, 0], bpm: 166, window: { perfect: 19, good: 48 }, targetScore: 6578, gap: 159, speed0: 318, rate: 10.82, speedMax: 486 },
  { sequence: [1, 2, 3, 0, 2, 1, 0, 3, 1, 2, 1, 0, 1, 2, 3, 0, 2, 1, 0, 3, 1, 2, 1, 0, 1, 2, 3, 0, 2, 1, 0, 3, 1, 2, 1, 0, 1, 2, 3, 0, 2, 1, 0, 3, 1, 2, 1, 0, 1, 2, 3, 0, 2, 1, 0, 3, 1, 2], bpm: 167, window: { perfect: 19, good: 48 }, targetScore: 6714, gap: 158, speed0: 319, rate: 10.91, speedMax: 488 },
  { sequence: [2, 1, 0, 3, 1, 2, 3, 0, 2, 1, 2, 3, 2, 1, 0, 3, 1, 2, 3, 0, 2, 1, 2, 3, 2, 1, 0, 3, 1, 2, 3, 0, 2, 1, 2, 3, 2, 1, 0, 3, 1, 2, 3, 0, 2, 1, 2, 3, 2, 1, 0, 3, 1, 2, 3, 0, 2, 1], bpm: 168, window: { perfect: 19, good: 48 }, targetScore: 6734, gap: 158, speed0: 321, rate: 11, speedMax: 491 },
  { sequence: [3, 0, 2, 1, 2, 3, 1, 2, 3, 0, 2, 1, 3, 0, 2, 1, 2, 3, 1, 2, 3, 0, 2, 1, 3, 0, 2, 1, 2, 3, 1, 2, 3, 0, 2, 1, 3, 0, 2, 1, 2, 3, 1, 2, 3, 0, 2, 1, 3, 0, 2, 1, 2, 3, 1, 2, 3, 0, 2], bpm: 169, window: { perfect: 19, good: 48 }, targetScore: 6871, gap: 157, speed0: 323, rate: 11.09, speedMax: 494 },
  { sequence: [0, 1, 2, 0, 1, 2, 1, 3, 1, 2, 3, 2, 0, 3, 0, 1, 0, 1, 3, 0, 1, 2, 1, 0, 1, 2, 3, 2, 1, 2, 3, 1, 0, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 1, 2, 1, 2, 3, 0, 3, 1, 3, 0, 1, 0], bpm: 170, window: { perfect: 19, good: 48 }, targetScore: 6892, gap: 156, speed0: 325, rate: 11.18, speedMax: 496 },
  { sequence: [3, 2, 1, 2, 3, 1, 2, 0, 1, 2, 0, 1, 3, 0, 1, 2, 3, 2, 3, 0, 3, 1, 2, 3, 0, 2, 0, 1, 2, 1, 0, 2, 3, 0, 1, 0, 3, 1, 0, 1, 3, 2, 0, 3, 0, 1, 0, 2, 1, 2, 1, 0, 3, 0, 2, 0, 3, 2, 3, 1], bpm: 171, window: { perfect: 19, good: 47 }, targetScore: 7030, gap: 156, speed0: 326, rate: 11.27, speedMax: 499 },
  { sequence: [0, 2, 1, 0, 2, 0, 3, 1, 2, 3, 2, 1, 3, 1, 2, 3, 0, 2, 3, 0, 2, 0, 3, 2, 0, 3, 2, 1, 0, 1, 2, 3, 0, 3, 1, 3, 2, 0, 1, 2, 0, 3, 2, 3, 0, 1, 2, 3, 1, 2, 1, 3, 2, 1, 3, 1, 0, 3, 0, 1], bpm: 172, window: { perfect: 19, good: 47 }, targetScore: 7052, gap: 155, speed0: 328, rate: 11.36, speedMax: 502 },
  { sequence: [1, 3, 0, 1, 3, 1, 2, 0, 3, 2, 3, 0, 2, 3, 0, 3, 1, 3, 2, 3, 0, 1, 2, 3, 1, 2, 3, 0, 1, 2, 0, 3, 1, 2, 0, 2, 3, 1, 0, 1, 2, 3, 0, 2, 3, 1, 0, 3, 0, 1, 0, 2, 3, 0, 2, 0, 1, 2, 1, 0, 2], bpm: 173, window: { perfect: 18, good: 47 }, targetScore: 7191, gap: 154, speed0: 330, rate: 11.45, speedMax: 504 },
  { sequence: [2, 0, 3, 2, 0, 2, 1, 3, 0, 1, 0, 3, 1, 3, 0, 1, 2, 0, 1, 2, 0, 2, 1, 0, 2, 1, 0, 3, 2, 3, 0, 1, 2, 1, 3, 1, 0, 2, 3, 0, 2, 1, 0, 1, 2, 3, 0, 1, 3, 0, 3, 1, 0, 3, 1, 3, 2, 1, 2, 3, 1], bpm: 175, window: { perfect: 18, good: 47 }, targetScore: 7212, gap: 154, speed0: 331, rate: 11.55, speedMax: 507 },
  { sequence: [3, 1, 2, 3, 1, 3, 0, 2, 1, 0, 1, 2, 0, 1, 2, 1, 3, 1, 0, 1, 2, 3, 0, 1, 3, 0, 1, 2, 3, 0, 2, 1, 3, 0, 2, 0, 1, 3, 2, 3, 0, 1, 2, 0, 1, 3, 2, 1, 2, 1, 2, 0, 1, 2, 0, 2, 3, 0, 3, 2, 0, 3], bpm: 176, window: { perfect: 18, good: 47 }, targetScore: 7352, gap: 153, speed0: 333, rate: 11.64, speedMax: 509 },
  { sequence: [0, 3, 1, 3, 0, 1, 3, 2, 3, 0, 2, 3, 0, 3, 1, 3, 0, 3, 2, 3, 0, 1, 3, 0, 1, 0, 2, 3, 1, 2, 1, 3, 0, 1, 2, 3, 0, 1, 0, 2, 1, 0, 2, 0, 1, 2, 1, 3, 1, 3, 1, 2, 0, 2, 3, 2, 1, 0, 3, 0, 1, 2], bpm: 177, window: { perfect: 18, good: 47 }, targetScore: 7374, gap: 152, speed0: 335, rate: 11.73, speedMax: 512 },
  { sequence: [1, 0, 2, 1, 2, 3, 0, 2, 3, 1, 3, 2, 1, 0, 1, 3, 1, 0, 1, 3, 1, 3, 0, 1, 0, 1, 3, 2, 3, 2, 0, 3, 1, 2, 3, 0, 1, 3, 2, 3, 0, 1, 3, 0, 1, 2, 0, 3, 0, 1, 2, 3, 1, 2, 0, 2, 0, 1, 2, 3, 1, 2, 0], bpm: 178, window: { perfect: 18, good: 46 }, targetScore: 7515, gap: 151, speed0: 337, rate: 11.82, speedMax: 515 },
  { sequence: [2, 3, 0, 2, 3, 0, 3, 1, 0, 2, 1, 0, 2, 3, 0, 1, 2, 3, 1, 2, 3, 0, 3, 2, 3, 2, 1, 0, 3, 1, 3, 0, 2, 0, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 3, 1, 3, 0, 3, 1, 0, 1, 2, 1, 3, 1, 3, 2, 3, 0, 2, 1, 3], bpm: 179, window: { perfect: 18, good: 46 }, targetScore: 7538, gap: 151, speed0: 338, rate: 11.91, speedMax: 517 },
  { sequence: [0, 2, 3, 0, 1, 3, 2, 1, 0, 1, 2, 3, 2, 3, 0, 3, 1, 2, 1, 2, 0, 3, 2, 3, 2, 0, 1, 3, 0, 1, 0, 3, 0, 1, 3, 1, 0, 3, 0, 1, 2, 0, 1, 2, 3, 1, 0, 3, 2, 3, 0, 1, 0, 1, 2, 1, 2, 0, 3, 0, 2, 1, 0, 1], bpm: 180, window: { perfect: 18, good: 46 }, targetScore: 7680, gap: 150, speed0: 340, rate: 12, speedMax: 520 },
];

function difficultyFor(index: number): number {
  return clamp(1 + Math.floor((index - 1) / 10), 1, 10);
}

export const pianoTilesCampaign: LevelCampaign<PianoTilesLevel> = {
  gameId: "piano-tiles",
  levels: staticLevels(
    "piano-tiles",
    LEGACY_LEVELS.map((raw, position) => normalizeLevel(raw, position + 1)),
    { difficulty: difficultyFor },
  ),
  generate(index) {
    return {
      id: `piano-tiles-${index}`,
      index,
      difficulty: difficultyFor(index),
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): PianoTilesLevel {
  return getLevel(pianoTilesCampaign, index).data;
}

export { CAMPAIGN_LEVELS };
export type { PianoTilesLevel };
