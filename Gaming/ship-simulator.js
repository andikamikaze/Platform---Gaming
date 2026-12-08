/*
 * Ship Simulator
 * 1. META di bawah (id harus sama dengan nama file tanpa .js).
 * 2. Campaign: 100 level handcrafted (LEVELS) + endless generator dari level 101+.
 * 3. Jalankan: node tools/build-games-manifest.mjs
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "ship-simulator",              // harus sama dengan nama file (tanpa .js)
  name: "Ship Simulator",
  category: "arcade",                // id kategori
  catLabel: "Arcade",                // label tampil di kartu
  desc: "Kendalikan kapal Anda, hindari batu karang, dan kumpulkan koin untuk meraih skor tertinggi!",
  bg: ["#0ea5e9", "#0284c7"],        // warna latar tema lautan
  bestKey: "shipSimulatorBest",      // localStorage key untuk skor terbaik
};

/* ================= campaign · 100 level handcrafted, endless 101+ =================
   Bentuk baris LEVELS (data statis di file yang sama):
     name          nama misi
     target.score  skor yang harus dicapai sebelum waktu/nyawa habis
     timeLimitSec  batas waktu misi
     traffic       { spawnSec, coinPct, spreadMin, spreadMax } - kepadatan & sebaran spawn
     speedMul      pengali kecepatan jatuh rintangan
     speedRamp     tambahan kecepatan per spawn (kesulitan naik selama misi)
     lives         nyawa kapal
     mods          efek tambahan: "gold" (koin 30), "tailwind" (kapal lebih gesit),
                   "heavy" (radius tabrakan batu lebih besar)
     note          petunjuk singkat misi

   Koin campaign bernilai 20 poin (gold: 30) supaya target skor bisa dicapai
   dengan jumlah koin yang wajar. Semua level deterministik: spawn memakai RNG
   ber-seed dari nomor level (stream terpisah untuk tipe, lane batu, lane koin),
   jadi pola rintangan setiap level selalu sama dan bisa divalidasi. Target
   setiap level berada di bawah par reference-bot (lihat simulateReferenceRun),
   dan validasinya dijalankan lewat Node data check. Level 101+ dibuat oleh
   endlessLevelDef() dengan seed level yang sama. */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_KEY = "shipSimulatorCampaignV1";
const CAMPAIGN_SCHEMA = 1;
/* Progres pra-kampanye di-reset sekali supaya tidak bocor ke campaign baru. */
const LEGACY_PROGRESS_KEYS = ["shipSimulatorBest", "shipSimulatorProgress", "shipSimulatorLevel", "shipSimulatorUnlocked"];

const GAME = Object.freeze({
  W: 960, H: 540,
  SHIP_Y: 460,
  SHIP_SPEED: 0.8,
  HIT_RADIUS: 35,
  SPAWN_Y: -0.1,
  DESPAWN_Y: 1.2,
  BASE_SPEED: 0.3,
  MAX_SPEED: 1.2,
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const levelSeed = (n) => ((n * 2654435761) ^ 0x9e3779b9) >>> 0;

const lv = (name, targetScore, timeLimitSec, spawnSec, speedMul, speedRamp, coinPct, spread, lives, mods, note) => ({
  name,
  target: { score: targetScore },
  timeLimitSec,
  traffic: { spawnSec, coinPct, spreadMin: spread[0], spreadMax: spread[1] },
  speedMul,
  speedRamp,
  lives,
  mods: mods.slice(),
  note,
});

const LEVELS = [
  /* 1-10 · Pelayaran pertama: air tenang, spawn jarang, target kecil. */
  lv("Dermaga Tenang", 40, 38, 1.10, 0.85, 0.006, 36, [0.20, 0.80], 3, [], "Belajar kemudi: hindari karang, ambil koin."),
  lv("Air Dangkal", 45, 39, 1.08, 0.86, 0.006, 35, [0.18, 0.82], 3, [], "Arus pelan, ruang gerak lebar."),
  lv("Batu Pertama", 50, 40, 1.10, 0.85, 0.007, 34, [0.16, 0.84], 3, [], "Karang mulai turun lebih rapat."),
  lv("Koin Emas", 55, 40, 1.05, 0.90, 0.007, 40, [0.15, 0.85], 3, ["gold"], "Koin bernilai lebih besar; kejar saat aman."),
  lv("Arus Pelan", 58, 41, 1.04, 0.92, 0.007, 34, [0.14, 0.86], 3, [], "Jaga posisi tengah, jangan panik."),
  lv("Karang Ganda", 62, 42, 1.03, 0.94, 0.008, 33, [0.13, 0.87], 3, [], "Dua rintangan bisa datang berdekatan."),
  lv("Mercusuar", 66, 42, 1.06, 0.92, 0.008, 32, [0.12, 0.88], 3, [], "Tetap tenang saat karang lewat."),
  lv("Kabut Tipis", 70, 43, 1.08, 0.90, 0.008, 31, [0.11, 0.89], 3, [], "Spawn makin sering; prioritaskan menghindar."),
  lv("Ombak Pertama", 74, 44, 1.04, 0.96, 0.009, 30, [0.10, 0.90], 3, [], "Kecepatan mulai naik selama misi."),
  lv("Ujian Pelaut", 78, 44, 0.99, 1.02, 0.009, 30, [0.10, 0.90], 3, [], "Ujian akhir perairan tenang."),

  /* 11-20 · Selat sibuk: target naik, koin lebih penting. */
  lv("Selat Sibuk", 82, 48, 1.10, 0.90, 0.009, 36, [0.10, 0.90], 3, [], "Arus mulai ramai."),
  lv("Pasir Lepas", 85, 46, 1.04, 0.98, 0.010, 30, [0.09, 0.91], 3, [], "Jangan terpancing koin berbahaya."),
  lv("Karang Tajam", 88, 46, 0.96, 1.06, 0.010, 29, [0.09, 0.91], 3, [], "Rintangan lebih cepat, reaksi lebih pendek."),
  lv("Angin Laut", 91, 46, 0.98, 1.00, 0.010, 30, [0.08, 0.92], 3, ["tailwind"], "Kapal lebih gesit; manfaatkan."),
  lv("Terumbu", 94, 47, 0.94, 1.08, 0.011, 29, [0.08, 0.92], 3, [], "Terumbu menyebar hampir seluruh layar."),
  lv("Pelabuhan Ramai", 97, 47, 0.93, 1.08, 0.011, 30, [0.08, 0.92], 3, [], "Koin dan karang bercampur."),
  lv("Ombak Tinggi", 100, 48, 0.92, 1.10, 0.011, 29, [0.07, 0.93], 3, [], "Kecepatan jatuh mulai terasa."),
  lv("Batu Karang", 103, 48, 0.91, 1.10, 0.012, 28, [0.07, 0.93], 3, [], "Fokus ke jalur kosong."),
  lv("Koin Badai", 106, 49, 0.90, 1.12, 0.012, 33, [0.07, 0.93], 3, ["gold"], "Banyak koin; ambil yang aman."),
  lv("Penjaga Selat", 110, 49, 0.96, 1.06, 0.012, 30, [0.07, 0.93], 3, [], "Tutup sepuluh level pertama."),

  /* 21-30 · Laut lepas: spawn lebih padat, variasi modifier. */
  lv("Laut Lepas", 113, 50, 0.89, 1.14, 0.012, 30, [0.07, 0.93], 3, [], "Tidak ada tepi aman; terus bergerak."),
  lv("Deru Ombak", 116, 50, 0.88, 1.14, 0.013, 29, [0.06, 0.94], 3, [], "Rapatkan pembacaan rintangan."),
  lv("Karang Berduri", 119, 51, 0.87, 1.16, 0.013, 29, [0.06, 0.94], 3, ["heavy"], "Batu lebih besar; beri jarak ekstra."),
  lv("Kabut Tebal", 122, 51, 0.92, 1.10, 0.013, 28, [0.06, 0.94], 3, [], "Kecepatan naik lebih cepat."),
  lv("Arus Deras", 125, 52, 0.85, 1.18, 0.014, 29, [0.06, 0.94], 3, ["tailwind"], "Kapal gesit melawan arus deras."),
  lv("Pulau Kecil", 128, 52, 0.85, 1.18, 0.014, 30, [0.05, 0.95], 3, [], "Spawn selebar layar."),
  lv("Badai Koin", 131, 53, 0.84, 1.20, 0.014, 34, [0.05, 0.95], 3, ["gold"], "Koin banyak, karang tetap ancaman."),
  lv("Mercusuar Tua", 134, 53, 0.83, 1.20, 0.015, 28, [0.05, 0.95], 3, [], "Jaga ritme, jangan berhenti."),
  lv("Gelombang Tiga", 137, 54, 0.88, 1.16, 0.015, 28, [0.05, 0.95], 3, [], "Tiga rintangan aktif bisa bersamaan."),
  lv("Kapten Muda", 140, 54, 0.82, 1.22, 0.015, 30, [0.05, 0.95], 3, [], "Naik level dari pelaut ke kapten."),

  /* 31-40 · Perairan karang: tekanan menengah. */
  lv("Perairan Karang", 143, 56, 0.98, 1.06, 0.015, 29, [0.05, 0.95], 3, [], "Karang lebih cepat dari awak baru."),
  lv("Ngarai Laut", 146, 55, 0.80, 1.24, 0.016, 28, [0.04, 0.96], 3, [], "Jalur aman makin sempit."),
  lv("Batu Bergulir", 149, 56, 0.79, 1.26, 0.016, 28, [0.04, 0.96], 3, [], "Antisipasi arah jatuh."),
  lv("Karang Hitam", 152, 56, 0.78, 1.26, 0.016, 27, [0.04, 0.96], 3, ["heavy"], "Radius tabrakan batu lebih besar."),
  lv("Arus Balik", 155, 57, 0.78, 1.28, 0.017, 29, [0.04, 0.96], 3, ["tailwind"], "Gesit, tapi rintangan juga cepat."),
  lv("Pesisir Barat", 158, 57, 0.77, 1.28, 0.017, 28, [0.04, 0.96], 3, [], "Jaga sisi kiri bila perlu."),
  lv("Pesisir Timur", 161, 58, 0.76, 1.30, 0.017, 28, [0.04, 0.96], 3, [], "Jaga sisi kanan bila perlu."),
  lv("Koin Karang", 164, 58, 0.76, 1.30, 0.018, 33, [0.04, 0.96], 3, ["gold"], "Koin di antara karang."),
  lv("Samudra Luas", 167, 59, 0.80, 1.26, 0.018, 28, [0.03, 0.97], 3, [], "Hampir seluruh layar jadi arena."),
  lv("Ujian Tengah", 170, 59, 0.75, 1.32, 0.018, 30, [0.03, 0.97], 3, [], "Setengah perjalanan campaign."),

  /* 41-50 · Palung dalam: target dan tempo naik stabil. */
  lv("Palung Dalam", 173, 60, 0.74, 1.34, 0.018, 29, [0.03, 0.97], 3, [], "Kedalaman menuntut fokus."),
  lv("Batu Tersembunyi", 176, 60, 0.73, 1.34, 0.019, 28, [0.03, 0.97], 3, [], "Perhatikan rintangan dari tepi."),
  lv("Arus Bawah", 179, 61, 0.72, 1.36, 0.019, 28, [0.03, 0.97], 3, [], "Kecepatan dasar lebih tinggi."),
  lv("Karang Dalam", 182, 61, 0.78, 1.28, 0.019, 27, [0.03, 0.97], 3, ["heavy"], "Beri jarak lebih dari biasanya."),
  lv("Koin Tenggelam", 185, 62, 0.71, 1.38, 0.020, 33, [0.03, 0.97], 3, ["gold"], "Kejar koin, hindari batu."),
  lv("Gua Laut", 188, 62, 0.70, 1.38, 0.020, 28, [0.02, 0.98], 3, [], "Ruang selebar layar penuh."),
  lv("Ombak Dalam", 191, 63, 0.70, 1.40, 0.020, 28, [0.02, 0.98], 3, [], "Ritme cepat; tetap tenang."),
  lv("Batu Naga", 194, 63, 0.69, 1.40, 0.021, 27, [0.02, 0.98], 3, [], "Rintangan rapat beruntun."),
  lv("Laut Gelap", 197, 64, 0.68, 1.42, 0.021, 28, [0.02, 0.98], 3, [], "Kesulitan menengah tinggi."),
  lv("Kapten Sepuh", 200, 64, 0.68, 1.42, 0.021, 30, [0.02, 0.98], 3, [], "Lima puluh level terlampaui."),

  /* 51-60 · Samudra badai: mulai sulit. */
  lv("Samudra Badai", 203, 65, 0.67, 1.44, 0.021, 29, [0.02, 0.98], 3, [], "Badai pertama dari sepuluh."),
  lv("Petir Laut", 206, 65, 0.66, 1.44, 0.022, 28, [0.02, 0.98], 3, [], "Reaksi cepat diperlukan."),
  lv("Karang Kilat", 209, 66, 0.66, 1.46, 0.022, 28, [0.02, 0.98], 3, [], "Batu datang lebih cepat."),
  lv("Angin Puyuh", 212, 66, 0.65, 1.46, 0.022, 29, [0.02, 0.98], 3, ["tailwind"], "Gesit tapi arena padat."),
  lv("Batu Es", 215, 67, 0.64, 1.48, 0.023, 27, [0.02, 0.98], 3, ["heavy"], "Radius tabrakan ekstra besar."),
  lv("Koin Badai II", 218, 67, 0.64, 1.48, 0.023, 34, [0.02, 0.98], 3, ["gold"], "Peluang koin tinggi."),
  lv("Lautan Marah", 221, 68, 0.63, 1.50, 0.023, 28, [0.02, 0.98], 3, [], "Jangan lawan arus; ikuti celah."),
  lv("Karang Raksasa", 224, 68, 0.63, 1.50, 0.024, 27, [0.02, 0.98], 3, [], "Ukuran bukan masalah; posisi yang penting."),
  lv("Ombak Uni", 227, 69, 0.62, 1.52, 0.024, 28, [0.02, 0.98], 3, [], "Satu kesalahan bisa fatal."),
  lv("Pelaut Ulung", 230, 69, 0.62, 1.52, 0.024, 30, [0.02, 0.98], 3, [], "Enam puluh level terlampaui."),

  /* 61-70 · Segitiga Bermuda: tekanan tinggi. */
  lv("Segitiga Bermuda", 233, 70, 0.61, 1.54, 0.024, 29, [0.02, 0.98], 3, [], "Mulai tingkat sulit."),
  lv("Hilang Arah", 236, 70, 0.66, 1.48, 0.025, 28, [0.02, 0.98], 3, [], "Fokus ke jalur kosong terdekat."),
  lv("Batu Magnet", 239, 71, 0.66, 1.48, 0.025, 28, [0.02, 0.98], 3, [], "Jangan menempel ke tepi."),
  lv("Karang Bersilang", 242, 71, 0.65, 1.50, 0.025, 27, [0.02, 0.98], 3, [], "Rintangan lintas jalur."),
  lv("Arus Maut", 245, 72, 0.59, 1.58, 0.026, 29, [0.02, 0.98], 3, ["tailwind"], "Kecepatan kapal membantu."),
  lv("Koin Hilang", 248, 72, 0.59, 1.58, 0.026, 33, [0.02, 0.98], 3, ["gold"], "Koin bernilai tinggi di tengah bahaya."),
  lv("Batu Terkutuk", 251, 73, 0.58, 1.60, 0.026, 27, [0.02, 0.98], 3, ["heavy"], "Hindari batu besar."),
  lv("Lautan Hitam", 254, 73, 0.63, 1.54, 0.027, 28, [0.02, 0.98], 3, [], "Kecepatan jatuh tinggi."),
  lv("Ombak Terakhir", 257, 74, 0.63, 1.54, 0.027, 28, [0.02, 0.98], 3, [], "Tahan sampai target."),
  lv("Laksamana", 260, 74, 0.57, 1.62, 0.027, 30, [0.02, 0.98], 3, [], "Tujuh puluh level terlampaui."),

  /* 71-80 · Lautan es: presisi, target tinggi. */
  lv("Lautan Es", 263, 75, 0.63, 1.56, 0.027, 29, [0.02, 0.98], 3, [], "Permukaan licin; gerak tegas."),
  lv("Batu Beku", 266, 75, 0.62, 1.56, 0.028, 28, [0.02, 0.98], 3, [], "Rintangan rapat."),
  lv("Kabut Es", 269, 76, 0.62, 1.58, 0.028, 28, [0.02, 0.98], 3, [], "Waktu makin sempit."),
  lv("Koin Salju", 272, 76, 0.56, 1.66, 0.028, 34, [0.02, 0.98], 3, ["gold"], "Koin sebagai kompensasi."),
  lv("Arus Beku", 275, 77, 0.56, 1.68, 0.029, 29, [0.02, 0.98], 3, ["tailwind"], "Gesit di air beku."),
  lv("Gunung Es", 278, 77, 0.55, 1.68, 0.029, 27, [0.02, 0.98], 3, ["heavy"], "Batu es besar; jaga jarak."),
  lv("Badai Salju", 281, 78, 0.55, 1.70, 0.029, 28, [0.02, 0.98], 3, [], "Konsentrasi penuh."),
  lv("Palung Beku", 284, 78, 0.55, 1.70, 0.030, 28, [0.02, 0.98], 3, [], "Kecepatan puncak mendekat."),
  lv("Ombak Es", 287, 79, 0.60, 1.64, 0.030, 28, [0.02, 0.98], 3, [], "Hampir di batas kecepatan."),
  lv("Kapten Es", 290, 79, 0.54, 1.72, 0.030, 30, [0.02, 0.98], 3, [], "Delapan puluh level terlampaui."),

  /* 81-90 · Gerbang badai: level sulit dengan target besar. */
  lv("Gerbang Badai", 293, 80, 0.54, 1.74, 0.030, 29, [0.02, 0.98], 3, [], "Gerbang menuju akhir campaign."),
  lv("Petir Merah", 296, 80, 0.54, 1.74, 0.031, 28, [0.02, 0.98], 3, [], "Reaksi tanpa ragu."),
  lv("Batu Api", 299, 81, 0.54, 1.76, 0.031, 28, [0.02, 0.98], 3, [], "Rintangan cepat beruntun."),
  lv("Koin Api", 302, 81, 0.53, 1.76, 0.031, 34, [0.02, 0.98], 3, ["gold"], "Ambil koin saat celah."),
  lv("Angin Ribut", 305, 82, 0.53, 1.78, 0.032, 29, [0.02, 0.98], 3, ["tailwind"], "Kecepatan ekstra."),
  lv("Batu Raksasa", 308, 82, 0.58, 1.70, 0.032, 27, [0.02, 0.98], 3, ["heavy"], "Radius besar, celah kecil."),
  lv("Lautan Merah", 311, 83, 0.53, 1.80, 0.032, 28, [0.02, 0.98], 3, [], "Tekanan tinggi."),
  lv("Ombak Neraka", 314, 83, 0.57, 1.72, 0.033, 28, [0.02, 0.98], 3, [], "Hampir puncak kesulitan."),
  lv("Karang Terakhir", 317, 84, 0.62, 1.66, 0.033, 28, [0.02, 0.98], 3, [], "Karang terakhir sebelum finale."),
  lv("Sembilan Puluh", 320, 86, 0.58, 1.72, 0.033, 30, [0.02, 0.98], 3, [], "Sepuluh level terakhir."),

  /* 91-100 · Finale: semua mekanik bercampur, target puncak. */
  lv("Badai Sempurna", 323, 85, 0.52, 1.84, 0.033, 29, [0.02, 0.98], 3, [], "Finale dimulai."),
  lv("Koin Terakhir", 326, 85, 0.51, 1.84, 0.034, 34, [0.02, 0.98], 3, ["gold"], "Koin terakhir di badai."),
  lv("Arus Puncak", 329, 86, 0.51, 1.86, 0.034, 29, [0.02, 0.98], 3, ["tailwind"], "Kapal dan arus sama cepat."),
  lv("Batu Mahkota", 332, 86, 0.51, 1.86, 0.034, 27, [0.02, 0.98], 3, ["heavy"], "Batu mahkota; hindari dengan lebar."),
  lv("Lautan Puncak", 335, 87, 0.51, 1.88, 0.035, 28, [0.02, 0.98], 3, [], "Puncak kecepatan dasar."),
  lv("Ombak Mahkota", 338, 87, 0.60, 1.72, 0.035, 28, [0.02, 0.98], 3, [], "Jangan lengah satu detik pun."),
  lv("Karang Mahkota", 341, 88, 0.50, 1.90, 0.035, 28, [0.02, 0.98], 3, [], "Karang paling rapat."),
  lv("Koin Mahkota", 344, 88, 0.50, 1.90, 0.035, 35, [0.02, 0.98], 3, ["gold"], "Peluang terakhir menambah skor."),
  lv("Lautan Terakhir", 347, 89, 0.50, 1.92, 0.036, 29, [0.02, 0.98], 3, [], "Satu level menuju puncak."),
  lv("Raja Laut", 350, 90, 0.49, 1.92, 0.036, 30, [0.02, 0.98], 3, [], "Level 100: taklukkan lautan."),
];
LEVELS.forEach((level, index) => { level.id = index + 1; });

/* ================= progress ================= */

function freshCampaign() {
  return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, clears: 0 };
}

function clearLegacyProgress() {
  try {
    if (localStorage.getItem(CAMPAIGN_KEY)) return; // campaign sudah punya progres
    for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
  } catch (e) { /* storage diblokir */ }
}

function loadCampaign() {
  try {
    const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
    if (raw && raw.schemaVersion === CAMPAIGN_SCHEMA) {
      return {
        schemaVersion: CAMPAIGN_SCHEMA,
        unlocked: Math.max(1, Math.min(CAMPAIGN_TOTAL + 9999, Math.floor(Number(raw.unlocked)) || 1)),
        bestLevel: Math.max(0, Math.min(CAMPAIGN_TOTAL + 9999, Math.floor(Number(raw.bestLevel)) || 0)),
        bestScore: Math.max(0, Math.floor(Number(raw.bestScore)) || 0),
        clears: Math.max(0, Math.floor(Number(raw.clears)) || 0),
      };
    }
  } catch (e) { /* data korup / storage diblokir */ }
  /* Progres lama tidak pernah dipakai ulang diam-diam. */
  return freshCampaign();
}

function saveCampaign(progress) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.min(CAMPAIGN_TOTAL + 9999, progress.unlocked | 0 || 1)),
      bestLevel: Math.max(0, Math.min(CAMPAIGN_TOTAL + 9999, progress.bestLevel | 0)),
      bestScore: Math.max(0, progress.bestScore | 0),
      clears: Math.max(0, progress.clears | 0),
    }));
    /* Kartu game tetap punya angka "best" yang berasal dari campaign. */
    localStorage.setItem(META.bestKey, String(Math.max(0, progress.bestScore | 0)));
  } catch (e) { /* storage diblokir */ }
}

/* ================= level config ================= */

const MOD_EFFECTS = Object.freeze({
  gold: { coinValue: 30 },
  tailwind: { shipSpeed: 0.92 },
  heavy: { hitRadius: 42 },
});

function modEffects(mods = []) {
  const effects = { coinValue: 20, shipSpeed: GAME.SHIP_SPEED, hitRadius: GAME.HIT_RADIUS };
  for (const mod of mods) Object.assign(effects, MOD_EFFECTS[mod] || {});
  return effects;
}

function configFromDef(def) {
  const effects = modEffects(def.mods);
  const baseSpeed = GAME.BASE_SPEED * def.speedMul;
  return {
    targetScore: def.target.score,
    timeLimit: def.timeLimitSec,
    spawnSec: def.traffic.spawnSec,
    coinPct: def.traffic.coinPct,
    spreadMin: def.traffic.spreadMin,
    spreadMax: def.traffic.spreadMax,
    baseSpeed,
    speedRamp: def.speedRamp,
    maxSpeed: Math.min(GAME.MAX_SPEED, baseSpeed + 0.85),
    shipSpeed: effects.shipSpeed,
    hitRadius: effects.hitRadius,
    coinValue: effects.coinValue,
    lives: def.lives || 3,
  };
}

/* Generator endless 101+: memakai seed level yang sama, lalu divalidasi dengan
   reference-bot. Kalau bot tidak bisa clear, target diturunkan dan traffic
   dilonggarkan bertahap - jadi level 101+ tidak pernah mustahil. */
const endlessCache = new Map();
function endlessLevelDef(levelNum) {
  const n = Math.max(CAMPAIGN_TOTAL + 1, levelNum | 0);
  if (endlessCache.has(n)) return endlessCache.get(n);
  const tier = n - CAMPAIGN_TOTAL;
  const seed = levelSeed(n) ^ 0x5bd1e995;
  const r = mulberry32(seed);
  const def = {
    id: n,
    name: "Endless " + tier,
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
  };
  for (let attempt = 0; attempt < 10; attempt++) {
    const run = simulateReferenceRun(def, n);
    if (run.cleared && run.lives > 0) break;
    def.target.score = Math.max(30, Math.floor(def.target.score * 0.85));
    def.traffic.spawnSec = Math.min(1.05, def.traffic.spawnSec + 0.02);
    def.speedMul = Math.max(0.95, def.speedMul * 0.97);
  }
  endlessCache.set(n, def);
  return def;
}

function getLevelDef(levelNum) {
  const n = Math.max(1, Math.min(CAMPAIGN_TOTAL + 9999, levelNum | 0 || 1));
  if (n <= CAMPAIGN_TOTAL) return LEVELS[n - 1];
  return endlessLevelDef(n);
}

/* ================= campaign run (dipakai game + reference bot) ================= */

function createCampaignRun(def, levelNum) {
  const cfg = configFromDef(def);
  const seed = levelSeed(levelNum);
  return {
    level: levelNum,
    def,
    cfg,
    seed,
    rngs: {
      type: mulberry32(seed ^ 0x9e3779b9),
      rock: mulberry32(seed ^ 0x85ebca6b),
      coin: mulberry32(seed ^ 0xc2b2ae35),
    },
    shipX: 0.5,
    obstacles: [],
    score: 0,
    coins: 0,
    lives: cfg.lives,
    isGameOver: false,
    isWin: false,
    paused: false,
    spawnAcc: 0,
    speed: cfg.baseSpeed,
    nextObstacleId: 0,
    playerInput: { left: false, right: false },
    elapsed: 0,
  };
}

function spawnCampaignObstacle(run) {
  const isCoin = run.rngs.type() < run.cfg.coinPct / 100;
  const { spreadMin, spreadMax } = run.cfg;
  let x = spreadMin + run.rngs.rock() * (spreadMax - spreadMin);
  if (isCoin) {
    /* Koin dicari di posisi paling aman dari batu yang sedang turun supaya
       adil untuk pemain (dan reference bot). Tetap deterministik. */
    let bestX = x;
    let bestGap = -1;
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = spreadMin + run.rngs.coin() * (spreadMax - spreadMin);
      let gap = Infinity;
      for (const obs of run.obstacles) {
        if (obs.type !== "rock") continue;
        gap = Math.min(gap, Math.abs(obs.x - candidate) + Math.abs(obs.y - GAME.SPAWN_Y) * 0.15);
      }
      if (gap > bestGap) { bestGap = gap; bestX = candidate; }
    }
    x = bestX;
  }
  run.obstacles.push({
    x,
    y: GAME.SPAWN_Y,
    type: isCoin ? "coin" : "rock",
    id: run.nextObstacleId++,
  });
  run.speed = Math.min(run.cfg.maxSpeed, run.speed + run.cfg.speedRamp);
  run.score += 1; // poin bertahan hidup, sama seperti versi endless lama
}

function stepCampaign(run, dt, input) {
  if (!run || run.isGameOver || run.isWin || run.paused) return;
  const speed = run.cfg.shipSpeed;
  if (input?.left) run.shipX = Math.max(0.05, run.shipX - speed * dt);
  if (input?.right) run.shipX = Math.min(0.95, run.shipX + speed * dt);

  run.elapsed += dt;
  const fall = run.speed * dt;
  const hitRadiusSq = run.cfg.hitRadius * run.cfg.hitRadius;
  run.obstacles = run.obstacles.filter((obs) => {
    obs.y += fall;
    const dx = (run.shipX - obs.x) * GAME.W;
    const dy = GAME.SHIP_Y - obs.y * GAME.H;
    if (dx * dx + dy * dy < hitRadiusSq) {
      if (obs.type === "rock") {
        run.lives -= 1;
        if (run.lives <= 0) run.isGameOver = true;
      } else {
        run.score += run.cfg.coinValue;
        run.coins += 1;
      }
      return false;
    }
    return obs.y < GAME.DESPAWN_Y;
  });

  run.spawnAcc += dt;
  while (run.spawnAcc >= run.cfg.spawnSec) {
    run.spawnAcc -= run.cfg.spawnSec;
    spawnCampaignObstacle(run);
  }

  if (!run.isGameOver) {
    if (!run.ignoreTarget && run.score >= run.cfg.targetScore) run.isWin = true;
    else if (run.elapsed >= run.cfg.timeLimit) run.isGameOver = true;
  }
}

/* Reference bot: nilai tiap arah dari jarak proyeksi ke batu saat batu melewati
   kapal, lalu kejar koin saat aman. Dipakai untuk memastikan target level di
   bawah par dan generator endless tidak mustahil. */
function botInput(run) {
  const shipY = GAME.SHIP_Y / GAME.H;
  const fallSpeed = Math.max(0.05, run.speed);
  const threats = [];
  for (const obs of run.obstacles) {
    if (obs.type !== "rock" || obs.y > shipY) continue;
    const tHit = (shipY - obs.y) / fallSpeed;
    if (tHit <= 2.2) threats.push({ x: obs.x, t: tHit });
  }

  let coinDir = 0;
  let bestCoin = null;
  let bestCoinDist = Infinity;
  for (const obs of run.obstacles) {
    if (obs.type !== "coin" || obs.y > shipY) continue;
    const tHit = (shipY - obs.y) / fallSpeed;
    const reach = Math.abs(obs.x - run.shipX) / run.cfg.shipSpeed;
    if (reach > tHit + 0.35) continue;
    const dist = Math.abs(obs.x - run.shipX) + obs.y * 0.05;
    if (dist < bestCoinDist) { bestCoinDist = dist; bestCoin = obs; }
  }
  if (bestCoin) coinDir = Math.sign(bestCoin.x - run.shipX) || 0;

  let dir = 0;
  if (threats.length) {
    let bestPenalty = Infinity;
    for (const candidate of [-1, 0, 1]) {
      let penalty = Math.abs(candidate) * 0.0005;
      if (coinDir && candidate === coinDir) penalty -= 0.0002;
      for (const threat of threats) {
        const projected = clamp(
          run.shipX + candidate * run.cfg.shipSpeed * threat.t,
          0.05, 0.95,
        );
        const gap = Math.abs(projected - threat.x);
        const safe = 0.09;
        if (gap < safe) penalty += (safe - gap) / Math.max(0.15, threat.t);
      }
      if (penalty < bestPenalty - 1e-9) { bestPenalty = penalty; dir = candidate; }
    }
  } else if (coinDir) {
    dir = coinDir;
  } else {
    dir = Math.sign(0.5 - run.shipX) || 0;
  }
  return { left: dir < 0, right: dir > 0 };
}

function simulateReferenceRun(def, levelNum = def.id || 1, { stopAtTarget = true } = {}) {
  const run = createCampaignRun(def, levelNum);
  run.ignoreTarget = !stopAtTarget;
  const dt = 1 / 60;
  const maxSteps = Math.ceil((run.cfg.timeLimit + 2) * 60);
  let steps = 0;
  let reachedTargetAt = null;
  while (!run.isWin && !run.isGameOver && steps < maxSteps) {
    stepCampaign(run, dt, botInput(run));
    if (reachedTargetAt === null && run.score >= run.cfg.targetScore) reachedTargetAt = run.elapsed;
    steps += 1;
  }
  return {
    cleared: run.isWin,
    score: run.score,
    target: run.cfg.targetScore,
    lives: run.lives,
    coins: run.coins,
    elapsed: run.elapsed,
    survived: run.elapsed,
    reachedTargetAt,
  };
}

/* ================= mount ================= */

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  let animationFrameId = null;
  let lastTime = 0;

  const progress = online ? null : loadCampaign();
  if (!online) clearLegacyProgress();
  let modal = null;

  const ui = createGameShell(root, {
    prefix: "ship-simulator",
    category,
    board: { type: "canvas", width: 960, height: 540 },
    hud: {
      hiddenChips: online ? ["level", "best", "wave", "hp"] : ["wave", "hp"],
      values: {
        level: online ? 1 : (progress?.unlocked || 1),
        score: 0,
        best: online ? 0 : (progress?.bestScore || 0),
      },
    },
    info: online
      ? [
        { key: "score", label: "Skor" },
        { key: "lives", label: "Nyawa" },
      ]
      : [
        { key: "target", label: "Target" },
        { key: "time", label: "Waktu" },
        { key: "lives", label: "Nyawa" },
      ],
    controls: [
      { action: "left", label: "Kiri" },
      { action: "right", label: "Kanan" },
      { action: "restart", label: "Ulang" },
    ],
    overlays: {
      help: {
        title: "Cara Bermain",
        sections: [
          {
            title: "Aturan",
            items: [
              "Gunakan tombol Kiri/Kanan di layar atau tombol A/D dan panah keyboard untuk menggerakkan kapal.",
              "Hindari batu karang yang jatuh dari atas. Setiap tabrakan mengurangi satu nyawa.",
              "Kumpulkan koin untuk menambah skor. Bertahan hidup juga menambah skor.",
              "Campaign punya 100 level handcrafted. Capai target skor sebelum waktu atau nyawa habis.",
              "Setelah level 100, level 101+ dilanjutkan dengan misi endless hasil generator.",
            ],
          },
          {
            title: "Kontrol",
            items: [
              "A/D atau panah kiri/kanan: kemudi kapal.",
              "H: buka/tutup bantuan · P: jeda · R: ulangi level · Esc: tutup panel.",
            ],
          },
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
      pause: {
        title: "Jeda",
        body: "<p>Permainan dijeda. Tekan P atau Resume untuk melanjutkan.</p>",
        primary: "Resume",
        primaryAction: "resume",
      },
      result: {
        title: "Hasil Misi",
        body: '<p data-result-text></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" data-result-note></span>' +
          '<div class="gui-actions">' +
          '<button class="gui-btn gui-primary" type="button" data-next-level>Next level</button>' +
          '<button class="gui-btn" type="button" data-retry>Retry</button>' +
          '</div></div>',
      },
    },
  });

  const resultOverlay = root.querySelector('[data-ov="result"]');
  const resultTitle = resultOverlay?.querySelector("h3");
  const resultText = resultOverlay?.querySelector("[data-result-text]");
  const resultNote = resultOverlay?.querySelector("[data-result-note]");
  const nextButton = resultOverlay?.querySelector("[data-next-level]");
  const retryButton = resultOverlay?.querySelector("[data-retry]");

  const setHud = (key, value) => {
    const node = root.querySelector(`[data-hud="${key}"]`);
    if (node) node.textContent = value;
  };

  function getInitialState() {
    return {
      shipX: 0.5,
      obstacles: [],
      score: 0,
      lives: 3,
      isGameOver: false,
      lastSpawnTime: 0,
      speed: 0.3, // kecepatan jatuh rintangan (proporsi layar per detik)
      nextObstacleId: 0,
      playerInput: { left: false, right: false },
    };
  }

  function updateInfoPanel() {
    if (!state) return;
    setHud("score", state.score);
    setHud("lives", state.lives);
    if (state.cfg) {
      setHud("level", state.level);
      setHud("target", state.cfg.targetScore);
      setHud("time", Math.max(0, Math.ceil(state.cfg.timeLimit - state.elapsed)));
    }
  }

  function drawShip(ctx, shipX, shipY) {
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath();
    ctx.ellipse(shipX, shipY + 25, 25, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(shipX, shipY - 30);
    ctx.lineTo(shipX - 20, shipY + 20);
    ctx.lineTo(shipX + 20, shipY + 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.moveTo(shipX, shipY - 15);
    ctx.lineTo(shipX - 8, shipY + 10);
    ctx.lineTo(shipX + 8, shipY + 10);
    ctx.closePath();
    ctx.fill();
  }

  function render() {
    const canvas = root.querySelector('[data-board] canvas');
    if (!canvas || !state) return;
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;

    ctx.fillStyle = "#0ea5e9";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
    ctx.lineWidth = 2;
    const time = performance.now() / 1000;
    for (let i = 0; i < 15; i++) {
      const y = ((time * 40 + i * 40) % height);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const shipX = state.shipX * width;
    const shipY = height - 80;
    drawShip(ctx, shipX, shipY);

    for (const obs of state.obstacles) {
      const x = obs.x * width;
      const y = obs.y * height;
      if (obs.type === "rock") {
        ctx.fillStyle = "#64748b";
        ctx.beginPath();
        ctx.arc(x, y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#475569";
        ctx.beginPath();
        ctx.arc(x - 6, y - 6, 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (obs.type === "coin") {
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath();
        ctx.arc(x, y, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("$", x, y + 1);
      }
    }

    /* HUD canvas (backup bila panel info tidak ter-render). */
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`Skor: ${state.score}`, 20, 20);
    ctx.fillText(`Nyawa: ${"\u2764".repeat(Math.max(0, state.lives))}`, 20, 50);
    if (state.cfg) {
      ctx.font = "bold 18px sans-serif";
      ctx.fillText(`Level ${state.level} · Target ${state.cfg.targetScore} · ${Math.max(0, Math.ceil(state.cfg.timeLimit - state.elapsed))}s`, 20, 82);
      const barW = 220;
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(20, 108, barW, 8);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(20, 108, barW * Math.min(1, state.score / state.cfg.targetScore), 8);
      if (state.elapsed < 2) {
        ctx.textAlign = "center";
        ctx.font = "bold 30px sans-serif";
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.fillText(`Level ${state.level} · ${state.def.name}`, width / 2, height / 2 - 40);
        ctx.font = "18px sans-serif";
        ctx.fillText(state.def.note || "", width / 2, height / 2);
      }
    }

    if (state.isGameOver || state.isWin) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 48px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.isWin ? "LEVEL CLEAR" : "GAME OVER", width / 2, height / 2 - 30);
      ctx.font = "28px sans-serif";
      ctx.fillText(`Skor Akhir: ${state.score}`, width / 2, height / 2 + 20);
    }

    updateInfoPanel();
  }

  function updateLegacy(dt) {
    const shipSpeed = 0.8 * dt;
    if (state.playerInput?.left) state.shipX = Math.max(0.05, state.shipX - shipSpeed);
    if (state.playerInput?.right) state.shipX = Math.min(0.95, state.shipX + shipSpeed);

    const obsSpeed = state.speed * dt;
    state.obstacles = state.obstacles.filter((obs) => {
      obs.y += obsSpeed;
      const shipPixelX = state.shipX * 960;
      const shipPixelY = 540 - 80;
      const obsPixelX = obs.x * 960;
      const obsPixelY = obs.y * 540;
      const dist = Math.sqrt((shipPixelX - obsPixelX) ** 2 + (shipPixelY - obsPixelY) ** 2);
      if (dist < 35) {
        if (obs.type === "rock") {
          state.lives -= 1;
          if (state.lives <= 0) {
            state.isGameOver = true;
            const currentBest = parseInt(localStorage.getItem(META.bestKey) || "0", 10);
            if (state.score > currentBest) localStorage.setItem(META.bestKey, state.score.toString());
          }
          return false;
        } else if (obs.type === "coin") {
          state.score += 10;
          return false;
        }
      }
      return obs.y < 1.2;
    });

    state.lastSpawnTime += dt;
    if (state.lastSpawnTime > 1.0) {
      state.lastSpawnTime = 0;
      const isCoin = Math.random() < 0.3;
      state.obstacles.push({
        x: 0.1 + Math.random() * 0.8,
        y: -0.1,
        type: isCoin ? "coin" : "rock",
        id: state.nextObstacleId++,
      });
      state.speed = Math.min(1.2, state.speed + 0.015);
      if (!state.isGameOver) state.score += 1;
    }
  }

  function update(dt) {
    if (!state || state.isGameOver || state.isWin || state.paused) return;
    if (state.cfg) {
      const wasWin = state.isWin;
      const wasOver = state.isGameOver;
      stepCampaign(state, dt, state.playerInput);
      if (!wasWin && state.isWin) finishCampaign(true);
      else if (!wasOver && state.isGameOver) finishCampaign(false);
    } else {
      updateLegacy(dt);
    }
  }

  function publish() {
    render();
    if (online && room?.isHost) {
      room.publishState(state).catch(console.warn);
    }
  }

  function applyAction(action, actor) {
    if (!state) return;
    if (action.type === "move") {
      state.playerInput = state.playerInput || {};
      state.playerInput[action.dir] = action.active;
    } else if (action.type === "restart") {
      if (state.cfg) {
        restartLevel();
      } else if (state.isGameOver) {
        Object.assign(state, getInitialState());
      }
    }
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, 0);
  }

  function gameLoop() {
    if (!state) return;
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    if (online && room?.isHost) {
      update(dt);
      publish();
    } else if (!online) {
      update(dt);
      render();
    }

    animationFrameId = requestAnimationFrame(gameLoop);
  }

  /* ================= campaign flow ================= */

  function startLevel(levelNum) {
    const n = Math.max(1, Math.min(CAMPAIGN_TOTAL + 9999, levelNum | 0 || 1));
    const def = getLevelDef(n);
    state = createCampaignRun(def, n);
    setModal(null);
    ui.hide("result");
    setHud("level", n);
    setHud("target", state.cfg.targetScore);
    setHud("time", state.cfg.timeLimit);
    setHud("lives", state.lives);
    setHud("score", 0);
  }

  function restartLevel() {
    if (!state?.cfg) return;
    startLevel(state.level);
  }

  function nextLevel() {
    if (!state?.cfg) return;
    startLevel(state.level + 1);
  }

  function finishCampaign(win) {
    if (!state?.cfg) return;
    if (win) {
      progress.unlocked = Math.max(progress.unlocked, Math.min(CAMPAIGN_TOTAL + 9999, state.level + 1));
      progress.bestLevel = Math.max(progress.bestLevel, state.level);
      progress.clears += 1;
    }
    progress.bestScore = Math.max(progress.bestScore, state.score);
    saveCampaign(progress);
    setHud("best", progress.bestScore);
    showResult(win);
  }

  function showResult(win) {
    if (!resultOverlay) return;
    const last = state.level === CAMPAIGN_TOTAL;
    const endless = state.level > CAMPAIGN_TOTAL;
    const title = win
      ? last ? "Campaign selesai!" : endless ? `Endless ${state.level - CAMPAIGN_TOTAL} clear` : `Level ${state.level} clear`
      : "Misi gagal";
    if (resultTitle) resultTitle.textContent = title;
    if (resultText) {
      resultText.textContent = win
        ? `Target ${state.cfg.targetScore} tercapai dengan skor ${state.score} · sisa ${Math.max(0, Math.ceil(state.cfg.timeLimit - state.elapsed))}s · nyawa ${state.lives}.`
        : `Skor ${state.score} dari target ${state.cfg.targetScore}. Coba lagi atau ulangi misi.`;
    }
    if (resultNote) {
      resultNote.textContent = win
        ? (last ? "Level 100 selesai. Level 101+ lanjut dengan misi endless." : "Progres tersimpan. Lanjut ke level berikutnya.")
        : "Progres tidak bertambah sampai misi berhasil.";
    }
    if (nextButton) {
      nextButton.hidden = !win;
      nextButton.textContent = last ? "Mulai endless" : "Next level";
    }
    if (retryButton) retryButton.hidden = false;
    ui.show("result");
  }

  function setModal(name) {
    if (name === "pause" && (online || !state?.cfg || state.isWin || state.isGameOver)) return;
    modal = name;
    ui.hide("help");
    ui.hide("pause");
    if (name) ui.show(name);
    if (!online && state?.cfg && !state.isWin && !state.isGameOver) {
      state.paused = Boolean(name);
    }
  }

  /* ================= event listeners ================= */

  function handleKeyDown(e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      submitAction({ type: "move", dir: "left", active: true });
    }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      submitAction({ type: "move", dir: "right", active: true });
    }
    if (online) return;
    if (e.key === "h" || e.key === "H") setModal(modal === "help" ? null : "help");
    else if (e.key === "p" || e.key === "P") setModal(modal === "pause" ? null : "pause");
    else if (e.key === "r" || e.key === "R") restartLevel();
    else if (e.key === "Escape") setModal(null);
  }

  function handleKeyUp(e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      submitAction({ type: "move", dir: "left", active: false });
    }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      submitAction({ type: "move", dir: "right", active: false });
    }
  }

  const handleLeftDown = () => submitAction({ type: "move", dir: "left", active: true });
  const handleLeftUp = () => submitAction({ type: "move", dir: "left", active: false });
  const handleRightDown = () => submitAction({ type: "move", dir: "right", active: true });
  const handleRightUp = () => submitAction({ type: "move", dir: "right", active: false });
  const handleRestart = () => submitAction({ type: "restart" });

  function handleClick(event) {
    const target = event.target;
    if (target.closest("[data-exit]")) { onExit(); return; }
    if (target.closest("[data-help]")) { setModal(modal === "help" ? null : "help"); return; }
    if (target.closest("[data-help-close]")) { setModal(null); return; }
    if (target.closest("[data-pause]")) { setModal(modal === "pause" ? null : "pause"); return; }
    if (target.closest("[data-resume]")) { setModal(null); return; }
    if (target.closest("[data-next-level]")) { nextLevel(); return; }
    if (target.closest("[data-retry]")) { restartLevel(); return; }
    if (target.closest("[data-restart]") && !online) { restartLevel(); }
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("keyup", handleKeyUp);

  const leftBtn = root.querySelector('[data-action="left"]');
  const rightBtn = root.querySelector('[data-action="right"]');
  const restartBtn = root.querySelector('[data-action="restart"]');

  if (leftBtn) {
    leftBtn.addEventListener("pointerdown", handleLeftDown);
    leftBtn.addEventListener("pointerup", handleLeftUp);
    leftBtn.addEventListener("pointerleave", handleLeftUp);
  }
  if (rightBtn) {
    rightBtn.addEventListener("pointerdown", handleRightDown);
    rightBtn.addEventListener("pointerup", handleRightUp);
    rightBtn.addEventListener("pointerleave", handleRightUp);
  }
  if (restartBtn) restartBtn.addEventListener("click", handleRestart);

  /* ================= inisialisasi ================= */

  if (online) {
    if (room.isHost) {
      state = getInitialState();
      lastTime = performance.now();
      publish();
      room.onAction((action) => applyAction(action, 1));
      animationFrameId = requestAnimationFrame(gameLoop);
    } else {
      room.onState((nextState) => {
        state = nextState;
        render();
      });
    }
  } else {
    startLevel(progress.unlocked);
    lastTime = performance.now();
    animationFrameId = requestAnimationFrame(gameLoop);
  }

  return {
    destroy() {
      cancelAnimationFrame(animationFrameId);
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("keyup", handleKeyUp);

      if (leftBtn) {
        leftBtn.removeEventListener("pointerdown", handleLeftDown);
        leftBtn.removeEventListener("pointerup", handleLeftUp);
        leftBtn.removeEventListener("pointerleave", handleLeftUp);
      }
      if (rightBtn) {
        rightBtn.removeEventListener("pointerdown", handleRightDown);
        rightBtn.removeEventListener("pointerup", handleRightUp);
        rightBtn.removeEventListener("pointerleave", handleRightUp);
      }
      if (restartBtn) restartBtn.removeEventListener("click", handleRestart);
    },
  };
}

/* Diekspor untuk Node data check: 100 id unik, range valid, semua level
   terselesaikan reference-bot, dan endless 101+ deterministik. */
export const TEST = {
  LEVELS, CAMPAIGN_TOTAL, CAMPAIGN_KEY, CAMPAIGN_SCHEMA,
  getLevelDef, endlessLevelDef, configFromDef,
  createCampaignRun, stepCampaign, botInput, simulateReferenceRun, levelSeed,
  freshCampaign, loadCampaign, saveCampaign, clearLegacyProgress,
};
