/*
 * Courthouse Empire - simulation/tycoon.
 *
 * Progressi: campaign 100 level predefined handcrafted (data statis di file ini),
 * lalu level 101+ memakai endless generator deterministik (seeded).
 * Mode room/online tetap memakai alur host-authoritative lama; campaign hanya solo.
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- courthouse-empire ---- */
.game-app[data-courthouse-empire] .gui-board-top{gap:6px}
.game-app[data-courthouse-empire] [data-action^="build-"].ce-sel{
  outline:2px solid var(--gui-accent,#2563eb);outline-offset:-2px;
  background:color-mix(in srgb,var(--gui-accent,#2563eb) 14%,transparent);
}
.game-app[data-courthouse-empire] .ce-win{color:#16a34a}
.game-app[data-courthouse-empire] .ce-lose{color:#dc2626}
.game-app[data-courthouse-empire] [data-ov="over"] .gui-body p{margin:0 0 8px}
.game-app[data-courthouse-empire] [data-ov="over"] .gui-body p:last-child{margin-bottom:0}
@media (max-width:640px){
  .game-app[data-courthouse-empire] > .game-panel[data-board]{min-height:52dvh}
  .game-app[data-courthouse-empire] .gui-board-top{font-size:11px}
}
`;

export const META = {
  id: "courthouse-empire-tycoon",
  name: "Courthouse Empire",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Bangun dan kelola gedung pengadilan yang efisien. Proses kasus, hasilkan uang, dan tingkatkan reputasi.",
  bg: ["#f3f4f6", "#d1d5db"],
  bestKey: "courthouseEmpireBestRep",
};

/* =========================================================================
 * CAMPAIGN DATA
 * ========================================================================= */

const CAMPAIGN_KEY = "courthouseEmpireCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const MAX_PREDEFINED = 100;
const MAX_LEVEL = 9999;
/* Key lama dari versi sandbox/prototype: dibersihkan agar progres acak lama
   tidak bocor ke campaign predefined. */
const LEGACY_KEYS = ["courthouseEmpireBestRep", "courthouseEmpireProgress", "courthouseEmpireSave"];

const BASE_INCOME = 50;
const BASE_COSTS = { courtroom: 500, cell: 300, office: 400 };
const BASE_CAPACITY = { courtroom: 5, cell: 3 };
const DEFAULT_MODS = { incomeMul: 1, costMul: 1, eventBias: 0 };
const DEFAULT_AI = { skill: 0, aggression: 0 };

/*
 * LEVELS shape (simulation campaign, per GAME_LEVEL_AUDIT.md), adapted to mekanik game ini:
 * { id, name, startMoney, targetMoney, timeLimitSec,
 *   modifiers: { incomeMul, costMul, eventBias },
 *   ai: { skill, aggression }, note }
 *
 * - startMoney/targetMoney : modal awal dan TARGET UANG (uang di tangan, bukan net worth).
 * - timeLimitSec           : batas waktu dalam "detik simulasi" = jumlah hari.
 *                            1 tick = 1 hari; pada kecepatan 1x satu tick = 1 detik.
 * - incomeMul              : pengali pemasukan per kasus yang diproses (50 * incomeMul).
 * - costMul                : pengali harga bangunan.
 * - eventBias              : geseran jumlah kasus masuk per hari (bisa negatif).
 * - ai.skill               : friksi birokrasi (0..1) -> kapasitas efektif gedung berkurang.
 * - ai.aggression          : berat denda antrean -> kehilangan reputasi saat backlog.
 *
 * Semua nilai target divalidasi dengan reference-bot economy simulation (lihat
 * catatan implementasi di bawah): targetMoney <= ~70% hasil bot referensi.
 */
const LEVELS = [
  { id:1, name:"Hari Pertama", startMoney:1000, targetMoney:1200, timeLimitSec:30, modifiers:{incomeMul:1.1,costMul:0.9,eventBias:0}, ai:{skill:0,aggression:0}, note:"Bangun ruang sidang pertamamu dan capai target uang." },
  { id:2, name:"Meja Hakim", startMoney:993, targetMoney:1300, timeLimitSec:31, modifiers:{incomeMul:1.1,costMul:0.9,eventBias:0}, ai:{skill:0.01,aggression:0.01}, note:"Sel tahanan menambah kapasitas dengan biaya lebih murah." },
  { id:3, name:"Berkas Pertama", startMoney:986, targetMoney:1400, timeLimitSec:32, modifiers:{incomeMul:1.09,costMul:0.91,eventBias:0}, ai:{skill:0.01,aggression:0.02}, note:"Antrian kasus mulai ramai; jangan menunda pembangunan." },
  { id:4, name:"Sidang Perdana", startMoney:979, targetMoney:1500, timeLimitSec:33, modifiers:{incomeMul:1.09,costMul:0.91,eventBias:0}, ai:{skill:0.02,aggression:0.03}, note:"Kasus datang lebih sering; siapkan kapasitas sejak awal." },
  { id:5, name:"Anggaran Hemat", startMoney:972, targetMoney:1600, timeLimitSec:30, modifiers:{incomeMul:1.09,costMul:0.92,eventBias:1}, ai:{skill:0.02,aggression:0.04}, note:"Biaya bangunan turun; manfaatkan untuk ekspansi cepat." },
  { id:6, name:"Dua Ruang Sidang", startMoney:965, targetMoney:1750, timeLimitSec:35, modifiers:{incomeMul:1.09,costMul:0.92,eventBias:0}, ai:{skill:0.03,aggression:0.05}, note:"Dua ruang sidang mempercepat proses kasus." },
  { id:7, name:"Kantor Kecil", startMoney:958, targetMoney:1850, timeLimitSec:37, modifiers:{incomeMul:1.08,costMul:0.93,eventBias:0}, ai:{skill:0.04,aggression:0.06}, note:"Kantor menaikkan reputasi, tetapi target utama tetap uang." },
  { id:8, name:"Hari Sepi", startMoney:951, targetMoney:2000, timeLimitSec:38, modifiers:{incomeMul:1.08,costMul:0.93,eventBias:0}, ai:{skill:0.04,aggression:0.07}, note:"Kasus sedikit; hemat kas dan rencanakan pembelian." },
  { id:9, name:"Balai Rakyat", startMoney:944, targetMoney:2150, timeLimitSec:39, modifiers:{incomeMul:1.08,costMul:0.94,eventBias:0}, ai:{skill:0.05,aggression:0.08}, note:"Target naik; jaga keseimbangan kas dan kapasitas." },
  { id:10, name:"Evaluasi Bulan Pertama", startMoney:977, targetMoney:2250, timeLimitSec:45, modifiers:{incomeMul:1.08,costMul:0.94,eventBias:0}, ai:{skill:0.05,aggression:0.09}, note:"Milestone pertama: buktikan pengadilanmu stabil." },
  { id:11, name:"Pengadilan Kota", startMoney:960, targetMoney:2400, timeLimitSec:42, modifiers:{incomeMul:1.07,costMul:0.95,eventBias:0}, ai:{skill:0.06,aggression:0.1}, note:"Kota tumbuh; kasus makin padat." },
  { id:12, name:"Berkas Menumpuk", startMoney:953, targetMoney:2550, timeLimitSec:44, modifiers:{incomeMul:1.07,costMul:0.95,eventBias:0}, ai:{skill:0.07,aggression:0.11}, note:"Tumpukan berkas butuh sel tahanan tambahan." },
  { id:13, name:"Sidang Pagi", startMoney:946, targetMoney:2700, timeLimitSec:45, modifiers:{incomeMul:1.07,costMul:0.95,eventBias:0}, ai:{skill:0.07,aggression:0.12}, note:"Sesi pagi memberi pemasukan cepat." },
  { id:14, name:"Sidang Sore", startMoney:938, targetMoney:2850, timeLimitSec:46, modifiers:{incomeMul:1.07,costMul:0.96,eventBias:0}, ai:{skill:0.08,aggression:0.13}, note:"Sesi sore menuntut ketahanan kas." },
  { id:15, name:"Pekan Sibuk", startMoney:931, targetMoney:2950, timeLimitSec:44, modifiers:{incomeMul:1.06,costMul:0.96,eventBias:1}, ai:{skill:0.08,aggression:0.14}, note:"Pekan sibuk: kasus melonjak dan pemasukan naik." },
  { id:16, name:"Hakim Baru", startMoney:924, targetMoney:3100, timeLimitSec:49, modifiers:{incomeMul:1.06,costMul:0.97,eventBias:0}, ai:{skill:0.09,aggression:0.15}, note:"Hakim baru mempercepat proses perkara." },
  { id:17, name:"Meja Tambahan", startMoney:917, targetMoney:3250, timeLimitSec:51, modifiers:{incomeMul:1.06,costMul:0.97,eventBias:0}, ai:{skill:0.1,aggression:0.16}, note:"Tambah meja sebelum antrian menumpuk." },
  { id:18, name:"Hari Libur Pengadilan", startMoney:910, targetMoney:3400, timeLimitSec:52, modifiers:{incomeMul:1.06,costMul:0.98,eventBias:0}, ai:{skill:0.1,aggression:0.17}, note:"Libur pengadilan: kasus sepi, waktu tetap berjalan." },
  { id:19, name:"Arsip Kota", startMoney:903, targetMoney:3550, timeLimitSec:54, modifiers:{incomeMul:1.05,costMul:0.98,eventBias:0}, ai:{skill:0.11,aggression:0.18}, note:"Arsip penuh; efisiensi menjadi kunci." },
  { id:20, name:"Rapat Anggaran", startMoney:936, targetMoney:3700, timeLimitSec:59, modifiers:{incomeMul:1.05,costMul:0.99,eventBias:0}, ai:{skill:0.12,aggression:0.19}, note:"Anggaran kota mengetat; bangun dengan bijak." },
  { id:21, name:"Distrik Baru", startMoney:919, targetMoney:3850, timeLimitSec:61, modifiers:{incomeMul:1.05,costMul:0.99,eventBias:1}, ai:{skill:0.12,aggression:0.2}, note:"Distrik sibuk membawa banyak kasus." },
  { id:22, name:"Lalu Lintas Berkas", startMoney:912, targetMoney:4000, timeLimitSec:63, modifiers:{incomeMul:1.05,costMul:1,eventBias:1}, ai:{skill:0.13,aggression:0.21}, note:"Berkas mengalir deras; dahulukan kapasitas." },
  { id:23, name:"Sidang Kilat", startMoney:905, targetMoney:4200, timeLimitSec:64, modifiers:{incomeMul:1.04,costMul:1,eventBias:1}, ai:{skill:0.13,aggression:0.22}, note:"Sidang kilat: waktu ketat, target tinggi." },
  { id:24, name:"Jaksa Agresif", startMoney:898, targetMoney:4350, timeLimitSec:66, modifiers:{incomeMul:1.04,costMul:1,eventBias:1}, ai:{skill:0.14,aggression:0.23}, note:"Jaksa agresif mendorong kasus lebih cepat." },
  { id:25, name:"Jam Sibuk", startMoney:891, targetMoney:4500, timeLimitSec:63, modifiers:{incomeMul:1.04,costMul:1.01,eventBias:2}, ai:{skill:0.15,aggression:0.24}, note:"Jam sibuk: lonjakan kasus besar." },
  { id:26, name:"Ruang Sidang Baru", startMoney:884, targetMoney:4650, timeLimitSec:69, modifiers:{incomeMul:1.04,costMul:1.01,eventBias:1}, ai:{skill:0.15,aggression:0.25}, note:"Ruang sidang baru membuka kapasitas." },
  { id:27, name:"Sel Penuh", startMoney:877, targetMoney:4800, timeLimitSec:71, modifiers:{incomeMul:1.03,costMul:1.02,eventBias:1}, ai:{skill:0.16,aggression:0.26}, note:"Sel tahanan penuh; perluas sekarang." },
  { id:28, name:"Shift Malam", startMoney:870, targetMoney:4950, timeLimitSec:72, modifiers:{incomeMul:1.03,costMul:1.02,eventBias:1}, ai:{skill:0.16,aggression:0.27}, note:"Shift malam butuh stamina kas." },
  { id:29, name:"Distrik Emas", startMoney:863, targetMoney:5150, timeLimitSec:74, modifiers:{incomeMul:1.03,costMul:1.03,eventBias:1}, ai:{skill:0.17,aggression:0.28}, note:"Distrik kaya: target melonjak." },
  { id:30, name:"Laporan Bulanan", startMoney:896, targetMoney:5300, timeLimitSec:79, modifiers:{incomeMul:1.03,costMul:1.03,eventBias:1}, ai:{skill:0.18,aggression:0.29}, note:"Laporan bulanan: tutup dengan surplus." },
  { id:31, name:"Pemangkasan Anggaran", startMoney:879, targetMoney:5450, timeLimitSec:75, modifiers:{incomeMul:1,costMul:1.09,eventBias:0}, ai:{skill:0.18,aggression:0.3}, note:"Anggaran dipangkas; biaya bangunan naik." },
  { id:32, name:"Hemat Kertas", startMoney:872, targetMoney:5600, timeLimitSec:77, modifiers:{incomeMul:1,costMul:1.09,eventBias:0}, ai:{skill:0.19,aggression:0.31}, note:"Hemat operasional dan maksimalkan tiap kasus." },
  { id:33, name:"Audit Internal", startMoney:865, targetMoney:5800, timeLimitSec:78, modifiers:{incomeMul:1,costMul:1.1,eventBias:0}, ai:{skill:0.19,aggression:0.32}, note:"Audit internal menekan pengeluaran." },
  { id:34, name:"Gaji Tertunda", startMoney:858, targetMoney:5950, timeLimitSec:80, modifiers:{incomeMul:1,costMul:1.1,eventBias:0}, ai:{skill:0.2,aggression:0.33}, note:"Kas tipis; jangan salah belanja." },
  { id:35, name:"Bantuan Sponsor", startMoney:851, targetMoney:6100, timeLimitSec:78, modifiers:{incomeMul:0.99,costMul:1.1,eventBias:1}, ai:{skill:0.21,aggression:0.34}, note:"Sponsor masuk: pemasukan ekstra." },
  { id:36, name:"Mesin Lama", startMoney:844, targetMoney:6300, timeLimitSec:83, modifiers:{incomeMul:0.99,costMul:1.11,eventBias:0}, ai:{skill:0.21,aggression:0.35}, note:"Mesin lama memperlambat proses." },
  { id:37, name:"Renovasi Mahal", startMoney:837, targetMoney:6450, timeLimitSec:85, modifiers:{incomeMul:0.99,costMul:1.11,eventBias:0}, ai:{skill:0.22,aggression:0.36}, note:"Renovasi mahal; tunggu momentum yang tepat." },
  { id:38, name:"Kasus Kecil", startMoney:830, targetMoney:6600, timeLimitSec:87, modifiers:{incomeMul:0.99,costMul:1.12,eventBias:0}, ai:{skill:0.22,aggression:0.37}, note:"Kasus sepi; fokus ke target." },
  { id:39, name:"Pinjaman Kota", startMoney:822, targetMoney:6800, timeLimitSec:89, modifiers:{incomeMul:0.98,costMul:1.12,eventBias:0}, ai:{skill:0.23,aggression:0.38}, note:"Pinjaman kota membantu, target tetap menanti." },
  { id:40, name:"Neraca Seimbang", startMoney:855, targetMoney:6950, timeLimitSec:94, modifiers:{incomeMul:0.98,costMul:1.13,eventBias:0}, ai:{skill:0.24,aggression:0.39}, note:"Neraca harus seimbang di akhir chapter." },
  { id:41, name:"Gedung Sayap Timur", startMoney:838, targetMoney:7150, timeLimitSec:96, modifiers:{incomeMul:1.05,costMul:1.03,eventBias:0}, ai:{skill:0.24,aggression:0.4}, note:"Sayap timur dibuka; ekspansi besar." },
  { id:42, name:"Ruang Sidang Modern", startMoney:831, targetMoney:7300, timeLimitSec:98, modifiers:{incomeMul:1.05,costMul:1.04,eventBias:0}, ai:{skill:0.25,aggression:0.41}, note:"Ruang sidang modern lebih efisien." },
  { id:43, name:"Lobi Baru", startMoney:824, targetMoney:7450, timeLimitSec:99, modifiers:{incomeMul:1.04,costMul:1.04,eventBias:0}, ai:{skill:0.25,aggression:0.42}, note:"Lobi baru menarik lebih banyak perkara." },
  { id:44, name:"Menara Arsip", startMoney:817, targetMoney:7650, timeLimitSec:101, modifiers:{incomeMul:1.04,costMul:1.05,eventBias:0}, ai:{skill:0.26,aggression:0.43}, note:"Menara arsip menambah kapasitas." },
  { id:45, name:"Peresmian", startMoney:810, targetMoney:7800, timeLimitSec:99, modifiers:{incomeMul:1.04,costMul:1.05,eventBias:1}, ai:{skill:0.27,aggression:0.44}, note:"Peresmian: lonjakan kasus dan hadiah." },
  { id:46, name:"Kantor Hakim", startMoney:803, targetMoney:8000, timeLimitSec:105, modifiers:{incomeMul:1.04,costMul:1.05,eventBias:0}, ai:{skill:0.27,aggression:0.45}, note:"Kantor hakim menaikkan reputasi." },
  { id:47, name:"Koridor Panjang", startMoney:796, targetMoney:8150, timeLimitSec:106, modifiers:{incomeMul:1.03,costMul:1.06,eventBias:0}, ai:{skill:0.28,aggression:0.46}, note:"Koridor panjang, proses tetap rapi." },
  { id:48, name:"Taman Pengadilan", startMoney:789, targetMoney:8350, timeLimitSec:108, modifiers:{incomeMul:1.03,costMul:1.06,eventBias:0}, ai:{skill:0.28,aggression:0.47}, note:"Taman kecil, antrian tetap harus dikelola." },
  { id:49, name:"Gedung Serbaguna", startMoney:782, targetMoney:8500, timeLimitSec:110, modifiers:{incomeMul:1.03,costMul:1.07,eventBias:0}, ai:{skill:0.29,aggression:0.48}, note:"Gedung serbaguna memberi banyak pilihan." },
  { id:50, name:"Setengah Abad", startMoney:815, targetMoney:8700, timeLimitSec:116, modifiers:{incomeMul:1.03,costMul:1.07,eventBias:0}, ai:{skill:0.3,aggression:0.49}, note:"Level 50: setengah perjalanan campaign!" },
  { id:51, name:"Musim Sidang", startMoney:798, targetMoney:8850, timeLimitSec:111, modifiers:{incomeMul:1.01,costMul:1.13,eventBias:1}, ai:{skill:0.3,aggression:0.51}, note:"Musim sidang dimulai; kasus berlimpah." },
  { id:52, name:"Berkas Musiman", startMoney:791, targetMoney:9050, timeLimitSec:113, modifiers:{incomeMul:1.01,costMul:1.13,eventBias:1}, ai:{skill:0.31,aggression:0.52}, note:"Berkas musiman menumpuk cepat." },
  { id:53, name:"Hakim Senior", startMoney:784, targetMoney:9200, timeLimitSec:115, modifiers:{incomeMul:1.01,costMul:1.14,eventBias:1}, ai:{skill:0.32,aggression:0.53}, note:"Hakim senior mempercepat putusan." },
  { id:54, name:"Sidang Terbuka", startMoney:777, targetMoney:9400, timeLimitSec:117, modifiers:{incomeMul:1.01,costMul:1.14,eventBias:1}, ai:{skill:0.32,aggression:0.54}, note:"Sidang terbuka: publik menuntut hasil." },
  { id:55, name:"Puncak Musim", startMoney:770, targetMoney:9550, timeLimitSec:115, modifiers:{incomeMul:1,costMul:1.15,eventBias:2}, ai:{skill:0.33,aggression:0.55}, note:"Puncak musim: lonjakan besar." },
  { id:56, name:"Lembur", startMoney:763, targetMoney:9750, timeLimitSec:120, modifiers:{incomeMul:1,costMul:1.15,eventBias:1}, ai:{skill:0.33,aggression:0.56}, note:"Lembur: waktu tambahan, kas terus masuk." },
  { id:57, name:"Ruang Tunggu", startMoney:756, targetMoney:9900, timeLimitSec:122, modifiers:{incomeMul:1,costMul:1.15,eventBias:1}, ai:{skill:0.34,aggression:0.57}, note:"Ruang tunggu penuh; perluas layanan." },
  { id:58, name:"Sorotan Media", startMoney:749, targetMoney:10100, timeLimitSec:124, modifiers:{incomeMul:1,costMul:1.16,eventBias:1}, ai:{skill:0.35,aggression:0.58}, note:"Media menyorot; jaga reputasi." },
  { id:59, name:"Putusan Akhir", startMoney:742, targetMoney:10300, timeLimitSec:126, modifiers:{incomeMul:0.99,costMul:1.16,eventBias:1}, ai:{skill:0.35,aggression:0.59}, note:"Putusan akhir musim; target tinggi." },
  { id:60, name:"Penutupan Musim", startMoney:775, targetMoney:10450, timeLimitSec:132, modifiers:{incomeMul:0.99,costMul:1.17,eventBias:1}, ai:{skill:0.36,aggression:0.6}, note:"Tutup musim dengan rekor baru." },
  { id:61, name:"Reformasi Birokrasi", startMoney:758, targetMoney:10650, timeLimitSec:200, modifiers:{incomeMul:1.07,costMul:1.09,eventBias:-1}, ai:{skill:0.36,aggression:0.61}, note:"Reformasi: biaya turun, proses lebih ramping." },
  { id:62, name:"Digitalisasi", startMoney:751, targetMoney:10850, timeLimitSec:203, modifiers:{incomeMul:1.07,costMul:1.1,eventBias:-1}, ai:{skill:0.37,aggression:0.62}, note:"Digitalisasi mengurangi tumpukan berkas." },
  { id:63, name:"e-Court", startMoney:743, targetMoney:11000, timeLimitSec:207, modifiers:{incomeMul:1.06,costMul:1.1,eventBias:-1}, ai:{skill:0.38,aggression:0.63}, note:"Sidang elektronik: kasus lebih sedikit, efisiensi naik." },
  { id:64, name:"Satu Pintu", startMoney:736, targetMoney:11200, timeLimitSec:209, modifiers:{incomeMul:1.06,costMul:1.11,eventBias:-1}, ai:{skill:0.38,aggression:0.64}, note:"Layanan satu pintu mempercepat semua." },
  { id:65, name:"Hari Efisiensi", startMoney:729, targetMoney:11350, timeLimitSec:201, modifiers:{incomeMul:1.06,costMul:1.11,eventBias:0}, ai:{skill:0.39,aggression:0.65}, note:"Hari efisiensi: pemasukan per kasus naik." },
  { id:66, name:"Hakim Reformis", startMoney:722, targetMoney:11550, timeLimitSec:217, modifiers:{incomeMul:1.06,costMul:1.12,eventBias:-1}, ai:{skill:0.39,aggression:0.66}, note:"Hakim reformis mendorong perubahan." },
  { id:67, name:"Arsip Digital", startMoney:715, targetMoney:11750, timeLimitSec:223, modifiers:{incomeMul:1.05,costMul:1.12,eventBias:-1}, ai:{skill:0.4,aggression:0.67}, note:"Arsip digital menghemat ruang." },
  { id:68, name:"Penghematan", startMoney:708, targetMoney:11900, timeLimitSec:225, modifiers:{incomeMul:1.05,costMul:1.12,eventBias:-1}, ai:{skill:0.41,aggression:0.68}, note:"Penghematan besar; investasi dengan bijak." },
  { id:69, name:"Sidang Sederhana", startMoney:701, targetMoney:12100, timeLimitSec:228, modifiers:{incomeMul:1.05,costMul:1.13,eventBias:-1}, ai:{skill:0.41,aggression:0.69}, note:"Prosedur sederhana, hasil maksimal." },
  { id:70, name:"Evaluasi Reformasi", startMoney:734, targetMoney:12300, timeLimitSec:232, modifiers:{incomeMul:1.05,costMul:1.13,eventBias:-1}, ai:{skill:0.42,aggression:0.7}, note:"Evaluasi reformasi: hasil harus terlihat." },
  { id:71, name:"Sorotan Publik", startMoney:717, targetMoney:12500, timeLimitSec:224, modifiers:{incomeMul:0.9,costMul:1.26,eventBias:1}, ai:{skill:0.42,aggression:0.71}, note:"Publik mengawasi; kelola tekanan." },
  { id:72, name:"Kasus Kontroversial", startMoney:710, targetMoney:12650, timeLimitSec:216, modifiers:{incomeMul:0.9,costMul:1.26,eventBias:1}, ai:{skill:0.43,aggression:0.72}, note:"Kasus kontroversial menarik perhatian." },
  { id:73, name:"Demo Damai", startMoney:703, targetMoney:12850, timeLimitSec:208, modifiers:{incomeMul:0.9,costMul:1.27,eventBias:1}, ai:{skill:0.44,aggression:0.73}, note:"Demo damai; antrian bertambah." },
  { id:74, name:"Pengadilan Transparan", startMoney:696, targetMoney:13050, timeLimitSec:200, modifiers:{incomeMul:0.9,costMul:1.27,eventBias:1}, ai:{skill:0.44,aggression:0.74}, note:"Transparansi menaikkan kepercayaan." },
  { id:75, name:"Krisis Kepercayaan", startMoney:689, targetMoney:13200, timeLimitSec:192, modifiers:{incomeMul:0.89,costMul:1.28,eventBias:2}, ai:{skill:0.45,aggression:0.75}, note:"Krisis kepercayaan: kasus melonjak." },
  { id:76, name:"Jaksa Khusus", startMoney:682, targetMoney:13400, timeLimitSec:184, modifiers:{incomeMul:0.89,costMul:1.28,eventBias:1}, ai:{skill:0.45,aggression:0.76}, note:"Jaksa khusus mengejar hasil." },
  { id:77, name:"Malam Panjang", startMoney:675, targetMoney:13600, timeLimitSec:176, modifiers:{incomeMul:0.89,costMul:1.29,eventBias:1}, ai:{skill:0.46,aggression:0.77}, note:"Malam panjang; butuh kapasitas ekstra." },
  { id:78, name:"Tekanan Anggaran", startMoney:668, targetMoney:13800, timeLimitSec:168, modifiers:{incomeMul:0.89,costMul:1.29,eventBias:1}, ai:{skill:0.47,aggression:0.78}, note:"Tekanan anggaran kembali datang." },
  { id:79, name:"Putusan Kontroversial", startMoney:661, targetMoney:13950, timeLimitSec:160, modifiers:{incomeMul:0.88,costMul:1.29,eventBias:1}, ai:{skill:0.47,aggression:0.79}, note:"Putusan sulit; target tetap harus dicapai." },
  { id:80, name:"Pemulihan Citra", startMoney:694, targetMoney:14150, timeLimitSec:165, modifiers:{incomeMul:0.88,costMul:1.3,eventBias:1}, ai:{skill:0.48,aggression:0.8}, note:"Pulihkan citra pengadilan." },
  { id:81, name:"Metropolis", startMoney:677, targetMoney:14350, timeLimitSec:181, modifiers:{incomeMul:0.94,costMul:1.26,eventBias:0}, ai:{skill:0.48,aggression:0.81}, note:"Metropolis: skala baru pengadilan." },
  { id:82, name:"Distrik Finansial", startMoney:670, targetMoney:14550, timeLimitSec:185, modifiers:{incomeMul:0.94,costMul:1.27,eventBias:0}, ai:{skill:0.49,aggression:0.82}, note:"Distrik finansial: kasus bernilai tinggi." },
  { id:83, name:"Menara Kaca", startMoney:663, targetMoney:14750, timeLimitSec:189, modifiers:{incomeMul:0.93,costMul:1.27,eventBias:0}, ai:{skill:0.5,aggression:0.83}, note:"Menara kaca; efisiensi wajib." },
  { id:84, name:"Terminal Baru", startMoney:656, targetMoney:14900, timeLimitSec:191, modifiers:{incomeMul:0.93,costMul:1.28,eventBias:0}, ai:{skill:0.5,aggression:0.84}, note:"Terminal baru memperluas jangkauan." },
  { id:85, name:"Sidang Raksasa", startMoney:649, targetMoney:15100, timeLimitSec:183, modifiers:{incomeMul:0.93,costMul:1.28,eventBias:1}, ai:{skill:0.51,aggression:0.85}, note:"Sidang raksasa dengan banyak pihak." },
  { id:86, name:"Kota Tanpa Tidur", startMoney:642, targetMoney:15300, timeLimitSec:197, modifiers:{incomeMul:0.93,costMul:1.29,eventBias:0}, ai:{skill:0.52,aggression:0.86}, note:"Kota tanpa tidur; kasus nonstop." },
  { id:87, name:"Kapasitas Maksimal", startMoney:635, targetMoney:15500, timeLimitSec:203, modifiers:{incomeMul:0.92,costMul:1.29,eventBias:0}, ai:{skill:0.52,aggression:0.87}, note:"Kapasitas maksimal diuji." },
  { id:88, name:"Audit Besar", startMoney:627, targetMoney:15700, timeLimitSec:205, modifiers:{incomeMul:0.92,costMul:1.3,eventBias:0}, ai:{skill:0.53,aggression:0.88}, note:"Audit besar; jangan boros." },
  { id:89, name:"Hakim Agung Kota", startMoney:620, targetMoney:15850, timeLimitSec:206, modifiers:{incomeMul:0.92,costMul:1.3,eventBias:0}, ai:{skill:0.53,aggression:0.89}, note:"Hakim agung kota: standar tinggi." },
  { id:90, name:"Sepuluh Menara", startMoney:653, targetMoney:16050, timeLimitSec:208, modifiers:{incomeMul:0.92,costMul:1.3,eventBias:0}, ai:{skill:0.54,aggression:0.9}, note:"Sepuluh menara, satu target." },
  { id:91, name:"Mahkamah Agung", startMoney:636, targetMoney:16250, timeLimitSec:208, modifiers:{incomeMul:0.93,costMul:1.36,eventBias:0}, ai:{skill:0.55,aggression:0.91}, note:"Mahkamah Agung: level tertinggi." },
  { id:92, name:"Kasasi Pertama", startMoney:629, targetMoney:16450, timeLimitSec:210, modifiers:{incomeMul:0.93,costMul:1.36,eventBias:0}, ai:{skill:0.55,aggression:0.92}, note:"Kasasi pertama; presisi tinggi." },
  { id:93, name:"Berkas Nasional", startMoney:622, targetMoney:16650, timeLimitSec:214, modifiers:{incomeMul:0.93,costMul:1.37,eventBias:0}, ai:{skill:0.56,aggression:0.93}, note:"Berkas nasional menumpuk." },
  { id:94, name:"Sidang Pleno", startMoney:615, targetMoney:16850, timeLimitSec:216, modifiers:{incomeMul:0.93,costMul:1.37,eventBias:0}, ai:{skill:0.56,aggression:0.94}, note:"Sidang pleno; semua mata tertuju." },
  { id:95, name:"Keputusan Besar", startMoney:608, targetMoney:17050, timeLimitSec:208, modifiers:{incomeMul:0.92,costMul:1.38,eventBias:1}, ai:{skill:0.57,aggression:0.95}, note:"Keputusan besar; lonjakan terakhir." },
  { id:96, name:"Hakim Legendaris", startMoney:601, targetMoney:17200, timeLimitSec:224, modifiers:{incomeMul:0.92,costMul:1.38,eventBias:0}, ai:{skill:0.58,aggression:0.96}, note:"Hakim legendaris; efisiensi puncak." },
  { id:97, name:"Ruang Sidang Utama", startMoney:594, targetMoney:17400, timeLimitSec:226, modifiers:{incomeMul:0.92,costMul:1.39,eventBias:0}, ai:{skill:0.58,aggression:0.97}, note:"Ruang sidang utama; kapasitas penuh." },
  { id:98, name:"Malam Putusan", startMoney:587, targetMoney:17600, timeLimitSec:230, modifiers:{incomeMul:0.92,costMul:1.39,eventBias:0}, ai:{skill:0.59,aggression:0.98}, note:"Malam putusan; waktu menipis." },
  { id:99, name:"Puncak Karier", startMoney:580, targetMoney:17800, timeLimitSec:234, modifiers:{incomeMul:0.91,costMul:1.4,eventBias:0}, ai:{skill:0.59,aggression:0.99}, note:"Puncak karier; hampir selesai." },
  { id:100, name:"Mahkamah Emas", startMoney:613, targetMoney:18000, timeLimitSec:236, modifiers:{incomeMul:0.91,costMul:1.4,eventBias:0}, ai:{skill:0.6,aggression:1}, note:"Level 100: capai target emas dan buka endless!" },
];

/* Deterministic RNG for endless generation (same algorithm as validation harness). */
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

const ENDLESS_NAMES_A = ["Mahkamah", "Distrik", "Gedung", "Sidang", "Arsip", "Putusan", "Kota", "Hakim"];
const ENDLESS_NAMES_B = ["Emas", "Baja", "Fajar", "Malam", "Besar", "Baru", "Pusat", "Akhir"];
const ENDLESS_NOTES = [
  "Target par-budget: bangun kapasitas lebih awal, lalu kumpulkan kas.",
  "Kasus acak seeded; jaga antrean agar reputasi tidak jatuh.",
  "Biaya tinggi: beli bangunan hanya saat benar-benar perlu.",
  "Pemasukan besar: kejar target sebelum waktu habis.",
];

function cloneLevel(def) {
  return { ...def, modifiers: { ...def.modifiers }, ai: { ...def.ai } };
}

/* Endless 101+: deterministik dari nomor level. Parameter dan target dihitung
   dengan par-budget konservatif yang sudah divalidasi reference bot. */
function generateEndlessLevel(n) {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(Number(n) || MAX_PREDEFINED + 1));
  const k = num - MAX_PREDEFINED;
  const rng = mulberry32(((num * 2654435761) ^ 0x9e3779b9) >>> 0);
  const costMul = +Math.min(1.6, 1.35 + Math.min(0.25, k * 0.0015) + rng() * 0.05).toFixed(2);
  const timeLimitSec = Math.min(320, 270 + Math.floor(k * 0.5) + Math.floor(rng() * 10));
  const startMoney = Math.max(Math.ceil(300 * costMul) + 100, Math.round(650 - Math.min(150, k * 0.8) + rng() * 60));
  const incomeMul = +Math.max(0.82, 0.94 - Math.min(0.08, k * 0.0005) + rng() * 0.04).toFixed(2);
  const eventBias = Math.floor(rng() * 3);
  const skill = +Math.min(0.9, 0.6 + k * 0.0015 + rng() * 0.02).toFixed(2);
  /* Par-budget konservatif: abaikan bonus eventBias positif dan asumsikan
     kapasitas efektif hanya 4 kasus/hari. Target = 60% dari budget. */
  const avg = Math.max(1.2, 2.5 + Math.min(0, eventBias));
  const est = startMoney + Math.max(0, timeLimitSec - 4) * Math.min(4, avg) * BASE_INCOME * incomeMul - 900;
  const floor = 18000 + (k - 1) * 50;
  const targetMoney = Math.max(
    Math.round((startMoney + 600) / 50) * 50,
    Math.min(floor, Math.floor(Math.max(0, est) * 0.6 / 50) * 50)
  );
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  return {
    id: num,
    name: pick(ENDLESS_NAMES_A) + " " + pick(ENDLESS_NAMES_B) + " #" + num,
    startMoney, targetMoney, timeLimitSec,
    modifiers: { incomeMul, costMul, eventBias },
    ai: { skill, aggression: 1 },
    note: pick(ENDLESS_NOTES) + " Skenario endless seeded.",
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
  return num <= MAX_PREDEFINED ? "Level " + num + "/" + MAX_PREDEFINED : "Endless " + (num - MAX_PREDEFINED) + " (Lv " + num + ")";
}

/* ---------------- campaign progress (versioned) ---------------- */

function freshCampaign() {
  return { version: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {}, bestRep: 0 };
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
        bestByLevel: (raw.bestByLevel && typeof raw.bestByLevel === "object") ? raw.bestByLevel : {},
        bestRep: Math.max(0, Math.floor(Number(raw.bestRep) || 0)),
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
      bestRep: Math.max(0, Math.floor(Number(campaign.bestRep) || 0)),
    }));
  } catch (_) { /* abaikan */ }
}

/* Internal untuk pengecekan data di Node (tanpa DOM). */
export const _test = {
  LEVELS, levelFor, generateEndlessLevel, levelLabel,
  CAMPAIGN_KEY, CAMPAIGN_SCHEMA, MAX_PREDEFINED,
  BASE_COSTS, BASE_CAPACITY, BASE_INCOME,
};

/* =========================================================================
 * MOUNT
 * ========================================================================= */

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { mode = "ai", room = null, category = META.category, onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  let intervalId = null;
  let campaign = loadCampaign();
  let campaignLevel = Math.max(1, campaign.unlocked || 1);
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;

  function isFrozen() { return paused || helpOpen || cheatsOpen; }

  const ui = createGameShell(root, {
    prefix: "courthouse-empire",
    category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "score", label: "UANG" },
        { key: "target", label: "TARGET" },
        { key: "day", label: "HARI" },
        { key: "best", label: "PROGRES", priority: "low" },
      ],
    },
    info: [
      { raw: '<span class="gui-chip">REPUTASI <b data-hud="rep">10</b></span>' },
      { raw: '<span class="gui-chip">KASUS <b data-hud="cases">0</b></span>' },
      { raw: '<span class="gui-chip">KAPASITAS <b data-hud="cap">0</b></span>' },
      { raw: '<span class="gui-chip" data-hud="levelname">Hari Pertama</span>' },
    ],
    controls: [
      { label: "Ruang Sidang ($500)", attrs: ' data-action="build-courtroom" title="Bangun ruang sidang"' },
      { label: "Sel Tahanan ($300)", attrs: ' data-action="build-cell" title="Bangun sel tahanan"' },
      { label: "Kantor ($400)", attrs: ' data-action="build-office" title="Bangun kantor"' },
      { label: "Kecepatan: 1x", attrs: ' data-action="toggle-speed" title="Ubah kecepatan simulasi"' },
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
              "Campaign: 100 level skenario pengadilan handcrafted, lalu level 101+ endless (generator seeded).",
              "Capai <b>target uang</b> sebelum batas hari habis. Uang di tangan dihitung, jadi belanja bangunan menunda target.",
            ],
          },
          {
            title: "Cara Main",
            items: [
              "Pilih jenis bangunan di bar kontrol, lalu klik kotak di papan untuk membangun.",
              "Setiap hari kasus masuk dan diproses sesuai kapasitas. Tiap kasus yang diproses menghasilkan uang.",
              "Ruang Sidang memproses 5 kasus/hari; Sel Tahanan 3 kasus/hari; Kantor menaikkan reputasi.",
              "Antrean yang menumpuk melebihi 2x kapasitas menurunkan reputasi. Reputasi adalah skor, bukan syarat menang.",
              "Tombol kecepatan mempercepat hari. Pause (P), restart (R), dan bantuan (H) tersedia.",
            ],
          },
          {
            title: "Bangunan",
            items: [
              "Ruang Sidang ($500): +5 kapasitas proses kasus.",
              "Sel Tahanan ($300): +3 kapasitas proses kasus.",
              "Kantor ($400): +1 reputasi tiap hari.",
              "Harga dan pemasukan bisa berubah tiap level (modifier campaign).",
            ],
          },
          {
            title: "Campaign & Progres",
            items: [
              "Progres disimpan di key berversi <code>courthouseEmpireCampaignV1</code>; level tertinggi yang terbuka otomatis dilanjutkan.",
              "Menang dengan adil membuka level berikutnya. Level 100 membuka endless 101+.",
              "Mode online/room tetap tersedia tanpa campaign: mainkan sandbox bersama seperti sebelumnya.",
            ],
          },
          {
            title: "Tips",
            items: [
              "Bangun kapasitas lebih awal: pemasukan hanya dari kasus yang diproses.",
              "Jangan beli bangunan melebihi kebutuhan antrean; sisa uang lebih cepat menuju target.",
              "Hari sepi: hemat kas. Hari sibuk: kapasitas adalah raja.",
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
          { key: "cheat", value: "time", label: "+30 hari", hint: "WAKTU" },
          { key: "cheat", value: "win", label: "Menang instan", hint: "MENANG" },
        ],
        note: "Cheat menandai level tidak sah - progres campaign tidak terbuka.",
      },
    },
  });

  const canvas = ui.canvas;

  /* ---------------- state ---------------- */

  function makeCampaignState(def) {
    return {
      v: 2,
      level: def.id,
      levelName: def.name,
      levelNote: def.note || "",
      endless: def.id > MAX_PREDEFINED,
      def,
      money: def.startMoney,
      day: 0,
      reputation: 10,
      casesPending: 0,
      buildings: [],
      buildMode: null,
      speed: 1,
      phase: "play",
      result: null,
      cheated: false,
    };
  }

  function makeOnlineState() {
    return {
      v: 2,
      level: 0,
      levelName: "Online",
      levelNote: "",
      endless: false,
      def: null,
      money: 1000,
      day: 1,
      reputation: 10,
      casesPending: 0,
      buildings: [],
      buildMode: null,
      speed: 1,
      phase: "online",
      result: null,
      cheated: false,
    };
  }

  function mods() { return (state && state.def && state.def.modifiers) || DEFAULT_MODS; }
  function ai() { return (state && state.def && state.def.ai) || DEFAULT_AI; }

  function buildingCost(type) {
    return Math.round(BASE_COSTS[type] * (mods().costMul));
  }

  function capacityNow() {
    if (!state) return 0;
    const courtrooms = state.buildings.filter((b) => b.type === "courtroom").length;
    const cells = state.buildings.filter((b) => b.type === "cell").length;
    const raw = courtrooms * BASE_CAPACITY.courtroom + cells * BASE_CAPACITY.cell;
    return Math.max(0, Math.floor(raw * (1 - 0.2 * (ai().skill || 0))));
  }

  /* ---------------- loop ---------------- */

  function startLoop() {
    if (intervalId) clearInterval(intervalId);
    if (!state) return;
    intervalId = setInterval(() => {
      if (online && !room.isHost) return; // host tetap satu-satunya yang menjalankan simulasi
      tick();
    }, 1000 / Math.max(1, state.speed || 1));
  }

  function tick() {
    if (!state || isFrozen()) return;
    if (state.phase !== "play" && state.phase !== "online") return;

    state.day += 1;
    const m = mods();
    const a = ai();
    const arrivals = Math.max(0, 1 + Math.floor(Math.random() * 4) + (m.eventBias || 0));
    state.casesPending += arrivals;

    const courtrooms = state.buildings.filter((b) => b.type === "courtroom").length;
    const cells = state.buildings.filter((b) => b.type === "cell").length;
    const offices = state.buildings.filter((b) => b.type === "office").length;
    const rawCapacity = courtrooms * BASE_CAPACITY.courtroom + cells * BASE_CAPACITY.cell;
    const capacity = Math.max(0, Math.floor(rawCapacity * (1 - 0.2 * (a.skill || 0))));
    const processed = Math.min(state.casesPending, capacity);
    state.casesPending -= processed;

    state.money += Math.round(processed * BASE_INCOME * (m.incomeMul ?? 1));
    state.reputation += Math.floor(processed / 5) + offices;

    if (capacity > 0 && state.casesPending > capacity * 2) {
      state.reputation = Math.max(0, state.reputation - (1 + Math.floor((a.aggression || 0) * 2)));
    }

    if (state.phase === "play" && state.def) {
      if (state.money >= state.def.targetMoney) { endLevel(true, "target"); return; }
      if (state.day >= state.def.timeLimitSec) { endLevel(false, "time"); return; }
    }
    publish();
  }

  function endLevel(win, reason) {
    if (!state || state.phase === "over") return;
    state.phase = "over";
    state.result = { win, reason, level: state.level, day: state.day, money: state.money };
    if (win && !state.cheated) {
      const key = String(state.level);
      const prev = Number(campaign.bestByLevel[key]) || 0;
      if (!prev || state.day < prev) campaign.bestByLevel[key] = state.day;
      if (state.level >= campaign.unlocked) campaign.unlocked = Math.min(MAX_LEVEL, state.level + 1);
      campaign.bestRep = Math.max(campaign.bestRep || 0, state.reputation);
      saveCampaign(campaign);
    }
    publish();
  }

  function startLevel(n) {
    campaignLevel = Math.max(1, Math.floor(Number(n) || 1));
    const def = levelFor(campaignLevel);
    state = makeCampaignState(def);
    paused = false;
    helpOpen = false;
    cheatsOpen = false;
    publish();
    startLoop();
  }

  function restartLevel() {
    if (online) {
      if (room.isHost) { state = makeOnlineState(); publish(); startLoop(); }
      return;
    }
    startLevel(state && state.level ? state.level : campaignLevel);
  }

  function nextLevel() {
    if (!state || !state.result || !state.result.win || state.cheated) return;
    startLevel(state.level + 1);
  }

  function applyCheat(id) {
    if (!state || online || !state.def) return;
    state.cheated = true;
    if (id === "money") {
      state.money += 1000;
      if (state.money >= state.def.targetMoney) { endLevel(true, "cheat"); return; }
    } else if (id === "time") {
      state.def.timeLimitSec += 30;
    } else if (id === "win") {
      state.money = Math.max(state.money, state.def.targetMoney);
      endLevel(true, "cheat");
      return;
    }
    publish();
  }

  /* ---------------- actions ---------------- */

  function applyAction(action) {
    if (!state || !action || !action.type) return;
    if (state.phase !== "play" && state.phase !== "online") return;
    if (action.type === "build") {
      const type = action.buildingType;
      if (!BASE_COSTS[type]) return;
      const cost = buildingCost(type);
      const exists = state.buildings.some((b) => b.x === action.x && b.y === action.y);
      if (!exists && state.money >= cost) {
        state.money -= cost;
        state.buildings.push({ type, x: action.x, y: action.y });
        publish();
      }
    } else if (action.type === "setBuildMode") {
      state.buildMode = action.mode === state.buildMode ? null : action.mode;
      publish();
    } else if (action.type === "toggleSpeed") {
      state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 3 : 1;
      publish();
      startLoop();
    }
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  /* ---------------- render ---------------- */

  function setChip(key, value) {
    ui.setChip(key, value);
  }

  function render() {
    if (!canvas || !state) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const cols = 12;
    const rows = 6;
    const cw = canvas.width / cols;
    const ch = canvas.height / rows;

    ctx.fillStyle = "#f9fafb";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = 1;
    for (let y = 0; y <= rows; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * ch);
      ctx.lineTo(canvas.width, y * ch);
      ctx.stroke();
    }
    for (let x = 0; x <= cols; x++) {
      ctx.beginPath();
      ctx.moveTo(x * cw, 0);
      ctx.lineTo(x * cw, canvas.height);
      ctx.stroke();
    }

    state.buildings.forEach((b) => {
      const x = b.x * cw;
      const y = b.y * ch;
      if (b.type === "courtroom") ctx.fillStyle = "#3b82f6";
      else if (b.type === "cell") ctx.fillStyle = "#6b7280";
      else ctx.fillStyle = "#10b981";

      const r = 8;
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(x + 4, y + 4, cw - 8, ch - 8, r);
        ctx.fill();
      } else {
        ctx.fillRect(x + 4, y + 4, cw - 8, ch - 8);
      }

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = b.type === "courtroom" ? "Sidang" : b.type === "cell" ? "Sel" : "Kantor";
      ctx.fillText(label, x + cw / 2, y + ch / 2);
    });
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
    ui.setButton("pause", { label: paused ? "Lanjut" : "Pause" });
  }

  function renderHud() {
    renderOverlays();
    const def = state && state.def;
    const levelNum = state ? state.level : campaignLevel;
    setChip("level", online ? "ONLINE" : (levelNum <= MAX_PREDEFINED ? levelNum + "/" + MAX_PREDEFINED : levelNum + "+"));
    setChip("score", "$" + (state ? state.money : 0));
    setChip("target", def ? "$" + def.targetMoney : "ONLINE");
    setChip("day", state ? (def ? state.day + "/" + def.timeLimitSec : String(state.day)) : "0");
    setChip("best", "Lv " + campaign.unlocked);
    setChip("rep", state ? state.reputation : 0);
    setChip("cases", state ? state.casesPending : 0);
    setChip("cap", state ? capacityNow() : 0);
    setChip("levelname", online ? "Room online" : (def ? def.name : "-"));

    ["courtroom", "cell", "office"].forEach((type) => {
      const btn = root.querySelector('[data-action="build-' + type + '"]');
      if (btn) btn.textContent = (type === "courtroom" ? "Ruang Sidang" : type === "cell" ? "Sel Tahanan" : "Kantor") + " ($" + buildingCost(type) + ")";
    });
    const speedBtn = root.querySelector('[data-action="toggle-speed"]');
    if (speedBtn) speedBtn.textContent = "Kecepatan: " + (state ? state.speed : 1) + "x";

    ["courtroom", "cell", "office"].forEach((type) => {
      const btn = root.querySelector('[data-action="build-' + type + '"]');
      if (btn) btn.classList.toggle("ce-sel", Boolean(state && state.buildMode === type));
    });

    const overTitle = root.querySelector("[data-over-title]");
    const overReason = root.querySelector("[data-over-reason]");
    const overScore = root.querySelector("[data-over-score]");
    const overNote = root.querySelector("[data-over-note]");
    const nextBtn = root.querySelector("[data-nextbtn]");
    if (state && state.result) {
      const r = state.result;
      const cheatWin = r.reason === "cheat";
      if (overTitle) {
        overTitle.textContent = r.win ? (cheatWin ? "Level selesai (cheat)" : "Level selesai!") : "Waktu habis";
        overTitle.className = r.win ? "ce-win" : "ce-lose";
      }
      if (overReason) {
        overReason.textContent = r.win
          ? (cheatWin ? "Target tercapai lewat cheat." : "Target " + "$" + state.def.targetMoney + " tercapai dalam " + state.day + " hari.")
          : "Kamu mengumpulkan " + "$" + state.money + " dari target " + "$" + state.def.targetMoney + ". Coba bangun kapasitas lebih awal.";
      }
      if (overScore) overScore.textContent = levelLabel(state.level) + " - " + state.levelName + " - sisa " + Math.max(0, state.def.timeLimitSec - state.day) + " hari - reputasi " + state.reputation;
      if (overNote) overNote.textContent = r.win && !state.cheated ? "Progres tersimpan: level " + campaign.unlocked + " terbuka." : "Belum ada progres baru dari level ini.";
      if (nextBtn) {
        nextBtn.hidden = !(r.win && !state.cheated);
        nextBtn.textContent = state.level >= MAX_PREDEFINED ? "Next endless" : "Level Berikutnya";
      }
    }
  }

  function publish() {
    render();
    renderHud();
    if (online && room.isHost) {
      room.publishState(state).catch(console.warn);
    }
  }

  /* ---------------- overlays ---------------- */

  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) { cheatsOpen = false; paused = false; }
    renderOverlays();
  }
  function toggleCheats(on) {
    cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; paused = false; }
    renderOverlays();
  }
  function togglePause(on) {
    paused = typeof on === "boolean" ? on : !paused;
    if (paused) { helpOpen = false; cheatsOpen = false; }
    renderOverlays();
  }

  /* ---------------- events ---------------- */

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

    if (t.closest('[data-action="build-courtroom"]')) { submitAction({ type: "setBuildMode", mode: "courtroom" }); return; }
    if (t.closest('[data-action="build-cell"]')) { submitAction({ type: "setBuildMode", mode: "cell" }); return; }
    if (t.closest('[data-action="build-office"]')) { submitAction({ type: "setBuildMode", mode: "office" }); return; }
    if (t.closest('[data-action="toggle-speed"]')) { submitAction({ type: "toggleSpeed" }); return; }

    if (canvas && event.target === canvas && state && state.buildMode && !isFrozen()) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const cols = 12;
      const rows = 6;
      const x = Math.floor(((event.clientX - rect.left) * scaleX) / (canvas.width / cols));
      const y = Math.floor(((event.clientY - rect.top) * scaleY) / (canvas.height / rows));
      if (x >= 0 && x < cols && y >= 0 && y < rows) {
        submitAction({ type: "build", buildingType: state.buildMode, x, y });
      }
    }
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
    room.onRoom((nextRoom) => {
      roomData = nextRoom;
      render();
    });
    if (room.isHost) {
      state = makeOnlineState();
      publish();
      startLoop();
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
      if (intervalId) clearInterval(intervalId);
      removeGameStyle(META.id);
    },
  };
}
