/*
 * Campaign data for mini-battle-royale. Levels 1-100 are the handcrafted
 * match scenarios ported verbatim from Gaming/mini-battle-royale.js; 101+ is
 * the legacy deterministic endless generator seeded by level number.
 *
 * Each level tunes one full battle-royale match: the mission targets (rank,
 * eliminations, survival time) plus bot skill/damage/HP, loot density and the
 * starting zone size.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type CampaignLevel, levelSeed, mulberry32 } from "./logic";

export const CAMPAIGN_TOTAL = 100;
export const CAMPAIGN_MAX = 9999;

interface LegacyLevel {
  id: number;
  name: string;
  place: number;
  kills: number;
  survive: number;
  skill: number;
  dmg: number;
  hp: number;
  loot: number;
  zone: number;
}

/* Ported verbatim from Gaming/mini-battle-royale.js (100 match scenarios). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "Drop Pertama", place: 10, kills: 0, survive: 8, skill: 0.50, dmg: 0.55, hp: 0.92, loot: 1.15, zone: 1.20 },
  { id: 2, name: "Jalan Kota", place: 10, kills: 0, survive: 10, skill: 0.52, dmg: 0.56, hp: 0.92, loot: 1.14, zone: 1.19 },
  { id: 3, name: "Kontak Ringan", place: 9, kills: 0, survive: 12, skill: 0.54, dmg: 0.57, hp: 0.93, loot: 1.13, zone: 1.18 },
  { id: 4, name: "Loot Cepat", place: 9, kills: 0, survive: 14, skill: 0.56, dmg: 0.58, hp: 0.93, loot: 1.22, zone: 1.17 },
  { id: 5, name: "Peringkat Delapan", place: 8, kills: 1, survive: 16, skill: 0.58, dmg: 0.59, hp: 0.94, loot: 1.12, zone: 1.16 },
  { id: 6, name: "Zona Pertama", place: 8, kills: 1, survive: 18, skill: 0.60, dmg: 0.60, hp: 0.94, loot: 1.11, zone: 1.15 },
  { id: 7, name: "Crate Hunter", place: 8, kills: 1, survive: 20, skill: 0.61, dmg: 0.61, hp: 0.95, loot: 1.24, zone: 1.14 },
  { id: 8, name: "Senjata Baru", place: 7, kills: 1, survive: 22, skill: 0.62, dmg: 0.62, hp: 0.95, loot: 1.16, zone: 1.13 },
  { id: 9, name: "Tekanan Halus", place: 7, kills: 1, survive: 24, skill: 0.63, dmg: 0.63, hp: 0.96, loot: 1.10, zone: 1.12 },
  { id: 10, name: "Lulus Drop", place: 7, kills: 2, survive: 26, skill: 0.64, dmg: 0.64, hp: 0.96, loot: 1.10, zone: 1.12 },
  { id: 11, name: "Kotak Plaza", place: 6, kills: 2, survive: 28, skill: 0.65, dmg: 0.65, hp: 0.97, loot: 1.12, zone: 1.10 },
  { id: 12, name: "Parkiran Panas", place: 6, kills: 2, survive: 30, skill: 0.66, dmg: 0.66, hp: 0.97, loot: 1.10, zone: 1.09 },
  { id: 13, name: "Tech Grid", place: 6, kills: 2, survive: 32, skill: 0.67, dmg: 0.67, hp: 0.98, loot: 1.08, zone: 1.08 },
  { id: 14, name: "Taman Sempit", place: 5, kills: 2, survive: 34, skill: 0.68, dmg: 0.68, hp: 0.98, loot: 1.06, zone: 1.07 },
  { id: 15, name: "Rooftop Run", place: 5, kills: 2, survive: 36, skill: 0.69, dmg: 0.69, hp: 0.99, loot: 1.08, zone: 1.06 },
  { id: 16, name: "Dual Claw", place: 5, kills: 2, survive: 38, skill: 0.70, dmg: 0.70, hp: 0.99, loot: 1.05, zone: 1.05 },
  { id: 17, name: "Burst Fire", place: 5, kills: 2, survive: 40, skill: 0.71, dmg: 0.70, hp: 1.00, loot: 1.05, zone: 1.04 },
  { id: 18, name: "Zona Sempit", place: 4, kills: 2, survive: 42, skill: 0.72, dmg: 0.71, hp: 1.00, loot: 1.04, zone: 1.02 },
  { id: 19, name: "Kunci Emas", place: 4, kills: 2, survive: 44, skill: 0.73, dmg: 0.72, hp: 1.01, loot: 1.16, zone: 1.02 },
  { id: 20, name: "Ujian Kontak", place: 4, kills: 3, survive: 46, skill: 0.74, dmg: 0.73, hp: 1.01, loot: 1.02, zone: 1.00 },
  { id: 21, name: "Ronde Panas", place: 4, kills: 3, survive: 48, skill: 0.75, dmg: 0.74, hp: 1.02, loot: 1.04, zone: 1.00 },
  { id: 22, name: "Zona Ganda", place: 4, kills: 3, survive: 50, skill: 0.76, dmg: 0.75, hp: 1.02, loot: 1.03, zone: 0.99 },
  { id: 23, name: "Loot Marathon", place: 4, kills: 3, survive: 52, skill: 0.77, dmg: 0.75, hp: 1.03, loot: 1.20, zone: 0.98 },
  { id: 24, name: "Bot Cepat", place: 3, kills: 3, survive: 54, skill: 0.78, dmg: 0.76, hp: 1.03, loot: 1.02, zone: 0.98 },
  { id: 25, name: "Sniper Duel", place: 3, kills: 3, survive: 56, skill: 0.79, dmg: 0.77, hp: 1.04, loot: 1.00, zone: 0.97 },
  { id: 26, name: "Tengah Peta", place: 3, kills: 3, survive: 58, skill: 0.80, dmg: 0.78, hp: 1.04, loot: 1.02, zone: 0.96 },
  { id: 27, name: "Kabut Tipis", place: 3, kills: 3, survive: 60, skill: 0.80, dmg: 0.78, hp: 1.05, loot: 1.00, zone: 0.95 },
  { id: 28, name: "Dodge Drill", place: 3, kills: 3, survive: 62, skill: 0.81, dmg: 0.79, hp: 1.05, loot: 1.00, zone: 0.94 },
  { id: 29, name: "Serangan Balik", place: 3, kills: 3, survive: 64, skill: 0.82, dmg: 0.80, hp: 1.06, loot: 0.98, zone: 0.93 },
  { id: 30, name: "Tiga Puluh", place: 3, kills: 3, survive: 66, skill: 0.82, dmg: 0.80, hp: 1.06, loot: 0.98, zone: 0.92 },
  { id: 31, name: "Tekanan Zona", place: 3, kills: 3, survive: 68, skill: 0.83, dmg: 0.81, hp: 1.07, loot: 1.00, zone: 0.92 },
  { id: 32, name: "Loot Kering", place: 3, kills: 3, survive: 70, skill: 0.84, dmg: 0.82, hp: 1.07, loot: 0.84, zone: 0.91 },
  { id: 33, name: "Bot Agresif", place: 3, kills: 3, survive: 72, skill: 0.85, dmg: 0.83, hp: 1.08, loot: 0.96, zone: 0.90 },
  { id: 34, name: "Kunci Langka", place: 3, kills: 3, survive: 74, skill: 0.85, dmg: 0.83, hp: 1.08, loot: 0.90, zone: 0.90 },
  { id: 35, name: "Empat Puluh", place: 3, kills: 3, survive: 76, skill: 0.86, dmg: 0.84, hp: 1.09, loot: 0.96, zone: 0.89 },
  { id: 36, name: "Final Zona", place: 2, kills: 3, survive: 78, skill: 0.87, dmg: 0.85, hp: 1.09, loot: 0.95, zone: 0.86 },
  { id: 37, name: "Sniper Burst", place: 2, kills: 3, survive: 80, skill: 0.87, dmg: 0.85, hp: 1.10, loot: 0.95, zone: 0.86 },
  { id: 38, name: "Claw Rush", place: 2, kills: 3, survive: 82, skill: 0.88, dmg: 0.86, hp: 1.10, loot: 0.94, zone: 0.86 },
  { id: 39, name: "Portal Chaos", place: 2, kills: 4, survive: 84, skill: 0.89, dmg: 0.87, hp: 1.11, loot: 0.94, zone: 0.86 },
  { id: 40, name: "Ujian Tengah", place: 2, kills: 4, survive: 86, skill: 0.90, dmg: 0.88, hp: 1.11, loot: 0.92, zone: 0.86 },
  { id: 41, name: "Elite Drop", place: 2, kills: 4, survive: 88, skill: 0.90, dmg: 0.88, hp: 1.12, loot: 0.95, zone: 0.85 },
  { id: 42, name: "Hujan Peluru", place: 2, kills: 4, survive: 90, skill: 0.91, dmg: 0.89, hp: 1.12, loot: 0.94, zone: 0.85 },
  { id: 43, name: "Zona Cepat", place: 2, kills: 4, survive: 90, skill: 0.91, dmg: 0.89, hp: 1.13, loot: 0.94, zone: 0.82 },
  { id: 44, name: "Solo Squad", place: 2, kills: 4, survive: 90, skill: 0.92, dmg: 0.90, hp: 1.13, loot: 0.92, zone: 0.82 },
  { id: 45, name: "Loot War", place: 2, kills: 4, survive: 90, skill: 0.92, dmg: 0.90, hp: 1.14, loot: 1.06, zone: 0.82 },
  { id: 46, name: "Empat Puluh Enam", place: 2, kills: 4, survive: 90, skill: 0.93, dmg: 0.91, hp: 1.14, loot: 0.90, zone: 0.82 },
  { id: 47, name: "Serigala Kota", place: 2, kills: 4, survive: 90, skill: 0.93, dmg: 0.91, hp: 1.15, loot: 0.90, zone: 0.82 },
  { id: 48, name: "Kritis!", place: 2, kills: 4, survive: 90, skill: 0.94, dmg: 0.92, hp: 1.15, loot: 0.90, zone: 0.82 },
  { id: 49, name: "Nyaris Juara", place: 2, kills: 4, survive: 90, skill: 0.94, dmg: 0.92, hp: 1.16, loot: 0.88, zone: 0.81 },
  { id: 50, name: "Setengah Jalan", place: 2, kills: 5, survive: 90, skill: 0.95, dmg: 0.93, hp: 1.16, loot: 0.88, zone: 0.81 },
  { id: 51, name: "Veteran Drop", place: 2, kills: 5, survive: 90, skill: 0.96, dmg: 0.94, hp: 1.17, loot: 0.90, zone: 0.80 },
  { id: 52, name: "Zona Maut", place: 2, kills: 5, survive: 90, skill: 0.96, dmg: 0.94, hp: 1.17, loot: 0.90, zone: 0.78 },
  { id: 53, name: "Burst Master", place: 2, kills: 5, survive: 90, skill: 0.97, dmg: 0.95, hp: 1.18, loot: 0.88, zone: 0.78 },
  { id: 54, name: "Claw Master", place: 2, kills: 5, survive: 90, skill: 0.97, dmg: 0.95, hp: 1.18, loot: 0.88, zone: 0.78 },
  { id: 55, name: "Portal Master", place: 2, kills: 5, survive: 90, skill: 0.98, dmg: 0.96, hp: 1.19, loot: 0.88, zone: 0.78 },
  { id: 56, name: "Low HP", place: 2, kills: 5, survive: 90, skill: 0.98, dmg: 0.96, hp: 1.19, loot: 0.86, zone: 0.78 },
  { id: 57, name: "No Potion", place: 2, kills: 5, survive: 90, skill: 0.99, dmg: 0.97, hp: 1.20, loot: 0.78, zone: 0.77 },
  { id: 58, name: "Satu Nyawa", place: 2, kills: 5, survive: 90, skill: 0.99, dmg: 0.97, hp: 1.20, loot: 0.84, zone: 0.77 },
  { id: 59, name: "Hampir Final", place: 2, kills: 5, survive: 90, skill: 1.00, dmg: 0.98, hp: 1.21, loot: 0.84, zone: 0.76 },
  { id: 60, name: "Enam Puluh", place: 2, kills: 5, survive: 90, skill: 1.00, dmg: 0.98, hp: 1.21, loot: 0.82, zone: 0.76 },
  { id: 61, name: "Master Drop", place: 2, kills: 5, survive: 90, skill: 1.01, dmg: 0.99, hp: 1.22, loot: 0.84, zone: 0.75 },
  { id: 62, name: "Zona Sempit 2", place: 2, kills: 5, survive: 90, skill: 1.01, dmg: 0.99, hp: 1.22, loot: 0.84, zone: 0.73 },
  { id: 63, name: "Dual Elite", place: 2, kills: 5, survive: 90, skill: 1.02, dmg: 1.00, hp: 1.23, loot: 0.82, zone: 0.73 },
  { id: 64, name: "Triple Threat", place: 2, kills: 5, survive: 90, skill: 1.02, dmg: 1.00, hp: 1.23, loot: 0.82, zone: 0.73 },
  { id: 65, name: "Claw Storm", place: 2, kills: 5, survive: 90, skill: 1.03, dmg: 1.01, hp: 1.24, loot: 0.82, zone: 0.73 },
  { id: 66, name: "Bullet Hell", place: 2, kills: 5, survive: 90, skill: 1.03, dmg: 1.01, hp: 1.24, loot: 0.80, zone: 0.73 },
  { id: 67, name: "Final Circle", place: 2, kills: 6, survive: 90, skill: 1.04, dmg: 1.02, hp: 1.25, loot: 0.80, zone: 0.72 },
  { id: 68, name: "Last Potion", place: 2, kills: 6, survive: 90, skill: 1.04, dmg: 1.02, hp: 1.25, loot: 0.78, zone: 0.72 },
  { id: 69, name: "Hampir Legenda", place: 2, kills: 6, survive: 90, skill: 1.05, dmg: 1.03, hp: 1.26, loot: 0.78, zone: 0.71 },
  { id: 70, name: "Tujuh Puluh", place: 2, kills: 6, survive: 90, skill: 1.05, dmg: 1.03, hp: 1.26, loot: 0.76, zone: 0.71 },
  { id: 71, name: "Legenda Drop", place: 2, kills: 6, survive: 90, skill: 1.06, dmg: 1.04, hp: 1.27, loot: 0.78, zone: 0.70 },
  { id: 72, name: "Zona Neraka", place: 2, kills: 6, survive: 90, skill: 1.06, dmg: 1.04, hp: 1.27, loot: 0.78, zone: 0.68 },
  { id: 73, name: "Bot Dewa", place: 2, kills: 6, survive: 90, skill: 1.07, dmg: 1.05, hp: 1.28, loot: 0.76, zone: 0.68 },
  { id: 74, name: "Tanpa Crate", place: 2, kills: 6, survive: 90, skill: 1.07, dmg: 1.05, hp: 1.28, loot: 0.66, zone: 0.68 },
  { id: 75, name: "Sprint Akhir", place: 2, kills: 6, survive: 90, skill: 1.08, dmg: 1.06, hp: 1.29, loot: 0.76, zone: 0.68 },
  { id: 76, name: "Juara Bertahan", place: 1, kills: 7, survive: 90, skill: 1.09, dmg: 1.07, hp: 1.30, loot: 0.74, zone: 0.68 },
  { id: 77, name: "Satu Lawan Satu", place: 1, kills: 7, survive: 90, skill: 1.09, dmg: 1.07, hp: 1.30, loot: 0.74, zone: 0.67 },
  { id: 78, name: "Podium", place: 1, kills: 7, survive: 90, skill: 1.10, dmg: 1.08, hp: 1.31, loot: 0.72, zone: 0.67 },
  { id: 79, name: "Klimaks", place: 1, kills: 8, survive: 90, skill: 1.10, dmg: 1.08, hp: 1.31, loot: 0.72, zone: 0.66 },
  { id: 80, name: "Delapan Puluh", place: 1, kills: 8, survive: 90, skill: 1.11, dmg: 1.09, hp: 1.32, loot: 0.70, zone: 0.66 },
  { id: 81, name: "Elit Drop", place: 1, kills: 8, survive: 90, skill: 1.12, dmg: 1.10, hp: 1.33, loot: 0.72, zone: 0.65 },
  { id: 82, name: "Zona Final", place: 1, kills: 8, survive: 90, skill: 1.12, dmg: 1.10, hp: 1.33, loot: 0.70, zone: 0.63 },
  { id: 83, name: "Burst Dewa", place: 1, kills: 8, survive: 90, skill: 1.13, dmg: 1.11, hp: 1.34, loot: 0.70, zone: 0.63 },
  { id: 84, name: "Claw Dewa", place: 1, kills: 8, survive: 90, skill: 1.13, dmg: 1.11, hp: 1.34, loot: 0.68, zone: 0.63 },
  { id: 85, name: "Portal Dewa", place: 1, kills: 8, survive: 90, skill: 1.14, dmg: 1.12, hp: 1.35, loot: 0.68, zone: 0.63 },
  { id: 86, name: "Tanpa Ampun", place: 1, kills: 9, survive: 90, skill: 1.14, dmg: 1.12, hp: 1.35, loot: 0.66, zone: 0.63 },
  { id: 87, name: "Nyawa Satu", place: 1, kills: 9, survive: 90, skill: 1.15, dmg: 1.13, hp: 1.36, loot: 0.66, zone: 0.62 },
  { id: 88, name: "Bos Bot", place: 1, kills: 9, survive: 90, skill: 1.16, dmg: 1.14, hp: 1.38, loot: 0.64, zone: 0.62 },
  { id: 89, name: "Nyaris Sempurna", place: 1, kills: 9, survive: 90, skill: 1.16, dmg: 1.14, hp: 1.38, loot: 0.64, zone: 0.61 },
  { id: 90, name: "Sembilan Puluh", place: 1, kills: 9, survive: 90, skill: 1.17, dmg: 1.15, hp: 1.39, loot: 0.62, zone: 0.61 },
  { id: 91, name: "Grandmaster", place: 1, kills: 9, survive: 90, skill: 1.18, dmg: 1.16, hp: 1.40, loot: 0.64, zone: 0.60 },
  { id: 92, name: "Zona Absolut", place: 1, kills: 9, survive: 90, skill: 1.18, dmg: 1.16, hp: 1.40, loot: 0.62, zone: 0.58 },
  { id: 93, name: "Bot Titan", place: 1, kills: 9, survive: 90, skill: 1.19, dmg: 1.17, hp: 1.42, loot: 0.60, zone: 0.58 },
  { id: 94, name: "No Mercy", place: 1, kills: 9, survive: 90, skill: 1.19, dmg: 1.17, hp: 1.42, loot: 0.60, zone: 0.58 },
  { id: 95, name: "Loot Nol", place: 1, kills: 9, survive: 90, skill: 1.20, dmg: 1.18, hp: 1.44, loot: 0.50, zone: 0.58 },
  { id: 96, name: "Zona Neraka 2", place: 1, kills: 9, survive: 90, skill: 1.20, dmg: 1.18, hp: 1.44, loot: 0.58, zone: 0.56 },
  { id: 97, name: "Finalis", place: 1, kills: 9, survive: 90, skill: 1.21, dmg: 1.19, hp: 1.46, loot: 0.56, zone: 0.56 },
  { id: 98, name: "Juara Sejati", place: 1, kills: 9, survive: 90, skill: 1.22, dmg: 1.20, hp: 1.48, loot: 0.56, zone: 0.55 },
  { id: 99, name: "Ambang Batas", place: 1, kills: 9, survive: 90, skill: 1.23, dmg: 1.21, hp: 1.50, loot: 0.54, zone: 0.54 },
  { id: 100, name: "Battle Royale!", place: 1, kills: 9, survive: 90, skill: 1.25, dmg: 1.22, hp: 1.52, loot: 0.52, zone: 0.52 },
];

export function clampCampaignLevel(n: number): number {
  return Math.max(1, Math.min(CAMPAIGN_MAX, Math.floor(Number(n) || 1)));
}

/** Legacy endless generator: deterministic per level number. */
export function generateEndlessLevel(levelNum: number): CampaignLevel {
  const id = clampCampaignLevel(levelNum);
  const k = Math.max(1, id - CAMPAIGN_TOTAL);
  const r = mulberry32(levelSeed(id));
  return {
    id,
    name: `Endless ${id}`,
    place: 1,
    kills: Math.min(10, 9 + Math.floor(k / 12)),
    survive: 90,
    skill: Number((1.25 + Math.min(0.35, k * 0.006) + r() * 0.02).toFixed(3)),
    dmg: Number((1.22 + Math.min(0.4, k * 0.008)).toFixed(3)),
    hp: Number((1.52 + Math.min(0.6, k * 0.01)).toFixed(3)),
    loot: Number(Math.max(0.4, 0.52 - k * 0.004).toFixed(3)),
    zone: Number(Math.max(0.45, 0.52 - k * 0.002).toFixed(3)),
    endless: true,
    seed: levelSeed(id),
  };
}

/** Reads a legacy level or falls through to the endless generator. */
export function getLevelDef(levelNum: number): CampaignLevel {
  const id = clampCampaignLevel(levelNum);
  const legacy = LEGACY_LEVELS[id - 1];
  if (legacy) return { ...legacy, endless: false, seed: levelSeed(id) };
  return generateEndlessLevel(id);
}

export const miniBattleRoyaleCampaign: LevelCampaign<CampaignLevel> = {
  gameId: "mini-battle-royale",
  levels: staticLevels(
    "mini-battle-royale",
    LEGACY_LEVELS.map((level) => ({ ...level, endless: false, seed: levelSeed(level.id) })),
    { difficulty: (index) => Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10))) },
  ),
  generate(index) {
    return {
      id: `mini-battle-royale-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): CampaignLevel {
  return getLevel(miniBattleRoyaleCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_TOTAL ? `Endless ${index - CAMPAIGN_TOTAL}` : `Level ${index}/${CAMPAIGN_TOTAL}`;
}
