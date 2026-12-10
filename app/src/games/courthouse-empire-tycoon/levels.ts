/*
 * Campaign data for courthouse-empire-tycoon. Levels 1-100 are the handcrafted
 * LEVELS table from Gaming/courthouse-empire-tycoon.js (extracted verbatim);
 * 101+ reuses the legacy deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import { BASE_INCOME, mulberry32, type CourthouseLevel } from "./logic";

export const COURTHOUSE_LEVELS = 100;

/**
 * Legacy LEVELS tuple:
 * [id, name, startMoney, targetMoney, timeLimitSec, incomeMul, costMul, eventBias, skill, aggression, note]
 */
type LevelSpec = readonly [
  number,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string,
];

const LEVEL_SPECS: readonly LevelSpec[] = [
  [1, "Hari Pertama", 1000, 1200, 30, 1.1, 0.9, 0, 0, 0, "Bangun ruang sidang pertamamu dan capai target uang."],
  [2, "Meja Hakim", 993, 1300, 31, 1.1, 0.9, 0, 0.01, 0.01, "Sel tahanan menambah kapasitas dengan biaya lebih murah."],
  [3, "Berkas Pertama", 986, 1400, 32, 1.09, 0.91, 0, 0.01, 0.02, "Antrian kasus mulai ramai; jangan menunda pembangunan."],
  [4, "Sidang Perdana", 979, 1500, 33, 1.09, 0.91, 0, 0.02, 0.03, "Kasus datang lebih sering; siapkan kapasitas sejak awal."],
  [5, "Anggaran Hemat", 972, 1600, 30, 1.09, 0.92, 1, 0.02, 0.04, "Biaya bangunan turun; manfaatkan untuk ekspansi cepat."],
  [6, "Dua Ruang Sidang", 965, 1750, 35, 1.09, 0.92, 0, 0.03, 0.05, "Dua ruang sidang mempercepat proses kasus."],
  [7, "Kantor Kecil", 958, 1850, 37, 1.08, 0.93, 0, 0.04, 0.06, "Kantor menaikkan reputasi, tetapi target utama tetap uang."],
  [8, "Hari Sepi", 951, 2000, 38, 1.08, 0.93, 0, 0.04, 0.07, "Kasus sedikit; hemat kas dan rencanakan pembelian."],
  [9, "Balai Rakyat", 944, 2150, 39, 1.08, 0.94, 0, 0.05, 0.08, "Target naik; jaga keseimbangan kas dan kapasitas."],
  [10, "Evaluasi Bulan Pertama", 977, 2250, 45, 1.08, 0.94, 0, 0.05, 0.09, "Milestone pertama: buktikan pengadilanmu stabil."],
  [11, "Pengadilan Kota", 960, 2400, 42, 1.07, 0.95, 0, 0.06, 0.1, "Kota tumbuh; kasus makin padat."],
  [12, "Berkas Menumpuk", 953, 2550, 44, 1.07, 0.95, 0, 0.07, 0.11, "Tumpukan berkas butuh sel tahanan tambahan."],
  [13, "Sidang Pagi", 946, 2700, 45, 1.07, 0.95, 0, 0.07, 0.12, "Sesi pagi memberi pemasukan cepat."],
  [14, "Sidang Sore", 938, 2850, 46, 1.07, 0.96, 0, 0.08, 0.13, "Sesi sore menuntut ketahanan kas."],
  [15, "Pekan Sibuk", 931, 2950, 44, 1.06, 0.96, 1, 0.08, 0.14, "Pekan sibuk: kasus melonjak dan pemasukan naik."],
  [16, "Hakim Baru", 924, 3100, 49, 1.06, 0.97, 0, 0.09, 0.15, "Hakim baru mempercepat proses perkara."],
  [17, "Meja Tambahan", 917, 3250, 51, 1.06, 0.97, 0, 0.1, 0.16, "Tambah meja sebelum antrian menumpuk."],
  [18, "Hari Libur Pengadilan", 910, 3400, 52, 1.06, 0.98, 0, 0.1, 0.17, "Libur pengadilan: kasus sepi, waktu tetap berjalan."],
  [19, "Arsip Kota", 903, 3550, 54, 1.05, 0.98, 0, 0.11, 0.18, "Arsip penuh; efisiensi menjadi kunci."],
  [20, "Rapat Anggaran", 936, 3700, 59, 1.05, 0.99, 0, 0.12, 0.19, "Anggaran kota mengetat; bangun dengan bijak."],
  [21, "Distrik Baru", 919, 3850, 61, 1.05, 0.99, 1, 0.12, 0.2, "Distrik sibuk membawa banyak kasus."],
  [22, "Lalu Lintas Berkas", 912, 4000, 63, 1.05, 1, 1, 0.13, 0.21, "Berkas mengalir deras; dahulukan kapasitas."],
  [23, "Sidang Kilat", 905, 4200, 64, 1.04, 1, 1, 0.13, 0.22, "Sidang kilat: waktu ketat, target tinggi."],
  [24, "Jaksa Agresif", 898, 4350, 66, 1.04, 1, 1, 0.14, 0.23, "Jaksa agresif mendorong kasus lebih cepat."],
  [25, "Jam Sibuk", 891, 4500, 63, 1.04, 1.01, 2, 0.15, 0.24, "Jam sibuk: lonjakan kasus besar."],
  [26, "Ruang Sidang Baru", 884, 4650, 69, 1.04, 1.01, 1, 0.15, 0.25, "Ruang sidang baru membuka kapasitas."],
  [27, "Sel Penuh", 877, 4800, 71, 1.03, 1.02, 1, 0.16, 0.26, "Sel tahanan penuh; perluas sekarang."],
  [28, "Shift Malam", 870, 4950, 72, 1.03, 1.02, 1, 0.16, 0.27, "Shift malam butuh stamina kas."],
  [29, "Distrik Emas", 863, 5150, 74, 1.03, 1.03, 1, 0.17, 0.28, "Distrik kaya: target melonjak."],
  [30, "Laporan Bulanan", 896, 5300, 79, 1.03, 1.03, 1, 0.18, 0.29, "Laporan bulanan: tutup dengan surplus."],
  [31, "Pemangkasan Anggaran", 879, 5450, 75, 1, 1.09, 0, 0.18, 0.3, "Anggaran dipangkas; biaya bangunan naik."],
  [32, "Hemat Kertas", 872, 5600, 77, 1, 1.09, 0, 0.19, 0.31, "Hemat operasional dan maksimalkan tiap kasus."],
  [33, "Audit Internal", 865, 5800, 78, 1, 1.1, 0, 0.19, 0.32, "Audit internal menekan pengeluaran."],
  [34, "Gaji Tertunda", 858, 5950, 80, 1, 1.1, 0, 0.2, 0.33, "Kas tipis; jangan salah belanja."],
  [35, "Bantuan Sponsor", 851, 6100, 78, 0.99, 1.1, 1, 0.21, 0.34, "Sponsor masuk: pemasukan ekstra."],
  [36, "Mesin Lama", 844, 6300, 83, 0.99, 1.11, 0, 0.21, 0.35, "Mesin lama memperlambat proses."],
  [37, "Renovasi Mahal", 837, 6450, 85, 0.99, 1.11, 0, 0.22, 0.36, "Renovasi mahal; tunggu momentum yang tepat."],
  [38, "Kasus Kecil", 830, 6600, 87, 0.99, 1.12, 0, 0.22, 0.37, "Kasus sepi; fokus ke target."],
  [39, "Pinjaman Kota", 822, 6800, 89, 0.98, 1.12, 0, 0.23, 0.38, "Pinjaman kota membantu, target tetap menanti."],
  [40, "Neraca Seimbang", 855, 6950, 94, 0.98, 1.13, 0, 0.24, 0.39, "Neraca harus seimbang di akhir chapter."],
  [41, "Gedung Sayap Timur", 838, 7150, 96, 1.05, 1.03, 0, 0.24, 0.4, "Sayap timur dibuka; ekspansi besar."],
  [42, "Ruang Sidang Modern", 831, 7300, 98, 1.05, 1.04, 0, 0.25, 0.41, "Ruang sidang modern lebih efisien."],
  [43, "Lobi Baru", 824, 7450, 99, 1.04, 1.04, 0, 0.25, 0.42, "Lobi baru menarik lebih banyak perkara."],
  [44, "Menara Arsip", 817, 7650, 101, 1.04, 1.05, 0, 0.26, 0.43, "Menara arsip menambah kapasitas."],
  [45, "Peresmian", 810, 7800, 99, 1.04, 1.05, 1, 0.27, 0.44, "Peresmian: lonjakan kasus dan hadiah."],
  [46, "Kantor Hakim", 803, 8000, 105, 1.04, 1.05, 0, 0.27, 0.45, "Kantor hakim menaikkan reputasi."],
  [47, "Koridor Panjang", 796, 8150, 106, 1.03, 1.06, 0, 0.28, 0.46, "Koridor panjang, proses tetap rapi."],
  [48, "Taman Pengadilan", 789, 8350, 108, 1.03, 1.06, 0, 0.28, 0.47, "Taman kecil, antrian tetap harus dikelola."],
  [49, "Gedung Serbaguna", 782, 8500, 110, 1.03, 1.07, 0, 0.29, 0.48, "Gedung serbaguna memberi banyak pilihan."],
  [50, "Setengah Abad", 815, 8700, 116, 1.03, 1.07, 0, 0.3, 0.49, "Level 50: setengah perjalanan campaign!"],
  [51, "Musim Sidang", 798, 8850, 111, 1.01, 1.13, 1, 0.3, 0.51, "Musim sidang dimulai; kasus berlimpah."],
  [52, "Berkas Musiman", 791, 9050, 113, 1.01, 1.13, 1, 0.31, 0.52, "Berkas musiman menumpuk cepat."],
  [53, "Hakim Senior", 784, 9200, 115, 1.01, 1.14, 1, 0.32, 0.53, "Hakim senior mempercepat putusan."],
  [54, "Sidang Terbuka", 777, 9400, 117, 1.01, 1.14, 1, 0.32, 0.54, "Sidang terbuka: publik menuntut hasil."],
  [55, "Puncak Musim", 770, 9550, 115, 1, 1.15, 2, 0.33, 0.55, "Puncak musim: lonjakan besar."],
  [56, "Lembur", 763, 9750, 120, 1, 1.15, 1, 0.33, 0.56, "Lembur: waktu tambahan, kas terus masuk."],
  [57, "Ruang Tunggu", 756, 9900, 122, 1, 1.15, 1, 0.34, 0.57, "Ruang tunggu penuh; perluas layanan."],
  [58, "Sorotan Media", 749, 10100, 124, 1, 1.16, 1, 0.35, 0.58, "Media menyorot; jaga reputasi."],
  [59, "Putusan Akhir", 742, 10300, 126, 0.99, 1.16, 1, 0.35, 0.59, "Putusan akhir musim; target tinggi."],
  [60, "Penutupan Musim", 775, 10450, 132, 0.99, 1.17, 1, 0.36, 0.6, "Tutup musim dengan rekor baru."],
  [61, "Reformasi Birokrasi", 758, 10650, 200, 1.07, 1.09, -1, 0.36, 0.61, "Reformasi: biaya turun, proses lebih ramping."],
  [62, "Digitalisasi", 751, 10850, 203, 1.07, 1.1, -1, 0.37, 0.62, "Digitalisasi mengurangi tumpukan berkas."],
  [63, "e-Court", 743, 11000, 207, 1.06, 1.1, -1, 0.38, 0.63, "Sidang elektronik: kasus lebih sedikit, efisiensi naik."],
  [64, "Satu Pintu", 736, 11200, 209, 1.06, 1.11, -1, 0.38, 0.64, "Layanan satu pintu mempercepat semua."],
  [65, "Hari Efisiensi", 729, 11350, 201, 1.06, 1.11, 0, 0.39, 0.65, "Hari efisiensi: pemasukan per kasus naik."],
  [66, "Hakim Reformis", 722, 11550, 217, 1.06, 1.12, -1, 0.39, 0.66, "Hakim reformis mendorong perubahan."],
  [67, "Arsip Digital", 715, 11750, 223, 1.05, 1.12, -1, 0.4, 0.67, "Arsip digital menghemat ruang."],
  [68, "Penghematan", 708, 11900, 225, 1.05, 1.12, -1, 0.41, 0.68, "Penghematan besar; investasi dengan bijak."],
  [69, "Sidang Sederhana", 701, 12100, 228, 1.05, 1.13, -1, 0.41, 0.69, "Prosedur sederhana, hasil maksimal."],
  [70, "Evaluasi Reformasi", 734, 12300, 232, 1.05, 1.13, -1, 0.42, 0.7, "Evaluasi reformasi: hasil harus terlihat."],
  [71, "Sorotan Publik", 717, 12500, 224, 0.9, 1.26, 1, 0.42, 0.71, "Publik mengawasi; kelola tekanan."],
  [72, "Kasus Kontroversial", 710, 12650, 216, 0.9, 1.26, 1, 0.43, 0.72, "Kasus kontroversial menarik perhatian."],
  [73, "Demo Damai", 703, 12850, 208, 0.9, 1.27, 1, 0.44, 0.73, "Demo damai; antrian bertambah."],
  [74, "Pengadilan Transparan", 696, 13050, 200, 0.9, 1.27, 1, 0.44, 0.74, "Transparansi menaikkan kepercayaan."],
  [75, "Krisis Kepercayaan", 689, 13200, 192, 0.89, 1.28, 2, 0.45, 0.75, "Krisis kepercayaan: kasus melonjak."],
  [76, "Jaksa Khusus", 682, 13400, 184, 0.89, 1.28, 1, 0.45, 0.76, "Jaksa khusus mengejar hasil."],
  [77, "Malam Panjang", 675, 13600, 176, 0.89, 1.29, 1, 0.46, 0.77, "Malam panjang; butuh kapasitas ekstra."],
  [78, "Tekanan Anggaran", 668, 13800, 168, 0.89, 1.29, 1, 0.47, 0.78, "Tekanan anggaran kembali datang."],
  [79, "Putusan Kontroversial", 661, 13950, 160, 0.88, 1.29, 1, 0.47, 0.79, "Putusan sulit; target tetap harus dicapai."],
  [80, "Pemulihan Citra", 694, 14150, 165, 0.88, 1.3, 1, 0.48, 0.8, "Pulihkan citra pengadilan."],
  [81, "Metropolis", 677, 14350, 181, 0.94, 1.26, 0, 0.48, 0.81, "Metropolis: skala baru pengadilan."],
  [82, "Distrik Finansial", 670, 14550, 185, 0.94, 1.27, 0, 0.49, 0.82, "Distrik finansial: kasus bernilai tinggi."],
  [83, "Menara Kaca", 663, 14750, 189, 0.93, 1.27, 0, 0.5, 0.83, "Menara kaca; efisiensi wajib."],
  [84, "Terminal Baru", 656, 14900, 191, 0.93, 1.28, 0, 0.5, 0.84, "Terminal baru memperluas jangkauan."],
  [85, "Sidang Raksasa", 649, 15100, 183, 0.93, 1.28, 1, 0.51, 0.85, "Sidang raksasa dengan banyak pihak."],
  [86, "Kota Tanpa Tidur", 642, 15300, 197, 0.93, 1.29, 0, 0.52, 0.86, "Kota tanpa tidur; kasus nonstop."],
  [87, "Kapasitas Maksimal", 635, 15500, 203, 0.92, 1.29, 0, 0.52, 0.87, "Kapasitas maksimal diuji."],
  [88, "Audit Besar", 627, 15700, 205, 0.92, 1.3, 0, 0.53, 0.88, "Audit besar; jangan boros."],
  [89, "Hakim Agung Kota", 620, 15850, 206, 0.92, 1.3, 0, 0.53, 0.89, "Hakim agung kota: standar tinggi."],
  [90, "Sepuluh Menara", 653, 16050, 208, 0.92, 1.3, 0, 0.54, 0.9, "Sepuluh menara, satu target."],
  [91, "Mahkamah Agung", 636, 16250, 208, 0.93, 1.36, 0, 0.55, 0.91, "Mahkamah Agung: level tertinggi."],
  [92, "Kasasi Pertama", 629, 16450, 210, 0.93, 1.36, 0, 0.55, 0.92, "Kasasi pertama; presisi tinggi."],
  [93, "Berkas Nasional", 622, 16650, 214, 0.93, 1.37, 0, 0.56, 0.93, "Berkas nasional menumpuk."],
  [94, "Sidang Pleno", 615, 16850, 216, 0.93, 1.37, 0, 0.56, 0.94, "Sidang pleno; semua mata tertuju."],
  [95, "Keputusan Besar", 608, 17050, 208, 0.92, 1.38, 1, 0.57, 0.95, "Keputusan besar; lonjakan terakhir."],
  [96, "Hakim Legendaris", 601, 17200, 224, 0.92, 1.38, 0, 0.58, 0.96, "Hakim legendaris; efisiensi puncak."],
  [97, "Ruang Sidang Utama", 594, 17400, 226, 0.92, 1.39, 0, 0.58, 0.97, "Ruang sidang utama; kapasitas penuh."],
  [98, "Malam Putusan", 587, 17600, 230, 0.92, 1.39, 0, 0.59, 0.98, "Malam putusan; waktu menipis."],
  [99, "Puncak Karier", 580, 17800, 234, 0.91, 1.4, 0, 0.59, 0.99, "Puncak karier; hampir selesai."],
  [100, "Mahkamah Emas", 613, 18000, 236, 0.91, 1.4, 0, 0.6, 1, "Level 100: capai target emas dan buka endless!"],
];

function toLevel(spec: LevelSpec): CourthouseLevel {
  const [
    ,
    name,
    startMoney,
    targetMoney,
    timeLimitSec,
    incomeMul,
    costMul,
    eventBias,
    skill,
    aggression,
    note,
  ] = spec;
  return {
    name,
    startMoney,
    targetMoney,
    timeLimitSec,
    modifiers: { incomeMul, costMul, eventBias },
    ai: { skill, aggression },
    note,
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, Math.ceil(index / 10)));
}

const ENDLESS_NAMES_A = ["Mahkamah", "Distrik", "Gedung", "Sidang", "Arsip", "Putusan", "Kota", "Hakim"] as const;
const ENDLESS_NAMES_B = ["Emas", "Baja", "Fajar", "Malam", "Besar", "Baru", "Pusat", "Akhir"] as const;
const ENDLESS_NOTES = [
  "Target par-budget: bangun kapasitas lebih awal, lalu kumpulkan kas.",
  "Kasus acak seeded; jaga antrean agar reputasi tidak jatuh.",
  "Biaya tinggi: beli bangunan hanya saat benar-benar perlu.",
  "Pemasukan besar: kejar target sebelum waktu habis.",
] as const;

function pick<T>(rng: () => number, values: readonly T[]): T {
  if (values.length === 0) throw new Error("pick() from empty list");
  const value = values[Math.min(values.length - 1, Math.floor(rng() * values.length))];
  if (value === undefined) throw new Error("pick() missed");
  return value;
}

/** Endless 101+, ported from the legacy generateEndlessLevel(). Deterministic per level. */
export function generateEndlessLevel(index: number): LevelEnvelope<CourthouseLevel> {
  const num = Math.max(COURTHOUSE_LEVELS + 1, Math.floor(Number(index) || COURTHOUSE_LEVELS + 1));
  const k = num - COURTHOUSE_LEVELS;
  const rng = mulberry32((Math.imul(num, 2654435761) ^ 0x9e3779b9) >>> 0);
  const costMul = +Math.min(1.6, 1.35 + Math.min(0.25, k * 0.0015) + rng() * 0.05).toFixed(2);
  const timeLimitSec = Math.min(320, 270 + Math.floor(k * 0.5) + Math.floor(rng() * 10));
  const startMoney = Math.max(
    Math.ceil(300 * costMul) + 100,
    Math.round(650 - Math.min(150, k * 0.8) + rng() * 60),
  );
  const incomeMul = +Math.max(0.82, 0.94 - Math.min(0.08, k * 0.0005) + rng() * 0.04).toFixed(2);
  const eventBias = Math.floor(rng() * 3);
  const skill = +Math.min(0.9, 0.6 + k * 0.0015 + rng() * 0.02).toFixed(2);
  /* Par-budget konservatif: abaikan bonus eventBias positif dan asumsikan
     kapasitas efektif hanya 4 kasus/hari. Target = 60% dari budget. */
  const avg = Math.max(1.2, 2.5 + Math.min(0, eventBias));
  const est =
    startMoney + Math.max(0, timeLimitSec - 4) * Math.min(4, avg) * BASE_INCOME * incomeMul - 900;
  const floor = 18000 + (k - 1) * 50;
  const targetMoney = Math.max(
    Math.round((startMoney + 600) / 50) * 50,
    Math.min(floor, Math.floor((Math.max(0, est) * 0.6) / 50) * 50),
  );
  return {
    id: `courthouse-empire-tycoon-${num}`,
    index: num,
    difficulty: 10,
    data: {
      name: `${pick(rng, ENDLESS_NAMES_A)} ${pick(rng, ENDLESS_NAMES_B)} #${num}`,
      startMoney,
      targetMoney,
      timeLimitSec,
      modifiers: { incomeMul, costMul, eventBias },
      ai: { skill, aggression: 1 },
      note: `${pick(rng, ENDLESS_NOTES)} Skenario endless seeded.`,
      endless: true,
    },
  };
}

export const courthouseEmpireCampaign: LevelCampaign<CourthouseLevel> = {
  gameId: "courthouse-empire-tycoon",
  levels: staticLevels("courthouse-empire-tycoon", LEVEL_SPECS.map(toLevel), {
    difficulty: difficultyFor,
  }),
  generate: generateEndlessLevel,
};

export function levelConfig(index: number): CourthouseLevel {
  return getLevel(courthouseEmpireCampaign, index).data;
}
