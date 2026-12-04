/*
  Water Sort — port dari modul MGP lama ke template game baru.
  - META.id harus sama dengan nama file tanpa .js  → water-sort.js
  - Setelah menaruh file ini, jalankan: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- water-sort (.ws-) ---- */
.ws-game{width:100%;max-width:900px;margin:0 auto;padding:0 12px calc(12px + env(safe-area-inset-bottom));color:var(--ink)}
.ws-game.game-fill{display:flex;flex-direction:column}
.ws-game [hidden]{display:none!important}
.ws-game button{font-family:inherit}
.ws-board{position:relative;flex:1 1 auto;min-height:0;border-radius:14px;overflow:hidden;background:var(--surface-soft);padding:10px;display:flex;flex-direction:column}
.ws-boards{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;align-items:flex-start;flex:1 1 auto;min-height:0;align-content:center}
.ws-board-card{display:flex;flex-direction:column;align-items:center;gap:6px;max-width:100%}
.ws-board-head{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--mut)}
.ws-board-head b{color:var(--ink);font-size:13px}
.ws-mini{font-size:11px;color:var(--mut)}
.ws-seat-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.ws-turn-badge{font-size:10px;padding:2px 8px;border-radius:999px;background:rgba(14,165,233,.12);color:var(--acc,#0ea5e9);font-weight:700}
.ws-svg{display:block;width:min(100%,560px);height:auto;max-height:min(56vh,420px)}
.ws-bottle{fill:rgba(255,255,255,.06);stroke:rgba(148,163,184,.55);stroke-width:2;cursor:pointer}
.ws-bottle.sel{stroke:var(--acc,#0ea5e9);stroke-width:2.5}
.ws-bottle.done{stroke:var(--green,#22c55e);stroke-width:2.2}
.ws-bottle.bad{stroke:var(--red,#ef4444);stroke-width:2.5}
.ws-bottle.hint-s{stroke:var(--amber,#f59e0b);stroke-width:3;stroke-dasharray:6 4}
.ws-bottle.hint-d{stroke:var(--amber,#f59e0b);stroke-width:3;stroke-dasharray:6 4;animation:wsPulse 1s infinite}
.ws-mouth{stroke:var(--mut);stroke-width:1.5;opacity:.45}
.ws-cursor{fill:none;stroke:var(--mut);stroke-width:1.5;stroke-dasharray:4 4;opacity:.85}
.ws-layer{pointer-events:none;opacity:.92}
.ws-layer.ws-new{animation:wsDrop .25s ease}
.ws-idx{fill:var(--mut);font-size:10px;text-anchor:middle;pointer-events:none}
.ws-idx.ok{fill:var(--green);font-weight:700}
.ws-hit{cursor:pointer}
.ws-waiting{margin:auto;color:var(--mut);font-size:14px;text-align:center;padding:24px}
.ws-dot{width:8px;height:8px;border-radius:50%;background:var(--muted);display:inline-block;flex:none}
.ws-toast{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);background:var(--ink);color:var(--bg);font-size:12px;padding:6px 14px;border-radius:999px;z-index:6;pointer-events:none;max-width:92%;text-align:center;box-shadow:0 6px 18px rgb(15 23 42 / .2)}
.ws-game .gui-pad.custom-pad{display:none;margin-top:10px;justify-content:center;user-select:none}
.gui.touch .ws-game .gui-pad.custom-pad,.ws-game.ws-pad-on .gui-pad.custom-pad{display:flex}
.ws-pad{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap}
.ws-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:8px 14px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer;touch-action:manipulation}
.ws-btn:disabled{opacity:.45;cursor:default}
.ws-btn.primary{background:var(--acc,#0ea5e9);border-color:var(--acc,#0ea5e9);color:#fff}
.ws-pad-btn{min-width:56px}
.ws-game .gui-card p,.ws-game .gui-card ul{font-size:12.5px;line-height:1.55;color:var(--mut)}
.ws-game .gui-card b{color:var(--ink)}
@keyframes wsDrop{from{transform:translateY(-8px);opacity:.4}to{transform:translateY(0);opacity:.92}}
@keyframes wsPulse{0%,100%{opacity:1}50%{opacity:.55}}
@media (prefers-reduced-motion:reduce){.ws-game *{animation:none!important;transition:none!important}}
.ws-game.game-fill>.ws-board{flex:1 1 auto;min-height:0;aspect-ratio:auto}
@media (max-width:640px){
  .ws-game.game-fill>.ws-board:not(:has(.gui-ov:not([hidden]))){flex:1 1 auto;min-height:0;aspect-ratio:auto}
  .ws-game.game-fill>.ws-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
  .ws-game .gui-body,.ws-game .gui-help,.ws-game .gui-cheats{scrollbar-width:none}
  .ws-game .gui-body::-webkit-scrollbar,.ws-game .gui-help::-webkit-scrollbar,.ws-game .gui-cheats::-webkit-scrollbar{display:none}
  .ws-game .gui-foot{position:static;margin:0;padding:10px 0 0;border-top:1px solid var(--line)}
  .ws-svg{max-height:min(52vh,360px)}
}










/* ===== PUZZLE CATEGORY â€” gameplay CSS (shared Game UI kit migration) ===== */
`;


export const META = {
    id: "water-sort",
    name: "Water Sort",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Tuang cairan antar botol sampai tiap botol satu warna. 100 level campaign buatan tangan, lalu level 101+ endless acak yang dijamin bisa selesai.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6h20M16 6v30a8 8 0 0 0 16 0V6"/><path d="M16 22h16v14a8 8 0 0 1-16 0z" fill="currentColor" opacity=".35"/><path d="M34 14l8-4v8z" fill="currentColor" stroke="none"/></svg>',
    bg: ["#a5f3fc", "#06b6d4"],
    bestKey: "waterSortCampaign_v1",
};

/* ================= aturan murni (tanpa DOM) ================= */

const CAP = 4;
const EMPTIES = 2;
const MAX_COLORS = 7;
const HUES = ["#ef4444", "#3b82f6", "#facc15", "#a855f7", "#fb923c", "#22c55e", "#ec4899"];

const top = (b) => b[b.length - 1];

function topRun(b) {
    if (!b.length) return 0;
    let n = 1;
    for (let i = b.length - 2; i >= 0 && b[i] === top(b); i--) n++;
    return n;
}

function pourAmount(bottles, s, d) {
    if (s === d) return 0;
    const src = bottles[s], dst = bottles[d];
    if (!src || !dst || !src.length || dst.length >= CAP) return 0;
    if (dst.length && top(dst) !== top(src)) return 0;
    return Math.min(topRun(src), CAP - dst.length);
}

function applyPour(bottles, s, d, n) {
    const next = bottles.map((b) => b.slice());
    for (let i = 0; i < n; i++) next[d].push(next[s].pop());
    return next;
}

function bottleDone(b) {
    return b.length === 0 || (b.length === CAP && b.every((v) => v === b[0]));
}
function isSolved(bottles) { return bottles.every(bottleDone); }

function hasLegalMove(bottles) {
    for (let s = 0; s < bottles.length; s++)
        for (let d = 0; d < bottles.length; d++)
            if (pourAmount(bottles, s, d) > 0) return true;
    return false;
}

function legalMoves(bottles) {
    const out = [];
    for (let s = 0; s < bottles.length; s++)
        for (let d = 0; d < bottles.length; d++) {
            const n = pourAmount(bottles, s, d);
            if (n) out.push([s, d, n]);
        }
    return out;
}

const cloneBoards = (bs) => bs.map((b) => b.slice());
/* kunci kanonik: urutan botol tidak penting → dedupe jauh lebih besar */
const stateKey = (bs) => bs.map((b) => b.join("")).sort().join("|");

/* DFS solver + move ordering + pruning. Mengembalikan [[s,d,n],...] atau null. */
function solve(bottles, budget = 80000) {
    const start = cloneBoards(bottles);
    if (isSolved(start)) return [];
    const seen = new Set([stateKey(start)]);
    const path = [];
    let nodes = 0;

    function dfs(st, depth) {
        nodes++;
        if (depth > 120 || nodes > budget) return false;
        const cands = [];
        for (let s = 0; s < st.length; s++) {
            const src = st[s];
            if (!src.length) continue;
            const uniform = src.every((v) => v === src[0]);
            if (uniform && src.length === CAP) continue; // botol sudah jadi: jangan dibongkar
            for (let d = 0; d < st.length; d++) {
                const n = pourAmount(st, s, d);
                if (!n) continue;
                if (uniform && !st[d].length) continue; // pindah botol seragam ke kosong = no-op
                let score = 0;
                if (st[d].length) score += 2; // gabung ke warna sama dulu
                if (st[d].length + n === CAP && (!st[d].length || st[d].every((v) => v === st[d][0]))) score += 3;
                if (n === src.length) score += 1; // mengosongkan sumber itu bagus
                cands.push([score, s, d, n]);
            }
        }
        cands.sort((a, b) => b[0] - a[0]);
        for (const [, s, d, n] of cands) {
            const nx = applyPour(st, s, d, n);
            const k = stateKey(nx);
            if (seen.has(k)) continue;
            seen.add(k);
            path.push([s, d, n]);
            if (isSolved(nx)) return true;
            if (dfs(nx, depth + 1)) return true;
            path.pop();
        }
        return false;
    }
    return dfs(start, 0) ? path.slice() : null;
}

/* RNG ber-seed → deal bisa direproduksi (retry & sinkron multiplayer). */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* 100 level campaign handcrafted (statis). Level 101+ memakai generator endless. */
const LEVELS = [
  { id:1, colors:3, par:3, bottles:[[0,0,0,1],[1,1,1,0],[2,2,2,2],[],[]] },
  { id:2, colors:3, par:3, bottles:[[0,0,1,1],[1,1,0,0],[2,2,2,2],[],[]] },
  { id:3, colors:3, par:9, bottles:[[0,1,0,1],[1,0,1,0],[2,2,2,2],[],[]] },
  { id:4, colors:4, par:6, bottles:[[0,0,1,1],[1,1,0,0],[2,2,3,3],[3,3,2,2],[],[]] },
  { id:5, colors:4, par:18, bottles:[[0,1,0,1],[1,0,1,0],[2,3,2,3],[3,2,3,2],[],[]] },
  { id:6, colors:3, par:12, bottles:[[0,1,2,0],[1,2,0,1],[2,0,1,2],[],[]] },
  { id:7, colors:3, par:8, bottles:[[0,0,1,2],[2,1,1,0],[0,2,2,1],[],[]] },
  { id:8, colors:3, par:8, bottles:[[0,1,2,2],[2,0,1,1],[1,2,0,0],[],[]] },
  { id:9, colors:4, par:19, bottles:[[0,1,2,3],[3,2,1,0],[0,1,2,3],[3,2,1,0],[],[]] },
  { id:10, colors:4, par:15, bottles:[[0,1,2,3],[1,2,3,0],[2,3,0,1],[3,0,1,2],[],[]] },
  { id:11, colors:4, par:11, bottles:[[3,0,2,2],[3,3,3,2],[0,1,0,0],[2,1,1,1],[],[]] },
  { id:12, colors:4, par:15, bottles:[[1,3,2,1],[2,0,0,3],[2,2,3,1],[1,0,3,0],[],[]] },
  { id:13, colors:4, par:14, bottles:[[0,3,3,0],[3,1,1,2],[2,1,2,2],[0,1,0,3],[],[]] },
  { id:14, colors:4, par:10, bottles:[[3,3,1,0],[1,0,0,3],[2,2,2,3],[0,1,1,2],[],[]] },
  { id:15, colors:4, par:10, bottles:[[0,2,0,0],[2,2,2,0],[3,3,1,3],[1,1,3,1],[],[]] },
  { id:16, colors:4, par:14, bottles:[[0,1,1,2],[0,0,1,2],[2,3,3,1],[0,3,3,2],[],[]] },
  { id:17, colors:4, par:13, bottles:[[1,2,0,3],[1,3,1,0],[0,1,2,3],[2,2,3,0],[],[]] },
  { id:18, colors:4, par:11, bottles:[[0,2,0,3],[1,3,1,3],[0,1,0,3],[2,2,2,1],[],[]] },
  { id:19, colors:4, par:16, bottles:[[1,2,0,2],[0,1,2,1],[3,0,3,1],[3,2,3,0],[],[]] },
  { id:20, colors:4, par:11, bottles:[[3,2,1,2],[2,1,1,3],[0,0,3,2],[1,0,0,3],[],[]] },
  { id:21, colors:5, par:17, bottles:[[1,2,0,2],[3,1,1,3],[4,4,0,0],[2,0,3,4],[4,3,1,2],[],[]] },
  { id:22, colors:5, par:16, bottles:[[0,3,1,4],[4,3,3,1],[2,1,2,3],[2,1,2,0],[0,0,4,4],[],[]] },
  { id:23, colors:5, par:19, bottles:[[4,2,1,0],[4,0,0,3],[3,2,4,0],[3,1,2,1],[2,1,3,4],[],[]] },
  { id:24, colors:5, par:22, bottles:[[4,1,0,3],[3,0,1,2],[2,4,1,0],[4,0,3,4],[2,3,1,2],[],[]] },
  { id:25, colors:5, par:17, bottles:[[4,0,4,2],[0,3,3,1],[4,2,1,3],[1,0,0,4],[2,1,2,3],[],[]] },
  { id:26, colors:5, par:19, bottles:[[1,4,3,2],[4,0,4,3],[2,0,2,1],[3,2,0,1],[4,1,0,3],[],[]] },
  { id:27, colors:5, par:16, bottles:[[1,1,1,4],[2,0,1,3],[3,4,0,0],[4,3,2,3],[2,2,4,0],[],[]] },
  { id:28, colors:5, par:24, bottles:[[3,4,2,1],[2,0,1,4],[3,2,1,4],[0,1,2,0],[3,0,3,4],[],[]] },
  { id:29, colors:5, par:21, bottles:[[0,3,2,1],[4,0,3,1],[1,1,3,2],[2,0,4,4],[3,2,4,0],[],[]] },
  { id:30, colors:5, par:19, bottles:[[1,3,2,0],[3,0,3,2],[2,4,1,1],[1,0,2,4],[4,3,0,4],[],[]] },
  { id:31, colors:5, par:22, bottles:[[4,2,1,4],[0,2,3,0],[4,1,3,2],[1,3,0,0],[4,1,3,2],[],[]] },
  { id:32, colors:5, par:19, bottles:[[0,3,1,0],[2,4,4,2],[1,4,2,3],[3,1,1,0],[3,2,4,0],[],[]] },
  { id:33, colors:5, par:19, bottles:[[3,4,4,1],[0,2,3,2],[1,3,0,0],[4,2,1,2],[3,1,4,0],[],[]] },
  { id:34, colors:5, par:19, bottles:[[0,1,2,4],[3,1,0,0],[4,2,1,4],[4,0,3,2],[3,2,3,1],[],[]] },
  { id:35, colors:5, par:17, bottles:[[2,1,3,2],[2,0,3,0],[4,4,0,0],[1,2,3,4],[1,1,3,4],[],[]] },
  { id:36, colors:6, par:19, bottles:[[1,4,5,2],[3,5,1,1],[5,5,2,1],[4,3,0,0],[3,0,3,0],[4,2,4,2],[],[]] },
  { id:37, colors:6, par:23, bottles:[[0,1,2,5],[1,2,5,0],[5,4,2,0],[3,3,1,4],[3,3,0,4],[5,1,4,2],[],[]] },
  { id:38, colors:6, par:23, bottles:[[3,4,2,5],[0,5,4,2],[3,1,2,4],[0,5,4,3],[1,0,2,3],[5,1,0,1],[],[]] },
  { id:39, colors:6, par:27, bottles:[[3,0,4,0],[1,5,2,4],[1,3,5,4],[0,4,3,1],[1,3,2,2],[5,0,5,2],[],[]] },
  { id:40, colors:6, par:24, bottles:[[3,4,0,5],[2,3,0,5],[2,2,0,3],[1,4,5,1],[1,4,3,0],[2,4,1,5],[],[]] },
  { id:41, colors:6, par:24, bottles:[[2,0,2,0],[4,2,0,3],[2,4,1,3],[5,5,1,4],[5,5,3,1],[4,3,0,1],[],[]] },
  { id:42, colors:6, par:27, bottles:[[4,3,2,2],[3,0,5,4],[2,2,1,0],[3,5,4,3],[5,0,4,1],[1,0,1,5],[],[]] },
  { id:43, colors:6, par:22, bottles:[[2,2,1,0],[5,4,3,3],[0,5,0,1],[5,4,4,1],[4,3,2,1],[2,5,0,3],[],[]] },
  { id:44, colors:6, par:18, bottles:[[3,2,2,2],[0,1,1,4],[1,0,0,2],[4,5,4,0],[1,5,3,4],[5,3,5,3],[],[]] },
  { id:45, colors:6, par:26, bottles:[[0,1,3,4],[4,4,2,1],[0,2,3,5],[0,1,3,2],[5,3,5,5],[2,0,1,4],[],[]] },
  { id:46, colors:6, par:23, bottles:[[1,0,4,4],[2,5,1,1],[3,2,1,0],[4,2,3,5],[3,0,3,2],[4,0,5,5],[],[]] },
  { id:47, colors:6, par:23, bottles:[[1,1,0,3],[1,4,5,3],[0,4,4,5],[3,2,2,0],[5,1,5,2],[3,4,2,0],[],[]] },
  { id:48, colors:6, par:23, bottles:[[4,5,1,2],[3,2,5,3],[5,4,4,2],[1,3,1,0],[5,1,0,0],[4,2,0,3],[],[]] },
  { id:49, colors:6, par:23, bottles:[[4,2,1,5],[4,3,3,0],[4,2,1,3],[0,3,5,5],[2,5,2,0],[1,1,0,4],[],[]] },
  { id:50, colors:6, par:22, bottles:[[4,0,3,2],[4,1,1,1],[3,5,3,4],[2,0,0,5],[1,5,2,4],[2,0,3,5],[],[]] },
  { id:51, colors:6, par:20, bottles:[[1,3,0,4],[3,5,3,1],[0,2,5,1],[5,0,2,4],[4,5,4,1],[2,3,0,2],[],[]] },
  { id:52, colors:6, par:27, bottles:[[2,1,0,2],[4,1,5,3],[4,5,0,3],[2,3,0,2],[3,0,5,5],[1,4,1,4],[],[]] },
  { id:53, colors:6, par:19, bottles:[[1,1,2,4],[3,3,0,4],[4,0,5,5],[5,2,2,3],[2,3,0,5],[4,1,0,1],[],[]] },
  { id:54, colors:6, par:22, bottles:[[3,1,2,5],[5,5,1,2],[4,1,0,5],[1,3,2,0],[3,4,0,0],[4,4,3,2],[],[]] },
  { id:55, colors:6, par:22, bottles:[[1,2,0,4],[5,3,2,4],[3,1,5,5],[4,2,3,1],[0,0,0,4],[1,2,3,5],[],[]] },
  { id:56, colors:7, par:26, bottles:[[5,4,3,0],[3,0,5,1],[1,1,0,2],[2,3,4,3],[2,4,0,6],[4,6,6,2],[5,5,1,6],[],[]] },
  { id:57, colors:7, par:23, bottles:[[4,1,0,0],[4,3,2,1],[1,3,5,3],[4,5,0,1],[2,2,5,5],[3,4,0,6],[6,6,6,2],[],[]] },
  { id:58, colors:7, par:26, bottles:[[1,3,0,2],[1,3,0,2],[0,5,1,5],[6,4,3,3],[2,5,4,6],[6,0,5,6],[2,4,4,1],[],[]] },
  { id:59, colors:7, par:28, bottles:[[6,2,6,1],[4,3,2,1],[3,0,5,4],[3,4,6,0],[5,2,1,0],[4,1,0,3],[2,5,5,6],[],[]] },
  { id:60, colors:7, par:26, bottles:[[4,2,1,3],[1,6,1,2],[6,4,0,1],[4,6,3,3],[4,0,6,5],[5,2,2,5],[0,3,5,0],[],[]] },
  { id:61, colors:7, par:33, bottles:[[2,5,3,0],[2,1,3,6],[4,2,1,4],[5,2,0,4],[4,6,0,3],[6,3,1,1],[5,5,6,0],[],[]] },
  { id:62, colors:7, par:22, bottles:[[4,3,6,2],[1,4,6,3],[3,4,0,1],[5,0,5,2],[5,6,4,5],[2,3,2,1],[0,0,1,6],[],[]] },
  { id:63, colors:7, par:24, bottles:[[2,5,3,3],[1,1,1,0],[0,4,5,6],[1,2,6,4],[4,6,3,6],[2,0,3,5],[0,5,2,4],[],[]] },
  { id:64, colors:7, par:24, bottles:[[2,6,4,0],[6,6,3,5],[1,4,4,2],[5,1,5,5],[0,4,2,1],[3,3,6,0],[0,2,3,1],[],[]] },
  { id:65, colors:7, par:26, bottles:[[2,3,5,5],[6,6,0,2],[4,2,3,5],[4,0,5,4],[6,1,1,0],[3,4,1,6],[2,3,1,0],[],[]] },
  { id:66, colors:7, par:35, bottles:[[5,1,4,5],[3,1,4,2],[6,4,3,5],[6,1,6,2],[6,4,0,0],[5,0,0,1],[2,3,2,3],[],[]] },
  { id:67, colors:7, par:24, bottles:[[3,6,4,4],[3,2,4,5],[1,0,3,5],[0,5,2,0],[2,1,1,1],[6,4,2,0],[5,6,3,6],[],[]] },
  { id:68, colors:7, par:30, bottles:[[0,4,1,6],[0,3,4,2],[0,3,4,1],[6,2,5,5],[3,4,1,5],[5,6,2,6],[1,0,2,3],[],[]] },
  { id:69, colors:7, par:27, bottles:[[2,6,3,2],[3,5,3,2],[0,4,4,1],[6,4,0,6],[5,1,5,0],[2,5,1,0],[3,1,6,4],[],[]] },
  { id:70, colors:7, par:28, bottles:[[2,1,5,1],[0,4,6,5],[5,6,3,3],[0,0,5,4],[2,6,2,1],[4,3,2,6],[4,1,3,0],[],[]] },
  { id:71, colors:7, par:28, bottles:[[5,1,6,4],[2,0,5,5],[1,3,1,6],[2,3,2,0],[0,6,5,6],[4,3,0,3],[4,2,1,4],[],[]] },
  { id:72, colors:7, par:30, bottles:[[0,6,1,2],[1,2,6,5],[5,4,2,6],[0,1,0,4],[0,2,3,3],[3,6,4,3],[1,4,5,5],[],[]] },
  { id:73, colors:7, par:28, bottles:[[6,5,2,4],[3,5,5,0],[4,2,2,0],[3,6,5,6],[2,1,1,1],[0,3,4,4],[6,1,3,0],[],[]] },
  { id:74, colors:7, par:25, bottles:[[4,5,3,4],[5,1,1,3],[4,0,0,6],[6,2,2,1],[1,3,0,5],[2,5,4,6],[2,6,0,3],[],[]] },
  { id:75, colors:7, par:22, bottles:[[5,0,1,3],[4,4,2,5],[5,0,3,3],[4,6,1,6],[0,1,0,3],[2,5,6,2],[1,4,2,6],[],[]] },
  { id:76, colors:7, par:27, bottles:[[3,6,3,5],[1,0,2,4],[6,6,5,5],[5,4,0,1],[0,3,4,3],[1,2,2,0],[1,6,2,4],[],[]] },
  { id:77, colors:7, par:25, bottles:[[4,2,1,2],[6,3,1,0],[3,1,6,0],[2,6,5,2],[5,4,5,0],[4,3,6,0],[5,1,4,3],[],[]] },
  { id:78, colors:7, par:31, bottles:[[4,3,1,1],[1,5,3,5],[0,2,6,3],[4,0,3,4],[2,0,6,6],[4,5,2,2],[6,0,5,1],[],[]] },
  { id:79, colors:7, par:28, bottles:[[4,6,5,1],[4,6,6,3],[1,0,5,3],[2,3,2,5],[3,2,1,0],[2,4,0,0],[1,6,4,5],[],[]] },
  { id:80, colors:7, par:28, bottles:[[2,1,5,3],[5,5,2,1],[6,0,6,3],[0,4,1,2],[0,4,4,1],[5,3,3,2],[4,0,6,6],[],[]] },
  { id:81, colors:7, par:31, bottles:[[0,1,6,4],[6,0,1,5],[3,4,2,5],[6,0,5,6],[3,1,2,4],[3,2,5,2],[4,0,3,1],[],[]] },
  { id:82, colors:7, par:27, bottles:[[0,1,0,3],[3,4,1,0],[6,5,1,1],[2,6,5,6],[4,0,4,6],[3,5,2,2],[4,3,2,5],[],[]] },
  { id:83, colors:7, par:32, bottles:[[3,6,2,1],[6,2,1,4],[6,4,2,3],[5,0,0,3],[4,5,5,1],[6,1,0,5],[2,4,0,3],[],[]] },
  { id:84, colors:7, par:22, bottles:[[6,5,1,1],[1,0,2,0],[2,4,6,0],[3,1,2,2],[6,6,5,4],[5,5,3,3],[4,3,0,4],[],[]] },
  { id:85, colors:7, par:24, bottles:[[6,3,3,0],[0,4,1,4],[6,1,6,2],[5,4,2,5],[1,2,1,3],[6,3,0,5],[2,5,4,0],[],[]] },
  { id:86, colors:7, par:23, bottles:[[2,2,1,3],[5,5,4,6],[1,2,3,4],[0,1,1,3],[0,5,6,5],[2,6,3,0],[4,4,6,0],[],[]] },
  { id:87, colors:7, par:27, bottles:[[5,1,0,2],[5,4,6,6],[2,4,4,0],[1,5,2,3],[6,3,0,4],[6,0,5,2],[1,1,3,3],[],[]] },
  { id:88, colors:7, par:29, bottles:[[5,4,6,0],[0,4,5,4],[2,4,1,2],[0,6,3,5],[2,3,1,3],[6,1,3,2],[0,5,1,6],[],[]] },
  { id:89, colors:7, par:29, bottles:[[4,6,2,0],[0,5,4,2],[4,6,5,1],[0,4,6,5],[2,1,3,0],[3,5,6,3],[1,1,2,3],[],[]] },
  { id:90, colors:7, par:23, bottles:[[1,0,5,3],[2,2,2,6],[5,1,0,0],[1,0,3,5],[4,3,1,4],[4,6,2,5],[6,6,4,3],[],[]] },
  { id:91, colors:7, par:23, bottles:[[4,4,1,1],[1,3,2,1],[0,2,4,6],[0,6,6,6],[0,5,3,2],[5,3,5,2],[5,4,3,0],[],[]] },
  { id:92, colors:7, par:24, bottles:[[5,6,4,5],[0,0,5,6],[0,1,4,3],[2,5,1,3],[1,2,6,2],[3,3,0,4],[1,4,2,6],[],[]] },
  { id:93, colors:7, par:23, bottles:[[3,3,0,6],[2,4,0,2],[4,2,3,6],[3,6,0,4],[1,1,0,5],[1,4,2,6],[5,1,5,5],[],[]] },
  { id:94, colors:7, par:28, bottles:[[6,1,4,3],[3,1,4,4],[2,5,6,1],[5,5,3,2],[1,5,0,4],[3,2,2,0],[0,6,0,6],[],[]] },
  { id:95, colors:7, par:29, bottles:[[3,5,4,0],[3,1,6,3],[2,4,6,4],[2,5,2,5],[2,6,0,0],[1,4,3,1],[6,0,5,1],[],[]] },
  { id:96, colors:7, par:28, bottles:[[3,2,1,1],[2,5,0,6],[1,2,5,3],[6,4,0,5],[3,3,0,4],[6,1,5,0],[2,4,6,4],[],[]] },
  { id:97, colors:7, par:33, bottles:[[2,4,6,1],[0,3,1,3],[6,4,2,0],[4,5,6,3],[5,2,5,1],[1,0,2,5],[4,6,3,0],[],[]] },
  { id:98, colors:7, par:30, bottles:[[2,0,1,2],[2,4,2,3],[6,6,5,5],[0,1,6,4],[6,0,4,4],[3,0,1,3],[3,5,5,1],[],[]] },
  { id:99, colors:7, par:29, bottles:[[5,1,1,3],[4,4,3,6],[1,6,1,0],[5,2,4,0],[4,6,6,0],[0,3,2,3],[5,5,2,2],[],[]] },
  { id:100, colors:7, par:25, bottles:[[1,4,1,1],[0,5,0,0],[5,0,2,4],[1,2,3,6],[6,2,2,6],[6,3,3,3],[4,5,4,5],[],[]] },
];

function colorsForLevel(level) {
    return Math.min(3 + Math.floor((Math.max(1, level) - 1) / 2), MAX_COLORS);
}

/* Generator level acak YANG DIJAMIN bisa diselesaikan (verifikasi solver). */
function makeDeal(level, seed) {
    const rng = mulberry32(seed);
    const colors = colorsForLevel(level);
    for (let attempt = 0; attempt < 60; attempt++) {
        const pool = [];
        for (let c = 0; c < colors; c++) for (let k = 0; k < CAP; k++) pool.push(c);
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
        }
        const bottles = [];
        for (let b = 0; b < colors; b++) bottles.push(pool.slice(b * CAP, b * CAP + CAP));
        for (let b = 0; b < EMPTIES; b++) bottles.push([]);
        if (bottles.some((b) => b.length === CAP && b.every((v) => v === b[0]))) continue;
        const sol = solve(bottles);
        if (sol && sol.length >= colors + 2) return { bottles, colors, par: sol.length };
    }
    /* fallback: deal trivial yang pasti solvable */
    let bottles = [];
    for (let c = 0; c < colors; c++) bottles.push([c, c, c, c]);
    bottles.push([], []);
    bottles = applyPour(applyPour(bottles, 0, colors, 1), 1, colors + 1, 1);
    return { bottles, colors, par: 2 };
}

export const _test = {
    CAP, EMPTIES, topRun, pourAmount, applyPour, bottleDone,
    isSolved, hasLegalMove, legalMoves, solve, makeDeal, colorsForLevel,
    LEVELS,
};

/* ============================ GAME ============================ */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"water-sort"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;
    let destroyed = false;

    /* ---------- UI lokal ---------- */
    let selected = -1, cursor = 0, showCursor = false, hint = null, bad = null;
    let showHelp = true, showCheat = false, paused = false; // modal bantuan tampil duluan saat masuk
    let autoTimer = null, toastTimer = null, hintTimer = null, badTimer = null;
    const pending = new Set(); // timer yang ikut dibekukan saat pause
    let pauseAt = 0, clockShift = 0, pauseIcon = "pause";
    const now = () => Date.now() - clockShift;
    let toastMsg = "", lastFxT = 0;
    const solveCache = new Map();

    /* ---------- penyimpanan aman ---------- */
    const readBest = () => { try { return Math.max(0, parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0); } catch { return 0; } };
    const writeBest = (v) => { try { localStorage.setItem(META.bestKey, String(v)); } catch { } };
    let best = readBest();

    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    /* ---------- shell (dibangun sekali, region dinamis di-update) ---------- */
    root.classList.add("ws-root");

    createGameShell(root, {
      prefix: "ws-game",
      boardClass: "ws-board",
      category: META.category,
      keys: undefined,
      hud: { keys: { score: "done" }, hiddenChips: ["best", "time"] },
      info: [
        { raw: '<span class="gui-chip"><i class="ws-dot" data-dot></i><b data-hud="status">Siap</b></span>' },
        { raw: '<span class="gui-chip" data-hud="par">PAR <b data-hud="parv">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="best" hidden>REKOR <b data-hud="bestv">Lv 0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="cheat" hidden>CHEATS</span>' },
      ],
      controls: [
        { label: "Undo", icon: "rotateCcw", attrs: ' data-act="undo" data-btn="undo"' },
        { label: "New", icon: "sparkles", attrs: ' data-act="new" data-btn="new"' },
        { label: "Pad", icon: "gamepad2", attrs: ' data-act="pad"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("div", { class: "ws-boards", "data-boards": "" }, board);
          mk("div", { class: "ws-toast", "data-toast": "", hidden: "" }, board);
          return {};
        },
      },
      overlays: {
        help: {
          title: "Cara Bermain",
          closeLabel: "Tutup", closeAction: "help-close",
          sections: [
            { title: "Tujuan & aturan", paragraphs: [
              `Pisahkan semua warna: setiap botol berisi satu warna penuh (${CAP} unit) atau kosong.`,
            ], items: [
              "Ketuk/klik botol untuk <b>mengambil</b> cairan teratas, lalu ketuk botol <b>tujuan</b>.",
              `Tuang hanya boleh ke <b>warna yang sama</b> atau ke <b>botol kosong</b>. Kapasitas botol ${CAP} unit.`,
              "Salah langkah? Pakai <b>Undo</b>. Semua level dijamin punya solusi.",
            ] },
            { title: "Desktop", items: [
              'Klik botol · <span class="gui-kbd">←/→</span> pilih · <span class="gui-kbd">Enter/Spasi</span> ambil–tuang · <span class="gui-kbd">1–9</span> pilih langsung · <span class="gui-kbd">U</span> undo · <span class="gui-kbd">I</span> hint · <span class="gui-kbd">N</span> baru · <span class="gui-kbd">R</span> ulangi · <span class="gui-kbd">H</span> bantuan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">Esc</span> jeda/tutup.',
            ] },
            { title: "Mobile", paragraphs: [
              "Ketuk botol langsung, atau pakai tombol virtual <b>◀ ▶ Pilih/Tuang ↩</b> di bawah papan.",
            ] },
            { title: "Cheat", paragraphs: [
              "Tombol Cheats membuka panel cheat: hint, auto-solve, botol kosong ekstra, rapikan 1 warna, lewati level. Kemenangan dengan cheat tidak dicatat sebagai rekor.",
            ] },
          ],
          note: "Tekan H untuk membuka panduan ini lagi",
          primary: "Mengerti", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheat",
          closeLabel: "Tutup", closeAction: "cheat-close",
          paragraphs: ['<span data-cheat-note></span>'],
          cardActions: [
            { key: "cheat", value: "hint", label: "Hint langkah terbaik" },
            { key: "cheat", value: "step", label: "Maju 1 langkah benar" },
            { key: "cheat", value: "auto", label: "Auto-solve", attrs: " data-auto-label" },
            { key: "cheat", value: "empty", label: "Botol kosong +1", attrs: " data-empty-label" },
            { key: "cheat", value: "color", label: "Rapikan 1 warna" },
            { key: "cheat", value: "win", label: "Lewati level" },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        end: {
          title: '<span data-end-title></span>',
          body: '<p data-end-sub></p>',
          footHTML: '<div class="gui-foot" data-end-actions></div>',
        },
      },
      pad: {
        build(padEl, { mk }) {
          const pad = mk("div", { class: "ws-pad" }, padEl);
          mk("button", { class: "ws-btn ws-pad-btn", type: "button", "data-pad": "left", "aria-label": "Botol sebelumnya", text: "◀" }, pad);
          const act = mk("button", { class: "ws-btn ws-pad-btn primary", type: "button", "data-pad": "act" }, pad);
          mk("span", { "data-pad-act": "", text: "Pilih" }, act);
          mk("button", { class: "ws-btn ws-pad-btn", type: "button", "data-pad": "right", "aria-label": "Botol berikutnya", text: "▶" }, pad);
          mk("button", { class: "ws-btn ws-pad-btn", type: "button", "data-pad": "undo", "data-btn": "pad-undo", "aria-label": "Undo", text: "↩" }, pad);
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const btnAlias = { help: "help", cheats: "cheat", pause: "pause", restart: "retry", exit: "exit", "help-close": "close-help", "cheat-close": "close" };
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const action = b.dataset.uiAction;
      b.dataset.btn = btnAlias[action] || action;
      b.dataset.act = btnAlias[action] || action;
      if (action === "cheat-close") b.dataset.cheat = "close";
    });
    const pauseIconWrap = document.createElement("span");
    pauseIconWrap.dataset.pauseIcon = "";
    const pauseSvg = root.querySelector('[data-ui-action="pause"] svg');
    if (pauseSvg) { pauseSvg.before(pauseIconWrap); pauseIconWrap.append(pauseSvg); }
    const statusEl = $("[data-hud='status']"), dotEl = $("[data-dot]");
    const hud = {
        level: $("[data-hud='level']"), moves: $("[data-hud='moves']"), done: $("[data-hud='done']"),
        par: $("[data-hud='par']"), parv: $("[data-hud='parv']"),
        best: $("[data-hud='best']"), bestv: $("[data-hud='bestv']"),
        cheat: $("[data-hud='cheat']"),
    };
    const boardsEl = $("[data-boards]"), toastEl = $("[data-toast]");
    const ov = {
        help: $('[data-ov="help"]'), cheat: $('[data-ov="cheat"]'),
        pause: $('[data-ov="pause"]'), end: $('[data-ov="end"]'),
    };
    const cheatNote = $("[data-cheat-note]");
    const endTitle = $("[data-end-title]"), endSub = $("[data-end-sub]"), endActions = $("[data-end-actions]");
    const undoBtn = $('[data-btn="undo"]'), newBtn = $('[data-btn="new"]');
    const cheatBtn = $('[data-btn="cheat"]'), pauseBtn = $('[data-btn="pause"]');
    const padUndoBtn = $('[data-btn="pad-undo"]');
    const pauseIconEl = $("[data-pause-icon]"), pauseLabelEl = pauseBtn.querySelector(".gui-btn-label");
    const padActEl = $("[data-pad-act]"), padActBtn = $('[data-pad="act"]');
    const autoLabelEl = $("[data-auto-label]"), emptyLabelEl = $("[data-empty-label]");
    const setToggleLabel = (node, text) => {
        if (!node) return;
        const first = node.firstChild;
        if (first && first.nodeType === 3) first.nodeValue = text;
        else node.textContent = text;
    };

    /* ---------- timer yang ikut dibekukan saat pause ---------- */
    function armTimer(rec) {
        rec.startedAt = performance.now();
        rec.id = setTimeout(() => { pending.delete(rec); rec.id = null; rec.fn(); }, Math.max(0, rec.left));
    }
    function later(fn, ms) {
        const rec = { fn, ms, left: ms, startedAt: 0, id: null };
        pending.add(rec);
        if (!paused) armTimer(rec);
        return rec;
    }
    function cancelTimer(rec) {
        if (!rec) return;
        if (rec.id !== null) clearTimeout(rec.id);
        pending.delete(rec);
        rec.id = null;
    }
    function setPaused(on, doRender = true) {
        if (paused === on) return;
        if (on) {
            pauseAt = performance.now();
            for (const rec of pending) {
                if (rec.id === null) continue; // belum di-arm saat pause → sisa penuh
                clearTimeout(rec.id); rec.id = null;
                rec.left = Math.max(0, rec.left - (pauseAt - rec.startedAt));
            }
        } else {
            const shiftMs = performance.now() - pauseAt;
            clockShift += shiftMs; // penanda Date.now() ikut bergeser saat resume
            for (const rec of pending) { rec.startedAt += shiftMs; armTimer(rec); }
        }
        paused = on;
        if (doRender) render();
    }
    function togglePause() {
        if (!state || state.phase !== "playing") return;
        setPaused(!paused);
    }

    /* ---------- layout SVG ---------- */
    const BW = 40, BH = 150, GAP = 14, PAD = 10;
    const LH = (BH - 10) / CAP;
    const layerY = (j) => PAD + BH - 4 - (j + 1) * LH;

    /* ---------- state factory ---------- */
    function getLevelConfig(level) {
        const n = Math.max(1, level | 0);
        if (n <= LEVELS.length) {
            const preset = LEVELS[n - 1];
            return {
                bottles: preset.bottles.map((b) => b.slice()),
                colors: preset.colors,
                par: preset.par,
                seed: 0,
                predefined: true,
            };
        }
        const seed = (Math.random() * 0x7fffffff) | 0;
        const deal = makeDeal(n, seed);
        return {
            bottles: deal.bottles,
            colors: deal.colors,
            par: deal.par,
            seed,
            predefined: false,
        };
    }

    function freshSolo(level) {
        const n = Math.max(1, level | 0);
        const deal = getLevelConfig(n);
        return {
            id: "water-sort", v: 2, mode: "solo", phase: "playing",
            level: n, seed: deal.seed, colors: deal.colors, par: deal.par,
            predefined: deal.predefined,
            boards: [deal.bottles], moves: [0], history: [[]],
            turn: 0, first: 0, seatMap: [0],
            winner: null, cheated: false, extra: 0, note: null, fx: null,
        };
    }

    const mySeat = () => 0;

    function resetLocal() {
        selected = -1; cursor = 0; hint = null; bad = null; showCheat = false;
        stopAuto();
        cancelTimer(hintTimer); hintTimer = null;
        cancelTimer(badTimer); badTimer = null;
        if (paused) setPaused(false, false);
    }

    function cachedSolve(board) {
        const k = JSON.stringify(board);
        if (solveCache.has(k)) return solveCache.get(k);
        const res = solve(board);
        if (solveCache.size > 300) solveCache.clear();
        solveCache.set(k, res);
        return res;
    }

    function toast(msg) {
        toastMsg = msg;
        cancelTimer(toastTimer);
        toastTimer = later(() => { toastMsg = ""; toastTimer = null; render(); }, 2600);
    }

    /* ---------- rendering ---------- */
    function boardSVG(seat, st, fxActive) {
        const bs = st.boards[seat];
        const n = bs.length;
        const W = PAD * 2 + n * BW + (n - 1) * GAP;
        const H = PAD * 2 + BH + 18;
        let g = "";
        for (let i = 0; i < n; i++) {
            const x = PAD + i * (BW + GAP);
            const b = bs[i];
            const isSel = st.phase === "playing" && selected === i;
            const isDone = b.length === CAP && bottleDone(b);
            let cls = "ws-bottle";
            if (isDone) cls += " done";
            if (isSel) cls += " sel";
            if (bad && bad.seat === seat && bad.i === i) cls += " bad";
            if (hint && hint.s === i) cls += " hint-s";
            if (hint && hint.d === i) cls += " hint-d";
            g += `<rect class="${cls}" x="${x}" y="${PAD}" width="${BW}" height="${BH}" rx="10"/>`;
            g += `<line class="ws-mouth" x1="${x + 6}" y1="${PAD + 6}" x2="${x + BW - 6}" y2="${PAD + 6}"/>`;
            const run = b.length ? topRun(b) : 0;
            for (let j = 0; j < b.length; j++) {
                const lift = isSel && j >= b.length - run ? 7 : 0;
                const isNew = fxActive && fxActive.seat === seat && fxActive.d === i && j >= b.length - fxActive.n;
                g += `<rect class="ws-layer${isNew ? " ws-new" : ""}" x="${x + 3}" y="${layerY(j) - lift}" width="${BW - 6}" height="${LH + 1}" rx="5" fill="${HUES[b[j]]}"/>`;
            }
            if (showCursor && st.phase === "playing" && cursor === i)
                g += `<rect class="ws-cursor" x="${x - 3.5}" y="${PAD - 3.5}" width="${BW + 7}" height="${BH + 7}" rx="12"/>`;
            g += `<text class="ws-idx${isDone ? " ok" : ""}" x="${x + BW / 2}" y="${PAD + BH + 14}">${isDone ? "✓" : i < 9 ? i + 1 : "·"}</text>`;
            g += `<rect class="ws-hit" data-seat="${seat}" data-bottle="${i}" x="${x - 2}" y="${PAD - 4}" width="${BW + 4}" height="${BH + 22}" fill="transparent"/>`;
        }
        return `<svg class="ws-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Papan Water Sort">${g}</svg>`;
    }

    function boardCard(seat, st, fxActive) {
        const b = st.boards[seat];
        const doneN = b.filter((x) => x.length && bottleDone(x)).length;
        return `<div class="ws-board-card">
      <div class="ws-board-head">
        <b>Level ${st.level}</b>
        <span class="ws-mini">${st.moves[seat]} langkah · ${doneN}/${st.colors} botol</span>
      </div>
      ${boardSVG(seat, st, fxActive)}
    </div>`;
    }

    function endContent(st) {
        const btn = (act, label, primary) =>
            `<button class="gui-btn${primary ? " gui-primary" : " gui-btn-small"}" type="button" data-act="${act}">${label}</button>`;
        if (st.phase === "won") {
            endTitle.textContent = "Selesai! 🎉";
            endSub.textContent = `${st.moves[0]} langkah · par ${st.par}${st.cheated ? " · cheat aktif (rekor tidak dicatat)" : ""}`;
            endActions.innerHTML = btn("next", "▶ Level berikutnya", true) + btn("retry", "⟳ Ulangi") + btn("new", "🎲 Acak baru");
        } else if (st.phase === "stuck") {
            endTitle.textContent = "Buntu 😅";
            endSub.textContent = "Tidak ada tuangan legal tersisa. Undo beberapa langkah atau mulai ulang.";
            endActions.innerHTML = btn("undo", "↩ Undo", true) + btn("retry", "⟳ Ulangi") + btn("new", "🎲 Acak baru");
        }
    }

    function canUndo() {
        if (!state) return false;
        const phaseOk = state.phase === "playing" || state.phase === "stuck";
        return phaseOk && state.history[0].length > 0;
    }

    function render() {
        if (destroyed) return;
        const st = state;
        const myB = st ? st.boards[0] : null;

        /* sanitasi UI lokal terhadap state terbaru */
        if (myB && myB.length) cursor = Math.min(Math.max(0, cursor), myB.length - 1);
        if (selected >= 0 && (!st || st.phase !== "playing" || !myB || !myB[selected]?.length)) selected = -1;
        if (bad && (!st || st.phase !== "playing")) bad = null;
        if (hint && (!st || st.phase !== "playing")) hint = null;

        /* efek tuang (sekali per perubahan state) */
        let fxActive = null;
        if (st?.fx && st.fx.t !== lastFxT) { lastFxT = st.fx.t; fxActive = st.fx; }

        /* papan */
        if (!st) boardsEl.innerHTML = `<div class="ws-waiting">Memuat…</div>`;
        else boardsEl.innerHTML = boardCard(0, st, fxActive);

        syncUI();
    }

    function syncUI() {
        const st = state;
        const myB = st ? st.boards[0] : null;
        const doneN = myB ? myB.filter((x) => x.length && bottleDone(x)).length : 0;

        /* status */
        let status = "Siap", dot = "var(--mut)";
        if (paused && st && st.phase === "playing") { status = "Dijeda"; dot = "var(--amber)"; }
        else if (!st) { status = "Siap"; }
        else if (st.phase === "playing") { status = "Bermain"; dot = "var(--green)"; }
        else if (st.phase === "won") { status = "Selesai 🎉"; dot = "var(--acc)"; }
        else if (st.phase === "stuck") { status = "Buntu"; dot = "var(--red)"; }
        statusEl.textContent = status;
        dotEl.style.background = dot;

        /* HUD */
        hud.level.textContent = st ? st.level : 1;
        hud.moves.textContent = st ? st.moves[0] : 0;
        hud.done.textContent = myB ? `${doneN}/${st.colors}` : "—";
        hud.par.hidden = !st;
        hud.parv.textContent = st ? st.par : 0;
        hud.best.hidden = best <= 0;
        hud.bestv.textContent = `Lv ${best}`;
        hud.cheat.hidden = !(st && st.cheated);

        /* overlay: help → cheat → pause → end */
        ov.help.hidden = !showHelp;
        ov.cheat.hidden = !showCheat || showHelp;
        const cheatOk = Boolean(st && (st.phase === "playing" || st.phase === "stuck"));
        cheatNote.textContent = "Kemenangan dengan cheat tidak dicatat sebagai rekor.";
        ov.cheat.querySelectorAll("[data-cheat]").forEach((b) => {
            if (b.dataset.cheat !== "close") b.disabled = !cheatOk;
        });
        setToggleLabel(autoLabelEl, autoTimer ? "Hentikan auto" : "Auto-solve");
        setToggleLabel(emptyLabelEl, `Botol kosong +1 (${Math.max(0, 2 - (st?.extra ?? 0))}x)`);
        const endVisible = Boolean(st && (st.phase === "won" || st.phase === "stuck"));
        ov.pause.hidden = !paused || showHelp || showCheat;
        ov.end.hidden = !endVisible || paused || showCheat || showHelp;
        if (endVisible) endContent(st);

        /* tombol */
        const hasState = Boolean(st);
        undoBtn.disabled = !canUndo() || paused;
        padUndoBtn.disabled = !canUndo() || paused;
        newBtn.disabled = !hasState;
        cheatBtn.classList.toggle("on", Boolean(st && st.cheated));
        const icon = paused ? "play" : "pause";
        if (pauseIcon !== icon) {
            pauseIcon = icon;
            pauseIconEl.innerHTML = iconSVG(icon, { size: 14 });
        }
        if (pauseLabelEl) pauseLabelEl.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.title = paused ? "Lanjut (P)" : "Jeda (P)";
        padActEl.textContent = selected >= 0 ? "Tuang" : "Pilih";
        padActBtn.disabled = !(st && st.phase === "playing") || paused;

        /* toast */
        toastEl.hidden = !toastMsg;
        toastEl.textContent = toastMsg;
    }

    /* ---------- aksi kanonik (host / lokal) ---------- */
    function applyAction(action) {
        if (destroyed || !state || !action) return;

        switch (action.type) {
            case "start":
            case "new": {
                state = freshSolo(state.level || Math.max(1, best + 1));
                resetLocal();
                break;
            }
            case "menu": {
                state = freshSolo(Math.max(1, best + 1));
                resetLocal();
                break;
            }
            case "pour": {
                if (state.phase !== "playing") return;
                const b = state.boards[0];
                const s = action.s | 0, d = action.d | 0;
                if (!b || s < 0 || d < 0 || s >= b.length || d >= b.length) return;
                const n = pourAmount(b, s, d);
                if (!n) return;
                if (action.cheat) state.cheated = true;
                state.history[0].push({ s, d, n });
                state.boards[0] = applyPour(b, s, d, n);
                state.moves[0]++;
                state.fx = { seat: 0, d, n, t: now() };
                if (isSolved(state.boards[0])) {
                    state.phase = "won";
                    state.winner = 0;
                    if (!state.cheated && state.level > best) { best = state.level; writeBest(best); }
                } else if (!hasLegalMove(state.boards[0])) {
                    state.phase = "stuck";
                }
                break;
            }
            case "undo": {
                const phaseOk = state.phase === "playing" || state.phase === "stuck";
                if (!phaseOk) return;
                const h = state.history[0];
                if (!h.length) return;
                stopAuto();
                const mv = h.pop();
                state.boards[0] = applyPour(state.boards[0], mv.d, mv.s, mv.n);
                state.moves[0] = Math.max(0, state.moves[0] - 1);
                state.phase = "playing";
                state.winner = null;
                break;
            }
            case "retry": {
                let deal;
                if (state.level <= LEVELS.length) {
                    const preset = LEVELS[state.level - 1];
                    deal = {
                        bottles: preset.bottles.map((b) => b.slice()),
                        colors: preset.colors,
                        par: preset.par,
                    };
                } else {
                    deal = makeDeal(state.level, state.seed); // seed sama → deal identik
                }
                state = {
                    ...state, phase: "playing",
                    colors: deal.colors, par: deal.par,
                    predefined: state.level <= LEVELS.length,
                    boards: [deal.bottles],
                    moves: [0], history: [[]],
                    winner: null, cheated: false, extra: 0, fx: null,
                };
                resetLocal();
                break;
            }
            case "next": {
                if (state.phase !== "won") return;
                state = freshSolo(state.level + 1);
                resetLocal();
                break;
            }
            case "cheat": {
                const kind = action.kind;
                if (kind === "flag") {
                    if (state.phase === "playing") state.cheated = true;
                } else if (kind === "empty") {
                    if (state.phase !== "playing" || state.extra >= 2) return;
                    state.boards[0].push([]);
                    state.extra++;
                    state.cheated = true;
                } else if (kind === "color") {
                    if (state.phase !== "playing") return;
                    const bs = state.boards[0];
                    let pick = -1, target = -1, bestCount = 0;
                    for (let c = 0; c < state.colors; c++) {
                        if (bs.some((b) => b.length === CAP && b.every((v) => v === c))) continue;
                        let t = -1, cnt = 0;
                        for (let i = 0; i < bs.length; i++) {
                            const bb = bs[i];
                            if (bb.length && bb.length < CAP && bb.every((v) => v === c) && bb.length > cnt) { t = i; cnt = bb.length; }
                        }
                        if (t >= 0 && cnt > bestCount) { pick = c; target = t; bestCount = cnt; }
                    }
                    if (pick < 0) {
                        const emptyIdx = bs.findIndex((b) => !b.length);
                        if (emptyIdx >= 0) {
                            let spread = -1;
                            for (let c = 0; c < state.colors; c++) {
                                if (bs.some((b) => b.length === CAP && b.every((v) => v === c))) continue;
                                const n = bs.filter((b) => b.includes(c)).length;
                                if (n > spread) { spread = n; pick = c; }
                            }
                            target = emptyIdx;
                        }
                    }
                    if (pick < 0 || target < 0) { toast("Tidak ada target untuk cheat ini"); return; }
                    const nx = bs.map((b) => b.filter((v) => v !== pick));
                    nx[target] = Array(CAP).fill(pick);
                    if (!solve(nx)) { toast("Cheat itu membuat puzzle buntu — dibatalkan"); return; }
                    state.boards[0] = nx;
                    state.cheated = true;
                    if (isSolved(nx)) { state.phase = "won"; state.winner = 0; }
                    else if (!hasLegalMove(nx)) state.phase = "stuck";
                } else if (kind === "win") {
                    if (state.phase !== "playing" && state.phase !== "stuck") return;
                    state.cheated = true;
                    state.phase = "won";
                    state.winner = 0;
                } else return;
                break;
            }
            default:
                return;
        }
        render();
    }

    function submitAction(action) {
        if (destroyed || paused) return;
        applyAction(action);
    }

    /* ---------- cheat helpers ---------- */
    function stopAuto() { cancelTimer(autoTimer); autoTimer = null; }

    function autoStep() {
        autoTimer = null;
        if (paused || destroyed || !state || state.phase !== "playing") { render(); return; }
        const p = cachedSolve(state.boards[0]);
        if (!p || !p.length) { stopAuto(); render(); return; }
        selected = -1;
        submitAction({ type: "pour", s: p[0][0], d: p[0][1], cheat: true });
        if (!paused && !destroyed && state && state.phase === "playing")
            autoTimer = later(autoStep, 380);
    }

    function toggleAuto() {
        if (autoTimer) { stopAuto(); render(); return; }
        if (paused || !state || state.phase !== "playing") { toast("Auto-solve hanya saat bermain"); return; }
        submitAction({ type: "cheat", kind: "flag" });
        autoTimer = later(autoStep, 380);
        render();
    }

    function doHint() {
        if (paused || !state || state.phase !== "playing") { toast("Hint hanya saat bermain"); render(); return; }
        const p = cachedSolve(state.boards[0]);
        if (!p || !p.length) { toast("Tidak ada solusi dari posisi ini — coba Undo"); render(); return; }
        hint = { s: p[0][0], d: p[0][1] };
        submitAction({ type: "cheat", kind: "flag" });
        cancelTimer(hintTimer);
        hintTimer = later(() => { hint = null; hintTimer = null; render(); }, 2600);
        render();
    }

    /* ---------- interaksi ---------- */
    function overlayOpen() { return showHelp || showCheat || paused; }

    function handleTap(seat, i) {
        if (overlayOpen() || !state || state.phase !== "playing") return;
        stopAuto();
        hint = null;
        const b = state.boards[0];
        if (!b || !b[i]) return;
        if (selected < 0) {
            if (b[i].length) { selected = i; cursor = i; }
            render();
            return;
        }
        if (selected === i) { selected = -1; render(); return; }
        const n = pourAmount(b, selected, i);
        if (n > 0) {
            const s = selected;
            selected = -1;
            submitAction({ type: "pour", s, d: i });
        } else {
            bad = { seat, i };
            cancelTimer(badTimer);
            badTimer = later(() => { bad = null; badTimer = null; render(); }, 340);
            selected = b[i].length && b[i].length < CAP ? i : -1;
        }
        render();
    }

    function handlePad(kind) {
        if (overlayOpen() || !state || state.phase === "menu") return;
        const my = mySeat();
        const b = state.boards[my];
        if (!b || !b.length) return;
        if (kind === "left" || kind === "right") {
            cursor = (cursor + (kind === "left" ? b.length - 1 : 1)) % b.length;
            showCursor = true;
            render();
        } else if (kind === "act") {
            showCursor = true;
            handleTap(my, cursor);
        } else if (kind === "undo") {
            submitAction({ type: "undo" });
        }
    }

    function handleCheat(kind) {
        if (kind === "close") { showCheat = false; render(); return; }
        if (showHelp || paused) return;
        if (!state) { render(); return; }
        if (kind === "hint") doHint();
        else if (kind === "step") {
            if (state.phase !== "playing") return;
            const p = cachedSolve(state.boards[0]);
            if (p && p.length) { selected = -1; submitAction({ type: "pour", s: p[0][0], d: p[0][1], cheat: true }); }
            else toast("Tidak ada solusi dari posisi ini — coba Undo");
        }
        else if (kind === "auto") toggleAuto();
        else if (kind === "empty") submitAction({ type: "cheat", kind: "empty" });
        else if (kind === "color") submitAction({ type: "cheat", kind: "color" });
        else if (kind === "win") submitAction({ type: "cheat", kind: "win" });
    }

    function markHelp() {}
    function toggleHelp(on) {
        showHelp = typeof on === "boolean" ? on : !showHelp;
        if (showHelp) {
            showCheat = false; // help mematikan overlay lain
            if (paused) setPaused(false, false);
        }
        markHelp();
        render();
    }

    function handleAct(act, modeKind) {
        if (act === "help") { toggleHelp(); return; }
        if (act === "close-help") { toggleHelp(false); return; }
        if (act === "cheat") {
            if (!showHelp && !paused) { showCheat = !showCheat; render(); }
            return;
        }
        if (act === "pause") { togglePause(); return; }
        if (act === "resume") { if (paused) setPaused(false); return; }
        if (act === "pad") { root.classList.toggle("ws-pad-on"); render(); return; }
        if (["undo", "retry", "new", "next"].includes(act)) {
            if (paused) setPaused(false, false);
            stopAuto();
            submitAction({ type: act });
        }
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        const padBtn = t.closest("[data-pad]");
        if (padBtn) { handlePad(padBtn.dataset.pad); return; }
        const cheatBtnEl = t.closest("[data-cheat]");
        if (cheatBtnEl) { if (!cheatBtnEl.disabled) handleCheat(cheatBtnEl.dataset.cheat); return; }
        const actBtn = t.closest("[data-act]");
        if (actBtn) { if (!actBtn.disabled) handleAct(actBtn.dataset.act, actBtn.dataset.mode); return; }
        const bottle = t.closest("[data-bottle]");
        if (bottle) { handleTap(Number(bottle.dataset.seat), Number(bottle.dataset.bottle)); }
    }

    /* Prioritas keyboard: help → cheats → pause/Escape → aksi game. */
    function handleKey(e) {
        if (destroyed || !root.isConnected || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (tag === "BUTTON" && (e.key === "Enter" || e.key === " ")) return; // biarkan tombol native
        const code = e.code, k = e.key.toLowerCase();
        if (code === "KeyH" || k === "t" || e.key === "?") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") {
            if (!showHelp && !paused) { showCheat = !showCheat; render(); }
            e.preventDefault(); return;
        }
        if (code === "KeyP" || e.key === "Escape") {
            if (showHelp) toggleHelp(false);
            else if (showCheat) { showCheat = false; render(); }
            else togglePause();
            e.preventDefault(); return;
        }
        if (code === "KeyR") { handleAct("retry"); e.preventDefault(); return; }
        if (showHelp || showCheat || paused) return;
        if (!state) return;
        if (code === "KeyN") { submitAction({ type: "new" }); e.preventDefault(); return; }
        if (code === "KeyU") { submitAction({ type: "undo" }); e.preventDefault(); return; }
        if (code === "KeyI") { doHint(); e.preventDefault(); return; }
        if (state.phase !== "playing") return;
        const b = state.boards[0];
        if (!b || !b.length) return;
        if (e.key === "ArrowLeft" || code === "KeyA") { cursor = (cursor + b.length - 1) % b.length; showCursor = true; render(); e.preventDefault(); }
        else if (e.key === "ArrowRight" || code === "KeyD") { cursor = (cursor + 1) % b.length; showCursor = true; render(); e.preventDefault(); }
        else if (e.key === "Enter" || e.key === " ") { showCursor = true; handleTap(0, cursor); e.preventDefault(); }
        else if (/^[1-9]$/.test(e.key)) {
            const i = Number(e.key) - 1;
            if (i < b.length) { cursor = i; showCursor = true; handleTap(0, i); }
            e.preventDefault();
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    /* ---------- init ---------- */
    state = freshSolo(Math.max(1, best + 1));
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"water-sort"));
            destroyed = true;
            stopAuto();
            for (const rec of Array.from(pending)) cancelTimer(rec);
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            root.classList.remove("ws-root", "ws-pad-on");
        },
    };
}