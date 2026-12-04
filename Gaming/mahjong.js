/* ==== games/mahjong.js — Mahjong Solitaire (template META + mount) ====
   Simpan sebagai games/mahjong.js (id META = nama file), lalu jalankan:
   node tools/build-games-manifest.mjs
==================================================================== */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- mahjong (.mjx-) ---- */
.mjx.game-fill>.mjx-panel{flex:1 1 auto;min-height:0;aspect-ratio:auto;position:relative;display:flex;align-items:center;justify-content:center;min-width:0;padding:52px 8px 8px;background:var(--gui-surface-soft);border:1px solid var(--gui-line);border-radius:14px;overflow:hidden}
.mjx.game-fill>.mjx-panel:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.mjx svg.mjx-board{display:block;width:100%;height:100%;max-width:100%;max-height:100%;touch-action:manipulation;-webkit-user-select:none;user-select:none}
.mjx .tile .fx{transform-box:fill-box;transform-origin:center;transition:transform .12s ease}
.mjx .tile .face{fill:#fff;stroke:#cbd5e1;stroke-width:1.4;transition:stroke .12s}
.mjx .tile.locked{opacity:.42}
.mjx .tile.free{cursor:pointer}
.mjx .tile.free:hover .fx{transform:translateY(-2px)}
.mjx .tile.free:hover .face{stroke:#94a3b8}
.mjx .tile.rev .face{stroke:#a5b4fc;stroke-width:2}
.mjx .tile.cursor .face{stroke:#64748b;stroke-width:2;stroke-dasharray:5 3}
.mjx .tile.sel .fx{transform:translateY(-3px)}
.mjx .tile.sel .face{stroke:#0f172a;stroke-width:2.4}
.mjx .tile.hint .face{stroke:#059669;stroke-width:2.6;animation:mjx-pulse .5s ease-in-out 4 alternate}
.mjx .tile.shake .fx{animation:mjx-shake .3s ease}
.mjx .ghost .fx{animation:mjx-gone .3s ease forwards}
@keyframes mjx-pulse{from{stroke-opacity:.25}to{stroke-opacity:1}}
@keyframes mjx-shake{25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}
@keyframes mjx-gone{to{opacity:0;transform:translateY(-8px) scale(.6)}}
.mjx :where(svg,canvas,img){max-width:100%}
`;


export const META = {
    id: "mahjong",
    name: "Mahjong",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Mahjong solitaire: cocokkan pasangan tile bebas, bersihkan papan, dan kejar skor tertinggi.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" aria-hidden="true"><rect x="8" y="18" width="24" height="26" rx="4" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/><rect x="16" y="6" width="24" height="26" rx="4" fill="#ffffff" stroke="#64748b" stroke-width="2"/><circle cx="22" cy="13" r="2.6" fill="#4f46e5"/><circle cx="28" cy="19" r="2.6" fill="#4f46e5"/><circle cx="34" cy="25" r="2.6" fill="#4f46e5"/></svg>',
    bg: ["#f1f5f9", "#cbd5e1"],
};

/* ================= logika murni =================
   Grid setengah-unit: satu tile menempati 2x2 satuan.
   Bebas = tidak tertutup tile layer atas (overlap nyata) DAN
   sisi kiri ATAU kanan terbuka (aturan mahjong solitaire asli). */
const TW = 46, TH = 56, HW = 23, HH = 28;
const PX = 22, PY = 18, LX = 5, LY = 6;
const MAX_SYM = 18; /* 9 dot + 9 bamboo; 36 pairs max per board */
const CAMPAIGN_LEVELS = 100;
const STORAGE_KEY = "mahjong-campaign-v1";
const PROGRESS_SCHEMA = 1;

/* ---- layout builders (handcrafted level data below uses these) ---- */
function pos(c, r, l) { return { col: c, row: r, layer: l }; }
function rect(c0, r0, w, h, l, out) {
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) out.push(pos(c0 + c * 2, r0 + r * 2, l));
    return out;
}
function centerRect(cols, rows, w, h, l, out) {
    const c0 = Math.round((cols - w * 2) / 2 / 2) * 2;
    const r0 = Math.round((rows - h * 2) / 2 / 2) * 2;
    return rect(c0, r0, w, h, l, out);
}
function mirrorX(pts, axisCol) {
    const seen = new Set(pts.map((p) => `${p.col},${p.row},${p.layer}`));
    const out = pts.slice();
    for (const p of pts) {
        const mc = axisCol - p.col;
        const k = `${mc},${p.row},${p.layer}`;
        if (!seen.has(k)) { seen.add(k); out.push(pos(mc, p.row, p.layer)); }
    }
    return out;
}
function normalizeLayout(pts) {
    let minC = Infinity, minR = Infinity;
    for (const p of pts) { if (p.col < minC) minC = p.col; if (p.row < minR) minR = p.row; }
    minC = Math.floor(minC / 2) * 2; minR = Math.floor(minR / 2) * 2;
    return pts.map((p) => pos(p.col - minC, p.row - minR, p.layer));
}
function dedupeLayout(pts) {
    const seen = new Set(), out = [];
    for (const p of pts) {
        const k = `${p.col},${p.row},${p.layer}`;
        if (!seen.has(k)) { seen.add(k); out.push(pos(p.col, p.row, p.layer)); }
    }
    return out;
}
function evenLayout(pts) {
    const out = dedupeLayout(normalizeLayout(pts));
    while (out.length > MAX_SYM * 2) out.pop();
    if (out.length % 2 === 1) out.pop();
    return out;
}

/* ---- 100 handcrafted predefined layouts ----
   Each level: { id, name, layout:[{col,row,layer}...] }
   All layouts have even tile count, intended to be solvable by reverse-deal.
   Difficulty ramps by tile count, layers, and shape complexity. */
const LEVELS = (() => {
    const L = [];
    const add = (id, name, build) => L.push({ id, name, layout: evenLayout(build()) });

    // 1-10: single layer, small, tutorial
    add(1, "First Pair", () => rect(0, 0, 2, 1, 0, [])); // 2 tiles
    add(2, "Tiny Row", () => rect(0, 0, 4, 1, 0, [])); // 4
    add(3, "Small Steps", () => rect(0, 0, 3, 2, 0, [])); // 6
    add(4, "Little Block", () => rect(0, 0, 4, 2, 0, [])); // 8
    add(5, "Cross Start", () => {
        const p = []; rect(2, 0, 2, 1, 0, p); rect(0, 2, 4, 1, 0, p); rect(2, 4, 2, 1, 0, p); return p;
    }); // 8
    add(6, "Mini Wall", () => rect(0, 0, 5, 2, 0, [])); // 10
    add(7, "Twin Rows", () => { const p = []; rect(0, 0, 3, 1, 0, p); rect(0, 4, 3, 1, 0, p); return p; }); // 6
    add(8, "Corner Stone", () => { const p = []; rect(0, 0, 3, 2, 0, p); rect(0, 4, 2, 1, 0, p); return p; }); // 8
    add(9, "Stepping Up", () => rect(0, 0, 4, 3, 0, [])); // 12
    add(10, "First Stack", () => { const p = []; rect(0, 0, 3, 2, 0, p); p.push(pos(2, 2, 1)); return p; }); // 7->6

    // 11-20: single layer growing, intro to 2 layers
    add(11, "Wide Lane", () => rect(0, 0, 6, 2, 0, [])); // 12
    add(12, "The H", () => {
        const p = []; rect(0, 0, 1, 3, 0, p); rect(4, 0, 1, 3, 0, p); rect(2, 2, 1, 1, 0, p); rect(0, 6, 3, 1, 0, p); return p;
    }); // 10
    add(13, "Checker Patch", () => { const p = []; rect(0, 0, 4, 3, 0, p); rect(8, 0, 1, 3, 0, p); return p; }); // 15->14
    add(14, "Two Towers", () => { const p = []; rect(0, 0, 2, 3, 0, p); rect(6, 0, 2, 3, 0, p); return p; }); // 12
    add(15, "Little Pyramid", () => { const p = []; rect(0, 0, 4, 2, 0, p); rect(2, 0, 2, 1, 1, p); return p; }); // 10
    add(16, "Long Bridge", () => rect(0, 2, 7, 1, 0, [])); // 7->6
    add(17, "Window", () => { const p = []; rect(0, 0, 4, 1, 0, p); rect(0, 2, 1, 2, 0, p); rect(6, 2, 1, 2, 0, p); rect(0, 6, 4, 1, 0, p); return p; }); // 12
    add(18, "Double Stack", () => { const p = []; rect(0, 0, 4, 2, 0, p); rect(2, 2, 2, 1, 1, p); return p; }); // 10
    add(19, "Staircase", () => { const p = []; rect(0, 4, 5, 1, 0, p); rect(2, 2, 3, 1, 0, p); rect(4, 0, 1, 1, 0, p); return p; }); // 9->8
    add(20, "Twin Peaks", () => { const p = []; rect(0, 0, 5, 2, 0, p); p.push(pos(0, 0, 1), pos(8, 0, 1)); return p; }); // 12

    // 21-35: 2 layers, medium shapes
    add(21, "Gate", () => { const p = []; rect(0, 0, 5, 3, 0, p); rect(2, 2, 1, 1, 1, p); return p; }); // 16
    add(22, "Diamond Base", () => { const p = []; rect(0, 2, 5, 2, 0, p); rect(2, 0, 3, 1, 0, p); rect(2, 6, 3, 1, 0, p); return p; }); // 16
    add(23, "Box Top", () => { const p = []; rect(0, 0, 4, 3, 0, p); rect(2, 2, 2, 1, 1, p); return p; }); // 14
    add(24, "The T", () => { const p = []; rect(0, 0, 5, 1, 0, p); rect(4, 2, 1, 3, 0, p); rect(4, 0, 1, 1, 1, p); return p; }); // 9->8
    add(25, "Layer Cake", () => { const p = []; rect(0, 0, 4, 3, 0, p); rect(2, 2, 2, 2, 1, p); return p; }); // 16
    add(26, "Arrow", () => { const p = []; rect(4, 0, 1, 1, 0, p); rect(2, 2, 3, 1, 0, p); rect(0, 4, 5, 1, 0, p); rect(4, 6, 1, 2, 0, p); return p; }); // 11->10
    add(27, "Fortress", () => { const p = []; rect(0, 0, 5, 4, 0, p); rect(2, 2, 3, 2, 1, p); return p; }); // 26
    add(28, "Bow Tie", () => { const p = []; rect(0, 0, 2, 3, 0, p); rect(6, 0, 2, 3, 0, p); rect(4, 2, 1, 1, 0, p); return p; }); // 13->12
    add(29, "Shelves", () => { const p = []; rect(0, 0, 6, 1, 0, p); rect(0, 4, 6, 1, 0, p); rect(2, 2, 2, 1, 1, p); return p; }); // 14
    add(30, "Temple", () => { const p = []; rect(0, 2, 6, 3, 0, p); rect(2, 0, 4, 1, 0, p); rect(4, 2, 2, 1, 1, p); return p; }); // 24
    add(31, "Keyhole", () => { const p = []; rect(0, 0, 5, 4, 0, p); rect(4, 0, 1, 1, 1, p); rect(4, 6, 1, 1, 1, p); return p; }); // 22
    add(32, "Ladder", () => { const p = []; rect(0, 0, 2, 5, 0, p); rect(6, 0, 2, 5, 0, p); rect(4, 2, 1, 1, 0, p); rect(4, 6, 1, 1, 0, p); return p; }); // 22
    add(33, "Ring", () => { const p = []; rect(0, 0, 5, 1, 0, p); rect(0, 2, 1, 2, 0, p); rect(8, 2, 1, 2, 0, p); rect(0, 6, 5, 1, 0, p); rect(2, 2, 3, 2, 1, p); return p; }); // 20
    add(34, "Zigzag", () => { const p = []; rect(0, 0, 3, 1, 0, p); rect(4, 2, 3, 1, 0, p); rect(0, 4, 3, 1, 0, p); rect(4, 6, 3, 1, 0, p); return p; }); // 12
    add(35, "Mound", () => { const p = []; rect(0, 2, 6, 3, 0, p); rect(2, 0, 4, 1, 0, p); rect(4, 4, 2, 1, 1, p); return p; }); // 24

    // 36-50: 3 layers, classic shapes
    add(36, "Pyramid Step", () => { const p = []; rect(0, 0, 5, 3, 0, p); rect(2, 2, 3, 2, 1, p); rect(4, 4, 1, 1, 2, p); return p; }); // 22
    add(37, "Double Gate", () => { const p = []; rect(0, 0, 6, 3, 0, p); rect(2, 2, 2, 1, 1, p); rect(6, 2, 2, 1, 1, p); return p; }); // 22
    add(38, "Tower Base", () => { const p = []; rect(0, 0, 5, 4, 0, p); rect(2, 2, 3, 2, 1, p); rect(4, 4, 1, 1, 2, p); return p; }); // 27->26
    add(39, "Crossroads", () => { const p = []; rect(2, 0, 3, 1, 0, p); rect(0, 2, 7, 1, 0, p); rect(2, 4, 3, 1, 0, p); rect(2, 6, 3, 1, 0, p); rect(4, 2, 1, 1, 1, p); return p; }); // 17->16
    add(40, "Three Peaks", () => { const p = []; rect(0, 0, 7, 2, 0, p); p.push(pos(0, 0, 1), pos(6, 0, 1), pos(12, 0, 1)); rect(2, 2, 3, 1, 1, p); return p; }); // 20
    add(41, "Courtyard", () => { const p = []; rect(0, 0, 6, 4, 0, p); rect(2, 2, 1, 2, 1, p); rect(6, 2, 1, 2, 1, p); rect(4, 4, 1, 1, 2, p); return p; }); // 29->28
    add(42, "Fish", () => { const p = []; rect(0, 2, 2, 2, 0, p); rect(4, 0, 4, 4, 0, p); rect(12, 2, 1, 2, 0, p); rect(6, 2, 2, 2, 1, p); return p; }); // 26
    add(43, "Stadium", () => { const p = []; rect(0, 0, 7, 1, 0, p); rect(0, 2, 1, 3, 0, p); rect(12, 2, 1, 3, 0, p); rect(0, 8, 7, 1, 0, p); rect(2, 2, 5, 3, 1, p); return p; }); // 35->34
    add(44, "Chevron", () => { const p = []; rect(0, 4, 3, 1, 0, p); rect(4, 2, 3, 1, 0, p); rect(8, 4, 3, 1, 0, p); rect(4, 0, 3, 1, 0, p); rect(4, 4, 3, 1, 1, p); return p; }); // 15->14
    add(45, "Fort Steps", () => { const p = []; rect(0, 0, 6, 4, 0, p); rect(2, 2, 4, 2, 1, p); rect(4, 4, 2, 1, 2, p); return p; }); // 34
    add(46, "Winged", () => { const p = []; rect(2, 0, 4, 4, 0, p); rect(0, 2, 1, 2, 0, p); rect(10, 2, 1, 2, 0, p); rect(4, 2, 2, 2, 1, p); return p; }); // 24
    add(47, "Castle", () => { const p = []; rect(0, 0, 7, 4, 0, p); rect(0, 0, 1, 1, 1, p); rect(12, 0, 1, 1, 1, p); rect(0, 6, 1, 1, 1, p); rect(12, 6, 1, 1, 1, p); rect(4, 2, 3, 2, 1, p); return p; }); // 38
    add(48, "Hourglass", () => { const p = []; rect(0, 0, 5, 1, 0, p); rect(2, 2, 3, 1, 0, p); rect(4, 4, 1, 1, 0, p); rect(2, 6, 3, 1, 0, p); rect(0, 8, 5, 1, 0, p); rect(4, 2, 1, 1, 1, p); rect(4, 6, 1, 1, 1, p); return p; }); // 19->18
    add(49, "Twin Pyramids", () => { const p = []; rect(0, 0, 3, 3, 0, p); rect(8, 0, 3, 3, 0, p); rect(2, 2, 1, 1, 1, p); rect(10, 2, 1, 1, 1, p); return p; }); // 20
    add(50, "The Turtle", () => { const p = []; rect(0, 2, 6, 3, 0, p); rect(2, 0, 4, 1, 0, p); rect(2, 8, 4, 1, 0, p); rect(2, 2, 4, 3, 1, p); rect(4, 4, 2, 1, 2, p); return p; }); // 40

    // 51-65: 3-4 layers, larger
    add(51, "Crown", () => { const p = []; rect(0, 2, 7, 3, 0, p); p.push(pos(0, 0, 0), pos(6, 0, 0), pos(12, 0, 0)); rect(2, 4, 5, 1, 1, p); rect(4, 4, 3, 1, 2, p); return p; }); // 32
    add(52, "Bridge Stack", () => { const p = []; rect(0, 0, 7, 2, 0, p); rect(0, 6, 7, 2, 0, p); rect(4, 2, 3, 3, 0, p); rect(4, 4, 3, 1, 1, p); return p; }); // 40
    add(53, "Spiral Shell", () => { const p = []; rect(0, 0, 6, 4, 0, p); rect(2, 2, 3, 2, 1, p); rect(4, 4, 1, 1, 2, p); p.push(pos(12, 2, 0), pos(12, 4, 0)); return p; }); // 33->32
    add(54, "Great Wall", () => { const p = []; rect(0, 0, 8, 3, 0, p); rect(2, 2, 6, 1, 1, p); rect(4, 2, 4, 1, 2, p); return p; }); // 34
    add(55, "Pagoda", () => { const p = []; rect(0, 4, 7, 2, 0, p); rect(2, 2, 5, 1, 0, p); rect(2, 8, 5, 1, 0, p); rect(4, 0, 3, 1, 0, p); rect(4, 4, 3, 1, 1, p); rect(6, 4, 1, 1, 2, p); return p; }); // 31->30
    add(56, "Citadel", () => { const p = []; rect(0, 0, 6, 5, 0, p); rect(2, 2, 4, 3, 1, p); rect(4, 4, 2, 1, 2, p); return p; }); // 44
    add(57, "Twin Towers Plus", () => { const p = []; rect(0, 0, 2, 4, 0, p); rect(8, 0, 2, 4, 0, p); rect(4, 2, 2, 2, 0, p); rect(0, 2, 2, 2, 1, p); rect(8, 2, 2, 2, 1, p); return p; }); // 28
    add(58, "Maze Frame", () => { const p = []; rect(0, 0, 7, 1, 0, p); rect(0, 2, 1, 4, 0, p); rect(12, 2, 1, 4, 0, p); rect(0, 10, 7, 1, 0, p); rect(2, 2, 5, 4, 1, p); rect(4, 4, 3, 2, 2, p); return p; }); // 48
    add(59, "Dragon Back", () => { const p = []; rect(0, 2, 8, 2, 0, p); rect(2, 0, 2, 1, 0, p); rect(8, 0, 2, 1, 0, p); rect(2, 6, 2, 1, 0, p); rect(8, 6, 2, 1, 0, p); rect(4, 2, 4, 2, 1, p); rect(6, 4, 2, 1, 2, p); return p; }); // 34
    add(60, "Grand Stairs", () => { const p = []; rect(0, 6, 7, 1, 0, p); rect(2, 4, 5, 1, 0, p); rect(4, 2, 3, 1, 0, p); rect(6, 0, 1, 1, 0, p); rect(2, 4, 5, 1, 1, p); rect(4, 2, 3, 1, 1, p); rect(6, 0, 1, 1, 2, p); return p; }); // 26
    add(61, "The Anchor", () => { const p = []; rect(4, 0, 2, 1, 0, p); rect(4, 2, 2, 3, 0, p); rect(0, 6, 6, 1, 0, p); rect(0, 4, 1, 1, 0, p); rect(10, 4, 1, 1, 0, p); rect(4, 4, 2, 1, 1, p); return p; }); // 17->16
    add(62, "Four Corners", () => { const p = []; rect(0, 0, 2, 2, 0, p); rect(8, 0, 2, 2, 0, p); rect(0, 6, 2, 2, 0, p); rect(8, 6, 2, 2, 0, p); rect(4, 2, 2, 3, 0, p); rect(4, 4, 2, 1, 1, p); return p; }); // 24
    add(63, "Deep Bowl", () => { const p = []; rect(0, 0, 7, 4, 0, p); rect(2, 2, 5, 2, 1, p); rect(4, 4, 3, 1, 2, p); rect(6, 4, 1, 1, 3, p); return p; }); // 42
    add(64, "The Ship", () => { const p = []; rect(0, 4, 8, 2, 0, p); rect(2, 2, 5, 1, 0, p); rect(6, 0, 1, 1, 0, p); rect(4, 4, 3, 1, 1, p); rect(6, 4, 1, 1, 2, p); return p; }); // 27->26
    add(65, "Sunburst", () => { const p = []; rect(2, 2, 4, 3, 0, p); rect(0, 4, 1, 1, 0, p); rect(10, 4, 1, 1, 0, p); rect(4, 0, 2, 1, 0, p); rect(4, 8, 2, 1, 0, p); rect(4, 4, 2, 1, 1, p); return p; }); // 20

    // 66-80: 4 layers, complex
    add(66, "Great Pyramid", () => { const p = []; rect(0, 0, 6, 4, 0, p); rect(2, 2, 4, 2, 1, p); rect(4, 4, 2, 1, 2, p); p.push(pos(6, 4, 3)); return p; }); // 35->34
    add(67, "Cathedral", () => { const p = []; rect(0, 2, 7, 4, 0, p); rect(2, 0, 5, 1, 0, p); rect(2, 4, 5, 2, 1, p); rect(4, 4, 3, 1, 2, p); rect(6, 4, 1, 1, 3, p); return p; }); // 47->46
    add(68, "Twin Keeps", () => { const p = []; rect(0, 0, 3, 4, 0, p); rect(8, 0, 3, 4, 0, p); rect(2, 2, 1, 2, 1, p); rect(10, 2, 1, 2, 1, p); rect(2, 4, 1, 1, 2, p); rect(10, 4, 1, 1, 2, p); return p; }); // 30
    add(69, "Lotus", () => { const p = []; rect(2, 0, 4, 1, 0, p); rect(0, 2, 6, 3, 0, p); rect(2, 8, 4, 1, 0, p); rect(2, 2, 4, 3, 1, p); rect(4, 4, 2, 1, 2, p); return p; }); // 40
    add(70, "Battlements", () => { const p = []; rect(0, 0, 8, 3, 0, p); p.push(pos(0, 0, 1), pos(4, 0, 1), pos(8, 0, 1), pos(12, 0, 1), pos(14, 0, 1)); rect(2, 2, 6, 1, 1, p); rect(4, 2, 4, 1, 2, p); rect(6, 2, 2, 1, 3, p); return p; }); // 42
    add(71, "Deep Cross", () => { const p = []; rect(4, 0, 2, 1, 0, p); rect(0, 2, 6, 2, 0, p); rect(4, 6, 2, 1, 0, p); rect(2, 2, 4, 2, 1, p); rect(4, 4, 2, 1, 2, p); rect(4, 4, 2, 1, 3, p); return p; }); // 28
    add(72, "The Palace", () => { const p = []; rect(0, 0, 7, 5, 0, p); rect(2, 2, 5, 3, 1, p); rect(4, 4, 3, 1, 2, p); rect(6, 4, 1, 1, 3, p); return p; }); // 55->54
    add(73, "Wing Fortress", () => { const p = []; rect(2, 0, 5, 4, 0, p); rect(0, 2, 1, 2, 0, p); rect(12, 2, 1, 2, 0, p); rect(4, 2, 3, 2, 1, p); rect(6, 4, 1, 1, 2, p); rect(6, 4, 1, 1, 3, p); return p; }); // 32
    add(74, "Layered Diamond", () => { const p = []; rect(2, 0, 4, 1, 0, p); rect(0, 2, 6, 1, 0, p); rect(0, 4, 6, 1, 0, p); rect(2, 6, 4, 1, 0, p); rect(2, 2, 4, 2, 1, p); rect(4, 4, 2, 1, 2, p); return p; }); // 30
    add(75, "Grand Temple", () => { const p = []; rect(0, 2, 8, 4, 0, p); rect(2, 0, 6, 1, 0, p); rect(2, 10, 6, 1, 0, p); rect(2, 4, 6, 2, 1, p); rect(4, 4, 4, 1, 2, p); rect(6, 4, 2, 1, 3, p); return p; }); // 58
    add(76, "Stepped Mesa", () => { const p = []; rect(0, 0, 7, 4, 0, p); rect(2, 0, 5, 3, 1, p); rect(4, 0, 3, 2, 2, p); rect(6, 0, 1, 1, 3, p); return p; }); // 50
    add(77, "The Keep", () => { const p = []; rect(0, 0, 6, 5, 0, p); rect(2, 2, 4, 3, 1, p); rect(4, 4, 2, 2, 2, p); rect(4, 6, 2, 1, 3, p); return p; }); // 48
    add(78, "River Delta", () => { const p = []; rect(0, 0, 3, 2, 0, p); rect(8, 0, 3, 2, 0, p); rect(2, 4, 5, 2, 0, p); rect(4, 8, 3, 1, 0, p); rect(4, 4, 3, 2, 1, p); rect(6, 6, 1, 1, 2, p); return p; }); // 32
    add(79, "Sky Tower", () => { const p = []; rect(0, 0, 5, 5, 0, p); rect(2, 2, 3, 3, 1, p); rect(4, 4, 1, 1, 2, p); rect(4, 4, 1, 1, 3, p); return p; }); // 36
    add(80, "Emperor", () => { const p = []; rect(0, 0, 8, 4, 0, p); rect(2, 2, 6, 2, 1, p); rect(4, 4, 4, 1, 2, p); rect(6, 4, 2, 1, 3, p); return p; }); // 50

    // 81-90: 4 layers, large and intricate
    add(81, "Labyrinth Gate", () => { const p = []; rect(0, 0, 8, 1, 0, p); rect(0, 2, 1, 4, 0, p); rect(14, 2, 1, 4, 0, p); rect(0, 10, 8, 1, 0, p); rect(2, 2, 6, 4, 1, p); rect(4, 4, 4, 2, 2, p); rect(6, 6, 2, 1, 3, p); return p; }); // 58
    add(82, "Twin Citadels", () => { const p = []; rect(0, 0, 4, 4, 0, p); rect(10, 0, 4, 4, 0, p); rect(2, 2, 2, 2, 1, p); rect(12, 2, 2, 2, 1, p); rect(4, 4, 1, 1, 2, p); rect(10, 4, 1, 1, 2, p); rect(6, 2, 3, 2, 0, p); return p; }); // 48
    add(83, "Dragon Spine", () => { const p = []; rect(0, 2, 9, 2, 0, p); rect(2, 0, 2, 1, 0, p); rect(6, 0, 2, 1, 0, p); rect(10, 0, 2, 1, 0, p); rect(14, 0, 2, 1, 0, p); rect(2, 6, 7, 1, 0, p); rect(4, 2, 5, 2, 1, p); rect(6, 4, 3, 1, 2, p); return p; }); // 50
    add(84, "Fortress Peak", () => { const p = []; rect(0, 0, 7, 5, 0, p); rect(2, 2, 5, 3, 1, p); rect(4, 4, 3, 2, 2, p); rect(6, 6, 1, 1, 3, p); return p; }); // 57->56
    add(85, "Royal Garden", () => { const p = []; rect(0, 0, 8, 5, 0, p); rect(0, 0, 1, 1, 1, p); rect(14, 0, 1, 1, 1, p); rect(0, 8, 1, 1, 1, p); rect(14, 8, 1, 1, 1, p); rect(2, 2, 6, 3, 1, p); rect(4, 4, 4, 1, 2, p); rect(6, 4, 2, 1, 3, p); return p; }); // 70
    add(86, "Summit", () => { const p = []; rect(0, 2, 8, 4, 0, p); rect(2, 0, 6, 1, 0, p); rect(2, 10, 6, 1, 0, p); rect(2, 4, 6, 2, 1, p); rect(4, 4, 4, 2, 2, p); rect(6, 6, 2, 1, 3, p); return p; }); // 60
    add(87, "Grand Cross", () => { const p = []; rect(4, 0, 3, 2, 0, p); rect(0, 4, 7, 2, 0, p); rect(4, 8, 3, 2, 0, p); rect(4, 4, 3, 2, 1, p); rect(6, 6, 1, 1, 2, p); rect(6, 6, 1, 1, 3, p); return p; }); // 34
    add(88, "The Colossus", () => { const p = []; rect(0, 0, 9, 4, 0, p); rect(2, 2, 7, 2, 1, p); rect(4, 4, 5, 1, 2, p); rect(6, 4, 3, 1, 3, p); rect(8, 4, 1, 1, 4, p); return p; }); // 60
    add(89, "Iron Wall", () => { const p = []; rect(0, 0, 8, 5, 0, p); rect(2, 2, 6, 3, 1, p); rect(4, 4, 4, 2, 2, p); rect(6, 6, 2, 1, 3, p); return p; }); // 68
    add(90, "Sky Palace", () => { const p = []; rect(0, 2, 9, 4, 0, p); rect(2, 0, 7, 1, 0, p); rect(2, 10, 7, 1, 0, p); rect(2, 4, 7, 2, 1, p); rect(4, 4, 5, 1, 2, p); rect(6, 4, 3, 1, 3, p); rect(8, 4, 1, 1, 4, p); return p; }); // 74

    // 91-100: 4-5 layers, epic finales
    add(91, "Apex", () => { const p = []; rect(0, 0, 7, 5, 0, p); rect(2, 2, 5, 3, 1, p); rect(4, 4, 3, 2, 2, p); rect(6, 4, 1, 1, 3, p); rect(6, 4, 1, 1, 4, p); return p; }); // 57->56
    add(92, "Eternal Gate", () => { const p = []; rect(0, 0, 8, 5, 0, p); rect(2, 0, 1, 1, 1, p); rect(12, 0, 1, 1, 1, p); rect(2, 8, 1, 1, 1, p); rect(12, 8, 1, 1, 1, p); rect(2, 2, 6, 3, 1, p); rect(4, 4, 4, 2, 2, p); rect(6, 6, 2, 1, 3, p); return p; }); // 72
    add(93, "Dragon Throne", () => { const p = []; rect(0, 0, 9, 4, 0, p); rect(2, 2, 7, 2, 1, p); rect(4, 4, 5, 1, 2, p); rect(6, 4, 3, 1, 3, p); p.push(pos(8, 4, 4)); rect(0, 8, 9, 1, 0, p); return p; }); // 70
    add(94, "World Tree", () => { const p = []; rect(2, 6, 6, 2, 0, p); rect(4, 2, 4, 2, 0, p); rect(6, 0, 2, 1, 0, p); rect(0, 8, 8, 1, 0, p); rect(4, 4, 4, 2, 1, p); rect(6, 2, 2, 1, 1, p); rect(6, 4, 2, 1, 2, p); rect(6, 4, 2, 1, 3, p); return p; }); // 48
    add(95, "Celestial", () => { const p = []; rect(0, 0, 8, 5, 0, p); rect(2, 2, 6, 3, 1, p); rect(4, 4, 4, 2, 2, p); rect(6, 4, 2, 1, 3, p); rect(6, 4, 2, 1, 4, p); return p; }); // 70
    add(96, "The Monolith", () => { const p = []; rect(0, 0, 9, 5, 0, p); rect(2, 2, 7, 3, 1, p); rect(4, 4, 5, 2, 2, p); rect(6, 6, 3, 1, 3, p); rect(8, 6, 1, 1, 4, p); return p; }); // 81->80? cap
    add(97, "Infinity", () => { const p = []; rect(0, 2, 4, 3, 0, p); rect(10, 2, 4, 3, 0, p); rect(6, 4, 3, 1, 0, p); rect(2, 4, 2, 1, 1, p); rect(12, 4, 2, 1, 1, p); rect(4, 4, 1, 1, 2, p); rect(12, 4, 1, 1, 2, p); rect(6, 4, 3, 1, 1, p); return p; }); // 36
    add(98, "Final Bastion", () => { const p = []; rect(0, 0, 10, 4, 0, p); rect(2, 2, 8, 2, 1, p); rect(4, 4, 6, 1, 2, p); rect(6, 4, 4, 1, 3, p); rect(8, 4, 2, 1, 4, p); return p; }); // 72
    add(99, "Ascension", () => { const p = []; rect(0, 0, 8, 5, 0, p); rect(2, 2, 6, 3, 1, p); rect(4, 4, 4, 2, 2, p); rect(6, 4, 2, 1, 3, p); rect(6, 4, 2, 1, 4, p); p.push(pos(8, 4, 5)); return p; }); // 71->70
    add(100, "The Dragon", () => {
        const p = [];
        rect(0, 2, 10, 4, 0, p); // 40 base
        rect(2, 0, 2, 1, 0, p); rect(8, 0, 2, 1, 0, p); rect(14, 0, 2, 1, 0, p); // spines 6
        rect(2, 10, 8, 1, 0, p); // tail 8
        rect(2, 4, 8, 2, 1, p); // 16
        rect(4, 4, 6, 1, 2, p); // 6
        rect(6, 4, 4, 1, 3, p); // 4
        rect(8, 4, 2, 1, 4, p); // 2
        return p;
    }); // 82 but capped by evenLayout; may exceed 72 tiles - will trim

    return L;
})();

const LEVEL_BY_ID = new Map(LEVELS.map((l) => [l.id, l]));

/* Endless generator for 101+: deterministic per level number, solvable layouts */
function generateEndlessLayout(n) {
    const tier = n - CAMPAIGN_LEVELS;
    const seedBase = n * 2654435761 >>> 0;
    let s = seedBase;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; };
    const pick = (arr) => arr[(rnd() * arr.length) | 0];

    const w = 5 + (tier % 5); // 5-9
    const h = 3 + (Math.floor(tier / 3) % 3); // 3-5
    const p = [];
    rect(0, 0, w, h, 0, p);
    // add 1-3 upper layers
    const layers = 1 + Math.min(3, Math.floor(tier / 8));
    for (let ly = 1; ly <= layers; ly++) {
        const lw = Math.max(1, w - ly * 2);
        const lh = Math.max(1, h - ly);
        const offC = Math.floor((w - lw) / 2) * 2;
        const offR = Math.floor((h - lh) / 2) * 2;
        rect(offC, offR, lw, Math.max(1, lh), ly, p);
    }
    // add some wings/accents deterministically
    const accents = Math.min(4, 1 + Math.floor(tier / 5));
    const accentSpots = [[-2, 2, 0], [w * 2, 2, 0], [0, -2, 0], [w * 2 - 2, -2, 0], [2, h * 2, 0], [w * 2 - 4, h * 2, 0]];
    for (let i = 0; i < accents; i++) {
        const a = accentSpots[i % accentSpots.length];
        p.push(pos(a[0], a[1], a[2]));
    }
    const out = evenLayout(p);
    // cap at 72 tiles (MAX_SYM * 2) to fit symbol pool
    while (out.length > MAX_SYM * 2) out.pop();
    if (out.length < 12) { // ensure minimum
        const base = []; rect(0, 0, 4, 3, 0, base); out.splice(0, out.length, ...evenLayout(base));
    }
    return out;
}

function getLevel(n) {
    if (n <= CAMPAIGN_LEVELS) return LEVEL_BY_ID.get(n) || LEVELS[0];
    return { id: n, name: `Endless ${n - CAMPAIGN_LEVELS}`, layout: generateEndlessLayout(n), endless: true };
}

function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 1 };
}
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
        if (!raw || raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        return {
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Number(raw.unlocked) || 1)),
            bestScore: Math.max(0, Number(raw.bestScore) || 0),
            bestLevel: Math.max(1, Number(raw.bestLevel) || 1),
        };
    } catch (_) { return freshProgress(); }
}
function saveProgress(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch (_) { /* ignore */ }
}

function isFree(tiles, i) {
    const t = tiles[i];
    if (!t) return false;
    let L = false, R = false;
    for (let k = 0; k < tiles.length; k++) {
        if (k === i) continue;
        const o = tiles[k], dr = Math.abs(o.row - t.row);
        if (o.layer > t.layer && dr < 2 && Math.abs(o.col - t.col) < 2) return false;
        if (o.layer === t.layer && dr < 2) {
            if (o.col === t.col - 2) L = true;
            else if (o.col === t.col + 2) R = true;
        }
    }
    return !(L && R);
}

function freeIdx(tiles) {
    const out = [];
    for (let i = 0; i < tiles.length; i++) if (isFree(tiles, i)) out.push(i);
    return out;
}

function allPairs(tiles) {
    const fr = freeIdx(tiles), out = [];
    for (let x = 0; x < fr.length; x++)
        for (let y = x + 1; y < fr.length; y++)
            if (tiles[fr[x]].sym === tiles[fr[y]].sym) out.push([fr[x], fr[y]]);
    return out;
}

function findPair(tiles) {
    const p = allPairs(tiles);
    return p.length ? p[0] : null;
}

function shuffleArr(a, rand) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = (rand() * (i + 1)) | 0;
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
}

function freshPool(rand, pairCount) {
    const pool = [];
    const n = Math.max(1, pairCount | 0);
    for (let i = 0; i < n; i++) pool.push(i % MAX_SYM);
    shuffleArr(pool, rand);
    return pool;
}

function poolFrom(tiles, rand) {
    const cnt = {};
    tiles.forEach((t) => { cnt[t.sym] = (cnt[t.sym] || 0) + 1; });
    const pool = [];
    Object.keys(cnt).forEach((s) => {
        for (let k = 0; k < cnt[s] / 2; k++) pool.push(+s);
    });
    shuffleArr(pool, rand);
    return pool;
}

/* Deal mundur: pasangan diambil dari tile bebas, urutan deal = solusi. */
function dealSolvable(rand, positions, pool) {
    const n = positions.length;
    if (n % 2 || pool.length !== n / 2) return null;
    const sym = new Array(n).fill(-1);
    let rem = positions.map((_, i) => i);
    const solution = [];
    for (let s = 0; s < n / 2; s++) {
        const sub = rem.map((i) => positions[i]);
        const free = [];
        for (let k = 0; k < sub.length; k++) if (isFree(sub, k)) free.push(rem[k]);
        if (free.length < 2) return null;
        const a = free[(rand() * free.length) | 0];
        let b = a;
        while (b === a) b = free[(rand() * free.length) | 0];
        sym[a] = sym[b] = pool[s];
        solution.push([a, b]);
        rem = rem.filter((i) => i !== a && i !== b);
    }
    return {
        tiles: positions.map((p, i) => ({ col: p.col, row: p.row, layer: p.layer, sym: sym[i] })),
        solution,
    };
}

/* Verifikasi: replay solusi harus benar-benar membersihkan papan. */
function verifySolution(tiles, solution) {
    let cur = tiles.map((t) => ({ col: t.col, row: t.row, layer: t.layer }));
    let alive = tiles.map((_, i) => i);
    for (const [a, b] of solution) {
        if (tiles[a].sym !== tiles[b].sym) return false;
        const ia = alive.indexOf(a), ib = alive.indexOf(b);
        if (ia < 0 || ib < 0 || !isFree(cur, ia) || !isFree(cur, ib)) return false;
        const hi = Math.max(ia, ib), lo = Math.min(ia, ib);
        cur.splice(hi, 1); cur.splice(lo, 1);
        alive.splice(hi, 1); alive.splice(lo, 1);
    }
    return cur.length === 0;
}

/* Susun ulang sisa tile ke grid datar (fallback geometri mati). */
function repack(n) {
    const per = 12, R = Math.ceil(n / per), out = [];
    for (let i = 0; i < n; i++) {
        const ri = Math.floor(i / per), ci = i % per, m = Math.min(per, n - ri * per);
        out.push({ col: 10 - (m - 1) + 2 * ci, row: 4 - (R - 1) + 2 * ri, layer: 0 });
    }
    return out;
}

function dealTries(rand, positions, poolFn, tries) {
    for (let k = 0; k < tries; k++) {
        const d = dealSolvable(rand, positions, poolFn());
        if (d && verifySolution(d.tiles, d.solution)) return d;
    }
    return null;
}

function makeTiles(rand, positions) {
    const posList = positions && positions.length ? positions : getLevel(1).layout;
    const pairCount = posList.length / 2;
    let d = dealTries(rand, posList, () => freshPool(rand, pairCount), 80);
    if (!d) d = dealTries(rand, repack(posList.length), () => freshPool(rand, pairCount), 40);
    if (!d) {
        const safe = repack(Math.max(12, posList.length - (posList.length % 2)));
        d = dealTries(rand, safe, () => freshPool(rand, safe.length / 2), 120);
    }
    if (!d) {
        // absolute fallback: flat 4x3
        const safe = repack(12);
        d = dealTries(rand, safe, () => freshPool(rand, 6), 200);
    }
    return d.tiles.map((t, i) => ({ ...t, id: "t" + i }));
}

function reshuffleTiles(rand, tiles) {
    const pos = tiles.map((t) => ({ col: t.col, row: t.row, layer: t.layer }));
    let d = dealTries(rand, pos, () => poolFrom(tiles, rand), 60);
    if (!d) d = dealTries(rand, repack(tiles.length), () => poolFrom(tiles, rand), 40);
    if (!d) return null;
    return d.tiles.map((t, i) => ({ ...t, id: tiles[i].id }));
}

/* Simbol minimalis: dot (pip) & bamboo (batang); angka sudut = nilai poin pasangan. */
const SYMS = (() => {
    const P = {
        1: [[23, 28]], 2: [[23, 15], [23, 41]], 3: [[13, 15], [23, 28], [33, 41]],
        4: [[13, 15], [33, 15], [13, 41], [33, 41]],
        5: [[13, 15], [33, 15], [23, 28], [13, 41], [33, 41]],
        6: [[13, 15], [33, 15], [13, 28], [33, 28], [13, 41], [33, 41]],
        7: [[13, 15], [33, 15], [13, 28], [23, 28], [33, 28], [13, 41], [33, 41]],
        8: [[13, 11], [33, 11], [13, 22], [33, 22], [13, 34], [33, 34], [13, 45], [33, 45]],
        9: [[13, 15], [23, 15], [33, 15], [13, 28], [23, 28], [33, 28], [13, 41], [23, 41], [33, 41]],
    };
    const B = {
        1: [[23, 28]], 2: [[23, 15], [23, 41]], 3: [[23, 15], [13, 41], [33, 41]],
        4: [[13, 15], [33, 15], [13, 41], [33, 41]],
        5: [[13, 15], [33, 15], [23, 28], [13, 41], [33, 41]],
        6: [[13, 15], [23, 15], [33, 15], [13, 41], [23, 41], [33, 41]],
        7: [[23, 12], [13, 28], [23, 28], [33, 28], [13, 44], [23, 44], [33, 44]],
        8: [[13, 11], [33, 11], [13, 23], [33, 23], [13, 35], [33, 35], [13, 47], [33, 47]],
        9: [[13, 15], [23, 15], [33, 15], [13, 28], [23, 28], [33, 28], [13, 41], [23, 41], [33, 41]],
    };
    const out = [];
    for (let s = 0; s < MAX_SYM; s++) {
        const dot = s < 9, n = (s % 9) + 1, col = dot ? "#4f46e5" : "#059669";
        let g = '<text x="4" y="10" font-size="7.5" font-weight="700" fill="' + col + '">' + n + "</text>";
        if (dot) {
            const r = n === 1 ? 8 : n >= 8 ? 3.6 : 4.2;
            g += P[n].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + col + '"/>').join("");
        } else {
            const h = n === 1 ? 20 : n <= 4 ? 13 : n === 6 ? 13 : n >= 8 ? 9 : n === 5 ? 12 : 10;
            const w = n === 1 ? 6 : 5;
            g += B[n].map(([x, y]) => '<rect x="' + (x - w / 2) + '" y="' + (y - h / 2) + '" width="' + w + '" height="' + h + '" rx="2" fill="' + col + '"/>').join("");
        }
        out.push(g);
    }
    return out;
})();

function tileSVG(t, x, y, cls) {
    return '<g class="tile ' + cls + '" data-id="' + t.id + '" transform="translate(' + x + "," + y + ')"><g class="fx">' +
        '<rect x="3" y="4" width="' + TW + '" height="' + TH + '" rx="6" fill="#cbd5e1"/>' +
        '<rect class="face" width="' + TW + '" height="' + TH + '" rx="6"/>' +
        SYMS[t.sym] + "</g></g>";
}

function fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + ":" + String(s).padStart(2, "0");
}

/* ================= mount ================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"mahjong"), GAME_CSS);
    const { onExit = () => {}, category = META.category } = context;
    const rand = Math.random;

    let progress = loadProgress();
    let levelNum = Math.max(1, progress.unlocked || 1);
    let levelDef = getLevel(levelNum);
    let state = null;
    let best = progress.bestScore || 0;

    let seenEv = 0, hintIds = [], pendingShake = [], cursorId = null;
    let alive = true, helpOpen = true, cheatsOpen = false, paused = false;
    let timeSec = 0, timerId = null, pauseStart = 0;
    const timers = new Map();
    let deferred = [], seq = 0;
    let pausedOffset = 0, pausePerfStart = 0;
    const perfNow = () => performance.now() - pausedOffset;

    const $ = (s) => root.querySelector(s);

    const kitUI = createGameShell(root, {
        prefix: "mjx",
        boardClass: "mjx-panel",
        category,
        hud: {
            keys: { level: "level", time: "time", moves: "moves" },
            values: { score: 0, best, level: levelNum, time: "0:00", moves: 0 },
        },
        info: [
            { key: "levelName", label: "LEVEL" },
            { key: "left", label: "TILE" },
            { key: "pairs", label: "PAIR" },
            { key: "status", label: "STATUS" },
        ],
        controls: [
            { label: "Hint", icon: "sparkles", attrs: ' data-act="hint"' },
            { label: "Kocok", icon: "repeat", attrs: ' data-act="shuffle"' },
        ],
        board: {
            type: "builder",
            build(board) {
                board.insertAdjacentHTML("beforeend",
                    '<svg class="mjx-board" data-svg viewBox="0 0 540 312" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Papan mahjong">' +
                    '<g data-gtiles></g><g data-gghost></g></svg>');
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close",
                closeAction: "help-close",
                sections: [
                    { title: "Desktop", items: [
                        "Klik dua tile bebas dengan simbol sama untuk mengambil pasangannya.",
                        '<span class="gui-kbd">← ↑ → ↓</span> pindah kursor, <span class="gui-kbd">Enter</span> pilih tile.',
                        '<span class="gui-kbd">H</span> bantuan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">R</span> ulang',
                        '<span class="gui-kbd">I</span> hint · <span class="gui-kbd">S</span> kocok · <span class="gui-kbd">Esc</span> tutup panel',
                    ] },
                    { title: "Mobile", items: [
                        "Tap tile bebas untuk memilih pasangan.",
                        "Gunakan pad arah di bawah papan untuk navigasi kursor.",
                        "Tombol Help, Cheats, Pause, Restart, dan Exit ada di bar atas.",
                    ] },
                    { title: "Aturan", items: [
                        "Tile bebas jika tidak tertutup tile di layer atas dan sisi kiri atau kanannya terbuka.",
                        "Pasangan yang cocok memberi poin sesuai angka tile (1-9).",
                        "Bersihkan semua tile untuk menang dan lanjut ke level berikutnya.",
                        "100 level handcrafted, lalu level 101+ endless yang terus digenerate. Hint dan kocok terbatas.",
                        "Jika tidak ada pasangan tersedia, papan otomatis diacak ulang.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it",
                primaryAction: "help-close",
            },
            cheats: {
                title: "Cheats",
                closeLabel: "Close",
                closeAction: "cheat-close",
                toggles: [
                    { key: "cheat", value: "infinite", label: "Hint & kocok tak terbatas" },
                    { key: "cheat", value: "reveal", label: "Sorot semua pasangan" },
                ],
                cardActions: [
                    { key: "cheatact", value: "sweep", label: "Sapu bersih papan" },
                ],
            },
            pause: {
                title: "Paused",
                primary: "Resume",
                primaryAction: "resume",
            },
            over: {
                title: '<span data-ovtitle>Board Clear!</span>',
                stats: [
                    { label: "Level", key: "level" },
                    { label: "Score", key: "score" },
                    { label: "Best", key: "best" },
                    { label: "Moves", key: "moves" },
                    { label: "Time", key: "time" },
                ],
                note: '<span data-ovnote>Tekan R untuk ulang</span>',
                primary: "Lanjut",
                primaryAction: "next",
                actions: [
                    { label: "Ulang level", attrs: ' data-act="retry"' },
                    { label: "Keluar", attrs: ' data-exit' },
                ],
            },
        },
        pad: {
            build(padEl) {
                padEl.insertAdjacentHTML("beforeend",
                    '<div class="gui-dpad">' +
                    `<button class="gui-key" type="button" data-pad="u" aria-label="Atas">${iconSVG("arrowUp", { size: 18 })}</button>` +
                    `<button class="gui-key" type="button" data-pad="l" aria-label="Kiri">${iconSVG("arrowLeft", { size: 18 })}</button>` +
                    `<button class="gui-key" type="button" data-pad="r" aria-label="Kanan">${iconSVG("arrowRight", { size: 18 })}</button>` +
                    `<button class="gui-key" type="button" data-pad="d" aria-label="Bawah">${iconSVG("arrowDown", { size: 18 })}</button>` +
                    '</div>' +
                    '<div class="gui-acts">' +
                    `<button class="gui-key spec" type="button" data-pad="ok" aria-label="Pilih">${iconSVG("check", { size: 20 })}</button>` +
                    '</div>');
            },
        },
    });

    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");

    const svg = $("[data-svg]"), gTiles = $("[data-gtiles]"), gGhost = $("[data-gghost]");
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheats: $('[data-ov="cheats"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTitle = $("[data-ovtitle]");

    /* ---------- timer ---------- */
    function stopClock() {
        if (timerId) { clearInterval(timerId); timerId = null; }
    }
    function startClock() {
        stopClock();
        timerId = setInterval(() => {
            if (!alive || paused || helpOpen || cheatsOpen || !state || state.status !== "play") return;
            timeSec += 1;
            syncHud();
        }, 1000);
    }

    /* ---------- deferred timers (pause-aware) ---------- */
    function clearT(key) {
        const rec = timers.get(key);
        if (rec) { clearTimeout(rec.id); timers.delete(key); }
        deferred = deferred.filter((t) => t.key !== key);
    }
    function setT(key, fn, ms) {
        clearT(key);
        if (paused) { deferred.push({ key, fn, wait: Math.max(0, ms) }); return key; }
        const id = setTimeout(() => {
            timers.delete(key);
            if (alive && !paused) fn();
        }, ms);
        timers.set(key, { id, due: Date.now() + ms, fn });
        return key;
    }
    function later(fn, ms) { return setT("t" + (++seq), fn, ms); }
    function pauseTimers() {
        const now = Date.now();
        for (const [key, rec] of timers) {
            clearTimeout(rec.id);
            deferred.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        timers.clear();
    }
    function resumeTimers() {
        const queue = deferred;
        deferred = [];
        for (const t of queue) setT(t.key, t.fn, t.wait);
    }

    /* ---------- state ---------- */
    function freshState() {
        return {
            tiles: makeTiles(rand, levelDef.layout),
            score: 0,
            hints: 3,
            shuffles: 2,
            moves: 0,
            sel: null,
            status: "play",
            cheats: { infinite: false, reveal: false },
            ev: { n: 0, type: "start", ids: [] },
        };
    }

    function pushEv(type, ids = []) {
        state.ev = { n: state.ev.n + 1, type, ids };
    }

    function persistProgress() {
        progress.bestScore = Math.max(progress.bestScore || 0, best || 0, state ? state.score || 0 : 0);
        progress.bestLevel = Math.max(progress.bestLevel || 1, levelNum || 1);
        progress.unlocked = Math.max(progress.unlocked || 1, 1);
        saveProgress(progress);
    }

    function endGame(cleared) {
        state.status = "over";
        state.sel = null;
        if (state.score > best) best = state.score;
        progress.bestScore = Math.max(progress.bestScore || 0, best);
        if (cleared) {
            progress.unlocked = Math.max(progress.unlocked || 1, levelNum + 1);
            progress.bestLevel = Math.max(progress.bestLevel || 1, levelNum);
        }
        saveProgress(progress);
        pushEv(cleared ? "clear" : "over");
    }

    /* Papan buntu: kocok simbol; geometri mati: susun ulang. Selalu bisa lanjut. */
    function rescue() {
        if (!state.tiles.length) { endGame(true); return; }
        if (findPair(state.tiles)) return;
        const nt = reshuffleTiles(rand, state.tiles);
        if (!nt) { endGame(false); return; }
        state.tiles = nt;
        state.sel = null;
        pushEv("rescue");
    }

    function pickHint() {
        const ps = allPairs(state.tiles);
        if (!ps.length) return null;
        if (state.sel != null) {
            const si = state.tiles.findIndex((t) => t.id === state.sel);
            const hit = ps.find(([a, b]) => a === si || b === si);
            if (hit) return hit.map((k) => state.tiles[k].id);
        }
        let bestP = ps[0], bv = -1;
        for (const p of ps) {
            const v = (state.tiles[p[0]].sym % 9) + 1;
            if (v > bv) { bv = v; bestP = p; }
        }
        return bestP.map((k) => state.tiles[k].id);
    }

    /* ---------- actions ---------- */
    function publish() { render(); }

    function startLevel(n, keepHelp) {
        levelNum = Math.max(1, n | 0);
        levelDef = getLevel(levelNum);
        state = freshState();
        timeSec = 0;
        hintIds = [];
        cursorId = null;
        seenEv = 0;
        paused = false;
        cheatsOpen = false;
        if (!keepHelp) helpOpen = false;
        stopClock();
        startClock();
        publish();
    }

    function doRestart() {
        startLevel(levelNum, true);
    }

    function nextLevel() {
        if (!state) return;
        if (state.status === "play") return;
        const cleared = state.tiles.length === 0;
        if (cleared) startLevel(levelNum + 1, true);
        else startLevel(levelNum, true);
    }

    function doPick(id) {
        if (!state || state.status !== "play") return;
        const i = state.tiles.findIndex((t) => t.id === id);
        if (i < 0) return;
        if (!isFree(state.tiles, i)) { pushEv("blocked", [id]); publish(); return; }
        if (state.sel === id) { state.sel = null; pushEv("deselect", [id]); publish(); return; }
        if (state.sel == null) { state.sel = id; pushEv("select", [id]); publish(); return; }

        const j = state.tiles.findIndex((t) => t.id === state.sel);
        if (j >= 0 && state.tiles[j].sym === state.tiles[i].sym && isFree(state.tiles, j)) {
            const val = (state.tiles[i].sym % 9) + 1;
            const ids = [state.sel, id];
            state.tiles = state.tiles.filter((t) => t.id !== state.sel && t.id !== id);
            state.score += val;
            state.moves += 1;
            state.sel = null;
            pushEv("match", ids);
            rescue();
        } else {
            pushEv("miss", [state.sel, id]);
            state.sel = null;
            state.moves += 1;
        }
        publish();
    }

    function doHint() {
        if (!state || state.status !== "play") return;
        const inf = state.cheats.infinite;
        if (!inf && state.hints <= 0) return;
        const p = pickHint();
        if (!p) return;
        if (!inf) state.hints -= 1;
        pushEv("hint", p);
        publish();
    }

    function doShuffle() {
        if (!state || state.status !== "play" || state.tiles.length < 2) return;
        const inf = state.cheats.infinite;
        if (!inf && state.shuffles <= 0) return;
        const nt = reshuffleTiles(rand, state.tiles);
        if (!nt) return;
        if (!inf) state.shuffles -= 1;
        state.tiles = nt;
        state.sel = null;
        pushEv("shuffle");
        publish();
    }

    function doCheat(key, value) {
        if (!state) return;
        if (key === "infinite" || key === "reveal") {
            state.cheats[key] = Boolean(value);
            pushEv("cheat");
            publish();
            return;
        }
        if (key === "sweep" && state.status === "play") {
            const pts = state.tiles.reduce((s, t) => s + (t.sym % 9) + 1, 0) / 2;
            state.score += pts;
            state.moves += Math.ceil(state.tiles.length / 2);
            state.tiles = [];
            endGame(true);
            publish();
        }
    }

    /* ---------- render ---------- */
    function onEvent(ev) {
        if (ev.type === "match") {
            hintIds = [];
            for (const id of ev.ids) {
                const node = gTiles.querySelector('[data-id="' + id + '"]');
                if (node) {
                    const g = node.cloneNode(true);
                    g.removeAttribute("data-id");
                    g.setAttribute("class", "tile ghost");
                    gGhost.appendChild(g);
                    later(() => g.remove(), 320);
                }
            }
        } else if (ev.type === "miss" || ev.type === "blocked") {
            pendingShake = ev.ids.slice();
        } else if (ev.type === "hint") {
            hintIds = ev.ids.slice();
            clearT("hint");
            setT("hint", () => { hintIds = []; render(); }, 2100);
        } else if (ev.type === "shuffle" || ev.type === "rescue") {
            hintIds = [];
        }
    }

    function drawBoard(play) {
        const ts = state.tiles;
        if (!ts.length) { gTiles.innerHTML = ""; return; }
        const free = new Set(freeIdx(ts));
        const revSet = new Set();
        if (state.cheats.reveal)
            for (const [a, b] of allPairs(ts)) { revSet.add(a); revSet.add(b); }
        const selI = state.sel == null ? -1 : ts.findIndex((t) => t.id === state.sel);
        if (cursorId == null || !ts.some((t, i) => t.id === cursorId && free.has(i)))
            cursorId = free.size ? ts[[...free][0]].id : null;
        const order = ts.map((_, i) => i).sort((a, b) =>
            ts[a].layer - ts[b].layer || ts[a].row - ts[b].row || ts[a].col - ts[b].col);
        let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
        const parts = [];
        for (const i of order) {
            const t = ts[i];
            const x = PX + t.col * HW - t.layer * LX, y = PY + t.row * HH - t.layer * LY;
            minX = Math.min(minX, x); minY = Math.min(minY, y);
            maxX = Math.max(maxX, x + TW + 4); maxY = Math.max(maxY, y + TH + 5);
            const isF = free.has(i);
            const cls = [
                isF ? "free" : "locked",
                i === selI ? "sel" : "",
                hintIds.includes(t.id) ? "hint" : "",
                revSet.has(i) && i !== selI ? "rev" : "",
                play && isF && i !== selI && t.id === cursorId ? "cursor" : "",
            ].filter(Boolean).join(" ");
            parts.push(tileSVG(t, x, y, cls));
        }
        gTiles.innerHTML = parts.join("");
        svg.setAttribute("viewBox", (minX - 10) + " " + (minY - 10) + " " + (maxX - minX + 20) + " " + (maxY - minY + 20));
    }

    function syncHud() {
        if (!state) return;
        const pairs = allPairs(state.tiles).length;
        const endless = levelNum > CAMPAIGN_LEVELS;
        kitUI.setChip("level", endless ? `E${levelNum - CAMPAIGN_LEVELS}` : levelNum);
        kitUI.setChip("score", state.score);
        kitUI.setChip("best", best);
        kitUI.setChip("time", fmtTime(timeSec));
        kitUI.setChip("moves", state.moves);
        kitUI.setChip("levelName", endless ? `Endless ${levelNum - CAMPAIGN_LEVELS}` : `${levelNum} / ${CAMPAIGN_LEVELS}`);
        kitUI.setChip("left", state.tiles.length);
        kitUI.setChip("pairs", pairs);
        kitUI.setChip("status", state.status !== "play" ? (state.tiles.length ? "Selesai" : "Bersih") : paused ? "Dijeda" : "Main");

        const inf = state.cheats.infinite;
        const blocked = helpOpen || cheatsOpen || paused || state.status !== "play";
        const hintBtn = root.querySelector('[data-act="hint"]');
        const shufBtn = root.querySelector('[data-act="shuffle"]');
        if (hintBtn) {
            const lbl = hintBtn.querySelector(".gui-btn-label");
            if (lbl) lbl.textContent = inf ? "Hint ∞" : `Hint ${state.hints}`;
            hintBtn.disabled = blocked || (!inf && state.hints <= 0) || !pairs;
        }
        if (shufBtn) {
            const lbl = shufBtn.querySelector(".gui-btn-label");
            if (lbl) lbl.textContent = inf ? "Kocok ∞" : `Kocok ${state.shuffles}`;
            shufBtn.disabled = blocked || (!inf && state.shuffles <= 0) || state.tiles.length < 2;
        }

        root.querySelectorAll('[data-cheat]').forEach((c) => {
            const on = Boolean(state.cheats[c.dataset.cheat]);
            c.classList.toggle("on", on);
            const em = c.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    function render() {
        if (!state) return;
        const ev = state.ev;
        if (ev.n < seenEv) { seenEv = 0; hintIds = []; }
        if (ev.n > seenEv) { seenEv = ev.n; onEvent(ev); }

        const play = state.status === "play";
        drawBoard(play);
        syncHud();
        syncUI();

        if (!play) {
            const cleared = state.tiles.length === 0;
            const endless = levelNum > CAMPAIGN_LEVELS;
            if (ovTitle) ovTitle.textContent = cleared ? (levelNum === CAMPAIGN_LEVELS ? "Campaign Complete!" : "Level Clear!") : "Level Failed";
            kitUI.setChip("score", state.score);
            const outLevel = root.querySelector('[data-out="level"]');
            const outScore = root.querySelector('[data-out="score"]');
            const outBest = root.querySelector('[data-out="best"]');
            const outMoves = root.querySelector('[data-out="moves"]');
            const outTime = root.querySelector('[data-out="time"]');
            const ovNote = root.querySelector('[data-ovnote]');
            const nextBtn = root.querySelector('[data-ui-action="next"], [data-act="next"], [data-next]');
            if (outLevel) outLevel.textContent = endless ? `Endless ${levelNum - CAMPAIGN_LEVELS}` : String(levelNum);
            if (outScore) outScore.textContent = String(state.score);
            if (outBest) outBest.textContent = String(best);
            if (outMoves) outMoves.textContent = String(state.moves);
            if (outTime) outTime.textContent = fmtTime(timeSec);
            if (nextBtn) nextBtn.textContent = cleared ? (levelNum === CAMPAIGN_LEVELS ? "Mulai Endless" : "Level Berikutnya") : "Coba Lagi";
            if (ovNote) {
                if (cleared && levelNum === CAMPAIGN_LEVELS) ovNote.textContent = "100 level handcrafted selesai! Level 101+ akan digenerate tanpa batas.";
                else if (cleared && endless) ovNote.textContent = `Endless level ${levelNum - CAMPAIGN_LEVELS} selesai. Generator akan membuat layout berikutnya.`;
                else if (cleared) ovNote.textContent = `${levelDef.name} selesai. Siap untuk level ${levelNum + 1}.`;
                else ovNote.textContent = "Tidak ada langkah tersisa. Coba ulang level ini.";
            }
        }

        if (pendingShake.length) {
            pendingShake.forEach((id) => {
                const node = gTiles.querySelector('[data-id="' + id + '"]');
                if (node) { node.classList.add("shake"); later(() => node.classList.remove("shake"), 320); }
            });
            pendingShake = [];
        }
    }

    function syncUI() {
        const resultOpen = Boolean(state && state.status !== "play");
        ov.over.hidden = !resultOpen || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheats.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        kitUI.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        if (!state || state.status !== "play") return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        render();
    }
    function togglePause(on) {
        if (!state || state.status !== "play") return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) { pausePerfStart = performance.now(); pauseTimers(); }
        else {
            if (pausePerfStart) pausedOffset += performance.now() - pausePerfStart;
            pausePerfStart = 0;
            resumeTimers();
        }
        render();
    }

    /* ---------- input ---------- */
    function moveCursor(dir) {
        if (!state || !state.tiles.length) return;
        const ts = state.tiles, fr = freeIdx(ts);
        if (!fr.length) return;
        const cx = (t) => PX + t.col * HW - t.layer * LX + TW / 2;
        const cy = (t) => PY + t.row * HH - t.layer * LY + TH / 2;
        const cur = ts.findIndex((t) => t.id === cursorId);
        if (cur < 0 || !fr.includes(cur)) { cursorId = ts[fr[0]].id; render(); return; }
        const a = ts[cur];
        let bestI = -1, bs = Infinity;
        for (const i of fr) {
            if (i === cur) continue;
            const dx = cx(ts[i]) - cx(a), dy = cy(ts[i]) - cy(a);
            let along, perp;
            if (dir === "left") { along = -dx; perp = Math.abs(dy); }
            else if (dir === "right") { along = dx; perp = Math.abs(dy); }
            else if (dir === "up") { along = -dy; perp = Math.abs(dx); }
            else { along = dy; perp = Math.abs(dx); }
            if (along <= 4) continue;
            const s = along + 2 * perp;
            if (s < bs) { bs = s; bestI = i; }
        }
        if (bestI >= 0) { cursorId = ts[bestI].id; render(); }
    }

    function pickCursor() {
        if (!state || state.status !== "play" || cursorId == null) return;
        doPick(cursorId);
    }

    function handleClick(e) {
        const t = e.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest('[data-ui-action="help"]') || t.closest("[data-help]")) { toggleHelp(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); root.focus({ preventScroll: true }); return; }
        if (t.closest('[data-ui-action="cheats"]') || t.closest("[data-cheats]")) { toggleCheats(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); root.focus({ preventScroll: true }); return; }
        if (t.closest('[data-ui-action="pause"]') || t.closest("[data-pause]")) { togglePause(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-resume]")) { togglePause(false); root.focus({ preventScroll: true }); return; }
        if (t.closest('[data-ui-action="restart"]') || t.closest("[data-restart]")) {
            if (paused) togglePause(false);
            doRestart();
            root.focus({ preventScroll: true });
            return;
        }
        if (t.closest('[data-ui-action="next"]') || t.closest("[data-next]")) {
            nextLevel();
            root.focus({ preventScroll: true });
            return;
        }

        const cheatAct = t.closest("[data-cheatact]");
        if (cheatAct) { doCheat(cheatAct.dataset.cheatact, true); toggleCheats(false); root.focus({ preventScroll: true }); return; }

        const cheatTog = t.closest("[data-cheat]");
        if (cheatTog) { doCheat(cheatTog.dataset.cheat, !state.cheats[cheatTog.dataset.cheat]); return; }

        const pad = t.closest("[data-pad]");
        if (pad && !helpOpen && !cheatsOpen && !paused) {
            const a = pad.dataset.pad;
            if (a === "up" || a === "down" || a === "left" || a === "right") moveCursor(a);
            else if (a === "ok") pickCursor();
            return;
        }

        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "hint" && !act.disabled) doHint();
            else if (a === "shuffle" && !act.disabled) doShuffle();
            else if (a === "retry") { startLevel(levelNum, true); root.focus({ preventScroll: true }); }
            else if (a === "next") { nextLevel(); root.focus({ preventScroll: true }); }
            return;
        }

        if (helpOpen || cheatsOpen || paused) return;
        const tile = t.closest(".tile");
        if (tile && tile.dataset.id && state && state.status === "play") {
            const id = tile.dataset.id;
            const i = state.tiles.findIndex((tt) => tt.id === id);
            if (i < 0) return;
            if (!isFree(state.tiles, i)) {
                tile.classList.add("shake");
                later(() => tile.classList.remove("shake"), 320);
                return;
            }
            cursorId = id;
            doPick(id);
        }
    }

    function onKey(e) {
        if (!alive || !root.isConnected || !state) return;
        const k = e.key, code = e.code || "", kk = k.length === 1 ? k.toLowerCase() : k;
        const tag = (e.target && e.target.tagName) || "";
        if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;

        if (code === "KeyH" || k === "?" || kk === "h") { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC" || kk === "c") { if (!e.repeat && !helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP" || kk === "p") { if (!e.repeat && !helpOpen && !cheatsOpen) togglePause(); e.preventDefault(); return; }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (state.sel != null) { state.sel = null; render(); }
            e.preventDefault(); return;
        }
        if (code === "KeyR" || kk === "r") {
            if (!e.repeat && !helpOpen && !cheatsOpen) {
                if (paused) togglePause(false);
                doRestart();
            }
            e.preventDefault(); return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (helpOpen || cheatsOpen || paused) { e.preventDefault(); return; }
        if (code === "KeyI" || kk === "i") { if (!e.repeat) { const b = root.querySelector('[data-act="hint"]'); if (b && !b.disabled) doHint(); } e.preventDefault(); return; }
        if (code === "KeyS" || kk === "s") { if (!e.repeat) { const b = root.querySelector('[data-act="shuffle"]'); if (b && !b.disabled) doShuffle(); } e.preventDefault(); return; }
        if (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight") {
            e.preventDefault(); moveCursor(k.slice(5).toLowerCase()); return;
        }
        if (k === "Enter" || k === " ") { e.preventDefault(); pickCursor(); }
    }

    /* ---------- init ---------- */
    root.tabIndex = 0;
    root.addEventListener("click", handleClick);
    root.addEventListener("keydown", onKey);

    state = freshState();
    startClock();
    publish();
    root.focus({ preventScroll: true });

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"mahjong"));
            alive = false;
            stopClock();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("keydown", onKey);
            for (const rec of timers.values()) clearTimeout(rec.id);
            timers.clear();
            deferred = [];
        },
    };
}
