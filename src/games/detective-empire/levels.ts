/*
 * Detective Empire campaign data: levels 1-100 are the handcrafted LEVELS
 * table from Gaming/detective-empire.js; 101+ comes from the deterministic
 * endless generator. Legacy progress keys are intentionally ignored: the
 * rewrite stores progress in gamespace.v2.detective-empire.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_TOTAL,
  hashSeed,
  mulberry32,
  referenceAgencyResult,
  type DetectiveLevelData,
} from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

/* Ported verbatim from Gaming/detective-empire.js LEVELS. */
const LEGACY_LEVELS: DetectiveLevelData[] = [
  { id: 1, name: "Kantor Ruko", startMoney: 1000, targetMoney: 7000, dayLimit: 10, modifiers: { incomeMul: 1.4, costMul: 0.8, difficultyBias: -2, caseFlow: 1 }, note: "Tutorial: kenali rekrutmen dan penugasan kasus." },
  { id: 2, name: "Rekrutan Pertama", startMoney: 1000, targetMoney: 7800, dayLimit: 10, modifiers: { incomeMul: 1.38, costMul: 0.82, difficultyBias: -2, caseFlow: 1 }, note: "Satu detektif, satu kasus per hari." },
  { id: 3, name: "Kasus Kucing", startMoney: 1020, targetMoney: 8600, dayLimit: 11, modifiers: { incomeMul: 1.36, costMul: 0.84, difficultyBias: -1, caseFlow: 1 }, note: "Kasus ringan dengan syarat rendah." },
  { id: 4, name: "Tiga Detektif", startMoney: 1020, targetMoney: 9300, dayLimit: 11, modifiers: { incomeMul: 1.34, costMul: 0.86, difficultyBias: -1, caseFlow: 1 }, note: "Mulai kelola lebih dari satu detektif." },
  { id: 5, name: "Bayaran Pertama", startMoney: 1040, targetMoney: 10100, dayLimit: 12, modifiers: { incomeMul: 1.32, costMul: 0.88, difficultyBias: -1, caseFlow: 1 }, note: "Kejar target pertama sebelum batas hari." },
  { id: 6, name: "Jam Sibuk", startMoney: 1040, targetMoney: 10900, dayLimit: 12, modifiers: { incomeMul: 1.3, costMul: 0.9, difficultyBias: 0, caseFlow: 1 }, note: "Dua kasus per hari mulai muncul." },
  { id: 7, name: "Kasus Palsu", startMoney: 1060, targetMoney: 11700, dayLimit: 13, modifiers: { incomeMul: 1.28, costMul: 0.9, difficultyBias: 0, caseFlow: 1 }, note: "Pilih kasus dengan syarat yang cocok." },
  { id: 8, name: "Kantor Cabang", startMoney: 1060, targetMoney: 12400, dayLimit: 13, modifiers: { incomeMul: 1.26, costMul: 0.92, difficultyBias: 0, caseFlow: 1 }, note: "Biaya operasional mulai terasa." },
  { id: 9, name: "Klien VIP", startMoney: 1080, targetMoney: 13200, dayLimit: 14, modifiers: { incomeMul: 1.24, costMul: 0.92, difficultyBias: 0, caseFlow: 1 }, note: "Hadiah lebih besar, syarat lebih tinggi." },
  { id: 10, name: "Ujian Agen", startMoney: 1080, targetMoney: 14000, dayLimit: 14, modifiers: { incomeMul: 1.22, costMul: 0.94, difficultyBias: 0, caseFlow: 1 }, note: "Gerbang menuju tingkat berikutnya." },
  { id: 11, name: "Sepeda Hilang", startMoney: 1100, targetMoney: 18100, dayLimit: 15, modifiers: { incomeMul: 1.22, costMul: 0.94, difficultyBias: 0, caseFlow: 2 }, note: "Aliran kasus bertambah; rekrut lebih banyak." },
  { id: 12, name: "Ranjau Arsip", startMoney: 1100, targetMoney: 22200, dayLimit: 15, modifiers: { incomeMul: 1.2, costMul: 0.96, difficultyBias: 0, caseFlow: 2 }, note: "Jaga uang tetap positif setiap hari." },
  { id: 13, name: "Malam Panjang", startMoney: 1120, targetMoney: 26300, dayLimit: 16, modifiers: { incomeMul: 1.18, costMul: 0.96, difficultyBias: 0, caseFlow: 2 }, note: "Batas hari lebih longgar, target lebih tinggi." },
  { id: 14, name: "Saksi Rahasia", startMoney: 1120, targetMoney: 30400, dayLimit: 16, modifiers: { incomeMul: 1.18, costMul: 0.98, difficultyBias: 1, caseFlow: 2 }, note: "Kasus lebih sulit memberi hadiah lebih besar." },
  { id: 15, name: "Kasus Beruntun", startMoney: 1140, targetMoney: 34500, dayLimit: 17, modifiers: { incomeMul: 1.16, costMul: 0.98, difficultyBias: 1, caseFlow: 2 }, note: "Antrean kasus menumpuk; atur prioritas." },
  { id: 16, name: "Kantor Baru", startMoney: 1140, targetMoney: 38600, dayLimit: 17, modifiers: { incomeMul: 1.16, costMul: 1, difficultyBias: 1, caseFlow: 2 }, note: "Biaya penuh: rekrut dengan hati-hati." },
  { id: 17, name: "Detektif Magang", startMoney: 1160, targetMoney: 42700, dayLimit: 18, modifiers: { incomeMul: 1.14, costMul: 1, difficultyBias: 1, caseFlow: 2 }, note: "Statistik detektif mulai menentukan." },
  { id: 18, name: "Skandal Korporat", startMoney: 1160, targetMoney: 46800, dayLimit: 18, modifiers: { incomeMul: 1.14, costMul: 1.02, difficultyBias: 1, caseFlow: 2 }, note: "Pilih kasus berdasarkan tiga syarat." },
  { id: 19, name: "Buntut Penipuan", startMoney: 1180, targetMoney: 50900, dayLimit: 19, modifiers: { incomeMul: 1.12, costMul: 1.02, difficultyBias: 1, caseFlow: 2 }, note: "Kegagalan mengurangi reputasi." },
  { id: 20, name: "Teka-teki Kota", startMoney: 1180, targetMoney: 55000, dayLimit: 19, modifiers: { incomeMul: 1.12, costMul: 1.04, difficultyBias: 1, caseFlow: 2 }, note: "Ujian tengah: target jauh di atas modal." },
  { id: 21, name: "Arsip Terbakar", startMoney: 1200, targetMoney: 59500, dayLimit: 20, modifiers: { incomeMul: 1.1, costMul: 1.04, difficultyBias: 1, caseFlow: 2 }, note: "Lebih banyak kasus daripada detektif." },
  { id: 22, name: "Klien Misterius", startMoney: 1200, targetMoney: 64000, dayLimit: 20, modifiers: { incomeMul: 1.1, costMul: 1.06, difficultyBias: 1, caseFlow: 2 }, note: "Gunakan sisa uang untuk rekrut tambahan." },
  { id: 23, name: "Operasi Pasar", startMoney: 1220, targetMoney: 68500, dayLimit: 21, modifiers: { incomeMul: 1.08, costMul: 1.06, difficultyBias: 2, caseFlow: 2 }, note: "Kasus lebih keras; hadiah ikut naik." },
  { id: 24, name: "Intel Jalanan", startMoney: 1220, targetMoney: 73000, dayLimit: 21, modifiers: { incomeMul: 1.08, costMul: 1.08, difficultyBias: 2, caseFlow: 2 }, note: "Hemat biaya operasional atau gagal." },
  { id: 25, name: "Separuh Jalan", startMoney: 1240, targetMoney: 77500, dayLimit: 22, modifiers: { incomeMul: 1.06, costMul: 1.08, difficultyBias: 2, caseFlow: 2 }, note: "Seperempat campaign: kurva mulai menanjak." },
  { id: 26, name: "Sindikat Kecil", startMoney: 1240, targetMoney: 82000, dayLimit: 22, modifiers: { incomeMul: 1.06, costMul: 1.08, difficultyBias: 2, caseFlow: 2 }, note: "Mulai bangun pasukan detektif tetap." },
  { id: 27, name: "Pola Kembar", startMoney: 1200, targetMoney: 86500, dayLimit: 22, modifiers: { incomeMul: 1.05, costMul: 1.09, difficultyBias: 2, caseFlow: 2 }, note: "Cocokkan statistik dengan syarat kasus." },
  { id: 28, name: "Alibi Palsu", startMoney: 1200, targetMoney: 91000, dayLimit: 23, modifiers: { incomeMul: 1.05, costMul: 1.1, difficultyBias: 2, caseFlow: 2 }, note: "Jangan tugaskan detektif ke kasus mustahil." },
  { id: 29, name: "Kasus Dingin", startMoney: 1180, targetMoney: 95500, dayLimit: 23, modifiers: { incomeMul: 1.04, costMul: 1.1, difficultyBias: 2, caseFlow: 3 }, note: "Tiga kasus per hari: butuh tim lebih besar." },
  { id: 30, name: "Ujian Tengah", startMoney: 1180, targetMoney: 100000, dayLimit: 23, modifiers: { incomeMul: 1.04, costMul: 1.11, difficultyBias: 2, caseFlow: 3 }, note: "Tingkat menengah dengan tekanan biaya." },
  { id: 31, name: "Detektif Senior", startMoney: 1160, targetMoney: 105000, dayLimit: 24, modifiers: { incomeMul: 1.04, costMul: 1.11, difficultyBias: 2, caseFlow: 3 }, note: "Rekrut penuh lalu saring kasus terbaik." },
  { id: 32, name: "Lab Forensik", startMoney: 1160, targetMoney: 110000, dayLimit: 24, modifiers: { incomeMul: 1.03, costMul: 1.12, difficultyBias: 2, caseFlow: 3 }, note: "Hadiah besar menutup biaya besar." },
  { id: 33, name: "Jejak Digital", startMoney: 1140, targetMoney: 115000, dayLimit: 24, modifiers: { incomeMul: 1.03, costMul: 1.12, difficultyBias: 2, caseFlow: 3 }, note: "Batas hari ketat; jangan buang hari." },
  { id: 34, name: "Mafia Lokal", startMoney: 1140, targetMoney: 120000, dayLimit: 25, modifiers: { incomeMul: 1.03, costMul: 1.13, difficultyBias: 2, caseFlow: 3 }, note: "Kasus lebih banyak daripada kapasitas." },
  { id: 35, name: "Tekanan Kota", startMoney: 1120, targetMoney: 125000, dayLimit: 25, modifiers: { incomeMul: 1.02, costMul: 1.13, difficultyBias: 2, caseFlow: 3 }, note: "Sepertiga perjalanan; ritme kerja stabil." },
  { id: 36, name: "Saksi Palsu", startMoney: 1120, targetMoney: 130000, dayLimit: 25, modifiers: { incomeMul: 1.02, costMul: 1.14, difficultyBias: 3, caseFlow: 3 }, note: "Syarat kasus naik; pilih detektif tepat." },
  { id: 37, name: "Berkas Hilang", startMoney: 1100, targetMoney: 135000, dayLimit: 26, modifiers: { incomeMul: 1.02, costMul: 1.14, difficultyBias: 3, caseFlow: 3 }, note: "Ledakan kasus berhadiah tinggi." },
  { id: 38, name: "Operasi Senja", startMoney: 1100, targetMoney: 140000, dayLimit: 26, modifiers: { incomeMul: 1.02, costMul: 1.15, difficultyBias: 3, caseFlow: 3 }, note: "Target naik lebih cepat dari modal." },
  { id: 39, name: "Kode Sandi", startMoney: 1080, targetMoney: 145000, dayLimit: 26, modifiers: { incomeMul: 1.01, costMul: 1.15, difficultyBias: 3, caseFlow: 3 }, note: "Keseimbangan uang mulai sempit." },
  { id: 40, name: "Ujian Sertifikasi", startMoney: 1080, targetMoney: 150000, dayLimit: 27, modifiers: { incomeMul: 1.01, costMul: 1.16, difficultyBias: 3, caseFlow: 3 }, note: "Ujian level 40: efisiensi penuh." },
  { id: 41, name: "Kantor Besar", startMoney: 1060, targetMoney: 153000, dayLimit: 27, modifiers: { incomeMul: 1.01, costMul: 1.16, difficultyBias: 3, caseFlow: 3 }, note: "Agensi besar dengan biaya besar." },
  { id: 42, name: "Jaringan Luas", startMoney: 1060, targetMoney: 156000, dayLimit: 27, modifiers: { incomeMul: 1, costMul: 1.17, difficultyBias: 3, caseFlow: 3 }, note: "Tidak ada bonus pendapatan; andalkan strategi." },
  { id: 43, name: "Kasus Mahal", startMoney: 1040, targetMoney: 159000, dayLimit: 28, modifiers: { incomeMul: 1, costMul: 1.17, difficultyBias: 3, caseFlow: 3 }, note: "Hadiah kasus tinggi, risiko gagal tinggi." },
  { id: 44, name: "Klien Korporat", startMoney: 1040, targetMoney: 162000, dayLimit: 28, modifiers: { incomeMul: 1, costMul: 1.18, difficultyBias: 3, caseFlow: 3 }, note: "Butuh detektif dengan statistik seimbang." },
  { id: 45, name: "Divisi Khusus", startMoney: 1020, targetMoney: 165000, dayLimit: 28, modifiers: { incomeMul: 1, costMul: 1.18, difficultyBias: 3, caseFlow: 3 }, note: "Hampir setengah campaign." },
  { id: 46, name: "Pasukan Elit", startMoney: 1720, targetMoney: 168000, dayLimit: 30, modifiers: { incomeMul: 1, costMul: 1.18, difficultyBias: 3, caseFlow: 4 }, note: "Naikkan kualitas penugasan." },
  { id: 47, name: "Operasi Malam", startMoney: 1000, targetMoney: 171000, dayLimit: 29, modifiers: { incomeMul: 1, costMul: 1.19, difficultyBias: 3, caseFlow: 3 }, note: "Batas hari lebih panjang, target ikut naik." },
  { id: 48, name: "Kebocoran Data", startMoney: 1000, targetMoney: 174000, dayLimit: 29, modifiers: { incomeMul: 1, costMul: 1.19, difficultyBias: 3, caseFlow: 3 }, note: "Kasus sulit = hadiah besar = biaya besar." },
  { id: 49, name: "Buronan Kota", startMoney: 980, targetMoney: 177000, dayLimit: 29, modifiers: { incomeMul: 0.99, costMul: 1.2, difficultyBias: 3, caseFlow: 3 }, note: "Margin tipis; hindari kasus gagal." },
  { id: 50, name: "Setengah Abad", startMoney: 980, targetMoney: 180000, dayLimit: 30, modifiers: { incomeMul: 0.99, costMul: 1.2, difficultyBias: 3, caseFlow: 3 }, note: "Level 50: puncak paruh pertama." },
  { id: 51, name: "Kasus Berlapis", startMoney: 960, targetMoney: 183000, dayLimit: 30, modifiers: { incomeMul: 0.99, costMul: 1.2, difficultyBias: 3, caseFlow: 3 }, note: "Banyak kasus, sedikit detektif siap." },
  { id: 52, name: "Tekanan Finansial", startMoney: 960, targetMoney: 186000, dayLimit: 30, modifiers: { incomeMul: 0.99, costMul: 1.21, difficultyBias: 3, caseFlow: 3 }, note: "Jaga kas agar tidak negatif." },
  { id: 53, name: "Saksi Kunci", startMoney: 940, targetMoney: 189000, dayLimit: 31, modifiers: { incomeMul: 0.98, costMul: 1.21, difficultyBias: 3, caseFlow: 3 }, note: "Satu kesalahan bisa menutup agensi." },
  { id: 54, name: "Operasi Gabungan", startMoney: 940, targetMoney: 192000, dayLimit: 31, modifiers: { incomeMul: 0.98, costMul: 1.22, difficultyBias: 3, caseFlow: 3 }, note: "Semua detektif harus produktif." },
  { id: 55, name: "Krisis Reputasi", startMoney: 920, targetMoney: 195000, dayLimit: 31, modifiers: { incomeMul: 0.98, costMul: 1.22, difficultyBias: 4, caseFlow: 3 }, note: "Kasus sangat sulit; syarat maksimal." },
  { id: 56, name: "Kantor Penuh", startMoney: 920, targetMoney: 198000, dayLimit: 32, modifiers: { incomeMul: 0.98, costMul: 1.22, difficultyBias: 4, caseFlow: 3 }, note: "Lima detektif, tiga kasus baru per hari." },
  { id: 57, name: "Kasus Mustahil", startMoney: 900, targetMoney: 201000, dayLimit: 32, modifiers: { incomeMul: 0.97, costMul: 1.23, difficultyBias: 4, caseFlow: 3 }, note: "Saring kasus yang bisa diselesaikan." },
  { id: 58, name: "Jejak Tanpa Nama", startMoney: 900, targetMoney: 204000, dayLimit: 32, modifiers: { incomeMul: 0.97, costMul: 1.23, difficultyBias: 4, caseFlow: 3 }, note: "Reputasi bisa jatuh, uang harus tetap naik." },
  { id: 59, name: "Mafia Besar", startMoney: 880, targetMoney: 207000, dayLimit: 33, modifiers: { incomeMul: 0.97, costMul: 1.24, difficultyBias: 4, caseFlow: 3 }, note: "Operasi besar dengan risiko besar." },
  { id: 60, name: "Ujian Master", startMoney: 880, targetMoney: 210000, dayLimit: 33, modifiers: { incomeMul: 0.97, costMul: 1.24, difficultyBias: 4, caseFlow: 3 }, note: "Level 60: kuasai ekonomi agensi." },
  { id: 61, name: "Divisi Rahasia", startMoney: 860, targetMoney: 211500, dayLimit: 33, modifiers: { incomeMul: 0.96, costMul: 1.24, difficultyBias: 4, caseFlow: 3 }, note: "Masuk fase expert." },
  { id: 62, name: "Kota Gelap", startMoney: 860, targetMoney: 213000, dayLimit: 34, modifiers: { incomeMul: 0.96, costMul: 1.25, difficultyBias: 4, caseFlow: 3 }, note: "Biaya naik terus; pendapatan tetap." },
  { id: 63, name: "Sindikat Global", startMoney: 840, targetMoney: 214500, dayLimit: 34, modifiers: { incomeMul: 0.96, costMul: 1.25, difficultyBias: 4, caseFlow: 3 }, note: "Setiap hari harus menghasilkan." },
  { id: 64, name: "Operasi Fajar", startMoney: 840, targetMoney: 216000, dayLimit: 34, modifiers: { incomeMul: 0.96, costMul: 1.26, difficultyBias: 4, caseFlow: 3 }, note: "Batas hari panjang, target tinggi." },
  { id: 65, name: "Tekanan Publik", startMoney: 820, targetMoney: 217500, dayLimit: 35, modifiers: { incomeMul: 0.95, costMul: 1.26, difficultyBias: 4, caseFlow: 3 }, note: "Dua pertiga campaign." },
  { id: 66, name: "Kasus Presiden", startMoney: 820, targetMoney: 219000, dayLimit: 35, modifiers: { incomeMul: 0.95, costMul: 1.26, difficultyBias: 4, caseFlow: 3 }, note: "Klien paling penting, target paling tinggi." },
  { id: 67, name: "Bayangan Panjang", startMoney: 800, targetMoney: 220500, dayLimit: 35, modifiers: { incomeMul: 0.95, costMul: 1.27, difficultyBias: 4, caseFlow: 3 }, note: "Tidak ada ruang untuk rekrut berlebihan." },
  { id: 68, name: "Operasi Labirin", startMoney: 800, targetMoney: 222000, dayLimit: 36, modifiers: { incomeMul: 0.95, costMul: 1.27, difficultyBias: 4, caseFlow: 3 }, note: "Rencanakan urutan kasus." },
  { id: 69, name: "Kebenaran Pahit", startMoney: 1480, targetMoney: 223500, dayLimit: 48, modifiers: { incomeMul: 1.02, costMul: 1.28, difficultyBias: 4, caseFlow: 4 }, note: "Kegagalan mahal; seleksi ketat." },
  { id: 70, name: "Gerbang Legenda", startMoney: 780, targetMoney: 225000, dayLimit: 36, modifiers: { incomeMul: 0.94, costMul: 1.28, difficultyBias: 4, caseFlow: 3 }, note: "Level 70: gerbang sepuluh terakhir." },
  { id: 71, name: "Detektif Legendaris", startMoney: 760, targetMoney: 228500, dayLimit: 37, modifiers: { incomeMul: 0.94, costMul: 1.28, difficultyBias: 4, caseFlow: 3 }, note: "Efisiensi maksimal dibutuhkan." },
  { id: 72, name: "Kantor Tanpa Tidur", startMoney: 760, targetMoney: 232000, dayLimit: 37, modifiers: { incomeMul: 0.94, costMul: 1.29, difficultyBias: 4, caseFlow: 3 }, note: "Kasus tak pernah berhenti." },
  { id: 73, name: "Musuh Dalam Selimut", startMoney: 740, targetMoney: 235500, dayLimit: 37, modifiers: { incomeMul: 0.93, costMul: 1.29, difficultyBias: 4, caseFlow: 3 }, note: "Biaya operasional menggerus laba." },
  { id: 74, name: "Operasi Badai", startMoney: 740, targetMoney: 239000, dayLimit: 38, modifiers: { incomeMul: 0.93, costMul: 1.3, difficultyBias: 4, caseFlow: 3 }, note: "Target tinggi dengan modal rendah." },
  { id: 75, name: "Kasus Terakhir?", startMoney: 720, targetMoney: 242500, dayLimit: 38, modifiers: { incomeMul: 0.93, costMul: 1.3, difficultyBias: 5, caseFlow: 3 }, note: "Kasus legendaris; hadiah sangat besar." },
  { id: 76, name: "Agen Bintang", startMoney: 720, targetMoney: 246000, dayLimit: 38, modifiers: { incomeMul: 0.93, costMul: 1.3, difficultyBias: 5, caseFlow: 3 }, note: "Tiga perempat jalan." },
  { id: 77, name: "Konspirasi Kota", startMoney: 900, targetMoney: 249500, dayLimit: 39, modifiers: { incomeMul: 0.92, costMul: 1.31, difficultyBias: 5, caseFlow: 3 }, note: "Syarat kasus di puncak." },
  { id: 78, name: "Operasi Hitam", startMoney: 905, targetMoney: 253000, dayLimit: 39, modifiers: { incomeMul: 0.92, costMul: 1.31, difficultyBias: 5, caseFlow: 3 }, note: "Pilih kasus dengan dua syarat terpenuhi." },
  { id: 79, name: "Saksi Terakhir", startMoney: 910, targetMoney: 256500, dayLimit: 39, modifiers: { incomeMul: 0.92, costMul: 1.32, difficultyBias: 5, caseFlow: 3 }, note: "Tidak ada detektif yang boleh menganggur." },
  { id: 80, name: "Ujian Legenda", startMoney: 915, targetMoney: 260000, dayLimit: 40, modifiers: { incomeMul: 0.92, costMul: 1.32, difficultyBias: 5, caseFlow: 3 }, note: "Level 80: ujian sebelum puncak." },
  { id: 81, name: "Divisi Nol", startMoney: 920, targetMoney: 262000, dayLimit: 40, modifiers: { incomeMul: 0.91, costMul: 1.32, difficultyBias: 5, caseFlow: 3 }, note: "Divisi rahasia dengan sumber daya minim." },
  { id: 82, name: "Kota Tanpa Hukum", startMoney: 925, targetMoney: 264000, dayLimit: 40, modifiers: { incomeMul: 0.91, costMul: 1.33, difficultyBias: 5, caseFlow: 3 }, note: "Kekacauan kasus; tetap fokus target." },
  { id: 83, name: "Jaringan Bayangan", startMoney: 930, targetMoney: 266000, dayLimit: 41, modifiers: { incomeMul: 0.91, costMul: 1.33, difficultyBias: 5, caseFlow: 3 }, note: "Jaringan luas, kas kecil." },
  { id: 84, name: "Operasi Akhir Zaman", startMoney: 935, targetMoney: 268000, dayLimit: 41, modifiers: { incomeMul: 0.91, costMul: 1.34, difficultyBias: 5, caseFlow: 3 }, note: "Target mendekati puncak campaign." },
  { id: 85, name: "Tekanan Total", startMoney: 940, targetMoney: 270000, dayLimit: 41, modifiers: { incomeMul: 0.9, costMul: 1.34, difficultyBias: 5, caseFlow: 3 }, note: "Lima belas level terakhir." },
  { id: 86, name: "Arsip Rahasia", startMoney: 945, targetMoney: 272000, dayLimit: 42, modifiers: { incomeMul: 0.9, costMul: 1.34, difficultyBias: 5, caseFlow: 3 }, note: "Semua mekanik bertemu." },
  { id: 87, name: "Kasus Tanpa Batas", startMoney: 1650, targetMoney: 274000, dayLimit: 52, modifiers: { incomeMul: 0.9, costMul: 1.35, difficultyBias: 5, caseFlow: 4 }, note: "Kasus tak habis; waktu terbatas." },
  { id: 88, name: "Operasi Kiamat", startMoney: 955, targetMoney: 276000, dayLimit: 42, modifiers: { incomeMul: 0.9, costMul: 1.35, difficultyBias: 5, caseFlow: 3 }, note: "Operasi paling berisiko di campaign." },
  { id: 89, name: "Bayangan Terakhir", startMoney: 960, targetMoney: 278000, dayLimit: 43, modifiers: { incomeMul: 0.89, costMul: 1.35, difficultyBias: 5, caseFlow: 3 }, note: "Bertahan hidup sambil mengejar target." },
  { id: 90, name: "Gerbang Tanpa Nama", startMoney: 965, targetMoney: 280000, dayLimit: 43, modifiers: { incomeMul: 0.89, costMul: 1.36, difficultyBias: 5, caseFlow: 3 }, note: "Level 90: sepuluh terakhir." },
  { id: 91, name: "Detektif Agung", startMoney: 970, targetMoney: 283000, dayLimit: 43, modifiers: { incomeMul: 0.89, costMul: 1.36, difficultyBias: 5, caseFlow: 3 }, note: "Hanya strategi terbaik yang lolos." },
  { id: 92, name: "Malam Tanpa Akhir", startMoney: 975, targetMoney: 286000, dayLimit: 44, modifiers: { incomeMul: 0.89, costMul: 1.36, difficultyBias: 5, caseFlow: 3 }, note: "Batas hari hampir tak terasa." },
  { id: 93, name: "Konspirasi Agung", startMoney: 980, targetMoney: 289000, dayLimit: 44, modifiers: { incomeMul: 0.88, costMul: 1.37, difficultyBias: 5, caseFlow: 3 }, note: "Konspirasi terbesar di kota." },
  { id: 94, name: "Operasi Terakhir", startMoney: 985, targetMoney: 292000, dayLimit: 44, modifiers: { incomeMul: 0.88, costMul: 1.37, difficultyBias: 5, caseFlow: 3 }, note: "Semua sumber daya dipertaruhkan." },
  { id: 95, name: "Titik Nol", startMoney: 990, targetMoney: 295000, dayLimit: 45, modifiers: { incomeMul: 0.88, costMul: 1.38, difficultyBias: 5, caseFlow: 3 }, note: "Mulai dari nol, bangun kembali." },
  { id: 96, name: "Warisan Agensi", startMoney: 995, targetMoney: 298000, dayLimit: 45, modifiers: { incomeMul: 0.88, costMul: 1.38, difficultyBias: 5, caseFlow: 3 }, note: "Warisan agensi di pundakmu." },
  { id: 97, name: "Kota Terkunci", startMoney: 1000, targetMoney: 301000, dayLimit: 45, modifiers: { incomeMul: 0.87, costMul: 1.38, difficultyBias: 5, caseFlow: 3 }, note: "Kota terkunci, kasus menumpuk." },
  { id: 98, name: "Kasus Abadi", startMoney: 1005, targetMoney: 304000, dayLimit: 46, modifiers: { incomeMul: 0.87, costMul: 1.39, difficultyBias: 5, caseFlow: 3 }, note: "Kasus abadi sebelum penentuan." },
  { id: 99, name: "Penentuan", startMoney: 1010, targetMoney: 307000, dayLimit: 46, modifiers: { incomeMul: 0.87, costMul: 1.39, difficultyBias: 5, caseFlow: 3 }, note: "Level terakhir sebelum mahkota." },
  { id: 100, name: "Mahkota Detektif", startMoney: 1015, targetMoney: 310000, dayLimit: 48, modifiers: { incomeMul: 0.86, costMul: 1.4, difficultyBias: 5, caseFlow: 3 }, note: "Final campaign: endless 101+ terbuka setelah ini." },
];

const ENDLESS_A: readonly string[] = [
  "Bayangan",
  "Jejak",
  "Berkas",
  "Operasi",
  "Malam",
  "Konspirasi",
  "Arsip",
  "Sindikat",
];
const ENDLESS_B: readonly string[] = [
  "Tak Berujung",
  "Kota Tua",
  "Rahasia",
  "Tanpa Nama",
  "Terakhir",
  "Kabut",
  "Baja",
  "Hitam",
];

function pick(values: readonly string[], rng: () => number): string {
  const index = Math.min(values.length - 1, Math.floor(rng() * values.length));
  return values[index] ?? values[0] ?? "Kasus";
}

/**
 * Level 101+ endless: deterministic from the level number (legacy
 * generateEndlessLevel). The target comes from the reference bot's peak so
 * the scenario always stays winnable.
 */
export function generateEndlessLevel(n: number): DetectiveLevelData {
  const num = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(Number(n) || CAMPAIGN_TOTAL + 1));
  const over = num - CAMPAIGN_TOTAL;
  const rng = mulberry32(hashSeed(num, 101, 7));
  const lastTarget = LEGACY_LEVELS[LEGACY_LEVELS.length - 1]?.targetMoney ?? 0;
  const def: DetectiveLevelData = {
    id: num,
    name: `${pick(ENDLESS_A, rng)} ${pick(ENDLESS_B, rng)} #${over}`,
    startMoney: 1200 + Math.min(1400, over * 25),
    targetMoney: 0,
    dayLimit: 40 + Math.min(30, Math.floor(over / 4)),
    modifiers: {
      incomeMul: Math.max(0.9, 1.06 - over * 0.001),
      costMul: Math.min(1.5, 1.15 + over * 0.002),
      difficultyBias: Math.min(5, 4 + Math.floor(over / 25)),
      caseFlow: 4,
    },
    note: "Endless: skenario dibuat generator deterministik dari nomor level.",
    endless: true,
  };
  const peak = referenceAgencyResult(def).peak;
  const parTarget = Math.floor((peak * 0.6) / 100) * 100;
  const bridgeCap = lastTarget + over * 300;
  const bridge = Math.min(bridgeCap, Math.floor((peak * 0.7) / 100) * 100);
  def.targetMoney = Math.max(def.startMoney + 500, parTarget, bridge);
  return def;
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, Math.ceil(index / 10)));
}

export const detectiveCampaign: LevelCampaign<DetectiveLevelData> = {
  gameId: "detective-empire",
  levels: staticLevels("detective-empire", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `detective-empire-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): DetectiveLevelData {
  return getLevel(detectiveCampaign, index).data;
}
