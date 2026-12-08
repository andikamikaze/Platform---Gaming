/*
 * Kelola Kos — game manajemen kos (idle/tycoon).
 * Simpan sebagai JS/games/kelola-kos.js (id META = nama file), lalu jalankan:
 *   node tools/build-games-manifest.mjs
 *
 * Fitur: 24 kamar / 4 lantai, 13 tipe penghuni, 8 fasilitas, 3 kelas bangunan,
 * rating & mood, quest harian/mingguan/bulanan, 18 trofi (106 ⭐), 6 bakat,
 * 5 perk, Renovasi Total (prestise), waralaba 6 kota, papan mingguan (bot lokal),
 * Toko Dollar, siklus siang-malam, pendapatan offline (CCTV), autosave.
 * Mode online (room): host bermain, tamu menonton progres host secara live.
 */
import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "kelola-kos",
  name: "Kelola Kos",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Dari satu kamar sampai gedung 4 lantai: tagih sewa, renovasi, upgrade fasilitas, dan jaga penghuni tetap senang.",
  bg: ["#fbbf24", "#f59e0b"],
  bestKey: "kelolaKosBest",
};

/* ============================== KONSTANTA ============================== */
const W = 960, H = 640;
const MONTH = 20;                 // 1 bulan game = 20 detik
const CAP = 3;                    // kapasitas tumpukan sewa = 3 bulan
const UPG_BASE = 250e3, UPG_GROW = 1.85, UPG_ADD = 150e3;
const RENOV_BASE = 200e3;
const PRESTIGE_REQ = 400e6;
const SAVE_KEY = "kelolaKosSave";
const OFFLINE_CAP = 8 * 3600;     // maks 8 jam offline

const TENANTS = [
  { id:"mhs",    emoji:"🎓", name:"Mahasiswa",       pay:1.0,  betah:4, w:30 },
  { id:"kar",    emoji:"💼", name:"Karyawan",        pay:1.3,  betah:4, w:22 },
  { id:"band",   emoji:"🎸", name:"Anak Band",       pay:1.15, betah:3, w:12 },
  { id:"vlog",   emoji:"📸", name:"Vlogger",         pay:0.95, betah:2, w:10 },
  { id:"prog",   emoji:"💻", name:"Programmer",      pay:1.5,  betah:5, w:10 },
  { id:"guru",   emoji:"📖", name:"Guru Ngaji",      pay:1.1,  betah:5, w:10 },
  { id:"sultan", emoji:"🕶️", name:"Sultan",          pay:2.4,  betah:2, w:6 },
  { id:"pejabat",emoji:"🎩", name:"Pejabat",         pay:3.0,  betah:4, w:4, premium:true },
  { id:"artis",  emoji:"🌟", name:"Artis",           pay:3.4,  betah:3, w:3, premium:true },
  { id:"kantor", emoji:"🏢", name:"Karyawan Kantor", pay:1.75, betah:5, w:5, premium:true },
  { id:"bos",    emoji:"🤵", name:"Bos Elit",        pay:5.2,  betah:4, w:3, minRating:4.0 },
  { id:"kong",   emoji:"💎", name:"Konglomerat",     pay:8.5,  betah:3, w:2, minRating:4.6 },
  { id:"vvip",   emoji:"👑", name:"Tamu VVIP",       pay:12,   betah:5, w:0, vip:true },
];
const TMAP = {};
TENANTS.forEach(function (t) { TMAP[t.id] = t; });

const FACILITIES = [
  { emoji:"📶", name:"WiFi Kencang",     base:750e3 },
  { emoji:"❄️", name:"AC & Ventilasi",   base:1.2e6 },
  { emoji:"🍳", name:"Dapur Bersama",    base:2e6 },
  { emoji:"🛵", name:"Area Parkir",      base:3.2e6 },
  { emoji:"🛡️", name:"Keamanan 24 Jam",  base:5e6 },
  { emoji:"🏊", name:"Kolam Renang",     base:7e6,  premium:true },
  { emoji:"🛗", name:"Lift",             base:10e6, premium:true },
  { emoji:"🌇", name:"Rooftop Cafe",     base:14e6, premium:true },
];

const CLASSES = [
  { emoji:"🏠", name:"Kos",           mult:1.0,  maxLv:6 },
  { emoji:"🏡", name:"Kos Eksklusif", mult:1.4,  maxLv:8,  cost:1.2e9, rating:3.5, rooms:12 },
  { emoji:"🏙️", name:"Apartemen",     mult:1.95, maxLv:10, cost:12e9,  rating:4.3, rooms:24 },
];
const FLOOR_COST = [0, 60e6, 400e6, 2.5e9]; // indeks n-1 untuk lantai n

const CITIES = [
  { name:"Bandung",    cost:75e6,  pct:0.02 },
  { name:"Surabaya",   cost:400e6, pct:0.03 },
  { name:"Yogyakarta", cost:2e9,   pct:0.04 },
  { name:"Semarang",   cost:10e9,  pct:0.05 },
  { name:"Makassar",   cost:50e9,  pct:0.06 },
  { name:"Jakarta",    cost:250e9, pct:0.08 },
];

const TALENTS = [
  { id:"bintang", emoji:"⭐", name:"Bintang Ekstra",  desc:"+12% hadiah Bintang renovasi / lv", costs:[7,9,11,14,18] },
  { id:"modal",   emoji:"💰", name:"Modal Renovasi",  desc:"+Rp 5 jt uang awal era baru / lv",  costs:[3,5,8,12,16] },
  { id:"kavling", emoji:"📶", name:"Kavling Siap",    desc:"Era baru mulai dengan WiFi Lv.1–3", costs:[4,6,9,12,15] },
  { id:"koneksi", emoji:"🧲", name:"Koneksi Luas",    desc:"+15% kecepatan penghuni baru / lv", costs:[3,5,7,10,13] },
  { id:"tukang",  emoji:"🔨", name:"Tukang Andal",    desc:"−8% biaya renovasi kamar / lv",     costs:[2,4,6,9,12] },
  { id:"nego",    emoji:"🛠️", name:"Nego Fasilitas",  desc:"−6% harga fasilitas / lv",          costs:[2,4,6,9,12] },
];

const PERKS = [
  { id:"modalAwal", emoji:"💰", name:"Modal Awal",   desc:"+Rp 2 jt uang awal / lv",            max:10, base:3, growth:1.6 },
  { id:"marketing", emoji:"📣", name:"Pemasaran",    desc:"+20% peluang penghuni baru / lv",    max:5,  base:4, growth:1.7 },
  { id:"manajer",   emoji:"🤵", name:"Manajer Kos",  desc:"Auto-tagih: Lv.2 tiap 4 dtk, Lv.5 tiap 0,5 dtk", max:5, base:5, growth:1.8 },
  { id:"cctv",      emoji:"📹", name:"CCTV Online",  desc:"+20% pendapatan offline / lv (maks 130%)", max:6, base:4, growth:1.7 },
  { id:"investor",  emoji:"📈", name:"Investor Kos", desc:"Pengali semua kamar, tambahan mengecil", max:99, base:5, growth:1.7 },
];

const SHOP = [
  { id:"boost",  emoji:"⚡", name:"Boost ×3 Pendapatan", cost:5,  desc:"Semua kamar ×3 selama 15 menit" },
  { id:"magnet", emoji:"🧲", name:"Magnet Penghuni",     cost:5,  desc:"Kedatangan ×3 selama 15 menit" },
  { id:"mood",   emoji:"😊", name:"Mood Semua 100%",     cost:3,  desc:"Cegah penghuni pindah" },
  { id:"fill",   emoji:"🚀", name:"Isi Semua Kamar",     cost:5,  desc:"Semua kamar kosong langsung terisi" },
  { id:"vvip",   emoji:"👑", name:"Tamu VVIP",           cost:10, desc:"1 kamar diisi tamu super kaya (60 dtk)" },
  { id:"star1",  emoji:"🎁", name:"Bonus Bintang +1",    cost:20, desc:"Langsung dapat 1 ⭐" },
  { id:"star5",  emoji:"🎁", name:"Bonus Bintang +5",    cost:80, desc:"Langsung dapat 5 ⭐" },
  { id:"unlimited", emoji:"🔒", name:"Saldo Unlimited",  cost:0,  desc:"Segera hadir", locked:true },
];

const TROPHIES = [
  { id:"t1",  emoji:"🛏️", name:"Kamar Pertama",     desc:"Penghuni pertama masuk",        stars:1,  cond:function(s){ return s.stats.tenants>=1; } },
  { id:"t2",  emoji:"🏠", name:"Satu Lantai Penuh", desc:"6 kamar terisi bersamaan",      stars:2,  cond:function(s){ return s.rooms.filter(function(r){return r.t;}).length>=6; } },
  { id:"t3",  emoji:"🏗️", name:"Dua Lantai",        desc:"Bangun lantai 2",               stars:3,  cond:function(s){ return s.floors>=2; } },
  { id:"t4",  emoji:"🏢", name:"Gedung 4 Lantai",   desc:"24 kamar terbangun",            stars:6,  cond:function(s){ return s.floors>=4; } },
  { id:"t5",  emoji:"💰", name:"Jutaan Pertama",    desc:"Total pendapatan Rp 10 jt",     stars:2,  cond:function(s){ return s.stats.income>=10e6; } },
  { id:"t6",  emoji:"💵", name:"Sultan Kos",        desc:"Total pendapatan Rp 1 M",       stars:5,  cond:function(s){ return s.stats.income>=1e9; } },
  { id:"t7",  emoji:"🏦", name:"Juragan Kos",       desc:"Total pendapatan Rp 10 M",      stars:8,  cond:function(s){ return s.stats.income>=10e9; } },
  { id:"t8",  emoji:"📶", name:"WiFi Maksimal",     desc:"WiFi sampai Lv.5",              stars:3,  cond:function(s){ return s.fac[0]>=5; } },
  { id:"t9",  emoji:"✨", name:"Fasilitas Lengkap", desc:"Semua 8 fasilitas terpasang",   stars:6,  cond:function(s){ return s.fac.every(function(f){return f>=1;}); } },
  { id:"t10", emoji:"🏆", name:"Fasilitas Maksimal",desc:"Semua fasilitas Lv.5 (+160%)",  stars:12, cond:function(s){ return s.fac.every(function(f){return f>=5;}); } },
  { id:"t11", emoji:"⭐", name:"Rating 4",          desc:"Rating kos ≥ 4,0",              stars:5,  cond:function(s){ return s.rating>=4; } },
  { id:"t12", emoji:"🌟", name:"Rating Sempurna",   desc:"Rating kos ≥ 4,9",              stars:8,  cond:function(s){ return s.rating>=4.9; } },
  { id:"t13", emoji:"🎩", name:"Penghuni Premium",  desc:"Terima penghuni premium",       stars:4,  cond:function(s){ return !!s.stats.premiumSeen; } },
  { id:"t14", emoji:"💎", name:"Penghuni Elit",     desc:"Terima Bos / Konglomerat",      stars:8,  cond:function(s){ return !!s.stats.elitSeen; } },
  { id:"t15", emoji:"🔄", name:"Era Baru",          desc:"Renovasi Total 1×",             stars:5,  cond:function(s){ return s.stats.prestiges>=1; } },
  { id:"t16", emoji:"🏙️", name:"Cabang Pertama",    desc:"Buka 1 waralaba",               stars:6,  cond:function(s){ return s.fr.filter(function(f){return f.owned;}).length>=1; } },
  { id:"t17", emoji:"🌆", name:"Tiga Cabang",       desc:"Buka 3 waralaba",               stars:8,  cond:function(s){ return s.fr.filter(function(f){return f.owned;}).length>=3; } },
  { id:"t18", emoji:"🗼", name:"Juragan Jakarta",   desc:"Buka cabang Jakarta",           stars:14, cond:function(s){ return !!s.fr[5].owned; } },
]; // total 106 ⭐

const QUESTS = {
  daily: [
    { id:"d1", desc:"Tagih sewa 150 kamar",   key:"collects", target:150,   reward:5e6 },
    { id:"d2", desc:"Kumpulkan Rp 100 jt",    key:"income",   target:100e6, reward:20e6 },
    { id:"d3", desc:"Dapat 10 penghuni baru", key:"tenants",  target:10,    reward:8e6 },
    { id:"d4", desc:"Kelola 20 menit",        key:"play",     target:1200,  reward:5e6 },
  ],
  weekly: [
    { id:"w1", desc:"Tagih 1.200 kamar",      key:"collects",   target:1200,  reward:60e6 },
    { id:"w2", desc:"Renovasi 15 kamar",      key:"renovs",     target:15,    reward:100e6 },
    { id:"w3", desc:"Beli 8 fasilitas",       key:"facilities", target:8,     reward:80e6 },
    { id:"w4", desc:"Kumpulkan Rp 10 M",      key:"income",     target:10e9,  reward:300e6 },
  ],
  monthly: [
    { id:"m1", desc:"Upgrade kamar 150×",     key:"upgrades",  target:150,  reward:600e6 },
    { id:"m2", desc:"Renovasi 50 kamar",      key:"renovs",    target:50,   reward:1e9 },
    { id:"m3", desc:"Kumpulkan Rp 50 M",      key:"income",    target:50e9, reward:3e9 },
    { id:"m4", desc:"Renovasi Total 3×",      key:"prestiges", target:3,    reward:6e9 },
  ],
};

const KOS_NAMES = ["Kos Maju Jaya","Kos Berkah","Kos Sejahtera","Kos Harmoni","Kos Pelangi","Kos Mandiri","Kos Bahagia","Kos Cendana","Kos Flamboyan","Kos Anggrek"];

const HELP_LINES = [
  "CAMPAIGN: 100 level handcrafted + endless 101+.",
  "Target = total pendapatan kumulatif (bukan saldo kas).",
  "Capai target sebelum waktu habis untuk membuka level berikutnya.",
  "Progress tersimpan di perangkat ini (kelolaKosCampaignV1).",
  "",
  "🎯 INTI: isi kamar → tagih sewa → kembangkan kos.",
  "",
  "💰 Sewa menumpuk tiap bulan (1 bulan = 20 dtk).",
  "Ketuk kamar ber-💰 untuk menagih. Kapasitas 3 bulan;",
  "kalau penuh: uang hangus, mood turun, penghuni pindah.",
  "",
  "🔨 Kamar kosong harus direnovasi dulu (Rp 200 rb),",
  "lalu penghuni datang sendiri. Tarif rendah = cepat datang.",
  "",
  "▲ Upgrade kamar: +Rp 150 rb/bln per level, biaya ×1,85.",
  "Maks level: Kos 6, Kos Eksklusif 8, Apartemen 10.",
  "",
  "✨ Fasilitas: +4% sewa SEMUA kamar per tingkat (maks 5).",
  "Prioritaskan WiFi: murah, balik modal paling cepat.",
  "",
  "🏠 Kelas: Kos ×1,00 → Eksklusif ×1,40 → Apartemen ×1,95.",
  "🏗️ Lantai: 2 (Rp 60 jt), 3 (Rp 400 jt), 4 (Rp 2,5 M).",
  "Lantai baru & penghuni premium butuh 📦 Paket Ekspansi.",
  "",
  "★ Rating naik dari kamar terisi, mood & fasilitas.",
  "≥4,0 membuka 🤵 Bos Elit; ≥4,6 membuka 💎 Konglomerat.",
  "",
  "🔄 Renovasi Total: reset kos, dapat ⭐ permanen (bakat).",
  "Syarat: pendapatan siklus Rp 400 jt. Jangan terlalu awal!",
  "",
  "🏙️ Waralaba: royalti otomatis mengikuti pendapatan kos.",
  "🤵 Manajer cabang: +40% & tetap cuan saat offline.",
  "",
  "🏆 Papan mingguan: juara 1/2/3 dapat 20/10/5 💵.",
  "💵 dipakai untuk Boost ×3 / Magnet / Mood di Toko.",
  "",
  "☁️ Progres tersimpan otomatis di perangkat ini.",
];

/* ============================== CAMPAIGN ============================== */
/*
 * Campaign Kelola Kos: 100 level handcrafted + generator endless mulai 101.
 * Satu level = satu skenario ekonomi dengan target uang dan batas waktu.
 *   targetMoney = TOTAL PENDAPATAN KUMULATIF (stats.income), bukan saldo kas,
 *                 supaya pemain bebas reinvest tanpa kehilangan progres target.
 *   startMoney  = modal awal (kas) level.
 *   modifiers.incomeMul = pengali sewa semua kamar.
 *   modifiers.costMul   = pengali biaya renovasi/upgrade/fasilitas.
 *   modifiers.eventBias = pengali peluang kedatangan penghuni & tamu VVIP.
 *   ai.skill            = kekuatan rival papan mingguan; sedikit menekan kedatangan.
 *   ai.aggression       = kecepatan mood penghuni turun.
 * Data statis di file ini; level 101+ dibuat deterministik dari nomor level.
 */
/* CAMPAIGN-DATA-START */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_KEY = "kelolaKosCampaignV1";
const CAMPAIGN_VER = 1;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LEVELS = [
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

function getLevelDef(levelNum) {
  const n = Math.max(1, Math.min(9999, Math.floor(Number(levelNum) || 1)));
  if (n <= CAMPAIGN_TOTAL) return LEVELS[n - 1];
  return makeEndlessLevel(n);
}

/* Generator 101+: deterministik dari nomor level, shape sama dengan LEVELS. */
function makeEndlessLevel(levelNum) {
  const n = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(Number(levelNum) || CAMPAIGN_TOTAL + 1));
  const tier = n - CAMPAIGN_TOTAL;
  const rng = mulberry32((n * 2654435761) >>> 0);
  const timeLimitSec = 285 + Math.floor(rng() * 2) * 15;
  const growth = Math.min(1.05, Math.pow(1.005, tier - 1));
  const targetMoney = Math.round(LEVELS[CAMPAIGN_TOTAL - 1].targetMoney * growth * (timeLimitSec / 300) / 250e3) * 250e3;
  const modifiers = {
    incomeMul: Math.round(Math.max(0.84, 0.90 - Math.min(0.06, tier * 0.001)) * 100) / 100,
    costMul: Math.round(Math.min(1.2, 1.10 + Math.min(0.10, tier * 0.002)) * 100) / 100,
    eventBias: Math.round(Math.max(0.86, 0.94 - Math.min(0.08, tier * 0.001)) * 100) / 100,
  };
  const ai = { skill: Math.min(1, 0.7 + tier * 0.01), aggression: Math.min(1, 0.6 + tier * 0.01) };
  const startMoney = Math.round((2e6 + (tier % 4) * 1e6 + rng() * 0.5e6) / 1e5) * 1e5;
  const themes = ["Pasar Pagi", "Hujan Malam", "Kampus Ramai", "Kota Sibuk", "Akhir Pekan", "Musim Wisuda"];
  return {
    id: n,
    name: "Endless " + tier + " - " + themes[Math.floor(rng() * themes.length)],
    startMoney: startMoney,
    targetMoney: targetMoney,
    timeLimitSec: timeLimitSec,
    modifiers: modifiers,
    ai: ai,
    note: "Target dan tekanan naik perlahan. Kejar pendapatan kumulatif.",
    endless: true,
  };
}
/* CAMPAIGN-DATA-END */

/* ============================== MOUNT ============================== */
export function mount(root, context) {
  context = context || {};
  const mode = context.mode || "ai";
  const room = context.room || null;
  const category = context.category || META.category;
  const playerName = context.playerName || "Player";
  const onExit = context.onExit || function () {};
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  const interactive = !online || Boolean(room.isHost);
  let roomData = room ? room.room || null : null;
  let state = null;
  const campaignMode = !online;
  let campaign = null, level = null, levelNum = 1, run = null;
  let levelMods = { incomeMul: 1, costMul: 1, eventBias: 1 };
  let levelAi = { skill: 0, aggression: 0 };
  let helpOpen = false;
  const hudCache = {};

  const ui = createGameShell(root, {
    prefix: "kelola-kos",
    category: category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "target", label: "TARGET" },
        { key: "time", label: "TIME" },
        { key: "best", label: "BEST", priority: "low" },
      ],
    },
    board: { type: "canvas", width: W, height: H },
    info: [],
    controls: [],
    overlays: {
      help: {
        title: "Cara main Kelola Kos",
        sections: [
          { title: "Dasar", items: [
            "Isi kamar → tagih sewa → kembangkan kos.",
            "Ketuk kamar ber-💰 untuk menagih. Kapasitas 3 bulan — kalau penuh, penghuni kesal dan pindah.",
            "Kamar kosong direnovasi dulu, lalu penghuni datang sendiri. Atur tarif lewat 💸 di bawah gedung.",
          ]},
          { title: "Kembangkan", items: [
            "▲ Upgrade kamar: +Rp 150 rb/bln per level (biaya ×1,85 per level).",
            "Fasilitas: +4% sewa semua kamar per tingkat. WiFi paling murah — beli duluan.",
            "Naik kelas Kos → Kos Eksklusif → Apartemen, tambah lantai sampai 24 kamar (butuh Paket Ekspansi).",
          ]},
          { title: "Campaign", items: [
            "Level 1-100 handcrafted; level 101+ endless.",
            "Target = total pendapatan kumulatif, bukan saldo uang.",
            "Capai target sebelum waktu habis untuk membuka level berikutnya.",
            "Progress campaign tersimpan di perangkat ini (kelolaKosCampaignV1).",
          ]},
          { title: "Jangka panjang", items: [
            "Renovasi Total (pendapatan siklus ≥ Rp 400 jt) memberi ⭐ permanen untuk bakat & perk.",
            "Waralaba menyetor royalti otomatis; Manajer +40% dan tetap menghasilkan saat offline.",
            "Juara papan mingguan dapat 💵 untuk Boost/Magnet di Toko. Klaim quest & trofi tiap main!",
          ]},
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
      result: {
        name: "result",
        title: "Hasil Level",
        body: `<div class="gui-stats">
          <div class="gui-stat-box"><u>Pendapatan</u><b data-result="income">-</b></div>
          <div class="gui-stat-box"><u>Target</u><b data-result="target">-</b></div>
          <div class="gui-stat-box"><u>Waktu</u><b data-result="time">-</b></div>
          <div class="gui-stat-box"><u>Sisa Uang</u><b data-result="cash">-</b></div>
        </div>`,
        note: " ",
        primary: "Lanjut",
        primaryAction: "campaign-next",
        actions: [{ label: "Ulangi", attrs: "data-campaign-retry" }],
      },
    },
  });

  /* ---- canvas (kompatibel dengan kit: [data-board] bisa canvas / wrapper) ---- */
  const boardEl = root.querySelector("[data-board]");
  let canvas = null;
  if (boardEl && boardEl.tagName === "CANVAS") canvas = boardEl;
  else if (boardEl && boardEl.querySelector) canvas = boardEl.querySelector("canvas");
  if (!canvas && typeof document !== "undefined") {
    canvas = document.createElement("canvas");
    (boardEl || root).appendChild(canvas);
  }
  canvas.width = W; canvas.height = H;
  canvas.style.display = "block";
  canvas.style.touchAction = "none";
  const ctx = canvas.getContext("2d");

  /* ---- state & penyimpanan ---- */
  function newRoom() { return { lv:1, state:"empty", pile:0, t:null }; }

  function defaultState() {
    return {
      v: 1,
      setupDone: false,
      kosName: "Kos Maju Jaya",
      owner: playerName,
      money: 1.2e6,
      dollars: 0,
      stars: 0,
      prestige: 0,
      expansion: false,
      baseRent: 300e3,
      cls: 0,
      floors: 1,
      rooms: [],
      fac: [0,0,0,0,0,0,0,0],
      talents: { bintang:0, modal:0, kavling:0, koneksi:0, tukang:0, nego:0 },
      perks: { modalAwal:0, marketing:0, manajer:0, cctv:0, investor:0 },
      fr: CITIES.map(function () { return { owned:false, tier:0, mgr:false }; }),
      boostLeft: 0,
      magnetLeft: 0,
      mgrTimer: 0,
      cycleIncome: 0,
      rating: 2,
      dayTime: 30,
      stats: { income:0, collects:0, tenants:0, renovs:0, upgrades:0, facilities:0, prestiges:0, play:0, premiumSeen:false, elitSeen:false },
      claimed: {},
      q: null,
      lb: null,
      lastSave: Date.now(),
    };
  }

  function freshCycle(s) {
    s.money = 1.2e6 + 5e6 * s.talents.modal + 2e6 * s.perks.modalAwal;
    s.baseRent = 300e3;
    s.cls = 0;
    s.floors = 1;
    s.rooms = [];
    for (let i = 0; i < 6; i++) s.rooms.push(newRoom());
    s.fac = [0,0,0,0,0,0,0,0];
    const k = s.talents.kavling;
    s.fac[0] = k >= 5 ? 3 : k >= 3 ? 2 : k >= 1 ? 1 : 0;
    s.cycleIncome = 0;
    s.rating = 2;
    s.boostLeft = 0; s.magnetLeft = 0; s.mgrTimer = 0;
  }

  function save() {
    if (!interactive || !st) return;
    if (campaignMode) {
      if (campaign && run) {
        campaign.run = {
          levelNum: levelNum,
          elapsed: run.elapsed,
          done: run.done,
          won: run.won,
          reason: run.reason,
          st: st,
        };
      }
      saveCampaign();
      return;
    }
    st.lastSave = Date.now();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(st));
      const best = Number(localStorage.getItem(META.bestKey) || 0);
      if (st.stats.income > best) localStorage.setItem(META.bestKey, String(Math.floor(st.stats.income)));
    } catch (e) { /* penyimpanan penuh / private mode */ }
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || s.v !== 1) return null;
      const d = defaultState();
      Object.keys(d).forEach(function (k) { if (s[k] !== undefined) d[k] = s[k]; });
      d.talents = Object.assign(defaultState().talents, s.talents || {});
      d.perks = Object.assign(defaultState().perks, s.perks || {});
      d.stats = Object.assign(defaultState().stats, s.stats || {});
      if (!Array.isArray(d.rooms)) d.rooms = [];
      if (!Array.isArray(d.fac) || d.fac.length !== 8) d.fac = [0,0,0,0,0,0,0,0];
      if (!Array.isArray(d.fr) || d.fr.length !== 6) d.fr = CITIES.map(function () { return { owned:false, tier:0, mgr:false }; });
      return d;
    } catch (e) { return null; }
  }

  /* ---- progress campaign (solo) ---- */
  function defaultCampaign() {
    return { v: CAMPAIGN_VER, unlocked: 1, current: 1, cleared: {}, endlessBest: 0, run: null };
  }
  function resetLegacyProgress() {
    // Progres lama (random/idle) di-reset sesuai keputusan pemilik produk.
    try {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(META.bestKey);
    } catch (e) { /* storage diblokir */ }
  }
  function loadCampaign() {
    try {
      const raw = localStorage.getItem(CAMPAIGN_KEY);
      if (!raw) { resetLegacyProgress(); return defaultCampaign(); }
      const c = JSON.parse(raw);
      if (!c || c.v !== CAMPAIGN_VER) { resetLegacyProgress(); return defaultCampaign(); }
      const d = defaultCampaign();
      d.unlocked = Math.max(1, Math.min(9999, Math.floor(Number(c.unlocked) || 1)));
      d.current = Math.max(1, Math.min(d.unlocked, Math.floor(Number(c.current) || d.unlocked)));
      d.endlessBest = Math.max(0, Math.min(9999, Math.floor(Number(c.endlessBest) || 0)));
      if (c.cleared && typeof c.cleared === "object") {
        Object.keys(c.cleared).forEach(function (k) {
          const n = Math.floor(Number(k));
          if (n >= 1 && n <= 9999) d.cleared[n] = c.cleared[k];
        });
      }
      if (c.run && typeof c.run === "object" && c.run.st && c.run.st.v === 1
        && Array.isArray(c.run.st.rooms) && c.run.st.rooms.length > 0
        && Array.isArray(c.run.st.fac) && Array.isArray(c.run.st.fr) && c.run.st.stats
        && c.run.levelNum === d.current) d.run = c.run;
      return d;
    } catch (e) { return defaultCampaign(); }
  }
  function saveCampaign() {
    if (!campaign || !campaignMode) return;
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(campaign)); } catch (e) { /* penyimpanan penuh */ }
  }

  let st = null;
  let welcome = null, modal = null;
  let armRenov = false, armUntil = 0;
  let setupName = KOS_NAMES[Math.floor(Math.random() * KOS_NAMES.length)];
  let setupRent = 300e3;
  let toasts = [];
  const trophyNotify = {};

  /* ---- util ---- */
  function fmt(n) {
    n = Math.floor(n);
    const a = Math.abs(n);
    function tr(x) {
      let s = x.toFixed(x < 10 ? 2 : 1);
      if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
      return s.replace(".", ",");
    }
    if (a >= 1e12) return "Rp " + tr(n / 1e12) + " T";
    if (a >= 1e9)  return "Rp " + tr(n / 1e9) + " M";
    if (a >= 1e6)  return "Rp " + tr(n / 1e6) + " jt";
    if (a >= 1e3)  return "Rp " + tr(n / 1e3) + " rb";
    return "Rp " + n;
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    if (sec >= 3600) return Math.floor(sec / 3600) + "j " + Math.floor((sec % 3600) / 60) + "m";
    if (sec >= 60) return Math.floor(sec / 60) + "m " + (sec % 60) + "d";
    return sec + " dtk";
  }
  function fmtClock(sec) {
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }
  function toast(msg) {
    toasts.push({ msg: msg, until: Date.now() + 2600 });
    if (toasts.length > 4) toasts.shift();
  }

  /* ---- ekonomi ---- */
  function facLevels(s) { return s.fac.reduce(function (a, b) { return a + b; }, 0); }
  function roomRent(s, rm) {
    if (!rm.t) return 0;
    const t = TMAP[rm.t.type];
    const mood = 0.71 + 0.0058 * rm.t.mood;
    return (s.baseRent + UPG_ADD * (rm.lv - 1)) * t.pay
      * (1 + 0.04 * facLevels(s))
      * (1 + 0.10 * Math.sqrt(s.prestige))
      * (1 + 0.28 * (1 - Math.pow(0.9, s.perks.investor)))
      * (1 + 0.06 * (s.rating - 3))
      * CLASSES[s.cls].mult
      * mood
      * (s.boostLeft > 0 ? 3 : 1)
      * (levelMods.incomeMul || 1);
  }
  function kosRate(s) {
    let r = 0;
    for (let i = 0; i < s.rooms.length; i++) r += roomRent(s, s.rooms[i]) / MONTH;
    return r;
  }
  function royaltyRate(s) {
    const base = kosRate(s);
    let r = 0;
    s.fr.forEach(function (f, i) {
      if (f.owned) r += base * CITIES[i].pct * (1 + 0.2 * (f.tier - 1)) * (f.mgr ? 1.4 : 1);
    });
    return r;
  }
  function ratingTarget(s) {
    const built = s.rooms.length;
    let occ = 0, moodSum = 0;
    s.rooms.forEach(function (r) { if (r.t) { occ++; moodSum += r.t.mood; } });
    const occR = built ? occ / built : 0;
    const moodAvg = occ ? moodSum / occ / 100 : 0;
    const facS = facLevels(s) / 40;
    return Math.max(1, Math.min(5, 1 + 4 * (0.45 * occR + 0.30 * moodAvg + 0.25 * facS)));
  }
  function addMoney(n) {
    st.money += n;
    st.cycleIncome += n;
    st.stats.income += n;
    qCount("income", n);
    if (st.lb) st.lb.income += n;
  }
  function pickTenant() {
    const pool = TENANTS.filter(function (t) {
      return !t.vip && (!t.premium || st.expansion) && (!t.minRating || st.rating >= t.minRating);
    });
    let sum = 0;
    pool.forEach(function (t) { sum += t.w; });
    let r = Math.random() * sum;
    for (let i = 0; i < pool.length; i++) { r -= pool[i].w; if (r <= 0) return pool[i]; }
    return pool[0];
  }
  function spawnTenant(rm, t) {
    rm.state = "occupied";
    rm.pile = 0;
    rm.t = { type: t.id, mood: 100, stay: t.vip ? 60 : (45 + t.betah * 40) * (0.75 + Math.random() * 0.6) };
    st.stats.tenants++;
    qCount("tenants", 1);
    if (t.premium) st.stats.premiumSeen = true;
    if (t.minRating) st.stats.elitSeen = true;
    if (t.premium || t.minRating || t.vip) toast(t.emoji + " " + t.name + " masuk!");
  }
  function collectRoom(rm, silent) {
    if (!rm.pile || rm.pile < 1) return 0;
    const v = rm.pile;
    rm.pile = 0;
    addMoney(v);
    st.stats.collects++;
    qCount("collects", 1);
    if (rm.t) rm.t.mood = Math.min(100, rm.t.mood + 12);
    if (!silent) toast("💰 +" + fmt(v));
    return v;
  }
  function collectAll(silent) {
    let total = 0, n = 0;
    st.rooms.forEach(function (rm) {
      if (rm.pile >= 1) { total += collectRoom(rm, true); n++; }
    });
    if (n > 0 && !silent) toast("💰 +" + fmt(total) + " (" + n + " kamar)");
    return total;
  }
  function renovCost() { return Math.round(RENOV_BASE * (1 - 0.08 * st.talents.tukang) * (levelMods.costMul || 1)); }
  function renovate(rm) {
    if (rm.state !== "empty") return;
    const c = renovCost();
    if (st.money < c) { toast("Uang belum cukup untuk renovasi"); return; }
    st.money -= c;
    rm.state = "ready";
    rm.pile = 0;
    st.stats.renovs++;
    qCount("renovs", 1);
  }
  function maxLv() { return CLASSES[st.cls].maxLv; }
  function upgCost(rm) { return Math.round(UPG_BASE * Math.pow(UPG_GROW, rm.lv - 1) * (levelMods.costMul || 1)); }
  function upgrade(rm) {
    if (rm.lv >= maxLv()) { toast("Level maks untuk kelas " + CLASSES[st.cls].name); return; }
    const c = upgCost(rm);
    if (st.money < c) { toast("Uang belum cukup untuk upgrade"); return; }
    st.money -= c;
    rm.lv++;
    st.stats.upgrades++;
    qCount("upgrades", 1);
  }
  function facCost(i) { return Math.round(FACILITIES[i].base * Math.pow(2, st.fac[i]) * (1 - 0.06 * st.talents.nego) * (levelMods.costMul || 1)); }
  function buyFac(i) {
    if (st.fac[i] >= 5) return;
    if (FACILITIES[i].premium && !st.expansion) { toast("Butuh 📦 Paket Ekspansi"); return; }
    const c = facCost(i);
    if (st.money < c) { toast("Uang belum cukup"); return; }
    st.money -= c;
    st.fac[i]++;
    st.stats.facilities++;
    qCount("facilities", 1);
    toast(FACILITIES[i].emoji + " " + FACILITIES[i].name + " Lv." + st.fac[i]);
  }
  function buyFloor() {
    const n = st.floors + 1;
    if (n > 4) return;
    if (!st.expansion) { toast("Butuh 📦 Paket Ekspansi untuk lantai baru"); return; }
    const c = FLOOR_COST[n - 1];
    if (st.money < c) { toast("Uang belum cukup"); return; }
    st.money -= c;
    st.floors = n;
    for (let i = 0; i < 6; i++) st.rooms.push(newRoom());
    toast("🏗️ Lantai " + n + " dibangun! +6 kamar");
  }
  function classUp() {
    const next = CLASSES[st.cls + 1];
    if (!next) return;
    if (st.money < next.cost || st.rating < next.rating || st.rooms.length < next.rooms) { toast("Syarat naik kelas belum terpenuhi"); return; }
    st.money -= next.cost;
    st.cls++;
    toast("🎉 Naik kelas: " + CLASSES[st.cls].name + "!");
  }
  function buyExpansion() {
    if (st.expansion) return;
    if (st.money >= 500e6) st.money -= 500e6;
    else if (st.stars >= 25) st.stars -= 25;
    else { toast("Butuh Rp 500 jt atau 25 ⭐"); return; }
    st.expansion = true;
    toast("📦 Paket Ekspansi aktif! Lantai & premium terbuka");
  }
  function buyTalent(id) {
    const t = TALENTS.find(function (x) { return x.id === id; });
    const lv = st.talents[id];
    if (!t || lv >= 5) return;
    const c = t.costs[lv];
    if (st.stars < c) { toast("Bintang belum cukup"); return; }
    st.stars -= c;
    st.talents[id]++;
    toast(t.emoji + " " + t.name + " Lv." + st.talents[id]);
  }
  function perkCost(p) { return Math.round(p.base * Math.pow(p.growth, st.perks[p.id])); }
  function buyPerk(id) {
    const p = PERKS.find(function (x) { return x.id === id; });
    const lv = st.perks[id];
    if (!p || lv >= p.max) return;
    const c = perkCost(p);
    if (st.stars < c) { toast("Bintang belum cukup"); return; }
    st.stars -= c;
    st.perks[id]++;
    toast(p.emoji + " " + p.name + " Lv." + st.perks[id]);
  }
  function buyShop(id) {
    const item = SHOP.find(function (x) { return x.id === id; });
    if (!item) return;
    if (item.locked) { toast("🔒 Segera hadir"); return; }
    if (st.dollars < item.cost) { toast("Dollar belum cukup — menangkan papan mingguan!"); return; }
    if (id === "vvip") {
      const rm = st.rooms.find(function (r) { return r.state === "ready"; }) || st.rooms.find(function (r) { return r.state === "empty"; });
      if (!rm) { toast("Tidak ada kamar kosong"); return; }
      rm.state = "ready";
      spawnTenant(rm, TMAP.vvip);
    }
    if (id === "fill") {
      let n = 0;
      st.rooms.forEach(function (rm) { if (!rm.t) { rm.state = "ready"; spawnTenant(rm, pickTenant()); n++; } });
      if (!n) { toast("Semua kamar sudah terisi"); return; }
    }
    st.dollars -= item.cost;
    if (id === "boost") st.boostLeft = 900;
    if (id === "magnet") st.magnetLeft = 900;
    if (id === "mood") st.rooms.forEach(function (rm) { if (rm.t) rm.t.mood = 100; });
    if (id === "star1") st.stars += 1;
    if (id === "star5") st.stars += 5;
    toast(item.emoji + " " + item.name + " aktif!");
  }
  function frBuy(i) {
    const f = st.fr[i];
    if (f.owned) return;
    if (st.money < CITIES[i].cost) { toast("Uang belum cukup"); return; }
    st.money -= CITIES[i].cost;
    f.owned = true; f.tier = 1;
    toast("🏙️ Cabang " + CITIES[i].name + " dibuka!");
  }
  function frTierCost(i) { return Math.round(CITIES[i].cost * 0.6 * st.fr[i].tier); }
  function frTier(i) {
    const f = st.fr[i];
    if (!f.owned || f.tier >= 5) return;
    const c = frTierCost(i);
    if (st.money < c) { toast("Uang belum cukup"); return; }
    st.money -= c;
    f.tier++;
    toast("🏙️ " + CITIES[i].name + " tier " + f.tier + "!");
  }
  function frMgrCost(i) { return Math.round(CITIES[i].cost * 0.8); }
  function frMgr(i) {
    const f = st.fr[i];
    if (!f.owned || f.mgr) return;
    const c = frMgrCost(i);
    if (st.money < c) { toast("Uang belum cukup"); return; }
    st.money -= c;
    f.mgr = true;
    toast("🤵 Manajer " + CITIES[i].name + " dipekerjakan (+40% & offline)");
  }
  function prestigeGain() { return Math.floor(Math.sqrt(st.cycleIncome / 5e6) * (1 + 0.12 * st.talents.bintang)); }
  function doPrestige() {
    if (st.cycleIncome < PRESTIGE_REQ) { toast("Butuh pendapatan siklus Rp 400 jt"); return; }
    const g = prestigeGain();
    st.stars += g;
    st.prestige++;
    st.stats.prestiges++;
    qCount("prestiges", 1);
    freshCycle(st);
    st.rooms[1].state = "ready";
    st.rooms[2].state = "ready";
    spawnTenant(st.rooms[0], TMAP.mhs);
    toast("🔄 Renovasi Total! +" + g + " ⭐ permanen");
    save();
  }
  function tarif(d) { st.baseRent = Math.max(100e3, Math.min(2e6, st.baseRent + d)); }
  function startGame() {
    if (st.setupDone) return;
    st.kosName = setupName;
    st.owner = playerName;
    freshCycle(st);
    st.baseRent = setupRent;
    st.rooms[1].state = "ready";
    st.rooms[2].state = "ready";
    spawnTenant(st.rooms[0], TMAP.mhs);
    st.setupDone = true;
    toast("🔑 " + st.kosName + " resmi dibuka!");
    save();
  }

  /* ---- campaign: level, target, hasil ---- */
  function makeLevelState(lv) {
    const s = defaultState();
    s.setupDone = true;
    s.kosName = "Kos Maju Jaya";
    s.owner = playerName;
    s.money = lv.startMoney;
    s.rooms = [];
    for (let i = 0; i < 6; i++) s.rooms.push(newRoom());
    s.rooms[1].state = "ready";
    s.rooms[2].state = "ready";
    s.rooms[0].state = "occupied";
    s.rooms[0].t = { type: "mhs", mood: 100, stay: 205 };
    s.stats.tenants = 1;
    return s;
  }
  function startLevel(n) {
    if (!campaign) return;
    levelNum = Math.max(1, Math.min(campaign.unlocked, Math.floor(Number(n) || 1)));
    campaign.current = levelNum;
    level = getLevelDef(levelNum);
    levelMods = level.modifiers || { incomeMul: 1, costMul: 1, eventBias: 1 };
    levelAi = level.ai || { skill: 0, aggression: 0 };
    st = makeLevelState(level);
    run = { levelNum: levelNum, elapsed: 0, done: false, won: false, reason: "" };
    armRenov = false; modal = null; welcome = null;
    helpOpen = false;
    if (ui && ui.hide) { ui.hide("result"); ui.hide("help"); }
    checkPeriods();
    save();
    updateHudChips(true);
    toast("Level " + levelNum + ": " + level.name + " - target " + fmt(level.targetMoney));
    if (level.note) toast(level.note);
  }
  function bootCampaign() {
    campaign = loadCampaign();
    const saved = campaign.run;
    levelNum = campaign.current;
    if (saved && saved.st && saved.levelNum === levelNum) {
      level = getLevelDef(levelNum);
      levelMods = level.modifiers || { incomeMul: 1, costMul: 1, eventBias: 1 };
      levelAi = level.ai || { skill: 0, aggression: 0 };
      st = saved.st;
      run = { levelNum: levelNum, elapsed: saved.elapsed || 0, done: !!saved.done, won: !!saved.won, reason: saved.reason || "" };
      checkPeriods();
      updateHudChips(true);
      if (run.done) showResult();
      toast("Lanjut level " + levelNum + ": " + level.name);
    } else {
      startLevel(levelNum);
    }
  }
  function finishRun(won, reason) {
    if (!run || run.done) return;
    run.done = true;
    run.won = won;
    run.reason = reason;
    modal = null;
    if (won) {
      campaign.cleared[levelNum] = { time: Math.ceil(run.elapsed), income: Math.floor(st.stats.income) };
      campaign.unlocked = Math.min(9999, Math.max(campaign.unlocked, levelNum + 1));
      if (levelNum > CAMPAIGN_TOTAL) campaign.endlessBest = Math.max(campaign.endlessBest, levelNum);
    }
    save();
    showResult();
  }
  function showResult() {
    if (!run || !level || !ui || typeof ui.overlay !== "function") return;
    const ov = ui.overlay("result");
    if (!ov) return;
    helpOpen = false;
    if (ui.hide) ui.hide("help");
    const won = run.won;
    const h3 = ov.querySelector("h3");
    if (h3) h3.textContent = won
      ? (levelNum <= CAMPAIGN_TOTAL ? "Level " + levelNum + " Clear!" : "Endless " + (levelNum - CAMPAIGN_TOTAL) + " Clear!")
      : "Waktu Habis";
    const vals = {
      income: fmt(st.stats.income),
      target: fmt(level.targetMoney),
      time: fmtClock(run.elapsed) + " / " + fmtClock(level.timeLimitSec),
      cash: fmt(st.money),
    };
    ["income", "target", "time", "cash"].forEach(function (k) {
      const el = ov.querySelector('[data-result="' + k + '"]');
      if (el) el.textContent = vals[k];
    });
    const note = ov.querySelector(".gui-note");
    if (note) note.textContent = "Level " + levelNum + " - " + level.name + " - " + (won ? "Target tercapai!" : level.note);
    const next = ov.querySelector("[data-campaign-next]");
    if (next) {
      next.hidden = !won;
      next.textContent = levelNum >= CAMPAIGN_TOTAL ? "Masuk Endless" : "Lanjut Level " + (levelNum + 1);
    }
    const retry = ov.querySelector("[data-campaign-retry]");
    if (retry) retry.textContent = won ? "Ulangi" : "Coba Lagi";
    ui.show("result");
  }
  function nextLevel() {
    if (run && run.done && run.won) startLevel(levelNum + 1);
  }
  function retryLevel() {
    if (run) startLevel(levelNum);
  }
  function updateHudChips(force) {
    if (!campaignMode || !level || !st || typeof ui.setChip !== "function") return;
    const timeLeft = Math.max(0, level.timeLimitSec - (run ? run.elapsed : 0));
    const vals = {
      level: levelNum <= CAMPAIGN_TOTAL ? levelNum + "/" + CAMPAIGN_TOTAL : "E" + (levelNum - CAMPAIGN_TOTAL),
      target: fmt(st.stats.income) + " / " + fmt(level.targetMoney),
      time: fmtClock(timeLeft),
      best: "Lv " + campaign.unlocked,
    };
    Object.keys(vals).forEach(function (k) {
      if (force || hudCache[k] !== vals[k]) { ui.setChip(k, vals[k]); hudCache[k] = vals[k]; }
    });
  }

  /* ---- quest, trofi, papan mingguan ---- */
  function dayKey(now) { const d = new Date(now); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function monthKey(now) { const d = new Date(now); return d.getFullYear() + "-" + (d.getMonth() + 1); }
  function weekInfo(now) {
    const d = new Date(now);
    const back = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - back);
    d.setHours(0, 0, 0, 0);
    return { key: d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(), start: d.getTime() };
  }
  function newLb(key, prevIncome, start) {
    const names = ["Juragan Asep","Bos Ratna","Juragan Dimas","Ibu Kos Sari","Bang Jago","Juragan Maya","Pak Haji Kos","Neng Geulis","Tuan Besar"];
    const base = prevIncome > 0 ? prevIncome / 604800 : 35;
    const factors = [1.5, 1.2, 1.0, 0.85, 0.7, 0.55, 0.42, 0.3, 0.18];
    const rival = 0.8 + 0.6 * (levelAi.skill || 0);
    const bots = names.map(function (n, i) {
      return { name: n, rate: base * factors[i] * rival * (0.8 + Math.random() * 0.4) };
    });
    return { week: key, start: start, income: 0, bots: bots };
  }
  function checkPeriods() {
    const now = Date.now();
    const wi = weekInfo(now);
    const keys = { daily: dayKey(now), weekly: wi.key, monthly: monthKey(now) };
    if (!st.q) st.q = {};
    ["daily","weekly","monthly"].forEach(function (p) {
      if (!st.q[p] || st.q[p].key !== keys[p]) st.q[p] = { key: keys[p], c: {}, claimed: {} };
    });
    if (!st.lb) st.lb = newLb(wi.key, 0, wi.start);
    if (st.lb.week !== wi.key) {
      const prev = st.lb;
      const scores = prev.bots.map(function (b) { return b.rate * 604800; });
      const rank = 1 + scores.filter(function (s) { return s > prev.income; }).length;
      const reward = [20, 10, 5][rank - 1] || 0;
      if (reward > 0) { st.dollars += reward; toast("🏆 Peringkat " + rank + " minggu lalu: +" + reward + " 💵"); }
      else toast("🏆 Minggu lalu peringkat " + rank + " — kejar lagi minggu ini!");
      st.lb = newLb(wi.key, prev.income, wi.start);
    }
  }
  function qCount(key, n) {
    if (!st.q) return;
    ["daily","weekly","monthly"].forEach(function (p) {
      const q = st.q[p];
      if (q) q.c[key] = (q.c[key] || 0) + n;
    });
  }
  function claimQuest(p, id) {
    const def = QUESTS[p].find(function (q) { return q.id === id; });
    const q = st.q ? st.q[p] : null;
    if (!def || !q || q.claimed[id]) return;
    if ((q.c[def.key] || 0) < def.target) return;
    q.claimed[id] = true;
    addMoney(def.reward);
    toast("🎯 Quest selesai! +" + fmt(def.reward));
  }
  function checkTrophies() {
    TROPHIES.forEach(function (t) {
      if (!st.claimed[t.id] && !trophyNotify[t.id] && t.cond(st)) {
        trophyNotify[t.id] = true;
        toast("🏅 Trofi baru: " + t.name + " — klaim di Prestasi!");
      }
    });
  }
  function claimTrophy(id) {
    const t = TROPHIES.find(function (x) { return x.id === id; });
    if (!t || st.claimed[id] || !t.cond(st)) return;
    st.claimed[id] = true;
    st.stars += t.stars;
    addMoney(t.stars * 2e6);
    toast("🏅 " + t.name + ": +" + t.stars + " ⭐");
  }
  function resetIn(p) {
    const now = new Date();
    let t;
    if (p === "daily") { t = new Date(now); t.setHours(24, 0, 0, 0); }
    else if (p === "weekly") {
      t = new Date(now);
      t.setDate(now.getDate() + (((8 - now.getDay()) % 7) || 7));
      t.setHours(0, 0, 0, 0);
    } else { t = new Date(now.getFullYear(), now.getMonth() + 1, 1); }
    return fmtTime((t.getTime() - now.getTime()) / 1000);
  }

  /* ---- offline ---- */
  function grantOffline(dt, show) {
    const b = st.boostLeft;
    st.boostLeft = 0;
    const base = kosRate(st);
    let roy = 0;
    st.fr.forEach(function (f, i) {
      if (f.owned && f.mgr) roy += base * CITIES[i].pct * (1 + 0.2 * (f.tier - 1)) * 1.4;
    });
    st.boostLeft = b;
    const cctv = 0.1 + 0.2 * st.perks.cctv;
    const total = (base * cctv + roy) * dt;
    if (total > 0) {
      addMoney(total);
      if (show) welcome = { dt: dt, total: total };
      else toast("☁️ Pendapatan offline +" + fmt(total));
    }
  }

  /* ---- simulasi ---- */
  let saveTimer = 0;
  function tick(dt) {
    st.dayTime = (st.dayTime + dt) % 180;
    st.stats.play += dt;
    qCount("play", dt);
    if (st.boostLeft > 0) st.boostLeft = Math.max(0, st.boostLeft - dt);
    if (st.magnetLeft > 0) st.magnetLeft = Math.max(0, st.magnetLeft - dt);
    if (armRenov && Date.now() > armUntil) armRenov = false;

    const attract = Math.max(0.2, Math.min(3, Math.pow(450e3 / st.baseRent, 0.8)));
    let vlogN = 0;
    st.rooms.forEach(function (r) { if (r.t && r.t.type === "vlog") vlogN++; });
    const arriveP = 0.05 * attract * (1 + 0.2 * st.perks.marketing) * (1 + 0.15 * st.talents.koneksi)
      * (st.magnetLeft > 0 ? 3 : 1) * (1 + Math.min(0.4, 0.08 * vlogN)) * (0.7 + 0.15 * st.rating)
      * (levelMods.eventBias || 1) * (1.15 - 0.3 * (levelAi.skill || 0));

    let readyCount = 0;
    st.rooms.forEach(function (rm) {
      if (rm.t) {
        const t = TMAP[rm.t.type];
        const rent = roomRent(st, rm);
        const cap = rent * CAP;
        if (rm.pile < cap) rm.pile = Math.min(cap, rm.pile + (rent / MONTH) * dt);
        const full = rm.pile >= cap - 1;
        const decay = (full ? 0.9 : 0.10) / (0.7 + 0.12 * t.betah) * (0.85 + 0.5 * (levelAi.aggression || 0));
        rm.t.mood = Math.max(0, Math.min(100, rm.t.mood - decay * dt + (rm.pile < rent ? 0.06 * dt : 0)));
        rm.t.stay -= dt;
        if (rm.t.mood <= 0 || rm.t.stay <= 0) {
          const angry = rm.t.mood <= 0;
          if (angry) toast("😠 " + t.name + " pindah (mood habis)");
          rm.t = null;
          rm.state = angry || Math.random() < 0.5 ? "empty" : "ready";
        }
      } else if (rm.state === "ready") {
        readyCount++;
        if (Math.random() < arriveP * dt) spawnTenant(rm, pickTenant());
      }
    });
    if (readyCount > 0 && Math.random() < 0.0015 * dt * (levelMods.eventBias || 1)) {
      const ready = st.rooms.filter(function (r) { return r.state === "ready"; });
      if (ready.length > 0) spawnTenant(ready[Math.floor(Math.random() * ready.length)], TMAP.vvip);
    }

    if (st.perks.manajer > 0) {
      st.mgrTimer += dt;
      const iv = [0, 8, 4, 2, 1, 0.5][st.perks.manajer];
      if (st.mgrTimer >= iv) { st.mgrTimer = 0; collectAll(true); }
    }

    const roy = royaltyRate(st) * dt;
    if (roy > 0) addMoney(roy);

    const target = ratingTarget(st);
    st.rating += (target - st.rating) * Math.min(1, dt / 8);

    checkPeriods();
    checkTrophies();

    if (campaignMode && run && !run.done) {
      run.elapsed += dt;
      if (st.stats.income >= level.targetMoney) finishRun(true, "target");
      else if (run.elapsed >= level.timeLimitSec) finishRun(false, "time");
    }

    saveTimer += dt;
    if (saveTimer >= 5) { saveTimer = 0; save(); }
  }

  /* ============================== RENDER ============================== */
  const PANEL = { x: 622, y: 56, w: 330, h: 576, top: 166, bottom: 600 };
  let regions = [];
  let tab = "bangun";
  const sub = { prestasi: "trofi", quest: "daily" };
  const scroll = {};
  let scrollMax = 0;

  function reg(x, y, w, h, fn) { if (interactive) regions.push({ x: x, y: y, w: w, h: h, fn: fn }); }
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function box(x, y, w, h, fill, r, stroke) {
    rr(x, y, w, h, r === undefined ? 10 : r);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }
  function txt(s, x, y, size, color, align, weight) {
    ctx.font = (weight || 600) + " " + (size || 13) + "px system-ui, sans-serif";
    ctx.fillStyle = color || "#e2e8f0";
    ctx.textAlign = align || "left";
    ctx.textBaseline = "middle";
    ctx.fillText(s, x, y);
  }
  function btn(x, y, w, h, label, fn, opt) {
    opt = opt || {};
    const dis = opt.disabled;
    box(x, y, w, h, dis ? "#334155" : (opt.bg || "#f59e0b"), 8);
    txt(label, x + w / 2, y + h / 2 + 1, opt.size || 13, dis ? "#94a3b8" : (opt.fg || "#1f2937"), "center", 700);
    if (!dis && fn) reg(x, y, w, h, fn);
  }
  function bar(x, y, w, h, p, color) {
    box(x, y, w, h, "#1e293b", h / 2);
    if (p > 0) box(x, y, Math.max(h, w * Math.min(1, p)), h, color, h / 2);
  }
  function sy(y) { return y - (scroll[tab] || 0); }
  function vis(y, h) { const yy = sy(y); return yy + h > PANEL.top && yy < PANEL.bottom; }
  function ptxt(s, x, y, size, color, align, weight) { if (vis(y, 14)) txt(s, x, sy(y), size, color, align, weight); }
  function pbox(x, y, w, h, fill, r, stroke) { if (vis(y, h)) box(x, sy(y), w, h, fill, r, stroke); }
  function pbar(x, y, w, h, p, color) { if (vis(y, h)) bar(x, sy(y), w, h, p, color); }
  function pbtn(x, y, w, h, label, fn, opt) { if (vis(y, h)) btn(x, sy(y), w, h, label, fn, opt); }
  function preg(x, y, w, h, fn) { if (vis(y, h)) reg(x, sy(y), w, h, fn); }
  function lerpC(a, b, t) {
    const c = a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); });
    return "rgb(" + c.join(",") + ")";
  }

  function drawSky() {
    const phase = (st ? st.dayTime : 30) / 180;
    const d = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
    const night = 1 - d;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, lerpC([125, 211, 252], [15, 23, 42], night));
    g.addColorStop(1, lerpC([224, 242, 254], [30, 41, 59], night));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (night > 0.4) {
      ctx.globalAlpha = (night - 0.4) / 0.6;
      for (let i = 0; i < 24; i++) {
        const sx = (i * 137 + 40) % 600 + 8;
        const sy2 = (i * 89 + 20) % 220 + 56;
        box(sx, sy2, 2, 2, "#e2e8f0", 1);
      }
      ctx.globalAlpha = 1;
    }
    const pass = phase < 0.5 ? phase * 2 : (phase - 0.5) * 2;
    txt(d > 0.5 ? "☀️" : "🌙", 40 + 540 * pass, 84, 22, "#fff", "center");
    box(0, 588, 618, 52, lerpC([74, 124, 89], [30, 41, 59], night), 0);
  }

  function drawRoom(rm, x, y) {
    const w = 88, h = 100;
    let bg = "#f8fafc";
    if (rm.state === "empty") bg = "#e2e8f0";
    else if (rm.state === "ready") bg = "#fef9c3";
    else {
      const t = TMAP[rm.t.type];
      bg = t.vip ? "#fdf4ff" : t.minRating ? "#eef2ff" : t.premium ? "#ecfdf5" : "#f0f9ff";
    }
    box(x, y, w, h, bg, 8, "#94a3b8");
    box(x + 4, y + 4, 34, 16, "#0f172a", 5);
    txt("Lv." + rm.lv, x + 21, y + 12, 10, "#fbbf24", "center", 700);
    if (rm.state === "empty") {
      txt("🔨", x + w / 2, y + 40, 24, "#000", "center");
      txt("Renovasi", x + w / 2, y + 62, 10, "#475569", "center");
      txt(fmt(renovCost()), x + w / 2, y + 78, 10, "#b45309", "center", 700);
      reg(x, y, w, h, function () { renovate(rm); });
    } else if (rm.state === "ready") {
      txt("⏳", x + w / 2, y + 42, 22, "#000", "center");
      txt("Menunggu…", x + w / 2, y + 68, 10, "#92400e", "center");
      reg(x, y, w, h, function () { toast("⏳ Penghuni datang sendiri — turunkan tarif atau pakai 🧲 Magnet"); });
    } else {
      const t = TMAP[rm.t.type];
      const rent = roomRent(st, rm);
      const cap = rent * CAP;
      reg(x, y, w, h, function () {
        if (rm.pile >= rent * 0.35) collectRoom(rm);
        else modal = { room: rm };
      });
      txt(t.emoji, x + w / 2, y + 34, 26, "#000", "center");
      const nm = t.name.length > 11 ? t.name.slice(0, 10) + "…" : t.name;
      txt(nm, x + w / 2, y + 56, 9, "#334155", "center");
      if (rm.pile >= rent * 0.35) {
        const full = rm.pile >= cap - 1;
        const bounce = Math.sin(Date.now() / 180) * 2;
        txt(full ? "💰❗" : "💰", x + w / 2, y + 74 + bounce, 15, "#000", "center");
        bar(x + 6, y + h - 24, w - 12, 5, rm.pile / cap, full ? "#ef4444" : "#f59e0b");
      }
      bar(x + 6, y + h - 12, w - 12, 6, rm.t.mood / 100, rm.t.mood > 60 ? "#22c55e" : rm.t.mood > 30 ? "#f59e0b" : "#ef4444");
      const canUp = rm.lv < maxLv();
      box(x + w - 24, y + 4, 20, 16, canUp ? "#f59e0b" : "#94a3b8", 5);
      txt("▲", x + w - 14, y + 12, 10, "#1f2937", "center", 800);
      if (canUp) reg(x + w - 24, y + 4, 20, 16, function () { upgrade(rm); });
    }
  }

  function drawBuilding() {
    for (let n = st.floors + 1; n <= 4; n++) {
      const y = 588 - n * 120;
      ctx.globalAlpha = 0.55;
      box(20, y + 6, 568, 108, "rgba(148,163,184,0.15)", 8);
      ctx.globalAlpha = 1;
      const next = n === st.floors + 1;
      const label = next
        ? (st.expansion ? "🏗️ Bangun Lantai " + n + " · " + fmt(FLOOR_COST[n - 1]) : "🔒 Lantai " + n + " — butuh Paket Ekspansi")
        : "🔒 Lantai " + n;
      txt(label, 304, y + 60, 13, next && st.expansion ? "#fbbf24" : "#64748b", "center", 700);
      if (next) reg(20, y + 6, 568, 108, function () { buyFloor(); });
    }
    const topY = 588 - st.floors * 120;
    box(14, topY - 8, 580, st.floors * 120 + 8, "#cbd5e1", 6);
    box(10, topY - 28, 588, 22, "#b45309", 6);
    txt(st.kosName + " · " + CLASSES[st.cls].emoji, 304, topY - 17, 12, "#fff7ed", "center", 700);
    for (let f = 1; f <= st.floors; f++) {
      const fy = 588 - f * 120;
      for (let i = 0; i < 6; i++) {
        const idx = (f - 1) * 6 + i;
        if (idx < st.rooms.length) drawRoom(st.rooms[idx], 20 + i * 96, fy + 10);
      }
    }
  }

  function drawHud() {
    box(0, 0, W, 52, "rgba(15,23,42,0.92)", 0);
    txt("🏠 " + st.kosName + " · " + st.owner, 16, 14, 12, "#cbd5e1");
    txt("💰 " + fmt(st.money), 16, 36, 17, "#fbbf24", "left", 800);
    txt("+" + fmt(kosRate(st) + royaltyRate(st)) + "/dtk", 260, 36, 12, "#4ade80");
    txt("⭐ " + st.stars, 600, 14, 13, "#fde68a");
    txt("💵 " + st.dollars, 680, 14, 13, "#86efac");
    txt("★ " + st.rating.toFixed(1).replace(".", ","), 760, 14, 13, "#fcd34d");
    if (online) txt("🟢 room", 850, 14, 11, "#4ade80");
    txt(CLASSES[st.cls].emoji + " " + CLASSES[st.cls].name, 600, 36, 12, "#e2e8f0");
    let occ = 0;
    st.rooms.forEach(function (r) { if (r.t) occ++; });
    txt("🛏️ " + occ + "/" + st.rooms.length, 800, 36, 12, "#e2e8f0");
    if (campaignMode && level && run) {
      const p = Math.max(0, Math.min(1, st.stats.income / level.targetMoney));
      box(0, 49, 618, 3, "#1e293b", 0);
      if (p > 0) box(0, 49, 618 * p, 3, p >= 1 ? "#22c55e" : "#fbbf24", 0);
    }
  }

  function drawBottom() {
    box(0, 592, 618, 48, "rgba(15,23,42,0.85)", 0);
    let total = 0;
    st.rooms.forEach(function (rm) { total += rm.pile; });
    btn(16, 598, 240, 36, "💰 Tagih Semua · " + fmt(total), function () { collectAll(); }, { bg: "#22c55e", fg: "#052e16" });
    btn(272, 598, 36, 36, "−", function () { tarif(-50e3); }, { bg: "#334155", fg: "#e2e8f0", size: 16 });
    txt("💸 " + fmt(st.baseRent) + "/bln", 376, 616, 13, "#e2e8f0", "center");
    btn(444, 598, 36, 36, "+", function () { tarif(50e3); }, { bg: "#334155", fg: "#e2e8f0", size: 16 });
    if (st.boostLeft > 0) txt("⚡×3 " + fmtTime(st.boostLeft), 496, 608, 11, "#fbbf24");
    if (st.magnetLeft > 0) txt("🧲 " + fmtTime(st.magnetLeft), 496, 626, 11, "#93c5fd");
  }

  /* ---- panel kanan ---- */
  function renderBangun() {
    let y = PANEL.top + 6;
    ptxt("🏗️ Bangun & Kelas", PANEL.x + 16, y + 8, 14, "#fbbf24", "left", 800);
    y += 28;
    pbox(PANEL.x + 12, y, PANEL.w - 24, 56, "#1e293b", 8);
    ptxt("📦 Paket Ekspansi", PANEL.x + 22, y + 14, 12, "#e2e8f0", "left", 700);
    ptxt(st.expansion ? "Aktif — lantai & premium terbuka" : "Lantai 2–4, fasilitas & penghuni premium", PANEL.x + 22, y + 36, 9, "#94a3b8");
    if (!st.expansion) pbtn(PANEL.x + 216, y + 12, 92, 30, "500 jt / 25⭐", function () { buyExpansion(); }, { bg: "#a855f7", fg: "#fff", size: 9 });
    else ptxt("✅", PANEL.x + 262, y + 28, 16, "#4ade80", "center");
    y += 64;
    for (let n = 2; n <= 4; n++) {
      pbox(PANEL.x + 12, y, PANEL.w - 24, 44, "#1e293b", 8);
      const built = st.floors >= n;
      ptxt("Lantai " + n + " (+6 kamar)", PANEL.x + 22, y + 22, 12, built ? "#4ade80" : "#e2e8f0", "left", 700);
      if (built) ptxt("✅ terbangun", PANEL.x + 258, y + 22, 10, "#4ade80", "center");
      else if (n === st.floors + 1) pbtn(PANEL.x + 208, y + 7, 100, 30, fmt(FLOOR_COST[n - 1]), function () { buyFloor(); }, { disabled: !st.expansion || st.money < FLOOR_COST[n - 1], size: 10 });
      else ptxt("🔒", PANEL.x + 258, y + 22, 12, "#64748b", "center");
      y += 50;
    }
    const next = CLASSES[st.cls + 1];
    pbox(PANEL.x + 12, y, PANEL.w - 24, 112, "#1e293b", 8);
    ptxt("Kelas: " + CLASSES[st.cls].emoji + " " + CLASSES[st.cls].name + " (×" + CLASSES[st.cls].mult.toFixed(2) + ")", PANEL.x + 22, y + 16, 12, "#e2e8f0", "left", 700);
    if (next) {
      ptxt("Naik ke " + next.name + " (×" + next.mult.toFixed(2) + ", maks Lv." + next.maxLv + ")", PANEL.x + 22, y + 38, 10, "#94a3b8");
      ptxt("Syarat: " + fmt(next.cost) + " · ★" + next.rating.toFixed(1) + " · " + next.rooms + " kamar", PANEL.x + 22, y + 56, 10, "#94a3b8");
      const ok = st.money >= next.cost && st.rating >= next.rating && st.rooms.length >= next.rooms;
      pbtn(PANEL.x + 22, y + 72, 286, 30, "⬆️ Naik Kelas", function () { classUp(); }, { disabled: !ok, bg: "#22c55e", fg: "#052e16" });
    } else ptxt("Kelas maksimum 🎉", PANEL.x + 22, y + 44, 12, "#4ade80", "left", 700);
    y += 120;
    ptxt("Ringkasan gedung", PANEL.x + 22, y + 8, 12, "#fbbf24", "left", 700);
    let occ = 0, moodSum = 0;
    st.rooms.forEach(function (r) { if (r.t) { occ++; moodSum += r.t.mood; } });
    ptxt("Terisi " + occ + "/" + st.rooms.length + " · Mood rata-rata " + (occ ? Math.round(moodSum / occ) : 0) + "%", PANEL.x + 22, y + 28, 10, "#94a3b8");
    ptxt("Bonus fasilitas +" + (4 * facLevels(st)) + "% · Prestise ×" + (1 + 0.1 * Math.sqrt(st.prestige)).toFixed(2), PANEL.x + 22, y + 46, 10, "#94a3b8");
    y += 64;
    scrollMax = Math.max(0, y - PANEL.bottom);
  }

  function renderFasilitas() {
    let y = PANEL.top + 6;
    ptxt("✨ Fasilitas · +4% sewa/tingkat", PANEL.x + 16, y + 8, 13, "#fbbf24", "left", 800);
    y += 26;
    FACILITIES.forEach(function (f, i) {
      pbox(PANEL.x + 12, y, PANEL.w - 24, 46, "#1e293b", 8);
      ptxt(f.emoji + " " + f.name, PANEL.x + 22, y + 13, 11, "#e2e8f0", "left", 700);
      for (let l = 0; l < 5; l++) pbox(PANEL.x + 22 + l * 14, y + 26, 10, 8, l < st.fac[i] ? "#f59e0b" : "#334155", 2);
      const locked = f.premium && !st.expansion;
      if (st.fac[i] >= 5) ptxt("MAX", PANEL.x + 262, y + 23, 12, "#4ade80", "center", 800);
      else if (locked) ptxt("🔒 Ekspansi", PANEL.x + 262, y + 23, 9, "#94a3b8", "center");
      else pbtn(PANEL.x + 214, y + 8, 96, 30, fmt(facCost(i)), function () { buyFac(i); }, { disabled: st.money < facCost(i), size: 10 });
      y += 52;
    });
    ptxt("Total bonus: +" + (4 * facLevels(st)) + "% sewa semua kamar", PANEL.x + 22, y + 8, 10, "#94a3b8");
    y += 24;
    scrollMax = Math.max(0, y - PANEL.bottom);
  }

  function progText(def, v) {
    if (def.key === "income") return fmt(v) + " / " + fmt(def.target);
    if (def.key === "play") return Math.floor(v / 60) + " / " + (def.target / 60) + " mnt";
    return Math.floor(v) + " / " + def.target;
  }

  function renderQuest() {
    let y = PANEL.top + 6;
    const labels = { daily: "Harian", weekly: "Mingguan", monthly: "Bulanan" };
    ["daily","weekly","monthly"].forEach(function (p, i) {
      const x = PANEL.x + 12 + i * 102;
      pbox(x, y, 98, 26, sub.quest === p ? "#f59e0b" : "#1e293b", 7);
      ptxt(labels[p], x + 49, y + 14, 11, sub.quest === p ? "#1f2937" : "#e2e8f0", "center", 700);
      preg(x, y, 98, 26, function () { sub.quest = p; scroll[tab] = 0; });
    });
    y += 34;
    const p = sub.quest;
    const q = st.q ? st.q[p] : null;
    ptxt("Reset dalam " + resetIn(p), PANEL.x + 22, y + 6, 10, "#94a3b8");
    y += 18;
    QUESTS[p].forEach(function (def) {
      pbox(PANEL.x + 12, y, PANEL.w - 24, 70, "#1e293b", 8);
      ptxt(def.desc, PANEL.x + 22, y + 14, 11, "#e2e8f0", "left", 700);
      const v = q ? (q.c[def.key] || 0) : 0;
      pbar(PANEL.x + 22, y + 26, 180, 8, v / def.target, "#22c55e");
      ptxt(progText(def, v), PANEL.x + 22, y + 50, 9, "#94a3b8");
      const done = v >= def.target;
      const claimed = q && q.claimed[def.id];
      if (claimed) ptxt("✅ selesai", PANEL.x + 258, y + 44, 10, "#4ade80", "center", 700);
      else pbtn(PANEL.x + 212, y + 32, 98, 28, done ? "Klaim " + fmt(def.reward) : fmt(def.reward), function () { claimQuest(p, def.id); }, { disabled: !done, bg: "#22c55e", fg: "#052e16", size: 9 });
      y += 78;
    });
    scrollMax = Math.max(0, y - PANEL.bottom);
  }

  function renderPrestasi() {
    let y = PANEL.top + 6;
    const labels = { trofi: "🏅 Trofi", bakat: "⭐ Bakat", perk: "🔧 Perk" };
    ["trofi","bakat","perk"].forEach(function (p, i) {
      const x = PANEL.x + 12 + i * 102;
      pbox(x, y, 98, 26, sub.prestasi === p ? "#f59e0b" : "#1e293b", 7);
      ptxt(labels[p], x + 49, y + 14, 11, sub.prestasi === p ? "#1f2937" : "#e2e8f0", "center", 700);
      preg(x, y, 98, 26, function () { sub.prestasi = p; scroll[tab] = 0; });
    });
    y += 34;
    if (sub.prestasi === "trofi") {
      ptxt("Total hadiah: 106 ⭐ seumur akun", PANEL.x + 22, y + 6, 10, "#94a3b8");
      y += 18;
      TROPHIES.forEach(function (t) {
        pbox(PANEL.x + 12, y, PANEL.w - 24, 48, "#1e293b", 8);
        ptxt(t.emoji + " " + t.name, PANEL.x + 22, y + 13, 11, "#e2e8f0", "left", 700);
        ptxt(t.desc, PANEL.x + 22, y + 33, 9, "#94a3b8");
        const claimed = st.claimed[t.id];
        const ok = t.cond(st);
        if (claimed) ptxt("✅", PANEL.x + 262, y + 24, 13, "#4ade80", "center");
        else pbtn(PANEL.x + 216, y + 9, 92, 28, (ok ? "Klaim " : "") + t.stars + " ⭐", function () { claimTrophy(t.id); }, { disabled: !ok, bg: "#22c55e", fg: "#052e16", size: 10 });
        y += 54;
      });
    } else if (sub.prestasi === "bakat") {
      ptxt("Permanen — tidak hilang saat Renovasi Total", PANEL.x + 22, y + 6, 10, "#94a3b8");
      y += 18;
      TALENTS.forEach(function (t) {
        pbox(PANEL.x + 12, y, PANEL.w - 24, 58, "#1e293b", 8);
        ptxt(t.emoji + " " + t.name, PANEL.x + 22, y + 14, 11, "#e2e8f0", "left", 700);
        ptxt(t.desc, PANEL.x + 22, y + 32, 9, "#94a3b8");
        for (let l = 0; l < 5; l++) pbox(PANEL.x + 22 + l * 14, y + 44, 10, 7, l < st.talents[t.id] ? "#fbbf24" : "#334155", 2);
        const lv = st.talents[t.id];
        if (lv >= 5) ptxt("MAX", PANEL.x + 262, y + 29, 12, "#4ade80", "center", 800);
        else pbtn(PANEL.x + 216, y + 15, 92, 28, t.costs[lv] + " ⭐", function () { buyTalent(t.id); }, { disabled: st.stars < t.costs[lv], size: 10 });
        y += 64;
      });
    } else {
      ptxt("Permanen — dibeli dengan ⭐", PANEL.x + 22, y + 6, 10, "#94a3b8");
      y += 18;
      PERKS.forEach(function (p) {
        pbox(PANEL.x + 12, y, PANEL.w - 24, 58, "#1e293b", 8);
        ptxt(p.emoji + " " + p.name + " · Lv." + st.perks[p.id] + (p.max < 99 ? "/" + p.max : ""), PANEL.x + 22, y + 14, 11, "#e2e8f0", "left", 700);
        ptxt(p.desc, PANEL.x + 22, y + 34, 9, "#94a3b8");
        const lv = st.perks[p.id];
        if (lv >= p.max) ptxt("MAX", PANEL.x + 262, y + 29, 12, "#4ade80", "center", 800);
        else pbtn(PANEL.x + 216, y + 15, 92, 28, perkCost(p) + " ⭐", function () { buyPerk(p.id); }, { disabled: st.stars < perkCost(p), size: 10 });
        y += 64;
      });
    }
    scrollMax = Math.max(0, y - PANEL.bottom);
  }

  function renderToko() {
    let y = PANEL.top + 6;
    ptxt("🛒 Toko · 💵 " + st.dollars + " Dollar", PANEL.x + 16, y + 8, 13, "#fbbf24", "left", 800);
    y += 24;
    ptxt("Dollar dari juara papan mingguan (20/10/5 💵)", PANEL.x + 22, y + 6, 9, "#94a3b8");
    y += 18;
    SHOP.forEach(function (item) {
      pbox(PANEL.x + 12, y, PANEL.w - 24, 44, "#1e293b", 8);
      ptxt(item.emoji + " " + item.name, PANEL.x + 22, y + 12, 11, "#e2e8f0", "left", 700);
      ptxt(item.desc, PANEL.x + 22, y + 31, 9, "#94a3b8");
      if (item.locked) ptxt("🔒", PANEL.x + 262, y + 22, 13, "#64748b", "center");
      else pbtn(PANEL.x + 222, y + 8, 86, 28, item.cost + " 💵", function () { buyShop(item.id); }, { disabled: st.dollars < item.cost, size: 10 });
      y += 50;
    });
    scrollMax = Math.max(0, y - PANEL.bottom);
  }

  function renderWaralaba() {
    let y = PANEL.top + 6;
    ptxt("🏙️ Waralaba · " + fmt(royaltyRate(st)) + "/dtk", PANEL.x + 16, y + 8, 13, "#fbbf24", "left", 800);
    y += 24;
    ptxt("Royalti otomatis, ikut tumbuh bersama kosmu", PANEL.x + 22, y + 6, 9, "#94a3b8");
    y += 18;
    CITIES.forEach(function (c, i) {
      const f = st.fr[i];
      pbox(PANEL.x + 12, y, PANEL.w - 24, 62, "#1e293b", 8);
      ptxt(c.name + " · royalti " + (c.pct * 100) + "%", PANEL.x + 22, y + 14, 12, f.owned ? "#4ade80" : "#e2e8f0", "left", 700);
      if (!f.owned) {
        ptxt("Belum dibuka", PANEL.x + 22, y + 38, 9, "#94a3b8");
        pbtn(PANEL.x + 208, y + 16, 100, 30, fmt(c.cost), function () { frBuy(i); }, { disabled: st.money < c.cost, size: 10 });
      } else {
        ptxt("Tier " + f.tier + "/5" + (f.mgr ? " · 🤵 +40%" : ""), PANEL.x + 22, y + 32, 9, "#94a3b8");
        if (f.tier < 5) pbtn(PANEL.x + 118, y + 32, 96, 24, "▲ " + fmt(frTierCost(i)), function () { frTier(i); }, { disabled: st.money < frTierCost(i), size: 8 });
        else ptxt("Tier MAX", PANEL.x + 166, y + 44, 9, "#4ade80", "center");
        if (!f.mgr) pbtn(PANEL.x + 220, y + 32, 88, 24, "🤵 " + fmt(frMgrCost(i)), function () { frMgr(i); }, { disabled: st.money < frMgrCost(i), size: 8 });
        else ptxt("offline ✅", PANEL.x + 264, y + 44, 9, "#4ade80", "center");
      }
      y += 68;
    });
    scrollMax = Math.max(0, y - PANEL.bottom);
  }

  function renderRenovasi() {
    let y = PANEL.top + 6;
    ptxt("🔄 Renovasi Total (Prestise)", PANEL.x + 16, y + 8, 13, "#fbbf24", "left", 800);
    y += 26;
    ptxt("Reset kos dari awal → dapat ⭐ permanen.", PANEL.x + 22, y + 6, 10, "#94a3b8");
    y += 22;
    ptxt("Pendapatan siklus: " + fmt(st.cycleIncome), PANEL.x + 22, y + 6, 12, "#e2e8f0", "left", 700);
    y += 18;
    pbar(PANEL.x + 22, y, 286, 10, st.cycleIncome / PRESTIGE_REQ, "#a855f7");
    y += 18;
    ptxt("Syarat minimal: " + fmt(PRESTIGE_REQ), PANEL.x + 22, y + 6, 10, "#94a3b8");
    y += 22;
    ptxt("Hadiah sekarang: +" + prestigeGain() + " ⭐", PANEL.x + 22, y + 6, 13, "#fbbf24", "left", 800);
    y += 20;
    ptxt("⭐ = √(pendapatan ÷ 5 jt) × (1 + 0,12 × Bakat Bintang)", PANEL.x + 22, y + 6, 9, "#94a3b8");
    y += 18;
    ptxt("Pengali prestise: ×" + (1 + 0.1 * Math.sqrt(st.prestige)).toFixed(2) + " (renovasi ke-" + st.prestige + ")", PANEL.x + 22, y + 6, 10, "#94a3b8");
    y += 24;
    ptxt("Tetap: ⭐ · bakat · perk · trofi · cabang · 💵", PANEL.x + 22, y + 6, 10, "#4ade80");
    y += 18;
    ptxt("Reset: kamar · uang · kelas · fasilitas · lantai", PANEL.x + 22, y + 6, 10, "#f87171");
    y += 26;
    ptxt("Tips: renovasi saat pertumbuhan melambat,", PANEL.x + 22, y + 6, 9, "#94a3b8");
    y += 14;
    ptxt("bukan saat masih bisa naik cepat.", PANEL.x + 22, y + 6, 9, "#94a3b8");
    y += 22;
    const ok = st.cycleIncome >= PRESTIGE_REQ;
    const label = armRenov ? "⚠️ Yakin? Ketuk lagi untuk RESET" : "🔄 Renovasi Total (+" + prestigeGain() + " ⭐)";
    pbtn(PANEL.x + 16, y, 298, 44, label, function () {
      if (!armRenov) { armRenov = true; armUntil = Date.now() + 4000; }
      else { armRenov = false; doPrestige(); }
    }, { disabled: !ok, bg: armRenov ? "#ef4444" : "#a855f7", fg: "#fff", size: 13 });
    y += 54;
    scrollMax = Math.max(0, y - PANEL.bottom);
  }

  function renderPeringkat() {
    let y = PANEL.top + 6;
    ptxt("🏆 Papan Mingguan", PANEL.x + 16, y + 8, 13, "#fbbf24", "left", 800);
    y += 24;
    ptxt("Reset " + resetIn("weekly") + " · Juara 1/2/3: 20/10/5 💵", PANEL.x + 22, y + 6, 9, "#94a3b8");
    y += 20;
    if (st.lb) {
      const elapsed = Math.max(0, (Date.now() - st.lb.start) / 1000);
      const rows = st.lb.bots.map(function (b) { return { name: b.name, score: b.rate * elapsed, me: false }; });
      rows.push({ name: st.owner + " (kamu)", score: st.lb.income, me: true });
      rows.sort(function (a, b) { return b.score - a.score; });
      rows.forEach(function (r, i) {
        pbox(PANEL.x + 12, y, PANEL.w - 24, 34, r.me ? "#78350f" : "#1e293b", 7);
        ptxt((i + 1) + ". " + r.name, PANEL.x + 22, y + 17, 11, r.me ? "#fbbf24" : "#e2e8f0", "left", r.me ? 800 : 600);
        ptxt(fmt(r.score), PANEL.x + 296, y + 17, 10, "#94a3b8", "right");
        y += 38;
      });
    }
    ptxt("Skor = pendapatan minggu ini. Main aktif untuk naik!", PANEL.x + 22, y + 8, 9, "#94a3b8");
    y += 22;
    scrollMax = Math.max(0, y - PANEL.bottom);
  }

  function renderBantuan() {
    let y = PANEL.top + 6;
    HELP_LINES.forEach(function (line) {
      if (line) ptxt(line, PANEL.x + 18, y + 7, 10, "#cbd5e1");
      y += 18;
    });
    scrollMax = Math.max(0, y - PANEL.bottom);
  }

  function drawPanel() {
    box(PANEL.x, PANEL.y, PANEL.w, PANEL.h, "rgba(15,23,42,0.9)", 12);
    if (!interactive) {
      txt("🔭 Mode tonton", PANEL.x + 165, PANEL.top + 40, 16, "#fbbf24", "center", 800);
      txt("Kamu menonton kos milik host.", PANEL.x + 165, PANEL.top + 76, 12, "#e2e8f0", "center");
      txt("Progres & interaksi ada di host.", PANEL.x + 165, PANEL.top + 98, 11, "#94a3b8", "center");
      txt("Buat room sendiri untuk bermain.", PANEL.x + 165, PANEL.top + 120, 11, "#94a3b8", "center");
      return;
    }
    const tabs = [["bangun","🏗️"],["fasilitas","✨"],["quest","🎯"],["prestasi","🏅"],["toko","🛒"],["waralaba","🏙️"],["renovasi","🔄"],["peringkat","🏆"],["bantuan","❓"]];
    tabs.forEach(function (t2, i) {
      const c = i % 3, r = Math.floor(i / 3);
      const x = 628 + c * 106, y = 62 + r * 32;
      box(x, y, 100, 28, tab === t2[0] ? "#f59e0b" : "#1e293b", 7);
      txt(t2[1], x + 50, y + 15, 14, tab === t2[0] ? "#1f2937" : "#e2e8f0", "center");
      reg(x, y, 100, 28, function () { tab = t2[0]; });
    });
    scroll[tab] = Math.max(0, Math.min(scroll[tab] || 0, scrollMax));
    ctx.save();
    rr(PANEL.x + 4, PANEL.top, PANEL.w - 8, PANEL.bottom - PANEL.top, 8);
    ctx.clip();
    if (tab === "bangun") renderBangun();
    else if (tab === "fasilitas") renderFasilitas();
    else if (tab === "quest") renderQuest();
    else if (tab === "prestasi") renderPrestasi();
    else if (tab === "toko") renderToko();
    else if (tab === "waralaba") renderWaralaba();
    else if (tab === "renovasi") renderRenovasi();
    else if (tab === "peringkat") renderPeringkat();
    else renderBantuan();
    ctx.restore();
    btn(898, 604, 22, 22, "▲", function () { scroll[tab] = Math.max(0, (scroll[tab] || 0) - 140); }, { bg: "#1e293b", fg: "#e2e8f0", size: 10 });
    btn(924, 604, 22, 22, "▼", function () { scroll[tab] = Math.min(scrollMax, (scroll[tab] || 0) + 140); }, { bg: "#1e293b", fg: "#e2e8f0", size: 10 });
  }

  function drawToasts() {
    const now = Date.now();
    toasts = toasts.filter(function (t) { return t.until > now; });
    toasts.forEach(function (t, i) {
      ctx.globalAlpha = Math.min(1, (t.until - now) / 500);
      const w = Math.min(560, 24 + t.msg.length * 7.2);
      box(310 - w / 2, 60 + i * 30, w, 26, "rgba(15,23,42,0.9)", 13);
      txt(t.msg, 310, 73 + i * 30, 11, "#fde68a", "center");
      ctx.globalAlpha = 1;
    });
  }

  function drawModal() {
    const rm = modal.room;
    regions = [];
    ctx.fillStyle = "rgba(2,6,23,0.6)";
    ctx.fillRect(0, 0, W, H);
    reg(0, 0, W, H, function () { modal = null; });
    const x = 260, y = 150, w = 440, h = 330;
    box(x, y, w, h, "#0f172a", 14, "#334155");
    reg(x, y, w, h, function () {});
    const t = rm.t ? TMAP[rm.t.type] : null;
    txt(t ? t.emoji + " " + t.name : "Kamar kosong", x + 24, y + 34, 18, "#fbbf24", "left", 800);
    txt("Kamar Lv." + rm.lv + " · " + CLASSES[st.cls].name, x + 24, y + 58, 12, "#94a3b8");
    if (t) {
      txt("Bayaran ×" + t.pay + " · Betah " + "⭐".repeat(t.betah), x + 24, y + 88, 12, "#e2e8f0");
      txt("Mood " + Math.round(rm.t.mood) + "% · Sisa tinggal " + fmtTime(rm.t.stay), x + 24, y + 110, 12, "#e2e8f0");
      bar(x + 24, y + 124, w - 48, 8, rm.t.mood / 100, rm.t.mood > 60 ? "#22c55e" : rm.t.mood > 30 ? "#f59e0b" : "#ef4444");
      txt("Sewa " + fmt(roomRent(st, rm)) + "/bln", x + 24, y + 152, 13, "#4ade80", "left", 700);
      txt("Tumpukan " + fmt(rm.pile) + " / " + fmt(roomRent(st, rm) * CAP), x + 24, y + 176, 12, "#fbbf24");
      txt("Tagih sebelum penuh — kalau penuh penghuni bisa pindah!", x + 24, y + 200, 10, "#94a3b8");
    } else if (rm.state === "ready") {
      txt("Kamar siap — penghuni baru akan datang sendiri.", x + 24, y + 100, 12, "#e2e8f0");
    } else {
      txt("Renovasi kamar ini agar penghuni bisa masuk.", x + 24, y + 100, 12, "#e2e8f0");
    }
    if (rm.t || rm.pile >= 1) {
      btn(x + 24, y + h - 64, 180, 40, "💰 Tagih " + fmt(rm.pile), function () { collectRoom(rm); }, { disabled: rm.pile < 1, bg: "#22c55e", fg: "#052e16" });
    } else if (rm.state === "empty") {
      btn(x + 24, y + h - 64, 180, 40, "🔨 Renovasi " + fmt(renovCost()), function () { renovate(rm); modal = null; }, { disabled: st.money < renovCost(), bg: "#22c55e", fg: "#052e16", size: 12 });
    } else {
      btn(x + 24, y + h - 64, 180, 40, "⏳ Menunggu…", null, { disabled: true });
    }
    const canUp = rm.lv < maxLv();
    btn(x + 220, y + h - 64, 196, 40, canUp ? "▲ Upgrade " + fmt(upgCost(rm)) : "Level MAKS", function () { upgrade(rm); }, { disabled: !canUp || st.money < upgCost(rm), bg: "#f59e0b" });
    btn(x + w - 40, y + 12, 28, 28, "✖", function () { modal = null; }, { bg: "#334155", fg: "#e2e8f0" });
  }

  function drawSetup() {
    regions = [];
    ctx.fillStyle = "rgba(2,6,23,0.7)";
    ctx.fillRect(0, 0, W, H);
    const x = 230, y = 110, w = 500, h = 420;
    box(x, y, w, h, "#0f172a", 16, "#334155");
    txt("🏠 Buka Kos Pertamamu", 480, y + 40, 20, "#fbbf24", "center", 800);
    txt("Juragan: " + playerName, 480, y + 78, 13, "#e2e8f0", "center");
    txt("Nama kos:", x + 40, y + 118, 12, "#94a3b8");
    box(x + 40, y + 130, 360, 36, "#1e293b", 8);
    txt(setupName, x + 220, y + 148, 14, "#e2e8f0", "center");
    btn(x + 410, y + 130, 50, 36, "🎲", function () { setupName = KOS_NAMES[Math.floor(Math.random() * KOS_NAMES.length)]; }, { bg: "#334155", fg: "#e2e8f0" });
    txt("Tarif sewa awal:", x + 40, y + 192, 12, "#94a3b8");
    btn(x + 40, y + 204, 44, 36, "◀", function () { setupRent = Math.max(100e3, setupRent - 50e3); }, { bg: "#334155", fg: "#e2e8f0", size: 15 });
    txt(fmt(setupRent) + "/bln", 480, y + 222, 15, "#fbbf24", "center", 700);
    btn(x + 416, y + 204, 44, 36, "▶", function () { setupRent = Math.min(2e6, setupRent + 50e3); }, { bg: "#334155", fg: "#e2e8f0", size: 15 });
    txt("Tarif rendah = penghuni lebih cepat datang.", 480, y + 262, 10, "#94a3b8", "center");
    txt("Mulai: 6 kamar · 1 penghuni · uang Rp 1,2 jt", 480, y + 282, 10, "#94a3b8", "center");
    btn(380, y + 300, 200, 48, "🔑 Buka Kos!", function () { startGame(); }, { bg: "#22c55e", fg: "#052e16", size: 16 });
  }

  function drawWelcome() {
    regions = [];
    ctx.fillStyle = "rgba(2,6,23,0.7)";
    ctx.fillRect(0, 0, W, H);
    reg(0, 0, W, H, function () { welcome = null; });
    const x = 280, y = 180, w = 400, h = 250;
    box(x, y, w, h, "#0f172a", 16, "#334155");
    reg(x, y, w, h, function () {});
    txt("☁️ Selamat datang kembali!", 480, y + 36, 17, "#fbbf24", "center", 800);
    txt("Kos tetap menghasilkan selama " + fmtTime(welcome.dt), 480, y + 74, 12, "#e2e8f0", "center");
    txt("(CCTV Online Lv." + st.perks.cctv + " · maks 8 jam)", 480, y + 96, 10, "#94a3b8", "center");
    txt("+" + fmt(welcome.total), 480, y + 134, 22, "#4ade80", "center", 800);
    btn(380, y + 172, 200, 44, "💰 Mantap!", function () { welcome = null; }, { bg: "#22c55e", fg: "#052e16", size: 15 });
  }

  function render() {
    regions = [];
    ctx.clearRect(0, 0, W, H);
    drawSky();
    if (!st) {
      txt("Menunggu data host…", 480, 320, 16, "#e2e8f0", "center");
      return;
    }
    if (!st.setupDone) {
      if (interactive) drawSetup();
      else txt("Host belum membuka kos…", 480, 320, 16, "#e2e8f0", "center");
      return;
    }
    drawBuilding();
    drawHud();
    drawBottom();
    drawPanel();
    drawToasts();
    if (modal && interactive) drawModal();
    if (welcome && interactive) drawWelcome();
    updateHudChips();
  }

  /* ============================== INPUT ============================== */
  let dragged = false, pDown = null;
  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  function hitRegion(p) {
    for (let i = regions.length - 1; i >= 0; i--) {
      const g = regions[i];
      if (p.x >= g.x && p.x <= g.x + g.w && p.y >= g.y && p.y <= g.y + g.h) return g;
    }
    return null;
  }
  function onCanvasClick(e) {
    if (dragged) { dragged = false; return; }
    const g = hitRegion(canvasPos(e));
    if (g) g.fn();
  }
  function onWheel(e) {
    const p = canvasPos(e);
    if (p.x >= PANEL.x && p.y >= PANEL.top && p.y <= PANEL.bottom) {
      e.preventDefault();
      scroll[tab] = Math.max(0, Math.min(scrollMax, (scroll[tab] || 0) + e.deltaY * 0.6));
    }
  }
  function onPointerDown(e) {
    dragged = false;
    const p = canvasPos(e);
    pDown = { y: e.clientY, scroll: scroll[tab] || 0, inPanel: p.x >= PANEL.x && p.y >= PANEL.y };
  }
  function onPointerMove(e) {
    const p = canvasPos(e);
    canvas.style.cursor = hitRegion(p) ? "pointer" : "default";
    if (pDown && pDown.inPanel) {
      const dy = e.clientY - pDown.y;
      if (Math.abs(dy) > 8) {
        dragged = true;
        const r = canvas.getBoundingClientRect();
        const scale = H / r.height;
        scroll[tab] = Math.max(0, Math.min(scrollMax, pDown.scroll - dy * scale));
      }
    }
  }
  function onPointerUp() { pDown = null; }

  canvas.addEventListener("click", onCanvasClick);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);

  function handleClick(event) {
    const t = event.target;
    if (!t || !t.closest) return;
    if (t.closest("[data-exit]")) { onExit(); return; }
    if (t.closest('[data-ui-action="help"]')) { helpOpen = true; if (ui.show) ui.show("help"); return; }
    if (t.closest("[data-help-close]")) { helpOpen = false; if (ui.hide) ui.hide("help"); return; }
    if (t.closest('[data-ui-action="restart"]')) { if (campaignMode) retryLevel(); return; }
    if (t.closest("[data-campaign-next]")) { nextLevel(); return; }
    if (t.closest("[data-campaign-retry]")) { retryLevel(); return; }
  }
  root.addEventListener("click", handleClick);

  function onHide() { if (typeof document !== "undefined" && document.visibilityState === "hidden") save(); }
  function onUnload() { save(); }
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("visibilitychange", onHide);
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("beforeunload", onUnload);

  /* ============================== ONLINE / LOOP ============================== */
  function publish() {
    render();
    if (online && room.isHost) {
      state = st;
      room.publishState(state).catch(console.warn);
    }
  }
  function applyAction(action, actor) {
    // Mode room = tonton host: tamu tidak mengubah state kanonik.
    if (!online || !room.isHost) return;
    if (actor === playerIndex) return;
  }
  function submitAction(action) {
    if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
    applyAction(action, playerIndex);
  }

  if (online) {
    room.onRoom(function (nextRoom) { roomData = nextRoom; render(); });
    if (room.isHost) {
      st = load() || defaultState();
      checkPeriods();
      if (st.setupDone) {
        const dt = (Date.now() - (st.lastSave || Date.now())) / 1000;
        if (dt > 60) grantOffline(Math.min(dt, OFFLINE_CAP), dt > 120);
      }
      save();
      publish();
      room.onAction(function (action) { applyAction(action, 1); });
    } else {
      room.onState(function (nextState) { st = nextState; render(); });
    }
  } else {
    bootCampaign();
  }

  let raf = 0, last = 0, pubTimer = 0, destroyed = false;
  function frame(now) {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    if (!last) last = now;
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 5) {
      if (interactive && st && st.setupDone && !campaignMode) grantOffline(Math.min(dt, OFFLINE_CAP), dt > 120);
      dt = 0.016;
    }
    dt = Math.min(dt, 0.25);
    if (interactive && st && st.setupDone && !(campaignMode && helpOpen) && !(run && run.done)) tick(dt);
    if (online && room.isHost) {
      pubTimer += dt;
      if (pubTimer >= 1) { pubTimer = 0; publish(); }
    }
    render();
  }
  raf = requestAnimationFrame(frame);
  render();

  return {
    destroy: function () {
      destroyed = true;
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
      save();
      root.removeEventListener("click", handleClick);
      canvas.removeEventListener("click", onCanvasClick);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      if (typeof document !== "undefined" && document.removeEventListener) document.removeEventListener("visibilitychange", onHide);
      if (typeof window !== "undefined" && window.removeEventListener) window.removeEventListener("beforeunload", onUnload);
    },
  };
}