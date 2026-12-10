/*
 * Campaign data for Coin Flip. Levels 1-100 are the handcrafted scenarios from
 * Gaming/coin-flip.js (exactly 100 legacy entries, kept in order); 101+ is the
 * legacy endless generator driven by the seeded mulberry32 RNG.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type CoinLevel, makeRng } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/coin-flip.js (100 handcrafted scenarios). */
const LEGACY_LEVELS: readonly CoinLevel[] = [
  { id: 1, modalAwal: 0, target: 2, batasRonde: 6, seed: 1037, scriptEvent: null },
  { id: 2, modalAwal: 0, target: 3, batasRonde: 7, seed: 1074, scriptEvent: null },
  { id: 3, modalAwal: 0, target: 3, batasRonde: 6, seed: 1111, scriptEvent: null },
  { id: 4, modalAwal: 0, target: 3, batasRonde: 6, seed: 1148, scriptEvent: null },
  { id: 5, modalAwal: 0, target: 4, batasRonde: 8, seed: 1185, scriptEvent: null },
  { id: 6, modalAwal: 0, target: 4, batasRonde: 7, seed: 1222, scriptEvent: null },
  { id: 7, modalAwal: 0, target: 4, batasRonde: 7, seed: 1259, scriptEvent: null },
  { id: 8, modalAwal: 0, target: 5, batasRonde: 9, seed: 1296, scriptEvent: null },
  { id: 9, modalAwal: 0, target: 5, batasRonde: 8, seed: 1333, scriptEvent: null },
  { id: 10, modalAwal: 0, target: 5, batasRonde: 8, seed: 1370, scriptEvent: null },
  { id: 11, modalAwal: 0, target: 4, batasRonde: 8, seed: 1407, scriptEvent: null },
  { id: 12, modalAwal: 0, target: 4, batasRonde: 8, seed: 1444, scriptEvent: null },
  { id: 13, modalAwal: 0, target: 4, batasRonde: 8, seed: 1481, scriptEvent: null },
  { id: 14, modalAwal: 0, target: 4, batasRonde: 8, seed: 1518, scriptEvent: null },
  { id: 15, modalAwal: 0, target: 4, batasRonde: 8, seed: 1555, scriptEvent: null },
  { id: 16, modalAwal: 0, target: 5, batasRonde: 9, seed: 1592, scriptEvent: null },
  { id: 17, modalAwal: 0, target: 5, batasRonde: 9, seed: 1629, scriptEvent: null },
  { id: 18, modalAwal: 0, target: 5, batasRonde: 9, seed: 1666, scriptEvent: null },
  { id: 19, modalAwal: 0, target: 5, batasRonde: 8, seed: 1703, scriptEvent: null },
  { id: 20, modalAwal: 1, target: 6, batasRonde: 9, seed: 1740, scriptEvent: "bonus-flip" },
  { id: 21, modalAwal: 0, target: 6, batasRonde: 9, seed: 1777, scriptEvent: null },
  { id: 22, modalAwal: 0, target: 6, batasRonde: 9, seed: 1814, scriptEvent: null },
  { id: 23, modalAwal: 0, target: 6, batasRonde: 9, seed: 1851, scriptEvent: null },
  { id: 24, modalAwal: 0, target: 6, batasRonde: 9, seed: 1888, scriptEvent: null },
  { id: 25, modalAwal: 0, target: 6, batasRonde: 9, seed: 1925, scriptEvent: null },
  { id: 26, modalAwal: 0, target: 6, batasRonde: 10, seed: 1962, scriptEvent: null },
  { id: 27, modalAwal: 0, target: 6, batasRonde: 10, seed: 1999, scriptEvent: null },
  { id: 28, modalAwal: 0, target: 6, batasRonde: 10, seed: 2036, scriptEvent: null },
  { id: 29, modalAwal: 0, target: 6, batasRonde: 10, seed: 2073, scriptEvent: null },
  { id: 30, modalAwal: 0, target: 7, batasRonde: 10, seed: 2110, scriptEvent: null },
  { id: 31, modalAwal: 0, target: 6, batasRonde: 10, seed: 2147, scriptEvent: null },
  { id: 32, modalAwal: 0, target: 6, batasRonde: 10, seed: 2184, scriptEvent: null },
  { id: 33, modalAwal: 0, target: 7, batasRonde: 11, seed: 2221, scriptEvent: null },
  { id: 34, modalAwal: 0, target: 7, batasRonde: 11, seed: 2258, scriptEvent: null },
  { id: 35, modalAwal: 0, target: 7, batasRonde: 11, seed: 2295, scriptEvent: null },
  { id: 36, modalAwal: 0, target: 7, batasRonde: 10, seed: 2332, scriptEvent: null },
  { id: 37, modalAwal: 0, target: 7, batasRonde: 10, seed: 2369, scriptEvent: null },
  { id: 38, modalAwal: 0, target: 7, batasRonde: 10, seed: 2406, scriptEvent: null },
  { id: 39, modalAwal: 0, target: 7, batasRonde: 10, seed: 2443, scriptEvent: null },
  { id: 40, modalAwal: 1, target: 7, batasRonde: 10, seed: 2480, scriptEvent: "bonus-flip" },
  { id: 41, modalAwal: 0, target: 8, batasRonde: 11, seed: 2517, scriptEvent: null },
  { id: 42, modalAwal: 0, target: 8, batasRonde: 11, seed: 2554, scriptEvent: null },
  { id: 43, modalAwal: 0, target: 8, batasRonde: 11, seed: 2591, scriptEvent: null },
  { id: 44, modalAwal: 0, target: 8, batasRonde: 11, seed: 2628, scriptEvent: null },
  { id: 45, modalAwal: 0, target: 8, batasRonde: 11, seed: 2665, scriptEvent: null },
  { id: 46, modalAwal: 0, target: 7, batasRonde: 10, seed: 2702, scriptEvent: null },
  { id: 47, modalAwal: 0, target: 7, batasRonde: 10, seed: 2739, scriptEvent: null },
  { id: 48, modalAwal: 0, target: 7, batasRonde: 10, seed: 2776, scriptEvent: null },
  { id: 49, modalAwal: 0, target: 7, batasRonde: 10, seed: 2813, scriptEvent: null },
  { id: 50, modalAwal: 0, target: 8, batasRonde: 11, seed: 2850, scriptEvent: null },
  { id: 51, modalAwal: 0, target: 7, batasRonde: 10, seed: 2887, scriptEvent: null },
  { id: 52, modalAwal: 0, target: 7, batasRonde: 10, seed: 2924, scriptEvent: null },
  { id: 53, modalAwal: 0, target: 8, batasRonde: 11, seed: 2961, scriptEvent: null },
  { id: 54, modalAwal: 0, target: 8, batasRonde: 11, seed: 2998, scriptEvent: null },
  { id: 55, modalAwal: 0, target: 8, batasRonde: 11, seed: 3035, scriptEvent: null },
  { id: 56, modalAwal: 0, target: 8, batasRonde: 10, seed: 3072, scriptEvent: null },
  { id: 57, modalAwal: 0, target: 8, batasRonde: 10, seed: 3109, scriptEvent: null },
  { id: 58, modalAwal: 0, target: 8, batasRonde: 10, seed: 3146, scriptEvent: null },
  { id: 59, modalAwal: 0, target: 8, batasRonde: 10, seed: 3183, scriptEvent: null },
  { id: 60, modalAwal: 1, target: 8, batasRonde: 10, seed: 3220, scriptEvent: "bonus-flip" },
  { id: 61, modalAwal: 0, target: 9, batasRonde: 11, seed: 3257, scriptEvent: null },
  { id: 62, modalAwal: 0, target: 9, batasRonde: 11, seed: 3294, scriptEvent: null },
  { id: 63, modalAwal: 0, target: 9, batasRonde: 11, seed: 3331, scriptEvent: null },
  { id: 64, modalAwal: 0, target: 9, batasRonde: 11, seed: 3368, scriptEvent: null },
  { id: 65, modalAwal: 0, target: 9, batasRonde: 11, seed: 3405, scriptEvent: null },
  { id: 66, modalAwal: 0, target: 8, batasRonde: 11, seed: 3442, scriptEvent: null },
  { id: 67, modalAwal: 0, target: 8, batasRonde: 11, seed: 3479, scriptEvent: null },
  { id: 68, modalAwal: 0, target: 8, batasRonde: 11, seed: 3516, scriptEvent: null },
  { id: 69, modalAwal: 0, target: 8, batasRonde: 11, seed: 3553, scriptEvent: null },
  { id: 70, modalAwal: 0, target: 9, batasRonde: 12, seed: 3590, scriptEvent: null },
  { id: 71, modalAwal: 0, target: 8, batasRonde: 11, seed: 3627, scriptEvent: null },
  { id: 72, modalAwal: 0, target: 8, batasRonde: 11, seed: 3664, scriptEvent: null },
  { id: 73, modalAwal: 0, target: 8, batasRonde: 11, seed: 3701, scriptEvent: null },
  { id: 74, modalAwal: 0, target: 8, batasRonde: 11, seed: 3738, scriptEvent: null },
  { id: 75, modalAwal: 0, target: 9, batasRonde: 12, seed: 3775, scriptEvent: null },
  { id: 76, modalAwal: 0, target: 9, batasRonde: 11, seed: 3812, scriptEvent: null },
  { id: 77, modalAwal: 0, target: 9, batasRonde: 11, seed: 3849, scriptEvent: null },
  { id: 78, modalAwal: 0, target: 9, batasRonde: 11, seed: 3886, scriptEvent: null },
  { id: 79, modalAwal: 0, target: 9, batasRonde: 11, seed: 3923, scriptEvent: null },
  { id: 80, modalAwal: 1, target: 9, batasRonde: 11, seed: 3960, scriptEvent: "bonus-flip" },
  { id: 81, modalAwal: 0, target: 9, batasRonde: 11, seed: 3997, scriptEvent: null },
  { id: 82, modalAwal: 0, target: 9, batasRonde: 11, seed: 4034, scriptEvent: null },
  { id: 83, modalAwal: 0, target: 9, batasRonde: 11, seed: 4071, scriptEvent: null },
  { id: 84, modalAwal: 0, target: 9, batasRonde: 11, seed: 4108, scriptEvent: null },
  { id: 85, modalAwal: 0, target: 9, batasRonde: 11, seed: 4145, scriptEvent: null },
  { id: 86, modalAwal: 0, target: 9, batasRonde: 11, seed: 4182, scriptEvent: null },
  { id: 87, modalAwal: 0, target: 9, batasRonde: 11, seed: 4219, scriptEvent: null },
  { id: 88, modalAwal: 0, target: 9, batasRonde: 11, seed: 4256, scriptEvent: null },
  { id: 89, modalAwal: 0, target: 9, batasRonde: 11, seed: 4293, scriptEvent: null },
  { id: 90, modalAwal: 0, target: 10, batasRonde: 13, seed: 4330, scriptEvent: null },
  { id: 91, modalAwal: 0, target: 9, batasRonde: 11, seed: 4367, scriptEvent: null },
  { id: 92, modalAwal: 0, target: 9, batasRonde: 11, seed: 4404, scriptEvent: null },
  { id: 93, modalAwal: 0, target: 9, batasRonde: 11, seed: 4441, scriptEvent: null },
  { id: 94, modalAwal: 0, target: 10, batasRonde: 12, seed: 4478, scriptEvent: null },
  { id: 95, modalAwal: 0, target: 10, batasRonde: 12, seed: 4515, scriptEvent: null },
  { id: 96, modalAwal: 0, target: 10, batasRonde: 11, seed: 4552, scriptEvent: null },
  { id: 97, modalAwal: 0, target: 10, batasRonde: 11, seed: 4589, scriptEvent: null },
  { id: 98, modalAwal: 0, target: 10, batasRonde: 11, seed: 4626, scriptEvent: null },
  { id: 99, modalAwal: 0, target: 10, batasRonde: 12, seed: 4663, scriptEvent: null },
  { id: 100, modalAwal: 1, target: 10, batasRonde: 12, seed: 4700, scriptEvent: "bonus-flip" },
];

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, 1 + Math.floor((index - 1) / 10)));
}

/** Legacy endless generator for 101+, ported 1:1 with the seeded mulberry32 RNG. */
export function generateEndlessLevel(levelNum: number): CoinLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
  const tier = n - CAMPAIGN_LEVELS;
  const rng = makeRng(n * 2654435761 ^ 0x9e3779b9);
  const target = Math.min(14, 10 + Math.floor(tier / 12) + (rng() < 0.35 ? 1 : 0));
  // Budget stays fair: at least target + 1, tightening slowly but never impossible.
  const slack = Math.max(1, 4 - Math.floor(tier / 18) + (rng() < 0.5 ? 1 : 0));
  const batasRonde = Math.min(20, target + slack);
  const modalAwal = n % 20 === 0 ? 1 : 0;
  const scriptEvent: CoinLevel["scriptEvent"] = modalAwal ? "bonus-flip" : null;
  const seed = (n * 1103515245 + 12345) >>> 0;
  return { id: n, modalAwal, target, batasRonde, seed, scriptEvent };
}

export const coinFlipCampaign: LevelCampaign<CoinLevel> = {
  gameId: "coin-flip",
  levels: staticLevels("coin-flip", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `coin-flip-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): CoinLevel {
  return getLevel(coinFlipCampaign, index).data;
}
