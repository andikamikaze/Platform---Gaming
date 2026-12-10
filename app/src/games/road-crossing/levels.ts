/*
 * Campaign data for road-crossing. Levels 1-100 are the handcrafted treks
 * from Gaming/road-crossing.js (verbatim, with their curated seeds); 101+ is
 * the legacy deterministic endless generator, seeded by level number so a
 * level always generates the same world.
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  LIVES,
  type BandName,
  type PlanSegment,
  type RoadLevel,
  type WorldConfig,
  clamp,
  resolveSeed,
  worldFor,
} from "./logic";

export { CAMPAIGN_LEVELS, worldFor };

const BAND_CODES: Record<string, BandName> = {
  w: "warm",
  b: "breather",
  s: "safe",
  d: "road",
  t: "traffic",
  r: "river",
  R: "rail",
  i: "ice",
  m: "mixed",
  g: "gauntlet",
};

/** Legacy parsePlan(): "w4 t9 b2" -> [["warm", 4], ["traffic", 9], ["breather", 2]]. */
export function parsePlan(spec: string): PlanSegment[] {
  return String(spec)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const kind = BAND_CODES[token[0] ?? ""] ?? "mixed";
      return [kind, Math.max(1, Number.parseInt(token.slice(1), 10) || 4)] as const;
    });
}

interface LegacyLevelDef {
  name: string;
  target: number;
  plan: string;
  cam?: number;
  traffic?: number;
  pressure?: number;
  bot?: number;
  lives?: number;
  cp?: number[];
  note?: string;
  seed: number;
}

/* Ported verbatim from Gaming/road-crossing.js (100 handcrafted treks). */
const LEGACY_LEVELS: readonly LegacyLevelDef[] = [
  { name: "First Steps", target: 16, plan: "w6 b4 w6", cam: 0.86, pressure: 0.65, bot: 0.65, lives: 4, cp: [8], note: "Warm-up: slow camera, quiet roads.", seed: 2654435769 },
  { name: "Two-Way Street", target: 18, plan: "w5 d5 b3 w5", cam: 0.88, pressure: 0.68, bot: 0.66, lives: 4, cp: [9], note: "First real traffic. Look both ways.", seed: 1013904242 },
  { name: "Log Ride", target: 20, plan: "w4 r5 b2 w4 m5", cam: 0.9, pressure: 0.7, bot: 0.67, lives: 4, cp: [10], note: "Ride the logs; the water never waits.", seed: 3668340011 },
  { name: "Rail Yard", target: 22, plan: "w4 R4 b3 w5 m6", cam: 0.92, pressure: 0.72, bot: 0.68, lives: 4, cp: [11], note: "Trains first: watch the blinking lights.", seed: 2027808484 },
  { name: "Slippery When Iced", target: 24, plan: "w4 i4 b3 m6 w7", cam: 0.94, pressure: 0.74, bot: 0.69, lives: 4, cp: [12], note: "Ice keeps you sliding. Plan the exit.", seed: 387276957 },
  { name: "Mixed Traffic", target: 26, plan: "w4 t6 b2 r5 m9", cam: 0.96, traffic: 1.02, pressure: 0.76, bot: 0.7, cp: [13], note: "Every lane type, one short trek.", seed: 3041712726 },
  { name: "Long Haul I", target: 28, plan: "w5 m8 b3 t6 r6", cam: 0.98, traffic: 1.02, pressure: 0.78, bot: 0.71, cp: [14], note: "The first longer haul. Pace yourself.", seed: 1401181199 },
  { name: "River Bend", target: 30, plan: "w4 r7 b2 m7 R4 w6", cam: 1, traffic: 1.04, pressure: 0.8, bot: 0.72, cp: [15], note: "River-heavy bend with a rail chaser.", seed: 4055616968 },
  { name: "Rail Runner", target: 32, plan: "w4 R6 b3 m8 r5 t6", cam: 1, traffic: 1.04, pressure: 0.82, bot: 0.73, cp: [16], note: "Back-to-back tracks. Cross on clear.", seed: 2415085441 },
  { name: "First Checkpoint", target: 34, plan: "w4 m8 b2 t8 r6 g6", cam: 1.02, traffic: 1.05, pressure: 0.84, bot: 0.74, cp: [17, 28], note: "Checkpoint trek: mid-level refill.", seed: 774553914 },
  { name: "Sidewalks", target: 35, plan: "w4 t7 b2 r6 m7 g8", cam: 1.02, traffic: 1.05, pressure: 0.86, bot: 0.75, cp: [17], seed: 3428989683 },
  { name: "Crosswalk Rush", target: 36, plan: "w4 t9 b2 r5 R5 m11", cam: 1.03, traffic: 1.06, pressure: 0.87, bot: 0.75, cp: [18], seed: 1788458156 },
  { name: "Canal Street", target: 36, plan: "w4 r8 b2 t7 m7 g8", cam: 1.03, traffic: 1.06, pressure: 0.88, bot: 0.76, cp: [18], seed: 147926629 },
  { name: "Freight Line", target: 37, plan: "w4 R7 b2 m7 r6 t12", cam: 1.04, traffic: 1.06, pressure: 0.89, bot: 0.76, cp: [18], seed: 2802362398 },
  { name: "Ice Rink", target: 38, plan: "w4 i6 b2 m8 t8 r10", cam: 1.04, traffic: 1.07, pressure: 0.9, bot: 0.77, cp: [19], seed: 1161830871 },
  { name: "Downtown", target: 38, plan: "w4 t8 b2 m8 r6 R4 g8", cam: 1.05, traffic: 1.07, pressure: 0.91, bot: 0.77, cp: [19], seed: 3816266640 },
  { name: "Riverside", target: 39, plan: "w4 r9 b2 m6 t8 r11", cam: 1.05, traffic: 1.08, pressure: 0.92, bot: 0.78, cp: [20], seed: 2175735113 },
  { name: "Overpass", target: 40, plan: "w4 t8 b2 R5 m9 r6 g8", cam: 1.06, traffic: 1.08, pressure: 0.93, bot: 0.78, cp: [20], seed: 535203586 },
  { name: "Night Shift", target: 40, plan: "w4 m8 b2 t9 g7 r12", cam: 1.06, traffic: 1.09, pressure: 0.94, bot: 0.79, cp: [20], seed: 3189639355 },
  { name: "City Limit", target: 41, plan: "w4 g8 b2 m8 t8 R6 r8", cam: 1.07, traffic: 1.09, pressure: 0.95, bot: 0.79, cp: [21, 34], note: "City edge behind you; the wilder roads begin.", seed: 1549107828 },
  { name: "Merge Lane", target: 42, plan: "w4 t9 b2 r6 m8 g15", cam: 1.07, traffic: 1.1, pressure: 0.96, bot: 0.8, cp: [21], seed: 4203543597 },
  { name: "Truck Stop", target: 42, plan: "w4 t10 b2 m8 r7 g15", cam: 1.08, traffic: 1.1, pressure: 0.97, bot: 0.8, cp: [21], seed: 2563012070 },
  { name: "Fast Lane", target: 43, plan: "w3 t9 b2 m8 R5 r19", cam: 1.08, traffic: 1.11, pressure: 0.98, bot: 0.81, cp: [22], seed: 922480543 },
  { name: "Toll Gate", target: 44, plan: "w4 t8 b2 r7 m8 g19", cam: 1.09, traffic: 1.11, pressure: 0.99, bot: 0.81, cp: [22], seed: 3576916312 },
  { name: "Rest Area", target: 44, plan: "w5 b3 m7 t8 r8 g17", cam: 1.09, traffic: 1.12, pressure: 1, bot: 0.82, cp: [22], seed: 1936384785 },
  { name: "Service Road", target: 45, plan: "w4 t8 b2 r8 R4 m22", cam: 1.1, traffic: 1.12, pressure: 1.01, bot: 0.82, cp: [23], seed: 295853258 },
  { name: "Rush Hour", target: 46, plan: "w4 t10 b2 r7 m9 g18", cam: 1.1, traffic: 1.13, pressure: 1.02, bot: 0.83, cp: [23], seed: 2950289027 },
  { name: "Junction", target: 46, plan: "w4 R6 b2 t8 m10 r20", cam: 1.11, traffic: 1.13, pressure: 1.03, bot: 0.83, cp: [23], seed: 1309757500 },
  { name: "Beltway", target: 47, plan: "w4 t9 b2 m9 r8 g20", cam: 1.11, traffic: 1.14, pressure: 1.04, bot: 0.84, cp: [24], seed: 3964193269 },
  { name: "Highway King", target: 48, plan: "w4 g8 b2 t10 m8 r20", cam: 1.12, traffic: 1.14, pressure: 1.05, bot: 0.84, cp: [24, 40], note: "Highway crown: trucks, gaps and no mercy.", seed: 2323661742 },
  { name: "Marsh Trail", target: 48, plan: "w4 r9 b2 m8 t10 g19", cam: 1.12, traffic: 1.15, pressure: 1.06, bot: 0.85, cp: [24], seed: 683130215 },
  { name: "Lily Pads", target: 49, plan: "w4 r10 b2 m8 t10 g20", cam: 1.13, traffic: 1.15, pressure: 1.07, bot: 0.85, cp: [25], seed: 3337565984 },
  { name: "Rapids", target: 50, plan: "w4 r8 b2 g8 m10 t22", cam: 1.13, traffic: 1.16, pressure: 1.08, bot: 0.86, cp: [25], seed: 1697034457 },
  { name: "Delta", target: 50, plan: "w4 r9 b2 R5 m8 t26", cam: 1.14, traffic: 1.16, pressure: 1.09, bot: 0.86, cp: [25], seed: 56502930 },
  { name: "Floodplain", target: 51, plan: "w4 r9 b2 m9 t10 g22", cam: 1.14, traffic: 1.17, pressure: 1.1, bot: 0.87, cp: [26], seed: 2710938699 },
  { name: "Ferry Crossing", target: 52, plan: "w4 r10 b2 t9 m8 g23", cam: 1.15, traffic: 1.17, pressure: 1.11, bot: 0.87, cp: [26], seed: 1070407172 },
  { name: "Swamp Run", target: 52, plan: "w4 r9 b2 g8 m10 r23", cam: 1.15, traffic: 1.18, pressure: 1.12, bot: 0.88, cp: [26], seed: 3724842941 },
  { name: "Estuary", target: 53, plan: "w4 r8 b2 t9 m10 R5 g20", cam: 1.16, traffic: 1.18, pressure: 1.13, bot: 0.88, cp: [27], seed: 2084311414 },
  { name: "Tide Line", target: 54, plan: "w4 r9 b2 m8 g9 t26", cam: 1.16, traffic: 1.19, pressure: 1.14, bot: 0.89, cp: [27], seed: 443779887 },
  { name: "Wetland Crown", target: 54, plan: "w4 g9 b2 r8 m10 t25", cam: 1.17, traffic: 1.19, pressure: 1.15, bot: 0.89, cp: [27, 46], note: "Wetland crown: logs, pads and fast water.", seed: 3098215656 },
  { name: "Halfway Marker", target: 55, plan: "w4 m9 b2 t9 r9 g27", cam: 1.17, traffic: 1.2, pressure: 1.16, bot: 0.9, cp: [28], note: "Halfway to the campaign crown.", seed: 1457684129 },
  { name: "Split Trail", target: 55, plan: "w4 r8 b2 R5 m10 t31", cam: 1.18, traffic: 1.2, pressure: 1.17, bot: 0.9, cp: [28], seed: 4112119898 },
  { name: "Old Bridge", target: 56, plan: "w4 t9 b2 m9 r8 g28", cam: 1.18, traffic: 1.21, pressure: 1.18, bot: 0.91, cp: [28], seed: 2471588371 },
  { name: "Crosswind", target: 57, plan: "w4 i5 b2 m9 t10 r30", cam: 1.19, traffic: 1.21, pressure: 1.19, bot: 0.91, cp: [29], seed: 831056844 },
  { name: "Checkpoint City", target: 57, plan: "w4 m9 b2 t10 g8 r29", cam: 1.19, traffic: 1.22, pressure: 1.2, bot: 0.92, cp: [29, 48], note: "Two checkpoints for a long city trek.", seed: 3485492613 },
  { name: "Long Mile", target: 58, plan: "w4 t9 b2 r8 m10 g29", cam: 1.2, traffic: 1.22, pressure: 1.21, bot: 0.92, cp: [29], seed: 1844961086 },
  { name: "River Mile", target: 58, plan: "w4 r9 b2 m8 t10 r31", cam: 1.2, traffic: 1.23, pressure: 1.22, bot: 0.93, cp: [29], seed: 204429559 },
  { name: "Rail Mile", target: 59, plan: "w4 R6 b2 m9 t9 g30", cam: 1.21, traffic: 1.23, pressure: 1.23, bot: 0.93, cp: [30], seed: 2858865328 },
  { name: "Ice Mile", target: 60, plan: "w4 i6 b2 m9 t10 g33", cam: 1.21, traffic: 1.24, pressure: 1.24, bot: 0.94, cp: [30], seed: 1218333801 },
  { name: "Midpoint Crown", target: 60, plan: "w4 g9 b2 m9 r8 t32", cam: 1.22, traffic: 1.24, pressure: 1.25, bot: 0.94, cp: [30, 50], note: "Midpoint crown: the pace never drops.", seed: 3872769570 },
  { name: "The Outskirts", target: 61, plan: "w4 m9 b2 t9 g9 r31", cam: 1.22, traffic: 1.25, pressure: 1.26, bot: 0.95, cp: [31], seed: 2232238043 },
  { name: "Dust Road", target: 61, plan: "w4 t9 b2 r8 m10 r31", cam: 1.23, traffic: 1.25, pressure: 1.27, bot: 0.95, cp: [31], seed: 591706516 },
  { name: "Freight Yard", target: 62, plan: "w4 R7 b2 m9 t9 g33", cam: 1.23, traffic: 1.26, pressure: 1.28, bot: 0.96, cp: [31], seed: 3246142285 },
  { name: "Warehouse Row", target: 62, plan: "w4 t9 b2 m9 g10 r34", cam: 1.24, traffic: 1.26, pressure: 1.29, bot: 0.96, cp: [31], seed: 1605610758 },
  { name: "Canal Lock", target: 63, plan: "w4 r9 b2 m8 t10 g35", cam: 1.24, traffic: 1.27, pressure: 1.3, bot: 0.97, cp: [32], seed: 4260046527 },
  { name: "Old Mill", target: 63, plan: "w4 m9 b2 R5 t10 g36", cam: 1.25, traffic: 1.27, pressure: 1.31, bot: 0.97, cp: [32], seed: 2619515000 },
  { name: "Scrapyard", target: 64, plan: "w4 g9 b2 t10 m8 r37", cam: 1.25, traffic: 1.28, pressure: 1.32, bot: 0.98, cp: [32], seed: 978983473 },
  { name: "Quarry", target: 64, plan: "w4 i6 b2 m9 g9 t38", cam: 1.26, traffic: 1.28, pressure: 1.33, bot: 0.98, cp: [32], seed: 3633419242 },
  { name: "Long Road", target: 65, plan: "w4 t9 b2 m9 r9 g37", cam: 1.26, traffic: 1.29, pressure: 1.34, bot: 0.99, cp: [33], seed: 1992887715 },
  { name: "Outskirts Crown", target: 65, plan: "w4 g9 b2 m9 t10 r36", cam: 1.27, traffic: 1.29, pressure: 1.35, bot: 0.99, cp: [33, 55], note: "Outskirts crown: traffic and water trade blows.", seed: 352356188 },
  { name: "Nightfall", target: 66, plan: "w4 m9 b2 t10 g9 r34", cam: 1.27, traffic: 1.3, pressure: 1.36, bot: 1, cp: [33], seed: 3006791957 },
  { name: "Neon Road", target: 66, plan: "w4 t9 b2 r8 m10 g37", cam: 1.28, traffic: 1.3, pressure: 1.37, bot: 1, cp: [33], seed: 1366260430 },
  { name: "Dark River", target: 67, plan: "w4 r9 b2 m9 t10 r38", cam: 1.28, traffic: 1.31, pressure: 1.38, bot: 1.01, cp: [34], seed: 4020696199 },
  { name: "Ghost Train", target: 67, plan: "w4 R7 b2 m9 g9 t41", cam: 1.29, traffic: 1.31, pressure: 1.39, bot: 1.01, cp: [34], seed: 2380164672 },
  { name: "Midnight Ice", target: 68, plan: "w4 i7 b2 m9 t9 g41", cam: 1.29, traffic: 1.32, pressure: 1.4, bot: 1.02, cp: [34], seed: 739633145 },
  { name: "Blackout", target: 68, plan: "w4 m9 b2 t10 g9 r38", cam: 1.3, traffic: 1.32, pressure: 1.41, bot: 1.02, cp: [34], seed: 3394068914 },
  { name: "Moonlit Mile", target: 69, plan: "w4 t9 b2 r9 m9 g41", cam: 1.3, traffic: 1.33, pressure: 1.42, bot: 1.03, cp: [35], seed: 1753537387 },
  { name: "Owl Run", target: 69, plan: "w4 r9 b2 m9 t9 r41", cam: 1.31, traffic: 1.33, pressure: 1.43, bot: 1.03, cp: [35], seed: 113005860 },
  { name: "Starless", target: 70, plan: "w4 g9 b2 m9 t9 g41", cam: 1.31, traffic: 1.34, pressure: 1.44, bot: 1.04, cp: [35], seed: 2767441629 },
  { name: "Night Crown", target: 70, plan: "w4 g9 b2 t10 m9 g42", cam: 1.32, traffic: 1.34, pressure: 1.45, bot: 1.04, cp: [35, 60], note: "Night crown: the dark hides nothing from the audit.", seed: 1126910102 },
  { name: "Storm Front", target: 71, plan: "w4 m9 b2 t10 g9 r40", cam: 1.32, traffic: 1.35, pressure: 1.46, bot: 1.05, cp: [36], seed: 3781345871 },
  { name: "Headwind", target: 71, plan: "w4 t9 b2 r9 m9 g41", cam: 1.33, traffic: 1.35, pressure: 1.47, bot: 1.05, cp: [36], seed: 2140814344 },
  { name: "Lightning Row", target: 72, plan: "w4 R6 b2 m9 g9 t44", cam: 1.33, traffic: 1.36, pressure: 1.48, bot: 1.06, cp: [36], seed: 500282817 },
  { name: "Flash Flood", target: 72, plan: "w4 r10 b2 m9 g10 r41", cam: 1.34, traffic: 1.36, pressure: 1.49, bot: 1.06, cp: [36], seed: 3154718586 },
  { name: "Gale", target: 73, plan: "w4 m9 b2 t9 g9 i41", cam: 1.34, traffic: 1.37, pressure: 1.5, bot: 1.07, cp: [37], seed: 1514187059 },
  { name: "Hail Road", target: 73, plan: "w4 t9 b2 g9 m9 r41", cam: 1.35, traffic: 1.37, pressure: 1.51, bot: 1.07, cp: [37], seed: 4168622828 },
  { name: "Thunder Pass", target: 74, plan: "w4 g9 b2 m9 t9 g43", cam: 1.35, traffic: 1.38, pressure: 1.52, bot: 1.08, cp: [37], seed: 2528091301 },
  { name: "Whiteout", target: 74, plan: "w4 i7 b2 m9 g9 t47", cam: 1.36, traffic: 1.38, pressure: 1.53, bot: 1.08, cp: [37], seed: 887559774 },
  { name: "Eye of Storm", target: 75, plan: "w4 m9 b2 g9 t9 r43", cam: 1.36, traffic: 1.39, pressure: 1.54, bot: 1.09, cp: [38], seed: 3541995543 },
  { name: "Storm Crown", target: 75, plan: "w4 g9 b2 m9 t10 g44", cam: 1.37, traffic: 1.39, pressure: 1.55, bot: 1.09, cp: [38, 64], note: "Storm crown: the camera never blinks.", seed: 1901464016 },
  { name: "Summit Gate", target: 76, plan: "w4 m9 b2 g9 t9 r43", cam: 1.37, traffic: 1.4, pressure: 1.56, bot: 1.1, cp: [38], seed: 260932489 },
  { name: "Thin Air", target: 76, plan: "w4 t9 b2 g9 m10 g44", cam: 1.38, traffic: 1.4, pressure: 1.57, bot: 1.1, cp: [38], seed: 2915368258 },
  { name: "Cliff Edge", target: 77, plan: "w4 g9 b2 r9 m9 g47", cam: 1.38, traffic: 1.41, pressure: 1.58, bot: 1.11, cp: [39], seed: 1274836731 },
  { name: "Ice Peak", target: 77, plan: "w4 i7 b2 m9 g9 t49", cam: 1.39, traffic: 1.41, pressure: 1.59, bot: 1.11, cp: [39], seed: 3929272500 },
  { name: "Ridge Line", target: 78, plan: "w4 m9 b2 t9 g9 r47", cam: 1.39, traffic: 1.42, pressure: 1.6, bot: 1.12, cp: [39], seed: 2288740973 },
  { name: "Avalanche", target: 78, plan: "w4 g9 b2 m9 t10 g46", cam: 1.4, traffic: 1.42, pressure: 1.61, bot: 1.12, cp: [39], seed: 648209446 },
  { name: "High Pass", target: 79, plan: "w4 t9 b2 R6 m9 g50", cam: 1.4, traffic: 1.43, pressure: 1.62, bot: 1.13, cp: [40], seed: 3302645215 },
  { name: "Cold Snap", target: 79, plan: "w4 i7 b2 g9 m9 t51", cam: 1.41, traffic: 1.43, pressure: 1.63, bot: 1.13, cp: [40], seed: 1662113688 },
  { name: "Final Ridge", target: 80, plan: "w4 g9 b2 m9 t9 g49", cam: 1.41, traffic: 1.44, pressure: 1.64, bot: 1.14, cp: [40], seed: 21582161 },
  { name: "Summit Crown", target: 80, plan: "w4 g9 b2 m9 t10 g50", cam: 1.42, traffic: 1.44, pressure: 1.65, bot: 1.14, cp: [40, 68], note: "Summit crown: one tier left.", seed: 2676017930 },
  { name: "Legend Gate", target: 80, plan: "w4 m9 b2 g9 t10 g48", cam: 1.42, traffic: 1.45, pressure: 1.66, bot: 1.15, cp: [40], seed: 1035486403 },
  { name: "Last River", target: 81, plan: "w4 r10 b2 m9 g9 r50", cam: 1.43, traffic: 1.45, pressure: 1.67, bot: 1.15, cp: [41], seed: 3689922172 },
  { name: "Last Rail", target: 81, plan: "w4 R7 b2 m9 g9 t55", cam: 1.43, traffic: 1.45, pressure: 1.68, bot: 1.16, cp: [41], seed: 2049390645 },
  { name: "Last Ice", target: 82, plan: "w4 i7 b2 g9 m9 t55", cam: 1.44, traffic: 1.45, pressure: 1.69, bot: 1.16, cp: [41], seed: 408859118 },
  { name: "Longest Night", target: 82, plan: "w4 g9 b2 m9 t9 g53", cam: 1.44, traffic: 1.45, pressure: 1.7, bot: 1.17, cp: [41], seed: 3063294887 },
  { name: "Ninety-Six", target: 83, plan: "w4 m9 b2 g9 t9 r55", cam: 1.45, traffic: 1.45, pressure: 1.71, bot: 1.17, cp: [42], seed: 1422763360 },
  { name: "Ninety-Seven", target: 83, plan: "w4 g9 b2 m9 t10 g53", cam: 1.45, traffic: 1.45, pressure: 1.72, bot: 1.18, cp: [42], seed: 4077199129 },
  { name: "Ninety-Eight", target: 84, plan: "w4 t9 b2 g9 m9 g55", cam: 1.46, traffic: 1.45, pressure: 1.73, bot: 1.18, cp: [42], seed: 2436667602 },
  { name: "Ninety-Nine", target: 84, plan: "w4 g9 b2 m9 g9 t55", cam: 1.47, traffic: 1.45, pressure: 1.74, bot: 1.19, cp: [42], seed: 796136075 },
  { name: "The Long Walk", target: 86, plan: "w4 g10 b2 m10 g10 t10 g40", cam: 1.47, traffic: 1.45, pressure: 1.75, bot: 1.2, cp: [43, 66, 80], note: "Level 100: beat it to unlock the endless generator.", seed: 3450571844 },
];

function toLevel(def: LegacyLevelDef, index: number): RoadLevel {
  const target = Math.max(12, def.target | 0);
  return {
    id: index + 1,
    name: def.name,
    target,
    lives: def.lives || LIVES,
    checkpoints: def.cp ?? [Math.round(target / 2)],
    plan: parsePlan(def.plan),
    mods: {
      cam: def.cam ?? 1,
      traffic: def.traffic ?? 1,
      pressure: def.pressure ?? 1,
      bot: def.bot ?? 1,
    },
    note: def.note ?? "",
    seed: def.seed,
  };
}

/** The 100 legacy campaign treks. */
export const LEVELS: readonly RoadLevel[] = LEGACY_LEVELS.map(toLevel);

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return n < 1 ? 1 : n > 9999 ? 9999 : n;
}

/** Ported 1:1 from the legacy genEndlessLevel(n) for 101+. */
export function generateEndlessLevel(levelNum: number): RoadLevel {
  const n = clampLevel(levelNum);
  const k = n - CAMPAIGN_LEVELS;
  const tier = Math.floor((k - 1) / 10);
  const cycle = (k - 1) % 5;
  const themes = ["m8 b2 t8 g8", "w4 r9 b2 m9 g8", "w4 R6 b2 m9 g9", "w4 i6 b2 m9 g9", "w5 g10 b2 m10 g9"];
  const target = Math.min(96, 84 + tier * 2 + cycle);
  return {
    id: n,
    name: `Endless ${k} · Tier ${tier + 1}`,
    target,
    lives: LIVES,
    checkpoints: [Math.round(target / 2)],
    plan: parsePlan(themes[cycle] ?? "m8"),
    mods: {
      cam: Math.min(1.6, 1.45 + tier * 0.01),
      traffic: Math.min(1.6, 1.45 + tier * 0.01),
      pressure: Math.min(1.9, 1.7 + tier * 0.02),
      bot: Math.min(1.3, 1.2 + tier * 0.01),
    },
    note: `Endless generator · tier ${tier + 1}`,
    seed: ((n * 2654435761) ^ 0x9e3779b9) >>> 0,
    endless: true,
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const roadCrossingCampaign: LevelCampaign<RoadLevel> = defineCampaign({
  gameId: "road-crossing",
  levels: staticLevels("road-crossing", LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `road-crossing-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
});

export function levelConfig(index: number): RoadLevel {
  return getLevel(roadCrossingCampaign, clamp(Math.floor(index), 1, Number.MAX_SAFE_INTEGER)).data;
}

/** The world config actually played for a level. */
export function levelWorld(level: RoadLevel): WorldConfig {
  return worldFor(level);
}

/** Audited seed for a level (the legacy resolveSeed fallback). */
export function levelSeed(level: RoadLevel): number {
  return resolveSeed(level.seed, worldFor(level));
}
