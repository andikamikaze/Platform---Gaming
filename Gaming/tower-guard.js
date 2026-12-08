/* ==== js/games/tower-guard.js ==== */
/*
  Tower Guard — strategy tower defense (template modul baru).
  - META.id harus sama dengan nama file tanpa .js.
  - Setelah mengubah META, jalankan: node tools/build-games-manifest.mjs
*/

import { createGameShell } from "../JS/game-ui.js";

export const META = {
    id: "tower-guard",
    name: "Tower Guard",
    category: "strategy",
    catLabel: "Strategy",
    desc: "Duel tower defense: bangun Arrow, Frost & Cannon di map acak dan bertahan 8 wave.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 42V18h20v24"/><path d="M14 18l-4-6h28l-4 6"/><path d="M10 12V8h4v4M18 12V8h4v4M26 12V8h4v4M34 12V8h4v4"/><path d="M22 42v-10h4v10"/><path d="M40 34c3 0 4-2 4-5"/></svg>',
    bg: ["#134e4a", "#0f766e"],
    bestKey: "towerGuardBest",
};

/* ================= konstanta & aturan murni ================= */
const COLS = 16, ROWS = 10, CELL = 44;          // arena lebih luas (16x10)
const VBW = COLS * CELL, VBH = ROWS * CELL;
const WAVES = 8, LIVES = 12, START_GOLD = 70;
const TOTAL_LEVELS = 100;
const CAMPAIGN_KEY = "towerGuardCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const SEAT_COLORS = ["#818cf8", "#34d399"];     // P1 / P2
const NS = "http://www.w3.org/2000/svg";

const TOWERS = {
    arrow: { key: "arrow", name: "Arrow", cost: 30, range: 96, dmg: 6, rate: 550, color: "#a5b4fc" },
    frost: { key: "frost", name: "Frost", cost: 40, range: 84, dmg: 2, rate: 750, slow: 0.55, slowMs: 1300, color: "#67e8f9" },
    cannon: { key: "cannon", name: "Cannon", cost: 55, range: 118, dmg: 15, rate: 1250, splash: 46, color: "#fdba74" },
};
const TOWER_KEYS = ["arrow", "frost", "cannon"];
const MIN_COST = 30;

/* pacing lebih lambat dari versi lama (base; per-level bisa override) */
function baseWaveDef(w) {
    return {
        count: 5 + w + (w >= 5 ? 2 : 0),
        hp: 16 + w * 12,
        speed: 20 + w * 1.8,
        gold: 5 + w,
        spacingMs: 1150,
        runners: w >= 4,
        tanks: w >= 5,
    };
}
function waveDef(levelDef, w) {
    const base = baseWaveDef(w);
    const plan = levelDef && levelDef.wavePlan && levelDef.wavePlan[w - 1];
    if (!plan) return base;
    return {
        count: plan.count != null ? plan.count : base.count,
        hp: plan.hp != null ? plan.hp : base.hp,
        speed: plan.speed != null ? plan.speed : base.speed,
        gold: plan.gold != null ? plan.gold : base.gold,
        spacingMs: plan.spacingMs != null ? plan.spacingMs : base.spacingMs,
        runners: plan.runners != null ? plan.runners : base.runners,
        tanks: plan.tanks != null ? plan.tanks : base.tanks,
    };
}
function enemySpec(levelDef, w, i) {
    const d = waveDef(levelDef, w);
    const e = { hp: d.hp, speed: d.speed, gold: d.gold, kind: "grunt" };
    if (d.runners && i % 4 === 3) { e.hp = Math.round(d.hp * 0.5); e.speed = d.speed * 1.7; e.kind = "runner"; }
    if (d.tanks && i % 5 === 4) { e.hp = Math.round(d.hp * 2.4); e.speed = d.speed * 0.6; e.gold = d.gold + 2; e.kind = "tank"; }
    return e;
}
const WAVE_BONUS = (w) => 10 + w * 4;
const rid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), t | 1);
        r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
function loadCampaign() {
    try {
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (!raw) return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0 };
        const p = JSON.parse(raw);
        if (!p || p.schema !== CAMPAIGN_SCHEMA) return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0 };
        return { schema: CAMPAIGN_SCHEMA, unlocked: clamp(Number(p.unlocked) || 1, 1, 9999), bestLevel: Math.max(0, Number(p.bestLevel) || 0) };
    } catch (_) { return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0 }; }
}
function saveCampaign(prog) {
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ schema: CAMPAIGN_SCHEMA, unlocked: prog.unlocked, bestLevel: prog.bestLevel })); } catch (_) { /* storage blocked */ }
}

/* ---------- geometri jalur (cache per referensi waypoints) ---------- */
const GEOM = new WeakMap();
function geomFor(st) {
    let g = GEOM.get(st.waypoints);
    if (g) return g;
    const wp = st.waypoints.map((w) => [w[0] * CELL + CELL / 2, w[1] * CELL + CELL / 2]);
    const seg = [];
    for (let i = 0; i < wp.length - 1; i++) seg.push(Math.hypot(wp[i + 1][0] - wp[i][0], wp[i + 1][1] - wp[i][1]));
    const total = seg.reduce((a, b) => a + b, 0);
    const cells = pathCellsOf(st.waypoints);
    const centers = cells.map((k) => { const [c, r] = k.split(",").map(Number); return [c * CELL + CELL / 2, r * CELL + CELL / 2]; });
    g = { wp, seg, total, cells, set: new Set(cells), centers };
    GEOM.set(st.waypoints, g);
    return g;
}
function posAt(g, d) {
    let dd = clamp(d, 0, g.total);
    for (let i = 0; i < g.wp.length - 1; i++) {
        if (dd <= g.seg[i]) {
            const k = g.seg[i] ? dd / g.seg[i] : 0;
            return { x: g.wp[i][0] + (g.wp[i + 1][0] - g.wp[i][0]) * k, y: g.wp[i][1] + (g.wp[i + 1][1] - g.wp[i][1]) * k };
        }
        dd -= g.seg[i];
    }
    const last = g.wp[g.wp.length - 1];
    return { x: last[0], y: last[1] };
}
function pathCellsOf(wps) {
    const cells = [];
    for (let i = 0; i < wps.length - 1; i++) {
        const [c0, r0] = wps[i], [c1, r1] = wps[i + 1];
        const dc = Math.sign(c1 - c0), dr = Math.sign(r1 - r0);
        let c = c0, r = r0;
        cells.push(c + "," + r);
        while (c !== c1 || r !== r1) { c += dc; r += dr; cells.push(c + "," + r); }
    }
    return cells.filter((k, i) => i === 0 || k !== cells[i - 1]);
}
function simplifyWps(wps) {
    const out = [];
    for (const w of wps) {
        if (out.length && out[out.length - 1][0] === w[0] && out[out.length - 1][1] === w[1]) continue;
        if (out.length >= 2) {
            const a = out[out.length - 2], b = out[out.length - 1];
            if ((a[0] === b[0] && b[0] === w[0]) || (a[1] === b[1] && b[1] === w[1])) { out[out.length - 1] = w; continue; }
        }
        out.push(w);
    }
    return out;
}

/* ---------- handcrafted maps (curated) ---------- */
const MAPS = [
    { name: "Switchback", waypoints: [[0, 2], [13, 2], [13, 5], [2, 5], [2, 8], [15, 8]] },
    { name: "Serpent", waypoints: [[0, 1], [14, 1], [14, 4], [1, 4], [1, 7], [15, 7]] },
    { name: "Riverbend", waypoints: [[0, 5], [4, 5], [4, 1], [9, 1], [9, 8], [13, 8], [13, 3], [15, 3]] },
    { name: "Terrace", waypoints: [[0, 8], [3, 8], [3, 2], [7, 2], [7, 6], [11, 6], [11, 1], [15, 1]] },
    { name: "Zigzag", waypoints: [[0, 1], [3, 1], [3, 8], [6, 8], [6, 1], [9, 1], [9, 8], [12, 8], [12, 1], [15, 1]] },
    { name: "Long Mile", waypoints: [[0, 4], [5, 4], [5, 1], [10, 1], [10, 7], [15, 7]] },
    { name: "Hairpin", waypoints: [[0, 2], [12, 2], [12, 4], [2, 4], [2, 7], [15, 7]] },
    { name: "Causeway", waypoints: [[0, 8], [2, 8], [2, 1], [5, 1], [5, 8], [8, 8], [8, 1], [12, 1], [12, 8], [15, 8]] },
    { name: "Highland", waypoints: [[0, 6], [4, 6], [4, 2], [8, 2], [8, 7], [12, 7], [12, 3], [15, 3]] },
    { name: "Stairway", waypoints: [[0, 8], [2, 8], [2, 6], [5, 6], [5, 4], [8, 4], [8, 2], [11, 2], [11, 1], [15, 1]] },
    { name: "Basin", waypoints: [[0, 1], [6, 1], [6, 8], [10, 8], [10, 3], [15, 3]] },
    { name: "Fork Run", waypoints: [[0, 4], [3, 4], [3, 1], [7, 1], [7, 8], [11, 8], [11, 5], [15, 5]] },
    { name: "Sawtooth", waypoints: [[0, 2], [4, 2], [4, 7], [7, 7], [7, 2], [10, 2], [10, 7], [13, 7], [13, 4], [15, 4]] },
    { name: "Ridge", waypoints: [[0, 7], [6, 7], [6, 2], [1, 2], [1, 5], [10, 5], [10, 1], [15, 1]] },
    { name: "Canal", waypoints: [[0, 3], [2, 3], [2, 7], [13, 7], [13, 2], [6, 2], [6, 5], [15, 5]] },
    { name: "Citadel", waypoints: [[0, 5], [3, 5], [3, 1], [12, 1], [12, 8], [7, 8], [7, 4], [15, 4]] },
];
function getMapByIndex(i) { const m = MAPS[((i % MAPS.length) + MAPS.length) % MAPS.length]; return { name: m.name, waypoints: m.waypoints.map((p) => p.slice()) }; }

/* ---------- random level generator (dengan bukti solvable) ---------- */
function coverageTop2(cells, set, range) {
    const centers = cells.map((k) => { const [c, r] = k.split(",").map(Number); return [c * CELL + CELL / 2, r * CELL + CELL / 2]; });
    const scores = [];
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
        if (set.has(c + "," + r)) continue;
        const cx = c * CELL + CELL / 2, cy = r * CELL + CELL / 2;
        let cov = 0;
        for (const [px, py] of centers) if (Math.hypot(px - cx, py - cy) <= range) cov++;
        scores.push(cov);
    }
    scores.sort((a, b) => b - a);
    return (scores[0] || 0) + (scores[1] || 0);
}
function generateMap(rand) {
    for (let attempt = 0; attempt < 120; attempt++) {
        let r = 1 + Math.floor(rand() * (ROWS - 2));
        const wps = [[0, r]];
        let jog = 0;
        for (let c = 1; c < COLS; c++) {
            if (rand() < 0.6) {
                const dir = rand() < 0.5 ? -1 : 1;
                const nr = clamp(r + dir * (2 + Math.floor(rand() * 4)), 0, ROWS - 1);
                if (Math.abs(nr - r) >= 2) { wps.push([c - 1, nr]); jog += Math.abs(nr - r); r = nr; }
            }
            wps.push([c, r]);
        }
        const waypoints = simplifyWps(wps);
        const cells = pathCellsOf(waypoints);
        const set = new Set(cells);
        if (cells.length < 26 || cells.length > 48 || jog < 8) continue;
        let adj = 0;
        const seen = new Set();
        for (const k of cells) {
            const [c, r] = k.split(",").map(Number);
            for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nk = (c + dc) + "," + (r + dr);
                if (c + dc >= 0 && c + dc < COLS && r + dr >= 0 && r + dr < ROWS && !set.has(nk) && !seen.has(nk)) { seen.add(nk); adj++; }
            }
        }
        if (adj < 18) continue;
        /* bukti solvable: 2 Arrow terbaik dari gold awal harus bisa menutup wave 1 */
        if (coverageTop2(cells, set, TOWERS.arrow.range) < 14) continue;
        return { name: "Endless Map", waypoints, cells };
    }
    const p = MAPS[Math.floor(rand() * MAPS.length)];
    return { name: p.name, waypoints: p.waypoints.map((x) => x.slice()), cells: pathCellsOf(p.waypoints) };
}

/* ---------- 100 handcrafted campaign levels (static) ---------- */
/* Shape: {id,name,map,startGold,lives,wavePlan[8]} where each wave: {count,hp,speed,gold,spacingMs,runners,tanks} */
const LEVELS = [
    { id:1, name:"First Post", map:0, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":21,"speed":18.03,"gold":8,"spacingMs":1275,"runners":false,"tanks":false},
        {"count":5,"hp":29,"speed":19.5,"gold":9,"spacingMs":1255,"runners":false,"tanks":false},
        {"count":6,"hp":38,"speed":20.98,"gold":9,"spacingMs":1235,"runners":false,"tanks":false},
        {"count":7,"hp":47,"speed":22.45,"gold":10,"spacingMs":1215,"runners":false,"tanks":false},
        {"count":10,"hp":55,"speed":23.93,"gold":12,"spacingMs":1195,"runners":false,"tanks":false},
        {"count":11,"hp":64,"speed":25.41,"gold":13,"spacingMs":1175,"runners":false,"tanks":false},
        {"count":12,"hp":73,"speed":26.88,"gold":14,"spacingMs":1155,"runners":false,"tanks":false},
        {"count":13,"hp":81,"speed":28.36,"gold":15,"spacingMs":1135,"runners":false,"tanks":false},
    ] },
    { id:2, name:"Green Lane", map:1, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":21,"speed":18.18,"gold":8,"spacingMs":1270,"runners":false,"tanks":false},
        {"count":5,"hp":30,"speed":19.65,"gold":9,"spacingMs":1250,"runners":false,"tanks":false},
        {"count":6,"hp":38,"speed":21.13,"gold":9,"spacingMs":1230,"runners":false,"tanks":false},
        {"count":7,"hp":47,"speed":22.6,"gold":10,"spacingMs":1210,"runners":false,"tanks":false},
        {"count":10,"hp":56,"speed":24.08,"gold":12,"spacingMs":1190,"runners":false,"tanks":false},
        {"count":11,"hp":64,"speed":25.56,"gold":13,"spacingMs":1170,"runners":false,"tanks":false},
        {"count":12,"hp":73,"speed":27.03,"gold":14,"spacingMs":1150,"runners":true,"tanks":false},
        {"count":13,"hp":82,"speed":28.51,"gold":15,"spacingMs":1130,"runners":true,"tanks":false},
    ] },
    { id:3, name:"Calm Bend", map:5, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":22,"speed":18.33,"gold":8,"spacingMs":1265,"runners":false,"tanks":false},
        {"count":5,"hp":30,"speed":19.8,"gold":9,"spacingMs":1245,"runners":false,"tanks":false},
        {"count":6,"hp":39,"speed":21.28,"gold":9,"spacingMs":1225,"runners":false,"tanks":false},
        {"count":7,"hp":48,"speed":22.75,"gold":10,"spacingMs":1205,"runners":false,"tanks":false},
        {"count":10,"hp":56,"speed":24.23,"gold":12,"spacingMs":1185,"runners":true,"tanks":false},
        {"count":11,"hp":65,"speed":25.71,"gold":13,"spacingMs":1165,"runners":true,"tanks":false},
        {"count":12,"hp":74,"speed":27.18,"gold":14,"spacingMs":1145,"runners":true,"tanks":false},
        {"count":14,"hp":82,"speed":28.66,"gold":15,"spacingMs":1125,"runners":true,"tanks":false},
    ] },
    { id:4, name:"Short Watch", map:3, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":22,"speed":17.88,"gold":8,"spacingMs":1260,"runners":false,"tanks":false},
        {"count":5,"hp":31,"speed":19.35,"gold":9,"spacingMs":1240,"runners":false,"tanks":false},
        {"count":6,"hp":39,"speed":20.83,"gold":9,"spacingMs":1220,"runners":false,"tanks":false},
        {"count":7,"hp":48,"speed":22.3,"gold":10,"spacingMs":1200,"runners":false,"tanks":false},
        {"count":10,"hp":57,"speed":23.78,"gold":12,"spacingMs":1180,"runners":false,"tanks":false},
        {"count":11,"hp":65,"speed":25.26,"gold":13,"spacingMs":1160,"runners":true,"tanks":false},
        {"count":12,"hp":74,"speed":26.73,"gold":14,"spacingMs":1140,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":28.21,"gold":15,"spacingMs":1120,"runners":true,"tanks":true},
    ] },
    { id:5, name:"Frost Intro", map:6, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":20,"speed":18.03,"gold":8,"spacingMs":1255,"runners":false,"tanks":false},
        {"count":5,"hp":29,"speed":19.5,"gold":9,"spacingMs":1235,"runners":false,"tanks":false},
        {"count":6,"hp":37,"speed":20.98,"gold":11,"spacingMs":1215,"runners":false,"tanks":false},
        {"count":7,"hp":46,"speed":22.45,"gold":10,"spacingMs":1195,"runners":false,"tanks":false},
        {"count":10,"hp":55,"speed":23.93,"gold":12,"spacingMs":1175,"runners":false,"tanks":false},
        {"count":11,"hp":63,"speed":25.41,"gold":15,"spacingMs":1155,"runners":true,"tanks":false},
        {"count":12,"hp":72,"speed":26.88,"gold":14,"spacingMs":1135,"runners":true,"tanks":true},
        {"count":13,"hp":81,"speed":28.36,"gold":15,"spacingMs":1115,"runners":true,"tanks":true},
    ] },
    { id:6, name:"Twin Turns", map:2, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":21,"speed":18.18,"gold":8,"spacingMs":1250,"runners":false,"tanks":false},
        {"count":5,"hp":29,"speed":19.65,"gold":9,"spacingMs":1230,"runners":false,"tanks":false},
        {"count":6,"hp":38,"speed":21.13,"gold":9,"spacingMs":1210,"runners":false,"tanks":false},
        {"count":7,"hp":47,"speed":22.6,"gold":10,"spacingMs":1190,"runners":true,"tanks":false},
        {"count":10,"hp":55,"speed":24.08,"gold":12,"spacingMs":1170,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.56,"gold":13,"spacingMs":1150,"runners":true,"tanks":false},
        {"count":12,"hp":73,"speed":27.03,"gold":14,"spacingMs":1130,"runners":true,"tanks":true},
        {"count":14,"hp":81,"speed":28.51,"gold":15,"spacingMs":1110,"runners":true,"tanks":true},
    ] },
    { id:7, name:"Open Yard", map:9, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":21,"speed":18.33,"gold":8,"spacingMs":1280,"runners":false,"tanks":false},
        {"count":5,"hp":30,"speed":19.8,"gold":9,"spacingMs":1260,"runners":false,"tanks":false},
        {"count":6,"hp":38,"speed":21.28,"gold":9,"spacingMs":1240,"runners":false,"tanks":false},
        {"count":7,"hp":47,"speed":22.75,"gold":10,"spacingMs":1220,"runners":true,"tanks":false},
        {"count":10,"hp":56,"speed":24.23,"gold":12,"spacingMs":1200,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.71,"gold":13,"spacingMs":1180,"runners":true,"tanks":false},
        {"count":12,"hp":73,"speed":27.18,"gold":14,"spacingMs":1160,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":28.66,"gold":15,"spacingMs":1140,"runners":true,"tanks":true},
    ] },
    { id:8, name:"Steady March", map:0, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":22,"speed":17.88,"gold":8,"spacingMs":1275,"runners":false,"tanks":false},
        {"count":5,"hp":30,"speed":19.35,"gold":9,"spacingMs":1255,"runners":false,"tanks":false},
        {"count":6,"hp":39,"speed":20.83,"gold":9,"spacingMs":1235,"runners":false,"tanks":false},
        {"count":7,"hp":48,"speed":22.3,"gold":10,"spacingMs":1215,"runners":true,"tanks":false},
        {"count":10,"hp":56,"speed":23.78,"gold":12,"spacingMs":1195,"runners":true,"tanks":false},
        {"count":11,"hp":65,"speed":25.26,"gold":13,"spacingMs":1175,"runners":true,"tanks":false},
        {"count":12,"hp":74,"speed":26.73,"gold":14,"spacingMs":1155,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":28.21,"gold":15,"spacingMs":1135,"runners":true,"tanks":true},
    ] },
    { id:9, name:"Bonus Gold", map:4, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":22,"speed":18.03,"gold":8,"spacingMs":1270,"runners":false,"tanks":false},
        {"count":5,"hp":31,"speed":19.5,"gold":9,"spacingMs":1250,"runners":false,"tanks":false},
        {"count":6,"hp":39,"speed":20.98,"gold":9,"spacingMs":1230,"runners":false,"tanks":false},
        {"count":7,"hp":48,"speed":22.45,"gold":10,"spacingMs":1210,"runners":true,"tanks":false},
        {"count":10,"hp":57,"speed":23.93,"gold":12,"spacingMs":1190,"runners":true,"tanks":false},
        {"count":11,"hp":65,"speed":25.41,"gold":13,"spacingMs":1170,"runners":true,"tanks":false},
        {"count":12,"hp":74,"speed":26.88,"gold":14,"spacingMs":1150,"runners":true,"tanks":true},
        {"count":14,"hp":83,"speed":28.36,"gold":15,"spacingMs":1130,"runners":true,"tanks":true},
    ] },
    { id:10, name:"Gate Drill", map:7, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":20,"speed":18.18,"gold":8,"spacingMs":1265,"runners":false,"tanks":false},
        {"count":5,"hp":29,"speed":19.65,"gold":9,"spacingMs":1245,"runners":false,"tanks":false},
        {"count":6,"hp":37,"speed":21.13,"gold":9,"spacingMs":1225,"runners":false,"tanks":false},
        {"count":7,"hp":46,"speed":22.6,"gold":10,"spacingMs":1205,"runners":true,"tanks":false},
        {"count":10,"hp":55,"speed":24.08,"gold":12,"spacingMs":1185,"runners":true,"tanks":false},
        {"count":12,"hp":69,"speed":25.56,"gold":13,"spacingMs":1165,"runners":true,"tanks":false},
        {"count":13,"hp":78,"speed":27.03,"gold":14,"spacingMs":1145,"runners":true,"tanks":true},
        {"count":14,"hp":87,"speed":28.51,"gold":15,"spacingMs":1125,"runners":true,"tanks":true},
    ] },
    { id:11, name:"River Walk", map:2, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":23,"speed":19.63,"gold":8,"spacingMs":1210,"runners":false,"tanks":false},
        {"count":6,"hp":33,"speed":21.22,"gold":9,"spacingMs":1190,"runners":false,"tanks":false},
        {"count":7,"hp":43,"speed":22.8,"gold":9,"spacingMs":1170,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":24.39,"gold":10,"spacingMs":1150,"runners":true,"tanks":false},
        {"count":11,"hp":63,"speed":25.97,"gold":11,"spacingMs":1130,"runners":true,"tanks":true},
        {"count":12,"hp":73,"speed":27.55,"gold":12,"spacingMs":1110,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":29.14,"gold":13,"spacingMs":1090,"runners":true,"tanks":true},
        {"count":14,"hp":92,"speed":30.72,"gold":14,"spacingMs":1070,"runners":true,"tanks":true},
    ] },
    { id:12, name:"Stone Steps", map:10, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":24,"speed":19.18,"gold":8,"spacingMs":1205,"runners":false,"tanks":false},
        {"count":6,"hp":34,"speed":20.77,"gold":9,"spacingMs":1185,"runners":false,"tanks":false},
        {"count":7,"hp":44,"speed":22.35,"gold":9,"spacingMs":1165,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":23.94,"gold":10,"spacingMs":1145,"runners":true,"tanks":false},
        {"count":11,"hp":63,"speed":25.52,"gold":11,"spacingMs":1125,"runners":true,"tanks":true},
        {"count":12,"hp":73,"speed":27.1,"gold":12,"spacingMs":1105,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":28.69,"gold":13,"spacingMs":1085,"runners":true,"tanks":true},
        {"count":15,"hp":93,"speed":30.27,"gold":14,"spacingMs":1065,"runners":true,"tanks":true},
    ] },
    { id:13, name:"Long Corner", map:5, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":24,"speed":19.33,"gold":8,"spacingMs":1200,"runners":false,"tanks":false},
        {"count":6,"hp":34,"speed":20.92,"gold":9,"spacingMs":1180,"runners":false,"tanks":false},
        {"count":7,"hp":44,"speed":22.5,"gold":9,"spacingMs":1160,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":24.09,"gold":10,"spacingMs":1140,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.67,"gold":11,"spacingMs":1120,"runners":true,"tanks":true},
        {"count":12,"hp":74,"speed":27.25,"gold":12,"spacingMs":1100,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":28.84,"gold":13,"spacingMs":1080,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":30.42,"gold":14,"spacingMs":1060,"runners":true,"tanks":true},
    ] },
    { id:14, name:"Quick Feet", map:8, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":25,"speed":19.48,"gold":8,"spacingMs":1230,"runners":false,"tanks":false},
        {"count":6,"hp":35,"speed":21.07,"gold":9,"spacingMs":1210,"runners":false,"tanks":false},
        {"count":7,"hp":45,"speed":22.65,"gold":9,"spacingMs":1190,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":24.24,"gold":10,"spacingMs":1170,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.82,"gold":11,"spacingMs":1150,"runners":true,"tanks":true},
        {"count":12,"hp":74,"speed":27.4,"gold":12,"spacingMs":1130,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":28.99,"gold":13,"spacingMs":1110,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.57,"gold":14,"spacingMs":1090,"runners":true,"tanks":true},
    ] },
    { id:15, name:"Cannon Yard", map:11, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":23,"speed":19.63,"gold":8,"spacingMs":1225,"runners":false,"tanks":false},
        {"count":6,"hp":33,"speed":21.22,"gold":9,"spacingMs":1205,"runners":false,"tanks":false},
        {"count":7,"hp":43,"speed":22.8,"gold":9,"spacingMs":1185,"runners":false,"tanks":false},
        {"count":8,"hp":52,"speed":24.39,"gold":10,"spacingMs":1165,"runners":true,"tanks":false},
        {"count":11,"hp":62,"speed":25.97,"gold":11,"spacingMs":1145,"runners":true,"tanks":true},
        {"count":12,"hp":72,"speed":27.55,"gold":12,"spacingMs":1125,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":29.14,"gold":13,"spacingMs":1105,"runners":true,"tanks":true},
        {"count":15,"hp":101,"speed":30.72,"gold":14,"spacingMs":1085,"runners":true,"tanks":true},
    ] },
    { id:16, name:"Twin Arrows", map:1, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":23,"speed":19.18,"gold":8,"spacingMs":1220,"runners":false,"tanks":false},
        {"count":6,"hp":33,"speed":20.77,"gold":9,"spacingMs":1200,"runners":false,"tanks":false},
        {"count":7,"hp":43,"speed":22.35,"gold":9,"spacingMs":1180,"runners":true,"tanks":false},
        {"count":8,"hp":53,"speed":23.94,"gold":10,"spacingMs":1160,"runners":true,"tanks":false},
        {"count":11,"hp":63,"speed":25.52,"gold":11,"spacingMs":1140,"runners":true,"tanks":true},
        {"count":12,"hp":73,"speed":27.1,"gold":12,"spacingMs":1120,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":28.69,"gold":13,"spacingMs":1100,"runners":true,"tanks":true},
        {"count":14,"hp":92,"speed":30.27,"gold":14,"spacingMs":1080,"runners":true,"tanks":true},
    ] },
    { id:17, name:"Frost Bend", map:6, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":24,"speed":19.33,"gold":8,"spacingMs":1215,"runners":false,"tanks":false},
        {"count":6,"hp":34,"speed":20.92,"gold":9,"spacingMs":1195,"runners":false,"tanks":false},
        {"count":7,"hp":44,"speed":22.5,"gold":9,"spacingMs":1175,"runners":true,"tanks":false},
        {"count":8,"hp":53,"speed":24.09,"gold":10,"spacingMs":1155,"runners":true,"tanks":false},
        {"count":11,"hp":63,"speed":25.67,"gold":11,"spacingMs":1135,"runners":true,"tanks":true},
        {"count":12,"hp":73,"speed":27.25,"gold":12,"spacingMs":1115,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":28.84,"gold":13,"spacingMs":1095,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":30.42,"gold":14,"spacingMs":1075,"runners":true,"tanks":true},
    ] },
    { id:18, name:"Hill Pass", map:14, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":24,"speed":19.48,"gold":8,"spacingMs":1210,"runners":false,"tanks":false},
        {"count":6,"hp":34,"speed":21.07,"gold":9,"spacingMs":1190,"runners":false,"tanks":false},
        {"count":7,"hp":44,"speed":22.65,"gold":9,"spacingMs":1170,"runners":true,"tanks":false},
        {"count":8,"hp":54,"speed":24.24,"gold":10,"spacingMs":1150,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.82,"gold":11,"spacingMs":1130,"runners":true,"tanks":true},
        {"count":12,"hp":74,"speed":27.4,"gold":12,"spacingMs":1110,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":28.99,"gold":13,"spacingMs":1090,"runners":true,"tanks":true},
        {"count":15,"hp":93,"speed":30.57,"gold":14,"spacingMs":1070,"runners":true,"tanks":true},
    ] },
    { id:19, name:"Warm Up", map:3, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":25,"speed":19.63,"gold":8,"spacingMs":1205,"runners":false,"tanks":false},
        {"count":6,"hp":35,"speed":21.22,"gold":9,"spacingMs":1185,"runners":false,"tanks":false},
        {"count":7,"hp":45,"speed":22.8,"gold":9,"spacingMs":1165,"runners":true,"tanks":false},
        {"count":8,"hp":54,"speed":24.39,"gold":10,"spacingMs":1145,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.97,"gold":11,"spacingMs":1125,"runners":true,"tanks":true},
        {"count":12,"hp":74,"speed":27.55,"gold":12,"spacingMs":1105,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":29.14,"gold":13,"spacingMs":1085,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.72,"gold":14,"spacingMs":1065,"runners":true,"tanks":true},
    ] },
    { id:20, name:"Night Watch", map:7, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":23,"speed":19.18,"gold":8,"spacingMs":1200,"runners":false,"tanks":false},
        {"count":6,"hp":33,"speed":20.77,"gold":9,"spacingMs":1180,"runners":false,"tanks":false},
        {"count":7,"hp":43,"speed":22.35,"gold":9,"spacingMs":1160,"runners":true,"tanks":false},
        {"count":8,"hp":52,"speed":23.94,"gold":10,"spacingMs":1140,"runners":true,"tanks":false},
        {"count":11,"hp":62,"speed":25.52,"gold":11,"spacingMs":1120,"runners":true,"tanks":true},
        {"count":13,"hp":78,"speed":27.1,"gold":12,"spacingMs":1100,"runners":true,"tanks":true},
        {"count":14,"hp":88,"speed":28.69,"gold":13,"spacingMs":1080,"runners":true,"tanks":true},
        {"count":15,"hp":98,"speed":30.27,"gold":14,"spacingMs":1060,"runners":true,"tanks":true},
    ] },
    { id:21, name:"Crossroads", map:9, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":26,"speed":20.64,"gold":7,"spacingMs":1180,"runners":false,"tanks":false},
        {"count":7,"hp":37,"speed":22.33,"gold":8,"spacingMs":1160,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":24.03,"gold":8,"spacingMs":1140,"runners":true,"tanks":false},
        {"count":9,"hp":59,"speed":25.72,"gold":9,"spacingMs":1120,"runners":true,"tanks":false},
        {"count":12,"hp":70,"speed":27.41,"gold":11,"spacingMs":1100,"runners":true,"tanks":true},
        {"count":13,"hp":81,"speed":29.1,"gold":12,"spacingMs":1080,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":30.79,"gold":13,"spacingMs":1060,"runners":true,"tanks":true},
        {"count":16,"hp":104,"speed":32.49,"gold":14,"spacingMs":1040,"runners":true,"tanks":true},
    ] },
    { id:22, name:"Saw Mill", map:12, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":27,"speed":20.79,"gold":7,"spacingMs":1175,"runners":false,"tanks":false},
        {"count":7,"hp":38,"speed":22.48,"gold":8,"spacingMs":1155,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":24.18,"gold":8,"spacingMs":1135,"runners":true,"tanks":false},
        {"count":9,"hp":60,"speed":25.87,"gold":9,"spacingMs":1115,"runners":true,"tanks":false},
        {"count":12,"hp":71,"speed":27.56,"gold":11,"spacingMs":1095,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":29.25,"gold":12,"spacingMs":1075,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":30.94,"gold":13,"spacingMs":1055,"runners":true,"tanks":true},
        {"count":15,"hp":104,"speed":32.64,"gold":14,"spacingMs":1035,"runners":true,"tanks":true},
    ] },
    { id:23, name:"Ridge Line", map:13, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":27,"speed":20.94,"gold":7,"spacingMs":1170,"runners":false,"tanks":false},
        {"count":7,"hp":38,"speed":22.63,"gold":8,"spacingMs":1150,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":24.33,"gold":8,"spacingMs":1130,"runners":true,"tanks":false},
        {"count":9,"hp":60,"speed":26.02,"gold":9,"spacingMs":1110,"runners":true,"tanks":false},
        {"count":12,"hp":71,"speed":27.71,"gold":11,"spacingMs":1090,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":29.4,"gold":12,"spacingMs":1070,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":31.09,"gold":13,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":15,"hp":105,"speed":32.79,"gold":14,"spacingMs":1030,"runners":true,"tanks":true},
    ] },
    { id:24, name:"Cold Creek", map:2, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":28,"speed":20.49,"gold":7,"spacingMs":1165,"runners":false,"tanks":false},
        {"count":7,"hp":39,"speed":22.18,"gold":8,"spacingMs":1145,"runners":false,"tanks":false},
        {"count":8,"hp":50,"speed":23.88,"gold":8,"spacingMs":1125,"runners":true,"tanks":false},
        {"count":9,"hp":61,"speed":25.57,"gold":9,"spacingMs":1105,"runners":true,"tanks":false},
        {"count":12,"hp":72,"speed":27.26,"gold":11,"spacingMs":1085,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":28.95,"gold":12,"spacingMs":1065,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.64,"gold":13,"spacingMs":1045,"runners":true,"tanks":true},
        {"count":16,"hp":105,"speed":32.34,"gold":14,"spacingMs":1025,"runners":true,"tanks":true},
    ] },
    { id:25, name:"Heavy Step", map:4, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":26,"speed":20.64,"gold":7,"spacingMs":1160,"runners":false,"tanks":false},
        {"count":7,"hp":37,"speed":22.33,"gold":8,"spacingMs":1140,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":24.03,"gold":8,"spacingMs":1120,"runners":true,"tanks":false},
        {"count":9,"hp":59,"speed":25.72,"gold":9,"spacingMs":1100,"runners":true,"tanks":false},
        {"count":12,"hp":70,"speed":27.41,"gold":11,"spacingMs":1080,"runners":true,"tanks":true},
        {"count":13,"hp":81,"speed":29.1,"gold":12,"spacingMs":1060,"runners":true,"tanks":true},
        {"count":16,"hp":92,"speed":30.79,"gold":13,"spacingMs":1040,"runners":true,"tanks":true},
        {"count":17,"hp":103,"speed":32.49,"gold":14,"spacingMs":1020,"runners":true,"tanks":true},
    ] },
    { id:26, name:"Fork Guard", map:11, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":26,"speed":20.79,"gold":7,"spacingMs":1155,"runners":false,"tanks":false},
        {"count":7,"hp":37,"speed":22.48,"gold":8,"spacingMs":1135,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":24.18,"gold":8,"spacingMs":1115,"runners":true,"tanks":false},
        {"count":9,"hp":59,"speed":25.87,"gold":9,"spacingMs":1095,"runners":true,"tanks":true},
        {"count":12,"hp":70,"speed":27.56,"gold":11,"spacingMs":1075,"runners":true,"tanks":true},
        {"count":13,"hp":81,"speed":29.25,"gold":12,"spacingMs":1055,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":30.94,"gold":13,"spacingMs":1035,"runners":true,"tanks":true},
        {"count":15,"hp":104,"speed":32.64,"gold":14,"spacingMs":1015,"runners":true,"tanks":true},
    ] },
    { id:27, name:"Open Fire", map:0, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":27,"speed":20.94,"gold":7,"spacingMs":1150,"runners":false,"tanks":false},
        {"count":7,"hp":38,"speed":22.63,"gold":8,"spacingMs":1130,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":24.33,"gold":8,"spacingMs":1110,"runners":true,"tanks":false},
        {"count":9,"hp":60,"speed":26.02,"gold":9,"spacingMs":1090,"runners":true,"tanks":true},
        {"count":12,"hp":71,"speed":27.71,"gold":11,"spacingMs":1070,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":29.4,"gold":12,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":31.09,"gold":13,"spacingMs":1030,"runners":true,"tanks":true},
        {"count":16,"hp":104,"speed":32.79,"gold":14,"spacingMs":1010,"runners":true,"tanks":true},
    ] },
    { id:28, name:"Double Back", map:6, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":27,"speed":20.49,"gold":7,"spacingMs":1180,"runners":false,"tanks":false},
        {"count":7,"hp":38,"speed":22.18,"gold":8,"spacingMs":1160,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":23.88,"gold":8,"spacingMs":1140,"runners":true,"tanks":false},
        {"count":9,"hp":60,"speed":25.57,"gold":9,"spacingMs":1120,"runners":true,"tanks":true},
        {"count":12,"hp":71,"speed":27.26,"gold":11,"spacingMs":1100,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":28.95,"gold":12,"spacingMs":1080,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.64,"gold":13,"spacingMs":1060,"runners":true,"tanks":true},
        {"count":15,"hp":105,"speed":32.34,"gold":14,"spacingMs":1040,"runners":true,"tanks":true},
    ] },
    { id:29, name:"Iron Mile", map:5, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":28,"speed":20.64,"gold":7,"spacingMs":1175,"runners":false,"tanks":false},
        {"count":7,"hp":39,"speed":22.33,"gold":8,"spacingMs":1155,"runners":false,"tanks":false},
        {"count":8,"hp":50,"speed":24.03,"gold":8,"spacingMs":1135,"runners":true,"tanks":false},
        {"count":9,"hp":61,"speed":25.72,"gold":9,"spacingMs":1115,"runners":true,"tanks":true},
        {"count":12,"hp":72,"speed":27.41,"gold":11,"spacingMs":1095,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":29.1,"gold":12,"spacingMs":1075,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.79,"gold":13,"spacingMs":1055,"runners":true,"tanks":true},
        {"count":15,"hp":105,"speed":32.49,"gold":14,"spacingMs":1035,"runners":true,"tanks":true},
    ] },
    { id:30, name:"Amber Gate", map:15, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":26,"speed":20.79,"gold":7,"spacingMs":1170,"runners":false,"tanks":false},
        {"count":7,"hp":37,"speed":22.48,"gold":8,"spacingMs":1150,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":24.18,"gold":8,"spacingMs":1130,"runners":true,"tanks":false},
        {"count":9,"hp":59,"speed":25.87,"gold":9,"spacingMs":1110,"runners":true,"tanks":true},
        {"count":12,"hp":70,"speed":27.56,"gold":11,"spacingMs":1090,"runners":true,"tanks":true},
        {"count":14,"hp":87,"speed":29.25,"gold":12,"spacingMs":1070,"runners":true,"tanks":true},
        {"count":15,"hp":98,"speed":30.94,"gold":13,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":17,"hp":109,"speed":32.64,"gold":14,"spacingMs":1030,"runners":true,"tanks":true},
    ] },
    { id:31, name:"Rush Hour", map:8, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":29,"speed":22.25,"gold":7,"spacingMs":1115,"runners":false,"tanks":false},
        {"count":7,"hp":41,"speed":24.05,"gold":8,"spacingMs":1095,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":25.85,"gold":8,"spacingMs":1075,"runners":true,"tanks":false},
        {"count":9,"hp":65,"speed":27.65,"gold":9,"spacingMs":1055,"runners":true,"tanks":true},
        {"count":12,"hp":77,"speed":29.45,"gold":10,"spacingMs":1035,"runners":true,"tanks":true},
        {"count":13,"hp":89,"speed":31.25,"gold":11,"spacingMs":1015,"runners":true,"tanks":true},
        {"count":14,"hp":101,"speed":33.05,"gold":12,"spacingMs":995,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.85,"gold":13,"spacingMs":975,"runners":true,"tanks":true},
    ] },
    { id:32, name:"Tank Trail", map:10, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":29,"speed":21.8,"gold":7,"spacingMs":1110,"runners":false,"tanks":false},
        {"count":7,"hp":41,"speed":23.6,"gold":8,"spacingMs":1090,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":25.4,"gold":8,"spacingMs":1070,"runners":true,"tanks":false},
        {"count":9,"hp":65,"speed":27.2,"gold":9,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":12,"hp":77,"speed":29,"gold":10,"spacingMs":1030,"runners":true,"tanks":true},
        {"count":13,"hp":89,"speed":30.8,"gold":11,"spacingMs":1010,"runners":true,"tanks":true},
        {"count":14,"hp":101,"speed":32.6,"gold":12,"spacingMs":990,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.4,"gold":13,"spacingMs":970,"runners":true,"tanks":true},
    ] },
    { id:33, name:"Narrow Bend", map:1, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":30,"speed":21.95,"gold":7,"spacingMs":1105,"runners":false,"tanks":false},
        {"count":7,"hp":42,"speed":23.75,"gold":8,"spacingMs":1085,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":25.55,"gold":8,"spacingMs":1065,"runners":true,"tanks":false},
        {"count":9,"hp":66,"speed":27.35,"gold":9,"spacingMs":1045,"runners":true,"tanks":true},
        {"count":12,"hp":78,"speed":29.15,"gold":10,"spacingMs":1025,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":30.95,"gold":11,"spacingMs":1005,"runners":true,"tanks":true},
        {"count":14,"hp":102,"speed":32.75,"gold":12,"spacingMs":985,"runners":true,"tanks":true},
        {"count":16,"hp":114,"speed":34.55,"gold":13,"spacingMs":965,"runners":true,"tanks":true},
    ] },
    { id:34, name:"Frostbite", map:3, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":30,"speed":22.1,"gold":7,"spacingMs":1100,"runners":false,"tanks":false},
        {"count":7,"hp":42,"speed":23.9,"gold":8,"spacingMs":1080,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":25.7,"gold":8,"spacingMs":1060,"runners":true,"tanks":false},
        {"count":9,"hp":66,"speed":27.5,"gold":9,"spacingMs":1040,"runners":true,"tanks":true},
        {"count":12,"hp":78,"speed":29.3,"gold":10,"spacingMs":1020,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.1,"gold":11,"spacingMs":1000,"runners":true,"tanks":true},
        {"count":14,"hp":102,"speed":32.9,"gold":12,"spacingMs":980,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.7,"gold":13,"spacingMs":960,"runners":true,"tanks":true},
    ] },
    { id:35, name:"Cannon Row", map:14, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":28,"speed":22.25,"gold":7,"spacingMs":1130,"runners":false,"tanks":false},
        {"count":7,"hp":40,"speed":24.05,"gold":8,"spacingMs":1110,"runners":false,"tanks":false},
        {"count":8,"hp":52,"speed":25.85,"gold":8,"spacingMs":1090,"runners":true,"tanks":false},
        {"count":9,"hp":64,"speed":27.65,"gold":9,"spacingMs":1070,"runners":true,"tanks":true},
        {"count":12,"hp":76,"speed":29.45,"gold":10,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":13,"hp":88,"speed":31.25,"gold":11,"spacingMs":1030,"runners":true,"tanks":true},
        {"count":14,"hp":100,"speed":33.05,"gold":12,"spacingMs":1010,"runners":true,"tanks":true},
        {"count":15,"hp":112,"speed":34.85,"gold":13,"spacingMs":990,"runners":true,"tanks":true},
    ] },
    { id:36, name:"Switch Run", map:7, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":29,"speed":21.8,"gold":7,"spacingMs":1125,"runners":false,"tanks":false},
        {"count":7,"hp":41,"speed":23.6,"gold":8,"spacingMs":1105,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":25.4,"gold":8,"spacingMs":1085,"runners":true,"tanks":false},
        {"count":9,"hp":65,"speed":27.2,"gold":9,"spacingMs":1065,"runners":true,"tanks":true},
        {"count":12,"hp":77,"speed":29,"gold":10,"spacingMs":1045,"runners":true,"tanks":true},
        {"count":13,"hp":89,"speed":30.8,"gold":11,"spacingMs":1025,"runners":true,"tanks":true},
        {"count":14,"hp":101,"speed":32.6,"gold":12,"spacingMs":1005,"runners":true,"tanks":true},
        {"count":16,"hp":113,"speed":34.4,"gold":13,"spacingMs":985,"runners":true,"tanks":true},
    ] },
    { id:37, name:"High Tide", map:12, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":29,"speed":21.95,"gold":7,"spacingMs":1120,"runners":false,"tanks":false},
        {"count":7,"hp":41,"speed":23.75,"gold":8,"spacingMs":1100,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":25.55,"gold":8,"spacingMs":1080,"runners":true,"tanks":false},
        {"count":9,"hp":65,"speed":27.35,"gold":9,"spacingMs":1060,"runners":true,"tanks":true},
        {"count":12,"hp":77,"speed":29.15,"gold":10,"spacingMs":1040,"runners":true,"tanks":true},
        {"count":13,"hp":89,"speed":30.95,"gold":11,"spacingMs":1020,"runners":true,"tanks":true},
        {"count":14,"hp":101,"speed":32.75,"gold":12,"spacingMs":1000,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.55,"gold":13,"spacingMs":980,"runners":true,"tanks":true},
    ] },
    { id:38, name:"Wolf Pass", map:13, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":30,"speed":22.1,"gold":7,"spacingMs":1115,"runners":false,"tanks":false},
        {"count":7,"hp":42,"speed":23.9,"gold":8,"spacingMs":1095,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":25.7,"gold":8,"spacingMs":1075,"runners":true,"tanks":false},
        {"count":9,"hp":66,"speed":27.5,"gold":9,"spacingMs":1055,"runners":true,"tanks":true},
        {"count":12,"hp":78,"speed":29.3,"gold":10,"spacingMs":1035,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.1,"gold":11,"spacingMs":1015,"runners":true,"tanks":true},
        {"count":14,"hp":102,"speed":32.9,"gold":12,"spacingMs":995,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.7,"gold":13,"spacingMs":975,"runners":true,"tanks":true},
    ] },
    { id:39, name:"Dust Road", map:4, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":30,"speed":22.25,"gold":7,"spacingMs":1110,"runners":false,"tanks":false},
        {"count":7,"hp":42,"speed":24.05,"gold":8,"spacingMs":1090,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":25.85,"gold":8,"spacingMs":1070,"runners":true,"tanks":false},
        {"count":9,"hp":66,"speed":27.65,"gold":9,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":12,"hp":78,"speed":29.45,"gold":10,"spacingMs":1030,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.25,"gold":11,"spacingMs":1010,"runners":true,"tanks":true},
        {"count":14,"hp":102,"speed":33.05,"gold":12,"spacingMs":990,"runners":true,"tanks":true},
        {"count":16,"hp":114,"speed":34.85,"gold":13,"spacingMs":970,"runners":true,"tanks":true},
    ] },
    { id:40, name:"Ember Wall", map:9, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":28,"speed":21.8,"gold":7,"spacingMs":1105,"runners":false,"tanks":false},
        {"count":7,"hp":40,"speed":23.6,"gold":8,"spacingMs":1085,"runners":false,"tanks":false},
        {"count":8,"hp":52,"speed":25.4,"gold":8,"spacingMs":1065,"runners":true,"tanks":false},
        {"count":9,"hp":64,"speed":27.2,"gold":9,"spacingMs":1045,"runners":true,"tanks":true},
        {"count":12,"hp":76,"speed":29,"gold":10,"spacingMs":1025,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.8,"gold":11,"spacingMs":1005,"runners":true,"tanks":true},
        {"count":15,"hp":106,"speed":32.6,"gold":12,"spacingMs":985,"runners":true,"tanks":true},
        {"count":16,"hp":118,"speed":34.4,"gold":13,"spacingMs":965,"runners":true,"tanks":true},
    ] },
    { id:41, name:"Broken Line", map:11, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":31,"speed":22.82,"gold":7,"spacingMs":1050,"runners":false,"tanks":false},
        {"count":8,"hp":44,"speed":24.69,"gold":8,"spacingMs":1030,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":26.57,"gold":8,"spacingMs":1010,"runners":true,"tanks":false},
        {"count":10,"hp":70,"speed":28.44,"gold":9,"spacingMs":990,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":30.31,"gold":10,"spacingMs":970,"runners":true,"tanks":true},
        {"count":14,"hp":96,"speed":32.18,"gold":11,"spacingMs":950,"runners":true,"tanks":true},
        {"count":15,"hp":109,"speed":34.05,"gold":12,"spacingMs":930,"runners":true,"tanks":true},
        {"count":16,"hp":121,"speed":35.93,"gold":13,"spacingMs":910,"runners":true,"tanks":true},
    ] },
    { id:42, name:"Storm Gate", map:15, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":31,"speed":22.97,"gold":7,"spacingMs":1080,"runners":false,"tanks":false},
        {"count":8,"hp":44,"speed":24.84,"gold":8,"spacingMs":1060,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":26.72,"gold":8,"spacingMs":1040,"runners":true,"tanks":false},
        {"count":10,"hp":70,"speed":28.59,"gold":9,"spacingMs":1020,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":30.46,"gold":10,"spacingMs":1000,"runners":true,"tanks":true},
        {"count":14,"hp":96,"speed":32.33,"gold":11,"spacingMs":980,"runners":true,"tanks":true},
        {"count":15,"hp":109,"speed":34.2,"gold":12,"spacingMs":960,"runners":true,"tanks":true},
        {"count":17,"hp":122,"speed":36.08,"gold":13,"spacingMs":940,"runners":true,"tanks":true},
    ] },
    { id:43, name:"Iron Bend", map:2, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":32,"speed":23.12,"gold":7,"spacingMs":1075,"runners":false,"tanks":false},
        {"count":8,"hp":45,"speed":24.99,"gold":8,"spacingMs":1055,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":26.87,"gold":8,"spacingMs":1035,"runners":true,"tanks":false},
        {"count":10,"hp":71,"speed":28.74,"gold":9,"spacingMs":1015,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":30.61,"gold":10,"spacingMs":995,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.48,"gold":11,"spacingMs":975,"runners":true,"tanks":true},
        {"count":15,"hp":110,"speed":34.35,"gold":12,"spacingMs":955,"runners":true,"tanks":true},
        {"count":16,"hp":122,"speed":36.23,"gold":13,"spacingMs":935,"runners":true,"tanks":true},
    ] },
    { id:44, name:"Swift Tide", map:6, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":32,"speed":22.67,"gold":7,"spacingMs":1070,"runners":false,"tanks":false},
        {"count":8,"hp":45,"speed":24.54,"gold":8,"spacingMs":1050,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":26.42,"gold":8,"spacingMs":1030,"runners":true,"tanks":false},
        {"count":10,"hp":71,"speed":28.29,"gold":9,"spacingMs":1010,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":30.16,"gold":10,"spacingMs":990,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.03,"gold":11,"spacingMs":970,"runners":true,"tanks":true},
        {"count":15,"hp":110,"speed":33.9,"gold":12,"spacingMs":950,"runners":true,"tanks":true},
        {"count":16,"hp":123,"speed":35.78,"gold":13,"spacingMs":930,"runners":true,"tanks":true},
    ] },
    { id:45, name:"Cold March", map:0, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":30,"speed":22.82,"gold":7,"spacingMs":1065,"runners":false,"tanks":false},
        {"count":8,"hp":43,"speed":24.69,"gold":8,"spacingMs":1045,"runners":false,"tanks":false},
        {"count":9,"hp":56,"speed":26.57,"gold":8,"spacingMs":1025,"runners":true,"tanks":false},
        {"count":10,"hp":69,"speed":28.44,"gold":9,"spacingMs":1005,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":30.31,"gold":10,"spacingMs":985,"runners":true,"tanks":true},
        {"count":14,"hp":95,"speed":32.18,"gold":11,"spacingMs":965,"runners":true,"tanks":true},
        {"count":15,"hp":108,"speed":34.05,"gold":12,"spacingMs":945,"runners":true,"tanks":true},
        {"count":17,"hp":121,"speed":35.93,"gold":13,"spacingMs":925,"runners":true,"tanks":true},
    ] },
    { id:46, name:"Stone Rain", map:10, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":31,"speed":22.97,"gold":7,"spacingMs":1060,"runners":false,"tanks":false},
        {"count":8,"hp":44,"speed":24.84,"gold":8,"spacingMs":1040,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":26.72,"gold":8,"spacingMs":1020,"runners":true,"tanks":false},
        {"count":10,"hp":70,"speed":28.59,"gold":9,"spacingMs":1000,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":30.46,"gold":10,"spacingMs":980,"runners":true,"tanks":true},
        {"count":14,"hp":96,"speed":32.33,"gold":11,"spacingMs":960,"runners":true,"tanks":true},
        {"count":15,"hp":109,"speed":34.2,"gold":12,"spacingMs":940,"runners":true,"tanks":true},
        {"count":16,"hp":121,"speed":36.08,"gold":13,"spacingMs":920,"runners":true,"tanks":true},
    ] },
    { id:47, name:"Twin Siege", map:8, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":31,"speed":23.12,"gold":7,"spacingMs":1055,"runners":false,"tanks":false},
        {"count":8,"hp":44,"speed":24.99,"gold":8,"spacingMs":1035,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":26.87,"gold":8,"spacingMs":1015,"runners":true,"tanks":false},
        {"count":10,"hp":70,"speed":28.74,"gold":9,"spacingMs":995,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":30.61,"gold":10,"spacingMs":975,"runners":true,"tanks":true},
        {"count":14,"hp":96,"speed":32.48,"gold":11,"spacingMs":955,"runners":true,"tanks":true},
        {"count":15,"hp":109,"speed":34.35,"gold":12,"spacingMs":935,"runners":true,"tanks":true},
        {"count":16,"hp":122,"speed":36.23,"gold":13,"spacingMs":915,"runners":true,"tanks":true},
    ] },
    { id:48, name:"Dark Mile", map:5, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":32,"speed":22.67,"gold":7,"spacingMs":1050,"runners":false,"tanks":false},
        {"count":8,"hp":45,"speed":24.54,"gold":8,"spacingMs":1030,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":26.42,"gold":8,"spacingMs":1010,"runners":true,"tanks":false},
        {"count":10,"hp":71,"speed":28.29,"gold":9,"spacingMs":990,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":30.16,"gold":10,"spacingMs":970,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.03,"gold":11,"spacingMs":950,"runners":true,"tanks":true},
        {"count":15,"hp":110,"speed":33.9,"gold":12,"spacingMs":930,"runners":true,"tanks":true},
        {"count":17,"hp":122,"speed":35.78,"gold":13,"spacingMs":910,"runners":true,"tanks":true},
    ] },
    { id:49, name:"Red Ridge", map:13, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":32,"speed":22.82,"gold":7,"spacingMs":1080,"runners":false,"tanks":false},
        {"count":8,"hp":45,"speed":24.69,"gold":8,"spacingMs":1060,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":26.57,"gold":8,"spacingMs":1040,"runners":true,"tanks":false},
        {"count":10,"hp":71,"speed":28.44,"gold":9,"spacingMs":1020,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":30.31,"gold":10,"spacingMs":1000,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.18,"gold":11,"spacingMs":980,"runners":true,"tanks":true},
        {"count":15,"hp":110,"speed":34.05,"gold":12,"spacingMs":960,"runners":true,"tanks":true},
        {"count":16,"hp":123,"speed":35.93,"gold":13,"spacingMs":940,"runners":true,"tanks":true},
    ] },
    { id:50, name:"Last Light", map:7, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":30,"speed":22.97,"gold":7,"spacingMs":1075,"runners":false,"tanks":false},
        {"count":8,"hp":43,"speed":24.84,"gold":8,"spacingMs":1055,"runners":false,"tanks":false},
        {"count":9,"hp":56,"speed":26.72,"gold":8,"spacingMs":1035,"runners":true,"tanks":false},
        {"count":10,"hp":69,"speed":28.59,"gold":9,"spacingMs":1015,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":30.46,"gold":10,"spacingMs":995,"runners":true,"tanks":true},
        {"count":15,"hp":101,"speed":32.33,"gold":11,"spacingMs":975,"runners":true,"tanks":true},
        {"count":16,"hp":114,"speed":34.2,"gold":12,"spacingMs":955,"runners":true,"tanks":true},
        {"count":19,"hp":146,"speed":36.08,"gold":13,"spacingMs":935,"runners":true,"tanks":true},
    ] },
    { id:51, name:"Hammer Run", map:12, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":34,"speed":23.99,"gold":7,"spacingMs":1020,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":25.94,"gold":8,"spacingMs":1000,"runners":false,"tanks":false},
        {"count":9,"hp":62,"speed":27.88,"gold":8,"spacingMs":980,"runners":true,"tanks":false},
        {"count":10,"hp":76,"speed":29.83,"gold":9,"spacingMs":960,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.77,"gold":10,"spacingMs":940,"runners":true,"tanks":true},
        {"count":14,"hp":104,"speed":33.71,"gold":10,"spacingMs":920,"runners":true,"tanks":true},
        {"count":15,"hp":127,"speed":35.66,"gold":11,"spacingMs":900,"runners":true,"tanks":true},
        {"count":17,"hp":141,"speed":37.6,"gold":12,"spacingMs":880,"runners":true,"tanks":true},
    ] },
    { id:52, name:"Frost Lock", map:3, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":34,"speed":23.54,"gold":7,"spacingMs":1015,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":25.49,"gold":8,"spacingMs":995,"runners":false,"tanks":false},
        {"count":9,"hp":62,"speed":27.43,"gold":8,"spacingMs":975,"runners":true,"tanks":false},
        {"count":10,"hp":77,"speed":29.38,"gold":9,"spacingMs":955,"runners":true,"tanks":true},
        {"count":13,"hp":91,"speed":31.32,"gold":10,"spacingMs":935,"runners":true,"tanks":true},
        {"count":14,"hp":105,"speed":33.26,"gold":10,"spacingMs":915,"runners":true,"tanks":true},
        {"count":15,"hp":127,"speed":35.21,"gold":11,"spacingMs":895,"runners":true,"tanks":true},
        {"count":16,"hp":141,"speed":37.15,"gold":12,"spacingMs":875,"runners":true,"tanks":true},
    ] },
    { id:53, name:"Cannon Hill", map:14, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":35,"speed":23.69,"gold":7,"spacingMs":1010,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":25.64,"gold":8,"spacingMs":990,"runners":false,"tanks":false},
        {"count":9,"hp":63,"speed":27.58,"gold":8,"spacingMs":970,"runners":true,"tanks":false},
        {"count":10,"hp":77,"speed":29.53,"gold":9,"spacingMs":950,"runners":true,"tanks":true},
        {"count":13,"hp":91,"speed":31.47,"gold":10,"spacingMs":930,"runners":true,"tanks":true},
        {"count":14,"hp":105,"speed":33.41,"gold":10,"spacingMs":910,"runners":true,"tanks":true},
        {"count":15,"hp":128,"speed":35.36,"gold":11,"spacingMs":890,"runners":true,"tanks":true},
        {"count":16,"hp":142,"speed":37.3,"gold":12,"spacingMs":870,"runners":true,"tanks":true},
    ] },
    { id:54, name:"Grinder", map:9, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":35,"speed":23.84,"gold":7,"spacingMs":1005,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":25.79,"gold":8,"spacingMs":985,"runners":false,"tanks":false},
        {"count":9,"hp":63,"speed":27.73,"gold":8,"spacingMs":965,"runners":true,"tanks":false},
        {"count":10,"hp":78,"speed":29.68,"gold":9,"spacingMs":945,"runners":true,"tanks":true},
        {"count":13,"hp":92,"speed":31.62,"gold":10,"spacingMs":925,"runners":true,"tanks":true},
        {"count":14,"hp":106,"speed":33.56,"gold":10,"spacingMs":905,"runners":true,"tanks":true},
        {"count":15,"hp":128,"speed":35.51,"gold":11,"spacingMs":885,"runners":true,"tanks":true},
        {"count":17,"hp":142,"speed":37.45,"gold":12,"spacingMs":865,"runners":true,"tanks":true},
    ] },
    { id:55, name:"Night Siege", map:15, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":33,"speed":23.99,"gold":7,"spacingMs":1000,"runners":false,"tanks":false},
        {"count":8,"hp":47,"speed":25.94,"gold":8,"spacingMs":980,"runners":false,"tanks":false},
        {"count":9,"hp":61,"speed":27.88,"gold":8,"spacingMs":960,"runners":true,"tanks":false},
        {"count":10,"hp":76,"speed":29.83,"gold":9,"spacingMs":940,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.77,"gold":10,"spacingMs":920,"runners":true,"tanks":true},
        {"count":14,"hp":104,"speed":33.71,"gold":10,"spacingMs":900,"runners":true,"tanks":true},
        {"count":15,"hp":126,"speed":35.66,"gold":11,"spacingMs":880,"runners":true,"tanks":true},
        {"count":16,"hp":140,"speed":37.6,"gold":12,"spacingMs":860,"runners":true,"tanks":true},
    ] },
    { id:56, name:"Long Haul", map:4, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":34,"speed":23.54,"gold":7,"spacingMs":1030,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":25.49,"gold":8,"spacingMs":1010,"runners":false,"tanks":false},
        {"count":9,"hp":62,"speed":27.43,"gold":8,"spacingMs":990,"runners":true,"tanks":false},
        {"count":10,"hp":76,"speed":29.38,"gold":9,"spacingMs":970,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.32,"gold":10,"spacingMs":950,"runners":true,"tanks":true},
        {"count":14,"hp":104,"speed":33.26,"gold":10,"spacingMs":930,"runners":true,"tanks":true},
        {"count":15,"hp":127,"speed":35.21,"gold":11,"spacingMs":910,"runners":true,"tanks":true},
        {"count":16,"hp":141,"speed":37.15,"gold":12,"spacingMs":890,"runners":true,"tanks":true},
    ] },
    { id:57, name:"Bleak Pass", map:1, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":34,"speed":23.69,"gold":7,"spacingMs":1025,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":25.64,"gold":8,"spacingMs":1005,"runners":false,"tanks":false},
        {"count":9,"hp":62,"speed":27.58,"gold":8,"spacingMs":985,"runners":true,"tanks":false},
        {"count":10,"hp":77,"speed":29.53,"gold":9,"spacingMs":965,"runners":true,"tanks":true},
        {"count":13,"hp":91,"speed":31.47,"gold":10,"spacingMs":945,"runners":true,"tanks":true},
        {"count":14,"hp":105,"speed":33.41,"gold":10,"spacingMs":925,"runners":true,"tanks":true},
        {"count":15,"hp":127,"speed":35.36,"gold":11,"spacingMs":905,"runners":true,"tanks":true},
        {"count":17,"hp":141,"speed":37.3,"gold":12,"spacingMs":885,"runners":true,"tanks":true},
    ] },
    { id:58, name:"Ash Road", map:11, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":35,"speed":23.84,"gold":7,"spacingMs":1020,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":25.79,"gold":8,"spacingMs":1000,"runners":false,"tanks":false},
        {"count":9,"hp":63,"speed":27.73,"gold":8,"spacingMs":980,"runners":true,"tanks":false},
        {"count":10,"hp":77,"speed":29.68,"gold":9,"spacingMs":960,"runners":true,"tanks":true},
        {"count":13,"hp":91,"speed":31.62,"gold":10,"spacingMs":940,"runners":true,"tanks":true},
        {"count":14,"hp":105,"speed":33.56,"gold":10,"spacingMs":920,"runners":true,"tanks":true},
        {"count":15,"hp":128,"speed":35.51,"gold":11,"spacingMs":900,"runners":true,"tanks":true},
        {"count":16,"hp":142,"speed":37.45,"gold":12,"spacingMs":880,"runners":true,"tanks":true},
    ] },
    { id:59, name:"War Drum", map:6, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":35,"speed":23.99,"gold":7,"spacingMs":1015,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":25.94,"gold":8,"spacingMs":995,"runners":false,"tanks":false},
        {"count":9,"hp":63,"speed":27.88,"gold":8,"spacingMs":975,"runners":true,"tanks":false},
        {"count":10,"hp":78,"speed":29.83,"gold":9,"spacingMs":955,"runners":true,"tanks":true},
        {"count":13,"hp":92,"speed":31.77,"gold":10,"spacingMs":935,"runners":true,"tanks":true},
        {"count":14,"hp":106,"speed":33.71,"gold":10,"spacingMs":915,"runners":true,"tanks":true},
        {"count":15,"hp":128,"speed":35.66,"gold":11,"spacingMs":895,"runners":true,"tanks":true},
        {"count":16,"hp":142,"speed":37.6,"gold":12,"spacingMs":875,"runners":true,"tanks":true},
    ] },
    { id:60, name:"Iron Tide", map:2, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":33,"speed":23.54,"gold":7,"spacingMs":1010,"runners":false,"tanks":false},
        {"count":8,"hp":47,"speed":25.49,"gold":8,"spacingMs":990,"runners":false,"tanks":false},
        {"count":9,"hp":61,"speed":27.43,"gold":8,"spacingMs":970,"runners":true,"tanks":false},
        {"count":10,"hp":76,"speed":29.38,"gold":9,"spacingMs":950,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.32,"gold":10,"spacingMs":930,"runners":true,"tanks":true},
        {"count":15,"hp":110,"speed":33.26,"gold":10,"spacingMs":910,"runners":true,"tanks":true},
        {"count":16,"hp":132,"speed":35.21,"gold":11,"spacingMs":890,"runners":true,"tanks":true},
        {"count":18,"hp":146,"speed":37.15,"gold":12,"spacingMs":870,"runners":true,"tanks":true},
    ] },
    { id:61, name:"Blood Bend", map:13, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":36,"speed":24.57,"gold":7,"spacingMs":955,"runners":false,"tanks":false},
        {"count":9,"hp":52,"speed":26.58,"gold":8,"spacingMs":935,"runners":false,"tanks":false},
        {"count":10,"hp":67,"speed":28.6,"gold":7,"spacingMs":915,"runners":true,"tanks":false},
        {"count":11,"hp":82,"speed":30.61,"gold":8,"spacingMs":895,"runners":true,"tanks":true},
        {"count":14,"hp":98,"speed":32.63,"gold":9,"spacingMs":875,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.65,"gold":10,"spacingMs":855,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":37.86,"gold":11,"spacingMs":835,"runners":true,"tanks":true},
        {"count":17,"hp":152,"speed":39.88,"gold":12,"spacingMs":815,"runners":true,"tanks":true},
    ] },
    { id:62, name:"Gauntlet", map:7, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":37,"speed":24.72,"gold":7,"spacingMs":950,"runners":false,"tanks":false},
        {"count":9,"hp":52,"speed":26.73,"gold":8,"spacingMs":930,"runners":false,"tanks":false},
        {"count":10,"hp":68,"speed":28.75,"gold":7,"spacingMs":910,"runners":true,"tanks":false},
        {"count":11,"hp":83,"speed":30.76,"gold":8,"spacingMs":890,"runners":true,"tanks":true},
        {"count":14,"hp":98,"speed":32.78,"gold":9,"spacingMs":870,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.8,"gold":10,"spacingMs":850,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":38.01,"gold":11,"spacingMs":830,"runners":true,"tanks":true},
        {"count":17,"hp":152,"speed":40.03,"gold":12,"spacingMs":810,"runners":true,"tanks":true},
    ] },
    { id:63, name:"Cold Fury", map:8, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":37,"speed":24.87,"gold":7,"spacingMs":980,"runners":false,"tanks":false},
        {"count":9,"hp":53,"speed":26.88,"gold":8,"spacingMs":960,"runners":false,"tanks":false},
        {"count":10,"hp":68,"speed":28.9,"gold":7,"spacingMs":940,"runners":true,"tanks":false},
        {"count":11,"hp":83,"speed":30.91,"gold":8,"spacingMs":920,"runners":true,"tanks":true},
        {"count":14,"hp":99,"speed":32.93,"gold":9,"spacingMs":900,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.95,"gold":10,"spacingMs":880,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":38.16,"gold":11,"spacingMs":860,"runners":true,"tanks":true},
        {"count":18,"hp":153,"speed":40.18,"gold":12,"spacingMs":840,"runners":true,"tanks":true},
    ] },
    { id:64, name:"Siege Line", map:10, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":38,"speed":24.42,"gold":7,"spacingMs":975,"runners":false,"tanks":false},
        {"count":9,"hp":53,"speed":26.43,"gold":8,"spacingMs":955,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":28.45,"gold":7,"spacingMs":935,"runners":true,"tanks":false},
        {"count":11,"hp":84,"speed":30.46,"gold":8,"spacingMs":915,"runners":true,"tanks":true},
        {"count":14,"hp":99,"speed":32.48,"gold":9,"spacingMs":895,"runners":true,"tanks":true},
        {"count":15,"hp":115,"speed":34.5,"gold":10,"spacingMs":875,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":37.71,"gold":11,"spacingMs":855,"runners":true,"tanks":true},
        {"count":17,"hp":153,"speed":39.73,"gold":12,"spacingMs":835,"runners":true,"tanks":true},
    ] },
    { id:65, name:"Storm Run", map:5, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":36,"speed":24.57,"gold":7,"spacingMs":970,"runners":false,"tanks":false},
        {"count":9,"hp":51,"speed":26.58,"gold":8,"spacingMs":950,"runners":false,"tanks":false},
        {"count":10,"hp":67,"speed":28.6,"gold":7,"spacingMs":930,"runners":true,"tanks":false},
        {"count":11,"hp":82,"speed":30.61,"gold":8,"spacingMs":910,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.63,"gold":9,"spacingMs":890,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.65,"gold":10,"spacingMs":870,"runners":true,"tanks":true},
        {"count":16,"hp":136,"speed":37.86,"gold":11,"spacingMs":850,"runners":true,"tanks":true},
        {"count":17,"hp":151,"speed":39.88,"gold":12,"spacingMs":830,"runners":true,"tanks":true},
    ] },
    { id:66, name:"Bone Yard", map:12, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":36,"speed":24.72,"gold":7,"spacingMs":965,"runners":false,"tanks":false},
        {"count":9,"hp":52,"speed":26.73,"gold":8,"spacingMs":945,"runners":false,"tanks":false},
        {"count":10,"hp":67,"speed":28.75,"gold":7,"spacingMs":925,"runners":true,"tanks":false},
        {"count":11,"hp":82,"speed":30.76,"gold":8,"spacingMs":905,"runners":true,"tanks":true},
        {"count":14,"hp":98,"speed":32.78,"gold":9,"spacingMs":885,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.8,"gold":10,"spacingMs":865,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":38.01,"gold":11,"spacingMs":845,"runners":true,"tanks":true},
        {"count":18,"hp":152,"speed":40.03,"gold":12,"spacingMs":825,"runners":true,"tanks":true},
    ] },
    { id:67, name:"Black Gate", map:15, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":37,"speed":24.87,"gold":7,"spacingMs":960,"runners":false,"tanks":false},
        {"count":9,"hp":52,"speed":26.88,"gold":8,"spacingMs":940,"runners":false,"tanks":false},
        {"count":10,"hp":68,"speed":28.9,"gold":7,"spacingMs":920,"runners":true,"tanks":false},
        {"count":11,"hp":83,"speed":30.91,"gold":8,"spacingMs":900,"runners":true,"tanks":true},
        {"count":14,"hp":98,"speed":32.93,"gold":9,"spacingMs":880,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.95,"gold":10,"spacingMs":860,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":38.16,"gold":11,"spacingMs":840,"runners":true,"tanks":true},
        {"count":17,"hp":152,"speed":40.18,"gold":12,"spacingMs":820,"runners":true,"tanks":true},
    ] },
    { id:68, name:"Fire Mile", map:0, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":37,"speed":24.42,"gold":7,"spacingMs":955,"runners":false,"tanks":false},
        {"count":9,"hp":53,"speed":26.43,"gold":8,"spacingMs":935,"runners":false,"tanks":false},
        {"count":10,"hp":68,"speed":28.45,"gold":7,"spacingMs":915,"runners":true,"tanks":false},
        {"count":11,"hp":83,"speed":30.46,"gold":8,"spacingMs":895,"runners":true,"tanks":true},
        {"count":14,"hp":99,"speed":32.48,"gold":9,"spacingMs":875,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.5,"gold":10,"spacingMs":855,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":37.71,"gold":11,"spacingMs":835,"runners":true,"tanks":true},
        {"count":17,"hp":153,"speed":39.73,"gold":12,"spacingMs":815,"runners":true,"tanks":true},
    ] },
    { id:69, name:"Dead March", map:4, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":38,"speed":24.57,"gold":7,"spacingMs":950,"runners":false,"tanks":false},
        {"count":9,"hp":53,"speed":26.58,"gold":8,"spacingMs":930,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":28.6,"gold":7,"spacingMs":910,"runners":true,"tanks":false},
        {"count":11,"hp":84,"speed":30.61,"gold":8,"spacingMs":890,"runners":true,"tanks":true},
        {"count":14,"hp":99,"speed":32.63,"gold":9,"spacingMs":870,"runners":true,"tanks":true},
        {"count":15,"hp":115,"speed":34.65,"gold":10,"spacingMs":850,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":37.86,"gold":11,"spacingMs":830,"runners":true,"tanks":true},
        {"count":18,"hp":153,"speed":39.88,"gold":12,"spacingMs":810,"runners":true,"tanks":true},
    ] },
    { id:70, name:"Iron Storm", map:9, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":36,"speed":24.72,"gold":7,"spacingMs":980,"runners":false,"tanks":false},
        {"count":9,"hp":51,"speed":26.73,"gold":8,"spacingMs":960,"runners":false,"tanks":false},
        {"count":10,"hp":67,"speed":28.75,"gold":7,"spacingMs":940,"runners":true,"tanks":false},
        {"count":11,"hp":82,"speed":30.76,"gold":8,"spacingMs":920,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.78,"gold":9,"spacingMs":900,"runners":true,"tanks":true},
        {"count":16,"hp":119,"speed":34.8,"gold":10,"spacingMs":880,"runners":true,"tanks":true},
        {"count":17,"hp":142,"speed":38.01,"gold":11,"spacingMs":860,"runners":true,"tanks":true},
        {"count":18,"hp":157,"speed":40.03,"gold":12,"spacingMs":840,"runners":true,"tanks":true},
    ] },
    { id:71, name:"No Mercy", map:11, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":40,"speed":25.74,"gold":6,"spacingMs":925,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":27.83,"gold":7,"spacingMs":905,"runners":false,"tanks":false},
        {"count":10,"hp":73,"speed":29.91,"gold":7,"spacingMs":885,"runners":true,"tanks":false},
        {"count":11,"hp":90,"speed":32,"gold":8,"spacingMs":865,"runners":true,"tanks":true},
        {"count":14,"hp":107,"speed":34.09,"gold":9,"spacingMs":845,"runners":true,"tanks":true},
        {"count":15,"hp":124,"speed":36.18,"gold":10,"spacingMs":825,"runners":true,"tanks":true},
        {"count":16,"hp":149,"speed":39.47,"gold":11,"spacingMs":805,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":41.55,"gold":12,"spacingMs":785,"runners":true,"tanks":true},
    ] },
    { id:72, name:"Deep Frost", map:3, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":40,"speed":25.29,"gold":6,"spacingMs":920,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":27.38,"gold":7,"spacingMs":900,"runners":false,"tanks":false},
        {"count":10,"hp":74,"speed":29.46,"gold":7,"spacingMs":880,"runners":true,"tanks":false},
        {"count":11,"hp":91,"speed":31.55,"gold":8,"spacingMs":860,"runners":true,"tanks":true},
        {"count":14,"hp":107,"speed":33.64,"gold":9,"spacingMs":840,"runners":true,"tanks":true},
        {"count":15,"hp":124,"speed":35.73,"gold":10,"spacingMs":820,"runners":true,"tanks":true},
        {"count":16,"hp":149,"speed":39.02,"gold":11,"spacingMs":800,"runners":true,"tanks":true},
        {"count":18,"hp":166,"speed":41.1,"gold":12,"spacingMs":780,"runners":true,"tanks":true},
    ] },
    { id:73, name:"Cannon Hell", map:14, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":41,"speed":25.44,"gold":6,"spacingMs":915,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":27.53,"gold":7,"spacingMs":895,"runners":false,"tanks":false},
        {"count":10,"hp":74,"speed":29.61,"gold":7,"spacingMs":875,"runners":true,"tanks":false},
        {"count":11,"hp":91,"speed":31.7,"gold":8,"spacingMs":855,"runners":true,"tanks":true},
        {"count":14,"hp":108,"speed":33.79,"gold":9,"spacingMs":835,"runners":true,"tanks":true},
        {"count":15,"hp":125,"speed":35.88,"gold":10,"spacingMs":815,"runners":true,"tanks":true},
        {"count":16,"hp":150,"speed":39.17,"gold":11,"spacingMs":795,"runners":true,"tanks":true},
        {"count":17,"hp":166,"speed":41.25,"gold":12,"spacingMs":775,"runners":true,"tanks":true},
    ] },
    { id:74, name:"Titan Walk", map:6, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":41,"speed":25.59,"gold":6,"spacingMs":910,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":27.68,"gold":7,"spacingMs":890,"runners":false,"tanks":false},
        {"count":10,"hp":75,"speed":29.76,"gold":7,"spacingMs":870,"runners":true,"tanks":false},
        {"count":11,"hp":92,"speed":31.85,"gold":8,"spacingMs":850,"runners":true,"tanks":true},
        {"count":14,"hp":108,"speed":33.94,"gold":9,"spacingMs":830,"runners":true,"tanks":true},
        {"count":15,"hp":125,"speed":36.03,"gold":10,"spacingMs":810,"runners":true,"tanks":true},
        {"count":16,"hp":150,"speed":39.32,"gold":11,"spacingMs":790,"runners":true,"tanks":true},
        {"count":17,"hp":167,"speed":41.4,"gold":12,"spacingMs":770,"runners":true,"tanks":true},
    ] },
    { id:75, name:"Razor Path", map:1, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":39,"speed":25.74,"gold":6,"spacingMs":905,"runners":false,"tanks":false},
        {"count":9,"hp":56,"speed":27.83,"gold":7,"spacingMs":885,"runners":false,"tanks":false},
        {"count":10,"hp":73,"speed":29.91,"gold":7,"spacingMs":865,"runners":true,"tanks":false},
        {"count":11,"hp":90,"speed":32,"gold":8,"spacingMs":845,"runners":true,"tanks":true},
        {"count":14,"hp":106,"speed":34.09,"gold":9,"spacingMs":825,"runners":true,"tanks":true},
        {"count":15,"hp":123,"speed":36.18,"gold":10,"spacingMs":805,"runners":true,"tanks":true},
        {"count":16,"hp":148,"speed":39.47,"gold":11,"spacingMs":785,"runners":true,"tanks":true},
        {"count":18,"hp":190,"speed":43.05,"gold":12,"spacingMs":765,"runners":true,"tanks":true},
    ] },
    { id:76, name:"Grim Tide", map:2, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":40,"speed":25.29,"gold":6,"spacingMs":900,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":27.38,"gold":7,"spacingMs":880,"runners":false,"tanks":false},
        {"count":10,"hp":73,"speed":29.46,"gold":7,"spacingMs":860,"runners":true,"tanks":false},
        {"count":11,"hp":90,"speed":31.55,"gold":8,"spacingMs":840,"runners":true,"tanks":true},
        {"count":14,"hp":107,"speed":33.64,"gold":9,"spacingMs":820,"runners":true,"tanks":true},
        {"count":15,"hp":124,"speed":35.73,"gold":10,"spacingMs":800,"runners":true,"tanks":true},
        {"count":16,"hp":149,"speed":39.02,"gold":11,"spacingMs":780,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":41.1,"gold":12,"spacingMs":760,"runners":true,"tanks":true},
    ] },
    { id:77, name:"Last Stand", map:7, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":40,"speed":25.44,"gold":6,"spacingMs":930,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":27.53,"gold":7,"spacingMs":910,"runners":false,"tanks":false},
        {"count":10,"hp":74,"speed":29.61,"gold":7,"spacingMs":890,"runners":true,"tanks":false},
        {"count":11,"hp":91,"speed":31.7,"gold":8,"spacingMs":870,"runners":true,"tanks":true},
        {"count":14,"hp":107,"speed":33.79,"gold":9,"spacingMs":850,"runners":true,"tanks":true},
        {"count":15,"hp":124,"speed":35.88,"gold":10,"spacingMs":830,"runners":true,"tanks":true},
        {"count":16,"hp":149,"speed":39.17,"gold":11,"spacingMs":810,"runners":true,"tanks":true},
        {"count":17,"hp":166,"speed":41.25,"gold":12,"spacingMs":790,"runners":true,"tanks":true},
    ] },
    { id:78, name:"Wolf Siege", map:13, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":41,"speed":25.59,"gold":6,"spacingMs":925,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":27.68,"gold":7,"spacingMs":905,"runners":false,"tanks":false},
        {"count":10,"hp":74,"speed":29.76,"gold":7,"spacingMs":885,"runners":true,"tanks":false},
        {"count":11,"hp":91,"speed":31.85,"gold":8,"spacingMs":865,"runners":true,"tanks":true},
        {"count":14,"hp":108,"speed":33.94,"gold":9,"spacingMs":845,"runners":true,"tanks":true},
        {"count":15,"hp":125,"speed":36.03,"gold":10,"spacingMs":825,"runners":true,"tanks":true},
        {"count":16,"hp":150,"speed":39.32,"gold":11,"spacingMs":805,"runners":true,"tanks":true},
        {"count":18,"hp":166,"speed":41.4,"gold":12,"spacingMs":785,"runners":true,"tanks":true},
    ] },
    { id:79, name:"Ash Storm", map:10, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":41,"speed":25.74,"gold":6,"spacingMs":920,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":27.83,"gold":7,"spacingMs":900,"runners":false,"tanks":false},
        {"count":10,"hp":75,"speed":29.91,"gold":7,"spacingMs":880,"runners":true,"tanks":false},
        {"count":11,"hp":92,"speed":32,"gold":8,"spacingMs":860,"runners":true,"tanks":true},
        {"count":14,"hp":108,"speed":34.09,"gold":9,"spacingMs":840,"runners":true,"tanks":true},
        {"count":15,"hp":125,"speed":36.18,"gold":10,"spacingMs":820,"runners":true,"tanks":true},
        {"count":16,"hp":150,"speed":39.47,"gold":11,"spacingMs":800,"runners":true,"tanks":true},
        {"count":17,"hp":167,"speed":41.55,"gold":12,"spacingMs":780,"runners":true,"tanks":true},
    ] },
    { id:80, name:"Break Point", map:15, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":39,"speed":25.29,"gold":6,"spacingMs":915,"runners":false,"tanks":false},
        {"count":9,"hp":56,"speed":27.38,"gold":7,"spacingMs":895,"runners":false,"tanks":false},
        {"count":10,"hp":73,"speed":29.46,"gold":7,"spacingMs":875,"runners":true,"tanks":false},
        {"count":11,"hp":90,"speed":31.55,"gold":8,"spacingMs":855,"runners":true,"tanks":true},
        {"count":14,"hp":106,"speed":33.64,"gold":9,"spacingMs":835,"runners":true,"tanks":true},
        {"count":16,"hp":129,"speed":35.73,"gold":10,"spacingMs":815,"runners":true,"tanks":true},
        {"count":17,"hp":154,"speed":39.02,"gold":11,"spacingMs":795,"runners":true,"tanks":true},
        {"count":18,"hp":171,"speed":41.1,"gold":12,"spacingMs":775,"runners":true,"tanks":true},
    ] },
    { id:81, name:"Overrun", map:12, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":44,"speed":26.31,"gold":6,"spacingMs":820,"runners":false,"tanks":false},
        {"count":10,"hp":63,"speed":28.47,"gold":7,"spacingMs":800,"runners":false,"tanks":false},
        {"count":11,"hp":81,"speed":30.63,"gold":7,"spacingMs":780,"runners":true,"tanks":false},
        {"count":12,"hp":100,"speed":32.79,"gold":8,"spacingMs":760,"runners":true,"tanks":true},
        {"count":15,"hp":118,"speed":34.95,"gold":9,"spacingMs":740,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":37.11,"gold":10,"spacingMs":720,"runners":true,"tanks":true},
        {"count":17,"hp":164,"speed":40.47,"gold":11,"spacingMs":700,"runners":true,"tanks":true},
        {"count":19,"hp":182,"speed":42.63,"gold":11,"spacingMs":680,"runners":true,"tanks":true},
    ] },
    { id:82, name:"Red Alert", map:4, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":44,"speed":26.46,"gold":6,"spacingMs":815,"runners":false,"tanks":false},
        {"count":10,"hp":63,"speed":28.62,"gold":7,"spacingMs":795,"runners":false,"tanks":false},
        {"count":11,"hp":82,"speed":30.78,"gold":7,"spacingMs":775,"runners":true,"tanks":false},
        {"count":12,"hp":100,"speed":32.94,"gold":8,"spacingMs":755,"runners":true,"tanks":true},
        {"count":15,"hp":119,"speed":35.1,"gold":9,"spacingMs":735,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":37.26,"gold":10,"spacingMs":715,"runners":true,"tanks":true},
        {"count":17,"hp":164,"speed":40.62,"gold":11,"spacingMs":695,"runners":true,"tanks":true},
        {"count":18,"hp":183,"speed":42.78,"gold":11,"spacingMs":675,"runners":true,"tanks":true},
    ] },
    { id:83, name:"Ice Wall", map:8, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":45,"speed":26.61,"gold":6,"spacingMs":810,"runners":false,"tanks":false},
        {"count":10,"hp":64,"speed":28.77,"gold":7,"spacingMs":790,"runners":false,"tanks":false},
        {"count":11,"hp":82,"speed":30.93,"gold":7,"spacingMs":770,"runners":true,"tanks":false},
        {"count":12,"hp":101,"speed":33.09,"gold":8,"spacingMs":750,"runners":true,"tanks":true},
        {"count":15,"hp":119,"speed":35.25,"gold":9,"spacingMs":730,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":37.41,"gold":10,"spacingMs":710,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":40.77,"gold":11,"spacingMs":690,"runners":true,"tanks":true},
        {"count":18,"hp":183,"speed":42.93,"gold":11,"spacingMs":670,"runners":true,"tanks":true},
    ] },
    { id:84, name:"Thunder Run", map:5, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":45,"speed":26.16,"gold":6,"spacingMs":840,"runners":false,"tanks":false},
        {"count":10,"hp":64,"speed":28.32,"gold":7,"spacingMs":820,"runners":false,"tanks":false},
        {"count":11,"hp":83,"speed":30.48,"gold":7,"spacingMs":800,"runners":true,"tanks":false},
        {"count":12,"hp":101,"speed":32.64,"gold":8,"spacingMs":780,"runners":true,"tanks":true},
        {"count":15,"hp":120,"speed":34.8,"gold":9,"spacingMs":760,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":36.96,"gold":10,"spacingMs":740,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":40.32,"gold":11,"spacingMs":720,"runners":true,"tanks":true},
        {"count":19,"hp":184,"speed":42.48,"gold":11,"spacingMs":700,"runners":true,"tanks":true},
    ] },
    { id:85, name:"Death Row", map:9, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":43,"speed":26.31,"gold":6,"spacingMs":835,"runners":false,"tanks":false},
        {"count":10,"hp":62,"speed":28.47,"gold":7,"spacingMs":815,"runners":false,"tanks":false},
        {"count":11,"hp":81,"speed":30.63,"gold":7,"spacingMs":795,"runners":true,"tanks":false},
        {"count":12,"hp":99,"speed":32.79,"gold":8,"spacingMs":775,"runners":true,"tanks":true},
        {"count":15,"hp":118,"speed":34.95,"gold":9,"spacingMs":755,"runners":true,"tanks":true},
        {"count":16,"hp":136,"speed":37.11,"gold":10,"spacingMs":735,"runners":true,"tanks":true},
        {"count":17,"hp":163,"speed":40.47,"gold":11,"spacingMs":715,"runners":true,"tanks":true},
        {"count":18,"hp":182,"speed":42.63,"gold":11,"spacingMs":695,"runners":true,"tanks":true},
    ] },
    { id:86, name:"Final Bend", map:0, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":44,"speed":26.46,"gold":6,"spacingMs":830,"runners":false,"tanks":false},
        {"count":10,"hp":63,"speed":28.62,"gold":7,"spacingMs":810,"runners":false,"tanks":false},
        {"count":11,"hp":81,"speed":30.78,"gold":7,"spacingMs":790,"runners":true,"tanks":false},
        {"count":12,"hp":100,"speed":32.94,"gold":8,"spacingMs":770,"runners":true,"tanks":true},
        {"count":15,"hp":118,"speed":35.1,"gold":9,"spacingMs":750,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":37.26,"gold":10,"spacingMs":730,"runners":true,"tanks":true},
        {"count":17,"hp":164,"speed":40.62,"gold":11,"spacingMs":710,"runners":true,"tanks":true},
        {"count":18,"hp":182,"speed":42.78,"gold":11,"spacingMs":690,"runners":true,"tanks":true},
    ] },
    { id:87, name:"Crimson Mile", map:11, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":44,"speed":26.61,"gold":6,"spacingMs":825,"runners":false,"tanks":false},
        {"count":10,"hp":63,"speed":28.77,"gold":7,"spacingMs":805,"runners":false,"tanks":false},
        {"count":11,"hp":82,"speed":30.93,"gold":7,"spacingMs":785,"runners":true,"tanks":false},
        {"count":12,"hp":100,"speed":33.09,"gold":8,"spacingMs":765,"runners":true,"tanks":true},
        {"count":15,"hp":119,"speed":35.25,"gold":9,"spacingMs":745,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":37.41,"gold":10,"spacingMs":725,"runners":true,"tanks":true},
        {"count":17,"hp":164,"speed":40.77,"gold":11,"spacingMs":705,"runners":true,"tanks":true},
        {"count":19,"hp":183,"speed":42.93,"gold":11,"spacingMs":685,"runners":true,"tanks":true},
    ] },
    { id:88, name:"Iron Fist", map:14, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":45,"speed":26.16,"gold":6,"spacingMs":820,"runners":false,"tanks":false},
        {"count":10,"hp":64,"speed":28.32,"gold":7,"spacingMs":800,"runners":false,"tanks":false},
        {"count":11,"hp":82,"speed":30.48,"gold":7,"spacingMs":780,"runners":true,"tanks":false},
        {"count":12,"hp":101,"speed":32.64,"gold":8,"spacingMs":760,"runners":true,"tanks":true},
        {"count":15,"hp":119,"speed":34.8,"gold":9,"spacingMs":740,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":36.96,"gold":10,"spacingMs":720,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":40.32,"gold":11,"spacingMs":700,"runners":true,"tanks":true},
        {"count":18,"hp":183,"speed":42.48,"gold":11,"spacingMs":680,"runners":true,"tanks":true},
    ] },
    { id:89, name:"Dark Tide", map:6, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":45,"speed":26.31,"gold":6,"spacingMs":815,"runners":false,"tanks":false},
        {"count":10,"hp":64,"speed":28.47,"gold":7,"spacingMs":795,"runners":false,"tanks":false},
        {"count":11,"hp":83,"speed":30.63,"gold":7,"spacingMs":775,"runners":true,"tanks":false},
        {"count":12,"hp":101,"speed":32.79,"gold":8,"spacingMs":755,"runners":true,"tanks":true},
        {"count":15,"hp":120,"speed":34.95,"gold":9,"spacingMs":735,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":37.11,"gold":10,"spacingMs":715,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":40.47,"gold":11,"spacingMs":695,"runners":true,"tanks":true},
        {"count":18,"hp":184,"speed":42.63,"gold":11,"spacingMs":675,"runners":true,"tanks":true},
    ] },
    { id:90, name:"Hell Gate", map:13, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":43,"speed":26.46,"gold":6,"spacingMs":810,"runners":false,"tanks":false},
        {"count":10,"hp":62,"speed":28.62,"gold":7,"spacingMs":790,"runners":false,"tanks":false},
        {"count":11,"hp":81,"speed":30.78,"gold":7,"spacingMs":770,"runners":true,"tanks":false},
        {"count":12,"hp":99,"speed":32.94,"gold":8,"spacingMs":750,"runners":true,"tanks":true},
        {"count":15,"hp":118,"speed":35.1,"gold":9,"spacingMs":730,"runners":true,"tanks":true},
        {"count":17,"hp":142,"speed":37.26,"gold":10,"spacingMs":710,"runners":true,"tanks":true},
        {"count":18,"hp":169,"speed":40.62,"gold":11,"spacingMs":690,"runners":true,"tanks":true},
        {"count":20,"hp":188,"speed":42.78,"gold":11,"spacingMs":670,"runners":true,"tanks":true},
    ] },
    { id:91, name:"Master I", map:15, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":49,"speed":27.7,"gold":6,"spacingMs":790,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":29.95,"gold":7,"spacingMs":770,"runners":false,"tanks":false},
        {"count":11,"hp":90,"speed":32.2,"gold":7,"spacingMs":750,"runners":true,"tanks":false},
        {"count":12,"hp":111,"speed":34.45,"gold":8,"spacingMs":730,"runners":true,"tanks":true},
        {"count":15,"hp":131,"speed":36.7,"gold":9,"spacingMs":710,"runners":true,"tanks":true},
        {"count":16,"hp":152,"speed":38.95,"gold":9,"spacingMs":690,"runners":true,"tanks":true},
        {"count":17,"hp":181,"speed":42.4,"gold":10,"spacingMs":670,"runners":true,"tanks":true},
        {"count":18,"hp":201,"speed":44.65,"gold":11,"spacingMs":650,"runners":true,"tanks":true},
    ] },
    { id:92, name:"Master II", map:7, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":49,"speed":27.25,"gold":6,"spacingMs":785,"runners":false,"tanks":false},
        {"count":10,"hp":70,"speed":29.5,"gold":7,"spacingMs":765,"runners":false,"tanks":false},
        {"count":11,"hp":90,"speed":31.75,"gold":7,"spacingMs":745,"runners":true,"tanks":false},
        {"count":12,"hp":111,"speed":34,"gold":8,"spacingMs":725,"runners":true,"tanks":true},
        {"count":15,"hp":132,"speed":36.25,"gold":9,"spacingMs":705,"runners":true,"tanks":true},
        {"count":16,"hp":152,"speed":38.5,"gold":9,"spacingMs":685,"runners":true,"tanks":true},
        {"count":17,"hp":181,"speed":41.95,"gold":10,"spacingMs":665,"runners":true,"tanks":true},
        {"count":18,"hp":202,"speed":44.2,"gold":11,"spacingMs":645,"runners":true,"tanks":true},
    ] },
    { id:93, name:"Master III", map:10, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":50,"speed":27.4,"gold":6,"spacingMs":780,"runners":false,"tanks":false},
        {"count":10,"hp":70,"speed":29.65,"gold":7,"spacingMs":760,"runners":false,"tanks":false},
        {"count":11,"hp":91,"speed":31.9,"gold":7,"spacingMs":740,"runners":true,"tanks":false},
        {"count":12,"hp":112,"speed":34.15,"gold":8,"spacingMs":720,"runners":true,"tanks":true},
        {"count":15,"hp":132,"speed":36.4,"gold":9,"spacingMs":700,"runners":true,"tanks":true},
        {"count":16,"hp":153,"speed":38.65,"gold":9,"spacingMs":680,"runners":true,"tanks":true},
        {"count":17,"hp":182,"speed":42.1,"gold":10,"spacingMs":660,"runners":true,"tanks":true},
        {"count":19,"hp":202,"speed":44.35,"gold":11,"spacingMs":640,"runners":true,"tanks":true},
    ] },
    { id:94, name:"Master IV", map:12, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":50,"speed":27.55,"gold":6,"spacingMs":775,"runners":false,"tanks":false},
        {"count":10,"hp":71,"speed":29.8,"gold":7,"spacingMs":755,"runners":false,"tanks":false},
        {"count":11,"hp":91,"speed":32.05,"gold":7,"spacingMs":735,"runners":true,"tanks":false},
        {"count":12,"hp":112,"speed":34.3,"gold":8,"spacingMs":715,"runners":true,"tanks":true},
        {"count":15,"hp":133,"speed":36.55,"gold":9,"spacingMs":695,"runners":true,"tanks":true},
        {"count":16,"hp":153,"speed":38.8,"gold":9,"spacingMs":675,"runners":true,"tanks":true},
        {"count":17,"hp":182,"speed":42.25,"gold":10,"spacingMs":655,"runners":true,"tanks":true},
        {"count":18,"hp":203,"speed":44.5,"gold":11,"spacingMs":635,"runners":true,"tanks":true},
    ] },
    { id:95, name:"Master V", map:3, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":48,"speed":27.7,"gold":6,"spacingMs":770,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":29.95,"gold":7,"spacingMs":750,"runners":false,"tanks":false},
        {"count":11,"hp":89,"speed":32.2,"gold":7,"spacingMs":730,"runners":true,"tanks":false},
        {"count":12,"hp":110,"speed":34.45,"gold":8,"spacingMs":710,"runners":true,"tanks":true},
        {"count":15,"hp":131,"speed":36.7,"gold":9,"spacingMs":690,"runners":true,"tanks":true},
        {"count":16,"hp":151,"speed":38.95,"gold":9,"spacingMs":670,"runners":true,"tanks":true},
        {"count":17,"hp":180,"speed":42.4,"gold":10,"spacingMs":650,"runners":true,"tanks":true},
        {"count":18,"hp":201,"speed":44.65,"gold":11,"spacingMs":630,"runners":true,"tanks":true},
    ] },
    { id:96, name:"Master VI", map:8, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":49,"speed":27.25,"gold":6,"spacingMs":765,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":29.5,"gold":7,"spacingMs":745,"runners":false,"tanks":false},
        {"count":11,"hp":90,"speed":31.75,"gold":7,"spacingMs":725,"runners":true,"tanks":false},
        {"count":12,"hp":111,"speed":34,"gold":8,"spacingMs":705,"runners":true,"tanks":true},
        {"count":15,"hp":131,"speed":36.25,"gold":9,"spacingMs":685,"runners":true,"tanks":true},
        {"count":16,"hp":152,"speed":38.5,"gold":9,"spacingMs":665,"runners":true,"tanks":true},
        {"count":17,"hp":181,"speed":41.95,"gold":10,"spacingMs":645,"runners":true,"tanks":true},
        {"count":19,"hp":201,"speed":44.2,"gold":11,"spacingMs":625,"runners":true,"tanks":true},
    ] },
    { id:97, name:"Master VII", map:14, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":49,"speed":27.4,"gold":6,"spacingMs":760,"runners":false,"tanks":false},
        {"count":10,"hp":70,"speed":29.65,"gold":7,"spacingMs":740,"runners":false,"tanks":false},
        {"count":11,"hp":90,"speed":31.9,"gold":7,"spacingMs":720,"runners":true,"tanks":false},
        {"count":12,"hp":111,"speed":34.15,"gold":8,"spacingMs":700,"runners":true,"tanks":true},
        {"count":15,"hp":132,"speed":36.4,"gold":9,"spacingMs":680,"runners":true,"tanks":true},
        {"count":16,"hp":152,"speed":38.65,"gold":9,"spacingMs":660,"runners":true,"tanks":true},
        {"count":17,"hp":181,"speed":42.1,"gold":10,"spacingMs":640,"runners":true,"tanks":true},
        {"count":18,"hp":202,"speed":44.35,"gold":11,"spacingMs":620,"runners":true,"tanks":true},
    ] },
    { id:98, name:"Master VIII", map:11, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":50,"speed":27.55,"gold":6,"spacingMs":790,"runners":false,"tanks":false},
        {"count":10,"hp":70,"speed":29.8,"gold":7,"spacingMs":770,"runners":false,"tanks":false},
        {"count":11,"hp":91,"speed":32.05,"gold":7,"spacingMs":750,"runners":true,"tanks":false},
        {"count":12,"hp":112,"speed":34.3,"gold":8,"spacingMs":730,"runners":true,"tanks":true},
        {"count":15,"hp":132,"speed":36.55,"gold":9,"spacingMs":710,"runners":true,"tanks":true},
        {"count":16,"hp":153,"speed":38.8,"gold":9,"spacingMs":690,"runners":true,"tanks":true},
        {"count":17,"hp":182,"speed":42.25,"gold":10,"spacingMs":670,"runners":true,"tanks":true},
        {"count":18,"hp":202,"speed":44.5,"gold":11,"spacingMs":650,"runners":true,"tanks":true},
    ] },
    { id:99, name:"Master IX", map:13, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":50,"speed":27.7,"gold":6,"spacingMs":785,"runners":false,"tanks":false},
        {"count":10,"hp":71,"speed":29.95,"gold":7,"spacingMs":765,"runners":false,"tanks":false},
        {"count":11,"hp":91,"speed":32.2,"gold":7,"spacingMs":745,"runners":true,"tanks":false},
        {"count":12,"hp":112,"speed":34.45,"gold":8,"spacingMs":725,"runners":true,"tanks":true},
        {"count":15,"hp":133,"speed":36.7,"gold":9,"spacingMs":705,"runners":true,"tanks":true},
        {"count":16,"hp":153,"speed":38.95,"gold":9,"spacingMs":685,"runners":true,"tanks":true},
        {"count":17,"hp":182,"speed":42.4,"gold":10,"spacingMs":665,"runners":true,"tanks":true},
        {"count":19,"hp":203,"speed":44.65,"gold":11,"spacingMs":645,"runners":true,"tanks":true},
    ] },
    { id:100, name:"Grand Master", map:15, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":48,"speed":27.25,"gold":6,"spacingMs":780,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":29.5,"gold":7,"spacingMs":760,"runners":false,"tanks":false},
        {"count":11,"hp":89,"speed":31.75,"gold":7,"spacingMs":740,"runners":true,"tanks":false},
        {"count":12,"hp":110,"speed":34,"gold":8,"spacingMs":720,"runners":true,"tanks":true},
        {"count":15,"hp":131,"speed":36.25,"gold":9,"spacingMs":700,"runners":true,"tanks":true},
        {"count":17,"hp":157,"speed":38.5,"gold":9,"spacingMs":680,"runners":true,"tanks":true},
        {"count":18,"hp":186,"speed":41.95,"gold":10,"spacingMs":660,"runners":true,"tanks":true},
        {"count":22,"hp":248,"speed":46.2,"gold":11,"spacingMs":640,"runners":true,"tanks":true},
    ] },
];

function cloneLevelDef(def) {
    return {
        id: def.id,
        name: def.name,
        map: getMapByIndex(def.map),
        startGold: def.startGold,
        lives: def.lives,
        wavePlan: def.wavePlan.map((w) => ({ ...w })),
    };
}

function generateEndlessLevel(levelNum) {
    const rand = mulberry32((levelNum * 2654435761) >>> 0);
    const m = generateMap(rand);
    const n = levelNum - 100;
    const sg = clamp(55 - Math.floor(n / 8), 35, 55);
    const lv = clamp(10 - Math.floor(n / 20), 6, 10);
    const hpMul = 1.72 + n * 0.03;
    const spMul = 1.25 + n * 0.008;
    const cntAdd = 3 + Math.floor(n / 5);
    const spcBase = Math.max(620, 850 - n * 6);
    const wavePlan = [];
    for (let w = 1; w <= 8; w++) {
        const base = baseWaveDef(w);
        wavePlan.push({
            count: Math.max(4, base.count + cntAdd + (w >= 6 ? Math.floor(n / 10) : 0)),
            hp: Math.max(10, Math.round(base.hp * hpMul + w * n * 0.4)),
            speed: +(Math.max(12, base.speed * spMul + (w >= 7 ? n * 0.05 : 0)).toFixed(2)),
            gold: Math.max(3, Math.round(base.gold * (0.85 - Math.min(0.2, n * 0.002)))),
            spacingMs: Math.max(480, Math.round(spcBase - w * 18 - (n % 5) * 10)),
            runners: true,
            tanks: w >= 3,
        });
    }
    if (n % 10 === 0) { wavePlan[7].hp = Math.round(wavePlan[7].hp * 1.15); wavePlan[7].count += 2; }
    return { id: levelNum, name: 'Endless ' + levelNum, map: { name: m.name, waypoints: m.waypoints.map((p) => p.slice()) }, startGold: sg, lives: lv, wavePlan, endless: true };
}

function getLevelDef(levelNum) {
    const n = Math.max(1, Math.floor(Number(levelNum) || 1));
    if (n <= TOTAL_LEVELS) return cloneLevelDef(LEVELS[n - 1]);
    return generateEndlessLevel(n);
}

/* ---------- state & simulasi deterministik ---------- */
function newMatch(levelNum) {
    const levelDef = getLevelDef(levelNum || 1);
    const m = levelDef.map;
    const firstSeat = Math.random() < 0.5 ? 0 : 1;   // coin flip: siapa jalan duluan
    const sg = levelDef.startGold != null ? levelDef.startGold : START_GOLD;
    const lv = levelDef.lives != null ? levelDef.lives : LIVES;
    return {
        matchId: rid(), mapId: rid(), mapName: m.name, waypoints: m.waypoints.map((p) => p.slice()), pathCells: pathCellsOf(m.waypoints),
        levelNum: levelDef.id, levelName: levelDef.name, levelDef, endless: !!levelDef.endless,
        phase: "build", wave: 0, waveCount: 0, spacingMs: 1150, spawned: 0, spawnT: 0,
        gold: [sg, sg], earned: [0, 0], lives: lv, maxLives: lv, startGold: sg,
        hostSeat: Math.random() < 0.5 ? 0 : 1,          // random kursi P1/P2 (multiplayer)
        firstSeat, turn: firstSeat, ready: [false, false],
        towers: [], enemies: [], shots: [], nextTowerId: 1,
        cheats: { free: false, rapid: false, power: false, slow: false }, cheatsUsed: false,
        over: false, won: false, winner: -1,
    };
}
const costOf = (st, k) => (st.cheats.free ? 0 : TOWERS[k].cost);
function inBounds(c, r) { return c >= 0 && c < COLS && r >= 0 && r < ROWS; }
function canBuild(st, c, r) {
    if (!inBounds(c, r) || geomFor(st).set.has(c + "," + r)) return false;
    return !st.towers.some((t) => t.c === c && t.r === r);
}

function stepSim(st, dtMs) {
    const g = geomFor(st);
    const n = {
        ...st,
        gold: st.gold.slice(), earned: st.earned.slice(), ready: st.ready.slice(),
        cheats: { ...st.cheats },
        enemies: st.enemies.map((e) => ({ ...e })),
        towers: st.towers.map((t) => ({ ...t })),
        shots: [],
    };
    const dt = dtMs / 1000;
    if (n.spawned < n.waveCount) {
        n.spawnT -= dtMs;
        while (n.spawnT <= 0 && n.spawned < n.waveCount) {
            const s = enemySpec(n.levelDef, n.wave, n.spawned);
            n.enemies.push({ id: n.wave * 1000 + n.spawned, d: 0, hp: s.hp, maxHp: s.hp, speed: s.speed, gold: s.gold, kind: s.kind, slowT: 0, hitBy: 0 });
            n.spawned++; n.spawnT += n.spacingMs;
        }
    }
    const slowChe = n.cheats.slow ? 0.6 : 1;
    n.enemies.forEach((e) => {
        e.slowT = Math.max(0, e.slowT - dtMs);
        e.d += e.speed * (e.slowT > 0 ? TOWERS.frost.slow : 1) * slowChe * dt;
    });
    const leaked = n.enemies.filter((e) => e.d >= g.total);
    if (leaked.length) { n.lives -= leaked.length; n.enemies = n.enemies.filter((e) => e.d < g.total); }
    const dmgMul = n.cheats.power ? 2 : 1;
    n.towers.forEach((t) => {
        t.cd = (t.cd || 0) - dtMs;
        if (t.cd > 0) return;
        const spec = TOWERS[t.type];
        const cx = t.c * CELL + CELL / 2, cy = t.r * CELL + CELL / 2;
        let target = null;
        n.enemies.forEach((e) => {
            const p = posAt(g, e.d);
            if (Math.hypot(p.x - cx, p.y - cy) <= spec.range && (!target || e.d > target.d)) target = e;
        });
        if (!target) return;
        t.cd = spec.rate * (n.cheats.rapid ? 0.45 : 1);
        const tp = posAt(g, target.d);
        n.shots.push({ x1: cx, y1: cy, x2: tp.x, y2: tp.y, color: spec.color });
        const dmg = Math.round(spec.dmg * dmgMul);
        if (spec.splash) {
            n.enemies.forEach((e) => {
                const p = posAt(g, e.d);
                if (Math.hypot(p.x - tp.x, p.y - tp.y) <= spec.splash) { e.hp -= e === target ? dmg : Math.round(dmg * 0.6); e.hitBy = t.owner; }
            });
        } else {
            target.hp -= dmg; target.hitBy = t.owner;
            if (spec.slowMs) target.slowT = spec.slowMs;
        }
    });
    const dead = n.enemies.filter((e) => e.hp <= 0);
    if (dead.length) {
        dead.forEach((e) => { const o = e.hitBy === 1 ? 1 : 0; n.gold[o] += e.gold; n.earned[o] += e.gold; });
        n.enemies = n.enemies.filter((e) => e.hp > 0);
    }
    if (n.lives <= 0) { n.lives = 0; n.over = true; n.won = false; }
    return n;
}

/* ============================ mount ============================ */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;

    /* view-local (tidak diserialisasi ke room) */
    let tool = "arrow", cursor = { c: 2, r: 0 }, cursorOn = false;
    let speed = 1, paused = false, rafId = 0, lastT = 0, pubAcc = 0;
    let botTimer = 0, lastMapId = "", overPublished = false, bestWritten = false;
    let cheatsOpen = false, helpOpen = false;
    const towerEls = new Map(), enemyEls = new Map();
    const timers = new Set(), deferred = [], unsubs = [];

    /* first-run internal help (global modal is disabled for this game id) */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("towerGuardHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("towerGuardHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* Pause-aware timers: nothing fires while paused, deadlines are kept
       so resuming shifts the anchors instead of jumping the simulation. */
    const nowMs = () => performance.now();
    function later(ms, fn) {
        const wait = Math.max(0, ms), due = nowMs() + wait;
        const id = setTimeout(() => {
            timers.delete(id);
            if (paused) { deferred.push({ due, fn }); return; }
            fn();
        }, wait);
        timers.add(id);
        return id;
    }
    function flushDeferred() {
        const t = nowMs();
        deferred.splice(0).forEach(({ due, fn }) => later(due - t, fn));
    }
    function cancelTimers() {
        timers.forEach((id) => clearTimeout(id)); timers.clear();
        deferred.length = 0; botTimer = 0;
    }

    const mySeat = () => (online && state ? (room.isHost ? state.hostSeat : 1 - state.hostSeat) : 0);
    const seatName = (s) => {
        if (!online) return s === 0 ? (playerName || "You") : "Bot";
        return s === mySeat() ? (playerName || "You") : "Rival";
    };

    const ui = createGameShell(root, {
      prefix: "tg-app",
      boardClass: "tg-board",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["best"],
        values: { turn: "Ready", gold: "70", score: "0 \u00b7 0" },
      },
      info: [
        { raw: '<span class="gui-chip">LEVEL <b data-hud="level">1/100</b></span>' },
        { raw: '<span class="gui-chip">LIVES <b data-hud="lives">12</b></span>' },
        { raw: '<span class="gui-chip">WAVE <b data-hud="wave">0/8</b></span>' },
        { raw: '<span class="gui-chip low">MAP <b data-hud="map">Random</b></span>' },
        { raw: '<span class="gui-chip"><i class="tg-dot"></i><b data-hud="status">Ready</b></span>' },
      ],
      controls: [
        { label: "Arrow", attrs: ' data-act="pick" data-t="arrow" title="Arrow \u2014 30g (1)"' },
        { label: "Frost", attrs: ' data-act="pick" data-t="frost" title="Frost \u2014 40g (2)"' },
        { label: "Cannon", attrs: ' data-act="pick" data-t="cannon" title="Cannon \u2014 55g (3)"' },
        { label: "Sell", attrs: ' data-act="sell" title="Sell tool (X)"' },
        { label: "Ready", attrs: ' data-act="ready" title="Ready (E / Enter)"', variant: "primary" },
        { label: "Shuffle", attrs: ' data-act="shuffle" title="Shuffle map"' },
        { label: "1x", attrs: ' data-act="speed" title="Speed (F)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", {
            viewBox: `0 0 ${VBW} ${VBH}`, "data-el": "svg", "aria-hidden": "true",
          }, board);
          for (const name of ["grid", "towers", "enemies", "shots", "ghost"]) mk("g", { "data-el": name }, svg);
          mk("div", { class: "tg-toast", "data-el": "toast", text: "Place towers, then press Ready" }, board);
          return { svg };
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Rules", paragraphs: [
              "Enemy units walk from <b>START</b> to <b>EXIT</b>. Every leak costs one shared <b>Life</b>; lose all lives and you lose. Survive 8 waves to clear the level.",
            ], items: [
              "Build phase: take turns placing <b>one tower per turn</b>, or press <b>Ready</b>. The wave starts once both players are ready.",
              "Who goes first is decided by a coin flip; the first builder alternates each wave.",
              "Kill gold goes to the tower owner; wave bonuses go to both players. During a wave both players may build freely.",
              "Duel winner is the highest kill <b>Score</b>. Sell one of your towers for a 60% refund (Sell tool / right-click).",
              "Campaign: 100 handcrafted levels, then endless from level 101+ (seeded generator). Progress saves locally.",
            ] },
            { title: "Towers", paragraphs: [
              "<b>Arrow</b> \u2014 30g. Cheap, fast, single target.",
              "<b>Frost</b> \u2014 40g. Slows enemies to 55% for 1.3 seconds.",
              "<b>Cannon</b> \u2014 55g. Splash damage, strong against groups.",
            ] },
            { title: "Desktop", items: [
              '<span class="gui-kbd">1</span> <span class="gui-kbd">2</span> <span class="gui-kbd">3</span> select tower \u00b7 <span class="gui-kbd">X</span> sell \u00b7 <span class="gui-kbd">WASD</span> / arrows move cursor',
              '<span class="gui-kbd">Space</span> build \u00b7 <span class="gui-kbd">Enter</span> / <span class="gui-kbd">E</span> Ready \u00b7 <span class="gui-kbd">F</span> speed 1x/2x',
              '<span class="gui-kbd">H</span> help \u00b7 <span class="gui-kbd">C</span> cheats \u00b7 <span class="gui-kbd">P</span> pause \u00b7 <span class="gui-kbd">R</span> new match \u00b7 <span class="gui-kbd">Esc</span> close panel',
              "Mouse: hover for range preview, click to build, right-click your own tower to sell.",
            ] },
            { title: "Mobile", paragraphs: [
              "Tap a free cell to build. Use the D-pad below the board to move the cursor and the BUILD button to place a tower.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          note: "Cheats mark the result screen",
          toggles: [
            { key: "cheat", value: "free", label: "Free build: OFF" },
            { key: "cheat", value: "rapid", label: "Rapid fire: OFF" },
            { key: "cheat", value: "power", label: "Double damage: OFF" },
            { key: "cheat", value: "slow", label: "Slow enemies: OFF" },
          ],
          cardActions: [
            { key: "cheat", value: "gold", label: "+150 gold (you)" },
            { key: "cheat", value: "lives", label: "Refill lives" },
            { key: "cheat", value: "clear", label: "Skip / clear wave" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-ov="title">Result</span>',
          body: '<p data-ov="reason"></p><p data-ov="duel"></p><p data-ov="best"></p><p data-ov="campaign"></p><div style="margin-top:10px"><button type="button" class="gui-btn gui-btn-primary" data-act="next" data-ov="nextbtn">Next level</button></div>',
          note: "Campaign 100 level + endless 101+",
          primary: "Retry level", primaryAction: "restart",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const arrow = (dir, d) => {
            const btn = mk("button", { class: "gui-key", type: "button", "data-pad": dir, "aria-label": dir }, padEl);
            const svg = mk("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, btn);
            mk("path", { d }, svg);
          };
          arrow("up", "M12 19V5M6 11l6-6 6 6");
          arrow("left", "M19 12H5M11 6l-6 6 6 6");
          mk("button", { class: "gui-key", type: "button", "data-pad": "build", "aria-label": "Build tower", text: "BUILD" }, padEl);
          arrow("right", "M5 12h14M13 6l6 6-6 6");
          arrow("down", "M12 5v14M6 13l6 6 6-6");
        },
      },
    });
    if ("ontouchstart" in window) ui.app.classList.add("tg-touch");

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const svg = $('[data-el="svg"]'), gridLayer = $('[data-el="grid"]'), towersLayer = $('[data-el="towers"]');
    const enemiesLayer = $('[data-el="enemies"]'), shotsLayer = $('[data-el="shots"]'), ghostLayer = $('[data-el="ghost"]');
    const toastEl = $('[data-el="toast"]');
    const hud = {
        gold: $('[data-hud="gold"]'), lives: $('[data-hud="lives"]'), wave: $('[data-hud="wave"]'),
        map: $('[data-hud="map"]'), turn: $('[data-hud="turn"]'), score: $('[data-hud="score"]'), status: $('[data-hud="status"]'),
        level: $('[data-hud="level"]'),
    };
    const ov = {
        help: $('[data-ov="help"]'), cheats: $('[data-ov="cheats"]'),
        pause: $('[data-ov="pause"]'), over: $('[data-ov="over"]'),
    };
    const out = { title: $('[data-ov="title"]'), reason: $('[data-ov="reason"]'), duel: $('[data-ov="duel"]'), best: $('[data-ov="best"]'), campaign: $('[data-ov="campaign"]'), nextbtn: $('[data-ov="nextbtn"]') };
    const readyBtn = $('[data-act="ready"]'), pauseBtn = $('[data-pause]'), speedBtn = $('[data-act="speed"]'), shuffleBtn = $('[data-act="shuffle"]');
    const pickBtns = {}; TOWER_KEYS.forEach((k) => (pickBtns[k] = $(`[data-t="${k}"]`)));
    const sellBtn = $('[data-act="sell"]');
    const cheatBtns = {}; root.querySelectorAll("[data-cheat]").forEach((b) => (cheatBtns[b.dataset.cheat] = b));

    function toast(t) { toastEl.textContent = t; }
    function setLabel(btn, text) {
        if (!btn) return;
        const label = btn.querySelector(".gui-btn-label");
        if (label) label.textContent = text;
    }
    /* cheat toggles keep their <em> state badge; only the text node changes */
    function setToggleLabel(node, text) {
        if (!node) return;
        const first = node.firstChild;
        if (first && first.nodeType === 3) first.nodeValue = text;
        else node.textContent = text;
    }
    function syncOverlays() {
        const hasState = Boolean(state);
        ov.help.hidden = !helpOpen;
        ov.cheats.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen || !hasState || state.over;
        ov.over.hidden = !hasState || !state.over || cheatsOpen || helpOpen;
    }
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
        if (online || (state && state.over)) return;
        const next = Boolean(on);
        if (paused === next) return;
        paused = next;
        if (!paused) { lastT = nowMs(); flushDeferred(); scheduleBot(); }
        render();
    }

    /* ---------------- rendering ---------------- */
    function towerSvg(type, owner) {
        const c = TOWERS[type].color, ring = SEAT_COLORS[owner];
        let icon;
        if (type === "arrow") icon = `<path d="M-5 2 L0 -7 L5 2 M0 -7 V7" stroke="${c}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
        else if (type === "frost") icon = `<path d="M0 -7 V7 M-6 -3.5 L6 3.5 M-6 3.5 L6 -3.5" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>`;
        else icon = `<rect x="-5" y="-5" width="10" height="10" rx="2.5" fill="${c}"/>`;
        return `<circle r="15" fill="#0f172a" stroke="${ring}" stroke-width="2"/>${icon}`;
    }
    function enemySvg(kind) {
        const c = kind === "runner" ? "#f59e0b" : kind === "tank" ? "#8b5cf6" : "#ef4444";
        const r = kind === "runner" ? 7 : kind === "tank" ? 12 : 9;
        return `<circle class="tg-body" r="${r}" fill="${c}" stroke="#0b1220" stroke-width="2"/><circle r="${r - 4}" fill="#0b1220" opacity=".3"/><rect class="tg-hpbar" x="-9" y="${-r - 8}" width="18" height="3.5" rx="1.75" fill="#34d399"/>`;
    }
    function renderGrid() {
        const g = geomFor(state);
        let s = `<rect width="${VBW}" height="${VBH}" fill="#0b1220"/>`;
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
            const onPath = g.set.has(c + "," + r);
            s += `<rect x="${c * CELL + 1.5}" y="${r * CELL + 1.5}" width="${CELL - 3}" height="${CELL - 3}" rx="5" fill="${onPath ? "#22304a" : "#101a30"}" stroke="#ffffff08"${onPath ? "" : ` class="tg-free" data-c="${c}" data-r="${r}"`}/>`;
        }
        s += `<polyline points="${g.wp.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#3b4a63" stroke-width="3" stroke-dasharray="5 7" opacity=".7"/>`;
        const a = g.wp[0], b = g.wp[g.wp.length - 1];
        s += `<path d="M${a[0] - 14} ${a[1] - 7} L${a[0] - 2} ${a[1]} L${a[0] - 14} ${a[1] + 7}Z" fill="#34d399"/><text x="${a[0] + 2}" y="${a[1] - 14}" font-size="10" font-weight="700" fill="#34d399">START</text>`;
        s += `<path d="M${b[0] + 16} ${b[1] - 7} L${b[0] + 4} ${b[1]} L${b[0] + 16} ${b[1] + 7}Z" fill="#f87171"/><text x="${b[0] - 2}" y="${b[1] - 14}" font-size="10" font-weight="700" fill="#f87171" text-anchor="end">EXIT</text>`;
        gridLayer.innerHTML = s;
    }
    function resetLayers() {
        towerEls.forEach((el) => el.remove()); towerEls.clear();
        enemyEls.forEach((el) => el.remove()); enemyEls.clear();
        shotsLayer.innerHTML = "";
    }
    function syncTowers() {
        state.towers.forEach((t) => {
            if (towerEls.has(t.id)) return;
            const el = document.createElementNS(NS, "g");
            el.innerHTML = towerSvg(t.type, t.owner);
            el.setAttribute("class", "tg-tower");
            el.setAttribute("data-tid", String(t.id));
            el.setAttribute("transform", `translate(${t.c * CELL + CELL / 2},${t.r * CELL + CELL / 2})`);
            towersLayer.appendChild(el); towerEls.set(t.id, el);
        });
        Array.from(towerEls.keys()).forEach((id) => {
            if (!state.towers.some((t) => t.id === id)) { towerEls.get(id).remove(); towerEls.delete(id); }
        });
    }
    function syncEnemies() {
        const g = geomFor(state);
        state.enemies.forEach((e) => {
            let el = enemyEls.get(e.id);
            if (!el) { el = document.createElementNS(NS, "g"); el.innerHTML = enemySvg(e.kind); enemiesLayer.appendChild(el); enemyEls.set(e.id, el); }
            const p = posAt(g, e.d);
            el.setAttribute("transform", `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`);
            const bar = el.querySelector(".tg-hpbar"), pct = Math.max(0, e.hp / e.maxHp);
            bar.setAttribute("width", String(18 * pct));
            bar.setAttribute("fill", pct > 0.5 ? "#34d399" : pct > 0.25 ? "#f59e0b" : "#ef4444");
            el.querySelector(".tg-body").setAttribute("stroke", e.slowT > 0 ? "#67e8f9" : "#0b1220");
        });
        Array.from(enemyEls.keys()).forEach((id) => {
            if (!state.enemies.some((e) => e.id === id)) { enemyEls.get(id).remove(); enemyEls.delete(id); }
        });
    }
    function syncShots() {
        state.shots.forEach((s) => {
            const ln = document.createElementNS(NS, "line");
            ln.setAttribute("x1", s.x1); ln.setAttribute("y1", s.y1); ln.setAttribute("x2", s.x2); ln.setAttribute("y2", s.y2);
            ln.setAttribute("stroke", s.color); ln.setAttribute("stroke-width", "3"); ln.setAttribute("stroke-linecap", "round");
            ln.setAttribute("class", "tg-shot");
            shotsLayer.appendChild(ln); later(280, () => ln.remove());
        });
    }
    function renderGhost() {
        if (!state || !cursorOn || state.over) { ghostLayer.innerHTML = ""; return; }
        const { c, r } = cursor;
        if (!inBounds(c, r)) { ghostLayer.innerHTML = ""; return; }
        const cx = c * CELL + CELL / 2, cy = r * CELL + CELL / 2;
        const tw = state.towers.find((t) => t.c === c && t.r === r);
        if (tool === "sell") {
            ghostLayer.innerHTML = tw && tw.owner === mySeat()
                ? `<circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="#f87171" stroke-width="2.5" stroke-dasharray="4 4"/>`
                : "";
            return;
        }
        const spec = TOWERS[tool];
        const ok = canBuild(state, c, r) && state.gold[mySeat()] >= costOf(state, tool);
        let s = `<circle cx="${cx}" cy="${cy}" r="${spec.range}" fill="${spec.color}" opacity=".07"/><circle cx="${cx}" cy="${cy}" r="${spec.range}" fill="none" stroke="${spec.color}" opacity=".25"/>`;
        s += `<g transform="translate(${cx},${cy})" opacity=".75">${towerSvg(tool, mySeat())}</g>`;
        if (!ok) s += `<rect x="${c * CELL + 3}" y="${r * CELL + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="5" fill="none" stroke="#ef4444" stroke-width="2" stroke-dasharray="4 4"/>`;
        ghostLayer.innerHTML = s;
    }
    let lastPauseIcon = "";
    function render() {
        if (!state) {
            hud.status.textContent = "Waiting for host…";
            syncOverlays();
            return;
        }
        if (state.mapId !== lastMapId) {
            lastMapId = state.mapId; resetLayers(); renderGrid();
            const g = geomFor(state);
            const [c0, r0] = state.waypoints[0];
            cursor = { c: clamp(c0 + 1, 0, COLS - 1), r: clamp(r0 + 1, 0, ROWS - 1) };
            if (g.set.has(cursor.c + "," + cursor.r)) cursor.r = clamp(cursor.r + 1, 0, ROWS - 1);
            overPublished = false; bestWritten = false;
        }
        const me = mySeat();
        if (hud.level) hud.level.textContent = (state.levelNum || 1) + ((state.levelNum || 1) > TOTAL_LEVELS ? " +" : "/" + TOTAL_LEVELS);
        hud.gold.textContent = String(state.gold[me]);
        hud.lives.textContent = String(state.lives) + (state.maxLives ? "/" + state.maxLives : "");
        hud.wave.textContent = state.wave + "/" + WAVES;
        hud.map.textContent = state.mapName + (state.levelName ? " - " + state.levelName : "");
        hud.score.textContent = `${seatName(0)} ${state.earned[0]} - ${seatName(1)} ${state.earned[1]}`;
        hud.turn.textContent = state.over ? "Final" : state.phase === "wave" ? "Wave running" : (state.ready[me] ? "Waiting..." : seatName(state.turn) + (state.turn === me ? " (you)" : ""));
        hud.status.textContent = state.over ? (state.won ? "Victory" : "Defeat")
            : paused ? "Paused"
                : state.phase === "wave" ? "Wave " + state.wave + " incoming"
                    : state.turn === me ? "Your turn to build" : seatName(state.turn) + " is building...";

        TOWER_KEYS.forEach((k) => {
            pickBtns[k].classList.toggle("on", tool === k);
            pickBtns[k].disabled = state.gold[me] < costOf(state, k) || state.over;
        });
        sellBtn.classList.toggle("on", tool === "sell");
        readyBtn.disabled = state.phase !== "build" || state.ready[me] || state.over;
        setLabel(readyBtn, state.phase === "wave" ? "Wave " + state.wave + "…" : state.ready[me] ? "Ready!" : "Ready");
        shuffleBtn.hidden = !(state.phase === "build" && state.wave === 0 && !state.over && !!state.endless);
        pauseBtn.disabled = online || state.over;
        ui.setButton("pause", {
            label: paused ? "Resume" : "Pause",
            icon: paused ? "play" : "pause",
            active: paused,
        });
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        speedBtn.disabled = online || state.over;
        setLabel(speedBtn, speed + "x");
        [["free", "Free build"], ["rapid", "Rapid fire"], ["power", "Double damage"], ["slow", "Slow enemies"]].forEach(([k, label]) => {
            setToggleLabel(cheatBtns[k], label + ": " + (state.cheats[k] ? "ON" : "OFF"));
            cheatBtns[k].classList.toggle("on", Boolean(state.cheats[k]));
            const em = cheatBtns[k].querySelector("em");
            if (em) em.textContent = state.cheats[k] ? "ON" : "OFF";
        });
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) {
            const active = Object.keys(state.cheats).filter((k) => state.cheats[k]).length;
            cbtn.classList.toggle("on", active > 0);
            const label = cbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = active ? "Cheats " + active : "Cheats";
        }

        if (state.over) {
            const lvl = state.levelNum || 1;
            const isEndless = !!state.endless || lvl > TOTAL_LEVELS;
            out.title.textContent = state.won ? "The gate holds!" : "Gate breached";
            out.title.className = state.won ? "tg-win" : "tg-lose";
            out.reason.textContent = state.won
                ? `Level ${lvl}${isEndless ? " (Endless)" : ""} clear! Semua ${WAVES} wave dipatahkan dengan ${state.lives} lives tersisa.`
                : `Level ${lvl} gagal di wave ${state.wave}. Coba Frost di tikungan dan Cannon di titik gerombolan.`;
            const w = state.winner;
            out.duel.textContent = (w === -1 ? "Duel seri." : `Pemenang duel: ${seatName(w)}.`) +
                ` Skor ${seatName(0)} ${state.earned[0]}g - ${seatName(1)} ${state.earned[1]}g.` +
                (state.cheatsUsed ? " (cheats aktif, progres tidak disimpan)" : "");
            const prog = loadCampaign();
            out.best.textContent = "Progress: Level " + Math.min(prog.unlocked, TOTAL_LEVELS) + "/" + TOTAL_LEVELS + (prog.unlocked > TOTAL_LEVELS ? " + Endless" : "") + " | Best clear: " + (prog.bestLevel || 0);
            if (out.campaign) out.campaign.textContent = isEndless ? ("Endless level " + lvl + " (generator).") : ("Campaign level " + lvl + " / " + TOTAL_LEVELS + ".");
            if (out.nextbtn) {
                out.nextbtn.style.display = state.won ? "" : "none";
                out.nextbtn.textContent = isEndless ? ("Next Endless (" + (lvl + 1) + ")") : (lvl >= TOTAL_LEVELS ? "Start Endless (101)" : ("Next Level (" + (lvl + 1) + ")"));
            }
        }
        syncOverlays();
        syncTowers(); syncEnemies(); syncShots(); renderGhost();
    }

    /* ---------------- jaringan / otoritas ---------------- */
    function publishNow() {
        if (online && room.isHost && state) room.publishState({ ...state, shots: [] }).catch(console.warn);
    }
    function publish() { render(); publishNow(); scheduleBot(); }

    function startWave() {
        state.wave += 1;
        const d = waveDef(state.levelDef, state.wave);
        state.waveCount = d.count; state.spacingMs = d.spacingMs; state.spawned = 0; state.spawnT = 0;
        state.phase = "wave";
        toast(`Wave ${state.wave} — ${d.count} attackers incoming`);
    }
    function waveCleared() {
        const bonus = WAVE_BONUS(state.wave);
        state.gold[0] += bonus; state.gold[1] += bonus;
        if (state.wave >= WAVES) {
            state.over = true; state.won = true;
            state.winner = state.earned[0] === state.earned[1] ? -1 : state.earned[0] > state.earned[1] ? 0 : 1;
            try {
                if (!state.cheatsUsed) {
                    const prog = loadCampaign();
                    const cleared = state.levelNum || 1;
                    if (cleared >= prog.unlocked) prog.unlocked = cleared + 1;
                    if (cleared > prog.bestLevel) prog.bestLevel = cleared;
                    saveCampaign(prog);
                }
            } catch (_) { /* ignore */ }
        } else {
            state.phase = "build"; state.ready = [false, false];
            state.firstSeat = 1 - state.firstSeat; state.turn = state.firstSeat;
            toast(`Wave ${state.wave} cleared! +${bonus}g each — ${seatName(state.turn)} builds first`);
        }
        publish();
    }

    function applyAction(action, actor) {
        if (!state || (actor !== 0 && actor !== 1)) return;
        const st = state, me = actor;
        switch (action.type) {
            case "build": {
                if (st.over || (st.phase !== "build" && st.phase !== "wave")) return;
                if (st.phase === "build" && st.turn !== me && !st.ready[1 - me]) { toast("Not your turn yet"); return; }
                const k = action.t;
                if (!TOWERS[k] || !inBounds(action.c, action.r)) return;
                if (!canBuild(st, action.c, action.r)) { toast("Cannot build there"); return; }
                const cost = costOf(st, k);
                if (st.gold[me] < cost) { toast("Not enough gold for " + TOWERS[k].name); return; }
                st.gold[me] -= cost;
                st.towers.push({ id: st.nextTowerId++, c: action.c, r: action.r, type: k, owner: me, cd: 0 });
                if (st.phase === "build" && !st.ready[1 - me]) st.turn = 1 - me;
                toast(`${seatName(me)} built ${TOWERS[k].name}${cost ? " (-" + cost + "g)" : " (free)"}`);
                break;
            }
            case "sell": {
                if (st.over || st.phase !== "build") return;
                const t = st.towers.find((x) => x.id === action.id);
                if (!t || t.owner !== me) return;
                const refund = Math.floor(TOWERS[t.type].cost * 0.6);
                st.gold[me] += refund;
                st.towers = st.towers.filter((x) => x.id !== t.id);
                toast(`Sold ${TOWERS[t.type].name} (+${refund}g)`);
                break;
            }
            case "ready": {
                if (st.over || st.phase !== "build" || st.ready[me]) return;
                st.ready[me] = true;
                if (st.ready[0] && st.ready[1]) startWave();
                else { st.turn = 1 - me; toast(seatName(me) + " is ready"); }
                break;
            }
            case "cheat": {
                const k = action.kind;
                st.cheatsUsed = true;
                if (k === "gold") { st.gold[me] += 150; toast("+150 gold"); }
                else if (k === "lives") { st.lives = LIVES; toast("Lives refilled"); }
                else if (k === "clear") { if (st.phase === "wave") { st.enemies = []; st.spawned = st.waveCount; toast("Wave skipped"); } }
                else if (k in st.cheats) { st.cheats[k] = !st.cheats[k]; toast("Cheat " + k + ": " + (st.cheats[k] ? "ON" : "OFF")); }
                break;
            }
            case "shuffle": {
                if (st.over || st.phase !== "build" || st.wave !== 0 || !st.endless) return;
                st.towers.forEach((t) => (st.gold[t.owner] += TOWERS[t.type].cost));
                st.towers = [];
                const m = generateMap(Math.random);
                st.mapId = rid(); st.mapName = m.name; st.waypoints = m.waypoints; st.pathCells = pathCellsOf(m.waypoints);
                st.levelDef = { ...st.levelDef, map: { name: m.name, waypoints: m.waypoints.map((p)=>p.slice()) } };
                toast("New map: " + m.name + " (towers refunded)");
                break;
            }
            case "restart": {
                cancelTimers();
                state = newMatch(state ? (state.levelNum || 1) : 1);
                paused = false;
                lastT = nowMs();
                toast(`Level ${state.levelNum} - ${state.levelName}: coin flip ${seatName(state.firstSeat)} builds first`);
                break;
            }
            case "nextLevel": {
                if (!st.over || !st.won) return;
                cancelTimers();
                const next = (state.levelNum || 1) + 1;
                state = newMatch(next);
                paused = false;
                lastT = nowMs();
                toast(`Level ${state.levelNum} - ${state.levelName}: coin flip ${seatName(state.firstSeat)} builds first`);
                break;
            }
            default: return;
        }
        publish();
    }

    function submitAction(action) {
        if (!state && action.type !== "restart") return;
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, mySeat());
    }

    /* ---------------- bot (mode ai) ---------------- */
    function scheduleBot() {
        if (online || botTimer || !state) return;
        if (state.phase !== "build" || state.over || state.turn !== 1 || state.ready[1]) return;
        botTimer = later(650 + Math.random() * 500, () => { botTimer = 0; botAct(); });
    }
    function botAct() {
        const st = state;
        if (!st || st.phase !== "build" || st.over || st.turn !== 1 || st.ready[1]) return;
        const myT = st.towers.filter((t) => t.owner === 1).length;
        const yourT = st.towers.length - myT;
        const afford = TOWER_KEYS.filter((k) => costOf(st, k) <= st.gold[1]);
        if (!afford.length || (myT >= yourT + 2 && myT >= 3) || (st.wave >= 2 && myT > yourT && st.gold[1] < 70)) {
            applyAction({ type: "ready" }, 1); return;
        }
        const g = geomFor(st);
        let best = null;
        for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
            if (!canBuild(st, c, r)) continue;
            const cx = c * CELL + CELL / 2, cy = r * CELL + CELL / 2;
            for (const k of afford) {
                const spec = TOWERS[k];
                let cov = 0;
                for (const [px, py] of g.centers) if (Math.hypot(px - cx, py - cy) <= spec.range) cov++;
                const val = cov * (spec.dmg * 1000 / spec.rate) * (k === "cannon" ? 1.25 : k === "frost" ? 0.8 : 1) - costOf(st, k) * 0.3;
                if (!best || val > best.val) best = { val, c, r, k };
            }
        }
        if (!best || best.val < 5) applyAction({ type: "ready" }, 1);
        else applyAction({ type: "build", c: best.c, r: best.r, t: best.k }, 1);
    }

    /* ---------------- loop ---------------- */
    function frame(now) {
        rafId = requestAnimationFrame(frame);
        const dt = Math.min(100, now - lastT); lastT = now;
        if (!state || state.over || state.phase !== "wave") return;
        const authority = !online || room.isHost;
        if (authority && paused) return;
        let left = dt * (authority ? speed : 1);   // guest: prediksi deterministik antar-sync
        while (left > 0 && !state.over) { const s = Math.min(40, left); state = stepSim(state, s); left -= s; }
        render();
        if (authority) {
            if (state.over) { if (!overPublished) { overPublished = true; publish(); } }
            else if (state.spawned >= state.waveCount && state.enemies.length === 0) waveCleared();
            else if (online) { pubAcc += dt; if (pubAcc >= 300) { pubAcc = 0; publishNow(); } }
        }
    }

    /* ---------------- input: mouse / klik ---------------- */
    function cellFromEvent(e) {
        /* viewBox-aware mapping: works even when the board letterboxes the SVG */
        const m = svg.getScreenCTM();
        if (!m) return null;
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
        const c = Math.floor(p.x / CELL), r = Math.floor(p.y / CELL);
        return inBounds(c, r) ? { c, r } : null;
    }
    function handleMove(e) {
        const cell = cellFromEvent(e);
        if (cell) { cursor = cell; cursorOn = true; } else cursorOn = false;
        renderGhost();
    }
    function handleLeave() { cursorOn = false; renderGhost(); }
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { setPaused(!paused); return; }
        if (t.closest("[data-resume]")) { setPaused(false); return; }
        if (t.closest("[data-restart]")) { submitAction({ type: "restart" }); return; }

        const cheat = t.closest("[data-cheat]");
        if (cheat) { submitAction({ type: "cheat", kind: cheat.dataset.cheat }); return; }
        const pad = t.closest("[data-pad]");
        if (pad) {
            const d = pad.dataset.pad;
            cursorOn = true;
            if (d === "build") submitAction({ type: "build", c: cursor.c, r: cursor.r, t: tool === "sell" ? "arrow" : tool });
            else {
                cursor.c = clamp(cursor.c + (d === "left" ? -1 : d === "right" ? 1 : 0), 0, COLS - 1);
                cursor.r = clamp(cursor.r + (d === "up" ? -1 : d === "down" ? 1 : 0), 0, ROWS - 1);
                renderGhost();
            }
            return;
        }
        const tw = t.closest("[data-tid]");
        if (tw && state) {
            if (tool === "sell") submitAction({ type: "sell", id: Number(tw.dataset.tid) });
            else toast("Pilih tool Sell (X) atau klik kanan untuk menjual tower ini");
            return;
        }
        const cellEl = t.closest(".tg-free");
        if (cellEl && state) {
            const c = Number(cellEl.dataset.c), r = Number(cellEl.dataset.r);
            cursor = { c, r }; cursorOn = true;
            if (tool === "sell") toast("Tidak ada tower di sel ini");
            else submitAction({ type: "build", c, r, t: tool });
            return;
        }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const act = btn.dataset.act;
        if (act === "pick") { tool = btn.dataset.t; render(); }
        else if (act === "sell") { tool = "sell"; render(); }
        else if (act === "ready") submitAction({ type: "ready" });
        else if (act === "shuffle") submitAction({ type: "shuffle" });
        else if (act === "next") submitAction({ type: "nextLevel" });
        else if (act === "speed") { if (!online) { speed = speed === 1 ? 2 : 1; render(); } }
    }
    function handleContext(e) {
        const tw = e.target.closest && e.target.closest("[data-tid]");
        if (!tw || !state) return;
        e.preventDefault();
        submitAction({ type: "sell", id: Number(tw.dataset.tid) });
    }

    /* ---------------- input: keyboard (help > cheats > pause > Esc > actions) ---------------- */
    function handleKey(e) {
        if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        const c = e.code || "";
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else setPaused(!paused);
            e.preventDefault(); return;
        }
        if (helpOpen || cheatsOpen) {
            if (c === "Enter") {
                if (helpOpen) toggleHelp(false); else toggleCheats(false);
                e.preventDefault();
            }
            return;
        }
        const handled = ["Digit1", "Digit2", "Digit3", "KeyX", "KeyW", "KeyA", "KeyS", "KeyD",
            "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Enter", "KeyE", "KeyF", "KeyR"];
        if (!handled.includes(c)) return;
        e.preventDefault();
        if (!state) return;
        if (c === "Digit1" || c === "Digit2" || c === "Digit3") { tool = TOWER_KEYS[Number(c.slice(-1)) - 1]; render(); return; }
        if (c === "KeyX") { tool = "sell"; render(); return; }
        if (c === "KeyR") { submitAction({ type: "restart" }); return; }
        if (c === "KeyE" || c === "Enter") { submitAction({ type: "ready" }); return; }
        if (c === "KeyF") { if (!online) { speed = speed === 1 ? 2 : 1; render(); } return; }
        if (c === "Space") { cursorOn = true; if (tool !== "sell") submitAction({ type: "build", c: cursor.c, r: cursor.r, t: tool }); return; }
        const mv = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }[c];
        if (mv) {
            cursorOn = true;
            cursor.c = clamp(cursor.c + mv[0], 0, COLS - 1);
            cursor.r = clamp(cursor.r + mv[1], 0, ROWS - 1);
            renderGhost();
        }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("contextmenu", handleContext);
    svg.addEventListener("mousemove", handleMove);
    svg.addEventListener("mouseleave", handleLeave);
    document.addEventListener("keydown", handleKey);

    /* ---------------- boot ---------------- */
    if (online) {
        const offRoom = room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
        if (typeof offRoom === "function") unsubs.push(offRoom);
        if (room.isHost) {
            state = newMatch(1);
            toast(`Level ${state.levelNum} - ${state.levelName}: coin flip ${seatName(state.firstSeat)} builds first`);
            publish();
            const offAct = room.onAction((action) => applyAction(action, 1 - state.hostSeat));
            if (typeof offAct === "function") unsubs.push(offAct);
        } else {
            render();
            const offState = room.onState((nextState) => {
                if (!nextState) return;
                state = nextState; state.shots = [];
                render();
            });
            if (typeof offState === "function") unsubs.push(offState);
        }
    } else {
        const prog = loadCampaign();
        const startLevel = clamp(prog.unlocked || 1, 1, 9999);
        state = newMatch(startLevel);
        toast(`Level ${state.levelNum} - ${state.levelName}. Coin flip: ${seatName(state.firstSeat)} builds first. Place towers, then Ready.`);
        render();
        scheduleBot();
    }
    lastT = performance.now();
    rafId = requestAnimationFrame(frame);

    return {
        destroy() {
            cancelAnimationFrame(rafId);
            cancelTimers();
            document.removeEventListener("keydown", handleKey);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("contextmenu", handleContext);
            svg.removeEventListener("mousemove", handleMove);
            svg.removeEventListener("mouseleave", handleLeave);
            unsubs.forEach((fn) => { try { fn(); } catch (_) { } });
            root.replaceChildren();
        },
    };
}