/*
 * Campaign data for badminton. Levels 1-100 are the legacy handcrafted
 * tuning table from Gaming/badminton.js (verbatim); 101+ is the legacy
 * deterministic endless generator (seeded by level number, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_LEVELS, type BadmintonLevel, clamp, generateEndlessLevel } from "./logic";

export { CAMPAIGN_LEVELS };

/* Ported verbatim from Gaming/badminton.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly BadmintonLevel[] = [
  // 1-10 Beginner: learn rally basics
  { id: 1,  name: "First Rally",      target: 5,  cap: 8,  winBy: 2, ai: { speed: 130, reach: 36, think: 420, miss: 0.45, aimErr: 55 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Easy warm-up rally." },
  { id: 2,  name: "Soft Serve",       target: 5,  cap: 8,  winBy: 2, ai: { speed: 140, reach: 38, think: 400, miss: 0.42, aimErr: 50 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Slow bot, short target." },
  { id: 3,  name: "Clear Practice",   target: 5,  cap: 8,  winBy: 2, ai: { speed: 150, reach: 40, think: 380, miss: 0.38, aimErr: 48 }, shuttle: { dragMul: 0.98, gravMul: 1.00 }, start: [0,0], note: "Use clears to push back." },
  { id: 4,  name: "Drop In",          target: 6,  cap: 9,  winBy: 2, ai: { speed: 155, reach: 40, think: 360, miss: 0.35, aimErr: 46 }, shuttle: { dragMul: 1.02, gravMul: 1.00 }, start: [0,0], note: "Try a drop shot near net." },
  { id: 5,  name: "Side to Side",     target: 6,  cap: 9,  winBy: 2, ai: { speed: 160, reach: 42, think: 350, miss: 0.32, aimErr: 44 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Bot starts moving wider." },
  { id: 6,  name: "Gentle Breeze",    target: 6,  cap: 9,  winBy: 2, ai: { speed: 165, reach: 42, think: 340, miss: 0.30, aimErr: 42 }, shuttle: { dragMul: 1.10, gravMul: 0.98 }, start: [0,0], note: "Floaty shuttle, more hang time." },
  { id: 7,  name: "Quick Feet",       target: 7,  cap: 10, winBy: 2, ai: { speed: 170, reach: 43, think: 330, miss: 0.28, aimErr: 40 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Faster rallies." },
  { id: 8,  name: "Net Watch",        target: 7,  cap: 10, winBy: 2, ai: { speed: 175, reach: 44, think: 320, miss: 0.26, aimErr: 38 }, shuttle: { dragMul: 0.96, gravMul: 1.02 }, start: [0,0], note: "Slightly faster shuttle." },
  { id: 9,  name: "Match Point",      target: 7,  cap: 10, winBy: 2, ai: { speed: 180, reach: 44, think: 310, miss: 0.24, aimErr: 36 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "First full-feel match." },
  { id: 10, name: "Court Graduate",   target: 7,  cap: 10, winBy: 2, ai: { speed: 185, reach: 45, think: 300, miss: 0.22, aimErr: 34 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Graduate from beginner court." },

  // 11-20 Learner: standard rules approach
  { id: 11, name: "Club Entry",       target: 8,  cap: 11, winBy: 2, ai: { speed: 190, reach: 45, think: 290, miss: 0.20, aimErr: 32 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Club-level opener." },
  { id: 12, name: "Steady Hands",     target: 8,  cap: 11, winBy: 2, ai: { speed: 195, reach: 46, think: 285, miss: 0.19, aimErr: 31 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Consistent returns needed." },
  { id: 13, name: "Long Clear",       target: 8,  cap: 11, winBy: 2, ai: { speed: 198, reach: 46, think: 280, miss: 0.18, aimErr: 30 }, shuttle: { dragMul: 0.94, gravMul: 1.00 }, start: [0,0], note: "Fast shuttle travels far." },
  { id: 14, name: "Soft Touch",       target: 8,  cap: 11, winBy: 2, ai: { speed: 200, reach: 46, think: 275, miss: 0.17, aimErr: 30 }, shuttle: { dragMul: 1.08, gravMul: 0.96 }, start: [0,0], note: "Floaty drops are tempting." },
  { id: 15, name: "Corner Aim",       target: 9,  cap: 12, winBy: 2, ai: { speed: 205, reach: 47, think: 270, miss: 0.16, aimErr: 28 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Aim for corners." },
  { id: 16, name: "Fast Return",      target: 9,  cap: 12, winBy: 2, ai: { speed: 210, reach: 47, think: 265, miss: 0.15, aimErr: 28 }, shuttle: { dragMul: 0.97, gravMul: 1.03 }, start: [0,0], note: "Heavier shuttle, quick falls." },
  { id: 17, name: "Rally Builder",    target: 9,  cap: 12, winBy: 2, ai: { speed: 212, reach: 47, think: 260, miss: 0.14, aimErr: 27 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Build long rallies." },
  { id: 18, name: "Net Pressure",     target: 9,  cap: 12, winBy: 2, ai: { speed: 215, reach: 48, think: 255, miss: 0.14, aimErr: 26 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Bot presses the net." },
  { id: 19, name: "Tempo Up",         target: 9,  cap: 12, winBy: 2, ai: { speed: 218, reach: 48, think: 250, miss: 0.13, aimErr: 25 }, shuttle: { dragMul: 0.96, gravMul: 1.00 }, start: [0,0], note: "Tempo increases." },
  { id: 20, name: "Learner Finals",   target: 9,  cap: 12, winBy: 2, ai: { speed: 220, reach: 48, think: 245, miss: 0.12, aimErr: 24 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Finish the learner bracket." },

  // 21-30 Club: full 11-point matches
  { id: 21, name: "Club Night",       target: 11, cap: 15, winBy: 2, ai: { speed: 225, reach: 48, think: 240, miss: 0.12, aimErr: 24 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Full match to 11." },
  { id: 22, name: "Baseline Duel",    target: 11, cap: 15, winBy: 2, ai: { speed: 228, reach: 49, think: 235, miss: 0.11, aimErr: 23 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Trade clears." },
  { id: 23, name: "Windy Hall",       target: 11, cap: 15, winBy: 2, ai: { speed: 230, reach: 49, think: 235, miss: 0.11, aimErr: 23 }, shuttle: { dragMul: 1.12, gravMul: 0.95 }, start: [0,0], note: "Floaty hall conditions." },
  { id: 24, name: "Heavy Air",        target: 11, cap: 15, winBy: 2, ai: { speed: 232, reach: 49, think: 230, miss: 0.10, aimErr: 22 }, shuttle: { dragMul: 0.92, gravMul: 1.05 }, start: [0,0], note: "Heavy shuttle drops fast." },
  { id: 25, name: "Smash Lesson",     target: 11, cap: 15, winBy: 2, ai: { speed: 235, reach: 49, think: 230, miss: 0.10, aimErr: 22 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Punish high returns." },
  { id: 26, name: "Quick Doubles",    target: 11, cap: 15, winBy: 2, ai: { speed: 238, reach: 50, think: 225, miss: 0.10, aimErr: 21 }, shuttle: { dragMul: 0.98, gravMul: 1.00 }, start: [0,0], note: "Faster pace." },
  { id: 27, name: "Comeback Kid",     target: 11, cap: 15, winBy: 2, ai: { speed: 235, reach: 49, think: 230, miss: 0.10, aimErr: 22 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,2], note: "You start 0-2 down." },
  { id: 28, name: "Narrow Lead",      target: 11, cap: 15, winBy: 2, ai: { speed: 240, reach: 50, think: 225, miss: 0.09, aimErr: 21 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Hold your nerve." },
  { id: 29, name: "Cross Court",      target: 11, cap: 15, winBy: 2, ai: { speed: 242, reach: 50, think: 220, miss: 0.09, aimErr: 20 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Bot aims cross-court." },
  { id: 30, name: "Club Final",       target: 11, cap: 15, winBy: 2, ai: { speed: 245, reach: 50, think: 220, miss: 0.09, aimErr: 20 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Club bracket final." },

  // 31-40 Intermediate: stronger AI
  { id: 31, name: "District Open",    target: 11, cap: 15, winBy: 2, ai: { speed: 248, reach: 50, think: 215, miss: 0.08, aimErr: 19 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "District tournament begins." },
  { id: 32, name: "Fast Hands",       target: 11, cap: 15, winBy: 2, ai: { speed: 252, reach: 51, think: 210, miss: 0.08, aimErr: 19 }, shuttle: { dragMul: 0.96, gravMul: 1.00 }, start: [0,0], note: "Quick exchanges." },
  { id: 33, name: "Deficit",          target: 11, cap: 15, winBy: 2, ai: { speed: 250, reach: 50, think: 215, miss: 0.08, aimErr: 19 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,3], note: "Come back from 0-3." },
  { id: 34, name: "Float Serve",      target: 11, cap: 15, winBy: 2, ai: { speed: 255, reach: 51, think: 210, miss: 0.08, aimErr: 18 }, shuttle: { dragMul: 1.10, gravMul: 0.97 }, start: [0,0], note: "Floaty shuttle control." },
  { id: 35, name: "Sharp Drop",       target: 11, cap: 15, winBy: 2, ai: { speed: 258, reach: 51, think: 205, miss: 0.07, aimErr: 18 }, shuttle: { dragMul: 1.00, gravMul: 1.04 }, start: [0,0], note: "Drops fall sharply." },
  { id: 36, name: "Midcourt Battle",  target: 11, cap: 15, winBy: 2, ai: { speed: 260, reach: 51, think: 205, miss: 0.07, aimErr: 18 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Control the midcourt." },
  { id: 37, name: "Pressure Point",   target: 11, cap: 15, winBy: 2, ai: { speed: 262, reach: 52, think: 200, miss: 0.07, aimErr: 17 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Every point matters." },
  { id: 38, name: "Sprint Rally",     target: 11, cap: 15, winBy: 2, ai: { speed: 268, reach: 52, think: 200, miss: 0.06, aimErr: 17 }, shuttle: { dragMul: 0.95, gravMul: 1.00 }, start: [0,0], note: "Fast shuttle, fast feet." },
  { id: 39, name: "Hillside Hall",    target: 11, cap: 15, winBy: 2, ai: { speed: 265, reach: 52, think: 200, miss: 0.07, aimErr: 17 }, shuttle: { dragMul: 1.06, gravMul: 0.94 }, start: [0,0], note: "Thin air, floaty shuttle." },
  { id: 40, name: "District Final",   target: 11, cap: 15, winBy: 2, ai: { speed: 270, reach: 52, think: 195, miss: 0.06, aimErr: 16 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "District champion match." },

  // 41-50 Advanced: tight matches
  { id: 41, name: "Regional Seed",    target: 11, cap: 15, winBy: 2, ai: { speed: 272, reach: 52, think: 195, miss: 0.06, aimErr: 16 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Regional tournament." },
  { id: 42, name: "Counter Smash",    target: 11, cap: 15, winBy: 2, ai: { speed: 275, reach: 53, think: 190, miss: 0.06, aimErr: 16 }, shuttle: { dragMul: 0.98, gravMul: 1.02 }, start: [0,0], note: "Defend then counter." },
  { id: 43, name: "Bad Start",        target: 11, cap: 15, winBy: 2, ai: { speed: 272, reach: 52, think: 195, miss: 0.06, aimErr: 16 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,4], note: "Down 0-4, fight back." },
  { id: 44, name: "Deception",        target: 11, cap: 15, winBy: 2, ai: { speed: 278, reach: 53, think: 190, miss: 0.05, aimErr: 15 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Bot mixes shots well." },
  { id: 45, name: "Quick Silver",     target: 11, cap: 15, winBy: 2, ai: { speed: 282, reach: 53, think: 185, miss: 0.05, aimErr: 15 }, shuttle: { dragMul: 0.94, gravMul: 1.00 }, start: [0,0], note: "Very fast shuttle." },
  { id: 46, name: "Long Rally",       target: 13, cap: 17, winBy: 2, ai: { speed: 280, reach: 53, think: 185, miss: 0.05, aimErr: 15 }, shuttle: { dragMul: 1.04, gravMul: 0.98 }, start: [0,0], note: "Long match to 13." },
  { id: 47, name: "Net Master",       target: 11, cap: 15, winBy: 2, ai: { speed: 285, reach: 54, think: 180, miss: 0.05, aimErr: 14 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Sharp net play." },
  { id: 48, name: "Iron Lungs",       target: 13, cap: 17, winBy: 2, ai: { speed: 285, reach: 54, think: 180, miss: 0.05, aimErr: 14 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Endurance match." },
  { id: 49, name: "Momentum",         target: 11, cap: 15, winBy: 2, ai: { speed: 288, reach: 54, think: 180, miss: 0.04, aimErr: 14 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [2,0], note: "You start 2-0 up, keep it." },
  { id: 50, name: "Regional Final",   target: 11, cap: 15, winBy: 2, ai: { speed: 290, reach: 54, think: 175, miss: 0.04, aimErr: 13 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Regional champion match." },

  // 51-60 Pro: national level
  { id: 51, name: "National Draw",    target: 11, cap: 15, winBy: 2, ai: { speed: 292, reach: 54, think: 175, miss: 0.04, aimErr: 13 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "National stage opens." },
  { id: 52, name: "Power Play",       target: 11, cap: 15, winBy: 2, ai: { speed: 295, reach: 55, think: 170, miss: 0.04, aimErr: 12 }, shuttle: { dragMul: 0.96, gravMul: 1.02 }, start: [0,0], note: "Fast and heavy." },
  { id: 53, name: "Chasing",          target: 11, cap: 15, winBy: 2, ai: { speed: 292, reach: 54, think: 175, miss: 0.04, aimErr: 13 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,4], note: "Down 0-4 at national level." },
  { id: 54, name: "Air Control",      target: 11, cap: 15, winBy: 2, ai: { speed: 298, reach: 55, think: 170, miss: 0.03, aimErr: 12 }, shuttle: { dragMul: 1.08, gravMul: 0.96 }, start: [0,0], note: "Floaty air, precise control." },
  { id: 55, name: "Smash Fest",       target: 11, cap: 15, winBy: 2, ai: { speed: 300, reach: 55, think: 168, miss: 0.03, aimErr: 12 }, shuttle: { dragMul: 0.98, gravMul: 1.00 }, start: [0,0], note: "Expect aggressive returns." },
  { id: 56, name: "Glass Court",      target: 13, cap: 17, winBy: 2, ai: { speed: 300, reach: 55, think: 165, miss: 0.03, aimErr: 12 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Long match to 13." },
  { id: 57, name: "Tight Margin",     target: 11, cap: 15, winBy: 1, ai: { speed: 302, reach: 55, think: 165, miss: 0.03, aimErr: 11 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Win by 1, no mercy." },
  { id: 58, name: "Speed Trap",       target: 11, cap: 15, winBy: 2, ai: { speed: 308, reach: 56, think: 160, miss: 0.03, aimErr: 11 }, shuttle: { dragMul: 0.93, gravMul: 1.00 }, start: [0,0], note: "Very quick shuttle." },
  { id: 59, name: "Stamina Test",     target: 15, cap: 19, winBy: 2, ai: { speed: 305, reach: 55, think: 165, miss: 0.03, aimErr: 11 }, shuttle: { dragMul: 1.02, gravMul: 1.00 }, start: [0,0], note: "Extended match to 15." },
  { id: 60, name: "National Semi",    target: 11, cap: 15, winBy: 2, ai: { speed: 310, reach: 56, think: 160, miss: 0.03, aimErr: 11 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "National semifinal." },

  // 61-70 Elite
  { id: 61, name: "Elite Gate",       target: 11, cap: 15, winBy: 2, ai: { speed: 312, reach: 56, think: 158, miss: 0.02, aimErr: 10 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Elite tier begins." },
  { id: 62, name: "Crossfire",        target: 11, cap: 15, winBy: 2, ai: { speed: 315, reach: 56, think: 155, miss: 0.02, aimErr: 10 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Sharp angles." },
  { id: 63, name: "Mountain Air",     target: 11, cap: 15, winBy: 2, ai: { speed: 315, reach: 56, think: 155, miss: 0.02, aimErr: 10 }, shuttle: { dragMul: 1.12, gravMul: 0.92 }, start: [0,0], note: "Thin air, long floats." },
  { id: 64, name: "Heavy Pressure",   target: 11, cap: 15, winBy: 2, ai: { speed: 318, reach: 57, think: 152, miss: 0.02, aimErr: 10 }, shuttle: { dragMul: 0.92, gravMul: 1.06 }, start: [0,0], note: "Heavy shuttle, fast drops." },
  { id: 65, name: "The Climb",        target: 11, cap: 15, winBy: 2, ai: { speed: 315, reach: 56, think: 155, miss: 0.02, aimErr: 10 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,5], note: "Come back from 0-5." },
  { id: 66, name: "Quick Reflex",     target: 11, cap: 15, winBy: 2, ai: { speed: 322, reach: 57, think: 150, miss: 0.02, aimErr: 9  }, shuttle: { dragMul: 0.95, gravMul: 1.00 }, start: [0,0], note: "Reflex test." },
  { id: 67, name: "Precision",        target: 13, cap: 17, winBy: 2, ai: { speed: 320, reach: 57, think: 150, miss: 0.02, aimErr: 9  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Precise shot placement." },
  { id: 68, name: "No Slip",          target: 11, cap: 15, winBy: 2, ai: { speed: 325, reach: 57, think: 148, miss: 0.02, aimErr: 9  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "No room for errors." },
  { id: 69, name: "Turbo Rally",      target: 11, cap: 15, winBy: 2, ai: { speed: 330, reach: 58, think: 145, miss: 0.01, aimErr: 9  }, shuttle: { dragMul: 0.94, gravMul: 1.02 }, start: [0,0], note: "Turbo pace." },
  { id: 70, name: "Elite Final",      target: 11, cap: 15, winBy: 2, ai: { speed: 330, reach: 58, think: 145, miss: 0.01, aimErr: 8  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Elite bracket final." },

  // 71-80 Master
  { id: 71, name: "Master Class",     target: 11, cap: 15, winBy: 2, ai: { speed: 332, reach: 58, think: 142, miss: 0.01, aimErr: 8  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Master tier." },
  { id: 72, name: "Blade Runner",     target: 11, cap: 15, winBy: 2, ai: { speed: 335, reach: 58, think: 140, miss: 0.01, aimErr: 8  }, shuttle: { dragMul: 0.93, gravMul: 1.00 }, start: [0,0], note: "Fast blade-like shots." },
  { id: 73, name: "Deep Deficit",     target: 11, cap: 15, winBy: 2, ai: { speed: 332, reach: 58, think: 142, miss: 0.01, aimErr: 8  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,6], note: "Down 0-6. Believe." },
  { id: 74, name: "Feather Float",    target: 11, cap: 15, winBy: 2, ai: { speed: 338, reach: 59, think: 140, miss: 0.01, aimErr: 8  }, shuttle: { dragMul: 1.10, gravMul: 0.94 }, start: [0,0], note: "Feathery float." },
  { id: 75, name: "Iron Wall",        target: 13, cap: 17, winBy: 2, ai: { speed: 340, reach: 59, think: 138, miss: 0.01, aimErr: 7  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Solid defense." },
  { id: 76, name: "Sudden Death",     target: 9,  cap: 9,  winBy: 1, ai: { speed: 340, reach: 59, think: 138, miss: 0.01, aimErr: 7  }, shuttle: { dragMul: 0.97, gravMul: 1.00 }, start: [0,0], note: "Race to 9, cap 9." },
  { id: 77, name: "Fast Court",       target: 11, cap: 15, winBy: 2, ai: { speed: 345, reach: 59, think: 135, miss: 0.01, aimErr: 7  }, shuttle: { dragMul: 0.92, gravMul: 1.03 }, start: [0,0], note: "Fast court conditions." },
  { id: 78, name: "Marathon",         target: 15, cap: 19, winBy: 2, ai: { speed: 342, reach: 59, think: 138, miss: 0.01, aimErr: 7  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Marathon to 15." },
  { id: 79, name: "Mind Game",        target: 11, cap: 15, winBy: 2, ai: { speed: 348, reach: 60, think: 132, miss: 0.01, aimErr: 7  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Smart opponent." },
  { id: 80, name: "Master Final",     target: 11, cap: 15, winBy: 2, ai: { speed: 350, reach: 60, think: 130, miss: 0.01, aimErr: 6  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Master bracket final." },

  // 81-90 Legend
  { id: 81, name: "Legend Entry",     target: 11, cap: 15, winBy: 2, ai: { speed: 352, reach: 60, think: 130, miss: 0.01, aimErr: 6  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Legend tier." },
  { id: 82, name: "Storm Hall",       target: 11, cap: 15, winBy: 2, ai: { speed: 355, reach: 60, think: 128, miss: 0.01, aimErr: 6  }, shuttle: { dragMul: 1.14, gravMul: 0.93 }, start: [0,0], note: "Swirly floaty air." },
  { id: 83, name: "Stone Drop",       target: 11, cap: 15, winBy: 2, ai: { speed: 355, reach: 60, think: 128, miss: 0.01, aimErr: 6  }, shuttle: { dragMul: 0.90, gravMul: 1.08 }, start: [0,0], note: "Heavy fast drops." },
  { id: 84, name: "The Chase",        target: 11, cap: 15, winBy: 2, ai: { speed: 355, reach: 60, think: 128, miss: 0.01, aimErr: 6  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,6], note: "Down 0-6 against a legend." },
  { id: 85, name: "Lightning",        target: 11, cap: 15, winBy: 2, ai: { speed: 360, reach: 61, think: 125, miss: 0.005,aimErr: 6  }, shuttle: { dragMul: 0.92, gravMul: 1.00 }, start: [0,0], note: "Lightning pace." },
  { id: 86, name: "Endurance Pro",    target: 15, cap: 20, winBy: 2, ai: { speed: 358, reach: 61, think: 125, miss: 0.005,aimErr: 6  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Long pro match." },
  { id: 87, name: "Fine Line",        target: 11, cap: 15, winBy: 2, ai: { speed: 362, reach: 61, think: 122, miss: 0.005,aimErr: 5  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Fine margins." },
  { id: 88, name: "No Gifts",         target: 11, cap: 15, winBy: 2, ai: { speed: 365, reach: 61, think: 120, miss: 0.005,aimErr: 5  }, shuttle: { dragMul: 0.98, gravMul: 1.00 }, start: [0,0], note: "Bot barely misses." },
  { id: 89, name: "Full Stretch",     target: 13, cap: 17, winBy: 2, ai: { speed: 368, reach: 62, think: 120, miss: 0.005,aimErr: 5  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Full stretch match." },
  { id: 90, name: "Legend Final",     target: 11, cap: 15, winBy: 2, ai: { speed: 370, reach: 62, think: 118, miss: 0.005,aimErr: 5  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Legend bracket final." },

  // 91-100 Champion
  { id: 91, name: "Champion Gate",    target: 11, cap: 15, winBy: 2, ai: { speed: 372, reach: 62, think: 118, miss: 0.003,aimErr: 5  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Champion tier." },
  { id: 92, name: "Pro Pace",         target: 11, cap: 15, winBy: 2, ai: { speed: 375, reach: 62, think: 115, miss: 0.003,aimErr: 5  }, shuttle: { dragMul: 0.95, gravMul: 1.00 }, start: [0,0], note: "Pro pace." },
  { id: 93, name: "Comeback Crown",   target: 11, cap: 15, winBy: 2, ai: { speed: 372, reach: 62, think: 118, miss: 0.003,aimErr: 5  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,7], note: "Down 0-7 for the crown." },
  { id: 94, name: "Thin Air",         target: 11, cap: 15, winBy: 2, ai: { speed: 378, reach: 63, think: 115, miss: 0.003,aimErr: 4  }, shuttle: { dragMul: 1.12, gravMul: 0.92 }, start: [0,0], note: "Floaty championship hall." },
  { id: 95, name: "Heavy Smash",      target: 11, cap: 15, winBy: 2, ai: { speed: 378, reach: 63, think: 115, miss: 0.003,aimErr: 4  }, shuttle: { dragMul: 0.90, gravMul: 1.08 }, start: [0,0], note: "Heavy shuttle." },
  { id: 96, name: "Grand Rally",      target: 15, cap: 20, winBy: 2, ai: { speed: 380, reach: 63, think: 112, miss: 0.002,aimErr: 4  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Grand rally to 15." },
  { id: 97, name: "Match Point Pro",  target: 11, cap: 15, winBy: 2, ai: { speed: 382, reach: 63, think: 110, miss: 0.002,aimErr: 4  }, shuttle: { dragMul: 0.96, gravMul: 1.00 }, start: [0,0], note: "Every point is match point." },
  { id: 98, name: "The Wall",         target: 13, cap: 17, winBy: 2, ai: { speed: 385, reach: 64, think: 110, miss: 0.002,aimErr: 4  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "The wall returns everything." },
  { id: 99, name: "Final Boss",       target: 11, cap: 15, winBy: 2, ai: { speed: 390, reach: 64, think: 108, miss: 0.001,aimErr: 3  }, shuttle: { dragMul: 0.97, gravMul: 1.01 }, start: [0,0], note: "Final handcrafted boss." },
  { id: 100,name: "Champion",         target: 11, cap: 15, winBy: 2, ai: { speed: 395, reach: 65, think: 105, miss: 0.001,aimErr: 3  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Become the champion." },
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const badmintonCampaign: LevelCampaign<BadmintonLevel> = {
  gameId: "badminton",
  levels: staticLevels("badminton", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `badminton-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): BadmintonLevel {
  return getLevel(badmintonCampaign, clamp(Math.floor(index), 1, Number.MAX_SAFE_INTEGER)).data;
}
