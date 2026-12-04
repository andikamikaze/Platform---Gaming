/* ==== GAME: food-match-swipe.js ==== */
/*
  Template-compliant game module.
  1. META.id must match the file name (food-match-swipe.js).
  2. All game logic lives in mount(root, context).
  3. Regenerate manifest: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- food-match-swipe (.fms-) ---- */
.fms .gui-info .gui-chip{flex:0 0 auto;white-space:nowrap}
.fms-goal-chip svg{display:block;width:13px;height:13px}
.fms-good{color:#34d399;border-color:#34d39966}
.fms-bad{color:#f87171;border-color:#f8717166}
.fms-best{font:600 10px/1.4 ui-monospace,monospace;color:var(--gui-muted)}
.fms .gui-pad.custom-pad{justify-content:center;gap:8px;flex-wrap:wrap}
.fms-padbtn{width:52px;height:44px;border-radius:12px;border:1px solid #ffffff1f;background:#ffffff08;color:#e2e8f0;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;padding:0}
.fms-padbtn[data-pad="ok"]{border-color:#38bdf8;color:#38bdf8}
/* Board presis square: panel mengikuti papan, overlay pas di papan (tidak ke HUD). */
.game-app.fms > .fms-board{flex:0 0 auto;width:min(100%,62dvh,620px);max-width:100%;margin-inline:auto}
.fms-board{position:relative;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:60px 10px 10px;background:#0b1220;border:1px solid #ffffff12;border-radius:16px;overflow:hidden}
.fms-board .gui-board-top{z-index:3}
.fms-board .gui-ov{z-index:4}
.fms-board:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.fms-svg{width:100%;height:auto;aspect-ratio:1;display:block;touch-action:none;user-select:none;-webkit-user-select:none}
.fms-svg [data-r]{cursor:pointer}
.fms-tile{transition:transform .3s cubic-bezier(.25,.8,.3,1.05);will-change:transform;pointer-events:none}
.fms-tin{transform-origin:0 0}
.fms-pop{animation:fmsPop .3s ease-out forwards}
@keyframes fmsPop{0%{transform:scale(1);opacity:1}55%{transform:scale(1.22);opacity:.9}100%{transform:scale(0);opacity:0}}
.fms-shake{animation:fmsShake .32s}
@keyframes fmsShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}50%{transform:translateX(4px)}75%{transform:translateX(-3px)}}
.fms-hint{animation:fmsPulse 1s ease-in-out infinite}
@keyframes fmsPulse{0%,100%{opacity:.25}50%{opacity:.9}}
@keyframes fmsFade{from{opacity:0}to{opacity:1}}
.fms :where(svg,canvas,img){max-width:100%}
@media (max-width:640px){
  .fms-board{padding:76px 8px 8px}
  .fms-board:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
}
`;


export const META = {
    id: "food-match-swipe",
    name: "Food Match Swipe",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Solo match-3 puzzle: swap adjacent treats, chain cascades and clear 100 handcrafted campaign levels, then endless 101+ generated levels.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="16" height="16" rx="5"/><rect x="27" y="27" width="16" height="16" rx="5"/><circle cx="13" cy="13" r="3.5" fill="currentColor" stroke="none"/><circle cx="35" cy="35" r="3.5" fill="currentColor" stroke="none"/><path d="M27 14H11"/><path d="M16 9.5L11 14l5 4.5"/><path d="M21 34h16"/><path d="M32 29.5l5 4.5-5 4.5"/></svg>',
    bg: ["#ffedd5", "#fed7aa"],
    bestKey: "foodMatchSwipeCampaign_v1",
};

/* ---------- constants ---------- */
const SIZE = 7;
const TYPES = 5;
const CELL = 64;    /* bigger cells = bigger play area */
const BOARD = SIZE * CELL;
const NS = "http://www.w3.org/2000/svg";
const CAMPAIGN_LEVELS = 100;
const PROGRESS_SCHEMA = 1;
const STORAGE_KEY = "foodMatchSwipeCampaign_v1";
const LEGACY_KEYS = ["foodMatchSwipeBest"];

const FOODS = [
    { name: "Cherry", color: "#f87171", shape: "circle" },
    { name: "Lemon", color: "#facc15", shape: "diamond" },
    { name: "Grape", color: "#a78bfa", shape: "triangle" },
    { name: "Leaf", color: "#34d399", shape: "square" },
    { name: "Orange", color: "#fb923c", shape: "pentagon" },
];

/* 100 handcrafted campaign levels (static, in-file). 101+ uses endless generator. */
const LEVELS = [
  { id:   1, target: 0, goal:  8, moves: 24, seed: 10007 },
  { id:   2, target: 1, goal:  8, moves: 24, seed: 374745503 },
  { id:   3, target: 2, goal:  9, moves: 24, seed: 749517351 },
  { id:   4, target: 3, goal:  9, moves: 23, seed: 1124313935 },
  { id:   5, target: 4, goal: 10, moves: 23, seed: 1499028919 },
  { id:   6, target: 0, goal: 10, moves: 23, seed: 60042 },
  { id:   7, target: 1, goal: 11, moves: 22, seed: 374830608 },
  { id:   8, target: 2, goal: 11, moves: 22, seed: 749598682 },
  { id:   9, target: 3, goal: 12, moves: 22, seed: 1124231388 },
  { id:  10, target: 4, goal: 12, moves: 21, seed: 1498945570 },
  { id:  11, target: 0, goal: 12, moves: 20, seed: 110077 },
  { id:  12, target: 1, goal: 12, moves: 20, seed: 374846117 },
  { id:  13, target: 2, goal: 13, moves: 20, seed: 749548361 },
  { id:  14, target: 3, goal: 13, moves: 20, seed: 1124144209 },
  { id:  15, target: 4, goal: 14, moves: 20, seed: 1499190429 },
  { id:  16, target: 0, goal: 14, moves: 19, seed: 160112 },
  { id:  17, target: 1, goal: 15, moves: 19, seed: 374669110 },
  { id:  18, target: 2, goal: 15, moves: 19, seed: 749629692 },
  { id:  19, target: 3, goal: 16, moves: 19, seed: 1124192678 },
  { id:  20, target: 4, goal: 16, moves: 19, seed: 1499108104 },
  { id:  21, target: 0, goal: 17, moves: 18, seed: 210147 },
  { id:  22, target: 1, goal: 17, moves: 18, seed: 374684747 },
  { id:  23, target: 2, goal: 18, moves: 18, seed: 749685875 },
  { id:  24, target: 3, goal: 18, moves: 18, seed: 1124113723 },
  { id:  25, target: 4, goal: 19, moves: 18, seed: 1499090939 },
  { id:  26, target: 0, goal: 16, moves: 18, seed: 2654241255 },
  { id:  27, target: 1, goal: 16, moves: 18, seed: 374503644 },
  { id:  28, target: 2, goal: 16, moves: 18, seed: 749242854 },
  { id:  29, target: 3, goal: 17, moves: 18, seed: 1124555400 },
  { id:  30, target: 4, goal: 17, moves: 18, seed: 1499269750 },
  { id:  31, target: 0, goal: 17, moves: 18, seed: 310217 },
  { id:  32, target: 1, goal: 18, moves: 18, seed: 374506833 },
  { id:  33, target: 2, goal: 18, moves: 18, seed: 749323925 },
  { id:  34, target: 3, goal: 18, moves: 17, seed: 1124468253 },
  { id:  35, target: 4, goal: 19, moves: 17, seed: 1499252449 },
  { id:  36, target: 0, goal: 19, moves: 17, seed: 360252 },
  { id:  37, target: 1, goal: 19, moves: 17, seed: 374587874 },
  { id:  38, target: 2, goal: 20, moves: 17, seed: 2996730809 },
  { id:  39, target: 3, goal: 20, moves: 17, seed: 3711023651 },
  { id:  40, target: 4, goal: 20, moves: 17, seed: 1499432284 },
  { id:  41, target: 0, goal: 21, moves: 17, seed: 1013494221 },
  { id:  42, target: 1, goal: 21, moves: 16, seed: 374345335 },
  { id:  43, target: 2, goal: 21, moves: 16, seed: 749363135 },
  { id:  44, target: 3, goal: 22, moves: 16, seed: 1124434151 },
  { id:  45, target: 4, goal: 22, moves: 16, seed: 1499414991 },
  { id:  46, target: 0, goal: 22, moves: 16, seed: 460322 },
  { id:  47, target: 1, goal: 23, moves: 16, seed: 2288399161 },
  { id:  48, target: 2, goal: 23, moves: 16, seed: 749443890 },
  { id:  49, target: 3, goal: 23, moves: 16, seed: 2137702166 },
  { id:  50, target: 4, goal: 24, moves: 15, seed: 1697697752 },
  { id:  51, target: 0, goal: 20, moves: 16, seed: 510357 },
  { id:  52, target: 1, goal: 20, moves: 16, seed: 374445853 },
  { id:  53, target: 2, goal: 20, moves: 16, seed: 2996019472 },
  { id:  54, target: 3, goal: 20, moves: 16, seed: 1124796873 },
  { id:  55, target: 4, goal: 21, moves: 16, seed: 1498544949 },
  { id:  56, target: 0, goal: 21, moves: 16, seed: 560392 },
  { id:  57, target: 1, goal: 21, moves: 16, seed: 707797196 },
  { id:  58, target: 2, goal: 21, moves: 16, seed: 748950612 },
  { id:  59, target: 3, goal: 22, moves: 16, seed: 3711782127 },
  { id:  60, target: 4, goal: 22, moves: 16, seed: 3345468945 },
  { id:  61, target: 0, goal: 22, moves: 15, seed: 610427 },
  { id:  62, target: 1, goal: 22, moves: 15, seed: 375328803 },
  { id:  63, target: 2, goal: 23, moves: 15, seed: 2995923066 },
  { id:  64, target: 3, goal: 23, moves: 15, seed: 2578227136 },
  { id:  65, target: 4, goal: 23, moves: 15, seed: 1498444307 },
  { id:  66, target: 0, goal: 23, moves: 15, seed: 660462 },
  { id:  67, target: 1, goal: 24, moves: 15, seed: 707964886 },
  { id:  68, target: 2, goal: 24, moves: 15, seed: 4127244397 },
  { id:  69, target: 3, goal: 24, moves: 15, seed: 1124711968 },
  { id:  70, target: 4, goal: 24, moves: 15, seed: 1698553324 },
  { id:  71, target: 0, goal: 25, moves: 14, seed: 3668753010 },
  { id:  72, target: 1, goal: 25, moves: 14, seed: 375167433 },
  { id:  73, target: 2, goal: 25, moves: 14, seed: 2995819356 },
  { id:  74, target: 3, goal: 25, moves: 14, seed: 2998122045 },
  { id:  75, target: 4, goal: 26, moves: 14, seed: 3345323208 },
  { id:  76, target: 0, goal: 24, moves: 14, seed: 2027322384 },
  { id:  77, target: 1, goal: 24, moves: 14, seed: 2288705515 },
  { id:  78, target: 2, goal: 24, moves: 14, seed: 2995806161 },
  { id:  79, target: 3, goal: 24, moves: 14, seed: 3711459003 },
  { id:  80, target: 4, goal: 24, moves: 14, seed: 1498786292 },
  { id:  81, target: 0, goal: 25, moves: 14, seed: 810567 },
  { id:  82, target: 1, goal: 25, moves: 14, seed: 3439103996 },
  { id:  83, target: 2, goal: 25, moves: 14, seed: 748708631 },
  { id:  84, target: 3, goal: 25, moves: 14, seed: 3711474990 },
  { id:  85, target: 4, goal: 25, moves: 14, seed: 1498768487 },
  { id:  86, target: 0, goal: 26, moves: 14, seed: 860602 },
  { id:  87, target: 1, goal: 26, moves: 14, seed: 1854327204 },
  { id:  88, target: 2, goal: 26, moves: 13, seed: 4127706521 },
  { id:  89, target: 3, goal: 26, moves: 13, seed: 3711555677 },
  { id:  90, target: 4, goal: 26, moves: 13, seed: 3601295339 },
  { id:  91, target: 0, goal: 27, moves: 13, seed: 910637 },
  { id:  92, target: 1, goal: 27, moves: 13, seed: 21826432 },
  { id:  93, target: 2, goal: 27, moves: 13, seed: 2996143496 },
  { id:  94, target: 3, goal: 27, moves: 13, seed: 1124953441 },
  { id:  95, target: 4, goal: 27, moves: 13, seed: 869182209 },
  { id:  96, target: 0, goal: 28, moves: 13, seed: 2654589201 },
  { id:  97, target: 1, goal: 28, moves: 13, seed: 2736026144 },
  { id:  98, target: 2, goal: 28, moves: 13, seed: 2133224059 },
  { id:  99, target: 3, goal: 28, moves: 13, seed: 2578073573 },
  { id: 100, target: 4, goal: 30, moves: 12, seed: 1126519759 },
];

/* ---------- pure logic ---------- */
/* Cells are either plain type numbers (simulation) or {t, id} tiles (play). */
function tv(v) {
    return v == null ? null : typeof v === "number" ? v : v.t;
}

function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function makeBoard(rnd) {
    let b = null;
    for (let attempt = 0; attempt < 12; attempt++) {
        b = [];
        for (let r = 0; r < SIZE; r++) {
            const row = [];
            for (let c = 0; c < SIZE; c++) {
                let t = 0, guard = 0;
                do {
                    t = Math.floor(rnd() * TYPES);
                    guard++;
                } while (
                    guard < 50 &&
                    ((c >= 2 && row[c - 1] === t && row[c - 2] === t) ||
                        (r >= 2 && b[r - 1][c] === t && b[r - 2][c] === t))
                );
                row.push(t);
            }
            b.push(row);
        }
        if (!findMatches(b).length && hasAnyMove(b)) return b;
    }
    return b;
}

/* matched cells (row-major keys), horizontal + vertical runs of 3+ */
function findMatches(b) {
    const set = new Set();
    for (let r = 0; r < SIZE; r++) {
        let run = 1;
        for (let c = 1; c <= SIZE; c++) {
            const cur = c < SIZE ? tv(b[r][c]) : null;
            const prev = tv(b[r][c - 1]);
            const same = c < SIZE && cur != null && cur === prev;
            if (same) run++;
            else {
                if (run >= 3 && prev != null) {
                    for (let k = c - run; k < c; k++) set.add(r * SIZE + k);
                }
                run = 1;
            }
        }
    }
    for (let c = 0; c < SIZE; c++) {
        let run = 1;
        for (let r = 1; r <= SIZE; r++) {
            const cur = r < SIZE ? tv(b[r][c]) : null;
            const prev = tv(b[r - 1][c]);
            const same = r < SIZE && cur != null && cur === prev;
            if (same) run++;
            else {
                if (run >= 3 && prev != null) {
                    for (let k = r - run; k < r; k++) set.add(k * SIZE + c);
                }
                run = 1;
            }
        }
    }
    return Array.from(set).sort((a, b2) => a - b2);
}

function swapped(b, r1, c1, r2, c2) {
    const nb = b.map((row) => row.slice());
    const t = nb[r1][c1];
    nb[r1][c1] = nb[r2][c2];
    nb[r2][c2] = t;
    return nb;
}

function hasAnyMove(b) {
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if (c + 1 < SIZE && findMatches(swapped(b, r, c, r, c + 1)).length) return true;
            if (r + 1 < SIZE && findMatches(swapped(b, r, c, r + 1, c)).length) return true;
        }
    }
    return false;
}

function clearCells(b, cells) {
    const nb = b.map((row) => row.slice());
    cells.forEach((k) => {
        nb[Math.floor(k / SIZE)][k % SIZE] = null;
    });
    return nb;
}

/* gravity down + refill empty top slots via fillFn() */
function fallFill(b, fillFn) {
    const nb = b.map((row) => row.slice());
    for (let c = 0; c < SIZE; c++) {
        let w = SIZE - 1;
        for (let r = SIZE - 1; r >= 0; r--) {
            if (nb[r][c] != null) {
                nb[w][c] = nb[r][c];
                w--;
            }
        }
        for (; w >= 0; w--) nb[w][c] = fillFn();
    }
    return nb;
}

/* full resolution on a numeric grid (used by the solvability simulator) */
function resolveBoard(b, rnd) {
    let board = b.map((row) => row.slice());
    let cleared = 0, cascades = 0;
    const byType = new Array(TYPES).fill(0);
    for (let step = 0; step < 40; step++) {
        const m = findMatches(board);
        if (!m.length) break;
        cascades++;
        m.forEach((k) => {
            byType[tv(board[Math.floor(k / SIZE)][k % SIZE])]++;
        });
        board = clearCells(board, m);
        board = fallFill(board, () => Math.floor(rnd() * TYPES));
        cleared += m.length;
    }
    return { board, cleared, byType, cascades };
}

/* best adjacent swap for a goal type (goal-weighted, ties broken randomly) */
function bestMove(b, target, rnd = Math.random) {
    let best = -1;
    let picks = [];
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const dirs = [[r, c + 1], [r + 1, c]];
            for (const [r2, c2] of dirs) {
                if (r2 >= SIZE || c2 >= SIZE) continue;
                const nb = swapped(b, r, c, r2, c2);
                const m = findMatches(nb);
                if (!m.length) continue;
                let goal = 0;
                m.forEach((k) => {
                    if (tv(nb[Math.floor(k / SIZE)][k % SIZE]) === target) goal++;
                });
                const sc = goal * 6 + m.length;
                if (sc > best) {
                    best = sc;
                    picks = [{ r1: r, c1: c, r2, c2 }];
                } else if (sc === best) {
                    picks.push({ r1: r, c1: c, r2, c2 });
                }
            }
        }
    }
    return picks.length ? picks[Math.floor(rnd() * picks.length)] : null;
}

/* greedy play-through: can this board reach goal within moves? */
function simulateGoal(grid, target, goal, moves, rnd) {
    let b = grid.map((row) => row.slice());
    let got = 0;
    for (let i = 0; i < moves; i++) {
        const mv = bestMove(b, target, rnd);
        if (!mv) break;
        const res = resolveBoard(swapped(b, mv.r1, mv.c1, mv.r2, mv.c2), rnd);
        got += res.byType[target];
        b = res.board;
        if (got >= goal) return got;
        if (!hasAnyMove(b)) break;
    }
    return got;
}

/* random level generator that verifies solvability before dealing */
function generateSolvableLevel(seed, target, goal, moves) {
    let best = null, bestGot = -1;
    for (let a = 0; a < 8; a++) {
        const rnd = rng((seed + a * 7919) >>> 0);
        const g = makeBoard(rnd);
        const got = simulateGoal(g, target, goal, moves, rng((seed ^ (0x9e3779b9 + a * 2654435761)) >>> 0));
        if (got > bestGot) {
            bestGot = got;
            best = g;
        }
        if (got >= goal) break;
    }
    return best;
}

function generateEndlessLevel(n) {
    const tier = Math.max(1, n - CAMPAIGN_LEVELS);
    const target = (n - 1) % TYPES;
    const moves = Math.max(10, 14 - Math.floor(tier / 20));
    const goal = Math.min(40, 26 + Math.floor(tier / 4));
    const seed = ((n * 10007) ^ (tier * 2654435761) ^ (target * 374761393)) >>> 0;
    return { id: n, target, goal, moves, seed };
}

function getLevel(n) {
    if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1] || LEVELS[0];
    return generateEndlessLevel(n);
}

function loadCampaignProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        if (raw.schema !== PROGRESS_SCHEMA) {
            // Reset legacy progress
            LEGACY_KEYS.forEach(k => { try { localStorage.removeItem(k); } catch {} });
            return { schema: PROGRESS_SCHEMA, unlocked: 1, bestScore: 0 };
        }
        const unlocked = Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1)));
        const bestScore = Math.max(0, Number(raw.bestScore) || 0);
        return { schema: PROGRESS_SCHEMA, unlocked, bestScore };
    } catch {
        return { schema: PROGRESS_SCHEMA, unlocked: 1, bestScore: 0 };
    }
}
function saveCampaignProgress(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ schema: PROGRESS_SCHEMA, unlocked: p.unlocked, bestScore: p.bestScore })); } catch {}
}

export const _test = {
    SIZE, TYPES, FOODS, CAMPAIGN_LEVELS,
    rng, makeBoard, findMatches, swapped, hasAnyMove,
    clearCells, fallFill, resolveBoard, bestMove, simulateGoal, generateSolvableLevel, getLevel,
};

/* =============================================================
   MOUNT
============================================================= */
export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
      prefix: "fms",
      boardClass: "fms-board",
      category: context.category || META.category,
      hud: {
        values: { level: 1 },
        hiddenChips: ["time"], /* puzzle tanpa timer */
      },
      info: [
        { raw: `<span class="gui-chip fms-goal-chip">GOAL <span data-pgoal></span><b data-pcol>0</b>/<b data-pgoaln>0</b></span>` },
        { raw: '<span class="gui-chip" data-hud="status">Ready</span>' },
        { raw: '<span class="gui-chip" data-hud="msg" hidden></span>' },
      ],
      controls: [
        { label: "D-pad", icon: "gamepad2", attrs: ' data-act="pad" aria-pressed="false"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", {
            class: "fms-svg", "data-svg": "", viewBox: `0 0 ${BOARD} ${BOARD}`,
            preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Food Match board",
          }, board);
          for (const ref of ["grid", "tiles", "marks", "hit"]) mk("g", { "data-g": ref }, svg);
          return {};
        },
      },
      overlays: {
        over: {
          title: '<span data-ovtitle>Game over</span>',
          body: '<p data-ovreason></p><p class="fms-best" data-ovbest></p>',
          primary: "Next level", primaryAction: "restart", primaryAttrs: ' data-again',
          actions: [{ label: "Retry level", attrs: ' data-retry' }, { label: "Exit game", attrs: ' data-exit' }],
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ['<p>Using cheats disables best-score saving.</p>'],
          cardActions: [
            { key: "cheat", value: "moves", label: "+5 moves" },
            { key: "cheat", value: "goal", label: "+5 goal" },
            { key: "cheat", value: "hint", label: "Hint" },
            { key: "cheat", value: "shuffle", label: "Reshuffle" },
            { key: "cheat", value: "unlimited", label: "Unlimited moves", hint: "OFF", attrs: " data-unl" },
            { key: "cheat", value: "win", label: "Instant win" },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Rules", items: [
              "Swap two adjacent treats to line up 3 or more of a kind.",
              "Cleared goal treats fill your counter; cascades multiply your score.",
              "Reach the level goal before your moves run out. 100 handcrafted campaign levels, then endless 101+ generated levels.",
              "Mouse: drag a treat, or click two neighbors. Keyboard: arrows move the cursor, Space selects, an arrow swaps, Esc cancels. Touch: swipe, tap-tap, or use the D-pad.",
              "Shortcuts: H help · C cheats · P pause · R restart.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const dirs = [
            ["up", "arrowUp", "Up"], ["left", "arrowLeft", "Left"],
            ["ok", "circleDot", "Select or swap"], ["right", "arrowRight", "Right"],
            ["down", "arrowDown", "Down"],
          ];
          for (const [pad, ico, label] of dirs) {
            const b = mk("button", { type: "button", class: "fms-padbtn", "data-pad": pad, "aria-label": label }, padEl);
            b.innerHTML = iconSVG(ico, { size: 18 });
          }
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const gridG = $('[data-g="grid"]');
    const tilesG = $('[data-g="tiles"]');
    const marksG = $('[data-g="marks"]');
    const hitG = $('[data-g="hit"]');
    const msgEl = $('[data-hud="msg"]');
    const statusEl = $('[data-hud="status"]');
    const goalEl = $('[data-pgoal]');
    const colEl = $('[data-pcol]');
    const goalNEl = $('[data-pgoaln]');
    const ov = {
        over: $('[data-ov="over"]'),
        cheat: $('[data-ov="cheat"]'),
        pause: $('[data-ov="pause"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTitle = $("[data-ovtitle]");
    const ovReason = $("[data-ovreason]");
    const ovBest = $("[data-ovbest]");
    const unlBtn = $("[data-unl]");

    /* ---------- local (per-client) UI state ---------- */
    let destroyed = false;
    let sel = null;                 /* selected cell {r,c} */
    let cursor = { r: 3, c: 3 };    /* keyboard / hover cursor */
    let drag = null;                /* pointer drag tracker */
    let hint = null;                /* [[r,c],[r,c]] cheat hint */
    const tileEls = new Map();      /* tileKey -> {el, r, c, t} */
    let lastReject = 0;
    let lastTarget = -1;
    let lastGoal = -1;
    let timers = [];                /* pausable setTimeout records */
    let progress = loadCampaignProgress();
    let levelNum = Math.max(1, progress.unlocked || 1);
    let best = progress.bestScore || 0;

    /* Overlays: help > cheats > pause. While any is open the clock is frozen.
       How to play is shown on every entry, before the first move. */
    let cheatsOpen = false;
    let helpOpen = true;
    let paused = false;
    let frozen = false;
    let freezeAt = 0;
    let timeShift = 0;              /* accumulated pause: anchor never jumps on resume */
    const perfNow = () => performance.now();
    const gameNow = () => frozen ? freezeAt - timeShift : perfNow() - timeShift;
    const blocked = () => helpOpen || cheatsOpen || paused;

    function armTimer(rec) {
        rec.tm = setTimeout(() => {
            timers = timers.filter((x) => x !== rec);
            rec.tm = null;
            if (!destroyed && !frozen && !paused) rec.fn();
        }, Math.max(0, rec.due - gameNow()));
    }
    const later = (fn, ms) => {
        const rec = { fn, due: gameNow() + ms, tm: null };
        timers.push(rec);
        if (!frozen) armTimer(rec);
        return rec;
    };
    const clearTimers = () => {
        timers.forEach((r) => { if (r.tm) clearTimeout(r.tm); });
        timers = [];
    };
    /* Freeze on overlay open; on resume shift the clock anchor by the pause length. */
    function syncFreeze() {
        const shouldFreeze = blocked();
        if (shouldFreeze === frozen) return;
        if (shouldFreeze) {
            freezeAt = perfNow();
            timers.forEach((r) => { if (r.tm) { clearTimeout(r.tm); r.tm = null; } });
            frozen = true;
        } else {
            frozen = false;
            const held = perfNow() - freezeAt;
            if (held > 0) timeShift += held;
            timers.forEach((r) => { if (!r.tm) armTimer(r); });
        }
    }
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const canAct = () => !!state && state.phase === "playing" && !blocked();

    /* ---------- shapes (centered at 0,0) ---------- */
    function shapeSvg(t, cx, cy) {
        const f = FOODS[t];
        const col = f.color;
        const stroke = 'stroke="#0b102077" stroke-width="2"';
        if (f.shape === "circle") {
            return `<circle cx="${cx}" cy="${cy}" r="14" fill="${col}" ${stroke}/>`;
        }
        if (f.shape === "diamond") {
            return `<polygon points="${cx},${cy - 16} ${cx + 16},${cy} ${cx},${cy + 16} ${cx - 16},${cy}" fill="${col}" ${stroke} stroke-linejoin="round"/>`;
        }
        if (f.shape === "triangle") {
            return `<polygon points="${cx},${cy - 16} ${cx + 16},${cy + 13} ${cx - 16},${cy + 13}" fill="${col}" ${stroke} stroke-linejoin="round"/>`;
        }
        if (f.shape === "square") {
            return `<rect x="${cx - 12}" y="${cy - 12}" width="24" height="24" rx="6" fill="${col}" ${stroke}/>`;
        }
        const pts = [[0, -16], [15.2, -4.9], [9.4, 12.9], [-9.4, 12.9], [-15.2, -4.9]]
            .map(([dx, dy]) => `${(cx + dx).toFixed(1)},${(cy + dy).toFixed(1)}`)
            .join(" ");
        return `<polygon points="${pts}" fill="${col}" ${stroke} stroke-linejoin="round"/>`;
    }

    function tileInner(t) {
        const col = FOODS[t].color;
        return `<rect x="-28" y="-28" width="56" height="56" rx="14" fill="${col}" fill-opacity="0.13" stroke="${col}" stroke-opacity="0.45" stroke-width="1.5"/>` + shapeSvg(t, 0, 0);
    }

    function miniGoalSvg(t) {
        return `<svg viewBox="-20 -20 40 40" width="14" height="14" aria-hidden="true">${shapeSvg(t, 0, 0)}</svg>`;
    }

    function tileKey(id) {
        return state.gid + ":" + id;
    }

    /* ---------- rendering with fall / destroy animations ---------- */
    function createTileEl(t, x, y) {
        const g = document.createElementNS(NS, "g");
        g.setAttribute("class", "fms-tile");
        g.style.transform = `translate(${x}px,${y}px)`;
        g.innerHTML = `<g class="fms-tin">${tileInner(t)}</g>`;
        return g;
    }

    function reconcileTiles() {
        const present = new Map();
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const cell = state.board[r][c];
                if (cell) present.set(tileKey(cell.id), { r, c, t: cell.t });
            }
        }
        /* destroy: pop + fade, then remove */
        for (const [key, rec] of tileEls) {
            const p = present.get(key);
            if (!p || p.t !== rec.t) {
                tileEls.delete(key);
                const inner = rec.el.querySelector(".fms-tin");
                if (inner) inner.classList.add("fms-pop");
                const el = rec.el;
                later(() => el.remove(), 320);
            }
        }
        /* move existing, collect fresh */
        const fresh = [];
        const newPerCol = new Array(SIZE).fill(0);
        for (const [key, p] of present) {
            const rec = tileEls.get(key);
            const x = p.c * CELL + CELL / 2;
            const y = p.r * CELL + CELL / 2;
            if (rec) {
                if (rec.r !== p.r || rec.c !== p.c) {
                    rec.el.style.transform = `translate(${x}px,${y}px)`;
                    rec.r = p.r;
                    rec.c = p.c;
                }
            } else {
                fresh.push({ key, p, x, y });
                newPerCol[p.c]++;
            }
        }
        /* spawn above the board, stacked in order, then fall in */
        for (const f of fresh) {
            const sy = (f.p.r - newPerCol[f.p.c]) * CELL + CELL / 2;
            const el = createTileEl(f.p.t, f.x, sy);
            tilesG.appendChild(el);
            tileEls.set(f.key, { el, r: f.p.r, c: f.p.c, t: f.p.t });
            requestAnimationFrame(() => requestAnimationFrame(() => {
                if (!destroyed) el.style.transform = `translate(${f.x}px,${f.y}px)`;
            }));
        }
    }

    function renderMarks() {
        let s = "";
        if (hint) {
            for (const [r, c] of hint) {
                s += `<rect class="fms-hint" x="${c * CELL + 2}" y="${r * CELL + 2}" width="${CELL - 4}" height="${CELL - 4}" rx="13" fill="none" stroke="#facc15" stroke-width="3"/>`;
            }
        }
        if (sel) {
            s += `<rect x="${sel.c * CELL + 2}" y="${sel.r * CELL + 2}" width="${CELL - 4}" height="${CELL - 4}" rx="13" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-dasharray="7 5"/>`;
        }
        s += `<rect x="${cursor.c * CELL + 4}" y="${cursor.r * CELL + 4}" width="${CELL - 8}" height="${CELL - 8}" rx="11" fill="none" stroke="#ffffff4d" stroke-width="1.5"/>`;
        marksG.innerHTML = s;
    }

    function shakeCells(cells) {
        cells.forEach(([r, c]) => {
            const cell = state.board[r] && state.board[r][c];
            const rec = cell && tileEls.get(tileKey(cell.id));
            if (!rec) return;
            const inner = rec.el.querySelector(".fms-tin");
            if (!inner) return;
            inner.classList.remove("fms-shake");
            void inner.getBoundingClientRect();
            inner.classList.add("fms-shake");
            later(() => inner.classList.remove("fms-shake"), 360);
        });
    }

    function renderHud() {
        if (state.target !== lastTarget) {
            lastTarget = state.target;
            goalEl.innerHTML = miniGoalSvg(state.target);
        }
        if (state.goal !== lastGoal) {
            lastGoal = state.goal;
            if (goalNEl) goalNEl.textContent = String(state.goal);
        }
        colEl.textContent = state.player.collected;
        let status = "Ready";
        if (state.phase === "over") {
            status = state.winner === "win" ? "Level clear" : "Out of moves";
        } else if (state.phase === "resolving") {
            status = "Resolving...";
        } else if (paused) {
            status = "Paused";
        } else {
            status = "Your turn";
        }
        statusEl.textContent = status;
        ui.setChip("level", levelNum > CAMPAIGN_LEVELS ? `${levelNum} ∞` : String(levelNum));
        ui.setChip("score", state.player.score);
        ui.setChip("best", best);
        ui.setChip("moves", state.unlimited ? "\u221e" : state.player.moves);
        const msgText = (state.msg && state.msg.text) || "";
        msgEl.textContent = msgText;
        msgEl.hidden = !msgText;
        msgEl.className = "gui-chip" + (state.msg && state.msg.mood ? " fms-" + state.msg.mood : "");
        if (state.reject && state.reject.n !== lastReject) {
            lastReject = state.reject.n;
            shakeCells(state.reject.cells);
        }
        const unlEm = unlBtn.querySelector("em");
        if (unlEm) unlEm.textContent = state.unlimited ? "ON" : "OFF";
        unlBtn.classList.toggle("on", state.unlimited);
        ui.setButton("pause", {
          label: paused ? "Resume" : "Pause",
          icon: paused ? "play" : "pause",
        });
        /* Overlays suppress one another: help > cheats > pause > result. */
        ov.help.hidden = !helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.over.hidden = state.phase !== "over" || cheatsOpen || helpOpen || paused;
    }

    function renderOver() {
        if (state.phase !== "over") return;
        const won = state.winner === "win";
        const isLast = levelNum === CAMPAIGN_LEVELS;
        ovTitle.textContent = won ? (isLast ? "Campaign complete!" : "Level clear!") : "Out of moves";
        ovTitle.style.color = won ? "#34d399" : "#f87171";
        const p = state.player;
        ovReason.textContent = `Level ${levelNum}${levelNum > CAMPAIGN_LEVELS ? " (Endless)" : ""} · ${p.collected}/${state.goal} goal treats · ${p.score} pts`;
        const bestNote = state.cheated ? " · cheats used" : "";
        ovBest.textContent = `Best score: ${best}${bestNote}${won && isLast ? " · Endless 101+ unlocked!" : ""}`;
        const againBtn = ov.over.querySelector("[data-again]");
        if (againBtn) againBtn.textContent = won ? (isLast ? "Start endless" : "Next level") : "Try again";
    }

    function render() {
        syncFreeze();
        if (!state) {
            statusEl.textContent = "Loading...";
            return;
        }
        reconcileTiles();
        renderMarks();
        renderHud();
        renderOver();
    }

    const publish = () => render();

    /* ---------- game setup (singleplayer) ---------- */
    function loadLevel(n) {
        clearTimers();
        sel = null;
        hint = null;
        drag = null;
        lastReject = 0;
        lastTarget = -1;
        lastGoal = -1;
        tileEls.clear();
        tilesG.replaceChildren();
        levelNum = Math.max(1, Math.floor(n));
        const cfg0 = getLevel(levelNum);
        let cfg = { ...cfg0 };
        let grid = null;
        for (let attempt = 0; attempt < 12; attempt++) {
            const seed = (cfg.seed + attempt * 7919) >>> 0;
            const g = generateSolvableLevel(seed, cfg.target, cfg.goal, cfg.moves);
            const got = simulateGoal(g, cfg.target, cfg.goal, cfg.moves, rng((seed ^ 0x9e3779b9) >>> 0));
            if (got >= cfg.goal) { grid = g; cfg.seed = seed; break; }
            if (!grid) grid = g;
        }
        if (!grid) grid = makeBoard(rng(cfg.seed >>> 0));
        let nid = 1;
        const board = grid.map((row) => row.map((t) => ({ t, id: nid++ })));
        state = {
            v: 2,
            gid: Math.random().toString(36).slice(2, 9),
            levelNum,
            seed: cfg.seed,
            board,
            nextId: nid,
            target: cfg.target,
            goal: cfg.goal,
            player: { collected: 0, score: 0, moves: cfg.moves },
            phase: "playing",
            winner: null,
            cascade: 0,
            unlimited: false,
            cheated: false,
            reject: null,
            msg: { text: `Level ${levelNum}: collect ${cfg.goal} ${FOODS[cfg.target].name.toLower()} treats in ${cfg.moves} moves`, mood: "" },
        };
        publish();
    }

    /* ---------- swap + animated cascade resolution ---------- */
    function resolveStep() {
        if (!state || state.phase !== "resolving") return;
        const m = findMatches(state.board);
        if (!m.length) {
            finishResolve();
            return;
        }
        state.cascade++;
        let inc = 0;
        m.forEach((k) => {
            if (tv(state.board[Math.floor(k / SIZE)][k % SIZE]) === state.target) inc++;
        });
        const p = state.player;
        p.collected += inc;
        p.score += m.length * 10 * state.cascade;
        state.board = clearCells(state.board, m);
        state.msg = state.cascade > 1
            ? { text: "Combo x" + state.cascade + " \u00b7 " + m.length + " cleared", mood: "good" }
            : { text: m.length + " cleared" + (inc ? " \u00b7 " + inc + " goal" : ""), mood: "" };
        publish(); /* clear phase -> pop animation */
        later(() => {
            state.board = fallFill(state.board, () => ({
                t: Math.floor(Math.random() * TYPES),
                id: state.nextId++,
            }));
            publish(); /* fall phase -> gravity + spawn animation */
            later(resolveStep, 330);
        }, 300);
    }

    function finishResolve() {
        const p = state.player;
        if (p.collected >= state.goal) {
            over(true);
            return;
        }
        if (p.moves <= 0) {
            over(false);
            return;
        }
        if (!hasAnyMove(state.board)) doReshuffle();
        state.phase = "playing";
        if (!state.msg || state.msg.mood !== "good") {
            state.msg = { text: "Keep matching!", mood: "" };
        }
        publish();
    }

    function over(won) {
        state.phase = "over";
        state.winner = won ? "win" : "lose";
        state.msg = {
            text: won ? (levelNum === CAMPAIGN_LEVELS ? "Campaign complete!" : "Level clear!") : "Out of moves",
            mood: won ? "good" : "bad",
        };
        if (!state.cheated) {
            const sc = state.player.score;
            if (sc > best) {
                best = sc;
                progress.bestScore = best;
            }
        }
        if (won) {
            progress.unlocked = Math.max(progress.unlocked || 1, Math.min(CAMPAIGN_LEVELS + 9999, levelNum + 1));
        }
        saveCampaignProgress(progress);
        publish();
    }

    function doReshuffle() {
        const flat = [];
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) flat.push(state.board[r][c]);
        }
        for (let tries = 0; tries < 60; tries++) {
            for (let i = flat.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const t = flat[i];
                flat[i] = flat[j];
                flat[j] = t;
            }
            const nb = [];
            for (let r = 0; r < SIZE; r++) nb.push(flat.slice(r * SIZE, r * SIZE + SIZE));
            if (!findMatches(nb).length && hasAnyMove(nb)) {
                state.board = nb;
                state.msg = { text: "No moves \u00b7 treats reshuffled", mood: "good" };
                return;
            }
        }
        const grid = generateSolvableLevel(((Math.random() * 0x7fffffff) | 0) >>> 0, state.target, state.goal, state.player.moves);
        state.board = grid.map((row) => row.map((t) => ({ t, id: state.nextId++ })));
        state.msg = { text: "No moves \u00b7 fresh board dealt", mood: "good" };
    }

    /* ---------- cheats (offline only) ---------- */
    function applyCheat(kind) {
        if (!state || state.phase === "over") return;
        const me = state.player;
        state.cheated = true;
        switch (kind) {
            case "moves":
                me.moves += 5;
                state.msg = { text: "Cheat: +5 moves", mood: "good" };
                break;
            case "goal":
                if (state.phase !== "playing") return;
                me.collected += 5;
                if (me.collected >= state.goal) { over(true); return; }
                state.msg = { text: "Cheat: +5 goal treats", mood: "good" };
                break;
            case "hint": {
                const mv = bestMove(state.board, state.target);
                if (mv) {
                    hint = [[mv.r1, mv.c1], [mv.r2, mv.c2]];
                    later(() => { hint = null; renderMarks(); }, 2600);
                }
                break;
            }
            case "shuffle":
                doReshuffle();
                break;
            case "unlimited":
                state.unlimited = !state.unlimited;
                state.msg = { text: "Cheat: unlimited moves " + (state.unlimited ? "on" : "off"), mood: "good" };
                break;
            case "win":
                if (state.phase !== "playing") return;
                me.collected = Math.max(me.collected, state.goal);
                over(true);
                return;
            default:
                return;
        }
        publish();
    }

    /* ---------- actions ---------- */
    function applyAction(action) {
        if (destroyed || !state || !action || typeof action !== "object") return;
        if (action.type === "swap") {
            if (state.phase !== "playing") return;
            const r1 = action.r1, c1 = action.c1, r2 = action.r2, c2 = action.c2;
            if (![r1, c1, r2, c2].every((v) => Number.isInteger(v) && v >= 0 && v < SIZE)) return;
            if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;
            if (!state.board[r1][c1] || !state.board[r2][c2]) return;
            const nb = swapped(state.board, r1, c1, r2, c2);
            if (!findMatches(nb).length) {
                state.reject = { cells: [[r1, c1], [r2, c2]], n: ((state.reject && state.reject.n) || 0) + 1 };
                state.msg = { text: "That swap makes no match", mood: "bad" };
                publish();
                return;
            }
            if (!state.unlimited) state.player.moves = Math.max(0, state.player.moves - 1);
            state.board = nb;
            state.phase = "resolving";
            state.cascade = 0;
            state.msg = { text: "Matching...", mood: "" };
            publish();
            later(resolveStep, 230);
        } else if (action.type === "cheat") {
            applyCheat(action.kind);
        } else if (action.type === "restart") {
            loadLevel(levelNum);
        } else if (action.type === "next") {
            const won = state.phase === "over" && state.winner === "win";
            loadLevel(won ? levelNum + 1 : levelNum);
        }
    }

    function submitAction(action) {
        applyAction(action);
    }

    /* ---------- input helpers ---------- */
    function trySwapLocal(r1, c1, r2, c2) {
        if (blocked() || !state || state.phase !== "playing") return;
        if (r2 < 0 || c2 < 0 || r2 >= SIZE || c2 >= SIZE) return;
        if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;
        sel = null;
        hint = null;
        submitAction({ type: "swap", r1, c1, r2, c2 });
        renderMarks();
    }

    function moveCursor(dr, dc) {
        cursor = { r: clamp(cursor.r + dr, 0, SIZE - 1), c: clamp(cursor.c + dc, 0, SIZE - 1) };
        renderMarks();
    }

    function padDir(dr, dc) {
        if (sel) {
            const s = sel;
            sel = null;
            trySwapLocal(s.r, s.c, s.r + dr, s.c + dc);
            renderMarks();
        } else {
            moveCursor(dr, dc);
        }
    }

    function padOk() {
        if (sel && sel.r === cursor.r && sel.c === cursor.c) {
            sel = null;
        } else if (sel && Math.abs(sel.r - cursor.r) + Math.abs(sel.c - cursor.c) === 1) {
            const s = sel;
            sel = null;
            trySwapLocal(s.r, s.c, cursor.r, cursor.c);
        } else {
            sel = { r: cursor.r, c: cursor.c };
        }
        renderMarks();
    }

    /* ---------- overlay controls ---------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; paused = false; }
        render();
    }
    function setPause(on) {
        paused = Boolean(on);
        if (paused) { helpOpen = false; cheatsOpen = false; }
        render();
    }
    function closeTopOverlay() {
        if (helpOpen) { toggleHelp(false); return true; }
        if (cheatsOpen) { toggleCheats(false); return true; }
        if (paused) { setPause(false); return true; }
        return false;
    }
    function restartGame() {
        helpOpen = false;
        cheatsOpen = false;
        paused = false;
        render();              /* resume the clock before clearing timers */
        submitAction({ type: "restart" });
    }

    /* ---------- keyboard: help → cheats → pause → Escape → game actions ---------- */
    function handleKey(e) {
        if (!state || destroyed) return;
        const k = e.code;
        const key = e.key;
        if (e.repeat && (k === "KeyH" || k === "KeyC" || k === "KeyP" || k === "KeyR" || k === "Space" || k === "Enter" || key === "Escape")) return;
        if ((k === "Space" || k === "Enter") && e.target.closest && e.target.closest("button")) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (k === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (k === "KeyC") { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (k === "KeyP") { if (!helpOpen && !cheatsOpen) setPause(!paused); e.preventDefault(); return; }
        if (key === "Escape") {
            if (!closeTopOverlay()) { sel = null; renderMarks(); }
            e.preventDefault(); return;
        }
        if (k === "KeyR") {
            if (blocked()) closeTopOverlay(); else restartGame();
            e.preventDefault(); return;
        }
        if (blocked()) {
            if (k === "Space" || k === "Enter") { closeTopOverlay(); e.preventDefault(); }
            return;
        }
        let handled = true;
        if (k === "ArrowUp") padDir(-1, 0);
        else if (k === "ArrowDown") padDir(1, 0);
        else if (k === "ArrowLeft") padDir(0, -1);
        else if (k === "ArrowRight") padDir(0, 1);
        else if (k === "Space" || k === "Enter") padOk();
        else handled = false;
        if (handled) e.preventDefault();
    }

    /* ---------- mouse / touch (drag + tap-tap) ---------- */
    function cellFromEvent(e) {
        const t = e.target;
        if (!t || !t.dataset || t.dataset.r === undefined) return null;
        return { r: Number(t.dataset.r), c: Number(t.dataset.c) };
    }

    function onPointerDown(e) {
        if (blocked() || !state) return;
        const cell = cellFromEvent(e);
        if (!cell) return;
        e.preventDefault();
        if (hitG.setPointerCapture) {
            try { hitG.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        }
        drag = { x: e.clientX, y: e.clientY, r: cell.r, c: cell.c, moved: false };
        cursor = { r: cell.r, c: cell.c };
        renderMarks();
    }

    function onPointerMove(e) {
        if (blocked()) return;
        if (drag && !drag.moved) {
            const dx = e.clientX - drag.x;
            const dy = e.clientY - drag.y;
            if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
            drag.moved = true;
            let dr = 0, dc = 0;
            if (Math.abs(dx) > Math.abs(dy)) dc = dx > 0 ? 1 : -1;
            else dr = dy > 0 ? 1 : -1;
            trySwapLocal(drag.r, drag.c, drag.r + dr, drag.c + dc);
        } else if (!drag) {
            const cell = cellFromEvent(e);
            if (cell && (cursor.r !== cell.r || cursor.c !== cell.c)) {
                cursor = cell;
                renderMarks();
            }
        }
    }

    function onPointerUp() {
        if (!drag) return;
        if (blocked()) { drag = null; return; }
        const wasDrag = drag.moved;
        const start = { r: drag.r, c: drag.c };
        drag = null;
        if (wasDrag || !state) return;
        if (sel && sel.r === start.r && sel.c === start.c) {
            sel = null;
        } else if (sel && Math.abs(sel.r - start.r) + Math.abs(sel.c - start.c) === 1) {
            const s = sel;
            sel = null;
            trySwapLocal(s.r, s.c, start.r, start.c);
        } else {
            sel = { r: start.r, c: start.c };
        }
        renderMarks();
    }

    function onPointerCancel() {
        drag = null;
    }

    /* ---------- clicks (HUD, D-pad, overlays, cheats) ---------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { setPause(!paused); return; }
        if (t.closest("[data-resume]")) { setPause(false); return; }
        const pad = t.closest("[data-pad]");
        if (pad) {
            if (!blocked()) {
                const d = pad.dataset.pad;
                if (d === "up") padDir(-1, 0);
                else if (d === "down") padDir(1, 0);
                else if (d === "left") padDir(0, -1);
                else if (d === "right") padDir(0, 1);
                else if (d === "ok") padOk();
            }
            return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) { applyCheat(ch.dataset.cheat); return; }
        if (t.closest('[data-act="pad"]')) { ui.app.classList.toggle("touch"); return; }
        if (t.closest("[data-retry]")) {
            helpOpen = false; cheatsOpen = false; paused = false; render();
            loadLevel(levelNum);
            return;
        }
        if (t.closest("[data-again]")) {
            helpOpen = false; cheatsOpen = false; paused = false; render();
            const won = state && state.phase === "over" && state.winner === "win";
            loadLevel(won ? levelNum + 1 : levelNum);
            return;
        }
        if (t.closest("[data-restart]") || t.closest('[data-act="restart"]')) {
            restartGame();
        }
    }

    function focusRoot() {
        if (root.focus) root.focus({ preventScroll: true });
    }

    /* ---------- static layers ---------- */
    {
        let grid = "", hit = "";
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                grid += `<rect x="${c * CELL + 3}" y="${r * CELL + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="12" fill="#ffffff05" stroke="#ffffff09"/>`;
                hit += `<rect x="${c * CELL}" y="${r * CELL}" width="${CELL}" height="${CELL}" fill="transparent" data-r="${r}" data-c="${c}"/>`;
            }
        }
        gridG.innerHTML = grid;
        hitG.innerHTML = hit;
    }

    root.setAttribute("tabindex", "0");
    root.addEventListener("click", handleClick);
    root.addEventListener("keydown", handleKey);
    root.addEventListener("pointerdown", focusRoot);
    hitG.addEventListener("pointerdown", onPointerDown);
    hitG.addEventListener("pointermove", onPointerMove);
    hitG.addEventListener("pointerup", onPointerUp);
    hitG.addEventListener("pointercancel", onPointerCancel);
    focusRoot();

    /* ---------- solo: load campaign level on mount ---------- */
    loadLevel(levelNum);

    return {
        destroy() {
      removeGameStyle(META.id);
            destroyed = true;
            clearTimers();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("keydown", handleKey);
            root.removeEventListener("pointerdown", focusRoot);
            hitG.removeEventListener("pointerdown", onPointerDown);
            hitG.removeEventListener("pointermove", onPointerMove);
            hitG.removeEventListener("pointerup", onPointerUp);
            hitG.removeEventListener("pointercancel", onPointerCancel);
            tileEls.clear();
            root.replaceChildren();
        },
    };
}
