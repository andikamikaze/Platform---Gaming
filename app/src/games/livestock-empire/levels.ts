/*
 * Livestock Empire campaign: levels 1-100 are the handcrafted scenarios from
 * Gaming/livestock-empire.js; 101+ comes from the deterministic endless
 * generator in logic.ts.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { generateEndlessLevel, type LivestockLevel } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/livestock-empire.js LEVELS. */
const LEGACY_LEVELS: LivestockLevel[] = [
{ id:1, name:"Peternakan Pertama", startMoney:100, startFeed:10, targetMoney:150, dayLimit:2, salesPerDay:1, species:["chicken"], modifiers:{ incomeMul:1, costMul:1 }, note:"Beli ayam, beri pakan sampai 100%, lalu jual." },
  { id:2, name:"Ayam Pertama", startMoney:100, startFeed:12, targetMoney:167, dayLimit:2, salesPerDay:1, species:["chicken"], modifiers:{ incomeMul:1, costMul:1 }, note:"Sisakan uang untuk membeli pakan." },
  { id:3, name:"Pakan Cukup", startMoney:120, startFeed:12, targetMoney:185, dayLimit:2, salesPerDay:1, species:["chicken"], modifiers:{ incomeMul:1, costMul:1 }, note:"Satu penjualan per hari: pilih ternak terbaik." },
  { id:4, name:"Kandang Kecil", startMoney:120, startFeed:14, targetMoney:206, dayLimit:2, salesPerDay:1, species:["chicken"], modifiers:{ incomeMul:1, costMul:1 }, note:"Ternak sejenis berbagi kematangan - beli banyak sekaligus." },
  { id:5, name:"Panen Ayam", startMoney:140, startFeed:14, targetMoney:228, dayLimit:2, salesPerDay:1, species:["chicken"], modifiers:{ incomeMul:1, costMul:1 }, note:"Hari berikutnya memakai pakan untuk ternak yang tersisa." },
  { id:6, name:"Pasar Pagi", startMoney:140, startFeed:16, targetMoney:254, dayLimit:2, salesPerDay:1, species:["chicken"], modifiers:{ incomeMul:1, costMul:1 }, note:"Jual sebelum berganti hari agar tidak bayar pakan." },
  { id:7, name:"Modal Bertambah", startMoney:160, startFeed:16, targetMoney:282, dayLimit:2, salesPerDay:1, species:["chicken"], modifiers:{ incomeMul:1, costMul:1 }, note:"Harga jual naik saat pasar ramai." },
  { id:8, name:"Dua Hari Kerja", startMoney:160, startFeed:18, targetMoney:313, dayLimit:2, salesPerDay:1, species:["chicken"], modifiers:{ incomeMul:1, costMul:1 }, note:"Beli pakan lebih dulu jika stok menipis." },
  { id:9, name:"Jual Cepat", startMoney:180, startFeed:18, targetMoney:348, dayLimit:2, salesPerDay:1, species:["chicken"], modifiers:{ incomeMul:1, costMul:1 }, note:"Target uang dihitung dari total uang, bukan untung." },
  { id:10, name:"Peternak Muda", startMoney:180, startFeed:20, targetMoney:387, dayLimit:2, salesPerDay:1, species:["chicken"], modifiers:{ incomeMul:1, costMul:1 }, note:"Selesaikan level untuk membuka level berikutnya." },
  { id:11, name:"Domba Pertama", startMoney:150, startFeed:15, targetMoney:429, dayLimit:3, salesPerDay:1, species:["chicken","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Ayam dan domba tersedia." },
  { id:12, name:"Dua Ternak", startMoney:160, startFeed:16, targetMoney:477, dayLimit:3, salesPerDay:1, species:["chicken","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Ayam dan domba tersedia." },
  { id:13, name:"Kandang Campur", startMoney:170, startFeed:16, targetMoney:530, dayLimit:3, salesPerDay:1, species:["chicken","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Ayam dan domba tersedia." },
  { id:14, name:"Harga Pasar", startMoney:180, startFeed:18, targetMoney:589, dayLimit:3, salesPerDay:1, species:["chicken","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Ayam dan domba tersedia." },
  { id:15, name:"Panen Domba", startMoney:190, startFeed:18, targetMoney:654, dayLimit:3, salesPerDay:1, species:["chicken","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Ayam dan domba tersedia." },
  { id:16, name:"Modal Sehat", startMoney:200, startFeed:20, targetMoney:727, dayLimit:3, salesPerDay:1, species:["chicken","sheep"], modifiers:{ incomeMul:1.05, costMul:1 }, note:"Ayam dan domba tersedia. Harga jual +5%." },
  { id:17, name:"Tiga Hari", startMoney:210, startFeed:20, targetMoney:807, dayLimit:3, salesPerDay:1, species:["chicken","sheep"], modifiers:{ incomeMul:1.05, costMul:1 }, note:"Ayam dan domba tersedia. Harga jual +5%." },
  { id:18, name:"Pasar Ramai", startMoney:220, startFeed:22, targetMoney:897, dayLimit:3, salesPerDay:1, species:["chicken","sheep"], modifiers:{ incomeMul:1.05, costMul:1 }, note:"Ayam dan domba tersedia. Harga jual +5%." },
  { id:19, name:"Jual Besar", startMoney:230, startFeed:24, targetMoney:996, dayLimit:2, salesPerDay:1, species:["chicken","sheep"], modifiers:{ incomeMul:1.1, costMul:1 }, note:"Ayam dan domba tersedia. Harga jual +10%." },
  { id:20, name:"Peternak Mahir", startMoney:240, startFeed:26, targetMoney:1110, dayLimit:3, salesPerDay:1, species:["chicken","sheep"], modifiers:{ incomeMul:1.1, costMul:1 }, note:"Ayam dan domba tersedia. Harga jual +10%." },
  { id:21, name:"Sapi Pertama", startMoney:250, startFeed:20, targetMoney:1230, dayLimit:3, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:22, name:"Tiga Jenis", startMoney:260, startFeed:22, targetMoney:1370, dayLimit:3, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:23, name:"Kandang Besar", startMoney:280, startFeed:22, targetMoney:1520, dayLimit:3, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:24, name:"Rotasi Ternak", startMoney:300, startFeed:24, targetMoney:1690, dayLimit:3, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:25, name:"Panen Serentak", startMoney:320, startFeed:24, targetMoney:1870, dayLimit:3, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:26, name:"Pasar Luas", startMoney:340, startFeed:26, targetMoney:2080, dayLimit:3, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:27, name:"Empat Hari", startMoney:360, startFeed:26, targetMoney:2310, dayLimit:3, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:28, name:"Jual Semua", startMoney:380, startFeed:28, targetMoney:2570, dayLimit:3, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:29, name:"Peternak Andal", startMoney:400, startFeed:30, targetMoney:2850, dayLimit:3, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:30, name:"Modal Kuat", startMoney:420, startFeed:30, targetMoney:3170, dayLimit:3, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:31, name:"Biaya Naik", startMoney:300, startFeed:22, targetMoney:3520, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1.1 }, note:"Biaya beli +10%." },
  { id:32, name:"Pakan Mahal", startMoney:310, startFeed:22, targetMoney:3910, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1.1 }, note:"Biaya beli +10%." },
  { id:33, name:"Harga Ternak", startMoney:320, startFeed:24, targetMoney:4350, dayLimit:5, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.98, costMul:1.12 }, note:"Biaya beli +12%. Harga jual -2%." },
  { id:34, name:"Kandang Padat", startMoney:330, startFeed:24, targetMoney:4830, dayLimit:5, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.98, costMul:1.12 }, note:"Biaya beli +12%. Harga jual -2%." },
  { id:35, name:"Hitung Modal", startMoney:340, startFeed:24, targetMoney:5360, dayLimit:5, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.96, costMul:1.14 }, note:"Biaya beli +14%. Harga jual -4%." },
  { id:36, name:"Pasar Ketat", startMoney:350, startFeed:26, targetMoney:5960, dayLimit:5, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.96, costMul:1.14 }, note:"Biaya beli +14%. Harga jual -4%." },
  { id:37, name:"Panen Terukur", startMoney:360, startFeed:26, targetMoney:6620, dayLimit:6, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.94, costMul:1.16 }, note:"Biaya beli +16%. Harga jual -6%." },
  { id:38, name:"Lima Hari", startMoney:370, startFeed:28, targetMoney:7350, dayLimit:6, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.94, costMul:1.16 }, note:"Biaya beli +16%. Harga jual -6%." },
  { id:39, name:"Peternak Cerdas", startMoney:380, startFeed:28, targetMoney:8170, dayLimit:6, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.92, costMul:1.18 }, note:"Biaya beli +18%. Harga jual -8%." },
  { id:40, name:"Zona Merah", startMoney:390, startFeed:30, targetMoney:9070, dayLimit:6, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.92, costMul:1.18 }, note:"Biaya beli +18%. Harga jual -8%." },
  { id:41, name:"Pasar Cerah", startMoney:300, startFeed:20, targetMoney:10100, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.1, costMul:1 }, note:"Harga jual +10%." },
  { id:42, name:"Harga Tinggi", startMoney:320, startFeed:22, targetMoney:11200, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.1, costMul:1 }, note:"Harga jual +10%." },
  { id:43, name:"Panen Emas", startMoney:340, startFeed:22, targetMoney:12400, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.12, costMul:1 }, note:"Harga jual +12%." },
  { id:44, name:"Kandang Penuh", startMoney:360, startFeed:24, targetMoney:13800, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.12, costMul:1 }, note:"Harga jual +12%." },
  { id:45, name:"Jual Untung", startMoney:380, startFeed:24, targetMoney:15400, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.14, costMul:1 }, note:"Harga jual +14%." },
  { id:46, name:"Modal Balik", startMoney:400, startFeed:26, targetMoney:17100, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.14, costMul:1 }, note:"Harga jual +14%." },
  { id:47, name:"Enam Hari", startMoney:420, startFeed:26, targetMoney:19000, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.16, costMul:1 }, note:"Harga jual +16%." },
  { id:48, name:"Pasar Berkah", startMoney:440, startFeed:28, targetMoney:21100, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.16, costMul:1 }, note:"Harga jual +16%." },
  { id:49, name:"Peternak Jaya", startMoney:460, startFeed:28, targetMoney:23400, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.18, costMul:1 }, note:"Harga jual +18%." },
  { id:50, name:"Puncak Musim", startMoney:480, startFeed:30, targetMoney:26000, dayLimit:4, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.2, costMul:1 }, note:"Harga jual +20%." },
  { id:51, name:"Pasar Lesu", startMoney:350, startFeed:22, targetMoney:28900, dayLimit:7, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.95, costMul:1.05 }, note:"Biaya beli +5%. Harga jual -5%." },
  { id:52, name:"Harga Turun", startMoney:360, startFeed:24, targetMoney:32100, dayLimit:7, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.95, costMul:1.05 }, note:"Biaya beli +5%. Harga jual -5%." },
  { id:53, name:"Pakan Tipis", startMoney:370, startFeed:24, targetMoney:35600, dayLimit:7, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.93, costMul:1.08 }, note:"Biaya beli +8%. Harga jual -7%." },
  { id:54, name:"Kandang Sepi", startMoney:380, startFeed:26, targetMoney:39600, dayLimit:7, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.93, costMul:1.08 }, note:"Biaya beli +8%. Harga jual -7%." },
  { id:55, name:"Hitung Ulang", startMoney:390, startFeed:26, targetMoney:44000, dayLimit:8, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.92, costMul:1.1 }, note:"Biaya beli +10%. Harga jual -8%." },
  { id:56, name:"Pasar Dingin", startMoney:400, startFeed:28, targetMoney:48800, dayLimit:8, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.92, costMul:1.1 }, note:"Biaya beli +10%. Harga jual -8%." },
  { id:57, name:"Tujuh Hari", startMoney:410, startFeed:28, targetMoney:54300, dayLimit:8, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.9, costMul:1.12 }, note:"Biaya beli +12%. Harga jual -10%." },
  { id:58, name:"Jual Hati-hati", startMoney:420, startFeed:30, targetMoney:60300, dayLimit:8, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.9, costMul:1.12 }, note:"Biaya beli +12%. Harga jual -10%." },
  { id:59, name:"Peternak Tangguh", startMoney:430, startFeed:30, targetMoney:67000, dayLimit:9, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.88, costMul:1.15 }, note:"Biaya beli +15%. Harga jual -12%." },
  { id:60, name:"Musim Sulit", startMoney:440, startFeed:32, targetMoney:74400, dayLimit:9, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.88, costMul:1.15 }, note:"Biaya beli +15%. Harga jual -12%." },
  { id:61, name:"Modal Kecil", startMoney:80, startFeed:8, targetMoney:82600, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Modal awal tipis." },
  { id:62, name:"Kandang Kecil 2", startMoney:90, startFeed:8, targetMoney:91800, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Modal awal tipis." },
  { id:63, name:"Pakan Hemat", startMoney:100, startFeed:10, targetMoney:102000, dayLimit:9, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Modal awal tipis." },
  { id:64, name:"Harga Diri", startMoney:110, startFeed:10, targetMoney:113000, dayLimit:9, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Modal awal tipis." },
  { id:65, name:"Pasar Kecil", startMoney:120, startFeed:12, targetMoney:126000, dayLimit:9, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Modal awal tipis." },
  { id:66, name:"Kandang Sibuk", startMoney:130, startFeed:12, targetMoney:140000, dayLimit:9, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Modal awal tipis." },
  { id:67, name:"Jual Tenang", startMoney:140, startFeed:14, targetMoney:155000, dayLimit:9, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Modal awal tipis." },
  { id:68, name:"Peternak Sabar", startMoney:150, startFeed:14, targetMoney:173000, dayLimit:9, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Modal awal tipis." },
  { id:69, name:"Hari Kesembilan", startMoney:160, startFeed:16, targetMoney:192000, dayLimit:9, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:70, name:"Legenda Awal", startMoney:170, startFeed:16, targetMoney:213000, dayLimit:9, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:71, name:"Krisis Pakan", startMoney:400, startFeed:30, targetMoney:237000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.95, costMul:1.15 }, note:"Biaya beli +15%. Harga jual -5%." },
  { id:72, name:"Harga Mahal", startMoney:410, startFeed:30, targetMoney:263000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.95, costMul:1.16 }, note:"Biaya beli +16%. Harga jual -5%." },
  { id:73, name:"Pasar Gelap", startMoney:420, startFeed:32, targetMoney:292000, dayLimit:11, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.93, costMul:1.17 }, note:"Biaya beli +17%. Harga jual -7%." },
  { id:74, name:"Kandang Sempit", startMoney:430, startFeed:32, targetMoney:324000, dayLimit:11, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.93, costMul:1.18 }, note:"Biaya beli +18%. Harga jual -7%." },
  { id:75, name:"Hitung Cermat", startMoney:440, startFeed:34, targetMoney:360000, dayLimit:11, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.92, costMul:1.19 }, note:"Biaya beli +19%. Harga jual -8%." },
  { id:76, name:"Pasar Sulit", startMoney:450, startFeed:34, targetMoney:400000, dayLimit:12, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.92, costMul:1.2 }, note:"Biaya beli +20%. Harga jual -8%." },
  { id:77, name:"Tujuh Hari Berat", startMoney:460, startFeed:36, targetMoney:445000, dayLimit:12, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.9, costMul:1.21 }, note:"Biaya beli +21%. Harga jual -10%." },
  { id:78, name:"Peternak Baja", startMoney:470, startFeed:36, targetMoney:494000, dayLimit:13, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.9, costMul:1.22 }, note:"Biaya beli +22%. Harga jual -10%." },
  { id:79, name:"Zona Badai", startMoney:480, startFeed:38, targetMoney:549000, dayLimit:14, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.88, costMul:1.23 }, note:"Biaya beli +23%. Harga jual -12%." },
  { id:80, name:"Kandang Krisis", startMoney:490, startFeed:38, targetMoney:610000, dayLimit:14, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.88, costMul:1.24 }, note:"Biaya beli +24%. Harga jual -12%." },
  { id:81, name:"Pasar Berat", startMoney:500, startFeed:30, targetMoney:678000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.95, costMul:1.1 }, note:"Biaya beli +10%. Harga jual -5%." },
  { id:82, name:"Legenda Kandang", startMoney:510, startFeed:30, targetMoney:753000, dayLimit:11, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.95, costMul:1.11 }, note:"Biaya beli +11%. Harga jual -5%." },
  { id:83, name:"Harga Puncak", startMoney:520, startFeed:32, targetMoney:836000, dayLimit:11, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.94, costMul:1.12 }, note:"Biaya beli +12%. Harga jual -6%." },
  { id:84, name:"Pasar Emas", startMoney:530, startFeed:32, targetMoney:929000, dayLimit:11, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.94, costMul:1.13 }, note:"Biaya beli +13%. Harga jual -6%." },
  { id:85, name:"Sembilan Hari Sulit", startMoney:540, startFeed:34, targetMoney:1030000, dayLimit:12, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.93, costMul:1.14 }, note:"Biaya beli +14%. Harga jual -7%." },
  { id:86, name:"Modal Terakhir", startMoney:550, startFeed:34, targetMoney:1150000, dayLimit:12, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.93, costMul:1.15 }, note:"Biaya beli +15%. Harga jual -7%." },
  { id:87, name:"Sepuluh Hari", startMoney:560, startFeed:36, targetMoney:1270000, dayLimit:13, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.92, costMul:1.16 }, note:"Biaya beli +16%. Harga jual -8%." },
  { id:88, name:"Kandang Legenda", startMoney:570, startFeed:36, targetMoney:1410000, dayLimit:13, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.92, costMul:1.17 }, note:"Biaya beli +17%. Harga jual -8%." },
  { id:89, name:"Sebelas Hari", startMoney:580, startFeed:38, targetMoney:1570000, dayLimit:13, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.9, costMul:1.18 }, note:"Biaya beli +18%. Harga jual -10%." },
  { id:90, name:"Raja Peternak", startMoney:600, startFeed:38, targetMoney:1750000, dayLimit:13, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:0.9, costMul:1.2 }, note:"Biaya beli +20%. Harga jual -10%." },
  { id:91, name:"Kandang Naga", startMoney:600, startFeed:30, targetMoney:1940000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1 }, note:"Kelola kandang dan capai target." },
  { id:92, name:"Pasar Raksasa", startMoney:620, startFeed:32, targetMoney:2160000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1, costMul:1.02 }, note:"Biaya beli +2%." },
  { id:93, name:"Harga Langit", startMoney:640, startFeed:32, targetMoney:2390000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.05, costMul:1.04 }, note:"Biaya beli +4%. Harga jual +5%." },
  { id:94, name:"Ternak Emas", startMoney:660, startFeed:34, targetMoney:2660000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.05, costMul:1.06 }, note:"Biaya beli +6%. Harga jual +5%." },
  { id:95, name:"Putaran Final", startMoney:680, startFeed:34, targetMoney:2950000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.1, costMul:1.08 }, note:"Biaya beli +8%. Harga jual +10%." },
  { id:96, name:"Kekayaan Akhir", startMoney:700, startFeed:36, targetMoney:3280000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.1, costMul:1.1 }, note:"Biaya beli +10%. Harga jual +10%." },
  { id:97, name:"Dua Belas Hari", startMoney:720, startFeed:36, targetMoney:3650000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.15, costMul:1.12 }, note:"Biaya beli +12%. Harga jual +15%." },
  { id:98, name:"Kandang Abadi", startMoney:740, startFeed:38, targetMoney:4050000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.15, costMul:1.14 }, note:"Biaya beli +14%. Harga jual +15%." },
  { id:99, name:"Puncak Dunia", startMoney:760, startFeed:40, targetMoney:4500000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.2, costMul:1.16 }, note:"Biaya beli +16%. Harga jual +20%." },
  { id:100, name:"Kaisar Ternak", startMoney:800, startFeed:40, targetMoney:5000000, dayLimit:10, salesPerDay:1, species:["chicken","cow","sheep"], modifiers:{ incomeMul:1.25, costMul:1.2 }, note:"Biaya beli +20%. Harga jual +25%." },
];

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const livestockCampaign: LevelCampaign<LivestockLevel> = {
  gameId: "livestock-empire",
  levels: staticLevels("livestock-empire", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `livestock-empire-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): LivestockLevel {
  return getLevel(livestockCampaign, index).data;
}
