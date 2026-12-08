/*
 * Bridge Construction Simulator
 * - Bangun jembatan dari node + balok, lalu uji terhadap beban.
 * - Campaign: 100 level handcrafted (data statis di file ini) + endless 101+.
 * - Level shape: { id, name, budget, gap, maxLoad, target, note }
 *     budget  : dana maksimum (balok = $50)
 *     gap     : bentang antar tepian (px) — menentukan kolom grid simpul
 *     maxLoad : gravitasi node beban saat pengujian (makin besar makin berat)
 *     target  : jumlah frame simulasi yang harus bertahan (win)
 *     note    : niat desain level (dokumentasi)
 * - Progress campaign disimpan di bridgeConstructionCampaignV1 (schema 1).
 */

import { createGameShell, CATEGORY_PRESETS } from "../JS/game-ui.js";

export const META = {
  id: "bridge-construction-sim", // harus sama dengan nama file (tanpa .js)
  name: "Bridge Construction Simulator",
  category: "puzzle",
  catLabel: "Simulasi",
  desc: "Bangun jembatan menggunakan node dan balok untuk menahan beban di tengah. Kelola anggaran Anda dengan bijak!",
  bg: ["#3b82f6", "#1e40af"],
  bestKey: "bridgeBuilderBest", // key lama: dibersihkan saat campaign pertama dimuat
};

/* ---------- campaign levels + endless generator ----------
 * 100 level predefined handcrafted (statis, di file ini).
 * Level 101+ memakai generator endless deterministik (seeded per level).
 * Progress disimpan dengan key berversi supaya progres lama tidak bocor.
 *
 * Solvability: setiap level divalidasi memakai simulasi fisika game ini
 * sendiri + desain referensi truss (Warren) yang muat di anggaran level. */
const CAMPAIGN_LEVELS = 100;
const CAMPAIGN_KEY = "bridgeConstructionCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_KEYS = ["bridgeBuilderBest"];
const BEAM_COST = 50;

/* Jumlah balok desain referensi truss per jumlah kolom grid.
 * Dipakai generator endless untuk menjamin anggaran cukup (fairness). */
const REFERENCE_BEAMS = { 3: 13, 5: 21, 7: 29 };

export const LEVELS = [
  { id: 1, name: "Langkah Pertama", budget: 900, gap: 360, maxLoad: 1.2, target: 240, note: "Truss dasar dengan anggaran longgar. Hubungkan beban ke tepi." },
  { id: 2, name: "Dua Tepi", budget: 900, gap: 370, maxLoad: 1.3, target: 240, note: "Truss dasar dengan anggaran longgar. Hubungkan beban ke tepi." },
  { id: 3, name: "Balok Pertama", budget: 900, gap: 370, maxLoad: 1.4, target: 240, note: "Truss dasar dengan anggaran longgar. Hubungkan beban ke tepi." },
  { id: 4, name: "Segitiga Kuat", budget: 900, gap: 380, maxLoad: 1.5, target: 250, note: "Truss dasar dengan anggaran longgar. Hubungkan beban ke tepi." },
  { id: 5, name: "Beban Ringan", budget: 900, gap: 390, maxLoad: 1.6, target: 250, note: "Truss dasar dengan anggaran longgar. Hubungkan beban ke tepi." },
  { id: 6, name: "Rentang Kecil", budget: 900, gap: 390, maxLoad: 1.6, target: 250, note: "Truss dasar dengan anggaran longgar. Hubungkan beban ke tepi." },
  { id: 7, name: "Anggaran Longgar", budget: 900, gap: 400, maxLoad: 1.7, target: 250, note: "Truss dasar dengan anggaran longgar. Hubungkan beban ke tepi." },
  { id: 8, name: "Uji Pertama", budget: 900, gap: 410, maxLoad: 1.8, target: 260, note: "Truss dasar dengan anggaran longgar. Hubungkan beban ke tepi." },
  { id: 9, name: "Tali Busur", budget: 900, gap: 410, maxLoad: 1.9, target: 260, note: "Truss dasar dengan anggaran longgar. Hubungkan beban ke tepi." },
  { id: 10, name: "Jembatan Aman", budget: 900, gap: 420, maxLoad: 2, target: 260, note: "Truss dasar dengan anggaran longgar. Hubungkan beban ke tepi." },
  { id: 11, name: "Rentang Bertambah", budget: 900, gap: 420, maxLoad: 2.1, target: 260, note: "Bentang bertambah; jaga simetri kiri dan kanan." },
  { id: 12, name: "Beban Ganda", budget: 900, gap: 430, maxLoad: 2.2, target: 270, note: "Bentang bertambah; jaga simetri kiri dan kanan." },
  { id: 13, name: "Diagonal Ganda", budget: 900, gap: 430, maxLoad: 2.3, target: 270, note: "Bentang bertambah; jaga simetri kiri dan kanan." },
  { id: 14, name: "Pilar Tengah", budget: 900, gap: 440, maxLoad: 2.4, target: 270, note: "Bentang bertambah; jaga simetri kiri dan kanan." },
  { id: 15, name: "Tepi Kanan", budget: 900, gap: 440, maxLoad: 2.4, target: 270, note: "Bentang bertambah; jaga simetri kiri dan kanan." },
  { id: 16, name: "Tepi Kiri", budget: 900, gap: 450, maxLoad: 2.5, target: 280, note: "Bentang bertambah; jaga simetri kiri dan kanan." },
  { id: 17, name: "Simetri", budget: 900, gap: 450, maxLoad: 2.6, target: 280, note: "Bentang bertambah; jaga simetri kiri dan kanan." },
  { id: 18, name: "Rangka Atas", budget: 850, gap: 460, maxLoad: 2.7, target: 280, note: "Bentang bertambah; jaga simetri kiri dan kanan." },
  { id: 19, name: "Rangka Bawah", budget: 850, gap: 460, maxLoad: 2.8, target: 280, note: "Bentang bertambah; jaga simetri kiri dan kanan." },
  { id: 20, name: "Seberang", budget: 850, gap: 470, maxLoad: 2.9, target: 290, note: "Bentang bertambah; jaga simetri kiri dan kanan." },
  { id: 21, name: "Kolom Kelima", budget: 850, gap: 470, maxLoad: 3, target: 290, note: "Kolom kelima muncul; rangka jadi lebih lebar." },
  { id: 22, name: "Jembatan Sedang", budget: 850, gap: 480, maxLoad: 3.1, target: 290, note: "Kolom kelima muncul; rangka jadi lebih lebar." },
  { id: 23, name: "Beban Menanjak", budget: 850, gap: 480, maxLoad: 3.2, target: 290, note: "Kolom kelima muncul; rangka jadi lebih lebar." },
  { id: 24, name: "Anggaran Menyusut", budget: 850, gap: 490, maxLoad: 3.2, target: 300, note: "Kolom kelima muncul; rangka jadi lebih lebar." },
  { id: 25, name: "Tiga Pilar", budget: 850, gap: 490, maxLoad: 3.3, target: 300, note: "Kolom kelima muncul; rangka jadi lebih lebar." },
  { id: 26, name: "Keseimbangan", budget: 1250, gap: 500, maxLoad: 3.4, target: 300, note: "Kolom kelima muncul; rangka jadi lebih lebar." },
  { id: 27, name: "Busur Atas", budget: 1250, gap: 500, maxLoad: 3.5, target: 300, note: "Kolom kelima muncul; rangka jadi lebih lebar." },
  { id: 28, name: "Kaki Lebar", budget: 1250, gap: 510, maxLoad: 3.6, target: 310, note: "Kolom kelima muncul; rangka jadi lebih lebar." },
  { id: 29, name: "Tarik Ulur", budget: 1250, gap: 510, maxLoad: 3.7, target: 310, note: "Kolom kelima muncul; rangka jadi lebih lebar." },
  { id: 30, name: "Setengah Jalan", budget: 1250, gap: 520, maxLoad: 3.8, target: 310, note: "Kolom kelima muncul; rangka jadi lebih lebar." },
  { id: 31, name: "Beban Berat", budget: 1250, gap: 520, maxLoad: 3.9, target: 310, note: "Beban menanjak; perkuat diagonal tengah." },
  { id: 32, name: "Tumpuan Ganda", budget: 1250, gap: 530, maxLoad: 4, target: 320, note: "Beban menanjak; perkuat diagonal tengah." },
  { id: 33, name: "Silang Penuh", budget: 1250, gap: 530, maxLoad: 4, target: 320, note: "Beban menanjak; perkuat diagonal tengah." },
  { id: 34, name: "Rangka Rapat", budget: 1250, gap: 540, maxLoad: 4.1, target: 320, note: "Beban menanjak; perkuat diagonal tengah." },
  { id: 35, name: "Tekanan Tengah", budget: 1250, gap: 540, maxLoad: 4.2, target: 320, note: "Beban menanjak; perkuat diagonal tengah." },
  { id: 36, name: "Anggaran Ketat", budget: 1250, gap: 550, maxLoad: 4.3, target: 320, note: "Beban menanjak; perkuat diagonal tengah." },
  { id: 37, name: "Diagonal Panjang", budget: 1250, gap: 550, maxLoad: 4.4, target: 330, note: "Beban menanjak; perkuat diagonal tengah." },
  { id: 38, name: "Pilar Ganda", budget: 1250, gap: 560, maxLoad: 4.5, target: 330, note: "Beban menanjak; perkuat diagonal tengah." },
  { id: 39, name: "Uji Beban", budget: 1250, gap: 570, maxLoad: 4.6, target: 330, note: "Beban menanjak; perkuat diagonal tengah." },
  { id: 40, name: "Jembatan Panjang", budget: 1250, gap: 570, maxLoad: 4.7, target: 330, note: "Beban menanjak; perkuat diagonal tengah." },
  { id: 41, name: "Kabel Tipis", budget: 1250, gap: 580, maxLoad: 4.8, target: 340, note: "Anggaran menyusut; setiap balok harus berguna." },
  { id: 42, name: "Rangka Ringan", budget: 1250, gap: 580, maxLoad: 4.8, target: 340, note: "Anggaran menyusut; setiap balok harus berguna." },
  { id: 43, name: "Sisa Sedikit", budget: 1250, gap: 590, maxLoad: 4.9, target: 340, note: "Anggaran menyusut; setiap balok harus berguna." },
  { id: 44, name: "Tumpuan Tiga", budget: 1250, gap: 590, maxLoad: 5, target: 340, note: "Anggaran menyusut; setiap balok harus berguna." },
  { id: 45, name: "Lengkung Dalam", budget: 1250, gap: 600, maxLoad: 5.1, target: 350, note: "Anggaran menyusut; setiap balok harus berguna." },
  { id: 46, name: "Menyeberang Sungai", budget: 1250, gap: 600, maxLoad: 5.2, target: 350, note: "Anggaran menyusut; setiap balok harus berguna." },
  { id: 47, name: "Beban Merata", budget: 1250, gap: 610, maxLoad: 5.3, target: 350, note: "Anggaran menyusut; setiap balok harus berguna." },
  { id: 48, name: "Simpul Rapat", budget: 1250, gap: 610, maxLoad: 5.4, target: 350, note: "Anggaran menyusut; setiap balok harus berguna." },
  { id: 49, name: "Tekanan Sisi", budget: 1250, gap: 620, maxLoad: 5.5, target: 360, note: "Anggaran menyusut; setiap balok harus berguna." },
  { id: 50, name: "Jembatan Tengah", budget: 1250, gap: 620, maxLoad: 5.6, target: 360, note: "Anggaran menyusut; setiap balok harus berguna." },
  { id: 51, name: "Balok Hemat", budget: 1200, gap: 630, maxLoad: 5.6, target: 360, note: "Bentang panjang; bagi beban ke beberapa simpul." },
  { id: 52, name: "Tarik Kencang", budget: 1200, gap: 630, maxLoad: 5.7, target: 360, note: "Bentang panjang; bagi beban ke beberapa simpul." },
  { id: 53, name: "Pilar Tinggi", budget: 1200, gap: 640, maxLoad: 5.8, target: 370, note: "Bentang panjang; bagi beban ke beberapa simpul." },
  { id: 54, name: "Rangka Silang", budget: 1200, gap: 650, maxLoad: 5.9, target: 370, note: "Bentang panjang; bagi beban ke beberapa simpul." },
  { id: 55, name: "Uji Ketat", budget: 1200, gap: 650, maxLoad: 6, target: 370, note: "Bentang panjang; bagi beban ke beberapa simpul." },
  { id: 56, name: "Sedikit Sisa", budget: 1200, gap: 660, maxLoad: 6.1, target: 370, note: "Bentang panjang; bagi beban ke beberapa simpul." },
  { id: 57, name: "Lengkung Luar", budget: 1200, gap: 660, maxLoad: 6.2, target: 380, note: "Bentang panjang; bagi beban ke beberapa simpul." },
  { id: 58, name: "Titik Lemah", budget: 1200, gap: 670, maxLoad: 6.3, target: 380, note: "Bentang panjang; bagi beban ke beberapa simpul." },
  { id: 59, name: "Perkuat Tepi", budget: 1200, gap: 670, maxLoad: 6.4, target: 380, note: "Bentang panjang; bagi beban ke beberapa simpul." },
  { id: 60, name: "Tepi Sungai", budget: 1200, gap: 680, maxLoad: 6.4, target: 380, note: "Bentang panjang; bagi beban ke beberapa simpul." },
  { id: 61, name: "Beban Berlipat", budget: 1200, gap: 680, maxLoad: 6.5, target: 390, note: "Beban berat; rangka penuh lebih aman daripada setengah." },
  { id: 62, name: "Anggaran Tipis", budget: 1200, gap: 680, maxLoad: 6.6, target: 390, note: "Beban berat; rangka penuh lebih aman daripada setengah." },
  { id: 63, name: "Rangka Penuh", budget: 1200, gap: 690, maxLoad: 6.7, target: 390, note: "Beban berat; rangka penuh lebih aman daripada setengah." },
  { id: 64, name: "Tumpuan Lebar", budget: 1200, gap: 690, maxLoad: 6.8, target: 390, note: "Beban berat; rangka penuh lebih aman daripada setengah." },
  { id: 65, name: "Tarik Dalam", budget: 1200, gap: 700, maxLoad: 6.9, target: 400, note: "Beban berat; rangka penuh lebih aman daripada setengah." },
  { id: 66, name: "Simpul Kuat", budget: 1200, gap: 700, maxLoad: 7, target: 400, note: "Beban berat; rangka penuh lebih aman daripada setengah." },
  { id: 67, name: "Uji Panjang", budget: 1200, gap: 710, maxLoad: 7.1, target: 400, note: "Beban berat; rangka penuh lebih aman daripada setengah." },
  { id: 68, name: "Sisa Minim", budget: 1200, gap: 710, maxLoad: 7.2, target: 400, note: "Beban berat; rangka penuh lebih aman daripada setengah." },
  { id: 69, name: "Lengkung Atas", budget: 1200, gap: 710, maxLoad: 7.2, target: 400, note: "Beban berat; rangka penuh lebih aman daripada setengah." },
  { id: 70, name: "Jembatan Tujuh", budget: 1200, gap: 720, maxLoad: 7.3, target: 410, note: "Beban berat; rangka penuh lebih aman daripada setengah." },
  { id: 71, name: "Tujuh Kolom", budget: 1200, gap: 720, maxLoad: 7.4, target: 410, note: "Tujuh kolom; kelola simpul dengan rapi." },
  { id: 72, name: "Beban Tinggi", budget: 1200, gap: 730, maxLoad: 7.5, target: 410, note: "Tujuh kolom; kelola simpul dengan rapi." },
  { id: 73, name: "Rangka Lebar", budget: 1200, gap: 730, maxLoad: 7.6, target: 410, note: "Tujuh kolom; kelola simpul dengan rapi." },
  { id: 74, name: "Diagonal Rapat", budget: 1600, gap: 740, maxLoad: 7.7, target: 420, note: "Tujuh kolom; kelola simpul dengan rapi." },
  { id: 75, name: "Anggaran Sempit", budget: 1600, gap: 740, maxLoad: 7.8, target: 420, note: "Tujuh kolom; kelola simpul dengan rapi." },
  { id: 76, name: "Tumpuan Penuh", budget: 1600, gap: 740, maxLoad: 7.9, target: 420, note: "Tujuh kolom; kelola simpul dengan rapi." },
  { id: 77, name: "Tekanan Besar", budget: 1600, gap: 740, maxLoad: 8, target: 420, note: "Tujuh kolom; kelola simpul dengan rapi." },
  { id: 78, name: "Simpul Banyak", budget: 1600, gap: 750, maxLoad: 8, target: 430, note: "Tujuh kolom; kelola simpul dengan rapi." },
  { id: 79, name: "Uji Berat", budget: 1600, gap: 750, maxLoad: 8.1, target: 430, note: "Tujuh kolom; kelola simpul dengan rapi." },
  { id: 80, name: "Jembatan Besar", budget: 1600, gap: 760, maxLoad: 8.2, target: 430, note: "Tujuh kolom; kelola simpul dengan rapi." },
  { id: 81, name: "Nyaris Batas", budget: 1600, gap: 760, maxLoad: 8.3, target: 430, note: "Nyaris batas; sisa anggaran menipis." },
  { id: 82, name: "Balok Terakhir", budget: 1600, gap: 770, maxLoad: 8.4, target: 440, note: "Nyaris batas; sisa anggaran menipis." },
  { id: 83, name: "Sisa Sedikit Lagi", budget: 1600, gap: 770, maxLoad: 8.5, target: 440, note: "Nyaris batas; sisa anggaran menipis." },
  { id: 84, name: "Rangka Master", budget: 1550, gap: 770, maxLoad: 8.6, target: 440, note: "Nyaris batas; sisa anggaran menipis." },
  { id: 85, name: "Beban Puncak", budget: 1550, gap: 780, maxLoad: 8.7, target: 440, note: "Nyaris batas; sisa anggaran menipis." },
  { id: 86, name: "Anggaran Puncak", budget: 1550, gap: 780, maxLoad: 8.8, target: 450, note: "Nyaris batas; sisa anggaran menipis." },
  { id: 87, name: "Tarik Maksimal", budget: 1550, gap: 790, maxLoad: 8.8, target: 450, note: "Nyaris batas; sisa anggaran menipis." },
  { id: 88, name: "Simpul Terakhir", budget: 1550, gap: 790, maxLoad: 8.9, target: 450, note: "Nyaris batas; sisa anggaran menipis." },
  { id: 89, name: "Uji Terakhir", budget: 1550, gap: 800, maxLoad: 9, target: 450, note: "Nyaris batas; sisa anggaran menipis." },
  { id: 90, name: "Jembatan Panjang Sekali", budget: 1550, gap: 800, maxLoad: 9.1, target: 460, note: "Nyaris batas; sisa anggaran menipis." },
  { id: 91, name: "Batas Sungai", budget: 1550, gap: 800, maxLoad: 9.2, target: 460, note: "Semua batas: bentang maksimum, beban tinggi, anggaran tipis." },
  { id: 92, name: "Nyaris Runtuh", budget: 1550, gap: 800, maxLoad: 9.3, target: 460, note: "Semua batas: bentang maksimum, beban tinggi, anggaran tipis." },
  { id: 93, name: "Keseimbangan Sempurna", budget: 1550, gap: 810, maxLoad: 9.4, target: 460, note: "Semua batas: bentang maksimum, beban tinggi, anggaran tipis." },
  { id: 94, name: "Rangka Emas", budget: 1550, gap: 810, maxLoad: 9.5, target: 470, note: "Semua batas: bentang maksimum, beban tinggi, anggaran tipis." },
  { id: 95, name: "Beban Raksasa", budget: 1550, gap: 820, maxLoad: 9.6, target: 470, note: "Semua batas: bentang maksimum, beban tinggi, anggaran tipis." },
  { id: 96, name: "Anggaran Emas", budget: 1550, gap: 820, maxLoad: 9.6, target: 470, note: "Semua batas: bentang maksimum, beban tinggi, anggaran tipis." },
  { id: 97, name: "Tarik Ulur Terakhir", budget: 1550, gap: 830, maxLoad: 9.7, target: 470, note: "Semua batas: bentang maksimum, beban tinggi, anggaran tipis." },
  { id: 98, name: "Simpul Emas", budget: 1550, gap: 830, maxLoad: 9.8, target: 480, note: "Semua batas: bentang maksimum, beban tinggi, anggaran tipis." },
  { id: 99, name: "Ujian Master", budget: 1550, gap: 840, maxLoad: 9.9, target: 480, note: "Semua batas: bentang maksimum, beban tinggi, anggaran tipis." },
  { id: 100, name: "Jembatan Sang Master", budget: 1550, gap: 840, maxLoad: 10, target: 480, note: "Semua batas: bentang maksimum, beban tinggi, anggaran tipis." },
];

const LEVEL_BY_ID = new Map(LEVELS.map((level) => [level.id, level]));
const ROW_YS = [150, 250, 350, 400];
const BANK_YS = [200, 300, 400];
const LOAD_FAIL_Y = 400;
const WATER_Y = 480;

/** Mode online mempertahankan layout klasik (bentang penuh, 5 kolom, $1000). */
const CLASSIC_LEVEL = {
  id: 0, name: "Classic", budget: 1000, gap: 800, maxLoad: 2.5, target: 400,
  note: "Layout klasik untuk mode room online.", cols: 5,
};

function levelCols(level) {
  if (level.cols) return level.cols;
  return level.gap < 500 ? 3 : level.gap < 740 ? 5 : 7;
}

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Endless 101+: parameter naik perlahan dengan cap fairness:
 * bentang <= 840, beban <= 14, target <= 540 frame, dan anggaran selalu
 * >= biaya truss referensi + $100 (dijamin solvable). */
function generateEndlessLevel(n) {
  const t = Math.max(0, n - CAMPAIGN_LEVELS - 1);
  const rnd = seededRandom((0x9E3779B9 ^ Math.imul(n, 2654435761)) >>> 0);
  const gap = Math.min(840, 800 + Math.min(40, t * 2) + Math.round(rnd() * 4) * 10);
  const cols = levelCols({ gap });
  const maxLoad = Math.min(14, Math.round((9.5 + t * 0.08 + rnd() * 0.5) * 10) / 10);
  const target = Math.min(540, 460 + Math.floor(t / 3) * 5 + Math.round(rnd() * 2) * 10);
  const budget = REFERENCE_BEAMS[cols] * BEAM_COST + 100 + Math.round(rnd() * 4) * 50;
  return {
    id: n,
    name: "Endless " + n,
    budget,
    gap,
    maxLoad,
    target,
    note: "Generator endless deterministik dengan batas fairness.",
  };
}

const endlessCache = new Map();

/** Level untuk nomor berapa pun: 1-100 statis, 101+ generator endless. */
export function levelFor(n) {
  const levelNo = Math.max(1, Math.floor(Number(n) || 1));
  if (levelNo <= CAMPAIGN_LEVELS) return LEVEL_BY_ID.get(levelNo) || LEVELS[0];
  if (!endlessCache.has(levelNo)) endlessCache.set(levelNo, generateEndlessLevel(levelNo));
  return endlessCache.get(levelNo);
}

/* ---------- progress (versioned campaign key) ---------- */
function freshProgress() {
  return { schema: CAMPAIGN_SCHEMA, unlocked: 1, best: {} };
}

function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
    if (raw && raw.schema === CAMPAIGN_SCHEMA) {
      const best = {};
      if (raw.best && typeof raw.best === "object") {
        for (const [key, value] of Object.entries(raw.best)) {
          const levelNo = Math.floor(Number(key));
          const score = Math.floor(Number(value));
          if (levelNo >= 1 && score >= 0) best[levelNo] = score;
        }
      }
      return {
        schema: CAMPAIGN_SCHEMA,
        unlocked: Math.max(1, Math.min(9999, Math.floor(Number(raw.unlocked) || 1))),
        best,
      };
    }
  } catch { /* storage rusak: mulai baru */ }
  // Progress lama (sebelum campaign) dibersihkan supaya tidak bocor.
  try { for (const key of LEGACY_KEYS) localStorage.removeItem(key); } catch { /* noop */ }
  return freshProgress();
}

function saveProgress(progress) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: progress.unlocked | 0,
      best: progress.best || {},
    }));
  } catch { /* noop */ }
}

/* ---------- level geometry + state ---------- */
export function getInitialState(level = LEVELS[0]) {
  const gap = Math.max(320, Math.min(840, Number(level.gap) || 800));
  const cols = levelCols(level);
  const leftX = (960 - gap) / 2;
  const rightX = leftX + gap;
  const nodes = [];

  // Tepian kiri & kanan (dipaku)
  for (const y of BANK_YS) nodes.push({ x: leftX, y, oldx: leftX, oldy: y, pinned: true });
  for (const y of BANK_YS) nodes.push({ x: rightX, y, oldx: rightX, oldy: y, pinned: true });

  // Grid simpul di tengah
  for (let col = 0; col < cols; col++) {
    const x = leftX + ((col + 1) * gap) / (cols + 1);
    for (const y of ROW_YS) {
      nodes.push({ x, y, oldx: x, oldy: y, pinned: false, isLoad: false });
    }
  }
  // Node beban: baris teratas, kolom tengah.
  const loadIndex = 6 + Math.floor(cols / 2) * ROW_YS.length;
  nodes[loadIndex].isLoad = true;

  return {
    levelId: level.id || 1,
    levelName: level.name || "Level",
    gap,
    cols,
    leftX,
    rightX,
    nodes,
    beams: [],
    budget: Math.max(0, Math.floor(Number(level.budget) || 1000)),
    beamCost: BEAM_COST,
    maxLoad: Math.max(0.5, Number(level.maxLoad) || 2.5),
    target: Math.max(60, Math.floor(Number(level.target) || 400)),
    phase: "building", // building, testing, won, lost
    selectedNode: null,
    simFrame: 0,
    message: "",
    startedAt: Date.now(),
    endedAt: null,
    saved: false,
  };
}

/** Simulasi fisika sederhana (Verlet + constraint balok). Diekspor untuk validasi. */
export function updatePhysics(st) {
  if (st.phase !== "testing") return;
  const nodes = st.nodes;
  const beams = st.beams;

  // 1. Verlet Integration (Gerak & Gravitasi)
  for (const node of nodes) {
    if (!node.pinned) {
      const vx = (node.x - node.oldx) * 0.98; // Gesekan udara
      const vy = (node.y - node.oldy) * 0.98;
      node.oldx = node.x;
      node.oldy = node.y;
      node.x += vx;
      node.y += vy;
      // Gravitasi lebih berat pada node beban
      node.y += node.isLoad ? st.maxLoad : 0.5;
    }
  }

  // 2. Constraint Satisfaction (Kekakuan Balok)
  for (let iter = 0; iter < 5; iter++) {
    for (const beam of beams) {
      const n1 = nodes[beam.n1];
      const n2 = nodes[beam.n2];
      const dx = n2.x - n1.x;
      const dy = n2.y - n1.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist === 0) continue;

      const diff = (beam.length - dist) / dist;
      const offsetX = dx * diff * 0.5;
      const offsetY = dy * diff * 0.5;

      if (!n1.pinned) { n1.x -= offsetX; n1.y -= offsetY; }
      if (!n2.pinned) { n2.x += offsetX; n2.y += offsetY; }
    }
  }

  // 3. Kolisi dengan Tanah/Air
  for (const node of nodes) {
    if (!node.pinned && node.y > WATER_Y) {
      node.y = WATER_Y;
      node.oldy = node.y; // Hentikan pantulan
    }
  }

  // 4. Cek Menang/Kalah
  const loadNode = nodes.find((n) => n.isLoad);
  if (loadNode && loadNode.y > LOAD_FAIL_Y) {
    st.phase = "lost";
    st.message = "Jembatan Runtuh!";
  } else {
    st.simFrame++;
    if (st.simFrame > st.target) {
      st.phase = "won";
      st.message = "Jembatan Berhasil Bertahan!";
    }
  }
}

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  let animationId = null;
  let progress = online ? freshProgress() : loadProgress();
  let levelNum = online ? 1 : progress.unlocked;
  let level = online ? CLASSIC_LEVEL : levelFor(levelNum);

  const ui = createGameShell(root, {
    prefix: "bridge-construction-simulator",
    category,
    hud: {
      chips: [
        CATEGORY_PRESETS.puzzle[0],
        { key: "target", label: "TARGET" },
        ...CATEGORY_PRESETS.puzzle.slice(1),
      ],
      values: {
        level: online ? "Online" : "1/100",
        target: "240f",
        score: level.budget,
        best: 0,
        time: "0s",
        moves: 0,
      },
      hiddenActions: ["cheats", "pause"],
    },
    board: { type: "canvas", width: 960, height: 540 },
    info: [
      { raw: '<span class="gui-chip">ANGGARAN <b data-info="budget">$0</b></span>' },
      { raw: '<span class="gui-chip">FASE <b data-info="phase">BUILDING</b></span>' },
      { raw: '<span class="gui-chip">BALOK <b data-info="beams">0</b></span>' },
      { raw: '<span class="gui-chip">BEBAN <b data-info="load">1.0x</b></span>' },
    ],
    controls: [
      { id: "test", label: "Uji Jembatan", attrs: { "data-action": "test" } },
      { id: "reset", label: "Reset Level", attrs: { "data-action": "reset" } },
      { id: "clear", label: "Hapus Semua Balok", attrs: { "data-action": "clear" } },
    ],
    overlays: {
      help: {
        title: "Cara Bermain",
        closeLabel: "Tutup",
        closeAction: "help-close",
        sections: [
          {
            title: "Aturan",
            items: [
              "Klik dua node (titik) untuk membangun balok penghubung (Biaya: $50).",
              "Node di tepi kiri dan kanan sudah terpaku (tidak bisa bergerak).",
              "Node merah di tengah atas adalah 'Beban' yang diberi gravitasi ekstra saat pengujian.",
              "Tekan Uji Jembatan: jembatan harus bertahan sampai target frame tanpa beban menyentuh air.",
              "Sisa anggaran setelah level selesai dihitung sebagai skor.",
            ],
          },
          {
            title: "Campaign",
            items: [
              "Level 1-100 adalah level handcrafted; progress tersimpan otomatis saat menang.",
              "Level 101+ adalah generator endless: bentang, beban, dan target naik perlahan.",
              "Setiap level punya bentang, anggaran, beban, dan target sendiri.",
            ],
          },
        ],
        note: "Tekan H untuk membuka panduan ini lagi",
        primary: "Mengerti",
        primaryAction: "help-close",
      },
      win: {
        title: "Jembatan Berhasil Bertahan!",
        body: '<p data-win-sub style="margin:0"></p>',
        primary: "Level Berikutnya",
        primaryAction: "next",
        actions: [{ label: "Ulangi", attrs: " data-retry" }],
      },
      lose: {
        title: "Jembatan Runtuh!",
        body: '<p data-lose-sub style="margin:0">Beban jatuh ke air. Perkuat rangka atau kurangi panjang bentang balok, lalu coba lagi.</p>',
        primary: "Coba Lagi",
        primaryAction: "retry",
      },
    },
  });

  const canvas = root.querySelector('[data-board] canvas');

  function levelLabel() {
    if (online) return "Online";
    if (levelNum <= CAMPAIGN_LEVELS) return levelNum + "/" + CAMPAIGN_LEVELS;
    return "Endless " + levelNum;
  }

  function elapsedLabel() {
    if (!state) return "0s";
    const end = state.endedAt || Date.now();
    const seconds = Math.max(0, Math.floor((end - state.startedAt) / 1000));
    const minutes = Math.floor(seconds / 60);
    return minutes + ":" + String(seconds % 60).padStart(2, "0");
  }

  function render() {
    if (!state || !canvas) return;
    const ctx = canvas.getContext("2d");

    // Bersihkan canvas
    ctx.fillStyle = "#87CEEB"; // Langit
    ctx.fillRect(0, 0, 960, 540);

    // Gambar Air
    ctx.fillStyle = "#1E90FF";
    ctx.fillRect(0, WATER_Y, 960, 540 - WATER_Y);

    // Gambar Tepian Daratan
    ctx.fillStyle = "#8B4513";
    ctx.fillRect(0, 200, state.leftX, 340);
    ctx.fillRect(state.rightX, 200, 960 - state.rightX, 340);

    // Gambar Balok
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 4;
    for (const beam of state.beams) {
      const n1 = state.nodes[beam.n1];
      const n2 = state.nodes[beam.n2];
      ctx.beginPath();
      ctx.moveTo(n1.x, n1.y);
      ctx.lineTo(n2.x, n2.y);
      ctx.stroke();
    }

    // Gambar Node
    for (let i = 0; i < state.nodes.length; i++) {
      const node = state.nodes[i];
      ctx.beginPath();
      const radius = state.selectedNode === i ? 8 : 5;
      ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);

      if (node.pinned) {
        ctx.fillStyle = "#555";
      } else if (node.isLoad) {
        ctx.fillStyle = "#FF4500";
      } else {
        ctx.fillStyle = "#FFF";
      }
      ctx.fill();

      ctx.strokeStyle = state.selectedNode === i ? "#00FF00" : "#000";
      ctx.lineWidth = state.selectedNode === i ? 3 : 1;
      ctx.stroke();

      // Indikator visual beban
      if (node.isLoad) {
        ctx.fillStyle = "#FFF";
        ctx.font = "bold 10px Arial";
        ctx.fillText("BEBAN " + state.maxLoad.toFixed(1) + "x", node.x - 30, node.y - 15);
      }
    }

    // HUD + info panel
    ui.setChip("level", levelLabel());
    ui.setChip("target", state.target + "f");
    ui.setChip("score", "$" + state.budget);
    ui.setChip("best", "$" + (online ? 0 : (progress.best[levelNum] || 0)));
    ui.setChip("time", elapsedLabel());
    ui.setChip("moves", state.beams.length);
    const info = {
      budget: "$" + state.budget,
      phase: state.phase.toUpperCase(),
      beams: state.beams.length,
      load: state.maxLoad.toFixed(1) + "x",
    };
    for (const [key, value] of Object.entries(info)) {
      const el = root.querySelector(`[data-info="${key}"]`);
      if (el) el.textContent = String(value);
    }

    // Overlay hasil
    const winOverlay = ui.overlay("win");
    const loseOverlay = ui.overlay("lose");
    if (winOverlay) {
      winOverlay.hidden = state.phase !== "won";
      const sub = winOverlay.querySelector("[data-win-sub]");
      if (sub && state.phase === "won") {
        const nextLabel = levelNum === CAMPAIGN_LEVELS ? "Mulai Endless" : "Level Berikutnya";
        const nextBtn = winOverlay.querySelector("[data-next]");
        if (nextBtn) nextBtn.textContent = nextLabel;
        sub.textContent = online
          ? `Sisa anggaran: $${state.budget}.`
          : `Level ${levelNum} · ${state.levelName} · sisa anggaran $${state.budget} (${state.beams.length} balok).`;
      }
    }
    if (loseOverlay) loseOverlay.hidden = state.phase !== "lost";
  }

  function publish() {
    render();
    if (online && room.isHost) {
      room.publishState(state).catch(console.warn);
    }
  }

  function startLevel(n) {
    levelNum = Math.max(1, Math.floor(Number(n) || 1));
    level = online ? CLASSIC_LEVEL : levelFor(levelNum);
    state = getInitialState(level);
    publish();
  }

  function finishLevel() {
    if (!state || state.saved) return;
    if (state.phase !== "won" && state.phase !== "lost") return;
    state.saved = true;
    state.endedAt = Date.now();
    if (state.phase === "won" && !online) {
      progress.best[levelNum] = Math.max(progress.best[levelNum] || 0, state.budget);
      progress.unlocked = Math.max(progress.unlocked, Math.min(9999, levelNum + 1));
      saveProgress(progress);
    }
  }

  function applyAction(action, actor) {
    if (!state || !action) return;

    if (action.type === "test" && state.phase === "building") {
      state.phase = "testing";
      state.simFrame = 0;
      state.message = "";
      // Reset kecepatan awal agar tidak ada ledakan fisika
      for (const n of state.nodes) {
        n.oldx = n.x;
        n.oldy = n.y;
      }
    } else if (action.type === "reset") {
      startLevel(levelNum);
      return;
    } else if (action.type === "clear") {
      const fresh = getInitialState(level);
      state.nodes = fresh.nodes;
      state.beams = [];
      state.budget = fresh.budget;
      state.phase = "building";
      state.selectedNode = null;
      state.simFrame = 0;
      state.message = "";
      state.endedAt = null;
      state.saved = false;
    } else if (action.type === "next") {
      if (state.phase === "won") startLevel(levelNum + 1);
      return;
    } else if (action.type === "retry") {
      startLevel(levelNum);
      return;
    } else if (action.type === "canvas-click" && state.phase === "building") {
      let closest = null;
      let minDist = 25;
      for (let i = 0; i < state.nodes.length; i++) {
        const n = state.nodes[i];
        const dist = Math.sqrt((n.x - action.x) ** 2 + (n.y - action.y) ** 2);
        if (dist < minDist) {
          minDist = dist;
          closest = i;
        }
      }

      if (closest !== null) {
        if (state.selectedNode === null) {
          state.selectedNode = closest;
        } else if (state.selectedNode === closest) {
          state.selectedNode = null; // Deselect
        } else {
          const n1 = state.selectedNode;
          const n2 = closest;

          // Cek apakah balok sudah ada
          const exists = state.beams.some(
            (b) => (b.n1 === n1 && b.n2 === n2) || (b.n1 === n2 && b.n2 === n1)
          );

          if (!exists && state.budget >= state.beamCost) {
            const nodeA = state.nodes[n1];
            const nodeB = state.nodes[n2];
            const length = Math.sqrt((nodeA.x - nodeB.x) ** 2 + (nodeA.y - nodeB.y) ** 2);
            state.beams.push({ n1, n2, length });
            state.budget -= state.beamCost;
          }
          state.selectedNode = null;
        }
      } else {
        state.selectedNode = null; // Klik di ruang kosong membatalkan pilihan
      }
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
    if (event.target.closest("[data-exit]")) {
      onExit();
      return;
    }
    if (event.target.closest("[data-help]")) {
      const help = ui.overlay("help");
      if (help) help.hidden = !help.hidden;
      return;
    }
    if (event.target.closest("[data-restart]")) {
      submitAction({ type: "reset" });
      return;
    }
    if (event.target.closest('[data-action="test"]')) {
      submitAction({ type: "test" });
      return;
    }
    if (event.target.closest('[data-action="reset"]')) {
      submitAction({ type: "reset" });
      return;
    }
    if (event.target.closest('[data-action="clear"]')) {
      submitAction({ type: "clear" });
      return;
    }
    if (event.target.closest("[data-next]")) {
      submitAction({ type: "next" });
      return;
    }
    if (event.target.closest("[data-retry]")) {
      submitAction({ type: "retry" });
      return;
    }
    if (event.target.closest('[data-ui-action="help-close"]')) {
      const help = ui.overlay("help");
      if (help) help.hidden = true;
      return;
    }

    if (canvas && event.target === canvas) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const x = (event.clientX - rect.left) * scaleX;
      const y = (event.clientY - rect.top) * scaleY;
      submitAction({ type: "canvas-click", x, y });
    }
  }

  // Game Loop untuk fisika
  function gameLoop() {
    if (state) ui.setChip("time", elapsedLabel()); // jam berjalan walau sedang membangun
    if (state && state.phase === "testing") {
      const isHost = !online || (online && room.isHost);
      if (isHost) {
        updatePhysics(state);
        finishLevel();
        publish();
      }
    }
    animationId = requestAnimationFrame(gameLoop);
  }

  root.addEventListener("click", handleClick);

  if (online) {
    room.onRoom((nextRoom) => {
      roomData = nextRoom;
      render();
    });
    if (room.isHost) {
      startLevel(1);
      room.onAction((action) => applyAction(action, 1));
    } else {
      room.onState((nextState) => {
        state = nextState;
        render();
      });
    }
  } else {
    startLevel(levelNum);
  }

  animationId = requestAnimationFrame(gameLoop);

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      if (animationId) cancelAnimationFrame(animationId);
    },
  };
}
