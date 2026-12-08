/* ==== games/badminton.js ==== */
/* Top-down badminton · template module (mount/destroy).
   Rally scoring to 11 (win by 2, cap 15). No tutorial, no levels,
   no virtual buttons. Gestures on mobile, keyboard+mouse on desktop.
   Host-authoritative multiplayer, local AI otherwise. */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- badminton (.bdm-) ---- */
.bdm{color:#e7ecf2;font-family:system-ui,-apple-system,sans-serif;width:100%;min-width:0}
.bdm .game-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;border-radius:12px;overflow:hidden;background:#0f1216;min-height:0}
.bdm .game-panel[data-board]:has(.gui-board-top){padding-top:52px}
.bdm .game-panel[data-board] .gui-board-top{z-index:3}
.bdm .game-panel[data-board] .gui-ov{z-index:4}
.bdm.game-fill > .bdm-board{flex:1 1 auto;min-height:0;aspect-ratio:auto}
.bdm.game-fill > .bdm-board:not(:has(.gui-ov:not([hidden]))){aspect-ratio:480/840;flex:0 0 auto}
.bdm.game-fill > .bdm-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.bdm .bdm-canvas{display:block;height:100%;width:auto;max-width:100%;aspect-ratio:480/840;margin:0 auto;touch-action:none;cursor:crosshair}
.bdm .bdm-board:has(.gui-ov:not([hidden])) .bdm-canvas{position:absolute;top:50%;height:auto;aspect-ratio:480/840;transform:translateY(-50%)}
.bdm .bdm-dot{width:7px;height:7px;border-radius:50%;background:#34d399;display:inline-block;flex:none}
.bdm .bdm-me{color:#60a5fa}
.bdm .bdm-op{color:#fb7185}
.bdm .bdm-score .bdm-me,.bdm .bdm-score .bdm-op{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.bdm .bdm-score b{font-size:15px;font-variant-numeric:tabular-nums;color:#e7ecf2}
.bdm .bdm-sep{color:#8b95a3}
.bdm .bdm-sv{width:5px;height:5px;border-radius:50%;background:currentColor;opacity:0;flex:none}
.bdm .bdm-sv.on{opacity:1}
.bdm .bdm-mp{font-size:10px;color:#f59e0b;border:1px solid #f59e0b55;border-radius:999px;padding:2px 7px;font-weight:700;flex:none}
.bdm .bdm-shot i{width:7px;height:7px;border-radius:50%;background:#8b95a3;flex:none}
.bdm .bdm-cheatflag{color:#f59e0b;border-color:#f59e0b66}
.bdm .bdm-level{gap:6px;white-space:nowrap}
.bdm .bdm-level b{font-variant-numeric:tabular-nums;color:#e7ecf2}
.bdm .bdm-lvname{color:#9aa4af;font-size:11px;max-width:140px;overflow:hidden;text-overflow:ellipsis}
.bdm .bdm-touch{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:4px 16px 8px;touch-action:none}
.bdm .bdm-joy{position:relative;width:96px;height:96px;flex:none;border-radius:50%;border:1px solid var(--gui-line);background:var(--gui-surface-soft);touch-action:none}
.bdm .bdm-joy::before{content:"";position:absolute;inset:19px;border:1px dashed var(--gui-line);border-radius:50%}
.bdm .bdm-joyknob{position:absolute;left:50%;top:50%;width:42px;height:42px;margin:-21px 0 0 -21px;border-radius:50%;border:2px solid var(--gui-ink);background:var(--gui-accent);box-shadow:0 2px 6px #0005;pointer-events:none}
.bdm .bdm-atk{width:72px;height:72px;flex:none;border-radius:50%;border:2px solid #f87171;background:#7f1d1d;color:#fff;font:800 13px/1 system-ui;letter-spacing:.08em;cursor:pointer;touch-action:none;box-shadow:0 4px 14px #0006}
.bdm .bdm-atk:active{transform:scale(.94);background:#b91c1c}
@media(pointer:coarse){.bdm .gui-pad{display:flex}}
@media(max-width:640px){.bdm .game-panel[data-board]:has(.gui-board-top){padding-top:64px}.bdm .bdm-lvname{display:none}}
`;


export const META = {
    id: "badminton",
    name: "Badminton",
    category: "sports",
    catLabel: "Sports",
    desc: "Rally scoring to 11: clear, drop and smash past the AI shuttler.",
    art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 40 L30 18"/><circle cx="33" cy="15" r="5"/><path d="M36 12l6-6M38 15l5-3M33 10l3-6"/></svg>`,
    bg: ["#5eead4", "#14b8a6"],
};

/* ---------------- pure rules / physics (testable) ---------------- */
const W = 480, H = 840;
const CX0 = 70, CX1 = 410, CY0 = 70, CY1 = 770;   // doubles court rect
const SX0 = 92, SX1 = 388;                        // singles sidelines
const NET_Y = 420, NET_Z = 78, SSL = 100;         // net line, net height, short service line
const GRAV = 900, DRAG = 0.0035;
const TARGET = 11, CAP = 15;
let activeGrav = GRAV;
let activeDrag = DRAG;
const REACH = 58, AI_REACH = 50, SWING_CD = 320;
const HIT_MAX_Z = 170, SMASH_MIN_Z = 112;
const P_SPEED = 330, AI_SPEED = 240;
const X_MIN = 30, X_MAX = W - 30;
const HALF = { B: { lo: NET_Y + 26, hi: H - 28 }, T: { lo: 42, hi: NET_Y - 26 } };

const SHOTS = {
    clear: { h: 1000, u: 1100, t: 1.50, col: "#7dd3fc", dur: 260, a0: 2.4, a1: -1.6 },
    drop: { h: 275, u: 375, t: 0.95, col: "#fcd34d", dur: 200, a0: 1.2, a1: -0.5 },
    smash: { h: 1150, u: 0, t: 0.35, col: "#f87171", dur: 120, a0: 2.0, a1: -2.2 },
    serve: { h: 1150, u: 1150, t: 1.42, col: "#a7f3d0", dur: 220, a0: 0.9, a1: -0.9 },
};
const SHOT_ORDER = ["auto", "clear", "drop", "smash"];

/* ---------------- campaign levels (100 handcrafted) ---------------- */
const CAMPAIGN_KEY = "badmintonCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const LEVELS = [
  // 1-10 Beginner: learn rally basics
  { id: 1,  name: "First Rally",      target: 5,  cap: 8,  winBy: 2, ai: { speed: 130, reach: 36, think: 420, miss: 0.45, aimErr: 55 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Easy warm-up rally." },
  { id: 2,  name: "Soft Serve",       target: 5,  cap: 8,  winBy: 2, ai: { speed: 140, reach: 38, think: 400, miss: 0.42, aimErr: 50 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Slow bot, short target." },
  { id: 3,  name: "Clear Practice",   target: 5,  cap: 8,  winBy: 2, ai: { speed: 150, reach: 40, think: 380, miss: 0.38, aimErr: 48 }, shuttle: { dragMul: 0.98, gravMul: 1.00 }, start: [0,0], note: "Use clears to push back." },
  { id: 4,  name: "Drop In",          target: 6,  cap: 9,  winBy: 2, ai: { speed: 155, reach: 40, think: 360, miss: 0.35, aimErr: 46 }, shuttle: { dragMul: 1.02, gravMul: 1.00 }, start: [0,0], note: "Try a drop shot near net." },
  { id: 5,  name: "Side to Side",     target: 6,  cap: 9,  winBy: 2, ai: { speed: 160, reach: 42, think: 350, miss: 0.32, aimErr: 44 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Bot starts moving wider." },
  { id: 6,  name: "Gentle Breeze",    target: 6,  cap: 9,  winBy: 2, ai: { speed: 165, reach: 42, think: 340, miss: 0.30, aimErr: 42 }, shuttle: { dragMul: 1.10, gravMul: 0.98 }, start: [0,0], note: "Floaty shuttle, more hang time." },
  { id: 7,  name: "Quick Feet",       target: 7,  cap: 10, winBy: 2, ai: { speed: 170, reach: 43, think: 330, miss: 0.28, aimErr: 40 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Faster rallies." },
  { id: 8,  name: "Net Watch",        target: 7,  cap: 10, winBy: 2, ai: { speed: 175, reach: 44, think: 320, miss: 0.26, aimErr: 38 }, shuttle: { dragMul: 0.96, gravMul: 1.02 }, start: [0,0], note: "Slightly faster shuttle." },
  { id: 9,  name: "Match Point",      target: 7,  cap: 10, winBy: 2, ai: { speed: 180, reach: 44, think: 310, miss: 0.24, aimErr: 36 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "First full-feel match." },
  { id: 10, name: "Court Graduate",   target: 7,  cap: 10, winBy: 2, ai: { speed: 185, reach: 45, think: 300, miss: 0.22, aimErr: 34 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Graduate from beginner court." },

  // 11-20 Learner: standard rules approach
  { id: 11, name: "Club Entry",       target: 8,  cap: 11, winBy: 2, ai: { speed: 190, reach: 45, think: 290, miss: 0.20, aimErr: 32 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Club-level opener." },
  { id: 12, name: "Steady Hands",     target: 8,  cap: 11, winBy: 2, ai: { speed: 195, reach: 46, think: 285, miss: 0.19, aimErr: 31 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Consistent returns needed." },
  { id: 13, name: "Long Clear",       target: 8,  cap: 11, winBy: 2, ai: { speed: 198, reach: 46, think: 280, miss: 0.18, aimErr: 30 }, shuttle: { dragMul: 0.94, gravMul: 1.00 }, start: [0,0], note: "Fast shuttle travels far." },
  { id: 14, name: "Soft Touch",       target: 8,  cap: 11, winBy: 2, ai: { speed: 200, reach: 46, think: 275, miss: 0.17, aimErr: 30 }, shuttle: { dragMul: 1.08, gravMul: 0.96 }, start: [0,0], note: "Floaty drops are tempting." },
  { id: 15, name: "Corner Aim",       target: 9,  cap: 12, winBy: 2, ai: { speed: 205, reach: 47, think: 270, miss: 0.16, aimErr: 28 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Aim for corners." },
  { id: 16, name: "Fast Return",      target: 9,  cap: 12, winBy: 2, ai: { speed: 210, reach: 47, think: 265, miss: 0.15, aimErr: 28 }, shuttle: { dragMul: 0.97, gravMul: 1.03 }, start: [0,0], note: "Heavier shuttle, quick falls." },
  { id: 17, name: "Rally Builder",    target: 9,  cap: 12, winBy: 2, ai: { speed: 212, reach: 47, think: 260, miss: 0.14, aimErr: 27 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Build long rallies." },
  { id: 18, name: "Net Pressure",     target: 9,  cap: 12, winBy: 2, ai: { speed: 215, reach: 48, think: 255, miss: 0.14, aimErr: 26 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Bot presses the net." },
  { id: 19, name: "Tempo Up",         target: 9,  cap: 12, winBy: 2, ai: { speed: 218, reach: 48, think: 250, miss: 0.13, aimErr: 25 }, shuttle: { dragMul: 0.96, gravMul: 1.00 }, start: [0,0], note: "Tempo increases." },
  { id: 20, name: "Learner Finals",   target: 9,  cap: 12, winBy: 2, ai: { speed: 220, reach: 48, think: 245, miss: 0.12, aimErr: 24 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Finish the learner bracket." },

  // 21-30 Club: full 11-point matches
  { id: 21, name: "Club Night",       target: 11, cap: 15, winBy: 2, ai: { speed: 225, reach: 48, think: 240, miss: 0.12, aimErr: 24 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Full match to 11." },
  { id: 22, name: "Baseline Duel",    target: 11, cap: 15, winBy: 2, ai: { speed: 228, reach: 49, think: 235, miss: 0.11, aimErr: 23 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Trade clears." },
  { id: 23, name: "Windy Hall",       target: 11, cap: 15, winBy: 2, ai: { speed: 230, reach: 49, think: 235, miss: 0.11, aimErr: 23 }, shuttle: { dragMul: 1.12, gravMul: 0.95 }, start: [0,0], note: "Floaty hall conditions." },
  { id: 24, name: "Heavy Air",        target: 11, cap: 15, winBy: 2, ai: { speed: 232, reach: 49, think: 230, miss: 0.10, aimErr: 22 }, shuttle: { dragMul: 0.92, gravMul: 1.05 }, start: [0,0], note: "Heavy shuttle drops fast." },
  { id: 25, name: "Smash Lesson",     target: 11, cap: 15, winBy: 2, ai: { speed: 235, reach: 49, think: 230, miss: 0.10, aimErr: 22 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Punish high returns." },
  { id: 26, name: "Quick Doubles",    target: 11, cap: 15, winBy: 2, ai: { speed: 238, reach: 50, think: 225, miss: 0.10, aimErr: 21 }, shuttle: { dragMul: 0.98, gravMul: 1.00 }, start: [0,0], note: "Faster pace." },
  { id: 27, name: "Comeback Kid",     target: 11, cap: 15, winBy: 2, ai: { speed: 235, reach: 49, think: 230, miss: 0.10, aimErr: 22 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,2], note: "You start 0-2 down." },
  { id: 28, name: "Narrow Lead",      target: 11, cap: 15, winBy: 2, ai: { speed: 240, reach: 50, think: 225, miss: 0.09, aimErr: 21 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Hold your nerve." },
  { id: 29, name: "Cross Court",      target: 11, cap: 15, winBy: 2, ai: { speed: 242, reach: 50, think: 220, miss: 0.09, aimErr: 20 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Bot aims cross-court." },
  { id: 30, name: "Club Final",       target: 11, cap: 15, winBy: 2, ai: { speed: 245, reach: 50, think: 220, miss: 0.09, aimErr: 20 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Club bracket final." },

  // 31-40 Intermediate: stronger AI
  { id: 31, name: "District Open",    target: 11, cap: 15, winBy: 2, ai: { speed: 248, reach: 50, think: 215, miss: 0.08, aimErr: 19 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "District tournament begins." },
  { id: 32, name: "Fast Hands",       target: 11, cap: 15, winBy: 2, ai: { speed: 252, reach: 51, think: 210, miss: 0.08, aimErr: 19 }, shuttle: { dragMul: 0.96, gravMul: 1.00 }, start: [0,0], note: "Quick exchanges." },
  { id: 33, name: "Deficit",          target: 11, cap: 15, winBy: 2, ai: { speed: 250, reach: 50, think: 215, miss: 0.08, aimErr: 19 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,3], note: "Come back from 0-3." },
  { id: 34, name: "Float Serve",      target: 11, cap: 15, winBy: 2, ai: { speed: 255, reach: 51, think: 210, miss: 0.08, aimErr: 18 }, shuttle: { dragMul: 1.10, gravMul: 0.97 }, start: [0,0], note: "Floaty shuttle control." },
  { id: 35, name: "Sharp Drop",       target: 11, cap: 15, winBy: 2, ai: { speed: 258, reach: 51, think: 205, miss: 0.07, aimErr: 18 }, shuttle: { dragMul: 1.00, gravMul: 1.04 }, start: [0,0], note: "Drops fall sharply." },
  { id: 36, name: "Midcourt Battle",  target: 11, cap: 15, winBy: 2, ai: { speed: 260, reach: 51, think: 205, miss: 0.07, aimErr: 18 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Control the midcourt." },
  { id: 37, name: "Pressure Point",   target: 11, cap: 15, winBy: 2, ai: { speed: 262, reach: 52, think: 200, miss: 0.07, aimErr: 17 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Every point matters." },
  { id: 38, name: "Sprint Rally",     target: 11, cap: 15, winBy: 2, ai: { speed: 268, reach: 52, think: 200, miss: 0.06, aimErr: 17 }, shuttle: { dragMul: 0.95, gravMul: 1.00 }, start: [0,0], note: "Fast shuttle, fast feet." },
  { id: 39, name: "Hillside Hall",    target: 11, cap: 15, winBy: 2, ai: { speed: 265, reach: 52, think: 200, miss: 0.07, aimErr: 17 }, shuttle: { dragMul: 1.06, gravMul: 0.94 }, start: [0,0], note: "Thin air, floaty shuttle." },
  { id: 40, name: "District Final",   target: 11, cap: 15, winBy: 2, ai: { speed: 270, reach: 52, think: 195, miss: 0.06, aimErr: 16 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "District champion match." },

  // 41-50 Advanced: tight matches
  { id: 41, name: "Regional Seed",    target: 11, cap: 15, winBy: 2, ai: { speed: 272, reach: 52, think: 195, miss: 0.06, aimErr: 16 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Regional tournament." },
  { id: 42, name: "Counter Smash",    target: 11, cap: 15, winBy: 2, ai: { speed: 275, reach: 53, think: 190, miss: 0.06, aimErr: 16 }, shuttle: { dragMul: 0.98, gravMul: 1.02 }, start: [0,0], note: "Defend then counter." },
  { id: 43, name: "Bad Start",        target: 11, cap: 15, winBy: 2, ai: { speed: 272, reach: 52, think: 195, miss: 0.06, aimErr: 16 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,4], note: "Down 0-4, fight back." },
  { id: 44, name: "Deception",        target: 11, cap: 15, winBy: 2, ai: { speed: 278, reach: 53, think: 190, miss: 0.05, aimErr: 15 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Bot mixes shots well." },
  { id: 45, name: "Quick Silver",     target: 11, cap: 15, winBy: 2, ai: { speed: 282, reach: 53, think: 185, miss: 0.05, aimErr: 15 }, shuttle: { dragMul: 0.94, gravMul: 1.00 }, start: [0,0], note: "Very fast shuttle." },
  { id: 46, name: "Long Rally",       target: 13, cap: 17, winBy: 2, ai: { speed: 280, reach: 53, think: 185, miss: 0.05, aimErr: 15 }, shuttle: { dragMul: 1.04, gravMul: 0.98 }, start: [0,0], note: "Long match to 13." },
  { id: 47, name: "Net Master",       target: 11, cap: 15, winBy: 2, ai: { speed: 285, reach: 54, think: 180, miss: 0.05, aimErr: 14 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Sharp net play." },
  { id: 48, name: "Iron Lungs",       target: 13, cap: 17, winBy: 2, ai: { speed: 285, reach: 54, think: 180, miss: 0.05, aimErr: 14 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Endurance match." },
  { id: 49, name: "Momentum",         target: 11, cap: 15, winBy: 2, ai: { speed: 288, reach: 54, think: 180, miss: 0.04, aimErr: 14 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [2,0], note: "You start 2-0 up, keep it." },
  { id: 50, name: "Regional Final",   target: 11, cap: 15, winBy: 2, ai: { speed: 290, reach: 54, think: 175, miss: 0.04, aimErr: 13 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Regional champion match." },

  // 51-60 Pro: national level
  { id: 51, name: "National Draw",    target: 11, cap: 15, winBy: 2, ai: { speed: 292, reach: 54, think: 175, miss: 0.04, aimErr: 13 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "National stage opens." },
  { id: 52, name: "Power Play",       target: 11, cap: 15, winBy: 2, ai: { speed: 295, reach: 55, think: 170, miss: 0.04, aimErr: 12 }, shuttle: { dragMul: 0.96, gravMul: 1.02 }, start: [0,0], note: "Fast and heavy." },
  { id: 53, name: "Chasing",          target: 11, cap: 15, winBy: 2, ai: { speed: 292, reach: 54, think: 175, miss: 0.04, aimErr: 13 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,4], note: "Down 0-4 at national level." },
  { id: 54, name: "Air Control",      target: 11, cap: 15, winBy: 2, ai: { speed: 298, reach: 55, think: 170, miss: 0.03, aimErr: 12 }, shuttle: { dragMul: 1.08, gravMul: 0.96 }, start: [0,0], note: "Floaty air, precise control." },
  { id: 55, name: "Smash Fest",       target: 11, cap: 15, winBy: 2, ai: { speed: 300, reach: 55, think: 168, miss: 0.03, aimErr: 12 }, shuttle: { dragMul: 0.98, gravMul: 1.00 }, start: [0,0], note: "Expect aggressive returns." },
  { id: 56, name: "Glass Court",      target: 13, cap: 17, winBy: 2, ai: { speed: 300, reach: 55, think: 165, miss: 0.03, aimErr: 12 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Long match to 13." },
  { id: 57, name: "Tight Margin",     target: 11, cap: 15, winBy: 1, ai: { speed: 302, reach: 55, think: 165, miss: 0.03, aimErr: 11 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Win by 1, no mercy." },
  { id: 58, name: "Speed Trap",       target: 11, cap: 15, winBy: 2, ai: { speed: 308, reach: 56, think: 160, miss: 0.03, aimErr: 11 }, shuttle: { dragMul: 0.93, gravMul: 1.00 }, start: [0,0], note: "Very quick shuttle." },
  { id: 59, name: "Stamina Test",     target: 15, cap: 19, winBy: 2, ai: { speed: 305, reach: 55, think: 165, miss: 0.03, aimErr: 11 }, shuttle: { dragMul: 1.02, gravMul: 1.00 }, start: [0,0], note: "Extended match to 15." },
  { id: 60, name: "National Semi",    target: 11, cap: 15, winBy: 2, ai: { speed: 310, reach: 56, think: 160, miss: 0.03, aimErr: 11 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "National semifinal." },

  // 61-70 Elite
  { id: 61, name: "Elite Gate",       target: 11, cap: 15, winBy: 2, ai: { speed: 312, reach: 56, think: 158, miss: 0.02, aimErr: 10 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Elite tier begins." },
  { id: 62, name: "Crossfire",        target: 11, cap: 15, winBy: 2, ai: { speed: 315, reach: 56, think: 155, miss: 0.02, aimErr: 10 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Sharp angles." },
  { id: 63, name: "Mountain Air",     target: 11, cap: 15, winBy: 2, ai: { speed: 315, reach: 56, think: 155, miss: 0.02, aimErr: 10 }, shuttle: { dragMul: 1.12, gravMul: 0.92 }, start: [0,0], note: "Thin air, long floats." },
  { id: 64, name: "Heavy Pressure",   target: 11, cap: 15, winBy: 2, ai: { speed: 318, reach: 57, think: 152, miss: 0.02, aimErr: 10 }, shuttle: { dragMul: 0.92, gravMul: 1.06 }, start: [0,0], note: "Heavy shuttle, fast drops." },
  { id: 65, name: "The Climb",        target: 11, cap: 15, winBy: 2, ai: { speed: 315, reach: 56, think: 155, miss: 0.02, aimErr: 10 }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,5], note: "Come back from 0-5." },
  { id: 66, name: "Quick Reflex",     target: 11, cap: 15, winBy: 2, ai: { speed: 322, reach: 57, think: 150, miss: 0.02, aimErr: 9  }, shuttle: { dragMul: 0.95, gravMul: 1.00 }, start: [0,0], note: "Reflex test." },
  { id: 67, name: "Precision",        target: 13, cap: 17, winBy: 2, ai: { speed: 320, reach: 57, think: 150, miss: 0.02, aimErr: 9  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Precise shot placement." },
  { id: 68, name: "No Slip",          target: 11, cap: 15, winBy: 2, ai: { speed: 325, reach: 57, think: 148, miss: 0.02, aimErr: 9  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "No room for errors." },
  { id: 69, name: "Turbo Rally",      target: 11, cap: 15, winBy: 2, ai: { speed: 330, reach: 58, think: 145, miss: 0.01, aimErr: 9  }, shuttle: { dragMul: 0.94, gravMul: 1.02 }, start: [0,0], note: "Turbo pace." },
  { id: 70, name: "Elite Final",      target: 11, cap: 15, winBy: 2, ai: { speed: 330, reach: 58, think: 145, miss: 0.01, aimErr: 8  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Elite bracket final." },

  // 71-80 Master
  { id: 71, name: "Master Class",     target: 11, cap: 15, winBy: 2, ai: { speed: 332, reach: 58, think: 142, miss: 0.01, aimErr: 8  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Master tier." },
  { id: 72, name: "Blade Runner",     target: 11, cap: 15, winBy: 2, ai: { speed: 335, reach: 58, think: 140, miss: 0.01, aimErr: 8  }, shuttle: { dragMul: 0.93, gravMul: 1.00 }, start: [0,0], note: "Fast blade-like shots." },
  { id: 73, name: "Deep Deficit",     target: 11, cap: 15, winBy: 2, ai: { speed: 332, reach: 58, think: 142, miss: 0.01, aimErr: 8  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,6], note: "Down 0-6. Believe." },
  { id: 74, name: "Feather Float",    target: 11, cap: 15, winBy: 2, ai: { speed: 338, reach: 59, think: 140, miss: 0.01, aimErr: 8  }, shuttle: { dragMul: 1.10, gravMul: 0.94 }, start: [0,0], note: "Feathery float." },
  { id: 75, name: "Iron Wall",        target: 13, cap: 17, winBy: 2, ai: { speed: 340, reach: 59, think: 138, miss: 0.01, aimErr: 7  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Solid defense." },
  { id: 76, name: "Sudden Death",     target: 9,  cap: 9,  winBy: 1, ai: { speed: 340, reach: 59, think: 138, miss: 0.01, aimErr: 7  }, shuttle: { dragMul: 0.97, gravMul: 1.00 }, start: [0,0], note: "Race to 9, cap 9." },
  { id: 77, name: "Fast Court",       target: 11, cap: 15, winBy: 2, ai: { speed: 345, reach: 59, think: 135, miss: 0.01, aimErr: 7  }, shuttle: { dragMul: 0.92, gravMul: 1.03 }, start: [0,0], note: "Fast court conditions." },
  { id: 78, name: "Marathon",         target: 15, cap: 19, winBy: 2, ai: { speed: 342, reach: 59, think: 138, miss: 0.01, aimErr: 7  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Marathon to 15." },
  { id: 79, name: "Mind Game",        target: 11, cap: 15, winBy: 2, ai: { speed: 348, reach: 60, think: 132, miss: 0.01, aimErr: 7  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Smart opponent." },
  { id: 80, name: "Master Final",     target: 11, cap: 15, winBy: 2, ai: { speed: 350, reach: 60, think: 130, miss: 0.01, aimErr: 6  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Master bracket final." },

  // 81-90 Legend
  { id: 81, name: "Legend Entry",     target: 11, cap: 15, winBy: 2, ai: { speed: 352, reach: 60, think: 130, miss: 0.01, aimErr: 6  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Legend tier." },
  { id: 82, name: "Storm Hall",       target: 11, cap: 15, winBy: 2, ai: { speed: 355, reach: 60, think: 128, miss: 0.01, aimErr: 6  }, shuttle: { dragMul: 1.14, gravMul: 0.93 }, start: [0,0], note: "Swirly floaty air." },
  { id: 83, name: "Stone Drop",       target: 11, cap: 15, winBy: 2, ai: { speed: 355, reach: 60, think: 128, miss: 0.01, aimErr: 6  }, shuttle: { dragMul: 0.90, gravMul: 1.08 }, start: [0,0], note: "Heavy fast drops." },
  { id: 84, name: "The Chase",        target: 11, cap: 15, winBy: 2, ai: { speed: 355, reach: 60, think: 128, miss: 0.01, aimErr: 6  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,6], note: "Down 0-6 against a legend." },
  { id: 85, name: "Lightning",        target: 11, cap: 15, winBy: 2, ai: { speed: 360, reach: 61, think: 125, miss: 0.005,aimErr: 6  }, shuttle: { dragMul: 0.92, gravMul: 1.00 }, start: [0,0], note: "Lightning pace." },
  { id: 86, name: "Endurance Pro",    target: 15, cap: 20, winBy: 2, ai: { speed: 358, reach: 61, think: 125, miss: 0.005,aimErr: 6  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Long pro match." },
  { id: 87, name: "Fine Line",        target: 11, cap: 15, winBy: 2, ai: { speed: 362, reach: 61, think: 122, miss: 0.005,aimErr: 5  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Fine margins." },
  { id: 88, name: "No Gifts",         target: 11, cap: 15, winBy: 2, ai: { speed: 365, reach: 61, think: 120, miss: 0.005,aimErr: 5  }, shuttle: { dragMul: 0.98, gravMul: 1.00 }, start: [0,0], note: "Bot barely misses." },
  { id: 89, name: "Full Stretch",     target: 13, cap: 17, winBy: 2, ai: { speed: 368, reach: 62, think: 120, miss: 0.005,aimErr: 5  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Full stretch match." },
  { id: 90, name: "Legend Final",     target: 11, cap: 15, winBy: 2, ai: { speed: 370, reach: 62, think: 118, miss: 0.005,aimErr: 5  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Legend bracket final." },

  // 91-100 Champion
  { id: 91, name: "Champion Gate",    target: 11, cap: 15, winBy: 2, ai: { speed: 372, reach: 62, think: 118, miss: 0.003,aimErr: 5  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Champion tier." },
  { id: 92, name: "Pro Pace",         target: 11, cap: 15, winBy: 2, ai: { speed: 375, reach: 62, think: 115, miss: 0.003,aimErr: 5  }, shuttle: { dragMul: 0.95, gravMul: 1.00 }, start: [0,0], note: "Pro pace." },
  { id: 93, name: "Comeback Crown",   target: 11, cap: 15, winBy: 2, ai: { speed: 372, reach: 62, think: 118, miss: 0.003,aimErr: 5  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,7], note: "Down 0-7 for the crown." },
  { id: 94, name: "Thin Air",         target: 11, cap: 15, winBy: 2, ai: { speed: 378, reach: 63, think: 115, miss: 0.003,aimErr: 4  }, shuttle: { dragMul: 1.12, gravMul: 0.92 }, start: [0,0], note: "Floaty championship hall." },
  { id: 95, name: "Heavy Smash",      target: 11, cap: 15, winBy: 2, ai: { speed: 378, reach: 63, think: 115, miss: 0.003,aimErr: 4  }, shuttle: { dragMul: 0.90, gravMul: 1.08 }, start: [0,0], note: "Heavy shuttle." },
  { id: 96, name: "Grand Rally",      target: 15, cap: 20, winBy: 2, ai: { speed: 380, reach: 63, think: 112, miss: 0.002,aimErr: 4  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Grand rally to 15." },
  { id: 97, name: "Match Point Pro",  target: 11, cap: 15, winBy: 2, ai: { speed: 382, reach: 63, think: 110, miss: 0.002,aimErr: 4  }, shuttle: { dragMul: 0.96, gravMul: 1.00 }, start: [0,0], note: "Every point is match point." },
  { id: 98, name: "The Wall",         target: 13, cap: 17, winBy: 2, ai: { speed: 385, reach: 64, think: 110, miss: 0.002,aimErr: 4  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "The wall returns everything." },
  { id: 99, name: "Final Boss",       target: 11, cap: 15, winBy: 2, ai: { speed: 390, reach: 64, think: 108, miss: 0.001,aimErr: 3  }, shuttle: { dragMul: 0.97, gravMul: 1.01 }, start: [0,0], note: "Final handcrafted boss." },
  { id: 100,name: "Champion",         target: 11, cap: 15, winBy: 2, ai: { speed: 395, reach: 65, think: 105, miss: 0.001,aimErr: 3  }, shuttle: { dragMul: 1.00, gravMul: 1.00 }, start: [0,0], note: "Become the champion." },
];

function clampLevelNum(n) {
  const v = Math.floor(Number(n) || 1);
  return v < 1 ? 1 : v;
}

function levelFor(num) {
  const n = clampLevelNum(num);
  if (n <= LEVELS.length) return { ...LEVELS[n - 1], endless: false };
  return generateEndlessLevel(n);
}

function generateEndlessLevel(num) {
  // Deterministic endless generator for level 101+.
  // Difficulty scales gently and loops arena modifiers for variety.
  const n = clampLevelNum(num);
  const k = n - 100; // 1..∞
  const cycle = (k - 1) % 10;
  const tier = Math.floor((k - 1) / 10);
  const speed = Math.min(470, 395 + k * 1.2 + tier * 2);
  const reach = Math.min(72, 65 + Math.floor(k / 6));
  const think = Math.max(70, 105 - k * 0.5 - tier);
  const miss = Math.max(0, 0.001 - k * 0.00002);
  const aimErr = Math.max(1, 3 - k * 0.03);
  const target = 11 + (cycle >= 7 ? 2 : 0) + (tier >= 5 ? 2 : 0);
  const cap = target + 4;
  const winBy = cycle === 6 ? 1 : 2;
  const mods = [
    { dragMul: 1.00, gravMul: 1.00 },
    { dragMul: 0.95, gravMul: 1.00 },
    { dragMul: 1.08, gravMul: 0.96 },
    { dragMul: 0.92, gravMul: 1.05 },
    { dragMul: 1.00, gravMul: 1.00 },
    { dragMul: 0.94, gravMul: 1.02 },
    { dragMul: 1.10, gravMul: 0.94 },
    { dragMul: 0.90, gravMul: 1.06 },
    { dragMul: 1.00, gravMul: 1.00 },
    { dragMul: 0.97, gravMul: 1.01 },
  ];
  const startDown = cycle === 4 ? Math.min(6, 2 + Math.floor(tier / 2)) : 0;
  return {
    id: n,
    name: `Endless ${n}`,
    target,
    cap,
    winBy,
    ai: { speed, reach, think, miss, aimErr },
    shuttle: mods[cycle],
    start: [0, startDown],
    note: `Endless challenge (tier ${tier + 1}).`,
    endless: true,
  };
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return { schema: CAMPAIGN_SCHEMA, level: 1, best: 1 };
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) return { schema: CAMPAIGN_SCHEMA, level: 1, best: 1 };
    const level = clampLevelNum(data.level);
    const best = clampLevelNum(data.best);
    return { schema: CAMPAIGN_SCHEMA, level, best: Math.max(1, best) };
  } catch {
    return { schema: CAMPAIGN_SCHEMA, level: 1, best: 1 };
  }
}

function saveCampaign(prog) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schema: CAMPAIGN_SCHEMA,
      level: clampLevelNum(prog.level),
      best: clampLevelNum(prog.best),
    }));
  } catch { /* storage blocked */ }
}

function makeShuttle(x, y, z, vx, vy, vz, last) {
    return { x, y, z, vx, vy, vz, last, prevY: y, live: true, serving: false };
}

/* one physics step; returns null | {type:"net"|"land", ...} */
function stepShuttle(s, dtMs, grav = activeGrav, drag = activeDrag) {
    const dt = Math.min(dtMs, 40) / 1000;
    s.vz -= grav * dt;
    const sp = Math.hypot(s.vx, s.vy, s.vz);
    const f = Math.max(0, 1 - drag * sp * dt);
    s.vx *= f; s.vy *= f; s.vz *= f;
    s.prevY = s.y;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;

    if ((s.prevY - NET_Y) * (s.y - NET_Y) < 0 && s.z < NET_Z) {
        s.y = NET_Y; s.live = false;
        return { type: "net", winner: 1 - s.last, x: s.x, y: NET_Y };
    }
    if (s.z <= 0) {
        s.z = 0; s.live = false;
        const topOwner = s.sideTop;                       // index owning top half
        const landOwner = s.y < NET_Y ? topOwner : 1 - topOwner;
        const inCourt = s.x >= SX0 && s.x <= SX1 && s.y >= CY0 && s.y <= CY1;
        const oppSide = landOwner !== s.last;
        const shortServe = s.serving && oppSide && Math.abs(s.y - NET_Y) < SSL;
        const winner = oppSide && inCourt && !shortServe ? s.last : 1 - s.last;
        return { type: "land", winner, x: s.x, y: s.y, in: inCourt && !shortServe };
    }
    return null;
}

/* adaptive smash: skim ~18px above the tape; downgrades when impossible */
function resolveShot(s, type, by, aimX, sideTop, aimY) {
    const dir = by === sideTop ? 1 : -1;                // top hits toward +y
    const dist = Math.abs(s.y - NET_Y);
    if (type === "smash" && (s.z < SMASH_MIN_Z || dist > 170)) type = "clear";
    const p = SHOTS[type];
    let vz = p.u;
    if (type === "smash") {
        const t = dist / (p.h * 0.72);
        vz = Math.max(-650, Math.min(-80, (NET_Z + 18 - s.z) / t - 0.5 * activeGrav * t));
    }
    const vx = Math.max(-300, Math.min(300, (aimX - s.x) * 2.4));
    let vy = p.h * dir;
    if (aimY != null && type !== "smash") {
        // cari kecepatan y yang membuat kok mendarat sedekat mungkin ke target
        const lo = p.h * 0.35, hi = p.h * 1.9;
        let bestMag = p.h, bestErr = Infinity;
        for (let i = 0; i <= 12; i++) {
            const mag = lo + (hi - lo) * i / 12;
            const sim = makeShuttle(s.x, s.y, s.z, vx, mag * dir, vz, by);
            sim.serving = type === "serve"; sim.sideTop = sideTop;
            let guard = 0;
            while (sim.live && guard++ < 600) {
                const ev = stepShuttle(sim, 16);
                if (ev) {
                    const err = ev.type === "land" ? Math.abs(ev.y - aimY) : 1000;
                    if (err < bestErr) { bestErr = err; bestMag = mag; }
                    break;
                }
            }
        }
        vy = bestMag * dir;
    }
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.last = by; s.serving = type === "serve"; s.sideTop = sideTop;
    return type;
}

function autoShot(s, r) {
    const dist = Math.abs(s.y - NET_Y);
    if (s.z >= SMASH_MIN_Z && dist <= 150) return r < 0.55 ? "smash" : r < 0.8 ? "drop" : "clear";
    if (dist <= 160 && s.z >= 55) return r < 0.55 ? "drop" : "clear";
    return "clear";
}

function pointsWon(a, b, target = TARGET, cap = CAP, winBy = 2) {
    if (a >= target && a - b >= winBy) return 0;
    if (b >= target && b - a >= winBy) return 1;
    if (a >= cap) return 0;
    if (b >= cap) return 1;
    return null;
}

export const _test = {
    W, H, NET_Y, NET_Z, SSL, GRAV, DRAG, TARGET, CAP, SHOTS,
    makeShuttle, stepShuttle, resolveShot, autoShot, pointsWon
};

/* ---------------- module ---------------- */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"badminton"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    const authority = !online || room.isHost;
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;

    // Campaign (solo/AI only). Versioned key resets old/random progress.
    const campaign = (!online) ? loadCampaign() : { schema: CAMPAIGN_SCHEMA, level: 1, best: 1 };
    let levelNum = (!online) ? clampLevelNum(campaign.level) : 1;
    let activeLevel = (!online) ? levelFor(levelNum) : {
        id: 0, name: "Online", target: TARGET, cap: CAP, winBy: 2,
        ai: { speed: AI_SPEED, reach: AI_REACH, think: 220, miss: 0.1, aimErr: 30 },
        shuttle: { dragMul: 1, gravMul: 1 }, start: [0, 0], note: "", endless: false
    };

    function applyLevel(lvl) {
        activeLevel = lvl;
        activeGrav = GRAV * (lvl.shuttle?.gravMul ?? 1);
        activeDrag = DRAG * (lvl.shuttle?.dragMul ?? 1);
    }
    function setLevel(num, persist = true) {
        levelNum = clampLevelNum(num);
        applyLevel(levelFor(levelNum));
        if (!online) {
            campaign.level = levelNum;
            if (levelNum > campaign.best) campaign.best = levelNum;
            if (persist) saveCampaign(campaign);
        }
        syncLevelUi();
    }
    function syncLevelUi() {
        const elNum = $("[data-level-num]");
        const elName = $("[data-level-name]");
        if (elNum) elNum.textContent = String(activeLevel.id || levelNum);
        if (elName) elName.textContent = activeLevel.name ? ` · ${activeLevel.name}` : "";
        setHud("round", String(activeLevel.id || levelNum));
        setHud("best", String(!online ? campaign.best : activeLevel.target));
    }
    applyLevel(activeLevel);

    const myName = (playerName || "You").slice(0, 12);
    const oppName = online ? "Rival" : "Bot";
    const COL_ME = "#60a5fa", COL_OP = "#fb7185";

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "bdm",
      category: context.category || META.category,
      hud: {
        labels: {
          help: "Bantuan", cheats: "Cheat", pause: "Jeda", restart: "Ulangi", exit: "Keluar",
          helpAria: "Cara main", cheatsAria: "Cheat", pauseAria: "Jeda", restartAria: "Ulangi", exitAria: "Keluar game",
        },
        values: { round: "1", score: "0", best: "1", time: "Serve" },
      },
      info: [
        { raw: '<span class="gui-chip bdm-status"><i class="bdm-dot"></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip bdm-level" data-level-chip>Lv <b data-level-num>1</b><span class="bdm-lvname" data-level-name></span></span>' },
        { raw: `<span class="gui-chip bdm-score"><span class="bdm-me"><i class="bdm-sv" data-sv-me></i><span>${myName}</span><b data-sc-me>0</b></span><span class="bdm-sep">:</span><span class="bdm-op"><b data-sc-op>0</b><span>${oppName}</span><i class="bdm-sv" data-sv-op></i></span><span class="bdm-mp" data-mp hidden>MP</span></span>` },
        { raw: '<span class="gui-chip bdm-shot"><i data-shot-dot></i><span data-shot-label>AUTO</span></span>' },
        { raw: '<span class="gui-chip bdm-cheatflag" data-cheat-dot hidden>Cheat</span>' },
      ],
      board: { type: "canvas", className: "bdm-canvas", width: 480, height: 840 },
      pad: {
        build(padEl, { mk }) {
          const ctrl = mk("div", { class: "bdm-touch", "data-touch": "" }, padEl);
          const joy = mk("div", {
            class: "bdm-joy", "data-joy": "", "aria-label": "Joystick gerak", role: "group",
          }, ctrl);
          mk("i", { class: "bdm-joyknob", "data-joyknob": "" }, joy);
          mk("button", {
            class: "bdm-atk", type: "button", "data-atk": "", "aria-label": "Serang", text: "HIT",
          }, ctrl);
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: [
              "Win the level's target score (win by 2, cap varies by level).",
              "Beat 100 handcrafted levels, then continue into endless challenges from level 101+.",
              "The server wins points only; a coin toss decides who serves first.",
              "Clear, drop or smash past your opponent and keep the shuttle in court.",
            ] },
            { title: "Controls", items: [
              "The ring shows where the shuttle is predicted to land.",
              "Mouse: left click swing, right click smash.",
              "Touch: joystick to move and aim, tap HIT to swing.",
            ] },
            { title: "Keys", items: [
              "Arrows/WASD move; hold a direction while swinging to aim.",
              "Space/Enter/J swing · Q clear · E drop.",
              "H help · C cheats · P pause · R rematch.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "auto", label: "Auto swing" },
            { key: "cheat", value: "reach", label: "Big reach" },
            { key: "cheat", value: "slow", label: "Slow shuttle" },
            { key: "cheat", value: "freeze", label: "Freeze bot" },
          ],
          cardActions: [
            { key: "cheatact", value: "point", label: "+1 point" },
            { key: "cheatact", value: "win", label: "Win match" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-over-title>Match over</span>',
          body: '<p data-over-score></p><p class="gui-sub" data-over-note></p>',
          footHTML: '<div class="gui-foot"><button class="gui-btn" type="button" data-ui-action="rematch" data-rematch>Retry</button><button class="gui-btn gui-primary" type="button" data-next-level hidden>Next Level</button></div>',
        },
      },
    });

    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ui.app.classList.add("touch");

    /* legacy attribute aliases so existing handlers keep working */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      if (b.dataset.uiAction === "restart") { b.dataset.rematch = ""; b.dataset.act = "rematch"; }
    });
    const pauseAlias = root.querySelector("[data-pause]");
    if (pauseAlias) pauseAlias.dataset.pauseBtn = "";
    root.querySelectorAll("[data-cheatact]").forEach((b) => { b.dataset.cheatAct = b.dataset.cheatact; });
    const cheatPanelAlias = root.querySelector('[data-ov="cheats"]');
    if (cheatPanelAlias) cheatPanelAlias.dataset.cheatPanel = "";
    const overAlias = root.querySelector('[data-ov="over"]');
    if (overAlias) overAlias.dataset.over = "";    const $ = (s) => root.querySelector(s);
    const setHud = (key, val) => {
        const node = root.querySelector('[data-hud="' + key + '"]');
        if (node && node.textContent !== String(val)) node.textContent = String(val);
    };
    const canvas = $("[data-canvas]"), ctx = canvas.getContext("2d");
    const elStatus = $("[data-status]"), elScMe = $("[data-sc-me]"), elScOp = $("[data-sc-op]");
    const elSvMe = $("[data-sv-me]"), elSvOp = $("[data-sv-op]"), elMp = $("[data-mp]");
    const elShotL = $("[data-shot-label]"), elShotD = $("[data-shot-dot]");
    const elOver = $("[data-over]"), elOverT = $("[data-over-title]"), elOverS = $("[data-over-score]");
    const elOverNote = $("[data-over-note]"), elNextLevel = $("[data-next-level]");
    const elCheatPanel = $("[data-cheat-panel]"), elCheatDot = $("[data-cheat-dot]");
    const ovHelp = $('[data-ov="help"]'), ovPause = $('[data-ov="pause"]');
    const pauseBtn = $("[data-pause-btn]");
    const levelChip = $("[data-level-chip]");
    if (levelChip && online) levelChip.hidden = true;
    syncLevelUi();

    /* ---------------- local (non-synced) ---------------- */
    const cheats = { auto: false, reach: false, slow: false, freeze: false };
    const keys = {};
    const joy = { x: 0, y: 0, id: null };                  // touch joystick (analog)
    let shotSel = "auto";
    let me = { x: 240, y: 640, tx: 240, ty: 640 };       // local intent (world coords)
    let sm = null;                                       // guest smoothing
    let lastPhase = null, lastRally = -1, lastEvSeq = 0;
    const swingAnim = [null, null], lastSwingSeq = [0, 0];
    let trail = [], effects = [], shakeT = 0, netWobbleT = 0;
    let rafId = null, lastT = 0, acc = 0, lastPub = 0, lastMoveSend = 0;
    let aiThink = 0, aiTX = 240, aiTY = 200;
    let helpOpen = false, paused = false, pausedAt = 0;
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("badmintonHelpSeen") === "1"; } catch (err) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("badmintonHelpSeen", "1"); } catch (err) { /* storage blocked */ }
    }
    const unsubs = [];

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) elCheatPanel.hidden = true;
        render(performance.now(), 0);
    }
    function togglePause(on) {
        const now = performance.now();
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) {
            pausedAt = now;
            elCheatPanel.hidden = true;
        } else if (pausedAt) {
            const delta = now - pausedAt;
            if (authority && state) { state.until += delta; aiThink += delta; }
            pausedAt = 0;
        }
        render(now, 0);
    }

    const mySide = () => (state ? state.sides[playerIndex] : "B");
    const flip = () => mySide() === "T";
    const TX = (x) => (flip() ? W - x : x);
    const TY = (y) => (flip() ? H - y : y);
    const TA = (a) => (flip() ? a + Math.PI : a);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    /* arah WASD/joystick saat swing → titik jatuh di lapangan lawan */
    function aimTarget(by, ax, ay) {
        if (!ax && !ay) return null;
        const dir = state.sides[by] === "B" ? -1 : 1;
        const near = NET_Y + dir * SSL;
        const far = dir > 0 ? CY1 : CY0;
        const depth = clamp((1 + ay * dir) / 2, 0, 1);
        return {
            x: clamp(240 + ax * 150, SX0 + 18, SX1 - 18),
            y: near + (far - near) * depth,
        };
    }

    function clampHalf(side, x, y) {
        const h = HALF[side];
        return { x: clamp(x, X_MIN, X_MAX), y: clamp(y, h.lo, h.hi) };
    }
    function toNorm(side, x, y) {
        const p = clampHalf(side, x, y), h = HALF[side];
        const v = side === "B" ? (p.y - h.lo) / (h.hi - h.lo) : (h.hi - p.y) / (h.hi - h.lo);
        return { u: (p.x - X_MIN) / (X_MAX - X_MIN), v: clamp(v, 0, 1) };
    }
    function fromNorm(side, u, v) {
        const h = HALF[side];
        const x = X_MIN + clamp(u, 0, 1) * (X_MAX - X_MIN);
        const y = side === "B" ? h.lo + clamp(v, 0, 1) * (h.hi - h.lo)
            : h.hi - clamp(v, 0, 1) * (h.hi - h.lo);
        return { x, y };
    }

    /* ---------------- canonical state (host / AI) ---------------- */
    function freshMatch() {
        const sides = online ? (Math.random() < 0.5 ? ["B", "T"] : ["T", "B"]) : ["B", "T"];
        const server = Math.random() < 0.5 ? 0 : 1;        // coin toss: who serves first
        const start = Array.isArray(activeLevel.start) ? activeLevel.start : [0, 0];
        const myStart = clamp(Number(start[0] || 0) | 0, 0, (activeLevel.cap || CAP) - 1);
        const opStart = clamp(Number(start[1] || 0) | 0, 0, (activeLevel.cap || CAP) - 1);
        const st = {
            v: 2, sides,
            score: online ? [0, 0] : [myStart, opStart],
            server, phase: "serve", until: 0,
            players: [{ x: 240, y: 640, tx: 240, ty: 640, sw: 0, swType: "clear" },
            { x: 240, y: 200, tx: 240, ty: 200, sw: 0, swType: "clear" }],
            shuttle: null, rally: 0, winner: null, ev: { seq: 0, kind: "none" },
            levelId: activeLevel.id || 1,
            rules: { target: activeLevel.target || TARGET, cap: activeLevel.cap || CAP, winBy: activeLevel.winBy || 2 },
        };
        placeForServe(st);
        st.ev = { seq: 1, kind: "toss", server };
        return st;
    }
    function placeForServe(st) {
        const s = st.server, side = st.sides[s];
        const y = side === "B" ? CY1 - 55 : CY0 + 55;
        const x = 240 + (Math.random() * 80 - 40);
        st.players[s].x = st.players[s].tx = x;
        st.players[s].y = st.players[s].ty = y;
        st.phase = "serve";
        st.until = performance.now() + (isHuman(st, s) ? 3200 : 950);
        st.shuttle = null;
    }
    const isHuman = (st, i) => !online ? i === 0 : true;

    function publish() {
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function setEv(kind, data) {
        state.ev = { seq: state.ev.seq + 1, kind, ...data };
    }

    function doServe(i, ax = 0, ay = 0) {
        const p = state.players[i], side = state.sides[i];
        const dir = side === "B" ? -1 : 1;
        const topIdx = state.sides[0] === "T" ? 0 : 1;
        const opp = state.players[1 - i];
        let aimX = opp.x < 240 ? SX1 - 30 : SX0 + 30, aimY = null;
        const target = aimTarget(i, ax, ay);
        if (target) { aimX = target.x; aimY = target.y; }
        const sh = makeShuttle(p.x, p.y + dir * 22, 50, 0, 0, 0, i);
        resolveShot(sh, "serve", i, aimX, topIdx, aimY);
        state.shuttle = sh;
        state.phase = "rally"; state.rally++;
        p.sw++; p.swType = "serve";
        publish();
    }

    function tryHit(i, shot, ax = 0, ay = 0) {
        const p = state.players[i], sh = state.shuttle;
        const now = performance.now();
        if (now - (p.lastSwing || 0) < SWING_CD) return;
        p.lastSwing = now;
        p.sw++;                                             // animate every attempt
        const ai = activeLevel.ai || {};
        const baseReach = (i === 1 && !online) ? (ai.reach || AI_REACH) : REACH;
        const reach = (!online && i === 0 && cheats.reach) ? REACH * 1.9 : baseReach;
        const side = state.sides[i];
        const ownSide = side === "B" ? sh && sh.y > NET_Y : sh && sh.y < NET_Y;
        if (state.phase !== "rally" || !sh || !sh.live || sh.last === i || !ownSide ||
            sh.z > HIT_MAX_Z || Math.hypot(sh.x - p.x, sh.y - p.y) > reach) {
            p.swType = shot === "auto" ? "clear" : shot;
            return;
        }
        const topIdx = state.sides[0] === "T" ? 0 : 1;
        const opp = state.players[1 - i];
        let aimX = opp.x < 240 ? SX1 - 40 : SX0 + 40, aimY = null;
        const target = aimTarget(i, ax, ay);
        if (target) { aimX = target.x; aimY = target.y; }
        if (!online && i === 1) aimX += (Math.random() * 2 - 1) * (ai.aimErr ?? 30);   // bot imperfection
        const type = shot === "auto"
            ? autoShot(sh, i === 1 && !online ? Math.random() : 0.3)
            : shot;
        const actual = resolveShot(sh, type, i, aimX, topIdx, aimY);
        p.swType = actual;
        publish();
    }

    function doSwing(i, shot, ax = 0, ay = 0) {
        if (!state) return;
        if (state.phase === "serve" && state.server === i) doServe(i, ax, ay);
        else if (state.phase === "rally") tryHit(i, shot, ax, ay);
    }

    function scorePoint(winner, cause, x, y, inCourt) {
        state.score[winner]++;
        state.server = winner;
        state.shuttle = null;
        setEv("point", { winner, cause, x, y, in: inCourt });
        const rules = state.rules || { target: TARGET, cap: CAP, winBy: 2 };
        const done = pointsWon(state.score[0], state.score[1], rules.target, rules.cap, rules.winBy);
        if (done !== null) { endMatch(done); return; }
        state.phase = "point";
        state.until = performance.now() + 1250;
        publish();
    }

    function endMatch(winner) {
        state.winner = winner;
        state.phase = "over";
        // Campaign progression (solo/AI only): win advances to next level.
        if (!online) {
            if (winner === playerIndex) {
                const next = clampLevelNum(levelNum + 1);
                if (next > campaign.best) campaign.best = next;
                campaign.level = Math.max(campaign.level, next);
                saveCampaign(campaign);
                state.nextLevel = next;
                state.cleared = true;
            } else {
                state.nextLevel = levelNum;
                state.cleared = false;
            }
        } else {
            state.nextLevel = null;
            state.cleared = false;
        }
        setEv("over", { winner });
        publish();
    }

    function resetMatch() {
        const evSeq = state ? state.ev.seq : 0;
        state = freshMatch();
        state.ev.seq = evSeq + 1;
        lastRally = -1;
        helpOpen = false; paused = false; pausedAt = 0;
        const p = state.players[playerIndex];
        me.x = me.tx = p.x; me.y = me.ty = p.y;
        publish();
    }

    function goToLevel(num) {
        if (online) return;
        setLevel(num, true);
        resetMatch();
    }

    /* ---------------- actions (template contract) ---------------- */
    function applyAction(action, actor) {
        if (!state || destroyed || (actor !== 0 && actor !== 1) || !action) return;
        switch (action.t) {
            case "move": {
                if (!Number.isFinite(action.u) || !Number.isFinite(action.v)) return;
                const p = fromNorm(state.sides[actor], action.u, action.v);
                state.players[actor].tx = p.x; state.players[actor].ty = p.y;
                break;
            }
            case "swing": {
                const shot = SHOT_ORDER.includes(action.shot) ? action.shot : "auto";
                const ax = Number.isFinite(action.ax) ? clamp(action.ax, -1, 1) : 0;
                const ay = Number.isFinite(action.ay) ? clamp(action.ay, -1, 1) : 0;
                doSwing(actor, shot, ax, ay);
                break;
            }
            case "rematch":
                if (!online || state.phase === "over") resetMatch();
                break;
            case "next":
                if (!online && state.phase === "over") goToLevel(levelNum + 1);
                break;
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }

    /* ---------------- AI ---------------- */
    function aiTick(dt, now) {
        const i = 1, p = state.players[i], sh = state.shuttle;
        const ai = activeLevel.ai || { speed: AI_SPEED, reach: AI_REACH, think: 220, miss: 0.1, aimErr: 30 };
        if (state.phase === "serve" && state.server === i && now > state.until) { doServe(i); return; }
        if (cheats.freeze) return;
        const speed = (ai.speed || AI_SPEED) * (cheats.slow ? 0.55 : 1);
        if (state.phase === "rally" && sh && sh.live) {
            if (now > aiThink) {
                const topIdx = state.sides[0] === "T" ? 0 : 1;
                const sim = makeShuttle(sh.x, sh.y, sh.z, sh.vx, sh.vy, sh.vz, sh.last);
                sim.serving = sh.serving; sim.sideTop = topIdx;
                let guard = 0;
                while (sim.live && guard++ < 900) stepShuttle(sim, 16);
                const err = (ai.aimErr ?? 30);
                const c = clampHalf("T", sim.x + (Math.random() * 2 - 1) * err, Math.min(sim.y, NET_Y - 40));
                aiTX = c.x; aiTY = c.y;
                aiThink = now + (ai.think ?? 220);
            }
            p.tx = aiTX; p.ty = aiTY;
            const reach = (ai.reach || AI_REACH);
            if (sh.last !== i && sh.y < NET_Y && sh.z <= HIT_MAX_Z &&
                Math.hypot(sh.x - p.x, sh.y - p.y) <= reach) {
                // Miss chance makes early levels forgiving.
                if (Math.random() >= (ai.miss ?? 0)) doSwing(i, "auto");
            }
        } else {
            p.tx = 240; p.ty = 200;
        }
        moveToward(p, speed, dt);
    }

    function moveToward(p, speed, dt) {
        const dx = p.tx - p.x, dy = p.ty - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 1) {
            const step = Math.min(d, speed * dt);
            p.x += (dx / d) * step; p.y += (dy / d) * step;
            p.moving = true;
        } else p.moving = false;
    }

    /* ---------------- simulation tick (authority only) ---------------- */
    function tick(dt, now) {
        const pi = playerIndex;
        state.players[pi].tx = me.tx; state.players[pi].ty = me.ty;
        moveToward(state.players[pi], P_SPEED, dt);
        if (!online) aiTick(dt, now);
        else moveToward(state.players[1 - pi], P_SPEED, dt);

        if (state.phase === "serve") {
            if (isHuman(state, state.server) && now > state.until) doServe(state.server);
            if (!online && cheats.auto && state.server === 0) doServe(0);
        } else if (state.phase === "point") {
            if (now > state.until) { placeForServe(state); publish(); }
        } else if (state.phase === "rally" && state.shuttle) {
            const sh = state.shuttle;
            const scale = !online && cheats.slow ? 0.55 : 1;
            acc += dt * scale;
            const step = 1 / 120; let n = 0;
            while (acc >= step && n++ < 6 && sh.live) {
                acc -= step;
                const ev = stepShuttle(sh, step * 1000);
                if (ev) { scorePoint(ev.winner, ev.type, ev.x, ev.y, ev.in); break; }
            }
            if (!online && cheats.auto && state.phase === "rally") tryHit(0, "auto");
        }
    }

    /* ---------------- effects & animation watchers ---------------- */
    function spawnFromState(now) {
        if (!state) return;
        for (let i = 0; i < 2; i++) {
            const p = state.players[i];
            if (p.sw !== lastSwingSeq[i]) {
                lastSwingSeq[i] = p.sw;
                swingAnim[i] = { type: p.swType, start: now };
                if (p.swType === "smash") {
                    effects.push({ kind: "spark", x: p.x, y: p.y, start: now, dur: 260, col: SHOTS.smash.col });
                    shakeT = now;
                }
            }
        }
        if (state.rally !== lastRally) { lastRally = state.rally; trail = []; }
        const ev = state.ev;
        if (ev.seq !== lastEvSeq) {
            lastEvSeq = ev.seq;
            if (ev.kind === "toss") {
                effects.push({
                    kind: "text", start: now, dur: 1300, size: 24,
                    text: ev.server === playerIndex ? "Your serve" : `${oppName} serves`,
                    col: ev.server === playerIndex ? COL_ME : COL_OP
                });
            } else if (ev.kind === "point") {
                const col = ev.winner === playerIndex ? COL_ME : COL_OP;
                if (ev.cause === "net") netWobbleT = now;
                if (ev.x != null) {
                    effects.push({
                        kind: "ring", x: ev.x, y: ev.y, start: now, dur: 600,
                        col: ev.in ? col : "#9aa4af"
                    });
                    if (!ev.in) effects.push({ kind: "label", x: ev.x, y: ev.y, start: now, dur: 800, text: "OUT", col: "#9aa4af" });
                }
                effects.push({
                    kind: "text", start: now, dur: 1100, size: 30,
                    text: ev.winner === playerIndex ? `${myName} +1` : `${oppName} +1`, col
                });
            }
        }
        if (state.phase !== lastPhase) {
            lastPhase = state.phase;
            if (state.phase === "serve" && state.server === playerIndex) {
                const p = state.players[playerIndex];
                me.x = me.tx = p.x; me.y = me.ty = p.y;
                if (sm) { sm.players[playerIndex].x = p.x; sm.players[playerIndex].y = p.y; }
            }
            elOver.hidden = state.phase !== "over";
            if (state.phase === "over") {
                const win = state.winner === playerIndex;
                elOverT.textContent = win ? "You win" : `${oppName} wins`;
                elOverT.style.color = win ? COL_ME : COL_OP;
                const rules = state.rules || { target: activeLevel.target || TARGET, cap: activeLevel.cap || CAP, winBy: 2 };
                elOverS.textContent = `${state.score[playerIndex]} : ${state.score[1 - playerIndex]} (to ${rules.target}, win by ${rules.winBy})`;
                if (elOverNote) {
                    if (!online) {
                        const lvlName = activeLevel.name ? `Level ${activeLevel.id}: ${activeLevel.name}` : `Level ${activeLevel.id}`;
                        const nextLine = win ? (activeLevel.endless || activeLevel.id >= 100 ? "Endless continues — next challenge ready." : "Level cleared! Next level unlocked.") : "Try this level again.";
                        elOverNote.textContent = `${lvlName}. ${nextLine}`;
                    } else {
                        elOverNote.textContent = "Online match complete.";
                    }
                }
                if (elNextLevel) {
                    const showNext = !online && win;
                    elNextLevel.hidden = !showNext;
                    elNextLevel.textContent = (activeLevel.endless || levelNum >= 100) ? "Next Endless" : "Next Level";
                }
            }
        }
    }

    /* ---------------- rendering ---------------- */
    let scale = 1;
    function resize() {
        const board = canvas.parentElement;
        // Panel memakai sisa tinggi dialog, bukan memaksa aspect-ratio 480/840
        // yang membuat lapangan melewati panel lalu terpotong.
        if (board && board.style.flex !== "1 1 auto") {
            board.style.flex = "1 1 auto";
            board.style.minHeight = "0";
            board.style.aspectRatio = "auto";
        }
        const cs = board ? getComputedStyle(board) : null;
        const padX = cs ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) : 0;
        const padY = cs ? parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) : 0;
        const availW = Math.max(1, (board?.clientWidth || canvas.clientWidth || W) - padX);
        const availH = Math.max(1, (board?.clientHeight || Math.min((window.innerHeight || 800) * 0.72, (availW + padX) * H / W)) - padY);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        // Canvas diskalakan agar seluruh lapangan muat di dalam area konten board.
        const cssW = Math.max(1, Math.min(availW, availH * W / H));
        const cssH = cssW * H / W;
        const wPx = `${cssW}px`, hPx = `${cssH}px`;
        if (canvas.style.width !== wPx) canvas.style.width = wPx;
        if (canvas.style.height !== hPx) canvas.style.height = hPx;
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
        scale = canvas.width / W;
    }
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement || canvas);
    resize();

    /* simulasi ringan: prediksi titik jatuh kok (sama dengan scrutininya bot) */
    let landing = null, landingSh = null;
    function landingFor(sh) {
        if (!sh || !sh.live) { landing = null; landingSh = null; return null; }
        if (landingSh === sh && landing &&
            Math.abs(landing.srcX - sh.x) < 2 && Math.abs(landing.srcY - sh.y) < 2) return landing;
        const topIdx = state?.sides[0] === "T" ? 0 : 1;
        const sim = makeShuttle(sh.x, sh.y, sh.z, sh.vx, sh.vy, sh.vz, sh.last);
        sim.serving = sh.serving; sim.sideTop = topIdx;
        let guard = 0;
        while (sim.live && guard++ < 900) {
            const ev = stepShuttle(sim, 16);
            if (ev) {
                landing = ev.type === "land"
                    ? { x: ev.x, y: ev.y, in: ev.in, srcX: sh.x, srcY: sh.y }
                    : null;
                landingSh = sh;
                return landing;
            }
        }
        landing = null; landingSh = sh;
        return null;
    }

    function guestSmooth(dt) {
        if (!state) return null;
        if (!sm) sm = { players: state.players.map((p) => ({ x: p.x, y: p.y })), shuttle: null };
        for (let i = 0; i < 2; i++) {
            sm.players[i].x += (state.players[i].x - sm.players[i].x) * 0.35;
            sm.players[i].y += (state.players[i].y - sm.players[i].y) * 0.35;
        }
        const sh = state.shuttle;
        if (sh && sh.live) {
            if (!sm.shuttle) sm.shuttle = { ...sh };
            else {
                sm.shuttle.x += sm.shuttle.vx * dt; sm.shuttle.y += sm.shuttle.vy * dt;
                sm.shuttle.z = Math.max(0, sm.shuttle.z + sm.shuttle.vz * dt);
                sm.shuttle.x += (sh.x - sm.shuttle.x) * 0.4;
                sm.shuttle.y += (sh.y - sm.shuttle.y) * 0.4;
                sm.shuttle.z += (sh.z - sm.shuttle.z) * 0.4;
                sm.shuttle.vx = sh.vx; sm.shuttle.vy = sh.vy; sm.shuttle.vz = sh.vz;
            }
        } else sm.shuttle = null;
        const rs = { ...state, players: state.players.map((p, i) => ({ ...p, ...sm.players[i] })) };
        rs.players[playerIndex].x = me.x; rs.players[playerIndex].y = me.y;
        rs.shuttle = sm.shuttle;
        return rs;
    }

    function drawCourt(now) {
        ctx.fillStyle = "#0f1216"; ctx.fillRect(0, 0, W, H);
        ctx.save();
        if (flip()) { ctx.translate(W, H); ctx.rotate(Math.PI); }
        ctx.fillStyle = "#12303b";
        ctx.fillRect(CX0 - 14, CY0 - 14, CX1 - CX0 + 28, CY1 - CY0 + 28);
        ctx.strokeStyle = "#dbe4ea"; ctx.lineWidth = 2; ctx.globalAlpha = 0.75;
        ctx.strokeRect(CX0, CY0, CX1 - CX0, CY1 - CY0);
        ctx.beginPath();
        ctx.moveTo(SX0, CY0); ctx.lineTo(SX0, CY1); ctx.moveTo(SX1, CY0); ctx.lineTo(SX1, CY1);
        ctx.moveTo(CX0, NET_Y - SSL); ctx.lineTo(CX1, NET_Y - SSL);
        ctx.moveTo(CX0, NET_Y + SSL); ctx.lineTo(CX1, NET_Y + SSL);
        ctx.moveTo(CX0, CY0 + 38); ctx.lineTo(CX1, CY0 + 38);
        ctx.moveTo(CX0, CY1 - 38); ctx.lineTo(CX1, CY1 - 38);
        ctx.moveTo(240, CY0); ctx.lineTo(240, NET_Y - SSL);
        ctx.moveTo(240, NET_Y + SSL); ctx.lineTo(240, CY1);
        ctx.stroke();
        ctx.globalAlpha = 1;
        const wob = now - netWobbleT < 350 ? Math.sin((now - netWobbleT) / 28) * 5 * (1 - (now - netWobbleT) / 350) : 0;
        ctx.strokeStyle = "#e8edf2"; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(CX0 - 10, NET_Y);
        ctx.quadraticCurveTo(240, NET_Y + wob, CX1 + 10, NET_Y); ctx.stroke();
        ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.moveTo(CX0 - 10, NET_Y + 5); ctx.lineTo(CX1 + 10, NET_Y + 5); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#94a3b8";
        ctx.beginPath(); ctx.arc(CX0 - 10, NET_Y, 4, 0, 7); ctx.arc(CX1 + 10, NET_Y, 4, 0, 7); ctx.fill();
        ctx.restore();
    }

    function drawPlayer(p, i, rs, now) {
        const isMe = i === playerIndex;
        const col = isMe ? COL_ME : COL_OP;
        const x = TX(p.x), y = TY(p.y);
        const side = rs.sides[i];
        const facing = TA(side === "B" ? -Math.PI / 2 : Math.PI / 2);
        if (rs.phase === "serve" && rs.server === i) {
            const pulse = 1 + Math.sin(now / 220) * 0.12;
            ctx.strokeStyle = col; ctx.globalAlpha = 0.5; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(x, y, 22 * pulse, 0, 7); ctx.stroke();
            ctx.globalAlpha = 1;
        }
        const bob = p.moving ? Math.sin(now / 85) * 1.3 : 0;
        let ang = facing + 0.55, trailArc = null;
        const an = swingAnim[i];
        if (an) {
            const prof = SHOTS[an.type] || SHOTS.clear;
            const t = (now - an.start) / prof.dur;
            if (t < 1.35) {
                const e = 1 - Math.pow(1 - Math.min(1, t), 3);
                ang = facing + prof.a0 + (prof.a1 - prof.a0) * e;
                if (t < 1) trailArc = { from: facing + prof.a0, to: ang, col: prof.col, a: 1 - t };
            } else swingAnim[i] = null;
        }
        if (trailArc) {
            ctx.strokeStyle = trailArc.col; ctx.globalAlpha = trailArc.a * 0.55; ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(x, y + bob, 25, Math.min(trailArc.from, trailArc.to), Math.max(trailArc.from, trailArc.to));
            ctx.stroke(); ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = col; ctx.lineWidth = 3.5; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * 10, y + bob + Math.sin(ang) * 10);
        ctx.lineTo(x + Math.cos(ang) * 24, y + bob + Math.sin(ang) * 24); ctx.stroke();
        ctx.strokeStyle = "#e8edf2"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x + Math.cos(ang) * 29, y + bob + Math.sin(ang) * 29, 5.5, 7.5, ang, 0, 7); ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(x, y + bob, 13, 0, 7); ctx.fill();
        ctx.fillStyle = "#0f1216"; ctx.globalAlpha = 0.25;
        ctx.beginPath(); ctx.arc(x, y + bob, 13, 0, 7); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(x, y + bob, 10, 0, 7); ctx.fill();
        ctx.fillStyle = "#e8edf2";
        ctx.beginPath(); ctx.arc(x + Math.cos(facing) * 3, y + bob + Math.sin(facing) * 3 - 2, 4.5, 0, 7); ctx.fill();
    }

    function drawLanding(l, sh, now) {
        const x = TX(l.x), y = TY(l.y);
        const col = l.in ? "#7dd3fc" : "#f87171";
        ctx.save();
        if (sh && sh.live) {
            ctx.strokeStyle = col; ctx.globalAlpha = 0.22; ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 6]);
            ctx.beginPath();
            ctx.moveTo(TX(sh.x), TY(sh.y) - sh.z * 0.5);
            ctx.lineTo(x, y); ctx.stroke();
            ctx.setLineDash([]);
        }
        const pulse = 1 + Math.sin(now / 180) * 0.12;
        ctx.strokeStyle = col; ctx.globalAlpha = 0.85; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 15 * pulse, 0, 7); ctx.stroke();
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y);
        ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7); ctx.stroke();
        ctx.globalAlpha = 0.2; ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill();
        ctx.restore();
    }

    function drawShuttle(sh, rs, now) {
        let x, y, z, vx, vy, vz;
        if (sh && sh.live) { ({ x, y, z, vx, vy, vz } = sh); }
        else if (rs.phase === "serve") {
            const p = rs.players[rs.server], dir = rs.sides[rs.server] === "B" ? -1 : 1;
            x = p.x; y = p.y + dir * 20; z = 40; vx = 0; vy = dir * 10; vz = 0;
        } else return;
        const gx = TX(x), gy = TY(y);
        const hFade = clamp(1 - z / 520, 0.25, 1);
        ctx.fillStyle = "#000"; ctx.globalAlpha = 0.3 * hFade;
        ctx.beginPath(); ctx.ellipse(gx, gy, 7 * hFade + 2, 3.5 * hFade + 1, 0, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
        const sx = gx, sy = gy - z * 0.5;
        const svx = flip() ? -vx : vx, svy = (flip() ? -vy : vy) - vz * 0.5;
        const ang = Math.atan2(svy, svx);
        const sc = 1 + z / 420;
        const col = SHOTS[rs.players[sh ? sh.last : rs.server]?.swType]?.col || "#e8edf2";
        if (sh && sh.live) {
            trail.push({ x: sx, y: sy, col });
            if (trail.length > 14) trail.shift();
            for (let i = 1; i < trail.length; i++) {
                ctx.strokeStyle = trail[i].col; ctx.globalAlpha = (i / trail.length) * 0.35;
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(trail[i - 1].x, trail[i - 1].y); ctx.lineTo(trail[i].x, trail[i].y); ctx.stroke();
            }
            ctx.globalAlpha = 1;
        }
        ctx.save();
        ctx.translate(sx, sy); ctx.rotate(ang); ctx.scale(sc, sc);
        ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#0f1216"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(-9, -6); ctx.lineTo(-6, 0); ctx.lineTo(-9, 6); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(-13, -8); ctx.moveTo(-6, 0); ctx.lineTo(-13, 0);
        ctx.moveTo(-9, 6); ctx.lineTo(-13, 8); ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(3.5, 0, 3.4, 0, 7); ctx.fill();
        ctx.restore();
    }

    function drawEffects(now) {
        effects = effects.filter((e) => now - e.start < e.dur);
        for (const e of effects) {
            const t = (now - e.start) / e.dur;
            if (e.kind === "ring") {
                ctx.strokeStyle = e.col; ctx.globalAlpha = 1 - t; ctx.lineWidth = 2.5;
                ctx.beginPath(); ctx.arc(TX(e.x), TY(e.y), 6 + t * 30, 0, 7); ctx.stroke();
            } else if (e.kind === "spark") {
                ctx.strokeStyle = e.col; ctx.globalAlpha = 1 - t; ctx.lineWidth = 2;
                const x = TX(e.x), y = TY(e.y);
                for (let k = 0; k < 8; k++) {
                    const a = (k / 8) * Math.PI * 2;
                    ctx.beginPath();
                    ctx.moveTo(x + Math.cos(a) * (14 + t * 16), y + Math.sin(a) * (14 + t * 16));
                    ctx.lineTo(x + Math.cos(a) * (22 + t * 26), y + Math.sin(a) * (22 + t * 26));
                    ctx.stroke();
                }
            } else if (e.kind === "label") {
                ctx.globalAlpha = 1 - t; ctx.fillStyle = e.col;
                ctx.font = "700 12px system-ui"; ctx.textAlign = "center";
                ctx.fillText(e.text, TX(e.x), TY(e.y) - 14 - t * 10);
            } else if (e.kind === "text") {
                ctx.globalAlpha = t < 0.15 ? t / 0.15 : 1 - Math.max(0, (t - 0.6) / 0.4);
                ctx.fillStyle = e.col; ctx.font = `300 ${e.size}px system-ui`; ctx.textAlign = "center";
                ctx.fillText(e.text, W / 2, H * 0.42);
            }
            ctx.globalAlpha = 1;
        }
    }

    const hudCache = {};
    function setText(el, key, val) { if (hudCache[key] !== val) { hudCache[key] = val; el.textContent = val; } }

    function render(now, dt) {
        spawnFromState(now);
        const rs = authority ? state : guestSmooth(dt);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        if (now - shakeT < 150) {
            const s = 3 * (1 - (now - shakeT) / 150);
            ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
        }
        drawCourt(now);
        if (!rs) { setText(elStatus, "st", "Waiting for host"); return; }
        const land = landingFor(rs.shuttle);
        if (land) drawLanding(land, rs.shuttle, now);
        drawPlayer(rs.players[1 - playerIndex], 1 - playerIndex, rs, now);
        drawPlayer(rs.players[playerIndex], playerIndex, rs, now);
        drawShuttle(rs.shuttle, rs, now);
        drawEffects(now);

        setText(elScMe, "sm", String(rs.score[playerIndex]));
        setText(elScOp, "so", String(rs.score[1 - playerIndex]));
        elSvMe.classList.toggle("on", rs.server === playerIndex && rs.phase !== "over");
        elSvOp.classList.toggle("on", rs.server !== playerIndex && rs.phase !== "over");
        const a = rs.score[playerIndex], b = rs.score[1 - playerIndex];
        const rules = rs.rules || { target: activeLevel.target || TARGET, cap: activeLevel.cap || CAP, winBy: 2 };
        const mpT = (rules.target || TARGET) - 1;
        elMp.hidden = !((a >= mpT || b >= mpT) && Math.abs(a - b) >= (rules.winBy ? rules.winBy - 1 : 1) && rs.phase !== "over");
        const st = rs.phase === "serve" ? (rs.server === playerIndex ? "Your serve" : `${oppName} serves`)
            : rs.phase === "rally" ? "Rally" : rs.phase === "point" ? "Point" : "Match over";
        setText(elStatus, "st", st);
        setHud("round", String(activeLevel.id || levelNum));
        setHud("score", String(a));
        setHud("best", String(!online ? campaign.best : Math.max(a, b)));
        setHud("time", rs.phase === "serve" ? "Serve" : rs.phase === "rally" ? "Rally" : rs.phase === "point" ? "Point" : "Over");
        setText(elShotL, "sh", shotSel.toUpperCase());
        elShotD.style.background = shotSel === "auto" ? "#8b95a3" : SHOTS[shotSel].col;

        ovHelp.hidden = !helpOpen;
        ovPause.hidden = !paused || helpOpen;
        elOver.hidden = rs.phase !== "over" || helpOpen || paused;
        if (helpOpen || paused) elCheatPanel.hidden = true;
        if (pauseBtn) {
            const want = paused ? "play" : "pause";
            if (pauseBtn.dataset.iconState !== want) {
                pauseBtn.dataset.iconState = want;
                const ico = pauseBtn.querySelector("svg");
                if (ico) ico.outerHTML = iconSVG(want, { size: 14 });
                const label = pauseBtn.querySelector(".gui-btn-label");
                if (label) label.textContent = paused ? "Resume" : "Pause";
            }
        }
        elCheatDot.hidden = !Object.values(cheats).some(Boolean);
    }

    /* ---------------- main loop ---------------- */
    function loop(t) {
        if (destroyed) return;
        const dt = Math.min(0.04, (t - lastT) / 1000 || 0.016);
        lastT = t;
        const now = performance.now();

        /* local intent from keyboard + touch joystick */
        let kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + joy.x;
        let ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + joy.y;
        if (!paused && !helpOpen && (kx || ky)) {
            const f = flip() ? -1 : 1;
            const n = Math.max(1, Math.hypot(kx, ky));
            me.tx += (kx / n) * P_SPEED * dt * f;
            me.ty += (ky / n) * P_SPEED * dt * f;
            const c = clampHalf(mySide(), me.tx, me.ty);
            me.tx = c.x; me.ty = c.y;
        }
        if (authority) {
            if (state && !paused && !helpOpen) tick(dt, now);
            if (online && state && now - lastPub > 80) { lastPub = now; publish(); }
        } else {
            const c = clampHalf(mySide(), me.tx, me.ty);
            me.tx = c.x; me.ty = c.y;
            me.x += (me.tx - me.x) * Math.min(1, dt * 14);
            me.y += (me.ty - me.y) * Math.min(1, dt * 14);
            if (!paused && !helpOpen && state && now - lastMoveSend > 60) {
                lastMoveSend = now;
                const n = toNorm(mySide(), me.tx, me.ty);
                room.sendAction({ t: "move", u: n.u, v: n.v }).catch(console.warn);
            }
        }
        render(now, dt);
        rafId = requestAnimationFrame(loop);
    }

    /* ---------------- input: keyboard + mouse + touch ---------------- */
    function currentAim() {
        const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + joy.x;
        const ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + joy.y;
        const n = Math.max(1, Math.hypot(kx, ky));
        const f = flip() ? -1 : 1;
        return { ax: (kx / n) * f, ay: (ky / n) * f };
    }
    function swingInput(shot = "auto") {
        if (!state || paused || helpOpen) return;
        if (state.phase === "over") { submitAction({ t: "rematch" }); return; }
        shotSel = shot;
        const aim = currentAim();
        submitAction({ t: "swing", shot, ax: aim.ax, ay: aim.ay });
    }

    const onKeyDown = (e) => {
        if (destroyed) return;
        const k = e.key;
        if (helpOpen) {
            if (k === "Escape" || k === "h" || k === "H" || k === "Enter" || k === " ") toggleHelp(false);
            e.preventDefault(); return;
        }
        if (paused) {
            if (k === "p" || k === "P" || k === "Escape" || k === "Enter" || k === " ") togglePause(false);
            e.preventDefault(); return;
        }
        const map = {
            ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right",
            ArrowUp: "up", w: "up", ArrowDown: "down", s: "down"
        };
        if (map[k]) { e.preventDefault(); keys[map[k]] = true; return; }
        if (k === " " || k === "Enter" || k === "j") { e.preventDefault(); swingInput("auto"); }
        else if (k === "q" || k === "Q") { e.preventDefault(); swingInput("clear"); }
        else if (k === "e" || k === "E") { e.preventDefault(); swingInput("drop"); }
        else if (k === "r" || k === "R") { if (!online || state?.phase === "over") submitAction({ t: "rematch" }); }
        else if (k === "h" || k === "H") toggleHelp();
        else if (k === "p" || k === "P") togglePause();
        else if (k === "c" || k === "C") { if (!online) elCheatPanel.hidden = !elCheatPanel.hidden; }
        else if (k === "Escape") elCheatPanel.hidden = true;
        else if (k === "`" && !online) elCheatPanel.hidden = !elCheatPanel.hidden;
    };
    const onKeyUp = (e) => {
        const map = {
            ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right",
            ArrowUp: "up", w: "up", ArrowDown: "down", s: "down"
        };
        if (map[e.key]) keys[map[e.key]] = false;
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);

    function canvasPos(e) {
        const r = canvas.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * W;
        const y = ((e.clientY - r.top) / r.height) * H;
        return { x: flip() ? W - x : x, y: flip() ? H - y : y };   // world coords
    }
    let ptr = null, touchCount = 0;
    const onPointerDown = (e) => {
        canvas.setPointerCapture?.(e.pointerId);
        if (e.button === 2) return;                      // klik kanan = smash
        touchCount++;
        if (e.pointerType !== "mouse" && touchCount >= 2) { ptr = null; return; }
        const p = canvasPos(e);
        ptr = { id: e.pointerId, sx: p.x, sy: p.y, px: me.tx, py: me.ty, t: performance.now(), moved: 0, mouse: e.pointerType === "mouse" };
        if (ptr.mouse) { const c = clampHalf(mySide(), p.x, p.y); me.tx = c.x; me.ty = c.y; }
    };
    const onPointerMove = (e) => {
        const p = canvasPos(e);
        if (e.pointerType === "mouse" && (!ptr || ptr.id === e.pointerId)) {
            const c = clampHalf(mySide(), p.x, p.y); me.tx = c.x; me.ty = c.y;
        }
        if (ptr && ptr.id === e.pointerId) {
            const dx = p.x - ptr.sx, dy = p.y - ptr.sy;
            ptr.moved = Math.max(ptr.moved, Math.hypot(dx, dy));
            if (!ptr.mouse) {
                const c = clampHalf(mySide(), ptr.px + dx * 1.35, ptr.py + dy * 1.35);
                me.tx = c.x; me.ty = c.y;
            }
        }
    };
    const onPointerUp = (e) => {
        if (e.button === 2) { swingInput("smash"); return; }
        touchCount = Math.max(0, touchCount - 1);
        if (ptr && ptr.id === e.pointerId) {
            if (performance.now() - ptr.t < 230 && ptr.moved < 12) swingInput("auto");
            ptr = null;
        }
    };
    const onCtx = (e) => e.preventDefault();
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("contextmenu", onCtx);

    /* ---------------- touch pad: joystick + serang ---------------- */
    const joyEl = $("[data-joy]"), knobEl = $("[data-joyknob]"), atkEl = $("[data-atk]");
    function joySet(e) {
        if (!joyEl) return;
        const r = joyEl.getBoundingClientRect();
        let dx = (e.clientX - (r.left + r.width / 2)) / (r.width * 0.34);
        let dy = (e.clientY - (r.top + r.height / 2)) / (r.height * 0.34);
        const len = Math.hypot(dx, dy);
        if (len > 1) { dx /= len; dy /= len; }
        joy.x = dx; joy.y = dy;
        if (knobEl) knobEl.style.transform = `translate(${dx * 30}px,${dy * 30}px)`;
    }
    const onJoyDown = (e) => {
        if (!joyEl || paused || helpOpen) return;
        e.preventDefault();
        joy.id = e.pointerId;
        try { joyEl.setPointerCapture?.(e.pointerId); } catch (err) { /* capture unsupported */ }
        joySet(e);
    };
    const onJoyMove = (e) => { if (joy.id === e.pointerId) joySet(e); };
    const onJoyUp = (e) => {
        if (joy.id !== e.pointerId) return;
        joy.id = null; joy.x = 0; joy.y = 0;
        if (knobEl) knobEl.style.transform = "translate(0px,0px)";
    };
    const onAtkDown = (e) => { e.preventDefault(); swingInput("auto"); };
    joyEl?.addEventListener("pointerdown", onJoyDown);
    joyEl?.addEventListener("pointermove", onJoyMove);
    joyEl?.addEventListener("pointerup", onJoyUp);
    joyEl?.addEventListener("pointercancel", onJoyUp);
    atkEl?.addEventListener("pointerdown", onAtkDown);

    /* ---------------- click delegation (template contract) ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-pause-btn]")) { togglePause(); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-next-level]")) { if (!online) goToLevel(levelNum + 1); return; }
        if (t.closest("[data-rematch]")) { submitAction({ t: "rematch" }); return; }
        if (!online) {
            if (t.closest("[data-cheats]")) { elCheatPanel.hidden = !elCheatPanel.hidden; return; }
            if (t.closest("[data-cheat-close]")) { elCheatPanel.hidden = true; return; }
            const cb = t.closest("[data-cheat]");
            if (cb) {
                const k = cb.dataset.cheat;
                cheats[k] = !cheats[k];
                cb.classList.toggle("on", cheats[k]);
                const em = cb.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
                elCheatDot.hidden = !Object.values(cheats).some(Boolean);
                return;
            }
            const ca = t.closest("[data-cheat-act]");
            if (ca && state && authority) {
                if (ca.dataset.cheatAct === "point" && state.phase !== "over") scorePoint(0, "cheat");
                else if (ca.dataset.cheatAct === "win" && state.phase !== "over") {
                    state.score[0] = Math.min(CAP, Math.max(TARGET, state.score[1] + 2));
                    endMatch(0);
                }
            }
        }
    }
    root.addEventListener("click", handleClick);

    /* ---------------- boot / networking ---------------- */
    if (online) {
        const u = room.onRoom((nextRoom) => { if (!destroyed) roomData = nextRoom; });
        if (typeof u === "function") unsubs.push(u);
        if (room.isHost) {
            state = freshMatch();
            me = { x: state.players[0].x, y: state.players[0].y, tx: state.players[0].x, ty: state.players[0].y };
            publish();
            const ua = room.onAction((action) => applyAction(action, 1));
            if (typeof ua === "function") unsubs.push(ua);
        } else {
            const us = room.onState((nextState) => {
                if (destroyed || !nextState) return;
                const first = !state;
                state = nextState;
                if (first) {
                    const p = state.players[playerIndex];
                    me = { x: p.x, y: p.y, tx: p.x, ty: p.y };
                }
            });
            if (typeof us === "function") unsubs.push(us);
        }
    } else {
        state = freshMatch();
        me = { x: state.players[0].x, y: state.players[0].y, tx: state.players[0].x, ty: state.players[0].y };
    }
    lastT = performance.now();
    rafId = requestAnimationFrame(loop);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"badminton"));
            destroyed = true;
            if (rafId) cancelAnimationFrame(rafId);
            rafId = null;
            ro.disconnect();
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            root.removeEventListener("click", handleClick);
            canvas.removeEventListener("pointerdown", onPointerDown);
            canvas.removeEventListener("pointermove", onPointerMove);
            canvas.removeEventListener("pointerup", onPointerUp);
            canvas.removeEventListener("pointercancel", onPointerUp);
            canvas.removeEventListener("contextmenu", onCtx);
            joyEl?.removeEventListener("pointerdown", onJoyDown);
            joyEl?.removeEventListener("pointermove", onJoyMove);
            joyEl?.removeEventListener("pointerup", onJoyUp);
            joyEl?.removeEventListener("pointercancel", onJoyUp);
            atkEl?.removeEventListener("pointerdown", onAtkDown);
            unsubs.forEach((u) => { try { u(); } catch (_) { } });
            root.replaceChildren();
        },
    };
}