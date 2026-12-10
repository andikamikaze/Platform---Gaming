/*
 * Campaign data for truck-empire-tycoon. Levels 1-100 are the handcrafted
 * LEVELS table ported verbatim from Gaming/truck-empire-tycoon.js; 101+ reuses
 * the legacy deterministic endless generator (hash based, never Math.random).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  ENDLESS_CAP,
  MAX_PREDEFINED,
  ROUTES,
  clamp,
  levelHash,
  normalizeLevel,
  referenceMoney,
  round2,
  round50,
  type RawTruckEmpireLevel,
  type TruckEmpireLevel,
} from "./logic";

export const CAMPAIGN_LEVELS = MAX_PREDEFINED;

/* Ported verbatim from Gaming/truck-empire-tycoon.js (LEVELS). */
const LEGACY_LEVELS: readonly RawTruckEmpireLevel[] = [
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

const STATIC_LEVELS: readonly TruckEmpireLevel[] = LEGACY_LEVELS.map((row, index) =>
  normalizeLevel(row, index + 1),
);

/* ---------------------- endless generator (101+) ------------------------- */

/**
 * Legacy endlessLevel: deterministic from the level number. The market
 * modifiers wobble with sine waves and the deterministic level hash, then the
 * money target is derived from the reference fleet simulation.
 */
export function generateEndlessLevel(levelNum: number): TruckEmpireLevel {
  const n = clamp(Math.floor(Number(levelNum) || 1), 1, ENDLESS_CAP);
  const k = Math.max(1, n - MAX_PREDEFINED);
  const dayLimit = Math.min(20, 13 + Math.floor(k / 8));
  const costMul = round2(clamp(1.4 + 0.5 * Math.sin(k / 3) + Math.min(1.2, k * 0.012), 0.8, 3));
  const incomeMul = round2(1 + 0.1 * Math.sin(k / 2));
  const startMoney = 4500 + Math.min(8000, k * 60);
  const truckCount = Math.min(6, 3 + Math.floor(k / 15));
  const truckLevel = Math.min(6, 3 + Math.floor(k / 10));
  const startTrucks = Array.from({ length: truckCount }, (_, index) =>
    Math.max(1, truckLevel - (index % 2)),
  );
  const routeMul = ROUTES.map((_, index) => round2(0.9 + levelHash(n, index) * 0.4));
  const level = normalizeLevel(
    {
      id: n,
      name: `Endless ${k}`,
      startMoney,
      dayLimit,
      startTrucks,
      modifiers: { incomeMul, costMul, routeMul },
      note: "Mode endless: target dihitung dari simulasi ekonomi referensi.",
      endless: true,
    },
    n,
  );
  level.targetMoney = Math.max(
    round50(level.startMoney + 500),
    round50(referenceMoney(level) * Math.min(0.72, 0.66 + k * 0.0005)),
  );
  return level;
}

/** Legacy getLevelDef: static 1-100, generated 101+, clamped to 1..9999. */
export function getLevelDef(levelNum: number): TruckEmpireLevel {
  const n = clamp(Math.floor(Number(levelNum) || 1), 1, ENDLESS_CAP);
  if (n <= MAX_PREDEFINED) {
    const def = STATIC_LEVELS[n - 1];
    if (def) return def;
  }
  return generateEndlessLevel(n);
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export const truckEmpireTycoonCampaign: LevelCampaign<TruckEmpireLevel> = {
  gameId: "truck-empire-tycoon",
  levels: staticLevels("truck-empire-tycoon", STATIC_LEVELS, {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    return {
      id: `truck-empire-tycoon-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): TruckEmpireLevel {
  return getLevel(
    truckEmpireTycoonCampaign,
    clamp(Math.floor(Number(index) || 1), 1, ENDLESS_CAP),
  ).data;
}
