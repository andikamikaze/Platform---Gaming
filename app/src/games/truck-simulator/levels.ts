/*
 * Campaign data for truck-simulator. Levels 1-100 are the handcrafted LEVELS
 * table ported verbatim from Gaming/truck-simulator.js; 101+ reuses the legacy
 * deterministic endless generator (seeded by level number, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_TOTAL,
  START_X,
  START_Y,
  type Point,
  type TrafficRect,
  type TruckJob,
  type TruckLevelDef,
  clampLevel,
  mulberry32,
  pathLength,
} from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

interface LegacyLevelRow {
  id: number;
  name: string;
  timeLimitSec: number;
  jobs: TruckJob[];
  traffic: TrafficRect[];
  speedMul: number;
  turn: number;
  note: string;
}

/* Ported verbatim from Gaming/truck-simulator.js (LEVELS). */
const LEGACY_LEVELS: readonly LegacyLevelRow[] = [
  { id: 1, name: "Pengiriman Pertama", timeLimitSec: 21, jobs: [{ cargo: { x: 200, y: 400 }, drop: { x: 760, y: 140 } }], traffic: [], speedMul: 1, turn: 1, note: "Rute lurus pertama: ambil kargo lalu antar ke zona tujuan." },
  { id: 2, name: "Seberang Kota", timeLimitSec: 26, jobs: [{ cargo: { x: 760, y: 400 }, drop: { x: 200, y: 140 } }], traffic: [], speedMul: 1, turn: 1, note: "Balik arah: tujuan ada di seberang kota." },
  { id: 3, name: "Zigzag Halus", timeLimitSec: 20, jobs: [{ cargo: { x: 160, y: 270 }, drop: { x: 800, y: 270 } }], traffic: [], speedMul: 1, turn: 1, note: "Jalan tengah: jaga kecepatan saat menyeberang." },
  { id: 4, name: "Naik Turun", timeLimitSec: 20, jobs: [{ cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [], speedMul: 1, turn: 1, note: "Dari bawah ke atas: rem sebelum zona tujuan." },
  { id: 5, name: "Diagonal", timeLimitSec: 19, jobs: [{ cargo: { x: 180, y: 120 }, drop: { x: 780, y: 420 } }], traffic: [], speedMul: 1, turn: 1, note: "Diagonal penuh: truk punya inersia, mulai belok lebih awal." },
  { id: 6, name: "Pusat ke Tepi", timeLimitSec: 20, jobs: [{ cargo: { x: 480, y: 270 }, drop: { x: 120, y: 120 } }], traffic: [], speedMul: 1, turn: 1, note: "Mulai dari tengah, keluar ke sudut barat laut." },
  { id: 7, name: "Tepi ke Pusat", timeLimitSec: 24, jobs: [{ cargo: { x: 840, y: 420 }, drop: { x: 480, y: 270 } }], traffic: [], speedMul: 1, turn: 1, note: "Dari sudut tenggara kembali ke tengah." },
  { id: 8, name: "Balik Arah", timeLimitSec: 27, jobs: [{ cargo: { x: 820, y: 100 }, drop: { x: 140, y: 440 } }], traffic: [], speedMul: 1, turn: 1, note: "Lintas penuh diagonal: jangan menabrak batas arena." },
  { id: 9, name: "Dua Sudut", timeLimitSec: 23, jobs: [{ cargo: { x: 120, y: 420 }, drop: { x: 840, y: 120 } }], traffic: [], speedMul: 1, turn: 1, note: "Sudut barat daya ke timur laut." },
  { id: 10, name: "Lingkar Luar", timeLimitSec: 20, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 440 } }], traffic: [], speedMul: 1, turn: 1, note: "Rute terpanjang tier pertama." },
  { id: 11, name: "Gudang Kecil", timeLimitSec: 20, jobs: [{ cargo: { x: 180, y: 400 }, drop: { x: 780, y: 140 } }], traffic: [{ x: 450, y: 260, w: 140, h: 32 }], speedMul: 1, turn: 1, note: "Trailer pertama: lewati di sisi atas atau bawah." },
  { id: 12, name: "Dua Kiriman", timeLimitSec: 33, jobs: [{ cargo: { x: 160, y: 120 }, drop: { x: 800, y: 420 } }, { cargo: { x: 800, y: 120 }, drop: { x: 160, y: 420 } }], traffic: [], speedMul: 1, turn: 1, note: "Dua pengiriman: selesaikan berurutan tanpa reset posisi." },
  { id: 13, name: "Jalur Sempit", timeLimitSec: 20, jobs: [{ cargo: { x: 120, y: 270 }, drop: { x: 840, y: 270 } }], traffic: [{ x: 320, y: 180, w: 28, h: 180 }, { x: 600, y: 180, w: 28, h: 180 }], speedMul: 1, turn: 1, note: "Dua pembatas vertikal: cari celah di tengah." },
  { id: 14, name: "Parkiran", timeLimitSec: 20, jobs: [{ cargo: { x: 200, y: 440 }, drop: { x: 760, y: 100 } }], traffic: [{ x: 400, y: 180, w: 120, h: 30 }, { x: 400, y: 330, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Parkiran bertingkat: zigzag di antara trailer." },
  { id: 15, name: "Belokan Tajam", timeLimitSec: 30, jobs: [{ cargo: { x: 140, y: 140 }, drop: { x: 820, y: 140 } }, { cargo: { x: 820, y: 400 }, drop: { x: 140, y: 400 } }], traffic: [], speedMul: 1, turn: 1, note: "Dua jalur horizontal: belok 180 derajat di ujung." },
  { id: 16, name: "Kargo Ganda", timeLimitSec: 29, jobs: [{ cargo: { x: 480, y: 440 }, drop: { x: 160, y: 270 } }, { cargo: { x: 160, y: 270 }, drop: { x: 800, y: 270 } }], traffic: [], speedMul: 1, turn: 1, note: "Kargo kedua menunggu di titik antar pertama." },
  { id: 17, name: "Pit Stop", timeLimitSec: 19, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 420 } }], traffic: [{ x: 480, y: 240, w: 160, h: 30 }], speedMul: 1, turn: 1, note: "Satu trailer panjang menghalangi jalur diagonal." },
  { id: 18, name: "Kontainer", timeLimitSec: 29, jobs: [{ cargo: { x: 180, y: 120 }, drop: { x: 780, y: 420 } }, { cargo: { x: 780, y: 420 }, drop: { x: 180, y: 120 } }], traffic: [], speedMul: 1, turn: 1, note: "Pergi pulang: rute yang sama dua arah." },
  { id: 19, name: "Lintas Tengah", timeLimitSec: 19, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }], traffic: [{ x: 300, y: 120, w: 28, h: 120 }, { x: 300, y: 300, w: 28, h: 120 }, { x: 600, y: 120, w: 28, h: 120 }, { x: 600, y: 300, w: 28, h: 120 }], speedMul: 1, turn: 1, note: "Empat pembatas: pilih celah atas atau bawah." },
  { id: 20, name: "Dermaga", timeLimitSec: 30, jobs: [{ cargo: { x: 140, y: 440 }, drop: { x: 480, y: 120 } }, { cargo: { x: 820, y: 440 }, drop: { x: 480, y: 420 } }], traffic: [], speedMul: 1, turn: 1, note: "Dua dermaga: satu ke utara, satu ke selatan." },
  { id: 21, name: "Kota Tua", timeLimitSec: 28, jobs: [{ cargo: { x: 160, y: 160 }, drop: { x: 800, y: 160 } }, { cargo: { x: 800, y: 380 }, drop: { x: 160, y: 380 } }], traffic: [{ x: 480, y: 220, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Dua lorong kota dengan satu trailer di tengah." },
  { id: 22, name: "Pelabuhan", timeLimitSec: 30, jobs: [{ cargo: { x: 140, y: 270 }, drop: { x: 820, y: 120 } }, { cargo: { x: 820, y: 120 }, drop: { x: 140, y: 420 } }], traffic: [{ x: 400, y: 40, w: 30, h: 160 }, { x: 620, y: 340, w: 30, h: 160 }], speedMul: 1, turn: 1, note: "Kontainer pelabuhan: jaga jarak dari dinding." },
  { id: 23, name: "Pasar Pagi", timeLimitSec: 30, jobs: [{ cargo: { x: 200, y: 440 }, drop: { x: 760, y: 440 } }, { cargo: { x: 760, y: 440 }, drop: { x: 200, y: 100 } }], traffic: [{ x: 480, y: 200, w: 30, h: 140 }, { x: 480, y: 380, w: 30, h: 120 }], speedMul: 1, turn: 1, note: "Pasar sempit: dua gerbang vertikal." },
  { id: 24, name: "Jembatan", timeLimitSec: 32, jobs: [{ cargo: { x: 100, y: 120 }, drop: { x: 860, y: 120 } }, { cargo: { x: 860, y: 420 }, drop: { x: 100, y: 420 } }], traffic: [{ x: 460, y: 60, w: 30, h: 180 }, { x: 460, y: 300, w: 30, h: 180 }], speedMul: 1, turn: 1, note: "Jembatan sempit di kedua sisi." },
  { id: 25, name: "Rel Kereta", timeLimitSec: 35, jobs: [{ cargo: { x: 480, y: 460 }, drop: { x: 120, y: 100 } }, { cargo: { x: 840, y: 100 }, drop: { x: 480, y: 460 } }], traffic: [{ x: 300, y: 240, w: 160, h: 30 }, { x: 620, y: 240, w: 160, h: 30 }], speedMul: 1, turn: 1, note: "Perlintasan: dua trailer horizontal." },
  { id: 26, name: "Kontainer Merah", timeLimitSec: 32, jobs: [{ cargo: { x: 120, y: 400 }, drop: { x: 840, y: 400 } }, { cargo: { x: 840, y: 120 }, drop: { x: 120, y: 120 } }], traffic: [{ x: 400, y: 180, w: 140, h: 30 }, { x: 400, y: 330, w: 140, h: 30 }], speedMul: 1, turn: 1, note: "Kontainer merah: rute pulang pergi." },
  { id: 27, name: "Simpang Empat", timeLimitSec: 31, jobs: [{ cargo: { x: 480, y: 100 }, drop: { x: 480, y: 440 } }, { cargo: { x: 120, y: 270 }, drop: { x: 840, y: 270 } }], traffic: [{ x: 280, y: 180, w: 120, h: 30 }, { x: 560, y: 330, w: 120, h: 30 }, { x: 380, y: 60, w: 30, h: 120 }], speedMul: 1, turn: 1, note: "Simpang empat: dua arah berbeda." },
  { id: 28, name: "Tanjakan", timeLimitSec: 36, jobs: [{ cargo: { x: 100, y: 440 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 100 } }], traffic: [{ x: 440, y: 180, w: 120, h: 30 }, { x: 440, y: 330, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Tanjakan diagonal naik turun." },
  { id: 29, name: "Gudang Belakang", timeLimitSec: 28, jobs: [{ cargo: { x: 160, y: 100 }, drop: { x: 160, y: 440 } }, { cargo: { x: 800, y: 100 }, drop: { x: 800, y: 440 } }], traffic: [{ x: 340, y: 200, w: 120, h: 30 }, { x: 500, y: 300, w: 140, h: 30 }], speedMul: 1, turn: 1, note: "Dua jalur gudang vertikal." },
  { id: 30, name: "Rute Berliku", timeLimitSec: 29, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 270 } }, { cargo: { x: 840, y: 270 }, drop: { x: 120, y: 420 } }], traffic: [{ x: 300, y: 60, w: 30, h: 160 }, { x: 300, y: 320, w: 30, h: 160 }, { x: 600, y: 160, w: 30, h: 160 }], speedMul: 1, turn: 1, note: "Berliku di antara tiga dinding." },
  { id: 31, name: "Tiga Titik", timeLimitSec: 39, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 120 } }, { cargo: { x: 840, y: 420 }, drop: { x: 120, y: 420 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }], speedMul: 1, turn: 1, note: "Tiga pengiriman: segitiga penuh." },
  { id: 32, name: "Lingkaran Kargo", timeLimitSec: 37, jobs: [{ cargo: { x: 160, y: 140 }, drop: { x: 800, y: 140 } }, { cargo: { x: 800, y: 400 }, drop: { x: 160, y: 400 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [], speedMul: 1, turn: 1, note: "Mengelilingi arena sebelum kembali ke tengah." },
  { id: 33, name: "Gudang Pusat", timeLimitSec: 30, jobs: [{ cargo: { x: 120, y: 270 }, drop: { x: 480, y: 100 } }, { cargo: { x: 480, y: 100 }, drop: { x: 840, y: 270 } }, { cargo: { x: 840, y: 270 }, drop: { x: 480, y: 440 } }], traffic: [{ x: 300, y: 200, w: 30, h: 140 }, { x: 660, y: 200, w: 30, h: 140 }], speedMul: 1, turn: 1, note: "Gudang pusat: tiga titik di sekitar tengah." },
  { id: 34, name: "Jalur Ganda", timeLimitSec: 42, jobs: [{ cargo: { x: 140, y: 440 }, drop: { x: 820, y: 440 } }, { cargo: { x: 820, y: 100 }, drop: { x: 140, y: 100 } }, { cargo: { x: 140, y: 270 }, drop: { x: 820, y: 270 } }], traffic: [{ x: 420, y: 180, w: 120, h: 30 }, { x: 420, y: 330, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Tiga jalur horizontal bertumpuk." },
  { id: 35, name: "Pembatas", timeLimitSec: 39, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 440 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 320, y: 220, w: 30, h: 100 }, { x: 620, y: 220, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Dua pembatas tengah: lewati dari samping." },
  { id: 36, name: "Truk Antre", timeLimitSec: 43, jobs: [{ cargo: { x: 160, y: 270 }, drop: { x: 800, y: 270 } }, { cargo: { x: 800, y: 120 }, drop: { x: 160, y: 120 } }, { cargo: { x: 800, y: 420 }, drop: { x: 160, y: 420 } }], traffic: [{ x: 400, y: 60, w: 100, h: 30 }, { x: 400, y: 250, w: 100, h: 30 }, { x: 400, y: 440, w: 100, h: 30 }], speedMul: 1, turn: 1, note: "Antrean trailer: tiga baris horizontal." },
  { id: 37, name: "Depo Selatan", timeLimitSec: 42, jobs: [{ cargo: { x: 120, y: 420 }, drop: { x: 840, y: 420 } }, { cargo: { x: 840, y: 120 }, drop: { x: 120, y: 120 } }, { cargo: { x: 480, y: 420 }, drop: { x: 480, y: 120 } }], traffic: [{ x: 300, y: 240, w: 140, h: 30 }, { x: 540, y: 240, w: 140, h: 30 }], speedMul: 1, turn: 1, note: "Depo selatan lalu ke utara." },
  { id: 38, name: "Kanal", timeLimitSec: 47, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 100 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 440 } }], traffic: [{ x: 300, y: 160, w: 30, h: 100 }, { x: 300, y: 340, w: 30, h: 100 }, { x: 600, y: 160, w: 30, h: 100 }, { x: 600, y: 340, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kanal sempit: empat pilar." },
  { id: 39, name: "Gerbang Sempit", timeLimitSec: 41, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 420 } }, { cargo: { x: 840, y: 420 }, drop: { x: 120, y: 420 } }, { cargo: { x: 120, y: 120 }, drop: { x: 840, y: 120 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }, { x: 400, y: 60, w: 30, h: 120 }, { x: 400, y: 400, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Gerbang sempit di tiga sisi." },
  { id: 40, name: "Kargo Malam", timeLimitSec: 42, jobs: [{ cargo: { x: 160, y: 440 }, drop: { x: 800, y: 100 } }, { cargo: { x: 800, y: 440 }, drop: { x: 160, y: 100 } }, { cargo: { x: 480, y: 270 }, drop: { x: 480, y: 440 } }], traffic: [{ x: 300, y: 180, w: 120, h: 30 }, { x: 540, y: 330, w: 120, h: 30 }, { x: 700, y: 200, w: 30, h: 120 }], speedMul: 1, turn: 1, note: "Pengiriman malam: tiga rute silang." },
  { id: 41, name: "Setengah Jalan", timeLimitSec: 37, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 270 }, drop: { x: 100, y: 270 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 650, y: 160, w: 30, h: 100 }, { x: 650, y: 320, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Setengah kampanye: bolak-balik penuh." },
  { id: 42, name: "Kota Pelabuhan", timeLimitSec: 39, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 120 } }, { cargo: { x: 840, y: 440 }, drop: { x: 120, y: 440 } }, { cargo: { x: 480, y: 100 }, drop: { x: 480, y: 440 } }], traffic: [{ x: 360, y: 220, w: 160, h: 30 }, { x: 560, y: 220, w: 30, h: 120 }], speedMul: 1, turn: 1, note: "Kota pelabuhan: dua dermaga dan satu jalur tengah." },
  { id: 43, name: "Jalur Merah", timeLimitSec: 37, jobs: [{ cargo: { x: 160, y: 160 }, drop: { x: 800, y: 400 } }, { cargo: { x: 800, y: 160 }, drop: { x: 160, y: 400 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 400, y: 250, w: 140, h: 30 }, { x: 400, y: 100, w: 30, h: 100 }, { x: 400, y: 350, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Jalur merah: silang diagonal dua arah." },
  { id: 44, name: "Pabrik", timeLimitSec: 41, jobs: [{ cargo: { x: 100, y: 420 }, drop: { x: 860, y: 420 } }, { cargo: { x: 860, y: 120 }, drop: { x: 100, y: 120 } }, { cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }], traffic: [{ x: 300, y: 200, w: 140, h: 30 }, { x: 500, y: 300, w: 140, h: 30 }, { x: 660, y: 180, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Pabrik: tiga jalur horizontal dengan trailer." },
  { id: 45, name: "Tol Cepat", timeLimitSec: 35, jobs: [{ cargo: { x: 120, y: 270 }, drop: { x: 840, y: 270 } }, { cargo: { x: 840, y: 270 }, drop: { x: 120, y: 270 } }, { cargo: { x: 480, y: 120 }, drop: { x: 480, y: 420 } }], traffic: [{ x: 300, y: 60, w: 30, h: 140 }, { x: 300, y: 320, w: 30, h: 140 }, { x: 620, y: 60, w: 30, h: 140 }, { x: 620, y: 320, w: 30, h: 140 }], speedMul: 1, turn: 1, note: "Tol cepat: empat gerbang vertikal." },
  { id: 46, name: "Kargo Berat", timeLimitSec: 41, jobs: [{ cargo: { x: 160, y: 440 }, drop: { x: 800, y: 440 } }, { cargo: { x: 800, y: 120 }, drop: { x: 160, y: 120 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 120 } }], traffic: [{ x: 340, y: 220, w: 140, h: 30 }, { x: 520, y: 220, w: 140, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kargo berat: rute bawah lalu atas." },
  { id: 47, name: "Simpang Tiga", timeLimitSec: 33, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 480, y: 440 } }, { cargo: { x: 480, y: 440 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 440 } }], traffic: [{ x: 300, y: 240, w: 140, h: 30 }, { x: 600, y: 240, w: 140, h: 30 }], speedMul: 1, turn: 1, note: "Simpang tiga: segitiga besar." },
  { id: 48, name: "Gudang Utara", timeLimitSec: 38, jobs: [{ cargo: { x: 120, y: 440 }, drop: { x: 120, y: 100 } }, { cargo: { x: 840, y: 440 }, drop: { x: 840, y: 100 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 300, y: 220, w: 120, h: 30 }, { x: 540, y: 220, w: 120, h: 30 }, { x: 380, y: 380, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Tiga jalur vertikal ke utara." },
  { id: 49, name: "Rute Pelangi", timeLimitSec: 39, jobs: [{ cargo: { x: 100, y: 120 }, drop: { x: 860, y: 420 } }, { cargo: { x: 860, y: 420 }, drop: { x: 100, y: 420 } }, { cargo: { x: 100, y: 120 }, drop: { x: 860, y: 120 } }], traffic: [{ x: 300, y: 250, w: 140, h: 30 }, { x: 520, y: 250, w: 140, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Rute pelangi: tiga warna jalur." },
  { id: 50, name: "Tengah Kampanye", timeLimitSec: 46, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 440 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 100 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 620, y: 160, w: 30, h: 100 }, { x: 620, y: 320, w: 30, h: 100 }, { x: 480, y: 240, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Level 50: tengah kampanye, traffic penuh." },
  { id: 51, name: "Gudang Tua", timeLimitSec: 36, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 120 } }, { cargo: { x: 840, y: 420 }, drop: { x: 120, y: 420 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 300, y: 240, w: 140, h: 30 }, { x: 520, y: 240, w: 140, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Gudang tua: tiga pengiriman penuh." },
  { id: 52, name: "Pelabuhan Malam", timeLimitSec: 44, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 120 }, drop: { x: 100, y: 120 } }, { cargo: { x: 860, y: 420 }, drop: { x: 100, y: 420 } }], traffic: [{ x: 300, y: 180, w: 30, h: 100 }, { x: 300, y: 320, w: 30, h: 100 }, { x: 620, y: 180, w: 30, h: 100 }, { x: 620, y: 320, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Pelabuhan malam: empat pilar." },
  { id: 53, name: "Jalan Sempit", timeLimitSec: 39, jobs: [{ cargo: { x: 160, y: 440 }, drop: { x: 800, y: 100 } }, { cargo: { x: 800, y: 440 }, drop: { x: 160, y: 100 } }, { cargo: { x: 480, y: 270 }, drop: { x: 480, y: 440 } }], traffic: [{ x: 320, y: 200, w: 30, h: 140 }, { x: 600, y: 200, w: 30, h: 140 }, { x: 400, y: 340, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Jalan sempit: dua dinding panjang." },
  { id: 54, name: "Kargo Cepat", timeLimitSec: 42, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 120 } }, { cargo: { x: 120, y: 420 }, drop: { x: 840, y: 420 } }, { cargo: { x: 480, y: 100 }, drop: { x: 480, y: 440 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 600, y: 380, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kargo cepat: tiga jalur lurus." },
  { id: 55, name: "Depo Timur", timeLimitSec: 38, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 270 }, drop: { x: 100, y: 270 } }, { cargo: { x: 100, y: 100 }, drop: { x: 860, y: 440 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 640, y: 160, w: 30, h: 100 }, { x: 640, y: 320, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Depo timur: bolak-balik lalu diagonal." },
  { id: 56, name: "Kota Industri", timeLimitSec: 40, jobs: [{ cargo: { x: 160, y: 100 }, drop: { x: 800, y: 440 } }, { cargo: { x: 160, y: 440 }, drop: { x: 800, y: 100 } }, { cargo: { x: 480, y: 270 }, drop: { x: 120, y: 270 } }], traffic: [{ x: 300, y: 180, w: 100, h: 30 }, { x: 560, y: 330, w: 120, h: 30 }, { x: 680, y: 180, w: 30, h: 120 }], speedMul: 1, turn: 1, note: "Kota industri: silang penuh." },
  { id: 57, name: "Jalur Kontainer", timeLimitSec: 40, jobs: [{ cargo: { x: 120, y: 440 }, drop: { x: 840, y: 440 } }, { cargo: { x: 840, y: 100 }, drop: { x: 120, y: 100 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 300, y: 220, w: 140, h: 30 }, { x: 540, y: 220, w: 140, h: 30 }, { x: 380, y: 360, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Jalur kontainer: tiga jalur utama." },
  { id: 58, name: "Rute Malam", timeLimitSec: 38, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 420 } }, { cargo: { x: 860, y: 420 }, drop: { x: 100, y: 420 } }, { cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }], traffic: [{ x: 300, y: 250, w: 140, h: 30 }, { x: 520, y: 250, w: 140, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Rute malam: tiga jalur diagonal." },
  { id: 59, name: "Gudang Pusat Kota", timeLimitSec: 34, jobs: [{ cargo: { x: 480, y: 440 }, drop: { x: 120, y: 120 } }, { cargo: { x: 120, y: 120 }, drop: { x: 840, y: 120 } }, { cargo: { x: 840, y: 120 }, drop: { x: 480, y: 440 } }], traffic: [{ x: 300, y: 240, w: 140, h: 30 }, { x: 520, y: 240, w: 140, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Gudang pusat kota: segitiga penuh." },
  { id: 60, name: "Setengah Abad", timeLimitSec: 44, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 440 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 100 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 620, y: 160, w: 30, h: 100 }, { x: 620, y: 320, w: 30, h: 100 }, { x: 480, y: 240, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Level 60: setengah abad campaign." },
  { id: 61, name: "Empat Sudut", timeLimitSec: 36, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 120 } }, { cargo: { x: 840, y: 120 }, drop: { x: 840, y: 420 } }, { cargo: { x: 840, y: 420 }, drop: { x: 120, y: 420 } }, { cargo: { x: 120, y: 420 }, drop: { x: 120, y: 120 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }, { x: 400, y: 380, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Empat sudut: satu putaran penuh." },
  { id: 62, name: "Perjalanan Panjang", timeLimitSec: 44, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 270 }, drop: { x: 100, y: 270 } }, { cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 270 }, drop: { x: 100, y: 270 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 650, y: 160, w: 30, h: 100 }, { x: 650, y: 320, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Perjalanan panjang: empat lintasan." },
  { id: 63, name: "Zigzag Besar", timeLimitSec: 64, jobs: [{ cargo: { x: 120, y: 440 }, drop: { x: 840, y: 100 } }, { cargo: { x: 120, y: 100 }, drop: { x: 840, y: 440 } }, { cargo: { x: 120, y: 440 }, drop: { x: 840, y: 100 } }, { cargo: { x: 120, y: 100 }, drop: { x: 840, y: 440 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }], speedMul: 1, turn: 1, note: "Zigzag besar: silang empat kali." },
  { id: 64, name: "Kargo Berantai", timeLimitSec: 42, jobs: [{ cargo: { x: 160, y: 120 }, drop: { x: 800, y: 120 } }, { cargo: { x: 800, y: 120 }, drop: { x: 160, y: 420 } }, { cargo: { x: 160, y: 420 }, drop: { x: 800, y: 420 } }, { cargo: { x: 800, y: 420 }, drop: { x: 160, y: 120 } }], traffic: [{ x: 320, y: 240, w: 120, h: 30 }, { x: 520, y: 240, w: 120, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kargo berantai: rute menyambung." },
  { id: 65, name: "Pelabuhan Sibuk", timeLimitSec: 49, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 440 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }, { cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }], traffic: [{ x: 300, y: 200, w: 30, h: 140 }, { x: 600, y: 200, w: 30, h: 140 }, { x: 400, y: 300, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Pelabuhan sibuk: empat rute." },
  { id: 66, name: "Jalan Berliku", timeLimitSec: 44, jobs: [{ cargo: { x: 120, y: 270 }, drop: { x: 840, y: 100 } }, { cargo: { x: 840, y: 100 }, drop: { x: 120, y: 440 } }, { cargo: { x: 120, y: 440 }, drop: { x: 840, y: 440 } }, { cargo: { x: 840, y: 440 }, drop: { x: 120, y: 270 } }], traffic: [{ x: 400, y: 200, w: 140, h: 30 }, { x: 520, y: 320, w: 140, h: 30 }], speedMul: 1, turn: 1, note: "Jalan berliku: empat belokan." },
  { id: 67, name: "Depo Malam", timeLimitSec: 49, jobs: [{ cargo: { x: 160, y: 440 }, drop: { x: 800, y: 440 } }, { cargo: { x: 800, y: 100 }, drop: { x: 160, y: 100 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }, { cargo: { x: 160, y: 270 }, drop: { x: 800, y: 270 } }], traffic: [{ x: 300, y: 220, w: 120, h: 30 }, { x: 540, y: 220, w: 120, h: 30 }, { x: 380, y: 380, w: 30, h: 80 }], speedMul: 1, turn: 1, note: "Depo malam: empat pengiriman." },
  { id: 68, name: "Kota Tua Malam", timeLimitSec: 51, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 420 } }, { cargo: { x: 120, y: 420 }, drop: { x: 840, y: 120 } }, { cargo: { x: 480, y: 120 }, drop: { x: 480, y: 420 } }, { cargo: { x: 840, y: 270 }, drop: { x: 120, y: 270 } }], traffic: [{ x: 300, y: 240, w: 120, h: 30 }, { x: 540, y: 240, w: 120, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kota tua malam: silang penuh." },
  { id: 69, name: "Kontainer Panjang", timeLimitSec: 53, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 120 }, drop: { x: 100, y: 120 } }, { cargo: { x: 860, y: 420 }, drop: { x: 100, y: 420 } }, { cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 640, y: 160, w: 30, h: 100 }, { x: 640, y: 320, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kontainer panjang: empat jalur." },
  { id: 70, name: "Tujuh Puluh", timeLimitSec: 45, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 440 } }, { cargo: { x: 100, y: 440 }, drop: { x: 860, y: 440 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 100 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 600, y: 380, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Level 70: empat sudut penuh." },
  { id: 71, name: "Gudang Raksasa", timeLimitSec: 43, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 120 } }, { cargo: { x: 840, y: 120 }, drop: { x: 120, y: 420 } }, { cargo: { x: 120, y: 420 }, drop: { x: 840, y: 420 } }, { cargo: { x: 840, y: 420 }, drop: { x: 120, y: 120 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }, { x: 400, y: 380, w: 30, h: 100 }, { x: 600, y: 240, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Gudang raksasa: labirin kontainer." },
  { id: 72, name: "Lintas Kota", timeLimitSec: 46, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 270 }, drop: { x: 100, y: 270 } }, { cargo: { x: 100, y: 100 }, drop: { x: 860, y: 440 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 100 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 650, y: 160, w: 30, h: 100 }, { x: 650, y: 320, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Lintas kota: dua pola silang." },
  { id: 73, name: "Pelabuhan Besar", timeLimitSec: 63, jobs: [{ cargo: { x: 120, y: 440 }, drop: { x: 840, y: 100 } }, { cargo: { x: 120, y: 100 }, drop: { x: 840, y: 440 } }, { cargo: { x: 120, y: 440 }, drop: { x: 840, y: 100 } }, { cargo: { x: 120, y: 100 }, drop: { x: 840, y: 440 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 600, y: 380, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Pelabuhan besar: empat silang." },
  { id: 74, name: "Depo Kontainer", timeLimitSec: 41, jobs: [{ cargo: { x: 160, y: 120 }, drop: { x: 800, y: 120 } }, { cargo: { x: 800, y: 120 }, drop: { x: 160, y: 420 } }, { cargo: { x: 160, y: 420 }, drop: { x: 800, y: 420 } }, { cargo: { x: 800, y: 420 }, drop: { x: 160, y: 120 } }], traffic: [{ x: 320, y: 240, w: 120, h: 30 }, { x: 520, y: 240, w: 120, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }, { x: 680, y: 300, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Depo kontainer: empat rute menyilang." },
  { id: 75, name: "Jalur Cepat", timeLimitSec: 48, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 440 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }, { cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }], traffic: [{ x: 300, y: 200, w: 30, h: 140 }, { x: 600, y: 200, w: 30, h: 140 }, { x: 400, y: 300, w: 120, h: 30 }, { x: 540, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Jalur cepat: empat lintasan." },
  { id: 76, name: "Kota Bawah Tanah", timeLimitSec: 43, jobs: [{ cargo: { x: 120, y: 270 }, drop: { x: 840, y: 100 } }, { cargo: { x: 840, y: 100 }, drop: { x: 120, y: 440 } }, { cargo: { x: 120, y: 440 }, drop: { x: 840, y: 440 } }, { cargo: { x: 840, y: 440 }, drop: { x: 120, y: 270 } }], traffic: [{ x: 400, y: 200, w: 140, h: 30 }, { x: 520, y: 320, w: 140, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kota bawah tanah: lorong sempit." },
  { id: 77, name: "Malam Panjang", timeLimitSec: 48, jobs: [{ cargo: { x: 160, y: 440 }, drop: { x: 800, y: 440 } }, { cargo: { x: 800, y: 100 }, drop: { x: 160, y: 100 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }, { cargo: { x: 160, y: 270 }, drop: { x: 800, y: 270 } }], traffic: [{ x: 300, y: 220, w: 120, h: 30 }, { x: 540, y: 220, w: 120, h: 30 }, { x: 380, y: 380, w: 30, h: 80 }, { x: 680, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Malam panjang: empat pengiriman." },
  { id: 78, name: "Terminal", timeLimitSec: 50, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 420 } }, { cargo: { x: 120, y: 420 }, drop: { x: 840, y: 120 } }, { cargo: { x: 480, y: 120 }, drop: { x: 480, y: 420 } }, { cargo: { x: 840, y: 270 }, drop: { x: 120, y: 270 } }], traffic: [{ x: 300, y: 240, w: 120, h: 30 }, { x: 540, y: 240, w: 120, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }, { x: 700, y: 300, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Terminal: empat arah keberangkatan." },
  { id: 79, name: "Kargo Emas", timeLimitSec: 51, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 120 }, drop: { x: 100, y: 120 } }, { cargo: { x: 860, y: 420 }, drop: { x: 100, y: 420 } }, { cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 640, y: 160, w: 30, h: 100 }, { x: 640, y: 320, w: 30, h: 100 }, { x: 480, y: 240, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Kargo emas: empat jalur plus pembatas." },
  { id: 80, name: "Delapan Puluh", timeLimitSec: 44, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 440 } }, { cargo: { x: 100, y: 440 }, drop: { x: 860, y: 440 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 100 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 600, y: 380, w: 30, h: 100 }, { x: 500, y: 160, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Level 80: empat sudut dengan empat trailer." },
  { id: 81, name: "Lima Kiriman", timeLimitSec: 53, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 440 } }, { cargo: { x: 100, y: 440 }, drop: { x: 860, y: 440 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 100 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 600, y: 380, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Lima kiriman: ujian pertama tier 9." },
  { id: 82, name: "Rute Bintang", timeLimitSec: 48, jobs: [{ cargo: { x: 480, y: 440 }, drop: { x: 120, y: 120 } }, { cargo: { x: 120, y: 120 }, drop: { x: 840, y: 120 } }, { cargo: { x: 840, y: 120 }, drop: { x: 120, y: 420 } }, { cargo: { x: 120, y: 420 }, drop: { x: 840, y: 420 } }, { cargo: { x: 840, y: 420 }, drop: { x: 480, y: 440 } }], traffic: [{ x: 300, y: 240, w: 120, h: 30 }, { x: 540, y: 240, w: 120, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Rute bintang: lima titik." },
  { id: 83, name: "Kota Sibuk", timeLimitSec: 52, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 270 }, drop: { x: 100, y: 270 } }, { cargo: { x: 100, y: 100 }, drop: { x: 860, y: 440 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 100 } }, { cargo: { x: 480, y: 270 }, drop: { x: 480, y: 440 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 650, y: 160, w: 30, h: 100 }, { x: 650, y: 320, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kota sibuk: lima rute padat." },
  { id: 84, name: "Pelabuhan Raya", timeLimitSec: 70, jobs: [{ cargo: { x: 120, y: 440 }, drop: { x: 840, y: 100 } }, { cargo: { x: 120, y: 100 }, drop: { x: 840, y: 440 } }, { cargo: { x: 120, y: 440 }, drop: { x: 840, y: 100 } }, { cargo: { x: 120, y: 100 }, drop: { x: 840, y: 440 } }, { cargo: { x: 480, y: 270 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 400, y: 180, w: 160, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 600, y: 380, w: 30, h: 100 }, { x: 680, y: 200, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Pelabuhan raya: lima silang." },
  { id: 85, name: "Kontainer Lima", timeLimitSec: 48, jobs: [{ cargo: { x: 160, y: 120 }, drop: { x: 800, y: 120 } }, { cargo: { x: 800, y: 120 }, drop: { x: 160, y: 420 } }, { cargo: { x: 160, y: 420 }, drop: { x: 800, y: 420 } }, { cargo: { x: 800, y: 420 }, drop: { x: 160, y: 120 } }, { cargo: { x: 480, y: 420 }, drop: { x: 480, y: 120 } }], traffic: [{ x: 320, y: 240, w: 120, h: 30 }, { x: 520, y: 240, w: 120, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }, { x: 680, y: 300, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kontainer lima: lima pengiriman." },
  { id: 86, name: "Malam Kelam", timeLimitSec: 57, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 440 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }, { cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 440 } }], traffic: [{ x: 300, y: 200, w: 30, h: 140 }, { x: 600, y: 200, w: 30, h: 140 }, { x: 400, y: 300, w: 120, h: 30 }, { x: 540, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Malam kelam: lima lintasan." },
  { id: 87, name: "Labirin Kota", timeLimitSec: 51, jobs: [{ cargo: { x: 120, y: 270 }, drop: { x: 840, y: 100 } }, { cargo: { x: 840, y: 100 }, drop: { x: 120, y: 440 } }, { cargo: { x: 120, y: 440 }, drop: { x: 840, y: 440 } }, { cargo: { x: 840, y: 440 }, drop: { x: 120, y: 270 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 120 } }], traffic: [{ x: 400, y: 200, w: 140, h: 30 }, { x: 520, y: 320, w: 140, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 680, y: 180, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Labirin kota: lima belokan." },
  { id: 88, name: "Terminal Utama", timeLimitSec: 56, jobs: [{ cargo: { x: 160, y: 440 }, drop: { x: 800, y: 440 } }, { cargo: { x: 800, y: 100 }, drop: { x: 160, y: 100 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }, { cargo: { x: 160, y: 270 }, drop: { x: 800, y: 270 } }, { cargo: { x: 800, y: 440 }, drop: { x: 160, y: 440 } }], traffic: [{ x: 300, y: 220, w: 120, h: 30 }, { x: 540, y: 220, w: 120, h: 30 }, { x: 380, y: 380, w: 30, h: 80 }, { x: 680, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Terminal utama: lima rute." },
  { id: 89, name: "Kargo Nusantara", timeLimitSec: 57, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 420 } }, { cargo: { x: 120, y: 420 }, drop: { x: 840, y: 120 } }, { cargo: { x: 480, y: 120 }, drop: { x: 480, y: 420 } }, { cargo: { x: 840, y: 270 }, drop: { x: 120, y: 270 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 300, y: 240, w: 120, h: 30 }, { x: 540, y: 240, w: 120, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }, { x: 700, y: 300, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kargo nusantara: lima arah." },
  { id: 90, name: "Sembilan Puluh", timeLimitSec: 59, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 120 }, drop: { x: 100, y: 120 } }, { cargo: { x: 860, y: 420 }, drop: { x: 100, y: 420 } }, { cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 640, y: 160, w: 30, h: 100 }, { x: 640, y: 320, w: 30, h: 100 }, { x: 480, y: 240, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Level 90: sepuluh level terakhir." },
  { id: 91, name: "Gerbang Terakhir", timeLimitSec: 51, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 440 } }, { cargo: { x: 100, y: 440 }, drop: { x: 860, y: 440 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 100 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 600, y: 380, w: 30, h: 100 }, { x: 500, y: 160, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Gerbang terakhir: lima pengiriman." },
  { id: 92, name: "Jalan Pulang", timeLimitSec: 47, jobs: [{ cargo: { x: 480, y: 440 }, drop: { x: 120, y: 120 } }, { cargo: { x: 120, y: 120 }, drop: { x: 840, y: 120 } }, { cargo: { x: 840, y: 120 }, drop: { x: 120, y: 420 } }, { cargo: { x: 120, y: 420 }, drop: { x: 840, y: 420 } }, { cargo: { x: 840, y: 420 }, drop: { x: 480, y: 440 } }], traffic: [{ x: 300, y: 240, w: 120, h: 30 }, { x: 540, y: 240, w: 120, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }, { x: 700, y: 300, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Jalan pulang: lima titik bintang." },
  { id: 93, name: "Kota Metropolitan", timeLimitSec: 50, jobs: [{ cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 270 }, drop: { x: 100, y: 270 } }, { cargo: { x: 100, y: 100 }, drop: { x: 860, y: 440 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 100 } }, { cargo: { x: 480, y: 270 }, drop: { x: 480, y: 440 } }], traffic: [{ x: 280, y: 160, w: 30, h: 100 }, { x: 280, y: 320, w: 30, h: 100 }, { x: 650, y: 160, w: 30, h: 100 }, { x: 650, y: 320, w: 30, h: 100 }, { x: 480, y: 60, w: 120, h: 30 }], speedMul: 1, turn: 1, note: "Kota metropolitan: lima rute padat." },
  { id: 94, name: "Samudra Kargo", timeLimitSec: 67, jobs: [{ cargo: { x: 120, y: 440 }, drop: { x: 840, y: 100 } }, { cargo: { x: 120, y: 100 }, drop: { x: 840, y: 440 } }, { cargo: { x: 120, y: 440 }, drop: { x: 840, y: 100 } }, { cargo: { x: 120, y: 100 }, drop: { x: 840, y: 440 } }, { cargo: { x: 480, y: 270 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 400, y: 180, w: 160, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 600, y: 380, w: 30, h: 100 }, { x: 680, y: 200, w: 30, h: 100 }, { x: 300, y: 380, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Samudra kargo: lima silang lautan." },
  { id: 95, name: "Kontainer Raksasa", timeLimitSec: 47, jobs: [{ cargo: { x: 160, y: 120 }, drop: { x: 800, y: 120 } }, { cargo: { x: 800, y: 120 }, drop: { x: 160, y: 420 } }, { cargo: { x: 160, y: 420 }, drop: { x: 800, y: 420 } }, { cargo: { x: 800, y: 420 }, drop: { x: 160, y: 120 } }, { cargo: { x: 480, y: 420 }, drop: { x: 480, y: 120 } }], traffic: [{ x: 320, y: 240, w: 120, h: 30 }, { x: 520, y: 240, w: 120, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }, { x: 680, y: 300, w: 30, h: 100 }, { x: 240, y: 300, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Kontainer raksasa: lima pengiriman berat." },
  { id: 96, name: "Malam Terakhir", timeLimitSec: 56, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 440 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }, { cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 440 } }], traffic: [{ x: 300, y: 200, w: 30, h: 140 }, { x: 600, y: 200, w: 30, h: 140 }, { x: 400, y: 300, w: 120, h: 30 }, { x: 540, y: 60, w: 30, h: 100 }, { x: 200, y: 380, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Malam terakhir: lima lintasan gelap." },
  { id: 97, name: "Labirin Baja", timeLimitSec: 50, jobs: [{ cargo: { x: 120, y: 270 }, drop: { x: 840, y: 100 } }, { cargo: { x: 840, y: 100 }, drop: { x: 120, y: 440 } }, { cargo: { x: 120, y: 440 }, drop: { x: 840, y: 440 } }, { cargo: { x: 840, y: 440 }, drop: { x: 120, y: 270 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 120 } }], traffic: [{ x: 400, y: 200, w: 140, h: 30 }, { x: 520, y: 320, w: 140, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 680, y: 180, w: 30, h: 100 }, { x: 200, y: 200, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Labirin baja: lima belokan tajam." },
  { id: 98, name: "Terminal Akhir", timeLimitSec: 54, jobs: [{ cargo: { x: 160, y: 440 }, drop: { x: 800, y: 440 } }, { cargo: { x: 800, y: 100 }, drop: { x: 160, y: 100 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }, { cargo: { x: 160, y: 270 }, drop: { x: 800, y: 270 } }, { cargo: { x: 800, y: 440 }, drop: { x: 160, y: 440 } }], traffic: [{ x: 300, y: 220, w: 120, h: 30 }, { x: 540, y: 220, w: 120, h: 30 }, { x: 380, y: 380, w: 30, h: 80 }, { x: 680, y: 60, w: 30, h: 100 }, { x: 240, y: 60, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Terminal akhir: lima rute terminal." },
  { id: 99, name: "Nusantara Terakhir", timeLimitSec: 56, jobs: [{ cargo: { x: 120, y: 120 }, drop: { x: 840, y: 420 } }, { cargo: { x: 120, y: 420 }, drop: { x: 840, y: 120 } }, { cargo: { x: 480, y: 120 }, drop: { x: 480, y: 420 } }, { cargo: { x: 840, y: 270 }, drop: { x: 120, y: 270 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }], traffic: [{ x: 300, y: 240, w: 120, h: 30 }, { x: 540, y: 240, w: 120, h: 30 }, { x: 400, y: 60, w: 30, h: 100 }, { x: 700, y: 300, w: 30, h: 100 }, { x: 200, y: 300, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Nusantara terakhir: lima arah penuh." },
  { id: 100, name: "Legenda Truk", timeLimitSec: 63, jobs: [{ cargo: { x: 100, y: 100 }, drop: { x: 860, y: 100 } }, { cargo: { x: 860, y: 100 }, drop: { x: 100, y: 440 } }, { cargo: { x: 100, y: 440 }, drop: { x: 860, y: 440 } }, { cargo: { x: 860, y: 440 }, drop: { x: 100, y: 100 } }, { cargo: { x: 480, y: 440 }, drop: { x: 480, y: 100 } }, { cargo: { x: 100, y: 270 }, drop: { x: 860, y: 270 } }], traffic: [{ x: 400, y: 240, w: 160, h: 30 }, { x: 300, y: 60, w: 30, h: 100 }, { x: 600, y: 380, w: 30, h: 100 }, { x: 500, y: 160, w: 30, h: 100 }, { x: 200, y: 380, w: 30, h: 100 }], speedMul: 1, turn: 1, note: "Level 100: selesaikan untuk membuka endless 101+." },
];

function toLevel(row: LegacyLevelRow): TruckLevelDef {
  return {
    id: row.id,
    name: row.name,
    target: { deliveries: row.jobs.length },
    timeLimitSec: row.timeLimitSec,
    jobs: row.jobs,
    traffic: row.traffic,
    speedMul: row.speedMul,
    mods: { turn: row.turn },
    note: row.note,
  };
}

const STATIC_LEVELS: readonly TruckLevelDef[] = LEGACY_LEVELS.map(toLevel);

/* ---------------------- endless generator (101+) ------------------------- */

function randomPoint(rand: () => number, from: Point, minD: number, maxD: number): Point {
  for (let i = 0; i < 40; i += 1) {
    const angle = rand() * Math.PI * 2;
    const dist = minD + rand() * (maxD - minD);
    const x = Math.max(70, Math.min(890, from.x + Math.cos(angle) * dist));
    const y = Math.max(70, Math.min(470, from.y + Math.sin(angle) * dist));
    if (Math.hypot(x - from.x, y - from.y) > minD * 0.8) return { x: Math.round(x), y: Math.round(y) };
  }
  return { x: Math.round(Math.max(70, Math.min(890, from.x + minD))), y: Math.round(from.y) };
}

function rectNearPoint(rect: TrafficRect, point: Point, margin: number): boolean {
  return (
    point.x > rect.x - margin &&
    point.x < rect.x + rect.w + margin &&
    point.y > rect.y - margin &&
    point.y < rect.y + rect.h + margin
  );
}

/**
 * Legacy genEndlessLevel: deterministic from the level number. It retries
 * seeded layouts until every cargo leg is reachable, then derives the time
 * limit from the reference par.
 */
export function generateEndlessLevel(levelNum: number): TruckLevelDef {
  const n = clampLevel(levelNum);
  const k = n - CAMPAIGN_TOTAL;
  const deliveries = Math.min(8, 2 + Math.floor(k / 15));
  const speedMul = Math.min(1.4, 1 + k * 0.004);
  const turn = Math.min(1.25, 1 + k * 0.002);
  const trafficCount = Math.min(14, 2 + Math.floor(k / 6));
  const slack = Math.max(1.35, 1.9 - k * 0.005);
  const baseSeed = ((n * 2654435761) ^ 0x9e3779b9) >>> 0;

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const rand = mulberry32((baseSeed + attempt * 0x9e3779b9) >>> 0);
    const jobs: TruckJob[] = [];
    let prev: Point = { x: START_X, y: START_Y };
    for (let i = 0; i < deliveries; i += 1) {
      const cargo = randomPoint(rand, prev, 180, 420);
      const drop = randomPoint(rand, cargo, 220, 480);
      jobs.push({ cargo, drop });
      prev = drop;
    }
    const traffic: TrafficRect[] = [];
    for (let i = 0; i < trafficCount; i += 1) {
      const vertical = rand() < 0.4;
      const w = vertical ? 28 : 80 + Math.floor(rand() * 90);
      const h = vertical ? 80 + Math.floor(rand() * 100) : 28;
      const x = 60 + rand() * (900 - w - 60);
      const y = 60 + rand() * (480 - h - 60);
      const rect: TrafficRect = { x: Math.round(x), y: Math.round(y), w, h };
      const waypoints: Point[] = [{ x: START_X, y: START_Y }];
      for (const job of jobs) waypoints.push(job.cargo, job.drop);
      if (waypoints.some((point) => rectNearPoint(rect, point, 64))) continue;
      if (
        traffic.some(
          (other) =>
            rect.x < other.x + other.w + 24 &&
            rect.x + rect.w + 24 > other.x &&
            rect.y < other.y + other.h + 24 &&
            rect.y + rect.h + 24 > other.y,
        )
      ) {
        continue;
      }
      traffic.push(rect);
    }

    let at: Point = { x: START_X, y: START_Y };
    let total = 0;
    let ok = true;
    for (const job of jobs) {
      const a = pathLength(at, job.cargo, traffic);
      const b = a >= 0 ? pathLength(job.cargo, job.drop, traffic) : -1;
      if (a < 0 || b < 0) {
        ok = false;
        break;
      }
      total += a + b;
      at = job.drop;
    }
    if (!ok) continue;

    const par = total / (220 * speedMul) + (deliveries * 2 + 1) * 1.15;
    return {
      id: n,
      endless: true,
      name: `Endless ${k} - Tier ${Math.floor((k - 1) / 20) + 1}`,
      target: { deliveries },
      timeLimitSec: Math.ceil(par * slack + 4),
      jobs,
      traffic,
      speedMul,
      mods: { turn },
      note: `Generator endless deterministik - seed ${baseSeed.toString(16)}`,
    };
  }

  /* Fallback deterministik tanpa traffic (selalu reachable). */
  const jobs: TruckJob[] = [];
  for (let i = 0; i < deliveries; i += 1) {
    jobs.push({
      cargo: { x: 120 + ((i * 80) % 720), y: 120 + ((i * 60) % 300) },
      drop: { x: 840 - ((i * 80) % 720), y: 420 - ((i * 60) % 300) },
    });
  }
  const total = jobs.reduce(
    (sum, job) =>
      sum +
      Math.hypot(job.cargo.x - START_X, job.cargo.y - START_Y) +
      Math.hypot(job.drop.x - job.cargo.x, job.drop.y - job.cargo.y),
    0,
  );
  return {
    id: n,
    endless: true,
    name: `Endless ${k}`,
    target: { deliveries },
    timeLimitSec: Math.ceil((total / 220 + deliveries * 3) * 1.6 + 4),
    jobs,
    traffic: [],
    speedMul,
    mods: { turn },
    note: "Generator endless - fallback terbuka",
  };
}

/** Legacy levelFor: static 1-100, generated 101+, clamped to 1..9999. */
export function getLevelDef(levelNum: number): TruckLevelDef {
  const n = clampLevel(levelNum);
  if (n <= CAMPAIGN_TOTAL) {
    const def = STATIC_LEVELS[n - 1];
    if (def) return def;
  }
  return generateEndlessLevel(n);
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

/** "Lv 12/100" for the campaign, "Endless 112" past level 100 (legacy HUD). */
export function levelLabel(levelNum: number): string {
  const n = clampLevel(levelNum);
  return n <= CAMPAIGN_TOTAL ? `Lv ${n}/${CAMPAIGN_TOTAL}` : `Endless ${n}`;
}

export const truckSimulatorCampaign: LevelCampaign<TruckLevelDef> = {
  gameId: "truck-simulator",
  levels: staticLevels("truck-simulator", STATIC_LEVELS, {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    return {
      id: `truck-simulator-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): TruckLevelDef {
  return getLevel(truckSimulatorCampaign, clampLevel(index)).data;
}
