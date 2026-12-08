/* ==== GAME: pong.js ==== */
/*
  - Pong untuk template game-app (export META + mount).
  - Mode "ai"  : duel lokal vs bot (host = pemain kiri).
  - Mode "room": multiplayer Firebase, host otoritatif, guest kirim input.
  - Setelah mengubah META, jalankan: node tools/build-games-manifest.mjs
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
.pong-app{--ink:var(--gui-ink);--muted:var(--gui-muted);--line:var(--gui-line);--soft:var(--gui-surface-soft);--accent:var(--gui-accent);color:var(--ink);font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.pong-app *{box-sizing:border-box}
.pong-app [hidden]{display:none!important}
.pong-app .gui-board-top .pg-chip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--line);border-radius:999px;padding:4px 8px;font:600 10.5px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted);background:color-mix(in srgb,var(--gui-surface) 92%,transparent);white-space:nowrap;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.pong-app .gui-board-top .pg-chip b{color:var(--ink);font-size:13px;font-variant-numeric:tabular-nums}
.pong-app .gui-board-top .pg-chip.me b{color:var(--accent)}
.pong-app .pg-fx{font-size:11px;color:var(--muted);margin-left:2px}
.pong-app .game-status{display:inline-flex;align-items:center;gap:7px}
.pong-app .game-status-dot{width:7px;height:7px;border-radius:50%;background:#94a3b8;display:inline-block;flex:none}
.pong-app .game-status-dot.ok{background:#10b981}
.pong-app .game-status-dot.warn{background:#f59e0b}
.pong-app .pg-panel{position:relative;border:1px solid var(--line);border-radius:14px;background:var(--gui-surface);overflow:hidden;padding:0;box-shadow:0 1px 2px rgba(15,23,42,.04)}
.pong-app .pg-board{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}
.pong-app .pg-court{fill:color-mix(in srgb,var(--gui-surface-soft) 60%,var(--gui-surface));stroke:var(--line);stroke-width:2}
.pong-app .pg-mid{stroke:color-mix(in srgb,var(--line) 70%,transparent);stroke-width:3;stroke-dasharray:8 12}
.pong-app .pg-big{fill:color-mix(in srgb,var(--line) 55%,var(--gui-surface-soft));font-weight:800}
.pong-app .pg-pad.me{fill:var(--accent)}
.pong-app .pg-pad.foe{fill:var(--ink)}
.pong-app .pg-ball{fill:var(--ink)}
.pong-app .pg-ball.serve{animation:pg-blink .45s ease-in-out infinite alternate}
@keyframes pg-blink{from{opacity:.2}to{opacity:1}}
.pong-app .pg-obs{fill:color-mix(in srgb,var(--line) 55%,var(--gui-surface-soft));stroke:color-mix(in srgb,var(--line) 90%,var(--gui-muted));stroke-width:1}
.pong-app .pg-shield{stroke-width:4;stroke-linecap:round;stroke-dasharray:2 9}
.pong-app .pg-shield.me{stroke:var(--accent)}
.pong-app .pg-shield.foe{stroke:var(--ink)}
.pong-app .pg-pickup{animation:pg-pulse 1.6s ease-in-out infinite}
.pong-app .pg-pickup circle{fill:var(--gui-surface);stroke-width:2}
.pong-app .pg-pickup text{font-size:13px;text-anchor:middle;dominant-baseline:central}
@keyframes pg-pulse{0%,100%{opacity:1}50%{opacity:.55}}
.pong-app .pg-toast{position:absolute;top:52px;left:50%;transform:translateX(-50%);background:var(--ink);color:var(--gui-surface);font-size:12px;padding:6px 12px;border-radius:999px;z-index:3;pointer-events:none;opacity:0;transition:opacity .2s;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis}
.pong-app .pg-toast.show{opacity:1}
.pong-app .pg-tut{display:grid;gap:7px;font-size:12.5px;color:var(--ink);margin:0 0 12px;padding:0;list-style:none;line-height:1.5}
.pong-app .pg-tut b{color:var(--ink)}
.pong-app .pg-tut .k{display:inline-block;border:1px solid var(--line);border-bottom-width:2px;border-radius:5px;padding:0 5px;font-size:11px;background:var(--soft);font-family:ui-monospace,monospace}
.pong-app .pg-legend{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-size:12px;color:var(--muted);margin:0}
.pong-app .pg-touch{display:flex;gap:12px;justify-content:center;flex:none}
.pong-app .pg-vbtn{width:72px;height:50px;min-height:44px;border-radius:12px;border:1px solid var(--line);background:var(--gui-surface);font-size:18px;color:var(--ink);touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer}
.pong-app .pg-vbtn:active{background:var(--soft)}
.pong-app .pg-note{font-size:11px;color:var(--muted);margin:10px 0 0}
.pong-app.game-fill > [data-board]{flex:1 1 auto;min-height:0;aspect-ratio:auto;display:grid;place-items:center;padding:52px 8px 8px;overflow:hidden}
.pong-app.game-fill > [data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.pong-app .pg-board{width:min(100%, 860px);height:auto;max-height:100%;aspect-ratio:640/420}
@media (max-width:640px){
  .pong-app.game-fill > [data-board]{padding:42px 4px 4px}
  .pong-app.game-fill > [data-board]:not(:has(.gui-ov:not([hidden]))){aspect-ratio:640/420;flex:0 0 auto}
  .pong-app .gui-board-top .pg-chip{padding:3px 6px;font-size:9px}
  .pong-app .gui-board-top .pg-fx,.pong-app .gui-board-top .pg-chip[data-hud="serve"],.pong-app .gui-board-top .pg-chip[data-hud="cheat"]{display:none}
  .pong-app .pg-legend{grid-template-columns:1fr}
}
@media (prefers-reduced-motion:reduce){.pong-app *{animation:none!important;transition:none!important}}
`;

export const META = {
    id: "pong", // harus sama dengan nama file (tanpa .js)
    name: "Pong",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Minimalist Pong duel — angle your shots, grab ability pickups, clear randomly generated levels. First to 7.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="15" width="5" height="18" rx="2.5"></rect><rect x="37" y="10" width="5" height="18" rx="2.5"></rect><circle cx="24" cy="24" r="3"></circle><path d="M24 5v4M24 39v4"></path></svg>',
    bg: ["#eef2ff", "#e0e7ff"],
};

/* ================= konstanta & helper murni (tanpa DOM) ================= */
const W = 640, H = 420, PW = 12, PH = 74, PADX = 24, R = 7;
const BASE_SPEED = 360, PLAYER_SPEED = 430, DRAG_SPEED = 980;
const MAX_ANGLE = 1.05, WIN_SCORE = 7;
const SVGNS = "http://www.w3.org/2000/svg";
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const ABILITIES = {
    grow: { icon: "\u2922", label: "Big paddle", dur: 8, color: "#4f46e5" },
    fast: { icon: "\u26A1", label: "Speed boost", dur: 8, color: "#f59e0b" },
    slow: { icon: "\u2744", label: "Slow enemy", dur: 6, color: "#0ea5e9" },
    ball: { icon: "\uD83D\uDC0C", label: "Slow ball", dur: 6, color: "#10b981" },
    shield: { icon: "\uD83D\uDEE1", label: "Goal shield", dur: 8, color: "#8b5cf6" },
};
const TYPES = Object.keys(ABILITIES);
const freshFx = () => ({ grow: 0, fast: 0, slowed: 0, shield: 0 });

/* ================= campaign: 100 level handcrafted + endless 101+ ================= */
/* Shape level: obstacles, pickup pool/cadence, AI params, target score, modifiers.
   Semua layout handcrafted menyisakan koridor tengah y=190..230 kosong supaya
   setiap level bisa diselesaikan dengan jalur lurus yang adil. */
const CAMPAIGN_LEVELS = 100;
const CAMPAIGN_KEY = "pongCampaignV2";
const CAMPAIGN_SCHEMA = 2;
const LEGACY_KEYS = ["pongCampaignV1", "pongProgress", "pongLevel"];
const clampLevel = (v) => {
    const n = Math.floor(Number(v) || 1);
    return n < 1 ? 1 : n > 9999 ? 9999 : n;
};

const LEVELS = [
    // 1-10 · Rookie Court: warm-up, gates, first pickups
    { id: 1, name: "First Serve", target: 3, aiSpeed: 145, aiErr: 90, speedMult: 0.80, obstacles: [], pickups: ["grow"], pickupEvery: 10, pickupMax: 1, modifiers: { padScale: 1.20, aiPadScale: 1.00, pickupDur: 1.25 }, note: "Warm-up: learn angles with a generous paddle." },
    { id: 2, name: "Open Court", target: 3, aiSpeed: 150, aiErr: 86, speedMult: 0.82, obstacles: [], pickups: ["grow", "fast"], pickupEvery: 9, pickupMax: 1, modifiers: { padScale: 1.18, aiPadScale: 1.00, pickupDur: 1.20 }, note: "No obstacles yet: chase the first pickups." },
    { id: 3, name: "First Gate", target: 3, aiSpeed: 155, aiErr: 82, speedMult: 0.84, obstacles: [{ x: 300, y: 24, w: 20, h: 112 }, { x: 300, y: 278, w: 20, h: 118 }], pickups: ["grow"], pickupEvery: 9, pickupMax: 1, modifiers: { padScale: 1.16, aiPadScale: 1.00, pickupDur: 1.20 }, note: "One center gate; the middle lane is always open." },
    { id: 4, name: "Low Tide", target: 3, aiSpeed: 160, aiErr: 78, speedMult: 0.86, obstacles: [{ x: 250, y: 300, w: 26, h: 96 }, { x: 390, y: 320, w: 22, h: 76 }], pickups: ["shield"], pickupEvery: 9, pickupMax: 1, modifiers: { padScale: 1.14, aiPadScale: 1.00, pickupDur: 1.15 }, note: "Bottom blocks: bounce shots off the floor line." },
    { id: 5, name: "Skyline", target: 3, aiSpeed: 165, aiErr: 74, speedMult: 0.88, obstacles: [{ x: 250, y: 24, w: 26, h: 96 }, { x: 390, y: 24, w: 22, h: 76 }], pickups: ["fast"], pickupEvery: 9, pickupMax: 1, modifiers: { padScale: 1.12, aiPadScale: 1.00, pickupDur: 1.15 }, note: "Top blocks mirror Low Tide." },
    { id: 6, name: "Twin Gates", target: 4, aiSpeed: 170, aiErr: 70, speedMult: 0.90, obstacles: [{ x: 230, y: 24, w: 16, h: 90 }, { x: 230, y: 294, w: 16, h: 102 }, { x: 390, y: 24, w: 16, h: 90 }, { x: 390, y: 294, w: 16, h: 102 }], pickups: ["grow"], pickupEvery: 8, pickupMax: 1, modifiers: { padScale: 1.12, aiPadScale: 1.00, pickupDur: 1.10 }, note: "Two gates: pick the lane you like." },
    { id: 7, name: "Zig Zag", target: 4, aiSpeed: 175, aiErr: 66, speedMult: 0.92, obstacles: [{ x: 200, y: 24, w: 24, h: 110 }, { x: 300, y: 286, w: 24, h: 110 }, { x: 430, y: 24, w: 24, h: 90 }], pickups: ["slow"], pickupEvery: 8, pickupMax: 1, modifiers: { padScale: 1.10, aiPadScale: 1.00, pickupDur: 1.10 }, note: "Alternating blocks teach rebound angles." },
    { id: 8, name: "Pillars", target: 4, aiSpeed: 180, aiErr: 62, speedMult: 0.94, obstacles: [{ x: 260, y: 24, w: 18, h: 80 }, { x: 260, y: 316, w: 18, h: 80 }, { x: 380, y: 24, w: 18, h: 80 }, { x: 380, y: 316, w: 18, h: 80 }], pickups: ["shield"], pickupEvery: 8, pickupMax: 1, modifiers: { padScale: 1.08, aiPadScale: 1.00, pickupDur: 1.10 }, note: "Four pillars, one clean center lane." },
    { id: 9, name: "Stair Steps", target: 4, aiSpeed: 185, aiErr: 58, speedMult: 0.96, obstacles: [{ x: 180, y: 300, w: 22, h: 96 }, { x: 300, y: 24, w: 22, h: 96 }, { x: 420, y: 300, w: 22, h: 96 }], pickups: ["ball"], pickupEvery: 8, pickupMax: 1, modifiers: { padScale: 1.06, aiPadScale: 1.00, pickupDur: 1.10 }, note: "Stairs alternate floor and ceiling." },
    { id: 10, name: "Rookie Cup", target: 4, aiSpeed: 190, aiErr: 54, speedMult: 0.98, obstacles: [{ x: 310, y: 24, w: 20, h: 115 }, { x: 310, y: 281, w: 20, h: 115 }, { x: 180, y: 24, w: 20, h: 60 }, { x: 440, y: 336, w: 20, h: 60 }], pickups: ["grow", "fast"], pickupEvery: 7, pickupMax: 2, modifiers: { padScale: 1.04, aiPadScale: 1.02, pickupDur: 1.05 }, note: "Rookie final: gate plus corner blocks." },

    // 11-20 · Club Ladder: pickup variety and faster AI
    { id: 11, name: "Club Entry", target: 4, aiSpeed: 195, aiErr: 50, speedMult: 0.99, obstacles: [{ x: 220, y: 24, w: 24, h: 100 }, { x: 400, y: 300, w: 24, h: 96 }], pickups: ["grow"], pickupEvery: 8, pickupMax: 2, modifiers: { padScale: 1.04, aiPadScale: 1.02, pickupDur: 1.05 }, note: "Club ladder begins." },
    { id: 12, name: "Pickup Rush", target: 4, aiSpeed: 200, aiErr: 48, speedMult: 1.00, obstacles: [], pickups: ["grow", "fast", "shield"], pickupEvery: 4.5, pickupMax: 2, modifiers: { padScale: 1.02, aiPadScale: 1.02, pickupDur: 1.15 }, note: "Power-up buffet: learn every ability." },
    { id: 13, name: "Narrow Lane", target: 4, aiSpeed: 205, aiErr: 46, speedMult: 1.00, obstacles: [{ x: 320, y: 24, w: 24, h: 118 }, { x: 320, y: 278, w: 24, h: 118 }], pickups: ["slow"], pickupEvery: 7, pickupMax: 1, modifiers: { padScale: 1.02, aiPadScale: 1.02, pickupDur: 1.10 }, note: "The first really narrow gate." },
    { id: 14, name: "Double Gate", target: 4, aiSpeed: 210, aiErr: 44, speedMult: 1.02, obstacles: [{ x: 232, y: 24, w: 16, h: 100 }, { x: 232, y: 284, w: 16, h: 112 }, { x: 392, y: 24, w: 16, h: 110 }, { x: 392, y: 274, w: 16, h: 122 }], pickups: ["shield"], pickupEvery: 7, pickupMax: 2, modifiers: { padScale: 1.00, aiPadScale: 1.02, pickupDur: 1.10 }, note: "Two gates with different gaps." },
    { id: 15, name: "Corner Blocks", target: 4, aiSpeed: 215, aiErr: 42, speedMult: 1.04, obstacles: [{ x: 140, y: 24, w: 28, h: 70 }, { x: 472, y: 326, w: 28, h: 70 }, { x: 300, y: 24, w: 20, h: 50 }, { x: 300, y: 346, w: 20, h: 50 }], pickups: ["fast"], pickupEvery: 7, pickupMax: 1, modifiers: { padScale: 1.00, aiPadScale: 1.04, pickupDur: 1.10 }, note: "Corner blocks open cross-court angles." },
    { id: 16, name: "Speed Lesson", target: 5, aiSpeed: 220, aiErr: 40, speedMult: 1.04, obstacles: [], pickups: ["ball", "slow"], pickupEvery: 6.5, pickupMax: 2, modifiers: { padScale: 1.00, aiPadScale: 1.04, pickupDur: 1.10 }, note: "Faster ball: use the slow pickups." },
    { id: 17, name: "Crossfire", target: 5, aiSpeed: 225, aiErr: 38, speedMult: 1.06, obstacles: [{ x: 200, y: 24, w: 20, h: 120 }, { x: 420, y: 276, w: 20, h: 120 }, { x: 420, y: 24, w: 20, h: 60 }, { x: 200, y: 336, w: 20, h: 60 }], pickups: ["grow"], pickupEvery: 7, pickupMax: 2, modifiers: { padScale: 0.99, aiPadScale: 1.04, pickupDur: 1.05 }, note: "Diagonal pressure from both sides." },
    { id: 18, name: "Skyline Plus", target: 5, aiSpeed: 230, aiErr: 36, speedMult: 1.08, obstacles: [{ x: 180, y: 24, w: 24, h: 80 }, { x: 320, y: 24, w: 24, h: 110 }, { x: 460, y: 24, w: 24, h: 70 }], pickups: ["shield"], pickupEvery: 7, pickupMax: 2, modifiers: { padScale: 0.99, aiPadScale: 1.04, pickupDur: 1.05 }, note: "Three ceiling blocks." },
    { id: 19, name: "Low Tide Plus", target: 5, aiSpeed: 235, aiErr: 34, speedMult: 1.08, obstacles: [{ x: 180, y: 316, w: 24, h: 80 }, { x: 320, y: 286, w: 24, h: 110 }, { x: 460, y: 326, w: 24, h: 70 }], pickups: ["fast"], pickupEvery: 7, pickupMax: 2, modifiers: { padScale: 0.98, aiPadScale: 1.06, pickupDur: 1.05 }, note: "Three floor blocks." },
    { id: 20, name: "Club Final", target: 5, aiSpeed: 240, aiErr: 32, speedMult: 1.10, obstacles: [{ x: 310, y: 24, w: 20, h: 112 }, { x: 310, y: 284, w: 20, h: 112 }, { x: 190, y: 24, w: 18, h: 80 }, { x: 190, y: 316, w: 18, h: 80 }, { x: 430, y: 24, w: 18, h: 80 }, { x: 430, y: 316, w: 18, h: 80 }], pickups: ["grow", "shield"], pickupEvery: 6, pickupMax: 2, modifiers: { padScale: 0.98, aiPadScale: 1.06, pickupDur: 1.05 }, note: "Club final: a gate flanked by pillars." },

    // 21-30 · Arcade Trials: tighter gates and stronger AI
    { id: 21, name: "Arcade Opener", target: 5, aiSpeed: 244, aiErr: 31, speedMult: 1.10, obstacles: [{ x: 250, y: 24, w: 22, h: 90 }, { x: 250, y: 300, w: 22, h: 96 }, { x: 390, y: 24, w: 22, h: 90 }, { x: 390, y: 300, w: 22, h: 96 }], pickups: ["grow", "fast"], pickupEvery: 7, pickupMax: 2, modifiers: { padScale: 0.98, aiPadScale: 1.06, pickupDur: 1.00 }, note: "Arcade trials: four corner pylons." },
    { id: 22, name: "Tight Gate", target: 5, aiSpeed: 248, aiErr: 30, speedMult: 1.12, obstacles: [{ x: 320, y: 24, w: 26, h: 120 }, { x: 320, y: 274, w: 26, h: 122 }], pickups: ["slow"], pickupEvery: 6, pickupMax: 2, modifiers: { padScale: 0.97, aiPadScale: 1.06, pickupDur: 1.00 }, note: "A 130px center gap." },
    { id: 23, name: "Split Court", target: 5, aiSpeed: 252, aiErr: 29, speedMult: 1.12, obstacles: [{ x: 300, y: 24, w: 24, h: 115 }, { x: 300, y: 281, w: 24, h: 115 }], pickups: ["shield"], pickupEvery: 6, pickupMax: 2, modifiers: { padScale: 0.97, aiPadScale: 1.06, pickupDur: 1.00 }, note: "A tall center wall with a fair gap." },
    { id: 24, name: "Pickup Arena", target: 5, aiSpeed: 256, aiErr: 28, speedMult: 1.14, obstacles: [], pickups: ["grow", "fast", "slow", "ball", "shield"], pickupEvery: 5, pickupMax: 2, modifiers: { padScale: 0.96, aiPadScale: 1.08, pickupDur: 1.10 }, note: "Every ability is on the menu." },
    { id: 25, name: "Twin Towers", target: 6, aiSpeed: 260, aiErr: 27, speedMult: 1.14, obstacles: [{ x: 240, y: 24, w: 20, h: 140 }, { x: 240, y: 304, w: 20, h: 92 }, { x: 400, y: 24, w: 20, h: 92 }, { x: 400, y: 304, w: 20, h: 92 }], pickups: ["fast"], pickupEvery: 6, pickupMax: 2, modifiers: { padScale: 0.96, aiPadScale: 1.08, pickupDur: 1.00 }, note: "Halfway to the arcade crown." },
    { id: 26, name: "Bounce House", target: 5, aiSpeed: 264, aiErr: 26, speedMult: 1.16, obstacles: [{ x: 180, y: 280, w: 24, h: 116 }, { x: 280, y: 24, w: 24, h: 116 }, { x: 380, y: 280, w: 24, h: 116 }, { x: 480, y: 24, w: 24, h: 116 }], pickups: ["grow"], pickupEvery: 6, pickupMax: 2, modifiers: { padScale: 0.96, aiPadScale: 1.08, pickupDur: 1.00 }, note: "Pinball-style alternating walls." },
    { id: 27, name: "Shield Run", target: 5, aiSpeed: 268, aiErr: 25, speedMult: 1.16, obstacles: [{ x: 300, y: 24, w: 18, h: 80 }, { x: 300, y: 316, w: 18, h: 80 }], pickups: ["shield", "grow"], pickupEvery: 5.5, pickupMax: 2, modifiers: { padScale: 0.95, aiPadScale: 1.08, pickupDur: 1.10 }, note: "Short walls, long shields." },
    { id: 28, name: "Fast Break", target: 5, aiSpeed: 272, aiErr: 24, speedMult: 1.18, obstacles: [], pickups: ["ball", "slow"], pickupEvery: 5.5, pickupMax: 2, modifiers: { padScale: 0.95, aiPadScale: 1.10, pickupDur: 1.00 }, note: "Pure speed duel." },
    { id: 29, name: "Stalactite Row", target: 5, aiSpeed: 276, aiErr: 23, speedMult: 1.18, obstacles: [{ x: 170, y: 24, w: 20, h: 60 }, { x: 270, y: 24, w: 20, h: 90 }, { x: 370, y: 24, w: 20, h: 70 }, { x: 470, y: 24, w: 20, h: 100 }], pickups: ["fast"], pickupEvery: 6, pickupMax: 2, modifiers: { padScale: 0.94, aiPadScale: 1.10, pickupDur: 1.00 }, note: "A ceiling of uneven spikes." },
    { id: 30, name: "Arcade Finale", target: 6, aiSpeed: 280, aiErr: 22, speedMult: 1.20, obstacles: [{ x: 310, y: 24, w: 20, h: 116 }, { x: 310, y: 280, w: 20, h: 116 }, { x: 180, y: 316, w: 20, h: 80 }, { x: 440, y: 24, w: 20, h: 80 }], pickups: ["grow", "fast", "shield"], pickupEvery: 5, pickupMax: 2, modifiers: { padScale: 0.94, aiPadScale: 1.10, pickupDur: 1.05 }, note: "Arcade crown match." },

    // 31-40 · Pro Circuit: needle gates and precise AI
    { id: 31, name: "Pro Entry", target: 6, aiSpeed: 284, aiErr: 22, speedMult: 1.20, obstacles: [{ x: 210, y: 24, w: 20, h: 100 }, { x: 410, y: 300, w: 20, h: 96 }, { x: 310, y: 24, w: 20, h: 70 }], pickups: ["grow"], pickupEvery: 6, pickupMax: 2, modifiers: { padScale: 0.94, aiPadScale: 1.10, pickupDur: 1.00 }, note: "Pro circuit begins." },
    { id: 32, name: "Double Trouble", target: 6, aiSpeed: 288, aiErr: 21, speedMult: 1.21, obstacles: [{ x: 232, y: 24, w: 16, h: 112 }, { x: 232, y: 272, w: 16, h: 124 }, { x: 392, y: 24, w: 16, h: 96 }, { x: 392, y: 288, w: 16, h: 108 }], pickups: ["shield"], pickupEvery: 5.5, pickupMax: 2, modifiers: { padScale: 0.93, aiPadScale: 1.12, pickupDur: 1.00 }, note: "Two gates, two different rhythms." },
    { id: 33, name: "Needle Gate", target: 6, aiSpeed: 292, aiErr: 20, speedMult: 1.22, obstacles: [{ x: 320, y: 24, w: 22, h: 122 }, { x: 320, y: 274, w: 22, h: 122 }], pickups: ["slow"], pickupEvery: 5.5, pickupMax: 2, modifiers: { padScale: 0.93, aiPadScale: 1.12, pickupDur: 1.00 }, note: "The tightest fair gap: 128px." },
    { id: 34, name: "Mixed Bag", target: 6, aiSpeed: 296, aiErr: 19, speedMult: 1.22, obstacles: [{ x: 180, y: 24, w: 22, h: 80 }, { x: 280, y: 316, w: 22, h: 80 }, { x: 380, y: 24, w: 22, h: 80 }, { x: 460, y: 316, w: 22, h: 80 }], pickups: ["grow", "fast", "slow", "ball", "shield"], pickupEvery: 5, pickupMax: 2, modifiers: { padScale: 0.92, aiPadScale: 1.12, pickupDur: 1.10 }, note: "Everything at once." },
    { id: 35, name: "Speed Wall", target: 7, aiSpeed: 300, aiErr: 18, speedMult: 1.24, obstacles: [{ x: 320, y: 24, w: 24, h: 100 }, { x: 320, y: 296, w: 24, h: 100 }], pickups: ["ball"], pickupEvery: 5, pickupMax: 2, modifiers: { padScale: 0.92, aiPadScale: 1.12, pickupDur: 1.00 }, note: "Fast ball, wide gate." },
    { id: 36, name: "Corner Pressure", target: 6, aiSpeed: 304, aiErr: 17, speedMult: 1.24, obstacles: [{ x: 140, y: 24, w: 26, h: 120 }, { x: 474, y: 276, w: 26, h: 120 }], pickups: ["fast"], pickupEvery: 5, pickupMax: 2, modifiers: { padScale: 0.92, aiPadScale: 1.14, pickupDur: 1.00 }, note: "Diagonal wall-to-wall." },
    { id: 37, name: "Shield Maze", target: 6, aiSpeed: 308, aiErr: 16, speedMult: 1.25, obstacles: [{ x: 200, y: 300, w: 20, h: 96 }, { x: 300, y: 24, w: 20, h: 96 }, { x: 400, y: 300, w: 20, h: 96 }], pickups: ["shield"], pickupEvery: 5, pickupMax: 2, modifiers: { padScale: 0.91, aiPadScale: 1.14, pickupDur: 1.05 }, note: "Shields are the only safety net." },
    { id: 38, name: "Reaction Test", target: 6, aiSpeed: 312, aiErr: 16, speedMult: 1.26, obstacles: [], pickups: ["slow", "ball"], pickupEvery: 4.5, pickupMax: 2, modifiers: { padScale: 0.91, aiPadScale: 1.14, pickupDur: 1.00 }, note: "No obstacles, no excuses." },
    { id: 39, name: "Pillar Forest", target: 6, aiSpeed: 316, aiErr: 15, speedMult: 1.27, obstacles: [{ x: 200, y: 24, w: 18, h: 90 }, { x: 200, y: 306, w: 18, h: 90 }, { x: 320, y: 24, w: 18, h: 70 }, { x: 320, y: 326, w: 18, h: 70 }, { x: 440, y: 24, w: 18, h: 80 }, { x: 440, y: 316, w: 18, h: 80 }], pickups: ["grow"], pickupEvery: 5, pickupMax: 2, modifiers: { padScale: 0.90, aiPadScale: 1.14, pickupDur: 1.00 }, note: "Six pillars, many angles." },
    { id: 40, name: "Pro Finale", target: 7, aiSpeed: 320, aiErr: 15, speedMult: 1.28, obstacles: [{ x: 310, y: 24, w: 20, h: 118 }, { x: 310, y: 278, w: 20, h: 118 }, { x: 180, y: 24, w: 20, h: 96 }, { x: 440, y: 300, w: 20, h: 96 }], pickups: ["grow", "shield"], pickupEvery: 4.5, pickupMax: 2, modifiers: { padScale: 0.90, aiPadScale: 1.16, pickupDur: 1.00 }, note: "Pro crown match." },

    // 41-50 · Elite Gauntlet: no-pickup tests and maximum pace
    { id: 41, name: "Elite Entry", target: 7, aiSpeed: 324, aiErr: 14, speedMult: 1.28, obstacles: [{ x: 240, y: 24, w: 20, h: 110 }, { x: 240, y: 286, w: 20, h: 110 }, { x: 400, y: 300, w: 20, h: 96 }, { x: 400, y: 24, w: 20, h: 80 }], pickups: ["fast"], pickupEvery: 5, pickupMax: 2, modifiers: { padScale: 0.90, aiPadScale: 1.16, pickupDur: 1.00 }, note: "Elite gauntlet begins." },
    { id: 42, name: "Sniper Gate", target: 7, aiSpeed: 328, aiErr: 14, speedMult: 1.29, obstacles: [{ x: 320, y: 24, w: 24, h: 122 }, { x: 320, y: 274, w: 24, h: 122 }], pickups: ["shield"], pickupEvery: 5, pickupMax: 2, modifiers: { padScale: 0.89, aiPadScale: 1.16, pickupDur: 1.00 }, note: "Precision AI behind a needle gate." },
    { id: 43, name: "Zig Zag Elite", target: 7, aiSpeed: 332, aiErr: 13, speedMult: 1.30, obstacles: [{ x: 180, y: 24, w: 22, h: 120 }, { x: 300, y: 276, w: 22, h: 120 }, { x: 420, y: 24, w: 22, h: 120 }], pickups: ["grow"], pickupEvery: 4.5, pickupMax: 2, modifiers: { padScale: 0.89, aiPadScale: 1.16, pickupDur: 1.00 }, note: "Three tall alternating walls." },
    { id: 44, name: "No Pickups I", target: 7, aiSpeed: 336, aiErr: 13, speedMult: 1.30, obstacles: [{ x: 320, y: 24, w: 24, h: 110 }, { x: 320, y: 286, w: 24, h: 110 }], pickups: [], pickupEvery: 0, pickupMax: 0, modifiers: { padScale: 0.88, aiPadScale: 1.18, pickupDur: 1.00 }, note: "Pure duel: no abilities spawn." },
    { id: 45, name: "Speed Demon", target: 8, aiSpeed: 340, aiErr: 12, speedMult: 1.32, obstacles: [], pickups: ["ball"], pickupEvery: 5, pickupMax: 2, modifiers: { padScale: 0.88, aiPadScale: 1.18, pickupDur: 1.00 }, note: "Halfway to 100: raw speed." },
    { id: 46, name: "Twin Needle", target: 7, aiSpeed: 344, aiErr: 12, speedMult: 1.32, obstacles: [{ x: 240, y: 24, w: 16, h: 122 }, { x: 240, y: 274, w: 16, h: 122 }, { x: 400, y: 24, w: 16, h: 122 }, { x: 400, y: 274, w: 16, h: 122 }], pickups: ["slow"], pickupEvery: 4.5, pickupMax: 2, modifiers: { padScale: 0.88, aiPadScale: 1.18, pickupDur: 1.00 }, note: "Two needle gates: thread carefully." },
    { id: 47, name: "Shield Wall", target: 7, aiSpeed: 348, aiErr: 11, speedMult: 1.33, obstacles: [{ x: 280, y: 24, w: 24, h: 80 }, { x: 280, y: 316, w: 24, h: 80 }, { x: 360, y: 24, w: 24, h: 80 }, { x: 360, y: 316, w: 24, h: 80 }], pickups: ["shield"], pickupEvery: 4.5, pickupMax: 2, modifiers: { padScale: 0.87, aiPadScale: 1.18, pickupDur: 1.10 }, note: "Bank shots through the middle." },
    { id: 48, name: "Cross Block", target: 7, aiSpeed: 352, aiErr: 11, speedMult: 1.34, obstacles: [{ x: 200, y: 24, w: 30, h: 130 }, { x: 410, y: 266, w: 30, h: 130 }], pickups: ["fast"], pickupEvery: 4.5, pickupMax: 2, modifiers: { padScale: 0.87, aiPadScale: 1.18, pickupDur: 1.00 }, note: "Diagonal walls leave a center lane." },
    { id: 49, name: "Endurance Gate", target: 8, aiSpeed: 356, aiErr: 10, speedMult: 1.34, obstacles: [{ x: 320, y: 24, w: 22, h: 118 }, { x: 320, y: 278, w: 22, h: 118 }], pickups: ["grow", "shield"], pickupEvery: 4, pickupMax: 2, modifiers: { padScale: 0.86, aiPadScale: 1.20, pickupDur: 1.05 }, note: "Long match behind a gate." },
    { id: 50, name: "Elite Finale", target: 8, aiSpeed: 360, aiErr: 10, speedMult: 1.36, obstacles: [{ x: 320, y: 24, w: 20, h: 116 }, { x: 320, y: 280, w: 20, h: 116 }, { x: 180, y: 24, w: 20, h: 100 }, { x: 440, y: 296, w: 20, h: 100 }], pickups: ["grow", "fast", "shield"], pickupEvery: 4, pickupMax: 2, modifiers: { padScale: 0.86, aiPadScale: 1.20, pickupDur: 1.05 }, note: "Elite crown match." },

    // 51-60 · Master Series: near-max AI and speed
    { id: 51, name: "Master Entry", target: 7, aiSpeed: 362, aiErr: 10, speedMult: 1.36, obstacles: [{ x: 260, y: 24, w: 20, h: 120 }, { x: 380, y: 276, w: 20, h: 120 }], pickups: ["grow"], pickupEvery: 4.5, pickupMax: 2, modifiers: { padScale: 0.86, aiPadScale: 1.20, pickupDur: 1.00 }, note: "Master series begins." },
    { id: 52, name: "Fast Court I", target: 7, aiSpeed: 363, aiErr: 9, speedMult: 1.37, obstacles: [], pickups: ["slow"], pickupEvery: 4.5, pickupMax: 2, modifiers: { padScale: 0.85, aiPadScale: 1.20, pickupDur: 1.00 }, note: "Only the slow pickup can save you." },
    { id: 53, name: "Gate Master", target: 7, aiSpeed: 364, aiErr: 9, speedMult: 1.37, obstacles: [{ x: 300, y: 24, w: 24, h: 122 }, { x: 300, y: 274, w: 24, h: 122 }], pickups: ["shield"], pickupEvery: 4, pickupMax: 2, modifiers: { padScale: 0.85, aiPadScale: 1.20, pickupDur: 1.10 }, note: "Needle gate, master AI." },
    { id: 54, name: "Twin Towers II", target: 7, aiSpeed: 365, aiErr: 9, speedMult: 1.38, obstacles: [{ x: 220, y: 24, w: 20, h: 130 }, { x: 220, y: 296, w: 20, h: 100 }, { x: 420, y: 24, w: 20, h: 100 }, { x: 420, y: 296, w: 20, h: 100 }], pickups: ["fast"], pickupEvery: 4.5, pickupMax: 2, modifiers: { padScale: 0.85, aiPadScale: 1.20, pickupDur: 1.00 }, note: "Tall towers, tight center." },
    { id: 55, name: "No Pickups II", target: 8, aiSpeed: 366, aiErr: 8, speedMult: 1.38, obstacles: [{ x: 320, y: 24, w: 26, h: 110 }, { x: 320, y: 286, w: 26, h: 110 }], pickups: [], pickupEvery: 0, pickupMax: 0, modifiers: { padScale: 0.84, aiPadScale: 1.22, pickupDur: 1.00 }, note: "No power-ups: pure skill." },
    { id: 56, name: "Slalom Blocks", target: 7, aiSpeed: 367, aiErr: 8, speedMult: 1.39, obstacles: [{ x: 180, y: 24, w: 20, h: 100 }, { x: 280, y: 296, w: 20, h: 100 }, { x: 380, y: 24, w: 20, h: 100 }, { x: 480, y: 296, w: 20, h: 100 }], pickups: ["grow"], pickupEvery: 4, pickupMax: 2, modifiers: { padScale: 0.84, aiPadScale: 1.22, pickupDur: 1.00 }, note: "Slalom through four walls." },
    { id: 57, name: "Shield Mastery", target: 7, aiSpeed: 368, aiErr: 8, speedMult: 1.39, obstacles: [{ x: 300, y: 24, w: 18, h: 90 }, { x: 300, y: 306, w: 18, h: 90 }], pickups: ["shield"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.84, aiPadScale: 1.22, pickupDur: 1.20 }, note: "Shields spawn often; use them well." },
    { id: 58, name: "Quick Hands", target: 7, aiSpeed: 369, aiErr: 8, speedMult: 1.40, obstacles: [], pickups: ["ball", "slow"], pickupEvery: 4, pickupMax: 2, modifiers: { padScale: 0.83, aiPadScale: 1.22, pickupDur: 1.00 }, note: "Fast hands, faster ball." },
    { id: 59, name: "Long Rally", target: 9, aiSpeed: 370, aiErr: 7, speedMult: 1.40, obstacles: [], pickups: ["grow", "fast"], pickupEvery: 4, pickupMax: 2, modifiers: { padScale: 0.83, aiPadScale: 1.22, pickupDur: 1.00 }, note: "First to 9: endurance test." },
    { id: 60, name: "Master Finale", target: 8, aiSpeed: 372, aiErr: 7, speedMult: 1.41, obstacles: [{ x: 310, y: 24, w: 20, h: 118 }, { x: 310, y: 278, w: 20, h: 118 }, { x: 190, y: 24, w: 18, h: 90 }, { x: 190, y: 306, w: 18, h: 90 }, { x: 430, y: 24, w: 18, h: 90 }, { x: 430, y: 306, w: 18, h: 90 }], pickups: ["grow", "shield"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.83, aiPadScale: 1.24, pickupDur: 1.05 }, note: "Master crown match." },

    // 61-70 · Champion Road: tight twins and long matches
    { id: 61, name: "Champion Entry", target: 7, aiSpeed: 373, aiErr: 7, speedMult: 1.41, obstacles: [{ x: 240, y: 24, w: 20, h: 120 }, { x: 400, y: 276, w: 20, h: 120 }], pickups: ["fast"], pickupEvery: 4, pickupMax: 2, modifiers: { padScale: 0.82, aiPadScale: 1.24, pickupDur: 1.00 }, note: "Champion road starts here." },
    { id: 62, name: "Tight Twins", target: 7, aiSpeed: 374, aiErr: 7, speedMult: 1.42, obstacles: [{ x: 250, y: 24, w: 16, h: 122 }, { x: 250, y: 274, w: 16, h: 122 }, { x: 390, y: 24, w: 16, h: 122 }, { x: 390, y: 274, w: 16, h: 122 }], pickups: ["slow"], pickupEvery: 4, pickupMax: 2, modifiers: { padScale: 0.82, aiPadScale: 1.24, pickupDur: 1.00 }, note: "Two needle gates at once." },
    { id: 63, name: "Speed Ladder", target: 7, aiSpeed: 375, aiErr: 7, speedMult: 1.42, obstacles: [], pickups: ["ball"], pickupEvery: 4, pickupMax: 2, modifiers: { padScale: 0.82, aiPadScale: 1.24, pickupDur: 1.00 }, note: "The ball keeps getting faster." },
    { id: 64, name: "Block Party", target: 7, aiSpeed: 376, aiErr: 6, speedMult: 1.43, obstacles: [{ x: 190, y: 24, w: 22, h: 90 }, { x: 290, y: 306, w: 22, h: 90 }, { x: 390, y: 24, w: 22, h: 90 }, { x: 470, y: 306, w: 22, h: 90 }], pickups: ["grow"], pickupEvery: 4, pickupMax: 2, modifiers: { padScale: 0.82, aiPadScale: 1.24, pickupDur: 1.00 }, note: "Four blocks, four angles." },
    { id: 65, name: "No Pickups III", target: 8, aiSpeed: 377, aiErr: 6, speedMult: 1.43, obstacles: [{ x: 320, y: 24, w: 28, h: 116 }, { x: 320, y: 280, w: 28, h: 116 }], pickups: [], pickupEvery: 0, pickupMax: 0, modifiers: { padScale: 0.81, aiPadScale: 1.26, pickupDur: 1.00 }, note: "No abilities, no mercy." },
    { id: 66, name: "Shield Gauntlet", target: 7, aiSpeed: 378, aiErr: 6, speedMult: 1.43, obstacles: [{ x: 280, y: 24, w: 20, h: 100 }, { x: 280, y: 296, w: 20, h: 100 }, { x: 380, y: 24, w: 20, h: 100 }, { x: 380, y: 296, w: 20, h: 100 }], pickups: ["shield"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.81, aiPadScale: 1.26, pickupDur: 1.20 }, note: "Shield or lose." },
    { id: 67, name: "Reaction Wall", target: 7, aiSpeed: 379, aiErr: 6, speedMult: 1.44, obstacles: [{ x: 320, y: 24, w: 22, h: 108 }, { x: 320, y: 288, w: 22, h: 108 }], pickups: ["ball"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.81, aiPadScale: 1.26, pickupDur: 1.00 }, note: "React faster than the AI." },
    { id: 68, name: "Mirror Gate", target: 7, aiSpeed: 380, aiErr: 6, speedMult: 1.44, obstacles: [{ x: 260, y: 24, w: 16, h: 120 }, { x: 260, y: 280, w: 16, h: 116 }, { x: 380, y: 24, w: 16, h: 116 }, { x: 380, y: 280, w: 16, h: 116 }], pickups: ["grow"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.81, aiPadScale: 1.26, pickupDur: 1.00 }, note: "Mirrored gates, mirrored pressure." },
    { id: 69, name: "Long Haul", target: 9, aiSpeed: 381, aiErr: 6, speedMult: 1.44, obstacles: [{ x: 300, y: 24, w: 22, h: 118 }, { x: 300, y: 278, w: 22, h: 118 }], pickups: ["grow", "shield"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.80, aiPadScale: 1.26, pickupDur: 1.05 }, note: "First to 9 behind a gate." },
    { id: 70, name: "Champion Finale", target: 8, aiSpeed: 382, aiErr: 6, speedMult: 1.45, obstacles: [{ x: 310, y: 24, w: 20, h: 120 }, { x: 310, y: 276, w: 20, h: 120 }, { x: 180, y: 24, w: 20, h: 80 }, { x: 180, y: 316, w: 20, h: 80 }, { x: 440, y: 24, w: 20, h: 80 }, { x: 440, y: 316, w: 20, h: 80 }], pickups: ["grow", "fast", "shield"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.80, aiPadScale: 1.28, pickupDur: 1.05 }, note: "Champion crown match." },

    // 71-80 · Legend Arena: maximum accuracy
    { id: 71, name: "Legend Entry", target: 8, aiSpeed: 383, aiErr: 6, speedMult: 1.45, obstacles: [{ x: 250, y: 24, w: 20, h: 118 }, { x: 390, y: 270, w: 20, h: 126 }], pickups: ["grow"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.80, aiPadScale: 1.28, pickupDur: 1.00 }, note: "Legend arena begins." },
    { id: 72, name: "Blade Gate", target: 8, aiSpeed: 384, aiErr: 6, speedMult: 1.45, obstacles: [{ x: 320, y: 24, w: 18, h: 122 }, { x: 320, y: 274, w: 18, h: 122 }], pickups: ["slow"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.80, aiPadScale: 1.28, pickupDur: 1.00 }, note: "A razor-thin fair gate." },
    { id: 73, name: "Pressure Cooker", target: 8, aiSpeed: 385, aiErr: 6, speedMult: 1.45, obstacles: [{ x: 200, y: 24, w: 22, h: 110 }, { x: 200, y: 286, w: 22, h: 110 }, { x: 420, y: 24, w: 22, h: 110 }, { x: 420, y: 286, w: 22, h: 110 }], pickups: ["shield"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.79, aiPadScale: 1.28, pickupDur: 1.10 }, note: "Two gates, one ball, no rest." },
    { id: 74, name: "Fast Hands", target: 8, aiSpeed: 386, aiErr: 6, speedMult: 1.46, obstacles: [], pickups: ["ball", "slow"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.79, aiPadScale: 1.28, pickupDur: 1.00 }, note: "A pure reflex duel." },
    { id: 75, name: "Fortress", target: 8, aiSpeed: 387, aiErr: 6, speedMult: 1.46, obstacles: [{ x: 280, y: 24, w: 18, h: 100 }, { x: 280, y: 296, w: 18, h: 100 }, { x: 360, y: 24, w: 18, h: 100 }, { x: 360, y: 296, w: 18, h: 100 }, { x: 320, y: 24, w: 14, h: 60 }, { x: 320, y: 336, w: 14, h: 60 }], pickups: ["shield"], pickupEvery: 3.5, pickupMax: 3, modifiers: { padScale: 0.79, aiPadScale: 1.30, pickupDur: 1.15 }, note: "The fortress has a center door." },
    { id: 76, name: "Sudden Death", target: 5, aiSpeed: 388, aiErr: 5, speedMult: 1.46, obstacles: [{ x: 320, y: 24, w: 24, h: 112 }, { x: 320, y: 284, w: 24, h: 112 }], pickups: [], pickupEvery: 0, pickupMax: 0, modifiers: { padScale: 0.79, aiPadScale: 1.30, pickupDur: 1.00 }, note: "Short match, lethal AI." },
    { id: 77, name: "Iron Curtain", target: 8, aiSpeed: 389, aiErr: 5, speedMult: 1.46, obstacles: [{ x: 260, y: 24, w: 20, h: 118 }, { x: 360, y: 278, w: 20, h: 118 }, { x: 300, y: 24, w: 20, h: 70 }, { x: 300, y: 326, w: 20, h: 70 }], pickups: ["grow"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.78, aiPadScale: 1.30, pickupDur: 1.00 }, note: "Weave through the curtain." },
    { id: 78, name: "Marathon", target: 9, aiSpeed: 390, aiErr: 5, speedMult: 1.46, obstacles: [], pickups: ["grow", "fast", "shield"], pickupEvery: 3.5, pickupMax: 2, modifiers: { padScale: 0.78, aiPadScale: 1.30, pickupDur: 1.00 }, note: "First to 9 in the legend arena." },
    { id: 79, name: "Mind Game", target: 8, aiSpeed: 391, aiErr: 5, speedMult: 1.47, obstacles: [{ x: 220, y: 24, w: 18, h: 120 }, { x: 220, y: 280, w: 18, h: 116 }, { x: 400, y: 24, w: 18, h: 116 }, { x: 400, y: 280, w: 18, h: 116 }], pickups: ["slow"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.78, aiPadScale: 1.30, pickupDur: 1.00 }, note: "The AI reads your angles." },
    { id: 80, name: "Legend Finale", target: 8, aiSpeed: 392, aiErr: 5, speedMult: 1.47, obstacles: [{ x: 310, y: 24, w: 20, h: 122 }, { x: 310, y: 274, w: 20, h: 122 }, { x: 190, y: 24, w: 18, h: 90 }, { x: 190, y: 306, w: 18, h: 90 }, { x: 430, y: 24, w: 18, h: 90 }, { x: 430, y: 306, w: 18, h: 90 }], pickups: ["grow", "shield"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.78, aiPadScale: 1.30, pickupDur: 1.05 }, note: "Legend crown match." },

    // 81-90 · Mythic Gauntlet: needle gates and no safety nets
    { id: 81, name: "Mythic Entry", target: 8, aiSpeed: 392, aiErr: 5, speedMult: 1.47, obstacles: [{ x: 240, y: 24, w: 20, h: 120 }, { x: 400, y: 272, w: 20, h: 124 }], pickups: ["grow"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.78, aiPadScale: 1.32, pickupDur: 1.00 }, note: "Mythic gauntlet begins." },
    { id: 82, name: "Storm Gate", target: 8, aiSpeed: 393, aiErr: 5, speedMult: 1.47, obstacles: [{ x: 300, y: 24, w: 22, h: 122 }, { x: 300, y: 274, w: 22, h: 122 }], pickups: ["shield"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.77, aiPadScale: 1.32, pickupDur: 1.10 }, note: "A needle gate in a storm." },
    { id: 83, name: "Double Needle", target: 8, aiSpeed: 393, aiErr: 5, speedMult: 1.47, obstacles: [{ x: 250, y: 24, w: 14, h: 122 }, { x: 250, y: 274, w: 14, h: 122 }, { x: 390, y: 24, w: 14, h: 122 }, { x: 390, y: 274, w: 14, h: 122 }], pickups: ["slow"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.77, aiPadScale: 1.32, pickupDur: 1.00 }, note: "Two needles, no room for error." },
    { id: 84, name: "Deep Deficit", target: 8, aiSpeed: 394, aiErr: 5, speedMult: 1.48, obstacles: [{ x: 300, y: 24, w: 20, h: 110 }, { x: 300, y: 286, w: 20, h: 110 }], pickups: ["grow", "fast"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.77, aiPadScale: 1.32, pickupDur: 1.00 }, note: "The AI starts sharp; stay calm." },
    { id: 85, name: "No Pickups IV", target: 8, aiSpeed: 394, aiErr: 5, speedMult: 1.48, obstacles: [{ x: 320, y: 24, w: 24, h: 116 }, { x: 320, y: 280, w: 24, h: 116 }], pickups: [], pickupEvery: 0, pickupMax: 0, modifiers: { padScale: 0.77, aiPadScale: 1.32, pickupDur: 1.00 }, note: "The last no-pickup duel." },
    { id: 86, name: "Gauntlet Run", target: 8, aiSpeed: 395, aiErr: 5, speedMult: 1.48, obstacles: [{ x: 180, y: 24, w: 20, h: 90 }, { x: 280, y: 306, w: 20, h: 90 }, { x: 380, y: 24, w: 20, h: 110 }, { x: 480, y: 286, w: 20, h: 110 }], pickups: ["shield"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.76, aiPadScale: 1.34, pickupDur: 1.10 }, note: "Run the mythic gauntlet." },
    { id: 87, name: "Wall of Pain", target: 8, aiSpeed: 395, aiErr: 5, speedMult: 1.48, obstacles: [{ x: 280, y: 24, w: 18, h: 120 }, { x: 280, y: 276, w: 18, h: 120 }, { x: 360, y: 24, w: 18, h: 120 }, { x: 360, y: 276, w: 18, h: 120 }], pickups: ["grow"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.76, aiPadScale: 1.34, pickupDur: 1.00 }, note: "Twin gates with a shared middle." },
    { id: 88, name: "Glass Cannon", target: 8, aiSpeed: 396, aiErr: 5, speedMult: 1.48, obstacles: [], pickups: ["fast"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.76, aiPadScale: 1.34, pickupDur: 1.00 }, note: "Fast ball, fragile paddles." },
    { id: 89, name: "The Climb", target: 9, aiSpeed: 396, aiErr: 5, speedMult: 1.48, obstacles: [{ x: 320, y: 24, w: 22, h: 120 }, { x: 320, y: 276, w: 22, h: 120 }], pickups: ["grow", "shield"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.76, aiPadScale: 1.34, pickupDur: 1.05 }, note: "First to 9 on the mythic peak." },
    { id: 90, name: "Mythic Finale", target: 8, aiSpeed: 397, aiErr: 5, speedMult: 1.48, obstacles: [{ x: 310, y: 24, w: 20, h: 120 }, { x: 310, y: 272, w: 20, h: 124 }, { x: 190, y: 24, w: 18, h: 100 }, { x: 190, y: 296, w: 18, h: 100 }, { x: 430, y: 24, w: 18, h: 100 }, { x: 430, y: 296, w: 18, h: 100 }], pickups: ["grow", "fast", "shield"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.76, aiPadScale: 1.34, pickupDur: 1.05 }, note: "Mythic crown match." },

    // 91-100 · Grandmaster Final: the last ten handcrafted bosses
    { id: 91, name: "Grandmaster Entry", target: 8, aiSpeed: 397, aiErr: 5, speedMult: 1.49, obstacles: [{ x: 390, y: 24, w: 20, h: 118 }, { x: 250, y: 270, w: 20, h: 126 }], pickups: ["grow"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.75, aiPadScale: 1.36, pickupDur: 1.00 }, note: "Grandmaster ladder begins." },
    { id: 92, name: "Final Gate", target: 8, aiSpeed: 398, aiErr: 4, speedMult: 1.49, obstacles: [{ x: 320, y: 24, w: 20, h: 122 }, { x: 320, y: 274, w: 20, h: 122 }], pickups: ["shield"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.75, aiPadScale: 1.36, pickupDur: 1.10 }, note: "The last needle gate." },
    { id: 93, name: "Triple Threat", target: 8, aiSpeed: 398, aiErr: 4, speedMult: 1.49, obstacles: [{ x: 220, y: 24, w: 18, h: 110 }, { x: 220, y: 286, w: 18, h: 110 }, { x: 320, y: 24, w: 18, h: 110 }, { x: 320, y: 286, w: 18, h: 110 }, { x: 420, y: 24, w: 18, h: 110 }, { x: 420, y: 286, w: 18, h: 110 }], pickups: ["slow"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.75, aiPadScale: 1.36, pickupDur: 1.00 }, note: "Three gates in a row." },
    { id: 94, name: "Speed of Light", target: 8, aiSpeed: 399, aiErr: 4, speedMult: 1.49, obstacles: [], pickups: ["ball"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.75, aiPadScale: 1.36, pickupDur: 1.00 }, note: "Maximum ball speed." },
    { id: 95, name: "Shieldless", target: 9, aiSpeed: 399, aiErr: 4, speedMult: 1.49, obstacles: [{ x: 320, y: 24, w: 22, h: 116 }, { x: 320, y: 280, w: 22, h: 116 }], pickups: [], pickupEvery: 0, pickupMax: 0, modifiers: { padScale: 0.74, aiPadScale: 1.38, pickupDur: 1.00 }, note: "First to 9 with no pickups." },
    { id: 96, name: "Pillar Maze", target: 8, aiSpeed: 400, aiErr: 4, speedMult: 1.50, obstacles: [{ x: 200, y: 24, w: 18, h: 100 }, { x: 200, y: 296, w: 18, h: 100 }, { x: 300, y: 24, w: 18, h: 100 }, { x: 300, y: 296, w: 18, h: 100 }, { x: 400, y: 24, w: 18, h: 100 }, { x: 400, y: 296, w: 18, h: 100 }], pickups: ["grow"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.74, aiPadScale: 1.38, pickupDur: 1.00 }, note: "Six pillars guard the center." },
    { id: 97, name: "Perfect AI", target: 8, aiSpeed: 400, aiErr: 4, speedMult: 1.50, obstacles: [{ x: 280, y: 24, w: 16, h: 120 }, { x: 280, y: 276, w: 16, h: 120 }, { x: 360, y: 24, w: 16, h: 120 }, { x: 360, y: 276, w: 16, h: 120 }], pickups: ["shield"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.74, aiPadScale: 1.38, pickupDur: 1.10 }, note: "The AI barely misses now." },
    { id: 98, name: "Marathon Final", target: 9, aiSpeed: 401, aiErr: 4, speedMult: 1.50, obstacles: [{ x: 320, y: 24, w: 20, h: 118 }, { x: 320, y: 278, w: 20, h: 118 }], pickups: ["grow", "fast", "shield"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.74, aiPadScale: 1.38, pickupDur: 1.00 }, note: "First to 9 behind the final gate." },
    { id: 99, name: "Final Boss", target: 8, aiSpeed: 402, aiErr: 4, speedMult: 1.50, obstacles: [{ x: 310, y: 24, w: 20, h: 120 }, { x: 310, y: 272, w: 20, h: 124 }, { x: 190, y: 24, w: 18, h: 90 }, { x: 190, y: 306, w: 18, h: 90 }, { x: 430, y: 24, w: 18, h: 90 }, { x: 430, y: 306, w: 18, h: 90 }], pickups: ["grow", "shield"], pickupEvery: 3, pickupMax: 2, modifiers: { padScale: 0.73, aiPadScale: 1.40, pickupDur: 1.05 }, note: "The final handcrafted boss." },
    { id: 100, name: "Champion of Champions", target: 9, aiSpeed: 405, aiErr: 3, speedMult: 1.52, obstacles: [{ x: 320, y: 24, w: 18, h: 120 }, { x: 320, y: 276, w: 18, h: 120 }, { x: 240, y: 24, w: 16, h: 90 }, { x: 240, y: 306, w: 16, h: 90 }, { x: 400, y: 24, w: 16, h: 90 }, { x: 400, y: 306, w: 16, h: 90 }], pickups: ["grow", "fast", "shield"], pickupEvery: 2.5, pickupMax: 2, modifiers: { padScale: 0.72, aiPadScale: 1.42, pickupDur: 1.05 }, note: "Beat level 100 to unlock the endless generator." },
];

function levelFor(num) {
    const n = clampLevel(num);
    if (n <= CAMPAIGN_LEVELS) return { ...LEVELS[n - 1], idx: n, endless: false };
    return genEndlessLevel(n);
}

function defaultCampaign() {
    return { schemaVersion: CAMPAIGN_SCHEMA, level: 1, best: 1 };
}

function loadCampaign() {
    try {
        for (const key of LEGACY_KEYS) localStorage.removeItem(key); // progress acak/versi lama tidak dipakai
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (!raw) return defaultCampaign();
        const data = JSON.parse(raw);
        if (!data || data.schemaVersion !== CAMPAIGN_SCHEMA) return defaultCampaign();
        return {
            schemaVersion: CAMPAIGN_SCHEMA,
            level: clampLevel(data.level),
            best: Math.max(1, clampLevel(data.best)),
        };
    } catch (err) {
        return defaultCampaign();
    }
}

function saveCampaign(prog) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            schemaVersion: CAMPAIGN_SCHEMA,
            level: clampLevel(prog.level),
            best: clampLevel(prog.best),
        }));
    } catch (err) { /* storage blocked */ }
}

/* Level generator acak — DIJAMIN bisa diselesaikan secara konstruktif:
   - pola "gate"  : celah >= 128px yang selalu memuat garis tengah lapangan,
   - pola "blocks": balok hanya di pita atas/bawah, koridor tengah selalu bebas.
   Akibatnya jalur lurus horizontal y = H/2 tidak pernah terhalang. */
function genLevel(idx, rand = Math.random) {
    const r = rand;
    const speedMult = Math.min(1.35, 0.92 + idx * 0.035 + r() * 0.06);
    const aiSpeed = Math.min(330, 220 + idx * 9 + r() * 24);
    const aiErr = Math.max(14, 34 - idx * 2);
    const obstacles = [];
    let name = "Classic Court";
    if (idx > 1) {
        if (r() < 0.5) {
            const twin = idx >= 4 && r() < 0.5;
            const xs = twin ? [243 + (r() * 40 - 20), 397 + (r() * 40 - 20)] : [320 + (r() * 120 - 60)];
            for (const cx of xs) {
                const gap = 128 + r() * 44;                 // celah lebar, selalu memuat tengah
                const gc = H / 2 + (r() * 64 - 32);         // pusat celah dekat garis tengah
                const w = 16, x = Math.round(cx - w / 2);
                const topH = Math.round(gc - gap / 2 - 24);
                const botY = Math.round(gc + gap / 2);
                if (topH > 18) obstacles.push({ x, y: 24, w, h: topH });
                if (H - 24 - botY > 18) obstacles.push({ x, y: botY, w, h: H - 24 - botY });
            }
            name = twin ? "Twin Gates" : "Single Gate";
        } else {
            const n = 1 + Math.floor(r() * Math.min(3, 1 + idx / 2));
            const names = ["Skyline", "Low Tide", "Stalactites", "Drift Blocks"];
            name = names[Math.floor(r() * names.length)];
            for (let i = 0; i < n; i++) {
                for (let tries = 0; tries < 12; tries++) {
                    const w = Math.round(18 + r() * 14), h = Math.round(44 + r() * 70);
                    const x = Math.round(clamp(W * 0.3 + r() * W * 0.4 - w / 2, 150, 490 - w));
                    const y = Math.round(r() < 0.5 ? 24 + r() * 26 : H - 24 - h - r() * 26);
                    const hit = obstacles.some((o) =>
                        x < o.x + o.w + 12 && x + w > o.x - 12 && y < o.y + o.h + 12 && y + h > o.y - 12);
                    if (!hit) { obstacles.push({ x, y, w, h }); break; }
                }
            }
        }
    }
    return { idx, name, speedMult, aiSpeed, aiErr, obstacles };
}

/* PRNG deterministik untuk endless 101+: level yang sama selalu menghasilkan arena sama. */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function genEndlessLevel(num) {
    const n = clampLevel(num);
    const k = n - CAMPAIGN_LEVELS;                 // 1..
    const tier = Math.floor((k - 1) / 10);
    const cycle = (k - 1) % 5;
    const rnd = mulberry32((n * 2654435761) >>> 0);
    const base = genLevel(n, rnd);                  // pola tetap menjaga koridor tengah
    const pickupSets = [
        ["grow", "fast"], ["slow", "ball"], ["shield"],
        ["grow", "shield", "fast"], ["slow", "ball", "shield"],
    ];
    return {
        ...base,
        idx: n,
        name: `Tier ${tier + 1} · ${["Gate", "Twin", "Speed", "Shield", "Final"][cycle]}`,
        target: Math.min(11, 9 + Math.min(2, Math.floor(tier / 3)) + (cycle === 4 ? 1 : 0)),
        speedMult: Math.min(1.55, 1.32 + tier * 0.02),
        aiSpeed: Math.min(380, 322 + tier * 5),
        aiErr: Math.max(6, 16 - tier),
        pickups: pickupSets[cycle],
        pickupEvery: Math.max(2.5, 6 - tier * 0.3),
        pickupMax: Math.min(3, 1 + Math.floor(tier / 4) + (cycle === 2 ? 1 : 0)),
        modifiers: { padScale: 1 - Math.min(0.12, tier * 0.01), aiPadScale: 1 + Math.min(0.15, tier * 0.015), pickupDur: 1 },
        note: `Endless generator · tier ${tier + 1}`,
        endless: true,
    };
}

/* Variasi arena dalam level yang sama: mirror vertikal/horizontal, selalu adil. */
function variantObstacles(obstacles, variant) {
    const v = ((variant % 4) + 4) % 4;
    return obstacles.map((o) => {
        let { x, y, w, h } = o;
        if (v & 1) y = H - y - h;
        if (v & 2) x = W - x - w;
        return { x, y, w, h };
    });
}

function initialState(level) {
    return {
        phase: "idle", paused: false,           // idle | serve | play | over
        level,
        arenaVariant: 0,
        sides: ["left", "right"],               // sides[playerIndex] -> sisi paddle
        server: 0, serveT: 0, serveDir: -1,
        ball: { x: W / 2, y: H / 2, dx: 0, dy: 0 },
        pads: { left: H / 2, right: H / 2 },
        score: [0, 0], lastTouch: 0,
        fx: [freshFx(), freshFx()], slowBall: 0,
        pickups: [], spawnT: level.pickupEvery ?? 6, pickId: 1,
        aiErr: 0, winner: null, cheated: false, cleared: false, nextLevel: null,
    };
}

/* ================================ mount ================================ */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    const myPi = playerIndex;
    // Campaign hanya untuk mode solo vs AI. Key baru + schema version = progress lama di-reset.
    const campaign = online ? null : loadCampaign();
    let levelNum = campaign ? clampLevel(campaign.level) : 1;
    let roomData = room?.room || null;
    let state = null;
    let mounted = true;

    /* -------- UI lokal (tidak masuk state kanonik) -------- */
    const ui = { help: false, cheats: false, autoResume: false };
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("pongHelpSeen") === "1"; } catch (err) { seenHelp = true; }
    if (!seenHelp) {
        ui.help = true;
        try { localStorage.setItem("pongHelpSeen", "1"); } catch (err) { /* storage blocked */ }
    }
    const cheats = { autopilot: false, slowmo: false, giant: false, tiny: false, freeze: false };
    const keys = { up: false, down: false };
    const input = { dir: 0, y: null };        // input milik client ini
    let guestInput = { dir: 0, y: null };     // input guest, disimpan di host
    let dragging = false;
    let raf = 0, lastT = 0, lastPub = 0, lastSent = 0, toastTimer = 0;
    let gotState = !online || room.isHost, lastStateT = 0, view = null;
    let obsSig = "";
    const subs = [];
    ensureGameStyle(META.id, GAME_CSS);

    /* -------- tutorial (dipakai di overlay start & help) -------- */
    const TUT = `
<ul class="pg-tut">
  <li><b>Goal</b> — first to the level target (3-9 points). Miss the ball and your opponent scores.</li>
  <li><b>Desktop</b> — <span class="k">W</span>/<span class="k">S</span> or <span class="k">\u2191</span>/<span class="k">\u2193</span>, or simply hover the mouse over the court. <span class="k">Space</span> pause \u00B7 <span class="k">R</span> restart \u00B7 <span class="k">H</span> help.</li>
  <li><b>Mobile</b> — drag on the court, or hold the \u25B2/\u25BC buttons below it.</li>
  <li><b>Angles</b> — hit with the paddle edge for sharp returns, the center for flat shots.</li>
  <li><b>Levels</b> — 100 handcrafted campaign arenas, then an endless generator from level 101+. Win the level target to unlock the next one; a center corridor is always open, so every level is winnable.</li>
  <li><b>Abilities</b> — steer the ball into a floating pickup. The last player who touched the ball gains the power for a few seconds.</li>
  <li><b>Serve</b> — a coin toss decides who serves first; after each point, the scorer serves.</li>
  <li><b>Multiplayer</b> — sides are shuffled randomly every match. Your paddle is the indigo one.</li>
</ul>
<div class="pg-legend">${TYPES.map((t) =>
        `<span><b>${ABILITIES[t].label}</b> \u00B7 ${ABILITIES[t].dur}s</span>`).join("")}</div>`;

    /* -------- shell (mengikuti template game-app, desain minimalis) -------- */
    /* ---------- shell (UI kit) ---------- */
    const shell = createGameShell(root, {
      prefix: "pong-app",
      dataKey: "pong",
      boardClass: "pg-panel",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["wave", "hp"],
        keys: { level: "level", score: "me", best: "best" },
        keyAttrs: {},
        values: { level: "Lv 1/100", me: 0, best: 1 },
      },
      info: [
        { raw: '<span class="pg-chip me"><span data-hud="meName">You</span> <span class="pg-fx" data-hud="meFx"></span></span>' },
        { raw: '<span class="pg-chip foe"><span data-hud="foeName">AI</span> <b data-hud="foe">0</b><span class="pg-fx" data-hud="foeFx"></span></span>' },
        { raw: '<span class="pg-chip game-status"><i class="game-status-dot" data-el="dot"></i><span data-status>Ready</span></span>' },
        { raw: '<span class="pg-chip" data-hud="serve" hidden></span>' },
        { raw: '<span class="pg-chip" data-hud="cheat" hidden>cheats on</span>' },
      ],
      controls: [
        { label: "New layout", attrs: ' data-act="shuffle" data-role="ctrl" aria-label="Shuffle level" title="Shuffle level"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "pg-board", viewBox: "0 0 640 420", preserveAspectRatio: "xMidYMid meet", "aria-label": "Pong board" }, board);
          svg.insertAdjacentHTML("beforeend", `
            <rect class="pg-court" x="1" y="1" width="638" height="418" rx="14"></rect>
            <line class="pg-mid" x1="320" y1="14" x2="320" y2="406"></line>
            <text class="pg-big" data-el="bigL" x="165" y="150" font-size="76" font-family="inherit" text-anchor="middle">0</text>
            <text class="pg-big" data-el="bigR" x="475" y="150" font-size="76" font-family="inherit" text-anchor="middle">0</text>
            <g data-el="obs"></g>
            <line class="pg-shield" data-el="shL" x1="8" y1="18" x2="8" y2="402" style="opacity:0"></line>
            <line class="pg-shield" data-el="shR" x1="632" y1="18" x2="632" y2="402" style="opacity:0"></line>
            <g data-el="picks"></g>
            <rect class="pg-pad me" data-el="padL" x="24" y="173" width="12" height="74" rx="6"></rect>
            <rect class="pg-pad foe" data-el="padR" x="604" y="173" width="12" height="74" rx="6"></rect>
            <circle class="pg-ball" data-el="ball" cx="320" cy="210" r="7"></circle>`);
          mk("div", { class: "pg-toast", "data-el": "toast", "aria-live": "polite" }, board);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Pong — how to play",
          body: `<p class="sub" data-el="startInfo"></p>${TUT}`,
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="start">Start match</button><button class="gui-btn" type="button" data-act="shuffle" data-role="ctrl">Shuffle level</button></div><p class="gui-note" data-el="guestNote" hidden>You are the guest — the host starts the match.</p></div>',
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal & desktop", items: [
              "First to the level target (3-9 points). Miss the ball and your opponent scores.",
              '<span class="gui-kbd">W</span>/<span class="gui-kbd">S</span> or arrows, or hover the mouse over the court. <span class="gui-kbd">Space</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">H</span> help.',
            ] },
            { title: "Mobile & angles", items: [
              "Drag on the court, or hold the up/down buttons below it.",
              "Hit with the paddle edge for sharp returns, the center for flat shots.",
            ] },
            { title: "Levels & abilities", items: [
              "Campaign: 100 handcrafted arenas, then endless generated levels from 101+. Win the level target to unlock the next; a center corridor is always open, so every level is winnable.",
              "Steer the ball into a floating pickup. The last player who touched the ball gains the power for a few seconds.",
              "A coin toss decides who serves first; after each point, the scorer serves.",
              "In multiplayer, sides are shuffled randomly every match.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        over: {
          title: '<span data-el="ovTitle">Game over</span>',
          body: '<p class="sub" data-el="ovSub"></p>',
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="again">Play again · next level</button></div><p class="gui-note">Win to unlock the next campaign level. After level 100 the endless generator continues at 101+.</p></div>',
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close-cheats",
          toggles: [
            { key: "cheat", value: "autopilot", label: "Auto-play (perfect paddle)" },
            { key: "cheat", value: "slowmo", label: "Slow motion ball" },
            { key: "cheat", value: "giant", label: "Giant paddle" },
            { key: "cheat", value: "tiny", label: "Tiny enemy paddle" },
            { key: "cheat", value: "freeze", label: "Freeze enemy" },
          ],
          cardActions: [
            { key: "act", value: "cheatPoint", label: "+1 point" },
            { key: "act", value: "cheatWin", label: "Win now" },
          ],
          note: "Offline practice only — using any cheat tags the match",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const pad = mk("div", { class: "pg-touch" }, padEl);
          for (const [dir, glyph] of [["up", "▲"], ["down", "▼"]]) mk("button", { class: "pg-vbtn", type: "button", "data-hold": dir, "aria-label": "Move paddle " + dir, text: glyph }, pad);
        },
      },
    });

    /* -------- refs -------- */
    const $ = (sel) => root.querySelector(sel);
    /* UI-kit alias: standar tombol memakai data-act/data-role seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelector("[data-cheats]")?.setAttribute("data-role", "local");
    root.querySelector("[data-pause]")?.setAttribute("data-role", "ctrl");
    root.querySelector("[data-restart]")?.setAttribute("data-role", "ctrl");
    const svg = $(".pg-board");
    const padL = $('[data-el="padL"]'), padR = $('[data-el="padR"]');
    const ballEl = $('[data-el="ball"]');
    const bigL = $('[data-el="bigL"]'), bigR = $('[data-el="bigR"]');
    const obsG = $('[data-el="obs"]'), pickG = $('[data-el="picks"]');
    const shL = $('[data-el="shL"]'), shR = $('[data-el="shR"]');
    const toastEl = $('[data-el="toast"]'), dotEl = $('[data-el="dot"]'), statusEl = $("[data-status]");
    const hud = {
        level: $('[data-hud="level"]'), me: $('[data-hud="me"]'), foe: $('[data-hud="foe"]'),
        best: $('[data-hud="best"]'),
        meName: $('[data-hud="meName"]'), foeName: $('[data-hud="foeName"]'),
        meFx: $('[data-hud="meFx"]'), foeFx: $('[data-hud="foeFx"]'),
        serve: $('[data-hud="serve"]'), cheat: $('[data-hud="cheat"]'),
    };
    const ovStart = $('[data-ov="start"]'), ovHelp = $('[data-ov="help"]'), ovPause = $('[data-ov="pause"]');
    const ovOver = $('[data-ov="over"]'), ovCheats = $('[data-ov="cheats"]');
    const startInfo = $('[data-el="startInfo"]'), guestNote = $('[data-el="guestNote"]');
    const pauseSub = $('[data-el="pauseSub"]'), ovTitle = $('[data-el="ovTitle"]'), ovSub = $('[data-el="ovSub"]');
    const startBtn = ovStart.querySelector('[data-act="start"]');
    const againBtn = ovOver.querySelector('[data-act="again"]');
    const show = (el) => el.removeAttribute("hidden");
    const hide = (el) => el.setAttribute("hidden", "");

    /* -------- helper role/state -------- */
    const isHost = () => !online || room.isHost;
    const sideOf = (pi) => state.sides[pi];
    const piOfSide = (s) => (state.sides[0] === s ? 0 : 1);
    const nameOf = (pi) => pi === myPi ? (playerName || "You") : (online ? (room.isHost ? "Guest" : "Host") : "AI");
    const canSim = () => state && isHost() && state.phase !== "idle" && state.phase !== "over" && !state.paused;
    const playable = () => state && (state.phase === "serve" || state.phase === "play") && !state.paused && !ui.help && !ui.cheats;

    function heightFor(pi) {
        const mods = state.level.modifiers || {};
        let h = PH * (state.fx[pi].grow > 0 ? 1.55 : 1);
        h *= pi === 0 ? (mods.padScale ?? 1) : (mods.aiPadScale ?? 1);
        if (!online) {
            if (cheats.giant && pi === myPi) h *= 1.8;
            if (cheats.tiny && pi !== myPi) h *= 0.55;
        }
        return h;
    }
    function speedFor(pi) {
        const f = state.fx[pi];
        let s = (pi === 1 && !online) ? state.level.aiSpeed : PLAYER_SPEED;
        if (f.fast > 0) s *= 1.6;
        if (f.slowed > 0) s *= 0.5;
        if (!online && cheats.freeze && pi !== myPi) s = 0;
        return s;
    }
    const ballSpeed = () =>
        BASE_SPEED * state.level.speedMult * (state.slowBall > 0 ? 0.7 : 1) * (!online && cheats.slowmo ? 0.5 : 1);
    const ballToward = (pi) => (sideOf(pi) === "left" ? state.ball.dx < 0 : state.ball.dx > 0);

    function showToast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
    }

    /* -------- publish / actions (mengikuti pola template) -------- */
    function publish(force) {
        if (!online || !room.isHost) return;
        const now = performance.now();
        if (force || now - lastPub > 90) {
            lastPub = now;
            room.publishState(state).catch(console.warn);
        }
    }
    function applyAction(action, actor) {
        if (!action || typeof action !== "object") return;
        if (action.type === "input") {
            if (!online || actor !== 1) return;
            guestInput.dir = clamp(Math.round(Number(action.dir) || 0), -1, 1);
            guestInput.y = action.y == null ? null : clamp(Number(action.y) || 0, 0, H);
            return;
        }
        if (action.type === "requestStart") {
            if (!isHost()) return;
            if (state.phase === "idle") startMatch(false);
            else if (state.phase === "over") startMatch(true);
        }
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }
    function sendInput(force) {
        if (!online || room.isHost) return;
        const now = performance.now();
        if (!force && now - lastSent < 80) return;
        lastSent = now;
        submitAction({ type: "input", dir: input.dir, y: input.y });
    }

    /* -------- alur pertandingan (host / offline) -------- */
    function beginServe(pi) {
        state.phase = "serve";
        state.serveT = 1.15;
        state.server = pi;
        state.serveDir = sideOf(1 - pi) === "left" ? -1 : 1; // arah bola = ke penerima
        state.ball = { x: W / 2, y: H / 2, dx: 0, dy: 0 };
        state.lastTouch = pi;
        state.aiErr = (Math.random() * 2 - 1) * state.level.aiErr;
    }
    function saveLevelPointer(num) {
        if (!campaign) return;
        levelNum = clampLevel(num);
        campaign.level = levelNum;
        if (levelNum > campaign.best) campaign.best = levelNum;
        saveCampaign(campaign);
    }
    function startMatch(nextLevel) {
        if (!isHost()) return;
        if (nextLevel) {
            if (online) state.level = genLevel(state.level.idx + 1);
            else {
                const next = state.cleared && !state.cheated ? state.nextLevel : levelNum;
                saveLevelPointer(next);
                state.level = levelFor(levelNum);
                state.arenaVariant = 0;
            }
        }
        obsSig = "";
        state.score = [0, 0];
        state.winner = null;
        state.cleared = false;
        state.nextLevel = null;
        state.cheated = !online && Object.values(cheats).some(Boolean);
        state.paused = false;
        state.fx = [freshFx(), freshFx()];
        state.slowBall = 0;
        state.pickups = [];
        state.spawnT = state.level.pickupEvery ?? (5 + Math.random() * 4);
        state.pads.left = state.pads.right = H / 2;
        // posisi pemain diacak khusus multiplayer; vs bot manusia selalu kiri
        state.sides = online && Math.random() < 0.5 ? ["right", "left"] : ["left", "right"];
        const server = Math.random() < 0.5 ? 0 : 1; // coin toss: siapa serve duluan
        beginServe(server);
        input.y = null; guestInput = { dir: 0, y: null }; view = null;
        showToast(`${nameOf(server)} serves first${online ? ` \u00B7 you play ${sideOf(myPi)}` : ""}`);
        publish(true);
    }
    function launch() {
        const t = Math.random() * 0.44 - 0.22;
        state.ball.dx = Math.cos(t) * state.serveDir;
        state.ball.dy = Math.sin(t);
        state.phase = "play";
    }
    function point(pi) {
        state.score[pi] += 1;
        const target = state.level.target || WIN_SCORE;
        if (state.score[pi] >= target) {
            state.phase = "over";
            state.winner = pi;
            if (!online) {
                if (pi === myPi && !state.cheated) {
                    const next = clampLevel(levelNum + 1);
                    state.nextLevel = next;
                    state.cleared = true;
                    campaign.level = Math.max(campaign.level, next);
                    campaign.best = Math.max(campaign.best, next);
                    saveCampaign(campaign);
                } else {
                    state.nextLevel = levelNum;
                    state.cleared = false;
                }
            }
        } else {
            beginServe(pi); // pencetak poin serve berikutnya
        }
        showToast(`${nameOf(pi)} scores!`);
        publish(true);
    }
    function applyAbility(type, pi) {
        const A = ABILITIES[type];
        const dur = A.dur * (state.level.modifiers?.pickupDur ?? 1);
        if (type === "slow") state.fx[1 - pi].slowed = dur;
        else if (type === "ball") state.slowBall = dur;
        else state.fx[pi][type] = dur;
        showToast(`${A.icon} ${nameOf(pi)}: ${A.label} (${Math.round(dur)}s)`);
        publish(true);
    }
    function spawnPickup() {
        for (let tries = 0; tries < 24; tries++) {
            const x = 170 + Math.random() * 300, y = 46 + Math.random() * (H - 92);
            const nearObs = state.level.obstacles.some((o) => {
                const nx = clamp(x, o.x - 20, o.x + o.w + 20), ny = clamp(y, o.y - 20, o.y + o.h + 20);
                return (x - nx) * (x - nx) + (y - ny) * (y - ny) < 15 * 15;
            });
            const nearCenter = (x - W / 2) ** 2 + (y - H / 2) ** 2 < 60 * 60;
            const nearPick = state.pickups.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 46 * 46);
            if (!nearObs && !nearCenter && !nearPick) {
                const pool = state.level.pickups && state.level.pickups.length ? state.level.pickups : TYPES;
                state.pickups.push({ id: state.pickId++, x, y, type: pool[Math.floor(Math.random() * pool.length)], t: 12 });
                publish(true);
                return;
            }
        }
    }

    /* -------- paddle -------- */
    function moveToward(pi, target, spd, dt) {
        const side = sideOf(pi), h = heightFor(pi);
        const d = clamp(target, h / 2, H - h / 2) - state.pads[side];
        const mx = spd * dt;
        state.pads[side] = clamp(state.pads[side] + (Math.abs(d) <= mx ? d : Math.sign(d) * mx), h / 2, H - h / 2);
    }
    function controlPad(pi, dir, y, dt) {
        const side = sideOf(pi), h = heightFor(pi);
        if (dir) {
            state.pads[side] = clamp(state.pads[side] + dir * speedFor(pi) * dt, h / 2, H - h / 2);
        } else if (y != null) {
            moveToward(pi, y, DRAG_SPEED * (state.fx[pi].fast > 0 ? 1.3 : 1), dt);
        }
    }
    function updateSelf(dt) {
        if (!online && cheats.autopilot) {
            moveToward(myPi, ballToward(myPi) ? state.ball.y : H / 2, 900, dt);
            return;
        }
        controlPad(myPi, input.dir, input.y, dt);
    }
    function updateFoe(dt) {
        if (online) { controlPad(1, guestInput.dir, guestInput.y, dt); return; }
        const toward = ballToward(1);
        const target = toward ? state.ball.y + state.aiErr : H / 2;
        moveToward(1, target, speedFor(1) * (toward ? 1 : 0.55), dt);
    }

    /* -------- bola: substep anti-tunneling + obstacle + pickup + shield -------- */
    function hitPaddle(side, face, outX, dirSign) {
        const pi = piOfSide(side), h = heightFor(pi);
        const rel = clamp((state.ball.y - state.pads[side]) / (h / 2 + R), -1, 1);
        const a = rel * MAX_ANGLE;
        state.ball.x = outX;
        state.ball.dx = Math.cos(a) * dirSign;
        state.ball.dy = Math.sin(a);
        state.lastTouch = pi;
        if (!online && pi === 0) state.aiErr = (Math.random() * 2 - 1) * state.level.aiErr;
    }
    function stepBall(dt) {
        const b = state.ball;
        let rem = dt;
        const spd = ballSpeed();
        const maxH = 4 / Math.max(spd, 1);
        while (rem > 0) {
            const h = Math.min(rem, maxH);
            rem -= h;
            b.x += b.dx * spd * h;
            b.y += b.dy * spd * h;
            if (b.y < R) { b.y = 2 * R - b.y; b.dy = Math.abs(b.dy); }
            if (b.y > H - R) { b.y = 2 * (H - R) - b.y; b.dy = -Math.abs(b.dy); }
            // obstacle (circle vs AABB)
            for (const o of state.level.obstacles) {
                const nx = clamp(b.x, o.x, o.x + o.w), ny = clamp(b.y, o.y, o.y + o.h);
                const dx = b.x - nx, dy = b.y - ny;
                if (dx * dx + dy * dy < R * R) {
                    if (dx === 0 && dy === 0) { b.dy = -b.dy; continue; }
                    if (Math.abs(dx) > Math.abs(dy)) {
                        b.x = dx < 0 ? o.x - R - 0.1 : o.x + o.w + R + 0.1;
                        b.dx = dx < 0 ? -Math.abs(b.dx) : Math.abs(b.dx);
                    } else {
                        b.y = dy < 0 ? o.y - R - 0.1 : o.y + o.h + R + 0.1;
                        b.dy = dy < 0 ? -Math.abs(b.dy) : Math.abs(b.dy);
                    }
                }
            }
            // paddle kiri / kanan
            if (b.dx < 0) {
                const face = PADX + PW, hl = heightFor(piOfSide("left"));
                if (b.x - R <= face && b.x + R >= PADX &&
                    b.y >= state.pads.left - hl / 2 - R && b.y <= state.pads.left + hl / 2 + R) {
                    hitPaddle("left", face, face + R + 0.5, 1);
                }
            } else if (b.dx > 0) {
                const face = W - PADX - PW, hr = heightFor(piOfSide("right"));
                if (b.x + R >= face && b.x - R <= W - PADX &&
                    b.y >= state.pads.right - hr / 2 - R && b.y <= state.pads.right + hr / 2 + R) {
                    hitPaddle("right", face, face - R - 0.5, -1);
                }
            }
            // pickup ability
            for (let i = state.pickups.length - 1; i >= 0; i--) {
                const p = state.pickups[i];
                if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < (R + 13) ** 2) {
                    state.pickups.splice(i, 1);
                    applyAbility(p.type, state.lastTouch);
                }
            }
            // gawang + shield
            if (b.x < -R * 3) {
                const pi = piOfSide("left");
                if (state.fx[pi].shield > 0) {
                    state.fx[pi].shield = 0;
                    b.x = PADX + PW + R + 2; b.dx = Math.abs(b.dx);
                    showToast(`${ABILITIES.shield.icon} ${nameOf(pi)} shield save!`);
                    publish(true);
                } else { point(piOfSide("right")); return; }
            }
            if (b.x > W + R * 3) {
                const pi = piOfSide("right");
                if (state.fx[pi].shield > 0) {
                    state.fx[pi].shield = 0;
                    b.x = W - PADX - PW - R - 2; b.dx = -Math.abs(b.dx);
                    showToast(`${ABILITIES.shield.icon} ${nameOf(pi)} shield save!`);
                    publish(true);
                } else { point(piOfSide("left")); return; }
            }
        }
    }

    function update(dt) {
        if (state.phase === "serve") {
            state.serveT -= dt;
            if (state.serveT <= 0) launch();
        } else if (state.phase === "play") {
            stepBall(dt);
            if (state.phase === "play") {
                state.spawnT -= dt;
                const pickupOpen = !state.level.pickups || state.level.pickups.length > 0;
                if (state.spawnT <= 0 && pickupOpen && state.pickups.length < (state.level.pickupMax ?? 2)) {
                    spawnPickup();
                    state.spawnT = state.level.pickupEvery ?? (5 + Math.random() * 4);
                }
                let removed = false;
                for (let i = state.pickups.length - 1; i >= 0; i--) {
                    state.pickups[i].t -= dt;
                    if (state.pickups[i].t <= 0) { state.pickups.splice(i, 1); removed = true; }
                }
                if (removed) publish(true);
            }
        }
        for (const f of state.fx) {
            for (const k of ["grow", "fast", "slowed", "shield"]) f[k] = Math.max(0, f[k] - dt);
        }
        state.slowBall = Math.max(0, state.slowBall - dt);
        updateSelf(dt);
        updateFoe(dt);
    }

    /* -------- render -------- */
    function smoothView(dt) {
        const age = gotState ? Math.min(0.12, (performance.now() - lastStateT) / 1000) : 0;
        const moving = state.phase === "play" && !state.paused;
        const sp = ballSpeed();
        const tx = state.ball.x + (moving ? state.ball.dx * sp * age : 0);
        const ty = state.ball.y + (moving ? state.ball.dy * sp * age : 0);
        if (!view) view = { bx: tx, by: ty, ly: state.pads.left, ry: state.pads.right };
        const k = 1 - Math.exp(-14 * Math.max(dt, 0.001));
        view.bx += (tx - view.bx) * k;
        view.by += (ty - view.by) * k;
        view.ly += (state.pads.left - view.ly) * k;
        view.ry += (state.pads.right - view.ry) * k;
        return view;
    }
    function fxStr(pi) {
        const f = state.fx[pi], parts = [];
        if (f.grow > 0) parts.push(`${ABILITIES.grow.icon}${Math.ceil(f.grow)}`);
        if (f.fast > 0) parts.push(`${ABILITIES.fast.icon}${Math.ceil(f.fast)}`);
        if (f.slowed > 0) parts.push(`${ABILITIES.slow.icon}${Math.ceil(f.slowed)}`);
        if (f.shield > 0) parts.push(`${ABILITIES.shield.icon}${Math.ceil(f.shield)}`);
        return parts.join(" ");
    }
    function syncPickups() {
        const want = new Set(state.pickups.map((p) => p.id));
        for (const ch of Array.from(pickG.children)) {
            if (!want.has(Number(ch.dataset.id))) ch.remove();
        }
        for (const p of state.pickups) {
            let el = pickG.querySelector(`[data-id="${p.id}"]`);
            if (!el) {
                el = document.createElementNS(SVGNS, "g");
                el.dataset.id = String(p.id);
                el.setAttribute("class", "pg-pickup");
                el.innerHTML = `<circle r="13" stroke="${ABILITIES[p.type].color}"></circle><text y="1">${ABILITIES[p.type].icon}</text>`;
                pickG.appendChild(el);
            }
            el.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
            el.firstChild.style.opacity = String(Math.max(0.25, Math.min(1, p.t / 2)));
        }
    }
    function setStatus(text, tone) {
        statusEl.textContent = text;
        dotEl.className = "game-status-dot" + (tone ? " " + tone : "");
    }
    function syncHudButtons() {
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = state.paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", state.paused ? "Resume" : "Pause");
            pbtn.setAttribute("title", state.paused ? "Resume (P)" : "Pause (P)");
            pbtn.disabled = online && !room.isHost;
        }
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", Object.values(cheats).some(Boolean));
    }
    function render(dt) {
        if (!state) return;
        const guest = online && !room.isHost;
        const v = guest ? smoothView(dt) : { bx: state.ball.x, by: state.ball.y, ly: state.pads.left, ry: state.pads.right };
        const piL = piOfSide("left"), piR = piOfSide("right");
        const lh = heightFor(piL), rh = heightFor(piR);
        padL.setAttribute("y", (v.ly - lh / 2).toFixed(1));
        padL.setAttribute("height", lh.toFixed(1));
        padL.setAttribute("class", "pg-pad " + (piL === myPi ? "me" : "foe"));
        padR.setAttribute("y", (v.ry - rh / 2).toFixed(1));
        padR.setAttribute("height", rh.toFixed(1));
        padR.setAttribute("class", "pg-pad " + (piR === myPi ? "me" : "foe"));
        ballEl.setAttribute("cx", v.bx.toFixed(1));
        ballEl.setAttribute("cy", v.by.toFixed(1));
        ballEl.classList.toggle("serve", state.phase === "serve");
        shL.setAttribute("class", "pg-shield " + (piL === myPi ? "me" : "foe"));
        shR.setAttribute("class", "pg-shield " + (piR === myPi ? "me" : "foe"));
        shL.style.opacity = state.fx[piL].shield > 0 ? String(0.35 + 0.65 * Math.min(1, state.fx[piL].shield / 3)) : "0";
        shR.style.opacity = state.fx[piR].shield > 0 ? String(0.35 + 0.65 * Math.min(1, state.fx[piR].shield / 3)) : "0";
        const sig = JSON.stringify(state.level.obstacles);
        if (sig !== obsSig) {
            obsSig = sig;
            obsG.innerHTML = state.level.obstacles.map((o) =>
                `<rect class="pg-obs" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="5"></rect>`).join("");
        }
        syncPickups();
        bigL.textContent = String(state.score[piL]);
        bigR.textContent = String(state.score[piR]);
        hud.me.textContent = String(state.score[myPi]);
        hud.foe.textContent = String(state.score[1 - myPi]);
        hud.meName.textContent = nameOf(myPi) + (online ? ` \u00B7 ${sideOf(myPi)}` : "");
        hud.foeName.textContent = nameOf(1 - myPi) + (online ? ` \u00B7 ${sideOf(1 - myPi)}` : "");
        hud.meFx.textContent = fxStr(myPi);
        hud.foeFx.textContent = fxStr(1 - myPi);
        const lvNum = state.level.idx || 1;
        const lvLabel = online ? `Lv ${lvNum}` :
            (lvNum > CAMPAIGN_LEVELS ? `Endless ${lvNum}` : `Lv ${lvNum}/${CAMPAIGN_LEVELS}`);
        hud.level.textContent = `${lvLabel} \u00B7 ${state.level.name}` +
            (state.slowBall > 0 ? ` \u00B7 ${ABILITIES.ball.icon}${Math.ceil(state.slowBall)}s` : "");
        if (hud.best) hud.best.textContent = online ? String(state.level.target || WIN_SCORE) :
            (campaign.best > CAMPAIGN_LEVELS ? "101+" : String(campaign.best));
        if (state.phase === "serve") { hud.serve.textContent = `${nameOf(state.server)} serves`; show(hud.serve); }
        else hide(hud.serve);
        if (!online && state.cheated) show(hud.cheat); else hide(hud.cheat);
        startInfo.textContent = online
            ? `Level ${lvNum} \u00B7 ${state.level.name} \u2014 sides & first serve are randomized.`
            : `Level ${lvNum}${lvNum > CAMPAIGN_LEVELS ? " (endless)" : ` / ${CAMPAIGN_LEVELS}`} \u00B7 ${state.level.name} \u00B7 first to ${state.level.target || WIN_SCORE}` +
                (state.level.note ? ` \u2014 ${state.level.note}` : "");
        if (guest && !gotState) setStatus("Waiting for host", "warn");
        else if (state.phase === "idle") setStatus("Ready", "");
        else if (state.phase === "over") setStatus(state.winner === myPi ? "You win" : `${nameOf(state.winner)} wins`, state.winner === myPi ? "ok" : "warn");
        else if (state.paused) setStatus("Paused", "warn");
        else setStatus("Playing", "ok");
        if (state.phase === "over") {
            const win = state.winner === myPi;
            ovTitle.textContent = win ? "You win" : `${nameOf(state.winner)} wins`;
            ovTitle.style.color = win ? "var(--accent)" : "var(--ink)";
            let tail;
            if (online) tail = ". Play again for a fresh layout.";
            else if (win && state.cheated) tail = ". Cheats used \u2014 level not counted.";
            else if (win) tail = state.nextLevel > CAMPAIGN_LEVELS ? ". Endless 101+ unlocked!" : `. Level ${state.nextLevel} unlocked.`;
            else tail = ". Retry the same level.";
            ovSub.textContent = `Final ${state.score[myPi]} \u2013 ${state.score[1 - myPi]} \u00B7 Level ${lvNum} ${state.level.name}` +
                (state.cheated ? " \u00B7 cheats used" : "") + tail;
            if (againBtn) againBtn.textContent = online ? "Play again" :
                (state.cleared ? (state.nextLevel > CAMPAIGN_LEVELS ? "Start endless" : `Next level ${state.nextLevel}`) : "Retry level");
        }
        if (pauseSub) pauseSub.textContent = guest ? "The host paused the match." : "Press P or Space to resume.";
        if (state.phase === "idle" && !ui.help && !ui.cheats) show(ovStart); else hide(ovStart);
        if (ui.help) show(ovHelp); else hide(ovHelp);
        if (state.paused && (state.phase === "serve" || state.phase === "play") && !ui.help && !ui.cheats) show(ovPause); else hide(ovPause);
        if (state.phase === "over" && !ui.help && !ui.cheats) show(ovOver); else hide(ovOver);
        if (ui.cheats && !ui.help && !online) show(ovCheats); else hide(ovCheats);
        syncHudButtons();
    }

    /* -------- loop -------- */
    function tick(t) {
        if (!mounted) return;
        raf = requestAnimationFrame(tick);
        if (!lastT) lastT = t;
        let dt = (t - lastT) / 1000;
        lastT = t;
        if (!(dt > 0)) dt = 0;
        if (dt > 0.05) dt = 0.05;
        if (canSim()) { update(dt); publish(false); }
        if (online && !room.isHost && playable()) sendInput(false);
        render(dt);
    }

    /* -------- pause & panel -------- */
    function setPaused(v) {
        if (!isHost() || !state || state.phase === "idle" || state.phase === "over") return;
        state.paused = v;
        if (!v) {
            // Panel dibuka saat pertandingan berjalan: tick tetap dt-based,
            // tapi geser penanda waktu agar throttle publish/input tidak loncat.
            const now = performance.now();
            lastPub = now;
            lastSent = now;
            lastStateT = now;
        }
        publish(true);
    }
    function openPanel(name) {
        if (playable() && isHost()) { setPaused(true); ui.autoResume = true; }
        ui[name] = true;
        if (name === "help") ui.cheats = false;
        if (name === "cheats") ui.help = false;
    }
    function closePanel(name) {
        ui[name] = false;
        if (!ui.help && !ui.cheats && ui.autoResume) { ui.autoResume = false; setPaused(false); }
    }
    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !ui.help;
        if (next) { if (ui.cheats) closePanel("cheats"); openPanel("help"); }
        else closePanel("help");
        render();
    }
    function toggleCheats(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !ui.cheats;
        if (next) { if (ui.help) closePanel("help"); openPanel("cheats"); }
        else closePanel("cheats");
        render();
    }

    /* -------- input: keyboard (desktop) -------- */
    function syncDir() {
        input.dir = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        if (input.dir) input.y = null;
        sendInput(true);
    }
    function maybeResume() {
        if (state && state.paused && isHost() && !ui.help && !ui.cheats) setPaused(false);
    }
    function onKeyDown(e) {
        if (!mounted || !state || e.metaKey || e.ctrlKey || e.altKey) return;
        const c = e.code;
        if ((c === "ArrowUp" || c === "ArrowDown" || c === "Space") && state.phase !== "idle") e.preventDefault();
        // Prioritas: help → cheats → pause/Escape → aksi game.
        if (c === "KeyH" || e.key === "?") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!online && !ui.help) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (ui.help) toggleHelp(false);
            else if (ui.cheats) toggleCheats(false);
            else if (isHost() && (state.phase === "serve" || state.phase === "play")) setPaused(!state.paused);
            e.preventDefault();
            return;
        }
        if (c === "ArrowUp" || c === "KeyW") { keys.up = true; syncDir(); maybeResume(); }
        else if (c === "ArrowDown" || c === "KeyS") { keys.down = true; syncDir(); maybeResume(); }
        else if (c === "Space") { if (isHost() && (state.phase === "serve" || state.phase === "play") && !ui.help && !ui.cheats) setPaused(!state.paused); }
        else if (c === "Enter") {
            if (ui.help) toggleHelp(false);
            else if (ui.cheats) toggleCheats(false);
            else if (state.phase === "idle" || state.phase === "over") submitAction({ type: "requestStart" });
        }
        else if (c === "KeyR") { if (isHost() && !ui.help && !ui.cheats) startMatch(false); }
    }
    function onKeyUp(e) {
        if (!mounted) return;
        const c = e.code;
        if (c === "ArrowUp" || c === "KeyW") { keys.up = false; syncDir(); }
        else if (c === "ArrowDown" || c === "KeyS") { keys.down = false; syncDir(); }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    function onVis() { if (document.hidden && canSim()) setPaused(true); }
    document.addEventListener("visibilitychange", onVis);

    /* -------- input: mouse hover + drag/touch di papan -------- */
    function pointerY(e) {
        if (typeof svg.getScreenCTM !== "function" || typeof svg.createSVGPoint !== "function") return null;
        const m = svg.getScreenCTM();
        if (!m) return null;
        const pt = svg.createSVGPoint();
        pt.x = e.clientX; pt.y = e.clientY;
        return pt.matrixTransform(m.inverse()).y;
    }
    function onPointerMove(e) {
        if (!playable()) return;
        if (e.pointerType !== "mouse" && !dragging) return;
        const y = pointerY(e);
        if (y != null) { input.y = y; input.dir = 0; keys.up = keys.down = false; sendInput(false); }
    }
    function onPointerDown(e) {
        if (!playable()) return;
        const y = pointerY(e);
        if (y == null) return;
        dragging = true;
        input.y = y; input.dir = 0; keys.up = keys.down = false;
        try { svg.setPointerCapture(e.pointerId); } catch (err) { }
        sendInput(true);
        e.preventDefault();
    }
    function onPointerEnd() { dragging = false; }
    svg.addEventListener("pointermove", onPointerMove);
    svg.addEventListener("pointerdown", onPointerDown);
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((n) => svg.addEventListener(n, onPointerEnd));

    /* -------- input: tombol virtual (mobile) -------- */
    root.querySelectorAll("[data-hold]").forEach((b) => {
        const k = b.dataset.hold;
        const down = (e) => {
            if (!mounted) return;
            e.preventDefault();
            maybeResume();
            keys[k] = true;
            syncDir();
        };
        const up = () => { keys[k] = false; syncDir(); };
        b.addEventListener("pointerdown", down);
        b.addEventListener("pointerup", up);
        b.addEventListener("pointerleave", up);
        b.addEventListener("pointercancel", up);
    });

    /* -------- input: klik tombol & overlay (delegasi, sesuai template) -------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-close-cheats]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) {
            if (state && isHost() && (state.phase === "serve" || state.phase === "play")) setPaused(!state.paused);
            return;
        }
        if (t.closest("[data-restart]")) { if (state && isHost()) startMatch(false); return; }
        const cheatToggle = t.closest("[data-cheat]");
        if (cheatToggle && !online && state) {
            const k = cheatToggle.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                cheatToggle.classList.toggle("on", cheats[k]);
                const em = cheatToggle.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
                state.cheated = true;
            }
            return;
        }
        const btn = t.closest("[data-act]");
        if (!btn || !state) return;
        const act = btn.dataset.act;
        if (act === "start" || act === "again") submitAction({ type: "requestStart" });
        else if (act === "restart") { if (isHost()) startMatch(false); }
        else if (act === "shuffle") {
            if (!isHost() || state.phase !== "idle") return;
            if (online) {
                state.level = genLevel(state.level.idx);
            } else {
                state.arenaVariant = (state.arenaVariant + 1) % 4;
                state.level = { ...state.level, obstacles: variantObstacles(levelFor(levelNum).obstacles, state.arenaVariant) };
                showToast(`Arena variant ${state.arenaVariant + 1}/4`);
            }
            obsSig = "";
            publish(true);
        }
        else if (act === "pause") { if (isHost() && (state.phase === "serve" || state.phase === "play")) setPaused(!state.paused); }
        else if (act === "resume") setPaused(false);
        else if (act === "help") toggleHelp();
        else if (act === "closeHelp") toggleHelp(false);
        else if (act === "cheats") toggleCheats();
        else if (act === "closeCheats") toggleCheats(false);
        else if (act === "cheatPoint") {
            if (online) return;
            if (state.phase === "serve" || state.phase === "play") { state.cheated = true; point(myPi); }
            else showToast("Start a match first");
        }
        else if (act === "cheatWin") {
            if (online) return;
            if (state.phase === "serve" || state.phase === "play") {
                state.cheated = true;
                state.score[myPi] = state.level.target || WIN_SCORE;
                state.phase = "over";
                state.winner = myPi;
                state.cleared = false;
                state.nextLevel = online ? null : levelNum;
                publish(true);
            } else showToast("Start a match first");
        }
    }
    function handleChange(event) {
        const c = event.target.closest("[data-cheat]");
        if (!c || online || !state) return;
        cheats[c.dataset.cheat] = c.checked;
        state.cheated = true;
    }
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);

    /* -------- role UI & wiring room (mengikuti template) -------- */
    if (online) {
        root.querySelectorAll('[data-role="local"]').forEach((el) => hide(el));
        if (!room.isHost) {
            root.querySelectorAll('[data-role="ctrl"]').forEach((el) => hide(el));
            startBtn.textContent = "Ask host to start";
            show(guestNote);
        }
        const u1 = room.onRoom((nextRoom) => { roomData = nextRoom; render(0); });
        if (typeof u1 === "function") subs.push(u1);
        if (room.isHost) {
            state = initialState(genLevel(1));
            publish(true);
            const u2 = room.onAction((action) => applyAction(action, 1));
            if (typeof u2 === "function") subs.push(u2);
        } else {
            state = initialState(genLevel(1)); // placeholder sampai snapshot pertama tiba
            const u3 = room.onState((nextState) => {
                if (nextState && nextState.level) {
                    if (nextState.level.idx !== state.level.idx ||
                        (state.phase !== nextState.phase && nextState.phase === "serve")) view = null;
                    state = nextState;
                    gotState = true;
                    lastStateT = performance.now();
                }
            });
            if (typeof u3 === "function") subs.push(u3);
        }
    } else {
        state = initialState(levelFor(levelNum));
    }

    render(0);
    raf = requestAnimationFrame(tick);

    return {
        destroy() {
            mounted = false;
            if (raf) cancelAnimationFrame(raf);
            clearTimeout(toastTimer);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            document.removeEventListener("visibilitychange", onVis);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            for (const un of subs) { try { un(); } catch (err) { } }
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}