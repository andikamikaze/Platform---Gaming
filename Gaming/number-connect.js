/*
  number-connect.js
  - META.id harus sama dengan nama file tanpa .js ("number-connect").
  - Setelah mengubah file ini, jalankan: node tools/build-games-manifest.mjs
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";
import { iconSVG } from "../JS/icons.js";

const GAME_CSS = `
/* ---- number-connect (.ncx-) ---- */
.ncx{--ncx-acc:#0d9488;--ncx-accent:var(--ncx-acc);--ncx-line:#dbe4ee;--ncx-ink:#0f172a;--ncx-mut:#64748b;--ncx-surface:#fff;--ncx-bg:#f8fafc}
.ncx .gui-board-top{z-index:3}
.ncx .gui-ov{z-index:4}
.ncx-dot{width:7px;height:7px;border-radius:50%;background:var(--ncx-acc);flex:none}
.ncx .ncx-status{gap:6px}
.ncx.game-fill>.ncx-board{flex:1 1 auto;min-height:0;aspect-ratio:auto;position:relative;display:flex;align-items:center;justify-content:center;min-width:0;padding:56px 8px 8px;border:1px solid var(--ncx-line);border-radius:12px;overflow:hidden;background:var(--ncx-surface)}
.ncx.game-fill>.ncx-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.ncx svg.ncx-svg{display:block;width:100%;height:100%;max-width:min(100%,560px);max-height:100%;touch-action:none;-webkit-user-select:none;user-select:none}
.ncx svg.ncx-live{cursor:pointer}
.ncx .ncx-cell{fill:#f8fafc}
.ncx .ncx-tile rect{stroke:rgba(15,23,42,.10);stroke-width:1}
.ncx .ncx-tile text{font-family:inherit;font-weight:600;text-anchor:middle;pointer-events:none}
.ncx .ncx-pop{transform-box:fill-box;transform-origin:center;animation:ncx-pop .3s ease-out}
@keyframes ncx-pop{0%{transform:scale(.55)}60%{transform:scale(1.12)}100%{transform:scale(1)}}
.ncx .ncx-line{fill:none;stroke:var(--ncx-acc);stroke-width:3;stroke-linecap:round;stroke-linejoin:round;opacity:.8;pointer-events:none}
.ncx .ncx-hl{fill:rgba(13,148,136,.12);stroke:rgba(13,148,136,.35);stroke-width:1.5;pointer-events:none}
.ncx .ncx-last{fill:none;stroke:var(--ncx-acc);stroke-width:2.5;pointer-events:none}
.ncx .ncx-badge{font-family:inherit;font-size:11px;font-weight:700;fill:#0f766e;text-anchor:middle;pointer-events:none}
.ncx .ncx-cursor{fill:none;stroke:#94a3b8;stroke-width:1.5;stroke-dasharray:4 4;pointer-events:none}
.ncx .ncx-hint{fill:none;stroke:#f59e0b;stroke-width:2;stroke-dasharray:5 4;pointer-events:none}
.ncx .ncx-hintline{fill:none;stroke:#f59e0b;stroke-width:2;stroke-dasharray:5 4;opacity:.7;pointer-events:none}
.ncx .ncx-note{position:absolute;left:50%;bottom:12px;transform:translateX(-50%) translateY(8px);padding:8px 12px;border-radius:10px;background:rgba(15,23,42,.88);color:#fff;font:600 12px/1.3 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;z-index:3;max-width:min(92%,420px);text-align:center}
.ncx .ncx-note.show{opacity:1;transform:translateX(-50%) translateY(0)}
.ncx [data-padwrap].gui-pad{display:none;gap:12px;align-items:center;justify-content:space-between;padding:8px 0 0}
.ncx [data-padwrap].gui-pad.show{display:flex}
.ncx .ncx-dpad{display:grid;grid-template-columns:repeat(3,44px);grid-template-rows:repeat(3,44px);gap:4px}
.ncx .ncx-padacts{display:grid;grid-template-columns:repeat(2,minmax(64px,1fr));gap:8px}
.ncx .ncx-padbtn{min-width:44px;min-height:44px;border:1px solid var(--ncx-line);border-radius:10px;background:var(--ncx-surface);color:var(--ncx-ink);font:600 12px/1 system-ui,sans-serif;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation}
.ncx .ncx-padbtn:active{background:#f1f5f9}
.ncx .ncx-padbtn.go{background:var(--ncx-acc);border-color:var(--ncx-acc);color:#fff}
.ncx-round-body p{margin:0 0 8px;color:var(--gui-muted,#64748b);font:500 13px/1.5 system-ui,sans-serif}
.ncx-round-body p:last-child{margin-bottom:0}
.ncx-round-score{font-weight:700;color:var(--gui-ink,#0f172a)}
`;


export const META = {
    id: "number-connect",
    name: "Number Connect",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Chain equal neighbours — only the last tile doubles. Build the target tile in this singleplayer puzzle.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 5v38M31 5v38M5 17h38M5 31h38"/><polyline points="11,11 24,11 24,24 37,24" opacity=".7"/><text x="11" y="11" dy=".35em" font-size="9" font-family="inherit" text-anchor="middle" fill="currentColor" stroke="none">2</text><text x="24" y="11" dy=".35em" font-size="9" font-family="inherit" text-anchor="middle" fill="currentColor" stroke="none">2</text><text x="24" y="24" dy=".35em" font-size="9" font-family="inherit" text-anchor="middle" fill="currentColor" stroke="none">2</text><text x="37" y="24" dy=".35em" font-size="9" font-weight="700" font-family="inherit" text-anchor="middle" fill="currentColor" stroke="none">4</text></svg>',
    bg: ["#ccfbf1", "#99f6e4"],
    bestKey: "numberConnectBest",
};

const LEVELS = [
  { id:1, target:64, grid:[[2,2,2,4,2,4],[4,4,2,2,4,2],[4,2,2,2,4,2],[2,4,2,2,2,2],[2,2,2,2,2,2],[2,2,2,2,2,2]] },
  { id:2, target:64, grid:[[2,2,2,4,2,4],[2,4,2,2,2,8],[2,2,2,4,2,2],[2,2,2,2,2,2],[2,2,2,2,4,2],[2,4,2,4,4,8]] },
  { id:3, target:64, grid:[[2,2,4,2,2,2],[2,2,4,2,4,4],[8,4,2,2,2,8],[2,4,2,2,2,4],[4,2,4,2,2,4],[2,2,2,2,4,2]] },
  { id:4, target:64, grid:[[2,2,2,8,4,4],[8,2,4,2,2,4],[4,4,2,2,2,4],[4,4,2,2,4,2],[4,8,4,2,2,4],[2,2,2,2,4,2]] },
  { id:5, target:64, grid:[[4,4,2,2,2,4],[4,8,4,2,2,4],[2,2,2,2,4,2],[2,4,2,2,2,2],[2,2,2,4,2,2],[2,2,2,2,2,2]] },
  { id:6, target:64, grid:[[2,4,2,2,4,2],[4,4,2,2,2,2],[4,2,2,2,2,8],[2,2,2,2,8,2],[2,4,2,2,8,2],[2,2,4,2,4,2]] },
  { id:7, target:64, grid:[[4,2,4,2,2,4],[2,4,2,4,2,8],[2,4,2,2,2,2],[2,4,2,2,4,2],[2,2,4,2,2,2],[2,2,2,2,4,2]] },
  { id:8, target:64, grid:[[2,2,2,2,2,4],[4,2,2,2,2,4],[2,4,2,2,2,2],[2,4,2,2,2,2],[2,2,4,2,2,2],[4,4,2,2,2,2]] },
  { id:9, target:64, grid:[[4,2,4,2,2,4],[2,2,4,2,2,2],[2,4,2,2,2,4],[8,2,2,2,2,8],[2,4,4,2,2,4],[2,2,2,2,2,2]] },
  { id:10, target:64, grid:[[2,2,2,4,4,4],[2,2,2,4,2,4],[4,2,4,2,8,2],[2,4,2,2,2,2],[2,2,2,4,2,2],[4,4,2,4,4,2]] },
  { id:11, target:64, grid:[[2,4,2,4,4,2],[2,2,2,2,2,4],[4,2,2,2,4,8],[2,2,4,2,2,2],[8,8,2,4,8,4],[2,4,4,2,4,8]] },
  { id:12, target:64, grid:[[4,2,8,4,8,2],[2,2,2,2,8,4],[4,2,2,4,2,2],[4,4,2,2,2,4],[2,2,8,2,4,2],[4,8,4,2,8,2]] },
  { id:13, target:64, grid:[[4,2,4,2,4,2],[2,2,2,8,2,2],[8,2,2,4,4,2],[2,2,8,4,4,4],[2,4,4,2,4,2],[4,2,2,8,2,2]] },
  { id:14, target:64, grid:[[4,2,4,2,2,2],[2,4,8,8,8,2],[2,2,2,2,2,4],[4,2,2,8,2,2],[2,2,4,2,8,2],[2,2,2,2,2,8]] },
  { id:15, target:64, grid:[[4,4,4,2,2,2],[2,4,8,2,2,2],[2,2,2,2,2,4],[2,4,4,4,2,2],[2,8,2,2,8,2],[2,2,2,2,2,4]] },
  { id:16, target:64, grid:[[4,2,2,8,4,2],[2,2,2,8,2,2],[2,4,4,2,2,2],[2,2,8,2,2,4],[2,8,4,2,2,2],[2,2,2,2,8,4]] },
  { id:17, target:64, grid:[[2,2,2,4,8,8],[2,8,4,8,2,2],[2,2,2,4,2,4],[2,4,2,2,4,4],[4,8,2,8,2,8],[4,2,2,2,2,2]] },
  { id:18, target:64, grid:[[2,4,2,8,4,2],[4,2,8,2,2,2],[4,8,8,4,2,2],[4,4,4,8,2,2],[4,2,2,2,2,4],[2,2,8,4,2,2]] },
  { id:19, target:64, grid:[[2,2,2,4,2,8],[2,8,2,4,8,2],[2,2,4,4,4,8],[4,2,2,8,8,2],[4,2,2,4,2,2],[2,2,2,8,2,4]] },
  { id:20, target:64, grid:[[4,4,2,4,4,4],[4,8,2,2,2,4],[8,2,2,8,2,4],[4,4,2,2,2,8],[2,2,2,2,8,4],[4,2,2,2,2,2]] },
  { id:21, target:128, grid:[[8,8,4,2,8,4],[2,2,2,2,8,4],[2,4,2,2,8,4],[8,2,2,2,2,8],[4,2,4,8,4,2],[2,4,2,2,4,4]] },
  { id:22, target:128, grid:[[4,2,2,2,2,2],[4,4,2,2,8,2],[2,2,2,2,8,4],[4,2,4,8,8,2],[2,2,2,8,8,8],[2,2,2,4,4,2]] },
  { id:23, target:128, grid:[[4,8,4,2,2,4],[4,2,4,4,4,4],[2,2,4,2,2,8],[2,4,2,4,4,2],[8,2,8,4,2,2],[2,2,4,4,8,2]] },
  { id:24, target:128, grid:[[2,8,8,2,4,4],[4,2,2,2,2,2],[2,2,2,2,2,2],[4,2,2,2,2,2],[4,2,4,4,8,2],[2,4,4,4,2,2]] },
  { id:25, target:128, grid:[[2,2,2,4,4,4],[2,2,2,4,4,4],[2,2,2,2,8,2],[8,8,2,8,4,8],[4,2,8,2,2,2],[4,2,4,2,4,4]] },
  { id:26, target:128, grid:[[2,4,8,2,2,8],[2,8,2,2,2,8],[2,2,8,2,2,2],[2,2,2,4,2,2],[2,4,2,4,2,4],[2,2,4,2,8,2]] },
  { id:27, target:128, grid:[[2,2,2,2,4,4],[8,2,8,2,2,4],[4,2,2,2,8,2],[2,2,2,4,2,2],[8,2,8,2,4,8],[4,2,4,8,4,4]] },
  { id:28, target:128, grid:[[4,2,2,2,4,4],[2,4,2,8,2,4],[2,2,2,2,2,2],[4,2,8,2,8,2],[4,4,2,2,4,2],[8,2,4,4,2,2]] },
  { id:29, target:128, grid:[[2,2,4,2,2,8],[4,4,2,4,2,2],[8,4,2,2,2,2],[4,8,4,2,4,2],[2,2,2,4,8,2],[8,2,2,4,4,2]] },
  { id:30, target:128, grid:[[2,8,4,8,2,4],[2,2,8,2,2,2],[4,8,2,8,2,4],[2,2,2,4,8,2],[2,4,2,8,8,2],[8,2,4,4,2,2]] },
  { id:31, target:128, grid:[[8,16,2,2,2,2],[2,4,2,4,8,8],[4,4,8,8,2,2],[4,16,16,4,4,2],[4,2,16,2,8,4],[4,8,4,8,2,4]] },
  { id:32, target:128, grid:[[2,2,2,2,2,2],[2,2,8,2,4,2],[2,4,2,16,4,2],[2,8,2,4,4,4],[16,2,2,4,4,4],[4,4,8,4,8,4]] },
  { id:33, target:128, grid:[[2,2,2,2,2,2],[8,4,4,2,4,2],[2,2,2,2,2,2],[2,4,2,2,8,2],[2,4,2,2,8,4],[2,4,4,4,2,4]] },
  { id:34, target:128, grid:[[2,16,4,2,8,4],[8,2,2,8,8,8],[2,2,4,4,4,4],[16,2,2,2,2,2],[2,4,4,4,2,4],[8,2,8,8,4,2]] },
  { id:35, target:128, grid:[[2,4,4,2,8,4],[2,8,4,8,8,4],[2,2,4,2,4,4],[2,2,4,2,2,2],[2,8,2,2,4,2],[2,2,2,8,4,2]] },
  { id:36, target:128, grid:[[4,2,4,8,4,2],[2,4,4,2,2,2],[8,8,4,8,4,16],[2,4,2,2,4,4],[2,2,8,4,2,8],[2,8,8,4,2,2]] },
  { id:37, target:128, grid:[[2,2,2,8,4,2],[8,8,4,4,4,2],[8,2,2,2,2,2],[2,2,4,2,2,4],[2,16,4,4,8,2],[2,4,4,2,8,8]] },
  { id:38, target:128, grid:[[16,2,2,2,8,4],[4,2,4,2,8,8],[2,2,2,2,16,2],[2,8,4,8,4,4],[16,2,4,8,2,4],[8,2,4,8,8,4]] },
  { id:39, target:128, grid:[[2,16,4,4,2,4],[2,8,4,8,4,8],[2,4,4,2,2,4],[2,8,2,2,4,8],[2,4,2,2,4,4],[8,4,8,8,4,2]] },
  { id:40, target:128, grid:[[8,4,4,4,4,4],[2,2,4,2,2,8],[2,4,4,2,2,2],[16,2,16,2,4,2],[4,4,2,2,4,4],[4,4,4,16,2,2]] },
  { id:41, target:256, grid:[[4,4,2,2,4,4],[2,4,2,4,4,4],[2,2,2,2,4,2],[4,4,2,2,2,16],[8,8,4,4,2,2],[16,8,4,2,2,2]] },
  { id:42, target:256, grid:[[16,2,4,2,4,4],[2,8,2,4,2,2],[2,2,2,4,4,8],[2,4,4,4,4,2],[4,2,16,8,4,4],[2,2,2,8,2,2]] },
  { id:43, target:256, grid:[[8,2,4,4,8,4],[4,8,4,2,2,2],[4,4,8,4,4,2],[16,2,8,4,4,2],[2,4,8,2,4,8],[4,2,4,4,2,4]] },
  { id:44, target:256, grid:[[4,2,2,4,2,4],[4,2,2,2,2,2],[4,4,4,4,16,2],[4,4,2,2,4,8],[2,2,2,2,8,2],[4,2,2,8,8,8]] },
  { id:45, target:256, grid:[[2,4,8,4,4,8],[16,4,4,8,16,4],[2,2,2,8,2,8],[2,2,16,4,4,4],[16,2,2,2,8,2],[2,2,8,2,8,2]] },
  { id:46, target:256, grid:[[2,2,4,2,2,8],[4,2,4,4,2,2],[4,4,2,4,2,16],[2,8,2,2,2,2],[16,4,4,8,4,4],[4,2,2,4,2,2]] },
  { id:47, target:256, grid:[[4,8,8,2,4,2],[8,4,16,4,2,2],[4,2,4,2,4,2],[2,4,2,4,2,2],[4,2,4,4,16,8],[2,4,4,2,2,2]] },
  { id:48, target:256, grid:[[4,4,2,2,2,2],[8,4,4,2,2,4],[8,4,2,2,2,4],[4,8,8,2,8,4],[4,8,2,2,4,2],[8,8,2,4,2,4]] },
  { id:49, target:256, grid:[[4,2,16,2,2,2],[4,4,4,2,8,8],[2,4,2,2,2,2],[2,4,4,8,8,16],[4,2,4,4,2,16],[4,8,8,2,4,16]] },
  { id:50, target:256, grid:[[16,4,2,16,4,2],[8,2,2,8,2,2],[2,4,2,2,4,2],[2,2,4,2,2,4],[8,2,2,2,2,8],[8,2,4,2,8,4]] },
  { id:51, target:256, grid:[[4,2,16,8,4,2],[2,4,2,4,4,8],[2,4,4,4,4,8],[2,8,2,8,2,2],[2,2,2,8,2,2],[4,2,4,2,4,2]] },
  { id:52, target:256, grid:[[4,2,2,2,4,4],[4,4,2,2,4,2],[4,2,8,4,4,2],[2,2,2,8,2,2],[4,8,2,4,2,2],[2,2,4,2,4,4]] },
  { id:53, target:256, grid:[[2,2,8,4,2,2],[2,2,8,2,2,8],[2,4,4,2,4,4],[2,8,2,4,4,8],[2,2,8,4,2,2],[4,16,4,8,16,4]] },
  { id:54, target:256, grid:[[2,4,2,2,4,2],[2,8,8,2,2,2],[2,2,2,2,2,8],[4,2,2,4,2,2],[2,16,2,4,2,2],[4,4,4,4,2,4]] },
  { id:55, target:256, grid:[[4,16,4,4,4,8],[4,2,4,4,4,4],[2,4,2,2,4,2],[2,8,2,8,4,4],[2,4,2,4,4,4],[4,2,8,4,2,8]] },
  { id:56, target:256, grid:[[2,8,2,4,2,4],[8,2,4,2,2,4],[2,8,4,2,2,2],[2,2,8,8,4,2],[2,4,2,2,2,4],[8,2,8,2,4,2]] },
  { id:57, target:256, grid:[[8,8,2,2,4,8],[2,4,8,2,8,2],[8,16,2,2,4,4],[2,4,4,8,2,4],[2,2,4,2,8,4],[2,2,8,4,4,2]] },
  { id:58, target:256, grid:[[2,2,2,4,4,4],[16,2,2,2,4,4],[2,2,4,4,2,4],[2,4,2,2,4,8],[2,4,2,16,2,4],[4,4,2,4,2,4]] },
  { id:59, target:256, grid:[[8,4,4,4,2,2],[4,2,2,2,8,16],[4,16,2,2,4,4],[2,2,2,4,2,4],[4,2,4,2,4,2],[8,8,8,2,8,8]] },
  { id:60, target:256, grid:[[2,4,8,4,8,2],[16,2,8,2,2,16],[2,2,2,4,2,8],[2,8,2,2,2,2],[4,8,4,2,2,16],[2,2,16,8,2,4]] },
  { id:61, target:512, grid:[[8,2,8,2,4,4],[4,8,2,2,2,2],[4,16,8,8,2,2],[4,2,4,4,2,8],[16,2,2,2,4,4],[2,8,4,4,16,2]] },
  { id:62, target:512, grid:[[2,4,8,16,2,2],[2,4,2,2,2,2],[2,2,16,4,2,2],[4,2,4,2,4,4],[8,8,8,4,4,2],[4,2,2,2,2,16]] },
  { id:63, target:512, grid:[[4,16,2,2,4,2],[4,8,8,2,4,2],[16,16,8,2,4,2],[2,4,2,4,16,4],[2,2,2,16,4,4],[8,2,4,2,4,2]] },
  { id:64, target:512, grid:[[8,4,4,8,4,16],[2,2,4,8,8,8],[2,2,4,4,8,8],[4,2,2,4,4,16],[4,8,4,8,4,8],[4,4,4,8,16,8]] },
  { id:65, target:512, grid:[[8,4,4,8,16,2],[2,4,8,8,8,4],[2,4,8,16,4,2],[4,4,4,2,8,2],[2,4,2,4,2,4],[4,8,8,4,2,2]] },
  { id:66, target:512, grid:[[8,2,2,4,2,16],[2,4,2,16,4,4],[4,2,2,16,8,2],[16,8,4,2,2,8],[8,16,8,2,8,16],[2,2,2,8,2,4]] },
  { id:67, target:512, grid:[[8,2,2,2,2,4],[16,16,4,2,4,4],[8,2,4,4,2,8],[4,2,4,2,2,4],[2,4,4,8,4,8],[16,16,4,2,2,8]] },
  { id:68, target:512, grid:[[4,4,4,2,8,4],[2,4,8,2,2,4],[2,2,8,4,4,2],[16,16,2,8,4,4],[4,4,2,2,2,2],[4,2,4,4,8,16]] },
  { id:69, target:512, grid:[[8,2,2,2,2,2],[4,2,4,4,8,2],[2,4,16,2,2,16],[8,4,4,2,2,2],[8,4,8,4,8,8],[4,4,8,2,2,2]] },
  { id:70, target:512, grid:[[8,2,2,4,2,2],[16,4,4,2,2,8],[4,4,4,4,2,4],[4,4,2,16,16,8],[4,4,4,8,2,4],[2,2,2,2,2,2]] },
  { id:71, target:512, grid:[[8,2,8,4,4,2],[8,2,4,8,2,8],[8,4,8,16,4,16],[2,2,4,4,4,16],[8,8,2,2,4,8],[2,4,2,4,4,2]] },
  { id:72, target:512, grid:[[4,8,2,2,8,2],[4,8,2,8,4,2],[4,8,4,2,8,4],[8,2,2,4,2,4],[4,16,4,4,8,2],[2,4,8,4,2,2]] },
  { id:73, target:512, grid:[[2,2,4,2,2,4],[8,2,4,4,8,2],[2,8,8,2,2,4],[2,16,16,4,2,4],[2,8,16,8,4,16],[2,4,2,4,4,4]] },
  { id:74, target:512, grid:[[4,2,8,8,8,2],[4,16,4,16,2,4],[4,2,2,4,8,4],[2,2,4,2,4,4],[16,4,4,2,16,8],[4,2,2,4,8,16]] },
  { id:75, target:512, grid:[[2,16,4,8,4,8],[2,8,8,4,16,2],[2,4,2,2,2,8],[16,4,4,4,2,4],[4,4,2,4,2,4],[2,16,4,2,2,2]] },
  { id:76, target:512, grid:[[8,2,2,4,4,16],[2,2,4,4,4,16],[4,4,8,4,4,16],[2,4,4,16,8,2],[2,2,8,2,4,2],[8,2,4,8,16,4]] },
  { id:77, target:512, grid:[[2,4,4,8,2,2],[16,8,2,4,2,2],[4,8,8,4,4,16],[4,4,2,4,8,16],[16,8,16,16,2,8],[4,8,8,8,2,4]] },
  { id:78, target:512, grid:[[2,2,4,2,16,4],[4,8,2,16,4,4],[2,2,16,4,4,2],[2,2,4,2,2,4],[2,4,8,2,8,4],[4,16,2,16,8,16]] },
  { id:79, target:512, grid:[[4,4,2,4,8,2],[8,16,8,4,8,4],[8,8,8,4,4,2],[2,4,2,4,2,4],[2,2,4,16,2,4],[4,8,4,4,2,4]] },
  { id:80, target:512, grid:[[4,16,8,16,8,2],[2,2,8,4,4,8],[8,4,2,2,4,8],[2,4,8,4,2,2],[8,2,8,4,2,4],[8,2,4,2,8,2]] },
  { id:81, target:512, grid:[[4,2,4,2,2,4],[16,2,4,2,16,2],[2,4,4,2,2,8],[4,4,8,8,16,4],[2,2,8,4,4,4],[2,4,4,8,2,4]] },
  { id:82, target:512, grid:[[2,4,2,2,4,8],[2,2,16,2,8,16],[2,2,8,4,2,2],[2,2,8,2,4,16],[8,4,16,2,8,16],[4,8,4,2,2,2]] },
  { id:83, target:512, grid:[[8,8,4,16,8,2],[2,8,2,2,2,2],[2,4,2,2,2,2],[8,4,8,8,8,2],[2,2,2,4,8,8],[4,2,16,2,4,4]] },
  { id:84, target:512, grid:[[2,4,2,8,2,4],[4,4,2,2,2,16],[4,2,2,16,8,2],[8,16,4,2,2,8],[16,4,4,4,2,2],[2,2,2,16,2,8]] },
  { id:85, target:512, grid:[[2,4,4,4,8,8],[2,4,4,2,2,16],[16,2,2,4,2,8],[4,4,4,8,4,4],[4,16,2,2,16,2],[4,4,2,8,8,2]] },
  { id:86, target:1024, grid:[[2,16,2,8,4,16],[2,16,4,2,2,2],[4,4,8,2,2,16],[4,2,2,8,4,8],[8,4,8,4,4,4],[4,4,2,8,16,2]] },
  { id:87, target:1024, grid:[[4,4,4,4,4,8],[2,2,8,4,4,4],[8,8,16,4,8,4],[2,4,2,4,8,4],[2,2,4,2,2,4],[4,2,4,2,8,2]] },
  { id:88, target:1024, grid:[[4,4,4,4,4,2],[4,4,16,8,2,4],[4,2,8,16,4,2],[4,2,2,16,4,8],[4,2,4,2,4,2],[4,2,8,4,2,2]] },
  { id:89, target:1024, grid:[[16,4,16,2,8,2],[2,4,8,16,2,4],[2,8,4,2,16,4],[2,4,16,2,2,8],[4,4,8,16,4,8],[2,8,2,2,2,4]] },
  { id:90, target:1024, grid:[[2,4,2,16,4,16],[4,2,8,16,4,2],[16,8,2,2,2,8],[4,2,8,2,2,8],[16,4,4,4,4,2],[4,4,4,16,8,2]] },
  { id:91, target:1024, grid:[[4,8,2,8,2,4],[8,8,8,2,2,16],[8,4,4,2,2,2],[2,2,4,8,2,2],[4,2,2,4,8,2],[16,8,8,8,2,4]] },
  { id:92, target:1024, grid:[[16,2,2,8,8,2],[8,8,8,8,2,4],[4,8,2,8,8,8],[2,8,2,4,4,4],[2,2,4,8,8,16],[4,2,16,2,8,2]] },
  { id:93, target:1024, grid:[[4,16,4,2,2,8],[2,4,4,4,2,8],[4,4,8,4,2,2],[4,4,2,2,8,4],[4,4,2,8,8,4],[4,8,2,8,16,4]] },
  { id:94, target:1024, grid:[[4,8,2,4,2,4],[16,4,8,2,4,8],[4,16,2,4,16,4],[4,4,4,4,2,4],[4,2,2,4,2,2],[2,16,8,8,16,4]] },
  { id:95, target:1024, grid:[[4,4,2,4,2,4],[2,4,2,2,2,2],[8,2,4,8,4,4],[4,4,4,2,4,8],[2,16,8,16,8,2],[2,4,2,2,4,2]] },
  { id:96, target:1024, grid:[[4,16,16,8,4,4],[16,4,16,8,4,2],[4,2,16,8,2,2],[8,2,2,2,2,2],[16,16,16,8,8,2],[2,8,4,4,8,4]] },
  { id:97, target:1024, grid:[[2,4,16,2,4,8],[8,4,8,2,16,8],[4,2,16,8,2,4],[2,4,8,4,2,2],[4,16,2,2,4,2],[8,4,4,4,4,2]] },
  { id:98, target:1024, grid:[[4,16,8,16,4,2],[2,4,4,2,16,4],[2,16,4,4,4,8],[8,2,4,4,4,4],[16,4,4,4,4,2],[4,2,8,2,4,2]] },
  { id:99, target:1024, grid:[[4,8,4,8,16,2],[4,16,8,2,8,2],[4,4,4,16,2,8],[4,4,8,2,4,16],[4,4,2,4,8,2],[2,4,2,16,2,8]] },
  { id:100, target:1024, grid:[[16,2,4,2,2,2],[4,2,2,4,2,2],[2,16,8,8,8,2],[8,2,4,2,2,2],[2,8,2,4,8,2],[2,2,2,2,4,8]] },
];

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"number-connect"), GAME_CSS);
    const { onExit = () => { }, category = META.category } = context;
    let state = null;
    let solution = null;
    let disposed = false;

    /* ================= UI state (lokal) ================= */
    let sel = [];
    let cursor = { r: 0, c: 0 };
    let hint = null;
    let overlay = null; // "round" | null
    let cheatsOpen = false, helpOpen = true, paused = false;
    let dragging = false, gesture = "", downCell = null, dragMoved = false;
    let builtKey = "";
    let prevStatus = "", prevRound = 0;
    let padOn = false, padConsumed = false;
    const padHold = { delay: null, repeat: null };
    let campaign = loadCampaign();
    let best = campaign.bestScore || 0;

    /* Timer sadar-pause. */
    const timers = new Map();
    let deferredTimers = [];
    let pauseStart = 0, pauseOffset = 0;
    const nowMs = () => Date.now() - pauseOffset;

    function later(key, fn, ms) {
        clearTimer(key);
        if (paused) { deferredTimers.push({ key, fn, wait: Math.max(0, ms) }); return; }
        const id = setTimeout(() => {
            timers.delete(key);
            if (!disposed && !paused) fn();
        }, ms);
        timers.set(key, { id, due: nowMs() + ms, fn });
    }
    function clearTimer(key) {
        const rec = timers.get(key);
        if (rec) { clearTimeout(rec.id); timers.delete(key); }
        deferredTimers = deferredTimers.filter((t) => t.key !== key);
    }
    function clearTimers() {
        for (const rec of timers.values()) clearTimeout(rec.id);
        timers.clear();
        deferredTimers = [];
    }
    function pauseTimers() {
        const now = nowMs();
        for (const [key, rec] of timers) {
            clearTimeout(rec.id);
            deferredTimers.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        timers.clear();
    }
    function resumeTimers() {
        const queue = deferredTimers;
        deferredTimers = [];
        for (const t of queue) later(t.key, t.fn, t.wait);
    }

    /* ================= shell ================= */
    const kitUI = createGameShell(root, {
        prefix: "ncx",
        boardClass: "ncx-board",
        category: category || META.category,
        hud: {
            keys: { level: "level", best: "best", score: "score", moves: "moves" },
            hiddenChips: ["time"],
        },
        info: [
            { raw: "<span class=\"gui-chip ncx-status\" data-hud=\"status\"><i class=\"ncx-dot\" aria-hidden=\"true\"></i><span data-status=\"\">Ready</span></span>" },
            { raw: "<span class=\"gui-chip\">TARGET <b data-hud=\"target\">64</b></span>" },
            { raw: "<span class=\"gui-chip\">ROUND <b data-hud=\"round\">1</b></span>" },
        ],
        controls: [
            { label: "Undo", icon: "rotateCcw", attrs: { "data-act": "undo" } },
            { label: "Clear", attrs: { "data-act": "clear" } },
            { label: "Merge", variant: "gui-primary", attrs: { "data-act": "confirm" } },
            { label: "Next", attrs: { "data-act": "next", "data-next": "" }, hidden: true },
            { label: "Pad", attrs: { "data-act": "pad" } },
        ],
        board: {
            type: "builder",
            build(board) {
                board.insertAdjacentHTML("beforeend",
                    '<svg class="ncx-svg" viewBox="0 0 402 402" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Number Connect board">' +
                    '<g data-layer="bg"></g><g data-layer="tiles"></g><g data-layer="path"></g></svg>' +
                    '<div class="ncx-note" data-note="" aria-live="polite"></div>');
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    { title: "How to play", items: [
                        "Chain <b>two or more equal</b> tiles. Steps are orthogonal only — <b>no diagonals</b>.",
                        "On confirm, <b>only the last tile is multiplied by 2, exactly once</b> — a longer chain never multiplies more.",
                        "Connected tiles are <b>not deleted</b> and no new tiles drop in. You score the new value.",
                        "Reach the target to win the round. If no adjacent equal pair remains, the round ends.",
                        "Use <b>Undo</b> to step back in the current chain, or <b>Clear</b> to remove it.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
            cheat: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheat-close",
                cardActions: [
                    { key: "cheat", value: "hint", label: "Show hint" },
                    { key: "cheat", value: "best", label: "Play best move" },
                    { key: "cheat", value: "double", label: "Double tile" },
                    { key: "cheat", value: "score", label: "+500 score" },
                    { key: "cheat", value: "target", label: "Place target" },
                    { key: "cheat", value: "reshuffle", label: "New board" },
                    { key: "cheat", value: "skip", label: "Skip level" },
                ],
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            round: {
                title: "<span data-round=\"title\">Round over</span>",
                body: "<div class=\"ncx-round-body\"><p data-round=\"sub\">…</p><p class=\"ncx-round-score\" data-round=\"score\"></p></div>",
                actions: [
                    { label: "View board", attrs: ' data-act="ov-close"' },
                    { label: "Restart", attrs: ' data-act="restart"' },
                ],
                primary: "Next round", primaryAction: "next",
            },
        },
        pad: {
            build(padEl) {
                padEl.setAttribute("data-padwrap", "");
                padEl.insertAdjacentHTML("beforeend",
                    '<div class="ncx-dpad">' +
                    `<span></span><button class="ncx-padbtn" type="button" data-pad="up" aria-label="Move up">${iconSVG("chevronUp", { size: 20 })}</button><span></span>` +
                    `<button class="ncx-padbtn" type="button" data-pad="left" aria-label="Move left">${iconSVG("chevronLeft", { size: 20 })}</button><span></span>` +
                    `<button class="ncx-padbtn" type="button" data-pad="right" aria-label="Move right">${iconSVG("chevronRight", { size: 20 })}</button><span></span>` +
                    `<button class="ncx-padbtn" type="button" data-pad="down" aria-label="Move down">${iconSVG("chevronDown", { size: 20 })}</button><span></span>` +
                    '</div><div class="ncx-padacts">' +
                    '<button class="ncx-padbtn" type="button" data-pad="pick">Pick</button>' +
                    '<button class="ncx-padbtn go" type="button" data-pad="merge">Merge</button>' +
                    '<button class="ncx-padbtn" type="button" data-pad="undo">Undo</button>' +
                    '<button class="ncx-padbtn" type="button" data-pad="clear">Clear</button>' +
                    '</div>');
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
    if (pb && !root.querySelector('[data-pause-icon]')) {
      const w = document.createElement("span"); w.setAttribute("data-pause-icon", "");
      const svgEl = pb.querySelector("svg"); if (svgEl) w.appendChild(svgEl);
      pb.prepend(w);
    }
  })();
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("ncx-btn-label"));


    /* ================= refs ================= */
    const $ = (s, r) => (r || root).querySelector(s);
    const appEl = $(".ncx");
    const board = $("[data-board]");
    const svg = $(".ncx-svg");
    const gBg = $('[data-layer="bg"]');
    const gTiles = $('[data-layer="tiles"]');
    const gPath = $('[data-layer="path"]');
    const statusEl = $("[data-status]");
    const noteEl = $("[data-note]");
    const padWrap = $("[data-padwrap]");
    const btnConfirm = $('[data-act="confirm"]');
    const btnClear = $('[data-act="clear"]');
    const btnUndo = $('[data-act="undo"]');
    const btnNext = $("[data-next]");
    const btnPad = $('[data-act="pad"]');
    const btnPause = $('[data-pause]');
    const btnCheats = $('[data-cheats]');
    const ovz = {
        help: $('[data-ov="help"]'),
        cheat: $('[data-ov="cheat"]'),
        round: $('[data-ov="round"]'),
        pause: $('[data-ov="pause"]'),
    };
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, parent) => {
        const el = document.createElementNS(NS, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(el);
        return el;
    };

    /* ================= constants ================= */
    const N = 6, PAD = 6, CELL = 60, STEP = 66, VW = 402;
    const TARGETS = [64, 128, 256, 512, 1024, 2048];
    const CAMPAIGN_KEY = "numberConnectCampaign_v1";
    const CAMPAIGN_SCHEMA = 1;
    const COLORS = {
        2: "#ffffff", 4: "#f8fafc", 8: "#f1f5f9", 16: "#e2e8f0",
        32: "#ccfbf1", 64: "#99f6e4", 128: "#5eead4", 256: "#2dd4bf",
        512: "#14b8a6", 1024: "#0d9488", 2048: "#0f766e", 4096: "#115e59", 8192: "#134e4a",
    };
    const targetForLevel = (lv) => {
        if (lv <= LEVELS.length) return LEVELS[lv - 1].target;
        if (lv <= 150) return 512;
        if (lv <= 220) return 1024;
        return 2048;
    };
    const targetFor = targetForLevel;
    const loadCampaign = () => {
        try {
            const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "{}");
            if (raw && raw.schema === CAMPAIGN_SCHEMA) {
                return {
                    schema: CAMPAIGN_SCHEMA,
                    unlocked: Math.max(1, Math.min(LEVELS.length + 1, Math.floor(Number(raw.unlocked) || 1))),
                    bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
                };
            }
        } catch (e) { /* ignore */ }
        return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestScore: 0 };
    };
    const saveCampaign = (p) => {
        try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ ...p, schema: CAMPAIGN_SCHEMA })); } catch (e) { /* ignore */ }
    };
    const xOf = (c) => PAD + c * STEP, yOf = (r) => PAD + r * STEP;
    const cxOf = (c) => xOf(c) + CELL / 2, cyOf = (r) => yOf(r) + CELL / 2;
    const fsOf = (v) => (v < 100 ? 22 : v < 1000 ? 19 : 16);
    const colorOf = (v) => COLORS[v] || "#134e4a";
    const textOf = (v) => (v >= 256 ? "#ffffff" : "#0f172a");
    const clampName = (s) => (String(s || "Player").replace(/[<>]/g, "").trim().slice(0, 20) || "Player");
    const cloneGrid = (g) => g.map((row) => row.slice());
    const sameCell = (a, b) => a.r === b.r && a.c === b.c;
    const adjacent = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1; // tanpa diagonal
    const inSel = (cell) => sel.some((p) => sameCell(p, cell));

    for (let r = 0; r < N; r++)
        for (let c = 0; c < N; c++)
            mk("rect", { x: xOf(c), y: yOf(r), width: CELL, height: CELL, rx: 10, class: "ncx-cell" }, gBg);

    /* ================= pure rules ================= */
    function pathValid(g, path) {
        if (!Array.isArray(path) || path.length < 2 || !g || !g.length) return false;
        const seen = Object.create(null);
        let prev = null;
        for (const raw of path) {
            if (!raw || typeof raw.r !== "number" || typeof raw.c !== "number") return false;
            const p = { r: raw.r, c: raw.c };
            if (p.r < 0 || p.c < 0 || p.r >= N || p.c >= N) return false;
            if (g[p.r][p.c] == null) return false;
            const key = p.r * 100 + p.c;
            if (seen[key]) return false;
            seen[key] = true;
            if (prev) {
                if (!adjacent(prev, p)) return false;                 // ortogonal saja
                if (g[prev.r][prev.c] !== g[p.r][p.c]) return false;  // nilai harus sama
            }
            prev = p;
        }
        return true;
    }

    // Aturan baru: TIDAK ada sel yang dihapus. Hanya sel terakhir ×2, satu kali,
    // berapa pun panjang rantainya. Tidak ada gravitasi / refill.
    function applyMerge(g, path) {
        const out = cloneGrid(g);
        if (!pathValid(g, path)) return { grid: out, gained: 0, at: null };
        const last = path[path.length - 1];
        const v = g[path[0].r][path[0].c];
        out[last.r][last.c] = v * 2;
        return { grid: out, gained: v * 2, at: { r: last.r, c: last.c } };
    }

    function hasAnyMove(g) {
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                const v = g[r][c];
                if (v == null) continue;
                if (r + 1 < N && g[r + 1][c] === v) return true;
                if (c + 1 < N && g[r][c + 1] === v) return true;
            }
        return false;
    }

    function listPairs(g) {
        const out = [];
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                const v = g[r][c];
                if (v == null) continue;
                if (r + 1 < N && g[r + 1][c] === v) {
                    out.push({ a: { r, c }, b: { r: r + 1, c }, v });
                    out.push({ a: { r: r + 1, c }, b: { r, c }, v });
                }
                if (c + 1 < N && g[r][c + 1] === v) {
                    out.push({ a: { r, c }, b: { r, c: c + 1 }, v });
                    out.push({ a: { r, c: c + 1 }, b: { r, c }, v });
                }
            }
        return out;
    }

    function scoreMove(g, p, mx) {
        const nv = p.v * 2;
        let sc = p.v * 4;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dr, dc] of dirs) {
            const rr = p.b.r + dr, cc = p.b.c + dc;
            if (rr >= 0 && cc >= 0 && rr < N && cc < N && !(rr === p.a.r && cc === p.a.c) && g[rr][cc] === nv) sc += 3;
        }
        if (nv > mx) sc += 2;
        return sc;
    }

    const maxOf = (g) => { let m = 0; for (const row of g) for (const v of row) if (v > m) m = v; return m; };

    /* ================= solvable level generator =================
       Papan acak diverifikasi dengan rollout greedy acak sampai target
       tercapai; jalur kemenangan disimpan sebagai sertifikat. Distribusi
       angka diperkaya per level. Fallback: papan "subur" semua 2 yang
       juga diverifikasi (praktis selalu lolos). */
    function spawnVal(level, target) {
        const r = Math.random();
        const t = target || targetForLevel(level);
        let p2, p4, p8, p16;
        if (t <= 64) { p2 = 0.62; p4 = 0.30; p8 = 0.08; p16 = 0; }
        else if (t <= 128) { p2 = 0.52; p4 = 0.34; p8 = 0.14; p16 = 0; }
        else if (t <= 256) { p2 = 0.44; p4 = 0.36; p8 = 0.18; p16 = 0.02; }
        else if (t <= 512) { p2 = 0.36; p4 = 0.38; p8 = 0.22; p16 = 0.04; }
        else { p2 = 0.30; p4 = 0.36; p8 = 0.26; p16 = 0.08; }
        const roll = r;
        if (roll < p2) return 2;
        if (roll < p2 + p4) return 4;
        if (roll < p2 + p4 + p8) return 8;
        return 16;
    }

    function findSolution(grid, target, rollouts = 40, cap = 320, budgetMs = 260) {
        const t0 = nowMs();
        for (let t = 0; t < rollouts; t++) {
            if (nowMs() - t0 > budgetMs) return null;
            const g = cloneGrid(grid);
            const moves = [];
            for (let s = 0; s < cap; s++) {
                const ps = listPairs(g);
                if (!ps.length) break;
                const mx = maxOf(g);
                let bestP = null, bestS = -Infinity;
                for (const p of ps) {
                    const sc = scoreMove(g, p, mx) + Math.random() * 2.5;
                    if (sc > bestS) { bestS = sc; bestP = p; }
                }
                g[bestP.b.r][bestP.b.c] = bestP.v * 2;
                moves.push([{ r: bestP.a.r, c: bestP.a.c }, { r: bestP.b.r, c: bestP.b.c }]);
                if (bestP.v * 2 >= target) return moves;
            }
        }
        return null;
    }

    function generateBoard(level, target) {
        const t0 = nowMs();
        const tgt = target || targetForLevel(level);
        const attempts = tgt >= 1024 ? 16 : 10;
        const budgetMs = tgt >= 1024 ? 700 : 400;
        const rollouts = tgt >= 1024 ? 60 : 40;
        const cap = tgt >= 1024 ? 500 : 320;
        for (let att = 0; att < attempts && nowMs() - t0 < budgetMs; att++) {
            const g = [];
            for (let r = 0; r < N; r++) {
                const row = [];
                for (let c = 0; c < N; c++) row.push(spawnVal(level, tgt));
                g.push(row);
            }
            const sol = findSolution(g, tgt, rollouts, cap, tgt >= 1024 ? 180 : 120);
            if (sol) return { grid: g, solution: sol };
        }
        const g = Array.from({ length: N }, () => new Array(N).fill(2));
        return { grid: g, solution: findSolution(g, tgt, 220, 700, 1200) };
    }

    function getLevelConfig(lv) {
        const n = Math.max(1, lv | 0);
        if (n <= LEVELS.length) {
            const preset = LEVELS[n - 1];
            return {
                level: n,
                target: preset.target,
                grid: cloneGrid(preset.grid),
                predefined: true,
            };
        }
        const target = targetForLevel(n);
        const gen = generateBoard(n, target);
        return {
            level: n,
            target,
            grid: gen.grid,
            solution: gen.solution,
            predefined: false,
        };
    }

    function bestMoveFor(g, target) {
        const sol = findSolution(g, target, 20, 300, 140);
        if (sol) return sol[0];
        const ps = listPairs(g);
        if (!ps.length) return null;
        const mx = maxOf(g);
        let bestP = null, bestS = -Infinity;
        for (const p of ps) {
            const sc = scoreMove(g, p, mx) + Math.random() * 0.5;
            if (sc > bestS) { bestS = sc; bestP = p; }
        }
        return [bestP.a, bestP.b];
    }

    /* ================= state helpers ================= */
    const canAct = () =>
        Boolean(state) && state.status === "playing" && !paused && !helpOpen && !cheatsOpen;

    function persistCampaign() {
        campaign.unlocked = Math.max(campaign.unlocked || 1, Math.min(LEVELS.length + 1, (state && state.level) ? state.level + (state.status === "round" && state.reason === "target" ? 1 : 0) : 1));
        campaign.bestScore = Math.max(campaign.bestScore || 0, best || 0, (state && state.score) || 0);
        saveCampaign(campaign);
    }

    function startRound(lv) {
        const cfg = getLevelConfig(lv);
        solution = cfg.solution || findSolution(cfg.grid, cfg.target, 60, 500, tgtBudget(cfg.target));
        state.level = cfg.level;
        state.target = cfg.target;
        state.predefined = !!cfg.predefined;
        state.grid = cfg.grid;
        state.boardId++;
        state.round++;
        state.moves = 0;
        state.status = "playing";
        state.reason = "";
        state.last = null;
        sel = []; hint = null;
    }

    function tgtBudget(t) { return t >= 1024 ? 260 : 180; }

    function initMatch(startLevel) {
        campaign = loadCampaign();
        best = campaign.bestScore || 0;
        const lv = Math.max(1, Math.min(LEVELS.length + 1, Math.floor(Number(startLevel || campaign.unlocked || 1))));
        state = {
            v: 2,
            boardId: 0, round: 0, level: lv, target: targetForLevel(lv), predefined: lv <= LEVELS.length,
            grid: null,
            status: "playing", reason: "",
            score: 0, moves: 0, last: null,
        };
        startRound(lv);
        sel = []; hint = null; cursor = { r: 0, c: 0 };
    }

    function endRound(reason) {
        state.status = "round";
        state.reason = reason;
        sel = []; hint = null;
        if (reason === "target") {
            campaign.unlocked = Math.max(campaign.unlocked || 1, Math.min(LEVELS.length + 1, state.level + 1));
        }
        campaign.bestScore = Math.max(campaign.bestScore || 0, best || 0, state.score || 0);
        saveCampaign(campaign);
    }

    function mergeIntoState(path) {
        const res = applyMerge(state.grid, path);
        if (!res.at) return false;
        state.grid = res.grid;
        state.score += res.gained;
        state.moves++;
        state.last = { r: res.at.r, c: res.at.c, seq: state.round * 1000 + state.moves };
        sel = []; hint = null;
        if (res.gained >= state.target) { endRound("target"); return true; }
        if (!hasAnyMove(state.grid)) { endRound("freeze"); return true; }
        return true;
    }

    /* ================= rendering ================= */
    function renderTiles() {
        const key = state.boardId + "|" + state.moves + "|" + state.level + "|" + state.round;
        if (key === builtKey) return;
        builtKey = key;
        gTiles.innerHTML = "";
        const tgt = state.target;
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                const v = state.grid[r][c];
                if (v == null) continue;
                const isPop = state.last && state.last.r === r && state.last.c === c;
                const g = mk("g", { class: "ncx-tile" + (isPop ? " ncx-pop" : "") }, gTiles);
                mk("rect", {
                    x: xOf(c), y: yOf(r), width: CELL, height: CELL, rx: 10,
                    fill: colorOf(v),
                    stroke: v >= tgt ? "#f59e0b" : "rgba(15,23,42,.10)",
                    "stroke-width": v >= tgt ? 2 : 1,
                }, g);
                const t = mk("text", {
                    x: cxOf(c), y: cyOf(r), dy: ".35em",
                    "font-size": fsOf(v), fill: textOf(v),
                }, g);
                t.textContent = v;
            }
    }

    function renderPath() {
        gPath.innerHTML = "";
        if (!state || !state.grid) return;
        if (hint) {
            for (const p of [hint.a, hint.b])
                mk("rect", { x: xOf(p.c) + 2, y: yOf(p.r) + 2, width: CELL - 4, height: CELL - 4, rx: 9, class: "ncx-hint" }, gPath);
            mk("polyline", {
                points: cxOf(hint.a.c) + "," + cyOf(hint.a.r) + " " + cxOf(hint.b.c) + "," + cyOf(hint.b.r),
                class: "ncx-hintline",
            }, gPath);
        }
        for (const p of sel)
            mk("rect", { x: xOf(p.c), y: yOf(p.r), width: CELL, height: CELL, rx: 10, class: "ncx-hl" }, gPath);
        if (sel.length >= 2)
            mk("polyline", { points: sel.map((p) => cxOf(p.c) + "," + cyOf(p.r)).join(" "), class: "ncx-line" }, gPath);
        if (sel.length) {
            const l = sel[sel.length - 1];
            mk("rect", { x: xOf(l.c) + 4, y: yOf(l.r) + 4, width: CELL - 8, height: CELL - 8, rx: 8, class: "ncx-last" }, gPath);
            const badge = mk("text", { x: cxOf(l.c), y: yOf(l.r) - 3, class: "ncx-badge" }, gPath);
            badge.textContent = "×2";
        }
        mk("rect", { x: xOf(cursor.c) + 1, y: yOf(cursor.r) + 1, width: CELL - 2, height: CELL - 2, rx: 9, class: "ncx-cursor" }, gPath);
        updateControls();
    }

    function updateControls() {
        const ok = canAct();
        btnConfirm.disabled = !(ok && sel.length >= 2);
        btnClear.disabled = !(sel.length > 0 || !ok);
        btnUndo.disabled = !(sel.length > 0 || !ok);
        btnNext.hidden = !(state && state.status === "round") || cheatsOpen || helpOpen || paused;
        svg.classList.toggle("ncx-live", ok);
        // update the label span, never button.textContent — the icon must survive
        const pLabel = btnPause.querySelector(".ncx-btn-label");
        if (pLabel) pLabel.textContent = paused ? "Resume" : "Pause";
        btnPause.setAttribute("aria-label", paused ? "Resume" : "Pause");
        btnPause.title = paused ? "Resume (P)" : "Pause (P)";
        btnPause.disabled = false;
        btnCheats.classList.toggle("on", cheatsOpen);
    }

    function renderOverlays() {
        ovz.help.hidden = !helpOpen;
        ovz.cheat.hidden = !cheatsOpen || helpOpen;
        ovz.pause.hidden = !paused || cheatsOpen || helpOpen;
        ovz.round.hidden = overlay !== "round" || cheatsOpen || helpOpen || paused;
        if (overlay === "round" && state) {
            const tgt = state.target;
            const won = state.reason === "target";
            const nextLv = state.level + 1;
            const nextTgt = targetForLevel(nextLv);
            const milestone = won && state.level === 100;
            $('[data-round="title"]').textContent = won ? (milestone ? "Level 100 complete!" : "Target reached") : "Board frozen";
            $('[data-round="sub"]').textContent = won
                ? (milestone
                    ? "You cleared the final handcrafted level. Endless mode starts at level 101."
                    : "You built the " + tgt + " tile." + (state.level > 100 ? " Endless level cleared." : ""))
                : "No adjacent equal tiles left. Try the next round or restart.";
            $('[data-round="score"]').textContent = "Score " + state.score + " · Moves " + state.moves;
            const nb = ovz.round.querySelector('[data-ui-action="next"], [data-next]');
            if (nb) nb.textContent = (nextLv > 100 ? "Next endless — target " : "Next round — target ") + nextTgt;
        }
    }

    function render() {
        if (disposed) return;
        if (!state || !state.grid) {
            statusEl.textContent = "Loading...";
            gTiles.innerHTML = ""; gPath.innerHTML = "";
            updateControls(); renderOverlays();
            return;
        }
        if (state.status === "round" && prevStatus !== "round") overlay = "round";
        if (state.status === "playing" && overlay === "round") overlay = null;
        prevRound = state.round;
        prevStatus = state.status;

        renderTiles();
        renderPath();

        $('[data-hud="level"]').textContent = state.level;
        $('[data-hud="score"]').textContent = state.score;
        $('[data-hud="moves"]').textContent = state.moves;
        $('[data-hud="target"]').textContent = state.target;
        $('[data-hud="round"]').textContent = state.round;
        if (state.score > best) {
            best = state.score;
            campaign.bestScore = best;
            saveCampaign(campaign);
        }
        $('[data-hud="best"]').textContent = best;

        let status;
        if (paused) status = "Paused";
        else if (state.status === "round") status = state.reason === "target" ? "Target reached" : "Board frozen";
        else status = "Your turn";
        statusEl.textContent = status;
        appEl.classList.remove("wait");

        updateControls();
        renderOverlays();
    }

    function note(msg) {
        noteEl.textContent = msg;
        noteEl.classList.add("show");
        later("note", () => noteEl.classList.remove("show"), 2600);
    }

    /* ================= actions ================= */
    function applyAction(action) {
        if (!state || !action || typeof action.type !== "string") return;
        switch (action.type) {
            case "merge": {
                if (state.status !== "playing") return;
                if (!pathValid(state.grid, action.path)) return;
                mergeIntoState(action.path.map((p) => ({ r: p.r, c: p.c })));
                render();
                return;
            }
            case "next": {
                if (state.status !== "round") return;
                startRound(state.level + 1);
                overlay = null;
                render();
                return;
            }
            case "restart": {
                initMatch(1);
                overlay = null;
                render();
                return;
            }
            case "cheat": {
                const kind = action.kind;
                const playing = state.status === "playing";
                const cell = action.cell && typeof action.cell.r === "number" &&
                    action.cell.r >= 0 && action.cell.r < N && action.cell.c >= 0 && action.cell.c < N
                    ? { r: action.cell.r, c: action.cell.c } : { r: cursor.r, c: cursor.c };
                if (kind === "best") {
                    if (!playing) return;
                    const mv = bestMoveFor(state.grid, state.target);
                    if (mv) mergeIntoState(mv);
                    render();
                    return;
                }
                if (kind === "double") {
                    if (!playing) return;
                    const nv = state.grid[cell.r][cell.c] * 2;
                    state.grid[cell.r][cell.c] = nv;
                    state.score += nv;
                    state.moves++;
                    state.last = { r: cell.r, c: cell.c, seq: state.round * 1000 + state.moves };
                    hint = null;
                    if (nv >= state.target) endRound("target");
                    else if (!hasAnyMove(state.grid)) endRound("freeze");
                    render();
                    return;
                }
                if (kind === "score") {
                    if (!playing) return;
                    state.score += 500;
                    render();
                    return;
                }
                if (kind === "target") {
                    if (!playing) return;
                    const tgt = state.target;
                    state.grid[cell.r][cell.c] = tgt;
                    state.score += tgt;
                    state.moves++;
                    state.last = { r: cell.r, c: cell.c, seq: state.round * 1000 + state.moves };
                    endRound("target");
                    render();
                    return;
                }
                if (kind === "reshuffle") {
                    if (!playing) return;
                    const gen = generateBoard(state.level, state.target);
                    solution = gen.solution;
                    state.grid = gen.grid;
                    state.boardId++;
                    state.last = null;
                    sel = []; hint = null;
                    render();
                    return;
                }
                if (kind === "skip") {
                    if (state.status !== "playing" && state.status !== "round") return;
                    startRound(state.level + 1);
                    overlay = null;
                    render();
                    return;
                }
                return;
            }
        }
    }

    function submitAction(action) {
        applyAction(action);
    }

    /* ================= local interactions ================= */
    function submitMerge() {
        if (!canAct() || sel.length < 2 || !pathValid(state.grid, sel)) return;
        const path = sel.map((p) => ({ r: p.r, c: p.c }));
        sel = []; hint = null;
        submitAction({ type: "merge", path });
    }

    function clearSel() { sel = []; renderPath(); }
    function undoSel() { if (sel.length) { sel.pop(); renderPath(); } }

    function moveCursor(dr, dc) {
        cursor = {
            r: Math.max(0, Math.min(N - 1, cursor.r + dr)),
            c: Math.max(0, Math.min(N - 1, cursor.c + dc)),
        };
        renderPath();
    }

    function pickAtCursor() {
        if (!canAct()) { note(paused ? "Resume the game first" : "Not available now"); return; }
        const cell = { r: cursor.r, c: cursor.c };
        if (!sel.length) { sel = [cell]; renderPath(); return; }
        const last = sel[sel.length - 1];
        if (sameCell(last, cell)) {
            if (sel.length >= 2) submitMerge();
            else note("Pick a neighbouring equal tile first");
            return;
        }
        if (sel.length >= 2 && sameCell(sel[sel.length - 2], cell)) { sel.pop(); renderPath(); return; }
        const v = state.grid[cell.r][cell.c];
        if (!inSel(cell) && v != null && state.grid[last.r][last.c] === v && adjacent(last, cell)) {
            sel.push(cell); renderPath(); return;
        }
        note("Pick an adjacent tile with the same number");
    }

    function doCheat(kind) {
        if (!state) return;
        if (paused) { note("Resume the game first"); return; }
        cheatsOpen = false; // tutup panel cheat sebelum mengeeks aksi/giliran
        render();
        if (kind === "hint") {
            if (state.status !== "playing") { note("Start a round first"); return; }
            const mv = bestMoveFor(state.grid, state.target);
            if (!mv) { note("No merge available — try Reshuffle"); return; }
            hint = { a: mv[0], b: mv[1] };
            renderPath();
            note("Hint: merge the highlighted pair");
            return;
        }
        if (kind === "best" && !canAct()) { note("Not available now"); return; }
        submitAction({ type: "cheat", kind, cell: { r: cursor.r, c: cursor.c } });
        const labels = {
            best: "Cheat: best move played", double: "Cheat: tile doubled",
            score: "Cheat: +500 points", target: "Cheat: target placed",
            reshuffle: "Cheat: fresh solvable board", skip: "Cheat: level skipped",
        };
        note(labels[kind] || "Cheat applied");
    }

    /* ================= pointer input (drag + click-click) ================= */
    function cellAt(e) {
        // board mengisi tinggi window; SVG menjaga rasio 1:1 via xMidYMid meet,
        // jadi hitung area gambar sebenarnya (letterbox kiri/atas mungkin ada).
        const rect = svg.getBoundingClientRect();
        const scale = Math.min(rect.width, rect.height) / VW || 1;
        const ox = (rect.width - VW * scale) / 2;
        const oy = (rect.height - VW * scale) / 2;
        const x = (e.clientX - rect.left - ox) / scale;
        const y = (e.clientY - rect.top - oy) / scale;
        const c = Math.floor((x - PAD) / STEP);
        const r = Math.floor((y - PAD) / STEP);
        if (x < PAD || y < PAD || c < 0 || c >= N || r < 0 || r >= N) return null;
        return { r, c };
    }

    function press(cell, e) {
        const v = state.grid[cell.r][cell.c];
        const len = sel.length;
        const begin = (g) => {
            dragging = true; gesture = g; dragMoved = false; downCell = cell;
            try { svg.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
        };
        if (len > 0) {
            const last = sel[len - 1];
            if (sameCell(last, cell)) { begin(len >= 2 ? "confirmLast" : "new"); return; }
            if (len >= 2 && sameCell(sel[len - 2], cell)) { sel.pop(); begin("extend"); renderPath(); return; }
            if (!inSel(cell) && v != null && state.grid[last.r][last.c] === v && adjacent(last, cell)) {
                sel.push({ r: cell.r, c: cell.c }); begin("extend"); renderPath(); return;
            }
        }
        if (v != null) { sel = [{ r: cell.r, c: cell.c }]; begin("new"); renderPath(); return; }
        sel = []; renderPath();
    }

    function moveSel(cell) {
        if (!sel.length) return;
        if (downCell && !sameCell(downCell, cell)) dragMoved = true;
        const len = sel.length;
        const last = sel[len - 1];
        if (sameCell(last, cell)) return;
        if (len >= 2 && sameCell(sel[len - 2], cell)) { sel.pop(); renderPath(); return; }
        if (inSel(cell)) return;
        const v = state.grid[cell.r][cell.c];
        if (v != null && state.grid[last.r][last.c] === v && adjacent(last, cell)) {
            sel.push({ r: cell.r, c: cell.c }); renderPath();
        }
    }

    function release() {
        if (!dragging) return;
        dragging = false;
        if (sel.length >= 2 && canAct()) {
            if (gesture === "new") { submitMerge(); return; }
            if (gesture === "confirmLast" && !dragMoved) { submitMerge(); return; }
        }
        updateControls();
    }

    const onPointerDown = (e) => {
        if (!state || !state.grid) return;
        const cell = cellAt(e);
        if (!cell) return;
        cursor = { r: cell.r, c: cell.c };
        if (!canAct()) { renderPath(); return; }
        press(cell, e);
    };
    const onPointerMove = (e) => {
        if (!dragging) return;
        const cell = cellAt(e);
        if (!cell) { dragMoved = true; return; }
        moveSel(cell);
    };
    const onPointerUp = () => release();
    const onPointerCancel = () => { dragging = false; };
    svg.addEventListener("pointerdown", onPointerDown);
    svg.addEventListener("pointermove", onPointerMove);
    svg.addEventListener("pointerup", onPointerUp);
    svg.addEventListener("pointercancel", onPointerCancel);

    /* ================= overlay toggles + keyboard (desktop) ================= */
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
    function togglePause(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) {
            pauseStart = Date.now();
            pauseTimers();
            stopPadHold();
        } else {
            if (pauseStart) pauseOffset += Date.now() - pauseStart;
            pauseStart = 0;
            resumeTimers();
        }
        render();
    }
    function restartMatch() {
        helpOpen = false;
        cheatsOpen = false;
        if (paused) togglePause(false);
        submitAction({ type: "restart" });
    }
    const onKey = (e) => {
        if (disposed || !state || e.defaultPrevented) return;
        const t = e.target;
        if (t && t.closest && t.closest("input,textarea,select,[contenteditable]")) return;
        const k = e.key, code = e.code || "";
        /* priority: help -> cheats -> pause -> Escape -> restart -> game actions */
        if (code === "KeyH" || k === "h" || k === "H" || k === "?") {
            if (!e.repeat) toggleHelp();
            e.preventDefault(); return;
        }
        if (code === "KeyC" || k === "c" || k === "C") {
            if (!e.repeat && !helpOpen) toggleCheats();
            e.preventDefault(); return;
        }
        if (code === "KeyP" || k === "p" || k === "P") {
            if (!e.repeat && !helpOpen && !cheatsOpen) togglePause();
            e.preventDefault(); return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (overlay === "round") { overlay = null; renderOverlays(); }
            else if (sel.length) clearSel();
            e.preventDefault(); return;
        }
        if (code === "KeyR" || k === "r" || k === "R") {
            if (!e.repeat) restartMatch();
            e.preventDefault(); return;
        }
        if (t && t.tagName === "BUTTON") return; // native activation on focused HUD buttons
        if (helpOpen || cheatsOpen || paused || overlay) {
            if (overlay === "round" && k === "Enter") { submitAction({ type: "next" }); e.preventDefault(); }
            else e.preventDefault();
            return;
        }
        const dirs = {
            ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
            w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1],
            W: [-1, 0], S: [1, 0], A: [0, -1], D: [0, 1],
        };
        if (dirs[k]) { moveCursor(dirs[k][0], dirs[k][1]); e.preventDefault(); return; }
        if (k === " ") { pickAtCursor(); e.preventDefault(); return; }
        if (k === "Enter") {
            if (canAct() && sel.length >= 2) { submitMerge(); e.preventDefault(); }
            return;
        }
        if (k === "Backspace") { if (sel.length) { undoSel(); e.preventDefault(); } }
    };
    document.addEventListener("keydown", onKey);

    /* ================= virtual pad (mobile) ================= */
    const padStep = (dir) => {
        if (dir === "up") moveCursor(-1, 0);
        else if (dir === "down") moveCursor(1, 0);
        else if (dir === "left") moveCursor(0, -1);
        else if (dir === "right") moveCursor(0, 1);
        else if (dir === "pick") pickAtCursor();
        else if (dir === "merge") submitMerge();
        else if (dir === "undo") undoSel();
        else if (dir === "clear") clearSel();
    };
    const stopPadHold = () => {
        clearTimeout(padHold.delay); clearInterval(padHold.repeat);
        padHold.delay = padHold.repeat = null;
    };
    const padButtons = Array.from(root.querySelectorAll("[data-pad]"));
    const padDownHandlers = [];
    for (const btn of padButtons) {
        const dir = btn.getAttribute("data-pad");
        const isDir = dir === "up" || dir === "down" || dir === "left" || dir === "right";
        const h = (e) => {
            e.preventDefault();
            padConsumed = true;
            padStep(dir);
            if (isDir) {
                stopPadHold();
                padHold.delay = setTimeout(() => {
                    padHold.repeat = setInterval(() => padStep(dir), 110);
                }, 280);
            }
        };
        btn.addEventListener("pointerdown", h);
        padDownHandlers.push([btn, h]);
    }
    const stopPadHoldGlobal = () => stopPadHold();
    document.addEventListener("pointerup", stopPadHoldGlobal);
    document.addEventListener("pointercancel", stopPadHoldGlobal);

    try { padOn = window.matchMedia("(pointer: coarse)").matches; } catch (e) { padOn = false; }
    padWrap.classList.toggle("show", padOn);
    btnPad.classList.toggle("toggled", padOn);
    btnPad.setAttribute("aria-pressed", String(padOn));

    /* ================= click routing ================= */
    function handleClick(event) {
        const el = event.target;
        if (el.closest("[data-help]")) { toggleHelp(); return; }
        if (el.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (el.closest("[data-exit]")) { onExit(); return; }
        if (el.closest("[data-cheats]")) { toggleCheats(); return; }
        if (el.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (el.closest("[data-pause]")) { togglePause(); return; }
        if (el.closest("[data-resume]")) { togglePause(false); return; }
        if (el.closest("[data-restart]")) { restartMatch(); return; }
        if (el.closest('[data-ui-action="next"]')) { submitAction({ type: "next" }); return; }
        const pad = el.closest("[data-pad]");
        if (pad) {
            if (padConsumed) { padConsumed = false; return; } // sudah diproses pointerdown
            padStep(pad.getAttribute("data-pad"));            // aktivasi keyboard (a11y)
            return;
        }
        const cheat = el.closest("[data-cheat]");
        if (cheat) { doCheat(cheat.getAttribute("data-cheat")); return; }
        const actEl = el.closest("[data-act]");
        if (actEl) {
            const act = actEl.getAttribute("data-act");
            if (act === "confirm") submitMerge();
            else if (act === "clear") clearSel();
            else if (act === "undo") undoSel();
            else if (act === "help") toggleHelp(true);
            else if (act === "ov-close") { overlay = null; renderOverlays(); }
            else if (act === "pad") {
                padOn = !padOn;
                padWrap.classList.toggle("show", padOn);
                btnPad.classList.toggle("toggled", padOn);
                btnPad.setAttribute("aria-pressed", String(padOn));
            }
            else if (act === "restart") restartMatch();
            else if (act === "next") submitAction({ type: "next" });
            return;
        }
        // klik di luar kartu menutup panel cheat (bukan modal start yang wajib dipilih)
        if (el.classList && el.classList.contains("ncx-ov") && cheatsOpen) toggleCheats(false);
    }
    root.addEventListener("click", handleClick);

    /* ================= boot ================= */
    initMatch();
    prevStatus = state.status;
    prevRound = state.round;
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"number-connect"));
            disposed = true;
            clearTimers();
            stopPadHold();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("pointerup", stopPadHoldGlobal);
            document.removeEventListener("pointercancel", stopPadHoldGlobal);
            svg.removeEventListener("pointerdown", onPointerDown);
            svg.removeEventListener("pointermove", onPointerMove);
            svg.removeEventListener("pointerup", onPointerUp);
            svg.removeEventListener("pointercancel", onPointerCancel);
            for (const [btn, h] of padDownHandlers) btn.removeEventListener("pointerdown", h);
        },
        // hook pengujian opsional (murni, tanpa efek samping)
        _test: { pathValid, applyMerge, hasAnyMove, findSolution, generateBoard, targetFor },
    };
}