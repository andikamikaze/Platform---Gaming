/* ==== GAME: courier-company-empire.js ==== */
/* Courier Company Empire - simulation kurir.
 * Campaign: 100 level handcrafted (target uang + batas waktu) lalu endless 101+.
 * Mode room online yang lama tetap berjalan tanpa campaign.
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "courier-company-empire",
  name: "Courier Company Empire",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Kelola perusahaan kurir Anda: capai target uang tiap level sebelum waktu habis. Campaign 100 level handcrafted + endless 101+.",
  bg: ["#0f172a", "#1e293b"],
  bestKey: "courierCompanyEmpireBest",
};

const CITIES = [
  { id: 'jkt', name: 'Jakarta', x: 150, y: 300 },
  { id: 'bdg', name: 'Bandung', x: 250, y: 380 },
  { id: 'smg', name: 'Semarang', x: 450, y: 250 },
  { id: 'sby', name: 'Surabaya', x: 650, y: 350 },
  { id: 'mks', name: 'Makassar', x: 800, y: 400 }
];

const VEHICLE_TYPES = {
  motor: { name: 'Motor', speed: 1.5, capacity: 1, cost: 1000, color: '#fbbf24' },
  mobil: { name: 'Mobil', speed: 3.0, capacity: 3, cost: 4000, color: '#3b82f6' },
  truk: { name: 'Truk', speed: 2.0, capacity: 6, cost: 10000, color: '#ef4444' }
};

const PACKAGE_TYPES = {
  small: { name: 'Kecil', capacity: 1, rewardMult: 1.0 },
  medium: { name: 'Sedang', capacity: 2, rewardMult: 1.8 },
  large: { name: 'Besar', capacity: 4, rewardMult: 3.0 }
};

const SIZE_ORDER = ['small', 'medium', 'large'];
const SIZE_COLORS = { small: '#22c55e', medium: '#f59e0b', large: '#ef4444' };

/* ------------------------------------------------------------------ */
/* Campaign data & progress                                           */
/* ------------------------------------------------------------------ */

const CAMPAIGN_KEY = "courierCompanyEmpireCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const MAX_PREDEFINED = 100;
/* Progres lama (sebelum campaign) tidak dipakai lagi. */
const LEGACY_KEYS = ["courierCompanyEmpireBest"];

/* 100 level predefined handcrafted.
 * Shape: { id, name, seed, startMoney, targetMoney, timeLimitSec,
 *          modifiers:{ incomeMul, costMul, eventBias },
 *          ai:{ skill, aggression }, note }
 * - seed      : seed RNG paket (level deterministik).
 * - incomeMul : pengali hadiah paket.
 * - costMul   : pengali biaya cari paket & beli kendaraan.
 * - eventBias : -1..1, frekuensi paket otomatis (pasar ramai/sepi).
 * - ai.skill  : 0..1, kualitas paket (bias ke paket besar).
 * - ai.aggression : 0..1, tekanan waktu paket tersedia (cepat kedaluwarsa).
 * targetMoney divalidasi dengan reference-bot (lihat catatan implementasi).
 */
const LEVELS = [
  { id:1, name:"Kantor Pertama", seed:3249904181, startMoney:2000, targetMoney:4000, timeLimitSec:45, modifiers:{ incomeMul:1, costMul:1, eventBias:0.1 }, ai:{ skill:0.3, aggression:0.2 }, note:"Tutorial: cari paket, kirim dengan motor, lalu beli armada bila kas cukup." },
  { id:2, name:"Satu Motor", seed:624951085, startMoney:2000, targetMoney:4500, timeLimitSec:45, modifiers:{ incomeMul:1, costMul:1, eventBias:0.1 }, ai:{ skill:0.3, aggression:0.2 }, note:"Satu motor, satu rute. Jangan biarkan paket kedaluwarsa di gudang." },
  { id:3, name:"Rute Bandung", seed:3787433671, startMoney:2000, targetMoney:5000, timeLimitSec:45, modifiers:{ incomeMul:1, costMul:1, eventBias:0 }, ai:{ skill:0.3, aggression:0.25 }, note:"Rute Bandung-Jakarta: jarak pendek, pengiriman cepat, untung rutin." },
  { id:4, name:"Paket Pertama", seed:2265995820, startMoney:2000, targetMoney:5500, timeLimitSec:45, modifiers:{ incomeMul:1, costMul:1, eventBias:0.1 }, ai:{ skill:0.35, aggression:0.25 }, note:"Paket pertama: perhatikan kapasitas kendaraan sebelum menugaskan." },
  { id:5, name:"Pelanggan Setia", seed:3070682143, startMoney:2000, targetMoney:6000, timeLimitSec:45, modifiers:{ incomeMul:1, costMul:1, eventBias:0.2 }, ai:{ skill:0.35, aggression:0.3 }, note:"Pelanggan setia: jaga kas agar bisa terus mencari paket." },
  { id:6, name:"Dua Kota", seed:1549244292, startMoney:2200, targetMoney:6500, timeLimitSec:45, modifiers:{ incomeMul:1, costMul:1, eventBias:0.1 }, ai:{ skill:0.4, aggression:0.3 }, note:"Dua kota besar: paket jarak jauh memberi hadiah lebih besar." },
  { id:7, name:"Jam Sibuk", seed:893134318, startMoney:2200, targetMoney:7000, timeLimitSec:45, modifiers:{ incomeMul:1, costMul:1, eventBias:0.3 }, ai:{ skill:0.4, aggression:0.35 }, note:"Jam sibuk: paket datang lebih cepat; siapkan kendaraan menganggur." },
  { id:8, name:"Kirim Cepat", seed:864164853, startMoney:2200, targetMoney:7500, timeLimitSec:45, modifiers:{ incomeMul:1.05, costMul:1, eventBias:0.2 }, ai:{ skill:0.4, aggression:0.35 }, note:"Kirim cepat: masa berlaku paket singkat, kirim segera." },
  { id:9, name:"Modal Bertambah", seed:684429615, startMoney:2400, targetMoney:8000, timeLimitSec:45, modifiers:{ incomeMul:1, costMul:1, eventBias:0.1 }, ai:{ skill:0.45, aggression:0.4 }, note:"Modal bertambah: reinvestasi armada sebelum mengejar target." },
  { id:10, name:"Ujian Rintisan", seed:2473537499, startMoney:2400, targetMoney:8500, timeLimitSec:45, modifiers:{ incomeMul:1, costMul:1.05, eventBias:0.2 }, ai:{ skill:0.45, aggression:0.4 }, note:"Ujian rintisan: gabungkan pencarian, pengiriman, dan pembelian armada." },
  { id:11, name:"Gudang Kecil", seed:594818596, startMoney:2500, targetMoney:9000, timeLimitSec:60, modifiers:{ incomeMul:1, costMul:1, eventBias:0.1 }, ai:{ skill:0.45, aggression:0.4 }, note:"Gudang kecil: mulai bangun kapasitas armada." },
  { id:12, name:"Mobil Pertama", seed:1280411235, startMoney:2500, targetMoney:9500, timeLimitSec:60, modifiers:{ incomeMul:1, costMul:1, eventBias:0.2 }, ai:{ skill:0.5, aggression:0.45 }, note:"Mobil pertama: kendaraan cepat dengan kapasitas tiga." },
  { id:13, name:"Rute Surabaya", seed:1251441770, startMoney:2600, targetMoney:10000, timeLimitSec:60, modifiers:{ incomeMul:1, costMul:1.05, eventBias:0.1 }, ai:{ skill:0.5, aggression:0.45 }, note:"Rute Surabaya: lintasan jauh, butuh kecepatan." },
  { id:14, name:"Paket Besar", seed:3397830706, startMoney:2600, targetMoney:13500, timeLimitSec:60, modifiers:{ incomeMul:1, costMul:1.05, eventBias:0.3 }, ai:{ skill:0.5, aggression:0.5 }, note:"Paket besar: truk atau mobil penuh untuk muatan besar." },
  { id:15, name:"Truk Pertama", seed:3845235977, startMoney:2800, targetMoney:14000, timeLimitSec:60, modifiers:{ incomeMul:0.95, costMul:1.05, eventBias:0.2 }, ai:{ skill:0.55, aggression:0.5 }, note:"Truk pertama: kapasitas besar tapi lambat - pilih rute tepat." },
  { id:16, name:"Lintas Pulau", seed:1339376565, startMoney:2800, targetMoney:14500, timeLimitSec:60, modifiers:{ incomeMul:0.95, costMul:1.1, eventBias:0.1 }, ai:{ skill:0.55, aggression:0.55 }, note:"Lintas pulau: jarak maksimum, imbalan maksimum." },
  { id:17, name:"Hujan Semarang", seed:3279250222, startMoney:3000, targetMoney:15000, timeLimitSec:60, modifiers:{ incomeMul:0.95, costMul:1.1, eventBias:-0.2 }, ai:{ skill:0.55, aggression:0.55 }, note:"Hujan Semarang: pasar melambat; hemat biaya pencarian." },
  { id:18, name:"Pelabuhan Makassar", seed:1995999739, startMoney:3000, targetMoney:15500, timeLimitSec:60, modifiers:{ incomeMul:0.95, costMul:1.1, eventBias:0.2 }, ai:{ skill:0.6, aggression:0.6 }, note:"Pelabuhan Makassar: banyak paket besar dari pelabuhan." },
  { id:19, name:"Kontrak Korporat", seed:1458983449, startMoney:3200, targetMoney:16000, timeLimitSec:60, modifiers:{ incomeMul:0.9, costMul:1.1, eventBias:0.1 }, ai:{ skill:0.6, aggression:0.6 }, note:"Kontrak korporat: target lebih tinggi, waktu tetap terasa." },
  { id:20, name:"Ujian Kota", seed:1668201352, startMoney:3200, targetMoney:16500, timeLimitSec:60, modifiers:{ incomeMul:0.9, costMul:1.15, eventBias:0.2 }, ai:{ skill:0.6, aggression:0.65 }, note:"Ujian kota: semua mekanik dasar diuji." },
  { id:21, name:"Armada Dua", seed:3457309236, startMoney:3400, targetMoney:17000, timeLimitSec:75, modifiers:{ incomeMul:0.9, costMul:1.15, eventBias:0.1 }, ai:{ skill:0.6, aggression:0.6 }, note:"Armada dua: dua kendaraan menganggur mempercepat pengiriman." },
  { id:22, name:"Malam Panjang", seed:4023808191, startMoney:3400, targetMoney:17500, timeLimitSec:75, modifiers:{ incomeMul:0.9, costMul:1.15, eventBias:-0.3 }, ai:{ skill:0.65, aggression:0.7 }, note:"Malam panjang: waktu terbatas, manfaatkan setiap pengiriman." },
  { id:23, name:"Pasar Ramai", seed:414433534, startMoney:3600, targetMoney:18000, timeLimitSec:75, modifiers:{ incomeMul:0.9, costMul:1.15, eventBias:0.4 }, ai:{ skill:0.65, aggression:0.65 }, note:"Pasar ramai: paket melimpah; jangan kewalahan memilih." },
  { id:24, name:"Banjir Jakarta", seed:3696009804, startMoney:3600, targetMoney:18500, timeLimitSec:75, modifiers:{ incomeMul:0.85, costMul:1.2, eventBias:-0.4 }, ai:{ skill:0.65, aggression:0.75 }, note:"Banjir Jakarta: pasar sepi dan paket cepat hilang." },
  { id:25, name:"Jaringan Awal", seed:86635147, startMoney:3800, targetMoney:19000, timeLimitSec:75, modifiers:{ incomeMul:0.9, costMul:1.15, eventBias:0.2 }, ai:{ skill:0.7, aggression:0.7 }, note:"Jaringan awal: kota pertama bukan lagi satu-satunya." },
  { id:26, name:"Ekspansi Timur", seed:772227786, startMoney:3800, targetMoney:19500, timeLimitSec:75, modifiers:{ incomeMul:0.9, costMul:1.2, eventBias:0.1 }, ai:{ skill:0.7, aggression:0.7 }, note:"Ekspansi timur: rute Makassar mulai ramai." },
  { id:27, name:"Sokongan BBM", seed:1219633057, startMoney:4000, targetMoney:20000, timeLimitSec:75, modifiers:{ incomeMul:0.85, costMul:1.2, eventBias:-0.1 }, ai:{ skill:0.7, aggression:0.75 }, note:"Sokongan BBM: biaya operasional naik; jaga kas." },
  { id:28, name:"Kurir Andalan", seed:3008740941, startMoney:4000, targetMoney:20500, timeLimitSec:75, modifiers:{ incomeMul:0.9, costMul:1.2, eventBias:0.2 }, ai:{ skill:0.7, aggression:0.7 }, note:"Kurir andalan: efisiensi jadi kunci." },
  { id:29, name:"Rute Sulit", seed:2114443599, startMoney:4200, targetMoney:21000, timeLimitSec:75, modifiers:{ incomeMul:0.85, costMul:1.25, eventBias:-0.2 }, ai:{ skill:0.75, aggression:0.8 }, note:"Rute sulit: jarak jauh dan waktu ketat." },
  { id:30, name:"Ujian Ekspansi", seed:3427176747, startMoney:4200, targetMoney:21500, timeLimitSec:75, modifiers:{ incomeMul:0.85, costMul:1.25, eventBias:0.1 }, ai:{ skill:0.75, aggression:0.8 }, note:"Ujian ekspansi: pertahankan pertumbuhan saat biaya naik." },
  { id:31, name:"Dermaga Sibuk", seed:1278598387, startMoney:4400, targetMoney:22000, timeLimitSec:90, modifiers:{ incomeMul:0.85, costMul:1.25, eventBias:0.3 }, ai:{ skill:0.75, aggression:0.75 }, note:"Dermaga sibuk: paket besar berdatangan." },
  { id:32, name:"Cuaca Buruk", seed:2353144167, startMoney:4400, targetMoney:22500, timeLimitSec:90, modifiers:{ incomeMul:0.8, costMul:1.25, eventBias:-0.5 }, ai:{ skill:0.75, aggression:0.85 }, note:"Cuaca buruk: paket cepat kedaluwarsa." },
  { id:33, name:"Kontrak Pemerintah", seed:2411596297, startMoney:4600, targetMoney:23000, timeLimitSec:90, modifiers:{ incomeMul:0.85, costMul:1.25, eventBias:0.1 }, ai:{ skill:0.8, aggression:0.8 }, note:"Kontrak pemerintah: volume stabil, target menengah." },
  { id:34, name:"Layanan Ekspres", seed:4081610497, startMoney:4600, targetMoney:24000, timeLimitSec:90, modifiers:{ incomeMul:0.85, costMul:1.3, eventBias:0.2 }, ai:{ skill:0.8, aggression:0.8 }, note:"Layanan ekspres: kecepatan armada menentukan." },
  { id:35, name:"Malam Tahun Baru", seed:2321985278, startMoney:4800, targetMoney:27000, timeLimitSec:90, modifiers:{ incomeMul:0.85, costMul:1.3, eventBias:0.4 }, ai:{ skill:0.8, aggression:0.85 }, note:"Malam tahun baru: puncak permintaan, pasar sangat ramai." },
  { id:36, name:"Krisis BBM", seed:2173922129, startMoney:4800, targetMoney:29000, timeLimitSec:90, modifiers:{ incomeMul:0.8, costMul:1.35, eventBias:-0.3 }, ai:{ skill:0.8, aggression:0.9 }, note:"Krisis BBM: biaya tinggi; hindari pembelian berlebihan." },
  { id:37, name:"Rute Pelosok", seed:3216795820, startMoney:5000, targetMoney:33500, timeLimitSec:90, modifiers:{ incomeMul:0.8, costMul:1.35, eventBias:-0.2 }, ai:{ skill:0.85, aggression:0.85 }, note:"Rute pelosok: jarak jauh; perhitungkan waktu tempuh." },
  { id:38, name:"Kargo Laut", seed:2203404794, startMoney:5000, targetMoney:34500, timeLimitSec:90, modifiers:{ incomeMul:0.85, costMul:1.3, eventBias:0.1 }, ai:{ skill:0.85, aggression:0.85 }, note:"Kargo laut: muatan berat butuh kapasitas besar." },
  { id:39, name:"Operasi Malam", seed:1904575872, startMoney:5200, targetMoney:35500, timeLimitSec:90, modifiers:{ incomeMul:0.85, costMul:1.3, eventBias:-0.1 }, ai:{ skill:0.85, aggression:0.9 }, note:"Operasi malam: pasar aktif sampai larut." },
  { id:40, name:"Ujian Ekspansi II", seed:3693683756, startMoney:5200, targetMoney:36500, timeLimitSec:90, modifiers:{ incomeMul:0.8, costMul:1.35, eventBias:0.2 }, ai:{ skill:0.85, aggression:0.9 }, note:"Ujian ekspansi II: kombinasi cuaca dan biaya." },
  { id:41, name:"Jaringan Nasional", seed:4021995343, startMoney:5400, targetMoney:37500, timeLimitSec:100, modifiers:{ incomeMul:0.8, costMul:1.35, eventBias:0.1 }, ai:{ skill:0.85, aggression:0.9 }, note:"Jaringan nasional: lima kota, satu perusahaan." },
  { id:42, name:"Kota Metropolitan", seed:2262370124, startMoney:5400, targetMoney:41500, timeLimitSec:100, modifiers:{ incomeMul:0.85, costMul:1.3, eventBias:0.3 }, ai:{ skill:0.85, aggression:0.85 }, note:"Kota metropolitan: permintaan padat." },
  { id:43, name:"Harga Naik", seed:3932384324, startMoney:5600, targetMoney:42500, timeLimitSec:100, modifiers:{ incomeMul:0.8, costMul:1.4, eventBias:-0.1 }, ai:{ skill:0.9, aggression:0.9 }, note:"Harga naik: tarif barang naik, tapi biaya juga." },
  { id:44, name:"Armada Besar", seed:831056492, startMoney:5600, targetMoney:45000, timeLimitSec:100, modifiers:{ incomeMul:0.85, costMul:1.35, eventBias:0.2 }, ai:{ skill:0.9, aggression:0.9 }, note:"Armada besar: kelola banyak kendaraan sekaligus." },
  { id:45, name:"Pemadaman Listrik", seed:532227570, startMoney:5800, targetMoney:46000, timeLimitSec:100, modifiers:{ incomeMul:0.8, costMul:1.4, eventBias:-0.3 }, ai:{ skill:0.9, aggression:0.95 }, note:"Pemadaman listrik: operasi lambat dan pasar tidak menentu." },
  { id:46, name:"Musim Hujan", seed:2559522822, startMoney:5800, targetMoney:47000, timeLimitSec:100, modifiers:{ incomeMul:0.8, costMul:1.4, eventBias:-0.4 }, ai:{ skill:0.9, aggression:0.95 }, note:"Musim hujan: paket mudah hilang; kirim sebelum terlambat." },
  { id:47, name:"Kontrak Raksasa", seed:3753162286, startMoney:6000, targetMoney:48000, timeLimitSec:100, modifiers:{ incomeMul:0.85, costMul:1.35, eventBias:0.2 }, ai:{ skill:0.9, aggression:0.9 }, note:"Kontrak raksasa: target besar, waktu menengah." },
  { id:48, name:"Layanan Premium", seed:3962380189, startMoney:6000, targetMoney:49000, timeLimitSec:100, modifiers:{ incomeMul:0.9, costMul:1.35, eventBias:0.3 }, ai:{ skill:0.9, aggression:0.85 }, note:"Layanan premium: hadiah tinggi, pelanggan menuntut cepat." },
  { id:49, name:"Krisis Ekonomi", seed:591192900, startMoney:6200, targetMoney:50000, timeLimitSec:100, modifiers:{ incomeMul:0.75, costMul:1.45, eventBias:-0.3 }, ai:{ skill:0.95, aggression:0.95 }, note:"Krisis ekonomi: tarif rendah dan biaya tinggi - main aman." },
  { id:50, name:"Setengah Jalan", seed:292363978, startMoney:6200, targetMoney:57000, timeLimitSec:100, modifiers:{ incomeMul:0.85, costMul:1.4, eventBias:0.1 }, ai:{ skill:0.95, aggression:0.95 }, note:"Setengah jalan: setengah perjalanan kampanye." },
  { id:51, name:"Puncak Permintaan", seed:2351331319, startMoney:6400, targetMoney:65000, timeLimitSec:110, modifiers:{ incomeMul:0.85, costMul:1.4, eventBias:0.4 }, ai:{ skill:0.95, aggression:0.9 }, note:"Puncak permintaan: paket melimpah, kapasitas jadi kendala." },
  { id:52, name:"Badai Selatan", seed:202752959, startMoney:6400, targetMoney:66000, timeLimitSec:110, modifiers:{ incomeMul:0.8, costMul:1.4, eventBias:-0.5 }, ai:{ skill:0.95, aggression:1 }, note:"Badai selatan: pasar gelap dan tidak stabil." },
  { id:53, name:"Regulasi Baru", seed:1634579791, startMoney:6600, targetMoney:67000, timeLimitSec:110, modifiers:{ incomeMul:0.8, costMul:1.45, eventBias:-0.2 }, ai:{ skill:0.95, aggression:0.95 }, note:"Regulasi baru: biaya administrasi naik." },
  { id:54, name:"Balapan Rival", seed:1962891378, startMoney:6600, targetMoney:81500, timeLimitSec:110, modifiers:{ incomeMul:0.85, costMul:1.4, eventBias:0.2 }, ai:{ skill:1, aggression:0.95 }, note:"Balapan rival: tekanan waktu tinggi." },
  { id:55, name:"Ujian Jaringan", seed:322359843, startMoney:6800, targetMoney:84500, timeLimitSec:110, modifiers:{ incomeMul:0.85, costMul:1.4, eventBias:0.1 }, ai:{ skill:1, aggression:1 }, note:"Ujian jaringan: jaringan lima kota diuji penuh." },
  { id:56, name:"Persaingan Ketat", seed:2230561411, startMoney:6800, targetMoney:86000, timeLimitSec:110, modifiers:{ incomeMul:0.9, costMul:1.4, eventBias:0.2 }, ai:{ skill:0.9, aggression:0.9 }, note:"Persaingan ketat: efisiensi armada menentukan." },
  { id:57, name:"Inovasi Armada", seed:3305107191, startMoney:7000, targetMoney:87500, timeLimitSec:110, modifiers:{ incomeMul:0.95, costMul:1.4, eventBias:0.2 }, ai:{ skill:0.85, aggression:0.85 }, note:"Inovasi armada: campur motor, mobil, dan truk." },
  { id:58, name:"Rute Internasional", seed:2768090901, startMoney:7000, targetMoney:89000, timeLimitSec:110, modifiers:{ incomeMul:1, costMul:1.35, eventBias:0.3 }, ai:{ skill:0.8, aggression:0.8 }, note:"Rute internasional: paket besar dengan hadiah besar." },
  { id:59, name:"Zona Merah", seed:1246653050, startMoney:7200, targetMoney:90500, timeLimitSec:110, modifiers:{ incomeMul:0.85, costMul:1.45, eventBias:-0.4 }, ai:{ skill:0.95, aggression:1 }, note:"Zona merah: paket cepat hilang, risiko tinggi." },
  { id:60, name:"Ujian Persaingan", seed:4139276179, startMoney:7200, targetMoney:101000, timeLimitSec:110, modifiers:{ incomeMul:0.9, costMul:1.4, eventBias:0.1 }, ai:{ skill:0.9, aggression:0.9 }, note:"Ujian persaingan: target menengah dengan tekanan tinggi." },
  { id:61, name:"Ekspansi Global", seed:2141463592, startMoney:7400, targetMoney:156500, timeLimitSec:120, modifiers:{ incomeMul:1.05, costMul:1.35, eventBias:0.3 }, ai:{ skill:0.8, aggression:0.8 }, note:"Ekspansi global: pasar bergerak lebih cepat." },
  { id:62, name:"Tarif Baru", seed:1096400477, startMoney:7400, targetMoney:159000, timeLimitSec:120, modifiers:{ incomeMul:0.95, costMul:1.4, eventBias:0.1 }, ai:{ skill:0.85, aggression:0.85 }, note:"Tarif baru: pendapatan naik; biaya ikut naik." },
  { id:63, name:"Pelanggan VIP", seed:440290503, startMoney:7600, targetMoney:161500, timeLimitSec:120, modifiers:{ incomeMul:1.1, costMul:1.35, eventBias:0.4 }, ai:{ skill:0.75, aggression:0.75 }, note:"Pelanggan VIP: paket besar dan mahal." },
  { id:64, name:"Krisis Rantai Pasok", seed:3483679405, startMoney:7600, targetMoney:164000, timeLimitSec:120, modifiers:{ incomeMul:0.85, costMul:1.5, eventBias:-0.4 }, ai:{ skill:1, aggression:1 }, note:"Krisis rantai pasok: biaya tinggi, pasar tidak stabil." },
  { id:65, name:"Teknologi Baru", seed:4169272044, startMoney:7800, targetMoney:166500, timeLimitSec:120, modifiers:{ incomeMul:1.15, costMul:1.35, eventBias:0.2 }, ai:{ skill:0.7, aggression:0.7 }, note:"Teknologi baru: armada modern mempercepat pengiriman." },
  { id:66, name:"Pasar Malam", seed:2766927877, startMoney:7800, targetMoney:195500, timeLimitSec:120, modifiers:{ incomeMul:1.2, costMul:1.35, eventBias:0.5 }, ai:{ skill:0.7, aggression:0.7 }, note:"Pasar malam: pasar sangat ramai." },
  { id:67, name:"Harga Kompetitif", seed:141974781, startMoney:8000, targetMoney:198500, timeLimitSec:120, modifiers:{ incomeMul:1, costMul:1.45, eventBias:0.1 }, ai:{ skill:0.8, aggression:0.8 }, note:"Harga kompetitif: hadiah naik, biaya operasional tinggi." },
  { id:68, name:"Jaringan Cepat", seed:3423551051, startMoney:8000, targetMoney:256500, timeLimitSec:120, modifiers:{ incomeMul:1.2, costMul:1.4, eventBias:0.3 }, ai:{ skill:0.7, aggression:0.75 }, note:"Jaringan cepat: kecepatan jadi kunci." },
  { id:69, name:"Operasi Besar", seed:1394066375, startMoney:8200, targetMoney:260500, timeLimitSec:120, modifiers:{ incomeMul:1.25, costMul:1.4, eventBias:0.2 }, ai:{ skill:0.7, aggression:0.75 }, note:"Operasi besar: banyak kendaraan, banyak paket." },
  { id:70, name:"Ujian Persaingan II", seed:142487981, startMoney:8200, targetMoney:264500, timeLimitSec:120, modifiers:{ incomeMul:1.2, costMul:1.45, eventBias:0.3 }, ai:{ skill:0.75, aggression:0.8 }, note:"Ujian persaingan II: siap hadapi tekanan." },
  { id:71, name:"Korporasi Kecil", seed:2796923742, startMoney:8400, targetMoney:301500, timeLimitSec:130, modifiers:{ incomeMul:1.3, costMul:1.45, eventBias:0.2 }, ai:{ skill:0.75, aggression:0.8 }, note:"Korporasi kecil: naik kelas dari kurir lokal." },
  { id:72, name:"Saham Publik", seed:1870954311, startMoney:8400, targetMoney:345000, timeLimitSec:130, modifiers:{ incomeMul:1.3, costMul:1.45, eventBias:0.3 }, ai:{ skill:0.7, aggression:0.75 }, note:"Saham publik: target besar; jaga arus kas." },
  { id:73, name:"Audit Internal", seed:1095750653, startMoney:8600, targetMoney:350500, timeLimitSec:130, modifiers:{ incomeMul:1.2, costMul:1.5, eventBias:0.1 }, ai:{ skill:0.8, aggression:0.85 }, note:"Audit internal: efisiensi biaya diuji." },
  { id:74, name:"Kontrak Multinasional", seed:2527577485, startMoney:8600, targetMoney:359000, timeLimitSec:130, modifiers:{ incomeMul:1.4, costMul:1.45, eventBias:0.3 }, ai:{ skill:0.7, aggression:0.75 }, note:"Kontrak multinasional: volume besar, margin tinggi." },
  { id:75, name:"Kargo Udara", seed:3332263808, startMoney:8800, targetMoney:364500, timeLimitSec:130, modifiers:{ incomeMul:1.45, costMul:1.45, eventBias:0.4 }, ai:{ skill:0.7, aggression:0.7 }, note:"Kargo udara: paket jarak jauh dan besar." },
  { id:76, name:"Bandara Sibuk", seed:2795247518, startMoney:8800, targetMoney:370000, timeLimitSec:130, modifiers:{ incomeMul:1.4, costMul:1.5, eventBias:0.2 }, ai:{ skill:0.75, aggression:0.8 }, note:"Bandara sibuk: paket berdatangan dari segala arah." },
  { id:77, name:"Serangan Cyber", seed:2139137544, startMoney:9000, targetMoney:376000, timeLimitSec:130, modifiers:{ incomeMul:1.2, costMul:1.6, eventBias:-0.3 }, ai:{ skill:0.85, aggression:0.9 }, note:"Serangan cyber: sistem operasi terganggu; pasar kacau." },
  { id:78, name:"Pemulihan Pasar", seed:2586542815, startMoney:9000, targetMoney:382000, timeLimitSec:130, modifiers:{ incomeMul:1.3, costMul:1.5, eventBias:0.2 }, ai:{ skill:0.8, aggression:0.85 }, note:"Pemulihan pasar: pasar pulih perlahan." },
  { id:79, name:"Armada Modern", seed:469636544, startMoney:9200, targetMoney:388000, timeLimitSec:130, modifiers:{ incomeMul:1.5, costMul:1.45, eventBias:0.3 }, ai:{ skill:0.7, aggression:0.7 }, note:"Armada modern: semua jenis kendaraan tersedia." },
  { id:80, name:"Ujian Korporasi", seed:3719540725, startMoney:9200, targetMoney:394000, timeLimitSec:130, modifiers:{ incomeMul:1.45, costMul:1.5, eventBias:0.2 }, ai:{ skill:0.75, aggression:0.8 }, note:"Ujian korporasi: target besar dengan biaya tinggi." },
  { id:81, name:"IPO Pertama", seed:1602634454, startMoney:9400, targetMoney:495500, timeLimitSec:140, modifiers:{ incomeMul:1.55, costMul:1.5, eventBias:0.3 }, ai:{ skill:0.7, aggression:0.75 }, note:"IPO pertama: perusahaan terbuka, target melonjak." },
  { id:82, name:"Tekanan Investor", seed:4018882847, startMoney:9400, targetMoney:503000, timeLimitSec:140, modifiers:{ incomeMul:1.4, costMul:1.55, eventBias:0.1 }, ai:{ skill:0.8, aggression:0.85 }, note:"Tekanan investor: hasil harus konsisten." },
  { id:83, name:"Efisiensi Total", seed:885882926, startMoney:9600, targetMoney:511000, timeLimitSec:140, modifiers:{ incomeMul:1.5, costMul:1.5, eventBias:0.2 }, ai:{ skill:0.75, aggression:0.8 }, note:"Efisiensi total: minimal pemborosan." },
  { id:84, name:"Kargo Global", seed:1095100829, startMoney:9600, targetMoney:519000, timeLimitSec:140, modifiers:{ incomeMul:1.6, costMul:1.5, eventBias:0.4 }, ai:{ skill:0.7, aggression:0.7 }, note:"Kargo global: pesanan internasional membanjir." },
  { id:85, name:"Ujian Korporasi II", seed:2288740293, startMoney:9800, targetMoney:527000, timeLimitSec:140, modifiers:{ incomeMul:1.6, costMul:1.55, eventBias:0.3 }, ai:{ skill:0.75, aggression:0.8 }, note:"Ujian korporasi II: hadapi pasar global." },
  { id:86, name:"Menuju Puncak", seed:378349301, startMoney:10000, targetMoney:535000, timeLimitSec:140, modifiers:{ incomeMul:1.65, costMul:1.55, eventBias:0.2 }, ai:{ skill:0.75, aggression:0.8 }, note:"Menuju puncak: satu langkah lagi." },
  { id:87, name:"Rival Terakhir", seed:1214707713, startMoney:10000, targetMoney:543500, timeLimitSec:140, modifiers:{ incomeMul:1.6, costMul:1.6, eventBias:0.1 }, ai:{ skill:0.8, aggression:0.85 }, note:"Rival terakhir: tekanan waktu maksimum." },
  { id:88, name:"Badai Ekonomi", seed:1273159843, startMoney:10200, targetMoney:552000, timeLimitSec:140, modifiers:{ incomeMul:1.4, costMul:1.7, eventBias:-0.3 }, ai:{ skill:0.9, aggression:0.95 }, note:"Badai ekonomi: biaya melonjak, tarif tidak." },
  { id:89, name:"Kekaisaran Kurir", seed:21581449, startMoney:10200, targetMoney:560500, timeLimitSec:140, modifiers:{ incomeMul:1.7, costMul:1.55, eventBias:0.3 }, ai:{ skill:0.7, aggression:0.75 }, note:"Kekaisaran kurir: armada besar, pasar luas." },
  { id:90, name:"Ujian Legenda", seed:1183548824, startMoney:10400, targetMoney:594500, timeLimitSec:140, modifiers:{ incomeMul:1.7, costMul:1.6, eventBias:0.2 }, ai:{ skill:0.8, aggression:0.85 }, note:"Ujian legenda: semua mekanik digabung." },
  { id:91, name:"Jaringan Dunia", seed:2734469340, startMoney:10600, targetMoney:846000, timeLimitSec:150, modifiers:{ incomeMul:1.75, costMul:1.6, eventBias:0.4 }, ai:{ skill:0.7, aggression:0.75 }, note:"Jaringan dunia: operasi tanpa batas kota." },
  { id:92, name:"Krisis Global", seed:3689921436, startMoney:10600, targetMoney:859000, timeLimitSec:150, modifiers:{ incomeMul:1.5, costMul:1.75, eventBias:-0.4 }, ai:{ skill:0.9, aggression:1 }, note:"Krisis global: pasar ekstrem." },
  { id:93, name:"Penguasaan Pasar", seed:2049389901, startMoney:10800, targetMoney:872000, timeLimitSec:150, modifiers:{ incomeMul:1.8, costMul:1.6, eventBias:0.3 }, ai:{ skill:0.7, aggression:0.75 }, note:"Penguasaan pasar: target tertinggi sejauh ini." },
  { id:94, name:"Logistik Masa Depan", seed:2854076224, startMoney:10800, targetMoney:885500, timeLimitSec:150, modifiers:{ incomeMul:1.85, costMul:1.6, eventBias:0.4 }, ai:{ skill:0.7, aggression:0.8 }, note:"Logistik masa depan: teknologi dan armada modern." },
  { id:95, name:"Kekuatan Penuh", seed:3063294127, startMoney:11000, targetMoney:899000, timeLimitSec:150, modifiers:{ incomeMul:1.9, costMul:1.65, eventBias:0.3 }, ai:{ skill:0.75, aggression:0.8 }, note:"Kekuatan penuh: seluruh jaringan bekerja." },
  { id:96, name:"Badai Sempurna", seed:2526277837, startMoney:11000, targetMoney:912500, timeLimitSec:150, modifiers:{ incomeMul:1.7, costMul:1.8, eventBias:-0.5 }, ai:{ skill:0.9, aggression:1 }, note:"Badai sempurna: cuaca dan ekonomi terburuk." },
  { id:97, name:"Sang Legenda", seed:20418425, startMoney:11200, targetMoney:926500, timeLimitSec:150, modifiers:{ incomeMul:1.95, costMul:1.65, eventBias:0.4 }, ai:{ skill:0.7, aggression:0.8 }, note:"Sang legenda: target puncak." },
  { id:98, name:"Warisan Kurir", seed:825104748, startMoney:11200, targetMoney:940500, timeLimitSec:150, modifiers:{ incomeMul:2, costMul:1.7, eventBias:0.5 }, ai:{ skill:0.7, aggression:0.85 }, note:"Warisan kurir: nama besar dipertaruhkan." },
  { id:99, name:"Hampir Sempurna", seed:4106681018, startMoney:11400, targetMoney:955000, timeLimitSec:150, modifiers:{ incomeMul:2, costMul:1.75, eventBias:0.4 }, ai:{ skill:0.8, aggression:0.9 }, note:"Hampir sempurna: ujian terakhir sebelum puncak." },
  { id:100, name:"Kaisar Kurir", seed:3450571044, startMoney:11400, targetMoney:969500, timeLimitSec:150, modifiers:{ incomeMul:2, costMul:1.8, eventBias:0.5 }, ai:{ skill:0.85, aggression:0.95 }, note:"Kaisar Kurir: level terakhir campaign; setelah ini endless 101+." },
];

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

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

function levelFor(n) {
  const num = Math.max(1, Math.floor(+n || 1));
  if (num <= MAX_PREDEFINED) return LEVELS[num - 1];
  return generateEndlessLevel(num);
}

/* Endless 101+: deterministic per level, difficulty grows then plateaus. */
function generateEndlessLevel(n) {
  const num = Math.max(MAX_PREDEFINED + 1, Math.floor(+n || (MAX_PREDEFINED + 1)));
  const k = num - MAX_PREDEFINED; /* 1-based endless index */
  const rnd = mulberry32((num * 2654435761) >>> 0);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const timeLimitSec = Math.min(180, 150 + Math.floor((k - 1) / 5) * 5);
  const startMoney = Math.min(20000, 11400 + Math.floor((k - 1) / 4) * 400);
  const targetMoney = Math.round((969500 + Math.min(600000, k * 14000) + rnd() * 8000) / 500) * 500;
  const incomeMul = Math.min(2.2, 2.0 + Math.min(0.2, (k - 1) * 0.005));
  const costMul = Math.min(1.9, 1.8 + Math.min(0.1, (k - 1) * 0.002));
  const eventBias = Math.min(0.6, 0.5 + Math.floor(k / 10) * 0.01);
  const skill = Math.min(0.95, 0.85 + Math.floor(k / 20) * 0.02);
  const aggression = Math.min(1, 0.95 + Math.floor(k / 20) * 0.02);
  const namesA = ["Endless", "Jaringan", "Kargo", "Operasi", "Rute", "Armada"];
  const namesB = ["Global", "Nusantara", "Badai", "Malam", "Emas", "Ekstrem"];
  const name = pick(namesA) + " " + pick(namesB) + " #" + num;
  const seed = ((num * 2654435761) ^ Math.floor(rnd() * 4294967296)) >>> 0;
  return {
    id: num, name, seed, startMoney, targetMoney, timeLimitSec,
    modifiers: { incomeMul, costMul, eventBias },
    ai: { skill, aggression },
    note: "Skenario endless (seeded): target naik bertahap, ekonomi makin ketat.",
    endless: true,
  };
}

function loadCampaign() {
  try { for (const key of LEGACY_KEYS) localStorage.removeItem(key); } catch (e) { /* storage blocked */ }
  try {
    const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
    if (!raw || raw.schema !== CAMPAIGN_SCHEMA) {
      return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {} };
    }
    return {
      schema: CAMPAIGN_SCHEMA,
      unlocked: clamp(Math.floor(+raw.unlocked || 1), 1, 999999),
      bestByLevel: (raw.bestByLevel && typeof raw.bestByLevel === "object") ? raw.bestByLevel : {},
    };
  } catch (e) {
    return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {} };
  }
}

function saveCampaign(prog) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      unlocked: clamp(Math.floor(+prog.unlocked || 1), 1, 999999),
      bestByLevel: prog.bestByLevel || {},
    }));
  } catch (e) { /* storage blocked */ }
}

/* ------------------------------------------------------------------ */
/* Mount                                                              */
/* ------------------------------------------------------------------ */

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const campaignMode = !online;
  let state = null;
  let gameInterval = null;
  let helpOpen = false;
  let pauseOpen = false;

  const campaign = campaignMode ? loadCampaign() : { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {} };
  let campaignLevel = campaign.unlocked || 1;

  const fmtRp = (n) => "Rp" + Math.round(+n || 0).toLocaleString("id-ID");
  const formatClock = (ms) => {
    const total = Math.max(0, Math.ceil((+ms || 0) / 1000));
    return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
  };
  const infoChips = campaignMode ? [
    { raw: '<span class="gui-chip" data-chip="level">LEVEL <b data-hud="level">1</b></span>' },
    { raw: '<span class="gui-chip" data-chip="money"><i class="gui-dot" style="background:#fbbf24"></i>UANG <b data-hud="money">Rp2.000</b></span>' },
    { raw: '<span class="gui-chip" data-chip="goal"><i class="gui-dot" style="background:#22c55e"></i>TARGET <b data-hud="goal">Rp4.000</b></span>' },
    { raw: '<span class="gui-chip" data-chip="clock"><i class="gui-dot" style="background:#38bdf8"></i>WAKTU <b data-hud="clock">0:45</b></span>' },
    { raw: '<span class="gui-chip" data-chip="fleet">ARMADA <b data-hud="fleet">1</b></span>' },
    { raw: '<span class="gui-chip" data-chip="cargo">KIRIM <b data-hud="cargo">0</b> / SIAP <b data-hud="avail">0</b></span>' },
  ] : [
    { raw: '<span class="gui-chip" data-chip="money"><i class="gui-dot" style="background:#fbbf24"></i>UANG <b data-hud="money">Rp2.000</b></span>' },
    { raw: '<span class="gui-chip" data-chip="day">HARI <b data-hud="day">1</b></span>' },
    { raw: '<span class="gui-chip" data-chip="fleet">ARMADA <b data-hud="fleet">1</b></span>' },
    { raw: '<span class="gui-chip" data-chip="cargo">KIRIM <b data-hud="cargo">0</b> / SIAP <b data-hud="avail">0</b></span>' },
  ];
  const overlayDefs = {
    help: {
      title: "Cara Bermain Courier Company Empire",
      sections: [
        { title: "Tujuan", items: [
          "Mode campaign: 100 level skenario kurir handcrafted, lalu level 101+ endless (generator seeded).",
          "Capai target uang sebelum waktu habis. Modal awal, kondisi pasar, dan target berbeda tiap level.",
          "Menang membuka level berikutnya; progres tersimpan otomatis dan game melanjutkan dari level terbuka.",
        ] },
        { title: "Cara Main", items: [
          "Klik 'Cari Paket' untuk mendapat pesanan (biaya dasar Rp100 x modifier level).",
          "Beli kendaraan: Motor (cepat, kapasitas 1), Mobil (sangat cepat, kapasitas 3), Truk (lambat, kapasitas 6).",
          "Klik 'Kirim Semua' untuk menugaskan kendaraan yang menganggur ke paket tersedia.",
          "Kendaraan bergerak otomatis; hadiah paket dibayar saat kendaraan tiba di kota tujuan.",
          "Paket tersedia punya masa berlaku - kirim sebelum kedaluwarsa.",
        ] },
        { title: "Tips", items: [
          "Sisakan kas untuk mencari paket; jangan beli armada berlebihan saat uang tipis.",
          "Paket besar butuh kapasitas besar (truk atau mobil penuh).",
          "Saat pasar sepi, hemat biaya pencarian; saat pasar ramai, siapkan kapasitas.",
          "H: bantuan · P / Esc: jeda · Restart mengulang level saat ini.",
        ] },
        { title: "Mode", paragraphs: [
          "Campaign berjalan solo. Mode room online yang lama tetap tersedia tanpa campaign.",
        ] },
      ],
      primary: "Mengerti!",
      primaryAction: "help-close",
    },
  };
  if (campaignMode) {
    overlayDefs.ready = {
      title: "Courier Company Empire",
      tag: "CAMPAIGN",
      body: '<p data-ready-intro></p><p data-ready-best></p>',
      primary: "Mulai Level",
      primaryAction: "start",
      actions: [{ label: "Keluar", attrs: " data-exit" }],
    };
    overlayDefs.over = {
      title: '<span data-over-title>Selesai</span>',
      body: '<p data-over-reason></p><p data-over-score></p>',
      footHTML: '<div class="gui-foot"><button class="gui-btn gui-primary" type="button" data-act="next" data-nextbtn hidden>Level Berikutnya</button><button class="gui-btn" type="button" data-act="retry" data-retrybtn>Ulangi Level</button><button class="gui-btn" type="button" data-exit>Keluar</button></div>',
    };
    overlayDefs.pause = {
      title: "Jeda",
      body: "<p>Permainan dijeda. Lanjutkan atau ulangi level.</p>",
      primary: "Lanjut",
      primaryAction: "resume",
      actions: [{ label: "Ulangi Level", attrs: ' data-act="retry"' }, { label: "Keluar", attrs: " data-exit" }],
    };
  }

  const ui = createGameShell(root, {
    prefix: "courier-empire",
    category,
    hud: {
      hiddenChips: ["day", "score", "best", "target"],
      hiddenActions: campaignMode ? ["cheats"] : ["cheats", "pause", "restart"],
    },
    info: infoChips,
    controls: [
      { label: "Cari Paket", attrs: ' data-action="spawn-package"' },
      { label: "Kirim Semua", attrs: ' data-action="dispatch-all"' },
      { label: "Motor", attrs: ' data-action="buy-motor"' },
      { label: "Mobil", attrs: ' data-action="buy-mobil"' },
      { label: "Truk", attrs: ' data-action="buy-truk"' },
    ],
    board: { type: "canvas", width: 960, height: 540 },
    overlays: overlayDefs,
  });

  const canvasEl = root.querySelector("[data-board] canvas");
  const ctx = canvasEl ? canvasEl.getContext("2d") : null;
  const ovReady = root.querySelector('[data-ov="ready"]');
  const ovOver = root.querySelector('[data-ov="over"]');
  const ovPause = root.querySelector('[data-ov="pause"]');
  const ovHelp = root.querySelector('[data-ov="help"]');
  const readyIntro = root.querySelector("[data-ready-intro]");
  const readyBest = root.querySelector("[data-ready-best]");
  const overTitle = root.querySelector("[data-over-title]");
  const overReason = root.querySelector("[data-over-reason]");
  const overScore = root.querySelector("[data-over-score]");
  const nextBtn = root.querySelector("[data-nextbtn]");

  function isFrozen() {
    if (!campaignMode) return false;
    return helpOpen || pauseOpen || !state || state.phase !== "play";
  }

  function searchCost() { return Math.round(100 * (state && state.mods ? state.mods.costMul : 1)); }
  function vehicleCost(type) { return Math.round(VEHICLE_TYPES[type].cost * (state && state.mods ? state.mods.costMul : 1)); }

  function nextRandom() {
    if (state && state.rngSeed != null) {
      let s = state.rngSeed >>> 0;
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      state.rngSeed = s;
      return s / 4294967296;
    }
    return Math.random();
  }

  function uid(prefix) {
    state.idSeq = (state.idSeq || 0) + 1;
    return prefix + state.idSeq;
  }

  function makeVehicle(type) {
    const t = VEHICLE_TYPES[type];
    return {
      id: uid("v"),
      type,
      x: CITIES[0].x,
      y: CITIES[0].y,
      targetCityId: null,
      carrying: 0,
      maxCapacity: t.capacity,
    };
  }

  function pickPackageSize() {
    if (!state.market) return SIZE_ORDER[Math.floor(nextRandom() * SIZE_ORDER.length)];
    const skill = state.market.skill;
    const bias = state.mods ? state.mods.eventBias : 0;
    const wLarge = clamp(0.14 + 0.10 * skill + 0.07 * bias, 0.06, 0.42);
    const wMedium = clamp(0.30 + 0.04 * skill, 0.20, 0.45);
    const wSmall = Math.max(0.12, 1 - wLarge - wMedium);
    const r = nextRandom() * (wSmall + wMedium + wLarge);
    if (r < wSmall) return "small";
    if (r < wSmall + wMedium) return "medium";
    return "large";
  }

  function spawnPackage() {
    if (!state) return;
    const cost = searchCost();
    if (state.money < cost) return;
    state.money -= cost;
    if (state.stats) state.stats.spent += cost;
    const from = CITIES[Math.floor(nextRandom() * CITIES.length)];
    let to = CITIES[Math.floor(nextRandom() * CITIES.length)];
    while (to.id === from.id) to = CITIES[Math.floor(nextRandom() * CITIES.length)];
    const size = pickPackageSize();
    const pkgType = PACKAGE_TYPES[size];
    const dist = Math.sqrt(Math.pow(to.x - from.x, 2) + Math.pow(to.y - from.y, 2));
    const incomeMul = state.mods ? state.mods.incomeMul : 1;
    const reward = Math.floor(dist * 10 * pkgType.rewardMult * incomeMul + nextRandom() * 200);
    const aggression = state.market ? state.market.aggression : 0;
    const timeLeft = Math.max(30, Math.floor((dist * 2 + 150) * (1 - 0.25 * aggression)));
    state.availablePackages.push({
      id: uid("pkg_"),
      fromId: from.id,
      toId: to.id,
      size,
      capacity: pkgType.capacity,
      reward,
      timeLeft,
    });
  }

  function buyVehicle(type) {
    if (!state || !VEHICLE_TYPES[type]) return;
    const cost = vehicleCost(type);
    if (state.money < cost) return;
    state.money -= cost;
    if (state.stats) state.stats.spent += cost;
    state.vehicles.push(makeVehicle(type));
  }

  function dispatchAll() {
    if (!state) return;
    const idleVehicles = state.vehicles.filter(v => v.targetCityId === null);
    for (const pkg of [...state.availablePackages]) {
      if (idleVehicles.length === 0) break;
      const vehicle = idleVehicles.find(v => (v.maxCapacity - (v.carrying || 0)) >= pkg.capacity);
      if (vehicle) {
        vehicle.targetCityId = pkg.toId;
        vehicle.carrying = (vehicle.carrying || 0) + pkg.capacity;
        state.packages.push({ ...pkg, assignedVehicleId: vehicle.id });
        state.availablePackages = state.availablePackages.filter(p => p.id !== pkg.id);
      }
    }
  }

  function applyAction(action) {
    if (!state) return;
    if (campaignMode && state.phase !== "play") return;
    if (action.type === 'spawn-package') spawnPackage();
    else if (action.type === 'buy-motor') buyVehicle('motor');
    else if (action.type === 'buy-mobil') buyVehicle('mobil');
    else if (action.type === 'buy-truk') buyVehicle('truk');
    else if (action.type === 'dispatch-all') dispatchAll();
    publish();
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action);
  }

  function startGameLoop() {
    if (gameInterval) clearInterval(gameInterval);
    gameInterval = setInterval(() => {
      if (!state) return;
      if (online && !room.isHost) return;
      if (campaignMode && (state.phase !== "play" || helpOpen || pauseOpen)) return;

      state.tick = (state.tick || 0) + 1;
      if (state.tick % 600 === 0) state.day = (state.day || 1) + 1;

      const spawnEvery = state.spawnEvery || 500;
      if (state.tick % spawnEvery === 0) submitAction({ type: 'spawn-package' });

      let stateChanged = false;

      state.vehicles.forEach(v => {
        if (v.targetCityId) {
          const target = CITIES.find(c => c.id === v.targetCityId);
          if (target) {
            const dx = target.x - v.x;
            const dy = target.y - v.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const vType = VEHICLE_TYPES[v.type];
            if (dist <= vType.speed) {
              v.x = target.x;
              v.y = target.y;
              v.targetCityId = null;
              v.carrying = 0;
              stateChanged = true;
              const completed = state.packages.filter(p => p.assignedVehicleId === v.id);
              completed.forEach(p => {
                state.money += p.reward;
                if (state.stats) { state.stats.earned += p.reward; state.stats.delivered++; }
              });
              state.packages = state.packages.filter(p => p.assignedVehicleId !== v.id);
            } else {
              v.x += (dx / dist) * vType.speed;
              v.y += (dy / dist) * vType.speed;
              stateChanged = true;
            }
          }
        }
      });

      const prevAvail = state.availablePackages.length;
      state.availablePackages = state.availablePackages.filter(p => {
        p.timeLeft = (p.timeLeft || 100) - 1;
        return p.timeLeft > 0;
      });
      if (state.availablePackages.length !== prevAvail) stateChanged = true;

      if (campaignMode) {
        state.timeLeftMs = Math.max(0, state.timeLeftMs - 100);
        state.elapsedMs = (state.elapsedMs || 0) + 100;
        if (state.money >= state.target) endLevel(true, "target");
        else if (state.timeLeftMs <= 0) endLevel(false, "time");
      }

      if (stateChanged || state.tick % 10 === 0) publish();
    }, 100);
  }

  function endLevel(win, reason) {
    if (!state || state.phase !== "play") return;
    state.phase = "over";
    state.result = { win, reason, level: state.level };
    if (win) {
      const key = String(state.level);
      const secs = Math.max(1, Math.ceil((state.elapsedMs || 0) / 1000));
      const prev = +campaign.bestByLevel[key] || 0;
      if (!prev || secs < prev) campaign.bestByLevel[key] = secs;
      campaign.unlocked = Math.max(campaign.unlocked, state.level + 1);
      saveCampaign(campaign);
    }
    render();
  }

  function beginLevel() {
    if (!campaignMode || !state || state.phase !== "ready") return;
    state.phase = "play";
    render();
  }

  function nextLevel() {
    if (!campaignMode || !state || !state.result || !state.result.win) return;
    startLevel(state.level + 1);
  }

  function retryLevel() {
    if (!campaignMode) return;
    startLevel(state ? state.level : campaignLevel);
  }

  function startLevel(n) {
    campaignLevel = Math.max(1, Math.floor(+n || 1));
    const def = levelFor(campaignLevel);
    helpOpen = false;
    pauseOpen = false;
    state = {
      money: def.startMoney,
      day: 1,
      tick: 0,
      vehicles: [],
      packages: [],
      availablePackages: [],
      level: def.id,
      levelName: def.name,
      levelNote: def.note || "",
      endless: !!def.endless,
      seed: def.seed >>> 0,
      rngSeed: def.seed >>> 0,
      target: def.targetMoney,
      timeLimitMs: def.timeLimitSec * 1000,
      timeLeftMs: def.timeLimitSec * 1000,
      elapsedMs: 0,
      mods: { ...def.modifiers },
      market: { ...def.ai },
      spawnEvery: Math.max(300, Math.min(900, Math.round(500 / (1 + 0.3 * def.modifiers.eventBias)))),
      phase: "ready",
      result: null,
      idSeq: 0,
      stats: { delivered: 0, earned: 0, spent: 0 },
    };
    state.vehicles.push(makeVehicle('motor'));
    render();
  }

  function publish() {
    render();
    if (online && room.isHost) room.publishState(state).catch(console.warn);
  }

  function drawMap() {
    if (!ctx || !state) return;
    ctx.clearRect(0, 0, 960, 540);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 960, 540);

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    for (let i = 0; i < CITIES.length; i++) {
      for (let j = i + 1; j < CITIES.length; j++) {
        ctx.beginPath();
        ctx.moveTo(CITIES[i].x, CITIES[i].y);
        ctx.lineTo(CITIES[j].x, CITIES[j].y);
        ctx.stroke();
      }
    }

    // Penanda paket tersedia di kota asal.
    state.availablePackages.forEach((p, i) => {
      const from = CITIES.find(c => c.id === p.fromId);
      if (!from) return;
      ctx.fillStyle = SIZE_COLORS[p.size] || '#94a3b8';
      ctx.fillRect(from.x - 10 + (i % 5) * 5, from.y + 22 + (Math.floor(i / 5) % 3) * 5, 4, 4);
    });

    // Rute aktif.
    state.packages.forEach(pkg => {
      const v = state.vehicles.find(veh => veh.id === pkg.assignedVehicleId);
      if (v && v.targetCityId) {
        const target = CITIES.find(c => c.id === v.targetCityId);
        const from = CITIES.find(c => c.id === pkg.fromId);
        if (target && from) {
          ctx.strokeStyle = 'rgba(59, 130, 246, 0.3)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    });

    CITIES.forEach(city => {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(city.x, city.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(city.name, city.x, city.y - 28);
    });

    state.vehicles.forEach(v => {
      const vType = VEHICLE_TYPES[v.type];
      ctx.fillStyle = vType.color;
      ctx.beginPath();
      ctx.arc(v.x, v.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${v.carrying}/${v.maxCapacity}`, v.x, v.y + 4);
    });
  }

  function setHud(key, value) {
    const el = root.querySelector(`[data-hud="${key}"]`);
    if (el) el.textContent = value;
  }

  function updateHud() {
    if (!state) return;
    setHud("money", fmtRp(state.money));
    setHud("fleet", String(state.vehicles.length));
    setHud("cargo", String(state.packages.length));
    setHud("avail", String(state.availablePackages.length));
    setHud("day", String(state.day || 1));
    if (!campaignMode) return;
    setHud("level", String(state.level) + (state.endless ? "+" : ""));
    setHud("goal", fmtRp(state.target));
    setHud("clock", formatClock(state.timeLeftMs));
  }

  function setControl(action, text, disabled) {
    const btn = root.querySelector(`button[data-action="${action}"]`);
    if (!btn) return;
    const label = btn.querySelector(".gui-btn-label");
    if (label) label.textContent = text;
    else btn.textContent = text;
    btn.disabled = !!disabled;
  }

  function updateControls() {
    if (!state) return;
    const frozen = isFrozen();
    const idle = state.vehicles.some(v => !v.targetCityId);
    setControl("spawn-package", `Cari Paket (${fmtRp(searchCost())})`, frozen || state.money < searchCost());
    setControl("dispatch-all", "Kirim Semua", frozen || !idle || !state.availablePackages.length);
    setControl("buy-motor", `Motor ${fmtRp(vehicleCost("motor"))}`, frozen || state.money < vehicleCost("motor"));
    setControl("buy-mobil", `Mobil ${fmtRp(vehicleCost("mobil"))}`, frozen || state.money < vehicleCost("mobil"));
    setControl("buy-truk", `Truk ${fmtRp(vehicleCost("truk"))}`, frozen || state.money < vehicleCost("truk"));
  }

  function updateOverlays() {
    const phase = state ? state.phase : "play";
    if (ovReady) ovReady.hidden = helpOpen || pauseOpen || phase !== "ready";
    if (ovOver) ovOver.hidden = helpOpen || pauseOpen || phase !== "over";
    if (ovPause) ovPause.hidden = helpOpen || !pauseOpen;
    if (ovHelp) ovHelp.hidden = !helpOpen;
    if (!campaignMode || !state) return;
    const lvlTag = state.endless ? `Endless #${state.level}` : `Level ${state.level}/100`;
    if (readyIntro) {
      readyIntro.innerHTML = `<b>${lvlTag}: ${state.levelName}</b> &mdash; capai <b>${fmtRp(state.target)}</b> dalam <b>${formatClock(state.timeLimitMs)}</b>. Modal awal ${fmtRp(state.money)}. ${state.levelNote || ""}`;
    }
    if (readyBest) {
      const best = +campaign.bestByLevel[String(state.level)] || 0;
      readyBest.textContent = best ? `Rekor level ini: ${best} detik.` : `Progres campaign: level ${campaign.unlocked} terbuka.`;
    }
    if (phase === "over" && state.result) {
      const win = !!state.result.win;
      if (overTitle) {
        overTitle.textContent = win ? "Level selesai!" : "Waktu habis";
        overTitle.style.color = win ? "#22c55e" : "#ef4444";
      }
      if (overReason) {
        overReason.textContent = win
          ? `Target ${fmtRp(state.target)} tercapai dalam ${Math.ceil((state.elapsedMs || 0) / 1000)} detik.`
          : `Kamu mengumpulkan ${fmtRp(state.money)} dari target ${fmtRp(state.target)}. Coba lagi dengan strategi lain.`;
      }
      if (overScore) {
        overScore.textContent = `Level ${state.level} (${state.levelName}) - armada ${state.vehicles.length}, paket terkirim ${state.stats ? state.stats.delivered : 0}.`;
      }
      if (nextBtn) nextBtn.hidden = !win;
    }
  }

  function render() {
    if (!state) return;
    drawMap();
    updateHud();
    updateControls();
    updateOverlays();
  }

  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) pauseOpen = false;
    render();
  }

  function togglePause(on) {
    if (!campaignMode || !state || state.phase === "ready" || state.phase === "over") return;
    pauseOpen = typeof on === "boolean" ? on : !pauseOpen;
    if (pauseOpen) helpOpen = false;
    render();
  }

  function handleClick(event) {
    const t = event.target;
    if (!t || !t.closest) return;
    if (t.closest("[data-exit]")) { onExit(); return; }
    if (t.closest("[data-help]")) { toggleHelp(); return; }
    if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
    if (t.closest("[data-pause]")) { togglePause(); return; }
    if (t.closest("[data-resume]")) { togglePause(false); return; }
    if (t.closest("[data-restart]")) { retryLevel(); return; }
    if (t.closest("[data-start]")) { beginLevel(); return; }
    const actBtn = t.closest("[data-act]");
    if (actBtn) {
      const act = actBtn.dataset.act;
      if (act === "next") nextLevel();
      else if (act === "retry") retryLevel();
      else if (act === "resume") togglePause(false);
      actBtn.blur();
      return;
    }
    if (isFrozen()) return;
    const actionBtn = t.closest("button[data-action]");
    if (actionBtn) {
      submitAction({ type: actionBtn.dataset.action });
      actionBtn.blur();
    }
  }

  function onKey(event) {
    if (event.code === "KeyH") { toggleHelp(); event.preventDefault(); return; }
    if (event.code === "KeyP" || event.code === "Escape") {
      if (helpOpen) toggleHelp(false);
      else if (pauseOpen) togglePause(false);
      else togglePause();
      event.preventDefault();
    }
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", onKey);

  if (online) {
    room.onRoom(() => { render(); });
    if (room.isHost) {
      state = {
        money: 2000,
        day: 1,
        tick: 0,
        vehicles: [],
        packages: [],
        availablePackages: [],
        idSeq: 0,
      };
      state.vehicles.push(makeVehicle('motor'));
      publish();
      room.onAction((action) => applyAction(action));
      startGameLoop();
    } else {
      room.onState((nextState) => { state = nextState; render(); });
    }
  } else {
    startLevel(campaignLevel);
    startGameLoop();
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", onKey);
      if (gameInterval) {
        clearInterval(gameInterval);
        gameInterval = null;
      }
    }
  };
}

export const TEST = { LEVELS, levelFor, generateEndlessLevel, CAMPAIGN_KEY, CAMPAIGN_SCHEMA, MAX_PREDEFINED };
