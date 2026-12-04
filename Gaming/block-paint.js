/* ==== GAME: block-paint.js ==== */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";
import { iconSVG } from "../JS/icons.js";

const GAME_CSS = `
/* ---- block-paint (.bp-) ---- */
.bp{--p0:#4f46e5;--p0s:#c7d2fe;--p1:#d97706;--p1s:#fde68a;--ink:#27272a;--line:#e4e4e7}
.bp .bp-colon{color:#a1a1aa}
.bp .bp-sw{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.bp .bp-sw0{background:var(--p0)} .bp .bp-sw1{background:var(--p1)}
.bp .bp-turn{width:8px;height:8px;border-radius:50%;background:#a1a1aa;display:inline-block;flex:none}
.bp .bp-statuschip{color:var(--gui-muted)}
.bp .bp-stats p{margin:0;font-size:13px;color:var(--gui-muted);line-height:1.6}
.bp .bp-grid{--gap:4px;position:relative;display:grid;gap:var(--gap);width:max-content;margin:auto;touch-action:none}
.bp .bp-puck{position:absolute;left:0;top:0;width:var(--cs);height:var(--cs);display:grid;place-items:center;
  transform:translate(calc(var(--px)*(var(--cs) + var(--gap))),calc(var(--py)*(var(--cs) + var(--gap))));
  transition:transform .22s cubic-bezier(.2,.7,.2,1);pointer-events:none;z-index:2}
.bp .bp-cell{width:var(--cs);height:var(--cs);border-radius:8px;background:#eef0f4;
  border:1px solid #e3e6ec;transition:background-color .22s ease,border-color .22s ease}
.bp .bp-cell.bp-wall{background:#232838;border-color:#232838}
.bp .bp-cell.bp-p0{background:var(--p0s);border-color:#a5b4fc}
.bp .bp-cell.bp-p1{background:var(--p1s);border-color:#fcd34d}
.bp .bp-puck.bp-noanim{transition:none}
.bp .bp-dot{width:62%;height:62%;border-radius:50%;box-shadow:0 0 0 2.5px #fff,0 2px 6px rgba(0,0,0,.18)}
.bp .bp-puck0 .bp-dot{background:var(--p0)}
.bp .bp-puck1 .bp-dot{background:var(--p1)}
.bp .bp-route-mark{position:absolute;left:0;top:0;width:var(--cs);height:var(--cs);display:grid;place-items:center;
  transform:translate(calc(var(--px)*(var(--cs) + var(--gap))),calc(var(--py)*(var(--cs) + var(--gap)))) rotate(var(--rot,0deg));
  pointer-events:none;z-index:3}
.bp .bp-route-mark:not(.bp-route-next){opacity:.62}
.bp .bp-route-mark i{display:grid;place-items:center;width:70%;height:70%;border-radius:50%;background:rgba(15,23,42,.74)}
.bp .bp-route-mark.bp-route-next{z-index:4}
.bp .bp-route-mark.bp-route-next i{background:var(--p0);animation:bp-next-pulse 1.05s ease-in-out infinite}
@keyframes bp-next-pulse{0%,100%{transform:scale(1);box-shadow:0 0 0 2px color-mix(in srgb,var(--p0) 45%,transparent),0 2px 6px rgba(15,23,42,.3)}50%{transform:scale(1.14);box-shadow:0 0 0 7px color-mix(in srgb,var(--p0) 18%,transparent),0 0 16px var(--p0)}}
@media(prefers-reduced-motion:reduce){.bp .bp-route-mark.bp-route-next i{animation:none;box-shadow:0 0 0 3px var(--p0)}}
.bp .bp-route-mark svg{width:62%;height:62%;stroke:#fff}
.bp .bp-route-note{margin:0 0 10px;color:var(--gui-muted)}
.bp .bp-route-steps{display:flex;flex-wrap:wrap;gap:5px}
.bp .bp-route-step{display:inline-flex;align-items:center;gap:4px}
.bp .bp-route-step b{font:700 9px/1 ui-monospace,monospace;color:var(--gui-muted)}
.bp :where(svg,canvas,img){max-width:100%;height:auto}
.bp.game-fill > .bp-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:56px 12px 12px}
.bp.game-fill > .bp-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.bp .gui-pad.custom-pad{display:none;grid-template-columns:repeat(3,46px);grid-template-rows:repeat(2,46px);gap:6px;justify-content:center}
.bp.gui.touch .gui-pad.custom-pad{display:grid}
.bp .bp-dbtn{display:grid;place-items:center;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);cursor:pointer;min-width:44px;min-height:44px}
.bp .bp-dbtn:active{background:var(--gui-surface-soft)}
.bp .bp-dbtn svg{width:20px;height:20px}
.bp .bp-dbtn.bp-flash{border-color:var(--p0);box-shadow:0 0 0 2px var(--p0s)}
@media(max-width:640px){
  .bp.game-fill > .bp-panel[data-board]:has(.gui-board-top){padding-top:72px}
}
`;


/*
 * BLOCK PAINT - puzzle singleplayer.
 * Satu puck meluncur sampai menabrak dinding / tepi arena, mengecat setiap sel
 * yang dilewati. Menang jika seluruh sel terbuka berhasil dicat.
 *
 * - Level random selalu diverifikasi solvable lewat BFS (pos, paint-mask),
 *   dengan fallback koridor boustrophedon yang dijamin solvable.
 * - Deteksi "stuck" memakai BFS reachability posisi (multi-langkah).
 * - Tanpa bot, tanpa multiplayer, tanpa canvas, tanpa emoji, tanpa asset.
 */

export const META = {
    id: "block-paint",
    name: "Block Paint",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Slide your puck and paint every cell to clear the level in as few moves as possible.",
    art:
        '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="4" y="4" width="40" height="40" rx="4" stroke-opacity=".4" stroke-width="2"/>' +
        '<path d="M14 4v40M24 4v40M34 4v40M4 14h40M4 24h40M4 34h40" stroke-opacity=".22" stroke-width="1.6"/>' +
        '<rect x="6.5" y="26.5" width="7" height="7" rx="1.5" fill="currentColor" fill-opacity=".45" stroke="none"/>' +
        '<rect x="16.5" y="26.5" width="7" height="7" rx="1.5" fill="currentColor" fill-opacity=".45" stroke="none"/>' +
        '<rect x="26.5" y="26.5" width="7" height="7" rx="1.5" fill="currentColor" fill-opacity=".45" stroke="none"/>' +
        '<circle cx="10" cy="30" r="4.2" fill="#0b1020" stroke="currentColor" stroke-width="2.4"/>' +
        '<path d="M36 26l6 4-6 4" stroke-width="2.6"/>' +
        "</svg>",
    bg: ["#e0e7ff", "#c7d2fe"],
};

/* ================= pure helpers (di luar mount agar reusable) ================= */

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const DIR_LIST = ["up", "down", "left", "right"];
const ARROW_CHAR = { up: "↑", down: "↓", left: "←", right: "→" };
const ARROW_ROT = { up: "0deg", right: "90deg", down: "180deg", left: "270deg" };
const ARROW_SVG = iconSVG("arrowUp", { size: 24, strokeWidth: 3 });

const STORAGE_KEY = "blockPaintProgress_v1";
const PROGRESS_SCHEMA = 1;
const CAMPAIGN_LEVELS = 100;

/* 100 handcrafted predefined levels (static, in-file). Level 101+ uses endless generator. */
const LEVELS = [
  { id:  1, w:4, h:4, start:[1,1], walls:[[3,0]] },
  { id:  2, w:4, h:4, start:[1,1], walls:[[3,3]] },
  { id:  3, w:4, h:4, start:[1,0], walls:[[3,0]] },
  { id:  4, w:4, h:4, start:[2,2], walls:[[0,0]] },
  { id:  5, w:4, h:4, start:[1,2], walls:[[0,0],[2,1]] },
  { id:  6, w:4, h:4, start:[1,3], walls:[[1,0],[3,2]] },
  { id:  7, w:4, h:4, start:[2,1], walls:[[2,2],[1,2]] },
  { id:  8, w:4, h:4, start:[3,1], walls:[[0,0],[0,3]] },
  { id:  9, w:4, h:4, start:[2,2], walls:[[2,1],[0,0],[2,3]] },
  { id: 10, w:4, h:4, start:[2,2], walls:[[3,1],[0,3],[1,1]] },
  { id: 11, w:4, h:4, start:[3,2], walls:[[3,0],[2,3]] },
  { id: 12, w:4, h:4, start:[0,2], walls:[[3,0],[1,1]] },
  { id: 13, w:4, h:4, start:[2,3], walls:[[3,0],[1,2]] },
  { id: 14, w:4, h:4, start:[0,0], walls:[[2,0],[0,1],[3,0]] },
  { id: 15, w:4, h:4, start:[3,3], walls:[[1,3],[3,1],[1,1]] },
  { id: 16, w:4, h:5, start:[0,4], walls:[[0,3],[3,1],[3,2]] },
  { id: 17, w:4, h:5, start:[2,3], walls:[[1,0],[0,0],[3,0],[0,1]] },
  { id: 18, w:4, h:5, start:[1,4], walls:[[3,4],[0,0],[3,0],[1,2]] },
  { id: 19, w:4, h:5, start:[2,1], walls:[[2,4],[3,0],[2,3],[2,0]] },
  { id: 20, w:4, h:5, start:[0,2], walls:[[2,3],[2,2],[0,0],[2,1],[1,3]] },
  { id: 21, w:4, h:5, start:[2,3], walls:[[3,2],[0,0]] },
  { id: 22, w:5, h:4, start:[0,1], walls:[[0,0],[4,3]] },
  { id: 23, w:4, h:5, start:[1,1], walls:[[3,3],[3,4]] },
  { id: 24, w:5, h:4, start:[2,2], walls:[[3,0],[0,0],[3,2]] },
  { id: 25, w:4, h:5, start:[1,2], walls:[[3,0],[0,3],[3,3]] },
  { id: 26, w:5, h:4, start:[1,2], walls:[[4,2],[0,2],[3,0]] },
  { id: 27, w:4, h:5, start:[2,3], walls:[[1,2],[1,3],[0,2],[1,1]] },
  { id: 28, w:5, h:4, start:[4,2], walls:[[0,2],[1,2],[0,3],[4,3]] },
  { id: 29, w:4, h:5, start:[2,2], walls:[[3,1],[1,4],[2,0],[3,0]] },
  { id: 30, w:5, h:4, start:[0,2], walls:[[1,2],[1,3],[1,0],[0,0],[3,2]] },
  { id: 31, w:5, h:5, start:[1,3], walls:[[3,1],[0,2],[4,3]] },
  { id: 32, w:5, h:5, start:[3,1], walls:[[2,3],[1,1],[2,4]] },
  { id: 33, w:5, h:5, start:[4,3], walls:[[0,0],[2,4],[1,3]] },
  { id: 34, w:5, h:5, start:[3,0], walls:[[0,2],[2,4],[4,3]] },
  { id: 35, w:5, h:5, start:[2,1], walls:[[2,0],[1,2],[3,0],[2,4]] },
  { id: 36, w:5, h:5, start:[3,4], walls:[[2,1],[3,3],[3,1],[0,2]] },
  { id: 37, w:5, h:5, start:[1,4], walls:[[4,1],[4,4],[0,2],[1,0]] },
  { id: 38, w:5, h:5, start:[2,1], walls:[[4,0],[3,4],[2,3],[0,1]] },
  { id: 39, w:5, h:5, start:[3,3], walls:[[4,1],[0,4],[1,0],[0,3],[3,4]] },
  { id: 40, w:5, h:5, start:[2,4], walls:[[4,4],[0,0],[2,2],[2,1],[1,3]] },
  { id: 41, w:5, h:5, start:[4,2], walls:[[0,4],[1,0],[2,2],[4,4],[4,1]] },
  { id: 42, w:5, h:5, start:[2,0], walls:[[0,0],[2,4],[4,0],[4,3],[1,4]] },
  { id: 43, w:5, h:5, start:[2,0], walls:[[2,3],[4,0],[3,4],[4,1],[1,3],[0,0]] },
  { id: 44, w:5, h:5, start:[1,3], walls:[[1,0],[4,3],[1,1],[0,0],[0,3],[3,1]] },
  { id: 45, w:5, h:5, start:[4,1], walls:[[2,2],[2,3],[1,2],[2,0],[1,4],[1,3]] },
  { id: 46, w:5, h:5, start:[3,3], walls:[[2,1],[1,3],[2,0],[0,3]] },
  { id: 47, w:5, h:5, start:[4,0], walls:[[3,0],[2,4],[1,1],[3,1]] },
  { id: 48, w:5, h:5, start:[1,4], walls:[[2,2],[2,3],[1,2],[2,0]] },
  { id: 49, w:5, h:5, start:[2,0], walls:[[3,4],[4,0],[3,3],[2,4]] },
  { id: 50, w:5, h:5, start:[3,2], walls:[[1,2],[4,4],[2,0],[4,3],[1,3]] },
  { id: 51, w:5, h:5, start:[0,2], walls:[[2,0],[4,3],[3,1],[1,4],[4,4]] },
  { id: 52, w:5, h:5, start:[4,0], walls:[[0,2],[2,3],[3,2],[4,2],[3,1]] },
  { id: 53, w:5, h:5, start:[0,2], walls:[[4,1],[2,1],[0,4],[4,3],[1,1]] },
  { id: 54, w:5, h:5, start:[4,2], walls:[[1,4],[1,1],[3,0],[0,4],[0,0],[4,3]] },
  { id: 55, w:5, h:5, start:[0,3], walls:[[4,0],[0,4],[2,2],[1,1],[3,2],[0,2]] },
  { id: 56, w:5, h:5, start:[2,3], walls:[[2,2],[4,1],[1,1],[1,2],[1,0],[3,4]] },
  { id: 57, w:5, h:5, start:[4,4], walls:[[1,0],[2,3],[3,2],[0,2],[4,3],[3,3]] },
  { id: 58, w:5, h:5, start:[3,1], walls:[[2,2],[0,3],[1,2],[4,4],[2,3],[0,4],[4,0]] },
  { id: 59, w:5, h:5, start:[1,2], walls:[[3,4],[2,0],[1,1],[0,3],[3,1],[3,3],[0,4]] },
  { id: 60, w:5, h:5, start:[0,3], walls:[[4,0],[4,1],[0,2],[4,4],[1,2],[1,3],[3,2]] },
  { id: 61, w:5, h:6, start:[1,3], walls:[[2,0],[1,2],[2,2],[1,4],[3,5],[4,2]] },
  { id: 62, w:5, h:5, start:[0,3], walls:[[2,3],[3,1],[3,3],[3,0],[4,0]] },
  { id: 63, w:5, h:5, start:[4,0], walls:[[4,3],[1,2],[1,1],[0,1],[0,4]] },
  { id: 64, w:5, h:6, start:[4,4], walls:[[3,5],[2,0],[2,1],[3,3],[0,2],[2,4]] },
  { id: 65, w:5, h:5, start:[2,4], walls:[[1,2],[4,1],[2,2],[0,0],[1,3],[3,2]] },
  { id: 66, w:5, h:5, start:[3,1], walls:[[3,0],[0,0],[2,1],[0,1],[0,4],[4,3]] },
  { id: 67, w:5, h:6, start:[3,1], walls:[[3,3],[4,5],[4,1],[4,0],[1,3],[1,4]] },
  { id: 68, w:5, h:5, start:[4,3], walls:[[0,1],[1,2],[0,0],[4,4],[4,1],[3,1]] },
  { id: 69, w:5, h:5, start:[1,2], walls:[[4,0],[3,3],[3,4],[0,4],[0,3],[2,3],[0,2]] },
  { id: 70, w:5, h:6, start:[4,3], walls:[[1,5],[2,1],[2,0],[2,2],[4,0],[1,0],[0,0]] },
  { id: 71, w:5, h:5, start:[4,2], walls:[[1,3],[1,1],[4,4],[3,0],[0,4],[4,0],[3,3]] },
  { id: 72, w:5, h:5, start:[2,1], walls:[[4,4],[0,3],[3,4],[4,3],[1,1],[2,4],[1,2]] },
  { id: 73, w:5, h:6, start:[2,5], walls:[[4,2],[2,1],[2,2],[2,0],[4,0],[4,5],[0,0],[3,0]] },
  { id: 74, w:5, h:5, start:[1,2], walls:[[2,2],[3,2],[1,4],[0,4],[4,2],[0,0],[2,0],[1,0]] },
  { id: 75, w:5, h:5, start:[2,3], walls:[[3,3],[0,4],[4,4],[4,0],[2,2],[3,4],[2,1],[0,1]] },
  { id: 76, w:5, h:6, start:[4,5], walls:[[2,0],[0,4],[0,3],[3,2],[3,4],[1,4]] },
  { id: 77, w:6, h:5, start:[3,3], walls:[[5,4],[4,2],[0,2],[2,3],[2,2],[3,2]] },
  { id: 78, w:5, h:6, start:[0,1], walls:[[3,2],[2,4],[3,1],[0,5],[2,5],[4,5]] },
  { id: 79, w:6, h:5, start:[3,2], walls:[[5,2],[2,4],[0,2],[0,1],[2,1],[4,2]] },
  { id: 80, w:5, h:6, start:[0,4], walls:[[0,0],[3,2],[4,1],[4,5],[1,4],[1,5],[1,3]] },
  { id: 81, w:6, h:5, start:[1,1], walls:[[1,4],[2,1],[5,2],[0,3],[0,4],[1,3],[1,2]] },
  { id: 82, w:5, h:6, start:[3,2], walls:[[0,0],[2,4],[2,5],[3,1],[2,2],[0,4],[4,4]] },
  { id: 83, w:6, h:5, start:[0,4], walls:[[5,4],[1,1],[2,3],[3,3],[0,2],[5,0],[4,4]] },
  { id: 84, w:5, h:6, start:[1,4], walls:[[0,1],[0,5],[1,5],[4,5],[4,3],[3,2],[0,0],[4,0]] },
  { id: 85, w:6, h:5, start:[5,0], walls:[[4,3],[2,3],[0,4],[2,1],[3,0],[5,1],[2,2],[0,3]] },
  { id: 86, w:5, h:6, start:[2,4], walls:[[3,5],[0,1],[0,0],[2,3],[4,0],[4,3],[3,0],[3,3]] },
  { id: 87, w:6, h:5, start:[3,2], walls:[[2,3],[3,0],[4,0],[0,0],[2,4],[5,0],[4,3],[5,3]] },
  { id: 88, w:5, h:6, start:[3,2], walls:[[1,0],[4,0],[0,5],[3,3],[0,4],[3,5],[0,0],[3,4],[4,5]] },
  { id: 89, w:6, h:5, start:[0,2], walls:[[4,3],[3,4],[0,4],[4,4],[1,4],[2,2],[3,3],[2,0],[1,2]] },
  { id: 90, w:5, h:6, start:[4,1], walls:[[4,4],[3,3],[2,2],[2,3],[0,2],[4,0],[0,1],[3,2],[0,3]] },
  { id: 91, w:6, h:5, start:[2,0], walls:[[4,0],[4,1],[5,4],[0,0],[0,4],[5,0],[3,2]] },
  { id: 92, w:5, h:6, start:[3,2], walls:[[0,3],[4,1],[3,3],[4,3],[0,0],[3,4],[3,1]] },
  { id: 93, w:6, h:5, start:[1,3], walls:[[4,0],[0,4],[5,4],[0,1],[2,1],[3,0],[0,0]] },
  { id: 94, w:5, h:6, start:[0,1], walls:[[0,5],[1,5],[2,5],[4,0],[4,4],[3,3],[2,3],[0,2]] },
  { id: 95, w:6, h:5, start:[1,3], walls:[[5,4],[1,1],[5,2],[5,3],[0,1],[1,2],[2,2],[4,4]] },
  { id: 96, w:5, h:6, start:[3,1], walls:[[4,0],[3,3],[1,3],[4,5],[2,2],[4,1],[1,2],[1,4]] },
  { id: 97, w:6, h:5, start:[2,3], walls:[[5,2],[3,0],[0,0],[5,3],[4,0],[5,4],[4,3],[4,4],[4,2]] },
  { id: 98, w:5, h:6, start:[1,1], walls:[[4,2],[4,4],[0,0],[0,3],[1,4],[4,3],[1,0],[4,5],[3,5]] },
  { id: 99, w:6, h:5, start:[2,3], walls:[[4,4],[5,0],[0,2],[1,2],[5,4],[0,4],[5,3],[3,3],[0,3]] },
  { id:100, w:5, h:6, start:[0,5], walls:[[2,1],[1,4],[1,2],[0,3],[0,4],[2,2],[3,1],[0,2],[4,3],[1,1]] },
];

function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1 };
}
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        const unlocked = Math.max(1, Math.min(9999, Math.floor(Number(raw.unlocked) || 1)));
        return { schema: PROGRESS_SCHEMA, unlocked };
    } catch {
        return freshProgress();
    }
}
function saveProgress(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch {}
}

/* Luncuran: berhenti di dinding / tepi arena. */
function slide(cells, pos, dir, block) {
    const h = cells.length, w = cells[0].length;
    const d = DIRS[dir];
    if (!d || !pos) return { stop: { x: pos.x, y: pos.y }, path: [{ x: pos.x, y: pos.y }], moved: false };
    let x = pos.x, y = pos.y;
    const path = [{ x, y }];
    for (; ;) {
        const nx = x + d[0], ny = y + d[1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || cells[ny][nx]) break;
        if (block && block.x === nx && block.y === ny) break;
        x = nx; y = ny;
        path.push({ x, y });
    }
    return { stop: { x, y }, path, moved: path.length > 1 };
}

/* BFS (posisi, bitmask cat) untuk membuktikan level solvable. */
function solveBFS(level, budget) {
    const { w, h, cells } = level;
    const bit = new Int32Array(w * h).fill(-1);
    let n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!cells[y][x]) bit[y * w + x] = n++;
    const s = level.start;
    if (!n || !s || cells[s.y][s.x]) return { ok: false };
    if (n === 1) return { ok: true };
    const full = (1 << n) - 1, span = full + 1;
    const startMask = 1 << bit[s.y * w + s.x];
    if (startMask === full) return { ok: true };
    let cap = budget ? Math.min(budget.left, 200000) : 200000;
    const seen = new Set([s.y * w * span + s.x * span + startMask]);
    const q = [{ p: s.y * w + s.x, m: startMask, d: 0 }];
    let head = 0;
    while (head < q.length) {
        if (cap <= 0) { if (budget) budget.left = 0; return { ok: false, abort: true }; }
        cap--; if (budget) budget.left--;
        const cur = q[head++];
        const px = cur.p % w, py = (cur.p / w) | 0;
        for (const dir of DIR_LIST) {
            const r = slide(cells, { x: px, y: py }, dir);
            if (!r.moved) continue;
            let nm = cur.m;
            for (const c of r.path) nm |= 1 << bit[c.y * w + c.x];
            if (nm === full) return { ok: true };
            const np = r.stop.y * w + r.stop.x;
            const key = np * span + nm;
            if (seen.has(key)) continue;
            seen.add(key);
            q.push({ p: np, m: nm, d: cur.d + 1 });
        }
    }
    return { ok: false };
}

function connected(level) {
    const { w, h, cells } = level;
    const seen = new Uint8Array(w * h);
    const stack = [level.start.y * w + level.start.x];
    seen[stack[0]] = 1;
    let cnt = 0;
    while (stack.length) {
        const p = stack.pop(); cnt++;
        const x = p % w, y = (p / w) | 0;
        for (const dir of DIR_LIST) {
            const d = DIRS[dir], nx = x + d[0], ny = y + d[1];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h || cells[ny][nx] || seen[ny * w + nx]) continue;
            seen[ny * w + nx] = 1;
            stack.push(ny * w + nx);
        }
    }
    return cnt === level.free;
}

/* Fallback yang dijamin solvable: koridor boustrophedon. */
function corridorLevel(w, h) {
    const cells = [];
    for (let y = 0; y < h; y++) cells.push(new Array(w).fill(1));
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x++) cells[y][x] = 0;
    for (let y = 1; y < h; y += 2) cells[y][((y - 1) / 2) % 2 === 0 ? w - 1 : 0] = 0;
    const walls = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (cells[y][x]) walls.push(y * w + x);
    return { w, h, walls, cells, start: { x: 0, y: 0 }, free: w * h - walls.length };
}

/* Random walls + random start, di-retry sampai BFS membuktikan solvable. */
function genLevel(w, h, wallCount, rng = Math.random) {
    const size = w * h;
    let wc = Math.max(0, Math.min((wallCount || 0) | 0, size - 8));
    if (size - wc > 20) wc = size - 20; // jaga state space bitmask tetap kecil
    const budget = { left: 700000 };
    for (let attempt = 0; attempt < 400; attempt++) {
        if (budget.left <= 0) break;
        const cells = [];
        for (let y = 0; y < h; y++) cells.push(new Array(w).fill(0));
        const walls = [];
        let guard = 0;
        while (walls.length < wc && guard++ < 300) {
            const f = (rng() * size) | 0;
            const fy = (f / w) | 0, fx = f % w;
            if (!cells[fy][fx]) { cells[fy][fx] = 1; walls.push(f); }
        }
        const open = [];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!cells[y][x]) open.push({ x, y });
        if (open.length < 2 || open.length > 20) continue;
        const level = { w, h, walls, cells, start: open[(rng() * open.length) | 0], free: open.length };
        if (!connected(level)) continue;
        if (solveBFS(level, budget).ok) return level; // terbukti solvable
    }
    return corridorLevel(w, h); // dijamin solvable secara konstruktif
}

function endlessCfg(n) {
    const tier = Math.max(0, n - CAMPAIGN_LEVELS - 1);
    const w = tier % 4 < 2 ? 5 : 6;
    const h = tier % 3 === 0 ? 5 : 6;
    const walls = Math.min(8, 4 + Math.floor(tier / 8));
    return { w, h, walls };
}

function generateEndlessLevel(n) {
    const rng = mulberry32(0xB10C * n + 0x5A17);
    const cfg = endlessCfg(n);
    return genLevel(cfg.w, cfg.h, cfg.walls, rng);
}

function buildLevelFromSpec(spec) {
    const { w, h, start, walls } = spec;
    const cells = [];
    for (let y = 0; y < h; y++) cells.push(new Array(w).fill(0));
    const wallIdx = [];
    for (const [wx, wy] of walls) {
        if (wx >= 0 && wx < w && wy >= 0 && wy < h && !cells[wy][wx]) {
            cells[wy][wx] = 1;
            wallIdx.push(wy * w + wx);
        }
    }
    let free = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!cells[y][x]) free++;
    const sx = start && Number.isFinite(start[0]) ? start[0] : 0;
    const sy = start && Number.isFinite(start[1]) ? start[1] : 0;
    const safeStart = (sx >= 0 && sx < w && sy >= 0 && sy < h && !cells[sy][sx]) ? { x: sx, y: sy } : null;
    let resolvedStart = safeStart;
    if (!resolvedStart) {
        for (let y = 0; y < h && !resolvedStart; y++) for (let x = 0; x < w; x++) if (!cells[y][x]) { resolvedStart = { x, y }; break; }
    }
    return { w, h, cells, walls: wallIdx, start: resolvedStart || { x: 0, y: 0 }, free };
}

function getLevelDef(n) {
    const levelNo = Math.max(1, Math.floor(Number(n) || 1));
    if (levelNo <= CAMPAIGN_LEVELS) {
        const spec = LEVELS[levelNo - 1] || LEVELS[0];
        return { ...buildLevelFromSpec(spec), predefined: true, levelNo };
    }
    const generated = generateEndlessLevel(levelNo);
    return { ...generated, predefined: false, levelNo };
}

/* Cek semua posisi yang bisa dicapai (multi-luncuran), bukan hanya satu luncuran. */
function canPaint(st) {
    const { cells, w } = st.level;
    const seen = new Set([st.puck.y * w + st.puck.x]);
    const stack = [st.puck];
    while (stack.length) {
        const p = stack.pop();
        for (const dir of DIR_LIST) {
            const r = slide(cells, p, dir);
            for (const c of r.path) if (st.painted[c.y * w + c.x] === 0) return true;
            if (r.moved) {
                const k = r.stop.y * w + r.stop.x;
                if (!seen.has(k)) { seen.add(k); stack.push(r.stop); }
            }
        }
    }
    return false;
}

/* Langkah terbaik: greedy cat terbanyak; jika nol, cari jalur terpendek
   menuju luncuran yang mengecat (dipakai hint dan cheat). */
function bestMove(st) {
    const { cells, w } = st.level;
    const pos = st.puck;
    let best = null, bestGain = 0;
    for (const dir of DIR_LIST) {
        const r = slide(cells, pos, dir);
        if (!r.moved) continue;
        let g = 0;
        for (const c of r.path) if (st.painted[c.y * w + c.x] === 0) g++;
        if (g > 0 && (g > bestGain || (g === bestGain && Math.random() < 0.5))) { bestGain = g; best = dir; }
    }
    if (best) return { dir: best, gain: bestGain };
    const startK = pos.y * w + pos.x;
    const prev = new Map([[startK, null]]);
    const q = [pos];
    let head = 0;
    while (head < q.length) {
        const p = q[head++];
        for (const dir of DIR_LIST) {
            const r = slide(cells, p, dir);
            if (!r.moved) continue;
            let g = 0;
            for (const c of r.path) if (st.painted[c.y * w + c.x] === 0) g++;
            if (g > 0) {
                let curK = p.y * w + p.x, first = dir;
                while (prev.get(curK)) { const e = prev.get(curK); first = e.dir; curK = e.k; }
                return { dir: first, gain: 0 };
            }
            const k = r.stop.y * w + r.stop.x;
            if (!prev.has(k)) { prev.set(k, { k: p.y * w + p.x, dir }); q.push(r.stop); }
        }
    }
    return null;
}

/* Rute lengkap dari posisi + cat saat ini sampai semua sel tercat.
   BFS (posisi, bitmask cat) — sama seperti verify level, tapi mengembalikan
   urutan luncuran beserta posisi awal tiap luncuran untuk digambar di board. */
function solveRoute(st) {
    const { cells, w, h } = st.level;
    const bit = new Int32Array(w * h).fill(-1);
    let n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!cells[y][x]) bit[y * w + x] = n++;
    const full = (1 << n) - 1, span = full + 1;
    let mask = 0;
    for (let k = 0; k < st.painted.length; k++) {
        if (st.painted[k] === 1 && bit[k] >= 0) mask |= 1 << bit[k];
    }
    if (mask === full) return [];
    const sx = st.puck.x, sy = st.puck.y;
    if (cells[sy][sx]) return null;
    const startK = sy * w + sx;
    const nodes = new Map([[startK * span + mask, null]]);
    const q = [{ p: startK, m: mask }];
    let head = 0, cap = 200000;
    while (head < q.length && cap-- > 0) {
        const cur = q[head++];
        const x = cur.p % w, y = (cur.p / w) | 0;
        for (const dir of DIR_LIST) {
            const r = slide(cells, { x, y }, dir);
            if (!r.moved) continue;
            let nm = cur.m;
            for (const c of r.path) nm |= 1 << bit[c.y * w + c.x];
            const np = r.stop.y * w + r.stop.x;
            const nk = np * span + nm;
            if (nm === full) {
                const steps = [{ dir, x, y }];
                let k = cur.p * span + cur.m;
                while (nodes.get(k)) { const e = nodes.get(k); steps.push({ dir: e.dir, x: e.x, y: e.y }); k = e.k; }
                return steps.reverse();
            }
            if (nodes.has(nk)) continue;
            nodes.set(nk, { k: cur.p * span + cur.m, dir, x, y });
            q.push({ p: np, m: nm });
        }
    }
    return null; // posisi sekarang sudah tidak punya rute solvable
}

function paintedCount(st) {
    let n = 0;
    for (const v of st.painted) if (v === 1) n++;
    return n;
}

function makeState(levelNo) {
    const n = Math.max(1, Math.floor(Number(levelNo) || 1));
    const level = getLevelDef(n);
    const start = { x: level.start.x, y: level.start.y };
    const painted = new Array(level.w * level.h).fill(0);
    painted[start.y * level.w + start.x] = 1;
    return {
        v: 3, levelNo: n,
        level: { w: level.w, h: level.h, cells: level.cells, walls: level.walls, free: level.free },
        predefined: !!level.predefined,
        start, puck: { x: start.x, y: start.y }, painted, moves: 0,
        status: "playing", won: null, lastPath: [],
    };
}

/* ================= mount ================= */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"block-paint"), GAME_CSS);
    const { onExit = () => { } , category = META.category } = context;
    let state = null;
    let progress = loadProgress();
    let helpOpen = true, cheatsOpen = false, paused = false, routeOpen = false, routeShown = false;

    /* ---------- shell: HUD + board + overlays ---------- */
    const kitUI = createGameShell(root, {
        prefix: "bp",
        boardClass: "bp-panel",
        category: category || META.category,
        hud: { keys: { level: "level" }, hiddenChips: ["score", "best", "time", "moves"] },
        info: [
        { raw: "<span class=\"bp-chip gui-chip\"><i class=\"bp-sw bp-sw0\"></i><b data-hud=\"painted\">0</b><span class=\"bp-colon\">/</span><span data-hud=\"total\">0</span></span>" },
        { raw: "<span class=\"bp-chip gui-chip\"><b data-hud=\"moves\">0</b><span> moves</span></span>" },
        { raw: "<span class=\"bp-chip gui-chip\"><i class=\"bp-turn\" data-turn=\"\"></i><span data-hud=\"turn\">Your turn</span></span>" },
        { raw: "<span class=\"bp-chip bp-statuschip gui-chip\"><i class=\"bp-turn\" data-dot=\"\"></i><span data-status=\"\">Slide to paint</span></span>" }
        ],
        controls: [
        { label: "New", attrs: "type=\"button\" data-shuffle=\"\"" }
        ],
        board: {
          type: "builder",
          build(board, { mk }) {
            board.insertAdjacentHTML("beforeend", "<div class=\"bp-grid\" data-grid=\"\"></div>");
          },
        },
        overlays: {
          help: {
            title: "How to play",
            closeLabel: "Close", closeAction: "help-close",
            sections: [
          { title: "Goal", items: ["Slide your puck until it hits a wall or the edge; every cell you cross is painted.","Paint every open cell to clear the level. Each level is verified solvable."], paragraphs: [] },
          { title: "Desktop", items: ["<span class=\"gui-kbd\">Arrows</span> / <span class=\"gui-kbd\">W A S D</span> — slide in a direction.","Click any cell to slide toward it.","<span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause · <span class=\"gui-kbd\">R</span> restart · <span class=\"gui-kbd\">N</span> new level."], paragraphs: [] },
          { title: "Mobile", items: ["Use the direction pad below the board, or swipe across the board.","Tap a cell to slide toward it."], paragraphs: [] },
          { title: "Rules", items: ["Every slide counts as one move, even if it paints nothing new.","If no unpainted cell can be reached, the level ends as unsolved.","Cheats → Show solution reveals the full route from your current position."], paragraphs: [] }
            ],
            note: "Press H to reopen this guide",
            primary: "Got it", primaryAction: "help-close",
          },
          cheat: {
            title: "Cheats",
            closeLabel: "Close", closeAction: "cheat-close",
            cardActions: [
          { key: "cheat", value: "route", label: "Show solution" },
          { key: "cheat", value: "auto", label: "Best move" },
          { key: "cheat", value: "paint", label: "Paint +5" },
          { key: "cheat", value: "clear", label: "Paint all" },
          { key: "cheat", value: "level", label: "Skip level" }
            ],
          },
          route: {
            title: "Solution route",
            closeLabel: "Close", closeAction: "route-close",
            body: "<p class=\"bp-route-note\" data-route-note=\"\"></p><div class=\"bp-route-steps\" data-route-steps></div>",
            primary: "Close", primaryAction: "route-close",
          },
          pause: {
            title: "Paused",
            primary: "Resume", primaryAction: "resume",
          },
        result: {
          title: "<span data-result-title>Done</span>",
          body: "<div ></div> <div class=\"bp-stats\"><p data-result-sub=\"\"></p></div> <div > <button class=\"gui-btn gui-primary\" type=\"button\" data-act=\"new\">Next level</button> <button class=\"gui-btn\" type=\"button\" data-act=\"restart\">Restart</button> </div>",
        }
        },
      pad: {
        build(padEl, { mk }) {
          padEl.setAttribute("aria-label", "Direction pad");
          const icon = (name) => iconSVG(name, { size: 20, strokeWidth: 2.5 });
          padEl.insertAdjacentHTML("beforeend",
            '<button class="bp-dbtn" type="button" data-dir="up" style="grid-column:2;grid-row:1" aria-label="Up">' + icon("arrowUp") + '</button>' +
            '<button class="bp-dbtn" type="button" data-dir="left" style="grid-column:1;grid-row:2" aria-label="Left">' + icon("arrowLeft") + '</button>' +
            '<button class="bp-dbtn" type="button" data-dir="down" style="grid-column:2;grid-row:2" aria-label="Down">' + icon("arrowDown") + '</button>' +
            '<button class="bp-dbtn" type="button" data-dir="right" style="grid-column:3;grid-row:2" aria-label="Right">' + icon("arrowRight") + '</button>'
          );
        },
      },
    });

    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
    (() => { const c = root.querySelector('[data-ov="cheat"]'); if (c) { c.classList.add("bp-ov"); c.setAttribute("data-cheats", ""); } })();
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
    root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("bp-btn-label"));
    root.querySelector('[data-ov="result"]')?.setAttribute("data-result", "");

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const grid = $("[data-grid]");
    const statusEl = $("[data-status]");
    const dotEl = $("[data-dot]");
    const turnDot = $("[data-turn]");
    const hud = {
        level: $('[data-hud="level"]'),
        painted: $('[data-hud="painted"]'),
        total: $('[data-hud="total"]'),
        moves: $('[data-hud="moves"]'),
        turn: $('[data-hud="turn"]'),
    };
    const ov = {
        result: $("[data-result]"),
        pause: $('[data-ov="pause"]'),
        cheat: $(".bp-ov[data-cheats]"),
        route: $('[data-ov="route"]'),
        help: $('[data-ov="help"]'),
    };
    const routeNote = $("[data-route-note]");
    const routeSteps = $("[data-route-steps]");
    const resultTitle = $("[data-result-title]");
    const resultSub = $("[data-result-sub]");
    const pauseBtn = $("[data-pause]");
    const cheatsBtn = $("button[data-cheats]");

    /* ---------- timers (dijeda saat pause) ---------- */
    let timers = [];
    const queued = [];
    const later = (fn, ms) => {
        if (paused) { queued.push({ fn, ms }); return null; }
        const t = setTimeout(() => { timers = timers.filter((x) => x !== t); fn(); }, ms);
        timers.push(t);
        return t;
    };
    const flushQueued = () => { while (queued.length) { const q = queued.shift(); later(q.fn, q.ms); } };
    const clearTimers = () => {
        timers.forEach(clearTimeout); timers = [];
        queued.length = 0;
    };

    /* ---------- aturan main ---------- */
    function persistProgress() {
        if (!state) return;
        if (state.won && state.levelNo >= progress.unlocked) {
            progress.unlocked = Math.min(9999, state.levelNo + 1);
            saveProgress(progress);
        }
    }

    function finish(won) {
        state.status = "over";
        state.won = won;
        if (won) persistProgress();
    }

    function checkEnd() {
        if (paintedCount(state) >= state.level.free) { finish(true); return; }
        if (!canPaint(state)) finish(false);
    }

    function performMove(dir) {
        const st = state;
        const r = slide(st.level.cells, st.puck, dir);
        if (!r.moved) return false;
        st.moves++;
        st.puck = { x: r.stop.x, y: r.stop.y };
        st.lastPath = r.path.map((c) => c.y * st.level.w + c.x);
        for (const k of st.lastPath) if (st.painted[k] === 0) st.painted[k] = 1;
        checkEnd();
        return true;
    }

    function restartLevel() {
        const st = state, { w, h } = st.level;
        st.puck = { x: st.start.x, y: st.start.y };
        st.painted = new Array(w * h).fill(0);
        st.painted[st.start.y * w + st.start.x] = 1;
        st.moves = 0;
        st.status = "playing"; st.won = null; st.lastPath = [];
    }

    function applyCheat(kind) {
        const st = state;
        if (!st) return;
        const { cells, w } = st.level;
        const isFree = (k) => !cells[(k / w) | 0][k % w];
        switch (kind) {
            case "auto": {
                if (st.status !== "playing") return;
                const mv = bestMove(st);
                if (mv) performMove(mv.dir); else checkEnd();
                break;
            }
            case "paint": {
                if (st.status !== "playing") return;
                const empty = [];
                st.painted.forEach((v, k) => { if (v === 0 && isFree(k)) empty.push(k); });
                for (let i = empty.length - 1; i > 0; i--) {
                    const j = (Math.random() * (i + 1)) | 0;
                    [empty[i], empty[j]] = [empty[j], empty[i]];
                }
                const take = empty.slice(0, 5);
                for (const k of take) st.painted[k] = 1;
                st.lastPath = take;
                checkEnd();
                break;
            }
            case "clear":
                if (st.status !== "playing") return;
                st.painted = st.painted.map((v, k) => (v === 0 && isFree(k) ? 1 : v));
                finish(true);
                break;
            case "level":
                state = makeState(st.levelNo + 1);
                break;
        }
    }

    function applyAction(action) {
        if (!state || !action) return;
        if (routeOpen) routeOpen = false;
        if (routeShown && action.type !== "move") clearRouteMarkers();
        switch (action.type) {
            case "move":
                if (state.status !== "playing" || !DIRS[action.dir]) return;
                if (performMove(action.dir)) publish();
                return;
            case "cheat": applyCheat(action.kind); publish(); return;
            case "restart": restartLevel(); publish(); return;
            case "new": state = makeState(state.levelNo + 1); publish(); return;
            case "reshuffle": {
                if (state.levelNo > CAMPAIGN_LEVELS) {
                    const cfg = endlessCfg(state.levelNo);
                    const level = genLevel(cfg.w, cfg.h, cfg.walls);
                    const start = { x: level.start.x, y: level.start.y };
                    const painted = new Array(level.w * level.h).fill(0);
                    painted[start.y * level.w + start.x] = 1;
                    state = {
                        v: 3, levelNo: state.levelNo,
                        level: { w: level.w, h: level.h, cells: level.cells, walls: level.walls, free: level.free },
                        predefined: false,
                        start, puck: { x: start.x, y: start.y }, painted, moves: 0,
                        status: "playing", won: null, lastPath: [],
                    };
                } else {
                    state = makeState(state.levelNo);
                }
                publish(); return;
            }
        }
    }

    /* ---------- rendering ---------- */
    let builtKey = "", cellEls = [], puckEl = null, prevPainted = null;
    let routeEls = [];

    function ensureBoard() {
        const { w, h, walls } = state.level;
        const key = state.levelNo + ":" + w + "x" + h + ":" + walls.join(",");
        if (key === builtKey) return false;
        builtKey = key;
        grid.innerHTML = "";
        grid.style.setProperty("--cs", w >= 5 || h >= 5 ? "clamp(38px,12vmin,56px)" : "clamp(42px,13vmin,64px)");
        grid.style.gridTemplateColumns = "repeat(" + w + ", var(--cs))";
        cellEls = [];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const div = document.createElement("div");
            div.className = "bp-cell" + (state.level.cells[y][x] ? " bp-wall" : "");
            div.dataset.k = y * w + x;
            grid.appendChild(div);
            cellEls.push(div);
        }
        puckEl = document.createElement("div");
        puckEl.className = "bp-puck bp-puck0 bp-noanim";
        const d = document.createElement("div");
        d.className = "bp-dot";
        puckEl.appendChild(d);
        grid.appendChild(puckEl);
        prevPainted = null;
        return true;
    }

    function placePuck(anim) {
        if (!puckEl) return;
        if (!anim) puckEl.classList.add("bp-noanim");
        puckEl.style.setProperty("--px", state.puck.x);
        puckEl.style.setProperty("--py", state.puck.y);
        if (!anim) { void puckEl.offsetWidth; puckEl.classList.remove("bp-noanim"); }
    }

    function clearRouteMarkers() {
        routeEls.forEach((el) => el.remove());
        routeEls = [];
        routeShown = false;
    }

    function drawRoute(steps) {
        clearRouteMarkers();
        steps.forEach((step, i) => {
            const el = document.createElement("div");
            el.className = "bp-route-mark" + (i === 0 ? " bp-route-next" : "");
            el.style.setProperty("--px", step.x);
            el.style.setProperty("--py", step.y);
            el.style.setProperty("--rot", ARROW_ROT[step.dir]);
            el.innerHTML = "<i>" + ARROW_SVG + "</i>";
            grid.appendChild(el);
            routeEls.push(el);
        });
        routeShown = true;
    }

    function toggleRoute(on) {
        routeOpen = typeof on === "boolean" ? on : !routeOpen;
        render();
    }

    /* Cheat "Show solution": rute lengkap dari posisi/cat sekarang. */
    function showRoute() {
        if (!state || helpOpen || paused) return;
        const steps = solveRoute(state);
        cheatsOpen = false;
        routeOpen = true;
        if (!steps) {
            if (routeNote) routeNote.textContent = "No solvable route from this position. Restart or reshuffle the level.";
            if (routeSteps) routeSteps.innerHTML = "";
            clearRouteMarkers();
        } else {
            if (routeNote) routeNote.textContent = steps.length + (steps.length === 1 ? " move" : " moves") + " to clear the level. Follow the blinking arrow on the board:";
            if (routeSteps) routeSteps.innerHTML = steps.map((s, i) =>
                '<span class="bp-route-step"><b>' + (i + 1) + '</b><span class="gui-kbd">' + ARROW_CHAR[s.dir] + "</span></span>").join("");
            drawRoute(steps);
        }
        render();
    }

    /* Overlay prioritas: help > cheats > pause > result. */
    function syncOverlays() {
        ov.help.hidden = !helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen || routeOpen;
        ov.route.hidden = !routeOpen || helpOpen;
        ov.pause.hidden = !paused || cheatsOpen || routeOpen || helpOpen;
        ov.result.hidden = !state || state.status !== "over" || paused || cheatsOpen || routeOpen || helpOpen;
        if (cheatsBtn) {
            cheatsBtn.classList.toggle("on", cheatsOpen);
            const label = cheatsBtn.querySelector(".bp-btn-label");
            if (label) label.textContent = cheatsOpen ? "Close" : "Cheats";
            cheatsBtn.setAttribute("aria-label", cheatsOpen ? "Close cheats" : "Cheats");
        }
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".bp-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        }
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }

    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) {
            helpOpen = false;
            if (routeOpen) { routeOpen = false; clearRouteMarkers(); }
        }
        render();
    }

    function setPaused(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) { render(); return; }
        paused = next;
        if (paused) {
            helpOpen = false; cheatsOpen = false; routeOpen = false; clearRouteMarkers();
            root.querySelectorAll(".bp-dbtn.bp-flash").forEach((b) => b.classList.remove("bp-flash"));
        } else {
            flushQueued();
        }
        render();
    }

    function render() {
        if (!state) { statusEl.textContent = "Loading"; syncOverlays(); return; }
        const rebuilt = ensureBoard();

        // sel + stagger cat untuk sel yang baru diwarnai
        const newly = [];
        for (let k = 0; k < cellEls.length; k++) {
            const v = state.painted[k];
            cellEls[k].classList.toggle("bp-p0", v === 1);
            if (!rebuilt && prevPainted && v > 0 && prevPainted[k] === 0) newly.push(k);
        }
        if (newly.length) {
            const order = state.lastPath || [];
            newly.sort((a, b) => order.indexOf(a) - order.indexOf(b));
            newly.forEach((k, i) => {
                const el = cellEls[k];
                el.style.transitionDelay = i * 35 + "ms";
                later(() => { el.style.transitionDelay = ""; }, 450 + i * 35);
            });
        }
        prevPainted = state.painted.slice();
        placePuck(!rebuilt);

        // HUD
        const done = paintedCount(state);
        hud.level.textContent = String(state.levelNo);
        hud.painted.textContent = String(done);
        hud.total.textContent = String(state.level.free);
        hud.moves.textContent = String(state.moves);

        if (state.status === "over") {
            const endless = state.levelNo > CAMPAIGN_LEVELS;
            hud.turn.textContent = state.won ? "Cleared" : "Stuck";
            statusEl.textContent = state.won ? "Level cleared" : "No more paint";
            const c = state.won ? "#22c55e" : "#a1a1aa";
            dotEl.style.background = c;
            turnDot.style.background = c;
            if (state.won && state.levelNo === CAMPAIGN_LEVELS) {
                resultTitle.textContent = "Campaign complete!";
                resultSub.textContent = done + "/" + state.level.free + " cells in " + state.moves + " moves - Level 100 cleared. Endless mode unlocked from Level 101+.";
            } else {
                resultTitle.textContent = state.won ? "Level cleared" : "Stuck";
                resultSub.textContent = done + "/" + state.level.free + " cells in " + state.moves + " moves - " + (endless ? "Endless " : "") + "Level " + state.levelNo;
            }
        } else {
            hud.turn.textContent = "Your turn";
            statusEl.textContent = state.levelNo > CAMPAIGN_LEVELS ? "Endless: paint every cell" : "Slide to paint every cell";
            dotEl.style.background = "#4f46e5";
            turnDot.style.background = "#4f46e5";
        }
        syncOverlays();
    }

    function publish() {
        /* Rute tetap aktif setelah langkah: hitung ulang dari posisi baru supaya
           panah berkedip selalu menunjukkan langkah berikutnya. */
        if (routeShown) {
            if (state && state.status === "playing") {
                const steps = solveRoute(state);
                if (steps && steps.length) drawRoute(steps); else clearRouteMarkers();
            } else {
                clearRouteMarkers();
            }
        }
        render();
    }

    /* ---------- input: klik / swipe / keyboard / dpad ---------- */
    function tryMove(dir) {
        if (!state || state.status !== "playing") return;
        if (paused || helpOpen || cheatsOpen || routeOpen) return;
        applyAction({ type: "move", dir });
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-route-close]")) { toggleRoute(false); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-resume]")) { setPaused(false); return; }
        if (t.closest("[data-shuffle]")) { if (!helpOpen && !paused) applyAction({ type: "reshuffle" }); return; }
        if (t.closest("[data-restart]")) { if (!helpOpen && !paused) applyAction({ type: "restart" }); return; }
        if (t.closest("button[data-cheats]")) { toggleCheats(); return; }
        const dirBtn = t.closest("[data-dir]");
        if (dirBtn) { tryMove(dirBtn.dataset.dir); return; }
        const cheatBtn = t.closest("[data-cheat]");
        if (cheatBtn) {
            const kind = cheatBtn.dataset.cheat;
            if (kind === "route" || kind === "hint") { showRoute(); return; }
            if (!helpOpen && !paused) applyAction({ type: "cheat", kind });
            return;
        }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "help") { toggleHelp(); return; }
            if (a === "help-close") { toggleHelp(false); return; }
            if (a === "cheats") { toggleCheats(); return; }
            if (a === "cheat-close" || a === "close-cheats") { toggleCheats(false); return; }
            if ((a === "restart" || a === "new" || a === "reshuffle") && !helpOpen && !paused) applyAction({ type: a });
            return;
        }
        // klik sel board (desktop): arah = sumbu dominan dari puck ke sel
        const cell = t.closest(".bp-cell");
        if (cell && grid.contains(cell) && state && state.status === "playing" && !paused && !helpOpen && !cheatsOpen) {
            const k = +cell.dataset.k, w = state.level.w;
            const dx = (k % w) - state.puck.x;
            const dy = ((k / w) | 0) - state.puck.y;
            if (!dx && !dy) return;
            tryMove(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
        }
    }

    let pStart = null, swiped = false;
    const onPointerDown = (e) => { pStart = { x: e.clientX, y: e.clientY }; swiped = false; };
    const onPointerUp = (e) => {
        if (!pStart) return;
        const dx = e.clientX - pStart.x, dy = e.clientY - pStart.y;
        pStart = null;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 14) return;
        swiped = true;
        tryMove(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
    };
    const onPointerCancel = () => { pStart = null; };
    const onBoardClickCapture = (e) => { if (swiped) { swiped = false; e.stopPropagation(); } };

    const KEYMAP = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
    const onKey = (e) => {
        if (!state) return;
        const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (routeOpen) {
            if (key === "Escape" || key === "h" || key === "c" || key === "p") { toggleRoute(false); e.preventDefault(); }
            return;
        }
        // Prioritas: help > cheats > pause/Escape > aksi game.
        if (key === "h") { toggleHelp(); e.preventDefault(); return; }
        if (key === "c") { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (key === "p") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else setPaused();
            e.preventDefault(); return;
        }
        if (key === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            else if (routeEls.length) clearRouteMarkers();
            e.preventDefault(); return;
        }
        if (key === "r" || key === "n") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (!paused) applyAction({ type: key === "r" ? "restart" : "reshuffle" });
            e.preventDefault(); return;
        }
        const dir = KEYMAP[key];
        if (dir && !helpOpen && !cheatsOpen && !paused) { e.preventDefault(); tryMove(dir); }
    };

    root.addEventListener("click", handleClick);
    grid.addEventListener("pointerdown", onPointerDown);
    grid.addEventListener("pointerup", onPointerUp);
    grid.addEventListener("pointercancel", onPointerCancel);
    grid.addEventListener("click", onBoardClickCapture, true);
    document.addEventListener("keydown", onKey);

    /* ---------- init: campaign progress, level 101+ endless ---------- */
    state = makeState(Math.max(1, progress.unlocked || 1));
    publish();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"block-paint"));
            clearTimers();
            root.removeEventListener("click", handleClick);
            grid.removeEventListener("pointerdown", onPointerDown);
            grid.removeEventListener("pointerup", onPointerUp);
            grid.removeEventListener("pointercancel", onPointerCancel);
            grid.removeEventListener("click", onBoardClickCapture, true);
            document.removeEventListener("keydown", onKey);
        },
    };
}
