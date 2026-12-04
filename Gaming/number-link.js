/*
 * Number Link — logic puzzle (PRD v1.0 MVP)
 * Single-player. 100 level campaign handcrafted terverifikasi solvable + endless 101+ generator.
 * Jalankan: node tools/build-games-manifest.mjs
 */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- number-link (.nl-) ---- */
.nl-board{position:relative}
.nl{--bg:#0b1220;--panel:#111a2e;--cell:#1a2440;--grid:#3b4a6b;--text:#e8edf7;--mut:#93a1bd;--line:#26324e;--disc:#0b1220;--block:#05070d;--blockline:#31405f;--accent:#6366f1}
.nl.game-fill > .nl-board{flex:1 1 auto;min-height:0;aspect-ratio:auto;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;width:100%;padding:10px;border:1px solid var(--line);border-radius:16px;background:var(--panel);overflow:hidden;gap:10px}
.nl.game-fill > .nl-board.nl-menu{overflow:auto}
.nl-stage{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;width:100%;overflow:hidden}
.nl-stage.nl-stage-menu{align-items:flex-start;justify-content:flex-start;overflow:auto}
.nl-stage.nl-stage-game{overflow:hidden}
.nl .nl-board > .nl-stage > svg.nl-board,.nl .nl-stage > svg.nl-board{display:block;max-width:100%;max-height:100%;touch-action:none;cursor:pointer}
.nl .nl-stage > svg.nl-board.nl-shake{animation:nl-shake .22s}
.nl-controls{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center}
.nl-controls[hidden]{display:none!important}
.nl-solwrap:empty{display:none}
.nl-sol-banner{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid #fbbf2444;background:#fbbf2414;color:var(--text);border-radius:12px;font-size:.85rem}
.nl-sol-banner .gui-btn{margin-left:auto}
.nl [data-board] .gui-board-top{z-index:3}
.nl [data-board] .gui-ov,.nl [data-board] .nl-overlay{z-index:4}
.nl.game-fill > .nl-board{padding-top:58px;min-height:320px}
.nl-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(2,6,23,.55);backdrop-filter:blur(2px);z-index:4}
.nl-overlay[hidden]{display:none!important}
.nl-modal{width:min(560px,100%);max-height:min(100%,560px);overflow:auto;border:1px solid var(--line);border-radius:16px;background:var(--panel);color:var(--text);box-shadow:0 20px 40px rgba(0,0,0,.35)}
.nl-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line)}
.nl-head h3{margin:0;font-size:1.05rem}
.nl-body{padding:14px 16px;display:grid;gap:10px}
.nl-foot{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:flex-end;padding:12px 16px;border-top:1px solid var(--line)}
.nl-sub{margin:0;color:var(--mut);font-size:.9rem;line-height:1.5}
.nl-note{font-size:.78rem;color:var(--mut);margin-right:auto}
.nl-btn{appearance:none;border:1px solid var(--accent);background:var(--accent);color:#fff;border-radius:10px;padding:9px 14px;font:inherit;font-weight:700;cursor:pointer}
.nl-btn:hover{filter:brightness(1.05)}
.nl-btn.nl-ghost{background:transparent;color:var(--text);border-color:var(--line)}
.nl-btn.nl-warn{background:#b45309;border-color:#b45309;color:#fff}
.nl-icon-btn{appearance:none;border:1px solid var(--line);background:transparent;color:var(--text);width:36px;height:36px;border-radius:10px;cursor:pointer;font:inherit}
.nl-linkbtn{appearance:none;border:0;background:none;color:var(--accent);font:inherit;cursor:pointer;text-decoration:underline;padding:4px}
.nl-home{width:100%;max-width:520px;margin:0 auto;display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding:18px 8px}
.nl-home-logo{width:88px;height:88px}
.nl-home h3{margin:0;font-size:1.6rem}
.nl-home-stars{font-weight:700;color:#fbbf24}
.nl-home-btns{display:grid;gap:8px;width:min(320px,100%)}
.nl-lv-head{display:flex;align-items:center;gap:10px;width:100%;margin-bottom:12px}
.nl-lv-head h3{margin:0;flex:1;font-size:1.1rem}
.nl-tier-title{width:100%;margin:14px 0 8px;font-size:.78rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--mut)}
.nl-tier-title.nl-tier-easy{color:#4ade80}
.nl-tier-title.nl-tier-medium{color:#fbbf24}
.nl-tier-title.nl-tier-hard{color:#f87171}
.nl-tiles{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;width:100%;}
.nl-tile{appearance:none;border:1px solid var(--line);background:var(--cell);color:var(--text);border-radius:12px;min-height:56px;padding:6px 2px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;}
.nl-tile:not(:disabled):hover{border-color:var(--accent);}
.nl-tile:disabled{opacity:.4;cursor:default;}
.nl-tile-num{font-weight:800;font-size:1.05rem;line-height:1;}
.nl-tile-stars{font-size:.6rem;letter-spacing:1px;color:#fbbf24;}
.nl-tile-stars .off{color:var(--grid);}
.nl-tile.nl-done{border-color:#fbbf2466;}
.nl-tut-list{display:grid;gap:10px}
.nl-tut-list > div{display:flex;gap:10px;align-items:flex-start;line-height:1.45;font-size:.92rem}
.nl-tut-list .ic{width:28px;flex:0 0 28px;text-align:center}
.nl-cheats{display:grid;gap:8px}
.nl-stars-big{display:flex;justify-content:center;gap:6px;padding:16px 16px 0;font-size:2rem;color:var(--grid)}
.nl-stars-big .on{color:#fbbf24}
.nl-win-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.nl-win-stats span{display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 6px;border:1px solid var(--line);border-radius:10px;font-size:.75rem;color:var(--mut)}
.nl-win-stats b{font-size:1rem;color:var(--text)}
.nl-switch{appearance:none;border:1px solid var(--line);background:var(--cell);color:var(--text);border-radius:999px;padding:6px 12px;font:inherit;font-weight:700;cursor:pointer;min-width:72px}
.nl-switch.on{background:var(--accent);border-color:var(--accent);color:#fff}
@keyframes nl-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}50%{transform:translateX(5px)}75%{transform:translateX(-3px)}}
svg.nl-board{display:block;width:100%;height:auto;touch-action:none;cursor:pointer;}
svg.nl-board .nl-cell{fill:var(--cell);stroke:var(--grid);stroke-width:2;stroke-dasharray:1 7;stroke-linecap:round;}
svg.nl-board .nl-blocked{fill:var(--block);stroke:var(--blockline);stroke-dasharray:none;}
svg.nl-board .nl-path{fill:none;stroke-width:30;stroke-linecap:round;stroke-linejoin:round;opacity:.8;transition:opacity .12s;}
svg.nl-board .nl-path.nl-active{stroke-width:34;opacity:1;}
svg.nl-board .nl-end circle{fill-opacity:.16;transition:fill-opacity .18s;}
svg.nl-board .nl-end text{font-size:46px;font-weight:800;text-anchor:middle;dominant-baseline:central;pointer-events:none;}
svg.nl-board .nl-end.nl-done circle{fill-opacity:1;}
svg.nl-board .nl-end.nl-done text{fill:var(--disc);}
svg.nl-board .nl-end.nl-target circle{animation:nl-pulse 1s ease-in-out infinite;}
@keyframes nl-pulse{0%,100%{fill-opacity:.16}50%{fill-opacity:.45}}
svg.nl-board .nl-flash{fill:#ef4444;opacity:.55;animation:nl-fade .3s forwards;pointer-events:none;}
@keyframes nl-fade{to{opacity:0}}
@keyframes nl-pop{0%{transform:scale(.2);opacity:0}60%{transform:scale(1.25)}100%{transform:scale(1);opacity:1}}
.nl-set-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 2px;border-bottom:1px solid var(--line);font-size:.9rem;}
.nl-set-row:last-of-type{border-bottom:0;}
@media (max-width:640px){
.nl .nl-board{padding:6px}
.nl-tiles{grid-template-columns:repeat(5,1fr);gap:6px}
.nl-win-stats{grid-template-columns:1fr 1fr 1fr}
}
`;


export const META = {
    id: "number-link",
    name: "Number Link",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Tarik garis dari setiap angka ke angka kembarannya. Gerak hanya atas/bawah/kiri/kanan, hindari kotak hitam dan garis lain. Sambungkan semua pasangan untuk menang!",
    bg: ["#818cf8", "#4f46e5"],
    bestKey: "numberLinkTotalStars",
};

/* ================= DATA LEVEL (terverifikasi solvable) =================
 * Format sesuai PRD §7: [row, col] zero-index. "solution" = witness valid,
 * dipakai untuk Petunjuk (FR-10) dan Lihat Solusi. */
const LEVELS = [
    { "id": 1, "size": 5, "difficulty": "easy", "blocked": [], "pairs": [{ "number": 1, "a": [0, 0], "b": [0, 2] }, { "number": 2, "a": [2, 0], "b": [4, 2] }], "solution": { "1": [[0, 0], [0, 1], [0, 2]], "2": [[2, 0], [3, 0], [4, 0], [4, 1], [4, 2]] }, "targetTimeSec": 45 },
    { "id": 2, "size": 5, "difficulty": "easy", "blocked": [[4, 1]], "pairs": [{ "number": 1, "a": [1, 3], "b": [0, 4] }, { "number": 2, "a": [3, 4], "b": [4, 3] }], "solution": { "1": [[1, 3], [0, 3], [0, 4]], "2": [[3, 4], [3, 3], [4, 3]] }, "targetTimeSec": 45 },
    { "id": 3, "size": 5, "difficulty": "easy", "blocked": [[0, 0]], "pairs": [{ "number": 1, "a": [3, 3], "b": [4, 2] }, { "number": 2, "a": [1, 2], "b": [1, 1] }, { "number": 3, "a": [1, 4], "b": [0, 2] }], "solution": { "1": [[3, 3], [4, 3], [4, 2]], "2": [[1, 2], [1, 1]], "3": [[1, 4], [0, 4], [0, 3], [0, 2]] }, "targetTimeSec": 50 },
    { "id": 4, "size": 5, "difficulty": "easy", "blocked": [[3, 0]], "pairs": [{ "number": 1, "a": [2, 0], "b": [3, 1] }, { "number": 2, "a": [1, 4], "b": [3, 4] }, { "number": 3, "a": [1, 3], "b": [4, 3] }], "solution": { "1": [[2, 0], [2, 1], [3, 1]], "2": [[1, 4], [2, 4], [3, 4]], "3": [[1, 3], [2, 3], [3, 3], [4, 3]] }, "targetTimeSec": 55 },
    { "id": 5, "size": 5, "difficulty": "easy", "blocked": [[1, 4], [3, 2]], "pairs": [{ "number": 1, "a": [4, 2], "b": [3, 4] }, { "number": 2, "a": [4, 0], "b": [3, 1] }, { "number": 3, "a": [0, 4], "b": [1, 3] }], "solution": { "1": [[4, 2], [4, 3], [4, 4], [3, 4]], "2": [[4, 0], [4, 1], [3, 1]], "3": [[0, 4], [0, 3], [1, 3]] }, "targetTimeSec": 55 },
    { "id": 6, "size": 5, "difficulty": "easy", "blocked": [[3, 4], [4, 4]], "pairs": [{ "number": 1, "a": [2, 4], "b": [0, 3] }, { "number": 2, "a": [2, 2], "b": [0, 2] }, { "number": 3, "a": [1, 1], "b": [3, 1] }], "solution": { "1": [[2, 4], [1, 4], [1, 3], [0, 3]], "2": [[2, 2], [1, 2], [0, 2]], "3": [[1, 1], [2, 1], [3, 1]] }, "targetTimeSec": 55 },
    { "id": 7, "size": 5, "difficulty": "easy", "blocked": [[0, 1], [2, 0]], "pairs": [{ "number": 1, "a": [4, 4], "b": [3, 3] }, { "number": 2, "a": [1, 2], "b": [0, 3] }, { "number": 3, "a": [2, 3], "b": [3, 4] }, { "number": 4, "a": [4, 0], "b": [2, 1] }], "solution": { "1": [[4, 4], [4, 3], [4, 2], [3, 2], [3, 3]], "2": [[1, 2], [1, 3], [1, 4], [0, 4], [0, 3]], "3": [[2, 3], [2, 4], [3, 4]], "4": [[4, 0], [3, 0], [3, 1], [2, 1]] }, "targetTimeSec": 75 },
    { "id": 8, "size": 5, "difficulty": "easy", "blocked": [[3, 2], [4, 1]], "pairs": [{ "number": 1, "a": [2, 2], "b": [2, 0] }, { "number": 2, "a": [3, 1], "b": [4, 0] }, { "number": 3, "a": [1, 3], "b": [4, 2] }, { "number": 4, "a": [0, 3], "b": [3, 4] }], "solution": { "1": [[2, 2], [2, 1], [2, 0]], "2": [[3, 1], [3, 0], [4, 0]], "3": [[1, 3], [2, 3], [3, 3], [4, 3], [4, 2]], "4": [[0, 3], [0, 4], [1, 4], [2, 4], [3, 4]] }, "targetTimeSec": 75 },
    { "id": 9, "size": 5, "difficulty": "easy", "blocked": [[0, 2], [3, 2]], "pairs": [{ "number": 1, "a": [1, 2], "b": [2, 1] }, { "number": 2, "a": [1, 0], "b": [0, 1] }, { "number": 3, "a": [0, 3], "b": [3, 4] }, { "number": 4, "a": [3, 1], "b": [2, 0] }], "solution": { "1": [[1, 2], [1, 3], [2, 3], [2, 2], [2, 1]], "2": [[1, 0], [0, 0], [0, 1]], "3": [[0, 3], [0, 4], [1, 4], [2, 4], [3, 4]], "4": [[3, 1], [3, 0], [2, 0]] }, "targetTimeSec": 75 },
    { "id": 10, "size": 5, "difficulty": "easy", "blocked": [[0, 0], [2, 1], [4, 3]], "pairs": [{ "number": 1, "a": [3, 3], "b": [0, 4] }, { "number": 2, "a": [4, 0], "b": [1, 0] }, { "number": 3, "a": [1, 3], "b": [0, 1] }, { "number": 4, "a": [1, 1], "b": [2, 2] }], "solution": { "1": [[3, 3], [3, 4], [2, 4], [1, 4], [0, 4]], "2": [[4, 0], [3, 0], [2, 0], [1, 0]], "3": [[1, 3], [0, 3], [0, 2], [0, 1]], "4": [[1, 1], [1, 2], [2, 2]] }, "targetTimeSec": 75 },
    { "id": 11, "size": 6, "difficulty": "medium", "blocked": [[2, 0], [3, 5]], "pairs": [{ "number": 1, "a": [4, 1], "b": [2, 2] }, { "number": 2, "a": [1, 4], "b": [2, 5] }, { "number": 3, "a": [4, 0], "b": [1, 1] }, { "number": 4, "a": [5, 1], "b": [3, 3] }, { "number": 5, "a": [2, 3], "b": [0, 3] }], "solution": { "1": [[4, 1], [4, 2], [3, 2], [2, 2]], "2": [[1, 4], [0, 4], [0, 5], [1, 5], [2, 5]], "3": [[4, 0], [3, 0], [3, 1], [2, 1], [1, 1]], "4": [[5, 1], [5, 2], [5, 3], [4, 3], [3, 3]], "5": [[2, 3], [1, 3], [1, 2], [0, 2], [0, 3]] }, "targetTimeSec": 125 },
    { "id": 12, "size": 6, "difficulty": "medium", "blocked": [[2, 5], [5, 0]], "pairs": [{ "number": 1, "a": [5, 1], "b": [3, 0] }, { "number": 2, "a": [3, 5], "b": [2, 1] }, { "number": 3, "a": [1, 4], "b": [0, 5] }, { "number": 4, "a": [2, 2], "b": [2, 4] }, { "number": 5, "a": [4, 4], "b": [5, 5] }], "solution": { "1": [[5, 1], [4, 1], [4, 0], [3, 0]], "2": [[3, 5], [3, 4], [3, 3], [3, 2], [3, 1], [2, 1]], "3": [[1, 4], [1, 5], [0, 5]], "4": [[2, 2], [1, 2], [1, 3], [2, 3], [2, 4]], "5": [[4, 4], [5, 4], [5, 5]] }, "targetTimeSec": 115 },
    { "id": 13, "size": 6, "difficulty": "medium", "blocked": [[4, 3], [4, 5]], "pairs": [{ "number": 1, "a": [4, 1], "b": [4, 4] }, { "number": 2, "a": [1, 5], "b": [3, 3] }, { "number": 3, "a": [0, 5], "b": [1, 2] }, { "number": 4, "a": [2, 2], "b": [5, 0] }, { "number": 5, "a": [2, 0], "b": [0, 1] }], "solution": { "1": [[4, 1], [5, 1], [5, 2], [5, 3], [5, 4], [4, 4]], "2": [[1, 5], [1, 4], [2, 4], [2, 3], [3, 3]], "3": [[0, 5], [0, 4], [0, 3], [1, 3], [1, 2]], "4": [[2, 2], [2, 1], [3, 1], [3, 0], [4, 0], [5, 0]], "5": [[2, 0], [1, 0], [1, 1], [0, 1]] }, "targetTimeSec": 135 },
    { "id": 14, "size": 6, "difficulty": "medium", "blocked": [[0, 0], [2, 2], [5, 0]], "pairs": [{ "number": 1, "a": [2, 0], "b": [1, 1] }, { "number": 2, "a": [4, 3], "b": [4, 0] }, { "number": 3, "a": [2, 4], "b": [5, 4] }, { "number": 4, "a": [1, 3], "b": [0, 1] }, { "number": 5, "a": [4, 4], "b": [4, 2] }, { "number": 6, "a": [0, 3], "b": [0, 5] }], "solution": { "1": [[2, 0], [3, 0], [3, 1], [2, 1], [1, 1]], "2": [[4, 3], [5, 3], [5, 2], [5, 1], [4, 1], [4, 0]], "3": [[2, 4], [2, 5], [3, 5], [4, 5], [5, 5], [5, 4]], "4": [[1, 3], [1, 2], [0, 2], [0, 1]], "5": [[4, 4], [3, 4], [3, 3], [3, 2], [4, 2]], "6": [[0, 3], [0, 4], [1, 4], [1, 5], [0, 5]] }, "targetTimeSec": 155 },
    { "id": 15, "size": 6, "difficulty": "medium", "blocked": [[3, 0], [5, 0], [5, 3]], "pairs": [{ "number": 1, "a": [4, 3], "b": [5, 4] }, { "number": 2, "a": [4, 0], "b": [2, 2] }, { "number": 3, "a": [1, 4], "b": [0, 5] }, { "number": 4, "a": [2, 3], "b": [0, 3] }, { "number": 5, "a": [2, 1], "b": [1, 0] }, { "number": 6, "a": [2, 4], "b": [4, 5] }], "solution": { "1": [[4, 3], [3, 3], [3, 4], [4, 4], [5, 4]], "2": [[4, 0], [4, 1], [3, 1], [3, 2], [2, 2]], "3": [[1, 4], [0, 4], [0, 5]], "4": [[2, 3], [1, 3], [1, 2], [0, 2], [0, 3]], "5": [[2, 1], [1, 1], [0, 1], [0, 0], [1, 0]], "6": [[2, 4], [2, 5], [3, 5], [4, 5]] }, "targetTimeSec": 140 },
    { "id": 16, "size": 6, "difficulty": "medium", "blocked": [[0, 1], [4, 0], [5, 1]], "pairs": [{ "number": 1, "a": [4, 5], "b": [2, 4] }, { "number": 2, "a": [4, 2], "b": [5, 5] }, { "number": 3, "a": [3, 2], "b": [1, 4] }, { "number": 4, "a": [0, 5], "b": [3, 5] }, { "number": 5, "a": [0, 2], "b": [1, 0] }, { "number": 6, "a": [2, 0], "b": [4, 1] }], "solution": { "1": [[4, 5], [4, 4], [3, 4], [2, 4]], "2": [[4, 2], [4, 3], [5, 3], [5, 4], [5, 5]], "3": [[3, 2], [3, 3], [2, 3], [1, 3], [1, 4]], "4": [[0, 5], [1, 5], [2, 5], [3, 5]], "5": [[0, 2], [1, 2], [2, 2], [2, 1], [1, 1], [1, 0]], "6": [[2, 0], [3, 0], [3, 1], [4, 1]] }, "targetTimeSec": 140 },
    { "id": 17, "size": 6, "difficulty": "medium", "blocked": [[0, 0], [2, 1], [5, 1]], "pairs": [{ "number": 1, "a": [3, 4], "b": [5, 5] }, { "number": 2, "a": [4, 5], "b": [3, 3] }, { "number": 3, "a": [5, 3], "b": [2, 2] }, { "number": 4, "a": [1, 4], "b": [1, 1] }, { "number": 5, "a": [4, 1], "b": [1, 0] }, { "number": 6, "a": [1, 5], "b": [0, 3] }], "solution": { "1": [[3, 4], [4, 4], [5, 4], [5, 5]], "2": [[4, 5], [3, 5], [2, 5], [2, 4], [2, 3], [3, 3]], "3": [[5, 3], [5, 2], [4, 2], [3, 2], [2, 2]], "4": [[1, 4], [1, 3], [1, 2], [0, 2], [0, 1], [1, 1]], "5": [[4, 1], [4, 0], [3, 0], [2, 0], [1, 0]], "6": [[1, 5], [0, 5], [0, 4], [0, 3]] }, "targetTimeSec": 150 },
    { "id": 18, "size": 6, "difficulty": "medium", "blocked": [[0, 5], [1, 1], [1, 2]], "pairs": [{ "number": 1, "a": [0, 3], "b": [1, 0] }, { "number": 2, "a": [2, 1], "b": [5, 0] }, { "number": 3, "a": [4, 5], "b": [3, 2] }, { "number": 4, "a": [2, 4], "b": [1, 5] }, { "number": 5, "a": [2, 3], "b": [0, 4] }, { "number": 6, "a": [4, 2], "b": [5, 5] }, { "number": 7, "a": [4, 1], "b": [5, 3] }], "solution": { "1": [[0, 3], [0, 2], [0, 1], [0, 0], [1, 0]], "2": [[2, 1], [3, 1], [3, 0], [4, 0], [5, 0]], "3": [[4, 5], [3, 5], [3, 4], [3, 3], [3, 2]], "4": [[2, 4], [2, 5], [1, 5]], "5": [[2, 3], [1, 3], [1, 4], [0, 4]], "6": [[4, 2], [4, 3], [4, 4], [5, 4], [5, 5]], "7": [[4, 1], [5, 1], [5, 2], [5, 3]] }, "targetTimeSec": 155 },
    { "id": 19, "size": 6, "difficulty": "medium", "blocked": [[2, 5], [3, 2], [5, 3]], "pairs": [{ "number": 1, "a": [3, 3], "b": [4, 5] }, { "number": 2, "a": [4, 2], "b": [5, 5] }, { "number": 3, "a": [0, 5], "b": [2, 3] }, { "number": 4, "a": [5, 2], "b": [3, 1] }, { "number": 5, "a": [5, 0], "b": [2, 0] }, { "number": 6, "a": [1, 0], "b": [2, 2] }, { "number": 7, "a": [0, 0], "b": [0, 3] }], "solution": { "1": [[3, 3], [3, 4], [3, 5], [4, 5]], "2": [[4, 2], [4, 3], [4, 4], [5, 4], [5, 5]], "3": [[0, 5], [0, 4], [1, 4], [1, 3], [2, 3]], "4": [[5, 2], [5, 1], [4, 1], [3, 1]], "5": [[5, 0], [4, 0], [3, 0], [2, 0]], "6": [[1, 0], [1, 1], [2, 1], [2, 2]], "7": [[0, 0], [0, 1], [0, 2], [0, 3]] }, "targetTimeSec": 150 },
    { "id": 20, "size": 6, "difficulty": "medium", "blocked": [[2, 0], [4, 1], [5, 2]], "pairs": [{ "number": 1, "a": [2, 2], "b": [0, 0] }, { "number": 2, "a": [1, 4], "b": [0, 1] }, { "number": 3, "a": [5, 1], "b": [3, 0] }, { "number": 4, "a": [3, 5], "b": [5, 3] }, { "number": 5, "a": [2, 5], "b": [3, 3] }, { "number": 6, "a": [4, 3], "b": [3, 1] }, { "number": 7, "a": [0, 3], "b": [1, 5] }], "solution": { "1": [[2, 2], [2, 1], [1, 1], [1, 0], [0, 0]], "2": [[1, 4], [1, 3], [1, 2], [0, 2], [0, 1]], "3": [[5, 1], [5, 0], [4, 0], [3, 0]], "4": [[3, 5], [4, 5], [5, 5], [5, 4], [5, 3]], "5": [[2, 5], [2, 4], [3, 4], [3, 3]], "6": [[4, 3], [4, 2], [3, 2], [3, 1]], "7": [[0, 3], [0, 4], [0, 5], [1, 5]] }, "targetTimeSec": 155 },
    { "id": 21, "size": 7, "difficulty": "hard", "blocked": [[1, 6], [2, 6], [3, 3]], "pairs": [{ "number": 1, "a": [4, 1], "b": [2, 0] }, { "number": 2, "a": [5, 0], "b": [4, 3] }, { "number": 3, "a": [6, 6], "b": [3, 4] }, { "number": 4, "a": [1, 2], "b": [1, 5] }, { "number": 5, "a": [3, 6], "b": [4, 2] }, { "number": 6, "a": [0, 0], "b": [2, 1] }], "solution": { "1": [[4, 1], [3, 1], [3, 0], [2, 0]], "2": [[5, 0], [5, 1], [5, 2], [5, 3], [4, 3]], "3": [[6, 6], [5, 6], [5, 5], [6, 5], [6, 4], [5, 4], [4, 4], [3, 4]], "4": [[1, 2], [0, 2], [0, 3], [0, 4], [0, 5], [1, 5]], "5": [[3, 6], [3, 5], [2, 5], [2, 4], [2, 3], [2, 2], [3, 2], [4, 2]], "6": [[0, 0], [0, 1], [1, 1], [2, 1]] }, "targetTimeSec": 190 },
    { "id": 22, "size": 7, "difficulty": "hard", "blocked": [[1, 1], [1, 2], [4, 5]], "pairs": [{ "number": 1, "a": [1, 4], "b": [3, 3] }, { "number": 2, "a": [2, 4], "b": [5, 0] }, { "number": 3, "a": [1, 5], "b": [6, 5] }, { "number": 4, "a": [0, 2], "b": [3, 1] }, { "number": 5, "a": [6, 1], "b": [6, 4] }, { "number": 6, "a": [2, 6], "b": [0, 5] }], "solution": { "1": [[1, 4], [0, 4], [0, 3], [1, 3], [2, 3], [3, 3]], "2": [[2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [5, 2], [5, 1], [5, 0]], "3": [[1, 5], [2, 5], [3, 5], [3, 6], [4, 6], [5, 6], [5, 5], [6, 5]], "4": [[0, 2], [0, 1], [0, 0], [1, 0], [2, 0], [3, 0], [3, 1]], "5": [[6, 1], [6, 2], [6, 3], [5, 3], [5, 4], [6, 4]], "6": [[2, 6], [1, 6], [0, 6], [0, 5]] }, "targetTimeSec": 210 },
    { "id": 23, "size": 7, "difficulty": "hard", "blocked": [[1, 5], [2, 5], [4, 5]], "pairs": [{ "number": 1, "a": [3, 1], "b": [6, 0] }, { "number": 2, "a": [0, 6], "b": [0, 1] }, { "number": 3, "a": [1, 0], "b": [2, 2] }, { "number": 4, "a": [4, 4], "b": [6, 1] }, { "number": 5, "a": [2, 4], "b": [4, 2] }, { "number": 6, "a": [2, 6], "b": [3, 4] }, { "number": 7, "a": [6, 2], "b": [4, 6] }], "solution": { "1": [[3, 1], [4, 1], [4, 0], [5, 0], [6, 0]], "2": [[0, 6], [0, 5], [0, 4], [0, 3], [0, 2], [0, 1]], "3": [[1, 0], [2, 0], [2, 1], [2, 2]], "4": [[4, 4], [5, 4], [5, 3], [5, 2], [5, 1], [6, 1]], "5": [[2, 4], [1, 4], [1, 3], [2, 3], [3, 3], [4, 3], [4, 2]], "6": [[2, 6], [3, 6], [3, 5], [3, 4]], "7": [[6, 2], [6, 3], [6, 4], [6, 5], [5, 5], [5, 6], [4, 6]] }, "targetTimeSec": 210 },
    { "id": 24, "size": 7, "difficulty": "hard", "blocked": [[1, 4], [3, 6], [5, 6]], "pairs": [{ "number": 1, "a": [5, 1], "b": [6, 6] }, { "number": 2, "a": [1, 2], "b": [2, 0] }, { "number": 3, "a": [5, 4], "b": [4, 6] }, { "number": 4, "a": [0, 2], "b": [1, 5] }, { "number": 5, "a": [4, 2], "b": [2, 4] }, { "number": 6, "a": [1, 3], "b": [2, 1] }, { "number": 7, "a": [6, 0], "b": [3, 0] }], "solution": { "1": [[5, 1], [5, 2], [6, 2], [6, 3], [6, 4], [6, 5], [6, 6]], "2": [[1, 2], [1, 1], [0, 1], [0, 0], [1, 0], [2, 0]], "3": [[5, 4], [5, 3], [4, 3], [4, 4], [4, 5], [4, 6]], "4": [[0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [1, 6], [1, 5]], "5": [[4, 2], [4, 1], [3, 1], [3, 2], [3, 3], [3, 4], [2, 4]], "6": [[1, 3], [2, 3], [2, 2], [2, 1]], "7": [[6, 0], [5, 0], [4, 0], [3, 0]] }, "targetTimeSec": 220 },
    { "id": 25, "size": 7, "difficulty": "hard", "blocked": [[0, 5], [4, 0], [5, 0], [6, 2]], "pairs": [{ "number": 1, "a": [6, 0], "b": [6, 4] }, { "number": 2, "a": [4, 2], "b": [1, 5] }, { "number": 3, "a": [4, 3], "b": [6, 5] }, { "number": 4, "a": [0, 4], "b": [2, 3] }, { "number": 5, "a": [1, 2], "b": [3, 0] }, { "number": 6, "a": [6, 6], "b": [2, 6] }, { "number": 7, "a": [2, 2], "b": [4, 1] }], "solution": { "1": [[6, 0], [6, 1], [5, 1], [5, 2], [5, 3], [6, 3], [6, 4]], "2": [[4, 2], [3, 2], [3, 3], [3, 4], [2, 4], [1, 4], [1, 5]], "3": [[4, 3], [4, 4], [5, 4], [5, 5], [6, 5]], "4": [[0, 4], [0, 3], [1, 3], [2, 3]], "5": [[1, 2], [1, 1], [0, 1], [0, 0], [1, 0], [2, 0], [3, 0]], "6": [[6, 6], [5, 6], [4, 6], [3, 6], [3, 5], [2, 5], [2, 6]], "7": [[2, 2], [2, 1], [3, 1], [4, 1]] }, "targetTimeSec": 220 },
    { "id": 26, "size": 7, "difficulty": "hard", "blocked": [[1, 0], [2, 3], [3, 2], [6, 4]], "pairs": [{ "number": 1, "a": [0, 4], "b": [2, 1] }, { "number": 2, "a": [2, 0], "b": [4, 3] }, { "number": 3, "a": [5, 4], "b": [6, 6] }, { "number": 4, "a": [0, 6], "b": [3, 4] }, { "number": 5, "a": [3, 5], "b": [5, 6] }, { "number": 6, "a": [5, 2], "b": [4, 0] }, { "number": 7, "a": [6, 3], "b": [6, 0] }], "solution": { "1": [[0, 4], [1, 4], [1, 3], [1, 2], [2, 2], [2, 1]], "2": [[2, 0], [3, 0], [3, 1], [4, 1], [4, 2], [4, 3]], "3": [[5, 4], [5, 5], [6, 5], [6, 6]], "4": [[0, 6], [1, 6], [2, 6], [2, 5], [2, 4], [3, 4]], "5": [[3, 5], [3, 6], [4, 6], [5, 6]], "6": [[5, 2], [5, 1], [5, 0], [4, 0]], "7": [[6, 3], [6, 2], [6, 1], [6, 0]] }, "targetTimeSec": 190 },
    { "id": 27, "size": 7, "difficulty": "hard", "blocked": [[0, 0], [0, 3], [3, 2], [4, 6]], "pairs": [{ "number": 1, "a": [2, 3], "b": [0, 4] }, { "number": 2, "a": [4, 0], "b": [1, 0] }, { "number": 3, "a": [1, 6], "b": [3, 3] }, { "number": 4, "a": [3, 6], "b": [5, 5] }, { "number": 5, "a": [6, 1], "b": [4, 1] }, { "number": 6, "a": [6, 3], "b": [4, 2] }, { "number": 7, "a": [0, 6], "b": [1, 5] }, { "number": 8, "a": [4, 4], "b": [6, 6] }], "solution": { "1": [[2, 3], [2, 2], [1, 2], [1, 3], [1, 4], [0, 4]], "2": [[4, 0], [3, 0], [3, 1], [2, 1], [2, 0], [1, 0]], "3": [[1, 6], [2, 6], [2, 5], [2, 4], [3, 4], [3, 3]], "4": [[3, 6], [3, 5], [4, 5], [5, 5]], "5": [[6, 1], [6, 0], [5, 0], [5, 1], [4, 1]], "6": [[6, 3], [5, 3], [5, 2], [4, 2]], "7": [[0, 6], [0, 5], [1, 5]], "8": [[4, 4], [5, 4], [6, 4], [6, 5], [6, 6]] }, "targetTimeSec": 210 },
    { "id": 28, "size": 7, "difficulty": "hard", "blocked": [[0, 0], [0, 6], [1, 0], [6, 2]], "pairs": [{ "number": 1, "a": [1, 3], "b": [3, 2] }, { "number": 2, "a": [4, 5], "b": [1, 5] }, { "number": 3, "a": [5, 2], "b": [3, 1] }, { "number": 4, "a": [5, 4], "b": [3, 5] }, { "number": 5, "a": [5, 1], "b": [3, 0] }, { "number": 6, "a": [0, 3], "b": [2, 0] }, { "number": 7, "a": [6, 3], "b": [5, 5] }, { "number": 8, "a": [2, 5], "b": [0, 4] }], "solution": { "1": [[1, 3], [1, 2], [2, 2], [3, 2]], "2": [[4, 5], [4, 6], [3, 6], [2, 6], [1, 6], [1, 5]], "3": [[5, 2], [4, 2], [4, 1], [3, 1]], "4": [[5, 4], [5, 3], [4, 3], [3, 3], [3, 4], [3, 5]], "5": [[5, 1], [6, 1], [6, 0], [5, 0], [4, 0], [3, 0]], "6": [[0, 3], [0, 2], [0, 1], [1, 1], [2, 1], [2, 0]], "7": [[6, 3], [6, 4], [6, 5], [6, 6], [5, 6], [5, 5]], "8": [[2, 5], [2, 4], [1, 4], [0, 4]] }, "targetTimeSec": 225 },
    { "id": 29, "size": 7, "difficulty": "hard", "blocked": [[0, 0], [0, 1], [5, 2], [5, 3]], "pairs": [{ "number": 1, "a": [4, 0], "b": [1, 1] }, { "number": 2, "a": [3, 2], "b": [0, 2] }, { "number": 3, "a": [2, 4], "b": [3, 6] }, { "number": 4, "a": [6, 2], "b": [6, 6] }, { "number": 5, "a": [1, 3], "b": [5, 4] }, { "number": 6, "a": [5, 0], "b": [4, 2] }, { "number": 7, "a": [3, 4], "b": [4, 6] }, { "number": 8, "a": [0, 6], "b": [1, 4] }], "solution": { "1": [[4, 0], [3, 0], [2, 0], [1, 0], [1, 1]], "2": [[3, 2], [3, 1], [2, 1], [2, 2], [1, 2], [0, 2]], "3": [[2, 4], [2, 5], [1, 5], [1, 6], [2, 6], [3, 6]], "4": [[6, 2], [6, 3], [6, 4], [6, 5], [6, 6]], "5": [[1, 3], [2, 3], [3, 3], [4, 3], [4, 4], [5, 4]], "6": [[5, 0], [6, 0], [6, 1], [5, 1], [4, 1], [4, 2]], "7": [[3, 4], [3, 5], [4, 5], [4, 6]], "8": [[0, 6], [0, 5], [0, 4], [1, 4]] }, "targetTimeSec": 225 },
    { "id": 30, "size": 7, "difficulty": "hard", "blocked": [[0, 5], [0, 6], [3, 1], [6, 2]], "pairs": [{ "number": 1, "a": [6, 3], "b": [6, 6] }, { "number": 2, "a": [3, 0], "b": [6, 1] }, { "number": 3, "a": [2, 5], "b": [1, 2] }, { "number": 4, "a": [3, 4], "b": [5, 1] }, { "number": 5, "a": [0, 2], "b": [1, 6] }, { "number": 6, "a": [5, 6], "b": [2, 6] }, { "number": 7, "a": [4, 1], "b": [2, 0] }, { "number": 8, "a": [3, 5], "b": [5, 4] }], "solution": { "1": [[6, 3], [6, 4], [6, 5], [6, 6]], "2": [[3, 0], [4, 0], [5, 0], [6, 0], [6, 1]], "3": [[2, 5], [2, 4], [2, 3], [1, 3], [1, 2]], "4": [[3, 4], [3, 3], [4, 3], [5, 3], [5, 2], [5, 1]], "5": [[0, 2], [0, 3], [0, 4], [1, 4], [1, 5], [1, 6]], "6": [[5, 6], [4, 6], [3, 6], [2, 6]], "7": [[4, 1], [4, 2], [3, 2], [2, 2], [2, 1], [2, 0]], "8": [[3, 5], [4, 5], [4, 4], [5, 4]] }, "targetTimeSec": 215 },
    {"id":31,"size":7,"difficulty":"hard","blocked":[[1,4],[2,5],[5,6],[0,6]],"pairs":[{"number":1,"a":[5,1],"b":[6,0]},{"number":2,"a":[1,5],"b":[3,4]},{"number":3,"a":[3,0],"b":[5,0]},{"number":4,"a":[0,4],"b":[0,5]},{"number":5,"a":[4,3],"b":[6,6]},{"number":6,"a":[4,1],"b":[5,2]},{"number":7,"a":[2,2],"b":[0,2]},{"number":8,"a":[1,0],"b":[2,0]}],"solution":{"1":[[5,1],[6,1],[6,0]],"2":[[1,5],[1,6],[2,6],[3,6],[4,6],[4,5],[3,5],[3,4]],"3":[[3,0],[4,0],[5,0]],"4":[[0,4],[0,5]],"5":[[4,3],[4,4],[5,4],[5,5],[6,5],[6,6]],"6":[[4,1],[4,2],[5,2]],"7":[[2,2],[3,2],[3,3],[2,3],[1,3],[1,2],[0,2]],"8":[[1,0],[0,0],[0,1],[1,1],[2,1],[2,0]]},"targetTimeSec":210},
    {"id":32,"size":7,"difficulty":"hard","blocked":[[3,1],[4,0],[3,6],[1,0]],"pairs":[{"number":1,"a":[3,4],"b":[4,5]},{"number":2,"a":[3,3],"b":[3,0]},{"number":3,"a":[6,0],"b":[5,4]},{"number":4,"a":[6,2],"b":[5,3]},{"number":5,"a":[1,1],"b":[0,0]},{"number":6,"a":[1,2],"b":[0,4]},{"number":7,"a":[5,5],"b":[6,4]},{"number":8,"a":[0,5],"b":[1,6]}],"solution":{"1":[[3,4],[3,5],[4,5]],"2":[[3,3],[3,2],[2,2],[2,1],[2,0],[3,0]],"3":[[6,0],[5,0],[5,1],[4,1],[4,2],[4,3],[4,4],[5,4]],"4":[[6,2],[6,3],[5,3]],"5":[[1,1],[0,1],[0,0]],"6":[[1,2],[0,2],[0,3],[0,4]],"7":[[5,5],[5,6],[6,6],[6,5],[6,4]],"8":[[0,5],[0,6],[1,6]]},"targetTimeSec":210},
    {"id":33,"size":7,"difficulty":"hard","blocked":[[2,2],[1,4],[6,0],[1,1]],"pairs":[{"number":1,"a":[4,6],"b":[2,6]},{"number":2,"a":[0,2],"b":[1,2]},{"number":3,"a":[4,2],"b":[3,2]},{"number":4,"a":[6,4],"b":[4,3]},{"number":5,"a":[5,1],"b":[6,1]},{"number":6,"a":[3,3],"b":[3,4]},{"number":7,"a":[3,5],"b":[5,6]},{"number":8,"a":[2,1],"b":[5,0]}],"solution":{"1":[[4,6],[3,6],[2,6]],"2":[[0,2],[1,2]],"3":[[4,2],[3,2]],"4":[[6,4],[6,3],[6,2],[5,2],[5,3],[5,4],[4,4],[4,3]],"5":[[5,1],[6,1]],"6":[[3,3],[3,4]],"7":[[3,5],[4,5],[5,5],[5,6]],"8":[[2,1],[3,1],[4,1],[4,0],[5,0]]},"targetTimeSec":210},
    {"id":34,"size":7,"difficulty":"hard","blocked":[[1,0],[3,6],[6,0],[1,2]],"pairs":[{"number":1,"a":[2,5],"b":[0,5]},{"number":2,"a":[2,6],"b":[0,6]},{"number":3,"a":[4,4],"b":[4,5]},{"number":4,"a":[3,0],"b":[5,1]},{"number":5,"a":[6,2],"b":[6,1]},{"number":6,"a":[2,4],"b":[0,3]},{"number":7,"a":[4,6],"b":[5,6]},{"number":8,"a":[1,3],"b":[2,3]}],"solution":{"1":[[2,5],[1,5],[0,5]],"2":[[2,6],[1,6],[0,6]],"3":[[4,4],[3,4],[3,5],[4,5]],"4":[[3,0],[2,0],[2,1],[3,1],[4,1],[4,0],[5,0],[5,1]],"5":[[6,2],[6,1]],"6":[[2,4],[1,4],[0,4],[0,3]],"7":[[4,6],[5,6]],"8":[[1,3],[2,3]]},"targetTimeSec":210},
    {"id":35,"size":7,"difficulty":"hard","blocked":[[4,4],[4,6],[0,6],[1,0]],"pairs":[{"number":1,"a":[2,4],"b":[2,5]},{"number":2,"a":[1,2],"b":[0,2]},{"number":3,"a":[3,0],"b":[6,0]},{"number":4,"a":[1,1],"b":[0,0]},{"number":5,"a":[4,5],"b":[3,3]},{"number":6,"a":[1,6],"b":[2,6]},{"number":7,"a":[3,2],"b":[2,1]},{"number":8,"a":[6,6],"b":[5,5]}],"solution":{"1":[[2,4],[2,5]],"2":[[1,2],[1,3],[1,4],[1,5],[0,5],[0,4],[0,3],[0,2]],"3":[[3,0],[4,0],[5,0],[6,0]],"4":[[1,1],[0,1],[0,0]],"5":[[4,5],[3,5],[3,4],[3,3]],"6":[[1,6],[2,6]],"7":[[3,2],[2,2],[2,1]],"8":[[6,6],[6,5],[5,5]]},"targetTimeSec":210},
    {"id":36,"size":7,"difficulty":"hard","blocked":[[2,3],[6,3],[5,6],[4,3]],"pairs":[{"number":1,"a":[0,3],"b":[1,1]},{"number":2,"a":[6,6],"b":[6,5]},{"number":3,"a":[2,6],"b":[5,2]},{"number":4,"a":[2,4],"b":[0,5]},{"number":5,"a":[4,1],"b":[1,3]},{"number":6,"a":[4,0],"b":[6,1]},{"number":7,"a":[1,5],"b":[3,3]},{"number":8,"a":[1,6],"b":[0,6]}],"solution":{"1":[[0,3],[0,2],[0,1],[0,0],[1,0],[1,1]],"2":[[6,6],[6,5]],"3":[[2,6],[3,6],[4,6],[4,5],[5,5],[5,4],[5,3],[5,2]],"4":[[2,4],[1,4],[0,4],[0,5]],"5":[[4,1],[4,2],[3,2],[3,1],[2,1],[2,2],[1,2],[1,3]],"6":[[4,0],[5,0],[6,0],[6,1]],"7":[[1,5],[2,5],[3,5],[3,4],[3,3]],"8":[[1,6],[0,6]]},"targetTimeSec":210},
    {"id":37,"size":7,"difficulty":"hard","blocked":[[2,2],[2,6],[6,0],[2,1]],"pairs":[{"number":1,"a":[2,4],"b":[2,3]},{"number":2,"a":[6,5],"b":[5,5]},{"number":3,"a":[4,4],"b":[6,3]},{"number":4,"a":[4,1],"b":[0,0]},{"number":5,"a":[4,2],"b":[5,2]},{"number":6,"a":[2,5],"b":[3,6]},{"number":7,"a":[1,3],"b":[1,4]},{"number":8,"a":[0,6],"b":[1,6]}],"solution":{"1":[[2,4],[2,3]],"2":[[6,5],[6,6],[5,6],[4,6],[4,5],[5,5]],"3":[[4,4],[5,4],[5,3],[6,3]],"4":[[4,1],[5,1],[5,0],[4,0],[3,0],[2,0],[1,0],[0,0]],"5":[[4,2],[5,2]],"6":[[2,5],[3,5],[3,6]],"7":[[1,3],[1,2],[1,1],[0,1],[0,2],[0,3],[0,4],[1,4]],"8":[[0,6],[1,6]]},"targetTimeSec":210},
    {"id":38,"size":7,"difficulty":"hard","blocked":[[4,4],[2,3],[4,0],[2,0]],"pairs":[{"number":1,"a":[3,0],"b":[3,2]},{"number":2,"a":[5,2],"b":[6,0]},{"number":3,"a":[0,0],"b":[1,4]},{"number":4,"a":[4,3],"b":[4,6]},{"number":5,"a":[5,5],"b":[6,3]},{"number":6,"a":[2,6],"b":[3,6]},{"number":7,"a":[0,4],"b":[0,5]},{"number":8,"a":[5,3],"b":[5,4]}],"solution":{"1":[[3,0],[3,1],[3,2]],"2":[[5,2],[6,2],[6,1],[6,0]],"3":[[0,0],[1,0],[1,1],[0,1],[0,2],[0,3],[1,3],[1,4]],"4":[[4,3],[3,3],[3,4],[2,4],[2,5],[3,5],[4,5],[4,6]],"5":[[5,5],[5,6],[6,6],[6,5],[6,4],[6,3]],"6":[[2,6],[3,6]],"7":[[0,4],[0,5]],"8":[[5,3],[5,4]]},"targetTimeSec":210},
    {"id":39,"size":7,"difficulty":"hard","blocked":[[0,6],[2,1],[3,2],[1,2]],"pairs":[{"number":1,"a":[6,4],"b":[6,6]},{"number":2,"a":[3,5],"b":[2,6]},{"number":3,"a":[0,1],"b":[0,0]},{"number":4,"a":[4,0],"b":[5,4]},{"number":5,"a":[5,1],"b":[5,0]},{"number":6,"a":[0,5],"b":[1,4]},{"number":7,"a":[1,0],"b":[1,1]},{"number":8,"a":[1,5],"b":[1,6]}],"solution":{"1":[[6,4],[6,5],[6,6]],"2":[[3,5],[4,5],[5,5],[5,6],[4,6],[3,6],[2,6]],"3":[[0,1],[0,0]],"4":[[4,0],[3,0],[3,1],[4,1],[4,2],[4,3],[4,4],[5,4]],"5":[[5,1],[5,0]],"6":[[0,5],[0,4],[1,4]],"7":[[1,0],[1,1]],"8":[[1,5],[1,6]]},"targetTimeSec":210},
    {"id":40,"size":7,"difficulty":"hard","blocked":[[3,4],[6,4],[1,1],[4,1]],"pairs":[{"number":1,"a":[6,1],"b":[5,2]},{"number":2,"a":[5,1],"b":[6,0]},{"number":3,"a":[4,0],"b":[1,2]},{"number":4,"a":[2,4],"b":[3,2]},{"number":5,"a":[1,4],"b":[0,3]},{"number":6,"a":[4,3],"b":[3,3]},{"number":7,"a":[5,6],"b":[6,5]},{"number":8,"a":[5,4],"b":[5,5]}],"solution":{"1":[[6,1],[6,2],[6,3],[5,3],[5,2]],"2":[[5,1],[5,0],[6,0]],"3":[[4,0],[3,0],[2,0],[1,0],[0,0],[0,1],[0,2],[1,2]],"4":[[2,4],[2,3],[2,2],[2,1],[3,1],[3,2]],"5":[[1,4],[1,3],[0,3]],"6":[[4,3],[3,3]],"7":[[5,6],[6,6],[6,5]],"8":[[5,4],[4,4],[4,5],[5,5]]},"targetTimeSec":210},
    {"id":41,"size":7,"difficulty":"hard","blocked":[[1,1],[1,3],[0,3],[1,4],[6,2]],"pairs":[{"number":1,"a":[3,3],"b":[3,4]},{"number":2,"a":[6,0],"b":[3,0]},{"number":3,"a":[6,4],"b":[6,3]},{"number":4,"a":[2,4],"b":[3,6]},{"number":5,"a":[1,2],"b":[3,1]},{"number":6,"a":[4,6],"b":[5,6]},{"number":7,"a":[0,4],"b":[1,6]},{"number":8,"a":[4,5],"b":[3,5]},{"number":9,"a":[2,3],"b":[2,2]}],"solution":{"1":[[3,3],[3,2],[4,2],[5,2],[5,3],[4,3],[4,4],[3,4]],"2":[[6,0],[6,1],[5,1],[5,0],[4,0],[3,0]],"3":[[6,4],[6,3]],"4":[[2,4],[2,5],[2,6],[3,6]],"5":[[1,2],[0,2],[0,1],[0,0],[1,0],[2,0],[2,1],[3,1]],"6":[[4,6],[5,6]],"7":[[0,4],[0,5],[1,5],[1,6]],"8":[[4,5],[3,5]],"9":[[2,3],[2,2]]},"targetTimeSec":240},
    {"id":42,"size":7,"difficulty":"hard","blocked":[[1,6],[0,3],[4,0],[4,1],[1,1]],"pairs":[{"number":1,"a":[2,1],"b":[2,0]},{"number":2,"a":[5,2],"b":[6,0]},{"number":3,"a":[2,3],"b":[1,2]},{"number":4,"a":[1,0],"b":[0,2]},{"number":5,"a":[3,2],"b":[2,2]},{"number":6,"a":[4,2],"b":[3,3]},{"number":7,"a":[2,5],"b":[5,5]},{"number":8,"a":[1,4],"b":[0,6]},{"number":9,"a":[6,3],"b":[4,5]}],"solution":{"1":[[2,1],[2,0]],"2":[[5,2],[5,1],[5,0],[6,0]],"3":[[2,3],[1,3],[1,2]],"4":[[1,0],[0,0],[0,1],[0,2]],"5":[[3,2],[2,2]],"6":[[4,2],[4,3],[3,3]],"7":[[2,5],[2,6],[3,6],[4,6],[5,6],[6,6],[6,5],[5,5]],"8":[[1,4],[1,5],[0,5],[0,6]],"9":[[6,3],[5,3],[5,4],[4,4],[4,5]]},"targetTimeSec":240},
    {"id":43,"size":7,"difficulty":"hard","blocked":[[0,3],[4,4],[3,1],[0,4],[6,6]],"pairs":[{"number":1,"a":[2,1],"b":[6,0]},{"number":2,"a":[5,6],"b":[5,3]},{"number":3,"a":[6,2],"b":[6,1]},{"number":4,"a":[2,6],"b":[3,5]},{"number":5,"a":[0,0],"b":[1,4]},{"number":6,"a":[2,4],"b":[0,5]},{"number":7,"a":[3,4],"b":[3,2]},{"number":8,"a":[0,1],"b":[0,2]},{"number":9,"a":[4,2],"b":[4,3]}],"solution":{"1":[[2,1],[2,0],[3,0],[4,0],[4,1],[5,1],[5,0],[6,0]],"2":[[5,6],[4,6],[4,5],[5,5],[5,4],[6,4],[6,3],[5,3]],"3":[[6,2],[6,1]],"4":[[2,6],[3,6],[3,5]],"5":[[0,0],[1,0],[1,1],[1,2],[2,2],[2,3],[1,3],[1,4]],"6":[[2,4],[2,5],[1,5],[1,6],[0,6],[0,5]],"7":[[3,4],[3,3],[3,2]],"8":[[0,1],[0,2]],"9":[[4,2],[4,3]]},"targetTimeSec":240},
    {"id":44,"size":7,"difficulty":"hard","blocked":[[3,0],[6,4],[0,5],[3,4],[6,0]],"pairs":[{"number":1,"a":[4,6],"b":[4,5]},{"number":2,"a":[3,5],"b":[3,6]},{"number":3,"a":[2,5],"b":[0,2]},{"number":4,"a":[2,1],"b":[1,3]},{"number":5,"a":[0,6],"b":[2,6]},{"number":6,"a":[4,1],"b":[2,4]},{"number":7,"a":[5,4],"b":[4,3]},{"number":8,"a":[5,1],"b":[4,0]},{"number":9,"a":[6,3],"b":[4,2]}],"solution":{"1":[[4,6],[5,6],[6,6],[6,5],[5,5],[4,5]],"2":[[3,5],[3,6]],"3":[[2,5],[1,5],[1,4],[0,4],[0,3],[0,2]],"4":[[2,1],[2,0],[1,0],[0,0],[0,1],[1,1],[1,2],[1,3]],"5":[[0,6],[1,6],[2,6]],"6":[[4,1],[3,1],[3,2],[2,2],[2,3],[2,4]],"7":[[5,4],[4,4],[4,3]],"8":[[5,1],[5,0],[4,0]],"9":[[6,3],[5,3],[5,2],[4,2]]},"targetTimeSec":240},
    {"id":45,"size":7,"difficulty":"hard","blocked":[[3,4],[6,3],[1,0],[6,0],[0,4]],"pairs":[{"number":1,"a":[5,3],"b":[4,1]},{"number":2,"a":[5,4],"b":[2,6]},{"number":3,"a":[1,6],"b":[1,5]},{"number":4,"a":[1,1],"b":[0,0]},{"number":5,"a":[2,5],"b":[3,5]},{"number":6,"a":[0,3],"b":[1,2]},{"number":7,"a":[2,0],"b":[3,1]},{"number":8,"a":[0,6],"b":[0,5]},{"number":9,"a":[1,3],"b":[1,4]}],"solution":{"1":[[5,3],[5,2],[6,2],[6,1],[5,1],[5,0],[4,0],[4,1]],"2":[[5,4],[6,4],[6,5],[6,6],[5,6],[4,6],[3,6],[2,6]],"3":[[1,6],[1,5]],"4":[[1,1],[0,1],[0,0]],"5":[[2,5],[2,4],[2,3],[3,3],[4,3],[4,4],[4,5],[3,5]],"6":[[0,3],[0,2],[1,2]],"7":[[2,0],[3,0],[3,1]],"8":[[0,6],[0,5]],"9":[[1,3],[1,4]]},"targetTimeSec":240},
    {"id":46,"size":7,"difficulty":"hard","blocked":[[4,3],[6,3],[6,6],[3,5],[4,0]],"pairs":[{"number":1,"a":[5,1],"b":[5,0]},{"number":2,"a":[5,2],"b":[4,2]},{"number":3,"a":[2,0],"b":[2,1]},{"number":4,"a":[4,4],"b":[4,5]},{"number":5,"a":[1,6],"b":[0,5]},{"number":6,"a":[2,5],"b":[0,4]},{"number":7,"a":[2,3],"b":[3,2]},{"number":8,"a":[2,6],"b":[5,4]},{"number":9,"a":[3,4],"b":[3,3]}],"solution":{"1":[[5,1],[6,1],[6,0],[5,0]],"2":[[5,2],[4,2]],"3":[[2,0],[3,0],[3,1],[2,1]],"4":[[4,4],[4,5]],"5":[[1,6],[0,6],[0,5]],"6":[[2,5],[1,5],[1,4],[1,3],[1,2],[0,2],[0,3],[0,4]],"7":[[2,3],[2,2],[3,2]],"8":[[2,6],[3,6],[4,6],[5,6],[5,5],[6,5],[6,4],[5,4]],"9":[[3,4],[3,3]]},"targetTimeSec":240},
    {"id":47,"size":7,"difficulty":"hard","blocked":[[4,0],[0,5],[4,2],[0,1],[6,0]],"pairs":[{"number":1,"a":[0,2],"b":[1,3]},{"number":2,"a":[3,2],"b":[5,0]},{"number":3,"a":[2,6],"b":[3,6]},{"number":4,"a":[4,4],"b":[2,3]},{"number":5,"a":[6,5],"b":[6,6]},{"number":6,"a":[1,1],"b":[3,0]},{"number":7,"a":[1,6],"b":[3,5]},{"number":8,"a":[5,4],"b":[6,1]},{"number":9,"a":[1,0],"b":[0,0]}],"solution":{"1":[[0,2],[0,3],[0,4],[1,4],[1,3]],"2":[[3,2],[3,1],[4,1],[5,1],[5,0]],"3":[[2,6],[3,6]],"4":[[4,4],[4,3],[3,3],[3,4],[2,4],[2,3]],"5":[[6,5],[5,5],[4,5],[4,6],[5,6],[6,6]],"6":[[1,1],[1,2],[2,2],[2,1],[2,0],[3,0]],"7":[[1,6],[1,5],[2,5],[3,5]],"8":[[5,4],[6,4],[6,3],[5,3],[5,2],[6,2],[6,1]],"9":[[1,0],[0,0]]},"targetTimeSec":240},
    {"id":48,"size":7,"difficulty":"hard","blocked":[[2,1],[5,3],[4,5],[6,3],[6,2]],"pairs":[{"number":1,"a":[1,3],"b":[0,5]},{"number":2,"a":[3,5],"b":[3,6]},{"number":3,"a":[2,5],"b":[0,6]},{"number":4,"a":[4,4],"b":[2,2]},{"number":5,"a":[4,2],"b":[4,1]},{"number":6,"a":[5,6],"b":[4,6]},{"number":7,"a":[3,0],"b":[4,3]},{"number":8,"a":[0,2],"b":[0,1]},{"number":9,"a":[5,5],"b":[6,6]}],"solution":{"1":[[1,3],[0,3],[0,4],[1,4],[1,5],[0,5]],"2":[[3,5],[3,6]],"3":[[2,5],[2,6],[1,6],[0,6]],"4":[[4,4],[3,4],[2,4],[2,3],[2,2]],"5":[[4,2],[5,2],[5,1],[6,1],[6,0],[5,0],[4,0],[4,1]],"6":[[5,6],[4,6]],"7":[[3,0],[3,1],[3,2],[3,3],[4,3]],"8":[[0,2],[1,2],[1,1],[0,1]],"9":[[5,5],[5,4],[6,4],[6,5],[6,6]]},"targetTimeSec":240},
    {"id":49,"size":7,"difficulty":"hard","blocked":[[6,4],[3,4],[2,0],[4,0],[1,5]],"pairs":[{"number":1,"a":[2,1],"b":[3,0]},{"number":2,"a":[2,4],"b":[0,4]},{"number":3,"a":[0,5],"b":[6,6]},{"number":4,"a":[5,3],"b":[6,1]},{"number":5,"a":[3,5],"b":[2,5]},{"number":6,"a":[5,4],"b":[6,5]},{"number":7,"a":[4,2],"b":[4,1]},{"number":8,"a":[0,1],"b":[1,1]},{"number":9,"a":[3,3],"b":[3,2]}],"solution":{"1":[[2,1],[3,1],[3,0]],"2":[[2,4],[2,3],[2,2],[1,2],[1,3],[1,4],[0,4]],"3":[[0,5],[0,6],[1,6],[2,6],[3,6],[4,6],[5,6],[6,6]],"4":[[5,3],[6,3],[6,2],[5,2],[5,1],[5,0],[6,0],[6,1]],"5":[[3,5],[2,5]],"6":[[5,4],[5,5],[6,5]],"7":[[4,2],[4,1]],"8":[[0,1],[0,0],[1,0],[1,1]],"9":[[3,3],[3,2]]},"targetTimeSec":240},
    {"id":50,"size":7,"difficulty":"hard","blocked":[[3,0],[6,2],[0,1],[2,4],[5,6]],"pairs":[{"number":1,"a":[3,2],"b":[1,1]},{"number":2,"a":[0,4],"b":[1,4]},{"number":3,"a":[3,3],"b":[4,5]},{"number":4,"a":[1,5],"b":[2,6]},{"number":5,"a":[2,0],"b":[0,0]},{"number":6,"a":[4,3],"b":[6,5]},{"number":7,"a":[5,1],"b":[6,1]},{"number":8,"a":[0,5],"b":[1,6]},{"number":9,"a":[6,3],"b":[6,4]}],"solution":{"1":[[3,2],[2,2],[2,3],[1,3],[0,3],[0,2],[1,2],[1,1]],"2":[[0,4],[1,4]],"3":[[3,3],[3,4],[3,5],[3,6],[4,6],[4,5]],"4":[[1,5],[2,5],[2,6]],"5":[[2,0],[1,0],[0,0]],"6":[[4,3],[4,4],[5,4],[5,5],[6,5]],"7":[[5,1],[6,1]],"8":[[0,5],[0,6],[1,6]],"9":[[6,3],[6,4]]},"targetTimeSec":240},
    {"id":51,"size":8,"difficulty":"hard","blocked":[[7,6],[1,5],[0,5],[1,2],[4,7],[4,6]],"pairs":[{"number":1,"a":[1,7],"b":[1,6]},{"number":2,"a":[5,0],"b":[0,0]},{"number":3,"a":[2,1],"b":[2,2]},{"number":4,"a":[4,3],"b":[5,2]},{"number":5,"a":[5,7],"b":[7,7]},{"number":6,"a":[2,4],"b":[0,2]},{"number":7,"a":[2,3],"b":[1,3]},{"number":8,"a":[3,4],"b":[3,2]},{"number":9,"a":[5,6],"b":[6,3]}],"solution":{"1":[[1,7],[1,6]],"2":[[5,0],[4,0],[3,0],[2,0],[1,0],[1,1],[0,1],[0,0]],"3":[[2,1],[2,2]],"4":[[4,3],[4,2],[5,2]],"5":[[5,7],[6,7],[7,7]],"6":[[2,4],[1,4],[0,4],[0,3],[0,2]],"7":[[2,3],[1,3]],"8":[[3,4],[3,3],[3,2]],"9":[[5,6],[6,6],[6,5],[7,5],[7,4],[7,3],[7,2],[6,2],[6,3]]},"targetTimeSec":270},
    {"id":52,"size":8,"difficulty":"hard","blocked":[[0,7],[7,3],[0,4],[0,1],[1,1],[0,2]],"pairs":[{"number":1,"a":[2,2],"b":[0,0]},{"number":2,"a":[4,5],"b":[1,6]},{"number":3,"a":[5,1],"b":[3,0]},{"number":4,"a":[7,7],"b":[5,5]},{"number":5,"a":[6,0],"b":[4,0]},{"number":6,"a":[2,6],"b":[3,6]},{"number":7,"a":[6,2],"b":[5,2]},{"number":8,"a":[3,5],"b":[0,6]},{"number":9,"a":[3,2],"b":[1,2]}],"solution":{"1":[[2,2],[2,1],[2,0],[1,0],[0,0]],"2":[[4,5],[4,6],[5,6],[5,7],[4,7],[3,7],[2,7],[1,7],[1,6]],"3":[[5,1],[4,1],[3,1],[3,0]],"4":[[7,7],[6,7],[6,6],[7,6],[7,5],[7,4],[6,4],[6,5],[5,5]],"5":[[6,0],[5,0],[4,0]],"6":[[2,6],[3,6]],"7":[[6,2],[6,3],[5,3],[5,4],[4,4],[4,3],[4,2],[5,2]],"8":[[3,5],[2,5],[1,5],[0,5],[0,6]],"9":[[3,2],[3,3],[3,4],[2,4],[1,4],[1,3],[1,2]]},"targetTimeSec":270},
    {"id":53,"size":8,"difficulty":"hard","blocked":[[5,4],[5,7],[3,5],[6,4],[7,0],[5,2]],"pairs":[{"number":1,"a":[0,1],"b":[1,0]},{"number":2,"a":[3,7],"b":[0,7]},{"number":3,"a":[4,3],"b":[6,5]},{"number":4,"a":[0,2],"b":[0,3]},{"number":5,"a":[2,5],"b":[0,6]},{"number":6,"a":[5,6],"b":[4,5]},{"number":7,"a":[0,5],"b":[3,0]},{"number":8,"a":[5,1],"b":[4,0]},{"number":9,"a":[7,2],"b":[6,0]}],"solution":{"1":[[0,1],[0,0],[1,0]],"2":[[3,7],[4,7],[4,6],[3,6],[2,6],[2,7],[1,7],[0,7]],"3":[[4,3],[5,3],[6,3],[7,3],[7,4],[7,5],[6,5]],"4":[[0,2],[0,3]],"5":[[2,5],[1,5],[1,6],[0,6]],"6":[[5,6],[5,5],[4,5]],"7":[[0,5],[0,4],[1,4],[1,3],[1,2],[1,1],[2,1],[2,0],[3,0]],"8":[[5,1],[5,0],[4,0]],"9":[[7,2],[6,2],[6,1],[6,0]]},"targetTimeSec":270},
    {"id":54,"size":8,"difficulty":"hard","blocked":[[6,4],[7,0],[2,1],[5,0],[4,3],[1,3]],"pairs":[{"number":1,"a":[2,6],"b":[2,7]},{"number":2,"a":[5,5],"b":[5,6]},{"number":3,"a":[7,4],"b":[7,3]},{"number":4,"a":[5,2],"b":[4,2]},{"number":5,"a":[0,3],"b":[0,4]},{"number":6,"a":[3,2],"b":[3,3]},{"number":7,"a":[3,4],"b":[6,1]},{"number":8,"a":[3,6],"b":[0,5]},{"number":9,"a":[1,6],"b":[0,6]}],"solution":{"1":[[2,6],[2,7]],"2":[[5,5],[5,6]],"3":[[7,4],[7,3]],"4":[[5,2],[4,2]],"5":[[0,3],[0,4]],"6":[[3,2],[3,3]],"7":[[3,4],[4,4],[5,4],[5,3],[6,3],[6,2],[7,2],[7,1],[6,1]],"8":[[3,6],[3,7],[4,7],[4,6],[4,5],[3,5],[2,5],[1,5],[0,5]],"9":[[1,6],[1,7],[0,7],[0,6]]},"targetTimeSec":270},
    {"id":55,"size":8,"difficulty":"hard","blocked":[[2,0],[2,2],[3,3],[6,4],[7,2],[7,1]],"pairs":[{"number":1,"a":[2,1],"b":[3,0]},{"number":2,"a":[5,2],"b":[7,3]},{"number":3,"a":[5,7],"b":[4,4]},{"number":4,"a":[4,3],"b":[4,2]},{"number":5,"a":[4,1],"b":[4,0]},{"number":6,"a":[3,5],"b":[2,5]},{"number":7,"a":[0,7],"b":[2,3]},{"number":8,"a":[5,1],"b":[5,0]},{"number":9,"a":[7,5],"b":[7,4]}],"solution":{"1":[[2,1],[3,1],[3,0]],"2":[[5,2],[6,2],[6,3],[7,3]],"3":[[5,7],[6,7],[7,7],[7,6],[6,6],[5,6],[5,5],[5,4],[4,4]],"4":[[4,3],[4,2]],"5":[[4,1],[4,0]],"6":[[3,5],[3,6],[4,6],[4,7],[3,7],[2,7],[2,6],[2,5]],"7":[[0,7],[1,7],[1,6],[0,6],[0,5],[0,4],[0,3],[1,3],[2,3]],"8":[[5,1],[5,0]],"9":[[7,5],[7,4]]},"targetTimeSec":270},
    {"id":56,"size":8,"difficulty":"hard","blocked":[[2,6],[2,5],[4,2],[2,1],[0,4],[2,7]],"pairs":[{"number":1,"a":[4,6],"b":[3,6]},{"number":2,"a":[6,4],"b":[7,2]},{"number":3,"a":[7,5],"b":[6,7]},{"number":4,"a":[0,3],"b":[1,2]},{"number":5,"a":[2,3],"b":[2,2]},{"number":6,"a":[6,1],"b":[7,1]},{"number":7,"a":[5,6],"b":[1,4]},{"number":8,"a":[1,7],"b":[1,6]},{"number":9,"a":[0,0],"b":[3,3]}],"solution":{"1":[[4,6],[3,6]],"2":[[6,4],[7,4],[7,3],[6,3],[6,2],[7,2]],"3":[[7,5],[7,6],[7,7],[6,7]],"4":[[0,3],[0,2],[0,1],[1,1],[1,2]],"5":[[2,3],[2,2]],"6":[[6,1],[7,1]],"7":[[5,6],[6,6],[6,5],[5,5],[4,5],[3,5],[3,4],[2,4],[1,4]],"8":[[1,7],[0,7],[0,6],[0,5],[1,5],[1,6]],"9":[[0,0],[1,0],[2,0],[3,0],[3,1],[3,2],[3,3]]},"targetTimeSec":270},
    {"id":57,"size":8,"difficulty":"hard","blocked":[[0,7],[0,0],[2,7],[1,1],[5,0],[0,5]],"pairs":[{"number":1,"a":[7,5],"b":[7,6]},{"number":2,"a":[0,6],"b":[1,7]},{"number":3,"a":[4,4],"b":[2,0]},{"number":4,"a":[4,3],"b":[0,1]},{"number":5,"a":[1,3],"b":[2,6]},{"number":6,"a":[2,4],"b":[6,6]},{"number":7,"a":[7,0],"b":[6,3]},{"number":8,"a":[6,4],"b":[7,4]},{"number":9,"a":[5,7],"b":[3,6]}],"solution":{"1":[[7,5],[7,6]],"2":[[0,6],[1,6],[1,7]],"3":[[4,4],[5,4],[5,3],[5,2],[5,1],[4,1],[4,0],[3,0],[2,0]],"4":[[4,3],[4,2],[3,2],[3,1],[2,1],[2,2],[1,2],[0,2],[0,1]],"5":[[1,3],[0,3],[0,4],[1,4],[1,5],[2,5],[2,6]],"6":[[2,4],[2,3],[3,3],[3,4],[3,5],[4,5],[5,5],[6,5],[6,6]],"7":[[7,0],[6,0],[6,1],[7,1],[7,2],[6,2],[6,3]],"8":[[6,4],[7,4]],"9":[[5,7],[5,6],[4,6],[4,7],[3,7],[3,6]]},"targetTimeSec":270},
    {"id":58,"size":8,"difficulty":"hard","blocked":[[0,7],[6,3],[4,7],[7,0],[6,2],[1,2]],"pairs":[{"number":1,"a":[2,1],"b":[2,5]},{"number":2,"a":[7,6],"b":[7,4]},{"number":3,"a":[7,3],"b":[6,0]},{"number":4,"a":[2,0],"b":[0,0]},{"number":5,"a":[5,4],"b":[1,7]},{"number":6,"a":[0,6],"b":[2,6]},{"number":7,"a":[4,4],"b":[3,5]},{"number":8,"a":[3,1],"b":[3,3]},{"number":9,"a":[0,2],"b":[0,3]}],"solution":{"1":[[2,1],[2,2],[2,3],[1,3],[1,4],[2,4],[2,5]],"2":[[7,6],[7,7],[6,7],[5,7],[5,6],[6,6],[6,5],[6,4],[7,4]],"3":[[7,3],[7,2],[7,1],[6,1],[6,0]],"4":[[2,0],[1,0],[1,1],[0,1],[0,0]],"5":[[5,4],[5,5],[4,5],[4,6],[3,6],[3,7],[2,7],[1,7]],"6":[[0,6],[1,6],[2,6]],"7":[[4,4],[3,4],[3,5]],"8":[[3,1],[3,0],[4,0],[5,0],[5,1],[5,2],[5,3],[4,3],[3,3]],"9":[[0,2],[0,3]]},"targetTimeSec":270},
    {"id":59,"size":8,"difficulty":"hard","blocked":[[3,2],[5,7],[0,1],[7,3],[2,3],[1,1]],"pairs":[{"number":1,"a":[0,2],"b":[2,4]},{"number":2,"a":[4,6],"b":[3,6]},{"number":3,"a":[5,5],"b":[6,7]},{"number":4,"a":[7,2],"b":[2,1]},{"number":5,"a":[0,7],"b":[1,7]},{"number":6,"a":[2,0],"b":[0,0]},{"number":7,"a":[5,1],"b":[6,1]},{"number":8,"a":[3,3],"b":[4,5]},{"number":9,"a":[6,5],"b":[5,3]}],"solution":{"1":[[0,2],[0,3],[1,3],[1,4],[0,4],[0,5],[1,5],[2,5],[2,4]],"2":[[4,6],[4,7],[3,7],[3,6]],"3":[[5,5],[5,6],[6,6],[7,6],[7,7],[6,7]],"4":[[7,2],[7,1],[7,0],[6,0],[5,0],[4,0],[3,0],[3,1],[2,1]],"5":[[0,7],[0,6],[1,6],[2,6],[2,7],[1,7]],"6":[[2,0],[1,0],[0,0]],"7":[[5,1],[5,2],[6,2],[6,1]],"8":[[3,3],[3,4],[3,5],[4,5]],"9":[[6,5],[6,4],[6,3],[5,3]]},"targetTimeSec":270},
    {"id":60,"size":8,"difficulty":"hard","blocked":[[4,3],[1,4],[1,5],[6,3],[1,3],[0,5]],"pairs":[{"number":1,"a":[0,4],"b":[2,0]},{"number":2,"a":[0,6],"b":[1,7]},{"number":3,"a":[6,0],"b":[6,5]},{"number":4,"a":[7,5],"b":[5,7]},{"number":5,"a":[3,5],"b":[5,4]},{"number":6,"a":[2,6],"b":[3,6]},{"number":7,"a":[3,0],"b":[5,0]},{"number":8,"a":[3,1],"b":[3,2]},{"number":9,"a":[5,3],"b":[5,1]}],"solution":{"1":[[0,4],[0,3],[0,2],[0,1],[0,0],[1,0],[1,1],[2,1],[2,0]],"2":[[0,6],[0,7],[1,7]],"3":[[6,0],[7,0],[7,1],[7,2],[7,3],[7,4],[6,4],[6,5]],"4":[[7,5],[7,6],[7,7],[6,7],[6,6],[5,6],[4,6],[4,7],[5,7]],"5":[[3,5],[4,5],[5,5],[5,4]],"6":[[2,6],[2,7],[3,7],[3,6]],"7":[[3,0],[4,0],[5,0]],"8":[[3,1],[3,2]],"9":[[5,3],[5,2],[4,2],[4,1],[5,1]]},"targetTimeSec":270},
    {"id":61,"size":8,"difficulty":"hard","blocked":[[4,3],[6,3],[2,5],[1,4],[7,4],[4,1],[6,5],[0,3]],"pairs":[{"number":1,"a":[4,6],"b":[0,7]},{"number":2,"a":[4,2],"b":[6,7]},{"number":3,"a":[3,7],"b":[5,7]},{"number":4,"a":[7,6],"b":[7,7]},{"number":5,"a":[2,2],"b":[2,4]},{"number":6,"a":[0,2],"b":[3,1]},{"number":7,"a":[7,0],"b":[4,0]},{"number":8,"a":[1,6],"b":[1,5]},{"number":9,"a":[5,3],"b":[7,1]},{"number":10,"a":[7,2],"b":[7,3]}],"solution":{"1":[[4,6],[4,5],[3,5],[3,6],[2,6],[2,7],[1,7],[0,7]],"2":[[4,2],[3,2],[3,3],[3,4],[4,4],[5,4],[5,5],[5,6],[6,6],[6,7]],"3":[[3,7],[4,7],[5,7]],"4":[[7,6],[7,7]],"5":[[2,2],[1,2],[1,3],[2,3],[2,4]],"6":[[0,2],[0,1],[0,0],[1,0],[1,1],[2,1],[2,0],[3,0],[3,1]],"7":[[7,0],[6,0],[5,0],[4,0]],"8":[[1,6],[1,5]],"9":[[5,3],[5,2],[5,1],[6,1],[7,1]],"10":[[7,2],[7,3]]},"targetTimeSec":300},
    {"id":62,"size":8,"difficulty":"hard","blocked":[[1,3],[6,5],[5,1],[6,4],[6,2],[2,6],[0,1],[1,0]],"pairs":[{"number":1,"a":[5,4],"b":[6,3]},{"number":2,"a":[2,0],"b":[1,1]},{"number":3,"a":[5,7],"b":[7,7]},{"number":4,"a":[0,3],"b":[4,4]},{"number":5,"a":[3,5],"b":[3,6]},{"number":6,"a":[1,6],"b":[2,3]},{"number":7,"a":[0,6],"b":[1,4]},{"number":8,"a":[7,2],"b":[7,0]},{"number":9,"a":[6,1],"b":[5,0]},{"number":10,"a":[1,7],"b":[0,7]}],"solution":{"1":[[5,4],[5,5],[5,6],[6,6],[7,6],[7,5],[7,4],[7,3],[6,3]],"2":[[2,0],[3,0],[4,0],[4,1],[3,1],[2,1],[1,1]],"3":[[5,7],[6,7],[7,7]],"4":[[0,3],[0,2],[1,2],[2,2],[3,2],[4,2],[5,2],[5,3],[4,3],[4,4]],"5":[[3,5],[4,5],[4,6],[4,7],[3,7],[3,6]],"6":[[1,6],[1,5],[2,5],[2,4],[3,4],[3,3],[2,3]],"7":[[0,6],[0,5],[0,4],[1,4]],"8":[[7,2],[7,1],[7,0]],"9":[[6,1],[6,0],[5,0]],"10":[[1,7],[0,7]]},"targetTimeSec":300},
    {"id":63,"size":8,"difficulty":"hard","blocked":[[6,6],[1,1],[0,1],[2,5],[0,0],[7,7],[5,1],[3,2]],"pairs":[{"number":1,"a":[4,1],"b":[7,1]},{"number":2,"a":[7,2],"b":[7,6]},{"number":3,"a":[4,3],"b":[4,2]},{"number":4,"a":[4,7],"b":[6,7]},{"number":5,"a":[1,0],"b":[1,3]},{"number":6,"a":[2,7],"b":[1,7]},{"number":7,"a":[6,2],"b":[6,1]},{"number":8,"a":[2,3],"b":[2,4]},{"number":9,"a":[1,5],"b":[0,5]},{"number":10,"a":[5,2],"b":[5,3]}],"solution":{"1":[[4,1],[4,0],[5,0],[6,0],[7,0],[7,1]],"2":[[7,2],[7,3],[6,3],[6,4],[7,4],[7,5],[7,6]],"3":[[4,3],[4,2]],"4":[[4,7],[3,7],[3,6],[3,5],[4,5],[4,6],[5,6],[5,7],[6,7]],"5":[[1,0],[2,0],[3,0],[3,1],[2,1],[2,2],[1,2],[1,3]],"6":[[2,7],[2,6],[1,6],[0,6],[0,7],[1,7]],"7":[[6,2],[6,1]],"8":[[2,3],[3,3],[3,4],[2,4]],"9":[[1,5],[1,4],[0,4],[0,5]],"10":[[5,2],[5,3]]},"targetTimeSec":300},
    {"id":64,"size":8,"difficulty":"hard","blocked":[[0,1],[4,2],[2,0],[2,2],[5,1],[1,6],[6,0],[7,1]],"pairs":[{"number":1,"a":[5,7],"b":[4,6]},{"number":2,"a":[2,1],"b":[0,0]},{"number":3,"a":[7,3],"b":[6,1]},{"number":4,"a":[6,4],"b":[5,2]},{"number":5,"a":[3,2],"b":[4,1]},{"number":6,"a":[1,5],"b":[0,5]},{"number":7,"a":[3,3],"b":[4,3]},{"number":8,"a":[1,2],"b":[0,4]},{"number":9,"a":[4,0],"b":[5,0]},{"number":10,"a":[7,4],"b":[5,4]}],"solution":{"1":[[5,7],[4,7],[4,6]],"2":[[2,1],[1,1],[1,0],[0,0]],"3":[[7,3],[7,2],[6,2],[6,1]],"4":[[6,4],[6,3],[5,3],[5,2]],"5":[[3,2],[3,1],[4,1]],"6":[[1,5],[0,5]],"7":[[3,3],[3,4],[4,4],[4,3]],"8":[[1,2],[0,2],[0,3],[0,4]],"9":[[4,0],[5,0]],"10":[[7,4],[7,5],[6,5],[6,6],[5,6],[5,5],[5,4]]},"targetTimeSec":300},
    {"id":65,"size":8,"difficulty":"hard","blocked":[[5,6],[7,6],[0,0],[6,1],[6,6],[1,2],[4,5],[3,1]],"pairs":[{"number":1,"a":[0,6],"b":[0,7]},{"number":2,"a":[7,2],"b":[7,0]},{"number":3,"a":[2,1],"b":[3,0]},{"number":4,"a":[3,4],"b":[7,5]},{"number":5,"a":[0,5],"b":[0,1]},{"number":6,"a":[3,6],"b":[2,7]},{"number":7,"a":[2,2],"b":[5,2]},{"number":8,"a":[7,7],"b":[4,6]},{"number":9,"a":[5,3],"b":[6,2]},{"number":10,"a":[1,5],"b":[1,7]}],"solution":{"1":[[0,6],[0,7]],"2":[[7,2],[7,1],[7,0]],"3":[[2,1],[1,1],[1,0],[2,0],[3,0]],"4":[[3,4],[3,3],[4,3],[4,4],[5,4],[5,5],[6,5],[6,4],[7,4],[7,5]],"5":[[0,5],[0,4],[0,3],[0,2],[0,1]],"6":[[3,6],[3,5],[2,5],[2,6],[2,7]],"7":[[2,2],[3,2],[4,2],[5,2]],"8":[[7,7],[6,7],[5,7],[4,7],[4,6]],"9":[[5,3],[6,3],[6,2]],"10":[[1,5],[1,6],[1,7]]},"targetTimeSec":300},
    {"id":66,"size":8,"difficulty":"hard","blocked":[[3,6],[0,0],[3,4],[5,3],[5,6],[4,4],[3,1],[7,7]],"pairs":[{"number":1,"a":[3,2],"b":[4,2]},{"number":2,"a":[6,5],"b":[2,6]},{"number":3,"a":[6,3],"b":[7,4]},{"number":4,"a":[5,1],"b":[7,3]},{"number":5,"a":[0,5],"b":[3,5]},{"number":6,"a":[5,4],"b":[4,6]},{"number":7,"a":[0,2],"b":[3,0]},{"number":8,"a":[0,6],"b":[1,6]},{"number":9,"a":[7,0],"b":[7,1]},{"number":10,"a":[0,7],"b":[1,7]}],"solution":{"1":[[3,2],[3,3],[4,3],[4,2]],"2":[[6,5],[7,5],[7,6],[6,6],[6,7],[5,7],[4,7],[3,7],[2,7],[2,6]],"3":[[6,3],[6,4],[7,4]],"4":[[5,1],[6,1],[6,2],[7,2],[7,3]],"5":[[0,5],[0,4],[0,3],[1,3],[2,3],[2,4],[1,4],[1,5],[2,5],[3,5]],"6":[[5,4],[5,5],[4,5],[4,6]],"7":[[0,2],[0,1],[1,1],[1,2],[2,2],[2,1],[2,0],[3,0]],"8":[[0,6],[1,6]],"9":[[7,0],[7,1]],"10":[[0,7],[1,7]]},"targetTimeSec":300},
    {"id":67,"size":8,"difficulty":"hard","blocked":[[3,4],[2,5],[5,2],[0,6],[7,7],[0,5],[4,1],[1,1]],"pairs":[{"number":1,"a":[4,4],"b":[3,3]},{"number":2,"a":[0,0],"b":[5,0]},{"number":3,"a":[4,7],"b":[7,5]},{"number":4,"a":[6,1],"b":[5,1]},{"number":5,"a":[6,0],"b":[6,2]},{"number":6,"a":[3,7],"b":[2,7]},{"number":7,"a":[1,7],"b":[0,7]},{"number":8,"a":[7,3],"b":[6,3]},{"number":9,"a":[1,3],"b":[0,3]},{"number":10,"a":[1,5],"b":[5,6]}],"solution":{"1":[[4,4],[5,4],[5,3],[4,3],[4,2],[3,2],[3,3]],"2":[[0,0],[0,1],[0,2],[1,2],[2,2],[2,1],[3,1],[3,0],[4,0],[5,0]],"3":[[4,7],[5,7],[6,7],[6,6],[7,6],[7,5]],"4":[[6,1],[5,1]],"5":[[6,0],[7,0],[7,1],[7,2],[6,2]],"6":[[3,7],[2,7]],"7":[[1,7],[0,7]],"8":[[7,3],[7,4],[6,4],[6,3]],"9":[[1,3],[1,4],[0,4],[0,3]],"10":[[1,5],[1,6],[2,6],[3,6],[3,5],[4,5],[5,5],[5,6]]},"targetTimeSec":300},
    {"id":68,"size":8,"difficulty":"hard","blocked":[[6,6],[7,7],[7,6],[5,7],[7,2],[1,6],[2,4],[7,5]],"pairs":[{"number":1,"a":[0,2],"b":[1,1]},{"number":2,"a":[3,3],"b":[3,2]},{"number":3,"a":[6,2],"b":[3,5]},{"number":4,"a":[5,1],"b":[4,0]},{"number":5,"a":[2,1],"b":[2,0]},{"number":6,"a":[5,6],"b":[5,3]},{"number":7,"a":[3,7],"b":[4,7]},{"number":8,"a":[2,2],"b":[1,2]},{"number":9,"a":[1,4],"b":[0,3]},{"number":10,"a":[1,5],"b":[2,5]}],"solution":{"1":[[0,2],[0,1],[0,0],[1,0],[1,1]],"2":[[3,3],[3,2]],"3":[[6,2],[5,2],[4,2],[4,3],[4,4],[3,4],[3,5]],"4":[[5,1],[6,1],[7,1],[7,0],[6,0],[5,0],[4,0]],"5":[[2,1],[2,0]],"6":[[5,6],[4,6],[4,5],[5,5],[6,5],[6,4],[7,4],[7,3],[6,3],[5,3]],"7":[[3,7],[4,7]],"8":[[2,2],[2,3],[1,3],[1,2]],"9":[[1,4],[0,4],[0,3]],"10":[[1,5],[0,5],[0,6],[0,7],[1,7],[2,7],[2,6],[2,5]]},"targetTimeSec":300},
    {"id":69,"size":8,"difficulty":"hard","blocked":[[6,2],[1,1],[4,1],[5,2],[1,7],[1,5],[7,7],[3,3]],"pairs":[{"number":1,"a":[2,7],"b":[0,7]},{"number":2,"a":[5,3],"b":[7,6]},{"number":3,"a":[3,1],"b":[3,6]},{"number":4,"a":[0,2],"b":[0,4]},{"number":5,"a":[3,0],"b":[5,0]},{"number":6,"a":[6,6],"b":[5,6]},{"number":7,"a":[1,2],"b":[2,0]},{"number":8,"a":[6,0],"b":[7,2]},{"number":9,"a":[1,4],"b":[3,4]},{"number":10,"a":[1,0],"b":[0,1]}],"solution":{"1":[[2,7],[2,6],[1,6],[0,6],[0,7]],"2":[[5,3],[6,3],[7,3],[7,4],[6,4],[5,4],[5,5],[6,5],[7,5],[7,6]],"3":[[3,1],[3,2],[4,2],[4,3],[4,4],[4,5],[4,6],[4,7],[3,7],[3,6]],"4":[[0,2],[0,3],[0,4]],"5":[[3,0],[4,0],[5,0]],"6":[[6,6],[6,7],[5,7],[5,6]],"7":[[1,2],[2,2],[2,1],[2,0]],"8":[[6,0],[7,0],[7,1],[7,2]],"9":[[1,4],[2,4],[2,5],[3,5],[3,4]],"10":[[1,0],[0,0],[0,1]]},"targetTimeSec":300},
    {"id":70,"size":8,"difficulty":"hard","blocked":[[7,0],[1,3],[2,3],[7,7],[6,4],[2,4],[5,5],[0,3]],"pairs":[{"number":1,"a":[6,3],"b":[5,1]},{"number":2,"a":[7,4],"b":[7,3]},{"number":3,"a":[1,0],"b":[4,4]},{"number":4,"a":[4,1],"b":[1,1]},{"number":5,"a":[1,5],"b":[2,5]},{"number":6,"a":[2,0],"b":[4,0]},{"number":7,"a":[6,7],"b":[2,7]},{"number":8,"a":[4,5],"b":[6,6]},{"number":9,"a":[7,6],"b":[6,5]},{"number":10,"a":[5,2],"b":[4,3]}],"solution":{"1":[[6,3],[6,2],[7,2],[7,1],[6,1],[5,1]],"2":[[7,4],[7,3]],"3":[[1,0],[0,0],[0,1],[0,2],[1,2],[2,2],[3,2],[3,3],[3,4],[4,4]],"4":[[4,1],[3,1],[2,1],[1,1]],"5":[[1,5],[1,4],[0,4],[0,5],[0,6],[0,7],[1,7],[1,6],[2,6],[2,5]],"6":[[2,0],[3,0],[4,0]],"7":[[6,7],[5,7],[4,7],[3,7],[2,7]],"8":[[4,5],[3,5],[3,6],[4,6],[5,6],[6,6]],"9":[[7,6],[7,5],[6,5]],"10":[[5,2],[4,2],[4,3]]},"targetTimeSec":300},
    {"id":71,"size":8,"difficulty":"hard","blocked":[[6,2],[0,1],[2,0],[5,6],[1,1],[0,0],[5,4],[0,3]],"pairs":[{"number":1,"a":[1,3],"b":[0,2]},{"number":2,"a":[4,7],"b":[5,7]},{"number":3,"a":[7,6],"b":[6,6]},{"number":4,"a":[4,4],"b":[3,6]},{"number":5,"a":[1,7],"b":[0,6]},{"number":6,"a":[4,2],"b":[4,3]},{"number":7,"a":[2,3],"b":[2,4]},{"number":8,"a":[0,5],"b":[1,6]},{"number":9,"a":[4,1],"b":[4,0]},{"number":10,"a":[7,4],"b":[7,3]},{"number":11,"a":[3,7],"b":[2,6]}],"solution":{"1":[[1,3],[1,2],[0,2]],"2":[[4,7],[5,7]],"3":[[7,6],[6,6]],"4":[[4,4],[4,5],[4,6],[3,6]],"5":[[1,7],[0,7],[0,6]],"6":[[4,2],[5,2],[5,3],[4,3]],"7":[[2,3],[2,2],[2,1],[3,1],[3,2],[3,3],[3,4],[3,5],[2,5],[2,4]],"8":[[0,5],[0,4],[1,4],[1,5],[1,6]],"9":[[4,1],[4,0]],"10":[[7,4],[6,4],[6,3],[7,3]],"11":[[3,7],[2,7],[2,6]]},"targetTimeSec":330},
    {"id":72,"size":8,"difficulty":"hard","blocked":[[7,5],[2,3],[3,5],[5,3],[5,4],[5,1],[5,0],[3,4]],"pairs":[{"number":1,"a":[7,2],"b":[5,7]},{"number":2,"a":[2,5],"b":[1,3]},{"number":3,"a":[1,2],"b":[2,2]},{"number":4,"a":[4,3],"b":[3,3]},{"number":5,"a":[3,2],"b":[4,2]},{"number":6,"a":[0,7],"b":[0,6]},{"number":7,"a":[7,1],"b":[7,0]},{"number":8,"a":[3,0],"b":[3,1]},{"number":9,"a":[2,6],"b":[1,6]},{"number":10,"a":[3,7],"b":[3,6]},{"number":11,"a":[5,6],"b":[7,7]}],"solution":{"1":[[7,2],[7,3],[7,4],[6,4],[6,5],[5,5],[4,5],[4,6],[4,7],[5,7]],"2":[[2,5],[2,4],[1,4],[1,3]],"3":[[1,2],[1,1],[1,0],[2,0],[2,1],[2,2]],"4":[[4,3],[3,3]],"5":[[3,2],[4,2]],"6":[[0,7],[0,6]],"7":[[7,1],[7,0]],"8":[[3,0],[4,0],[4,1],[3,1]],"9":[[2,6],[2,7],[1,7],[1,6]],"10":[[3,7],[3,6]],"11":[[5,6],[6,6],[7,6],[7,7]]},"targetTimeSec":330},
    {"id":73,"size":8,"difficulty":"hard","blocked":[[6,2],[7,4],[6,1],[7,0],[5,3],[7,1],[1,7],[6,5]],"pairs":[{"number":1,"a":[0,5],"b":[0,6]},{"number":2,"a":[0,1],"b":[0,2]},{"number":3,"a":[7,7],"b":[6,7]},{"number":4,"a":[4,6],"b":[7,5]},{"number":5,"a":[2,3],"b":[2,6]},{"number":6,"a":[5,0],"b":[0,0]},{"number":7,"a":[2,2],"b":[5,1]},{"number":8,"a":[4,3],"b":[3,2]},{"number":9,"a":[3,7],"b":[2,7]},{"number":10,"a":[5,5],"b":[7,2]},{"number":11,"a":[3,4],"b":[3,6]}],"solution":{"1":[[0,5],[0,6]],"2":[[0,1],[0,2]],"3":[[7,7],[6,7]],"4":[[4,6],[4,7],[5,7],[5,6],[6,6],[7,6],[7,5]],"5":[[2,3],[1,3],[0,3],[0,4],[1,4],[2,4],[2,5],[1,5],[1,6],[2,6]],"6":[[5,0],[4,0],[3,0],[2,0],[1,0],[0,0]],"7":[[2,2],[1,2],[1,1],[2,1],[3,1],[4,1],[4,2],[5,2],[5,1]],"8":[[4,3],[3,3],[3,2]],"9":[[3,7],[2,7]],"10":[[5,5],[4,5],[4,4],[5,4],[6,4],[6,3],[7,3],[7,2]],"11":[[3,4],[3,5],[3,6]]},"targetTimeSec":330},
    {"id":74,"size":8,"difficulty":"hard","blocked":[[7,1],[1,0],[0,4],[1,3],[0,3],[7,2],[5,5],[5,6]],"pairs":[{"number":1,"a":[7,0],"b":[6,1]},{"number":2,"a":[1,1],"b":[0,1]},{"number":3,"a":[3,1],"b":[4,1]},{"number":4,"a":[4,4],"b":[6,2]},{"number":5,"a":[2,2],"b":[2,0]},{"number":6,"a":[4,2],"b":[5,2]},{"number":7,"a":[7,6],"b":[0,6]},{"number":8,"a":[3,6],"b":[3,5]},{"number":9,"a":[1,5],"b":[3,4]},{"number":10,"a":[1,2],"b":[0,2]},{"number":11,"a":[2,6],"b":[1,6]}],"solution":{"1":[[7,0],[6,0],[5,0],[5,1],[6,1]],"2":[[1,1],[0,1]],"3":[[3,1],[3,0],[4,0],[4,1]],"4":[[4,4],[5,4],[6,4],[6,5],[7,5],[7,4],[7,3],[6,3],[6,2]],"5":[[2,2],[2,1],[2,0]],"6":[[4,2],[3,2],[3,3],[4,3],[5,3],[5,2]],"7":[[7,6],[6,6],[6,7],[5,7],[4,7],[3,7],[2,7],[1,7],[0,7],[0,6]],"8":[[3,6],[3,5]],"9":[[1,5],[1,4],[2,4],[3,4]],"10":[[1,2],[0,2]],"11":[[2,6],[1,6]]},"targetTimeSec":330},
    {"id":75,"size":8,"difficulty":"hard","blocked":[[5,3],[5,4],[7,5],[0,0],[0,4],[3,2],[1,5],[7,3]],"pairs":[{"number":1,"a":[6,2],"b":[7,4]},{"number":2,"a":[3,4],"b":[4,4]},{"number":3,"a":[1,7],"b":[0,5]},{"number":4,"a":[3,7],"b":[1,6]},{"number":5,"a":[6,5],"b":[3,3]},{"number":6,"a":[5,7],"b":[3,6]},{"number":7,"a":[6,1],"b":[7,1]},{"number":8,"a":[7,0],"b":[4,3]},{"number":9,"a":[5,6],"b":[7,6]},{"number":10,"a":[4,1],"b":[0,3]},{"number":11,"a":[0,1],"b":[2,0]}],"solution":{"1":[[6,2],[6,3],[6,4],[7,4]],"2":[[3,4],[4,4]],"3":[[1,7],[0,7],[0,6],[0,5]],"4":[[3,7],[2,7],[2,6],[1,6]],"5":[[6,5],[5,5],[4,5],[3,5],[2,5],[2,4],[1,4],[1,3],[2,3],[3,3]],"6":[[5,7],[4,7],[4,6],[3,6]],"7":[[6,1],[7,1]],"8":[[7,0],[6,0],[5,0],[5,1],[5,2],[4,2],[4,3]],"9":[[5,6],[6,6],[6,7],[7,7],[7,6]],"10":[[4,1],[4,0],[3,0],[3,1],[2,1],[2,2],[1,2],[0,2],[0,3]],"11":[[0,1],[1,1],[1,0],[2,0]]},"targetTimeSec":330},
    {"id":76,"size":8,"difficulty":"hard","blocked":[[7,7],[3,7],[6,3],[6,4],[3,0],[4,0],[1,6],[6,7]],"pairs":[{"number":1,"a":[2,2],"b":[4,2]},{"number":2,"a":[3,5],"b":[3,6]},{"number":3,"a":[5,1],"b":[4,3]},{"number":4,"a":[0,1],"b":[1,3]},{"number":5,"a":[0,6],"b":[0,5]},{"number":6,"a":[1,7],"b":[0,7]},{"number":7,"a":[7,6],"b":[7,4]},{"number":8,"a":[0,4],"b":[2,5]},{"number":9,"a":[2,4],"b":[5,6]},{"number":10,"a":[5,7],"b":[4,7]},{"number":11,"a":[7,2],"b":[7,3]}],"solution":{"1":[[2,2],[3,2],[3,1],[4,1],[4,2]],"2":[[3,5],[3,6]],"3":[[5,1],[5,0],[6,0],[6,1],[6,2],[5,2],[5,3],[4,3]],"4":[[0,1],[0,0],[1,0],[2,0],[2,1],[1,1],[1,2],[0,2],[0,3],[1,3]],"5":[[0,6],[0,5]],"6":[[1,7],[0,7]],"7":[[7,6],[6,6],[6,5],[7,5],[7,4]],"8":[[0,4],[1,4],[1,5],[2,5]],"9":[[2,4],[2,3],[3,3],[3,4],[4,4],[5,4],[5,5],[4,5],[4,6],[5,6]],"10":[[5,7],[4,7]],"11":[[7,2],[7,3]]},"targetTimeSec":330},
    {"id":77,"size":8,"difficulty":"hard","blocked":[[3,5],[2,4],[7,4],[7,3],[2,2],[7,6],[0,0],[2,0]],"pairs":[{"number":1,"a":[0,4],"b":[0,5]},{"number":2,"a":[1,2],"b":[1,0]},{"number":3,"a":[1,7],"b":[2,7]},{"number":4,"a":[2,5],"b":[4,6]},{"number":5,"a":[5,4],"b":[6,3]},{"number":6,"a":[3,2],"b":[4,3]},{"number":7,"a":[6,0],"b":[7,2]},{"number":8,"a":[3,3],"b":[7,5]},{"number":9,"a":[7,7],"b":[4,7]},{"number":10,"a":[3,0],"b":[4,0]},{"number":11,"a":[1,3],"b":[2,3]}],"solution":{"1":[[0,4],[1,4],[1,5],[1,6],[0,6],[0,5]],"2":[[1,2],[1,1],[1,0]],"3":[[1,7],[2,7]],"4":[[2,5],[2,6],[3,6],[4,6]],"5":[[5,4],[6,4],[6,3]],"6":[[3,2],[4,2],[4,3]],"7":[[6,0],[5,0],[5,1],[5,2],[6,2],[7,2]],"8":[[3,3],[3,4],[4,4],[4,5],[5,5],[5,6],[6,6],[6,5],[7,5]],"9":[[7,7],[6,7],[5,7],[4,7]],"10":[[3,0],[4,0]],"11":[[1,3],[2,3]]},"targetTimeSec":330},
    {"id":78,"size":8,"difficulty":"hard","blocked":[[7,5],[5,3],[4,6],[0,5],[4,4],[0,7],[7,0],[1,2]],"pairs":[{"number":1,"a":[2,4],"b":[3,6]},{"number":2,"a":[7,2],"b":[2,2]},{"number":3,"a":[1,1],"b":[0,1]},{"number":4,"a":[7,7],"b":[7,6]},{"number":5,"a":[6,7],"b":[2,5]},{"number":6,"a":[5,0],"b":[6,0]},{"number":7,"a":[0,3],"b":[0,2]},{"number":8,"a":[1,7],"b":[0,6]},{"number":9,"a":[6,5],"b":[6,6]},{"number":10,"a":[1,5],"b":[0,4]},{"number":11,"a":[5,1],"b":[4,1]}],"solution":{"1":[[2,4],[3,4],[3,5],[3,6]],"2":[[7,2],[7,1],[6,1],[6,2],[5,2],[4,2],[4,3],[3,3],[3,2],[2,2]],"3":[[1,1],[0,1]],"4":[[7,7],[7,6]],"5":[[6,7],[5,7],[4,7],[3,7],[2,7],[2,6],[2,5]],"6":[[5,0],[6,0]],"7":[[0,3],[0,2]],"8":[[1,7],[1,6],[0,6]],"9":[[6,5],[6,6]],"10":[[1,5],[1,4],[0,4]],"11":[[5,1],[4,1]]},"targetTimeSec":330},
    {"id":79,"size":8,"difficulty":"hard","blocked":[[5,0],[6,6],[7,4],[2,6],[2,1],[5,4],[4,5],[2,3]],"pairs":[{"number":1,"a":[4,0],"b":[3,1]},{"number":2,"a":[1,3],"b":[0,4]},{"number":3,"a":[5,1],"b":[4,3]},{"number":4,"a":[5,6],"b":[4,7]},{"number":5,"a":[0,6],"b":[1,7]},{"number":6,"a":[5,3],"b":[6,4]},{"number":7,"a":[4,4],"b":[0,5]},{"number":8,"a":[1,1],"b":[2,2]},{"number":9,"a":[4,6],"b":[3,6]},{"number":10,"a":[0,1],"b":[0,2]},{"number":11,"a":[2,7],"b":[3,7]}],"solution":{"1":[[4,0],[3,0],[3,1]],"2":[[1,3],[0,3],[0,4]],"3":[[5,1],[4,1],[4,2],[3,2],[3,3],[4,3]],"4":[[5,6],[5,5],[6,5],[7,5],[7,6],[7,7],[6,7],[5,7],[4,7]],"5":[[0,6],[0,7],[1,7]],"6":[[5,3],[5,2],[6,2],[6,1],[7,1],[7,2],[7,3],[6,3],[6,4]],"7":[[4,4],[3,4],[3,5],[2,5],[2,4],[1,4],[1,5],[0,5]],"8":[[1,1],[1,2],[2,2]],"9":[[4,6],[3,6]],"10":[[0,1],[0,2]],"11":[[2,7],[3,7]]},"targetTimeSec":330},
    {"id":80,"size":8,"difficulty":"hard","blocked":[[5,3],[1,6],[0,4],[7,5],[4,3],[5,5],[6,2],[6,6]],"pairs":[{"number":1,"a":[4,0],"b":[7,0]},{"number":2,"a":[1,7],"b":[3,7]},{"number":3,"a":[5,6],"b":[5,7]},{"number":4,"a":[2,3],"b":[0,5]},{"number":5,"a":[0,1],"b":[5,1]},{"number":6,"a":[4,7],"b":[4,4]},{"number":7,"a":[0,3],"b":[0,2]},{"number":8,"a":[4,2],"b":[5,2]},{"number":9,"a":[3,2],"b":[2,2]},{"number":10,"a":[7,4],"b":[5,4]},{"number":11,"a":[7,6],"b":[6,7]}],"solution":{"1":[[4,0],[5,0],[6,0],[6,1],[7,1],[7,0]],"2":[[1,7],[2,7],[3,7]],"3":[[5,6],[5,7]],"4":[[2,3],[2,4],[1,4],[1,5],[0,5]],"5":[[0,1],[0,0],[1,0],[1,1],[2,1],[2,0],[3,0],[3,1],[4,1],[5,1]],"6":[[4,7],[4,6],[3,6],[2,6],[2,5],[3,5],[4,5],[4,4]],"7":[[0,3],[1,3],[1,2],[0,2]],"8":[[4,2],[5,2]],"9":[[3,2],[2,2]],"10":[[7,4],[6,4],[5,4]],"11":[[7,6],[7,7],[6,7]]},"targetTimeSec":330},
    {"id":81,"size":9,"difficulty":"hard","blocked":[[4,4],[6,8],[8,4],[6,7],[8,6],[1,5],[6,3],[7,3],[0,0],[8,3]],"pairs":[{"number":1,"a":[2,6],"b":[0,4]},{"number":2,"a":[7,8],"b":[7,7]},{"number":3,"a":[2,1],"b":[5,0]},{"number":4,"a":[4,2],"b":[6,4]},{"number":5,"a":[4,7],"b":[2,7]},{"number":6,"a":[1,8],"b":[1,7]},{"number":7,"a":[8,2],"b":[6,1]},{"number":8,"a":[7,2],"b":[7,1]},{"number":9,"a":[5,5],"b":[3,4]},{"number":10,"a":[7,6],"b":[6,6]},{"number":11,"a":[6,5],"b":[7,4]},{"number":12,"a":[1,3],"b":[0,3]}],"solution":{"1":[[2,6],[1,6],[0,6],[0,5],[0,4]],"2":[[7,8],[8,8],[8,7],[7,7]],"3":[[2,1],[2,2],[1,2],[0,2],[0,1],[1,1],[1,0],[2,0],[3,0],[4,0],[5,0]],"4":[[4,2],[4,1],[3,1],[3,2],[3,3],[4,3],[5,3],[5,4],[6,4]],"5":[[4,7],[4,8],[5,8],[5,7],[5,6],[4,6],[3,6],[3,7],[3,8],[2,8],[2,7]],"6":[[1,8],[0,8],[0,7],[1,7]],"7":[[8,2],[8,1],[8,0],[7,0],[6,0],[6,1]],"8":[[7,2],[7,1]],"9":[[5,5],[4,5],[3,5],[3,4]],"10":[[7,6],[6,6]],"11":[[6,5],[7,5],[7,4]],"12":[[1,3],[0,3]]},"targetTimeSec":360},
    {"id":82,"size":9,"difficulty":"hard","blocked":[[5,1],[8,3],[5,0],[3,5],[6,4],[5,7],[1,1],[3,1],[1,3],[5,8]],"pairs":[{"number":1,"a":[7,8],"b":[8,7]},{"number":2,"a":[1,6],"b":[2,1]},{"number":3,"a":[1,7],"b":[0,7]},{"number":4,"a":[3,3],"b":[2,3]},{"number":5,"a":[3,6],"b":[2,5]},{"number":6,"a":[6,2],"b":[6,0]},{"number":7,"a":[5,5],"b":[4,7]},{"number":8,"a":[4,2],"b":[4,4]},{"number":9,"a":[6,6],"b":[8,6]},{"number":10,"a":[3,2],"b":[1,2]},{"number":11,"a":[3,7],"b":[4,8]},{"number":12,"a":[2,4],"b":[3,4]}],"solution":{"1":[[7,8],[8,8],[8,7]],"2":[[1,6],[0,6],[0,5],[0,4],[0,3],[0,2],[0,1],[0,0],[1,0],[2,0],[2,1]],"3":[[1,7],[1,8],[0,8],[0,7]],"4":[[3,3],[2,3]],"5":[[3,6],[2,6],[2,5]],"6":[[6,2],[6,3],[7,3],[7,2],[8,2],[8,1],[8,0],[7,0],[7,1],[6,1],[6,0]],"7":[[5,5],[5,6],[4,6],[4,7]],"8":[[4,2],[5,2],[5,3],[4,3],[4,4]],"9":[[6,6],[6,5],[7,5],[7,4],[8,4],[8,5],[8,6]],"10":[[3,2],[2,2],[1,2]],"11":[[3,7],[2,7],[2,8],[3,8],[4,8]],"12":[[2,4],[3,4]]},"targetTimeSec":360},
    {"id":83,"size":9,"difficulty":"hard","blocked":[[5,4],[3,2],[2,7],[4,8],[0,2],[4,7],[0,1],[2,3],[6,8],[8,6]],"pairs":[{"number":1,"a":[6,6],"b":[5,6]},{"number":2,"a":[2,0],"b":[0,0]},{"number":3,"a":[5,3],"b":[4,3]},{"number":4,"a":[8,8],"b":[8,7]},{"number":5,"a":[2,5],"b":[3,3]},{"number":6,"a":[1,5],"b":[0,6]},{"number":7,"a":[8,2],"b":[8,3]},{"number":8,"a":[8,0],"b":[5,1]},{"number":9,"a":[4,1],"b":[5,0]},{"number":10,"a":[6,2],"b":[7,3]},{"number":11,"a":[8,4],"b":[8,5]},{"number":12,"a":[2,4],"b":[1,3]}],"solution":{"1":[[6,6],[7,6],[7,7],[6,7],[5,7],[5,6]],"2":[[2,0],[3,0],[3,1],[2,1],[2,2],[1,2],[1,1],[1,0],[0,0]],"3":[[5,3],[6,3],[6,4],[6,5],[5,5],[4,5],[4,4],[4,3]],"4":[[8,8],[8,7]],"5":[[2,5],[3,5],[3,4],[3,3]],"6":[[1,5],[0,5],[0,6]],"7":[[8,2],[8,3]],"8":[[8,0],[8,1],[7,1],[7,0],[6,0],[6,1],[5,1]],"9":[[4,1],[4,0],[5,0]],"10":[[6,2],[7,2],[7,3]],"11":[[8,4],[7,4],[7,5],[8,5]],"12":[[2,4],[1,4],[1,3]]},"targetTimeSec":360},
    {"id":84,"size":9,"difficulty":"hard","blocked":[[0,0],[2,3],[5,5],[3,1],[1,3],[3,8],[6,4],[8,0],[0,3],[4,5]],"pairs":[{"number":1,"a":[8,8],"b":[8,3]},{"number":2,"a":[4,3],"b":[4,4]},{"number":3,"a":[7,5],"b":[7,3]},{"number":4,"a":[3,5],"b":[6,5]},{"number":5,"a":[4,7],"b":[7,6]},{"number":6,"a":[2,4],"b":[3,2]},{"number":7,"a":[2,1],"b":[0,2]},{"number":8,"a":[0,1],"b":[4,0]},{"number":9,"a":[2,8],"b":[0,5]},{"number":10,"a":[2,6],"b":[0,4]},{"number":11,"a":[6,1],"b":[5,4]},{"number":12,"a":[3,7],"b":[1,7]}],"solution":{"1":[[8,8],[8,7],[8,6],[8,5],[8,4],[8,3]],"2":[[4,3],[4,4]],"3":[[7,5],[7,4],[7,3]],"4":[[3,5],[3,6],[4,6],[5,6],[6,6],[6,5]],"5":[[4,7],[4,8],[5,8],[5,7],[6,7],[7,7],[7,6]],"6":[[2,4],[3,4],[3,3],[3,2]],"7":[[2,1],[2,2],[1,2],[0,2]],"8":[[0,1],[1,1],[1,0],[2,0],[3,0],[4,0]],"9":[[2,8],[1,8],[0,8],[0,7],[0,6],[0,5]],"10":[[2,6],[2,5],[1,5],[1,4],[0,4]],"11":[[6,1],[5,1],[4,1],[4,2],[5,2],[5,3],[5,4]],"12":[[3,7],[2,7],[1,7]]},"targetTimeSec":360},
    {"id":85,"size":9,"difficulty":"hard","blocked":[[7,6],[5,7],[8,3],[7,5],[5,2],[8,5],[6,5],[0,1],[8,2],[2,5]],"pairs":[{"number":1,"a":[4,7],"b":[6,6]},{"number":2,"a":[1,5],"b":[1,1]},{"number":3,"a":[2,3],"b":[2,2]},{"number":4,"a":[1,8],"b":[2,7]},{"number":5,"a":[3,6],"b":[4,6]},{"number":6,"a":[4,2],"b":[4,0]},{"number":7,"a":[3,1],"b":[2,0]},{"number":8,"a":[8,1],"b":[6,4]},{"number":9,"a":[1,0],"b":[0,0]},{"number":10,"a":[5,6],"b":[5,5]},{"number":11,"a":[6,0],"b":[5,0]},{"number":12,"a":[3,7],"b":[2,8]}],"solution":{"1":[[4,7],[4,8],[5,8],[6,8],[6,7],[6,6]],"2":[[1,5],[0,5],[0,4],[0,3],[0,2],[1,2],[1,1]],"3":[[2,3],[1,3],[1,4],[2,4],[3,4],[3,3],[3,2],[2,2]],"4":[[1,8],[0,8],[0,7],[0,6],[1,6],[1,7],[2,7]],"5":[[3,6],[3,5],[4,5],[4,6]],"6":[[4,2],[4,3],[4,4],[5,4],[5,3],[6,3],[6,2],[6,1],[5,1],[4,1],[4,0]],"7":[[3,1],[3,0],[2,0]],"8":[[8,1],[8,0],[7,0],[7,1],[7,2],[7,3],[7,4],[6,4]],"9":[[1,0],[0,0]],"10":[[5,6],[5,5]],"11":[[6,0],[5,0]],"12":[[3,7],[3,8],[2,8]]},"targetTimeSec":360},
    {"id":86,"size":9,"difficulty":"hard","blocked":[[4,5],[1,0],[2,8],[7,2],[0,1],[2,5],[7,7],[1,7],[8,0],[8,3]],"pairs":[{"number":1,"a":[0,5],"b":[1,8]},{"number":2,"a":[6,3],"b":[8,6]},{"number":3,"a":[3,3],"b":[2,0]},{"number":4,"a":[4,4],"b":[4,0]},{"number":5,"a":[6,5],"b":[3,8]},{"number":6,"a":[3,4],"b":[3,7]},{"number":7,"a":[0,2],"b":[1,6]},{"number":8,"a":[1,2],"b":[1,1]},{"number":9,"a":[7,1],"b":[8,2]},{"number":10,"a":[7,0],"b":[5,5]},{"number":11,"a":[1,3],"b":[2,4]},{"number":12,"a":[6,8],"b":[5,8]}],"solution":{"1":[[0,5],[0,6],[0,7],[0,8],[1,8]],"2":[[6,3],[7,3],[7,4],[8,4],[8,5],[8,6]],"3":[[3,3],[3,2],[3,1],[3,0],[2,0]],"4":[[4,4],[4,3],[4,2],[4,1],[5,1],[5,0],[4,0]],"5":[[6,5],[7,5],[7,6],[6,6],[6,7],[5,7],[5,6],[4,6],[4,7],[4,8],[3,8]],"6":[[3,4],[3,5],[3,6],[2,6],[2,7],[3,7]],"7":[[0,2],[0,3],[0,4],[1,4],[1,5],[1,6]],"8":[[1,2],[2,2],[2,1],[1,1]],"9":[[7,1],[8,1],[8,2]],"10":[[7,0],[6,0],[6,1],[6,2],[5,2],[5,3],[5,4],[5,5]],"11":[[1,3],[2,3],[2,4]],"12":[[6,8],[5,8]]},"targetTimeSec":360},
    {"id":87,"size":9,"difficulty":"hard","blocked":[[8,0],[6,3],[3,6],[8,3],[2,7],[0,0],[6,2],[8,1],[3,2],[2,8]],"pairs":[{"number":1,"a":[1,3],"b":[0,1]},{"number":2,"a":[1,4],"b":[2,4]},{"number":3,"a":[4,0],"b":[5,1]},{"number":4,"a":[3,0],"b":[6,5]},{"number":5,"a":[3,4],"b":[4,6]},{"number":6,"a":[6,7],"b":[8,8]},{"number":7,"a":[2,3],"b":[3,3]},{"number":8,"a":[6,8],"b":[7,7]},{"number":9,"a":[2,2],"b":[1,2]},{"number":10,"a":[2,1],"b":[1,1]},{"number":11,"a":[8,2],"b":[7,4]},{"number":12,"a":[3,8],"b":[5,8]}],"solution":{"1":[[1,3],[0,3],[0,2],[0,1]],"2":[[1,4],[0,4],[0,5],[1,5],[1,6],[2,6],[2,5],[2,4]],"3":[[4,0],[5,0],[6,0],[7,0],[7,1],[6,1],[5,1]],"4":[[3,0],[3,1],[4,1],[4,2],[5,2],[5,3],[4,3],[4,4],[5,4],[6,4],[6,5]],"5":[[3,4],[3,5],[4,5],[5,5],[5,6],[4,6]],"6":[[6,7],[6,6],[7,6],[8,6],[8,7],[8,8]],"7":[[2,3],[3,3]],"8":[[6,8],[7,8],[7,7]],"9":[[2,2],[1,2]],"10":[[2,1],[2,0],[1,0],[1,1]],"11":[[8,2],[7,2],[7,3],[7,4]],"12":[[3,8],[3,7],[4,7],[4,8],[5,8]]},"targetTimeSec":360},
    {"id":88,"size":9,"difficulty":"hard","blocked":[[6,6],[0,0],[5,4],[6,1],[1,3],[4,6],[3,7],[7,6],[3,6],[7,7]],"pairs":[{"number":1,"a":[0,2],"b":[2,3]},{"number":2,"a":[6,7],"b":[7,8]},{"number":3,"a":[3,1],"b":[2,1]},{"number":4,"a":[2,6],"b":[3,8]},{"number":5,"a":[7,1],"b":[7,0]},{"number":6,"a":[0,4],"b":[0,3]},{"number":7,"a":[3,3],"b":[3,2]},{"number":8,"a":[7,2],"b":[6,2]},{"number":9,"a":[5,1],"b":[6,0]},{"number":10,"a":[0,8],"b":[3,5]},{"number":11,"a":[3,4],"b":[4,4]},{"number":12,"a":[5,3],"b":[4,3]}],"solution":{"1":[[0,2],[0,1],[1,1],[1,2],[2,2],[2,3]],"2":[[6,7],[5,7],[4,7],[4,8],[5,8],[6,8],[7,8]],"3":[[3,1],[2,1]],"4":[[2,6],[2,7],[2,8],[3,8]],"5":[[7,1],[7,0]],"6":[[0,4],[0,3]],"7":[[3,3],[3,2]],"8":[[7,2],[6,2]],"9":[[5,1],[5,0],[6,0]],"10":[[0,8],[1,8],[1,7],[0,7],[0,6],[0,5],[1,5],[1,4],[2,4],[2,5],[3,5]],"11":[[3,4],[4,4]],"12":[[5,3],[5,2],[4,2],[4,3]]},"targetTimeSec":360},
    {"id":89,"size":9,"difficulty":"hard","blocked":[[0,7],[6,8],[8,4],[1,4],[0,1],[3,3],[0,6],[1,1],[7,6],[4,4]],"pairs":[{"number":1,"a":[6,7],"b":[8,6]},{"number":2,"a":[2,2],"b":[5,3]},{"number":3,"a":[6,2],"b":[6,0]},{"number":4,"a":[1,5],"b":[0,5]},{"number":5,"a":[2,3],"b":[3,5]},{"number":6,"a":[8,1],"b":[8,0]},{"number":7,"a":[6,4],"b":[4,6]},{"number":8,"a":[5,8],"b":[4,8]},{"number":9,"a":[1,6],"b":[0,8]},{"number":10,"a":[1,0],"b":[0,0]},{"number":11,"a":[6,5],"b":[5,6]},{"number":12,"a":[4,1],"b":[5,0]}],"solution":{"1":[[6,7],[7,7],[7,8],[8,8],[8,7],[8,6]],"2":[[2,2],[3,2],[4,2],[4,3],[5,3]],"3":[[6,2],[5,2],[5,1],[6,1],[6,0]],"4":[[1,5],[0,5]],"5":[[2,3],[2,4],[3,4],[3,5]],"6":[[8,1],[8,0]],"7":[[6,4],[5,4],[5,5],[4,5],[4,6]],"8":[[5,8],[4,8]],"9":[[1,6],[1,7],[1,8],[0,8]],"10":[[1,0],[0,0]],"11":[[6,5],[6,6],[5,6]],"12":[[4,1],[4,0],[5,0]]},"targetTimeSec":360},
    {"id":90,"size":9,"difficulty":"hard","blocked":[[0,1],[1,3],[4,7],[1,4],[1,8],[7,2],[0,8],[2,0],[6,2],[6,1]],"pairs":[{"number":1,"a":[1,6],"b":[0,6]},{"number":2,"a":[4,6],"b":[3,8]},{"number":3,"a":[7,3],"b":[7,0]},{"number":4,"a":[5,2],"b":[5,0]},{"number":5,"a":[7,7],"b":[5,3]},{"number":6,"a":[0,5],"b":[1,2]},{"number":7,"a":[3,0],"b":[0,0]},{"number":8,"a":[7,6],"b":[8,8]},{"number":9,"a":[3,3],"b":[3,4]},{"number":10,"a":[2,5],"b":[2,8]},{"number":11,"a":[7,5],"b":[5,4]},{"number":12,"a":[2,4],"b":[2,2]}],"solution":{"1":[[1,6],[0,6]],"2":[[4,6],[5,6],[5,7],[5,8],[4,8],[3,8]],"3":[[7,3],[8,3],[8,2],[8,1],[8,0],[7,0]],"4":[[5,2],[5,1],[5,0]],"5":[[7,7],[7,8],[6,8],[6,7],[6,6],[6,5],[5,5],[4,5],[4,4],[4,3],[5,3]],"6":[[0,5],[0,4],[0,3],[0,2],[1,2]],"7":[[3,0],[4,0],[4,1],[4,2],[3,2],[3,1],[2,1],[1,1],[1,0],[0,0]],"8":[[7,6],[8,6],[8,7],[8,8]],"9":[[3,3],[3,4]],"10":[[2,5],[2,6],[3,6],[3,7],[2,7],[2,8]],"11":[[7,5],[8,5],[8,4],[7,4],[6,4],[5,4]],"12":[[2,4],[2,3],[2,2]]},"targetTimeSec":360},
    {"id":91,"size":9,"difficulty":"hard","blocked":[[2,5],[7,3],[4,4],[1,1],[7,6],[5,7],[0,2],[1,0],[0,7],[3,6],[6,7],[0,8]],"pairs":[{"number":1,"a":[5,2],"b":[5,4]},{"number":2,"a":[8,3],"b":[7,1]},{"number":3,"a":[4,5],"b":[2,8]},{"number":4,"a":[3,0],"b":[3,1]},{"number":5,"a":[1,2],"b":[0,4]},{"number":6,"a":[1,7],"b":[1,8]},{"number":7,"a":[5,6],"b":[6,5]},{"number":8,"a":[8,7],"b":[8,5]},{"number":9,"a":[3,3],"b":[2,3]},{"number":10,"a":[5,1],"b":[5,0]},{"number":11,"a":[4,7],"b":[4,6]},{"number":12,"a":[3,7],"b":[7,7]},{"number":13,"a":[4,0],"b":[4,1]}],"solution":{"1":[[5,2],[4,2],[4,3],[5,3],[5,4]],"2":[[8,3],[8,4],[7,4],[6,4],[6,3],[6,2],[7,2],[8,2],[8,1],[8,0],[7,0],[7,1]],"3":[[4,5],[3,5],[3,4],[2,4],[1,4],[1,5],[0,5],[0,6],[1,6],[2,6],[2,7],[2,8]],"4":[[3,0],[2,0],[2,1],[3,1]],"5":[[1,2],[1,3],[0,3],[0,4]],"6":[[1,7],[1,8]],"7":[[5,6],[5,5],[6,5]],"8":[[8,7],[8,6],[8,5]],"9":[[3,3],[3,2],[2,2],[2,3]],"10":[[5,1],[6,1],[6,0],[5,0]],"11":[[4,7],[4,6]],"12":[[3,7],[3,8],[4,8],[5,8],[6,8],[7,8],[7,7]],"13":[[4,0],[4,1]]},"targetTimeSec":390},
    {"id":92,"size":9,"difficulty":"hard","blocked":[[4,0],[1,1],[0,4],[0,8],[7,4],[2,3],[5,8],[5,0],[3,8],[6,2],[4,2],[2,6]],"pairs":[{"number":1,"a":[3,0],"b":[2,2]},{"number":2,"a":[1,5],"b":[0,5]},{"number":3,"a":[0,6],"b":[0,7]},{"number":4,"a":[8,2],"b":[6,3]},{"number":5,"a":[0,1],"b":[2,0]},{"number":6,"a":[3,6],"b":[2,8]},{"number":7,"a":[6,8],"b":[4,7]},{"number":8,"a":[5,6],"b":[4,6]},{"number":9,"a":[7,0],"b":[6,0]},{"number":10,"a":[1,6],"b":[1,8]},{"number":11,"a":[2,4],"b":[1,2]},{"number":12,"a":[4,4],"b":[5,4]},{"number":13,"a":[8,1],"b":[8,0]}],"solution":{"1":[[3,0],[3,1],[4,1],[5,1],[5,2],[5,3],[4,3],[3,3],[3,2],[2,2]],"2":[[1,5],[0,5]],"3":[[0,6],[0,7]],"4":[[8,2],[7,2],[7,3],[8,3],[8,4],[8,5],[7,5],[6,5],[6,4],[6,3]],"5":[[0,1],[0,0],[1,0],[2,0]],"6":[[3,6],[3,7],[2,7],[2,8]],"7":[[6,8],[7,8],[8,8],[8,7],[8,6],[7,6],[7,7],[6,7],[5,7],[4,7]],"8":[[5,6],[5,5],[4,5],[4,6]],"9":[[7,0],[7,1],[6,1],[6,0]],"10":[[1,6],[1,7],[1,8]],"11":[[2,4],[1,4],[1,3],[0,3],[0,2],[1,2]],"12":[[4,4],[5,4]],"13":[[8,1],[8,0]]},"targetTimeSec":390},
    {"id":93,"size":9,"difficulty":"hard","blocked":[[0,7],[1,8],[0,2],[6,4],[7,3],[6,7],[6,6],[5,5],[7,0],[7,1],[6,5],[7,7]],"pairs":[{"number":1,"a":[7,2],"b":[6,3]},{"number":2,"a":[4,7],"b":[5,7]},{"number":3,"a":[6,0],"b":[0,0]},{"number":4,"a":[4,1],"b":[3,2]},{"number":5,"a":[4,2],"b":[2,3]},{"number":6,"a":[8,8],"b":[4,8]},{"number":7,"a":[1,7],"b":[3,8]},{"number":8,"a":[1,6],"b":[2,1]},{"number":9,"a":[3,6],"b":[3,7]},{"number":10,"a":[5,4],"b":[2,6]},{"number":11,"a":[8,3],"b":[8,0]},{"number":12,"a":[3,5],"b":[4,5]},{"number":13,"a":[7,6],"b":[7,5]}],"solution":{"1":[[7,2],[6,2],[6,3]],"2":[[4,7],[5,7]],"3":[[6,0],[6,1],[5,1],[5,0],[4,0],[3,0],[2,0],[1,0],[1,1],[0,1],[0,0]],"4":[[4,1],[3,1],[3,2]],"5":[[4,2],[5,2],[5,3],[4,3],[3,3],[2,3]],"6":[[8,8],[7,8],[6,8],[5,8],[4,8]],"7":[[1,7],[2,7],[2,8],[3,8]],"8":[[1,6],[0,6],[0,5],[1,5],[1,4],[0,4],[0,3],[1,3],[1,2],[2,2],[2,1]],"9":[[3,6],[3,7]],"10":[[5,4],[4,4],[3,4],[2,4],[2,5],[2,6]],"11":[[8,3],[8,2],[8,1],[8,0]],"12":[[3,5],[4,5]],"13":[[7,6],[8,6],[8,5],[8,4],[7,4],[7,5]]},"targetTimeSec":390},
    {"id":94,"size":9,"difficulty":"hard","blocked":[[7,7],[0,3],[4,5],[3,6],[6,3],[1,7],[0,5],[8,4],[3,1],[8,7],[1,4],[5,3]],"pairs":[{"number":1,"a":[4,4],"b":[5,7]},{"number":2,"a":[1,0],"b":[3,0]},{"number":3,"a":[1,6],"b":[0,6]},{"number":4,"a":[6,1],"b":[6,2]},{"number":5,"a":[7,0],"b":[4,1]},{"number":6,"a":[7,6],"b":[8,6]},{"number":7,"a":[2,4],"b":[3,5]},{"number":8,"a":[6,6],"b":[8,8]},{"number":9,"a":[3,3],"b":[3,2]},{"number":10,"a":[8,1],"b":[8,0]},{"number":11,"a":[6,4],"b":[6,5]},{"number":12,"a":[8,3],"b":[7,1]},{"number":13,"a":[5,1],"b":[4,3]}],"solution":{"1":[[4,4],[5,4],[5,5],[5,6],[4,6],[4,7],[4,8],[5,8],[5,7]],"2":[[1,0],[1,1],[0,1],[0,2],[1,2],[1,3],[2,3],[2,2],[2,1],[2,0],[3,0]],"3":[[1,6],[1,5],[2,5],[2,6],[2,7],[3,7],[3,8],[2,8],[1,8],[0,8],[0,7],[0,6]],"4":[[6,1],[6,2]],"5":[[7,0],[6,0],[5,0],[4,0],[4,1]],"6":[[7,6],[7,5],[8,5],[8,6]],"7":[[2,4],[3,4],[3,5]],"8":[[6,6],[6,7],[6,8],[7,8],[8,8]],"9":[[3,3],[3,2]],"10":[[8,1],[8,0]],"11":[[6,4],[6,5]],"12":[[8,3],[8,2],[7,2],[7,1]],"13":[[5,1],[5,2],[4,2],[4,3]]},"targetTimeSec":390},
    {"id":95,"size":9,"difficulty":"hard","blocked":[[8,7],[2,2],[8,5],[3,6],[3,2],[8,1],[2,6],[7,7],[2,7],[0,2],[3,0],[2,5]],"pairs":[{"number":1,"a":[0,5],"b":[2,0]},{"number":2,"a":[8,6],"b":[7,1]},{"number":3,"a":[4,1],"b":[3,1]},{"number":4,"a":[5,2],"b":[4,0]},{"number":5,"a":[2,8],"b":[3,8]},{"number":6,"a":[0,0],"b":[1,0]},{"number":7,"a":[3,5],"b":[3,7]},{"number":8,"a":[7,8],"b":[8,8]},{"number":9,"a":[5,5],"b":[6,6]},{"number":10,"a":[6,4],"b":[6,5]},{"number":11,"a":[5,8],"b":[4,8]},{"number":12,"a":[2,3],"b":[2,4]},{"number":13,"a":[8,0],"b":[6,0]}],"solution":{"1":[[0,5],[0,6],[1,6],[1,5],[1,4],[0,4],[0,3],[1,3],[1,2],[1,1],[2,1],[2,0]],"2":[[8,6],[7,6],[7,5],[7,4],[8,4],[8,3],[8,2],[7,2],[7,1]],"3":[[4,1],[3,1]],"4":[[5,2],[4,2],[4,3],[4,4],[5,4],[5,3],[6,3],[6,2],[6,1],[5,1],[5,0],[4,0]],"5":[[2,8],[3,8]],"6":[[0,0],[1,0]],"7":[[3,5],[4,5],[4,6],[4,7],[3,7]],"8":[[7,8],[8,8]],"9":[[5,5],[5,6],[6,6]],"10":[[6,4],[6,5]],"11":[[5,8],[4,8]],"12":[[2,3],[3,3],[3,4],[2,4]],"13":[[8,0],[7,0],[6,0]]},"targetTimeSec":390},
    {"id":96,"size":9,"difficulty":"hard","blocked":[[2,1],[1,3],[3,5],[4,8],[3,3],[7,4],[8,2],[0,7],[7,0],[0,4],[5,0],[2,3]],"pairs":[{"number":1,"a":[3,2],"b":[4,2]},{"number":2,"a":[0,8],"b":[8,7]},{"number":3,"a":[7,1],"b":[8,0]},{"number":4,"a":[1,5],"b":[4,4]},{"number":5,"a":[2,7],"b":[1,6]},{"number":6,"a":[6,5],"b":[7,5]},{"number":7,"a":[0,0],"b":[1,0]},{"number":8,"a":[4,5],"b":[2,5]},{"number":9,"a":[3,1],"b":[6,0]},{"number":10,"a":[5,2],"b":[8,4]},{"number":11,"a":[0,3],"b":[2,2]},{"number":12,"a":[5,6],"b":[5,5]},{"number":13,"a":[5,4],"b":[4,3]}],"solution":{"1":[[3,2],[4,2]],"2":[[0,8],[1,8],[2,8],[3,8],[3,7],[4,7],[5,7],[5,8],[6,8],[7,8],[8,8],[8,7]],"3":[[7,1],[8,1],[8,0]],"4":[[1,5],[1,4],[2,4],[3,4],[4,4]],"5":[[2,7],[1,7],[1,6]],"6":[[6,5],[6,6],[6,7],[7,7],[7,6],[8,6],[8,5],[7,5]],"7":[[0,0],[0,1],[1,1],[1,0]],"8":[[4,5],[4,6],[3,6],[2,6],[2,5]],"9":[[3,1],[3,0],[4,0],[4,1],[5,1],[6,1],[6,0]],"10":[[5,2],[6,2],[7,2],[7,3],[8,3],[8,4]],"11":[[0,3],[0,2],[1,2],[2,2]],"12":[[5,6],[5,5]],"13":[[5,4],[5,3],[4,3]]},"targetTimeSec":390},
    {"id":97,"size":9,"difficulty":"hard","blocked":[[4,3],[6,5],[8,5],[3,8],[0,2],[7,0],[2,1],[8,0],[6,0],[2,5],[4,5],[7,7]],"pairs":[{"number":1,"a":[7,8],"b":[6,8]},{"number":2,"a":[6,1],"b":[8,1]},{"number":3,"a":[8,3],"b":[7,2]},{"number":4,"a":[5,7],"b":[6,7]},{"number":5,"a":[5,2],"b":[6,3]},{"number":6,"a":[2,8],"b":[5,8]},{"number":7,"a":[4,0],"b":[5,1]},{"number":8,"a":[0,4],"b":[3,5]},{"number":9,"a":[0,1],"b":[3,2]},{"number":10,"a":[1,1],"b":[2,2]},{"number":11,"a":[5,3],"b":[4,6]},{"number":12,"a":[7,3],"b":[8,6]},{"number":13,"a":[8,7],"b":[8,8]}],"solution":{"1":[[7,8],[6,8]],"2":[[6,1],[7,1],[8,1]],"3":[[8,3],[8,2],[7,2]],"4":[[5,7],[6,7]],"5":[[5,2],[6,2],[6,3]],"6":[[2,8],[2,7],[2,6],[3,6],[3,7],[4,7],[4,8],[5,8]],"7":[[4,0],[4,1],[5,1]],"8":[[0,4],[0,3],[1,3],[2,3],[3,3],[3,4],[3,5]],"9":[[0,1],[0,0],[1,0],[2,0],[3,0],[3,1],[3,2]],"10":[[1,1],[1,2],[2,2]],"11":[[5,3],[5,4],[5,5],[5,6],[4,6]],"12":[[7,3],[7,4],[7,5],[7,6],[8,6]],"13":[[8,7],[8,8]]},"targetTimeSec":390},
    {"id":98,"size":9,"difficulty":"hard","blocked":[[0,5],[5,6],[4,4],[8,6],[3,2],[0,0],[5,5],[7,5],[5,0],[1,8],[4,3],[7,6]],"pairs":[{"number":1,"a":[1,2],"b":[0,2]},{"number":2,"a":[3,1],"b":[5,4]},{"number":3,"a":[8,2],"b":[6,0]},{"number":4,"a":[8,5],"b":[7,1]},{"number":5,"a":[1,0],"b":[2,0]},{"number":6,"a":[6,4],"b":[7,4]},{"number":7,"a":[3,7],"b":[6,5]},{"number":8,"a":[4,5],"b":[2,4]},{"number":9,"a":[2,1],"b":[2,2]},{"number":10,"a":[0,6],"b":[2,8]},{"number":11,"a":[5,8],"b":[6,8]},{"number":12,"a":[1,7],"b":[0,8]},{"number":13,"a":[7,7],"b":[7,8]}],"solution":{"1":[[1,2],[0,2]],"2":[[3,1],[3,0],[4,0],[4,1],[4,2],[5,2],[5,1],[6,1],[6,2],[6,3],[5,3],[5,4]],"3":[[8,2],[8,1],[8,0],[7,0],[6,0]],"4":[[8,5],[8,4],[8,3],[7,3],[7,2],[7,1]],"5":[[1,0],[2,0]],"6":[[6,4],[7,4]],"7":[[3,7],[3,8],[4,8],[4,7],[5,7],[6,7],[6,6],[6,5]],"8":[[4,5],[4,6],[3,6],[3,5],[3,4],[3,3],[2,3],[1,3],[0,3],[0,4],[1,4],[2,4]],"9":[[2,1],[2,2]],"10":[[0,6],[1,6],[1,5],[2,5],[2,6],[2,7],[2,8]],"11":[[5,8],[6,8]],"12":[[1,7],[0,7],[0,8]],"13":[[7,7],[8,7],[8,8],[7,8]]},"targetTimeSec":390},
    {"id":99,"size":9,"difficulty":"hard","blocked":[[7,1],[2,2],[2,8],[0,1],[4,6],[4,2],[5,5],[5,6],[1,8],[0,2],[7,7],[0,5]],"pairs":[{"number":1,"a":[3,4],"b":[6,0]},{"number":2,"a":[6,4],"b":[6,6]},{"number":3,"a":[8,2],"b":[8,1]},{"number":4,"a":[5,8],"b":[5,7]},{"number":5,"a":[6,8],"b":[6,7]},{"number":6,"a":[8,7],"b":[7,8]},{"number":7,"a":[1,6],"b":[0,8]},{"number":8,"a":[7,5],"b":[7,3]},{"number":9,"a":[2,6],"b":[4,4]},{"number":10,"a":[1,1],"b":[0,0]},{"number":11,"a":[4,3],"b":[4,1]},{"number":12,"a":[6,2],"b":[7,2]},{"number":13,"a":[1,2],"b":[0,3]}],"solution":{"1":[[3,4],[2,4],[2,3],[3,3],[3,2],[3,1],[3,0],[4,0],[5,0],[6,0]],"2":[[6,4],[6,5],[6,6]],"3":[[8,2],[8,1]],"4":[[5,8],[4,8],[3,8],[3,7],[4,7],[5,7]],"5":[[6,8],[6,7]],"6":[[8,7],[8,8],[7,8]],"7":[[1,6],[0,6],[0,7],[0,8]],"8":[[7,5],[7,6],[8,6],[8,5],[8,4],[7,4],[7,3]],"9":[[2,6],[3,6],[3,5],[4,5],[4,4]],"10":[[1,1],[2,1],[2,0],[1,0],[0,0]],"11":[[4,3],[5,3],[5,2],[5,1],[4,1]],"12":[[6,2],[7,2]],"13":[[1,2],[1,3],[1,4],[0,4],[0,3]]},"targetTimeSec":390},
    {"id":100,"size":9,"difficulty":"hard","blocked":[[2,5],[2,0],[5,2],[0,7],[3,3],[4,1],[3,7],[1,1],[2,6],[1,8],[5,0],[2,2]],"pairs":[{"number":1,"a":[8,5],"b":[8,2]},{"number":2,"a":[6,0],"b":[8,1]},{"number":3,"a":[0,6],"b":[4,6]},{"number":4,"a":[3,1],"b":[4,3]},{"number":5,"a":[3,0],"b":[4,0]},{"number":6,"a":[6,7],"b":[7,5]},{"number":7,"a":[5,5],"b":[4,5]},{"number":8,"a":[0,4],"b":[1,0]},{"number":9,"a":[7,8],"b":[8,7]},{"number":10,"a":[2,4],"b":[6,1]},{"number":11,"a":[7,6],"b":[7,7]},{"number":12,"a":[1,2],"b":[1,3]},{"number":13,"a":[3,6],"b":[3,5]}],"solution":{"1":[[8,5],[8,4],[8,3],[8,2]],"2":[[6,0],[7,0],[8,0],[8,1]],"3":[[0,6],[0,5],[1,5],[1,6],[1,7],[2,7],[2,8],[3,8],[4,8],[4,7],[4,6]],"4":[[3,1],[3,2],[4,2],[4,3]],"5":[[3,0],[4,0]],"6":[[6,7],[6,8],[5,8],[5,7],[5,6],[6,6],[6,5],[7,5]],"7":[[5,5],[4,5]],"8":[[0,4],[0,3],[0,2],[0,1],[0,0],[1,0]],"9":[[7,8],[8,8],[8,7]],"10":[[2,4],[3,4],[4,4],[5,4],[5,3],[6,3],[6,4],[7,4],[7,3],[7,2],[7,1],[6,1]],"11":[[7,6],[7,7]],"12":[[1,2],[1,3]],"13":[[3,6],[3,5]]},"targetTimeSec":390}
];


const CAMPAIGN_TOTAL = 100;
const LEVEL_BY_ID = new Map(LEVELS.map((l) => [l.id, l]));

function _nlMulberry32(a){return function(){var t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
function _nlRng(seed){let r=_nlMulberry32(seed>>>0);return {f:()=>r(),int:(a,b)=>a+Math.floor(r()*(b-a+1)),pick:(a)=>a[Math.floor(r()*a.length)],shuf:(a)=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}};}

function generateEndlessLevel(levelNum){
  const n = Math.max(101, Math.floor(levelNum));
  const tier = n - 100;
  const size = tier <= 20 ? 8 : 9;
  const pairs = Math.min(size * 2 - 2, 9 + Math.floor(tier / 8));
  const blocked = Math.min(Math.floor(size * size * 0.18), 8 + Math.floor(tier / 10));
  const minLen = 2;
  const maxLen = Math.max(4, Math.floor(size * 1.4));
  const stopP = 0.16;
  const targetTimeSec = 240 + Math.floor(tier * 3);
  const maxTries = 800;
  for(let attempt=0; attempt<maxTries; attempt++){
    const seed = ((n * 2654435761) ^ (attempt * 1013904223)) >>> 0;
    const R = _nlRng(seed);
    const grid = Array.from({length:size}, () => Array(size).fill(-1));
    const all=[]; for(let r=0;r<size;r++) for(let c=0;c<size;c++) all.push([r,c]);
    const sh = R.shuf(all);
    const blockedCells=[];
    for(const [r,c] of sh){ if(blockedCells.length>=blocked) break; grid[r][c]=-2; blockedCells.push([r,c]); }
    const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
    const paths=[];
    let pid=0;
    const empties = R.shuf(all.filter(([r,c])=>grid[r][c]===-1));
    for(const [sr,sc] of empties){
      if(paths.length>=pairs) break;
      if(grid[sr][sc]!==-1) continue;
      let path=[[sr,sc]]; grid[sr][sc]=pid; let cr=sr, cc=sc;
      for(let step=0; step<maxLen-1; step++){
        let cand = dirs.map(([dr,dc])=>[cr+dr,cc+dc]).filter(([nr,nc])=>nr>=0&&nc>=0&&nr<size&&nc<size&&grid[nr][nc]===-1);
        if(!cand.length) break;
        cand = R.shuf(cand).sort((a,b)=>{
          const na=dirs.filter(([dr,dc])=>{const nr=a[0]+dr,nc=a[1]+dc; return nr>=0&&nc>=0&&nr<size&&nc<size&&grid[nr][nc]===-1;}).length;
          const nb2=dirs.filter(([dr,dc])=>{const nr=b[0]+dr,nc=b[1]+dc; return nr>=0&&nc>=0&&nr<size&&nc<size&&grid[nr][nc]===-1;}).length;
          return na-nb2;
        });
        const pick = R.f()<0.35 ? R.pick(cand) : cand[0];
        grid[pick[0]][pick[1]]=pid; path.push([pick[0],pick[1]]); cr=pick[0]; cc=pick[1];
        if(path.length>=minLen && R.f()<stopP) break;
      }
      if(path.length>=2){ paths.push(path); pid++; }
      else { for(const [r,c] of path) grid[r][c]=-1; }
    }
    if(paths.length < pairs) continue;
    const use = paths.slice(0,pairs);
    for(let r=0;r<size;r++) for(let c=0;c<size;c++) if(grid[r][c]>=pairs) grid[r][c]=-1;
    let ok=true; const seen=new Set();
    for(const pth of use){ for(const c of pth){ const k=c[0]+','+c[1]; if(seen.has(k)||grid[c[0]][c[1]]===-2){ok=false;} seen.add(k); } }
    if(!ok) continue;
    for(const pth of use){ for(let i=1;i<pth.length;i++){ const d=Math.abs(pth[i][0]-pth[i-1][0])+Math.abs(pth[i][1]-pth[i-1][1]); if(d!==1) ok=false; } }
    if(!ok) continue;
    if(!use.some(pth=>pth.length>=3)) continue;
    const pairsOut = use.map((pth,i)=>({number:i+1,a:pth[0].slice(),b:pth[pth.length-1].slice()}));
    const solution={}; use.forEach((pth,i)=>{ solution[String(i+1)] = pth.map(c=>[c[0],c[1]]); });
    return { id:n, size, difficulty:'endless', blocked: blockedCells.map(b=>[b[0],b[1]]), pairs: pairsOut, solution, targetTimeSec, endless:true };
  }
  // deterministic fallback: simple small puzzle
  return { id:n, size:7, difficulty:'endless', blocked:[], pairs:[{number:1,a:[0,0],b:[0,6]},{number:2,a:[6,0],b:[6,6]}], solution:{1:[[0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[0,6]],2:[[6,0],[6,1],[6,2],[6,3],[6,4],[6,5],[6,6]]}, targetTimeSec:180, endless:true };
}

const endlessCache = new Map();
function getLevel(levelNum){
  const n = Math.max(1, Math.floor(levelNum));
  if(n <= CAMPAIGN_TOTAL) return LEVEL_BY_ID.get(n) || LEVELS[0];
  if(!endlessCache.has(n)) endlessCache.set(n, generateEndlessLevel(n));
  return endlessCache.get(n);
}

/* ================= VALIDATOR (PRD §7, build-time) =================
 * Memeriksa witness solusi ke-30 level tanpa DOM. Dipanggil sekali lewat:
 *   node -e 'import("./Gaming/number-link.js").then(m=>console.log(m._test()))'
 */
export function _test() {
    const errors = [];
    const k = (c) => c[0] + "," + c[1];
    const sameCell = (a, b) => a[0] === b[0] && a[1] === b[1];
    if (!Array.isArray(LEVELS) || LEVELS.length !== 100) {
        errors.push(`Expected 100 levels, got ${LEVELS?.length ?? 0}`);
    }
    for (const l of LEVELS) {
        const tag = `level ${l.id}`;
        const blocked = new Set((l.blocked || []).map(k));
        const used = new Map(); // "row,col" -> nomor pasangan
        const pairs = l.pairs || [];
        const nums = new Set(pairs.map((p) => p.number));
        const sol = l.solution || {};

        for (const n of nums) if (!sol[String(n)]) errors.push(`${tag}: missing solution for pair ${n}`);
        for (const key of Object.keys(sol)) {
            if (!nums.has(Number(key))) errors.push(`${tag}: solution for unknown pair ${key}`);
        }

        for (const p of pairs) {
            const path = sol[String(p.number)];
            if (!Array.isArray(path) || path.length < 2) {
                errors.push(`${tag}: pair ${p.number} has no valid path`);
                continue;
            }
            for (let i = 0; i < path.length; i++) {
                const c = path[i];
                if (!Array.isArray(c) || c.length !== 2 || !Number.isInteger(c[0]) || !Number.isInteger(c[1])) {
                    errors.push(`${tag}: pair ${p.number} has invalid coordinate at index ${i}`);
                    continue;
                }
                if (c[0] < 0 || c[1] < 0 || c[0] >= l.size || c[1] >= l.size) {
                    errors.push(`${tag}: pair ${p.number} leaves grid at ${k(c)}`);
                }
                if (blocked.has(k(c))) errors.push(`${tag}: pair ${p.number} enters blocked cell ${k(c)}`);
                if (i > 0) {
                    const d = Math.abs(c[0] - path[i - 1][0]) + Math.abs(c[1] - path[i - 1][1]);
                    if (d !== 1) errors.push(`${tag}: pair ${p.number} non-orthogonal step ${k(path[i - 1])} -> ${k(c)}`);
                }
                if (used.has(k(c))) errors.push(`${tag}: cell ${k(c)} shared by pairs ${used.get(k(c))} and ${p.number}`);
                else used.set(k(c), p.number);
            }
            const first = path[0], last = path[path.length - 1];
            const endpointsOk = (sameCell(first, p.a) && sameCell(last, p.b)) || (sameCell(first, p.b) && sameCell(last, p.a));
            if (!endpointsOk) errors.push(`${tag}: pair ${p.number} endpoints are not its a/b pair`);
        }
    }
    return { ok: errors.length === 0, errors };
}

const PALETTE = {
    dark: ["#f87171", "#fbbf24", "#4ade80", "#60a5fa", "#c084fc", "#f472b6", "#2dd4bf", "#fb923c"],
    light: ["#dc2626", "#d97706", "#16a34a", "#2563eb", "#9333ea", "#db2777", "#0d9488", "#ea580c"],
};
const TIER = {
    easy: { label: "Mudah", cls: "nl-tier-easy" },
    medium: { label: "Sedang", cls: "nl-tier-medium" },
    hard: { label: "Sulit", cls: "nl-tier-hard" },
    endless: { label: "Endless", cls: "nl-tier-hard" },
};
const CAMPAIGN_LEVELS = 100;
const STORE_PROGRESS = "numberLinkProgress_v2";
const STORE_SETTINGS = "numberLinkSettings_v1";
const PROGRESS_SCHEMA = 2;

/* ============================= MOUNT ============================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"number-link"), GAME_CSS);
    // PRD §1.2: multiplayer = non-goal. Mode room diabaikan; game selalu lokal.
    const { playerName = "Player", onExit = () => { } , category = META.category} = context;

    /* ---------- penyimpanan lokal (FR-9) ---------- */
    const load = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fb; } catch { return fb; } };
    const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
    let progress = load(STORE_PROGRESS, { schema: PROGRESS_SCHEMA, levels: {}, tutorialSeen: false });
    if (!progress || progress.schema !== PROGRESS_SCHEMA || !progress.levels) {
        progress = { schema: PROGRESS_SCHEMA, levels: {}, tutorialSeen: false };
        try { localStorage.removeItem("numberLinkProgress_v1"); } catch (_) {}
        try { localStorage.setItem(META.bestKey, "0"); } catch (_) {}
        save(STORE_PROGRESS, progress);
    }
    let settings = load(STORE_SETTINGS, { sound: true, haptics: true, theme: "dark" });

    /* ---------- overlay kit ---------- */
    const HELP_FLAG = "numberLinkHelpSeen";
    try { localStorage.setItem(HELP_FLAG, "1"); } catch (_) { /* storage blocked */ }

    const starsOf = (id) => progress.levels[id]?.stars || 0;
    const totalStars = () => LEVELS.slice(0, CAMPAIGN_LEVELS).reduce((s, l) => s + starsOf(l.id), 0);
    const isUnlocked = (i) => i === 0 || starsOf(LEVELS[i - 1].id) > 0;
    const continueIndex = () => { const i = LEVELS.findIndex((l) => !starsOf(l.id)); return i < 0 ? CAMPAIGN_LEVELS : i; };

    /* ---------- audio & haptic (P1) ---------- */
    let actx = null;
    function audio() {
        if (!settings.sound) return null;
        if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
        if (actx.state === "suspended") actx.resume().catch(() => { });
        return actx;
    }
    function tone(freq, dur = 0.08, type = "sine", vol = 0.12, delay = 0) {
        const ctx = audio(); if (!ctx) return;
        const t = ctx.currentTime + delay;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(ctx.destination);
        o.start(t); o.stop(t + dur + 0.05);
    }
    const snd = {
        click: () => tone(600, 0.04, "triangle", 0.05),
        step: () => tone(340, 0.03, "triangle", 0.035),
        connect: () => { tone(523, 0.09, "sine", 0.12); tone(784, 0.14, "sine", 0.12, 0.07); },
        error: () => tone(130, 0.12, "square", 0.07),
        hint: () => tone(880, 0.12, "sine", 0.1),
        win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, "sine", 0.13, i * 0.1)),
    };
    const buzz = (p) => { if (settings.haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch { } } };

    /* ---------- state game ---------- */
    const S = {
        screen: "levels",          // levels | game
        li: 0,                     // index level aktif (campaign)
        levelNum: 1,               // nomor level aktif (1..100 campaign, 101+ endless)
        currentLevel: LEVELS[0],
        size: 5, blocked: new Set(), pairs: [], ends: {},
        paths: {},                 // { nomor: [[r,c],...] }  (FR: path model)
        history: [],               // stack undo (FR-8)
        moves: 0, hints: 0, resets: 0,
        activeNum: null, dragging: false, pointerId: null, pre: null,
        startAt: 0, elapsedFinal: null, paused: false, pauseStartedAt: 0,
        won: false, solutionShown: false, cheated: false, overlay: null, confirmReset: false,
        win: null, lastErr: 0, lastStep: 0,
    };
    const resetsByLevel = {};
    const timeouts = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timeouts.delete(t); fn(); }, ms); timeouts.add(t); };

    const key = (c) => c[0] + "," + c[1];
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    const clone = (o) => JSON.parse(JSON.stringify(o));
    const color = (n) => PALETTE[settings.theme === "light" ? "light" : "dark"][(n - 1) % 8];
    const fmt = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
    // Waktu dibekukan saat jeda; startAt digeser saat lanjut (lihat togglePause).
    const elapsed = () => S.elapsedFinal ?? ((S.paused && S.pauseStartedAt ? S.pauseStartedAt : performance.now()) - S.startAt) / 1000;
    const level = () => S.currentLevel;

    function endpointAt(c) {
        for (const p of S.pairs) {
            if (same(p.a, c) || same(p.b, c)) return p;
        }
        return null;
    }
    function ownerAt(c, exceptN) {
        for (const n of Object.keys(S.paths)) {
            if (+n === exceptN) continue;
            if (S.paths[n].some((x) => same(x, c))) return +n;
        }
        return null;
    }
    const idxOf = (path, c) => path.findIndex((x) => same(x, c));
    function isComplete(n) {
        const p = S.paths[n]; if (!p || p.length < 2) return false;
        const e = S.ends[n];
        return (same(p[0], e.a) && same(p[p.length - 1], e.b)) || (same(p[0], e.b) && same(p[p.length - 1], e.a));
    }
    const linkedCount = () => S.pairs.filter((p) => isComplete(p.number)).length;
    function snap() {
        const p = {}; Object.keys(S.paths).map(Number).sort((a, b) => a - b).forEach((n) => (p[n] = S.paths[n]));
        return JSON.stringify({ p, m: S.moves });
    }
    function pushHistory(pre) { if (snap() !== pre.str) { S.history.push(pre); if (S.history.length > 120) S.history.shift(); } }
    // Potong path lain saat ditimpa (FR-5: "drawing over removes the old path")
    function cutPath(n, c) {
        const p = S.paths[n]; const i = idxOf(p, c); if (i < 0) return;
        if (i <= 0) delete S.paths[n];
        else { p.length = i; if (p.length < 2) delete S.paths[n]; }
    }

    /* ---------- shell HTML + CSS (scoped, tema gelap/terang) ---------- */  const kitUI = createGameShell(root, {
    prefix: "nl",
    boardClass: "nl-panel nl-board",
    category: context.category || META.category,
    hud: { keys: { level: "level", time: "time", moves: "moves", best: "best" }, },
    info: [
    { raw: "<span class=\"nl-chip gui-chip\" data-hud=\"tier-chip\">TIER <b data-hud=\"tier\">Mudah</b></span>" },
    { raw: "<span class=\"nl-chip gui-chip\" data-hud=\"hints-chip\">HINTS <b data-hud=\"hints\">0</b></span>" },
    { raw: "<span class=\"nl-chip gui-chip\">LINKED <b data-hud=\"linked\">0/0</b></span>" }
    ],
    board: {
      type: "builder",
      build(board) {
        board.insertAdjacentHTML("beforeend",
          '<div class="nl-stage" data-stage></div>' +
          '<div class="nl-controls" data-controls>' +
            `<button class="gui-btn gui-btn-small" type="button" data-action="undo" data-undo>${iconSVG("rotateCcw", { size: 14 })}<span class="gui-btn-label">Undo</span></button>` +
            `<button class="gui-btn gui-btn-small" type="button" data-action="reset">${iconSVG("refresh", { size: 14 })}<span class="gui-btn-label">Reset</span></button>` +
            `<button class="gui-btn gui-btn-small gui-primary" type="button" data-action="hint">${iconSVG("lightbulb", { size: 14 })}<span class="gui-btn-label">Petunjuk</span></button>` +
            '<button class="gui-btn gui-btn-small" type="button" data-action="show-solution" data-solbtn hidden>Lihat Solusi</button>' +
          '</div>' +
          '<div class="nl-solwrap" data-solbanner></div>' +
          '<div class="nl-overlay" data-overlay hidden></div>');
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
          { title: "Goal", items: ["Connect each pair of matching numbers with a continuous path.", "Fill the board by solving all pairs."] },
          { title: "Rules", items: ["Paths move up, down, left, or right only.", "Paths cannot cross, overlap, or pass through blocked cells.", "Drawing over a path cuts or replaces it."] },
          { title: "Controls", items: ["Drag from one number to its matching pair.", "Tap a number to clear its path. Use Undo, Reset, or Hint when needed."] },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        paragraphs: ["Any cheat makes the current run worth 1 star."],
        cardActions: [
          { key: "cheat", value: "hint", label: "Hint", hint: "RUN" },
          { key: "cheat", value: "reveal", label: "Reveal one path", hint: "RUN" },
          { key: "cheat", value: "solution", label: "Show solution", hint: "RUN" },
          { key: "cheat", value: "reset-progress", label: "Reset progress", hint: "RUN" },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    },
  });
  const ui = kitUI;

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  kitUI.app.classList.add("nl-app");
  root.querySelectorAll("[data-ui-action]").forEach((b) => {
    const a = b.dataset.uiAction;
    b.dataset.act = a;
    if (a === "pause") { b.dataset.pauseBtn = ""; b.dataset.pauseBtn2 = ""; }
    if (a === "restart") { b.dataset.restartBtn = ""; b.dataset.restartHud = ""; }
    if (a === "cheats") b.dataset.cheatOpen = "";
  });
  (() => {
    const pb = root.querySelector('[data-ui-action="pause"]');
    if (pb && !root.querySelector('[data-pause-icon]')) {
      const w = document.createElement("span"); w.setAttribute("data-pause-icon", "");
      const svgEl = pb.querySelector("svg"); if (svgEl) w.appendChild(svgEl);
      pb.prepend(w);
    }
  })();
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("nl-btn-label"));


    const app = root.querySelector(".nl-app");
    const panel = root.querySelector("[data-board]");
    const stage = root.querySelector("[data-stage]");
    const overlayEl = root.querySelector("[data-overlay]");
    const controlsEl = root.querySelector("[data-controls]");

    /* ---------- render layar ---------- */
    function starStr(n) { return "★".repeat(n) + `<span class="off">${"☆".repeat(3 - n)}</span>`; }

    function homeHTML() {
        return `
<div class="nl-home">
  <svg class="nl-home-logo" viewBox="0 0 100 100" aria-hidden="true">
    <rect x="2" y="2" width="96" height="96" rx="14" fill="var(--cell)" stroke="var(--grid)" stroke-width="2" stroke-dasharray="1 6"/>
    <polyline points="25,25 25,75 75,75" fill="none" stroke="${color(4)}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>
    <circle cx="25" cy="25" r="14" fill="${color(4)}"/><text x="25" y="26" font-size="16" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="var(--disc)">1</text>
    <circle cx="75" cy="75" r="14" fill="${color(4)}"/><text x="75" y="76" font-size="16" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="var(--disc)">1</text>
    <rect x="60" y="14" width="22" height="22" rx="4" fill="var(--block)" stroke="var(--blockline)"/>
  </svg>
  <h3>Number Link</h3>
  <p class="nl-sub">100 level campaign handcrafted · endless 101+ · santai, tanpa batas waktu</p>
  <div class="nl-home-stars">★ ${totalStars()} / ${CAMPAIGN_LEVELS * 3}</div>
  <div class="nl-home-btns">
    <button class="nl-btn" data-action="play-continue">▶ Main — Level ${(() => { const ci = continueIndex(); return ci < CAMPAIGN_LEVELS ? LEVELS[ci].id : 101; })()}</button>
    <button class="nl-btn nl-ghost" data-action="nav-levels">🗂 Pilih Level</button>
    <button class="nl-btn nl-ghost" data-action="open-settings">⚙️ Pengaturan</button>
  </div>
</div>`;
    }

    function levelsHTML() {
        const group = (diff, from, to) => {
            const t = TIER[diff] || TIER.hard;
            const tiles = LEVELS.slice(from, to).map((l, k) => {
                const i = from + k, un = isUnlocked(i), st = starsOf(l.id);
                return `<button class="nl-tile${st ? " nl-done" : ""}" data-action="start-level" data-level="${i}" ${un ? "" : "disabled"}
          aria-label="Level ${l.id}${un ? `, ${st} bintang` : ", terkunci"}">
          <span class="nl-tile-num">${un ? l.id : "🔒"}</span>
          ${un ? `<span class="nl-tile-stars">${starStr(st)}</span>` : ""}
        </button>`;
            }).join("");
            return `<div class="nl-tier-title ${t.cls}">${t.label} · ${LEVELS[from].id}–${LEVELS[to - 1].id}</div><div class="nl-tiles">${tiles}</div>`;
        };
        const endlessUnlocked = starsOf(100) > 0;
        const endlessBtn = endlessUnlocked
            ? `<div class="nl-tier-title nl-tier-hard">Endless · 101+</div><div class="nl-tiles"><button class="nl-tile nl-done" data-action="start-endless" aria-label="Mulai Endless level 101"><span class="nl-tile-num">101+</span><span class="nl-tile-stars">∞</span></button></div>`
            : `<div class="nl-tier-title nl-tier-hard">Endless · 101+</div><div class="nl-tiles"><button class="nl-tile" disabled aria-label="Endless terkunci"><span class="nl-tile-num">🔒</span></button></div>`;
        return `
<div class="nl-lv-head">
  <button class="nl-icon-btn" data-action="nav-home" aria-label="Kembali">←</button>
  <h3>Pilih Level</h3>
  <span class="nl-home-stars">★ ${totalStars()} / ${CAMPAIGN_LEVELS * 3}</span>
</div>
${group("easy", 0, 10)}${group("medium", 10, 20)}${group("hard", 20, 30)}${group("hard", 30, 40)}${group("hard", 40, 50)}${group("hard", 50, 60)}${group("hard", 60, 70)}${group("hard", 70, 80)}${group("hard", 80, 90)}${group("hard", 90, 100)}
${endlessBtn}`;
    }

    function boardSVG() {
        const sz = S.size, W = sz * 100;
        const pt = (c) => (c[1] * 100 + 50) + "," + (c[0] * 100 + 50);
        let cells = "";
        for (let r = 0; r < sz; r++) for (let c = 0; c < sz; c++) {
            const bl = S.blocked.has(r + "," + c);
            cells += `<rect class="nl-cell${bl ? " nl-blocked" : ""}" x="${c * 100 + 3}" y="${r * 100 + 3}" width="94" height="94" rx="10"/>`;
        }
        const paths = S.pairs.map((p) =>
            `<polyline class="nl-path" data-path="${p.number}" stroke="${color(p.number)}" points=""/>`).join("");
        const ends = S.pairs.map((p) => [p.a, p.b].map((c) =>
            `<g class="nl-end" data-end="${p.number}" fill="${color(p.number)}">
        <circle cx="${c[1] * 100 + 50}" cy="${c[0] * 100 + 50}" r="32" fill="${color(p.number)}"/>
        <text x="${c[1] * 100 + 50}" y="${c[0] * 100 + 52}" fill="${color(p.number)}">${p.number}</text>
        <title>Angka ${p.number}, baris ${c[0] + 1} kolom ${c[1] + 1}</title>
      </g>`).join("")).join("");
        return `<svg class="nl-board" data-nl-board viewBox="0 0 ${W} ${W}" role="img"
      aria-label="Papan ${sz} kali ${sz}, ${S.pairs.length} pasangan angka, ${S.blocked.size} kotak hitam">
      <g>${cells}</g><g data-paths>${paths}</g><g data-hl></g><g>${ends}</g><g data-flash></g></svg>`;
    }

    function gameHTML() {
        return boardSVG();
    }

    // SVG langsung di dalam panel; ukurannya mengikuti sisi terpendek panel
    // supaya pemetaan koordinat drag tetap 1:1.
    function fitBoard() {
        const svg = stage.querySelector("svg[data-nl-board]") || panel.querySelector("svg[data-nl-board]");
        if (!svg) return;
        const rect = stage.getBoundingClientRect();
        const cs = getComputedStyle(stage);
        const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
        const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        const availW = Math.max(80, rect.width - padX);
        const availH = Math.max(80, rect.height - padY);
        const side = Math.max(80, Math.min(availW, availH));
        svg.style.width = side + "px";
        svg.style.height = side + "px";
    }

    function render() {
        const playing = S.screen === "game";
        panel.classList.toggle("nl-menu", !playing);
        stage.classList.toggle("nl-stage-menu", !playing);
        stage.classList.toggle("nl-stage-game", playing);
        controlsEl.hidden = !playing;
        const banner = root.querySelector("[data-solbanner]"); if (banner) banner.hidden = !playing;
        if (S.screen === "home") stage.innerHTML = homeHTML();
        else if (S.screen === "levels") stage.innerHTML = levelsHTML();
        else {
            stage.innerHTML = gameHTML();
            fitBoard();
            updateBoard();
        }
        syncUI();
    }

    /* ---------- update papan incremental (60 fps drag) ---------- */
    function updateBoard() {
        const svg = panel.querySelector("svg[data-nl-board]"); if (!svg) return;
        const pt = (c) => (c[1] * 100 + 50) + "," + (c[0] * 100 + 50);
        for (const p of S.pairs) {
            const n = p.number, cellsArr = S.paths[n] || [];
            const pl = svg.querySelector(`[data-path="${n}"]`);
            pl.setAttribute("points", cellsArr.map(pt).join(" "));
            pl.classList.toggle("nl-active", S.dragging && S.activeNum === n);
            const done = isComplete(n);
            // Endpoint tujuan adalah kebalikan dari pangkal path yang sedang digambar.
            let opposite = p.a;
            if (cellsArr.length > 0 && same(p.a, cellsArr[0])) opposite = p.b;
            const reachedEnd = cellsArr.length > 0 && same(cellsArr[cellsArr.length - 1], opposite);
            const targeting = S.dragging && S.activeNum === n && cellsArr.length > 0 && !reachedEnd;
            svg.querySelectorAll(`[data-end="${n}"]`).forEach((g) => {
                g.classList.toggle("nl-done", done);
                g.classList.toggle("nl-target", Boolean(targeting) && !done);
            });
        }
        // sorot sel tujuan valid berikutnya saat drag (PRD §8)
        const hl = svg.querySelector("[data-hl]");
        if (S.dragging && S.activeNum != null && S.paths[S.activeNum]?.length) {
            const path = S.paths[S.activeNum], last = path[path.length - 1];
            let dots = "";
            for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nc = [last[0] + dr, last[1] + dc];
                if (nc[0] < 0 || nc[1] < 0 || nc[0] >= S.size || nc[1] >= S.size) continue;
                if (S.blocked.has(key(nc))) continue;
                const ep = endpointAt(nc);
                if (ep && ep.number !== S.activeNum) continue;
                if (idxOf(path, nc) >= 0) continue;
                dots += `<circle cx="${nc[1] * 100 + 50}" cy="${nc[0] * 100 + 50}" r="11" fill="${color(S.activeNum)}" opacity=".45"/>`;
            }
            hl.innerHTML = dots;
        } else hl.innerHTML = "";
    }

    function updateHUD() {
        const set = (k, v) => { const el = app.querySelector(`[data-hud="${k}"]`); if (el) el.textContent = v; };
        const l = level();
        set("level", l.id);
        set("tier", TIER[l.difficulty].label);
        set("time", fmt(elapsed()));
        set("best", "★ " + totalStars());
        if (S.screen !== "game") return;
        set("moves", S.moves);
        set("hints", S.hints);
        set("linked", linkedCount() + "/" + S.pairs.length);
        const ub = panel.querySelector("[data-undo]"); if (ub) ub.disabled = !S.history.length || S.won || S.solutionShown;
        const sb = root.querySelector("[data-solbtn]");
        if (sb) sb.hidden = S.won || S.solutionShown || !(S.resets >= 2 || elapsed() > l.targetTimeSec * 3);
    }
    const boardDirty = () => { updateBoard(); syncUI(); };

    /* ---------- overlay / modal ---------- */
    const kitOpen = (name) => { const el = ui.overlay(name); return !!(el && !el.hidden); };
    const showKit = (name) => { ui.show(name); syncUI(); };
    const hideKit = (name) => { ui.hide(name); syncUI(); };

    function currentCustomOverlay() {
        if (S.overlay) return S.overlay; // settings | tutorial | win
        return null;
    }

    function syncOverlays(force = false) {
        const name = currentCustomOverlay();
        if (!name) {
            overlayEl.hidden = true; overlayEl.innerHTML = "";
            delete overlayEl.dataset.kind;
            return;
        }
        if (!force && overlayEl.dataset.kind === name && !overlayEl.hidden) return;
        overlayEl.dataset.kind = name;
        overlayEl.innerHTML = `<div class="nl-modal">${overlayHTML(name)}</div>`;
        overlayEl.hidden = false;
    }

    function overlayHTML(name) {
        if (name === "settings") return settingsHTML();
        if (name === "tutorial") return tutorialHTML();
        if (name === "win") return winHTML();
        return "";
    }

    function closeOverlay() { S.overlay = null; S.confirmReset = false; syncOverlays(); }

    function syncUI() {
        updateHUD();
        const pbtn = app.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".nl-btn-label");
            if (label) label.textContent = S.paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", S.paused ? "Resume" : "Pause");
            pbtn.title = S.paused ? "Resume (P)" : "Pause (P)";
        }
        const cbtn = app.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", kitOpen("cheats") || S.cheated);
        if (S.paused && S.screen === "game" && !S.won && !S.solutionShown && !kitOpen("help") && !kitOpen("cheats") && !S.overlay) ui.show("pause");
        else ui.hide("pause");
        syncOverlays();
    }

    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !kitOpen("help");
        if (next) { ui.hide("cheats"); ui.show("help"); }
        else ui.hide("help");
        syncUI();
    }

    function toggleCheats(on) {
        const next = typeof on === "boolean" ? on : !kitOpen("cheats");
        if (next) { ui.hide("help"); ui.show("cheats"); }
        else ui.hide("cheats");
        syncUI();
    }

    function togglePause() {
        if (S.screen !== "game" || S.won || S.solutionShown || kitOpen("help") || kitOpen("cheats") || S.overlay) return;
        if (S.paused) {
            S.startAt += performance.now() - S.pauseStartedAt;
            S.paused = false;
            S.pauseStartedAt = 0;
        } else {
            S.paused = true;
            S.pauseStartedAt = performance.now();
        }
        snd.click(); syncUI();
    }

    function settingsHTML() {
        return `
<div class="nl-head"><h3>⚙️ Pengaturan</h3></div>
<div class="nl-body">
<div class="nl-set-row"><span>🔊 Suara</span><button class="nl-switch${settings.sound ? " on" : ""}" data-action="toggle-sound">${settings.sound ? "ON" : "OFF"}</button></div>
<div class="nl-set-row"><span>📳 Getar (haptic)</span><button class="nl-switch${settings.haptics ? " on" : ""}" data-action="toggle-haptics">${settings.haptics ? "ON" : "OFF"}</button></div>
<div class="nl-set-row"><span>🎨 Tema</span><button class="nl-switch" data-action="toggle-theme">${settings.theme === "light" ? "☀️ Terang" : "🌙 Gelap"}</button></div>
<div class="nl-set-row"><span>🗑 Progres</span><button class="nl-switch${S.confirmReset ? " on" : ""}" data-action="reset-progress" style="${S.confirmReset ? "background:#dc2626;border-color:#dc2626" : ""}">${S.confirmReset ? "Yakin? Klik lagi" : "Reset progres"}</button></div>
</div>
<div class="nl-foot"><button class="nl-btn" data-action="close-overlay">Tutup</button></div>`;
    }

    function openSettings(force = false) { S.overlay = "settings"; syncOverlays(force); }

    // Tutorial level 1 — sengaja dipisah dari bantuan umum (H).
    function tutorialHTML() {
        return `
<div class="nl-head"><h3>Cara Main 👋</h3></div>
<div class="nl-body">
<p class="nl-sub">30 detik saja, janji.</p>
<div class="nl-tut-list">
  <div><span class="ic">👆</span><span><b>Tekan angka lalu tarik</b> ke angka kembarannya. Garis hanya bergerak atas / bawah / kiri / kanan.</span></div>
  <div><span class="ic">⬛</span><span>Hindari <b>kotak hitam</b>, angka lain, dan garis lain. Menimpa garis lama akan memotongnya.</span></div>
  <div><span class="ic">🏆</span><span>Sambungkan <b>semua pasangan</b> untuk menang. Ketuk angka untuk menghapus garisnya, atau pakai Undo / Reset.</span></div>
</div>
</div>
<div class="nl-foot"><button class="nl-btn" data-action="tutorial-done">Mulai Main</button></div>`;
    }

    function openTutorial() {
        S.overlay = "tutorial";
        if (!S.paused) { S.paused = true; S.pauseStartedAt = performance.now(); }
        syncOverlays();
    }

    function helpHTML() {
        return `
<div class="nl-head"><h3>Cara Main Number Link</h3><button class="nl-btn nl-ghost" type="button" data-help-close aria-label="Tutup bantuan">✕</button></div>
<div class="nl-body">
<div class="nl-tut-list">
  <div><span class="ic">1️⃣</span><span>Tiap angka muncul <b>dua kali</b>. Tarik dari satu angka ke kembarannya.</span></div>
  <div><span class="ic">↔️</span><span>Garis hanya bergerak <b>atas / bawah / kiri / kanan</b>, satu kotak per langkah.</span></div>
  <div><span class="ic">🚫</span><span>Tidak boleh lewat kotak hitam, angka lain, atau garis lain. Menimpa garis lama akan memotongnya.</span></div>
  <div><span class="ic">🏆</span><span>Sambungkan <b>semua pasangan</b>. Bintang: 1 untuk menang, 2 tanpa bantuan, 3 tanpa bantuan dan di bawah target waktu.</span></div>
</div>
<p class="nl-sub">Pintasan: <b>H</b> bantuan · <b>C</b> cheats · <b>P</b>/<b>Esc</b> jeda · <b>R</b> reset level.</p>
</div>
<div class="nl-foot"><span class="nl-note">Tekan H untuk membuka lagi</span><button class="nl-btn nl-ghost" type="button" data-action="open-settings">⚙️ Pengaturan</button><button class="nl-btn" type="button" data-help-close>Mengerti</button></div>`;
    }

    function cheatsHTML() {
        const confirm = S.confirmReset;
        return `
<div class="nl-head"><h3>🛠 Cheats</h3><button class="nl-btn nl-ghost" type="button" data-cheats-close aria-label="Tutup cheats">✕</button></div>
<div class="nl-body">
<p class="nl-sub">Cheat apa pun membuat putaran ini hanya mendapat 1 bintang.</p>
<div class="nl-cheats">
  <button class="nl-btn nl-ghost" type="button" data-cheat="hint">💡 Petunjuk</button>
  <button class="nl-btn nl-ghost" type="button" data-cheat="reveal">👁 Tampilkan satu jalur</button>
  <button class="nl-btn nl-ghost" type="button" data-cheat="solution">✅ Lihat solusi</button>
  <button class="nl-btn nl-warn" type="button" data-cheat="reset-progress"${confirm ? ' style="background:#dc2626"' : ""}>${confirm ? "Yakin? Klik lagi" : "🗑 Reset progres"}</button>
</div>
</div>
<div class="nl-foot"><button class="nl-btn" type="button" data-cheats-close>Tutup</button></div>`;
    }

    function pauseHTML() {
        return `
<div class="nl-head"><h3>⏸ Jeda</h3></div>
<div class="nl-body"><p class="nl-sub">Waktu dihentikan. Lanjutkan saat siap.</p></div>
<div class="nl-foot">
  <button class="nl-btn" type="button" data-action="resume">Lanjutkan</button>
  <button class="nl-btn nl-ghost" type="button" data-action="reset">Reset level</button>
  <button class="nl-btn nl-ghost" type="button" data-exit>Keluar</button>
</div>`;
    }

    function winHTML() {
        const w = S.win;
        if (!w) return "";
        return `
<div class="nl-stars-big">${[1, 2, 3].map((n) => `<span class="${n <= w.stars ? "on" : ""}">★</span>`).join("")}</div>
<div class="nl-head"><h3>Level ${w.l.id} Selesai!</h3></div>
<div class="nl-body">
<p class="nl-sub">Hebat, ${playerName}! ${w.note}</p>
<div class="nl-win-stats">
  <span>⏱ Waktu<b>${fmt(w.t)}</b></span>
  <span>👣 Langkah<b>${w.moves}</b></span>
  <span>💡 Petunjuk<b>${w.hints}</b></span>
</div>
</div>
<div class="nl-foot">
  ${w.hasNext ? `<button class="nl-btn" data-action="next-level">Level Berikutnya ▶</button>` : `<button class="nl-btn" data-action="nav-levels">🏆 Semua Level Tamat!</button>`}
  <button class="nl-btn nl-ghost" data-action="replay">⟳ Ulangi</button>
  <button class="nl-btn nl-ghost" data-action="nav-levels">🗂 Pilih Level</button>
</div>`;
    }

    function resetProgress() {
        progress = { schema: PROGRESS_SCHEMA, levels: {}, tutorialSeen: false };
        save(STORE_PROGRESS, progress);
        try { localStorage.setItem(META.bestKey, "0"); } catch (_) { /* blocked */ }
        S.confirmReset = false; ui.hide("help"); ui.hide("cheats");
        closeOverlay(); S.screen = "home"; render(); snd.click();
    }

    function handleCheat(kind) {
        if (kind === "hint") useHint();
        else if (kind === "reveal") revealPath();
        else if (kind === "solution") showSolution();
        else if (kind === "reset-progress") {
            if (!S.confirmReset) { S.confirmReset = true; syncOverlays(true); snd.click(); return; }
            resetProgress();
        }
    }

    /* ---------- alur level ---------- */
    function startLevel(levelNum) {
        const n = Math.max(1, Math.floor(levelNum));
        const l = getLevel(n);
        S.levelNum = n;
        S.li = Math.max(0, Math.min(CAMPAIGN_LEVELS - 1, n - 1));
        S.currentLevel = l;
        S.size = l.size;
        S.blocked = new Set((l.blocked || []).map(key));
        S.pairs = l.pairs; S.ends = {};
        l.pairs.forEach((p) => (S.ends[p.number] = p));
        S.paths = {}; S.history = []; S.moves = 0; S.hints = 0;
        S.resets = resetsByLevel[l.id] || 0;
        S.activeNum = null; S.dragging = false; S.pre = null;
        S.won = false; S.solutionShown = false; S.cheated = false; S.win = null;
        S.elapsedFinal = null; S.paused = false; S.pauseStartedAt = 0;
        S.startAt = performance.now();
        S.screen = "game";
        ui.hide("help"); ui.hide("cheats");
        closeOverlay(); render();
        if (l.id === 1 && !progress.tutorialSeen) openTutorial();
    }

    function resetLevel() {
        if (S.screen !== "game") return;
        S.resets += 1; resetsByLevel[level().id] = S.resets;
        S.paths = {}; S.history = []; S.moves = 0; S.hints = 0;
        S.won = false; S.solutionShown = false; S.cheated = false; S.win = null;
        S.elapsedFinal = null; S.paused = false; S.pauseStartedAt = 0;
        S.dragging = false; S.activeNum = null;
        S.startAt = performance.now();
        ui.hide("help"); ui.hide("cheats");
        closeOverlay();
        const sb = root.querySelector("[data-solbanner]"); if (sb) sb.innerHTML = "";
        snd.click(); render();
    }

    function checkWin() {
        if (S.won || S.solutionShown || S.screen !== "game") return;
        if (!S.pairs.every((p) => isComplete(p.number))) return;
        // MENANG (FR-7, PRD §4) — bintang hanya untuk putaran tanpa cheat.
        S.won = true; S.elapsedFinal = elapsed();
        const t = S.elapsedFinal, l = level();
        const stars = 1 + (S.cheated ? 0 : 1) + (!S.cheated && t <= l.targetTimeSec ? 1 : 0);
        const prev = progress.levels[l.id] || {};
        progress.levels[l.id] = {
            stars: Math.max(prev.stars || 0, stars),
            bestTimeSec: Math.min(prev.bestTimeSec ?? Infinity, Math.round(t)),
            bestMoves: Math.min(prev.bestMoves ?? Infinity, S.moves),
        };
        save(STORE_PROGRESS, progress);
        try { localStorage.setItem(META.bestKey, String(totalStars())); } catch (_) { /* blocked */ }
        snd.win(); buzz([30, 40, 60]);
        const hasNext = true;
        const note = S.cheated ? "Cheat terpakai, jadi 1 bintang."
            : l.id === 100 ? "Campaign 100 level selesai! Mode Endless terbuka dari level 101+."
            : l.id > 100 ? "Endless level selesai! Terus lanjut untuk tantangan baru."
            : stars === 3 ? "Sempurna! Cepat dan tanpa petunjuk. 🌟"
                : stars === 2 ? `Tanpa petunjuk! Selesai di bawah ${fmt(l.targetTimeSec)} untuk ⭐⭐⭐.`
                    : "Selesai! Coba tanpa petunjuk untuk bintang lebih banyak.";
        S.win = { l, t, stars, hasNext, note, moves: S.moves, hints: S.hints };
        syncUI();
        later(() => { if (S.won) { S.overlay = "win"; syncOverlays(); } }, 450);
    }

    /* ---------- petunjuk & solusi (FR-10, P1) ---------- */
    function pathMatchesSolution(n) {
        const p = S.paths[n]; if (!p) return false;
        const sol = level().solution[String(n)];
        if (p.length !== sol.length) return false;
        const fwd = p.every((c, i) => same(c, sol[i]));
        const rev = p.every((c, i) => same(c, sol[sol.length - 1 - i]));
        return fwd || rev;
    }
    function useHint() {
        if (S.screen !== "game" || S.won || S.solutionShown) return;
        const target = S.pairs.find((p) => !pathMatchesSolution(p.number));
        if (!target) return;
        const pre = { str: snap(), paths: clone(S.paths), moves: S.moves };
        const sol = clone(level().solution[String(target.number)]);
        for (const c of sol) { const o = ownerAt(c, target.number); if (o != null) cutPath(o, c); }
        S.paths[target.number] = sol;
        S.hints += 1; S.cheated = true;
        pushHistory(pre);
        snd.hint(); buzz(20);
        boardDirty(); checkWin();
    }
    // Cheat panel: tampilkan satu jalur yang belum tersambung.
    function revealPath() {
        if (S.screen !== "game" || S.won || S.solutionShown) return;
        const target = S.pairs.find((p) => !isComplete(p.number));
        if (!target) return;
        const pre = { str: snap(), paths: clone(S.paths), moves: S.moves };
        const sol = clone(level().solution[String(target.number)]);
        for (const c of sol) { const o = ownerAt(c, target.number); if (o != null) cutPath(o, c); }
        S.paths[target.number] = sol;
        S.cheated = true;
        pushHistory(pre);
        snd.hint(); buzz(20);
        boardDirty(); checkWin();
    }
    function showSolution() {
        if (S.screen !== "game" || S.won || S.solutionShown) return;
        S.solutionShown = true; S.cheated = true; S.elapsedFinal = elapsed();
        S.dragging = false; S.activeNum = null;
        ui.hide("cheats"); S.overlay = null;
        S.paths = clone(level().solution);
        snd.click(); boardDirty();
        const sb = root.querySelector("[data-solbanner]");
        if (sb) sb.innerHTML = `<div class="nl-sol-banner"><span>Ini salah satu solusi valid. Bintang tidak dihitung untuk percobaan ini.</span>
      <button class="nl-btn nl-ghost" data-action="reset">Coba Lagi</button>
      <button class="nl-btn nl-ghost" data-action="nav-levels">Pilih Level</button></div>`;
    }

    /* ---------- input drag (FR-3..FR-6) ---------- */
    const getSvg = () => panel.querySelector("svg[data-nl-board]");
    function cellFromEvent(e) {
        const svg = getSvg(); if (!svg) return null;
        const r = svg.getBoundingClientRect();
        const px = e.clientX - r.left, py = e.clientY - r.top;
        if (px < -20 || py < -20 || px > r.width + 20 || py > r.height + 20) return null;
        const c = Math.min(S.size - 1, Math.max(0, Math.floor((px / r.width) * S.size)));
        const rr = Math.min(S.size - 1, Math.max(0, Math.floor((py / r.height) * S.size)));
        return [rr, c];
    }
    function invalidFeedback(c) {
        const now = performance.now();
        if (now - S.lastErr < 280) return;
        S.lastErr = now;
        snd.error(); buzz(35);
        const wrap = getSvg();
        if (wrap) { wrap.classList.remove("nl-shake"); void wrap.offsetWidth; wrap.classList.add("nl-shake"); }
        const svg = getSvg();
        if (svg && c) {
            const g = svg.querySelector("[data-flash]");
            const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
            rect.setAttribute("class", "nl-flash");
            rect.setAttribute("x", c[1] * 100 + 3); rect.setAttribute("y", c[0] * 100 + 3);
            rect.setAttribute("width", 94); rect.setAttribute("height", 94); rect.setAttribute("rx", 10);
            g.appendChild(rect); later(() => rect.remove(), 320);
        }
    }
    function finalizeGesture(connect) {
        if (S.activeNum != null) {
            const p = S.paths[S.activeNum];
            if (p && p.length < 2) delete S.paths[S.activeNum]; // ketuk endpoint = hapus path
        }
        if (S.pre) pushHistory(S.pre);
        S.pre = null; S.dragging = false; S.activeNum = null;
        if (connect) { snd.connect(); buzz(20); }
        boardDirty(); checkWin();
    }
    function tryStep(nx) {
        if (nx[0] < 0 || nx[1] < 0 || nx[0] >= S.size || nx[1] >= S.size) return false;
        if (S.blocked.has(key(nx))) return false;                       // FR-4
        const ep = endpointAt(nx);
        if (ep && ep.number !== S.activeNum) return false;              // aturan 7
        const path = S.paths[S.activeNum];
        const own = idxOf(path, nx);
        if (own >= 0) { path.length = own + 1; boardDirty(); return true; } // backtrack
        const other = ownerAt(nx, S.activeNum);
        if (other != null) cutPath(other, nx);                          // FR-5 timpa eksplisit
        path.push(nx); S.moves += 1;
        if (ep && ep.number === S.activeNum) { finalizeGesture(true); return true; } // FR-6 lock
        const now = performance.now();
        if (now - S.lastStep > 70) { S.lastStep = now; snd.step(); }
        boardDirty(); return true;
    }
    function stepToward(target) {
        let guard = S.size * 3;
        while (S.dragging && guard-- > 0) {
            const path = S.paths[S.activeNum]; if (!path?.length) break;
            const last = path[path.length - 1];
            if (same(last, target)) break;
            const ti = idxOf(path, target);
            if (ti >= 0) { path.length = ti + 1; boardDirty(); continue; } // backtrack cepat
            const dr = target[0] - last[0], dc = target[1] - last[1];
            const vert = [last[0] + Math.sign(dr), last[1]];
            const hor = [last[0], last[1] + Math.sign(dc)];
            const cands = dr !== 0 && dc !== 0
                ? (Math.abs(dr) >= Math.abs(dc) ? [vert, hor] : [hor, vert])
                : dr !== 0 ? [vert] : [hor];
            let moved = false;
            for (const nx of cands) if (tryStep(nx)) { moved = true; break; }
            if (!moved) { invalidFeedback(target); break; }
        }
    }
    function onPointerDown(e) {
        if (S.screen !== "game" || S.won || S.solutionShown || S.paused || kitOpen("help") || kitOpen("cheats") || S.overlay || !overlayEl.hidden) return;
        if (!e.target.closest("svg[data-nl-board]")) return;
        const c = cellFromEvent(e); if (!c) return;
        e.preventDefault();
        if (S.blocked.has(key(c))) { invalidFeedback(c); return; }
        S.pre = { str: snap(), paths: clone(S.paths), moves: S.moves };
        const ep = endpointAt(c);
        if (ep) {
            // mulai path baru dari endpoint (path lama pair ini dihapus)
            S.paths[ep.number] = [[c[0], c[1]]];
            S.activeNum = ep.number;
        } else {
            const o = ownerAt(c, null);
            if (o == null) { S.pre = null; return; } // sel kosong: tidak bisa mulai
            const p = S.paths[o]; p.length = idxOf(p, c) + 1; // lanjut dari tengah path
            S.activeNum = o;
        }
        S.dragging = true; S.pointerId = e.pointerId;
        try { panel.setPointerCapture(e.pointerId); } catch { }
        boardDirty();
    }
    function onPointerMove(e) {
        if (!S.dragging || e.pointerId !== S.pointerId) return;
        e.preventDefault();
        const c = cellFromEvent(e); if (!c) return;
        stepToward(c);
    }
    function onPointerUp(e) {
        if (!S.dragging || e.pointerId !== S.pointerId) return;
        finalizeGesture(false);
    }
    function onContextMenu(e) { if (e.target.closest("svg[data-nl-board]")) e.preventDefault(); }

    /* ---------- aksi tombol ---------- */
    function handleClick(e) {
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]") || t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(); return; }
        if (t.closest("[data-restart]")) { resetLevel(); return; }
        const cheat = t.closest("[data-cheat]");
        if (cheat) { handleCheat(cheat.dataset.cheat); return; }
        const btn = t.closest("[data-action]");
        if (!btn || !root.contains(btn)) return;
        const a = btn.dataset.action;
        switch (a) {
            case "nav-home":
            case "nav-levels":
                S.screen = "levels";
                S.paused = false; S.pauseStartedAt = 0;
                ui.hide("help"); ui.hide("cheats"); ui.hide("pause");
                closeOverlay(); render(); snd.click(); break;
            case "play-continue": { const ci = continueIndex(); startLevel(ci < CAMPAIGN_LEVELS ? ci + 1 : ci + 1); snd.click(); break; }
            case "start-endless": { if (starsOf(100) > 0) { startLevel(101); snd.click(); } break; }
            case "start-level": {
                const i = +btn.dataset.level;
                if (isUnlocked(i)) { startLevel(i + 1); snd.click(); }
                break;
            }
            case "open-settings": openSettings(); snd.click(); break;
            case "close-overlay": closeOverlay(); break;
            case "resume": togglePause(); break;
            case "tutorial-done":
                progress.tutorialSeen = true; save(STORE_PROGRESS, progress);
                if (S.paused && S.pauseStartedAt) S.startAt += performance.now() - S.pauseStartedAt;
                S.paused = false; S.pauseStartedAt = 0;
                closeOverlay(); syncUI(); snd.click();
                break;
            case "undo": {
                const h = S.history.pop();
                if (h && !S.won && !S.solutionShown) { S.paths = clone(h.paths); S.moves = h.moves; snd.click(); boardDirty(); }
                break;
            }
            case "reset": resetLevel(); break;
            case "hint": useHint(); break;
            case "show-solution": showSolution(); break;
            case "next-level": startLevel(S.levelNum + 1); break;
            case "replay": startLevel(S.levelNum); break;
            case "toggle-sound": settings.sound = !settings.sound; save(STORE_SETTINGS, settings); openSettings(true); snd.click(); break;
            case "toggle-haptics": settings.haptics = !settings.haptics; save(STORE_SETTINGS, settings); openSettings(true); buzz(20); break;
            case "toggle-theme":
                settings.theme = settings.theme === "light" ? "dark" : "light";
                save(STORE_SETTINGS, settings);
                app.classList.toggle("nl-light", settings.theme === "light");
                render(); openSettings(true);
                break;
            case "reset-progress":
                if (!S.confirmReset) { S.confirmReset = true; syncOverlays(true); break; }
                resetProgress();
                break;
        }
    }

    /* ---------- keyboard: H → C → P/Esc → R → aksi game (drag) ---------- */
    function onKeyDown(e) {
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!kitOpen("help")) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (kitOpen("help")) toggleHelp(false);
            else if (kitOpen("cheats")) toggleCheats(false);
            else if (S.overlay) closeOverlay();
            else togglePause();
            e.preventDefault(); return;
        }
        if (c === "KeyR") {
            if (!kitOpen("help") && !kitOpen("cheats") && !S.overlay && S.screen === "game") { resetLevel(); e.preventDefault(); }
            return;
        }
        if (c === "Enter") {
            if (kitOpen("help")) toggleHelp(false);
            else if (kitOpen("cheats")) toggleCheats(false);
            else if (S.overlay) closeOverlay();
            else if (S.paused) togglePause();
            e.preventDefault(); return;
        }
        // Papan memakai drag; tidak ada kursor keyboard, jadi panah sengaja tidak diikat.
    }

    /* ---------- timer (FR-11) ---------- */
    const timerId = setInterval(() => {
        if (S.screen === "game" && !S.won && !S.solutionShown && !S.paused) updateHUD();
    }, 250);

    /* ---------- pasang listener & mulai ---------- */
    document.addEventListener("keydown", onKeyDown);
    let boardRO = null;
    if (typeof ResizeObserver !== "undefined") {
        boardRO = new ResizeObserver(() => fitBoard());
        boardRO.observe(panel);
    }
    root.addEventListener("click", handleClick);
    panel.addEventListener("pointerdown", onPointerDown);
    panel.addEventListener("pointermove", onPointerMove);
    panel.addEventListener("pointerup", onPointerUp);
    panel.addEventListener("pointercancel", onPointerUp);
    panel.addEventListener("contextmenu", onContextMenu);
    try { localStorage.setItem(META.bestKey, String(totalStars())); } catch { }
    render();
    ui.show("help");

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"number-link"));
            clearInterval(timerId);
            timeouts.forEach(clearTimeout); timeouts.clear();
            document.removeEventListener("keydown", onKeyDown);
            if (boardRO) { boardRO.disconnect(); boardRO = null; }
            root.removeEventListener("click", handleClick);
            panel.removeEventListener("pointerdown", onPointerDown);
            panel.removeEventListener("pointermove", onPointerMove);
            panel.removeEventListener("pointerup", onPointerUp);
            panel.removeEventListener("pointercancel", onPointerUp);
            panel.removeEventListener("contextmenu", onContextMenu);
            if (actx) { try { actx.close(); } catch { } actx = null; }
        },
    };
}