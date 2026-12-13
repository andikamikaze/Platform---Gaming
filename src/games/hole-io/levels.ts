/*
 * Campaign data for hole-io. Levels 1-100 are the handcrafted arenas from
 * Gaming/hole-io.js (extracted verbatim); 101+ is the legacy deterministic
 * endless generator, seeded by level number so every run of a level is
 * identical.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type HoleIoLevel,
  type HoleIoMod,
  type ThemeId,
  THEME_IDS,
  seedForLevel,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel {
  id: number;
  name: string;
  theme: ThemeId;
  arena: readonly [number, number];
  time: number;
  target: number;
  speed: number;
  density: number;
  waveBonus: number;
  mods: readonly HoleIoMod[];
}

/* Ported verbatim from Gaming/hole-io.js (100 handcrafted arenas). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "Lubang Pemula", theme: "suburb", arena: [1400, 880], time: 100, target: 200, speed: 0.6, density: 0.78, waveBonus: 20, mods: [] },
  { id: 2, name: "Telan Pertama", theme: "suburb", arena: [1400, 880], time: 100, target: 240, speed: 0.62, density: 0.8, waveBonus: 20, mods: [] },
  { id: 3, name: "Jalan Kecil", theme: "suburb", arena: [1420, 880], time: 99, target: 280, speed: 0.64, density: 0.82, waveBonus: 20, mods: [] },
  { id: 4, name: "Taman Kota", theme: "suburb", arena: [1440, 900], time: 99, target: 320, speed: 0.66, density: 0.84, waveBonus: 20, mods: [] },
  { id: 5, name: "Rival Pertama", theme: "suburb", arena: [1460, 900], time: 98, target: 360, speed: 0.68, density: 0.86, waveBonus: 20, mods: ["rival"] },
  { id: 6, name: "Mobil Pertama", theme: "suburb", arena: [1480, 920], time: 98, target: 400, speed: 0.7, density: 0.88, waveBonus: 19, mods: [] },
  { id: 7, name: "Kota Padat", theme: "suburb", arena: [1480, 920], time: 97, target: 440, speed: 0.72, density: 0.9, waveBonus: 19, mods: ["rush"] },
  { id: 8, name: "Gang Sempit", theme: "suburb", arena: [1500, 920], time: 97, target: 470, speed: 0.74, density: 0.92, waveBonus: 19, mods: [] },
  { id: 9, name: "Dua Rival", theme: "suburb", arena: [1500, 940], time: 96, target: 500, speed: 0.76, density: 0.94, waveBonus: 19, mods: ["rival"] },
  { id: 10, name: "Lampu Hijau", theme: "suburb", arena: [1520, 940], time: 96, target: 540, speed: 0.78, density: 0.96, waveBonus: 18, mods: ["rush"] },
  { id: 11, name: "Pusat Kota", theme: "downtown", arena: [1520, 950], time: 95, target: 580, speed: 0.8, density: 0.98, waveBonus: 18, mods: [] },
  { id: 12, name: "Gedung Tinggi", theme: "downtown", arena: [1540, 950], time: 95, target: 620, speed: 0.82, density: 1, waveBonus: 18, mods: ["first"] },
  { id: 13, name: "Halte Ramai", theme: "downtown", arena: [1540, 960], time: 94, target: 660, speed: 0.84, density: 1.01, waveBonus: 18, mods: [] },
  { id: 14, name: "Jam Sibuk", theme: "downtown", arena: [1560, 960], time: 94, target: 700, speed: 0.85, density: 1.02, waveBonus: 17, mods: ["rush"] },
  { id: 15, name: "Blok Beton", theme: "downtown", arena: [1560, 980], time: 93, target: 740, speed: 0.86, density: 1.03, waveBonus: 17, mods: [] },
  { id: 16, name: "Rival Cepat", theme: "downtown", arena: [1580, 980], time: 93, target: 780, speed: 0.87, density: 1.04, waveBonus: 17, mods: ["rival"] },
  { id: 17, name: "Persimpangan", theme: "downtown", arena: [1580, 990], time: 92, target: 820, speed: 0.88, density: 1.05, waveBonus: 17, mods: [] },
  { id: 18, name: "Malam Padat", theme: "downtown", arena: [1600, 1000], time: 92, target: 860, speed: 0.89, density: 1.05, waveBonus: 16, mods: ["rush"] },
  { id: 19, name: "Zona Kuning", theme: "downtown", arena: [1600, 1000], time: 91, target: 880, speed: 0.9, density: 1.06, waveBonus: 16, mods: [] },
  { id: 20, name: "Kota Emas", theme: "downtown", arena: [1600, 1000], time: 91, target: 900, speed: 0.9, density: 1.06, waveBonus: 16, mods: ["double"] },
  { id: 21, name: "Taman Raya", theme: "park", arena: [1600, 1000], time: 90, target: 950, speed: 0.91, density: 1.06, waveBonus: 17, mods: [] },
  { id: 22, name: "Pohon Tua", theme: "park", arena: [1620, 1010], time: 90, target: 990, speed: 0.92, density: 1.07, waveBonus: 17, mods: ["first"] },
  { id: 23, name: "Jalur Hijau", theme: "park", arena: [1620, 1010], time: 89, target: 1030, speed: 0.93, density: 1.08, waveBonus: 16, mods: [] },
  { id: 24, name: "Hutan Mini", theme: "park", arena: [1620, 1020], time: 89, target: 1070, speed: 0.94, density: 1.08, waveBonus: 16, mods: ["rush"] },
  { id: 25, name: "Danau Kotak", theme: "park", arena: [1640, 1020], time: 88, target: 1110, speed: 0.95, density: 1.09, waveBonus: 16, mods: [] },
  { id: 26, name: "Rival Hijau", theme: "park", arena: [1640, 1020], time: 88, target: 1150, speed: 0.95, density: 1.09, waveBonus: 16, mods: ["rival"] },
  { id: 27, name: "Arena Lebar", theme: "park", arena: [1640, 1030], time: 87, target: 1190, speed: 0.96, density: 1.1, waveBonus: 15, mods: [] },
  { id: 28, name: "Dedaunan", theme: "park", arena: [1650, 1030], time: 87, target: 1230, speed: 0.97, density: 1.1, waveBonus: 15, mods: ["rush"] },
  { id: 29, name: "Zona Teduh", theme: "park", arena: [1650, 1030], time: 86, target: 1260, speed: 0.97, density: 1.11, waveBonus: 15, mods: [] },
  { id: 30, name: "Hijau Emas", theme: "park", arena: [1650, 1020], time: 86, target: 1300, speed: 0.98, density: 1.12, waveBonus: 15, mods: ["double"] },
  { id: 31, name: "Kawasan Industri", theme: "industrial", arena: [1650, 1020], time: 85, target: 1350, speed: 1, density: 1.12, waveBonus: 16, mods: [] },
  { id: 32, name: "Gudang Besar", theme: "industrial", arena: [1670, 1030], time: 85, target: 1390, speed: 1, density: 1.13, waveBonus: 15, mods: ["nohead"] },
  { id: 33, name: "Bus Malam", theme: "industrial", arena: [1670, 1030], time: 84, target: 1430, speed: 1.01, density: 1.13, waveBonus: 15, mods: [] },
  { id: 34, name: "Rel Panjang", theme: "industrial", arena: [1670, 1040], time: 84, target: 1470, speed: 1.02, density: 1.14, waveBonus: 15, mods: ["rush"] },
  { id: 35, name: "Pabrik Tua", theme: "industrial", arena: [1680, 1040], time: 83, target: 1510, speed: 1.02, density: 1.14, waveBonus: 15, mods: [] },
  { id: 36, name: "Rival Baja", theme: "industrial", arena: [1680, 1050], time: 83, target: 1550, speed: 1.03, density: 1.15, waveBonus: 14, mods: ["rival"] },
  { id: 37, name: "Gerbang Sempit", theme: "industrial", arena: [1680, 1050], time: 82, target: 1590, speed: 1.04, density: 1.15, waveBonus: 14, mods: [] },
  { id: 38, name: "Beban Berat", theme: "industrial", arena: [1700, 1050], time: 82, target: 1630, speed: 1.04, density: 1.16, waveBonus: 14, mods: ["rush"] },
  { id: 39, name: "Zona Merah", theme: "industrial", arena: [1700, 1060], time: 81, target: 1670, speed: 1.05, density: 1.17, waveBonus: 14, mods: [] },
  { id: 40, name: "Baja Emas", theme: "industrial", arena: [1700, 1050], time: 81, target: 1700, speed: 1.06, density: 1.18, waveBonus: 14, mods: ["double"] },
  { id: 41, name: "Kembali ke Kota", theme: "downtown", arena: [1700, 1050], time: 80, target: 1750, speed: 1.06, density: 1.18, waveBonus: 15, mods: [] },
  { id: 42, name: "Menara Dua", theme: "downtown", arena: [1720, 1060], time: 80, target: 1790, speed: 1.07, density: 1.19, waveBonus: 15, mods: ["first"] },
  { id: 43, name: "Trotoar Sibuk", theme: "downtown", arena: [1720, 1060], time: 79, target: 1830, speed: 1.07, density: 1.19, waveBonus: 14, mods: [] },
  { id: 44, name: "Lampu Merah", theme: "downtown", arena: [1720, 1070], time: 79, target: 1870, speed: 1.08, density: 1.2, waveBonus: 14, mods: ["rush"] },
  { id: 45, name: "Blok Rapat", theme: "downtown", arena: [1740, 1070], time: 78, target: 1910, speed: 1.08, density: 1.2, waveBonus: 14, mods: [] },
  { id: 46, name: "Rival Senior", theme: "downtown", arena: [1740, 1080], time: 78, target: 1950, speed: 1.09, density: 1.21, waveBonus: 14, mods: ["rival"] },
  { id: 47, name: "Jembatan Kota", theme: "downtown", arena: [1740, 1080], time: 77, target: 1990, speed: 1.1, density: 1.21, waveBonus: 13, mods: [] },
  { id: 48, name: "Arus Cepat", theme: "downtown", arena: [1750, 1080], time: 77, target: 2030, speed: 1.1, density: 1.22, waveBonus: 13, mods: ["rush"] },
  { id: 49, name: "Zona Oranye", theme: "downtown", arena: [1750, 1090], time: 76, target: 2070, speed: 1.11, density: 1.22, waveBonus: 13, mods: [] },
  { id: 50, name: "Kota Perak", theme: "downtown", arena: [1750, 1080], time: 76, target: 2100, speed: 1.12, density: 1.23, waveBonus: 13, mods: ["double"] },
  { id: 51, name: "Pinggir Kota", theme: "suburb", arena: [1750, 1080], time: 76, target: 2150, speed: 1.12, density: 1.23, waveBonus: 14, mods: [] },
  { id: 52, name: "Rumah Kecil", theme: "suburb", arena: [1770, 1090], time: 75, target: 2190, speed: 1.13, density: 1.24, waveBonus: 14, mods: ["nohead"] },
  { id: 53, name: "Pagar Putih", theme: "suburb", arena: [1770, 1090], time: 75, target: 2230, speed: 1.13, density: 1.24, waveBonus: 13, mods: [] },
  { id: 54, name: "Lapangan", theme: "suburb", arena: [1770, 1100], time: 74, target: 2270, speed: 1.14, density: 1.25, waveBonus: 13, mods: ["rush"] },
  { id: 55, name: "Kompleks Baru", theme: "suburb", arena: [1780, 1100], time: 74, target: 2310, speed: 1.14, density: 1.25, waveBonus: 13, mods: [] },
  { id: 56, name: "Rival Tetangga", theme: "suburb", arena: [1780, 1110], time: 73, target: 2350, speed: 1.15, density: 1.26, waveBonus: 13, mods: ["rival"] },
  { id: 57, name: "Jalan Berliku", theme: "suburb", arena: [1780, 1110], time: 73, target: 2390, speed: 1.16, density: 1.26, waveBonus: 12, mods: [] },
  { id: 58, name: "Taman Perumahan", theme: "suburb", arena: [1800, 1110], time: 72, target: 2430, speed: 1.16, density: 1.27, waveBonus: 12, mods: ["rush"] },
  { id: 59, name: "Zona Biru", theme: "suburb", arena: [1800, 1120], time: 72, target: 2470, speed: 1.17, density: 1.27, waveBonus: 12, mods: [] },
  { id: 60, name: "Perumahan Emas", theme: "suburb", arena: [1800, 1110], time: 72, target: 2500, speed: 1.18, density: 1.28, waveBonus: 12, mods: ["double"] },
  { id: 61, name: "Taman Pusat", theme: "park", arena: [1800, 1110], time: 72, target: 2550, speed: 1.18, density: 1.28, waveBonus: 13, mods: [] },
  { id: 62, name: "Air Mancur", theme: "park", arena: [1820, 1120], time: 71, target: 2590, speed: 1.19, density: 1.29, waveBonus: 13, mods: ["first"] },
  { id: 63, name: "Bangku Panjang", theme: "park", arena: [1820, 1120], time: 71, target: 2630, speed: 1.19, density: 1.29, waveBonus: 13, mods: [] },
  { id: 64, name: "Pohon Raksasa", theme: "park", arena: [1820, 1130], time: 70, target: 2670, speed: 1.2, density: 1.3, waveBonus: 12, mods: ["rush"] },
  { id: 65, name: "Labirin Hijau", theme: "park", arena: [1840, 1130], time: 70, target: 2710, speed: 1.2, density: 1.3, waveBonus: 12, mods: [] },
  { id: 66, name: "Rival Alam", theme: "park", arena: [1840, 1140], time: 69, target: 2750, speed: 1.21, density: 1.31, waveBonus: 12, mods: ["rival"] },
  { id: 67, name: "Arena Terbuka", theme: "park", arena: [1840, 1140], time: 69, target: 2790, speed: 1.21, density: 1.31, waveBonus: 12, mods: [] },
  { id: 68, name: "Rimbun", theme: "park", arena: [1850, 1140], time: 68, target: 2830, speed: 1.22, density: 1.32, waveBonus: 11, mods: ["rush"] },
  { id: 69, name: "Zona Ungu", theme: "park", arena: [1850, 1150], time: 68, target: 2870, speed: 1.22, density: 1.32, waveBonus: 11, mods: [] },
  { id: 70, name: "Taman Emas", theme: "park", arena: [1850, 1140], time: 68, target: 2900, speed: 1.22, density: 1.32, waveBonus: 11, mods: ["double"] },
  { id: 71, name: "Zona Pabrik", theme: "industrial", arena: [1850, 1140], time: 68, target: 2950, speed: 1.23, density: 1.33, waveBonus: 12, mods: [] },
  { id: 72, name: "Cerobong", theme: "industrial", arena: [1870, 1150], time: 67, target: 2990, speed: 1.23, density: 1.33, waveBonus: 12, mods: ["nohead"] },
  { id: 73, name: "Kontainer", theme: "industrial", arena: [1870, 1150], time: 67, target: 3030, speed: 1.24, density: 1.34, waveBonus: 12, mods: [] },
  { id: 74, name: "Lori Cepat", theme: "industrial", arena: [1870, 1160], time: 66, target: 3070, speed: 1.24, density: 1.34, waveBonus: 11, mods: ["rush"] },
  { id: 75, name: "Gudang Baja", theme: "industrial", arena: [1880, 1160], time: 66, target: 3110, speed: 1.25, density: 1.35, waveBonus: 11, mods: [] },
  { id: 76, name: "Rival Mesin", theme: "industrial", arena: [1880, 1170], time: 65, target: 3150, speed: 1.25, density: 1.35, waveBonus: 11, mods: ["rival"] },
  { id: 77, name: "Lorong Sempit", theme: "industrial", arena: [1880, 1170], time: 65, target: 3190, speed: 1.26, density: 1.36, waveBonus: 11, mods: [] },
  { id: 78, name: "Beban Padat", theme: "industrial", arena: [1900, 1170], time: 65, target: 3230, speed: 1.26, density: 1.36, waveBonus: 10, mods: ["rush"] },
  { id: 79, name: "Zona Hitam", theme: "industrial", arena: [1900, 1180], time: 64, target: 3270, speed: 1.27, density: 1.37, waveBonus: 10, mods: [] },
  { id: 80, name: "Pabrik Emas", theme: "industrial", arena: [1900, 1170], time: 64, target: 3300, speed: 1.28, density: 1.38, waveBonus: 10, mods: ["double"] },
  { id: 81, name: "Metro Sibuk", theme: "downtown", arena: [1900, 1170], time: 64, target: 3350, speed: 1.28, density: 1.38, waveBonus: 11, mods: [] },
  { id: 82, name: "Menara Kembar", theme: "downtown", arena: [1920, 1180], time: 63, target: 3390, speed: 1.29, density: 1.39, waveBonus: 11, mods: ["fast"] },
  { id: 83, name: "Plaza Besar", theme: "downtown", arena: [1920, 1180], time: 63, target: 3430, speed: 1.29, density: 1.39, waveBonus: 11, mods: [] },
  { id: 84, name: "Lampu Kota", theme: "downtown", arena: [1920, 1190], time: 62, target: 3470, speed: 1.3, density: 1.4, waveBonus: 10, mods: ["rush"] },
  { id: 85, name: "Beton Tinggi", theme: "downtown", arena: [1940, 1190], time: 62, target: 3510, speed: 1.3, density: 1.4, waveBonus: 10, mods: [] },
  { id: 86, name: "Rival Ibukota", theme: "downtown", arena: [1940, 1200], time: 62, target: 3550, speed: 1.31, density: 1.41, waveBonus: 10, mods: ["rival"] },
  { id: 87, name: "Jalan Layang", theme: "downtown", arena: [1940, 1200], time: 61, target: 3590, speed: 1.31, density: 1.41, waveBonus: 10, mods: [] },
  { id: 88, name: "Macet Total", theme: "downtown", arena: [1950, 1200], time: 61, target: 3630, speed: 1.32, density: 1.42, waveBonus: 9, mods: ["rush"] },
  { id: 89, name: "Zona Merah Muda", theme: "downtown", arena: [1950, 1210], time: 60, target: 3670, speed: 1.32, density: 1.42, waveBonus: 9, mods: [] },
  { id: 90, name: "Metro Emas", theme: "downtown", arena: [1950, 1200], time: 60, target: 3700, speed: 1.32, density: 1.42, waveBonus: 9, mods: ["double"] },
  { id: 91, name: "Final Kota", theme: "downtown", arena: [1950, 1200], time: 62, target: 3750, speed: 1.33, density: 1.43, waveBonus: 10, mods: [] },
  { id: 92, name: "Gerbang Akhir", theme: "industrial", arena: [1960, 1210], time: 62, target: 3790, speed: 1.34, density: 1.43, waveBonus: 10, mods: ["nohead"] },
  { id: 93, name: "Arena Raksasa", theme: "park", arena: [1960, 1210], time: 61, target: 3830, speed: 1.34, density: 1.44, waveBonus: 9, mods: [] },
  { id: 94, name: "Rival Juara", theme: "suburb", arena: [1960, 1220], time: 61, target: 3870, speed: 1.35, density: 1.44, waveBonus: 9, mods: ["rush"] },
  { id: 95, name: "Tekanan Tinggi", theme: "industrial", arena: [1980, 1220], time: 60, target: 3910, speed: 1.35, density: 1.45, waveBonus: 9, mods: ["fast"] },
  { id: 96, name: "Tanpa Ampun", theme: "downtown", arena: [1980, 1230], time: 60, target: 3950, speed: 1.36, density: 1.45, waveBonus: 9, mods: ["rival"] },
  { id: 97, name: "Lubang Raksasa", theme: "park", arena: [1980, 1230], time: 60, target: 3990, speed: 1.36, density: 1.45, waveBonus: 9, mods: [] },
  { id: 98, name: "Detik Terakhir", theme: "suburb", arena: [2000, 1230], time: 59, target: 4030, speed: 1.37, density: 1.45, waveBonus: 8, mods: ["rush"] },
  { id: 99, name: "Juara Kota", theme: "downtown", arena: [2000, 1240], time: 59, target: 4070, speed: 1.37, density: 1.45, waveBonus: 8, mods: [] },
  { id: 100, name: "Legenda 100", theme: "industrial", arena: [2000, 1200], time: 60, target: 4200, speed: 1.38, density: 1.45, waveBonus: 12, mods: ["double"] },
];

function toLevel(entry: LegacyLevel): HoleIoLevel {
  return {
    name: entry.name,
    theme: entry.theme,
    arena: [entry.arena[0], entry.arena[1]],
    time: entry.time,
    target: entry.target,
    speed: entry.speed,
    density: entry.density,
    waveBonus: entry.waveBonus,
    mods: [...entry.mods],
    seed: seedForLevel(entry.id),
    objective: { type: "target-score", target: entry.target },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* Endless 101+: the legacy generator, deterministic from the level number. */
export function generateEndlessLevel(levelNumber: number): HoleIoLevel {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNumber));
  const k = num - CAMPAIGN_LEVELS;
  const theme = THEME_IDS[(k - 1) % THEME_IDS.length] ?? "suburb";
  const arenaW = Math.min(2200, 2000 + Math.floor((k - 1) / 8) * 10);
  const arenaH = Math.min(1320, 1200 + Math.floor((k - 1) / 10) * 8);
  const target = Math.min(5200, 4150 + Math.floor((k - 1) * 4));
  const time = Math.max(58, 64 - Math.floor((k - 1) / 25));
  const speed = Math.min(1.55, 1.38 + (k - 1) * 0.003);
  const density = Math.min(1.8, 1.45 + (k - 1) * 0.0025);
  const waveBonus = Math.max(9, 14 - Math.floor((k - 1) / 30));
  const mods: HoleIoMod[] = [];
  if (k % 5 === 0) mods.push("double");
  if (k % 7 === 0) mods.push("rush");
  if (k % 11 === 0) mods.push("rival");
  if (k % 13 === 0) mods.push("fast");
  if (k % 17 === 0) mods.push("nohead");
  if (k % 19 === 0) mods.push("first");
  return {
    name: `Endless ${k}`,
    theme,
    arena: [arenaW, arenaH],
    time,
    target,
    speed,
    density,
    waveBonus,
    mods,
    seed: seedForLevel(num),
    objective: { type: "target-score", target },
  };
}

export const holeIoCampaign: LevelCampaign<HoleIoLevel> = {
  gameId: "hole-io",
  levels: staticLevels("hole-io", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `hole-io-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): HoleIoLevel {
  return getLevel(holeIoCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `Level ${index}/${CAMPAIGN_LEVELS}`;
}
