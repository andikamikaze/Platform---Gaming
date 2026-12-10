/*
 * Slot Machine campaign data. Levels 1-100 are the handcrafted casino
 * scenarios from Gaming/slot-machine.js (the legacy LEVELS table, extracted
 * verbatim); 101+ is the legacy endless generator made deterministic per
 * index with the seeded mulberry32 RNG.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import { mulberry32, simClearRate, type SlotLevel, type SlotLevelData } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/** Presentation themes from the legacy game (plain data, no Phaser). */
export interface SlotTheme {
  name: string;
  pack: "classic" | "geo";
  bg: string;
  panel: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  soft: string;
  reel: string;
  gold: string;
}

export const THEMES = [
  {
    name: "Porcelain",
    pack: "classic",
    bg: "#f7f7f8",
    panel: "#ffffff",
    ink: "#1f2937",
    muted: "#6b7280",
    line: "#e5e7eb",
    accent: "#4f46e5",
    soft: "#eef2ff",
    reel: "#f3f4f6",
    gold: "#b45309",
  },
  {
    name: "Graphite",
    pack: "geo",
    bg: "#13151a",
    panel: "#1c1f26",
    ink: "#e5e7eb",
    muted: "#9aa1ad",
    line: "#2b303b",
    accent: "#8b5cf6",
    soft: "#27233c",
    reel: "#0e1015",
    gold: "#fbbf24",
  },
  {
    name: "Pasir",
    pack: "classic",
    bg: "#faf6f0",
    panel: "#fffdf8",
    ink: "#292524",
    muted: "#78716c",
    line: "#e7e2da",
    accent: "#ea580c",
    soft: "#ffedd5",
    reel: "#f5f1ea",
    gold: "#b45309",
  },
  {
    name: "Mint",
    pack: "geo",
    bg: "#f2faf6",
    panel: "#ffffff",
    ink: "#1f2937",
    muted: "#6b7280",
    line: "#dbe5df",
    accent: "#059669",
    soft: "#d1fae5",
    reel: "#eefaf3",
    gold: "#ca8a04",
  },
] as const satisfies readonly SlotTheme[];

export const MARQUEES = [
  "Lucky Sevens",
  "Neon Fortune",
  "Bintang Emas",
  "Ceri Merah",
  "Triple Bell",
  "Permata Biru",
  "Aurora Spins",
  "Mesin Hoki",
] as const;

/*
 * The 100 legacy scenarios in their original order. Shape per entry:
 * { start, target, spins, seed, themeIndex, marquee, rate }
 */
export const SLOT_LEVELS: readonly SlotLevelData[] = [
  { start: 120, target: 150, spins: 18, seed: 11001, themeIndex: 0, marquee: "Lucky Sevens", rate: 82 },
  { start: 120, target: 155, spins: 18, seed: 11002, themeIndex: 2, marquee: "Ceri Merah", rate: 78 },
  { start: 110, target: 150, spins: 17, seed: 11003, themeIndex: 3, marquee: "Permata Biru", rate: 74 },
  { start: 120, target: 160, spins: 17, seed: 11004, themeIndex: 0, marquee: "Neon Fortune", rate: 72 },
  { start: 110, target: 155, spins: 16, seed: 11005, themeIndex: 1, marquee: "Bintang Emas", rate: 70 },
  { start: 120, target: 165, spins: 16, seed: 11006, themeIndex: 2, marquee: "Aurora Spins", rate: 68 },
  { start: 110, target: 160, spins: 16, seed: 11007, themeIndex: 3, marquee: "Triple Bell", rate: 66 },
  { start: 100, target: 150, spins: 16, seed: 11008, themeIndex: 0, marquee: "Mesin Hoki", rate: 65 },
  { start: 120, target: 170, spins: 16, seed: 11009, themeIndex: 1, marquee: "Lucky Sevens", rate: 64 },
  { start: 110, target: 165, spins: 15, seed: 11010, themeIndex: 2, marquee: "Neon Fortune", rate: 62 },
  { start: 110, target: 165, spins: 15, seed: 12011, themeIndex: 3, marquee: "Ceri Merah", rate: 60 },
  { start: 100, target: 155, spins: 15, seed: 12012, themeIndex: 0, marquee: "Permata Biru", rate: 60 },
  { start: 120, target: 175, spins: 15, seed: 12013, themeIndex: 1, marquee: "Bintang Emas", rate: 58 },
  { start: 110, target: 170, spins: 15, seed: 12014, themeIndex: 2, marquee: "Aurora Spins", rate: 57 },
  { start: 100, target: 160, spins: 14, seed: 12015, themeIndex: 3, marquee: "Triple Bell", rate: 56 },
  { start: 120, target: 180, spins: 15, seed: 12016, themeIndex: 0, marquee: "Mesin Hoki", rate: 55 },
  { start: 110, target: 175, spins: 14, seed: 12017, themeIndex: 1, marquee: "Lucky Sevens", rate: 54 },
  { start: 100, target: 165, spins: 14, seed: 12018, themeIndex: 2, marquee: "Neon Fortune", rate: 53 },
  { start: 120, target: 185, spins: 14, seed: 12019, themeIndex: 3, marquee: "Ceri Merah", rate: 52 },
  { start: 110, target: 180, spins: 14, seed: 12020, themeIndex: 0, marquee: "Permata Biru", rate: 51 },
  { start: 100, target: 170, spins: 14, seed: 13021, themeIndex: 1, marquee: "Bintang Emas", rate: 50 },
  { start: 110, target: 180, spins: 14, seed: 13022, themeIndex: 2, marquee: "Aurora Spins", rate: 50 },
  { start: 100, target: 175, spins: 13, seed: 13023, themeIndex: 3, marquee: "Triple Bell", rate: 48 },
  { start: 120, target: 195, spins: 14, seed: 13024, themeIndex: 0, marquee: "Mesin Hoki", rate: 48 },
  { start: 110, target: 185, spins: 13, seed: 13025, themeIndex: 1, marquee: "Lucky Sevens", rate: 47 },
  { start: 100, target: 175, spins: 13, seed: 13026, themeIndex: 2, marquee: "Neon Fortune", rate: 46 },
  { start: 110, target: 190, spins: 13, seed: 13027, themeIndex: 3, marquee: "Ceri Merah", rate: 45 },
  { start: 100, target: 180, spins: 13, seed: 13028, themeIndex: 0, marquee: "Permata Biru", rate: 44 },
  { start: 120, target: 200, spins: 14, seed: 13029, themeIndex: 1, marquee: "Bintang Emas", rate: 44 },
  { start: 110, target: 190, spins: 13, seed: 13030, themeIndex: 2, marquee: "Aurora Spins", rate: 43 },
  { start: 100, target: 185, spins: 13, seed: 14031, themeIndex: 3, marquee: "Triple Bell", rate: 42 },
  { start: 110, target: 195, spins: 13, seed: 14032, themeIndex: 0, marquee: "Mesin Hoki", rate: 42 },
  { start: 100, target: 185, spins: 12, seed: 14033, themeIndex: 1, marquee: "Lucky Sevens", rate: 41 },
  { start: 120, target: 210, spins: 13, seed: 14034, themeIndex: 2, marquee: "Neon Fortune", rate: 40 },
  { start: 110, target: 200, spins: 13, seed: 14035, themeIndex: 3, marquee: "Ceri Merah", rate: 40 },
  { start: 100, target: 190, spins: 12, seed: 14036, themeIndex: 0, marquee: "Permata Biru", rate: 39 },
  { start: 110, target: 200, spins: 12, seed: 14037, themeIndex: 1, marquee: "Bintang Emas", rate: 38 },
  { start: 100, target: 190, spins: 12, seed: 14038, themeIndex: 2, marquee: "Aurora Spins", rate: 38 },
  { start: 120, target: 215, spins: 13, seed: 14039, themeIndex: 3, marquee: "Triple Bell", rate: 37 },
  { start: 110, target: 205, spins: 12, seed: 14040, themeIndex: 0, marquee: "Mesin Hoki", rate: 37 },
  { start: 100, target: 195, spins: 12, seed: 15041, themeIndex: 1, marquee: "Lucky Sevens", rate: 36 },
  { start: 110, target: 205, spins: 12, seed: 15042, themeIndex: 2, marquee: "Neon Fortune", rate: 36 },
  { start: 100, target: 200, spins: 12, seed: 15043, themeIndex: 3, marquee: "Ceri Merah", rate: 35 },
  { start: 90, target: 185, spins: 12, seed: 15044, themeIndex: 0, marquee: "Permata Biru", rate: 35 },
  { start: 110, target: 210, spins: 12, seed: 15045, themeIndex: 1, marquee: "Bintang Emas", rate: 34 },
  { start: 100, target: 200, spins: 12, seed: 15046, themeIndex: 2, marquee: "Aurora Spins", rate: 34 },
  { start: 100, target: 205, spins: 12, seed: 15047, themeIndex: 3, marquee: "Triple Bell", rate: 33 },
  { start: 90, target: 190, spins: 12, seed: 15048, themeIndex: 0, marquee: "Mesin Hoki", rate: 33 },
  { start: 110, target: 215, spins: 12, seed: 15049, themeIndex: 1, marquee: "Lucky Sevens", rate: 32 },
  { start: 100, target: 205, spins: 11, seed: 15050, themeIndex: 2, marquee: "Neon Fortune", rate: 32 },
  { start: 100, target: 210, spins: 12, seed: 16051, themeIndex: 3, marquee: "Ceri Merah", rate: 31 },
  { start: 90, target: 195, spins: 12, seed: 16052, themeIndex: 0, marquee: "Permata Biru", rate: 31 },
  { start: 110, target: 220, spins: 12, seed: 16053, themeIndex: 1, marquee: "Bintang Emas", rate: 30 },
  { start: 100, target: 210, spins: 11, seed: 16054, themeIndex: 2, marquee: "Aurora Spins", rate: 30 },
  { start: 90, target: 200, spins: 12, seed: 16055, themeIndex: 3, marquee: "Triple Bell", rate: 30 },
  { start: 100, target: 215, spins: 11, seed: 16056, themeIndex: 0, marquee: "Mesin Hoki", rate: 29 },
  { start: 90, target: 200, spins: 11, seed: 16057, themeIndex: 1, marquee: "Lucky Sevens", rate: 29 },
  { start: 110, target: 225, spins: 12, seed: 16058, themeIndex: 2, marquee: "Neon Fortune", rate: 28 },
  { start: 100, target: 215, spins: 11, seed: 16059, themeIndex: 3, marquee: "Ceri Merah", rate: 28 },
  { start: 90, target: 205, spins: 11, seed: 16060, themeIndex: 0, marquee: "Permata Biru", rate: 28 },
  { start: 100, target: 220, spins: 11, seed: 17061, themeIndex: 1, marquee: "Bintang Emas", rate: 27 },
  { start: 90, target: 205, spins: 11, seed: 17062, themeIndex: 2, marquee: "Aurora Spins", rate: 27 },
  { start: 100, target: 220, spins: 11, seed: 17063, themeIndex: 3, marquee: "Triple Bell", rate: 26 },
  { start: 90, target: 210, spins: 11, seed: 17064, themeIndex: 0, marquee: "Mesin Hoki", rate: 26 },
  { start: 110, target: 235, spins: 12, seed: 17065, themeIndex: 1, marquee: "Lucky Sevens", rate: 26 },
  { start: 100, target: 225, spins: 11, seed: 17066, themeIndex: 2, marquee: "Neon Fortune", rate: 25 },
  { start: 90, target: 210, spins: 11, seed: 17067, themeIndex: 3, marquee: "Ceri Merah", rate: 25 },
  { start: 100, target: 225, spins: 11, seed: 17068, themeIndex: 0, marquee: "Permata Biru", rate: 24 },
  { start: 90, target: 215, spins: 11, seed: 17069, themeIndex: 1, marquee: "Bintang Emas", rate: 24 },
  { start: 100, target: 230, spins: 11, seed: 17070, themeIndex: 2, marquee: "Aurora Spins", rate: 24 },
  { start: 90, target: 215, spins: 10, seed: 18071, themeIndex: 3, marquee: "Triple Bell", rate: 23 },
  { start: 100, target: 230, spins: 11, seed: 18072, themeIndex: 0, marquee: "Mesin Hoki", rate: 23 },
  { start: 90, target: 220, spins: 10, seed: 18073, themeIndex: 1, marquee: "Lucky Sevens", rate: 23 },
  { start: 100, target: 235, spins: 11, seed: 18074, themeIndex: 2, marquee: "Neon Fortune", rate: 22 },
  { start: 90, target: 220, spins: 10, seed: 18075, themeIndex: 3, marquee: "Ceri Merah", rate: 22 },
  { start: 100, target: 235, spins: 10, seed: 18076, themeIndex: 0, marquee: "Permata Biru", rate: 22 },
  { start: 90, target: 225, spins: 10, seed: 18077, themeIndex: 1, marquee: "Bintang Emas", rate: 21 },
  { start: 100, target: 240, spins: 11, seed: 18078, themeIndex: 2, marquee: "Aurora Spins", rate: 21 },
  { start: 90, target: 225, spins: 10, seed: 18079, themeIndex: 3, marquee: "Triple Bell", rate: 21 },
  { start: 100, target: 240, spins: 10, seed: 18080, themeIndex: 0, marquee: "Mesin Hoki", rate: 20 },
  { start: 90, target: 230, spins: 10, seed: 19081, themeIndex: 1, marquee: "Lucky Sevens", rate: 20 },
  { start: 100, target: 245, spins: 10, seed: 19082, themeIndex: 2, marquee: "Neon Fortune", rate: 20 },
  { start: 90, target: 230, spins: 10, seed: 19083, themeIndex: 3, marquee: "Ceri Merah", rate: 20 },
  { start: 100, target: 245, spins: 10, seed: 19084, themeIndex: 0, marquee: "Permata Biru", rate: 19 },
  { start: 90, target: 235, spins: 10, seed: 19085, themeIndex: 1, marquee: "Bintang Emas", rate: 19 },
  { start: 100, target: 250, spins: 10, seed: 19086, themeIndex: 2, marquee: "Aurora Spins", rate: 19 },
  { start: 90, target: 235, spins: 10, seed: 19087, themeIndex: 3, marquee: "Triple Bell", rate: 19 },
  { start: 100, target: 250, spins: 10, seed: 19088, themeIndex: 0, marquee: "Mesin Hoki", rate: 18 },
  { start: 90, target: 240, spins: 10, seed: 19089, themeIndex: 1, marquee: "Lucky Sevens", rate: 18 },
  { start: 100, target: 255, spins: 10, seed: 19090, themeIndex: 2, marquee: "Neon Fortune", rate: 18 },
  { start: 90, target: 240, spins: 10, seed: 20091, themeIndex: 3, marquee: "Ceri Merah", rate: 18 },
  { start: 100, target: 255, spins: 10, seed: 20092, themeIndex: 0, marquee: "Permata Biru", rate: 18 },
  { start: 90, target: 245, spins: 10, seed: 20093, themeIndex: 1, marquee: "Bintang Emas", rate: 18 },
  { start: 100, target: 260, spins: 10, seed: 20094, themeIndex: 2, marquee: "Aurora Spins", rate: 18 },
  { start: 90, target: 245, spins: 10, seed: 20095, themeIndex: 3, marquee: "Triple Bell", rate: 18 },
  { start: 100, target: 260, spins: 10, seed: 20096, themeIndex: 0, marquee: "Mesin Hoki", rate: 18 },
  { start: 90, target: 250, spins: 10, seed: 20097, themeIndex: 1, marquee: "Lucky Sevens", rate: 18 },
  { start: 100, target: 265, spins: 10, seed: 20098, themeIndex: 2, marquee: "Neon Fortune", rate: 18 },
  { start: 90, target: 250, spins: 10, seed: 20099, themeIndex: 3, marquee: "Ceri Merah", rate: 18 },
  { start: 80, target: 260, spins: 10, seed: 20100, themeIndex: 1, marquee: "Bintang Emas", rate: 18 },
];

/** Rough 1-10 curve: the legacy game was authored in ten tiers of ten. */
export function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, Math.ceil(index / 10)));
}

/** Deterministic seed for generated levels (never Math.random). */
export function seedForIndex(index: number): number {
  return (Math.imul(index >>> 0, 0x9e3779b1) ^ 0x5f3759df) >>> 0;
}

/** Legacy `makeEndlessLevel`, driven by a deterministic seed. */
export function makeEndlessLevel(num: number, seed: number): SlotLevelData {
  const rng = mulberry32(seed >>> 0);
  const start = 90 + 10 * Math.floor(rng() * 4);
  let spins = 10 + Math.floor(rng() * 7);
  let target = start + 50 + 10 * Math.floor(rng() * 6) + Math.min(40, (num - 1) * 5);
  let rate = 0;
  for (let attempt = 0; attempt < 24; attempt += 1) {
    rate = simClearRate(
      start,
      target,
      spins,
      220,
      mulberry32((seed ^ Math.imul(attempt + 1, 0x9e3779b9)) >>> 0),
    );
    if (rate >= 0.18 && rate <= 0.8) break;
    if (rate < 0.18) {
      target -= 10;
      if (target <= start + 20) {
        spins += 2;
        target = start + 30;
      }
    } else {
      target += 10;
    }
  }
  return {
    start,
    target,
    spins,
    seed: seed >>> 0,
    rate: Math.round(rate * 100),
    themeIndex: Math.floor(rng() * THEMES.length),
    marquee: MARQUEES[Math.floor(rng() * MARQUEES.length)] ?? MARQUEES[0],
  };
}

const endlessCache = new Map<number, LevelEnvelope<SlotLevelData>>();

/** Deterministic endless level for 101+ (same index always gives the same data). */
export function generateEndlessLevel(index: number): LevelEnvelope<SlotLevelData> {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.trunc(index) || 0);
  const cached = endlessCache.get(n);
  if (cached) return { ...cached, data: { ...cached.data } };
  const envelope: LevelEnvelope<SlotLevelData> = {
    id: `slot-machine-${n}`,
    index: n,
    difficulty: 10,
    data: makeEndlessLevel(n, seedForIndex(n)),
  };
  endlessCache.set(n, envelope);
  return { ...envelope, data: { ...envelope.data } };
}

export const slotMachineCampaign: LevelCampaign<SlotLevelData> = {
  gameId: "slot-machine",
  levels: staticLevels("slot-machine", SLOT_LEVELS, { difficulty: difficultyFor }),
  generate: generateEndlessLevel,
};

/** Level for gameplay: static 1-100, deterministic endless 101+. */
export function levelConfig(index: number): SlotLevel {
  const safe = Math.max(1, Math.floor(index) || 1);
  const envelope = getLevel(slotMachineCampaign, safe);
  return { num: safe, ...envelope.data, endless: safe > CAMPAIGN_LEVELS };
}

export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `${index}/${CAMPAIGN_LEVELS}` : `E${index - CAMPAIGN_LEVELS}`;
}
