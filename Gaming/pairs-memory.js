/* ==== GAME: pairs-memory.js ==== */

/* =============================================================
MEMORY MATCH - flip cards two at a time and find every pair
before the clock (90s) or the move budget (30) runs out.
8 pairs of SVG shapes on a 4x4 grid. Pure SVG, no emoji.
Singleplayer only. Uses shared game-ui shell.
============================================================= */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- pairs-memory (.mm-) ---- */
.mm.game-fill > .mm-board[data-board]{position:relative;flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:56px 12px 12px;border:1px solid var(--gui-line);border-radius:12px;background:#0b1020;overflow:hidden;container-type:size}
.mm .gui-board-top{z-index:3}
.mm [data-board] .gui-ov{z-index:4}
.mm-wrap{width:min(100cqw,calc(100cqh * var(--mm-aspect,1)),560px);height:min(100cqh,calc(100cqw / var(--mm-aspect,1)),560px);max-width:100%;max-height:100%;display:flex;align-items:center;justify-content:center}
.mm-grid{display:grid;gap:clamp(4px,1.2cqmin,12px);width:100%;height:100%}
.mm-card{position:relative;width:100%;height:100%;min-width:0;min-height:0;border:0;border-radius:12px;background:#1b2547;padding:0;cursor:pointer;transition:transform .18s}
.mm-card:hover{transform:translateY(-2px)}
.mm-card:disabled,.mm-card.done{cursor:default}
.mm-face{position:absolute;inset:0;border-radius:12px;display:grid;place-items:center;backface-visibility:hidden;transition:opacity .2s}
.mm-face svg{width:min(72%,100%);height:min(72%,100%);display:block}
.mm-back svg{width:min(55%,100%);height:min(55%,100%)}
.mm-back{background:linear-gradient(135deg,#312e81,#4f46e5);opacity:1}
.mm-front{background:#0f1a33;border:2px solid #ffffff22;opacity:0}
.mm-card:not(.hidden) .mm-back{opacity:0}
.mm-card:not(.hidden) .mm-front{opacity:1}
.mm-card.done .mm-front{border-color:#34d39966;background:#0f2a1e}
.mm-shake{animation:mm-shake .35s ease}
@keyframes mm-shake{0%,100%{transform:translateX(0)}30%{transform:translateX(-6px)}70%{transform:translateX(6px)}}
@media (max-width:640px){
  .mm.game-fill > .mm-board[data-board]{padding:52px 8px 8px}
  .mm.game-fill > .mm-board[data-board]:not(:has(.gui-ov:not([hidden]))){flex:1 1 auto;min-height:0}
  .mm.game-fill > .mm-board[data-board]:has(.gui-ov:not([hidden])){aspect-ratio:auto;flex:0 0 auto;min-height:min(70dvh,620px)}
  .mm-wrap{width:min(100cqw,100cqh);height:min(100cqw,100cqh)}
}
@media (prefers-reduced-motion:reduce){
  .mm-card,.mm-face{transition:none !important}
  .mm-shake{animation:none !important}
}
`;


export const META = {
    id: "pairs-memory",
    name: "Pairs Memory",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Flip two cards at a time and find all 8 pairs before time runs out.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="17" height="24" rx="3" fill="#4f46e5"/><rect x="26" y="5" width="17" height="24" rx="3" fill="#f59e0b"/><rect x="5" y="31" width="17" height="12" rx="3" fill="#f59e0b"/><rect x="26" y="31" width="17" height="12" rx="3" fill="#4f46e5" stroke="none" transform="rotate(8 34 37)"/><text x="13.5" y="22" font-size="11" font-family="inherit" font-weight="800" text-anchor="middle" fill="#fff" stroke="none">A</text><text x="34.5" y="22" font-size="11" font-family="inherit" font-weight="800" text-anchor="middle" fill="#fff" stroke="none">a</text></svg>',
    bg: ["#c7d2fe", "#a5b4fc"],
};

/* ---------- pure logic (exposed via _test) ---------- */
const PROGRESS_KEY = "pairsMemoryCampaign_v1";
const PROGRESS_SCHEMA = 1;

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

const SHAPES = [
    { id: "sun", color: "#fbbf24", body: '<circle cx="24" cy="24" r="13" fill="#fbbf24"/>' },
    { id: "moon", color: "#a5b4fc", body: '<path d="M30 8a16 16 0 1 0 10 28A18 18 0 0 1 30 8z" fill="#a5b4fc"/>' },
    { id: "tri", color: "#34d399", body: '<polygon points="24,9 39,38 9,38" fill="#34d399"/>' },
    { id: "dia", color: "#f472b6", body: '<polygon points="24,8 40,24 24,40 8,24" fill="#f472b6"/>' },
    { id: "star", color: "#facc15", body: '<polygon points="24,7 29,19 42,20 32,29 35,42 24,35 13,42 16,29 6,20 19,19" fill="#facc15"/>' },
    { id: "heart", color: "#f87171", body: '<path d="M24 40C10 30 6 22 6 16a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 6-4 14-18 24z" fill="#f87171"/>' },
    { id: "cross", color: "#60a5fa", body: '<path d="M19 8h10v11h11v10H29v11H19V29H8V19h11z" fill="#60a5fa"/>' },
    { id: "ring", color: "#2dd4bf", body: '<circle cx="24" cy="24" r="14" fill="none" stroke="#2dd4bf" stroke-width="8"/>' },
    { id: "hex", color: "#fb7185", body: '<polygon points="24,7 38,15 38,33 24,41 10,33 10,15" fill="#fb7185"/>' },
    { id: "bolt", color: "#fde047", body: '<polygon points="27,6 14,26 22,26 19,42 35,20 26,20" fill="#fde047"/>' },
    { id: "drop", color: "#38bdf8", body: '<path d="M24 7C24 7 10 22 10 30a14 14 0 1 0 28 0C38 22 24 7 24 7z" fill="#38bdf8"/>' },
    { id: "leaf", color: "#4ade80", body: '<path d="M38 10C26 10 14 18 10 30c-2 6 0 10 4 10 10 0 22-10 24-24 0-3 0-5 0-6z" fill="#4ade80"/>' },
    { id: "clover", color: "#86efac", body: '<path d="M24 14a5 5 0 1 1 5 5 5 5 0 1 1-5 5 5 5 0 1 1-5-5 5 5 0 1 1 5-5zm-2 12h4l2 12h-8z" fill="#86efac"/>' },
    { id: "spade", color: "#c4b5fd", body: '<path d="M24 7C16 14 8 20 8 28a8 8 0 0 0 13 6l-3 7h12l-3-7a8 8 0 0 0 13-6c0-8-8-14-16-21z" fill="#c4b5fd"/>' },
    { id: "club", color: "#a78bfa", body: '<circle cx="24" cy="14" r="6" fill="#a78bfa"/><circle cx="16" cy="24" r="6" fill="#a78bfa"/><circle cx="32" cy="24" r="6" fill="#a78bfa"/><path d="M22 26h4l2 13h-8z" fill="#a78bfa"/>' },
    { id: "note", color: "#f9a8d4", body: '<path d="M34 8v22a5 5 0 1 1-4-4.9V16h-10v14a5 5 0 1 1-4-4.9V10z" fill="#f9a8d4"/>' },
    { id: "cloud", color: "#93c5fd", body: '<path d="M17 37a7 7 0 0 1-1-14 9 9 0 0 1 17-2 7 7 0 0 1 1 14z" fill="#93c5fd"/>' },
    { id: "flame", color: "#fb923c", body: '<path d="M24 6c2 8 10 10 10 20a10 10 0 1 1-20 0c0-6 4-9 6-13 1 4 3 6 5 8 1-4-1-9-1-15z" fill="#fb923c"/>' },
];

/* 100 handcrafted predefined levels: curated grid sizes, move/time budgets, and shuffle seeds. */
const LEVELS = [
    /* 1-10: onboarding - 2x2 to 4x4, generous budgets */
    { id: 1, cols: 2, rows: 2, time: 45, moves: 8, seed: 101 },
    { id: 2, cols: 2, rows: 3, time: 50, moves: 10, seed: 203 },
    { id: 3, cols: 2, rows: 3, time: 45, moves: 9, seed: 307 },
    { id: 4, cols: 4, rows: 3, time: 70, moves: 18, seed: 409 },
    { id: 5, cols: 4, rows: 3, time: 65, moves: 16, seed: 503 },
    { id: 6, cols: 4, rows: 4, time: 95, moves: 32, seed: 601 },
    { id: 7, cols: 4, rows: 4, time: 90, moves: 30, seed: 701 },
    { id: 8, cols: 4, rows: 4, time: 85, moves: 28, seed: 809 },
    { id: 9, cols: 4, rows: 4, time: 80, moves: 26, seed: 907 },
    { id: 10, cols: 4, rows: 4, time: 75, moves: 24, seed: 1009 },
    /* 11-25: 4x4 mastery - tighter budgets and varied layouts */
    { id: 11, cols: 4, rows: 4, time: 75, moves: 23, seed: 1103 },
    { id: 12, cols: 4, rows: 4, time: 72, moves: 22, seed: 1201 },
    { id: 13, cols: 4, rows: 4, time: 70, moves: 22, seed: 1301 },
    { id: 14, cols: 4, rows: 4, time: 68, moves: 21, seed: 1409 },
    { id: 15, cols: 4, rows: 4, time: 66, moves: 20, seed: 1511 },
    { id: 16, cols: 4, rows: 4, time: 65, moves: 20, seed: 1601 },
    { id: 17, cols: 4, rows: 4, time: 64, moves: 19, seed: 1709 },
    { id: 18, cols: 4, rows: 4, time: 62, moves: 19, seed: 1801 },
    { id: 19, cols: 4, rows: 4, time: 60, moves: 18, seed: 1901 },
    { id: 20, cols: 4, rows: 4, time: 60, moves: 18, seed: 2003 },
    { id: 21, cols: 4, rows: 4, time: 58, moves: 17, seed: 2111 },
    { id: 22, cols: 4, rows: 4, time: 56, moves: 17, seed: 2203 },
    { id: 23, cols: 4, rows: 4, time: 55, moves: 16, seed: 2309 },
    { id: 24, cols: 4, rows: 4, time: 54, moves: 16, seed: 2411 },
    { id: 25, cols: 4, rows: 4, time: 52, moves: 15, seed: 2503 },
    /* 26-40: 4x5 / 5x4 - 10 pairs, new shape density */
    { id: 26, cols: 5, rows: 4, time: 110, moves: 34, seed: 2609 },
    { id: 27, cols: 4, rows: 5, time: 105, moves: 32, seed: 2707 },
    { id: 28, cols: 5, rows: 4, time: 100, moves: 31, seed: 2801 },
    { id: 29, cols: 4, rows: 5, time: 98, moves: 30, seed: 2903 },
    { id: 30, cols: 5, rows: 4, time: 95, moves: 29, seed: 3001 },
    { id: 31, cols: 4, rows: 5, time: 92, moves: 28, seed: 3109 },
    { id: 32, cols: 5, rows: 4, time: 90, moves: 27, seed: 3203 },
    { id: 33, cols: 4, rows: 5, time: 88, moves: 27, seed: 3301 },
    { id: 34, cols: 5, rows: 4, time: 86, moves: 26, seed: 3407 },
    { id: 35, cols: 4, rows: 5, time: 84, moves: 25, seed: 3511 },
    { id: 36, cols: 5, rows: 4, time: 82, moves: 25, seed: 3607 },
    { id: 37, cols: 4, rows: 5, time: 80, moves: 24, seed: 3701 },
    { id: 38, cols: 5, rows: 4, time: 78, moves: 24, seed: 3803 },
    { id: 39, cols: 4, rows: 5, time: 76, moves: 23, seed: 3907 },
    { id: 40, cols: 5, rows: 4, time: 75, moves: 23, seed: 4001 },
    /* 41-55: 4x6 / 6x4 - 12 pairs */
    { id: 41, cols: 6, rows: 4, time: 130, moves: 40, seed: 4111 },
    { id: 42, cols: 4, rows: 6, time: 125, moves: 38, seed: 4201 },
    { id: 43, cols: 6, rows: 4, time: 120, moves: 37, seed: 4301 },
    { id: 44, cols: 4, rows: 6, time: 118, moves: 36, seed: 4409 },
    { id: 45, cols: 6, rows: 4, time: 115, moves: 35, seed: 4507 },
    { id: 46, cols: 4, rows: 6, time: 112, moves: 34, seed: 4603 },
    { id: 47, cols: 6, rows: 4, time: 110, moves: 33, seed: 4703 },
    { id: 48, cols: 4, rows: 6, time: 108, moves: 33, seed: 4801 },
    { id: 49, cols: 6, rows: 4, time: 105, moves: 32, seed: 4903 },
    { id: 50, cols: 4, rows: 6, time: 103, moves: 31, seed: 5003 },
    { id: 51, cols: 6, rows: 4, time: 100, moves: 31, seed: 5101 },
    { id: 52, cols: 4, rows: 6, time: 98, moves: 30, seed: 5209 },
    { id: 53, cols: 6, rows: 4, time: 96, moves: 30, seed: 5303 },
    { id: 54, cols: 4, rows: 6, time: 94, moves: 29, seed: 5407 },
    { id: 55, cols: 6, rows: 4, time: 92, moves: 29, seed: 5501 },
    /* 56-70: 5x6 / 6x5 - 15 pairs */
    { id: 56, cols: 6, rows: 5, time: 165, moves: 50, seed: 5623 },
    { id: 57, cols: 5, rows: 6, time: 160, moves: 48, seed: 5701 },
    { id: 58, cols: 6, rows: 5, time: 155, moves: 47, seed: 5801 },
    { id: 59, cols: 5, rows: 6, time: 152, moves: 46, seed: 5903 },
    { id: 60, cols: 6, rows: 5, time: 148, moves: 45, seed: 6007 },
    { id: 61, cols: 5, rows: 6, time: 145, moves: 44, seed: 6101 },
    { id: 62, cols: 6, rows: 5, time: 142, moves: 43, seed: 6203 },
    { id: 63, cols: 5, rows: 6, time: 140, moves: 42, seed: 6301 },
    { id: 64, cols: 6, rows: 5, time: 138, moves: 42, seed: 6421 },
    { id: 65, cols: 5, rows: 6, time: 135, moves: 41, seed: 6521 },
    { id: 66, cols: 6, rows: 5, time: 132, moves: 40, seed: 6607 },
    { id: 67, cols: 5, rows: 6, time: 130, moves: 40, seed: 6701 },
    { id: 68, cols: 6, rows: 5, time: 128, moves: 39, seed: 6803 },
    { id: 69, cols: 5, rows: 6, time: 126, moves: 39, seed: 6907 },
    { id: 70, cols: 6, rows: 5, time: 124, moves: 38, seed: 7001 },
    /* 71-85: 6x6 - 18 pairs, high pressure */
    { id: 71, cols: 6, rows: 6, time: 210, moves: 62, seed: 7103 },
    { id: 72, cols: 6, rows: 6, time: 205, moves: 60, seed: 7207 },
    { id: 73, cols: 6, rows: 6, time: 200, moves: 58, seed: 7307 },
    { id: 74, cols: 6, rows: 6, time: 195, moves: 57, seed: 7411 },
    { id: 75, cols: 6, rows: 6, time: 190, moves: 56, seed: 7507 },
    { id: 76, cols: 6, rows: 6, time: 186, moves: 55, seed: 7603 },
    { id: 77, cols: 6, rows: 6, time: 182, moves: 54, seed: 7703 },
    { id: 78, cols: 6, rows: 6, time: 178, moves: 53, seed: 7817 },
    { id: 79, cols: 6, rows: 6, time: 175, moves: 52, seed: 7901 },
    { id: 80, cols: 6, rows: 6, time: 172, moves: 51, seed: 8009 },
    { id: 81, cols: 6, rows: 6, time: 170, moves: 50, seed: 8101 },
    { id: 82, cols: 6, rows: 6, time: 168, moves: 50, seed: 8209 },
    { id: 83, cols: 6, rows: 6, time: 165, moves: 49, seed: 8311 },
    { id: 84, cols: 6, rows: 6, time: 162, moves: 48, seed: 8419 },
    { id: 85, cols: 6, rows: 6, time: 160, moves: 48, seed: 8513 },
    /* 86-100: 6x6 final gauntlet - tight but fair */
    { id: 86, cols: 6, rows: 6, time: 158, moves: 47, seed: 8609 },
    { id: 87, cols: 6, rows: 6, time: 156, moves: 47, seed: 8707 },
    { id: 88, cols: 6, rows: 6, time: 154, moves: 46, seed: 8803 },
    { id: 89, cols: 6, rows: 6, time: 152, moves: 46, seed: 8923 },
    { id: 90, cols: 6, rows: 6, time: 150, moves: 45, seed: 9001 },
    { id: 91, cols: 6, rows: 6, time: 148, moves: 45, seed: 9103 },
    { id: 92, cols: 6, rows: 6, time: 146, moves: 44, seed: 9203 },
    { id: 93, cols: 6, rows: 6, time: 144, moves: 44, seed: 9311 },
    { id: 94, cols: 6, rows: 6, time: 142, moves: 43, seed: 9413 },
    { id: 95, cols: 6, rows: 6, time: 140, moves: 43, seed: 9511 },
    { id: 96, cols: 6, rows: 6, time: 138, moves: 42, seed: 9613 },
    { id: 97, cols: 6, rows: 6, time: 136, moves: 42, seed: 9719 },
    { id: 98, cols: 6, rows: 6, time: 134, moves: 41, seed: 9811 },
    { id: 99, cols: 6, rows: 6, time: 132, moves: 41, seed: 9901 },
    { id: 100, cols: 6, rows: 6, time: 130, moves: 40, seed: 10007 },
];

function levelPairs(lvl) {
    return Math.floor((lvl.cols * lvl.rows) / 2);
}

function generateLevel(levelNum) {
    /* Endless 101+: deterministic generator, escalating size/pressure but always fair. */
    const n = Math.max(101, levelNum | 0);
    const tier = n - 100;
    const sizes = [[4, 4], [5, 4], [4, 5], [6, 4], [4, 6], [6, 5], [5, 6], [6, 6]];
    const [cols, rows] = sizes[tier % sizes.length];
    const pairs = Math.floor((cols * rows) / 2);
    const extra = Math.floor(tier / sizes.length);
    const moves = Math.max(pairs + 8, Math.round(pairs * 2.4) - Math.min(extra, pairs));
    const time = Math.max(35, Math.round(pairs * 7.5) - extra * 2);
    const seed = ((n * 1103515245 + 12345) >>> 0);
    return { id: n, cols, rows, time, moves, seed, endless: true };
}

function getLevel(levelNum) {
    const n = Math.max(1, levelNum | 0);
    if (n <= LEVELS.length) return { ...LEVELS[n - 1] };
    return generateLevel(n);
}

function makeDeck(pairs, rnd) {
    const deck = [];
    for (let p = 0; p < pairs; p++) { deck.push(p % SHAPES.length); deck.push(p % SHAPES.length); }
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    return deck;
}

function newGame(levelNum) {
    const level = getLevel(levelNum);
    const pairs = levelPairs(level);
    const deck = makeDeck(pairs, rng(level.seed));
    return {
        levelNum: level.id,
        level,
        cols: level.cols,
        rows: level.rows,
        pairs,
        timeLimit: level.time,
        moveLimit: level.moves,
        deck,
        open: [],
        matched: [],
        moves: 0,
        time: 0,
    };
}

function pick(g, idx) {
    if (idx < 0 || idx >= g.deck.length) return { g, ev: { type: "locked" } };
    if (g.matched.indexOf(idx) >= 0 || g.open.indexOf(idx) >= 0) return { g, ev: { type: "already" } };
    if (g.open.length >= 2) return { g, ev: { type: "locked" } };
    const g2 = { ...g, open: g.open.slice(), matched: g.matched.slice() };
    g2.open.push(idx);
    if (g2.open.length < 2) return { g: g2, ev: { type: "flip" } };
    g2.moves = g.moves + 1;
    const a = g2.open[0], b = g2.open[1];
    if (g2.deck[a] === g2.deck[b]) {
        g2.matched = g2.matched.concat(a, b);
        g2.open = [];
        return { g: g2, ev: { type: g2.matched.length === g2.deck.length ? "win" : "match" } };
    }
    return { g: g2, ev: { type: "miss" } };
}

function closeMiss(g) {
    return { ...g, open: [], matched: g.matched.slice() };
}
function isWin(g) { return g.matched.length === g.deck.length; }
function isLose(g) { return !isWin(g) && (g.moves >= g.moveLimit || g.time >= g.timeLimit); }

function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
        if (!raw || raw.schema !== PROGRESS_SCHEMA) return { schema: PROGRESS_SCHEMA, unlocked: 1, best: {} };
        const unlocked = Math.max(1, Math.min(9999, raw.unlocked | 0));
        const best = raw.best && typeof raw.best === "object" ? raw.best : {};
        return { schema: PROGRESS_SCHEMA, unlocked, best };
    } catch {
        return { schema: PROGRESS_SCHEMA, unlocked: 1, best: {} };
    }
}

function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ schema: PROGRESS_SCHEMA, unlocked: p.unlocked | 0, best: p.best || {} })); } catch {}
}

function markLevelComplete(levelNum, moves, time) {
    const p = loadProgress();
    const n = Math.max(1, levelNum | 0);
    if (n >= p.unlocked) p.unlocked = Math.min(9999, n + 1);
    const k = String(n);
    const prev = p.best[k];
    const score = { moves: moves | 0, time: Math.floor(time) };
    if (!prev || score.moves < prev.moves || (score.moves === prev.moves && score.time < prev.time)) p.best[k] = score;
    saveProgress(p);
    return p;
}

export const _test = { PROGRESS_KEY, PROGRESS_SCHEMA, SHAPES, LEVELS, rng, levelPairs, generateLevel, getLevel, makeDeck, newGame, pick, closeMiss, isWin, isLose, loadProgress, saveProgress, markLevelComplete };

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"pairs-memory"), GAME_CSS);
    const { onExit = () => {}, category = META.category } = context;
    const $ = (s, r) => (r || root).querySelector(s);
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

    const ui = createGameShell(root, {
        prefix: "mm",
        boardClass: "mm-board",
        category,
        hud: {
            chips: [
                { key: "level", label: "LEVEL", value: "1" },
                { key: "pairs", label: "PAIRS", value: "0/2" },
                { key: "moves", label: "MOVES", value: "0/8" },
                { key: "time", label: "TIME", value: "45s" },
            ],
        },
        board: {
            type: "builder",
            build(board) {
                const wrap = document.createElement("div");
                wrap.className = "mm-wrap";
                const grid = document.createElement("div");
                grid.className = "mm-grid";
                grid.dataset.grid = "";
                wrap.append(grid);
                board.append(wrap);
                return { grid };
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeAction: "help-close",
                sections: [
                    { title: "Desktop", items: [
                        "Click a card to flip it, or press <span class=\"gui-kbd\">1</span>-<span class=\"gui-kbd\">9</span>, <span class=\"gui-kbd\">0</span> for cards 1-10.",
                        "Two matching shapes stay open; a mismatch flips back after a short pause.",
                        "<span class=\"gui-kbd\">H</span> help, <span class=\"gui-kbd\">C</span> cheats, <span class=\"gui-kbd\">P</span> pause, <span class=\"gui-kbd\">R</span> restart, <span class=\"gui-kbd\">Esc</span> close panel.",
                    ] },
                    { title: "Mobile", items: [
                        "Tap cards on the board; use HUD buttons for help, cheats, pause, restart, and exit.",
                    ] },
                    { title: "Campaign", items: [
                        "100 handcrafted predefined levels with growing board size and tighter time/move budgets.",
                        "Clear level 100 to unlock endless generated levels from 101+.",
                        "Every two flipped cards cost one move. Find all pairs before time or moves run out.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it",
                primaryAction: "help-close",
            },
            start: {
                title: "Pairs Memory",
                paragraphs: [
                    '<span data-start="desc">100 handcrafted memory levels. Match every pair before time or moves run out.</span>',
                    '<span data-start="meta"></span>',
                ],
                primary: "Start level",
                primaryAction: "start",
            },
            cheat: {
                title: "Cheats",
                closeAction: "cheat-close",
                toggles: [
                    { key: "cheat", value: "peek", label: "Reveal every card" },
                    { key: "cheat", value: "freeze", label: "Freeze the clock" },
                ],
                cardActions: [
                    { key: "cheatact", value: "time", label: "Add 30 seconds" },
                    { key: "cheatact", value: "moves", label: "Reset move counter" },
                    { key: "cheatact", value: "pair", label: "Match one pair" },
                ],
                note: "Toggles apply immediately",
            },
            pause: {
                title: "Paused",
                paragraphs: ["The clock and every pending flip are frozen. Your progress is kept when you resume."],
                primary: "Resume",
                primaryAction: "resume",
            },
            over: {
                title: '<span data-ov="title">Game over</span>',
                paragraphs: ['<span data-ov="reason"></span>', '<span data-ov="progress"></span>'],
                primary: "Play again",
                primaryAction: "start",
            },
        },
    });

    const gridEl = ui.grid || $("[data-grid]");
    const ovTitle = $('[data-ov="title"]');
    const ovReason = $('[data-ov="reason"]');
    const ovProgress = $('[data-ov="progress"]');
    const ovPrimary = ui.overlay("over")?.querySelector('[data-ui-action="start"]');
    const startDesc = $('[data-start="desc"]');
    const startMeta = $('[data-start="meta"]');

    let g = null;
    let progress = loadProgress();
    let currentLevel = Math.max(1, progress.unlocked | 0);
    let running = false, active = true, busy = false;
    let phase = "start"; // start | play | over
    let overReady = false, resultWin = false;
    let paused = false, cheatsOpen = false, helpOpen = true;
    const cheats = { peek: false, freeze: false };
    const cards = [];

    const timers = new Map();
    let timerSeq = 0, pauseAt = 0, isFrozen = false;
    function arm(id) {
        const t = timers.get(id);
        if (!t || t.handle !== null) return;
        t.due = Date.now() + t.ms;
        t.handle = setTimeout(() => { timers.delete(id); t.handle = null; if (active) t.fn(); }, t.ms);
    }
    function after(ms, fn, key) {
        const id = key || ++timerSeq;
        timers.set(id, { due: 0, ms: Math.max(0, ms), fn, handle: null });
        if (!isFrozen) arm(id);
        return id;
    }
    function clearTimers() {
        for (const t of timers.values()) { if (t.handle !== null) clearTimeout(t.handle); }
        timers.clear(); isFrozen = false; pauseAt = 0;
    }
    function freezeTimers() {
        if (isFrozen) return;
        isFrozen = true; pauseAt = Date.now();
        for (const t of timers.values()) {
            if (t.handle !== null) { clearTimeout(t.handle); t.handle = null; t.ms = Math.max(0, t.due - pauseAt); }
        }
    }
    function resumeTimers() {
        if (!isFrozen) return;
        const shift = Date.now() - pauseAt;
        isFrozen = false; pauseAt = 0;
        for (const [id, t] of timers) { t.due += shift; t.ms = Math.max(0, t.due - Date.now()); arm(id); }
    }
    function frozen() { return helpOpen || cheatsOpen || paused; }
    function syncFreeze() { if (frozen()) freezeTimers(); else resumeTimers(); }

    function cardEl(idx) {
        const shape = SHAPES[g.deck[idx]];
        const b = document.createElement("button");
        b.type = "button";
        b.className = "mm-card hidden";
        b.setAttribute("aria-label", "Card " + (idx + 1));
        b.innerHTML =
            '<span class="mm-face mm-back"><svg viewBox="0 0 48 48" width="55%" height="55%" fill="none" stroke="#c7d2fe" stroke-width="4" stroke-linecap="round" aria-hidden="true"><circle cx="24" cy="24" r="8"/><path d="M24 10v-4M24 42v-4M10 24H6M42 24h-4M14 14l-3-3M37 37l3 3M34 14l3-3M11 37l-3 3"/></svg></span>' +
            '<span class="mm-face mm-front"><svg viewBox="0 0 48 48" width="72%" height="72%" aria-hidden="true">' + shape.body + '</svg></span>';
        b.addEventListener("click", () => onCard(idx, b));
        return b;
    }

    function renderGrid() {
        gridEl.innerHTML = "";
        cards.length = 0;
        gridEl.style.gridTemplateColumns = `repeat(${g.cols}, 1fr)`;
        gridEl.style.gridTemplateRows = `repeat(${g.rows}, 1fr)`;
        const wrap = gridEl.parentElement;
        if (wrap) wrap.style.setProperty("--mm-aspect", String(g.cols / g.rows));
        for (let i = 0; i < g.deck.length; i++) {
            const el = cardEl(i);
            cards.push(el);
            gridEl.appendChild(el);
        }
    }

    function syncCard(idx) {
        const el = cards[idx];
        if (!el) return;
        const open = g.open.indexOf(idx) >= 0 || g.matched.indexOf(idx) >= 0;
        el.classList.toggle("hidden", !open && !cheats.peek);
        el.classList.toggle("done", g.matched.indexOf(idx) >= 0);
    }

    function levelLabel(n) { return n > 100 ? `Endless ${n}` : `Level ${n}`; }

    function updateStartOverlay() {
        const lvl = getLevel(currentLevel);
        const pairs = levelPairs(lvl);
        if (startDesc) startDesc.textContent = `${levelLabel(lvl.id)}: match every pair before time or moves run out.`;
        if (startMeta) startMeta.textContent = `${lvl.cols}×${lvl.rows} grid · ${pairs} pairs · ${lvl.moves} moves · ${lvl.time}s${lvl.id > 100 ? " · Endless generator" : ` · ${Math.min(progress.unlocked, 100)}/100 unlocked`}`;
        const startBtn = root.querySelector('[data-ui-action="start"][data-start-primary], .gui-ov[data-ov="start"] [data-ui-action="start"]');
        if (startBtn) startBtn.textContent = lvl.id > 100 ? `Start ${levelLabel(lvl.id)}` : `Start Level ${lvl.id}`;
    }

    function syncUI() {
        const lvl = g ? g.level : getLevel(currentLevel);
        const pairsFound = g ? g.matched.length / 2 : 0;
        const moves = g ? g.moves : 0;
        const timeLeft = g ? Math.max(0, g.timeLimit - Math.floor(g.time)) : (lvl ? lvl.time : 0);
        ui.setChip("level", g ? (g.levelNum > 100 ? `E${g.levelNum}` : String(g.levelNum)) : String(currentLevel));
        ui.setChip("pairs", `${pairsFound}/${lvl ? levelPairs(lvl) : 0}`);
        ui.setChip("moves", `${moves}/${lvl ? lvl.moves : 0}`);
        ui.setChip("time", `${timeLeft}s`);
        for (let i = 0; i < cards.length; i++) syncCard(i);

        updateStartOverlay();

        const ovStart = ui.overlay("start");
        const ovOver = ui.overlay("over");
        if (ovStart) ovStart.hidden = phase !== "start" || helpOpen || cheatsOpen || paused;
        ui.overlay("help").hidden = !helpOpen;
        ui.overlay("cheat").hidden = !cheatsOpen || helpOpen;
        ui.overlay("pause").hidden = !paused || cheatsOpen || helpOpen;
        if (ovOver) ovOver.hidden = phase !== "over" || !overReady || cheatsOpen || helpOpen || paused;

        root.querySelectorAll("[data-cheat]").forEach((btn) => {
            const k = btn.dataset.cheat;
            if (!Object.prototype.hasOwnProperty.call(cheats, k)) return;
            btn.classList.toggle("on", cheats[k]);
            const em = btn.querySelector("em");
            if (em) em.textContent = cheats[k] ? "ON" : "OFF";
        });

        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        ui.setButton("cheats", { active: cheats.peek || cheats.freeze });
        const pbtn = root.querySelector('[data-ui-action="pause"]');
        if (pbtn) pbtn.disabled = phase !== "play" || !running;
    }

    function scheduleTick() { after(1000, onTick, "tick"); }
    function onTick() {
        if (!running || phase !== "play") return;
        if (!cheats.freeze) g.time += 1;
        syncUI();
        if (g.time >= g.timeLimit) {
            finish(false, `Time ran out with ${g.pairs - g.matched.length / 2} pairs still hidden.`);
            return;
        }
        scheduleTick();
    }

    function onCard(idx, el) {
        if (!running || busy || frozen()) return;
        const res = pick(g, idx);
        if (res.ev.type === "already" || res.ev.type === "locked") {
            el.classList.remove("mm-shake");
            void el.offsetWidth;
            el.classList.add("mm-shake");
            return;
        }
        g = res.g;
        syncCard(idx);
        if (res.ev.type === "match" || res.ev.type === "win") {
            g.open.forEach(syncCard);
            if (res.ev.type === "win") finish(true, `All ${g.pairs} pairs found in ${g.moves} moves and ${Math.floor(g.time)}s.`);
        } else if (res.ev.type === "miss") {
            busy = true;
            const missed = g.open.slice();
            after(750, () => {
                g = closeMiss(g);
                missed.forEach(syncCard);
                busy = false;
                if (g.moves >= g.moveLimit) finish(false, `Move budget used up with ${g.pairs - g.matched.length / 2} pairs still hidden.`);
                else syncUI();
            });
        }
        syncUI();
    }

    function finish(win, reason) {
        running = false; phase = "over"; resultWin = win; overReady = false;
        if (win) {
            progress = markLevelComplete(g.levelNum, g.moves, g.time);
            currentLevel = Math.min(9999, g.levelNum + 1);
        }
        const next = getLevel(win ? currentLevel : g.levelNum);
        if (ovTitle) { ovTitle.textContent = win ? (g.levelNum >= 100 ? "Level cleared!" : "Level complete!") : "Level failed"; ovTitle.className = win ? "mgp-win" : "mgp-lose"; ovTitle.style.color = win ? "var(--gui-green)" : "var(--gui-red)"; }
        if (ovReason) ovReason.textContent = reason;
        if (ovProgress) {
            const unlocked = Math.min(progress.unlocked, 100);
            if (win && g.levelNum === 100) ovProgress.textContent = "Level 100 cleared. Endless generator unlocked from level 101+.";
            else if (win) ovProgress.textContent = `${levelLabel(next.id)} ready · ${unlocked}/100 predefined unlocked.`;
            else ovProgress.textContent = `Retry ${levelLabel(g.levelNum)} · ${Math.min(progress.unlocked, 100)}/100 predefined unlocked.`;
        }
        if (ovPrimary) ovPrimary.textContent = win ? (next.id > 100 ? `Start Endless ${next.id}` : `Start Level ${next.id}`) : "Retry level";
        syncUI();
        after(600, () => { overReady = true; syncUI(); });
    }

    function startGame(levelNum) {
        clearTimers();
        const n = Math.max(1, (levelNum == null ? currentLevel : levelNum) | 0);
        currentLevel = n;
        g = newGame(n);
        busy = false; running = true; phase = "play";
        overReady = false; resultWin = false; paused = false; cheatsOpen = false; helpOpen = false;
        renderGrid();
        syncFreeze();
        syncUI();
        scheduleTick();
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatsOpen = false; }
        syncFreeze(); syncUI();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; paused = false; }
        syncFreeze(); syncUI();
    }
    function togglePause(on) {
        if (phase !== "play" || !running) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { helpOpen = false; cheatsOpen = false; }
        syncFreeze(); syncUI();
    }

    function cheatAction(key) {
        if (!g) return;
        if (key === "time") { g.time = Math.max(0, g.time - 30); syncUI(); return; }
        if (key === "moves") { g.moves = 0; syncUI(); return; }
        if (key === "pair" && phase === "play" && running && !busy) {
            for (let a = 0; a < g.deck.length; a++) {
                if (g.matched.indexOf(a) >= 0 || g.open.indexOf(a) >= 0) continue;
                for (let b = a + 1; b < g.deck.length; b++) {
                    if (g.deck[a] !== g.deck[b]) continue;
                    if (g.matched.indexOf(b) >= 0 || g.open.indexOf(b) >= 0) continue;
                    let r = pick(g, a); g = r.g;
                    r = pick(g, b); g = r.g;
                    syncCard(a); syncCard(b); syncUI();
                    if (r.ev.type === "win") finish(true, `All ${g.pairs} pairs matched with a little help.`);
                    return;
                }
            }
        }
    }

    root.addEventListener("click", (e) => {
        if (!active) return;
        const t = e.target?.closest?.bind(e.target);
        if (!t) return;
        if (t('[data-ui-action="help"],[data-help]')) { toggleHelp(); return; }
        if (t('[data-ui-action="help-close"],[data-help-close]')) { toggleHelp(false); return; }
        if (t('[data-ui-action="exit"],[data-exit]')) { onExit(); return; }
        if (t('[data-ui-action="cheats"],[data-cheats]')) { toggleCheats(); return; }
        if (t('[data-ui-action="cheat-close"],[data-cheat-close],[data-close]')) { toggleCheats(false); return; }
        if (t('[data-ui-action="pause"],[data-pause]')) { togglePause(); return; }
        if (t('[data-ui-action="resume"],[data-resume]')) { togglePause(false); return; }
        if (t('[data-ui-action="restart"],[data-restart]')) { startGame(phase === "play" && g ? g.levelNum : currentLevel); return; }
        const sw = e.target.closest("[data-cheat]");
        if (sw) {
            const k = sw.dataset.cheat;
            if (Object.prototype.hasOwnProperty.call(cheats, k)) {
                cheats[k] = !cheats[k];
                sw.classList.toggle("on", cheats[k]);
                const em = sw.querySelector("em"); if (em) em.textContent = cheats[k] ? "ON" : "OFF";
                syncFreeze(); syncUI();
            }
            return;
        }
        const ca = e.target.closest("[data-cheatact]");
        if (ca) { cheatAction(ca.dataset.cheatact); return; }
        const act = e.target.closest("[data-ui-action='start'],[data-act='start']");
        if (act) startGame();
    });

    function onKey(e) {
        if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = e.target?.tagName || "";
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!helpOpen && !paused) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault(); return;
        }
        if (c === "KeyR") { startGame(phase === "play" && g ? g.levelNum : currentLevel); e.preventDefault(); return; }
        if (c === "Enter") {
            if (helpOpen) { toggleHelp(false); e.preventDefault(); return; }
            if (cheatsOpen) { toggleCheats(false); e.preventDefault(); return; }
            if (phase !== "play") { startGame(); e.preventDefault(); return; }
        }
        if (frozen() || !running) return;
        if (/^[0-9]$/.test(e.key || "")) {
            const idx = e.key === "0" ? 9 : Number(e.key) - 1;
            if (idx < cards.length && cards[idx]) onCard(idx, cards[idx]);
            e.preventDefault();
        }
    }

    g = newGame(currentLevel);
    renderGrid();
    syncUI();
    syncFreeze();
    document.addEventListener("keydown", onKey);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"pairs-memory"));
            active = false; running = false;
            document.removeEventListener("keydown", onKey);
            clearTimers();
        },
    };
}
