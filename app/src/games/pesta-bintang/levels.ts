/*
 * Campaign data for pesta-bintang. Levels 1-100 are the handcrafted scenarios
 * from Gaming/pesta-bintang.js; 101+ is the legacy deterministic endless
 * generator (seeded mulberry32, never Math.random).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import {
  type MiniGameId,
  type PestaLevelData,
  MINIGAMES,
  mulberry32,
  randInt,
  shuffleWithRng,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Extracted verbatim from the LEVEL_NAMES table in Gaming/pesta-bintang.js. */
export const LEVEL_NAMES: readonly string[] = [
  "Pemanasan Pesta", "Langkah Pertama", "Dadu Hangat", "Koin Pertama", "Bintang Pemula",
  "Jalur Biru", "Kejar Koin", "Persimpangan", "Toko Bintang", "Mini Duel",
  "Ronde Ceria", "Lompatan Kecil", "Magnet Pagi", "Putar Balik", "Dua Bintang",
  "Pasar Koin", "Arah Cabang", "Pesta Sore", "Serangan Lucu", "Juara Meja",
  "Tiga Pemain", "Arena Baru", "Kejar Tim", "Putaran Cepat", "Bintang Ganda",
  "Jalur Pintas", "Tukar Nasib", "Pesta Ramai", "Koin Panas", "Target Naik",
  "Panggung Trio", "Rute Emas", "Dadu Nekat", "Magnet Kuat", "Bintang Ketiga",
  "Papan Sibuk", "Laga Kecil", "Malam Kuis", "Rebut Pusat", "Juara Putaran",
  "Empat Penantang", "Pesta Penuh", "Balap Bintang", "Koin Beruntun", "Jebakan Merah",
  "Lintas Cabang", "Serbu Toko", "Putaran Padat", "Duel Tim", "Bintang Keempat",
  "Arena Hangat", "Pacu Koin", "Raja Magnet", "Peta Ramai", "Taktik Tukar",
  "Sorak Pesta", "Garis Finish", "Target Tinggi", "Misi Bintang", "Panggung Besar",
  "Empat Juara", "Badai Koin", "Jalur Rahasia", "Dadu Ganda", "Rebut Mahkota",
  "Pesta Malam", "Koin Emas", "Bintang Kelima", "Perang Mini", "Putaran Panjang",
  "Arena Elite", "Toko Sibuk", "Lari Cepat", "Magnet Raja", "Cabang Sulit",
  "Pesta Sultan", "Target Sultan", "Koin Deras", "Bintang Keenam", "Duel Sengit",
  "Papan Panas", "Serangan Balik", "Empat Bintang", "Malam Final", "Taktik Puncak",
  "Pesta Legenda", "Koin Badai", "Bintang Tujuh", "Jalur Maut", "Raja Papan",
  "Arena Master", "Putaran Ekstra", "Magnet Akhir", "Dadu Puncak", "Bintang Delapan",
  "Grand Party", "Koin Langka", "Target Juara", "Serbu Akhir", "Bintang Sembilan",
  "Pesta Ultima", "Ujian Bintang", "Raja Koin", "Panggung Akhir", "Superstar Final",
];

const EARLY_POOL: readonly MiniGameId[] = [
  "coin-catch",
  "button-dash",
  "memory-match",
  "dodge-spikes",
  "bomb-pass",
];

const MID_POOL: readonly MiniGameId[] = [
  ...EARLY_POOL,
  "tug-rope",
  "boss-chase",
];

const LATE_POOL: readonly MiniGameId[] = [
  ...MID_POOL,
  "paint-zone",
  "relay-run",
];

const ALL_POOL: readonly MiniGameId[] = MINIGAMES.map((game) => game.id);

/** Handcrafted progression curve, ported 1:1 from makeLevelDef() in the legacy file. */
export function makeLevelDef(id: number): PestaLevelData {
  const name = LEVEL_NAMES[id - 1] ?? `Pesta ${id}`;
  let players: number;
  let turns: number;
  let targetStars: number;
  let targetCoins: number;
  let startCoins: number;
  let starPrice: number;
  let aiSkill: number;
  let bonusFirst: number;
  let bonusSecond: number;
  let minigamePool: readonly MiniGameId[];

  if (id <= 10) {
    players = 2; turns = 10; targetStars = 1; targetCoins = 0; startCoins = 10; starPrice = 20;
    aiSkill = 0.18 + id * 0.01; bonusFirst = 10; bonusSecond = 5;
    minigamePool = EARLY_POOL;
  } else if (id <= 20) {
    players = 2; turns = id <= 15 ? 10 : 12; targetStars = 2; targetCoins = 15; startCoins = 10; starPrice = 20;
    aiSkill = 0.28 + (id - 10) * 0.01; bonusFirst = 10; bonusSecond = 5;
    minigamePool = MID_POOL;
  } else if (id <= 35) {
    players = 3; turns = 15; targetStars = id <= 28 ? 2 : 3; targetCoins = 20; startCoins = 10; starPrice = 20;
    aiSkill = 0.36 + (id - 20) * 0.008; bonusFirst = 10; bonusSecond = 5;
    minigamePool = LATE_POOL;
  } else if (id <= 50) {
    players = id <= 42 ? 3 : 4; turns = 15; targetStars = 3; targetCoins = 25; startCoins = 10; starPrice = 20;
    aiSkill = 0.46 + (id - 35) * 0.008; bonusFirst = 10; bonusSecond = 5;
    minigamePool = ALL_POOL;
  } else if (id <= 70) {
    players = 4; turns = id <= 60 ? 15 : 18; targetStars = id <= 60 ? 3 : 4; targetCoins = 30; startCoins = 10; starPrice = 20;
    aiSkill = 0.56 + (id - 50) * 0.008; bonusFirst = 10; bonusSecond = 5;
    minigamePool = ALL_POOL;
  } else if (id <= 90) {
    players = 4; turns = 20; targetStars = id <= 80 ? 4 : 5; targetCoins = 35; startCoins = 8; starPrice = 20;
    aiSkill = 0.68 + (id - 70) * 0.008; bonusFirst = 10; bonusSecond = 5;
    minigamePool = ALL_POOL;
  } else {
    players = 4; turns = 20; targetStars = id <= 95 ? 5 : 6; targetCoins = 40; startCoins = 8; starPrice = 20;
    aiSkill = 0.82 + (id - 90) * 0.01; bonusFirst = 12; bonusSecond = 6;
    minigamePool = ALL_POOL;
  }

  // Small per-level curated variations (handicap/target/setup tweaks).
  const startStar = (id * 7 + 3) % 50;
  const cpuHandicapCoins = id <= 20 ? 0 : id <= 50 ? 2 : 4;
  const eventBoost = id >= 60;
  if (id % 10 === 0) targetCoins += 10;
  if (id % 25 === 0) {
    targetStars += 1;
    turns += 2;
  }

  return {
    name,
    turns,
    players,
    startCoins,
    starPrice,
    target: { stars: targetStars, coins: targetCoins, rank: 1 },
    ai: { skill: Math.min(0.95, Number(aiSkill.toFixed(2))), handicapCoins: cpuHandicapCoins },
    minigamePool: [...new Set(minigamePool)],
    bonusCoins: { first: bonusFirst, second: bonusSecond },
    board: { startStar },
    note: eventBoost ? "Higher economy pressure." : "",
  };
}

export function clampLevelNum(value: number): number {
  const parsed = Math.floor(Number(value) || 1);
  return Math.max(1, Math.min(9999, parsed));
}

/**
 * Endless scenario generator for 101+, ported 1:1 from generateLevel() in
 * Gaming/pesta-bintang.js (same seed and same RNG call order).
 */
export function generateLevel(levelNum: number): LevelEnvelope<PestaLevelData> {
  const n = clampLevelNum(Math.max(101, levelNum));
  const random = mulberry32((n * 2654435761 + 0x9e3779b9) >>> 0);
  const tier = n - CAMPAIGN_LEVELS;
  const players = 4;
  const turns = 20 + Math.min(10, Math.floor(tier / 10));
  const targetStars = 6 + Math.floor(tier / 8);
  const targetCoins = 40 + Math.floor(tier / 3) * 2;
  const startCoins = Math.max(5, 8 - Math.floor(tier / 20));
  const starPrice = 20;
  const aiSkill = Math.min(0.98, 0.9 + tier * 0.002);
  const poolSize = 6 + Math.floor(random() * 5);
  const pool = shuffleWithRng(ALL_POOL, random).slice(0, poolSize);
  // Keep at least one of each broad type available over time.
  if (!pool.includes("coin-catch")) pool[0] = "coin-catch";
  if (!pool.includes("button-dash")) {
    if (pool.length > 1) pool[1] = "button-dash";
    else pool.push("button-dash");
  }
  const startStar = randInt(random, 50);
  return {
    id: `pesta-bintang-${n}`,
    index: n,
    difficulty: 10,
    data: {
      name: `Endless Party ${tier}`,
      turns,
      players,
      startCoins,
      starPrice,
      target: { stars: targetStars, coins: targetCoins, rank: 1 },
      ai: { skill: Number(aiSkill.toFixed(2)), handicapCoins: 4 + Math.floor(tier / 15) },
      minigamePool: pool,
      bonusCoins: { first: 12, second: 6 },
      board: { startStar },
      note: "Endless generator scenario.",
      endless: true,
    },
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const pestaBintangCampaign: LevelCampaign<PestaLevelData> = {
  gameId: "pesta-bintang",
  levels: staticLevels(
    "pesta-bintang",
    Array.from({ length: CAMPAIGN_LEVELS }, (_, index) => makeLevelDef(index + 1)),
    { difficulty: difficultyFor },
  ),
  generate: generateLevel,
};

export function levelConfig(index: number): PestaLevelData {
  return getLevel(pestaBintangCampaign, index).data;
}
