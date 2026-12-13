/*
 * Campaign data for ship-simulator. Levels 1-100 are the handcrafted LEVELS
 * table extracted verbatim from Gaming/ship-simulator.js; 101+ reuses the
 * legacy deterministic endless generator (seeded by level number, never
 * Math.random()) including its reference-bot tuning pass.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  MAX_LEVEL,
  type ShipLevelDef,
  type ShipMod,
  clampLevel,
  levelSeed,
  mulberry32,
  simulateReferenceRun,
} from "./logic";

export { CAMPAIGN_LEVELS };

/**
 * The legacy `lv(...)` argument order, one tuple per mission:
 * name, target score, time limit, spawn seconds, speed multiplier, speed ramp,
 * coin percentage, spread min, spread max, lives, mods, note.
 */
type LegacyLevelRow = readonly [
  name: string,
  targetScore: number,
  timeLimitSec: number,
  spawnSec: number,
  speedMul: number,
  speedRamp: number,
  coinPct: number,
  spreadMin: number,
  spreadMax: number,
  lives: number,
  mods: readonly ShipMod[],
  note: string,
];

/* Ported verbatim from Gaming/ship-simulator.js (LEVELS table). */
const LEGACY_LEVELS: readonly LegacyLevelRow[] = [
  ["Dermaga Tenang", 40, 38, 1.1, 0.85, 0.006, 36, 0.2, 0.8, 3, [], "Belajar kemudi: hindari karang, ambil koin."],
  ["Air Dangkal", 45, 39, 1.08, 0.86, 0.006, 35, 0.18, 0.82, 3, [], "Arus pelan, ruang gerak lebar."],
  ["Batu Pertama", 50, 40, 1.1, 0.85, 0.007, 34, 0.16, 0.84, 3, [], "Karang mulai turun lebih rapat."],
  ["Koin Emas", 55, 40, 1.05, 0.9, 0.007, 40, 0.15, 0.85, 3, ["gold"], "Koin bernilai lebih besar; kejar saat aman."],
  ["Arus Pelan", 58, 41, 1.04, 0.92, 0.007, 34, 0.14, 0.86, 3, [], "Jaga posisi tengah, jangan panik."],
  ["Karang Ganda", 62, 42, 1.03, 0.94, 0.008, 33, 0.13, 0.87, 3, [], "Dua rintangan bisa datang berdekatan."],
  ["Mercusuar", 66, 42, 1.06, 0.92, 0.008, 32, 0.12, 0.88, 3, [], "Tetap tenang saat karang lewat."],
  ["Kabut Tipis", 70, 43, 1.08, 0.9, 0.008, 31, 0.11, 0.89, 3, [], "Spawn makin sering; prioritaskan menghindar."],
  ["Ombak Pertama", 74, 44, 1.04, 0.96, 0.009, 30, 0.1, 0.9, 3, [], "Kecepatan mulai naik selama misi."],
  ["Ujian Pelaut", 78, 44, 0.99, 1.02, 0.009, 30, 0.1, 0.9, 3, [], "Ujian akhir perairan tenang."],
  ["Selat Sibuk", 82, 48, 1.1, 0.9, 0.009, 36, 0.1, 0.9, 3, [], "Arus mulai ramai."],
  ["Pasir Lepas", 85, 46, 1.04, 0.98, 0.01, 30, 0.09, 0.91, 3, [], "Jangan terpancing koin berbahaya."],
  ["Karang Tajam", 88, 46, 0.96, 1.06, 0.01, 29, 0.09, 0.91, 3, [], "Rintangan lebih cepat, reaksi lebih pendek."],
  ["Angin Laut", 91, 46, 0.98, 1, 0.01, 30, 0.08, 0.92, 3, ["tailwind"], "Kapal lebih gesit; manfaatkan."],
  ["Terumbu", 94, 47, 0.94, 1.08, 0.011, 29, 0.08, 0.92, 3, [], "Terumbu menyebar hampir seluruh layar."],
  ["Pelabuhan Ramai", 97, 47, 0.93, 1.08, 0.011, 30, 0.08, 0.92, 3, [], "Koin dan karang bercampur."],
  ["Ombak Tinggi", 100, 48, 0.92, 1.1, 0.011, 29, 0.07, 0.93, 3, [], "Kecepatan jatuh mulai terasa."],
  ["Batu Karang", 103, 48, 0.91, 1.1, 0.012, 28, 0.07, 0.93, 3, [], "Fokus ke jalur kosong."],
  ["Koin Badai", 106, 49, 0.9, 1.12, 0.012, 33, 0.07, 0.93, 3, ["gold"], "Banyak koin; ambil yang aman."],
  ["Penjaga Selat", 110, 49, 0.96, 1.06, 0.012, 30, 0.07, 0.93, 3, [], "Tutup sepuluh level pertama."],
  ["Laut Lepas", 113, 50, 0.89, 1.14, 0.012, 30, 0.07, 0.93, 3, [], "Tidak ada tepi aman; terus bergerak."],
  ["Deru Ombak", 116, 50, 0.88, 1.14, 0.013, 29, 0.06, 0.94, 3, [], "Rapatkan pembacaan rintangan."],
  ["Karang Berduri", 119, 51, 0.87, 1.16, 0.013, 29, 0.06, 0.94, 3, ["heavy"], "Batu lebih besar; beri jarak ekstra."],
  ["Kabut Tebal", 122, 51, 0.92, 1.1, 0.013, 28, 0.06, 0.94, 3, [], "Kecepatan naik lebih cepat."],
  ["Arus Deras", 125, 52, 0.85, 1.18, 0.014, 29, 0.06, 0.94, 3, ["tailwind"], "Kapal gesit melawan arus deras."],
  ["Pulau Kecil", 128, 52, 0.85, 1.18, 0.014, 30, 0.05, 0.95, 3, [], "Spawn selebar layar."],
  ["Badai Koin", 131, 53, 0.84, 1.2, 0.014, 34, 0.05, 0.95, 3, ["gold"], "Koin banyak, karang tetap ancaman."],
  ["Mercusuar Tua", 134, 53, 0.83, 1.2, 0.015, 28, 0.05, 0.95, 3, [], "Jaga ritme, jangan berhenti."],
  ["Gelombang Tiga", 137, 54, 0.88, 1.16, 0.015, 28, 0.05, 0.95, 3, [], "Tiga rintangan aktif bisa bersamaan."],
  ["Kapten Muda", 140, 54, 0.82, 1.22, 0.015, 30, 0.05, 0.95, 3, [], "Naik level dari pelaut ke kapten."],
  ["Perairan Karang", 143, 56, 0.98, 1.06, 0.015, 29, 0.05, 0.95, 3, [], "Karang lebih cepat dari awak baru."],
  ["Ngarai Laut", 146, 55, 0.8, 1.24, 0.016, 28, 0.04, 0.96, 3, [], "Jalur aman makin sempit."],
  ["Batu Bergulir", 149, 56, 0.79, 1.26, 0.016, 28, 0.04, 0.96, 3, [], "Antisipasi arah jatuh."],
  ["Karang Hitam", 152, 56, 0.78, 1.26, 0.016, 27, 0.04, 0.96, 3, ["heavy"], "Radius tabrakan batu lebih besar."],
  ["Arus Balik", 155, 57, 0.78, 1.28, 0.017, 29, 0.04, 0.96, 3, ["tailwind"], "Gesit, tapi rintangan juga cepat."],
  ["Pesisir Barat", 158, 57, 0.77, 1.28, 0.017, 28, 0.04, 0.96, 3, [], "Jaga sisi kiri bila perlu."],
  ["Pesisir Timur", 161, 58, 0.76, 1.3, 0.017, 28, 0.04, 0.96, 3, [], "Jaga sisi kanan bila perlu."],
  ["Koin Karang", 164, 58, 0.76, 1.3, 0.018, 33, 0.04, 0.96, 3, ["gold"], "Koin di antara karang."],
  ["Samudra Luas", 167, 59, 0.8, 1.26, 0.018, 28, 0.03, 0.97, 3, [], "Hampir seluruh layar jadi arena."],
  ["Ujian Tengah", 170, 59, 0.75, 1.32, 0.018, 30, 0.03, 0.97, 3, [], "Setengah perjalanan campaign."],
  ["Palung Dalam", 173, 60, 0.74, 1.34, 0.018, 29, 0.03, 0.97, 3, [], "Kedalaman menuntut fokus."],
  ["Batu Tersembunyi", 176, 60, 0.73, 1.34, 0.019, 28, 0.03, 0.97, 3, [], "Perhatikan rintangan dari tepi."],
  ["Arus Bawah", 179, 61, 0.72, 1.36, 0.019, 28, 0.03, 0.97, 3, [], "Kecepatan dasar lebih tinggi."],
  ["Karang Dalam", 182, 61, 0.78, 1.28, 0.019, 27, 0.03, 0.97, 3, ["heavy"], "Beri jarak lebih dari biasanya."],
  ["Koin Tenggelam", 185, 62, 0.71, 1.38, 0.02, 33, 0.03, 0.97, 3, ["gold"], "Kejar koin, hindari batu."],
  ["Gua Laut", 188, 62, 0.7, 1.38, 0.02, 28, 0.02, 0.98, 3, [], "Ruang selebar layar penuh."],
  ["Ombak Dalam", 191, 63, 0.7, 1.4, 0.02, 28, 0.02, 0.98, 3, [], "Ritme cepat; tetap tenang."],
  ["Batu Naga", 194, 63, 0.69, 1.4, 0.021, 27, 0.02, 0.98, 3, [], "Rintangan rapat beruntun."],
  ["Laut Gelap", 197, 64, 0.68, 1.42, 0.021, 28, 0.02, 0.98, 3, [], "Kesulitan menengah tinggi."],
  ["Kapten Sepuh", 200, 64, 0.68, 1.42, 0.021, 30, 0.02, 0.98, 3, [], "Lima puluh level terlampaui."],
  ["Samudra Badai", 203, 65, 0.67, 1.44, 0.021, 29, 0.02, 0.98, 3, [], "Badai pertama dari sepuluh."],
  ["Petir Laut", 206, 65, 0.66, 1.44, 0.022, 28, 0.02, 0.98, 3, [], "Reaksi cepat diperlukan."],
  ["Karang Kilat", 209, 66, 0.66, 1.46, 0.022, 28, 0.02, 0.98, 3, [], "Batu datang lebih cepat."],
  ["Angin Puyuh", 212, 66, 0.65, 1.46, 0.022, 29, 0.02, 0.98, 3, ["tailwind"], "Gesit tapi arena padat."],
  ["Batu Es", 215, 67, 0.64, 1.48, 0.023, 27, 0.02, 0.98, 3, ["heavy"], "Radius tabrakan ekstra besar."],
  ["Koin Badai II", 218, 67, 0.64, 1.48, 0.023, 34, 0.02, 0.98, 3, ["gold"], "Peluang koin tinggi."],
  ["Lautan Marah", 221, 68, 0.63, 1.5, 0.023, 28, 0.02, 0.98, 3, [], "Jangan lawan arus; ikuti celah."],
  ["Karang Raksasa", 224, 68, 0.63, 1.5, 0.024, 27, 0.02, 0.98, 3, [], "Ukuran bukan masalah; posisi yang penting."],
  ["Ombak Uni", 227, 69, 0.62, 1.52, 0.024, 28, 0.02, 0.98, 3, [], "Satu kesalahan bisa fatal."],
  ["Pelaut Ulung", 230, 69, 0.62, 1.52, 0.024, 30, 0.02, 0.98, 3, [], "Enam puluh level terlampaui."],
  ["Segitiga Bermuda", 233, 70, 0.61, 1.54, 0.024, 29, 0.02, 0.98, 3, [], "Mulai tingkat sulit."],
  ["Hilang Arah", 236, 70, 0.66, 1.48, 0.025, 28, 0.02, 0.98, 3, [], "Fokus ke jalur kosong terdekat."],
  ["Batu Magnet", 239, 71, 0.66, 1.48, 0.025, 28, 0.02, 0.98, 3, [], "Jangan menempel ke tepi."],
  ["Karang Bersilang", 242, 71, 0.65, 1.5, 0.025, 27, 0.02, 0.98, 3, [], "Rintangan lintas jalur."],
  ["Arus Maut", 245, 72, 0.59, 1.58, 0.026, 29, 0.02, 0.98, 3, ["tailwind"], "Kecepatan kapal membantu."],
  ["Koin Hilang", 248, 72, 0.59, 1.58, 0.026, 33, 0.02, 0.98, 3, ["gold"], "Koin bernilai tinggi di tengah bahaya."],
  ["Batu Terkutuk", 251, 73, 0.58, 1.6, 0.026, 27, 0.02, 0.98, 3, ["heavy"], "Hindari batu besar."],
  ["Lautan Hitam", 254, 73, 0.63, 1.54, 0.027, 28, 0.02, 0.98, 3, [], "Kecepatan jatuh tinggi."],
  ["Ombak Terakhir", 257, 74, 0.63, 1.54, 0.027, 28, 0.02, 0.98, 3, [], "Tahan sampai target."],
  ["Laksamana", 260, 74, 0.57, 1.62, 0.027, 30, 0.02, 0.98, 3, [], "Tujuh puluh level terlampaui."],
  ["Lautan Es", 263, 75, 0.63, 1.56, 0.027, 29, 0.02, 0.98, 3, [], "Permukaan licin; gerak tegas."],
  ["Batu Beku", 266, 75, 0.62, 1.56, 0.028, 28, 0.02, 0.98, 3, [], "Rintangan rapat."],
  ["Kabut Es", 269, 76, 0.62, 1.58, 0.028, 28, 0.02, 0.98, 3, [], "Waktu makin sempit."],
  ["Koin Salju", 272, 76, 0.56, 1.66, 0.028, 34, 0.02, 0.98, 3, ["gold"], "Koin sebagai kompensasi."],
  ["Arus Beku", 275, 77, 0.56, 1.68, 0.029, 29, 0.02, 0.98, 3, ["tailwind"], "Gesit di air beku."],
  ["Gunung Es", 278, 77, 0.55, 1.68, 0.029, 27, 0.02, 0.98, 3, ["heavy"], "Batu es besar; jaga jarak."],
  ["Badai Salju", 281, 78, 0.55, 1.7, 0.029, 28, 0.02, 0.98, 3, [], "Konsentrasi penuh."],
  ["Palung Beku", 284, 78, 0.55, 1.7, 0.03, 28, 0.02, 0.98, 3, [], "Kecepatan puncak mendekat."],
  ["Ombak Es", 287, 79, 0.6, 1.64, 0.03, 28, 0.02, 0.98, 3, [], "Hampir di batas kecepatan."],
  ["Kapten Es", 290, 79, 0.54, 1.72, 0.03, 30, 0.02, 0.98, 3, [], "Delapan puluh level terlampaui."],
  ["Gerbang Badai", 293, 80, 0.54, 1.74, 0.03, 29, 0.02, 0.98, 3, [], "Gerbang menuju akhir campaign."],
  ["Petir Merah", 296, 80, 0.54, 1.74, 0.031, 28, 0.02, 0.98, 3, [], "Reaksi tanpa ragu."],
  ["Batu Api", 299, 81, 0.54, 1.76, 0.031, 28, 0.02, 0.98, 3, [], "Rintangan cepat beruntun."],
  ["Koin Api", 302, 81, 0.53, 1.76, 0.031, 34, 0.02, 0.98, 3, ["gold"], "Ambil koin saat celah."],
  ["Angin Ribut", 305, 82, 0.53, 1.78, 0.032, 29, 0.02, 0.98, 3, ["tailwind"], "Kecepatan ekstra."],
  ["Batu Raksasa", 308, 82, 0.58, 1.7, 0.032, 27, 0.02, 0.98, 3, ["heavy"], "Radius besar, celah kecil."],
  ["Lautan Merah", 311, 83, 0.53, 1.8, 0.032, 28, 0.02, 0.98, 3, [], "Tekanan tinggi."],
  ["Ombak Neraka", 314, 83, 0.57, 1.72, 0.033, 28, 0.02, 0.98, 3, [], "Hampir puncak kesulitan."],
  ["Karang Terakhir", 317, 84, 0.62, 1.66, 0.033, 28, 0.02, 0.98, 3, [], "Karang terakhir sebelum finale."],
  ["Sembilan Puluh", 320, 86, 0.58, 1.72, 0.033, 30, 0.02, 0.98, 3, [], "Sepuluh level terakhir."],
  ["Badai Sempurna", 323, 85, 0.52, 1.84, 0.033, 29, 0.02, 0.98, 3, [], "Finale dimulai."],
  ["Koin Terakhir", 326, 85, 0.51, 1.84, 0.034, 34, 0.02, 0.98, 3, ["gold"], "Koin terakhir di badai."],
  ["Arus Puncak", 329, 86, 0.51, 1.86, 0.034, 29, 0.02, 0.98, 3, ["tailwind"], "Kapal dan arus sama cepat."],
  ["Batu Mahkota", 332, 86, 0.51, 1.86, 0.034, 27, 0.02, 0.98, 3, ["heavy"], "Batu mahkota; hindari dengan lebar."],
  ["Lautan Puncak", 335, 87, 0.51, 1.88, 0.035, 28, 0.02, 0.98, 3, [], "Puncak kecepatan dasar."],
  ["Ombak Mahkota", 338, 87, 0.6, 1.72, 0.035, 28, 0.02, 0.98, 3, [], "Jangan lengah satu detik pun."],
  ["Karang Mahkota", 341, 88, 0.5, 1.9, 0.035, 28, 0.02, 0.98, 3, [], "Karang paling rapat."],
  ["Koin Mahkota", 344, 88, 0.5, 1.9, 0.035, 35, 0.02, 0.98, 3, ["gold"], "Peluang terakhir menambah skor."],
  ["Lautan Terakhir", 347, 89, 0.5, 1.92, 0.036, 29, 0.02, 0.98, 3, [], "Satu level menuju puncak."],
  ["Raja Laut", 350, 90, 0.49, 1.92, 0.036, 30, 0.02, 0.98, 3, [], "Level 100: taklukkan lautan."],
];

function toLevel(row: LegacyLevelRow, index: number): ShipLevelDef {
  const [name, targetScore, timeLimitSec, spawnSec, speedMul, speedRamp, coinPct, spreadMin, spreadMax, lives, mods, note] = row;
  return {
    id: index + 1,
    name,
    target: { score: targetScore },
    timeLimitSec,
    traffic: { spawnSec, coinPct, spreadMin, spreadMax },
    speedMul,
    speedRamp,
    lives,
    mods: [...mods],
    note,
  };
}

export const SHIP_STATIC_LEVELS: readonly ShipLevelDef[] = LEGACY_LEVELS.map(toLevel);

function cloneLevel(def: ShipLevelDef): ShipLevelDef {
  return { ...def, target: { ...def.target }, traffic: { ...def.traffic }, mods: [...def.mods] };
}

const endlessCache = new Map<number, ShipLevelDef>();

/**
 * Endless generator for 101+, ported from the legacy endlessLevelDef(): the
 * same seeded stream, then the reference bot tunes target/traffic/speed until
 * the mission is clearable. Cached per level and cloned on return.
 */
export function generateEndlessLevel(levelNum: number): ShipLevelDef {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.min(MAX_LEVEL, Math.floor(Number(levelNum) || CAMPAIGN_LEVELS + 1)));
  const cached = endlessCache.get(n);
  if (cached) return cloneLevel(cached);

  const tier = n - CAMPAIGN_LEVELS;
  const seed = levelSeed(n) ^ 0x5bd1e995;
  const r = mulberry32(seed);
  const def: ShipLevelDef = {
    id: n,
    name: `Endless ${tier}`,
    target: { score: Math.min(320, 150 + Math.floor(tier * 1.6)) + Math.floor(r() * 10) },
    timeLimitSec: Math.min(80, 58 + Math.floor(tier / 5)),
    traffic: {
      spawnSec: Math.max(0.58, 0.76 - tier * 0.004 - r() * 0.02),
      coinPct: 30 + (tier % 4),
      spreadMin: 0.02,
      spreadMax: 0.98,
    },
    speedMul: Math.min(1.95, 1.45 + tier * 0.012 + r() * 0.05),
    speedRamp: Math.min(0.038, 0.028 + tier * 0.0005),
    lives: 3,
    mods: [],
    note: "Misi endless hasil generator; makin tinggi level, makin padat.",
    endless: true,
  };
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const run = simulateReferenceRun(def, n);
    if (run.cleared && run.lives > 0) break;
    def.target.score = Math.max(30, Math.floor(def.target.score * 0.85));
    def.traffic.spawnSec = Math.min(1.05, def.traffic.spawnSec + 0.02);
    def.speedMul = Math.max(0.95, def.speedMul * 0.97);
  }
  endlessCache.set(n, def);
  return cloneLevel(def);
}

export const shipSimulatorCampaign: LevelCampaign<ShipLevelDef> = {
  gameId: "ship-simulator",
  levels: staticLevels("ship-simulator", SHIP_STATIC_LEVELS, {
    difficulty: (index) => Math.min(10, 1 + Math.floor((index - 1) / 10)),
  }),
  generate(index) {
    const level = clampLevel(index);
    return {
      id: `ship-simulator-${level}`,
      index: level,
      difficulty: 10,
      data: generateEndlessLevel(level),
    };
  },
};

export function levelConfig(index: number): ShipLevelDef {
  return getLevel(shipSimulatorCampaign, clampLevel(index)).data;
}

/** "Lv 12/100" for the campaign, "Endless 3" past level 100. */
export function levelLabel(levelNum: number): string {
  const num = clampLevel(levelNum);
  return num <= CAMPAIGN_LEVELS ? `Lv ${num}/${CAMPAIGN_LEVELS}` : `Endless ${num - CAMPAIGN_LEVELS}`;
}
