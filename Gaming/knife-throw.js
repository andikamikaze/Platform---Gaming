/* ==== GAME: knife-throw.js ==== */
/*
  Knife Throw - action game.
  Template: export META + mount(root, context).
  Regenerate manifest: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- knife-throw (.kt-) ---- */
.kt.game-fill{gap:10px}
.kt.game-fill>.kt-board[data-board]{position:relative;flex:1 1 auto;min-height:320px;width:min(100%,560px);margin:0 auto;padding:56px 0 0;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:radial-gradient(ellipse at 50% 38%,#2a2118 0%,#17120d 70%,#110e0a 100%)}
.kt.game-fill>.kt-board[data-board] .gui-board-top{z-index:3}
.kt.game-fill>.kt-board[data-board] .gui-ov{z-index:4}
.kt.game-fill>.kt-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.kt-svg{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer}
.kt-log{fill:#8b5e34;stroke:#6d4623;stroke-width:3}
.kt-ring{fill:none;stroke:#a97444;stroke-width:2;opacity:.55}
.kt-core{fill:#6b4524;stroke:#5a381c;stroke-width:2}
.kt-dotc{fill:#c89b5a;opacity:.8}
.kt-launch{fill:rgba(255,255,255,.25)}
.kt-blade{fill:#d7dde5;stroke:#8f9aa8;stroke-width:1}
.kt-grip{fill:#5b3a21;stroke:#3f2715;stroke-width:1}
.kt-grip.g1{fill:#4a5568;stroke:#2d3748}
.kt-grip.gp{fill:#6b7280;stroke:#4b5563}
.kt-guard{fill:#b8894b;stroke:#8b6532;stroke-width:.8}
.kt-banner{font:700 18px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;fill:#f3e7d3;letter-spacing:.08em;paint-order:stroke;stroke:rgba(0,0,0,.35);stroke-width:3px}
.kt-dots{display:inline-flex;gap:3px;align-items:center;margin:0 2px}
.kt-dots i{display:block;width:8px;height:8px;border-radius:50%;background:var(--gui-line)}
.kt-dots i.on{background:var(--gui-amber);box-shadow:0 0 0 2px color-mix(in srgb,var(--gui-amber) 20%,transparent)}
.kt-bar{display:inline-block;width:52px;height:5px;border-radius:3px;background:var(--gui-line);overflow:hidden;vertical-align:middle;margin:0 2px}
.kt-bar>i{display:block;height:100%;width:0;background:var(--gui-accent);transition:width .15s ease}
.kt-status .game-status-dot{background:var(--gui-amber)}
.kt-status.is-you .game-status-dot{background:var(--gui-green)}
@media (max-width:640px){
  .kt.game-fill>.kt-board[data-board]{flex:0 0 auto;width:100%;aspect-ratio:420/500;min-height:320px;padding-top:64px}
  .kt.game-fill>.kt-board[data-board]:has(.gui-ov:not([hidden])){aspect-ratio:auto;min-height:min(70dvh,620px)}
}
`;


export const META = {
    id: "knife-throw", // harus sama dengan nama file (tanpa .js)
    name: "Knife Throw",
    category: "action",
    catLabel: "Action",
    desc: "Land every knife on the spinning log. Never clip a blade.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><circle cx="24" cy="19" r="14"/><circle cx="24" cy="19" r="5"/><path d="M24 44V31"/><path d="M20 35h8"/></svg>',
    bg: ["#f3e7d3", "#d9a05b"],
    bestKey: "knifeThrowBest_v2",
};

/* ---------- pure helpers ---------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const norm = (a) => ((a % 360) + 360) % 360;
function angleDist(a, b) {
    let d = Math.abs(norm(a - b));
    if (d > 180) d = 360 - d;
    return d;
}
function canStick(a, angles, minGap) {
    for (const s of angles) if (angleDist(a, s) < minGap) return false;
    return true;
}
function largestGap(angles) {
    if (!angles.length) return null;
    const arr = angles.map(norm).sort((x, y) => x - y);
    let best = { center: 0, size: 0 };
    for (let i = 0; i < arr.length; i++) {
        const a = arr[i];
        const b = i + 1 < arr.length ? arr[i + 1] : arr[0] + 360;
        const size = arr.length === 1 ? 360 : b - a;
        if (size > best.size) best = { center: norm(a + size / 2), size };
    }
    return best;
}

/* 100 handcrafted predefined levels + endless generator from 101+.
   Shape: { id, need(knife count/target), pre(obstacles), speed, dir(pattern), target }
   Constraint: (pre + need) * MIN_GAP < 360 so every level is fair/solvable. */
const MIN_GAP = 17;
const LIVES = 3;
const MAX_LEVEL = 100;
const BEST_KEY = "knifeThrowBest_v2";
const PROGRESS_KEY = "knifeThrowProgress_v2";
const LEGACY_KEYS = ["knifeThrowBest", "knifeThrowProgress"];

const LEVEL_DATA = [
    // 1-10 Tutorial: gentle speed, few obstacles
    { need: 3, pre: 0, speed: 52, dir: 1 },
    { need: 4, pre: 0, speed: 58, dir: -1 },
    { need: 4, pre: 1, speed: 62, dir: 1 },
    { need: 5, pre: 0, speed: 68, dir: -1 },
    { need: 5, pre: 1, speed: 72, dir: 1 },
    { need: 5, pre: 1, speed: 78, dir: -1 },
    { need: 6, pre: 1, speed: 82, dir: 1 },
    { need: 6, pre: 2, speed: 86, dir: -1 },
    { need: 6, pre: 2, speed: 90, dir: 1 },
    { need: 6, pre: 2, speed: 94, dir: -1 },
    // 11-20 Easy: learn timing with light obstacles
    { need: 6, pre: 2, speed: 96, dir: 1 },
    { need: 6, pre: 3, speed: 100, dir: -1 },
    { need: 7, pre: 2, speed: 104, dir: 1 },
    { need: 7, pre: 2, speed: 108, dir: -1 },
    { need: 7, pre: 3, speed: 112, dir: 1 },
    { need: 7, pre: 3, speed: 116, dir: -1 },
    { need: 7, pre: 3, speed: 120, dir: 1 },
    { need: 8, pre: 2, speed: 124, dir: -1 },
    { need: 8, pre: 3, speed: 128, dir: 1 },
    { need: 8, pre: 3, speed: 132, dir: -1 },
    // 21-30 Steady climb
    { need: 7, pre: 4, speed: 118, dir: 1 },
    { need: 8, pre: 3, speed: 134, dir: -1 },
    { need: 8, pre: 4, speed: 138, dir: 1 },
    { need: 8, pre: 4, speed: 142, dir: -1 },
    { need: 9, pre: 3, speed: 144, dir: 1 },
    { need: 9, pre: 4, speed: 148, dir: -1 },
    { need: 9, pre: 4, speed: 152, dir: 1 },
    { need: 9, pre: 4, speed: 156, dir: -1 },
    { need: 9, pre: 5, speed: 150, dir: 1 },
    { need: 10, pre: 4, speed: 158, dir: -1 },
    // 31-40 Mid game: tighter windows
    { need: 8, pre: 5, speed: 146, dir: 1 },
    { need: 9, pre: 5, speed: 154, dir: -1 },
    { need: 9, pre: 5, speed: 160, dir: 1 },
    { need: 10, pre: 4, speed: 162, dir: -1 },
    { need: 10, pre: 5, speed: 166, dir: 1 },
    { need: 10, pre: 5, speed: 170, dir: -1 },
    { need: 10, pre: 5, speed: 174, dir: 1 },
    { need: 10, pre: 6, speed: 168, dir: -1 },
    { need: 11, pre: 4, speed: 176, dir: 1 },
    { need: 11, pre: 5, speed: 178, dir: -1 },
    // 41-50 Hard: speed pressure
    { need: 9, pre: 6, speed: 172, dir: 1 },
    { need: 10, pre: 6, speed: 180, dir: -1 },
    { need: 10, pre: 6, speed: 184, dir: 1 },
    { need: 11, pre: 5, speed: 186, dir: -1 },
    { need: 11, pre: 6, speed: 188, dir: 1 },
    { need: 11, pre: 6, speed: 192, dir: -1 },
    { need: 11, pre: 6, speed: 196, dir: 1 },
    { need: 12, pre: 5, speed: 190, dir: -1 },
    { need: 12, pre: 6, speed: 194, dir: 1 },
    { need: 12, pre: 6, speed: 198, dir: -1 },
    // 51-60 Very hard: dense boards
    { need: 10, pre: 7, speed: 188, dir: 1 },
    { need: 11, pre: 7, speed: 196, dir: -1 },
    { need: 11, pre: 7, speed: 200, dir: 1 },
    { need: 12, pre: 6, speed: 202, dir: -1 },
    { need: 12, pre: 7, speed: 204, dir: 1 },
    { need: 12, pre: 7, speed: 208, dir: -1 },
    { need: 12, pre: 7, speed: 212, dir: 1 },
    { need: 12, pre: 7, speed: 216, dir: -1 },
    { need: 13, pre: 6, speed: 206, dir: 1 },
    { need: 13, pre: 6, speed: 214, dir: -1 },
    // 61-70 Expert: fast and crowded
    { need: 11, pre: 8, speed: 200, dir: 1 },
    { need: 12, pre: 7, speed: 218, dir: -1 },
    { need: 12, pre: 8, speed: 220, dir: 1 },
    { need: 12, pre: 8, speed: 224, dir: -1 },
    { need: 13, pre: 7, speed: 222, dir: 1 },
    { need: 13, pre: 7, speed: 226, dir: -1 },
    { need: 13, pre: 7, speed: 230, dir: 1 },
    { need: 13, pre: 7, speed: 234, dir: -1 },
    { need: 13, pre: 8, speed: 228, dir: 1 },
    { need: 13, pre: 8, speed: 232, dir: -1 },
    // 71-80 Elite: near-capacity boards
    { need: 12, pre: 8, speed: 226, dir: 1 },
    { need: 12, pre: 8, speed: 232, dir: -1 },
    { need: 13, pre: 7, speed: 236, dir: 1 },
    { need: 13, pre: 8, speed: 238, dir: -1 },
    { need: 13, pre: 8, speed: 240, dir: 1 },
    { need: 13, pre: 8, speed: 242, dir: -1 },
    { need: 14, pre: 7, speed: 236, dir: 1 },
    { need: 14, pre: 7, speed: 240, dir: -1 },
    { need: 14, pre: 7, speed: 244, dir: 1 },
    { need: 14, pre: 7, speed: 248, dir: -1 },
    // 81-90 Master: relentless pace
    { need: 12, pre: 9, speed: 234, dir: 1 },
    { need: 13, pre: 8, speed: 244, dir: -1 },
    { need: 13, pre: 8, speed: 248, dir: 1 },
    { need: 14, pre: 7, speed: 250, dir: -1 },
    { need: 14, pre: 7, speed: 252, dir: 1 },
    { need: 14, pre: 7, speed: 254, dir: -1 },
    { need: 14, pre: 7, speed: 256, dir: 1 },
    { need: 14, pre: 7, speed: 258, dir: -1 },
    { need: 15, pre: 6, speed: 252, dir: 1 },
    { need: 15, pre: 6, speed: 256, dir: -1 },
    // 91-100 Legend: milestone gauntlet
    { need: 13, pre: 8, speed: 250, dir: 1 },
    { need: 13, pre: 8, speed: 254, dir: -1 },
    { need: 14, pre: 7, speed: 258, dir: 1 },
    { need: 14, pre: 7, speed: 260, dir: -1 },
    { need: 14, pre: 7, speed: 262, dir: 1 },
    { need: 15, pre: 6, speed: 260, dir: -1 },
    { need: 15, pre: 6, speed: 264, dir: 1 },
    { need: 15, pre: 6, speed: 268, dir: -1 },
    { need: 15, pre: 6, speed: 272, dir: 1 },
    { need: 15, pre: 6, speed: 276, dir: -1 },
];

const LEVELS = LEVEL_DATA.map((d, i) => ({
    id: i + 1,
    need: d.need,
    pre: d.pre,
    speed: d.speed,
    dir: d.dir,
    target: d.need,
}));

function levelSeed(n) {
    // Deterministic 32-bit hash for endless 101+.
    let x = (n | 0) ^ 0x6d2b79f5;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) || 1;
}
function seededRng(seed) {
    let s = seed >>> 0 || 1;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function generateEndlessLevel(n) {
    // Deterministic/seeded generator for 101+. Same n => same level.
    const tier = n - MAX_LEVEL; // 1..
    const rng = seededRng(levelSeed(n));
    const pick = (arr) => arr[Math.floor(rng() * arr.length)];
    const speed = Math.min(320, 248 + tier * 1.8 + Math.floor(rng() * 18));
    const pre = clamp(5 + Math.floor(tier / 12) + Math.floor(rng() * 3), 5, 8);
    const need = clamp(11 + Math.floor(tier / 18) + Math.floor(rng() * 4), 11, 15);
    // Ensure fair fit: (pre + need) * MIN_GAP < 360 => pre+need <= 21
    let safePre = pre;
    let safeNeed = need;
    while ((safePre + safeNeed) * MIN_GAP >= 360) {
        if (safeNeed > 11) safeNeed--; else safePre--;
    }
    const dir = pick([1, -1]);
    return { id: n, need: safeNeed, pre: safePre, speed: Math.round(speed), dir, target: safeNeed, endless: true };
}

function getLevelDef(n) {
    if (n <= MAX_LEVEL) return LEVELS[n - 1];
    return generateEndlessLevel(n);
}

function preplacedAngles(level) {
    const def = getLevelDef(level);
    const n = def.pre;
    const offset = (level * 53 + (def.endless ? (levelSeed(level) % 360) : 0)) % 360;
    const out = [];
    for (let i = 0; i < n; i++) out.push(norm(offset + (i * 360) / n));
    return out;
}

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"knife-throw"), GAME_CSS);
    const { onExit = () => { } } = context;

    /* ---------------- constants ---------------- */
    const W = 420, H = 500;
    const CX = 210, CY = 180, R = 88;
    const TIP_D = R - 6;         /* ujung pisau menancap sedikit ke dalam lingkaran luar */
    const KNIFE_LEN = 72;
    const FLY_S = 0.14;
    const THROW_Y = 420;
    const LAND_Y = CY + TIP_D;
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs) => {
        const el = document.createElementNS(NS, tag);
        if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
        return el;
    };

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "kt",
      boardClass: "kt-board",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["score", "hp", "lives", "combo"],
      },
      info: [
        { raw: '<span class="gui-chip">LIVES <span class="kt-dots" data-hud="myDots"></span><span data-hud="myInf" hidden>∞</span></span>' },
        { raw: '<span class="gui-chip">SCORE <b data-hud="myScore">0</b></span>' },
        { raw: '<span class="gui-chip">KNIVES <span class="kt-bar"><i data-hud="knivesBar"></i></span><b data-hud="knives">0/5</b></span>' },
        { raw: '<span class="gui-chip">BEST <b data-hud="best">0</b></span>' },
        { raw: '<span class="gui-chip game-status kt-status" data-hud="status"><i class="game-status-dot"></i><span data-hud="statusText">Ready</span></span>' },
      ],
      controls: [
        { label: "Throw", icon: "target", attrs: ' data-act="throw" data-throw' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "kt-svg", "data-el": "board", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Knife Throw board" }, board);
          const disc = mk("g", { "data-el": "disc" }, svg);
          mk("circle", { class: "kt-log", cx: CX, cy: CY, r: R }, disc);
          mk("circle", { class: "kt-ring", cx: CX, cy: CY, r: R - 24 }, disc);
          mk("circle", { class: "kt-core", cx: CX, cy: CY, r: 34 }, disc);
          mk("circle", { class: "kt-dotc", cx: CX, cy: CY, r: 3 }, disc);
          mk("g", { "data-el": "stuck" }, disc);
          mk("circle", { class: "kt-launch", cx: CX, cy: THROW_Y, r: 3 }, svg);
          const ready = mk("g", { "data-el": "ready", transform: `translate(${CX} ${THROW_Y})` }, svg);
          mk("path", { class: "kt-blade", d: "M0 0 L4.2 12 L4.2 26 L-4.2 26 L-4.2 12 Z" }, ready);
          mk("rect", { class: "kt-grip g0", x: -4.2, y: 26, width: 8.4, height: KNIFE_LEN - 26, rx: 3 }, ready);
          mk("rect", { class: "kt-guard", x: -6, y: 26, width: 12, height: 3.5, rx: 1.75 }, ready);
          mk("g", { "data-el": "fly" }, svg);
          mk("g", { "data-el": "fx" }, svg);
          mk("text", { class: "kt-banner", "data-el": "banner", x: CX, y: 336, "text-anchor": "middle" }, svg);
          return { svg };
        },
      },
      overlays: {
        lobby: {
          title: "Knife Throw",
          body: '<p class="sub">Land every knife on the spinning log. Never clip a blade. 100 handcrafted levels, then endless.</p>' +
            '<div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="solo">Play</button></div>',
          note: "Press H for the guide",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        over: {
          title: '<span data-el="ovTitle">Game over</span>',
          body: '<p class="sub" data-el="ovSub"></p>',
          primary: "Play again", primaryAction: "again",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          toggles: [["lives", "Infinite lives"], ["slow", "Slow motion"], ["aim", "Auto-aim"], ["ghost", "Ghost blade"]].map(([value, label]) => ({ key: "cheat", value, label })),
          cardActions: [
            { key: "cheat-act", value: "clear", label: "Clear board" },
            { key: "cheat-act", value: "skip", label: "Skip level" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Controls", items: [
              '<span class="gui-kbd">Click</span> the board or <span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> to throw a knife.',
              'On mobile tap the board or use the <b>Throw</b> button.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">Esc</span> close / pause',
            ] },
            { title: "Mobile", items: [
              "The log keeps spinning while you aim, so time your throw.",
              "Pause freezes the disc and any knife in flight.",
            ] },
            { title: "Rules", items: [
              "A knife sticks only when it lands far enough from every other blade.",
              "A collision costs a life. You have three lives.",
              "Fill the required knife count to clear a level. 100 handcrafted levels with rising speed and obstacles.",
              "Level 100 is the milestone; level 101+ continues as deterministic endless patterns. Best score is saved locally.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* ---------------- refs ---------------- */
    const $ = (sel) => root.querySelector(sel);
    const boardEl = $('[data-el="board"]');
    const discG = $('[data-el="disc"]');
    const stuckG = $('[data-el="stuck"]');
    const readyG = $('[data-el="ready"]');
    const flyG = $('[data-el="fly"]');
    const fxG = $('[data-el="fx"]');
    const banner = $('[data-el="banner"]');
    const hud = {
        level: $('[data-hud="level"]'),
        myDots: $('[data-hud="myDots"]'),
        myInf: $('[data-hud="myInf"]'),
        myScore: $('[data-hud="myScore"]'),
        knives: $('[data-hud="knives"]'),
        knivesBar: $('[data-hud="knivesBar"]'),
        best: $('[data-hud="best"]'),
        status: $('[data-hud="status"]'),
        statusText: $('[data-hud="statusText"]'),
    };
    const cheatBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const restartBtn = $("[data-restart]");
    const throwBtn = $("[data-throw]");
    const ovLobby = $('[data-ov="lobby"]');
    const ovPause = $('[data-ov="pause"]');
    const ovOver = $('[data-ov="over"]');
    const ovCheats = $('[data-ov="cheats"]');
    const ovHelp = $('[data-ov="help"]');
    const resumeBtn = $("[data-resume]");
    const ovTitle = $('[data-el="ovTitle"]');
    const ovSub = $('[data-el="ovSub"]');

    /* UI-kit alias: tombol standar memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });

    /* ---------------- state ---------------- */
    let state = null;            /* canonical, serializable */
    let active = true;
    let raf = 0, lastT = 0;
    let simTime = 0, holdT = 0, nextLevel = -1;
    let flyT = 0, flyEl = null, flyStart = 0, flyCounter = 0;
    let pendingAuto = false;
    let paused = false, cheatOpen = false, helpOpen = true; /* How to play muncul terlebih dahulu saat masuk game */
    let pauseStarted = 0;
    const cheats = { lives: false, slow: false, aim: false, ghost: false };
    let cheatUsed = false;
    let ambRot = 0, baseRot = 0, baseT = 0;
    let stuckSig = "";
    const cosmetics = [];
    function resetLegacyProgress() {
        try {
            for (const k of LEGACY_KEYS) localStorage.removeItem(k);
        } catch (e) { /* ignore */ }
    }
    function loadBest() {
        try {
            const v = Number(localStorage.getItem(BEST_KEY));
            return Number.isFinite(v) && v > 0 ? v : 0;
        } catch (e) { return 0; }
    }
    function saveBest(v) {
        try { localStorage.setItem(BEST_KEY, String(v)); } catch (e) { /* ignore */ }
    }
    function loadProgress() {
        try {
            const raw = localStorage.getItem(PROGRESS_KEY);
            if (!raw) return { maxLevel: 1 };
            const p = JSON.parse(raw);
            const maxLevel = Number(p && p.maxLevel);
            return { maxLevel: Number.isFinite(maxLevel) && maxLevel >= 1 ? Math.floor(maxLevel) : 1 };
        } catch (e) { return { maxLevel: 1 }; }
    }
    function saveProgress(maxLevel) {
        try {
            const prev = loadProgress();
            const next = Math.max(prev.maxLevel || 1, Math.floor(maxLevel || 1));
            localStorage.setItem(PROGRESS_KEY, JSON.stringify({ version: 2, maxLevel: next }));
        } catch (e) { /* ignore */ }
    }

    resetLegacyProgress();
    let best = loadBest();
    let progress = loadProgress();

    function blankState() {
        const d = getLevelDef(1);
        return {
            phase: "lobby", mode: "solo", level: 1, rot: 0,
            dir: d.dir, speed: d.speed,
            stuck: [], need: d.need, stuckCount: 0,
            lives: LIVES, score: 0,
            fly: null, hold: false, banner: "",
            winner: -1, reason: "",
        };
    }
    const inPlay = () => Boolean(state && state.phase === "play");
    const stuckAngles = () => (state ? state.stuck.map((s) => s.a) : []);
    const effSpeed = () => (state ? state.speed * (cheats.slow ? 0.45 : 1) : 0);
    const predictLand = (rot, sp, dir, ahead) => norm(90 - (rot + dir * sp * ahead));
    const safeNow = () => cheats.ghost || canStick(predictLand(state.rot, effSpeed(), state.dir, FLY_S), stuckAngles(), MIN_GAP + 4);
    const isPaused = () => paused;

    /* ---------------- time anchors (pause freeze) ---------------- */
    function beginPauseMark() {
        if (!pauseStarted) pauseStarted = performance.now();
    }
    function shiftAnchors() {
        if (!pauseStarted) return;
        const d = performance.now() - pauseStarted;
        pauseStarted = 0;
        baseT += d;
        if (flyEl) flyStart += d;
        lastT = 0;
    }
    function setPaused(on) {
        if (!inPlay()) return;
        if (on) {
            if (paused) return;
            paused = true;
            beginPauseMark();
        } else {
            if (!paused) return;
            paused = false;
            shiftAnchors();
        }
        render();
    }
    function togglePause() {
        if (helpOpen || cheatOpen || !inPlay()) return;
        setPaused(!paused);
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }
    function toggleCheats(on) {
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        render();
    }
    function resumeGame() {
        if (helpOpen) { toggleHelp(false); return; }
        if (cheatOpen) { toggleCheats(false); return; }
        if (paused) setPaused(false);
    }
    function restartGame() {
        helpOpen = false;
        cheatOpen = false;
        paused = false;
        pauseStarted = 0;
        newMatch();
    }

    /* ---------------- knife graphic ---------------- */
    function knifeG(owner) {
        const cls = owner === 0 ? "g0" : owner === 1 ? "g1" : "gp";
        const g = mk("g");
        g.appendChild(mk("path", { class: "kt-blade", d: "M0 0 L4.2 12 L4.2 26 L-4.2 26 L-4.2 12 Z" }));
        g.appendChild(mk("rect", { class: "kt-grip " + cls, x: -4.2, y: 26, width: 8.4, height: KNIFE_LEN - 26, rx: 3 }));
        g.appendChild(mk("rect", { class: "kt-guard", x: -6, y: 26, width: 12, height: 3.5, rx: 1.75 }));
        return g;
    }
    function stuckKnifeEl(s) {
        const g = knifeG(s.owner);
        const rad = (s.a * Math.PI) / 180;
        const x = CX + Math.cos(rad) * TIP_D;
        const y = CY + Math.sin(rad) * TIP_D;
        g.setAttribute("transform", "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ") rotate(" + (s.a - 90).toFixed(1) + ")");
        return g;
    }
    function createFlyEl(owner) {
        flyG.innerHTML = "";
        flyEl = knifeG(owner);
        flyEl.setAttribute("transform", "translate(" + CX + " " + THROW_Y + ")");
        flyG.appendChild(flyEl);
        flyStart = performance.now();
    }
    function clearFly() { flyG.innerHTML = ""; flyEl = null; }

    /* ---------------- cosmetics ---------------- */
    function spark(x, y, color) {
        const el = mk("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 4, fill: "none", stroke: color, "stroke-width": 3 });
        fxG.appendChild(el);
        cosmetics.push({ kind: "ring", el, t: 0 });
    }
    function spawnClash(owner) {
        const g = knifeG(owner);
        g.setAttribute("transform", "translate(" + CX + " " + LAND_Y + ")");
        fxG.appendChild(g);
        cosmetics.push({ kind: "clash", el: g, y: LAND_Y, vy: 60, rot: 0, t: 0 });
        spark(CX, LAND_Y, "#e07a5f");
    }
    function clearCosmetics() { for (const c of cosmetics) c.el.remove(); cosmetics.length = 0; }
    function updateCosmetics(dt) {
        for (let i = cosmetics.length - 1; i >= 0; i--) {
            const c = cosmetics[i];
            c.t += dt;
            if (c.kind === "ring") {
                const k = c.t / 0.4;
                if (k >= 1) { c.el.remove(); cosmetics.splice(i, 1); continue; }
                c.el.setAttribute("r", (4 + 18 * k).toFixed(1));
                c.el.setAttribute("opacity", (1 - k).toFixed(2));
            } else {
                c.vy += 900 * dt;
                c.y += c.vy * dt;
                c.rot += 260 * dt;
                c.el.setAttribute("transform", "translate(" + CX + " " + c.y.toFixed(1) + ") rotate(" + c.rot.toFixed(1) + ")");
                c.el.setAttribute("opacity", clamp(1 - c.t / 0.9, 0, 1).toFixed(2));
                if (c.t >= 0.9 || c.y > H + 80) { c.el.remove(); cosmetics.splice(i, 1); }
            }
        }
    }

    /* ---------------- render ---------------- */
    function drawDisc(rot) {
        discG.setAttribute("transform", "rotate(" + rot.toFixed(2) + " " + CX + " " + CY + ")");
    }
    function syncStuck() {
        const s = state;
        const sig = s ? s.level + ":" + s.stuck.map((k) => k.a.toFixed(1) + "/" + k.owner).join(",") : "";
        if (sig === stuckSig) return;
        stuckSig = sig;
        stuckG.innerHTML = "";
        if (s) for (const k of s.stuck) stuckG.appendChild(stuckKnifeEl(k));
    }
    function dotsHtml(lives) {
        let h = "";
        for (let i = 0; i < LIVES; i++) h += '<i class="' + (i < lives ? "on" : "") + '"></i>';
        return h;
    }
    function render() {
        const s = state || blankState();
        const lobby = !state || state.phase === "lobby";
        const over = Boolean(state && state.phase === "over");
        const play = inPlay();
        const frozen = isPaused();

        hud.level.textContent = String(s.level);
        hud.myScore.textContent = String(s.score);
        const infOn = cheats.lives;
        hud.myDots.hidden = infOn;
        hud.myInf.hidden = !infOn;
        if (!infOn) hud.myDots.innerHTML = dotsHtml(s.lives);
        hud.knives.textContent = s.stuckCount + "/" + s.need;
        hud.knivesBar.style.width = Math.round(clamp(s.stuckCount / s.need, 0, 1) * 100) + "%";
        hud.best.textContent = String(best);

        let txt = "Ready";
        if (lobby) txt = "Ready";
        else if (over) txt = s.winner === 0 ? "You win" : "Game over";
        else if (frozen) txt = "Paused";
        else if (pendingAuto) txt = "Aiming\u2026";
        else if (s.hold) txt = "Level " + s.level;
        else if (s.fly) txt = "\u2026";
        else txt = "Your turn";
        hud.statusText.textContent = txt;
        hud.status.classList.toggle("is-you", play && !frozen && !s.hold && !s.fly && !pendingAuto);
        hud.status.classList.toggle("is-opp", false);

        cheatBtn.hidden = false;
        cheatBtn.classList.toggle("on", Object.values(cheats).some(Boolean));
        pauseBtn.disabled = false;
        const pauseLabel = pauseBtn.querySelector(".gui-btn-label");
        if (pauseLabel) pauseLabel.textContent = frozen ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", frozen ? "Resume" : "Pause");
        const pauseIcon = pauseBtn.querySelector("svg");
        if (pauseIcon) pauseIcon.outerHTML = iconSVG(frozen ? "play" : "pause", { size: 14 });
        restartBtn.hidden = lobby;
        throwBtn.hidden = !play || frozen || helpOpen || cheatOpen || s.hold || Boolean(s.fly);
        readyG.hidden = !play || frozen || helpOpen || cheatOpen || s.hold || Boolean(s.fly);

        /* overlays saling menekan: help > cheats > pause/result/lobby */
        ovLobby.hidden = !lobby || cheatOpen || helpOpen;
        ovOver.hidden = !over || cheatOpen || helpOpen;
        ovPause.hidden = !(play && frozen) || cheatOpen || helpOpen;
        resumeBtn.hidden = false;
        ovCheats.hidden = !cheatOpen || helpOpen;
        ovHelp.hidden = !helpOpen;
        root.querySelectorAll("[data-cheat]").forEach((b) => {
            const on = Boolean(cheats[b.dataset.cheat]);
            b.setAttribute("aria-pressed", String(on));
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });

        if (over) {
            ovTitle.textContent = s.winner === 0 ? "You win" : "Game over";
            ovSub.textContent = "Level " + s.level + " \u00b7 " + s.score + " knives \u00b7 Best " + best;
        }

        banner.textContent = s.banner || "";
        banner.style.display = s.banner ? "" : "none";
        syncStuck();
    }

    function publish(force) {
        if (force) render();
    }

    /* ---------------- flow ---------------- */
    function applyLevel(n) {
        const cfg = getLevelDef(n);
        state.level = n;
        state.need = cfg.need;
        state.stuckCount = 0;
        state.dir = cfg.dir;
        state.speed = cfg.speed;
        state.rot = 0;
        state.stuck = preplacedAngles(n).map((a) => ({ a, owner: -1 }));
        state.banner = n > MAX_LEVEL ? "ENDLESS " + n : "LEVEL " + n;
        state.hold = true;
        holdT = 1.0;
        nextLevel = -1;
        state.fly = null;
        clearFly();
        clearCosmetics();
        baseRot = 0;
        baseT = performance.now();
        saveProgress(n);
    }
    function newMatch() {
        state = blankState();
        state.phase = "play";
        applyLevel(1);
        simTime = 0;
        pendingAuto = false;
        flyT = 0;
        paused = false;
        pauseStarted = 0;
        cheatOpen = false;
        helpOpen = false;
        cheatUsed = Object.values(cheats).some(Boolean);
        publish(true);
    }
    function passTurn() {
        pendingAuto = false;
    }
    function finish(winner, reason) {
        state.phase = "over";
        state.winner = winner;
        state.reason = reason;
        state.banner = "";
        state.hold = false;
        state.fly = null;
        clearFly();
        pendingAuto = false;
        if (!cheatUsed && state.score > best) {
            best = state.score;
            saveBest(best);
        }
        saveProgress(state.level);
        publish(true);
    }
    function levelClear() {
        if (state.level === MAX_LEVEL) {
            // Milestone: level 100 cleared, continue to endless 101+.
            state.banner = "LEVEL 100 CLEAR! ENDLESS UNLOCKED";
            state.hold = true;
            holdT = 1.4;
            nextLevel = state.level + 1;
            passTurn();
            return;
        }
        state.banner = (state.level > MAX_LEVEL ? "ENDLESS " : "LEVEL ") + state.level + " CLEAR";
        state.hold = true;
        holdT = 1.15;
        nextLevel = state.level + 1;
        passTurn();
    }
    function doThrow() {
        if (!inPlay() || state.fly || state.hold || paused) return;
        state.fly = { owner: 0, seq: ++flyCounter };
        flyT = 0;
        createFlyEl(0);
        publish(true);
    }
    function land() {
        const a = norm(90 - state.rot);
        state.fly = null;
        clearFly();
        const ghost = cheats.ghost;
        if (ghost || canStick(a, stuckAngles(), MIN_GAP)) {
            state.stuck.push({ a, owner: 0 });
            state.stuckCount++;
            state.score++;
            spark(CX, LAND_Y + 18, "#d9a05b");
            if (state.stuckCount >= state.need) levelClear();
            else passTurn();
        } else {
            spawnClash(0);
            if (!cheats.lives) state.lives--;
            if (state.lives <= 0) {
                finish(-1, "Out of lives");
                return;
            }
            passTurn();
        }
        publish(true);
    }

    /* ---------------- actions ---------------- */
    function submitThrow() {
        if (!inPlay() || state.hold || state.fly || paused || cheatOpen || helpOpen) return;
        if (cheats.aim && !safeNow()) { pendingAuto = true; render(); return; }
        doThrow();
    }

    /* ---------------- simulation ---------------- */
    function hostTick(dt) {
        if (!inPlay() || paused || cheatOpen || helpOpen) return;
        simTime += dt;
        state.rot = norm(state.rot + state.dir * effSpeed() * dt);

        if (state.hold) {
            holdT -= dt;
            if (holdT <= 0) {
                if (nextLevel > 0) applyLevel(nextLevel);
                else {
                    state.hold = false;
                    state.banner = "";
                }
                publish(true);
            }
        }
        if (state.fly && flyEl) {
            flyT += dt;
            const k = clamp(flyT / FLY_S, 0, 1);
            const y = THROW_Y + (LAND_Y - THROW_Y) * k;
            flyEl.setAttribute("transform", "translate(" + CX + " " + y.toFixed(1) + ")");
            if (k >= 1) land();
        }
        if (pendingAuto && !state.fly && !state.hold && safeNow()) {
            pendingAuto = false;
            doThrow();
        }
    }
    function tick(t) {
        if (!active) return;
        raf = requestAnimationFrame(tick);
        if (!lastT) lastT = t;
        let dt = (t - lastT) / 1000;
        lastT = t;
        if (!(dt > 0)) dt = 0;
        if (dt > 0.05) dt = 0.05;

        if (inPlay()) { hostTick(dt); drawDisc(state.rot); }
        else { ambRot = norm(ambRot + 26 * dt); drawDisc(ambRot); }
        updateCosmetics(dt);
    }

    state = blankState();
    

    /* ---------------- input ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest('[data-act="cheats-close"]')) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        if (t.closest("[data-throw]")) {
            if (helpOpen || cheatOpen) return;
            if (isPaused()) resumeGame(); else submitThrow();
            return;
        }
        const sw = t.closest("[data-cheat]");
        if (sw) {
            const key = sw.dataset.cheat;
            cheats[key] = !cheats[key];
            if (cheats[key]) cheatUsed = true;
            render();
            return;
        }
        const ca = t.closest("[data-cheat-act]");
        if (ca && inPlay()) {
            cheatUsed = true;
            if (ca.dataset.cheatAct === "clear") { state.stuck = []; publish(true); }
            else if (ca.dataset.cheatAct === "skip") {
                applyLevel(state.level + 1);
                publish(true);
            }
            return;
        }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const act = btn.dataset.act;
        if (act === "solo" || act === "restart" || act === "again") restartGame();
        else if (act === "resume") resumeGame();
    }
    function handlePointer(event) {
        if (event.button > 0) return;
        event.preventDefault();
        if (helpOpen || cheatOpen) return;
        if (!inPlay()) return;
        if (isPaused()) { resumeGame(); return; }
        submitThrow();
    }
    function handleKey(event) {
        if (!active || !root.isConnected) return;
        const c = event.code;
        /* prioritas: help -> cheats -> pause/escape -> aksi game */
        if (c === "KeyH") { toggleHelp(); event.preventDefault(); return; }
        if (c === "KeyC") { toggleCheats(); event.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (c === "KeyP" || inPlay()) togglePause();
            event.preventDefault();
            return;
        }
        if (c === "KeyR") { restartGame(); event.preventDefault(); return; }
        if (c === "Space" || c === "ArrowUp" || c === "Enter") {
            if (event.repeat) return;
            if (event.target && event.target.closest && event.target.closest("button")) return;
            event.preventDefault();
            if (helpOpen) { toggleHelp(false); return; }
            if (cheatOpen) { toggleCheats(false); return; }
            if (isPaused()) { resumeGame(); return; }
            submitThrow();
        }
    }
    function handleVis() {
        if (document.hidden) {
            if (inPlay() && !paused) setPaused(true);
        } else {
            lastT = 0;
        }
    }

    root.addEventListener("click", handleClick);
    boardEl.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    document.addEventListener("visibilitychange", handleVis);

    render();
    raf = requestAnimationFrame(tick);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"knife-throw"));
            active = false;
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
            root.removeEventListener("click", handleClick);
            boardEl.removeEventListener("pointerdown", handlePointer);
            document.removeEventListener("keydown", handleKey);
            document.removeEventListener("visibilitychange", handleVis);
            clearCosmetics();
        },
    };
}
