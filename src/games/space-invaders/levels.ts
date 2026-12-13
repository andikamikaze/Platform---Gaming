/*
 * Campaign data for space-invaders. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/space-invaders.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator (seeded by level number, never
 * Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_TOTAL, type InvaderLevelData, generateEndlessLevel } from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

/*
 * Ported verbatim from Gaming/space-invaders.js (LEVELS table). One entry is
 * one formation: speed = fleet base speed, descent = drop per wall bounce,
 * bombInt/bombV/maxBombs = bomb pressure, mods = mission twists.
 */
const LEGACY_LEVELS: readonly InvaderLevelData[] = [
  /* 1-10 - tutorial */
  { id: 1, name: "Formasi Pertama", rows: 3, cols: 6, pat: "FULL", speed: 24, descent: 10, bombInt: 1.5, bombV: 120, maxBombs: 2, mods: [] },
  { id: 2, name: "Pola Kotak-Kotak", rows: 3, cols: 6, pat: "CHECKER", speed: 25, descent: 10, bombInt: 1.45, bombV: 122, maxBombs: 2, mods: [] },
  { id: 3, name: "Piramida Kecil", rows: 3, cols: 6, pat: "PYRAMID", speed: 26, descent: 10, bombInt: 1.4, bombV: 124, maxBombs: 2, mods: [] },
  { id: 4, name: "Barisan Lebar", rows: 3, cols: 7, pat: "FULL", speed: 27, descent: 10, bombInt: 1.35, bombV: 126, maxBombs: 2, mods: [] },
  { id: 5, name: "Celah Checker", rows: 3, cols: 7, pat: "CHECKER", speed: 28, descent: 10, bombInt: 1.3, bombV: 128, maxBombs: 2, mods: [] },
  { id: 6, name: "Empat Baris", rows: 4, cols: 6, pat: "FULL", speed: 28, descent: 10.5, bombInt: 1.28, bombV: 130, maxBombs: 2, mods: [] },
  { id: 7, name: "Kotak Berlubang", rows: 4, cols: 6, pat: "CHECKER", speed: 29, descent: 10.5, bombInt: 1.24, bombV: 132, maxBombs: 2, mods: [] },
  { id: 8, name: "Piramida Ganda", rows: 4, cols: 7, pat: "PYRAMID", speed: 30, descent: 10.5, bombInt: 1.2, bombV: 134, maxBombs: 2, mods: [] },
  { id: 9, name: "Tiga Pilar", rows: 4, cols: 7, pat: "PILLARS", speed: 30, descent: 11, bombInt: 1.16, bombV: 136, maxBombs: 2, mods: [] },
  { id: 10, name: "Berlian Pertama", rows: 4, cols: 7, pat: "DIAMOND", speed: 31, descent: 11, bombInt: 1.12, bombV: 138, maxBombs: 2, mods: [] },
  /* 11-20 - basics */
  { id: 11, name: "Garis Depan", rows: 3, cols: 8, pat: "CHECKER", speed: 31, descent: 11, bombInt: 1.1, bombV: 140, maxBombs: 2, mods: [] },
  { id: 12, name: "Piramida Lebar", rows: 4, cols: 8, pat: "PYRAMID", speed: 32, descent: 11, bombInt: 1.08, bombV: 142, maxBombs: 2, mods: [] },
  { id: 13, name: "Pilar Rapat", rows: 4, cols: 8, pat: "PILLARS", speed: 32, descent: 11, bombInt: 1.06, bombV: 144, maxBombs: 2, mods: [] },
  { id: 14, name: "Zigzag Awal", rows: 4, cols: 8, pat: "ZIGZAG", speed: 33, descent: 11, bombInt: 1.04, bombV: 146, maxBombs: 2, mods: [] },
  { id: 15, name: "Berlian Ganda", rows: 4, cols: 8, pat: "DIAMOND", speed: 33, descent: 11.5, bombInt: 1.02, bombV: 148, maxBombs: 3, mods: ["swarm"] },
  { id: 16, name: "Kawanan Kecil", rows: 4, cols: 8, pat: "SWARM", speed: 34, descent: 11.5, bombInt: 1, bombV: 150, maxBombs: 3, mods: [] },
  { id: 17, name: "Checker Lima", rows: 5, cols: 8, pat: "CHECKER", speed: 34, descent: 11.5, bombInt: 0.98, bombV: 152, maxBombs: 3, mods: [] },
  { id: 18, name: "Piramida Tinggi", rows: 5, cols: 8, pat: "PYRAMID", speed: 35, descent: 11.5, bombInt: 0.96, bombV: 154, maxBombs: 3, mods: [] },
  { id: 19, name: "Pilar Tinggi", rows: 5, cols: 8, pat: "PILLARS", speed: 35, descent: 12, bombInt: 0.94, bombV: 156, maxBombs: 3, mods: [] },
  { id: 20, name: "Berlian Penjaga", rows: 5, cols: 8, pat: "DIAMOND", speed: 36, descent: 12, bombInt: 0.92, bombV: 158, maxBombs: 3, mods: ["rush"] },
  /* 21-30 - intermediate */
  { id: 21, name: "Cakrawala", rows: 4, cols: 9, pat: "CHECKER", speed: 36, descent: 12, bombInt: 0.9, bombV: 160, maxBombs: 3, mods: [] },
  { id: 22, name: "Piramida Sembilan", rows: 4, cols: 9, pat: "PYRAMID", speed: 37, descent: 12, bombInt: 0.88, bombV: 162, maxBombs: 3, mods: [] },
  { id: 23, name: "Pilar Sembilan", rows: 4, cols: 9, pat: "PILLARS", speed: 37, descent: 12, bombInt: 0.86, bombV: 164, maxBombs: 3, mods: [] },
  { id: 24, name: "Zigzag Malam", rows: 4, cols: 9, pat: "ZIGZAG", speed: 38, descent: 12, bombInt: 0.84, bombV: 166, maxBombs: 3, mods: ["swarm"] },
  { id: 25, name: "Checker Padat", rows: 5, cols: 9, pat: "CHECKER", speed: 38, descent: 12.5, bombInt: 0.82, bombV: 168, maxBombs: 3, mods: [] },
  { id: 26, name: "Piramida Padat", rows: 5, cols: 9, pat: "PYRAMID", speed: 39, descent: 12.5, bombInt: 0.8, bombV: 170, maxBombs: 3, mods: [] },
  { id: 27, name: "Pilar Padat", rows: 5, cols: 9, pat: "PILLARS", speed: 39, descent: 12.5, bombInt: 0.78, bombV: 172, maxBombs: 3, mods: [] },
  { id: 28, name: "Berlian Cepat", rows: 5, cols: 9, pat: "DIAMOND", speed: 40, descent: 12.5, bombInt: 0.76, bombV: 174, maxBombs: 3, mods: ["rush"] },
  { id: 29, name: "Zigzag Padat", rows: 5, cols: 9, pat: "ZIGZAG", speed: 40, descent: 13, bombInt: 0.74, bombV: 176, maxBombs: 4, mods: [] },
  { id: 30, name: "Kawanan Pertama", rows: 5, cols: 9, pat: "SWARM", speed: 41, descent: 13, bombInt: 0.72, bombV: 178, maxBombs: 4, mods: ["drift"] },
  /* 31-40 - dense */
  { id: 31, name: "Barisan Baja", rows: 5, cols: 9, pat: "CHECKER", speed: 41, descent: 13, bombInt: 0.7, bombV: 180, maxBombs: 4, mods: [] },
  { id: 32, name: "Piramida Baja", rows: 5, cols: 9, pat: "PYRAMID", speed: 41, descent: 13, bombInt: 0.69, bombV: 182, maxBombs: 4, mods: [] },
  { id: 33, name: "Pilar Sepuluh", rows: 5, cols: 10, pat: "PILLARS", speed: 38, descent: 13, bombInt: 0.68, bombV: 184, maxBombs: 4, mods: [] },
  { id: 34, name: "Zigzag Lebar", rows: 5, cols: 10, pat: "ZIGZAG", speed: 36, descent: 13.5, bombInt: 0.67, bombV: 186, maxBombs: 4, mods: ["swarm"] },
  { id: 35, name: "Checker Enam", rows: 6, cols: 9, pat: "CHECKER", speed: 40, descent: 13.5, bombInt: 0.66, bombV: 188, maxBombs: 4, mods: [] },
  { id: 36, name: "Piramida Enam", rows: 6, cols: 9, pat: "PYRAMID", speed: 40, descent: 13.5, bombInt: 0.65, bombV: 190, maxBombs: 4, mods: [] },
  { id: 37, name: "Berlian Enam", rows: 6, cols: 9, pat: "DIAMOND", speed: 40, descent: 13.5, bombInt: 0.64, bombV: 192, maxBombs: 4, mods: [] },
  { id: 38, name: "Pilar Cepat", rows: 6, cols: 9, pat: "PILLARS", speed: 39, descent: 14, bombInt: 0.63, bombV: 194, maxBombs: 4, mods: ["rush"] },
  { id: 39, name: "Zigzag Cepat", rows: 6, cols: 9, pat: "ZIGZAG", speed: 39, descent: 14, bombInt: 0.62, bombV: 196, maxBombs: 4, mods: [] },
  { id: 40, name: "Kawanan Besar", rows: 6, cols: 9, pat: "SWARM", speed: 38, descent: 13.5, bombInt: 0.61, bombV: 198, maxBombs: 4, mods: ["drift"] },
  /* 41-50 - special shapes */
  { id: 41, name: "Berlian Lebar", rows: 5, cols: 10, pat: "DIAMOND", speed: 43, descent: 13.5, bombInt: 0.6, bombV: 200, maxBombs: 4, mods: [] },
  { id: 42, name: "Checker Cepat", rows: 5, cols: 10, pat: "CHECKER", speed: 43, descent: 13.5, bombInt: 0.59, bombV: 202, maxBombs: 4, mods: ["swarm"] },
  { id: 43, name: "Piramida Lebar II", rows: 5, cols: 10, pat: "PYRAMID", speed: 43, descent: 14, bombInt: 0.58, bombV: 204, maxBombs: 4, mods: [] },
  { id: 44, name: "Pilar Lebar", rows: 5, cols: 10, pat: "PILLARS", speed: 37, descent: 14, bombInt: 0.57, bombV: 206, maxBombs: 4, mods: [] },
  { id: 45, name: "Salib Pertama", rows: 6, cols: 10, pat: "X", speed: 50, descent: 14, bombInt: 0.56, bombV: 208, maxBombs: 5, mods: ["rush"] },
  { id: 46, name: "Jam Pasir", rows: 6, cols: 10, pat: "HOURGLASS", speed: 42, descent: 14, bombInt: 0.55, bombV: 210, maxBombs: 4, mods: [] },
  { id: 47, name: "Cincin Luar", rows: 6, cols: 10, pat: "RINGS", speed: 40, descent: 14, bombInt: 0.54, bombV: 212, maxBombs: 4, mods: [] },
  { id: 48, name: "Gerbang Sempit", rows: 6, cols: 10, pat: "GATE", speed: 44, descent: 14.5, bombInt: 0.53, bombV: 214, maxBombs: 5, mods: ["drift"] },
  { id: 49, name: "Sayap Malam", rows: 6, cols: 10, pat: "WINGS", speed: 38, descent: 14.5, bombInt: 0.52, bombV: 216, maxBombs: 4, mods: [] },
  { id: 50, name: "Jantung Kota", rows: 6, cols: 10, pat: "HEART_FULL", speed: 30, descent: 13, bombInt: 0.55, bombV: 220, maxBombs: 4, mods: ["chaos"] },
  /* 51-60 - rising pressure */
  { id: 51, name: "Salib Cepat", rows: 6, cols: 10, pat: "X", speed: 52, descent: 14.5, bombInt: 0.52, bombV: 222, maxBombs: 5, mods: [] },
  { id: 52, name: "Jam Pasir II", rows: 6, cols: 10, pat: "HOURGLASS", speed: 44, descent: 14.5, bombInt: 0.51, bombV: 224, maxBombs: 5, mods: [] },
  { id: 53, name: "Gerbang Cepat", rows: 6, cols: 10, pat: "GATE", speed: 46, descent: 14.5, bombInt: 0.5, bombV: 226, maxBombs: 5, mods: ["rush"] },
  { id: 54, name: "Cincin Kedua", rows: 6, cols: 10, pat: "RINGS", speed: 42, descent: 14.5, bombInt: 0.5, bombV: 228, maxBombs: 5, mods: [] },
  { id: 55, name: "Berlian Sembilan", rows: 5, cols: 9, pat: "DIAMOND", speed: 45, descent: 14, bombInt: 0.49, bombV: 230, maxBombs: 5, mods: [] },
  { id: 56, name: "Kawanan Sembilan", rows: 5, cols: 9, pat: "SWARM", speed: 40, descent: 14, bombInt: 0.48, bombV: 232, maxBombs: 5, mods: ["swarm"] },
  { id: 57, name: "Sayap Lebar", rows: 6, cols: 10, pat: "WINGS", speed: 40, descent: 15, bombInt: 0.48, bombV: 234, maxBombs: 5, mods: [] },
  { id: 58, name: "Tengkorak Pertama", rows: 6, cols: 10, pat: "SKULL", speed: 40, descent: 15, bombInt: 0.47, bombV: 236, maxBombs: 5, mods: ["drift"] },
  { id: 59, name: "Salib Kilat", rows: 6, cols: 10, pat: "X", speed: 54, descent: 15, bombInt: 0.46, bombV: 238, maxBombs: 6, mods: ["rush"] },
  { id: 60, name: "Jantung Kedua", rows: 6, cols: 10, pat: "HEART", speed: 44, descent: 13.5, bombInt: 0.46, bombV: 240, maxBombs: 6, mods: ["chaos"] },
  /* 61-70 - elite */
  { id: 61, name: "Gerbang Baja", rows: 6, cols: 10, pat: "GATE", speed: 48, descent: 15, bombInt: 0.46, bombV: 240, maxBombs: 5, mods: [] },
  { id: 62, name: "Jam Pasir III", rows: 6, cols: 10, pat: "HOURGLASS", speed: 46, descent: 15, bombInt: 0.45, bombV: 240, maxBombs: 5, mods: [] },
  { id: 63, name: "Cincin Cepat", rows: 6, cols: 10, pat: "RINGS", speed: 44, descent: 15, bombInt: 0.45, bombV: 240, maxBombs: 5, mods: ["rush"] },
  { id: 64, name: "Salib Kilat II", rows: 6, cols: 10, pat: "X", speed: 56, descent: 15, bombInt: 0.44, bombV: 240, maxBombs: 6, mods: [] },
  { id: 65, name: "Kawanan Sembilan II", rows: 6, cols: 9, pat: "SWARM", speed: 38, descent: 14, bombInt: 0.44, bombV: 240, maxBombs: 5, mods: [] },
  { id: 66, name: "Piramida Sepuluh", rows: 5, cols: 10, pat: "PYRAMID", speed: 42, descent: 14, bombInt: 0.43, bombV: 240, maxBombs: 5, mods: [] },
  { id: 67, name: "Sayap Padat", rows: 6, cols: 10, pat: "WINGS", speed: 41, descent: 15, bombInt: 0.43, bombV: 240, maxBombs: 5, mods: ["swarm"] },
  { id: 68, name: "Tengkorak II", rows: 6, cols: 10, pat: "SKULL", speed: 42, descent: 15, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 69, name: "Gerbang Miring", rows: 6, cols: 10, pat: "GATE", speed: 50, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["drift"] },
  { id: 70, name: "Jantung Ketiga", rows: 6, cols: 10, pat: "HEART", speed: 43, descent: 14, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["chaos"] },
  /* 71-80 - expert */
  { id: 71, name: "Salib Presisi", rows: 6, cols: 10, pat: "X", speed: 57, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 72, name: "Jam Pasir IV", rows: 6, cols: 10, pat: "HOURGLASS", speed: 48, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 73, name: "Cincin Malam", rows: 6, cols: 10, pat: "RINGS", speed: 44, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["rush"] },
  { id: 74, name: "Sayap Malam II", rows: 6, cols: 10, pat: "WINGS", speed: 43, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 75, name: "Tengkorak III", rows: 6, cols: 10, pat: "SKULL", speed: 44, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["swarm"] },
  { id: 76, name: "Kawanan Sembilan III", rows: 6, cols: 9, pat: "SWARM", speed: 36, descent: 14.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 77, name: "Gerbang Sempit II", rows: 6, cols: 10, pat: "GATE", speed: 52, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 78, name: "Salib Kilat III", rows: 6, cols: 10, pat: "X", speed: 58, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["drift"] },
  { id: 79, name: "Jam Pasir V", rows: 6, cols: 10, pat: "HOURGLASS", speed: 50, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 80, name: "Jantung Keempat", rows: 6, cols: 10, pat: "HEART", speed: 42, descent: 14.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["chaos"] },
  /* 81-90 - veteran */
  { id: 81, name: "Cincin Terakhir", rows: 6, cols: 10, pat: "RINGS", speed: 44, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["rush"] },
  { id: 82, name: "Sayap Terakhir", rows: 6, cols: 10, pat: "WINGS", speed: 45, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 83, name: "Tengkorak IV", rows: 6, cols: 10, pat: "SKULL", speed: 46, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 84, name: "Salib Presisi II", rows: 6, cols: 10, pat: "X", speed: 59, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 85, name: "Kawanan Sembilan IV", rows: 6, cols: 9, pat: "SWARM", speed: 34, descent: 15, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["swarm"] },
  { id: 86, name: "Gerbang Terakhir", rows: 6, cols: 10, pat: "GATE", speed: 54, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 87, name: "Jam Pasir VI", rows: 6, cols: 10, pat: "HOURGLASS", speed: 51, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["drift"] },
  { id: 88, name: "Sayap Presisi", rows: 6, cols: 10, pat: "WINGS", speed: 44, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 89, name: "Tengkorak V", rows: 6, cols: 10, pat: "SKULL", speed: 45, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["rush"] },
  { id: 90, name: "Jantung Kelima", rows: 6, cols: 10, pat: "HEART", speed: 44, descent: 15, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["chaos"] },
  /* 91-100 - finale */
  { id: 91, name: "Salib Ujung", rows: 6, cols: 10, pat: "X", speed: 60, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 92, name: "Jam Pasir VII", rows: 6, cols: 10, pat: "HOURGLASS", speed: 52, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["swarm"] },
  { id: 93, name: "Gerbang Ujung", rows: 6, cols: 10, pat: "GATE", speed: 49, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 94, name: "Cincin Ujung", rows: 6, cols: 10, pat: "RINGS", speed: 41, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["rush"] },
  { id: 95, name: "Sayap Ujung", rows: 6, cols: 10, pat: "WINGS", speed: 44, descent: 17, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 96, name: "Tengkorak VI", rows: 6, cols: 10, pat: "SKULL", speed: 40, descent: 17, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["drift"] },
  { id: 97, name: "Salib Kilat IV", rows: 6, cols: 10, pat: "X", speed: 61, descent: 17, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 98, name: "Jam Pasir VIII", rows: 6, cols: 10, pat: "HOURGLASS", speed: 53, descent: 17, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["chaos"] },
  { id: 99, name: "Gerbang Final", rows: 6, cols: 10, pat: "GATE", speed: 49, descent: 17, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
  { id: 100, name: "Invader Agung", rows: 6, cols: 10, pat: "INVADER", speed: 40, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["chaos","rush"] },
];

export const spaceInvadersCampaign: LevelCampaign<InvaderLevelData> = {
  gameId: "space-invaders",
  levels: staticLevels("space-invaders", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    return {
      id: `space-invaders-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): InvaderLevelData {
  return getLevel(spaceInvadersCampaign, index).data;
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}
