/*
 * Campaign data for bridge-construction-sim.
 *
 * Levels 1-100 are the legacy handcrafted LEVELS array from
 * Gaming/bridge-construction-sim.js (same order and parameters). 101+ is the
 * legacy deterministic endless generator: a seeded RNG slowly raises the span,
 * load and target while the budget always covers the reference truss.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  BEAM_COST,
  MAX_GAP,
  MAX_LOAD,
  MAX_TARGET,
  REFERENCE_BEAMS,
  createSeededRandom,
  levelCols,
} from "./logic";

export interface BridgeLevel extends PuzzleLevelData {
  name: string;
  budget: number;
  gap: number;
  maxLoad: number;
  target: number;
  cols?: number;
  note?: string;
}

interface LegacyLevel {
  id: number;
  name: string;
  budget: number;
  gap: number;
  maxLoad: number;
  target: number;
  note: string;
}

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/bridge-construction-sim.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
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

function toLevel(entry: LegacyLevel): BridgeLevel {
  return {
    name: entry.name,
    budget: entry.budget,
    gap: entry.gap,
    maxLoad: entry.maxLoad,
    target: entry.target,
    note: entry.note,
    objective: { type: "solve" },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/**
 * Endless 101+: the legacy generator. Parameters rise slowly with fairness
 * caps (span <= 840, load <= 14, target <= 540 frames) and the budget is
 * always the reference truss cost + $100, so every generated level is
 * solvable with the reference truss.
 */
export function generateEndlessLevel(index: number): BridgeLevel {
  const level = Number.isFinite(index) ? Math.max(CAMPAIGN_LEVELS + 1, Math.floor(index)) : CAMPAIGN_LEVELS + 1;
  const t = Math.max(0, level - CAMPAIGN_LEVELS - 1);
  const rnd = createSeededRandom((0x9e3779b9 ^ Math.imul(level, 2654435761)) >>> 0);
  const gap = Math.min(MAX_GAP, 800 + Math.min(40, t * 2) + Math.round(rnd() * 4) * 10);
  const cols = levelCols({ gap });
  const maxLoad = Math.min(MAX_LOAD, Math.round((9.5 + t * 0.08 + rnd() * 0.5) * 10) / 10);
  const target = Math.min(MAX_TARGET, 460 + Math.floor(t / 3) * 5 + Math.round(rnd() * 2) * 10);
  const budget = (REFERENCE_BEAMS[cols] ?? 21) * BEAM_COST + 100 + Math.round(rnd() * 4) * 50;

  return {
    name: `Endless ${level}`,
    budget,
    gap,
    maxLoad,
    target,
    note: "Deterministic endless generator with fairness caps.",
    objective: { type: "solve" },
  };
}

export const bridgeConstructionCampaign: LevelCampaign<BridgeLevel> = {
  gameId: "bridge-construction-sim",
  levels: staticLevels("bridge-construction-sim", LEGACY_LEVELS.map(toLevel), {
    difficulty: difficultyFor,
  }),
  generate(index) {
    return {
      id: `bridge-construction-sim-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): BridgeLevel {
  return getLevel(bridgeConstructionCampaign, index).data;
}
