/*
 * Public Empire Tycoon
 * Kelola rute bus kota: kirim armada, angkut penumpang, jaga reputasi.
 *
 * Campaign: 100 level handcrafted (data statis di file ini) lalu generator
 * endless deterministik untuk level 101+. Progress: publicEmpireCampaignV1.
 */
import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "public-empire-tycoon",
  name: "Public Empire Tycoon",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Kelola rute, kirim bus, dan angkut penumpang untuk menjaga reputasi kota tetap tinggi.",
  bg: ["#0f172a", "#1e293b"],
  bestKey: "publicTransportSimBest",
};

/* ================================================================
 * SIM CORE (dipakai gameplay dan harness solvability)
 * ================================================================ */
const SIM = {
  TICK_MS: 100,
  BASE_SPAWN: 0.12,
  FARE: 10,
  DISPATCH_COST: 100,
  UPGRADE_COST: 300,
  UPGRADE_CAP: 15,
  BUS_CAPACITY: 25,
  WAIT_TICKS: 3,
  MOVE_PER_TICK: 4,
};

const STOP_LAYOUT = [
  { id: 1, x: 150, y: 150, name: "Terminal A", capacity: 20 },
  { id: 2, x: 480, y: 150, name: "Pasar", capacity: 30 },
  { id: 3, x: 810, y: 150, name: "Stasiun", capacity: 40 },
  { id: 4, x: 150, y: 390, name: "Kampus", capacity: 25 },
  { id: 5, x: 480, y: 390, name: "Mall", capacity: 35 },
  { id: 6, x: 810, y: 390, name: "Terminal B", capacity: 20 },
];

const ROUTE_LAYOUT = [
  { id: 1, name: "Rute Merah", stopIds: [1, 2, 3], color: "#ef4444" },
  { id: 2, name: "Rute Biru", stopIds: [4, 5, 6], color: "#3b82f6" },
  { id: 3, name: "Rute Hijau", stopIds: [1, 5, 3], color: "#22c55e" },
];

const DEFAULT_MODIFIERS = Object.freeze({ incomeMul: 1, costMul: 1, eventBias: 1 });
const DEFAULT_AI = Object.freeze({ skill: 0.35, aggression: 1 });

/* ================================================================
 * CAMPAIGN · 100 level handcrafted + endless 101+
 * ================================================================ */
const CAMPAIGN_KEY = "publicEmpireCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_TOTAL = 100;
const LEGACY_BEST_KEY = "publicTransportSimBest";

/*
 * Shape level (adapted ke mekanik simulator ini):
 * { id, name, startMoney, targetMoney, timeLimitSec,
 *   modifiers: { incomeMul, costMul, eventBias },
 *   ai: { skill, aggression }, note }
 *
 * - startMoney/targetMoney: modal awal dan target uang (menang saat money >= target).
 * - timeLimitSec: batas waktu; kalah jika habis.
 * - modifiers.incomeMul: pengali tarif per penumpang.
 * - modifiers.costMul: pengali biaya kirim bus + upgrade kapasitas.
 * - modifiers.eventBias: pengali laju kedatangan penumpang.
 * - ai.skill: peluang kota mengalihkan penumpang saat stop penuh (meredam denda reputasi).
 * - ai.aggression: pengali denda reputasi saat stop penuh.
 *
 * Solvability: setiap target divalidasi dengan referenceBotResult() (bot 2 aksi/detik).
 * targetMoney selalu <= 75% puncak uang bot dan tercapai sebelum batas waktu; angka
 * hasil validasi sudah dibekukan sebagai literal di bawah.
 */
export const LEVELS = [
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

const LEVEL_BY_ID = new Map(LEVELS.map((level) => [level.id, level]));

/* ================================================================
 * RNG + SIMULASI MURNI
 * ================================================================ */
function mulberry32(a) {
  let s = a >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function levelSeed(n) {
  return Math.imul(Math.floor(n) || 1, 2654435761) >>> 0;
}

function createSim(def, rng = null) {
  return {
    def: def || null,
    rng: rng || null,
    money: def ? def.startMoney : 1000,
    reputation: def && def.startReputation != null ? def.startReputation : 100,
    time: 0,
    stops: STOP_LAYOUT.map((stop) => ({ ...stop, passengers: 0 })),
    routes: ROUTE_LAYOUT.map((route) => ({ ...route, stopIds: route.stopIds.slice() })),
    buses: [],
    busSeq: 0,
    dispatched: 0,
    upgrades: 0,
  };
}

function modsOf(sim) {
  return (sim && sim.def && sim.def.modifiers) || DEFAULT_MODIFIERS;
}

function aiOf(sim) {
  return (sim && sim.def && sim.def.ai) || DEFAULT_AI;
}

function stepSim(sim) {
  if (!sim || sim.reputation <= 0) return;
  const mods = modsOf(sim);
  const ai = aiOf(sim);
  const rand = sim.rng || Math.random;
  sim.time += 1;

  /* Kedatangan penumpang di tiap stop; stop penuh menekan reputasi. */
  for (const stop of sim.stops) {
    if (rand() >= SIM.BASE_SPAWN * mods.eventBias) continue;
    if (stop.passengers < stop.capacity) {
      stop.passengers += 1;
    } else if (rand() < (ai.skill || 0)) {
      const free = sim.stops.filter((other) => other.id !== stop.id && other.passengers < other.capacity);
      if (free.length) free[Math.floor(rand() * free.length)].passengers += 1;
      else sim.reputation = Math.max(0, sim.reputation - 0.5 * ai.aggression);
    } else {
      sim.reputation = Math.max(0, sim.reputation - 0.5 * ai.aggression);
    }
  }

  /* Bus berputar di rutenya: tunggu 3 tick, naik penumpang, lalu jalan. */
  for (const bus of sim.buses) {
    const route = sim.routes.find((item) => item.id === bus.routeId);
    if (!route) continue;
    if (bus.state === "waiting") {
      const stop = sim.stops.find((item) => item.id === route.stopIds[bus.currentStopIndex]);
      if (stop && stop.passengers > 0 && bus.passengers < bus.maxPassengers) {
        const canBoard = Math.min(stop.passengers, bus.maxPassengers - bus.passengers);
        stop.passengers -= canBoard;
        bus.passengers += canBoard;
        sim.money += Math.round(canBoard * SIM.FARE * mods.incomeMul);
      }
      bus.waitTime = (bus.waitTime || 0) + 1;
      if (bus.waitTime >= SIM.WAIT_TICKS) {
        bus.state = "moving";
        bus.progress = 0;
        bus.waitTime = 0;
      }
    } else if (bus.state === "moving") {
      bus.progress += SIM.MOVE_PER_TICK;
      if (bus.progress >= 100) {
        bus.currentStopIndex = (bus.currentStopIndex + 1) % route.stopIds.length;
        bus.state = "waiting";
        bus.progress = 0;
        if (bus.currentStopIndex === 0) bus.passengers = 0;
      }
    }
  }
}

function dispatchCostOf(sim) {
  return Math.round(SIM.DISPATCH_COST * modsOf(sim).costMul);
}

function upgradeCostOf(sim) {
  return Math.round(SIM.UPGRADE_COST * modsOf(sim).costMul);
}

function simDispatch(sim, routeId) {
  if (!sim) return false;
  const cost = dispatchCostOf(sim);
  if (sim.money < cost) return false;
  const route = sim.routes.find((item) => item.id === routeId);
  if (!route) return false;
  const busAtStart = sim.buses.find((bus) => bus.routeId === routeId && bus.currentStopIndex === 0 && bus.state === "waiting");
  if (busAtStart) return false;
  sim.money -= cost;
  sim.dispatched = (sim.dispatched || 0) + 1;
  sim.busSeq = (sim.busSeq || 0) + 1;
  sim.buses.push({
    id: `bus_${sim.busSeq}`,
    routeId,
    currentStopIndex: 0,
    progress: 0,
    passengers: 0,
    maxPassengers: SIM.BUS_CAPACITY,
    state: "waiting",
    waitTime: 0,
  });
  return true;
}

function simUpgrade(sim) {
  if (!sim) return false;
  const cost = upgradeCostOf(sim);
  if (sim.money < cost) return false;
  sim.money -= cost;
  sim.upgrades = (sim.upgrades || 0) + 1;
  for (const stop of sim.stops) stop.capacity += SIM.UPGRADE_CAP;
  return true;
}

/* ================================================================
 * REFERENCE BOT (validasi solvability level)
 * ================================================================ */
function botAct(sim) {
  if (!sim || sim.reputation <= 0) return;
  const upCost = upgradeCostOf(sim);
  const pressure = Math.max(...sim.stops.map((stop) => stop.passengers / stop.capacity));
  const nearFull = sim.stops.some((stop) => stop.capacity - stop.passengers <= 2);
  if (sim.money >= upCost && (nearFull || pressure >= 0.85)) {
    simUpgrade(sim);
    return;
  }
  const cost = dispatchCostOf(sim);
  if (sim.money < cost) return;
  let best = null;
  let bestDemand = 0;
  for (const route of sim.routes) {
    const busy = sim.buses.some((bus) => bus.routeId === route.id && bus.currentStopIndex === 0 && bus.state === "waiting");
    if (busy) continue;
    const demand = route.stopIds.reduce((sum, id) => sum + (sim.stops.find((stop) => stop.id === id)?.passengers || 0), 0);
    if (demand > bestDemand) { bestDemand = demand; best = route; }
  }
  if (best && bestDemand >= 6) simDispatch(sim, best.id);
}

/**
 * Simulasi bot referensi: kirim bus ke rute dengan permintaan tertinggi,
 * upgrade saat stop hampir penuh, maksimal `actionsPerSec` aksi per detik.
 * Dipakai untuk memvalidasi targetMoney level 1-100 dan target endless.
 */
export function referenceBotResult(level, { actionsPerSec = 2 } = {}) {
  const def = {
    ...level,
    modifiers: { ...DEFAULT_MODIFIERS, ...(level.modifiers || {}) },
    ai: { ...DEFAULT_AI, ...(level.ai || {}) },
  };
  const rng = mulberry32(levelSeed(def.id));
  const sim = createSim(def, rng);
  const ticks = Math.max(1, Math.round((def.timeLimitSec || 1) * 10));
  const actionEvery = Math.max(1, Math.round(10 / Math.max(0.5, actionsPerSec)));
  const target = def.targetMoney > 0 ? def.targetMoney : Infinity;
  let peak = sim.money;
  let clearedAtTick = null;
  for (let tick = 0; tick < ticks; tick++) {
    if (tick % actionEvery === 0) botAct(sim);
    stepSim(sim);
    if (sim.money > peak) peak = sim.money;
    if (clearedAtTick === null && sim.money >= target) clearedAtTick = tick;
    if (sim.reputation <= 0) break;
  }
  return {
    finalMoney: sim.money,
    peakMoney: peak,
    clearedAtSec: clearedAtTick === null ? null : Math.round(clearedAtTick / 10),
    reputationLeft: Math.round(sim.reputation * 10) / 10,
    dispatched: sim.dispatched,
    upgrades: sim.upgrades,
    dead: sim.reputation <= 0,
  };
}

/* ================================================================
 * ENDLESS GENERATOR (level 101+)
 * ================================================================ */
const ENDLESS_A = ["Metro", "Koridor", "Terminal", "Jaringan", "Armada", "Rute", "Kota", "Sirkuit"];
const ENDLESS_B = ["Malam", "Pagi", "Sibuk", "Hujan", "Emas", "Biru", "Merah", "Hijau"];

export function generateEndlessLevel(n) {
  const num = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(+n || (CAMPAIGN_TOTAL + 1)));
  const k = num - CAMPAIGN_TOTAL;
  const rng = mulberry32(levelSeed(num));
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const def = {
    id: num,
    name: `${pick(ENDLESS_A)} ${pick(ENDLESS_B)} #${num}`,
    startMoney: Math.max(300, 550 - Math.min(250, Math.floor(k / 3))),
    targetMoney: 0,
    timeLimitSec: 110 + Math.min(50, k * 2),
    modifiers: {
      incomeMul: Math.round((1.2 + rng() * 0.15) * 100) / 100,
      costMul: Math.round((1.15 + Math.min(0.25, k * 0.002) + rng() * 0.05) * 100) / 100,
      eventBias: Math.round((1.3 + Math.min(0.5, k * 0.004) + rng() * 0.08) * 100) / 100,
    },
    ai: {
      skill: Math.round(Math.max(0.05, 0.2 - k * 0.001) * 100) / 100,
      aggression: Math.round((1.3 + Math.min(0.6, k * 0.003)) * 100) / 100,
    },
    note: "Skenario endless deterministik: capai target uang sebelum waktu habis.",
    endless: true,
  };
  /* Validasi target terhadap bot referensi: maksimal 70% puncak bot. */
  const bot = referenceBotResult(def);
  let frac = 0.62 + Math.min(0.08, k * 0.001);
  def.targetMoney = Math.max(500, Math.floor((bot.peakMoney * frac) / 10) * 10);
  for (let attempt = 0; attempt < 5; attempt++) {
    const check = referenceBotResult(def);
    if (check.clearedAtSec !== null) break;
    frac -= 0.05;
    def.targetMoney = Math.max(500, Math.floor((bot.peakMoney * frac) / 10) * 10);
  }
  /* Fallback ekstrem (bot mati dini di level tak terbatas): target mudah pasti tercapai. */
  if (referenceBotResult(def).clearedAtSec === null) {
    def.targetMoney = Math.max(300, Math.floor((def.startMoney * 0.6) / 10) * 10);
  }
  return def;
}

export function getLevelDef(n) {
  const num = Math.max(1, Math.floor(+n || 1));
  if (num <= CAMPAIGN_TOTAL) return LEVEL_BY_ID.get(num) || LEVELS[0];
  return generateEndlessLevel(num);
}

/* ================================================================
 * PROGRESS CAMPAIGN (versioned, reset progres lama)
 * ================================================================ */
function freshCampaign() {
  return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, cleared: 0, bestByLevel: {} };
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) {
      /* Migrasi: buang rekor random prototipe agar tidak bocor ke campaign. */
      try { localStorage.removeItem(LEGACY_BEST_KEY); } catch (e) { /* storage blocked */ }
      return freshCampaign();
    }
    const data = JSON.parse(raw);
    if (!data || data.schemaVersion !== CAMPAIGN_SCHEMA) return freshCampaign();
    return {
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.min(CAMPAIGN_TOTAL + 9999, Math.floor(Number(data.unlocked)) || 1)),
      cleared: Math.max(0, Math.floor(Number(data.cleared)) || 0),
      bestByLevel: data.bestByLevel && typeof data.bestByLevel === "object" ? data.bestByLevel : {},
    };
  } catch (e) {
    return freshCampaign();
  }
}

function saveCampaign(progress) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(progress.unlocked) || 1)),
      cleared: Math.max(0, Math.floor(Number(progress.cleared) || 0)),
      bestByLevel: progress.bestByLevel || {},
    }));
  } catch (e) { /* storage blocked */ }
}

/* ================================================================
 * MOUNT
 * ================================================================ */
export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  let gameInterval = null;
  let bestScore = 0;
  try { bestScore = parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0; } catch (e) { /* storage blocked */ }
  let campaign = null;
  let campaignLevel = 1;
  let run = null;
  let paused = false;
  let helpPaused = false;

  const ui = createGameShell(root, {
    prefix: "public-empire-tycoon",
    category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "money", label: "UANG" },
        { key: "target", label: "TARGET" },
        { key: "time", label: "WAKTU" },
        { key: "reputation", label: "REPUTASI", type: "bar" },
        { key: "buses", label: "ARMADA", priority: "low" },
        { key: "best", label: "REKOR", priority: "low" },
      ],
      values: { level: "1/100", money: "$1000", target: "$0", time: "60s", reputation: 100, buses: "0 Bus", best: "$0" },
    },
    board: { type: "canvas", width: 960, height: 540 },
    controls: [
      { label: "Kirim Bus Merah ($100)", attrs: { id: "btn-dispatch-1", "data-action": "dispatch", "data-payload": JSON.stringify({ routeId: 1 }) } },
      { label: "Kirim Bus Biru ($100)", attrs: { id: "btn-dispatch-2", "data-action": "dispatch", "data-payload": JSON.stringify({ routeId: 2 }) } },
      { label: "Kirim Bus Hijau ($100)", attrs: { id: "btn-dispatch-3", "data-action": "dispatch", "data-payload": JSON.stringify({ routeId: 3 }) } },
      { label: "Upgrade Kapasitas ($300)", attrs: { id: "btn-upgrade", "data-action": "upgrade" } },
    ],
    overlays: {
      over: {
        title: '<span id="over-title">Level Selesai</span>',
        body: '<p id="over-reason"></p><p id="over-score"></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" id="over-note"></span>' +
          '<button class="gui-btn gui-primary" type="button" data-ui-action="next" id="over-next">Level Berikutnya</button>' +
          '<button class="gui-btn" type="button" data-ui-action="retry">Ulangi</button>' +
          '<button class="gui-btn" type="button" data-ui-action="exit" data-exit>Keluar</button></div>',
      },
      pause: {
        title: "Jeda",
        body: "<p>Waktu dan simulasi kota berhenti selama jeda.</p>",
        primary: "Lanjut",
        primaryAction: "resume",
      },
      cheats: {
        title: "Cheat",
        closeLabel: "Tutup",
        closeAction: "cheats-close",
        body: "<p>Cheat menandai level ini; progres campaign tidak disimpan.</p>",
        cardActions: [
          { key: "cheat", value: "money", label: "+$500 uang", hint: "RUN" },
          { key: "cheat", value: "time", label: "+30 detik", hint: "RUN" },
          { key: "cheat", value: "win", label: "Menang instan", hint: "RUN" },
        ],
        note: "Hanya tersedia di mode campaign solo.",
      },
      help: {
        title: "Cara Bermain",
        sections: [
          {
            title: "Campaign",
            items: [
              "Mode campaign berisi 100 level handcrafted, lalu endless dari level 101+.",
              "Setiap level punya target uang dan batas waktu. Capai target sebelum waktu habis untuk membuka level berikutnya.",
              "Kalah, kehabisan waktu, atau reputasi habis? Ulangi level yang sama. Progress tersimpan di level yang sudah terbuka.",
              "Campaign berjalan solo. Mode online room tetap tersedia untuk bermain bersama.",
            ],
          },
          {
            title: "Cara Main",
            items: [
              "Klik 'Kirim Bus' untuk mengirim bus ke rute tertentu (biaya $100 x modifier level).",
              "Bus mengambil penumpang di setiap pemberhentian; penumpang membayar tarif per orang.",
              "Upgrade kapasitas stop untuk mencegah reputasi turun saat stop penuh.",
              "Reputasi 0% atau waktu habis = level gagal.",
            ],
          },
          {
            title: "Modifier Level",
            items: [
              "Setiap level punya tarif, biaya, dan laju penumpang berbeda (lihat catatan level di atas papan).",
              "Permintaan tinggi: kota cepat ramai, manfaatkan armada.",
              "Biaya naik: hemat dispatch dan upgrade hanya saat perlu.",
              "Kota padat: penumpang makin sulit dialihkan saat stop penuh, jaga kapasitas.",
            ],
          },
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
    },
  });

  const canvas = ui.canvas;
  const ctx = canvas ? canvas.getContext("2d") : null;

  function showOverlay(name) { ui.show(name); }
  function hideOverlay(name) { ui.hide(name); }

  function refreshControlLabels() {
    const dispatchCost = dispatchCostOf(state);
    const upgradeCost = upgradeCostOf(state);
    const routeNames = ["Merah", "Biru", "Hijau"];
    routeNames.forEach((label, index) => {
      const node = root.querySelector(`#btn-dispatch-${index + 1} .gui-btn-label`);
      if (node) node.textContent = `Kirim Bus ${label} ($${dispatchCost})`;
    });
    const up = root.querySelector("#btn-upgrade .gui-btn-label");
    if (up) up.textContent = `Upgrade Kapasitas ($${upgradeCost})`;
  }

  function updateHud() {
    if (!state) return;
    const def = run?.def;
    const remaining = run ? Math.max(0, Math.ceil(run.ticksLeft / 10)) : 0;
    const clock = `${Math.floor(state.time / 60)}h ${state.time % 60}m`;
    ui.setChip("level", online ? "Online" : campaignLevel > CAMPAIGN_TOTAL ? `${campaignLevel}+` : `${campaignLevel}/${CAMPAIGN_TOTAL}`);
    ui.setChip("money", `$${Math.floor(state.money)}`);
    ui.setChip("target", !online && def ? `$${def.targetMoney}` : "—");
    ui.setChip("time", online ? clock : `${remaining}s`);
    ui.setChip("reputation", Math.max(0, Math.min(100, state.reputation)));
    ui.setChip("buses", `${state.buses.length} Bus`);
    const best = online ? bestScore : (Number(campaign?.bestByLevel?.[String(campaignLevel)]) || 0);
    ui.setChip("best", `$${best}`);
    refreshControlLabels();
  }

  function render() {
    if (!ctx || !state) return;
    const width = canvas.width;
    const height = canvas.height;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, width, height);

    if (run) {
      const def = run.def;
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "bold 16px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(`Level ${def.id}${def.endless ? " · Endless" : ""} · ${def.name}`, 16, 24);
      ctx.textAlign = "right";
      ctx.fillText(`Target $${def.targetMoney}`, width - 16, 24);
      ctx.textAlign = "left";
      ctx.font = "11px system-ui, sans-serif";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(def.note || "", 16, 42);
    }

    if (state.reputation <= 0) {
      ctx.fillStyle = "rgba(239, 68, 68, 0.25)";
      ctx.fillRect(0, 0, width, height);
    }

    /* Rute */
    state.routes.forEach((route) => {
      ctx.strokeStyle = route.color;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      route.stopIds.forEach((stopId, index) => {
        const stop = state.stops.find((item) => item.id === stopId);
        if (stop) {
          if (index === 0) ctx.moveTo(stop.x, stop.y);
          else ctx.lineTo(stop.x, stop.y);
        }
      });
      const firstStop = state.stops.find((item) => item.id === route.stopIds[0]);
      if (firstStop) ctx.lineTo(firstStop.x, firstStop.y);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    /* Stop */
    state.stops.forEach((stop) => {
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.arc(stop.x, stop.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.stroke();

      if (stop.passengers > 0) {
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath();
        ctx.arc(stop.x, stop.y - 22, 6 + Math.min(stop.passengers, 8), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#000000";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(stop.passengers, stop.x, stop.y - 22);
      }

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(stop.name, stop.x, stop.y + 18);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "11px sans-serif";
      ctx.fillText(`Kap: ${stop.passengers}/${stop.capacity}`, stop.x, stop.y + 36);
    });

    /* Bus */
    state.buses.forEach((bus) => {
      const route = state.routes.find((item) => item.id === bus.routeId);
      if (!route) return;
      const currentStop = state.stops.find((item) => item.id === route.stopIds[bus.currentStopIndex]);
      const nextStop = state.stops.find((item) => item.id === route.stopIds[(bus.currentStopIndex + 1) % route.stopIds.length]);
      if (!currentStop || !nextStop) return;
      let x = currentStop.x;
      let y = currentStop.y;
      if (bus.state === "moving") {
        const t = bus.progress / 100;
        x = currentStop.x + (nextStop.x - currentStop.x) * t;
        y = currentStop.y + (nextStop.y - currentStop.y) * t;
      }
      ctx.fillStyle = route.color;
      ctx.fillRect(x - 14, y - 10, 28, 20);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 14, y - 10, 28, 20);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(bus.passengers, x, y);
    });

    updateHud();
  }

  function publish() {
    render();
    if (online && room.isHost) {
      room.publishState(state).catch(console.warn);
    }
  }

  function applyAction(action, actor) {
    if (!state || (run && run.over)) return;
    if (action.type === "dispatch") {
      simDispatch(state, action.payload?.routeId);
    } else if (action.type === "upgrade") {
      simUpgrade(state);
    }
    publish();
    if (run && !online && !run.over && state.money >= run.def.targetMoney) finishRun(true);
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  function finishRun(won, reason = "") {
    if (!run || run.over) return;
    run.over = true;
    run.won = Boolean(won);
    const def = run.def;
    const money = Math.floor(state.money);
    const cheated = run.cheated;

    if (won && !cheated) {
      campaign.cleared = Math.max(campaign.cleared || 0, campaignLevel);
      campaign.unlocked = Math.max(campaign.unlocked || 1, campaignLevel + 1);
      campaign.bestByLevel = campaign.bestByLevel || {};
      const key = String(campaignLevel);
      campaign.bestByLevel[key] = Math.max(Number(campaign.bestByLevel[key]) || 0, money);
      saveCampaign(campaign);
    }

    const title = root.querySelector("#over-title");
    const reasonEl = root.querySelector("#over-reason");
    const score = root.querySelector("#over-score");
    const note = root.querySelector("#over-note");
    const nextBtn = root.querySelector("#over-next");
    const endless = campaignLevel > CAMPAIGN_TOTAL;
    if (title) title.textContent = won ? `Level ${campaignLevel}${endless ? " (Endless)" : ""} Selesai` : "Level Gagal";
    if (reasonEl) {
      reasonEl.textContent = won
        ? `Target $${def.targetMoney} tercapai dengan $${money}.`
        : `${reason || "Target belum tercapai."} Target $${def.targetMoney}, uang akhir $${money}.`;
    }
    if (score) score.textContent = `Level ${campaignLevel} · ${def.name} · Sisa waktu ${Math.max(0, Math.ceil(run.ticksLeft / 10))}s`;
    if (note) note.textContent = cheated ? "Cheat aktif: progres tidak disimpan." : won ? "Level berikutnya terbuka." : "Coba lagi untuk membuka level ini.";
    if (nextBtn) {
      nextBtn.hidden = !won || cheated;
      nextBtn.textContent = campaignLevel === CAMPAIGN_TOTAL ? "Mulai Endless 101" : "Level Berikutnya";
    }
    updateHud();
    showOverlay("over");
  }

  function startLevel(levelNum) {
    if (online) return;
    const def = getLevelDef(levelNum);
    campaignLevel = def.id;
    paused = false;
    helpPaused = false;
    run = {
      def,
      ticksLeft: def.timeLimitSec * 10,
      over: false,
      won: false,
      cheated: false,
    };
    state = createSim(def, mulberry32(levelSeed(def.id)));
    hideOverlay("over");
    hideOverlay("pause");
    hideOverlay("help");
    hideOverlay("cheats");
    updateHud();
    render();
  }

  function nextLevel() {
    if (!run || !run.won || run.cheated) return;
    startLevel(campaignLevel + 1);
  }

  function pauseGame() {
    if (online || !run || run.over || paused) return;
    paused = true;
    showOverlay("pause");
  }

  function resumeGame() {
    paused = false;
    helpPaused = false;
    hideOverlay("pause");
    hideOverlay("help");
  }

  function openHelp() {
    if (run && !run.over && !paused) {
      paused = true;
      helpPaused = true;
    }
    showOverlay("help");
  }

  function closeHelp() {
    if (helpPaused) {
      paused = false;
      helpPaused = false;
    }
    hideOverlay("help");
  }

  function applyCheat(kind) {
    if (online || !run || run.over) return;
    run.cheated = true;
    if (kind === "money") {
      state.money += 500;
    } else if (kind === "time") {
      run.ticksLeft += 300;
    } else if (kind === "win") {
      finishRun(true);
      return;
    }
    hideOverlay("cheats");
    updateHud();
    render();
  }

  function handleClick(event) {
    if (event.target.closest("[data-exit]")) { onExit(); return; }
    if (event.target.closest("[data-help]")) { openHelp(); return; }
    if (event.target.closest("[data-cheats]")) { if (!online) showOverlay("cheats"); return; }
    if (event.target.closest("[data-pause]")) { pauseGame(); return; }
    if (event.target.closest("[data-restart]")) { if (!online && run) startLevel(campaignLevel); return; }
    if (event.target.closest('[data-ui-action="help-close"]')) { closeHelp(); return; }
    if (event.target.closest('[data-ui-action="resume"]')) { resumeGame(); return; }
    if (event.target.closest('[data-ui-action="cheats-close"]')) { hideOverlay("cheats"); return; }
    if (event.target.closest('[data-ui-action="next"]')) { nextLevel(); return; }
    if (event.target.closest('[data-ui-action="retry"]')) { startLevel(campaignLevel); return; }
    if (event.target.closest('[data-ui-action="exit"]')) { onExit(); return; }
    const cheatBtn = event.target.closest("[data-cheat]");
    if (cheatBtn) { applyCheat(cheatBtn.dataset.cheat); return; }

    const actionBtn = event.target.closest("[data-action]");
    if (actionBtn) {
      const actionType = actionBtn.dataset.action;
      let payload = {};
      if (actionBtn.dataset.payload) {
        try { payload = JSON.parse(actionBtn.dataset.payload); } catch (e) { console.warn("Invalid payload", e); }
      }
      submitAction({ type: actionType, payload });
    }
  }

  function startGameLoop() {
    if (gameInterval) clearInterval(gameInterval);
    gameInterval = setInterval(() => {
      if (online && !room.isHost) return;
      if (!state) return;
      if (run && (run.over || paused)) return;

      stepSim(state);

      if (online) {
        if (state.money > bestScore) {
          bestScore = state.money;
          try { localStorage.setItem(META.bestKey, String(bestScore)); } catch (e) { /* storage blocked */ }
        }
      } else if (run) {
        run.ticksLeft -= 1;
        if (state.reputation <= 0) { finishRun(false, "Reputasi kota habis."); return; }
        if (state.money >= run.def.targetMoney) { finishRun(true); return; }
        if (run.ticksLeft <= 0) { finishRun(false, "Waktu habis."); return; }
      }
      publish();
    }, SIM.TICK_MS);
  }

  root.addEventListener("click", handleClick);

  if (online) {
    room.onRoom((nextRoom) => {
      roomData = nextRoom;
      render();
    });
    if (room.isHost) {
      state = createSim(null, null);
      publish();
      startGameLoop();
      room.onAction((action) => applyAction(action, 1));
    } else {
      room.onState((nextState) => {
        state = nextState;
        render();
      });
    }
  } else {
    campaign = loadCampaign();
    campaignLevel = Math.max(1, campaign.unlocked || 1);
    startLevel(campaignLevel);
    startGameLoop();
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      if (gameInterval) clearInterval(gameInterval);
    },
  };
}
