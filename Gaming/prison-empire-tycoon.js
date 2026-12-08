/*
 * Prison Empire Tycoon
 * Bangun dan kelola penjara: sel, penjaga, makanan, keamanan, dan kepuasan.
 *
 * Campaign: 100 level handcrafted (data statis di file ini) lalu generator
 * endless untuk level 101+. Progress disimpan di prisonEmpireCampaignV1.
 */
import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "prison-empire-tycoon",
  name: "Prison Empire",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Bangun dan kelola penjara Anda. Bangun sel, rekrut penjaga, dan jaga agar tahanan tetap bahagia dan aman.",
  bg: ["#1e293b", "#0f172a"],
  bestKey: "prisonEmpireBestMoney",
};

/* ================================================================
 * CAMPAIGN · 100 level handcrafted + endless 101+
 * ================================================================ */
const CAMPAIGN_KEY = "prisonEmpireCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_BEST_KEY = "prisonEmpireBestMoney";
const MAX_PREDEFINED = 100;
const MAX_LEVEL = MAX_PREDEFINED + 9999;
const GRID_COLS = 12;
const GRID_ROWS = 6;
const MAX_CELLS = GRID_COLS * GRID_ROWS;
const CELL_INCOME = 50;
const BASE_COSTS = { cell: 500, guard: 200, food: 300 };

/*
 * Shape level (adaptasi Simulation untuk game hari-ke-hari):
 * { id, name, startMoney, targetMoney, dayLimit,
 *   modifiers: { incomeMul, costMul, eventBias },
 *   ai: { skill, aggression }, note }
 *
 * - dayLimit menggantikan timeLimitSec: permainan berbasis giliran "Hari
 *   Berikutnya", jadi batas waktu = jumlah hari yang boleh diproses.
 * - ai.skill = ketelitian AI inspektur (dampak insiden), ai.aggression =
 *   peluang insiden harian. eventBias menambah peluang insiden.
 *
 * Setiap targetMoney divalidasi dengan simulateReferenceBot(): target <= 75%
 * hasil bot, jadi level pasti bisa diselesaikan.
 */
export const LEVELS = [
  { id:   1, name: "Hari Pertama", startMoney: 1000, targetMoney: 1300, dayLimit: 12, modifiers: { incomeMul: 1.12, costMul: 0.95, eventBias: 0 }, ai: { skill: 0.05, aggression: 0.05 }, note: "Kenali alur: bangun sel, rekrut penjaga, lalu lanjut hari." },
  { id:   2, name: "Sel Baru", startMoney: 996, targetMoney: 1340, dayLimit: 12, modifiers: { incomeMul: 1.12, costMul: 0.95, eventBias: 0 }, ai: { skill: 0.05, aggression: 0.06 }, note: "Sel menambah pendapatan harian." },
  { id:   3, name: "Penjaga Pertama", startMoney: 992, targetMoney: 1380, dayLimit: 13, modifiers: { incomeMul: 1.12, costMul: 0.96, eventBias: 0.01 }, ai: { skill: 0.06, aggression: 0.06 }, note: "Penjaga mencegah denda keamanan." },
  { id:   4, name: "Dapur Bersih", startMoney: 988, targetMoney: 1420, dayLimit: 13, modifiers: { incomeMul: 1.11, costMul: 0.96, eventBias: 0.01 }, ai: { skill: 0.06, aggression: 0.07 }, note: "Perbaiki makanan saat kepuasan turun." },
  { id:   5, name: "Hari Sibuk", startMoney: 984, targetMoney: 1460, dayLimit: 13, modifiers: { incomeMul: 1.11, costMul: 0.96, eventBias: 0.01 }, ai: { skill: 0.07, aggression: 0.07 }, note: "Keseimbangan sel dan penjaga." },
  { id:   6, name: "Anggaran Ketat", startMoney: 980, targetMoney: 1500, dayLimit: 13, modifiers: { incomeMul: 1.11, costMul: 0.97, eventBias: 0.02 }, ai: { skill: 0.07, aggression: 0.08 }, note: "Belanja hanya yang menguntungkan." },
  { id:   7, name: "Inspeksi Ringan", startMoney: 976, targetMoney: 1540, dayLimit: 14, modifiers: { incomeMul: 1.11, costMul: 0.97, eventBias: 0.02 }, ai: { skill: 0.07, aggression: 0.08 }, note: "Inspeksi mulai datang; jaga keamanan." },
  { id:   8, name: "Tahanan Baru", startMoney: 972, targetMoney: 1580, dayLimit: 18, modifiers: { incomeMul: 1.1, costMul: 0.97, eventBias: 0.02 }, ai: { skill: 0.08, aggression: 0.09 }, note: "Kapasitas vs keamanan." },
  { id:   9, name: "Malam Panjang", startMoney: 968, targetMoney: 1620, dayLimit: 14, modifiers: { incomeMul: 1.1, costMul: 0.97, eventBias: 0.02 }, ai: { skill: 0.08, aggression: 0.09 }, note: "Hari lebih panjang, rencanakan investasi." },
  { id:  10, name: "Ujian Awal", startMoney: 964, targetMoney: 1660, dayLimit: 19, modifiers: { incomeMul: 1.1, costMul: 0.98, eventBias: 0.03 }, ai: { skill: 0.09, aggression: 0.1 }, note: "Ujian pertama: target lebih tinggi." },
  { id:  11, name: "Blok A", startMoney: 960, targetMoney: 1700, dayLimit: 15, modifiers: { incomeMul: 1.1, costMul: 0.98, eventBias: 0.03 }, ai: { skill: 0.09, aggression: 0.1 }, note: "Blok baru: jaga keseimbangan sel dan penjaga." },
  { id:  12, name: "Blok B", startMoney: 956, targetMoney: 1740, dayLimit: 25, modifiers: { incomeMul: 1.09, costMul: 0.98, eventBias: 0.03 }, ai: { skill: 0.09, aggression: 0.11 }, note: "Dua blok butuh penjaga ekstra." },
  { id:  13, name: "Pasar Penjara", startMoney: 952, targetMoney: 1780, dayLimit: 17, modifiers: { incomeMul: 1.09, costMul: 0.99, eventBias: 0.04 }, ai: { skill: 0.1, aggression: 0.11 }, note: "Pendapatan naik perlahan; sabar berinvestasi." },
  { id:  14, name: "Kantin Ramai", startMoney: 948, targetMoney: 1820, dayLimit: 20, modifiers: { incomeMul: 1.09, costMul: 0.99, eventBias: 0.04 }, ai: { skill: 0.1, aggression: 0.12 }, note: "Kepuasan menopang pendapatan harian." },
  { id:  15, name: "Tambahan Penjaga", startMoney: 944, targetMoney: 1860, dayLimit: 16, modifiers: { incomeMul: 1.09, costMul: 0.99, eventBias: 0.04 }, ai: { skill: 0.11, aggression: 0.12 }, note: "Keamanan tinggi mengundang hibah inspeksi." },
  { id:  16, name: "Audit Keamanan", startMoney: 940, targetMoney: 1900, dayLimit: 16, modifiers: { incomeMul: 1.08, costMul: 1, eventBias: 0.05 }, ai: { skill: 0.11, aggression: 0.13 }, note: "Audit: penjaga cukup = hibah." },
  { id:  17, name: "Sel Penuh", startMoney: 936, targetMoney: 1940, dayLimit: 16, modifiers: { incomeMul: 1.08, costMul: 1, eventBias: 0.05 }, ai: { skill: 0.11, aggression: 0.13 }, note: "Sel penuh menaikkan pendapatan, tapi butuh penjaga." },
  { id:  18, name: "Jadwal Ketat", startMoney: 932, targetMoney: 1980, dayLimit: 19, modifiers: { incomeMul: 1.08, costMul: 1, eventBias: 0.05 }, ai: { skill: 0.12, aggression: 0.14 }, note: "Setiap hari berhitung; jangan belanja asal." },
  { id:  19, name: "Lembur", startMoney: 928, targetMoney: 2020, dayLimit: 29, modifiers: { incomeMul: 1.08, costMul: 1, eventBias: 0.05 }, ai: { skill: 0.12, aggression: 0.14 }, note: "Hari lebih panjang: investasi sel lebih layak." },
  { id:  20, name: "Setengah Blok", startMoney: 924, targetMoney: 2060, dayLimit: 29, modifiers: { incomeMul: 1.07, costMul: 1.01, eventBias: 0.06 }, ai: { skill: 0.13, aggression: 0.15 }, note: "Separuh perjalanan awal; target makin serius." },
  { id:  21, name: "Anggaran Terbatas", startMoney: 920, targetMoney: 2100, dayLimit: 22, modifiers: { incomeMul: 1.07, costMul: 1.01, eventBias: 0.06 }, ai: { skill: 0.13, aggression: 0.15 }, note: "Modal terbatas: pilih aksi paling untung." },
  { id:  22, name: "Kerusuhan Kecil", startMoney: 916, targetMoney: 2140, dayLimit: 22, modifiers: { incomeMul: 1.07, costMul: 1.01, eventBias: 0.06 }, ai: { skill: 0.13, aggression: 0.16 }, note: "Kerusuhan mulai muncul; jaga kepuasan." },
  { id:  23, name: "Denda Pertama", startMoney: 912, targetMoney: 2180, dayLimit: 22, modifiers: { incomeMul: 1.07, costMul: 1.02, eventBias: 0.07 }, ai: { skill: 0.14, aggression: 0.16 }, note: "Denda inspeksi bisa memangkas laba." },
  { id:  24, name: "Stok Makanan", startMoney: 908, targetMoney: 2220, dayLimit: 32, modifiers: { incomeMul: 1.06, costMul: 1.02, eventBias: 0.07 }, ai: { skill: 0.14, aggression: 0.17 }, note: "Stok makanan terbatas; belanja tepat waktu." },
  { id:  25, name: "Ujian Blok", startMoney: 904, targetMoney: 2260, dayLimit: 31, modifiers: { incomeMul: 1.06, costMul: 1.02, eventBias: 0.07 }, ai: { skill: 0.15, aggression: 0.17 }, note: "Ujian blok: target dan biaya sama-sama naik." },
  { id:  26, name: "Ronde Penjaga", startMoney: 900, targetMoney: 2300, dayLimit: 39, modifiers: { incomeMul: 1.06, costMul: 1.02, eventBias: 0.08 }, ai: { skill: 0.15, aggression: 0.18 }, note: "Fokus keamanan: penjaga menghasilkan hibah." },
  { id:  27, name: "Malam Gelap", startMoney: 896, targetMoney: 2340, dayLimit: 21, modifiers: { incomeMul: 1.06, costMul: 1.03, eventBias: 0.08 }, ai: { skill: 0.15, aggression: 0.18 }, note: "Insiden malam menekan kepuasan." },
  { id:  28, name: "Protokol Ketat", startMoney: 892, targetMoney: 2380, dayLimit: 40, modifiers: { incomeMul: 1.05, costMul: 1.03, eventBias: 0.08 }, ai: { skill: 0.16, aggression: 0.19 }, note: "Protokol ketat: jangan biarkan penjaga kurang." },
  { id:  29, name: "Sel Tambahan", startMoney: 888, targetMoney: 2420, dayLimit: 32, modifiers: { incomeMul: 1.05, costMul: 1.03, eventBias: 0.08 }, ai: { skill: 0.16, aggression: 0.19 }, note: "Sel tambahan menuntut penjaga tambahan." },
  { id:  30, name: "Inspektur Galak", startMoney: 884, targetMoney: 2460, dayLimit: 32, modifiers: { incomeMul: 1.05, costMul: 1.04, eventBias: 0.09 }, ai: { skill: 0.17, aggression: 0.2 }, note: "Inspektur galak: keamanan adalah kunci." },
  { id:  31, name: "Gudang Senjata", startMoney: 880, targetMoney: 2500, dayLimit: 34, modifiers: { incomeMul: 1.05, costMul: 1.04, eventBias: 0.09 }, ai: { skill: 0.17, aggression: 0.2 }, note: "Keamanan tinggi meredam kerusuhan." },
  { id:  32, name: "Sipir Baru", startMoney: 876, targetMoney: 2540, dayLimit: 31, modifiers: { incomeMul: 1.04, costMul: 1.04, eventBias: 0.09 }, ai: { skill: 0.17, aggression: 0.21 }, note: "Sipir baru: efisiensi penjaga meningkat." },
  { id:  33, name: "Kontrol Massa", startMoney: 872, targetMoney: 2580, dayLimit: 33, modifiers: { incomeMul: 1.04, costMul: 1.05, eventBias: 0.1 }, ai: { skill: 0.18, aggression: 0.21 }, note: "Kendalikan massa tahanan." },
  { id:  34, name: "Hari Audit", startMoney: 868, targetMoney: 2620, dayLimit: 43, modifiers: { incomeMul: 1.04, costMul: 1.05, eventBias: 0.1 }, ai: { skill: 0.18, aggression: 0.22 }, note: "Hari audit: siapkan keamanan." },
  { id:  35, name: "Menara Pengawas", startMoney: 864, targetMoney: 2660, dayLimit: 44, modifiers: { incomeMul: 1.04, costMul: 1.05, eventBias: 0.1 }, ai: { skill: 0.19, aggression: 0.22 }, note: "Menara pengawas: visi lebih luas." },
  { id:  36, name: "Sel Khusus", startMoney: 860, targetMoney: 2700, dayLimit: 36, modifiers: { incomeMul: 1.03, costMul: 1.06, eventBias: 0.11 }, ai: { skill: 0.19, aggression: 0.23 }, note: "Sel khusus: pendapatan besar, risiko besar." },
  { id:  37, name: "Jaga Malam", startMoney: 856, targetMoney: 2740, dayLimit: 34, modifiers: { incomeMul: 1.03, costMul: 1.06, eventBias: 0.11 }, ai: { skill: 0.19, aggression: 0.23 }, note: "Jaga malam: kepuasan mudah turun." },
  { id:  38, name: "Insiden Kecil", startMoney: 852, targetMoney: 2780, dayLimit: 38, modifiers: { incomeMul: 1.03, costMul: 1.06, eventBias: 0.11 }, ai: { skill: 0.2, aggression: 0.24 }, note: "Insiden kecil menumpuk jadi masalah." },
  { id:  39, name: "Balik Modal", startMoney: 848, targetMoney: 2820, dayLimit: 41, modifiers: { incomeMul: 1.03, costMul: 1.06, eventBias: 0.11 }, ai: { skill: 0.2, aggression: 0.24 }, note: "Hitung balik modal sebelum membangun." },
  { id:  40, name: "Ujian Keamanan", startMoney: 844, targetMoney: 2860, dayLimit: 43, modifiers: { incomeMul: 1.02, costMul: 1.07, eventBias: 0.12 }, ai: { skill: 0.21, aggression: 0.25 }, note: "Ujian keamanan: denda makin besar." },
  { id:  41, name: "Kepuasan Rendah", startMoney: 840, targetMoney: 2900, dayLimit: 37, modifiers: { incomeMul: 1.02, costMul: 1.07, eventBias: 0.12 }, ai: { skill: 0.21, aggression: 0.25 }, note: "Kepuasan rendah memicu kerusuhan." },
  { id:  42, name: "Dapur Penuh", startMoney: 836, targetMoney: 2940, dayLimit: 51, modifiers: { incomeMul: 1.02, costMul: 1.07, eventBias: 0.12 }, ai: { skill: 0.21, aggression: 0.26 }, note: "Dapur penuh: makanan adalah prioritas." },
  { id:  43, name: "Tahanan Rewel", startMoney: 832, targetMoney: 2980, dayLimit: 46, modifiers: { incomeMul: 1.02, costMul: 1.08, eventBias: 0.13 }, ai: { skill: 0.22, aggression: 0.26 }, note: "Tahanan rewel: jaga kepuasan di atas 50." },
  { id:  44, name: "Ruang Sempit", startMoney: 828, targetMoney: 3020, dayLimit: 54, modifiers: { incomeMul: 1.01, costMul: 1.08, eventBias: 0.13 }, ai: { skill: 0.22, aggression: 0.27 }, note: "Ruang sempit: sel baru tidak selalu untung." },
  { id:  45, name: "Hari Panas", startMoney: 824, targetMoney: 3060, dayLimit: 48, modifiers: { incomeMul: 1.01, costMul: 1.08, eventBias: 0.13 }, ai: { skill: 0.23, aggression: 0.27 }, note: "Hari panas: kerusuhan lebih sering." },
  { id:  46, name: "Krisis Makanan", startMoney: 820, targetMoney: 3100, dayLimit: 53, modifiers: { incomeMul: 1.01, costMul: 1.09, eventBias: 0.14 }, ai: { skill: 0.23, aggression: 0.28 }, note: "Krisis makanan: beli makanan lebih awal." },
  { id:  47, name: "Massa Marah", startMoney: 816, targetMoney: 3140, dayLimit: 45, modifiers: { incomeMul: 1.01, costMul: 1.09, eventBias: 0.14 }, ai: { skill: 0.23, aggression: 0.28 }, note: "Massa marah: hindari kepuasan nol." },
  { id:  48, name: "Negosiasi", startMoney: 812, targetMoney: 3180, dayLimit: 51, modifiers: { incomeMul: 1, costMul: 1.09, eventBias: 0.14 }, ai: { skill: 0.24, aggression: 0.29 }, note: "Negosiasi: donasi bisa menyelamatkan." },
  { id:  49, name: "Protokol Krisis", startMoney: 808, targetMoney: 3220, dayLimit: 45, modifiers: { incomeMul: 1, costMul: 1.09, eventBias: 0.14 }, ai: { skill: 0.24, aggression: 0.29 }, note: "Protokol krisis: setiap dolar berhitung." },
  { id:  50, name: "Setengah Abad", startMoney: 804, targetMoney: 3260, dayLimit: 40, modifiers: { incomeMul: 1, costMul: 1.1, eventBias: 0.15 }, ai: { skill: 0.25, aggression: 0.3 }, note: "Setengah jalan: tekanan kepuasan memuncak." },
  { id:  51, name: "Riot Kecil", startMoney: 800, targetMoney: 3300, dayLimit: 52, modifiers: { incomeMul: 1, costMul: 1.1, eventBias: 0.15 }, ai: { skill: 0.25, aggression: 0.3 }, note: "Riot kecil: siapkan dana darurat." },
  { id:  52, name: "Tim Medis", startMoney: 796, targetMoney: 3340, dayLimit: 48, modifiers: { incomeMul: 0.99, costMul: 1.1, eventBias: 0.15 }, ai: { skill: 0.25, aggression: 0.31 }, note: "Tim medis: pulihkan kepuasan cepat." },
  { id:  53, name: "Kantin Baru", startMoney: 792, targetMoney: 3380, dayLimit: 47, modifiers: { incomeMul: 0.99, costMul: 1.11, eventBias: 0.16 }, ai: { skill: 0.26, aggression: 0.31 }, note: "Kantin baru: investasi makanan lebih baik." },
  { id:  54, name: "Malam Tegang", startMoney: 788, targetMoney: 3420, dayLimit: 49, modifiers: { incomeMul: 0.99, costMul: 1.11, eventBias: 0.16 }, ai: { skill: 0.26, aggression: 0.32 }, note: "Malam tegang: penjaga tambahan menolong." },
  { id:  55, name: "Ujian Kepuasan", startMoney: 784, targetMoney: 3460, dayLimit: 57, modifiers: { incomeMul: 1.09, costMul: 1.11, eventBias: 0.16 }, ai: { skill: 0.27, aggression: 0.32 }, note: "Ujian kepuasan: jaga stabilitas." },
  { id:  56, name: "Harga Naik", startMoney: 780, targetMoney: 3500, dayLimit: 57, modifiers: { incomeMul: 1.02, costMul: 1.12, eventBias: 0.17 }, ai: { skill: 0.27, aggression: 0.33 }, note: "Harga naik: bangun hanya jika balik modal." },
  { id:  57, name: "Material Mahal", startMoney: 776, targetMoney: 3540, dayLimit: 58, modifiers: { incomeMul: 1.02, costMul: 1.12, eventBias: 0.17 }, ai: { skill: 0.27, aggression: 0.33 }, note: "Material mahal: hemat pembangunan." },
  { id:  58, name: "Kontraktor Nakal", startMoney: 772, targetMoney: 3580, dayLimit: 48, modifiers: { incomeMul: 0.98, costMul: 1.12, eventBias: 0.17 }, ai: { skill: 0.28, aggression: 0.34 }, note: "Kontraktor nakal: biaya membengkak." },
  { id:  59, name: "Lembur Mahal", startMoney: 768, targetMoney: 3620, dayLimit: 54, modifiers: { incomeMul: 0.98, costMul: 1.12, eventBias: 0.17 }, ai: { skill: 0.28, aggression: 0.34 }, note: "Lembur mahal: penjaga tak murah." },
  { id:  60, name: "Gaji Penjaga", startMoney: 764, targetMoney: 3660, dayLimit: 59, modifiers: { incomeMul: 1.13, costMul: 1.13, eventBias: 0.18 }, ai: { skill: 0.29, aggression: 0.35 }, note: "Gaji penjaga naik: jangan berlebihan." },
  { id:  61, name: "Anggaran Kering", startMoney: 760, targetMoney: 3700, dayLimit: 59, modifiers: { incomeMul: 1.01, costMul: 1.13, eventBias: 0.18 }, ai: { skill: 0.29, aggression: 0.35 }, note: "Anggaran kering: prioritaskan makanan." },
  { id:  62, name: "Krisis Modal", startMoney: 756, targetMoney: 3740, dayLimit: 59, modifiers: { incomeMul: 0.99, costMul: 1.13, eventBias: 0.18 }, ai: { skill: 0.29, aggression: 0.36 }, note: "Krisis modal: tahan pengeluaran besar." },
  { id:  63, name: "Pajak Baru", startMoney: 752, targetMoney: 3780, dayLimit: 59, modifiers: { incomeMul: 1.09, costMul: 1.14, eventBias: 0.19 }, ai: { skill: 0.3, aggression: 0.36 }, note: "Pajak baru: margin menipis." },
  { id:  64, name: "Hemat Ketat", startMoney: 748, targetMoney: 3820, dayLimit: 60, modifiers: { incomeMul: 1.26, costMul: 1.14, eventBias: 0.19 }, ai: { skill: 0.3, aggression: 0.37 }, note: "Hemat ketat: setiap aksi harus untung." },
  { id:  65, name: "Setengah Jalan", startMoney: 744, targetMoney: 3860, dayLimit: 50, modifiers: { incomeMul: 0.96, costMul: 1.14, eventBias: 0.19 }, ai: { skill: 0.31, aggression: 0.37 }, note: "Separuh jalan: kurva mulai tajam." },
  { id:  66, name: "Operasi Mahal", startMoney: 740, targetMoney: 3900, dayLimit: 60, modifiers: { incomeMul: 0.98, costMul: 1.15, eventBias: 0.2 }, ai: { skill: 0.31, aggression: 0.38 }, note: "Operasi mahal: pilih upgrade terbaik." },
  { id:  67, name: "Audit Fiskal", startMoney: 736, targetMoney: 3940, dayLimit: 60, modifiers: { incomeMul: 1, costMul: 1.15, eventBias: 0.2 }, ai: { skill: 0.31, aggression: 0.38 }, note: "Audit fiskal: siapkan dana cadangan." },
  { id:  68, name: "Tagihan Menumpuk", startMoney: 732, targetMoney: 3980, dayLimit: 51, modifiers: { incomeMul: 0.95, costMul: 1.15, eventBias: 0.2 }, ai: { skill: 0.32, aggression: 0.39 }, note: "Tagihan menumpuk: jangan boros." },
  { id:  69, name: "Kas Tipis", startMoney: 728, targetMoney: 4020, dayLimit: 53, modifiers: { incomeMul: 0.95, costMul: 1.15, eventBias: 0.2 }, ai: { skill: 0.32, aggression: 0.39 }, note: "Kas tipis: hindari denda keamanan." },
  { id:  70, name: "Ujian Biaya", startMoney: 724, targetMoney: 4060, dayLimit: 61, modifiers: { incomeMul: 1.41, costMul: 1.16, eventBias: 0.21 }, ai: { skill: 0.33, aggression: 0.4 }, note: "Ujian biaya: efisiensi adalah segalanya." },
  { id:  71, name: "Musim Sulit", startMoney: 720, targetMoney: 4100, dayLimit: 62, modifiers: { incomeMul: 1.03, costMul: 1.16, eventBias: 0.21 }, ai: { skill: 0.33, aggression: 0.4 }, note: "Musim sulit: target tetap harus dikejar." },
  { id:  72, name: "Tekanan Tinggi", startMoney: 716, targetMoney: 4140, dayLimit: 60, modifiers: { incomeMul: 0.94, costMul: 1.16, eventBias: 0.21 }, ai: { skill: 0.33, aggression: 0.41 }, note: "Tekanan tinggi: kepuasan dan uang berebut." },
  { id:  73, name: "Inspektur Senior", startMoney: 712, targetMoney: 4180, dayLimit: 62, modifiers: { incomeMul: 1, costMul: 1.17, eventBias: 0.22 }, ai: { skill: 0.34, aggression: 0.41 }, note: "Inspektur senior: hukuman lebih berat." },
  { id:  74, name: "Malam Buruk", startMoney: 708, targetMoney: 4220, dayLimit: 62, modifiers: { incomeMul: 0.96, costMul: 1.17, eventBias: 0.22 }, ai: { skill: 0.34, aggression: 0.42 }, note: "Malam buruk: kerusuhan lebih mahal." },
  { id:  75, name: "Penjara Padat", startMoney: 704, targetMoney: 4260, dayLimit: 63, modifiers: { incomeMul: 0.94, costMul: 1.17, eventBias: 0.22 }, ai: { skill: 0.35, aggression: 0.42 }, note: "Penjara padat: kapasitas vs keamanan." },
  { id:  76, name: "Krisis Penjaga", startMoney: 700, targetMoney: 4300, dayLimit: 63, modifiers: { incomeMul: 0.99, costMul: 1.18, eventBias: 0.23 }, ai: { skill: 0.35, aggression: 0.43 }, note: "Krisis penjaga: kekurangan mahal." },
  { id:  77, name: "Dana Darurat", startMoney: 696, targetMoney: 4340, dayLimit: 61, modifiers: { incomeMul: 0.93, costMul: 1.18, eventBias: 0.23 }, ai: { skill: 0.35, aggression: 0.43 }, note: "Dana darurat: simpan untuk denda." },
  { id:  78, name: "Rantai Pasok", startMoney: 692, targetMoney: 4380, dayLimit: 64, modifiers: { incomeMul: 1.21, costMul: 1.18, eventBias: 0.23 }, ai: { skill: 0.36, aggression: 0.44 }, note: "Rantai pasok terganggu: biaya naik." },
  { id:  79, name: "Hari Gelap", startMoney: 688, targetMoney: 4420, dayLimit: 52, modifiers: { incomeMul: 0.93, costMul: 1.18, eventBias: 0.23 }, ai: { skill: 0.36, aggression: 0.44 }, note: "Hari gelap: pendapatan menyusut." },
  { id:  80, name: "Setengah Jalan II", startMoney: 684, targetMoney: 4460, dayLimit: 64, modifiers: { incomeMul: 1, costMul: 1.19, eventBias: 0.24 }, ai: { skill: 0.37, aggression: 0.45 }, note: "Separuh jalan kedua: jangan panik." },
  { id:  81, name: "Reformasi", startMoney: 680, targetMoney: 4500, dayLimit: 64, modifiers: { incomeMul: 1.18, costMul: 1.19, eventBias: 0.24 }, ai: { skill: 0.37, aggression: 0.45 }, note: "Reformasi: investasi jangka panjang." },
  { id:  82, name: "Tanpa Ampun", startMoney: 676, targetMoney: 4540, dayLimit: 65, modifiers: { incomeMul: 1.36, costMul: 1.19, eventBias: 0.24 }, ai: { skill: 0.37, aggression: 0.46 }, note: "Tanpa ampun: margin sangat tipis." },
  { id:  83, name: "Kepala Dingin", startMoney: 672, targetMoney: 4580, dayLimit: 63, modifiers: { incomeMul: 0.92, costMul: 1.2, eventBias: 0.25 }, ai: { skill: 0.38, aggression: 0.46 }, note: "Kepala dingin: jangan kejar sel mahal." },
  { id:  84, name: "Sel Emas", startMoney: 668, targetMoney: 4620, dayLimit: 65, modifiers: { incomeMul: 1.31, costMul: 1.2, eventBias: 0.25 }, ai: { skill: 0.38, aggression: 0.47 }, note: "Sel emas: mahal tapi produktif." },
  { id:  85, name: "Ujian Berat", startMoney: 664, targetMoney: 4660, dayLimit: 66, modifiers: { incomeMul: 1.31, costMul: 1.2, eventBias: 0.25 }, ai: { skill: 0.39, aggression: 0.47 }, note: "Ujian berat: semua modifier menekan." },
  { id:  86, name: "Gerbang Akhir", startMoney: 660, targetMoney: 4700, dayLimit: 66, modifiers: { incomeMul: 1.01, costMul: 1.21, eventBias: 0.26 }, ai: { skill: 0.39, aggression: 0.48 }, note: "Gerbang akhir: mulai dari sini tak ada ampun." },
  { id:  87, name: "Kota Penjara", startMoney: 656, targetMoney: 4740, dayLimit: 66, modifiers: { incomeMul: 1.39, costMul: 1.21, eventBias: 0.26 }, ai: { skill: 0.39, aggression: 0.48 }, note: "Kota penjara: skala besar, risiko besar." },
  { id:  88, name: "Audit Total", startMoney: 652, targetMoney: 4780, dayLimit: 66, modifiers: { incomeMul: 1.2, costMul: 1.21, eventBias: 0.26 }, ai: { skill: 0.4, aggression: 0.49 }, note: "Audit total: keamanan wajib tinggi." },
  { id:  89, name: "Tekanan Puncak", startMoney: 648, targetMoney: 4820, dayLimit: 67, modifiers: { incomeMul: 1.16, costMul: 1.21, eventBias: 0.26 }, ai: { skill: 0.4, aggression: 0.49 }, note: "Tekanan puncak: setiap hari berharga." },
  { id:  90, name: "Hampir Puncak", startMoney: 644, targetMoney: 4860, dayLimit: 67, modifiers: { incomeMul: 0.98, costMul: 1.22, eventBias: 0.27 }, ai: { skill: 0.41, aggression: 0.5 }, note: "Hampir puncak: konsistensi menang." },
  { id:  91, name: "Legenda Blok", startMoney: 640, targetMoney: 4900, dayLimit: 67, modifiers: { incomeMul: 1.26, costMul: 1.22, eventBias: 0.27 }, ai: { skill: 0.41, aggression: 0.5 }, note: "Legenda blok: kepuasan adalah nyawa." },
  { id:  92, name: "Inspektur Agung", startMoney: 636, targetMoney: 4940, dayLimit: 67, modifiers: { incomeMul: 1.21, costMul: 1.22, eventBias: 0.27 }, ai: { skill: 0.41, aggression: 0.51 }, note: "Inspektur agung: hibah besar, denda besar." },
  { id:  93, name: "Malam Terakhir", startMoney: 632, targetMoney: 4980, dayLimit: 68, modifiers: { incomeMul: 1.25, costMul: 1.23, eventBias: 0.28 }, ai: { skill: 0.42, aggression: 0.51 }, note: "Malam terakhir: tahan sampai target." },
  { id:  94, name: "Kepala Penjara", startMoney: 628, targetMoney: 5020, dayLimit: 68, modifiers: { incomeMul: 1.03, costMul: 1.23, eventBias: 0.28 }, ai: { skill: 0.42, aggression: 0.52 }, note: "Kepala penjara: keputusan menentukan." },
  { id:  95, name: "Ujian Akhir", startMoney: 624, targetMoney: 5060, dayLimit: 68, modifiers: { incomeMul: 1.35, costMul: 1.23, eventBias: 0.28 }, ai: { skill: 0.43, aggression: 0.52 }, note: "Ujian akhir: buktikan strategimu." },
  { id:  96, name: "Rezim Baru", startMoney: 620, targetMoney: 5100, dayLimit: 69, modifiers: { incomeMul: 1.3, costMul: 1.23, eventBias: 0.29 }, ai: { skill: 0.43, aggression: 0.53 }, note: "Rezim baru: ekonomi paling keras." },
  { id:  97, name: "Krisis Global", startMoney: 616, targetMoney: 5140, dayLimit: 69, modifiers: { incomeMul: 1.2, costMul: 1.24, eventBias: 0.29 }, ai: { skill: 0.43, aggression: 0.53 }, note: "Krisis global: semua biaya naik." },
  { id:  98, name: "Penjara Legendaris", startMoney: 612, targetMoney: 5180, dayLimit: 69, modifiers: { incomeMul: 1.38, costMul: 1.24, eventBias: 0.29 }, ai: { skill: 0.44, aggression: 0.54 }, note: "Penjara legendaris: ujian para master." },
  { id:  99, name: "Hampir Selesai", startMoney: 608, targetMoney: 5220, dayLimit: 69, modifiers: { incomeMul: 1.24, costMul: 1.24, eventBias: 0.29 }, ai: { skill: 0.44, aggression: 0.54 }, note: "Hampir selesai: jangan gegabah." },
  { id: 100, name: "Puncak Kekaisaran", startMoney: 604, targetMoney: 5260, dayLimit: 70, modifiers: { incomeMul: 0.91, costMul: 1.25, eventBias: 0.3 }, ai: { skill: 0.45, aggression: 0.55 }, note: "Puncak kekaisaran: level terakhir campaign." },
];

const LEVEL_BY_ID = new Map(LEVELS.map((level) => [level.id, level]));

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function mulberry32(a) {
  let s = a >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function levelCosts(def) {
  const costMul = (def && def.modifiers && def.modifiers.costMul) || 1;
  return {
    cell: Math.round(BASE_COSTS.cell * costMul),
    guard: Math.round(BASE_COSTS.guard * costMul),
    food: Math.round(BASE_COSTS.food * costMul),
  };
}

function makeLevelState(def) {
  const modifiers = { incomeMul: 1, costMul: 1, eventBias: 0, ...(def.modifiers || {}) };
  const ai = { skill: 0.2, aggression: 0.2, ...(def.ai || {}) };
  return {
    level: def.id,
    name: def.name || `Level ${def.id}`,
    endless: !!def.endless,
    money: Math.max(0, Math.round(def.startMoney || 0)),
    cells: 3,
    guards: 1,
    happiness: 80,
    security: 20,
    day: 1,
    dayLimit: Math.max(1, Math.floor(def.dayLimit || 12)),
    targetMoney: Math.max(0, Math.round(def.targetMoney || 0)),
    modifiers,
    ai,
    eventScale: Math.max(40, Math.round(30 + (def.startMoney || 0) * 0.15 + (def.dayLimit || 12) * 2)),
    peakMoney: Math.max(0, Math.round(def.startMoney || 0)),
    cheated: false,
    result: null,
    message: def.note || "Selamat datang di Prison Empire!",
  };
}

function dailyIncome(state) {
  const base = Math.floor(state.cells * CELL_INCOME * (Math.max(0, state.happiness) / 100));
  return Math.max(0, Math.floor(base * state.modifiers.incomeMul));
}

/*
 * Insiden harian deterministik: RNG di-seed dari level + hari sehingga
 * mengulang level memberi rangkaian kejadian yang sama.
 */
function rollDailyEvent(state) {
  const rng = mulberry32(((state.level * 2654435761) ^ (state.day * 40503)) >>> 0);
  const skill = clamp(state.ai.skill, 0, 1);
  const aggression = clamp(state.ai.aggression, 0, 1);
  const bias = clamp(state.modifiers.eventBias || 0, 0, 1);
  let chance = 0.1 + bias * 0.35 + aggression * 0.15;
  if (state.security < 35) chance += 0.1;
  if (state.happiness < 40) chance += 0.08;
  chance = Math.min(0.8, chance);
  if (rng() >= chance) return null;

  const scale = state.eventScale || 100;
  const roll = rng();
  if (roll < 0.5) {
    /* Inspeksi: keamanan bagus = hibah, buruk = denda. */
    if (state.security >= 55) {
      const grant = Math.round(scale * (0.5 + skill * 0.8) * (1 + bias * 0.2));
      state.money += grant;
      state.happiness = Math.min(100, state.happiness + 2);
      return { type: "inspection", good: true, amount: grant, text: `Inspeksi bersih: hibah $${grant}!` };
    }
    const fine = Math.round(scale * (0.4 + skill * 0.9) * (1 + aggression * 0.4));
    state.money = Math.max(0, state.money - fine);
    state.happiness = Math.max(0, state.happiness - 3);
    return { type: "inspection", good: false, amount: -fine, text: `Inspeksi: denda $${fine}.` };
  }
  if (roll < 0.78) {
    /* Kerusuhan: kepuasan rendah memperparah. */
    const dmg = Math.round(scale * (0.3 + skill * 0.5));
    const lossHap = 4 + Math.round(aggression * 8);
    state.money = Math.max(0, state.money - dmg);
    state.happiness = Math.max(0, state.happiness - lossHap);
    return { type: "unrest", good: false, amount: -dmg, text: `Kerusuhan: -$${dmg}, kepuasan -${lossHap}.` };
  }
  /* Donasi yayasan. */
  const gift = Math.round(scale * (0.4 + skill * 0.6));
  state.money += gift;
  return { type: "donation", good: true, amount: gift, text: `Donasi yayasan: +$${gift}.` };
}

function processNextDay(state) {
  const income = dailyIncome(state);
  state.money += income;
  state.happiness = Math.max(0, state.happiness - 2);

  const requiredGuards = Math.ceil(state.cells / 3);
  let fine = 0;
  if (state.guards < requiredGuards) {
    state.happiness = Math.max(0, state.happiness - 5);
    fine = 100;
    state.money = Math.max(0, state.money - fine);
  }
  state.security = Math.min(100, state.guards * 20);

  const event = rollDailyEvent(state);
  state.day += 1;
  state.peakMoney = Math.max(state.peakMoney, state.money);

  let message = `Hari ${state.day - 1}: pendapatan $${income}.`;
  if (fine) message += ` Denda keamanan $${fine}.`;
  if (event) message += ` ${event.text}`;
  state.message = message;
  return { income, fine, event };
}

function checkLevelResult(state) {
  if (state.result) return state.result;
  if (state.money >= state.targetMoney) state.result = { win: true, reason: "target" };
  else if (state.day > state.dayLimit) state.result = { win: false, reason: "time" };
  return state.result;
}

/*
 * Reference bot: heuristic konservatif yang stabil. Tiap hari menjaga
 * penjaga wajib, membeli makanan saat kepuasan mulai rendah, dan membangun
 * sel hanya bila payback jelas terhadap sisa hari. Hasil puncaknya dipakai
 * untuk memvalidasi targetMoney (target <= 75% puncak bot).
 */
function idleRunPeak(def) {
  const st = makeLevelState({ ...def, targetMoney: Number.MAX_SAFE_INTEGER });
  let peak = st.money;
  while (st.day <= st.dayLimit) {
    processNextDay(st);
    peak = Math.max(peak, st.money);
  }
  return peak;
}

function simulateReferenceBot(def) {
  const costs = levelCosts(def);
  const st = makeLevelState({ ...def, targetMoney: Number.MAX_SAFE_INTEGER });
  let peak = st.money;
  while (st.day <= st.dayLimit) {    const daysLeft = st.dayLimit - st.day + 1;
    const incMul = st.modifiers.incomeMul;
    const hap = st.happiness / 100;

    const required = Math.ceil(st.cells / 3);
    if (st.guards < required && st.money >= costs.guard) {
      st.money -= costs.guard;
      st.guards += 1;
    }
    if (st.happiness <= 45 && st.money >= costs.food) {
      st.money -= costs.food;
      st.happiness = Math.min(100, st.happiness + 15);
    }

    const needsGuard = Math.ceil((st.cells + 1) / 3) > Math.ceil(st.cells / 3);
    const invest = costs.cell + (needsGuard ? costs.guard : 0);
    if (st.cells < MAX_CELLS && st.money >= invest && daysLeft >= 4) {
      const expected = CELL_INCOME * hap * incMul * daysLeft;
      if (expected >= invest * 1.15) {
        st.money -= costs.cell;
        st.cells += 1;
        if (needsGuard && st.money >= costs.guard) {
          st.money -= costs.guard;
          st.guards += 1;
        }
      }
    }

    processNextDay(st);
    peak = Math.max(peak, st.money);
  }
  /* Bot boleh memilih tidak melakukan apa-apa: idle adalah strategi sah. */
  peak = Math.max(peak, idleRunPeak(def));
  return { peak, final: st.money, state: st };
}

function referenceBotResult(def) { return simulateReferenceBot(def).peak; }

function roundTarget(ref) {
  const cap = Math.floor((ref * 0.75) / 10) * 10;
  return Math.max(100, cap);
}

const ENDLESS_A = ["Blok Liar", "Pasar Gelap", "Malam Panjang", "Audit Dadakan", "Sel Penuh", "Anggaran Seret", "Target Nekat", "Penjara Abadi"];
const ENDLESS_B = ["Baja", "Beton", "Kaca", "Kuning", "Merah", "Hitam", "Campur", "Ekstrem"];

function generateEndlessLevel(n) {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(+n || (MAX_PREDEFINED + 1)));
  const k = num - MAX_PREDEFINED;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const def = {
    id: num,
    name: `${pick(ENDLESS_A)} ${pick(ENDLESS_B)} #${num}`,
    startMoney: 600 + Math.min(300, k * 4) + Math.floor(rng() * 200),
    targetMoney: 0,
    dayLimit: Math.min(60, 18 + Math.floor(k / 4) + Math.floor(rng() * 4)),
    modifiers: {
      incomeMul: Math.round(clamp(0.98 - k * 0.003, 0.75, 0.98) * 100) / 100,
      costMul: Math.round((1 + Math.min(0.35, k * 0.004)) * 100) / 100,
      eventBias: Math.round(Math.min(0.45, 0.18 + k * 0.005) * 100) / 100,
    },
    ai: {
      skill: Math.round(clamp(0.25 + k * 0.003, 0.25, 0.6) * 100) / 100,
      aggression: Math.round(clamp(0.2 + k * 0.004, 0.2, 0.6) * 100) / 100,
    },
    note: "Skenario endless (seeded): capai target uang sebelum hari habis.",
    endless: true,
  };
  def.targetMoney = roundTarget(referenceBotResult(def));
  let guard = 0;
  while (def.targetMoney <= def.startMoney && guard < 24) {
    def.dayLimit += 2;
    def.targetMoney = roundTarget(referenceBotResult(def));
    if (def.targetMoney <= def.startMoney && guard % 6 === 5) {
      def.startMoney = Math.max(200, def.startMoney - 100);
    }
    guard += 1;
  }
  return def;
}

function getLevelDef(n) {
  const num = Math.max(1, Math.floor(+n || 1));
  if (num <= MAX_PREDEFINED) return LEVEL_BY_ID.get(num) || LEVELS[0];
  return generateEndlessLevel(num);
}

/* ---------------- progress campaign ---------------- */

function freshCampaign() {
  return { schema: CAMPAIGN_SCHEMA, unlocked: 1, cleared: 0, best: 0, bestByLevel: {} };
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) {
      /* Reset progres prototipe lama: jangan campur dengan campaign baru. */
      try { localStorage.removeItem(LEGACY_BEST_KEY); } catch (e) { /* storage blocked */ }
      return freshCampaign();
    }
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) return freshCampaign();
    return {
      schema: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(data.unlocked)) || 1)),
      cleared: Math.max(0, Math.floor(Number(data.cleared)) || 0),
      best: Math.max(0, Math.floor(Number(data.best)) || 0),
      bestByLevel: data.bestByLevel && typeof data.bestByLevel === "object" ? data.bestByLevel : {},
    };
  } catch (e) {
    return freshCampaign();
  }
}

function saveCampaign(progress) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(progress.unlocked) || 1)),
      cleared: Math.max(0, Math.floor(Number(progress.cleared) || 0)),
      best: Math.max(0, Math.floor(Number(progress.best) || 0)),
      bestByLevel: progress.bestByLevel || {},
    }));
  } catch (e) { /* storage blocked */ }
}

/* ================================================================
 * MOUNT / UI
 * ================================================================ */

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;

  let state = null;
  let campaign = online ? null : loadCampaign();
  let campaignLevel = campaign ? Math.max(1, campaign.unlocked || 1) : 1;
  let paused = false, helpOpen = false, cheatsOpen = false;

  const fmtMoney = (n) => "$" + Math.max(0, Math.round(Number(n) || 0)).toLocaleString("en-US");
  const aiLabel = (ai) => `S${Math.round((ai?.skill || 0) * 100)} A${Math.round((ai?.aggression || 0) * 100)}`;

  const ui = createGameShell(root, {
    prefix: "prison-empire",
    category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "day", label: "HARI" },
        { key: "target", label: "TARGET" },
        { key: "best", label: "BEST" },
      ],
      values: { level: "1", day: "1/12", target: "$0", best: "$0" },
    },
    info: [
      { raw: '<span class="gui-chip">Uang <b data-hud="money">$1,000</b></span>' },
      { raw: '<span class="gui-chip">Sel <b data-hud="cells">3</b></span>' },
      { raw: '<span class="gui-chip">Penjaga <b data-hud="guards">1</b></span>' },
      { raw: '<span class="gui-chip">Keamanan <b data-hud="security">20%</b></span>' },
      { raw: '<span class="gui-chip">Kepuasan <b data-hud="happiness">80%</b></span>' },
      { raw: '<span class="gui-chip">AI Inspektur <b data-hud="ai">S20 A20</b></span>' },
    ],
    controls: [
      { label: "Bangun Sel ($500)", attrs: ' data-action="build-cell"' },
      { label: "Rekrut Penjaga ($200)", attrs: ' data-action="hire-guard"' },
      { label: "Perbaiki Makanan ($300)", attrs: ' data-action="upgrade-food"' },
      { label: "Hari Berikutnya", variant: "gui-primary", attrs: ' data-action="next-day"' },
    ],
    board: { type: "canvas", width: 960, height: 540 },
    overlays: {
      result: {
        title: '<span data-ov-title>Level Selesai</span>',
        body: '<p data-ov-sub></p><p data-ov-meta></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" data-ov-note></span>' +
          '<button class="gui-btn gui-primary" type="button" data-nextbtn>Level Berikutnya</button>' +
          '<button class="gui-btn" type="button" data-retrybtn>Ulangi</button>' +
          '<button class="gui-btn" type="button" data-exit>Keluar</button></div>',
      },
      pause: { title: "Jeda", primary: "Lanjut", primaryAction: "resume" },
      cheats: {
        title: "Cheat", closeLabel: "Tutup", closeAction: "cheats-close",
        paragraphs: ["Cheat menandai level ini; progres campaign tidak disimpan."],
        cardActions: [
          { key: "cheat", value: "money", label: "+$1,000", hint: "RUN" },
          { key: "cheat", value: "cells", label: "+3 sel", hint: "RUN" },
          { key: "cheat", value: "guards", label: "+2 penjaga", hint: "RUN" },
          { key: "cheat", value: "win", label: "Menang instan", hint: "RUN" },
        ],
        note: "Hanya tersedia di mode campaign.",
      },
      help: {
        title: "Cara Bermain Prison Empire",
        sections: [
          {
            title: "Campaign",
            items: [
              "Mode campaign: 100 level handcrafted, lalu level 101+ endless (generator seeded).",
              "Setiap level punya target uang dan batas hari. Capai target sebelum hari habis untuk membuka level berikutnya.",
              "Kalah atau kehabisan hari? Ulangi level yang sama. Progres tersimpan di level yang sudah terbuka.",
              "Campaign berjalan solo. Mode online room tetap tersedia untuk bermain bersama.",
            ],
          },
          {
            title: "Tujuan",
            items: ["Kelola penjara agar tetap menguntungkan dan aman sampai target uang tercapai."],
          },
          {
            title: "Aturan",
            items: [
              "Bangun Sel untuk menampung lebih banyak tahanan dan menambah pendapatan harian.",
              "Rekrut Penjaga untuk menjaga keamanan. Kurang penjaga berakibat denda $100 dan kepuasan turun.",
              "Perbaiki Makanan untuk menaikkan kepuasan tahanan (+15). Pendapatan bergantung pada kepuasan.",
              "Hari Berikutnya memproses pendapatan, kejadian harian, dan pengecekan target.",
              "AI Inspektur (skill/aggression) dan modifier level memengaruhi insiden harian: inspeksi, kerusuhan, atau donasi.",
            ],
          },
          {
            title: "Modifier Level",
            items: [
              "incomeMul: pengali pendapatan harian.",
              "costMul: pengali biaya bangun sel, rekrut penjaga, dan perbaiki makanan.",
              "eventBias: menambah peluang insiden harian.",
            ],
          },
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
    },
  });

  const $ = (sel) => root.querySelector(sel);
  const hud = {
    level: $('[data-hud="level"]'), day: $('[data-hud="day"]'), target: $('[data-hud="target"]'),
    best: $('[data-hud="best"]'), money: $('[data-hud="money"]'), cells: $('[data-hud="cells"]'),
    guards: $('[data-hud="guards"]'), security: $('[data-hud="security"]'),
    happiness: $('[data-hud="happiness"]'), ai: $('[data-hud="ai"]'),
  };
  const ov = {
    result: $('[data-ov="result"]'), pause: $('[data-ov="pause"]'),
    cheats: $('[data-ov="cheats"]'), help: $('[data-ov="help"]'),
  };
  const canvas = root.querySelector("[data-board] canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;

  function canPlay() {
    return !!state && !state.result && !paused && !helpOpen && !cheatsOpen;
  }

  function setControl(action, label, disabled) {
    const btn = root.querySelector(`[data-action="${action}"]`);
    if (!btn) return;
    const span = btn.querySelector(".gui-btn-label");
    if (span) span.textContent = label;
    btn.disabled = !!disabled;
  }

  function drawBoard() {
    if (!ctx || !state) return;
    const width = canvas.width, height = canvas.height;
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = "left";
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText(
      online ? "Prison Empire · Co-op" : `Level ${state.level}${state.endless ? " · Endless" : ""} · ${state.name}`,
      24, 92
    );
    ctx.font = "12px sans-serif";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(online ? "Kelola penjara bersama pemain lain." : (state.message || ""), 24, 114);

    const cellSize = 40;
    const startX = (width - GRID_COLS * cellSize) / 2;
    const startY = 150;

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const index = r * GRID_COLS + c;
        const x = startX + c * cellSize;
        const y = startY + r * cellSize;
        if (index < state.cells) {
          ctx.fillStyle = "#3b82f6";
          ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(x + 10, y + 2, 4, cellSize - 4);
          ctx.fillRect(x + 26, y + 2, 4, cellSize - 4);
        } else {
          ctx.fillStyle = "#334155";
          ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
        }
      }
    }

    for (let i = 0; i < state.guards && i < MAX_CELLS; i++) {
      const gx = startX + (i % GRID_COLS) * cellSize + cellSize / 2;
      const gy = startY + Math.floor(i / GRID_COLS) * cellSize + cellSize / 2;
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(gx, gy, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!online) {
      const pct = Math.max(0, Math.min(1, state.money / Math.max(1, state.targetMoney)));
      const bx = 24, by = height - 60, bw = width - 48, bh = 14;
      ctx.fillStyle = "#334155";
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = pct >= 1 ? "#22c55e" : "#38bdf8";
      ctx.fillRect(bx, by, bw * pct, bh);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`Uang ${fmtMoney(state.money)} / Target ${fmtMoney(state.targetMoney)}`, bx, by - 8);
    }
  }

  function render() {
    if (!state) return;

    if (!online) {
      hud.level.textContent = String(state.level) + (state.endless ? "+" : "");
      hud.day.textContent = `${Math.min(state.day, state.dayLimit)}/${state.dayLimit}`;
      hud.target.textContent = fmtMoney(state.targetMoney);
      hud.best.textContent = fmtMoney(campaign ? campaign.best : 0);
      hud.ai.textContent = aiLabel(state.ai);
    } else {
      hud.level.textContent = "CO-OP";
      hud.day.textContent = String(state.day || 1);
      hud.target.textContent = "—";
      hud.best.textContent = "—";
      hud.ai.textContent = "—";
    }
    hud.money.textContent = fmtMoney(state.money);
    hud.cells.textContent = String(state.cells);
    hud.guards.textContent = String(state.guards);
    hud.security.textContent = `${state.security}%`;
    hud.happiness.textContent = `${state.happiness}%`;

    const costs = levelCosts(online ? {} : state);
    const play = canPlay();
    setControl("build-cell", `Bangun Sel (${fmtMoney(costs.cell)})`, !play || state.money < costs.cell || state.cells >= MAX_CELLS);
    setControl("hire-guard", `Rekrut Penjaga (${fmtMoney(costs.guard)})`, !play || state.money < costs.guard);
    setControl("upgrade-food", `Perbaiki Makanan (${fmtMoney(costs.food)})`, !play || state.money < costs.food);
    setControl("next-day", "Hari Berikutnya", !play);

    if (ov.pause) ov.pause.hidden = !paused;
    if (ov.help) ov.help.hidden = !helpOpen;
    if (ov.cheats) ov.cheats.hidden = !cheatsOpen;
    if (ov.result) ov.result.hidden = !state.result || paused || helpOpen || cheatsOpen;

    drawBoard();
  }

  function publish() {
    render();
    if (online && room.isHost) room.publishState(state).catch(console.warn);
  }

  /* ---------------- solo campaign ---------------- */

  function finishLevel() {
    const result = state && state.result;
    if (!result || result.shown) return;
    result.shown = true;
    const win = !!result.win;
    const fair = win && !state.cheated;

    if (!online && fair) {
      campaign.cleared = Math.max(campaign.cleared || 0, state.level);
      campaign.unlocked = Math.max(campaign.unlocked || 1, Math.min(MAX_LEVEL, state.level + 1));
      campaign.best = Math.max(campaign.best || 0, state.money);
      const key = String(state.level);
      campaign.bestByLevel[key] = Math.max(Number(campaign.bestByLevel[key]) || 0, state.money);
      saveCampaign(campaign);
    }

    const title = $("[data-ov-title]");
    if (title) title.textContent = win
      ? (state.endless ? `Endless ${state.level} Selesai` : `Level ${state.level} Selesai`)
      : "Hari Habis";
    const sub = $("[data-ov-sub]");
    if (sub) sub.textContent = win
      ? `Target ${fmtMoney(state.targetMoney)} tercapai dengan ${fmtMoney(state.money)}.`
      : `Target ${fmtMoney(state.targetMoney)} belum tercapai. Uang akhir ${fmtMoney(state.money)}.`;
    const meta = $("[data-ov-meta]");
    if (meta) meta.textContent = `${state.name} · Hari ${Math.min(state.day - 1, state.dayLimit)}/${state.dayLimit} · Sel ${state.cells} · Penjaga ${state.guards}`;
    const note = $("[data-ov-note]");
    if (note) note.textContent = state.cheated
      ? "Cheat aktif: progres tidak disimpan."
      : win ? "Level berikutnya terbuka." : "Coba lagi untuk membuka level ini.";
    const nextBtn = $("[data-nextbtn]");
    if (nextBtn) {
      nextBtn.hidden = !fair;
      nextBtn.textContent = state.level === MAX_PREDEFINED ? "Mulai Endless 101" : "Level Berikutnya";
    }
    const retryBtn = $("[data-retrybtn]");
    if (retryBtn) retryBtn.hidden = false;
  }

  function startLevel(levelNum) {
    const def = getLevelDef(levelNum);
    campaignLevel = def.id;
    state = makeLevelState(def);
    paused = false; helpOpen = false; cheatsOpen = false;
    if (ov.result) ov.result.hidden = true;
    if (ov.pause) ov.pause.hidden = true;
    if (ov.cheats) ov.cheats.hidden = true;
    if (ov.help) ov.help.hidden = true;
    render();
  }

  function applyCheat(key) {
    if (!state || online) return;
    cheatsOpen = false;
    state.cheated = true;
    if (key === "money") state.money += 1000;
    else if (key === "cells") state.cells = Math.min(MAX_CELLS, state.cells + 3);
    else if (key === "guards") state.guards += 2;
    else if (key === "win") state.result = { win: true, reason: "cheat" };
    checkLevelResult(state);
    if (state.result) finishLevel();
    render();
  }

  function applyCampaignAction(action) {
    if (!state) return;
    if (action.type === "restart") { startLevel(state.level); return; }
    if (action.type === "next") {
      if (state.result && state.result.win && !state.cheated) startLevel(state.level + 1);
      return;
    }
    if (action.type === "cheat") { applyCheat(String(action.key)); return; }
    if (state.result) return;

    const costs = levelCosts(state);
    if (action.type === "build-cell") {
      if (state.cells >= MAX_CELLS) {
        state.message = "Tidak ada lahan tersisa!";
      } else if (state.money >= costs.cell) {
        state.money -= costs.cell;
        state.cells += 1;
        state.security = Math.min(100, state.security + 5);
        state.message = `Sel baru dibangun (-${fmtMoney(costs.cell)}).`;
      } else {
        state.message = "Uang tidak cukup!";
      }
    } else if (action.type === "hire-guard") {
      if (state.money >= costs.guard) {
        state.money -= costs.guard;
        state.guards += 1;
        state.security = Math.min(100, state.guards * 20);
        state.message = "Penjaga baru direkrut!";
      } else {
        state.message = "Uang tidak cukup!";
      }
    } else if (action.type === "upgrade-food") {
      if (state.money >= costs.food) {
        state.money -= costs.food;
        state.happiness = Math.min(100, state.happiness + 15);
        state.message = "Makanan ditingkatkan! Kepuasan naik.";
      } else {
        state.message = "Uang tidak cukup!";
      }
    } else if (action.type === "next-day") {
      processNextDay(state);
    }

    checkLevelResult(state);
    if (state.result) finishLevel();
    render();
  }

  /* ---------------- shared / online action (jalur lama dipertahankan) ---------------- */

  function applySharedAction(action, actor) {
    if (!state) return;

    if (action.type === "restart") {
      state = {
        money: 1000, cells: 3, guards: 1, happiness: 80, security: 20, day: 1,
        message: "Selamat datang di Prison Empire!",
      };
      publish();
      return;
    }

    if (action.type === "build-cell") {
      if (state.money >= 500) {
        state.money -= 500;
        state.cells += 1;
        state.security = Math.min(100, state.security + 5);
        state.message = "Sel baru berhasil dibangun!";
      } else {
        state.message = "Uang tidak cukup!";
      }
    } else if (action.type === "hire-guard") {
      if (state.money >= 200) {
        state.money -= 200;
        state.guards += 1;
        state.security = Math.min(100, state.guards * 20);
        state.message = "Penjaga baru direkrut!";
      } else {
        state.message = "Uang tidak cukup!";
      }
    } else if (action.type === "upgrade-food") {
      if (state.money >= 300) {
        state.money -= 300;
        state.happiness = Math.min(100, state.happiness + 15);
        state.message = "Makanan ditingkatkan! Kepuasan naik.";
      } else {
        state.message = "Uang tidak cukup!";
      }
    } else if (action.type === "next-day") {
      state.day += 1;
      const income = Math.floor(state.cells * 50 * (state.happiness / 100));
      state.money += income;
      state.happiness = Math.max(0, state.happiness - 2);

      const requiredGuards = Math.ceil(state.cells / 3);
      if (state.guards < requiredGuards) {
        state.happiness = Math.max(0, state.happiness - 5);
        state.message = `Peringatan: Keamanan rendah! Butuh ${requiredGuards} penjaga. Denda $100.`;
        state.money = Math.max(0, state.money - 100);
      } else {
        state.message = `Hari ${state.day}: Pendapatan $${income}.`;
      }
      state.security = Math.min(100, state.guards * 20);

      if (context.updateBest && state.money > 0) context.updateBest(state.money);
    }

    publish();
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    if (online) applySharedAction(action, playerIndex);
    else applyCampaignAction(action);
  }

  /* ---------------- overlay & input ---------------- */

  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) cheatsOpen = false;
    render();
  }
  function togglePause(on) {
    paused = typeof on === "boolean" ? on : !paused;
    if (paused) { helpOpen = false; cheatsOpen = false; }
    render();
  }
  function toggleCheats(on) {
    if (online) return;
    cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; paused = false; }
    render();
  }

  function handleClick(event) {
    if (event.target.closest("[data-exit]")) { onExit(); return; }
    if (event.target.closest("[data-help]")) { toggleHelp(); return; }
    if (event.target.closest("[data-help-close]")) { toggleHelp(false); return; }
    if (event.target.closest("[data-pause]")) { togglePause(); return; }
    if (event.target.closest("[data-resume]")) { togglePause(false); return; }
    if (event.target.closest("[data-restart]")) { submitAction({ type: "restart" }); return; }
    if (event.target.closest("[data-cheats]")) { toggleCheats(); return; }
    if (event.target.closest("[data-cheats-close]")) { toggleCheats(false); return; }
    const cheatBtn = event.target.closest("[data-cheat]");
    if (cheatBtn) { applyCheat(cheatBtn.dataset.cheat); return; }
    if (event.target.closest("[data-nextbtn]")) { applyCampaignAction({ type: "next" }); return; }
    if (event.target.closest("[data-retrybtn]")) { submitAction({ type: "restart" }); return; }

    const btn = event.target.closest("[data-action]");
    if (!btn || btn.disabled) return;
    submitAction({ type: btn.dataset.action });
  }

  root.addEventListener("click", handleClick);

  if (online) {
    room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
    if (room.isHost) {
      state = {
        money: 1000, cells: 3, guards: 1, happiness: 80, security: 20, day: 1,
        message: "Selamat datang di Prison Empire!",
      };
      publish();
      room.onAction((action) => applySharedAction(action, 1));
    } else {
      room.onState((nextState) => { state = nextState; render(); });
    }
  } else {
    startLevel(campaignLevel);
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
    },
  };
}

/* Diekspor untuk cek data/sanity di Node (bukan bagian UI). */
export const TEST = {
  LEVELS, CAMPAIGN_KEY, CAMPAIGN_SCHEMA, LEGACY_BEST_KEY, MAX_PREDEFINED, MAX_LEVEL,
  MAX_CELLS, levelCosts, makeLevelState, dailyIncome, rollDailyEvent, processNextDay,
  checkLevelResult, simulateReferenceBot, referenceBotResult, roundTarget,
  generateEndlessLevel, getLevelDef, loadCampaign, saveCampaign,
};
