/* ==== GAME: stickman-shooter.js ==== */
/*
  Format template baru:
  - META.id harus sama dengan nama file tanpa .js  ->  stickman-shooter.js
  - Logika game ada di mount(root, context).
  - Setelah menyalin file ini, jalankan: node tools/build-games-manifest.mjs

  STICKMAN SHOOTER — duel tembak stickman real-time 2D side-scrolling.
  - vs Bot (mode "ai") atau vs Pemain (mode "room", host-authoritative).
  - Kampanye: 100 level handcrafted di LEVELS + endless 101+ dari generator arena.
    Progres disimpan di stickmanShooterCampaignV1; key lama di-reset sekali.
  - Arena online/endless dibuat generator acak yang DIJAMIN bisa diselesaikan:
      * semua peti maksimum setinggi 88px, lompatan pemain mencapai 112px
      * jendela udara di atas peti tinggi (89px) > lebar peti + badan (72px)
      * jarak antar peti >= 64px (pemain muat berdiri), area spawn bebas 250px
      * ronde dibatasi 60 detik -> selalu ada pemenang / seri, tidak buntu
  - Undian acak "siapa jalan duluan" tiap ronde (initiative 1.3 detik).
  - Posisi pemain (kiri/kanan) diacak saat pertandingan multiplayer dimulai.
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";

export const META = {
    id: "stickman-shooter",
    name: "Stickman Shooter",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Duel tembak stickman real-time 2D side-scrolling di arena acak. Bidik otomatis, lompati peti, menang 3 ronde melawan Bot atau temanmu.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="14" cy="12" r="5"/><path d="M14 17v14M14 21l-7 5M14 31l-5 10M14 31l5 10"/><path d="M14 21l10 4" stroke="#fde047" stroke-width="3"/><path d="M24 25l7 3" stroke="#cbd5e1" stroke-width="4.5"/><circle cx="38" cy="30" r="3.5" fill="#fde047" stroke="none"/></svg>',
    bg: ["#9a3412", "#431407"],
    bestKey: "stickmanShooterBest",
};

/* ================= pure logic (deterministik & bisa diuji) ================= */

const VIEW_W = 960, VIEW_H = 420;      // layar kamera (lebih luas dari sebelumnya 640x400)
const WORLD_W = 1920, GROUND = 356;    // dunia side-scrolling 2x lebar layar
const GRAV = 1500, MOVE = 250, JUMP = 580;
const P_H = 56, P_HW = 10;             // tinggi & setengah lebar badan pemain
const COYOTE = 0.08, JBUF = 0.10;      // toleransi lompat (coyote time & input buffer)
const B_SPD = 640, B_R = 5, B_DMG = 12, FIRE_CD = 0.18;
const ROUND_TIME = 60, INIT_TIME = 1.3, WIN_TARGET = 3;
const SPAWN = [150, WORLD_W - 150];
const STEP = 1 / 60;
const EMPTY_IN = { l: 0, r: 0, j: 0, f: 0, aim: null };

function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

/* Generator arena acak yang bisa diselesaikan (lihat invarian di header). */
function genArena(seed) {
    const r = rng(seed);
    const crates = [];
    let x = 400 + r() * 80;                       // zona spawn kiri bebas >= 250px
    while (x < 1440 && crates.length < 8) {       // zona spawn kanan bebas >= 250px
        const tall = r() < 0.38;
        const w = Math.round(tall ? 40 + r() * 12 : 56 + r() * 20);
        const h = tall ? 88 : 44;                   // maksimum 88 < lompatan 112
        const hp = tall ? 60 : 40;
        crates.push({ x: Math.round(x), w: w, h: h, hp: hp, max: hp });
        x += w + 64 + r() * 150;                    // celah >= 64px, selalu bisa dilalui
    }
    if (crates.length && !crates.some(function (c) { return c.h === 88; })) {
        const c = crates[(r() * crates.length) | 0];
        c.h = 88; c.w = Math.min(c.w, 52); c.hp = c.max = 60;
    }
    let lows = crates.filter(function (c) { return c.h === 44; }).length;
    for (let i = 0; i < crates.length && lows < 2; i++) {
        if (crates[i].h === 88) { crates[i].h = 44; crates[i].hp = crates[i].max = 40; lows++; }
    }
    return { seed: seed, crates: crates };
}

/* ================= campaign: 100 level handcrafted + endless 101+ ================= */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "stickmanShooterCampaignV1";
const LEGACY_KEYS = ["stickmanShooterBest"]; // progres pra-kampanye di-reset sekali

function seedForLevel(n) { return (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; }

/* Arena level handcrafted: baris [x, lebar, tinggi]. Normalisasi menjaga
   invarian yang sama dengan generator: peti <= 88px (lompatan 112px),
   celah >= 64px, dan zona spawn kiri/kanan tetap bebas. */
function arenaFromSpec(spec, id) {
    const crates = [];
    for (const row of spec) {
        const h = row[2] >= 70 ? 88 : 44;
        const w = clamp(Math.round(row[1]), 36, 110);
        let x = clamp(Math.round(row[0]), 400, 1600 - w);
        if (crates.length) x = Math.max(x, crates[crates.length - 1].x + crates[crates.length - 1].w + 64);
        if (x + w > 1600) break;
        crates.push({ x: x, w: w, h: h, hp: h === 88 ? 60 : 40, max: h === 88 ? 60 : 40 });
    }
    return { seed: seedForLevel(id), crates: crates };
}

/* Satu baris LEVELS = satu duel terkurasi.
   enemy = [error bidik (rad), cooldown tembak (dtk), pengali kecepatan,
            peluang menghindar, jeda reaksi awal].
   target = ronde yang harus dimenangkan + waktu per ronde (detik). */
function lv(id, name, arenaSpec, enemySpec, wins, time, hp, mods) {
    return {
        id: id, name: name,
        arena: arenaFromSpec(arenaSpec, id),
        enemy: { err: enemySpec[0], cd: enemySpec[1], spd: enemySpec[2], dodge: enemySpec[3], react: enemySpec[4] },
        target: { wins: wins, time: time },
        playerHp: hp || 100,
        mods: mods || [],
    };
}

const LEVELS = [
    /* Tier 1 · 1-10: orientasi duel, bot pelan, arena lapang. */
    lv(1, "Duel Pembuka", [[620, 64, 44]], [0.300, 0.500, 0.86, 0.004, 0.90], 1, 60),
    lv(2, "Tembok Pertama", [[560, 56, 44], [1080, 72, 44]], [0.285, 0.480, 0.87, 0.006, 0.86], 1, 60),
    lv(3, "Kolom Ganda", [[520, 64, 44], [980, 88, 88]], [0.270, 0.460, 0.88, 0.008, 0.82], 1, 60),
    lv(4, "Lompatan Awal", [[600, 72, 44], [1120, 56, 44]], [0.255, 0.450, 0.89, 0.010, 0.78], 1, 60),
    lv(5, "Peti Tinggi", [[480, 56, 88], [1040, 64, 44]], [0.245, 0.440, 0.90, 0.012, 0.74], 1, 60),
    lv(6, "Jarak Aman", [[560, 64, 44], [1240, 80, 44]], [0.235, 0.430, 0.91, 0.014, 0.70], 1, 60),
    lv(7, "Tiga Tiang", [[520, 72, 44], [940, 56, 88], [1360, 64, 44]], [0.225, 0.420, 0.92, 0.016, 0.66], 1, 60),
    lv(8, "Menara Kecil", [[600, 56, 88], [1140, 72, 44]], [0.215, 0.410, 0.93, 0.018, 0.62], 1, 60),
    lv(9, "Arena Segitiga", [[460, 64, 44], [880, 80, 88], [1320, 56, 44]], [0.205, 0.400, 0.94, 0.020, 0.58], 1, 60),
    lv(10, "Bos Halaman", [[520, 72, 44], [1000, 64, 44], [1420, 80, 88]], [0.195, 0.390, 0.95, 0.022, 0.54], 1, 60, 100, ["botFirst"]),

    /* Tier 2 · 11-20: dua sampai tiga peti, bot mulai mengejar. */
    lv(11, "Rapat Kiri", [[480, 64, 44], [960, 72, 44]], [0.190, 0.385, 0.955, 0.023, 0.53], 1, 59),
    lv(12, "Rapat Kanan", [[540, 56, 88], [1080, 64, 44]], [0.185, 0.380, 0.96, 0.024, 0.52], 1, 59),
    lv(13, "Gerbang Tengah", [[440, 72, 44], [900, 56, 88], [1320, 64, 44]], [0.180, 0.375, 0.965, 0.025, 0.51], 1, 59),
    lv(14, "Dua Menara", [[560, 64, 44], [1040, 80, 44], [1400, 56, 88]], [0.175, 0.370, 0.97, 0.026, 0.50], 1, 58),
    lv(15, "Celah Sempit", [[500, 80, 88], [980, 64, 44]], [0.170, 0.365, 0.975, 0.027, 0.49], 1, 58),
    lv(16, "Benteng Kecil", [[460, 56, 44], [860, 72, 88], [1280, 64, 44]], [0.166, 0.360, 0.98, 0.028, 0.48], 1, 58),
    lv(17, "Silang Peti", [[560, 64, 44], [1000, 56, 44], [1360, 72, 88]], [0.162, 0.355, 0.985, 0.029, 0.47], 1, 58),
    lv(18, "Zona Aman", [[520, 72, 88], [1040, 64, 44], [1420, 56, 44]], [0.158, 0.350, 0.99, 0.030, 0.46], 1, 57),
    lv(19, "Tiga Jalur", [[420, 64, 44], [840, 80, 88], [1240, 56, 44]], [0.154, 0.345, 0.995, 0.031, 0.45], 1, 57),
    lv(20, "Bos Kota", [[540, 56, 88], [960, 72, 44], [1340, 64, 88]], [0.150, 0.340, 1.00, 0.032, 0.44], 1, 57, 100, ["toughCrates"]),

    /* Tier 3 · 21-30: target dua ronde, arena tiga peti. */
    lv(21, "Ronde Kedua", [[420, 64, 44], [820, 72, 88], [1220, 56, 44]], [0.148, 0.335, 1.005, 0.033, 0.43], 2, 57),
    lv(22, "Tekanan", [[480, 56, 88], [900, 64, 44], [1320, 72, 88]], [0.146, 0.330, 1.01, 0.034, 0.42], 2, 57),
    lv(23, "Lorong", [[400, 72, 44], [800, 56, 88], [1200, 64, 44]], [0.144, 0.328, 1.012, 0.035, 0.41], 2, 56),
    lv(24, "Pulau Tengah", [[520, 64, 44], [940, 80, 44], [1360, 56, 88]], [0.142, 0.326, 1.014, 0.036, 0.40], 2, 56),
    lv(25, "Kubu Kiri", [[440, 56, 88], [860, 72, 44], [1280, 64, 88]], [0.140, 0.324, 1.016, 0.037, 0.39], 2, 56),
    lv(26, "Kubu Kanan", [[500, 80, 44], [920, 56, 88], [1340, 72, 44]], [0.138, 0.322, 1.018, 0.038, 0.385], 2, 55),
    lv(27, "Dua Tingkat", [[400, 64, 88], [820, 72, 44], [1240, 56, 88]], [0.136, 0.320, 1.02, 0.039, 0.38], 2, 55),
    lv(28, "Jebakan", [[460, 72, 44], [900, 64, 88], [1320, 80, 44]], [0.134, 0.318, 1.022, 0.040, 0.375], 2, 55),
    lv(29, "Arena Emas", [[520, 56, 88], [960, 72, 44], [1400, 64, 88]], [0.132, 0.316, 1.024, 0.041, 0.37], 2, 54),
    lv(30, "Bos Tembok", [[400, 64, 44], [820, 80, 88], [1280, 72, 44]], [0.130, 0.314, 1.026, 0.042, 0.365], 2, 54, 100, ["botFirst"]),

    /* Tier 4 · 31-40: tiga sampai empat peti, margin makin rapat. */
    lv(31, "Baja Ringan", [[400, 64, 44], [840, 56, 88], [1260, 72, 44]], [0.128, 0.312, 1.028, 0.043, 0.36], 2, 54),
    lv(32, "Lompat Ganda", [[460, 72, 88], [920, 64, 44], [1340, 56, 88]], [0.126, 0.310, 1.03, 0.044, 0.355], 2, 54),
    lv(33, "Sisi Miring", [[400, 56, 44], [800, 72, 88], [1220, 64, 44], [1480, 80, 88]], [0.124, 0.308, 1.032, 0.045, 0.35], 2, 53),
    lv(34, "Kantong", [[520, 64, 88], [960, 72, 44], [1360, 56, 88]], [0.122, 0.306, 1.034, 0.046, 0.345], 2, 53),
    lv(35, "Gerbang Baja", [[420, 80, 44], [880, 56, 88], [1300, 64, 44]], [0.120, 0.304, 1.036, 0.047, 0.34], 2, 53, 100, ["toughCrates"]),
    lv(36, "Hujan Peluru", [[480, 56, 88], [900, 72, 44], [1320, 64, 88]], [0.118, 0.302, 1.038, 0.048, 0.335], 2, 52),
    lv(37, "Pilar Ganda", [[400, 72, 44], [820, 64, 88], [1240, 72, 44], [1500, 56, 44]], [0.116, 0.300, 1.04, 0.049, 0.33], 2, 52),
    lv(38, "Ruang Sempit", [[440, 64, 88], [860, 72, 44], [1280, 56, 88]], [0.114, 0.298, 1.042, 0.050, 0.325], 2, 52),
    lv(39, "Tembok Tinggi", [[500, 72, 44], [940, 64, 88], [1340, 80, 44]], [0.112, 0.296, 1.044, 0.051, 0.32], 2, 51),
    lv(40, "Bos Ronde", [[400, 56, 88], [800, 72, 44], [1200, 64, 88], [1460, 72, 44]], [0.110, 0.294, 1.046, 0.052, 0.315], 2, 51, 100, ["toughCrates"]),

    /* Tier 5 · 41-50: empat peti, HP pemain mulai dikurangi. */
    lv(41, "Benteng Tengah", [[400, 64, 44], [780, 56, 88], [1180, 72, 44], [1500, 64, 88]], [0.109, 0.292, 1.048, 0.053, 0.31], 2, 51),
    lv(42, "Sayap Kiri", [[440, 72, 88], [860, 64, 44], [1260, 56, 88], [1520, 64, 44]], [0.108, 0.290, 1.05, 0.054, 0.305], 2, 50),
    lv(43, "Sayap Kanan", [[400, 56, 44], [800, 72, 88], [1200, 64, 44], [1480, 72, 88]], [0.107, 0.288, 1.052, 0.055, 0.30], 2, 50),
    lv(44, "Dua Pulau", [[460, 64, 88], [900, 72, 44], [1300, 56, 88], [1540, 56, 44]], [0.106, 0.286, 1.054, 0.056, 0.295], 2, 50),
    lv(45, "Celah Tengah", [[400, 72, 44], [820, 56, 88], [1220, 72, 44], [1500, 64, 88]], [0.105, 0.284, 1.056, 0.057, 0.29], 2, 49),
    lv(46, "Tekanan Tinggi", [[520, 64, 88], [960, 72, 44], [1360, 56, 88]], [0.104, 0.282, 1.058, 0.058, 0.285], 2, 49, 95),
    lv(47, "Kubu Baja", [[420, 56, 44], [840, 64, 88], [1240, 72, 44], [1500, 56, 88]], [0.103, 0.280, 1.06, 0.059, 0.28], 2, 49, 95),
    lv(48, "Arena Sempit", [[480, 72, 88], [920, 56, 44], [1300, 64, 88], [1540, 56, 44]], [0.102, 0.278, 1.062, 0.060, 0.275], 2, 48, 95),
    lv(49, "Garis Akhir", [[400, 64, 44], [820, 72, 88], [1240, 56, 44], [1480, 72, 88]], [0.101, 0.276, 1.064, 0.061, 0.27], 2, 48, 95),
    lv(50, "Juara Setengah", [[400, 56, 88], [760, 64, 44], [1160, 72, 88], [1460, 64, 44]], [0.100, 0.274, 1.066, 0.062, 0.265], 2, 48, 95, ["botFirst", "toughCrates"]),

    /* Tier 6 · 51-60: target tiga ronde dimulai. */
    lv(51, "Ronde Ketiga", [[400, 64, 44], [800, 56, 88], [1200, 72, 44], [1490, 64, 88]], [0.099, 0.272, 1.068, 0.063, 0.26], 3, 48, 95),
    lv(52, "Tiga Menara", [[460, 72, 88], [880, 64, 44], [1280, 56, 88], [1520, 72, 44]], [0.098, 0.270, 1.07, 0.064, 0.255], 3, 48, 95),
    lv(53, "Labirin", [[420, 56, 44], [820, 72, 88], [1220, 64, 44], [1500, 56, 88]], [0.097, 0.268, 1.072, 0.065, 0.25], 3, 47, 95),
    lv(54, "Kubu Ganda", [[400, 64, 88], [800, 72, 44], [1200, 56, 88], [1470, 64, 44]], [0.096, 0.266, 1.074, 0.066, 0.245], 3, 47, 95),
    lv(55, "Zona Merah", [[480, 56, 44], [900, 64, 88], [1300, 72, 44], [1540, 56, 88]], [0.095, 0.264, 1.076, 0.067, 0.24], 3, 47, 95, ["botFirst"]),
    lv(56, "Tembok Panjang", [[440, 72, 88], [860, 56, 44], [1240, 64, 88], [1520, 72, 44]], [0.094, 0.262, 1.078, 0.068, 0.235], 3, 46, 95),
    lv(57, "Pulau Kecil", [[400, 64, 44], [820, 72, 88], [1220, 56, 44], [1500, 64, 88]], [0.093, 0.260, 1.08, 0.069, 0.23], 3, 46, 95),
    lv(58, "Serangan Balik", [[520, 56, 88], [960, 64, 44], [1340, 72, 88]], [0.092, 0.258, 1.082, 0.070, 0.225], 3, 46, 95),
    lv(59, "Pilar Emas", [[460, 64, 44], [880, 72, 88], [1280, 56, 44], [1540, 64, 88]], [0.091, 0.256, 1.084, 0.071, 0.22], 3, 45, 95),
    lv(60, "Bos Liga", [[400, 56, 44], [620, 64, 88], [880, 56, 44], [1120, 72, 88], [1360, 64, 44]], [0.090, 0.254, 1.086, 0.072, 0.215], 3, 45, 95, ["noInitiative"]),

    /* Tier 7 · 61-70: lima peti, bot makin presisi. */
    lv(61, "Baja Hitam", [[420, 64, 88], [680, 56, 44], [940, 72, 88], [1200, 64, 44], [1460, 56, 88]], [0.089, 0.252, 1.088, 0.073, 0.21], 3, 45, 90),
    lv(62, "Lorong Sempit", [[400, 72, 44], [640, 56, 88], [900, 64, 44], [1140, 72, 88], [1400, 56, 44]], [0.088, 0.250, 1.09, 0.074, 0.205], 3, 44, 90),
    lv(63, "Dua Gerbang", [[460, 56, 88], [720, 64, 44], [980, 56, 88], [1240, 72, 44], [1500, 64, 88]], [0.087, 0.248, 1.092, 0.075, 0.20], 3, 44, 90),
    lv(64, "Kubu Silang", [[400, 64, 44], [660, 72, 88], [920, 56, 44], [1180, 64, 88], [1440, 72, 44]], [0.086, 0.246, 1.094, 0.076, 0.198], 3, 44, 90),
    lv(65, "Tekanan II", [[440, 56, 88], [700, 64, 44], [960, 72, 88], [1220, 56, 44], [1480, 64, 88]], [0.085, 0.244, 1.096, 0.077, 0.196], 3, 43, 90, ["toughCrates"]),
    lv(66, "Menara Kembar", [[400, 72, 88], [680, 56, 44], [940, 64, 88], [1200, 72, 44], [1460, 56, 88]], [0.084, 0.242, 1.098, 0.078, 0.194], 3, 43, 90),
    lv(67, "Ruang Bebas", [[420, 64, 44], [680, 72, 88], [960, 56, 44], [1220, 64, 88], [1480, 72, 44]], [0.083, 0.240, 1.10, 0.079, 0.192], 3, 43, 90),
    lv(68, "Jebakan Ganda", [[460, 56, 88], [740, 64, 44], [1000, 72, 88], [1280, 56, 44], [1540, 64, 44]], [0.082, 0.238, 1.102, 0.080, 0.190], 3, 42, 90),
    lv(69, "Arena Baja", [[400, 64, 44], [660, 72, 88], [940, 56, 44], [1200, 64, 88], [1460, 72, 44]], [0.081, 0.236, 1.104, 0.081, 0.188], 3, 42, 90),
    lv(70, "Bos Distrik", [[400, 56, 88], [660, 64, 44], [920, 72, 88], [1200, 56, 44], [1460, 64, 88]], [0.080, 0.234, 1.106, 0.082, 0.186], 3, 42, 90, ["botFirst", "toughCrates"]),

    /* Tier 8 · 71-80: enam peti mulai muncul. */
    lv(71, "Zona Gelap", [[420, 64, 44], [700, 56, 88], [980, 64, 44], [1240, 72, 88], [1500, 56, 44]], [0.079, 0.232, 1.108, 0.083, 0.184], 3, 42, 90),
    lv(72, "Pilar Rapat", [[440, 56, 44], [700, 64, 88], [980, 56, 44], [1240, 64, 88], [1500, 72, 44]], [0.078, 0.230, 1.11, 0.084, 0.182], 3, 41, 90),
    lv(73, "Jalur Sempit", [[400, 64, 88], [680, 72, 44], [960, 56, 88], [1220, 64, 44], [1480, 72, 88]], [0.077, 0.228, 1.112, 0.085, 0.180], 3, 41, 90),
    lv(74, "Benteng Akhir", [[420, 56, 44], [680, 64, 88], [960, 72, 44], [1240, 56, 88], [1500, 64, 44]], [0.076, 0.226, 1.114, 0.086, 0.178], 3, 41, 90),
    lv(75, "Hujan Baja", [[400, 72, 44], [660, 56, 88], [920, 64, 44], [1180, 72, 88], [1440, 56, 44]], [0.075, 0.224, 1.116, 0.087, 0.176], 3, 41, 90, ["noInitiative"]),
    lv(76, "Kubu Tengah", [[440, 64, 88], [720, 56, 44], [980, 72, 88], [1260, 64, 44], [1520, 56, 88]], [0.074, 0.222, 1.118, 0.088, 0.174], 3, 40, 90),
    lv(77, "Celah Kecil", [[420, 64, 88], [700, 56, 44], [960, 72, 88], [1240, 64, 44], [1500, 56, 44]], [0.073, 0.220, 1.12, 0.088, 0.172], 3, 40, 90),
    lv(78, "Tembok Raksasa", [[400, 56, 44], [620, 64, 88], [880, 56, 44], [1120, 72, 88], [1380, 64, 44], [1540, 56, 88]], [0.072, 0.218, 1.122, 0.089, 0.170], 3, 40, 90),
    lv(79, "Arena Emas II", [[420, 64, 88], [700, 56, 44], [960, 72, 88], [1240, 64, 44], [1500, 56, 44]], [0.071, 0.216, 1.124, 0.089, 0.168], 3, 40, 90),
    lv(80, "Bos Wilayah", [[400, 56, 44], [620, 64, 88], [880, 56, 44], [1120, 72, 88], [1380, 64, 44], [1540, 56, 88]], [0.070, 0.214, 1.126, 0.090, 0.166], 3, 40, 90, ["toughCrates"]),

    /* Tier 9 · 81-90: arena padat, HP pemain 85. */
    lv(81, "Ninety", [[400, 56, 44], [620, 64, 88], [880, 56, 44], [1120, 72, 88], [1380, 64, 44], [1540, 56, 88]], [0.069, 0.212, 1.128, 0.090, 0.164], 3, 40, 85),
    lv(82, "Baja Merah", [[420, 64, 88], [700, 56, 44], [960, 72, 88], [1240, 64, 44], [1500, 56, 88]], [0.068, 0.210, 1.13, 0.090, 0.162], 3, 40, 85),
    lv(83, "Lorong Maut", [[400, 56, 88], [620, 64, 44], [860, 56, 88], [1100, 72, 44], [1360, 64, 88], [1540, 56, 44]], [0.067, 0.208, 1.132, 0.090, 0.160], 3, 40, 85),
    lv(84, "Kubu Tiga", [[420, 64, 44], [680, 56, 88], [920, 64, 44], [1180, 72, 88], [1440, 56, 44], [1560, 40, 88]], [0.066, 0.206, 1.134, 0.090, 0.158], 3, 40, 85),
    lv(85, "Tekanan III", [[420, 64, 88], [700, 56, 44], [960, 72, 88], [1220, 56, 44], [1400, 64, 88], [1560, 40, 44]], [0.065, 0.204, 1.136, 0.090, 0.156], 3, 40, 85, ["botFirst"]),
    lv(86, "Menara Tiga", [[400, 72, 44], [660, 56, 88], [920, 64, 44], [1180, 72, 88], [1440, 56, 44], [1560, 40, 88]], [0.064, 0.202, 1.138, 0.090, 0.154], 3, 40, 85),
    lv(87, "Zona Sempit", [[400, 64, 44], [600, 56, 88], [840, 64, 44], [1080, 72, 88], [1340, 56, 44], [1520, 64, 88]], [0.063, 0.201, 1.14, 0.090, 0.152], 3, 40, 85),
    lv(88, "Jebakan Baja", [[440, 72, 88], [760, 56, 44], [1020, 64, 88], [1280, 72, 44], [1540, 56, 88]], [0.062, 0.200, 1.142, 0.090, 0.150], 3, 40, 85),
    lv(89, "Arena Final", [[420, 64, 44], [700, 56, 88], [960, 64, 44], [1220, 72, 88], [1480, 56, 44]], [0.061, 0.199, 1.144, 0.090, 0.148], 3, 40, 85),
    lv(90, "Bos Sembilan", [[400, 56, 88], [620, 64, 44], [880, 56, 88], [1120, 72, 44], [1380, 64, 88], [1540, 56, 44]], [0.060, 0.198, 1.146, 0.090, 0.146], 3, 40, 85, ["noInitiative", "toughCrates"]),

    /* Tier 10 · 91-100: final padat, HP pemain 80 di lima level terakhir. */
    lv(91, "Gerbang Akhir", [[400, 56, 44], [620, 64, 88], [880, 56, 44], [1120, 72, 88], [1380, 64, 44], [1540, 56, 88]], [0.059, 0.197, 1.148, 0.090, 0.144], 3, 40, 85),
    lv(92, "Duel Terakhir", [[420, 64, 88], [700, 56, 44], [960, 72, 88], [1220, 56, 44], [1400, 64, 88], [1560, 40, 44]], [0.058, 0.196, 1.15, 0.090, 0.142], 3, 40, 85),
    lv(93, "Baja Putih", [[400, 72, 44], [660, 56, 88], [920, 64, 44], [1180, 72, 88], [1440, 56, 44], [1560, 40, 88]], [0.057, 0.195, 1.152, 0.090, 0.140], 3, 40, 85),
    lv(94, "Kubu Raksasa", [[400, 48, 44], [520, 56, 88], [660, 48, 44], [800, 64, 88], [960, 48, 44], [1120, 64, 88], [1280, 56, 44]], [0.056, 0.194, 1.154, 0.090, 0.138], 3, 40, 85),
    lv(95, "Tanpa Ampun", [[400, 56, 88], [540, 48, 44], [680, 64, 88], [840, 48, 44], [980, 64, 88], [1140, 48, 44], [1280, 56, 88]], [0.055, 0.193, 1.156, 0.090, 0.136], 3, 40, 85, ["botFirst", "toughCrates"]),
    lv(96, "Pilar Terakhir", [[420, 48, 44], [540, 56, 88], [700, 48, 44], [820, 64, 88], [980, 48, 44], [1100, 64, 88], [1260, 56, 44]], [0.054, 0.192, 1.158, 0.090, 0.134], 3, 40, 80),
    lv(97, "Zona Finis", [[400, 64, 88], [560, 48, 44], [700, 56, 88], [860, 48, 44], [1000, 64, 88], [1160, 48, 44], [1300, 56, 88]], [0.053, 0.191, 1.16, 0.090, 0.132], 3, 40, 80),
    lv(98, "Legenda", [[440, 48, 44], [560, 56, 88], [720, 48, 44], [840, 64, 88], [1000, 48, 44], [1120, 64, 88], [1280, 56, 44]], [0.052, 0.190, 1.162, 0.090, 0.130], 3, 40, 80),
    lv(99, "Juara 99", [[400, 56, 44], [540, 64, 88], [700, 48, 44], [840, 56, 88], [980, 64, 44], [1120, 48, 88], [1260, 56, 44]], [0.051, 0.189, 1.164, 0.090, 0.128], 3, 40, 80),
    lv(100, "Sang Juara 100", [[400, 48, 88], [520, 56, 44], [660, 48, 88], [780, 64, 44], [920, 48, 88], [1040, 64, 44], [1180, 56, 88]], [0.050, 0.188, 1.166, 0.090, 0.126], 3, 40, 80, ["botFirst", "toughCrates", "noInitiative"]),
];

/* Arena kampanye dipakai ulang tiap ronde; clone supaya peti yang hancur pulih. */
function arenaForLevel(def) {
    const a = { seed: def.arena.seed, crates: def.arena.crates.map(function (c) { return { x: c.x, w: c.w, h: c.h, hp: c.hp, max: c.max }; }) };
    if ((def.mods || []).indexOf("toughCrates") >= 0) for (const c of a.crates) { c.hp = c.max = Math.round(c.max * 1.5); }
    return a;
}

/* Profil bot endless 101+: naik pelan lalu dibatasi agar tetap adil. */
function endlessEnemy(k) {
    const pressure = Math.min(1, (Math.max(1, k) - 1) / 60);
    return {
        err: Math.max(0.05, 0.055 - pressure * 0.005),
        cd: Math.max(0.20, 0.210 - pressure * 0.010),
        spd: Math.min(1.35, 1.16 + pressure * 0.14),
        dodge: 0.09,
        react: Math.max(0.15, 0.16 - pressure * 0.01),
    };
}
function enemyForLevel(n) {
    const num = Math.max(1, n | 0);
    return num <= CAMPAIGN_TOTAL ? LEVELS[num - 1].enemy : endlessEnemy(num - CAMPAIGN_TOTAL);
}

/* Endless 101+: arena dari generator adil yang sudah ada, seed deterministik
   dari nomor level. */
function generateEndlessLevel(n) {
    const num = Math.max(CAMPAIGN_TOTAL + 1, n | 0);
    const k = num - CAMPAIGN_TOTAL;
    const mods = [];
    if (k % 5 === 0) mods.push("toughCrates");
    if (k % 7 === 0) mods.push("botFirst");
    if (k % 11 === 0) mods.push("noInitiative");
    return {
        id: num, name: "Endless " + k, endless: true,
        arena: genArena(seedForLevel(num)),
        enemy: endlessEnemy(k),
        target: { wins: WIN_TARGET, time: Math.max(35, 40 - Math.floor((k - 1) / 25)) },
        playerHp: 100,
        mods: mods,
    };
}

function levelDef(n) {
    const num = Math.max(1, n | 0);
    return num <= CAMPAIGN_TOTAL ? LEVELS[num - 1] : generateEndlessLevel(num);
}
function levelLabel(n) {
    if (!n) return "Bebas";
    return n > CAMPAIGN_TOTAL ? n + "+" : n + "/" + CAMPAIGN_TOTAL;
}

function loadCampaign() {
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
        if (raw && raw.schema === CAMPAIGN_SCHEMA) {
            return {
                schema: CAMPAIGN_SCHEMA,
                unlocked: clamp(raw.unlocked | 0 || 1, 1, 99999),
                bestLevel: Math.max(0, raw.bestLevel | 0),
                bestScore: Math.max(0, raw.bestScore | 0),
            };
        }
    } catch (e) { /* storage tidak tersedia */ }
    // Key lama sengaja diabaikan: progres acak pra-kampanye tidak boleh bocor.
    return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}
function saveCampaign(c) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            schema: CAMPAIGN_SCHEMA,
            unlocked: clamp(c.unlocked | 0 || 1, 1, 99999),
            bestLevel: Math.max(0, c.bestLevel | 0),
            bestScore: Math.max(0, c.bestScore | 0),
        }));
    } catch (e) { /* storage tidak tersedia */ }
}
/* Sekali saja: buang progres pra-kampanye supaya tidak bocor ke level 1-100. */
function migrateLegacyProgress() {
    try {
        if (localStorage.getItem(CAMPAIGN_KEY)) return;
        for (const key of LEGACY_KEYS) localStorage.removeItem(key);
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 }));
    } catch (e) { /* storage tidak tersedia */ }
}

function mkPlayer(seat, hp = 100) {
    return {
        x: SPAWN[seat], y: GROUND, vx: 0, vy: 0, hp: hp,
        aim: seat === 0 ? 0 : Math.PI, face: seat === 0 ? 1 : -1,
        cd: 0, recoil: 0, hurt: 0, walk: 0,
        onGround: true, coy: 0, jBuf: 0, jPrev: false,
        dead: false, deadT: 0,
    };
}
function pushEv(st, ev) {
    ev.i = ++st.evId;
    st.ev.push(ev);
    if (st.ev.length > 24) st.ev.shift();
}
function newMatch(seatMap, levelNum = 0) {
    const def = levelNum > 0 ? levelDef(levelNum) : null;
    const seed = def ? def.arena.seed : (Math.random() * 1e9) | 0;
    return {
        matchId: seed + "-" + ((Math.random() * 1e6) | 0),
        phase: "lobby", round: 0, wins: [0, 0], score: [0, 0],
        seatMap: seatMap, first: 0, t: 0, initT: 0, roundT: def ? def.target.time : ROUND_TIME, tGlobal: 0,
        seed: seed, arena: def ? arenaForLevel(def) : genArena(seed),
        players: [mkPlayer(0, def ? def.playerHp : 100), mkPlayer(1)],
        bullets: [], bId: 0, ev: [], evId: 0,
        bot: { t: 0, strafe: 1, band: 340, react: 0 },
        level: def ? def.id : 0,
        winTarget: def ? def.target.wins : WIN_TARGET,
        roundTime: def ? def.target.time : ROUND_TIME,
        playerHp: def ? def.playerHp : 100,
        mods: def ? def.mods.slice() : [],
    };
}
function beginRound(st, n) {
    st.round = n;
    if (st.level > 0) {
        /* Kampanye: arena handcrafted (atau hasil generator 101+) dipakai ulang
           tiap ronde; peti yang hancur pulih karena arena di-clone. */
        const def = levelDef(st.level);
        st.seed = def.arena.seed;
        st.arena = arenaForLevel(def);
        st.players = [mkPlayer(0, st.playerHp || 100), mkPlayer(1)];
        st.first = n === 1 && (st.mods || []).indexOf("botFirst") >= 0 ? 1 : (Math.random() < 0.5 ? 0 : 1);
    } else {
        st.seed = (Math.random() * 1e9) | 0;
        st.arena = genArena(st.seed);
        st.players = [mkPlayer(0), mkPlayer(1)];
        st.first = Math.random() < 0.5 ? 0 : 1;       // undian siapa yang jalan duluan
    }
    st.bullets = [];
    st.phase = "countdown"; st.t = 2.4;
    st.initT = 0; st.roundT = st.roundTime || ROUND_TIME;
    st.bot.react = 0;
    pushEv(st, { k: "round", n: n });
}
/* Kesulitan bot naik perlahan tiap ronde; level kampanye menentukan basisnya. */
function diffFor(round, levelNum = 0) {
    const r = Math.max(1, round);
    const base = levelNum > 0 ? enemyForLevel(levelNum) : null;
    if (base) {
        return {
            err: Math.max(0.05, base.err - 0.004 * (r - 1)),
            cd: Math.max(0.20, base.cd - 0.006 * (r - 1)),
            spd: Math.min(1.35, base.spd + 0.02 * (r - 1)),
            lead: 0.30,
            dodge: Math.min(0.09, base.dodge + 0.004 * (r - 1)),
            range: 600,
            react: Math.max(0.15, base.react - 0.02 * (r - 1)),
        };
    }
    return {
        err: Math.max(0.07, 0.19 - 0.010 * (r - 1)),   // error bidikan bot (rad)
        cd: Math.max(0.22, 0.33 - 0.010 * (r - 1)),    // cooldown tembak bot
        spd: Math.min(1.2, 1 + 0.04 * (r - 1)),
        lead: 0.30,
        dodge: Math.min(0.06, 0.020 + 0.008 * (r - 1)),
        range: 600,
        react: 0.50,
    };
}
function losClear(st, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const n = Math.max(2, Math.ceil(Math.hypot(dx, dy) / 12));
    for (let i = 1; i < n; i++) {
        const x = x1 + (dx * i) / n, y = y1 + (dy * i) / n;
        for (const c of st.arena.crates) {
            if (x > c.x && x < c.x + c.w && y > GROUND - c.h && y < GROUND) return false;
        }
    }
    return true;
}
function crateAhead(st, x, y) {
    for (const c of st.arena.crates) {
        if (x > c.x - 4 && x < c.x + c.w + 4 && y > GROUND - c.h + 1) return true;
    }
    return false;
}

/* Bot: jaga jarak, lompati peti, hindari peluru, tembak kalau ada garis pandang. */
function botThink(st, dt, env) {
    const b = st.bot, me = st.players[1], foe = st.players[0];
    const inp = { l: 0, r: 0, j: 0, f: 0, aim: null };
    b.react = Math.max(0, b.react - dt);
    if (st.phase !== "play" || b.react > 0 || me.dead || foe.dead) return inp;
    const d = env.diff;
    const slow = env.cheats.slowbot ? 0.55 : 1;
    const dx = foe.x - me.x, dist = Math.abs(dx), toward = dx > 0 ? 1 : -1;
    b.t -= dt;
    if (b.t <= 0) { b.t = 0.5 + Math.random() * 0.7; b.strafe = Math.random() < 0.5 ? -1 : 1; b.band = 280 + Math.random() * 200; }
    let mv = 0;
    if (dist > b.band + 70) mv = toward;
    else if (dist < b.band - 70) mv = -toward;
    else mv = b.strafe;
    if (me.x < 70) mv = 1;
    if (me.x > WORLD_W - 70) mv = -1;
    if (mv !== 0 && me.onGround && crateAhead(st, me.x + mv * 26, me.y)) inp.j = 1;
    const los = losClear(st, me.x, me.y - 36, foe.x, foe.y - 36);
    if (!los && me.onGround && Math.random() < 0.02) inp.j = 1;
    for (const bl of st.bullets) {
        if (bl.o !== 0) continue;
        if ((me.x - bl.x) * bl.vx > 0 && Math.abs(bl.x - me.x) < 130 &&
            Math.abs(bl.y - (me.y - 30)) < 26 && me.onGround &&
            Math.random() < d.dodge * slow) { inp.j = 1; break; }
    }
    inp.l = mv < 0 ? 1 : 0; inp.r = mv > 0 ? 1 : 0;
    const base = Math.atan2((me.y - 36) - (foe.y - 36), foe.x - me.x);
    if (los && dist < d.range) {
        const lead = foe.vx * (dist / B_SPD) * d.lead;
        inp.aim = Math.atan2((me.y - 36) - (foe.y - 36), foe.x + lead - me.x) +
            (Math.random() * 2 - 1) * d.err / slow;
        inp.f = 1;
    } else inp.aim = base;
    return inp;
}
function applyCheats(st, inp, env) {
    const c = env.cheats;
    if (!c.aimbot && !c.trigger) return inp;
    const me = st.players[0], foe = st.players[1];
    let aim = inp.aim, f = inp.f;
    if (c.aimbot) {
        const t = Math.abs(foe.x - me.x) / B_SPD;
        aim = Math.atan2((me.y - 36) - (foe.y - 36), foe.x + foe.vx * t * 0.85 - me.x);
    }
    if (c.trigger && losClear(st, me.x, me.y - 36, foe.x, foe.y - 36)) f = 1;
    return Object.assign({}, inp, { aim: aim, f: f });
}
function landPhysics(st, p, prevY, dt, ev) {
    p.vy += GRAV * dt;
    p.y += p.vy * dt;
    p.onGround = false;
    if (p.y >= GROUND) { p.y = GROUND; p.vy = 0; p.onGround = true; }
    for (const c of st.arena.crates) {
        const top = GROUND - c.h;
        if (p.x + P_HW - 2 > c.x && p.x - P_HW + 2 < c.x + c.w &&
            p.vy >= 0 && prevY <= top + 0.6 && p.y >= top) {
            p.y = top; p.vy = 0; p.onGround = true;
        }
    }
    if (ev && p.onGround) pushEv(st, { k: "land", x: p.x, y: p.y });
}
function settle(st, p, dt) {
    p.vx = 0;
    const prevY = p.y, was = p.onGround;
    landPhysics(st, p, prevY, dt, !was);
    p.cd = Math.max(0, p.cd - dt);
    p.hurt = Math.max(0, p.hurt - dt);
    p.recoil = Math.max(0, p.recoil - dt);
    if (p.dead) p.deadT += dt;
}
function movePlayer(st, p, s, inp, dt, env) {
    const foe = st.players[1 - s];
    let spdMul = 1;
    if (env.vsBot && s === 0 && env.cheats.speed) spdMul = 1.55;
    if (env.vsBot && s === 1) spdMul = env.diff.spd * (env.cheats.slowbot ? 0.55 : 1);
    const mv = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    p.vx = mv * MOVE * spdMul;
    const prevX = p.x, prevY = p.y;
    p.x = clamp(p.x + p.vx * dt, 30, WORLD_W - 30);
    for (const c of st.arena.crates) {           // tabrakan horizontal dengan peti
        const top = GROUND - c.h;
        if (p.y > top + 1 && p.x + P_HW > c.x && p.x - P_HW < c.x + c.w) {
            if (prevX <= c.x) p.x = c.x - P_HW;
            else if (prevX >= c.x + c.w) p.x = c.x + c.w + P_HW;
            else p.x = p.x < c.x + c.w / 2 ? c.x - P_HW : c.x + c.w + P_HW;
            p.vx = 0;
        }
    }
    p.coy = p.onGround ? COYOTE : Math.max(0, p.coy - dt);
    if (inp.j && !p.jPrev) p.jBuf = JBUF;
    p.jPrev = !!inp.j;
    p.jBuf = Math.max(0, p.jBuf - dt);
    if (p.jBuf > 0 && (p.onGround || p.coy > 0)) {
        p.vy = -JUMP; p.onGround = false; p.coy = 0; p.jBuf = 0;
        pushEv(st, { k: "jump", x: p.x, y: p.y });
    }
    const was = p.onGround;
    landPhysics(st, p, prevY, dt, !was);
    if (p.onGround) p.walk += Math.abs(p.vx) * dt * 0.055;
    let aim = typeof inp.aim === "number" && isFinite(inp.aim)
        ? inp.aim
        : Math.atan2((p.y - 36) - (foe.y - 36), foe.x - p.x);   // bidik otomatis
    p.aim = aim;
    p.face = Math.cos(aim) >= 0 ? 1 : -1;
    p.cd -= dt;
    const cd = env.vsBot && s === 0 && env.cheats.rapid ? 0.07
        : env.vsBot && s === 1 ? env.diff.cd : FIRE_CD;
    if (inp.f && p.cd <= 0 && !p.dead) {
        p.cd = cd; p.recoil = 0.1;
        const dmg = env.vsBot && s === 0 && env.cheats.oneshot ? 99 : B_DMG;
        const mx = p.x + Math.cos(aim) * 30, my = p.y - 36 - Math.sin(aim) * 30;
        st.bullets.push({ id: ++st.bId, x: mx, y: my, vx: Math.cos(aim) * B_SPD, vy: -Math.sin(aim) * B_SPD, o: s, d: dmg });
        if (st.bullets.length > 40) st.bullets.shift();
        pushEv(st, { k: "shot", x: mx, y: my, seat: s });
    }
}
function hurt(st, s, d, from, env, x, y) {
    if (st.phase !== "play") return;
    const p = st.players[s];
    if (p.dead) return;
    if (env.vsBot && s === 0 && env.cheats.god) { pushEv(st, { k: "shield", x: x, y: y }); return; }
    p.hp = Math.max(0, p.hp - d);
    p.hurt = 0.3;
    st.score[from] += d;
    pushEv(st, { k: "hit", x: x, y: y, seat: s, d: d });
    if (p.hp <= 0) {
        p.dead = true; p.deadT = 0;
        pushEv(st, { k: "death", x: p.x, y: p.y - 30, seat: s });
        resolveRound(st, 1 - s);
    }
}
function resolveRound(st, winner) {
    if (st.phase !== "play") return;
    if (winner === null) pushEv(st, { k: "draw" });
    else {
        st.wins[winner]++;
        st.score[winner] += 100 + Math.ceil(st.players[winner].hp);
        pushEv(st, { k: "ko", seat: winner });
    }
    st.phase = "roundEnd"; st.t = 2.5;
}
function stepBullets(st, dt, env, canHurt) {
    const alive = [];
    for (const b of st.bullets) {
        b.x += b.vx * dt; b.y += b.vy * dt;
        let dead = false;
        if (b.x < -20 || b.x > WORLD_W + 20 || b.y > GROUND - 2 || b.y < -60) {
            dead = true;
            if (b.y > GROUND - 2) pushEv(st, { k: "puff", x: b.x, y: GROUND - 3 });
        }
        if (!dead) for (const c of st.arena.crates) {
            if (b.x + B_R > c.x && b.x - B_R < c.x + c.w && b.y + B_R > GROUND - c.h && b.y - B_R < GROUND) {
                dead = true; c.hp -= b.d;
                if (c.hp <= 0) pushEv(st, { k: "break", x: c.x + c.w / 2, y: GROUND - c.h / 2, w: c.w, h: c.h });
                else pushEv(st, { k: "crate", x: b.x, y: b.y });
                break;
            }
        }
        if (!dead && canHurt) for (let s = 0; s < 2; s++) {
            if (s === b.o) continue;
            const p = st.players[s];
            if (p.dead) continue;
            const hitBody =
                Math.hypot(b.x - p.x, b.y - (p.y - 52)) < 8 + B_R ||
                Math.hypot(b.x - p.x, b.y - (p.y - 36)) < 12 + B_R ||
                Math.hypot(b.x - p.x, b.y - (p.y - 14)) < 12 + B_R;
            if (hitBody) { dead = true; hurt(st, s, b.d, b.o, env, b.x, b.y); break; }
        }
        if (!dead) alive.push(b);
    }
    st.bullets = alive;
    st.arena.crates = st.arena.crates.filter(function (c) { return c.hp > 0; });
}
function stepSim(st, ins, dt, env) {
    if (!st || st.phase === "lobby" || st.phase === "matchEnd") return;
    st.tGlobal += dt;
    if (st.phase === "countdown") {
        st.t -= dt;
        for (const p of st.players) settle(st, p, dt);
        if (st.t <= 0) {
            st.phase = "play";
            st.initT = (st.mods || []).indexOf("noInitiative") >= 0 ? 0 : INIT_TIME;
            st.roundT = st.roundTime || ROUND_TIME;
            st.bot.react = env.diff.react;
            if (st.initT > 0) pushEv(st, { k: "first", seat: st.first });
        }
        return;
    }
    if (st.phase === "roundEnd") {
        st.t -= dt;
        for (const p of st.players) settle(st, p, dt);
        stepBullets(st, dt, env, false);
        if (st.t <= 0) {
            if (st.wins[0] >= (st.winTarget || WIN_TARGET) || st.wins[1] >= (st.winTarget || WIN_TARGET)) {
                st.phase = "matchEnd";
                pushEv(st, { k: "match", seat: st.wins[0] > st.wins[1] ? 0 : 1 });
            } else beginRound(st, st.round + 1);
        }
        return;
    }
    /* phase === "play" */
    st.initT = Math.max(0, st.initT - dt);
    st.roundT -= dt;
    let inputs = ins;
    if (env.vsBot) inputs = [ins[0], botThink(st, dt, env)];
    for (let s = 0; s < 2; s++) {
        const p = st.players[s];
        const allowed = st.initT <= 0 || s === st.first;   // giliran awal hasil undian
        let inp = allowed && !p.dead ? inputs[s] || EMPTY_IN : EMPTY_IN;
        if (env.vsBot && s === 0) inp = applyCheats(st, inp, env);
        movePlayer(st, p, s, inp, dt, env);
        p.hurt = Math.max(0, p.hurt - dt);
        p.recoil = Math.max(0, p.recoil - dt);
    }
    stepBullets(st, dt, env, true);
    if (st.phase !== "play") return;
    if (st.roundT <= 0) {
        pushEv(st, { k: "time" });
        const a = st.players[0].hp, b = st.players[1].hp;
        resolveRound(st, a === b ? null : a > b ? 0 : 1);
    }
}

/* ============================ mount ============================ */

const STICKMAN_STYLE = `
[data-ss]{--ss-line:var(--gui-line,#e2e8f0);--ss-ink:var(--gui-ink,#0f172a);--ss-mut:var(--gui-muted,#64748b);--ss-surface:var(--gui-surface,#fff);--ss-surface-soft:var(--gui-surface-soft,#f8fafc)}
/* board-top overlay (z-3), modals (z-4) */
[data-ss] .gui-board-top{z-index:3}
[data-ss] .gui-ov{z-index:4}

/* info chips (board-top overlay) */
[data-ss] .ss-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border:1px solid var(--ss-line);border-radius:99px;background:var(--ss-surface-soft);color:var(--ss-mut);white-space:nowrap;font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
[data-ss] .ss-chip b{color:var(--ss-ink);font-weight:700}
[data-ss] .ss-chip.ss-time b{font-size:13px}
[data-ss] .ss-chip.ss-time.hot b{color:#e11d48}
[data-ss] .ss-pcard{max-width:200px;min-width:0}
[data-ss] .ss-pcard b[data-name]{max-width:76px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[data-ss] .ss-dot{width:9px;height:9px;border-radius:50%;flex:none}
[data-ss] .ss-pcard[data-seat="0"] .ss-dot{background:#2563eb}
[data-ss] .ss-pcard[data-seat="1"] .ss-dot{background:#e11d48}
[data-ss] .ss-you{font-size:8px;font-weight:700;letter-spacing:.06em;background:#eff6ff;color:#2563eb;border-radius:4px;padding:1px 4px;flex:none}
[data-ss] .ss-hpbar{display:inline-block;width:42px;height:7px;background:#e2e8f0;border-radius:99px;overflow:hidden;flex:none}
[data-ss] .ss-hpbar i{display:block;height:100%;width:100%;border-radius:99px;transition:width .18s ease}
[data-ss] .ss-pcard[data-seat="0"] .ss-hpbar i{background:#2563eb}
[data-ss] .ss-pcard[data-seat="1"] .ss-hpbar i{background:#e11d48}
[data-ss] .ss-hpbar i.low{background:#f59e0b!important;animation:ssPulse .6s infinite alternate}
[data-ss] .ss-pips{display:inline-flex;gap:3px;align-items:center}
[data-ss] .ss-pips i{width:6px;height:6px;border-radius:50%;background:#e2e8f0}
[data-ss] .ss-pcard[data-seat="0"] .ss-pips i.on{background:#2563eb}
[data-ss] .ss-pcard[data-seat="1"] .ss-pips i.on{background:#e11d48}
[data-ss] .ss-picon{display:inline-flex}

/* board visuals */
[data-ss] .ss-svg{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair;user-select:none;-webkit-user-select:none}
[data-ss] .ss-svg text{font-family:inherit}
[data-ss] .ss-vignette{position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 60px 18px rgba(225,29,72,.55)}
[data-ss] .ss-count{position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;align-items:center;justify-content:center;pointer-events:none;line-height:1.1;z-index:1}
[data-ss] .ss-count b{font-size:76px;font-weight:800;color:var(--ss-ink);animation:ssPop .8s ease infinite;text-shadow:0 2px 0 #fff}
[data-ss] .ss-count span{font-size:12px;color:var(--ss-mut);background:rgba(255,255,255,.9);padding:3px 10px;border-radius:99px;border:1px solid var(--ss-line)}
[data-ss] .ss-init{position:absolute;top:52px;left:50%;transform:translateX(-50%);background:#fff;border:1px solid var(--ss-line);color:var(--ss-ink);font-size:12px;font-weight:600;padding:4px 12px;border-radius:99px;pointer-events:none;box-shadow:0 2px 8px rgba(15,23,42,.08);line-height:1.4;white-space:nowrap;z-index:1}
[data-ss] .ss-banner{position:absolute;top:38%;left:50%;transform:translate(-50%,-50%);pointer-events:none;font-size:26px;font-weight:800;color:var(--ss-ink);background:rgba(255,255,255,.93);border:1px solid var(--ss-line);padding:8px 22px;border-radius:14px;box-shadow:0 8px 24px rgba(15,23,42,.12);white-space:nowrap;line-height:1.3;z-index:1}
[data-ss] .ss-banner.show{animation:ssBanner 1.5s ease forwards}

/* overlay content helpers */
[data-ss] .ss-ovsub{margin:0 0 10px;font-size:13px;color:var(--ss-mut)}
[data-ss] .ss-quick{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-bottom:12px}
[data-ss] .ss-quick span{font-size:11px;background:var(--ss-surface-soft);border:1px solid var(--ss-line);border-radius:99px;padding:3px 9px;color:#475569}
[data-ss] .ss-best{font-size:12px;color:var(--ss-mut);margin:10px 0 0}
[data-ss] .ss-wait{font-size:12.5px;color:#2563eb;margin:10px 0 0;animation:ssPulse .8s infinite alternate}

/* touch pad */
[data-ss] .ss-touch{display:none;justify-content:space-between;gap:10px;align-items:center;flex:none}
[data-ss] .ss-touch.force{display:flex}
@media (pointer:coarse),(max-width:760px){[data-ss] .ss-touch{display:flex}}
[data-ss] .ss-tcluster{display:flex;gap:10px}
[data-ss] .ss-tbtn{width:58px;height:58px;border-radius:50%;border:1px solid #cbd5e1;background:#fff;font-size:20px;color:var(--ss-ink);display:grid;place-items:center;touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer;box-shadow:0 2px 6px rgba(15,23,42,.06);font-family:inherit;padding:0;min-width:44px;min-height:44px}
[data-ss] .ss-tbtn:active{background:#eff6ff;border-color:#2563eb;transform:scale(.94)}
[data-ss] .ss-tfire{width:72px;height:72px;background:#e11d48;border-color:#e11d48;color:#fff;font-size:26px}
[data-ss] .ss-tfire:active{background:#be123c;border-color:#be123c}

@keyframes ssBanner{0%{opacity:0;transform:translate(-50%,-50%) scale(.7)}12%{opacity:1;transform:translate(-50%,-50%) scale(1.06)}20%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(.96)}}
@keyframes ssPop{0%{transform:scale(.82)}30%{transform:scale(1.08)}100%{transform:scale(1)}}
@keyframes ssPulse{from{opacity:1}to{opacity:.5}}

@media (max-width:640px){
  [data-ss] .ss-banner{font-size:17px;padding:6px 14px}
  [data-ss] .ss-count b{font-size:56px}
  [data-ss] .ss-init{top:46px;font-size:11px;padding:3px 10px}
  [data-ss] .gui-board-top .gui-info .ss-chip[data-modelabel],
  [data-ss] .gui-board-top .gui-info .ss-chip[data-status],
  [data-ss] .gui-board-top .gui-info .ss-you,
  [data-ss] .gui-board-top .gui-info .ss-pips{display:none}
}
@media (prefers-reduced-motion:reduce){[data-ss] *{animation:none!important;transition:none!important}}
`;

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;   // indeks koneksi: 0 host, 1 guest
    let roomData = (room && room.room) || null;
    let state = null;
    let destroyed = false;
    const unsubs = [];
    const uid = Math.random().toString(36).slice(2, 8);

    const cheats = { god: false, rapid: false, oneshot: false, speed: false, slowbot: false, aimbot: false, trigger: false };
    let cheatUsed = false;
    let guestIn = Object.assign({}, EMPTY_IN);
    migrateLegacyProgress();
    const campaign = loadCampaign();
    let currentLevel = campaign.unlocked;
    let best = campaign.bestScore || 0;
    try { best = Math.max(best, parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0); } catch (e) { }

    /* ---------- state klien (efek, kamera, jaringan) ---------- */
    let cam = 0, shake = 0, hurtFlash = 0, cloudT = 0;
    let fx = [], bannerQueue = [], bannerT = 0;
    let lastEv = 0, matchSeen = null, staticSeed = null, lastPhase = null, bestSavedMatch = null;
    let dispP = [null, null], dispB = new Map();
    let helpOpen = false, cheatsOpen = false, paused = false, pauseAt = 0;
    const flags = { kl: 0, kr: 0, kj: 0, kf: 0, bl: 0, br: 0, bj: 0, bf: 0, boardF: 0 };
    let manualAim = null, aimUntil = 0;
    const net = { snap: null, at: 0, round: -1 };
    let lastPub = 0, lastPubPhase = "", lastSentKey = "", lastSentAt = 0;
    let raf = null, lastT = 0, acc = 0;
    const clouds = [];

    /* panduan internal: tampil sekali per perangkat, bisa dibuka lagi dengan H */
    const HELP_KEY = "stickmanShooterHelpSeen";
    let seenHelp = true;
    try { seenHelp = localStorage.getItem(HELP_KEY) === "1"; } catch (e) { }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem(HELP_KEY, "1"); } catch (e) { /* disimpan terblokir */ }
    }

    function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    function setText(el, txt) { if (el && el.__t !== txt) { el.__t = txt; el.textContent = txt; } }
    function localSeat() { const st = state || net.snap; return st ? st.seatMap[playerIndex] : playerIndex; }
    function canStart() { return !online || room.isHost; }
    function cheatsActive() { return Object.keys(cheats).some(function (k) { return cheats[k]; }); }
    function nameOf(seat) {
        if (!online) return seat === 0 ? (playerName || "Kamu") : "Bot";
        const st = state || net.snap;
        const conn = st ? st.seatMap.indexOf(seat) : seat;
        if (conn === playerIndex) return playerName || "Kamu";
        const ps = roomData && roomData.players;
        const n = ps && ps[conn] && (ps[conn].name || ps[conn].displayName);
        return n || (conn === 0 ? "Host" : "Teman");
    }
    function resetClientFx() {
        fx = []; bannerQueue = []; bannerT = 0; lastEv = 0; staticSeed = null; lastPhase = null;
        dispP = [null, null]; dispB.clear(); shake = 0; hurtFlash = 0; acc = 0;
        cam = clamp(SPAWN[localSeat()] - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    }

    /* ---------- jaringan (host-authoritative) ---------- */
    function sanitizeIn(o) {
        o = o || {};
        let aim = null;
        if (typeof o.aim === "number" && isFinite(o.aim)) aim = Math.max(-3.2, Math.min(3.2, o.aim));
        return { l: o.l ? 1 : 0, r: o.r ? 1 : 0, j: o.j ? 1 : 0, f: o.f ? 1 : 0, aim: aim };
    }
    function publish(force) {
        if (!online || !room.isHost || !state) return;
        const now = performance.now();
        if (!force && now - lastPub < 100) return;   // ~10 snapshot/detik, hemat bandwidth
        lastPub = now;
        try {
            const p = room.publishState(JSON.parse(JSON.stringify(state)));
            if (p && p.catch) p.catch(console.warn);
        } catch (err) { console.warn(err); }
    }
    function startMatch(levelNum) {
        if (!online) currentLevel = Math.max(1, (levelNum | 0) || currentLevel || 1);
        cheatUsed = false;
        // posisi pemain diacak saat multiplayer (host bisa kiri atau kanan)
        const seatMap = online ? (Math.random() < 0.5 ? [0, 1] : [1, 0]) : [0, 1];
        state = newMatch(seatMap, online ? 0 : currentLevel);
        matchSeen = state.matchId;
        beginRound(state, 1);
        resetClientFx();
        publish(true);
    }
    function cheatCmd(cmd) {
        if (!state || state.phase !== "play") return;
        cheatUsed = true;
        const env = { vsBot: true, cheats: cheats, diff: diffFor(state.round, state.level || 0) };
        if (cmd === "heal") {
            state.players[0].hp = 100;
            pushEv(state, { k: "heal", x: state.players[0].x, y: state.players[0].y - 40 });
        } else if (cmd === "win") {
            hurt(state, 1, 999, 0, env, state.players[1].x, state.players[1].y - 36);
        }
    }
    function applyAction(action, actor) {
        if (destroyed || !state || !action) return;
        if (action.type === "input") { if (online && actor === 1) guestIn = sanitizeIn(action.in); return; }
        if (action.type === "start") { if (actor === 0) startMatch(); return; }
        if (action.type === "cheatcmd") { if (!online && actor === 0) cheatCmd(action.cmd); return; }
    }
    function submitAction(action) {
        if (online && !room.isHost) {
            try { const p = room.sendAction(action); if (p && p.catch) p.catch(console.warn); } catch (err) { console.warn(err); }
            return;
        }
        applyAction(action, playerIndex);
    }
    function receive(s) {
        if (!s || !s.players || !s.arena) return;
        // normalisasi (Firebase bisa menghilangkan array kosong)
        s.bullets = s.bullets || [];
        s.ev = s.ev || [];
        s.wins = s.wins || [0, 0];
        s.score = s.score || [0, 0];
        s.seatMap = s.seatMap || [0, 1];
        s.arena.crates = s.arena.crates || [];
        s.winTarget = s.winTarget || WIN_TARGET;
        s.roundTime = s.roundTime || ROUND_TIME;
        s.level = s.level || 0;
        s.mods = s.mods || [];
        s.playerHp = s.playerHp || 100;
        const isNew = s.matchId !== matchSeen;
        const newRound = s.round !== net.round;
        net.snap = s; net.at = performance.now(); net.round = s.round;
        if (isNew) { matchSeen = s.matchId; resetClientFx(); }
        else if (newRound) { dispP = [null, null]; dispB.clear(); }
        ingest(s);
    }
    function guestView(now) {
        const s = net.snap;
        if (!s) return null;
        const age = Math.min(0.25, (now - net.at) / 1000);
        const v = Object.assign({}, s);
        v.players = s.players.map(function (p) {
            const qp = Object.assign({}, p);
            if (s.phase === "play" && !p.dead) {
                qp.x = clamp(p.x + p.vx * age, 30, WORLD_W - 30);
                if (!p.onGround) qp.y = Math.min(GROUND, p.y + p.vy * age + 0.5 * GRAV * age * age);
            }
            if (p.dead) qp.deadT = p.deadT + age;
            return qp;
        });
        v.bullets = s.bullets.map(function (b) { return Object.assign({}, b, { x: b.x + b.vx * age, y: b.y + b.vy * age }); });
        if (s.phase === "countdown" || s.phase === "roundEnd") v.t = Math.max(0, s.t - age);
        if (s.phase === "play") { v.initT = Math.max(0, s.initT - age); v.roundT = Math.max(0, s.roundT - age); }
        return v;
    }
    function maybeSendInput(now) {
        const inp = composeLocal(now);
        const key = "" + inp.l + inp.r + inp.j + inp.f + "|" + (inp.aim === null ? "a" : inp.aim);
        const discrete = key.slice(0, 4) !== lastSentKey.slice(0, 4);
        if ((key !== lastSentKey && (discrete || now - lastSentAt > 60)) || now - lastSentAt > 600) {
            lastSentKey = key; lastSentAt = now;
            try { const p = room.sendAction({ type: "input", in: inp }); if (p && p.catch) p.catch(console.warn); } catch (err) { console.warn(err); }
        }
    }

    /* ---------- efek visual (partikel, banner, guncangan) ---------- */
    function burst(x, y, c, n, spd, life) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, v = spd * (0.4 + Math.random() * 0.6);
            fx.push({ s: "c", x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 500, t: 0, life: life, r: 2 + Math.random() * 2.5, c: c });
        }
    }
    function dust(x, y, n) {
        for (let i = 0; i < n; i++) {
            fx.push({ s: "c", x: x + (Math.random() - 0.5) * 14, y: y - 2, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 50, g: 120, t: 0, life: 0.4, r: 2.5 + Math.random() * 2, c: "#cbd5e1" });
        }
    }
    function debris(x, y, n) {
        for (let i = 0; i < n; i++) {
            fx.push({ s: "r", x: x, y: y, vx: (Math.random() - 0.5) * 260, vy: -120 - Math.random() * 180, g: 800, t: 0, life: 0.7, r: 2.5 + Math.random() * 3, c: Math.random() < 0.5 ? "#94a3b8" : "#cbd5e1" });
        }
    }
    function dmgText(x, y, d, c) {
        fx.push({ s: "t", x: x, y: y - 14, vx: (Math.random() - 0.5) * 20, vy: -70, g: 0, t: 0, life: 0.7, r: 13, c: c, txt: "-" + d });
    }
    function confetti(x, y) {
        const cols = ["#2563eb", "#f59e0b", "#22c55e", "#e11d48", "#a855f7"];
        for (let i = 0; i < 40; i++) {
            fx.push({ s: "r", x: x, y: y, vx: (Math.random() - 0.5) * 420, vy: -200 - Math.random() * 260, g: 600, t: 0, life: 1.2, r: 2.5 + Math.random() * 3, c: cols[(Math.random() * cols.length) | 0] });
        }
    }
    function showBanner(text) { bannerQueue.push(text); }
    function tickBanners(dt) {
        if (bannerT > 0) {
            bannerT -= dt;
            if (bannerT <= 0) bannerEl.hidden = true;
        }
        if (bannerT <= 0 && bannerQueue.length) {
            bannerEl.textContent = bannerQueue.shift();
            bannerEl.hidden = false;
            bannerEl.classList.remove("show");
            void bannerEl.offsetWidth;
            bannerEl.classList.add("show");
            bannerT = 1.5;
        }
    }
    function ingest(st) {
        const me = localSeat();
        for (const ev of st.ev) {
            if (ev.i <= lastEv) continue;
            lastEv = ev.i;
            switch (ev.k) {
                case "shot": burst(ev.x, ev.y, "#fbbf24", 3, 70, 0.16); break;
                case "hit":
                    burst(ev.x, ev.y, SEAT_LIGHT[ev.seat], 8, 170, 0.35);
                    dmgText(ev.x, ev.y, ev.d, "#ef4444");
                    if (ev.seat === me) { shake = 7; hurtFlash = 0.35; } else shake = Math.max(shake, 2);
                    break;
                case "shield": burst(ev.x, ev.y, "#22d3ee", 8, 140, 0.3); break;
                case "crate": burst(ev.x, ev.y, "#94a3b8", 4, 110, 0.25); break;
                case "break": debris(ev.x, ev.y, 12); shake = Math.max(shake, 3); break;
                case "puff": dust(ev.x, ev.y, 2); break;
                case "jump": dust(ev.x, ev.y, 3); break;
                case "land": dust(ev.x, ev.y, 4); break;
                case "death": burst(ev.x, ev.y, SEAT_LIGHT[ev.seat], 22, 250, 0.6); shake = 10; break;
                case "heal": burst(ev.x, ev.y, "#4ade80", 12, 130, 0.5); dmgText(ev.x, ev.y, "HP", "#22c55e"); break;
                case "round": showBanner("Ronde " + ev.n); break;
                case "first": showBanner("⚡ " + nameOf(ev.seat) + " jalan duluan!"); break;
                case "ko": showBanner("KO! " + nameOf(ev.seat) + " menang ronde"); break;
                case "time": showBanner("⏱ Waktu habis!"); break;
                case "draw": showBanner("🤝 Seri — ronde diulang"); break;
                case "match": if (ev.seat === me) confetti(st.players[me].x, st.players[me].y - 60); break;
            }
        }
    }

    /* ---------- UI (desain minimalis, layout: HUD -> arena -> kontrol) ---------- */
    /* ---------- UI (UI kit) ---------- */
    const shell = createGameShell(root, {
      prefix: "ss",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["wave", "hp"],
        /* Tidak ada data-hud lama untuk skor/level: LEVEL = nomor ronde,
           SCORE = skor kursi lokal, BEST = best tersimpan (data-hudbest). */
        keys: { level: "level", score: "score", best: "best" },
        keyAttrs: { best: " data-hudbest" },
        values: { level: 1, score: 0, best },
      },
      info: [
        { raw: '<span class="ss-chip" data-modelabel>VS BOT</span>' },
        { raw: '<span class="ss-chip ss-time">⏱ <b data-timer>60</b></span>' },
        { raw: '<span class="ss-chip ss-pcard" data-pcard="0" data-seat="0"><i class="ss-dot"></i><b data-name="0">Kamu</b><span class="ss-you" data-you="0">KAMU</span><span class="ss-hpbar"><i data-hp="0"></i></span><span class="ss-pips" data-pips="0"></span><b data-score="0">0</b></span>' },
        { raw: '<span class="ss-chip ss-pcard" data-pcard="1" data-seat="1"><i class="ss-dot"></i><b data-name="1">Bot</b><span class="ss-you" data-you="1" hidden>KAMU</span><span class="ss-hpbar"><i data-hp="1"></i></span><span class="ss-pips" data-pips="1"></span><b data-score="1">0</b></span>' },
        { raw: '<span class="ss-chip" data-status>Siap</span>' },
      ],
      controls: [
        { icon: "gamepad2", label: "Pad", attrs: ' data-pad aria-label="Virtual pad" title="Virtual pad"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", `
            <svg class="ss-svg" viewBox="0 0 960 420" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Arena duel stickman side-scrolling">
              <defs><linearGradient id="ssSky${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8fafc"/><stop offset="1" stop-color="#e8eef5"/></linearGradient></defs>
              <rect x="0" y="0" width="960" height="420" fill="url(#ssSky${uid})"/>
              <circle cx="858" cy="64" r="26" fill="#fde68a" opacity="0.9"/>
              <g data-g="clouds"></g><g data-g="far"></g><g data-g="near"></g>
              <g data-g="world"><g data-g="static"></g><g data-g="crates"></g><g data-g="dyn"></g><g data-g="fx"></g></g>
              <g data-g="edge"></g>
            </svg>`);
          mk("div", { class: "ss-vignette", "data-vig": "" }, board);
          mk("div", { class: "ss-count", "data-count": "", hidden: "" }, board);
          mk("div", { class: "ss-init", "data-init": "", hidden: "" }, board);
          mk("div", { class: "ss-banner", "data-banner": "", hidden: "" }, board);
          return {};
        },
      },
      overlays: {
        lobby: {
          title: "Stickman Shooter",
          body: '<p class="ss-ovsub" data-lobbyinfo></p><div class="ss-quick"><span>Bidik otomatis</span><span>Peti = tameng</span><span>Kampanye 100 level</span><span>Endless 101+</span></div><p class="ss-best">Level terbaik: <b data-bestlevel>0</b> · Skor terbaik: <b data-best>0</b></p><p class="ss-wait" data-wait hidden>Menunggu host memulai…</p>',
          primary: "Mulai duel", primaryAction: "start",
        },
        end: {
          title: '<span data-endtitle>Selesai</span>',
          body: '<p class="ss-ovsub" data-endinfo></p><p class="ss-best" data-endbest></p><p class="ss-wait" data-wait2 hidden>Menunggu host memulai ulang…</p>',
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="rematch">Main lagi</button><button class="gui-btn" type="button" data-exit>Keluar</button></div></div>',
        },
        help: {
          title: "Cara Main",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Tujuan", items: [
              "Habiskan 100 HP lawan dan menangkan ronde sesuai target level (1-3 ronde).",
              "Kampanye 100 level handcrafted; setelah itu endless 101+ dengan arena generator.",
              "Waktu ronde terbatas — jika habis, HP terbanyak menang; seri berarti ronde diulang.",
            ] },
            { title: "Kontrol", items: [
              '<span class="gui-kbd">A</span>/<span class="gui-kbd">D</span> atau arrows · Lompat: <span class="gui-kbd">W</span>/<span class="gui-kbd">↑</span> · Tembak: tahan <span class="gui-kbd">Spasi</span> atau klik/tahan di arena.',
              "Bidik otomatis: tembakan selalu mengarah ke lawan. Gerakkan mouse di arena untuk bidik manual sesaat.",
              "Mobile: gunakan tombol virtual di bawah arena (tombol Pad di HUD untuk menampilkannya di desktop).",
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">R</span> mengulang.',
            ] },
            { title: "Aturan", items: [
              "Peti: menahan peluru dan bisa hancur. Lompati peti tinggi lalu tembak dari udara.",
              "Giliran awal: tiap ronde diundi acak siapa yang boleh bergerak duluan selama 1,3 detik.",
              "Kampanye: menang membuka level berikutnya; progres tersimpan otomatis.",
              "Multiplayer: posisi kiri/kanan diacak saat pertandingan dimulai.",
              "Cheat: tombol Cheats (atau C) saat latihan vs Bot; nonaktif di multiplayer dan tidak menyimpan progres kampanye.",
            ] },
          ],
          note: "Tekan H untuk membuka panduan",
          primary: "Mengerti!", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheat",
          closeLabel: "Close", closeAction: "cheats-close",
          toggles: [
            { key: "cheat", value: "god", label: "Kebal (God Mode)" },
            { key: "cheat", value: "rapid", label: "Tembak cepat" },
            { key: "cheat", value: "oneshot", label: "Sekali tembak KO" },
            { key: "cheat", value: "speed", label: "Lari kencang" },
            { key: "cheat", value: "slowbot", label: "Bot lamban" },
            { key: "cheat", value: "aimbot", label: "Aimbot prediksi" },
            { key: "cheat", value: "trigger", label: "Auto-tembak" },
          ],
          cardActions: [
            { key: "cheatcmd", value: "heal", label: "Pulihkan HP" },
            { key: "cheatcmd", value: "win", label: "Menangkan ronde" },
          ],
          note: "Khusus latihan vs Bot · progres kampanye tidak disimpan saat cheat aktif",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
      },
      pad: {
        build(padEl, { mk }) {
          padEl.setAttribute("data-touch", "");
          const pad = mk("div", { class: "ss-touch" }, padEl);
          const c1 = mk("div", { class: "ss-tcluster" }, pad);
          for (const [k, label, text] of [["l", "Gerak kiri", "◀"], ["r", "Gerak kanan", "▶"]]) mk("button", { class: "ss-tbtn", type: "button", "data-k": k, "aria-label": label, text }, c1);
          const c2 = mk("div", { class: "ss-tcluster" }, pad);
          mk("button", { class: "ss-tbtn", type: "button", "data-k": "j", "aria-label": "Lompat", text: "↟" }, c2);
          mk("button", { class: "ss-tbtn ss-tfire", type: "button", "data-k": "f", "aria-label": "Tembak", text: "●" }, c2);
        },
      },
    });

    /* ---------- referensi elemen ---------- */
    const styleEl = document.createElement("style");
    styleEl.setAttribute("data-ss-style", "");
    styleEl.textContent = STICKMAN_STYLE;
    root.prepend(styleEl);

    const q = function (s) { return root.querySelector(s); };
    /* UI-kit alias: standar tombol memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelector("[data-resume]")?.setAttribute("data-pause-resume", "");
    const pb0 = q("[data-pause]");
    if (pb0 && pb0.querySelector("svg")) {
        const ico = document.createElement("span");
        ico.className = "ss-picon";
        pb0.querySelector("svg").replaceWith(ico);
    }
    const svg = q(".ss-svg");
    const board = q("[data-board]");
    const cloudsG = q('[data-g="clouds"]'), farG = q('[data-g="far"]'), nearG = q('[data-g="near"]');
    const worldG = q('[data-g="world"]'), staticG = q('[data-g="static"]'), cratesG = q('[data-g="crates"]');
    const dynG = q('[data-g="dyn"]'), fxG = q('[data-g="fx"]'), edgeG = q('[data-g="edge"]');
    const ovLobby = q('[data-ov="lobby"]'), ovEnd = q('[data-ov="end"]');
    const ovHelp = q('[data-ov="help"]'), ovCheat = q('[data-ov="cheats"]'), ovPause = q('[data-ov="pause"]');
    const bannerEl = q("[data-banner]"), countEl = q("[data-count]"), initEl = q("[data-init]"), vigEl = q("[data-vig]");
    const touchEl = q("[data-touch]"), cheatBtn = q("[data-cheats]");
    const pauseBtn = q("[data-pause]"), pauseIcon = q(".ss-picon"), restartBtn = q("[data-restart]");
    const hud = {
        status: q("[data-status]"), levelHud: q('[data-hud="level"]'), scoreHud: q('[data-hud="score"]'), timer: q("[data-timer]"), mode: q("[data-modelabel]"),
        cards: [q('[data-pcard="0"]'), q('[data-pcard="1"]')],
        names: [q('[data-name="0"]'), q('[data-name="1"]')],
        you: [q('[data-you="0"]'), q('[data-you="1"]')],
        hp: [q('[data-hp="0"]'), q('[data-hp="1"]')],
        pips: [q('[data-pips="0"]'), q('[data-pips="1"]')],
        score: [q('[data-score="0"]'), q('[data-score="1"]')],
        lobbyinfo: q("[data-lobbyinfo]"), wait: q("[data-wait]"), wait2: q("[data-wait2]"),
        best: q("[data-best]"), bestLevel: q("[data-bestlevel]"), bestHud: q("[data-hudbest] b"), endtitle: q("[data-endtitle]"), endinfo: q("[data-endinfo]"), endbest: q("[data-endbest]"),
        startBtn: q('[data-act="start"]'), rematchBtn: q('[data-act="rematch"]'),
    };
    const SEAT_FILL = ["#2563eb", "#e11d48"];
    const SEAT_STROKE = ["#1d4ed8", "#be123c"];
    const SEAT_LIGHT = ["#60a5fa", "#fb7185"];
    const SEAT_NAME = ["Biru", "Merah"];

    /* ---------- rendering SVG ---------- */
    function buildClouds() {
        let s = "";
        for (let i = 0; i < 6; i++) {
            clouds.push({ base: Math.random() * 1200, y: 26 + Math.random() * 100, sc: 0.6 + Math.random() * 0.8, v: 6 + Math.random() * 10 });
            s += '<g opacity="0.85"><ellipse cx="0" cy="0" rx="34" ry="13" fill="#fff"/><ellipse cx="22" cy="-7" rx="22" ry="11" fill="#fff"/><ellipse cx="-24" cy="-5" rx="18" ry="9" fill="#fff"/></g>';
        }
        cloudsG.innerHTML = s;
    }
    function hillPath(r, width, minH, maxH) {
        let d = "M0 " + GROUND;
        for (let x = 0; x <= width; x += 140) {
            d += " L" + x + " " + (GROUND - minH - r() * (maxH - minH)).toFixed(0);
        }
        d += " L" + width + " " + GROUND + " Z";
        return d;
    }
    function buildStatic(arena) {
        staticSeed = arena.seed;
        let s = '<rect x="0" y="' + GROUND + '" width="' + WORLD_W + '" height="' + (VIEW_H - GROUND) + '" fill="#dfe7f0"/>';
        s += '<line x1="0" y1="' + GROUND + '" x2="' + WORLD_W + '" y2="' + GROUND + '" stroke="#94a3b8" stroke-width="2"/>';
        for (let x = 160; x < WORLD_W; x += 160) {
            s += '<line x1="' + x + '" y1="' + (GROUND + 9) + '" x2="' + x + '" y2="' + (GROUND + 15) + '" stroke="#b6c2d2" stroke-width="2"/>';
        }
        for (let i = 0; i < 2; i++) {
            s += '<rect x="' + (SPAWN[i] - 26) + '" y="' + (GROUND - 3) + '" width="52" height="6" rx="3" fill="' + SEAT_LIGHT[i] + '" opacity="0.8"/>';
        }
        staticG.innerHTML = s;
        const r1 = rng(arena.seed + 11), r2 = rng(arena.seed + 23);
        farG.innerHTML = '<path d="' + hillPath(r1, WORLD_W * 0.25 + VIEW_W + 240, 60, 150) + '" fill="#e7edf4"/>';
        nearG.innerHTML = '<path d="' + hillPath(r2, WORLD_W * 0.5 + VIEW_W + 240, 26, 88) + '" fill="#dbe3ee"/>';
    }
    function drawPlayer(view, p, seat, x, y) {
        const stroke = p.hurt > 0 ? "#ef4444" : SEAT_STROKE[seat];
        const frozen = view.phase === "play" && view.initT > 0 && seat !== view.first && !p.dead;
        const rot = p.dead ? Math.min(90, p.deadT * 220) * (p.face || 1) : 0;
        const op = p.dead ? 0.85 : frozen ? 0.55 : 1;
        let s = '<g transform="translate(' + x.toFixed(1) + "," + y.toFixed(1) + ") rotate(" + rot.toFixed(1) + ')" opacity="' + op + '">';
        s += '<g stroke="' + stroke + '" stroke-width="2.6" fill="none" stroke-linecap="round">';
        s += '<circle cx="0" cy="-50" r="8" fill="#fff"/>';
        s += '<circle cx="' + (p.face * 3) + '" cy="-52" r="1.6" fill="' + stroke + '" stroke="none"/>';
        s += '<path d="M0 -42V-20"/>';
        if (!p.onGround && !p.dead) {
            s += '<path d="M0 -20l-7 14"/><path d="M0 -20l8 10"/>';
        } else {
            const sw = Math.abs(p.vx) > 1 && p.onGround ? Math.sin(p.walk) * 6 : 0;
            s += '<path d="M0 -20l' + (-7 + sw).toFixed(1) + ' 20"/><path d="M0 -20l' + (7 - sw).toFixed(1) + ' 20"/>';
        }
        s += '<path d="M0 -36l' + (-p.face * 7) + ' 8"/>';
        const ca = Math.cos(p.aim), sa = -Math.sin(p.aim);
        const gl = 26 - 60 * p.recoil;
        s += '<path d="M0 -36L' + (ca * 12).toFixed(1) + " " + (-36 + sa * 12).toFixed(1) + '"/>';
        s += '<path d="M' + (ca * 12).toFixed(1) + " " + (-36 + sa * 12).toFixed(1) + "L" + (ca * gl).toFixed(1) + " " + (-36 + sa * gl).toFixed(1) + '" stroke="#334155" stroke-width="4.5"/>';
        if (p.recoil > 0.055) {
            s += '<circle cx="' + (ca * 32).toFixed(1) + '" cy="' + (-36 + sa * 32).toFixed(1) + '" r="4" fill="#fbbf24" stroke="none" opacity="' + (p.recoil / 0.1).toFixed(2) + '"/>';
        }
        s += "</g>";
        if (!p.dead) {
            s += '<rect x="-15" y="-70" width="30" height="3.5" rx="1.75" fill="#e2e8f0"/>';
            s += '<rect x="-15" y="-70" width="' + ((30 * p.hp) / 100).toFixed(1) + '" height="3.5" rx="1.75" fill="' + SEAT_FILL[seat] + '"/>';
            s += '<text x="0" y="-77" text-anchor="middle" font-size="10" fill="#64748b">' + esc(nameOf(seat)) + (seat === localSeat() ? " ★" : "") + "</text>";
            if (frozen) s += '<text x="0" y="-90" text-anchor="middle" font-size="12">🔒</text>';
        }
        s += "</g>";
        return s;
    }
    function render(view, dt, now) {
        const isGuest = online && !room.isHost;
        const meSeat = localSeat();
        const dp = [];
        for (let s = 0; s < 2; s++) {
            const p = view.players[s];
            if (isGuest) {
                if (!dispP[s]) dispP[s] = { x: p.x, y: p.y };
                const k = 1 - Math.exp(-dt * 14);
                dispP[s].x += (p.x - dispP[s].x) * k;
                dispP[s].y += (p.y - dispP[s].y) * k;
                dp.push(dispP[s]);
            } else { dispP[s] = { x: p.x, y: p.y }; dp.push(dispP[s]); }
        }
        const db = [];
        if (isGuest) {
            const seen = new Set();
            const k = 1 - Math.exp(-dt * 20);
            for (const b of view.bullets) {
                seen.add(b.id);
                let e = dispB.get(b.id);
                if (!e) { e = { x: b.x, y: b.y }; dispB.set(b.id, e); }
                else { e.x += (b.x - e.x) * k; e.y += (b.y - e.y) * k; }
                db.push({ x: e.x, y: e.y, vx: b.vx, vy: b.vy, o: b.o });
            }
            for (const id of Array.from(dispB.keys())) if (!seen.has(id)) dispB.delete(id);
        } else {
            for (const b of view.bullets) db.push(b);
        }
        const target = clamp(dp[meSeat].x + view.players[meSeat].face * 90 - VIEW_W / 2, 0, WORLD_W - VIEW_W);
        cam += (target - cam) * (1 - Math.exp(-dt * 6));
        shake = Math.max(0, shake - dt * 26);
        const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake * 0.6;
        worldG.setAttribute("transform", "translate(" + (-cam + sx).toFixed(1) + "," + sy.toFixed(1) + ")");
        farG.setAttribute("transform", "translate(" + (-cam * 0.25 + sx * 0.4).toFixed(1) + "," + (sy * 0.3).toFixed(1) + ")");
        nearG.setAttribute("transform", "translate(" + (-cam * 0.5 + sx * 0.6).toFixed(1) + "," + (sy * 0.5).toFixed(1) + ")");
        cloudT += dt;
        const cg = cloudsG.children;
        for (let i = 0; i < clouds.length && i < cg.length; i++) {
            const c = clouds[i];
            const cx = ((c.base + cloudT * c.v) % (VIEW_W + 260)) - 130;
            cg[i].setAttribute("transform", "translate(" + cx.toFixed(1) + "," + c.y.toFixed(1) + ") scale(" + c.sc.toFixed(2) + ")");
        }
        if (staticSeed !== view.arena.seed) buildStatic(view.arena);
        let cs = "";
        for (const c of view.arena.crates) {
            const top = GROUND - c.h;
            cs += '<g><rect x="' + c.x + '" y="' + top + '" width="' + c.w + '" height="' + c.h + '" rx="4" fill="#fff" stroke="#94a3b8" stroke-width="2"/>';
            cs += '<path d="M' + (c.x + 4) + " " + (top + 4) + "L" + (c.x + c.w - 4) + " " + (GROUND - 4) + "M" + (c.x + c.w - 4) + " " + (top + 4) + "L" + (c.x + 4) + " " + (GROUND - 4) + '" stroke="#e2e8f0" stroke-width="2"/>';
            if (c.h === 88) cs += '<line x1="' + c.x + '" y1="' + (top + 44) + '" x2="' + (c.x + c.w) + '" y2="' + (top + 44) + '" stroke="#e2e8f0" stroke-width="2"/>';
            if (c.hp < c.max) {
                const o = (1 - c.hp / c.max).toFixed(2);
                cs += '<path d="M' + (c.x + c.w * 0.3) + " " + (top + 6) + "l6 10l-5 8M" + (c.x + c.w * 0.7) + " " + (top + 12) + 'l-6 12" stroke="#64748b" stroke-width="1.5" fill="none" opacity="' + o + '"/>';
            }
            cs += "</g>";
        }
        cratesG.innerHTML = cs;
        let ds = "";
        const foeSeat = 1 - meSeat;
        ds += drawPlayer(view, view.players[foeSeat], foeSeat, dp[foeSeat].x, dp[foeSeat].y);
        ds += drawPlayer(view, view.players[meSeat], meSeat, dp[meSeat].x, dp[meSeat].y);
        for (const b of db) {
            ds += '<line x1="' + (b.x - b.vx * 0.03).toFixed(1) + '" y1="' + (b.y - b.vy * 0.03).toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '" stroke="' + SEAT_FILL[b.o] + '" stroke-width="3" opacity="0.35" stroke-linecap="round"/>';
            ds += '<circle cx="' + b.x.toFixed(1) + '" cy="' + b.y.toFixed(1) + '" r="4.5" fill="' + SEAT_FILL[b.o] + '"/><circle cx="' + b.x.toFixed(1) + '" cy="' + b.y.toFixed(1) + '" r="2" fill="#fff"/>';
        }
        if (now < aimUntil && manualAim !== null && view.phase === "play" && !view.players[meSeat].dead) {
            const mp = view.players[meSeat];
            const mx = mp.x + Math.cos(manualAim) * 32, my = mp.y - 36 - Math.sin(manualAim) * 32;
            ds += '<line x1="' + mx.toFixed(1) + '" y1="' + my.toFixed(1) + '" x2="' + (mx + Math.cos(manualAim) * 70).toFixed(1) + '" y2="' + (my - Math.sin(manualAim) * 70).toFixed(1) + '" stroke="#64748b" stroke-width="2" stroke-dasharray="3 7" opacity="0.4"/>';
        }
        dynG.innerHTML = ds;
        let fs = "";
        const keep = [];
        for (const f of fx) {
            f.t += dt;
            if (f.t >= f.life) continue;
            f.x += f.vx * dt; f.y += f.vy * dt; f.vy += f.g * dt;
            const o = (1 - f.t / f.life).toFixed(2);
            if (f.s === "c") fs += '<circle cx="' + f.x.toFixed(1) + '" cy="' + f.y.toFixed(1) + '" r="' + f.r + '" fill="' + f.c + '" opacity="' + o + '"/>';
            else if (f.s === "r") fs += '<rect x="' + (f.x - f.r).toFixed(1) + '" y="' + (f.y - f.r).toFixed(1) + '" width="' + f.r * 2 + '" height="' + f.r * 2 + '" fill="' + f.c + '" opacity="' + o + '"/>';
            else fs += '<text x="' + f.x.toFixed(1) + '" y="' + f.y.toFixed(1) + '" font-size="' + f.r + '" font-weight="800" fill="' + f.c + '" stroke="#fff" stroke-width="3" paint-order="stroke" text-anchor="middle" opacity="' + o + '">' + f.txt + "</text>";
            keep.push(f);
        }
        fx = keep;
        fxG.innerHTML = fs;
        let es = "";
        const fp = view.players[foeSeat];
        const scrX = fp.x - cam;
        if ((scrX < 0 || scrX > VIEW_W) && !fp.dead) {
            const ex = scrX < 0 ? 16 : VIEW_W - 16;
            const ey = clamp(fp.y - 36, 40, 330);
            const dir = scrX < 0 ? -1 : 1;
            es += '<g opacity="0.9"><circle cx="' + ex + '" cy="' + ey + '" r="11" fill="#fff" stroke="' + SEAT_FILL[foeSeat] + '" stroke-width="2"/>';
            es += '<path d="M' + (ex - dir * 2) + " " + (ey - 5) + "L" + (ex + dir * 5) + " " + ey + "L" + (ex - dir * 2) + " " + (ey + 5) + '" fill="none" stroke="' + SEAT_FILL[foeSeat] + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>';
        }
        edgeG.innerHTML = es;
        hurtFlash = Math.max(0, hurtFlash - dt);
        vigEl.style.opacity = ((hurtFlash / 0.35) * 0.9).toFixed(2);
        let countKey = "";
        if (view.phase === "countdown") {
            const n = Math.max(1, Math.ceil(view.t / 0.8));
            countKey = "c" + n;
            if (countEl.__k !== countKey) {
                countEl.__k = countKey;
                countEl.innerHTML = "<b>" + n + "</b><span>🪙 mengundi giliran awal&hellip;</span>";
            }
            countEl.hidden = false;
        } else { countEl.hidden = true; countEl.__k = ""; }
        if (view.phase === "play" && view.initT > 0) {
            setText(initEl, "⚡ " + nameOf(view.first) + " jalan duluan!");
            initEl.hidden = false;
        } else initEl.hidden = true;
    }

    /* ---------- HUD & overlay ---------- */
    function updateHud(view) {
        const meSeat = localSeat();
        for (let slot = 0; slot < 2; slot++) {
            const seat = slot === 0 ? meSeat : 1 - meSeat;
            const card = hud.cards[slot];
            if (card.__seat !== seat) { card.__seat = seat; card.setAttribute("data-seat", String(seat)); }
            setText(hud.names[slot], nameOf(seat));
            hud.you[slot].hidden = seat !== meSeat;
            const p = view.players[seat];
            const hp = Math.max(0, Math.ceil(p.hp));
            const w = hp + "%";
            if (hud.hp[slot].__w !== w) { hud.hp[slot].__w = w; hud.hp[slot].style.width = w; }
            hud.hp[slot].classList.toggle("low", hp < 30 && hp > 0);
            const wins = view.wins[seat];
            if (hud.pips[slot].__v !== wins || hud.pips[slot].__n !== (view.winTarget || WIN_TARGET)) {
                hud.pips[slot].__v = wins;
                hud.pips[slot].__n = view.winTarget || WIN_TARGET;
                let ph = "";
                for (let i = 0; i < hud.pips[slot].__n; i++) ph += '<i class="' + (i < wins ? "on" : "") + '"></i>';
                hud.pips[slot].innerHTML = ph;
            }
            setText(hud.score[slot], String(view.score[seat]));
        }
        setText(hud.levelHud, view.level ? levelLabel(view.level) : String(Math.max(1, view.round)));
        setText(hud.scoreHud, String(view.score[meSeat] || 0));
        const tsec = Math.max(0, Math.ceil(view.roundT));
        setText(hud.timer, String(tsec));
        hud.timer.parentElement.classList.toggle("hot", view.phase === "play" && tsec < 10);
        const frozen = paused || helpOpen || cheatsOpen;
        let status = "Siap";
        if (frozen && view.phase !== "lobby" && view.phase !== "matchEnd") status = "Jeda";
        else if (view.phase === "countdown") status = "Bersiap…";
        else if (view.phase === "play") status = "Bermain";
        else if (view.phase === "roundEnd") status = "Ronde selesai";
        else if (view.phase === "matchEnd") status = "Selesai";
        else if (online && !room.isHost && !net.snap) status = "Menghubungkan…";
        setText(hud.status, status);
    }
    function refreshLobby() {
        const def = online ? null : levelDef(currentLevel);
        setText(hud.lobbyinfo, online
            ? "Duel online vs " + nameOf(1 - localSeat()) + ". Posisi kiri/kanan diacak saat mulai. Menang 3 ronde untuk juara."
            : "Kampanye Level " + levelLabel(currentLevel) + " · " + def.name + " · menang " + def.target.wins + " ronde · " + def.target.time + " detik/ronde vs Bot.");
        if (hud.startBtn) hud.startBtn.textContent = online ? "Mulai duel" : (currentLevel > CAMPAIGN_TOTAL ? "Mulai Endless " + (currentLevel - CAMPAIGN_TOTAL) : "Mulai Level " + currentLevel);
        hud.startBtn.hidden = !canStart();
        hud.wait.hidden = canStart();
        if (!canStart()) setText(hud.wait, net.snap ? "Menunggu host memulai…" : "Menghubungkan ke host…");
        setText(hud.best, String(best));
        setText(hud.bestLevel, String(campaign.bestLevel));
        setText(hud.bestHud, String(best));
    }
    function syncPhase(view) {
        if (view.phase === lastPhase) return;
        lastPhase = view.phase;
        if (view.phase === "lobby") refreshLobby();
        if (view.phase === "countdown" && view.round === 1) {
            if (view.level) showBanner("Level " + levelLabel(view.level) + " · " + levelDef(view.level).name);
            else showBanner("Kamu: " + SEAT_NAME[localSeat()] + " · start dari " + (localSeat() === 0 ? "kiri" : "kanan"));
        }
        if (view.phase === "matchEnd") {
            const meSeat = localSeat();
            const winner = view.wins[0] > view.wins[1] ? 0 : 1;
            const won = winner === meSeat;
            const lvl = view.level || 0;
            const def = lvl > 0 ? levelDef(lvl) : null;
            const cheated = cheatsActive() || cheatUsed;
            const canNext = Boolean(def && won && !cheated);
            if (def) {
                setText(hud.endtitle, won ? "🏆 Level " + levelLabel(lvl) + " selesai!" : "💀 Level " + levelLabel(lvl) + " gagal");
                setText(hud.endinfo, def.name + " · Ronde " + view.wins[0] + "–" + view.wins[1] + (won ? " · target tercapai" : " · coba lagi"));
                hud.rematchBtn.textContent = canNext
                    ? (lvl === CAMPAIGN_TOTAL ? "Mulai Endless 101" : "Lanjut Level " + (lvl + 1))
                    : (won ? "Ulangi level" : "Coba lagi");
                hud.rematchBtn.dataset.act = canNext ? "next" : "rematch";
            } else {
                setText(hud.endtitle, won ? "🏆 Kamu menang!" : "💀 Kamu kalah");
                setText(hud.endinfo, nameOf(0) + " " + view.score[0] + " — " + view.score[1] + " " + nameOf(1) + " · Menang ronde " + view.wins[0] + "–" + view.wins[1]);
                hud.rematchBtn.textContent = "Main lagi";
                hud.rematchBtn.dataset.act = "rematch";
            }
            hud.rematchBtn.hidden = !canStart();
            hud.wait2.hidden = canStart();
            if (bestSavedMatch !== matchSeen) {
                bestSavedMatch = matchSeen;
                const sc = view.score[meSeat];
                let rec = false;
                if (sc > best) { best = sc; rec = true; try { localStorage.setItem(META.bestKey, String(best)); } catch (e) { } }
                if (canNext) {
                    campaign.unlocked = Math.max(campaign.unlocked, Math.min(99999, lvl + 1));
                    campaign.bestLevel = Math.max(campaign.bestLevel, lvl);
                    if (sc > campaign.bestScore) campaign.bestScore = sc;
                    saveCampaign(campaign);
                } else if (!cheated && sc > campaign.bestScore) {
                    campaign.bestScore = sc;
                    saveCampaign(campaign);
                }
                if (def) {
                    const note = won
                        ? (canNext ? "Level terbuka: " + levelLabel(campaign.unlocked) + "." : "Cheat aktif: progres tidak disimpan.")
                        : "Level belum terbuka — coba lagi.";
                    setText(hud.endbest, note + " Skor terbaik: " + best + (rec ? " · Rekor baru! 🎉" : ""));
                } else {
                    setText(hud.endbest, "Skor terbaik: " + best + (rec ? " · Rekor baru! 🎉" : ""));
                }
                setText(hud.best, String(best));
                setText(hud.bestLevel, String(campaign.bestLevel));
                setText(hud.bestHud, String(best));
            }
        }
        if (online && room.isHost) publish(true);
    }
    /* Satu tempat untuk semua overlay: help > cheats > pause > phase. */
    function syncUI(view) {
        const v = view || state || net.snap;
        const phase = v ? v.phase : "lobby";
        ovHelp.hidden = !helpOpen;
        ovCheat.hidden = !cheatsOpen || helpOpen;
        ovPause.hidden = !paused || helpOpen || cheatsOpen;
        const phaseHidden = helpOpen || cheatsOpen || paused;
        ovLobby.hidden = phase !== "lobby" || phaseHidden;
        ovEnd.hidden = phase !== "matchEnd" || phaseHidden;
        const label = pauseBtn.querySelector(".gui-btn-label");
        if (label && label.textContent !== (paused ? "Resume" : "Pause")) label.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        if (pauseIcon.__p !== paused) { pauseIcon.__p = paused; pauseIcon.innerHTML = iconSVG(paused ? "play" : "pause", { size: 14 }); }
        pauseBtn.disabled = online;
        cheatBtn.disabled = online;
        restartBtn.disabled = online && !room.isHost;
    }

    /* ---------- input: keyboard + mouse (desktop), tombol virtual (mobile) ---------- */
    function composeLocal(now) {
        return {
            l: flags.kl || flags.bl ? 1 : 0,
            r: flags.kr || flags.br ? 1 : 0,
            j: flags.kj || flags.bj ? 1 : 0,
            f: flags.kf || flags.bf || flags.boardF ? 1 : 0,
            aim: now < aimUntil ? manualAim : null,
        };
    }
    function clearFlags() {
        flags.kl = flags.kr = flags.kj = flags.kf = 0;
        flags.bl = flags.br = flags.bj = flags.bf = 0;
        flags.boardF = 0;
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        clearFlags();
        syncUI();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        clearFlags();
        syncUI();
    }
    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        clearFlags();
        if (paused) { pauseAt = performance.now(); acc = 0; }
        else {
            /* geser semua penanda waktu agar tidak loncat setelah jeda */
            const held = Math.max(0, performance.now() - pauseAt);
            aimUntil += held;
            net.at += held;
            lastPub += held;
            lastSentAt += held;
            lastT = performance.now();
            acc = 0;
        }
        syncUI();
    }
    function restartGame() {
        if (online && !room.isHost) return;
        if (paused) togglePause(false);
        helpOpen = false;
        cheatsOpen = false;
        submitAction({ type: "start" });
    }
    function onKeyDown(e) {
        if (destroyed) return;
        /* prioritas: help -> cheats -> pause/Escape -> aksi game */
        if (e.code === "KeyH") { e.preventDefault(); toggleHelp(); return; }
        if (e.code === "KeyC" && !online) {
            if (helpOpen) return;
            e.preventDefault(); toggleCheats(); return;
        }
        if (e.code === "KeyP" || e.code === "Escape") {
            if (helpOpen) { e.preventDefault(); toggleHelp(false); return; }
            if (cheatsOpen) { e.preventDefault(); toggleCheats(false); return; }
            if (paused) { e.preventDefault(); togglePause(false); return; }
            if (e.code === "KeyP" && !online) { e.preventDefault(); togglePause(true); }
            return;
        }
        if (e.code === "KeyR") {
            if (helpOpen || cheatsOpen || paused) return;
            e.preventDefault(); restartGame(); return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        if (e.code === "Enter" && state && (state.phase === "lobby" || state.phase === "matchEnd") && canStart()) {
            e.preventDefault(); submitAction({ type: "start" }); return;
        }
        let used = true;
        switch (e.code) {
            case "ArrowLeft": case "KeyA": flags.kl = 1; break;
            case "ArrowRight": case "KeyD": flags.kr = 1; break;
            case "ArrowUp": case "KeyW": flags.kj = 1; break;
            case "Space": case "KeyJ": flags.kf = 1; break;
            default: used = false;
        }
        if (used) e.preventDefault();
    }
    function onKeyUp(e) {
        if (destroyed) return;
        switch (e.code) {
            case "ArrowLeft": case "KeyA": flags.kl = 0; break;
            case "ArrowRight": case "KeyD": flags.kr = 0; break;
            case "ArrowUp": case "KeyW": flags.kj = 0; break;
            case "Space": case "KeyJ": flags.kf = 0; break;
        }
    }
    /* SVG memakai preserveAspectRatio="xMidYMid meet": petakan klik ke area gambar, bukan ke bbox letterbox */
    function viewRect() {
        const r = svg.getBoundingClientRect();
        if (!r.width || !r.height) return null;
        const scale = Math.min(r.width / VIEW_W, r.height / VIEW_H);
        const w = VIEW_W * scale, h = VIEW_H * scale;
        return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h };
    }
    function aimAt(e) {
        const src = online && !room.isHost ? net.snap : state;
        if (!src) return;
        const me = src.players[localSeat()];
        const r = viewRect();
        if (!r || !r.width) return;
        const wx = cam + ((e.clientX - r.left) * VIEW_W) / r.width;
        const wy = ((e.clientY - r.top) * VIEW_H) / r.height;
        const a = Math.atan2(me.y - 36 - wy, wx - me.x);
        manualAim = Math.round(a * 1000) / 1000;
        aimUntil = performance.now() + 1200;   // bidik manual sementara, lalu kembali otomatis
    }
    function onBoardDown(e) {
        if (destroyed || helpOpen || cheatsOpen || paused) return;
        e.preventDefault();
        aimAt(e);
        flags.boardF = 1;
    }
    function onBoardMove(e) {
        if (destroyed || helpOpen || cheatsOpen || paused) return;
        if (e.pointerType === "mouse" || e.buttons > 0) aimAt(e);
    }
    function onWinUp() { flags.boardF = 0; }
    function onBlur() { clearFlags(); }
    function onVis() { if (document.hidden) clearFlags(); }
    function onFirstTouch() { touchEl.classList.add("force"); }
    function onTouchDown(e) {
        const b = e.target.closest("[data-k]");
        if (!b || destroyed) return;
        e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch (err) { }
        flags["b" + b.dataset.k] = 1;
    }
    function onTouchUp(e) {
        const b = e.target.closest("[data-k]");
        if (!b) return;
        flags["b" + b.dataset.k] = 0;
    }
    function onContext(e) { e.preventDefault(); }
    function handleClick(e) {
        if (destroyed) return;
        if (e.target.closest("[data-exit]")) { onExit(); return; }
        if (e.target.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (e.target.closest("[data-help]")) { toggleHelp(); return; }
        if (e.target.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (e.target.closest("[data-cheats]")) { toggleCheats(); return; }
        if (e.target.closest("[data-pause-resume]")) { togglePause(false); return; }
        if (e.target.closest("[data-pause]")) { togglePause(); return; }
        if (e.target.closest("[data-restart]")) { restartGame(); return; }
        if (e.target.closest("[data-pad]")) { touchEl.classList.toggle("force"); return; }
        const cc = e.target.closest("[data-cheatcmd]");
        if (cc) { if (!online) submitAction({ type: "cheatcmd", cmd: cc.dataset.cheatcmd }); return; }
        const act = e.target.closest("[data-act]");
        if (!act) return;
        if (act.dataset.act === "start" || act.dataset.act === "rematch") submitAction({ type: "start" });
        else if (act.dataset.act === "next") {
            const v = state || net.snap;
            startMatch(((v && v.level) || currentLevel) + 1);
        }
    }
    function handleChange(e) {
        const c = e.target.closest("[data-cheat]");
        if (c && !online) {
            const k = c.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                if (cheats[k]) cheatUsed = true;
                c.classList.toggle("on", cheats[k]);
                const em = c.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
            }
        }
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerup", onWinUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("touchstart", onFirstTouch, { once: true, passive: true });
    document.addEventListener("visibilitychange", onVis);
    svg.addEventListener("pointerdown", onBoardDown);
    svg.addEventListener("pointermove", onBoardMove);
    board.addEventListener("contextmenu", onContext);
    touchEl.addEventListener("pointerdown", onTouchDown);
    touchEl.addEventListener("pointerup", onTouchUp);
    touchEl.addEventListener("pointercancel", onTouchUp);
    touchEl.addEventListener("lostpointercapture", onTouchUp);
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);

    /* ---------- loop utama (real-time 60fps, fixed-step) ---------- */
    function frame(t) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        if (!lastT) lastT = t;
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        const now = performance.now();
        const isHostSide = !online || room.isHost;
        const frozen = !online && (paused || helpOpen || cheatsOpen);
        const simDt = frozen ? 0 : dt;
        if (state && isHostSide && !frozen) {
            acc += dt;
            let n = 0;
            const env = { vsBot: !online, cheats: cheats, diff: diffFor(state.round, state.level || 0) };
            while (acc >= STEP && n < 5) {
                stepSim(state, [composeLocal(now), guestIn], STEP, env);
                acc -= STEP; n++;
            }
            if (n === 5) acc = 0;
            ingest(state);
            if (online) {
                publish(false);
                if (state.phase !== lastPubPhase) { lastPubPhase = state.phase; publish(true); }
            }
        } else if (frozen) acc = 0;
        const view = online && !room.isHost ? guestView(now) : state;
        if (view) { render(view, simDt, now); syncPhase(view); updateHud(view); }
        if (online && !room.isHost && net.snap && !frozen) maybeSendInput(now);
        tickBanners(simDt);
        syncUI(view);
    }

    /* ---------- inisialisasi ---------- */
    buildClouds();
    setText(hud.mode, online ? "VS PEMAIN" : "VS BOT");
    if (online) {
        cheatBtn.disabled = true;
        pauseBtn.disabled = true;
        restartBtn.disabled = !room.isHost;
        cheatBtn.title = "Cheat hanya tersedia saat latihan vs Bot (offline).";
        pauseBtn.title = "Jeda tidak tersedia di mode online.";
        const u0 = room.onRoom(function (r) { if (!destroyed) { roomData = r; if (state && state.phase === "lobby") refreshLobby(); } });
        if (typeof u0 === "function") unsubs.push(u0);
        if (room.isHost) {
            state = newMatch([0, 1]);
            matchSeen = state.matchId;
            publish(true);
            const u1 = room.onAction(function (a) { if (!destroyed) applyAction(a, 1); });
            if (typeof u1 === "function") unsubs.push(u1);
        } else {
            const u2 = room.onState(function (s) { if (!destroyed) receive(s); });
            if (typeof u2 === "function") unsubs.push(u2);
        }
    } else {
        state = newMatch([0, 1], currentLevel);
        matchSeen = state.matchId;
    }
    refreshLobby();
    resetClientFx();
    syncUI();
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
            destroyed = true;
            if (raf) cancelAnimationFrame(raf);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("pointerup", onWinUp);
            window.removeEventListener("blur", onBlur);
            window.removeEventListener("touchstart", onFirstTouch);
            document.removeEventListener("visibilitychange", onVis);
            svg.removeEventListener("pointerdown", onBoardDown);
            svg.removeEventListener("pointermove", onBoardMove);
            board.removeEventListener("contextmenu", onContext);
            touchEl.removeEventListener("pointerdown", onTouchDown);
            touchEl.removeEventListener("pointerup", onTouchUp);
            touchEl.removeEventListener("pointercancel", onTouchUp);
            touchEl.removeEventListener("lostpointercapture", onTouchUp);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            for (const u of unsubs) { if (typeof u === "function") { try { u(); } catch (e) { } } }
            root.replaceChildren();
        },
    };
}

/* Exported for headless validation of the campaign data. */
export const _test = {
    LEVELS, CAMPAIGN_TOTAL, CAMPAIGN_KEY, levelDef, levelLabel, generateEndlessLevel,
    arenaForLevel, diffFor, enemyForLevel, seedForLevel, newMatch, beginRound, stepSim,
};