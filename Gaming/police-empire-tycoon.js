/*
 * Police Empire - strategy/tycoon.
 *
 * Campaign: 100 level predefined handcrafted (data statis di file ini), lalu
 * level 101+ memakai endless generator deterministik (seeded).
 * Target level = nilai kepolisian (uang + aset petugas/sel), bukan sekadar uang
 * di tangan. Mode room/online tetap memakai alur host-authoritative lama;
 * campaign hanya berjalan solo.
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "police-empire-tycoon",
  name: "Police Empire",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Membangun dan mengelola kantor polisi. Rekrut petugas, bangun sel, tangkap penjahat, dan jaga reputasi kota!",
  bg: ["#1e293b", "#334155"],
  bestKey: "policeEmpireBest",
};

/* =========================================================================
 * CAMPAIGN DATA
 * ========================================================================= */

const CAMPAIGN_KEY = "policeEmpireCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const MAX_PREDEFINED = 100;
const MAX_LEVEL = 9999;
/* Key lama dari versi sandbox/prototype: dibersihkan agar progres acak lama
   tidak bocor ke campaign predefined. */
const LEGACY_KEYS = ["policeEmpireBest", "policeEmpireProgress", "policeEmpireSave"];

const BASE_COSTS = { hire: 500, build: 1000, patrol: 100, upgrade: 2000 };
const BASE_PROCESS_INCOME = 50;
const DEFAULT_MODS = { incomeMul: 1, costMul: 1, crimeBias: 0, eventBias: 0 };
const DEFAULT_AI = { skill: 0, aggression: 0 };

/*
 * LEVELS shape (strategy campaign, per GAME_LEVEL_AUDIT.md), adapted to mekanik game ini:
 * { id, name, startCapital, targetMoney, timeLimitSec,
 *   ai: { skill, aggression }, objective: "networth",
 *   modifiers: { incomeMul, costMul, crimeBias, eventBias }, note }
 *
 * - startCapital   : uang awal level.
 * - targetMoney    : TARGET NILAI kepolisian = uang + nilai aset
 *                    ((officers-2) * harga rekrut + (cells-2) * harga sel).
 * - timeLimitSec   : batas waktu dalam detik simulasi (1 tick = 1 detik).
 * - ai.skill       : tekanan sindikat (0..1) -> pertumbuhan kejahatan ekstra.
 * - ai.aggression  : agresivitas gelombang kejahatan (0..1) -> denda & reputasi.
 * - incomeMul      : pengali pemasukan proses tahanan ($50 * incomeMul).
 * - costMul        : pengali harga semua aksi (rekrut/bangun/patroli/upgrade).
 * - crimeBias      : geseran tingkat kejahatan awal (bisa negatif).
 * - eventBias      : geseran tekanan event acak (positif = lebih berbahaya).
 *
 * Semua target divalidasi dengan reference-bot simulation (lihat _test dan
 * harness Node): targetMoney <= ~75% hasil bot referensi.
 */
const LEVELS = [
  { id:1, name:"Pos Pertama", startCapital:1000, targetMoney:2050, timeLimitSec:60, ai:{skill:0,aggression:0}, objective:"networth", modifiers:{incomeMul:4.4,costMul:0.6,crimeBias:-20,eventBias:-1}, note:"Akademi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:2, name:"Rekrut Pertama", startCapital:1012, targetMoney:2070, timeLimitSec:62, ai:{skill:0.01,aggression:0.01}, objective:"networth", modifiers:{incomeMul:4.38,costMul:0.61,crimeBias:-19,eventBias:-1}, note:"Akademi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:3, name:"Sel Baru", startCapital:1024, targetMoney:2090, timeLimitSec:56, ai:{skill:0.01,aggression:0.02}, objective:"networth", modifiers:{incomeMul:4.66,costMul:0.62,crimeBias:-18,eventBias:-1}, note:"Akademi - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:4, name:"Patroli Malam", startCapital:1036, targetMoney:2110, timeLimitSec:66, ai:{skill:0.02,aggression:0.02}, objective:"networth", modifiers:{incomeMul:4.34,costMul:0.63,crimeBias:-17,eventBias:-1}, note:"Akademi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:5, name:"Kantor Kecil", startCapital:1048, targetMoney:2130, timeLimitSec:68, ai:{skill:0.06,aggression:0.07}, objective:"networth", modifiers:{incomeMul:4.32,costMul:0.64,crimeBias:-6,eventBias:-1}, note:"Akademi - Gelombang kejahatan: tekanan naik." },
  { id:6, name:"Laporan Harian", startCapital:1060, targetMoney:2300, timeLimitSec:70, ai:{skill:0.04,aggression:0.04}, objective:"networth", modifiers:{incomeMul:4.3,costMul:0.65,crimeBias:-15,eventBias:-1}, note:"Akademi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:7, name:"Tahanan Pertama", startCapital:1072, targetMoney:2320, timeLimitSec:72, ai:{skill:0.04,aggression:0.05}, objective:"networth", modifiers:{incomeMul:4.36,costMul:0.7,crimeBias:-14,eventBias:-1}, note:"Akademi - Krisis anggaran: biaya naik, pemasukan sedikit naik." },
  { id:8, name:"Inspektur Kota", startCapital:1084, targetMoney:2340, timeLimitSec:74, ai:{skill:0.05,aggression:0.06}, objective:"networth", modifiers:{incomeMul:4.26,costMul:0.67,crimeBias:-13,eventBias:-1}, note:"Akademi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:9, name:"Anggaran Awal", startCapital:1096, targetMoney:2360, timeLimitSec:76, ai:{skill:0.06,aggression:0.06}, objective:"networth", modifiers:{incomeMul:4.24,costMul:0.68,crimeBias:-12,eventBias:-1}, note:"Akademi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:10, name:"Ujian Akademi", startCapital:1108, targetMoney:2450, timeLimitSec:86, ai:{skill:0.06,aggression:0.07}, objective:"networth", modifiers:{incomeMul:4.22,costMul:0.69,crimeBias:-11,eventBias:-1}, note:"Akademi - Milestone: waktu ekstra, target lebih besar." },
  { id:11, name:"Distrik Tua", startCapital:1150, targetMoney:2470, timeLimitSec:78, ai:{skill:0.06,aggression:0.06}, objective:"networth", modifiers:{incomeMul:4.2,costMul:0.7,crimeBias:-12,eventBias:-1}, note:"Distrik Lama - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:12, name:"Jalan Rusak", startCapital:1162, targetMoney:2500, timeLimitSec:80, ai:{skill:0.07,aggression:0.07}, objective:"networth", modifiers:{incomeMul:4.18,costMul:0.71,crimeBias:-11,eventBias:-1}, note:"Distrik Lama - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:13, name:"Pasar Gelap", startCapital:1174, targetMoney:2520, timeLimitSec:82, ai:{skill:0.07,aggression:0.08}, objective:"networth", modifiers:{incomeMul:4.16,costMul:0.72,crimeBias:-10,eventBias:-1}, note:"Distrik Lama - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:14, name:"Curanmor", startCapital:1186, targetMoney:2540, timeLimitSec:84, ai:{skill:0.08,aggression:0.08}, objective:"networth", modifiers:{incomeMul:4.14,costMul:0.73,crimeBias:-9,eventBias:-1}, note:"Distrik Lama - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:15, name:"Malam Panjang", startCapital:1198, targetMoney:2560, timeLimitSec:86, ai:{skill:0.09,aggression:0.09}, objective:"networth", modifiers:{incomeMul:4.12,costMul:0.74,crimeBias:-8,eventBias:-1}, note:"Distrik Lama - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:16, name:"Kantor Polsek", startCapital:1210, targetMoney:2580, timeLimitSec:88, ai:{skill:0.13,aggression:0.14}, objective:"networth", modifiers:{incomeMul:4.1,costMul:0.75,crimeBias:3,eventBias:-1}, note:"Distrik Lama - Gelombang kejahatan: tekanan naik." },
  { id:17, name:"Tim Kecil", startCapital:1222, targetMoney:2600, timeLimitSec:82, ai:{skill:0.1,aggression:0.11}, objective:"networth", modifiers:{incomeMul:4.23,costMul:0.76,crimeBias:-6,eventBias:-1}, note:"Distrik Lama - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:18, name:"Penjara Penuh", startCapital:1234, targetMoney:2620, timeLimitSec:92, ai:{skill:0.11,aggression:0.12}, objective:"networth", modifiers:{incomeMul:4.06,costMul:0.77,crimeBias:-5,eventBias:-1}, note:"Distrik Lama - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:19, name:"Ronda Warga", startCapital:1246, targetMoney:2640, timeLimitSec:94, ai:{skill:0.12,aggression:0.12}, objective:"networth", modifiers:{incomeMul:4.04,costMul:0.78,crimeBias:-4,eventBias:-1}, note:"Distrik Lama - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:20, name:"Laporan Distrik", startCapital:1258, targetMoney:2800, timeLimitSec:104, ai:{skill:0.12,aggression:0.13}, objective:"networth", modifiers:{incomeMul:4.02,costMul:0.79,crimeBias:-3,eventBias:-1}, note:"Distrik Lama - Milestone: waktu ekstra, target lebih besar." },
  { id:21, name:"Kota Bawah", startCapital:1300, targetMoney:2820, timeLimitSec:92, ai:{skill:0.12,aggression:0.14}, objective:"networth", modifiers:{incomeMul:4,costMul:0.8,crimeBias:-4,eventBias:-1}, note:"Kota Bawah - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:22, name:"Gang Sempit", startCapital:1312, targetMoney:2840, timeLimitSec:94, ai:{skill:0.13,aggression:0.15}, objective:"networth", modifiers:{incomeMul:3.98,costMul:0.81,crimeBias:-3,eventBias:-1}, note:"Kota Bawah - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:23, name:"Sindikat Kecil", startCapital:1324, targetMoney:2860, timeLimitSec:96, ai:{skill:0.13,aggression:0.16}, objective:"networth", modifiers:{incomeMul:3.96,costMul:0.82,crimeBias:-2,eventBias:-1}, note:"Kota Bawah - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:24, name:"Penyergapan", startCapital:1336, targetMoney:2880, timeLimitSec:90, ai:{skill:0.14,aggression:0.16}, objective:"networth", modifiers:{incomeMul:4.09,costMul:0.83,crimeBias:-1,eventBias:-1}, note:"Kota Bawah - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:25, name:"Hari Pasar", startCapital:1348, targetMoney:2900, timeLimitSec:100, ai:{skill:0.15,aggression:0.17}, objective:"networth", modifiers:{incomeMul:3.92,costMul:0.84,crimeBias:0,eventBias:-1}, note:"Kota Bawah - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:26, name:"Sel Penuh", startCapital:1360, targetMoney:2920, timeLimitSec:102, ai:{skill:0.15,aggression:0.18}, objective:"networth", modifiers:{incomeMul:3.9,costMul:0.85,crimeBias:1,eventBias:-1}, note:"Kota Bawah - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:27, name:"Patroli Ganda", startCapital:1372, targetMoney:2940, timeLimitSec:104, ai:{skill:0.19,aggression:0.23}, objective:"networth", modifiers:{incomeMul:3.88,costMul:0.86,crimeBias:12,eventBias:-1}, note:"Kota Bawah - Gelombang kejahatan: tekanan naik." },
  { id:28, name:"Kantor Baru", startCapital:1384, targetMoney:2960, timeLimitSec:106, ai:{skill:0.17,aggression:0.2}, objective:"networth", modifiers:{incomeMul:3.86,costMul:0.87,crimeBias:3,eventBias:-1}, note:"Kota Bawah - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:29, name:"Kasus Besar", startCapital:1396, targetMoney:2980, timeLimitSec:108, ai:{skill:0.18,aggression:0.2}, objective:"networth", modifiers:{incomeMul:3.84,costMul:0.88,crimeBias:4,eventBias:-1}, note:"Kota Bawah - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:30, name:"Evaluasi Kota", startCapital:1408, targetMoney:3040, timeLimitSec:118, ai:{skill:0.18,aggression:0.21}, objective:"networth", modifiers:{incomeMul:3.82,costMul:0.89,crimeBias:5,eventBias:-1}, note:"Kota Bawah - Milestone: waktu ekstra, target lebih besar." },
  { id:31, name:"Gang Marak", startCapital:1450, targetMoney:3060, timeLimitSec:98, ai:{skill:0.18,aggression:0.22}, objective:"networth", modifiers:{incomeMul:4.1,costMul:0.9,crimeBias:4,eventBias:0}, note:"Gang Marak - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:32, name:"Malam Berdarah", startCapital:1462, targetMoney:3080, timeLimitSec:108, ai:{skill:0.19,aggression:0.23}, objective:"networth", modifiers:{incomeMul:3.78,costMul:0.91,crimeBias:5,eventBias:0}, note:"Gang Marak - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:33, name:"Informan", startCapital:1474, targetMoney:3100, timeLimitSec:110, ai:{skill:0.19,aggression:0.24}, objective:"networth", modifiers:{incomeMul:3.84,costMul:0.96,crimeBias:6,eventBias:0}, note:"Gang Marak - Krisis anggaran: biaya naik, pemasukan sedikit naik." },
  { id:34, name:"Razia", startCapital:1486, targetMoney:3120, timeLimitSec:112, ai:{skill:0.2,aggression:0.24}, objective:"networth", modifiers:{incomeMul:3.74,costMul:0.93,crimeBias:7,eventBias:0}, note:"Gang Marak - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:35, name:"Komandan Baru", startCapital:1498, targetMoney:3140, timeLimitSec:114, ai:{skill:0.21,aggression:0.25}, objective:"networth", modifiers:{incomeMul:3.72,costMul:0.94,crimeBias:8,eventBias:0}, note:"Gang Marak - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:36, name:"Gudang Senjata", startCapital:1510, targetMoney:3160, timeLimitSec:116, ai:{skill:0.21,aggression:0.26}, objective:"networth", modifiers:{incomeMul:3.7,costMul:0.95,crimeBias:9,eventBias:0}, note:"Gang Marak - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:37, name:"Perlawanan", startCapital:1522, targetMoney:3180, timeLimitSec:118, ai:{skill:0.22,aggression:0.27}, objective:"networth", modifiers:{incomeMul:3.68,costMul:0.96,crimeBias:10,eventBias:0}, note:"Gang Marak - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:38, name:"Sel Rahasia", startCapital:1534, targetMoney:3200, timeLimitSec:112, ai:{skill:0.23,aggression:0.28}, objective:"networth", modifiers:{incomeMul:3.81,costMul:0.97,crimeBias:11,eventBias:0}, note:"Gang Marak - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:39, name:"Operasi Subuh", startCapital:1546, targetMoney:3220, timeLimitSec:122, ai:{skill:0.24,aggression:0.28}, objective:"networth", modifiers:{incomeMul:3.64,costMul:0.98,crimeBias:12,eventBias:0}, note:"Gang Marak - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:40, name:"Boss Gang", startCapital:1558, targetMoney:3280, timeLimitSec:132, ai:{skill:0.24,aggression:0.29}, objective:"networth", modifiers:{incomeMul:3.62,costMul:0.99,crimeBias:13,eventBias:0}, note:"Gang Marak - Milestone: waktu ekstra, target lebih besar." },
  { id:41, name:"Distrik Metro", startCapital:1600, targetMoney:3300, timeLimitSec:120, ai:{skill:0.24,aggression:0.3}, objective:"networth", modifiers:{incomeMul:3.6,costMul:1,crimeBias:10,eventBias:0}, note:"Distrik Metro - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:42, name:"Jalan Tol", startCapital:1612, targetMoney:3320, timeLimitSec:122, ai:{skill:0.25,aggression:0.31}, objective:"networth", modifiers:{incomeMul:3.58,costMul:1.01,crimeBias:11,eventBias:0}, note:"Distrik Metro - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:43, name:"Kota Sibuk", startCapital:1624, targetMoney:3340, timeLimitSec:124, ai:{skill:0.25,aggression:0.32}, objective:"networth", modifiers:{incomeMul:3.56,costMul:1.02,crimeBias:12,eventBias:0}, note:"Distrik Metro - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:44, name:"Tim Khusus", startCapital:1636, targetMoney:3360, timeLimitSec:126, ai:{skill:0.26,aggression:0.32}, objective:"networth", modifiers:{incomeMul:3.69,costMul:1.03,crimeBias:13,eventBias:0}, note:"Distrik Metro - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:45, name:"Hari Buruk", startCapital:1648, targetMoney:3380, timeLimitSec:120, ai:{skill:0.27,aggression:0.33}, objective:"networth", modifiers:{incomeMul:3.82,costMul:1.04,crimeBias:14,eventBias:0}, note:"Distrik Metro - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:46, name:"Bandar Narkoba", startCapital:1660, targetMoney:3400, timeLimitSec:130, ai:{skill:0.28,aggression:0.34}, objective:"networth", modifiers:{incomeMul:3.58,costMul:1.09,crimeBias:15,eventBias:0}, note:"Distrik Metro - Krisis anggaran: biaya naik, pemasukan sedikit naik." },
  { id:47, name:"Kepung Gudang", startCapital:1672, targetMoney:3420, timeLimitSec:132, ai:{skill:0.28,aggression:0.35}, objective:"networth", modifiers:{incomeMul:3.63,costMul:1.06,crimeBias:16,eventBias:0}, note:"Distrik Metro - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:48, name:"Kongsi Gelap", startCapital:1684, targetMoney:3440, timeLimitSec:134, ai:{skill:0.29,aggression:0.36}, objective:"networth", modifiers:{incomeMul:3.61,costMul:1.07,crimeBias:17,eventBias:0}, note:"Distrik Metro - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:49, name:"Malam Terakhir", startCapital:1696, targetMoney:3460, timeLimitSec:136, ai:{skill:0.33,aggression:0.4}, objective:"networth", modifiers:{incomeMul:3.59,costMul:1.08,crimeBias:28,eventBias:0}, note:"Distrik Metro - Gelombang kejahatan: tekanan naik." },
  { id:50, name:"Setengah Jalan", startCapital:1708, targetMoney:3520, timeLimitSec:146, ai:{skill:0.3,aggression:0.37}, objective:"networth", modifiers:{incomeMul:3.57,costMul:1.09,crimeBias:19,eventBias:0}, note:"Distrik Metro - Milestone: waktu ekstra, target lebih besar." },
  { id:51, name:"Krisis Anggaran", startCapital:1750, targetMoney:3540, timeLimitSec:134, ai:{skill:0.32,aggression:0.4}, objective:"networth", modifiers:{incomeMul:3.55,costMul:1.08,crimeBias:15,eventBias:0}, note:"Krisis - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:52, name:"Gaji Tertunda", startCapital:1762, targetMoney:3560, timeLimitSec:128, ai:{skill:0.33,aggression:0.41}, objective:"networth", modifiers:{incomeMul:3.98,costMul:1.09,crimeBias:16,eventBias:0}, note:"Krisis - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:53, name:"Petugas Lelah", startCapital:1774, targetMoney:3580, timeLimitSec:138, ai:{skill:0.33,aggression:0.42}, objective:"networth", modifiers:{incomeMul:3.81,costMul:1.1,crimeBias:17,eventBias:0}, note:"Krisis - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:54, name:"Serangan Balik", startCapital:1786, targetMoney:3600, timeLimitSec:140, ai:{skill:0.34,aggression:0.42}, objective:"networth", modifiers:{incomeMul:3.64,costMul:1.11,crimeBias:18,eventBias:0}, note:"Krisis - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:55, name:"Sel Retak", startCapital:1798, targetMoney:3620, timeLimitSec:142, ai:{skill:0.35,aggression:0.43}, objective:"networth", modifiers:{incomeMul:3.62,costMul:1.12,crimeBias:19,eventBias:0}, note:"Krisis - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:56, name:"Kerusuhan", startCapital:1810, targetMoney:3640, timeLimitSec:144, ai:{skill:0.35,aggression:0.44}, objective:"networth", modifiers:{incomeMul:3.6,costMul:1.13,crimeBias:20,eventBias:0}, note:"Krisis - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:57, name:"Kota Gelap", startCapital:1822, targetMoney:3660, timeLimitSec:146, ai:{skill:0.36,aggression:0.45}, objective:"networth", modifiers:{incomeMul:3.58,costMul:1.14,crimeBias:21,eventBias:0}, note:"Krisis - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:58, name:"Investasi Besar", startCapital:1834, targetMoney:3680, timeLimitSec:148, ai:{skill:0.37,aggression:0.46}, objective:"networth", modifiers:{incomeMul:3.71,costMul:1.15,crimeBias:22,eventBias:0}, note:"Krisis - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:59, name:"Pemulihan", startCapital:1846, targetMoney:3700, timeLimitSec:142, ai:{skill:0.38,aggression:0.46}, objective:"networth", modifiers:{incomeMul:3.69,costMul:1.16,crimeBias:23,eventBias:0}, note:"Krisis - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:60, name:"Akhir Krisis", startCapital:1858, targetMoney:3760, timeLimitSec:160, ai:{skill:0.38,aggression:0.47}, objective:"networth", modifiers:{incomeMul:3.37,costMul:1.17,crimeBias:24,eventBias:0}, note:"Krisis - Milestone: waktu ekstra, target lebih besar." },
  { id:61, name:"Reformasi", startCapital:1900, targetMoney:3780, timeLimitSec:146, ai:{skill:0.38,aggression:0.46}, objective:"networth", modifiers:{incomeMul:3.5,costMul:0.98,crimeBias:10,eventBias:0}, note:"Reformasi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:62, name:"Akademi Baru", startCapital:1912, targetMoney:3800, timeLimitSec:148, ai:{skill:0.39,aggression:0.47}, objective:"networth", modifiers:{incomeMul:3.63,costMul:0.99,crimeBias:11,eventBias:0}, note:"Reformasi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:63, name:"Teknologi Baru", startCapital:1924, targetMoney:3820, timeLimitSec:150, ai:{skill:0.39,aggression:0.48}, objective:"networth", modifiers:{incomeMul:3.46,costMul:1,crimeBias:12,eventBias:0}, note:"Reformasi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:64, name:"Kamera Kota", startCapital:1936, targetMoney:3840, timeLimitSec:152, ai:{skill:0.4,aggression:0.48}, objective:"networth", modifiers:{incomeMul:3.44,costMul:1.01,crimeBias:13,eventBias:0}, note:"Reformasi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:65, name:"Data Intel", startCapital:1948, targetMoney:3860, timeLimitSec:154, ai:{skill:0.41,aggression:0.49}, objective:"networth", modifiers:{incomeMul:3.57,costMul:1.02,crimeBias:14,eventBias:0}, note:"Reformasi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:66, name:"Tim Digital", startCapital:1960, targetMoney:3880, timeLimitSec:148, ai:{skill:0.42,aggression:0.5}, objective:"networth", modifiers:{incomeMul:3.55,costMul:1.03,crimeBias:15,eventBias:0}, note:"Reformasi - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:67, name:"Pelatihan", startCapital:1972, targetMoney:3900, timeLimitSec:158, ai:{skill:0.42,aggression:0.51}, objective:"networth", modifiers:{incomeMul:3.53,costMul:1.04,crimeBias:16,eventBias:0}, note:"Reformasi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:68, name:"Efisiensi", startCapital:1984, targetMoney:3920, timeLimitSec:160, ai:{skill:0.43,aggression:0.52}, objective:"networth", modifiers:{incomeMul:3.36,costMul:1.05,crimeBias:17,eventBias:0}, note:"Reformasi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:69, name:"Patroli Cerdas", startCapital:1996, targetMoney:3940, timeLimitSec:162, ai:{skill:0.44,aggression:0.52}, objective:"networth", modifiers:{incomeMul:3.49,costMul:1.06,crimeBias:18,eventBias:0}, note:"Reformasi - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:70, name:"Evaluasi Reformasi", startCapital:2008, targetMoney:4000, timeLimitSec:172, ai:{skill:0.44,aggression:0.53}, objective:"networth", modifiers:{incomeMul:3.32,costMul:1.07,crimeBias:19,eventBias:0}, note:"Reformasi - Milestone: waktu ekstra, target lebih besar." },
  { id:71, name:"Underworld", startCapital:2050, targetMoney:4020, timeLimitSec:158, ai:{skill:0.49,aggression:0.59}, objective:"networth", modifiers:{incomeMul:3.65,costMul:1.1,crimeBias:26,eventBias:1}, note:"Underworld - Gelombang kejahatan: tekanan naik." },
  { id:72, name:"Bandar Besar", startCapital:2062, targetMoney:4040, timeLimitSec:160, ai:{skill:0.47,aggression:0.56}, objective:"networth", modifiers:{incomeMul:3.56,costMul:1.15,crimeBias:17,eventBias:1}, note:"Underworld - Krisis anggaran: biaya naik, pemasukan sedikit naik." },
  { id:73, name:"Kartel", startCapital:2074, targetMoney:4060, timeLimitSec:154, ai:{skill:0.47,aggression:0.57}, objective:"networth", modifiers:{incomeMul:3.61,costMul:1.12,crimeBias:18,eventBias:1}, note:"Underworld - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:74, name:"Pengkhianat", startCapital:2086, targetMoney:4080, timeLimitSec:164, ai:{skill:0.48,aggression:0.57}, objective:"networth", modifiers:{incomeMul:3.44,costMul:1.13,crimeBias:19,eventBias:1}, note:"Underworld - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:75, name:"Kota Terkepung", startCapital:2098, targetMoney:4100, timeLimitSec:166, ai:{skill:0.49,aggression:0.58}, objective:"networth", modifiers:{incomeMul:3.57,costMul:1.14,crimeBias:20,eventBias:1}, note:"Underworld - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:76, name:"Sel Super", startCapital:2110, targetMoney:4120, timeLimitSec:168, ai:{skill:0.49,aggression:0.59}, objective:"networth", modifiers:{incomeMul:3.7,costMul:1.15,crimeBias:21,eventBias:1}, note:"Underworld - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:77, name:"Operasi Malam", startCapital:2122, targetMoney:4140, timeLimitSec:170, ai:{skill:0.5,aggression:0.6}, objective:"networth", modifiers:{incomeMul:3.53,costMul:1.16,crimeBias:22,eventBias:1}, note:"Underworld - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:78, name:"Jaringan Gelap", startCapital:2134, targetMoney:4160, timeLimitSec:172, ai:{skill:0.51,aggression:0.61}, objective:"networth", modifiers:{incomeMul:3.51,costMul:1.17,crimeBias:23,eventBias:1}, note:"Underworld - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:79, name:"Pengadilan Bawah", startCapital:2146, targetMoney:4180, timeLimitSec:174, ai:{skill:0.52,aggression:0.61}, objective:"networth", modifiers:{incomeMul:3.49,costMul:1.18,crimeBias:24,eventBias:1}, note:"Underworld - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:80, name:"Bos Underworld", startCapital:2158, targetMoney:4240, timeLimitSec:184, ai:{skill:0.52,aggression:0.62}, objective:"networth", modifiers:{incomeMul:3.47,costMul:1.19,crimeBias:25,eventBias:1}, note:"Underworld - Milestone: waktu ekstra, target lebih besar." },
  { id:81, name:"Perang Kota", startCapital:2200, targetMoney:4260, timeLimitSec:172, ai:{skill:0.56,aggression:0.68}, objective:"networth", modifiers:{incomeMul:3.6,costMul:1.18,crimeBias:21,eventBias:1}, note:"Perang Kota - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:82, name:"Blokade", startCapital:2212, targetMoney:4280, timeLimitSec:174, ai:{skill:0.6,aggression:0.73}, objective:"networth", modifiers:{incomeMul:3.58,costMul:1.19,crimeBias:32,eventBias:1}, note:"Perang Kota - Gelombang kejahatan: tekanan naik." },
  { id:83, name:"Distrik Merah", startCapital:2224, targetMoney:4300, timeLimitSec:176, ai:{skill:0.57,aggression:0.7}, objective:"networth", modifiers:{incomeMul:3.56,costMul:1.2,crimeBias:23,eventBias:1}, note:"Perang Kota - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:84, name:"Tentara Bayaran", startCapital:2236, targetMoney:4320, timeLimitSec:178, ai:{skill:0.58,aggression:0.7}, objective:"networth", modifiers:{incomeMul:3.54,costMul:1.21,crimeBias:24,eventBias:1}, note:"Perang Kota - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:85, name:"Menara Intel", startCapital:2248, targetMoney:4340, timeLimitSec:180, ai:{skill:0.59,aggression:0.71}, objective:"networth", modifiers:{incomeMul:3.45,costMul:1.26,crimeBias:25,eventBias:1}, note:"Perang Kota - Krisis anggaran: biaya naik, pemasukan sedikit naik." },
  { id:86, name:"Serangan Serentak", startCapital:2260, targetMoney:4360, timeLimitSec:182, ai:{skill:0.6,aggression:0.72}, objective:"networth", modifiers:{incomeMul:3.5,costMul:1.23,crimeBias:26,eventBias:1}, note:"Perang Kota - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:87, name:"Kota Terbakar", startCapital:2272, targetMoney:4380, timeLimitSec:176, ai:{skill:0.6,aggression:0.73}, objective:"networth", modifiers:{incomeMul:3.78,costMul:1.24,crimeBias:27,eventBias:1}, note:"Perang Kota - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:88, name:"Pertahanan Akhir", startCapital:2284, targetMoney:4400, timeLimitSec:186, ai:{skill:0.61,aggression:0.74}, objective:"networth", modifiers:{incomeMul:3.61,costMul:1.25,crimeBias:28,eventBias:1}, note:"Perang Kota - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:89, name:"Gencatan Senjata", startCapital:2296, targetMoney:4420, timeLimitSec:188, ai:{skill:0.62,aggression:0.74}, objective:"networth", modifiers:{incomeMul:3.59,costMul:1.26,crimeBias:29,eventBias:1}, note:"Perang Kota - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:90, name:"Jenderal", startCapital:2308, targetMoney:4480, timeLimitSec:198, ai:{skill:0.62,aggression:0.75}, objective:"networth", modifiers:{incomeMul:3.57,costMul:1.27,crimeBias:30,eventBias:1}, note:"Perang Kota - Milestone: waktu ekstra, target lebih besar." },
  { id:91, name:"Legenda", startCapital:2350, targetMoney:4500, timeLimitSec:188, ai:{skill:0.66,aggression:0.8}, objective:"networth", modifiers:{incomeMul:3.55,costMul:1.24,crimeBias:26,eventBias:2}, note:"Legenda - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:92, name:"Empire Pertama", startCapital:2362, targetMoney:4520, timeLimitSec:190, ai:{skill:0.67,aggression:0.81}, objective:"networth", modifiers:{incomeMul:3.38,costMul:1.25,crimeBias:27,eventBias:2}, note:"Legenda - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:93, name:"Kekuatan Besar", startCapital:2374, targetMoney:4540, timeLimitSec:192, ai:{skill:0.7,aggression:0.86}, objective:"networth", modifiers:{incomeMul:3.66,costMul:1.26,crimeBias:38,eventBias:2}, note:"Legenda - Gelombang kejahatan: tekanan naik." },
  { id:94, name:"Tahta Kota", startCapital:2386, targetMoney:4560, timeLimitSec:186, ai:{skill:0.68,aggression:0.82}, objective:"networth", modifiers:{incomeMul:3.64,costMul:1.27,crimeBias:29,eventBias:2}, note:"Legenda - Rush: waktu pendek tapi pemasukan tinggi." },
  { id:95, name:"Malam Mahkota", startCapital:2398, targetMoney:4580, timeLimitSec:196, ai:{skill:0.69,aggression:0.83}, objective:"networth", modifiers:{incomeMul:3.62,costMul:1.28,crimeBias:30,eventBias:2}, note:"Legenda - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:96, name:"Sel Emas", startCapital:2410, targetMoney:4600, timeLimitSec:198, ai:{skill:0.7,aggression:0.84}, objective:"networth", modifiers:{incomeMul:3.6,costMul:1.29,crimeBias:31,eventBias:2}, note:"Legenda - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:97, name:"Pasukan Elit", startCapital:2422, targetMoney:4620, timeLimitSec:200, ai:{skill:0.7,aggression:0.85}, objective:"networth", modifiers:{incomeMul:3.43,costMul:1.3,crimeBias:32,eventBias:2}, note:"Legenda - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:98, name:"Akhir Zaman", startCapital:2434, targetMoney:4640, timeLimitSec:202, ai:{skill:0.71,aggression:0.86}, objective:"networth", modifiers:{incomeMul:3.64,costMul:1.35,crimeBias:33,eventBias:2}, note:"Legenda - Krisis anggaran: biaya naik, pemasukan sedikit naik." },
  { id:99, name:"Puncak Kekuasaan", startCapital:2446, targetMoney:4660, timeLimitSec:204, ai:{skill:0.72,aggression:0.86}, objective:"networth", modifiers:{incomeMul:3.54,costMul:1.32,crimeBias:34,eventBias:2}, note:"Legenda - Kurangi kejahatan, isi sel, proses tahanan untuk menaikkan nilai." },
  { id:100, name:"Polisi Legendaris", startCapital:2458, targetMoney:4720, timeLimitSec:214, ai:{skill:0.72,aggression:0.87}, objective:"networth", modifiers:{incomeMul:3.67,costMul:1.33,crimeBias:35,eventBias:2}, note:"Legenda - Milestone: waktu ekstra, target lebih besar." },
];

/* Deterministic RNG: dipakai generator endless dan simulasi solo per level. */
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

function levelSeed(id) {
  return ((id * 2654435761) ^ 0x9e3779b9) >>> 0;
}

const ENDLESS_NAMES_A = ["Distrik", "Kota", "Brigade", "Markas", "Patroli", "Operasi", "Sektor", "Kompi"];
const ENDLESS_NAMES_B = ["Emas", "Baja", "Fajar", "Malam", "Besar", "Baru", "Pusat", "Akhir"];
const ENDLESS_NOTES = [
  "Target par-budget: bangun kapasitas lebih awal, lalu kumpulkan nilai.",
  "Kejahatan tinggi: jaga patroli agar reputasi tidak jatuh.",
  "Biaya tinggi: beli petugas dan sel hanya saat benar-benar perlu.",
  "Pemasukan besar: kejar target sebelum waktu habis.",
];

function cloneLevel(def) {
  return { ...def, ai: { ...def.ai }, modifiers: { ...def.modifiers } };
}

/* Endless 101+: deterministik dari nomor level. Parameter dan target memakai
   kurva par-budget konservatif yang sudah divalidasi reference bot. */
function generateEndlessLevel(n) {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(n) || MAX_PREDEFINED + 1));
  const k = num - MAX_PREDEFINED;
  const rnd = mulberry32(((num * 2654435761) ^ 0x9e3779b9) >>> 0);
  const timeLimitSec = Math.min(300, 214 + Math.floor(k * 0.5) + Math.floor(rnd() * 5));
  const startCapital = Math.min(8000, 2458 + (k - 1) * 12);
  const incomeMul = +Math.max(2.5, 3.65 - Math.min(0.35, k * 0.006) + (rnd() * 0.06 - 0.03)).toFixed(2);
  const costMul = +Math.min(1.42, 1.24 + Math.min(0.12, k * 0.001) + rnd() * 0.02).toFixed(2);
  const crimeBias = Math.min(36, 32 + Math.floor(k * 0.15));
  const eventBias = Math.min(4, 2 + Math.floor(k / 15));
  const skill = +Math.min(0.75, 0.68 + k * 0.0005).toFixed(2);
  const aggression = +Math.min(0.9, 0.84 + k * 0.0004).toFixed(2);
  const targetMoney = Math.min(startCapital + 2600, 4720 + (k - 1) * 6);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  return {
    id: num,
    name: `${pick(ENDLESS_NAMES_A)} ${pick(ENDLESS_NAMES_B)} #${num}`,
    startCapital,
    targetMoney,
    timeLimitSec,
    ai: { skill, aggression },
    objective: "networth",
    modifiers: { incomeMul, costMul, crimeBias, eventBias },
    note: `${pick(ENDLESS_NOTES)} Skenario endless seeded.`,
    endless: true,
  };
}

function levelFor(n) {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  if (num <= MAX_PREDEFINED) return cloneLevel(LEVELS[num - 1]);
  return generateEndlessLevel(num);
}

function levelLabel(n) {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  return num <= MAX_PREDEFINED ? `Level ${num}/${MAX_PREDEFINED}` : `Endless ${num - MAX_PREDEFINED} (Lv ${num})`;
}

/* ---------------- campaign progress (versioned) ---------------- */

function freshCampaign() {
  return { version: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {}, bestValue: 0 };
}

function loadCampaign() {
  try {
    for (const key of LEGACY_KEYS) localStorage.removeItem(key);
  } catch (_) { /* localStorage tidak tersedia */ }
  try {
    const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
    if (raw && raw.version === CAMPAIGN_SCHEMA) {
      return {
        version: CAMPAIGN_SCHEMA,
        unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
        bestByLevel: raw.bestByLevel && typeof raw.bestByLevel === "object" ? raw.bestByLevel : {},
        bestValue: Math.max(0, Math.floor(Number(raw.bestValue) || 0)),
      };
    }
  } catch (_) { /* data rusak -> mulai baru */ }
  return freshCampaign();
}

function saveCampaign(campaign) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      version: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(campaign.unlocked) || 1))),
      bestByLevel: campaign.bestByLevel || {},
      bestValue: Math.max(0, Math.floor(Number(campaign.bestValue) || 0)),
    }));
  } catch (_) { /* abaikan */ }
}

/* Internal untuk pengecekan data di Node (tanpa DOM). */
export const _test = {
  LEVELS, levelFor, generateEndlessLevel, levelLabel,
  CAMPAIGN_KEY, CAMPAIGN_SCHEMA, MAX_PREDEFINED, MAX_LEVEL,
  BASE_COSTS, BASE_PROCESS_INCOME, DEFAULT_MODS, DEFAULT_AI, levelSeed, mulberry32,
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
  let tickInterval = null;
  let campaign = loadCampaign();
  let campaignLevel = Math.max(1, campaign.unlocked || 1);
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;
  let rng = mulberry32(levelSeed(1));

  function makeOnlineState() {
    return {
      level: 0,
      levelName: "Online",
      def: null,
      endless: false,
      money: 1000,
      day: 1,
      tick: 0,
      officers: 2,
      cells: 2,
      reputation: 50,
      prisoners: 0,
      crimeRate: 30,
      messages: ["Selamat datang di Police Station Empire!"],
      phase: "online",
      result: null,
      cheated: false,
    };
  }

  function makeCampaignState(def) {
    return {
      level: def.id,
      levelName: def.name,
      def,
      endless: Boolean(def.endless),
      money: def.startCapital,
      day: 1,
      tick: 0,
      officers: 2,
      cells: 2,
      reputation: 50,
      prisoners: 0,
      crimeRate: Math.max(0, Math.min(100, 30 + (def.modifiers.crimeBias || 0))),
      messages: [`Level ${def.id}: ${def.name}`, def.note],
      phase: "play",
      result: null,
      cheated: false,
    };
  }

  const ui = createGameShell(root, {
    prefix: "police-empire",
    category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "value", label: "NILAI" },
        { key: "target", label: "TARGET" },
        { key: "day", label: "HARI" },
        { key: "best", label: "PROGRES", priority: "low" },
      ],
    },
    info: [
      { key: "money", label: "UANG" },
      { key: "officers", label: "PETUGAS" },
      { key: "cells", label: "SEL" },
      { key: "prisoners", label: "TAHANAN" },
      { key: "reputation", label: "REPUTASI" },
      { key: "crime", label: "KEJAHATAN" },
      { key: "levelname" },
    ],
    controls: [
      { label: "Rekrut Petugas ($500)", attrs: ' data-action="hire" title="Tambah kapasitas proses tahanan"' },
      { label: "Bangun Sel ($1000)", attrs: ' data-action="build" title="Tambah kapasitas tahanan"' },
      { label: "Patroli ($100)", attrs: ' data-action="patrol" title="Tangkap penjahat dan turunkan kejahatan"' },
      { label: "Upgrade Peralatan ($2000)", attrs: ' data-action="upgrade" title="Naikkan reputasi"' },
    ],
    board: { type: "canvas", width: 960, height: 540 },
    overlays: {
      over: {
        title: '<span data-over-title>Level selesai</span>',
        body: '<p data-over-reason></p><p data-over-score></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" data-over-note></span>' +
          '<button class="gui-btn gui-primary" type="button" data-act="next" data-nextbtn hidden>Level Berikutnya</button>' +
          '<button class="gui-btn" type="button" data-act="retry" data-retrybtn>Ulangi Level</button>' +
          '<button class="gui-btn" type="button" data-exit>Keluar</button></div>',
      },
      pause: { title: "Jeda", primary: "Lanjut", primaryAction: "resume" },
      help: {
        title: "Cara Bermain",
        closeLabel: "Tutup",
        closeAction: "help-close",
        wide: true,
        sections: [
          {
            title: "Tujuan",
            paragraphs: [
              "Campaign: 100 level skenario kepolisian handcrafted, lalu level 101+ endless (generator seeded).",
              "Capai <b>target nilai</b> sebelum batas waktu habis dan sebelum reputasi jatuh ke 0. Nilai = uang + aset petugas dan sel.",
            ],
          },
          {
            title: "Aksi",
            items: [
              "Rekrut Petugas: menambah kapasitas pemrosesan tahanan per hari.",
              "Bangun Sel: menambah kapasitas tahanan yang bisa ditahan.",
              "Patroli: menurunkan kejahatan, menangkap penjahat, dan menaikkan reputasi.",
              "Upgrade Peralatan: menaikkan reputasi secara signifikan.",
            ],
          },
          {
            title: "Ekonomi",
            items: [
              "Setiap hari (10 detik) tahanan diproses: $50 x pengali pemasukan level per tahanan.",
              "Tahanan berasal dari patroli dan event acak; sel penuh menghambat penangkapan.",
              "Petugas dan sel tetap dihitung sebagai nilai aset, jadi investasi tidak hilang dari target.",
              "Kejahatan naik tiap 5 detik. Jika melewati 70%, gelombang kejahatan bisa mendenda dan menurunkan reputasi.",
            ],
          },
          {
            title: "Campaign & Progres",
            items: [
              "Progres disimpan di key berversi <code>policeEmpireCampaignV1</code>; level tertinggi yang terbuka otomatis dilanjutkan.",
              "Menang dengan adil membuka level berikutnya. Level 100 membuka endless 101+.",
              "Cheat menandai level tidak sah: hasil tidak membuka progres.",
              "Mode online/room tetap tersedia tanpa campaign: mainkan sandbox bersama seperti sebelumnya.",
            ],
          },
          {
            title: "Tips",
            items: [
              "Bangun kapasitas lebih awal: pemasukan hanya dari tahanan yang diproses.",
              "Jaga sisa uang untuk patroli; jangan belanjakan semuanya ke petugas.",
              "Kejahatan tinggi: patroli lebih sering sebelum gelombang datang.",
            ],
          },
        ],
        note: "Tekan H untuk membuka lagi",
        primary: "Mengerti",
        primaryAction: "help-close",
      },
      cheats: {
        title: "Cheat",
        closeLabel: "Tutup",
        closeAction: "cheats-close",
        cardActions: [
          { key: "cheat", value: "money", label: "+$1000", hint: "TAMBAH" },
          { key: "cheat", value: "time", label: "+30 detik", hint: "WAKTU" },
          { key: "cheat", value: "win", label: "Menang instan", hint: "MENANG" },
        ],
        note: "Cheat menandai level tidak sah - progres campaign tidak terbuka.",
      },
    },
  });

  const canvas = ui.canvas;

  /* ---------------- state helpers ---------------- */

  function currentMods() {
    return (state && state.def && state.def.modifiers) || DEFAULT_MODS;
  }

  function currentAi() {
    return (state && state.def && state.def.ai) || DEFAULT_AI;
  }

  function actionCost(type) {
    return Math.round((BASE_COSTS[type] || 0) * (currentMods().costMul ?? 1));
  }

  function netWorth() {
    if (!state) return 0;
    if (!state.def) return state.money;
    const hireCost = actionCost("hire");
    const buildCost = actionCost("build");
    return state.money + (state.officers - 2) * hireCost + (state.cells - 2) * buildCost;
  }

  function rand() {
    return state && state.def ? rng() : Math.random();
  }

  function isFrozen() {
    return paused || helpOpen || cheatsOpen;
  }

  function addMessage(msg) {
    if (!state) return;
    state.messages.unshift(msg);
    if (state.messages.length > 5) state.messages.pop();
  }

  /* ---------------- render ---------------- */

  function render() {
    if (!canvas || !state) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;

    // Background
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    for (let i = 0; i <= w; i += 48) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
    }
    for (let i = 0; i <= h; i += 48) {
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }

    // Draw Cells
    ctx.fillStyle = "#475569";
    for (let i = 0; i < state.cells; i++) {
      const col = i % 6;
      const row = Math.floor(i / 6);
      const x = 40 + col * 80;
      const y = 40 + row * 80;

      ctx.fillRect(x, y, 70, 70);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 70, 70);

      // Bars
      ctx.beginPath();
      ctx.moveTo(x + 15, y); ctx.lineTo(x + 15, y + 70);
      ctx.moveTo(x + 35, y); ctx.lineTo(x + 35, y + 70);
      ctx.moveTo(x + 55, y); ctx.lineTo(x + 55, y + 70);
      ctx.stroke();
    }

    // Draw Officers (Desks)
    ctx.fillStyle = "#3b82f6";
    for (let i = 0; i < state.officers; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = w - 60 - col * 90;
      const y = 40 + row * 90;

      ctx.fillRect(x, y, 60, 40);
      ctx.fillStyle = "#fbbf24"; // Officer head
      ctx.beginPath();
      ctx.arc(x + 30, y - 10, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3b82f6"; // reset
    }

    // Draw Prisoners as red dots
    ctx.fillStyle = "#f87171";
    for (let i = 0; i < state.prisoners; i++) {
      const col = i % 8;
      const row = Math.floor(i / 8);
      const x = w / 2 - 150 + col * 40;
      const y = h / 2 + 50 + row * 40;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // Messages (bottom left)
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(10, h - 110, 320, 100);
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1;
    ctx.strokeRect(10, h - 110, 320, 100);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "13px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    state.messages.slice(0, 4).forEach((msg, i) => {
      const line = msg.length > 40 ? msg.slice(0, 39) + "\u2026" : msg;
      ctx.fillText(`> ${line}`, 20, h - 90 + i * 22);
    });

    // Target progress (bottom right)
    if (state.def) {
      const value = netWorth();
      const pct = Math.max(0, Math.min(1, value / state.def.targetMoney));
      const bw = 300;
      const bh = 22;
      const bx = w - bw - 20;
      const by = h - 44;
      ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = pct >= 1 ? "#22c55e" : "#3b82f6";
      ctx.fillRect(bx, by, bw * pct, bh);
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "12px monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`NILAI $${value} / $${state.def.targetMoney}`, bx + 8, by + bh / 2 + 1);
      ctx.textAlign = "right";
      ctx.fillText(`Sisa ${Math.max(0, state.def.timeLimitSec - state.tick)}s`, bx + bw - 8, by - 10);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
  }

  function renderHud() {
    const def = state && state.def;
    const levelNum = state ? state.level : campaignLevel;
    ui.setChip("level", online ? "ONLINE" : (levelNum <= MAX_PREDEFINED ? levelNum + "/" + MAX_PREDEFINED : levelNum + "+"));
    ui.setChip("value", "$" + (state ? netWorth() : 0));
    ui.setChip("target", def ? "$" + def.targetMoney : "ONLINE");
    ui.setChip("day", state ? (def ? "Hari " + Math.min(state.day, Math.ceil(def.timeLimitSec / 10)) + "/" + Math.ceil(def.timeLimitSec / 10) : "Hari " + state.day) : "0");
    ui.setChip("best", "Lv " + campaign.unlocked);
    ui.setChip("money", state ? "$" + state.money : "$0");
    ui.setChip("officers", state ? state.officers + " Orang" : "0");
    ui.setChip("cells", state ? state.cells + " Unit" : "0");
    ui.setChip("prisoners", state ? state.prisoners + " / " + state.cells : "0");
    ui.setChip("reputation", state ? state.reputation + "%" : "0%");
    ui.setChip("crime", state ? state.crimeRate + "%" : "0%");
    ui.setChip("levelname", online ? "Room online" : (def ? def.name : "-"));

    const setControl = (action, label, disabled) => {
      const btn = root.querySelector(`[data-action="${action}"]`);
      if (!btn) return;
      btn.textContent = label;
      btn.disabled = Boolean(disabled);
    };
    const money = state ? state.money : 0;
    setControl("hire", `Rekrut Petugas ($${actionCost("hire")})`, money < actionCost("hire"));
    setControl("build", `Bangun Sel ($${actionCost("build")})`, money < actionCost("build"));
    setControl("patrol", `Patroli ($${actionCost("patrol")})`, money < actionCost("patrol"));
    setControl("upgrade", `Upgrade Peralatan ($${actionCost("upgrade")})`, money < actionCost("upgrade"));

    const overTitle = root.querySelector("[data-over-title]");
    const overReason = root.querySelector("[data-over-reason]");
    const overScore = root.querySelector("[data-over-score]");
    const overNote = root.querySelector("[data-over-note]");
    const nextBtn = root.querySelector("[data-nextbtn]");
    if (state && state.result) {
      const r = state.result;
      const cheatWin = r.reason === "cheat";
      if (overTitle) {
        overTitle.textContent = r.win ? (cheatWin ? "Level selesai (cheat)" : "Level selesai!") : (r.reason === "reputation" ? "Reputasi hancur" : "Waktu habis");
        overTitle.style.color = r.win ? "#16a34a" : "#dc2626";
      }
      if (overReason) {
        overReason.textContent = r.win
          ? (cheatWin ? "Target tercapai lewat cheat." : "Target $" + state.def.targetMoney + " tercapai dalam " + state.tick + " detik.")
          : r.reason === "reputation"
            ? "Reputasi mencapai 0. Patroli lebih sering dan bangun kantor untuk menaikkan reputasi."
            : "Kamu mengumpulkan nilai $" + r.value + " dari target $" + state.def.targetMoney + ". Coba bangun kapasitas lebih awal.";
      }
      if (overScore) overScore.textContent = `${levelLabel(state.level)} - ${state.levelName} - sisa ${Math.max(0, state.def.timeLimitSec - state.tick)}s - nilai $${r.value}`;
      if (overNote) overNote.textContent = r.win && !state.cheated ? "Progres tersimpan: level " + campaign.unlocked + " terbuka." : "Belum ada progres baru dari level ini.";
      if (nextBtn) {
        nextBtn.hidden = !(r.win && !state.cheated);
        nextBtn.textContent = state.level >= MAX_PREDEFINED ? "Next endless" : "Level Berikutnya";
      }
    }
  }

  function renderOverlays() {
    const setHidden = (name, hidden) => {
      const node = ui.overlay(name);
      if (node) node.hidden = hidden;
    };
    setHidden("help", !helpOpen);
    setHidden("cheats", !cheatsOpen);
    setHidden("pause", !paused);
    const overVisible = Boolean(state && state.phase === "over" && !helpOpen && !cheatsOpen && !paused);
    setHidden("over", !overVisible);
  }

  function publish() {
    render();
    renderOverlays();
    renderHud();
    if (online && room.isHost) {
      room.publishState(state).catch(console.warn);
    }
  }

  /* ---------------- simulation ---------------- */

  function startGameLoop() {
    if (tickInterval) clearInterval(tickInterval);
    tickInterval = setInterval(tick, 1000);
  }

  function tick() {
    if (!state || isFrozen()) return;
    if (state.phase !== "play" && state.phase !== "online") return;

    state.tick++;
    const mods = currentMods();
    const ai = currentAi();

    // Daily processing (setiap 10 tick = 1 hari)
    if (state.tick % 10 === 0) {
      state.day = Math.floor(state.tick / 10) + 1;
      const processed = Math.min(state.prisoners, Math.max(1, Math.floor(state.officers / 2)));
      if (processed > 0) {
        state.prisoners -= processed;
        const income = Math.round(processed * BASE_PROCESS_INCOME * (mods.incomeMul ?? 1));
        state.money += income;
        state.reputation = Math.min(100, state.reputation + 1);
        addMessage(`Memproses ${processed} tahanan. +$${income}`);
      }
    }

    // Crime rate naturally increases (skill = tekanan sindikat)
    if (state.tick % 5 === 0) {
      let inc = 1;
      if (rand() < (ai.skill || 0) * 0.75) inc += 1;
      state.crimeRate = Math.min(100, state.crimeRate + inc);
    }

    // Random events
    if (state.tick % 20 === 0) {
      const waveChance = Math.max(0.1, Math.min(0.8, 0.5 - 0.25 * (ai.aggression || 0) + 0.1 * (mods.eventBias || 0)));
      if (state.crimeRate > 70 && rand() < waveChance) {
        const fine = 100 + Math.round(200 * (ai.aggression || 0));
        const repLoss = 3 + Math.round(6 * (ai.aggression || 0));
        state.money = Math.max(0, state.money - fine);
        state.reputation = Math.max(0, state.reputation - repLoss);
        addMessage(`Gelombang kejahatan! -$${fine}, Reputasi -${repLoss}`);
      } else if (state.officers > 0 && state.prisoners < state.cells && rand() > 0.7 + 0.1 * (ai.skill || 0)) {
        const caught = Math.min(state.cells - state.prisoners, Math.floor(rand() * 3) + 1);
        if (caught > 0) {
          state.prisoners += caught;
          addMessage(`Patroli otomatis menangkap ${caught} penjahat!`);
        }
      }
    }

    if (state.reputation <= 0) {
      if (state.def) {
        endLevel(false, "reputation");
        return;
      }
      addMessage("GAME OVER: Reputasi hancur!");
      if (tickInterval) clearInterval(tickInterval);
      publish();
      return;
    }

    if (state.def && state.phase === "play") {
      if (netWorth() >= state.def.targetMoney) {
        endLevel(true, "target");
        return;
      }
      if (state.tick >= state.def.timeLimitSec) {
        endLevel(false, "time");
        return;
      }
    }

    publish();
  }

  function endLevel(win, reason) {
    if (!state || state.phase === "over") return;
    state.phase = "over";
    state.result = { win, reason, level: state.level, day: state.day, tick: state.tick, money: state.money, value: netWorth() };
    if (win && !state.cheated && state.def) {
      const key = String(state.level);
      const prev = Number(campaign.bestByLevel[key]) || 0;
      if (!prev || state.tick < prev) campaign.bestByLevel[key] = state.tick;
      if (state.level >= campaign.unlocked) campaign.unlocked = Math.min(MAX_LEVEL, state.level + 1);
      campaign.bestValue = Math.max(campaign.bestValue || 0, state.result.value);
      saveCampaign(campaign);
    }
    publish();
  }

  function startLevel(n) {
    campaignLevel = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(n) || 1)));
    const def = levelFor(campaignLevel);
    rng = mulberry32(levelSeed(def.id));
    state = makeCampaignState(def);
    paused = false;
    helpOpen = false;
    cheatsOpen = false;
    publish();
    startGameLoop();
  }

  function restartLevel() {
    if (online) {
      if (room.isHost) {
        state = makeOnlineState();
        publish();
        startGameLoop();
      }
      return;
    }
    startLevel(state && state.level ? state.level : campaignLevel);
  }

  function nextLevel() {
    if (!state || !state.result || !state.result.win || state.cheated) return;
    startLevel(state.level + 1);
  }

  function applyCheat(kind) {
    if (!state || online || !state.def || state.phase !== "play") return;
    state.cheated = true;
    if (kind === "money") {
      state.money += 1000;
      addMessage("Cheat: +$1000");
    } else if (kind === "time") {
      state.def.timeLimitSec += 30;
      addMessage("Cheat: +30 detik");
    } else if (kind === "win") {
      endLevel(true, "cheat");
      return;
    }
    publish();
  }

  /* ---------------- actions ---------------- */

  function applyAction(action, actor) {
    if (!state || !action || !action.type) return;
    if (state.phase !== "play" && state.phase !== "online") return;

    if (action.type === "hire") {
      const cost = actionCost("hire");
      if (state.money >= cost) {
        state.money -= cost;
        state.officers += 1;
        state.reputation = Math.min(100, state.reputation + 2);
        addMessage("Petugas baru direkrut!");
      }
    } else if (action.type === "build") {
      const cost = actionCost("build");
      if (state.money >= cost) {
        state.money -= cost;
        state.cells += 1;
        addMessage("Sel baru dibangun!");
      }
    } else if (action.type === "patrol") {
      const cost = actionCost("patrol");
      if (state.money >= cost) {
        state.money -= cost;
        state.crimeRate = Math.max(0, state.crimeRate - 5);
        const caught = Math.min(state.cells - state.prisoners, Math.floor(rand() * 3) + 1);
        state.prisoners += caught;
        state.reputation = Math.min(100, state.reputation + 1);
        addMessage(`Patroli menangkap ${caught} penjahat!`);
      }
    } else if (action.type === "upgrade") {
      const cost = actionCost("upgrade");
      if (state.money >= cost) {
        state.money -= cost;
        state.reputation = Math.min(100, state.reputation + 10);
        addMessage("Peralatan ditingkatkan! Reputasi naik.");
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

  /* ---------------- overlays & events ---------------- */

  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) { cheatsOpen = false; paused = false; }
    publish();
  }

  function toggleCheats(on) {
    cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; paused = false; }
    publish();
  }

  function togglePause(on) {
    paused = typeof on === "boolean" ? on : !paused;
    if (paused) { helpOpen = false; cheatsOpen = false; }
    publish();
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

    if (t.closest('[data-action="hire"]')) { submitAction({ type: "hire" }); return; }
    if (t.closest('[data-action="build"]')) { submitAction({ type: "build" }); return; }
    if (t.closest('[data-action="patrol"]')) { submitAction({ type: "patrol" }); return; }
    if (t.closest('[data-action="upgrade"]')) { submitAction({ type: "upgrade" }); return; }
  }

  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (event.target && event.target.isContentEditable)) return;
    if (event.code === "KeyH") { toggleHelp(); event.preventDefault(); return; }
    if (event.code === "KeyC") { toggleCheats(); event.preventDefault(); return; }
    if (event.code === "KeyP") { togglePause(); event.preventDefault(); return; }
    if (event.code === "KeyR") { restartLevel(); event.preventDefault(); return; }
    if (event.code === "Escape") {
      if (helpOpen) toggleHelp(false);
      else if (cheatsOpen) toggleCheats(false);
      else if (paused) togglePause(false);
      event.preventDefault();
      return;
    }
    if (event.code === "Enter" || event.code === "NumpadEnter") {
      if (state && state.phase === "over" && state.result && state.result.win && !state.cheated) nextLevel();
      else if (state && state.phase === "over") restartLevel();
      event.preventDefault();
    }
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", onKey);

  /* ---------------- init ---------------- */

  if (online) {
    room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
    if (room.isHost) {
      state = makeOnlineState();
      publish();
      startGameLoop();
      room.onAction((action) => applyAction(action, 1));
    } else {
      room.onState((nextState) => {
        state = nextState;
        render();
        renderHud();
      });
    }
  } else {
    startLevel(campaignLevel);
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", onKey);
      if (tickInterval) clearInterval(tickInterval);
    },
  };
}
