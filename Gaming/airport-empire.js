/*
 * Airport Empire - simulation campaign game.
 * 100 handcrafted levels are stored in this file; level 101+ is an endless
 * deterministic generator. Progress lives in airportEmpireCampaignV1.
 */
import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "airport-empire",
  name: "Airport Empire",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Campaign 100 level bandara handcrafted lalu endless dari level 101+: kejar target uang sebelum waktu habis dan sebelum rival menyalip.",
  bg: ["#87CEEB", "#90EE90"],
  bestKey: "airportEmpireBest",
};

/* ============================================================
 * Campaign constants + pure economy rules
 * ============================================================ */

const MAX_PREDEFINED = 100;
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "airportEmpireCampaignV1";
const LEGACY_PROGRESS_KEYS = ["airportEmpireBest", "airportEmpireProgress", "airportEmpireSave", "airportEmpireCampaign"];

const ECON = Object.freeze({
  paxPerRunway: 2,
  paxPerTerminal: 5,
  towerIncome: 10,
  revenuePerPax: 0.5,
  shopBonus: 0.2,
  cost: Object.freeze({ runway: 500, terminal: 1000, shop: 300, tower: 2000 }),
  baseBuildings: Object.freeze({ runway: 1, terminal: 1, shop: 0, tower: 0 }),
});

/* 100 handcrafted levels. Shape (Simulation KPI scenario):
 * { id, name, startMoney, targetMoney, timeLimitSec,
 *   modifiers: { incomeMul, costMul, eventBias },
 *   ai: { skill, aggression }, note }
 * Every targetMoney below is validated by the in-file reference economy
 * bot (simulateReference) at authoring time: target <= 72% of par cash.
 */
const LEVELS = [
{ id:1, name:"Penerbangan Perdana", startMoney:300, targetMoney:1610, timeLimitSec:90, modifiers:{ incomeMul:3, costMul:0.3, eventBias:1 }, ai:{ skill:0.15, aggression:0.65 }, note:"Bandara kecil: Event menguntungkan. Target 1610 dalam 90 dtk." },
  { id:2, name:"Landasan Kedua", startMoney:304, targetMoney:1670, timeLimitSec:91, modifiers:{ incomeMul:3.03, costMul:0.3, eventBias:0.97 }, ai:{ skill:0.16, aggression:0.5 }, note:"Bandara kecil: Event campuran. Target 1670 dalam 91 dtk." },
  { id:3, name:"Terminal Kecil", startMoney:308, targetMoney:1670, timeLimitSec:92, modifiers:{ incomeMul:3.06, costMul:0.31, eventBias:0.94 }, ai:{ skill:0.17, aggression:0.35 }, note:"Bandara kecil: Waspada event merugikan. Target 1670 dalam 92 dtk." },
  { id:4, name:"Toko Pertama", startMoney:312, targetMoney:1700, timeLimitSec:93, modifiers:{ incomeMul:3.09, costMul:0.31, eventBias:0.91 }, ai:{ skill:0.17, aggression:0.7 }, note:"Bandara kecil: Event campuran. Target 1700 dalam 93 dtk." },
  { id:5, name:"Menara Awal", startMoney:316, targetMoney:1720, timeLimitSec:94, modifiers:{ incomeMul:3.12, costMul:0.32, eventBias:0.88 }, ai:{ skill:0.18, aggression:0.55 }, note:"Bandara kecil: Event menguntungkan. Target 1720 dalam 94 dtk." },
  { id:6, name:"Pagi Sibuk", startMoney:320, targetMoney:1790, timeLimitSec:95, modifiers:{ incomeMul:3.15, costMul:0.32, eventBias:0.85 }, ai:{ skill:0.19, aggression:0.4 }, note:"Bandara kecil: Waspada event merugikan. Target 1790 dalam 95 dtk." },
  { id:7, name:"Antrean Penumpang", startMoney:324, targetMoney:1820, timeLimitSec:96, modifiers:{ incomeMul:3.18, costMul:0.32, eventBias:0.82 }, ai:{ skill:0.2, aggression:0.75 }, note:"Bandara kecil: Event campuran. Target 1820 dalam 96 dtk." },
  { id:8, name:"Jam Pulang", startMoney:328, targetMoney:1930, timeLimitSec:97, modifiers:{ incomeMul:3.21, costMul:0.33, eventBias:0.79 }, ai:{ skill:0.21, aggression:0.6 }, note:"Bandara kecil: Event menguntungkan. Target 1930 dalam 97 dtk." },
  { id:9, name:"Modal Terbatas", startMoney:332, targetMoney:1950, timeLimitSec:98, modifiers:{ incomeMul:3.24, costMul:0.33, eventBias:0.76 }, ai:{ skill:0.21, aggression:0.45 }, note:"Bandara kecil: Event menguntungkan. Target 1950 dalam 98 dtk." },
  { id:10, name:"Hari Pertama", startMoney:336, targetMoney:1960, timeLimitSec:99, modifiers:{ incomeMul:3.27, costMul:0.34, eventBias:0.73 }, ai:{ skill:0.22, aggression:0.3 }, note:"Bandara kecil: Event menguntungkan. Target 1960 dalam 99 dtk." },
  { id:11, name:"Ekspansi Landasan", startMoney:340, targetMoney:2030, timeLimitSec:101, modifiers:{ incomeMul:3.3, costMul:0.34, eventBias:0.7 }, ai:{ skill:0.23, aggression:0.65 }, note:"Ekspansi pertama: Event menguntungkan. Target 2030 dalam 101 dtk." },
  { id:12, name:"Terminal Baru", startMoney:344, targetMoney:2070, timeLimitSec:102, modifiers:{ incomeMul:3.33, costMul:0.34, eventBias:0.67 }, ai:{ skill:0.24, aggression:0.5 }, note:"Ekspansi pertama: Event campuran. Target 2070 dalam 102 dtk." },
  { id:13, name:"Toko Bandara", startMoney:348, targetMoney:2090, timeLimitSec:103, modifiers:{ incomeMul:3.36, costMul:0.35, eventBias:0.64 }, ai:{ skill:0.25, aggression:0.35 }, note:"Ekspansi pertama: Waspada event merugikan. Target 2090 dalam 103 dtk." },
  { id:14, name:"Menara Jaga", startMoney:352, targetMoney:2150, timeLimitSec:104, modifiers:{ incomeMul:3.39, costMul:0.35, eventBias:0.61 }, ai:{ skill:0.25, aggression:0.7 }, note:"Ekspansi pertama: Event campuran. Target 2150 dalam 104 dtk." },
  { id:15, name:"Arus Penumpang", startMoney:356, targetMoney:2310, timeLimitSec:105, modifiers:{ incomeMul:3.42, costMul:0.36, eventBias:0.58 }, ai:{ skill:0.26, aggression:0.55 }, note:"Ekspansi pertama: Event menguntungkan. Target 2310 dalam 105 dtk." },
  { id:16, name:"Cuaca Cerah", startMoney:360, targetMoney:2330, timeLimitSec:106, modifiers:{ incomeMul:3.45, costMul:0.36, eventBias:0.55 }, ai:{ skill:0.27, aggression:0.4 }, note:"Ekspansi pertama: Event menguntungkan. Target 2330 dalam 106 dtk." },
  { id:17, name:"Pesawat Malam", startMoney:364, targetMoney:2450, timeLimitSec:107, modifiers:{ incomeMul:3.48, costMul:0.36, eventBias:0.52 }, ai:{ skill:0.28, aggression:0.75 }, note:"Ekspansi pertama: Event menguntungkan. Target 2450 dalam 107 dtk." },
  { id:18, name:"Transit Cepat", startMoney:368, targetMoney:2470, timeLimitSec:108, modifiers:{ incomeMul:3.51, costMul:0.37, eventBias:0.49 }, ai:{ skill:0.29, aggression:0.6 }, note:"Ekspansi pertama: Event menguntungkan. Target 2470 dalam 108 dtk." },
  { id:19, name:"Anggaran Ketat", startMoney:372, targetMoney:2500, timeLimitSec:109, modifiers:{ incomeMul:3.54, costMul:0.37, eventBias:0.46 }, ai:{ skill:0.29, aggression:0.45 }, note:"Ekspansi pertama: Waspada event merugikan. Target 2500 dalam 109 dtk." },
  { id:20, name:"Operator Muda", startMoney:376, targetMoney:2580, timeLimitSec:110, modifiers:{ incomeMul:3.57, costMul:0.38, eventBias:0.43 }, ai:{ skill:0.3, aggression:0.3 }, note:"Ekspansi pertama: Event menguntungkan. Target 2580 dalam 110 dtk." },
  { id:21, name:"Terminal Ramai", startMoney:380, targetMoney:2630, timeLimitSec:111, modifiers:{ incomeMul:3.6, costMul:0.38, eventBias:0.4 }, ai:{ skill:0.31, aggression:0.65 }, note:"Terminal ramai: Event campuran. Target 2630 dalam 111 dtk." },
  { id:22, name:"Dua Landasan", startMoney:384, targetMoney:2690, timeLimitSec:112, modifiers:{ incomeMul:3.63, costMul:0.38, eventBias:0.37 }, ai:{ skill:0.32, aggression:0.5 }, note:"Terminal ramai: Event campuran. Target 2690 dalam 112 dtk." },
  { id:23, name:"Duty Free", startMoney:388, targetMoney:2750, timeLimitSec:113, modifiers:{ incomeMul:3.66, costMul:0.39, eventBias:0.34 }, ai:{ skill:0.33, aggression:0.35 }, note:"Terminal ramai: Event menguntungkan. Target 2750 dalam 113 dtk." },
  { id:24, name:"Menara Tinggi", startMoney:392, targetMoney:2780, timeLimitSec:114, modifiers:{ incomeMul:3.69, costMul:0.39, eventBias:0.31 }, ai:{ skill:0.33, aggression:0.7 }, note:"Terminal ramai: Event campuran. Target 2780 dalam 114 dtk." },
  { id:25, name:"Musim Panas", startMoney:396, targetMoney:2920, timeLimitSec:115, modifiers:{ incomeMul:3.72, costMul:0.4, eventBias:0.28 }, ai:{ skill:0.34, aggression:0.55 }, note:"Terminal ramai: Event menguntungkan. Target 2920 dalam 115 dtk." },
  { id:26, name:"Penumpang VIP", startMoney:400, targetMoney:2950, timeLimitSec:116, modifiers:{ incomeMul:3.75, costMul:0.4, eventBias:0.25 }, ai:{ skill:0.35, aggression:0.4 }, note:"Terminal ramai: Event menguntungkan. Target 2950 dalam 116 dtk." },
  { id:27, name:"Kargo Perdana", startMoney:404, targetMoney:2970, timeLimitSec:117, modifiers:{ incomeMul:3.78, costMul:0.4, eventBias:0.22 }, ai:{ skill:0.36, aggression:0.75 }, note:"Terminal ramai: Waspada event merugikan. Target 2970 dalam 117 dtk." },
  { id:28, name:"Jam Emas", startMoney:408, targetMoney:3000, timeLimitSec:118, modifiers:{ incomeMul:3.81, costMul:0.41, eventBias:0.19 }, ai:{ skill:0.37, aggression:0.6 }, note:"Terminal ramai: Event menguntungkan. Target 3000 dalam 118 dtk." },
  { id:29, name:"Kas Ketat", startMoney:412, targetMoney:3190, timeLimitSec:119, modifiers:{ incomeMul:3.84, costMul:0.41, eventBias:0.16 }, ai:{ skill:0.37, aggression:0.45 }, note:"Terminal ramai: Event menguntungkan. Target 3190 dalam 119 dtk." },
  { id:30, name:"Bandara Regional", startMoney:416, targetMoney:3250, timeLimitSec:120, modifiers:{ incomeMul:3.87, costMul:0.42, eventBias:0.13 }, ai:{ skill:0.38, aggression:0.3 }, note:"Terminal ramai: Waspada event merugikan. Target 3250 dalam 120 dtk." },
  { id:31, name:"Menara Kontrol", startMoney:420, targetMoney:3310, timeLimitSec:122, modifiers:{ incomeMul:3.9, costMul:0.42, eventBias:0.1 }, ai:{ skill:0.39, aggression:0.65 }, note:"Menara kontrol: Waspada event merugikan. Target 3310 dalam 122 dtk." },
  { id:32, name:"Radar Baru", startMoney:424, targetMoney:3430, timeLimitSec:123, modifiers:{ incomeMul:3.93, costMul:0.42, eventBias:0.07 }, ai:{ skill:0.4, aggression:0.5 }, note:"Menara kontrol: Event menguntungkan. Target 3430 dalam 123 dtk." },
  { id:33, name:"Landasan Ketiga", startMoney:428, targetMoney:3460, timeLimitSec:124, modifiers:{ incomeMul:3.96, costMul:0.43, eventBias:0.04 }, ai:{ skill:0.41, aggression:0.35 }, note:"Menara kontrol: Event menguntungkan. Target 3460 dalam 124 dtk." },
  { id:34, name:"Terminal Kedua", startMoney:432, targetMoney:3490, timeLimitSec:125, modifiers:{ incomeMul:3.99, costMul:0.43, eventBias:0.01 }, ai:{ skill:0.41, aggression:0.7 }, note:"Menara kontrol: Event menguntungkan. Target 3490 dalam 125 dtk." },
  { id:35, name:"Toko Berderet", startMoney:436, targetMoney:3680, timeLimitSec:126, modifiers:{ incomeMul:4.02, costMul:0.44, eventBias:-0.02 }, ai:{ skill:0.42, aggression:0.55 }, note:"Menara kontrol: Event menguntungkan. Target 3680 dalam 126 dtk." },
  { id:36, name:"Penerbangan Charter", startMoney:440, targetMoney:3770, timeLimitSec:127, modifiers:{ incomeMul:4.05, costMul:0.44, eventBias:-0.05 }, ai:{ skill:0.43, aggression:0.4 }, note:"Menara kontrol: Event menguntungkan. Target 3770 dalam 127 dtk." },
  { id:37, name:"Cuaca Berubah", startMoney:444, targetMoney:3770, timeLimitSec:128, modifiers:{ incomeMul:4.68, costMul:0.44, eventBias:-0.08 }, ai:{ skill:0.44, aggression:0.75 }, note:"Menara kontrol: Waspada event merugikan. Target 3770 dalam 128 dtk." },
  { id:38, name:"Malam Sibuk", startMoney:448, targetMoney:3940, timeLimitSec:129, modifiers:{ incomeMul:4.11, costMul:0.45, eventBias:-0.11 }, ai:{ skill:0.45, aggression:0.6 }, note:"Menara kontrol: Event menguntungkan. Target 3940 dalam 129 dtk." },
  { id:39, name:"Efisiensi", startMoney:452, targetMoney:3970, timeLimitSec:130, modifiers:{ incomeMul:4.14, costMul:0.45, eventBias:-0.14 }, ai:{ skill:0.45, aggression:0.45 }, note:"Menara kontrol: Waspada event merugikan. Target 3970 dalam 130 dtk." },
  { id:40, name:"Hub Kecil", startMoney:456, targetMoney:4050, timeLimitSec:131, modifiers:{ incomeMul:4.17, costMul:0.46, eventBias:-0.17 }, ai:{ skill:0.46, aggression:0.3 }, note:"Menara kontrol: Event menguntungkan. Target 4050 dalam 131 dtk." },
  { id:41, name:"Musim Liburan", startMoney:460, targetMoney:4310, timeLimitSec:132, modifiers:{ incomeMul:4.2, costMul:0.46, eventBias:-0.2 }, ai:{ skill:0.47, aggression:0.65 }, note:"Musim liburan: Event menguntungkan. Target 4310 dalam 132 dtk." },
  { id:42, name:"Arus Liburan", startMoney:464, targetMoney:4340, timeLimitSec:133, modifiers:{ incomeMul:4.23, costMul:0.46, eventBias:-0.23 }, ai:{ skill:0.48, aggression:0.5 }, note:"Musim liburan: Waspada event merugikan. Target 4340 dalam 133 dtk." },
  { id:43, name:"Kelas Ekonomi", startMoney:468, targetMoney:4380, timeLimitSec:134, modifiers:{ incomeMul:4.26, costMul:0.47, eventBias:-0.26 }, ai:{ skill:0.49, aggression:0.35 }, note:"Musim liburan: Event menguntungkan. Target 4380 dalam 134 dtk." },
  { id:44, name:"Penerbangan Penuh", startMoney:472, targetMoney:4380, timeLimitSec:135, modifiers:{ incomeMul:4.29, costMul:0.47, eventBias:-0.29 }, ai:{ skill:0.49, aggression:0.7 }, note:"Musim liburan: Waspada event merugikan. Target 4380 dalam 135 dtk." },
  { id:45, name:"Diskon Akhir Tahun", startMoney:476, targetMoney:4380, timeLimitSec:136, modifiers:{ incomeMul:4.32, costMul:0.48, eventBias:-0.32 }, ai:{ skill:0.5, aggression:0.55 }, note:"Musim liburan: Waspada event merugikan. Target 4380 dalam 136 dtk." },
  { id:46, name:"Puncak Musim", startMoney:480, targetMoney:4380, timeLimitSec:137, modifiers:{ incomeMul:4.75, costMul:0.48, eventBias:-0.35 }, ai:{ skill:0.51, aggression:0.4 }, note:"Musim liburan: Waspada event merugikan. Target 4380 dalam 137 dtk." },
  { id:47, name:"Antrean Panjang", startMoney:484, targetMoney:4410, timeLimitSec:138, modifiers:{ incomeMul:4.38, costMul:0.48, eventBias:-0.38 }, ai:{ skill:0.52, aggression:0.75 }, note:"Musim liburan: Waspada event merugikan. Target 4410 dalam 138 dtk." },
  { id:48, name:"Layanan Cepat", startMoney:488, targetMoney:4450, timeLimitSec:139, modifiers:{ incomeMul:4.41, costMul:0.49, eventBias:-0.41 }, ai:{ skill:0.53, aggression:0.6 }, note:"Musim liburan: Event menguntungkan. Target 4450 dalam 139 dtk." },
  { id:49, name:"Kembali Sekolah", startMoney:492, targetMoney:4780, timeLimitSec:140, modifiers:{ incomeMul:4.44, costMul:0.49, eventBias:-0.44 }, ai:{ skill:0.53, aggression:0.45 }, note:"Musim liburan: Event menguntungkan. Target 4780 dalam 140 dtk." },
  { id:50, name:"Rekap Musim", startMoney:496, targetMoney:4820, timeLimitSec:141, modifiers:{ incomeMul:4.47, costMul:0.5, eventBias:-0.47 }, ai:{ skill:0.54, aggression:0.3 }, note:"Musim liburan: Waspada event merugikan. Target 4820 dalam 141 dtk." },
  { id:51, name:"Bandara Internasional", startMoney:500, targetMoney:4900, timeLimitSec:143, modifiers:{ incomeMul:4.5, costMul:0.5, eventBias:-0.5 }, ai:{ skill:0.55, aggression:0.65 }, note:"Bandara internasional: Waspada event merugikan. Target 4900 dalam 143 dtk." },
  { id:52, name:"Rute Baru", startMoney:504, targetMoney:4940, timeLimitSec:144, modifiers:{ incomeMul:4.53, costMul:0.5, eventBias:-0.53 }, ai:{ skill:0.56, aggression:0.5 }, note:"Bandara internasional: Waspada event merugikan. Target 4940 dalam 144 dtk." },
  { id:53, name:"Terminal Internasional", startMoney:508, targetMoney:4980, timeLimitSec:145, modifiers:{ incomeMul:4.56, costMul:0.51, eventBias:-0.56 }, ai:{ skill:0.57, aggression:0.35 }, note:"Bandara internasional: Waspada event merugikan. Target 4980 dalam 145 dtk." },
  { id:54, name:"Imigrasi", startMoney:512, targetMoney:5440, timeLimitSec:146, modifiers:{ incomeMul:4.59, costMul:0.51, eventBias:-0.59 }, ai:{ skill:0.57, aggression:0.7 }, note:"Bandara internasional: Event menguntungkan. Target 5440 dalam 146 dtk." },
  { id:55, name:"Duty Free Besar", startMoney:516, targetMoney:5570, timeLimitSec:147, modifiers:{ incomeMul:4.62, costMul:0.52, eventBias:-0.62 }, ai:{ skill:0.58, aggression:0.55 }, note:"Bandara internasional: Waspada event merugikan. Target 5570 dalam 147 dtk." },
  { id:56, name:"Pesawat Jumbo", startMoney:520, targetMoney:5880, timeLimitSec:148, modifiers:{ incomeMul:4.65, costMul:0.52, eventBias:-0.65 }, ai:{ skill:0.59, aggression:0.4 }, note:"Bandara internasional: Event menguntungkan. Target 5880 dalam 148 dtk." },
  { id:57, name:"Kargo Internasional", startMoney:524, targetMoney:6010, timeLimitSec:149, modifiers:{ incomeMul:4.68, costMul:0.52, eventBias:-0.68 }, ai:{ skill:0.6, aggression:0.75 }, note:"Bandara internasional: Waspada event merugikan. Target 6010 dalam 149 dtk." },
  { id:58, name:"Transit Dunia", startMoney:528, targetMoney:6020, timeLimitSec:150, modifiers:{ incomeMul:4.71, costMul:0.53, eventBias:-0.71 }, ai:{ skill:0.61, aggression:0.6 }, note:"Bandara internasional: Event menguntungkan. Target 6020 dalam 150 dtk." },
  { id:59, name:"Jadwal Padat", startMoney:532, targetMoney:6290, timeLimitSec:151, modifiers:{ incomeMul:4.74, costMul:0.53, eventBias:-0.74 }, ai:{ skill:0.61, aggression:0.45 }, note:"Bandara internasional: Event menguntungkan. Target 6290 dalam 151 dtk." },
  { id:60, name:"Hub Internasional", startMoney:536, targetMoney:6340, timeLimitSec:152, modifiers:{ incomeMul:4.77, costMul:0.54, eventBias:-0.77 }, ai:{ skill:0.62, aggression:0.3 }, note:"Bandara internasional: Event menguntungkan. Target 6340 dalam 152 dtk." },
  { id:61, name:"Krisis Cuaca", startMoney:540, targetMoney:6570, timeLimitSec:153, modifiers:{ incomeMul:4.8, costMul:0.54, eventBias:-0.8 }, ai:{ skill:0.63, aggression:0.65 }, note:"Krisis cuaca: Waspada event merugikan. Target 6570 dalam 153 dtk." },
  { id:62, name:"Badai Datang", startMoney:544, targetMoney:6710, timeLimitSec:154, modifiers:{ incomeMul:4.83, costMul:0.54, eventBias:-0.83 }, ai:{ skill:0.64, aggression:0.5 }, note:"Krisis cuaca: Event campuran. Target 6710 dalam 154 dtk." },
  { id:63, name:"Landasan Basah", startMoney:548, targetMoney:6710, timeLimitSec:155, modifiers:{ incomeMul:4.86, costMul:0.55, eventBias:-0.86 }, ai:{ skill:0.65, aggression:0.35 }, note:"Krisis cuaca: Waspada event merugikan. Target 6710 dalam 155 dtk." },
  { id:64, name:"Embun Pagi", startMoney:552, targetMoney:6710, timeLimitSec:156, modifiers:{ incomeMul:4.89, costMul:0.55, eventBias:-0.89 }, ai:{ skill:0.65, aggression:0.7 }, note:"Krisis cuaca: Waspada event merugikan. Target 6710 dalam 156 dtk." },
  { id:65, name:"Angin Kencang", startMoney:556, targetMoney:6860, timeLimitSec:157, modifiers:{ incomeMul:4.92, costMul:0.56, eventBias:-0.92 }, ai:{ skill:0.66, aggression:0.55 }, note:"Krisis cuaca: Event menguntungkan. Target 6860 dalam 157 dtk." },
  { id:66, name:"Kabut Tebal", startMoney:560, targetMoney:6860, timeLimitSec:158, modifiers:{ incomeMul:4.95, costMul:0.56, eventBias:-0.95 }, ai:{ skill:0.67, aggression:0.4 }, note:"Krisis cuaca: Waspada event merugikan. Target 6860 dalam 158 dtk." },
  { id:67, name:"Hujan Deras", startMoney:564, targetMoney:6990, timeLimitSec:159, modifiers:{ incomeMul:4.98, costMul:0.56, eventBias:-0.98 }, ai:{ skill:0.68, aggression:0.75 }, note:"Krisis cuaca: Waspada event merugikan. Target 6990 dalam 159 dtk." },
  { id:68, name:"Pemulihan", startMoney:568, targetMoney:7350, timeLimitSec:160, modifiers:{ incomeMul:5.01, costMul:0.57, eventBias:-1.01 }, ai:{ skill:0.69, aggression:0.6 }, note:"Krisis cuaca: Event campuran. Target 7350 dalam 160 dtk." },
  { id:69, name:"Malam Panjang", startMoney:572, targetMoney:7350, timeLimitSec:161, modifiers:{ incomeMul:5.04, costMul:0.57, eventBias:-1.04 }, ai:{ skill:0.69, aggression:0.45 }, note:"Krisis cuaca: Waspada event merugikan. Target 7350 dalam 161 dtk." },
  { id:70, name:"Cuaca Ekstrem", startMoney:576, targetMoney:7350, timeLimitSec:162, modifiers:{ incomeMul:5.07, costMul:0.58, eventBias:-1.07 }, ai:{ skill:0.7, aggression:0.3 }, note:"Krisis cuaca: Waspada event merugikan. Target 7350 dalam 162 dtk." },
  { id:71, name:"Kota Transit", startMoney:580, targetMoney:7350, timeLimitSec:164, modifiers:{ incomeMul:5.1, costMul:0.58, eventBias:-1.1 }, ai:{ skill:0.71, aggression:0.65 }, note:"Kota transit: Event campuran. Target 7350 dalam 164 dtk." },
  { id:72, name:"Terminal Transit", startMoney:584, targetMoney:7350, timeLimitSec:165, modifiers:{ incomeMul:5.18, costMul:0.58, eventBias:-1.13 }, ai:{ skill:0.72, aggression:0.5 }, note:"Kota transit: Event campuran. Target 7350 dalam 165 dtk." },
  { id:73, name:"Penumpang Transit", startMoney:588, targetMoney:8090, timeLimitSec:166, modifiers:{ incomeMul:5.16, costMul:0.59, eventBias:-1.16 }, ai:{ skill:0.73, aggression:0.35 }, note:"Kota transit: Waspada event merugikan. Target 8090 dalam 166 dtk." },
  { id:74, name:"Koneksi Cepat", startMoney:592, targetMoney:8090, timeLimitSec:167, modifiers:{ incomeMul:5.49, costMul:0.59, eventBias:-1.19 }, ai:{ skill:0.73, aggression:0.7 }, note:"Kota transit: Waspada event merugikan. Target 8090 dalam 167 dtk." },
  { id:75, name:"Jembatan Udara", startMoney:596, targetMoney:8240, timeLimitSec:168, modifiers:{ incomeMul:5.22, costMul:0.6, eventBias:-1.22 }, ai:{ skill:0.74, aggression:0.55 }, note:"Kota transit: Waspada event merugikan. Target 8240 dalam 168 dtk." },
  { id:76, name:"Bandara Kota", startMoney:600, targetMoney:8300, timeLimitSec:169, modifiers:{ incomeMul:5.25, costMul:0.6, eventBias:-1.25 }, ai:{ skill:0.75, aggression:0.4 }, note:"Kota transit: Waspada event merugikan. Target 8300 dalam 169 dtk." },
  { id:77, name:"Arus Metropolitan", startMoney:604, targetMoney:8430, timeLimitSec:170, modifiers:{ incomeMul:5.28, costMul:0.6, eventBias:-1.28 }, ai:{ skill:0.76, aggression:0.75 }, note:"Kota transit: Event menguntungkan. Target 8430 dalam 170 dtk." },
  { id:78, name:"Layanan Premium", startMoney:608, targetMoney:8490, timeLimitSec:171, modifiers:{ incomeMul:5.31, costMul:0.61, eventBias:-1.31 }, ai:{ skill:0.77, aggression:0.6 }, note:"Kota transit: Event menguntungkan. Target 8490 dalam 171 dtk." },
  { id:79, name:"Skala Kota", startMoney:612, targetMoney:8550, timeLimitSec:172, modifiers:{ incomeMul:5.34, costMul:0.61, eventBias:-1.34 }, ai:{ skill:0.77, aggression:0.45 }, note:"Kota transit: Event campuran. Target 8550 dalam 172 dtk." },
  { id:80, name:"Transit Raya", startMoney:616, targetMoney:8680, timeLimitSec:173, modifiers:{ incomeMul:5.37, costMul:0.62, eventBias:-1.37 }, ai:{ skill:0.78, aggression:0.3 }, note:"Kota transit: Waspada event merugikan. Target 8680 dalam 173 dtk." },
  { id:81, name:"Bandara Megah", startMoney:620, targetMoney:8680, timeLimitSec:174, modifiers:{ incomeMul:5.7, costMul:0.62, eventBias:-1.4 }, ai:{ skill:0.79, aggression:0.65 }, note:"Bandara megah: Waspada event merugikan. Target 8680 dalam 174 dtk." },
  { id:82, name:"Terminal Megah", startMoney:624, targetMoney:8680, timeLimitSec:175, modifiers:{ incomeMul:5.78, costMul:0.62, eventBias:-1.43 }, ai:{ skill:0.8, aggression:0.5 }, note:"Bandara megah: Waspada event merugikan. Target 8680 dalam 175 dtk." },
  { id:83, name:"Landasan Utama", startMoney:628, targetMoney:8870, timeLimitSec:176, modifiers:{ incomeMul:5.46, costMul:0.63, eventBias:-1.46 }, ai:{ skill:0.81, aggression:0.35 }, note:"Bandara megah: Waspada event merugikan. Target 8870 dalam 176 dtk." },
  { id:84, name:"Menara Modern", startMoney:632, targetMoney:9210, timeLimitSec:177, modifiers:{ incomeMul:5.49, costMul:0.63, eventBias:-1.49 }, ai:{ skill:0.81, aggression:0.7 }, note:"Bandara megah: Waspada event merugikan. Target 9210 dalam 177 dtk." },
  { id:85, name:"Pusat Perbelanjaan", startMoney:636, targetMoney:9440, timeLimitSec:178, modifiers:{ incomeMul:5.52, costMul:0.64, eventBias:-1.52 }, ai:{ skill:0.82, aggression:0.55 }, note:"Bandara megah: Waspada event merugikan. Target 9440 dalam 178 dtk." },
  { id:86, name:"Lounge Emas", startMoney:640, targetMoney:9850, timeLimitSec:179, modifiers:{ incomeMul:5.55, costMul:0.64, eventBias:-1.55 }, ai:{ skill:0.83, aggression:0.4 }, note:"Bandara megah: Waspada event merugikan. Target 9850 dalam 179 dtk." },
  { id:87, name:"Rute Global", startMoney:644, targetMoney:9920, timeLimitSec:180, modifiers:{ incomeMul:5.58, costMul:0.64, eventBias:-1.58 }, ai:{ skill:0.84, aggression:0.75 }, note:"Bandara megah: Waspada event merugikan. Target 9920 dalam 180 dtk." },
  { id:88, name:"Armada Besar", startMoney:648, targetMoney:10120, timeLimitSec:181, modifiers:{ incomeMul:5.61, costMul:0.65, eventBias:-1.61 }, ai:{ skill:0.85, aggression:0.6 }, note:"Bandara megah: Event menguntungkan. Target 10120 dalam 181 dtk." },
  { id:89, name:"Operasi Maksimal", startMoney:652, targetMoney:10190, timeLimitSec:182, modifiers:{ incomeMul:5.64, costMul:0.65, eventBias:-1.64 }, ai:{ skill:0.85, aggression:0.45 }, note:"Bandara megah: Waspada event merugikan. Target 10190 dalam 182 dtk." },
  { id:90, name:"Bandara Kelas Dunia", startMoney:656, targetMoney:10190, timeLimitSec:183, modifiers:{ incomeMul:5.97, costMul:0.66, eventBias:-1.67 }, ai:{ skill:0.86, aggression:0.3 }, note:"Bandara megah: Waspada event merugikan. Target 10190 dalam 183 dtk." },
  { id:91, name:"Legenda Udara", startMoney:660, targetMoney:11840, timeLimitSec:185, modifiers:{ incomeMul:5.7, costMul:0.66, eventBias:-1.7 }, ai:{ skill:0.87, aggression:0.65 }, note:"Legenda udara: Waspada event merugikan. Target 11840 dalam 185 dtk." },
  { id:92, name:"Rute Legendaris", startMoney:664, targetMoney:11840, timeLimitSec:186, modifiers:{ incomeMul:5.73, costMul:0.66, eventBias:-1.73 }, ai:{ skill:0.88, aggression:0.5 }, note:"Legenda udara: Waspada event merugikan. Target 11840 dalam 186 dtk." },
  { id:93, name:"Sultan Udara", startMoney:668, targetMoney:11840, timeLimitSec:187, modifiers:{ incomeMul:5.76, costMul:0.67, eventBias:-1.76 }, ai:{ skill:0.89, aggression:0.35 }, note:"Legenda udara: Waspada event merugikan. Target 11840 dalam 187 dtk." },
  { id:94, name:"Kekaisaran Langit", startMoney:672, targetMoney:11840, timeLimitSec:188, modifiers:{ incomeMul:5.79, costMul:0.67, eventBias:-1.79 }, ai:{ skill:0.89, aggression:0.7 }, note:"Legenda udara: Waspada event merugikan. Target 11840 dalam 188 dtk." },
  { id:95, name:"Terminal Emas", startMoney:676, targetMoney:11840, timeLimitSec:189, modifiers:{ incomeMul:5.82, costMul:0.68, eventBias:-1.82 }, ai:{ skill:0.9, aggression:0.55 }, note:"Legenda udara: Waspada event merugikan. Target 11840 dalam 189 dtk." },
  { id:96, name:"Landasan Tanpa Henti", startMoney:680, targetMoney:11840, timeLimitSec:190, modifiers:{ incomeMul:5.85, costMul:0.68, eventBias:-1.85 }, ai:{ skill:0.91, aggression:0.4 }, note:"Legenda udara: Waspada event merugikan. Target 11840 dalam 190 dtk." },
  { id:97, name:"Penumpang Tak Terbatas", startMoney:684, targetMoney:11840, timeLimitSec:191, modifiers:{ incomeMul:6.08, costMul:0.68, eventBias:-1.88 }, ai:{ skill:0.92, aggression:0.75 }, note:"Legenda udara: Waspada event merugikan. Target 11840 dalam 191 dtk." },
  { id:98, name:"Puncak Kekayaan", startMoney:688, targetMoney:11960, timeLimitSec:192, modifiers:{ incomeMul:5.91, costMul:0.69, eventBias:-1.91 }, ai:{ skill:0.93, aggression:0.6 }, note:"Legenda udara: Waspada event merugikan. Target 11960 dalam 192 dtk." },
  { id:99, name:"Ujian Terakhir", startMoney:692, targetMoney:12080, timeLimitSec:193, modifiers:{ incomeMul:5.94, costMul:0.69, eventBias:-1.94 }, ai:{ skill:0.93, aggression:0.45 }, note:"Legenda udara: Waspada event merugikan. Target 12080 dalam 193 dtk." },
  { id:100, name:"Legenda Bandara", startMoney:696, targetMoney:12080, timeLimitSec:194, modifiers:{ incomeMul:6.47, costMul:0.7, eventBias:-1.97 }, ai:{ skill:0.94, aggression:0.3 }, note:"Legenda udara: Waspada event merugikan. Target 12080 dalam 194 dtk." },
];

/* ============================================================
 * Pure helpers (shared by gameplay, endless generator and _test)
 * ============================================================ */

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

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function makeBuildings(overrides = {}) {
  return { ...ECON.baseBuildings, ...overrides };
}

function passengerRate(buildings) {
  return buildings.runway * ECON.paxPerRunway + buildings.terminal * ECON.paxPerTerminal;
}

function shopMultiplier(buildings) {
  return 1 + buildings.shop * ECON.shopBonus;
}

function buildCost(kind, buildings, def = null) {
  const costMul = def?.modifiers?.costMul ?? 1;
  let base = 0;
  if (kind === "runway") base = ECON.cost.runway * buildings.runway;
  else if (kind === "terminal") base = ECON.cost.terminal * buildings.terminal;
  else if (kind === "shop") base = ECON.cost.shop * (buildings.shop + 1);
  else if (kind === "tower") base = ECON.cost.tower * (buildings.tower + 1);
  return Math.max(1, Math.round(base * costMul));
}

function collectRevenue(passengers, buildings, def = null) {
  const incomeMul = def?.modifiers?.incomeMul ?? 1;
  return Math.floor(passengers * ECON.revenuePerPax * shopMultiplier(buildings) * incomeMul);
}

/* ---- deterministic event script per level ---- */

const EVENT_DEFS = Object.freeze({
  rush: { label: "Rush penumpang", paxMul: 1.5, incomeMul: 1, duration: 15 },
  strike: { label: "Aksi mogok", paxMul: 0.65, incomeMul: 1, duration: 15 },
  boom: { label: "Musim liburan", paxMul: 1, incomeMul: 1.3, duration: 15 },
  fee: { label: "Biaya perawatan", paxMul: 1, incomeMul: 1, duration: 0 },
});

function levelEvents(def) {
  const rng = mulberry32(((def.id * 2654435761) ^ 0x9e3779b9) >>> 0);
  const count = Math.min(8, 2 + Math.floor((def.id - 1) / 30));
  const bias = def.modifiers?.eventBias ?? 0;
  const goodChance = clamp(0.5 + bias * 0.15, 0.2, 0.8);
  const events = [];
  for (let i = 0; i < count; i++) {
    const at = Math.max(1, Math.round(def.timeLimitSec * (0.15 + rng() * 0.65)));
    const good = rng() < goodChance;
    const type = good ? (rng() < 0.5 ? "rush" : "boom") : (rng() < 0.5 ? "strike" : "fee");
    const amount = type === "fee" ? Math.round(30 + def.id * 6 + rng() * 20) : 0;
    events.push({ at, type, dur: EVENT_DEFS[type].duration, amount });
  }
  return events.sort((a, b) => a.at - b.at);
}

function activeEventEffects(events, second) {
  let paxMul = 1;
  let incomeMul = 1;
  let label = "";
  for (const ev of events) {
    if (second < ev.at || second >= ev.at + ev.dur) continue;
    const spec = EVENT_DEFS[ev.type];
    if (!spec) continue;
    paxMul *= spec.paxMul;
    incomeMul *= spec.incomeMul;
    if (!label) label = spec.label;
  }
  return { paxMul, incomeMul, label };
}

/* ---- reference economy bot (also the solvability oracle) ---- */

function simulateReference(def, options = {}) {
  const buildings = makeBuildings();
  const events = levelEvents(def);
  const target = Math.max(1, Math.floor(options.target ?? def.targetMoney));
  const paybackFactor = options.paybackFactor ?? 1;
  const decisionEvery = Math.max(1, Math.floor(options.decisionEvery ?? 1));
  let money = def.startMoney;
  let passengers = 0;
  let reachAt = null;
  let bestCash = money;

  for (let second = 1; second <= def.timeLimitSec; second++) {
    const effects = activeEventEffects(events, second);
    passengers += passengerRate(buildings) * effects.paxMul;
    money += buildings.tower * ECON.towerIncome * def.modifiers.incomeMul * effects.incomeMul;
    for (const ev of events) {
      if (ev.at === second && ev.type === "fee") money = Math.max(0, money - ev.amount);
    }
    const liquid = money + collectRevenue(passengers, buildings, def);
    if (reachAt === null && liquid >= target) reachAt = second;

    if (second % decisionEvery === 0) {
      const remaining = def.timeLimitSec - second;
      const paxAt = passengerRate(buildings);
      const optionsList = [
        { kind: "runway", cost: buildCost("runway", buildings, def), gain: ECON.paxPerRunway * ECON.revenuePerPax * shopMultiplier(buildings) * def.modifiers.incomeMul },
        { kind: "terminal", cost: buildCost("terminal", buildings, def), gain: ECON.paxPerTerminal * ECON.revenuePerPax * shopMultiplier(buildings) * def.modifiers.incomeMul },
        { kind: "shop", cost: buildCost("shop", buildings, def), gain: paxAt * ECON.revenuePerPax * ECON.shopBonus * def.modifiers.incomeMul },
        { kind: "tower", cost: buildCost("tower", buildings, def), gain: ECON.towerIncome * def.modifiers.incomeMul },
      ];
      let best = null;
      for (const option of optionsList) {
        const payback = option.cost / Math.max(0.001, option.gain);
        if (payback > remaining * paybackFactor) continue;
        if (!best || payback < best.payback) best = { ...option, payback };
      }
      if (best) {
        const collectable = collectRevenue(passengers, buildings, def);
        if (money < best.cost && money + collectable >= best.cost) {
          money += collectable;
          passengers = 0;
        }
        if (money >= best.cost) {
          money -= best.cost;
          buildings[best.kind] += 1;
        }
      }
    }
    bestCash = Math.max(bestCash, money + collectRevenue(passengers, buildings, def));
  }

  const finalCash = Math.floor(money + collectRevenue(passengers, buildings, def));
  return { finalCash, bestCash: Math.floor(bestCash), reachAt, buildings: { ...buildings } };
}

/* Cash if the player never builds anything - used by tests to make sure a
 * level actually rewards managing the airport. */
function hoardCash(def) {
  const events = levelEvents(def);
  let money = def.startMoney;
  for (let second = 1; second <= def.timeLimitSec; second++) {
    const effects = activeEventEffects(events, second);
    money += passengerRate(makeBuildings()) * effects.paxMul * ECON.revenuePerPax * def.modifiers.incomeMul;
    for (const ev of events) {
      if (ev.at === second && ev.type === "fee") money = Math.max(0, money - ev.amount);
    }
  }
  return Math.floor(money);
}

/* ---- rival AI: deterministic pacing opponent driven by ai.skill/aggression ---- */

function rivalReachSecond(def) {
  const skill = clamp(Number(def.ai?.skill) || 0, 0, 1);
  const aggression = clamp(Number(def.ai?.aggression) || 0, 0, 1);
  const pace = clamp(0.995 - skill * 0.04 - aggression * 0.005, 0.9, 0.995);
  return Math.max(5, Math.round(def.timeLimitSec * pace));
}

function rivalMoneyAt(def, second) {
  const reach = rivalReachSecond(def);
  const t = clamp(second / reach, 0, 1);
  const shape = Math.pow(t, 0.8 + (Number(def.ai?.aggression) || 0) * 0.4);
  return Math.round(def.startMoney + (def.targetMoney - def.startMoney) * shape);
}

/* ---- level lookup: static 1-100, generator 101+ ---- */

function levelFor(n) {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  if (num <= MAX_PREDEFINED) return LEVELS[num - 1] || LEVELS[0];
  return generateEndlessLevel(num);
}

function generateEndlessLevel(n) {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(n) || (MAX_PREDEFINED + 1)));
  const k = num - MAX_PREDEFINED;
  const rng = mulberry32(((num * 2654435761) ^ 0x9e3779b9) >>> 0);
  const base = LEVELS[LEVELS.length - 1] || {
    startMoney: 700, targetMoney: 18000, timeLimitSec: 194,
    modifiers: { incomeMul: 6, costMul: 0.7, eventBias: -2 },
    ai: { skill: 0.95, aggression: 0.5 },
  };
  const def = {
    id: num,
    name: `Endless Hub ${k}`,
    startMoney: Math.round(base.startMoney + k * 25),
    targetMoney: Math.max(base.startMoney + 100, Math.round((base.targetMoney * Math.pow(1.06, k)) / 10) * 10),
    timeLimitSec: Math.min(300, base.timeLimitSec + Math.floor(k * 1.5)),
    modifiers: {
      incomeMul: round2(Math.min(9, base.modifiers.incomeMul + k * 0.08)),
      costMul: round2(Math.min(1.1, base.modifiers.costMul + k * 0.005)),
      eventBias: round2(Math.max(-3, base.modifiers.eventBias - k * 0.02)),
    },
    ai: {
      skill: round2(Math.min(1, 0.9 + k * 0.005)),
      aggression: round2(clamp(0.5 + Math.sin(k + rng()) * 0.3, 0.1, 0.9)),
    },
    note: "Skenario endless deterministik: target dan kondisi naik tiap level.",
    endless: true,
  };
  // Keep endless levels solvable with the same par rule as the campaign.
  const ref = simulateReference(def);
  const cap = Math.max(def.startMoney + 100, Math.floor((ref.finalCash * 0.72) / 10) * 10);
  if (def.targetMoney > cap) def.targetMoney = cap;
  return def;
}

/* ---- campaign progress (versioned: legacy random progress is discarded) ---- */

function freshProgress() {
  return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {} };
}

function loadCampaignProgress() {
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
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(progress.unlocked) || 1)),
      bestByLevel: progress.bestByLevel || {},
    }));
  } catch (err) { /* storage blocked */ }
}

function cleanupLegacyProgress() {
  try {
    for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (!key) continue;
      const lower = key.toLowerCase();
      if ((lower.includes("airportempire") || lower.includes("airport-empire")) && key !== CAMPAIGN_KEY) {
        localStorage.removeItem(key);
      }
    }
  } catch (err) { /* storage blocked */ }
}

/* ---- campaign state machine ---- */

function createLevelState(def) {
  return {
    def,
    endless: Boolean(def.endless),
    money: def.startMoney,
    passengers: 0,
    reputation: 10,
    buildings: makeBuildings(),
    events: levelEvents(def).map((ev) => ({ ...ev, fired: false })),
    elapsed: 0,
    bonusTime: 0,
    timeLeft: def.timeLimitSec,
    rivalMoney: def.startMoney,
    activeEvent: "",
    feeFlash: null,
    over: false,
    won: false,
    reason: "",
    cheated: false,
    freeze: false,
    resultShown: false,
    acc: 0,
  };
}

function stepCampaignSecond(state) {
  if (!state || state.over) return;
  const def = state.def;
  state.elapsed += 1;
  state.timeLeft = Math.max(0, def.timeLimitSec + state.bonusTime - state.elapsed);
  const effects = activeEventEffects(state.events, state.elapsed);
  for (const ev of state.events) {
    if (ev.fired || ev.at !== state.elapsed) continue;
    ev.fired = true;
    if (ev.type === "fee") {
      state.money = Math.max(0, state.money - ev.amount);
      state.feeFlash = { amount: ev.amount, until: state.elapsed + 5 };
    }
  }
  state.activeEvent = state.feeFlash && state.elapsed < state.feeFlash.until
    ? `Biaya perawatan -$${state.feeFlash.amount}`
    : effects.label;
  state.passengers += passengerRate(state.buildings) * effects.paxMul;
  state.money += state.buildings.tower * ECON.towerIncome * def.modifiers.incomeMul * effects.incomeMul;
  state.rivalMoney = rivalMoneyAt(def, state.elapsed);
  if (state.money >= def.targetMoney) {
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

function applyEconomyAction(state, action, def = null) {
  if (!state) return false;
  const type = action?.type || "";
  if (type === "collect_revenue") {
    if (state.passengers <= 0) return false;
    state.money += collectRevenue(state.passengers, state.buildings, def);
    state.passengers = 0;
    return true;
  }
  const kind = type.startsWith("build_") ? type.slice(6) : "";
  if (!kind || !(kind in state.buildings)) return false;
  const cost = buildCost(kind, state.buildings, def);
  if (state.money < cost) return false;
  state.money -= cost;
  state.buildings[kind] += 1;
  state.reputation += kind === "terminal" ? 10 : kind === "tower" ? 20 : kind === "runway" ? 5 : 2;
  return true;
}

function applyCampaignAction(state, action) {
  if (!state || state.over) return;
  applyEconomyAction(state, action, state.def);
  if (state.money >= state.def.targetMoney) {
    state.over = true;
    state.won = true;
    state.reason = "target";
  }
}

/* ---- online free-play sandbox (unchanged core loop) ---- */

function createSandboxState() {
  return {
    money: 1000,
    passengers: 0,
    reputation: 10,
    buildings: makeBuildings(),
    acc: 0,
  };
}

function stepSandboxSecond(state) {
  state.passengers += passengerRate(state.buildings);
  state.money += state.buildings.tower * ECON.towerIncome;
}

/* ============================================================
 * Mount
 * ============================================================ */

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  let roomData = room?.room || null;
  let state = null;
  let gameLoopId = null;
  let lastFrame = 0;
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;
  let levelNum = 1;
  let def = null;
  const progress = loadCampaignProgress();
  levelNum = Math.max(1, progress.unlocked || 1);
  cleanupLegacyProgress();

  const ui = createGameShell(root, {
    prefix: "airport-empire",
    category,
    board: { type: "canvas", width: 960, height: 540 },
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "money", label: "MONEY" },
        { key: "target", label: "TARGET" },
        { key: "time", label: "TIME" },
        { key: "rival", label: "RIVAL", priority: "low" },
      ],
      values: { level: "1", money: "$0", target: "$0", time: "--:--", rival: "$0" },
    },
    info: [
      { raw: '<span class="gui-chip">PENUMPANG <b data-hud="pax">0</b></span>' },
      { raw: '<span class="gui-chip">REPUTASI <b data-hud="rep">10</b></span>' },
      { raw: '<span class="gui-chip" data-hud="event">Normal</span>' },
    ],
    controls: [
      { label: "Bangun Runway", action: "build_runway", attrs: ' data-action="build_runway"' },
      { label: "Bangun Terminal", action: "build_terminal", attrs: ' data-action="build_terminal"' },
      { label: "Bangun Shop", action: "build_shop", attrs: ' data-action="build_shop"' },
      { label: "Bangun Tower", action: "build_tower", attrs: ' data-action="build_tower"' },
      { label: "Ambil Pendapatan", action: "collect_revenue", attrs: ' data-action="collect_revenue"' },
    ],
    overlays: {
      ready: {
        title: "Airport Empire",
        tag: "CAMPAIGN",
        body: '<p data-ready-name></p><p data-ready-stats></p><p data-ready-note></p>',
        primary: "Mulai Level",
        primaryAction: "start-level",
      },
      help: {
        title: "Cara Bermain Airport Empire",
        closeLabel: "Tutup",
        closeAction: "help-close",
        wide: true,
        sections: [
          {
            title: "Tujuan",
            paragraphs: [
              "Mode campaign berisi 100 level skenario bandara handcrafted. Setelah level 100, level 101+ memakai generator endless deterministik.",
              "Setiap level punya <b>target uang</b>, batas waktu, modal awal, modifier ekonomi, event, dan rival AI. Capai target sebelum waktu habis dan sebelum rival mencapainya.",
            ],
          },
          {
            title: "Bangunan",
            items: [
              "Runway: menambah kedatangan penumpang per detik.",
              "Terminal: menambah penumpang lebih besar dan reputasi.",
              "Shop: menaikkan nilai pendapatan saat penumpang diuangkan.",
              "Tower: menghasilkan uang pasif tiap detik dan reputasi.",
            ],
          },
          {
            title: "Cara Main",
            items: [
              "Klik tombol bangunan untuk membangun atau meningkatkan levelnya. Biaya naik seiring level bangunan dan modifier level.",
              "Penumpang datang otomatis. Klik 'Ambil Pendapatan' untuk menguangkan penumpang menjadi uang.",
              "Bangun lebih awal biasanya lebih untung, tetapi jangan sampai kehabisan kas sebelum target tercapai.",
              "Event bandara (rush, musim liburan, mogok, biaya perawatan) muncul sesuai skrip level. Rival bergerak menuju target yang sama.",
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

    ui.setChip("pax", Math.floor(state.passengers));
    ui.setChip("rep", state.reputation);
    ui.setChip("event", state.activeEvent || "Normal");

    if (state.def) {
      ui.setChip("level", String(state.def.id));
      ui.setChip("money", formatMoney(state.money));
      ui.setChip("target", formatMoney(state.def.targetMoney));
      ui.setChip("time", formatTime(state.timeLeft));
      ui.setChip("rival", formatMoney(state.rivalMoney));
    } else {
      ui.setChip("level", "Free");
      ui.setChip("money", formatMoney(state.money));
      ui.setChip("target", "-");
      ui.setChip("time", "-");
      ui.setChip("rival", "-");
    }

    const controls = root.querySelectorAll("[data-action]");
    controls.forEach((btn) => {
      const action = btn.dataset.action;
      if (action === "collect_revenue") {
        const revenue = collectRevenue(state.passengers, state.buildings, state.def);
        btn.textContent = `Ambil Pendapatan (+${formatMoney(revenue)})`;
        btn.disabled = state.passengers <= 0 || state.over || paused;
        const readyToWin = Boolean(state.def) && !state.over && state.money + revenue >= state.def.targetMoney;
        btn.classList.toggle("gui-primary", readyToWin);
        return;
      }
      const kind = action.startsWith("build_") ? action.slice(6) : "";
      if (!kind) return;
      const cost = buildCost(kind, state.buildings, state.def);
      const label = kind === "runway" ? "Runway" : kind === "terminal" ? "Terminal" : kind === "shop" ? "Shop" : "Tower";
      btn.textContent = `Bangun ${label} (${formatMoney(cost)})`;
      btn.disabled = state.money < cost || state.over || paused;
    });
  }

  function drawBoard(canvas) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#87CEEB";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#90EE90";
    ctx.fillRect(0, h * 0.6, w, h * 0.4);

    const b = state.buildings;

    ctx.fillStyle = "#555";
    ctx.fillRect(100, 350, 300, 60);
    ctx.fillStyle = "#FFF";
    ctx.font = "bold 20px Arial";
    ctx.textAlign = "center";
    ctx.fillText(`Runway Lv.${b.runway}`, 250, 385);

    ctx.fillStyle = "#4A90E2";
    ctx.fillRect(450, 300, 200, 120);
    ctx.fillStyle = "#FFF";
    ctx.fillText(`Terminal Lv.${b.terminal}`, 550, 365);

    ctx.fillStyle = "#F5A623";
    ctx.fillRect(700, 350, 100, 80);
    ctx.fillStyle = "#FFF";
    ctx.fillText(`Shop Lv.${b.shop}`, 750, 395);

    ctx.fillStyle = "#D0021B";
    ctx.fillRect(850, 250, 60, 180);
    ctx.fillStyle = "#FFF";
    ctx.fillText("Tower", 880, 345);
    ctx.fillText(`Lv.${b.tower}`, 880, 375);

    // Stats panel
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    ctx.fillRect(10, 10, 300, 110);
    ctx.fillStyle = "#FFF";
    ctx.font = "bold 18px Arial";
    ctx.fillText(`Money: ${formatMoney(state.money)}`, 20, 40);
    ctx.fillText(`Passengers: ${Math.floor(state.passengers)}`, 20, 70);
    ctx.fillText(`Reputation: ${state.reputation}`, 20, 100);

    if (!state.def) return;

    // Campaign panel
    const target = state.def.targetMoney;
    const moneyPct = clamp(state.money / target, 0, 1);
    const rivalPct = clamp(state.rivalMoney / target, 0, 1);
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    ctx.fillRect(560, 10, 390, 120);
    ctx.fillStyle = "#FFF";
    ctx.font = "bold 17px Arial";
    ctx.fillText(`Level ${state.def.id} - ${state.def.name}`, 572, 36);
    ctx.font = "15px Arial";
    ctx.fillText(`Target ${formatMoney(target)}   Waktu ${formatTime(state.timeLeft)}`, 572, 60);
    ctx.fillText(`Rival ${formatMoney(state.rivalMoney)}`, 572, 84);
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(572, 96, 360, 10);
    ctx.fillStyle = "#4ade80";
    ctx.fillRect(572, 96, 360 * moneyPct, 10);
    ctx.fillStyle = "rgba(248,113,113,0.8)";
    ctx.fillRect(572, 108, 360 * rivalPct, 5);
    if (state.activeEvent) {
      ctx.fillStyle = state.activeEvent.startsWith("Biaya") ? "#f87171" : "#fde047";
      ctx.font = "bold 14px Arial";
      ctx.fillText(`EVENT: ${state.activeEvent}`, 20, 150);
    }
    if (!state.over && state.money + collectRevenue(state.passengers, state.buildings, state.def) >= target) {
      ctx.fillStyle = "rgba(250,204,21,0.95)";
      ctx.fillRect(280, 470, 400, 40);
      ctx.fillStyle = "#1f2937";
      ctx.font = "bold 18px Arial";
      ctx.textAlign = "center";
      ctx.fillText("AMBIL PENDAPATAN UNTUK MENANG!", 480, 496);
      ctx.textAlign = "left";
    }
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
      if (statsEl) statsEl.textContent = `Target ${formatMoney(def.targetMoney)} - Waktu ${formatTime(def.timeLimitSec)} - Modal ${formatMoney(def.startMoney)}`;
      if (noteEl) noteEl.textContent = `${def.note || ""} Rival diperkirakan finis di detik ${rivalReachSecond(def)}.`.trim();
    }
    ui.show("ready");
    ui.setChip("level", String(def.id));
    ui.setChip("money", formatMoney(def.startMoney));
    ui.setChip("target", formatMoney(def.targetMoney));
    ui.setChip("time", formatTime(def.timeLimitSec));
    ui.setChip("rival", formatMoney(def.startMoney));
    ui.setChip("pax", 0);
    ui.setChip("rep", 10);
    ui.setChip("event", "Normal");
    render();
  }

  function beginLevel() {
    if (!def) showReady(levelNum);
    hideAllOverlays();
    paused = false;
    state = createLevelState(def);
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
    state = createLevelState(def);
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
      progress.bestByLevel[key] = Math.max(Number(progress.bestByLevel[key]) || 0, Math.floor(state.money));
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
        ? `Level ${state.def.id} selesai dengan ${formatMoney(state.money)}.`
        : state.reason === "rival"
          ? "Rival mencapai target lebih dulu. Bangun lebih agresif atau kumpulkan pendapatan lebih awal."
          : state.reason === "time"
            ? "Waktu habis sebelum target tercapai."
            : "Level berakhir.";
    }
    if (statsEl) statsEl.textContent = `Uang ${formatMoney(state.money)} / target ${formatMoney(state.def.targetMoney)} - sisa waktu ${formatTime(state.timeLeft)} - rival ${formatMoney(state.rivalMoney)}`;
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
    if (kind === "money") state.money += 500;
    else if (kind === "time") state.bonusTime += 30;
    else if (kind === "freeze") state.freeze = !state.freeze;
    else if (kind === "win") {
      state.money = Math.max(state.money, state.def.targetMoney);
      state.over = true;
      state.won = true;
      state.reason = "cheat";
    }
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
      applyEconomyAction(state, action);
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
    if (actionBtn) {
      submitAction({ type: actionBtn.dataset.action });
    }
  }

  function gameLoop(timestamp) {
    if (!lastFrame) lastFrame = timestamp;
    const dt = Math.min(2, Math.max(0, (timestamp - lastFrame) / 1000));
    lastFrame = timestamp;
    let stepped = false;

    if (state && !state.over && !paused && !(online && !room.isHost)) {
      state.acc = (state.acc || 0) + dt;
      let guard = 0;
      while (state.acc >= 1 && guard++ < 5) {
        state.acc -= 1;
        if (state.def) {
          if (!state.freeze) stepCampaignSecond(state);
        } else {
          stepSandboxSecond(state);
        }
        stepped = true;
        if (state.over) break;
      }
      if (stepped) publish();
      else render();
      if (state.over && state.def) finishLevel();
    }

    gameLoopId = requestAnimationFrame(gameLoop);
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
        applyEconomyAction(state, action);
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
  gameLoopId = requestAnimationFrame(gameLoop);

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
      if (gameLoopId) cancelAnimationFrame(gameLoopId);
      root.replaceChildren();
    },
  };
}

/* Test hooks used by the level-data sanity harness (no DOM needed). */
mount._test = {
  MAX_PREDEFINED, CAMPAIGN_SCHEMA, CAMPAIGN_KEY, LEVELS, ECON,
  levelFor, generateEndlessLevel, levelEvents, activeEventEffects,
  passengerRate, shopMultiplier, buildCost, collectRevenue,
  simulateReference, hoardCash, rivalReachSecond, rivalMoneyAt,
  createLevelState, stepCampaignSecond, applyCampaignAction,
  loadCampaignProgress, saveCampaignProgress, cleanupLegacyProgress,
};
