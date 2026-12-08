/*
 * Detective Empire - agensi detektif simulator.
 * Campaign: 100 level handcrafted (target uang + batas hari) lalu endless 101+.
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "detective-empire",
  name: "Detective Empire",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Bangun agensi detektif impianmu! Rekrut detektif, ambil kasus, dan kelola keuangan untuk menjadi agensi terbaik di kota.",
  bg: ["#1e293b", "#0f172a"],
  bestKey: "detectiveEmpireBest",
};

/* =========================================================================
 * CAMPAIGN CORE
 * ========================================================================= */

export const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "detectiveEmpireCampaignV1";
const LEGACY_PROGRESS_KEYS = ["detectiveEmpireBest"];
const BASE_HIRE_COST = 300;
const BASE_UPKEEP = 100;
const UPKEEP_PER_DETECTIVE = 50;
const MAX_DETECTIVES = 5;
const CASE_TTL_DAYS = 4;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fmtMoney = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("en-US");

/** Gabungkan beberapa angka menjadi seed 32-bit yang stabil. */
function hashSeed(...parts) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < parts.length; i++) {
    h ^= (Number(parts[i]) | 0) + 0x9e3779b9 + (h << 6) + (h >>> 2);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h ^= h >>> 13;
  }
  return h >>> 0;
}

/** PRNG deterministik kecil (mulberry32). */
function mulberry32(seed) {
  let t = (seed >>> 0) || 1;
  return function () {
    t += 0x6D2B79F5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const detectiveNames = ["Sherlock", "Watson", "Poirot", "Marple", "Holmes", "Chandler", "Spade", "Marlowe", "Nancy", "Hardy"];
const caseTitles = ["Kucing Hilang", "Lukisan Dicuri", "Espionase Korporat", "Misteri Pembunuhan", "Pasangan Selingkuh", "Rumah Berhantu", "Dokumen Rahasia", "Penipuan Asuransi"];

/* --- generator mode lama (dipakai room online / non-campaign) --- */
function generateDetective() {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
    name: detectiveNames[Math.floor(Math.random() * detectiveNames.length)] + " " + Math.floor(Math.random() * 99),
    logic: Math.floor(Math.random() * 5) + 1,
    stealth: Math.floor(Math.random() * 5) + 1,
    charisma: Math.floor(Math.random() * 5) + 1,
    status: "idle",
  };
}

function generateCase(day) {
  const diff = Math.floor(day / 3) + 1;
  return {
    id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
    title: caseTitles[Math.floor(Math.random() * caseTitles.length)],
    difficulty: diff,
    reward: diff * 500 + Math.floor(Math.random() * 200),
    reqLogic: Math.floor(Math.random() * diff * 2) + 1,
    reqStealth: Math.floor(Math.random() * diff * 2) + 1,
    reqCharisma: Math.floor(Math.random() * diff * 2) + 1,
    status: "available",
    assignedDetectiveId: null,
  };
}

/* --- 100 level handcrafted. targetMoney diisi dari validasi reference bot. --- */
export const LEVELS = [
  { id: 1, name: "Kantor Ruko", startMoney: 1000, targetMoney: 7000, dayLimit: 10, modifiers: { incomeMul: 1.4, costMul: 0.8, difficultyBias: -2, caseFlow: 1 }, note: "Tutorial: kenali rekrutmen dan penugasan kasus." },
  { id: 2, name: "Rekrutan Pertama", startMoney: 1000, targetMoney: 7800, dayLimit: 10, modifiers: { incomeMul: 1.38, costMul: 0.82, difficultyBias: -2, caseFlow: 1 }, note: "Satu detektif, satu kasus per hari." },
  { id: 3, name: "Kasus Kucing", startMoney: 1020, targetMoney: 8600, dayLimit: 11, modifiers: { incomeMul: 1.36, costMul: 0.84, difficultyBias: -1, caseFlow: 1 }, note: "Kasus ringan dengan syarat rendah." },
  { id: 4, name: "Tiga Detektif", startMoney: 1020, targetMoney: 9300, dayLimit: 11, modifiers: { incomeMul: 1.34, costMul: 0.86, difficultyBias: -1, caseFlow: 1 }, note: "Mulai kelola lebih dari satu detektif." },
  { id: 5, name: "Bayaran Pertama", startMoney: 1040, targetMoney: 10100, dayLimit: 12, modifiers: { incomeMul: 1.32, costMul: 0.88, difficultyBias: -1, caseFlow: 1 }, note: "Kejar target pertama sebelum batas hari." },
  { id: 6, name: "Jam Sibuk", startMoney: 1040, targetMoney: 10900, dayLimit: 12, modifiers: { incomeMul: 1.3, costMul: 0.9, difficultyBias: 0, caseFlow: 1 }, note: "Dua kasus per hari mulai muncul." },
  { id: 7, name: "Kasus Palsu", startMoney: 1060, targetMoney: 11700, dayLimit: 13, modifiers: { incomeMul: 1.28, costMul: 0.9, difficultyBias: 0, caseFlow: 1 }, note: "Pilih kasus dengan syarat yang cocok." },
  { id: 8, name: "Kantor Cabang", startMoney: 1060, targetMoney: 12400, dayLimit: 13, modifiers: { incomeMul: 1.26, costMul: 0.92, difficultyBias: 0, caseFlow: 1 }, note: "Biaya operasional mulai terasa." },
  { id: 9, name: "Klien VIP", startMoney: 1080, targetMoney: 13200, dayLimit: 14, modifiers: { incomeMul: 1.24, costMul: 0.92, difficultyBias: 0, caseFlow: 1 }, note: "Hadiah lebih besar, syarat lebih tinggi." },
  { id: 10, name: "Ujian Agen", startMoney: 1080, targetMoney: 14000, dayLimit: 14, modifiers: { incomeMul: 1.22, costMul: 0.94, difficultyBias: 0, caseFlow: 1 }, note: "Gerbang menuju tingkat berikutnya." },
  { id: 11, name: "Sepeda Hilang", startMoney: 1100, targetMoney: 18100, dayLimit: 15, modifiers: { incomeMul: 1.22, costMul: 0.94, difficultyBias: 0, caseFlow: 2 }, note: "Aliran kasus bertambah; rekrut lebih banyak." },
  { id: 12, name: "Ranjau Arsip", startMoney: 1100, targetMoney: 22200, dayLimit: 15, modifiers: { incomeMul: 1.2, costMul: 0.96, difficultyBias: 0, caseFlow: 2 }, note: "Jaga uang tetap positif setiap hari." },
  { id: 13, name: "Malam Panjang", startMoney: 1120, targetMoney: 26300, dayLimit: 16, modifiers: { incomeMul: 1.18, costMul: 0.96, difficultyBias: 0, caseFlow: 2 }, note: "Batas hari lebih longgar, target lebih tinggi." },
  { id: 14, name: "Saksi Rahasia", startMoney: 1120, targetMoney: 30400, dayLimit: 16, modifiers: { incomeMul: 1.18, costMul: 0.98, difficultyBias: 1, caseFlow: 2 }, note: "Kasus lebih sulit memberi hadiah lebih besar." },
  { id: 15, name: "Kasus Beruntun", startMoney: 1140, targetMoney: 34500, dayLimit: 17, modifiers: { incomeMul: 1.16, costMul: 0.98, difficultyBias: 1, caseFlow: 2 }, note: "Antrean kasus menumpuk; atur prioritas." },
  { id: 16, name: "Kantor Baru", startMoney: 1140, targetMoney: 38600, dayLimit: 17, modifiers: { incomeMul: 1.16, costMul: 1, difficultyBias: 1, caseFlow: 2 }, note: "Biaya penuh: rekrut dengan hati-hati." },
  { id: 17, name: "Detektif Magang", startMoney: 1160, targetMoney: 42700, dayLimit: 18, modifiers: { incomeMul: 1.14, costMul: 1, difficultyBias: 1, caseFlow: 2 }, note: "Statistik detektif mulai menentukan." },
  { id: 18, name: "Skandal Korporat", startMoney: 1160, targetMoney: 46800, dayLimit: 18, modifiers: { incomeMul: 1.14, costMul: 1.02, difficultyBias: 1, caseFlow: 2 }, note: "Pilih kasus berdasarkan tiga syarat." },
  { id: 19, name: "Buntut Penipuan", startMoney: 1180, targetMoney: 50900, dayLimit: 19, modifiers: { incomeMul: 1.12, costMul: 1.02, difficultyBias: 1, caseFlow: 2 }, note: "Kegagalan mengurangi reputasi." },
  { id: 20, name: "Teka-teki Kota", startMoney: 1180, targetMoney: 55000, dayLimit: 19, modifiers: { incomeMul: 1.12, costMul: 1.04, difficultyBias: 1, caseFlow: 2 }, note: "Ujian tengah: target jauh di atas modal." },
  { id: 21, name: "Arsip Terbakar", startMoney: 1200, targetMoney: 59500, dayLimit: 20, modifiers: { incomeMul: 1.1, costMul: 1.04, difficultyBias: 1, caseFlow: 2 }, note: "Lebih banyak kasus daripada detektif." },
  { id: 22, name: "Klien Misterius", startMoney: 1200, targetMoney: 64000, dayLimit: 20, modifiers: { incomeMul: 1.1, costMul: 1.06, difficultyBias: 1, caseFlow: 2 }, note: "Gunakan sisa uang untuk rekrut tambahan." },
  { id: 23, name: "Operasi Pasar", startMoney: 1220, targetMoney: 68500, dayLimit: 21, modifiers: { incomeMul: 1.08, costMul: 1.06, difficultyBias: 2, caseFlow: 2 }, note: "Kasus lebih keras; hadiah ikut naik." },
  { id: 24, name: "Intel Jalanan", startMoney: 1220, targetMoney: 73000, dayLimit: 21, modifiers: { incomeMul: 1.08, costMul: 1.08, difficultyBias: 2, caseFlow: 2 }, note: "Hemat biaya operasional atau gagal." },
  { id: 25, name: "Separuh Jalan", startMoney: 1240, targetMoney: 77500, dayLimit: 22, modifiers: { incomeMul: 1.06, costMul: 1.08, difficultyBias: 2, caseFlow: 2 }, note: "Seperempat campaign: kurva mulai menanjak." },
  { id: 26, name: "Sindikat Kecil", startMoney: 1240, targetMoney: 82000, dayLimit: 22, modifiers: { incomeMul: 1.06, costMul: 1.08, difficultyBias: 2, caseFlow: 2 }, note: "Mulai bangun pasukan detektif tetap." },
  { id: 27, name: "Pola Kembar", startMoney: 1200, targetMoney: 86500, dayLimit: 22, modifiers: { incomeMul: 1.05, costMul: 1.09, difficultyBias: 2, caseFlow: 2 }, note: "Cocokkan statistik dengan syarat kasus." },
  { id: 28, name: "Alibi Palsu", startMoney: 1200, targetMoney: 91000, dayLimit: 23, modifiers: { incomeMul: 1.05, costMul: 1.1, difficultyBias: 2, caseFlow: 2 }, note: "Jangan tugaskan detektif ke kasus mustahil." },
  { id: 29, name: "Kasus Dingin", startMoney: 1180, targetMoney: 95500, dayLimit: 23, modifiers: { incomeMul: 1.04, costMul: 1.1, difficultyBias: 2, caseFlow: 3 }, note: "Tiga kasus per hari: butuh tim lebih besar." },
  { id: 30, name: "Ujian Tengah", startMoney: 1180, targetMoney: 100000, dayLimit: 23, modifiers: { incomeMul: 1.04, costMul: 1.11, difficultyBias: 2, caseFlow: 3 }, note: "Tingkat menengah dengan tekanan biaya." },
  { id: 31, name: "Detektif Senior", startMoney: 1160, targetMoney: 105000, dayLimit: 24, modifiers: { incomeMul: 1.04, costMul: 1.11, difficultyBias: 2, caseFlow: 3 }, note: "Rekrut penuh lalu saring kasus terbaik." },
  { id: 32, name: "Lab Forensik", startMoney: 1160, targetMoney: 110000, dayLimit: 24, modifiers: { incomeMul: 1.03, costMul: 1.12, difficultyBias: 2, caseFlow: 3 }, note: "Hadiah besar menutup biaya besar." },
  { id: 33, name: "Jejak Digital", startMoney: 1140, targetMoney: 115000, dayLimit: 24, modifiers: { incomeMul: 1.03, costMul: 1.12, difficultyBias: 2, caseFlow: 3 }, note: "Batas hari ketat; jangan buang hari." },
  { id: 34, name: "Mafia Lokal", startMoney: 1140, targetMoney: 120000, dayLimit: 25, modifiers: { incomeMul: 1.03, costMul: 1.13, difficultyBias: 2, caseFlow: 3 }, note: "Kasus lebih banyak daripada kapasitas." },
  { id: 35, name: "Tekanan Kota", startMoney: 1120, targetMoney: 125000, dayLimit: 25, modifiers: { incomeMul: 1.02, costMul: 1.13, difficultyBias: 2, caseFlow: 3 }, note: "Sepertiga perjalanan; ritme kerja stabil." },
  { id: 36, name: "Saksi Palsu", startMoney: 1120, targetMoney: 130000, dayLimit: 25, modifiers: { incomeMul: 1.02, costMul: 1.14, difficultyBias: 3, caseFlow: 3 }, note: "Syarat kasus naik; pilih detektif tepat." },
  { id: 37, name: "Berkas Hilang", startMoney: 1100, targetMoney: 135000, dayLimit: 26, modifiers: { incomeMul: 1.02, costMul: 1.14, difficultyBias: 3, caseFlow: 3 }, note: "Ledakan kasus berhadiah tinggi." },
  { id: 38, name: "Operasi Senja", startMoney: 1100, targetMoney: 140000, dayLimit: 26, modifiers: { incomeMul: 1.02, costMul: 1.15, difficultyBias: 3, caseFlow: 3 }, note: "Target naik lebih cepat dari modal." },
  { id: 39, name: "Kode Sandi", startMoney: 1080, targetMoney: 145000, dayLimit: 26, modifiers: { incomeMul: 1.01, costMul: 1.15, difficultyBias: 3, caseFlow: 3 }, note: "Keseimbangan uang mulai sempit." },
  { id: 40, name: "Ujian Sertifikasi", startMoney: 1080, targetMoney: 150000, dayLimit: 27, modifiers: { incomeMul: 1.01, costMul: 1.16, difficultyBias: 3, caseFlow: 3 }, note: "Ujian level 40: efisiensi penuh." },
  { id: 41, name: "Kantor Besar", startMoney: 1060, targetMoney: 153000, dayLimit: 27, modifiers: { incomeMul: 1.01, costMul: 1.16, difficultyBias: 3, caseFlow: 3 }, note: "Agensi besar dengan biaya besar." },
  { id: 42, name: "Jaringan Luas", startMoney: 1060, targetMoney: 156000, dayLimit: 27, modifiers: { incomeMul: 1, costMul: 1.17, difficultyBias: 3, caseFlow: 3 }, note: "Tidak ada bonus pendapatan; andalkan strategi." },
  { id: 43, name: "Kasus Mahal", startMoney: 1040, targetMoney: 159000, dayLimit: 28, modifiers: { incomeMul: 1, costMul: 1.17, difficultyBias: 3, caseFlow: 3 }, note: "Hadiah kasus tinggi, risiko gagal tinggi." },
  { id: 44, name: "Klien Korporat", startMoney: 1040, targetMoney: 162000, dayLimit: 28, modifiers: { incomeMul: 1, costMul: 1.18, difficultyBias: 3, caseFlow: 3 }, note: "Butuh detektif dengan statistik seimbang." },
  { id: 45, name: "Divisi Khusus", startMoney: 1020, targetMoney: 165000, dayLimit: 28, modifiers: { incomeMul: 1, costMul: 1.18, difficultyBias: 3, caseFlow: 3 }, note: "Hampir setengah campaign." },
  { id: 46, name: "Pasukan Elit", startMoney: 1720, targetMoney: 168000, dayLimit: 30, modifiers: { incomeMul: 1, costMul: 1.18, difficultyBias: 3, caseFlow: 4 }, note: "Naikkan kualitas penugasan." },
  { id: 47, name: "Operasi Malam", startMoney: 1000, targetMoney: 171000, dayLimit: 29, modifiers: { incomeMul: 1, costMul: 1.19, difficultyBias: 3, caseFlow: 3 }, note: "Batas hari lebih panjang, target ikut naik." },
  { id: 48, name: "Kebocoran Data", startMoney: 1000, targetMoney: 174000, dayLimit: 29, modifiers: { incomeMul: 1, costMul: 1.19, difficultyBias: 3, caseFlow: 3 }, note: "Kasus sulit = hadiah besar = biaya besar." },
  { id: 49, name: "Buronan Kota", startMoney: 980, targetMoney: 177000, dayLimit: 29, modifiers: { incomeMul: 0.99, costMul: 1.2, difficultyBias: 3, caseFlow: 3 }, note: "Margin tipis; hindari kasus gagal." },
  { id: 50, name: "Setengah Abad", startMoney: 980, targetMoney: 180000, dayLimit: 30, modifiers: { incomeMul: 0.99, costMul: 1.2, difficultyBias: 3, caseFlow: 3 }, note: "Level 50: puncak paruh pertama." },
  { id: 51, name: "Kasus Berlapis", startMoney: 960, targetMoney: 183000, dayLimit: 30, modifiers: { incomeMul: 0.99, costMul: 1.2, difficultyBias: 3, caseFlow: 3 }, note: "Banyak kasus, sedikit detektif siap." },
  { id: 52, name: "Tekanan Finansial", startMoney: 960, targetMoney: 186000, dayLimit: 30, modifiers: { incomeMul: 0.99, costMul: 1.21, difficultyBias: 3, caseFlow: 3 }, note: "Jaga kas agar tidak negatif." },
  { id: 53, name: "Saksi Kunci", startMoney: 940, targetMoney: 189000, dayLimit: 31, modifiers: { incomeMul: 0.98, costMul: 1.21, difficultyBias: 3, caseFlow: 3 }, note: "Satu kesalahan bisa menutup agensi." },
  { id: 54, name: "Operasi Gabungan", startMoney: 940, targetMoney: 192000, dayLimit: 31, modifiers: { incomeMul: 0.98, costMul: 1.22, difficultyBias: 3, caseFlow: 3 }, note: "Semua detektif harus produktif." },
  { id: 55, name: "Krisis Reputasi", startMoney: 920, targetMoney: 195000, dayLimit: 31, modifiers: { incomeMul: 0.98, costMul: 1.22, difficultyBias: 4, caseFlow: 3 }, note: "Kasus sangat sulit; syarat maksimal." },
  { id: 56, name: "Kantor Penuh", startMoney: 920, targetMoney: 198000, dayLimit: 32, modifiers: { incomeMul: 0.98, costMul: 1.22, difficultyBias: 4, caseFlow: 3 }, note: "Lima detektif, tiga kasus baru per hari." },
  { id: 57, name: "Kasus Mustahil", startMoney: 900, targetMoney: 201000, dayLimit: 32, modifiers: { incomeMul: 0.97, costMul: 1.23, difficultyBias: 4, caseFlow: 3 }, note: "Saring kasus yang bisa diselesaikan." },
  { id: 58, name: "Jejak Tanpa Nama", startMoney: 900, targetMoney: 204000, dayLimit: 32, modifiers: { incomeMul: 0.97, costMul: 1.23, difficultyBias: 4, caseFlow: 3 }, note: "Reputasi bisa jatuh, uang harus tetap naik." },
  { id: 59, name: "Mafia Besar", startMoney: 880, targetMoney: 207000, dayLimit: 33, modifiers: { incomeMul: 0.97, costMul: 1.24, difficultyBias: 4, caseFlow: 3 }, note: "Operasi besar dengan risiko besar." },
  { id: 60, name: "Ujian Master", startMoney: 880, targetMoney: 210000, dayLimit: 33, modifiers: { incomeMul: 0.97, costMul: 1.24, difficultyBias: 4, caseFlow: 3 }, note: "Level 60: kuasai ekonomi agensi." },
  { id: 61, name: "Divisi Rahasia", startMoney: 860, targetMoney: 211500, dayLimit: 33, modifiers: { incomeMul: 0.96, costMul: 1.24, difficultyBias: 4, caseFlow: 3 }, note: "Masuk fase expert." },
  { id: 62, name: "Kota Gelap", startMoney: 860, targetMoney: 213000, dayLimit: 34, modifiers: { incomeMul: 0.96, costMul: 1.25, difficultyBias: 4, caseFlow: 3 }, note: "Biaya naik terus; pendapatan tetap." },
  { id: 63, name: "Sindikat Global", startMoney: 840, targetMoney: 214500, dayLimit: 34, modifiers: { incomeMul: 0.96, costMul: 1.25, difficultyBias: 4, caseFlow: 3 }, note: "Setiap hari harus menghasilkan." },
  { id: 64, name: "Operasi Fajar", startMoney: 840, targetMoney: 216000, dayLimit: 34, modifiers: { incomeMul: 0.96, costMul: 1.26, difficultyBias: 4, caseFlow: 3 }, note: "Batas hari panjang, target tinggi." },
  { id: 65, name: "Tekanan Publik", startMoney: 820, targetMoney: 217500, dayLimit: 35, modifiers: { incomeMul: 0.95, costMul: 1.26, difficultyBias: 4, caseFlow: 3 }, note: "Dua pertiga campaign." },
  { id: 66, name: "Kasus Presiden", startMoney: 820, targetMoney: 219000, dayLimit: 35, modifiers: { incomeMul: 0.95, costMul: 1.26, difficultyBias: 4, caseFlow: 3 }, note: "Klien paling penting, target paling tinggi." },
  { id: 67, name: "Bayangan Panjang", startMoney: 800, targetMoney: 220500, dayLimit: 35, modifiers: { incomeMul: 0.95, costMul: 1.27, difficultyBias: 4, caseFlow: 3 }, note: "Tidak ada ruang untuk rekrut berlebihan." },
  { id: 68, name: "Operasi Labirin", startMoney: 800, targetMoney: 222000, dayLimit: 36, modifiers: { incomeMul: 0.95, costMul: 1.27, difficultyBias: 4, caseFlow: 3 }, note: "Rencanakan urutan kasus." },
  { id: 69, name: "Kebenaran Pahit", startMoney: 1480, targetMoney: 223500, dayLimit: 48, modifiers: { incomeMul: 1.02, costMul: 1.28, difficultyBias: 4, caseFlow: 4 }, note: "Kegagalan mahal; seleksi ketat." },
  { id: 70, name: "Gerbang Legenda", startMoney: 780, targetMoney: 225000, dayLimit: 36, modifiers: { incomeMul: 0.94, costMul: 1.28, difficultyBias: 4, caseFlow: 3 }, note: "Level 70: gerbang sepuluh terakhir." },
  { id: 71, name: "Detektif Legendaris", startMoney: 760, targetMoney: 228500, dayLimit: 37, modifiers: { incomeMul: 0.94, costMul: 1.28, difficultyBias: 4, caseFlow: 3 }, note: "Efisiensi maksimal dibutuhkan." },
  { id: 72, name: "Kantor Tanpa Tidur", startMoney: 760, targetMoney: 232000, dayLimit: 37, modifiers: { incomeMul: 0.94, costMul: 1.29, difficultyBias: 4, caseFlow: 3 }, note: "Kasus tak pernah berhenti." },
  { id: 73, name: "Musuh Dalam Selimut", startMoney: 740, targetMoney: 235500, dayLimit: 37, modifiers: { incomeMul: 0.93, costMul: 1.29, difficultyBias: 4, caseFlow: 3 }, note: "Biaya operasional menggerus laba." },
  { id: 74, name: "Operasi Badai", startMoney: 740, targetMoney: 239000, dayLimit: 38, modifiers: { incomeMul: 0.93, costMul: 1.3, difficultyBias: 4, caseFlow: 3 }, note: "Target tinggi dengan modal rendah." },
  { id: 75, name: "Kasus Terakhir?", startMoney: 720, targetMoney: 242500, dayLimit: 38, modifiers: { incomeMul: 0.93, costMul: 1.3, difficultyBias: 5, caseFlow: 3 }, note: "Kasus legendaris; hadiah sangat besar." },
  { id: 76, name: "Agen Bintang", startMoney: 720, targetMoney: 246000, dayLimit: 38, modifiers: { incomeMul: 0.93, costMul: 1.3, difficultyBias: 5, caseFlow: 3 }, note: "Tiga perempat jalan." },
  { id: 77, name: "Konspirasi Kota", startMoney: 900, targetMoney: 249500, dayLimit: 39, modifiers: { incomeMul: 0.92, costMul: 1.31, difficultyBias: 5, caseFlow: 3 }, note: "Syarat kasus di puncak." },
  { id: 78, name: "Operasi Hitam", startMoney: 905, targetMoney: 253000, dayLimit: 39, modifiers: { incomeMul: 0.92, costMul: 1.31, difficultyBias: 5, caseFlow: 3 }, note: "Pilih kasus dengan dua syarat terpenuhi." },
  { id: 79, name: "Saksi Terakhir", startMoney: 910, targetMoney: 256500, dayLimit: 39, modifiers: { incomeMul: 0.92, costMul: 1.32, difficultyBias: 5, caseFlow: 3 }, note: "Tidak ada detektif yang boleh menganggur." },
  { id: 80, name: "Ujian Legenda", startMoney: 915, targetMoney: 260000, dayLimit: 40, modifiers: { incomeMul: 0.92, costMul: 1.32, difficultyBias: 5, caseFlow: 3 }, note: "Level 80: ujian sebelum puncak." },
  { id: 81, name: "Divisi Nol", startMoney: 920, targetMoney: 262000, dayLimit: 40, modifiers: { incomeMul: 0.91, costMul: 1.32, difficultyBias: 5, caseFlow: 3 }, note: "Divisi rahasia dengan sumber daya minim." },
  { id: 82, name: "Kota Tanpa Hukum", startMoney: 925, targetMoney: 264000, dayLimit: 40, modifiers: { incomeMul: 0.91, costMul: 1.33, difficultyBias: 5, caseFlow: 3 }, note: "Kekacauan kasus; tetap fokus target." },
  { id: 83, name: "Jaringan Bayangan", startMoney: 930, targetMoney: 266000, dayLimit: 41, modifiers: { incomeMul: 0.91, costMul: 1.33, difficultyBias: 5, caseFlow: 3 }, note: "Jaringan luas, kas kecil." },
  { id: 84, name: "Operasi Akhir Zaman", startMoney: 935, targetMoney: 268000, dayLimit: 41, modifiers: { incomeMul: 0.91, costMul: 1.34, difficultyBias: 5, caseFlow: 3 }, note: "Target mendekati puncak campaign." },
  { id: 85, name: "Tekanan Total", startMoney: 940, targetMoney: 270000, dayLimit: 41, modifiers: { incomeMul: 0.9, costMul: 1.34, difficultyBias: 5, caseFlow: 3 }, note: "Lima belas level terakhir." },
  { id: 86, name: "Arsip Rahasia", startMoney: 945, targetMoney: 272000, dayLimit: 42, modifiers: { incomeMul: 0.9, costMul: 1.34, difficultyBias: 5, caseFlow: 3 }, note: "Semua mekanik bertemu." },
  { id: 87, name: "Kasus Tanpa Batas", startMoney: 1650, targetMoney: 274000, dayLimit: 52, modifiers: { incomeMul: 0.9, costMul: 1.35, difficultyBias: 5, caseFlow: 4 }, note: "Kasus tak habis; waktu terbatas." },
  { id: 88, name: "Operasi Kiamat", startMoney: 955, targetMoney: 276000, dayLimit: 42, modifiers: { incomeMul: 0.9, costMul: 1.35, difficultyBias: 5, caseFlow: 3 }, note: "Operasi paling berisiko di campaign." },
  { id: 89, name: "Bayangan Terakhir", startMoney: 960, targetMoney: 278000, dayLimit: 43, modifiers: { incomeMul: 0.89, costMul: 1.35, difficultyBias: 5, caseFlow: 3 }, note: "Bertahan hidup sambil mengejar target." },
  { id: 90, name: "Gerbang Tanpa Nama", startMoney: 965, targetMoney: 280000, dayLimit: 43, modifiers: { incomeMul: 0.89, costMul: 1.36, difficultyBias: 5, caseFlow: 3 }, note: "Level 90: sepuluh terakhir." },
  { id: 91, name: "Detektif Agung", startMoney: 970, targetMoney: 283000, dayLimit: 43, modifiers: { incomeMul: 0.89, costMul: 1.36, difficultyBias: 5, caseFlow: 3 }, note: "Hanya strategi terbaik yang lolos." },
  { id: 92, name: "Malam Tanpa Akhir", startMoney: 975, targetMoney: 286000, dayLimit: 44, modifiers: { incomeMul: 0.89, costMul: 1.36, difficultyBias: 5, caseFlow: 3 }, note: "Batas hari hampir tak terasa." },
  { id: 93, name: "Konspirasi Agung", startMoney: 980, targetMoney: 289000, dayLimit: 44, modifiers: { incomeMul: 0.88, costMul: 1.37, difficultyBias: 5, caseFlow: 3 }, note: "Konspirasi terbesar di kota." },
  { id: 94, name: "Operasi Terakhir", startMoney: 985, targetMoney: 292000, dayLimit: 44, modifiers: { incomeMul: 0.88, costMul: 1.37, difficultyBias: 5, caseFlow: 3 }, note: "Semua sumber daya dipertaruhkan." },
  { id: 95, name: "Titik Nol", startMoney: 990, targetMoney: 295000, dayLimit: 45, modifiers: { incomeMul: 0.88, costMul: 1.38, difficultyBias: 5, caseFlow: 3 }, note: "Mulai dari nol, bangun kembali." },
  { id: 96, name: "Warisan Agensi", startMoney: 995, targetMoney: 298000, dayLimit: 45, modifiers: { incomeMul: 0.88, costMul: 1.38, difficultyBias: 5, caseFlow: 3 }, note: "Warisan agensi di pundakmu." },
  { id: 97, name: "Kota Terkunci", startMoney: 1000, targetMoney: 301000, dayLimit: 45, modifiers: { incomeMul: 0.87, costMul: 1.38, difficultyBias: 5, caseFlow: 3 }, note: "Kota terkunci, kasus menumpuk." },
  { id: 98, name: "Kasus Abadi", startMoney: 1005, targetMoney: 304000, dayLimit: 46, modifiers: { incomeMul: 0.87, costMul: 1.39, difficultyBias: 5, caseFlow: 3 }, note: "Kasus abadi sebelum penentuan." },
  { id: 99, name: "Penentuan", startMoney: 1010, targetMoney: 307000, dayLimit: 46, modifiers: { incomeMul: 0.87, costMul: 1.39, difficultyBias: 5, caseFlow: 3 }, note: "Level terakhir sebelum mahkota." },
  { id: 100, name: "Mahkota Detektif", startMoney: 1015, targetMoney: 310000, dayLimit: 48, modifiers: { incomeMul: 0.86, costMul: 1.4, difficultyBias: 5, caseFlow: 3 }, note: "Final campaign: endless 101+ terbuka setelah ini." },
];

/**
 * Par-budget untuk endless: jalankan satu strategi referensi deterministik
 * (rekrut selama kas cukup, tugaskan kasus yang minimal 2 syarat terpenuhi)
 * lalu catat puncak uang. Dipakai agar target endless selalu bisa dicapai.
 */
function estimateCampaignPeak(def) {
  let money = def.startMoney;
  let day = 1;
  let hireCount = 0;
  const detectives = [];
  let cases = [];
  const initial = Math.max(2, campaignCaseCount(def.id, 1, def));
  for (let i = 0; i < initial; i++) cases.push(campaignCase(def.id, 1, i, def));
  let peak = money;
  const maxDet = Math.min(MAX_DETECTIVES, (def.modifiers.caseFlow || 1) + 2);

  while (day <= def.dayLimit) {
    const hireCost = Math.round(BASE_HIRE_COST * def.modifiers.costMul);
    while (detectives.length < maxDet) {
      const upkeepAfter = Math.round((BASE_UPKEEP + (detectives.length + 1) * UPKEEP_PER_DETECTIVE) * def.modifiers.costMul);
      if (money < hireCost + upkeepAfter) break;
      money -= hireCost;
      detectives.push(campaignDetective(def.id, hireCount++));
    }

    const used = new Set();
    const pool = cases
      .filter((c) => c.status === "available")
      .sort((a, b) => b.reward - a.reward)
      .slice(0, MAX_DETECTIVES);
    for (const det of detectives) {
      if (det.status !== "idle") continue;
      let best = null;
      let bestVal = -Infinity;
      for (const c of pool) {
        if (c.status !== "available" || used.has(c.id)) continue;
        const met = (det.logic >= c.reqLogic ? 1 : 0) + (det.stealth >= c.reqStealth ? 1 : 0) + (det.charisma >= c.reqCharisma ? 1 : 0);
        const val = (met >= 2 ? 1e9 : 0) + met * 1e6 + c.reward;
        if (val > bestVal) { bestVal = val; best = c; }
      }
      if (best && bestVal >= 1e9) {
        best.status = "assigned";
        best.assignedDetectiveId = det.id;
        det.status = "working";
        used.add(best.id);
      }
    }

    day += 1;
    for (const c of cases) {
      if (c.status !== "assigned") continue;
      const det = detectives.find((d) => d.id === c.assignedDetectiveId);
      if (!det) continue;
      const met = (det.logic >= c.reqLogic ? 1 : 0) + (det.stealth >= c.reqStealth ? 1 : 0) + (det.charisma >= c.reqCharisma ? 1 : 0);
      if (met >= 2) money += c.reward;
      det.status = "idle";
      c.status = "completed";
    }
    cases = cases.filter((c) => c.status !== "completed");
    cases = cases.filter((c) => c.status !== "available" || day - (c.createdDay || day) <= CASE_TTL_DAYS);
    const count = campaignCaseCount(def.id, day, def);
    for (let i = 0; i < count; i++) cases.push(campaignCase(def.id, day, i, def));
    money -= Math.round((BASE_UPKEEP + detectives.length * UPKEEP_PER_DETECTIVE) * def.modifiers.costMul);
    if (money > peak) peak = money;
    if (money < 0) break;
  }
  return peak;
}

/** Level 101+ endless: deterministik dari nomor level. */
export function generateEndlessLevel(n) {
  const num = Math.max(101, Math.floor(Number(n) || 101));
  const over = num - 100;
  const rng = mulberry32(hashSeed(num, 101, 7));
  const namesA = ["Bayangan", "Jejak", "Berkas", "Operasi", "Malam", "Konspirasi", "Arsip", "Sindikat"];
  const namesB = ["Tak Berujung", "Kota Tua", "Rahasia", "Tanpa Nama", "Terakhir", "Kabut", "Baja", "Hitam"];
  const def = {
    id: num,
    name: `${namesA[Math.floor(rng() * namesA.length)]} ${namesB[Math.floor(rng() * namesB.length)]} #${over}`,
    startMoney: 1200 + Math.min(1400, over * 25),
    targetMoney: 0,
    dayLimit: 40 + Math.min(30, Math.floor(over / 4)),
    modifiers: {
      incomeMul: Math.max(0.9, 1.06 - over * 0.001),
      costMul: Math.min(1.5, 1.15 + over * 0.002),
      difficultyBias: Math.min(5, 4 + Math.floor(over / 25)),
      caseFlow: 4,
    },
    note: "Endless: skenario dibuat generator deterministik dari nomor level.",
    endless: true,
  };
  const par = estimateCampaignPeak(def);
  const parTarget = Math.floor((par * 0.6) / 100) * 100;
  const bridgeCap = LEVELS[LEVELS.length - 1].targetMoney + over * 300;
  const bridge = Math.min(bridgeCap, Math.floor((par * 0.7) / 100) * 100);
  def.targetMoney = Math.max(def.startMoney + 500, parTarget, bridge);
  return def;
}

/** Ambil definisi level: 1-100 dari LEVELS, 101+ dari generator endless. */
export function levelDef(n) {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  if (num <= LEVELS.length) return LEVELS[num - 1];
  return generateEndlessLevel(num);
}

/** Kasus campaign deterministik: level + hari + index selalu menghasilkan kasus yang sama. */
export function campaignCase(levelId, day, index, def) {
  const mods = (def && def.modifiers) || {};
  const rng = mulberry32(hashSeed(levelId, day, index, 7331));
  const diff = clamp(Math.floor(day / 3) + 1 + (mods.difficultyBias || 0), 1, 8);
  const baseReward = diff * 500 + Math.floor(rng() * 200);
  const reward = Math.max(120, Math.round(baseReward * (mods.incomeMul || 1)));
  const cap = Math.min(5, Math.max(1, diff + 1));
  const req = () => 1 + Math.floor(rng() * cap);
  return {
    id: `c-${levelId}-${day}-${index}`,
    title: caseTitles[Math.floor(rng() * caseTitles.length)],
    difficulty: diff,
    reward,
    reqLogic: req(),
    reqStealth: req(),
    reqCharisma: req(),
    status: "available",
    assignedDetectiveId: null,
    createdDay: day,
  };
}

/** Detektif campaign deterministik: level + urutan rekrut. */
export function campaignDetective(levelId, hireIndex) {
  const rng = mulberry32(hashSeed(levelId, hireIndex, 4271));
  return {
    id: `d-${levelId}-${hireIndex}`,
    name: detectiveNames[Math.floor(rng() * detectiveNames.length)] + " " + Math.floor(rng() * 99),
    logic: 1 + Math.floor(rng() * 5),
    stealth: 1 + Math.floor(rng() * 5),
    charisma: 1 + Math.floor(rng() * 5),
    status: "idle",
  };
}

/** Jumlah kasus baru pada hari tertentu untuk sebuah level. */
export function campaignCaseCount(levelId, day, def) {
  const mods = (def && def.modifiers) || {};
  const rng = mulberry32(hashSeed(levelId, day, 991));
  return Math.max(1, (mods.caseFlow || 1) + (rng() < 0.55 ? 1 : 0));
}

/* --- progress campaign (versioned; progress lama dibersihkan) --- */
function clearLegacyProgress() {
  try {
    for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
  } catch (e) { /* localStorage tidak tersedia */ }
}

function loadCampaignProgress() {
  clearLegacyProgress();
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return { schema: CAMPAIGN_SCHEMA, unlocked: 1, best: {} };
    const p = JSON.parse(raw);
    if (!p || p.schema !== CAMPAIGN_SCHEMA) return { schema: CAMPAIGN_SCHEMA, unlocked: 1, best: {} };
    return {
      schema: CAMPAIGN_SCHEMA,
      unlocked: clamp(Math.floor(Number(p.unlocked) || 1), 1, 9999),
      best: (p.best && typeof p.best === "object") ? p.best : {},
    };
  } catch (e) {
    return { schema: CAMPAIGN_SCHEMA, unlocked: 1, best: {} };
  }
}

function saveCampaignProgress(progress) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: progress.unlocked,
      best: progress.best || {},
    }));
  } catch (e) { /* abaikan */ }
}

function markCampaignWin(level, money) {
  const progress = loadCampaignProgress();
  const key = String(level);
  const prev = Number(progress.best[key]) || 0;
  if (money > prev) progress.best[key] = money;
  if (level >= progress.unlocked) progress.unlocked = Math.min(9999, level + 1);
  saveCampaignProgress(progress);
  return progress;
}

/* =========================================================================
 * GAME
 * ========================================================================= */

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  const campaign = !online;
  let roomData = room?.room || null;
  let state = null;
  let progress = campaign ? loadCampaignProgress() : null;

  const ui = createGameShell(root, {
    prefix: "detective-empire",
    category,
    board: { type: "canvas", width: 960, height: 540 },
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "day", label: "DAY" },
        { key: "score", label: "UANG" },
        { key: "target", label: "TARGET", priority: "low" },
        { key: "best", label: "TERBUKA", priority: "low" },
      ],
      values: { level: "1", day: "1", score: "$1,000", target: "—", best: "Lv 1" },
      hiddenActions: ["pause", "cheats"],
    },
    info: [
      { key: "mission", label: "Misi", value: "Kantor Ruko" },
      { key: "limit", label: "Batas", value: "10 hari" },
      { key: "rep", label: "Reputasi", value: "10" },
    ],
    controls: [
      { type: "button", label: "Rekrut ($300)", attrs: { "data-act": "hire" } },
      { type: "button", label: "Tugaskan", attrs: { "data-act": "assign" } },
      { type: "button", label: "Hari Berikutnya", attrs: { "data-act": "next" } },
    ],
    overlays: {
      help: {
        title: "Cara Bermain",
        sections: [
          { title: "Tujuan", items: ["Capai <b>target uang</b> sebelum <b>batas hari</b> habis. Uang negatif (bangkrut) atau kehabisan hari = level gagal."] },
          { title: "Mode Campaign", items: ["100 level handcrafted; selesaikan level untuk membuka level berikutnya. Progres tersimpan otomatis.", "Setelah level 100, mode <b>endless 101+</b> terbuka dengan skenario dari generator deterministik."] },
          { title: "Rekrut", items: ["Klik 'Rekrut Detektif' untuk menambah detektif dengan statistik acak (Logika, Siluman, Karisma). Biaya rekrut dan operasional naik sesuai level."] },
          { title: "Tugaskan", items: ["Pilih satu detektif 'Siap' dan satu kasus 'Tersedia', lalu klik 'Tugaskan ke Kasus'. Satu detektif menangani satu kasus per hari."] },
          { title: "Hari Berikutnya", items: ["Kasus yang ditugaskan diselesaikan berdasarkan statistik detektif (minimal 2 dari 3 syarat). Biaya operasional dipotong, lalu kasus baru muncul."] },
          { title: "Kontrol", items: ["Klik kartu detektif/kasus di papan untuk memilih, atau pakai tombol di atas papan. Progress campaign: <b>detectiveEmpireCampaignV1</b>."] },
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
      result: {
        title: "Hasil Level",
        body: '<div class="de-result"><p data-result-line></p><p data-result-note class="de-result-note"></p></div>',
        footHTML: '<div class="gui-foot"><button class="gui-btn" type="button" data-result-retry>Retry</button><button class="gui-btn gui-primary" type="button" data-result-next>Next</button></div>',
      },
    },
  });

  const canvas = root.querySelector("canvas");

  function hireCost() {
    return state && state.campaign ? Math.round(BASE_HIRE_COST * state.modifiers.costMul) : BASE_HIRE_COST;
  }

  function upkeepCost() {
    const base = BASE_UPKEEP + state.detectives.length * UPKEEP_PER_DETECTIVE;
    return state.campaign ? Math.round(base * state.modifiers.costMul) : base;
  }

  function createLegacyState() {
    return {
      money: 1000,
      day: 1,
      reputation: 10,
      detectives: [],
      cases: [generateCase(1), generateCase(1)],
      selectedDetectiveId: null,
      selectedCaseId: null,
      messages: ["Selamat datang di Detective Agency Empire!"],
      gameOver: false,
      result: null,
      campaign: false,
      level: 0,
      targetMoney: 0,
      dayLimit: 0,
      modifiers: null,
      hireCount: 0,
      levelName: "",
    };
  }

  function createCampaignState(def) {
    const count = Math.max(2, campaignCaseCount(def.id, 1, def));
    const cases = [];
    for (let i = 0; i < count; i++) cases.push(campaignCase(def.id, 1, i, def));
    return {
      money: def.startMoney,
      day: 1,
      reputation: 10,
      detectives: [],
      cases,
      selectedDetectiveId: null,
      selectedCaseId: null,
      messages: [`Level ${def.id}: ${def.name}`, `Target ${fmtMoney(def.targetMoney)} dalam ${def.dayLimit} hari.`],
      gameOver: false,
      result: null,
      campaign: true,
      level: def.id,
      targetMoney: def.targetMoney,
      dayLimit: def.dayLimit,
      modifiers: def.modifiers,
      hireCount: 0,
      levelName: def.name,
    };
  }

  function updateHud() {
    if (online && !state) {
      ui.setChip("level", "VS");
      ui.setChip("target", "—");
      ui.setChip("mission", "Online room");
      ui.setChip("limit", "—");
      try { ui.setChip("best", String(localStorage.getItem(META.bestKey) || 0)); } catch (e) { /* abaikan */ }
      return;
    }
    if (!state) return;
    ui.setChip("score", fmtMoney(state.money));
    ui.setChip("day", state.campaign ? `${state.day}/${state.dayLimit}` : String(state.day));
    ui.setChip("rep", String(state.reputation));
    if (state.campaign) {
      ui.setChip("level", state.level > CAMPAIGN_TOTAL ? `${state.level}+` : String(state.level));
      ui.setChip("target", fmtMoney(state.targetMoney));
      ui.setChip("mission", state.levelName || `Level ${state.level}`);
      ui.setChip("limit", `${state.dayLimit} hari`);
      ui.setChip("best", `Lv ${(progress && progress.unlocked) || 1}`);
      const hireBtn = root.querySelector('[data-act="hire"] .gui-btn-label');
      if (hireBtn) hireBtn.textContent = `Rekrut (${fmtMoney(hireCost())})`;
    } else {
      ui.setChip("level", "VS");
      ui.setChip("target", "—");
      ui.setChip("mission", "Online room");
      ui.setChip("limit", "—");
      try { ui.setChip("best", String(localStorage.getItem(META.bestKey) || 0)); } catch (e) { /* abaikan */ }
    }
  }

  function addMessage(msg) {
    if (!state) return;
    state.messages.push(msg);
    if (state.messages.length > 3) state.messages.shift();
  }

  function visibleDetectives() {
    return state.detectives.slice(0, MAX_DETECTIVES);
  }

  function visibleCases() {
    const available = state.cases.filter((c) => c.status === "available");
    if (state.campaign) available.sort((a, b) => b.reward - a.reward);
    return available.slice(0, MAX_DETECTIVES);
  }

  function render() {
    if (!state || !canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, w, h);

    // Top bar
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, w, 50);
    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "left";
    if (state.campaign) {
      ctx.font = "bold 18px sans-serif";
      ctx.fillText(`Uang: ${fmtMoney(state.money)}`, 20, 22);
      ctx.fillText(`Hari: ${state.day}/${state.dayLimit}`, 320, 22);
      ctx.fillText(`Lv ${state.level}${state.level > CAMPAIGN_TOTAL ? "+" : ""}`, 560, 22);
      ctx.fillStyle = "#93c5fd";
      ctx.font = "14px sans-serif";
      ctx.fillText(`Target: ${fmtMoney(state.targetMoney)}`, 20, 42);
      ctx.fillText(state.levelName || "", 320, 42);
    } else {
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(`Uang: $${state.money}`, 20, 32);
      ctx.fillText(`Hari: ${state.day}`, 250, 32);
      ctx.fillText(`Reputasi: ${state.reputation}`, 450, 32);
    }

    if (state.gameOver) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = state.result === "win" ? "#22c55e" : "#ef4444";
      ctx.font = "bold 48px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(state.result === "win" ? "LEVEL SELESAI" : "GAME OVER", w / 2, h / 2 - 20);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "20px sans-serif";
      const sub = state.campaign
        ? (state.result === "win" ? "Target uang tercapai!" : "Target belum tercapai.")
        : "Agensi Anda bangkrut. Klik di mana saja untuk keluar.";
      ctx.fillText(sub, w / 2, h / 2 + 30);
      ctx.textAlign = "left";
      return;
    }

    // Detectives panel
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(20, 60, 300, 340);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("Detektif (Klik untuk pilih)", 30, 80);

    visibleDetectives().forEach((det, i) => {
      const y = 95 + i * 60;
      const isSelected = state.selectedDetectiveId === det.id;
      ctx.fillStyle = isSelected ? "#334155" : "#0f172a";
      ctx.fillRect(30, y, 280, 52);
      ctx.strokeStyle = isSelected ? "#3b82f6" : "#334155";
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(30, y, 280, 52);

      ctx.fillStyle = det.status === "idle" ? "#f8fafc" : "#fbbf24";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(`${det.name} [${det.status === "idle" ? "Siap" : "Bekerja"}]`, 40, y + 18);

      ctx.font = "12px sans-serif";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(`Logika: ${det.logic} | Siluman: ${det.stealth} | Karisma: ${det.charisma}`, 40, y + 36);
    });
    if (state.detectives.length > MAX_DETECTIVES) {
      ctx.fillStyle = "#64748b";
      ctx.font = "12px sans-serif";
      ctx.fillText(`+${state.detectives.length - MAX_DETECTIVES} detektif lain`, 40, 390);
    }

    // Cases panel
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(340, 60, 600, 340);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("Kasus Tersedia (Klik untuk pilih)", 350, 80);

    const shownCases = visibleCases();
    shownCases.forEach((c, i) => {
      const y = 95 + i * 60;
      const isSelected = state.selectedCaseId === c.id;
      ctx.fillStyle = isSelected ? "#334155" : "#0f172a";
      ctx.fillRect(350, y, 580, 52);
      ctx.strokeStyle = isSelected ? "#3b82f6" : "#334155";
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(350, y, 580, 52);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(`${c.title}  [Tingkat ${c.difficulty}]`, 360, y + 18);

      ctx.font = "12px sans-serif";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(`Hadiah: ${fmtMoney(c.reward)} | Syarat: Logika ${c.reqLogic}, Siluman ${c.reqStealth}, Karisma ${c.reqCharisma}`, 360, y + 36);
    });
    const availableCount = state.cases.filter((c) => c.status === "available").length;
    if (availableCount > shownCases.length) {
      ctx.fillStyle = "#64748b";
      ctx.font = "12px sans-serif";
      ctx.fillText(`+${availableCount - shownCases.length} kasus lain menunggu`, 360, 390);
    }

    // Messages panel
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(20, 410, 920, 80);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "14px sans-serif";
    state.messages.forEach((msg, i) => {
      ctx.fillText(`> ${msg}`, 30, 430 + i * 20);
    });

    // Canvas buttons
    const buttons = [
      { x: 20, y: 500, w: 200, h: 30, text: `Rekrut Detektif (${fmtMoney(hireCost())})` },
      { x: 240, y: 500, w: 200, h: 30, text: "Tugaskan ke Kasus" },
      { x: 460, y: 500, w: 200, h: 30, text: "Hari Berikutnya" },
    ];
    buttons.forEach((btn) => {
      ctx.fillStyle = "#2563eb";
      ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(btn.text, btn.x + 10, btn.y + 20);
    });
  }

  function publish() {
    render();
    updateHud();
    if (online && room.isHost) {
      room.publishState(state).catch(console.warn);
    }
  }

  function finishLevel(win, reason = "") {
    if (!state) return;
    state.gameOver = true;
    state.result = win ? "win" : "lose";
    if (win) {
      progress = markCampaignWin(state.level, state.money);
      state.messages = [`Level ${state.level} selesai! Uang akhir ${fmtMoney(state.money)}.`];
    } else {
      state.messages = [reason || "Level gagal.", `Uang akhir ${fmtMoney(state.money)}.`];
    }
    publish();
    showResult(win, reason);
  }

  function showResult(win, reason = "") {
    const overlay = ui.overlay("result");
    if (!overlay) return;
    const title = overlay.querySelector("h3");
    if (title) title.textContent = win ? "Level Selesai!" : "Level Gagal";
    const line = overlay.querySelector("[data-result-line]");
    if (line) {
      line.innerHTML = win
        ? `Target ${fmtMoney(state.targetMoney)} tercapai pada hari ${state.day} dengan ${fmtMoney(state.money)}.`
        : `Target ${fmtMoney(state.targetMoney)} belum tercapai. ${reason || ""}`;
    }
    const note = overlay.querySelector("[data-result-note]");
    if (note) {
      note.textContent = win
        ? (state.level >= CAMPAIGN_TOTAL ? "Level 101+ endless sekarang terbuka." : "Level berikutnya terbuka.")
        : "Coba lagi dengan komposisi detektif atau urutan kasus yang berbeda.";
    }
    const nextBtn = overlay.querySelector("[data-result-next]");
    if (nextBtn) {
      nextBtn.hidden = !win;
      nextBtn.textContent = state.level === CAMPAIGN_TOTAL ? "Endless 101" : "Next Level";
    }
    ui.show("result");
  }

  function startCampaignLevel(level) {
    const def = levelDef(level);
    state = createCampaignState(def);
    ui.hide("result");
    publish();
  }

  function restartLevel() {
    if (campaign) {
      if (!state) return;
      startCampaignLevel(state.level || (progress && progress.unlocked) || 1);
    } else {
      state = createLegacyState();
      publish();
    }
  }

  function nextLevel() {
    if (!campaign || !state) return;
    startCampaignLevel(state.result === "win" ? state.level + 1 : state.level);
  }

  function applyAction(action, actor) {
    if (!state || state.gameOver) return;

    if (action.type === "hire") {
      const cost = hireCost();
      if (state.money >= cost) {
        state.money -= cost;
        state.detectives.push(state.campaign ? campaignDetective(state.level, state.hireCount++) : generateDetective());
        addMessage(`Detektif baru direkrut! (-${fmtMoney(cost)})`);
      } else {
        addMessage("Uang tidak cukup untuk merekrut!");
      }
    } else if (action.type === "next") {
      state.day += 1;
      const dailyLog = [];

      state.cases.forEach((c) => {
        if (c.status === "assigned" && c.assignedDetectiveId) {
          const det = state.detectives.find((d) => d.id === c.assignedDetectiveId);
          if (det) {
            let score = 0;
            if (det.logic >= c.reqLogic) score++;
            if (det.stealth >= c.reqStealth) score++;
            if (det.charisma >= c.reqCharisma) score++;

            if (score >= 2) {
              state.money += c.reward;
              state.reputation += 1;
              dailyLog.push(`${det.name} menyelesaikan: ${c.title}! (+${fmtMoney(c.reward)})`);
            } else {
              state.reputation = Math.max(0, state.reputation - 1);
              dailyLog.push(`${det.name} gagal menyelesaikan: ${c.title}.`);
            }
            det.status = "idle";
            c.status = "completed";
          }
        }
      });

      state.cases = state.cases.filter((c) => c.status !== "completed");

      if (state.campaign) {
        state.cases = state.cases.filter((c) => c.status !== "available" || state.day - (c.createdDay || state.day) <= CASE_TTL_DAYS);
        const count = campaignCaseCount(state.level, state.day, { modifiers: state.modifiers });
        for (let i = 0; i < count; i++) {
          state.cases.push(campaignCase(state.level, state.day, i, { modifiers: state.modifiers }));
        }
      } else {
        const newCasesCount = Math.floor(Math.random() * 2) + 1;
        for (let i = 0; i < newCasesCount; i++) state.cases.push(generateCase(state.day));
      }

      const upkeep = upkeepCost();
      state.money -= upkeep;
      dailyLog.push(`Biaya operasional harian: -${fmtMoney(upkeep)}`);

      state.messages = dailyLog.slice(-3);
      state.selectedDetectiveId = null;
      state.selectedCaseId = null;

      if (state.campaign) {
        if (state.money >= state.targetMoney) { finishLevel(true); return; }
        if (state.money < 0) { finishLevel(false, "Agensi bangkrut: uang habis."); return; }
        if (state.day > state.dayLimit) { finishLevel(false, "Batas hari habis sebelum target tercapai."); return; }
      } else if (state.money < 0) {
        state.gameOver = true;
        state.result = "lose";
        dailyLog.push("AGENSI BANGKRUT!");
        state.messages = dailyLog.slice(-3);
        try {
          const best = localStorage.getItem(META.bestKey);
          const currentBest = best ? parseInt(best, 10) : 0;
          if (state.day > currentBest) localStorage.setItem(META.bestKey, state.day.toString());
        } catch (e) { /* abaikan */ }
      }
    } else if (action.type === "assign") {
      if (!state.selectedDetectiveId || !state.selectedCaseId) {
        addMessage("Pilih detektif dan kasus terlebih dahulu!");
        return;
      }
      const det = state.detectives.find((d) => d.id === state.selectedDetectiveId);
      const c = state.cases.find((x) => x.id === state.selectedCaseId);

      if (det && c && det.status === "idle" && c.status === "available") {
        det.status = "working";
        c.status = "assigned";
        c.assignedDetectiveId = det.id;
        addMessage(`${det.name} ditugaskan ke kasus: ${c.title}`);
        state.selectedDetectiveId = null;
        state.selectedCaseId = null;
      } else {
        addMessage("Detektif tidak siap atau kasus tidak tersedia!");
      }
    } else if (action.type === "selectDetective") {
      state.selectedDetectiveId = action.id === state.selectedDetectiveId ? null : action.id;
    } else if (action.type === "selectCase") {
      state.selectedCaseId = action.id === state.selectedCaseId ? null : action.id;
    }

    publish();
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  function handleClick(event) {
    const target = event.target;
    if (target.closest("[data-result-next]")) { nextLevel(); return; }
    if (target.closest("[data-result-retry]")) { restartLevel(); return; }
    if (target.closest("[data-help-close]")) { ui.hide("help"); return; }
    if (target.closest('[data-ui-action="help"]')) { ui.show("help"); return; }
    if (target.closest('[data-ui-action="exit"]')) { onExit(); return; }
    if (target.closest('[data-ui-action="restart"]')) { restartLevel(); return; }

    const actEl = target.closest("[data-act]");
    if (actEl) { submitAction({ type: actEl.dataset.act }); return; }

    if (!state || !canvas) return;
    if (ui.overlay("result") && !ui.overlay("result").hidden) return;
    if (ui.overlay("help") && !ui.overlay("help").hidden) return;

    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);

    if (state.gameOver) {
      if (!campaign) onExit();
      return;
    }

    const buttons = [
      { x: 20, y: 500, w: 200, h: 30, action: "hire" },
      { x: 240, y: 500, w: 200, h: 30, action: "assign" },
      { x: 460, y: 500, w: 200, h: 30, action: "next" },
    ];
    for (const btn of buttons) {
      if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
        submitAction({ type: btn.action });
        return;
      }
    }

    visibleDetectives().forEach((det, i) => {
      const dy = 95 + i * 60;
      if (x >= 30 && x <= 310 && y >= dy && y <= dy + 52) {
        submitAction({ type: "selectDetective", id: det.id });
      }
    });

    visibleCases().forEach((c, i) => {
      const cy = 95 + i * 60;
      if (x >= 350 && x <= 930 && y >= cy && y <= cy + 52) {
        submitAction({ type: "selectCase", id: c.id });
      }
    });
  }

  root.addEventListener("click", handleClick);

  if (online) {
    room.onRoom((nextRoom) => {
      roomData = nextRoom;
      render();
    });
    if (room.isHost) {
      state = createLegacyState();
      publish();
      room.onAction((action) => applyAction(action, 1));
    } else {
      room.onState((nextState) => {
        state = nextState;
        publish();
      });
      updateHud();
    }
  } else {
    startCampaignLevel((progress && progress.unlocked) || 1);
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
    },
  };
}
