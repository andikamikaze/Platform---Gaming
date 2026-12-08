/*
  fruit-slice.js — Fruit Slice (singleplayer, module template: META + mount)
  1. META.id harus sama dengan nama file tanpa .js  -> "fruit-slice"
  2. Setelah mengubah META, jalankan: node tools/build-games-manifest.mjs
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- fruit-slice (.fs-) ---- */
.fs-app.game-fill{gap:10px}
.fs-app [data-board] .gui-board-top{z-index:3}
.fs-app [data-board] .gui-ov{z-index:4}
.fs-app.game-fill>.fs-board[data-board]{position:relative;flex:1 1 auto;min-height:320px;width:min(100%,680px);margin:0 auto;padding:52px 0 0;box-sizing:border-box;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:#0b1220}
.fs-app.game-fill>.fs-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.fs-svg{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair;user-select:none;-webkit-user-select:none}
.fs-flash{position:absolute;inset:0;z-index:2;background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.35),rgba(248,113,113,.7));opacity:0;pointer-events:none}
.fs-flash.on{animation:fs-flash .32s ease-out}
@keyframes fs-flash{0%{opacity:.85}100%{opacity:0}}
.fs-board.shake{animation:fs-shake .3s ease-out}
@keyframes fs-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}
.fs-hearts{display:inline-flex;align-items:center;gap:2px;vertical-align:middle}
.fs-dot{display:inline-block;flex:none;width:7px;height:7px;border-radius:50%;background:var(--gui-accent)}
.fs-combo{color:var(--gui-amber);border-color:var(--gui-amber)}
.fs-pop{font:800 14px/1 ui-monospace,SFMono-Regular,Menlo,monospace;paint-order:stroke;stroke:#0b1220;stroke-width:3px;pointer-events:none}
.fs-bump{animation:fs-bump .2s ease-out}
@keyframes fs-bump{0%{transform:scale(1)}50%{transform:scale(1.25)}100%{transform:scale(1)}}
.fs-target{font-variant-numeric:tabular-nums}
@media (max-width:640px){
  .fs-app.game-fill>.fs-board[data-board]{flex:0 0 auto;width:100%;aspect-ratio:560/520;min-height:320px}
  .fs-app.game-fill>.fs-board[data-board]:has(.gui-ov:not([hidden])){aspect-ratio:auto;min-height:min(70dvh,620px)}
}
`;


export const META = {
    id: "fruit-slice",
    name: "Fruit Slice",
    category: "action",
    catLabel: "Action",
    desc: "Slice flying fruit, dodge bombs, chain combos.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="27" r="14"/><path d="M24 13q1-5 6-6"/><path d="M24 13q-2-4-7-4"/><path d="M6 42L42 6"/></svg>',
    bg: ["#fecdd3", "#fb7185"],
    bestKey: "fruitSliceBest",
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"fruit-slice"), GAME_CSS);
    const { category = META.category, onExit = () => { } } = context;

    /* ---------------- constants ---------------- */
    const W = 560, H = 520, G = 430;
    const LIVES = 3;
    const COMBO_WINDOW = 0.9, COMBO_BONUS = 5;
    const BOMB_GRACE_S = 8, BOMB_CHANCE = 0.16;
    const TRAIL_MS = 0.14, TRAIL_MAX = 14, HALF_LIFE = 0.65;
    const FRUITS = [
        { kind: "apple", r: 20, pts: 10 },
        { kind: "orange", r: 18, pts: 10 },
        { kind: "melon", r: 26, pts: 15 },
    ];
    const FRUIT_STYLE = {
        apple: { skin: "#ef4444", flesh: "#fecaca", leaf: "#22c55e", r: 20 },
        orange: { skin: "#f59e0b", flesh: "#fde68a", leaf: "#16a34a", r: 18 },
        melon: { skin: "#22c55e", flesh: "#bbf7d0", leaf: "#15803d", r: 26 },
    };
    const FRUIT_BY_KIND = Object.fromEntries(FRUITS.map((f) => [f.kind, f]));

    /* ---------------- campaign levels (100 handcrafted) ---------------- */
    /* Shape (Action): wave/spawn params, enemy mix/hazards, target.
       [name, target, interval, jitter, burstMin, burstMax, bombChance, bombDelay, speed, pool, lives]
       pool codes: a=apple, o=orange, m=melon */
    const LEVEL_DATA = [
        /* 1-10: Tutorial — no bombs, slow, single fruit, learn slicing */
        ["First Slice",      60,  1.50, 0.40, 1, 1, 0.00, 999, 0.92, "aaaa",    3],
        ["Apple Basket",     80,  1.45, 0.40, 1, 1, 0.00, 999, 0.93, "aaaao",   3],
        ["Citrus Hello",    100,  1.40, 0.38, 1, 1, 0.00, 999, 0.94, "aaao",    3],
        ["Mixed Bowl",      120,  1.38, 0.38, 1, 1, 0.00, 999, 0.95, "aaaoo",   3],
        ["Melon Intro",     130,  1.35, 0.36, 1, 1, 0.00, 999, 0.95, "aaom",    3],
        ["Steady Hands",    150,  1.32, 0.36, 1, 1, 0.00, 999, 0.96, "aaoom",   3],
        ["Bigger Bites",    160,  1.30, 0.35, 1, 1, 0.00, 999, 0.97, "aaomm",   3],
        ["Fruit Salad",     170,  1.28, 0.35, 1, 1, 0.00, 999, 0.98, "aaoom",   3],
        ["Quick Toss",      180,  1.24, 0.34, 1, 1, 0.00, 999, 1.00, "aooom",   3],
        ["Warm Up Done",    200,  1.20, 0.34, 1, 1, 0.00, 999, 1.00, "aaoom",   3],
        /* 11-20: Easy — bombs introduced gently, targets rise */
        ["First Bomb",      200,  1.25, 0.36, 1, 1, 0.05,  10, 1.00, "aaoom",   3],
        ["Watch Out",       220,  1.22, 0.36, 1, 1, 0.06,   8, 1.00, "aaoom",   3],
        ["Safe Slice",      230,  1.20, 0.35, 1, 1, 0.07,   8, 1.01, "aooom",   3],
        ["Melon Patch",     240,  1.20, 0.35, 1, 1, 0.07,   7, 1.01, "aommm",   3],
        ["Double Chance",   250,  1.18, 0.35, 1, 2, 0.08,   7, 1.02, "aaoom",   3],
        ["Orange Grove",    260,  1.16, 0.34, 1, 2, 0.08,   7, 1.02, "aoooo",   3],
        ["Apple Rush",      270,  1.15, 0.34, 1, 2, 0.09,   6, 1.02, "aaaaom",  3],
        ["Bomb Lesson",     280,  1.14, 0.34, 1, 2, 0.10,   6, 1.03, "aaoom",   3],
        ["Combo Time",      290,  1.12, 0.33, 1, 2, 0.10,   6, 1.03, "aaoomm",  3],
        ["Market Day",      300,  1.10, 0.33, 1, 2, 0.10,   5, 1.04, "aaoom",   3],
        /* 21-30: Easy-medium — more bombs, faster rhythm */
        ["Busy Stand",      320,  1.10, 0.34, 1, 2, 0.11,   6, 1.04, "aaomm",   3],
        ["Spicy Bombs",     330,  1.08, 0.34, 1, 2, 0.13,   5, 1.04, "aaoom",   3],
        ["Melon Madness",   340,  1.08, 0.33, 1, 2, 0.11,   6, 1.05, "aommmm",  3],
        ["Quick Hands",     350,  1.06, 0.33, 1, 2, 0.12,   5, 1.06, "aaoom",   3],
        ["Two at Once",     360,  1.10, 0.35, 2, 2, 0.10,   6, 1.04, "aaom",    3],
        ["Citrus Storm",    370,  1.05, 0.32, 1, 2, 0.12,   5, 1.06, "aoooom",  3],
        ["Risky Slice",     380,  1.04, 0.32, 1, 2, 0.14,   4, 1.06, "aaoom",   3],
        ["Fruit Frenzy",    390,  1.02, 0.32, 1, 2, 0.12,   5, 1.07, "aaoomm",  3],
        ["Bomb Dodger",     400,  1.05, 0.34, 1, 2, 0.16,   4, 1.05, "aaaoom",  3],
        ["Halfway Warm",    420,  1.00, 0.32, 1, 2, 0.13,   4, 1.07, "aaoom",   3],
        /* 31-40: Medium — regular bursts, solid pressure */
        ["Triple Treat",    430,  1.05, 0.34, 1, 3, 0.12,   5, 1.06, "aaoomm",  3],
        ["Apple Avalanche", 440,  1.00, 0.32, 1, 2, 0.13,   4, 1.08, "aaaaaom", 3],
        ["Orange Burst",    450,  1.00, 0.32, 1, 2, 0.13,   4, 1.08, "aooooom", 3],
        ["Melon Mayhem",    460,  1.00, 0.32, 1, 2, 0.13,   4, 1.08, "aommmmm", 3],
        ["Steady Storm",    470,  0.98, 0.32, 1, 2, 0.14,   4, 1.09, "aaoom",   3],
        ["Bomb Garden",     480,  1.02, 0.34, 1, 2, 0.18,   3, 1.07, "aaoomm",  3],
        ["Fast Toss",       490,  0.96, 0.30, 1, 2, 0.13,   4, 1.10, "aaoom",   3],
        ["Combo Builder",   500,  0.98, 0.32, 2, 2, 0.12,   5, 1.08, "aaoomm",  3],
        ["Mixed Pressure",  510,  0.96, 0.30, 1, 2, 0.14,   4, 1.10, "aoaomm",  3],
        ["Kitchen Heat",    530,  0.95, 0.30, 1, 3, 0.14,   4, 1.10, "aaoom",   3],
        /* 41-50: Medium+ — faster, more bombs, tighter */
        ["Slicing Spree",   540,  0.94, 0.30, 1, 2, 0.15,   4, 1.11, "aaoomm",  3],
        ["Danger Close",    550,  0.96, 0.32, 1, 2, 0.18,   3, 1.10, "aaoom",   3],
        ["Melon Flight",    560,  0.94, 0.30, 1, 2, 0.14,   4, 1.12, "aommmm",  3],
        ["Narrow Miss",     570,  0.93, 0.30, 1, 2, 0.16,   3, 1.12, "aaoom",   3],
        ["Burst Mode",      580,  1.00, 0.34, 2, 3, 0.14,   4, 1.10, "aaomm",   3],
        ["Citrus Rush",     590,  0.92, 0.30, 1, 2, 0.15,   4, 1.12, "aoooom",  3],
        ["Apple Storm",     600,  0.92, 0.30, 1, 2, 0.15,   4, 1.12, "aaaaom",  3],
        ["Bomb Squad",      610,  0.95, 0.32, 1, 2, 0.20,   3, 1.10, "aaooomm", 3],
        ["Sharp Focus",     620,  0.90, 0.28, 1, 2, 0.15,   3, 1.13, "aaoom",   3],
        ["Midpoint Peak",   650,  0.90, 0.30, 1, 3, 0.16,   3, 1.13, "aaoomm",  3],
        /* 51-60: Hard — high speed, frequent bursts */
        ["Hot Kitchen",     660,  0.90, 0.30, 1, 2, 0.16,   3, 1.14, "aaoom",   3],
        ["Melon Rain",      670,  0.92, 0.30, 1, 3, 0.15,   4, 1.13, "aommmm",  3],
        ["Bomb Rain",       680,  0.95, 0.32, 1, 2, 0.22,   2, 1.12, "aaooom",  3],
        ["Speed Slice",     690,  0.86, 0.28, 1, 2, 0.15,   3, 1.16, "aaoom",   3],
        ["Double Trouble",  700,  0.94, 0.32, 2, 3, 0.16,   3, 1.12, "aaomm",   3],
        ["Citrus Blaze",    710,  0.88, 0.28, 1, 2, 0.16,   3, 1.15, "aoooomm", 3],
        ["Apple Blaze",     720,  0.88, 0.28, 1, 2, 0.16,   3, 1.15, "aaaaoom", 3],
        ["Tight Window",    730,  0.86, 0.28, 1, 2, 0.17,   3, 1.16, "aaoom",   3],
        ["Heavy Burst",     740,  0.92, 0.30, 2, 3, 0.16,   3, 1.14, "aaoomm",  3],
        ["Fiery Feast",     760,  0.86, 0.28, 1, 3, 0.17,   3, 1.16, "aaoom",   3],
        /* 61-70: Hard+ — tight intervals, real pressure */
        ["No Mercy",        770,  0.85, 0.28, 1, 2, 0.18,   3, 1.17, "aaoom",   3],
        ["Melon Storm",     780,  0.88, 0.28, 1, 3, 0.16,   3, 1.16, "aommmm",  3],
        ["Bomb Field",      790,  0.90, 0.30, 1, 2, 0.23,   2, 1.14, "aaooomm", 3],
        ["Rapid Fire",      800,  0.84, 0.26, 1, 2, 0.17,   3, 1.18, "aaoom",   3],
        ["Combo Chase",     810,  0.86, 0.28, 2, 3, 0.16,   3, 1.16, "aaomm",   3],
        ["Citrus Fury",     820,  0.84, 0.26, 1, 2, 0.17,   3, 1.18, "aooooom", 3],
        ["Apple Fury",      830,  0.84, 0.26, 1, 2, 0.17,   3, 1.18, "aaaaaom", 3],
        ["Bomb Surge",      840,  0.88, 0.28, 1, 2, 0.22,   2, 1.16, "aaoom",   3],
        ["Full Speed",      850,  0.82, 0.26, 1, 3, 0.17,   3, 1.19, "aaoomm",  3],
        ["Blade Master",    870,  0.82, 0.26, 1, 3, 0.18,   2, 1.19, "aaoom",   3],
        /* 71-80: Very hard — expert territory */
        ["Iron Nerves",     880,  0.82, 0.26, 1, 2, 0.19,   2, 1.20, "aaoom",   3],
        ["Melon Torrent",   890,  0.84, 0.26, 1, 3, 0.17,   3, 1.18, "aommmmm", 3],
        ["Bomb Torrent",    900,  0.88, 0.28, 1, 2, 0.24,   2, 1.16, "aaooom",  3],
        ["Lightning Toss",  910,  0.80, 0.25, 1, 2, 0.18,   2, 1.21, "aaoom",   3],
        ["Burst Frenzy",    920,  0.86, 0.28, 2, 3, 0.18,   2, 1.18, "aaomm",   3],
        ["Citrus Cyclone",  930,  0.80, 0.25, 1, 3, 0.18,   2, 1.20, "aoooomm", 3],
        ["Apple Cyclone",   940,  0.80, 0.25, 1, 3, 0.18,   2, 1.20, "aaaaoom", 3],
        ["Hazard Pay",      950,  0.84, 0.26, 1, 2, 0.23,   2, 1.18, "aaoomm",  3],
        ["Relentless",      960,  0.78, 0.25, 1, 3, 0.19,   2, 1.21, "aaoom",   3],
        ["Fruit Gauntlet",  980,  0.78, 0.25, 2, 3, 0.19,   2, 1.20, "aaoomm",  3],
        /* 81-90: Expert — very tight, high targets */
        ["Expert Entry",    990,  0.78, 0.24, 1, 3, 0.20,   2, 1.22, "aaoom",   3],
        ["Melon Inferno",  1000,  0.80, 0.26, 1, 3, 0.18,   2, 1.20, "aommmmm", 3],
        ["Bomb Inferno",   1010,  0.84, 0.26, 1, 2, 0.25,   2, 1.18, "aaooomm", 3],
        ["Swift Hands",    1020,  0.76, 0.24, 1, 3, 0.20,   2, 1.23, "aaoom",   3],
        ["Chaos Mix",      1030,  0.78, 0.25, 2, 3, 0.20,   2, 1.21, "aoaomm",  3],
        ["Citrus Inferno", 1040,  0.76, 0.24, 1, 3, 0.20,   2, 1.22, "aooooom", 3],
        ["Apple Inferno",  1050,  0.76, 0.24, 1, 3, 0.20,   2, 1.22, "aaaaaom", 3],
        ["Minefield",      1060,  0.82, 0.26, 1, 2, 0.26,   2, 1.20, "aaooom",  3],
        ["No Pause",       1080,  0.75, 0.24, 2, 3, 0.20,   2, 1.23, "aaoomm",  3],
        ["Grand Trial",    1100,  0.74, 0.24, 1, 3, 0.21,   2, 1.24, "aaoom",   3],
        /* 91-100: Master — milestone climb to level 100 */
        ["Master Prep",    1120,  0.76, 0.24, 2, 3, 0.21,   2, 1.23, "aaoomm",  3],
        ["Melon Mastery",  1140,  0.78, 0.24, 1, 3, 0.20,   2, 1.22, "aommmmm", 3],
        ["Bomb Mastery",   1150,  0.82, 0.26, 1, 3, 0.27,   1, 1.20, "aaooomm", 3],
        ["Velocity",       1160,  0.74, 0.23, 1, 3, 0.21,   2, 1.25, "aaoom",   3],
        ["Storm Surge",    1180,  0.74, 0.24, 2, 3, 0.22,   2, 1.24, "aoaomm",  3],
        ["Citrus Crown",   1200,  0.74, 0.23, 2, 3, 0.21,   2, 1.24, "aooooom", 3],
        ["Apple Crown",    1220,  0.74, 0.23, 2, 3, 0.21,   2, 1.24, "aaaaaom", 3],
        ["Final Hazard",   1240,  0.76, 0.24, 1, 3, 0.26,   1, 1.22, "aaoomm",  3],
        ["Almost Legend",  1280,  0.72, 0.23, 2, 3, 0.22,   2, 1.26, "aaoomm",  3],
        ["Fruit Legend",   1350,  0.70, 0.22, 2, 3, 0.23,   1, 1.28, "aaoomm",  3],
    ];
    const LEVELS = LEVEL_DATA.map((d, i) => ({
        id: i + 1,
        name: d[0],
        target: d[1],
        interval: d[2],
        jitter: d[3],
        burstMin: d[4],
        burstMax: d[5],
        bombChance: d[6],
        bombDelay: d[7],
        speed: d[8],
        pool: d[9].split("").map((c) => (c === "m" ? "melon" : c === "o" ? "orange" : "apple")),
        lives: d[10],
    }));

    function makeRng(seed) {
        let s = (seed >>> 0) || 1;
        return function rand() {
            s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
            return s / 4294967296;
        };
    }

    function levelSeed(levelNum) {
        return ((levelNum * 1103515245 + 12345) >>> 0);
    }

    function generateEndlessLevel(levelNum) {
        /* Deterministic seeded generator for 101+ endless campaign. */
        const n = levelNum - 100; /* 1.. */
        const rng = makeRng(levelSeed(levelNum));
        const pick = (arr) => arr[(rng() * arr.length) | 0];
        const tier = Math.min(n, 60);
        const target = 1350 + n * 35 + ((rng() * 60) | 0);
        const interval = clamp(0.70 - tier * 0.002, 0.52, 0.70);
        const jitter = clamp(0.22 - tier * 0.001, 0.14, 0.22);
        const burstMax = n < 10 ? 3 : 4;
        const burstMin = n < 20 ? 2 : 2;
        const bombChance = clamp(0.20 + tier * 0.0015, 0.20, 0.30);
        const bombDelay = n < 15 ? 2 : 1;
        const speed = clamp(1.20 + tier * 0.003, 1.20, 1.40);
        const pools = ["aaoomm", "aoaomm", "aaommm", "aommmm", "aoooomm", "aaaaoom", "aaooomm"];
        const pool = pick(pools).split("").map((c) => (c === "m" ? "melon" : c === "o" ? "orange" : "apple"));
        const names = ["Endless Orchard", "Endless Storm", "Endless Frenzy", "Endless Blitz", "Endless Feast"];
        return {
            id: levelNum,
            name: pick(names) + " " + levelNum,
            target,
            interval,
            jitter,
            burstMin,
            burstMax,
            bombChance,
            bombDelay,
            speed,
            pool,
            lives: 3,
            endless: true,
        };
    }

    function getLevel(levelNum) {
        if (levelNum <= LEVELS.length) return LEVELS[levelNum - 1];
        return generateEndlessLevel(levelNum);
    }

    /* ---------------- progress (versioned, old random progress reset) ---------------- */
    const PROGRESS_KEY = "fruitSliceCampaignV1";
    const LEGACY_KEYS = ["fruitSliceBest"];

    function defaultProgress() {
        return { schemaVersion: 1, highestUnlocked: 1, lastLevel: 1, bestScore: 0 };
    }

    function loadProgress() {
        try {
            const raw = localStorage.getItem(PROGRESS_KEY);
            if (raw) {
                const p = JSON.parse(raw);
                if (p && p.schemaVersion === 1) {
                    return {
                        schemaVersion: 1,
                        highestUnlocked: clamp(parseInt(p.highestUnlocked, 10) || 1, 1, 9999),
                        lastLevel: clamp(parseInt(p.lastLevel, 10) || 1, 1, 9999),
                        bestScore: Math.max(0, parseInt(p.bestScore, 10) || 0),
                    };
                }
            }
        } catch (e) { /* ignore */ }
        /* Reset/migrate old progress: keep legacy best score as a souvenir, but do not carry level progress. */
        const fresh = defaultProgress();
        try {
            const legacyBest = parseInt(localStorage.getItem("fruitSliceBest"), 10) || 0;
            if (legacyBest > 0) fresh.bestScore = legacyBest;
        } catch (e) { /* ignore */ }
        saveProgress(fresh);
        return fresh;
    }

    function saveProgress(p) {
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
    }
    const NS = "http://www.w3.org/2000/svg";
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

    /* ---------------- pure helpers ---------------- */
    function segDist2(x1, y1, x2, y2, cx, cy) {
        const dx = x2 - x1, dy = y2 - y1;
        const len2 = dx * dx + dy * dy;
        let t = len2 > 0 ? ((cx - x1) * dx + (cy - y1) * dy) / len2 : 0;
        t = clamp(t, 0, 1);
        const px = x1 + t * dx, py = y1 + t * dy;
        return (px - cx) * (px - cx) + (py - cy) * (py - cy);
    }
    function segHitsCircle(x1, y1, x2, y2, cx, cy, r) {
        return segDist2(x1, y1, x2, y2, cx, cy) <= r * r;
    }
    function apexHeight(vy) { return (vy * vy) / (2 * G); }
    function rand() { return runRng(); }
    function randRange(a, b) { return a + rand() * (b - a); }
    function tossSpec(speedMul) {
        let vy = 0;
        do { vy = -(540 + rand() * 130) * speedMul; } while (apexHeight(vy) < 300 * speedMul * speedMul);
        const vx = (rand() < 0.5 ? -1 : 1) * (30 + rand() * 100) * speedMul;
        return { vx, vy, y: H + 30 };
    }

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "fs-app",
      boardClass: "fs-board",
      category,
      hud: {
        hiddenChips: ["hp"], /* action preset: show LEVEL + SCORE + LIVES + COMBO */
        values: { level: 1, score: 0, lives: LIVES, combo: "×1" },
      },
      info: [
        { raw: '<span class="gui-chip game-status" data-state="ready"><i class="game-status-dot"></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip fs-target" data-sub>Target: 0</span>' },
        { key: "best", label: "BEST", value: 0 },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "fs-svg", "data-el": "board", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMid meet", "aria-label": "Fruit Slice board" }, board);
          mk("rect", { x: 0, y: 0, width: W, height: H, rx: 0, fill: "#0b1220" }, svg);
          for (const ref of ["halves", "items", "juice", "rings", "pops"]) mk("g", { "data-el": ref }, svg);
          const cur = mk("g", { "data-el": "cursor", hidden: "" }, svg);
          mk("circle", { "data-el": "curRing", r: 11, fill: "none", stroke: "#fff", "stroke-width": 1.5 }, cur);
          mk("circle", { "data-el": "curDot", r: 2, fill: "#fff" }, cur);
          mk("polyline", { "data-el": "trail", fill: "none", stroke: "#fff", "stroke-width": 3, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.8, points: "" }, svg);
          mk("div", { class: "fs-flash", "data-el": "flash" }, board);
          return { svg };
        },
      },
      overlays: {
        start: {
          title: "Fruit Slice",
          body: '<p class="sub" data-el="startSub">Slice the fruit, dodge the bombs, chain combos.</p>',
          primary: "Start", primaryAction: "start",
        },
        cleared: {
          title: "Level cleared!",
          body: '<p class="sub" data-el="clearSub"></p>',
          primary: "Next level", primaryAction: "next",
          secondary: "Replay", secondaryAction: "retry",
        },
        over: {
          title: "Level failed",
          body: '<p class="sub" data-el="ovSub"></p>',
          primary: "Retry", primaryAction: "retry",
          secondary: "Level select", secondaryAction: "level-select",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
          secondary: "Restart level", secondaryAction: "restart",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [["lives", "Infinite lives"], ["noBomb", "No bombs"], ["slow", "Slow motion"], ["wide", "Wide blade"], ["auto", "Auto slice"], ["double", "Double points"]].map(([value, label]) => ({ key: "cheat", value, label })),
          cardActions: [{ key: "cheatact", value: "add", label: "+50 points" }],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              '<span class="gui-kbd">Drag</span> the mouse across fruit to slice',
              '<span class="gui-kbd">W A S D</span> / arrows — move blade, <span class="gui-kbd">Space</span> — slice',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Drag a finger through several fruit in one stroke for a combo.",
              "Tap the arena to resume after a pause.",
            ] },
            { title: "Campaign", items: [
              "100 handcrafted levels, each with a target score and curated wave.",
              "Reach the target score to clear the level. Missed fruit or bombs cost lives.",
              "Level 101+ switches to endless generated waves (seeded per level).",
              "Progress is saved locally; old pre-campaign progress was reset.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* ---------------- refs ---------------- */
    const $ = (sel) => root.querySelector(sel);
    const show = (el) => el && el.removeAttribute("hidden");
    const hide = (el) => el && el.setAttribute("hidden", "");
    const boardWrap = $("[data-board]");
    const statusWrap = $(".game-status");
    const statusEl = $("[data-status]");
    const subEl = $("[data-sub]");
    const boardEl = $('[data-el="board"]');
    const itemsG = $('[data-el="items"]');
    const halvesG = $('[data-el="halves"]');
    const juiceG = $('[data-el="juice"]');
    const ringsG = $('[data-el="rings"]');
    const popsG = $('[data-el="pops"]');
    const cursorEl = $('[data-el="cursor"]');
    const trailEl = $('[data-el="trail"]');
    const flashEl = $('[data-el="flash"]');
    const levelEl = $('[data-hud="level"]');
    const scoreEl = $('[data-hud="score"]');
    const livesEl = $('[data-hud="lives"]');
    const comboChip = $('[data-chip="combo"]');
    const comboEl = $('[data-hud="combo"]');
    const bestEl = $('[data-hud="best"]');
    const ovStart = $('[data-ov="start"]'), ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]'), ovCheats = $('[data-ov="cheats"]');
    const ovHelp = $('[data-ov="help"]'), ovCleared = $('[data-ov="cleared"]');
    const ovSub = $('[data-el="ovSub"]');
    const clearSub = $('[data-el="clearSub"]');
    const startSub = $('[data-el="startSub"]');
    const restartBtn = $("[data-restart]");
    const pauseBtn = $("[data-pause]");
    const cheatBtn = $("[data-cheats]");
    const cheatRows = {};
    root.querySelectorAll("[data-cheat]").forEach((el) => {
        cheatRows[el.getAttribute("data-cheat")] = el;
    });
    cursorEl.setAttribute("transform", "translate(" + W / 2 + " " + H / 2 + ")");

    /* ---------------- state ---------------- */
    /* Panduan internal selalu tampil lebih dulu setiap kali game dibuka. */
    let helpOpen = true;
    let cheatsOpen = false, cheatedRun = false;
    let state = null;
    let raf = 0, lastT = 0;
    let pauseAt = 0, pausedBy = null;
    let swiping = false;
    const cheats = { lives: false, noBomb: false, slow: false, wide: false, auto: false, double: false };
    const itemEls = new Map(); /* id -> { el, kind } (DOM kept OUT of serializable state) */
    const halves = [], juice = [], pops = [], rings = [], trail = [];
    const keys = { up: false, down: false, left: false, right: false, slice: false };
    const cursor = { x: W / 2, y: H / 2, visible: false };
    let progress = loadProgress();
    let currentLevelNum = progress.lastLevel || 1;
    let runRng = Math.random;

    function anyCheat() { return Object.keys(cheats).some((k) => cheats[k]); }

    function bestScore() { return progress.bestScore || 0; }
    function setBestScore(v) {
        if (v > (progress.bestScore || 0)) {
            progress.bestScore = v;
            saveProgress(progress);
            /* keep legacy key in sync for manifest/compat display */
            try { localStorage.setItem(META.bestKey, String(v)); } catch (e) { /* ignore */ }
        }
    }

    function freshState(phase, levelNum) {
        const lvl = getLevel(levelNum);
        return {
            v: 2, phase: phase, t: 0,
            levelNum: levelNum,
            level: lvl,
            target: lvl.target,
            score: 0, lives: lvl.lives, combo: 0, comboT: 9,
            items: [], nextId: 1, spawnT: 0.7, reason: "",
            cleared: false,
        };
    }

    /* ---------------- graphics ---------------- */
    function fruitEl(kind) {
        const st = FRUIT_STYLE[kind];
        const g = mk("g", {});
        g.appendChild(mk("circle", { cx: 0, cy: 0, r: st.r, fill: st.skin, stroke: "#00000030", "stroke-width": 1.5 }));
        if (kind === "melon") {
            for (let i = -1; i <= 1; i++) {
                g.appendChild(mk("path", {
                    d: "M" + i * st.r * 0.55 + " " + -st.r * 0.92 + " Q" + i * st.r * 0.75 + " 0 " + i * st.r * 0.55 + " " + st.r * 0.92,
                    fill: "none", stroke: "#15803d", "stroke-width": 3,
                }));
            }
        } else {
            g.appendChild(mk("path", {
                d: "M-4 " + (-st.r + 2) + " Q0 " + (-st.r - 5) + " 4 " + (-st.r + 2),
                fill: "none", stroke: "#7c2d12", "stroke-width": 2, "stroke-linecap": "round",
            }));
        }
        g.appendChild(mk("path", { d: "M2 " + (-st.r + 1) + " q6 -7 12 -5 q-3 7 -12 5", fill: st.leaf, stroke: "#14532d", "stroke-width": 1 }));
        return g;
    }
    function bombEl() {
        const g = mk("g", {});
        g.appendChild(mk("circle", { cx: 0, cy: 0, r: 17, fill: "#1f2937", stroke: "#4b5563", "stroke-width": 2 }));
        g.appendChild(mk("circle", { cx: -5, cy: -5, r: 4, fill: "#4b5563" }));
        g.appendChild(mk("path", { d: "M6 -14 q4 -8 12 -8", fill: "none", stroke: "#9ca3af", "stroke-width": 2, "stroke-linecap": "round" }));
        g.appendChild(mk("circle", { cx: 19, cy: -22, r: 4, fill: "#fbbf24" }));
        return g;
    }
    function heartSvg(on) {
        return '<svg viewBox="0 0 24 24" width="12" height="12" fill="' + (on ? "#ef4444" : "#e2e8f0") + '" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';
    }
    function bump(el) {
        el.classList.remove("fs-bump");
        void el.offsetWidth;
        el.classList.add("fs-bump");
    }
    function mk(tag, attrs, parent) { return ui.mk(tag, attrs, parent); }

    /* ---------------- local effects (not synced) ---------------- */
    function juiceDot(x, y, color) {
        const el = mk("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 3, fill: color });
        juiceG.appendChild(el);
        juice.push({ x, y, vx: (Math.random() - 0.5) * 220, vy: -80 - Math.random() * 140, t: 0, el });
    }
    function pop(x, y, text, color, size) {
        const el = mk("text", { class: "fs-pop", "text-anchor": "middle", fill: color });
        el.style.fontSize = size + "px";
        el.textContent = text;
        popsG.appendChild(el);
        pops.push({ x: clamp(x, 34, W - 34), y: clamp(y, 30, H - 20), t: 0, el });
    }
    function fxSlice(it, dx, dy, pts, combo) {
        const stl = FRUIT_STYLE[it.kind];
        if (!stl) return;
        const dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
        for (const side of [1, -1]) {
            const g = mk("g", {});
            const r = stl.r;
            const d = side > 0
                ? "M0 0 A" + r + " " + r + " 0 0 1 0 " + 2 * r + " Z"
                : "M0 0 A" + r + " " + r + " 0 0 0 0 " + 2 * r + " Z";
            g.appendChild(mk("path", { d, fill: stl.skin, stroke: stl.flesh, "stroke-width": 3 }));
            g.appendChild(mk("circle", { cx: 0, cy: r, r: 2.4, fill: "#00000040" }));
            halvesG.appendChild(g);
            halves.push({
                x: it.x + side * uy * 6, y: it.y - side * ux * 6,
                vx: (it.vx || 0) * 0.5 + side * uy * 130,
                vy: (it.vy || 0) * 0.35 - 60 - side * ux * 130,
                rot: 0, vr: side * 320, t: 0, el: g,
            });
        }
        for (let k = 0; k < 5; k++) juiceDot(it.x, it.y, stl.flesh);
        pop(it.x, it.y - 8, "+" + pts + (combo >= 2 ? " ×" + combo : ""), "#ffffff", combo >= 3 ? 19 : 15);
    }
    function fxBoom(x, y) {
        const el = mk("circle", { cx: x, cy: y, r: 8, fill: "none", stroke: "#f59e0b", "stroke-width": 3 });
        ringsG.appendChild(el);
        rings.push({ t: 0, el });
        for (let k = 0; k < 10; k++) juiceDot(x, y, k % 2 ? "#f87171" : "#fbbf24");
        flashEl.classList.remove("on"); void flashEl.offsetWidth; flashEl.classList.add("on");
        boardWrap.classList.remove("shake"); void boardWrap.offsetWidth; boardWrap.classList.add("shake");
    }
    function updateEffects(dt) {
        for (let i = halves.length - 1; i >= 0; i--) {
            const h = halves[i];
            h.t += dt; h.vy += G * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt;
            if (h.t >= HALF_LIFE || h.y > H + 80) { h.el.remove(); halves.splice(i, 1); continue; }
            h.el.setAttribute("transform", "translate(" + h.x.toFixed(1) + " " + h.y.toFixed(1) + ") rotate(" + h.rot.toFixed(1) + ") scale(" + (1 - 0.25 * (h.t / HALF_LIFE)).toFixed(2) + ")");
            h.el.setAttribute("opacity", (1 - h.t / HALF_LIFE).toFixed(2));
        }
        for (let i = juice.length - 1; i >= 0; i--) {
            const j = juice[i];
            j.t += dt; j.vy += G * 0.8 * dt; j.x += j.vx * dt; j.y += j.vy * dt;
            if (j.t >= 0.55) { j.el.remove(); juice.splice(i, 1); continue; }
            j.el.setAttribute("cx", j.x.toFixed(1));
            j.el.setAttribute("cy", j.y.toFixed(1));
            j.el.setAttribute("opacity", (1 - j.t / 0.55).toFixed(2));
        }
        for (let i = pops.length - 1; i >= 0; i--) {
            const p = pops[i];
            p.t += dt;
            if (p.t >= 0.8) { p.el.remove(); pops.splice(i, 1); continue; }
            const k = p.t / 0.8;
            const s = 1 + 0.3 * Math.max(0, 1 - p.t / 0.12);
            p.el.setAttribute("transform", "translate(" + p.x.toFixed(1) + " " + (p.y - 46 * k).toFixed(1) + ") scale(" + s.toFixed(2) + ")");
            p.el.setAttribute("opacity", (1 - k).toFixed(2));
        }
        for (let i = rings.length - 1; i >= 0; i--) {
            const r = rings[i];
            r.t += dt;
            if (r.t >= 0.35) { r.el.remove(); rings.splice(i, 1); continue; }
            r.el.setAttribute("r", (8 + r.t * 480).toFixed(1));
            r.el.setAttribute("opacity", (1 - r.t / 0.35).toFixed(2));
        }
    }

    /* ---------------- rules ---------------- */
    function spawnItem() {
        const st = state;
        const lvl = st.level;
        const isBomb = !cheats.noBomb && st.t > lvl.bombDelay && rand() < lvl.bombChance;
        const spec = tossSpec(lvl.speed);
        const pool = (lvl.pool && lvl.pool.length) ? lvl.pool : ["apple", "orange", "melon"];
        const kind = isBomb ? "bomb" : pool[(rand() * pool.length) | 0];
        const f = FRUIT_BY_KIND[kind] || FRUITS[0];
        st.items.push({
            id: st.nextId++,
            x: 70 + rand() * (W - 140), y: spec.y,
            vx: isBomb ? spec.vx * 0.5 : spec.vx,
            vy: isBomb ? spec.vy * 0.92 : spec.vy,
            kind: kind,
            r: isBomb ? 17 : f.r, pts: isBomb ? 0 : f.pts,
            angle: rand() * 360, spin: (rand() - 0.5) * 240,
        });
    }
    function sliceItem(it, dx, dy) {
        const st = state;
        const i = st.items.indexOf(it);
        if (i < 0) return;
        st.items.splice(i, 1);
        if (it.kind === "bomb") { bombHit(it); return; }
        st.combo = st.comboT <= COMBO_WINDOW ? st.combo + 1 : 1;
        st.comboT = 0;
        const pts = it.pts * (cheats.double ? 2 : 1) + (st.combo - 1) * COMBO_BONUS;
        st.score += pts;
        fxSlice(it, dx, dy, pts, st.combo);
        if (st.score >= st.target && !st.cleared) {
            clearLevel();
            return;
        }
        render();
    }
    function bombHit(it) {
        const st = state;
        st.combo = 0; st.comboT = 9;
        const shield = cheats.lives;
        if (!shield) st.lives--;
        fxBoom(it.x, it.y);
        if (!shield) pop(it.x, it.y, "−1", "#f87171", 15);
        if (!shield && st.lives <= 0) finish("Out of lives");
        else render();
    }
    function onMiss(it) {
        const st = state;
        if (it.kind === "bomb") return;
        const shield = cheats.lives;
        if (!shield) st.lives--;
        pop(clamp(it.x, 30, W - 30), H - 26, shield ? "∞" : "−1", "#f87171", 13);
        if (!shield && st.lives <= 0) finish("Out of lives");
        else render();
    }
    function performSlice(x1, y1, x2, y2) {
        const st = state;
        if (!st || st.phase !== "playing") return;
        const wide = cheats.wide ? 2.2 : 1;
        for (let i = st.items.length - 1; i >= 0; i--) {
            const it = st.items[i];
            if (segHitsCircle(x1, y1, x2, y2, it.x, it.y, it.r * wide)) {
                sliceItem(it, x2 - x1, y2 - y1);
                if (st.phase !== "playing") return;
            }
        }
    }
    function finish(reason) {
        const st = state;
        if (!st || (st.phase !== "playing" && st.phase !== "paused")) return;
        st.phase = "over"; st.reason = reason; st.cleared = false;
        swiping = false; keys.slice = false;
        if (!cheatedRun) setBestScore(st.score);
        render();
    }
    function clearLevel() {
        const st = state;
        if (!st || st.phase !== "playing") return;
        st.phase = "cleared";
        st.cleared = true;
        st.reason = "Target reached";
        swiping = false; keys.slice = false;
        if (!cheatedRun) {
            setBestScore(st.score);
            const next = st.levelNum + 1;
            if (next > (progress.highestUnlocked || 1)) progress.highestUnlocked = next;
            progress.lastLevel = next;
            saveProgress(progress);
        } else {
            /* still advance local navigation but don't persist cheated unlock */
            progress.lastLevel = Math.max(progress.lastLevel || 1, st.levelNum + 1);
        }
        render();
    }
    function clearField() {
        itemEls.forEach((rec) => rec.el.remove());
        itemEls.clear();
        halves.forEach((h) => h.el.remove()); halves.length = 0;
        juice.forEach((j) => j.el.remove()); juice.length = 0;
        pops.forEach((p) => p.el.remove()); pops.length = 0;
        rings.forEach((r) => r.el.remove()); rings.length = 0;
        trail.length = 0; trailEl.setAttribute("points", "");
        swiping = false;
    }
    function startGame(levelNum) {
        const lvlNum = clamp(parseInt(levelNum, 10) || currentLevelNum || 1, 1, 999999);
        currentLevelNum = lvlNum;
        clearField();
        state = freshState("playing", lvlNum);
        /* Seeded RNG per level: deterministic spawn sequence for same level setup. */
        runRng = makeRng(levelSeed(lvlNum));
        cheatedRun = anyCheat();
        pauseAt = 0; pausedBy = null;
        helpOpen = false; cheatsOpen = false;
        if (!cheatedRun) {
            progress.lastLevel = lvlNum;
            saveProgress(progress);
        }
        render();
    }
    function retryLevel() { startGame(currentLevelNum); }
    function nextLevel() { startGame(currentLevelNum + 1); }
    function goToLevelSelect() {
        /* Simple level select: cycle back to highest unlocked on start overlay. */
        currentLevelNum = clamp(progress.highestUnlocked || 1, 1, 999999);
        clearField();
        state = freshState("ready", currentLevelNum);
        helpOpen = false; cheatsOpen = false;
        render();
    }

    function update(dt) {
        const st = state;
        st.t += dt;
        st.comboT += dt;
        if (st.comboT > COMBO_WINDOW) st.combo = 0;
        st.spawnT -= dt;
        if (st.spawnT <= 0) {
            const lvl = st.level;
            const nMin = Math.max(1, lvl.burstMin || 1);
            const nMax = Math.max(nMin, lvl.burstMax || nMin);
            const n = nMin + ((rand() * (nMax - nMin + 1)) | 0);
            for (let i = 0; i < n; i++) spawnItem();
            st.spawnT = Math.max(0.35, lvl.interval + rand() * (lvl.jitter || 0));
        }
        if (cheats.auto) {
            for (let i = st.items.length - 1; i >= 0; i--) {
                const it = st.items[i];
                if (it.kind !== "bomb" && it.vy > -30 && it.vy < 90 && it.y < H - 30) sliceItem(it, 1, 0);
                if (st.phase !== "playing") return;
            }
        }
        for (let i = st.items.length - 1; i >= 0; i--) {
            const it = st.items[i];
            it.vy += G * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.angle += it.spin * dt;
            if (it.x < it.r && it.vx < 0) it.vx *= -0.92;
            if (it.x > W - it.r && it.vx > 0) it.vx *= -0.92;
            if (it.y > H + 60 && it.vy > 0) {
                st.items.splice(i, 1);
                onMiss(it);
                if (st.phase !== "playing") return;
            }
        }
    }
    function submitSeg(x1, y1, x2, y2) {
        performSlice(clamp(x1, -60, W + 60), clamp(y1, -60, H + 60), clamp(x2, -60, W + 60), clamp(y2, -60, H + 60));
    }

    /* ---------------- pointer input (mouse + touch, no virtual buttons) ---------------- */
    function toSvg(e) {
        const r = boardEl.getBoundingClientRect();
        const scale = Math.min(r.width / W, r.height / H); /* preserveAspectRatio="xMidYMid meet" */
        if (!scale || !Number.isFinite(scale)) return { x: W / 2, y: H / 2 };
        const ox = r.left + (r.width - W * scale) / 2;
        const oy = r.top + (r.height - H * scale) / 2;
        return { x: (e.clientX - ox) / scale, y: (e.clientY - oy) / scale };
    }
    function onDown(e) {
        if (!state) return;
        if (state.phase === "paused" && !cheatsOpen && !helpOpen) resume();
        if (state.phase !== "playing") return;
        e.preventDefault();
        try { boardEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        cursor.visible = false; hide(cursorEl);
        swiping = true; trail.length = 0;
        const p = toSvg(e);
        trail.push({ x: p.x, y: p.y, t: 0 });
    }
    function onMove(e) {
        if (!swiping || !state || state.phase !== "playing") return;
        e.preventDefault();
        const p = toSvg(e);
        const last = trail[trail.length - 1];
        if (!last) { trail.push({ x: p.x, y: p.y, t: 0 }); return; }
        submitSeg(last.x, last.y, p.x, p.y);
        trail.push({ x: p.x, y: p.y, t: 0 });
        if (trail.length > TRAIL_MAX) trail.shift();
    }
    function onUp() { swiping = false; }
    function onCtx(e) { e.preventDefault(); }

    /* ---------------- pause / cheats / help ---------------- */
    function shiftAnchors() {
        if (!pauseAt) return;
        lastT = performance.now(); /* no dt spike on resume */
        pauseAt = 0;
    }
    function pauseFor(reason) {
        if (!state || state.phase !== "playing") return;
        state.phase = "paused";
        pausedBy = reason;
        swiping = false; keys.slice = false;
        pauseAt = performance.now();
    }
    function resumeFrom(reason) {
        if (!state || state.phase !== "paused") return;
        if (reason && pausedBy && pausedBy !== reason) return;
        state.phase = "playing";
        pausedBy = null;
        shiftAnchors();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) {
            if (cheatsOpen) { cheatsOpen = false; resumeFrom("cheat"); }
            pauseFor("help");
        } else {
            resumeFrom("help");
        }
        render();
    }
    function togglePause() {
        if (cheatsOpen) { setCheats(false); return; }
        if (helpOpen) { toggleHelp(false); return; }
        if (!state) return;
        if (state.phase === "playing") pauseFor("manual");
        else if (state.phase === "paused") resumeFrom(null);
        render();
    }
    function resume() {
        if (!state || state.phase !== "paused") return;
        resumeFrom(null);
        render();
    }
    function setCheats(open) {
        cheatsOpen = open;
        if (open) {
            if (helpOpen) { helpOpen = false; resumeFrom("help"); }
            pauseFor("cheat");
        } else {
            resumeFrom("cheat");
        }
        render();
    }
    function onVis() {
        if (document.hidden && state && state.phase === "playing") {
            pauseFor("manual");
            render();
        }
    }

    /* ---------------- keyboard input (desktop) ---------------- */
    const MOVE_KEYS = {
        ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
        w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
    };
    function onKeyDown(e) {
        if (e.target && e.target.closest && e.target.closest("input,textarea,select")) return;
        const k = e.key;
        const move0 = MOVE_KEYS[k];
        if (e.repeat && !move0 && k !== " ") return;
        /* priority: help -> cheats -> pause -> game actions */
        if (k === "h" || k === "H") { toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (k === "Escape" || k === "Enter" || k === " ") { toggleHelp(false); e.preventDefault(); }
            else if (move0) e.preventDefault();
            return;
        }
        if (k === "c" || k === "C") { setCheats(!cheatsOpen); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (k === "Escape" || k === "Enter") { setCheats(false); e.preventDefault(); }
            return;
        }
        if (k === "p" || k === "P" || k === "Escape") {
            if (state) { togglePause(); e.preventDefault(); }
            return;
        }
        if (k === "r" || k === "R") {
            if (state) { startGame(currentLevelNum); e.preventDefault(); }
            return;
        }
        if (state && state.phase === "paused") return;
        if (move0) {
            keys[move0] = true; cursor.visible = true; show(cursorEl);
            e.preventDefault();
            return;
        }
        if (k === " ") {
            e.preventDefault();
            if (!state) return;
            if (state.phase === "ready" || state.phase === "over") { startGame(currentLevelNum); return; }
            if (state.phase === "cleared") { nextLevel(); return; }
            if (state.phase !== "playing") return;
            cursor.visible = true; show(cursorEl);
            if (!keys.slice) {
                submitSeg(cursor.x - 44, cursor.y, cursor.x + 44, cursor.y);
                trail.push({ x: cursor.x - 44, y: cursor.y, t: 0 });
                trail.push({ x: cursor.x + 44, y: cursor.y, t: 0 });
            }
            keys.slice = true;
            return;
        }
        if (k === "Enter" && state) {
            if (state.phase === "ready" || state.phase === "over") { startGame(currentLevelNum); e.preventDefault(); return; }
            if (state.phase === "cleared") { nextLevel(); e.preventDefault(); return; }
        }
    }
    function onKeyUp(e) {
        const move = MOVE_KEYS[e.key];
        if (move) keys[move] = false;
        if (e.key === " ") keys.slice = false;
    }
    function onBlur() {
        keys.up = keys.down = keys.left = keys.right = keys.slice = false;
        swiping = false;
    }
    function moveCursor(dt) {
        if (!cursor.visible || !state || state.phase !== "playing") return;
        let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        if (dx || dy) {
            const l = Math.hypot(dx, dy);
            dx /= l; dy /= l;
            const px = cursor.x, py = cursor.y;
            cursor.x = clamp(cursor.x + dx * 430 * dt, 10, W - 10);
            cursor.y = clamp(cursor.y + dy * 430 * dt, 10, H - 10);
            if (keys.slice && (cursor.x !== px || cursor.y !== py)) {
                submitSeg(px, py, cursor.x, cursor.y);
                trail.push({ x: cursor.x, y: cursor.y, t: 0 });
                if (trail.length > TRAIL_MAX) trail.shift();
            }
        }
        cursorEl.setAttribute("transform", "translate(" + cursor.x.toFixed(1) + " " + cursor.y.toFixed(1) + ")");
    }

    /* ---------------- click routing (template pattern) ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-cheat-close]")) { setCheats(false); return; }
        if (t.closest("[data-cheats]")) { setCheats(!cheatsOpen); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-restart]")) { startGame(currentLevelNum); return; }
        const row = t.closest("[data-cheat]");
        if (row) {
            const k = row.getAttribute("data-cheat");
            if (k in cheats) {
                cheats[k] = !cheats[k];
                if (anyCheat() && state && state.phase !== "over" && state.phase !== "cleared") cheatedRun = true;
                render();
            }
            return;
        }
        if (t.closest('[data-cheatact="add"]')) {
            if (state && (state.phase === "playing" || state.phase === "paused")) {
                state.score += 50;
                cheatedRun = true;
                if (state.score >= state.target) { clearLevel(); return; }
                render();
            }
            return;
        }
        const act = t.closest("[data-ui-action]");
        if (!act) return;
        switch (act.getAttribute("data-ui-action")) {
            case "start": startGame(currentLevelNum); break;
            case "retry": retryLevel(); break;
            case "next": nextLevel(); break;
            case "restart": startGame(currentLevelNum); break;
            case "level-select": goToLevelSelect(); break;
            case "resume": resume(); break;
            case "help-close": toggleHelp(false); break;
            case "cheat-close": setCheats(false); break;
        }
    }

    /* ---------------- render ---------------- */
    function setScore(el, v) {
        if (el.textContent !== String(v)) { el.textContent = String(v); bump(el); }
    }
    function setHearts(el, lives) {
        if (el.dataset.v === String(lives)) return;
        el.dataset.v = String(lives);
        let html = "";
        for (let i = 0; i < LIVES; i++) html += heartSvg(i < lives);
        el.innerHTML = html;
        bump(el);
    }
    function statusText() {
        if (!state) return "Ready";
        if (state.phase === "ready") return "Ready";
        if (state.phase === "paused") return "Paused";
        if (state.phase === "over") return "Failed";
        if (state.phase === "cleared") return "Cleared";
        return "Playing";
    }
    function levelLabel(lvlNum) {
        return lvlNum > 100 ? "Endless " + lvlNum : "Level " + lvlNum;
    }
    function resultSub() {
        const st = state;
        const base = st.reason + " · Score " + st.score + " / " + st.target + " · Best " + bestScore();
        return base + (cheatedRun ? " · cheats (no unlock)" : "");
    }
    function clearedSubText() {
        const st = state;
        const next = st.levelNum + 1;
        const nextLabel = next > 100 ? "Endless " + next : "Level " + next;
        return "Score " + st.score + " / " + st.target + " · " + nextLabel + " unlocked" + (cheatedRun ? " · cheats (no save)" : "");
    }
    function syncUI() {
        if (restartBtn) restartBtn.hidden = false;
        if (cheatBtn) cheatBtn.classList.toggle("on", anyCheat());
        for (const k in cheatRows) {
            cheatRows[k].setAttribute("aria-pressed", String(cheats[k]));
            const em = cheatRows[k].querySelector("em");
            if (em) em.textContent = cheats[k] ? "ON" : "OFF";
        }
        if (!state) {
            statusWrap.dataset.state = "ready";
            statusEl.textContent = "Ready";
            show(ovStart); hide(ovOver); hide(ovPause); hide(ovCheats); hide(ovHelp); hide(ovCleared);
            return;
        }
        const st = state;
        const lvl = st.level || getLevel(st.levelNum || 1);
        if (levelEl) levelEl.textContent = String(st.levelNum);
        subEl.textContent = "Target: " + st.target + (st.levelNum > 100 ? " · Endless" : "");
        statusWrap.dataset.state = (st.phase === "cleared" ? "playing" : st.phase);
        statusEl.textContent = statusText();
        setScore(scoreEl, st.score);
        setHearts(livesEl, st.lives);
        bestEl.textContent = String(bestScore());
        if (startSub) {
            const nm = lvl.name ? ('"' + lvl.name + '"') : levelLabel(st.levelNum);
            startSub.textContent = levelLabel(st.levelNum) + ": " + nm + " · Target " + st.target + ". Slice fruit, dodge bombs.";
        }
        ovStart.hidden = st.phase !== "ready" || cheatsOpen || helpOpen;
        ovOver.hidden = st.phase !== "over" || cheatsOpen || helpOpen;
        ovCleared.hidden = st.phase !== "cleared" || cheatsOpen || helpOpen;
        ovPause.hidden = st.phase !== "paused" || cheatsOpen || helpOpen;
        ovCheats.hidden = !cheatsOpen || helpOpen;
        ovHelp.hidden = !helpOpen;
        if (st.phase === "over" && ovSub) ovSub.textContent = resultSub();
        if (st.phase === "cleared" && clearSub) clearSub.textContent = clearedSubText();
        const paused = st.phase === "paused";
        const plabel = pauseBtn && pauseBtn.querySelector(".gui-btn-label");
        if (plabel) plabel.textContent = paused ? "Resume" : "Pause";
        if (pauseBtn) {
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        }
    }
    function render() { syncUI(); }
    function renderLite() {
        if (!state) return;
        const st = state;
        statusEl.textContent = statusText();
        const on = st.phase === "playing" && st.combo >= 2 && st.comboT <= COMBO_WINDOW;
        comboChip.hidden = !on;
        if (on && comboEl.textContent !== String(st.combo)) { comboEl.textContent = String(st.combo); bump(comboChip); }
    }

    /* ---------------- drawing ---------------- */
    function drawItems() {
        if (!state) return;
        const seen = new Set();
        for (const it of state.items) {
            seen.add(it.id);
            let rec = itemEls.get(it.id);
            if (!rec) {
                const el = it.kind === "bomb" ? bombEl() : fruitEl(it.kind);
                itemsG.appendChild(el);
                rec = { el, kind: it.kind };
                itemEls.set(it.id, rec);
            }
            rec.el.setAttribute("transform", "translate(" + it.x.toFixed(1) + " " + it.y.toFixed(1) + ") rotate(" + it.angle.toFixed(1) + ")");
        }
        itemEls.forEach((rec, id) => {
            if (!seen.has(id)) { rec.el.remove(); itemEls.delete(id); }
        });
    }
    function drawTrail(dt) {
        for (let i = trail.length - 1; i >= 0; i--) {
            trail[i].t += dt;
            if (trail[i].t > TRAIL_MS) trail.splice(i, 1);
        }
        let pts = "";
        for (const p of trail) pts += p.x.toFixed(1) + "," + p.y.toFixed(1) + " ";
        trailEl.setAttribute("points", pts.trim());
    }

    /* ---------------- main loop ---------------- */
    function tick(t) {
        raf = requestAnimationFrame(tick);
        if (!lastT) lastT = t;
        let dt = (t - lastT) / 1000;
        lastT = t;
        dt = clamp(dt, 0, 0.05);
        if (state && state.phase === "playing") update(cheats.slow ? dt * 0.55 : dt);
        moveCursor(dt);
        updateEffects(dt);
        drawItems();
        drawTrail(dt);
        renderLite();
    }

    /* ---------------- wiring ---------------- */
    root.addEventListener("click", handleClick);
    boardEl.addEventListener("pointerdown", onDown);
    boardEl.addEventListener("pointermove", onMove);
    boardEl.addEventListener("pointerup", onUp);
    boardEl.addEventListener("pointercancel", onUp);
    boardEl.addEventListener("pointerleave", onUp);
    boardEl.addEventListener("contextmenu", onCtx);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVis);

    state = freshState("ready", currentLevelNum);
    render();
    raf = requestAnimationFrame(tick);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"fruit-slice"));
            cancelAnimationFrame(raf);
            raf = 0;
            root.removeEventListener("click", handleClick);
            boardEl.removeEventListener("pointerdown", onDown);
            boardEl.removeEventListener("pointermove", onMove);
            boardEl.removeEventListener("pointerup", onUp);
            boardEl.removeEventListener("pointercancel", onUp);
            boardEl.removeEventListener("pointerleave", onUp);
            boardEl.removeEventListener("contextmenu", onCtx);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", onBlur);
            document.removeEventListener("visibilitychange", onVis);
        },
    };
}
