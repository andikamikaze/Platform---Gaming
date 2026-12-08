/* ==== GAME: livestock-empire.js ==== */
/* ================================================================== */
/* Livestock Empire - simulation/tycoon kandang.                       */
/* Campaign: 100 level predefined handcrafted (target uang + batas     */
/* hari + jatah jual), lalu level 101+ endless lewat generator seeded. */
/* Progress campaign disimpan di key berversi livestockEmpireCampaignV1 */
/* dan progress lama (livestockEmpireBestMoney) dibersihkan.            */
/* Mode online (room) tetap memakai kandang bersama tanpa aturan        */
/* campaign; campaign berjalan di mode solo.                            */
/* Setelah mengubah file ini, jalankan: node tools/build-games-manifest.mjs */
/* ================================================================== */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "livestock-empire",          // harus sama dengan nama file (tanpa .js)
  name: "Livestock Empire",
  category: "simulation",           // id kategori
  catLabel: "Simulation",           // label tampil di kartu
  desc: "Kelola peternakanmu, beli ternak, beri pakan, dan jual saat mereka dewasa untuk mendapatkan keuntungan!",
  bg: ["#87CEEB", "#90EE90"],       // Warna langit dan rumput
  bestKey: "livestockEmpireBestMoney",
};

const GAME_CSS = `
/* ---- livestock-empire (.lse-) ---- */
.game-app.lse{color:var(--gui-ink);font:13px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.game-app.lse [hidden]{display:none!important}
.game-app.lse > .game-panel[data-board]{position:relative;flex:1 1 auto;min-height:320px;width:100%;aspect-ratio:auto;padding:56px 0 0;box-sizing:border-box;border:1px solid var(--gui-line);border-radius:12px;overflow:hidden;background:#87CEEB;user-select:none;-webkit-user-select:none}
.game-app.lse > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.game-app.lse [data-board] .gui-board-top{z-index:3}
.game-app.lse [data-board] .gui-ov{z-index:4}
.lse-board canvas[data-canvas]{display:block;width:100%;height:100%;touch-action:none;cursor:pointer;object-fit:contain}
.lse-dot{display:inline-block;flex:none;width:8px;height:8px;border-radius:50%}
.game-app.lse .lse-win{color:var(--gui-green)}
.game-app.lse .lse-lose{color:var(--gui-red)}
.game-app.lse .gui-btn[disabled]{opacity:.45;cursor:not-allowed}
.game-app.lse .lse-table{width:100%;border-collapse:collapse;font:500 11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink)}
.game-app.lse .lse-table th,.game-app.lse .lse-table td{padding:5px 7px;border:1px solid var(--gui-line);text-align:left}
.game-app.lse .lse-table th{color:var(--gui-muted);font-weight:700}
@media (max-width:640px){
  .game-app.lse > .game-panel[data-board]{padding:64px 0 0}
  .lse-board canvas[data-canvas]{cursor:default}
}
`;

/* =============================================================
 * CAMPAIGN DATA + EKONOMI MURNI (tanpa DOM, bisa diuji via _test)
 * ============================================================= */

const CAMPAIGN_MAX = 100;
const CAMPAIGN_KEY = "livestockEmpireCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_BEST_KEY = "livestockEmpireBestMoney";

const SPECIES = {
  chicken: { label: "Ayam", cost: 10, sell: 25, upkeep: 1, color: "#FFFFFF" },
  cow: { label: "Sapi", cost: 100, sell: 250, upkeep: 5, color: "#444444" },
  sheep: { label: "Domba", cost: 50, sell: 120, upkeep: 2, color: "#EEEEEE" },
};
const SPECIES_IDS = ["chicken", "cow", "sheep"];

/* 100 level campaign handcrafted. Shape:
 * { id, name, startMoney, startFeed, targetMoney, dayLimit, salesPerDay,
 *   species:[...], modifiers:{ incomeMul, costMul }, note }
 * targetMoney divalidasi dengan reference bot (lihat simulateReference):
 * setiap target <= 75% hasil bot pada dayLimit yang sama. */
const LEVELS = [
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

function buyCost(type, modifiers) {
  return Math.ceil(SPECIES[type].cost * (modifiers?.costMul || 1));
}
function sellPrice(type, modifiers) {
  return Math.max(1, Math.round(SPECIES[type].sell * (modifiers?.incomeMul || 1)));
}
function feedUnitCost(modifiers) {
  return Math.ceil(2 * (modifiers?.costMul || 1));
}

/**
 * Reference policy + validator ekonomi (dipakai bot referensi dan _test).
 * Satu siklus = beli sebanyak mungkin (sisakan pakan), beri pakan sampai 100%,
 * lalu jual semua ternak jenis itu. Maksimal `salesPerDay` penjualan per hari.
 */
function simulateReference(def, targetOverride) {
  const target = targetOverride ?? def.targetMoney;
  const incomeMul = def.modifiers?.incomeMul ?? 1;
  const costMul = def.modifiers?.costMul ?? 1;
  const buy = (s) => Math.ceil(SPECIES[s].cost * costMul);
  const feedCost = Math.ceil(2 * costMul);
  const sell = (s) => Math.max(1, Math.round(SPECIES[s].sell * incomeMul));
  const allowed = (s) => !def.species || def.species.includes(s);
  const salesPerDay = def.salesPerDay || 1;
  const st = {
    money: def.startMoney, feed: def.startFeed,
    livestock: { chicken: 0, cow: 0, sheep: 0 },
    maturity: { chicken: 0, cow: 0, sheep: 0 },
  };
  const log = [];
  for (let day = 1; day <= def.dayLimit; day++) {
    let salesToday = 0;
    const soldToday = { chicken: false, cow: false, sheep: false };
    for (let guard = 0; guard < 8; guard++) {
      if (salesToday >= salesPerDay) break;
      let best = null;
      for (const s of SPECIES_IDS) {
        if (!allowed(s) || soldToday[s]) continue;
        const need = Math.max(1, Math.ceil((100 - st.maturity[s]) / 5));
        const feedShort = Math.max(0, need - st.feed);
        // Pakan dibeli per batch 10 unit, jadi cadangan dibulatkan ke atas.
        const feedBuyUnits = Math.ceil(feedShort / 10) * 10;
        const reserve = feedBuyUnits * feedCost;
        if (st.money < reserve) continue;
        const n = Math.floor((st.money - reserve) / buy(s));
        if (n <= 0) continue;
        const total = n + st.livestock[s];
        if (total <= 0) continue;
        const revenue = total * sell(s);
        const spend = n * buy(s) + feedBuyUnits * feedCost;
        const profit = revenue - spend;
        if (profit <= 0) continue;
        if (!best || profit > best.profit) best = { s, n, need, feedShort, profit };
      }
      if (!best) break;
      st.money -= best.n * buy(best.s);
      st.livestock[best.s] += best.n;
      if (best.feedShort > 0) {
        const units = Math.ceil(best.feedShort / 10) * 10;
        st.money -= units * feedCost;
        st.feed += units;
      }
      st.feed -= best.need;
      st.maturity[best.s] = 100;
      const total = st.livestock[best.s];
      st.money += total * sell(best.s);
      log.push({ day, type: best.s, bought: best.n, sold: total, money: st.money });
      st.livestock[best.s] = 0;
      st.maturity[best.s] = 0;
      soldToday[best.s] = true;
      salesToday++;
      if (st.money >= target) return { win: true, day, money: st.money, log };
    }
    // Akhir hari: ternak yang tersisa menagih pakan (atau kelaparan).
    const requiredFeed = st.livestock.chicken * 1 + st.livestock.cow * 5 + st.livestock.sheep * 2;
    if (requiredFeed > 0) {
      if (st.feed >= requiredFeed) st.feed -= requiredFeed;
      else {
        st.feed = 0;
        for (const s of SPECIES_IDS) if (st.livestock[s] > 0) st.maturity[s] = Math.max(0, st.maturity[s] - 5);
      }
    }
  }
  return { win: st.money >= target, day: def.dayLimit, money: st.money, log };
}

/** Generator endless 101+ deterministik: target diturunkan dari hasil reference bot
 *  (60% hasil bot) sehingga level selalu bisa diselesaikan. */
function generateEndlessLevel(n) {
  const num = Math.max(CAMPAIGN_MAX + 1, Math.floor(+n || (CAMPAIGN_MAX + 1)));
  const k = num - CAMPAIGN_MAX;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const namesA = ["Padang Liar", "Pasar Global", "Kandang Raksasa", "Musim Emas", "Zona Badai", "Peternakan Awan", "Lumbung Baja", "Hari Panjang"];
  const namesB = ["Ayam", "Sapi", "Domba", "Campur", "Kilat", "Sulit", "Berkah", "Ekstrem"];
  const name = namesA[Math.floor(rng() * namesA.length)] + " " + namesB[Math.floor(rng() * namesB.length)] + " #" + num;
  const species = k % 5 === 0 ? ["chicken"] : k % 5 === 2 ? ["chicken", "sheep"] : SPECIES_IDS.slice();
  const base = {
    id: num,
    name,
    startMoney: Math.round(800 * Math.pow(1.03, k)),
    startFeed: 40,
    targetMoney: Infinity,
    dayLimit: Math.min(14, 10 + Math.floor(k / 6)),
    salesPerDay: Math.min(3, 1 + Math.floor(k / 50)),
    species,
    modifiers: {
      incomeMul: +(1 + Math.min(0.3, k * 0.002)).toFixed(2),
      costMul: +(1 + Math.min(0.25, k * 0.003)).toFixed(2),
    },
    note: "Skenario endless hasil generator (seeded).",
  };
  const ref = simulateReference(base).money;
  const targetMoney = Math.max(1000, Math.round((ref * 0.6) / 1000) * 1000);
  return { ...base, targetMoney, endless: true };
}

function levelFor(n) {
  const num = Math.max(1, Math.floor(+n || 1));
  if (num <= CAMPAIGN_MAX) return { ...LEVELS[num - 1], endless: false };
  return generateEndlessLevel(num);
}

/* ---------------- progress campaign (versioned) ---------------- */
function loadCampaign() {
  // Legacy progress dari versi pra-campaign sengaja tidak dibaca dan dibersihkan.
  try { localStorage.removeItem(LEGACY_BEST_KEY); } catch (e) { /* abaikan */ }
  try {
    const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
    if (!raw || raw.schemaVersion !== CAMPAIGN_SCHEMA) {
      return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {} };
    }
    const bestByLevel = raw.bestByLevel && typeof raw.bestByLevel === "object" ? raw.bestByLevel : {};
    return {
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.min(9999, Math.floor(+raw.unlocked || 1))),
      bestByLevel,
    };
  } catch (e) {
    return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {} };
  }
}
function saveCampaign(progress) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, Math.min(9999, Math.floor(+progress.unlocked || 1))),
      bestByLevel: progress.bestByLevel || {},
    }));
  } catch (e) { /* abaikan */ }
}

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  let state = null;
  let campaign = online ? null : loadCampaign();
  let levelNum = campaign ? campaign.unlocked || 1 : 1;
  let helpOpen = false;
  let paused = false;

  ensureGameStyle("livestock-empire", GAME_CSS);

  const info = online
    ? [
        { raw: '<span class="gui-chip">HARI <b data-hud="day">1</b></span>' },
        { raw: '<span class="gui-chip"><i class="lse-dot" style="background:#f59e0b"></i>UANG <b data-hud="money">$500</b></span>' },
        { raw: '<span class="gui-chip"><i class="lse-dot" style="background:#22c55e"></i>PAKAN <b data-hud="feed">100</b></span>' },
      ]
    : [
        { raw: '<span class="gui-chip">LEVEL <b data-hud="level">1/' + CAMPAIGN_MAX + '</b></span>' },
        { raw: '<span class="gui-chip">HARI <b data-hud="day">1/2</b></span>' },
        { raw: '<span class="gui-chip"><i class="lse-dot" style="background:#f59e0b"></i>UANG <b data-hud="money">$100</b></span>' },
        { raw: '<span class="gui-chip"><i class="lse-dot" style="background:#e11d48"></i>TARGET <b data-hud="targetMoney">$150</b></span>' },
        { raw: '<span class="gui-chip"><i class="lse-dot" style="background:#22c55e"></i>PAKAN <b data-hud="feed">10</b></span>' },
        { raw: '<span class="gui-chip">JUAL <b data-hud="sales">0/1</b></span>' },
      ];

  const controls = online
    ? [
        { label: "Beli Ayam ($10)", attrs: ' data-buy="chicken" data-amount="1"' },
        { label: "Beli Sapi ($100)", attrs: ' data-buy="cow" data-amount="1"' },
        { label: "Beli Domba ($50)", attrs: ' data-buy="sheep" data-amount="1"' },
        { label: "Beli Pakan (10x $2)", attrs: ' data-buyfeed="10"' },
        { label: "Beri Pakan (10)", attrs: ' data-feed="10"' },
        { label: "Jual Ayam Dewasa", attrs: ' data-sell="chicken"' },
        { label: "Jual Sapi Dewasa", attrs: ' data-sell="cow"' },
        { label: "Jual Domba Dewasa", attrs: ' data-sell="sheep"' },
        { label: "Hari Berikutnya", attrs: ' data-nextday' },
      ]
    : [
        { label: "Beli Ayam Max", attrs: ' data-buy="chicken" data-max="1" title="Beli ayam sebanyak mungkin, sisakan pakan"' },
        { label: "Beli Sapi Max", attrs: ' data-buy="cow" data-max="1" title="Beli sapi sebanyak mungkin, sisakan pakan"' },
        { label: "Beli Domba Max", attrs: ' data-buy="sheep" data-max="1" title="Beli domba sebanyak mungkin, sisakan pakan"' },
        { label: "Beli Pakan (10)", attrs: ' data-buyfeed="10"' },
        { label: "Beri Pakan (10)", attrs: ' data-feed="10"' },
        { label: "Jual Ayam", attrs: ' data-sell="chicken"' },
        { label: "Jual Sapi", attrs: ' data-sell="cow"' },
        { label: "Jual Domba", attrs: ' data-sell="sheep"' },
        { label: "Hari Berikutnya", attrs: ' data-nextday' },
      ];

  createGameShell(root, {
    prefix: "lse",
    category,
    hud: { hiddenChips: ["day", "score", "best", "target"], hiddenActions: ["cheats"] },
    info,
    controls,
    board: { type: "canvas", width: 960, height: 540 },
    overlays: {
      help: {
        title: "Cara Bermain",
        closeLabel: "Tutup",
        closeAction: "help-close",
        wide: true,
        sections: [
          {
            title: "Mode Campaign",
            items: [
              "Level 1-100 adalah skenario handcrafted dengan target uang dan batas hari. Level 101+ adalah endless hasil generator.",
              "Capai <b>target uang</b> sebelum hari habis. Uang awal ikut dihitung.",
              "Setiap hari hanya boleh <b>menjual satu jenis ternak</b> (beberapa level memberi jatah lebih). Sisa jatah tampil di chip JUAL.",
              "<b>Hari Berikutnya</b> menagih pakan untuk ternak yang masih di kandang. Ternak yang kelaparan kehilangan kematangan.",
              "Menang membuka level berikutnya; level 100 membuka mode endless 101+.",
            ],
          },
          {
            title: "Ternak & Ekonomi",
            items: [
              "Ayam: beli $10, jual $25, makan 1 pakan/hari.",
              "Sapi: beli $100, jual $250, makan 5 pakan/hari.",
              "Domba: beli $50, jual $120, makan 2 pakan/hari.",
              "Ternak sejenis berbagi satu bar kematangan: beli banyak dulu, beri pakan sampai 100%, lalu jual semuanya sekaligus.",
              "Harga beli/jual bisa berbeda per level (lihat catatan level di HUD dan kanvas).",
            ],
          },
          {
            title: "Kontrol",
            items: [
              "<b>Beli ... Max</b>: beli sebanyak mungkin sambil menyisakan uang untuk pakan yang dibutuhkan sampai dewasa.",
              "<b>Beli Pakan</b>: menambah stok pakan. <b>Beri Pakan (10)</b>: memakai 10 pakan (+5% kematangan per unit).",
              "<b>Jual</b>: hanya bisa saat kematangan 100% dan jatah hari masih ada.",
              "<b>Hari Berikutnya</b>: lanjut ke hari baru. Di hari terakhir, ini mengakhiri level.",
            ],
          },
          {
            title: "Tips",
            items: [
              "Fokus ke satu jenis ternak per hari agar pakan tidak terbuang ke ternak lain.",
              "Jual sebelum ganti hari supaya tidak membayar pakan ternak yang tersisa.",
              "Saat modal kecil, ayam paling fleksibel; saat modal besar, semua ternak setara.",
            ],
          },
          {
            title: "Mode Online",
            items: [
              "Di room online, kandang dikelola bersama tanpa target/hari campaign. Campaign hanya berjalan di mode solo.",
            ],
          },
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
      over: {
        title: '<span data-over-title>Level selesai</span>',
        body: '<p data-over-reason></p><p data-over-score></p>',
        footHTML: '<div class="gui-foot"><span class="gui-note" data-over-best></span>' +
          '<button class="gui-btn gui-primary" type="button" data-act="next" data-nextbtn hidden>Level Berikutnya</button>' +
          '<button class="gui-btn" type="button" data-act="retry">Ulangi Level</button>' +
          '<button class="gui-btn" type="button" data-exit>Keluar</button></div>',
      },
      pause: {
        title: "Jeda",
        body: "<p>Permainan dijeda. Lanjutkan saat siap.</p>",
        primary: "Lanjut",
        primaryAction: "resume",
      },
    },
  });

  const q = (selector) => root.querySelector(selector);
  const qa = (selector) => root.querySelectorAll(selector);
  const canvas = q("canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const ovHelp = q('[data-ov="help"]');
  const ovOver = q('[data-ov="over"]');
  const ovPause = q('[data-ov="pause"]');
  const overTitle = q("[data-over-title]");
  const overReason = q("[data-over-reason]");
  const overScore = q("[data-over-score]");
  const overBest = q("[data-over-best]");
  const nextBtn = q("[data-nextbtn]");

  const fmt = (n) => "$" + Math.round(n).toLocaleString("en-US");
  const mods = () => state?.modifiers || { incomeMul: 1, costMul: 1 };

  render();

  /* ---------------- render kanvas ---------------- */
  function render() {
    if (!canvas || !ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#87CEEB";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#90EE90";
    ctx.fillRect(0, h * 0.6, w, h * 0.4);
    if (!state) return;

    ctx.textAlign = "left";
    ctx.fillStyle = "#111";
    ctx.font = "bold 22px ui-monospace, SFMono-Regular, Menlo, monospace";
    const tag = state.campaign
      ? "LEVEL " + state.level + (state.endless ? "+" : "") + " · " + state.levelName
      : "Kandang Online";
    ctx.fillText(tag, 24, 40);
    ctx.font = "16px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#222";
    const dayLine = state.campaign
      ? "Hari " + state.day + "/" + state.dayLimit + " · Jual " + state.salesToday + "/" + state.salesPerDay
      : "Hari " + state.day;
    ctx.fillText(dayLine, 24, 64);

    ctx.textAlign = "right";
    ctx.font = "bold 22px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#111";
    ctx.fillText("Uang " + fmt(state.money), w - 24, 40);
    ctx.font = "16px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = state.campaign ? "#9f1239" : "#222";
    ctx.fillText(state.campaign ? "Target " + fmt(state.targetMoney) : "Sandbox", w - 24, 64);
    ctx.fillStyle = "#166534";
    ctx.fillText("Pakan " + state.feed, w - 24, 88);

    for (const id of SPECIES_IDS) drawAnimal(id, w, h);

    if (state.campaign && state.levelNote) {
      ctx.textAlign = "center";
      ctx.font = "500 15px ui-sans-serif, system-ui, sans-serif";
      ctx.fillStyle = "#334155";
      ctx.fillText(state.levelNote, w / 2, h - 48);
    }
    if (state.notice) {
      ctx.textAlign = "center";
      ctx.font = "bold 16px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "#7c2d12";
      ctx.fillText(state.notice, w / 2, h - 22);
    }
  }

  function drawAnimal(type, w, h) {
    const sp = SPECIES[type];
    const x = w * (type === "chicken" ? 0.2 : type === "cow" ? 0.5 : 0.8);
    const y = h * 0.6;
    const allowed = !state.campaign || state.species.includes(type);
    const count = state.livestock[type] || 0;
    const maturity = state.maturity[type] || 0;

    ctx.textAlign = "center";
    ctx.font = "bold 20px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = allowed ? "#111" : "#888";
    ctx.fillText(sp.label, x, y - 68);

    ctx.beginPath();
    ctx.arc(x, y, 50, 0, Math.PI * 2);
    ctx.fillStyle = allowed ? sp.color : "#CCCCCC";
    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 3;
    ctx.stroke();

    if (!allowed) {
      ctx.fillStyle = "#555";
      ctx.font = "bold 16px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText("Terkunci", x, y + 6);
      return;
    }

    ctx.fillStyle = "#000";
    ctx.font = "bold 18px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("x" + count.toLocaleString("en-US"), x, y + 6);

    const barW = 120;
    const barH = 14;
    ctx.fillStyle = "#555";
    ctx.fillRect(x - barW / 2, y + 64, barW, barH);
    ctx.fillStyle = maturity >= 100 ? "#00C853" : "#FFA000";
    ctx.fillRect(x - barW / 2, y + 64, barW * (Math.min(100, maturity) / 100), barH);
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - barW / 2, y + 64, barW, barH);

    ctx.fillStyle = "#000";
    ctx.font = "15px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(Math.round(maturity) + "%", x, y + 98);
    ctx.fillStyle = "#065F46";
    ctx.font = "bold 14px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("Jual " + fmt(sellPrice(type, mods())), x, y + 120);
    if (maturity >= 100 && count > 0) {
      ctx.fillStyle = "#006400";
      ctx.font = "bold 14px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText("SIAP DIJUAL", x, y + 140);
    }
  }

  /* ---------------- HUD + overlay ---------------- */
  function setText(selector, value) {
    const el = q(selector);
    if (el) el.textContent = value;
  }

  function renderHud() {
    if (state) {
      if (state.campaign) {
        setText('[data-hud="level"]', (state.endless ? state.level + "+" : state.level + "/" + CAMPAIGN_MAX));
        setText('[data-hud="day"]', state.day + "/" + state.dayLimit);
        setText('[data-hud="money"]', fmt(state.money));
        setText('[data-hud="targetMoney"]', fmt(state.targetMoney));
        setText('[data-hud="feed"]', String(state.feed));
        setText('[data-hud="sales"]', state.salesToday + "/" + state.salesPerDay);
      } else {
        setText('[data-hud="day"]', String(state.day));
        setText('[data-hud="money"]', "$" + state.money);
        setText('[data-hud="feed"]', String(state.feed));
      }
    }

    if (ovHelp) ovHelp.hidden = !helpOpen;
    if (ovPause) ovPause.hidden = !paused;
    const showOver = Boolean(state?.campaign && (state.phase === "won" || state.phase === "lost"));
    if (ovOver) ovOver.hidden = !showOver || helpOpen || paused;

    if (state?.campaign) {
      const playing = state.phase === "play";
      qa("[data-buy]").forEach((btn) => {
        btn.disabled = !playing || !state.species.includes(btn.dataset.buy) || state.money < buyCost(btn.dataset.buy, mods());
      });
      qa("[data-buyfeed]").forEach((btn) => {
        const amount = Math.max(1, Math.floor(+btn.dataset.buyfeed || 10));
        btn.disabled = !playing || state.money < amount * feedUnitCost(mods());
      });
      qa("[data-feed]").forEach((btn) => {
        const hasAnimals = state.livestock.chicken + state.livestock.cow + state.livestock.sheep > 0;
        btn.disabled = !playing || state.feed < 10 || !hasAnimals;
      });
      qa("[data-sell]").forEach((btn) => {
        const type = btn.dataset.sell;
        btn.disabled = !playing || !state.species.includes(type) || state.livestock[type] <= 0
          || state.maturity[type] < 100 || state.soldToday[type] || state.salesToday >= state.salesPerDay;
      });
      qa("[data-nextday]").forEach((btn) => { btn.disabled = !playing; });
    }

    if (showOver && overTitle) {
      const won = state.phase === "won";
      overTitle.textContent = won ? "Level " + state.level + " selesai!" : "Waktu habis";
      overTitle.className = won ? "lse-win" : "lse-lose";
      if (overReason) {
        overReason.textContent = won
          ? "Target " + fmt(state.targetMoney) + " tercapai dalam " + state.day + " hari dengan " + fmt(state.money) + "."
          : "Kamu mengumpulkan " + fmt(state.money) + " dari target " + fmt(state.targetMoney) + " dalam " + state.dayLimit + " hari.";
      }
      if (overScore) {
        overScore.textContent = "Level " + state.level + (state.endless ? " (Endless)" : "/" + CAMPAIGN_MAX) + " · " + state.levelName;
      }
      if (overBest) {
        const best = Number(campaign?.bestByLevel?.[state.level]) || 0;
        overBest.textContent = "Rekor level ini: " + fmt(best) + " · Level terbuka: " + (campaign?.unlocked || 1);
      }
      if (nextBtn) {
        nextBtn.hidden = !won;
        nextBtn.textContent = state.level === CAMPAIGN_MAX ? "Mulai Endless" : "Level Berikutnya";
      }
    }

    render();
  }

  /* ---------------- state campaign ---------------- */
  function emptyLivestock() { return { chicken: 0, cow: 0, sheep: 0 }; }

  function startLevel(n) {
    levelNum = Math.max(1, Math.floor(+n || 1));
    const def = levelFor(levelNum);
    state = {
      campaign: true,
      level: def.id,
      levelName: def.name,
      levelNote: def.note,
      endless: Boolean(def.endless),
      day: 1,
      dayLimit: def.dayLimit,
      money: def.startMoney,
      startMoney: def.startMoney,
      feed: def.startFeed,
      livestock: emptyLivestock(),
      maturity: emptyLivestock(),
      species: def.species.slice(),
      salesPerDay: def.salesPerDay,
      salesToday: 0,
      soldToday: { chicken: false, cow: false, sheep: false },
      targetMoney: def.targetMoney,
      modifiers: { ...def.modifiers },
      phase: "play",
      notice: "",
    };
    helpOpen = false;
    paused = false;
    renderHud();
  }

  function sandboxState() {
    return {
      day: 1,
      money: 500,
      feed: 100,
      livestock: emptyLivestock(),
      maturity: emptyLivestock(),
    };
  }

  function checkTarget() {
    if (!state?.campaign || state.phase !== "play") return;
    if (state.money >= state.targetMoney) endLevel(true);
  }

  function endLevel(win) {
    if (!state?.campaign || state.phase !== "play") return;
    state.phase = win ? "won" : "lost";
    if (win && campaign) {
      const key = String(state.level);
      const prev = Number(campaign.bestByLevel[key]) || 0;
      if (state.money > prev) campaign.bestByLevel[key] = Math.round(state.money);
      if (state.level >= campaign.unlocked) campaign.unlocked = Math.min(9999, state.level + 1);
      saveCampaign(campaign);
    }
    helpOpen = false;
    paused = false;
    renderHud();
  }

  /* ---------------- aksi ekonomi ---------------- */
  function applyAction(action) {
    if (!state || !action) return;
    if (state.campaign && state.phase !== "play") return;
    const m = mods();

    if (action.type === "buy") {
      const type = action.kind;
      if (!SPECIES[type]) return;
      if (state.campaign && !state.species.includes(type)) {
        state.notice = SPECIES[type].label + " tidak tersedia di level ini.";
        renderHud();
        return;
      }
      const unit = buyCost(type, m);
      let amount;
      if (action.max) {
        const need = Math.max(0, Math.ceil((100 - state.maturity[type]) / 5));
        const feedShort = Math.max(0, need - state.feed);
        const feedBuyUnits = Math.ceil(feedShort / 10) * 10;
        const reserve = feedBuyUnits * feedUnitCost(m);
        amount = Math.max(0, Math.floor((state.money - reserve) / unit));
      } else {
        amount = Math.max(1, Math.floor(+action.amount || 1));
      }
      if (amount <= 0) {
        state.notice = "Uang tidak cukup untuk ternak + pakan.";
        renderHud();
        return;
      }
      const cost = unit * amount;
      if (state.money < cost) {
        state.notice = "Uang tidak cukup.";
        renderHud();
        return;
      }
      state.money -= cost;
      state.livestock[type] += amount;
      state.notice = "";
    } else if (action.type === "buyFeed") {
      const amount = Math.max(1, Math.floor(+action.amount || 10));
      const cost = amount * feedUnitCost(m);
      if (state.money < cost) {
        state.notice = "Uang tidak cukup untuk pakan.";
        renderHud();
        return;
      }
      state.money -= cost;
      state.feed += amount;
      state.notice = "";
    } else if (action.type === "feed") {
      const amount = Math.max(1, Math.floor(+action.amount || 10));
      if (state.feed < amount) {
        state.notice = "Stok pakan kurang.";
        renderHud();
        return;
      }
      state.feed -= amount;
      let remaining = amount;
      const pool = SPECIES_IDS.filter((id) => state.livestock[id] > 0 && state.maturity[id] < 100);
      while (remaining > 0 && pool.length) {
        let total = 0;
        for (const id of pool) total += state.livestock[id];
        let roll = Math.random() * total;
        let target = pool[0];
        for (const id of pool) {
          roll -= state.livestock[id];
          if (roll < 0) { target = id; break; }
        }
        state.maturity[target] = Math.min(100, state.maturity[target] + 5);
        remaining--;
        if (state.maturity[target] >= 100) pool.splice(pool.indexOf(target), 1);
      }
      state.notice = "";
    } else if (action.type === "sell") {
      const type = action.kind;
      if (!SPECIES[type]) return;
      if (state.campaign) {
        if (!state.species.includes(type)) {
          state.notice = SPECIES[type].label + " tidak tersedia di level ini.";
          renderHud();
          return;
        }
        if (state.soldToday[type]) {
          state.notice = SPECIES[type].label + " sudah dijual hari ini.";
          renderHud();
          return;
        }
        if (state.salesToday >= state.salesPerDay) {
          state.notice = "Jatah penjualan hari ini habis. Lanjut hari.";
          renderHud();
          return;
        }
      }
      if (state.livestock[type] > 0 && state.maturity[type] >= 100) {
        const amount = state.livestock[type];
        const price = sellPrice(type, m);
        state.livestock[type] = 0;
        state.maturity[type] = 0;
        state.money += price * amount;
        if (state.campaign) {
          state.soldToday[type] = true;
          state.salesToday++;
        }
        state.notice = "Terjual " + amount.toLocaleString("en-US") + " " + SPECIES[type].label.toLowerCase() + " (+" + fmt(price * amount) + ").";
      } else {
        state.notice = "Ternak belum dewasa atau tidak ada.";
      }
    } else if (action.type === "nextDay") {
      state.day += 1;
      const requiredFeed = state.livestock.chicken * 1 + state.livestock.cow * 5 + state.livestock.sheep * 2;
      if (state.feed >= requiredFeed) {
        state.feed -= requiredFeed;
        for (const id of SPECIES_IDS) if (state.livestock[id] > 0) state.maturity[id] = Math.min(100, state.maturity[id] + 2);
      } else {
        state.feed = 0;
        for (const id of SPECIES_IDS) if (state.livestock[id] > 0) state.maturity[id] = Math.max(0, state.maturity[id] - 5);
      }
      if (state.campaign) {
        if (state.money >= state.targetMoney) { endLevel(true); return; }
        if (state.day > state.dayLimit) { state.day = state.dayLimit; endLevel(false); return; }
        state.salesToday = 0;
        state.soldToday = { chicken: false, cow: false, sheep: false };
      }
      state.notice = "";
    }

    checkTarget();
    publish();
  }

  function publish() {
    renderHud();
    if (online && room?.isHost) room.publishState(state).catch(console.warn);
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action);
  }

  /* ---------------- panel / transisi ---------------- */
  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) paused = false;
    renderHud();
  }
  function togglePause(on) {
    paused = typeof on === "boolean" ? on : !paused;
    if (paused) helpOpen = false;
    renderHud();
  }
  function restartCurrent() {
    helpOpen = false;
    paused = false;
    if (campaign) startLevel(state?.level || levelNum);
    else if (online && room?.isHost) { state = sandboxState(); publish(); }
    renderHud();
  }
  function nextLevel() {
    if (!state?.campaign || state.phase !== "won") return;
    startLevel(state.level + 1);
  }

  /* ---------------- input ---------------- */
  function handleClick(event) {
    const target = event.target;
    if (!target || !target.closest) return;
    if (target.closest("[data-exit]")) { onExit(); return; }
    if (target.closest("[data-help]")) { toggleHelp(); return; }
    if (target.closest("[data-help-close]")) { toggleHelp(false); return; }
    if (target.closest("[data-pause]")) { togglePause(); return; }
    if (target.closest("[data-resume]")) { togglePause(false); return; }
    if (target.closest("[data-restart]")) { restartCurrent(); return; }
    if (paused || helpOpen) return;

    const nextDay = target.closest("[data-nextday]");
    if (nextDay) { submitAction({ type: "nextDay" }); return; }
    const buy = target.closest("[data-buy]");
    if (buy) {
      submitAction({
        type: "buy",
        kind: buy.dataset.buy,
        max: buy.dataset.max === "1",
        amount: Number(buy.dataset.amount) || 1,
      });
      return;
    }
    const buyFeed = target.closest("[data-buyfeed]");
    if (buyFeed) { submitAction({ type: "buyFeed", amount: Number(buyFeed.dataset.buyfeed) || 10 }); return; }
    const feed = target.closest("[data-feed]");
    if (feed) { submitAction({ type: "feed", amount: Number(feed.dataset.feed) || 10 }); return; }
    const sell = target.closest("[data-sell]");
    if (sell) { submitAction({ type: "sell", kind: sell.dataset.sell }); return; }
    const act = target.closest("[data-act]");
    if (act) {
      if (act.dataset.act === "next") nextLevel();
      else if (act.dataset.act === "retry") restartCurrent();
    }
  }

  root.addEventListener("click", handleClick);

  /* ---------------- inisialisasi ---------------- */
  if (online) {
    room.onRoom(() => { render(); });
    if (room.isHost) {
      state = sandboxState();
      publish();
      room.onAction((action) => applyAction(action));
    } else {
      room.onState((nextState) => { state = nextState; renderHud(); });
    }
  } else {
    startLevel(levelNum);
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      removeGameStyle("livestock-empire");
    },
  };
}

/* Data & fungsi murni untuk verifikasi Node (tanpa DOM). */
export const _test = {
  LEVELS,
  CAMPAIGN_MAX,
  CAMPAIGN_KEY,
  SPECIES,
  SPECIES_IDS,
  levelFor,
  generateEndlessLevel,
  simulateReference,
  buyCost,
  sellPrice,
  feedUnitCost,
};
