/* ================================================================== */
/* GAME: odd-one-out.js  —  singleplayer, UI kit (export META + mount) */
/* 1. Save as Gaming/odd-one-out.js (META.id must match the file name). */
/* 2. Regenerate the manifest: node tools/build-games-manifest.mjs      */
/*                                                                      */
/* Odd One Out — minimalist kids game. 10 rounds, 2x3 grid, exactly one */
/* odd picture per round (color / size / mirror / shape / tilt /         */
/* missing detail). Seeded, validated, always-solvable generator.        */
/* ================================================================== */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- odd-one-out (.ooo-) ---- */
.game-app[data-ooo].game-fill{display:flex;flex-direction:column}
.game-app[data-ooo] > .ooo-panel[data-board]{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:clamp(58px,8vw,68px) clamp(10px,1.8vw,18px) clamp(10px,1.8vw,18px);border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);overflow:hidden}
.game-app[data-ooo] > .ooo-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.game-app[data-ooo] [data-board] > .gui-board-top{z-index:3}
.game-app[data-ooo] [data-board] > .gui-ov{z-index:4}
.game-app[data-ooo] .ooo-play{display:flex;flex-direction:column;align-items:center;gap:clamp(10px,1.6vw,16px);width:min(100%,560px);margin:0 auto}
.game-app[data-ooo] .ooo-prompt{font:700 clamp(13px,2vw,18px)/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink);text-align:center;text-wrap:balance}
.game-app[data-ooo] .ooo-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(8px,1.4vw,14px);width:100%}
.game-app[data-ooo] .ooo-cell{position:relative;display:grid;place-items:center;aspect-ratio:1/1;padding:8px;border:2px solid var(--gui-line);border-radius:16px;background:var(--gui-surface);color:var(--gui-ink);cursor:pointer;transition:border-color .15s,background .15s,transform .12s,box-shadow .15s;touch-action:manipulation}
.game-app[data-ooo] .ooo-grid.ooo-mine .ooo-cell:hover{border-color:var(--gui-accent);background:var(--gui-accent-soft);transform:translateY(-2px)}
.game-app[data-ooo] .ooo-cell:focus-visible{outline:2px solid var(--gui-accent);outline-offset:2px}
.game-app[data-ooo] .ooo-cell[aria-disabled="true"]{cursor:default}
.game-app[data-ooo] .ooo-cell.ooo-cursor{border-color:var(--gui-accent);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.game-app[data-ooo] .ooo-cell.ooo-xray{border-color:var(--gui-amber);box-shadow:0 0 0 3px color-mix(in srgb,var(--gui-amber) 25%,transparent)}
.game-app[data-ooo] .ooo-cell.ooo-good{border-color:var(--gui-green);background:color-mix(in srgb,var(--gui-green) 14%,var(--gui-surface));box-shadow:0 0 0 3px color-mix(in srgb,var(--gui-green) 20%,transparent)}
.game-app[data-ooo] .ooo-cell.ooo-bad{border-color:var(--gui-red);background:color-mix(in srgb,var(--gui-red) 12%,var(--gui-surface))}
.game-app[data-ooo] .ooo-cell.ooo-reveal{border-color:var(--gui-green);box-shadow:0 0 0 3px color-mix(in srgb,var(--gui-green) 20%,transparent)}
.game-app[data-ooo] .ooo-cell svg{display:block;width:100%;height:100%;max-width:132px;max-height:132px;pointer-events:none}
.game-app[data-ooo] .ooo-num{position:absolute;top:6px;left:8px;font:700 11px/1 ui-monospace,monospace;color:var(--gui-muted);opacity:.75}
.game-app[data-ooo] .ooo-msg{min-height:1.4em;font:600 12px/1.45 ui-monospace,monospace;color:var(--gui-muted);text-align:center}
.game-app[data-ooo] .ooo-timer-row{gap:8px}
.game-app[data-ooo] .ooo-timer{display:inline-flex;width:clamp(72px,12vw,120px);height:8px;border-radius:999px;background:var(--gui-line);overflow:hidden}
.game-app[data-ooo] .ooo-timer-fill{display:block;height:100%;width:100%;background:var(--gui-accent);transition:width .12s linear}
.game-app[data-ooo] .ooo-timer-row.ooo-low .ooo-timer-fill{background:var(--gui-amber)}
.game-app[data-ooo] .ooo-timer-row.ooo-frozen .ooo-timer-fill{background:var(--gui-muted)}
.game-app[data-ooo] .ooo-timer-num{font:700 11px/1 ui-monospace,monospace;color:var(--gui-ink);min-width:2ch;text-align:right;font-variant-numeric:tabular-nums}
.game-app[data-ooo] .ooo-meta{font:600 10px/1.2 ui-monospace,monospace;color:var(--gui-muted)}
.game-app[data-ooo] .game-status{gap:6px}
.game-app[data-ooo] .game-status-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-muted);display:inline-block;flex:none}
.game-app[data-ooo] [data-statuswrap][data-tone="you"] .game-status-dot{background:var(--gui-green);box-shadow:0 0 0 3px color-mix(in srgb,var(--gui-green) 20%,transparent)}
.game-app[data-ooo] [data-statuswrap][data-tone="bad"] .game-status-dot{background:var(--gui-red);box-shadow:0 0 0 3px color-mix(in srgb,var(--gui-red) 18%,transparent)}
.game-app[data-ooo] [data-statuswrap][data-tone="wait"] .game-status-dot{background:var(--gui-amber)}
.game-app[data-ooo] .ooo-ov-sub{margin:0 0 10px;font:600 12px/1.6 ui-monospace,monospace;color:var(--gui-muted);text-align:center}
.game-app[data-ooo] .ooo-ov-note{margin:0;font:600 11px/1.5 ui-monospace,monospace;color:var(--gui-muted);text-align:center}
.game-app[data-ooo] .ooo-ov-badge{margin:8px 0 0;padding:4px 10px;border:1px solid var(--gui-amber);border-radius:999px;font:700 10px/1 ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--gui-amber);text-align:center}
.game-app[data-ooo] .ooo-cheat-note{margin:0 0 10px;font:600 11px/1.6 ui-monospace,monospace;color:var(--gui-muted)}
.game-app[data-ooo] .gui-pad.custom-pad{display:none;flex-direction:column;gap:10px;margin-top:10px;padding:10px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft)}
.game-app[data-ooo] .gui-pad.custom-pad:not([hidden]){display:flex}
.game-app[data-ooo] .ooo-nums{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;width:100%}
.game-app[data-ooo] .ooo-dpad{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;width:100%}
.game-app[data-ooo] .ooo-vbtn{min-height:44px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 14px/1 ui-monospace,monospace;cursor:pointer;touch-action:manipulation}
.game-app[data-ooo] .ooo-vbtn:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.game-app[data-ooo] .ooo-vbtn:active{background:var(--gui-accent-soft);border-color:var(--gui-accent);color:var(--gui-accent)}
.game-app[data-ooo] .ooo-pick{font-size:12px;letter-spacing:.06em}
@media (max-width:640px){
  .game-app[data-ooo] > .ooo-panel[data-board]{padding:64px 10px 10px;border-radius:12px}
  .game-app[data-ooo] .ooo-play{gap:10px}
  .game-app[data-ooo] .ooo-grid{gap:8px}
  .game-app[data-ooo] .ooo-cell{padding:6px;border-radius:12px}
  .game-app[data-ooo] .ooo-num{top:4px;left:6px;font-size:10px}
  .game-app[data-ooo] .ooo-prompt{font-size:14px}
}
@media (pointer:coarse){
  .game-app[data-ooo] .gui-pad.custom-pad:not([hidden]){display:flex}
}
`;


export const META = {
    id: "odd-one-out",
    name: "Odd One Out",
    category: "kids",
    catLabel: "Kids",
    desc: "Spot the one picture that is different before the timer runs out. 10 rounds, how many can you find?",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="15" height="15" rx="3"/><rect x="28" y="5" width="15" height="15" rx="3"/><rect x="5" y="28" width="15" height="15" rx="3"/><circle cx="35.5" cy="35.5" r="7.5"/><path d="M41 41l6 6"/></svg>',
    bg: ["#fed7aa", "#fdba74"],
    bestKey: "oddOneOutBest",
};

/* ---------------- constants & campaign ---------------- */

const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "oddOneOutCampaign_v1";
const PROGRESS_SCHEMA = 1;
const BASES = ["fish", "flower", "bug", "star", "rocket"];
const COLORS = ["#f97316", "#22c55e", "#38bdf8", "#ec4899", "#a78bfa", "#facc15"];
const ATTRS = ["color", "size", "flip", "shape", "tilt", "detail"];
const ATTR_FIELD = { color: "color", size: "size", flip: "flip", shape: "shape", tilt: "rot", detail: "detail" };
const FIELDS = ["shape", "color", "size", "flip", "rot", "detail"];
const DEFAULT_CELLS = 6;
const DEFAULT_TURN_MS = 15000;

const LEVELS = [
  {"id":1,"timer":20000,"attr":"color","items":[{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":2,"timer":20000,"attr":"color","items":[{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":3,"timer":20000,"attr":"color","items":[{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":4,"timer":20000,"attr":"size","items":[{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":0.62,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":5,"timer":20000,"attr":"size","items":[{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":0.6,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":6,"timer":19000,"attr":"color","items":[{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":7,"timer":19000,"attr":"size","items":[{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":0.64,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":8,"timer":19000,"attr":"color","items":[{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":9,"timer":19000,"attr":"size","items":[{"shape":"flower","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#38bdf8","size":0.62,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":10,"timer":19000,"attr":"color","items":[{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":11,"timer":18000,"attr":"flip","items":[{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":true,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":12,"timer":18000,"attr":"shape","items":[{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":13,"timer":18000,"attr":"detail","items":[{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":1},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":14,"timer":18000,"attr":"flip","items":[{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#ec4899","size":1,"flip":true,"rot":0,"detail":0}],"oddIdx":3},
  {"id":15,"timer":18000,"attr":"shape","items":[{"shape":"star","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":16,"timer":17000,"attr":"detail","items":[{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":1},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":17,"timer":17000,"attr":"flip","items":[{"shape":"bug","color":"#22c55e","size":1,"flip":true,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":18,"timer":17000,"attr":"shape","items":[{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":19,"timer":17000,"attr":"detail","items":[{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":1},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":20,"timer":17000,"attr":"flip","items":[{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":true,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":21,"timer":16000,"attr":"tilt","items":[{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":28,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":22,"timer":16000,"attr":"tilt","items":[{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":-30,"detail":0}],"oddIdx":3},
  {"id":23,"timer":16000,"attr":"color","items":[{"shape":"flower","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":24,"timer":16000,"attr":"shape","items":[{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":25,"timer":16000,"attr":"tilt","items":[{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":32,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":26,"timer":15000,"attr":"detail","items":[{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":1},{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":27,"timer":15000,"attr":"size","items":[{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":0.6,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":28,"timer":15000,"attr":"tilt","items":[{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":-26,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":29,"timer":15000,"attr":"shape","items":[{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":30,"timer":15000,"attr":"color","items":[{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":31,"timer":15000,"attr":"color","items":[{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":32,"timer":15000,"attr":"size","items":[{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":0.62,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":33,"timer":15000,"attr":"flip","items":[{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":true,"rot":0,"detail":0}],"oddIdx":5},
  {"id":34,"timer":15000,"attr":"shape","items":[{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":35,"timer":15000,"attr":"detail","items":[{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":1},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":36,"timer":14000,"attr":"tilt","items":[{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":30,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":37,"timer":14000,"attr":"color","items":[{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":5},
  {"id":38,"timer":14000,"attr":"size","items":[{"shape":"rocket","color":"#38bdf8","size":0.64,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":39,"timer":14000,"attr":"flip","items":[{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":true,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":40,"timer":14000,"attr":"shape","items":[{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":41,"timer":14000,"attr":"detail","items":[{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":1},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":42,"timer":14000,"attr":"tilt","items":[{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":-28,"detail":0}],"oddIdx":5},
  {"id":43,"timer":14000,"attr":"color","items":[{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":44,"timer":14000,"attr":"size","items":[{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":0.66,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":45,"timer":13000,"attr":"flip","items":[{"shape":"fish","color":"#ec4899","size":1,"flip":true,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":46,"timer":13000,"attr":"shape","items":[{"shape":"flower","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":5},
  {"id":47,"timer":13000,"attr":"detail","items":[{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":1},{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":48,"timer":13000,"attr":"tilt","items":[{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":26,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":49,"timer":13000,"attr":"color","items":[{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":50,"timer":13000,"attr":"size","items":[{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":0.65,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":51,"timer":13000,"attr":"flip","items":[{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":true,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":52,"timer":13000,"attr":"shape","items":[{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":53,"timer":12000,"attr":"detail","items":[{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":1}],"oddIdx":5},
  {"id":54,"timer":12000,"attr":"tilt","items":[{"shape":"flower","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#ec4899","size":1,"flip":false,"rot":-24,"detail":0},{"shape":"flower","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":55,"timer":12000,"attr":"color","items":[{"shape":"star","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":56,"timer":12000,"attr":"size","items":[{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":0.68,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":57,"timer":12000,"attr":"flip","items":[{"shape":"rocket","color":"#22c55e","size":1,"flip":true,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":58,"timer":12000,"attr":"shape","items":[{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":5},
  {"id":59,"timer":12000,"attr":"detail","items":[{"shape":"flower","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":1},{"shape":"flower","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":60,"timer":12000,"attr":"tilt","items":[{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":24,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":61,"timer":12000,"attr":"color","items":[{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":62,"timer":12000,"attr":"size","items":[{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":0.7,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":63,"timer":11000,"attr":"flip","items":[{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":true,"rot":0,"detail":0}],"oddIdx":5},
  {"id":64,"timer":11000,"attr":"shape","items":[{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":65,"timer":11000,"attr":"detail","items":[{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":1},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":66,"timer":11000,"attr":"tilt","items":[{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":-22,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":67,"timer":11000,"attr":"color","items":[{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":5},
  {"id":68,"timer":11000,"attr":"size","items":[{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":0.7,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":69,"timer":11000,"attr":"flip","items":[{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":true,"rot":0,"detail":0},{"shape":"rocket","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":70,"timer":11000,"attr":"shape","items":[{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":71,"timer":11000,"attr":"detail","items":[{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":1},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":72,"timer":11000,"attr":"tilt","items":[{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":22,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":73,"timer":10000,"attr":"color","items":[{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":74,"timer":10000,"attr":"size","items":[{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":0.72,"flip":false,"rot":0,"detail":0}],"oddIdx":5},
  {"id":75,"timer":10000,"attr":"flip","items":[{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":true,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":76,"timer":10000,"attr":"shape","items":[{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":77,"timer":10000,"attr":"detail","items":[{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":1},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":78,"timer":10000,"attr":"tilt","items":[{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":-22,"detail":0}],"oddIdx":5},
  {"id":79,"timer":10000,"attr":"color","items":[{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":80,"timer":10000,"attr":"size","items":[{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":0.72,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":81,"timer":10000,"attr":"flip","items":[{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":true,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":82,"timer":10000,"attr":"shape","items":[{"shape":"bug","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":83,"timer":10000,"attr":"detail","items":[{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":1},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":84,"timer":10000,"attr":"tilt","items":[{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":20,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":85,"timer":9000,"attr":"color","items":[{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":86,"timer":9000,"attr":"size","items":[{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#facc15","size":0.74,"flip":false,"rot":0,"detail":0}],"oddIdx":5},
  {"id":87,"timer":9000,"attr":"flip","items":[{"shape":"star","color":"#38bdf8","size":1,"flip":true,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":88,"timer":9000,"attr":"shape","items":[{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":89,"timer":9000,"attr":"detail","items":[{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":1},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":90,"timer":9000,"attr":"tilt","items":[{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":-20,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":91,"timer":9000,"attr":"color","items":[{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":5},
  {"id":92,"timer":9000,"attr":"size","items":[{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":0.74,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":93,"timer":9000,"attr":"flip","items":[{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":true,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":3},
  {"id":94,"timer":9000,"attr":"shape","items":[{"shape":"flower","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":0},
  {"id":95,"timer":8000,"attr":"detail","items":[{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":1},{"shape":"flower","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":96,"timer":8000,"attr":"tilt","items":[{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":20,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#f97316","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2},
  {"id":97,"timer":8000,"attr":"color","items":[{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#ec4899","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0},{"shape":"star","color":"#38bdf8","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":1},
  {"id":98,"timer":8000,"attr":"size","items":[{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":0.75,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#22c55e","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":4},
  {"id":99,"timer":8000,"attr":"flip","items":[{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":false,"rot":0,"detail":0},{"shape":"bug","color":"#a78bfa","size":1,"flip":true,"rot":0,"detail":0}],"oddIdx":5},
  {"id":100,"timer":8000,"attr":"shape","items":[{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"fish","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0},{"shape":"rocket","color":"#facc15","size":1,"flip":false,"rot":0,"detail":0}],"oddIdx":2}
];

/* ---------------- seeded RNG + validation + endless generator ---------------- */

/* mulberry32 - tiny deterministic seeded PRNG */
function mulberry32(seed) {
    let a = seed >>> 0;
    if (!a) a = 0x9e3779b9;
    return function () {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffleArr(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1)) % (i + 1);
        const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
}

function buildRound(seed, attr, cells) {
    const rnd = mulberry32(seed);
    const n = Math.max(4, cells || DEFAULT_CELLS);
    const baseIdx = Math.floor(rnd() * BASES.length) % BASES.length;
    const base = BASES[baseIdx];
    const oddIdx = Math.floor(rnd() * n) % n;
    const colorIdx = Math.floor(rnd() * COLORS.length) % COLORS.length;
    const items = [];
    for (let i = 0; i < n; i++) {
        items.push({ shape: base, color: COLORS[colorIdx], size: 1, flip: false, rot: 0, detail: 0 });
    }
    const odd = items[oddIdx];
    if (attr === "color") {
        const shift = 1 + (Math.floor(rnd() * (COLORS.length - 1)) % (COLORS.length - 1));
        odd.color = COLORS[(colorIdx + shift) % COLORS.length];
    } else if (attr === "size") {
        odd.size = Math.round((0.58 + rnd() * 0.18) * 100) / 100;
    } else if (attr === "flip") {
        odd.flip = true;
    } else if (attr === "shape") {
        const s = 1 + (Math.floor(rnd() * (BASES.length - 1)) % (BASES.length - 1));
        odd.shape = BASES[(baseIdx + s) % BASES.length];
    } else if (attr === "tilt") {
        const deg = Math.round(20 + rnd() * 18);
        odd.rot = rnd() < 0.5 ? -deg : deg;
    } else {
        odd.detail = 1;
    }
    return { base, attr, items, oddIdx };
}

/* Solvable = all non-odd items identical AND odd differs in exactly round attr. */
function isSolvable(r) {
    if (!r || !Array.isArray(r.items) || r.items.length < 4) return false;
    const idx = r.oddIdx;
    if (!Number.isInteger(idx) || idx < 0 || idx >= r.items.length) return false;
    const f = ATTR_FIELD[r.attr];
    if (!f) return false;
    const others = r.items.filter(function (_, i) { return i !== idx; });
    const a = others[0], odd = r.items[idx];
    if (!a || !odd) return false;
    if (!others.every(function (b) { return FIELDS.every(function (k) { return b[k] === a[k]; }); })) return false;
    if (odd[f] === a[f]) return false;
    if (!FIELDS.every(function (k) { return k === f || odd[k] === a[k]; })) return false;
    if (r.attr === "size" && !(odd.size < a.size)) return false;
    if (r.attr === "tilt" && Math.abs(odd.rot) < 15) return false;
    return true;
}

/* Deterministic generator with validation + retry. */
function makeRound(seed, attr, cells) {
    const n = Math.max(4, cells || DEFAULT_CELLS);
    for (let k = 0; k < 10; k++) {
        const r = buildRound((seed + k * 0x9e3779b9) >>> 0, attr, n);
        if (isSolvable(r)) return r;
    }
    const items = [];
    for (let i = 0; i < n; i++) {
        items.push({ shape: "fish", color: COLORS[0], size: 1, flip: false, rot: 0, detail: 0 });
    }
    const odd = items[Math.min(2, n - 1)];
    if (attr === "color") odd.color = COLORS[2];
    else if (attr === "size") odd.size = 0.65;
    else if (attr === "flip") odd.flip = true;
    else if (attr === "shape") odd.shape = "star";
    else if (attr === "tilt") odd.rot = 30;
    else odd.detail = 1;
    return { base: "fish", attr, items, oddIdx: Math.min(2, n - 1) };
}

function getLevel(levelNo) {
    const n = Math.max(1, levelNo | 0);
    if (n <= CAMPAIGN_LEVELS) {
        const raw = LEVELS[n - 1] || LEVELS[0];
        return {
            id: n, timer: raw.timer || DEFAULT_TURN_MS, attr: raw.attr,
            items: raw.items.map(function (it) { return Object.assign({}, it); }),
            oddIdx: raw.oddIdx, source: "campaign",
        };
    }
    const seed = ((n * 2654435761) ^ 0xA53C9E1B) >>> 0;
    const rnd = mulberry32(seed);
    const attr = ATTRS[Math.floor(rnd() * ATTRS.length) % ATTRS.length];
    const timer = Math.max(7000, 11000 - Math.floor((n - 101) / 25) * 500);
    const round = makeRound(seed ^ 0x51ed, attr, 6);
    return { id: n, timer, attr: round.attr, items: round.items, oddIdx: round.oddIdx, source: "endless" };
}

function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
        if (raw && raw.schema === PROGRESS_SCHEMA) {
            return {
                schema: PROGRESS_SCHEMA,
                highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, raw.highestCleared | 0)),
                endlessBest: Math.max(CAMPAIGN_LEVELS, raw.endlessBest | 0),
            };
        }
    } catch {}
    return { schema: PROGRESS_SCHEMA, highestCleared: 0, endlessBest: CAMPAIGN_LEVELS };
}

function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({
        schema: PROGRESS_SCHEMA,
        highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, p.highestCleared | 0)),
        endlessBest: Math.max(CAMPAIGN_LEVELS, p.endlessBest | 0),
    })); } catch {}
}

function progressBestLevel(p) {
    return p.highestCleared >= CAMPAIGN_LEVELS ? Math.max(CAMPAIGN_LEVELS, p.endlessBest | 0) : p.highestCleared;
}

function randSeed() { return (Math.random() * 0xffffffff) >>> 0; }

/* ---------------- cute stroke shapes (100x100 box, all left-right
   asymmetric so mirroring is always visible). d=1 removes one detail. ---------------- */

function pen(c, w) {
    return 'fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"';
}
function blob(c, w, op) {
    return 'fill="' + c + '" fill-opacity="' + op + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"';
}

const SHAPES = {
    fish: function (c, d) {
        return (
            "<path " + blob(c, 5, 0.18) + ' d="M34 40 L10 32 L17 50 L10 68 L34 60 Z"/>' +
            "<ellipse " + blob(c, 5, 0.12) + ' cx="58" cy="50" rx="26" ry="18"/>' +
            (d ? "" : '<circle cx="70" cy="45" r="4.2" fill="' + c + '"/>')
        );
    },
    flower: function (c, d) {
        return (
            "<path " + pen(c, 5) + ' d="M50 47 C47 62 53 76 50 93"/>' +
            (d ? "" : "<path " + blob(c, 4, 0.2) + ' d="M52 74 C62 63 77 65 81 77 C72 87 58 84 52 74 Z"/>') +
            "<circle " + blob(c, 4.5, 0.18) + ' cx="50" cy="19" r="9.5"/>' +
            "<circle " + blob(c, 4.5, 0.18) + ' cx="65.2" cy="30.1" r="9.5"/>' +
            "<circle " + blob(c, 4.5, 0.18) + ' cx="59.4" cy="47.9" r="9.5"/>' +
            "<circle " + blob(c, 4.5, 0.18) + ' cx="40.6" cy="47.9" r="9.5"/>' +
            "<circle " + blob(c, 4.5, 0.18) + ' cx="34.8" cy="30.1" r="9.5"/>' +
            "<circle " + blob(c, 4.5, 0.55) + ' cx="50" cy="35" r="8"/>'
        );
    },
    bug: function (c, d) {
        return (
            "<path " + pen(c, 4) + ' d="M43 18 C40 10 34 7 29 9"/>' +
            "<path " + pen(c, 4) + ' d="M57 18 C60 10 66 7 71 9"/>' +
            "<circle " + blob(c, 5, 0.3) + ' cx="50" cy="26" r="10"/>' +
            "<ellipse " + blob(c, 5, 0.12) + ' cx="50" cy="58" rx="23" ry="27"/>' +
            "<path " + pen(c, 3) + ' d="M50 33 L50 84" opacity=".55"/>' +
            '<circle cx="41" cy="50" r="4.6" fill="' + c + '"/>' +
            '<circle cx="44" cy="68" r="3.6" fill="' + c + '"/>' +
            (d ? "" :
                '<circle cx="60" cy="60" r="5.4" fill="' + c + '"/>' +
                '<circle cx="58" cy="43" r="3.4" fill="' + c + '"/>') +
            "<path " + pen(c, 4) + ' d="M27 48 L17 44 M27 60 L16 60 M28 71 L19 76 M73 48 L83 44 M73 60 L84 60 M72 71 L81 76"/>'
        );
    },
    star: function (c, d) {
        return (
            (d ? "" : "<path " + pen(c, 4.5) + ' d="M86 22 L93 15 M78 10 L83 4"/>') +
            "<polygon " + blob(c, 5, 0.15) +
            ' transform="rotate(16 52 48)" points="52,18 59.4,37.9 80.5,38.7 63.9,51.9 69.6,72.3 52,60.5 34.4,72.3 40.1,51.9 23.5,38.7 44.7,37.9"/>'
        );
    },
    rocket: function (c, d) {
        return (
            '<g transform="rotate(20 50 52)">' +
            "<path " + pen(c, 4) + ' d="M44 76 C41 87 46 93 44 98"/>' +
            "<path " + pen(c, 4) + ' d="M56 76 C59 84 55 89 57 93"/>' +
            "<path " + blob(c, 4, 0.25) + ' d="M37 54 L24 73 L37 69 Z"/>' +
            "<path " + blob(c, 4, 0.25) + ' d="M63 54 L76 73 L63 69 Z"/>' +
            "<path " + blob(c, 5, 0.12) + ' d="M50 6 C58 18 63 33 63 47 L63 60 C63 69 57 73 50 73 C43 73 37 69 37 60 L37 47 C37 33 42 18 50 6 Z"/>' +
            (d ? "" : "<circle " + pen(c, 4) + ' cx="50" cy="40" r="7.5"/>') +
            "</g>"
        );
    },
};

function cellSvg(it) {
    const sx = (it.flip ? -1 : 1) * it.size;
    const sy = it.size;
    const t = "translate(50 50) rotate(" + (it.rot || 0) + ") scale(" + sx.toFixed(3) + " " + sy.toFixed(3) + ") translate(-50 -50)";
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="' + t + '">' + SHAPES[it.shape](it.color, it.detail) + "</g></svg>";
}

function promptFor(attr) {
    if (attr === "color") return "🎨 One picture has a different color — tap it!";
    if (attr === "size") return "📏 One picture is smaller — tap it!";
    if (attr === "flip") return "🪞 One picture is mirrored — tap it!";
    if (attr === "shape") return "🔷 One picture is a different shape — tap it!";
    if (attr === "tilt") return "🌀 One picture is tilted — tap it!";
    return "🔍 One picture is missing a detail — tap it!";
}

/* ================================================================== */
/* mount                                                              */
/* ================================================================== */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"odd-one-out"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;
    let destroyed = false;

    /* ---------------- shell (UI kit) ---------------- */
    createGameShell(root, {
        prefix: "ooo",
        boardClass: "ooo-panel",
        category: context.category || META.category,
        hud: {
            values: { level: "1/100", score: 0, best: 0 },
            hiddenChips: ["turn"],
        },
        info: [
            { raw: '<span class="gui-chip game-status" data-statuswrap><i class="game-status-dot"></i><span data-status aria-live="polite">Ready</span></span>' },
            { raw: `<span class="gui-chip ooo-timer-row" data-timer-row><span class="ooo-timer" role="progressbar" aria-label="Time left" aria-valuemin="0" aria-valuemax="20" data-timerbar><i class="ooo-timer-fill" data-timer></i></span><span class="ooo-timer-num" data-tnum>20</span></span>` },
            { raw: '<span class="gui-chip ooo-meta" data-meta></span>' },
        ],
        controls: [
            { label: "Buttons", icon: "gamepad2", attrs: ' data-act="pad" data-pad-btn' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const play = mk("div", { class: "ooo-play" }, board);
                mk("div", { class: "ooo-prompt", "data-prompt": "" }, play);
                mk("div", { class: "ooo-grid", "data-grid": "", role: "group", "aria-label": "Pictures — find the odd one" }, play);
                mk("div", { class: "ooo-msg", "data-msg": "", "aria-live": "polite" }, play);
                return {};
            },
        },
        overlays: {
            intro: {
                title: "Odd One Out",
                body: `<p class="ooo-ov-sub">Find the one picture that is different in each level. Look for a different color, size, mirror, shape, tilt, or missing detail. Tap the odd one before time runs out!</p>
            <p class="ooo-ov-note">100 handcrafted levels, then endless rounds from level 101+.</p>`,
                primary: "Start game", primaryAction: "restart", primaryAttrs: " data-startbtn",
                actions: [{ label: "How to play", variant: "ghost", attrs: " data-help" }],
            },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    { title: "Goal", items: [
                        "Each level shows pictures and exactly one is different. Pick it before the timer empties to clear the level.",
                    ] },
                    { title: "Levels", items: [
                        "Levels 1-100 are handcrafted with a gentle difficulty curve and varying choices/timers.",
                        "Level 101+ continues as endless generated rounds. If you miss, retry the same level.",
                    ] },
                    { title: "What can differ", items: [
                        "Color · size · mirror · shape · tilt · missing detail. The prompt above the grid always tells you what to look for.",
                    ] },
                    { title: "Desktop", items: [
                        "Hover to aim, click to pick.",
                        '<span class="gui-kbd">1</span>–<span class="gui-kbd">6</span> pick directly, arrows or WASD move the ring, <span class="gui-kbd">Enter</span>/<span class="gui-kbd">Space</span> picks.',
                        '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
                    ] },
                    { title: "Mobile", items: [
                        "Tap a picture, or use the number row and D-pad from the Buttons control.",
                    ] },
                    { title: "Cheats", items: [
                        "X-ray vision, timer freeze, +10s, and auto-answer. Cheated matches are marked assisted.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
            cheats: {
                title: "Cheat menu",
                closeLabel: "Close", closeAction: "cheat-close",
                paragraphs: ['<p class="ooo-cheat-note">Using cheats marks this match as assisted. The game keeps running while this menu is open — freeze the timer first if you need a pause.</p>'],
                toggles: [
                    { key: "cheat", value: "xray", label: "X-ray vision" },
                    { key: "cheat", value: "freeze", label: "Freeze timer" },
                ],
                cardActions: [
                    { key: "cheat", value: "time", label: "+10 seconds" },
                    { key: "cheat", value: "auto", label: "Auto-answer" },
                ],
            },
            pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
            over: {
                title: '<span data-ov-title></span>',
                body: '<p class="ooo-ov-sub" data-ov-reason></p><p class="ooo-ov-badge" data-ov-badge hidden>assisted match</p>',
                primary: "Play again", primaryAction: "restart",
                actions: [{ label: "How to play", variant: "ghost", attrs: " data-help" }],
            },
        },
        pad: {
            build(padEl, { mk }) {
                const nums = mk("div", { class: "ooo-nums" }, padEl);
                for (let i = 0; i < 6; i++) mk("button", { type: "button", class: "ooo-vbtn", "data-num": String(i), text: String(i + 1) }, nums);
                const dp = mk("div", { class: "ooo-dpad" }, padEl);
                mk("button", { type: "button", class: "ooo-vbtn", "data-pad": "left", "aria-label": "Move left", text: "◀" }, dp);
                mk("button", { type: "button", class: "ooo-vbtn", "data-pad": "up", "aria-label": "Move up", text: "▲" }, dp);
                mk("button", { type: "button", class: "ooo-vbtn", "data-pad": "down", "aria-label": "Move down", text: "▼" }, dp);
                mk("button", { type: "button", class: "ooo-vbtn", "data-pad": "right", "aria-label": "Move right", text: "▶" }, dp);
                mk("button", { type: "button", class: "ooo-vbtn ooo-pick", "data-pad": "pick", text: "PICK" }, dp);
            },
        },
    });

    /* UI-kit alias: tombol standar & aksi overlay memakai atribut lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
        const a = b.dataset.uiAction;
        if (a === "pause") b.dataset.pauseBtn = "";
        if (a === "restart") { b.dataset.restartBtn = ""; b.dataset.act = "restart"; }
        if (a === "help") b.dataset.act = "help";
    });
    root.querySelectorAll("[data-help-close]").forEach((b) => { b.dataset.act = "close-help"; });
    root.querySelectorAll("[data-cheat-close]").forEach((b) => { b.dataset.act = "close-cheats"; });
    const levelEl = root.querySelector('[data-hud="level"]');
    const scoreEl = root.querySelector('[data-hud="score"]');
    const bestEl = root.querySelector('[data-hud="best"]');
    const padWrap = root.querySelector("[data-gui-pad]");

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const $$ = (s) => Array.from(root.querySelectorAll(s));
    const gridEl = $("[data-grid]");
    const msgEl = $("[data-msg]");
    const promptEl = $("[data-prompt]");
    const metaEl = $("[data-meta]");
    const timerRow = $("[data-timer-row]");
    const timerBar = $("[data-timerbar]");
    const timerFill = $("[data-timer]");
    const tnumEl = $("[data-tnum]");
    const statusEl = $("[data-status]");
    const statusWrap = $("[data-statuswrap]");
    const ovIntro = $('[data-ov="intro"]');
    const ovHelp = $('[data-ov="help"]');
    const ovCheats = $('[data-ov="cheats"]');
    const ovPause = $('[data-ov="pause"]');
    const ovOver = $('[data-ov="over"]');
    const ovTitle = $("[data-ov-title]");
    const ovReason = $("[data-ov-reason]");
    const ovBadge = $("[data-ov-badge]");
    const pauseBtn = $("[data-pause-btn]");
    const padBtn = $("[data-pad-btn]");
    const cheatBtns = {
        xray: $('[data-cheat="xray"]'),
        freeze: $('[data-cheat="freeze"]'),
        time: $('[data-cheat="time"]'),
        auto: $('[data-cheat="auto"]'),
    };

    /* ---------------- local UI state ---------------- */
    const progress = loadProgress();
    const coarse = typeof matchMedia === "function" &&
        (matchMedia("(pointer:coarse)").matches || matchMedia("(max-width:720px)").matches);
    const ui = {
        cursor: 0, xray: false, pad: coarse,
        levelKey: "", gridKey: "", round: null,
        localAssisted: false, progress, bestSaved: false,
    };

    /* Modal How to play muncul terlebih dahulu saat masuk game. */
    let helpOpen = true, cheatsOpen = false, paused = false;
    let timeHoldAt = Date.now();

    function shiftTime(delta) {
        if (!delta || !state) return;
        if (!state.frozen && state.phase === "playing") state.deadline += delta;
        if (state.reveal) state.reveal.until += delta;
    }
    function updateTimeHold() {
        const held = paused || helpOpen;
        if (held && !timeHoldAt) timeHoldAt = Date.now();
        else if (!held && timeHoldAt) {
            const delta = Date.now() - timeHoldAt;
            timeHoldAt = 0;
            shiftTime(delta);
            lastNow = Date.now();
        }
    }
    function setPaused(on) {
        paused = typeof on === "boolean" ? on : !paused;
        updateTimeHold();
        render();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        updateTimeHold();
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        updateTimeHold();
        render();
    }

    /* ---------------- level cache ---------------- */
    function currentRound() {
        if (!state) return null;
        const key = String(state.levelNo);
        if (ui.levelKey !== key) {
            ui.round = getLevel(state.levelNo);
            ui.levelKey = key;
        }
        return ui.round;
    }

    /* ---------------- game state ---------------- */
    function initialState() {
        return {
            v: 2, phase: "intro", levelNo: 1,
            score: 0, deadline: 0, frozen: false, frozenLeft: DEFAULT_TURN_MS,
            reveal: null, cheated: false,
        };
    }
    function startLevel(levelNo) {
        const n = Math.max(1, levelNo | 0);
        const rd = getLevel(n);
        state = {
            v: 2, phase: "playing", levelNo: n,
            score: state ? state.score : 0,
            deadline: Date.now() + rd.timer, frozen: false, frozenLeft: rd.timer,
            reveal: null, cheated: state ? state.cheated : false,
        };
        paused = false; cheatsOpen = false;
        updateTimeHold();
        render();
    }
    function newMatch() {
        state = {
            v: 2, phase: "playing", levelNo: 1,
            score: 0, deadline: 0, frozen: false, frozenLeft: DEFAULT_TURN_MS,
            reveal: null, cheated: false,
        };
        ui.localAssisted = ui.xray;
        ui.bestSaved = false;
        paused = false; cheatsOpen = false;
        startLevel(1);
    }
    function persistProgressOnClear(levelNo) {
        const n = levelNo | 0;
        if (n <= CAMPAIGN_LEVELS) {
            if (n > ui.progress.highestCleared) ui.progress.highestCleared = n;
        } else {
            if (ui.progress.highestCleared < CAMPAIGN_LEVELS) ui.progress.highestCleared = CAMPAIGN_LEVELS;
            if (n > ui.progress.endlessBest) ui.progress.endlessBest = n;
        }
        saveProgress(ui.progress);
    }
    function resolve(picked) {
        const rd = currentRound();
        const correct = picked === rd.oddIdx;
        if (correct) {
            state.score += 1;
            persistProgressOnClear(state.levelNo);
        }
        state.phase = "reveal";
        state.reveal = {
            picked, correct, oddIdx: rd.oddIdx,
            until: Date.now() + (correct ? 900 : 1500),
            nextLevel: correct ? state.levelNo + 1 : state.levelNo,
        };
        render();
    }
    function advanceAfterReveal() {
        if (!state || !state.reveal) return;
        const next = state.reveal.nextLevel;
        state.reveal = null;
        startLevel(next);
    }

    /* ---------------- actions ---------------- */
    function submitPick(idx) {
        if (!state || state.phase !== "playing") return;
        if (paused || helpOpen || cheatsOpen) return;
        const rd = currentRound();
        if (!rd || !Number.isInteger(idx) || idx < 0 || idx >= rd.items.length) return;
        if (!state.frozen && Date.now() > state.deadline + 300) return;
        ui.cursor = idx;
        resolve(idx);
    }
    function submitTimeout() {
        if (!state || state.phase !== "playing" || state.frozen) return;
        if (Date.now() < state.deadline - 80) return;
        resolve(-1);
    }
    function submitCheat(op) {
        if (!state) return;
        if (op === "freeze") {
            if (state.phase !== "playing") return;
            const now = Date.now();
            if (state.frozen) { state.deadline = now + state.frozenLeft; state.frozen = false; }
            else { state.frozenLeft = Math.min(120000, Math.max(0, state.deadline - now)); state.frozen = true; }
            state.cheated = true;
        } else if (op === "time") {
            if (state.phase !== "playing") return;
            const now = Date.now();
            if (state.frozen) state.frozenLeft = Math.min(120000, state.frozenLeft + 10000);
            else state.deadline = Math.min(now + 120000, state.deadline + 10000);
            state.cheated = true;
        } else if (op === "auto") {
            if (state.phase !== "playing") return;
            state.cheated = true;
            resolve(currentRound().oddIdx);
            return;
        } else return;
        render();
    }
    function moveCursor(dir) {
        const rd = currentRound();
        const n = rd ? rd.items.length : DEFAULT_CELLS;
        const cols = n <= 4 ? 2 : 3;
        let c = ui.cursor;
        if (dir === "left") c = c % cols === 0 ? c + (cols - 1) : c - 1;
        else if (dir === "right") c = c % cols === cols - 1 ? c - (cols - 1) : c + 1;
        else if (dir === "up") c = (c - cols + n) % n;
        else c = (c + cols) % n;
        ui.cursor = Math.max(0, Math.min(n - 1, c));
        paintCells();
    }

    /* ---------------- rendering ---------------- */
    function renderGrid() {
        const rd = currentRound();
        if (!rd) return;
        const n = rd.items.length;
        const cols = n <= 4 ? 2 : 3;
        gridEl.style.gridTemplateColumns = "repeat(" + cols + ",minmax(0,1fr))";
        gridEl.style.maxWidth = n <= 4 ? "min(100%,360px)" : "min(100%,560px)";
        gridEl.innerHTML = rd.items.map(function (it, i) {
            return '<button type="button" class="ooo-cell" data-idx="' + i +
                '" aria-label="Picture ' + (i + 1) + ' of ' + n + '"><span class="ooo-num">' + (i + 1) + "</span>" +
                cellSvg(it) + "</button>";
        }).join("");
        const numBtns = root.querySelectorAll("[data-num]");
        for (let i = 0; i < numBtns.length; i++) {
            const idx = Number(numBtns[i].dataset.num);
            numBtns[i].hidden = idx >= n;
        }
    }
    function paintCells() {
        if (!state) return;
        const playing = state.phase === "playing";
        gridEl.classList.toggle("ooo-mine", playing);
        const rd = ui.round;
        const cells = gridEl.children;
        for (let i = 0; i < cells.length; i++) {
            const el = cells[i];
            el.classList.toggle("ooo-cursor", playing && ui.cursor === i);
            el.classList.toggle("ooo-xray", playing && ui.xray && !!rd && i === rd.oddIdx);
            let good = false, bad = false, rev = false;
            if (state.phase === "reveal" && state.reveal) {
                if (i === state.reveal.oddIdx) { good = state.reveal.correct; rev = !state.reveal.correct; }
                if (!state.reveal.correct && i === state.reveal.picked) bad = true;
            }
            el.classList.toggle("ooo-good", good);
            el.classList.toggle("ooo-bad", bad);
            el.classList.toggle("ooo-reveal", rev);
            el.setAttribute("aria-disabled", playing ? "false" : "true");
        }
    }
    function renderTimer(now) {
        if (!state) return;
        const rd = currentRound();
        const turnMs = rd ? rd.timer : DEFAULT_TURN_MS;
        if (state.phase !== "playing") {
            if (state.phase === "intro") {
                timerFill.style.width = "100%";
                tnumEl.textContent = String(Math.ceil(turnMs / 1000));
                timerRow.classList.remove("ooo-low", "ooo-frozen");
                timerBar.setAttribute("aria-valuemax", String(Math.ceil(turnMs / 1000)));
            }
            return;
        }
        const left = state.frozen ? state.frozenLeft : Math.max(0, state.deadline - now);
        const frac = Math.max(0, Math.min(1, left / turnMs));
        const secs = Math.ceil(left / 1000);
        timerFill.style.width = (frac * 100).toFixed(1) + "%";
        timerRow.classList.toggle("ooo-low", !state.frozen && left <= 5000);
        timerRow.classList.toggle("ooo-frozen", state.frozen);
        tnumEl.textContent = state.frozen ? "FZ" : String(secs);
        timerBar.setAttribute("aria-valuenow", String(secs));
        timerBar.setAttribute("aria-valuemax", String(Math.max(Math.ceil(turnMs / 1000), secs)));
    }
    function render() {
        if (destroyed) return;
        let tone = "wait", status = "Ready";
        if (!state) status = "Ready";
        else if (state.phase === "intro") status = "Ready";
        else if (state.phase === "playing") { tone = "you"; status = "Find the odd one!"; }
        else if (state.phase === "reveal") {
            const ok = state.reveal && state.reveal.correct;
            tone = ok ? "you" : "bad";
            status = ok ? "Correct!" : "Try again";
        } else if (state.phase === "over") { tone = "wait"; status = "Campaign complete"; }
        statusEl.textContent = status;
        statusWrap.dataset.tone = tone;

        const bestLvl = progressBestLevel(ui.progress);
        if (state) {
            const lvlLabel = state.levelNo > CAMPAIGN_LEVELS ? state.levelNo + "+" : state.levelNo + "/" + CAMPAIGN_LEVELS;
            if (levelEl) levelEl.textContent = lvlLabel;
            if (scoreEl) scoreEl.textContent = String(state.score);
            if (bestEl) bestEl.textContent = String(bestLvl);
            const bits = ["Best Lv " + bestLvl];
            if (state.levelNo > CAMPAIGN_LEVELS) bits.push("endless");
            if (state.cheated || ui.localAssisted) bits.push("assisted");
            metaEl.textContent = bits.join(" · ");
        } else {
            metaEl.textContent = "";
            if (levelEl) levelEl.textContent = "1/" + CAMPAIGN_LEVELS;
            if (scoreEl) scoreEl.textContent = "0";
            if (bestEl) bestEl.textContent = String(bestLvl);
        }

        const rd = currentRound();
        const levelKey = state ? String(state.levelNo) : "";
        if (rd && ui.gridKey !== levelKey) {
            ui.gridKey = levelKey;
            ui.cursor = 0;
            renderGrid();
            if (state && state.phase === "playing") msgEl.textContent = "Find the odd one!";
        }

        if (!state) promptEl.textContent = "";
        else if (state.phase === "intro") promptEl.textContent = "Find the odd picture in every level.";
        else if (state.phase === "playing") promptEl.textContent = promptFor(rd.attr);
        else if (state.phase === "reveal" && state.reveal) {
            promptEl.textContent = promptFor(rd.attr);
            const rv = state.reveal;
            if (rv.correct) {
                msgEl.textContent = state.levelNo === CAMPAIGN_LEVELS
                    ? "Level 100 cleared! Endless mode starts next. 🎉"
                    : (state.levelNo > CAMPAIGN_LEVELS ? "Endless level cleared! 🎉" : "Yes! Great spot — next level!");
            } else {
                msgEl.textContent = rv.picked < 0 ? "Time is up! Try this level again." : "Not that one — try this level again.";
            }
        } else if (state.phase === "over") { promptEl.textContent = "Campaign finished."; msgEl.textContent = ""; }

        paintCells();
        renderTimer(Date.now());
        if (paused || helpOpen) timerRow.classList.add("ooo-frozen");

        ovIntro.toggleAttribute("hidden", !(!state || state.phase === "intro") || helpOpen || cheatsOpen || paused);
        ovOver.toggleAttribute("hidden", !(state && state.phase === "over") || helpOpen || cheatsOpen || paused);
        ovHelp.toggleAttribute("hidden", !helpOpen);
        ovCheats.toggleAttribute("hidden", !cheatsOpen || helpOpen);
        ovPause.toggleAttribute("hidden", !paused || helpOpen || cheatsOpen);

        if (state && state.phase === "over") {
            const best = progressBestLevel(ui.progress);
            ovTitle.textContent = best > CAMPAIGN_LEVELS ? "Endless champion!" : (best >= CAMPAIGN_LEVELS ? "Campaign complete!" : "Good run!");
            ovReason.textContent = "You reached level " + state.levelNo + ". Best level: " + best + ". Score: " + state.score + ".";
            ovBadge.toggleAttribute("hidden", !(state.cheated || ui.localAssisted));
        }

        const wantIcon = paused ? "play" : "pause";
        if (pauseBtn.dataset.iconState !== wantIcon) {
            pauseBtn.dataset.iconState = wantIcon;
            const ico = pauseBtn.querySelector("svg");
            if (ico) ico.outerHTML = iconSVG(wantIcon, { size: 14 });
            const label = pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
        }
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        padBtn.classList.toggle("on", ui.pad);
        padWrap.toggleAttribute("hidden", !(ui.pad && state && state.phase === "playing"));

        const setCheatToggle = (key, on) => {
            const b = cheatBtns[key];
            if (!b) return;
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            b.classList.toggle("on", !!on);
        };
        setCheatToggle("xray", ui.xray);
        setCheatToggle("freeze", state && state.frozen);
        cheatBtns.freeze.disabled = !(state && state.phase === "playing");
        cheatBtns.time.disabled = !(state && state.phase === "playing");
        cheatBtns.auto.disabled = !(state && state.phase === "playing");
    }

    function loop() {
        if (destroyed) return;
        rafId = requestAnimationFrame(loop);
        const now = Date.now();
        lastNow = now;
        if (!state || paused || helpOpen) return;
        if (state.phase === "playing") {
            renderTimer(now);
            if (!state.frozen && now >= state.deadline) { submitTimeout(); return; }
        } else if (state.phase === "reveal") {
            if (state.reveal && now >= state.reveal.until) { advanceAfterReveal(); return; }
        }
    }

    /* ---------------- input ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(true); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-restart]")) { newMatch(); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "close-help") toggleHelp(false);
            else if (a === "close-cheats") toggleCheats(false);
            else if (a === "resume") setPaused(false);
            else if (a === "pad") { ui.pad = !ui.pad; render(); }
            return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) {
            const c = ch.dataset.cheat;
            if (c === "xray") { ui.xray = !ui.xray; if (ui.xray) ui.localAssisted = true; render(); }
            else if (c === "freeze") submitCheat("freeze");
            else if (c === "time") submitCheat("time");
            else if (c === "auto") submitCheat("auto");
            return;
        }
        if (paused || helpOpen || cheatsOpen) return;
        const pad = t.closest("[data-pad]");
        if (pad) {
            if (pad.dataset.pad === "pick") submitPick(ui.cursor);
            else moveCursor(pad.dataset.pad);
            return;
        }
        const num = t.closest("[data-num]");
        if (num) { submitPick(Number(num.dataset.num)); return; }
        const cell = t.closest(".ooo-cell");
        if (cell) { submitPick(Number(cell.dataset.idx)); return; }
    }
    function handleHover(e) {
        if (paused || helpOpen || cheatsOpen || !state || state.phase !== "playing") return;
        const cell = e.target && e.target.closest ? e.target.closest(".ooo-cell") : null;
        if (cell) { ui.cursor = Number(cell.dataset.idx); paintCells(); }
    }
    function handleKey(e) {
        if (destroyed || !root.isConnected) return;
        const tgt = e.target;
        if (tgt && (tgt.tagName === "INPUT" || tgt.tagName === "TEXTAREA" || tgt.isContentEditable)) return;
        const k = e.key;
        const lower = typeof k === "string" ? k.toLowerCase() : "";
        if (lower === "h" || k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (k === "Escape" || k === "Enter" || k === " ") { toggleHelp(false); e.preventDefault(); }
            return;
        }
        if (lower === "c") { toggleCheats(); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (k === "Escape") { toggleCheats(false); e.preventDefault(); }
            return;
        }
        if (lower === "p") { setPaused(); e.preventDefault(); return; }
        if (k === "Escape") { if (paused) { setPaused(false); e.preventDefault(); } return; }
        if (paused) { if (k === "Enter") { setPaused(false); e.preventDefault(); } return; }
        if (lower === "r") { newMatch(); e.preventDefault(); return; }
        const phase = state ? state.phase : "intro";
        if ((k === "Enter" || k === " ") && (phase === "intro" || phase === "over")) {
            newMatch(); e.preventDefault(); return;
        }
        if (phase !== "playing") return;
        if (k >= "1" && k <= "6") { submitPick(Number(k) - 1); e.preventDefault(); return; }
        const dirs = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowUp: "up", w: "up", ArrowDown: "down", s: "down" };
        const dir = dirs[k] || dirs[lower];
        if (dir) { moveCursor(dir); e.preventDefault(); return; }
        if (k === "Enter" || k === " ") { submitPick(ui.cursor); e.preventDefault(); }
    }

    /* ---------------- wiring + boot ---------------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("mouseover", handleHover);
    root.addEventListener("focusin", handleHover);
    document.addEventListener("keydown", handleKey);

    state = initialState();
    render();
    rafId = requestAnimationFrame(loop);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"odd-one-out"));
            destroyed = true;
            if (rafId) cancelAnimationFrame(rafId);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("mouseover", handleHover);
            root.removeEventListener("focusin", handleHover);
            document.removeEventListener("keydown", handleKey);
            root.replaceChildren();
        },
    };
}