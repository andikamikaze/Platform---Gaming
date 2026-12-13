/*
 * Public Empire Tycoon campaign: levels 1-100 are the handcrafted table from
 * Gaming/public-empire-tycoon.js (extracted verbatim); 101+ is the legacy
 * deterministic endless generator, capped by the reference transit bot so it
 * stays winnable.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  MAX_PREDEFINED,
  levelSeed,
  mulberry32,
  referenceBotResult,
  round2,
  type PublicEmpireLevel,
} from "./logic";

export const CAMPAIGN_LEVELS = MAX_PREDEFINED;

/* Ported verbatim from Gaming/public-empire-tycoon.js LEVELS. */
const LEGACY_LEVELS: PublicEmpireLevel[] = [
{ id:  1, name: "Terminal Awal", startMoney: 1000, targetMoney: 1500, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, eventBias: 1 }, ai: { skill: 0.5, aggression: 1 }, note: "Hari-hari pertama operasi: kenali ritme kirim bus." },
  { id:  2, name: "Rute Perdana", startMoney: 1000, targetMoney: 1550, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, eventBias: 1.06 }, ai: { skill: 0.5, aggression: 1 }, note: "Hari-hari pertama operasi: kenali ritme kirim bus. Lonjakan permintaan: penumpang lebih banyak." },
  { id:  3, name: "Jam Sibuk Pagi", startMoney: 970, targetMoney: 1590, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, eventBias: 1 }, ai: { skill: 0.5, aggression: 1 }, note: "Hari-hari pertama operasi: kenali ritme kirim bus. Modal tipis: hemat pengeluaran awal." },
  { id:  4, name: "Dua Bus", startMoney: 1000, targetMoney: 1640, timeLimitSec: 60, modifiers: { incomeMul: 1.04, costMul: 1, eventBias: 1 }, ai: { skill: 0.5, aggression: 1 }, note: "Hari-hari pertama operasi: kenali ritme kirim bus. Tarif dinaikkan: pendapatan per penumpang lebih besar." },
  { id:  5, name: "Pasar Ramai", startMoney: 1000, targetMoney: 1680, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1.04, eventBias: 1 }, ai: { skill: 0.5, aggression: 1 }, note: "Hari-hari pertama operasi: kenali ritme kirim bus. Biaya operasional naik: bus dan upgrade lebih mahal." },
  { id:  6, name: "Stasiun Pusat", startMoney: 1000, targetMoney: 1730, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, eventBias: 1.08 }, ai: { skill: 0.5, aggression: 1.05 }, note: "Hari-hari pertama operasi: kenali ritme kirim bus. Rush hour: permintaan tinggi dan kota mudah panik." },
  { id:  7, name: "Tarif Perdana", startMoney: 1000, targetMoney: 1770, timeLimitSec: 55, modifiers: { incomeMul: 1, costMul: 1, eventBias: 1 }, ai: { skill: 0.5, aggression: 1 }, note: "Hari-hari pertama operasi: kenali ritme kirim bus. Waktu dipangkas: putuskan cepat." },
  { id:  8, name: "Modal Terbatas", startMoney: 1000, targetMoney: 1820, timeLimitSec: 65, modifiers: { incomeMul: 1, costMul: 1.02, eventBias: 1 }, ai: { skill: 0.5, aggression: 1 }, note: "Hari-hari pertama operasi: kenali ritme kirim bus. Sesi panjang: lebih banyak waktu, biaya sedikit naik." },
  { id:  9, name: "Rute Silang", startMoney: 1000, targetMoney: 1860, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1, eventBias: 1.04 }, ai: { skill: 0.45, aggression: 1 }, note: "Hari-hari pertama operasi: kenali ritme kirim bus. Kota makin padat: penumpang sulit dialihkan saat stop penuh." },
  { id: 10, name: "Evaluasi Bulan Pertama", startMoney: 1000, targetMoney: 1910, timeLimitSec: 60, modifiers: { incomeMul: 1, costMul: 1.03, eventBias: 1.05 }, ai: { skill: 0.5, aggression: 1.08 }, note: "Hari-hari pertama operasi: kenali ritme kirim bus. Ujian: semua tekanan naik sekaligus." },
  { id: 11, name: "Kampus Pagi", startMoney: 950, targetMoney: 1950, timeLimitSec: 65, modifiers: { incomeMul: 1.02, costMul: 1, eventBias: 1.05 }, ai: { skill: 0.48, aggression: 1.02 }, note: "Kota makin ramai: jaga armada tetap berputar." },
  { id: 12, name: "Mall Sore", startMoney: 950, targetMoney: 2000, timeLimitSec: 65, modifiers: { incomeMul: 1.02, costMul: 1, eventBias: 1.11 }, ai: { skill: 0.48, aggression: 1.02 }, note: "Kota makin ramai: jaga armada tetap berputar. Lonjakan permintaan: penumpang lebih banyak." },
  { id: 13, name: "Terminal B", startMoney: 920, targetMoney: 2040, timeLimitSec: 65, modifiers: { incomeMul: 1.02, costMul: 1, eventBias: 1.05 }, ai: { skill: 0.48, aggression: 1.02 }, note: "Kota makin ramai: jaga armada tetap berputar. Modal tipis: hemat pengeluaran awal." },
  { id: 14, name: "Arus Balik", startMoney: 950, targetMoney: 2090, timeLimitSec: 65, modifiers: { incomeMul: 1.06, costMul: 1, eventBias: 1.05 }, ai: { skill: 0.48, aggression: 1.02 }, note: "Kota makin ramai: jaga armada tetap berputar. Tarif dinaikkan: pendapatan per penumpang lebih besar." },
  { id: 15, name: "Hujan Ringan", startMoney: 950, targetMoney: 2130, timeLimitSec: 65, modifiers: { incomeMul: 1.02, costMul: 1.04, eventBias: 1.05 }, ai: { skill: 0.48, aggression: 1.02 }, note: "Kota makin ramai: jaga armada tetap berputar. Biaya operasional naik: bus dan upgrade lebih mahal." },
  { id: 16, name: "Kenaikan Tarif", startMoney: 950, targetMoney: 2180, timeLimitSec: 65, modifiers: { incomeMul: 1.02, costMul: 1, eventBias: 1.13 }, ai: { skill: 0.48, aggression: 1.07 }, note: "Kota makin ramai: jaga armada tetap berputar. Rush hour: permintaan tinggi dan kota mudah panik." },
  { id: 17, name: "Bus Tambahan", startMoney: 950, targetMoney: 2220, timeLimitSec: 60, modifiers: { incomeMul: 1.02, costMul: 1, eventBias: 1.05 }, ai: { skill: 0.48, aggression: 1.02 }, note: "Kota makin ramai: jaga armada tetap berputar. Waktu dipangkas: putuskan cepat." },
  { id: 18, name: "Reputasi Kota", startMoney: 950, targetMoney: 2270, timeLimitSec: 70, modifiers: { incomeMul: 1.02, costMul: 1.02, eventBias: 1.05 }, ai: { skill: 0.48, aggression: 1.02 }, note: "Kota makin ramai: jaga armada tetap berputar. Sesi panjang: lebih banyak waktu, biaya sedikit naik." },
  { id: 19, name: "Jam Pulang", startMoney: 950, targetMoney: 2310, timeLimitSec: 65, modifiers: { incomeMul: 1.02, costMul: 1, eventBias: 1.09 }, ai: { skill: 0.43, aggression: 1.02 }, note: "Kota makin ramai: jaga armada tetap berputar. Kota makin padat: penumpang sulit dialihkan saat stop penuh." },
  { id: 20, name: "Sepuluh Rute", startMoney: 950, targetMoney: 2360, timeLimitSec: 65, modifiers: { incomeMul: 1.02, costMul: 1.03, eventBias: 1.1 }, ai: { skill: 0.48, aggression: 1.1 }, note: "Kota makin ramai: jaga armada tetap berputar. Ujian: semua tekanan naik sekaligus." },
  { id: 21, name: "Rush Hour", startMoney: 900, targetMoney: 2400, timeLimitSec: 70, modifiers: { incomeMul: 1.05, costMul: 1.02, eventBias: 1.1 }, ai: { skill: 0.44, aggression: 1.06 }, note: "Jam sibuk menekan terminal: jangan biarkan penumpang menumpuk." },
  { id: 22, name: "Operasi Kilat", startMoney: 900, targetMoney: 2450, timeLimitSec: 70, modifiers: { incomeMul: 1.05, costMul: 1.02, eventBias: 1.16 }, ai: { skill: 0.44, aggression: 1.06 }, note: "Jam sibuk menekan terminal: jangan biarkan penumpang menumpuk. Lonjakan permintaan: penumpang lebih banyak." },
  { id: 23, name: "Puncak Sore", startMoney: 870, targetMoney: 2490, timeLimitSec: 70, modifiers: { incomeMul: 1.05, costMul: 1.02, eventBias: 1.1 }, ai: { skill: 0.44, aggression: 1.06 }, note: "Jam sibuk menekan terminal: jangan biarkan penumpang menumpuk. Modal tipis: hemat pengeluaran awal." },
  { id: 24, name: "Armada Penuh", startMoney: 900, targetMoney: 2540, timeLimitSec: 70, modifiers: { incomeMul: 1.09, costMul: 1.02, eventBias: 1.1 }, ai: { skill: 0.44, aggression: 1.06 }, note: "Jam sibuk menekan terminal: jangan biarkan penumpang menumpuk. Tarif dinaikkan: pendapatan per penumpang lebih besar." },
  { id: 25, name: "Terminal Sesak", startMoney: 900, targetMoney: 2580, timeLimitSec: 70, modifiers: { incomeMul: 1.05, costMul: 1.06, eventBias: 1.1 }, ai: { skill: 0.44, aggression: 1.06 }, note: "Jam sibuk menekan terminal: jangan biarkan penumpang menumpuk. Biaya operasional naik: bus dan upgrade lebih mahal." },
  { id: 26, name: "Tarif Dinamis", startMoney: 900, targetMoney: 2630, timeLimitSec: 70, modifiers: { incomeMul: 1.05, costMul: 1.02, eventBias: 1.18 }, ai: { skill: 0.44, aggression: 1.11 }, note: "Jam sibuk menekan terminal: jangan biarkan penumpang menumpuk. Rush hour: permintaan tinggi dan kota mudah panik." },
  { id: 27, name: "Bonus Lembur", startMoney: 900, targetMoney: 2670, timeLimitSec: 65, modifiers: { incomeMul: 1.05, costMul: 1.02, eventBias: 1.1 }, ai: { skill: 0.44, aggression: 1.06 }, note: "Jam sibuk menekan terminal: jangan biarkan penumpang menumpuk. Waktu dipangkas: putuskan cepat." },
  { id: 28, name: "Kepadatan Tinggi", startMoney: 900, targetMoney: 2720, timeLimitSec: 75, modifiers: { incomeMul: 1.05, costMul: 1.04, eventBias: 1.1 }, ai: { skill: 0.44, aggression: 1.06 }, note: "Jam sibuk menekan terminal: jangan biarkan penumpang menumpuk. Sesi panjang: lebih banyak waktu, biaya sedikit naik." },
  { id: 29, name: "Disiplin Waktu", startMoney: 900, targetMoney: 2760, timeLimitSec: 70, modifiers: { incomeMul: 1.05, costMul: 1.02, eventBias: 1.14 }, ai: { skill: 0.39, aggression: 1.06 }, note: "Jam sibuk menekan terminal: jangan biarkan penumpang menumpuk. Kota makin padat: penumpang sulit dialihkan saat stop penuh." },
  { id: 30, name: "Inspeksi Dinas", startMoney: 900, targetMoney: 2810, timeLimitSec: 70, modifiers: { incomeMul: 1.05, costMul: 1.05, eventBias: 1.15 }, ai: { skill: 0.44, aggression: 1.14 }, note: "Jam sibuk menekan terminal: jangan biarkan penumpang menumpuk. Ujian: semua tekanan naik sekaligus." },
  { id: 31, name: "Hujan Pertama", startMoney: 850, targetMoney: 2850, timeLimitSec: 75, modifiers: { incomeMul: 1.07, costMul: 1.04, eventBias: 1.15 }, ai: { skill: 0.4, aggression: 1.1 }, note: "Musim hujan: penumpang datang lebih cepat." },
  { id: 32, name: "Jalan Licin", startMoney: 850, targetMoney: 2900, timeLimitSec: 75, modifiers: { incomeMul: 1.07, costMul: 1.04, eventBias: 1.21 }, ai: { skill: 0.4, aggression: 1.1 }, note: "Musim hujan: penumpang datang lebih cepat. Lonjakan permintaan: penumpang lebih banyak." },
  { id: 33, name: "Penumpang Basah", startMoney: 820, targetMoney: 2940, timeLimitSec: 75, modifiers: { incomeMul: 1.07, costMul: 1.04, eventBias: 1.15 }, ai: { skill: 0.4, aggression: 1.1 }, note: "Musim hujan: penumpang datang lebih cepat. Modal tipis: hemat pengeluaran awal." },
  { id: 34, name: "Kapasitas Kritis", startMoney: 850, targetMoney: 2990, timeLimitSec: 75, modifiers: { incomeMul: 1.11, costMul: 1.04, eventBias: 1.15 }, ai: { skill: 0.4, aggression: 1.1 }, note: "Musim hujan: penumpang datang lebih cepat. Tarif dinaikkan: pendapatan per penumpang lebih besar." },
  { id: 35, name: "Banjir Kecil", startMoney: 850, targetMoney: 3030, timeLimitSec: 75, modifiers: { incomeMul: 1.07, costMul: 1.08, eventBias: 1.15 }, ai: { skill: 0.4, aggression: 1.1 }, note: "Musim hujan: penumpang datang lebih cepat. Biaya operasional naik: bus dan upgrade lebih mahal." },
  { id: 36, name: "Rute Alternatif", startMoney: 850, targetMoney: 3080, timeLimitSec: 75, modifiers: { incomeMul: 1.07, costMul: 1.04, eventBias: 1.23 }, ai: { skill: 0.4, aggression: 1.15 }, note: "Musim hujan: penumpang datang lebih cepat. Rush hour: permintaan tinggi dan kota mudah panik." },
  { id: 37, name: "Listrik Padam", startMoney: 850, targetMoney: 3120, timeLimitSec: 70, modifiers: { incomeMul: 1.07, costMul: 1.04, eventBias: 1.15 }, ai: { skill: 0.4, aggression: 1.1 }, note: "Musim hujan: penumpang datang lebih cepat. Waktu dipangkas: putuskan cepat." },
  { id: 38, name: "Antrean Panjang", startMoney: 850, targetMoney: 3170, timeLimitSec: 80, modifiers: { incomeMul: 1.07, costMul: 1.06, eventBias: 1.15 }, ai: { skill: 0.4, aggression: 1.1 }, note: "Musim hujan: penumpang datang lebih cepat. Sesi panjang: lebih banyak waktu, biaya sedikit naik." },
  { id: 39, name: "Darurat Kota", startMoney: 850, targetMoney: 3210, timeLimitSec: 75, modifiers: { incomeMul: 1.07, costMul: 1.04, eventBias: 1.19 }, ai: { skill: 0.35, aggression: 1.1 }, note: "Musim hujan: penumpang datang lebih cepat. Kota makin padat: penumpang sulit dialihkan saat stop penuh." },
  { id: 40, name: "Pemulihan", startMoney: 850, targetMoney: 3260, timeLimitSec: 75, modifiers: { incomeMul: 1.07, costMul: 1.07, eventBias: 1.2 }, ai: { skill: 0.4, aggression: 1.18 }, note: "Musim hujan: penumpang datang lebih cepat. Ujian: semua tekanan naik sekaligus." },
  { id: 41, name: "Setengah Perjalanan", startMoney: 800, targetMoney: 3300, timeLimitSec: 80, modifiers: { incomeMul: 1.1, costMul: 1.06, eventBias: 1.18 }, ai: { skill: 0.36, aggression: 1.14 }, note: "Setengah jalan: anggaran mulai ketat." },
  { id: 42, name: "Evaluasi Anggaran", startMoney: 800, targetMoney: 3350, timeLimitSec: 80, modifiers: { incomeMul: 1.1, costMul: 1.06, eventBias: 1.24 }, ai: { skill: 0.36, aggression: 1.14 }, note: "Setengah jalan: anggaran mulai ketat. Lonjakan permintaan: penumpang lebih banyak." },
  { id: 43, name: "Armada Tua", startMoney: 770, targetMoney: 3400, timeLimitSec: 80, modifiers: { incomeMul: 1.1, costMul: 1.06, eventBias: 1.18 }, ai: { skill: 0.36, aggression: 1.14 }, note: "Setengah jalan: anggaran mulai ketat. Modal tipis: hemat pengeluaran awal." },
  { id: 44, name: "Subsidi Pemerintah", startMoney: 800, targetMoney: 3450, timeLimitSec: 80, modifiers: { incomeMul: 1.14, costMul: 1.06, eventBias: 1.18 }, ai: { skill: 0.36, aggression: 1.14 }, note: "Setengah jalan: anggaran mulai ketat. Tarif dinaikkan: pendapatan per penumpang lebih besar." },
  { id: 45, name: "Pasar Malam", startMoney: 800, targetMoney: 3500, timeLimitSec: 85, modifiers: { incomeMul: 1.1, costMul: 1.1, eventBias: 1.18 }, ai: { skill: 0.36, aggression: 1.14 }, note: "Setengah jalan: anggaran mulai ketat. Biaya operasional naik: bus dan upgrade lebih mahal." },
  { id: 46, name: "Kampus Ramai", startMoney: 800, targetMoney: 3550, timeLimitSec: 80, modifiers: { incomeMul: 1.1, costMul: 1.06, eventBias: 1.26 }, ai: { skill: 0.36, aggression: 1.19 }, note: "Setengah jalan: anggaran mulai ketat. Rush hour: permintaan tinggi dan kota mudah panik." },
  { id: 47, name: "Mall Sepi", startMoney: 800, targetMoney: 3600, timeLimitSec: 75, modifiers: { incomeMul: 1.1, costMul: 1.06, eventBias: 1.18 }, ai: { skill: 0.36, aggression: 1.14 }, note: "Setengah jalan: anggaran mulai ketat. Waktu dipangkas: putuskan cepat." },
  { id: 48, name: "Terminal Sibuk", startMoney: 800, targetMoney: 3650, timeLimitSec: 85, modifiers: { incomeMul: 1.1, costMul: 1.08, eventBias: 1.18 }, ai: { skill: 0.36, aggression: 1.14 }, note: "Setengah jalan: anggaran mulai ketat. Sesi panjang: lebih banyak waktu, biaya sedikit naik." },
  { id: 49, name: "Tarif Naik Lagi", startMoney: 800, targetMoney: 3700, timeLimitSec: 80, modifiers: { incomeMul: 1.1, costMul: 1.06, eventBias: 1.22 }, ai: { skill: 0.31, aggression: 1.14 }, note: "Setengah jalan: anggaran mulai ketat. Kota makin padat: penumpang sulit dialihkan saat stop penuh." },
  { id: 50, name: "Laporan Semester", startMoney: 800, targetMoney: 3750, timeLimitSec: 80, modifiers: { incomeMul: 1.1, costMul: 1.09, eventBias: 1.23 }, ai: { skill: 0.36, aggression: 1.22 }, note: "Setengah jalan: anggaran mulai ketat. Ujian: semua tekanan naik sekaligus." },
  { id: 51, name: "Metropolitan", startMoney: 750, targetMoney: 3800, timeLimitSec: 85, modifiers: { incomeMul: 1.13, costMul: 1.08, eventBias: 1.22 }, ai: { skill: 0.33, aggression: 1.18 }, note: "Metropolitan: rute utama tak pernah tidur." },
  { id: 52, name: "Koridor Utama", startMoney: 750, targetMoney: 3860, timeLimitSec: 85, modifiers: { incomeMul: 1.13, costMul: 1.08, eventBias: 1.28 }, ai: { skill: 0.33, aggression: 1.18 }, note: "Metropolitan: rute utama tak pernah tidur. Lonjakan permintaan: penumpang lebih banyak." },
  { id: 53, name: "Bus Cepat", startMoney: 720, targetMoney: 3910, timeLimitSec: 85, modifiers: { incomeMul: 1.13, costMul: 1.08, eventBias: 1.22 }, ai: { skill: 0.33, aggression: 1.18 }, note: "Metropolitan: rute utama tak pernah tidur. Modal tipis: hemat pengeluaran awal." },
  { id: 54, name: "Operasi Malam", startMoney: 750, targetMoney: 3970, timeLimitSec: 85, modifiers: { incomeMul: 1.17, costMul: 1.08, eventBias: 1.22 }, ai: { skill: 0.33, aggression: 1.18 }, note: "Metropolitan: rute utama tak pernah tidur. Tarif dinaikkan: pendapatan per penumpang lebih besar." },
  { id: 55, name: "Jembatan Baru", startMoney: 750, targetMoney: 4020, timeLimitSec: 85, modifiers: { incomeMul: 1.13, costMul: 1.12, eventBias: 1.22 }, ai: { skill: 0.33, aggression: 1.18 }, note: "Metropolitan: rute utama tak pernah tidur. Biaya operasional naik: bus dan upgrade lebih mahal." },
  { id: 56, name: "Kawasan Bisnis", startMoney: 750, targetMoney: 4080, timeLimitSec: 85, modifiers: { incomeMul: 1.13, costMul: 1.08, eventBias: 1.3 }, ai: { skill: 0.33, aggression: 1.23 }, note: "Metropolitan: rute utama tak pernah tidur. Rush hour: permintaan tinggi dan kota mudah panik." },
  { id: 57, name: "Stasiun Sentral", startMoney: 750, targetMoney: 4130, timeLimitSec: 90, modifiers: { incomeMul: 1.13, costMul: 1.08, eventBias: 1.22 }, ai: { skill: 0.33, aggression: 1.18 }, note: "Metropolitan: rute utama tak pernah tidur. Waktu dipangkas: putuskan cepat." },
  { id: 58, name: "Lonjakan Penumpang", startMoney: 750, targetMoney: 4190, timeLimitSec: 90, modifiers: { incomeMul: 1.13, costMul: 1.1, eventBias: 1.22 }, ai: { skill: 0.33, aggression: 1.18 }, note: "Metropolitan: rute utama tak pernah tidur. Sesi panjang: lebih banyak waktu, biaya sedikit naik." },
  { id: 59, name: "Kru Baru", startMoney: 750, targetMoney: 4240, timeLimitSec: 85, modifiers: { incomeMul: 1.13, costMul: 1.08, eventBias: 1.26 }, ai: { skill: 0.28, aggression: 1.18 }, note: "Metropolitan: rute utama tak pernah tidur. Kota makin padat: penumpang sulit dialihkan saat stop penuh." },
  { id: 60, name: "Sertifikasi Armada", startMoney: 750, targetMoney: 4300, timeLimitSec: 85, modifiers: { incomeMul: 1.13, costMul: 1.11, eventBias: 1.27 }, ai: { skill: 0.33, aggression: 1.26 }, note: "Metropolitan: rute utama tak pernah tidur. Ujian: semua tekanan naik sekaligus." },
  { id: 61, name: "Krisis Bahan Bakar", startMoney: 700, targetMoney: 4350, timeLimitSec: 90, modifiers: { incomeMul: 1.15, costMul: 1.12, eventBias: 1.26 }, ai: { skill: 0.3, aggression: 1.22 }, note: "Krisis: bahan bakar dan sopir makin mahal." },
  { id: 62, name: "Harga Naik", startMoney: 700, targetMoney: 4410, timeLimitSec: 90, modifiers: { incomeMul: 1.15, costMul: 1.12, eventBias: 1.32 }, ai: { skill: 0.3, aggression: 1.22 }, note: "Krisis: bahan bakar dan sopir makin mahal. Lonjakan permintaan: penumpang lebih banyak." },
  { id: 63, name: "Pemogokan Sopir", startMoney: 670, targetMoney: 4470, timeLimitSec: 90, modifiers: { incomeMul: 1.15, costMul: 1.12, eventBias: 1.26 }, ai: { skill: 0.3, aggression: 1.22 }, note: "Krisis: bahan bakar dan sopir makin mahal. Modal tipis: hemat pengeluaran awal." },
  { id: 64, name: "Armada Terbatas", startMoney: 700, targetMoney: 4530, timeLimitSec: 90, modifiers: { incomeMul: 1.19, costMul: 1.12, eventBias: 1.26 }, ai: { skill: 0.3, aggression: 1.22 }, note: "Krisis: bahan bakar dan sopir makin mahal. Tarif dinaikkan: pendapatan per penumpang lebih besar." },
  { id: 65, name: "Rute Darurat", startMoney: 700, targetMoney: 4590, timeLimitSec: 90, modifiers: { incomeMul: 1.15, costMul: 1.16, eventBias: 1.26 }, ai: { skill: 0.3, aggression: 1.22 }, note: "Krisis: bahan bakar dan sopir makin mahal. Biaya operasional naik: bus dan upgrade lebih mahal." },
  { id: 66, name: "Pinjaman Bank", startMoney: 700, targetMoney: 4650, timeLimitSec: 90, modifiers: { incomeMul: 1.15, costMul: 1.12, eventBias: 1.34 }, ai: { skill: 0.3, aggression: 1.27 }, note: "Krisis: bahan bakar dan sopir makin mahal. Rush hour: permintaan tinggi dan kota mudah panik." },
  { id: 67, name: "Tagihan Datang", startMoney: 700, targetMoney: 4710, timeLimitSec: 85, modifiers: { incomeMul: 1.15, costMul: 1.12, eventBias: 1.26 }, ai: { skill: 0.3, aggression: 1.22 }, note: "Krisis: bahan bakar dan sopir makin mahal. Waktu dipangkas: putuskan cepat." },
  { id: 68, name: "Tekan Biaya", startMoney: 700, targetMoney: 4770, timeLimitSec: 95, modifiers: { incomeMul: 1.15, costMul: 1.14, eventBias: 1.26 }, ai: { skill: 0.3, aggression: 1.22 }, note: "Krisis: bahan bakar dan sopir makin mahal. Sesi panjang: lebih banyak waktu, biaya sedikit naik." },
  { id: 69, name: "Bertahan Hidup", startMoney: 700, targetMoney: 4830, timeLimitSec: 90, modifiers: { incomeMul: 1.15, costMul: 1.12, eventBias: 1.3 }, ai: { skill: 0.25, aggression: 1.22 }, note: "Krisis: bahan bakar dan sopir makin mahal. Kota makin padat: penumpang sulit dialihkan saat stop penuh." },
  { id: 70, name: "Titik Terendah", startMoney: 700, targetMoney: 4890, timeLimitSec: 90, modifiers: { incomeMul: 1.15, costMul: 1.15, eventBias: 1.31 }, ai: { skill: 0.3, aggression: 1.3 }, note: "Krisis: bahan bakar dan sopir makin mahal. Ujian: semua tekanan naik sekaligus." },
  { id: 71, name: "Reformasi Tarif", startMoney: 650, targetMoney: 4950, timeLimitSec: 95, modifiers: { incomeMul: 1.18, costMul: 1.1, eventBias: 1.3 }, ai: { skill: 0.27, aggression: 1.26 }, note: "Reformasi: tarif dan tiket baru mulai berlaku." },
  { id: 72, name: "Tiket Digital", startMoney: 650, targetMoney: 5020, timeLimitSec: 95, modifiers: { incomeMul: 1.18, costMul: 1.1, eventBias: 1.36 }, ai: { skill: 0.27, aggression: 1.26 }, note: "Reformasi: tarif dan tiket baru mulai berlaku. Lonjakan permintaan: penumpang lebih banyak." },
  { id: 73, name: "Bus Listrik", startMoney: 620, targetMoney: 5090, timeLimitSec: 95, modifiers: { incomeMul: 1.18, costMul: 1.1, eventBias: 1.3 }, ai: { skill: 0.27, aggression: 1.26 }, note: "Reformasi: tarif dan tiket baru mulai berlaku. Modal tipis: hemat pengeluaran awal." },
  { id: 74, name: "Investasi Baru", startMoney: 650, targetMoney: 5160, timeLimitSec: 95, modifiers: { incomeMul: 1.22, costMul: 1.1, eventBias: 1.3 }, ai: { skill: 0.27, aggression: 1.26 }, note: "Reformasi: tarif dan tiket baru mulai berlaku. Tarif dinaikkan: pendapatan per penumpang lebih besar." },
  { id: 75, name: "Rute Baru", startMoney: 650, targetMoney: 5230, timeLimitSec: 95, modifiers: { incomeMul: 1.18, costMul: 1.14, eventBias: 1.3 }, ai: { skill: 0.27, aggression: 1.26 }, note: "Reformasi: tarif dan tiket baru mulai berlaku. Biaya operasional naik: bus dan upgrade lebih mahal." },
  { id: 76, name: "Pasar Pulih", startMoney: 650, targetMoney: 5300, timeLimitSec: 95, modifiers: { incomeMul: 1.18, costMul: 1.1, eventBias: 1.38 }, ai: { skill: 0.27, aggression: 1.31 }, note: "Reformasi: tarif dan tiket baru mulai berlaku. Rush hour: permintaan tinggi dan kota mudah panik." },
  { id: 77, name: "Kepercayaan Kembali", startMoney: 650, targetMoney: 5370, timeLimitSec: 90, modifiers: { incomeMul: 1.18, costMul: 1.1, eventBias: 1.3 }, ai: { skill: 0.27, aggression: 1.26 }, note: "Reformasi: tarif dan tiket baru mulai berlaku. Waktu dipangkas: putuskan cepat." },
  { id: 78, name: "Upgrade Kapasitas", startMoney: 650, targetMoney: 5440, timeLimitSec: 100, modifiers: { incomeMul: 1.18, costMul: 1.12, eventBias: 1.3 }, ai: { skill: 0.27, aggression: 1.26 }, note: "Reformasi: tarif dan tiket baru mulai berlaku. Sesi panjang: lebih banyak waktu, biaya sedikit naik." },
  { id: 79, name: "Terminal Modern", startMoney: 650, targetMoney: 5510, timeLimitSec: 95, modifiers: { incomeMul: 1.18, costMul: 1.1, eventBias: 1.34 }, ai: { skill: 0.22, aggression: 1.26 }, note: "Reformasi: tarif dan tiket baru mulai berlaku. Kota makin padat: penumpang sulit dialihkan saat stop penuh." },
  { id: 80, name: "Sepuluh Ribu", startMoney: 650, targetMoney: 5580, timeLimitSec: 95, modifiers: { incomeMul: 1.18, costMul: 1.13, eventBias: 1.35 }, ai: { skill: 0.27, aggression: 1.34 }, note: "Reformasi: tarif dan tiket baru mulai berlaku. Ujian: semua tekanan naik sekaligus." },
  { id: 81, name: "Mega City", startMoney: 600, targetMoney: 5650, timeLimitSec: 105, modifiers: { incomeMul: 1.2, costMul: 1.15, eventBias: 1.34 }, ai: { skill: 0.24, aggression: 1.3 }, note: "Mega city: kepadatan ekstrem, armada diuji." },
  { id: 82, name: "Enam Rute", startMoney: 600, targetMoney: 5740, timeLimitSec: 105, modifiers: { incomeMul: 1.2, costMul: 1.15, eventBias: 1.4 }, ai: { skill: 0.24, aggression: 1.3 }, note: "Mega city: kepadatan ekstrem, armada diuji. Lonjakan permintaan: penumpang lebih banyak." },
  { id: 83, name: "Puncak Kepadatan", startMoney: 570, targetMoney: 5820, timeLimitSec: 105, modifiers: { incomeMul: 1.2, costMul: 1.15, eventBias: 1.34 }, ai: { skill: 0.24, aggression: 1.3 }, note: "Mega city: kepadatan ekstrem, armada diuji. Modal tipis: hemat pengeluaran awal." },
  { id: 84, name: "Operasi Nonstop", startMoney: 600, targetMoney: 5910, timeLimitSec: 105, modifiers: { incomeMul: 1.24, costMul: 1.15, eventBias: 1.34 }, ai: { skill: 0.24, aggression: 1.3 }, note: "Mega city: kepadatan ekstrem, armada diuji. Tarif dinaikkan: pendapatan per penumpang lebih besar." },
  { id: 85, name: "Terminal Utama", startMoney: 600, targetMoney: 5990, timeLimitSec: 105, modifiers: { incomeMul: 1.2, costMul: 1.19, eventBias: 1.34 }, ai: { skill: 0.24, aggression: 1.3 }, note: "Mega city: kepadatan ekstrem, armada diuji. Biaya operasional naik: bus dan upgrade lebih mahal." },
  { id: 86, name: "Jaringan Cepat", startMoney: 600, targetMoney: 6080, timeLimitSec: 105, modifiers: { incomeMul: 1.2, costMul: 1.15, eventBias: 1.42 }, ai: { skill: 0.24, aggression: 1.35 }, note: "Mega city: kepadatan ekstrem, armada diuji. Rush hour: permintaan tinggi dan kota mudah panik." },
  { id: 87, name: "Jam Emas", startMoney: 600, targetMoney: 6160, timeLimitSec: 100, modifiers: { incomeMul: 1.2, costMul: 1.15, eventBias: 1.34 }, ai: { skill: 0.24, aggression: 1.3 }, note: "Mega city: kepadatan ekstrem, armada diuji. Waktu dipangkas: putuskan cepat." },
  { id: 88, name: "Awan Gelap", startMoney: 600, targetMoney: 6250, timeLimitSec: 110, modifiers: { incomeMul: 1.2, costMul: 1.17, eventBias: 1.34 }, ai: { skill: 0.24, aggression: 1.3 }, note: "Mega city: kepadatan ekstrem, armada diuji. Sesi panjang: lebih banyak waktu, biaya sedikit naik." },
  { id: 89, name: "Ujian Armada", startMoney: 600, targetMoney: 6330, timeLimitSec: 105, modifiers: { incomeMul: 1.2, costMul: 1.15, eventBias: 1.38 }, ai: { skill: 0.19, aggression: 1.3 }, note: "Mega city: kepadatan ekstrem, armada diuji. Kota makin padat: penumpang sulit dialihkan saat stop penuh." },
  { id: 90, name: "Mendekati Puncak", startMoney: 600, targetMoney: 6420, timeLimitSec: 105, modifiers: { incomeMul: 1.2, costMul: 1.18, eventBias: 1.39 }, ai: { skill: 0.24, aggression: 1.38 }, note: "Mega city: kepadatan ekstrem, armada diuji. Ujian: semua tekanan naik sekaligus." },
  { id: 91, name: "Final Sepuluh", startMoney: 550, targetMoney: 6500, timeLimitSec: 115, modifiers: { incomeMul: 1.22, costMul: 1.18, eventBias: 1.38 }, ai: { skill: 0.2, aggression: 1.36 }, note: "Ujian akhir: setiap keputusan menentukan target." },
  { id: 92, name: "Tekanan Puncak", startMoney: 550, targetMoney: 6610, timeLimitSec: 115, modifiers: { incomeMul: 1.22, costMul: 1.18, eventBias: 1.44 }, ai: { skill: 0.2, aggression: 1.36 }, note: "Ujian akhir: setiap keputusan menentukan target. Lonjakan permintaan: penumpang lebih banyak." },
  { id: 93, name: "Modal Tipis", startMoney: 520, targetMoney: 6720, timeLimitSec: 115, modifiers: { incomeMul: 1.22, costMul: 1.18, eventBias: 1.38 }, ai: { skill: 0.2, aggression: 1.36 }, note: "Ujian akhir: setiap keputusan menentukan target. Modal tipis: hemat pengeluaran awal." },
  { id: 94, name: "Tarif Tinggi", startMoney: 550, targetMoney: 6830, timeLimitSec: 115, modifiers: { incomeMul: 1.26, costMul: 1.18, eventBias: 1.38 }, ai: { skill: 0.2, aggression: 1.36 }, note: "Ujian akhir: setiap keputusan menentukan target. Tarif dinaikkan: pendapatan per penumpang lebih besar." },
  { id: 95, name: "Biaya Tinggi", startMoney: 550, targetMoney: 6940, timeLimitSec: 115, modifiers: { incomeMul: 1.22, costMul: 1.22, eventBias: 1.38 }, ai: { skill: 0.2, aggression: 1.36 }, note: "Ujian akhir: setiap keputusan menentukan target. Biaya operasional naik: bus dan upgrade lebih mahal." },
  { id: 96, name: "Kota Tak Tidur", startMoney: 550, targetMoney: 7050, timeLimitSec: 115, modifiers: { incomeMul: 1.22, costMul: 1.18, eventBias: 1.46 }, ai: { skill: 0.2, aggression: 1.41 }, note: "Ujian akhir: setiap keputusan menentukan target. Rush hour: permintaan tinggi dan kota mudah panik." },
  { id: 97, name: "Disiplin Total", startMoney: 550, targetMoney: 7160, timeLimitSec: 110, modifiers: { incomeMul: 1.22, costMul: 1.18, eventBias: 1.38 }, ai: { skill: 0.2, aggression: 1.36 }, note: "Ujian akhir: setiap keputusan menentukan target. Waktu dipangkas: putuskan cepat." },
  { id: 98, name: "Kekacauan Akhir", startMoney: 550, targetMoney: 7270, timeLimitSec: 120, modifiers: { incomeMul: 1.22, costMul: 1.2, eventBias: 1.38 }, ai: { skill: 0.2, aggression: 1.36 }, note: "Ujian akhir: setiap keputusan menentukan target. Sesi panjang: lebih banyak waktu, biaya sedikit naik." },
  { id: 99, name: "Satu Langkah Lagi", startMoney: 550, targetMoney: 7380, timeLimitSec: 115, modifiers: { incomeMul: 1.22, costMul: 1.18, eventBias: 1.42 }, ai: { skill: 0.15, aggression: 1.36 }, note: "Ujian akhir: setiap keputusan menentukan target. Kota makin padat: penumpang sulit dialihkan saat stop penuh." },
  { id:100, name: "Kaisar Transportasi", startMoney: 550, targetMoney: 7490, timeLimitSec: 115, modifiers: { incomeMul: 1.22, costMul: 1.21, eventBias: 1.43 }, ai: { skill: 0.2, aggression: 1.44 }, note: "Ujian akhir: setiap keputusan menentukan target. Ujian: semua tekanan naik sekaligus." },
];

const ENDLESS_A = ["Metro", "Koridor", "Terminal", "Jaringan", "Armada", "Rute", "Kota", "Sirkuit"];
const ENDLESS_B = ["Malam", "Pagi", "Sibuk", "Hujan", "Emas", "Biru", "Merah", "Hijau"];

/** Deterministic endless level for 101+, ported from the legacy generator. */
export function generateEndlessLevel(n: number): PublicEmpireLevel {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(Number(n) || CAMPAIGN_LEVELS + 1));
  const k = num - CAMPAIGN_LEVELS;
  const rng = mulberry32(levelSeed(num));
  const pick = (values: readonly string[]): string =>
    values[Math.floor(rng() * values.length)] ?? values[0] ?? "Metro";
  const def: PublicEmpireLevel = {
    id: num,
    name: `${pick(ENDLESS_A)} ${pick(ENDLESS_B)} #${num}`,
    startMoney: Math.max(300, 550 - Math.min(250, Math.floor(k / 3))),
    targetMoney: 0,
    timeLimitSec: 110 + Math.min(50, k * 2),
    modifiers: {
      incomeMul: round2(1.2 + rng() * 0.15),
      costMul: round2(1.15 + Math.min(0.25, k * 0.002) + rng() * 0.05),
      eventBias: round2(1.3 + Math.min(0.5, k * 0.004) + rng() * 0.08),
    },
    ai: {
      skill: round2(Math.max(0.05, 0.2 - k * 0.001)),
      aggression: round2(1.3 + Math.min(0.6, k * 0.003)),
    },
    note: "Skenario endless deterministik: capai target uang sebelum waktu habis.",
    endless: true,
  };
  /* Target at most ~70% of the bot's peak, then walk it down until it clears. */
  const bot = referenceBotResult(def);
  let frac = 0.62 + Math.min(0.08, k * 0.001);
  def.targetMoney = Math.max(500, Math.floor((bot.peakMoney * frac) / 10) * 10);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const check = referenceBotResult(def);
    if (check.clearedAtSec !== null) break;
    frac -= 0.05;
    def.targetMoney = Math.max(500, Math.floor((bot.peakMoney * frac) / 10) * 10);
  }
  /* Extreme fallback: early bot death at very high levels still leaves a fair target. */
  if (referenceBotResult(def).clearedAtSec === null) {
    def.targetMoney = Math.max(300, Math.floor((def.startMoney * 0.6) / 10) * 10);
  }
  return def;
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, Math.ceil(index / 10)));
}

export const publicEmpireCampaign: LevelCampaign<PublicEmpireLevel> = {
  gameId: "public-empire-tycoon",
  levels: staticLevels("public-empire-tycoon", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `public-empire-tycoon-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): PublicEmpireLevel {
  return getLevel(publicEmpireCampaign, index).data;
}
