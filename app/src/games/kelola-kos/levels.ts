/*
 * Campaign data for kelola-kos. Levels 1-100 are the handcrafted scenario
 * table from Gaming/kelola-kos.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { endlessLevel, type KosLevel } from "./logic";

export const KOS_LEVELS = 100;

/* Ported verbatim from Gaming/kelola-kos.js LEVELS. */
const LEGACY_LEVELS: KosLevel[] = [
{ id:1, name:"Kamar Pertama", startMoney:1200000, targetMoney:4750000, timeLimitSec:60, modifiers:{ incomeMul:1, costMul:1, eventBias:1 }, ai:{ skill:0.05, aggression:0.05 }, note:"Tagih sewa tiap kamar berisi. Jangan biarkan tumpukan penuh." },
{ id:2, name:"Tagih Sewa", startMoney:1200000, targetMoney:5750000, timeLimitSec:60, modifiers:{ incomeMul:1, costMul:1, eventBias:1 }, ai:{ skill:0.05, aggression:0.05 }, note:"Renovasi kamar kosong dulu supaya penghuni bisa masuk." },
{ id:3, name:"Renovasi Perdana", startMoney:1200000, targetMoney:6250000, timeLimitSec:75, modifiers:{ incomeMul:1, costMul:1, eventBias:1 }, ai:{ skill:0.1, aggression:0.05 }, note:"Upgrade kamar terisi: tambahan sewa langsung terasa." },
{ id:4, name:"WiFi Pertama", startMoney:1500000, targetMoney:7000000, timeLimitSec:75, modifiers:{ incomeMul:1, costMul:1, eventBias:1 }, ai:{ skill:0.1, aggression:0.1 }, note:"Beli WiFi: bonusnya berlaku untuk semua kamar." },
{ id:5, name:"Tunggu Penghuni", startMoney:1500000, targetMoney:7750000, timeLimitSec:90, modifiers:{ incomeMul:1, costMul:1, eventBias:1 }, ai:{ skill:0.1, aggression:0.1 }, note:"Turunkan tarif kalau kamar siap lama kosong." },
{ id:6, name:"Dua Kamar Terisi", startMoney:1500000, targetMoney:9500000, timeLimitSec:90, modifiers:{ incomeMul:1, costMul:1, eventBias:1 }, ai:{ skill:0.15, aggression:0.1 }, note:"Seimbangkan renovasi dan upgrade; jangan habiskan di satu kamar." },
{ id:7, name:"Sewa Menumpuk", startMoney:1800000, targetMoney:10500000, timeLimitSec:105, modifiers:{ incomeMul:1, costMul:1, eventBias:0.99 }, ai:{ skill:0.15, aggression:0.15 }, note:"Kamar penuh? Tagih sebelum kapasitas 3 bulan." },
{ id:8, name:"Harga Material Naik", startMoney:1800000, targetMoney:12000000, timeLimitSec:105, modifiers:{ incomeMul:0.99, costMul:1.01, eventBias:0.99 }, ai:{ skill:0.15, aggression:0.15 }, note:"Biaya mulai naik; dahulukan kamar yang sudah terisi." },
{ id:9, name:"Fasilitas Murah", startMoney:2000000, targetMoney:14000000, timeLimitSec:120, modifiers:{ incomeMul:0.99, costMul:1.01, eventBias:0.99 }, ai:{ skill:0.2, aggression:0.15 }, note:"Fasilitas murah balik modal cepat. Beli yang paling murah dulu." },
{ id:10, name:"Bos Rintisan", startMoney:2000000, targetMoney:16000000, timeLimitSec:120, modifiers:{ incomeMul:0.99, costMul:1.01, eventBias:0.99 }, ai:{ skill:0.2, aggression:0.2 }, note:"Jaga arus kas; jangan renovasi tanpa cadangan." },
{ id:11, name:"AC Sejuk", startMoney:2000000, targetMoney:17500000, timeLimitSec:120, modifiers:{ incomeMul:0.99, costMul:1.02, eventBias:0.99 }, ai:{ skill:0.2, aggression:0.2 }, note:"AC menambah sewa semua kamar. Pasang saat kamar mulai penuh." },
{ id:12, name:"Dapur Bersama", startMoney:2200000, targetMoney:20500000, timeLimitSec:135, modifiers:{ incomeMul:0.98, costMul:1.02, eventBias:0.98 }, ai:{ skill:0.25, aggression:0.2 }, note:"Dapur membantu rating; rating tinggi menarik penghuni premium." },
{ id:13, name:"Parkir Sempit", startMoney:2200000, targetMoney:22000000, timeLimitSec:135, modifiers:{ incomeMul:0.98, costMul:1.02, eventBias:0.98 }, ai:{ skill:0.25, aggression:0.25 }, note:"Kamar siap tapi sepi? Tarif turun, kedatangan naik." },
{ id:14, name:"Keamanan 24 Jam", startMoney:2500000, targetMoney:24000000, timeLimitSec:150, modifiers:{ incomeMul:0.98, costMul:1.03, eventBias:0.98 }, ai:{ skill:0.3, aggression:0.25 }, note:"Keamanan mahal tapi menaikkan rating dan sewa." },
{ id:15, name:"Rating Naik", startMoney:2500000, targetMoney:26000000, timeLimitSec:150, modifiers:{ incomeMul:0.97, costMul:1.03, eventBias:0.98 }, ai:{ skill:0.3, aggression:0.3 }, note:"Rating 4,0 membuka Bos Elit. Isi kamar dan pasang fasilitas." },
{ id:16, name:"Penghuni Premium", startMoney:2500000, targetMoney:29000000, timeLimitSec:165, modifiers:{ incomeMul:0.97, costMul:1.03, eventBias:0.97 }, ai:{ skill:0.35, aggression:0.3 }, note:"Penghuni premium bayar lebih. Jaga mood mereka." },
{ id:17, name:"Sultan Kos", startMoney:2800000, targetMoney:31000000, timeLimitSec:165, modifiers:{ incomeMul:0.97, costMul:1.04, eventBias:0.97 }, ai:{ skill:0.35, aggression:0.35 }, note:"Sultan dan artis cepat datang saat rating bagus." },
{ id:18, name:"Fasilitas Lengkap", startMoney:2800000, targetMoney:31000000, timeLimitSec:180, modifiers:{ incomeMul:0.96, costMul:1.04, eventBias:0.97 }, ai:{ skill:0.4, aggression:0.35 }, note:"Lengkapi fasilitas sebelum menaikkan tarif." },
{ id:19, name:"Lantai Dua", startMoney:3000000, targetMoney:31000000, timeLimitSec:180, modifiers:{ incomeMul:0.96, costMul:1.04, eventBias:0.96 }, ai:{ skill:0.4, aggression:0.4 }, note:"Enam kamar tambahan butuh modal. Simpan uang sebelum ekspansi." },
{ id:20, name:"Bos Fasilitas", startMoney:3000000, targetMoney:32000000, timeLimitSec:180, modifiers:{ incomeMul:0.96, costMul:1.05, eventBias:0.96 }, ai:{ skill:0.45, aggression:0.4 }, note:"Semua fasilitas Lv.5 = bonus besar. Kejar satu per satu." },
{ id:21, name:"Enam Kamar Penuh", startMoney:3000000, targetMoney:32000000, timeLimitSec:180, modifiers:{ incomeMul:0.96, costMul:1.05, eventBias:0.96 }, ai:{ skill:0.45, aggression:0.4 }, note:"Isi semua kamar dulu, baru pikirkan fasilitas mahal." },
{ id:22, name:"Kelas Eksklusif", startMoney:3000000, targetMoney:32000000, timeLimitSec:180, modifiers:{ incomeMul:0.95, costMul:1.05, eventBias:0.95 }, ai:{ skill:0.5, aggression:0.45 }, note:"Naik kelas butuh rating dan 12 kamar. Bangun lantai 2." },
{ id:23, name:"Lift Pertama", startMoney:3200000, targetMoney:32000000, timeLimitSec:195, modifiers:{ incomeMul:0.95, costMul:1.06, eventBias:0.95 }, ai:{ skill:0.5, aggression:0.45 }, note:"Lift terasa mahal; pastikan sewa per detik sudah besar." },
{ id:24, name:"Kolam Renang", startMoney:3200000, targetMoney:32000000, timeLimitSec:195, modifiers:{ incomeMul:0.95, costMul:1.06, eventBias:0.95 }, ai:{ skill:0.55, aggression:0.45 }, note:"Fasilitas premium perlu Paket Ekspansi." },
{ id:25, name:"Rooftop Cafe", startMoney:3500000, targetMoney:33000000, timeLimitSec:195, modifiers:{ incomeMul:0.94, costMul:1.06, eventBias:0.95 }, ai:{ skill:0.55, aggression:0.5 }, note:"Rooftop menaikkan sewa, tapi jangan sampai kehabisan uang." },
{ id:26, name:"Apartemen Mini", startMoney:3500000, targetMoney:36000000, timeLimitSec:210, modifiers:{ incomeMul:0.94, costMul:1.06, eventBias:0.94 }, ai:{ skill:0.6, aggression:0.5 }, note:"Apartemen butuh 24 kamar. Ekspansi dan lantai dulu." },
{ id:27, name:"Delapan Belas Kamar", startMoney:3500000, targetMoney:38000000, timeLimitSec:210, modifiers:{ incomeMul:0.94, costMul:1.07, eventBias:0.94 }, ai:{ skill:0.6, aggression:0.5 }, note:"Banyak kamar kosong = banyak renovasi. Atur prioritas." },
{ id:28, name:"Dua Puluh Empat Kamar", startMoney:3800000, targetMoney:39000000, timeLimitSec:210, modifiers:{ incomeMul:0.94, costMul:1.07, eventBias:0.94 }, ai:{ skill:0.65, aggression:0.55 }, note:"Kapasitas penuh belum tentu untung; jaga okupansi." },
{ id:29, name:"Papan Juara", startMoney:3800000, targetMoney:42000000, timeLimitSec:225, modifiers:{ incomeMul:0.93, costMul:1.07, eventBias:0.94 }, ai:{ skill:0.65, aggression:0.55 }, note:"Rival makin kuat. Fokus pada pendapatan, bukan saldo." },
{ id:30, name:"Bos Gedung", startMoney:4000000, targetMoney:43000000, timeLimitSec:225, modifiers:{ incomeMul:0.93, costMul:1.07, eventBias:0.93 }, ai:{ skill:0.7, aggression:0.6 }, note:"Gedung besar butuh kas besar. Tagih semua sebelum belanja." },
{ id:31, name:"Sewa Premium", startMoney:4000000, targetMoney:44000000, timeLimitSec:225, modifiers:{ incomeMul:0.93, costMul:1.08, eventBias:0.93 }, ai:{ skill:0.7, aggression:0.6 }, note:"Penghuni bagus datang saat rating tinggi. Jaga mood." },
{ id:32, name:"Mood Penghuni", startMoney:4000000, targetMoney:47000000, timeLimitSec:240, modifiers:{ incomeMul:0.93, costMul:1.08, eventBias:0.93 }, ai:{ skill:0.7, aggression:0.6 }, note:"Mood turun saat tumpukan penuh. Tagih rutin." },
{ id:33, name:"Tagih Rutin", startMoney:4200000, targetMoney:49000000, timeLimitSec:240, modifiers:{ incomeMul:0.92, costMul:1.08, eventBias:0.92 }, ai:{ skill:0.75, aggression:0.65 }, note:"Kebiasaan kecil: tagih semua tiap beberapa detik." },
{ id:34, name:"Upgrade Merata", startMoney:4200000, targetMoney:49000000, timeLimitSec:240, modifiers:{ incomeMul:0.92, costMul:1.08, eventBias:0.92 }, ai:{ skill:0.75, aggression:0.65 }, note:"Satu kamar mahal belum tentu sebaik enam kamar naik." },
{ id:35, name:"Arus Kas Ketat", startMoney:4500000, targetMoney:49000000, timeLimitSec:240, modifiers:{ incomeMul:0.92, costMul:1.09, eventBias:0.92 }, ai:{ skill:0.75, aggression:0.65 }, note:"Biaya tinggi: tahan belanja sampai sewa berikut masuk." },
{ id:36, name:"Koneksi Luas", startMoney:4500000, targetMoney:52500000, timeLimitSec:255, modifiers:{ incomeMul:0.92, costMul:1.09, eventBias:0.92 }, ai:{ skill:0.8, aggression:0.7 }, note:"Penghuni baru lebih cepat datang saat tarif masuk akal." },
{ id:37, name:"Penghuni Elit", startMoney:4500000, targetMoney:55000000, timeLimitSec:255, modifiers:{ incomeMul:0.91, costMul:1.09, eventBias:0.92 }, ai:{ skill:0.8, aggression:0.7 }, note:"Bos Elit butuh rating 4,0; Konglomerat 4,6." },
{ id:38, name:"Konglomerat", startMoney:4800000, targetMoney:55000000, timeLimitSec:255, modifiers:{ incomeMul:0.91, costMul:1.09, eventBias:0.91 }, ai:{ skill:0.8, aggression:0.7 }, note:"Konglomerat bayar 8,5x. Kunci rating tinggi." },
{ id:39, name:"Waralaba Bandung", startMoney:4800000, targetMoney:55000000, timeLimitSec:270, modifiers:{ incomeMul:0.91, costMul:1.1, eventBias:0.91 }, ai:{ skill:0.85, aggression:0.75 }, note:"Waralaba menyetor royalti otomatis. Buka saat kas kuat." },
{ id:40, name:"Bos Waralaba", startMoney:5000000, targetMoney:55000000, timeLimitSec:270, modifiers:{ incomeMul:0.91, costMul:1.1, eventBias:0.91 }, ai:{ skill:0.85, aggression:0.75 }, note:"Royalti ikut tumbuh bersama kos. Jangan lupa manajer cabang." },
{ id:41, name:"Cabang Surabaya", startMoney:5000000, targetMoney:57500000, timeLimitSec:240, modifiers:{ incomeMul:0.91, costMul:1.1, eventBias:0.91 }, ai:{ skill:0.85, aggression:0.75 }, note:"Cabang kedua: pastikan kos utama sudah stabil." },
{ id:42, name:"Cabang Yogyakarta", startMoney:5000000, targetMoney:60000000, timeLimitSec:240, modifiers:{ incomeMul:0.91, costMul:1.1, eventBias:0.91 }, ai:{ skill:0.85, aggression:0.75 }, note:"Kota baru, biaya baru. Jangan lupa upgrade kamar." },
{ id:43, name:"Cabang Semarang", startMoney:5200000, targetMoney:60000000, timeLimitSec:255, modifiers:{ incomeMul:0.9, costMul:1.1, eventBias:0.91 }, ai:{ skill:0.9, aggression:0.8 }, note:"Jaringan besar butuh perhatian ke semua lantai." },
{ id:44, name:"Cabang Makassar", startMoney:5200000, targetMoney:60000000, timeLimitSec:255, modifiers:{ incomeMul:0.9, costMul:1.1, eventBias:0.9 }, ai:{ skill:0.9, aggression:0.8 }, note:"Royalti pasif membantu, tapi target tetap dari sewa." },
{ id:45, name:"Cabang Jakarta", startMoney:5500000, targetMoney:60000000, timeLimitSec:255, modifiers:{ incomeMul:0.9, costMul:1.11, eventBias:0.9 }, ai:{ skill:0.9, aggression:0.8 }, note:"Jakarta mahal. Fokus pada pendapatan per detik." },
{ id:46, name:"Royalti Pasif", startMoney:5500000, targetMoney:60000000, timeLimitSec:270, modifiers:{ incomeMul:0.9, costMul:1.11, eventBias:0.9 }, ai:{ skill:0.95, aggression:0.85 }, note:"Biarkan waralaba bekerja sambil kamu mengurus kos." },
{ id:47, name:"Manajer Cabang", startMoney:5500000, targetMoney:62500000, timeLimitSec:270, modifiers:{ incomeMul:0.9, costMul:1.11, eventBias:0.9 }, ai:{ skill:0.95, aggression:0.85 }, note:"Manajer menambah 40% royalti cabang." },
{ id:48, name:"Renovasi Total", startMoney:5800000, targetMoney:62500000, timeLimitSec:270, modifiers:{ incomeMul:0.89, costMul:1.11, eventBias:0.9 }, ai:{ skill:0.95, aggression:0.85 }, note:"Prestise mereset kos tapi memberi bintang permanen." },
{ id:49, name:"Bintang Prestise", startMoney:5800000, targetMoney:62500000, timeLimitSec:270, modifiers:{ incomeMul:0.89, costMul:1.11, eventBias:0.89 }, ai:{ skill:0.95, aggression:0.85 }, note:"Bintang dipakai untuk bakat dan perk. Belanja bijak." },
{ id:50, name:"Bos Prestise", startMoney:6000000, targetMoney:65000000, timeLimitSec:270, modifiers:{ incomeMul:0.89, costMul:1.12, eventBias:0.89 }, ai:{ skill:1, aggression:0.9 }, note:"Renovasi terlalu awal bisa memperlambat target." },
{ id:51, name:"Pasar Ketat", startMoney:6000000, targetMoney:65000000, timeLimitSec:255, modifiers:{ incomeMul:0.89, costMul:1.12, eventBias:0.89 }, ai:{ skill:1, aggression:0.9 }, note:"Tarif terlalu tinggi membuat kamar kosong lama." },
{ id:52, name:"Biaya Melonjak", startMoney:6000000, targetMoney:65000000, timeLimitSec:255, modifiers:{ incomeMul:0.89, costMul:1.12, eventBias:0.89 }, ai:{ skill:1, aggression:0.9 }, note:"Biaya naik: prioritas renovasi > fasilitas > upgrade mahal." },
{ id:53, name:"Separuh Waktu", startMoney:6200000, targetMoney:65000000, timeLimitSec:255, modifiers:{ incomeMul:0.89, costMul:1.12, eventBias:0.89 }, ai:{ skill:1, aggression:0.9 }, note:"Waktu ketat: jangan menunggu kamar kosong terlalu lama." },
{ id:54, name:"Tanpa Cadangan", startMoney:6200000, targetMoney:65000000, timeLimitSec:270, modifiers:{ incomeMul:0.88, costMul:1.12, eventBias:0.89 }, ai:{ skill:1, aggression:0.9 }, note:"Belanja sampai nol berisiko; sisakan untuk renovasi." },
{ id:55, name:"Tamu VVIP", startMoney:6500000, targetMoney:65000000, timeLimitSec:270, modifiers:{ incomeMul:0.88, costMul:1.12, eventBias:0.88 }, ai:{ skill:1, aggression:0.9 }, note:"VVIP muncul acak dan bayar 12x. Kamar siap = peluang." },
{ id:56, name:"Malam Sibuk", startMoney:6500000, targetMoney:65000000, timeLimitSec:270, modifiers:{ incomeMul:0.88, costMul:1.13, eventBias:0.88 }, ai:{ skill:1, aggression:0.9 }, note:"Malam tidak mengubah ekonomi; tetap tagih rutin." },
{ id:57, name:"Dini Hari", startMoney:6500000, targetMoney:65000000, timeLimitSec:270, modifiers:{ incomeMul:0.88, costMul:1.13, eventBias:0.88 }, ai:{ skill:1, aggression:0.9 }, note:"Jangan panik saat kas tipis; pendapatan terus masuk." },
{ id:58, name:"Akhir Bulan", startMoney:6800000, targetMoney:65000000, timeLimitSec:270, modifiers:{ incomeMul:0.88, costMul:1.13, eventBias:0.88 }, ai:{ skill:1, aggression:0.9 }, note:"Akhir bulan: tagih semua, baru bayar biaya besar." },
{ id:59, name:"Musim Baru", startMoney:6800000, targetMoney:65000000, timeLimitSec:270, modifiers:{ incomeMul:0.87, costMul:1.13, eventBias:0.88 }, ai:{ skill:1, aggression:0.9 }, note:"Musim baru, harga baru. Sesuaikan tarif dengan okupansi." },
{ id:60, name:"Bos Tengah", startMoney:7000000, targetMoney:65000000, timeLimitSec:270, modifiers:{ incomeMul:0.87, costMul:1.13, eventBias:0.87 }, ai:{ skill:1, aggression:0.9 }, note:"Separuh perjalanan. Cek tab Prestasi untuk bintang." },
{ id:61, name:"Rival Cerdas", startMoney:7000000, targetMoney:65000000, timeLimitSec:270, modifiers:{ incomeMul:0.87, costMul:1.14, eventBias:0.87 }, ai:{ skill:1, aggression:0.9 }, note:"Rival cerdas menaikkan papan mingguan; fokus target." },
{ id:62, name:"Rival Agresif", startMoney:7000000, targetMoney:65000000, timeLimitSec:270, modifiers:{ incomeMul:0.87, costMul:1.14, eventBias:0.87 }, ai:{ skill:1, aggression:0.9 }, note:"Penghuni lebih mudah kesal. Tagih dan jaga mood." },
{ id:63, name:"Duel Manajer", startMoney:7200000, targetMoney:67500000, timeLimitSec:270, modifiers:{ incomeMul:0.87, costMul:1.14, eventBias:0.87 }, ai:{ skill:1, aggression:0.9 }, note:"Manajer otomatis di tab Prestasi bisa membantu." },
{ id:64, name:"Tekanan Sewa", startMoney:7200000, targetMoney:67500000, timeLimitSec:270, modifiers:{ incomeMul:0.87, costMul:1.14, eventBias:0.87 }, ai:{ skill:1, aggression:0.9 }, note:"Tekanan sewa: upgrade kamar terisi, bukan kamar kosong." },
{ id:65, name:"Perbaikan Darurat", startMoney:7500000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.86, costMul:1.14, eventBias:0.87 }, ai:{ skill:1, aggression:0.9 }, note:"Kamar rusak = kosong. Renovasi cepat saat uang ada." },
{ id:66, name:"Kamar Penuh Semua", startMoney:7500000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.86, costMul:1.14, eventBias:0.86 }, ai:{ skill:1, aggression:0.9 }, note:"Okupansi penuh menaikkan rating dan sewa." },
{ id:67, name:"Fasilitas Maksimal", startMoney:7500000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.86, costMul:1.15, eventBias:0.86 }, ai:{ skill:1, aggression:0.9 }, note:"Fasilitas maksimal = bonus 160% sewa semua kamar." },
{ id:68, name:"Tarif Tinggi", startMoney:7800000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.86, costMul:1.15, eventBias:0.86 }, ai:{ skill:1, aggression:0.9 }, note:"Tarif tinggi memperlambat kedatangan. Lihat okupansi." },
{ id:69, name:"Tarif Rendah", startMoney:7800000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.86, costMul:1.15, eventBias:0.86 }, ai:{ skill:1, aggression:0.9 }, note:"Tarif rendah cepat penuh. Naikkan saat kamar terisi." },
{ id:70, name:"Bos Rival", startMoney:8000000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.86, costMul:1.15, eventBias:0.86 }, ai:{ skill:1, aggression:0.95 }, note:"Bos rival: tetap tenang, jaga pendapatan per detik." },
{ id:71, name:"Bangunan Tua", startMoney:8000000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.86, costMul:1.15, eventBias:0.86 }, ai:{ skill:1, aggression:0.95 }, note:"Bangunan tua: biaya renovasi lebih terasa. Hemat." },
{ id:72, name:"Listrik Padam", startMoney:8000000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.86, costMul:1.15, eventBias:0.86 }, ai:{ skill:1, aggression:0.95 }, note:"Listrik padam tidak menghentikan sewa; tetap tagih." },
{ id:73, name:"Pipa Bocor", startMoney:8200000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.85, costMul:1.16, eventBias:0.86 }, ai:{ skill:1, aggression:0.95 }, note:"Bocor = biaya. Jangan upgrade mahal saat kas tipis." },
{ id:74, name:"Renovasi Besar", startMoney:8200000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.85, costMul:1.16, eventBias:0.86 }, ai:{ skill:1, aggression:0.95 }, note:"Renovasi besar: selesaikan kamar kosong satu per satu." },
{ id:75, name:"Sewa Tertunda", startMoney:8500000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.85, costMul:1.16, eventBias:0.85 }, ai:{ skill:1, aggression:0.95 }, note:"Sewa tertunda: tagih semua sebelum belanja." },
{ id:76, name:"Penghuni Kabur", startMoney:8500000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.85, costMul:1.16, eventBias:0.85 }, ai:{ skill:1, aggression:0.95 }, note:"Penghuni kabur saat mood habis. Tagih + mood item toko." },
{ id:77, name:"Papan Atas", startMoney:8500000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.85, costMul:1.16, eventBias:0.85 }, ai:{ skill:1, aggression:0.95 }, note:"Papan atas memberi dollar untuk Boost/Magnet." },
{ id:78, name:"Peringkat Ketiga", startMoney:8800000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.85, costMul:1.17, eventBias:0.85 }, ai:{ skill:1, aggression:0.95 }, note:"Peringkat 3 dapat 5 dollar. Pakai untuk boost." },
{ id:79, name:"Peringkat Kedua", startMoney:8800000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.85, costMul:1.17, eventBias:0.85 }, ai:{ skill:1, aggression:0.95 }, note:"Peringkat 2 dapat 10 dollar. Simpan untuk saat sulit." },
{ id:80, name:"Peringkat Pertama", startMoney:9000000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.85, costMul:1.17, eventBias:0.85 }, ai:{ skill:1, aggression:0.95 }, note:"Juara mingguan: 20 dollar. Boost 3x bisa menyelamatkan target." },
{ id:81, name:"Empat Lantai", startMoney:9000000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.85, costMul:1.17, eventBias:0.85 }, ai:{ skill:1, aggression:0.95 }, note:"Empat lantai = 24 kamar. Kelola semua, jangan lupa lantai atas." },
{ id:82, name:"Gedung Penuh", startMoney:9000000, targetMoney:70000000, timeLimitSec:270, modifiers:{ incomeMul:0.85, costMul:1.17, eventBias:0.85 }, ai:{ skill:1, aggression:0.95 }, note:"Gedung penuh butuh banyak renovasi. Siapkan kas." },
{ id:83, name:"Kampus Baru", startMoney:9200000, targetMoney:72500000, timeLimitSec:270, modifiers:{ incomeMul:0.84, costMul:1.17, eventBias:0.85 }, ai:{ skill:1, aggression:0.95 }, note:"Mahasiswa cepat datang dengan tarif rendah." },
{ id:84, name:"Pasar Malam", startMoney:9200000, targetMoney:72500000, timeLimitSec:270, modifiers:{ incomeMul:0.84, costMul:1.18, eventBias:0.85 }, ai:{ skill:1, aggression:0.95 }, note:"Pasar malam: banyak penghuni, mood cepat turun." },
{ id:85, name:"Libur Panjang", startMoney:9500000, targetMoney:72500000, timeLimitSec:270, modifiers:{ incomeMul:0.84, costMul:1.18, eventBias:0.84 }, ai:{ skill:1, aggression:0.95 }, note:"Libur panjang: kedatangan melambat. Turunkan tarif." },
{ id:86, name:"Tahun Baru", startMoney:9500000, targetMoney:72500000, timeLimitSec:270, modifiers:{ incomeMul:0.84, costMul:1.18, eventBias:0.84 }, ai:{ skill:1, aggression:0.95 }, note:"Tahun baru, target baru. Jangan lupa klaim quest." },
{ id:87, name:"Musim Wisuda", startMoney:9500000, targetMoney:72500000, timeLimitSec:270, modifiers:{ incomeMul:0.84, costMul:1.18, eventBias:0.84 }, ai:{ skill:1, aggression:0.95 }, note:"Wisuda: penghuni pindah, kamar kosong. Cepat isi ulang." },
{ id:88, name:"Kota Metropolitan", startMoney:9800000, targetMoney:75000000, timeLimitSec:270, modifiers:{ incomeMul:0.84, costMul:1.18, eventBias:0.84 }, ai:{ skill:1, aggression:0.95 }, note:"Metropolitan: biaya tinggi, peluang besar." },
{ id:89, name:"Kekaisaran Kos", startMoney:9800000, targetMoney:80000000, timeLimitSec:270, modifiers:{ incomeMul:0.84, costMul:1.18, eventBias:0.84 }, ai:{ skill:1, aggression:0.95 }, note:"Kekaisaran kecil pun butuh arus kas sehat." },
{ id:90, name:"Bos Metropolitan", startMoney:10000000, targetMoney:80000000, timeLimitSec:270, modifiers:{ incomeMul:0.84, costMul:1.18, eventBias:0.84 }, ai:{ skill:1, aggression:0.95 }, note:"Bos metropolitan: mainkan aman, kejar target terus." },
{ id:91, name:"Legenda Kos", startMoney:10000000, targetMoney:80000000, timeLimitSec:285, modifiers:{ incomeMul:0.84, costMul:1.18, eventBias:0.84 }, ai:{ skill:1, aggression:0.95 }, note:"Legenda butuh disiplin: tagih, renovasi, upgrade, ulangi." },
{ id:92, name:"Juragan Sejati", startMoney:10000000, targetMoney:82500000, timeLimitSec:285, modifiers:{ incomeMul:0.84, costMul:1.18, eventBias:0.84 }, ai:{ skill:1, aggression:0.95 }, note:"Juragan sejati tidak panik saat kas kosong." },
{ id:93, name:"Satu Kesempatan", startMoney:10500000, targetMoney:85000000, timeLimitSec:285, modifiers:{ incomeMul:0.83, costMul:1.19, eventBias:0.84 }, ai:{ skill:1, aggression:0.95 }, note:"Satu kesempatan: baca target, atur ritme." },
{ id:94, name:"Margin Tipis", startMoney:10500000, targetMoney:87500000, timeLimitSec:300, modifiers:{ incomeMul:0.83, costMul:1.19, eventBias:0.84 }, ai:{ skill:1, aggression:1 }, note:"Margin tipis: setiap upgrade harus dibayar sewa." },
{ id:95, name:"Kejar Target", startMoney:10500000, targetMoney:87500000, timeLimitSec:300, modifiers:{ incomeMul:0.83, costMul:1.19, eventBias:0.83 }, ai:{ skill:1, aggression:1 }, note:"Kejar target: fokus pendapatan kumulatif, bukan saldo." },
{ id:96, name:"Pertarungan Akhir", startMoney:11000000, targetMoney:87500000, timeLimitSec:300, modifiers:{ incomeMul:0.83, costMul:1.19, eventBias:0.83 }, ai:{ skill:1, aggression:1 }, note:"Pertarungan akhir: semua tab berguna. Manfaatkan quest." },
{ id:97, name:"Gerbang Endless", startMoney:11000000, targetMoney:87500000, timeLimitSec:300, modifiers:{ incomeMul:0.83, costMul:1.2, eventBias:0.83 }, ai:{ skill:1, aggression:1 }, note:"Gerbang endless: selesaikan untuk membuka level 101+." },
{ id:98, name:"Puncak Campaign", startMoney:11500000, targetMoney:87500000, timeLimitSec:300, modifiers:{ incomeMul:0.83, costMul:1.2, eventBias:0.83 }, ai:{ skill:1, aggression:1 }, note:"Puncak campaign: jangan berhenti menagih." },
{ id:99, name:"Ujian Terakhir", startMoney:11500000, targetMoney:87500000, timeLimitSec:300, modifiers:{ incomeMul:0.83, costMul:1.2, eventBias:0.83 }, ai:{ skill:1, aggression:1 }, note:"Ujian terakhir: target besar, waktu panjang, tetap sabar." },
{ id:100, name:"Raja Kos", startMoney:12000000, targetMoney:87500000, timeLimitSec:300, modifiers:{ incomeMul:0.83, costMul:1.2, eventBias:0.83 }, ai:{ skill:1, aggression:1 }, note:"Raja Kos: level 100. Setelah ini, endless menantimu." },
];

function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  if (!level) return 10;
  return Math.max(1, Math.min(10, Math.round(level.targetMoney / 9e6)));
}

export const kelolaKosCampaign: LevelCampaign<KosLevel> = {
  gameId: "kelola-kos",
  levels: staticLevels("kelola-kos", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    const lastTarget = LEGACY_LEVELS[KOS_LEVELS - 1]?.targetMoney ?? 87_500_000;
    return {
      id: `kelola-kos-${index}`,
      index,
      difficulty: 10,
      data: endlessLevel(index, lastTarget),
    };
  },
};

export function levelConfig(index: number): KosLevel {
  return getLevel(kelolaKosCampaign, index).data;
}
