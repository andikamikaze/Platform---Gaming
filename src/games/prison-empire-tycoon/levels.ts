/*
 * Campaign data for prison-empire-tycoon. Levels 1-100 are the handcrafted
 * LEVELS table from Gaming/prison-empire-tycoon.js (extracted verbatim);
 * 101+ reuses the legacy deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  MAX_PREDEFINED,
  clamp,
  mulberry32,
  referenceBotResult,
  roundTarget,
  type PrisonLevel,
} from "./logic";

export const CAMPAIGN_LEVELS = MAX_PREDEFINED;

/* Ported verbatim from Gaming/prison-empire-tycoon.js LEVELS. */
const LEGACY_LEVELS: PrisonLevel[] = [
  { id: 1, name: "Hari Pertama", startMoney: 1000, targetMoney: 1300, dayLimit: 12, modifiers: { incomeMul: 1.12, costMul: 0.95, eventBias: 0 }, ai: { skill: 0.05, aggression: 0.05 }, note: "Kenali alur: bangun sel, rekrut penjaga, lalu lanjut hari." },
  { id: 2, name: "Sel Baru", startMoney: 996, targetMoney: 1340, dayLimit: 12, modifiers: { incomeMul: 1.12, costMul: 0.95, eventBias: 0 }, ai: { skill: 0.05, aggression: 0.06 }, note: "Sel menambah pendapatan harian." },
  { id: 3, name: "Penjaga Pertama", startMoney: 992, targetMoney: 1380, dayLimit: 13, modifiers: { incomeMul: 1.12, costMul: 0.96, eventBias: 0.01 }, ai: { skill: 0.06, aggression: 0.06 }, note: "Penjaga mencegah denda keamanan." },
  { id: 4, name: "Dapur Bersih", startMoney: 988, targetMoney: 1420, dayLimit: 13, modifiers: { incomeMul: 1.11, costMul: 0.96, eventBias: 0.01 }, ai: { skill: 0.06, aggression: 0.07 }, note: "Perbaiki makanan saat kepuasan turun." },
  { id: 5, name: "Hari Sibuk", startMoney: 984, targetMoney: 1460, dayLimit: 13, modifiers: { incomeMul: 1.11, costMul: 0.96, eventBias: 0.01 }, ai: { skill: 0.07, aggression: 0.07 }, note: "Keseimbangan sel dan penjaga." },
  { id: 6, name: "Anggaran Ketat", startMoney: 980, targetMoney: 1500, dayLimit: 13, modifiers: { incomeMul: 1.11, costMul: 0.97, eventBias: 0.02 }, ai: { skill: 0.07, aggression: 0.08 }, note: "Belanja hanya yang menguntungkan." },
  { id: 7, name: "Inspeksi Ringan", startMoney: 976, targetMoney: 1540, dayLimit: 14, modifiers: { incomeMul: 1.11, costMul: 0.97, eventBias: 0.02 }, ai: { skill: 0.07, aggression: 0.08 }, note: "Inspeksi mulai datang; jaga keamanan." },
  { id: 8, name: "Tahanan Baru", startMoney: 972, targetMoney: 1580, dayLimit: 18, modifiers: { incomeMul: 1.1, costMul: 0.97, eventBias: 0.02 }, ai: { skill: 0.08, aggression: 0.09 }, note: "Kapasitas vs keamanan." },
  { id: 9, name: "Malam Panjang", startMoney: 968, targetMoney: 1620, dayLimit: 14, modifiers: { incomeMul: 1.1, costMul: 0.97, eventBias: 0.02 }, ai: { skill: 0.08, aggression: 0.09 }, note: "Hari lebih panjang, rencanakan investasi." },
  { id: 10, name: "Ujian Awal", startMoney: 964, targetMoney: 1660, dayLimit: 19, modifiers: { incomeMul: 1.1, costMul: 0.98, eventBias: 0.03 }, ai: { skill: 0.09, aggression: 0.1 }, note: "Ujian pertama: target lebih tinggi." },
  { id: 11, name: "Blok A", startMoney: 960, targetMoney: 1700, dayLimit: 15, modifiers: { incomeMul: 1.1, costMul: 0.98, eventBias: 0.03 }, ai: { skill: 0.09, aggression: 0.1 }, note: "Blok baru: jaga keseimbangan sel dan penjaga." },
  { id: 12, name: "Blok B", startMoney: 956, targetMoney: 1740, dayLimit: 25, modifiers: { incomeMul: 1.09, costMul: 0.98, eventBias: 0.03 }, ai: { skill: 0.09, aggression: 0.11 }, note: "Dua blok butuh penjaga ekstra." },
  { id: 13, name: "Pasar Penjara", startMoney: 952, targetMoney: 1780, dayLimit: 17, modifiers: { incomeMul: 1.09, costMul: 0.99, eventBias: 0.04 }, ai: { skill: 0.1, aggression: 0.11 }, note: "Pendapatan naik perlahan; sabar berinvestasi." },
  { id: 14, name: "Kantin Ramai", startMoney: 948, targetMoney: 1820, dayLimit: 20, modifiers: { incomeMul: 1.09, costMul: 0.99, eventBias: 0.04 }, ai: { skill: 0.1, aggression: 0.12 }, note: "Kepuasan menopang pendapatan harian." },
  { id: 15, name: "Tambahan Penjaga", startMoney: 944, targetMoney: 1860, dayLimit: 16, modifiers: { incomeMul: 1.09, costMul: 0.99, eventBias: 0.04 }, ai: { skill: 0.11, aggression: 0.12 }, note: "Keamanan tinggi mengundang hibah inspeksi." },
  { id: 16, name: "Audit Keamanan", startMoney: 940, targetMoney: 1900, dayLimit: 16, modifiers: { incomeMul: 1.08, costMul: 1, eventBias: 0.05 }, ai: { skill: 0.11, aggression: 0.13 }, note: "Audit: penjaga cukup = hibah." },
  { id: 17, name: "Sel Penuh", startMoney: 936, targetMoney: 1940, dayLimit: 16, modifiers: { incomeMul: 1.08, costMul: 1, eventBias: 0.05 }, ai: { skill: 0.11, aggression: 0.13 }, note: "Sel penuh menaikkan pendapatan, tapi butuh penjaga." },
  { id: 18, name: "Jadwal Ketat", startMoney: 932, targetMoney: 1980, dayLimit: 19, modifiers: { incomeMul: 1.08, costMul: 1, eventBias: 0.05 }, ai: { skill: 0.12, aggression: 0.14 }, note: "Setiap hari berhitung; jangan belanja asal." },
  { id: 19, name: "Lembur", startMoney: 928, targetMoney: 2020, dayLimit: 29, modifiers: { incomeMul: 1.08, costMul: 1, eventBias: 0.05 }, ai: { skill: 0.12, aggression: 0.14 }, note: "Hari lebih panjang: investasi sel lebih layak." },
  { id: 20, name: "Setengah Blok", startMoney: 924, targetMoney: 2060, dayLimit: 29, modifiers: { incomeMul: 1.07, costMul: 1.01, eventBias: 0.06 }, ai: { skill: 0.13, aggression: 0.15 }, note: "Separuh perjalanan awal; target makin serius." },
  { id: 21, name: "Anggaran Terbatas", startMoney: 920, targetMoney: 2100, dayLimit: 22, modifiers: { incomeMul: 1.07, costMul: 1.01, eventBias: 0.06 }, ai: { skill: 0.13, aggression: 0.15 }, note: "Modal terbatas: pilih aksi paling untung." },
  { id: 22, name: "Kerusuhan Kecil", startMoney: 916, targetMoney: 2140, dayLimit: 22, modifiers: { incomeMul: 1.07, costMul: 1.01, eventBias: 0.06 }, ai: { skill: 0.13, aggression: 0.16 }, note: "Kerusuhan mulai muncul; jaga kepuasan." },
  { id: 23, name: "Denda Pertama", startMoney: 912, targetMoney: 2180, dayLimit: 22, modifiers: { incomeMul: 1.07, costMul: 1.02, eventBias: 0.07 }, ai: { skill: 0.14, aggression: 0.16 }, note: "Denda inspeksi bisa memangkas laba." },
  { id: 24, name: "Stok Makanan", startMoney: 908, targetMoney: 2220, dayLimit: 32, modifiers: { incomeMul: 1.06, costMul: 1.02, eventBias: 0.07 }, ai: { skill: 0.14, aggression: 0.17 }, note: "Stok makanan terbatas; belanja tepat waktu." },
  { id: 25, name: "Ujian Blok", startMoney: 904, targetMoney: 2260, dayLimit: 31, modifiers: { incomeMul: 1.06, costMul: 1.02, eventBias: 0.07 }, ai: { skill: 0.15, aggression: 0.17 }, note: "Ujian blok: target dan biaya sama-sama naik." },
  { id: 26, name: "Ronde Penjaga", startMoney: 900, targetMoney: 2300, dayLimit: 39, modifiers: { incomeMul: 1.06, costMul: 1.02, eventBias: 0.08 }, ai: { skill: 0.15, aggression: 0.18 }, note: "Fokus keamanan: penjaga menghasilkan hibah." },
  { id: 27, name: "Malam Gelap", startMoney: 896, targetMoney: 2340, dayLimit: 21, modifiers: { incomeMul: 1.06, costMul: 1.03, eventBias: 0.08 }, ai: { skill: 0.15, aggression: 0.18 }, note: "Insiden malam menekan kepuasan." },
  { id: 28, name: "Protokol Ketat", startMoney: 892, targetMoney: 2380, dayLimit: 40, modifiers: { incomeMul: 1.05, costMul: 1.03, eventBias: 0.08 }, ai: { skill: 0.16, aggression: 0.19 }, note: "Protokol ketat: jangan biarkan penjaga kurang." },
  { id: 29, name: "Sel Tambahan", startMoney: 888, targetMoney: 2420, dayLimit: 32, modifiers: { incomeMul: 1.05, costMul: 1.03, eventBias: 0.08 }, ai: { skill: 0.16, aggression: 0.19 }, note: "Sel tambahan menuntut penjaga tambahan." },
  { id: 30, name: "Inspektur Galak", startMoney: 884, targetMoney: 2460, dayLimit: 32, modifiers: { incomeMul: 1.05, costMul: 1.04, eventBias: 0.09 }, ai: { skill: 0.17, aggression: 0.2 }, note: "Inspektur galak: keamanan adalah kunci." },
  { id: 31, name: "Gudang Senjata", startMoney: 880, targetMoney: 2500, dayLimit: 34, modifiers: { incomeMul: 1.05, costMul: 1.04, eventBias: 0.09 }, ai: { skill: 0.17, aggression: 0.2 }, note: "Keamanan tinggi meredam kerusuhan." },
  { id: 32, name: "Sipir Baru", startMoney: 876, targetMoney: 2540, dayLimit: 31, modifiers: { incomeMul: 1.04, costMul: 1.04, eventBias: 0.09 }, ai: { skill: 0.17, aggression: 0.21 }, note: "Sipir baru: efisiensi penjaga meningkat." },
  { id: 33, name: "Kontrol Massa", startMoney: 872, targetMoney: 2580, dayLimit: 33, modifiers: { incomeMul: 1.04, costMul: 1.05, eventBias: 0.1 }, ai: { skill: 0.18, aggression: 0.21 }, note: "Kendalikan massa tahanan." },
  { id: 34, name: "Hari Audit", startMoney: 868, targetMoney: 2620, dayLimit: 43, modifiers: { incomeMul: 1.04, costMul: 1.05, eventBias: 0.1 }, ai: { skill: 0.18, aggression: 0.22 }, note: "Hari audit: siapkan keamanan." },
  { id: 35, name: "Menara Pengawas", startMoney: 864, targetMoney: 2660, dayLimit: 44, modifiers: { incomeMul: 1.04, costMul: 1.05, eventBias: 0.1 }, ai: { skill: 0.19, aggression: 0.22 }, note: "Menara pengawas: visi lebih luas." },
  { id: 36, name: "Sel Khusus", startMoney: 860, targetMoney: 2700, dayLimit: 36, modifiers: { incomeMul: 1.03, costMul: 1.06, eventBias: 0.11 }, ai: { skill: 0.19, aggression: 0.23 }, note: "Sel khusus: pendapatan besar, risiko besar." },
  { id: 37, name: "Jaga Malam", startMoney: 856, targetMoney: 2740, dayLimit: 34, modifiers: { incomeMul: 1.03, costMul: 1.06, eventBias: 0.11 }, ai: { skill: 0.19, aggression: 0.23 }, note: "Jaga malam: kepuasan mudah turun." },
  { id: 38, name: "Insiden Kecil", startMoney: 852, targetMoney: 2780, dayLimit: 38, modifiers: { incomeMul: 1.03, costMul: 1.06, eventBias: 0.11 }, ai: { skill: 0.2, aggression: 0.24 }, note: "Insiden kecil menumpuk jadi masalah." },
  { id: 39, name: "Balik Modal", startMoney: 848, targetMoney: 2820, dayLimit: 41, modifiers: { incomeMul: 1.03, costMul: 1.06, eventBias: 0.11 }, ai: { skill: 0.2, aggression: 0.24 }, note: "Hitung balik modal sebelum membangun." },
  { id: 40, name: "Ujian Keamanan", startMoney: 844, targetMoney: 2860, dayLimit: 43, modifiers: { incomeMul: 1.02, costMul: 1.07, eventBias: 0.12 }, ai: { skill: 0.21, aggression: 0.25 }, note: "Ujian keamanan: denda makin besar." },
  { id: 41, name: "Kepuasan Rendah", startMoney: 840, targetMoney: 2900, dayLimit: 37, modifiers: { incomeMul: 1.02, costMul: 1.07, eventBias: 0.12 }, ai: { skill: 0.21, aggression: 0.25 }, note: "Kepuasan rendah memicu kerusuhan." },
  { id: 42, name: "Dapur Penuh", startMoney: 836, targetMoney: 2940, dayLimit: 51, modifiers: { incomeMul: 1.02, costMul: 1.07, eventBias: 0.12 }, ai: { skill: 0.21, aggression: 0.26 }, note: "Dapur penuh: makanan adalah prioritas." },
  { id: 43, name: "Tahanan Rewel", startMoney: 832, targetMoney: 2980, dayLimit: 46, modifiers: { incomeMul: 1.02, costMul: 1.08, eventBias: 0.13 }, ai: { skill: 0.22, aggression: 0.26 }, note: "Tahanan rewel: jaga kepuasan di atas 50." },
  { id: 44, name: "Ruang Sempit", startMoney: 828, targetMoney: 3020, dayLimit: 54, modifiers: { incomeMul: 1.01, costMul: 1.08, eventBias: 0.13 }, ai: { skill: 0.22, aggression: 0.27 }, note: "Ruang sempit: sel baru tidak selalu untung." },
  { id: 45, name: "Hari Panas", startMoney: 824, targetMoney: 3060, dayLimit: 48, modifiers: { incomeMul: 1.01, costMul: 1.08, eventBias: 0.13 }, ai: { skill: 0.23, aggression: 0.27 }, note: "Hari panas: kerusuhan lebih sering." },
  { id: 46, name: "Krisis Makanan", startMoney: 820, targetMoney: 3100, dayLimit: 53, modifiers: { incomeMul: 1.01, costMul: 1.09, eventBias: 0.14 }, ai: { skill: 0.23, aggression: 0.28 }, note: "Krisis makanan: beli makanan lebih awal." },
  { id: 47, name: "Massa Marah", startMoney: 816, targetMoney: 3140, dayLimit: 45, modifiers: { incomeMul: 1.01, costMul: 1.09, eventBias: 0.14 }, ai: { skill: 0.23, aggression: 0.28 }, note: "Massa marah: hindari kepuasan nol." },
  { id: 48, name: "Negosiasi", startMoney: 812, targetMoney: 3180, dayLimit: 51, modifiers: { incomeMul: 1, costMul: 1.09, eventBias: 0.14 }, ai: { skill: 0.24, aggression: 0.29 }, note: "Negosiasi: donasi bisa menyelamatkan." },
  { id: 49, name: "Protokol Krisis", startMoney: 808, targetMoney: 3220, dayLimit: 45, modifiers: { incomeMul: 1, costMul: 1.09, eventBias: 0.14 }, ai: { skill: 0.24, aggression: 0.29 }, note: "Protokol krisis: setiap dolar berhitung." },
  { id: 50, name: "Setengah Abad", startMoney: 804, targetMoney: 3260, dayLimit: 40, modifiers: { incomeMul: 1, costMul: 1.1, eventBias: 0.15 }, ai: { skill: 0.25, aggression: 0.3 }, note: "Setengah jalan: tekanan kepuasan memuncak." },
  { id: 51, name: "Riot Kecil", startMoney: 800, targetMoney: 3300, dayLimit: 52, modifiers: { incomeMul: 1, costMul: 1.1, eventBias: 0.15 }, ai: { skill: 0.25, aggression: 0.3 }, note: "Riot kecil: siapkan dana darurat." },
  { id: 52, name: "Tim Medis", startMoney: 796, targetMoney: 3340, dayLimit: 48, modifiers: { incomeMul: 0.99, costMul: 1.1, eventBias: 0.15 }, ai: { skill: 0.25, aggression: 0.31 }, note: "Tim medis: pulihkan kepuasan cepat." },
  { id: 53, name: "Kantin Baru", startMoney: 792, targetMoney: 3380, dayLimit: 47, modifiers: { incomeMul: 0.99, costMul: 1.11, eventBias: 0.16 }, ai: { skill: 0.26, aggression: 0.31 }, note: "Kantin baru: investasi makanan lebih baik." },
  { id: 54, name: "Malam Tegang", startMoney: 788, targetMoney: 3420, dayLimit: 49, modifiers: { incomeMul: 0.99, costMul: 1.11, eventBias: 0.16 }, ai: { skill: 0.26, aggression: 0.32 }, note: "Malam tegang: penjaga tambahan menolong." },
  { id: 55, name: "Ujian Kepuasan", startMoney: 784, targetMoney: 3460, dayLimit: 57, modifiers: { incomeMul: 1.09, costMul: 1.11, eventBias: 0.16 }, ai: { skill: 0.27, aggression: 0.32 }, note: "Ujian kepuasan: jaga stabilitas." },
  { id: 56, name: "Harga Naik", startMoney: 780, targetMoney: 3500, dayLimit: 57, modifiers: { incomeMul: 1.02, costMul: 1.12, eventBias: 0.17 }, ai: { skill: 0.27, aggression: 0.33 }, note: "Harga naik: bangun hanya jika balik modal." },
  { id: 57, name: "Material Mahal", startMoney: 776, targetMoney: 3540, dayLimit: 58, modifiers: { incomeMul: 1.02, costMul: 1.12, eventBias: 0.17 }, ai: { skill: 0.27, aggression: 0.33 }, note: "Material mahal: hemat pembangunan." },
  { id: 58, name: "Kontraktor Nakal", startMoney: 772, targetMoney: 3580, dayLimit: 48, modifiers: { incomeMul: 0.98, costMul: 1.12, eventBias: 0.17 }, ai: { skill: 0.28, aggression: 0.34 }, note: "Kontraktor nakal: biaya membengkak." },
  { id: 59, name: "Lembur Mahal", startMoney: 768, targetMoney: 3620, dayLimit: 54, modifiers: { incomeMul: 0.98, costMul: 1.12, eventBias: 0.17 }, ai: { skill: 0.28, aggression: 0.34 }, note: "Lembur mahal: penjaga tak murah." },
  { id: 60, name: "Gaji Penjaga", startMoney: 764, targetMoney: 3660, dayLimit: 59, modifiers: { incomeMul: 1.13, costMul: 1.13, eventBias: 0.18 }, ai: { skill: 0.29, aggression: 0.35 }, note: "Gaji penjaga naik: jangan berlebihan." },
  { id: 61, name: "Anggaran Kering", startMoney: 760, targetMoney: 3700, dayLimit: 59, modifiers: { incomeMul: 1.01, costMul: 1.13, eventBias: 0.18 }, ai: { skill: 0.29, aggression: 0.35 }, note: "Anggaran kering: prioritaskan makanan." },
  { id: 62, name: "Krisis Modal", startMoney: 756, targetMoney: 3740, dayLimit: 59, modifiers: { incomeMul: 0.99, costMul: 1.13, eventBias: 0.18 }, ai: { skill: 0.29, aggression: 0.36 }, note: "Krisis modal: tahan pengeluaran besar." },
  { id: 63, name: "Pajak Baru", startMoney: 752, targetMoney: 3780, dayLimit: 59, modifiers: { incomeMul: 1.09, costMul: 1.14, eventBias: 0.19 }, ai: { skill: 0.3, aggression: 0.36 }, note: "Pajak baru: margin menipis." },
  { id: 64, name: "Hemat Ketat", startMoney: 748, targetMoney: 3820, dayLimit: 60, modifiers: { incomeMul: 1.26, costMul: 1.14, eventBias: 0.19 }, ai: { skill: 0.3, aggression: 0.37 }, note: "Hemat ketat: setiap aksi harus untung." },
  { id: 65, name: "Setengah Jalan", startMoney: 744, targetMoney: 3860, dayLimit: 50, modifiers: { incomeMul: 0.96, costMul: 1.14, eventBias: 0.19 }, ai: { skill: 0.31, aggression: 0.37 }, note: "Separuh jalan: kurva mulai tajam." },
  { id: 66, name: "Operasi Mahal", startMoney: 740, targetMoney: 3900, dayLimit: 60, modifiers: { incomeMul: 0.98, costMul: 1.15, eventBias: 0.2 }, ai: { skill: 0.31, aggression: 0.38 }, note: "Operasi mahal: pilih upgrade terbaik." },
  { id: 67, name: "Audit Fiskal", startMoney: 736, targetMoney: 3940, dayLimit: 60, modifiers: { incomeMul: 1, costMul: 1.15, eventBias: 0.2 }, ai: { skill: 0.31, aggression: 0.38 }, note: "Audit fiskal: siapkan dana cadangan." },
  { id: 68, name: "Tagihan Menumpuk", startMoney: 732, targetMoney: 3980, dayLimit: 51, modifiers: { incomeMul: 0.95, costMul: 1.15, eventBias: 0.2 }, ai: { skill: 0.32, aggression: 0.39 }, note: "Tagihan menumpuk: jangan boros." },
  { id: 69, name: "Kas Tipis", startMoney: 728, targetMoney: 4020, dayLimit: 53, modifiers: { incomeMul: 0.95, costMul: 1.15, eventBias: 0.2 }, ai: { skill: 0.32, aggression: 0.39 }, note: "Kas tipis: hindari denda keamanan." },
  { id: 70, name: "Ujian Biaya", startMoney: 724, targetMoney: 4060, dayLimit: 61, modifiers: { incomeMul: 1.41, costMul: 1.16, eventBias: 0.21 }, ai: { skill: 0.33, aggression: 0.4 }, note: "Ujian biaya: efisiensi adalah segalanya." },
  { id: 71, name: "Musim Sulit", startMoney: 720, targetMoney: 4100, dayLimit: 62, modifiers: { incomeMul: 1.03, costMul: 1.16, eventBias: 0.21 }, ai: { skill: 0.33, aggression: 0.4 }, note: "Musim sulit: target tetap harus dikejar." },
  { id: 72, name: "Tekanan Tinggi", startMoney: 716, targetMoney: 4140, dayLimit: 60, modifiers: { incomeMul: 0.94, costMul: 1.16, eventBias: 0.21 }, ai: { skill: 0.33, aggression: 0.41 }, note: "Tekanan tinggi: kepuasan dan uang berebut." },
  { id: 73, name: "Inspektur Senior", startMoney: 712, targetMoney: 4180, dayLimit: 62, modifiers: { incomeMul: 1, costMul: 1.17, eventBias: 0.22 }, ai: { skill: 0.34, aggression: 0.41 }, note: "Inspektur senior: hukuman lebih berat." },
  { id: 74, name: "Malam Buruk", startMoney: 708, targetMoney: 4220, dayLimit: 62, modifiers: { incomeMul: 0.96, costMul: 1.17, eventBias: 0.22 }, ai: { skill: 0.34, aggression: 0.42 }, note: "Malam buruk: kerusuhan lebih mahal." },
  { id: 75, name: "Penjara Padat", startMoney: 704, targetMoney: 4260, dayLimit: 63, modifiers: { incomeMul: 0.94, costMul: 1.17, eventBias: 0.22 }, ai: { skill: 0.35, aggression: 0.42 }, note: "Penjara padat: kapasitas vs keamanan." },
  { id: 76, name: "Krisis Penjaga", startMoney: 700, targetMoney: 4300, dayLimit: 63, modifiers: { incomeMul: 0.99, costMul: 1.18, eventBias: 0.23 }, ai: { skill: 0.35, aggression: 0.43 }, note: "Krisis penjaga: kekurangan mahal." },
  { id: 77, name: "Dana Darurat", startMoney: 696, targetMoney: 4340, dayLimit: 61, modifiers: { incomeMul: 0.93, costMul: 1.18, eventBias: 0.23 }, ai: { skill: 0.35, aggression: 0.43 }, note: "Dana darurat: simpan untuk denda." },
  { id: 78, name: "Rantai Pasok", startMoney: 692, targetMoney: 4380, dayLimit: 64, modifiers: { incomeMul: 1.21, costMul: 1.18, eventBias: 0.23 }, ai: { skill: 0.36, aggression: 0.44 }, note: "Rantai pasok terganggu: biaya naik." },
  { id: 79, name: "Hari Gelap", startMoney: 688, targetMoney: 4420, dayLimit: 52, modifiers: { incomeMul: 0.93, costMul: 1.18, eventBias: 0.23 }, ai: { skill: 0.36, aggression: 0.44 }, note: "Hari gelap: pendapatan menyusut." },
  { id: 80, name: "Setengah Jalan II", startMoney: 684, targetMoney: 4460, dayLimit: 64, modifiers: { incomeMul: 1, costMul: 1.19, eventBias: 0.24 }, ai: { skill: 0.37, aggression: 0.45 }, note: "Separuh jalan kedua: jangan panik." },
  { id: 81, name: "Reformasi", startMoney: 680, targetMoney: 4500, dayLimit: 64, modifiers: { incomeMul: 1.18, costMul: 1.19, eventBias: 0.24 }, ai: { skill: 0.37, aggression: 0.45 }, note: "Reformasi: investasi jangka panjang." },
  { id: 82, name: "Tanpa Ampun", startMoney: 676, targetMoney: 4540, dayLimit: 65, modifiers: { incomeMul: 1.36, costMul: 1.19, eventBias: 0.24 }, ai: { skill: 0.37, aggression: 0.46 }, note: "Tanpa ampun: margin sangat tipis." },
  { id: 83, name: "Kepala Dingin", startMoney: 672, targetMoney: 4580, dayLimit: 63, modifiers: { incomeMul: 0.92, costMul: 1.2, eventBias: 0.25 }, ai: { skill: 0.38, aggression: 0.46 }, note: "Kepala dingin: jangan kejar sel mahal." },
  { id: 84, name: "Sel Emas", startMoney: 668, targetMoney: 4620, dayLimit: 65, modifiers: { incomeMul: 1.31, costMul: 1.2, eventBias: 0.25 }, ai: { skill: 0.38, aggression: 0.47 }, note: "Sel emas: mahal tapi produktif." },
  { id: 85, name: "Ujian Berat", startMoney: 664, targetMoney: 4660, dayLimit: 66, modifiers: { incomeMul: 1.31, costMul: 1.2, eventBias: 0.25 }, ai: { skill: 0.39, aggression: 0.47 }, note: "Ujian berat: semua modifier menekan." },
  { id: 86, name: "Gerbang Akhir", startMoney: 660, targetMoney: 4700, dayLimit: 66, modifiers: { incomeMul: 1.01, costMul: 1.21, eventBias: 0.26 }, ai: { skill: 0.39, aggression: 0.48 }, note: "Gerbang akhir: mulai dari sini tak ada ampun." },
  { id: 87, name: "Kota Penjara", startMoney: 656, targetMoney: 4740, dayLimit: 66, modifiers: { incomeMul: 1.39, costMul: 1.21, eventBias: 0.26 }, ai: { skill: 0.39, aggression: 0.48 }, note: "Kota penjara: skala besar, risiko besar." },
  { id: 88, name: "Audit Total", startMoney: 652, targetMoney: 4780, dayLimit: 66, modifiers: { incomeMul: 1.2, costMul: 1.21, eventBias: 0.26 }, ai: { skill: 0.4, aggression: 0.49 }, note: "Audit total: keamanan wajib tinggi." },
  { id: 89, name: "Tekanan Puncak", startMoney: 648, targetMoney: 4820, dayLimit: 67, modifiers: { incomeMul: 1.16, costMul: 1.21, eventBias: 0.26 }, ai: { skill: 0.4, aggression: 0.49 }, note: "Tekanan puncak: setiap hari berharga." },
  { id: 90, name: "Hampir Puncak", startMoney: 644, targetMoney: 4860, dayLimit: 67, modifiers: { incomeMul: 0.98, costMul: 1.22, eventBias: 0.27 }, ai: { skill: 0.41, aggression: 0.5 }, note: "Hampir puncak: konsistensi menang." },
  { id: 91, name: "Legenda Blok", startMoney: 640, targetMoney: 4900, dayLimit: 67, modifiers: { incomeMul: 1.26, costMul: 1.22, eventBias: 0.27 }, ai: { skill: 0.41, aggression: 0.5 }, note: "Legenda blok: kepuasan adalah nyawa." },
  { id: 92, name: "Inspektur Agung", startMoney: 636, targetMoney: 4940, dayLimit: 67, modifiers: { incomeMul: 1.21, costMul: 1.22, eventBias: 0.27 }, ai: { skill: 0.41, aggression: 0.51 }, note: "Inspektur agung: hibah besar, denda besar." },
  { id: 93, name: "Malam Terakhir", startMoney: 632, targetMoney: 4980, dayLimit: 68, modifiers: { incomeMul: 1.25, costMul: 1.23, eventBias: 0.28 }, ai: { skill: 0.42, aggression: 0.51 }, note: "Malam terakhir: tahan sampai target." },
  { id: 94, name: "Kepala Penjara", startMoney: 628, targetMoney: 5020, dayLimit: 68, modifiers: { incomeMul: 1.03, costMul: 1.23, eventBias: 0.28 }, ai: { skill: 0.42, aggression: 0.52 }, note: "Kepala penjara: keputusan menentukan." },
  { id: 95, name: "Ujian Akhir", startMoney: 624, targetMoney: 5060, dayLimit: 68, modifiers: { incomeMul: 1.35, costMul: 1.23, eventBias: 0.28 }, ai: { skill: 0.43, aggression: 0.52 }, note: "Ujian akhir: buktikan strategimu." },
  { id: 96, name: "Rezim Baru", startMoney: 620, targetMoney: 5100, dayLimit: 69, modifiers: { incomeMul: 1.3, costMul: 1.23, eventBias: 0.29 }, ai: { skill: 0.43, aggression: 0.53 }, note: "Rezim baru: ekonomi paling keras." },
  { id: 97, name: "Krisis Global", startMoney: 616, targetMoney: 5140, dayLimit: 69, modifiers: { incomeMul: 1.2, costMul: 1.24, eventBias: 0.29 }, ai: { skill: 0.43, aggression: 0.53 }, note: "Krisis global: semua biaya naik." },
  { id: 98, name: "Penjara Legendaris", startMoney: 612, targetMoney: 5180, dayLimit: 69, modifiers: { incomeMul: 1.38, costMul: 1.24, eventBias: 0.29 }, ai: { skill: 0.44, aggression: 0.54 }, note: "Penjara legendaris: ujian para master." },
  { id: 99, name: "Hampir Selesai", startMoney: 608, targetMoney: 5220, dayLimit: 69, modifiers: { incomeMul: 1.24, costMul: 1.24, eventBias: 0.29 }, ai: { skill: 0.44, aggression: 0.54 }, note: "Hampir selesai: jangan gegabah." },
  { id: 100, name: "Puncak Kekaisaran", startMoney: 604, targetMoney: 5260, dayLimit: 70, modifiers: { incomeMul: 0.91, costMul: 1.25, eventBias: 0.3 }, ai: { skill: 0.45, aggression: 0.55 }, note: "Puncak kekaisaran: level terakhir campaign." },
];

const ENDLESS_A = [
  "Blok Liar",
  "Pasar Gelap",
  "Malam Panjang",
  "Audit Dadakan",
  "Sel Penuh",
  "Anggaran Seret",
  "Target Nekat",
  "Penjara Abadi",
] as const;
const ENDLESS_B = ["Baja", "Beton", "Kaca", "Kuning", "Merah", "Hitam", "Campur", "Ekstrem"] as const;

function pick<T>(rng: () => number, values: readonly T[]): T {
  if (values.length === 0) throw new Error("pick() from empty list");
  const value = values[Math.min(values.length - 1, Math.floor(rng() * values.length))];
  if (value === undefined) throw new Error("pick() missed");
  return value;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Endless 101+, ported from the legacy generateEndlessLevel(). The target is
 * derived from the reference bot (75% of its peak) so every generated level is
 * reachable; the loop raises the day limit when the target would not exceed
 * the starting money. Deterministic per level.
 */
export function generateEndlessLevel(index: number): PrisonLevel {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(index) || MAX_PREDEFINED + 1));
  const k = num - MAX_PREDEFINED;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const level: PrisonLevel = {
    id: num,
    name: `${pick(rng, ENDLESS_A)} ${pick(rng, ENDLESS_B)} #${num}`,
    startMoney: 600 + Math.min(300, k * 4) + Math.floor(rng() * 200),
    targetMoney: 0,
    dayLimit: Math.min(60, 18 + Math.floor(k / 4) + Math.floor(rng() * 4)),
    modifiers: {
      incomeMul: round2(clamp(0.98 - k * 0.003, 0.75, 0.98)),
      costMul: round2(1 + Math.min(0.35, k * 0.004)),
      eventBias: round2(Math.min(0.45, 0.18 + k * 0.005)),
    },
    ai: {
      skill: round2(clamp(0.25 + k * 0.003, 0.25, 0.6)),
      aggression: round2(clamp(0.2 + k * 0.004, 0.2, 0.6)),
    },
    note: "Skenario endless (seeded): capai target uang sebelum hari habis.",
    endless: true,
  };
  level.targetMoney = roundTarget(referenceBotResult(level));
  let guard = 0;
  while (level.targetMoney <= level.startMoney && guard < 24) {
    level.dayLimit += 2;
    level.targetMoney = roundTarget(referenceBotResult(level));
    if (level.targetMoney <= level.startMoney && guard % 6 === 5) {
      level.startMoney = Math.max(200, level.startMoney - 100);
    }
    guard += 1;
  }
  return level;
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, Math.ceil(index / 10)));
}

export const prisonEmpireCampaign: LevelCampaign<PrisonLevel> = {
  gameId: "prison-empire-tycoon",
  levels: staticLevels("prison-empire-tycoon", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `prison-empire-tycoon-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): PrisonLevel {
  return getLevel(prisonEmpireCampaign, index).data;
}
