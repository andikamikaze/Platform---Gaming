/* =============================================================
   MARBLE BLAST - games/marble-blast.js
   Template: export META + export mount(root, context).
   META.id must equal the filename without .js.
   After changing META run: node tools/build-games-manifest.mjs

   Singleplayer marble-blasting puzzle on a spiral track.
   ============================================================= */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- marble-blast (.mb-app / .mb-) ---- */
.mb-app.game-fill{display:flex;flex-direction:column;gap:10px;min-height:0}
.mb-app.game-fill>.mb-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:320px;aspect-ratio:auto;padding:56px 8px 8px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);box-sizing:border-box}
.mb-app.game-fill>.mb-panel[data-board]:not(:has(.gui-ov:not([hidden]))){aspect-ratio:640/430;flex:0 0 auto;max-height:100%}
.mb-app.game-fill>.mb-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
/* Board-top overlay (z-3) and modals (z-4) inside [data-board] */
.mb-app [data-board] .gui-board-top{z-index:3}
.mb-app [data-board] .gui-ov{z-index:4}
.mb-app .mb-svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.mb-app .mb-panel[data-board]:has(.gui-ov:not([hidden])) .mb-svg{position:absolute;inset:0}
.mb-app .mb-chip{font-size:10px;padding:4px 8px}
.mb-app .mb-status{color:var(--gui-ink);font-weight:700}
.mb-app .mb-toast{position:absolute;left:50%;top:56px;transform:translateX(-50%) translateY(-6px);padding:6px 12px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface);color:var(--gui-ink);font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;opacity:0;pointer-events:none;transition:opacity .18s ease,transform .18s ease;z-index:2;white-space:nowrap}
.mb-app .mb-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.mb-app .mb-danger .mb-drainring{stroke:var(--gui-red)}
.mb-app .mb-over-sub{margin:0 0 12px;font:600 12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.mb-app [data-v].off{opacity:.45;pointer-events:none}
.mb-app .mb-touch{display:flex;align-items:center;justify-content:center;gap:10px;width:100%}
.mb-app .mb-touch button{display:grid;place-items:center;min-width:56px;min-height:56px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface);color:var(--gui-ink);cursor:pointer;touch-action:manipulation}
.mb-app .mb-touch button:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.mb-app .mb-touch button.fire{border-color:var(--gui-amber);color:var(--gui-amber)}
.mb-app .mb-touch button.off{opacity:.45;pointer-events:none}
.mb-app .gui-pad.custom-pad{display:none;margin-top:2px;justify-content:center}
.mb-app.touch .gui-pad.custom-pad{display:flex}
.mb-pop{animation:mb-pop .6s ease-out forwards;transform-origin:center;transform-box:fill-box}
.mb-rise{font:800 14px/1 ui-monospace,SFMono-Regular,Menlo,monospace;paint-order:stroke;stroke:rgba(0,0,0,.35);stroke-width:3px;animation:mb-rise .8s ease-out forwards}
@keyframes mb-pop{0%{opacity:1;transform:scale(.5)}100%{opacity:0;transform:scale(1.8)}}
@keyframes mb-rise{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(-18px)}}
@media (max-width:640px){
  .mb-app .mb-touch button{min-width:52px;min-height:52px}
  .mb-app .mb-chip{font-size:9px;padding:3px 6px}
}
`;


export const META = {
    id: "marble-blast",
    name: "Marble Blast",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Blast marbles on a spiral track and clear all levels before the drain.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 6a18 18 0 1 1-12.7 5.3" stroke="#818cf8"/><circle cx="24" cy="24" r="12" stroke="#64748b"/><circle cx="24" cy="24" r="5" fill="#1e293b" stroke="none"/><circle cx="24" cy="12" r="4" fill="#f87171" stroke="none"/><circle cx="34" cy="18" r="4" fill="#fbbf24" stroke="none"/><circle cx="34" cy="30" r="4" fill="#34d399" stroke="none"/></svg>',
    bg: ["#1e3a8a", "#312e81"],
    bestKey: "marbleBlastBest",
};

/* ---------- tuning ---------- */
const COLORS = ["#ef6a6a", "#f2b544", "#4fc08d", "#5aa2f0", "#b78af7"];
const ACCENTS = ["#7dd3fc", "#f9a8d4"];
const WILD = -1;
const R = 13;            /* marble radius */
const S = 26;            /* resting spacing along the track */
const W = 640, H = 430, CX = 320, CY = 215;
const FSPEED = 460;      /* projectile speed */
const TURN_TIME = 15;    /* seconds per turn (vs modes) */
const SPAWN_V = 90;      /* entry speed of a freshly spawned ball */
const DRAG = 5;          /* velocity relaxation toward crawl speed */
const PUSH_BONUS = 6;    /* the rear ball always pushes forward */
const MAGNET_V = 70;     /* gap-closing speed after a blast */
const REST = 0.85;       /* collision restitution */
/* ---------- campaign: 100 handcrafted levels + endless 101+ ---------- */
/* Every color count is a multiple of 6 and the shooter only offers
   colors present in the chain -> every level is solvable.
   path = [turns, outer radius, inner radius, direction, start turn];
   target = marbles to clear; par = shot target for the clear bonus;
   mods = chain speed + spawn interval. Level 101+ is generated endless. */
const CAMPAIGN_LEVELS = 100;
const LEVELS = [
    /* 1-10: first spirals, three colours */
    { id: 1, path: [2.4, 184, 36, 1, 0.75], counts: [6, 6, 6], target: 18, par: 7, mods: { speed: 10, spawnEvery: 0.55 } },
    { id: 2, path: [2.3, 178, 34, -1, 0.6], counts: [6, 6, 6], target: 18, par: 7, mods: { speed: 10.2, spawnEvery: 0.546 } },
    { id: 3, path: [2.4, 184, 36, 1, 0.75], counts: [12, 6, 6], target: 24, par: 9, mods: { speed: 10.3, spawnEvery: 0.542 } },
    { id: 4, path: [2.2, 170, 32, 1, 0.9], counts: [6, 12, 6], target: 24, par: 9, mods: { speed: 10.5, spawnEvery: 0.538 } },
    { id: 5, path: [2.3, 178, 34, -1, 0.6], counts: [12, 12, 6], target: 30, par: 10, mods: { speed: 10.7, spawnEvery: 0.534 } },
    { id: 6, path: [2.4, 184, 36, 1, 0.75], counts: [6, 12, 12], target: 30, par: 10, mods: { speed: 10.8, spawnEvery: 0.53 } },
    { id: 7, path: [2.5, 186, 38, -1, 0.5], counts: [12, 6, 12], target: 30, par: 10, mods: { speed: 11, spawnEvery: 0.526 } },
    { id: 8, path: [2.2, 170, 32, 1, 0.9], counts: [12, 12, 12], target: 36, par: 12, mods: { speed: 11.2, spawnEvery: 0.522 } },
    { id: 9, path: [2.3, 178, 34, -1, 0.6], counts: [18, 12, 6], target: 36, par: 12, mods: { speed: 11.3, spawnEvery: 0.518 } },
    { id: 10, path: [2.4, 184, 36, 1, 0.75], counts: [12, 18, 12], target: 42, par: 14, mods: { speed: 11.5, spawnEvery: 0.514 } },
    /* 11-20: fourth colour arrives */
    { id: 11, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 6, 6], target: 36, par: 12, mods: { speed: 11.7, spawnEvery: 0.51 } },
    { id: 12, path: [2.2, 170, 32, 1, 0.9], counts: [6, 12, 12, 6], target: 36, par: 12, mods: { speed: 11.8, spawnEvery: 0.506 } },
    { id: 13, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 6], target: 42, par: 14, mods: { speed: 12, spawnEvery: 0.502 } },
    { id: 14, path: [2.3, 178, 34, -1, 0.6], counts: [12, 6, 12, 12], target: 42, par: 14, mods: { speed: 12.2, spawnEvery: 0.498 } },
    { id: 15, path: [2.5, 186, 38, -1, 0.5], counts: [18, 12, 6, 6], target: 42, par: 14, mods: { speed: 12.3, spawnEvery: 0.494 } },
    { id: 16, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 12, 6], target: 42, par: 14, mods: { speed: 12.5, spawnEvery: 0.49 } },
    { id: 17, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 12.7, spawnEvery: 0.486 } },
    { id: 18, path: [2.35, 180, 33, -1, 0.8], counts: [18, 6, 12, 12], target: 48, par: 15, mods: { speed: 12.8, spawnEvery: 0.482 } },
    { id: 19, path: [2.3, 178, 34, -1, 0.6], counts: [12, 18, 12, 6], target: 48, par: 15, mods: { speed: 13, spawnEvery: 0.478 } },
    { id: 20, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 13.2, spawnEvery: 0.474 } },
    /* 21-30: wider layouts, first 54-marble chain */
    { id: 21, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 6], target: 42, par: 14, mods: { speed: 13.3, spawnEvery: 0.47 } },
    { id: 22, path: [2.2, 170, 32, 1, 0.9], counts: [18, 12, 6, 6], target: 42, par: 14, mods: { speed: 13.5, spawnEvery: 0.466 } },
    { id: 23, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 12, 6], target: 48, par: 15, mods: { speed: 13.7, spawnEvery: 0.462 } },
    { id: 24, path: [2.3, 178, 34, -1, 0.6], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 13.8, spawnEvery: 0.458 } },
    { id: 25, path: [2.35, 180, 33, -1, 0.8], counts: [18, 12, 12, 6], target: 48, par: 15, mods: { speed: 14, spawnEvery: 0.454 } },
    { id: 26, path: [2.1, 164, 32, 1, 0.25], counts: [24, 6, 6, 6], target: 42, par: 14, mods: { speed: 14.2, spawnEvery: 0.45 } },
    { id: 27, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 18, 6], target: 48, par: 15, mods: { speed: 14.3, spawnEvery: 0.446 } },
    { id: 28, path: [2.45, 182, 36, 1, 0.15], counts: [18, 18, 6, 6], target: 48, par: 15, mods: { speed: 14.5, spawnEvery: 0.442 } },
    { id: 29, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 14.7, spawnEvery: 0.438 } },
    { id: 30, path: [2.6, 188, 40, 1, 0.35], counts: [18, 12, 12, 12], target: 54, par: 17, mods: { speed: 14.8, spawnEvery: 0.434 } },
    /* 31-40: tighter spawns, longer chains */
    { id: 31, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 15, spawnEvery: 0.43 } },
    { id: 32, path: [2.3, 178, 34, -1, 0.6], counts: [18, 6, 12, 12], target: 48, par: 15, mods: { speed: 15.2, spawnEvery: 0.426 } },
    { id: 33, path: [2.2, 170, 32, 1, 0.9], counts: [18, 12, 12, 6], target: 48, par: 15, mods: { speed: 15.3, spawnEvery: 0.422 } },
    { id: 34, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 12, 12], target: 54, par: 17, mods: { speed: 15.5, spawnEvery: 0.418 } },
    { id: 35, path: [2.45, 182, 36, 1, 0.15], counts: [12, 12, 18, 12], target: 54, par: 17, mods: { speed: 15.7, spawnEvery: 0.414 } },
    { id: 36, path: [2.1, 164, 32, 1, 0.25], counts: [18, 6, 12, 6], target: 42, par: 14, mods: { speed: 15.8, spawnEvery: 0.41 } },
    { id: 37, path: [2.4, 184, 36, 1, 0.75], counts: [18, 18, 12, 6], target: 54, par: 17, mods: { speed: 16, spawnEvery: 0.406 } },
    { id: 38, path: [2.6, 188, 40, 1, 0.35], counts: [18, 12, 12, 12], target: 54, par: 17, mods: { speed: 16.2, spawnEvery: 0.402 } },
    { id: 39, path: [2.45, 182, 36, 1, 0.15], counts: [12, 18, 18, 6], target: 54, par: 17, mods: { speed: 16.3, spawnEvery: 0.398 } },
    { id: 40, path: [2.5, 186, 38, -1, 0.5], counts: [18, 18, 12, 12], target: 60, par: 19, mods: { speed: 16.5, spawnEvery: 0.394 } },
    /* 41-50: mid campaign, mixed layouts */
    { id: 41, path: [2.3, 178, 34, -1, 0.6], counts: [12, 12, 12, 12], target: 48, par: 15, mods: { speed: 16.7, spawnEvery: 0.39 } },
    { id: 42, path: [2.4, 184, 36, 1, 0.75], counts: [18, 12, 12, 12], target: 54, par: 17, mods: { speed: 16.8, spawnEvery: 0.386 } },
    { id: 43, path: [2.2, 170, 32, 1, 0.9], counts: [18, 18, 6, 6], target: 48, par: 15, mods: { speed: 17, spawnEvery: 0.382 } },
    { id: 44, path: [2.5, 186, 38, -1, 0.5], counts: [18, 12, 18, 6], target: 54, par: 17, mods: { speed: 17.2, spawnEvery: 0.378 } },
    { id: 45, path: [2.45, 182, 36, 1, 0.15], counts: [12, 18, 12, 12], target: 54, par: 17, mods: { speed: 17.3, spawnEvery: 0.374 } },
    { id: 46, path: [2.1, 164, 32, 1, 0.25], counts: [12, 12, 12, 6], target: 42, par: 14, mods: { speed: 17.5, spawnEvery: 0.37 } },
    { id: 47, path: [2.4, 184, 36, 1, 0.75], counts: [18, 18, 12, 6], target: 54, par: 17, mods: { speed: 17.7, spawnEvery: 0.366 } },
    { id: 48, path: [2.6, 188, 40, 1, 0.35], counts: [18, 18, 12, 12], target: 60, par: 19, mods: { speed: 17.8, spawnEvery: 0.362 } },
    { id: 49, path: [2.45, 182, 36, 1, 0.15], counts: [12, 18, 18, 6], target: 54, par: 17, mods: { speed: 18, spawnEvery: 0.358 } },
    { id: 50, path: [2.5, 186, 38, -1, 0.5], counts: [18, 12, 18, 12], target: 60, par: 19, mods: { speed: 18.2, spawnEvery: 0.354 } },
    /* 51-60: fifth colour waits at the gate */
    { id: 51, path: [2.4, 184, 36, 1, 0.75], counts: [12, 18, 12, 12], target: 54, par: 17, mods: { speed: 18.3, spawnEvery: 0.35 } },
    { id: 52, path: [2.45, 182, 36, 1, 0.15], counts: [18, 12, 12, 12], target: 54, par: 17, mods: { speed: 18.5, spawnEvery: 0.346 } },
    { id: 53, path: [2.5, 186, 38, -1, 0.5], counts: [18, 18, 6, 12], target: 54, par: 17, mods: { speed: 18.7, spawnEvery: 0.342 } },
    { id: 54, path: [2.6, 188, 40, 1, 0.35], counts: [18, 12, 12, 12], target: 54, par: 17, mods: { speed: 18.8, spawnEvery: 0.338 } },
    { id: 55, path: [2.45, 182, 36, 1, 0.15], counts: [12, 18, 12, 12], target: 54, par: 17, mods: { speed: 19, spawnEvery: 0.334 } },
    { id: 56, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 18, 12], target: 54, par: 17, mods: { speed: 19.2, spawnEvery: 0.33 } },
    { id: 57, path: [2.5, 186, 38, -1, 0.5], counts: [18, 12, 18, 6], target: 54, par: 17, mods: { speed: 19.3, spawnEvery: 0.326 } },
    { id: 58, path: [2.6, 188, 40, 1, 0.35], counts: [18, 18, 12, 12], target: 60, par: 19, mods: { speed: 19.5, spawnEvery: 0.322 } },
    { id: 59, path: [2.4, 184, 36, 1, 0.75], counts: [24, 12, 12, 6], target: 54, par: 17, mods: { speed: 19.7, spawnEvery: 0.318 } },
    { id: 60, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 18, 12], target: 60, par: 19, mods: { speed: 19.8, spawnEvery: 0.314 } },
    /* 61-70: five colours */
    { id: 61, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 12, 6], target: 54, par: 17, mods: { speed: 20, spawnEvery: 0.31 } },
    { id: 62, path: [2.45, 182, 36, 1, 0.15], counts: [6, 12, 12, 12, 12], target: 54, par: 17, mods: { speed: 20.2, spawnEvery: 0.306 } },
    { id: 63, path: [2.5, 186, 38, -1, 0.5], counts: [12, 6, 12, 12, 12], target: 54, par: 17, mods: { speed: 20.3, spawnEvery: 0.302 } },
    { id: 64, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 6, 12, 12], target: 54, par: 17, mods: { speed: 20.5, spawnEvery: 0.298 } },
    { id: 65, path: [2.4, 184, 36, 1, 0.75], counts: [12, 12, 12, 6, 12], target: 54, par: 17, mods: { speed: 20.7, spawnEvery: 0.294 } },
    { id: 66, path: [2.45, 182, 36, 1, 0.15], counts: [6, 12, 12, 12, 12], target: 54, par: 17, mods: { speed: 20.8, spawnEvery: 0.29 } },
    { id: 67, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 12, 6, 6], target: 54, par: 17, mods: { speed: 21, spawnEvery: 0.286 } },
    { id: 68, path: [2.6, 188, 40, 1, 0.35], counts: [6, 18, 12, 6, 12], target: 54, par: 17, mods: { speed: 21.2, spawnEvery: 0.282 } },
    { id: 69, path: [2.4, 184, 36, 1, 0.75], counts: [18, 12, 6, 12, 6], target: 54, par: 17, mods: { speed: 21.3, spawnEvery: 0.278 } },
    { id: 70, path: [2.45, 182, 36, 1, 0.15], counts: [12, 12, 12, 12, 6], target: 54, par: 17, mods: { speed: 21.5, spawnEvery: 0.274 } },
    /* 71-80: dense five-colour mixes */
    { id: 71, path: [2.4, 184, 36, 1, 0.75], counts: [18, 12, 6, 12, 6], target: 54, par: 17, mods: { speed: 21.7, spawnEvery: 0.27 } },
    { id: 72, path: [2.45, 182, 36, 1, 0.15], counts: [6, 18, 12, 6, 12], target: 54, par: 17, mods: { speed: 21.8, spawnEvery: 0.266 } },
    { id: 73, path: [2.5, 186, 38, -1, 0.5], counts: [12, 6, 18, 12, 6], target: 54, par: 17, mods: { speed: 22, spawnEvery: 0.262 } },
    { id: 74, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 12, 12, 12], target: 60, par: 19, mods: { speed: 22.2, spawnEvery: 0.258 } },
    { id: 75, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 12, 12, 6], target: 54, par: 17, mods: { speed: 22.3, spawnEvery: 0.254 } },
    { id: 76, path: [2.5, 186, 38, -1, 0.5], counts: [18, 12, 6, 12, 12], target: 60, par: 19, mods: { speed: 22.5, spawnEvery: 0.25 } },
    { id: 77, path: [2.45, 182, 36, 1, 0.15], counts: [6, 18, 12, 6, 12], target: 54, par: 17, mods: { speed: 22.7, spawnEvery: 0.246 } },
    { id: 78, path: [2.6, 188, 40, 1, 0.35], counts: [12, 18, 6, 12, 12], target: 60, par: 19, mods: { speed: 22.8, spawnEvery: 0.242 } },
    { id: 79, path: [2.4, 184, 36, 1, 0.75], counts: [18, 6, 12, 12, 6], target: 54, par: 17, mods: { speed: 23, spawnEvery: 0.238 } },
    { id: 80, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 12, 12, 12], target: 60, par: 19, mods: { speed: 23.2, spawnEvery: 0.234 } },
    /* 81-90: late campaign pressure */
    { id: 81, path: [2.5, 186, 38, -1, 0.5], counts: [18, 6, 12, 12, 12], target: 60, par: 19, mods: { speed: 23.3, spawnEvery: 0.23 } },
    { id: 82, path: [2.6, 188, 40, 1, 0.35], counts: [6, 18, 12, 12, 12], target: 60, par: 19, mods: { speed: 23.5, spawnEvery: 0.226 } },
    { id: 83, path: [2.4, 184, 36, 1, 0.75], counts: [12, 6, 12, 18, 6], target: 54, par: 17, mods: { speed: 23.7, spawnEvery: 0.222 } },
    { id: 84, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 18, 12, 6], target: 60, par: 19, mods: { speed: 23.8, spawnEvery: 0.218 } },
    { id: 85, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 6, 12, 12], target: 60, par: 19, mods: { speed: 24, spawnEvery: 0.214 } },
    { id: 86, path: [2.45, 182, 36, 1, 0.15], counts: [18, 12, 12, 6, 6], target: 54, par: 17, mods: { speed: 24.2, spawnEvery: 0.21 } },
    { id: 87, path: [2.6, 188, 40, 1, 0.35], counts: [6, 12, 12, 18, 12], target: 60, par: 19, mods: { speed: 24.3, spawnEvery: 0.206 } },
    { id: 88, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 6, 18, 12], target: 60, par: 19, mods: { speed: 24.5, spawnEvery: 0.202 } },
    { id: 89, path: [2.6, 188, 40, 1, 0.35], counts: [18, 12, 12, 12, 6], target: 60, par: 19, mods: { speed: 24.7, spawnEvery: 0.198 } },
    { id: 90, path: [2.5, 186, 38, -1, 0.5], counts: [12, 6, 18, 12, 12], target: 60, par: 19, mods: { speed: 24.8, spawnEvery: 0.194 } },
    /* 91-100: milestone run, fastest chains */
    { id: 91, path: [2.5, 186, 38, -1, 0.5], counts: [12, 18, 6, 12, 12], target: 60, par: 19, mods: { speed: 25, spawnEvery: 0.19 } },
    { id: 92, path: [2.6, 188, 40, 1, 0.35], counts: [18, 6, 12, 12, 12], target: 60, par: 19, mods: { speed: 25.2, spawnEvery: 0.19 } },
    { id: 93, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 18, 6, 12], target: 60, par: 19, mods: { speed: 25.3, spawnEvery: 0.188 } },
    { id: 94, path: [2.6, 188, 40, 1, 0.35], counts: [6, 12, 18, 12, 12], target: 60, par: 19, mods: { speed: 25.5, spawnEvery: 0.188 } },
    { id: 95, path: [2.5, 186, 38, -1, 0.5], counts: [12, 12, 12, 6, 18], target: 60, par: 19, mods: { speed: 25.7, spawnEvery: 0.186 } },
    { id: 96, path: [2.6, 188, 40, 1, 0.35], counts: [18, 12, 6, 12, 12], target: 60, par: 19, mods: { speed: 25.8, spawnEvery: 0.186 } },
    { id: 97, path: [2.5, 186, 38, -1, 0.5], counts: [12, 6, 12, 18, 12], target: 60, par: 19, mods: { speed: 26, spawnEvery: 0.184 } },
    { id: 98, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 6, 12, 18], target: 60, par: 19, mods: { speed: 26.2, spawnEvery: 0.184 } },
    { id: 99, path: [2.5, 186, 38, -1, 0.5], counts: [6, 18, 12, 12, 12], target: 60, par: 19, mods: { speed: 26.3, spawnEvery: 0.182 } },
    { id: 100, path: [2.6, 188, 40, 1, 0.35], counts: [12, 12, 12, 12, 12], target: 60, par: 19, mods: { speed: 26.5, spawnEvery: 0.18 } },
];

/* ---------- pure helpers ---------- */
function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function levelLabel(n) {
    return n <= CAMPAIGN_LEVELS ? "Level " + n : "Endless " + n;
}

/* 101+ endless: seeded by level number so a level always looks the same. */
function generateEndlessLevel(n) {
    const k = Math.max(1, n - CAMPAIGN_LEVELS);
    const rnd = rng((n * 2654435761) >>> 0);
    const colors = k < 3 ? 4 : 5;
    const units = Math.min(10, 9 + Math.min(1, Math.floor((k - 1) / 10)));
    let left = units;
    const counts = [];
    for (let c = 0; c < colors; c++) {
        const slotsLeft = colors - c;
        const take = c === colors - 1 ? left : 1 + Math.floor(rnd() * Math.max(1, left - (slotsLeft - 1)));
        counts.push(take * 6);
        left -= take;
    }
    const target = units * 6;
    const turns = Math.round((2.5 + (n % 3) * 0.08) * 100) / 100;
    const r0 = 184 + (n % 2) * 2;
    const r1 = 34 + (n % 4) * 2;
    const dir = n % 2 === 0 ? -1 : 1;
    const start = Math.round((0.15 + (n % 6) * 0.12) * 100) / 100;
    const speed = Math.round(Math.min(30, 26.5 + k * 0.12) * 10) / 10;
    const spawnEvery = Math.round(Math.max(0.15, 0.18 - k * 0.002) * 1000) / 1000;
    return {
        id: n, endless: true,
        path: [turns, r0, r1, dir, start],
        counts: counts, target: target,
        par: Math.ceil(target / 3.4) + 1,
        mods: { speed: speed, spawnEvery: spawnEvery },
    };
}

function campaignCfg(n) {
    const num = Math.max(1, n | 0);
    return num <= CAMPAIGN_LEVELS ? LEVELS[num - 1] : generateEndlessLevel(num);
}

/* Progress schema v1 replaces the old 3-level best score. */
const CAMPAIGN_KEY = "marbleBlastCampaign_v1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_KEYS = ["marbleBlastBest", "marble-blast-best", "marbleBlastProgress"];

function resetLegacyProgress() {
    try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (_) { /* storage unavailable */ }
}

function loadCampaignProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
        if (raw && raw.schema === CAMPAIGN_SCHEMA) {
            return {
                schema: CAMPAIGN_SCHEMA,
                unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, parseInt(raw.unlocked, 10) || 1)),
                bestScore: Math.max(0, parseInt(raw.bestScore, 10) || 0),
            };
        }
    } catch (_) { /* storage unavailable */ }
    /* First campaign run: discard the old 3-level best score. */
    resetLegacyProgress();
    return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestScore: 0 };
}

function saveCampaignProgress(p) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            schema: CAMPAIGN_SCHEMA,
            unlocked: Math.max(1, p.unlocked | 0),
            bestScore: Math.max(0, p.bestScore | 0),
        }));
        /* mirror the best score for the shared game list */
        localStorage.setItem(META.bestKey, String(Math.max(0, p.bestScore | 0)));
    } catch (_) { /* storage unavailable */ }
}

/* Spiral layout is part of each level's data. */
function buildPath(cfg) {
    const c = cfg || {};
    const r0 = c.r0 == null ? 184 : c.r0;
    const r1 = c.r1 == null ? 36 : c.r1;
    const turns = c.turns == null ? 2.4 : c.turns;
    const dir = c.dir === -1 ? -1 : 1;
    const startA = (c.start == null ? 0.75 : c.start) * Math.PI * 2;
    const N = 760;
    const pts = [];
    for (let i = 0; i <= N; i++) {
        const t = i / N;
        const r = r0 + (r1 - r0) * t;
        const a = dir * t * turns * Math.PI * 2 + startA;
        pts.push([CX + r * Math.cos(a), CY + r * Math.sin(a)]);
    }
    const cum = [0];
    for (let i = 1; i <= N; i++) {
        const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
        cum.push(cum[i - 1] + Math.sqrt(dx * dx + dy * dy));
    }
    return { pts, cum, total: cum[N] };
}

function posAt(path, d) {
    const dd = Math.max(0, Math.min(path.total, d));
    const cum = path.cum;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] < dd) lo = mid + 1;
        else hi = mid;
    }
    const i = Math.max(1, lo);
    const t = (dd - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
    const p = path.pts[i - 1], q = path.pts[i];
    return { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t };
}

let PATH = buildPath();
let HOLE_D = PATH.total - 24;
let HOLE = posAt(PATH, PATH.total);
let START = posAt(PATH, 0);

function setPath(cfg) {
    PATH = buildPath(cfg);
    HOLE_D = PATH.total - 24;
    HOLE = posAt(PATH, PATH.total);
    START = posAt(PATH, 0);
}

function pathCfg(cfg) {
    const p = cfg && cfg.path;
    if (Array.isArray(p)) return { turns: p[0], r0: p[1], r1: p[2], dir: p[3], start: p[4] };
    return p || {};
}

function tangentAt(d) {
    const p = posAt(PATH, Math.max(0, d - 3));
    const q = posAt(PATH, Math.min(PATH.total, d + 3));
    const dx = q.x - p.x, dy = q.y - p.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    return { x: dx / len, y: dy / len };
}

function colorsOf(s) { return s.balls.map(function (b) { return b.c; }); }

function runAt(colors, idx, min) {
    if (idx < 0 || idx >= colors.length) return null;
    const c = colors[idx];
    let i0 = idx, i1 = idx;
    while (i0 > 0 && colors[i0 - 1] === c) i0--;
    while (i1 < colors.length - 1 && colors[i1 + 1] === c) i1++;
    const len = i1 - i0 + 1;
    return len >= (min || 3) ? { i0: i0, i1: i1, len: len } : null;
}

function presentColors(s) {
    const set = [];
    for (const b of s.balls) if (set.indexOf(b.c) < 0) set.push(b.c);
    if (!set.length) for (const c of s.queue) if (set.indexOf(c) < 0) set.push(c);
    return set;
}

function pickColor(rnd, s, avoid) {
    const present = presentColors(s);
    if (!present.length) return 0;
    let c = present[(rnd() * present.length) | 0];
    if (avoid !== undefined && present.length > 1 && c === avoid) {
        c = present[(present.indexOf(c) + 1) % present.length];
    }
    return c;
}

/* Runs of 2, shuffled so equal colors never touch; per-color totals
   are multiples of 3 -> the chain can always be fully cleared. */
function genQueue(rnd, cfg) {
    const pool = [];
    cfg.counts.forEach(function (n, c) { for (let k = 0; k < n / 2; k++) pool.push(c); });
    const out = [];
    let last = -1;
    while (pool.length) {
        let options = pool.filter(function (c) { return c !== last; });
        if (!options.length) options = pool;
        const c = options[(rnd() * options.length) | 0];
        pool.splice(pool.indexOf(c), 1);
        out.push(c, c);
        last = c;
    }
    return out;
}

function esc(v) {
    return String(v)
        .split("&").join("&amp;")
        .split("<").join("&lt;")
        .split(">").join("&gt;")
        .split('"').join("&quot;")
        .split("'").join("&#39;");
}

/* =============================================================
   mount
============================================================= */
export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
    const { playerName = "Player", onExit = () => { } } = context;
    const vs = false;
    const playerIndex = 0;
    const authority = true;
    let state = null;

    const shotRnd = rng((Math.random() * 1e9) | 0);

    const shell = createGameShell(root, {
      prefix: "mb-app",
      dataKey: "mb",
      boardClass: "mb-panel",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["wave", "hp"],
        keyAttrs: { level: " data-level" },
        values: { level: "1", score: "0", best: "0" },
      },
      info: [
        { raw: '<span class="gui-chip mb-chip"><span class="gui-chip-label">LEFT</span> <b data-left>0</b></span>' },
        { raw: '<span class="gui-chip mb-chip mb-status" data-status>Ready</span>' },
      ],
      controls: [
        { icon: "arrowLeft", attrs: ' data-v="left" aria-label="Aim left" title="Aim left"' },
        { icon: "arrowLeftRight", attrs: ' data-v="swap" aria-label="Swap marble" title="Swap marble (S)"' },
        { icon: "play", attrs: ' data-v="fire" aria-label="Fire" title="Fire (Space)"' },
        { icon: "arrowRight", attrs: ' data-v="right" aria-label="Aim right" title="Aim right"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", '<svg class="mb-svg" data-svg viewBox="0 0 640 430" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Marble Blast board"><g data-g="track"></g><g data-g="chain"></g><g data-g="fx"></g><g data-g="shot"></g></svg>');
          mk("div", { class: "mb-toast", "data-toast": "" }, board);
          return {};
        },
      },
      overlays: {
        over: { title: "Game over" },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheatclose",
          bodyAttrs: ' data-cheatpanel',
          toggles: [
            { key: "toggle", value: "freeze", label: "Freeze chain" },
            { key: "toggle", value: "slow", label: "Slow motion" },
            { key: "toggle", value: "wild", label: "Rainbow shot" },
            { key: "toggle", value: "assist", label: "Aim assist" },
          ],
          cardActions: [
            { key: "cheat", value: "blast", label: "Blast current color" },
            { key: "cheat", value: "pushback", label: "Push chain back" },
            { key: "cheat", value: "skip", label: "Skip level" },
          ],
          note: "Cheats apply to this run only",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Move the mouse to aim; click to fire a marble.",
              "Right-click to swap the current and next marble.",
              '<span class="gui-kbd">←</span> <span class="gui-kbd">→</span> / <span class="gui-kbd">A</span> <span class="gui-kbd">D</span> — rotate aim',
              '<span class="gui-kbd">Space</span> — fire · <span class="gui-kbd">S</span> — swap',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Drag on the board to aim, then release to fire.",
              "Use the pad below the board: aim, swap and fire.",
            ] },
            { title: "Rules", items: [
              "Match 3 or more of the same color to pop them from the chain.",
              "A rainbow shot pops a pair of any color.",
              "The chain crawls toward the drain — clear every marble to finish a level.",
              "100 handcrafted campaign levels; from 101 the spiral is generated endlessly.",
              "Finish a level under par shots for a score bonus.",
              "Use cheats from the wrench button if you want an easier run.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const touch = mk("div", { class: "mb-touch", "data-touch": "" }, padEl);
          for (const [v, icon, label, cls] of [
            ["left", "arrowLeft", "Aim left", ""],
            ["swap", "arrowLeftRight", "Swap marble", ""],
            ["fire", "play", "Fire", "fire"],
            ["right", "arrowRight", "Aim right", ""],
          ]) {
            const b = mk("button", { type: "button", class: cls, "data-v": v, "aria-label": label }, touch);
            b.insertAdjacentHTML("beforeend", iconSVG(icon, { size: v === "fire" ? 22 : 20 }));
          }
        },
      },
    });

    const $ = function (sel) { return root.querySelector(sel); };
    const board = $("[data-board]");
    const svgEl = $("[data-svg]");
    const trackG = $('[data-g="track"]');
    const chainG = $('[data-g="chain"]');
    const fxG = $('[data-g="fx"]');
    const shotG = $('[data-g="shot"]');
    const statusEl = $("[data-status]");
    const levelEl = $('[data-chip="level"] b[data-level]');
    const leftEl = $("[data-left]");
    const toastEl = $("[data-toast]");
    const cheatsBtn = $("[data-cheats]");
    const restartBtn = $("[data-restart]");
    const pauseBtn = $("[data-pause]");
    const cheatPanel = $("[data-cheatpanel]");
    const hudEl = $("[data-gui-hud]");
    const touchEl = $("[data-touch]");
    const ctrlBtns = [].concat(
        Array.prototype.slice.call(hudEl.querySelectorAll("[data-v]")),
        Array.prototype.slice.call(touchEl.querySelectorAll("button"))
    );
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };

    /* Campaign progress: schema v1, old 3-level best score is discarded. */
    let campaignProgress = loadCampaignProgress();
    saveCampaignProgress(campaignProgress);

    /* ---------- local (per-client) state ---------- */
    let aim = -Math.PI / 2, rotL = false, rotR = false;
    let raf = null, lastT = 0, snapAt = 0;
    let lastFxId = 0, lastNoticeId = 0, lastMatchId = null, lastOverKey = "";
    let pubAcc = 0, lastPubRev = -1;
    let toastTimer = null, cheatsOpen = false, helpOpen = true, paused = false, boardPointer = null;
    let destroyed = false;
    const timers = new Set();
    const timerRecs = new Map();
    let deferredTimers = [];
    let pauseStart = 0, pauseOffset = 0;
    const perfNow = function () { return performance.now() - pauseOffset; };
    const unsubs = [];

    /* Pause-aware timers: keep Date.now() due anchors and replay only the
       remaining delay on resume so fx / toasts never jump ahead. */
    function later(fn, ms) {
        if (paused) { deferredTimers.push({ fn: fn, wait: Math.max(0, ms) }); return null; }
        const id = setTimeout(function () {
            timers.delete(id); timerRecs.delete(id);
            if (!destroyed && !paused) fn();
        }, ms);
        timers.add(id);
        timerRecs.set(id, { due: Date.now() + ms, fn: fn });
        return id;
    }
    function pauseTimers() {
        const now = Date.now();
        for (const entry of timerRecs) {
            clearTimeout(entry[0]);
            deferredTimers.push({ fn: entry[1].fn, wait: Math.max(0, entry[1].due - now) });
        }
        timers.clear(); timerRecs.clear();
        toastTimer = null;
    }
    function resumeTimers() {
        const queue = deferredTimers;
        deferredTimers = [];
        for (const t of queue) later(t.fn, t.wait);
    }
    function canManage() { return true; }
    function accentOf() { return ACCENTS[0]; }
    function nameOf() { return playerName || "Player"; }

    /* ---------- state factory ---------- */
    function notice(s, text) { s.noticeSeq++; s.notice = { id: s.noticeSeq, text: text }; }
    function pushFx(s, e) {
        s.fxSeq++;
        s.fx.push({ id: s.fxSeq, x: e.x, y: e.y, c: e.c, big: Boolean(e.big), score: e.score || 0, owner: e.owner || 0 });
        if (s.fx.length > 12) s.fx.shift();
    }

    function freshLevel(s, li) {
        const n = Math.max(1, li + 1);
        const cfg = campaignCfg(n);
        s.level = li;
        setPath(pathCfg(cfg));
        renderTrack();
        s.speed = cfg.mods.speed;
        s.spawnEvery = cfg.mods.spawnEvery;
        s.target = cfg.target;
        s.par = cfg.par;
        s.shotsFired = 0;
        /* seeded per level: the same level always deals the same chain */
        const levelRnd = rng((n * 2654435761) >>> 0);
        s.queue = genQueue(levelRnd, cfg);
        s.balls = [];
        s.spawnIn = 0.2;
        s.proj = null;
        s.combo = 0;
        s.lastOwner = 0;
        s.settleT = 0;
        s.clearT = 0;
        s.phase = "aim";
        s.turn = 0;
        s.shots = [{ cur: 0, next: 0 }];
        s.shots[0].cur = pickColor(levelRnd, s);
        s.shots[0].next = pickColor(levelRnd, s, s.shots[0].cur);
        notice(s, levelLabel(n) + " · " + s.target + " marbles");
        s.rev++;
    }

    function freshState(startLi) {
        const s = {
            matchId: (Math.random() * 1e9) | 0,
            level: 0,
            phase: "aim",
            names: [playerName || "Player"],
            scores: [0],
            shots: [{ cur: 0, next: 0 }],
            balls: [],
            queue: [],
            spawnIn: 0.2,
            spawnEvery: 0.5,
            speed: 10,
            target: 0,
            par: 0,
            shotsFired: 0,
            proj: null,
            turn: 0,
            settleT: 0,
            clearT: 0,
            combo: 0,
            lastOwner: 0,
            cheats: { freeze: false, slow: false, wild: false, assist: false },
            cheated: false,
            fx: [],
            fxSeq: 0,
            notice: null,
            noticeSeq: 0,
            result: null,
            rev: 0,
        };
        freshLevel(s, Math.max(0, startLi | 0));
        return s;
    }

    /* ---------- physics (host / offline only) ---------- */
    function collide(s, i) {
        const f = s.balls[i - 1], r = s.balls[i];
        const gap = f.d - r.d;
        if (gap < S - 0.05) {
            f.d += S - gap; /* contacts only ever shove the front ball forward */
            if (r.v > f.v) {
                const vf = f.v, vr = r.v;
                f.v = ((1 - REST) * vf + (1 + REST) * vr) / 2;
                r.v = ((1 + REST) * vf + (1 - REST) * vr) / 2;
            }
        }
    }

    function popRun(s, run, owner, reaction) {
        const removed = s.balls.splice(run.i0, run.len);
        if (!removed.length) return;
        if (reaction) s.combo++;
        const gained = removed.length * 10 * (1 + s.combo);
        s.scores[owner] += gained;
        if (run.i0 > 0 && run.i0 < s.balls.length) s.balls[run.i0].magnet = true;
        for (let j = run.i0; j < s.balls.length; j++) s.balls[j].v += 20;
        const mid = removed[(removed.length / 2) | 0];
        const p = posAt(PATH, mid.d);
        pushFx(s, { x: p.x, y: p.y, c: removed[0].c, big: s.combo > 0, score: gained, owner: owner });
        s.rev++;
    }

    function simulate(s, dt) {
        const ts = s.cheats.slow ? 0.35 : 1;
        const frozen = s.cheats.freeze;
        const crawl = frozen ? 0 : s.speed * ts;

        /* one-by-one spawn: each entering ball rolls in and shoves the chain */
        if (!frozen && s.queue.length) {
            s.spawnIn -= dt * ts;
            if (s.spawnIn <= 0) {
                const rear = s.balls[s.balls.length - 1];
                if (!rear || rear.d >= S) {
                    s.balls.push({ c: s.queue.shift(), d: 0, v: SPAWN_V * ts, spin: 0, magnet: false });
                    s.spawnIn = s.spawnEvery;
                    s.rev++;
                } else {
                    s.spawnIn = 0;
                }
            }
        }

        let magnetFrom = Infinity;
        for (let i = 0; i < s.balls.length; i++) {
            if (s.balls[i].magnet) { magnetFrom = i; break; }
        }

        const last = s.balls.length - 1;
        for (let i = 0; i < s.balls.length; i++) {
            const b = s.balls[i];
            let target = crawl;
            if (i === last && !frozen) target += PUSH_BONUS * ts; /* rear ball always pushes forward */
            if (i >= magnetFrom && !frozen) target = Math.max(target, crawl + MAGNET_V * ts);
            b.v += (target - b.v) * Math.min(1, DRAG * dt);
            if (frozen) b.v = 0;
            if (b.v < 0) b.v = 0;
            b.d += b.v * dt;
            b.spin += (b.v * dt) / R; /* rolling */
        }

        for (let pass = 0; pass < 4; pass++) {
            for (let i = 1; i < s.balls.length; i++) collide(s, i);
            for (let i = s.balls.length - 1; i >= 1; i--) collide(s, i);
        }

        /* magnet gaps closing -> chain reactions */
        let guard = 0, again = true;
        while (again && guard++ < 12) {
            again = false;
            for (let i = 1; i < s.balls.length; i++) {
                const b = s.balls[i];
                if (!b.magnet) continue;
                if (s.balls[i - 1].d - b.d <= S + 0.6) {
                    b.magnet = false;
                    if (s.balls[i - 1].c === b.c) {
                        const run = runAt(colorsOf(s), i, 3);
                        if (run) { popRun(s, run, s.lastOwner, true); again = true; break; }
                    }
                }
            }
        }
    }

    function hitChain(s, idx, pr) {
        const b = s.balls[idx];
        const p = posAt(PATH, b.d);
        const t = tangentAt(b.d);
        const ahead = (pr.x - p.x) * t.x + (pr.y - p.y) * t.y > 0;
        let c = pr.c, min = 3;
        if (c === WILD) { c = b.c; min = 2; } /* rainbow shot pops any pair */
        const at = ahead ? idx : idx + 1;
        const d = Math.max(0, ahead ? b.d + S : b.d - S);
        s.balls.splice(at, 0, { c: c, d: d, v: Math.max(b.v, s.speed) + 30, spin: 0, magnet: false });
        for (let pass = 0; pass < 6; pass++) {
            for (let i = 1; i < s.balls.length; i++) collide(s, i);
        }
        const run = runAt(colorsOf(s), at, min);
        if (run) popRun(s, run, pr.owner, false);
        s.lastOwner = pr.owner;
        s.proj = null;
        s.phase = "settle";
        s.settleT = 0.5;
        s.rev++;
    }

    function flightStep(s, dt, ts) {
        const p = s.proj;
        if (!p) return;
        const dist = FSPEED * ts * dt;
        const steps = Math.max(1, Math.ceil(dist / 9));
        for (let k = 0; k < steps && s.proj; k++) {
            p.x += (p.vx * dist) / steps;
            p.y += (p.vy * dist) / steps;
            p.spin += dist / steps / R;
            let hit = -1;
            for (let i = 0; i < s.balls.length; i++) {
                const bp = posAt(PATH, s.balls[i].d);
                const dx = p.x - bp.x, dy = p.y - bp.y;
                if (dx * dx + dy * dy < (2 * R - 3) * (2 * R - 3)) { hit = i; break; }
            }
            if (hit >= 0) { hitChain(s, hit, p); break; }
            if (p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) {
                s.proj = null;
                s.phase = "settle";
                s.settleT = 0.2;
                s.rev++;
            }
        }
    }

    /* ---------- game flow ---------- */
    function passTurn(s) {
        const present = presentColors(s);
        const sh = s.shots[0];
        if (present.length) {
            if (present.indexOf(sh.cur) < 0) sh.cur = pickColor(shotRnd, s);
            if (present.indexOf(sh.next) < 0) sh.next = pickColor(shotRnd, s, sh.cur);
        }
        s.phase = "aim";
        s.rev++;
    }

    function levelCleared(s) {
        if (s.phase === "end" || s.phase === "clear") return;
        const par = s.par || 0;
        const parBonus = par > 0 && s.shotsFired <= par ? (par - s.shotsFired + 1) * 20 : 0;
        if (!vs) s.scores[0] += 100 + parBonus;
        const next = s.level + 2; /* 1-based next level */
        if (!vs) {
            const nextUnlock = Math.max(campaignProgress.unlocked, next);
            const nextBest = s.cheated ? campaignProgress.bestScore : Math.max(campaignProgress.bestScore, s.scores[0]);
            if (nextUnlock !== campaignProgress.unlocked || nextBest !== campaignProgress.bestScore) {
                campaignProgress = { schema: CAMPAIGN_SCHEMA, unlocked: nextUnlock, bestScore: nextBest };
                saveCampaignProgress(campaignProgress);
            }
        }
        /* 100 levels then endless 101+ - the run only ends at the drain */
        s.phase = "clear";
        s.clearT = 1.2;
        notice(s, levelLabel(next));
        s.rev++;
    }

    function endMatch(s, kind) {
        s.phase = "end";
        s.proj = null;
        s.result = { kind: kind, winner: kind === "clear" ? 0 : -1 };
        if (!vs && kind !== "clear" && !s.cheated && s.scores[0] > campaignProgress.bestScore) {
            campaignProgress = { schema: CAMPAIGN_SCHEMA, unlocked: campaignProgress.unlocked, bestScore: s.scores[0] };
            saveCampaignProgress(campaignProgress);
        }
        s.rev++;
    }

    function fireAction(s, actor, angle) {
        if (s.phase !== "aim") return;
        if (vs ? actor !== s.turn : actor !== 0) return;
        const a = Number(angle);
        if (!Number.isFinite(a)) return;
        const c = s.cheats.wild ? WILD : s.shots[actor].cur;
        s.proj = {
            x: CX + Math.cos(a) * 20, y: CY + Math.sin(a) * 20,
            vx: Math.cos(a), vy: Math.sin(a),
            c: c, owner: actor, spin: 0,
        };
        s.shots[actor].cur = s.shots[actor].next;
        s.shots[actor].next = pickColor(shotRnd, s);
        s.shotsFired++;
        s.combo = 0;
        s.lastOwner = actor;
        s.phase = "flight";
        s.rev++;
    }

    function swapAction(s, actor) {
        if (s.phase !== "aim") return;
        if (vs ? actor !== s.turn : actor !== 0) return;
        const sh = s.shots[actor];
        const t = sh.cur;
        sh.cur = sh.next;
        sh.next = t;
        s.rev++;
    }

    function applyCheat(s, a) {
        const k = a && a.key;
        if (k && Object.prototype.hasOwnProperty.call(s.cheats, k)) {
            s.cheats[k] = Boolean(a.on);
            if (a.on) s.cheated = true;
        } else if (k === "blast") {
            s.cheated = true;
            const cols = colorsOf(s);
            let c = s.shots[s.turn].cur;
            if (cols.indexOf(c) < 0) {
                let best = -1, bestN = 0;
                for (const cc of cols) {
                    const n = cols.filter(function (x) { return x === cc; }).length;
                    if (n > bestN) { bestN = n; best = cc; }
                }
                c = best;
            }
            if (c >= 0) {
                const removed = s.balls.filter(function (b) { return b.c === c; });
                if (removed.length) {
                    s.balls = s.balls.filter(function (b) { return b.c !== c; });
                    for (let i = 1; i < s.balls.length; i++) {
                        if (s.balls[i - 1].d - s.balls[i].d > S + 1) s.balls[i].magnet = true;
                    }
                    s.scores[s.turn] += removed.length * 5;
                    removed.slice(0, 10).forEach(function (b) {
                        const p = posAt(PATH, b.d);
                        pushFx(s, { x: p.x, y: p.y, c: c, big: false, score: 0, owner: s.turn });
                    });
                    const p0 = posAt(PATH, removed[0].d);
                    pushFx(s, { x: p0.x, y: p0.y, c: c, big: true, score: removed.length * 5, owner: s.turn });
                }
            }
        } else if (k === "pushback") {
            s.cheated = true;
            if (s.balls.length) {
                const shift = Math.min(150, s.balls[s.balls.length - 1].d);
                for (const b of s.balls) b.d -= shift;
                notice(s, "Chain pushed back");
            }
        } else if (k === "skip") {
            s.cheated = true;
            levelCleared(s);
        }
        s.rev++;
    }

    /* ---------- actions / networking ---------- */
    function applyAction(action) {
        if (!state || !action || typeof action.type !== "string") return;
        if (action.type === "fire") fireAction(state, 0, action.angle);
        else if (action.type === "swap") swapAction(state, 0);
        else if (action.type === "cheat") applyCheat(state, action);
        else if (action.type === "restart") { state = freshState(campaignProgress.unlocked - 1); lastOverKey = ""; }
        render();
    }

    function submitAction(action) {
        applyAction(action);
    }

    /* ---------- frame loop ---------- */
    function tick(t) {
        if (destroyed) return;
        raf = requestAnimationFrame(tick);
        if (!lastT) lastT = t;
        const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000));
        lastT = t;
        if (rotL) aim -= 2.4 * dt;
        if (rotR) aim += 2.4 * dt;

        if (!paused && !helpOpen && !cheatsOpen && state) {
            const s = state;
            const ts = s.cheats.slow ? 0.35 : 1;
            const simActive = s.phase === "aim" || s.phase === "flight" || s.phase === "settle";
            if (simActive) {
                simulate(s, dt);
                if (s.proj) flightStep(s, dt, ts);
                if (s.phase === "settle") {
                    s.settleT -= dt;
                    const magnets = s.balls.some(function (b) { return b.magnet; });
                    if (s.settleT <= 0 && (!magnets || s.settleT <= -1.2)) passTurn(s);
                }
                if (!s.balls.length && !s.queue.length && !s.proj) levelCleared(s);
                else if (s.balls.length && s.balls[0].d >= HOLE_D) endMatch(s, "drain");
            } else if (s.phase === "clear") {
                s.clearT -= dt;
                if (s.clearT <= 0) freshLevel(s, s.level + 1);
            }
        }
        renderFrame();
    }

    /* ---------- rendering ---------- */
    function viewState() {
        return state;
    }

    function ballSvg(x, y, c, r, spin) {
        if (c === WILD) {
            let out = '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '" fill="#eef2ff" stroke="#0a0f1e" stroke-width="1.5"/>';
            for (let i = 0; i < 3; i++) {
                const a = spin + (i * Math.PI * 2) / 3;
                out += '<circle cx="' + (x + Math.cos(a) * r * 0.5).toFixed(1) + '" cy="' + (y + Math.sin(a) * r * 0.5).toFixed(1) + '" r="' + (r * 0.22).toFixed(1) + '" fill="' + COLORS[i] + '"/>';
            }
            return out;
        }
        const hx = x + Math.cos(spin) * r * 0.42, hy = y + Math.sin(spin) * r * 0.42;
        return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '" fill="' + COLORS[c] + '" stroke="#0a0f1e" stroke-width="1.5"/>' +
            '<circle cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="' + (r * 0.26).toFixed(1) + '" fill="#ffffff" opacity=".45"/>';
    }

    function renderTrack() {
        const d = "M" + PATH.pts.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L");
        trackG.innerHTML =
            '<path d="' + d + '" fill="none" stroke="#141c33" stroke-width="' + (S + 6) + '" stroke-linecap="round" stroke-linejoin="round"/>' +
            '<path d="' + d + '" fill="none" stroke="#2b3a63" stroke-width="1.5" stroke-dasharray="3 9"/>' +
            '<circle cx="' + START.x.toFixed(1) + '" cy="' + START.y.toFixed(1) + '" r="' + (R + 3) + '" fill="none" stroke="#2b3a63" stroke-width="1.5"/>' +
            '<g class="mb-drain"><circle class="mb-drainring" cx="' + HOLE.x.toFixed(1) + '" cy="' + HOLE.y.toFixed(1) + '" r="18" fill="#05070f" stroke="#3a4666" stroke-width="2.5"/>' +
            '<circle cx="' + HOLE.x.toFixed(1) + '" cy="' + HOLE.y.toFixed(1) + '" r="6" fill="#0d1426" stroke="#3a4666" stroke-width="1.5"/></g>';
    }

    function renderChain(s, pts) {
        if (!s) { chainG.innerHTML = ""; return; }
        let out = "";
        for (let i = 0; i < s.balls.length; i++) {
            out += ballSvg(pts[i].x, pts[i].y, s.balls[i].c, R, s.balls[i].spin);
        }
        chainG.innerHTML = out;
    }

    function predictHit(s, pts) {
        const dx = Math.cos(aim), dy = Math.sin(aim);
        for (let d = 30; d < 560; d += 6) {
            const x = CX + dx * d, y = CY + dy * d;
            for (let i = 0; i < pts.length; i++) {
                const ddx = x - pts[i].x, ddy = y - pts[i].y;
                if (ddx * ddx + ddy * ddy < (2 * R - 3) * (2 * R - 3)) {
                    return { x: x, y: y, bx: pts[i].x, by: pts[i].y };
                }
            }
        }
        return null;
    }

    function renderShot(s, pts) {
        if (!s) { shotG.innerHTML = ""; return; }
        let out = "";
        if (s.proj) out += ballSvg(s.proj.x, s.proj.y, s.proj.c, R, s.proj.spin || 0);
        const active = s.phase === "aim";
        const myTurn = true;
        const accent = accentOf(0);
        const sh = s.shots[s.turn] || s.shots[0];
        const curC = s.cheats.wild ? WILD : sh.cur;
        const nextC = s.cheats.wild ? WILD : sh.next;
        let endX = CX + Math.cos(aim) * 108, endY = CY + Math.sin(aim) * 108;
        let target = null;
        if (s.cheats.assist) {
            target = predictHit(s, pts);
            if (target) { endX = target.x; endY = target.y; }
            else { endX = CX + Math.cos(aim) * 300; endY = CY + Math.sin(aim) * 300; }
        }
        out += '<line x1="' + (CX + Math.cos(aim) * 36).toFixed(1) + '" y1="' + (CY + Math.sin(aim) * 36).toFixed(1) +
            '" x2="' + endX.toFixed(1) + '" y2="' + endY.toFixed(1) +
            '" stroke="' + (myTurn && active ? accent : "#94a3b8") + '" stroke-opacity="' + (myTurn && active ? ".55" : ".18") +
            '" stroke-width="1.5" stroke-dasharray="4 8"/>';
        if (target) {
            out += '<circle cx="' + target.bx.toFixed(1) + '" cy="' + target.by.toFixed(1) + '" r="' + (R + 4) +
                '" fill="none" stroke="' + accent + '" stroke-width="1.5" stroke-dasharray="3 4"/>';
        }
        out += '<line x1="' + (CX + Math.cos(aim) * 12).toFixed(1) + '" y1="' + (CY + Math.sin(aim) * 12).toFixed(1) +
            '" x2="' + (CX + Math.cos(aim) * 30).toFixed(1) + '" y2="' + (CY + Math.sin(aim) * 30).toFixed(1) +
            '" stroke="#3a4666" stroke-width="8" stroke-linecap="round"/>';
        out += '<circle cx="' + CX + '" cy="' + CY + '" r="16" fill="#0d1426" stroke="' + accent + '" stroke-width="2"/>';
        out += ballSvg(CX, CY, curC, 9.5, 0);
        out += ballSvg(CX - Math.cos(aim) * 27, CY - Math.sin(aim) * 27, nextC, 6.5, 0);
        shotG.innerHTML = out;
    }

    function renderHud(s) {
        const n = s ? s.level + 1 : 1;
        levelEl.textContent = n <= CAMPAIGN_LEVELS ? n + "/" + CAMPAIGN_LEVELS : "E" + (n - CAMPAIGN_LEVELS);
        leftEl.textContent = s ? s.balls.length + s.queue.length : 0;
        shell.setChip("score", s ? s.scores[0] : 0);
        shell.setChip("best", Math.max(campaignProgress.bestScore, s && !s.cheated ? s.scores[0] : 0));
        let st = "Ready";
        if (!s) st = "Ready";
        else if (s.phase === "end") st = s.result && s.result.kind === "drain" ? "Drain reached" : "Chain cleared";
        else if (s.phase === "clear") st = levelLabel(s.level + 2);
        else if (s.phase === "aim") st = "Aim · par " + (s.par || 0);
        else st = "...";
        statusEl.textContent = st;
        const danger = Boolean(s && s.balls.length && HOLE_D - s.balls[0].d < 150);
        svgEl.classList.toggle("mb-danger", danger);
        const canAct = Boolean(s && s.phase === "aim" && !paused && !helpOpen && !cheatsOpen);
        ctrlBtns.forEach(function (b) { b.classList.toggle("off", !canAct); });
    }

    function renderCheatPanel(s) {
        cheatsBtn.classList.toggle("on", Boolean(s && (s.cheats.freeze || s.cheats.slow || s.cheats.wild || s.cheats.assist)));
        if (!s) return;
        cheatPanel.querySelectorAll("[data-toggle]").forEach(function (row) {
            const on = Boolean(s.cheats[row.dataset.toggle]);
            row.classList.toggle("on", on);
            const em = row.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    function renderOverlay(s) {
        if (!s || s.phase !== "end") { lastOverKey = ""; return; }
        const key = s.matchId + ":" + s.rev;
        if (key === lastOverKey) return;
        lastOverKey = key;
        const r = s.result || { kind: "clear", winner: -1 };
        const title = r.kind === "clear" ? "Cleared" : "Drain reached";
        const sub = r.kind === "clear" ? "Campaign cleared." : "The chain reached the drain on " + levelLabel((s.level || 0) + 1) + ".";
        const myScore = s.scores[0] || 0;
        const best = Math.max(campaignProgress.bestScore, s.cheated ? 0 : myScore);
        const bestLine = s.cheated ? "Cheats used - score not saved" : "Best " + best;
        const shownLevel = (s.level || 0) + 1;
        ov.over.innerHTML = '<div class="gui-card"><div class="gui-head"><h3>' + esc(title) + '</h3></div>' +
            '<div class="gui-body"><p class="mb-over-sub">' + esc(sub) + '</p>' +
            '<div class="gui-stats"><div class="gui-stat-box"><u>Score</u><b>' + esc(myScore) + '</b></div>' +
            '<div class="gui-stat-box"><u>Level</u><b>' + esc(shownLevel <= CAMPAIGN_LEVELS ? shownLevel : "E" + (shownLevel - CAMPAIGN_LEVELS)) + '</b></div></div></div>' +
            '<div class="gui-foot"><span class="gui-note">' + esc(bestLine) + '</span>' +
            '<button class="gui-btn gui-primary" type="button" data-act="again">Play again</button></div></div>';
    }

    function showToast(text) {
        toastEl.textContent = text;
        toastEl.classList.add("show");
        if (toastTimer) { clearTimeout(toastTimer); timers.delete(toastTimer); timerRecs.delete(toastTimer); }
        const id = later(function () { toastEl.classList.remove("show"); if (toastTimer === id) toastTimer = null; }, 1800);
        toastTimer = id;
    }

    function burst(e) {
        const el = document.createElementNS("http://www.w3.org/2000/svg", "g");
        el.setAttribute("pointer-events", "none");
        const col = e.c === WILD ? "#eef2ff" : (COLORS[e.c] || "#eef2ff");
        let inner = '<g class="mb-pop">';
        const n = e.big ? 8 : 6;
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            inner += '<circle cx="' + (e.x + Math.cos(a) * 18).toFixed(1) + '" cy="' + (e.y + Math.sin(a) * 18).toFixed(1) +
                '" r="' + (e.big ? 5 : 3.5) + '" fill="' + col + '"/>';
        }
        inner += "</g>";
        if (e.score > 0) {
            inner += '<text class="mb-rise" x="' + e.x.toFixed(1) + '" y="' + (e.y - 16).toFixed(1) +
                '" text-anchor="middle" fill="' + accentOf(e.owner) + '">+' + e.score + "</text>";
        }
        el.innerHTML = inner;
        fxG.appendChild(el);
        later(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 850);
    }

    function renderFrame() {
        const s = viewState();
        if (state) {
            if (state.matchId !== lastMatchId) {
                lastMatchId = state.matchId;
                lastFxId = 0;
                lastNoticeId = 0;
                lastOverKey = "";
                fxG.innerHTML = "";
            }
            for (const e of state.fx) {
                if (e.id > lastFxId) { lastFxId = e.id; burst(e); }
            }
            if (state.notice && state.notice.id > lastNoticeId) {
                lastNoticeId = state.notice.id;
                showToast(state.notice.text);
            }
        }
        const pts = s ? s.balls.map(function (b) { return posAt(PATH, b.d); }) : [];
        renderChain(s, pts);
        renderShot(s, pts);
        renderHud(s);
        renderOverlay(s);
        renderCheatPanel(s);
        syncUI(s);
    }

    /* Overlays are mutually exclusive: help > cheats > pause > result. */
    function syncUI(s) {
        ov.over.hidden = !(s && s.phase === "end") || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const label = pauseBtn.querySelector(".gui-btn-label");
        if (label) label.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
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
    function togglePause(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        rotL = rotR = false;
        if (paused) {
            helpOpen = false;
            cheatsOpen = false;
            pauseStart = performance.now();
            pauseTimers();
        } else {
            /* shift every time anchor across the pause so nothing jumps */
            if (pauseStart) pauseOffset += performance.now() - pauseStart;
            pauseStart = 0;
            snapAt = perfNow();
            lastT = 0;
            resumeTimers();
        }
        render();
    }

    function render() { renderFrame(); }

    /* ---------- input ---------- */
    function toBoard(e) {
        /* Map screen coordinates through the SVG viewBox so aiming stays exact
           when the board is stretched to fill the window (preserveAspectRatio). */
        const ctm = svgEl.getScreenCTM();
        if (ctm) {
            const p = svgEl.createSVGPoint();
            p.x = e.clientX; p.y = e.clientY;
            const q = p.matrixTransform(ctm.inverse());
            return { x: q.x, y: q.y };
        }
        const r = svgEl.getBoundingClientRect();
        return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
    }
    function setAimFromEvent(e) {
        const p = toBoard(e);
        aim = Math.atan2(p.y - CY, p.x - CX);
    }
    function onBoardDown(e) {
        if (paused || helpOpen || cheatsOpen) return;
        if (e.button === 2) { submitAction({ type: "swap" }); return; }
        if (e.pointerType === "mouse" && e.button !== 0) return;
        boardPointer = e.pointerId;
        try { svgEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        setAimFromEvent(e);
        e.preventDefault();
    }
    function onBoardMove(e) {
        if (e.pointerType === "mouse" || boardPointer === e.pointerId) setAimFromEvent(e);
    }
    function onBoardUp(e) {
        if (boardPointer !== e.pointerId) return;
        boardPointer = null;
        setAimFromEvent(e);
        submitAction({ type: "fire", angle: aim });
    }
    function onBoardCancel(e) {
        if (boardPointer === e.pointerId) boardPointer = null;
    }
    function onCtx(e) { e.preventDefault(); }

    function onVirtualDown(e) {
        if (paused || helpOpen || cheatsOpen) return;
        const b = e.target.closest("[data-v]");
        if (!b) return;
        e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        const v = b.dataset.v;
        if (v === "left") rotL = true;
        else if (v === "right") rotR = true;
        else if (v === "fire") submitAction({ type: "fire", angle: aim });
        else if (v === "swap") submitAction({ type: "swap" });
    }
    function onVirtualUp(e) {
        const b = e.target.closest("[data-v]");
        if (!b) return;
        if (b.dataset.v === "left") rotL = false;
        if (b.dataset.v === "right") rotR = false;
    }
    function onVirtualLeave() { rotL = false; rotR = false; }

    function onKeyDown(e) {
        if (destroyed) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        const c = e.code;
        /* priority: help -> cheats -> pause/escape -> game actions */
        if (c === "KeyH") { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!e.repeat && !helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (!e.repeat) {
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else togglePause();
            }
            e.preventDefault(); return;
        }
        if (c === "Enter") {
            if (!e.repeat) {
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else if (paused) togglePause(false);
                else if (state && state.phase === "end") submitAction({ type: "restart" });
            }
            e.preventDefault(); return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        if (c === "ArrowLeft" || c === "KeyA") { e.preventDefault(); rotL = true; }
        else if (c === "ArrowRight" || c === "KeyD") { e.preventDefault(); rotR = true; }
        else if (c === "Space") { e.preventDefault(); if (!e.repeat) submitAction({ type: "fire", angle: aim }); }
        else if (c === "KeyS") { e.preventDefault(); if (!e.repeat) submitAction({ type: "swap" }); }
        else if (c === "KeyR") { if (!e.repeat) submitAction({ type: "restart" }); }
    }
    function onKeyUp(e) {
        if (e.code === "ArrowLeft" || e.code === "KeyA") rotL = false;
        if (e.code === "ArrowRight" || e.code === "KeyD") rotR = false;
    }
    function onBlur() { rotL = false; rotR = false; }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest('[data-act="again"]')) { submitAction({ type: "restart" }); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheatclose]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { submitAction({ type: "restart" }); return; }
        /* keyboard activation of the icon-only game controls */
        const vc = t.closest("[data-v]");
        if (vc && event.detail === 0) {
            if (vc.dataset.v === "fire") submitAction({ type: "fire", angle: aim });
            else if (vc.dataset.v === "swap") submitAction({ type: "swap" });
            return;
        }
        const tog = t.closest("[data-toggle]");
        if (tog && state) {
            submitAction({ type: "cheat", key: tog.dataset.toggle, on: !state.cheats[tog.dataset.toggle] });
            return;
        }
        const cb = t.closest("[data-cheat]");
        if (cb) { submitAction({ type: "cheat", key: cb.dataset.cheat }); }
    }

    /* ---------- init ---------- */
    state = freshState(campaignProgress.unlocked - 1);
    render();

    root.addEventListener("click", handleClick);
    svgEl.addEventListener("pointerdown", onBoardDown);
    svgEl.addEventListener("pointermove", onBoardMove);
    svgEl.addEventListener("pointerup", onBoardUp);
    svgEl.addEventListener("pointercancel", onBoardCancel);
    svgEl.addEventListener("contextmenu", onCtx);
    touchEl.addEventListener("pointerdown", onVirtualDown);
    touchEl.addEventListener("pointerup", onVirtualUp);
    touchEl.addEventListener("pointercancel", onVirtualLeave);
    touchEl.addEventListener("pointerleave", onVirtualLeave);
    hudEl.addEventListener("pointerdown", onVirtualDown);
    hudEl.addEventListener("pointerup", onVirtualUp);
    hudEl.addEventListener("pointercancel", onVirtualLeave);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    raf = requestAnimationFrame(tick);

    return {
        destroy() {
      removeGameStyle(META.id);
            destroyed = true;
            if (raf) cancelAnimationFrame(raf);
            raf = null;
            timers.forEach(function (id) { clearTimeout(id); });
            timers.clear();
            unsubs.forEach(function (u) { try { u(); } catch (err) { /* ignore */ } });
            root.removeEventListener("click", handleClick);
            svgEl.removeEventListener("pointerdown", onBoardDown);
            svgEl.removeEventListener("pointermove", onBoardMove);
            svgEl.removeEventListener("pointerup", onBoardUp);
            svgEl.removeEventListener("pointercancel", onBoardCancel);
            svgEl.removeEventListener("contextmenu", onCtx);
            touchEl.removeEventListener("pointerdown", onVirtualDown);
            touchEl.removeEventListener("pointerup", onVirtualUp);
            touchEl.removeEventListener("pointercancel", onVirtualLeave);
            touchEl.removeEventListener("pointerleave", onVirtualLeave);
            hudEl.removeEventListener("pointerdown", onVirtualDown);
            hudEl.removeEventListener("pointerup", onVirtualUp);
            hudEl.removeEventListener("pointercancel", onVirtualLeave);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", onBlur);
            root.replaceChildren();
        },
    };
}