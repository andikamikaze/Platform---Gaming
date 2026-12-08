/* ================================================================ */
/* js/games/space-invaders.js                                       */
/* Space Invaders — minimalist arcade shooter (template mount/META) */
/* Solo campaign 100 level handcrafted + endless 101+ generator.    */
/* Duel vs Bot + duel multiplayer (room) tetap memakai generator.   */
/* One enemy type, no boss.                                        */
/* ================================================================ */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
    id: "space-invaders", // harus sama dengan nama file (tanpa .js)
    name: "Space Invaders",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Tembak formasi invaders, hindari bom, dan selamatkan bumi. Level acak yang dijamin bisa diselesaikan.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 8h14v6h5v9h-5v6h-6v-5h10v-5H13v5h10v5h-6v-6H7v-9h5V8z"></path><path d="M24 32v8M18 40h12"></path></svg>',
    bg: ["#c7d2fe", "#a5b4fc"],
    bestKey: "spaceInvadersBest",
};

/* ---------------- pure helpers (module scope) ---------------- */
const W = 560, H = 520, SHIP_Y = H - 44;
const CELL_W = 44, CELL_H = 34, MAXR = 6, MAXC = 10;
const PLAYER_SPEED = 270, BULLET_V = 430;
const CD = 0.30, CD_RAPID = 0.09;
const TURN_TIME = 18, TURNS_TOTAL = 6, START_LIVES = 3;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function mulberry32(seed) {
    let s = seed >>> 0;
    return function () {
        s = (s + 0x6d2B79F5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* satu jenis musuh (tanpa variasi, tanpa bos) */
const ENEMY_MAP = [
    "00100000100",
    "00010001000",
    "00111111100",
    "01101110110",
    "11111111111",
    "10111111101",
    "10100000101",
    "00011011000",
];
function spritePath(map, cell) {
    let d = "";
    for (let r = 0; r < map.length; r++)
        for (let c = 0; c < map[r].length; c++)
            if (map[r][c] === "1")
                d += "M" + c * cell + " " + r * cell + "h" + cell + "v" + cell + "h" + -cell + "z";
    return d;
}
const ENEMY_D = spritePath(ENEMY_MAP, 2); /* 22 x 16 px */
const ENEMY_HW = 11, ENEMY_HH = 8;

const PATTERNS = ["FULL", "CHECKER", "PYRAMID", "DIAMOND", "PILLARS", "SWARM", "ZIGZAG"];

function buildCells(pat, rows, cols, rnd) {
    const cells = new Array(rows * cols).fill(0);
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            let v = 1;
            if (pat === "CHECKER") v = (r + c) % 2 === 0 ? 1 : 0;
            else if (pat === "PYRAMID") {
                const span = Math.max(2, Math.round((cols * (r + 1)) / rows));
                const st = ((cols - span) / 2) | 0;
                v = c >= st && c < st + span ? 1 : 0;
            } else if (pat === "DIAMOND") {
                const mid = (rows - 1) / 2;
                const d = Math.abs(r - mid) / (mid || 1);
                const span = Math.max(2, Math.round(cols * (1 - d * 0.8)));
                const st = ((cols - span) / 2) | 0;
                v = c >= st && c < st + span ? 1 : 0;
            } else if (pat === "PILLARS") v = c % 3 === 2 ? 0 : 1;
            else if (pat === "ZIGZAG") v = (c + r * 2) % 4 === 3 ? 0 : 1;
            else if (pat === "SWARM") {
                if (c >= ((cols + 1) / 2 | 0)) continue;
                v = rnd() < 0.72 ? 1 : 0;
                cells[r * cols + (cols - 1 - c)] = v; /* simetris */
            }
            cells[r * cols + c] = v;
        }
    }
    return cells;
}

/* ---------------------------------------------------------------
   Random level generator — DIJAMIN bisa diselesaikan.
   Validator: estimasi waktu formasi menyentuh dasar (tBottom)
   harus >= 1.35x waktu minimum menghabisi semua musuh (tClear).
   Jika gagal, parameter dilonggarkan (baris/kolom/drop/speed)
   sampai valid; fallback terakhir adalah konfigurasi aman.
---------------------------------------------------------------- */
function genLevel(n, seed) {
    const rnd = mulberry32((seed ^ Math.imul(n, 0x9e3779b9)) >>> 0);
    let rows = clamp(3 + ((n - 1) >> 1) + (rnd() < 0.35 ? 1 : 0), 3, MAXR);
    let cols = clamp(6 + (((n - 1) / 3) | 0) + (rnd() < 0.4 ? 1 : 0), 6, MAXC);
    let pat = PATTERNS[(rnd() * PATTERNS.length) | 0];
    let base = Math.min(24 + n * 2.4, 56);
    let descent = clamp(11 + n * 0.7, 11, 17);
    const bombInt = Math.max(1.3 - n * 0.055, 0.62);
    const bombV = Math.min(128 + n * 6, 205);
    const maxBombs = Math.min(2 + ((n / 3) | 0), 4);
    const top = 64;

    for (let guard = 0; guard < 40; guard++) {
        const cells = buildCells(pat, rows, cols, rnd);
        const count = cells.reduce((a, b) => a + b, 0);
        const formW = cols * CELL_W;
        const margin = W - 16 - formW;
        const bounceT = Math.max(margin / (base * 2.1), 0.3);
        const gap = SHIP_Y - 12 - (top + rows * CELL_H);
        const steps = Math.max(Math.floor(gap / descent), 1);
        const tBottom = (steps + 0.5) * bounceT;
        const tClear = count * (CD + 0.1) + 2;
        if (count >= 8 && tBottom >= tClear * 1.35) {
            return { n, rows, cols, cells, count, pat, top, left: (W - formW) / 2, base, descent, bombInt, bombV, maxBombs };
        }
        const m = guard % 4;
        if (m === 0 && rows > 3) rows--;
        else if (m === 1 && cols > 6) cols--;
        else if (m === 2 && descent > 10) descent -= 1.5;
        else { base = Math.max(base - 4, 20); pat = "CHECKER"; }
    }
    /* fallback aman (secara matematis selalu lolos validator) */
    const cells = buildCells("FULL", 4, 7, rnd);
    return { n, rows: 4, cols: 7, cells, count: 28, pat: "FULL", top, left: (W - 7 * CELL_W) / 2, base: 26, descent: 12, bombInt: 1.1, bombV: 140, maxBombs: 3 };
}

function fleetSpeed(lvl, aliveN) {
    return lvl.base * (1 + 2.2 * (1 - aliveN / lvl.count));
}

/* ================================================================
   KAMPANYE: 100 level handcrafted + generator endless 101+
   Level = misi terukur: habiskan formasi invader (target = jumlah
   invader). Kesulitan naik lewat formasi, kecepatan, descent, dan
   tekanan bom. Data statis di file ini, tanpa file level terpisah.
================================================================ */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "spaceInvadersCampaignV1";
const LEGACY_BEST_KEY = "spaceInvadersBest"; // progres lama (pra-kampanye) di-reset sekali

/* Pola bentuk handcrafted (grid 6x10 dibaca baris demi baris).
   Dipotong otomatis kalau rows/cols level lebih kecil. */
const SHAPE_ROWS = {
    X: [
        "#        #",
        " #      # ",
        "  #    #  ",
        "  #    #  ",
        " #      # ",
        "#        #",
    ],
    HOURGLASS: [
        "#        #",
        " #      # ",
        "  #    #  ",
        "  #    #  ",
        " #      # ",
        "#        #",
    ],
    RINGS: [
        "#        #",
        " #      # ",
        "  #    #  ",
        "  #    #  ",
        " #      # ",
        "##########",
    ],
    GATE: [
        "#        #",
        "#  #  #  #",
        "#        #",
        "#  #  #  #",
        "#        #",
        "#        #",
    ],
    WINGS: [
        "#        #",
        "#        #",
        "##  ##  ##",
        " #  ##  # ",
        "#        #",
        " #      # ",
    ],
    SKULL: [
        "  ##  ##  ",
        " #  ##  # ",
        " #      # ",
        "  # ## #  ",
        "   #  #   ",
        "  #    #  ",
    ],
    HEART: [
        " ##    ## ",
        "#  #  #  #",
        "#        #",
        " #      # ",
        "  #    #  ",
        "   ####   ",
    ],
    HEART_FULL: [
        " ##    ## ",
        "##########",
        "##########",
        " ######## ",
        "  ######  ",
        "   ####   ",
    ],
    INVADER: [
        "  #    #  ",
        "   ####   ",
        "  # ## #  ",
        " ## ## ## ",
        "  #    #  ",
        " #  ##  # ",
    ],
};
function shapeCells(shape, rows, cols) {
    const cells = new Array(rows * cols).fill(0);
    for (let r = 0; r < rows; r++) {
        const line = shape[r] || "";
        for (let c = 0; c < cols; c++) if (line[c] === "#") cells[r * cols + c] = 1;
    }
    return cells;
}

/* Modifier misi: hanya memutar knob yang sudah ada di gameplay. */
const LEVEL_MODS = {
    rush: { label: "RUSH", bombInt: 0.82 },
    swarm: { label: "SWARM", maxBombs: 1 },
    drift: { label: "DRIFT", descent: 1 },
    sniper: { label: "SNIPER", bombV: 18 },
    chaos: { label: "CHAOS", bombInt: 0.78, maxBombs: 1 },
};

/* Satu entri = satu formasi. speed = kecepatan dasar armada, descent =
   turun per pantulan, bombInt/bombV/maxBombs = tekanan bom, mods = twist. */
const LEVELS = [
    /* 1-10 · tutorial */
    { id: 1, name: "Formasi Pertama", rows: 3, cols: 6, pat: "FULL", speed: 24, descent: 10, bombInt: 1.5, bombV: 120, maxBombs: 2, mods: [] },
    { id: 2, name: "Pola Kotak-Kotak", rows: 3, cols: 6, pat: "CHECKER", speed: 25, descent: 10, bombInt: 1.45, bombV: 122, maxBombs: 2, mods: [] },
    { id: 3, name: "Piramida Kecil", rows: 3, cols: 6, pat: "PYRAMID", speed: 26, descent: 10, bombInt: 1.4, bombV: 124, maxBombs: 2, mods: [] },
    { id: 4, name: "Barisan Lebar", rows: 3, cols: 7, pat: "FULL", speed: 27, descent: 10, bombInt: 1.35, bombV: 126, maxBombs: 2, mods: [] },
    { id: 5, name: "Celah Checker", rows: 3, cols: 7, pat: "CHECKER", speed: 28, descent: 10, bombInt: 1.3, bombV: 128, maxBombs: 2, mods: [] },
    { id: 6, name: "Empat Baris", rows: 4, cols: 6, pat: "FULL", speed: 28, descent: 10.5, bombInt: 1.28, bombV: 130, maxBombs: 2, mods: [] },
    { id: 7, name: "Kotak Berlubang", rows: 4, cols: 6, pat: "CHECKER", speed: 29, descent: 10.5, bombInt: 1.24, bombV: 132, maxBombs: 2, mods: [] },
    { id: 8, name: "Piramida Ganda", rows: 4, cols: 7, pat: "PYRAMID", speed: 30, descent: 10.5, bombInt: 1.2, bombV: 134, maxBombs: 2, mods: [] },
    { id: 9, name: "Tiga Pilar", rows: 4, cols: 7, pat: "PILLARS", speed: 30, descent: 11, bombInt: 1.16, bombV: 136, maxBombs: 2, mods: [] },
    { id: 10, name: "Berlian Pertama", rows: 4, cols: 7, pat: "DIAMOND", speed: 31, descent: 11, bombInt: 1.12, bombV: 138, maxBombs: 2, mods: [] },

    /* 11-20 · dasar */
    { id: 11, name: "Garis Depan", rows: 3, cols: 8, pat: "CHECKER", speed: 31, descent: 11, bombInt: 1.1, bombV: 140, maxBombs: 2, mods: [] },
    { id: 12, name: "Piramida Lebar", rows: 4, cols: 8, pat: "PYRAMID", speed: 32, descent: 11, bombInt: 1.08, bombV: 142, maxBombs: 2, mods: [] },
    { id: 13, name: "Pilar Rapat", rows: 4, cols: 8, pat: "PILLARS", speed: 32, descent: 11, bombInt: 1.06, bombV: 144, maxBombs: 2, mods: [] },
    { id: 14, name: "Zigzag Awal", rows: 4, cols: 8, pat: "ZIGZAG", speed: 33, descent: 11, bombInt: 1.04, bombV: 146, maxBombs: 2, mods: [] },
    { id: 15, name: "Berlian Ganda", rows: 4, cols: 8, pat: "DIAMOND", speed: 33, descent: 11.5, bombInt: 1.02, bombV: 148, maxBombs: 3, mods: ["swarm"] },
    { id: 16, name: "Kawanan Kecil", rows: 4, cols: 8, pat: "SWARM", speed: 34, descent: 11.5, bombInt: 1.0, bombV: 150, maxBombs: 3, mods: [] },
    { id: 17, name: "Checker Lima", rows: 5, cols: 8, pat: "CHECKER", speed: 34, descent: 11.5, bombInt: 0.98, bombV: 152, maxBombs: 3, mods: [] },
    { id: 18, name: "Piramida Tinggi", rows: 5, cols: 8, pat: "PYRAMID", speed: 35, descent: 11.5, bombInt: 0.96, bombV: 154, maxBombs: 3, mods: [] },
    { id: 19, name: "Pilar Tinggi", rows: 5, cols: 8, pat: "PILLARS", speed: 35, descent: 12, bombInt: 0.94, bombV: 156, maxBombs: 3, mods: [] },
    { id: 20, name: "Berlian Penjaga", rows: 5, cols: 8, pat: "DIAMOND", speed: 36, descent: 12, bombInt: 0.92, bombV: 158, maxBombs: 3, mods: ["rush"] },

    /* 21-30 · menengah */
    { id: 21, name: "Cakrawala", rows: 4, cols: 9, pat: "CHECKER", speed: 36, descent: 12, bombInt: 0.9, bombV: 160, maxBombs: 3, mods: [] },
    { id: 22, name: "Piramida Sembilan", rows: 4, cols: 9, pat: "PYRAMID", speed: 37, descent: 12, bombInt: 0.88, bombV: 162, maxBombs: 3, mods: [] },
    { id: 23, name: "Pilar Sembilan", rows: 4, cols: 9, pat: "PILLARS", speed: 37, descent: 12, bombInt: 0.86, bombV: 164, maxBombs: 3, mods: [] },
    { id: 24, name: "Zigzag Malam", rows: 4, cols: 9, pat: "ZIGZAG", speed: 38, descent: 12, bombInt: 0.84, bombV: 166, maxBombs: 3, mods: ["swarm"] },
    { id: 25, name: "Checker Padat", rows: 5, cols: 9, pat: "CHECKER", speed: 38, descent: 12.5, bombInt: 0.82, bombV: 168, maxBombs: 3, mods: [] },
    { id: 26, name: "Piramida Padat", rows: 5, cols: 9, pat: "PYRAMID", speed: 39, descent: 12.5, bombInt: 0.8, bombV: 170, maxBombs: 3, mods: [] },
    { id: 27, name: "Pilar Padat", rows: 5, cols: 9, pat: "PILLARS", speed: 39, descent: 12.5, bombInt: 0.78, bombV: 172, maxBombs: 3, mods: [] },
    { id: 28, name: "Berlian Cepat", rows: 5, cols: 9, pat: "DIAMOND", speed: 40, descent: 12.5, bombInt: 0.76, bombV: 174, maxBombs: 3, mods: ["rush"] },
    { id: 29, name: "Zigzag Padat", rows: 5, cols: 9, pat: "ZIGZAG", speed: 40, descent: 13, bombInt: 0.74, bombV: 176, maxBombs: 4, mods: [] },
    { id: 30, name: "Kawanan Pertama", rows: 5, cols: 9, pat: "SWARM", speed: 41, descent: 13, bombInt: 0.72, bombV: 178, maxBombs: 4, mods: ["drift"] },

    /* 31-40 · padat */
    { id: 31, name: "Barisan Baja", rows: 5, cols: 9, pat: "CHECKER", speed: 41, descent: 13, bombInt: 0.7, bombV: 180, maxBombs: 4, mods: [] },
    { id: 32, name: "Piramida Baja", rows: 5, cols: 9, pat: "PYRAMID", speed: 41, descent: 13, bombInt: 0.69, bombV: 182, maxBombs: 4, mods: [] },
    { id: 33, name: "Pilar Sepuluh", rows: 5, cols: 10, pat: "PILLARS", speed: 38, descent: 13, bombInt: 0.68, bombV: 184, maxBombs: 4, mods: [] },
    { id: 34, name: "Zigzag Lebar", rows: 5, cols: 10, pat: "ZIGZAG", speed: 36, descent: 13.5, bombInt: 0.67, bombV: 186, maxBombs: 4, mods: ["swarm"] },
    { id: 35, name: "Checker Enam", rows: 6, cols: 9, pat: "CHECKER", speed: 40, descent: 13.5, bombInt: 0.66, bombV: 188, maxBombs: 4, mods: [] },
    { id: 36, name: "Piramida Enam", rows: 6, cols: 9, pat: "PYRAMID", speed: 40, descent: 13.5, bombInt: 0.65, bombV: 190, maxBombs: 4, mods: [] },
    { id: 37, name: "Berlian Enam", rows: 6, cols: 9, pat: "DIAMOND", speed: 40, descent: 13.5, bombInt: 0.64, bombV: 192, maxBombs: 4, mods: [] },
    { id: 38, name: "Pilar Cepat", rows: 6, cols: 9, pat: "PILLARS", speed: 39, descent: 14, bombInt: 0.63, bombV: 194, maxBombs: 4, mods: ["rush"] },
    { id: 39, name: "Zigzag Cepat", rows: 6, cols: 9, pat: "ZIGZAG", speed: 39, descent: 14, bombInt: 0.62, bombV: 196, maxBombs: 4, mods: [] },
    { id: 40, name: "Kawanan Besar", rows: 6, cols: 9, pat: "SWARM", speed: 38, descent: 13.5, bombInt: 0.61, bombV: 198, maxBombs: 4, mods: ["drift"] },

    /* 41-50 · bentuk khusus */
    { id: 41, name: "Berlian Lebar", rows: 5, cols: 10, pat: "DIAMOND", speed: 43, descent: 13.5, bombInt: 0.6, bombV: 200, maxBombs: 4, mods: [] },
    { id: 42, name: "Checker Cepat", rows: 5, cols: 10, pat: "CHECKER", speed: 43, descent: 13.5, bombInt: 0.59, bombV: 202, maxBombs: 4, mods: ["swarm"] },
    { id: 43, name: "Piramida Lebar II", rows: 5, cols: 10, pat: "PYRAMID", speed: 43, descent: 14, bombInt: 0.58, bombV: 204, maxBombs: 4, mods: [] },
    { id: 44, name: "Pilar Lebar", rows: 5, cols: 10, pat: "PILLARS", speed: 37, descent: 14, bombInt: 0.57, bombV: 206, maxBombs: 4, mods: [] },
    { id: 45, name: "Salib Pertama", rows: 6, cols: 10, pat: "X", speed: 50, descent: 14, bombInt: 0.56, bombV: 208, maxBombs: 5, mods: ["rush"] },
    { id: 46, name: "Jam Pasir", rows: 6, cols: 10, pat: "HOURGLASS", speed: 42, descent: 14, bombInt: 0.55, bombV: 210, maxBombs: 4, mods: [] },
    { id: 47, name: "Cincin Luar", rows: 6, cols: 10, pat: "RINGS", speed: 40, descent: 14, bombInt: 0.54, bombV: 212, maxBombs: 4, mods: [] },
    { id: 48, name: "Gerbang Sempit", rows: 6, cols: 10, pat: "GATE", speed: 44, descent: 14.5, bombInt: 0.53, bombV: 214, maxBombs: 5, mods: ["drift"] },
    { id: 49, name: "Sayap Malam", rows: 6, cols: 10, pat: "WINGS", speed: 38, descent: 14.5, bombInt: 0.52, bombV: 216, maxBombs: 4, mods: [] },
    { id: 50, name: "Jantung Kota", rows: 6, cols: 10, pat: "HEART_FULL", speed: 30, descent: 13, bombInt: 0.55, bombV: 220, maxBombs: 4, mods: ["chaos"] },

    /* 51-60 · tekanan naik */
    { id: 51, name: "Salib Cepat", rows: 6, cols: 10, pat: "X", speed: 52, descent: 14.5, bombInt: 0.52, bombV: 222, maxBombs: 5, mods: [] },
    { id: 52, name: "Jam Pasir II", rows: 6, cols: 10, pat: "HOURGLASS", speed: 44, descent: 14.5, bombInt: 0.51, bombV: 224, maxBombs: 5, mods: [] },
    { id: 53, name: "Gerbang Cepat", rows: 6, cols: 10, pat: "GATE", speed: 46, descent: 14.5, bombInt: 0.5, bombV: 226, maxBombs: 5, mods: ["rush"] },
    { id: 54, name: "Cincin Kedua", rows: 6, cols: 10, pat: "RINGS", speed: 42, descent: 14.5, bombInt: 0.5, bombV: 228, maxBombs: 5, mods: [] },
    { id: 55, name: "Berlian Sembilan", rows: 5, cols: 9, pat: "DIAMOND", speed: 45, descent: 14, bombInt: 0.49, bombV: 230, maxBombs: 5, mods: [] },
    { id: 56, name: "Kawanan Sembilan", rows: 5, cols: 9, pat: "SWARM", speed: 40, descent: 14, bombInt: 0.48, bombV: 232, maxBombs: 5, mods: ["swarm"] },
    { id: 57, name: "Sayap Lebar", rows: 6, cols: 10, pat: "WINGS", speed: 40, descent: 15, bombInt: 0.48, bombV: 234, maxBombs: 5, mods: [] },
    { id: 58, name: "Tengkorak Pertama", rows: 6, cols: 10, pat: "SKULL", speed: 40, descent: 15, bombInt: 0.47, bombV: 236, maxBombs: 5, mods: ["drift"] },
    { id: 59, name: "Salib Kilat", rows: 6, cols: 10, pat: "X", speed: 54, descent: 15, bombInt: 0.46, bombV: 238, maxBombs: 6, mods: ["rush"] },
    { id: 60, name: "Jantung Kedua", rows: 6, cols: 10, pat: "HEART", speed: 44, descent: 13.5, bombInt: 0.46, bombV: 240, maxBombs: 6, mods: ["chaos"] },

    /* 61-70 · elit */
    { id: 61, name: "Gerbang Baja", rows: 6, cols: 10, pat: "GATE", speed: 48, descent: 15, bombInt: 0.46, bombV: 240, maxBombs: 5, mods: [] },
    { id: 62, name: "Jam Pasir III", rows: 6, cols: 10, pat: "HOURGLASS", speed: 46, descent: 15, bombInt: 0.45, bombV: 240, maxBombs: 5, mods: [] },
    { id: 63, name: "Cincin Cepat", rows: 6, cols: 10, pat: "RINGS", speed: 44, descent: 15, bombInt: 0.45, bombV: 240, maxBombs: 5, mods: ["rush"] },
    { id: 64, name: "Salib Kilat II", rows: 6, cols: 10, pat: "X", speed: 56, descent: 15, bombInt: 0.44, bombV: 240, maxBombs: 6, mods: [] },
    { id: 65, name: "Kawanan Sembilan II", rows: 6, cols: 9, pat: "SWARM", speed: 38, descent: 14, bombInt: 0.44, bombV: 240, maxBombs: 5, mods: [] },
    { id: 66, name: "Piramida Sepuluh", rows: 5, cols: 10, pat: "PYRAMID", speed: 42, descent: 14, bombInt: 0.43, bombV: 240, maxBombs: 5, mods: [] },
    { id: 67, name: "Sayap Padat", rows: 6, cols: 10, pat: "WINGS", speed: 41, descent: 15, bombInt: 0.43, bombV: 240, maxBombs: 5, mods: ["swarm"] },
    { id: 68, name: "Tengkorak II", rows: 6, cols: 10, pat: "SKULL", speed: 42, descent: 15, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 69, name: "Gerbang Miring", rows: 6, cols: 10, pat: "GATE", speed: 50, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["drift"] },
    { id: 70, name: "Jantung Ketiga", rows: 6, cols: 10, pat: "HEART", speed: 43, descent: 14, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["chaos"] },

    /* 71-80 · ahli */
    { id: 71, name: "Salib Presisi", rows: 6, cols: 10, pat: "X", speed: 57, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 72, name: "Jam Pasir IV", rows: 6, cols: 10, pat: "HOURGLASS", speed: 48, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 73, name: "Cincin Malam", rows: 6, cols: 10, pat: "RINGS", speed: 44, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["rush"] },
    { id: 74, name: "Sayap Malam II", rows: 6, cols: 10, pat: "WINGS", speed: 43, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 75, name: "Tengkorak III", rows: 6, cols: 10, pat: "SKULL", speed: 44, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["swarm"] },
    { id: 76, name: "Kawanan Sembilan III", rows: 6, cols: 9, pat: "SWARM", speed: 36, descent: 14.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 77, name: "Gerbang Sempit II", rows: 6, cols: 10, pat: "GATE", speed: 52, descent: 15.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 78, name: "Salib Kilat III", rows: 6, cols: 10, pat: "X", speed: 58, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["drift"] },
    { id: 79, name: "Jam Pasir V", rows: 6, cols: 10, pat: "HOURGLASS", speed: 50, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 80, name: "Jantung Keempat", rows: 6, cols: 10, pat: "HEART", speed: 42, descent: 14.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["chaos"] },

    /* 81-90 · veteran */
    { id: 81, name: "Cincin Terakhir", rows: 6, cols: 10, pat: "RINGS", speed: 44, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["rush"] },
    { id: 82, name: "Sayap Terakhir", rows: 6, cols: 10, pat: "WINGS", speed: 45, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 83, name: "Tengkorak IV", rows: 6, cols: 10, pat: "SKULL", speed: 46, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 84, name: "Salib Presisi II", rows: 6, cols: 10, pat: "X", speed: 59, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 85, name: "Kawanan Sembilan IV", rows: 6, cols: 9, pat: "SWARM", speed: 34, descent: 15, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["swarm"] },
    { id: 86, name: "Gerbang Terakhir", rows: 6, cols: 10, pat: "GATE", speed: 54, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 87, name: "Jam Pasir VI", rows: 6, cols: 10, pat: "HOURGLASS", speed: 51, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["drift"] },
    { id: 88, name: "Sayap Presisi", rows: 6, cols: 10, pat: "WINGS", speed: 44, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 89, name: "Tengkorak V", rows: 6, cols: 10, pat: "SKULL", speed: 45, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["rush"] },
    { id: 90, name: "Jantung Kelima", rows: 6, cols: 10, pat: "HEART", speed: 44, descent: 15, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["chaos"] },

    /* 91-100 · final */
    { id: 91, name: "Salib Ujung", rows: 6, cols: 10, pat: "X", speed: 60, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 92, name: "Jam Pasir VII", rows: 6, cols: 10, pat: "HOURGLASS", speed: 52, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["swarm"] },
    { id: 93, name: "Gerbang Ujung", rows: 6, cols: 10, pat: "GATE", speed: 49, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 94, name: "Cincin Ujung", rows: 6, cols: 10, pat: "RINGS", speed: 41, descent: 16.5, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["rush"] },
    { id: 95, name: "Sayap Ujung", rows: 6, cols: 10, pat: "WINGS", speed: 44, descent: 17, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 96, name: "Tengkorak VI", rows: 6, cols: 10, pat: "SKULL", speed: 40, descent: 17, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["drift"] },
    { id: 97, name: "Salib Kilat IV", rows: 6, cols: 10, pat: "X", speed: 61, descent: 17, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 98, name: "Jam Pasir VIII", rows: 6, cols: 10, pat: "HOURGLASS", speed: 53, descent: 17, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["chaos"] },
    { id: 99, name: "Gerbang Final", rows: 6, cols: 10, pat: "GATE", speed: 49, descent: 17, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: [] },
    { id: 100, name: "Invader Agung", rows: 6, cols: 10, pat: "INVADER", speed: 40, descent: 16, bombInt: 0.42, bombV: 240, maxBombs: 6, mods: ["chaos", "rush"] },
];

function applyLevelMods(def) {
    let speed = def.speed, descent = def.descent, bombInt = def.bombInt, bombV = def.bombV, maxBombs = def.maxBombs;
    for (const name of def.mods || []) {
        const mod = LEVEL_MODS[name];
        if (!mod) continue;
        if (mod.bombInt) bombInt *= mod.bombInt;
        if (mod.bombV) bombV += mod.bombV;
        if (mod.maxBombs) maxBombs += mod.maxBombs;
        if (mod.descent) descent += mod.descent;
        if (mod.speed) speed *= mod.speed;
    }
    return {
        speed: clamp(speed, 18, 66),
        descent: clamp(descent, 8, 18),
        bombInt: clamp(bombInt, 0.42, 2),
        bombV: clamp(bombV, 110, 240),
        maxBombs: clamp(maxBombs, 1, 6),
    };
}

/* Bangun objek level runtime (selalu baru: cells bisa dimutasi saat ditembak). */
function makeCampaignLevel(def) {
    const tuned = applyLevelMods(def);
    const rnd = mulberry32((0x5eed0000 ^ Math.imul(def.id, 0x9e3779b1)) >>> 0);
    const cells = SHAPE_ROWS[def.pat]
        ? shapeCells(SHAPE_ROWS[def.pat], def.rows, def.cols)
        : buildCells(def.pat, def.rows, def.cols, rnd);
    const count = cells.reduce((a, b) => a + b, 0);
    return {
        n: def.id, name: def.name, rows: def.rows, cols: def.cols, cells, count,
        pat: def.pat, top: 64, left: (W - def.cols * CELL_W) / 2,
        base: tuned.speed, descent: tuned.descent,
        bombInt: tuned.bombInt, bombV: tuned.bombV, maxBombs: tuned.maxBombs,
        mods: def.mods || [], target: count, endless: false,
    };
}

function seedForLevel(n) { return (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; }

/* 101+ endless: generator lama, deterministik per nomor level. */
function generateEndlessLevel(n) {
    const num = Math.max(CAMPAIGN_TOTAL + 1, n | 0);
    const lvl = genLevel(num, seedForLevel(num));
    lvl.name = "Endless " + (num - CAMPAIGN_TOTAL);
    lvl.mods = [];
    lvl.target = lvl.count;
    lvl.endless = true;
    return lvl;
}

function getLevelDef(n) {
    const num = Math.max(1, n | 0);
    return num <= CAMPAIGN_TOTAL ? makeCampaignLevel(LEVELS[num - 1]) : generateEndlessLevel(num);
}

function levelLabel(n) {
    return n <= CAMPAIGN_TOTAL ? n + "/" + CAMPAIGN_TOTAL : String(n);
}

/* Estimasi fairness yang sama dengan validator generator:
   waktu formasi mencapai dasar harus >= 1.35x waktu menghabisi formasi. */
function levelFairness(lvl) {
    const formW = lvl.cols * CELL_W;
    const margin = W - 16 - formW;
    const bounceT = Math.max(margin / (lvl.base * 2.1), 0.3);
    const gap = SHIP_Y - 12 - (lvl.top + lvl.rows * CELL_H);
    const steps = Math.max(Math.floor(gap / lvl.descent), 1);
    const tBottom = (steps + 0.5) * bounceT;
    const tClear = lvl.count * (CD + 0.1) + 2;
    return { tBottom, tClear, ratio: tBottom / Math.max(tClear, 0.001) };
}

/* ---------------- progres kampanye ---------------- */
function loadCampaign() {
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY));
        if (raw && raw.schema === CAMPAIGN_SCHEMA) {
            return {
                schema: CAMPAIGN_SCHEMA,
                unlocked: clamp(raw.unlocked | 0 || 1, 1, CAMPAIGN_TOTAL + 1),
                best: Math.max(0, raw.best | 0),
            };
        }
    } catch (e) { /* storage tidak tersedia / data lama */ }
    return { schema: CAMPAIGN_SCHEMA, unlocked: 1, best: 0 };
}
function saveCampaign(c) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            schema: CAMPAIGN_SCHEMA,
            unlocked: clamp(c.unlocked | 0 || 1, 1, CAMPAIGN_TOTAL + 1),
            best: Math.max(0, c.best | 0),
        }));
    } catch (e) { /* storage tidak tersedia */ }
}
/* Sekali saja: buang progres pra-kampanye agar tidak bocor ke level 1-100. */
function migrateLegacyProgress() {
    try {
        if (localStorage.getItem(CAMPAIGN_KEY)) return;
        localStorage.removeItem(LEGACY_BEST_KEY);
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ schema: CAMPAIGN_SCHEMA, unlocked: 1, best: 0 }));
    } catch (e) { /* storage tidak tersedia */ }
}

export const _test = {
    mulberry32, buildCells, shapeCells, SHAPE_ROWS, LEVELS, LEVEL_MODS,
    CAMPAIGN_TOTAL, CAMPAIGN_KEY, applyLevelMods, makeCampaignLevel,
    generateEndlessLevel, getLevelDef, levelLabel, levelFairness,
    loadCampaign, saveCampaign, migrateLegacyProgress,
    W, H, SHIP_Y, CELL_W, CELL_H, CD,
};

/* ---------------- gameplay CSS (recovered / scoped) ---------------- */
const GAME_CSS = `
.si .si-board[data-board] {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 auto;
  min-height: 0;
  padding: 8px;
  overflow: hidden;
  background: #0b1020;
}
.si.game-fill > .si-board[data-board]:has(.gui-ov:not([hidden])) {
  flex: 0 0 auto;
  min-height: min(70dvh, 620px);
}
.si .si-board > svg.board {
  display: block;
  width: 100%;
  height: auto;
  max-width: 100%;
  max-height: 100%;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.si .si-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding: 4px 8px;
  border: 1px solid color-mix(in srgb, var(--gui-line) 85%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gui-surface) 88%, transparent);
  color: var(--gui-muted);
  font: 700 10px/1.2 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  letter-spacing: .04em;
  white-space: nowrap;
}
.si .si-chip b { color: var(--gui-ink); font-weight: 700; font-variant-numeric: tabular-nums; }
.si .si-chip .dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--gui-muted);
  flex: none;
}
.si .si-chip.s0 .dot { background: #4f7dff; }
.si .si-chip.s1 .dot { background: #f5a524; }
.si .si-chip.onturn {
  border-color: color-mix(in srgb, var(--gui-accent) 55%, var(--gui-line));
  color: var(--gui-ink);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--gui-accent) 25%, transparent);
}
.si .si-chip.cheat {
  border-color: color-mix(in srgb, var(--gui-amber) 55%, var(--gui-line));
  color: var(--gui-amber);
  background: color-mix(in srgb, var(--gui-amber) 12%, var(--gui-surface));
}
.si .si-lives {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-width: 18px;
  min-height: 12px;
  vertical-align: middle;
}
.si .si-lives svg { display: block; flex: none; }
.si .si-bar-chip { min-width: 92px; }
.si .si-bar {
  display: block;
  width: 72px;
  height: 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gui-line) 70%, transparent);
  overflow: hidden;
}
.si .si-bar > i {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  background: var(--gui-accent);
  transition: width .12s linear;
}
.si .game-status.si-chip[data-state="wait"] .game-status-dot { background: var(--gui-amber); }
.si .game-status.si-chip[data-state="over"] .game-status-dot { background: var(--gui-red); }
.si .game-status.si-chip[data-state="play"] .game-status-dot { background: var(--gui-green); }
.si .si-tut { color: var(--gui-ink); font-size: 13px; line-height: 1.55; }
.si .si-tut p { margin: 0 0 10px; color: var(--gui-ink); }
.si .si-tut ul { margin: 0; padding-left: 18px; }
.si .si-tut li { margin: 0 0 8px; }
.si .si-tut li:last-child { margin-bottom: 0; }
.si .si-tut kbd {
  display: inline-block;
  padding: 1px 5px;
  border: 1px solid var(--gui-line);
  border-bottom-width: 2px;
  border-radius: 5px;
  background: var(--gui-surface-soft);
  color: var(--gui-ink);
  font: 600 11px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
}
.si .si-touch {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  width: min(100%, 360px);
  margin: 0 auto;
}
.si .si-touch button {
  min-height: 48px;
  border: 1px solid var(--gui-line);
  border-radius: 12px;
  background: var(--gui-surface);
  color: var(--gui-ink);
  font: 700 14px/1 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  touch-action: manipulation;
  cursor: pointer;
}
.si .si-touch button.fire {
  background: color-mix(in srgb, var(--gui-accent) 14%, var(--gui-surface));
  border-color: color-mix(in srgb, var(--gui-accent) 45%, var(--gui-line));
  color: var(--gui-accent);
  letter-spacing: .04em;
}
.si .si-touch button:active {
  transform: translateY(1px);
  background: var(--gui-surface-soft);
}
@media (max-width: 640px) {
  .si .si-board[data-board] { padding: 6px; }
  .si .si-chip { font-size: 9px; padding: 3px 6px; gap: 4px; min-height: 24px; }
  .si .si-bar { width: 56px; }
}
`;

/* ================================================================ */
/* mount                                                            */
/* ================================================================ */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = !online || Boolean(room && room.isHost);
    const myConn = isHost ? 0 : 1; /* identitas koneksi: 0 host, 1 guest */
    let roomData = (room && room.room) || null;
    let state = null;
    ensureGameStyle(META.id, GAME_CSS);

    /* ---------------- UI (HUD + board) ---------------- */
    const TUT = `
      <p>Tembak formasi invaders, hindari bom. Solo memakai kampanye 100 level handcrafted, lalu endless 101+ &mdash; satu jenis musuh, tanpa bos.</p>
      <ul>
        <li><b>Gerak</b>: <kbd>&larr;</kbd><kbd>&rarr;</kbd> / <kbd>A</kbd><kbd>D</kbd>, gerakkan mouse di papan, atau sentuh &amp; geser di papan.</li>
        <li><b>Tembak</b>: <kbd>Spasi</kbd>, klik / tahan di papan, atau tombol <b>TEMBAK</b>.</li>
        <li><b>Pintasan</b>: <kbd>H</kbd> bantuan &middot; <kbd>C</kbd> cheat &middot; <kbd>P</kbd> jeda &middot; <kbd>R</kbd> ulang &middot; <kbd>Esc</kbd> tutup panel.</li>
        <li>Habiskan formasi untuk naik level. Formasi makin cepat saat musuh menipis. Jangan biarkan mereka mendarat.</li>
        <li><b>Duel (Bot / Multiplayer)</b>: giliran bergantian 18 detik, total 6 giliran, papan &amp; level sama. Giliran berakhir saat waktu habis atau terkena bom. Skor tertinggi menang. Undian menentukan siapa jalan dulu &amp; posisi pemain.</li>
        <li><b>Skor</b>: musuh +10, level selesai +50. Satu jenis musuh, tanpa bos.</li>
      </ul>`;

    /* ---------------- shell (UI kit) ---------------- */
    const shell = createGameShell(root, {
      prefix: "si",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["wave", "hp"],
        keys: { level: "level", score: "score0", best: "best" },
        values: { level: 1, score0: 0, best: 0 },
      },
      info: [
        { raw: '<span class="game-status si-chip" data-state="idle"><i class="game-status-dot"></i><span data-status>Siap</span></span>' },
        { raw: '<span class="si-chip s0" data-chip="s0"><i class="dot"></i><span data-hud="name0">Kamu</span>&nbsp;<span class="si-lives" data-hud="lives0"></span></span>' },
        { raw: '<span class="si-chip s1" data-chip="s1" hidden><i class="dot"></i><span data-hud="name1">Bot</span>&nbsp;<b data-hud="score1">0</b><span class="si-lives" data-hud="lives1"></span></span>' },
        { raw: '<span class="si-chip" data-chip="turn" hidden>TURN <b data-hud="turn">1/6</b></span>' },
        { raw: '<span class="si-chip si-bar-chip" data-chip="timer" hidden><span class="si-bar"><i data-hud="timerbar"></i></span></span>' },
        { raw: '<span class="si-chip cheat" data-chip="cheat" hidden>CHEAT</span>' },
      ],
      controls: [
        { icon: "gamepad2", label: "Pad", attrs: ' data-ui="pad" aria-label="Toggle control pad" title="Control pad (B)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", `
            <svg class="board" viewBox="0 0 560 520" preserveAspectRatio="xMidYMid meet" aria-label="Papan Space Invaders">
              <g data-el="stars"></g>
              <line x1="14" y1="504" x2="546" y2="504" stroke="#ffffff18" stroke-width="2" stroke-dasharray="4 10"></line>
              <g data-el="fleet"></g><g data-el="ships"></g><g data-el="bullets"></g><g data-el="bombs"></g><g data-el="fx"></g>
              <text data-el="msg" x="280" y="240" text-anchor="middle" font-size="32" font-weight="800" letter-spacing="4" fill="#ffffff"></text>
              <text data-el="msg2" x="280" y="270" text-anchor="middle" font-size="13" letter-spacing="1" fill="#ffffffb0"></text>
            </svg>`);
          return {};
        },
      },
      overlays: {
        menu: {
          title: "Space Invaders",
          body: '<div class="si-tut"><p>Pilih mode. Solo memakai kampanye 100 level handcrafted, lalu endless 101+.</p><p data-el="menuProg"></p><ul><li><b>Solo</b>: habiskan formasi, naik level, progres &amp; skor terbaik disimpan.</li><li><b>Duel</b>: giliran bergantian 18 detik, 6 giliran, skor tertinggi menang.</li><li>Tekan <kbd>H</kbd> untuk bantuan lengkap.</li></ul></div>',
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="start-solo">Solo</button><button class="gui-btn" type="button" data-act="start-bot">Duel vs Bot</button><button class="gui-btn" type="button" data-help>Bantuan</button></div></div>',
        },
        lobby: {
          title: "Duel Multiplayer",
          body: '<div class="si-tut"><p data-el="lobbyNote">Posisi pemain (P1/P2) dan giliran pertama diundi acak saat pertandingan dimulai.</p></div>',
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="start-duel" data-el="lobbyStart">Mulai pertandingan</button><button class="gui-btn" type="button" data-help>Bantuan</button></div></div>',
        },
        help: {
          title: "Cara main",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", paragraphs: ["Tembak formasi invaders, hindari bom. Solo: 100 level kampanye handcrafted, lalu endless 101+ — satu jenis musuh, tanpa bos."] },
            { title: "Controls", items: [
              '<kbd>←</kbd><kbd>→</kbd> / <kbd>A</kbd><kbd>D</kbd>, gerakkan mouse di papan, atau sentuh & geser di papan.',
              '<kbd>Spasi</kbd>, klik / tahan di papan, atau tombol TEMBAK.',
              '<kbd>H</kbd> bantuan · <kbd>C</kbd> cheat · <kbd>P</kbd> jeda · <kbd>R</kbd> ulang · <kbd>Esc</kbd> tutup panel.',
            ] },
            { title: "Rules", items: [
              "Habiskan formasi untuk naik level dan membuka level kampanye berikutnya. Formasi makin cepat saat musuh menipis. Jangan biarkan mereka mendarat.",
              "Setelah level 100, generator endless melanjutkan formasi 101+ tanpa batas.",
              "Duel (Bot / Multiplayer): giliran bergantian 18 detik, total 6 giliran, papan & level sama. Skor tertinggi menang.",
              "Skor: musuh +10, level selesai +50. Satu jenis musuh, tanpa bos.",
            ] },
          ],
          note: "Tekan H untuk membuka lagi",
          primary: "Mengerti", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheat",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "god", label: "God mode" },
            { key: "cheat", value: "rapid", label: "Rapid fire" },
            { key: "cheat", value: "slow", label: "Slow motion" },
            { key: "cheat", value: "nobombs", label: "Tanpa bom" },
            { key: "cheat", value: "x2", label: "Skor x2" },
          ],
          cardActions: [
            { key: "act", value: "cheat-life", label: "+1 nyawa" },
            { key: "act", value: "cheat-skip", label: "Lewati level" },
            { key: "act", value: "cheat-reset", label: "Matikan semua" },
          ],
          note: "Skor terbaik tidak disimpan saat cheat aktif. Tidak tersedia di multiplayer.",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        over: {
          title: '<span data-el="ovTitle">Game over</span>',
          body: '<p data-el="ovSub"></p>',
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="restart" data-el="ovAgain">Main lagi</button><button class="gui-btn" type="button" data-act="rematch" data-el="ovRematch" hidden>Minta rematch</button><button class="gui-btn" type="button" data-act="menu" data-el="ovMenu">Menu</button></div></div>',
        },
      },
      pad: {
        build(padEl, { mk }) {
          padEl.setAttribute("data-chip", "touch");
          const pad = mk("div", { class: "si-touch" }, padEl);
          for (const [hold, label, text, cls] of [["l", "Gerak kiri", "◀", ""], ["r", "Gerak kanan", "▶", ""], ["f", "Tembak", "TEMBAK", "fire"]]) mk("button", { type: "button", class: cls, "data-hold": hold, "aria-label": label, text }, pad);
        },
      },
    });

    /* ---------------- refs ---------------- */
    const $ = (sel) => root.querySelector(sel);
    /* UI-kit alias: standar tombol memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelector("[data-cheats]")?.setAttribute("data-only", "offline");
    root.querySelector("[data-pause]")?.setAttribute("data-only", "offline");
    const svg = $("svg.board");
    const starsG = $('[data-el="stars"]'), fleetG = $('[data-el="fleet"]'), shipsG = $('[data-el="ships"]');
    const bulletsG = $('[data-el="bullets"]'), bombsG = $('[data-el="bombs"]'), fxG = $('[data-el="fx"]');
    const msgEl = $('[data-el="msg"]'), msg2El = $('[data-el="msg2"]');
    const statusWrap = $(".game-status"), statusEl = $("[data-status]");
    const btnPause = $("[data-pause]"), btnCheats = $("[data-cheats]");
    const labelPause = btnPause && btnPause.querySelector(".gui-btn-label");
    const labelCheats = btnCheats && btnCheats.querySelector(".gui-btn-label");
    const hud = {
        name: [$('[data-hud="name0"]'), $('[data-hud="name1"]')],
        score: [$('[data-hud="score0"]'), $('[data-hud="score1"]')],
        lives: [$('[data-hud="lives0"]'), $('[data-hud="lives1"]')],
        level: $('[data-hud="level"]'), best: $('[data-hud="best"]'),
        turn: $('[data-hud="turn"]'), timerbar: $('[data-hud="timerbar"]'),
    };
    const chip = {
        s: [$('[data-chip="s0"]'), $('[data-chip="s1"]')],
        best: $('[data-chip="best"]'), turn: $('[data-chip="turn"]'),
        cheat: $('[data-chip="cheat"]'), timer: $('[data-chip="timer"]'), touch: $('[data-chip="touch"]'),
    };
    const ov = {
        menu: $('[data-ov="menu"]'), lobby: $('[data-ov="lobby"]'), help: $('[data-ov="help"]'),
        cheat: $('[data-ov="cheat"]'), pause: $('[data-ov="pause"]'), over: $('[data-ov="over"]'),
    };
    const lobbyStart = $('[data-el="lobbyStart"]'), lobbyNote = $('[data-el="lobbyNote"]');
    const menuProg = $('[data-el="menuProg"]');
    const ovTitle = $('[data-el="ovTitle"]'), ovSub = $('[data-el="ovSub"]');
    const ovAgain = $('[data-el="ovAgain"]'), ovRematch = $('[data-el="ovRematch"]'), ovMenu = $('[data-el="ovMenu"]');

    /* ---------------- DOM pools ---------------- */
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs) => {
        const el = document.createElementNS(NS, tag);
        if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
        return el;
    };
    const ACC = ["#4f7dff", "#f5a524"];
    for (let i = 0; i < 26; i++) {
        starsG.appendChild(mk("circle", {
            cx: (4 + Math.random() * (W - 8)).toFixed(1), cy: (4 + Math.random() * (H - 8)).toFixed(1),
            r: (0.6 + Math.random() * 0.9).toFixed(2), fill: "#ffffff", opacity: (0.05 + Math.random() * 0.13).toFixed(2),
        }));
    }
    const fleetNodes = [];
    for (let i = 0; i < MAXR * MAXC; i++) {
        const g = mk("g", {});
        g.appendChild(mk("path", { d: ENEMY_D, fill: "#e8eaf0" }));
        g.style.display = "none";
        fleetG.appendChild(g);
        fleetNodes.push(g);
    }
    const shipNodes = ACC.map((c) => {
        const g = mk("g", {});
        g.appendChild(mk("polygon", { points: "18,1 26,11 35,11 35,21 1,21 1,11 10,11", fill: c }));
        shipsG.appendChild(g);
        return g;
    });
    const bulletPool = [], bombPool = [], fxPool = [];
    function ensurePool(pool, g, n, make) {
        while (pool.length < n) { const el = make(); g.appendChild(el); pool.push(el); }
        for (let i = n; i < pool.length; i++) pool[i].style.display = "none";
    }

    /* ---------------- runtime ---------------- */
    let raf = 0, lastT = 0, lastRenderT = 0, pubAcc = 0, pubForce = false, recvT = 0, bombT = 0.9;
    let paused = false, helpOpen = false, cheatOpen = false;

    /* Pause membekukan tick/bot; penanda Date.now() & performance.now()
       digeser saat resume supaya timer tidak meloncat. */
    let clockShift = 0, perfShift = 0, pauseWallAt = 0, pausePerfAt = 0;
    const clockNow = () => Date.now() - clockShift;
    const perfNow = () => (typeof performance !== "undefined" ? performance.now() : Date.now()) - perfShift;

    /* Bantuan internal: tampil sekali pada launch pertama. */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("spaceInvadersHelpSeen") === "1"; } catch (e) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("spaceInvadersHelpSeen", "1"); } catch (e) { /* storage blocked */ }
    }

    let touchOn = false;
    try { touchOn = window.matchMedia("(pointer: coarse)").matches; } catch (e) { }
    const inp = { l: false, r: false, f: false, tx: null };
    let inputDirty = false, lastSend = 0;
    const keys = [{ l: false, r: false, f: false }, { l: false, r: false, f: false }];
    const cd = [0, 0], target = [null, null];
    const cheats = { god: false, rapid: false, slow: false, nobombs: false, x2: false };
    const fx = [];
    const view = { ox: 0, oy: 0, x: [W / 2, W / 2], init: false };
    const botMem = { t: 0, err: 0, errT: 0 };
    const lastLives = [-1, -1];
    /* Progres campaign: key lama (skor level acak) di-reset sekali. */
    migrateLegacyProgress();
    let campaign = loadCampaign();
    let best = campaign.best;

    const anyCheats = () => cheats.god || cheats.rapid || cheats.slow || cheats.nobombs || cheats.x2;
    const mySlot = () => (state ? (online ? state.control[isHost ? "host" : "guest"] : 0) : 0);
    const cellX = (L, c, ox) => L.left + c * CELL_W + CELL_W / 2 + ox;
    const cellY = (L, r, oy) => L.top + r * CELL_H + CELL_H / 2 + oy;
    const simPaused = () => paused || (!online && (helpOpen || cheatOpen));

    /* ---------------- state & flow ---------------- */
    function makeSlots(m) {
        return [
            { name: m === "solo" ? playerName : "Player 1", score: 0, lives: START_LIVES, x: W / 2, invuln: 0, out: false },
            { name: m === "bot" ? "Bot" : "Player 2", score: 0, lives: START_LIVES, x: W / 2, invuln: 0, out: false },
        ];
    }
    function baseState(m, phase) {
        const seed = (Math.random() * 0x7fffffff) | 0;
        const startLevel = m === "solo" ? campaign.unlocked : 1;
        const lvl = m === "solo" ? getLevelDef(startLevel) : genLevel(1, seed);
        return {
            v: 1, mode: m, phase, seed, level: startLevel, lvl,
            ox: 0, oy: 0, dir: 1, aliveN: lvl.count,
            slots: makeSlots(m), control: { host: 0, guest: 1 },
            first: 0, turnIdx: 0, turnT: TURN_TIME, active: 0,
            bullets: [], bombs: [], winner: -1, reason: "", cheated: false,
            msg: "", msg2: "", msgT: 0,
        };
    }
    function setPhase(p) { state.phase = p; pubForce = true; }
    function setMsg(m, m2, t) { state.msg = m; state.msg2 = m2 || ""; state.msgT = t; }
    function regenLevel() {
        state.lvl = state.mode === "solo" ? getLevelDef(state.level) : genLevel(state.level, state.seed);
        state.aliveN = state.lvl.count;
        state.ox = 0; state.oy = 0; state.dir = 1;
        state.bullets.length = 0; state.bombs.length = 0;
        bombT = 0.9;
    }
    function turnLabel(s) {
        if (state.mode === "bot") return s === 0 ? "GILIRAN KAMU" : "GILIRAN BOT";
        return "GILIRAN P" + (s + 1) + (s === mySlot() ? " (KAMU)" : "");
    }
    function levelIntro() {
        setPhase("intro");
        const tag = state.level > CAMPAIGN_TOTAL ? "ENDLESS " + state.level : "LEVEL " + state.level + "/" + CAMPAIGN_TOTAL;
        setMsg(tag, (state.lvl.name || state.lvl.pat) + " \u00b7 " + state.aliveN + " musuh", 1.2);
    }
    function startTurn() {
        state.active = (state.first + state.turnIdx) % 2;
        state.turnT = TURN_TIME;
        state.slots[state.active].invuln = 1.2;
        state.bullets.length = 0; state.bombs.length = 0;
        keys[0] = { l: false, r: false, f: false };
        keys[1] = { l: false, r: false, f: false };
        target[0] = null; target[1] = null;
        bombT = 0.8;
        if ((!online || isHost) && state.active === mySlot()) {
            keys[state.active] = { l: inp.l, r: inp.r, f: inp.f };
            target[state.active] = inp.tx;
        }
        setPhase("intro");
        setMsg(turnLabel(state.active), "Level " + state.level + " \u00b7 " + TURN_TIME + " detik", 1.2);
    }
    function startMatch(m) {
        if (paused) setPaused(false);
        state = baseState(m, "menu");
        if (m !== "solo") {
            state.slots[0].x = W * 0.35;
            state.slots[1].x = W * 0.65;
            /* undian posisi pemain (multiplayer) */
            if (m === "duel") state.control = Math.random() < 0.5 ? { host: 0, guest: 1 } : { host: 1, guest: 0 };
            /* undian siapa jalan duluan */
            state.first = (Math.random() * 2) | 0;
            state.active = state.first;
        }
        state.cheated = !online && anyCheats();
        paused = false; helpOpen = false; cheatOpen = false;
        keys[0] = { l: false, r: false, f: false };
        keys[1] = { l: false, r: false, f: false };
        cd[0] = 0; cd[1] = 0; target[0] = null; target[1] = null;
        inp.l = false; inp.r = false; inp.f = false; inp.tx = null;
        bombT = 0.9; fx.length = 0; view.init = false;
        if (m === "solo") levelIntro();
        else {
            setPhase("flip");
            const who = m === "bot" ? (state.first === 0 ? "Kamu" : "Bot") : "P" + (state.first + 1);
            setMsg("UNDIAN", who + " jalan dulu" + (m === "duel" ? " \u00b7 Kamu P" + (mySlot() + 1) : ""), 1.6);
        }
        pubForce = true;
    }
    function addScore(s, basePts) {
        const mult = !online && cheats.x2 ? 2 : 1;
        state.slots[s].score += basePts * mult;
        return basePts * mult;
    }
    function finish(reason) {
        setPhase("over");
        state.reason = reason;
        state.msgT = 0;
        const a = state.slots[0], b = state.slots[1];
        if (state.mode === "solo") state.winner = a.lives > 0 ? 0 : -1;
        else if (a.out && !b.out) state.winner = 1;
        else if (b.out && !a.out) state.winner = 0;
        else if (a.score !== b.score) state.winner = a.score > b.score ? 0 : 1;
        else if (a.lives !== b.lives) state.winner = a.lives > b.lives ? 0 : 1;
        else state.winner = 2;
        if (!online && state.mode === "solo" && !state.cheated && a.score > best) {
            best = a.score;
            campaign.best = best;
            saveCampaign(campaign);
        }
        pubForce = true;
    }
    function endTurn() {
        state.turnIdx++;
        if (state.turnIdx >= TURNS_TOTAL || state.slots[0].out || state.slots[1].out) {
            finish("Pertandingan selesai (" + TURNS_TOTAL + " giliran).");
            return;
        }
        setPhase("turnend");
        setMsg("GANTI GILIRAN", turnLabel((state.first + state.turnIdx) % 2), 0.9);
    }
    function poof(x, y, c) { fx.push({ x, y, t: 0, c }); if (fx.length > 24) fx.shift(); }
    function hitPlayer(s) {
        const sl = state.slots[s];
        sl.lives--;
        poof(sl.x, SHIP_Y + 10, "#ff6b6b");
        if (state.mode === "solo") {
            if (sl.lives <= 0) finish("Pesawatmu hancur.");
            else sl.invuln = 1.8;
        } else if (sl.lives <= 0) {
            sl.out = true;
            finish((state.mode === "bot" ? (s === 0 ? "Kamu" : "Bot") : "P" + (s + 1)) + " kehabisan nyawa.");
        } else {
            sl.invuln = 0;
            endTurn();
        }
        pubForce = true;
    }
    function breach(s) {
        state.oy = 0;
        poof(W / 2, SHIP_Y - 24, "#ff6b6b");
        if (!online && cheats.god) { setMsg("MEREKA MENEROBOS", "God mode: formasi kembali ke atas", 1.0); return; }
        hitPlayer(s);
        if (state.phase === "play") setMsg("MEREKA MENEROBOS", "Formasi kembali ke atas", 1.0);
    }
    function clearLevel() {
        const pts = addScore(state.active, 50);
        state.level++;
        if (state.mode === "solo" && !state.cheated) {
            const next = Math.min(state.level, CAMPAIGN_TOTAL + 1);
            if (campaign.unlocked < next) { campaign.unlocked = next; saveCampaign(campaign); }
        }
        regenLevel();
        setMsg("LEVEL CLEAR +" + pts, "Level " + state.level + " \u00b7 " + (state.lvl.name || state.lvl.pat), 1.1);
    }
    function killInvader(r, c) {
        const L = state.lvl;
        L.cells[r * L.cols + c] = 0;
        state.aliveN--;
        addScore(state.active, 10);
        poof(cellX(L, c, state.ox), cellY(L, r, state.oy), "#fde68a");
        if (state.aliveN <= 0) { clearLevel(); return true; }
        return false;
    }
    function spawnBullet(s) {
        state.bullets.push({ x: state.slots[s].x, y: SHIP_Y - 12, o: s });
    }
    function dropBomb() {
        const L = state.lvl, cands = [];
        for (let c = 0; c < L.cols; c++)
            for (let r = L.rows - 1; r >= 0; r--)
                if (L.cells[r * L.cols + c]) { cands.push([r, c]); break; }
        if (!cands.length) return;
        const p = cands[(Math.random() * cands.length) | 0];
        state.bombs.push({ x: cellX(L, p[1], state.ox), y: cellY(L, p[0], state.oy) + 10 });
    }

    /* ---------------- actions (template) ---------------- */
    function applyAction(action, actorConn) {
        if (!state || !action || typeof action !== "object") return;
        const t = action.t;
        if (t === "input") {
            const slot = state.control[actorConn === 0 ? "host" : "guest"];
            if (state.phase !== "play" || slot !== state.active) return;
            keys[slot] = { l: !!action.l, r: !!action.r, f: !!action.f };
            target[slot] = typeof action.tx === "number" ? clamp(action.tx, 22, W - 22) : null;
            return;
        }
        if (t === "start") {
            if (actorConn !== 0) return;
            const m = online ? "duel" : action.mode === "solo" ? "solo" : "bot";
            startMatch(m);
            return;
        }
        if (t === "rematch") {
            if (online && state.phase === "over") startMatch("duel");
            return;
        }
        if (online) return; /* cheat hanya offline */
        if (t === "cheat") {
            state.cheated = state.cheated || anyCheats();
            if (cheats.nobombs) state.bombs.length = 0;
            root.querySelectorAll("[data-cheat]").forEach((i) => {
            const on = !!cheats[i.dataset.cheat];
            i.classList.toggle("on", on);
            const em = i.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
            pubForce = true;
            return;
        }
        if (t === "cheat-life") {
            const sl = state.slots[mySlot()];
            sl.lives = Math.min(sl.lives + 1, 5);
            state.cheated = true; pubForce = true;
            return;
        }
        if (t === "cheat-skip") {
            if (state.phase === "menu" || state.phase === "over") return;
            state.level++;
            regenLevel();
            state.cheated = true;
            setMsg("LEVEL " + state.level, state.lvl.pat + " \u00b7 " + state.aliveN + " musuh", 1.0);
            return;
        }
        if (t === "cheat-reset") {
            for (const k in cheats) cheats[k] = false;
            root.querySelectorAll("[data-cheat]").forEach((i) => {
            i.classList.remove("on");
            const em = i.querySelector("em");
            if (em) em.textContent = "OFF";
        });
            pubForce = true;
        }
    }
    function submitAction(action) {
        if (online && !isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, myConn);
    }
    function publish() {
        render();
        if (online && isHost && state) {
            const snap = JSON.parse(JSON.stringify(state, (k, v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v)));
            room.publishState(snap).catch(console.warn);
        }
    }

    /* ---------------- bot ---------------- */
    function botThink(dt) {
        const sl = state.slots[1], L = state.lvl;
        botMem.errT -= dt;
        if (botMem.errT <= 0) { botMem.errT = 0.35; botMem.err = (Math.random() * 2 - 1) * 10; }
        botMem.t -= dt;
        if (botMem.t > 0) return;
        botMem.t = 0.1 + Math.random() * 0.08;
        /* hindari bom */
        for (const b of state.bombs) {
            if (b.y > H * 0.42 && Math.abs(b.x - sl.x) < 30) {
                let d = sl.x >= b.x ? 1 : -1;
                if (sl.x > W - 60) d = -1;
                if (sl.x < 60) d = 1;
                keys[1] = { l: d < 0, r: d > 0, f: true };
                target[1] = null;
                return;
            }
        }
        /* bidik kolom terbawah terdekat, dengan sedikit error */
        const travel = (SHIP_Y - 150) / BULLET_V;
        const spd = fleetSpeed(L, state.aliveN);
        let bx = sl.x, bd = Infinity;
        for (let c = 0; c < L.cols; c++) {
            for (let r = L.rows - 1; r >= 0; r--) {
                if (!L.cells[r * L.cols + c]) continue;
                const px = cellX(L, c, state.ox) + state.dir * spd * travel;
                const d = Math.abs(px - sl.x);
                if (d < bd) { bd = d; bx = px; }
                break;
            }
        }
        const aim = clamp(bx + botMem.err, 22, W - 22);
        keys[1] = { l: sl.x > aim + 5, r: sl.x < aim - 5, f: true };
        target[1] = null;
    }

    /* ---------------- simulation (host / offline) ---------------- */
    function updateBullets(dt) {
        const L = state.lvl;
        for (let i = state.bullets.length - 1; i >= 0; i--) {
            const b = state.bullets[i];
            let rem = BULLET_V * dt, dead = false;
            while (rem > 0 && !dead) {
                const h = Math.min(rem, 8);
                b.y -= h; rem -= h;
                if (b.y < 6) { dead = true; break; }
                for (let r = 0; r < L.rows && !dead; r++) {
                    for (let c = 0; c < L.cols; c++) {
                        if (!L.cells[r * L.cols + c]) continue;
                        const cx = cellX(L, c, state.ox), cy = cellY(L, r, state.oy);
                        if (b.x > cx - 13.5 && b.x < cx + 13.5 && b.y < cy + 9 && b.y + 10 > cy - 9) {
                            if (killInvader(r, c)) return; /* level regen: array peluru dikosongkan */
                            dead = true;
                            break;
                        }
                    }
                }
            }
            if (dead) state.bullets.splice(i, 1);
        }
    }
    function updateBombs(dt) {
        const L = state.lvl, sl = state.slots[state.active];
        for (let i = state.bombs.length - 1; i >= 0; i--) {
            const b = state.bombs[i];
            let rem = L.bombV * dt, dead = false;
            while (rem > 0 && !dead) {
                const h = Math.min(rem, 8);
                b.y += h; rem -= h;
                if (b.y > H - 12) { dead = true; break; }
                if (sl.invuln <= 0 && !(!online && cheats.god) &&
                    b.x > sl.x - 16 && b.x < sl.x + 16 && b.y + 10 > SHIP_Y + 2 && b.y < SHIP_Y + 21) {
                    dead = true;
                    hitPlayer(state.active);
                    break;
                }
            }
            if (dead) state.bombs.splice(i, 1);
            if (state.phase !== "play") return;
        }
    }
    function simulate(dt) {
        if (!state) return;
        if (state.msgT > 0) state.msgT -= dt;
        const ph = state.phase;
        if (ph === "flip" && state.msgT <= 0) startTurn();
        else if (ph === "intro" && state.msgT <= 0) setPhase("play");
        else if (ph === "turnend" && state.msgT <= 0) startTurn();
        if (state.phase !== "play") return;

        const s = state.active, sl = state.slots[s], L = state.lvl;
        if (state.mode === "bot" && s === 1) botThink(dt);

        /* gerak pemain */
        const k = keys[s];
        let mv = 0;
        if (k.l) mv--;
        if (k.r) mv++;
        if (mv) { sl.x = clamp(sl.x + mv * PLAYER_SPEED * dt, 22, W - 22); target[s] = null; }
        else if (target[s] != null) {
            const d = target[s] - sl.x, step = PLAYER_SPEED * dt;
            sl.x += Math.abs(d) <= step ? d : (d > 0 ? step : -step);
        }
        /* tembak */
        cd[s] -= dt;
        if (k.f && cd[s] <= 0) {
            cd[s] = !online && cheats.rapid ? CD_RAPID : CD;
            spawnBullet(s);
        }
        /* armada */
        const spd = fleetSpeed(L, state.aliveN) * (!online && cheats.slow ? 0.4 : 1);
        state.ox += state.dir * spd * dt;
        let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let r = 0; r < L.rows; r++) {
            for (let c = 0; c < L.cols; c++) {
                if (!L.cells[r * L.cols + c]) continue;
                const cx = cellX(L, c, state.ox), cy = cellY(L, r, state.oy);
                if (cx - ENEMY_HW < minX) minX = cx - ENEMY_HW;
                if (cx + ENEMY_HW > maxX) maxX = cx + ENEMY_HW;
                if (cy + ENEMY_HH > maxY) maxY = cy + ENEMY_HH;
            }
        }
        if (state.dir > 0 && maxX >= W - 8) { state.dir = -1; state.oy += L.descent; }
        else if (state.dir < 0 && minX <= 8) { state.dir = 1; state.oy += L.descent; }
        if (maxY >= SHIP_Y - 10) {
            breach(s);
            if (state.phase !== "play") return;
        }
        /* bom */
        if (!online && cheats.nobombs) state.bombs.length = 0;
        else {
            bombT -= dt;
            if (bombT <= 0 && state.bombs.length < L.maxBombs && state.aliveN > 0) {
                dropBomb();
                bombT = L.bombInt * (0.55 + Math.random() * 0.9);
            }
        }
        updateBombs(dt);
        if (state.phase !== "play") return;
        updateBullets(dt);
        if (state.phase !== "play") return;
        /* invulnerability & timer giliran */
        for (let i = 0; i < 2; i++) if (state.slots[i].invuln > 0) state.slots[i].invuln -= dt;
        if (state.mode !== "solo") {
            state.turnT -= dt;
            if (state.turnT <= 0) endTurn();
        }
    }

    /* ---------------- render ---------------- */
    function livesHtml(n, acc) {
        let h = "";
        for (let i = 0; i < Math.max(n, 0); i++)
            h += '<svg viewBox="0 0 36 22" width="15" height="10" aria-hidden="true"><polygon points="18,1 26,11 35,11 35,21 1,21 1,11 10,11" fill="' + acc + '"></polygon></svg>';
        return h || '<span style="opacity:.4">&mdash;</span>';
    }
    function dispName(s) {
        if (state.mode === "solo") return playerName;
        if (state.mode === "bot") return s === 0 ? "Kamu" : "Bot";
        return "P" + (s + 1) + (s === mySlot() ? " (kamu)" : "");
    }
    function statusInfo() {
        const ph = state.phase;
        if (simPaused() && ph !== "menu" && ph !== "lobby" && ph !== "over") return ["Jeda", "wait"];
        if (ph === "menu") return ["Siap", "idle"];
        if (ph === "lobby") return ["Menunggu", "wait"];
        if (ph === "flip") return ["Undian\u2026", "wait"];
        if (ph === "over") {
            if (state.mode === "solo") return [state.winner === 0 ? "Selesai" : "Game over", "over"];
            return [state.winner === 2 ? "Seri" : (state.mode === "bot" ? (state.winner === 0 ? "Kamu menang" : "Bot menang") : "P" + (state.winner + 1) + " menang"), "over"];
        }
        if (state.mode === "solo") return ["Level " + state.level, "play"];
        const who = state.active === mySlot() ? "Giliranmu" : "Giliran " + (state.mode === "bot" ? "bot" : "P" + (state.active + 1));
        return [who + " \u00b7 " + Math.max(Math.ceil(state.turnT), 0) + "s", "play"];
    }
    function render() {
        shell.app.classList.toggle("touch", touchOn);
        if (labelPause) labelPause.textContent = paused ? "Resume" : "Pause";
        if (btnPause) {
            btnPause.setAttribute("aria-label", paused ? "Resume" : "Pause");
            btnPause.setAttribute("title", (paused ? "Resume" : "Pause") + " (P)");
        }
        if (btnCheats) btnCheats.classList.toggle("on", anyCheats());
        if (labelCheats) labelCheats.textContent = anyCheats() ? "Cheats!" : "Cheats";
        if (!state) {
            statusEl.textContent = "Menghubungkan\u2026";
            statusWrap.setAttribute("data-state", "wait");
            for (const k in ov) ov[k].hidden = k !== (helpOpen ? "help" : "lobby");
            lobbyStart.hidden = true;
            lobbyNote.textContent = "Menunggu host menyiapkan pertandingan\u2026";
            return;
        }
        const now = perfNow();
        const dtR = lastRenderT ? clamp((now - lastRenderT) / 1000, 0, 0.05) : 0.016;
        lastRenderT = now;
        const L = state.lvl;
        const guest = online && !isHost;
        const ex = guest ? clamp((now - recvT) / 1000, 0, 0.25) : 0;
        const spd = fleetSpeed(L, state.aliveN);
        const tOx = state.ox + state.dir * spd * ex;
        if (!view.init) {
            view.ox = tOx; view.oy = state.oy;
            view.x[0] = state.slots[0].x; view.x[1] = state.slots[1].x;
            view.init = true;
        }
        const sm = guest ? 1 - Math.exp(-14 * dtR) : 1;
        view.ox += (tOx - view.ox) * sm;
        view.oy += (state.oy - view.oy) * sm;
        view.x[0] += (state.slots[0].x - view.x[0]) * sm;
        view.x[1] += (state.slots[1].x - view.x[1]) * sm;

        /* formasi musuh (satu jenis, tanpa bos) */
        const total = L.rows * L.cols;
        for (let i = 0; i < fleetNodes.length; i++) {
            const node = fleetNodes[i];
            if (i < total && L.cells[i]) {
                const r = (i / L.cols) | 0, c = i % L.cols;
                node.setAttribute("transform", "translate(" + (cellX(L, c, view.ox) - ENEMY_HW).toFixed(1) + " " + (cellY(L, r, view.oy) - ENEMY_HH).toFixed(1) + ")");
                node.style.display = "";
            } else node.style.display = "none";
        }
        /* pesawat */
        const duel = state.mode !== "solo";
        for (let s = 0; s < 2; s++) {
            const node = shipNodes[s];
            if (!duel && s === 1) { node.style.display = "none"; continue; }
            node.style.display = "";
            node.setAttribute("transform", "translate(" + (view.x[s] - 18).toFixed(1) + " " + SHIP_Y + ")");
            const sl = state.slots[s];
            let op = 1;
            if (duel && s !== state.active) op = 0.22;
            else if (sl.invuln > 0 && state.phase === "play") op = Math.floor(sl.invuln * 12) % 2 ? 0.25 : 1;
            if (sl.out) op = 0.1;
            node.style.opacity = String(op);
        }
        /* peluru & bom (guest: ekstrapolasi posisi antar-snapshot) */
        ensurePool(bulletPool, bulletsG, state.bullets.length, () => mk("rect", { x: 0, y: 0, width: 3, height: 10, rx: 1.5 }));
        for (let i = 0; i < state.bullets.length; i++) {
            const b = state.bullets[i], el = bulletPool[i];
            el.setAttribute("transform", "translate(" + (b.x - 1.5).toFixed(1) + " " + (b.y - BULLET_V * ex).toFixed(1) + ")");
            el.setAttribute("fill", ACC[b.o] || ACC[0]);
            el.style.display = "";
        }
        ensurePool(bombPool, bombsG, state.bombs.length, () => mk("rect", { x: 0, y: 0, width: 4, height: 10, rx: 2, fill: "#ff6b6b" }));
        for (let i = 0; i < state.bombs.length; i++) {
            const b = state.bombs[i], el = bombPool[i];
            el.setAttribute("transform", "translate(" + (b.x - 2).toFixed(1) + " " + (b.y + L.bombV * ex).toFixed(1) + ")");
            el.style.display = "";
        }
        /* efek */
        for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dtR; if (fx[i].t >= 0.32) fx.splice(i, 1); }
        ensurePool(fxPool, fxG, fx.length, () => mk("circle", { fill: "none", "stroke-width": 3 }));
        for (let i = 0; i < fx.length; i++) {
            const p = fx[i], el = fxPool[i], k = p.t / 0.32;
            el.setAttribute("cx", p.x.toFixed(1));
            el.setAttribute("cy", p.y.toFixed(1));
            el.setAttribute("r", (4 + 14 * k).toFixed(1));
            el.setAttribute("stroke", p.c);
            el.setAttribute("opacity", (1 - k).toFixed(2));
            el.style.display = "";
        }
        /* banner */
        const mt = state.msgT - ex;
        if (mt > 0 && state.msg) {
            msgEl.textContent = state.msg;
            msg2El.textContent = state.msg2;
            const op = clamp(mt / 0.35, 0, 1).toFixed(2);
            msgEl.setAttribute("opacity", op);
            msg2El.setAttribute("opacity", op);
        } else {
            msgEl.textContent = "";
            msg2El.textContent = "";
        }
        /* HUD */
        for (let s = 0; s < 2; s++) {
            hud.name[s].textContent = dispName(s);
            hud.score[s].textContent = String(state.slots[s].score);
            if (lastLives[s] !== state.slots[s].lives) {
                lastLives[s] = state.slots[s].lives;
                hud.lives[s].innerHTML = livesHtml(state.slots[s].lives, ACC[s]);
            }
            chip.s[s].classList.toggle("onturn", duel && s === state.active && state.phase !== "over");
        }
        chip.s[1].hidden = !duel;
        chip.best.hidden = !(state.mode === "solo" || (!online && state.phase === "menu"));
        chip.turn.hidden = !duel;
        chip.timer.hidden = !duel || state.phase === "over" || state.phase === "lobby";
        chip.cheat.hidden = !state.cheated;
        chip.touch.hidden = !touchOn;
        hud.level.textContent = state.mode === "solo" ? levelLabel(state.level) : String(state.level);
        hud.best.textContent = String(best);
        hud.turn.textContent = Math.min(state.turnIdx + 1, TURNS_TOTAL) + "/" + TURNS_TOTAL;
        hud.timerbar.style.width = (clamp(state.turnT / TURN_TIME, 0, 1) * 100).toFixed(1) + "%";
        hud.timerbar.style.background = ACC[state.active];
        const st = statusInfo();
        statusEl.textContent = st[0];
        statusWrap.setAttribute("data-state", st[1]);
        /* overlay */
        let openOv = null;
        if (helpOpen) openOv = "help";
        else if (cheatOpen) openOv = "cheat";
        else if (paused && state.phase !== "menu" && state.phase !== "lobby" && state.phase !== "over") openOv = "pause";
        else if (state.phase === "menu") openOv = "menu";
        else if (state.phase === "lobby") openOv = "lobby";
        else if (state.phase === "over") openOv = "over";
        for (const k in ov) ov[k].hidden = k !== openOv;
        if (openOv === "menu" && menuProg) {
            menuProg.textContent = campaign.unlocked > CAMPAIGN_TOTAL
                ? "Kampanye selesai \u00b7 endless 101+ terbuka \u00b7 skor terbaik " + best
                : "Kampanye: level " + campaign.unlocked + "/" + CAMPAIGN_TOTAL + " \u00b7 " + LEVELS[campaign.unlocked - 1].name + " \u00b7 skor terbaik " + best;
        }
        if (openOv === "lobby") {
            lobbyStart.hidden = !isHost;
            lobbyNote.textContent = isHost
                ? "Posisi pemain (P1/P2) dan giliran pertama diundi acak saat pertandingan dimulai."
                : "Menunggu host memulai pertandingan. Posisi & giliran pertama diundi acak.";
        }
        if (openOv === "over") {
            const a = state.slots[0], b = state.slots[1];
            if (state.mode === "solo") {
                ovTitle.textContent = state.winner === 0 ? "Selesai!" : "Game over";
                ovSub.textContent = state.reason + " Skor: " + a.score + " \u00b7 Level " + state.level + " \u00b7 Terbaik " + best + (state.cheated ? " \u00b7 (cheat aktif: skor tidak disimpan)" : "");
            } else if (state.mode === "bot") {
                ovTitle.textContent = state.winner === 2 ? "Seri" : state.winner === 0 ? "Kamu menang!" : "Bot menang";
                ovSub.textContent = state.reason + " Kamu " + a.score + " \u00b7 Bot " + b.score + (state.cheated ? " \u00b7 (cheat aktif)" : "");
            } else {
                ovTitle.textContent = state.winner === 2 ? "Seri" : "P" + (state.winner + 1) + " menang" + (state.winner === mySlot() ? " \u2014 itu kamu!" : "");
                ovSub.textContent = state.reason + " P1 " + a.score + " \u00b7 P2 " + b.score + " \u00b7 Kamu P" + (mySlot() + 1);
            }
            ovAgain.hidden = online && !isHost;
            ovRematch.hidden = !(online && !isHost);
            ovMenu.hidden = online;
        }
    }

    /* ---------------- input ---------------- */
    function sendInput(force) {
        const now = perfNow();
        if (!force && now - lastSend < 60) { inputDirty = true; return; }
        lastSend = now;
        inputDirty = false;
        submitAction({ t: "input", l: inp.l, r: inp.r, f: inp.f, tx: inp.tx });
    }
    function setKey(k, v) {
        if (inp[k] === v) return false;
        inp[k] = v;
        if (k !== "f" && v) inp.tx = null;
        return true;
    }
    function setPaused(v) {
        v = Boolean(v);
        if (paused === v) return;
        paused = v;
        if (v) {
            inp.l = false; inp.r = false; inp.f = false; inp.tx = null;
            sendInput(true);
            pauseWallAt = clockNow(); pausePerfAt = perfNow();
        } else {
            if (pausePerfAt) {
                clockShift += Math.max(0, clockNow() - pauseWallAt);
                perfShift += Math.max(0, perfNow() - pausePerfAt);
                pauseWallAt = 0; pausePerfAt = 0;
            }
            lastT = 0; /* tidak ada loncatan dt pada frame pertama setelah resume */
        }
        render();
    }
    function togglePause() {
        if (online || !state) return;
        const ph = state.phase;
        if (ph === "menu" || ph === "lobby" || ph === "over") return;
        setPaused(!paused);
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }
    function toggleCheat(on) {
        if (online) return;
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        render();
    }
    function closeTop() {
        if (helpOpen) toggleHelp(false);
        else if (cheatOpen) toggleCheat(false);
        else if (paused) setPaused(false);
    }
    function doRestart() {
        if (!state) return;
        if (online) {
            if (isHost) submitAction({ t: "start", mode: "duel" });
            else if (state.phase === "over") submitAction({ t: "rematch" });
            return;
        }
        if (state.phase === "menu") return;
        submitAction({ t: "start", mode: state.mode });
    }

    function onKeyDown(e) {
        const c = e.code;
        if (c === "ArrowLeft" || c === "ArrowRight" || c === "ArrowUp" || c === "ArrowDown" || c === "Space") e.preventDefault();
        if (e.repeat) return;
        /* prioritas: help → cheats → pause → Escape → aksi game */
        if (c === "KeyH") { toggleHelp(); return; }
        if (c === "KeyC") { if (!helpOpen) toggleCheat(); return; }
        if (c === "KeyP") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheat(false);
            else togglePause();
            return;
        }
        if (c === "Escape") { closeTop(); return; }
        if (c === "KeyR") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheat(false);
            else doRestart();
            return;
        }
        if (c === "KeyB") { touchOn = !touchOn; render(); return; }
        if (helpOpen || cheatOpen) return;
        let changed = false;
        if (c === "ArrowLeft" || c === "KeyA") changed = setKey("l", true);
        else if (c === "ArrowRight" || c === "KeyD") changed = setKey("r", true);
        else if (c === "Space") changed = setKey("f", true);
        if (changed) {
            if (paused && !online) setPaused(false);
            sendInput(true);
        }
    }
    function onKeyUp(e) {
        const c = e.code;
        let changed = false;
        if (c === "ArrowLeft" || c === "KeyA") changed = setKey("l", false);
        else if (c === "ArrowRight" || c === "KeyD") changed = setKey("r", false);
        else if (c === "Space") changed = setKey("f", false);
        if (changed) sendInput(true);
    }

    /* mouse & sentuh langsung di papan */
    function boardX(e) {
        const r = svg.getBoundingClientRect();
        const sc = Math.min(r.width / W, r.height / H) || 1;
        const pad = (r.width - W * sc) / 2;
        return (e.clientX - r.left - pad) / sc;
    }
    let boardDown = false;
    function onBoardMove(e) {
        if (!state || state.phase !== "play") return;
        if (e.pointerType !== "mouse" && !boardDown) return;
        const x = clamp(boardX(e), 22, W - 22);
        if (inp.tx === x) return;
        inp.tx = x; inp.l = false; inp.r = false;
        sendInput(false);
    }
    function onBoardDown(e) {
        if (!state) return;
        e.preventDefault();
        boardDown = true;
        try { svg.setPointerCapture(e.pointerId); } catch (err) { }
        if (state.phase === "play") {
            inp.tx = clamp(boardX(e), 22, W - 22);
            inp.f = true;
            if (paused && !online) setPaused(false);
            sendInput(true);
        }
    }
    function onBoardUp() {
        boardDown = false;
        if (inp.f) { inp.f = false; sendInput(true); }
    }
    function onBoardLeave() {
        boardDown = false;
        inp.f = false; inp.tx = null;
        sendInput(true);
    }
    svg.addEventListener("pointermove", onBoardMove);
    svg.addEventListener("pointerdown", onBoardDown);
    svg.addEventListener("pointerup", onBoardUp);
    svg.addEventListener("pointercancel", onBoardUp);
    svg.addEventListener("pointerleave", onBoardLeave);

    /* tombol virtual (mobile) */
    root.querySelectorAll("[data-hold]").forEach((b) => {
        const k = b.dataset.hold;
        const down = (e) => {
            e.preventDefault();
            try { b.setPointerCapture(e.pointerId); } catch (err) { }
            if (paused && !online) setPaused(false);
            if (setKey(k, true)) sendInput(true);
        };
        const up = () => { if (setKey(k, false)) sendInput(true); };
        b.addEventListener("pointerdown", down);
        b.addEventListener("pointerup", up);
        b.addEventListener("pointercancel", up);
        b.addEventListener("pointerleave", up);
    });

    /* klik (template handleClick) */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        let b = t.closest("[data-exit],[data-help],[data-help-close],[data-cheats],[data-pause],[data-resume],[data-restart],[data-ui],[data-act]");
        if (!b) return;
        if (b.hasAttribute("data-exit")) { onExit(); return; }
        if (b.hasAttribute("data-help-close")) { toggleHelp(false); b.blur(); return; }
        if (b.hasAttribute("data-help")) { toggleHelp(); b.blur(); return; }
        if (b.hasAttribute("data-cheats")) { toggleCheat(); b.blur(); return; }
        if (b.hasAttribute("data-pause")) { togglePause(); b.blur(); return; }
        if (b.hasAttribute("data-resume")) { setPaused(false); b.blur(); return; }
        if (b.hasAttribute("data-restart")) { doRestart(); b.blur(); return; }
        if (b.hasAttribute("data-ui")) {
            if (b.dataset.ui === "pad") { touchOn = !touchOn; render(); }
            b.blur();
            return;
        }
        b = t.closest("[data-act]");
        if (!b) return;
        const a = b.dataset.act;
        if (a === "start-solo") submitAction({ t: "start", mode: "solo" });
        else if (a === "start-bot") submitAction({ t: "start", mode: "bot" });
        else if (a === "start-duel") submitAction({ t: "start", mode: "duel" });
        else if (a === "restart") doRestart();
        else if (a === "rematch") submitAction({ t: "rematch" });
        else if (a === "menu") { if (!online && state) { state.phase = "menu"; pubForce = true; } }
        else if (a === "resume") setPaused(false);
        else if (a === "pause") togglePause();
        else if (a === "help") toggleHelp();
        else if (a === "help-close") toggleHelp(false);
        else if (a === "cheat-open") toggleCheat();
        else if (a === "cheat-close") toggleCheat(false);
        else if (a === "cheat-life") submitAction({ t: "cheat-life" });
        else if (a === "cheat-skip") submitAction({ t: "cheat-skip" });
        else if (a === "cheat-reset") submitAction({ t: "cheat-reset" });
        else if (a === "touch-toggle") { touchOn = !touchOn; render(); }
        if (typeof b.blur === "function") b.blur();
    }
    function handleChange(event) {
        const c = event.target.closest("[data-cheat]");
        if (!c || online) return;
        const k = c.dataset.cheat;
        if (!(k in cheats)) return;
        cheats[k] = !cheats[k];
        c.classList.toggle("on", cheats[k]);
        const em = c.querySelector("em");
        if (em) em.textContent = cheats[k] ? "ON" : "OFF";
        submitAction({ t: "cheat" });
    }
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    const onVis = () => {
        if (document.hidden && !online && state &&
            (state.phase === "play" || state.phase === "intro" || state.phase === "flip" || state.phase === "turnend"))
            setPaused(true);
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onVis);

    /* ---------------- mode wiring (template) ---------------- */
    const unsubs = [];
    const keep = (u) => { if (typeof u === "function") unsubs.push(u); };
    function onGuestState(next) {
        if (!next || !next.lvl) return;
        const prev = state;
        state = next;
        recvT = perfNow();
        if (prev && prev.lvl && prev.level === state.level && prev.lvl.rows === state.lvl.rows && prev.lvl.cols === state.lvl.cols) {
            for (let i = 0; i < state.lvl.cells.length; i++) {
                if (prev.lvl.cells[i] && !state.lvl.cells[i]) {
                    const r = (i / state.lvl.cols) | 0, c = i % state.lvl.cols;
                    poof(cellX(state.lvl, c, state.ox), cellY(state.lvl, r, state.oy), "#fde68a");
                }
            }
        }
        if (prev && prev.slots) {
            for (let s = 0; s < 2; s++)
                if (state.slots[s].lives < prev.slots[s].lives) poof(state.slots[s].x, SHIP_Y + 10, "#ff6b6b");
        }
        if (prev && state.phase === "play" && state.active === mySlot() && (prev.active !== state.active || prev.phase !== "play"))
            sendInput(true);
    }
    root.querySelectorAll('[data-only="offline"]').forEach((b) => { b.hidden = online; });
    if (online && !isHost) root.querySelectorAll('[data-act="restart"]').forEach((b) => { b.hidden = true; });

    if (online) {
        if (isHost) {
            state = baseState("duel", "lobby");
            publish();
            keep(room.onAction((action) => applyAction(action, 1)));
        } else {
            keep(room.onState(onGuestState));
        }
        keep(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
    } else {
        state = baseState("solo", "menu");
        render();
    }

    /* ---------------- loop ---------------- */
    function tick(t) {
        raf = requestAnimationFrame(tick);
        if (!lastT) lastT = t;
        let dt = (t - lastT) / 1000;
        lastT = t;
        dt = clamp(dt, 0, 0.05);
        const canSim = state && (!online || isHost) && !simPaused() &&
            (state.phase === "flip" || state.phase === "intro" || state.phase === "play" || state.phase === "turnend");
        if (canSim) simulate(dt);
        if (online && isHost && state) {
            pubAcc += dt;
            if (pubForce || pubAcc >= 0.1) { pubAcc = 0; pubForce = false; publish(); }
            else render();
        } else render();
        if (inputDirty) sendInput(false);
    }
    raf = requestAnimationFrame(tick);

    /* ---------------- destroy (template) ---------------- */
    return {
        destroy() {
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            document.removeEventListener("visibilitychange", onVis);
            window.removeEventListener("blur", onVis);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            svg.removeEventListener("pointermove", onBoardMove);
            svg.removeEventListener("pointerdown", onBoardDown);
            svg.removeEventListener("pointerup", onBoardUp);
            svg.removeEventListener("pointercancel", onBoardUp);
            svg.removeEventListener("pointerleave", onBoardLeave);
            unsubs.forEach((u) => { try { u(); } catch (e) { } });
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}