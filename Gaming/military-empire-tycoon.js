/*
 * Military Empire - strategy/tycoon campaign game.
 * 100 handcrafted levels are stored in this file; level 101+ is an endless
 * deterministic generator. Progress lives in militaryEmpireCampaignV1.
 * Mode room/online tetap memakai alur host-authoritative lama; campaign hanya solo.
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "military-empire-tycoon",
  name: "Military Empire",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Bangun dan kelola pangkalan militer Anda. Campaign 100 level handcrafted lalu endless 101+: capai target uang sebelum waktu habis dan sebelum rival menyalip.",
  bg: ["#2d3748", "#4a5568"],
  bestKey: "militaryEmpireBest",
};

/* ============================================================
 * Campaign constants + pure economy rules
 * ============================================================ */

const MAX_PREDEFINED = 100;
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "militaryEmpireCampaignV1";
/* Key lama dari versi sandbox/prototype: dibersihkan agar progres acak lama
   tidak bocor ke campaign predefined. */
const LEGACY_PROGRESS_KEYS = ["militaryEmpireBest", "militaryEmpireProgress", "militaryEmpireSave", "militaryEmpireCampaign"];

const COSTS = {
  mine: { money: 500, steel: 0, fuel: 0 },
  refinery: { money: 500, steel: 50, fuel: 0 },
  barracks: { money: 1000, steel: 100, fuel: 0 },
  trainingCamp: { money: 2000, steel: 200, fuel: 100 },
  hq: { money: 5000, steel: 500, fuel: 500 },
};

const BASE_BUILDINGS = { hq: 1, mine: 0, refinery: 0, barracks: 0, trainingCamp: 0 };

/* 100 handcrafted levels. Shape (Strategy scenario, adapted to this tycoon):
 * { id, name, startCapital, targetMoney, timeLimitSec,
 *   ai: { skill, aggression }, objective, modifiers, note }
 * - startCapital        : modal awal uang/baja/BBM/personel.
 * - targetMoney         : target uang di tangan (bukan net worth).
 * - ai.skill/aggression : kecepatan dan kelengkungan laju rival AI.
 * - modifiers.incomeMul : pengali semua produksi per detik.
 * - modifiers.costMul   : pengali harga bangunan.
 * - modifiers.taxMul    : pengali bonus "Kumpulkan Pajak".
 * Semua targetMoney divalidasi dengan reference bot (simulateReference) di
 * file ini: target <= ~68% hasil bot, dan bot mencapai target sebelum rival
 * serta sebelum waktu habis.
 */
const LEVELS = [
  { id:  1, name:"Pangkalan Pertama", startCapital:{ money:900, steel:0, fuel:0, manpower:10 }, targetMoney:2670, timeLimitSec:60, ai:{ skill:0.05, aggression:0.2 }, objective:"money", modifiers:{ incomeMul:1.9, costMul:0.7, taxMul:0.55 }, note:"Tutorial: bangun tambang lalu kumpulkan pajak. Target rendah, waktu longgar." },
  { id:  2, name:"Tambang Perdana", startCapital:{ money:937, steel:6, fuel:4, manpower:10 }, targetMoney:2750, timeLimitSec:61, ai:{ skill:0.06, aggression:0.21 }, objective:"money", modifiers:{ incomeMul:1.94, costMul:0.69, taxMul:0.55 }, note:"Tutorial: tambang menghasilkan baja; baja dipakai untuk kilang dan barak." },
  { id:  3, name:"Kilang Kecil", startCapital:{ money:975, steel:11, fuel:8, manpower:10 }, targetMoney:2840, timeLimitSec:64, ai:{ skill:0.07, aggression:0.21 }, objective:"money", modifiers:{ incomeMul:1.98, costMul:0.72, taxMul:0.53 }, note:"Tutorial: kilang menghasilkan BBM untuk latihan pasukan dan markas." },
  { id:  4, name:"Barak Pertama", startCapital:{ money:1012, steel:17, fuel:12, manpower:10 }, targetMoney:2850, timeLimitSec:63, ai:{ skill:0.08, aggression:0.22 }, objective:"money", modifiers:{ incomeMul:1.95, costMul:0.73, taxMul:0.54 }, note:"Tutorial: barak menambah personel; personel menaikkan skor." },
  { id:  5, name:"Latihan Pasukan", startCapital:{ money:1049, steel:23, fuel:15, manpower:10 }, targetMoney:2950, timeLimitSec:65, ai:{ skill:0.08, aggression:0.22 }, objective:"money", modifiers:{ incomeMul:2.02, costMul:0.7, taxMul:0.53 }, note:"Tutorial: kamp latihan menambah pemasukan uang pasif." },
  { id:  6, name:"Markas Lapangan", startCapital:{ money:1087, steel:28, fuel:19, manpower:11 }, targetMoney:3080, timeLimitSec:66, ai:{ skill:0.09, aggression:0.23 }, objective:"money", modifiers:{ incomeMul:2.01, costMul:0.75, taxMul:0.55 }, note:"Tutorial: markas menaikkan multiplier semua produksi dan pajak." },
  { id:  7, name:"Pajak Perdana", startCapital:{ money:1124, steel:34, fuel:23, manpower:11 }, targetMoney:3140, timeLimitSec:69, ai:{ skill:0.1, aggression:0.24 }, objective:"money", modifiers:{ incomeMul:2.08, costMul:0.7, taxMul:0.52 }, note:"Tutorial: tombol pajak memberi uang instan; klik rutin." },
  { id:  8, name:"Dua Tambang", startCapital:{ money:1162, steel:40, fuel:27, manpower:11 }, targetMoney:3150, timeLimitSec:68, ai:{ skill:0.11, aggression:0.24 }, objective:"money", modifiers:{ incomeMul:2.03, costMul:0.77, taxMul:0.53 }, note:"Tutorial: dua tambang mempercepat baja untuk ekspansi." },
  { id:  9, name:"Ekspansi Cepat", startCapital:{ money:1199, steel:45, fuel:31, manpower:11 }, targetMoney:3320, timeLimitSec:72, ai:{ skill:0.12, aggression:0.25 }, objective:"money", modifiers:{ incomeMul:2.1, costMul:0.73, taxMul:0.52 }, note:"Tutorial: kombinasikan produksi dan pajak untuk mengejar target." },
  { id: 10, name:"Evaluasi Rekrut", startCapital:{ money:1236, steel:51, fuel:35, manpower:11 }, targetMoney:3370, timeLimitSec:74, ai:{ skill:0.13, aggression:0.25 }, objective:"money", modifiers:{ incomeMul:2.16, costMul:0.75, taxMul:0.5 }, note:"Ujian chapter pertama: semua mekanik dasar dipakai." },
  { id: 11, name:"Garnisun Timur", startCapital:{ money:1274, steel:57, fuel:38, manpower:11 }, targetMoney:3470, timeLimitSec:74, ai:{ skill:0.14, aggression:0.26 }, objective:"money", modifiers:{ incomeMul:2.12, costMul:0.74, taxMul:0.52 }, note:"Garnisun kecil: anggaran stabil; seimbangkan tambang, kilang, dan kamp latihan." },
  { id: 12, name:"Tambang Baru", startCapital:{ money:1311, steel:62, fuel:42, manpower:11 }, targetMoney:3550, timeLimitSec:75, ai:{ skill:0.14, aggression:0.27 }, objective:"money", modifiers:{ incomeMul:2.16, costMul:0.73, taxMul:0.52 }, note:"Garnisun kecil: produksi sedikit naik; bangun lebih awal untuk mengejar target." },
  { id: 13, name:"Kilang Kedua", startCapital:{ money:1348, steel:68, fuel:46, manpower:11 }, targetMoney:3600, timeLimitSec:77, ai:{ skill:0.15, aggression:0.27 }, objective:"money", modifiers:{ incomeMul:2.21, costMul:0.76, taxMul:0.5 }, note:"Garnisun kecil: biaya bangunan naik; jaga kas sebelum ekspansi." },
  { id: 14, name:"Barak Tambahan", startCapital:{ money:1386, steel:74, fuel:50, manpower:11 }, targetMoney:3660, timeLimitSec:77, ai:{ skill:0.16, aggression:0.28 }, objective:"money", modifiers:{ incomeMul:2.17, costMul:0.77, taxMul:0.51 }, note:"Garnisun kecil: waktu sedikit ketat; dahulukan pemasukan cepat." },
  { id: 15, name:"Latihan Intensif", startCapital:{ money:1423, steel:79, fuel:54, manpower:11 }, targetMoney:3750, timeLimitSec:79, ai:{ skill:0.17, aggression:0.28 }, objective:"money", modifiers:{ incomeMul:2.24, costMul:0.74, taxMul:0.5 }, note:"Garnisun kecil: markas lebih efisien; multiplier produksi terasa." },
  { id: 16, name:"Markas Diperluas", startCapital:{ money:1461, steel:85, fuel:58, manpower:12 }, targetMoney:3900, timeLimitSec:80, ai:{ skill:0.18, aggression:0.29 }, objective:"money", modifiers:{ incomeMul:2.23, costMul:0.79, taxMul:0.52 }, note:"Garnisun kecil: pajak turun; andalkan produksi pasif." },
  { id: 17, name:"Pajak Naik", startCapital:{ money:1498, steel:91, fuel:61, manpower:12 }, targetMoney:4860, timeLimitSec:83, ai:{ skill:0.19, aggression:0.3 }, objective:"money", modifiers:{ incomeMul:2.31, costMul:0.74, taxMul:0.49 }, note:"Garnisun kecil: bonus produksi besar; manfaatkan untuk kamp latihan." },
  { id: 18, name:"Kilang Mandiri", startCapital:{ money:1535, steel:96, fuel:65, manpower:12 }, targetMoney:3930, timeLimitSec:81, ai:{ skill:0.2, aggression:0.3 }, objective:"money", modifiers:{ incomeMul:2.25, costMul:0.81, taxMul:0.5 }, note:"Garnisun kecil: biaya mahal dan waktu pendek; belanja dengan hati-hati." },
  { id: 19, name:"Produksi Stabil", startCapital:{ money:1573, steel:102, fuel:69, manpower:12 }, targetMoney:5100, timeLimitSec:86, ai:{ skill:0.2, aggression:0.31 }, objective:"money", modifiers:{ incomeMul:2.32, costMul:0.77, taxMul:0.49 }, note:"Garnisun kecil: pajak stabil; klik pajak rutin sambil membangun." },
  { id: 20, name:"Ujian Garnisun", startCapital:{ money:1610, steel:107, fuel:73, manpower:12 }, targetMoney:5390, timeLimitSec:88, ai:{ skill:0.21, aggression:0.32 }, objective:"money", modifiers:{ incomeMul:2.38, costMul:0.79, taxMul:0.47 }, note:"Milestone 20 - Garnisun kecil: ujian chapter: target tinggi, waktu lebih longgar." },
  { id: 21, name:"Batalyon Mekanis", startCapital:{ money:1647, steel:113, fuel:77, manpower:12 }, targetMoney:5490, timeLimitSec:87, ai:{ skill:0.22, aggression:0.32 }, objective:"money", modifiers:{ incomeMul:2.34, costMul:0.78, taxMul:0.49 }, note:"Batalyon mekanis: anggaran stabil; seimbangkan tambang, kilang, dan kamp latihan." },
  { id: 22, name:"Tambang Dalam", startCapital:{ money:1685, steel:119, fuel:81, manpower:12 }, targetMoney:6360, timeLimitSec:89, ai:{ skill:0.23, aggression:0.33 }, objective:"money", modifiers:{ incomeMul:2.39, costMul:0.77, taxMul:0.49 }, note:"Batalyon mekanis: produksi sedikit naik; bangun lebih awal untuk mengejar target." },
  { id: 23, name:"Kilang Utama", startCapital:{ money:1722, steel:124, fuel:84, manpower:12 }, targetMoney:6670, timeLimitSec:91, ai:{ skill:0.24, aggression:0.33 }, objective:"money", modifiers:{ incomeMul:2.43, costMul:0.79, taxMul:0.48 }, note:"Batalyon mekanis: biaya bangunan naik; jaga kas sebelum ekspansi." },
  { id: 24, name:"Barak Besar", startCapital:{ money:1760, steel:130, fuel:88, manpower:12 }, targetMoney:6220, timeLimitSec:91, ai:{ skill:0.25, aggression:0.34 }, objective:"money", modifiers:{ incomeMul:2.39, costMul:0.81, taxMul:0.48 }, note:"Batalyon mekanis: waktu sedikit ketat; dahulukan pemasukan cepat." },
  { id: 25, name:"Latihan Kilat", startCapital:{ money:1797, steel:136, fuel:92, manpower:12 }, targetMoney:7550, timeLimitSec:93, ai:{ skill:0.26, aggression:0.35 }, objective:"money", modifiers:{ incomeMul:2.46, costMul:0.78, taxMul:0.47 }, note:"Batalyon mekanis: markas lebih efisien; multiplier produksi terasa." },
  { id: 26, name:"Markas Baja", startCapital:{ money:1834, steel:141, fuel:96, manpower:13 }, targetMoney:6990, timeLimitSec:93, ai:{ skill:0.26, aggression:0.35 }, objective:"money", modifiers:{ incomeMul:2.46, costMul:0.83, taxMul:0.49 }, note:"Batalyon mekanis: pajak turun; andalkan produksi pasif." },
  { id: 27, name:"Pajak Ketat", startCapital:{ money:1872, steel:147, fuel:100, manpower:13 }, targetMoney:8900, timeLimitSec:97, ai:{ skill:0.27, aggression:0.36 }, objective:"money", modifiers:{ incomeMul:2.53, costMul:0.78, taxMul:0.46 }, note:"Batalyon mekanis: bonus produksi besar; manfaatkan untuk kamp latihan." },
  { id: 28, name:"Dua Kilang", startCapital:{ money:1909, steel:153, fuel:104, manpower:13 }, targetMoney:7290, timeLimitSec:95, ai:{ skill:0.28, aggression:0.36 }, objective:"money", modifiers:{ incomeMul:2.47, costMul:0.84, taxMul:0.47 }, note:"Batalyon mekanis: biaya mahal dan waktu pendek; belanja dengan hati-hati." },
  { id: 29, name:"Ekspansi Batalyon", startCapital:{ money:1946, steel:158, fuel:107, manpower:13 }, targetMoney:9140, timeLimitSec:99, ai:{ skill:0.29, aggression:0.37 }, objective:"money", modifiers:{ incomeMul:2.55, costMul:0.81, taxMul:0.46 }, note:"Batalyon mekanis: pajak stabil; klik pajak rutin sambil membangun." },
  { id: 30, name:"Ujian Batalyon", startCapital:{ money:1984, steel:164, fuel:111, manpower:13 }, targetMoney:9680, timeLimitSec:102, ai:{ skill:0.3, aggression:0.38 }, objective:"money", modifiers:{ incomeMul:2.6, costMul:0.83, taxMul:0.45 }, note:"Milestone 30 - Batalyon mekanis: ujian chapter: target tinggi, waktu lebih longgar." },
  { id: 31, name:"Divisi Lapis Baja", startCapital:{ money:2021, steel:170, fuel:115, manpower:13 }, targetMoney:9690, timeLimitSec:101, ai:{ skill:0.31, aggression:0.38 }, objective:"money", modifiers:{ incomeMul:2.57, costMul:0.82, taxMul:0.46 }, note:"Divisi lapis baja: anggaran stabil; seimbangkan tambang, kilang, dan kamp latihan." },
  { id: 32, name:"Tambang Emas Hitam", startCapital:{ money:2059, steel:175, fuel:119, manpower:13 }, targetMoney:10640, timeLimitSec:103, ai:{ skill:0.32, aggression:0.39 }, objective:"money", modifiers:{ incomeMul:2.61, costMul:0.81, taxMul:0.46 }, note:"Divisi lapis baja: produksi sedikit naik; bangun lebih awal untuk mengejar target." },
  { id: 33, name:"Kilang Raksasa", startCapital:{ money:2096, steel:181, fuel:123, manpower:13 }, targetMoney:11020, timeLimitSec:105, ai:{ skill:0.32, aggression:0.39 }, objective:"money", modifiers:{ incomeMul:2.65, costMul:0.83, taxMul:0.45 }, note:"Divisi lapis baja: biaya bangunan naik; jaga kas sebelum ekspansi." },
  { id: 34, name:"Barak Divisi", startCapital:{ money:2133, steel:187, fuel:127, manpower:13 }, targetMoney:10360, timeLimitSec:104, ai:{ skill:0.33, aggression:0.4 }, objective:"money", modifiers:{ incomeMul:2.61, costMul:0.85, taxMul:0.45 }, note:"Divisi lapis baja: waktu sedikit ketat; dahulukan pemasukan cepat." },
  { id: 35, name:"Latihan Tempur", startCapital:{ money:2171, steel:192, fuel:131, manpower:13 }, targetMoney:12050, timeLimitSec:107, ai:{ skill:0.34, aggression:0.41 }, objective:"money", modifiers:{ incomeMul:2.69, costMul:0.82, taxMul:0.44 }, note:"Divisi lapis baja: markas lebih efisien; multiplier produksi terasa." },
  { id: 36, name:"Markas Divisi", startCapital:{ money:2208, steel:198, fuel:134, manpower:14 }, targetMoney:11520, timeLimitSec:107, ai:{ skill:0.35, aggression:0.41 }, objective:"money", modifiers:{ incomeMul:2.68, costMul:0.86, taxMul:0.46 }, note:"Divisi lapis baja: pajak turun; andalkan produksi pasif." },
  { id: 37, name:"Pajak Menipis", startCapital:{ money:2245, steel:204, fuel:138, manpower:14 }, targetMoney:13350, timeLimitSec:110, ai:{ skill:0.36, aggression:0.42 }, objective:"money", modifiers:{ incomeMul:2.75, costMul:0.82, taxMul:0.43 }, note:"Divisi lapis baja: bonus produksi besar; manfaatkan untuk kamp latihan." },
  { id: 38, name:"Kilang Ganda", startCapital:{ money:2283, steel:209, fuel:142, manpower:14 }, targetMoney:11780, timeLimitSec:109, ai:{ skill:0.37, aggression:0.42 }, objective:"money", modifiers:{ incomeMul:2.69, costMul:0.88, taxMul:0.44 }, note:"Divisi lapis baja: biaya mahal dan waktu pendek; belanja dengan hati-hati." },
  { id: 39, name:"Produksi Masif", startCapital:{ money:2320, steel:215, fuel:146, manpower:14 }, targetMoney:13830, timeLimitSec:113, ai:{ skill:0.38, aggression:0.43 }, objective:"money", modifiers:{ incomeMul:2.77, costMul:0.85, taxMul:0.43 }, note:"Divisi lapis baja: pajak stabil; klik pajak rutin sambil membangun." },
  { id: 40, name:"Ujian Divisi", startCapital:{ money:2358, steel:221, fuel:150, manpower:14 }, targetMoney:14680, timeLimitSec:116, ai:{ skill:0.38, aggression:0.44 }, objective:"money", modifiers:{ incomeMul:2.83, costMul:0.87, taxMul:0.42 }, note:"Milestone 40 - Divisi lapis baja: ujian chapter: target tinggi, waktu lebih longgar." },
  { id: 41, name:"Korps Tempur", startCapital:{ money:2395, steel:226, fuel:154, manpower:14 }, targetMoney:14920, timeLimitSec:115, ai:{ skill:0.39, aggression:0.44 }, objective:"money", modifiers:{ incomeMul:2.79, costMul:0.85, taxMul:0.43 }, note:"Korps tempur: anggaran stabil; seimbangkan tambang, kilang, dan kamp latihan." },
  { id: 42, name:"Tambang Kolosal", startCapital:{ money:2432, steel:232, fuel:157, manpower:14 }, targetMoney:15910, timeLimitSec:116, ai:{ skill:0.4, aggression:0.45 }, objective:"money", modifiers:{ incomeMul:2.83, costMul:0.85, taxMul:0.43 }, note:"Korps tempur: produksi sedikit naik; bangun lebih awal untuk mengejar target." },
  { id: 43, name:"Kilang Strategis", startCapital:{ money:2470, steel:238, fuel:161, manpower:14 }, targetMoney:16600, timeLimitSec:119, ai:{ skill:0.41, aggression:0.45 }, objective:"money", modifiers:{ incomeMul:2.87, costMul:0.87, taxMul:0.42 }, note:"Korps tempur: biaya bangunan naik; jaga kas sebelum ekspansi." },
  { id: 44, name:"Barak Korps", startCapital:{ money:2507, steel:243, fuel:165, manpower:14 }, targetMoney:15500, timeLimitSec:118, ai:{ skill:0.42, aggression:0.46 }, objective:"money", modifiers:{ incomeMul:2.84, costMul:0.89, taxMul:0.42 }, note:"Korps tempur: waktu sedikit ketat; dahulukan pemasukan cepat." },
  { id: 45, name:"Latihan Elite", startCapital:{ money:2544, steel:249, fuel:169, manpower:14 }, targetMoney:18000, timeLimitSec:120, ai:{ skill:0.43, aggression:0.47 }, objective:"money", modifiers:{ incomeMul:2.91, costMul:0.85, taxMul:0.41 }, note:"Korps tempur: markas lebih efisien; multiplier produksi terasa." },
  { id: 46, name:"Markas Korps", startCapital:{ money:2582, steel:255, fuel:173, manpower:15 }, targetMoney:17300, timeLimitSec:121, ai:{ skill:0.44, aggression:0.47 }, objective:"money", modifiers:{ incomeMul:2.9, costMul:0.9, taxMul:0.43 }, note:"Korps tempur: pajak turun; andalkan produksi pasif." },
  { id: 47, name:"Pajak Minimal", startCapital:{ money:2619, steel:260, fuel:177, manpower:15 }, targetMoney:19710, timeLimitSec:124, ai:{ skill:0.44, aggression:0.48 }, objective:"money", modifiers:{ incomeMul:2.97, costMul:0.86, taxMul:0.4 }, note:"Korps tempur: bonus produksi besar; manfaatkan untuk kamp latihan." },
  { id: 48, name:"Kilang Berlapis", startCapital:{ money:2657, steel:266, fuel:180, manpower:15 }, targetMoney:17310, timeLimitSec:123, ai:{ skill:0.45, aggression:0.48 }, objective:"money", modifiers:{ incomeMul:2.91, costMul:0.92, taxMul:0.41 }, note:"Korps tempur: biaya mahal dan waktu pendek; belanja dengan hati-hati." },
  { id: 49, name:"Ekspansi Korps", startCapital:{ money:2694, steel:272, fuel:184, manpower:15 }, targetMoney:20710, timeLimitSec:127, ai:{ skill:0.46, aggression:0.49 }, objective:"money", modifiers:{ incomeMul:2.99, costMul:0.88, taxMul:0.4 }, note:"Korps tempur: pajak stabil; klik pajak rutin sambil membangun." },
  { id: 50, name:"Ujian Korps", startCapital:{ money:2731, steel:277, fuel:188, manpower:15 }, targetMoney:20830, timeLimitSec:129, ai:{ skill:0.47, aggression:0.5 }, objective:"money", modifiers:{ incomeMul:3.05, costMul:0.91, taxMul:0.39 }, note:"Setengah perjalanan: ekonomi menengah dengan target besar." },
  { id: 51, name:"Angkatan Darat", startCapital:{ money:2769, steel:283, fuel:192, manpower:15 }, targetMoney:21560, timeLimitSec:129, ai:{ skill:0.48, aggression:0.5 }, objective:"money", modifiers:{ incomeMul:3.01, costMul:0.89, taxMul:0.4 }, note:"Angkatan darat: anggaran stabil; seimbangkan tambang, kilang, dan kamp latihan." },
  { id: 52, name:"Tambang Nasional", startCapital:{ money:2806, steel:288, fuel:196, manpower:15 }, targetMoney:22390, timeLimitSec:130, ai:{ skill:0.49, aggression:0.51 }, objective:"money", modifiers:{ incomeMul:3.05, costMul:0.89, taxMul:0.4 }, note:"Angkatan darat: produksi sedikit naik; bangun lebih awal untuk mengejar target." },
  { id: 53, name:"Kilang Nasional", startCapital:{ money:2843, steel:294, fuel:200, manpower:15 }, targetMoney:22880, timeLimitSec:132, ai:{ skill:0.5, aggression:0.52 }, objective:"money", modifiers:{ incomeMul:3.1, costMul:0.91, taxMul:0.39 }, note:"Angkatan darat: biaya bangunan naik; jaga kas sebelum ekspansi." },
  { id: 54, name:"Barak Nasional", startCapital:{ money:2881, steel:300, fuel:203, manpower:15 }, targetMoney:22370, timeLimitSec:132, ai:{ skill:0.51, aggression:0.52 }, objective:"money", modifiers:{ incomeMul:3.06, costMul:0.92, taxMul:0.39 }, note:"Angkatan darat: waktu sedikit ketat; dahulukan pemasukan cepat." },
  { id: 55, name:"Latihan Gabungan", startCapital:{ money:2918, steel:305, fuel:207, manpower:15 }, targetMoney:24550, timeLimitSec:134, ai:{ skill:0.51, aggression:0.53 }, objective:"money", modifiers:{ incomeMul:3.13, costMul:0.89, taxMul:0.38 }, note:"Angkatan darat: markas lebih efisien; multiplier produksi terasa." },
  { id: 56, name:"Markas Nasional", startCapital:{ money:2956, steel:311, fuel:211, manpower:16 }, targetMoney:23990, timeLimitSec:135, ai:{ skill:0.52, aggression:0.53 }, objective:"money", modifiers:{ incomeMul:3.12, costMul:0.94, taxMul:0.4 }, note:"Angkatan darat: pajak turun; andalkan produksi pasif." },
  { id: 57, name:"Pajak Terbatas", startCapital:{ money:2993, steel:317, fuel:215, manpower:16 }, targetMoney:26630, timeLimitSec:138, ai:{ skill:0.53, aggression:0.54 }, objective:"money", modifiers:{ incomeMul:3.19, costMul:0.89, taxMul:0.37 }, note:"Angkatan darat: bonus produksi besar; manfaatkan untuk kamp latihan." },
  { id: 58, name:"Kilang Terpadu", startCapital:{ money:3030, steel:322, fuel:219, manpower:16 }, targetMoney:23760, timeLimitSec:136, ai:{ skill:0.54, aggression:0.55 }, objective:"money", modifiers:{ incomeMul:3.14, costMul:0.96, taxMul:0.38 }, note:"Angkatan darat: biaya mahal dan waktu pendek; belanja dengan hati-hati." },
  { id: 59, name:"Produksi Nasional", startCapital:{ money:3068, steel:328, fuel:223, manpower:16 }, targetMoney:27250, timeLimitSec:141, ai:{ skill:0.55, aggression:0.55 }, objective:"money", modifiers:{ incomeMul:3.21, costMul:0.92, taxMul:0.37 }, note:"Angkatan darat: pajak stabil; klik pajak rutin sambil membangun." },
  { id: 60, name:"Ujian Angkatan", startCapital:{ money:3105, steel:334, fuel:226, manpower:16 }, targetMoney:27520, timeLimitSec:143, ai:{ skill:0.56, aggression:0.56 }, objective:"money", modifiers:{ incomeMul:3.27, costMul:0.95, taxMul:0.36 }, note:"Milestone 60 - Angkatan darat: ujian chapter: target tinggi, waktu lebih longgar." },
  { id: 61, name:"Marsekal Lapangan", startCapital:{ money:3142, steel:339, fuel:230, manpower:16 }, targetMoney:27870, timeLimitSec:142, ai:{ skill:0.57, aggression:0.56 }, objective:"money", modifiers:{ incomeMul:3.23, costMul:0.93, taxMul:0.37 }, note:"Marsekal lapangan: anggaran stabil; seimbangkan tambang, kilang, dan kamp latihan." },
  { id: 62, name:"Tambang Kontinental", startCapital:{ money:3180, steel:345, fuel:234, manpower:16 }, targetMoney:34980, timeLimitSec:144, ai:{ skill:0.57, aggression:0.57 }, objective:"money", modifiers:{ incomeMul:3.28, costMul:0.92, taxMul:0.37 }, note:"Marsekal lapangan: produksi sedikit naik; bangun lebih awal untuk mengejar target." },
  { id: 63, name:"Kilang Kontinental", startCapital:{ money:3217, steel:351, fuel:238, manpower:16 }, targetMoney:35200, timeLimitSec:146, ai:{ skill:0.58, aggression:0.58 }, objective:"money", modifiers:{ incomeMul:3.32, costMul:0.95, taxMul:0.36 }, note:"Marsekal lapangan: biaya bangunan naik; jaga kas sebelum ekspansi." },
  { id: 64, name:"Barak Kontinental", startCapital:{ money:3255, steel:356, fuel:242, manpower:16 }, targetMoney:29450, timeLimitSec:146, ai:{ skill:0.59, aggression:0.58 }, objective:"money", modifiers:{ incomeMul:3.28, costMul:0.96, taxMul:0.37 }, note:"Marsekal lapangan: waktu sedikit ketat; dahulukan pemasukan cepat." },
  { id: 65, name:"Latihan Kontinental", startCapital:{ money:3292, steel:362, fuel:246, manpower:16 }, targetMoney:43150, timeLimitSec:148, ai:{ skill:0.6, aggression:0.59 }, objective:"money", modifiers:{ incomeMul:3.35, costMul:0.93, taxMul:0.35 }, note:"Marsekal lapangan: markas lebih efisien; multiplier produksi terasa." },
  { id: 66, name:"Markas Kontinental", startCapital:{ money:3329, steel:368, fuel:249, manpower:17 }, targetMoney:36110, timeLimitSec:148, ai:{ skill:0.61, aggression:0.59 }, objective:"money", modifiers:{ incomeMul:3.34, costMul:0.98, taxMul:0.37 }, note:"Marsekal lapangan: pajak turun; andalkan produksi pasif." },
  { id: 67, name:"Pajak Kontinental", startCapital:{ money:3367, steel:373, fuel:253, manpower:17 }, targetMoney:85750, timeLimitSec:152, ai:{ skill:0.62, aggression:0.6 }, objective:"money", modifiers:{ incomeMul:3.42, costMul:0.93, taxMul:0.34 }, note:"Marsekal lapangan: bonus produksi besar; manfaatkan untuk kamp latihan." },
  { id: 68, name:"Kilang Kontinental II", startCapital:{ money:3404, steel:379, fuel:257, manpower:17 }, targetMoney:30680, timeLimitSec:150, ai:{ skill:0.63, aggression:0.61 }, objective:"money", modifiers:{ incomeMul:3.36, costMul:1, taxMul:0.35 }, note:"Marsekal lapangan: biaya mahal dan waktu pendek; belanja dengan hati-hati." },
  { id: 69, name:"Produksi Kontinental", startCapital:{ money:3441, steel:385, fuel:261, manpower:17 }, targetMoney:75010, timeLimitSec:154, ai:{ skill:0.63, aggression:0.61 }, objective:"money", modifiers:{ incomeMul:3.44, costMul:0.96, taxMul:0.34 }, note:"Marsekal lapangan: pajak stabil; klik pajak rutin sambil membangun." },
  { id: 70, name:"Ujian Marsekal", startCapital:{ money:3479, steel:390, fuel:265, manpower:17 }, targetMoney:83300, timeLimitSec:157, ai:{ skill:0.64, aggression:0.62 }, objective:"money", modifiers:{ incomeMul:3.49, costMul:0.98, taxMul:0.33 }, note:"Milestone 70 - Marsekal lapangan: ujian chapter: target tinggi, waktu lebih longgar." },
  { id: 71, name:"Jenderal Agung", startCapital:{ money:3516, steel:396, fuel:269, manpower:17 }, targetMoney:88770, timeLimitSec:156, ai:{ skill:0.65, aggression:0.62 }, objective:"money", modifiers:{ incomeMul:3.46, costMul:0.97, taxMul:0.34 }, note:"Jenderal agung: anggaran stabil; seimbangkan tambang, kilang, dan kamp latihan." },
  { id: 72, name:"Tambang Global", startCapital:{ money:3554, steel:402, fuel:273, manpower:17 }, targetMoney:101710, timeLimitSec:158, ai:{ skill:0.66, aggression:0.63 }, objective:"money", modifiers:{ incomeMul:3.5, costMul:0.96, taxMul:0.34 }, note:"Jenderal agung: produksi sedikit naik; bangun lebih awal untuk mengejar target." },
  { id: 73, name:"Kilang Global", startCapital:{ money:3591, steel:407, fuel:276, manpower:17 }, targetMoney:101250, timeLimitSec:160, ai:{ skill:0.67, aggression:0.64 }, objective:"money", modifiers:{ incomeMul:3.54, costMul:0.99, taxMul:0.33 }, note:"Jenderal agung: biaya bangunan naik; jaga kas sebelum ekspansi." },
  { id: 74, name:"Barak Global", startCapital:{ money:3628, steel:413, fuel:280, manpower:17 }, targetMoney:92170, timeLimitSec:159, ai:{ skill:0.68, aggression:0.64 }, objective:"money", modifiers:{ incomeMul:3.5, costMul:1, taxMul:0.34 }, note:"Jenderal agung: waktu sedikit ketat; dahulukan pemasukan cepat." },
  { id: 75, name:"Latihan Global", startCapital:{ money:3666, steel:419, fuel:284, manpower:17 }, targetMoney:119160, timeLimitSec:162, ai:{ skill:0.69, aggression:0.65 }, objective:"money", modifiers:{ incomeMul:3.57, costMul:0.97, taxMul:0.32 }, note:"Jenderal agung: markas lebih efisien; multiplier produksi terasa." },
  { id: 76, name:"Markas Global", startCapital:{ money:3703, steel:424, fuel:288, manpower:18 }, targetMoney:104740, timeLimitSec:162, ai:{ skill:0.69, aggression:0.65 }, objective:"money", modifiers:{ incomeMul:3.57, costMul:1.02, taxMul:0.34 }, note:"Jenderal agung: pajak turun; andalkan produksi pasif." },
  { id: 77, name:"Pajak Global", startCapital:{ money:3740, steel:430, fuel:292, manpower:18 }, targetMoney:139270, timeLimitSec:165, ai:{ skill:0.7, aggression:0.66 }, objective:"money", modifiers:{ incomeMul:3.64, costMul:0.97, taxMul:0.31 }, note:"Jenderal agung: bonus produksi besar; manfaatkan untuk kamp latihan." },
  { id: 78, name:"Kilang Global II", startCapital:{ money:3778, steel:436, fuel:296, manpower:18 }, targetMoney:98670, timeLimitSec:164, ai:{ skill:0.71, aggression:0.67 }, objective:"money", modifiers:{ incomeMul:3.58, costMul:1.04, taxMul:0.32 }, note:"Jenderal agung: biaya mahal dan waktu pendek; belanja dengan hati-hati." },
  { id: 79, name:"Produksi Global", startCapital:{ money:3815, steel:441, fuel:299, manpower:18 }, targetMoney:136280, timeLimitSec:168, ai:{ skill:0.72, aggression:0.67 }, objective:"money", modifiers:{ incomeMul:3.66, costMul:1, taxMul:0.31 }, note:"Jenderal agung: pajak stabil; klik pajak rutin sambil membangun." },
  { id: 80, name:"Ujian Jenderal", startCapital:{ money:3853, steel:447, fuel:303, manpower:18 }, targetMoney:148080, timeLimitSec:171, ai:{ skill:0.73, aggression:0.68 }, objective:"money", modifiers:{ incomeMul:3.72, costMul:1.02, taxMul:0.3 }, note:"Milestone 80 - Jenderal agung: ujian chapter: target tinggi, waktu lebih longgar." },
  { id: 81, name:"Panglima Perang", startCapital:{ money:3890, steel:453, fuel:307, manpower:18 }, targetMoney:147110, timeLimitSec:170, ai:{ skill:0.74, aggression:0.68 }, objective:"money", modifiers:{ incomeMul:3.68, costMul:1.01, taxMul:0.32 }, note:"Panglima perang: anggaran stabil; seimbangkan tambang, kilang, dan kamp latihan." },
  { id: 82, name:"Tambang Adidaya", startCapital:{ money:3927, steel:458, fuel:311, manpower:18 }, targetMoney:160390, timeLimitSec:171, ai:{ skill:0.75, aggression:0.69 }, objective:"money", modifiers:{ incomeMul:3.72, costMul:1, taxMul:0.31 }, note:"Panglima perang: produksi sedikit naik; bangun lebih awal untuk mengejar target." },
  { id: 83, name:"Kilang Adidaya", startCapital:{ money:3965, steel:464, fuel:315, manpower:18 }, targetMoney:165590, timeLimitSec:174, ai:{ skill:0.75, aggression:0.7 }, objective:"money", modifiers:{ incomeMul:3.76, costMul:1.02, taxMul:0.3 }, note:"Panglima perang: biaya bangunan naik; jaga kas sebelum ekspansi." },
  { id: 84, name:"Barak Adidaya", startCapital:{ money:4002, steel:469, fuel:319, manpower:18 }, targetMoney:151900, timeLimitSec:173, ai:{ skill:0.76, aggression:0.7 }, objective:"money", modifiers:{ incomeMul:3.72, costMul:1.04, taxMul:0.31 }, note:"Panglima perang: waktu sedikit ketat; dahulukan pemasukan cepat." },
  { id: 85, name:"Latihan Adidaya", startCapital:{ money:4039, steel:475, fuel:322, manpower:18 }, targetMoney:178500, timeLimitSec:175, ai:{ skill:0.77, aggression:0.71 }, objective:"money", modifiers:{ incomeMul:3.8, costMul:1.01, taxMul:0.29 }, note:"Panglima perang: markas lebih efisien; multiplier produksi terasa." },
  { id: 86, name:"Markas Adidaya", startCapital:{ money:4077, steel:481, fuel:326, manpower:19 }, targetMoney:161330, timeLimitSec:176, ai:{ skill:0.78, aggression:0.72 }, objective:"money", modifiers:{ incomeMul:3.79, costMul:1.06, taxMul:0.31 }, note:"Panglima perang: pajak turun; andalkan produksi pasif." },
  { id: 87, name:"Pajak Adidaya", startCapital:{ money:4114, steel:486, fuel:330, manpower:19 }, targetMoney:203990, timeLimitSec:179, ai:{ skill:0.79, aggression:0.72 }, objective:"money", modifiers:{ incomeMul:3.86, costMul:1.01, taxMul:0.28 }, note:"Panglima perang: bonus produksi besar; manfaatkan untuk kamp latihan." },
  { id: 88, name:"Kilang Adidaya II", startCapital:{ money:4152, steel:492, fuel:334, manpower:19 }, targetMoney:165550, timeLimitSec:178, ai:{ skill:0.8, aggression:0.73 }, objective:"money", modifiers:{ incomeMul:3.8, costMul:1.07, taxMul:0.3 }, note:"Panglima perang: biaya mahal dan waktu pendek; belanja dengan hati-hati." },
  { id: 89, name:"Produksi Adidaya", startCapital:{ money:4189, steel:498, fuel:338, manpower:19 }, targetMoney:202270, timeLimitSec:182, ai:{ skill:0.81, aggression:0.73 }, objective:"money", modifiers:{ incomeMul:3.88, costMul:1.04, taxMul:0.28 }, note:"Panglima perang: pajak stabil; klik pajak rutin sambil membangun." },
  { id: 90, name:"Ujian Panglima", startCapital:{ money:4226, steel:503, fuel:342, manpower:19 }, targetMoney:214330, timeLimitSec:184, ai:{ skill:0.81, aggression:0.74 }, objective:"money", modifiers:{ incomeMul:3.94, costMul:1.06, taxMul:0.27 }, note:"Milestone 90 - Panglima perang: ujian chapter: target tinggi, waktu lebih longgar." },
  { id: 91, name:"Legenda Militer", startCapital:{ money:4264, steel:509, fuel:345, manpower:19 }, targetMoney:214980, timeLimitSec:184, ai:{ skill:0.82, aggression:0.75 }, objective:"money", modifiers:{ incomeMul:3.9, costMul:1.05, taxMul:0.29 }, note:"Legenda militer: anggaran stabil; seimbangkan tambang, kilang, dan kamp latihan." },
  { id: 92, name:"Tambang Legendaris", startCapital:{ money:4301, steel:515, fuel:349, manpower:19 }, targetMoney:226210, timeLimitSec:185, ai:{ skill:0.83, aggression:0.75 }, objective:"money", modifiers:{ incomeMul:3.94, costMul:1.04, taxMul:0.28 }, note:"Legenda militer: produksi sedikit naik; bangun lebih awal untuk mengejar target." },
  { id: 93, name:"Kilang Legendaris", startCapital:{ money:4338, steel:520, fuel:353, manpower:19 }, targetMoney:232600, timeLimitSec:187, ai:{ skill:0.84, aggression:0.76 }, objective:"money", modifiers:{ incomeMul:3.98, costMul:1.06, taxMul:0.27 }, note:"Legenda militer: biaya bangunan naik; jaga kas sebelum ekspansi." },
  { id: 94, name:"Barak Legendaris", startCapital:{ money:4376, steel:526, fuel:357, manpower:19 }, targetMoney:222120, timeLimitSec:187, ai:{ skill:0.85, aggression:0.76 }, objective:"money", modifiers:{ incomeMul:3.95, costMul:1.08, taxMul:0.28 }, note:"Legenda militer: waktu sedikit ketat; dahulukan pemasukan cepat." },
  { id: 95, name:"Latihan Legendaris", startCapital:{ money:4413, steel:532, fuel:361, manpower:19 }, targetMoney:247800, timeLimitSec:189, ai:{ skill:0.86, aggression:0.77 }, objective:"money", modifiers:{ incomeMul:4.02, costMul:1.05, taxMul:0.26 }, note:"Legenda militer: markas lebih efisien; multiplier produksi terasa." },
  { id: 96, name:"Markas Legendaris", startCapital:{ money:4451, steel:537, fuel:365, manpower:20 }, targetMoney:239600, timeLimitSec:190, ai:{ skill:0.87, aggression:0.78 }, objective:"money", modifiers:{ incomeMul:4.01, costMul:1.09, taxMul:0.28 }, note:"Legenda militer: pajak turun; andalkan produksi pasif." },
  { id: 97, name:"Pajak Legendaris", startCapital:{ money:4488, steel:543, fuel:368, manpower:20 }, targetMoney:258680, timeLimitSec:193, ai:{ skill:0.87, aggression:0.78 }, objective:"money", modifiers:{ incomeMul:4.08, costMul:1.05, taxMul:0.25 }, note:"Legenda militer: bonus produksi besar; manfaatkan untuk kamp latihan." },
  { id: 98, name:"Kilang Legendaris II", startCapital:{ money:4525, steel:549, fuel:372, manpower:20 }, targetMoney:234520, timeLimitSec:191, ai:{ skill:0.88, aggression:0.79 }, objective:"money", modifiers:{ incomeMul:4.03, costMul:1.11, taxMul:0.27 }, note:"Legenda militer: biaya mahal dan waktu pendek; belanja dengan hati-hati." },
  { id: 99, name:"Produksi Legendaris", startCapital:{ money:4563, steel:554, fuel:376, manpower:20 }, targetMoney:263100, timeLimitSec:196, ai:{ skill:0.89, aggression:0.79 }, objective:"money", modifiers:{ incomeMul:4.1, costMul:1.08, taxMul:0.25 }, note:"Legenda militer: pajak stabil; klik pajak rutin sambil membangun." },
  { id:100, name:"Kaisar Perang", startCapital:{ money:4600, steel:560, fuel:380, manpower:20 }, targetMoney:270200, timeLimitSec:198, ai:{ skill:0.9, aggression:0.8 }, objective:"money", modifiers:{ incomeMul:4.16, costMul:1.1, taxMul:0.24 }, note:"Level puncak campaign: target terbesar dan rival tercepat. Setelah ini endless 101+." },
];

/* ============================================================
 * Pure helpers (shared by gameplay, endless generator and _test)
 * ============================================================ */

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function hqMultiplier(buildings) {
  return 1 + (buildings.hq - 1) * 0.5;
}

function makeBuildings(overrides = {}) {
  return { ...BASE_BUILDINGS, ...overrides };
}

function buildCost(kind, def = null) {
  const base = COSTS[kind];
  if (!base) return { money: 0, steel: 0, fuel: 0 };
  const mul = def?.modifiers?.costMul ?? 1;
  return {
    money: Math.round(base.money * mul),
    steel: Math.round(base.steel * mul),
    fuel: Math.round(base.fuel * mul),
  };
}

function taxAmount(buildings, def = null) {
  return Math.floor(100 * buildings.hq * (def?.modifiers?.taxMul ?? 1));
}

function production(buildings, def = null) {
  const mul = hqMultiplier(buildings);
  const incomeMul = def?.modifiers?.incomeMul ?? 1;
  return {
    steel: buildings.mine * 5 * mul * incomeMul,
    fuel: buildings.refinery * 5 * mul * incomeMul,
    manpower: buildings.barracks * 2 * mul * incomeMul,
    money: (10 + buildings.trainingCamp * 20) * mul * incomeMul,
  };
}

function computeScore(resources, buildings) {
  return Math.floor(
    resources.money +
    resources.steel * 10 +
    resources.fuel * 20 +
    resources.manpower * 50 +
    buildings.hq * 1000 +
    buildings.mine * 500 +
    buildings.refinery * 500 +
    buildings.barracks * 500 +
    buildings.trainingCamp * 1000
  );
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============================================================
 * Reference economy bot - the solvability oracle used to validate
 * every LEVELS target. It tries a set of sensible build plans and keeps
 * the best cash result. Steel is valued 10 and fuel 20 for payback math
 * (same weights as the in-game score).
 * ============================================================ */

const REFERENCE_PLANS = [
  [],
  ["trainingCamp", "trainingCamp", "trainingCamp"],
  ["hq", "trainingCamp", "trainingCamp"],
  ["mine", "refinery", "trainingCamp", "trainingCamp", "hq", "trainingCamp"],
  ["mine", "refinery", "hq", "trainingCamp", "trainingCamp", "hq"],
  ["mine", "mine", "refinery", "hq", "trainingCamp", "hq", "trainingCamp"],
  ["mine", "refinery", "trainingCamp", "hq", "trainingCamp", "hq", "trainingCamp"],
];

function runReferencePlan(def, plan) {
  const buildings = makeBuildings(def.startBuildings || {});
  const capital = def.startCapital || {};
  let money = Number(capital.money) || 0;
  let steel = Number(capital.steel) || 0;
  let fuel = Number(capital.fuel) || 0;
  let manpower = Number(capital.manpower) || 0;
  let index = 0;
  let reachAt = null;
  let bestCash = money;

  for (let second = 1; second <= def.timeLimitSec; second++) {
    const prod = production(buildings, def);
    steel += prod.steel;
    fuel += prod.fuel;
    manpower += prod.manpower;
    money += prod.money + taxAmount(buildings, def);
    if (reachAt === null && money >= def.targetMoney) reachAt = second;
    if (money > bestCash) bestCash = money;

    let guard = 0;
    while (index < plan.length && guard++ < 5) {
      const kind = plan[index];
      const cost = buildCost(kind, def);
      if (money >= cost.money && steel >= cost.steel && fuel >= cost.fuel) {
        money -= cost.money;
        steel -= cost.steel;
        fuel -= cost.fuel;
        buildings[kind] += 1;
        index += 1;
      } else break;
    }

    const remaining = def.timeLimitSec - second;
    const mul = hqMultiplier(buildings);
    const incomeMul = def.modifiers?.incomeMul ?? 1;
    const taxMul = def.modifiers?.taxMul ?? 1;
    const costMul = def.modifiers?.costMul ?? 1;
    const scalePart = buildings.mine * 5 * mul * 10 + buildings.refinery * 5 * mul * 20 + (10 + buildings.trainingCamp * 20) * mul;
    const trainPayback = (2000 + 2000 + 2000) * costMul / Math.max(0.01, 20 * mul * incomeMul);
    const hqPayback = (5000 + 5000 + 10000) * costMul / Math.max(0.01, (0.5 / mul) * scalePart + 100 * taxMul);
    if (trainPayback <= remaining * 0.55) {
      const cost = buildCost("trainingCamp", def);
      if (money >= cost.money && steel >= cost.steel && fuel >= cost.fuel) {
        money -= cost.money;
        steel -= cost.steel;
        fuel -= cost.fuel;
        buildings.trainingCamp += 1;
      }
    } else if (hqPayback <= remaining * 0.5) {
      const cost = buildCost("hq", def);
      if (money >= cost.money && steel >= cost.steel && fuel >= cost.fuel) {
        money -= cost.money;
        steel -= cost.steel;
        fuel -= cost.fuel;
        buildings.hq += 1;
      }
    }
  }

  return { finalCash: Math.floor(money), bestCash: Math.floor(bestCash), reachAt, buildings: { ...buildings } };
}

function simulateReference(def) {
  let best = null;
  for (const plan of REFERENCE_PLANS) {
    const result = runReferencePlan(def, plan);
    if (!best || result.finalCash > best.finalCash) best = result;
  }
  return best;
}

/* ============================================================
 * Rival AI - deterministic pacing opponent driven by ai.skill/aggression
 * ============================================================ */

function rivalReachSecond(def) {
  const skill = clamp(Number(def.ai?.skill) || 0, 0, 1);
  const aggression = clamp(Number(def.ai?.aggression) || 0, 0, 1);
  const pace = clamp(0.99 - skill * 0.1 - aggression * 0.02, 0.7, 0.99);
  return Math.max(5, Math.round(def.timeLimitSec * pace));
}

function rivalMoneyAt(def, second) {
  const reach = rivalReachSecond(def);
  const t = clamp(second / reach, 0, 1);
  const shape = Math.pow(t, 0.8 + (Number(def.ai?.aggression) || 0) * 0.4);
  const start = Number(def.startCapital?.money) || 0;
  return Math.round(start + (def.targetMoney - start) * shape);
}

/* ============================================================
 * Level lookup: static 1-100, deterministic generator 101+
 * ============================================================ */

function levelFor(n) {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  if (num <= MAX_PREDEFINED) return LEVELS[num - 1] || LEVELS[0];
  return generateEndlessLevel(num);
}

function generateEndlessLevel(n) {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(n) || (MAX_PREDEFINED + 1)));
  const k = num - MAX_PREDEFINED;
  const rng = mulberry32(((num * 2654435761) ^ 0x9e3779b9) >>> 0);
  const base = LEVELS[LEVELS.length - 1] || LEVELS[0];
  const def = {
    id: num,
    name: `Perang Abadi ${k}`,
    startCapital: {
      money: Math.round(base.startCapital.money + k * 40),
      steel: Math.round(base.startCapital.steel + k * 12),
      fuel: Math.round(base.startCapital.fuel + k * 8),
      manpower: base.startCapital.manpower,
    },
    startBuildings: {},
    targetMoney: Math.round((base.targetMoney * Math.pow(1.05, k)) / 10) * 10,
    timeLimitSec: Math.min(300, base.timeLimitSec + Math.floor(k * 1.5)),
    ai: {
      skill: round2(Math.min(1, 0.9 + k * 0.004)),
      aggression: round2(clamp(0.8 + Math.sin(k + rng()) * 0.1, 0.1, 1)),
    },
    modifiers: {
      incomeMul: round2(Math.min(6, base.modifiers.incomeMul + k * 0.06)),
      costMul: round2(Math.min(1.6, base.modifiers.costMul + k * 0.006)),
      taxMul: round2(Math.max(0.12, base.modifiers.taxMul - k * 0.004)),
    },
    objective: "money",
    endless: true,
    note: "Skenario endless deterministik: target dan rival naik tiap level.",
  };

  // Keep endless levels solvable with the same par rule as the campaign.
  const ref = simulateReference(def);
  let cap = Math.max(def.startCapital.money + 200, Math.floor((ref.finalCash * 0.68) / 10) * 10);
  def.targetMoney = Math.min(def.targetMoney, cap);
  const check = simulateReference(def);
  const rival = rivalReachSecond(def);
  if (check.reachAt === null || check.reachAt >= rival - 2) {
    cap = Math.max(def.startCapital.money + 100, Math.floor((ref.finalCash * 0.58) / 10) * 10);
    def.targetMoney = Math.min(def.targetMoney, cap);
  }
  return def;
}

/* ============================================================
 * Campaign progress (versioned: legacy random progress is discarded)
 * ============================================================ */

function freshProgress() {
  return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {} };
}

function loadCampaignProgress() {
  if (typeof localStorage === "undefined") return freshProgress();
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return freshProgress();
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) return freshProgress();
    const unlocked = Math.max(1, Math.min(100000, Math.floor(Number(data.unlocked) || 1)));
    const bestByLevel = data.bestByLevel && typeof data.bestByLevel === "object" ? data.bestByLevel : {};
    return { schema: CAMPAIGN_SCHEMA, unlocked, bestByLevel };
  } catch (err) {
    return freshProgress();
  }
}

function saveCampaignProgress(progress) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(progress.unlocked) || 1)),
      bestByLevel: progress.bestByLevel || {},
    }));
  } catch (err) { /* storage blocked */ }
}

function cleanupLegacyProgress() {
  if (typeof localStorage === "undefined") return;
  try {
    for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (!key) continue;
      const lower = key.toLowerCase();
      if ((lower.includes("militaryempire") || lower.includes("military-empire")) && key !== CAMPAIGN_KEY) {
        localStorage.removeItem(key);
      }
    }
  } catch (err) { /* storage blocked */ }
}

/* ============================================================
 * Campaign state machine
 * ============================================================ */

function createCampaignState(def) {
  const capital = def.startCapital || {};
  return {
    def,
    endless: Boolean(def.endless),
    resources: {
      money: Number(capital.money) || 0,
      steel: Number(capital.steel) || 0,
      fuel: Number(capital.fuel) || 0,
      manpower: Number(capital.manpower) || 0,
    },
    buildings: makeBuildings(def.startBuildings || {}),
    score: 0,
    elapsed: 0,
    bonusTime: 0,
    timeLeft: def.timeLimitSec,
    rivalMoney: Number(capital.money) || 0,
    over: false,
    won: false,
    reason: "",
    cheated: false,
    freeze: false,
    resultShown: false,
    acc: 0,
    lastTick: Date.now(),
  };
}

function stepCampaignSecond(state) {
  if (!state || state.over) return;
  const def = state.def;
  state.elapsed += 1;
  state.timeLeft = Math.max(0, def.timeLimitSec + state.bonusTime - state.elapsed);
  const prod = production(state.buildings, def);
  state.resources.steel += prod.steel;
  state.resources.fuel += prod.fuel;
  state.resources.manpower += prod.manpower;
  state.resources.money += prod.money;
  state.score = computeScore(state.resources, state.buildings);
  state.rivalMoney = rivalMoneyAt(def, state.elapsed);

  if (state.resources.money >= def.targetMoney) {
    state.over = true;
    state.won = true;
    state.reason = "target";
  } else if (state.rivalMoney >= def.targetMoney) {
    state.over = true;
    state.reason = "rival";
  } else if (state.timeLeft <= 0) {
    state.over = true;
    state.reason = "time";
  }
}

function applyCampaignAction(state, action) {
  if (!state || state.over) return false;
  const type = action?.type || "";
  if (type === "collect_bonus") {
    state.resources.money += taxAmount(state.buildings, state.def);
  } else {
    const kind = type.startsWith("build_") ? type.slice(6) : "";
    if (!(kind in state.buildings)) return false;
    const cost = buildCost(kind, state.def);
    if (state.resources.money < cost.money || state.resources.steel < cost.steel || state.resources.fuel < cost.fuel) return false;
    state.resources.money -= cost.money;
    state.resources.steel -= cost.steel;
    state.resources.fuel -= cost.fuel;
    state.buildings[kind] += 1;
  }
  state.score = computeScore(state.resources, state.buildings);
  if (state.resources.money >= state.def.targetMoney) {
    state.over = true;
    state.won = true;
    state.reason = "target";
  }
  return true;
}

/* ---- online free-play sandbox (keeps the original room loop shape) ---- */

function createSandboxState() {
  return {
    resources: { money: 1000, steel: 0, fuel: 0, manpower: 10 },
    buildings: makeBuildings(),
    lastTick: Date.now(),
    score: 0,
  };
}

function stepSandbox(state, dt) {
  const mul = hqMultiplier(state.buildings);
  state.resources.steel += state.buildings.mine * 5 * mul * dt;
  state.resources.fuel += state.buildings.refinery * 5 * mul * dt;
  state.resources.manpower += state.buildings.barracks * 2 * mul * dt;
  state.resources.money += (10 + state.buildings.trainingCamp * 20) * mul * dt;
  state.score = computeScore(state.resources, state.buildings);
}

function applySandboxAction(state, action) {
  if (!state) return false;
  const type = action?.type || "";
  if (type === "collect_bonus") {
    state.resources.money += 100 * state.buildings.hq;
  } else {
    const kind = type.startsWith("build_") ? type.slice(6) : "";
    const cost = COSTS[kind];
    if (!cost) return false;
    if (state.resources.money < cost.money || state.resources.steel < cost.steel || state.resources.fuel < cost.fuel) return false;
    state.resources.money -= cost.money;
    state.resources.steel -= cost.steel;
    state.resources.fuel -= cost.fuel;
    state.buildings[kind] += 1;
  }
  state.score = computeScore(state.resources, state.buildings);
  return true;
}

/* ============================================================
 * Mount
 * ============================================================ */

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  let tickInterval = null;
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;
  let levelNum = 1;
  let def = null;
  const progress = loadCampaignProgress();
  levelNum = Math.max(1, progress.unlocked || 1);
  cleanupLegacyProgress();

  const ui = createGameShell(root, {
    prefix: "military-empire",
    category,
    board: { type: "canvas", width: 960, height: 540 },
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "money", label: "UANG" },
        { key: "target", label: "TARGET" },
        { key: "time", label: "WAKTU" },
        { key: "rival", label: "RIVAL", priority: "low" },
      ],
      values: { level: "1", money: "$0", target: "$0", time: "--:--", rival: "$0" },
    },
    info: [
      { key: "steel", label: "BAJA" },
      { key: "fuel", label: "BBM" },
      { key: "manpower", label: "PERSONEL" },
      { key: "score", label: "SKOR" },
    ],
    controls: [
      { label: "Bangun Tambang", action: "build_mine", attrs: ' data-action="build_mine"' },
      { label: "Bangun Kilang", action: "build_refinery", attrs: ' data-action="build_refinery"' },
      { label: "Bangun Barak", action: "build_barracks", attrs: ' data-action="build_barracks"' },
      { label: "Latih Pasukan", action: "build_training_camp", attrs: ' data-action="build_training_camp"' },
      { label: "Tingkatkan Markas", action: "upgrade_hq", attrs: ' data-action="upgrade_hq"' },
      { label: "Kumpulkan Pajak", action: "collect_bonus", attrs: ' data-action="collect_bonus"' },
    ],
    overlays: {
      ready: {
        title: "Military Empire",
        tag: "CAMPAIGN",
        body: '<p data-ready-name></p><p data-ready-stats></p><p data-ready-note></p>',
        primary: "Mulai Level",
        primaryAction: "start-level",
      },
      help: {
        title: "Cara Bermain Military Empire",
        closeLabel: "Tutup",
        closeAction: "help-close",
        wide: true,
        sections: [
          {
            title: "Tujuan",
            paragraphs: [
              "Mode campaign berisi 100 level skenario pangkalan militer handcrafted. Setelah level 100, level 101+ memakai generator endless deterministik.",
              "Setiap level punya <b>target uang</b>, batas waktu, modal awal, modifier ekonomi, dan rival AI. Capai target sebelum waktu habis dan sebelum rival mencapainya.",
            ],
          },
          {
            title: "Bangunan",
            items: [
              "Tambang: menghasilkan baja secara pasif.",
              "Kilang: menghasilkan BBM secara pasif.",
              "Barak: menghasilkan personel secara pasif.",
              "Kamp Latihan: menambah pemasukan uang pasif.",
              "Markas: menaikkan multiplier semua produksi dan bonus pajak.",
            ],
          },
          {
            title: "Cara Main",
            items: [
              "Klik tombol bangunan untuk membangun. Harga naik mengikuti modifier level.",
              "Klik 'Kumpulkan Pajak' untuk mendapat uang instan (100 x level Markas x modifier).",
              "Bangun lebih awal biasanya lebih untung, tetapi jangan kehabisan kas sebelum target tercapai.",
              "Rival bergerak menuju target yang sama; jika rival mencapainya lebih dulu, level gagal.",
            ],
          },
          {
            title: "Kontrol",
            items: [
              "H: bantuan · C: cheat · P: jeda · R: ulang level · Esc: tutup panel.",
              "Di layar sentuh, gunakan tombol kontrol di atas papan permainan.",
              "Mode online room tetap tersedia sebagai free-play bersama; campaign berjalan solo.",
            ],
          },
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
      pause: {
        title: "Paused",
        primary: "Resume",
        primaryAction: "resume",
        actions: [
          { label: "Restart level", attrs: ' data-restart-level' },
          { label: "Exit", attrs: ' data-exit' },
        ],
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Tutup",
        closeAction: "cheats-close",
        toggles: [
          { key: "cheat", value: "freeze", label: "Bekukan waktu", attrs: ' data-cheat="freeze"' },
        ],
        cardActions: [
          { key: "cheat", value: "money", label: "+$500", attrs: ' data-cheat="money"' },
          { key: "cheat", value: "time", label: "+30 detik", attrs: ' data-cheat="time"' },
          { key: "cheat", value: "win", label: "Menang instan", attrs: ' data-cheat="win"' },
        ],
        note: "Cheat menandai level ini; progres tidak terbuka.",
      },
      over: {
        title: '<span data-over-title>Level Selesai</span>',
        body: '<p data-over-reason></p><p data-over-stats></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" data-over-note></span><button class="gui-btn gui-primary" type="button" data-next-level>Next</button><button class="gui-btn" type="button" data-retry-level>Retry</button><button class="gui-btn" type="button" data-exit>Exit</button></div>',
      },
    },
  });

  function formatTime(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  }

  function formatMoney(value) {
    return "$" + Math.floor(Math.max(0, value)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function hideAllOverlays() {
    for (const name of ["ready", "help", "pause", "cheats", "over"]) ui.hide(name);
  }

  function render() {
    if (!state) return;
    const canvas = root.querySelector("[data-board] canvas");
    if (canvas) drawBoard(canvas);

    ui.setChip("steel", Math.floor(state.resources.steel));
    ui.setChip("fuel", Math.floor(state.resources.fuel));
    ui.setChip("manpower", Math.floor(state.resources.manpower));
    ui.setChip("score", state.score);

    if (state.def) {
      ui.setChip("level", String(state.def.id));
      ui.setChip("money", formatMoney(state.resources.money));
      ui.setChip("target", formatMoney(state.def.targetMoney));
      ui.setChip("time", formatTime(state.timeLeft));
      ui.setChip("rival", formatMoney(state.rivalMoney));
    } else {
      ui.setChip("level", "Free");
      ui.setChip("money", formatMoney(state.resources.money));
      ui.setChip("target", "-");
      ui.setChip("time", "-");
      ui.setChip("rival", "-");
    }

    const actionKind = {
      build_mine: "mine",
      build_refinery: "refinery",
      build_barracks: "barracks",
      build_training_camp: "trainingCamp",
      upgrade_hq: "hq",
    };
    const kindLabel = { mine: "Tambang", refinery: "Kilang", barracks: "Barak", trainingCamp: "Latihan", hq: "Markas" };
    root.querySelectorAll("[data-action]").forEach((btn) => {
      const action = btn.dataset.action;
      if (action === "collect_bonus") {
        btn.textContent = `Kumpulkan Pajak (+${formatMoney(taxAmount(state.buildings, state.def))})`;
        btn.disabled = paused || state.over;
        return;
      }
      const kind = actionKind[action];
      if (!kind) return;
      const cost = buildCost(kind, state.def);
      const extras = (cost.steel ? `, ${cost.steel} Baja` : "") + (cost.fuel ? `, ${cost.fuel} BBM` : "");
      btn.textContent = `Bangun ${kindLabel[kind]} (${formatMoney(cost.money)}${extras})`;
      const affordable = state.resources.money >= cost.money && state.resources.steel >= cost.steel && state.resources.fuel >= cost.fuel;
      btn.disabled = !affordable || paused || state.over;
    });
  }

  function drawBoard(canvas) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#3a4a3a";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "#2d3a2d";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    const buildings = [
      { key: "hq", name: "Markas", color: "#4a5568", x: w / 2 - 60, y: h / 2 - 60, w: 120, h: 120 },
      { key: "mine", name: "Tambang", color: "#718096", x: 100, y: 100, w: 80, h: 80 },
      { key: "refinery", name: "Kilang", color: "#2b6cb0", x: w - 180, y: 100, w: 80, h: 80 },
      { key: "barracks", name: "Barak", color: "#9b2c2c", x: 100, y: h - 200, w: 80, h: 80 },
      { key: "trainingCamp", name: "Latihan", color: "#c05621", x: w - 180, y: h - 200, w: 80, h: 80 },
    ];
    buildings.forEach((b) => {
      const level = state.buildings[b.key];
      ctx.fillStyle = level > 0 ? b.color : "#2d3748";
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = level > 0 ? "#fff" : "#4a5568";
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 16px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(b.name, b.x + b.w / 2, b.y + b.h / 2 - 5);
      ctx.font = "14px sans-serif";
      ctx.fillText(`Lv ${level}`, b.x + b.w / 2, b.y + b.h / 2 + 15);
    });

    // Resource bar on top
    ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
    ctx.fillRect(0, 0, w, 40);
    ctx.fillStyle = "#48bb78";
    ctx.font = "bold 16px monospace";
    ctx.textAlign = "left";
    const res = state.resources;
    ctx.fillText(`$: ${Math.floor(res.money)} | Baja: ${Math.floor(res.steel)} | BBM: ${Math.floor(res.fuel)} | Personel: ${Math.floor(res.manpower)} | Skor: ${state.score}`, 10, 25);

    if (!state.def) return;

    // Campaign panel
    const target = state.def.targetMoney;
    const moneyPct = clamp(state.resources.money / target, 0, 1);
    const rivalPct = clamp(state.rivalMoney / target, 0, 1);
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    ctx.fillRect(20, h - 100, w - 40, 80);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 17px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`Level ${state.def.id}${state.def.endless ? " (Endless)" : ""} - ${state.def.name}`, 34, h - 72);
    ctx.font = "14px sans-serif";
    ctx.fillText(`Target ${formatMoney(target)}   Waktu ${formatTime(state.timeLeft)}   Rival ${formatMoney(state.rivalMoney)}`, 34, h - 52);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(34, h - 40, w - 240, 10);
    ctx.fillStyle = "#4ade80";
    ctx.fillRect(34, h - 40, (w - 240) * moneyPct, 10);
    ctx.fillStyle = "rgba(248,113,113,0.85)";
    ctx.fillRect(34, h - 28, (w - 240) * rivalPct, 5);
    ctx.fillStyle = "#fde047";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`${Math.floor(moneyPct * 100)}% target`, w - 34, h - 30);
    ctx.textAlign = "left";
  }

  function publish() {
    render();
    if (online && room.isHost) room.publishState(state).catch(console.warn);
  }

  function showReady(n) {
    levelNum = Math.max(1, Math.floor(n) || 1);
    def = levelFor(levelNum);
    state = null;
    paused = true;
    hideAllOverlays();
    const ov = ui.overlay("ready");
    if (ov) {
      const nameEl = ov.querySelector("[data-ready-name]");
      const statsEl = ov.querySelector("[data-ready-stats]");
      const noteEl = ov.querySelector("[data-ready-note]");
      if (nameEl) nameEl.textContent = `Level ${def.id}${def.endless ? " (Endless)" : ""} - ${def.name}`;
      if (statsEl) statsEl.textContent = `Target ${formatMoney(def.targetMoney)} - Waktu ${formatTime(def.timeLimitSec)} - Modal ${formatMoney(def.startCapital.money)}`;
      if (noteEl) noteEl.textContent = `${def.note || ""} Rival diperkirakan finis di detik ${rivalReachSecond(def)}.`.trim();
    }
    ui.show("ready");
    ui.setChip("level", String(def.id));
    ui.setChip("money", formatMoney(def.startCapital.money));
    ui.setChip("target", formatMoney(def.targetMoney));
    ui.setChip("time", formatTime(def.timeLimitSec));
    ui.setChip("rival", formatMoney(def.startCapital.money));
    ui.setChip("steel", def.startCapital.steel);
    ui.setChip("fuel", def.startCapital.fuel);
    ui.setChip("manpower", def.startCapital.manpower);
    ui.setChip("score", 0);
  }

  function beginLevel() {
    if (!def) def = levelFor(levelNum);
    hideAllOverlays();
    paused = false;
    state = createCampaignState(def);
    render();
  }

  function restartLevel() {
    hideAllOverlays();
    paused = false;
    if (online) {
      if (room.isHost) { state = createSandboxState(); publish(); }
      return;
    }
    if (!def) def = levelFor(levelNum);
    state = createCampaignState(def);
    render();
  }

  function finishLevel() {
    if (!state || !state.def || state.resultShown) return;
    state.resultShown = true;
    paused = true;
    const won = state.won;
    if (won && !state.cheated) {
      const next = state.def.id + 1;
      progress.unlocked = Math.max(progress.unlocked, next);
      const key = String(state.def.id);
      progress.bestByLevel[key] = Math.max(Number(progress.bestByLevel[key]) || 0, Math.floor(state.resources.money));
      saveCampaignProgress(progress);
    }
    const ov = ui.overlay("over");
    if (!ov) return;
    const titleEl = ov.querySelector("[data-over-title]");
    const reasonEl = ov.querySelector("[data-over-reason]");
    const statsEl = ov.querySelector("[data-over-stats]");
    const noteEl = ov.querySelector("[data-over-note]");
    const nextBtn = ov.querySelector("[data-next-level]");
    if (titleEl) titleEl.textContent = won ? "Target Tercapai!" : "Level Gagal";
    if (reasonEl) {
      reasonEl.textContent = won
        ? `Level ${state.def.id} selesai dengan ${formatMoney(state.resources.money)}.`
        : state.reason === "rival"
          ? "Rival mencapai target lebih dulu. Bangun lebih agresif atau kumpulkan pajak lebih awal."
          : state.reason === "time"
            ? "Waktu habis sebelum target tercapai."
            : "Level berakhir.";
    }
    if (statsEl) statsEl.textContent = `Uang ${formatMoney(state.resources.money)} / target ${formatMoney(state.def.targetMoney)} - sisa waktu ${formatTime(state.timeLeft)} - rival ${formatMoney(state.rivalMoney)}`;
    if (noteEl) noteEl.textContent = won && !state.cheated ? "Progres campaign tersimpan." : "Ulangi level untuk mencoba lagi.";
    if (nextBtn) {
      nextBtn.hidden = !won;
      nextBtn.textContent = state.def.id >= MAX_PREDEFINED ? "Next endless" : "Next level";
    }
    ui.show("over");
  }

  function togglePause(force) {
    if (!state || state.over) return;
    paused = force ?? !paused;
    if (paused) ui.show("pause");
    else ui.hide("pause");
    render();
  }

  function openHelp() {
    helpOpen = true;
    paused = true;
    ui.show("help");
  }

  function closeHelp() {
    helpOpen = false;
    ui.hide("help");
    if (state && !state.over) paused = false;
  }

  function openCheats() {
    cheatsOpen = true;
    paused = true;
    ui.show("cheats");
  }

  function closeCheats() {
    cheatsOpen = false;
    ui.hide("cheats");
    if (state && !state.over) paused = false;
  }

  function applyCheat(kind) {
    if (!state || !state.def || state.over) return;
    state.cheated = true;
    if (kind === "money") state.resources.money += 500;
    else if (kind === "time") state.bonusTime += 30;
    else if (kind === "freeze") state.freeze = !state.freeze;
    else if (kind === "win") {
      state.resources.money = Math.max(state.resources.money, state.def.targetMoney);
      state.over = true;
      state.won = true;
      state.reason = "cheat";
    }
    state.score = computeScore(state.resources, state.buildings);
    render();
    if (state.over) finishLevel();
  }

  function handleUiAction(action) {
    switch (action) {
      case "help": helpOpen ? closeHelp() : openHelp(); break;
      case "help-close": closeHelp(); break;
      case "cheats": cheatsOpen ? closeCheats() : openCheats(); break;
      case "cheats-close": closeCheats(); break;
      case "pause": togglePause(); break;
      case "resume": togglePause(false); break;
      case "restart": restartLevel(); break;
      case "start-level": beginLevel(); break;
      case "exit": onExit(); break;
      default: break;
    }
  }

  function handleKey(event) {
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (event.key === "Escape") {
      if (helpOpen) closeHelp();
      else if (cheatsOpen) closeCheats();
      else if (paused && state && !state.over) togglePause(false);
      return;
    }
    if (event.key === "h" || event.key === "H") { event.preventDefault(); helpOpen ? closeHelp() : openHelp(); return; }
    if (event.key === "c" || event.key === "C") { event.preventDefault(); cheatsOpen ? closeCheats() : openCheats(); return; }
    if (event.key === "p" || event.key === "P") { event.preventDefault(); togglePause(); return; }
    if (event.key === "r" || event.key === "R") { event.preventDefault(); restartLevel(); }
  }

  function submitAction(action) {
    if (paused || !state || state.over) return;
    if (online) {
      if (!room.isHost) {
        room.sendAction(action).catch(console.warn);
        return;
      }
      applySandboxAction(state, action);
      publish();
      return;
    }
    applyCampaignAction(state, action);
    render();
    if (state.over) finishLevel();
  }

  function handleClick(event) {
    const target = event.target;
    const uiBtn = target.closest("[data-ui-action]");
    if (uiBtn) {
      handleUiAction(uiBtn.dataset.uiAction);
      return;
    }
    if (target.closest("[data-exit]")) {
      onExit();
      return;
    }
    const cheatBtn = target.closest("[data-cheat]");
    if (cheatBtn) {
      applyCheat(cheatBtn.dataset.cheat);
      return;
    }
    if (target.closest("[data-next-level]")) {
      showReady(levelNum + 1);
      return;
    }
    if (target.closest("[data-retry-level]")) {
      showReady(levelNum);
      return;
    }
    if (target.closest("[data-restart-level]")) {
      restartLevel();
      return;
    }
    const actionBtn = target.closest("[data-action]");
    if (actionBtn) submitAction({ type: actionBtn.dataset.action });
  }

  function gameTick() {
    if (!state) return;
    if (online && !room.isHost) return;
    const now = Date.now();
    const dt = Math.min((now - state.lastTick) / 1000, 2);
    state.lastTick = now;

    if (state.def) {
      if (paused || state.over) return;
      state.acc = (state.acc || 0) + dt;
      let guard = 0;
      while (state.acc >= 1 && guard++ < 5) {
        state.acc -= 1;
        if (!state.freeze) stepCampaignSecond(state);
        if (state.over) break;
      }
      if (state.over) finishLevel();
      else publish();
    } else if (!paused) {
      stepSandbox(state, dt);
      if (online && room.isHost) publish();
      else render();
    }
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKey);

  if (online) {
    room.onRoom((nextRoom) => {
      roomData = nextRoom;
      render();
    });
    if (room.isHost) {
      state = createSandboxState();
      publish();
      room.onAction((action) => {
        applySandboxAction(state, action);
        publish();
      });
    } else {
      room.onState((nextState) => {
        state = nextState;
        render();
      });
    }
  } else {
    showReady(levelNum);
  }
  tickInterval = setInterval(gameTick, 100);

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
      if (tickInterval) clearInterval(tickInterval);
    },
  };
}

/* Test hooks used by the level-data sanity harness (no DOM needed). */
mount._test = {
  MAX_PREDEFINED, CAMPAIGN_SCHEMA, CAMPAIGN_KEY, LEVELS, COSTS,
  levelFor, generateEndlessLevel,
  simulateReference, rivalReachSecond, rivalMoneyAt,
  buildCost, taxAmount, production, hqMultiplier, makeBuildings, computeScore,
  createCampaignState, stepCampaignSecond, applyCampaignAction,
  loadCampaignProgress, saveCampaignProgress, cleanupLegacyProgress,
};
