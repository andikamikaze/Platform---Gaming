/*
 * Farkle campaign data. Levels 1-100 are the handcrafted scenarios from
 * Gaming/farkle.js (the legacy LEVELS table, extracted verbatim). Level 101+
 * is the legacy endless generator, driven by a seeded RNG so it stays
 * deterministic for a given index.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import { type FarkleLevel, mulberry32 } from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel {
  id: number;
  name: string;
  target: number;
  startP: number;
  startR: number;
  maxTurns: number;
  seed: number;
  farkleLimit: number;
  farklePenalty: number;
  ai: number;
}

/* Ported verbatim from Gaming/farkle.js (LEVELS). */
export const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id:1, name:"Warmup Toss", target:1500, startP:0, startR:0, maxTurns:0, seed:2654435761, farkleLimit:3, farklePenalty:1000, ai:0.3 },
  { id:2, name:"Lucky Pair", target:1800, startP:0, startR:0, maxTurns:0, seed:1013904226, farkleLimit:3, farklePenalty:1000, ai:0.32 },
  { id:3, name:"First Bank", target:2000, startP:0, startR:0, maxTurns:0, seed:3668339987, farkleLimit:3, farklePenalty:1000, ai:0.33 },
  { id:4, name:"Dice Diner", target:2200, startP:0, startR:0, maxTurns:0, seed:2027808452, farkleLimit:3, farklePenalty:1000, ai:0.34 },
  { id:5, name:"Corner Bet", target:2500, startP:0, startR:0, maxTurns:0, seed:387276917, farkleLimit:3, farklePenalty:1000, ai:0.35 },
  { id:6, name:"Quick Pot", target:1900, startP:0, startR:0, maxTurns:78, seed:3041712678, farkleLimit:3, farklePenalty:1000, ai:0.38 },
  { id:7, name:"Safe Streak", target:2050, startP:0, startR:0, maxTurns:78, seed:1401181143, farkleLimit:3, farklePenalty:1000, ai:0.38 },
  { id:8, name:"Double Dare", target:2150, startP:0, startR:0, maxTurns:78, seed:4055616904, farkleLimit:3, farklePenalty:1000, ai:0.39 },
  { id:9, name:"Turn Tide", target:2300, startP:0, startR:0, maxTurns:77, seed:2415085369, farkleLimit:3, farklePenalty:1000, ai:0.39 },
  { id:10, name:"Opening Roll", target:3000, startP:0, startR:200, maxTurns:77, seed:774553834, farkleLimit:3, farklePenalty:1000, ai:0.38 },
  { id:11, name:"Coin Chase", target:2500, startP:0, startR:0, maxTurns:77, seed:3428989595, farkleLimit:3, farklePenalty:1000, ai:0.4 },
  { id:12, name:"Chip Stack", target:2650, startP:0, startR:0, maxTurns:77, seed:1788458060, farkleLimit:3, farklePenalty:1000, ai:0.4 },
  { id:13, name:"Small Pot", target:2750, startP:0, startR:0, maxTurns:76, seed:147926525, farkleLimit:3, farklePenalty:1000, ai:0.41 },
  { id:14, name:"Steady Hand", target:2900, startP:0, startR:0, maxTurns:76, seed:2802362286, farkleLimit:3, farklePenalty:1000, ai:0.41 },
  { id:15, name:"Bank Run", target:3000, startP:0, startR:0, maxTurns:76, seed:1161830751, farkleLimit:3, farklePenalty:1000, ai:0.42 },
  { id:16, name:"Risky Roll", target:3100, startP:0, startR:0, maxTurns:66, seed:3816266512, farkleLimit:3, farklePenalty:1000, ai:0.42 },
  { id:17, name:"Hot Streak", target:3250, startP:0, startR:0, maxTurns:65, seed:2175734977, farkleLimit:3, farklePenalty:1000, ai:0.43 },
  { id:18, name:"Side Bet", target:3350, startP:0, startR:0, maxTurns:65, seed:535203442, farkleLimit:3, farklePenalty:1000, ai:0.43 },
  { id:19, name:"Table Heat", target:3500, startP:0, startR:0, maxTurns:65, seed:3189639203, farkleLimit:3, farklePenalty:1000, ai:0.44 },
  { id:20, name:"Lucky Seven", target:4200, startP:0, startR:400, maxTurns:55, seed:1549107668, farkleLimit:3, farklePenalty:1000, ai:0.42 },
  { id:21, name:"Silver Pot", target:3700, startP:0, startR:0, maxTurns:64, seed:4203543429, farkleLimit:3, farklePenalty:1000, ai:0.44 },
  { id:22, name:"Gold Pot", target:3850, startP:0, startR:0, maxTurns:64, seed:2563011894, farkleLimit:3, farklePenalty:1000, ai:0.45 },
  { id:23, name:"Fast Track", target:3950, startP:0, startR:0, maxTurns:64, seed:922480359, farkleLimit:3, farklePenalty:1000, ai:0.45 },
  { id:24, name:"Pressure Pot", target:4100, startP:0, startR:0, maxTurns:63, seed:3576916120, farkleLimit:3, farklePenalty:1000, ai:0.46 },
  { id:25, name:"Combo Hunt", target:5000, startP:0, startR:0, maxTurns:50, seed:1936384585, farkleLimit:3, farklePenalty:1000, ai:0.45 },
  { id:26, name:"Smart Bank", target:4300, startP:0, startR:0, maxTurns:63, seed:295853050, farkleLimit:3, farklePenalty:1000, ai:0.47 },
  { id:27, name:"Narrow Edge", target:4450, startP:0, startR:0, maxTurns:62, seed:2950288811, farkleLimit:3, farklePenalty:1000, ai:0.47 },
  { id:28, name:"Comeback", target:4550, startP:0, startR:0, maxTurns:62, seed:1309757276, farkleLimit:3, farklePenalty:1000, ai:0.48 },
  { id:29, name:"Rival Pace", target:4700, startP:0, startR:0, maxTurns:62, seed:3964193037, farkleLimit:3, farklePenalty:1000, ai:0.48 },
  { id:30, name:"Midway Push", target:5500, startP:0, startR:500, maxTurns:48, seed:2323661502, farkleLimit:3, farklePenalty:1000, ai:0.47 },
  { id:31, name:"High Table", target:4900, startP:0, startR:0, maxTurns:61, seed:683129967, farkleLimit:3, farklePenalty:1000, ai:0.49 },
  { id:32, name:"Dice Storm", target:5050, startP:0, startR:0, maxTurns:61, seed:3337565728, farkleLimit:3, farklePenalty:1000, ai:0.49 },
  { id:33, name:"Bold Bank", target:6000, startP:0, startR:600, maxTurns:46, seed:1697034193, farkleLimit:3, farklePenalty:1000, ai:0.5 },
  { id:34, name:"Tight Turn", target:5300, startP:0, startR:0, maxTurns:60, seed:56502658, farkleLimit:3, farklePenalty:1000, ai:0.5 },
  { id:35, name:"Risk Window", target:5400, startP:0, startR:0, maxTurns:60, seed:2710938419, farkleLimit:3, farklePenalty:1000, ai:0.51 },
  { id:36, name:"Score Chase", target:5500, startP:0, startR:0, maxTurns:60, seed:1070406884, farkleLimit:3, farklePenalty:1000, ai:0.51 },
  { id:37, name:"Momentum", target:5650, startP:0, startR:0, maxTurns:60, seed:3724842645, farkleLimit:3, farklePenalty:1000, ai:0.52 },
  { id:38, name:"Counter Roll", target:5750, startP:0, startR:0, maxTurns:59, seed:2084311110, farkleLimit:3, farklePenalty:1000, ai:0.52 },
  { id:39, name:"Big Pot", target:5900, startP:0, startR:0, maxTurns:59, seed:443779575, farkleLimit:3, farklePenalty:1000, ai:0.53 },
  { id:40, name:"Break Point", target:6500, startP:0, startR:0, maxTurns:44, seed:3098215336, farkleLimit:3, farklePenalty:1000, ai:0.52 },
  { id:41, name:"Hot Table", target:6100, startP:0, startR:0, maxTurns:59, seed:1457683801, farkleLimit:3, farklePenalty:1000, ai:0.53 },
  { id:42, name:"Sharp Edge", target:6250, startP:0, startR:0, maxTurns:58, seed:4112119562, farkleLimit:3, farklePenalty:1000, ai:0.54 },
  { id:43, name:"Deep Stack", target:6350, startP:0, startR:0, maxTurns:58, seed:2471588027, farkleLimit:3, farklePenalty:1000, ai:0.54 },
  { id:44, name:"Last Push", target:6500, startP:0, startR:0, maxTurns:58, seed:831056492, farkleLimit:3, farklePenalty:1000, ai:0.55 },
  { id:45, name:"Farkle Fear", target:6600, startP:0, startR:0, maxTurns:57, seed:3485492253, farkleLimit:3, farklePenalty:1000, ai:0.55 },
  { id:46, name:"Power Turn", target:6700, startP:0, startR:0, maxTurns:57, seed:1844960718, farkleLimit:3, farklePenalty:1000, ai:0.56 },
  { id:47, name:"Grand Pot", target:6850, startP:0, startR:0, maxTurns:57, seed:204429183, farkleLimit:3, farklePenalty:1000, ai:0.56 },
  { id:48, name:"Clutch Roll", target:6950, startP:0, startR:0, maxTurns:57, seed:2858864944, farkleLimit:3, farklePenalty:1000, ai:0.57 },
  { id:49, name:"Rival Surge", target:7100, startP:0, startR:0, maxTurns:56, seed:1218333409, farkleLimit:3, farklePenalty:1000, ai:0.57 },
  { id:50, name:"Halfway Crown", target:7500, startP:0, startR:800, maxTurns:40, seed:3872769170, farkleLimit:3, farklePenalty:1000, ai:0.55 },
  { id:51, name:"Elite Table", target:7350, startP:0, startR:0, maxTurns:56, seed:2232237635, farkleLimit:3, farklePenalty:1000, ai:0.58 },
  { id:52, name:"High Roller", target:7500, startP:0, startR:0, maxTurns:55, seed:591706100, farkleLimit:3, farklePenalty:1000, ai:0.58 },
  { id:53, name:"Dice Master", target:7600, startP:0, startR:0, maxTurns:55, seed:3246141861, farkleLimit:3, farklePenalty:1000, ai:0.59 },
  { id:54, name:"Tension", target:7750, startP:0, startR:0, maxTurns:55, seed:1605610326, farkleLimit:3, farklePenalty:1000, ai:0.59 },
  { id:55, name:"Nerve Test", target:7900, startP:0, startR:0, maxTurns:55, seed:4260046087, farkleLimit:3, farklePenalty:1000, ai:0.6 },
  { id:56, name:"Fast Finish", target:8050, startP:0, startR:0, maxTurns:54, seed:2619514552, farkleLimit:3, farklePenalty:1000, ai:0.6 },
  { id:57, name:"Calculated", target:8150, startP:0, startR:0, maxTurns:54, seed:978983017, farkleLimit:3, farklePenalty:1000, ai:0.61 },
  { id:58, name:"Brink", target:8300, startP:0, startR:0, maxTurns:54, seed:3633418778, farkleLimit:3, farklePenalty:1000, ai:0.61 },
  { id:59, name:"Heavy Pot", target:8450, startP:0, startR:0, maxTurns:53, seed:1992887243, farkleLimit:3, farklePenalty:1000, ai:0.62 },
  { id:60, name:"Final Push", target:8500, startP:0, startR:900, maxTurns:38, seed:352355708, farkleLimit:3, farklePenalty:1000, ai:0.58 },
  { id:61, name:"Champion Heat", target:8700, startP:0, startR:0, maxTurns:53, seed:3006791469, farkleLimit:3, farklePenalty:1000, ai:0.62 },
  { id:62, name:"Master Roll", target:8850, startP:0, startR:0, maxTurns:53, seed:1366259934, farkleLimit:3, farklePenalty:1000, ai:0.63 },
  { id:63, name:"Iron Nerve", target:9000, startP:0, startR:0, maxTurns:52, seed:4020695695, farkleLimit:3, farklePenalty:1000, ai:0.63 },
  { id:64, name:"Big League", target:9150, startP:0, startR:0, maxTurns:52, seed:2380164160, farkleLimit:3, farklePenalty:1000, ai:0.64 },
  { id:65, name:"Risk Master", target:9250, startP:0, startR:0, maxTurns:52, seed:739632625, farkleLimit:3, farklePenalty:1000, ai:0.64 },
  { id:66, name:"Crown Chase", target:9000, startP:200, startR:1200, maxTurns:36, seed:3394068386, farkleLimit:3, farklePenalty:1000, ai:0.65 },
  { id:67, name:"High Stakes", target:9550, startP:0, startR:0, maxTurns:51, seed:1753536851, farkleLimit:3, farklePenalty:1000, ai:0.65 },
  { id:68, name:"Grand Duel", target:9700, startP:0, startR:0, maxTurns:51, seed:113005316, farkleLimit:3, farklePenalty:1000, ai:0.66 },
  { id:69, name:"Pressure Peak", target:9800, startP:0, startR:0, maxTurns:51, seed:2767441077, farkleLimit:3, farklePenalty:1000, ai:0.66 },
  { id:70, name:"Legend Gate", target:9500, startP:0, startR:1000, maxTurns:36, seed:1126909542, farkleLimit:3, farklePenalty:1000, ai:0.62 },
  { id:71, name:"Ace Table", target:10100, startP:0, startR:0, maxTurns:50, seed:3781345303, farkleLimit:3, farklePenalty:1000, ai:0.67 },
  { id:72, name:"Royal Roll", target:10250, startP:0, startR:0, maxTurns:49, seed:2140813768, farkleLimit:3, farklePenalty:1000, ai:0.67 },
  { id:73, name:"Diamond Pot", target:10350, startP:0, startR:0, maxTurns:49, seed:500282233, farkleLimit:3, farklePenalty:1000, ai:0.68 },
  { id:74, name:"Supreme Toss", target:10500, startP:0, startR:0, maxTurns:48, seed:3154717994, farkleLimit:3, farklePenalty:1000, ai:0.68 },
  { id:75, name:"Final Heat", target:10000, startP:300, startR:1200, maxTurns:34, seed:1514186459, farkleLimit:3, farklePenalty:1000, ai:0.64 },
  { id:76, name:"Master Duel", target:10800, startP:0, startR:0, maxTurns:47, seed:4168622220, farkleLimit:3, farklePenalty:1000, ai:0.69 },
  { id:77, name:"Grandmaster", target:10950, startP:0, startR:0, maxTurns:46, seed:2528090685, farkleLimit:3, farklePenalty:1000, ai:0.7 },
  { id:78, name:"Mythic Roll", target:11050, startP:0, startR:0, maxTurns:46, seed:887559150, farkleLimit:3, farklePenalty:1000, ai:0.7 },
  { id:79, name:"Titan Table", target:11200, startP:0, startR:0, maxTurns:45, seed:3541994911, farkleLimit:3, farklePenalty:1000, ai:0.71 },
  { id:80, name:"Oracle Dice", target:10500, startP:300, startR:1000, maxTurns:34, seed:1901463376, farkleLimit:3, farklePenalty:1000, ai:0.66 },
  { id:81, name:"Immortal Pot", target:11500, startP:350, startR:900, maxTurns:44, seed:260931841, farkleLimit:3, farklePenalty:1000, ai:0.71 },
  { id:82, name:"Apex Roll", target:11600, startP:350, startR:950, maxTurns:43, seed:2915367602, farkleLimit:3, farklePenalty:1000, ai:0.72 },
  { id:83, name:"Cosmic Bet", target:11750, startP:350, startR:950, maxTurns:43, seed:1274836067, farkleLimit:3, farklePenalty:1000, ai:0.72 },
  { id:84, name:"Nebula Pot", target:11900, startP:350, startR:950, maxTurns:42, seed:3929271828, farkleLimit:3, farklePenalty:1000, ai:0.73 },
  { id:85, name:"Stellar Chase", target:11000, startP:400, startR:1200, maxTurns:32, seed:2288740293, farkleLimit:3, farklePenalty:1200, ai:0.68 },
  { id:86, name:"Omega Roll", target:12150, startP:350, startR:950, maxTurns:41, seed:648208758, farkleLimit:3, farklePenalty:1200, ai:0.74 },
  { id:87, name:"Infinity Push", target:12300, startP:350, startR:1000, maxTurns:41, seed:3302644519, farkleLimit:3, farklePenalty:1200, ai:0.74 },
  { id:88, name:"Last Stand", target:12450, startP:350, startR:1000, maxTurns:40, seed:1662112984, farkleLimit:3, farklePenalty:1200, ai:0.75 },
  { id:89, name:"Final Vault", target:12600, startP:400, startR:1000, maxTurns:39, seed:21581449, farkleLimit:3, farklePenalty:1200, ai:0.75 },
  { id:90, name:"Century Sprint", target:12000, startP:500, startR:1500, maxTurns:30, seed:2676017210, farkleLimit:3, farklePenalty:1200, ai:0.7 },
  { id:91, name:"Miracle Turn", target:12850, startP:400, startR:1050, maxTurns:38, seed:1035485675, farkleLimit:3, farklePenalty:1200, ai:0.76 },
  { id:92, name:"Perfect Bank", target:13000, startP:400, startR:1050, maxTurns:38, seed:3689921436, farkleLimit:3, farklePenalty:1200, ai:0.76 },
  { id:93, name:"Grand Finale", target:13150, startP:400, startR:1050, maxTurns:37, seed:2049389901, farkleLimit:3, farklePenalty:1200, ai:0.77 },
  { id:94, name:"Legends End", target:13250, startP:400, startR:1050, maxTurns:36, seed:408858366, farkleLimit:3, farklePenalty:1200, ai:0.77 },
  { id:95, name:"Final Boss", target:13000, startP:500, startR:1500, maxTurns:30, seed:3063294127, farkleLimit:3, farklePenalty:1200, ai:0.74 },
  { id:96, name:"All or Nothing", target:13550, startP:400, startR:1100, maxTurns:35, seed:1422762592, farkleLimit:3, farklePenalty:1200, ai:0.78 },
  { id:97, name:"Champion Crown", target:13700, startP:400, startR:1100, maxTurns:35, seed:4077198353, farkleLimit:3, farklePenalty:1200, ai:0.79 },
  { id:98, name:"Farkle Emperor", target:13800, startP:400, startR:1100, maxTurns:34, seed:2436666818, farkleLimit:3, farklePenalty:1200, ai:0.79 },
  { id:99, name:"Thousand Suns", target:14500, startP:0, startR:1000, maxTurns:36, seed:796135283, farkleLimit:3, farklePenalty:1200, ai:0.78 },
  { id:100, name:"Destiny Roll", target:15000, startP:0, startR:0, maxTurns:40, seed:3450571044, farkleLimit:3, farklePenalty:1500, ai:0.8 },
];

export function toLevel(entry: LegacyLevel): FarkleLevel {
  return {
    num: entry.id,
    name: entry.name,
    target: entry.target,
    startP: entry.startP,
    startR: entry.startR,
    maxTurns: entry.maxTurns,
    seed: entry.seed,
    farkleLimit: entry.farkleLimit,
    farklePenalty: entry.farklePenalty,
    ai: entry.ai,
  };
}

export const FARKLE_LEVELS: readonly FarkleLevel[] = LEGACY_LEVELS.map(toLevel);

/** Difficulty curve for the audit/level list; the table values do the real ramp. */
export function difficultyFor(index: number): number {
  if (index > CAMPAIGN_LEVELS) return 10;
  return Math.min(10, Math.max(1, Math.round(1 + ((index - 1) * 9) / 99)));
}

const ENDLESS_NAMES = [
  "Endless Vault",
  "Endless Blaze",
  "Endless Surge",
  "Endless Crown",
  "Endless Orbit",
  "Endless Storm",
  "Endless Mirage",
  "Endless Forge",
  "Endless Apex",
  "Endless Horizon",
] as const;

/**
 * Endless 101+ (legacy generateEndlessLevel): the same seeded formula, so a
 * given index always produces the same scenario.
 */
export function generateEndlessLevel(index: number): LevelEnvelope<FarkleLevel> {
  const n = Math.max(CAMPAIGN_LEVELS + 1, index | 0);
  const tier = n - CAMPAIGN_LEVELS;
  const seed = (Math.imul(n, 1103515245) + 12345) >>> 0;
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const name = `${ENDLESS_NAMES[(tier - 1) % ENDLESS_NAMES.length] ?? "Endless"} ${tier}`;
  const target = Math.round((15000 + tier * 350 + Math.min(tier, 40) * 50) / 50) * 50;
  const maxTurns = Math.max(24, 42 - Math.floor(tier / 3));
  const startR = Math.round(Math.min(2500, 800 + tier * 60) / 50) * 50;
  const startP = Math.round(Math.min(1200, Math.floor(tier / 2) * 50) / 50) * 50;
  const farklePenalty = tier >= 20 ? 1500 : 1200;
  const ai = Number(Math.min(0.88, 0.72 + tier * 0.003).toFixed(2));
  // small deterministic spice: occasionally tighten/loosen turns slightly
  const turnJitter = ((rng() * 5) | 0) - 2;
  return {
    id: `farkle-${n}`,
    index: n,
    difficulty: 10,
    data: {
      num: n,
      name,
      target,
      startP,
      startR,
      maxTurns: Math.max(20, maxTurns + turnJitter),
      seed,
      farkleLimit: 3,
      farklePenalty,
      ai,
      endless: true,
    },
  };
}

export const FARKLE_CAMPAIGN: LevelCampaign<FarkleLevel> = {
  gameId: "farkle",
  levels: staticLevels("farkle", FARKLE_LEVELS, { difficulty: difficultyFor }),
  generate: generateEndlessLevel,
};

/** Level for gameplay: static 1-100, deterministic endless 101+. */
export function levelConfig(index: number): FarkleLevel {
  return getLevel(FARKLE_CAMPAIGN, index).data;
}
