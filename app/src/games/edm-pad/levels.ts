/*
 * Campaign data for edm-pad. Levels 1-100 are the legacy handcrafted pattern
 * table from Gaming/edm-pad.js (verbatim); 101+ is the legacy deterministic
 * endless generator (seeded LCG, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { STEPS, circDiff, createLegacyRng, MAX_EVENTS, type EdmEvent } from "./logic";

export const CAMPAIGN_LEVELS = 100;

export interface EdmPadLevel {
  bpm: number;
  tol: number;
  targetScore: number;
  events: EdmEvent[];
  endless?: boolean;
}

interface LegacyLevel {
  bpm: number;
  tol: number;
  targetScore: number;
  events: EdmEvent[];
}

/* Ported verbatim from Gaming/edm-pad.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { bpm: 80, tol: 2, targetScore: 2, events: [{ step: 1, pad: 0 }, { step: 7, pad: 0 }] },
  { bpm: 82, tol: 2, targetScore: 2, events: [{ step: 2, pad: 0 }, { step: 13, pad: 1 }] },
  { bpm: 84, tol: 2, targetScore: 2, events: [{ step: 2, pad: 1 }, { step: 15, pad: 2 }] },
  { bpm: 86, tol: 2, targetScore: 2, events: [{ step: 7, pad: 2 }, { step: 11, pad: 0 }] },
  { bpm: 88, tol: 2, targetScore: 3, events: [{ step: 0, pad: 3 }, { step: 5, pad: 1 }, { step: 8, pad: 1 }] },
  { bpm: 90, tol: 2, targetScore: 3, events: [{ step: 2, pad: 2 }, { step: 7, pad: 2 }, { step: 14, pad: 2 }] },
  { bpm: 92, tol: 2, targetScore: 3, events: [{ step: 2, pad: 2 }, { step: 6, pad: 1 }, { step: 14, pad: 2 }] },
  { bpm: 94, tol: 2, targetScore: 3, events: [{ step: 2, pad: 1 }, { step: 7, pad: 2 }, { step: 12, pad: 3 }] },
  { bpm: 96, tol: 2, targetScore: 4, events: [{ step: 2, pad: 2 }, { step: 7, pad: 3 }, { step: 10, pad: 1 }, { step: 14, pad: 2 }] },
  { bpm: 98, tol: 2, targetScore: 4, events: [{ step: 0, pad: 2 }, { step: 4, pad: 0 }, { step: 7, pad: 0 }, { step: 13, pad: 0 }] },
  { bpm: 95, tol: 1, targetScore: 3, events: [{ step: 4, pad: 3 }, { step: 9, pad: 1 }, { step: 13, pad: 0 }] },
  { bpm: 96, tol: 1, targetScore: 3, events: [{ step: 0, pad: 4 }, { step: 2, pad: 5 }, { step: 9, pad: 1 }] },
  { bpm: 97, tol: 1, targetScore: 3, events: [{ step: 3, pad: 0 }, { step: 7, pad: 2 }, { step: 9, pad: 4 }] },
  { bpm: 98, tol: 1, targetScore: 3, events: [{ step: 2, pad: 2 }, { step: 9, pad: 2 }, { step: 14, pad: 1 }] },
  { bpm: 99, tol: 1, targetScore: 3, events: [{ step: 3, pad: 2 }, { step: 5, pad: 1 }, { step: 8, pad: 3 }] },
  { bpm: 100, tol: 1, targetScore: 4, events: [{ step: 1, pad: 3 }, { step: 5, pad: 5 }, { step: 8, pad: 0 }, { step: 15, pad: 5 }] },
  { bpm: 101, tol: 1, targetScore: 4, events: [{ step: 3, pad: 5 }, { step: 7, pad: 1 }, { step: 11, pad: 2 }, { step: 15, pad: 0 }] },
  { bpm: 102, tol: 1, targetScore: 4, events: [{ step: 0, pad: 1 }, { step: 2, pad: 0 }, { step: 5, pad: 3 }, { step: 8, pad: 4 }] },
  { bpm: 103, tol: 1, targetScore: 4, events: [{ step: 0, pad: 4 }, { step: 3, pad: 4 }, { step: 7, pad: 4 }, { step: 10, pad: 3 }] },
  { bpm: 104, tol: 1, targetScore: 4, events: [{ step: 4, pad: 4 }, { step: 6, pad: 5 }, { step: 10, pad: 2 }, { step: 14, pad: 3 }] },
  { bpm: 105, tol: 1, targetScore: 5, events: [{ step: 4, pad: 1 }, { step: 6, pad: 3 }, { step: 9, pad: 4 }, { step: 12, pad: 5 }, { step: 15, pad: 0 }] },
  { bpm: 106, tol: 1, targetScore: 5, events: [{ step: 0, pad: 2 }, { step: 2, pad: 3 }, { step: 5, pad: 3 }, { step: 7, pad: 3 }, { step: 13, pad: 1 }] },
  { bpm: 107, tol: 1, targetScore: 5, events: [{ step: 1, pad: 2 }, { step: 4, pad: 4 }, { step: 8, pad: 1 }, { step: 12, pad: 0 }, { step: 14, pad: 1 }] },
  { bpm: 108, tol: 1, targetScore: 5, events: [{ step: 1, pad: 0 }, { step: 3, pad: 1 }, { step: 5, pad: 3 }, { step: 7, pad: 0 }, { step: 15, pad: 3 }] },
  { bpm: 109, tol: 1, targetScore: 5, events: [{ step: 3, pad: 1 }, { step: 6, pad: 1 }, { step: 8, pad: 0 }, { step: 12, pad: 3 }, { step: 14, pad: 2 }] },
  { bpm: 110, tol: 1, targetScore: 4, events: [{ step: 4, pad: 7 }, { step: 6, pad: 1 }, { step: 9, pad: 6 }, { step: 12, pad: 7 }] },
  { bpm: 111, tol: 1, targetScore: 4, events: [{ step: 6, pad: 0 }, { step: 9, pad: 2 }, { step: 13, pad: 0 }, { step: 15, pad: 4 }] },
  { bpm: 112, tol: 1, targetScore: 4, events: [{ step: 3, pad: 0 }, { step: 5, pad: 7 }, { step: 7, pad: 3 }, { step: 14, pad: 4 }] },
  { bpm: 113, tol: 1, targetScore: 4, events: [{ step: 0, pad: 0 }, { step: 2, pad: 1 }, { step: 8, pad: 5 }, { step: 14, pad: 6 }] },
  { bpm: 114, tol: 1, targetScore: 4, events: [{ step: 1, pad: 7 }, { step: 6, pad: 6 }, { step: 9, pad: 7 }, { step: 13, pad: 4 }] },
  { bpm: 115, tol: 1, targetScore: 4, events: [{ step: 0, pad: 7 }, { step: 2, pad: 2 }, { step: 11, pad: 3 }, { step: 14, pad: 1 }] },
  { bpm: 116, tol: 1, targetScore: 4, events: [{ step: 0, pad: 4 }, { step: 3, pad: 2 }, { step: 6, pad: 4 }, { step: 8, pad: 1 }] },
  { bpm: 117, tol: 1, targetScore: 5, events: [{ step: 3, pad: 4 }, { step: 5, pad: 3 }, { step: 8, pad: 0 }, { step: 11, pad: 2 }, { step: 14, pad: 6 }] },
  { bpm: 118, tol: 1, targetScore: 5, events: [{ step: 1, pad: 2 }, { step: 6, pad: 5 }, { step: 8, pad: 2 }, { step: 10, pad: 0 }, { step: 13, pad: 7 }] },
  { bpm: 119, tol: 1, targetScore: 5, events: [{ step: 1, pad: 3 }, { step: 4, pad: 7 }, { step: 7, pad: 2 }, { step: 10, pad: 7 }, { step: 13, pad: 1 }] },
  { bpm: 120, tol: 1, targetScore: 5, events: [{ step: 2, pad: 2 }, { step: 5, pad: 1 }, { step: 8, pad: 5 }, { step: 10, pad: 4 }, { step: 13, pad: 7 }] },
  { bpm: 121, tol: 1, targetScore: 5, events: [{ step: 1, pad: 4 }, { step: 3, pad: 0 }, { step: 8, pad: 6 }, { step: 12, pad: 3 }, { step: 15, pad: 2 }] },
  { bpm: 122, tol: 1, targetScore: 5, events: [{ step: 0, pad: 1 }, { step: 2, pad: 3 }, { step: 4, pad: 5 }, { step: 8, pad: 0 }, { step: 14, pad: 2 }] },
  { bpm: 123, tol: 1, targetScore: 5, events: [{ step: 1, pad: 4 }, { step: 5, pad: 4 }, { step: 8, pad: 4 }, { step: 11, pad: 7 }, { step: 15, pad: 6 }] },
  { bpm: 124, tol: 1, targetScore: 6, events: [{ step: 2, pad: 4 }, { step: 4, pad: 4 }, { step: 6, pad: 1 }, { step: 9, pad: 5 }, { step: 11, pad: 5 }, { step: 13, pad: 2 }] },
  { bpm: 125, tol: 1, targetScore: 6, events: [{ step: 1, pad: 0 }, { step: 3, pad: 1 }, { step: 5, pad: 5 }, { step: 10, pad: 5 }, { step: 12, pad: 5 }, { step: 15, pad: 5 }] },
  { bpm: 126, tol: 1, targetScore: 6, events: [{ step: 0, pad: 6 }, { step: 2, pad: 7 }, { step: 5, pad: 6 }, { step: 8, pad: 6 }, { step: 12, pad: 5 }, { step: 14, pad: 7 }] },
  { bpm: 127, tol: 1, targetScore: 6, events: [{ step: 0, pad: 5 }, { step: 3, pad: 2 }, { step: 5, pad: 3 }, { step: 7, pad: 4 }, { step: 10, pad: 4 }, { step: 13, pad: 6 }] },
  { bpm: 128, tol: 1, targetScore: 6, events: [{ step: 0, pad: 0 }, { step: 2, pad: 7 }, { step: 4, pad: 4 }, { step: 7, pad: 6 }, { step: 10, pad: 5 }, { step: 12, pad: 2 }] },
  { bpm: 129, tol: 1, targetScore: 6, events: [{ step: 1, pad: 7 }, { step: 3, pad: 5 }, { step: 7, pad: 7 }, { step: 9, pad: 3 }, { step: 12, pad: 1 }, { step: 15, pad: 2 }] },
  { bpm: 125, tol: 1, targetScore: 5, events: [{ step: 1, pad: 4 }, { step: 4, pad: 0 }, { step: 6, pad: 5 }, { step: 10, pad: 2 }, { step: 13, pad: 3 }] },
  { bpm: 125, tol: 1, targetScore: 5, events: [{ step: 2, pad: 1 }, { step: 7, pad: 0 }, { step: 10, pad: 7 }, { step: 13, pad: 2 }, { step: 15, pad: 7 }] },
  { bpm: 126, tol: 1, targetScore: 5, events: [{ step: 1, pad: 7 }, { step: 4, pad: 6 }, { step: 7, pad: 4 }, { step: 12, pad: 5 }, { step: 14, pad: 5 }] },
  { bpm: 127, tol: 1, targetScore: 5, events: [{ step: 0, pad: 1 }, { step: 4, pad: 1 }, { step: 7, pad: 4 }, { step: 9, pad: 5 }, { step: 14, pad: 7 }] },
  { bpm: 128, tol: 1, targetScore: 5, events: [{ step: 1, pad: 1 }, { step: 5, pad: 4 }, { step: 7, pad: 0 }, { step: 10, pad: 7 }, { step: 13, pad: 5 }] },
  { bpm: 129, tol: 1, targetScore: 5, events: [{ step: 3, pad: 4 }, { step: 5, pad: 0 }, { step: 7, pad: 5 }, { step: 10, pad: 4 }, { step: 12, pad: 1 }] },
  { bpm: 129, tol: 1, targetScore: 5, events: [{ step: 0, pad: 7 }, { step: 4, pad: 7 }, { step: 6, pad: 4 }, { step: 8, pad: 5 }, { step: 11, pad: 6 }] },
  { bpm: 130, tol: 1, targetScore: 6, events: [{ step: 2, pad: 0 }, { step: 6, pad: 3 }, { step: 8, pad: 2 }, { step: 11, pad: 3 }, { step: 13, pad: 4 }, { step: 15, pad: 7 }] },
  { bpm: 131, tol: 1, targetScore: 6, events: [{ step: 0, pad: 4 }, { step: 2, pad: 2 }, { step: 5, pad: 4 }, { step: 7, pad: 7 }, { step: 9, pad: 0 }, { step: 14, pad: 0 }] },
  { bpm: 132, tol: 1, targetScore: 6, events: [{ step: 0, pad: 4 }, { step: 2, pad: 6 }, { step: 4, pad: 2 }, { step: 8, pad: 3 }, { step: 10, pad: 7 }, { step: 14, pad: 6 }] },
  { bpm: 133, tol: 1, targetScore: 6, events: [{ step: 0, pad: 2 }, { step: 3, pad: 5 }, { step: 6, pad: 5 }, { step: 8, pad: 5 }, { step: 11, pad: 2 }, { step: 14, pad: 0 }] },
  { bpm: 133, tol: 1, targetScore: 6, events: [{ step: 2, pad: 5 }, { step: 6, pad: 1 }, { step: 8, pad: 3 }, { step: 10, pad: 4 }, { step: 13, pad: 2 }, { step: 15, pad: 1 }] },
  { bpm: 134, tol: 1, targetScore: 6, events: [{ step: 0, pad: 2 }, { step: 2, pad: 0 }, { step: 4, pad: 5 }, { step: 8, pad: 2 }, { step: 10, pad: 1 }, { step: 12, pad: 6 }] },
  { bpm: 135, tol: 1, targetScore: 6, events: [{ step: 2, pad: 6 }, { step: 4, pad: 5 }, { step: 8, pad: 3 }, { step: 10, pad: 0 }, { step: 13, pad: 1 }, { step: 15, pad: 1 }] },
  { bpm: 136, tol: 1, targetScore: 6, events: [{ step: 0, pad: 2 }, { step: 2, pad: 2 }, { step: 4, pad: 3 }, { step: 8, pad: 4 }, { step: 10, pad: 5 }, { step: 12, pad: 6 }, { step: 14, pad: 6 }] },
  { bpm: 137, tol: 1, targetScore: 6, events: [{ step: 0, pad: 3 }, { step: 2, pad: 2 }, { step: 4, pad: 1 }, { step: 7, pad: 7 }, { step: 9, pad: 5 }, { step: 11, pad: 6 }, { step: 14, pad: 4 }] },
  { bpm: 137, tol: 1, targetScore: 6, events: [{ step: 0, pad: 7 }, { step: 3, pad: 2 }, { step: 5, pad: 2 }, { step: 7, pad: 3 }, { step: 9, pad: 3 }, { step: 11, pad: 3 }, { step: 13, pad: 3 }] },
  { bpm: 138, tol: 1, targetScore: 6, events: [{ step: 0, pad: 3 }, { step: 2, pad: 5 }, { step: 4, pad: 0 }, { step: 7, pad: 1 }, { step: 10, pad: 3 }, { step: 13, pad: 0 }] },
  { bpm: 139, tol: 1, targetScore: 6, events: [{ step: 0, pad: 0 }, { step: 2, pad: 7 }, { step: 4, pad: 7 }, { step: 7, pad: 0 }, { step: 9, pad: 2 }, { step: 12, pad: 7 }, { step: 14, pad: 3 }] },
  { bpm: 140, tol: 1, targetScore: 6, events: [{ step: 1, pad: 1 }, { step: 5, pad: 0 }, { step: 7, pad: 5 }, { step: 9, pad: 4 }, { step: 11, pad: 5 }, { step: 13, pad: 2 }, { step: 15, pad: 4 }] },
  { bpm: 140, tol: 1, targetScore: 6, events: [{ step: 0, pad: 1 }, { step: 4, pad: 7 }, { step: 6, pad: 4 }, { step: 7, pad: 4 }, { step: 11, pad: 6 }, { step: 15, pad: 3 }] },
  { bpm: 140, tol: 1, targetScore: 6, events: [{ step: 2, pad: 0 }, { step: 6, pad: 5 }, { step: 8, pad: 2 }, { step: 9, pad: 7 }, { step: 12, pad: 3 }, { step: 13, pad: 4 }] },
  { bpm: 141, tol: 1, targetScore: 6, events: [{ step: 2, pad: 3 }, { step: 5, pad: 7 }, { step: 8, pad: 1 }, { step: 10, pad: 4 }, { step: 12, pad: 1 }, { step: 13, pad: 3 }] },
  { bpm: 141, tol: 1, targetScore: 6, events: [{ step: 0, pad: 5 }, { step: 3, pad: 1 }, { step: 10, pad: 7 }, { step: 11, pad: 2 }, { step: 12, pad: 5 }, { step: 14, pad: 4 }] },
  { bpm: 142, tol: 1, targetScore: 6, events: [{ step: 1, pad: 4 }, { step: 2, pad: 6 }, { step: 5, pad: 2 }, { step: 9, pad: 6 }, { step: 10, pad: 7 }, { step: 15, pad: 5 }] },
  { bpm: 143, tol: 1, targetScore: 6, events: [{ step: 0, pad: 6 }, { step: 3, pad: 3 }, { step: 4, pad: 5 }, { step: 12, pad: 2 }, { step: 13, pad: 3 }, { step: 15, pad: 0 }] },
  { bpm: 143, tol: 1, targetScore: 6, events: [{ step: 0, pad: 0 }, { step: 2, pad: 0 }, { step: 3, pad: 5 }, { step: 10, pad: 6 }, { step: 11, pad: 5 }, { step: 14, pad: 6 }] },
  { bpm: 144, tol: 1, targetScore: 6, events: [{ step: 4, pad: 1 }, { step: 5, pad: 6 }, { step: 12, pad: 7 }, { step: 13, pad: 5 }, { step: 14, pad: 3 }, { step: 15, pad: 3 }] },
  { bpm: 144, tol: 1, targetScore: 6, events: [{ step: 0, pad: 3 }, { step: 4, pad: 0 }, { step: 6, pad: 5 }, { step: 12, pad: 5 }, { step: 14, pad: 2 }, { step: 15, pad: 0 }] },
  { bpm: 145, tol: 1, targetScore: 6, events: [{ step: 0, pad: 7 }, { step: 1, pad: 6 }, { step: 2, pad: 7 }, { step: 3, pad: 0 }, { step: 8, pad: 7 }, { step: 11, pad: 4 }] },
  { bpm: 146, tol: 1, targetScore: 6, events: [{ step: 3, pad: 7 }, { step: 7, pad: 4 }, { step: 8, pad: 5 }, { step: 9, pad: 3 }, { step: 10, pad: 4 }, { step: 11, pad: 5 }, { step: 14, pad: 5 }] },
  { bpm: 146, tol: 1, targetScore: 6, events: [{ step: 1, pad: 5 }, { step: 2, pad: 3 }, { step: 6, pad: 7 }, { step: 8, pad: 7 }, { step: 12, pad: 7 }, { step: 13, pad: 7 }, { step: 15, pad: 2 }] },
  { bpm: 147, tol: 1, targetScore: 6, events: [{ step: 0, pad: 4 }, { step: 3, pad: 7 }, { step: 6, pad: 6 }, { step: 8, pad: 1 }, { step: 10, pad: 6 }, { step: 11, pad: 5 }, { step: 14, pad: 0 }] },
  { bpm: 147, tol: 1, targetScore: 6, events: [{ step: 0, pad: 5 }, { step: 2, pad: 6 }, { step: 5, pad: 7 }, { step: 6, pad: 3 }, { step: 9, pad: 7 }, { step: 12, pad: 0 }, { step: 15, pad: 5 }] },
  { bpm: 148, tol: 1, targetScore: 6, events: [{ step: 1, pad: 4 }, { step: 2, pad: 2 }, { step: 4, pad: 0 }, { step: 5, pad: 6 }, { step: 12, pad: 6 }, { step: 13, pad: 6 }, { step: 15, pad: 1 }] },
  { bpm: 149, tol: 1, targetScore: 6, events: [{ step: 1, pad: 6 }, { step: 4, pad: 4 }, { step: 5, pad: 2 }, { step: 6, pad: 3 }, { step: 7, pad: 7 }, { step: 10, pad: 6 }, { step: 15, pad: 2 }] },
  { bpm: 149, tol: 1, targetScore: 6, events: [{ step: 2, pad: 5 }, { step: 3, pad: 7 }, { step: 4, pad: 7 }, { step: 6, pad: 6 }, { step: 8, pad: 2 }, { step: 14, pad: 2 }, { step: 15, pad: 2 }] },
  { bpm: 150, tol: 1, targetScore: 6, events: [{ step: 2, pad: 4 }, { step: 5, pad: 7 }, { step: 6, pad: 5 }, { step: 7, pad: 2 }, { step: 10, pad: 6 }, { step: 13, pad: 4 }, { step: 14, pad: 2 }] },
  { bpm: 150, tol: 1, targetScore: 6, events: [{ step: 0, pad: 5 }, { step: 1, pad: 3 }, { step: 2, pad: 7 }, { step: 7, pad: 7 }, { step: 8, pad: 5 }, { step: 14, pad: 7 }, { step: 15, pad: 3 }] },
  { bpm: 151, tol: 1, targetScore: 6, events: [{ step: 0, pad: 5 }, { step: 2, pad: 4 }, { step: 4, pad: 0 }, { step: 9, pad: 3 }, { step: 12, pad: 6 }, { step: 13, pad: 1 }, { step: 14, pad: 1 }] },
  { bpm: 150, tol: 1, targetScore: 6, events: [{ step: 2, pad: 4 }, { step: 3, pad: 6 }, { step: 8, pad: 3 }, { step: 9, pad: 2 }, { step: 11, pad: 0 }, { step: 12, pad: 5 }, { step: 14, pad: 2 }] },
  { bpm: 151, tol: 1, targetScore: 6, events: [{ step: 0, pad: 6 }, { step: 3, pad: 6 }, { step: 4, pad: 2 }, { step: 5, pad: 6 }, { step: 9, pad: 5 }, { step: 10, pad: 7 }, { step: 11, pad: 4 }] },
  { bpm: 152, tol: 1, targetScore: 6, events: [{ step: 0, pad: 7 }, { step: 3, pad: 6 }, { step: 4, pad: 4 }, { step: 5, pad: 7 }, { step: 8, pad: 0 }, { step: 14, pad: 4 }, { step: 15, pad: 0 }] },
  { bpm: 153, tol: 1, targetScore: 6, events: [{ step: 0, pad: 5 }, { step: 1, pad: 6 }, { step: 2, pad: 2 }, { step: 10, pad: 5 }, { step: 11, pad: 1 }, { step: 14, pad: 0 }, { step: 15, pad: 5 }] },
  { bpm: 154, tol: 1, targetScore: 6, events: [{ step: 2, pad: 3 }, { step: 4, pad: 6 }, { step: 6, pad: 2 }, { step: 7, pad: 1 }, { step: 8, pad: 3 }, { step: 13, pad: 1 }, { step: 15, pad: 3 }] },
  { bpm: 156, tol: 1, targetScore: 6, events: [{ step: 2, pad: 1 }, { step: 4, pad: 7 }, { step: 7, pad: 7 }, { step: 8, pad: 5 }, { step: 9, pad: 3 }, { step: 13, pad: 3 }, { step: 15, pad: 5 }] },
  { bpm: 157, tol: 1, targetScore: 6, events: [{ step: 0, pad: 2 }, { step: 1, pad: 2 }, { step: 3, pad: 7 }, { step: 5, pad: 5 }, { step: 6, pad: 1 }, { step: 9, pad: 5 }, { step: 12, pad: 6 }] },
  { bpm: 158, tol: 1, targetScore: 6, events: [{ step: 0, pad: 0 }, { step: 4, pad: 4 }, { step: 5, pad: 7 }, { step: 6, pad: 0 }, { step: 7, pad: 5 }, { step: 8, pad: 2 }, { step: 14, pad: 5 }] },
  { bpm: 159, tol: 1, targetScore: 7, events: [{ step: 1, pad: 0 }, { step: 3, pad: 3 }, { step: 5, pad: 7 }, { step: 9, pad: 0 }, { step: 10, pad: 5 }, { step: 11, pad: 5 }, { step: 14, pad: 5 }, { step: 15, pad: 3 }] },
  { bpm: 160, tol: 1, targetScore: 7, events: [{ step: 0, pad: 1 }, { step: 1, pad: 0 }, { step: 3, pad: 5 }, { step: 4, pad: 4 }, { step: 5, pad: 7 }, { step: 9, pad: 3 }, { step: 10, pad: 7 }, { step: 15, pad: 0 }] },
  { bpm: 162, tol: 1, targetScore: 7, events: [{ step: 4, pad: 3 }, { step: 5, pad: 7 }, { step: 6, pad: 7 }, { step: 7, pad: 2 }, { step: 9, pad: 4 }, { step: 10, pad: 1 }, { step: 11, pad: 1 }, { step: 14, pad: 7 }] },
  { bpm: 163, tol: 1, targetScore: 7, events: [{ step: 0, pad: 6 }, { step: 1, pad: 3 }, { step: 4, pad: 1 }, { step: 7, pad: 4 }, { step: 9, pad: 2 }, { step: 11, pad: 5 }, { step: 14, pad: 4 }, { step: 15, pad: 5 }] },
  { bpm: 164, tol: 1, targetScore: 7, events: [{ step: 1, pad: 0 }, { step: 2, pad: 1 }, { step: 4, pad: 3 }, { step: 5, pad: 4 }, { step: 6, pad: 6 }, { step: 12, pad: 0 }, { step: 13, pad: 6 }, { step: 15, pad: 4 }] },
  { bpm: 165, tol: 1, targetScore: 7, events: [{ step: 2, pad: 7 }, { step: 5, pad: 2 }, { step: 6, pad: 3 }, { step: 7, pad: 5 }, { step: 10, pad: 1 }, { step: 12, pad: 7 }, { step: 13, pad: 1 }, { step: 15, pad: 0 }] },
  { bpm: 166, tol: 1, targetScore: 7, events: [{ step: 0, pad: 2 }, { step: 1, pad: 6 }, { step: 2, pad: 2 }, { step: 3, pad: 2 }, { step: 5, pad: 3 }, { step: 12, pad: 3 }, { step: 14, pad: 2 }, { step: 15, pad: 0 }] },
];

/**
 * Legacy endless pattern builder: deterministic steps with a minimum circular
 * gap, sorted, then a pad drawn from the level-appropriate pool.
 */
export function makeEndlessEvents(levelNum: number): EdmEvent[] {
  const rnd = createLegacyRng((Math.imul(levelNum, 1103515245) + 12345) >>> 0);
  const count = Math.min(MAX_EVENTS, 4 + Math.floor((levelNum - 101) / 15));
  const poolMax = levelNum < 130 ? 6 : 8;
  const minGap = levelNum < 140 ? 2 : 1;
  const steps: number[] = [];
  let guard = 0;
  while (steps.length < count && guard < 800) {
    guard += 1;
    const step = Math.floor(rnd() * STEPS);
    if (steps.every((existing) => circDiff(existing, step) >= minGap)) steps.push(step);
  }
  for (let index = 0; steps.length < count; index += 1) {
    const step = (index * Math.max(1, minGap)) % STEPS;
    if (steps.every((existing) => circDiff(existing, step) >= minGap)) steps.push(step);
  }
  steps.sort((a, b) => a - b);
  return steps.map((step) => ({ step, pad: Math.floor(rnd() * poolMax) }));
}

export function generateEndlessLevel(levelNum: number): EdmPadLevel {
  const index = Math.max(101, Math.floor(levelNum));
  const events = makeEndlessEvents(index);
  const bpm = Math.min(190, 150 + Math.floor((index - 101) * 0.7));
  return {
    bpm,
    tol: index >= 180 ? 0 : 1,
    targetScore: Math.max(1, Math.ceil(events.length * (index >= 160 ? 0.8 : 0.85))),
    events,
    endless: true,
  };
}

export const edmPadCampaign: LevelCampaign<EdmPadLevel> = {
  gameId: "edm-pad",
  levels: staticLevels("edm-pad", LEGACY_LEVELS, {
    difficulty: (index) => Math.max(1, Math.min(10, Math.ceil(index / 10))),
  }),
  generate(index: number) {
    const level = Math.max(101, Math.floor(index));
    return {
      id: `edm-pad-${level}`,
      index: level,
      difficulty: 10,
      data: generateEndlessLevel(level),
    };
  },
};

/** Static level for 1-100, deterministic generated level for 101+. */
export function levelConfig(index: number): EdmPadLevel {
  const level = Math.max(1, Math.floor(Number(index) || 1));
  return getLevel(edmPadCampaign, level).data;
}
