/* ==== parking-jam.js ==== */
/* Parking Jam - minimalist sliding-block puzzle / turn-based race.
   Format template: export META + mount(root, context).
   Setelah mengubah META, jalankan: node tools/build-games-manifest.mjs */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- parking-jam (.pj-) ---- */
.pj{--pj-ink:#292524;--pj-mut:#78716c;--pj-line:#e7e5e4;--pj-paper:#fafaf9;--pj-card:#fff;--pj-amber:#f59e0b;--pj-soft:#f5f5f4}
.pj .pj-board{position:relative;display:flex;align-items:center;justify-content:center;width:100%;flex:1 1 auto;min-height:min(70dvh,560px);padding:88px 10px 12px;border:0;border-radius:12px;background:var(--pj-paper);overflow:hidden;outline:none;user-select:none;-webkit-user-select:none;box-sizing:border-box}
.pj .pj-board:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.pj .pj-board:focus-visible{outline:3px solid color-mix(in srgb,var(--pj-amber) 45%,transparent);outline-offset:2px}
.pj .pj-svg{display:block;width:min(100%,560px);height:auto;max-width:100%;max-height:100%;aspect-ratio:354/320;background:var(--pj-paper);touch-action:none;cursor:grab}
.pj .pj-grid line{stroke:#eae7e2;stroke-width:1}
.pj .pj-wall{fill:none;stroke:#d6d3d1;stroke-width:3;stroke-linecap:round}
.pj .pj-exit{pointer-events:none}
.pj .pj-car{cursor:grab}
.pj .pj-car.sel .pj-body{stroke:var(--pj-amber);stroke-width:3;filter:drop-shadow(0 0 0 rgba(245,158,11,.0))}
.pj .pj-move{fill:rgba(245,158,11,.18);stroke:var(--pj-amber);stroke-width:2;stroke-dasharray:5 4;cursor:pointer}
.pj .pj-move:hover{fill:rgba(245,158,11,.28)}
.pj .pj-hint{animation:pjPulse 1s ease-in-out infinite}
@keyframes pjPulse{0%,100%{opacity:.35}50%{opacity:1}}
.pj .pj-escape{animation:pjOut .55s ease forwards}
@keyframes pjOut{to{transform:translateX(70px);opacity:0}}
.pj .pj-toast{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);max-width:min(92%,420px);padding:8px 12px;border-radius:10px;background:rgba(41,37,36,.92);color:#fff;font-size:12px;font-weight:600;line-height:1.35;text-align:center;pointer-events:none;z-index:2;box-shadow:0 8px 24px rgba(0,0,0,.18)}
.pj .pj-toast[hidden]{display:none!important}
.pj .pj-stats{display:grid;gap:6px;margin:4px 0 2px}
.pj .pj-stats p{margin:0;color:var(--gui-muted,#78716c);font-size:13px;line-height:1.45}
.pj .pj-res-title{margin:0;font-size:clamp(22px,3vw,30px);line-height:1.1;font-weight:800;color:var(--gui-ink,#292524)}
.pj .pj-res-title.win{color:#16a34a}
.pj .pj-res-title.lose{color:#dc2626}
.pj .pj-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
.pj .pj-link{appearance:none;border:0;background:none;color:var(--gui-muted,#78716c);font:inherit;font-size:11.5px;cursor:pointer;padding:0;text-decoration:underline}
.pj .gui-info .gui-chip{white-space:nowrap}
.pj .pj-turn-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#a8a29e;margin-right:4px;vertical-align:middle}
.pj .pj-turn-dot.live{background:#16a34a;box-shadow:0 0 0 3px rgba(22,163,74,.18)}
.pj .gui-pad[data-el="pad"]{display:grid;gap:8px;justify-items:center;padding:10px;border:1px solid var(--gui-line,#e7e5e4);border-radius:14px;background:var(--gui-surface,#fff)}
.pj .gui-pad[data-el="pad"][hidden]{display:none!important}
.pj .gui-pad[data-el="pad"] button{appearance:none;border:1px solid var(--gui-line,#d6d3d1);background:var(--gui-surface-soft,#f5f5f4);color:var(--gui-ink,#292524);border-radius:10px;min-width:52px;min-height:44px;padding:8px 12px;font:inherit;font-weight:700;cursor:pointer}
.pj .gui-pad[data-el="pad"] button:hover{background:#eceae7}
.pj .gui-pad[data-el="pad"] button:disabled{opacity:.45;cursor:not-allowed}
.pj .gui-pad[data-el="pad"] button svg{display:block;width:18px;height:18px;pointer-events:none}
.pj .gui-pad[data-el="pad"] .pj-pad-mid{display:grid;grid-template-columns:repeat(3,minmax(52px,1fr));gap:8px}
.pj .gui-pad[data-el="pad"] .wide{width:min(100%,220px)}
@media (max-width:640px){
.pj .pj-board{padding-top:82px;min-height:min(68dvh,520px)}
.pj .pj-board:has(.gui-ov:not([hidden])){min-height:min(70dvh,600px)}
}
.pj :where(svg,canvas,img){max-width:100%;height:auto}
:root[data-theme="dark"] .pj{--pj-ink:#f5f5f4;--pj-mut:#b8b0a8;--pj-line:#3a352f;--pj-paper:#1c1917;--pj-card:#262220;--pj-amber:#fbbf24;--pj-soft:#292524}
:root[data-theme="dark"] .pj .pj-board{background:#1a1715}
:root[data-theme="dark"] .pj .pj-svg{background:#1c1917}
:root[data-theme="dark"] .pj .pj-grid line{stroke:#3a352f}
:root[data-theme="dark"] .pj .pj-wall{stroke:#57534e}
:root[data-theme="dark"] .pj .pj-exit{stroke:#fbbf24}
:root[data-theme="dark"] .pj .pj-move{fill:rgba(251,191,36,.16);stroke:#fbbf24}
:root[data-theme="dark"] .pj .pj-move:hover{fill:rgba(251,191,36,.26)}
:root[data-theme="dark"] .pj .pj-car text{fill:rgba(255,255,255,.72)}
:root[data-theme="dark"] .pj .pj-car rect:not(.pj-body){fill:rgba(255,255,255,.16)}
:root[data-theme="dark"] .pj .pj-car .pj-body{stroke-opacity:.55}
:root[data-theme="dark"] .pj .pj-car:not(.main) .pj-body{filter:saturate(.82) brightness(.88)}
:root[data-theme="dark"] .pj .pj-car.sel .pj-body{stroke:#fbbf24;stroke-opacity:1;filter:none}
:root[data-theme="dark"] .pj .gui-pad[data-el="pad"]{background:var(--gui-surface,#211d1a);border-color:var(--gui-line,#3a352f)}
:root[data-theme="dark"] .pj .gui-pad[data-el="pad"] button{background:var(--gui-surface-soft,#2b2622);border-color:var(--gui-line,#4a433c);color:var(--gui-ink,#f5f5f4)}
:root[data-theme="dark"] .pj .gui-pad[data-el="pad"] button:hover{background:#332d28}
`;


export const META = {
    id: "parking-jam", // harus sama dengan nama file: parking-jam.js
    name: "Parking Jam",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Slide blocking cars aside and drive the gold car out. 100 handcrafted campaign levels, then endless 101+ generated puzzles.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="16" width="26" height="14" rx="4"/><path d="M10 16l3-6h8l3 6"/><circle cx="11" cy="32" r="3"/><circle cx="23" cy="32" r="3"/><path d="M34 23h8m0 0l-4-4m4 4l-4 4"/></svg>',
    bg: ["#fde68a", "#f59e0b"],
    bestKey: "parkingJamCampaign_v1_best",
};

/* ================= pure rules (no DOM) ================= */
const N = 6;
const EXIT_ROW = 2;
const MOVE_CAP = 120; // kept for _test compatibility
const CAMPAIGN_LEVELS = 100;
const STORAGE_KEY = "parkingJamCampaign_v1";
const PROGRESS_SCHEMA = 1;
const DIFFS = {
    easy: { label: "Easy", cars: 6, par: 3 },
    classic: { label: "Classic", cars: 8, par: 5 },
    hard: { label: "Hard", cars: 9, par: 8 },
};
const rnd = (n) => Math.floor(Math.random() * n);
const inB = (v, len) => v >= 0 && v + len <= N;

function cellsOf(c) {
    const out = [];
    for (let k = 0; k < c.len; k++) out.push(c.horiz ? [c.x + k, c.y] : [c.x, c.y + k]);
    return out;
}
function occupied(cars, skipId) {
    const set = new Set();
    for (const c of cars) {
        if (c.id === skipId) continue;
        for (const [x, y] of cellsOf(c)) set.add(x + "," + y);
    }
    return set;
}
/* every single-slide destination (multi-cell slide counts as one move) */
function legalMoves(cars) {
    const out = [];
    for (const c of cars) {
        const occ = occupied(cars, c.id);
        for (const dir of [-1, 1]) {
            for (let step = 1; step < N; step++) {
                const nx = c.x + (c.horiz ? dir * step : 0);
                const ny = c.y + (c.horiz ? 0 : dir * step);
                if (!inB(nx, c.horiz ? c.len : 1) || !inB(ny, c.horiz ? 1 : c.len)) break;
                const mx = c.horiz ? (dir > 0 ? c.x + c.len - 1 + step : c.x - step) : c.x;
                const my = c.horiz ? c.y : dir > 0 ? c.y + c.len - 1 + step : c.y - step;
                if (occ.has(mx + "," + my)) break;
                out.push({ id: c.id, x: nx, y: ny });
            }
        }
    }
    return out;
}
function applyMove(cars, id, x, y) {
    return cars.map((c) => (c.id === id ? { ...c, x, y } : c));
}
function isSolved(cars) {
    const main = cars.find((c) => c.main);
    return !!main && main.x + main.len >= N;
}
const keyOf = (cars) => cars.map((c) => c.x + "," + c.y).join(";");

/* BFS: { par, move } - par = min slides, move = first slide of an optimal line.
   Bounded nodes/depth so it never blocks the UI for long. */
function solveInfo(cars, maxNodes = 12000, maxDepth = 24) {
    const start = cars.map((c) => ({ ...c }));
    if (isSolved(start)) return { par: 0, move: null };
    const seen = new Set([keyOf(start)]);
    let frontier = [{ cars: start, first: null }];
    for (let depth = 1; depth <= maxDepth; depth++) {
        const next = [];
        for (const node of frontier) {
            for (const mv of legalMoves(node.cars)) {
                const ns = applyMove(node.cars, mv.id, mv.x, mv.y);
                const first = node.first || mv;
                if (isSolved(ns)) return { par: depth, move: first };
                const k = keyOf(ns);
                if (seen.has(k)) continue;
                seen.add(k);
                if (seen.size >= maxNodes) return { par: -1, move: null };
                next.push({ cars: ns, first });
            }
        }
        frontier = next;
        if (!frontier.length) break;
    }
    return { par: -1, move: null };
}
function blockersAhead(cars) {
    const m = cars.find((c) => c.main);
    if (!m) return 0;
    return cars.filter(
        (c) => !c.main && !c.horiz && c.x > m.x && c.y <= EXIT_ROW && c.y + c.len > EXIT_ROW
    ).length;
}

/* Seeded RNG for deterministic 101+ endless generation. */
function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

/* Random deal, guaranteed solvable: every candidate is verified by the BFS.
   Time-budgeted so mount() always paints fast (fixes the "game not showing"). */
function generate(diff = "classic", rng = Math.random) {
    const cfg = DIFFS[diff] || DIFFS.classic;
    const t0 = Date.now();
    let best = null;
    for (let attempt = 0; attempt < 60; attempt++) {
        if (attempt > 0 && Date.now() - t0 > 900) break;
        const needPar = attempt < 36 ? cfg.par : Math.max(2, cfg.par - 3);
        const cars = [{ id: 0, x: Math.floor(rng() * 3), y: EXIT_ROW, len: 2, horiz: true, main: true }];
        const target = cfg.cars + Math.floor(rng() * 2);
        let guard = 0;
        while (cars.length < target && guard++ < 260) {
            const horiz = rng() < 0.5;
            const len = rng() < 0.62 ? 2 : 3;
            const x = Math.floor(rng() * (horiz ? N - len + 1 : N));
            const y = Math.floor(rng() * (horiz ? N : N - len + 1));
            /* a horizontal car in the exit lane can never clear it -> skip early */
            if (horiz && y === EXIT_ROW) continue;
            const cand = { id: cars.length, x, y, len, horiz, main: false };
            const occ = occupied(cars, -1);
            if (cellsOf(cand).every(([cx, cy]) => !occ.has(cx + "," + cy))) cars.push(cand);
        }
        if (blockersAhead(cars) === 0) continue; // trivial deal, skip the BFS
        const info = solveInfo(cars, diff === "hard" ? 16000 : 12000, diff === "hard" ? 26 : 22);
        if (info.par >= needPar) return { cars, par: info.par };
        if (info.par >= 1 && (!best || info.par > best.par)) best = { cars, par: info.par };
    }
    if (best) return best;
    /* fallback (fixed: blocker no longer overlaps the gold car) */
    const fb = [
        { id: 0, x: 0, y: EXIT_ROW, len: 2, horiz: true, main: true },
        { id: 1, x: 2, y: 0, len: 3, horiz: false, main: false },
    ];
    return { cars: fb, par: Math.max(1, solveInfo(fb).par) };
}

/* 101+ endless: deterministic by level number, solvable BFS-validated. */
function generateEndless(levelNum) {
    const n = Math.max(101, Math.floor(levelNum));
    const k = n - CAMPAIGN_LEVELS;
    const rng = makeRng(0x504a0000 ^ (n * 2654435761 >>> 0));
    // Escalate difficulty gradually after 100.
    const diff = k < 20 ? "classic" : k < 60 ? "hard" : "hard";
    const base = DIFFS[diff] || DIFFS.hard;
    const cfg = { label: base.label, cars: Math.min(11, base.cars + Math.floor(k / 25)), par: Math.min(28, base.par + Math.floor(k / 8)) };
    const t0 = Date.now();
    let best = null;
    for (let attempt = 0; attempt < 80; attempt++) {
        if (attempt > 0 && Date.now() - t0 > 1200) break;
        const needPar = attempt < 50 ? cfg.par : Math.max(2, cfg.par - Math.floor(attempt / 10));
        const cars = [{ id: 0, x: Math.floor(rng() * 3), y: EXIT_ROW, len: 2, horiz: true, main: true }];
        const target = Math.min(12, cfg.cars + Math.floor(rng() * 2));
        let guard = 0;
        while (cars.length < target && guard++ < 300) {
            const horiz = rng() < 0.5;
            const len = rng() < 0.58 ? 2 : 3;
            const x = Math.floor(rng() * (horiz ? N - len + 1 : N));
            const y = Math.floor(rng() * (horiz ? N : N - len + 1));
            if (horiz && y === EXIT_ROW) continue;
            const cand = { id: cars.length, x, y, len, horiz, main: false };
            const occ = occupied(cars, -1);
            if (cellsOf(cand).every(([cx, cy]) => !occ.has(cx + "," + cy))) cars.push(cand);
        }
        if (blockersAhead(cars) === 0) continue;
        const info = solveInfo(cars, 18000, 30);
        if (info.par >= needPar) return { cars, par: info.par };
        if (info.par >= 1 && (!best || info.par > best.par)) best = { cars, par: info.par };
    }
    if (best) return best;
    const fb = [
        { id: 0, x: 0, y: EXIT_ROW, len: 2, horiz: true, main: true },
        { id: 1, x: 2, y: 0, len: 3, horiz: false, main: false },
    ];
    return { cars: fb, par: Math.max(1, solveInfo(fb).par) };
}

function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestByLevel: {} };
}
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        const unlocked = Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1)));
        const bestByLevel = raw.bestByLevel && typeof raw.bestByLevel === "object" ? raw.bestByLevel : {};
        return { schema: PROGRESS_SCHEMA, unlocked, bestByLevel };
    } catch {
        return freshProgress();
    }
}
function saveProgress(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch { }
}

const LEVELS = [
  { id: 1, par: 2, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:0,len:3,horiz:false}] },
  { id: 2, par: 2, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:1,len:2,horiz:false},{id:2,x:4,y:0,len:2,horiz:false}] },
  { id: 3, par: 2, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:1,len:2,horiz:false},{id:2,x:0,y:0,len:2,horiz:true}] },
  { id: 4, par: 2, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:1,len:3,horiz:false},{id:2,x:3,y:4,len:2,horiz:true}] },
  { id: 5, par: 2, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:0,len:2,horiz:false},{id:2,x:3,y:2,len:3,horiz:false},{id:3,x:0,y:4,len:2,horiz:true}] },
  { id: 6, par: 2, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:0,len:3,horiz:false},{id:2,x:0,y:3,len:2,horiz:true},{id:3,x:4,y:3,len:2,horiz:false}] },
  { id: 7, par: 3, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:2,len:2,horiz:false},{id:2,x:3,y:0,len:2,horiz:false},{id:3,x:4,y:2,len:2,horiz:false},{id:4,x:0,y:0,len:2,horiz:true}] },
  { id: 8, par: 2, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:1,len:2,horiz:false},{id:2,x:3,y:3,len:3,horiz:false},{id:3,x:4,y:0,len:2,horiz:false},{id:4,x:0,y:5,len:3,horiz:true}] },
  { id: 9, par: 2, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:2,len:2,horiz:false},{id:2,x:4,y:0,len:2,horiz:false},{id:3,x:0,y:0,len:3,horiz:true},{id:4,x:2,y:4,len:2,horiz:true}] },
  { id: 10, par: 3, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:0,len:3,horiz:false},{id:2,x:3,y:1,len:2,horiz:false},{id:3,x:4,y:3,len:3,horiz:false},{id:4,x:0,y:4,len:2,horiz:true}] },
  { id: 11, par: 3, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:2,len:2,horiz:false},{id:2,x:3,y:0,len:2,horiz:false},{id:3,x:4,y:1,len:3,horiz:false},{id:4,x:0,y:0,len:2,horiz:true},{id:5,x:1,y:4,len:2,horiz:false}] },
  { id: 12, par: 2, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:1,len:3,horiz:false},{id:2,x:4,y:0,len:2,horiz:false},{id:3,x:0,y:1,len:2,horiz:false},{id:4,x:0,y:4,len:3,horiz:true},{id:5,x:4,y:4,len:2,horiz:false}] },
  { id: 13, par: 3, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:0,len:2,horiz:false},{id:2,x:3,y:2,len:2,horiz:false},{id:3,x:4,y:0,len:3,horiz:false},{id:4,x:0,y:3,len:2,horiz:true},{id:5,x:2,y:4,len:2,horiz:true}] },
  { id: 14, par: 2, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:4,y:1,len:2,horiz:false},{id:2,x:3,y:4,len:2,horiz:false},{id:3,x:0,y:0,len:2,horiz:true}] },
  { id: 15, par: 2, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:0,len:2,horiz:false},{id:2,x:4,y:2,len:3,horiz:false},{id:3,x:0,y:0,len:2,horiz:false},{id:4,x:1,y:4,len:2,horiz:true},{id:5,x:0,y:5,len:2,horiz:true}] },
  { id: 16, par: 3, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:2,len:3,horiz:false},{id:2,x:3,y:0,len:2,horiz:false},{id:3,x:4,y:1,len:2,horiz:false},{id:4,x:5,y:3,len:3,horiz:false},{id:5,x:0,y:0,len:2,horiz:true}] },
  { id: 17, par: 2, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:0,len:2,horiz:false},{id:2,x:3,y:1,len:3,horiz:false},{id:3,x:4,y:0,len:2,horiz:false},{id:4,x:1,y:4,len:2,horiz:true},{id:5,x:4,y:4,len:2,horiz:false},{id:6,x:0,y:5,len:2,horiz:true}] },
  { id: 18, par: 3, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:2,len:2,horiz:false},{id:2,x:4,y:0,len:2,horiz:false},{id:3,x:5,y:1,len:3,horiz:false},{id:4,x:0,y:0,len:3,horiz:true},{id:5,x:0,y:4,len:2,horiz:false},{id:6,x:2,y:5,len:3,horiz:true}] },
  { id: 19, par: 3, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:1,len:2,horiz:false},{id:2,x:3,y:3,len:3,horiz:false},{id:3,x:4,y:0,len:2,horiz:false},{id:4,x:5,y:2,len:2,horiz:false},{id:5,x:0,y:4,len:2,horiz:true},{id:6,x:0,y:0,len:2,horiz:true}] },
  { id: 20, par: 5, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:0,len:3,horiz:false},{id:2,x:3,y:3,len:2,horiz:false},{id:3,x:4,y:1,len:2,horiz:false},{id:4,x:5,y:0,len:3,horiz:false},{id:5,x:0,y:3,len:2,horiz:false},{id:6,x:4,y:5,len:2,horiz:true}] },
  { id: 21, par: 4, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:0,len:2,horiz:false},{id:2,x:4,y:2,len:2,horiz:false},{id:3,x:5,y:0,len:3,horiz:false},{id:4,x:0,y:1,len:2,horiz:false},{id:5,x:0,y:4,len:3,horiz:true},{id:6,x:4,y:4,len:2,horiz:true}] },
  { id: 22, par: 5, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:2,len:2,horiz:false},{id:2,x:3,y:0,len:3,horiz:false},{id:3,x:4,y:3,len:2,horiz:false},{id:4,x:5,y:1,len:2,horiz:false},{id:5,x:0,y:0,len:2,horiz:true},{id:6,x:0,y:4,len:2,horiz:false},{id:7,x:2,y:5,len:2,horiz:true}] },
  { id: 23, par: 3, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:0,len:2,horiz:false},{id:2,x:3,y:2,len:3,horiz:false},{id:3,x:4,y:0,len:2,horiz:false},{id:4,x:5,y:2,len:2,horiz:false},{id:5,x:0,y:3,len:2,horiz:true},{id:6,x:1,y:4,len:2,horiz:false},{id:7,x:4,y:5,len:2,horiz:true}] },
  { id: 24, par: 2, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:1,len:2,horiz:false},{id:2,x:4,y:3,len:3,horiz:false},{id:3,x:5,y:0,len:2,horiz:false},{id:4,x:0,y:0,len:3,horiz:true},{id:5,x:0,y:3,len:2,horiz:false},{id:6,x:1,y:5,len:3,horiz:true}] },
  { id: 25, par: 4, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:1,len:3,horiz:false},{id:2,x:3,y:0,len:2,horiz:false},{id:3,x:4,y:2,len:2,horiz:false},{id:4,x:5,y:0,len:3,horiz:false},{id:5,x:0,y:4,len:2,horiz:true},{id:6,x:3,y:4,len:2,horiz:true},{id:7,x:0,y:0,len:2,horiz:true}] },
  { id: 26, par: 3, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:2,len:2,horiz:false},{id:2,x:3,y:0,len:2,horiz:false},{id:3,x:4,y:1,len:3,horiz:false},{id:4,x:5,y:4,len:2,horiz:false},{id:5,x:0,y:0,len:2,horiz:false},{id:6,x:1,y:4,len:3,horiz:true},{id:7,x:0,y:5,len:2,horiz:true}] },
  { id: 27, par: 3, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:0,len:3,horiz:false},{id:2,x:4,y:3,len:2,horiz:false},{id:3,x:5,y:1,len:2,horiz:false},{id:4,x:0,y:0,len:2,horiz:true},{id:5,x:0,y:3,len:2,horiz:false},{id:6,x:1,y:4,len:2,horiz:true},{id:7,x:4,y:5,len:2,horiz:true}] },
  { id: 28, par: 4, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:0,len:2,horiz:false},{id:2,x:3,y:2,len:2,horiz:false},{id:3,x:4,y:0,len:3,horiz:false},{id:4,x:5,y:3,len:2,horiz:false},{id:5,x:0,y:4,len:3,horiz:true},{id:6,x:1,y:0,len:2,horiz:false},{id:7,x:4,y:5,len:2,horiz:true}] },
  { id: 29, par: 3, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:1,len:2,horiz:false},{id:2,x:3,y:3,len:3,horiz:false},{id:3,x:4,y:0,len:2,horiz:false},{id:4,x:5,y:1,len:2,horiz:false},{id:5,x:0,y:0,len:2,horiz:true},{id:6,x:0,y:3,len:2,horiz:false},{id:7,x:1,y:5,len:2,horiz:true},{id:8,x:4,y:4,len:2,horiz:true}] },
  { id: 30, par: 4, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:2,len:2,horiz:false},{id:2,x:4,y:0,len:3,horiz:false},{id:3,x:5,y:3,len:2,horiz:false},{id:4,x:0,y:0,len:3,horiz:true},{id:5,x:0,y:3,len:2,horiz:false},{id:6,x:1,y:4,len:2,horiz:true},{id:7,x:4,y:5,len:2,horiz:true},{id:8,x:0,y:5,len:2,horiz:true}] },
  { id: 31, par: 4, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:4,len:2,horiz:false},{id:2,x:5,y:2,len:2,horiz:false},{id:3,x:2,y:4,len:2,horiz:true},{id:4,x:3,y:1,len:3,horiz:false}] },
  { id: 32, par: 4, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:2,len:2,horiz:false},{id:2,x:3,y:0,len:2,horiz:false},{id:3,x:4,y:1,len:3,horiz:false},{id:4,x:5,y:0,len:2,horiz:false},{id:5,x:0,y:0,len:2,horiz:true},{id:6,x:0,y:3,len:2,horiz:false},{id:7,x:1,y:4,len:2,horiz:true},{id:8,x:3,y:5,len:3,horiz:true}] },
  { id: 33, par: 4, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:4,y:1,len:2,horiz:false},{id:2,x:5,y:2,len:2,horiz:false},{id:3,x:1,y:1,len:2,horiz:true},{id:4,x:3,y:1,len:2,horiz:false}] },
  { id: 34, par: 6, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:1,len:2,horiz:false},{id:2,x:3,y:3,len:2,horiz:false},{id:3,x:4,y:0,len:3,horiz:false},{id:4,x:5,y:3,len:3,horiz:false},{id:5,x:0,y:0,len:2,horiz:true},{id:6,x:0,y:4,len:2,horiz:false},{id:7,x:1,y:5,len:2,horiz:true},{id:8,x:3,y:5,len:2,horiz:true}] },
  { id: 35, par: 5, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:1,len:2,horiz:true},{id:2,x:2,y:1,len:3,horiz:false},{id:3,x:3,y:1,len:3,horiz:true},{id:4,x:2,y:4,len:3,horiz:true},{id:5,x:5,y:2,len:2,horiz:false}] },
  { id: 36, par: 3, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:1,len:3,horiz:false},{id:2,x:4,y:0,len:2,horiz:false},{id:3,x:5,y:2,len:2,horiz:false},{id:4,x:0,y:0,len:3,horiz:true},{id:5,x:0,y:3,len:2,horiz:false},{id:6,x:1,y:4,len:2,horiz:true},{id:7,x:4,y:4,len:2,horiz:false},{id:8,x:0,y:5,len:2,horiz:true}] },
  { id: 37, par: 5, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:5,len:3,horiz:true},{id:2,x:3,y:2,len:2,horiz:false},{id:3,x:1,y:4,len:2,horiz:false},{id:4,x:4,y:1,len:3,horiz:false},{id:5,x:1,y:1,len:3,horiz:true}] },
  { id: 38, par: 5, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:4,y:1,len:3,horiz:false},{id:2,x:0,y:3,len:2,horiz:false},{id:3,x:2,y:2,len:2,horiz:false},{id:4,x:3,y:2,len:3,horiz:false},{id:5,x:4,y:5,len:2,horiz:true}] },
  { id: 39, par: 3, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:2,len:2,horiz:false},{id:2,x:4,y:0,len:2,horiz:false},{id:3,x:5,y:1,len:3,horiz:false},{id:4,x:0,y:0,len:3,horiz:true},{id:5,x:0,y:3,len:2,horiz:false},{id:6,x:1,y:4,len:2,horiz:true},{id:7,x:3,y:4,len:2,horiz:false},{id:8,x:0,y:5,len:3,horiz:true}] },
  { id: 40, par: 5, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:1,y:0,len:2,horiz:true},{id:2,x:3,y:0,len:3,horiz:false},{id:3,x:2,y:4,len:3,horiz:true},{id:4,x:4,y:1,len:3,horiz:false},{id:5,x:0,y:4,len:2,horiz:false}] },
  { id: 41, par: 5, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:5,y:2,len:2,horiz:false},{id:2,x:3,y:2,len:2,horiz:false},{id:3,x:5,y:0,len:2,horiz:false},{id:4,x:4,y:2,len:2,horiz:false},{id:5,x:4,y:4,len:2,horiz:true}] },
  { id: 42, par: 3, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:0,len:3,horiz:false},{id:2,x:4,y:3,len:2,horiz:false},{id:3,x:5,y:1,len:2,horiz:false},{id:4,x:0,y:0,len:2,horiz:true},{id:5,x:0,y:3,len:2,horiz:false},{id:6,x:1,y:4,len:2,horiz:true},{id:7,x:2,y:0,len:2,horiz:false},{id:8,x:4,y:5,len:2,horiz:true},{id:9,x:0,y:5,len:2,horiz:true}] },
  { id: 43, par: 9, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:1,y:3,len:2,horiz:false},{id:2,x:3,y:4,len:2,horiz:false},{id:3,x:4,y:4,len:2,horiz:true},{id:4,x:3,y:1,len:2,horiz:false},{id:5,x:4,y:1,len:3,horiz:false}] },
  { id: 44, par: 3, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:0,len:2,horiz:false},{id:2,x:3,y:2,len:2,horiz:false},{id:3,x:4,y:0,len:3,horiz:false},{id:4,x:5,y:3,len:3,horiz:false},{id:5,x:0,y:3,len:2,horiz:true},{id:6,x:0,y:0,len:2,horiz:false},{id:7,x:1,y:4,len:2,horiz:true},{id:8,x:3,y:4,len:2,horiz:false},{id:9,x:0,y:5,len:2,horiz:true}] },
  { id: 45, par: 6, cars: [{id:0,x:2,y:2,len:2,horiz:true,main:true},{id:1,x:5,y:1,len:3,horiz:false},{id:2,x:3,y:4,len:2,horiz:true},{id:3,x:2,y:3,len:2,horiz:false},{id:4,x:1,y:0,len:2,horiz:false},{id:5,x:4,y:1,len:3,horiz:false}] },
  { id: 46, par: 6, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:4,y:3,len:2,horiz:false},{id:2,x:3,y:0,len:3,horiz:false},{id:3,x:1,y:4,len:3,horiz:true},{id:4,x:5,y:2,len:2,horiz:false},{id:5,x:0,y:4,len:2,horiz:false}] },
  { id: 47, par: 6, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:1,y:3,len:2,horiz:true},{id:2,x:4,y:5,len:2,horiz:true},{id:3,x:2,y:1,len:2,horiz:false},{id:4,x:3,y:3,len:3,horiz:true},{id:5,x:5,y:0,len:3,horiz:false}] },
  { id: 48, par: 6, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:4,y:1,len:3,horiz:false},{id:2,x:2,y:4,len:2,horiz:false},{id:3,x:3,y:1,len:3,horiz:false},{id:4,x:1,y:3,len:2,horiz:true},{id:5,x:3,y:5,len:3,horiz:true}] },
  { id: 49, par: 6, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:4,y:1,len:2,horiz:false},{id:2,x:3,y:0,len:3,horiz:false},{id:3,x:1,y:3,len:3,horiz:true},{id:4,x:3,y:4,len:3,horiz:true},{id:5,x:1,y:5,len:3,horiz:true}] },
  { id: 50, par: 4, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:2,len:2,horiz:false},{id:2,x:3,y:0,len:2,horiz:false},{id:3,x:4,y:1,len:3,horiz:false},{id:4,x:5,y:0,len:2,horiz:false},{id:5,x:0,y:0,len:2,horiz:true},{id:6,x:0,y:4,len:2,horiz:false},{id:7,x:1,y:5,len:3,horiz:true},{id:8,x:4,y:4,len:2,horiz:true},{id:9,x:1,y:3,len:2,horiz:false}] },
  { id: 51, par: 7, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:0,len:2,horiz:false},{id:2,x:3,y:4,len:2,horiz:false},{id:3,x:3,y:1,len:2,horiz:false},{id:4,x:2,y:1,len:3,horiz:false},{id:5,x:1,y:5,len:2,horiz:true},{id:6,x:2,y:0,len:3,horiz:true}] },
  { id: 52, par: 7, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:5,y:1,len:3,horiz:false},{id:2,x:1,y:3,len:2,horiz:false},{id:3,x:3,y:4,len:3,horiz:true},{id:4,x:2,y:2,len:2,horiz:false},{id:5,x:0,y:0,len:2,horiz:true},{id:6,x:4,y:1,len:3,horiz:false}] },
  { id: 53, par: 7, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:1,len:3,horiz:false},{id:2,x:5,y:2,len:2,horiz:false},{id:3,x:3,y:4,len:3,horiz:true},{id:4,x:1,y:0,len:2,horiz:false},{id:5,x:4,y:1,len:2,horiz:false},{id:6,x:2,y:3,len:2,horiz:false}] },
  { id: 54, par: 7, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:4,len:2,horiz:true},{id:2,x:2,y:0,len:3,horiz:true},{id:3,x:2,y:1,len:2,horiz:false},{id:4,x:4,y:2,len:2,horiz:false},{id:5,x:2,y:3,len:2,horiz:false},{id:6,x:3,y:1,len:2,horiz:true}] },
  { id: 55, par: 7, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:1,y:3,len:3,horiz:false},{id:2,x:5,y:0,len:3,horiz:false},{id:3,x:3,y:4,len:3,horiz:true},{id:4,x:2,y:4,len:2,horiz:false},{id:5,x:2,y:1,len:2,horiz:true},{id:6,x:2,y:2,len:2,horiz:false}] },
  { id: 56, par: 8, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:3,len:2,horiz:false},{id:2,x:1,y:4,len:3,horiz:true},{id:3,x:5,y:1,len:3,horiz:false},{id:4,x:4,y:4,len:2,horiz:true},{id:5,x:3,y:0,len:2,horiz:true},{id:6,x:3,y:1,len:2,horiz:false}] },
  { id: 57, par: 7, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:2,len:3,horiz:false},{id:2,x:2,y:3,len:2,horiz:false},{id:3,x:4,y:0,len:3,horiz:false},{id:4,x:1,y:0,len:2,horiz:true},{id:5,x:4,y:3,len:2,horiz:true},{id:6,x:1,y:3,len:2,horiz:false}] },
  { id: 58, par: 9, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:5,len:3,horiz:true},{id:2,x:1,y:1,len:3,horiz:true},{id:3,x:3,y:4,len:2,horiz:true},{id:4,x:4,y:1,len:3,horiz:false},{id:5,x:1,y:3,len:3,horiz:false},{id:6,x:2,y:2,len:2,horiz:false}] },
  { id: 59, par: 8, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:3,len:2,horiz:true},{id:2,x:2,y:5,len:3,horiz:true},{id:3,x:2,y:0,len:3,horiz:false},{id:4,x:1,y:0,len:2,horiz:false},{id:5,x:5,y:1,len:3,horiz:false},{id:6,x:0,y:4,len:2,horiz:true}] },
  { id: 60, par: 8, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:4,len:2,horiz:false},{id:2,x:3,y:2,len:3,horiz:false},{id:3,x:1,y:5,len:3,horiz:true},{id:4,x:0,y:3,len:3,horiz:true},{id:5,x:4,y:3,len:2,horiz:true},{id:6,x:4,y:1,len:2,horiz:false}] },
  { id: 61, par: 10, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:0,len:2,horiz:false},{id:2,x:1,y:3,len:2,horiz:false},{id:3,x:4,y:5,len:2,horiz:true},{id:4,x:4,y:4,len:2,horiz:true},{id:5,x:4,y:0,len:3,horiz:false},{id:6,x:3,y:2,len:2,horiz:false}] },
  { id: 62, par: 8, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:4,len:2,horiz:false},{id:2,x:5,y:0,len:3,horiz:false},{id:3,x:1,y:3,len:3,horiz:true},{id:4,x:4,y:3,len:2,horiz:false},{id:5,x:0,y:3,len:2,horiz:false},{id:6,x:2,y:0,len:3,horiz:false}] },
  { id: 63, par: 11, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:1,len:3,horiz:false},{id:2,x:5,y:1,len:2,horiz:false},{id:3,x:4,y:2,len:2,horiz:false},{id:4,x:4,y:0,len:2,horiz:false},{id:5,x:3,y:4,len:2,horiz:true},{id:6,x:1,y:4,len:2,horiz:false}] },
  { id: 64, par: 8, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:0,len:3,horiz:true},{id:2,x:2,y:4,len:2,horiz:false},{id:3,x:3,y:4,len:3,horiz:true},{id:4,x:5,y:0,len:3,horiz:false},{id:5,x:1,y:4,len:2,horiz:false},{id:6,x:2,y:1,len:2,horiz:false}] },
  { id: 65, par: 9, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:0,len:3,horiz:false},{id:2,x:5,y:0,len:3,horiz:false},{id:3,x:2,y:3,len:3,horiz:true},{id:4,x:3,y:4,len:3,horiz:true},{id:5,x:2,y:5,len:2,horiz:true},{id:6,x:0,y:4,len:2,horiz:true}] },
  { id: 66, par: 11, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:1,y:3,len:2,horiz:false},{id:2,x:4,y:2,len:2,horiz:false},{id:3,x:3,y:0,len:3,horiz:false},{id:4,x:2,y:4,len:2,horiz:false},{id:5,x:3,y:4,len:2,horiz:true},{id:6,x:4,y:0,len:2,horiz:false}] },
  { id: 67, par: 10, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:0,len:2,horiz:true},{id:2,x:1,y:3,len:3,horiz:false},{id:3,x:5,y:1,len:3,horiz:false},{id:4,x:3,y:2,len:2,horiz:false},{id:5,x:2,y:4,len:3,horiz:true},{id:6,x:2,y:0,len:3,horiz:false},{id:7,x:4,y:5,len:2,horiz:true}] },
  { id: 68, par: 11, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:5,y:1,len:2,horiz:false},{id:2,x:3,y:2,len:2,horiz:false},{id:3,x:5,y:3,len:2,horiz:false},{id:4,x:0,y:1,len:3,horiz:true},{id:5,x:2,y:0,len:2,horiz:true},{id:6,x:2,y:2,len:2,horiz:false},{id:7,x:2,y:4,len:3,horiz:true}] },
  { id: 69, par: 13, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:4,y:0,len:2,horiz:false},{id:2,x:2,y:3,len:2,horiz:true},{id:3,x:5,y:2,len:3,horiz:false},{id:4,x:3,y:5,len:3,horiz:true},{id:5,x:4,y:3,len:2,horiz:false},{id:6,x:3,y:0,len:3,horiz:false},{id:7,x:1,y:3,len:2,horiz:false}] },
  { id: 70, par: 13, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:1,len:2,horiz:false},{id:2,x:0,y:3,len:3,horiz:true},{id:3,x:4,y:0,len:2,horiz:false},{id:4,x:4,y:2,len:3,horiz:false},{id:5,x:0,y:0,len:2,horiz:false},{id:6,x:5,y:3,len:3,horiz:false},{id:7,x:1,y:0,len:2,horiz:true}] },
  { id: 71, par: 11, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:0,len:3,horiz:false},{id:2,x:1,y:3,len:3,horiz:true},{id:3,x:0,y:1,len:2,horiz:false},{id:4,x:2,y:4,len:2,horiz:false},{id:5,x:1,y:1,len:2,horiz:true},{id:6,x:3,y:4,len:2,horiz:true},{id:7,x:4,y:1,len:3,horiz:false}] },
  { id: 72, par: 9, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:5,len:3,horiz:true},{id:2,x:3,y:1,len:2,horiz:false},{id:3,x:2,y:4,len:2,horiz:false},{id:4,x:5,y:2,len:3,horiz:false},{id:5,x:4,y:0,len:2,horiz:false},{id:6,x:0,y:5,len:2,horiz:true},{id:7,x:1,y:3,len:3,horiz:true}] },
  { id: 73, par: 12, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:3,len:3,horiz:true},{id:2,x:3,y:0,len:2,horiz:false},{id:3,x:4,y:1,len:2,horiz:false},{id:4,x:1,y:0,len:2,horiz:true},{id:5,x:0,y:0,len:2,horiz:false},{id:6,x:2,y:1,len:2,horiz:false},{id:7,x:4,y:3,len:2,horiz:true}] },
  { id: 74, par: 9, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:1,y:1,len:2,horiz:true},{id:2,x:3,y:1,len:2,horiz:false},{id:3,x:2,y:4,len:3,horiz:true},{id:4,x:1,y:0,len:2,horiz:true},{id:5,x:4,y:1,len:3,horiz:false},{id:6,x:2,y:2,len:2,horiz:false},{id:7,x:1,y:4,len:2,horiz:false}] },
  { id: 75, par: 12, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:4,len:2,horiz:true},{id:2,x:1,y:3,len:2,horiz:false},{id:3,x:4,y:1,len:3,horiz:false},{id:4,x:3,y:0,len:2,horiz:false},{id:5,x:3,y:2,len:2,horiz:false},{id:6,x:0,y:0,len:2,horiz:false},{id:7,x:2,y:3,len:3,horiz:false}] },
  { id: 76, par: 11, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:5,y:0,len:2,horiz:false},{id:2,x:4,y:2,len:3,horiz:false},{id:3,x:3,y:1,len:3,horiz:false},{id:4,x:2,y:4,len:2,horiz:false},{id:5,x:5,y:2,len:3,horiz:false},{id:6,x:0,y:0,len:3,horiz:true},{id:7,x:2,y:1,len:2,horiz:false}] },
  { id: 77, par: 10, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:1,y:3,len:3,horiz:true},{id:2,x:0,y:0,len:2,horiz:true},{id:3,x:4,y:1,len:3,horiz:false},{id:4,x:3,y:1,len:2,horiz:false},{id:5,x:3,y:5,len:3,horiz:true},{id:6,x:3,y:4,len:3,horiz:true},{id:7,x:1,y:4,len:2,horiz:false}] },
  { id: 78, par: 10, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:1,y:0,len:2,horiz:false},{id:2,x:5,y:4,len:2,horiz:false},{id:3,x:5,y:2,len:2,horiz:false},{id:4,x:4,y:1,len:2,horiz:true},{id:5,x:0,y:2,len:2,horiz:false},{id:6,x:3,y:1,len:2,horiz:false},{id:7,x:3,y:3,len:2,horiz:false}] },
  { id: 79, par: 12, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:1,y:0,len:2,horiz:true},{id:2,x:0,y:3,len:3,horiz:false},{id:3,x:3,y:0,len:2,horiz:false},{id:4,x:3,y:2,len:2,horiz:false},{id:5,x:5,y:1,len:3,horiz:false},{id:6,x:4,y:4,len:2,horiz:true},{id:7,x:1,y:3,len:2,horiz:false}] },
  { id: 80, par: 11, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:2,len:2,horiz:false},{id:2,x:2,y:4,len:3,horiz:true},{id:3,x:4,y:1,len:3,horiz:false},{id:4,x:3,y:1,len:2,horiz:false},{id:5,x:5,y:2,len:3,horiz:false},{id:6,x:0,y:1,len:3,horiz:true},{id:7,x:0,y:4,len:2,horiz:false}] },
  { id: 81, par: 10, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:4,y:0,len:2,horiz:true},{id:2,x:3,y:4,len:3,horiz:true},{id:3,x:2,y:5,len:3,horiz:true},{id:4,x:3,y:2,len:2,horiz:false},{id:5,x:5,y:1,len:3,horiz:false},{id:6,x:2,y:1,len:3,horiz:false},{id:7,x:1,y:4,len:2,horiz:true}] },
  { id: 82, par: 10, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:5,y:2,len:3,horiz:false},{id:2,x:3,y:0,len:3,horiz:true},{id:3,x:1,y:3,len:3,horiz:false},{id:4,x:3,y:2,len:2,horiz:false},{id:5,x:2,y:4,len:3,horiz:true},{id:6,x:0,y:3,len:3,horiz:false},{id:7,x:2,y:0,len:3,horiz:false}] },
  { id: 83, par: 10, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:0,len:2,horiz:true},{id:2,x:3,y:4,len:2,horiz:false},{id:3,x:5,y:2,len:3,horiz:false},{id:4,x:2,y:3,len:3,horiz:true},{id:5,x:2,y:0,len:3,horiz:false},{id:6,x:4,y:1,len:2,horiz:true},{id:7,x:1,y:4,len:2,horiz:true}] },
  { id: 84, par: 11, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:1,y:5,len:2,horiz:true},{id:2,x:2,y:0,len:3,horiz:false},{id:3,x:1,y:4,len:3,horiz:true},{id:4,x:4,y:4,len:2,horiz:false},{id:5,x:0,y:3,len:3,horiz:false},{id:6,x:0,y:0,len:2,horiz:false},{id:7,x:5,y:0,len:3,horiz:false},{id:8,x:4,y:3,len:2,horiz:true}] },
  { id: 85, par: 11, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:3,len:2,horiz:false},{id:2,x:0,y:5,len:3,horiz:true},{id:3,x:4,y:2,len:2,horiz:false},{id:4,x:0,y:1,len:3,horiz:false},{id:5,x:3,y:4,len:3,horiz:true},{id:6,x:0,y:0,len:2,horiz:true},{id:7,x:3,y:0,len:3,horiz:false},{id:8,x:4,y:0,len:2,horiz:true}] },
  { id: 86, par: 12, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:0,len:2,horiz:true},{id:2,x:2,y:0,len:2,horiz:false},{id:3,x:2,y:2,len:2,horiz:false},{id:4,x:5,y:2,len:3,horiz:false},{id:5,x:2,y:4,len:3,horiz:true},{id:6,x:2,y:5,len:2,horiz:true},{id:7,x:3,y:2,len:2,horiz:false},{id:8,x:4,y:5,len:2,horiz:true}] },
  { id: 87, par: 13, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:1,len:3,horiz:false},{id:2,x:2,y:4,len:2,horiz:false},{id:3,x:1,y:0,len:3,horiz:true},{id:4,x:3,y:4,len:3,horiz:true},{id:5,x:1,y:3,len:3,horiz:false},{id:6,x:3,y:3,len:2,horiz:true},{id:7,x:4,y:0,len:3,horiz:false},{id:8,x:5,y:2,len:2,horiz:false}] },
  { id: 88, par: 11, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:3,y:0,len:3,horiz:true},{id:2,x:0,y:4,len:2,horiz:true},{id:3,x:5,y:4,len:2,horiz:false},{id:4,x:2,y:4,len:3,horiz:true},{id:5,x:1,y:5,len:2,horiz:true},{id:6,x:2,y:1,len:3,horiz:false},{id:7,x:5,y:1,len:2,horiz:false},{id:8,x:0,y:0,len:2,horiz:true}] },
  { id: 89, par: 11, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:0,len:2,horiz:false},{id:2,x:5,y:2,len:3,horiz:false},{id:3,x:0,y:3,len:2,horiz:false},{id:4,x:4,y:5,len:2,horiz:true},{id:5,x:2,y:4,len:3,horiz:true},{id:6,x:2,y:5,len:2,horiz:true},{id:7,x:2,y:1,len:3,horiz:false},{id:8,x:4,y:2,len:2,horiz:false}] },
  { id: 90, par: 14, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:3,len:2,horiz:true},{id:2,x:0,y:1,len:3,horiz:true},{id:3,x:4,y:0,len:3,horiz:false},{id:4,x:3,y:0,len:2,horiz:false},{id:5,x:5,y:0,len:3,horiz:false},{id:6,x:3,y:4,len:3,horiz:true},{id:7,x:0,y:4,len:2,horiz:false},{id:8,x:2,y:4,len:2,horiz:false}] },
  { id: 91, par: 11, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:1,len:2,horiz:false},{id:2,x:4,y:3,len:2,horiz:true},{id:3,x:2,y:4,len:2,horiz:true},{id:4,x:0,y:3,len:3,horiz:false},{id:5,x:1,y:3,len:2,horiz:true},{id:6,x:4,y:0,len:2,horiz:false},{id:7,x:3,y:1,len:2,horiz:false},{id:8,x:1,y:0,len:3,horiz:true}] },
  { id: 92, par: 13, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:1,len:2,horiz:false},{id:2,x:2,y:0,len:3,horiz:true},{id:3,x:0,y:3,len:2,horiz:true},{id:4,x:3,y:4,len:2,horiz:true},{id:5,x:5,y:2,len:2,horiz:false},{id:6,x:3,y:1,len:3,horiz:false},{id:7,x:2,y:3,len:2,horiz:false},{id:8,x:5,y:0,len:2,horiz:false}] },
  { id: 93, par: 12, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:2,y:4,len:2,horiz:false},{id:2,x:0,y:4,len:2,horiz:false},{id:3,x:3,y:4,len:2,horiz:true},{id:4,x:1,y:3,len:3,horiz:true},{id:5,x:4,y:0,len:3,horiz:false},{id:6,x:3,y:0,len:3,horiz:false},{id:7,x:5,y:0,len:3,horiz:false},{id:8,x:2,y:0,len:2,horiz:false}] },
  { id: 94, par: 13, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:0,len:3,horiz:true},{id:2,x:4,y:5,len:2,horiz:true},{id:3,x:0,y:4,len:2,horiz:true},{id:4,x:4,y:1,len:3,horiz:false},{id:5,x:5,y:2,len:2,horiz:false},{id:6,x:5,y:0,len:2,horiz:false},{id:7,x:2,y:3,len:3,horiz:false},{id:8,x:2,y:1,len:2,horiz:false}] },
  { id: 95, par: 12, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:4,y:1,len:3,horiz:false},{id:2,x:5,y:0,len:3,horiz:false},{id:3,x:4,y:4,len:2,horiz:true},{id:4,x:2,y:3,len:3,horiz:false},{id:5,x:3,y:2,len:2,horiz:false},{id:6,x:0,y:1,len:2,horiz:false},{id:7,x:0,y:0,len:2,horiz:true},{id:8,x:2,y:0,len:3,horiz:true}] },
  { id: 96, par: 12, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:0,len:3,horiz:false},{id:2,x:4,y:2,len:2,horiz:false},{id:3,x:3,y:4,len:2,horiz:true},{id:4,x:3,y:0,len:2,horiz:true},{id:5,x:0,y:3,len:3,horiz:false},{id:6,x:3,y:1,len:3,horiz:false},{id:7,x:1,y:4,len:2,horiz:false},{id:8,x:5,y:3,len:3,horiz:false}] },
  { id: 97, par: 12, cars: [{id:0,x:2,y:2,len:2,horiz:true,main:true},{id:1,x:5,y:0,len:3,horiz:false},{id:2,x:3,y:4,len:3,horiz:true},{id:3,x:2,y:4,len:2,horiz:false},{id:4,x:1,y:1,len:3,horiz:false},{id:5,x:3,y:0,len:2,horiz:true},{id:6,x:2,y:0,len:2,horiz:false},{id:7,x:4,y:1,len:2,horiz:false},{id:8,x:4,y:5,len:2,horiz:true}] },
  { id: 98, par: 12, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:0,len:2,horiz:false},{id:2,x:2,y:0,len:3,horiz:true},{id:3,x:3,y:4,len:3,horiz:true},{id:4,x:0,y:3,len:3,horiz:true},{id:5,x:4,y:1,len:3,horiz:false},{id:6,x:1,y:4,len:2,horiz:false},{id:7,x:0,y:4,len:2,horiz:false},{id:8,x:3,y:2,len:2,horiz:false}] },
  { id: 99, par: 12, cars: [{id:0,x:0,y:2,len:2,horiz:true,main:true},{id:1,x:4,y:4,len:2,horiz:false},{id:2,x:2,y:1,len:3,horiz:true},{id:3,x:0,y:4,len:2,horiz:false},{id:4,x:4,y:2,len:2,horiz:false},{id:5,x:3,y:3,len:3,horiz:false},{id:6,x:1,y:0,len:2,horiz:false},{id:7,x:2,y:2,len:2,horiz:false},{id:8,x:1,y:4,len:2,horiz:true}] },
  { id: 100, par: 14, cars: [{id:0,x:1,y:2,len:2,horiz:true,main:true},{id:1,x:0,y:5,len:3,horiz:true},{id:2,x:1,y:4,len:3,horiz:true},{id:3,x:0,y:1,len:3,horiz:false},{id:4,x:4,y:1,len:2,horiz:false},{id:5,x:2,y:0,len:2,horiz:false},{id:6,x:4,y:3,len:3,horiz:false},{id:7,x:4,y:0,len:2,horiz:true},{id:8,x:1,y:3,len:2,horiz:true},{id:9,x:3,y:0,len:3,horiz:false}] }
];

function isValidLevel(cars) {
    if (!Array.isArray(cars) || !cars.length) return false;
    const seen = new Set();
    let main = null;
    for (const c of cars) {
        if (!c) return false;
        const len = c.len === 3 ? 3 : 2;
        const horiz = !!c.horiz;
        const x = c.x | 0, y = c.y | 0;
        if (horiz) { if (x < 0 || y < 0 || x + len > N || y >= N) return false; }
        else { if (x < 0 || y < 0 || x >= N || y + len > N) return false; }
        for (const [cx, cy] of cellsOf({ x, y, len, horiz })) {
            const k = cx + "," + cy;
            if (seen.has(k)) return false;
            seen.add(k);
        }
        if (horiz && y === EXIT_ROW && !c.main) return false;
        if (c.main) main = c;
    }
    return !!main && main.horiz && main.y === EXIT_ROW && main.len === 2;
}

function getLevelConfig(n) {
    const levelNum = Math.max(1, Math.floor(n));
    if (levelNum <= CAMPAIGN_LEVELS && LEVELS[levelNum - 1]) {
        const preset = LEVELS[levelNum - 1];
        const cars = preset.cars.map((c) => ({ ...c }));
        if (isValidLevel(cars)) {
            const info = preset.par > 0 ? { par: preset.par } : solveInfo(cars, 20000, 40);
            if (info.par > 0) return { id: levelNum, cars, par: info.par, endless: false };
        }
    }
    const gen = generateEndless(levelNum);
    return { id: levelNum, cars: gen.cars.map((c) => ({ ...c })), par: gen.par, endless: true };
}
function immediateWin(cars) {
    for (const m of legalMoves(cars)) {
        if (isSolved(applyMove(cars, m.id, m.x, m.y))) return m;
    }
    return null;
}
/* Bot: win now > force a zugzwang > safe squeeze (never hand over the exit). */
function botChoose(cars, reps = {}) {
    const moves = legalMoves(cars);
    if (!moves.length) return null;
    const win = immediateWin(cars);
    if (win) return win;
    const scored = moves.map((m) => ({ m, ns: applyMove(cars, m.id, m.x, m.y) }));
    const safe = scored.filter((s) => !immediateWin(s.ns));
    const pool = safe.length ? safe : scored;
    const mainBefore = cars.find((c) => c.main);
    let best = null;
    let bestScore = -Infinity;
    for (const { m, ns } of pool) {
        const replies = legalMoves(ns);
        let oppSafe = 0;
        for (const r of replies) {
            if (!immediateWin(applyMove(ns, r.id, r.x, r.y))) oppSafe++;
        }
        if (safe.length && replies.length && oppSafe === 0) return m; // every reply loses
        const main = ns.find((c) => c.main);
        let score = main.x * 1.4 - blockersAhead(ns) * 2.2 - oppSafe * 1.1 + Math.random() * 2.0;
        if (m.id === mainBefore.id && m.x < mainBefore.x) score -= 2.5;
        if ((reps[keyOf(ns)] || 0) >= 1) score -= 4;
        if (score > bestScore) {
            bestScore = score;
            best = m;
        }
    }
    return best || moves[0];
}

/* ================= mount ================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"parking-jam"), GAME_CSS);
    const { onExit = () => {}, category = META.category } = context;
    let state = null;
    let destroyed = false;
    const offs = [];
    const sub = (fn) => {
        const u = fn();
        if (typeof u === "function") offs.push(u);
    };

    /* ---- local UI state ---- */
    let selected = -1;
    let hint = null;
    let drag = null;
    let helpOpen = true; // show How to play first on entry
    let cheatsOpen = false;
    let paused = false;
    let dismissedResult = "";
    let padOn =
        (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches) ||
        (typeof innerWidth === "number" && innerWidth < 620);
    let toastTimer = 0;
    let toastDue = 0;
    let clockShift = 0;
    let pauseStartedAt = 0;
    const nowMs = () => Date.now() - clockShift;
    let tossMsg = "";
    let progress = loadProgress();
    let levelNum = Math.max(1, Math.min(progress.unlocked || 1, CAMPAIGN_LEVELS + 9999));
    let bestForLevel = 0;
    const levelBest = (n) => {
        const b = progress.bestByLevel && progress.bestByLevel[String(n)];
        return Number.isFinite(b) && b > 0 ? b : 0;
    };
    bestForLevel = levelBest(levelNum);
    try { localStorage.setItem("parkingJamHelpSeen", "1"); } catch (e) { /* blocked */ }

    const kitUI = createGameShell(root, {
        prefix: "pj",
        boardClass: "pj-board",
        category,
        hud: { hiddenChips: ["score", "time"], keys: { level: "level", moves: "moves", best: "best" } },
        info: [
            { raw: "<span class=\"gui-chip\">PAR <b data-hud=\"par\">-</b></span>" },
            { raw: "<span class=\"gui-chip\">CLEARED <b data-hud=\"cleared\">0/100</b></span>" },
            { raw: "<span class=\"gui-chip\" data-hud=\"statuschip\"><span class=\"pj-turn-dot live\" data-hud=\"statusdot\"></span><b data-hud=\"status\">Ready</b></span>" },
        ],
        controls: [
            { label: "Prev", icon: "chevronLeft", attrs: { "data-act": "prev", type: "button" } },
            { label: "Restart", icon: "refresh", attrs: { "data-act": "retry", type: "button" } },
            { label: "Next", icon: "chevronRight", attrs: { "data-act": "next", type: "button" } },
            { label: "Undo", icon: "rotateCcw", attrs: { "data-undo": "", type: "button" } },
            { label: "Pad", attrs: { "data-pad-toggle": "", type: "button" } },
        ],
        board: {
            type: "builder",
            build(board) {
                board.tabIndex = 0;
                board.setAttribute("aria-label", "Parking Jam board");
                board.insertAdjacentHTML(
                    "beforeend",
                    '<svg class="pj-svg" viewBox="0 0 354 320" data-el="svg" role="img" aria-label="Parking Jam board" preserveAspectRatio="xMidYMid meet"></svg>' +
                    '<div class="pj-toast" data-el="toast" hidden></div>'
                );
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close",
                closeAction: "help-close",
                paragraphs: ["Slide the blocking cars aside and drive the gold car out through the exit gap."],
                sections: [
                    {
                        title: "Controls",
                        items: [
                            "<b>Mouse</b> - click a car, then a glowing slot, or drag it along its lane.",
                            "<b>Keyboard</b> - <span class=\"gui-kbd\">Tab</span> pick car, <span class=\"gui-kbd\">Arrows</span>/<span class=\"gui-kbd\">WASD</span> slide, <span class=\"gui-kbd\">Enter</span> drive for the exit, <span class=\"gui-kbd\">1-9</span> pick car.",
                            "<b>Touch</b> - tap or drag cars, or use the on-screen pad under the board.",
                        ],
                    },
                    {
                        title: "Goal",
                        items: [
                            "Clear the exit in as few moves as possible and try to beat par.",
                            "Shortcuts: <span class=\"gui-kbd\">G</span> hint, <span class=\"gui-kbd\">U</span> undo, <span class=\"gui-kbd\">H</span> help, <span class=\"gui-kbd\">C</span> cheats, <span class=\"gui-kbd\">P</span> pause, <span class=\"gui-kbd\">R</span> restart, <span class=\"gui-kbd\">B</span> pad.",
                            "Cheats can help you out, but assisted wins are marked.",
                        ],
                    },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it",
                primaryAction: "help-close",
            },
            cheat: {
                title: "Cheats",
                closeLabel: "Close",
                closeAction: "cheat-close",
                cardActions: [
                    { key: "cheat", value: "hint", label: "Hint - show the best next slide", hint: "RUN" },
                    { key: "cheat", value: "auto", label: "Auto-slide - play the best slide for me", hint: "RUN" },
                    { key: "cheat", value: "tow", label: "Tow truck - remove the selected car", hint: "RUN" },
                    { key: "cheat", value: "escape", label: "Instant escape - win right now", hint: "RUN" },
                    { key: "cheat", value: "undo", label: "Undo - take back the last slide", hint: "RUN" },
                ],
            },
            pause: {
                title: "Paused",
                primary: "Resume",
                primaryAction: "resume",
            },
            result: {
                title: '<span data-el="resTitle">Escaped!</span>',
                body:
                    '<div class="pj-stats">' +
                    '<p data-el="resReason"></p>' +
                    '<p data-el="resStats"></p>' +
                    '</div>',
                primary: "Next level",
                primaryAction: "next",
                actions: [
                    { label: "Restart", attrs: ' data-act="retry"' },
                    { label: "View board", attrs: ' data-act="dismiss"' },
                ],
            },
        },
        pad: {
            build(padEl) {
                padEl.setAttribute("data-el", "pad");
                padEl.hidden = !padOn;
                padEl.insertAdjacentHTML(
                    "beforeend",
                    `<button type="button" data-pad="up" aria-label="Slide up">${iconSVG("arrowUp", { size: 18 })}</button>` +
                    '<div class="pj-pad-mid">' +
                    `<button type="button" data-pad="left" aria-label="Slide left">${iconSVG("arrowLeft", { size: 18 })}</button>` +
                    `<button type="button" data-pad="cycle" aria-label="Next car">${iconSVG("rotateCw", { size: 18 })}</button>` +
                    `<button type="button" data-pad="right" aria-label="Slide right">${iconSVG("arrowRight", { size: 18 })}</button>` +
                    "</div>" +
                    `<button type="button" data-pad="down" aria-label="Slide down">${iconSVG("arrowDown", { size: 18 })}</button>` +
                    '<button type="button" class="wide" data-pad="exit">Drive for the exit</button>'
                );
            },
        },
    });

    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");


    /* ---- refs ---- */
    const $ = (s) => root.querySelector(s);
    const board = $("[data-board]");
    const svg = $('[data-el="svg"]');
    const padWrap = $('[data-el="pad"]');
    const toastEl = $('[data-el="toast"]');
    const hudPar = $('[data-hud="par"]');
    const hudCleared = $('[data-hud="cleared"]');
    const hudStatus = $('[data-hud="status"]');
    const hudStatusDot = $('[data-hud="statusdot"]');
    const ov = {
        help: $('[data-ov="help"]'),
        result: $('[data-ov="result"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
    };
    const resTitle = $('[data-el="resTitle"]');
    const resReason = $('[data-el="resReason"]');
    const resStats = $('[data-el="resStats"]');
    const undoBtn = $("[data-undo]");

    /* ---- layout ---- */
    const CELL = 50, PAD = 10, EXIT_W = 34;
    const W = PAD * 2 + N * CELL + EXIT_W, H = PAD * 2 + N * CELL;
    const HUES = ["#93c5fd", "#f9a8d4", "#86efac", "#c4b5fd", "#fdba74", "#5eead4", "#f0abfc", "#fde047", "#7dd3fc"];
    const gx = (x) => PAD + x * CELL;
    const gy = (y) => PAD + y * CELL;
    const carRect = (c) => ({
        x: gx(c.x) + 3,
        y: gy(c.y) + 3,
        w: (c.horiz ? c.len : 1) * CELL - 6,
        h: (c.horiz ? 1 : c.len) * CELL - 6,
    });

    /* ---- helpers ---- */
    const canMove = () => !!state && state.winner === null;

    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.removeAttribute("hidden");
        clearTimeout(toastTimer);
        toastDue = nowMs() + 2300;
        toastTimer = setTimeout(() => {
            toastEl.setAttribute("hidden", "");
            toastDue = 0;
        }, 2300);
    }
    function saveBest() {
        if (!state) return;
        const n = state.levelNum;
        if (!state.assisted) {
            const prev = levelBest(n);
            if (!prev || state.total < prev) {
                progress.bestByLevel[String(n)] = state.total;
            }
        }
        if (n >= progress.unlocked) progress.unlocked = Math.min(CAMPAIGN_LEVELS + 9999, n + 1);
        saveProgress(progress);
        bestForLevel = levelBest(n);
        try { localStorage.setItem(META.bestKey, String(Math.max(0, progress.unlocked - 1))); } catch (e) { }
    }
    function pushHistory() {
        state.history.push({ cars: state.cars, total: state.total, par: state.par });
        if (state.history.length > 120) state.history.shift();
    }

    /* ---- state factory ---- */
    function makeState(targetLevel, prev = null, reuse = false) {
        const n = Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(targetLevel)));
        const cfg = reuse && prev
            ? { id: prev.levelNum, cars: prev.initialCars.map((c) => ({ ...c })), par: prev.par, endless: prev.endless }
            : getLevelConfig(n);
        return {
            v: 3,
            levelNum: cfg.id,
            endless: !!cfg.endless,
            cars: cfg.cars.map((c) => ({ ...c })),
            initialCars: cfg.cars.map((c) => ({ ...c })),
            par: cfg.par,
            total: 0,
            winner: null, // null | "solved" | "stuck"
            reason: null,
            assisted: false,
            history: [],
            last: null,
        };
    }
    function afterDeal() {
        selected = -1;
        hint = null;
        drag = null;
        dismissedResult = "";
        bestForLevel = levelBest(state.levelNum);
        const label = state.levelNum > CAMPAIGN_LEVELS ? `Endless ${state.levelNum}` : `Level ${state.levelNum}/${CAMPAIGN_LEVELS}`;
        tossMsg = label + " - par " + state.par;
        if (!helpOpen) toast(tossMsg);
    }

    /* ---- rendering ---- */
    function renderBoard() {
        const s = state;
        const cars = s ? s.cars : [];
        let html = '<rect x="' + gx(N) + '" y="' + gy(EXIT_ROW) + '" width="' + EXIT_W + '" height="' + CELL + '" fill="#f59e0b" opacity=".08"/>';
        html += '<g class="pj-grid">';
        for (let i = 1; i < N; i++) {
            html += '<line x1="' + gx(i) + '" y1="' + PAD + '" x2="' + gx(i) + '" y2="' + (H - PAD) + '"/>';
            html += '<line x1="' + PAD + '" y1="' + gy(i) + '" x2="' + gx(N) + '" y2="' + gy(i) + '"/>';
        }
        html += "</g>";
        const ex1 = gy(EXIT_ROW), ex2 = gy(EXIT_ROW + 1), mid = (ex1 + ex2) / 2;
        html += '<path class="pj-wall" d="M' + PAD + " " + PAD + " H" + gx(N) + " V" + ex1 + " H" + (W - PAD) + " M" + (W - PAD) + " " + ex2 + " V" + (H - PAD) + " H" + PAD + " V" + PAD + '"/>';
        html += '<path class="pj-exit" d="M' + (gx(N) + 8) + " " + mid + ' h16 m0 0 l-7 -7 m7 7 l-7 7" fill="none" stroke="#f59e0b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
        if (s && selected >= 0 && canMove()) {
            const list = legalMoves(cars).filter((m) => m.id === selected);
            list.forEach((mv, i) => {
                const c = cars.find((cc) => cc.id === mv.id);
                if (!c) return;
                const r = carRect({ ...c, x: mv.x, y: mv.y });
                html += '<rect class="pj-move" data-mv="' + i + '" x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" rx="9"/>';
            });
        }
        if (s && hint && canMove()) {
            const c = cars.find((cc) => cc.id === hint.id);
            if (c) {
                const r = carRect({ ...c, x: hint.x, y: hint.y });
                html += '<rect class="pj-move pj-hint" data-hint="1" x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" rx="9"/>';
            }
        }
        for (const c of cars) {
            const r = carRect(c);
            const fill = c.main ? "#fbbf24" : HUES[c.id % HUES.length];
            const stroke = c.main ? "#b45309" : "rgba(28,25,23,.28)";
            const escaped = !!s && s.winner === "solved" && c.main;
            const dim = !!s && s.winner !== null && !c.main;
            const wx = c.horiz ? r.x + r.w * 0.6 : r.x + 5;
            const wy = c.horiz ? r.y + 5 : r.y + r.h * 0.6;
            const ww = c.horiz ? r.w * 0.26 : r.w - 10;
            const wh = c.horiz ? r.h - 10 : r.h * 0.26;
            html +=
                '<g class="pj-car' + (c.main ? " main" : "") + (c.id === selected ? " sel" : "") + (escaped ? " pj-escape" : "") + '" data-car="' + c.id + '"' + (dim ? ' opacity=".55"' : "") + ">" +
                '<rect class="pj-body" x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" rx="9" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2"/>' +
                '<rect x="' + wx + '" y="' + wy + '" width="' + ww + '" height="' + wh + '" rx="3" fill="rgba(15,23,42,.20)" pointer-events="none"/>' +
                '<text x="' + (r.x + 7) + '" y="' + (r.y + 14) + '" font-size="10" font-weight="600" fill="rgba(28,25,23,.40)" pointer-events="none">' + (c.id + 1) + "</text></g>";
        }
        svg.innerHTML = html;
    }

    function updateHud() {
        const s = state;
        const ln = s ? s.levelNum : levelNum;
        kitUI.setChip("level", ln > CAMPAIGN_LEVELS ? `E${ln - CAMPAIGN_LEVELS}` : `${ln}/${CAMPAIGN_LEVELS}`);
        kitUI.setChip("moves", s ? String(s.total) : "0");
        const lb = s ? levelBest(s.levelNum) : levelBest(levelNum);
        kitUI.setChip("best", lb ? String(lb) : "—");
        hudPar.textContent = s && s.par > 0 ? String(s.par) : "-";
        const cleared = Math.max(0, Math.min(CAMPAIGN_LEVELS, (progress.unlocked || 1) - 1));
        hudCleared.textContent = `${cleared}/${CAMPAIGN_LEVELS}`;
        let status = "Ready";
        if (!s) status = "Loading...";
        else if (paused) status = "Paused";
        else if (s.winner === "solved") status = s.assisted ? "Solved (assisted)" : "Solved";
        else if (s.winner === "stuck") status = "Gridlocked";
        else status = s.assisted ? "Assisted run" : "Your move";
        hudStatus.textContent = status;
        hudStatusDot.className = "pj-turn-dot" + (s && s.winner === null && !paused ? " live" : "");
        if (undoBtn) undoBtn.disabled = !s || paused || !s.history.length || s.winner !== null;
        const prevBtn = root.querySelector('[data-act="prev"]');
        const nextBtn = root.querySelector('[data-act="next"]');
        if (prevBtn) prevBtn.disabled = !s || s.levelNum <= 1;
        if (nextBtn) nextBtn.disabled = !s || s.levelNum >= progress.unlocked;
        kitUI.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
    }

    function updateOverlays() {
        const s = state;
        const resultKey = s && s.winner ? `${s.levelNum}:${s.winner}:${s.total}:${s.assisted ? 1 : 0}` : "";
        const resultOpen = !!s && s.winner !== null && dismissedResult !== resultKey;
        if (resultOpen) {
            let title = "Escaped!";
            let cls = "win";
            let reason = "";
            if (s.winner === "stuck") {
                title = "Gridlocked";
                cls = "lose";
                reason = "No car can slide. Restart this level or use Undo/Cheats.";
            } else {
                reason = s.total <= s.par
                    ? "At or under par - sharp shuffling."
                    : "Par was " + s.par + ". Try to shave it down.";
                if (s.assisted) reason += " Assisted run.";
                if (s.levelNum === CAMPAIGN_LEVELS) reason += " Campaign complete! Endless mode unlocked.";
                else if (s.levelNum > CAMPAIGN_LEVELS) reason += " Endless level cleared.";
            }
            resTitle.textContent = title;
            resTitle.className = "pj-res-title " + cls;
            resReason.textContent = reason;
            const lb = levelBest(s.levelNum);
            const levelLabel = s.levelNum > CAMPAIGN_LEVELS ? `Endless ${s.levelNum}` : `Level ${s.levelNum}/${CAMPAIGN_LEVELS}`;
            resStats.textContent = `${levelLabel} - Moves ${s.total} - Par ${s.par > 0 ? s.par : "-"} - Best ${lb || "-"}`;
            const primary = ov.result.querySelector('[data-ui-action="next"],[data-act="next"]');
            if (primary) primary.textContent = s.winner === "stuck" ? "Restart" : (s.levelNum === CAMPAIGN_LEVELS ? "Start Endless" : "Next level");
        }
        ov.help.hidden = !helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.result.hidden = !resultOpen || cheatsOpen || helpOpen || paused;
    }

    function updatePad() {
        if (!padWrap) return;
        padWrap.hidden = !padOn;
        padWrap.querySelectorAll("button").forEach((b) => {
            b.disabled = b.dataset.pad === "cycle" ? !state : !canMove();
        });
    }

    function render() {
        renderBoard();
        updateHud();
        updateOverlays();
        updatePad();
    }

    /* ---- shell overlays + pause ---- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        render();
    }
    function setPaused(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        if (next) {
            pauseStartedAt = Date.now();
            paused = true;
            clearTimeout(toastTimer); toastTimer = 0;
            toastEl.setAttribute("hidden", "");
            toastDue = 0;
        } else {
            clockShift += Date.now() - pauseStartedAt;
            pauseStartedAt = 0;
            paused = false;
            const t = nowMs();
            if (toastDue && t < toastDue) {
                toastTimer = setTimeout(() => { toastEl.setAttribute("hidden", ""); toastDue = 0; }, toastDue - t);
            } else {
                toastDue = 0;
                toastEl.setAttribute("hidden", "");
            }
        }
        render();
    }

    /* ---- mutations ---- */
    function applyAction(action) {
        if (destroyed || !state || !action || typeof action !== "object") return;
        const s = state;
        const t = action.type;
        if (t === "retry" || t === "next" || t === "prev" || t === "new") {
            if (t === "retry") {
                state = makeState(s.levelNum, s, true);
            } else if (t === "prev") {
                const prevN = Math.max(1, s.levelNum - 1);
                levelNum = prevN;
                state = makeState(prevN, null, false);
            } else { // next or new
                if (s.winner === "stuck" && t === "next") {
                    state = makeState(s.levelNum, s, true);
                } else {
                    const nextN = Math.min(CAMPAIGN_LEVELS + 9999, s.levelNum + 1);
                    if (nextN > progress.unlocked) { toast("Clear this level to unlock the next one."); return; }
                    levelNum = nextN;
                    state = makeState(nextN, null, false);
                }
            }
            afterDeal();
            render();
            return;
        }
        if (s.winner !== null) return;
        if (t === "undo") {
            if (!s.history.length) return;
            const snap = s.history.pop();
            s.cars = snap.cars;
            s.total = snap.total;
            s.par = snap.par;
            s.last = null;
            selected = -1;
            hint = null;
            render();
            return;
        }
        if (t === "cheat") {
            if (action.kind === "tow") {
                const c = s.cars.find((cc) => cc.id === action.id);
                if (!c || c.main) return;
                pushHistory();
                s.cars = s.cars.filter((cc) => cc.id !== action.id);
                s.assisted = true;
                const info = solveInfo(s.cars, 9000, 22);
                s.par = info.par > 0 ? info.par : 0;
                selected = -1;
                hint = null;
                render();
            } else if (action.kind === "escape") {
                const m = s.cars.find((c) => c.main);
                if (!m) return;
                pushHistory();
                s.cars = applyMove(s.cars, m.id, N - m.len, m.y);
                s.total++;
                s.winner = "solved";
                s.reason = "exit";
                s.assisted = true;
                saveBest();
                render();
            }
            return;
        }
        if (t === "slide") {
            if (!legalMoves(s.cars).some((m) => m.id === action.id && m.x === action.x && m.y === action.y)) return;
            pushHistory();
            s.cars = applyMove(s.cars, action.id, action.x, action.y);
            s.total++;
            s.last = { id: action.id, x: action.x, y: action.y };
            if (action.assisted) s.assisted = true;
            if (isSolved(s.cars)) {
                s.winner = "solved";
                s.reason = "exit";
                saveBest();
            } else if (!legalMoves(s.cars).length) {
                s.winner = "stuck";
                s.reason = "gridlock";
            }
            selected = -1;
            hint = null;
            render();
        }
    }

    function submitAction(action) {
        if (paused || destroyed) return;
        applyAction(action);
    }

    function submitSlide(id, x, y, assisted = false) {
        if (paused || !state || state.winner !== null) return;
        const ok = legalMoves(state.cars).some((m) => m.id === id && m.x === x && m.y === y);
        if (!ok) { toast("That slide is blocked"); render(); return; }
        selected = -1;
        hint = null;
        const act = { type: "slide", id, x, y };
        if (assisted) act.assisted = true;
        submitAction(act);
    }

    function slideDir(dx, dy) {
        if (paused || !state || state.winner !== null) return;
        if (selected < 0) {
            const m = state.cars.find((c) => c.main);
            selected = m ? m.id : (state.cars[0] ? state.cars[0].id : -1);
        }
        const c = state.cars.find((cc) => cc.id === selected);
        if (!c) return;
        if (c.horiz ? dy !== 0 : dx !== 0) { toast("Cars only slide along their own length"); render(); return; }
        submitSlide(c.id, c.x + dx, c.y + dy);
    }

    function escapeAttempt() {
        if (paused || !state || state.winner !== null) return;
        const m = state.cars.find((c) => c.main);
        if (!m) return;
        selected = m.id;
        const xs = legalMoves(state.cars).filter((mv) => mv.id === m.id && mv.x > m.x).map((mv) => mv.x);
        if (!xs.length) { toast("The exit lane is blocked"); render(); return; }
        submitSlide(m.id, Math.max.apply(null, xs), m.y);
    }

    function cycleSel(dir) {
        if (paused || !state || !state.cars.length) return;
        const ids = state.cars.map((c) => c.id).sort((a, b) => a - b);
        const i = ids.indexOf(selected);
        selected = i < 0 ? (dir > 0 ? ids[0] : ids[ids.length - 1]) : ids[(i + dir + ids.length) % ids.length];
        hint = null;
        render();
    }

    function doCheat(kind) {
        if (paused || !state) return;
        if (kind === "hint") {
            const info = solveInfo(state.cars, 12000, 24);
            if (info.move) {
                hint = info.move;
                selected = hint.id;
                render();
                toast("Hint: slide to the pulsing slot");
            } else toast("No hint found within the search limit");
            return;
        }
        if (kind === "undo") { submitAction({ type: "undo" }); return; }
        if (state.winner !== null) return;
        if (kind === "auto") {
            const info = solveInfo(state.cars, 12000, 24);
            if (info.move) submitSlide(info.move.id, info.move.x, info.move.y, true);
            else toast("No auto move found");
        } else if (kind === "tow") {
            const c = state.cars.find((cc) => cc.id === selected);
            if (!c || c.main) { toast("Select a blocking car first"); return; }
            submitAction({ type: "cheat", kind: "tow", id: c.id });
        } else if (kind === "escape") {
            submitAction({ type: "cheat", kind: "escape" });
        }
    }

    function padAction(k) {
        if (paused) return;
        if (k === "cycle") cycleSel(1);
        else if (k === "exit") escapeAttempt();
        else if (k === "left") slideDir(-1, 0);
        else if (k === "right") slideDir(1, 0);
        else if (k === "up") slideDir(0, -1);
        else if (k === "down") slideDir(0, 1);
    }

    function startGame() {
        helpOpen = false;
        render();
        if (board.focus) board.focus({ preventScroll: true });
        if (tossMsg) toast(tossMsg);
    }

    /* ---- events ---- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help-close]") || t.closest('[data-ui-action="help"]')) { toggleHelp(t.closest("[data-help-close]") ? false : undefined); return; }
        if (t.closest('[data-ui-action="cheats"]') || t.closest("[data-cheats-close]") || t.closest("[data-cheat-close]")) {
            if (t.closest("[data-cheats-close]") || t.closest("[data-cheat-close]")) toggleCheats(false);
            else toggleCheats();
            return;
        }
        if (t.closest('[data-ui-action="pause"]') || t.closest("[data-resume]")) { setPaused(t.closest("[data-resume]") ? false : undefined); return; }
        if (t.closest('[data-ui-action="restart"]') || t.closest("[data-restart]")) { if (paused) setPaused(false); submitAction({ type: "retry" }); return; }
        if (t.closest('[data-ui-action="next"]')) { if (paused) setPaused(false); submitAction({ type: "next" }); return; }
        if (t.closest('[data-ui-action="exit"]')) { onExit(); return; }
        if (t.closest("[data-undo]")) { submitAction({ type: "undo" }); return; }
        if (t.closest("[data-pad-toggle]")) { padOn = !padOn; render(); return; }
        const padBtn = t.closest("[data-pad]");
        if (padBtn) { padAction(padBtn.dataset.pad); return; }
        const cheatBtn = t.closest("[data-cheat]");
        if (cheatBtn) { doCheat(cheatBtn.dataset.cheat); return; }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const a = btn.dataset.act;
        if (a === "start") startGame();
        else if (a === "dismiss") {
            if (state && state.winner) dismissedResult = `${state.levelNum}:${state.winner}:${state.total}:${state.assisted ? 1 : 0}`;
            render();
        }
        else if (a === "retry") { if (paused) setPaused(false); submitAction({ type: "retry" }); }
        else if (a === "next") { if (paused) setPaused(false); submitAction({ type: "next" }); }
        else if (a === "prev") { if (paused) setPaused(false); submitAction({ type: "prev" }); }
        else if (a === "new") { if (paused) setPaused(false); submitAction({ type: "retry" }); }
    }

    function onKey(e) {
        if (destroyed) return;
        const k = e.key;
        const code = e.code || "";
        if (code === "KeyH" || k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (k === "Enter" || k === " ") startGame();
            else if (k === "Escape" || code === "KeyP" || code === "KeyC") toggleHelp(false);
            else if (code === "KeyR") { toggleHelp(false); submitAction({ type: "retry" }); }
            else return;
            e.preventDefault();
            return;
        }
        if (code === "KeyC") { toggleCheats(); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (k === "Escape" || k === "Enter" || k === " " || code === "KeyP") toggleCheats(false);
            else if (code === "KeyR") { toggleCheats(false); submitAction({ type: "retry" }); }
            else return;
            e.preventDefault();
            return;
        }
        if (code === "KeyP" || k === "Escape") { setPaused(); e.preventDefault(); return; }
        if (paused) {
            if (k === "Enter" || k === " ") setPaused(false);
            else if (code === "KeyR") { setPaused(false); submitAction({ type: "retry" }); }
            else return;
            e.preventDefault();
            return;
        }
        if (e.target && e.target.tagName === "BUTTON" && (k === "Enter" || k === " ")) return;
        if ((e.ctrlKey || e.metaKey) && (k === "z" || k === "Z")) { submitAction({ type: "undo" }); e.preventDefault(); return; }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        switch (k) {
            case "ArrowLeft": case "a": case "A": slideDir(-1, 0); break;
            case "ArrowRight": case "d": case "D": slideDir(1, 0); break;
            case "ArrowUp": case "w": case "W": slideDir(0, -1); break;
            case "ArrowDown": case "s": case "S": slideDir(0, 1); break;
            case "Tab": cycleSel(e.shiftKey ? -1 : 1); break;
            case "Enter": case " ": escapeAttempt(); break;
            case "g": case "G": doCheat("hint"); break;
            case "u": case "U": submitAction({ type: "undo" }); break;
            case "r": case "R": submitAction({ type: "retry" }); break;
            case "n": case "N": submitAction({ type: "next" }); break;
            case "b": case "B": padOn = !padOn; render(); break;
            default:
                if (k.length === 1 && k >= "1" && k <= "9") {
                    const id = Number(k) - 1;
                    if (state && state.cars.some((c) => c.id === id)) { selected = id; hint = null; render(); }
                } else return;
        }
        e.preventDefault();
    }

    function onDown(e) {
        if (paused || !state || destroyed) return;
        if (board.focus) board.focus({ preventScroll: true });
        const t = e.target;
        const mvEl = t.closest ? t.closest("[data-mv]") : null;
        if (mvEl) {
            const i = Number(mvEl.dataset.mv);
            const list = selected >= 0 ? legalMoves(state.cars).filter((m) => m.id === selected) : [];
            const mv = list[i];
            if (mv) submitSlide(mv.id, mv.x, mv.y);
            e.preventDefault();
            return;
        }
        if (t.closest && t.closest("[data-hint]")) {
            if (hint) submitSlide(hint.id, hint.x, hint.y);
            e.preventDefault();
            return;
        }
        const carEl = t.closest ? t.closest("[data-car]") : null;
        if (!carEl) {
            if (selected >= 0) { selected = -1; hint = null; render(); }
            return;
        }
        const id = Number(carEl.dataset.car);
        const wasSel = selected === id;
        selected = id;
        hint = null;
        render();
        const c = state.cars.find((cc) => cc.id === id);
        if (!c) return;
        const offs = legalMoves(state.cars).filter((m) => m.id === id).map((m) => (c.horiz ? m.x - c.x : m.y - c.y));
        drag = {
            id, wasSel,
            x0: e.clientX, y0: e.clientY,
            moved: false,
            locked: !canMove(),
            horiz: c.horiz,
            min: Math.min.apply(null, [0].concat(offs)),
            max: Math.max.apply(null, [0].concat(offs)),
            cells: 0,
        };
        try { svg.setPointerCapture(e.pointerId); } catch (err) { }
        e.preventDefault();
    }
    function onPtrMove(e) {
        if (!drag || drag.locked) return;
        const rect = svg.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const unit = Math.min(rect.width / W, rect.height / H);
        const dClient = drag.horiz ? e.clientX - drag.x0 : e.clientY - drag.y0;
        if (Math.abs(dClient) > 5) drag.moved = true;
        let d = dClient / unit;
        d = Math.max(drag.min * CELL, Math.min(drag.max * CELL, d));
        drag.cells = Math.round(d / CELL);
        const g = svg.querySelector('g[data-car="' + drag.id + '"]');
        if (g) g.setAttribute("transform", drag.horiz ? "translate(" + d + ",0)" : "translate(0," + d + ")");
    }
    function onPtrUp(e) {
        if (!drag) return;
        const d = drag;
        drag = null;
        try { svg.releasePointerCapture(e.pointerId); } catch (err) { }
        const c = state ? state.cars.find((cc) => cc.id === d.id) : null;
        if (d.moved && c && d.cells !== 0) {
            submitSlide(d.id, c.x + (d.horiz ? d.cells : 0), c.y + (d.horiz ? 0 : d.cells));
        } else if (!d.moved && d.wasSel) {
            selected = -1;
            render();
        } else render();
    }
    function onPtrCancel() { drag = null; render(); }

    /* ---- wiring ---- */
    root.addEventListener("click", handleClick);
    root.addEventListener("keydown", onKey);
    svg.addEventListener("pointerdown", onDown);
    svg.addEventListener("pointermove", onPtrMove);
    svg.addEventListener("pointerup", onPtrUp);
    svg.addEventListener("pointercancel", onPtrCancel);

    state = makeState(levelNum, null, false);
    afterDeal();
    render();
    if (board.focus) board.focus({ preventScroll: true });

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"parking-jam"));
            destroyed = true;
            clearTimeout(toastTimer);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("keydown", onKey);
            svg.removeEventListener("pointerdown", onDown);
            svg.removeEventListener("pointermove", onPtrMove);
            svg.removeEventListener("pointerup", onPtrUp);
            svg.removeEventListener("pointercancel", onPtrCancel);
            offs.forEach((u) => { try { u(); } catch (e) { } });
        },
    };
}

/* exposed for unit tests (ignored by the manifest builder) */
export const _test = { N, EXIT_ROW, MOVE_CAP, CAMPAIGN_LEVELS, STORAGE_KEY, PROGRESS_SCHEMA, DIFFS, LEVELS, cellsOf, occupied, legalMoves, applyMove, isSolved, keyOf, solveInfo, generate, generateEndless, makeRng, isValidLevel, getLevelConfig, freshProgress, loadProgress, saveProgress, botChoose, immediateWin };