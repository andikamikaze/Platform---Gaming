/* ==== js/games/road-crossing.js ==== */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
.rc{--rc-ink:var(--gui-ink);--rc-mut:var(--gui-muted);--rc-line:var(--gui-line);--rc-soft:var(--gui-surface-soft);--rc-acc:var(--gui-accent);--rc-bad:var(--gui-danger,#ef4444);color:var(--rc-ink);font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.rc *{box-sizing:border-box}
.rc [hidden]{display:none !important}
.rc .gui-board-top .rc-chip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--rc-line);border-radius:999px;padding:4px 8px;font:600 10.5px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--rc-mut);background:color-mix(in srgb,var(--gui-surface) 92%,transparent);white-space:nowrap;text-transform:uppercase;letter-spacing:.03em;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.rc-chip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--rc-line);border-radius:999px;padding:5px 9px;font-size:10.5px;color:var(--rc-mut);background:var(--gui-surface);white-space:nowrap;text-transform:uppercase;letter-spacing:.03em}
.rc-chip b{color:var(--rc-ink);font-variant-numeric:tabular-nums;font-weight:700}
.rc-chip small{color:var(--rc-mut);font-weight:600}
.rc-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.rc-heart{width:12px;height:12px;color:var(--rc-bad);flex:none}
.rc-bar{width:42px;height:4px;border-radius:2px;background:var(--rc-line);overflow:hidden;display:inline-block}
.rc-bar i{display:block;height:100%;width:0;background:var(--rc-acc);transition:width .12s linear}
.rc-badge{border-color:var(--gui-amber,#f59e0b);color:var(--gui-amber,#f59e0b);font-weight:800}
.rc-status-dot{width:7px;height:7px;border-radius:50%;background:var(--rc-mut);display:inline-block;flex:none}
.rc-chip[data-state="running"] .rc-status-dot{background:var(--gui-green,#22c55e);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.rc-chip[data-state="paused"] .rc-status-dot{background:var(--gui-amber,#f59e0b)}
.rc-chip[data-state="finished"] .rc-status-dot{background:var(--rc-acc)}
.rc-board{position:relative;display:grid;place-items:center;min-height:0;overflow:hidden;border-radius:12px;background:var(--rc-soft)}
.rc-svg{display:block;width:min(100%,720px);height:auto;max-height:100%;aspect-ratio:400 / 560;border-radius:10px;touch-action:none;user-select:none}
.rc-toast{position:absolute;top:52px;left:50%;transform:translateX(-50%);z-index:3;padding:6px 13px;border-radius:999px;background:color-mix(in srgb,var(--gui-surface) 94%,transparent);border:1px solid var(--rc-line);color:var(--rc-ink);font:700 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.08);pointer-events:none}
.rc-role{display:inline-block;margin-bottom:8px;padding:3px 9px;border:1px solid var(--rc-line);border-radius:999px;font:700 10px/1.4 ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--rc-acc);background:var(--gui-surface-soft)}
.rc-bullets{margin:0 0 10px;padding-left:18px;font:600 11px/1.7 ui-monospace,monospace;color:var(--rc-mut)}
.rc-bullets li{margin:0 0 4px}
.rc-bullets b,.rc-note b{color:var(--rc-ink)}
.rc-note{margin:0;font:600 10.5px/1.6 ui-monospace,monospace;color:var(--rc-mut)}
.rc-count{font:800 clamp(48px,10vw,72px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--rc-ink);text-align:center;letter-spacing:-.04em}
.rc-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:8px 0}
.rc-stats > div{border:1px solid var(--rc-line);border-radius:10px;padding:10px;font:600 11px/1.5 ui-monospace,monospace;color:var(--rc-mut);background:var(--gui-surface-soft)}
.rc-stats b{display:block;margin-top:4px;font-size:16px;color:var(--rc-ink);font-variant-numeric:tabular-nums}
.rc-win{color:var(--gui-green,#22c55e)}
.rc-lose{color:var(--rc-bad)}
.rc-blink{animation:rc-blink .35s steps(2,end) infinite}
@keyframes rc-blink{50%{opacity:.15}}
.rc .gui-pad.custom-pad{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:10px;user-select:none}
.rc-controls{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%}
.rc-dpad{display:grid;grid-template-columns:repeat(3,46px);grid-template-rows:repeat(3,44px);gap:4px;touch-action:none}
.rc-dpad > span{display:block}
.rc-dpad [data-dir="up"]{grid-area:1/2}
.rc-dpad [data-dir="left"]{grid-area:2/1}
.rc-dpad [data-dir="down"]{grid-area:3/2}
.rc-dpad [data-dir="right"]{grid-area:2/3}
.rc-dbtn{display:grid;place-items:center;border:1px solid var(--rc-line);border-radius:10px;background:var(--gui-surface);color:var(--rc-ink);cursor:pointer;padding:0;min-height:44px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.rc-dbtn:hover{border-color:var(--rc-acc);color:var(--rc-acc)}
.rc-dbtn:active{background:var(--rc-soft);transform:scale(.96)}
.rc-dbtn svg{width:20px;height:20px;display:block}
.rc-side{flex:1 1 auto;display:flex;justify-content:flex-end}
.rc-hint{font:600 10.5px/1.5 ui-monospace,monospace;color:var(--rc-mut);text-align:right}
.rc.game-fill > [data-board]{flex:1 1 auto;min-height:0;aspect-ratio:auto;display:grid;place-items:center;padding:52px 8px 8px;border:0;background:transparent;border-radius:12px;overflow:hidden}
.rc.game-fill > [data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
@media (pointer:coarse){
  .rc-dpad{grid-template-columns:repeat(3,56px);grid-template-rows:repeat(3,52px)}
}
@media (max-width:640px){
  .rc.game-fill > [data-board]{padding:44px 4px 4px}
  .rc .gui-board-top .rc-chip{padding:3px 6px;font-size:9px;gap:4px}
  .rc .gui-board-top .rc-chip[data-first-chip],.rc .gui-board-top .rc-badge{display:none}
  .rc-toast{top:44px;font-size:10px;padding:5px 10px}
  .rc-hint{display:none}
  .rc-controls{justify-content:center}
  .rc-side{display:none}
}
@media (prefers-reduced-motion:reduce){.rc *{animation:none!important;transition:none!important}}
`;

/*
  Road Crossing — race bergaya Crossy Road.
  - Format template baru: export META + mount(root, context).
  - Mode "ai": race vs Bot. Mode "room": race vs pemain lain (host authoritative).
  - Level prosedural dijamin bisa diselesaikan (lihat auditLevel).
  - Kamera selalu maju (anti-AFK), cheat overlay, D-pad, keyboard + mouse + swipe.
  Jalankan: node tools/build-games-manifest.mjs
*/

export const META = {
    id: "road-crossing", // harus sama dengan nama file (tanpa .js)
    name: "Road Crossing",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Race a rival across procedurally generated roads, rivers and rails. The camera never stops — keep hopping!",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 40h36" stroke-dasharray="7 5"/><rect x="16" y="13" width="17" height="16" rx="4" fill="currentColor" stroke="none"/><rect x="20" y="8" width="4" height="5" rx="1.5" fill="currentColor" stroke="none"/><path d="M33 19l6 2-6 2"/><circle cx="28" cy="18" r="1.7" fill="#ffffff" stroke="none"/><path d="M20 29v4m8-4v4"/></svg>',
    bg: ["#d9f99d", "#86efac"],
    bestKey: "roadCrossingBest",
};

/* =============================================================
   PURE CORE — deterministik & bisa dites tanpa DOM
============================================================= */
const COLS = 10, CELL = 40, W = COLS * CELL, VIS = 14, H = VIS * CELL;
const TARGET = 40, LIVES = 3;
const HOP_MS = 150, FAST_HOP_MS = 70, SLIDE_MS = 75, INVULN_MS = 1600;
const COUNTDOWN_MS = 3000, RELEASE_STAGGER = 700;
const CAM_DELAY = 2200, CAM_MIN = 0.30, CAM_MAX = 0.52; // baris per detik
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- campaign world config ----------
   Satu level campaign = satu trek: target jarak, pola segmen (band), dan
   modifier traffic/tekanan. Generator yang sama dipakai untuk 101+ dengan
   konfigurasi deterministik dari nomor level. */
const DEFAULT_WORLD = { key: "classic", target: TARGET, plan: null, traffic: 1, pressure: 1 };
const BAND_ORDER = ["grass", "road", "river", "rail", "ice"];
const BANDS = {
    warm: [0.40, 0.40, 0.12, 0.04, 0.04],
    safe: [0.86, 0.14, 0.00, 0.00, 0.00],
    breather: [0.55, 0.25, 0.15, 0.03, 0.02],
    road: [0.20, 0.55, 0.13, 0.08, 0.04],
    traffic: [0.14, 0.68, 0.08, 0.08, 0.02],
    river: [0.16, 0.22, 0.48, 0.08, 0.06],
    rail: [0.20, 0.24, 0.10, 0.38, 0.08],
    ice: [0.18, 0.24, 0.12, 0.08, 0.38],
    mixed: [0.20, 0.32, 0.22, 0.16, 0.10],
    gauntlet: [0.10, 0.34, 0.26, 0.20, 0.10],
};
function bandWeights(plan, i) {
    if (!plan || !plan.length) return null;
    let total = 0;
    for (const seg of plan) total += seg[1];
    if (!total) return null;
    let idx = i - 3;
    idx = ((idx % total) + total) % total;
    for (const seg of plan) {
        if (idx < seg[1]) return BANDS[seg[0]] || null;
        idx -= seg[1];
    }
    return null;
}

function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* ---------- generator level (solvable by construction) ----------
   Aturan yang menjamin level bisa diselesaikan:
   - 3 baris awal & setiap baris ke-7 = rumput aman (rest row).
   - Maksimal 2 sungai / 2 es / 3 jalan beruntun, lalu dipaksa rumput.
   - Rel tidak boleh tepat setelah rel/sungai; sungai tidak setelah rel.
   - Jalan: jarak antar kendaraan >= gapMin (celah selalu cukup).
   - Sungai: jarak antar log <= gapMax & waktu tunggu log <= 2.6 detik.
   - Sungai "pads": selalu ada 3 daun teratai bersebelahan di jalur aman.
   - Pohon/batu: maks 3, tidak pernah 3 bersebelahan, jalur aman selalu
     bebas, dan hanya muncul setelah baris rumput/es (bebas geser).
   - Rel: jendela aman antar kereta >= 2.4 detik + lampu peringatan 1.5 dtk.
------------------------------------------------------------------ */
const levelCache = new Map();
function rowFor(seed, i, world = DEFAULT_WORLD) {
    if (i < 0) i = 0;
    const cacheKey = seed + "|" + world.key;
    let lv = levelCache.get(cacheKey);
    if (!lv) {
        if (levelCache.size > 40) levelCache.delete(levelCache.keys().next().value);
        lv = { rows: [], path: [] };
        levelCache.set(cacheKey, lv);
    }
    while (lv.rows.length <= i) lv.rows.push(genRow(seed, lv, lv.rows.length, world));
    return lv.rows[i];
}

function genRow(seed, lv, i, world = DEFAULT_WORLD) {
    const r = mulberry((seed ^ ((i * 0x9e3779b9) >>> 0)) >>> 0);
    const s0 = r();
    const path = clamp((i ? lv.path[i - 1] : 4) + (s0 < 0.33 ? -1 : s0 < 0.66 ? 0 : 1), 1, 8);
    lv.path[i] = path;
    const rows = lv.rows, p1 = rows[i - 1];
    const back = (f) => { let n = 0; for (let j = i - 1; j >= 0 && f(rows[j]); j--) n++; return n; };

    if (i < 3 || i % 7 === 6 || i >= world.target) return { type: "grass", sub: "plain", path };
    /* Baris checkpoint selalu rumput aman: tempat bernapas + bonus nyawa. */
    if (world.checkpoints && world.checkpoints.indexOf(i) >= 0) return { type: "grass", sub: "plain", path };

    const riverS = back((t) => t.type === "river");
    const roadS = back((t) => t.type === "road");
    const iceS = back((t) => t.type === "ice");
    const d = Math.min(1, i / (55 / (world.pressure || 1)));
    let type;
    if (riverS >= 2 || iceS >= 2 || roadS >= 3) type = "grass";
    else {
        const roll = r();
        const weights = bandWeights(world.plan, i);
        if (weights) {
            let acc = 0;
            type = "ice";
            for (let k = 0; k < BAND_ORDER.length; k++) {
                acc += weights[k];
                if (roll < acc) { type = BAND_ORDER[k]; break; }
            }
        } else {
            type = roll < 0.24 ? "grass" : roll < 0.55 ? "road" : roll < 0.76 ? "river" : roll < 0.88 ? "rail" : "ice";
        }
    }
    if (type === "rail" && (p1.type === "rail" || p1.type === "river")) type = "road";
    if (type === "river" && p1.type === "rail") type = "grass";

    if (type === "grass") {
        if (((p1.type === "grass" && p1.sub !== "trees") || p1.type === "ice") && r() < 0.4) {
            const cand = [];
            for (let c = 0; c < COLS; c++) if (Math.abs(c - path) > 1) cand.push(c);
            for (let j = cand.length - 1; j > 0; j--) { const k = Math.floor(r() * (j + 1));[cand[j], cand[k]] = [cand[k], cand[j]]; }
            let cols = cand.slice(0, 2 + Math.floor(r() * 2)).sort((a, b) => a - b);
            if (cols.length === 3 && cols[1] === cols[0] + 1 && cols[2] === cols[1] + 1) cols = [cols[0], cols[2]];
            return { type: "grass", sub: "trees", cols, path };
        }
        return { type: "grass", sub: "plain", path };
    }
    if (type === "ice") return { type: "ice", sub: "plain", path };

    if (type === "road") {
        const s = r();
        const sub = s < 0.18 + 0.1 * d ? "truck" : s < 0.36 + 0.2 * d ? "highway" : "cars";
        const tr = world.traffic || 1;
        let len, speed, gapMin;
        if (sub === "truck") { len = 88 + Math.floor(r() * 16); speed = Math.round((46 + Math.floor(r() * 26)) * tr); gapMin = 132; }
        else if (sub === "highway") { len = 44; speed = Math.round((135 + Math.floor(r() * 45)) * tr); gapMin = 118; }
        else { len = 46 + Math.floor(r() * 12); speed = Math.round((62 + Math.floor(r() * 50) + Math.floor(d * 30)) * tr); gapMin = 112; }
        const span = W + len + 60;
        const n = clamp(Math.floor(span / (len + gapMin)), 1, 4);
        return { type: "road", sub, dir: r() < 0.5 ? 1 : -1, speed, n, len, off: r() * 600, gapMin, path };
    }
    if (type === "river") {
        const s = r();
        const sub = s < 0.22 ? "pads" : s < 0.40 + 0.1 * d ? "rapids" : "logs";
        const tr = world.traffic || 1;
        if (sub === "pads") {
            const c2 = clamp((path + 5) % COLS, 1, COLS - 2);
            const pads = [...new Set([path - 1, path, path + 1, c2 - 1, c2, c2 + 1])].sort((a, b) => a - b);
            return { type: "river", sub, len: 100, speed: Math.round(36 * tr), n: 2, dir: r() < 0.5 ? 1 : -1, off: r() * 600, pads, path };
        }
        let len, speed, gapMax;
        if (sub === "rapids") { len = 118 + Math.floor(r() * 36); speed = Math.round((72 + Math.floor(r() * 24)) * tr); gapMax = 78; }
        else { len = 92 + Math.floor(r() * 40); speed = Math.round((34 + Math.floor(r() * 26)) * tr); gapMax = 84; }
        const span = W + len + 60;
        const n = clamp(Math.ceil(span / (len + gapMax)), 2, 4);
        return { type: "river", sub, len, speed, n, dir: r() < 0.5 ? 1 : -1, off: r() * 600, gapMax, path };
    }
    return { type: "rail", sub: "rail", dir: r() < 0.5 ? 1 : -1, period: 5.6 + r() * 2.8, phase: r() * 10, len: 260, speed: 520 + Math.floor(r() * 80), warn: 1.5, path };
}

/* Audit independen: memastikan semua constraint di atas terpenuhi. */
function auditLevel(seed, upto, world = DEFAULT_WORLD) {
    const issues = [];
    const rows = [];
    for (let i = 0; i < upto; i++) rows.push(rowFor(seed, i, world));
    for (let i = 0; i < upto; i++) {
        const sp = rows[i], p1 = rows[i - 1];
        if (i >= 3 && i < world.target && i % 7 === 6 && (sp.type !== "grass" || sp.sub !== "plain")) issues.push(i + ":rest");
        if (sp.type === "rail") {
            if (p1 && (p1.type === "rail" || p1.type === "river")) issues.push(i + ":rail-after");
            if (sp.period - (W + sp.len) / sp.speed - sp.warn < 2.4) issues.push(i + ":rail-window");
        }
        if (sp.type === "river" && p1 && p1.type === "rail") issues.push(i + ":river-after-rail");
        if (sp.type === "road" && (W + sp.len + 60) / sp.n - sp.len < sp.gapMin - 0.5) issues.push(i + ":road-gap");
        if (sp.type === "river" && sp.sub !== "pads") {
            const g = (W + sp.len + 60) / sp.n - sp.len;
            if (g > sp.gapMax + 0.5 || g / sp.speed > 2.6) issues.push(i + ":log-gap");
        }
        if (sp.type === "river" && sp.sub === "pads" && ![sp.path - 1, sp.path, sp.path + 1].every((c) => sp.pads.includes(c))) issues.push(i + ":pads");
        if (sp.type === "grass" && sp.sub === "trees") {
            const cs = sp.cols;
            if (cs.length > 3 || [sp.path - 1, sp.path, sp.path + 1].some((c) => cs.includes(c))) issues.push(i + ":trees");
            if (!p1 || !((p1.type === "grass" && p1.sub !== "trees") || p1.type === "ice")) issues.push(i + ":trees-prev");
        }
    }
    return issues;
}
function pickSeed(world = DEFAULT_WORLD) {
    for (let t = 0; t < 8; t++) {
        const s = ((Math.random() * 0x7fffffff) >>> 0) || 1;
        if (auditLevel(s, world.target + VIS, world).length === 0) return s;
    }
    return 1;
}
/* Seed campaign deterministik: pakai seed terkurasi bila valid, kalau tidak
   cari kandidat berikutnya yang lolos audit (tidak pernah jatuh ke level tidak adil). */
function resolveSeed(base, world) {
    const b = (base >>> 0) || 1;
    for (let t = 0; t < 24; t++) {
        const s = (b + Math.imul(t, 0x9e3779b9)) >>> 0 || 1;
        if (auditLevel(s, world.target + VIS, world).length === 0) return s;
    }
    return b;
}

/* ---------- fisika item bergerak ---------- */
function itemX(spec, t, k) {
    const span = W + spec.len + 60, gap = span / spec.n;
    let x = spec.off + k * gap + (t / 1000) * spec.speed * spec.dir;
    x = ((x % span) + span) % span;
    return x - spec.len;
}
function carHit(spec, x, t) {
    for (let k = 0; k < spec.n; k++) { const cx = itemX(spec, t, k); if (x > cx - 12 && x < cx + spec.len + 12) return true; }
    return false;
}
function logAt(spec, x, t) {
    for (let k = 0; k < spec.n; k++) { const lx = itemX(spec, t, k); if (x > lx + 7 && x < lx + spec.len - 7) return { x: lx, vx: spec.speed * spec.dir }; }
    return null;
}
function padAt(spec, x) { return (spec.pads || []).some((c) => Math.abs(x - (c * CELL + 20)) <= 15); }
function treeAt(spec, col) { return spec.sub === "trees" && spec.cols.includes(col); }
function trainState(spec, t) {
    const p = spec.period, cyc = (((t / 1000 + spec.phase) % p) + p) % p, cross = (W + spec.len) / spec.speed;
    if (cyc < cross) return { x: spec.dir === 1 ? -spec.len + cyc * spec.speed : W - cyc * spec.speed, warn: false };
    return { x: null, warn: cyc > p - spec.warn };
}
function railHit(spec, x, t) {
    const tr = trainState(spec, t);
    return tr.x != null && x > tr.x - 12 && x < tr.x + spec.len + 12;
}
const colOf = (p) => clamp(Math.round((p.x - 20) / CELL), 0, COLS - 1);

/* Diekspos untuk unit test (opsional, tidak dipakai build manifest). */
export const _test = { COLS, CELL, VIS, TARGET, LIVES, W, rowFor, auditLevel, itemX, carHit, logAt, padAt, treeAt, trainState, railHit };

/* =============================================================
   CAMPAIGN — 100 trek handcrafted + endless 101+
============================================================= */
/*
   Satu level = satu trek terukur:
   - target   : jarak baris yang harus dicapai (baris finis).
   - plan     : pola segmen berulang (band) yang mengarahkan komposisi baris;
                generator tetap menjaga constraint keadilan (rest row, gap
                kendaraan, jendela kereta, jalur aman sungai).
   - mods     : cam (kecepatan kamera), traffic (kecepatan kendaraan/log),
                pressure (ramp kesulitan), bot (pace rival).
   - cp       : baris checkpoint; saat pertama kali dicapai pemain mendapat
                grace singkat dan +1 nyawa (maks nyawa awal level).
   Seed tiap trek ada di LEVEL_SEEDS dan diaudit ulang oleh resolveSeed().
*/
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_KEY = "roadCrossingCampaign_v1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_PROGRESS_KEYS = ["roadCrossingBest", "road-crossing-best", "roadCrossingProgress", "roadCrossingLevel"];
const clampLevel = (v) => { const n = Math.floor(Number(v) || 1); return n < 1 ? 1 : n > 9999 ? 9999 : n; };

const BAND_CODES = { w: "warm", b: "breather", s: "safe", d: "road", t: "traffic", r: "river", R: "rail", i: "ice", m: "mixed", g: "gauntlet" };
function parsePlan(spec) {
    return String(spec).trim().split(/\s+/).filter(Boolean).map((tok) => {
        const kind = BAND_CODES[tok[0]] || "mixed";
        return [kind, Math.max(1, parseInt(tok.slice(1), 10) || 4)];
    });
}

function lv(name, def) {
    const target = Math.max(12, def.target | 0);
    return {
        name, target,
        lives: def.lives || 3,
        checkpoints: def.cp || [Math.round(target / 2)],
        plan: parsePlan(def.plan || ""),
        mods: {
            cam: def.cam ?? 1,
            traffic: def.traffic ?? 1,
            pressure: def.pressure ?? 1,
            bot: def.bot ?? 1,
        },
        note: def.note || "",
    };
}

const LEVELS = [
    /* Tier 1 · 1-10 · First Hops */
    lv("First Steps", { target: 16, plan: "w6 b4 w6", cam: 0.86, pressure: 0.65, bot: 0.65, lives: 4, cp: [8], note: "Warm-up: slow camera, quiet roads." }),
    lv("Two-Way Street", { target: 18, plan: "w5 d5 b3 w5", cam: 0.88, pressure: 0.68, bot: 0.66, lives: 4, cp: [9], note: "First real traffic. Look both ways." }),
    lv("Log Ride", { target: 20, plan: "w4 r5 b2 w4 m5", cam: 0.90, pressure: 0.70, bot: 0.67, lives: 4, cp: [10], note: "Ride the logs; the water never waits." }),
    lv("Rail Yard", { target: 22, plan: "w4 R4 b3 w5 m6", cam: 0.92, pressure: 0.72, bot: 0.68, lives: 4, cp: [11], note: "Trains first: watch the blinking lights." }),
    lv("Slippery When Iced", { target: 24, plan: "w4 i4 b3 m6 w7", cam: 0.94, pressure: 0.74, bot: 0.69, lives: 4, cp: [12], note: "Ice keeps you sliding. Plan the exit." }),
    lv("Mixed Traffic", { target: 26, plan: "w4 t6 b2 r5 m9", cam: 0.96, traffic: 1.02, pressure: 0.76, bot: 0.70, cp: [13], note: "Every lane type, one short trek." }),
    lv("Long Haul I", { target: 28, plan: "w5 m8 b3 t6 r6", cam: 0.98, traffic: 1.02, pressure: 0.78, bot: 0.71, cp: [14], note: "The first longer haul. Pace yourself." }),
    lv("River Bend", { target: 30, plan: "w4 r7 b2 m7 R4 w6", cam: 1.00, traffic: 1.04, pressure: 0.80, bot: 0.72, cp: [15], note: "River-heavy bend with a rail chaser." }),
    lv("Rail Runner", { target: 32, plan: "w4 R6 b3 m8 r5 t6", cam: 1.00, traffic: 1.04, pressure: 0.82, bot: 0.73, cp: [16], note: "Back-to-back tracks. Cross on clear." }),
    lv("First Checkpoint", { target: 34, plan: "w4 m8 b2 t8 r6 g6", cam: 1.02, traffic: 1.05, pressure: 0.84, bot: 0.74, cp: [17, 28], note: "Checkpoint trek: mid-level refill." }),

    /* Tier 2 · 11-20 · City Edges */
    lv("Sidewalks", { target: 35, plan: "w4 t7 b2 r6 m7 g8", cam: 1.02, traffic: 1.05, pressure: 0.86, bot: 0.75, cp: [17] }),
    lv("Crosswalk Rush", { target: 36, plan: "w4 t9 b2 r5 R5 m11", cam: 1.03, traffic: 1.06, pressure: 0.87, bot: 0.75, cp: [18] }),
    lv("Canal Street", { target: 36, plan: "w4 r8 b2 t7 m7 g8", cam: 1.03, traffic: 1.06, pressure: 0.88, bot: 0.76, cp: [18] }),
    lv("Freight Line", { target: 37, plan: "w4 R7 b2 m7 r6 t12", cam: 1.04, traffic: 1.06, pressure: 0.89, bot: 0.76, cp: [18] }),
    lv("Ice Rink", { target: 38, plan: "w4 i6 b2 m8 t8 r10", cam: 1.04, traffic: 1.07, pressure: 0.90, bot: 0.77, cp: [19] }),
    lv("Downtown", { target: 38, plan: "w4 t8 b2 m8 r6 R4 g8", cam: 1.05, traffic: 1.07, pressure: 0.91, bot: 0.77, cp: [19] }),
    lv("Riverside", { target: 39, plan: "w4 r9 b2 m6 t8 r11", cam: 1.05, traffic: 1.08, pressure: 0.92, bot: 0.78, cp: [20] }),
    lv("Overpass", { target: 40, plan: "w4 t8 b2 R5 m9 r6 g8", cam: 1.06, traffic: 1.08, pressure: 0.93, bot: 0.78, cp: [20] }),
    lv("Night Shift", { target: 40, plan: "w4 m8 b2 t9 g7 r12", cam: 1.06, traffic: 1.09, pressure: 0.94, bot: 0.79, cp: [20] }),
    lv("City Limit", { target: 41, plan: "w4 g8 b2 m8 t8 R6 r8", cam: 1.07, traffic: 1.09, pressure: 0.95, bot: 0.79, cp: [21, 34], note: "City edge behind you; the wilder roads begin." }),

    /* Tier 3 · 21-30 · Highway Heat */
    lv("Merge Lane", { target: 42, plan: "w4 t9 b2 r6 m8 g15", cam: 1.07, traffic: 1.10, pressure: 0.96, bot: 0.80, cp: [21] }),
    lv("Truck Stop", { target: 42, plan: "w4 t10 b2 m8 r7 g15", cam: 1.08, traffic: 1.10, pressure: 0.97, bot: 0.80, cp: [21] }),
    lv("Fast Lane", { target: 43, plan: "w3 t9 b2 m8 R5 r19", cam: 1.08, traffic: 1.11, pressure: 0.98, bot: 0.81, cp: [22] }),
    lv("Toll Gate", { target: 44, plan: "w4 t8 b2 r7 m8 g19", cam: 1.09, traffic: 1.11, pressure: 0.99, bot: 0.81, cp: [22] }),
    lv("Rest Area", { target: 44, plan: "w5 b3 m7 t8 r8 g17", cam: 1.09, traffic: 1.12, pressure: 1.00, bot: 0.82, cp: [22] }),
    lv("Service Road", { target: 45, plan: "w4 t8 b2 r8 R4 m22", cam: 1.10, traffic: 1.12, pressure: 1.01, bot: 0.82, cp: [23] }),
    lv("Rush Hour", { target: 46, plan: "w4 t10 b2 r7 m9 g18", cam: 1.10, traffic: 1.13, pressure: 1.02, bot: 0.83, cp: [23] }),
    lv("Junction", { target: 46, plan: "w4 R6 b2 t8 m10 r20", cam: 1.11, traffic: 1.13, pressure: 1.03, bot: 0.83, cp: [23] }),
    lv("Beltway", { target: 47, plan: "w4 t9 b2 m9 r8 g20", cam: 1.11, traffic: 1.14, pressure: 1.04, bot: 0.84, cp: [24] }),
    lv("Highway King", { target: 48, plan: "w4 g8 b2 t10 m8 r20", cam: 1.12, traffic: 1.14, pressure: 1.05, bot: 0.84, cp: [24, 40], note: "Highway crown: trucks, gaps and no mercy." }),

    /* Tier 4 · 31-40 · Wetlands */
    lv("Marsh Trail", { target: 48, plan: "w4 r9 b2 m8 t10 g19", cam: 1.12, traffic: 1.15, pressure: 1.06, bot: 0.85, cp: [24] }),
    lv("Lily Pads", { target: 49, plan: "w4 r10 b2 m8 t10 g20", cam: 1.13, traffic: 1.15, pressure: 1.07, bot: 0.85, cp: [25] }),
    lv("Rapids", { target: 50, plan: "w4 r8 b2 g8 m10 t22", cam: 1.13, traffic: 1.16, pressure: 1.08, bot: 0.86, cp: [25] }),
    lv("Delta", { target: 50, plan: "w4 r9 b2 R5 m8 t26", cam: 1.14, traffic: 1.16, pressure: 1.09, bot: 0.86, cp: [25] }),
    lv("Floodplain", { target: 51, plan: "w4 r9 b2 m9 t10 g22", cam: 1.14, traffic: 1.17, pressure: 1.10, bot: 0.87, cp: [26] }),
    lv("Ferry Crossing", { target: 52, plan: "w4 r10 b2 t9 m8 g23", cam: 1.15, traffic: 1.17, pressure: 1.11, bot: 0.87, cp: [26] }),
    lv("Swamp Run", { target: 52, plan: "w4 r9 b2 g8 m10 r23", cam: 1.15, traffic: 1.18, pressure: 1.12, bot: 0.88, cp: [26] }),
    lv("Estuary", { target: 53, plan: "w4 r8 b2 t9 m10 R5 g20", cam: 1.16, traffic: 1.18, pressure: 1.13, bot: 0.88, cp: [27] }),
    lv("Tide Line", { target: 54, plan: "w4 r9 b2 m8 g9 t26", cam: 1.16, traffic: 1.19, pressure: 1.14, bot: 0.89, cp: [27] }),
    lv("Wetland Crown", { target: 54, plan: "w4 g9 b2 r8 m10 t25", cam: 1.17, traffic: 1.19, pressure: 1.15, bot: 0.89, cp: [27, 46], note: "Wetland crown: logs, pads and fast water." }),

    /* Tier 5 · 41-50 · Midpoint */
    lv("Halfway Marker", { target: 55, plan: "w4 m9 b2 t9 r9 g27", cam: 1.17, traffic: 1.20, pressure: 1.16, bot: 0.90, cp: [28], note: "Halfway to the campaign crown." }),
    lv("Split Trail", { target: 55, plan: "w4 r8 b2 R5 m10 t31", cam: 1.18, traffic: 1.20, pressure: 1.17, bot: 0.90, cp: [28] }),
    lv("Old Bridge", { target: 56, plan: "w4 t9 b2 m9 r8 g28", cam: 1.18, traffic: 1.21, pressure: 1.18, bot: 0.91, cp: [28] }),
    lv("Crosswind", { target: 57, plan: "w4 i5 b2 m9 t10 r30", cam: 1.19, traffic: 1.21, pressure: 1.19, bot: 0.91, cp: [29] }),
    lv("Checkpoint City", { target: 57, plan: "w4 m9 b2 t10 g8 r29", cam: 1.19, traffic: 1.22, pressure: 1.20, bot: 0.92, cp: [29, 48], note: "Two checkpoints for a long city trek." }),
    lv("Long Mile", { target: 58, plan: "w4 t9 b2 r8 m10 g29", cam: 1.20, traffic: 1.22, pressure: 1.21, bot: 0.92, cp: [29] }),
    lv("River Mile", { target: 58, plan: "w4 r9 b2 m8 t10 r31", cam: 1.20, traffic: 1.23, pressure: 1.22, bot: 0.93, cp: [29] }),
    lv("Rail Mile", { target: 59, plan: "w4 R6 b2 m9 t9 g30", cam: 1.21, traffic: 1.23, pressure: 1.23, bot: 0.93, cp: [30] }),
    lv("Ice Mile", { target: 60, plan: "w4 i6 b2 m9 t10 g33", cam: 1.21, traffic: 1.24, pressure: 1.24, bot: 0.94, cp: [30] }),
    lv("Midpoint Crown", { target: 60, plan: "w4 g9 b2 m9 r8 t32", cam: 1.22, traffic: 1.24, pressure: 1.25, bot: 0.94, cp: [30, 50], note: "Midpoint crown: the pace never drops." }),

    /* Tier 6 · 51-60 · Outskirts */
    lv("The Outskirts", { target: 61, plan: "w4 m9 b2 t9 g9 r31", cam: 1.22, traffic: 1.25, pressure: 1.26, bot: 0.95, cp: [31] }),
    lv("Dust Road", { target: 61, plan: "w4 t9 b2 r8 m10 r31", cam: 1.23, traffic: 1.25, pressure: 1.27, bot: 0.95, cp: [31] }),
    lv("Freight Yard", { target: 62, plan: "w4 R7 b2 m9 t9 g33", cam: 1.23, traffic: 1.26, pressure: 1.28, bot: 0.96, cp: [31] }),
    lv("Warehouse Row", { target: 62, plan: "w4 t9 b2 m9 g10 r34", cam: 1.24, traffic: 1.26, pressure: 1.29, bot: 0.96, cp: [31] }),
    lv("Canal Lock", { target: 63, plan: "w4 r9 b2 m8 t10 g35", cam: 1.24, traffic: 1.27, pressure: 1.30, bot: 0.97, cp: [32] }),
    lv("Old Mill", { target: 63, plan: "w4 m9 b2 R5 t10 g36", cam: 1.25, traffic: 1.27, pressure: 1.31, bot: 0.97, cp: [32] }),
    lv("Scrapyard", { target: 64, plan: "w4 g9 b2 t10 m8 r37", cam: 1.25, traffic: 1.28, pressure: 1.32, bot: 0.98, cp: [32] }),
    lv("Quarry", { target: 64, plan: "w4 i6 b2 m9 g9 t38", cam: 1.26, traffic: 1.28, pressure: 1.33, bot: 0.98, cp: [32] }),
    lv("Long Road", { target: 65, plan: "w4 t9 b2 m9 r9 g37", cam: 1.26, traffic: 1.29, pressure: 1.34, bot: 0.99, cp: [33] }),
    lv("Outskirts Crown", { target: 65, plan: "w4 g9 b2 m9 t10 r36", cam: 1.27, traffic: 1.29, pressure: 1.35, bot: 0.99, cp: [33, 55], note: "Outskirts crown: traffic and water trade blows." }),

    /* Tier 7 · 61-70 · Nightfall */
    lv("Nightfall", { target: 66, plan: "w4 m9 b2 t10 g9 r34", cam: 1.27, traffic: 1.30, pressure: 1.36, bot: 1.00, cp: [33] }),
    lv("Neon Road", { target: 66, plan: "w4 t9 b2 r8 m10 g37", cam: 1.28, traffic: 1.30, pressure: 1.37, bot: 1.00, cp: [33] }),
    lv("Dark River", { target: 67, plan: "w4 r9 b2 m9 t10 r38", cam: 1.28, traffic: 1.31, pressure: 1.38, bot: 1.01, cp: [34] }),
    lv("Ghost Train", { target: 67, plan: "w4 R7 b2 m9 g9 t41", cam: 1.29, traffic: 1.31, pressure: 1.39, bot: 1.01, cp: [34] }),
    lv("Midnight Ice", { target: 68, plan: "w4 i7 b2 m9 t9 g41", cam: 1.29, traffic: 1.32, pressure: 1.40, bot: 1.02, cp: [34] }),
    lv("Blackout", { target: 68, plan: "w4 m9 b2 t10 g9 r38", cam: 1.30, traffic: 1.32, pressure: 1.41, bot: 1.02, cp: [34] }),
    lv("Moonlit Mile", { target: 69, plan: "w4 t9 b2 r9 m9 g41", cam: 1.30, traffic: 1.33, pressure: 1.42, bot: 1.03, cp: [35] }),
    lv("Owl Run", { target: 69, plan: "w4 r9 b2 m9 t9 r41", cam: 1.31, traffic: 1.33, pressure: 1.43, bot: 1.03, cp: [35] }),
    lv("Starless", { target: 70, plan: "w4 g9 b2 m9 t9 g41", cam: 1.31, traffic: 1.34, pressure: 1.44, bot: 1.04, cp: [35] }),
    lv("Night Crown", { target: 70, plan: "w4 g9 b2 t10 m9 g42", cam: 1.32, traffic: 1.34, pressure: 1.45, bot: 1.04, cp: [35, 60], note: "Night crown: the dark hides nothing from the audit." }),

    /* Tier 8 · 71-80 · Storm */
    lv("Storm Front", { target: 71, plan: "w4 m9 b2 t10 g9 r40", cam: 1.32, traffic: 1.35, pressure: 1.46, bot: 1.05, cp: [36] }),
    lv("Headwind", { target: 71, plan: "w4 t9 b2 r9 m9 g41", cam: 1.33, traffic: 1.35, pressure: 1.47, bot: 1.05, cp: [36] }),
    lv("Lightning Row", { target: 72, plan: "w4 R6 b2 m9 g9 t44", cam: 1.33, traffic: 1.36, pressure: 1.48, bot: 1.06, cp: [36] }),
    lv("Flash Flood", { target: 72, plan: "w4 r10 b2 m9 g10 r41", cam: 1.34, traffic: 1.36, pressure: 1.49, bot: 1.06, cp: [36] }),
    lv("Gale", { target: 73, plan: "w4 m9 b2 t9 g9 i41", cam: 1.34, traffic: 1.37, pressure: 1.50, bot: 1.07, cp: [37] }),
    lv("Hail Road", { target: 73, plan: "w4 t9 b2 g9 m9 r41", cam: 1.35, traffic: 1.37, pressure: 1.51, bot: 1.07, cp: [37] }),
    lv("Thunder Pass", { target: 74, plan: "w4 g9 b2 m9 t9 g43", cam: 1.35, traffic: 1.38, pressure: 1.52, bot: 1.08, cp: [37] }),
    lv("Whiteout", { target: 74, plan: "w4 i7 b2 m9 g9 t47", cam: 1.36, traffic: 1.38, pressure: 1.53, bot: 1.08, cp: [37] }),
    lv("Eye of Storm", { target: 75, plan: "w4 m9 b2 g9 t9 r43", cam: 1.36, traffic: 1.39, pressure: 1.54, bot: 1.09, cp: [38] }),
    lv("Storm Crown", { target: 75, plan: "w4 g9 b2 m9 t10 g44", cam: 1.37, traffic: 1.39, pressure: 1.55, bot: 1.09, cp: [38, 64], note: "Storm crown: the camera never blinks." }),

    /* Tier 9 · 81-90 · Summit */
    lv("Summit Gate", { target: 76, plan: "w4 m9 b2 g9 t9 r43", cam: 1.37, traffic: 1.40, pressure: 1.56, bot: 1.10, cp: [38] }),
    lv("Thin Air", { target: 76, plan: "w4 t9 b2 g9 m10 g44", cam: 1.38, traffic: 1.40, pressure: 1.57, bot: 1.10, cp: [38] }),
    lv("Cliff Edge", { target: 77, plan: "w4 g9 b2 r9 m9 g47", cam: 1.38, traffic: 1.41, pressure: 1.58, bot: 1.11, cp: [39] }),
    lv("Ice Peak", { target: 77, plan: "w4 i7 b2 m9 g9 t49", cam: 1.39, traffic: 1.41, pressure: 1.59, bot: 1.11, cp: [39] }),
    lv("Ridge Line", { target: 78, plan: "w4 m9 b2 t9 g9 r47", cam: 1.39, traffic: 1.42, pressure: 1.60, bot: 1.12, cp: [39] }),
    lv("Avalanche", { target: 78, plan: "w4 g9 b2 m9 t10 g46", cam: 1.40, traffic: 1.42, pressure: 1.61, bot: 1.12, cp: [39] }),
    lv("High Pass", { target: 79, plan: "w4 t9 b2 R6 m9 g50", cam: 1.40, traffic: 1.43, pressure: 1.62, bot: 1.13, cp: [40] }),
    lv("Cold Snap", { target: 79, plan: "w4 i7 b2 g9 m9 t51", cam: 1.41, traffic: 1.43, pressure: 1.63, bot: 1.13, cp: [40] }),
    lv("Final Ridge", { target: 80, plan: "w4 g9 b2 m9 t9 g49", cam: 1.41, traffic: 1.44, pressure: 1.64, bot: 1.14, cp: [40] }),
    lv("Summit Crown", { target: 80, plan: "w4 g9 b2 m9 t10 g50", cam: 1.42, traffic: 1.44, pressure: 1.65, bot: 1.14, cp: [40, 68], note: "Summit crown: one tier left." }),

    /* Tier 10 · 91-100 · Legend */
    lv("Legend Gate", { target: 80, plan: "w4 m9 b2 g9 t10 g48", cam: 1.42, traffic: 1.45, pressure: 1.66, bot: 1.15, cp: [40] }),
    lv("Last River", { target: 81, plan: "w4 r10 b2 m9 g9 r50", cam: 1.43, traffic: 1.45, pressure: 1.67, bot: 1.15, cp: [41] }),
    lv("Last Rail", { target: 81, plan: "w4 R7 b2 m9 g9 t55", cam: 1.43, traffic: 1.45, pressure: 1.68, bot: 1.16, cp: [41] }),
    lv("Last Ice", { target: 82, plan: "w4 i7 b2 g9 m9 t55", cam: 1.44, traffic: 1.45, pressure: 1.69, bot: 1.16, cp: [41] }),
    lv("Longest Night", { target: 82, plan: "w4 g9 b2 m9 t9 g53", cam: 1.44, traffic: 1.45, pressure: 1.70, bot: 1.17, cp: [41] }),
    lv("Ninety-Six", { target: 83, plan: "w4 m9 b2 g9 t9 r55", cam: 1.45, traffic: 1.45, pressure: 1.71, bot: 1.17, cp: [42] }),
    lv("Ninety-Seven", { target: 83, plan: "w4 g9 b2 m9 t10 g53", cam: 1.45, traffic: 1.45, pressure: 1.72, bot: 1.18, cp: [42] }),
    lv("Ninety-Eight", { target: 84, plan: "w4 t9 b2 g9 m9 g55", cam: 1.46, traffic: 1.45, pressure: 1.73, bot: 1.18, cp: [42] }),
    lv("Ninety-Nine", { target: 84, plan: "w4 g9 b2 m9 g9 t55", cam: 1.47, traffic: 1.45, pressure: 1.74, bot: 1.19, cp: [42] }),
    lv("The Long Walk", { target: 86, plan: "w4 g10 b2 m10 g10 t10 g40", cam: 1.47, traffic: 1.45, pressure: 1.75, bot: 1.20, cp: [43, 66, 80], note: "Level 100: beat it to unlock the endless generator." }),
];

/* Seed campaign terkurasi (satu per level, urutan sama dengan LEVELS).
   resolveSeed() mengaudit ulang saat load supaya trek tidak pernah tidak adil. */
const LEVEL_SEEDS = [
    2654435769, 1013904242, 3668340011, 2027808484, 387276957, 3041712726, 1401181199, 4055616968, 2415085441, 774553914,
    3428989683, 1788458156, 147926629, 2802362398, 1161830871, 3816266640, 2175735113, 535203586, 3189639355, 1549107828,
    4203543597, 2563012070, 922480543, 3576916312, 1936384785, 295853258, 2950289027, 1309757500, 3964193269, 2323661742,
    683130215, 3337565984, 1697034457, 56502930, 2710938699, 1070407172, 3724842941, 2084311414, 443779887, 3098215656,
    1457684129, 4112119898, 2471588371, 831056844, 3485492613, 1844961086, 204429559, 2858865328, 1218333801, 3872769570,
    2232238043, 591706516, 3246142285, 1605610758, 4260046527, 2619515000, 978983473, 3633419242, 1992887715, 352356188,
    3006791957, 1366260430, 4020696199, 2380164672, 739633145, 3394068914, 1753537387, 113005860, 2767441629, 1126910102,
    3781345871, 2140814344, 500282817, 3154718586, 1514187059, 4168622828, 2528091301, 887559774, 3541995543, 1901464016,
    260932489, 2915368258, 1274836731, 3929272500, 2288740973, 648209446, 3302645215, 1662113688, 21582161, 2676017930,
    1035486403, 3689922172, 2049390645, 408859118, 3063294887, 1422763360, 4077199129, 2436667602, 796136075, 3450571844,
];
LEVELS.forEach((l, i) => { l.id = i + 1; l.seed = LEVEL_SEEDS[i] || 0; });

function worldFor(level) {
    return {
        key: (level.endless ? "endless" : "lv") + level.id,
        target: level.target,
        plan: level.plan,
        checkpoints: level.checkpoints || [],
        traffic: level.mods.traffic,
        pressure: level.mods.pressure,
    };
}

/* 101+ : generator segmen endless, deterministik dari nomor level. */
function genEndlessLevel(num) {
    const n = clampLevel(num);
    const k = n - CAMPAIGN_TOTAL;
    const tier = Math.floor((k - 1) / 10);
    const cycle = (k - 1) % 5;
    const themes = ["m8 b2 t8 g8", "w4 r9 b2 m9 g8", "w4 R6 b2 m9 g9", "w4 i6 b2 m9 g9", "w5 g10 b2 m10 g9"];
    const target = Math.min(96, 84 + tier * 2 + cycle);
    const level = {
        id: n, idx: n, endless: true,
        name: "Endless " + k + " · Tier " + (tier + 1),
        target,
        lives: 3,
        checkpoints: [Math.round(target / 2)],
        plan: parsePlan(themes[cycle]),
        mods: {
            cam: Math.min(1.6, 1.45 + tier * 0.01),
            traffic: Math.min(1.6, 1.45 + tier * 0.01),
            pressure: Math.min(1.9, 1.7 + tier * 0.02),
            bot: Math.min(1.3, 1.2 + tier * 0.01),
        },
        note: "Endless generator · tier " + (tier + 1),
    };
    level.world = worldFor(level);
    level.seed = resolveSeed(((n * 2654435761) ^ 0x9e3779b9) >>> 0, level.world);
    return level;
}

function levelFor(num) {
    const n = clampLevel(num);
    if (n <= CAMPAIGN_TOTAL) {
        const base = LEVELS[n - 1];
        const world = worldFor(base);
        return { ...base, idx: n, endless: false, world, seed: resolveSeed(base.seed, world) };
    }
    return genEndlessLevel(n);
}

function defaultCampaign() {
    return { schemaVersion: CAMPAIGN_SCHEMA, level: 1, best: 1, bestRow: 0 };
}

function loadCampaign() {
    try {
        /* Progress lama (skor baris acak) tidak dipakai lagi: reset sekali. */
        for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (!raw) return defaultCampaign();
        const data = JSON.parse(raw);
        if (!data || data.schemaVersion !== CAMPAIGN_SCHEMA) return defaultCampaign();
        return {
            schemaVersion: CAMPAIGN_SCHEMA,
            level: clampLevel(data.level),
            best: Math.max(1, clampLevel(data.best)),
            bestRow: Math.max(0, Math.floor(Number(data.bestRow) || 0)),
        };
    } catch (_) {
        return defaultCampaign();
    }
}

function saveCampaign(prog) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            schemaVersion: CAMPAIGN_SCHEMA,
            level: clampLevel(prog.level),
            best: Math.max(1, clampLevel(prog.best)),
            bestRow: Math.max(0, Math.floor(Number(prog.bestRow) || 0)),
        }));
    } catch (_) { /* storage blocked */ }
}

Object.assign(_test, {
    LEVELS, LEVEL_SEEDS, CAMPAIGN_TOTAL, CAMPAIGN_KEY, CAMPAIGN_SCHEMA,
    levelFor, worldFor, genEndlessLevel, loadCampaign, saveCampaign,
    resolveSeed, parsePlan, bandWeights, DEFAULT_WORLD,
});

/* =============================================================
   MOUNT
============================================================= */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;
    ensureGameStyle(META.id, GAME_CSS);

    /* ---------- campaign (solo vs Bot) ----------
       Online tetap race klasik tanpa campaign. Progress solo memakai key baru
       (roadCrossingCampaign_v1) sehingga skor baris lama tidak bocor. */
    let campaign = online ? null : loadCampaign();
    let levelNum = campaign ? clampLevel(campaign.level) : 1;
    let bestLevel = campaign ? campaign.best : 0;
    const CLASSIC_LEVEL = {
        id: 0, idx: 0, name: "Classic Race", target: TARGET, lives: LIVES,
        checkpoints: [], plan: [], mods: { cam: 1, traffic: 1, pressure: 1, bot: 1 }, endless: false,
    };
    const currentLevelFor = (n) => online
        ? { ...CLASSIC_LEVEL, world: { ...DEFAULT_WORLD, key: "online" } }
        : levelFor(n);
    let currentLevel = currentLevelFor(levelNum);

    /* ---------- state lokal (tidak diserialisasi) ---------- */
    let destroyed = false, paused = false, pausedAt = 0, raf = null, lastT = 0, forcePub = false;
    const ui = { help: false, cheats: false };
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("road-crossing-help-seen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        ui.help = true;
        try { localStorage.setItem("road-crossing-help-seen", "1"); } catch (_) { /* storage blocked */ }
    }
    const cheats = { god: false, slow: false, freeze: false, fast: false };
    let cheatsUsed = false;
    const view = {
        seed: -1, gt: 0, camY: 0, lastPhase: "", staticKey: "",
        disp: [{ x: 140, row: 0, lift: 0 }, { x: 260, row: 0, lift: 0 }],
        anim: [null, null], toast: null, lastPub: 0, botNext: 0, botFwd: 0,
    };
    const padTimers = new Map();
    const offs = [];
    const SLOT_COLOR = ["#f59e0b", "#3b82f6"];
    const SLOT_NAME = ["Chick", "Duck"];
    const god = (a) => !online && cheats.god && a === playerIndex;

    /* ---------- shell (UI minimalis) ---------- */
    /* ---------- shell (UI kit) ---------- */
    const shell = createGameShell(root, {
      prefix: "rc",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["wave", "hp"],
        keys: { level: "level", score: "score", best: "best" },
        keyAttrs: {},
        values: { level: "Lv 1", score: 0, best: "1" },
      },
      info: [
        { raw: '<span class="rc-chip"><i class="rc-dot" data-dot="0"></i><span data-name="0">You</span><svg class="rc-heart" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.7-10-9.3C.6 8.6 2.6 5 6 5c2.2 0 3.7 1.2 6 3.6C14.3 6.2 15.8 5 18 5c3.4 0 5.4 3.6 4 6.7C19.5 16.3 12 21 12 21z"/></svg><b data-lives="0">' + LIVES + '</b><span class="rc-bar"><i data-bar="0"></i></span></span>' },
        { raw: '<span class="rc-chip"><i class="rc-dot" data-dot="1"></i><span data-name="1">Rival</span><b data-score="1">0</b><small>/<span data-target>' + TARGET + '</span></small><svg class="rc-heart" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.7-10-9.3C.6 8.6 2.6 5 6 5c2.2 0 3.7 1.2 6 3.6C14.3 6.2 15.8 5 18 5c3.4 0 5.4 3.6 4 6.7C19.5 16.3 12 21 12 21z"/></svg><b data-lives="1">' + LIVES + '</b><span class="rc-bar"><i data-bar="1"></i></span></span>' },
        { raw: '<span class="rc-chip"><small>TIME</small><b data-timer>0:00</b></span>' },
        { raw: '<span class="rc-chip" data-levelchip><b data-levelname>Level 1</b></span>' },
        { raw: '<span class="rc-chip" data-status-wrap data-state="ready"><i class="rc-status-dot"></i><span data-status>Ready</span></span>' },
        { raw: '<span class="rc-chip" data-first-chip>FIRST <b data-first>—</b></span>' },
        { raw: '<span class="rc-chip rc-badge" data-cheatbadge hidden>CHEATS</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", `
            <svg class="rc-svg" data-svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Road Crossing board">
              <defs><linearGradient id="rc-danger" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ef4444" stop-opacity="0"/><stop offset="1" stop-color="#ef4444" stop-opacity=".55"/></linearGradient></defs>
              <g data-g="rows"></g><g data-g="items"></g><g data-g="players"></g><g data-g="fx"></g>
              <rect data-g="danger" x="0" y="${H - 60}" width="${W}" height="60" fill="url(#rc-danger)" opacity="0"/>
              <rect data-g="hit" x="0" y="0" width="${W}" height="${H}" fill="transparent"/>
            </svg>`);
          mk("div", { class: "rc-toast", "data-toast": "", hidden: "" }, board);
          return {};
        },
      },
      overlays: {
        intro: {
          title: "Road Crossing",
          body: `<span class="rc-role" data-role>Preparing the race…</span><ul class="rc-bullets"><li>Reach the checkered line at row <b data-target>${TARGET}</b> before your rival. <b data-lives-note>${LIVES}</b> lives each.</li><li>The camera <b>never stops</b> — fall behind and you lose a life.</li><li>Cross roads through gaps, ride logs, wait out trains.</li></ul><p class="rc-note" data-levelnote></p>`,
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="start">Start level</button><button class="gui-btn" type="button" data-act="prev" data-prev hidden>Previous level</button><button class="gui-btn" type="button" data-help>How to play</button></div></div>',
        },
        count: {
          title: "",
          body: '<div class="rc-count" data-count>3</div><p class="rc-note" data-countnote></p>',
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        end: {
          title: '<span data-endtitle>Finished</span>',
          body: '<p data-endreason></p><div class="rc-stats" data-endstats></div><p class="rc-note" data-endbest></p>',
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="restart" data-restart-label>Rematch</button><button class="gui-btn" type="button" data-exit>Exit game</button></div></div>',
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: [
              "Be the first to reach the checkered finish line (the row target is shown in the HUD). Losing all lives eliminates you.",
              "Campaign: clear a trek to unlock the next level. 100 handcrafted treks, then the endless generator from 101+.",
              "Checkpoints on the trek grant a short grace and +1 life (up to the level's starting lives).",
              "A coin flip decides who moves first — the other joins 0.7s later.",
              "Your character, P1/P2 slot and spawn side are randomized every match (also in multiplayer).",
            ] },
            { title: "Camera", items: ["The camera scrolls forward non-stop and speeds up as the leader advances. Drop below the screen and you lose a life."] },
            { title: "Controls", items: [
              "Keyboard: WASD / arrows, Space = hop forward. R restart, P pause (vs Bot), H help, C cheats.",
              "Mouse: click a tile to hop toward it. Touch: swipe or tap a tile, or use the D-pad (hold to repeat).",
            ] },
            { title: "Hazards", items: [
              "Cars & trucks — cross through the gaps.",
              "Highway — fast traffic, time your hops.",
              "Logs — ride them; touching water is fatal.",
              "Lily pads — safe static spots on the river.",
              "Rapids — logs drift fast, don't ride off the edge.",
              "Train — red lights blink 1.5s before it arrives. Cross only on clear tracks.",
              "Trees & rocks — block your hop, go around.",
              "Ice — you keep sliding until you leave the ice.",
            ] },
            { title: "Fair play", items: [
              "Every 7th row is safe grass. Levels are generated with guaranteed car gaps, log coverage and train windows — every seed is winnable.",
              "Cheats (solo vs Bot only) disable best-score saving. In online rooms the host simulates the world; pause & cheats are disabled.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close-cheats",
          toggles: [
            { key: "cheat", value: "god", label: "God mode (invincible)" },
            { key: "cheat", value: "slow", label: "Slow motion world" },
            { key: "cheat", value: "freeze", label: "Freeze camera" },
            { key: "cheat", value: "fast", label: "Quick hops" },
          ],
          cardActions: [
            { key: "cheatbtn", value: "lives", label: "+3 lives" },
            { key: "cheatbtn", value: "warp", label: "Warp +5 rows" },
          ],
          note: "Using cheats disables best-score saving. Available in solo vs Bot only.",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const controls = mk("div", { class: "rc-controls" }, padEl);
          const dpad = mk("div", { class: "rc-dpad", "data-pad": "", "aria-label": "Direction pad" }, controls);
          for (const [dir, d] of [["up", "M6 15l6-7 6 7"], ["left", "M15 6l-7 6 7 6"], ["down", "M6 9l6 7 6-7"], ["right", "M9 6l7 6-7 6"]]) {
            mk("span", {}, dpad);
            const b = mk("button", { class: "rc-dbtn", type: "button", "data-dir": dir, "aria-label": "Hop " + dir }, dpad);
            b.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`);
          }
          mk("div", { class: "rc-side" }, controls).insertAdjacentHTML("beforeend", '<span class="rc-hint">WASD / arrows · click a tile · swipe · hold D-pad</span>');
        },
      },
    });

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    /* UI-kit alias: tombol/atribut lama dipertahankan. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelector("[data-cheats]")?.setAttribute("data-btncheats", "");
    root.querySelector("[data-pause]")?.setAttribute("data-btnpause", "");
    const pb = root.querySelector("[data-pause]");
    pb?.querySelector(".gui-btn-label")?.setAttribute("data-pause-label", "");
    if (pb && pb.querySelector("svg")) {
        const ico = document.createElement("span");
        ico.setAttribute("data-pause-ico", "");
        pb.querySelector("svg").replaceWith(ico);
    }
    root.querySelector("[data-resume]")?.setAttribute("data-pause", "");
    root.querySelector("[data-help-close]")?.setAttribute("data-close", "help");
    root.querySelector("[data-close-cheats]")?.setAttribute("data-close", "cheats");
    const svg = $("[data-svg]");
    const rowsG = $('[data-g="rows"]'), itemsG = $('[data-g="items"]'), playersG = $('[data-g="players"]'), fxG = $('[data-g="fx"]');
    const dangerRect = $('[data-g="danger"]'), hitRect = $('[data-g="hit"]');
    const hud = {
        name: [$('[data-name="0"]'), $('[data-name="1"]')],
        score: [$('[data-hud="score"]'), $('[data-score="1"]')],
        lives: [$('[data-lives="0"]'), $('[data-lives="1"]')],
        dot: [$('[data-dot="0"]'), $('[data-dot="1"]')],
        bar: [$('[data-bar="0"]'), $('[data-bar="1"]')],
        level: $('[data-hud="level"]'), levelName: $("[data-levelname]"),
        timer: $("[data-timer]"), status: $("[data-status]"), statusWrap: $("[data-status-wrap]"),
        cheatBadge: $("[data-cheatbadge]"), first: $("[data-first]"),
        pauseLabel: $("[data-pause-label]"), pauseIcon: $("[data-pause-ico]"),
    };
    const ov = { intro: $('[data-ov="intro"]'), count: $('[data-ov="count"]'), pause: $('[data-ov="pause"]'), end: $('[data-ov="end"]'), cheat: $('[data-ov="cheat"]'), help: $('[data-ov="help"]') };
    const el = {
        role: $("[data-role]"), best: $('[data-hud="best"]'), count: $("[data-count]"), countNote: $("[data-countnote]"),
        endTitle: $("[data-endtitle]"), endReason: $("[data-endreason]"), endStats: $("[data-endstats]"), endBest: $("[data-endbest]"),
        levelNote: $("[data-levelnote]"), livesNote: $("[data-lives-note]"), restartLabel: $("[data-restart-label]"), prev: $("[data-prev]"),
        toast: $("[data-toast]"),
    };
    if (online) { $('[data-btncheats]').style.display = "none"; $('[data-btnpause]').style.display = "none"; }

    /* ---------- nama & slot ---------- */
    function rivalName() {
        if (!online) return "Bot";
        const p = roomData?.players;
        const r = Array.isArray(p) ? p[1 - playerIndex] : p?.[1 - playerIndex] ?? p?.[String(1 - playerIndex)];
        return r?.name || "Rival";
    }
    const nameOf = (i) => (i === playerIndex ? playerName || "You" : rivalName());
    const slotOf = (i) => (state ? state.slots[i] : i);

    /* ---------- state serializable ---------- */
    function mkPlayer(slot, lives) {
        const x = (slot === 0 ? 3 : 6) * CELL + 20;
        return { row: 0, x, lives, maxRow: 0, alive: true, invulnUntil: 0, nextHopAt: 0, releaseAt: 0, slide: null, fx: null, cpNext: 0 };
    }
    function initState() {
        const lvl = currentLevel;
        const world = lvl.world || worldFor(lvl);
        /* Online: trek klasik dengan seed acak yang diaudit. Solo: seed level campaign. */
        const seed = online ? pickSeed(world) : lvl.seed;
        const flip = Math.random() < 0.5;
        return {
            seed, world,
            level: { idx: lvl.idx || 1, name: lvl.name, target: lvl.target, endless: !!lvl.endless, mods: lvl.mods },
            target: lvl.target,
            livesMax: lvl.lives,
            checkpoints: online ? [] : (lvl.checkpoints || []).slice(),
            nextLevel: null, cleared: false,
            phase: "intro", // intro | countdown | running | finished
            gt: 0, camY: 0, cdEnd: 0, camStartAt: 0, finishGt: 0,
            firstMover: Math.random() < 0.5 ? 0 : 1, // koin: siapa jalan duluan
            slots: flip ? [0, 1] : [1, 0],           // karakter + sisi spawn acak
            pnum: Math.random() < 0.5 ? [1, 2] : [2, 1], // posisi P1/P2 acak (multiplayer & vs bot)
            players: [mkPlayer(flip ? 0 : 1, lvl.lives), mkPlayer(flip ? 1 : 0, lvl.lives)],
            winner: null, reason: "",
        };
    }
    const rowAt = (i) => rowFor(state.seed, i, state.world);
    function beginCountdown() {
        state.phase = "countdown";
        state.cdEnd = state.gt + COUNTDOWN_MS;
        state.camStartAt = state.cdEnd + CAM_DELAY;
        const f = state.firstMover;
        state.players[f].releaseAt = state.cdEnd;
        state.players[1 - f].releaseAt = state.cdEnd + RELEASE_STAGGER;
        publish();
    }
    function loadLevel(n, start = true) {
        if (!online) levelNum = clampLevel(n);
        currentLevel = currentLevelFor(levelNum);
        state = initState();
        cheatsUsed = cheats.god || cheats.slow || cheats.freeze || cheats.fast;
        paused = false; pausedAt = 0;
        ui.help = false; ui.cheats = false;
        view.anim = [null, null];
        view.botNext = 0; view.botFwd = 0;
        view.staticKey = "";
        if (start) beginCountdown();
        else publish();
    }
    function newGame(n) {
        loadLevel(typeof n === "number" ? n : levelNum, true);
    }

    /* ---------- aksi (template pattern) ---------- */
    function publish() {
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }
    function applyAction(action, actor) {
        if (destroyed || !state || !action || typeof action.type !== "string") return;
        actor = actor === 1 ? 1 : 0;
        if (action.type === "start") { if (state.phase === "intro") beginCountdown(); return; }
        if (action.type === "prev") { if (!online) loadLevel(Math.max(1, levelNum - 1), false); return; }
        if (action.type === "restart") {
            if (!online && state.phase === "finished" && state.cleared && state.nextLevel) newGame(state.nextLevel);
            else newGame(levelNum);
            return;
        }
        if (action.type !== "hop" || state.phase !== "running") return;
        const p = state.players[actor];
        if (!p || !p.alive) return;
        const dr = Math.sign(Number(action.dr) || 0), dc = Math.sign(Number(action.dc) || 0);
        if ((dr !== 0) === (dc !== 0)) return; // tepat satu sumbu
        if (state.gt < p.releaseAt || state.gt < p.nextHopAt || p.slide) return;
        performHop(actor, dr, dc);
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }

    /* ---------- gerakan & fisika ---------- */
    function performHop(a, dr, dc) {
        const p = state.players[a];
        const nr = p.row + dr, nc = clamp(colOf(p) + dc, 0, COLS - 1);
        if (nr < 0 || nr < Math.floor(state.camY)) return;
        const sp = rowAt(nr);
        if (treeAt(sp, nc)) { p.nextHopAt = state.gt + 120; return; } // terhalang pohon/batu
        const x0 = p.x, r0 = p.row;
        p.row = nr; p.x = nc * CELL + 20;
        p.maxRow = Math.max(p.maxRow, nr);
        p.nextHopAt = state.gt + (!online && cheats.fast && a === playerIndex ? FAST_HOP_MS : HOP_MS);
        p.slide = sp.type === "ice" ? { dr, dc, nextAt: state.gt + SLIDE_MS } : null;
        view.anim[a] = { x0, r0, x1: p.x, r1: nr, t0: performance.now(), dur: 90, arc: dr !== 0 };
        updateCheckpoint(a);
        stepPlayer(a, 0); // cek pendaratan langsung
        if (p.alive && p.maxRow >= state.target) return finish(a, nameOf(a) + " reached row " + state.target + ".");
        forcePub = true;
    }

    function updateCheckpoint(a) {
        if (online || a !== playerIndex || !state) return;
        const p = state.players[a], cps = state.checkpoints || [];
        while (p.cpNext < cps.length && p.maxRow >= cps[p.cpNext]) {
            const row = cps[p.cpNext++];
            p.lives = Math.min(state.livesMax, p.lives + 1);
            p.invulnUntil = Math.max(p.invulnUntil, state.gt + 1200);
            toast("Checkpoint row " + row + " · +1 life");
            forcePub = true;
        }
    }

    function stepPlayer(a, wdt) {
        const p = state.players[a];
        if (!p.alive || state.phase !== "running" || state.gt < p.releaseAt) return;
        /* es: luncur sampai keluar es / terhalang */
        if (p.slide && state.gt >= p.slide.nextAt) {
            const { dr, dc } = p.slide;
            const nr = p.row + dr, nc = clamp(colOf(p) + dc, 0, COLS - 1);
            const sp = rowAt(nr);
            if (sp.type === "ice" && !treeAt(sp, nc) && nr >= Math.floor(state.camY) && (nr !== p.row || nc !== colOf(p))) {
                const x0 = p.x, r0 = p.row;
                p.row = nr; p.x = nc * CELL + 20; p.maxRow = Math.max(p.maxRow, nr);
                view.anim[a] = { x0, r0, x1: p.x, r1: nr, t0: performance.now(), dur: 70, arc: false };
                p.slide.nextAt = state.gt + SLIDE_MS;
                updateCheckpoint(a);
                if (p.maxRow >= state.target) return finish(a, nameOf(a) + " reached row " + state.target + ".");
            } else p.slide = null;
        }
        const spec = rowAt(p.row);
        const inv = state.gt < p.invulnUntil || god(a);
        if (spec.type === "river") {
            if (!padAt(spec, p.x)) {
                const lg = logAt(spec, p.x, state.gt);
                if (lg) {
                    p.x += lg.vx * wdt;
                    if (p.x < 10 || p.x > W - 10) return hitPlayer(a, "Fell off the log", "splash");
                    if (!logAt(spec, p.x, state.gt) && !padAt(spec, p.x)) return hitPlayer(a, "Swept away by the river", "splash");
                } else if (!inv) return hitPlayer(a, "Swept away by the river", "splash");
            }
        } else if (!inv && spec.type === "road" && carHit(spec, p.x, state.gt)) return hitPlayer(a, "Flattened by traffic", "crash");
        else if (!inv && spec.type === "rail" && railHit(spec, p.x, state.gt)) return hitPlayer(a, "Hit by the train", "zap");
        if (p.row < state.camY - 0.55) return hitPlayer(a, "Left behind by the camera", "cam");
    }

    function respawn(a, startRow, invMs) {
        const p = state.players[a];
        let r = Math.max(startRow ?? p.row, Math.floor(state.camY) + 2);
        while (r < state.target) {
            const sp = rowAt(r);
            if (sp.type === "grass" || sp.type === "ice") {
                const cands = [sp.path, sp.path - 1, sp.path + 1, ...Array(COLS).keys()];
                const c = cands.find((c) => c >= 0 && c < COLS && !treeAt(sp, c));
                if (c != null) { p.row = r; p.x = c * CELL + 20; break; }
            }
            r++;
        }
        if (r >= state.target) { p.row = state.target - 1; p.x = rowAt(state.target - 1).path * CELL + 20; }
        p.maxRow = Math.max(p.maxRow, p.row);
        p.invulnUntil = state.gt + (invMs ?? INVULN_MS);
        p.slide = null;
        view.anim[a] = null;
        view.disp[a] = { x: p.x, row: p.row, lift: 0 };
    }

    function hitPlayer(a, reason, kind) {
        const p = state.players[a];
        if (!p.alive) return;
        if (god(a)) { respawn(a, p.row, 900); return; } // cheat: selamat gratis
        p.lives -= 1;
        p.fx = { kind, x: p.x, row: p.row, until: state.gt + 550 };
        forcePub = true;
        if (p.lives <= 0) {
            p.alive = false;
            const other = state.players[1 - a];
            if (!other.alive) finish(null, "Both runners are down.");
            else finish(1 - a, nameOf(a) + " ran out of lives.");
            return;
        }
        respawn(a);
        toast(nameOf(a) + " lost a life — " + reason.toLowerCase());
    }

    function finish(winner, reason) {
        if (state.phase === "finished") return;
        state.phase = "finished";
        state.winner = winner;
        state.reason = reason;
        state.finishGt = state.gt;
        const won = winner === playerIndex;
        state.cleared = !online && won && !cheatsUsed;
        if (!online && !cheatsUsed && campaign) {
            const mine = state.players[playerIndex].maxRow;
            campaign.bestRow = Math.max(campaign.bestRow, mine);
            if (state.cleared) {
                const next = levelNum + 1;
                /* Replay level lama tidak boleh menurunkan progres campaign. */
                campaign.level = Math.max(campaign.level, next);
                campaign.best = Math.max(campaign.best, next);
                state.nextLevel = next;
            }
            saveCampaign(campaign);
            bestLevel = campaign.best;
        }
        view.staticKey = "";
        publish();
    }

    /* ---------- Bot (mode ai, actor 1) ---------- */
    function botSafe(p, dr, dc, look) {
        const nr = p.row + dr, nc = clamp(colOf(p) + dc, 0, COLS - 1);
        if (nr < 0 || nr < Math.floor(state.camY)) return false;
        const sp = rowAt(nr), nx = nc * CELL + 20, t = state.gt;
        if (sp.type === "grass") return !treeAt(sp, nc);
        if (sp.type === "ice") return true;
        if (sp.type === "road") return !carHit(sp, nx, t) && (look === 0 || !carHit(sp, nx, t + look));
        if (sp.type === "rail") {
            for (const tt of look === 0 ? [t] : [t, t + look]) { const tr = trainState(sp, tt); if (tr.x != null || tr.warn) return false; }
            return true;
        }
        if (sp.type === "river") return padAt(sp, nx) || !!logAt(sp, nx, t);
        return true;
    }
    function botThink() {
        if (online || state.phase !== "running") return;
        const p = state.players[1];
        if (!p.alive || state.gt < p.releaseAt || p.slide || state.gt < view.botNext) return;
        const sp = rowAt(p.row);
        const botMult = Math.max(0.4, state.level?.mods?.bot || 1);
        const urgent = p.row - state.camY < 2.0;
        let danger = false;
        if (sp.type === "road") danger = carHit(sp, p.x, state.gt + 300);
        else if (sp.type === "rail") { const tr = trainState(sp, state.gt + 300); danger = tr.x != null || tr.warn; }
        else if (sp.type === "river" && !padAt(sp, p.x)) {
            const lg = logAt(sp, p.x, state.gt);
            danger = !lg || !logAt(sp, p.x + lg.vx * 0.2, state.gt + 200);
        }
        const idle = () => { view.botNext = state.gt + (300 + Math.random() * 260) / botMult; };
        const tryHop = (dr, dc) => {
            if (dr === 1 && state.gt < view.botFwd && !urgent && !danger) return false;
            applyAction({ type: "hop", dr, dc }, 1);
            if (dr === 1) view.botFwd = state.gt + (480 + Math.random() * 340) / botMult; // pace bot bisa dikalahkan
            view.botNext = state.gt + (180 + Math.random() * 160) / botMult;
            return true;
        };
        if (Math.random() < 0.12 && !urgent && !danger) return idle();
        const look = urgent ? 0 : 260;
        if (botSafe(p, 1, 0, look)) { if (tryHop(1, 0)) return; }
        else if (Math.random() < 0.04 && sp.type !== "river" && !urgent) { if (tryHop(1, 0)) return; } // sesekali nekat
        if (danger) {
            for (const dc of Math.random() < 0.5 ? [-1, 1] : [1, -1]) if (botSafe(p, 0, dc, 120) && tryHop(0, dc)) return;
            if (botSafe(p, -1, 0, 120) && tryHop(-1, 0)) return;
            if (botSafe(p, 1, 0, 0) && tryHop(1, 0)) return;
        } else {
            const nxt = rowAt(p.row + 1), c = colOf(p);
            if ((sp.type === "grass" || sp.type === "ice") && nxt.type === "river" && !padAt(nxt, p.x) && !logAt(nxt, p.x, state.gt + 300)) {
                for (const dc of [-1, 1]) {
                    const nc = c + dc;
                    if (nc >= 0 && nc < COLS && !treeAt(sp, nc) && (padAt(nxt, nc * CELL + 20) || logAt(nxt, nc * CELL + 20, state.gt + 200))) { if (tryHop(0, dc)) return; }
                }
            } else if ((sp.type === "grass" || sp.type === "ice") && treeAt(nxt, c)) {
                for (const dc of [-1, 1]) {
                    const nc = c + dc;
                    if (nc >= 0 && nc < COLS && !treeAt(sp, nc) && !treeAt(nxt, nc)) { if (tryHop(0, dc)) return; }
                }
            }
        }
        idle();
    }

    /* ---------- cheat (solo vs Bot saja) ---------- */
    function applyCheatButton(kind) {
        if (online || !state) return;
        const p = state.players[playerIndex];
        cheatsUsed = true;
        if (kind === "lives") { p.lives = Math.min(9, p.lives + 3); toast("+3 lives"); }
        if (kind === "warp" && state.phase === "running" && p.alive) { respawn(playerIndex, Math.min(p.row + 5, state.target - 1), 900); toast("Warped +5 rows"); }
        forcePub = true;
    }

    /* ---------- toast ---------- */
    function toast(msg) { view.toast = { msg, until: performance.now() + 1900 }; }

    /* ---------- render ---------- */
    const rowY = (i, camY) => (VIS - 1 - (i - camY)) * CELL;

    function renderRows(camY) {
        let s = "";
        const i0 = Math.floor(camY) - 1, i1 = i0 + VIS + 2;
        for (let i = i0; i <= i1; i++) {
            const spec = rowAt(Math.max(0, i));
            const y = rowY(i, camY);
            if (spec.type === "grass") {
                s += `<rect x="0" y="${y.toFixed(1)}" width="${W}" height="${CELL + 0.5}" fill="${i % 2 ? "#96d15c" : "#9fd964"}"/>`;
                s += `<circle cx="${((i * 97) % 360) + 14}" cy="${y + 12}" r="4" fill="#8bc355"/>`;
                s += `<circle cx="${((i * 61 + 180) % 350) + 20}" cy="${y + 30}" r="3" fill="#8bc355"/>`;
                if (spec.sub === "trees") {
                    for (const c of spec.cols) {
                        const cx = c * CELL + 20;
                        if ((i + c) % 3 === 0) s += `<rect x="${cx - 11}" y="${y + 13}" width="22" height="17" rx="7" fill="#aab4bd"/><rect x="${cx - 6}" y="${y + 16}" width="8" height="4" rx="2" fill="#c3ccd4"/>`;
                        else s += `<rect x="${cx - 3}" y="${y + 26}" width="6" height="9" fill="#8a5a3b"/><polygon points="${cx - 14},${y + 28} ${cx + 14},${y + 28} ${cx},${y + 4}" fill="#2f7a3d"/>`;
                    }
                }
                if (i === state.target) {
                    for (let c = 0; c < COLS; c++) {
                        s += `<rect x="${c * 40}" y="${y + 8}" width="20" height="12" fill="#0f172a"/><rect x="${c * 40 + 20}" y="${y + 8}" width="20" height="12" fill="#ffffff"/>`;
                        s += `<rect x="${c * 40}" y="${y + 20}" width="20" height="12" fill="#ffffff"/><rect x="${c * 40 + 20}" y="${y + 20}" width="20" height="12" fill="#0f172a"/>`;
                    }
                    s += `<text x="200" y="${y + 39}" text-anchor="middle" font-size="8" font-weight="700" letter-spacing="3" fill="#14532d">FINISH</text>`;
                }
            } else if (spec.type === "road") {
                s += `<rect x="0" y="${y.toFixed(1)}" width="${W}" height="${CELL + 0.5}" fill="#565d6d"/>`;
                s += `<path d="M0 ${y + 20}h${W}" stroke="#e2e8f0" stroke-opacity=".35" stroke-width="3" stroke-dasharray="16 14"/>`;
            } else if (spec.type === "river") {
                s += `<rect x="0" y="${y.toFixed(1)}" width="${W}" height="${CELL + 0.5}" fill="#4fb3e8"/>`;
                for (let k = 0; k < 7; k++) {
                    const wx = ((i * 61 + k * 53) % 340) + 10;
                    s += `<path d="M${wx} ${y + (k % 2 ? 28 : 12)}h14" stroke="#bfe6f7" stroke-opacity=".55" stroke-width="2.5" stroke-linecap="round"/>`;
                }
            } else if (spec.type === "rail") {
                s += `<rect x="0" y="${y.toFixed(1)}" width="${W}" height="${CELL + 0.5}" fill="#808693"/>`;
                for (let x = 4; x < W; x += 26) s += `<rect x="${x}" y="${y + 8}" width="10" height="24" rx="2" fill="#6a707c"/>`;
                s += `<path d="M0 ${y + 13}h${W}M0 ${y + 27}h${W}" stroke="#d7dbe2" stroke-width="3"/>`;
            } else {
                s += `<rect x="0" y="${y.toFixed(1)}" width="${W}" height="${CELL + 0.5}" fill="#d6f0fa"/>`;
                s += `<path d="M${(i * 37) % 300 + 20} ${y + 30}l22 -20M${(i * 37) % 300 + 90} ${y + 32}l18 -16" stroke="#ffffff" stroke-opacity=".6" stroke-width="2.5" stroke-linecap="round"/>`;
                s += `<rect x="0" y="${y + CELL - 2}" width="${W}" height="2" fill="#bfe4f2"/>`;
            }
        }
        rowsG.innerHTML = s;
    }

    function renderItems(gt, camY) {
        let s = "";
        const i0 = Math.floor(camY) - 1, i1 = i0 + VIS + 2;
        const CAR_COLS = ["#ef6461", "#f4a259", "#5aa9e6", "#9b5de5", "#43aa8b"];
        for (let i = i0; i <= i1; i++) {
            const spec = rowAt(Math.max(0, i));
            const y = rowY(i, camY);
            if (spec.type === "road") {
                for (let k = 0; k < spec.n; k++) {
                    const x = itemX(spec, gt, k), col = CAR_COLS[(i + k * 2) % CAR_COLS.length];
                    if (spec.sub === "truck") {
                        const cabX = spec.dir === 1 ? x + spec.len - 24 : x;
                        const trX = spec.dir === 1 ? x : x + 24;
                        s += `<rect x="${trX.toFixed(1)}" y="${y + 7}" width="${spec.len - 26}" height="25" rx="4" fill="#cbd5e1"/>`;
                        s += `<rect x="${cabX.toFixed(1)}" y="${y + 9}" width="24" height="23" rx="5" fill="${col}"/>`;
                        s += `<rect x="${(cabX + (spec.dir === 1 ? 12 : 4)).toFixed(1)}" y="${y + 12}" width="8" height="8" rx="2" fill="#1f2430" opacity=".55"/>`;
                        s += `<rect x="${(x + 8).toFixed(1)}" y="${y + 30}" width="9" height="4" rx="2" fill="#1f2430"/><rect x="${(x + spec.len - 17).toFixed(1)}" y="${y + 30}" width="9" height="4" rx="2" fill="#1f2430"/>`;
                    } else {
                        s += `<rect x="${x.toFixed(1)}" y="${y + 8}" width="${spec.len}" height="24" rx="7" fill="${col}"/>`;
                        s += `<rect x="${(x + 7).toFixed(1)}" y="${y + 12}" width="12" height="9" rx="2" fill="#1f2430" opacity=".55"/>`;
                        s += `<rect x="${(x + spec.len - 19).toFixed(1)}" y="${y + 12}" width="12" height="9" rx="2" fill="#1f2430" opacity=".55"/>`;
                        s += `<rect x="${(x + 6).toFixed(1)}" y="${y + 29}" width="9" height="4" rx="2" fill="#1f2430"/><rect x="${(x + spec.len - 15).toFixed(1)}" y="${y + 29}" width="9" height="4" rx="2" fill="#1f2430"/>`;
                    }
                }
            } else if (spec.type === "river") {
                for (const c of spec.pads || []) {
                    s += `<circle cx="${c * CELL + 20}" cy="${y + 20}" r="15" fill="#58c26a"/><circle cx="${c * CELL + 20}" cy="${y + 20}" r="9" fill="#6fd683"/>`;
                }
                for (let k = 0; k < spec.n; k++) {
                    const x = itemX(spec, gt, k);
                    s += `<rect x="${x.toFixed(1)}" y="${y + 6}" width="${spec.len}" height="28" rx="13" fill="#a9744f"/>`;
                    s += `<path d="M${(x + 12).toFixed(1)} ${y + 20}h${spec.len - 24}" stroke="#8a5a3b" stroke-width="3" stroke-linecap="round"/>`;
                    s += `<ellipse cx="${(x + 5).toFixed(1)}" cy="${y + 20}" rx="4" ry="11" fill="#c08a5e"/><ellipse cx="${(x + spec.len - 5).toFixed(1)}" cy="${y + 20}" rx="4" ry="11" fill="#c08a5e"/>`;
                }
            } else if (spec.type === "rail") {
                const tr = trainState(spec, gt);
                if (tr.warn && tr.x == null) {
                    s += `<circle cx="20" cy="${y + 7}" r="6" fill="#ef4444" class="rc-blink"/><circle cx="380" cy="${y + 7}" r="6" fill="#ef4444" class="rc-blink"/>`;
                }
                if (tr.x != null) {
                    s += `<rect x="${tr.x.toFixed(1)}" y="${y + 5}" width="${spec.len}" height="30" rx="6" fill="#e25555"/>`;
                    for (let w = 14; w < spec.len - 22; w += 28) s += `<rect x="${(tr.x + w).toFixed(1)}" y="${y + 11}" width="16" height="10" rx="2" fill="#ffe3e3"/>`;
                    const lx = spec.dir === 1 ? tr.x + spec.len - 10 : tr.x + 2;
                    s += `<rect x="${lx.toFixed(1)}" y="${y + 13}" width="8" height="9" rx="2" fill="#fde047"/>`;
                }
            }
        }
        itemsG.innerHTML = s;
    }

    function renderPlayers(gt, camY, now) {
        let s = "";
        for (let a = 0; a < 2; a++) {
            const p = state.players[a];
            /* posisi tampilan: host pakai animasi hop, guest pakai interpolasi */
            if (online && !room.isHost) {
                /* disp sudah di-ease di guestInterpolate */
            } else {
                const an = view.anim[a];
                if (an) {
                    const t = (now - an.t0) / an.dur;
                    if (t >= 1) { view.anim[a] = null; view.disp[a] = { x: p.x, row: p.row, lift: 0 }; }
                    else {
                        const e = 1 - (1 - t) * (1 - t);
                        view.disp[a] = { x: lerp(an.x0, an.x1, e), row: lerp(an.r0, an.r1, e), lift: an.arc ? Math.sin(Math.PI * t) * 5 : 0 };
                    }
                } else view.disp[a] = { x: p.x, row: p.row, lift: 0 };
            }
            if (!p.alive) continue;
            const d = view.disp[a];
            const y = rowY(d.row, camY) - d.lift;
            const slot = slotOf(a);
            const blink = gt < p.invulnUntil ? (Math.floor(gt / 120) % 2 ? 0.3 : 1) : 1;
            const body = slot === 0 ? "#fffdf7" : "#8ec9ff";
            const wing = slot === 0 ? "#f3ead8" : "#6db2f2";
            const beak = slot === 0 ? "#f59e0b" : "#fbbf24";
            const crest = slot === 0
                ? `<rect x="-4" y="1" width="4" height="6" rx="1.5" fill="#ef4444"/><rect x="1" y="2" width="4" height="5" rx="1.5" fill="#ef4444"/>`
                : `<rect x="-2" y="1" width="5" height="5" rx="2" fill="#5aa7e8"/>`;
            let tag = "";
            if (a === playerIndex) tag = `<text x="0" y="-5" text-anchor="middle" font-size="8" font-weight="700" letter-spacing="1" fill="#0f172a" stroke="#ffffff" stroke-width="3" style="paint-order:stroke">YOU</text>`;
            else if (state.phase === "running" && gt < p.releaseAt) tag = `<text x="0" y="-5" text-anchor="middle" font-size="8" font-weight="700" letter-spacing="1" fill="#64748b" stroke="#ffffff" stroke-width="3" style="paint-order:stroke">WAIT</text>`;
            if (a === playerIndex && state.phase === "running" && gt < p.releaseAt) tag = `<text x="0" y="-5" text-anchor="middle" font-size="8" font-weight="700" letter-spacing="1" fill="#64748b" stroke="#ffffff" stroke-width="3" style="paint-order:stroke">WAIT</text>`;
            s += `<g transform="translate(${d.x.toFixed(1)},${y.toFixed(1)})" opacity="${blink}">` +
                `<ellipse cx="0" cy="29" rx="12" ry="4" fill="#00000030"/>` +
                `<rect x="-11" y="6" width="22" height="20" rx="6" fill="${body}"/>` +
                `<rect x="-9" y="12" width="8" height="9" rx="3" fill="${wing}"/>` +
                crest +
                `<polygon points="11,12 18,14 11,17" fill="${beak}"/>` +
                `<circle cx="5" cy="11" r="1.8" fill="#1f2937"/>` +
                `<rect x="-7" y="26" width="5" height="4" rx="1.5" fill="${beak}"/><rect x="2" y="26" width="5" height="4" rx="1.5" fill="${beak}"/>` +
                tag + `</g>`;
        }
        playersG.innerHTML = s;
        let f = "";
        for (let a = 0; a < 2; a++) {
            const fx = state.players[a].fx;
            if (fx && gt < fx.until) {
                const k = (fx.until - gt) / 550;
                const col = fx.kind === "splash" ? "#38bdf8" : fx.kind === "zap" ? "#ef4444" : fx.kind === "cam" ? "#64748b" : "#f97316";
                f += `<circle cx="${fx.x.toFixed(1)}" cy="${(rowY(fx.row, camY) + 20).toFixed(1)}" r="${(16 + (1 - k) * 26).toFixed(1)}" fill="none" stroke="${col}" stroke-width="4" opacity="${(k * 0.8).toFixed(2)}"/>`;
            }
        }
        fxG.innerHTML = f;
        const me = state.players[playerIndex];
        const lead = me.row - camY;
        dangerRect.setAttribute("opacity", me.alive && state.phase === "running" && lead < 2 ? ((2 - lead) / 2 * 0.5).toFixed(2) : "0");
    }

    function renderStatic() {
        const key = [state.phase, state.seed, state.winner, rivalName(), ui.help, ui.cheats, paused, cheatsUsed, bestLevel, levelNum, state.cleared].join("|");
        if (key === view.staticKey) return;
        view.staticKey = key;
        const slot = slotOf(playerIndex);
        for (let a = 0; a < 2; a++) {
            hud.name[a].textContent = nameOf(a) + " · P" + state.pnum[a];
            hud.dot[a].style.background = SLOT_COLOR[slotOf(a)];
            hud.bar[a].style.background = SLOT_COLOR[slotOf(a)];
        }
        hud.level.textContent = online ? "Online" : (levelNum > CAMPAIGN_TOTAL ? "Endless " + levelNum : "Lv " + levelNum + "/" + CAMPAIGN_TOTAL);
        hud.levelName.textContent = state.level.name;
        root.querySelectorAll("[data-target]").forEach((n) => { n.textContent = String(state.target); });
        const lvTag = online ? "Online race" : `Level ${levelNum} · ${state.level.name}`;
        el.role.textContent = `${lvTag} · reach row ${state.target} — you are the ${SLOT_NAME[slot]} · P${state.pnum[playerIndex]} · coin flip: ${nameOf(state.firstMover)} moves first`;
        el.best.textContent = bestLevel > 0 ? String(bestLevel) : "—";
        el.levelNote.textContent = online ? "Online race: host simulates the world." : (currentLevel.note || "Clear the trek to unlock the next level.");
        if (el.livesNote) el.livesNote.textContent = String(state.livesMax);
        el.prev.hidden = online || levelNum <= 1;
        hud.first.textContent = nameOf(state.firstMover);
        el.countNote.textContent = nameOf(state.firstMover) + " moves first, " + nameOf(1 - state.firstMover) + " joins 0.7s later";
        /* overlay visibility: help > cheats > phase overlays */
        ov.intro.hidden = state.phase !== "intro" || ui.cheats || ui.help;
        ov.count.hidden = state.phase !== "countdown" || ui.cheats || ui.help;
        ov.end.hidden = state.phase !== "finished" || ui.cheats || ui.help;
        ov.pause.hidden = !(paused && state.phase === "running") || ui.cheats || ui.help;
        ov.cheat.hidden = !ui.cheats || ui.help || online;
        ov.help.hidden = !ui.help;
        hud.cheatBadge.hidden = !(cheatsUsed || cheats.god || cheats.slow || cheats.freeze || cheats.fast);
        /* HUD pause button keeps its icon (label span only) */
        hud.pauseLabel.textContent = paused ? "Resume" : "Pause";
        hud.pauseIcon.innerHTML = iconSVG(paused ? "play" : "pause", { size: 14 });
        /* status */
        const st = paused && state.phase === "running" ? "paused" : state.phase === "running" ? "running" : state.phase === "finished" ? "finished" : "ready";
        hud.status.textContent = st === "paused" ? "Paused" : st === "running" ? "Racing" : st === "finished" ? "Finished" : state.phase === "countdown" ? "Get set" : "Ready";
        hud.statusWrap.dataset.state = st;
        /* hasil akhir */
        if (state.phase === "finished") {
            const win = state.winner === playerIndex, draw = state.winner == null;
            el.endTitle.textContent = draw ? "Draw" : win ? (state.cleared ? "Level clear!" : "You win!") : nameOf(state.winner) + " wins";
            el.endTitle.className = draw ? "" : win ? "rc-win" : "rc-lose";
            el.endReason.textContent = state.reason;
            const t = Math.max(0, (state.finishGt - state.cdEnd) / 1000);
            el.endStats.innerHTML =
                `<div>${nameOf(0)}<b>${state.players[0].maxRow}/${state.target}</b>${state.players[0].lives} lives left</div>` +
                `<div>${nameOf(1)}<b>${state.players[1].maxRow}/${state.target}</b>${state.players[1].lives} lives left</div>` +
                `<div>Race time<b>${fmtTime(t)}</b></div>` +
                `<div>Best level<b>${bestLevel || "—"}</b></div>` +
                (!online && campaign ? `<div>Best row<b>${campaign.bestRow}</b></div>` : "");
            el.endBest.textContent = online
                ? "Online race — host simulates the world."
                : cheatsUsed
                    ? "Cheats were used — campaign progress not saved."
                    : state.cleared
                        ? (state.nextLevel > CAMPAIGN_TOTAL ? "Level 100 cleared! Endless 101+ unlocked." : `Level ${state.nextLevel} unlocked.`)
                        : "Level not cleared. Retry the trek.";
            if (el.restartLabel) el.restartLabel.textContent = online ? "Rematch" : state.cleared ? (state.nextLevel > CAMPAIGN_TOTAL ? "Start endless" : "Next level") : "Retry level";
        }
    }
    const fmtTime = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

    function renderFrame(now) {
        if (!state) { hud.status.textContent = "Connecting"; return; }
        const guest = online && !room.isHost;
        if (!guest) { view.gt = state.gt; view.camY = state.camY; }
        renderStatic();
        renderRows(view.camY);
        renderItems(view.gt, view.camY);
        renderPlayers(view.gt, view.camY, now);
        for (let a = 0; a < 2; a++) {
            const p = state.players[a];
            hud.score[a].textContent = p.maxRow;
            hud.lives[a].textContent = p.lives;
            hud.bar[a].style.width = Math.min(100, (p.maxRow / state.target) * 100) + "%";
        }
        const endT = state.phase === "finished" ? state.finishGt : view.gt;
        hud.timer.textContent = fmtTime(Math.max(0, (endT - state.cdEnd) / 1000));
        if (state.phase === "countdown") el.count.textContent = Math.max(1, Math.ceil((state.cdEnd - view.gt) / 1000));
        if (view.toast && now < view.toast.until) { el.toast.hidden = false; el.toast.textContent = view.toast.msg; }
        else el.toast.hidden = true;
    }

    /* ---------- interpolasi untuk guest ---------- */
    function guestInterpolate(dt) {
        if (view.seed !== state.seed || view.lastPhase !== state.phase) {
            view.seed = state.seed; view.lastPhase = state.phase;
            view.gt = state.gt; view.camY = state.camY;
            for (let a = 0; a < 2; a++) view.disp[a] = { x: state.players[a].x, row: state.players[a].row, lift: 0 };
            return;
        }
        const diff = state.gt - view.gt;
        if (Math.abs(diff) > 400) view.gt = state.gt; else view.gt += diff * 0.12;
        if (state.phase !== "finished") view.gt += dt * 1000;
        view.camY += (state.camY - view.camY) * Math.min(1, dt * 10);
        for (let a = 0; a < 2; a++) {
            const p = state.players[a], d = view.disp[a];
            if (Math.abs(p.row - d.row) > 2) { d.x = p.x; d.row = p.row; }
            else { d.x += (p.x - d.x) * Math.min(1, dt * 14); d.row += (p.row - d.row) * Math.min(1, dt * 14); }
            d.lift = 0;
        }
    }

    /* ---------- main loop ---------- */
    function frame(now) {
        raf = requestAnimationFrame(frame);
        if (destroyed) return;
        if (!lastT) { lastT = now; renderFrame(now); return; }
        const dt = Math.min(0.05, (now - lastT) / 1000);
        lastT = now;
        if (!state) { renderFrame(now); return; }
        if (online && !room.isHost) { guestInterpolate(dt); renderFrame(now); return; }
        if (paused) { renderFrame(now); return; }
        const scale = !online && cheats.slow ? 0.45 : 1;
        state.gt += dt * 1000 * scale;
        const wdt = dt * scale;
        if (state.phase === "countdown" && state.gt >= state.cdEnd) {
            state.phase = "running";
            toast("GO! " + nameOf(state.firstMover) + " moves first");
            forcePub = true;
        }
        if (state.phase === "running") {
            if (state.gt >= state.camStartAt) {
                let leader = 0;
                for (const p of state.players) if (p.alive) leader = Math.max(leader, p.row, p.maxRow);
                let spd = (CAM_MIN + (CAM_MAX - CAM_MIN) * clamp(leader / state.target, 0, 1)) * (state.level?.mods?.cam || 1);
                if (!online && cheats.freeze) spd = 0;
                state.camY += wdt * spd; // kamera SELALU maju (anti-AFK)
                const follow = leader - (VIS - 3);
                if (state.camY < follow) state.camY += (follow - state.camY) * Math.min(1, dt * 8);
            }
            stepPlayer(0, wdt);
            stepPlayer(1, wdt);
            botThink();
        }
        if (online && room.isHost && (forcePub || now - view.lastPub > 120) && state.phase !== "intro") {
            view.lastPub = now; forcePub = false; publish();
        }
        renderFrame(now);
    }

    /* ---------- input: keyboard ---------- */
    const KEYMAP = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], KeyW: [1, 0], KeyS: [-1, 0], KeyA: [0, -1], KeyD: [0, 1], Space: [1, 0] };
    function toggleHelp(on) {
        ui.help = typeof on === "boolean" ? on : !ui.help;
        if (ui.help) ui.cheats = false;
        view.staticKey = "";
    }
    function toggleCheats(on) {
        if (online) return;
        ui.cheats = typeof on === "boolean" ? on : !ui.cheats;
        if (ui.cheats) ui.help = false;
        view.staticKey = "";
    }
    /* Pause membekukan state.gt & bot; penanda performance.now() digeser saat resume. */
    function setPaused(on) {
        if (online || !state || state.phase !== "running" || on === paused) return;
        if (on) {
            paused = true;
            pausedAt = performance.now();
        } else {
            const shift = performance.now() - pausedAt;
            pausedAt = 0;
            for (const an of view.anim) if (an) an.t0 += shift;
            if (view.toast) view.toast.until += shift;
            lastT += shift;
            view.lastPub += shift;
            paused = false;
        }
        view.staticKey = "";
    }
    function togglePause() { setPaused(!paused); }
    function onVis() { if (document.hidden && !online && state?.phase === "running" && !paused) setPaused(true); }
    function onKey(e) {
        if (destroyed || e.metaKey || e.ctrlKey || e.altKey) return;
        const c = e.code;
        /* prioritas: help → cheats → pause/Escape → aksi game */
        if (c === "KeyH") { e.preventDefault(); toggleHelp(); return; }
        if (c === "KeyC") { e.preventDefault(); if (!ui.help) toggleCheats(); return; }
        if (c === "KeyP" || c === "Escape") {
            e.preventDefault();
            if (ui.help) toggleHelp(false);
            else if (ui.cheats) toggleCheats(false);
            else togglePause();
            return;
        }
        if (c === "KeyR") {
            e.preventDefault();
            if (!ui.help && !ui.cheats) submitAction({ type: "restart" });
            return;
        }
        if (c === "Enter") {
            const focused = e.target && e.target.closest && e.target.closest("button,input");
            if (!focused) {
                if (ui.help) toggleHelp(false);
                else if (ui.cheats) toggleCheats(false);
                else if (state && state.phase === "intro") submitAction({ type: "start" });
                else if (state && state.phase === "finished") submitAction({ type: "restart" });
            }
            e.preventDefault();
            return;
        }
        const mv = KEYMAP[c];
        if (mv) {
            e.preventDefault();
            if (!ui.help && !ui.cheats && !paused) submitAction({ type: "hop", dr: mv[0], dc: mv[1] });
        }
    }

    /* ---------- input: mouse / touch di papan ---------- */
    let swipe = null;
    function svgPoint(e) {
        const m = svg.getScreenCTM();
        if (!m) return null;
        return new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    }
    function onBoardDown(e) {
        if (!state || state.phase !== "running" || ui.help || ui.cheats || paused) return;
        e.preventDefault();
        swipe = { x: e.clientX, y: e.clientY };
        try { hitRect.setPointerCapture(e.pointerId); } catch (_) { }
    }
    function onBoardUp(e) {
        if (!swipe) return;
        const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
        swipe = null;
        if (!state || state.phase !== "running" || ui.help || ui.cheats || paused) return;
        if (Math.abs(dx) >= 24 || Math.abs(dy) >= 24) {
            if (Math.abs(dx) > Math.abs(dy)) submitAction({ type: "hop", dr: 0, dc: dx > 0 ? 1 : -1 });
            else submitAction({ type: "hop", dr: dy < 0 ? 1 : -1, dc: 0 });
            return;
        }
        /* tap / klik petak: lompat satu langkah ke arah petak itu */
        const pt = svgPoint(e);
        if (!pt) return;
        const me = state.players[playerIndex];
        const targetCol = clamp(Math.floor(pt.x / CELL), 0, COLS - 1);
        const targetRow = Math.round(view.camY + VIS - 1 - pt.y / CELL);
        const dRow = targetRow - me.row, dCol = targetCol - colOf(me);
        if (dRow === 0 && dCol === 0) submitAction({ type: "hop", dr: 1, dc: 0 });
        else if (Math.abs(dRow) >= Math.abs(dCol)) submitAction({ type: "hop", dr: Math.sign(dRow), dc: 0 });
        else submitAction({ type: "hop", dr: 0, dc: Math.sign(dCol) });
    }

    /* ---------- input: D-pad (tahan untuk ulang) ---------- */
    const PAD_MAP = { up: [1, 0], down: [-1, 0], left: [0, -1], right: [0, 1] };
    function stopPad(btn) {
        const t = padTimers.get(btn);
        if (t) { clearTimeout(t.delay); clearInterval(t.rep); padTimers.delete(btn); }
    }
    root.querySelectorAll("[data-pad] .rc-dbtn").forEach((btn) => {
        btn.addEventListener("pointerdown", (e) => {
            if (ui.help || ui.cheats || paused) return;
            e.preventDefault();
            const mv = PAD_MAP[btn.dataset.dir];
            if (!mv) return;
            submitAction({ type: "hop", dr: mv[0], dc: mv[1] });
            stopPad(btn);
            const delay = setTimeout(() => {
                const rep = setInterval(() => {
                    if (!paused && !ui.help && !ui.cheats) submitAction({ type: "hop", dr: mv[0], dc: mv[1] });
                }, 170);
                padTimers.set(btn, { delay: null, rep });
            }, 280);
            padTimers.set(btn, { delay, rep: null });
        });
        ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => btn.addEventListener(ev, () => stopPad(btn)));
        btn.addEventListener("contextmenu", (e) => e.preventDefault());
    });

    /* ---------- klik tombol (template handleClick) ---------- */
    function handleClick(event) {
        const exit = event.target.closest("[data-exit]");
        if (exit) { onExit(); return; }
        const cheatToggle = event.target.closest("[data-cheat]");
        if (cheatToggle && !online) {
            const k = cheatToggle.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                if (cheats[k]) cheatsUsed = true;
                cheatToggle.classList.toggle("on", cheats[k]);
                const em = cheatToggle.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
                view.staticKey = "";
                toast("Cheat " + (cheats[k] ? "enabled" : "disabled") + ": " + k);
            }
            return;
        }
        const b = event.target.closest("[data-act],[data-restart],[data-help],[data-cheats],[data-pause],[data-close],[data-cheatbtn]");
        if (!b) return;
        if (b.dataset.act === "start" || b.dataset.act === "restart" || b.dataset.act === "prev") submitAction({ type: b.dataset.act });
        else if (b.hasAttribute("data-restart")) submitAction({ type: "restart" });
        else if (b.hasAttribute("data-help")) toggleHelp();
        else if (b.hasAttribute("data-cheats")) toggleCheats();
        else if (b.hasAttribute("data-pause")) togglePause();
        else if (b.dataset.close === "help") toggleHelp(false);
        else if (b.dataset.close) toggleCheats(false);
        else if (b.dataset.cheatbtn) applyCheatButton(b.dataset.cheatbtn);
        if (b.blur) b.blur();
    }
    function handleChange(event) {
        const c = event.target.closest("[data-cheat]");
        if (!c || online) return;
        cheats[c.dataset.cheat] = c.checked;
        if (c.checked) cheatsUsed = true;
        view.staticKey = "";
        toast("Cheat " + (c.checked ? "enabled" : "disabled") + ": " + c.dataset.cheat);
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    document.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVis);
    hitRect.addEventListener("pointerdown", onBoardDown);
    hitRect.addEventListener("pointerup", onBoardUp);

    /* ---------- wiring mode (template) ---------- */
    const sub = (fn) => { const u = fn(); if (typeof u === "function") offs.push(u); };
    if (online) {
        sub(() => room.onRoom((nextRoom) => { if (destroyed) return; roomData = nextRoom; view.staticKey = ""; }));
        if (room.isHost) {
            state = initState();
            publish();
            sub(() => room.onAction((action) => applyAction(action, 1)));
        } else {
            sub(() => room.onState((nextState) => { if (destroyed || !nextState) return; state = nextState; view.staticKey = ""; }));
        }
    } else {
        state = initState();
    }
    raf = requestAnimationFrame(frame);

    /* ---------- cleanup ---------- */
    return {
        destroy() {
            destroyed = true;
            if (raf) cancelAnimationFrame(raf);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("visibilitychange", onVis);
            hitRect.removeEventListener("pointerdown", onBoardDown);
            hitRect.removeEventListener("pointerup", onBoardUp);
            padTimers.forEach((_, btn) => stopPad(btn));
            offs.forEach((u) => { try { u(); } catch (_) { } });
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}