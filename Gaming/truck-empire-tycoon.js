/*
 * truck-empire-tycoon.js - Truck Empire Tycoon
 * Format: export META + export mount(root, context).
 * Campaign: 100 level handcrafted (LEVELS statis di file ini) + generator endless 101+.
 * Setelah mengubah file ini jalankan: node tools/build-games-manifest.mjs
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "truck-empire-tycoon",
  name: "Truck Empire Tycoon",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Kelola perusahaan transportasi truk, beli armada, upgrade level, dan penuhi rute pengiriman untuk meraih keuntungan maksimal.",
  bg: ["#1e293b", "#0f172a"],
  bestKey: "truckingTycoonBestMoney",
};

const GAME_CSS = `
/* ---- truck-empire-tycoon (.trucking-tycoon) ---- */
.trucking-tycoon.game-fill > .trucking-tycoon-board{position:relative;flex:1 1 auto;min-height:320px;aspect-ratio:auto;overflow:hidden}
.trucking-tycoon [data-board] .gui-board-top{z-index:3}
.trucking-tycoon [data-board] .gui-ov{z-index:4}
.trucking-tycoon canvas{display:block;width:100%;height:auto;touch-action:manipulation}
.trucking-tycoon .gui-info .gui-chip{font-size:10px;padding:3px 7px}
@media(max-width:640px){
  .trucking-tycoon .gui-info .gui-chip{font-size:9px;padding:2px 6px}
}
`;

const CITIES = {
  jakarta: { x: 200, y: 400, name: "Jakarta" },
  bandung: { x: 350, y: 300, name: "Bandung" },
  semarang: { x: 500, y: 250, name: "Semarang" },
  surabaya: { x: 700, y: 350, name: "Surabaya" },
  malang: { x: 750, y: 450, name: "Malang" },
};

const ROUTES = [
  { id: "r1", name: "Jakarta - Bandung", from: "jakarta", to: "bandung", payout: 300, duration: 2, requiredLevel: 1 },
  { id: "r2", name: "Surabaya - Malang", from: "surabaya", to: "malang", payout: 250, duration: 1, requiredLevel: 1 },
  { id: "r3", name: "Jakarta - Semarang", from: "jakarta", to: "semarang", payout: 800, duration: 4, requiredLevel: 2 },
  { id: "r4", name: "Bandung - Semarang", from: "bandung", to: "semarang", payout: 500, duration: 3, requiredLevel: 1 },
  { id: "r5", name: "Semarang - Surabaya", from: "semarang", to: "surabaya", payout: 600, duration: 3, requiredLevel: 2 },
];

/* ============================================================
 * CAMPAIGN - 100 level handcrafted, generator endless 101+.
 * Shape LEVELS:
 *   { id, name, startMoney, targetMoney, dayLimit, startTrucks,
 *     modifiers: { incomeMul, costMul, routeMul[5] }, note }
 * targetMoney divalidasi terhadap bot referensi (<= 75% hasil bot).
 * ============================================================ */
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "truckEmpireCampaignV1";
const MAX_PREDEFINED = 100;
const ENDLESS_CAP = 9999;
const LEGACY_KEYS = ["truckingTycoonBestMoney", "truckingTycoonProgress", "truckEmpireBest", "truckEmpireProgress"];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round2 = (v) => Math.round(v * 100) / 100;
const round50 = (v) => Math.max(50, Math.floor(v / 50) * 50);

const LEVELS = [
  { id:   1, name: "Truk Pertama", startMoney: 1000, targetMoney: 2900, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.01, costMul: 1, routeMul: [1.15, 1, 1, 1, 1] }, note: "Waktu singkat; truk murah; rute Jakarta-Bandung sedang ramai." },
  { id:   2, name: "Rute Menguntungkan", startMoney: 1040, targetMoney: 2950, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.02, costMul: 1.2, routeMul: [1, 1.15, 1, 1, 1] }, note: "Waktu singkat; rute Surabaya-Malang sedang ramai." },
  { id:   3, name: "Modal Tambahan", startMoney: 1080, targetMoney: 3000, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.02, costMul: 1.08, routeMul: [1.01, 1.01, 1.16, 1.01, 1.01] }, note: "Waktu singkat; rute Jakarta-Semarang sedang ramai." },
  { id:   4, name: "Armada Kecil", startMoney: 1120, targetMoney: 3050, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.03, costMul: 1.12, routeMul: [1.01, 1.01, 1.01, 1.16, 1.01] }, note: "Waktu singkat; pemasukan naik; rute Bandung-Semarang sedang ramai." },
  { id:   5, name: "Jalur Sibuk", startMoney: 1160, targetMoney: 3100, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.03, costMul: 1.16, routeMul: [1.01, 1.01, 1.01, 1.01, 1.16] }, note: "Waktu singkat; pemasukan naik; rute Semarang-Surabaya sedang ramai." },
  { id:   6, name: "Truk Bekas Dinas", startMoney: 1200, targetMoney: 3150, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.04, costMul: 1.2, routeMul: [1.16, 1.01, 1.01, 1.01, 1.01] }, note: "Waktu singkat; pemasukan naik; rute Jakarta-Bandung sedang ramai." },
  { id:   7, name: "Dua Depo", startMoney: 1240, targetMoney: 3200, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.04, costMul: 1.26, routeMul: [1.02, 1.17, 1.02, 1.02, 1.02] }, note: "Waktu singkat; pemasukan naik; rute Surabaya-Malang sedang ramai." },
  { id:   8, name: "Harga Naik", startMoney: 1280, targetMoney: 3250, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.04, costMul: 1.21, routeMul: [1.02, 1.02, 1.17, 1.02, 1.02] }, note: "Waktu singkat; pemasukan naik; rute Jakarta-Semarang sedang ramai." },
  { id:   9, name: "Kontrak Kota", startMoney: 1320, targetMoney: 3300, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.04, costMul: 1.13, routeMul: [1.02, 1.02, 1.02, 1.17, 1.02] }, note: "Waktu singkat; pemasukan naik; rute Bandung-Semarang sedang ramai." },
  { id:  10, name: "Bos Awal", startMoney: 1360, targetMoney: 3350, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.04, costMul: 1.08, routeMul: [1.02, 1.02, 1.02, 1.02, 1.17] }, note: "Waktu singkat; pemasukan naik; rute Semarang-Surabaya sedang ramai." },
  { id:  11, name: "Upgrade Pertama", startMoney: 1400, targetMoney: 3400, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.03, costMul: 1.1, routeMul: [1.18, 1.03, 1.03, 1.03, 1.03] }, note: "Waktu singkat; pemasukan naik; rute Jakarta-Bandung sedang ramai." },
  { id:  12, name: "Kombinasi", startMoney: 1440, targetMoney: 3650, dayLimit: 6, startTrucks: [1], modifiers: { incomeMul: 1.03, costMul: 1.2, routeMul: [1.03, 1.18, 1.03, 1.03, 1.03] }, note: "Waktu singkat; pemasukan naik; rute Surabaya-Malang sedang ramai." },
  { id:  13, name: "Rute Malam", startMoney: 1480, targetMoney: 3750, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 1.02, costMul: 1.33, routeMul: [1.03, 1.03, 1.18, 1.03, 1.03] }, note: "Waktu singkat; rute Jakarta-Semarang sedang ramai." },
  { id:  14, name: "Tiga Truk", startMoney: 1520, targetMoney: 3800, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 1.01, costMul: 1.34, routeMul: [1.03, 1.03, 1.03, 1.18, 1.03] }, note: "Waktu singkat; rute Bandung-Semarang sedang ramai." },
  { id:  15, name: "Tarif Rendah", startMoney: 1560, targetMoney: 3950, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 1.01, costMul: 1.36, routeMul: [1.04, 1.04, 1.04, 1.04, 1.19] }, note: "Waktu singkat; rute Semarang-Surabaya sedang ramai." },
  { id:  16, name: "Kontrak Bandung", startMoney: 1600, targetMoney: 4000, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 1, costMul: 1.36, routeMul: [1.19, 1.04, 1.04, 1.04, 1.04] }, note: "Waktu singkat; rute Jakarta-Bandung sedang ramai." },
  { id:  17, name: "Truk Cepat", startMoney: 1640, targetMoney: 4050, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 0.99, costMul: 1.62, routeMul: [1.04, 1.19, 1.04, 1.04, 1.04] }, note: "Waktu singkat; rute Surabaya-Malang sedang ramai." },
  { id:  18, name: "Pasar Kompetitif", startMoney: 1680, targetMoney: 4100, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 0.98, costMul: 1.29, routeMul: [1.04, 1.04, 1.19, 1.04, 1.04] }, note: "Waktu singkat; rute Jakarta-Semarang sedang ramai." },
  { id:  19, name: "Dua Puluh Hari?", startMoney: 1720, targetMoney: 4250, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 0.98, costMul: 1.26, routeMul: [1.05, 1.05, 1.05, 1.2, 1.05] }, note: "Waktu singkat; rute Bandung-Semarang sedang ramai." },
  { id:  20, name: "Bos Regional", startMoney: 1760, targetMoney: 4550, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 0.97, costMul: 1.26, routeMul: [1.05, 1.05, 1.05, 1.05, 1.2] }, note: "Waktu singkat; pemasukan turun; rute Semarang-Surabaya sedang ramai." },
  { id:  21, name: "Depo Penuh", startMoney: 1800, targetMoney: 4700, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 0.97, costMul: 1.25, routeMul: [1.2, 1.05, 1.05, 1.05, 1.05] }, note: "Waktu singkat; pemasukan turun; rute Jakarta-Bandung sedang ramai." },
  { id:  22, name: "Hemat Bahan Bakar", startMoney: 1840, targetMoney: 5350, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 0.96, costMul: 1.35, routeMul: [1.05, 1.2, 1.05, 1.05, 1.05] }, note: "Waktu singkat; pemasukan turun; rute Surabaya-Malang sedang ramai." },
  { id:  23, name: "Rute Terlarang", startMoney: 1880, targetMoney: 5400, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 0.96, costMul: 1.19, routeMul: [1.06, 1.06, 1.21, 1.06, 1.06] }, note: "Waktu singkat; pemasukan turun; rute Jakarta-Semarang sedang ramai." },
  { id:  24, name: "Upgrade Kilat", startMoney: 1920, targetMoney: 5450, dayLimit: 7, startTrucks: [1], modifiers: { incomeMul: 0.96, costMul: 1.18, routeMul: [1.06, 1.06, 1.06, 1.21, 1.06] }, note: "Waktu singkat; pemasukan turun; rute Bandung-Semarang sedang ramai." },
  { id:  25, name: "Krisis Modal", startMoney: 1960, targetMoney: 5850, dayLimit: 8, startTrucks: [1], modifiers: { incomeMul: 0.96, costMul: 1.36, routeMul: [1.06, 1.06, 1.06, 1.06, 1.21] }, note: "Waktu sedang; pemasukan turun; rute Semarang-Surabaya sedang ramai." },
  { id:  26, name: "Serikat Sopir", startMoney: 2000, targetMoney: 5900, dayLimit: 8, startTrucks: [1, 1], modifiers: { incomeMul: 0.96, costMul: 1.71, routeMul: [1.21, 1.06, 1.06, 1.06, 1.06] }, note: "Waktu sedang; pemasukan turun; rute Jakarta-Bandung sedang ramai." },
  { id:  27, name: "Jalur Pantai", startMoney: 2040, targetMoney: 5950, dayLimit: 8, startTrucks: [1, 1], modifiers: { incomeMul: 0.97, costMul: 2.06, routeMul: [1.07, 1.22, 1.07, 1.07, 1.07] }, note: "Waktu sedang; biaya truk tinggi; pemasukan turun; rute Surabaya-Malang sedang ramai." },
  { id:  28, name: "Kargo Berat", startMoney: 2080, targetMoney: 6000, dayLimit: 8, startTrucks: [1, 1], modifiers: { incomeMul: 0.97, costMul: 1.76, routeMul: [1.07, 1.07, 1.22, 1.07, 1.07] }, note: "Waktu sedang; pemasukan turun; rute Jakarta-Semarang sedang ramai." },
  { id:  29, name: "Ancaman Mogok", startMoney: 2120, targetMoney: 6050, dayLimit: 8, startTrucks: [1, 1], modifiers: { incomeMul: 0.98, costMul: 1.79, routeMul: [1.07, 1.07, 1.07, 1.22, 1.07] }, note: "Waktu sedang; rute Bandung-Semarang sedang ramai." },
  { id:  30, name: "Bos Kota", startMoney: 2160, targetMoney: 6100, dayLimit: 8, startTrucks: [1, 1], modifiers: { incomeMul: 0.99, costMul: 1.8, routeMul: [1.07, 1.07, 1.07, 1.07, 1.22] }, note: "Waktu sedang; biaya truk tinggi; rute Semarang-Surabaya sedang ramai." },
  { id:  31, name: "Gudang Baru", startMoney: 2200, targetMoney: 6350, dayLimit: 8, startTrucks: [1, 1], modifiers: { incomeMul: 1, costMul: 1.73, routeMul: [1.23, 1.08, 1.08, 1.08, 1.08] }, note: "Waktu sedang; rute Jakarta-Bandung sedang ramai." },
  { id:  32, name: "Rute Ekspres", startMoney: 2240, targetMoney: 7000, dayLimit: 8, startTrucks: [1, 1], modifiers: { incomeMul: 1, costMul: 2, routeMul: [1.08, 1.23, 1.08, 1.08, 1.08] }, note: "Waktu sedang; biaya truk tinggi; rute Surabaya-Malang sedang ramai." },
  { id:  33, name: "Kontrak Pemerintah", startMoney: 2280, targetMoney: 7150, dayLimit: 8, startTrucks: [1, 1], modifiers: { incomeMul: 1.01, costMul: 1.67, routeMul: [1.08, 1.08, 1.23, 1.08, 1.08] }, note: "Waktu sedang; rute Jakarta-Semarang sedang ramai." },
  { id:  34, name: "Ekspansi Timur", startMoney: 2320, targetMoney: 7350, dayLimit: 8, startTrucks: [1, 1], modifiers: { incomeMul: 1.02, costMul: 1.63, routeMul: [1.08, 1.08, 1.08, 1.23, 1.08] }, note: "Waktu sedang; rute Bandung-Semarang sedang ramai." },
  { id:  35, name: "Persaingan Ketat", startMoney: 2360, targetMoney: 7600, dayLimit: 8, startTrucks: [1, 1], modifiers: { incomeMul: 1.03, costMul: 1.65, routeMul: [1.09, 1.09, 1.09, 1.09, 1.24] }, note: "Waktu sedang; pemasukan naik; rute Semarang-Surabaya sedang ramai." },
  { id:  36, name: "Lisensi Rute", startMoney: 2400, targetMoney: 7650, dayLimit: 8, startTrucks: [2, 1], modifiers: { incomeMul: 1.03, costMul: 1.66, routeMul: [1.24, 1.09, 1.09, 1.09, 1.09] }, note: "Waktu sedang; truk awal level tinggi; pemasukan naik; rute Jakarta-Bandung sedang ramai." },
  { id:  37, name: "Armada Ganda", startMoney: 2440, targetMoney: 7900, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1.04, costMul: 2.44, routeMul: [1.09, 1.24, 1.09, 1.09, 1.09] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; pemasukan naik; rute Surabaya-Malang sedang ramai." },
  { id:  38, name: "Suku Cadang", startMoney: 2480, targetMoney: 7950, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1.04, costMul: 2.01, routeMul: [1.09, 1.09, 1.24, 1.09, 1.09] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; pemasukan naik; rute Jakarta-Semarang sedang ramai." },
  { id:  39, name: "Kota Metropolitan", startMoney: 2520, targetMoney: 8000, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1.04, costMul: 2.04, routeMul: [1.1, 1.1, 1.1, 1.25, 1.1] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; pemasukan naik; rute Bandung-Semarang sedang ramai." },
  { id:  40, name: "Bos Ekspansi", startMoney: 2560, targetMoney: 8100, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1.04, costMul: 2.04, routeMul: [1.1, 1.1, 1.1, 1.1, 1.25] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; pemasukan naik; rute Semarang-Surabaya sedang ramai." },
  { id:  41, name: "Jaringan Logistik", startMoney: 2600, targetMoney: 8650, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1.04, costMul: 1.95, routeMul: [1.25, 1.1, 1.1, 1.1, 1.1] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; pemasukan naik; rute Jakarta-Bandung sedang ramai." },
  { id:  42, name: "Rantai Pasok", startMoney: 2640, targetMoney: 9400, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1.03, costMul: 2.21, routeMul: [1.1, 1.25, 1.1, 1.1, 1.1] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; pemasukan naik; rute Surabaya-Malang sedang ramai." },
  { id:  43, name: "Kontainer", startMoney: 2680, targetMoney: 9550, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1.03, costMul: 1.85, routeMul: [1.11, 1.11, 1.26, 1.11, 1.11] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; pemasukan naik; rute Jakarta-Semarang sedang ramai." },
  { id:  44, name: "Terminal Baru", startMoney: 2720, targetMoney: 10100, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1.02, costMul: 1.8, routeMul: [1.11, 1.11, 1.11, 1.26, 1.11] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; rute Bandung-Semarang sedang ramai." },
  { id:  45, name: "Perang Tarif", startMoney: 2760, targetMoney: 10450, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1.02, costMul: 1.77, routeMul: [1.11, 1.11, 1.11, 1.11, 1.26] }, note: "Waktu sedang; truk awal level tinggi; rute Semarang-Surabaya sedang ramai." },
  { id:  46, name: "Investor Datang", startMoney: 2800, targetMoney: 10700, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1.01, costMul: 1.72, routeMul: [1.26, 1.11, 1.11, 1.11, 1.11] }, note: "Waktu sedang; truk awal level tinggi; rute Jakarta-Bandung sedang ramai." },
  { id:  47, name: "Rute Ganda", startMoney: 2840, targetMoney: 10750, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 1, costMul: 2.03, routeMul: [1.12, 1.27, 1.12, 1.12, 1.12] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; rute Surabaya-Malang sedang ramai." },
  { id:  48, name: "Lembur", startMoney: 2880, targetMoney: 10800, dayLimit: 9, startTrucks: [2, 1], modifiers: { incomeMul: 0.99, costMul: 1.71, routeMul: [1.12, 1.12, 1.27, 1.12, 1.12] }, note: "Waktu sedang; truk awal level tinggi; rute Jakarta-Semarang sedang ramai." },
  { id:  49, name: "Gudang Sentral", startMoney: 2920, targetMoney: 10850, dayLimit: 10, startTrucks: [2, 1], modifiers: { incomeMul: 0.99, costMul: 2.01, routeMul: [1.12, 1.12, 1.12, 1.27, 1.12] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; rute Bandung-Semarang sedang ramai." },
  { id:  50, name: "Bos Jaringan", startMoney: 2960, targetMoney: 11600, dayLimit: 10, startTrucks: [2, 1], modifiers: { incomeMul: 0.98, costMul: 1.97, routeMul: [1.12, 1.12, 1.12, 1.12, 1.27] }, note: "Waktu sedang; truk awal level tinggi; biaya truk tinggi; rute Semarang-Surabaya sedang ramai." },
  { id:  51, name: "Harga Solar Naik", startMoney: 3000, targetMoney: 11650, dayLimit: 10, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.97, costMul: 2.17, routeMul: [1.28, 1.13, 1.13, 1.13, 1.13] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan turun; rute Jakarta-Bandung sedang ramai." },
  { id:  52, name: "Kelangkaan", startMoney: 3040, targetMoney: 12300, dayLimit: 10, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.97, costMul: 2.53, routeMul: [1.13, 1.28, 1.13, 1.13, 1.13] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan turun; rute Surabaya-Malang sedang ramai." },
  { id:  53, name: "Antrean Depo", startMoney: 3080, targetMoney: 13000, dayLimit: 10, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.96, costMul: 2.01, routeMul: [1.13, 1.13, 1.28, 1.13, 1.13] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan turun; rute Jakarta-Semarang sedang ramai." },
  { id:  54, name: "Mogok Sopir", startMoney: 3120, targetMoney: 13850, dayLimit: 10, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.96, costMul: 1.93, routeMul: [1.13, 1.13, 1.13, 1.28, 1.13] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan turun; rute Bandung-Semarang sedang ramai." },
  { id:  55, name: "Bengkel Penuh", startMoney: 3160, targetMoney: 14950, dayLimit: 10, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.96, costMul: 1.92, routeMul: [1.14, 1.14, 1.14, 1.14, 1.29] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan turun; rute Semarang-Surabaya sedang ramai." },
  { id:  56, name: "Kontrak Darurat", startMoney: 3200, targetMoney: 15000, dayLimit: 10, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.96, costMul: 1.94, routeMul: [1.29, 1.14, 1.14, 1.14, 1.14] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan turun; rute Jakarta-Bandung sedang ramai." },
  { id:  57, name: "Penghematan", startMoney: 3240, targetMoney: 15050, dayLimit: 10, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.96, costMul: 2.24, routeMul: [1.14, 1.29, 1.14, 1.14, 1.14] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan turun; rute Surabaya-Malang sedang ramai." },
  { id:  58, name: "Krisis Rantai", startMoney: 3280, targetMoney: 15100, dayLimit: 10, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.97, costMul: 1.97, routeMul: [1.14, 1.14, 1.29, 1.14, 1.14] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan turun; rute Jakarta-Semarang sedang ramai." },
  { id:  59, name: "Deregulasi", startMoney: 3320, targetMoney: 15150, dayLimit: 10, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.97, costMul: 2, routeMul: [1.15, 1.15, 1.15, 1.3, 1.15] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan turun; rute Bandung-Semarang sedang ramai." },
  { id:  60, name: "Bos Krisis", startMoney: 3360, targetMoney: 15300, dayLimit: 10, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.98, costMul: 2.02, routeMul: [1.15, 1.15, 1.15, 1.15, 1.3] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; rute Semarang-Surabaya sedang ramai." },
  { id:  61, name: "Perang Harga", startMoney: 3400, targetMoney: 16100, dayLimit: 11, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.99, costMul: 2.27, routeMul: [1.3, 1.15, 1.15, 1.15, 1.15] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; rute Jakarta-Bandung sedang ramai." },
  { id:  62, name: "Aliansi Rute", startMoney: 3440, targetMoney: 16700, dayLimit: 11, startTrucks: [2, 1, 2], modifiers: { incomeMul: 0.99, costMul: 2.56, routeMul: [1.15, 1.3, 1.15, 1.15, 1.15] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; rute Surabaya-Malang sedang ramai." },
  { id:  63, name: "Pasar Gelap", startMoney: 3480, targetMoney: 18050, dayLimit: 11, startTrucks: [2, 1, 2], modifiers: { incomeMul: 1, costMul: 2.19, routeMul: [1.16, 1.16, 1.31, 1.16, 1.16] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; rute Jakarta-Semarang sedang ramai." },
  { id:  64, name: "Monopoli Lokal", startMoney: 3520, targetMoney: 18700, dayLimit: 11, startTrucks: [2, 1, 2], modifiers: { incomeMul: 1.01, costMul: 2.13, routeMul: [1.16, 1.16, 1.16, 1.31, 1.16] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; rute Bandung-Semarang sedang ramai." },
  { id:  65, name: "Regulasi Baru", startMoney: 3560, targetMoney: 19000, dayLimit: 11, startTrucks: [2, 1, 2], modifiers: { incomeMul: 1.02, costMul: 2.14, routeMul: [1.16, 1.16, 1.16, 1.16, 1.31] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; rute Semarang-Surabaya sedang ramai." },
  { id:  66, name: "Lawan Besar", startMoney: 3600, targetMoney: 20300, dayLimit: 11, startTrucks: [2, 1, 2], modifiers: { incomeMul: 1.02, costMul: 2.09, routeMul: [1.31, 1.16, 1.16, 1.16, 1.16] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; rute Jakarta-Bandung sedang ramai." },
  { id:  67, name: "Ekspansi Agresif", startMoney: 3640, targetMoney: 20550, dayLimit: 11, startTrucks: [2, 1, 2], modifiers: { incomeMul: 1.03, costMul: 2.48, routeMul: [1.17, 1.32, 1.17, 1.17, 1.17] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan naik; rute Surabaya-Malang sedang ramai." },
  { id:  68, name: "Kontrak Global", startMoney: 3680, targetMoney: 20600, dayLimit: 11, startTrucks: [2, 1, 2], modifiers: { incomeMul: 1.03, costMul: 2.14, routeMul: [1.17, 1.17, 1.32, 1.17, 1.17] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan naik; rute Jakarta-Semarang sedang ramai." },
  { id:  69, name: "Krisis Kepercayaan", startMoney: 3720, targetMoney: 20700, dayLimit: 11, startTrucks: [2, 1, 2], modifiers: { incomeMul: 1.04, costMul: 2.19, routeMul: [1.17, 1.17, 1.17, 1.32, 1.17] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan naik; rute Bandung-Semarang sedang ramai." },
  { id:  70, name: "Bos Tarif", startMoney: 3760, targetMoney: 20950, dayLimit: 11, startTrucks: [2, 1, 2], modifiers: { incomeMul: 1.04, costMul: 2.15, routeMul: [1.17, 1.17, 1.17, 1.17, 1.32] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan naik; rute Semarang-Surabaya sedang ramai." },
  { id:  71, name: "Dominasi Awal", startMoney: 3800, targetMoney: 21550, dayLimit: 11, startTrucks: [3, 2, 3], modifiers: { incomeMul: 1.04, costMul: 2.18, routeMul: [1.33, 1.18, 1.18, 1.18, 1.18] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan naik; rute Jakarta-Bandung sedang ramai." },
  { id:  72, name: "Rute Eksklusif", startMoney: 3840, targetMoney: 22550, dayLimit: 11, startTrucks: [3, 2, 3], modifiers: { incomeMul: 1.04, costMul: 2.45, routeMul: [1.18, 1.33, 1.18, 1.18, 1.18] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan naik; rute Surabaya-Malang sedang ramai." },
  { id:  73, name: "Depo Raksasa", startMoney: 3880, targetMoney: 23900, dayLimit: 12, startTrucks: [3, 2, 3], modifiers: { incomeMul: 1.04, costMul: 2.3, routeMul: [1.18, 1.18, 1.33, 1.18, 1.18] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan naik; rute Jakarta-Semarang sedang ramai." },
  { id:  74, name: "Tekanan Pesaing", startMoney: 3920, targetMoney: 25450, dayLimit: 12, startTrucks: [3, 2, 3], modifiers: { incomeMul: 1.03, costMul: 2.21, routeMul: [1.18, 1.18, 1.18, 1.33, 1.18] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan naik; rute Bandung-Semarang sedang ramai." },
  { id:  75, name: "Kontrak Premium", startMoney: 3960, targetMoney: 26700, dayLimit: 12, startTrucks: [3, 2, 3], modifiers: { incomeMul: 1.03, costMul: 2.15, routeMul: [1.19, 1.19, 1.19, 1.19, 1.34] }, note: "Waktu sedang; 3 truk awal; biaya truk tinggi; pemasukan naik; rute Semarang-Surabaya sedang ramai." },
  { id:  76, name: "Gudang Modern", startMoney: 4000, targetMoney: 27850, dayLimit: 12, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1.02, costMul: 2.2, routeMul: [1.34, 1.19, 1.19, 1.19, 1.19] }, note: "Waktu sedang; 4 truk awal; biaya truk tinggi; rute Jakarta-Bandung sedang ramai." },
  { id:  77, name: "Perebutan Pasar", startMoney: 4040, targetMoney: 28950, dayLimit: 12, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1.01, costMul: 2.56, routeMul: [1.19, 1.34, 1.19, 1.19, 1.19] }, note: "Waktu sedang; 4 truk awal; biaya truk tinggi; rute Surabaya-Malang sedang ramai." },
  { id:  78, name: "Armada Nasional", startMoney: 4080, targetMoney: 29000, dayLimit: 12, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1, costMul: 2.07, routeMul: [1.19, 1.19, 1.34, 1.19, 1.19] }, note: "Waktu sedang; 4 truk awal; biaya truk tinggi; rute Jakarta-Semarang sedang ramai." },
  { id:  79, name: "Krisis Energi", startMoney: 4120, targetMoney: 29050, dayLimit: 12, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1, costMul: 2.08, routeMul: [1.2, 1.2, 1.2, 1.35, 1.2] }, note: "Waktu sedang; 4 truk awal; biaya truk tinggi; rute Bandung-Semarang sedang ramai." },
  { id:  80, name: "Bos Dominasi", startMoney: 4160, targetMoney: 29750, dayLimit: 12, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.99, costMul: 2.08, routeMul: [1.2, 1.2, 1.2, 1.2, 1.35] }, note: "Waktu sedang; 4 truk awal; biaya truk tinggi; rute Semarang-Surabaya sedang ramai." },
  { id:  81, name: "Imperium Dimulai", startMoney: 4200, targetMoney: 29800, dayLimit: 12, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.98, costMul: 2, routeMul: [1.35, 1.2, 1.2, 1.2, 1.2] }, note: "Waktu sedang; 4 truk awal; biaya truk tinggi; rute Jakarta-Bandung sedang ramai." },
  { id:  82, name: "Rute Lintas Pulau", startMoney: 4240, targetMoney: 30600, dayLimit: 12, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.97, costMul: 2.23, routeMul: [1.2, 1.35, 1.2, 1.2, 1.2] }, note: "Waktu sedang; 4 truk awal; biaya truk tinggi; pemasukan turun; rute Surabaya-Malang sedang ramai." },
  { id:  83, name: "Konglomerat", startMoney: 4280, targetMoney: 32450, dayLimit: 12, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.97, costMul: 1.71, routeMul: [1.21, 1.21, 1.36, 1.21, 1.21] }, note: "Waktu sedang; 4 truk awal; pemasukan turun; rute Jakarta-Semarang sedang ramai." },
  { id:  84, name: "Perang Armada", startMoney: 4320, targetMoney: 35050, dayLimit: 12, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.96, costMul: 1.44, routeMul: [1.21, 1.21, 1.21, 1.36, 1.21] }, note: "Waktu sedang; 4 truk awal; pemasukan turun; rute Bandung-Semarang sedang ramai." },
  { id:  85, name: "Tekanan Global", startMoney: 4360, targetMoney: 35600, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.96, costMul: 1.75, routeMul: [1.21, 1.21, 1.21, 1.21, 1.36] }, note: "Waktu panjang; 4 truk awal; pemasukan turun; rute Semarang-Surabaya sedang ramai." },
  { id:  86, name: "Kontrak Raksasa", startMoney: 4400, targetMoney: 38150, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.96, costMul: 1.47, routeMul: [1.36, 1.21, 1.21, 1.21, 1.21] }, note: "Waktu panjang; 4 truk awal; pemasukan turun; rute Jakarta-Bandung sedang ramai." },
  { id:  87, name: "Krisis Global", startMoney: 4440, targetMoney: 39500, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.96, costMul: 1.92, routeMul: [1.22, 1.37, 1.22, 1.22, 1.22] }, note: "Waktu panjang; 4 truk awal; biaya truk tinggi; pemasukan turun; rute Surabaya-Malang sedang ramai." },
  { id:  88, name: "Restrukturisasi", startMoney: 4480, targetMoney: 39800, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.96, costMul: 1.44, routeMul: [1.22, 1.22, 1.37, 1.22, 1.22] }, note: "Waktu panjang; 4 truk awal; pemasukan turun; rute Jakarta-Semarang sedang ramai." },
  { id:  89, name: "Armada Legendaris", startMoney: 4520, targetMoney: 40000, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.97, costMul: 1.5, routeMul: [1.22, 1.22, 1.22, 1.37, 1.22] }, note: "Waktu panjang; 4 truk awal; pemasukan turun; rute Bandung-Semarang sedang ramai." },
  { id:  90, name: "Bos Imperium", startMoney: 4560, targetMoney: 40050, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.97, costMul: 1.55, routeMul: [1.22, 1.22, 1.22, 1.22, 1.37] }, note: "Waktu panjang; 4 truk awal; pemasukan turun; rute Semarang-Surabaya sedang ramai." },
  { id:  91, name: "Legenda Dimulai", startMoney: 4600, targetMoney: 40750, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.98, costMul: 1.53, routeMul: [1.38, 1.23, 1.23, 1.23, 1.23] }, note: "Waktu panjang; 4 truk awal; rute Jakarta-Bandung sedang ramai." },
  { id:  92, name: "Jalur Emas", startMoney: 4640, targetMoney: 41950, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.98, costMul: 1.9, routeMul: [1.23, 1.38, 1.23, 1.23, 1.23] }, note: "Waktu panjang; 4 truk awal; biaya truk tinggi; rute Surabaya-Malang sedang ramai." },
  { id:  93, name: "Imperium Emas", startMoney: 4680, targetMoney: 43800, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 0.99, costMul: 1.26, routeMul: [1.23, 1.23, 1.38, 1.23, 1.23] }, note: "Waktu panjang; 4 truk awal; rute Jakarta-Semarang sedang ramai." },
  { id:  94, name: "Ujian Terakhir", startMoney: 4720, targetMoney: 46450, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1, costMul: 1.05, routeMul: [1.23, 1.23, 1.23, 1.38, 1.23] }, note: "Waktu panjang; 4 truk awal; rute Bandung-Semarang sedang ramai." },
  { id:  95, name: "Tanpa Ampun", startMoney: 4760, targetMoney: 49300, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1.01, costMul: 1.04, routeMul: [1.24, 1.24, 1.24, 1.24, 1.39] }, note: "Waktu panjang; 4 truk awal; rute Semarang-Surabaya sedang ramai." },
  { id:  96, name: "Raja Logistik", startMoney: 4800, targetMoney: 50300, dayLimit: 13, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1.01, costMul: 0.8, routeMul: [1.39, 1.24, 1.24, 1.24, 1.24] }, note: "Waktu panjang; 4 truk awal; truk murah; rute Jakarta-Bandung sedang ramai." },
  { id:  97, name: "Momen Puncak", startMoney: 4840, targetMoney: 54200, dayLimit: 14, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1.02, costMul: 1.52, routeMul: [1.24, 1.39, 1.24, 1.24, 1.24] }, note: "Waktu panjang; 4 truk awal; rute Surabaya-Malang sedang ramai." },
  { id:  98, name: "Gerbang 100", startMoney: 4880, targetMoney: 55150, dayLimit: 14, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1.03, costMul: 0.89, routeMul: [1.24, 1.24, 1.39, 1.24, 1.24] }, note: "Waktu panjang; 4 truk awal; truk murah; pemasukan naik; rute Jakarta-Semarang sedang ramai." },
  { id:  99, name: "Juara Nasional", startMoney: 4920, targetMoney: 55550, dayLimit: 14, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1.03, costMul: 0.91, routeMul: [1.25, 1.25, 1.25, 1.4, 1.25] }, note: "Waktu panjang; 4 truk awal; truk murah; pemasukan naik; rute Bandung-Semarang sedang ramai." },
  { id: 100, name: "Imperium Truk", startMoney: 4960, targetMoney: 55600, dayLimit: 14, startTrucks: [3, 2, 3, 2], modifiers: { incomeMul: 1.04, costMul: 1.12, routeMul: [1.25, 1.25, 1.25, 1.25, 1.4] }, note: "Waktu panjang; 4 truk awal; pemasukan naik; rute Semarang-Surabaya sedang ramai." },
];

function normalizeLevel(def, n) {
  const d = def || {};
  const mods = d.modifiers || {};
  const routeMul = ROUTES.map((_, i) => clamp(Number(mods.routeMul && mods.routeMul[i]) || 1, 0.5, 5));
  const trucks = (Array.isArray(d.startTrucks) && d.startTrucks.length ? d.startTrucks : [1])
    .slice(0, 6).map((v) => clamp(Math.floor(Number(v) || 1), 1, 20));
  return {
    id: Math.max(1, Math.floor(Number(d.id) || n || 1)),
    name: String(d.name || ("Level " + n)),
    startMoney: Math.max(0, Math.round(Number(d.startMoney) || 1000)),
    targetMoney: Math.max(0, Math.round(Number(d.targetMoney) || 2000)),
    dayLimit: clamp(Math.floor(Number(d.dayLimit) || 8), 2, 60),
    startTrucks: trucks,
    modifiers: {
      incomeMul: clamp(Number(mods.incomeMul) || 1, 0.5, 5),
      costMul: clamp(Number(mods.costMul) || 1, 0.5, 5),
      routeMul,
    },
    note: String(d.note || ""),
    endless: Boolean(d.endless),
  };
}

function deliveryStep(route, truckLevel) {
  return (100 / route.duration) * (1 + (Math.max(1, truckLevel) - 1) * 0.25);
}
function payoutOf(route, routeIndex, level) {
  const mods = level ? level.modifiers : null;
  const mul = mods ? (mods.routeMul[routeIndex] || 1) * mods.incomeMul : 1;
  return Math.max(1, Math.round(route.payout * mul));
}
function truckPrice(level) {
  return Math.max(1, Math.round(500 * (level ? level.modifiers.costMul : 1)));
}
function upgradePrice(truckLevel, level) {
  return Math.max(1, Math.round(200 * truckLevel * (level ? level.modifiers.costMul : 1)));
}
function daysToComplete(route, truckLevel) {
  return Math.max(1, Math.ceil(100 / deliveryStep(route, truckLevel) - 1e-9));
}

/* Hash deterministik dari nomor level (pengganti RNG stateful). */
function levelHash(n, salt) {
  let t = (Math.imul(n, 2654435761) + Math.imul(salt + 1, 0x9e3779b9)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/* Simulasi ekonomi referensi (dipakai generator endless 101+).
 * Bot greedy: investasi selama profit positif, armada dibatasi 20 truk
 * supaya target tetap bisa dimainkan manusia. */
function referenceMoney(level) {
  const memo = new Map();
  const value = (truckLevel, left) => {
    if (left <= 0) return 0;
    const key = truckLevel + ":" + left;
    if (memo.has(key)) return memo.get(key);
    let best = 0;
    ROUTES.forEach((route, i) => {
      if (route.requiredLevel > truckLevel) return;
      const need = daysToComplete(route, truckLevel);
      if (need > left) return;
      const val = payoutOf(route, i, level) + value(truckLevel, left - need);
      if (val > best) best = val;
    });
    memo.set(key, best);
    return best;
  };
  const fleetCap = 20;
  const buyCost = truckPrice(level);
  let money = level.startMoney;
  const trucks = level.startTrucks.map((lvl) => ({ level: lvl, routeId: null, progress: 0 }));
  for (let day = 1; day < level.dayLimit; day++) {
    const left = level.dayLimit - day;
    for (;;) {
      let bestProfit = 0, action = null;
      if (trucks.length < fleetCap && money >= buyCost) {
        const p = value(1, left) - buyCost;
        if (p > bestProfit) { bestProfit = p; action = { type: "buy" }; }
      }
      trucks.forEach((t, idx) => {
        if (t.routeId !== null) return;
        const cost = upgradePrice(t.level, level);
        if (money < cost) return;
        const p = value(t.level + 1, left) - value(t.level, left) - cost;
        if (p > bestProfit) { bestProfit = p; action = { type: "up", idx }; }
      });
      if (!action) break;
      if (action.type === "buy") { money -= buyCost; trucks.push({ level: 1, routeId: null, progress: 0 }); }
      else { money -= upgradePrice(trucks[action.idx].level, level); trucks[action.idx].level += 1; }
    }
    for (const t of trucks) {
      if (t.routeId !== null) continue;
      let bestIdx = -1, bestVal = 0;
      ROUTES.forEach((route, i) => {
        if (route.requiredLevel > t.level) return;
        const need = daysToComplete(route, t.level);
        if (need > left) return;
        const val = payoutOf(route, i, level) + value(t.level, left - need);
        if (val > bestVal) { bestVal = val; bestIdx = i; }
      });
      if (bestIdx >= 0) { t.routeId = bestIdx; t.progress = 0; }
    }
    for (const t of trucks) {
      if (t.routeId === null) continue;
      const route = ROUTES[t.routeId];
      t.progress += deliveryStep(route, t.level);
      if (t.progress >= 100 - 1e-9) {
        money += payoutOf(route, t.routeId, level);
        t.routeId = null;
        t.progress = 0;
      }
    }
  }
  return money;
}

/* Generator 101+: deterministik dari nomor level, target dari referenceMoney. */
function endlessLevel(levelNum) {
  const k = Math.max(1, levelNum - MAX_PREDEFINED);
  const dayLimit = Math.min(20, 13 + Math.floor(k / 8));
  const costMul = round2(clamp(1.4 + 0.5 * Math.sin(k / 3) + Math.min(1.2, k * 0.012), 0.8, 3));
  const incomeMul = round2(1 + 0.1 * Math.sin(k / 2));
  const startMoney = 4500 + Math.min(8000, k * 60);
  const truckCount = Math.min(6, 3 + Math.floor(k / 15));
  const truckLevel = Math.min(6, 3 + Math.floor(k / 10));
  const startTrucks = Array.from({ length: truckCount }, (_, i) => Math.max(1, truckLevel - (i % 2)));
  const routeMul = ROUTES.map((_, i) => round2(0.9 + levelHash(levelNum, i) * 0.4));
  const def = normalizeLevel({
    id: levelNum,
    name: "Endless " + k,
    startMoney,
    dayLimit,
    startTrucks,
    modifiers: { incomeMul, costMul, routeMul },
    note: "Mode endless: target dihitung dari simulasi ekonomi referensi.",
    endless: true,
  }, levelNum);
  def.targetMoney = Math.max(round50(def.startMoney + 500), round50(referenceMoney(def) * Math.min(0.72, 0.66 + k * 0.0005)));
  return def;
}

function getLevelDef(levelNum) {
  const n = clamp(Math.floor(Number(levelNum) || 1), 1, ENDLESS_CAP);
  if (n <= MAX_PREDEFINED) return normalizeLevel(LEVELS[n - 1], n);
  return endlessLevel(n);
}

/* ---------------- progress campaign ---------------- */
function resetLegacyProgress() {
  try {
    if (typeof localStorage === "undefined") return;
    for (const k of LEGACY_KEYS) localStorage.removeItem(k);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k) continue;
      const lk = k.toLowerCase();
      if ((lk.includes("truckingtycoon") || lk.includes("truck-empire") || lk.includes("truckempire")) && k !== CAMPAIGN_KEY) {
        localStorage.removeItem(k);
      }
    }
  } catch (_) { /* storage bisa diblokir */ }
}

function loadCampaign() {
  const empty = { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, bestMoney: 0 };
  try {
    if (typeof localStorage === "undefined") return empty;
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) {
      // Progress lama (pra-campaign) dibuang supaya tidak bocor ke 100 level baru.
      resetLegacyProgress();
      return empty;
    }
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) return empty;
    return {
      schema: CAMPAIGN_SCHEMA,
      unlocked: clamp(Math.floor(Number(data.unlocked) || 1), 1, ENDLESS_CAP),
      bestLevel: clamp(Math.floor(Number(data.bestLevel) || 0), 0, ENDLESS_CAP),
      bestMoney: Math.max(0, Math.floor(Number(data.bestMoney) || 0)),
    };
  } catch (_) {
    return empty;
  }
}

function saveCampaign(c) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: clamp(Math.floor(c.unlocked) || 1, 1, ENDLESS_CAP),
      bestLevel: clamp(Math.floor(c.bestLevel) || 0, 0, ENDLESS_CAP),
      bestMoney: Math.max(0, Math.floor(c.bestMoney) || 0),
    }));
  } catch (_) { /* storage bisa diblokir */ }
}

export { LEVELS, CAMPAIGN_KEY, CAMPAIGN_SCHEMA, MAX_PREDEFINED, getLevelDef, referenceMoney };

const INITIAL_STATE = {
  money: 1000,
  day: 1,
  message: "",
  messageTimer: 0,
  trucks: [
    { id: 1, name: "Truk #1", level: 1, status: "idle", routeId: null, progress: 0 }
  ]
};

const freshInitialState = () => JSON.parse(JSON.stringify(INITIAL_STATE));
const moneyText = (value) => "$" + String(Math.max(0, Math.round(Number(value) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;

  /* campaign runtime */
  let level = null;
  let levelNum = 1;
  let campaign = null;
  let levelOver = null;   // null | "win" | "lose"
  let cheated = false;
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;

  const ui = createGameShell(root, {
    prefix: "trucking-tycoon",
    category,
    board: { type: "canvas", width: 960, height: 540 },
    hud: {
      values: { day: "1", score: "$0", best: "$0", target: "-" },
    },
    info: [
      { raw: '<span class="gui-chip">LV <b data-hud="level">1</b></span>' },
      { raw: '<span class="gui-chip">ARMADA <b data-hud="fleet">1</b></span>' },
      { raw: '<span class="gui-chip">SISA <b data-hud="daysleft">0</b> HARI</span>' },
    ],
    controls: [
      { label: "Beli Truk ($500)", attrs: { "data-action": "buy-truck" } },
      { label: "Hari Berikutnya", attrs: { "data-action": "next-day" } },
    ],
    overlays: {
      over: {
        title: '<span data-over-title>Hasil</span>',
        tag: "Hasil",
        body: '<p data-over-sub></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" data-over-note></span>' +
          '<div class="gui-actions">' +
          '<button class="gui-btn" type="button" data-act="retry">Retry</button>' +
          '<button class="gui-btn gui-primary" type="button" data-act="next">Next Level</button>' +
          '</div></div>',
      },
      pause: {
        title: "Paused",
        primary: "Resume",
        primaryAction: "resume",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Tutup",
        closeAction: "close",
        cardActions: [
          { key: "act", value: "cheat-money", label: "+$1000", hint: "UANG" },
          { key: "act", value: "cheat-truck", label: "+1 Truk", hint: "ARMADA" },
        ],
        note: "Cheat menandai run tidak fair: kemenangan tidak membuka level.",
      },
      help: {
        title: "Cara Bermain",
        closeLabel: "Tutup",
        closeAction: "help-close",
        sections: [
          { title: "Tujuan", items: [
            "Kembangkan perusahaan truk dan capai target uang sebelum batas hari habis.",
            "Campaign berisi 100 level handcrafted; setelah level 100 masuk mode endless 101+.",
            "Target uang tiap level sudah divalidasi dengan simulasi ekonomi referensi (maks 75% hasil bot).",
          ] },
          { title: "Kontrol", items: [
            "Klik garis rute untuk menugaskan truk yang sedang menganggur (idle).",
            "Klik kotak truk di panel DEPOT untuk meng-upgrade levelnya (truk harus idle).",
            "Tombol 'Beli Truk' menambah armada; tombol 'Hari Berikutnya' memproses pengiriman.",
            "Keyboard: H help, C cheats, P pause, R restart.",
          ] },
          { title: "Rute dan Truk", items: [
            "Setiap rute punya bayaran dan durasi. Truk level tinggi menyelesaikan rute lebih cepat (level 2 = 1.25x, level 3 = 1.5x, dst).",
            "Beberapa rute butuh truk level 2+. Bayaran rute bisa berbeda tiap level (modifier pasar).",
            "Rute pendek cepat balik modal; rute panjang butuh truk lebih kuat agar tidak menggantung.",
          ] },
          { title: "Tips", items: [
            "Beli truk hanya jika sisa hari masih cukup untuk balik modal.",
            "Upgrade berguna saat rute tertentu memberi bayaran jauh lebih besar.",
            "Progress tersimpan otomatis saat menang tanpa cheat; kamu lanjut dari level terbuka tertinggi.",
          ] },
        ],
        note: "Tekan H untuk membuka lagi",
        primary: "Mengerti",
        primaryAction: "help-close",
      },
    },
  });

  const $ = (sel) => root.querySelector(sel);
  const canvas = $("canvas");
  const buyLabel = $('[data-action="buy-truck"] .gui-btn-label');
  const doc = root.ownerDocument || document;
  const ov = {
    over: $('[data-ov="over"]'),
    pause: $('[data-ov="pause"]'),
    cheats: $('[data-ov="cheats"]'),
    help: $('[data-ov="help"]'),
  };

  /* ---------------- state level ---------------- */
  function makeLevelState(def) {
    return {
      money: def.startMoney,
      day: 1,
      message: "Level " + def.id + ": " + def.name,
      messageTimer: 3,
      trucks: def.startTrucks.map((lvl, i) => ({
        id: i + 1,
        name: "Truk #" + (i + 1),
        level: lvl,
        status: "idle",
        routeId: null,
        progress: 0,
      })),
    };
  }

  function refreshHud() {
    if (!ui || typeof ui.setChip !== "function") return;
    const money = state ? state.money : 0;
    ui.setChip("day", online ? String(state ? state.day : 1) : level ? (state ? state.day : 1) + "/" + level.dayLimit : "1");
    ui.setChip("score", moneyText(money));
    ui.setChip("best", moneyText(campaign ? campaign.bestMoney : 0));
    ui.setChip("target", level ? moneyText(level.targetMoney) : "-");
    ui.setChip("level", online ? "Online" : levelNum <= MAX_PREDEFINED ? levelNum + "/" + MAX_PREDEFINED : levelNum + "+");
    ui.setChip("fleet", String(state && state.trucks ? state.trucks.length : 0));
    ui.setChip("daysleft", level && state ? Math.max(0, level.dayLimit - state.day) : "-");
    if (buyLabel) buyLabel.textContent = "Beli Truk (" + moneyText(truckPrice(level)) + ")";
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
    const retry = $('[data-act="retry"]');
    if (!title || !level || !state) return;
    if (levelOver === "win") {
      const endless = levelNum > MAX_PREDEFINED;
      title.textContent = endless ? "Endless " + (levelNum - MAX_PREDEFINED) + " Clear!" : "Level " + levelNum + " Clear!";
      sub.textContent = level.name + " - " + moneyText(state.money) + " dari target " + moneyText(level.targetMoney);
      if (cheated) {
        note.textContent = "Cheat dipakai: progres tidak disimpan.";
        if (next) next.hidden = true;
      } else {
        note.textContent = levelNum === MAX_PREDEFINED ? "Mode endless 101+ terbuka!" : "Lanjut ke level berikutnya?";
        if (next) next.hidden = false;
      }
    } else {
      title.textContent = "Target belum tercapai";
      sub.textContent = level.name + " - " + moneyText(state.money) + " dari target " + moneyText(level.targetMoney) + " (hari habis)";
      note.textContent = "Ulangi level ini?";
      if (next) next.hidden = true;
    }
    if (retry) retry.hidden = false;
  }

  function unlockProgress() {
    if (!campaign || cheated) return;
    if (levelNum >= campaign.unlocked && levelNum < ENDLESS_CAP) campaign.unlocked = levelNum + 1;
    campaign.bestLevel = Math.max(campaign.bestLevel, levelNum);
    campaign.bestMoney = Math.max(campaign.bestMoney, Math.round(state.money));
    saveCampaign(campaign);
    try {
      if (META.bestKey && typeof localStorage !== "undefined") {
        const prev = Number(localStorage.getItem(META.bestKey) || 0) || 0;
        if (campaign.bestMoney > prev) localStorage.setItem(META.bestKey, String(campaign.bestMoney));
      }
    } catch (_) { /* storage bisa diblokir */ }
  }

  function checkEnd() {
    if (online || !level || levelOver || !state) return;
    if (state.money >= level.targetMoney) {
      levelOver = "win";
      unlockProgress();
    } else if (state.day >= level.dayLimit) {
      levelOver = "lose";
    } else {
      return;
    }
    helpOpen = false;
    cheatsOpen = false;
    paused = false;
    showResult();
    renderOverlays();
  }

  function startLevel(n) {
    levelNum = clamp(Math.floor(Number(n) || 1), 1, ENDLESS_CAP);
    level = getLevelDef(levelNum);
    state = makeLevelState(level);
    levelOver = null;
    cheated = false;
    paused = false;
    helpOpen = false;
    cheatsOpen = false;
    renderOverlays();
    publish();
  }

  function pointToLineDistance(px, py, x1, y1, x2, y2) {
    const A = px - x1;
    const B = py - y1;
    const C = x2 - x1;
    const D = y2 - y1;
    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;
    if (lenSq !== 0) param = dot / lenSq;
    let xx, yy;
    if (param < 0) { xx = x1; yy = y1; }
    else if (param > 1) { xx = x2; yy = y2; }
    else { xx = x1 + param * C; yy = y1 + param * D; }
    const dx = px - xx;
    const dy = py - yy;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /* Panel depot di kanan atas: muat sampai 20 truk tanpa menutupi rute. */
  const DEPOT = { x: 686, y: 104, cols: 5, dx: 50, dy: 44 };
  function truckSlot(index) {
    const col = index % DEPOT.cols;
    const row = Math.floor(index / DEPOT.cols);
    return { x: DEPOT.x + col * DEPOT.dx, y: DEPOT.y + row * DEPOT.dy };
  }

  function render() {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const width = canvas.width;
    const height = canvas.height;

    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, width, height);

    /* rute */
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ROUTES.forEach((route, index) => {
      const start = CITIES[route.from];
      const end = CITIES[route.to];
      const activeTruck = state && state.trucks ? state.trucks.find((t) => t.routeId === route.id) : null;
      ctx.strokeStyle = activeTruck ? "#22c55e" : "#475569";
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();

      ctx.fillStyle = activeTruck ? "#86efac" : "#94a3b8";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(route.name + " " + moneyText(payoutOf(route, index, level)), (start.x + end.x) / 2, (start.y + end.y) / 2 - 12);
      if (route.requiredLevel > 1) {
        ctx.fillStyle = "#fbbf24";
        ctx.font = "10px sans-serif";
        ctx.fillText("min Lv" + route.requiredLevel, (start.x + end.x) / 2, (start.y + end.y) / 2 + 4);
      }
      ctx.textAlign = "left";
    });

    /* kota */
    Object.values(CITIES).forEach((city) => {
      ctx.fillStyle = "#3b82f6";
      ctx.beginPath();
      ctx.arc(city.x, city.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(city.name, city.x + 14, city.y + 5);
    });

    if (!state || !state.trucks) return;

    /* truk yang sedang mengirim */
    state.trucks.forEach((truck) => {
      if (truck.status !== "delivering" || !truck.routeId) return;
      const route = ROUTES.find((r) => r.id === truck.routeId);
      if (!route) return;
      const start = CITIES[route.from];
      const end = CITIES[route.to];
      const progress = Math.min(100, truck.progress) / 100;
      const x = start.x + (end.x - start.x) * progress;
      const y = start.y + (end.y - start.y) * progress;
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(x - 12, y - 12, 24, 24);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("T" + truck.id, x, y + 4);
      ctx.textAlign = "left";
    });

    /* panel depot + truk idle */
    const rows = Math.max(1, Math.ceil(state.trucks.length / DEPOT.cols));
    ctx.fillStyle = "rgba(15,23,42,0.55)";
    ctx.fillRect(DEPOT.x - 12, DEPOT.y - 26, DEPOT.cols * DEPOT.dx + 16, rows * DEPOT.dy + 20);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 10px sans-serif";
    ctx.fillText("DEPOT - klik truk untuk upgrade", DEPOT.x - 8, DEPOT.y - 12);
    state.trucks.forEach((truck, index) => {
      if (truck.status !== "idle") return;
      const slot = truckSlot(index);
      ctx.fillStyle = "#64748b";
      ctx.fillRect(slot.x, slot.y, 30, 26);
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 2;
      ctx.strokeRect(slot.x, slot.y, 30, 26);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("T" + truck.id, slot.x + 15, slot.y + 11);
      ctx.fillStyle = "#fbbf24";
      ctx.font = "9px sans-serif";
      ctx.fillText("Lv" + truck.level, slot.x + 15, slot.y + 22);
      ctx.textAlign = "left";
    });

    /* progress target */
    if (level) {
      const pct = clamp(state.money / Math.max(1, level.targetMoney), 0, 1);
      const barX = 20, barY = height - 34, barW = width - 40, barH = 16;
      ctx.fillStyle = "rgba(15,23,42,0.88)";
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(barX, barY, barW * pct, barH);
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1;
      ctx.strokeRect(barX + 0.5, barY + 0.5, barW - 1, barH - 1);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("TARGET " + moneyText(level.targetMoney) + " - " + Math.round(pct * 100) + "%", width / 2, barY + 12);
      ctx.textAlign = "left";
    }

    /* pesan */
    if (state.message) {
      ctx.fillStyle = "rgba(15,23,42,0.92)";
      ctx.fillRect(width / 2 - 230, height - 76, 460, 34);
      ctx.strokeStyle = "#f59e0b";
      ctx.strokeRect(width / 2 - 229.5, height - 75.5, 459, 33);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(state.message, width / 2, height - 54);
      ctx.textAlign = "left";
    }
  }

  function publish() {
    render();
    refreshHud();
    if (online && room.isHost && state) {
      room.publishState(state).catch(console.warn);
    }
  }

  function applyAction(action, actor) {
    if (!state || !action) return;
    if (levelOver) return;
    if (action.type === "buy-truck") {
      const cost = truckPrice(level);
      if (state.money >= cost) {
        state.money -= cost;
        const newId = state.trucks.length > 0 ? Math.max(...state.trucks.map((t) => t.id)) + 1 : 1;
        state.trucks.push({
          id: newId,
          name: "Truk #" + newId,
          level: 1,
          status: "idle",
          routeId: null,
          progress: 0,
        });
        state.message = "Truk baru berhasil dibeli!";
        state.messageTimer = 2;
      } else {
        state.message = "Uang tidak cukup untuk membeli truk!";
        state.messageTimer = 2;
      }
    } else if (action.type === "next-day") {
      state.day += 1;
      state.messageTimer = Math.max(0, state.messageTimer - 1);
      if (state.messageTimer <= 0) state.message = "";

      state.trucks.forEach((truck) => {
        if (truck.status !== "delivering" || !truck.routeId) return;
        const routeIndex = ROUTES.findIndex((r) => r.id === truck.routeId);
        const route = ROUTES[routeIndex];
        if (!route) return;
        // Truk level tinggi bergerak lebih cepat.
        truck.progress += deliveryStep(route, truck.level);
        if (truck.progress >= 100 - 1e-9) {
          const pay = payoutOf(route, routeIndex, level);
          truck.status = "idle";
          state.money += pay;
          truck.routeId = null;
          truck.progress = 0;
          state.message = "Truk #" + truck.id + " selesai mengirim! +" + moneyText(pay);
          state.messageTimer = 2;
        }
      });
    } else if (action.type === "assign") {
      const route = ROUTES.find((r) => r.id === action.routeId);
      if (!route) return;
      const idleTruck = state.trucks.find((t) => t.status === "idle" && t.level >= route.requiredLevel);
      if (idleTruck) {
        idleTruck.status = "delivering";
        idleTruck.routeId = action.routeId;
        idleTruck.progress = 0;
        state.message = "Truk #" + idleTruck.id + " ditugaskan ke " + route.name;
        state.messageTimer = 2;
      } else {
        state.message = "Tidak ada truk idle yang memenuhi syarat level!";
        state.messageTimer = 2;
      }
    } else if (action.type === "upgrade") {
      const truck = state.trucks.find((t) => t.id === action.truckId);
      if (truck && truck.status === "idle") {
        const cost = upgradePrice(truck.level, level);
        if (state.money >= cost) {
          state.money -= cost;
          truck.level += 1;
          state.message = "Truk #" + truck.id + " ditingkatkan ke Level " + truck.level + "!";
          state.messageTimer = 2;
        } else {
          state.message = "Uang tidak cukup untuk upgrade!";
          state.messageTimer = 2;
        }
      }
    }
    checkEnd();
    publish();
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) cheatsOpen = false;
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
    if (t.closest("[data-cheats]")) {
      if (!online) { cheatsOpen = !cheatsOpen; helpOpen = false; renderOverlays(); }
      return;
    }
    if (t.closest("[data-close]")) { cheatsOpen = false; renderOverlays(); return; }
    if (t.closest("[data-pause]")) { togglePause(); return; }
    if (t.closest("[data-resume]")) { togglePause(false); return; }
    if (t.closest("[data-restart]")) { if (!online) startLevel(levelNum); return; }

    const act = t.closest("[data-act]");
    if (act) {
      const a = act.dataset.act;
      if (a === "next") startLevel(levelNum + 1);
      else if (a === "retry") startLevel(levelNum);
      else if (a === "cheat-money" && !online && state) {
        cheated = true;
        state.money += 1000;
        state.message = "Cheat: +$1000 (progres tidak disimpan)";
        state.messageTimer = 2;
        checkEnd();
        publish();
      } else if (a === "cheat-truck" && !online && state) {
        cheated = true;
        const newId = state.trucks.length > 0 ? Math.max(...state.trucks.map((t) => t.id)) + 1 : 1;
        state.trucks.push({ id: newId, name: "Truk #" + newId, level: 1, status: "idle", routeId: null, progress: 0 });
        state.message = "Cheat: +1 truk (progres tidak disimpan)";
        state.messageTimer = 2;
        publish();
      }
      return;
    }

    if (helpOpen || cheatsOpen || paused || levelOver) return;
    if (t.closest('[data-action="buy-truck"]')) { submitAction({ type: "buy-truck" }); return; }
    if (t.closest('[data-action="next-day"]')) { submitAction({ type: "next-day" }); return; }

    const canvasEl = root.querySelector("canvas");
    if (canvasEl && t === canvasEl && state) {
      const rect = canvasEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const scaleX = canvasEl.width / rect.width;
      const scaleY = canvasEl.height / rect.height;
      const x = (event.clientX - rect.left) * scaleX;
      const y = (event.clientY - rect.top) * scaleY;

      // Klik kotak truk idle di depot = upgrade.
      for (let i = 0; i < state.trucks.length; i++) {
        const truck = state.trucks[i];
        if (truck.status !== "idle") continue;
        const slot = truckSlot(i);
        if (x >= slot.x && x <= slot.x + 30 && y >= slot.y && y <= slot.y + 26) {
          submitAction({ type: "upgrade", truckId: truck.id });
          return;
        }
      }

      // Klik garis rute = penugasan truk idle.
      for (const route of ROUTES) {
        const start = CITIES[route.from];
        const end = CITIES[route.to];
        const dist = pointToLineDistance(x, y, start.x, start.y, end.x, end.y);
        if (dist < 20) {
          submitAction({ type: "assign", routeId: route.id });
          return;
        }
      }
    }
  }

  function handleKey(event) {
    if (event.defaultPrevented) return;
    const code = event.code || event.key;
    if (code === "KeyH") { toggleHelp(); event.preventDefault(); }
    else if (code === "KeyC" && !online) { cheatsOpen = !cheatsOpen; helpOpen = false; renderOverlays(); event.preventDefault(); }
    else if (code === "KeyP" && !online) { togglePause(); event.preventDefault(); }
    else if (code === "KeyR" && !online) { startLevel(levelNum); event.preventDefault(); }
    else if (code === "Escape") {
      if (helpOpen) toggleHelp(false);
      else if (cheatsOpen) { cheatsOpen = false; renderOverlays(); }
      else if (paused) togglePause(false);
    }
  }

  root.addEventListener("click", handleClick);
  doc.addEventListener("keydown", handleKey);

  if (online) {
    room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
    if (room.isHost) {
      state = freshInitialState();
      publish();
      room.onAction((action) => applyAction(action, 1));
    } else {
      room.onState((nextState) => { state = nextState; render(); refreshHud(); });
    }
    // Mode online tetap seperti semula: tanpa campaign, target, atau batas hari.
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
      doc.removeEventListener("keydown", handleKey);
      removeGameStyle(META.id);
    }
  };
}

