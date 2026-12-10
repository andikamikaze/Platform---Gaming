/*
 * Campaign data for police-empire-tycoon. Levels 1-100 are the handcrafted
 * LEVELS table from Gaming/police-empire-tycoon.js (extracted verbatim);
 * 101+ reuses the legacy deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { MAX_PREDEFINED, mulberry32, type PoliceLevel } from "./logic";

export const CAMPAIGN_LEVELS = MAX_PREDEFINED;

/* Ported verbatim from Gaming/police-empire-tycoon.js LEVELS. */
const LEGACY_LEVELS: PoliceLevel[] = [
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

const ENDLESS_NAMES_A = ["Distrik", "Kota", "Brigade", "Markas", "Patroli", "Operasi", "Sektor", "Kompi"];
const ENDLESS_NAMES_B = ["Emas", "Baja", "Fajar", "Malam", "Besar", "Baru", "Pusat", "Akhir"];
const ENDLESS_NOTES = [
  "Target par-budget: bangun kapasitas lebih awal, lalu kumpulkan nilai.",
  "Kejahatan tinggi: jaga patroli agar reputasi tidak jatuh.",
  "Biaya tinggi: beli petugas dan sel hanya saat benar-benar perlu.",
  "Pemasukan besar: kejar target sebelum waktu habis.",
];

/** Endless 101+, ported from the legacy generateEndlessLevel(). Deterministic per level. */
export function generateEndlessLevel(n: number): PoliceLevel {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(n) || MAX_PREDEFINED + 1));
  const k = num - MAX_PREDEFINED;
  const rnd = mulberry32(((num * 2654435761) ^ 0x9e3779b9) >>> 0);
  const timeLimitSec = Math.min(300, 214 + Math.floor(k * 0.5) + Math.floor(rnd() * 5));
  const startCapital = Math.min(8000, 2458 + (k - 1) * 12);
  const incomeMul = Math.max(2.5, 3.65 - Math.min(0.35, k * 0.006) + (rnd() * 0.06 - 0.03));
  const costMul = Math.min(1.42, 1.24 + Math.min(0.12, k * 0.001) + rnd() * 0.02);
  const crimeBias = Math.min(36, 32 + Math.floor(k * 0.15));
  const eventBias = Math.min(4, 2 + Math.floor(k / 15));
  const skill = Math.min(0.75, 0.68 + k * 0.0005);
  const aggression = Math.min(0.9, 0.84 + k * 0.0004);
  const targetMoney = Math.min(startCapital + 2600, 4720 + (k - 1) * 6);
  const pick = (arr: readonly string[]): string => arr[Math.floor(rnd() * arr.length)] ?? arr[0] ?? "";
  return {
    id: num,
    name: `${pick(ENDLESS_NAMES_A)} ${pick(ENDLESS_NAMES_B)} #${num}`,
    startCapital,
    targetMoney,
    timeLimitSec,
    ai: { skill: round2(skill), aggression: round2(aggression) },
    objective: "networth",
    modifiers: { incomeMul: round2(incomeMul), costMul: round2(costMul), crimeBias, eventBias },
    note: `${pick(ENDLESS_NOTES)} Skenario endless seeded.`,
    endless: true,
  };
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, Math.ceil(index / 10)));
}

export const policeEmpireTycoonCampaign: LevelCampaign<PoliceLevel> = {
  gameId: "police-empire-tycoon",
  levels: staticLevels("police-empire-tycoon", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `police-empire-tycoon-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): PoliceLevel {
  return getLevel(policeEmpireTycoonCampaign, index).data;
}
