/*
 * Campaign data for courier-company-empire. Levels 1-100 are the handcrafted
 * LEVELS table from Gaming/courier-company-empire.js (extracted verbatim);
 * 101+ reuses the legacy deterministic endless generator.
 *
 * The legacy target curve grows fast in the late levels; the table is kept
 * untouched for parity, so the campaign validator checks structure and
 * determinism rather than claiming every scenario is winnable.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { mulberry32, type CourierLevel } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/courier-company-empire.js LEVELS. */
const LEGACY_LEVELS: CourierLevel[] = [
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

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 11)));
}

/* Legacy endless generator, kept deterministic per level index. */
export function generateEndlessLevel(n: number): CourierLevel {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(Number(n)) || CAMPAIGN_LEVELS + 1);
  const k = num - CAMPAIGN_LEVELS; /* 1-based endless index */
  const rnd = mulberry32((num * 2654435761) >>> 0);
  const pick = <T>(values: readonly T[]): T => {
    const value = values[Math.min(values.length - 1, Math.floor(rnd() * values.length))];
    if (value === undefined) throw new Error("generateEndlessLevel: empty name pool");
    return value;
  };

  const timeLimitSec = Math.min(180, 150 + Math.floor((k - 1) / 5) * 5);
  const startMoney = Math.min(20000, 11400 + Math.floor((k - 1) / 4) * 400);
  const targetMoney = Math.round((969500 + Math.min(600000, k * 14000) + rnd() * 8000) / 500) * 500;
  const incomeMul = Math.min(2.2, 2 + Math.min(0.2, (k - 1) * 0.005));
  const costMul = Math.min(1.9, 1.8 + Math.min(0.1, (k - 1) * 0.002));
  const eventBias = Math.min(0.6, 0.5 + Math.floor(k / 10) * 0.01);
  const skill = Math.min(0.95, 0.85 + Math.floor(k / 20) * 0.02);
  const aggression = Math.min(1, 0.95 + Math.floor(k / 20) * 0.02);
  const namesA = ["Endless", "Jaringan", "Kargo", "Operasi", "Rute", "Armada"];
  const namesB = ["Global", "Nusantara", "Badai", "Malam", "Emas", "Ekstrem"];
  const name = `${pick(namesA)} ${pick(namesB)} #${num}`;
  const seed = ((num * 2654435761) ^ Math.floor(rnd() * 4294967296)) >>> 0;

  return {
    id: num,
    name,
    seed,
    startMoney,
    targetMoney,
    timeLimitSec,
    modifiers: { incomeMul, costMul, eventBias },
    ai: { skill, aggression },
    note: "Skenario endless (seeded): target naik bertahap, ekonomi makin ketat.",
    endless: true,
  };
}

export const courierCompanyEmpireCampaign: LevelCampaign<CourierLevel> = {
  gameId: "courier-company-empire",
  levels: staticLevels("courier-company-empire", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `courier-company-empire-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): CourierLevel {
  return getLevel(courierCompanyEmpireCampaign, index).data;
}
