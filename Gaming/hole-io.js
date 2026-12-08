/* ==== GAME: hole-io.js ==== */
/*
  Hole Io — versi template baru (export META + mount).
  - Dunia 1600x1000 dengan kamera mengikuti pemain (area ~3.8x lebih luas).
  - 103+ objek per wave, 3 bot rival, generator kota dijamin bisa diselesaikan.
  - Kota dibangkitkan deterministik dari seed => state online tetap kecil.
  - Simpan file ini sebagai js/games/hole-io.js lalu jalankan:
    node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- hole-io (.hi-) ---- */
.hi.game-fill > .hi-board[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:0;aspect-ratio:auto;padding:64px 0 0;border:0;border-radius:12px;overflow:hidden;background:#fbfbfd;user-select:none;-webkit-user-select:none}
.hi.game-fill > .hi-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.hi [data-board] .gui-board-top{z-index:3}
.hi [data-board] .gui-ov{z-index:4}
.hi .hi-svg{display:block;width:100%;height:100%;min-height:0;flex:1 1 auto;touch-action:none;user-select:none;-webkit-user-select:none}
.hi .hi-toast{position:absolute;left:50%;top:72px;z-index:3;transform:translateX(-50%);max-width:70%;padding:6px 12px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);box-shadow:var(--gui-shadow);font:700 11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;text-align:center;opacity:0;pointer-events:none;transition:opacity .18s}
.hi .hi-toast[data-show="1"]{opacity:1}
.hi .hi-win{color:var(--gui-green)}
.hi .hi-lose{color:var(--gui-red)}
.hi .gui-pad.custom-pad{display:none;align-items:center;justify-content:center;margin-top:0}
.hi.touch .gui-pad.custom-pad{display:flex}
.hi .hi-pad{display:grid;grid-template-columns:repeat(3,46px);grid-template-rows:repeat(3,44px);gap:4px}
.hi .hi-pbtn{display:grid;place-items:center;min-width:46px;min-height:44px;padding:0;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);touch-action:none;cursor:pointer}
.hi .hi-pbtn svg{width:1.15em;height:1.15em;display:block}
.hi .hi-pbtn:active{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent)}
@media (max-width:640px){
  .hi.game-fill > .hi-board[data-board]{flex:0 0 auto;aspect-ratio:800/520;padding-top:72px}
  .hi.game-fill > .hi-board[data-board]:has(.gui-ov:not([hidden])){aspect-ratio:auto;min-height:min(70dvh,620px)}
  .hi .hi-toast{top:80px}
}
@media (pointer:coarse){.hi .gui-pad.custom-pad{display:flex}}
`;


export const META = {
    id: "hole-io", // harus sama dengan nama file (tanpa .js)
    name: "Hole Io",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Telan seisi kota dengan lubang hitam yang membesar dan kalahkan para rival.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="22" cy="26" rx="13" ry="10" fill="currentColor" stroke="none"/><rect x="33" y="10" width="10" height="8" rx="1.5"/><path d="M33 10l5-5 5 5"/><circle cx="7.5" cy="12" r="2.2" fill="currentColor" stroke="none"/><circle cx="40" cy="30" r="2.6" fill="currentColor" stroke="none"/><path d="M9 36l3 6"/><path d="M13 34l3 7"/></svg>',
    bg: ["#c7d2fe", "#a5b4fc"],
    bestKey: "holeIoBest",
};

/* ============================================================
   LOGIKA MURNI (deterministik, dipakai host & client)
============================================================ */
const VIEW_W = 800, VIEW_H = 520;          // viewport kamera
const WORLD_W = 1600, WORLD_H = 1000;      // dunia sebenarnya (lebih luas)
const TIME_MS = 90000;
const WAVE_BONUS_MS = 15000;               // bonus waktu saat kota habis
const WAVE_BONUS_SCORE = 150;
const HEADSTART_MS = 2200;                 // head start acak: siapa jalan duluan
const PLAYER_SPEED = 172;
const BOT_SPEED = [128, 118, 124, 112];    // kecepatan per kursi bot
const SEAT_COLORS = ["#6366f1", "#ef4444", "#f59e0b", "#10b981"];
const SEAT_NAMES = ["Indigo", "Merah", "Kuning", "Hijau"];
const MM_W = 132; // lebar minimap (tinggi mengikuti arena)

const TYPES = [
    { id: "hydrant", r: 8, score: 10, n: 26 },
    { id: "person", r: 7, score: 15, n: 22 },
    { id: "tree", r: 13, score: 20, n: 20 },
    { id: "car", r: 19, score: 40, n: 16 },
    { id: "bus", r: 29, score: 80, n: 9 },
    { id: "house", r: 42, score: 150, n: 10 },
];

/* Tema kota: pengali jumlah objek agar tiap band level punya rasa berbeda. */
const THEMES = {
    suburb: { hydrant: 0.9, person: 1.05, tree: 1.1, car: 0.9, bus: 0.7, house: 1.15 },
    downtown: { hydrant: 1.0, person: 1.2, tree: 0.7, car: 1.25, bus: 1.3, house: 0.8 },
    park: { hydrant: 0.8, person: 1.15, tree: 1.5, car: 0.7, bus: 0.5, house: 0.7 },
    industrial: { hydrant: 1.3, person: 0.9, tree: 0.6, car: 1.1, bus: 1.25, house: 1.0 },
};

const SHAPES = {
    hydrant: '<rect x="-5" y="-8" width="10" height="14" rx="2" fill="#ef4444"/><rect x="-7" y="-4" width="14" height="3" rx="1.5" fill="#dc2626"/><circle cx="0" cy="-9" r="2.5" fill="#dc2626"/>',
    person: '<circle cx="0" cy="-6" r="3" fill="#fbbf24"/><rect x="-2.5" y="-3" width="5" height="9" rx="2.5" fill="#38bdf8"/>',
    tree: '<rect x="-2" y="0" width="4" height="9" rx="1.5" fill="#92400e"/><circle cx="0" cy="-5" r="10" fill="#22c55e"/><circle cx="-5" cy="-1" r="7" fill="#16a34a"/><circle cx="5" cy="-1" r="7" fill="#16a34a"/>',
    car: '<rect x="-17" y="-7" width="34" height="12" rx="4" fill="#f472b6"/><rect x="-9" y="-12" width="18" height="8" rx="3" fill="#f9a8d4"/><circle cx="-9" cy="6" r="4" fill="#1f2937"/><circle cx="9" cy="6" r="4" fill="#1f2937"/>',
    bus: '<rect x="-26" y="-12" width="52" height="20" rx="4" fill="#facc15"/><rect x="-21" y="-8" width="10" height="8" rx="1.5" fill="#fef9c3"/><rect x="-8" y="-8" width="10" height="8" rx="1.5" fill="#fef9c3"/><rect x="5" y="-8" width="10" height="8" rx="1.5" fill="#fef9c3"/><circle cx="-15" cy="10" r="4.5" fill="#1f2937"/><circle cx="15" cy="10" r="4.5" fill="#1f2937"/>',
    house: '<rect x="-24" y="-6" width="48" height="26" rx="2" fill="#f8fafc" stroke="#cbd5e1"/><path d="M-28 -6L0 -26 28 -6z" fill="#ef4444"/><rect x="-14" y="0" width="9" height="14" rx="1.5" fill="#60a5fa"/><rect x="5" y="0" width="9" height="14" rx="1.5" fill="#60a5fa"/>',
};

const KEYMAP = {
    ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
    KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* ============================================================
   KAMPANYE: 100 level handcrafted + generator endless 101+
   Level = misi terukur: capai target skor sebelum waktu habis.
============================================================ */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "holeIoCampaignV1";
const LEGACY_KEYS = ["holeIoBest"]; // progres lama (pra-kampanye) di-reset sekali

/* Satu entri = satu misi. arena [lebar, tinggi], time/detik, target skor,
   speed = pengali kecepatan bot, density = kepadatan objek, waveBonus = detik
   tambahan saat kota habis, mods = modifier misi. */
const LEVELS = [
    { id: 1, name: "Lubang Pemula", theme: "suburb", arena: [1400, 880], time: 100, target: 200, speed: 0.60, density: 0.78, waveBonus: 20, mods: [] },
    { id: 2, name: "Telan Pertama", theme: "suburb", arena: [1400, 880], time: 100, target: 240, speed: 0.62, density: 0.80, waveBonus: 20, mods: [] },
    { id: 3, name: "Jalan Kecil", theme: "suburb", arena: [1420, 880], time: 99, target: 280, speed: 0.64, density: 0.82, waveBonus: 20, mods: [] },
    { id: 4, name: "Taman Kota", theme: "suburb", arena: [1440, 900], time: 99, target: 320, speed: 0.66, density: 0.84, waveBonus: 20, mods: [] },
    { id: 5, name: "Rival Pertama", theme: "suburb", arena: [1460, 900], time: 98, target: 360, speed: 0.68, density: 0.86, waveBonus: 20, mods: ["rival"] },
    { id: 6, name: "Mobil Pertama", theme: "suburb", arena: [1480, 920], time: 98, target: 400, speed: 0.70, density: 0.88, waveBonus: 19, mods: [] },
    { id: 7, name: "Kota Padat", theme: "suburb", arena: [1480, 920], time: 97, target: 440, speed: 0.72, density: 0.90, waveBonus: 19, mods: ["rush"] },
    { id: 8, name: "Gang Sempit", theme: "suburb", arena: [1500, 920], time: 97, target: 470, speed: 0.74, density: 0.92, waveBonus: 19, mods: [] },
    { id: 9, name: "Dua Rival", theme: "suburb", arena: [1500, 940], time: 96, target: 500, speed: 0.76, density: 0.94, waveBonus: 19, mods: ["rival"] },
    { id: 10, name: "Lampu Hijau", theme: "suburb", arena: [1520, 940], time: 96, target: 540, speed: 0.78, density: 0.96, waveBonus: 18, mods: ["rush"] },

    { id: 11, name: "Pusat Kota", theme: "downtown", arena: [1520, 950], time: 95, target: 580, speed: 0.80, density: 0.98, waveBonus: 18, mods: [] },
    { id: 12, name: "Gedung Tinggi", theme: "downtown", arena: [1540, 950], time: 95, target: 620, speed: 0.82, density: 1.00, waveBonus: 18, mods: ["first"] },
    { id: 13, name: "Halte Ramai", theme: "downtown", arena: [1540, 960], time: 94, target: 660, speed: 0.84, density: 1.01, waveBonus: 18, mods: [] },
    { id: 14, name: "Jam Sibuk", theme: "downtown", arena: [1560, 960], time: 94, target: 700, speed: 0.85, density: 1.02, waveBonus: 17, mods: ["rush"] },
    { id: 15, name: "Blok Beton", theme: "downtown", arena: [1560, 980], time: 93, target: 740, speed: 0.86, density: 1.03, waveBonus: 17, mods: [] },
    { id: 16, name: "Rival Cepat", theme: "downtown", arena: [1580, 980], time: 93, target: 780, speed: 0.87, density: 1.04, waveBonus: 17, mods: ["rival"] },
    { id: 17, name: "Persimpangan", theme: "downtown", arena: [1580, 990], time: 92, target: 820, speed: 0.88, density: 1.05, waveBonus: 17, mods: [] },
    { id: 18, name: "Malam Padat", theme: "downtown", arena: [1600, 1000], time: 92, target: 860, speed: 0.89, density: 1.05, waveBonus: 16, mods: ["rush"] },
    { id: 19, name: "Zona Kuning", theme: "downtown", arena: [1600, 1000], time: 91, target: 880, speed: 0.90, density: 1.06, waveBonus: 16, mods: [] },
    { id: 20, name: "Kota Emas", theme: "downtown", arena: [1600, 1000], time: 91, target: 900, speed: 0.90, density: 1.06, waveBonus: 16, mods: ["double"] },

    { id: 21, name: "Taman Raya", theme: "park", arena: [1600, 1000], time: 90, target: 950, speed: 0.91, density: 1.06, waveBonus: 17, mods: [] },
    { id: 22, name: "Pohon Tua", theme: "park", arena: [1620, 1010], time: 90, target: 990, speed: 0.92, density: 1.07, waveBonus: 17, mods: ["first"] },
    { id: 23, name: "Jalur Hijau", theme: "park", arena: [1620, 1010], time: 89, target: 1030, speed: 0.93, density: 1.08, waveBonus: 16, mods: [] },
    { id: 24, name: "Hutan Mini", theme: "park", arena: [1620, 1020], time: 89, target: 1070, speed: 0.94, density: 1.08, waveBonus: 16, mods: ["rush"] },
    { id: 25, name: "Danau Kotak", theme: "park", arena: [1640, 1020], time: 88, target: 1110, speed: 0.95, density: 1.09, waveBonus: 16, mods: [] },
    { id: 26, name: "Rival Hijau", theme: "park", arena: [1640, 1020], time: 88, target: 1150, speed: 0.95, density: 1.09, waveBonus: 16, mods: ["rival"] },
    { id: 27, name: "Arena Lebar", theme: "park", arena: [1640, 1030], time: 87, target: 1190, speed: 0.96, density: 1.10, waveBonus: 15, mods: [] },
    { id: 28, name: "Dedaunan", theme: "park", arena: [1650, 1030], time: 87, target: 1230, speed: 0.97, density: 1.10, waveBonus: 15, mods: ["rush"] },
    { id: 29, name: "Zona Teduh", theme: "park", arena: [1650, 1030], time: 86, target: 1260, speed: 0.97, density: 1.11, waveBonus: 15, mods: [] },
    { id: 30, name: "Hijau Emas", theme: "park", arena: [1650, 1020], time: 86, target: 1300, speed: 0.98, density: 1.12, waveBonus: 15, mods: ["double"] },

    { id: 31, name: "Kawasan Industri", theme: "industrial", arena: [1650, 1020], time: 85, target: 1350, speed: 1.00, density: 1.12, waveBonus: 16, mods: [] },
    { id: 32, name: "Gudang Besar", theme: "industrial", arena: [1670, 1030], time: 85, target: 1390, speed: 1.00, density: 1.13, waveBonus: 15, mods: ["nohead"] },
    { id: 33, name: "Bus Malam", theme: "industrial", arena: [1670, 1030], time: 84, target: 1430, speed: 1.01, density: 1.13, waveBonus: 15, mods: [] },
    { id: 34, name: "Rel Panjang", theme: "industrial", arena: [1670, 1040], time: 84, target: 1470, speed: 1.02, density: 1.14, waveBonus: 15, mods: ["rush"] },
    { id: 35, name: "Pabrik Tua", theme: "industrial", arena: [1680, 1040], time: 83, target: 1510, speed: 1.02, density: 1.14, waveBonus: 15, mods: [] },
    { id: 36, name: "Rival Baja", theme: "industrial", arena: [1680, 1050], time: 83, target: 1550, speed: 1.03, density: 1.15, waveBonus: 14, mods: ["rival"] },
    { id: 37, name: "Gerbang Sempit", theme: "industrial", arena: [1680, 1050], time: 82, target: 1590, speed: 1.04, density: 1.15, waveBonus: 14, mods: [] },
    { id: 38, name: "Beban Berat", theme: "industrial", arena: [1700, 1050], time: 82, target: 1630, speed: 1.04, density: 1.16, waveBonus: 14, mods: ["rush"] },
    { id: 39, name: "Zona Merah", theme: "industrial", arena: [1700, 1060], time: 81, target: 1670, speed: 1.05, density: 1.17, waveBonus: 14, mods: [] },
    { id: 40, name: "Baja Emas", theme: "industrial", arena: [1700, 1050], time: 81, target: 1700, speed: 1.06, density: 1.18, waveBonus: 14, mods: ["double"] },

    { id: 41, name: "Kembali ke Kota", theme: "downtown", arena: [1700, 1050], time: 80, target: 1750, speed: 1.06, density: 1.18, waveBonus: 15, mods: [] },
    { id: 42, name: "Menara Dua", theme: "downtown", arena: [1720, 1060], time: 80, target: 1790, speed: 1.07, density: 1.19, waveBonus: 15, mods: ["first"] },
    { id: 43, name: "Trotoar Sibuk", theme: "downtown", arena: [1720, 1060], time: 79, target: 1830, speed: 1.07, density: 1.19, waveBonus: 14, mods: [] },
    { id: 44, name: "Lampu Merah", theme: "downtown", arena: [1720, 1070], time: 79, target: 1870, speed: 1.08, density: 1.20, waveBonus: 14, mods: ["rush"] },
    { id: 45, name: "Blok Rapat", theme: "downtown", arena: [1740, 1070], time: 78, target: 1910, speed: 1.08, density: 1.20, waveBonus: 14, mods: [] },
    { id: 46, name: "Rival Senior", theme: "downtown", arena: [1740, 1080], time: 78, target: 1950, speed: 1.09, density: 1.21, waveBonus: 14, mods: ["rival"] },
    { id: 47, name: "Jembatan Kota", theme: "downtown", arena: [1740, 1080], time: 77, target: 1990, speed: 1.10, density: 1.21, waveBonus: 13, mods: [] },
    { id: 48, name: "Arus Cepat", theme: "downtown", arena: [1750, 1080], time: 77, target: 2030, speed: 1.10, density: 1.22, waveBonus: 13, mods: ["rush"] },
    { id: 49, name: "Zona Oranye", theme: "downtown", arena: [1750, 1090], time: 76, target: 2070, speed: 1.11, density: 1.22, waveBonus: 13, mods: [] },
    { id: 50, name: "Kota Perak", theme: "downtown", arena: [1750, 1080], time: 76, target: 2100, speed: 1.12, density: 1.23, waveBonus: 13, mods: ["double"] },

    { id: 51, name: "Pinggir Kota", theme: "suburb", arena: [1750, 1080], time: 76, target: 2150, speed: 1.12, density: 1.23, waveBonus: 14, mods: [] },
    { id: 52, name: "Rumah Kecil", theme: "suburb", arena: [1770, 1090], time: 75, target: 2190, speed: 1.13, density: 1.24, waveBonus: 14, mods: ["nohead"] },
    { id: 53, name: "Pagar Putih", theme: "suburb", arena: [1770, 1090], time: 75, target: 2230, speed: 1.13, density: 1.24, waveBonus: 13, mods: [] },
    { id: 54, name: "Lapangan", theme: "suburb", arena: [1770, 1100], time: 74, target: 2270, speed: 1.14, density: 1.25, waveBonus: 13, mods: ["rush"] },
    { id: 55, name: "Kompleks Baru", theme: "suburb", arena: [1780, 1100], time: 74, target: 2310, speed: 1.14, density: 1.25, waveBonus: 13, mods: [] },
    { id: 56, name: "Rival Tetangga", theme: "suburb", arena: [1780, 1110], time: 73, target: 2350, speed: 1.15, density: 1.26, waveBonus: 13, mods: ["rival"] },
    { id: 57, name: "Jalan Berliku", theme: "suburb", arena: [1780, 1110], time: 73, target: 2390, speed: 1.16, density: 1.26, waveBonus: 12, mods: [] },
    { id: 58, name: "Taman Perumahan", theme: "suburb", arena: [1800, 1110], time: 72, target: 2430, speed: 1.16, density: 1.27, waveBonus: 12, mods: ["rush"] },
    { id: 59, name: "Zona Biru", theme: "suburb", arena: [1800, 1120], time: 72, target: 2470, speed: 1.17, density: 1.27, waveBonus: 12, mods: [] },
    { id: 60, name: "Perumahan Emas", theme: "suburb", arena: [1800, 1110], time: 72, target: 2500, speed: 1.18, density: 1.28, waveBonus: 12, mods: ["double"] },

    { id: 61, name: "Taman Pusat", theme: "park", arena: [1800, 1110], time: 72, target: 2550, speed: 1.18, density: 1.28, waveBonus: 13, mods: [] },
    { id: 62, name: "Air Mancur", theme: "park", arena: [1820, 1120], time: 71, target: 2590, speed: 1.19, density: 1.29, waveBonus: 13, mods: ["first"] },
    { id: 63, name: "Bangku Panjang", theme: "park", arena: [1820, 1120], time: 71, target: 2630, speed: 1.19, density: 1.29, waveBonus: 13, mods: [] },
    { id: 64, name: "Pohon Raksasa", theme: "park", arena: [1820, 1130], time: 70, target: 2670, speed: 1.20, density: 1.30, waveBonus: 12, mods: ["rush"] },
    { id: 65, name: "Labirin Hijau", theme: "park", arena: [1840, 1130], time: 70, target: 2710, speed: 1.20, density: 1.30, waveBonus: 12, mods: [] },
    { id: 66, name: "Rival Alam", theme: "park", arena: [1840, 1140], time: 69, target: 2750, speed: 1.21, density: 1.31, waveBonus: 12, mods: ["rival"] },
    { id: 67, name: "Arena Terbuka", theme: "park", arena: [1840, 1140], time: 69, target: 2790, speed: 1.21, density: 1.31, waveBonus: 12, mods: [] },
    { id: 68, name: "Rimbun", theme: "park", arena: [1850, 1140], time: 68, target: 2830, speed: 1.22, density: 1.32, waveBonus: 11, mods: ["rush"] },
    { id: 69, name: "Zona Ungu", theme: "park", arena: [1850, 1150], time: 68, target: 2870, speed: 1.22, density: 1.32, waveBonus: 11, mods: [] },
    { id: 70, name: "Taman Emas", theme: "park", arena: [1850, 1140], time: 68, target: 2900, speed: 1.22, density: 1.32, waveBonus: 11, mods: ["double"] },

    { id: 71, name: "Zona Pabrik", theme: "industrial", arena: [1850, 1140], time: 68, target: 2950, speed: 1.23, density: 1.33, waveBonus: 12, mods: [] },
    { id: 72, name: "Cerobong", theme: "industrial", arena: [1870, 1150], time: 67, target: 2990, speed: 1.23, density: 1.33, waveBonus: 12, mods: ["nohead"] },
    { id: 73, name: "Kontainer", theme: "industrial", arena: [1870, 1150], time: 67, target: 3030, speed: 1.24, density: 1.34, waveBonus: 12, mods: [] },
    { id: 74, name: "Lori Cepat", theme: "industrial", arena: [1870, 1160], time: 66, target: 3070, speed: 1.24, density: 1.34, waveBonus: 11, mods: ["rush"] },
    { id: 75, name: "Gudang Baja", theme: "industrial", arena: [1880, 1160], time: 66, target: 3110, speed: 1.25, density: 1.35, waveBonus: 11, mods: [] },
    { id: 76, name: "Rival Mesin", theme: "industrial", arena: [1880, 1170], time: 65, target: 3150, speed: 1.25, density: 1.35, waveBonus: 11, mods: ["rival"] },
    { id: 77, name: "Lorong Sempit", theme: "industrial", arena: [1880, 1170], time: 65, target: 3190, speed: 1.26, density: 1.36, waveBonus: 11, mods: [] },
    { id: 78, name: "Beban Padat", theme: "industrial", arena: [1900, 1170], time: 65, target: 3230, speed: 1.26, density: 1.36, waveBonus: 10, mods: ["rush"] },
    { id: 79, name: "Zona Hitam", theme: "industrial", arena: [1900, 1180], time: 64, target: 3270, speed: 1.27, density: 1.37, waveBonus: 10, mods: [] },
    { id: 80, name: "Pabrik Emas", theme: "industrial", arena: [1900, 1170], time: 64, target: 3300, speed: 1.28, density: 1.38, waveBonus: 10, mods: ["double"] },

    { id: 81, name: "Metro Sibuk", theme: "downtown", arena: [1900, 1170], time: 64, target: 3350, speed: 1.28, density: 1.38, waveBonus: 11, mods: [] },
    { id: 82, name: "Menara Kembar", theme: "downtown", arena: [1920, 1180], time: 63, target: 3390, speed: 1.29, density: 1.39, waveBonus: 11, mods: ["fast"] },
    { id: 83, name: "Plaza Besar", theme: "downtown", arena: [1920, 1180], time: 63, target: 3430, speed: 1.29, density: 1.39, waveBonus: 11, mods: [] },
    { id: 84, name: "Lampu Kota", theme: "downtown", arena: [1920, 1190], time: 62, target: 3470, speed: 1.30, density: 1.40, waveBonus: 10, mods: ["rush"] },
    { id: 85, name: "Beton Tinggi", theme: "downtown", arena: [1940, 1190], time: 62, target: 3510, speed: 1.30, density: 1.40, waveBonus: 10, mods: [] },
    { id: 86, name: "Rival Ibukota", theme: "downtown", arena: [1940, 1200], time: 62, target: 3550, speed: 1.31, density: 1.41, waveBonus: 10, mods: ["rival"] },
    { id: 87, name: "Jalan Layang", theme: "downtown", arena: [1940, 1200], time: 61, target: 3590, speed: 1.31, density: 1.41, waveBonus: 10, mods: [] },
    { id: 88, name: "Macet Total", theme: "downtown", arena: [1950, 1200], time: 61, target: 3630, speed: 1.32, density: 1.42, waveBonus: 9, mods: ["rush"] },
    { id: 89, name: "Zona Merah Muda", theme: "downtown", arena: [1950, 1210], time: 60, target: 3670, speed: 1.32, density: 1.42, waveBonus: 9, mods: [] },
    { id: 90, name: "Metro Emas", theme: "downtown", arena: [1950, 1200], time: 60, target: 3700, speed: 1.32, density: 1.42, waveBonus: 9, mods: ["double"] },

    { id: 91, name: "Final Kota", theme: "downtown", arena: [1950, 1200], time: 62, target: 3750, speed: 1.33, density: 1.43, waveBonus: 10, mods: [] },
    { id: 92, name: "Gerbang Akhir", theme: "industrial", arena: [1960, 1210], time: 62, target: 3790, speed: 1.34, density: 1.43, waveBonus: 10, mods: ["nohead"] },
    { id: 93, name: "Arena Raksasa", theme: "park", arena: [1960, 1210], time: 61, target: 3830, speed: 1.34, density: 1.44, waveBonus: 9, mods: [] },
    { id: 94, name: "Rival Juara", theme: "suburb", arena: [1960, 1220], time: 61, target: 3870, speed: 1.35, density: 1.44, waveBonus: 9, mods: ["rush"] },
    { id: 95, name: "Tekanan Tinggi", theme: "industrial", arena: [1980, 1220], time: 60, target: 3910, speed: 1.35, density: 1.45, waveBonus: 9, mods: ["fast"] },
    { id: 96, name: "Tanpa Ampun", theme: "downtown", arena: [1980, 1230], time: 60, target: 3950, speed: 1.36, density: 1.45, waveBonus: 9, mods: ["rival"] },
    { id: 97, name: "Lubang Raksasa", theme: "park", arena: [1980, 1230], time: 60, target: 3990, speed: 1.36, density: 1.45, waveBonus: 9, mods: [] },
    { id: 98, name: "Detik Terakhir", theme: "suburb", arena: [2000, 1230], time: 59, target: 4030, speed: 1.37, density: 1.45, waveBonus: 8, mods: ["rush"] },
    { id: 99, name: "Juara Kota", theme: "downtown", arena: [2000, 1240], time: 59, target: 4070, speed: 1.37, density: 1.45, waveBonus: 8, mods: [] },
    { id: 100, name: "Legenda 100", theme: "industrial", arena: [2000, 1200], time: 60, target: 4200, speed: 1.38, density: 1.45, waveBonus: 12, mods: ["double"] },
];

const DEFAULT_MATCH = {
    id: 0, name: "Duel Online", theme: null, arena: [WORLD_W, WORLD_H],
    time: TIME_MS / 1000, target: 0, speed: 1, density: 1,
    waveBonus: WAVE_BONUS_MS / 1000, mods: [],
};

function seedForLevel(n) { return (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; }

/* Endless 101+: arena, target, waktu, dan modifier digenerate deterministik
   dari nomor level; kesulitan naik lalu dibatasi agar tetap adil. */
function generateEndlessLevel(n) {
    const num = Math.max(CAMPAIGN_TOTAL + 1, n | 0);
    const k = num - CAMPAIGN_TOTAL;
    const theme = ["suburb", "downtown", "park", "industrial"][(k - 1) % 4];
    const arenaW = Math.min(2200, 2000 + Math.floor((k - 1) / 8) * 10);
    const arenaH = Math.min(1320, 1200 + Math.floor((k - 1) / 10) * 8);
    const target = Math.min(5200, 4150 + Math.floor((k - 1) * 4));
    const time = Math.max(58, 64 - Math.floor((k - 1) / 25));
    const speed = Math.min(1.55, 1.38 + (k - 1) * 0.003);
    const density = Math.min(1.8, 1.45 + (k - 1) * 0.0025);
    const waveBonus = Math.max(9, 14 - Math.floor((k - 1) / 30));
    const mods = [];
    if (k % 5 === 0) mods.push("double");
    if (k % 7 === 0) mods.push("rush");
    if (k % 11 === 0) mods.push("rival");
    if (k % 13 === 0) mods.push("fast");
    if (k % 17 === 0) mods.push("nohead");
    if (k % 19 === 0) mods.push("first");
    return {
        id: num, name: "Endless " + k, theme, arena: [arenaW, arenaH],
        time, target, speed, density,
        waveBonus, mods, endless: true,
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
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (raw) {
            const data = JSON.parse(raw);
            if (data && data.schema === CAMPAIGN_SCHEMA) {
                return { schema: CAMPAIGN_SCHEMA, unlocked: clamp(data.unlocked | 0 || 1, 1, 99999) };
            }
        }
    } catch (_) { /* storage tidak tersedia */ }
    return { schema: CAMPAIGN_SCHEMA, unlocked: 1 };
}
function saveCampaign(c) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ schema: CAMPAIGN_SCHEMA, unlocked: clamp(c.unlocked | 0 || 1, 1, 99999) }));
    } catch (_) { /* storage tidak tersedia */ }
}
/* Sekali saja: buang progres pra-kampanye supaya tidak bocor ke level 1-100. */
function migrateLegacyProgress() {
    try {
        if (localStorage.getItem(CAMPAIGN_KEY)) return;
        for (const key of LEGACY_KEYS) localStorage.removeItem(key);
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ schema: CAMPAIGN_SCHEMA, unlocked: 1 }));
    } catch (_) { /* storage tidak tersedia */ }
}

function radiusFor(score) { return 16 + 2.2 * Math.sqrt(Math.max(0, score)); }
function canSwallow(holeR, objR) { return holeR >= objR * 1.5 + 2; }
function waveSeed(seed, wave) { return (seed + Math.imul(wave, 0x9e3779b9)) >>> 0; }

function waveCounts(wave, density = 1, theme = null, rush = false) {
    const grow = rush ? 0.3 : 0.22;
    const cap = rush ? 2.5 : 2;
    const f = Math.min(cap, 1 + grow * (wave - 1)) * (density || 1); // makin padat tiap wave
    const mix = theme && THEMES[theme] ? THEMES[theme] : null;
    return TYPES.map((t) => ({
        id: t.id, r: t.r, score: t.score,
        n: Math.max(1, Math.round(t.n * f * (mix ? (mix[t.id] || 1) : 1))),
    }));
}

/* Jaminan "level bisa diselesaikan": skor kumulatif tier kecil harus cukup
   untuk menumbuhkan lubang hingga bisa menelan tier berikutnya. */
function solvable(tiers) {
    const sorted = [...tiers].sort((a, b) => a.r - b.r);
    let cum = 0;
    for (const t of sorted) {
        const needScore = Math.pow(Math.max(0, (t.r * 1.5 + 2 - 16) / 2.2), 2);
        if (cum + 1e-9 < needScore) return false;
        cum += t.score * t.n;
    }
    return true;
}
function ensureSolvable(tiers) {
    const c = tiers.map((t) => ({ ...t }));
    let guard = 0;
    while (!solvable(c) && guard++ < 500) c[0].n += 2;
    return c;
}

/* Posisi spawn diacak tiap pertandingan (deterministik dari seed). */
function makeSpawns(rnd, w = WORLD_W, h = WORLD_H) {
    const a = [[0.22, 0.25], [0.78, 0.25], [0.22, 0.75], [0.78, 0.75]];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a.map(([fx, fy]) => ({
        x: Math.round(fx * w + (rnd() * 2 - 1) * 70),
        y: Math.round(fy * h + (rnd() * 2 - 1) * 60),
    }));
}

/* Generator kota: semua objek DIJAMIN terpasang (gap menyusut bertahap),
   area spawn dibersihkan, hasil identik di host & client untuk seed sama. */
function makeCity(rnd, wave, spawns, w = WORLD_W, h = WORLD_H, density = 1, theme = null, rush = false) {
    const tiers = ensureSolvable(waveCounts(wave, density, theme, rush));
    const objs = [];
    for (const t of tiers) {
        for (let i = 0; i < t.n; i++) {
            let placed = null;
            for (const gap of [10, 6, 2, 0]) {
                for (let tries = 0; tries < 200 && !placed; tries++) {
                    const x = t.r + 14 + rnd() * (w - 2 * (t.r + 14));
                    const y = t.r + 14 + rnd() * (h - 2 * (t.r + 14));
                    let ok = true;
                    for (const s of spawns) {
                        if (Math.hypot(s.x - x, s.y - y) < t.r + 95) { ok = false; break; }
                    }
                    if (ok) {
                        for (const o of objs) {
                            if (Math.hypot(o.x - x, o.y - y) < o.r + t.r + gap) { ok = false; break; }
                        }
                    }
                    if (ok) placed = { x: Math.round(x), y: Math.round(y), r: t.r, score: t.score, type: t.id };
                }
                if (placed) break;
            }
            if (!placed) {
                placed = {
                    x: Math.round(t.r + 14 + rnd() * (w - 2 * (t.r + 14))),
                    y: Math.round(t.r + 14 + rnd() * (h - 2 * (t.r + 14))),
                    r: t.r, score: t.score, type: t.id,
                };
            }
            objs.push(placed);
        }
    }
    return objs;
}

function newGameState(seed, isOnline, def = null) {
    const cfg = def || DEFAULT_MATCH;
    const arena = cfg.arena || [WORLD_W, WORLD_H];
    const worldW = arena[0] || WORLD_W, worldH = arena[1] || WORLD_H;
    const mods = Array.isArray(cfg.mods) ? cfg.mods : [];
    const rnd = rng(seed);
    const spawns = makeSpawns(rnd, worldW, worldH);
    const pool = [0, 1, 2, 3];
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    // Multiplayer: kursi (warna/posisi) host & guest diacak. Solo: pemain = kursi 0.
    const seats = isOnline ? [pool[0], pool[1]] : [0, 1];
    let first = Math.floor(rnd() * 4); // siapa yang jalan duluan (acak)
    if (mods.includes("first")) first = 0;
    else if (mods.includes("rival")) first = 1 + Math.floor(rnd() * 3);
    const total = ensureSolvable(waveCounts(1, cfg.density || 1, cfg.theme || null, mods.includes("rush")))
        .reduce((a, t) => a + t.n, 0);
    return {
        v: 2, seed, wave: 1, phase: "play",
        timeLeft: Math.max(20, Number(cfg.time) || 90) * 1000,
        level: cfg.id || 0, target: cfg.target || 0,
        worldW, worldH,
        density: cfg.density || 1, theme: cfg.theme || null,
        botSpeedMul: cfg.speed || 1,
        waveBonusMs: (cfg.waveBonus != null ? cfg.waveBonus : WAVE_BONUS_MS / 1000) * 1000,
        mods, cleared: false,
        headStart: { first, ms: mods.includes("nohead") ? 0 : HEADSTART_MS },
        seats,
        holes: spawns.map((s) => ({ x: s.x, y: s.y, r: radiusFor(0), score: 0 })),
        taken: new Array(total).fill(0),
        result: null,
    };
}

function nearestEdible(objs, taken, hole) {
    let best = null, bd = Infinity;
    for (let i = 0; i < objs.length; i++) {
        if (taken[i]) continue;
        const o = objs[i];
        if (!canSwallow(hole.r, o.r)) continue;
        const d = Math.hypot(o.x - hole.x, o.y - hole.y);
        if (d < bd) { bd = d; best = o; }
    }
    return best;
}
function nearestAny(objs, taken, hole) {
    let best = null, bd = Infinity;
    for (let i = 0; i < objs.length; i++) {
        if (taken[i]) continue;
        const o = objs[i];
        const d = Math.hypot(o.x - hole.x, o.y - hole.y);
        if (d < bd) { bd = d; best = o; }
    }
    return best;
}

function eat(objs, taken, hole, ignoreSize) {
    let n = 0;
    for (let i = 0; i < objs.length; i++) {
        if (taken[i]) continue;
        const o = objs[i];
        if (!ignoreSize && !canSwallow(hole.r, o.r)) continue;
        if (Math.hypot(o.x - hole.x, o.y - hole.y) < hole.r * 0.9) {
            taken[i] = 1;
            hole.score += o.score;
            hole.r = radiusFor(hole.score);
            n++;
        }
    }
    return n;
}

function moveToward(hole, tx, ty, speed, dt) {
    const dx = tx - hole.x, dy = ty - hole.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) return;
    hole.x += (dx / d) * speed * dt;
    hole.y += (dy / d) * speed * dt;
}
function clampHole(h, w = WORLD_W, ht = WORLD_H) {
    h.x = clamp(h.x, 24, w - 24);
    h.y = clamp(h.y, 24, ht - 24);
}
function makeResult(st) {
    const ranking = [0, 1, 2, 3].sort((a, b) => st.holes[b].score - st.holes[a].score || a - b);
    return { ranking, winner: ranking[0] };
}

/* Firebase kadang mengembalikan array sebagai object — normalkan. */
function normState(s) {
    if (!s) return s;
    const arr = (v) => (Array.isArray(v) ? v : Object.values(v || {}));
    s.holes = arr(s.holes);
    s.taken = arr(s.taken);
    s.seats = arr(s.seats);
    s.headStart = s.headStart || { first: 0, ms: 0 };
    s.worldW = Number(s.worldW) || WORLD_W;
    s.worldH = Number(s.worldH) || WORLD_H;
    s.density = Number(s.density) || 1;
    s.botSpeedMul = Number(s.botSpeedMul) || 1;
    s.waveBonusMs = s.waveBonusMs != null ? Number(s.waveBonusMs) : WAVE_BONUS_MS;
    s.mods = Array.isArray(s.mods) ? s.mods : [];
    s.level = s.level | 0;
    s.target = s.target | 0;
    return s;
}

function readBest() { try { return Number(localStorage.getItem(META.bestKey)) || 0; } catch (_) { return 0; } }
function saveBest(v) { try { localStorage.setItem(META.bestKey, String(v)); } catch (_) { } }

/* ============================================================
   MOUNT
============================================================ */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"hole-io"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;

    /* ---------- shell: HUD satu baris + board penuh + overlay ---------- */
    /* ---------- shell (UI kit) ---------- */
    const shell = createGameShell(root, {
      prefix: "hi",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["wave", "hp"],
        keys: { level: "level", score: "you" },
        values: { level: "1", you: "0", best: "0" },
      },
      info: [
        { raw: '<span class="gui-chip">Peringkat <b data-hud="rank">#1</b></span>' },
        { raw: '<span class="gui-chip">Ukuran <b data-hud="size">16</b></span>' },
        { raw: '<span class="gui-chip">Target <b data-hud="target">–</b></span>' },
        { raw: '<span class="gui-chip">Wave <b data-hud="citywave">1</b></span>' },
        { raw: '<span class="gui-chip">Waktu <b data-hud="time">90</b>s</span>' },
        { raw: '<span class="gui-chip" data-hud="status">Siap</span>' },
        { raw: '<span class="gui-chip" data-hud="mode">Solo vs 3 bot · Player</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", `
            <svg class="hi-svg" data-svg viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Arena Hole Io">
              <defs>
                <pattern id="hi-grid" width="80" height="80" patternUnits="userSpaceOnUse">
                  <path d="M80 0H0V80" fill="none" stroke="#eef0f4" stroke-width="1"/>
                </pattern>
              </defs>
              <g data-g="world">
                <rect data-world-bg x="0" y="0" width="${WORLD_W}" height="${WORLD_H}" fill="#fbfbfd"/>
                <rect data-world-grid x="0" y="0" width="${WORLD_W}" height="${WORLD_H}" fill="url(#hi-grid)"/>
                <rect data-world-border x="1" y="1" width="${WORLD_W - 2}" height="${WORLD_H - 2}" rx="6" fill="none" stroke="#e6e8ee" stroke-width="2"/>
                <g data-g="city"></g><g data-g="holes"></g>
              </g>
              <g data-g="ui" pointer-events="none"></g>
              <rect data-hit x="0" y="0" width="${VIEW_W}" height="${VIEW_H}" fill="transparent"/>
            </svg>`);
          mk("div", { class: "hi-toast", "data-toast": "" }, board);
          return {};
        },
      },
      overlays: {
        cheat: {
          title: "Cheat",
          closeLabel: "Tutup", closeAction: "cheat-close",
          toggles: [
            { key: "act", value: "cheat-toggle", label: "Kecepatan ×2", attrs: ' data-key="speed" aria-label="Kecepatan kali dua"' },
            { key: "act", value: "cheat-toggle", label: "Lubang raksasa", attrs: ' data-key="size" aria-label="Lubang raksasa"' },
            { key: "act", value: "cheat-toggle", label: "Telan apa saja", attrs: ' data-key="any" aria-label="Telan apa saja"' },
            { key: "act", value: "cheat-toggle", label: "Bekukan bot", attrs: ' data-key="freeze" aria-label="Bekukan bot"' },
            { key: "act", value: "cheat-toggle", label: "Waktu ×0.25", attrs: ' data-key="slow" aria-label="Perlambat waktu"' },
          ],
          cardActions: [{ key: "act", value: "cheat-points", label: "+500" }],
          note: "Hanya untuk mode solo",
        },
        over: {
          title: '<span data-over-title class="hi-win">—</span>',
          body: '<p data-over-line>—</p>',
          footHTML: '<div class="gui-foot"><span class="gui-note">Tekan R untuk mengulang</span><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="restart" data-over-primary>Main lagi</button><button class="gui-btn" type="button" data-exit>Keluar</button></div></div>',
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        help: {
          title: "Cara bermain",
          closeLabel: "Tutup", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              '<span class="gui-kbd">W A S D</span> / panah — arahkan lubang',
              "Klik-tahan & geser mouse — arahkan ke target",
              '<span class="gui-kbd">H</span> panduan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">R</span> ulang',
            ] },
            { title: "Mobile", items: [
              "Gunakan D-pad di bawah arena untuk bergerak",
              "Tekan-tahan pada arena untuk mengarahkan lubang",
            ] },
            { title: "Aturan", items: [
              "Telan objek yang muat lubang agar makin besar.",
              "Objek tidak bisa ditelan sampai lubang cukup besar.",
              "Capai target skor level sebelum waktu habis untuk lanjut.",
              "Habiskan kota untuk naik wave dan dapat bonus waktu.",
              "Level 1-100 kampanye; level 101+ endless.",
              "Skor terbaik dan progres level tersimpan otomatis.",
            ] },
          ],
          note: "Tekan H untuk membuka panduan",
          primary: "Mengerti", primaryAction: "help-close",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const pad = mk("div", { class: "hi-pad", "data-pad": "" }, padEl);
          for (const [dir, label, icon] of [
            ["up", "Atas", "arrowUp"],
            ["left", "Kiri", "arrowLeft"],
            ["right", "Kanan", "arrowRight"],
            ["down", "Bawah", "arrowDown"],
          ]) {
            const b = mk("button", { class: "hi-pbtn", type: "button", "data-dir": dir, "aria-label": label, style: `grid-area:${dir === "up" ? "1/2" : dir === "left" ? "2/1" : dir === "right" ? "2/3" : "3/2"}` }, pad);
            b.insertAdjacentHTML("beforeend", iconSVG(icon, { size: 18 }));
          }
        },
      },
    });
    shell.app.id = "hole-io-app";
    /* UI-kit alias: close cheat memakai data-act seperti game lama. */
    root.querySelector("[data-cheat-close]")?.setAttribute("data-act", "cheat-close");
    /* Pause icon slot agar logika lama tetap bisa mengganti ikon. */
    const pbtn0 = root.querySelector("[data-pause]");
    if (pbtn0 && pbtn0.querySelector("svg")) {
        const slot = document.createElement("span");
        slot.setAttribute("data-icon-slot", "");
        pbtn0.querySelector("svg").replaceWith(slot);
    }

    /* ---------- refs ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const svg = $("[data-svg]");
    const worldG = $('[data-g="world"]');
    const worldBg = $("[data-world-bg]"), worldGrid = $("[data-world-grid]"), worldBorder = $("[data-world-border]");
    const cityG = $('[data-g="city"]');
    const holesG = $('[data-g="holes"]');
    const uiG = $('[data-g="ui"]');
    const hud = {
        you: $('[data-hud="you"]'), rank: $('[data-hud="rank"]'), size: $('[data-hud="size"]'),
        level: $('[data-hud="level"]'), target: $('[data-hud="target"]'), citywave: $('[data-hud="citywave"]'),
        time: $('[data-hud="time"]'), best: $('[data-hud="best"]'),
        status: $('[data-hud="status"]'), mode: $('[data-hud="mode"]'),
    };
    const toastEl = $("[data-toast]");
    const padEl = $("[data-pad]");
    const cheatsEl = $('[data-ov="cheat"]');
    const overEl = $('[data-ov="over"]');
    const pauseEl = $('[data-ov="pause"]');
    const helpEl = $('[data-ov="help"]');
    const overTitle = $("[data-over-title]"), overLine = $("[data-over-line]"), overPrimary = $("[data-over-primary]");
    const pbtn = $("[data-pause]"), cbtn = $("[data-cheats]");

    /* ---------- state lokal (visual & input, tidak dipublish) ---------- */
    let objs = [], builtKey = "", cityNodes = [], fades = [], prevTaken = [];
    let display = [null, null, null, null];
    let cam = { x: 0, y: 0 }, camInit = false;
    let inputs = [null, null, null, null];   // host: input per kursi
    let botCool = [0, 0, 0, 0];              // jeda "mencerna" bot setelah makan
    let cheats = { speed: false, size: false, any: false, freeze: false, slow: false };
    let cheatUsed = false, cheatOpen = false;
    /* Panduan internal tampil lebih dulu setiap kali masuk game. */
    let helpOpen = true, paused = false;
    let held = { up: false, down: false, left: false, right: false };
    let pointerTarget = null, dragging = false, lastTargetSent = 0;
    let guestActive = false;                 // host: guest sudah pernah mengirim aksi?
    let raf = null, lastT = 0, pubAcc = 0, dirty = false;
    let prevSeed = null, prevWave = 1, lastOverSeed = null;
    migrateLegacyProgress();
    let campaignState = loadCampaign();
    let currentLevel = campaignState.unlocked;
    let best = readBest();
    let destroyed = false;
    const offs = [];
    let timers = []; // item: { fn, remaining, start, id } — bisa dibekukan saat jeda

    /* Timer yang bisa dijeda: simpan sisa waktu, pasang ulang saat lanjut. */
    function armTimer(item) {
        item.start = performance.now();
        item.id = setTimeout(() => {
            timers = timers.filter((x) => x !== item);
            item.id = null;
            item.fn();
        }, item.remaining);
    }
    function later(fn, ms) {
        const item = { fn, remaining: ms, start: 0, id: null };
        armTimer(item);
        timers.push(item);
        return item;
    }
    function clearTimer(item) {
        if (!item) return;
        if (item.id != null) clearTimeout(item.id);
        item.id = null;
        timers = timers.filter((x) => x !== item);
    }
    function clearTimers() {
        timers.forEach((item) => { if (item.id != null) clearTimeout(item.id); item.id = null; });
        timers = [];
    }
    function pauseTimers() {
        const now = performance.now();
        for (const item of timers) {
            if (item.id == null) continue;
            clearTimeout(item.id);
            item.remaining = Math.max(0, item.remaining - (now - item.start));
            item.id = null;
        }
    }
    function resumeTimers() {
        for (const item of timers) if (item.id == null) armTimer(item);
    }
    let toastTimer = null;
    function showToast(msg) {
        toastEl.textContent = msg;
        toastEl.dataset.show = "1";
        clearTimer(toastTimer);
        toastTimer = later(() => { toastEl.dataset.show = "0"; toastTimer = null; }, 1700);
    }

    const isHost = () => !online || room.isHost;
    const localSeat = () => (state ? state.seats[playerIndex] ?? null : null);

    /* ---------- kota (DOM dibangun sekali per wave, bukan per frame) ---------- */
    function syncArena() {
        if (!state) return;
        const w = state.worldW, h = state.worldH;
        if (worldBg) { worldBg.setAttribute("width", w); worldBg.setAttribute("height", h); }
        if (worldGrid) { worldGrid.setAttribute("width", w); worldGrid.setAttribute("height", h); }
        if (worldBorder) { worldBorder.setAttribute("width", Math.max(0, w - 2)); worldBorder.setAttribute("height", Math.max(0, h - 2)); }
    }
    function ensureCity() {
        if (!state) return;
        const key = state.seed + ":" + state.wave;
        if (key === builtKey) return;
        builtKey = key;
        syncArena();
        const spawns = makeSpawns(rng(state.seed), state.worldW, state.worldH);
        objs = makeCity(rng(waveSeed(state.seed, state.wave)), state.wave, spawns, state.worldW, state.worldH, state.density, state.theme, (state.mods || []).includes("rush"));
        cityG.innerHTML = objs
            .map((o, i) => `<g data-idx="${i}" transform="translate(${o.x},${o.y})">${SHAPES[o.type]}</g>`)
            .join("");
        cityNodes = Array.from(cityG.children);
        fades = objs.map(() => 0);
        prevTaken = objs.map((_, i) => (state.taken[i] ? 1 : 0));
        for (let i = 0; i < objs.length; i++) if (prevTaken[i]) cityNodes[i].style.display = "none";
    }

    /* animasi menyusut saat objek tertelan (murni visual, lokal) */
    function syncTaken(dtMs) {
        if (!state) return;
        const tk = state.taken;
        for (let i = 0; i < objs.length; i++) {
            const taken = tk[i] ? 1 : 0;
            if (taken && !prevTaken[i]) { prevTaken[i] = 1; fades[i] = 260; }
            else if (!taken && prevTaken[i]) {
                prevTaken[i] = 0; fades[i] = 0;
                cityNodes[i].style.display = "";
                cityNodes[i].setAttribute("transform", `translate(${objs[i].x},${objs[i].y})`);
            }
            if (fades[i] > 0) {
                fades[i] = Math.max(0, fades[i] - dtMs);
                const s = fades[i] / 260, n = cityNodes[i];
                if (s <= 0.02) { n.style.display = "none"; fades[i] = 0; }
                else n.setAttribute("transform", `translate(${objs[i].x},${objs[i].y}) scale(${s.toFixed(3)})`);
            }
        }
    }

    /* ---------- kamera & interpolasi ---------- */
    function tickVisual(dt) {
        if (!state) return;
        const guest = online && !room.isHost;
        for (let i = 0; i < state.holes.length; i++) {
            const h = state.holes[i];
            if (!display[i] || !camInit) { display[i] = { x: h.x, y: h.y }; continue; }
            const k = guest ? 1 - Math.exp(-dt * 14) : 1; // client menghaluskan posisi dari host
            display[i].x += (h.x - display[i].x) * k;
            display[i].y += (h.y - display[i].y) * k;
        }
        const ls = localSeat();
        const f = ls != null && display[ls] ? display[ls] : { x: state.worldW / 2, y: state.worldH / 2 };
        const tx = clamp(f.x - VIEW_W / 2, 0, Math.max(0, state.worldW - VIEW_W));
        const ty = clamp(f.y - VIEW_H / 2, 0, Math.max(0, state.worldH - VIEW_H));
        if (!camInit) { cam.x = tx; cam.y = ty; camInit = true; }
        else {
            const k = 1 - Math.exp(-dt * 7);
            cam.x += (tx - cam.x) * k;
            cam.y += (ty - cam.y) * k;
        }
        worldG.setAttribute("transform", `translate(${(-cam.x).toFixed(1)} ${(-cam.y).toFixed(1)})`);
    }

    /* ---------- render ---------- */
    function renderHoles() {
        if (!state) { holesG.innerHTML = ""; return; }
        const ls = localSeat();
        let s = "";
        for (let i = 0; i < state.holes.length; i++) {
            const h = state.holes[i], p = display[i] || h, col = SEAT_COLORS[i];
            const frozen = state.phase === "play" && state.headStart.ms > 0 && i !== state.headStart.first;
            const x = p.x.toFixed(1), y = p.y.toFixed(1);
            s += `<circle cx="${x}" cy="${y}" r="${(h.r * 1.16).toFixed(1)}" fill="#0f172a" opacity="0.10"/>`;
            s += `<circle cx="${x}" cy="${y}" r="${h.r.toFixed(1)}" fill="#0a0a12" stroke="${col}" stroke-width="${i === ls ? 4 : 2.5}"${frozen ? ' stroke-dasharray="6 5" opacity="0.55"' : ""}/>`;
            if (frozen) {
                s += `<g fill="#ffffff" opacity="0.85"><rect x="${(p.x - 5).toFixed(1)}" y="${(p.y - 7).toFixed(1)}" width="3.6" height="14" rx="1.2"/><rect x="${(p.x + 1.4).toFixed(1)}" y="${(p.y - 7).toFixed(1)}" width="3.6" height="14" rx="1.2"/></g>`;
            }
            if (i === ls && !frozen) {
                s += `<text x="${x}" y="${(p.y - h.r - 9).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="${col}">KAMU</text>`;
            }
        }
        const inp = ls != null ? inputs[ls] : null;
        const tgt = isHost() ? (inp && inp.hasTarget ? { x: inp.tx, y: inp.ty } : null) : pointerTarget;
        if (tgt && state.phase === "play") {
            const col = SEAT_COLORS[ls ?? 0];
            s += `<g opacity="0.75"><circle cx="${tgt.x.toFixed(1)}" cy="${tgt.y.toFixed(1)}" r="7" fill="none" stroke="${col}" stroke-width="1.5"/><circle cx="${tgt.x.toFixed(1)}" cy="${tgt.y.toFixed(1)}" r="1.6" fill="${col}"/></g>`;
        }
        holesG.innerHTML = s;
    }

    function renderMinimap() {
        if (!state) { uiG.innerHTML = ""; return; }
        const sc = MM_W / state.worldW, ls = localSeat();
        const mmH = MM_W * (state.worldH / state.worldW);
        let s = `<g transform="translate(${VIEW_W - MM_W - 10} ${VIEW_H - mmH - 10})">`;
        s += `<rect width="${MM_W}" height="${mmH.toFixed(1)}" rx="7" fill="#ffffff" opacity="0.88" stroke="#e6e8ee"/>`;
        for (let i = 0; i < state.holes.length; i++) {
            const p = display[i] || state.holes[i];
            s += `<circle cx="${(p.x * sc).toFixed(1)}" cy="${(p.y * sc).toFixed(1)}" r="${i === ls ? 3 : 2.2}" fill="${SEAT_COLORS[i]}"/>`;
        }
        s += `<rect x="${(cam.x * sc).toFixed(1)}" y="${(cam.y * sc).toFixed(1)}" width="${(VIEW_W * sc).toFixed(1)}" height="${(VIEW_H * sc).toFixed(1)}" rx="2" fill="none" stroke="#94a3b8" stroke-width="1"/>`;
        s += "</g>";
        uiG.innerHTML = s;
    }

    function noteState() {
        if (!state) return;
        if (state.seed !== prevSeed) {
            prevSeed = state.seed;
            prevWave = state.wave;
            camInit = false;
            pointerTarget = null;
            const ls = localSeat(), f = state.headStart.first;
            showToast(ls === f ? "Kamu jalan duluan!" : SEAT_NAMES[f] + " jalan duluan");
        } else if (state.wave !== prevWave) {
            prevWave = state.wave;
            const bonus = Math.round((state.waveBonusMs || 0) / 1000) * ((state.mods || []).includes("double") ? 2 : 1);
            showToast("Kota habis! Wave " + state.wave + " · +" + bonus + "s");
        }
    }

    function renderOver() {
        if (!state || state.phase !== "over" || localSeat() == null) return;
        const ls = localSeat(), me = state.holes[ls];
        const res = state.result || makeResult(state);
        const top = state.holes[res.winner].score;
        const rank = res.ranking.indexOf(ls) + 1;
        const campaign = state.target > 0;
        const cleared = campaign && me.score >= state.target;
        if (campaign) {
            const endless = state.level > CAMPAIGN_TOTAL;
            overTitle.textContent = cleared
                ? (endless ? "Endless " + (state.level - CAMPAIGN_TOTAL) + " selesai!" : state.level === CAMPAIGN_TOTAL ? "Level 100 selesai!" : "Level " + state.level + " selesai!")
                : (endless ? "Endless " + (state.level - CAMPAIGN_TOTAL) + " gagal" : "Level " + state.level + " gagal");
            overTitle.className = cleared ? "hi-win" : "hi-lose";
            overLine.textContent =
                `Skor ${me.score} / target ${state.target} · Wave ${state.wave} · Peringkat #${rank}/4` +
                (cheatUsed && !online ? " · cheat" : "");
        } else {
            const win = me.score >= top; // seri = menang
            overTitle.textContent = win ? "Kamu menang!" : "Kamu kalah";
            overTitle.className = win ? "hi-win" : "hi-lose";
            overLine.textContent =
                `Skor ${me.score} · Tertinggi ${top} · Wave ${state.wave} · Peringkat #${rank}/4` +
                (cheatUsed && !online ? " · cheat" : "");
        }
        if (overPrimary) {
            overPrimary.textContent = campaign
                ? (cleared ? (state.level >= CAMPAIGN_TOTAL ? "Mulai Endless 101" : "Lanjut Level " + (state.level + 1)) : "Coba lagi")
                : "Main lagi";
            overPrimary.dataset.act = campaign && cleared ? "next-level" : "restart";
        }
        const overKey = state.seed + ":" + state.level;
        if (lastOverSeed !== overKey) {
            lastOverSeed = overKey;
            if (me.score > best) { best = me.score; saveBest(best); }
            hud.best.textContent = best;
            if (campaign && cleared) {
                const prog = loadCampaign();
                if (prog.unlocked < state.level + 1) { prog.unlocked = state.level + 1; saveCampaign(prog); }
                campaignState.unlocked = Math.max(campaignState.unlocked, prog.unlocked);
            }
        }
    }

    function renderHud() {
        const ls = localSeat();
        if (!state || ls == null) {
            hud.you.textContent = "–"; hud.rank.textContent = "–"; hud.size.textContent = "–";
            hud.level.textContent = "–"; hud.target.textContent = "–"; hud.citywave.textContent = "–";
            hud.time.textContent = "–"; hud.best.textContent = best;
            hud.mode.textContent = online ? "Mode room · menunggu host…" : playerName + " · vs 3 bot";
            hud.status.textContent = online ? "Menghubungkan…" : "Siap";
            return;
        }
        const me = state.holes[ls];
        hud.you.textContent = me.score;
        hud.rank.textContent = "#" + (1 + state.holes.filter((h) => h.score > me.score).length);
        hud.size.textContent = Math.round(me.r);
        hud.level.textContent = levelLabel(state.level);
        hud.target.textContent = state.target > 0 ? state.target : "–";
        hud.citywave.textContent = state.wave;
        hud.time.textContent = Math.ceil(state.timeLeft / 1000);
        hud.best.textContent = best;
        hud.mode.textContent = (online ? "Mode room" : "Solo vs 3 bot") + " · " + playerName + " · lubang " + SEAT_NAMES[ls].toLowerCase();
        let st;
        if (helpOpen) st = "Panduan";
        else if (paused) st = "Dijeda";
        else if (cheatOpen) st = "Jeda · cheat";
        else if (state.phase === "over") st = "Selesai";
        else if (state.headStart.ms > 0) st = (state.headStart.first === ls ? "Kamu" : SEAT_NAMES[state.headStart.first]) + " jalan duluan";
        else st = "Bermain";
        hud.status.textContent = st;
    }

    /* Overlay saling menekan: help > cheats > pause > result. */
    function syncOverlays() {
        helpEl.hidden = !helpOpen;
        cheatsEl.hidden = !cheatOpen || helpOpen || paused;
        pauseEl.hidden = !paused || cheatOpen || helpOpen;
        overEl.hidden = state?.phase !== "over" || cheatOpen || helpOpen || paused;
    }
    function syncControls() {
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pbtn.title = paused ? "Resume (P)" : "Pause (P)";
            pbtn.disabled = online && !isHost();
            const slot = pbtn.querySelector("[data-icon-slot]");
            if (slot) slot.innerHTML = iconSVG(paused ? "play" : "pause", { size: 14 });
        }
        if (cbtn) {
            const active = Object.keys(cheats).filter((k) => cheats[k]).length;
            cbtn.classList.toggle("on", active > 0);
            const label = cbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = active > 0 ? "Cheats " + active : "Cheats";
            cbtn.disabled = online;
        }
    }
    function render() {
        ensureCity();
        noteState();
        renderHoles();
        renderMinimap();
        renderOver();
        renderHud();
        syncOverlays();
        syncControls();
    }

    function publish() {
        render();
        // Hanya host yang menulis state kanonik ke Firebase (dithrottle di loop).
        if (online && room.isHost && state) room.publishState(state).catch(console.warn);
    }

    /* ---------- alur permainan (host / solo) ---------- */
    function newGame(levelNum) {
        const solo = !online;
        const lvl = solo ? Math.max(1, (levelNum | 0) || currentLevel || 1) : 0;
        if (solo) currentLevel = lvl;
        const seed = solo ? seedForLevel(lvl) : (Math.random() * 4294967296) >>> 0;
        state = newGameState(seed, online, solo ? levelDef(lvl) : null); // seed level tetap => arena deterministik
        inputs = [null, null, null, null];
        botCool = [0, 0, 0, 0];
        for (const k in cheats) cheats[k] = false;
        cheatUsed = false; cheatOpen = false; paused = false;
        camInit = false; pointerTarget = null; lastOverSeed = null; builtKey = "";
        lastT = 0; lastTargetSent = 0; // anchor waktu digeser agar tidak loncat
        syncCheatUI();
        publish();
    }

    function stepSim(dt) {
        const st = state;
        if (st.headStart.ms > 0) st.headStart.ms = Math.max(0, st.headStart.ms - dt * 1000);
        st.timeLeft -= dt * 1000 * (cheats.slow ? 0.25 : 1);
        if (st.timeLeft <= 0) {
            st.timeLeft = 0;
            st.phase = "over";
            st.cleared = false;
            st.result = makeResult(st);
            dirty = true;
            return;
        }
        const humans = online ? (guestActive ? [st.seats[0], st.seats[1]] : [st.seats[0]]) : [0];
        const ls = localSeat();

        for (let i = 0; i < 4; i++) {
            const h = st.holes[i];
            if (st.headStart.ms > 0 && i !== st.headStart.first) continue; // belum boleh jalan
            if (humans.includes(i)) {
                const inp = inputs[i];
                if (!inp) continue;
                const sp = PLAYER_SPEED * (cheats.speed && i === ls ? 2 : 1);
                if (inp.dx || inp.dy) {
                    const d = Math.hypot(inp.dx, inp.dy);
                    h.x += (inp.dx / d) * sp * dt;
                    h.y += (inp.dy / d) * sp * dt;
                } else if (inp.hasTarget) {
                    moveToward(h, inp.tx, inp.ty, sp, dt);
                }
            } else {
                if (cheats.freeze) continue;
                botCool[i] = Math.max(0, botCool[i] - dt);
                const tgt = nearestEdible(objs, st.taken, h) || nearestAny(objs, st.taken, h);
                if (tgt) {
                    const wx = tgt.x + Math.sin(st.timeLeft / 650 + i * 2.1) * 8;
                    const wy = tgt.y + Math.cos(st.timeLeft / 720 + i * 1.7) * 8;
                    const botMul = (st.botSpeedMul || 1) * ((st.mods || []).includes("fast") ? 1.15 : 1);
                    const botSp = Math.min(PLAYER_SPEED * 0.92, BOT_SPEED[i] * botMul); // pemain tetap lebih gesit
                    moveToward(h, wx, wy, botSp * (botCool[i] > 0 ? 0.35 : 1), dt);
                }
            }
            clampHole(h, st.worldW, st.worldH);
        }

        // urutan makan diacak tiap frame agar tidak ada bias giliran
        const order = Math.floor(Math.random() * 4);
        let lastEater = -1;
        for (let k = 0; k < 4; k++) {
            const i = (order + k) % 4;
            if (st.headStart.ms > 0 && i !== st.headStart.first) continue;
            const n = eat(objs, st.taken, st.holes[i], cheats.any && i === ls);
            if (n > 0) {
                lastEater = i;
                if (!humans.includes(i)) botCool[i] = 0.45 + n * 0.12;
            }
        }
        if (cheats.size && ls != null) st.holes[ls].r = Math.max(st.holes[ls].r, 120);

        // kota habis => wave selesai, bonus, lalu kota baru yang lebih padat
        if (st.taken.every((v) => v)) {
            if (lastEater >= 0) {
                const h = st.holes[lastEater];
                h.score += WAVE_BONUS_SCORE;
                h.r = radiusFor(h.score);
            }
            const bonus = (st.waveBonusMs || 0) * ((st.mods || []).includes("double") ? 2 : 1);
            st.timeLeft = Math.min(st.timeLeft + bonus, 180000);
            st.wave++;
            st.taken = makeCity(rng(waveSeed(st.seed, st.wave)), st.wave, makeSpawns(rng(st.seed), st.worldW, st.worldH), st.worldW, st.worldH, st.density, st.theme, (st.mods || []).includes("rush")).map(() => 0);
            ensureCity();
            dirty = true;
        }

        // misi campaign: target skor tercapai => level selesai
        if (st.target > 0 && ls != null && st.holes[ls].score >= st.target && st.phase === "play") {
            st.phase = "over";
            st.cleared = true;
            st.result = makeResult(st);
            dirty = true;
        }
    }

    /* ---------- aksi (template) ---------- */
    function applyAction(action, actor) {
        if (!action || typeof action !== "object" || !state) return;
        if (actor !== 0 && actor !== 1) return;
        if (state.phase !== "play" && action.t !== "restart" && action.t !== "cheat") return;
        const seat = state.seats[actor];
        if (seat == null) return;
        switch (action.t) {
            case "input": {
                const inp = inputs[seat] || (inputs[seat] = { dx: 0, dy: 0, tx: 0, ty: 0, hasTarget: false });
                inp.dx = clamp(Number(action.dx) || 0, -1, 1);
                inp.dy = clamp(Number(action.dy) || 0, -1, 1);
                if (inp.dx || inp.dy) inp.hasTarget = false;
                break;
            }
            case "target": {
                const inp = inputs[seat] || (inputs[seat] = { dx: 0, dy: 0, tx: 0, ty: 0, hasTarget: false });
                if (action.x == null) { inp.hasTarget = false; break; }
                const x = Number(action.x), y = Number(action.y);
                if (Number.isFinite(x) && Number.isFinite(y)) {
                    inp.tx = clamp(x, 0, state.worldW);
                    inp.ty = clamp(y, 0, state.worldH);
                    inp.hasTarget = true;
                    inp.dx = 0; inp.dy = 0;
                }
                break;
            }
            case "restart":
                newGame();
                break;
            case "cheat":
                if (!online) applyCheat(action);
                break;
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, playerIndex);
    }

    function applyCheat(a) {
        if (online || !state) return;
        const ls = localSeat();
        if (a.op === "toggle" && Object.prototype.hasOwnProperty.call(cheats, a.key)) {
            cheats[a.key] = !cheats[a.key];
            if (cheats[a.key]) cheatUsed = true;
            syncCheatUI();
        } else if (a.op === "points" && ls != null) {
            const h = state.holes[ls];
            h.score += 500;
            h.r = radiusFor(h.score);
            cheatUsed = true;
        }
    }
    function syncCheatUI() {
        cheatsEl.querySelectorAll("[data-key]").forEach((b) => {
            const on = !!cheats[b.dataset.key];
            b.setAttribute("aria-pressed", on ? "true" : "false");
            b.classList.toggle("on", on);
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    /* ---------- overlay & jeda ---------- */
    function releaseKeys() {
        let changed = false;
        for (const k in held) if (held[k]) { held[k] = false; changed = true; }
        if (changed) {
            pointerTarget = null;
            submitAction({ t: "input", dx: 0, dy: 0 });
            submitAction({ t: "target", x: null });
        }
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatOpen = false; releaseKeys(); }
        render();
    }
    function toggleCheats(on) {
        if (online) return; // cheat hanya untuk mode solo vs bot
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) { if (helpOpen) helpOpen = false; releaseKeys(); }
        render();
    }
    function setPaused(on) {
        on = Boolean(on);
        if (paused === on) return;
        if (online && !isHost()) return;
        paused = on;
        if (paused) {
            releaseKeys();
            pauseTimers();
        } else {
            // Geser anchor waktu: tidak ada lonjakan dt / throttle setelah lanjut.
            lastT = 0;
            lastTargetSent = 0;
            resumeTimers();
        }
        render();
    }

    /* ---------- klik (template) ---------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { setPaused(!paused); return; }
        if (t.closest("[data-resume]")) { setPaused(false); return; }
        if (t.closest("[data-restart]") || t.closest("[data-retry]")) { submitAction({ t: "restart" }); return; }
        if (t === cheatsEl) { cheatOpen = false; render(); return; }
        const b = t.closest("[data-act]");
        if (!b) return;
        const a = b.dataset.act;
        if (a === "cheat-toggle") submitAction({ t: "cheat", op: "toggle", key: b.dataset.key });
        else if (a === "cheat-points") submitAction({ t: "cheat", op: "points" });
        else if (a === "cheat-close") { cheatOpen = false; render(); }
        else if (a === "restart") submitAction({ t: "restart" });
        else if (a === "next-level") { if (!online) newGame((state?.level || currentLevel) + 1); }
    }

    /* ---------- keyboard (desktop) ---------- */
    function pushKeys() {
        const dx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
        const dy = (held.down ? 1 : 0) - (held.up ? 1 : 0);
        if (dx || dy) pointerTarget = null;
        submitAction({ t: "input", dx, dy });
    }
    function onKeyDown(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const code = e.code;
        // Prioritas: help → cheats → pause/Escape → aksi game → gerak.
        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") { toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else setPaused(!paused);
            e.preventDefault();
            return;
        }
        if (code === "KeyR" || code === "Enter") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            else submitAction({ t: "restart" });
            e.preventDefault();
            return;
        }
        if (helpOpen || cheatOpen || paused) return;
        const dir = KEYMAP[code];
        if (!dir) return;
        e.preventDefault();
        if (!held[dir]) { held[dir] = true; pushKeys(); }
    }
    function onKeyUp(e) {
        const dir = KEYMAP[e.code];
        if (!dir) return;
        if (held[dir]) { held[dir] = false; pushKeys(); }
    }

    /* ---------- mouse / sentuh: klik-tahan untuk mengarahkan ---------- */
    function toWorld(e) {
        const r = svg.getBoundingClientRect();
        const s = Math.min(r.width / VIEW_W, r.height / VIEW_H);
        const ox = (r.width - VIEW_W * s) / 2, oy = (r.height - VIEW_H * s) / 2;
        const vx = (e.clientX - r.left - ox) / s, vy = (e.clientY - r.top - oy) / s;
        const w = state?.worldW || WORLD_W, h = state?.worldH || WORLD_H;
        return { x: clamp(vx + cam.x, 0, w), y: clamp(vy + cam.y, 0, h) };
    }
    function sendTarget(w) {
        pointerTarget = w;
        const now = performance.now();
        if (now - lastTargetSent >= 70) { // throttle agar hemat bandwidth di mode room
            lastTargetSent = now;
            submitAction({ t: "target", x: w.x, y: w.y });
        }
    }
    svg.addEventListener("pointerdown", (e) => {
        if (helpOpen || cheatOpen || paused) return;
        if (!state || state.phase !== "play" || e.button > 0) return;
        e.preventDefault();
        dragging = true;
        lastTargetSent = 0;
        svg.setPointerCapture && svg.setPointerCapture(e.pointerId);
        sendTarget(toWorld(e));
    });
    svg.addEventListener("pointermove", (e) => {
        if (dragging && state && state.phase === "play") sendTarget(toWorld(e));
    });
    const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        pointerTarget = null;
        submitAction({ t: "target", x: null });
    };
    svg.addEventListener("pointerup", endDrag);
    svg.addEventListener("pointercancel", endDrag);

    /* ---------- d-pad virtual (sibling board, muncul di perangkat sentuh) ---------- */
    padEl.querySelectorAll("[data-dir]").forEach((b) => {
        const dir = b.dataset.dir;
        b.addEventListener("pointerdown", (e) => {
            if (helpOpen || cheatOpen || paused) return;
            e.preventDefault();
            b.setPointerCapture && b.setPointerCapture(e.pointerId);
            if (!held[dir]) { held[dir] = true; pushKeys(); }
        });
        const off = () => { if (held[dir]) { held[dir] = false; pushKeys(); } };
        b.addEventListener("pointerup", off);
        b.addEventListener("pointercancel", off);
    });

    /* ---------- loop utama ---------- */
    function frame(t) {
        raf = requestAnimationFrame(frame);
        if (destroyed) return;
        if (!lastT) { lastT = t; return; }
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        if (state) {
            ensureCity();
            // Jeda/help/cheat membekukan sim (timer, bot, dan animasi).
            if (!paused && !helpOpen && !cheatOpen && isHost() && state.phase === "play") {
                stepSim(dt);
                if (online) {
                    pubAcc += dt;
                    if (dirty || pubAcc >= 0.12) { // publish ~8x/detik + langsung saat event penting
                        pubAcc = 0; dirty = false;
                        tickVisual(dt);
                        syncTaken(dt * 1000);
                        publish();
                        return;
                    }
                }
            }
            if (!paused) {
                tickVisual(dt);
                syncTaken(dt * 1000);
            }
        }
        render();
    }

    /* ---------- init & wiring ---------- */
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);

    if (online) {
        const offRoom = room.onRoom && room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
        if (typeof offRoom === "function") offs.push(offRoom);
        if (room.isHost) {
            newGame(); // state awal serializable + publish
            const offAct = room.onAction && room.onAction((action) => { guestActive = true; applyAction(action, 1); });
            if (typeof offAct === "function") offs.push(offAct);
        } else {
            const offState = room.onState && room.onState((nextState) => { state = normState(nextState); render(); });
            if (typeof offState === "function") offs.push(offState);
        }
    } else {
        currentLevel = campaignState.unlocked;
        newGame(currentLevel); // mulai dari level kampanye terjauh; panduan muncul saat first-run
    }
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"hole-io"));
            destroyed = true;
            if (raf) { cancelAnimationFrame(raf); raf = null; }
            clearTimers();
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            root.removeEventListener("click", handleClick);
            offs.forEach((f) => { try { f(); } catch (_) { } });
            offs.length = 0;
            root.replaceChildren();
        },
    };
}
