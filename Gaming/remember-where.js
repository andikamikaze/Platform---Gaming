/* ==== GAME: remember-where.js ==== */
/*
  Remember Where — puzzle memori posisi + mekanik drop objek.
  - Fase "hafalkan": K bentuk unik muncul di sel acak selama (2000 + 400*K) ms.
  - Fase "letakkan": bentuk pindah ke baki (urutan acak). Seret / pilih lalu
    letakkan tiap bentuk ke sel asalnya. Benar +10, salah -1 nyawa (3 nyawa
    untuk seluruh game). 100 level handcrafted, 101+ endless generator.
    Level 1-100: kurva 3x3→5x5, 2-6 bentuk. Level 101+: 5x5/6x6 endless.
  - Mode: solo, vs bot (giliran bergantian, pembuka ronde diacak),
    2 pemain online (posisi P1/P2 diacak, host-authoritative).
  - Level selalu solvable: bentuk unik + sel unik + validator + fallback.
  - Cheat overlay (lokal), pad virtual (mobile), keyboard + drag&drop (desktop).
  - Setelah menyimpan file ini, jalankan: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- remember-where (.rw-) ---- */
.rw{--rw-bg:#fafaf9;--rw-card:#fff;--rw-line:#e7e5e4;--rw-ink:#1c1917;--rw-mut:#78716c;--rw-acc:#e11d48;--rw-ok:#059669;--rw-bad:#dc2626;--rw-p1:#4f46e5;--rw-p2:#e11d48}
.rw.game-fill > .rw-panel[data-board]{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;flex:1 1 auto;min-height:420px;aspect-ratio:auto;padding:64px 12px 16px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);overflow:hidden}
.rw.game-fill > .rw-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(72dvh,640px)}
.rw-timer{width:min(100%,320px);height:8px;border-radius:999px;background:color-mix(in srgb,var(--gui-line) 70%,transparent);overflow:hidden;flex:none}
.rw-timer.rw-off{visibility:hidden}
.rw-timer-fill{height:100%;width:100%;background:var(--rw-acc);border-radius:999px;transition:width .08s linear}
.rw-grid{display:grid;grid-template-columns:repeat(var(--rw-cols,4),1fr);gap:8px;width:min(100%,calc(var(--rw-cols,4)*76px))}
.rw-cell{position:relative;aspect-ratio:1/1;padding:0;border-radius:12px;background:var(--rw-card,#fff);border:1px solid var(--rw-line,#e7e5e4);display:grid;place-items:center;cursor:pointer;transition:border-color .15s,background .15s,box-shadow .15s;touch-action:manipulation;color:var(--rw-ink,#1c1917)}
.rw-cell:hover{border-color:#d6d3d1;box-shadow:0 1px 4px #0000000d}
.rw-cell svg{width:62%;height:62%;pointer-events:none}
.rw-cell.rw-cursor{outline:2px dashed var(--rw-acc);outline-offset:2px}
.rw-cell.rw-found{background:#ecfdf5;border-color:#a7f3d0}
.rw-cell.rw-found::after{content:"";position:absolute;top:6px;right:6px;width:7px;height:7px;border-radius:50%;background:var(--rw-ok)}
.rw-cell[data-seat="0"]::after{background:var(--rw-p1)}
.rw-cell[data-seat="1"]::after{background:var(--rw-p2)}
.rw-cell.rw-ghost{border-style:dashed;border-color:#fda4af}
.rw-cell.rw-ghost svg{opacity:.3}
.rw-cell.rw-reveal{border-style:dashed}
.rw-cell.rw-reveal svg{opacity:.45}
.rw-cell.rw-over{border-color:var(--rw-acc);box-shadow:0 0 0 3px #e11d4822}
.rw-cell.rw-miss{animation:rw-shake .45s;background:#fef2f2;border-color:#fecaca}
.rw-cell.rw-pop svg{animation:rw-pop .4s}
.rw-grid.rw-flash{animation:rw-flash .7s;border-radius:14px}
.rw-tray-wrap{width:100%;display:flex;justify-content:center;min-height:60px}
.rw-tray{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-content:center}
.rw-tray.rw-dim{opacity:.45;pointer-events:none}
.rw-tray.rw-pulse{animation:rw-pulse .5s}
.rw-tray-hint{font-size:12px;color:var(--rw-mut);align-self:center;text-align:center;padding:8px;line-height:1.5}
.rw-obj{position:relative;width:56px;height:56px;padding:0;border-radius:12px;border:1px solid var(--rw-line,#e7e5e4);background:var(--rw-card,#fff);display:grid;place-items:center;cursor:pointer;transition:border-color .15s,box-shadow .15s,transform .12s;touch-action:manipulation;color:var(--rw-ink,#1c1917)}
.rw-obj:hover{border-color:#d6d3d1;box-shadow:0 1px 4px #0000000d}
.rw-obj.rw-sel{border-color:var(--rw-acc);box-shadow:0 0 0 3px #e11d4822}
.rw-obj.rw-dragging{opacity:.45}
.rw-obj svg{width:60%;height:60%;pointer-events:none}
.rw-key{position:absolute;top:3px;left:5px;font-size:9.5px;font-weight:700;color:var(--rw-mut);line-height:1}
.rw-keys-table{width:100%;border-collapse:collapse;font-size:12.5px}
.rw-keys-table td{padding:4px 6px;border-bottom:1px solid var(--rw-line);vertical-align:top;color:var(--rw-mut)}
.rw-keys-table td:first-child{white-space:nowrap;font-weight:700;color:var(--rw-ink)}
.rw-hintline{margin-top:10px;font-size:11.5px;color:var(--rw-mut);text-align:center;line-height:1.6}
.rw-hint-touch{display:none}
.rw-toast{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);padding:8px 14px;border-radius:999px;background:rgba(28,25,23,.88);color:#fff;font:600 12px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;opacity:0;pointer-events:none;z-index:2;max-width:min(92%,420px);text-align:center}
.rw-toast.rw-show{animation:rw-toast 2.2s ease forwards}
.rw-stat{gap:4px}
.rw-stat.rw-active{border-color:var(--gui-accent);color:var(--gui-accent)}
.rw-lives{display:inline-flex;gap:2px;align-items:center;vertical-align:middle}
.rw-badge{border-color:var(--gui-amber);color:var(--gui-amber);font-weight:800}
.rw-scroll{max-height:min(56vh,420px);overflow:auto;padding-right:2px}
.rw-howto{margin:12px 0 0;padding:0;list-style:none;display:grid;gap:8px}
.rw-howto li{display:flex;gap:10px;align-items:flex-start;font:600 12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.rw-howto b{display:inline-grid;place-items:center;flex:none;width:22px;height:22px;border-radius:999px;background:var(--gui-accent-soft);color:var(--gui-accent);font-size:11px}
.rw-ov-title{margin:0;font-size:18px;font-weight:700;color:var(--gui-ink)}
.rw-ov-title.rw-win{color:var(--gui-green)}
.rw-ov-title.rw-lose{color:var(--gui-red)}
.rw-ov-sub{margin:10px 0 0;font:600 12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.rw-panel .gui-board-top{z-index:3}
.rw-panel .gui-ov{z-index:4}
.rw .gui-pad.custom-pad{display:none;flex-direction:column;gap:10px;margin-top:10px;padding:10px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);user-select:none}
.rw .gui-pad.custom-pad:not([hidden]){display:flex}
.rw-dpad{display:grid;grid-template-columns:repeat(3,52px);grid-template-rows:repeat(3,48px);gap:6px;justify-content:center}
.rw-pad{display:grid;place-items:center;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);cursor:pointer;touch-action:none}
.rw-pad:active{background:var(--gui-accent-soft);border-color:var(--gui-accent);color:var(--gui-accent)}
.rw-pad svg{width:20px;height:20px;display:block}
.rw-pad-up{grid-area:1/2}.rw-pad-left{grid-area:2/1}.rw-pad-right{grid-area:2/3}.rw-pad-down{grid-area:3/2}
.rw-vactions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.rw-btn{min-height:44px;padding:8px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;touch-action:manipulation}
.rw-btn:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.rw-btn.rw-primary{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.rw-btn.rw-primary:hover{color:var(--gui-on-primary);opacity:.92}
.rw-btn:disabled,.rw-pad:disabled{opacity:.45;cursor:not-allowed}
@media (pointer:coarse){
.rw-hint-desktop{display:none}
.rw-hint-touch{display:block}
.rw .gui-pad.custom-pad:not([hidden]){display:flex}
}
@media (max-width:640px){
.rw.game-fill > .rw-panel[data-board]{padding:58px 8px 12px;min-height:380px}
.rw-grid{gap:6px}
.rw-obj{width:52px;height:52px}
.rw-vactions{grid-template-columns:1fr}
.rw-dpad{grid-template-columns:repeat(3,48px);grid-template-rows:repeat(3,44px)}
}
@keyframes rw-pop{0%{transform:scale(.5)}60%{transform:scale(1.12)}100%{transform:scale(1)}}
@keyframes rw-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-5px)}40%{transform:translateX(5px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}
@keyframes rw-flash{30%{box-shadow:0 0 0 6px #05966922}}
@keyframes rw-toast{0%{opacity:0;transform:translate(-50%,-6px)}12%,80%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,-4px)}}
@keyframes rw-pulse{30%{transform:scale(1.04)}}
.rw :where(svg,canvas,img){max-width:100%;height:auto}
`;


const PROGRESS_KEY = "rememberWhereCampaign_v1";
const LEGACY_PROGRESS_KEY = "rememberWhereBest";

export const META = {
    id: "remember-where", // harus sama dengan nama file tanpa .js
    name: "Remember Where",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Hafalkan posisi bentuk, lalu seret & letakkan tiap bentuk kembali ke sel asalnya. 100 level handcrafted + endless 101+. Solo, vs bot, atau 2 pemain.",
    art:
        '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="4" y="4" width="40" height="40" rx="4" stroke-opacity=".4" stroke-width="2"/>' +
        '<path d="M17.33 4v40M30.66 4v40M4 24h40" stroke-opacity=".22" stroke-width="1.6"/>' +
        '<circle cx="10.66" cy="14" r="4.4" fill="#ef4444" stroke="none"/>' +
        '<rect x="19.6" y="9.6" width="8.8" height="8.8" rx="1.6" fill="#f59e0b" stroke="none"/>' +
        '<polygon points="37.33,9.6 42.2,18.4 32.5,18.4" fill="#10b981" stroke="none"/>' +
        '<path d="M24 28v8m0 0l-3.2-3.2M24 36l3.2-3.2" stroke="currentColor" stroke-width="2.4"/>' +
        '<text x="10.66" y="37.4" font-size="9" font-family="inherit" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">?</text>' +
        '<text x="37.33" y="37.4" font-size="9" font-family="inherit" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">?</text>' +
        "</svg>",
    bg: ["#ffe4e6", "#fecdd3"],
    bestKey: PROGRESS_KEY,
};

/* ================= pure helpers (module scope) ================= */

const SHAPES = ["circle", "square", "triangle", "diamond", "hexagon", "ring"];
const COLORS = ["#f87171", "#fbbf24", "#34d399", "#38bdf8", "#a78bfa", "#f472b6"];
const PREDEFINED_LEVELS = 100;

/* 100 handcrafted predefined levels (static, same file). Shape: { grid, objects:[{shape,cell}], tray } */
const LEVELS = [
    /* 1-10: 3x3/4x4 intro, 2-3 shapes */
    { grid: 3, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 4 }], tray: ["square", "circle"] },
    { grid: 3, objects: [{ shape: "triangle", cell: 2 }, { shape: "diamond", cell: 6 }], tray: ["diamond", "triangle"] },
    { grid: 3, objects: [{ shape: "circle", cell: 8 }, { shape: "hexagon", cell: 1 }, { shape: "square", cell: 3 }], tray: ["hexagon", "circle", "square"] },
    { grid: 3, objects: [{ shape: "ring", cell: 4 }, { shape: "triangle", cell: 0 }, { shape: "diamond", cell: 7 }], tray: ["triangle", "ring", "diamond"] },
    { grid: 4, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 5 }, { shape: "triangle", cell: 15 }], tray: ["triangle", "circle", "square"] },
    { grid: 4, objects: [{ shape: "diamond", cell: 3 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 12 }], tray: ["ring", "hexagon", "diamond"] },
    { grid: 4, objects: [{ shape: "circle", cell: 1 }, { shape: "square", cell: 7 }, { shape: "triangle", cell: 8 }, { shape: "diamond", cell: 14 }], tray: ["diamond", "triangle", "square", "circle"] },
    { grid: 4, objects: [{ shape: "hexagon", cell: 2 }, { shape: "ring", cell: 4 }, { shape: "circle", cell: 11 }, { shape: "square", cell: 13 }], tray: ["circle", "ring", "hexagon", "square"] },
    { grid: 4, objects: [{ shape: "triangle", cell: 0 }, { shape: "diamond", cell: 5 }, { shape: "hexagon", cell: 10 }, { shape: "ring", cell: 15 }], tray: ["hexagon", "ring", "triangle", "diamond"] },
    { grid: 4, objects: [{ shape: "circle", cell: 3 }, { shape: "square", cell: 6 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 12 }], tray: ["square", "diamond", "circle", "triangle"] },
    /* 11-25: 4x4, 3-5 shapes, varied placements */
    { grid: 4, objects: [{ shape: "ring", cell: 1 }, { shape: "hexagon", cell: 7 }, { shape: "circle", cell: 8 }], tray: ["circle", "hexagon", "ring"] },
    { grid: 4, objects: [{ shape: "square", cell: 2 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 13 }, { shape: "ring", cell: 4 }], tray: ["ring", "diamond", "square", "triangle"] },
    { grid: 4, objects: [{ shape: "circle", cell: 15 }, { shape: "hexagon", cell: 0 }, { shape: "square", cell: 10 }, { shape: "triangle", cell: 5 }], tray: ["triangle", "hexagon", "circle", "square"] },
    { grid: 4, objects: [{ shape: "diamond", cell: 6 }, { shape: "ring", cell: 1 }, { shape: "circle", cell: 11 }, { shape: "hexagon", cell: 12 }], tray: ["circle", "diamond", "ring", "hexagon"] },
    { grid: 4, objects: [{ shape: "square", cell: 3 }, { shape: "triangle", cell: 4 }, { shape: "diamond", cell: 14 }, { shape: "ring", cell: 9 }], tray: ["triangle", "ring", "square", "diamond"] },
    { grid: 4, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 2 }, { shape: "triangle", cell: 7 }, { shape: "diamond", cell: 8 }, { shape: "hexagon", cell: 13 }], tray: ["hexagon", "triangle", "circle", "diamond", "square"] },
    { grid: 4, objects: [{ shape: "ring", cell: 5 }, { shape: "circle", cell: 1 }, { shape: "square", cell: 10 }, { shape: "triangle", cell: 12 }, { shape: "diamond", cell: 15 }], tray: ["diamond", "square", "ring", "circle", "triangle"] },
    { grid: 4, objects: [{ shape: "hexagon", cell: 3 }, { shape: "ring", cell: 6 }, { shape: "circle", cell: 9 }, { shape: "square", cell: 11 }, { shape: "triangle", cell: 14 }], tray: ["circle", "triangle", "hexagon", "square", "ring"] },
    { grid: 4, objects: [{ shape: "diamond", cell: 0 }, { shape: "hexagon", cell: 4 }, { shape: "ring", cell: 7 }, { shape: "circle", cell: 10 }, { shape: "square", cell: 15 }], tray: ["ring", "square", "diamond", "circle", "hexagon"] },
    { grid: 4, objects: [{ shape: "triangle", cell: 2 }, { shape: "diamond", cell: 5 }, { shape: "hexagon", cell: 8 }, { shape: "ring", cell: 11 }, { shape: "circle", cell: 13 }], tray: ["circle", "hexagon", "triangle", "ring", "diamond"] },
    { grid: 4, objects: [{ shape: "square", cell: 1 }, { shape: "triangle", cell: 6 }, { shape: "diamond", cell: 9 }, { shape: "hexagon", cell: 12 }, { shape: "ring", cell: 14 }], tray: ["hexagon", "ring", "square", "diamond", "triangle"] },
    { grid: 4, objects: [{ shape: "circle", cell: 4 }, { shape: "square", cell: 3 }, { shape: "triangle", cell: 11 }, { shape: "diamond", cell: 13 }, { shape: "hexagon", cell: 6 }], tray: ["triangle", "circle", "hexagon", "square", "diamond"] },
    { grid: 4, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 7 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 10 }, { shape: "diamond", cell: 15 }], tray: ["square", "ring", "diamond", "triangle", "circle"] },
    { grid: 4, objects: [{ shape: "hexagon", cell: 1 }, { shape: "ring", cell: 2 }, { shape: "circle", cell: 5 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 14 }], tray: ["triangle", "circle", "ring", "hexagon", "square"] },
    { grid: 4, objects: [{ shape: "diamond", cell: 3 }, { shape: "hexagon", cell: 4 }, { shape: "ring", cell: 9 }, { shape: "circle", cell: 6 }, { shape: "square", cell: 13 }], tray: ["circle", "square", "hexagon", "diamond", "ring"] },
    /* 26-45: 4x4/5x5, 4-6 shapes, harder spacing */
    { grid: 4, objects: [{ shape: "triangle", cell: 0 }, { shape: "diamond", cell: 3 }, { shape: "hexagon", cell: 12 }, { shape: "ring", cell: 15 }, { shape: "circle", cell: 5 }, { shape: "square", cell: 10 }], tray: ["square", "ring", "circle", "hexagon", "triangle", "diamond"] },
    { grid: 4, objects: [{ shape: "circle", cell: 1 }, { shape: "square", cell: 4 }, { shape: "triangle", cell: 6 }, { shape: "diamond", cell: 9 }, { shape: "hexagon", cell: 11 }, { shape: "ring", cell: 14 }], tray: ["hexagon", "circle", "ring", "triangle", "square", "diamond"] },
    { grid: 4, objects: [{ shape: "ring", cell: 2 }, { shape: "circle", cell: 7 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 13 }, { shape: "diamond", cell: 11 }, { shape: "hexagon", cell: 4 }], tray: ["triangle", "hexagon", "ring", "square", "diamond", "circle"] },
    { grid: 4, objects: [{ shape: "diamond", cell: 0 }, { shape: "hexagon", cell: 5 }, { shape: "ring", cell: 10 }, { shape: "circle", cell: 15 }, { shape: "square", cell: 3 }, { shape: "triangle", cell: 12 }], tray: ["circle", "triangle", "diamond", "ring", "hexagon", "square"] },
    { grid: 4, objects: [{ shape: "square", cell: 6 }, { shape: "triangle", cell: 1 }, { shape: "diamond", cell: 8 }, { shape: "hexagon", cell: 15 }, { shape: "ring", cell: 3 }, { shape: "circle", cell: 10 }], tray: ["ring", "diamond", "square", "circle", "hexagon", "triangle"] },
    { grid: 5, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 6 }, { shape: "triangle", cell: 12 }, { shape: "diamond", cell: 18 }], tray: ["diamond", "square", "circle", "triangle"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 4 }, { shape: "ring", cell: 8 }, { shape: "circle", cell: 16 }, { shape: "square", cell: 20 }], tray: ["circle", "ring", "hexagon", "square"] },
    { grid: 5, objects: [{ shape: "triangle", cell: 2 }, { shape: "diamond", cell: 10 }, { shape: "hexagon", cell: 14 }, { shape: "ring", cell: 22 }], tray: ["hexagon", "triangle", "ring", "diamond"] },
    { grid: 5, objects: [{ shape: "circle", cell: 1 }, { shape: "square", cell: 7 }, { shape: "triangle", cell: 13 }, { shape: "diamond", cell: 19 }, { shape: "hexagon", cell: 23 }], tray: ["triangle", "hexagon", "circle", "diamond", "square"] },
    { grid: 5, objects: [{ shape: "ring", cell: 3 }, { shape: "circle", cell: 9 }, { shape: "square", cell: 11 }, { shape: "triangle", cell: 17 }, { shape: "diamond", cell: 21 }], tray: ["diamond", "circle", "ring", "square", "triangle"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 0 }, { shape: "ring", cell: 5 }, { shape: "circle", cell: 12 }, { shape: "square", cell: 18 }, { shape: "triangle", cell: 24 }], tray: ["square", "triangle", "hexagon", "circle", "ring"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 4 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 13 }, { shape: "circle", cell: 20 }, { shape: "square", cell: 22 }], tray: ["ring", "square", "diamond", "hexagon", "circle"] },
    { grid: 5, objects: [{ shape: "triangle", cell: 1 }, { shape: "diamond", cell: 8 }, { shape: "hexagon", cell: 15 }, { shape: "ring", cell: 16 }, { shape: "circle", cell: 24 }], tray: ["circle", "hexagon", "triangle", "ring", "diamond"] },
    { grid: 5, objects: [{ shape: "square", cell: 2 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 10 }, { shape: "hexagon", cell: 17 }, { shape: "ring", cell: 23 }], tray: ["hexagon", "ring", "square", "diamond", "triangle"] },
    { grid: 5, objects: [{ shape: "circle", cell: 3 }, { shape: "square", cell: 7 }, { shape: "triangle", cell: 11 }, { shape: "diamond", cell: 19 }, { shape: "hexagon", cell: 21 }], tray: ["triangle", "diamond", "circle", "hexagon", "square"] },
    { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 8 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 16 }, { shape: "diamond", cell: 24 }], tray: ["diamond", "triangle", "ring", "circle", "square"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 4 }, { shape: "ring", cell: 6 }, { shape: "circle", cell: 18 }, { shape: "square", cell: 20 }, { shape: "triangle", cell: 22 }], tray: ["circle", "hexagon", "triangle", "ring", "square"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 1 }, { shape: "hexagon", cell: 9 }, { shape: "ring", cell: 13 }, { shape: "circle", cell: 17 }, { shape: "square", cell: 21 }, { shape: "triangle", cell: 5 }], tray: ["triangle", "circle", "ring", "diamond", "hexagon", "square"] },
    { grid: 5, objects: [{ shape: "circle", cell: 2 }, { shape: "square", cell: 10 }, { shape: "triangle", cell: 14 }, { shape: "diamond", cell: 18 }, { shape: "hexagon", cell: 22 }, { shape: "ring", cell: 6 }], tray: ["hexagon", "ring", "diamond", "square", "circle", "triangle"] },
    { grid: 5, objects: [{ shape: "ring", cell: 3 }, { shape: "circle", cell: 7 }, { shape: "square", cell: 11 }, { shape: "triangle", cell: 15 }, { shape: "diamond", cell: 23 }, { shape: "hexagon", cell: 19 }], tray: ["diamond", "hexagon", "triangle", "ring", "circle", "square"] },
    /* 46-70: 5x5, 5-6 shapes, increasing challenge */
    { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 4 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 20 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 8 }], tray: ["hexagon", "diamond", "ring", "square", "triangle", "circle"] },
    { grid: 5, objects: [{ shape: "circle", cell: 1 }, { shape: "square", cell: 5 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 13 }, { shape: "hexagon", cell: 17 }, { shape: "ring", cell: 21 }], tray: ["ring", "triangle", "circle", "hexagon", "square", "diamond"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 2 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 10 }, { shape: "circle", cell: 14 }, { shape: "square", cell: 18 }, { shape: "triangle", cell: 22 }], tray: ["circle", "diamond", "triangle", "ring", "hexagon", "square"] },
    { grid: 5, objects: [{ shape: "square", cell: 3 }, { shape: "triangle", cell: 7 }, { shape: "diamond", cell: 11 }, { shape: "hexagon", cell: 15 }, { shape: "ring", cell: 19 }, { shape: "circle", cell: 23 }], tray: ["hexagon", "circle", "square", "ring", "triangle", "diamond"] },
    { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 6 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 18 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 16 }], tray: ["diamond", "hexagon", "triangle", "circle", "ring", "square"] },
    { grid: 5, objects: [{ shape: "circle", cell: 4 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 12 }, { shape: "diamond", cell: 16 }, { shape: "hexagon", cell: 20 }, { shape: "ring", cell: 10 }], tray: ["ring", "square", "hexagon", "diamond", "circle", "triangle"] },
    { grid: 5, objects: [{ shape: "triangle", cell: 0 }, { shape: "diamond", cell: 2 }, { shape: "hexagon", cell: 14 }, { shape: "ring", cell: 22 }, { shape: "circle", cell: 11 }, { shape: "square", cell: 13 }], tray: ["circle", "ring", "square", "triangle", "hexagon", "diamond"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 1 }, { shape: "ring", cell: 3 }, { shape: "circle", cell: 15 }, { shape: "square", cell: 21 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 17 }], tray: ["triangle", "hexagon", "diamond", "circle", "ring", "square"] },
    { grid: 5, objects: [{ shape: "square", cell: 5 }, { shape: "triangle", cell: 7 }, { shape: "diamond", cell: 19 }, { shape: "hexagon", cell: 23 }, { shape: "ring", cell: 11 }, { shape: "circle", cell: 13 }], tray: ["ring", "diamond", "hexagon", "square", "circle", "triangle"] },
    { grid: 5, objects: [{ shape: "circle", cell: 6 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 16 }, { shape: "diamond", cell: 18 }, { shape: "hexagon", cell: 2 }, { shape: "ring", cell: 22 }], tray: ["hexagon", "circle", "ring", "triangle", "square", "diamond"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 0 }, { shape: "hexagon", cell: 4 }, { shape: "ring", cell: 20 }, { shape: "circle", cell: 24 }, { shape: "square", cell: 7 }, { shape: "triangle", cell: 17 }], tray: ["square", "ring", "diamond", "triangle", "hexagon", "circle"] },
    { grid: 5, objects: [{ shape: "ring", cell: 1 }, { shape: "circle", cell: 9 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 15 }, { shape: "diamond", cell: 23 }, { shape: "hexagon", cell: 19 }], tray: ["triangle", "hexagon", "ring", "circle", "diamond", "square"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 3 }, { shape: "ring", cell: 5 }, { shape: "circle", cell: 11 }, { shape: "square", cell: 13 }, { shape: "triangle", cell: 21 }, { shape: "diamond", cell: 17 }], tray: ["circle", "diamond", "square", "hexagon", "ring", "triangle"] },
    { grid: 5, objects: [{ shape: "triangle", cell: 2 }, { shape: "diamond", cell: 6 }, { shape: "hexagon", cell: 10 }, { shape: "ring", cell: 14 }, { shape: "circle", cell: 18 }, { shape: "square", cell: 22 }], tray: ["ring", "square", "triangle", "circle", "hexagon", "diamond"] },
    { grid: 5, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 16 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 4 }, { shape: "ring", cell: 20 }], tray: ["diamond", "ring", "hexagon", "circle", "triangle", "square"] },
    { grid: 5, objects: [{ shape: "square", cell: 1 }, { shape: "triangle", cell: 7 }, { shape: "diamond", cell: 13 }, { shape: "hexagon", cell: 19 }, { shape: "ring", cell: 3 }, { shape: "circle", cell: 21 }], tray: ["circle", "hexagon", "ring", "square", "diamond", "triangle"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 4 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 18 }, { shape: "circle", cell: 22 }, { shape: "square", cell: 2 }, { shape: "triangle", cell: 14 }], tray: ["triangle", "circle", "diamond", "hexagon", "square", "ring"] },
    { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 2 }, { shape: "square", cell: 10 }, { shape: "triangle", cell: 14 }, { shape: "diamond", cell: 22 }, { shape: "hexagon", cell: 24 }], tray: ["hexagon", "triangle", "ring", "square", "circle", "diamond"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 5 }, { shape: "ring", cell: 9 }, { shape: "circle", cell: 15 }, { shape: "square", cell: 19 }, { shape: "triangle", cell: 1 }, { shape: "diamond", cell: 23 }], tray: ["diamond", "circle", "hexagon", "ring", "square", "triangle"] },
    { grid: 5, objects: [{ shape: "triangle", cell: 3 }, { shape: "diamond", cell: 7 }, { shape: "hexagon", cell: 11 }, { shape: "ring", cell: 13 }, { shape: "circle", cell: 17 }, { shape: "square", cell: 21 }], tray: ["square", "ring", "triangle", "hexagon", "diamond", "circle"] },
    { grid: 5, objects: [{ shape: "circle", cell: 4 }, { shape: "square", cell: 6 }, { shape: "triangle", cell: 8 }, { shape: "diamond", cell: 16 }, { shape: "hexagon", cell: 18 }, { shape: "ring", cell: 20 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
    { grid: 5, objects: [{ shape: "square", cell: 0 }, { shape: "triangle", cell: 12 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 2 }, { shape: "ring", cell: 10 }, { shape: "circle", cell: 14 }], tray: ["circle", "diamond", "ring", "hexagon", "triangle", "square"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 1 }, { shape: "hexagon", cell: 23 }, { shape: "ring", cell: 5 }, { shape: "circle", cell: 19 }, { shape: "square", cell: 7 }, { shape: "triangle", cell: 17 }], tray: ["triangle", "square", "circle", "ring", "hexagon", "diamond"] },
    { grid: 5, objects: [{ shape: "ring", cell: 2 }, { shape: "circle", cell: 22 }, { shape: "square", cell: 6 }, { shape: "triangle", cell: 18 }, { shape: "diamond", cell: 10 }, { shape: "hexagon", cell: 14 }], tray: ["hexagon", "diamond", "triangle", "square", "circle", "ring"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 0 }, { shape: "ring", cell: 24 }, { shape: "circle", cell: 3 }, { shape: "square", cell: 21 }, { shape: "triangle", cell: 11 }, { shape: "diamond", cell: 13 }], tray: ["diamond", "triangle", "square", "circle", "ring", "hexagon"] },
    /* 71-90: 5x5, 6 shapes, tight patterns */
    { grid: 5, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 1 }, { shape: "triangle", cell: 5 }, { shape: "diamond", cell: 6 }, { shape: "hexagon", cell: 12 }, { shape: "ring", cell: 18 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
    { grid: 5, objects: [{ shape: "ring", cell: 3 }, { shape: "circle", cell: 4 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 16 }, { shape: "hexagon", cell: 22 }], tray: ["hexagon", "diamond", "triangle", "square", "circle", "ring"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 20 }, { shape: "ring", cell: 21 }, { shape: "circle", cell: 15 }, { shape: "square", cell: 16 }, { shape: "triangle", cell: 7 }, { shape: "diamond", cell: 13 }], tray: ["triangle", "circle", "ring", "hexagon", "square", "diamond"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 23 }, { shape: "hexagon", cell: 24 }, { shape: "ring", cell: 18 }, { shape: "circle", cell: 19 }, { shape: "square", cell: 11 }, { shape: "triangle", cell: 17 }], tray: ["square", "ring", "diamond", "hexagon", "circle", "triangle"] },
    { grid: 5, objects: [{ shape: "triangle", cell: 2 }, { shape: "diamond", cell: 10 }, { shape: "hexagon", cell: 12 }, { shape: "ring", cell: 14 }, { shape: "circle", cell: 22 }, { shape: "square", cell: 6 }], tray: ["circle", "square", "ring", "hexagon", "diamond", "triangle"] },
    { grid: 5, objects: [{ shape: "square", cell: 1 }, { shape: "triangle", cell: 3 }, { shape: "diamond", cell: 11 }, { shape: "hexagon", cell: 13 }, { shape: "ring", cell: 21 }, { shape: "circle", cell: 23 }], tray: ["ring", "circle", "hexagon", "diamond", "triangle", "square"] },
    { grid: 5, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 4 }, { shape: "triangle", cell: 6 }, { shape: "diamond", cell: 8 }, { shape: "hexagon", cell: 16 }, { shape: "ring", cell: 18 }], tray: ["hexagon", "ring", "triangle", "diamond", "circle", "square"] },
    { grid: 5, objects: [{ shape: "ring", cell: 20 }, { shape: "circle", cell: 24 }, { shape: "square", cell: 15 }, { shape: "triangle", cell: 19 }, { shape: "diamond", cell: 5 }, { shape: "hexagon", cell: 9 }], tray: ["diamond", "hexagon", "square", "triangle", "ring", "circle"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 1 }, { shape: "ring", cell: 7 }, { shape: "circle", cell: 13 }, { shape: "square", cell: 17 }, { shape: "triangle", cell: 23 }, { shape: "diamond", cell: 11 }], tray: ["triangle", "diamond", "square", "circle", "ring", "hexagon"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 3 }, { shape: "hexagon", cell: 5 }, { shape: "ring", cell: 11 }, { shape: "circle", cell: 13 }, { shape: "square", cell: 19 }, { shape: "triangle", cell: 21 }], tray: ["circle", "triangle", "ring", "hexagon", "square", "diamond"] },
    { grid: 5, objects: [{ shape: "triangle", cell: 0 }, { shape: "diamond", cell: 2 }, { shape: "hexagon", cell: 10 }, { shape: "ring", cell: 12 }, { shape: "circle", cell: 20 }, { shape: "square", cell: 22 }], tray: ["square", "circle", "ring", "hexagon", "diamond", "triangle"] },
    { grid: 5, objects: [{ shape: "square", cell: 4 }, { shape: "triangle", cell: 14 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 16 }, { shape: "circle", cell: 8 }], tray: ["circle", "ring", "hexagon", "diamond", "triangle", "square"] },
    { grid: 5, objects: [{ shape: "circle", cell: 2 }, { shape: "square", cell: 10 }, { shape: "triangle", cell: 12 }, { shape: "diamond", cell: 14 }, { shape: "hexagon", cell: 22 }, { shape: "ring", cell: 18 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
    { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 8 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 16 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 4 }], tray: ["hexagon", "diamond", "triangle", "square", "circle", "ring"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 1 }, { shape: "ring", cell: 5 }, { shape: "circle", cell: 9 }, { shape: "square", cell: 15 }, { shape: "triangle", cell: 19 }, { shape: "diamond", cell: 23 }], tray: ["diamond", "triangle", "square", "circle", "ring", "hexagon"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 3 }, { shape: "hexagon", cell: 7 }, { shape: "ring", cell: 11 }, { shape: "circle", cell: 17 }, { shape: "square", cell: 21 }, { shape: "triangle", cell: 13 }], tray: ["triangle", "square", "circle", "ring", "hexagon", "diamond"] },
    { grid: 5, objects: [{ shape: "triangle", cell: 6 }, { shape: "diamond", cell: 8 }, { shape: "hexagon", cell: 16 }, { shape: "ring", cell: 18 }, { shape: "circle", cell: 2 }, { shape: "square", cell: 22 }], tray: ["square", "circle", "ring", "hexagon", "diamond", "triangle"] },
    { grid: 5, objects: [{ shape: "square", cell: 0 }, { shape: "triangle", cell: 4 }, { shape: "diamond", cell: 20 }, { shape: "hexagon", cell: 24 }, { shape: "ring", cell: 12 }, { shape: "circle", cell: 7 }], tray: ["circle", "ring", "hexagon", "diamond", "triangle", "square"] },
    { grid: 5, objects: [{ shape: "circle", cell: 1 }, { shape: "square", cell: 3 }, { shape: "triangle", cell: 21 }, { shape: "diamond", cell: 23 }, { shape: "hexagon", cell: 11 }, { shape: "ring", cell: 13 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
    { grid: 5, objects: [{ shape: "ring", cell: 5 }, { shape: "circle", cell: 9 }, { shape: "square", cell: 15 }, { shape: "triangle", cell: 19 }, { shape: "diamond", cell: 2 }, { shape: "hexagon", cell: 22 }], tray: ["hexagon", "diamond", "triangle", "square", "circle", "ring"] },
    /* 91-100: 5x5, 6 shapes, milestone finale */
    { grid: 5, objects: [{ shape: "hexagon", cell: 0 }, { shape: "ring", cell: 6 }, { shape: "circle", cell: 12 }, { shape: "square", cell: 18 }, { shape: "triangle", cell: 24 }, { shape: "diamond", cell: 4 }], tray: ["diamond", "triangle", "square", "circle", "ring", "hexagon"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 4 }, { shape: "hexagon", cell: 8 }, { shape: "ring", cell: 12 }, { shape: "circle", cell: 16 }, { shape: "square", cell: 20 }, { shape: "triangle", cell: 0 }], tray: ["triangle", "square", "circle", "ring", "hexagon", "diamond"] },
    { grid: 5, objects: [{ shape: "triangle", cell: 1 }, { shape: "diamond", cell: 7 }, { shape: "hexagon", cell: 13 }, { shape: "ring", cell: 17 }, { shape: "circle", cell: 23 }, { shape: "square", cell: 9 }], tray: ["square", "circle", "ring", "hexagon", "diamond", "triangle"] },
    { grid: 5, objects: [{ shape: "square", cell: 3 }, { shape: "triangle", cell: 5 }, { shape: "diamond", cell: 11 }, { shape: "hexagon", cell: 13 }, { shape: "ring", cell: 19 }, { shape: "circle", cell: 21 }], tray: ["circle", "ring", "hexagon", "diamond", "triangle", "square"] },
    { grid: 5, objects: [{ shape: "circle", cell: 2 }, { shape: "square", cell: 14 }, { shape: "triangle", cell: 22 }, { shape: "diamond", cell: 10 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 18 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
    { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 4 }, { shape: "square", cell: 20 }, { shape: "triangle", cell: 24 }, { shape: "diamond", cell: 2 }, { shape: "hexagon", cell: 22 }], tray: ["hexagon", "diamond", "triangle", "square", "circle", "ring"] },
    { grid: 5, objects: [{ shape: "hexagon", cell: 1 }, { shape: "ring", cell: 9 }, { shape: "circle", cell: 11 }, { shape: "square", cell: 13 }, { shape: "triangle", cell: 15 }, { shape: "diamond", cell: 23 }], tray: ["diamond", "triangle", "square", "circle", "ring", "hexagon"] },
    { grid: 5, objects: [{ shape: "diamond", cell: 0 }, { shape: "hexagon", cell: 8 }, { shape: "ring", cell: 16 }, { shape: "circle", cell: 24 }, { shape: "square", cell: 4 }, { shape: "triangle", cell: 12 }], tray: ["triangle", "square", "circle", "ring", "hexagon", "diamond"] },
    { grid: 5, objects: [{ shape: "triangle", cell: 3 }, { shape: "diamond", cell: 7 }, { shape: "hexagon", cell: 11 }, { shape: "ring", cell: 13 }, { shape: "circle", cell: 17 }, { shape: "square", cell: 21 }], tray: ["square", "circle", "ring", "hexagon", "diamond", "triangle"] },
    { grid: 5, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 4 }, { shape: "triangle", cell: 6 }, { shape: "diamond", cell: 18 }, { shape: "hexagon", cell: 20 }, { shape: "ring", cell: 24 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
];

const memorizeMs = (k) => 2000 + 400 * (k || 0);

/* RNG ber-seed agar ronde bisa direproduksi & dibagikan lewat state */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = arr[i];
        arr[i] = arr[j];
        arr[j] = t;
    }
    return arr;
}

/* Validator: tiap bentuk unik, tiap sel unik & dalam grid, tray = permutasi id.
   Bentuk unik => pemetaan bentuk->sel tunggal => solusi selalu ada & tak ambigu. */
function isSolvable(r) {
    const n = r.grid * r.grid;
    if (!(r.k >= 1 && r.k <= Math.min(n, SHAPES.length))) return false;
    const cells = new Set();
    const ids = new Set();
    for (const o of r.objects) {
        if (!Number.isInteger(o.cell) || o.cell < 0 || o.cell >= n) return false;
        if (cells.has(o.cell) || ids.has(o.id)) return false;
        cells.add(o.cell);
        ids.add(o.id);
    }
    return (
        r.objects.length === r.k &&
        r.tray.length === r.k &&
        r.tray.every((id) => ids.has(id))
    );
}

function normalizeLevel(def, levelNum) {
    const grid = def.grid;
    const objects = def.objects.map((o) => ({
        id: o.shape,
        shape: o.shape,
        color: COLORS[SHAPES.indexOf(o.shape)] || COLORS[0],
        cell: o.cell,
    }));
    const tray = (def.tray && def.tray.length === objects.length)
        ? def.tray.slice()
        : objects.map((o) => o.id).slice().reverse();
    return { grid, k: objects.length, objects, tray, levelNum, isEndless: levelNum > PREDEFINED_LEVELS };
}

/* Endless generator for 101+. Deterministic by seed+levelNum, validated solvable/fair. */
function generateEndlessLevel(levelNum, seed) {
    const tier = levelNum - PREDEFINED_LEVELS; // 1..∞
    const size = tier <= 30 ? 5 : 6;
    const k = Math.min(6, SHAPES.length, size * size);
    for (let a = 0; a < 12; a++) {
        const rnd = mulberry32((seed + levelNum * 7919 + a * 0x9e3779b9) >>> 0);
        const cells = [];
        for (let i = 0; i < size * size; i++) cells.push(i);
        for (let i = 0; i < k; i++) {
            const j = i + Math.floor(rnd() * (cells.length - i));
            const t = cells[i];
            cells[i] = cells[j];
            cells[j] = t;
        }
        const shapes = shuffle(SHAPES.slice(), rnd);
        const objects = shapes.slice(0, k).map((s, j) => ({
            id: s,
            shape: s,
            color: COLORS[SHAPES.indexOf(s)],
            cell: cells[j],
        }));
        const tray = shuffle(objects.map((o) => o.id), rnd);
        const r = { grid: size, k, objects, tray, levelNum, isEndless: true };
        if (isSolvable(r)) return r;
    }
    /* deterministic fallback */
    const objects = SHAPES.slice(0, k).map((s, j) => ({
        id: s, shape: s, color: COLORS[j], cell: j % (size * size),
    }));
    return { grid: size, k, objects, tray: objects.map((o) => o.id).reverse(), levelNum, isEndless: true };
}

function getLevel(levelNum, seed) {
    if (levelNum <= PREDEFINED_LEVELS) {
        const def = LEVELS[levelNum - 1];
        if (def) {
            const r = normalizeLevel(def, levelNum);
            if (isSolvable(r)) return r;
        }
        // should not happen for handcrafted data; fallback to endless generator
        return generateEndlessLevel(PREDEFINED_LEVELS + 1, seed);
    }
    return generateEndlessLevel(levelNum, seed);
}

/* Backward-compatible wrapper used by tests/debug. */
function genRound(seed, round) {
    return getLevel(round, seed);
}

/* ---------- SVG murni (tanpa emoji / aset) ---------- */
function shapeSvg(shape, color) {
    switch (shape) {
        case "circle": return '<circle cx="17" cy="17" r="11" fill="' + color + '"/>';
        case "square": return '<rect x="7" y="7" width="20" height="20" rx="4" fill="' + color + '"/>';
        case "triangle": return '<polygon points="17,6 28,28 6,28" fill="' + color + '"/>';
        case "diamond": return '<polygon points="17,5 28,17 17,29 6,17" fill="' + color + '"/>';
        case "hexagon": return '<polygon points="17,5 27.5,11 27.5,23 17,29 6.5,23 6.5,11" fill="' + color + '"/>';
        case "ring": return '<circle cx="17" cy="17" r="9.5" fill="none" stroke="' + color + '" stroke-width="7"/>';
    }
    return '<rect x="7" y="7" width="20" height="20" rx="4" fill="' + color + '"/>';
}
const objSvg = (shape, color) =>
    '<svg viewBox="0 0 34 34" aria-hidden="true">' + shapeSvg(shape, color) + "</svg>";

const heartSvg = (on) =>
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="' + (on ? "#ef4444" : "none") +
    '" stroke="' + (on ? "#ef4444" : "#d6d3d1") +
    '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';

function heartsHtml(lives) {
    const n = Math.max(3, lives);
    let h = "";
    for (let i = 0; i < n; i++) h += heartSvg(i < lives);
    return h;
}

/* ============================ mount ============================ */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"remember-where"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } , category = META.category} = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;

    /* ---------- UI: gaya minimalis ter-scope .rw-app ---------- */  const kitUI = createGameShell(root, {
    prefix: "rw",
    boardClass: "rw-panel",
    category: context.category || META.category,
    hud: { keys: { best: "best" }, },
    info: [
    { raw: "<span class=\"rw-stat gui-chip\">Status <b data-hud=\"status\">Bersiap</b></span>" },
    { raw: "<span class=\"rw-stat gui-chip\">Level <b data-hud=\"round\">1/100</b></span>" },
    { raw: "<span class=\"rw-stat gui-chip\">Bentuk <b data-hud=\"found\">0/0</b></span>" },
    { raw: "<span class=\"rw-stat gui-chip\">Nyawa <span class=\"rw-lives\" data-hud=\"lives\"></span></span>" },
    { raw: "<span data-hud=\"scores\" class=\"gui-chip\"></span>" },
    { raw: "<span class=\"rw-badge gui-chip\" data-hud=\"cheatbadge\" hidden=\"\">CHEAT</span>" }
    ],
    controls: [
    { label: "Pad", attrs: "type=\"button\" data-vpad-toggle=\"\"" }
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", "<div class=\"rw-timer rw-off\" data-elt=\"timer\"><div class=\"rw-timer-fill\" data-elt=\"fill\"></div></div>\r\n    <div class=\"rw-grid\" data-elt=\"grid\" aria-label=\"Grid memori\"></div>\r\n    <div class=\"rw-tray-wrap\">\r\n      <div class=\"rw-tray\" data-elt=\"tray\" hidden=\"\"></div>\r\n      <div class=\"rw-tray-hint\" data-elt=\"trayhint\">Baki bentuk muncul saat fase meletakkan</div>\r\n    </div>\r\n\r\n    <div class=\"rw-toast\" data-elt=\"toast\" aria-live=\"polite\"></div>");
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "How to play", items: ["<b>1</b><span><strong>Hafalkan.</strong> Sejumlah bentuk unik muncul di sel acak selama 2000 + 400×jumlah bentuk milidetik (bar waktu menyusut).</span>","<b>2</b><span><strong>Bentuk tersembunyi.</strong> Semua bentuk pindah ke baki di bawah grid dalam urutan acak.</span>","<b>3</b><span><strong>Letakkan.</strong> Seret (drag &amp; drop) bentuk ke sel asalnya, atau klik/tap bentuk lalu klik/tap sel. Bisa juga lewat keyboard atau pad virtual.</span>","<b>4</b><span><strong>Skor.</strong> Benar: sel hijau, +10 poin. Salah: sel bergetar merah, −1 nyawa; bentuk kembali ke baki dan boleh dicoba di sel lain. 3 nyawa untuk seluruh game.</span>","<b>5</b><span><strong>Giliran.</strong> Mode bot / 2 pemain: giliran bergantian tiap percobaan. Pembuka tiap level diacak. Bonus cepat diberikan kepada yang menuntaskan level.</span>","<b>6</b><span><strong>Progresi.</strong> 100 level handcrafted: 3x3→5x5, 2-6 bentuk, kurva naik bertahap. Level 101+ masuk mode endless generator (5x5/6x6, 6 bentuk).</span>"], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        toggles: [
      { key: "cheat-toggle", value: "xray", label: "Action" },
      { key: "cheat-toggle", value: "slow", label: "Action" },
      { key: "cheat-toggle", value: "god", label: "Action" }
        ],
        cardActions: [
      { key: "cheat-act", value: "cheat-life", label: "+1 nyawa" },
      { key: "cheat-act", value: "cheat-auto", label: "Selesaikan ronde" },
      { key: "cheat-act", value: "cheat-skip", label: "Lewati ronde" }
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    start: {
      title: "start",
      body: "<div ><h2 >Remember Where</h2></div> <div class=\"rw-scroll\"> <p >Bentuk muncul sebentar di grid, lalu tersembunyi dan pindah ke baki. Tugasmu: mengembalikan setiap bentuk ke sel tempat ia muncul tadi.</p> <ol class=\"rw-howto\"> <li><b>1</b><span>Hafalkan posisi &amp; jenis tiap bentuk sebelum bar waktu habis.</span></li> <li><b>2</b><span>Seret bentuk dari baki ke selnya — atau klik bentuk lalu klik sel.</span></li> <li><b>3</b><span>Benar +10 poin. Salah −1 nyawa (3 nyawa untuk seluruh game). Tuntaskan 100 level handcrafted, lalu lanjut ke endless 101+!</span></li> </ol> <div data-start-local=\"\"> <div > <button class=\"gui-btn gui-primary\" type=\"button\" data-start=\"solo\">Main solo</button> <button class=\"gui-btn\" type=\"button\" data-start=\"bot\">Lawan bot</button> <button class=\"gui-btn\" type=\"button\" data-help=\"\">Cara main</button> </div> <p class=\"rw-hintline\" style=\"text-align:left\">Lawan bot: giliran bergantian, yang jalan duluan tiap level diacak.</p> </div> <div data-start-host=\"\" hidden=\"\"> <div > <button class=\"gui-btn gui-primary\" type=\"button\" data-start=\"versus\">Mulai 2 pemain</button> <button class=\"gui-btn\" type=\"button\" data-help=\"\">Cara main</button> </div> <p class=\"rw-hintline\" style=\"text-align:left\">Posisi pemain (P1/P2) diacak saat mulai. Giliran pertama tiap level juga acak.</p> </div> <div data-start-guest=\"\" hidden=\"\"> <p style=\"margin:0\">Menunggu host memulai permainan…</p> </div> </div>",
    },
    over: {
      title: "over",
      body: "<div ><h2 data-ov-title=\"\">Selesai</h2><span class=\"rw-badge\" data-ov-badge=\"\" hidden=\"\">CHEAT DIPAKAI</span></div> <div class=\"rw-scroll\"> <p data-ov-sub=\"\"></p> <p data-over-wait=\"\" hidden=\"\" style=\"margin:0\">Menunggu host memulai ulang…</p> </div> <div data-over-btns=\"\"> <button class=\"gui-btn gui-primary\" type=\"button\" data-again=\"\">Main lagi</button> <button class=\"gui-btn\" type=\"button\" data-menu=\"\">Menu</button> </div>",
    }
    },
  pad: {
    build(padEl, { mk }) {
      padEl.setAttribute("data-elt", "vpad"); padEl.setAttribute("hidden", "");
      padEl.insertAdjacentHTML("beforeend", "<div class=\"rw-dpad\">\r\n      <button class=\"rw-pad rw-pad-up\" type=\"button\" data-pad=\"up\" aria-label=\"Atas\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 14l6-6 6 6\"></path></svg></button>\r\n      <button class=\"rw-pad rw-pad-left\" type=\"button\" data-pad=\"left\" aria-label=\"Kiri\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"transform:rotate(-90deg)\"><path d=\"M6 14l6-6 6 6\"></path></svg></button>\r\n      <button class=\"rw-pad rw-pad-right\" type=\"button\" data-pad=\"right\" aria-label=\"Kanan\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"transform:rotate(90deg)\"><path d=\"M6 14l6-6 6 6\"></path></svg></button>\r\n      <button class=\"rw-pad rw-pad-down\" type=\"button\" data-pad=\"down\" aria-label=\"Bawah\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"transform:rotate(180deg)\"><path d=\"M6 14l6-6 6 6\"></path></svg></button>\r\n    </div>\r\n    <div class=\"rw-vactions\">\r\n      <button class=\"rw-btn\" type=\"button\" data-pad=\"cycle\">Ganti bentuk</button>\r\n      <button class=\"rw-btn rw-primary\" type=\"button\" data-pad=\"drop\">Letakkan</button>\r\n      <button class=\"rw-btn\" type=\"button\" data-pad=\"cancel\">Batal pilih</button>\r\n    </div>");
    },
  },
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  (() => { const i = root.querySelector(".gui-info"); if (i && !root.querySelector('[data-hud="bestwrap"]')) i.insertAdjacentHTML("beforeend", '<span class="gui-chip" data-hud="bestwrap"></span>'); })();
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
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("rw-btn-label"));
  root.querySelector('[data-ov="start"]')?.setAttribute("data-start", "");


    /* ---------- refs ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const statusEl = $('[data-hud="status"]');
    const gridEl = $('[data-elt="grid"]');
    const trayEl = $('[data-elt="tray"]');
    const trayHint = $('[data-elt="trayhint"]');
    const timerEl = $('[data-elt="timer"]');
    const fillEl = $('[data-elt="fill"]');
    const toastEl = $('[data-elt="toast"]');
    const vpadEl = $('[data-elt="vpad"]');
    const hud = {
        round: $('[data-hud="round"]'),
        found: $('[data-hud="found"]'),
        lives: $('[data-hud="lives"]'),
        scores: $('[data-hud="scores"]'),
        best: $('[data-hud="best"]'),
        bestwrap: $('[data-hud="bestwrap"]'),
        cheatbadge: $('[data-hud="cheatbadge"]'),
    };
    const ovStart = $('[data-ov="start"]');
    const ovHelp = $('[data-ov="help"]');
    const ovCheat = $('[data-ov="cheat"]');
    const ovPause = $('[data-ov="pause"]');
    const ovOver = $('[data-ov="over"]');
    const startLocal = $("[data-start-local]");
    const startHost = $("[data-start-host]");
    const startGuest = $("[data-start-guest]");
    const ovTitle = $("[data-ov-title]");
    const ovSub = $("[data-ov-sub]");
    const ovBadge = $("[data-ov-badge]");
    const overBtns = $("[data-over-btns]");
    const overWait = $("[data-over-wait]");
    const swXray = $('[data-cheat-toggle="xray"]');
    const swSlow = $('[data-cheat-toggle="slow"]');
    const swGod = $('[data-cheat-toggle="god"]');
    const btnCheat = $("[data-cheats]");
    const btnPause = $("[data-pause]");
    const btnRestart = $("[data-restart]");

    /* ---------- variabel UI lokal (tidak dipublish) ---------- */
    let selId = null;          // bentuk terpilih di baki
    let cursor = 0;            // sel kursor (keyboard / pad virtual)
    let dragId = null;         // bentuk yang sedang di-drag
    let helpOpen = false;
    let cheatOpen = false;
    let manualPause = false;
    let vpadOn = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    const cheats = { xray: false, slow: false, god: false };
    let best = 0;
    try {
        // Reset/version old progress: discard legacy random-era score, keep only campaign-v1 progress.
        localStorage.removeItem(LEGACY_PROGRESS_KEY);
        best = Number(localStorage.getItem(PROGRESS_KEY)) || 0;
    } catch (e) { /* abaikan */ }
    /* Bantuan internal hanya otomatis muncul sekali per perangkat. */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("rw-help-seen") === "1"; } catch (e) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("rw-help-seen", "1"); } catch (e) { /* storage diblokir */ }
    }

    let destroyed = false;
    let timers = [];
    let memTimer = 0;
    let raf = 0;
    let paused = false, pausedAt = 0, docHidden = false;
    let botMem = {};
    let lastNoteSeq = 0, lastEvSeq = 0, lastGameId = "", builtKey = "";
    let cellEls = [];
    const offs = [];
    const track = (x) => { if (typeof x === "function") offs.push(x); };

    /* ---------- timer & jeda (lokal saja) ---------- */
    function schedule(fn, ms) {
        const t = setTimeout(() => {
            timers = timers.filter((x) => x !== t);
            fn();
        }, Math.max(0, ms));
        timers.push(t);
        return t;
    }
    function clearTimers() {
        timers.forEach(clearTimeout);
        timers = [];
        memTimer = 0;
    }
    function shouldPause() {
        return !online && !destroyed && !!state &&
            (manualPause || helpOpen || cheatOpen || docHidden) &&
            (state.phase === "memorize" || state.phase === "pick" || state.phase === "clear");
    }
    function syncPause() {
        const want = shouldPause();
        if (want && !paused) {
            paused = true;
            pausedAt = Date.now();
            clearTimers();
        } else if (!want && paused) {
            paused = false;
            const dt = Date.now() - pausedAt;
            if (state.phase === "memorize") {
                state.memEndsAt += dt;
                applySlowNow();
                memTimer = schedule(enterPick, state.memEndsAt - Date.now());
            } else if (state.phase === "pick") {
                state.pickStartedAt += dt;
                maybeScheduleBot();
            } else if (state.phase === "clear") {
                schedule(nextRound, 600);
            }
            render();
        }
    }
    function applySlowNow() {
        if (online || !cheats.slow || !state || state.phase !== "memorize" || state.slowApplied) return;
        const left = Math.max(0, state.memEndsAt - Date.now());
        state.memEndsAt = Date.now() + left * 3;
        state.memMs = Math.max(state.memMs, left * 3);
        state.slowApplied = true;
        if (!paused) {
            clearTimeout(memTimer);
            timers = timers.filter((x) => x !== memTimer);
            memTimer = schedule(enterPick, state.memEndsAt - Date.now());
        }
    }

    /* ---------- kursi pemain (diacak saat main online) ---------- */
    const seatOf = (pi) => (state && state.seatSwap ? 1 - pi : pi);
    const mySeat = () => (online ? seatOf(playerIndex) : 0);
    const isMyTurn = () =>
        !!state && state.phase === "pick" &&
        (state.gameMode === "solo" || state.turn === mySeat());
    const canAct = () => isMyTurn() && !paused && !helpOpen && !cheatOpen && !manualPause;
    const objById = (id) => (state ? state.objects.find((o) => o.id === id) : null);
    const seatLabel = (i) => {
        if (!state) return "P" + (i + 1);
        if (state.gameMode === "bot") return i === 0 ? "Kamu" : "Bot";
        return "P" + (i + 1) + (i === mySeat() ? " (kamu)" : "");
    };

    /* ---------- state & alur permainan (otoritas: host / lokal) ---------- */
    function freshState(gameMode) {
        const seed = (Math.random() * 0x7fffffff) | 0;
        return {
            gameId: Date.now() + ":" + seed,
            seed,
            gameMode,                    // solo | bot | versus
            phase: "lobby",              // lobby | memorize | pick | clear | over
            round: 1,
            grid: 4, k: 0,
            objects: [],                 // {id, shape, color, cell} — solusi kanonik
            tray: [],                    // id bentuk yang belum diletakkan (urutan tampil)
            placed: {},                  // cell -> {id, seat}
            lives: 3,
            scores: [0, 0],
            mistakes: [0, 0],
            seatSwap: false,             // acak posisi P1/P2 saat online
            first: 0, turn: 0,           // pembuka ronde diacak
            memMs: 0, memEndsAt: 0, slowApplied: false,
            pickStartedAt: 0,
            cheated: !online && (cheats.xray || cheats.slow || cheats.god),
            evSeq: 0, event: null,       // animasi (ok/bad/clear) utk semua klien
            noteSeq: 0, note: null,      // toast bersama
            result: null,
        };
    }

    function publish() {
        render();
        if (online && room.isHost && !destroyed) room.publishState(state).catch(console.warn);
    }

    function startGame(gameMode) {
        if (online && !room.isHost) { showToast("Hanya host yang bisa memulai"); return; }
        clearTimers();
        paused = false; helpOpen = false; cheatOpen = false; manualPause = false;
        state = freshState(online ? "versus" : gameMode);
        state.seatSwap = online ? Math.random() < 0.5 : false; // acak posisi pemain
        beginRound();
    }

    function beginRound() {
        const s = state;
        clearTimers();
        const r = getLevel(s.round, s.seed);
        s.grid = r.grid; s.k = r.k; s.objects = r.objects; s.tray = r.tray;
        s.placed = {};
        s.phase = "memorize";
        s.first = s.gameMode === "solo" ? 0 : (Math.random() < 0.5 ? 0 : 1); // acak pembuka
        s.turn = s.first;
        s.slowApplied = !online && cheats.slow;
        s.memMs = memorizeMs(s.k) * (s.slowApplied ? 3 : 1);
        s.memEndsAt = Date.now() + s.memMs;
        s.pickStartedAt = 0;
        s.noteSeq++;
        const endlessTag = s.round > PREDEFINED_LEVELS ? " (Endless)" : "";
        s.note = {
            text: s.gameMode === "solo"
                ? "Level " + s.round + endlessTag + ": hafalkan " + s.k + " bentuk!"
                : "Level " + s.round + endlessTag + ": " + (s.gameMode === "bot"
                    ? (s.first === 0 ? "kamu" : "bot")
                    : "P" + (s.first + 1)) + " jalan duluan",
        };
        if (s.gameMode === "bot") botMem = buildBotMem(r.objects, botAcc(s.round));
        selId = null;
        cursor = Math.floor(r.grid * r.grid / 2);
        publish();
        memTimer = schedule(enterPick, s.memMs);
    }

    function enterPick() {
        const s = state;
        if (!s || s.phase !== "memorize") return;
        s.phase = "pick";
        s.pickStartedAt = Date.now();
        publish();
        maybeScheduleBot();
    }

    function roundClear(seat, skipped) {
        const s = state;
        s.phase = "clear";
        const secs = Math.max(0, (Date.now() - s.pickStartedAt) / 1000);
        const bonus = skipped ? 0 : Math.max(0, Math.ceil(10 * s.k - 2 * secs));
        s.scores[seat] += bonus;
        s.evSeq++; s.event = { kind: "clear", cell: -1, seat };
        s.noteSeq++;
        const milestone = !skipped && s.round === PREDEFINED_LEVELS
            ? " · 100 level selesai! Mode endless dimulai."
            : "";
        s.note = {
            text: skipped
                ? "Level " + s.round + " dilewati (cheat)"
                : "Level " + s.round + " selesai · bonus cepat +" + bonus + milestone
        };
        publish();
        clearTimers();
        if (!paused) schedule(nextRound, 1200); // saat jeda, dilanjutkan oleh syncPause
    }

    function nextRound() {
        const s = state;
        if (!s || s.phase !== "clear") return;
        s.round++;
        beginRound();
    }

    function gameOver(cleared) {
        const s = state;
        clearTimers();
        s.phase = "over";
        let winner = null;
        if (s.gameMode !== "solo") {
            winner = s.scores[0] === s.scores[1] ? null : (s.scores[0] > s.scores[1] ? 0 : 1);
        }
        s.result = { cleared, winner };
        if (!online && !s.cheated && s.scores[0] > best) {
            best = s.scores[0];
            try { localStorage.setItem(META.bestKey, String(best)); } catch (e) { /* abaikan */ }
        }
        publish();
    }

    /* ---------- aksi tervalidasi (dipakai lokal, host, & bot) ---------- */
    function applyAction(action, seat) {
        if (!state || !action || typeof action !== "object") return;
        if (seat !== 0 && seat !== 1) return;
        const s = state;
        switch (action.type) {
            case "place": {
                if (s.phase !== "pick") return;
                if (s.gameMode !== "solo" && seat !== s.turn) return;
                const obj = s.objects.find((o) => o.id === action.objectId);
                if (!obj || !s.tray.includes(obj.id)) return;
                const cell = Number(action.cell);
                if (!Number.isInteger(cell) || cell < 0 || cell >= s.grid * s.grid) return;
                if (s.placed[cell]) return; // sel sudah terisi benar
                if (obj.cell === cell) {
                    s.placed[cell] = { id: obj.id, seat };
                    s.tray = s.tray.filter((id) => id !== obj.id);
                    s.scores[seat] += 10;
                    s.evSeq++; s.event = { kind: "ok", cell, seat };
                    if (s.tray.length === 0) { roundClear(seat, false); return; }
                } else {
                    // Salah: sel TIDAK diblokir permanen -> ronde tetap bisa diselesaikan.
                    s.mistakes[seat]++;
                    if (!(cheats.god && !online)) s.lives--;
                    s.evSeq++; s.event = { kind: "bad", cell, seat };
                    if (s.lives <= 0) { gameOver(false); return; }
                }
                if (s.gameMode !== "solo") s.turn = 1 - s.turn;
                publish();
                maybeScheduleBot();
                return;
            }
            case "cheat-life":
                if (online) return;
                s.cheated = true;
                s.lives = Math.min(5, s.lives + 1);
                publish();
                return;
            case "cheat-auto": {
                if (online || s.phase !== "pick") return;
                s.cheated = true;
                for (const id of s.tray.slice()) {
                    const o = s.objects.find((x) => x.id === id);
                    s.placed[o.cell] = { id, seat };
                    s.scores[seat] += 10;
                }
                s.tray = [];
                roundClear(seat, false);
                return;
            }
            case "cheat-skip":
                if (online || s.phase !== "pick") return;
                s.cheated = true;
                roundClear(seat, true);
                return;
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, mySeat());
    }

    /* ---------- bot (mode lokal "bot", kursi 1) ---------- */
    const botAcc = (round) => Math.max(0.55, 0.85 - 0.04 * (round - 1));
    function buildBotMem(objects, acc) {
        const m = {};
        const n = state.grid * state.grid;
        for (const o of objects) {
            if (Math.random() < acc) { m[o.id] = o.cell; }
            else {
                let c;
                do { c = (Math.random() * n) | 0; } while (c === o.cell);
                m[o.id] = c;
            }
        }
        return m;
    }
    function maybeScheduleBot() {
        const s = state;
        if (online || !s || s.gameMode !== "bot" || s.phase !== "pick" || s.turn !== 1 || paused) return;
        schedule(botMove, 800 + Math.random() * 800);
    }
    function botMove() {
        const s = state;
        if (!s || s.gameMode !== "bot" || s.phase !== "pick" || s.turn !== 1 || paused) return;
        if (!s.tray.length) return;
        const id = s.tray[(Math.random() * s.tray.length) | 0];
        let cell = botMem[id];
        if (cell == null || s.placed[cell]) {
            const free = [];
            for (let i = 0; i < s.grid * s.grid; i++) if (!s.placed[i]) free.push(i);
            cell = free[(Math.random() * free.length) | 0];
        }
        applyAction({ type: "place", objectId: id, cell }, 1);
    }

    /* ---------- rendering (idempoten dari state) ---------- */
    function buildGrid(w) {
        gridEl.innerHTML = "";
        gridEl.style.setProperty("--rw-cols", w);
        gridEl.classList.remove("rw-flash");
        cellEls = [];
        for (let i = 0; i < w * w; i++) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "rw-cell";
            b.dataset.cell = String(i);
            gridEl.appendChild(b);
            cellEls.push(b);
        }
    }

    const statHtml = (label, val, active) =>
        '<span class="rw-stat' + (active ? " rw-active" : "") + '">' + label + " <b>" + val + "</b></span>";

    function showToast(text) {
        toastEl.textContent = text;
        toastEl.classList.remove("rw-show");
        void toastEl.offsetWidth;
        toastEl.classList.add("rw-show");
    }

    function render() {
        const s = state;
        const phase = s ? s.phase : "lobby";
        const my = isMyTurn();
        const act = canAct();
        const w = s ? s.grid : 4;

        statusEl.textContent =
            phase === "memorize" ? "Hafalkan posisi & bentuk" :
                phase === "pick" ? (s.gameMode === "solo"
                    ? "Letakkan tiap bentuk"
                    : (my ? "Giliranmu — letakkan" : "Menunggu lawan meletakkan…")) :
                    phase === "clear" ? "Ronde selesai" :
                        phase === "over" ? "Permainan selesai" : "Bersiap";

        hud.round.textContent = s
            ? (s.round > PREDEFINED_LEVELS ? s.round + "/∞" : s.round + "/" + PREDEFINED_LEVELS)
            : "1/" + PREDEFINED_LEVELS;
        hud.found.textContent = (s ? Object.keys(s.placed).length : 0) + "/" + (s ? s.k : 0);
        hud.lives.innerHTML = heartsHtml(s ? s.lives : 3);
        if (!s || s.gameMode === "solo") {
            hud.scores.innerHTML = statHtml("Skor", s ? s.scores[0] : 0, false);
        } else {
            hud.scores.innerHTML =
                statHtml(seatLabel(0), s.scores[0], phase === "pick" && s.turn === 0) +
                statHtml(seatLabel(1), s.scores[1], phase === "pick" && s.turn === 1);
        }
        hud.bestwrap.hidden = online;
        hud.best.textContent = String(best);
        hud.cheatbadge.hidden = online || !(s && s.cheated);

        timerEl.classList.toggle("rw-off", phase !== "memorize");

        /* grid */
        const key = s ? s.gameId + "|" + s.round + "|" + s.grid : "lobby|4";
        if (key !== builtKey) { buildGrid(w); builtKey = key; }
        for (let i = 0; i < cellEls.length; i++) {
            const el = cellEls[i];
            el.className = "rw-cell";
            el.removeAttribute("data-seat");
            const target = s ? s.objects.find((o) => o.cell === i) : null;
            const pl = s ? s.placed[i] : null;
            let html = "";
            if (phase === "memorize" && target) {
                html = objSvg(target.shape, target.color);
            } else if (pl) {
                const o = objById(pl.id);
                html = o ? objSvg(o.shape, o.color) : "";
                el.classList.add("rw-found");
                if (s.gameMode !== "solo") el.dataset.seat = String(pl.seat);
            } else if (phase === "over" && target) {
                html = objSvg(target.shape, target.color);
                el.classList.add("rw-reveal");
            } else if (phase === "pick" && cheats.xray && !online && target) {
                html = objSvg(target.shape, target.color);
                el.classList.add("rw-ghost");
            }
            if (phase === "pick" && i === cursor) el.classList.add("rw-cursor");
            if (el.innerHTML !== html) el.innerHTML = html;
            el.setAttribute("aria-label", "Sel baris " + (Math.floor(i / w) + 1) + " kolom " + (i % w + 1));
        }

        /* baki bentuk */
        if (phase === "pick" || phase === "clear") {
            trayHint.hidden = true;
            trayEl.hidden = false;
            if (selId && s && !s.tray.includes(selId)) selId = null;
            trayEl.innerHTML = (s ? s.tray : []).map((id, idx) => {
                const o = objById(id);
                return '<button type="button" class="rw-obj' + (selId === id ? " rw-sel" : "") +
                    '" data-obj="' + id + '" draggable="' + (act ? "true" : "false") +
                    '" aria-pressed="' + (selId === id) + '" aria-label="Bentuk ' + id + '">' +
                    '<span class="rw-key">' + (idx + 1) + "</span>" + (o ? objSvg(o.shape, o.color) : "") + "</button>";
            }).join("");
            trayEl.classList.toggle("rw-dim", !act);
        } else {
            trayEl.hidden = true;
            trayHint.hidden = false;
            trayHint.textContent = phase === "memorize"
                ? "Bentuk akan pindah ke baki ini setelah tersembunyi"
                : "Baki bentuk muncul saat fase meletakkan";
        }

        /* animasi dari event bersama */
        if (s && s.evSeq !== lastEvSeq) {
            lastEvSeq = s.evSeq;
            const ev = s.event;
            if (ev) {
                if (ev.kind === "ok" && cellEls[ev.cell]) {
                    const el = cellEls[ev.cell];
                    el.classList.add("rw-pop");
                    schedule(() => el.classList.remove("rw-pop"), 450);
                } else if (ev.kind === "bad" && cellEls[ev.cell]) {
                    const el = cellEls[ev.cell];
                    el.classList.add("rw-miss");
                    schedule(() => el.classList.remove("rw-miss"), 500);
                } else if (ev.kind === "clear") {
                    gridEl.classList.remove("rw-flash");
                    void gridEl.offsetWidth;
                    gridEl.classList.add("rw-flash");
                }
            }
        }

        /* toast: pengumuman kursi acak + note ronde */
        if (s && s.gameId !== lastGameId) {
            lastGameId = s.gameId;
            if (s.gameMode === "versus") {
                lastNoteSeq = s.noteSeq;
                showToast("Kamu (" + playerName + ") = P" + (mySeat() + 1) + (s.note ? " · " + s.note.text : ""));
            }
        }
        if (s && s.noteSeq !== lastNoteSeq) {
            lastNoteSeq = s.noteSeq;
            if (s.note) showToast(s.note.text);
        }

        /* overlay: bantuan > cheat > jeda > fase, saling menekan */
        ovStart.hidden = phase !== "lobby" || helpOpen || cheatOpen || manualPause;
        ovOver.hidden = phase !== "over" || helpOpen || cheatOpen || manualPause;
        ovHelp.hidden = !helpOpen;
        ovCheat.hidden = !cheatOpen || online || helpOpen;
        ovPause.hidden = !manualPause || helpOpen || cheatOpen || online;
        startLocal.hidden = online;
        startHost.hidden = !online || !room.isHost;
        startGuest.hidden = !online || room.isHost;

        if (phase === "over" && s) {
            const r = s.result || { cleared: false, winner: null };
            let title, cls = "";
            if (!r.cleared) { title = "Nyawa habis"; cls = "rw-lose"; }
            else if (s.gameMode === "solo") { title = "Campaign selesai!"; cls = "rw-win"; }
            else if (r.winner === null) { title = "Seri!"; }
            else if (r.winner === mySeat()) { title = "Kamu menang!"; cls = "rw-win"; }
            else { title = s.gameMode === "bot" ? "Bot menang" : "Lawan menang"; cls = "rw-lose"; }
            ovTitle.textContent = title;
            ovTitle.className = "rw-ov-title" + (cls ? " " + cls : "");
            const levelLabel = s.round > PREDEFINED_LEVELS ? s.round + " (endless)" : s.round + "/" + PREDEFINED_LEVELS;
            const lines = ["Level tercapai: " + levelLabel];
            if (s.gameMode === "solo") {
                lines.push("Skor akhir: " + s.scores[0] + " · Kesalahan: " + s.mistakes[0]);
            } else {
                lines.push(seatLabel(0) + ": " + s.scores[0] + " · " + seatLabel(1) + ": " + s.scores[1]);
            }
            if (!online) lines.push("Skor terbaik: " + best);
            ovSub.textContent = lines.join(" — ");
            ovBadge.hidden = !s.cheated;
            const guest = online && !room.isHost;
            overBtns.hidden = guest;
            overWait.hidden = !guest;
        }

        /* cheat switch & footer */
        swXray.setAttribute("aria-checked", String(cheats.xray));
        swSlow.setAttribute("aria-checked", String(cheats.slow));
        swGod.setAttribute("aria-checked", String(cheats.god));
        btnCheat.hidden = online;
        btnCheat.classList.toggle("rw-on", Object.keys(cheats).some((k) => cheats[k]));
        btnRestart.disabled = online && !room.isHost;
        btnRestart.title = btnRestart.disabled ? "Hanya host yang bisa mengulang" : "";
        btnPause.disabled = online;
        btnPause.title = online ? "Jeda hanya untuk game lokal" : "Jeda (P)";
        const pauseLabel = btnPause.querySelector(".rw-btn-label");
        if (pauseLabel) pauseLabel.textContent = manualPause ? "Lanjut" : "Jeda";
        btnPause.setAttribute("aria-label", manualPause ? "Lanjutkan" : "Jeda");
        const pauseIcon = btnPause.querySelector("[data-pause-icon]") || btnPause.querySelector(".rw-btn-icon-svg") || btnPause.querySelector("svg");
        if (pauseIcon) {
            if (pauseIcon.tagName === "svg") pauseIcon.outerHTML = iconSVG(manualPause ? "play" : "pause", { size: 14 });
            else pauseIcon.innerHTML = iconSVG(manualPause ? "play" : "pause", { size: 14 });
        }

        /* pad virtual */
        vpadEl.hidden = !vpadOn;
        vpadEl.querySelectorAll("button").forEach((b) => { b.disabled = !act; });
    }

    /* ---------- bar waktu (rAF; tamu online ikut memEndsAt dari state) ---------- */
    function tick() {
        if (destroyed) return;
        if (state && state.phase === "memorize") {
            const now = paused ? pausedAt : Date.now();
            const left = Math.max(0, state.memEndsAt - now);
            const pct = state.memMs ? Math.min(100, (100 * left) / state.memMs) : 0;
            fillEl.style.width = pct + "%";
        }
        raf = requestAnimationFrame(tick);
    }

    /* ---------- interaksi ---------- */
    function tryPlace(cell) {
        if (!state || state.phase !== "pick") return;
        if (!canAct()) {
            if (!isMyTurn()) showToast("Bukan giliranmu");
            return;
        }
        if (state.placed[cell]) { showToast("Sel itu sudah terisi"); return; }
        if (!selId) {
            showToast("Pilih bentuk di baki dulu");
            trayEl.classList.remove("rw-pulse");
            void trayEl.offsetWidth;
            trayEl.classList.add("rw-pulse");
            return;
        }
        submitAction({ type: "place", objectId: selId, cell });
    }

    function moveCursor(c) {
        if (c === cursor) return;
        if (cellEls[cursor]) cellEls[cursor].classList.remove("rw-cursor");
        cursor = c;
        if (cellEls[cursor] && state && state.phase === "pick") cellEls[cursor].classList.add("rw-cursor");
    }

    function padAction(p) {
        if (p === "cycle") {
            if (!canAct() || !state.tray.length) return;
            const idx = state.tray.indexOf(selId);
            selId = state.tray[(idx + 1) % state.tray.length];
            render();
            return;
        }
        if (p === "cancel") { selId = null; render(); return; }
        if (p === "drop") { tryPlace(cursor); return; }
        const w = state ? state.grid : 4;
        const n = w * w;
        let c = cursor;
        if (p === "up") c = Math.max(0, c - w);
        else if (p === "down") c = Math.min(n - 1, c + w);
        else if (p === "left") c = Math.max(0, c - 1);
        else if (p === "right") c = Math.min(n - 1, c + 1);
        moveCursor(c);
    }

    /* Bantuan, cheat, dan jeda saling menutup. Jeda lokal membekukan timer & bot. */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatOpen = false; manualPause = false; }
        syncPause();
        render();
    }
    function togglePause(on) {
        if (online) return;
        manualPause = typeof on === "boolean" ? on : !manualPause;
        if (manualPause) { helpOpen = false; cheatOpen = false; }
        syncPause();
        render();
    }

    function handleClick(event) {
        const t = event.target;
        const hit = (sel) => t.closest(sel);
        if (hit("[data-exit]")) { onExit(); return; }
        if (hit("[data-help]")) { toggleHelp(); return; }
        if (hit("[data-help-close]")) { toggleHelp(false); return; }
        if (hit("[data-cheats]")) {
            if (online) return;
            cheatOpen = !cheatOpen; helpOpen = false; manualPause = false;
            syncPause(); render(); return;
        }
        if (hit("[data-cheat-close]")) { cheatOpen = false; syncPause(); render(); return; }
        if (hit("[data-pause]")) { togglePause(); return; }
        if (hit("[data-resume]")) { togglePause(false); return; }
        const sw = hit("[data-cheat-toggle]");
        if (sw) {
            if (online) return;
            const k = sw.dataset.cheatToggle;
            cheats[k] = !cheats[k];
            if (state) state.cheated = true;
            if (k === "slow") applySlowNow();
            publish();
            return;
        }
        const ca = hit("[data-cheat-act]");
        if (ca) {
            const type = ca.dataset.cheatAct;
            if ((type === "cheat-auto" || type === "cheat-skip") && (!state || state.phase !== "pick")) {
                showToast("Tersedia saat fase meletakkan");
                return;
            }
            submitAction({ type });
            return;
        }
        const st = hit("[data-start]");
        if (st) { startGame(st.dataset.start); return; }
        if (hit("[data-again]")) { startGame(state ? state.gameMode : "solo"); return; }
        if (hit("[data-menu]")) {
            if (online && !room.isHost) return;
            clearTimers();
            paused = false;
            manualPause = false;
            state = freshState(online ? "versus" : "solo");
            publish();
            return;
        }
        if (hit("[data-restart]")) {
            if (online && !room.isHost) { showToast("Hanya host yang bisa mengulang"); return; }
            startGame(state ? state.gameMode : "solo");
            return;
        }
        if (hit("[data-vpad-toggle]")) { vpadOn = !vpadOn; render(); return; }
        const pad = hit("[data-pad]");
        if (pad) { padAction(pad.dataset.pad); return; }
        const chip = hit("[data-obj]");
        if (chip) {
            if (!canAct()) return;
            selId = selId === chip.dataset.obj ? null : chip.dataset.obj;
            render();
            return;
        }
        const cell = hit("[data-cell]");
        if (cell) {
            const i = Number(cell.dataset.cell);
            cursor = i;
            if (state && state.phase === "pick") tryPlace(i);
            return;
        }
    }

    /* drag & drop (mouse / desktop) */
    function onDragStart(e) {
        const chip = e.target.closest("[data-obj]");
        if (!chip || !canAct()) { e.preventDefault(); return; }
        dragId = chip.dataset.obj;
        selId = dragId;
        try {
            e.dataTransfer.setData("text/plain", dragId);
            e.dataTransfer.effectAllowed = "move";
        } catch (err) { /* abaikan */ }
        chip.classList.add("rw-dragging", "rw-sel");
    }
    function onDragOver(e) {
        if (!canAct() || !dragId) return;
        const cellEl = e.target.closest("[data-cell]");
        if (!cellEl) return;
        const i = Number(cellEl.dataset.cell);
        if (state.placed[i]) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        cellEl.classList.add("rw-over");
    }
    function onDragLeave(e) {
        const cellEl = e.target.closest("[data-cell]");
        if (cellEl) cellEl.classList.remove("rw-over");
    }
    function onDrop(e) {
        const cellEl = e.target.closest("[data-cell]");
        cellEls.forEach((el) => el.classList.remove("rw-over"));
        if (!cellEl || !canAct()) return;
        e.preventDefault();
        let id = dragId;
        try { id = e.dataTransfer.getData("text/plain") || dragId; } catch (err) { /* abaikan */ }
        if (!id) return;
        const i = Number(cellEl.dataset.cell);
        cursor = i;
        selId = id;
        tryPlace(i);
        dragId = null;
    }
    function onDragEnd() {
        dragId = null;
        root.querySelectorAll(".rw-dragging").forEach((el) => el.classList.remove("rw-dragging"));
        cellEls.forEach((el) => el.classList.remove("rw-over"));
        render();
    }

    /* keyboard (desktop): bantuan → cheat → jeda → Escape → aksi game */
    function onKey(e) {
        if (destroyed || !root.isConnected) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key;
        if (k === "h" || k === "H") { toggleHelp(); e.preventDefault(); return; }
        if (k === "c" || k === "C") {
            if (!online && !helpOpen) {
                cheatOpen = !cheatOpen; helpOpen = false; manualPause = false;
                syncPause(); render();
            }
            e.preventDefault(); return;
        }
        if (k === "p" || k === "P") { if (!online) togglePause(); e.preventDefault(); return; }
        if (k === "Escape") {
            if (helpOpen) { toggleHelp(false); cheatOpen = false; syncPause(); render(); }
            else if (cheatOpen) { cheatOpen = false; syncPause(); render(); }
            else if (manualPause) { togglePause(false); }
            else if (selId) { selId = null; render(); }
            e.preventDefault(); return;
        }
        if (k === "r" || k === "R") {
            e.preventDefault();
            if (!online || room.isHost) startGame(state ? state.gameMode : "solo");
            else showToast("Hanya host yang bisa mengulang");
            return;
        }
        if (k === "v" || k === "V") { vpadOn = !vpadOn; render(); e.preventDefault(); return; }
        if (helpOpen || cheatOpen || manualPause) return;
        const phase = state ? state.phase : "lobby";
        if (phase === "lobby") {
            if (k === "Enter" || k === " ") { e.preventDefault(); startGame(online ? "versus" : "solo"); }
            return;
        }
        if (phase === "over") {
            if (k === "Enter" || k === " ") {
                e.preventDefault();
                if (!online || room.isHost) startGame(state.gameMode);
            }
            return;
        }
        if (phase !== "pick") return;
        const w = state.grid;
        const n = w * w;
        if (k === "ArrowUp" || k === "w" || k === "W") { e.preventDefault(); moveCursor(Math.max(0, cursor - w)); return; }
        if (k === "ArrowDown" || k === "s" || k === "S") { e.preventDefault(); moveCursor(Math.min(n - 1, cursor + w)); return; }
        if (k === "ArrowLeft" || k === "a" || k === "A") { e.preventDefault(); moveCursor(Math.max(0, cursor - 1)); return; }
        if (k === "ArrowRight" || k === "d" || k === "D") { e.preventDefault(); moveCursor(Math.min(n - 1, cursor + 1)); return; }
        if (k >= "1" && k <= "9") {
            e.preventDefault();
            const idx = Number(k) - 1;
            if (canAct() && state.tray[idx]) { selId = state.tray[idx]; render(); }
            return;
        }
        if (k === "Enter" || k === " ") { e.preventDefault(); tryPlace(cursor); return; }
    }

    function onVis() { docHidden = document.hidden; syncPause(); }

    /* ---------- init & wiring ---------- */
    buildGrid(4);
    root.addEventListener("click", handleClick);
    root.addEventListener("dragstart", onDragStart);
    root.addEventListener("dragover", onDragOver);
    root.addEventListener("dragleave", onDragLeave);
    root.addEventListener("drop", onDrop);
    root.addEventListener("dragend", onDragEnd);
    document.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVis);

    if (online) {
        track(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = freshState("versus");
            publish();
            // Aksi tamu: playerIndex 1 dipetakan ke kursi sesuai seatSwap.
            track(room.onAction((action) => applyAction(action, seatOf(1))));
        } else {
            track(room.onState((nextState) => {
                if (destroyed) return;
                state = nextState;
                render();
            }));
        }
    } else {
        state = freshState("solo");
        render();
    }
    raf = requestAnimationFrame(tick);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"remember-where"));
            destroyed = true;
            clearTimers();
            cancelAnimationFrame(raf);
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("visibilitychange", onVis);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("dragstart", onDragStart);
            root.removeEventListener("dragover", onDragOver);
            root.removeEventListener("dragleave", onDragLeave);
            root.removeEventListener("drop", onDrop);
            root.removeEventListener("dragend", onDragEnd);
            offs.forEach((f) => { try { f(); } catch (e) { /* abaikan */ } });
        },
        _test: { genRound, isSolvable, memorizeMs, mulberry32, SHAPES, COLORS },
    };
}