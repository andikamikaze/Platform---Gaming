/*
 * Banking Empire
 * Bangun jaringan bank dan layanan perbankan Anda.
 *
 * Campaign: 100 level handcrafted (data statis di file ini) lalu generator
 * endless untuk level 101+. Progress disimpan di bankingEmpireCampaignV1.
 */
import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "banking-empire",              // harus sama dengan nama file (tanpa .js)
  name: "Banking Empire",
  category: "strategy",              // id kategori
  catLabel: "Strategy",              // label tampil di kartu
  desc: "Bangun jaringan bank dan layanan perbankan Anda. Kelola cabang, suku bunga, dan reputasi untuk mendominasi pasar keuangan dalam 365 hari.",
  bg: ["#1e3a8a", "#3b82f6"],        // Warna tema biru perbankan
  bestKey: "bankingEmpireBest",      // localStorage key skor terbaik (mode online/free play)
};

/* ================================================================
 * KONSTANTA EKONOMI
 * ================================================================ */
const BRANCH_COST = 500000;
const MARKETING_COST = 100000;
const BRANCH_CAPACITY = 500;
const OPERATING_COST_PER_BRANCH = 50000;
const DAILY_WIN_DAY = 365;

const INITIAL_STATE = {
  money: 1000000,
  branches: 1,
  interestRate: 5, // dalam persen
  reputation: 50,  // 0 - 100
  customers: 100,
  day: 1,
  gameOver: false,
  win: false,
  message: "Selamat datang di Banking Empire! Mulai dengan 1 cabang dan Rp 1.000.000."
};

const NEUTRAL_PARAMS = Object.freeze({
  revenueMul: 1,
  costMul: 1,
  growthMul: 1,
  eventChance: 0.15,
  eventSeverity: 1,
});

/* ================================================================
 * CAMPAIGN · 100 level handcrafted + endless 101+
 * ================================================================ */
const CAMPAIGN_KEY = "bankingEmpireCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_TOTAL = 100;
const LEGACY_BEST_KEY = "bankingEmpireBest";

/*
 * Shape level:
 * { id, name, startCapital, targetMoney, dayLimit,
 *   ai: { skill, aggression }, objective, modifiers, seed, note }
 *
 * `ai.skill` menaikkan tekanan pasar (pertumbuhan nasabah turun, skandal lebih
 * besar, bonus lebih besar) dan `ai.aggression` menaikkan persaingan margin
 * serta frekuensi event. `modifiers` mengatur pendapatan, biaya, pertumbuhan.
 *
 * Setiap targetMoney divalidasi oleh referenceBotResult(): target <= 75% hasil
 * bot referensi (lihat harness di bawah), sehingga level pasti bisa diselesaikan.
 */
export const LEVELS = [
  { id:   1, name: "Cabang Pertama", startCapital: 1000000, targetMoney: 70040000, dayLimit: 30, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 70.040.000 dalam 30 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.01, growthMul: 1 }, seed: 2654435761, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +1%." },
  { id:   2, name: "Meja Teller", startCapital: 996000, targetMoney: 72780000, dayLimit: 30, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 72.780.000 dalam 30 hari tanpa bangkrut.", modifiers: { revenueMul: 0.97, costMul: 1.01, growthMul: 1 }, seed: 1013904226, note: "Rival level 1/5 (agresi 1/5): pendapatan -3%, biaya +1%." },
  { id:   3, name: "Kasir Ramah", startCapital: 992000, targetMoney: 84010000, dayLimit: 31, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 84.010.000 dalam 31 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.04, growthMul: 1 }, seed: 3668339987, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +4%." },
  { id:   4, name: "Deposito Perdana", startCapital: 988000, targetMoney: 90730000, dayLimit: 32, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 90.730.000 dalam 32 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.01, growthMul: 0.97 }, seed: 2027808452, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +1%, pertumbuhan -3%." },
  { id:   5, name: "Kredit Mikro", startCapital: 984000, targetMoney: 96430000, dayLimit: 32, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 96.430.000 dalam 32 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.01, growthMul: 1 }, seed: 387276917, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +1%." },
  { id:   6, name: "Antrean Pagi", startCapital: 980000, targetMoney: 117720000, dayLimit: 34, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 117.720.000 dalam 34 hari tanpa bangkrut.", modifiers: { revenueMul: 0.97, costMul: 1.01, growthMul: 1 }, seed: 3041712678, note: "Rival level 1/5 (agresi 1/5): pendapatan -3%, biaya +1%." },
  { id:   7, name: "Buku Besar", startCapital: 976000, targetMoney: 138890000, dayLimit: 35, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 138.890.000 dalam 35 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.04, growthMul: 1 }, seed: 1401181143, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +4%." },
  { id:   8, name: "Brankas Kecil", startCapital: 972000, targetMoney: 143680000, dayLimit: 36, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 143.680.000 dalam 36 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.01, growthMul: 0.97 }, seed: 4055616904, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +1%, pertumbuhan -3%." },
  { id:   9, name: "Nasabah Setia", startCapital: 968000, targetMoney: 176750000, dayLimit: 37, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 176.750.000 dalam 37 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.01, growthMul: 1 }, seed: 2415085369, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +1%." },
  { id:  10, name: "Bunga Bersaing", startCapital: 964000, targetMoney: 230310000, dayLimit: 40, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 230.310.000 dalam 40 hari tanpa bangkrut.", modifiers: { revenueMul: 0.97, costMul: 1.01, growthMul: 1 }, seed: 774553834, note: "Rival level 1/5 (agresi 1/5): pendapatan -3%, biaya +1%." },
  { id:  11, name: "Pasar Kampung", startCapital: 960000, targetMoney: 239020000, dayLimit: 40, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 239.020.000 dalam 40 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.04, growthMul: 1 }, seed: 3428989595, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +4%." },
  { id:  12, name: "Dua Cabang", startCapital: 956000, targetMoney: 256050000, dayLimit: 41, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 256.050.000 dalam 41 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.01, growthMul: 0.97 }, seed: 1788458060, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +1%, pertumbuhan -3%." },
  { id:  13, name: "Promosi Perdana", startCapital: 952000, targetMoney: 265340000, dayLimit: 41, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 265.340.000 dalam 41 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.01, growthMul: 1 }, seed: 147926525, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +1%." },
  { id:  14, name: "Audit Pertama", startCapital: 948000, targetMoney: 283010000, dayLimit: 42, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 283.010.000 dalam 42 hari tanpa bangkrut.", modifiers: { revenueMul: 0.97, costMul: 1.01, growthMul: 1 }, seed: 2802362286, note: "Rival level 1/5 (agresi 1/5): pendapatan -3%, biaya +1%." },
  { id:  15, name: "Modal Tipis", startCapital: 944000, targetMoney: 290580000, dayLimit: 42, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 290.580.000 dalam 42 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.04, growthMul: 1 }, seed: 1161830751, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +4%." },
  { id:  16, name: "Reputasi Awal", startCapital: 940000, targetMoney: 308380000, dayLimit: 43, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 308.380.000 dalam 43 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.01, growthMul: 0.97 }, seed: 3816266512, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +1%, pertumbuhan -3%." },
  { id:  17, name: "Pinjaman Lancar", startCapital: 936000, targetMoney: 346710000, dayLimit: 44, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 346.710.000 dalam 44 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.01, growthMul: 1 }, seed: 2175734977, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +1%." },
  { id:  18, name: "Kas Bersih", startCapital: 932000, targetMoney: 367960000, dayLimit: 45, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 367.960.000 dalam 45 hari tanpa bangkrut.", modifiers: { revenueMul: 0.97, costMul: 1.01, growthMul: 1 }, seed: 535203442, note: "Rival level 1/5 (agresi 1/5): pendapatan -3%, biaya +1%." },
  { id:  19, name: "Hari Sibuk", startCapital: 928000, targetMoney: 405440000, dayLimit: 46, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 405.440.000 dalam 46 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.04, growthMul: 1 }, seed: 3189639203, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +4%." },
  { id:  20, name: "Ujian Rintis", startCapital: 924000, targetMoney: 494240000, dayLimit: 49, ai: { skill: 1, aggression: 1 }, objective: "Capai kekayaan Rp 494.240.000 dalam 49 hari tanpa bangkrut.", modifiers: { revenueMul: 0.99, costMul: 1.01, growthMul: 0.97 }, seed: 1549107668, note: "Rival level 1/5 (agresi 1/5): pendapatan -1%, biaya +1%, pertumbuhan -3%." },
  { id:  21, name: "Kota Kecil", startCapital: 920000, targetMoney: 525370000, dayLimit: 51, ai: { skill: 2, aggression: 1 }, objective: "Capai kekayaan Rp 525.370.000 dalam 51 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.06, growthMul: 0.97 }, seed: 4203543429, note: "Rival level 2/5 (agresi 1/5): pendapatan -4%, biaya +6%, pertumbuhan -4%." },
  { id:  22, name: "Jaringan Lokal", startCapital: 916000, targetMoney: 549660000, dayLimit: 52, ai: { skill: 2, aggression: 1 }, objective: "Capai kekayaan Rp 549.660.000 dalam 52 hari tanpa bangkrut.", modifiers: { revenueMul: 0.94, costMul: 1.06, growthMul: 0.97 }, seed: 2563011894, note: "Rival level 2/5 (agresi 1/5): pendapatan -6%, biaya +6%, pertumbuhan -4%." },
  { id:  23, name: "Mitra Koperasi", startCapital: 912000, targetMoney: 561680000, dayLimit: 52, ai: { skill: 2, aggression: 1 }, objective: "Capai kekayaan Rp 561.680.000 dalam 52 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.09, growthMul: 0.97 }, seed: 922480359, note: "Rival level 2/5 (agresi 1/5): pendapatan -4%, biaya +9%, pertumbuhan -4%." },
  { id:  24, name: "Kredit Usaha", startCapital: 908000, targetMoney: 589860000, dayLimit: 53, ai: { skill: 2, aggression: 1 }, objective: "Capai kekayaan Rp 589.860.000 dalam 53 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.06, growthMul: 0.94 }, seed: 3576916120, note: "Rival level 2/5 (agresi 1/5): pendapatan -4%, biaya +6%, pertumbuhan -7%." },
  { id:  25, name: "Cabang Ketiga", startCapital: 904000, targetMoney: 600100000, dayLimit: 53, ai: { skill: 2, aggression: 1 }, objective: "Capai kekayaan Rp 600.100.000 dalam 53 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.06, growthMul: 0.97 }, seed: 1936384585, note: "Rival level 2/5 (agresi 1/5): pendapatan -4%, biaya +6%, pertumbuhan -4%." },
  { id:  26, name: "Arus Kas", startCapital: 900000, targetMoney: 620690000, dayLimit: 54, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 620.690.000 dalam 54 hari tanpa bangkrut.", modifiers: { revenueMul: 0.94, costMul: 1.06, growthMul: 0.97 }, seed: 295853050, note: "Rival level 2/5 (agresi 2/5): pendapatan -7%, biaya +6%, pertumbuhan -4%." },
  { id:  27, name: "Kantor Kas", startCapital: 896000, targetMoney: 635320000, dayLimit: 54, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 635.320.000 dalam 54 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.09, growthMul: 0.97 }, seed: 2950288811, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +9%, pertumbuhan -4%." },
  { id:  28, name: "Nasabah Korporat", startCapital: 892000, targetMoney: 664240000, dayLimit: 55, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 664.240.000 dalam 55 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.06, growthMul: 0.94 }, seed: 1309757276, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +6%, pertumbuhan -7%." },
  { id:  29, name: "Perang Bunga", startCapital: 888000, targetMoney: 677180000, dayLimit: 55, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 677.180.000 dalam 55 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.06, growthMul: 0.97 }, seed: 3964193037, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +6%, pertumbuhan -4%." },
  { id:  30, name: "Skandal Kecil", startCapital: 884000, targetMoney: 786950000, dayLimit: 58, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 786.950.000 dalam 58 hari tanpa bangkrut.", modifiers: { revenueMul: 0.94, costMul: 1.06, growthMul: 0.97 }, seed: 2323661502, note: "Rival level 2/5 (agresi 2/5): pendapatan -7%, biaya +6%, pertumbuhan -4%." },
  { id:  31, name: "Pemulihan", startCapital: 880000, targetMoney: 803760000, dayLimit: 58, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 803.760.000 dalam 58 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.09, growthMul: 0.97 }, seed: 683129967, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +9%, pertumbuhan -4%." },
  { id:  32, name: "Obligasi Daerah", startCapital: 876000, targetMoney: 840970000, dayLimit: 59, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 840.970.000 dalam 59 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.06, growthMul: 0.94 }, seed: 3337565728, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +6%, pertumbuhan -7%." },
  { id:  33, name: "Pasar Modal", startCapital: 872000, targetMoney: 854960000, dayLimit: 59, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 854.960.000 dalam 59 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.06, growthMul: 0.97 }, seed: 1697034193, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +6%, pertumbuhan -4%." },
  { id:  34, name: "Tiga Wilayah", startCapital: 868000, targetMoney: 881400000, dayLimit: 60, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 881.400.000 dalam 60 hari tanpa bangkrut.", modifiers: { revenueMul: 0.94, costMul: 1.06, growthMul: 0.97 }, seed: 56502658, note: "Rival level 2/5 (agresi 2/5): pendapatan -7%, biaya +6%, pertumbuhan -4%." },
  { id:  35, name: "Likuiditas", startCapital: 864000, targetMoney: 902890000, dayLimit: 60, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 902.890.000 dalam 60 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.09, growthMul: 0.97 }, seed: 2710938419, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +9%, pertumbuhan -4%." },
  { id:  36, name: "Ekspansi Cepat", startCapital: 860000, targetMoney: 939680000, dayLimit: 61, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 939.680.000 dalam 61 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.06, growthMul: 0.94 }, seed: 1070406884, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +6%, pertumbuhan -7%." },
  { id:  37, name: "Manajer Baru", startCapital: 856000, targetMoney: 1001000000, dayLimit: 62, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 1.001.000.000 dalam 62 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.06, growthMul: 0.97 }, seed: 3724842645, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +6%, pertumbuhan -4%." },
  { id:  38, name: "Rapat Direksi", startCapital: 852000, targetMoney: 1026770000, dayLimit: 63, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 1.026.770.000 dalam 63 hari tanpa bangkrut.", modifiers: { revenueMul: 0.94, costMul: 1.06, growthMul: 0.97 }, seed: 2084311110, note: "Rival level 2/5 (agresi 2/5): pendapatan -7%, biaya +6%, pertumbuhan -4%." },
  { id:  39, name: "Laba Kuartal", startCapital: 848000, targetMoney: 1106730000, dayLimit: 64, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 1.106.730.000 dalam 64 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.09, growthMul: 0.97 }, seed: 443779575, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +9%, pertumbuhan -4%." },
  { id:  40, name: "Ujian Wilayah", startCapital: 844000, targetMoney: 1260980000, dayLimit: 67, ai: { skill: 2, aggression: 2 }, objective: "Capai kekayaan Rp 1.260.980.000 dalam 67 hari tanpa bangkrut.", modifiers: { revenueMul: 0.96, costMul: 1.06, growthMul: 0.94 }, seed: 3098215336, note: "Rival level 2/5 (agresi 2/5): pendapatan -5%, biaya +6%, pertumbuhan -7%." },
  { id:  41, name: "Bank Regional", startCapital: 840000, targetMoney: 1269000000, dayLimit: 68, ai: { skill: 3, aggression: 2 }, objective: "Capai kekayaan Rp 1.269.000.000 dalam 68 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.11, growthMul: 0.94 }, seed: 1457683801, note: "Rival level 3/5 (agresi 2/5): pendapatan -8%, biaya +11%, pertumbuhan -9%." },
  { id:  42, name: "Jaringan Antar Kota", startCapital: 836000, targetMoney: 1314770000, dayLimit: 70, ai: { skill: 3, aggression: 2 }, objective: "Capai kekayaan Rp 1.314.770.000 dalam 70 hari tanpa bangkrut.", modifiers: { revenueMul: 0.91, costMul: 1.11, growthMul: 0.94 }, seed: 4112119562, note: "Rival level 3/5 (agresi 2/5): pendapatan -10%, biaya +11%, pertumbuhan -9%." },
  { id:  43, name: "Investasi Gedung", startCapital: 832000, targetMoney: 1345360000, dayLimit: 70, ai: { skill: 3, aggression: 2 }, objective: "Capai kekayaan Rp 1.345.360.000 dalam 70 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.14, growthMul: 0.94 }, seed: 2471588027, note: "Rival level 3/5 (agresi 2/5): pendapatan -8%, biaya +14%, pertumbuhan -9%." },
  { id:  44, name: "Tim Kredit", startCapital: 828000, targetMoney: 1394560000, dayLimit: 71, ai: { skill: 3, aggression: 2 }, objective: "Capai kekayaan Rp 1.394.560.000 dalam 71 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.11, growthMul: 0.91 }, seed: 831056492, note: "Rival level 3/5 (agresi 2/5): pendapatan -8%, biaya +11%, pertumbuhan -12%." },
  { id:  45, name: "Reputasi Nasional", startCapital: 824000, targetMoney: 1408650000, dayLimit: 71, ai: { skill: 3, aggression: 2 }, objective: "Capai kekayaan Rp 1.408.650.000 dalam 71 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.11, growthMul: 0.94 }, seed: 3485492253, note: "Rival level 3/5 (agresi 2/5): pendapatan -8%, biaya +11%, pertumbuhan -9%." },
  { id:  46, name: "Krisis Likuiditas", startCapital: 820000, targetMoney: 1438390000, dayLimit: 72, ai: { skill: 3, aggression: 2 }, objective: "Capai kekayaan Rp 1.438.390.000 dalam 72 hari tanpa bangkrut.", modifiers: { revenueMul: 0.91, costMul: 1.11, growthMul: 0.94 }, seed: 1844960718, note: "Rival level 3/5 (agresi 2/5): pendapatan -10%, biaya +11%, pertumbuhan -9%." },
  { id:  47, name: "Akuisisi Kecil", startCapital: 816000, targetMoney: 1464080000, dayLimit: 72, ai: { skill: 3, aggression: 2 }, objective: "Capai kekayaan Rp 1.464.080.000 dalam 72 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.14, growthMul: 0.94 }, seed: 204429183, note: "Rival level 3/5 (agresi 2/5): pendapatan -8%, biaya +14%, pertumbuhan -9%." },
  { id:  48, name: "Kantor Pusat", startCapital: 812000, targetMoney: 1523590000, dayLimit: 73, ai: { skill: 3, aggression: 2 }, objective: "Capai kekayaan Rp 1.523.590.000 dalam 73 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.11, growthMul: 0.91 }, seed: 2858864944, note: "Rival level 3/5 (agresi 2/5): pendapatan -8%, biaya +11%, pertumbuhan -12%." },
  { id:  49, name: "Produk Digital", startCapital: 808000, targetMoney: 1583810000, dayLimit: 73, ai: { skill: 3, aggression: 2 }, objective: "Capai kekayaan Rp 1.583.810.000 dalam 73 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.11, growthMul: 0.94 }, seed: 1218333409, note: "Rival level 3/5 (agresi 2/5): pendapatan -8%, biaya +11%, pertumbuhan -9%." },
  { id:  50, name: "Setengah Jalan", startCapital: 804000, targetMoney: 1691500000, dayLimit: 76, ai: { skill: 3, aggression: 2 }, objective: "Capai kekayaan Rp 1.691.500.000 dalam 76 hari tanpa bangkrut.", modifiers: { revenueMul: 0.91, costMul: 1.11, growthMul: 0.94 }, seed: 3872769170, note: "Rival level 3/5 (agresi 2/5): pendapatan -10%, biaya +11%, pertumbuhan -9%." },
  { id:  51, name: "Modal Asing", startCapital: 800000, targetMoney: 1706330000, dayLimit: 76, ai: { skill: 3, aggression: 3 }, objective: "Capai kekayaan Rp 1.706.330.000 dalam 76 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.14, growthMul: 0.94 }, seed: 2232237635, note: "Rival level 3/5 (agresi 3/5): pendapatan -9%, biaya +14%, pertumbuhan -9%." },
  { id:  52, name: "Bursa Efek", startCapital: 796000, targetMoney: 1719840000, dayLimit: 77, ai: { skill: 3, aggression: 3 }, objective: "Capai kekayaan Rp 1.719.840.000 dalam 77 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.11, growthMul: 0.91 }, seed: 591706100, note: "Rival level 3/5 (agresi 3/5): pendapatan -9%, biaya +11%, pertumbuhan -12%." },
  { id:  53, name: "Tekanan Regulator", startCapital: 792000, targetMoney: 1723220000, dayLimit: 76, ai: { skill: 3, aggression: 3 }, objective: "Capai kekayaan Rp 1.723.220.000 dalam 76 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.11, growthMul: 0.94 }, seed: 3246141861, note: "Rival level 3/5 (agresi 3/5): pendapatan -9%, biaya +11%, pertumbuhan -9%." },
  { id:  54, name: "Divisi Kepatuhan", startCapital: 788000, targetMoney: 1752610000, dayLimit: 77, ai: { skill: 3, aggression: 3 }, objective: "Capai kekayaan Rp 1.752.610.000 dalam 77 hari tanpa bangkrut.", modifiers: { revenueMul: 0.91, costMul: 1.11, growthMul: 0.94 }, seed: 1605610326, note: "Rival level 3/5 (agresi 3/5): pendapatan -11%, biaya +11%, pertumbuhan -9%." },
  { id:  55, name: "Nasabah Prioritas", startCapital: 784000, targetMoney: 1795120000, dayLimit: 77, ai: { skill: 3, aggression: 3 }, objective: "Capai kekayaan Rp 1.795.120.000 dalam 77 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.14, growthMul: 0.94 }, seed: 4260046087, note: "Rival level 3/5 (agresi 3/5): pendapatan -9%, biaya +14%, pertumbuhan -9%." },
  { id:  56, name: "Perang Bunga II", startCapital: 780000, targetMoney: 1859540000, dayLimit: 79, ai: { skill: 3, aggression: 3 }, objective: "Capai kekayaan Rp 1.859.540.000 dalam 79 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.11, growthMul: 0.91 }, seed: 2619514552, note: "Rival level 3/5 (agresi 3/5): pendapatan -9%, biaya +11%, pertumbuhan -12%." },
  { id:  57, name: "Restrukturisasi", startCapital: 776000, targetMoney: 2060800000, dayLimit: 80, ai: { skill: 3, aggression: 3 }, objective: "Capai kekayaan Rp 2.060.800.000 dalam 80 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.11, growthMul: 0.94 }, seed: 978983017, note: "Rival level 3/5 (agresi 3/5): pendapatan -9%, biaya +11%, pertumbuhan -9%." },
  { id:  58, name: "Laba Rekor", startCapital: 772000, targetMoney: 2087920000, dayLimit: 81, ai: { skill: 3, aggression: 3 }, objective: "Capai kekayaan Rp 2.087.920.000 dalam 81 hari tanpa bangkrut.", modifiers: { revenueMul: 0.91, costMul: 1.11, growthMul: 0.94 }, seed: 3633418778, note: "Rival level 3/5 (agresi 3/5): pendapatan -11%, biaya +11%, pertumbuhan -9%." },
  { id:  59, name: "Pemeringkatan", startCapital: 768000, targetMoney: 2150050000, dayLimit: 82, ai: { skill: 3, aggression: 3 }, objective: "Capai kekayaan Rp 2.150.050.000 dalam 82 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.14, growthMul: 0.94 }, seed: 1992887243, note: "Rival level 3/5 (agresi 3/5): pendapatan -9%, biaya +14%, pertumbuhan -9%." },
  { id:  60, name: "Ujian Regional", startCapital: 764000, targetMoney: 2309380000, dayLimit: 85, ai: { skill: 3, aggression: 3 }, objective: "Capai kekayaan Rp 2.309.380.000 dalam 85 hari tanpa bangkrut.", modifiers: { revenueMul: 0.93, costMul: 1.11, growthMul: 0.91 }, seed: 352355708, note: "Rival level 3/5 (agresi 3/5): pendapatan -9%, biaya +11%, pertumbuhan -12%." },
  { id:  61, name: "Bank Nasional", startCapital: 760000, targetMoney: 2374620000, dayLimit: 87, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.374.620.000 dalam 87 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.16, growthMul: 0.91 }, seed: 3006791469, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +16%, pertumbuhan -13%." },
  { id:  62, name: "Jaringan ATM", startCapital: 756000, targetMoney: 2399540000, dayLimit: 88, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.399.540.000 dalam 88 hari tanpa bangkrut.", modifiers: { revenueMul: 0.88, costMul: 1.16, growthMul: 0.91 }, seed: 1366259934, note: "Rival level 4/5 (agresi 3/5): pendapatan -14%, biaya +16%, pertumbuhan -13%." },
  { id:  63, name: "Kartu Kredit", startCapital: 752000, targetMoney: 2456760000, dayLimit: 88, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.456.760.000 dalam 88 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.19, growthMul: 0.91 }, seed: 4020695695, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +19%, pertumbuhan -13%." },
  { id:  64, name: "Wealth Management", startCapital: 748000, targetMoney: 2456970000, dayLimit: 88, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.456.970.000 dalam 88 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.16, growthMul: 0.88 }, seed: 2380164160, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +16%, pertumbuhan -16%." },
  { id:  65, name: "Konglomerasi", startCapital: 744000, targetMoney: 2471940000, dayLimit: 88, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.471.940.000 dalam 88 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.16, growthMul: 0.91 }, seed: 739632625, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +16%, pertumbuhan -13%." },
  { id:  66, name: "Krisis Ekonomi", startCapital: 740000, targetMoney: 2495900000, dayLimit: 89, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.495.900.000 dalam 89 hari tanpa bangkrut.", modifiers: { revenueMul: 0.88, costMul: 1.16, growthMul: 0.91 }, seed: 3394068386, note: "Rival level 4/5 (agresi 3/5): pendapatan -14%, biaya +16%, pertumbuhan -13%." },
  { id:  67, name: "Bailout", startCapital: 736000, targetMoney: 2556300000, dayLimit: 89, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.556.300.000 dalam 89 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.19, growthMul: 0.91 }, seed: 1753536851, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +19%, pertumbuhan -13%." },
  { id:  68, name: "Merger Strategis", startCapital: 732000, targetMoney: 2633300000, dayLimit: 90, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.633.300.000 dalam 90 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.16, growthMul: 0.88 }, seed: 113005316, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +16%, pertumbuhan -16%." },
  { id:  69, name: "Bank Sentral", startCapital: 728000, targetMoney: 2729970000, dayLimit: 91, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.729.970.000 dalam 91 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.16, growthMul: 0.91 }, seed: 2767441077, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +16%, pertumbuhan -13%." },
  { id:  70, name: "Tujuh Puluh", startCapital: 724000, targetMoney: 2918080000, dayLimit: 94, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.918.080.000 dalam 94 hari tanpa bangkrut.", modifiers: { revenueMul: 0.88, costMul: 1.16, growthMul: 0.91 }, seed: 1126909542, note: "Rival level 4/5 (agresi 3/5): pendapatan -14%, biaya +16%, pertumbuhan -13%." },
  { id:  71, name: "Digital Banking", startCapital: 720000, targetMoney: 2988060000, dayLimit: 94, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 2.988.060.000 dalam 94 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.19, growthMul: 0.91 }, seed: 3781345303, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +19%, pertumbuhan -13%." },
  { id:  72, name: "Keamanan Siber", startCapital: 716000, targetMoney: 3073050000, dayLimit: 95, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 3.073.050.000 dalam 95 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.16, growthMul: 0.88 }, seed: 2140813768, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +16%, pertumbuhan -16%." },
  { id:  73, name: "Pinjaman Sindikasi", startCapital: 712000, targetMoney: 3092280000, dayLimit: 95, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 3.092.280.000 dalam 95 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.16, growthMul: 0.91 }, seed: 500282233, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +16%, pertumbuhan -13%." },
  { id:  74, name: "Risiko Pasar", startCapital: 708000, targetMoney: 3099560000, dayLimit: 96, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 3.099.560.000 dalam 96 hari tanpa bangkrut.", modifiers: { revenueMul: 0.88, costMul: 1.16, growthMul: 0.91 }, seed: 3154717994, note: "Rival level 4/5 (agresi 3/5): pendapatan -14%, biaya +16%, pertumbuhan -13%." },
  { id:  75, name: "Ekspansi Agresif", startCapital: 704000, targetMoney: 3104600000, dayLimit: 96, ai: { skill: 4, aggression: 3 }, objective: "Capai kekayaan Rp 3.104.600.000 dalam 96 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.19, growthMul: 0.91 }, seed: 1514186459, note: "Rival level 4/5 (agresi 3/5): pendapatan -12%, biaya +19%, pertumbuhan -13%." },
  { id:  76, name: "Tekanan Politik", startCapital: 700000, targetMoney: 3239770000, dayLimit: 97, ai: { skill: 4, aggression: 4 }, objective: "Capai kekayaan Rp 3.239.770.000 dalam 97 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.16, growthMul: 0.88 }, seed: 4168622220, note: "Rival level 4/5 (agresi 4/5): pendapatan -13%, biaya +16%, pertumbuhan -16%." },
  { id:  77, name: "Rating AAA", startCapital: 696000, targetMoney: 3345170000, dayLimit: 98, ai: { skill: 4, aggression: 4 }, objective: "Capai kekayaan Rp 3.345.170.000 dalam 98 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.16, growthMul: 0.91 }, seed: 2528090685, note: "Rival level 4/5 (agresi 4/5): pendapatan -13%, biaya +16%, pertumbuhan -13%." },
  { id:  78, name: "Pemimpin Pasar", startCapital: 692000, targetMoney: 3367550000, dayLimit: 99, ai: { skill: 4, aggression: 4 }, objective: "Capai kekayaan Rp 3.367.550.000 dalam 99 hari tanpa bangkrut.", modifiers: { revenueMul: 0.88, costMul: 1.16, growthMul: 0.91 }, seed: 887559150, note: "Rival level 4/5 (agresi 4/5): pendapatan -15%, biaya +16%, pertumbuhan -13%." },
  { id:  79, name: "Inovasi Fintech", startCapital: 688000, targetMoney: 3540380000, dayLimit: 100, ai: { skill: 4, aggression: 4 }, objective: "Capai kekayaan Rp 3.540.380.000 dalam 100 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.19, growthMul: 0.91 }, seed: 3541994911, note: "Rival level 4/5 (agresi 4/5): pendapatan -13%, biaya +19%, pertumbuhan -13%." },
  { id:  80, name: "Ujian Nasional", startCapital: 684000, targetMoney: 3822410000, dayLimit: 103, ai: { skill: 4, aggression: 4 }, objective: "Capai kekayaan Rp 3.822.410.000 dalam 103 hari tanpa bangkrut.", modifiers: { revenueMul: 0.9, costMul: 1.16, growthMul: 0.88 }, seed: 1901463376, note: "Rival level 4/5 (agresi 4/5): pendapatan -13%, biaya +16%, pertumbuhan -16%." },
  { id:  81, name: "Bank Global", startCapital: 680000, targetMoney: 3887730000, dayLimit: 106, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 3.887.730.000 dalam 106 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.21, growthMul: 0.88 }, seed: 260931841, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +21%, pertumbuhan -17%." },
  { id:  82, name: "Kantor Luar Negeri", startCapital: 676000, targetMoney: 3895120000, dayLimit: 107, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 3.895.120.000 dalam 107 hari tanpa bangkrut.", modifiers: { revenueMul: 0.85, costMul: 1.21, growthMul: 0.88 }, seed: 2915367602, note: "Rival level 5/5 (agresi 4/5): pendapatan -18%, biaya +21%, pertumbuhan -17%." },
  { id:  83, name: "Valuta Asing", startCapital: 672000, targetMoney: 3904350000, dayLimit: 106, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 3.904.350.000 dalam 106 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.24, growthMul: 0.88 }, seed: 1274836067, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +24%, pertumbuhan -17%." },
  { id:  84, name: "Obligasi Global", startCapital: 668000, targetMoney: 3904880000, dayLimit: 106, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 3.904.880.000 dalam 106 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.21, growthMul: 0.85 }, seed: 3929271828, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +21%, pertumbuhan -20%." },
  { id:  85, name: "Pusat Keuangan", startCapital: 664000, targetMoney: 3924330000, dayLimit: 106, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 3.924.330.000 dalam 106 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.21, growthMul: 0.88 }, seed: 2288740293, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +21%, pertumbuhan -17%." },
  { id:  86, name: "Krisis Dunia", startCapital: 660000, targetMoney: 3934730000, dayLimit: 108, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 3.934.730.000 dalam 108 hari tanpa bangkrut.", modifiers: { revenueMul: 0.85, costMul: 1.21, growthMul: 0.88 }, seed: 648208758, note: "Rival level 5/5 (agresi 4/5): pendapatan -18%, biaya +21%, pertumbuhan -17%." },
  { id:  87, name: "Sanering", startCapital: 656000, targetMoney: 4031930000, dayLimit: 107, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 4.031.930.000 dalam 107 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.24, growthMul: 0.88 }, seed: 3302644519, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +24%, pertumbuhan -17%." },
  { id:  88, name: "Rekapitalisasi", startCapital: 652000, targetMoney: 4132380000, dayLimit: 108, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 4.132.380.000 dalam 108 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.21, growthMul: 0.85 }, seed: 1662112984, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +21%, pertumbuhan -20%." },
  { id:  89, name: "Dominasi Pasar", startCapital: 648000, targetMoney: 4156810000, dayLimit: 109, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 4.156.810.000 dalam 109 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.21, growthMul: 0.88 }, seed: 21581449, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +21%, pertumbuhan -17%." },
  { id:  90, name: "Sembilan Puluh", startCapital: 644000, targetMoney: 4460750000, dayLimit: 112, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 4.460.750.000 dalam 112 hari tanpa bangkrut.", modifiers: { revenueMul: 0.85, costMul: 1.21, growthMul: 0.88 }, seed: 2676017210, note: "Rival level 5/5 (agresi 4/5): pendapatan -18%, biaya +21%, pertumbuhan -17%." },
  { id:  91, name: "Kekaisaran Keuangan", startCapital: 640000, targetMoney: 4466090000, dayLimit: 111, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 4.466.090.000 dalam 111 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.24, growthMul: 0.88 }, seed: 1035485675, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +24%, pertumbuhan -17%." },
  { id:  92, name: "Wall Street", startCapital: 636000, targetMoney: 4474790000, dayLimit: 111, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 4.474.790.000 dalam 111 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.21, growthMul: 0.85 }, seed: 3689921436, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +21%, pertumbuhan -20%." },
  { id:  93, name: "Bank Investasi", startCapital: 632000, targetMoney: 4600030000, dayLimit: 112, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 4.600.030.000 dalam 112 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.21, growthMul: 0.88 }, seed: 2049389901, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +21%, pertumbuhan -17%." },
  { id:  94, name: "Derivatif Kompleks", startCapital: 628000, targetMoney: 4701970000, dayLimit: 114, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 4.701.970.000 dalam 114 hari tanpa bangkrut.", modifiers: { revenueMul: 0.85, costMul: 1.21, growthMul: 0.88 }, seed: 408858366, note: "Rival level 5/5 (agresi 4/5): pendapatan -18%, biaya +21%, pertumbuhan -17%." },
  { id:  95, name: "Perang Ekonomi", startCapital: 624000, targetMoney: 4719280000, dayLimit: 113, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 4.719.280.000 dalam 113 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.24, growthMul: 0.88 }, seed: 3063294127, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +24%, pertumbuhan -17%." },
  { id:  96, name: "Kepercayaan Publik", startCapital: 620000, targetMoney: 4734570000, dayLimit: 115, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 4.734.570.000 dalam 115 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.21, growthMul: 0.85 }, seed: 1422762592, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +21%, pertumbuhan -20%." },
  { id:  97, name: "Warisan Perbankan", startCapital: 616000, targetMoney: 5069460000, dayLimit: 116, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 5.069.460.000 dalam 116 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.21, growthMul: 0.88 }, seed: 4077198353, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +21%, pertumbuhan -17%." },
  { id:  98, name: "Puncak Industri", startCapital: 612000, targetMoney: 5174100000, dayLimit: 118, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 5.174.100.000 dalam 118 hari tanpa bangkrut.", modifiers: { revenueMul: 0.85, costMul: 1.21, growthMul: 0.88 }, seed: 2436666818, note: "Rival level 5/5 (agresi 4/5): pendapatan -18%, biaya +21%, pertumbuhan -17%." },
  { id:  99, name: "Legenda Finansial", startCapital: 608000, targetMoney: 5306010000, dayLimit: 118, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 5.306.010.000 dalam 118 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.24, growthMul: 0.88 }, seed: 796135283, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +24%, pertumbuhan -17%." },
  { id: 100, name: "Kaisar Bank", startCapital: 604000, targetMoney: 5556850000, dayLimit: 121, ai: { skill: 5, aggression: 4 }, objective: "Capai kekayaan Rp 5.556.850.000 dalam 121 hari tanpa bangkrut.", modifiers: { revenueMul: 0.87, costMul: 1.21, growthMul: 0.85 }, seed: 3450571044, note: "Rival level 5/5 (agresi 4/5): pendapatan -16%, biaya +21%, pertumbuhan -20%." },
];

const LEVEL_BY_ID = new Map(LEVELS.map((level) => [level.id, level]));

/* ================================================================
 * MESIN EKONOMI (dipakai gameplay + harness solvability)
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

/* Event harian deterministik: hari yang sama selalu memberi roll yang sama. */
function dayRoll(seed, day) {
  if (seed == null) return Math.random();
  return mulberry32((seed + Math.imul(day, 0x9E3779B9)) >>> 0)();
}

export function levelParams(def) {
  const m = def.modifiers || {};
  const ai = def.ai || { skill: 1, aggression: 1 };
  return {
    revenueMul: (m.revenueMul ?? 1) * (1 - (ai.aggression - 1) * 0.01),
    costMul: m.costMul ?? 1,
    growthMul: (m.growthMul ?? 1) * (1 - (ai.skill - 1) * 0.015),
    eventChance: Math.min(0.3, (m.eventChance ?? 0.15) + (ai.aggression - 1) * 0.01),
    eventSeverity: (m.eventSeverity ?? 1) * (1 + (ai.skill - 1) * 0.05),
  };
}

/*
 * Satu hari operasional bank. `seed == null` memakai Math.random (mode online),
 * seed angka memakai dayRoll deterministik (campaign).
 */
function simulateDay(state, seed, params) {
  const s = { ...state };
  s.day += 1;

  const cost = Math.round(s.branches * OPERATING_COST_PER_BRANCH * params.costMul);
  const margin = Math.max(0, 5000 - s.interestRate * 200) * params.revenueMul;
  const revenue = Math.round(s.customers * margin);
  s.money += revenue - cost;

  let growthFactor = s.reputation / 50;
  if (s.interestRate > 8) growthFactor *= 1.2;
  if (s.interestRate < 3) growthFactor *= 0.8;
  growthFactor *= params.growthMul;

  s.customers += Math.floor(s.customers * 0.05 * growthFactor) + Math.floor(s.branches * 10);
  const maxCustomers = s.branches * BRANCH_CAPACITY;
  if (s.customers > maxCustomers) {
    s.customers = maxCustomers;
    s.lastEvent = "full";
  } else {
    const roll = dayRoll(seed, s.day);
    if (roll < params.eventChance / 2) {
      s.reputation = Math.max(0, Math.round(s.reputation - 15 * params.eventSeverity));
      s.lastEvent = "scandal";
    } else if (roll < params.eventChance) {
      s.money += Math.round(200000 * params.eventSeverity);
      s.lastEvent = "bonus";
    } else {
      s.lastEvent = "normal";
    }
  }
  return s;
}

const REFERENCE_POLICY = Object.freeze({ rate: 5, branchAt: 0.8, reserve: 300000 });

/*
 * Reference bot: tiap hari buka cabang saat nasabah >= 80% kapasitas, jalankan
 * pemasaran sampai reputasi 100, lalu lanjutkan hari pada suku bunga 5%.
 * Hasil bot dipakai untuk memvalidasi targetMoney level (target <= 75% hasil).
 */
export function referenceBotResult(def, policy = REFERENCE_POLICY) {
  const params = levelParams(def);
  let s = {
    money: def.startCapital,
    branches: 1,
    interestRate: policy.rate,
    reputation: 50,
    customers: 100,
    day: 1,
    lastEvent: "normal",
  };
  for (let d = 0; d < def.dayLimit; d++) {
    const capacity = s.branches * BRANCH_CAPACITY;
    if (s.money >= BRANCH_COST + policy.reserve && s.customers >= capacity * policy.branchAt) {
      s = { ...s, money: s.money - BRANCH_COST, branches: s.branches + 1 };
    }
    if (s.money >= MARKETING_COST + policy.reserve && s.reputation < 100) {
      s = { ...s, money: s.money - MARKETING_COST, reputation: Math.min(100, s.reputation + 10) };
    }
    s = { ...s, interestRate: policy.rate };
    s = simulateDay(s, def.seed, params);
    if (s.money <= 0) return s.money;
  }
  return s.money;
}

const ENDLESS_A = ["Bank Abadi", "Tanpa Batas", "Pasar Dunia", "Krisis Abadi", "Modal Tak Terbatas", "Jaringan Global", "Raksasa Keuangan", "Legenda Baru"];
const ENDLESS_B = ["Nusantara", "Global", "Digital", "Syariah", "Investasi", "Ritel", "Korporat", "Masa Depan"];

/* Level 101+ endless: parameter naik pelan, target tetap divalidasi bot. */
export function generateEndlessLevel(n) {
  const num = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(+n || (CAMPAIGN_TOTAL + 1)));
  const k = num - CAMPAIGN_TOTAL;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const dayLimit = 120 + Math.min(80, k * 3);
  const startCapital = Math.max(350000, 700000 - k * 4000);
  const ai = {
    skill: Math.min(8, 5 + Math.floor(k / 15)),
    aggression: Math.min(8, 4 + Math.floor(k / 20)),
  };
  const modifiers = {
    revenueMul: +(0.86 - Math.min(0.12, k * 0.002)).toFixed(2),
    costMul: +(1.22 + Math.min(0.3, k * 0.004)).toFixed(2),
    growthMul: +(0.9 - Math.min(0.1, k * 0.002)).toFixed(2),
  };
  const def = {
    id: num,
    name: `${pick(ENDLESS_A)} ${pick(ENDLESS_B)} #${num}`,
    startCapital,
    targetMoney: 0,
    dayLimit,
    ai,
    objective: "",
    modifiers,
    seed: (num * 2654435761) >>> 0,
    note: "Skenario endless (seeded): rival makin kuat, target dihitung dari bot referensi.",
    endless: true,
  };
  const bot = referenceBotResult(def);
  def.targetMoney = Math.max(1000000, Math.floor((Math.max(0, bot) * 0.7) / 100000) * 100000);
  def.objective = `Capai kekayaan Rp ${def.targetMoney.toLocaleString("id-ID")} dalam ${dayLimit} hari tanpa bangkrut.`;
  return def;
}

export function getLevelDef(n) {
  const num = Math.max(1, Math.floor(+n || 1));
  if (num <= CAMPAIGN_TOTAL) return LEVEL_BY_ID.get(num) || LEVELS[0];
  return generateEndlessLevel(num);
}

/* ================================================================
 * PROGRESS CAMPAIGN (versioned, legacy random progress dibuang)
 * ================================================================ */

function freshCampaign() {
  return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, cleared: 0, bestByLevel: {} };
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) {
      /* Migrasi: progres/best score lama dari mode random prototipe dibuang. */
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

  let campaign = online ? null : loadCampaign();
  let campaignLevel = campaign ? Math.max(1, campaign.unlocked || 1) : 1;
  let run = null;
  let paused = false;

  const ui = createGameShell(root, {
    prefix: "banking-empire",
    category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "day", label: "HARI" },
        { key: "money", label: "UANG" },
        { key: "target", label: "TARGET" },
      ],
      values: { level: "1/100", day: "1", money: "Rp 0", target: "Rp 0" },
    },
    board: { type: "canvas", width: 960, height: 540 },
    info: [
      { key: "branches", label: "CABANG" },
      { key: "customers", label: "NASABAH" },
      { key: "reputation", label: "REPUTASI" },
      { key: "interest", label: "BUNGA" },
    ],
    controls: [
      { id: "btn-branch", label: "Buka Cabang (Rp 500.000)" },
      { id: "btn-interest-up", label: "Naikkan Bunga (+1%)" },
      { id: "btn-interest-down", label: "Turunkan Bunga (-1%)" },
      { id: "btn-marketing", label: "Pemasaran (Rp 100.000)" },
      { id: "btn-next", label: "Lanjut Hari Berikutnya", primary: true },
      { id: "btn-restart", label: "Main Lagi", primary: true }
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
        body: "<p>Permainan dijeda. Aksi bank tidak diproses sampai kamu lanjut.</p>",
        primary: "Lanjut",
        primaryAction: "resume",
      },
      cheats: {
        title: "Cheat",
        closeLabel: "Tutup",
        closeAction: "cheats-close",
        body: "<p>Cheat menandai level ini; progres campaign tidak disimpan.</p>",
        cardActions: [
          { key: "cheat", value: "money", label: "+25% target uang", hint: "RUN" },
          { key: "cheat", value: "reputation", label: "Reputasi 100", hint: "RUN" },
          { key: "cheat", value: "win", label: "Menang instan", hint: "RUN" }
        ],
        note: "Hanya tersedia di mode campaign.",
      },
      help: {
        title: "Cara Bermain Banking Empire",
        sections: [
          {
            title: "Campaign",
            items: [
              "Mode campaign berisi 100 level handcrafted, lalu endless dari level 101+.",
              "Setiap level punya target kekayaan dan batas hari. Capai target sebelum hari habis untuk membuka level berikutnya.",
              "Kalah atau kehabisan hari? Ulangi level yang sama. Progress tersimpan di level yang sudah terbuka.",
              "Campaign berjalan solo. Mode online room tetap tersedia untuk bermain bersama."
            ]
          },
          {
            title: "Tujuan",
            items: [
              "Capai target kekayaan (uang tunai) sebelum batas hari level habis.",
              "Jangan sampai uang habis: bank bangkrut dan level gagal.",
              "Level 100 selesai membuka endless 101+."
            ]
          },
          {
            title: "Mekanik Utama",
            items: [
              "Buka Cabang: menambah kapasitas nasabah (500 per cabang) dan pertumbuhan +10 nasabah/hari, tapi menambah biaya operasional Rp 50.000/cabang/hari.",
              "Suku Bunga: bunga tinggi menarik nasabah lebih cepat, tetapi margin keuntungan per nasabah mengecil (margin = 5.000 - bunga x 200).",
              "Pemasaran: Rp 100.000 untuk +10 reputasi. Reputasi mempercepat pertumbuhan nasabah organik.",
              "Peristiwa Acak: skandal menurunkan reputasi, bonus ekonomi menambah uang. Di campaign tiap hari memakai roll deterministik dari seed level."
            ]
          },
          {
            title: "Rival & Modifier",
            items: [
              "Setiap level punya rival dengan skill dan agresi 1-5. Skill rival menekan pertumbuhan nasabah dan memperbesar event; agresi rival menekan margin pendapatan.",
              "Modifier level juga bisa menurunkan pendapatan, menaikkan biaya, atau memperlambat pertumbuhan nasabah (lihat catatan level di layar).",
              "Makin tinggi level, makin tipis margin dan makin besar target relatif terhadap hasil bot referensi."
            ]
          }
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
    },
  });

  function updateHud() {
    if (!state) return;
    const def = run?.def;
    const dayLimit = def?.dayLimit;
    ui.setChip("level", online ? "Online" : campaignLevel > CAMPAIGN_TOTAL ? `${campaignLevel}+` : `${campaignLevel}/${CAMPAIGN_TOTAL}`);
    ui.setChip("day", online
      ? `Hari ${state.day}`
      : `Hari ${Math.min(state.day, dayLimit || state.day)}/${dayLimit || "∞"}`);
    ui.setChip("money", `Rp ${Math.round(state.money).toLocaleString("id-ID")}`);
    ui.setChip("target", def ? `Rp ${def.targetMoney.toLocaleString("id-ID")}` : "—");
    ui.setChip("branches", state.branches);
    ui.setChip("customers", state.customers);
    ui.setChip("reputation", `${state.reputation}%`);
    ui.setChip("interest", `${state.interestRate}%`);
  }

  function render() {
    if (!state) return; // Guard untuk multiplayer async

    const canvas = root.querySelector('[data-board] canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    // Bersihkan canvas
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    // Gambar grid latar belakang
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let y = 0; y < height; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }

    // Header level campaign
    if (run) {
      const def = run.def;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`Level ${def.id}${def.endless ? " · Endless" : ""} · ${def.name}`, 20, 24);
      ctx.font = '14px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`Target Rp ${def.targetMoney.toLocaleString("id-ID")} · Hari ${Math.min(state.day, def.dayLimit)}/${def.dayLimit}`, width - 20, 24);
    }

    // Visualisasi Cabang Bank sebagai bangunan kecil
    const branchSize = 30;
    const maxCols = Math.floor((width - 80) / 60);

    for (let i = 0; i < state.branches; i++) {
      const col = i % maxCols;
      const row = Math.floor(i / maxCols);
      const x = 40 + col * 60;
      const y = 40 + row * 60;

      // Badan bangunan
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(x, y, branchSize, branchSize);

      // Atap
      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.lineTo(x + branchSize / 2, y - 15);
      ctx.lineTo(x + branchSize + 5, y);
      ctx.fillStyle = '#60a5fa';
      ctx.fill();

      // Pintu
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(x + 10, y + 15, 10, 15);
    }

    // Tampilkan pesan status di bagian bawah canvas
    if (state.message) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(state.message, width / 2, height - 30);
    }

    // Overlay Game Over (mode online/free play)
    if (state.gameOver) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = state.win ? '#22c55e' : '#ef4444';
      ctx.font = 'bold 36px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.win ? "Kemenangan!" : "Bangkrut!", width / 2, height / 2 - 20);

      ctx.fillStyle = '#ffffff';
      ctx.font = '18px sans-serif';
      ctx.fillText(state.message, width / 2, height / 2 + 20);
    }
  }

  function publish() {
    render();
    updateHud();
    // Hanya host yang menulis state kanonik ke Firebase/Database
    if (online && room.isHost) {
      room.publishState(state).catch(console.warn);
    }
  }

  function processDay(currentState) {
    const def = run?.def;
    const next = simulateDay(currentState, def ? def.seed : null, def ? levelParams(def) : NEUTRAL_PARAMS);
    if (next.lastEvent === "full") {
      next.message = "Cabang penuh! Buka cabang baru untuk menampung lebih banyak nasabah.";
    } else if (next.lastEvent === "scandal") {
      next.message = "Skandal perbankan kecil terungkap! Reputasi turun.";
    } else if (next.lastEvent === "bonus") {
      next.message = "Bonus ekonomi nasional! Pendapatan tambahan masuk.";
    } else {
      next.message = `Hari ${next.day}: Operasi perbankan berjalan normal.`;
    }
    return next;
  }

  function finishRun(won, { cheat = false } = {}) {
    if (!run || run.over) return;
    run.over = true;
    run.won = !!won;
    const cheated = cheat || run.cheated;
    run.cheated = cheated;
    const def = run.def;
    const money = Math.round(state.money);

    if (won && !cheated && !online) {
      campaign.cleared = Math.max(campaign.cleared || 0, campaignLevel);
      campaign.unlocked = Math.max(campaign.unlocked || 1, campaignLevel + 1);
      campaign.bestByLevel = campaign.bestByLevel || {};
      const key = String(campaignLevel);
      campaign.bestByLevel[key] = Math.max(Number(campaign.bestByLevel[key]) || 0, money);
      saveCampaign(campaign);
    }

    const title = root.querySelector("#over-title");
    const reason = root.querySelector("#over-reason");
    const score = root.querySelector("#over-score");
    const note = root.querySelector("#over-note");
    const nextBtn = root.querySelector("#over-next");
    const endless = campaignLevel > CAMPAIGN_TOTAL;
    if (title) title.textContent = won ? `Level ${campaignLevel}${endless ? " (Endless)" : ""} Selesai` : "Level Gagal";
    if (reason) {
      reason.textContent = won
        ? `Target Rp ${def.targetMoney.toLocaleString("id-ID")} tercapai dengan Rp ${money.toLocaleString("id-ID")}.`
        : `Target Rp ${def.targetMoney.toLocaleString("id-ID")} belum tercapai. Uang akhir Rp ${money.toLocaleString("id-ID")} pada hari ${Math.min(state.day, def.dayLimit)}/${def.dayLimit}.`;
    }
    if (score) score.textContent = `Level ${campaignLevel} · ${def.name} · ${def.objective}`;
    if (note) note.textContent = cheated ? "Cheat aktif: progres tidak disimpan." : won ? "Level berikutnya terbuka." : "Coba lagi untuk membuka level ini.";
    if (nextBtn) {
      nextBtn.hidden = !won || cheated;
      nextBtn.textContent = campaignLevel === CAMPAIGN_TOTAL ? "Mulai Endless 101" : "Level Berikutnya";
    }
    updateHud();
    ui.show("over");
  }

  function checkCampaignOutcome() {
    if (!run || run.over) return;
    if (state.money >= run.def.targetMoney) finishRun(true);
    else if (state.money <= 0) finishRun(false);
    else if (state.day > run.def.dayLimit) finishRun(false);
  }

  function startLevel(levelNum) {
    const def = getLevelDef(levelNum);
    campaignLevel = def.id;
    run = { def, over: false, won: false, cheated: false };
    paused = false;
    state = {
      money: def.startCapital,
      branches: 1,
      interestRate: 5,
      reputation: 50,
      customers: 100,
      day: 1,
      gameOver: false,
      win: false,
      message: `Level ${def.id}: ${def.name}. ${def.objective}`,
    };
    ui.hide("over");
    ui.hide("pause");
    ui.hide("help");
    ui.hide("cheats");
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
    ui.show("pause");
  }

  function resumeGame() {
    paused = false;
    ui.hide("pause");
    ui.hide("help");
  }

  function openHelp() {
    ui.show("help");
  }

  function closeHelp() {
    ui.hide("help");
  }

  function applyCheat(kind) {
    if (online || !run || run.over) return;
    run.cheated = true;
    if (kind === "money") {
      state.money += Math.max(1000000, Math.round(run.def.targetMoney * 0.25));
    } else if (kind === "reputation") {
      state.reputation = 100;
    } else if (kind === "win") {
      finishRun(true, { cheat: true });
      return;
    }
    publish();
  }

  function applyAction(action, actor) {
    if (state.gameOver && action !== 'restart') return;

    if (action === 'openBranch') {
      if (state.money >= BRANCH_COST) {
        state.money -= BRANCH_COST;
        state.branches += 1;
        state.message = "Cabang baru berhasil dibuka! Kapasitas nasabah meningkat.";
      } else {
        state.message = "Dana tidak cukup untuk membuka cabang baru.";
      }
    } else if (action === 'interestUp') {
      if (state.interestRate < 15) {
        state.interestRate += 1;
        state.message = "Suku bunga deposito dinaikkan.";
      }
    } else if (action === 'interestDown') {
      if (state.interestRate > 1) {
        state.interestRate -= 1;
        state.message = "Suku bunga deposito diturunkan.";
      }
    } else if (action === 'marketing') {
      if (state.money >= MARKETING_COST) {
        state.money -= MARKETING_COST;
        state.reputation = Math.min(100, state.reputation + 10);
        state.message = "Kampanye pemasaran berhasil! Reputasi meningkat.";
      } else {
        state.message = "Dana tidak cukup untuk kampanye pemasaran.";
      }
    } else if (action === 'nextDay') {
      state = processDay({ ...state });
      if (online) {
        if (state.money <= 0) {
          state.gameOver = true;
          state.message = "Bank Anda bangkrut! Game Over.";
        } else if (state.day >= DAILY_WIN_DAY) {
          state.gameOver = true;
          state.win = true;
          state.message = `Selamat! Anda menyelesaikan 1 tahun dengan kekayaan Rp ${state.money.toLocaleString('id-ID')}.`;
          try {
            const currentBest = parseInt(localStorage.getItem(META.bestKey) || "0", 10);
            if (state.money > currentBest) localStorage.setItem(META.bestKey, state.money.toString());
          } catch (e) { /* localStorage tidak tersedia */ }
        }
      } else {
        checkCampaignOutcome();
      }
    } else if (action === 'restart') {
      if (online) state = { ...INITIAL_STATE };
      else startLevel(campaignLevel);
    }

    publish();
  }

  function submitAction(action) {
    if (paused || (run && run.over)) return;
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  function handleClick(event) {
    if (event.target.closest('[data-exit]')) {
      onExit();
      return;
    }
    if (event.target.closest('[data-help]')) { openHelp(); return; }
    if (event.target.closest('[data-cheats]')) { if (!online) ui.show("cheats"); return; }
    if (event.target.closest('[data-pause]')) { pauseGame(); return; }
    if (event.target.closest('[data-restart]')) {
      if (online) submitAction('restart');
      else startLevel(campaignLevel);
      return;
    }
    if (event.target.closest('[data-ui-action="help-close"]')) { closeHelp(); return; }
    if (event.target.closest('[data-ui-action="resume"]')) { resumeGame(); return; }
    if (event.target.closest('[data-ui-action="cheats-close"]')) { ui.hide("cheats"); return; }
    if (event.target.closest('[data-ui-action="next"]')) { nextLevel(); return; }
    if (event.target.closest('[data-ui-action="retry"]')) { startLevel(campaignLevel); return; }
    if (event.target.closest('[data-ui-action="exit"]')) { onExit(); return; }
    const cheatBtn = event.target.closest('[data-cheat]');
    if (cheatBtn) { applyCheat(cheatBtn.dataset.cheat); return; }

    // Mapping klik tombol ke aksi game
    if (event.target.closest('#btn-branch')) submitAction('openBranch');
    if (event.target.closest('#btn-interest-up')) submitAction('interestUp');
    if (event.target.closest('#btn-interest-down')) submitAction('interestDown');
    if (event.target.closest('#btn-marketing')) submitAction('marketing');
    if (event.target.closest('#btn-next')) submitAction('nextDay');
    if (event.target.closest('#btn-restart')) {
      if (online) submitAction('restart');
      else startLevel(campaignLevel);
    }
  }

  root.addEventListener('click', handleClick);

  if (online) {
    room.onRoom((nextRoom) => {
      roomData = nextRoom;
      render();
    });

    if (room.isHost) {
      state = { ...INITIAL_STATE };
      publish();
      room.onAction((action) => applyAction(action, 1));
    } else {
      room.onState((nextState) => {
        state = nextState;
        render();
        updateHud();
      });
    }
    updateHud();
  } else {
    startLevel(campaignLevel);
    // Mode campaign solo: tidak perlu room/database.
  }

  return {
    destroy() {
      root.removeEventListener('click', handleClick);
      // Bersihkan timer atau listener level dokumen jika ada
    }
  };
}
