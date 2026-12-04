/* ==== GAME: counting-farm.js ==== */
/* Counting Farm — game solo menghitung hewan di padang (tanpa bot/lawan).
   Campaign: 100 level predefined handcrafted (statis di file ini), level 101+ endless generator.
   Setiap level = 1 ronde kurasi: hitung hewan/jenis tertentu, pilih jawaban, timer bertahap.
   Jawaban benar = 1 bintang. Progress campaign disimpan dengan key berversi.
   Setelah mengubah file ini, jalankan: node tools/build-games-manifest.mjs */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
    id: "counting-farm", // harus sama dengan nama file (tanpa .js)
    name: "Counting Farm",
    category: "kids",
    catLabel: "Kids",
    desc: "Hitung hewan di padang dan pilih angka yang tepat. 100 level handcrafted + endless 101+!",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13 L13 6"/><path d="M30 13 L35 6"/><ellipse cx="8" cy="18" rx="4.5" ry="2.5" transform="rotate(-20 8 18)"/><ellipse cx="40" cy="18" rx="4.5" ry="2.5" transform="rotate(20 40 18)"/><ellipse cx="24" cy="24" rx="13" ry="11.5"/><circle cx="24" cy="14" r="2.5"/><ellipse cx="24" cy="34" rx="8" ry="5.5"/><circle cx="20.5" cy="34" r="1.3" fill="currentColor" stroke="none"/><circle cx="27.5" cy="34" r="1.3" fill="currentColor" stroke="none"/><circle cx="19.5" cy="21" r="1.5" fill="currentColor" stroke="none"/><circle cx="28.5" cy="21" r="1.5" fill="currentColor" stroke="none"/></svg>',
    bg: ["#bbf7d0", "#86efac"],
    bestKey: "countingFarmCampaign_v1",
};

/* ================================================================ */
/* CAMPAIGN DATA — 100 level handcrafted statis di file ini          */
/* Shape: { id, target, animals, options, correct, timer, layout }   */
/* target: null=count all, or kind string. timer: seconds, 0=none.   */
/* layout: static seed for deterministic placement.                  */
/* ================================================================ */
const PREDEFINED_LEVELS = 100;
const PROGRESS_KEY = "countingFarmCampaign_v1";
const LEGACY_PROGRESS_KEYS = ["countingFarmBest", "countingFarmProgress", "counting-farm-best"];
const KINDS = ["cow", "pig", "sheep", "duck", "chicken", "horse", "goat", "rabbit"];
const KIND_LABEL = {
    cow: "sapi", pig: "babi", sheep: "domba", duck: "bebek",
    chicken: "ayam", horse: "kuda", goat: "kambing", rabbit: "kelinci",
};
const PRAISE = ["Hebat!", "Tepat sekali!", "Keren!", "Benar!", "Mantap!"];

const LEVELS = [
    /* 1-10: intro, 3-4 hewan, hitung semua, tanpa timer */
    { id: 1, target: null, animals: ["cow", "cow", "sheep"], options: [2, 3, 4], correct: 3, timer: 0, layout: 101 },
    { id: 2, target: null, animals: ["duck", "duck", "duck"], options: [2, 3, 4], correct: 3, timer: 0, layout: 102 },
    { id: 3, target: null, animals: ["pig", "chicken", "pig", "chicken"], options: [3, 4, 5], correct: 4, timer: 0, layout: 103 },
    { id: 4, target: null, animals: ["rabbit", "rabbit", "sheep"], options: [1, 2, 3], correct: 3, timer: 0, layout: 104 },
    { id: 5, target: null, animals: ["horse", "goat", "horse", "goat"], options: [3, 4, 5], correct: 4, timer: 0, layout: 105 },
    { id: 6, target: null, animals: ["chicken", "chicken", "chicken", "duck"], options: [3, 4, 5], correct: 4, timer: 0, layout: 106 },
    { id: 7, target: null, animals: ["cow", "pig", "sheep"], options: [2, 3, 4], correct: 3, timer: 0, layout: 107 },
    { id: 8, target: null, animals: ["duck", "duck", "rabbit", "rabbit"], options: [3, 4, 5], correct: 4, timer: 0, layout: 108 },
    { id: 9, target: null, animals: ["goat", "goat", "goat"], options: [2, 3, 4], correct: 3, timer: 0, layout: 109 },
    { id: 10, target: null, animals: ["horse", "cow", "pig", "sheep"], options: [3, 4, 5], correct: 4, timer: 0, layout: 110 },
    /* 11-20: 4-5 hewan, mulai hitung jenis tertentu, tanpa timer */
    { id: 11, target: "cow", animals: ["cow", "cow", "sheep", "duck"], options: [1, 2, 3], correct: 2, timer: 0, layout: 111 },
    { id: 12, target: "duck", animals: ["duck", "pig", "duck", "pig", "duck"], options: [2, 3, 4], correct: 3, timer: 0, layout: 112 },
    { id: 13, target: null, animals: ["chicken", "rabbit", "chicken", "rabbit", "chicken"], options: [4, 5, 6], correct: 5, timer: 0, layout: 113 },
    { id: 14, target: "sheep", animals: ["sheep", "goat", "sheep", "goat"], options: [1, 2, 3], correct: 2, timer: 0, layout: 114 },
    { id: 15, target: "pig", animals: ["pig", "pig", "pig", "cow", "cow"], options: [2, 3, 4], correct: 3, timer: 0, layout: 115 },
    { id: 16, target: null, animals: ["horse", "horse", "duck", "duck", "duck"], options: [4, 5, 6], correct: 5, timer: 0, layout: 116 },
    { id: 17, target: "rabbit", animals: ["rabbit", "chicken", "rabbit", "chicken", "chicken"], options: [1, 2, 3], correct: 2, timer: 0, layout: 117 },
    { id: 18, target: "chicken", animals: ["chicken", "chicken", "cow", "cow", "sheep"], options: [1, 2, 3], correct: 2, timer: 0, layout: 118 },
    { id: 19, target: null, animals: ["goat", "pig", "goat", "pig", "goat"], options: [4, 5, 6], correct: 5, timer: 0, layout: 119 },
    { id: 20, target: "horse", animals: ["horse", "horse", "sheep", "sheep", "duck"], options: [1, 2, 3], correct: 2, timer: 0, layout: 120 },
    /* 21-35: 5-6 hewan, campuran, tanpa timer */
    { id: 21, target: "cow", animals: ["cow", "cow", "cow", "pig", "sheep", "duck"], options: [2, 3, 4], correct: 3, timer: 0, layout: 121 },
    { id: 22, target: null, animals: ["rabbit", "rabbit", "chicken", "chicken", "goat", "goat"], options: [5, 6, 7], correct: 6, timer: 0, layout: 122 },
    { id: 23, target: "duck", animals: ["duck", "duck", "horse", "horse", "cow", "cow"], options: [1, 2, 3], correct: 2, timer: 0, layout: 123 },
    { id: 24, target: "sheep", animals: ["sheep", "sheep", "sheep", "pig", "pig", "chicken"], options: [2, 3, 4], correct: 3, timer: 0, layout: 124 },
    { id: 25, target: null, animals: ["goat", "rabbit", "duck", "cow", "horse", "pig"], options: [5, 6, 7], correct: 6, timer: 0, layout: 125 },
    { id: 26, target: "chicken", animals: ["chicken", "chicken", "chicken", "chicken", "duck", "duck"], options: [3, 4, 5], correct: 4, timer: 0, layout: 126 },
    { id: 27, target: "pig", animals: ["pig", "pig", "sheep", "sheep", "goat", "goat"], options: [1, 2, 3], correct: 2, timer: 0, layout: 127 },
    { id: 28, target: null, animals: ["horse", "horse", "horse", "rabbit", "rabbit", "cow"], options: [5, 6, 7], correct: 6, timer: 0, layout: 128 },
    { id: 29, target: "goat", animals: ["goat", "goat", "goat", "chicken", "duck", "pig"], options: [2, 3, 4], correct: 3, timer: 0, layout: 129 },
    { id: 30, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "rabbit", "sheep", "cow"], options: [3, 4, 5], correct: 4, timer: 0, layout: 130 },
    { id: 31, target: null, animals: ["duck", "duck", "pig", "pig", "horse", "horse"], options: [5, 6, 7], correct: 6, timer: 0, layout: 131 },
    { id: 32, target: "cow", animals: ["cow", "cow", "chicken", "chicken", "goat", "rabbit"], options: [1, 2, 3], correct: 2, timer: 0, layout: 132 },
    { id: 33, target: "horse", animals: ["horse", "horse", "horse", "sheep", "duck", "pig"], options: [2, 3, 4], correct: 3, timer: 0, layout: 133 },
    { id: 34, target: null, animals: ["chicken", "chicken", "chicken", "rabbit", "rabbit", "goat"], options: [5, 6, 7], correct: 6, timer: 0, layout: 134 },
    { id: 35, target: "sheep", animals: ["sheep", "sheep", "cow", "cow", "horse", "duck"], options: [1, 2, 3], correct: 2, timer: 0, layout: 135 },
    /* 36-50: 6-7 hewan, timer 25s */
    { id: 36, target: null, animals: ["pig", "pig", "pig", "chicken", "chicken", "rabbit", "goat"], options: [6, 7, 8], correct: 7, timer: 25, layout: 136 },
    { id: 37, target: "duck", animals: ["duck", "duck", "duck", "cow", "sheep", "horse", "pig"], options: [2, 3, 4], correct: 3, timer: 25, layout: 137 },
    { id: 38, target: "chicken", animals: ["chicken", "chicken", "rabbit", "rabbit", "goat", "goat", "duck"], options: [1, 2, 3], correct: 2, timer: 25, layout: 138 },
    { id: 39, target: null, animals: ["horse", "horse", "cow", "cow", "sheep", "sheep", "pig"], options: [6, 7, 8], correct: 7, timer: 25, layout: 139 },
    { id: 40, target: "goat", animals: ["goat", "goat", "goat", "goat", "chicken", "duck", "rabbit"], options: [3, 4, 5], correct: 4, timer: 25, layout: 140 },
    { id: 41, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "cow", "pig", "sheep", "horse"], options: [2, 3, 4], correct: 3, timer: 25, layout: 141 },
    { id: 42, target: null, animals: ["duck", "duck", "duck", "chicken", "chicken", "goat", "goat"], options: [6, 7, 8], correct: 7, timer: 25, layout: 142 },
    { id: 43, target: "pig", animals: ["pig", "pig", "pig", "pig", "horse", "cow", "sheep"], options: [3, 4, 5], correct: 4, timer: 25, layout: 143 },
    { id: 44, target: "cow", animals: ["cow", "cow", "cow", "rabbit", "duck", "chicken", "goat"], options: [2, 3, 4], correct: 3, timer: 25, layout: 144 },
    { id: 45, target: null, animals: ["sheep", "sheep", "horse", "horse", "pig", "pig", "duck"], options: [6, 7, 8], correct: 7, timer: 25, layout: 145 },
    { id: 46, target: "horse", animals: ["horse", "horse", "horse", "chicken", "rabbit", "goat", "cow"], options: [2, 3, 4], correct: 3, timer: 25, layout: 146 },
    { id: 47, target: "sheep", animals: ["sheep", "sheep", "sheep", "sheep", "duck", "pig", "chicken"], options: [3, 4, 5], correct: 4, timer: 25, layout: 147 },
    { id: 48, target: null, animals: ["rabbit", "rabbit", "goat", "goat", "cow", "cow", "horse"], options: [6, 7, 8], correct: 7, timer: 25, layout: 148 },
    { id: 49, target: "chicken", animals: ["chicken", "chicken", "chicken", "pig", "sheep", "duck", "horse"], options: [2, 3, 4], correct: 3, timer: 25, layout: 149 },
    { id: 50, target: "duck", animals: ["duck", "duck", "duck", "duck", "rabbit", "goat", "cow"], options: [3, 4, 5], correct: 4, timer: 25, layout: 150 },
    /* 51-65: 7-8 hewan, timer 20s */
    { id: 51, target: null, animals: ["cow", "cow", "pig", "pig", "sheep", "duck", "chicken", "horse"], options: [7, 8, 9], correct: 8, timer: 20, layout: 151 },
    { id: 52, target: "goat", animals: ["goat", "goat", "goat", "rabbit", "cow", "pig", "sheep", "duck"], options: [2, 3, 4], correct: 3, timer: 20, layout: 152 },
    { id: 53, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "rabbit", "chicken", "horse", "goat", "cow"], options: [3, 4, 5], correct: 4, timer: 20, layout: 153 },
    { id: 54, target: null, animals: ["pig", "pig", "sheep", "sheep", "duck", "duck", "chicken", "chicken"], options: [7, 8, 9], correct: 8, timer: 20, layout: 154 },
    { id: 55, target: "cow", animals: ["cow", "cow", "cow", "cow", "horse", "goat", "rabbit", "pig"], options: [3, 4, 5], correct: 4, timer: 20, layout: 155 },
    { id: 56, target: "sheep", animals: ["sheep", "sheep", "sheep", "duck", "chicken", "horse", "cow", "pig"], options: [2, 3, 4], correct: 3, timer: 20, layout: 156 },
    { id: 57, target: null, animals: ["goat", "goat", "goat", "rabbit", "rabbit", "duck", "chicken", "horse"], options: [7, 8, 9], correct: 8, timer: 20, layout: 157 },
    { id: 58, target: "pig", animals: ["pig", "pig", "pig", "pig", "pig", "cow", "sheep", "duck"], options: [4, 5, 6], correct: 5, timer: 20, layout: 158 },
    { id: 59, target: "chicken", animals: ["chicken", "chicken", "chicken", "horse", "goat", "rabbit", "cow", "sheep"], options: [2, 3, 4], correct: 3, timer: 20, layout: 159 },
    { id: 60, target: null, animals: ["duck", "duck", "duck", "pig", "pig", "chicken", "horse", "goat"], options: [7, 8, 9], correct: 8, timer: 20, layout: 160 },
    { id: 61, target: "horse", animals: ["horse", "horse", "horse", "horse", "rabbit", "cow", "sheep", "duck"], options: [3, 4, 5], correct: 4, timer: 20, layout: 161 },
    { id: 62, target: "duck", animals: ["duck", "duck", "duck", "chicken", "pig", "goat", "rabbit", "cow"], options: [2, 3, 4], correct: 3, timer: 20, layout: 162 },
    { id: 63, target: null, animals: ["sheep", "sheep", "cow", "cow", "horse", "horse", "pig", "chicken"], options: [7, 8, 9], correct: 8, timer: 20, layout: 163 },
    { id: 64, target: "goat", animals: ["goat", "goat", "goat", "goat", "goat", "rabbit", "duck", "sheep"], options: [4, 5, 6], correct: 5, timer: 20, layout: 164 },
    { id: 65, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "chicken", "horse", "pig", "cow", "duck"], options: [2, 3, 4], correct: 3, timer: 20, layout: 165 },
    /* 66-80: 8-9 hewan, timer 16s */
    { id: 66, target: null, animals: ["cow", "cow", "pig", "pig", "sheep", "sheep", "duck", "chicken", "horse"], options: [8, 9, 10], correct: 9, timer: 16, layout: 166 },
    { id: 67, target: "chicken", animals: ["chicken", "chicken", "chicken", "chicken", "goat", "rabbit", "cow", "pig", "sheep"], options: [3, 4, 5], correct: 4, timer: 16, layout: 167 },
    { id: 68, target: "cow", animals: ["cow", "cow", "cow", "duck", "horse", "goat", "rabbit", "chicken", "pig"], options: [2, 3, 4], correct: 3, timer: 16, layout: 168 },
    { id: 69, target: null, animals: ["rabbit", "rabbit", "rabbit", "goat", "goat", "chicken", "duck", "pig", "sheep"], options: [8, 9, 10], correct: 9, timer: 16, layout: 169 },
    { id: 70, target: "duck", animals: ["duck", "duck", "duck", "duck", "duck", "horse", "cow", "pig", "sheep"], options: [4, 5, 6], correct: 5, timer: 16, layout: 170 },
    { id: 71, target: "pig", animals: ["pig", "pig", "pig", "pig", "chicken", "goat", "rabbit", "horse", "cow"], options: [3, 4, 5], correct: 4, timer: 16, layout: 171 },
    { id: 72, target: null, animals: ["horse", "horse", "horse", "cow", "cow", "sheep", "duck", "chicken", "goat"], options: [8, 9, 10], correct: 9, timer: 16, layout: 172 },
    { id: 73, target: "sheep", animals: ["sheep", "sheep", "sheep", "rabbit", "pig", "duck", "chicken", "horse", "goat"], options: [2, 3, 4], correct: 3, timer: 16, layout: 173 },
    { id: 74, target: "goat", animals: ["goat", "goat", "goat", "goat", "cow", "pig", "sheep", "duck", "chicken"], options: [3, 4, 5], correct: 4, timer: 16, layout: 174 },
    { id: 75, target: null, animals: ["chicken", "chicken", "chicken", "rabbit", "rabbit", "horse", "horse", "cow", "pig"], options: [8, 9, 10], correct: 9, timer: 16, layout: 175 },
    { id: 76, target: "horse", animals: ["horse", "horse", "horse", "horse", "horse", "sheep", "duck", "goat", "rabbit"], options: [4, 5, 6], correct: 5, timer: 16, layout: 176 },
    { id: 77, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "rabbit", "cow", "pig", "chicken", "duck", "sheep"], options: [3, 4, 5], correct: 4, timer: 16, layout: 177 },
    { id: 78, target: null, animals: ["duck", "duck", "duck", "pig", "pig", "goat", "goat", "chicken", "horse"], options: [8, 9, 10], correct: 9, timer: 16, layout: 178 },
    { id: 79, target: "cow", animals: ["cow", "cow", "cow", "cow", "sheep", "rabbit", "duck", "chicken", "horse"], options: [3, 4, 5], correct: 4, timer: 16, layout: 179 },
    { id: 80, target: "chicken", animals: ["chicken", "chicken", "chicken", "pig", "goat", "rabbit", "cow", "sheep", "horse"], options: [2, 3, 4], correct: 3, timer: 16, layout: 180 },
    /* 81-95: 9-10 hewan, timer 13s */
    { id: 81, target: null, animals: ["cow", "cow", "pig", "pig", "sheep", "sheep", "duck", "duck", "chicken", "horse"], options: [9, 10, 11], correct: 10, timer: 13, layout: 181 },
    { id: 82, target: "pig", animals: ["pig", "pig", "pig", "pig", "pig", "goat", "rabbit", "cow", "chicken", "duck"], options: [4, 5, 6], correct: 5, timer: 13, layout: 182 },
    { id: 83, target: "sheep", animals: ["sheep", "sheep", "sheep", "sheep", "horse", "goat", "rabbit", "cow", "pig", "duck"], options: [3, 4, 5], correct: 4, timer: 13, layout: 183 },
    { id: 84, target: null, animals: ["chicken", "chicken", "chicken", "rabbit", "rabbit", "goat", "goat", "horse", "cow", "pig"], options: [9, 10, 11], correct: 10, timer: 13, layout: 184 },
    { id: 85, target: "duck", animals: ["duck", "duck", "duck", "duck", "sheep", "chicken", "horse", "goat", "rabbit", "cow"], options: [3, 4, 5], correct: 4, timer: 13, layout: 185 },
    { id: 86, target: "goat", animals: ["goat", "goat", "goat", "goat", "goat", "pig", "sheep", "duck", "chicken", "horse"], options: [4, 5, 6], correct: 5, timer: 13, layout: 186 },
    { id: 87, target: null, animals: ["horse", "horse", "horse", "cow", "cow", "pig", "sheep", "duck", "chicken", "rabbit"], options: [9, 10, 11], correct: 10, timer: 13, layout: 187 },
    { id: 88, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "rabbit", "goat", "chicken", "duck", "sheep", "pig", "cow"], options: [3, 4, 5], correct: 4, timer: 13, layout: 188 },
    { id: 89, target: "cow", animals: ["cow", "cow", "cow", "cow", "cow", "horse", "goat", "rabbit", "chicken", "duck"], options: [4, 5, 6], correct: 5, timer: 13, layout: 189 },
    { id: 90, target: null, animals: ["pig", "pig", "pig", "sheep", "sheep", "duck", "duck", "chicken", "horse", "goat"], options: [9, 10, 11], correct: 10, timer: 13, layout: 190 },
    { id: 91, target: "chicken", animals: ["chicken", "chicken", "chicken", "chicken", "rabbit", "cow", "pig", "sheep", "duck", "horse"], options: [3, 4, 5], correct: 4, timer: 13, layout: 191 },
    { id: 92, target: "horse", animals: ["horse", "horse", "horse", "horse", "horse", "goat", "rabbit", "chicken", "duck", "sheep"], options: [4, 5, 6], correct: 5, timer: 13, layout: 192 },
    { id: 93, target: null, animals: ["duck", "duck", "duck", "cow", "cow", "pig", "pig", "sheep", "chicken", "rabbit"], options: [9, 10, 11], correct: 10, timer: 13, layout: 193 },
    { id: 94, target: "sheep", animals: ["sheep", "sheep", "sheep", "sheep", "sheep", "goat", "horse", "cow", "pig", "duck"], options: [4, 5, 6], correct: 5, timer: 13, layout: 194 },
    { id: 95, target: "pig", animals: ["pig", "pig", "pig", "pig", "chicken", "rabbit", "goat", "horse", "cow", "sheep"], options: [3, 4, 5], correct: 4, timer: 13, layout: 195 },
    /* 96-100: milestone, 10-12 hewan, timer 11s */
    { id: 96, target: null, animals: ["cow", "cow", "cow", "pig", "pig", "sheep", "sheep", "duck", "chicken", "horse", "goat"], options: [10, 11, 12], correct: 11, timer: 11, layout: 196 },
    { id: 97, target: "duck", animals: ["duck", "duck", "duck", "duck", "duck", "rabbit", "cow", "pig", "sheep", "chicken", "horse"], options: [4, 5, 6], correct: 5, timer: 11, layout: 197 },
    { id: 98, target: "rabbit", animals: ["rabbit", "rabbit", "rabbit", "rabbit", "rabbit", "goat", "chicken", "duck", "sheep", "pig", "cow"], options: [4, 5, 6], correct: 5, timer: 11, layout: 198 },
    { id: 99, target: null, animals: ["horse", "horse", "horse", "goat", "goat", "rabbit", "rabbit", "chicken", "duck", "sheep", "pig", "cow"], options: [11, 12, 13], correct: 12, timer: 11, layout: 199 },
    { id: 100, target: "chicken", animals: ["chicken", "chicken", "chicken", "chicken", "chicken", "chicken", "cow", "pig", "sheep", "duck", "horse", "goat"], options: [5, 6, 7], correct: 6, timer: 11, layout: 200 },
];

function mulberry32(a) {
    let s = a >>> 0;
    return function () {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* Deterministic placement from static level layout seed. */
function placeAnimals(kinds, layoutSeed) {
    const rng = mulberry32((layoutSeed >>> 0) || 1);
    const total = kinds.length;
    const scale = total <= 3 ? 1.22 : total <= 6 ? 1.1 : 1.0;
    const jx = total <= 3 ? 12 : total <= 6 ? 14 : 16;
    const jy = total <= 3 ? 8 : total <= 6 ? 10 : 12;
    const cells = [];
    [112, 250, 388, 526].forEach((x) => [100, 212, 324].forEach((y) => cells.push({ x, y })));
    for (let i = cells.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const placed = kinds.map((kind, i) => {
        const cell = cells[i % cells.length];
        return {
            kind,
            x: cell.x + (rng() * 2 - 1) * jx,
            y: cell.y + (rng() * 2 - 1) * jy,
            flip: rng() < 0.5 ? -1 : 1,
            delay: i * 70,
            bob: -Math.floor(rng() * 2800),
        };
    });
    return { placed, scale };
}

function normalizeLevel(def) {
    const animals = Array.isArray(def.animals) ? def.animals.slice() : [];
    const total = animals.length;
    const target = def.target == null ? null : String(def.target);
    const correct = Number(def.correct);
    const options = Array.isArray(def.options) ? def.options.map(Number) : [];
    const timer = Math.max(0, Number(def.timer) || 0);
    const layoutSeed = (Number(def.layout) || Number(def.id) || 1) >>> 0;
    const { placed, scale } = placeAnimals(animals, layoutSeed);
    return { id: Number(def.id) || 0, total, target, correct, options, timer, animals: placed, scale, layoutSeed };
}

function isValidLevel(rd) {
    const o = rd.options;
    if (!Array.isArray(rd.animals) || rd.animals.length < 1 || rd.animals.length > 12) return false;
    if (o.length !== 3 || new Set(o).size !== 3) return false;
    if (o.filter((v) => v === rd.correct).length !== 1) return false;
    if (rd.correct < 1 || rd.correct > 20) return false;
    if (rd.target && rd.animals.filter((a) => a.kind === rd.target).length !== rd.correct) return false;
    if (!rd.target && rd.total !== rd.correct) return false;
    return rd.animals.every((a) => KINDS.includes(a.kind) && a.x >= 40 && a.x <= 600 && a.y >= 40 && a.y <= 380);
}

/* Endless generator for 101+. Deterministic by levelNum+seed, kid-friendly. */
function generateEndlessLevel(levelNum, seed) {
    const tier = Math.max(1, levelNum - PREDEFINED_LEVELS);
    for (let attempt = 0; attempt < 12; attempt++) {
        const rng = mulberry32(((levelNum + 1) * 2654435761 + (seed + attempt * 97 + 1) * 40503 + 0x1f123bb5) >>> 0);
        const total = Math.min(12, 7 + Math.floor(Math.min(tier, 20) / 4) + Math.floor(rng() * 3)); // 7..12
        const kindCount = Math.min(total, 2 + Math.floor(rng() * 4)); // 2..5
        const bag = KINDS.slice();
        const kinds = [];
        for (let i = 0; i < kindCount; i++) kinds.push(bag.splice(Math.floor(rng() * bag.length), 1)[0]);
        const counts = kinds.map(() => 1);
        for (let i = kindCount; i < total; i++) counts[Math.floor(rng() * kindCount)]++;
        const animals = [];
        kinds.forEach((k, i) => { for (let c = 0; c < counts[i]; c++) animals.push(k); });

        let target = null;
        const eligible = kinds.filter((k, i) => counts[i] >= 1 && counts[i] <= 8);
        if (rng() < 0.6 && eligible.length) target = eligible[Math.floor(rng() * eligible.length)];
        const correct = target ? counts[kinds.indexOf(target)] : total;

        const pool = [];
        for (let d = 1; d <= 20; d++) if (d !== correct && Math.abs(d - correct) <= 2) pool.push(d);
        if (pool.length < 2) continue;
        const dis = [];
        while (dis.length < 2 && pool.length) dis.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
        if (dis.length < 2) continue;
        const options = [correct, dis[0], dis[1]];
        for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1));[options[i], options[j]] = [options[j], options[i]]; }
        for (let i = animals.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1));[animals[i], animals[j]] = [animals[j], animals[i]]; }

        const timer = tier <= 20 ? 12 : tier <= 50 ? 10 : 9;
        const layout = ((levelNum * 131 + seed + attempt * 17) >>> 0);
        const rd = normalizeLevel({ id: levelNum, target, animals, options, correct, timer, layout });
        rd.isEndless = true;
        if (isValidLevel(rd)) return rd;
    }
    const rd = normalizeLevel({ id: levelNum, target: null, animals: ["cow", "pig", "sheep", "duck", "chicken", "rabbit", "goat"], options: [6, 7, 8], correct: 7, timer: 12, layout: levelNum * 17 });
    rd.isEndless = true;
    return rd;
}

function getLevel(levelNum, seed) {
    if (levelNum <= PREDEFINED_LEVELS) {
        const def = LEVELS[levelNum - 1];
        if (def) {
            const rd = normalizeLevel(def);
            rd.isEndless = false;
            if (isValidLevel(rd)) return rd;
        }
        return generateEndlessLevel(PREDEFINED_LEVELS + 1, seed);
    }
    return generateEndlessLevel(levelNum, seed);
}

function loadProgress() {
    try {
        // Reset/version old progress: discard legacy keys.
        LEGACY_PROGRESS_KEYS.forEach((k) => { try { localStorage.removeItem(k); } catch (_) {} });
        const raw = localStorage.getItem(PROGRESS_KEY);
        if (!raw) return { schema: 1, unlocked: 1 };
        const p = JSON.parse(raw);
        if (!p || p.schema !== 1) return { schema: 1, unlocked: 1 };
        return { schema: 1, unlocked: Math.max(1, Math.min(PREDEFINED_LEVELS + 9999, Math.floor(Number(p.unlocked) || 1))) };
    } catch (_) {
        return { schema: 1, unlocked: 1 };
    }
}

function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ schema: 1, unlocked: Math.max(1, Math.floor(Number(p.unlocked) || 1)) })); } catch (_) {}
}

/* ================================================================ */
/* ART — hewan flat minimalis (pusat di 0,0)                        */
/* ================================================================ */
const SHADOW = '<ellipse cx="0" cy="31" rx="30" ry="6" fill="#1f2937" opacity=".12"/>';

const ART = {
    cow: () => `${SHADOW}
    <rect x="-21" y="16" width="8" height="16" rx="3.5" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/>
    <rect x="-7" y="16" width="8" height="16" rx="3.5" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/>
    <rect x="7" y="16" width="8" height="16" rx="3.5" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/>
    <path d="M-27 0 q-9 5 -7 17" fill="none" stroke="#94a3b8" stroke-width="2.5" stroke-linecap="round"/>
    <ellipse cx="-2" cy="4" rx="27" ry="18" fill="#f8fafc" stroke="#64748b" stroke-width="2.5"/>
    <ellipse cx="-11" cy="-2" rx="9" ry="6.5" fill="#334155"/>
    <ellipse cx="8" cy="11" rx="7" ry="5" fill="#334155"/>
    <circle cx="27" cy="-10" r="12.5" fill="#f8fafc" stroke="#64748b" stroke-width="2.5"/>
    <path d="M19 -20 q-3 -7 -10 -6" fill="none" stroke="#d97706" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M33 -21 q3 -7 10 -5" fill="none" stroke="#d97706" stroke-width="3.5" stroke-linecap="round"/>
    <ellipse cx="15" cy="-16" rx="6" ry="3.2" fill="#e2e8f0" stroke="#64748b" stroke-width="2" transform="rotate(-30 15 -16)"/>
    <ellipse cx="33" cy="-3" rx="8" ry="6" fill="#f9a8d4" stroke="#db2777" stroke-width="2"/>
    <circle cx="30" cy="-3.5" r="1.4" fill="#9d174d"/><circle cx="36" cy="-3.5" r="1.4" fill="#9d174d"/>
    <circle cx="23" cy="-13" r="1.8" fill="#1e293b"/><circle cx="32.5" cy="-14" r="1.8" fill="#1e293b"/>`,

    pig: () => `${SHADOW}
    <rect x="-20" y="16" width="8" height="15" rx="3.5" fill="#f9a8d4" stroke="#be185d" stroke-width="2"/>
    <rect x="-6" y="16" width="8" height="15" rx="3.5" fill="#f9a8d4" stroke="#be185d" stroke-width="2"/>
    <rect x="8" y="16" width="8" height="15" rx="3.5" fill="#f9a8d4" stroke="#be185d" stroke-width="2"/>
    <path d="M-26 -2 q-10 -3 -8 5 q2 7 -6 5" fill="none" stroke="#ec4899" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="-2" cy="4" rx="26" ry="17" fill="#f9a8d4" stroke="#be185d" stroke-width="2.5"/>
    <circle cx="25" cy="-8" r="12" fill="#f9a8d4" stroke="#be185d" stroke-width="2.5"/>
    <path d="M16 -17 l-4 -8 l9 3 z" fill="#ec4899" stroke="#be185d" stroke-width="2" stroke-linejoin="round"/>
    <path d="M30 -18 l6 -8 l2 9 z" fill="#ec4899" stroke="#be185d" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="29" cy="-2" rx="7" ry="5.5" fill="#f472b6" stroke="#be185d" stroke-width="2"/>
    <circle cx="26.5" cy="-2" r="1.3" fill="#831843"/><circle cx="32" cy="-2" r="1.3" fill="#831843"/>
    <circle cx="21" cy="-11" r="1.8" fill="#831843"/><circle cx="30" cy="-12" r="1.8" fill="#831843"/>`,

    sheep: () => `${SHADOW}
    <rect x="-19" y="16" width="8" height="15" rx="3.5" fill="#78716c" stroke="#44403c" stroke-width="2"/>
    <rect x="-5" y="16" width="8" height="15" rx="3.5" fill="#78716c" stroke="#44403c" stroke-width="2"/>
    <rect x="9" y="16" width="8" height="15" rx="3.5" fill="#78716c" stroke="#44403c" stroke-width="2"/>
    <g fill="#fef3c7" stroke="#d97706" stroke-width="2.5">
      <circle cx="-16" cy="-4" r="10"/><circle cx="0" cy="-9" r="11"/><circle cx="14" cy="-3" r="10"/>
      <circle cx="-8" cy="6" r="10"/><circle cx="7" cy="7" r="10"/>
    </g>
    <ellipse cx="17.5" cy="-14" rx="5.5" ry="3" fill="#78716c" stroke="#44403c" stroke-width="2" transform="rotate(-30 17.5 -14)"/>
    <circle cx="26" cy="-10" r="10" fill="#78716c" stroke="#44403c" stroke-width="2.5"/>
    <circle cx="24" cy="-12" r="1.7" fill="#f8fafc"/><circle cx="30" cy="-12.5" r="1.7" fill="#f8fafc"/>
    <path d="M25 -5.5 q3 2.5 6 0" fill="none" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round"/>`,

    duck: () => `${SHADOW}
    <path d="M-6 24 v8 M6 24 v8" fill="none" stroke="#f97316" stroke-width="3" stroke-linecap="round"/>
    <path d="M-11 32 h9 M2 32 h9" fill="none" stroke="#f97316" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="0" cy="10" rx="23" ry="15" fill="#fde047" stroke="#ca8a04" stroke-width="2.5"/>
    <path d="M-21 5 q-10 -3 -9 6 q4 5 10 -1 z" fill="#fde047" stroke="#ca8a04" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="-3" cy="11" rx="10" ry="6.5" fill="#facc15" stroke="#ca8a04" stroke-width="2" transform="rotate(-12 -3 11)"/>
    <circle cx="17" cy="-11" r="10.5" fill="#fde047" stroke="#ca8a04" stroke-width="2.5"/>
    <path d="M26.5 -13.5 q11 -2.5 11 2.5 q0 5 -11 2.5 z" fill="#fb923c" stroke="#ea580c" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="19.5" cy="-14" r="1.8" fill="#1e293b"/>`,

    chicken: () => `${SHADOW}
    <path d="M-6 22 v9 M6 22 v9" fill="none" stroke="#f97316" stroke-width="3" stroke-linecap="round"/>
    <path d="M-10 31 h8 M2 31 h8" fill="none" stroke="#f97316" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="0" cy="8" rx="21" ry="15" fill="#fafaf9" stroke="#a8a29e" stroke-width="2.5"/>
    <path d="M-19 3 q-9 -2 -8 6 q4 5 9 -1 z" fill="#e7e5e4" stroke="#a8a29e" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="-3" cy="9" rx="9" ry="6" fill="#e7e5e4" stroke="#a8a29e" stroke-width="2" transform="rotate(-12 -3 9)"/>
    <circle cx="15" cy="-12" r="10" fill="#fafaf9" stroke="#a8a29e" stroke-width="2.5"/>
    <path d="M10 -21 q1 -6 5 -4 q1 -4 5 -2 q3 2 1 6 z" fill="#ef4444" stroke="#b91c1c" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M24 -13 q9 -1 8 3 q-1 4 -8 1 z" fill="#fb923c" stroke="#ea580c" stroke-width="1.6" stroke-linejoin="round"/>
    <ellipse cx="20" cy="-3" rx="2.5" ry="3.5" fill="#ef4444"/>
    <circle cx="17.5" cy="-14" r="1.7" fill="#1e293b"/>`,

    horse: () => `${SHADOW}
    <rect x="-20" y="14" width="8" height="17" rx="3.5" fill="#c68a53" stroke="#8a5a2b" stroke-width="2"/>
    <rect x="-6" y="14" width="8" height="17" rx="3.5" fill="#c68a53" stroke="#8a5a2b" stroke-width="2"/>
    <rect x="8" y="14" width="8" height="17" rx="3.5" fill="#c68a53" stroke="#8a5a2b" stroke-width="2"/>
    <path d="M-27 -2 q-9 4 -7 16" fill="none" stroke="#7c4a21" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="-2" cy="4" rx="26" ry="17" fill="#c68a53" stroke="#8a5a2b" stroke-width="2.5"/>
    <path d="M12 -10 q5 -13 15 -13" fill="none" stroke="#7c4a21" stroke-width="5" stroke-linecap="round"/>
    <circle cx="26" cy="-14" r="10" fill="#c68a53" stroke="#8a5a2b" stroke-width="2.5"/>
    <path d="M20 -23 l3 -7 l4 6 z" fill="#c68a53" stroke="#8a5a2b" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="33" cy="-10" rx="6" ry="5" fill="#e7c9a1" stroke="#8a5a2b" stroke-width="2"/>
    <circle cx="34" cy="-9" r="1.2" fill="#7c4a21"/>
    <circle cx="23" cy="-16" r="1.8" fill="#1e293b"/>`,

    goat: () => `${SHADOW}
    <rect x="-19" y="15" width="8" height="16" rx="3.5" fill="#d6d3d1" stroke="#78716c" stroke-width="2"/>
    <rect x="-5" y="15" width="8" height="16" rx="3.5" fill="#d6d3d1" stroke="#78716c" stroke-width="2"/>
    <rect x="9" y="15" width="8" height="16" rx="3.5" fill="#d6d3d1" stroke="#78716c" stroke-width="2"/>
    <path d="M-26 -2 q-7 2 -6 10" fill="none" stroke="#78716c" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="-2" cy="4" rx="25" ry="16" fill="#e7e5e4" stroke="#78716c" stroke-width="2.5"/>
    <circle cx="25" cy="-10" r="10" fill="#d6d3d1" stroke="#78716c" stroke-width="2.5"/>
    <path d="M20 -19 q-2 -8 -8 -9" fill="none" stroke="#a8a29e" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M27 -20 q2 -8 8 -8" fill="none" stroke="#a8a29e" stroke-width="3.5" stroke-linecap="round"/>
    <ellipse cx="15" cy="-13" rx="5" ry="2.8" fill="#d6d3d1" stroke="#78716c" stroke-width="2" transform="rotate(-25 15 -13)"/>
    <path d="M27 0 q0 6 -3 8" fill="none" stroke="#78716c" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="30" cy="-5" rx="5.5" ry="4" fill="#f5f5f4" stroke="#78716c" stroke-width="1.8"/>
    <circle cx="28.5" cy="-5" r="1.1" fill="#57534e"/><circle cx="32" cy="-5" r="1.1" fill="#57534e"/>
    <circle cx="22" cy="-13" r="1.7" fill="#1e293b"/><circle cx="29" cy="-13" r="1.7" fill="#1e293b"/>`,

    rabbit: () => `${SHADOW}
    <ellipse cx="-8" cy="22" rx="7" ry="3.5" fill="#f5f5f4" stroke="#a8a29e" stroke-width="2"/>
    <ellipse cx="6" cy="22" rx="7" ry="3.5" fill="#f5f5f4" stroke="#a8a29e" stroke-width="2"/>
    <circle cx="-21" cy="8" r="5" fill="#ffffff" stroke="#a8a29e" stroke-width="2"/>
    <ellipse cx="-2" cy="8" rx="20" ry="14" fill="#f5f5f4" stroke="#a8a29e" stroke-width="2.5"/>
    <ellipse cx="10" cy="-26" rx="4" ry="12" fill="#f5f5f4" stroke="#a8a29e" stroke-width="2" transform="rotate(-12 10 -26)"/>
    <ellipse cx="10" cy="-26" rx="1.8" ry="8" fill="#f9a8d4" transform="rotate(-12 10 -26)"/>
    <ellipse cx="19" cy="-27" rx="4" ry="12" fill="#f5f5f4" stroke="#a8a29e" stroke-width="2" transform="rotate(8 19 -27)"/>
    <ellipse cx="19" cy="-27" rx="1.8" ry="8" fill="#f9a8d4" transform="rotate(8 19 -27)"/>
    <circle cx="16" cy="-8" r="10" fill="#f5f5f4" stroke="#a8a29e" stroke-width="2.5"/>
    <circle cx="19" cy="-10" r="1.7" fill="#1e293b"/>
    <path d="M24 -6 l3.5 1.5 l-3.5 1.5 z" fill="#f472b6"/>`,
};

/* ---------------- pemandangan & pagar minimalis ---------------- */
function scenerySvg() {
    let s = '<rect x="0" y="0" width="640" height="420" rx="16" fill="#eef6e7"/>';
    s += '<ellipse cx="160" cy="130" rx="150" ry="70" fill="#e4f1d9"/>';
    s += '<ellipse cx="470" cy="300" rx="170" ry="80" fill="#e4f1d9"/>';
    [[80, 90], [300, 70], [560, 95], [600, 250], [70, 240], [340, 380], [180, 380], [500, 380]]
        .forEach(([x, y]) => {
            s += `<path d="M${x} ${y} q2 -7 4 0 M${x + 6} ${y} q2 -5 4 0 M${x - 6} ${y} q2 -5 4 0" fill="none" stroke="#c9e2b4" stroke-width="2" stroke-linecap="round"/>`;
        });
    [[240, 120], [440, 250], [130, 200], [560, 330], [300, 330]].forEach(([x, y]) => {
        s += `<circle cx="${x}" cy="${y}" r="3" fill="#ffffff"/><circle cx="${x}" cy="${y}" r="1.4" fill="#f59e0b"/>`;
    });
    return s;
}

function fenceSvg() {
    let s = '<g fill="#e0cfa8">';
    s += '<rect x="14" y="18" width="612" height="5" rx="2.5"/>';
    s += '<rect x="14" y="397" width="612" height="5" rx="2.5"/>';
    s += '<rect x="14" y="18" width="5" height="384" rx="2.5"/>';
    s += '<rect x="621" y="18" width="5" height="384" rx="2.5"/>';
    s += '</g><g fill="#d4bc8b">';
    for (let i = 0; i < 8; i++) {
        const x = 30 + i * 83;
        s += `<rect x="${x - 3}" y="8" width="6" height="26" rx="3"/>`;
        s += `<rect x="${x - 3}" y="386" width="6" height="26" rx="3"/>`;
    }
    [130, 210, 290].forEach((y) => {
        s += `<rect x="8" y="${y - 13}" width="6" height="26" rx="3"/>`;
        s += `<rect x="626" y="${y - 13}" width="6" height="26" rx="3"/>`;
    });
    return s + "</g>";
}

function animalsSvg(rd) {
    return rd.animals.map((a) =>
        `<g class="cfm-animal" transform="translate(${a.x.toFixed(1)},${a.y.toFixed(1)}) scale(${(a.flip * rd.scale).toFixed(2)},${rd.scale.toFixed(2)})">` +
        `<g class="cfm-in" style="animation-delay:${a.delay}ms">` +
        `<g class="cfm-body" style="animation-delay:${a.bob}ms">${ART[a.kind]()}</g></g></g>`
    ).join("");
}

/* Per-game gameplay CSS (shared UI kit owns shell/HUD/overlay chrome). */
const GAME_CSS = `
.cfm{--cfm-green:#16a34a;--cfm-red:#dc2626;--cfm-amber:#f59e0b;color:var(--gui-ink);min-width:0;user-select:none;-webkit-user-select:none}
.cfm.game-fill{height:100%;min-height:0}
.cfm .gui-info .gui-chip{white-space:nowrap}
.cfm .cfm-star{color:var(--cfm-amber)}
.cfm.game-fill>.cfm-board[data-board]{position:relative;display:flex;flex-direction:column;gap:clamp(6px,1vh,10px);flex:1 1 auto;min-width:0;min-height:0;width:100%;padding:clamp(52px,7.5vh,64px) clamp(8px,1.2vh,14px) clamp(8px,1.2vh,14px);border:1px solid var(--gui-line);border-radius:14px;background:#eef6e7;overflow:hidden}
.cfm.game-fill>.cfm-board[data-board] .gui-board-top{z-index:3}
.cfm.game-fill>.cfm-board[data-board] .gui-ov{z-index:4}
.cfm.game-fill>.cfm-board[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.cfm .cfm-paddock{flex:1 1 auto;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
.cfm .cfm-svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;border-radius:12px}
.cfm .cfm-question{flex:none;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;min-height:clamp(32px,5vh,46px);font-size:clamp(14px,2.1vh,19px);font-weight:700;line-height:1.35;text-align:center;color:var(--gui-ink)}
.cfm .cfm-qicon{width:34px;height:34px;flex:none}
.cfm .cfm-opts{flex:none;display:flex;gap:clamp(8px,1.5vw,14px);justify-content:center;flex-wrap:wrap}
.cfm .cfm-opt{min-width:clamp(74px,15vw,104px);min-height:clamp(46px,7vh,60px);padding:6px 14px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);font-family:inherit;font-size:clamp(26px,4.2vh,38px);font-weight:800;line-height:1.1;cursor:pointer;touch-action:manipulation;transition:border-color .16s,transform .16s,background .16s,opacity .16s;animation:cfm-pop .3s cubic-bezier(.34,1.56,.64,1) backwards}
.cfm .cfm-opt:hover:not(:disabled){border-color:var(--cfm-green);transform:translateY(-2px)}
.cfm .cfm-opt.cfm-sel:not(:disabled){border-color:var(--cfm-green);box-shadow:0 0 0 3px rgba(22,163,74,.18)}
.cfm .cfm-opt:disabled{cursor:default;opacity:.6}
.cfm .cfm-opt.cfm-right{background:#dcfce7;border-color:var(--cfm-green);color:#166534;opacity:1}
.cfm .cfm-opt.cfm-wrong{background:#fee2e2;border-color:var(--cfm-red);color:#991b1b;opacity:1;animation:cfm-shake .4s ease}
.cfm .cfm-opt.cfm-reveal{border-color:var(--cfm-amber);box-shadow:0 0 0 3px rgba(245,158,11,.2)}
.cfm .cfm-opt.cfm-hidden{opacity:.15;pointer-events:none}
.cfm .cfm-fb{flex:none;min-height:22px;text-align:center;font-size:clamp(11px,1.6vh,13px);font-weight:600;line-height:1.4;color:var(--gui-muted)}
.cfm .cfm-fb.cfm-good{color:var(--cfm-green);animation:cfm-pop .35s cubic-bezier(.34,1.56,.64,1)}
.cfm .cfm-fb.cfm-bad{color:var(--cfm-red)}
.cfm .gui-pad.custom-pad{display:none;margin-top:0}
.cfm .cfm-touch{display:none;gap:12px;justify-content:center}
.cfm .cfm-tbtn{width:52px;height:52px;border-radius:50%;border:1px solid var(--gui-line);background:var(--gui-surface);color:var(--gui-ink);font-size:20px;cursor:pointer;touch-action:manipulation}
.cfm .cfm-tbtn:active{transform:scale(.94)}
.cfm .cfm-tbtn.cfm-tok{background:var(--cfm-green);border-color:var(--cfm-green);color:#fff}
.cfm .cfm-animal .cfm-in{animation:cfm-pop .4s cubic-bezier(.34,1.56,.64,1) backwards}
.cfm .cfm-animal .cfm-body{animation:cfm-bob 3s ease-in-out infinite}
@keyframes cfm-pop{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes cfm-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes cfm-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}50%{transform:translateX(5px)}75%{transform:translateX(-3px)}}
@media (pointer:coarse),(max-width:640px){
  .cfm .gui-pad.custom-pad{display:flex}
  .cfm .cfm-touch{display:flex}
  .cfm .cfm-opt{min-width:76px;font-size:30px}
  .cfm .cfm-question{font-size:16px}
}
@media (max-width:640px){
  .cfm.game-fill>.cfm-board[data-board]:not(:has(.gui-ov:not([hidden]))){flex:0 0 auto;min-height:0}
  .cfm.game-fill>.cfm-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
  .cfm .cfm-paddock{flex:0 0 auto}
  .cfm .cfm-svg{height:auto;aspect-ratio:640/420}
  .cfm .gui-info .gui-chip{padding:3px 6px;font-size:9px}
  .cfm .gui-hud{gap:5px;margin-bottom:8px}
  .cfm .gui-hud .gui-btn{min-height:32px;padding:5px 9px;font-size:9px}
  .cfm .gui-hud .gui-btn-label{display:none}
}
@media (prefers-reduced-motion:reduce){.cfm *{animation:none!important;transition-duration:.01ms!important}}
`;

/* ================================================================ */
/* MOUNT                                                            */
/* ================================================================ */
export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;
    let destroyed = false;

    /* ---- UI lokal ---- */
    let progress = loadProgress();
    let sel = 0;
    let uiKey = "";
    let cachedRound = null;
    let cheatOpen = false;
    let helpOpen = true; // panduan "How to play" tampil lebih dulu setiap dibuka
    let paused = false;
    let pauseStart = 0;
    let pauseOffset = 0;
    let fiftyHidden = null; // nilai opsi yang dibuang cheat 50:50 (ronde ini)
    const cheats = { reveal: false };
    const timers = { advance: null, level: null, tick: null };

    /* Jam permainan tidak menghitung waktu pause, agar timer tidak loncat. */
    const clockNow = () => Date.now() - pauseOffset;
    const blocked = () => destroyed || paused || helpOpen || cheatOpen;

    /* ---- state awal: campaign, singleplayer ---- */
    function freshState(levelNum) {
        const start = Math.max(1, Math.min(PREDEFINED_LEVELS + 9999, Math.floor(Number(levelNum) || progress.unlocked || 1)));
        return {
            phase: "playing",
            levelNum: start,
            seed: (Math.random() * 0x7fffffff) | 0,
            stars: 0,
            solved: 0,
            lastPick: null,
            timeLeft: 0,
        };
    }

    function currentRound() {
        const key = state.levelNum + ":" + state.seed;
        if (key !== uiKey || !cachedRound) {
            uiKey = key;
            cachedRound = getLevel(state.levelNum, state.seed);
        }
        return cachedRound;
    }

    function levelLabel(n) {
        const lv = n == null ? state.levelNum : n;
        return lv > PREDEFINED_LEVELS ? `Lv ${lv} (∞)` : `Lv ${lv}/${PREDEFINED_LEVELS}`;
    }

    /* ---------------- shell (UI kit) ---------------- */
    const shell = createGameShell(root, {
      prefix: "cfm",
      category: context.category || META.category,
      hud: {
        values: { round: `1/${PREDEFINED_LEVELS}` },
        hiddenChips: ["score", "best", "turn"],
      },
      info: [
        { raw: '<span class="gui-chip"><i class="gui-dot" data-dot></i><b data-status>Memuat…</b></span>' },
        { raw: '<span class="gui-chip"><span class="cfm-star">★</span> <b data-hud="stars">0</b></span>' },
        { raw: '<span class="gui-chip">⏱ <b data-hud="timer">--</b></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const paddock = mk("div", { class: "cfm-paddock" }, board);
          mk("svg", { class: "cfm-svg", "data-paddock": "", viewBox: "0 0 640 420", preserveAspectRatio: "xMidYMid meet", "aria-hidden": "true" }, paddock);
          mk("div", { class: "cfm-question", "data-question": "" }, board);
          mk("div", { class: "cfm-opts", "data-opts": "", title: "Keyboard: 1–3, panah + Enter" }, board);
          mk("div", { class: "cfm-fb", "data-fb": "" }, board);
          return {};
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Hitung hewan di padang, lalu klik angka yang benar atau tekan <span class=\"gui-kbd\">1</span>–<span class=\"gui-kbd\">3</span> / panah + <span class=\"gui-kbd\">Enter</span>.",
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Tap angka jawaban, atau pakai tombol ◀ ✔ ▶ di bawah papan.",
              "Gunakan tombol di bar HUD untuk Help, Cheats, Pause, Restart dan Exit.",
            ] },
            { title: "Rules", items: [
              `100 level handcrafted. Level 101+ masuk mode endless generator.`,
              "Setiap level: hitung semua hewan atau jenis tertentu, lalu pilih jawaban.",
              "Jawaban benar mendapat 1 bintang. Beberapa level punya batas waktu.",
              "Game ini dimainkan sendiri (singleplayer), tanpa bot maupun lawan.",
            ] },
            { title: "Cheats", items: [
              "Lihat jawaban, 50:50, tambah bintang, lewati ronde.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ['<span data-cheat-note></span>'],
          toggles: [
            { key: "cheat", value: "reveal", label: "Lihat jawaban" },
          ],
          cardActions: [
            { key: "cheat", value: "fifty", label: "50:50 (buang 1 salah)" },
            { key: "cheat", value: "star", label: "+1 bintang" },
            { key: "cheat", value: "skip", label: "Lewati ronde" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-res-title></span>',
          body: '<p data-res-sub></p>',
          primary: "Main lagi", primaryAction: "restart",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const row = mk("div", { class: "cfm-touch" }, padEl);
          mk("button", { type: "button", class: "cfm-tbtn", "data-nav": "prev", "aria-label": "Pilihan sebelumnya", text: "◀" }, row);
          mk("button", { type: "button", class: "cfm-tbtn cfm-tok", "data-nav": "ok", "aria-label": "Pilih jawaban", text: "✔" }, row);
          mk("button", { type: "button", class: "cfm-tbtn", "data-nav": "next", "aria-label": "Pilihan berikutnya", text: "▶" }, row);
        },
      },
    });

    /* UI-kit alias: tombol standar & aksi cheat memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-cheat]").forEach((b) => { b.dataset.act = "cheat-" + b.dataset.cheat; });

    const $ = (s) => root.querySelector(s);
    const paddockEl = $("[data-paddock]");
    const questionEl = $("[data-question]");
    const optsEl = $("[data-opts]");
    const fbEl = $("[data-fb]");
    const starsEl = $('[data-hud="stars"]');
    const roundEl = $('[data-hud="round"]');
    const timerEl = $('[data-hud="timer"]');
    const statusEl = $("[data-status]");
    const dotEl = $("[data-dot]");
    const cheatBtnEl = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const cheatBodyEl = $('[data-ov="cheat"]');
    const cheatNoteEl = $("[data-cheat-note]");
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const res = {
        title: $("[data-res-title]"),
        sub: $("[data-res-sub]"),
    };

    /* ---------------- render ---------------- */
    function buildBoard() {
        const rd = currentRound();
        paddockEl.innerHTML = `${scenerySvg()}${animalsSvg(rd)}${fenceSvg()}`;
        questionEl.innerHTML = rd.target
            ? `<svg class="cfm-qicon" viewBox="-44 -42 88 82" aria-hidden="true">${ART[rd.target]()}</svg><span>Berapa banyak ${KIND_LABEL[rd.target]}?</span>`
            : "<span>Berapa jumlah semua hewan?</span>";
        optsEl.innerHTML = rd.options.map((v, i) =>
            `<button type="button" class="cfm-opt" data-v="${v}" data-i="${i}" style="animation-delay:${i * 70}ms">${v}</button>`).join("");
    }

    function updateSel() {
        if (!optsEl || !state) return;
        const rd = currentRound();
        const canPick = state.phase === "playing";
        optsEl.querySelectorAll(".cfm-opt").forEach((b, i) => {
            b.classList.toggle("cfm-sel", canPick && i === sel && rd.options[i] !== fiftyHidden);
        });
    }

    function updateRoundUi() {
        if (!state) return;
        const rd = currentRound();
        const canPick = state.phase === "playing";

        if (starsEl) starsEl.textContent = String(state.stars);
        roundEl.textContent = levelLabel();

        optsEl.querySelectorAll(".cfm-opt").forEach((b, i) => {
            const v = rd.options[i];
            b.disabled = !canPick || v === fiftyHidden;
            b.classList.toggle("cfm-right", !!state.lastPick && !state.lastPick.skipped && !state.lastPick.timeout && v === rd.correct);
            b.classList.toggle("cfm-wrong", !!state.lastPick && !state.lastPick.correct && !state.lastPick.skipped && !state.lastPick.timeout && state.lastPick.value === v);
            b.classList.toggle("cfm-reveal", cheats.reveal && canPick && v === rd.correct);
            b.classList.toggle("cfm-hidden", v === fiftyHidden);
        });
        updateSel();
        updateTimerDisplay();

        let fb = "", fbCls = "cfm-fb";
        if (state.phase === "reveal" && state.lastPick) {
            const p = state.lastPick;
            if (p.timeout) { fb = "Waktu habis! Jawaban: " + rd.correct + "."; fbCls += " cfm-bad"; }
            else if (p.skipped) fb = "Ronde dilewati.";
            else if (p.correct) {
                fb = (state.levelNum === PREDEFINED_LEVELS ? "Level 100 selesai! Endless terbuka! " : PRAISE[state.levelNum % PRAISE.length] + " ") + "+1 ★";
                fbCls += " cfm-good";
            } else {
                fb = "Belum tepat. Jawaban: " + rd.correct + ".";
                fbCls += " cfm-bad";
            }
        }
        fbEl.textContent = fb;
        fbEl.className = fbCls;

        if (state.phase === "over") {
            res.title.textContent = state.stars >= 80 ? "Luar biasa!" : state.stars >= 40 ? "Bagus!" : "Terus berlatih!";
            res.sub.textContent = `Kamu mencapai ${levelLabel()} dan mengumpulkan ${state.stars} bintang.`;
        }

        let st, dot;
        if (state.phase === "over") {
            st = `Selesai — ${state.stars} ★`;
            dot = "#16a34a";
        } else if (state.phase === "reveal") {
            st = state.lastPick && state.lastPick.correct ? "Benar! +1 ★" : (state.lastPick && state.lastPick.timeout ? "Waktu habis" : "Belum tepat");
            dot = state.lastPick && state.lastPick.correct ? "#16a34a" : "#ef4444";
        } else {
            st = rd.timer > 0 ? "Pilih sebelum waktu habis" : "Pilih angka yang benar";
            dot = "#16a34a";
        }
        statusEl.textContent = st;
        dotEl.style.background = dot;
        renderCheats();
        syncUI();
    }

    function render() {
        if (!state || destroyed) return;
        const key = state.levelNum + ":" + state.seed;
        if (key !== uiKey) { sel = 0; fiftyHidden = null; buildBoard(); startLevelTimer(); }
        updateRoundUi();
    }

    function renderCheats() {
        cheatBtnEl.classList.toggle("on", cheatOpen || cheats.reveal);
        if (!cheatOpen) return;
        const fiftyOk = state && state.phase === "playing" && !fiftyHidden && !blocked();
        const set = (key, on, disabled, hint) => {
            const b = cheatBodyEl.querySelector(`[data-cheat="${key}"]`);
            if (!b) return;
            const em = b.querySelector("em");
            if (em) em.textContent = hint || (on ? "ON" : "OFF");
            b.classList.toggle("on", Boolean(on));
            b.disabled = Boolean(disabled);
        };
        set("reveal", cheats.reveal, false);
        set("fifty", false, !fiftyOk, "USE");
        set("star", false, false, "USE");
        set("skip", false, !(state && state.phase === "playing"), "USE");
        if (cheatNoteEl) cheatNoteEl.textContent = "Semua cheat tersedia di game solo ini.";
    }

    /* Overlays saling menekan: help > cheats > pause > result. Label tombol
       HUD update lewat span agar ikon tidak ikut tertimpa. */
    function syncUI() {
        const resultOpen = Boolean(state && state.phase === "over");
        ov.over.hidden = !resultOpen || helpOpen || cheatOpen || paused;
        ov.pause.hidden = !paused || helpOpen || cheatOpen;
        ov.cheat.hidden = !cheatOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        cheatBtnEl.classList.toggle("on", cheatOpen);
        cheatBtnEl.setAttribute("aria-pressed", String(cheatOpen));
        const label = pauseBtn.querySelector(".gui-btn-label");
        if (label) label.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
    }

    /* ---------------- timer yang bisa dibekukan ---------------- */
    function cancelTimer(kind) {
        const t = timers[kind];
        if (!t) return;
        if (t.id) clearTimeout(t.id);
        timers[kind] = null;
    }

    function clearTimers() { Object.keys(timers).forEach(cancelTimer); }

    function scheduleTimer(kind, fn, ms) {
        cancelTimer(kind);
        const due = clockNow() + ms;
        const id = setTimeout(() => {
            if (timers[kind]?.id !== id) return;
            if (destroyed) { timers[kind] = null; return; }
            if (blocked()) {
                // Keep timer pending while blocked; freeze/thaw will resume accurately.
                timers[kind] = { id: null, due, fn, remaining: Math.max(0, due - clockNow()) };
                return;
            }
            timers[kind] = null;
            fn();
        }, Math.max(0, ms));
        timers[kind] = { id, due, fn };
    }

    function freezeTimers() {
        Object.keys(timers).forEach((kind) => {
            const t = timers[kind];
            if (!t || !t.id) return;
            clearTimeout(t.id);
            t.remaining = Math.max(0, t.due - clockNow());
            t.id = null;
        });
    }

    function thawTimers() {
        Object.keys(timers).forEach((kind) => {
            const t = timers[kind];
            if (!t || t.id) return;
            const ms = typeof t.remaining === "number" ? t.remaining : Math.max(0, t.due - clockNow());
            const id = setTimeout(() => {
                if (timers[kind]?.id !== id) return;
                timers[kind] = null;
                if (destroyed || blocked()) return;
                t.fn();
            }, ms);
            t.id = id;
            delete t.remaining;
        });
    }

    function updateTimerDisplay() {
        if (!timerEl || !state) return;
        const rd = currentRound();
        if (!rd.timer || rd.timer <= 0) { timerEl.textContent = "--"; timerEl.style.color = ""; return; }
        const left = Math.max(0, Math.ceil((state.levelEndsAt - clockNow()) / 1000));
        timerEl.textContent = left + "s";
        timerEl.style.color = left <= 5 ? "#ef4444" : "";
    }

    function stopLevelTimer() {
        cancelTimer("level");
        cancelTimer("tick");
    }

    function onLevelTimeout() {
        if (destroyed || !state || state.phase !== "playing") return;
        state.lastPick = { value: null, correct: false, timeout: true };
        state.phase = "reveal";
        stopLevelTimer();
        afterStateChange();
        scheduleTimer("advance", advance, 1500);
    }

    function tickLevelTimer() {
        if (destroyed || !state || state.phase !== "playing") return;
        const left = state.levelEndsAt - clockNow();
        if (left <= 0) { updateTimerDisplay(); onLevelTimeout(); return; }
        updateTimerDisplay();
        scheduleTimer("tick", tickLevelTimer, 250);
    }

    function startLevelTimer() {
        stopLevelTimer();
        const rd = currentRound();
        if (!rd.timer || rd.timer <= 0 || !state || state.phase !== "playing") { updateTimerDisplay(); return; }
        state.levelEndsAt = clockNow() + rd.timer * 1000;
        updateTimerDisplay();
        scheduleTimer("tick", tickLevelTimer, 250);
    }

    /* ---------------- overlay toggles ---------------- */
    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !helpOpen;
        if (next === helpOpen) return;
        helpOpen = next;
        if (helpOpen) {
            cheatOpen = false;
            if (paused) togglePause(false);
            freezeTimers();
        } else {
            thawTimers();
        }
        syncUI();
    }

    function toggleCheats(on) {
        const next = typeof on === "boolean" ? on : !cheatOpen;
        if (next === cheatOpen) return;
        cheatOpen = next;
        if (cheatOpen) {
            helpOpen = false;
            if (paused) togglePause(false);
            freezeTimers();
        } else {
            thawTimers();
        }
        renderCheats();
        syncUI();
    }

    function togglePause(on) {
        if (destroyed) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        if (next) {
            paused = true;
            pauseStart = Date.now();
            cheatOpen = false;
            helpOpen = false;
            freezeTimers();
        } else {
            if (pauseStart) pauseOffset += Date.now() - pauseStart;
            pauseStart = 0;
            paused = false;
            thawTimers();
        }
        syncUI();
    }

    /* ---------------- alur permainan (solo, tanpa bot/lawan) ---------------- */
    function publish() { render(); }

    function persistProgress() {
        if (!state) return;
        const nextUnlock = Math.max(progress.unlocked || 1, state.levelNum + (state.phase === "reveal" ? 1 : 0));
        if (nextUnlock !== progress.unlocked) {
            progress.unlocked = Math.min(PREDEFINED_LEVELS + 9999, nextUnlock);
            saveProgress(progress);
        }
    }

    function afterStateChange() {
        if (state && state.phase === "reveal") persistProgress();
        publish();
    }

    function advance() {
        if (destroyed || !state) return;
        const next = state.levelNum + 1;
        state.levelNum = next;
        state.seed = (Math.random() * 0x7fffffff) | 0;
        state.lastPick = null;
        state.phase = "playing";
        if (next > (progress.unlocked || 1)) {
            progress.unlocked = Math.min(PREDEFINED_LEVELS + 9999, next);
            saveProgress(progress);
        }
        afterStateChange();
    }

    function applyAction(action) {
        if (!state || destroyed || !action) return;
        if (action.type === "restart") {
            clearTimers();
            progress = loadProgress();
            state = freshState(progress.unlocked || 1);
            afterStateChange();
            return;
        }
        if (action.type === "restart-level") {
            clearTimers();
            state.seed = (Math.random() * 0x7fffffff) | 0;
            state.lastPick = null;
            state.phase = "playing";
            afterStateChange();
            return;
        }
        if (action.type === "answer") {
            if (state.phase !== "playing") return;
            const rd = currentRound();
            const v = Number(action.value);
            if (!rd.options.includes(v) || v === fiftyHidden) return;
            const correct = v === rd.correct;
            if (correct) { state.stars++; state.solved++; }
            state.lastPick = { value: v, correct };
            state.phase = "reveal";
            stopLevelTimer();
            afterStateChange();
            scheduleTimer("advance", advance, 1500);
            return;
        }
        if (action.type === "cheat-star") {
            state.stars = Math.min(9999, state.stars + 1);
            afterStateChange();
        } else if (action.type === "cheat-skip" && state.phase === "playing") {
            clearTimers();
            state.lastPick = { value: null, correct: false, skipped: true };
            state.phase = "reveal";
            afterStateChange();
            scheduleTimer("advance", advance, 900);
        }
    }

    function submitAction(action) { applyAction(action); }

    /* ---------------- input: mouse / keyboard / virtual button ---------------- */
    function pick(v) {
        if (blocked() || !state || state.phase !== "playing") return;
        if (v === fiftyHidden) return;
        const rd = currentRound();
        if (!rd.options.includes(v)) return;
        sel = rd.options.indexOf(v);
        updateSel();
        submitAction({ type: "answer", value: v });
    }

    function moveSel(d) {
        if (blocked() || !state) return;
        const rd = currentRound();
        for (let k = 0; k < 3; k++) {
            sel = (sel + d + 3) % 3;
            if (rd.options[sel] !== fiftyHidden) break;
        }
        updateSel();
    }

    function doCheat(name) {
        if (name === "close") { toggleCheats(false); return; }
        if (paused || helpOpen) return;
        if (name === "reveal") { cheats.reveal = !cheats.reveal; updateRoundUi(); return; }
        if (name === "fifty") {
            if (state && state.phase === "playing" && !fiftyHidden) {
                const rd = currentRound();
                const wrong = rd.options.filter((v) => v !== rd.correct);
                fiftyHidden = wrong[Math.floor(Math.random() * wrong.length)];
                if (rd.options[sel] === fiftyHidden) moveSel(1);
                updateRoundUi();
            }
            return;
        }
        if (name === "star") submitAction({ type: "cheat-star" });
        else if (name === "skip") submitAction({ type: "cheat-skip" });
    }

    function handleClick(event) {
        const t = event.target.closest("[data-help],[data-help-close],[data-cheats],[data-cheat-close],[data-pause],[data-resume],[data-restart],[data-exit],[data-act],[data-cheat],[data-v],[data-nav]");
        if (!t) return;
        if (t.hasAttribute("data-help")) { toggleHelp(); return; }
        if (t.hasAttribute("data-help-close")) { toggleHelp(false); return; }
        if (t.hasAttribute("data-cheats")) { toggleCheats(); return; }
        if (t.hasAttribute("data-cheat-close")) { toggleCheats(false); return; }
        if (t.hasAttribute("data-pause")) { togglePause(); return; }
        if (t.hasAttribute("data-resume")) { togglePause(false); return; }
        if (t.hasAttribute("data-exit")) { onExit(); return; }
        if (t.hasAttribute("data-restart") || t.dataset.act === "restart") {
            if (!blocked()) submitAction({ type: "restart" });
            return;
        }
        if (t.dataset.cheat) { if (!paused && !helpOpen) doCheat(t.dataset.cheat); return; }
        if (blocked()) return;
        if (t.dataset.nav) {
            if (t.dataset.nav === "prev") moveSel(-1);
            else if (t.dataset.nav === "next") moveSel(1);
            else if (state && state.phase === "over") submitAction({ type: "restart" });
            else if (state) pick(currentRound().options[sel]);
            return;
        }
        if (t.dataset.v !== undefined) pick(parseInt(t.dataset.v, 10));
    }

    function handleHover(event) {
        const b = event.target.closest(".cfm-opt");
        if (!b || b.disabled || blocked() || !state || state.phase !== "playing") return;
        sel = parseInt(b.dataset.i, 10);
        updateSel();
    }

    function handleKey(event) {
        if (destroyed || event.ctrlKey || event.metaKey || event.altKey) return;
        const tag = event.target && event.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const code = event.code || "";
        const key = String(event.key || "").toLowerCase();
        const is = (c, k) => code === c || key === k;
        /* Prioritas: help → cheats → pause → Escape → restart → aksi game */
        if (is("KeyH", "h") || key === "?") {
            event.preventDefault();
            if (!event.repeat) toggleHelp();
            return;
        }
        if (is("KeyC", "c")) {
            event.preventDefault();
            if (!event.repeat && !helpOpen) toggleCheats();
            return;
        }
        if (is("KeyP", "p")) {
            event.preventDefault();
            if (!event.repeat && !helpOpen && !cheatOpen) togglePause();
            return;
        }
        if (is("Escape", "escape")) {
            event.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            return;
        }
        if (is("KeyR", "r")) {
            event.preventDefault();
            if (!event.repeat && !blocked()) submitAction({ type: "restart" });
            return;
        }
        if (tag === "BUTTON") return; // biarkan Enter/Space native pada tombol HUD
        if (!state || blocked()) { event.preventDefault(); return; }
        if (key >= "1" && key <= "3") { pick(currentRound().options[Number(key) - 1]); event.preventDefault(); return; }
        if (is("ArrowLeft", "arrowleft")) { moveSel(-1); event.preventDefault(); return; }
        if (is("ArrowRight", "arrowright")) { moveSel(1); event.preventDefault(); return; }
        if (is("Enter", "enter") || key === " ") {
            if (state.phase === "over") submitAction({ type: "restart" });
            else pick(currentRound().options[sel]);
            event.preventDefault();
        }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("mouseover", handleHover);
    document.addEventListener("keydown", handleKey);
    syncUI();

    /* ---------------- boot: panduan dulu, lalu permainan solo ---------------- */
    progress = loadProgress();
    state = freshState(progress.unlocked || 1);
    afterStateChange();

    return {
        destroy() {
            destroyed = true;
            clearTimers();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("mouseover", handleHover);
            document.removeEventListener("keydown", handleKey);
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}