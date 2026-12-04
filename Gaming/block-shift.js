/*
  Block Shift — sliding block puzzle generatif (singleplayer).
  Papan 4×5. MENANG = bawa blok oranye 2×2 ke pintu keluar bawah-tengah.
  2 mode ala perangkat asli: CLASSIC (560 puzzle / 8 tier) & PRO (440 puzzle / 6 tier).
  Mode dipilih lewat modal (bisa dibuka lagi). Level/tier diacak tiap puzzle;
  puzzle bernomor deterministik (seed per mode|tier|nomor), diverifikasi solver BFS
  (solvable + PAR = panjang solusi optimal). Progres & rekor tersimpan.
  Kontrol: seret keping / klik keping lalu klik area hijau (mouse & touch).
  - Simpan sebagai JS/games/block-shift.js (id harus sama dengan nama file).
  - Jalankan: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- block-shift (.bs-) — sliding block puzzle 4×5 ---- */
.bs-board{position:relative;display:flex;flex-direction:column;min-height:0;padding:12px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);overflow:hidden}
.bs.game-fill > .bs-board{flex:1 1 auto;min-height:0}
.bs-board:has(.gui-board-top){padding-top:72px}
.bs-board:has(.gui-ov:not([hidden])){min-height:min(72dvh,640px)}
.bs-app .bs-wrap{max-width:720px;margin:0 auto;display:flex;flex-direction:column;gap:12px;width:100%;min-height:0;flex:1 1 auto;overflow:auto;overscroll-behavior:contain}
.bs-app .bs-select{display:flex;flex-direction:column;gap:8px}
.bs-app .bs-modes{display:flex;gap:8px}
.bs-app .bs-mode{flex:1;border:2px solid rgba(122,90,245,.35);background:rgba(122,90,245,.12);color:#c4b5fd;border-radius:12px;padding:8px 10px;font-weight:800;letter-spacing:2px;font-size:12px;cursor:pointer}
.bs-app .bs-mode small{display:block;font-weight:600;letter-spacing:.5px;font-size:10px;color:#a78bfa;margin-top:2px}
.bs-app .bs-mode.is-on{background:linear-gradient(180deg,#8b6cf7,#6d43e8);border-color:#8b6cf7;color:#fff;box-shadow:0 4px 14px rgba(109,67,232,.4)}
.bs-app .bs-mode.is-on small{color:#e9d5ff}
.bs-app .bs-modepick{margin:0 0 10px;font-size:12px;line-height:1.5;color:#94a3b8}
.bs-app .bs-nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.bs-app .bs-navbtn{width:30px;height:28px;border-radius:8px;border:1px solid rgba(148,163,184,.3);background:rgba(15,23,42,.45);color:#e5e7eb;font-size:14px;cursor:pointer}
.bs-app .bs-navbtn:hover{background:rgba(122,90,245,.3)}
.bs-app .bs-puzzle{font-size:12px;font-weight:800;color:#fde68a;letter-spacing:1px}
.bs-app .bs-count{font-size:11px;color:#94a3b8;margin-left:auto}
.bs-app .bs-snd{width:26px;height:26px;border-radius:50%;border:1px solid rgba(148,163,184,.3);background:rgba(15,23,42,.45);color:#d1d5db;font-size:11px;cursor:pointer}
.bs-app .bs-snd.is-off{opacity:.4;text-decoration:line-through}
.bs-app .bs-stage{display:grid;grid-template-columns:minmax(0,400px) minmax(210px,260px);gap:18px;justify-content:center;align-items:start}
.bs-app .bs-tray{width:100%;background:linear-gradient(180deg,#241b45,#171130);border-radius:18px;padding:12px 12px 8px;box-shadow:0 12px 26px rgba(30,10,80,.45),inset 0 1px 0 rgba(255,255,255,.08)}
.bs-app .bs-grid{position:relative;width:100%;aspect-ratio:4/5;background:#120d24;border-radius:12px;box-shadow:inset 0 0 0 2px #0b0718;user-select:none;-webkit-user-select:none}
.bs-app .bs-grid.is-mini{width:150px}
.bs-app .bs-pieces{position:absolute;inset:0}
.bs-app .bs-slot{position:absolute;left:calc(var(--x)*25% + 3px);top:calc(var(--y)*20% + 3px);width:calc(25% - 6px);height:calc(20% - 6px);background:#1d1638;border-radius:8px;box-shadow:inset 0 2px 5px rgba(0,0,0,.6),inset 0 -1px 0 rgba(255,255,255,.04)}
.bs-app .bs-goalzone{position:absolute;left:calc(25% + 5px);top:calc(60% + 5px);width:calc(50% - 10px);height:calc(40% - 10px);border:2px dashed rgba(255,107,44,.6);border-radius:10px;z-index:0}
.bs-app .bs-goalzone::after{content:"";position:absolute;inset:22% 20%;clip-path:polygon(50% 10%,94% 90%,6% 90%);background:rgba(255,107,44,.15)}
.bs-app .bs-goalzone.is-win{border-color:#4ade80;box-shadow:0 0 14px rgba(74,222,128,.5)}
.bs-app .bs-ghost-red{position:absolute;left:calc(var(--x)*25% + 4px);top:calc(var(--y)*20% + 4px);width:calc(50% - 8px);height:calc(40% - 8px);background:rgba(255,107,44,.2);border:2px dashed rgba(255,107,44,.7);border-radius:10px;z-index:1}
.bs-app .bs-ghost-red.is-bar{height:calc(20% - 8px)}
.bs-app .bs-move{position:absolute;left:calc(var(--x)*25% + 5px);top:calc(var(--y)*20% + 5px);width:calc(var(--w)*25% - 10px);height:calc(var(--h)*20% - 10px);border:2px dashed rgba(74,222,128,.8);background:rgba(74,222,128,.16);border-radius:9px;cursor:pointer;animation:bs-pulse 1.4s infinite;z-index:1;padding:0}
.bs-app .bs-move:hover{background:rgba(74,222,128,.32)}
.bs-app .bs-move::after{content:attr(data-dir);position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:clamp(16px,3vh,26px);color:rgba(187,247,208,.9)}
.bs-app .bs-move.is-hint{border-color:rgba(255,212,59,.95);background:rgba(255,212,59,.2);animation:none}
.bs-app .bs-move.is-hint::after{color:#fde68a}
.bs-app .bs-piece{position:absolute;left:calc(var(--x)*25%);top:calc(var(--y)*20%);width:calc(var(--w)*25%);height:calc(var(--h)*20%);box-sizing:border-box;padding:3px;border:0;background:transparent;cursor:grab;touch-action:none;z-index:2;transition:transform .12s ease;-webkit-tap-highlight-color:transparent}
.bs-app .bs-grid.is-mini .bs-piece{padding:2px;cursor:default}
.bs-app .bs-piece.is-drag{transition:none;cursor:grabbing;z-index:6}
.bs-app .bs-piece.is-moved{animation:bs-slide .16s ease-out}
.bs-app .bs-face{position:relative;display:block;width:100%;height:100%;border-radius:9px;background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(0,0,0,.22)),var(--c);box-shadow:0 3px 5px rgba(0,0,0,.5),inset 0 1px 1px rgba(255,255,255,.35),inset 0 -2px 3px rgba(0,0,0,.3)}
.bs-app .bs-face::before,.bs-app .bs-face::after{content:"";position:absolute}
.bs-app .bs-shape-vbar .bs-face::before{inset:8% 22%;clip-path:polygon(50% 0,100% 9%,100% 91%,50% 100%,0 91%,0 9%);background:rgba(0,0,0,.28)}
.bs-app .bs-shape-vbar .bs-face::after{inset:12% 27%;clip-path:polygon(50% 0,100% 9%,100% 91%,50% 100%,0 91%,0 9%);background:linear-gradient(180deg,rgba(255,255,255,.32),rgba(0,0,0,.12)),var(--c)}
.bs-app .bs-shape-hbar .bs-face::before{inset:22% 8%;clip-path:polygon(9% 0,91% 0,100% 50%,91% 100%,9% 100%,0 50%);background:rgba(0,0,0,.28)}
.bs-app .bs-shape-hbar .bs-face::after{inset:27% 12%;clip-path:polygon(9% 0,91% 0,100% 50%,91% 100%,9% 100%,0 50%);background:linear-gradient(180deg,rgba(255,255,255,.32),rgba(0,0,0,.12)),var(--c)}
.bs-app .bs-shape-dot .bs-face::before{inset:16%;border-radius:6px;background:rgba(0,0,0,.24)}
.bs-app .bs-shape-dot .bs-face::after{inset:22%;border-radius:5px;background:radial-gradient(circle at 50% 50%,rgba(0,0,0,.2) 0 17%,transparent 18%),linear-gradient(180deg,rgba(255,255,255,.34),rgba(0,0,0,.1)),var(--c)}
.bs-app .bs-shape-tri .bs-face::before{inset:14% 12%;clip-path:polygon(50% 8%,96% 92%,4% 92%);background:rgba(0,0,0,.28)}
.bs-app .bs-shape-tri .bs-face::after{inset:21% 19%;clip-path:polygon(50% 8%,96% 92%,4% 92%);background:linear-gradient(180deg,rgba(255,255,255,.26),rgba(0,0,0,.1)),var(--c)}
.bs-app .bs-piece.is-sel .bs-face{outline:3px solid rgba(255,255,255,.9);outline-offset:-1px;filter:brightness(1.1)}
.bs-app .bs-piece.is-hint .bs-face{animation:bs-hint 1s infinite}
.bs-app .bs-piece.is-win .bs-face{outline:3px solid #4ade80;outline-offset:-1px;animation:bs-win 1s infinite}
.bs-app .bs-exit{display:flex;justify-content:center;align-items:center;gap:14px;width:52%;height:13px;margin:5px auto 0;background:#0b0718;border-radius:0 0 10px 10px;box-shadow:inset 0 2px 4px #000}
.bs-app .bs-exit i{font-style:normal;font-size:8px;color:#ff6b2c;animation:bs-blink 1.6s infinite}
.bs-app .bs-exit.is-win i{color:#4ade80;animation:none}
.bs-app .bs-side{width:260px;display:flex;flex-direction:column;gap:14px;background:rgba(15,23,42,.42);border:1px solid rgba(148,163,184,.16);border-radius:16px;padding:12px}
.bs-app .bs-mini small{display:block;font-size:10px;letter-spacing:2px;color:#94a3b8;margin-bottom:8px}
.bs-app .bs-minirow{display:flex;gap:12px;align-items:center}
.bs-app .bs-minirow p{font-size:11px;color:#cbd5e1;line-height:1.5;margin:0}
.bs-app .bs-red{color:#ff9b6a}
.bs-app .bs-legend{display:flex;flex-direction:column;gap:6px}
.bs-app .bs-legend span{display:flex;align-items:center;gap:7px;font-size:11px;color:#94a3b8}
.bs-app .bs-legend i{width:12px;height:12px;border-radius:3px}
.bs-app .bs-tip{font-size:11px;color:#64748b;line-height:1.5;margin:0}
.bs-app .bs-chip{display:inline-flex;gap:6px;align-items:center;background:rgba(15,23,42,.5);border:1px solid rgba(148,163,184,.25);color:#cbd5e1;border-radius:999px;padding:3px 10px;font-size:11px}
.bs-app .bs-chip b{color:#c4b5fd}
.bs-app .bs-chip-note{max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:inline-block}
.bs-app .bs-btn{display:flex;justify-content:space-between;align-items:center;gap:10px;background:#1f2937;color:#e5e7eb;border:1px solid #374151;border-radius:10px;padding:8px 12px;cursor:pointer;font-size:13px}
.bs-app .bs-btn:hover{background:#283548}
.bs-app .bs-btn b{color:#c4b5fd}
.bs-app [data-cheat-grid]{display:grid;gap:8px}
.bs-app .bs-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.bs-app .bs-stat{background:rgba(148,163,184,.1);border-radius:10px;padding:8px 10px}
.bs-app .bs-stat u{display:block;text-decoration:none;font-size:10px;letter-spacing:1px;color:#94a3b8;text-transform:uppercase}
.bs-app .bs-stat b{font-size:16px}
.bs-app .bs-wait{color:#94a3b8;text-align:center;padding:20px}
@keyframes bs-slide{from{transform:translate(var(--fx,0),var(--fy,0))}to{transform:translate(0,0)}}
@keyframes bs-pulse{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes bs-hint{0%,100%{box-shadow:0 0 0 3px rgba(196,181,253,.9)}50%{box-shadow:0 0 0 7px rgba(196,181,253,.3)}}
@keyframes bs-win{0%,100%{filter:brightness(1)}50%{filter:brightness(1.4)}}
@keyframes bs-blink{0%,100%{opacity:.35}50%{opacity:1}}
@media (max-width:760px){
  .bs-app .bs-stage{grid-template-columns:minmax(0,1fr)}
  .bs-app .bs-tray{margin:0 auto;max-width:400px}
  .bs-app .bs-side{width:100%;max-width:400px;margin:0 auto;flex-direction:row;flex-wrap:wrap;align-items:flex-start;gap:12px}
  .bs-app .bs-side .bs-mini{flex:1 1 100%}
  .bs-app .bs-side .bs-legend,.bs-app .bs-side .bs-tip{display:none}
}
@media (max-width:560px){
  .bs-board:has(.gui-board-top){padding-top:96px}
}
`;


export const META = {
  id: "block-shift",
  name: "Block Shift",
  category: "puzzle",
  catLabel: "Puzzle",
  desc: "100 level campaign handcrafted + endless dari 101+: Classic (blok oranye 2×2) & Pro (2 batang oranye 1×2). Geser keping penghalang, bawa target oranye ke pintu keluar bawah-tengah.",
  art: '<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="6" y="6" width="10" height="10" rx="3" fill="#fff" fill-opacity=".9"/><rect x="19" y="6" width="10" height="10" rx="3" fill="#fff" fill-opacity=".6"/><rect x="6" y="19" width="10" height="23" rx="4" fill="#fff" fill-opacity=".75"/><rect x="19" y="19" width="23" height="23" rx="5" fill="#fff"/><path d="M30.5 24l7 11h-14l7-11z" fill="#5b21b6"/></svg>',
  bg: ["#c4b5fd", "#5b21b6"],
  bestKey: "blockShiftCampaignBest",
};

/* ---------- Data & helper murni ---------- */

const COLS = 4, ROWS = 5;
const GOAL = { r: 3, c: 1 };                 // pintu keluar: bawah-tengah
const GOAL2 = { r: 4, c: 1 };                // baris kedua zona keluar (mode Pro)
const GOAL_IDX = GOAL.r * COLS + GOAL.c;
const GOAL_IDX2 = GOAL2.r * COLS + GOAL2.c;
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// Jenis keping (tidak bisa diputar) — palet sesuai art promo.
const KINDS = {
  R: { w: 2, h: 2, color: "#ff6b2c", shape: "tri",  name: "Blok oranye 2×2" },
  O: { w: 2, h: 1, color: "#ff6b2c", shape: "tri",  name: "Batang oranye" },
  V: { w: 1, h: 2, color: "#7a5af5", shape: "vbar", name: "Batang ungu" },
  H: { w: 2, h: 1, color: "#7a5af5", shape: "hbar", name: "Batang ungu" },
  S: { w: 1, h: 1, color: "#ffd43b", shape: "dot",  name: "Kotak kuning" },
};
const SH = { R: { w: 2, h: 2 }, O: { w: 2, h: 1 }, V: { w: 1, h: 2 }, H: { w: 2, h: 1 }, S: { w: 1, h: 1 } };

// Profil tier: comps = pool [V,H,S] (+1 R), band = rentang PAR (solusi optimal),
// slack = kelonggaran batas langkah di atas PAR.
const CLASSIC_TIERS = [
  { comps: [[0, 1, 10], [1, 0, 10], [0, 2, 8], [1, 1, 8]], band: [2, 8],   slack: 8,  bfs: { nodes: 60000, ms: 90 } },
  { comps: [[1, 1, 8], [2, 0, 8], [1, 2, 6], [2, 1, 6]],   band: [4, 11],  slack: 10, bfs: { nodes: 60000, ms: 90 } },
  { comps: [[2, 1, 6], [1, 2, 6], [2, 2, 4], [3, 1, 4]],   band: [6, 14],  slack: 12, bfs: { nodes: 60000, ms: 90 } },
  { comps: [[3, 1, 4], [2, 2, 4], [3, 0, 6], [2, 1, 6]],   band: [8, 18],  slack: 14, bfs: { nodes: 120000, ms: 180 } },
  { comps: [[3, 1, 4], [4, 1, 2], [3, 2, 2], [2, 2, 4]],   band: [10, 22], slack: 16, bfs: { nodes: 120000, ms: 180 } },
  { comps: [[4, 1, 4], [3, 2, 4], [4, 0, 4], [2, 3, 4]],   band: [14, 30], slack: 18, bfs: { nodes: 120000, ms: 180 } },
  { comps: [[4, 1, 4], [5, 0, 4], [3, 2, 4], [4, 2, 2]],   band: [20, 45], slack: 22, bfs: { nodes: 140000, ms: 220 } },
  { comps: [[4, 1, 4], [5, 1, 2], [5, 0, 4], [4, 2, 2], [6, 0, 2]], band: [30, 80], slack: 26, bfs: { nodes: 160000, ms: 240 } },
];
/* Pro: tanpa kotak kuning, komposisi batang. Target = 2 batang oranye 1×2. */
const PRO_TIERS = [
  { comps: [[0, 1, 0], [1, 0, 0], [0, 2, 0], [1, 1, 0]], band: [4, 14],  slack: 14, bfs: { nodes: 120000, ms: 180 } },
  { comps: [[1, 1, 0], [2, 0, 0], [0, 2, 0], [1, 2, 0]], band: [8, 22],  slack: 16, bfs: { nodes: 120000, ms: 180 } },
  { comps: [[2, 1, 0], [1, 2, 0], [3, 0, 0], [0, 3, 0]], band: [14, 32], slack: 18, bfs: { nodes: 140000, ms: 220 } },
  { comps: [[3, 1, 0], [2, 2, 0], [4, 0, 0], [1, 3, 0]], band: [20, 45], slack: 20, bfs: { nodes: 140000, ms: 220 } },
  { comps: [[4, 1, 0], [3, 2, 0], [5, 0, 0], [2, 3, 0]], band: [28, 60], slack: 22, bfs: { nodes: 160000, ms: 240 } },
  { comps: [[5, 1, 0], [4, 2, 0], [6, 0, 0], [3, 3, 0]], band: [35, 80], slack: 24, bfs: { nodes: 160000, ms: 240 } },
];
const MODES = {
  classic: { label: "Classic", tiers: CLASSIC_TIERS, counts: Array(8).fill(70), total: 560 },
  pro: { label: "Pro", tiers: PRO_TIERS, counts: [74, 74, 73, 73, 73, 73], total: 440 },
};
const MODE_KEYS = Object.keys(MODES);

const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "blockShiftCampaign_v1";
const PROGRESS_SCHEMA = 1;

/* 100 handcrafted predefined campaign levels (static, in-file).
   Curated from deterministic generator pool (mode|tier|idx|bs-v1), ordered by difficulty.
   Levels 1-70: Classic (tier 0->7). Levels 71-100: Pro (tier 0->5). Level 101+: endless generator. */
const LEVELS = [
  { id: 1, mode: "classic", tier: 0, idx: 3 },
  { id: 2, mode: "classic", tier: 0, idx: 14 },
  { id: 3, mode: "classic", tier: 0, idx: 25 },
  { id: 4, mode: "classic", tier: 0, idx: 36 },
  { id: 5, mode: "classic", tier: 0, idx: 47 },
  { id: 6, mode: "classic", tier: 0, idx: 58 },
  { id: 7, mode: "classic", tier: 0, idx: 69 },
  { id: 8, mode: "classic", tier: 0, idx: 10 },
  { id: 9, mode: "classic", tier: 0, idx: 21 },
  { id: 10, mode: "classic", tier: 0, idx: 32 },
  { id: 11, mode: "classic", tier: 1, idx: 3 },
  { id: 12, mode: "classic", tier: 1, idx: 14 },
  { id: 13, mode: "classic", tier: 1, idx: 25 },
  { id: 14, mode: "classic", tier: 1, idx: 36 },
  { id: 15, mode: "classic", tier: 1, idx: 47 },
  { id: 16, mode: "classic", tier: 1, idx: 58 },
  { id: 17, mode: "classic", tier: 1, idx: 69 },
  { id: 18, mode: "classic", tier: 1, idx: 10 },
  { id: 19, mode: "classic", tier: 1, idx: 21 },
  { id: 20, mode: "classic", tier: 1, idx: 32 },
  { id: 21, mode: "classic", tier: 2, idx: 3 },
  { id: 22, mode: "classic", tier: 2, idx: 14 },
  { id: 23, mode: "classic", tier: 2, idx: 25 },
  { id: 24, mode: "classic", tier: 2, idx: 36 },
  { id: 25, mode: "classic", tier: 2, idx: 47 },
  { id: 26, mode: "classic", tier: 2, idx: 58 },
  { id: 27, mode: "classic", tier: 2, idx: 69 },
  { id: 28, mode: "classic", tier: 2, idx: 10 },
  { id: 29, mode: "classic", tier: 2, idx: 21 },
  { id: 30, mode: "classic", tier: 2, idx: 32 },
  { id: 31, mode: "classic", tier: 3, idx: 3 },
  { id: 32, mode: "classic", tier: 3, idx: 14 },
  { id: 33, mode: "classic", tier: 3, idx: 25 },
  { id: 34, mode: "classic", tier: 3, idx: 36 },
  { id: 35, mode: "classic", tier: 3, idx: 47 },
  { id: 36, mode: "classic", tier: 3, idx: 58 },
  { id: 37, mode: "classic", tier: 3, idx: 69 },
  { id: 38, mode: "classic", tier: 3, idx: 10 },
  { id: 39, mode: "classic", tier: 3, idx: 21 },
  { id: 40, mode: "classic", tier: 3, idx: 32 },
  { id: 41, mode: "classic", tier: 4, idx: 3 },
  { id: 42, mode: "classic", tier: 4, idx: 14 },
  { id: 43, mode: "classic", tier: 4, idx: 25 },
  { id: 44, mode: "classic", tier: 4, idx: 36 },
  { id: 45, mode: "classic", tier: 4, idx: 47 },
  { id: 46, mode: "classic", tier: 4, idx: 58 },
  { id: 47, mode: "classic", tier: 4, idx: 69 },
  { id: 48, mode: "classic", tier: 4, idx: 10 },
  { id: 49, mode: "classic", tier: 4, idx: 21 },
  { id: 50, mode: "classic", tier: 4, idx: 32 },
  { id: 51, mode: "classic", tier: 5, idx: 3 },
  { id: 52, mode: "classic", tier: 5, idx: 14 },
  { id: 53, mode: "classic", tier: 5, idx: 25 },
  { id: 54, mode: "classic", tier: 5, idx: 36 },
  { id: 55, mode: "classic", tier: 5, idx: 47 },
  { id: 56, mode: "classic", tier: 5, idx: 58 },
  { id: 57, mode: "classic", tier: 5, idx: 69 },
  { id: 58, mode: "classic", tier: 5, idx: 10 },
  { id: 59, mode: "classic", tier: 6, idx: 3 },
  { id: 60, mode: "classic", tier: 6, idx: 14 },
  { id: 61, mode: "classic", tier: 6, idx: 25 },
  { id: 62, mode: "classic", tier: 6, idx: 36 },
  { id: 63, mode: "classic", tier: 6, idx: 47 },
  { id: 64, mode: "classic", tier: 6, idx: 58 },
  { id: 65, mode: "classic", tier: 7, idx: 3 },
  { id: 66, mode: "classic", tier: 7, idx: 14 },
  { id: 67, mode: "classic", tier: 7, idx: 25 },
  { id: 68, mode: "classic", tier: 7, idx: 36 },
  { id: 69, mode: "classic", tier: 7, idx: 47 },
  { id: 70, mode: "classic", tier: 7, idx: 58 },
  { id: 71, mode: "pro", tier: 0, idx: 5 },
  { id: 72, mode: "pro", tier: 0, idx: 18 },
  { id: 73, mode: "pro", tier: 0, idx: 31 },
  { id: 74, mode: "pro", tier: 0, idx: 44 },
  { id: 75, mode: "pro", tier: 0, idx: 57 },
  { id: 76, mode: "pro", tier: 1, idx: 5 },
  { id: 77, mode: "pro", tier: 1, idx: 18 },
  { id: 78, mode: "pro", tier: 1, idx: 31 },
  { id: 79, mode: "pro", tier: 1, idx: 44 },
  { id: 80, mode: "pro", tier: 1, idx: 57 },
  { id: 81, mode: "pro", tier: 2, idx: 5 },
  { id: 82, mode: "pro", tier: 2, idx: 18 },
  { id: 83, mode: "pro", tier: 2, idx: 31 },
  { id: 84, mode: "pro", tier: 2, idx: 44 },
  { id: 85, mode: "pro", tier: 2, idx: 57 },
  { id: 86, mode: "pro", tier: 3, idx: 5 },
  { id: 87, mode: "pro", tier: 3, idx: 18 },
  { id: 88, mode: "pro", tier: 3, idx: 31 },
  { id: 89, mode: "pro", tier: 3, idx: 44 },
  { id: 90, mode: "pro", tier: 3, idx: 57 },
  { id: 91, mode: "pro", tier: 4, idx: 5 },
  { id: 92, mode: "pro", tier: 4, idx: 18 },
  { id: 93, mode: "pro", tier: 4, idx: 31 },
  { id: 94, mode: "pro", tier: 4, idx: 44 },
  { id: 95, mode: "pro", tier: 4, idx: 57 },
  { id: 96, mode: "pro", tier: 5, idx: 5 },
  { id: 97, mode: "pro", tier: 5, idx: 18 },
  { id: 98, mode: "pro", tier: 5, idx: 31 },
  { id: 99, mode: "pro", tier: 5, idx: 44 },
  { id: 100, mode: "pro", tier: 5, idx: 57 },
];
const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

function getCampaignLevel(n) {
  return LEVEL_BY_ID[n] || LEVELS[0];
}

function getEndlessLevel(n) {
  // 101+ endless: deterministic by level number, alternates modes and escalates difficulty.
  const k = n - CAMPAIGN_LEVELS; // 1-based endless index
  const mode = k % 2 === 1 ? "classic" : "pro";
  const tiers = MODES[mode].tiers.length;
  const tier = Math.min(tiers - 1, Math.floor((k - 1) / 8));
  const count = MODES[mode].counts[tier];
  const idx = (k * 17 + 7) % count;
  return { id: n, mode, tier, idx, endless: true };
}

function resolveLevel(n) {
  const num = Math.max(1, Math.floor(n || 1));
  if (num <= CAMPAIGN_LEVELS) return getCampaignLevel(num);
  return getEndlessLevel(num);
}

/* RNG deterministik per puzzle (nomor puzzle = susunan yang sama selalu). */
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mkRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const ri = (rnd, n) => Math.floor(rnd() * n);
const pk = (rnd, a) => a[ri(rnd, a.length)];
const shuf = (rnd, a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(rnd, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clonePos = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { ...v }]));
const isPro = (mode) => mode === "pro";
const targetIds = (mode) => (isPro(mode) ? ["O1", "O2"] : ["R"]);
const defaultSel = (mode) => (isPro(mode) ? "O1" : "R");

function isWin(pos, mode) {
  if (!pos) return false;
  if (!isPro(mode)) return Boolean(pos.R && pos.R.r === GOAL.r && pos.R.c === GOAL.c);
  const a = pos.O1, b = pos.O2;
  if (!a || !b) return false;
  return (a.r === GOAL.r && a.c === GOAL.c && b.r === GOAL2.r && b.c === GOAL2.c)
    || (b.r === GOAL.r && b.c === GOAL.c && a.r === GOAL2.r && a.c === GOAL2.c);
}

function isKeyWin(key, mode) {
  return isPro(mode)
    ? key[GOAL_IDX] === "O" && key[GOAL_IDX2] === "O"
    : key[GOAL_IDX] === "R";
}

function redDist(pos, mode) {
  if (!pos) return 99;
  if (!isPro(mode)) return pos.R ? Math.abs(pos.R.r - GOAL.r) + Math.abs(pos.R.c - GOAL.c) : 99;
  const a = pos.O1, b = pos.O2;
  if (!a || !b) return 99;
  const d = (p, g) => Math.abs(p.r - g.r) + Math.abs(p.c - g.c);
  return Math.min(Math.max(d(a, GOAL), d(b, GOAL2)), Math.max(d(a, GOAL2), d(b, GOAL)));
}

const arrowOf = (dr, dc) => (dr === -1 ? "↑" : dr === 1 ? "↓" : dc === -1 ? "←" : "→");

function occupancy(pos, pcs) {
  const g = Array.from({ length: ROWS }, () => Array(COLS).fill("."));
  for (const p of pcs) {
    const a = pos[p.id];
    if (!a) continue;
    for (let r = 0; r < p.h; r++) for (let c = 0; c < p.w; c++) g[a.r + r][a.c + c] = p.id;
  }
  return g;
}

function canStep(pos, pcs, id, dr, dc) {
  const p = pcs.find((x) => x.id === id), a = pos[id];
  if (!p || !a) return false;
  const nr = a.r + dr, nc = a.c + dc;
  if (nr < 0 || nc < 0 || nr + p.h > ROWS || nc + p.w > COLS) return false;
  const g = occupancy(pos, pcs);
  for (let r = 0; r < p.h; r++) for (let c = 0; c < p.w; c++) {
    const v = g[nr + r][nc + c];
    if (v !== "." && v !== id) return false;
  }
  return true;
}

function step(pos, id, dr, dc) { pos[id].r += dr; pos[id].c += dc; }

function allMoves(pos, pcs) {
  const out = [];
  for (const p of pcs) for (const [dr, dc] of DIRS) if (canStep(pos, pcs, p.id, dr, dc)) out.push({ id: p.id, dr, dc });
  return out;
}

/* Semua posisi yang bisa dicapai keping `id` dengan menggeser lurus. */
function anchors(pos, pcs, id) {
  const out = [];
  for (const [dr, dc] of DIRS) {
    const t = clonePos(pos);
    while (canStep(t, pcs, id, dr, dc)) {
      step(t, id, dr, dc);
      out.push({ r: t[id].r, c: t[id].c, dr, dc });
    }
  }
  return out;
}

/* ---------- Generator level generatif ---------- */

/* Tile papan 4×5 secara acak (backtracking terandomisasi) dengan multiset keping.
   fixedR = true → oranye dipatok di GOAL (untuk fallback solved-layout). */
function randomLayout(comp, fixedR, rnd, mode = "classic") {
  const [nV, nH, nS] = comp;
  const pro = isPro(mode);
  const empties = 20 - 4 - 2 * nV - 2 * nH - nS;
  const grid = new Array(20).fill(0);
  const counts = { R: pro || fixedR ? 0 : 1, O: pro && !fixedR ? 2 : 0, V: nV, H: nH, S: nS };
  const placed = [];
  let left = empties;
  const code = { R: 1, O: 5, V: 2, H: 3, S: 4 };

  const fits = (k, i) => {
    const { w, h } = SH[k], r = (i / COLS) | 0, c = i % COLS;
    if (r + h > ROWS || c + w > COLS) return false;
    for (let rr = 0; rr < h; rr++) for (let cc = 0; cc < w; cc++) if (grid[i + rr * COLS + cc] !== 0) return false;
    return true;
  };
  const put = (k, i) => { const { w, h } = SH[k]; for (let rr = 0; rr < h; rr++) for (let cc = 0; cc < w; cc++) grid[i + rr * COLS + cc] = code[k]; placed.push({ k, i }); };
  const lift = (k, i) => { const { w, h } = SH[k]; for (let rr = 0; rr < h; rr++) for (let cc = 0; cc < w; cc++) grid[i + rr * COLS + cc] = 0; placed.pop(); };

  if (fixedR) {
    if (pro) { put("O", GOAL_IDX); put("O", GOAL_IDX2); }
    else put("R", GOAL_IDX);
  }

  function dfs(i) {
    while (i < 20 && grid[i] !== 0) i++;
    if (i === 20) return left === 0 && counts.R === 0 && counts.O === 0 && counts.V === 0 && counts.H === 0 && counts.S === 0;
    const opts = [];
    if (left > 0) opts.push("E");
    for (const k of ["R", "O", "V", "H", "S"]) if (counts[k] > 0 && fits(k, i)) opts.push(k);
    shuf(rnd, opts);
    for (const o of opts) {
      if (o === "E") {
        grid[i] = -1; left--;
        if (dfs(i + 1)) return true;
        left++; grid[i] = 0;
      } else {
        put(o, i); counts[o]--;
        if (dfs(i + 1)) return true;
        counts[o]++; lift(o, i);
      }
    }
    return false;
  }
  if (!dfs(0)) return null;

  const pos = {}, pieces = [], cnt = { O: 0, V: 0, H: 0, S: 0 };
  for (const { k, i } of placed) {
    const id = k === "R" ? "R" : k === "O" ? "O" + (++cnt.O) : k + (++cnt[k]);
    pos[id] = { r: (i / COLS) | 0, c: i % COLS };
    pieces.push({ id, ...KINDS[k] });
  }
  pieces.sort((a, b) => {
    const ta = /^[RO]/.test(a.id), tb = /^[RO]/.test(b.id);
    return ta === tb ? a.id.localeCompare(b.id) : ta ? -1 : 1;
  });
  return { pos, pieces };
}

/* Kunci state kanonik 20 char: anchor = huruf kind, sel tertutup "-", kosong ".". */
function keyOf(pos, pieces) {
  const a = new Array(20).fill(".");
  for (const p of pieces) {
    const i = pos[p.id].r * COLS + pos[p.id].c;
    a[i] = p.id[0];
    for (let rr = 0; rr < p.h; rr++) for (let cc = 0; cc < p.w; cc++) {
      const q = i + rr * COLS + cc;
      if (q !== i) a[q] = "-";
    }
  }
  return a.join("");
}

function moveKey(key, i, k, dr, dc) {
  const { w, h } = SH[k], r = (i / COLS) | 0, c = i % COLS;
  const nr = r + dr, nc = c + dc;
  if (nr < 0 || nc < 0 || nr + h > ROWS || nc + w > COLS) return null;
  if (dr === -1) { for (let t = 0; t < w; t++) if (key[i - COLS + t] !== ".") return null; }
  else if (dr === 1) { for (let t = 0; t < w; t++) if (key[i + h * COLS + t] !== ".") return null; }
  else if (dc === -1) { for (let t = 0; t < h; t++) if (key[i - 1 + t * COLS] !== ".") return null; }
  else { for (let t = 0; t < h; t++) if (key[i + w + t * COLS] !== ".") return null; }
  const j = i + dr * COLS + dc;
  const a = key.split("");
  for (let rr = 0; rr < h; rr++) for (let cc = 0; cc < w; cc++) a[i + rr * COLS + cc] = ".";
  a[j] = k;
  for (let rr = 0; rr < h; rr++) for (let cc = 0; cc < w; cc++) { const q = j + rr * COLS + cc; if (q !== j) a[q] = "-"; }
  return a.join("");
}

/* BFS solusi optimal. Return {path,len} | {unsolvable} | null (budget habis). */
function solveBFS(key0, budget, mode = "classic") {
  if (isKeyWin(key0, mode)) return { path: [], len: 0 };
  const keys = [key0], prev = [-1], mv = [null];
  const seen = new Map([[key0, 0]]);
  let head = 0;
  const t0 = performance.now();
  while (head < keys.length) {
    if (keys.length > budget.nodes) return null;
    if ((head & 1023) === 0 && performance.now() - t0 > budget.ms) return null;
    const cur = keys[head];
    for (let i = 0; i < 20; i++) {
      const k = cur[i];
      if (k === "." || k === "-") continue;
      for (const [dr, dc] of DIRS) {
        const nk = moveKey(cur, i, k, dr, dc);
        if (!nk || seen.has(nk)) continue;
        const idx = keys.length;
        seen.set(nk, idx); keys.push(nk); prev.push(head); mv.push([k, i, dr, dc]);
        if (isKeyWin(nk, mode)) {
          const path = [];
          let n = idx;
          while (prev[n] !== -1) { path.push(mv[n]); n = prev[n]; }
          path.reverse();
          return { path, len: path.length };
        }
      }
    }
    head++;
  }
  return { unsolvable: true };
}

function concretize(path, start, pieces) {
  const cur = clonePos(start);
  return path.map(([k, from, dr, dc]) => {
    const p = pieces.find((x) => x.id[0] === k && cur[x.id].r * COLS + cur[x.id].c === from);
    step(cur, p.id, dr, dc);
    return { id: p.id, dr, dc };
  });
}

/* Fallback dijamin solvable: solved-layout + acakan langkah legal. */
function scramble(from, pcs, steps, rnd) {
  const pos = clonePos(from);
  const path = [];
  let last = null;
  for (let i = 0; i < steps; i++) {
    const pool = allMoves(pos, pcs).filter((m) => !(last && m.id === last.id && m.dr === -last.dr && m.dc === -last.dc));
    if (!pool.length) break;
    const m = pk(rnd, pool);
    step(pos, m.id, m.dr, m.dc);
    path.push(m);
    last = m;
  }
  return { pos, path, last };
}

function generate(mode, tier, idx) {
  const cfg = MODES[mode].tiers[tier];
  const rnd = mkRng(hashStr(`${mode}|${tier}|${idx}|bs-v1`));
  let best = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const comp = pk(rnd, cfg.comps);
    const lay = randomLayout(comp, false, rnd, mode);
    if (!lay) continue;
    if (isWin(lay.pos, mode)) continue;
    const res = solveBFS(keyOf(lay.pos, lay.pieces), cfg.bfs, mode);
    if (!res || res.unsolvable) continue;
    if (res.len >= cfg.band[0] && res.len <= cfg.band[1]) {
      return { pieces: lay.pieces, start: lay.pos, solution: concretize(res.path, lay.pos, lay.pieces), par: res.len };
    }
    // Simpan kandidat terbaik (paling dekat ke band) untuk jaga-jaga.
    const score = res.len < cfg.band[0] ? cfg.band[0] - res.len : res.len - cfg.band[1];
    if (!best || score < best.score) best = { score, lay, res };
  }
  if (best && best.res.len >= Math.max(2, cfg.band[0] - 6)) {
    return { pieces: best.lay.pieces, start: best.lay.pos, solution: concretize(best.res.path, best.lay.pos, best.lay.pieces), par: best.res.len };
  }
  const comp = pk(rnd, cfg.comps);
  const lay = randomLayout(comp, true, rnd, mode) || randomLayout(isPro(mode) ? [2, 1, 0] : [2, 1, 2], true, rnd, mode);
  const scr = scramble(lay.pos, lay.pieces, 20 + cfg.band[0], rnd);
  let { pos, path, last } = scr;
  let guard = 0;
  while (redDist(pos, mode) < 1 && guard++ < 240) {
    const pool = allMoves(pos, lay.pieces).filter((m) => !(last && m.id === last.id && m.dr === -last.dr && m.dc === -last.dc));
    if (!pool.length) break;
    const redMoves = pool.filter((m) => targetIds(mode).includes(m.id));
    const m = redMoves.length && rnd() < 0.7 ? pk(rnd, redMoves) : pk(rnd, pool);
    step(pos, m.id, m.dr, m.dc);
    path.push(m); last = m;
  }
  const solution = path.slice().reverse().map((m) => ({ id: m.id, dr: -m.dr, dc: -m.dc }));
  return { pieces: lay.pieces, start: clonePos(pos), solution, par: null };
}

function trackPath(path, m) {
  const first = path[0];
  if (first && first.id === m.id && first.dr === m.dr && first.dc === m.dc) path.shift();
  else path.unshift({ id: m.id, dr: -m.dr, dc: -m.dc });
}

/* ---------- CSS (disuntik sekali, dilepas saat destroy) ---------- */

/* (gameplay CSS lives in GAME_CSS above, injected via ensureGameStyle) */

/* ---------- Game ---------- */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"block-shift"), GAME_CSS);
  const { onExit = () => { }, category = META.category } = context;
  let state = null;
  let destroyed = false;
  let genToken = 0;

  root.classList.add("bs-app");

  const ui = { mode: "classic", tier: 0, idx: 0, sel: "R", round: 0, cheated: false, saved: 0, anim: null, levelNum: 1 };
  const cheats = { hint: false, ghost: false };
  let myPath = [], history = [];

  let helpOpen = false, cheatsOpen = false, paused = false, modeOpen = true;
  let clockAt = Date.now(), freezeAt = 0, tickTimer = null;
  const isFrozen = () => paused || helpOpen || cheatsOpen || modeOpen;
  const fmt = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* abaikan */ } },
  };
  let soundOn = store.get("blockShiftSound", true);

  /* Campaign progress (versioned) — old blockShiftProg/blockShiftBest keys intentionally ignored. */
  function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestByLevel: {} };
  }
  function loadProgress() {
    const raw = store.get(PROGRESS_KEY, null);
    if (!raw || raw.schema !== PROGRESS_SCHEMA) return freshProgress();
    const unlocked = Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1)));
    const bestByLevel = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [k, v] of Object.entries(raw.bestByLevel)) {
        const ln = Math.floor(Number(k));
        const mv = Math.floor(Number(v));
        if (ln >= 1 && mv > 0) bestByLevel[ln] = mv;
      }
    }
    return { schema: PROGRESS_SCHEMA, unlocked, bestByLevel };
  }
  const progress = loadProgress();
  const saveProgress = () => store.set(PROGRESS_KEY, progress);
  const bestForLevel = (ln) => progress.bestByLevel[ln] || 0;
  const setBestForLevel = (ln, moves) => {
    if (!bestForLevel(ln) || moves < bestForLevel(ln)) { progress.bestByLevel[ln] = moves; return true; }
    return false;
  };

  ui.mode = "classic";
  ui.tier = 0;
  ui.idx = 0;
  ui.levelNum = Math.max(1, Math.min(progress.unlocked, CAMPAIGN_LEVELS + 1));

  /* ----- suara ----- */
  let actx = null;
  function tone(f, d, type = "square", g = 0.045, t = 0) {
    if (!soundOn) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      const o = actx.createOscillator(), v = actx.createGain();
      o.type = type; o.frequency.value = f;
      const now = actx.currentTime + t;
      v.gain.setValueAtTime(g, now);
      v.gain.exponentialRampToValueAtTime(0.0001, now + d);
      o.connect(v).connect(actx.destination);
      o.start(now); o.stop(now + d + 0.02);
    } catch { /* audio tidak tersedia */ }
  }
  const sfx = {
    select: () => tone(520, 0.04, "square", 0.03),
    click: () => tone(700, 0.03, "square", 0.02),
    slide: () => { tone(240, 0.05); tone(300, 0.05, "square", 0.03, 0.05); },
    bad: () => tone(120, 0.12, "sawtooth", 0.05),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, "square", 0.05, i * 0.11)),
    up: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.12, "square", 0.05, i * 0.09)),
    lose: () => { tone(220, 0.2, "sawtooth", 0.05); tone(160, 0.25, "sawtooth", 0.05, 0.18); },
  };

  const kitUI = createGameShell(root, {
    prefix: "bs",
    boardClass: "bs-board",
    category: context.category || META.category,
    hud: { keys: { score: "you", best: "best", time: "time" }, hiddenChips: ["moves", "level"] },
    info: [
      { raw: '<span class="bs-chip gui-chip">LEVEL <b data-hud="level">1/100</b></span>' },
      { raw: '<span class="bs-chip gui-chip">PAR <b data-hud="par">—</b></span>' },
      { raw: '<span class="bs-chip gui-chip">JARAK <b data-hud="dist">0</b></span>' },
      { raw: '<span class="bs-chip gui-chip">BISA DIGESER <b data-hud="movable">0</b></span>' },
      { raw: '<span class="bs-chip bs-chip-note gui-chip" data-hud="note"></span>' },
    ],
    controls: [
      { label: "Mode", attrs: 'type="button" data-mode-open="" aria-label="Pilih mode Classic atau Pro"' },
      { label: "Puzzle baru", attrs: 'type="button" data-rand="" aria-label="Puzzle baru dengan level acak"' },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", `
          <div class="bs-wrap">
            <div class="bs-select">
              <div class="bs-nav">
                <button class="bs-navbtn" type="button" data-nav="-1" aria-label="Puzzle sebelumnya">‹</button>
                <b class="bs-puzzle" data-puzzle="">#1</b>
                <button class="bs-navbtn" type="button" data-nav="1" aria-label="Puzzle berikutnya">›</button>
                <span class="bs-count" data-count=""></span>
                <button class="bs-snd" type="button" data-snd="" aria-label="Suara on/off">♪</button>
              </div>
            </div>
            <div class="bs-stage">
              <div class="bs-tray">
                <div class="bs-main" data-main=""></div>
                <div class="bs-exit" data-notch=""><i>▼</i><i>▼</i></div>
              </div>
              <div class="bs-side">
                <div class="bs-mini">
                  <small>TUJUAN</small>
                  <div class="bs-minirow">
                    <div data-target=""></div>
                    <p data-goaltext>Bawa <b class="bs-red">blok oranye 2×2</b> ke zona putus-putus bawah-tengah.</p>
                  </div>
                </div>
                <div class="bs-legend">
                  <span data-target-legend><i style="background:#ff6b2c"></i>Target: blok oranye 2×2</span>
                  <span><i style="background:#7a5af5"></i>Batang penghalang</span>
                  <span><i style="background:#ffd43b"></i>Kotak penghalang</span>
                </div>
                <p class="bs-tip">Seret keping, atau klik keping lalu klik area hijau. Level diacak tiap puzzle.</p>
              </div>
            </div>
          </div>`);
      },
    },
    overlays: {
      mode: {
        title: "Pilih mode",
        body: '<p class="bs-modepick">Campaign 100 level: 1-70 Classic, 71-100 Pro, lalu 101+ endless. Pilih mode untuk lompat ke level campaign mode itu atau main endless acak.</p><div class="bs-modes"><button class="bs-mode" type="button" data-mode-pick="classic">CLASSIC<small>Level 1-70 · blok oranye 2×2</small></button><button class="bs-mode" type="button" data-mode-pick="pro">PRO<small>Level 71-100 · 2 batang oranye 1×2</small></button></div>',
        note: "Mode bisa diganti lagi lewat tombol Mode.",
      },
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
          {
            title: "Tujuan", items: [
              'Geser keping ungu & kuning, lalu bawa <b>blok oranye 2×2</b> ke zona garis putus-putus di <b>bawah-tengah</b> papan (pintu keluar ▼).',
              'Keping lain tidak perlu cocok dengan pola apa pun — mereka hanya penghalang.',
              '<b>CLASSIC</b>: 560 puzzle / 8 tingkat — target <b>1 blok oranye 2×2</b>, penghalang batang & kotak kuning. <b>PRO</b>: 440 puzzle / 6 tingkat — target <b>2 batang oranye 1×2</b> di zona keluar, penghalang hanya batang. Mode dipilih lewat modal; level diacak tiap puzzle.',
            ], paragraphs: [],
          },
          {
            title: "Cara menggeser", items: [
              '<span class="gui-kbd">Seret</span> keping ke arah ruang kosong — keping meluncur lalu snap ke petak.',
              '<span class="gui-kbd">Klik</span> keping untuk memilih, lalu klik area hijau untuk menggeser jauh sekaligus.',
              'Keping tidak bisa diputar — hanya digeser lurus melewati ruang kosong.',
            ], paragraphs: [],
          },
          {
            title: "Progres & keyboard", items: [
              'Menang → <b>Lanjut</b> ke level berikutnya. Campaign 100 level handcrafted, lalu 101+ endless. Rekor langkah per level tersimpan otomatis.',
              '‹ › untuk pindah level (level 101+ terbuka setelah campaign). Tombol <b>Mode</b> untuk lompat ke mode Classic/Pro.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> ulangi · <span class="gui-kbd">L</span> pilih mode · <span class="gui-kbd">[</span> / <span class="gui-kbd">]</span> puzzle prev/next · <span class="gui-kbd">Z</span> undo · <span class="gui-kbd">M</span> suara.',
            ], paragraphs: [],
          },
          {
            title: "Rules", items: [
              'Menang begitu blok oranye menyentuh zona keluar — sebelum batas langkah habis.',
              '<b>PAR</b> = jumlah langkah minimum puzzle itu (dihitung solver otomatis). Batas langkah = PAR + kelonggaran tier.',
              'Setiap puzzle dijamin bisa diselesaikan; rekor langkah tersimpan otomatis. Memakai cheat menonaktifkan pencatatan rekor & progres menang ronde itu.',
            ], paragraphs: [],
          },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        body: `<div ><button class="gui-btn" type="button" data-cheats-close="" aria-label="Close">${iconSVG("x", { size: 14 })}</button></div> <div data-cheat-grid=""></div> <div ><span >Rekor tidak dicatat setelah memakai cheat</span><button class="gui-btn" type="button" data-cheats-close="">Done</button></div>`,
      },
      pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
      over: {
        title: '<span data-out="title">—</span>',
        body: '<div ><span data-out="sub"></span></div> <div class="bs-stats"> <div class="bs-stat"><u>Langkah</u><b data-out="moves">0/0</b></div> <div class="bs-stat"><u>Par</u><b data-out="par">—</b></div> <div class="bs-stat"><u>Terbaik</u><b data-out="best">—</b></div> <div class="bs-stat"><u>Waktu</u><b data-out="time">0:00</b></div> </div> <div > <button class="gui-btn" type="button" data-next="">Lanjut ▶</button> <button class="gui-btn" type="button" data-replay="">Ulangi</button> </div>',
      },
    },
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  root.querySelectorAll("[data-ui-action]").forEach((b) => {
    const a = b.dataset.uiAction;
    b.dataset.act = a;
    if (a === "pause") { b.dataset.pauseBtn = ""; b.dataset.pauseBtn2 = ""; }
    if (a === "restart") { b.dataset.restartBtn = ""; b.dataset.restartHud = ""; }
    if (a === "cheats") b.dataset.cheatOpen = "";
  });
  (() => {
    const pb = root.querySelector('[data-ui-action="pause"]');
    if (pb && !root.querySelector("[data-pause-icon]")) {
      const w = document.createElement("span"); w.setAttribute("data-pause-icon", "");
      const svgEl = pb.querySelector("svg"); if (svgEl) w.appendChild(svgEl);
      pb.prepend(w);
    }
  })();
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("bs-btn-label"));

  const $ = (s) => root.querySelector(s);
  const mainEl = $("[data-main]");
  const targetEl = $("[data-target]");
  const goalTextEl = $("[data-goaltext]");
  const targetLegendEl = $("[data-target-legend]");
  const puzzleEl = $("[data-puzzle]");
  const countEl = $("[data-count]");
  const notchEl = $("[data-notch]");
  const sndBtn = $("[data-snd]");
  const cheatsGrid = $("[data-cheat-grid]");
  const hud = {
    you: $('[data-hud="you"]'), level: $('[data-hud="level"]'), par: $('[data-hud="par"]'),
    dist: $('[data-hud="dist"]'), movable: $('[data-hud="movable"]'),
    best: $('[data-hud="best"]'), time: $('[data-hud="time"]'), note: $('[data-hud="note"]'),
  };
  const out = {
    title: $('[data-out="title"]'), sub: $('[data-out="sub"]'), moves: $('[data-out="moves"]'),
    par: $('[data-out="par"]'), best: $('[data-out="best"]'), time: $('[data-out="time"]'),
  };
  const ov = { mode: $('[data-ov="mode"]'), over: $('[data-ov="over"]'), pause: $('[data-ov="pause"]'), cheat: $('[data-ov="cheat"]'), help: $('[data-ov="help"]') };
  const cheatsBtn = root.querySelector('[data-ui-action="cheats"]') || $("[data-cheats]");
  const pauseBtn = $("[data-pause]");

  /* ----- state ----- */

  const canAct = () => Boolean(state) && state.winner < 0;

  function newState(levelNum, flash) {
    const def = resolveLevel(levelNum);
    const mode = def.mode;
    const tier = Math.min(Math.max(0, def.tier), MODES[mode].tiers.length - 1);
    const idx = Math.min(Math.max(0, def.idx), MODES[mode].counts[tier] - 1);
    const cfg = MODES[mode].tiers[tier];
    const g = generate(mode, tier, idx);
    myPath = g.solution.map((m) => ({ ...m }));
    history = [];
    Object.keys(cheats).forEach((k) => { cheats[k] = false; });
    ui.cheated = false;
    ui.mode = mode;
    ui.tier = tier;
    ui.idx = idx;
    ui.levelNum = Math.max(1, Math.floor(levelNum));
    ui.sel = defaultSel(mode);
    ui.anim = null;
    return {
      levelNum: Math.max(1, Math.floor(levelNum)),
      mode, tier, idx, pieces: g.pieces,
      byId: Object.fromEntries(g.pieces.map((p) => [p.id, p])),
      start: g.start, board: clonePos(g.start), moves: 0, par: g.par,
      limit: g.par != null ? g.par + cfg.slack : cfg.band[0] * 2 + 20,
      winner: -1, round: (state?.round || 0) + 1, note: flash || "",
      endless: levelNum > CAMPAIGN_LEVELS,
    };
  }

  function applySteps(id, dr, dc, count, opts = {}) {
    if (!state || state.winner >= 0) return;
    const from = clonePos(state.board);
    let done = 0;
    for (let i = 0; i < count; i++) {
      if (!canStep(state.board, state.pieces, id, dr, dc)) break;
      history.push({ board: clonePos(state.board), path: myPath.map((m) => ({ ...m })) });
      if (history.length > 400) history.shift();
      step(state.board, id, dr, dc);
      trackPath(myPath, { id, dr, dc });
      state.moves++;
      done++;
    }
    if (!done) { sfx.bad(); return; }
    if (opts.anim !== false) ui.anim = { id, r: from[id].r, c: from[id].c };
    sfx.slide();
    state.note = "";
    if (isWin(state.board, state.mode)) {
      state.winner = 1;
      sfx.win();
      try { navigator.vibrate && navigator.vibrate([60, 40, 80]); } catch { /* abaikan */ }
      if (!ui.cheated) {
        setBestForLevel(state.levelNum, state.moves);
        if (state.levelNum >= progress.unlocked) progress.unlocked = Math.min(state.levelNum + 1, CAMPAIGN_LEVELS + 9999);
        saveProgress();
      }
      if (state.levelNum === CAMPAIGN_LEVELS) state.note = "Campaign 100 level selesai! Level 101+ endless terbuka.";
    } else if (state.moves >= state.limit || allMoves(state.board, state.pieces).length === 0) {
      state.winner = 0;
      state.note = allMoves(state.board, state.pieces).length === 0 ? "Semua keping sudah tidak bisa digeser." : "Batas langkah habis.";
      sfx.lose();
    }
    publish();
  }

  /* Generasi bisa makan waktu (BFS) → layar tunggu dulu, token anti-balapan. */
  function loadLevel(levelNum, flash = "") {
    cancelDrag();
    const ln = Math.max(1, Math.floor(levelNum || 1));
    ui.levelNum = ln;
    const token = ++genToken;
    state = null;
    publish();
    setTimeout(() => {
      if (destroyed || token !== genToken) return;
      clockAt = freezeAt || Date.now();
      state = newState(ln, flash);
      publish();
    }, 20);
  }

  function newGame(mode = ui.mode, tier, idx, flash = "") {
    // Backward-compatible: if called as newGame(mode,tier,idx) from old paths, map to nearest campaign level; otherwise load current.
    if (typeof tier === "number" && typeof idx === "number") {
      // Find matching campaign level or load endless with those params.
      const match = LEVELS.find((l) => l.mode === mode && l.tier === tier && l.idx === idx);
      if (match) { loadLevel(match.id, flash); return; }
      // Fallback: load as endless-style by creating a synthetic endless level number not used; easier to just load current.
      ui.mode = MODES[mode] ? mode : ui.mode;
      ui.tier = tier; ui.idx = idx;
      const token = ++genToken;
      state = null;
      publish();
      setTimeout(() => {
        if (destroyed || token !== genToken) return;
        clockAt = freezeAt || Date.now();
        state = newState(ui.levelNum, flash);
        // Override with specific mode/tier/idx for compatibility
        const cfg = MODES[ui.mode].tiers[ui.tier];
        const g = generate(ui.mode, ui.tier, ui.idx);
        myPath = g.solution.map((m) => ({ ...m }));
        history = [];
        Object.keys(cheats).forEach((k) => { cheats[k] = false; });
        ui.cheated = false; ui.sel = defaultSel(ui.mode); ui.anim = null;
        state = {
          levelNum: ui.levelNum, mode: ui.mode, tier: ui.tier, idx: ui.idx, pieces: g.pieces,
          byId: Object.fromEntries(g.pieces.map((p) => [p.id, p])),
          start: g.start, board: clonePos(g.start), moves: 0, par: g.par,
          limit: g.par != null ? g.par + cfg.slack : cfg.band[0] * 2 + 20,
          winner: -1, round: (state?.round || 0) + 1, note: flash || "", endless: ui.levelNum > CAMPAIGN_LEVELS,
        };
        publish();
      }, 20);
      return;
    }
    loadLevel(ui.levelNum, typeof tier === "string" ? tier : flash);
  }

  function newRandomGame(mode = ui.mode, flash = "") {
    // Random endless level in chosen mode.
    const m = MODES[mode] ? mode : ui.mode;
    const k = CAMPAIGN_LEVELS + 1 + Math.floor(Math.random() * 200);
    const base = getEndlessLevel(k);
    // Force mode
    const tiers = MODES[m].tiers.length;
    const tier = Math.floor(Math.random() * tiers);
    const idx = Math.floor(Math.random() * MODES[m].counts[tier]);
    // Find or create a synthetic levelNum for endless; use k but override mode by loading directly
    cancelDrag();
    const token = ++genToken;
    ui.levelNum = k; ui.mode = m; ui.tier = tier; ui.idx = idx;
    state = null; publish();
    setTimeout(() => {
      if (destroyed || token !== genToken) return;
      clockAt = freezeAt || Date.now();
      const cfg = MODES[m].tiers[tier];
      const g = generate(m, tier, idx);
      myPath = g.solution.map((mv) => ({ ...mv }));
      history = [];
      Object.keys(cheats).forEach((ck) => { cheats[ck] = false; });
      ui.cheated = false; ui.sel = defaultSel(m); ui.anim = null;
      state = {
        levelNum: k, mode: m, tier, idx, pieces: g.pieces,
        byId: Object.fromEntries(g.pieces.map((p) => [p.id, p])),
        start: g.start, board: clonePos(g.start), moves: 0, par: g.par,
        limit: g.par != null ? g.par + cfg.slack : cfg.band[0] * 2 + 20,
        winner: -1, round: (state?.round || 0) + 1, note: flash || "Endless acak.", endless: true,
      };
      publish();
    }, 20);
  }

  function setMode(m, fromModal = false) {
    if (!MODES[m]) return;
    sfx.click();
    ui.mode = m;
    if (fromModal) toggleMode(false);
    // In campaign: jump to next unlocked level of that mode if exists, else endless random in that mode.
    const next = LEVELS.find((l) => l.mode === m && l.id >= 1 && l.id <= Math.max(progress.unlocked, 1));
    if (next) loadLevel(next.id);
    else newRandomGame(m);
  }
  function navPuzzle(d) {
    const target = ui.levelNum + d;
    if (target < 1) return;
    if (target > CAMPAIGN_LEVELS && target > progress.unlocked) return; // allow navigating into unlocked endless
    if (target <= CAMPAIGN_LEVELS || target <= progress.unlocked) {
      sfx.click();
      loadLevel(target);
    }
  }
  function randPuzzle() {
    sfx.click();
    newRandomGame(ui.mode);
  }
  function nextPuzzle() {
    sfx.click();
    const next = ui.levelNum + 1;
    loadLevel(next, next > CAMPAIGN_LEVELS ? "Endless mode!" : "");
  }

  function publish() { render(); }

  /* ----- kontrol pemain ----- */

  function selectPiece(id) {
    if (!state || isFrozen() || !state.byId[id]) return;
    if (ui.sel !== id) sfx.select();
    ui.sel = id;
    render();
  }

  function goto(r, c) {
    if (!state || isFrozen() || state.winner >= 0) return;
    const id = ui.sel;
    if (!state.byId[id]) return;
    const a = state.board[id];
    const spot = anchors(state.board, state.pieces, id).find((t) => t.r === r && t.c === c);
    if (!spot) return;
    const count = Math.abs(spot.r - a.r) + Math.abs(spot.c - a.c);
    applySteps(id, spot.dr, spot.dc, count);
  }

  /* ----- drag / seret ----- */

  let drag = null, suppressClick = false;

  function onPointerDown(e) {
    if (destroyed || drag || !state || isFrozen() || state.winner >= 0) return;
    if (e.button !== undefined && e.button !== 0) return;
    const el = e.target && e.target.closest ? e.target.closest("[data-piece]") : null;
    if (!el || !mainEl.contains(el)) return;
    const grid = mainEl.querySelector(".bs-grid");
    if (!grid) return;
    const id = el.dataset.piece;
    const a = state.board[id];
    const range = { up: 0, down: 0, left: 0, right: 0 };
    for (const t of anchors(state.board, state.pieces, id)) {
      if (t.dr === -1) range.up = Math.max(range.up, a.r - t.r);
      if (t.dr === 1) range.down = Math.max(range.down, t.r - a.r);
      if (t.dc === -1) range.left = Math.max(range.left, a.c - t.c);
      if (t.dc === 1) range.right = Math.max(range.right, t.c - a.c);
    }
    drag = { id, el, x: e.clientX, y: e.clientY, cell: grid.clientWidth / COLS, range, moved: false, ax: "x", ox: 0, oy: 0 };
    if (ui.sel !== id) sfx.select();
    ui.sel = id;
    mainEl.querySelectorAll(".bs-piece.is-sel").forEach((n) => n.classList.remove("is-sel"));
    mainEl.querySelectorAll(".bs-move").forEach((n) => { n.style.display = "none"; });
    el.classList.add("is-sel", "is-drag");
    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) drag.moved = true;
    drag.ax = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    drag.ox = 0; drag.oy = 0;
    if (drag.ax === "x") drag.ox = Math.max(-drag.range.left * drag.cell, Math.min(drag.range.right * drag.cell, dx));
    else drag.oy = Math.max(-drag.range.up * drag.cell, Math.min(drag.range.down * drag.cell, dy));
    drag.el.style.transform = `translate(${drag.ox}px,${drag.oy}px)`;
  }

  function onPointerUp(e) {
    if (!drag) return;
    const d = drag;
    cancelDrag();
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    if (e.type === "pointercancel" || !d.moved) { selectPiece(d.id); return; }
    const steps = Math.round((d.ax === "x" ? d.ox : d.oy) / d.cell);
    if (!steps) { selectPiece(d.id); return; }
    const dr = d.ax === "y" ? Math.sign(steps) : 0;
    const dc = d.ax === "x" ? Math.sign(steps) : 0;
    applySteps(d.id, dr, dc, Math.abs(steps), { anim: false });
  }

  function cancelDrag() {
    if (!drag) return;
    drag.el.classList.remove("is-drag");
    drag.el.style.transform = "";
    drag = null;
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerUp);
  }

  /* ----- cheat ----- */

  function hintMove() {
    if (!state || state.winner >= 0) return null;
    const m = myPath[0];
    return m && canStep(state.board, state.pieces, m.id, m.dr, m.dc) ? m : null;
  }

  function cheat(name) {
    if (!state) return;
    ui.cheated = true;
    if (name === "hint") cheats.hint = !cheats.hint;
    else if (name === "ghost") cheats.ghost = !cheats.ghost;
    else if (name === "auto") {
      const h = hintMove();
      if (h && canAct()) { ui.sel = h.id; applySteps(h.id, h.dr, h.dc, 1); return; }
    } else if (name === "undo") undoMove();
    else if (name === "limit") state.limit += 20;
    else if (name === "solve" && state.winner < 0) {
      const lay = randomLayout(isPro(state.mode) ? [2, 1, 0] : [2, 1, 2], true, Math.random, state.mode);
      state.board = lay ? lay.pos : clonePos(state.start);
      if (!lay) state.board = isPro(state.mode)
        ? { O1: { ...GOAL }, O2: { ...GOAL2 } }
        : { R: { ...GOAL } };
      state.winner = 1;
      sfx.win();
    }
    render();
  }

  function undoMove() {
    if (!state || state.winner >= 0 || !history.length) return;
    const h = history.pop();
    state.board = h.board;
    myPath = h.path;
    state.moves--;
    ui.anim = null;
    sfx.click();
  }

  function toggleSound() {
    soundOn = !soundOn;
    store.set("blockShiftSound", soundOn);
    if (soundOn) sfx.click();
    render();
  }

  /* ----- render ----- */

  function boardHTML(pos, pcs, opts = {}) {
    const { interactive = false, ghost = false, only = null, mini = false } = opts;
    const list = only ? pcs.filter((p) => only.includes(p.id)) : pcs;
    const grid = occupancy(pos, list);
    const slots = grid.map((row, r) => row.map((_, c) =>
      `<i class="bs-slot" style="--x:${c};--y:${r}"></i>`).join("")).join("");
    const goal = `<i class="bs-goalzone${interactive && state && state.winner === 1 ? " is-win" : ""}"></i>`;
    const ghosts = ghost ? targetIds(state ? state.mode : "classic").map((id) => {
      const g = isPro(state ? state.mode : "classic") && id === "O2" ? GOAL2 : GOAL;
      return `<i class="bs-ghost-red${id === "O1" || id === "O2" ? " is-bar" : ""}" style="--x:${g.c};--y:${g.r}"></i>`;
    }).join("") : "";
    const markHTML = (id, r, c, dr, dc, cls = "") => {
      const p = state.byId[id];
      const target = cls.includes("is-hint") ? "data-hintmove" : `data-goto="${r},${c}"`;
      return `<button class="bs-move${cls}" type="button" ${target} data-dir="${arrowOf(dr, dc)}" style="--x:${c};--y:${r};--w:${p.w};--h:${p.h}" aria-label="Geser ${arrowOf(dr, dc)}"></button>`;
    };
    const hint = interactive && cheats.hint ? hintMove() : null;
    const marks = interactive && canAct() && state.byId[ui.sel]
      ? anchors(pos, pcs, ui.sel).map((t) => markHTML(ui.sel, t.r, t.c, t.dr, t.dc)).join("")
      : "";
    const hintMark = hint && pos[hint.id]
      ? markHTML(hint.id, pos[hint.id].r + hint.dr, pos[hint.id].c + hint.dc, hint.dr, hint.dc, " is-hint")
      : "";
    const pieces = list.map((p) => {
      const a = pos[p.id];
      if (!a) return "";
      const cls = ["bs-piece", `bs-shape-${p.shape}`];
      let extra = "";
      if (interactive && ui.sel === p.id) cls.push("is-sel");
      if (hint && hint.id === p.id) cls.push("is-hint");
      if (interactive && state.winner === 1 && targetIds(state.mode).includes(p.id)) cls.push("is-win");
      if (interactive && ui.anim && ui.anim.id === p.id) {
        cls.push("is-moved");
        extra = `--fx:${(ui.anim.c - a.c) / p.w * 100}%;--fy:${(ui.anim.r - a.r) / p.h * 100}%;`;
      }
      const tag = interactive ? "button" : "span";
      return `<${tag} class="${cls.join(" ")}" ${interactive ? `type="button" data-piece="${p.id}" aria-label="${p.name}"` : ""} style="--x:${a.c};--y:${a.r};--w:${p.w};--h:${p.h};--c:${p.color};${extra}"><span class="bs-face"></span></${tag}>`;
    }).join("");
    return `<div class="bs-grid${mini ? " is-mini" : ""}"><div class="bs-pieces">${slots}${goal}${ghosts}${marks}${hintMark}${pieces}</div></div>`;
  }

  function renderSelectors() {
    const M = MODES[ui.mode] || MODES.classic;
    const ln = ui.levelNum || 1;
    const endless = ln > CAMPAIGN_LEVELS;
    root.querySelectorAll("[data-mode-pick]").forEach((b) => b.classList.toggle("is-on", b.dataset.modePick === ui.mode));
    puzzleEl.textContent = endless ? `E${ln - CAMPAIGN_LEVELS}` : `#${ln}`;
    const cleared = Math.max(0, Math.min(progress.unlocked - 1, CAMPAIGN_LEVELS));
    countEl.textContent = endless
      ? `${M.label} · Endless ${ln - CAMPAIGN_LEVELS} · Campaign ${cleared}/${CAMPAIGN_LEVELS}`
      : `${M.label} · Level ${ln}/${CAMPAIGN_LEVELS} · ✓${cleared}`;
    if (sndBtn) {
      sndBtn.classList.toggle("is-off", !soundOn);
      sndBtn.title = soundOn ? "Suara: ON (M)" : "Suara: OFF (M)";
    }
  }

  function renderCheats() {
    const on = (v) => (v ? "ON" : "OFF");
    cheatsGrid.innerHTML = `
      <button class="bs-btn" type="button" data-cheat="hint"><span>Petunjuk langkah</span><b>${on(cheats.hint)}</b></button>
      <button class="bs-btn" type="button" data-cheat="auto"><span>Jalankan langkah terbaik</span><b>1×</b></button>
      <button class="bs-btn" type="button" data-cheat="undo"><span>Urungkan langkah (Z)</span><b>${history.length}</b></button>
      <button class="bs-btn" type="button" data-cheat="ghost"><span>Bayangan oranye di target</span><b>${on(cheats.ghost)}</b></button>
      <button class="bs-btn" type="button" data-cheat="limit"><span>Tambah batas langkah</span><b>+20</b></button>
      <button class="bs-btn" type="button" data-cheat="solve"><span>Selesaikan sekarang</span><b>✓</b></button>`;
  }

  function syncOverlays() {
    const over = Boolean(state && state.winner >= 0);
    ov.mode.hidden = !modeOpen;
    ov.over.hidden = !over || helpOpen || cheatsOpen || paused || modeOpen;
    ov.pause.hidden = !paused || helpOpen || cheatsOpen || over || modeOpen;
    ov.cheat.hidden = !cheatsOpen || helpOpen || paused || modeOpen;
    ov.help.hidden = !helpOpen || modeOpen;
    const modeBtn = root.querySelector("[data-mode-open]");
    if (modeBtn) modeBtn.classList.toggle("on", modeOpen);
    const active = Object.keys(cheats).filter((k) => cheats[k]).length;
    if (cheatsBtn) {
      cheatsBtn.classList.toggle("on", cheatsOpen || active > 0);
      const label = cheatsBtn.querySelector(".bs-btn-label");
      if (label) label.textContent = active > 0 ? `Cheats ${active}` : "Cheats";
    }
    if (pauseBtn) {
      const label = pauseBtn.querySelector(".bs-btn-label");
      if (label) label.textContent = paused ? "Resume" : "Pause";
      pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
      pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
    }
  }

  function render() {
    if (destroyed) return;
    renderSelectors();
    if (!state) {
      hud.note.textContent = "Menyiapkan puzzle…";
      mainEl.innerHTML = '<p class="bs-wait">Menyiapkan puzzle…</p>';
      syncOverlays();
      return;
    }
    const over = state.winner >= 0, won = state.winner === 1;
    if (ui.round !== state.round) {
      ui.round = state.round;
      clockAt = freezeAt || Date.now();
    }
    if (!state.byId[ui.sel]) ui.sel = defaultSel(state.mode);
    if (won && ui.saved !== state.round) {
      ui.saved = state.round;
      if (!ui.cheated) {
        setBestForLevel(state.levelNum, state.moves);
        if (state.levelNum >= progress.unlocked) progress.unlocked = Math.min(state.levelNum + 1, CAMPAIGN_LEVELS + 9999);
        saveProgress();
        try { localStorage.setItem(META.bestKey, String(Math.max(0, progress.unlocked - 1))); } catch { /* abaikan */ }
      }
    }

    const dist = redDist(state.board, state.mode);
    const movable = new Set(allMoves(state.board, state.pieces).map((m) => m.id)).size;
    const levelLabel = state.levelNum > CAMPAIGN_LEVELS ? `Endless ${state.levelNum}` : `Lv ${state.levelNum}/${CAMPAIGN_LEVELS}`;
    if (hud.level) hud.level.textContent = levelLabel;
    hud.you.textContent = `${state.moves}/${state.limit}`;
    hud.par.textContent = state.par != null ? String(state.par) : "—";
    hud.dist.textContent = String(dist);
    hud.movable.textContent = String(movable);
    hud.best.textContent = bestForLevel(state.levelNum) ? String(bestForLevel(state.levelNum)) : "—";
    hud.time.textContent = fmt((freezeAt || Date.now()) - clockAt);

    let note = state.note || "";
    if (!over && !note) {
      const h = cheats.hint ? hintMove() : null;
      if (h) {
        const arrow = arrowOf(h.dr, h.dc);
        const word = h.dr === -1 ? "atas" : h.dr === 1 ? "bawah" : h.dc === -1 ? "kiri" : "kanan";
        note = `Petunjuk: geser ${state.byId[h.id].name} ke ${word} ${arrow}.`;
      } else note = isPro(state.mode)
        ? "Bawa 2 batang oranye mengisi zona keluar bawah-tengah."
        : "Bawa blok oranye ▼ ke pintu keluar bawah-tengah.";
    }
    if (over) note = (won ? "Target oranye sampai di pintu keluar!" : "Target oranye belum sampai keluar.") + (state.note ? ` ${state.note}` : "");
    hud.note.textContent = note;
    hud.note.title = note;

    mainEl.innerHTML = boardHTML(state.board, state.pieces, { interactive: true, ghost: cheats.ghost });
    ui.anim = null;
    const tPos = isPro(state.mode)
      ? { O1: { ...GOAL }, O2: { ...GOAL2 } }
      : { R: { ...GOAL } };
    targetEl.innerHTML = boardHTML(tPos, state.pieces, { only: targetIds(state.mode), mini: true });
    if (goalTextEl) goalTextEl.innerHTML = isPro(state.mode)
      ? 'Bawa <b class="bs-red">2 batang oranye 1×2</b> mengisi zona putus-putus bawah-tengah.'
      : 'Bawa <b class="bs-red">blok oranye 2×2</b> ke zona putus-putus bawah-tengah.';
    if (targetLegendEl) targetLegendEl.innerHTML = `<i style="background:#ff6b2c"></i>Target: ${isPro(state.mode) ? "2 batang oranye 1×2" : "blok oranye 2×2"}`;
    if (notchEl) notchEl.classList.toggle("is-win", won);

    if (over) {
      const ln = state.levelNum;
      const endless = ln > CAMPAIGN_LEVELS;
      const clearedCampaign = !endless && won && ln === CAMPAIGN_LEVELS;
      out.title.textContent = clearedCampaign ? "Campaign selesai!" : (won ? "Puzzle selesai!" : "Belum selesai");
      const levelTag = endless ? `Endless ${ln - CAMPAIGN_LEVELS}` : `Level ${ln}/${CAMPAIGN_LEVELS}`;
      out.sub.textContent = `${MODES[state.mode].label} · ${levelTag}` + (won && !ui.cheated ? " · progres tersimpan" : "") + (clearedCampaign ? " · 101+ endless terbuka" : "");
      out.moves.textContent = `${state.moves}/${state.limit}`;
      out.par.textContent = state.par != null ? String(state.par) : "—";
      out.best.textContent = bestForLevel(ln) ? String(bestForLevel(ln)) : "—";
      out.time.textContent = hud.time.textContent;
      const nextBtn = ov.over.querySelector("[data-next]");
      if (nextBtn) nextBtn.textContent = clearedCampaign ? "Mulai Endless ▶" : (endless ? "Endless berikutnya ▶" : "Level berikutnya ▶");
    }
    renderCheats();
    syncOverlays();
  }

  /* ----- pause-aware freezing ----- */

  function syncFreeze() {
    const next = isFrozen();
    if (next === Boolean(freezeAt)) return;
    if (next) freezeAt = Date.now();
    else { clockAt += Date.now() - freezeAt; freezeAt = 0; }
  }

  function toggleMode(on) {
    modeOpen = typeof on === "boolean" ? on : !modeOpen;
    if (modeOpen) { helpOpen = false; cheatsOpen = false; paused = false; cancelDrag(); }
    syncFreeze(); render();
  }
  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) { cheatsOpen = false; paused = false; modeOpen = false; }
    syncFreeze(); render();
  }
  function toggleCheats(on) {
    cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; paused = false; modeOpen = false; }
    syncFreeze(); render();
  }
  function togglePause(on) {
    paused = typeof on === "boolean" ? on : !paused;
    if (paused) { helpOpen = false; cheatsOpen = false; modeOpen = false; }
    syncFreeze(); render();
  }
  function restart() {
    if (modeOpen) toggleMode(false);
    else if (paused) togglePause(false);
    else if (cheatsOpen) toggleCheats(false);
    else if (helpOpen) toggleHelp(false);
    loadLevel(ui.levelNum);
  }

  /* ----- event ----- */

  function handleClick(event) {
    if (destroyed) return;
    const t = event.target;
    if (!t || !t.closest) return;
    if (t.closest("[data-exit]")) { onExit(); return; }
    if (t.closest("[data-snd]")) { toggleSound(); return; }
    if (t.closest("[data-mode-open]")) { toggleMode(); return; }
    const mp = t.closest("[data-mode-pick]");
    if (mp) { setMode(mp.dataset.modePick, true); return; }
    const nv = t.closest("[data-nav]");
    if (nv) { navPuzzle(Number(nv.dataset.nav)); return; }
    if (t.closest("[data-rand]")) { randPuzzle(); return; }
    if (t.closest("[data-next]")) { nextPuzzle(); return; }
    if (t.closest("[data-replay]")) { loadLevel(ui.levelNum); return; }
    if (t.closest("[data-help]")) { toggleHelp(); return; }
    if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
    if (t.closest("[data-cheats]")) { toggleCheats(); return; }
    if (t.closest("[data-cheats-close]") || t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
    if (t.closest("[data-pause]")) { togglePause(); return; }
    if (t.closest("[data-resume]")) { togglePause(false); return; }
    if (t.closest("[data-restart]") || t.closest("[data-new]")) { restart(); return; }
    const ch = t.closest("[data-cheat]");
    if (ch) { cheat(ch.dataset.cheat); return; }
    if (t.closest("[data-hintmove]")) {
      const h = hintMove();
      if (h) { ui.sel = h.id; applySteps(h.id, h.dr, h.dc, 1); }
      return;
    }
    const dest = t.closest("[data-goto]");
    if (dest) { const [r, c] = dest.dataset.goto.split(",").map(Number); goto(r, c); return; }
    const piece = t.closest("[data-piece]");
    if (piece) {
      if (suppressClick) return;
      selectPiece(piece.dataset.piece);
    }
  }

  function handleContext(event) {
    if (event.target && event.target.closest && event.target.closest(".bs-grid")) event.preventDefault();
  }

  function handleKey(event) {
    if (destroyed || !root.isConnected) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const t = event.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    const code = event.code, k = (event.key || "").toLowerCase();

    if (modeOpen) {
      if (code === "Escape") { toggleMode(false); event.preventDefault(); }
      return;
    }
    if (code === "KeyH") { toggleHelp(); event.preventDefault(); return; }
    if (helpOpen) {
      if (code === "Escape" || code === "Enter" || code === "KeyP") { toggleHelp(false); event.preventDefault(); }
      return;
    }
    if (code === "KeyC") { toggleCheats(); event.preventDefault(); return; }
    if (cheatsOpen) {
      if (k === "z") { cheat("undo"); event.preventDefault(); return; }
      if (code === "Escape" || code === "Enter" || code === "KeyP") { toggleCheats(false); event.preventDefault(); }
      return;
    }
    if (code === "KeyP") { togglePause(); event.preventDefault(); return; }
    if (code === "Escape") { if (paused) togglePause(false); event.preventDefault(); return; }
    if (code === "KeyM") { toggleSound(); event.preventDefault(); return; }
    if (code === "KeyL") { toggleMode(); event.preventDefault(); return; }
    if (code === "KeyR") { restart(); event.preventDefault(); return; }
    if (code === "BracketLeft") { navPuzzle(-1); event.preventDefault(); return; }
    if (code === "BracketRight") { navPuzzle(1); event.preventDefault(); return; }
    if (isFrozen()) return;
    if (state && state.winner >= 0) {
      if (code === "Enter" || k === "n") { nextPuzzle(); event.preventDefault(); }
      return;
    }
    if (k === "z") { cheat("undo"); event.preventDefault(); return; }
  }

  root.addEventListener("click", handleClick);
  root.addEventListener("pointerdown", onPointerDown);
  root.addEventListener("contextmenu", handleContext);
  document.addEventListener("keydown", handleKey);

  tickTimer = setInterval(() => {
    if (destroyed || !state || isFrozen()) return;
    hud.time.textContent = fmt((freezeAt || Date.now()) - clockAt);
  }, 500);

  modeOpen = false;
  syncFreeze();
  loadLevel(ui.levelNum);

  return {
    destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"block-shift"));
      destroyed = true;
      genToken++;
      cancelDrag();
      clearInterval(tickTimer);
      root.removeEventListener("click", handleClick);
      root.removeEventListener("pointerdown", onPointerDown);
      root.removeEventListener("contextmenu", handleContext);
      document.removeEventListener("keydown", handleKey);
      root.classList.remove("bs-app");
      try { actx && actx.close(); } catch { /* abaikan */ }
    },
  };
}