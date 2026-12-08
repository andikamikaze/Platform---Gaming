/*
 * Railway Empire Tycoon - strategy/tycoon.
 *
 * Progresi: campaign 100 level predefined handcrafted (data statis di file ini),
 * lalu level 101+ memakai endless generator deterministik (seeded).
 * Mode room/online tetap memakai alur host-authoritative lama; campaign hanya solo.
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "railway-empire-tycoon",
  name: "Railway Empire Tycoon",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Bangun jaringan perkeretaapian untuk menghubungkan semua kota. Setiap rel memakan biaya. Hubungkan semua kota sebelum kehabisan anggaran!",
  bg: ["#0f172a", "#1e293b"],
  bestKey: "railwayTycoonBest",
};

const GRID_SIZE = 12;
const TRACK_COST = 100;
const DEFAULT_BUDGET = 2000;
const DEFAULT_NUM_CITIES = 4;
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* =========================================================================
 * CAMPAIGN DATA - 100 level handcrafted, endless generator 101+
 * ========================================================================= */

const CAMPAIGN_KEY = "railwayEmpireCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const MAX_PREDEFINED = 100;
const MAX_LEVEL = 9999;
/* Key lama dari versi prototype: dibersihkan agar progres acak lama tidak
   bocor ke campaign predefined. */
const LEGACY_KEYS = [
  "railwayTycoonBest", "railwayEmpireBest",
  "railwayTycoonProgress", "railwayEmpireProgress", "railwayTycoonCampaign",
];

/*
 * LEVELS shape (strategy campaign, adapted ke mekanik game ini):
 * { id, name, cities:[[r,c],...], startCapital, targetMoney,
 *   ai:{ skill, aggression }, objective, modifiers:{ blocked?:[[r,c],...] }, note }
 *
 * - cities        : posisi kota tetap (handcrafted). Kota adalah node gratis;
 *                   rel dibangun di sel kosong yang bersebelahan dengan jaringan.
 * - startCapital  : anggaran awal level (dolar).
 * - targetMoney   : SISA ANGGARAN minimal saat semua kota terhubung (net worth kas;
 *                   rel tidak punya nilai jual). Ini pengganti "target uang" tycoon:
 *                   pemain harus efisien, bukan sekadar berhasil menghubungkan kota.
 * - timeLimitSec  : TIDAK dipakai - game turn-based tanpa timer. Batas level adalah
 *                   anggaran + target sisa kas (adaptasi shape yang disarankan).
 * - ai.skill      : rating kesulitan layout (sebaran kota + penghalang), 0..1.
 * - ai.aggression : rating ketatnya target, 0..1; target = reserva * (0.5 + 0.25 * aggression).
 * - modifiers.blocked : sel air/batu yang tidak bisa dibangun.
 *
 * Solvability: setiap layout divalidasi dengan solver Steiner exact (minTrackCells).
 * targetMoney selalu <= 75% dari sisa anggaran solusi optimal, jadi level pasti
 * bisa diselesaikan. Angka di bawah adalah hasil validasi (literal statis).
 */
const LEVELS = [
  { id:  1, name:"Stasiun Awal", cities:[[5,2],[5,9],[2,5]], startCapital:2700, targetMoney:900, ai:{ skill:0.1, aggression:0.05 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 9 rel." },
  { id:  2, name:"Jalur Lurus", cities:[[5,3],[5,8],[8,5]], startCapital:2500, targetMoney:900, ai:{ skill:0.11, aggression:0.06 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 7 rel." },
  { id:  3, name:"Belok Pertama", cities:[[2,2],[2,9],[9,5]], startCapital:3100, targetMoney:800, ai:{ skill:0.12, aggression:0.07 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 13 rel." },
  { id:  4, name:"Simpang Tiga", cities:[[3,3],[8,3],[5,8]], startCapital:2700, targetMoney:800, ai:{ skill:0.13, aggression:0.08 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 9 rel." },
  { id:  5, name:"Sepuluh Rel", cities:[[3,8],[8,8],[5,3]], startCapital:2700, targetMoney:800, ai:{ skill:0.13, aggression:0.09 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 9 rel." },
  { id:  6, name:"Kota Pelabuhan", cities:[[1,5],[5,1],[9,5]], startCapital:2900, targetMoney:800, ai:{ skill:0.14, aggression:0.1 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 11 rel." },
  { id:  7, name:"Persimpangan", cities:[[1,1],[1,9],[9,5]], startCapital:3200, targetMoney:800, ai:{ skill:0.15, aggression:0.11 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 15 rel." },
  { id:  8, name:"Rel Pegunungan", cities:[[2,6],[6,2],[9,8]], startCapital:2900, targetMoney:800, ai:{ skill:0.16, aggression:0.12 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 12 rel." },
  { id:  9, name:"Jembatan Kecil", cities:[[1,3],[6,10],[10,1]], startCapital:3400, targetMoney:800, ai:{ skill:0.17, aggression:0.13 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 17 rel." },
  { id: 10, name:"Ujian Pertama", cities:[[3,1],[3,10],[9,6]], startCapital:3100, targetMoney:800, ai:{ skill:0.18, aggression:0.14 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 14 rel." },
  { id: 11, name:"Empat Kota", cities:[[3,3],[3,8],[8,3],[8,8]], startCapital:2900, targetMoney:800, ai:{ skill:0.19, aggression:0.15 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 12 rel." },
  { id: 12, name:"Kota Silang", cities:[[2,5],[5,2],[5,9],[9,5]], startCapital:3000, targetMoney:800, ai:{ skill:0.19, aggression:0.16 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 13 rel." },
  { id: 13, name:"Sudut Kota", cities:[[2,2],[2,9],[9,2],[9,9]], startCapital:3500, targetMoney:800, ai:{ skill:0.2, aggression:0.17 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 18 rel." },
  { id: 14, name:"Diagonal", cities:[[4,1],[1,4],[7,10],[10,7]], startCapital:3300, targetMoney:800, ai:{ skill:0.21, aggression:0.17 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 17 rel." },
  { id: 15, name:"Pelabuhan Timu", cities:[[2,6],[6,2],[6,9],[10,5]], startCapital:3000, targetMoney:800, ai:{ skill:0.22, aggression:0.18 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 14 rel." },
  { id: 16, name:"Pusat Kota", cities:[[1,1],[5,5],[1,9],[9,5]], startCapital:3000, targetMoney:800, ai:{ skill:0.23, aggression:0.19 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 14 rel." },
  { id: 17, name:"Segitiga Emas", cities:[[3,3],[3,9],[8,6],[9,2]], startCapital:3000, targetMoney:800, ai:{ skill:0.24, aggression:0.2 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 14 rel." },
  { id: 18, name:"Jaringan Kecil", cities:[[2,2],[6,6],[10,2],[6,10]], startCapital:3000, targetMoney:800, ai:{ skill:0.25, aggression:0.21 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 14 rel." },
  { id: 19, name:"Rel Malam", cities:[[4,5],[1,8],[7,1],[10,9]], startCapital:3400, targetMoney:800, ai:{ skill:0.25, aggression:0.22 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 18 rel." },
  { id: 20, name:"Depo Pertama", cities:[[1,6],[6,1],[9,6],[6,10]], startCapital:3200, targetMoney:800, ai:{ skill:0.26, aggression:0.23 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 16 rel." },
  { id: 21, name:"Kota Metropolitan", cities:[[1,1],[1,10],[10,1],[10,10]], startCapital:3900, targetMoney:800, ai:{ skill:0.27, aggression:0.24 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 24 rel." },
  { id: 22, name:"Jalur Lingkar", cities:[[0,5],[5,0],[11,5],[5,11]], startCapital:3600, targetMoney:800, ai:{ skill:0.28, aggression:0.25 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 21 rel." },
  { id: 23, name:"Empat Penjuru", cities:[[0,0],[0,11],[11,0],[11,11]], startCapital:4500, targetMoney:800, ai:{ skill:0.29, aggression:0.26 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 30 rel." },
  { id: 24, name:"Rel Pesisir", cities:[[2,2],[2,9],[9,4],[6,11]], startCapital:3300, targetMoney:800, ai:{ skill:0.3, aggression:0.27 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 18 rel." },
  { id: 25, name:"Bukit Besi", cities:[[1,4],[4,10],[9,8],[10,1]], startCapital:3500, targetMoney:800, ai:{ skill:0.31, aggression:0.28 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 20 rel." },
  { id: 26, name:"Lembah Hijau", cities:[[0,3],[7,0],[11,8],[4,11]], startCapital:3900, targetMoney:800, ai:{ skill:0.31, aggression:0.29 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 24 rel." },
  { id: 27, name:"Jembatan Panjang", cities:[[3,0],[0,8],[8,11],[11,3]], startCapital:4100, targetMoney:800, ai:{ skill:0.32, aggression:0.3 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 26 rel." },
  { id: 28, name:"Stasiun Tengah", cities:[[2,10],[10,9],[9,2],[1,2]], startCapital:3600, targetMoney:700, ai:{ skill:0.33, aggression:0.31 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 22 rel." },
  { id: 29, name:"Rel Terpanjang", cities:[[0,6],[6,11],[11,5],[5,0]], startCapital:3600, targetMoney:700, ai:{ skill:0.34, aggression:0.32 }, objective:"connect_all", modifiers:{}, note:"Santai: banyak ruang percobaan. Par 22 rel." },
  { id: 30, name:"Ujian Strategi", cities:[[4,0],[0,4],[7,11],[11,7]], startCapital:3500, targetMoney:800, ai:{ skill:0.35, aggression:0.33 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 21 rel." },
  { id: 31, name:"Sungai Tua", cities:[[2,2],[2,9],[9,2],[9,9]], startCapital:3200, targetMoney:800, ai:{ skill:0.36, aggression:0.34 }, objective:"connect_all", modifiers:{ blocked:[[5,5],[5,6],[6,5],[6,6]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 18 rel." },
  { id: 32, name:"Batu Penghalang", cities:[[1,5],[5,10],[10,6],[6,1]], startCapital:3200, targetMoney:700, ai:{ skill:0.37, aggression:0.35 }, objective:"connect_all", modifiers:{ blocked:[[3,3],[4,3],[3,4],[7,8],[8,8],[7,7]] }, note:"Santai: banyak ruang percobaan. Ada penghalang alam di peta. Par 18 rel." },
  { id: 33, name:"Pulau Kecil", cities:[[3,2],[3,9],[8,5],[5,1]], startCapital:2700, targetMoney:700, ai:{ skill:0.37, aggression:0.36 }, objective:"connect_all", modifiers:{ blocked:[[0,0],[0,11],[11,0],[11,11]] }, note:"Santai: banyak ruang percobaan. Ada penghalang alam di peta. Par 13 rel." },
  { id: 34, name:"Jembatan Sempit", cities:[[2,5],[9,2],[9,9],[5,6]], startCapital:2700, targetMoney:700, ai:{ skill:0.38, aggression:0.37 }, objective:"connect_all", modifiers:{ blocked:[[5,0],[5,1],[6,0],[6,1],[0,5],[0,6]] }, note:"Santai: banyak ruang percobaan. Ada penghalang alam di peta. Par 13 rel." },
  { id: 35, name:"Rawa Timur", cities:[[1,1],[1,10],[10,1],[10,10]], startCapital:3700, targetMoney:700, ai:{ skill:0.39, aggression:0.38 }, objective:"connect_all", modifiers:{ blocked:[[5,5],[5,6],[6,5],[6,6],[0,5],[11,6]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 24 rel." },
  { id: 36, name:"Gunung Ganda", cities:[[4,4],[4,7],[7,4],[7,7]], startCapital:1900, targetMoney:700, ai:{ skill:0.4, aggression:0.39 }, objective:"connect_all", modifiers:{ blocked:[[0,0],[0,11],[11,0],[11,11],[2,2],[2,9],[9,2],[9,9]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 6 rel." },
  { id: 37, name:"Lorong Sempit", cities:[[0,2],[2,11],[11,9],[9,0]], startCapital:4100, targetMoney:700, ai:{ skill:0.41, aggression:0.4 }, objective:"connect_all", modifiers:{ blocked:[[4,4],[4,5],[4,6],[5,4],[5,6],[6,4],[6,5],[6,6]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 28 rel." },
  { id: 38, name:"Kota Tepi", cities:[[2,6],[6,2],[8,10],[10,6]], startCapital:2800, targetMoney:700, ai:{ skill:0.42, aggression:0.41 }, objective:"connect_all", modifiers:{ blocked:[[0,0],[0,1],[1,0],[0,10],[0,11],[1,11],[10,0],[11,0],[11,1],[10,11],[11,10],[11,11]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 15 rel." },
  { id: 39, name:"Rel Berliku", cities:[[5,1],[1,5],[5,10],[10,5]], startCapital:3200, targetMoney:700, ai:{ skill:0.43, aggression:0.41 }, objective:"connect_all", modifiers:{ blocked:[[5,5],[5,6],[6,5],[6,6]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 19 rel." },
  { id: 40, name:"Ujian Insinyur", cities:[[1,2],[1,9],[9,9],[9,2]], startCapital:3200, targetMoney:700, ai:{ skill:0.43, aggression:0.42 }, objective:"connect_all", modifiers:{ blocked:[[5,5],[5,6],[6,5],[6,6],[0,5],[11,6]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 19 rel." },
  { id: 41, name:"Lima Kota", cities:[[2,2],[2,9],[6,5],[9,2],[9,9]], startCapital:3200, targetMoney:700, ai:{ skill:0.44, aggression:0.43 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 19 rel." },
  { id: 42, name:"Bintang Lima", cities:[[1,5],[5,1],[5,10],[9,5],[6,6]], startCapital:2900, targetMoney:700, ai:{ skill:0.45, aggression:0.44 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 16 rel." },
  { id: 43, name:"Jaringan Emas", cities:[[3,3],[3,8],[8,3],[8,8],[6,6]], startCapital:2500, targetMoney:700, ai:{ skill:0.46, aggression:0.45 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 13 rel." },
  { id: 44, name:"Pusat Nusantara", cities:[[1,1],[1,10],[6,6],[10,1],[10,10]], startCapital:3700, targetMoney:700, ai:{ skill:0.47, aggression:0.46 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 25 rel." },
  { id: 45, name:"Rel Lintas", cities:[[2,6],[5,2],[5,9],[8,6],[10,3]], startCapital:2800, targetMoney:700, ai:{ skill:0.48, aggression:0.47 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 16 rel." },
  { id: 46, name:"Kota Pelangi", cities:[[0,5],[4,0],[4,11],[8,5],[11,6]], startCapital:3300, targetMoney:700, ai:{ skill:0.49, aggression:0.48 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 21 rel." },
  { id: 47, name:"Lima Menara", cities:[[2,2],[2,9],[6,0],[6,11],[10,6]], startCapital:3400, targetMoney:700, ai:{ skill:0.49, aggression:0.49 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 22 rel." },
  { id: 48, name:"Simpang Lima", cities:[[1,4],[4,10],[8,1],[10,8],[5,5]], startCapital:3200, targetMoney:700, ai:{ skill:0.5, aggression:0.5 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 20 rel." },
  { id: 49, name:"Jembatan Emas", cities:[[3,1],[1,8],[6,10],[9,4],[10,10]], startCapital:3400, targetMoney:700, ai:{ skill:0.51, aggression:0.51 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 22 rel." },
  { id: 50, name:"Setengah Jalan", cities:[[0,0],[0,11],[5,5],[11,0],[11,11]], startCapital:4200, targetMoney:600, ai:{ skill:0.52, aggression:0.52 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 31 rel." },
  { id: 51, name:"Sungai Lebar", cities:[[2,2],[2,9],[6,6],[9,2],[9,9]], startCapital:3000, targetMoney:600, ai:{ skill:0.53, aggression:0.53 }, objective:"connect_all", modifiers:{ blocked:[[0,5],[0,6],[11,5],[11,6]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 19 rel." },
  { id: 52, name:"Batu Cadas", cities:[[1,5],[5,1],[5,10],[9,5],[6,6]], startCapital:2700, targetMoney:600, ai:{ skill:0.54, aggression:0.54 }, objective:"connect_all", modifiers:{ blocked:[[3,3],[3,4],[4,3],[4,4],[7,7],[7,8],[8,7],[8,8]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 16 rel." },
  { id: 53, name:"Danau Dalam", cities:[[3,3],[3,8],[8,3],[8,8],[6,5]], startCapital:2400, targetMoney:600, ai:{ skill:0.55, aggression:0.55 }, objective:"connect_all", modifiers:{ blocked:[[5,9],[6,9],[7,9],[5,10],[7,10]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 13 rel." },
  { id: 54, name:"Pulau Terpencil", cities:[[1,1],[1,10],[6,5],[10,1],[10,10]], startCapital:3600, targetMoney:600, ai:{ skill:0.56, aggression:0.56 }, objective:"connect_all", modifiers:{ blocked:[[5,0],[6,0],[7,0],[5,11],[6,11],[7,11]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 25 rel." },
  { id: 55, name:"Rawa Barat", cities:[[2,6],[5,2],[5,9],[8,6],[10,3]], startCapital:2700, targetMoney:600, ai:{ skill:0.56, aggression:0.57 }, objective:"connect_all", modifiers:{ blocked:[[0,0],[0,1],[0,2],[11,9],[11,10],[11,11]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 16 rel." },
  { id: 56, name:"Gunung Kembar", cities:[[0,5],[4,0],[4,11],[8,5],[11,6]], startCapital:3200, targetMoney:600, ai:{ skill:0.57, aggression:0.58 }, objective:"connect_all", modifiers:{ blocked:[[6,3],[6,4],[6,7],[6,8],[2,3],[2,8]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 21 rel." },
  { id: 57, name:"Lorong Baja", cities:[[2,2],[2,9],[6,0],[6,11],[10,6]], startCapital:3300, targetMoney:600, ai:{ skill:0.58, aggression:0.59 }, objective:"connect_all", modifiers:{ blocked:[[0,0],[0,11],[11,0],[11,11],[4,5],[4,6],[7,5],[7,6]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 23 rel." },
  { id: 58, name:"Kota Tua", cities:[[1,4],[4,10],[8,1],[10,8],[5,5]], startCapital:3000, targetMoney:600, ai:{ skill:0.59, aggression:0.6 }, objective:"connect_all", modifiers:{ blocked:[[3,3],[3,8],[7,3],[7,8],[0,7],[11,4]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 20 rel." },
  { id: 59, name:"Rel Malam Panjang", cities:[[3,1],[1,8],[6,10],[9,4],[10,10]], startCapital:3200, targetMoney:600, ai:{ skill:0.6, aggression:0.61 }, objective:"connect_all", modifiers:{ blocked:[[5,5],[5,6],[6,5],[6,6],[2,2],[8,2]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 22 rel." },
  { id: 60, name:"Ujian Perunggu", cities:[[0,0],[0,11],[5,5],[11,0],[11,11]], startCapital:4100, targetMoney:600, ai:{ skill:0.61, aggression:0.62 }, objective:"connect_all", modifiers:{ blocked:[[5,9],[6,9],[7,9],[5,10],[6,10],[7,10]] }, note:"Seimbang: rencanakan jalur utama. Ada penghalang alam di peta. Par 31 rel." },
  { id: 61, name:"Lima Penjuru", cities:[[0,3],[0,8],[5,5],[11,3],[11,8]], startCapital:2900, targetMoney:600, ai:{ skill:0.62, aggression:0.63 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 19 rel." },
  { id: 62, name:"Menara Air", cities:[[2,0],[2,11],[6,5],[9,1],[9,10]], startCapital:3300, targetMoney:600, ai:{ skill:0.62, aggression:0.64 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 23 rel." },
  { id: 63, name:"Kota Hilang", cities:[[0,5],[4,0],[8,11],[11,6],[6,3]], startCapital:3200, targetMoney:600, ai:{ skill:0.63, aggression:0.64 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 22 rel." },
  { id: 64, name:"Jalur Sutra", cities:[[1,2],[1,9],[5,5],[9,2],[9,9]], startCapital:2900, targetMoney:500, ai:{ skill:0.64, aggression:0.65 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 20 rel." },
  { id: 65, name:"Gerbang Timur", cities:[[3,0],[0,7],[7,11],[11,4],[5,5]], startCapital:3200, targetMoney:500, ai:{ skill:0.65, aggression:0.66 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 23 rel." },
  { id: 66, name:"Jembatan Baja", cities:[[2,4],[2,7],[6,0],[6,11],[10,5]], startCapital:2900, targetMoney:500, ai:{ skill:0.66, aggression:0.67 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 20 rel." },
  { id: 67, name:"Pulau Naga", cities:[[0,0],[0,11],[5,5],[11,1],[11,10]], startCapital:3800, targetMoney:600, ai:{ skill:0.67, aggression:0.68 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 29 rel." },
  { id: 68, name:"Lembah Kabut", cities:[[1,6],[4,1],[8,10],[10,3],[6,6]], startCapital:2800, targetMoney:500, ai:{ skill:0.68, aggression:0.69 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 19 rel." },
  { id: 69, name:"Kota Cahaya", cities:[[3,3],[3,9],[9,3],[9,9],[6,6]], startCapital:2500, targetMoney:500, ai:{ skill:0.68, aggression:0.7 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 16 rel." },
  { id: 70, name:"Ujian Perak", cities:[[0,4],[4,11],[11,7],[7,0],[5,5]], startCapital:3200, targetMoney:500, ai:{ skill:0.69, aggression:0.71 }, objective:"connect_all", modifiers:{}, note:"Seimbang: rencanakan jalur utama. Par 23 rel." },
  { id: 71, name:"Enam Kota", cities:[[1,1],[1,6],[1,10],[9,1],[9,6],[9,10]], startCapital:2900, targetMoney:500, ai:{ skill:0.7, aggression:0.72 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 21 rel." },
  { id: 72, name:"Bintang Enam", cities:[[1,1],[1,10],[5,4],[7,7],[10,1],[10,10]], startCapital:3400, targetMoney:500, ai:{ skill:0.71, aggression:0.73 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 26 rel." },
  { id: 73, name:"Jaringan Raksasa", cities:[[2,2],[2,9],[5,5],[8,2],[8,9],[11,6]], startCapital:2900, targetMoney:500, ai:{ skill:0.72, aggression:0.74 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 21 rel." },
  { id: 74, name:"Pusat Kerajaan", cities:[[0,5],[3,0],[3,11],[8,0],[8,11],[11,5]], startCapital:3600, targetMoney:500, ai:{ skill:0.73, aggression:0.75 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 28 rel." },
  { id: 75, name:"Rel Lintas Pulau", cities:[[1,3],[1,8],[5,0],[5,11],[9,3],[9,8]], startCapital:3200, targetMoney:500, ai:{ skill:0.74, aggression:0.76 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 24 rel." },
  { id: 76, name:"Kota Pelangi II", cities:[[2,5],[5,2],[5,9],[8,5],[10,1],[10,10]], startCapital:3000, targetMoney:500, ai:{ skill:0.74, aggression:0.77 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 22 rel." },
  { id: 77, name:"Enam Menara", cities:[[0,2],[0,9],[4,5],[7,1],[7,10],[11,5]], startCapital:3300, targetMoney:500, ai:{ skill:0.75, aggression:0.78 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 25 rel." },
  { id: 78, name:"Simpang Enam", cities:[[3,1],[3,10],[6,5],[9,1],[9,10],[6,0]], startCapital:2700, targetMoney:400, ai:{ skill:0.76, aggression:0.79 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 20 rel." },
  { id: 79, name:"Jembatan Raksasa", cities:[[1,5],[4,2],[4,9],[7,2],[7,9],[10,5]], startCapital:2500, targetMoney:400, ai:{ skill:0.77, aggression:0.8 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 18 rel." },
  { id: 80, name:"Ujian Emas", cities:[[0,0],[0,11],[4,5],[7,6],[11,0],[11,11]], startCapital:3800, targetMoney:400, ai:{ skill:0.78, aggression:0.81 }, objective:"connect_all", modifiers:{}, note:"Ketat: hindari rel buntu. Par 31 rel." },
  { id: 81, name:"Sungai Purba", cities:[[1,1],[1,10],[5,5],[8,2],[8,9],[11,6]], startCapital:3200, targetMoney:400, ai:{ skill:0.79, aggression:0.82 }, objective:"connect_all", modifiers:{ blocked:[[3,3],[3,4],[4,3],[4,4],[7,7],[7,8],[8,7],[8,8]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 25 rel." },
  { id: 82, name:"Batu Raksasa", cities:[[2,2],[2,9],[5,5],[8,2],[8,9],[11,6]], startCapital:2800, targetMoney:400, ai:{ skill:0.8, aggression:0.83 }, objective:"connect_all", modifiers:{ blocked:[[0,0],[0,11],[11,0],[11,11]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 21 rel." },
  { id: 83, name:"Danau Beku", cities:[[0,5],[3,0],[3,11],[8,0],[8,11],[11,5]], startCapital:3500, targetMoney:400, ai:{ skill:0.8, aggression:0.84 }, objective:"connect_all", modifiers:{ blocked:[[5,5],[5,6],[6,5],[6,6]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 28 rel." },
  { id: 84, name:"Pulau Tenggelam", cities:[[1,3],[1,8],[5,0],[5,11],[9,3],[9,8]], startCapital:3100, targetMoney:400, ai:{ skill:0.81, aggression:0.85 }, objective:"connect_all", modifiers:{ blocked:[[3,5],[3,6],[7,5],[7,6],[0,0],[11,11]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 24 rel." },
  { id: 85, name:"Rawa Hitam", cities:[[2,5],[5,2],[5,9],[8,5],[10,1],[10,10]], startCapital:2800, targetMoney:400, ai:{ skill:0.82, aggression:0.86 }, objective:"connect_all", modifiers:{ blocked:[[0,0],[0,1],[1,0],[0,10],[0,11],[1,11],[11,0],[11,1],[11,10],[11,11]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 22 rel." },
  { id: 86, name:"Gunung Api", cities:[[0,2],[0,9],[4,5],[7,1],[7,10],[11,5]], startCapital:3100, targetMoney:400, ai:{ skill:0.83, aggression:0.87 }, objective:"connect_all", modifiers:{ blocked:[[3,3],[3,8],[8,3],[8,8],[2,6],[9,6]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 25 rel." },
  { id: 87, name:"Lorong Maut", cities:[[3,1],[3,10],[6,5],[9,1],[9,10],[6,0]], startCapital:2600, targetMoney:400, ai:{ skill:0.84, aggression:0.88 }, objective:"connect_all", modifiers:{ blocked:[[1,5],[1,6],[8,5],[8,6],[0,0],[0,11],[11,0],[11,11]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 20 rel." },
  { id: 88, name:"Kota Bayangan", cities:[[1,5],[4,2],[4,9],[7,2],[7,9],[10,5]], startCapital:2400, targetMoney:400, ai:{ skill:0.85, aggression:0.88 }, objective:"connect_all", modifiers:{ blocked:[[5,5],[5,6],[6,5],[6,6],[0,0],[0,11],[11,0],[11,11]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 18 rel." },
  { id: 89, name:"Rel Terakhir", cities:[[0,0],[0,11],[4,4],[4,7],[8,4],[8,7]], startCapital:2700, targetMoney:300, ai:{ skill:0.86, aggression:0.89 }, objective:"connect_all", modifiers:{ blocked:[[6,5],[6,6],[2,5],[2,6],[9,5],[9,6]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 21 rel." },
  { id: 90, name:"Ujian Berlian", cities:[[0,0],[0,11],[4,5],[7,6],[11,0],[11,11]], startCapital:3900, targetMoney:300, ai:{ skill:0.86, aggression:0.9 }, objective:"connect_all", modifiers:{ blocked:[[2,2],[2,9],[9,2],[9,9],[2,5],[9,6]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 33 rel." },
  { id: 91, name:"Enam Penjuru", cities:[[1,1],[1,10],[5,5],[8,2],[8,9],[11,6]], startCapital:3200, targetMoney:400, ai:{ skill:0.87, aggression:0.91 }, objective:"connect_all", modifiers:{ blocked:[[3,6],[3,7],[4,6],[4,7],[7,4],[7,5],[8,4],[8,5]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 26 rel." },
  { id: 92, name:"Menara Langit", cities:[[2,2],[2,9],[5,5],[8,2],[8,9],[11,6]], startCapital:2700, targetMoney:400, ai:{ skill:0.88, aggression:0.92 }, objective:"connect_all", modifiers:{ blocked:[[0,3],[0,8],[11,3],[11,8],[5,0],[5,1],[6,0],[6,1]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 21 rel." },
  { id: 93, name:"Kota Abadi", cities:[[0,5],[3,0],[3,11],[8,0],[8,11],[11,5]], startCapital:3300, targetMoney:300, ai:{ skill:0.89, aggression:0.93 }, objective:"connect_all", modifiers:{ blocked:[[5,5],[5,6],[6,5],[6,6],[0,0],[0,11],[11,0],[11,11]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 28 rel." },
  { id: 94, name:"Jalur Naga", cities:[[1,3],[1,8],[5,0],[5,11],[9,3],[9,8]], startCapital:2900, targetMoney:300, ai:{ skill:0.9, aggression:0.94 }, objective:"connect_all", modifiers:{ blocked:[[3,5],[3,6],[7,5],[7,6],[0,2],[0,9],[10,2],[10,9]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 24 rel." },
  { id: 95, name:"Gerbang Barat", cities:[[2,5],[5,2],[5,9],[8,5],[10,1],[10,10]], startCapital:2700, targetMoney:300, ai:{ skill:0.91, aggression:0.95 }, objective:"connect_all", modifiers:{ blocked:[[0,0],[0,1],[1,0],[0,10],[0,11],[1,11],[11,0],[11,1],[11,10],[11,11]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 22 rel." },
  { id: 96, name:"Jembatan Emas II", cities:[[0,2],[0,9],[4,5],[7,1],[7,10],[11,5]], startCapital:3000, targetMoney:300, ai:{ skill:0.92, aggression:0.96 }, objective:"connect_all", modifiers:{ blocked:[[3,3],[3,8],[8,3],[8,8],[2,6],[9,6]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 25 rel." },
  { id: 97, name:"Pulau Legenda", cities:[[3,1],[3,10],[6,5],[9,1],[9,10],[6,0]], startCapital:2500, targetMoney:300, ai:{ skill:0.92, aggression:0.97 }, objective:"connect_all", modifiers:{ blocked:[[1,5],[1,6],[8,5],[8,6],[0,0],[0,11],[11,0],[11,11]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 20 rel." },
  { id: 98, name:"Lembah Terakhir", cities:[[1,5],[4,2],[4,9],[7,2],[7,9],[10,5]], startCapital:2300, targetMoney:300, ai:{ skill:0.93, aggression:0.98 }, objective:"connect_all", modifiers:{ blocked:[[5,5],[5,6],[6,5],[6,6]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 18 rel." },
  { id: 99, name:"Kota Puncak", cities:[[0,0],[0,11],[4,4],[4,7],[8,4],[8,7]], startCapital:2600, targetMoney:300, ai:{ skill:0.94, aggression:0.99 }, objective:"connect_all", modifiers:{ blocked:[[6,5],[6,6],[2,5],[2,6],[9,5],[9,6]] }, note:"Ketat: hindari rel buntu. Ada penghalang alam di peta. Par 21 rel." },
  { id:100, name:"Imperium Rel", cities:[[0,0],[0,11],[4,5],[7,6],[11,0],[11,11]], startCapital:3700, targetMoney:300, ai:{ skill:0.95, aggression:1 }, objective:"connect_all", modifiers:{ blocked:[[2,2],[2,9],[9,2],[9,9],[2,5],[9,6]] }, note:"Sangat ketat: butuh jalur mendekati par. Ada penghalang alam di peta. Par 33 rel." },
];

/* =========================================================================
 * PURE HELPERS - solvability & endless generator (dipakai juga oleh _test)
 * ========================================================================= */

/* Deterministic RNG (mulberry32) for endless generation. */
function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/*
 * Reference solver: minimum jumlah sel rel (non-kota) yang menghubungkan semua
 * kota di grid 12x12, menghindari sel blocked. Dreyfus-Wagner Steiner DP +
 * 0-1 BFS. Hasilnya dipakai untuk memastikan targetMoney selalu tercapai.
 */
function minTrackCells(cities, blocked = []) {
  const K = cities.length;
  if (K <= 1) return 0;
  const N = GRID_SIZE * GRID_SIZE;
  const terminal = new Uint8Array(N);
  cities.forEach(([r, c], i) => { terminal[r * GRID_SIZE + c] = i + 1; });
  const block = new Uint8Array(N);
  for (const [r, c] of blocked) block[r * GRID_SIZE + c] = 1;
  const INF = 1e9;
  const dp = Array.from({ length: 1 << K }, () => new Int32Array(N).fill(INF));
  cities.forEach(([r, c], i) => { dp[1 << i][r * GRID_SIZE + c] = 0; });
  for (let mask = 1; mask < (1 << K); mask++) {
    const d = dp[mask];
    for (let sub = (mask - 1) & mask; sub; sub = (sub - 1) & mask) {
      const other = mask ^ sub;
      if (!other || sub > other) continue;
      const a = dp[sub], b = dp[other];
      for (let v = 0; v < N; v++) {
        const val = a[v] + b[v];
        if (val < d[v]) d[v] = val;
      }
    }
    const deque = [];
    const inQueue = new Uint8Array(N);
    for (let v = 0; v < N; v++) if (d[v] < INF) { deque.push(v); inQueue[v] = 1; }
    while (deque.length) {
      const v = deque.shift();
      inQueue[v] = 0;
      const r = Math.floor(v / GRID_SIZE), c = v % GRID_SIZE;
      for (const [dr, dc] of DIRS) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
        const u = nr * GRID_SIZE + nc;
        if (block[u]) continue;
        const weight = terminal[u] ? 0 : 1;
        const nd = d[v] + weight;
        if (nd < d[u]) {
          d[u] = nd;
          if (!inQueue[u]) { inQueue[u] = 1; if (weight === 0) deque.unshift(u); else deque.push(u); }
        }
      }
    }
  }
  let best = INF;
  const full = dp[(1 << K) - 1];
  for (let v = 0; v < N; v++) best = Math.min(best, full[v]);
  return best;
}

/*
 * Referensi "bot" untuk validasi level: solver Steiner exact di atas.
 * Mengembalikan par rel, sisa anggaran optimal, dan apakah target level
 * tercapai serta tetap <= 75% hasil referensi.
 */
function referenceRun(def) {
  const opt = minTrackCells(def.cities, def.modifiers?.blocked || []);
  const leftover = def.startCapital - opt * TRACK_COST;
  return {
    parTracks: opt,
    parLeftover: leftover,
    targetMet: leftover >= def.targetMoney,
    withinClaim: def.targetMoney <= Math.floor(leftover * 0.75),
  };
}

const ENDLESS_NAMES = [
  "Lintas Fajar", "Rel Baja", "Jalur Kabut", "Simpang Naga", "Kota Mega",
  "Lintas Malam", "Rel Emas", "Jembatan Langit", "Pulau Rel", "Imperium Tanpa Batas",
];

function cloneLevel(def) {
  return {
    ...def,
    cities: def.cities.map(([r, c]) => [r, c]),
    ai: { ...def.ai },
    modifiers: {
      ...def.modifiers,
      blocked: (def.modifiers?.blocked || []).map(([r, c]) => [r, c]),
    },
  };
}

/*
 * Endless 101+: deterministik dari nomor level. Target dihitung dari solusi
 * Steiner optimal (bukan tebakan), jadi level pasti solvable dan makin ketat
 * seiring level.
 */
function generateEndlessLevel(n) {
  const num = clamp(Math.floor(Number(n) || (MAX_PREDEFINED + 1)), MAX_PREDEFINED + 1, MAX_LEVEL);
  const k = num - MAX_PREDEFINED;
  const rng = mulberry32(((num * 2654435761) ^ 0x9e3779b9) >>> 0);
  const tier = Math.floor((k - 1) / 25);
  const cityCount = Math.min(6, 3 + tier);
  const t = Math.min(1, (k - 1) / 200);
  const cities = [];
  let guard = 0;
  while (cities.length < cityCount && guard++ < 400) {
    const r = 1 + Math.floor(rng() * 10);
    const c = 1 + Math.floor(rng() * 10);
    if (cities.every(([rr, cc]) => Math.abs(rr - r) + Math.abs(cc - c) >= 3)) cities.push([r, c]);
  }
  const wallCount = Math.floor(rng() * (2 + t * 6)) + (tier > 0 ? Math.floor(t * 4) : 0);
  let blocked = [];
  guard = 0;
  while (blocked.length < wallCount && guard++ < 300) {
    const r = Math.floor(rng() * GRID_SIZE), c = Math.floor(rng() * GRID_SIZE);
    if (cities.some(([rr, cc]) => Math.abs(rr - r) + Math.abs(cc - c) <= 1)) continue;
    if (blocked.some(([rr, cc]) => rr === r && cc === c)) continue;
    blocked.push([r, c]);
  }
  if (minTrackCells(cities, blocked) >= 1e9) blocked = [];
  const opt = minTrackCells(cities, blocked);
  const reserve = Math.max(400, Math.round((1700 - t * 1150 + rng() * 200) / 50) * 50);
  const frac = Math.min(0.75, 0.55 + t * 0.2);
  const startCapital = Math.ceil((opt * 100 + reserve) / 100) * 100;
  const targetMoney = Math.max(100, Math.floor((reserve * frac) / 100) * 100);
  return {
    id: num,
    name: ENDLESS_NAMES[(k - 1) % ENDLESS_NAMES.length] + " #" + k,
    cities, startCapital, targetMoney,
    ai: { skill: +(0.55 + t * 0.4).toFixed(2), aggression: +(0.5 + t * 0.45).toFixed(2) },
    objective: "connect_all",
    modifiers: blocked.length ? { blocked } : {},
    note: "Endless seeded: target dihitung dari solusi Steiner optimal.",
    endless: true,
  };
}

function levelFor(n) {
  const num = clamp(Math.floor(Number(n) || 1), 1, MAX_LEVEL);
  if (num <= MAX_PREDEFINED) return cloneLevel(LEVELS[num - 1]);
  return generateEndlessLevel(num);
}

function levelLabel(n) {
  const num = clamp(Math.floor(Number(n) || 1), 1, MAX_LEVEL);
  return num <= MAX_PREDEFINED ? "Level " + num + "/" + MAX_PREDEFINED : "Endless " + (num - MAX_PREDEFINED) + " (Lv " + num + ")";
}

/* =========================================================================
 * CAMPAIGN PROGRESS - versioned key, legacy cleanup, resume at unlocked
 * ========================================================================= */

function freshCampaign() {
  return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, bestMoney: 0, bestByLevel: {} };
}

function clearLegacyProgress() {
  try {
    if (typeof localStorage === "undefined") return;
    for (const key of LEGACY_KEYS) localStorage.removeItem(key);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (!key || key === CAMPAIGN_KEY) continue;
      const lower = key.toLowerCase();
      if (lower.includes("railwaytycoon") || lower.includes("railway-empire") || lower.includes("railwayempire")) {
        localStorage.removeItem(key);
      }
    }
  } catch (_) { /* storage bisa diblokir */ }
}

function loadCampaign() {
  try {
    if (typeof localStorage === "undefined") return freshCampaign();
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) { clearLegacyProgress(); return freshCampaign(); }
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) { clearLegacyProgress(); return freshCampaign(); }
    return {
      schema: CAMPAIGN_SCHEMA,
      unlocked: clamp(Math.floor(Number(data.unlocked) || 1), 1, MAX_LEVEL),
      bestLevel: clamp(Math.floor(Number(data.bestLevel) || 0), 0, MAX_LEVEL),
      bestMoney: Math.max(0, Math.floor(Number(data.bestMoney) || 0)),
      bestByLevel: data.bestByLevel && typeof data.bestByLevel === "object" ? data.bestByLevel : {},
    };
  } catch (_) {
    return freshCampaign();
  }
}

function saveCampaign(campaign) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: clamp(Math.floor(Number(campaign.unlocked) || 1), 1, MAX_LEVEL),
      bestLevel: clamp(Math.floor(Number(campaign.bestLevel) || 0), 0, MAX_LEVEL),
      bestMoney: Math.max(0, Math.floor(Number(campaign.bestMoney) || 0)),
      bestByLevel: campaign.bestByLevel || {},
    }));
  } catch (_) { /* storage bisa diblokir */ }
}

/* Internal untuk pengecekan data di Node (tanpa DOM). */
export const _test = {
  LEVELS, CAMPAIGN_KEY, CAMPAIGN_SCHEMA, MAX_PREDEFINED, MAX_LEVEL,
  levelFor, levelLabel, generateEndlessLevel, minTrackCells, referenceRun, cloneLevel,
  freshCampaign, loadCampaign, saveCampaign, clearLegacyProgress,
};

/* =========================================================================
 * MOUNT
 * ========================================================================= */

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  let campaign = null;
  let levelNum = 1;
  let levelOver = null;
  let cheated = false;
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;

  const ui = createGameShell(root, {
    prefix: "railway-tycoon",
    category,
    board: { type: "canvas", width: 600, height: 600 },
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "score", label: "ANGGARAN" },
        { key: "target", label: "TARGET SISA" },
        { key: "cities", label: "KOTA" },
        { key: "best", label: "PROGRES", priority: "low" },
      ],
    },
    info: [
      { raw: '<span class="gui-chip" data-hud="levelname">-</span>' },
      { raw: '<span class="gui-chip">REL <b data-hud="tracks">0</b></span>' },
      { raw: '<span class="gui-chip">SISA <b data-hud="room">$0</b></span>' },
    ],
    controls: [
      { label: "Ulangi Level", attrs: ' data-action="reset" title="Mulai ulang level ini (R)"' },
    ],
    overlays: {
      over: {
        title: '<span data-over-title>Hasil</span>',
        body: '<p data-over-sub></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" data-over-note></span>' +
          '<div class="gui-actions">' +
          '<button class="gui-btn" type="button" data-act="retry">Ulangi</button>' +
          '<button class="gui-btn gui-primary" type="button" data-act="next" hidden>Level Berikutnya</button>' +
          '</div></div>',
      },
      pause: {
        title: "Jeda",
        primary: "Lanjut",
        primaryAction: "resume",
      },
      cheats: {
        title: "Cheat",
        closeLabel: "Tutup",
        closeAction: "cheats-close",
        cardActions: [
          { key: "cheat", value: "money", label: "+$500", hint: "ANGGARAN" },
          { key: "cheat", value: "win", label: "Selesaikan", hint: "MENANG" },
        ],
        note: "Cheat menandai level tidak sah - progres campaign tidak terbuka.",
      },
      help: {
        title: "Cara Bermain",
        sections: [
          {
            title: "Tujuan",
            paragraphs: [
              "Hubungkan <b>semua kota</b> dengan rel, lalu pastikan <b>sisa anggaran</b> minimal sebesar <b>target level</b>.",
              "Campaign berisi 100 level handcrafted; setelah level 100 lanjut <b>endless 101+</b> dengan generator seeded.",
            ],
          },
          {
            title: "Cara Main",
            items: [
              "Klik sel kosong yang bersebelahan dengan kota atau rel yang sudah ada untuk membangun rel.",
              "Setiap rel berbiaya $100. Kota bisa menjadi persimpangan gratis - manfaatkan untuk menghemat rel.",
              "Sel air/batu (biru gelap) tidak bisa dibangun.",
              "HUD: ANGGARAN = kas saat ini, TARGET = sisa minimal, KOTA = kota terhubung, SISA = dana yang masih boleh dibelanjakan.",
              "Menang jika semua kota terhubung dan sisa anggaran >= target. Gagal jika anggaran habis atau target tidak mungkin tercapai.",
            ],
          },
          {
            title: "Kontrol",
            items: [
              "Klik papan untuk membangun rel.",
              "Ulangi Level (R) memulai ulang level. H = bantuan, C = cheat, P = jeda.",
              "Progress otomatis tersimpan saat menang tanpa cheat; level tertinggi yang terbuka dilanjutkan.",
            ],
          },
          {
            title: "Campaign & Progres",
            items: [
              "Progres disimpan di key berversi <code>railwayEmpireCampaignV1</code> (schema v1).",
              "Menang membuka level berikutnya. Level 100 membuka endless 101+.",
              "Mode online/room tetap seperti sebelumnya tanpa campaign.",
            ],
          },
          {
            title: "Tips",
            items: [
              "Rencanakan jalur utama lebih dulu; rel buntu membuang anggaran.",
              "Target tiap level dihitung dari solusi Steiner optimal, jadi selalu ada jalur yang cukup.",
              "Kota di tengah rute bisa menjadi persimpangan gratis - jangan membangun rel di sekitarnya.",
            ],
          },
        ],
        note: "Tekan H untuk membuka lagi",
        primary: "Mengerti",
        primaryAction: "help-close",
      },
    },
  });

  const $ = (sel) => root.querySelector(sel);
  const canvas = $("canvas");
  const ov = {
    over: $('[data-ov="over"]'),
    pause: $('[data-ov="pause"]'),
    cheats: $('[data-ov="cheats"]'),
    help: $('[data-ov="help"]'),
  };

  /* ---------------- state ---------------- */

  function makeCampaignState(def) {
    const grid = Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(0));
    const cities = def.cities.map(([r, c]) => ({ r, c }));
    for (const city of cities) grid[city.r][city.c] = 2;
    for (const [r, c] of def.modifiers?.blocked || []) {
      if (grid[r]?.[c] === 0) grid[r][c] = 3;
    }
    return {
      v: 3,
      level: def.id,
      levelName: def.name,
      endless: Boolean(def.endless),
      def,
      grid,
      cities,
      budget: def.startCapital,
      trackCost: TRACK_COST,
      tracks: 0,
      status: "playing",
      result: null,
    };
  }

  function makeOnlineState() {
    const base = generateRandomLevel();
    return {
      v: 3,
      level: 0,
      levelName: "Online",
      endless: false,
      def: null,
      grid: base.grid,
      cities: base.cities,
      budget: base.budget,
      trackCost: TRACK_COST,
      tracks: 0,
      status: "playing",
      result: null,
    };
  }

  function generateRandomLevel() {
    const grid = Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(0));
    const cities = [];
    let attempts = 0;
    while (cities.length < DEFAULT_NUM_CITIES && attempts < 1000) {
      attempts++;
      const r = Math.floor(Math.random() * GRID_SIZE);
      const c = Math.floor(Math.random() * GRID_SIZE);
      let tooClose = false;
      for (const city of cities) {
        const dist = Math.abs(city.r - r) + Math.abs(city.c - c);
        if (dist < 3) { tooClose = true; break; }
      }
      if (!tooClose) {
        cities.push({ r, c });
        grid[r][c] = 2;
      }
    }
    return { grid, cities, budget: DEFAULT_BUDGET };
  }

  function checkWin(currentState) {
    if (currentState.cities.length === 0) return true;
    const visitedCells = new Set();
    const reachedCities = new Set();
    const queue = [currentState.cities[0]];
    visitedCells.add(`${currentState.cities[0].r},${currentState.cities[0].c}`);
    reachedCities.add(`${currentState.cities[0].r},${currentState.cities[0].c}`);
    while (queue.length > 0) {
      const curr = queue.shift();
      for (const [dr, dc] of DIRS) {
        const nr = curr.r + dr;
        const nc = curr.c + dc;
        const key = `${nr},${nc}`;
        if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) {
          if (!visitedCells.has(key) && (currentState.grid[nr][nc] === 1 || currentState.grid[nr][nc] === 2)) {
            visitedCells.add(key);
            if (currentState.grid[nr][nc] === 2) reachedCities.add(key);
            queue.push({ r: nr, c: nc });
          }
        }
      }
    }
    return reachedCities.size === currentState.cities.length;
  }

  function getConnectedCitiesCount() {
    if (!state || state.cities.length === 0) return 0;
    const visitedCells = new Set();
    const reachedCities = new Set();
    const queue = [state.cities[0]];
    visitedCells.add(`${state.cities[0].r},${state.cities[0].c}`);
    reachedCities.add(`${state.cities[0].r},${state.cities[0].c}`);
    while (queue.length > 0) {
      const curr = queue.shift();
      for (const [dr, dc] of DIRS) {
        const nr = curr.r + dr;
        const nc = curr.c + dc;
        const key = `${nr},${nc}`;
        if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) {
          if (!visitedCells.has(key) && (state.grid[nr][nc] === 1 || state.grid[nr][nc] === 2)) {
            visitedCells.add(key);
            if (state.grid[nr][nc] === 2) reachedCities.add(key);
            queue.push({ r: nr, c: nc });
          }
        }
      }
    }
    return reachedCities.size;
  }

  function adjacentToNetwork(r, c) {
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) {
        const v = state.grid[nr][nc];
        if (v === 1 || v === 2) return true;
      }
    }
    return false;
  }

  /* ---------------- render ---------------- */

  function render() {
    if (!state || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const width = canvas.width;
    const height = canvas.height;

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, width, height);

    const cellW = width / GRID_SIZE;
    const cellH = height / GRID_SIZE;

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    for (let r = 0; r <= GRID_SIZE; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * cellH);
      ctx.lineTo(width, r * cellH);
      ctx.stroke();
    }
    for (let c = 0; c <= GRID_SIZE; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cellW, 0);
      ctx.lineTo(c * cellW, height);
      ctx.stroke();
    }

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (state.grid[r][c] === 3) {
          ctx.fillStyle = "#16324a";
          ctx.fillRect(c * cellW + 1, r * cellH + 1, cellW - 2, cellH - 2);
          ctx.strokeStyle = "#2563eb";
          ctx.lineWidth = 1;
          for (let i = 0; i < 3; i++) {
            const yy = r * cellH + 12 + i * 12;
            ctx.beginPath();
            ctx.moveTo(c * cellW + 8, yy);
            ctx.lineTo(c * cellW + cellW - 8, yy);
            ctx.stroke();
          }
        } else if (state.grid[r][c] === 1) {
          ctx.fillStyle = "#64748b";
          ctx.fillRect(c * cellW + 4, r * cellH + 4, cellW - 8, cellH - 8);

          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(c * cellW + cellW / 2 - 6, r * cellH + 4);
          ctx.lineTo(c * cellW + cellW / 2 - 6, r * cellH + cellH - 4);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(c * cellW + cellW / 2 + 6, r * cellH + 4);
          ctx.lineTo(c * cellW + cellW / 2 + 6, r * cellH + cellH - 4);
          ctx.stroke();

          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 2;
          for (let i = 8; i < cellH - 4; i += 8) {
            ctx.beginPath();
            ctx.moveTo(c * cellW + 4, r * cellH + i);
            ctx.lineTo(c * cellW + cellW - 4, r * cellH + i);
            ctx.stroke();
          }
        }
      }
    }

    const cityColors = ["#ef4444", "#3b82f6", "#22c55e", "#eab308", "#a855f7", "#ec4899"];
    state.cities.forEach((city, idx) => {
      const cx = city.c * cellW + cellW / 2;
      const cy = city.r * cellH + cellH / 2;
      const radius = Math.min(cellW, cellH) * 0.35;

      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 2, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = cityColors[idx % cityColors.length];
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${Math.min(cellW, cellH) * 0.35}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(idx + 1, cx, cy + 1);
    });

    if (state.status === "won") {
      ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#22c55e";
      ctx.font = "bold 48px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("MENANG!", width / 2, height / 2 - 20);
      ctx.fillStyle = "#ffffff";
      ctx.font = "24px sans-serif";
      ctx.fillText(`Sisa Anggaran: $${state.budget}`, width / 2, height / 2 + 30);
    } else if (state.status === "lost") {
      ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#ef4444";
      ctx.font = "bold 48px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("KALAH!", width / 2, height / 2 - 20);
      ctx.fillStyle = "#ffffff";
      ctx.font = "24px sans-serif";
      ctx.fillText(state.result?.reason === "budget" ? "Anggaran habis sebelum semua kota terhubung." : "Target sisa anggaran belum tercapai.", width / 2, height / 2 + 30);
    }
  }

  function refreshHud() {
    const def = state && state.def;
    const levelNo = state ? state.level : levelNum;
    ui.setChip("level", online ? "ONLINE" : levelNo <= MAX_PREDEFINED ? levelNo + "/" + MAX_PREDEFINED : levelNo + "+");
    ui.setChip("score", "$" + (state ? state.budget : 0));
    ui.setChip("target", def ? "$" + def.targetMoney : "-");
    ui.setChip("cities", state ? getConnectedCitiesCount() + "/" + state.cities.length : "0/0");
    ui.setChip("best", online ? "Online" : "Lv " + (campaign ? campaign.unlocked : 1));
    ui.setChip("levelname", online ? "Room online" : def ? def.name + (def.note ? " · " + def.note : "") : "-");
    ui.setChip("tracks", state ? String(state.tracks) : "0");
    ui.setChip("room", def && state ? "$" + Math.max(0, state.budget - def.targetMoney) : "-");
  }

  function renderOverlays() {
    if (ov.over) ov.over.hidden = !levelOver;
    if (ov.pause) ov.pause.hidden = !paused;
    if (ov.cheats) ov.cheats.hidden = !cheatsOpen;
    if (ov.help) ov.help.hidden = !helpOpen;
  }

  function showResult() {
    const title = $("[data-over-title]");
    const sub = $("[data-over-sub]");
    const note = $("[data-over-note]");
    const next = $('[data-act="next"]');
    if (!title || !state || !state.result) return;
    const result = state.result;
    if (result.win) {
      title.textContent = online
        ? "Semua kota terhubung!"
        : state.endless
          ? "Endless " + (state.level - MAX_PREDEFINED) + " selesai!"
          : "Level " + state.level + " selesai!";
      if (state.def) {
        sub.textContent = state.levelName + " - sisa $" + state.budget +
          " (target $" + state.def.targetMoney + ") dalam " + state.tracks + " rel.";
      } else {
        sub.textContent = "Semua kota terhubung dengan sisa $" + state.budget + ".";
      }
      if (online) {
        note.textContent = "Room selesai - ulangi papan untuk bermain lagi.";
        if (next) next.hidden = true;
      } else if (cheated) {
        note.textContent = "Cheat dipakai: progres tidak disimpan.";
        if (next) next.hidden = true;
      } else {
        note.textContent = state.level === MAX_PREDEFINED
          ? "Mode endless 101+ terbuka!"
          : "Progres tersimpan: level " + (campaign ? campaign.unlocked : state.level + 1) + " terbuka.";
        if (next) {
          next.hidden = false;
          next.textContent = state.level === MAX_PREDEFINED ? "Mulai Endless 101" : "Level Berikutnya";
        }
      }
    } else {
      title.textContent = result.reason === "budget"
        ? "Anggaran habis"
        : result.reason === "target-budget"
          ? "Target tidak mungkin tercapai"
          : "Target belum tercapai";
      if (state.def) {
        sub.textContent = state.levelName + " - sisa $" + state.budget + " dari target $" + state.def.targetMoney +
          " setelah " + state.tracks + " rel.";
      } else {
        sub.textContent = "Coba lagi - hubungkan semua kota sebelum anggaran habis.";
      }
      note.textContent = "Ulangi level ini?";
      if (next) next.hidden = true;
    }
  }

  function publish() {
    render();
    refreshHud();
    if (online && room.isHost) room.publishState(state).catch(console.warn);
  }

  /* ---------------- campaign flow ---------------- */

  function unlockProgress() {
    if (!campaign || cheated || !state || !state.def) return;
    const key = String(levelNum);
    const prev = Number(campaign.bestByLevel[key]) || 0;
    if (!prev || state.budget > prev) campaign.bestByLevel[key] = state.budget;
    if (levelNum >= campaign.unlocked) campaign.unlocked = Math.min(MAX_LEVEL, levelNum + 1);
    campaign.bestLevel = Math.max(campaign.bestLevel || 0, levelNum);
    campaign.bestMoney = Math.max(campaign.bestMoney || 0, state.budget);
    saveCampaign(campaign);
    /* mirror ke bestKey lama agar skor terbaik tetap tampil di library */
    try {
      if (META.bestKey && typeof localStorage !== "undefined") {
        const prevBest = Number(localStorage.getItem(META.bestKey) || 0) || 0;
        if (campaign.bestMoney > prevBest) localStorage.setItem(META.bestKey, String(campaign.bestMoney));
      }
    } catch (_) { /* storage bisa diblokir */ }
  }

  function endLevel(win, reason) {
    if (!state || state.status !== "playing") return;
    state.status = win ? "won" : "lost";
    state.result = { win, reason, level: state.level, tracks: state.tracks, budget: state.budget };
    levelOver = win ? "win" : "lose";
    if (win) unlockProgress();
    helpOpen = false;
    cheatsOpen = false;
    paused = false;
    showResult();
    renderOverlays();
    publish();
  }

  function startLevel(n) {
    levelNum = clamp(Math.floor(Number(n) || 1), 1, MAX_LEVEL);
    const def = levelFor(levelNum);
    state = makeCampaignState(def);
    levelOver = null;
    cheated = false;
    paused = false;
    helpOpen = false;
    cheatsOpen = false;
    renderOverlays();
    publish();
  }

  function restartLevel() {
    if (online) {
      if (room.isHost) {
        state = makeOnlineState();
        levelOver = null;
        renderOverlays();
        publish();
      } else {
        room.sendAction({ type: "reset" }).catch(console.warn);
      }
      return;
    }
    startLevel(levelNum);
  }

  function nextLevel() {
    if (online) return;
    if (!state || !state.result || !state.result.win || cheated) return;
    startLevel(Math.min(MAX_LEVEL, levelNum + 1));
  }

  function applyCheat(kind) {
    if (!state || online) return;
    cheated = true;
    if (kind === "money") {
      state.budget += 500;
      publish();
    } else if (kind === "win") {
      state.budget = Math.max(state.budget, state.def ? state.def.targetMoney : state.budget);
      endLevel(true, "cheat");
    }
  }

  /* ---------------- actions ---------------- */

  function applyAction(action) {
    if (!state || !action || !action.type) return;
    if (action.type === "build") {
      if (state.status !== "playing") return;
      const { r, c } = action;
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
        if (state.grid[r][c] === 0 && adjacentToNetwork(r, c) && state.budget >= state.trackCost) {
          state.grid[r][c] = 1;
          state.budget -= state.trackCost;
          state.tracks++;
          if (checkWin(state)) {
            if (!state.def || state.budget >= state.def.targetMoney) endLevel(true, "connect");
            else endLevel(false, "target");
            return;
          }
          if (state.budget < state.trackCost) { endLevel(false, "budget"); return; }
          if (state.def && state.budget < state.def.targetMoney) { endLevel(false, "target-budget"); return; }
        }
      }
    } else if (action.type === "reset") {
      restartLevel();
      return;
    }
    publish();
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action);
  }

  /* ---------------- overlays & input ---------------- */

  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) { cheatsOpen = false; paused = false; }
    renderOverlays();
  }
  function toggleCheats(on) {
    if (online) return;
    cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; paused = false; }
    renderOverlays();
  }
  function togglePause(on) {
    if (online) return;
    paused = typeof on === "boolean" ? on : !paused;
    if (paused) { helpOpen = false; cheatsOpen = false; }
    renderOverlays();
  }

  function handleClick(event) {
    const t = event.target;
    if (!t || !t.closest) return;
    if (t.closest("[data-exit]")) { onExit(); return; }
    if (t.closest("[data-help]")) { toggleHelp(); return; }
    if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
    if (t.closest("[data-cheats]")) { toggleCheats(); return; }
    if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
    if (t.closest("[data-pause]")) { togglePause(); return; }
    if (t.closest("[data-resume]")) { togglePause(false); return; }
    if (t.closest("[data-restart]")) { restartLevel(); return; }

    const cheatBtn = t.closest("[data-cheat]");
    if (cheatBtn) { applyCheat(cheatBtn.dataset.cheat); cheatBtn.blur(); return; }

    const actBtn = t.closest("[data-act]");
    if (actBtn) {
      const act = actBtn.dataset.act;
      if (act === "next") nextLevel();
      else if (act === "retry") restartLevel();
      actBtn.blur();
      return;
    }

    if (t.closest('[data-action="reset"]')) { submitAction({ type: "reset" }); return; }

    if (helpOpen || cheatsOpen || paused || levelOver) return;

    if (canvas && t === canvas && state) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const c = Math.floor((x * scaleX) / (canvas.width / GRID_SIZE));
      const r = Math.floor((y * scaleY) / (canvas.height / GRID_SIZE));
      submitAction({ type: "build", r, c });
    }
  }

  function onKey(event) {
    if (event.defaultPrevented) return;
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (event.target && event.target.isContentEditable)) return;
    const code = event.code || event.key;
    if (code === "KeyH") { toggleHelp(); event.preventDefault(); return; }
    if (code === "KeyC") { toggleCheats(); event.preventDefault(); return; }
    if (code === "KeyP") { togglePause(); event.preventDefault(); return; }
    if (code === "KeyR") { if (!online) restartLevel(); event.preventDefault(); return; }
    if (code === "Escape") {
      if (helpOpen) toggleHelp(false);
      else if (cheatsOpen) toggleCheats(false);
      else if (paused) togglePause(false);
      event.preventDefault();
      return;
    }
    if (code === "Enter" || code === "NumpadEnter") {
      if (levelOver && state && state.result) {
        if (!online && state.result.win && !cheated) nextLevel();
        else restartLevel();
        event.preventDefault();
      }
    }
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", onKey);

  /* ---------------- init ---------------- */

  if (online) {
    room.onRoom((nextRoom) => {
      roomData = nextRoom;
      render();
    });
    if (room.isHost) {
      state = makeOnlineState();
      publish();
      room.onAction((action) => applyAction(action));
    } else {
      room.onState((nextState) => {
        state = nextState;
        levelOver = state.status === "won" ? "win" : state.status === "lost" ? "lose" : null;
        if (levelOver) showResult();
        renderOverlays();
        render();
        refreshHud();
      });
    }
    /* Mode online tetap seperti semula: tanpa campaign, target, atau jeda. */
    ["[data-pause]", "[data-cheats]", "[data-restart]"].forEach((sel) => {
      const el = $(sel);
      if (el) el.hidden = true;
    });
    renderOverlays();
    refreshHud();
  } else {
    campaign = loadCampaign();
    startLevel(campaign.unlocked || 1);
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", onKey);
    },
  };
}
