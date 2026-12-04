/* ==== GAME: number-hunt.js ==== */

import { iconSVG } from "../JS/icons.js";
import { ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

/* =============================================================
 NUMBER GUESS - find the secret number (1-100) in 7 tries.
 Every guess earns a higher / lower hint and shrinks the
 possible-range bar. Pure SVG, no emoji, no assets.
 Layout: HUD bar + fill-height board + internal help/cheat/pause
 overlays.
 ============================================================= */

export const META = {
    id: "number-hunt",
    name: "Number Hunt",
    category: "casual",
    catLabel: "Casual",
    desc: "Find the secret number using higher/lower hints. 100 handcrafted campaign levels, then endless from 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="36" height="36" rx="8" fill="#0ea5e9"/><text x="24" y="30" font-size="17" font-family="inherit" font-weight="800" text-anchor="middle" fill="#fff" stroke="none">?</text><circle cx="38" cy="38" r="8" fill="#f59e0b" stroke="#92400e" stroke-width="2"/><path d="M34.5 38h7M38 34.5v7" stroke="#fff" stroke-width="2.4"/></svg>',
    bg: ["#bae6fd", "#7dd3fc"],
};

/* ---------- pure logic (exposed via _test) ---------- */
const MIN = 1;
const MAX = 100;
const ATTEMPTS = 7;
const CAMPAIGN_LEVELS = 100;
const STORAGE_KEY = "numberHuntCampaign_v1";
const PROGRESS_SCHEMA = 1;
const LEGACY_STORAGE_KEYS = ["numberHuntBest", "numberHuntProgress"];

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

/* Random Number */
function makeSecret(rnd, min, max) {
    const lo = Number.isFinite(min) ? min : MIN;
    const hi = Number.isFinite(max) ? max : MAX;
    return lo + Math.floor(rnd() * (hi - lo + 1));
}

/* Higher / Lower Hint */
function hintOf(secret, guessNum) {
    if (guessNum === secret) return "correct";
    return guessNum < secret ? "higher" : "lower";
}

/* knowledge range: [lo, hi] still possible */
function narrow(range, guessNum, hint) {
    let lo = range[0],
        hi = range[1];
    if (hint === "higher") lo = Math.max(lo, guessNum + 1);
    if (hint === "lower") hi = Math.min(hi, guessNum - 1);
    return [lo, hi];
}

/* 100 handcrafted predefined levels (static, in-file).
 * Shape: { id, min, max, attempts, secret }
 * - layout: [min,max] range
 * - move limit: attempts
 * - spawn/target: secret (deterministic, handcrafted)
 * Casual campaign mechanic: curated scenario with clear target. */
const LEVELS = [
    { id: 1, min: 1, max: 15, attempts: 6, secret: 9 },
    { id: 2, min: 1, max: 15, attempts: 5, secret: 4 },
    { id: 3, min: 1, max: 20, attempts: 6, secret: 17 },
    { id: 4, min: 1, max: 20, attempts: 6, secret: 6 },
    { id: 5, min: 1, max: 25, attempts: 6, secret: 21 },
    { id: 6, min: 1, max: 25, attempts: 6, secret: 11 },
    { id: 7, min: 1, max: 30, attempts: 6, secret: 3 },
    { id: 8, min: 1, max: 30, attempts: 6, secret: 24 },
    { id: 9, min: 1, max: 35, attempts: 7, secret: 28 },
    { id: 10, min: 1, max: 35, attempts: 7, secret: 15 },
    { id: 11, min: 1, max: 40, attempts: 7, secret: 37 },
    { id: 12, min: 1, max: 40, attempts: 7, secret: 12 },
    { id: 13, min: 1, max: 45, attempts: 7, secret: 29 },
    { id: 14, min: 1, max: 45, attempts: 7, secret: 41 },
    { id: 15, min: 1, max: 50, attempts: 7, secret: 7 },
    { id: 16, min: 1, max: 50, attempts: 7, secret: 33 },
    { id: 17, min: 1, max: 55, attempts: 7, secret: 48 },
    { id: 18, min: 1, max: 55, attempts: 7, secret: 19 },
    { id: 19, min: 1, max: 60, attempts: 7, secret: 52 },
    { id: 20, min: 1, max: 60, attempts: 7, secret: 25 },
    { id: 21, min: 10, max: 70, attempts: 7, secret: 44 },
    { id: 22, min: 1, max: 65, attempts: 7, secret: 58 },
    { id: 23, min: 1, max: 65, attempts: 7, secret: 14 },
    { id: 24, min: 1, max: 70, attempts: 7, secret: 63 },
    { id: 25, min: 1, max: 70, attempts: 7, secret: 36 },
    { id: 26, min: 5, max: 75, attempts: 7, secret: 22 },
    { id: 27, min: 1, max: 75, attempts: 7, secret: 69 },
    { id: 28, min: 1, max: 75, attempts: 7, secret: 47 },
    { id: 29, min: 1, max: 80, attempts: 7, secret: 8 },
    { id: 30, min: 1, max: 80, attempts: 7, secret: 73 },
    { id: 31, min: 1, max: 80, attempts: 7, secret: 55 },
    { id: 32, min: 10, max: 90, attempts: 7, secret: 31 },
    { id: 33, min: 1, max: 85, attempts: 7, secret: 77 },
    { id: 34, min: 1, max: 85, attempts: 7, secret: 42 },
    { id: 35, min: 1, max: 90, attempts: 7, secret: 16 },
    { id: 36, min: 1, max: 90, attempts: 7, secret: 84 },
    { id: 37, min: 1, max: 90, attempts: 7, secret: 59 },
    { id: 38, min: 5, max: 95, attempts: 7, secret: 71 },
    { id: 39, min: 1, max: 95, attempts: 7, secret: 23 },
    { id: 40, min: 1, max: 95, attempts: 7, secret: 88 },
    { id: 41, min: 1, max: 100, attempts: 7, secret: 64 },
    { id: 42, min: 1, max: 100, attempts: 7, secret: 27 },
    { id: 43, min: 1, max: 100, attempts: 7, secret: 91 },
    { id: 44, min: 1, max: 100, attempts: 7, secret: 13 },
    { id: 45, min: 1, max: 100, attempts: 7, secret: 76 },
    { id: 46, min: 1, max: 100, attempts: 7, secret: 38 },
    { id: 47, min: 1, max: 100, attempts: 7, secret: 52 },
    { id: 48, min: 1, max: 100, attempts: 7, secret: 85 },
    { id: 49, min: 1, max: 100, attempts: 7, secret: 19 },
    { id: 50, min: 1, max: 100, attempts: 7, secret: 67 },
    { id: 51, min: 10, max: 110, attempts: 7, secret: 54 },
    { id: 52, min: 1, max: 105, attempts: 7, secret: 93 },
    { id: 53, min: 1, max: 105, attempts: 7, secret: 32 },
    { id: 54, min: 1, max: 110, attempts: 7, secret: 101 },
    { id: 55, min: 1, max: 110, attempts: 7, secret: 46 },
    { id: 56, min: 1, max: 110, attempts: 7, secret: 78 },
    { id: 57, min: 5, max: 115, attempts: 7, secret: 62 },
    { id: 58, min: 1, max: 115, attempts: 7, secret: 109 },
    { id: 59, min: 1, max: 115, attempts: 7, secret: 24 },
    { id: 60, min: 1, max: 120, attempts: 7, secret: 87 },
    { id: 61, min: 1, max: 120, attempts: 7, secret: 35 },
    { id: 62, min: 1, max: 120, attempts: 7, secret: 113 },
    { id: 63, min: 10, max: 125, attempts: 7, secret: 68 },
    { id: 64, min: 1, max: 125, attempts: 7, secret: 17 },
    { id: 65, min: 1, max: 125, attempts: 7, secret: 96 },
    { id: 66, min: 1, max: 130, attempts: 8, secret: 121 },
    { id: 67, min: 1, max: 130, attempts: 8, secret: 43 },
    { id: 68, min: 1, max: 130, attempts: 8, secret: 74 },
    { id: 69, min: 1, max: 135, attempts: 8, secret: 128 },
    { id: 70, min: 1, max: 135, attempts: 8, secret: 56 },
    { id: 71, min: 5, max: 140, attempts: 8, secret: 99 },
    { id: 72, min: 1, max: 140, attempts: 8, secret: 21 },
    { id: 73, min: 1, max: 140, attempts: 8, secret: 134 },
    { id: 74, min: 1, max: 145, attempts: 8, secret: 67 },
    { id: 75, min: 1, max: 145, attempts: 8, secret: 118 },
    { id: 76, min: 10, max: 150, attempts: 8, secret: 39 },
    { id: 77, min: 1, max: 150, attempts: 8, secret: 142 },
    { id: 78, min: 1, max: 150, attempts: 8, secret: 83 },
    { id: 79, min: 1, max: 155, attempts: 8, secret: 26 },
    { id: 80, min: 1, max: 155, attempts: 8, secret: 147 },
    { id: 81, min: 1, max: 160, attempts: 8, secret: 53 },
    { id: 82, min: 1, max: 160, attempts: 8, secret: 131 },
    { id: 83, min: 5, max: 165, attempts: 8, secret: 112 },
    { id: 84, min: 1, max: 165, attempts: 8, secret: 72 },
    { id: 85, min: 1, max: 170, attempts: 8, secret: 158 },
    { id: 86, min: 1, max: 170, attempts: 8, secret: 34 },
    { id: 87, min: 1, max: 175, attempts: 8, secret: 94 },
    { id: 88, min: 1, max: 175, attempts: 8, secret: 163 },
    { id: 89, min: 10, max: 180, attempts: 8, secret: 47 },
    { id: 90, min: 1, max: 180, attempts: 8, secret: 139 },
    { id: 91, min: 1, max: 185, attempts: 8, secret: 171 },
    { id: 92, min: 1, max: 185, attempts: 8, secret: 66 },
    { id: 93, min: 1, max: 190, attempts: 8, secret: 124 },
    { id: 94, min: 1, max: 190, attempts: 8, secret: 183 },
    { id: 95, min: 5, max: 195, attempts: 8, secret: 81 },
    { id: 96, min: 1, max: 195, attempts: 8, secret: 152 },
    { id: 97, min: 1, max: 200, attempts: 8, secret: 29 },
    { id: 98, min: 1, max: 200, attempts: 8, secret: 177 },
    { id: 99, min: 1, max: 200, attempts: 8, secret: 108 },
    { id: 100, min: 1, max: 200, attempts: 8, secret: 164 },
];

const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

// Endless 101+: deterministic generator. Gradually wider ranges, fair attempt budget.
function generateEndlessLevel(n) {
    const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(n));
    const tier = num - CAMPAIGN_LEVELS;
    const r = rng(num * 2654435761);
    const span = Math.min(500, 200 + Math.floor(tier * 6) + Math.floor(r() * 20));
    const offset = Math.floor(r() * Math.min(50, 5 + tier));
    const min = 1 + offset;
    const max = min + span - 1;
    // Attempts: keep fair - at least ceil(log2(span)) + 1, slowly tightening.
    const optimal = Math.ceil(Math.log2(span));
    const slack = tier < 30 ? 2 : tier < 80 ? 1 : 1;
    const attempts = Math.max(optimal + slack, 7);
    const secret = min + Math.floor(r() * span);
    return { id: num, min, max, attempts, secret, endless: true };
}

function getLevel(n) {
    const num = Math.max(1, Math.floor(n));
    if (num <= CAMPAIGN_LEVELS) return LEVEL_BY_ID[num] || LEVELS[0];
    return generateEndlessLevel(num);
}

function levelGoalText(lvl) {
    return `${lvl.min}-${lvl.max} in ${lvl.attempts} tries`;
}

function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestLevel: 0 };
}

function loadProgress() {
    try {
        for (const k of LEGACY_STORAGE_KEYS) localStorage.removeItem(k);
    } catch (_) { }
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        const unlocked = Math.max(1, Math.floor(Number(raw.unlocked) || 1));
        const bestLevel = Math.max(0, Math.floor(Number(raw.bestLevel) || 0));
        return { schema: PROGRESS_SCHEMA, unlocked, bestLevel };
    } catch (_) {
        return freshProgress();
    }
}

function saveProgress(p) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA }));
    } catch (_) { }
}

/* Attempt Counter state */
function newGame(levelDef) {
    const lvl = levelDef || { min: MIN, max: MAX, attempts: ATTEMPTS, secret: 50 };
    const min = Number.isFinite(lvl.min) ? lvl.min : MIN;
    const max = Number.isFinite(lvl.max) ? lvl.max : MAX;
    const attempts = Number.isFinite(lvl.attempts) ? lvl.attempts : ATTEMPTS;
    const secret = Number.isFinite(lvl.secret) ? lvl.secret : makeSecret(Math.random, min, max);
    return {
        min,
        max,
        attempts,
        secret,
        range: [min, max],
        tries: 0,
        history: [],
    };
}

/* apply a guess; returns { g, ev } ev.type = bad|higher|lower|correct|out */
function guess(g, n) {
    const min = Number.isFinite(g.min) ? g.min : MIN;
    const max = Number.isFinite(g.max) ? g.max : MAX;
    const attempts = Number.isFinite(g.attempts) ? g.attempts : ATTEMPTS;
    if (
        typeof n !== "number" ||
        !isFinite(n) ||
        n < min ||
        n > max ||
        Math.floor(n) !== n
    ) {
        return { g, ev: { type: "bad" } };
    }
    if (g.tries >= attempts) return { g, ev: { type: "out" } };
    const h = hintOf(g.secret, n);
    const g2 = {
        ...g,
        min,
        max,
        attempts,
        range: narrow(g.range, n, h),
        tries: g.tries + 1,
        history: g.history.concat([{ n, hint: h }]),
    };
    if (h === "correct") return { g: g2, ev: { type: "correct" } };
    if (g2.tries >= attempts) return { g: g2, ev: { type: "out" } };
    return { g: g2, ev: { type: h } };
}

const GAME_CSS = `
#number-hunt-app [hidden]{display:none!important}
#number-hunt-app.ng{--panel:#111a33;--court:#0b1020;--line:#ffffff1f;--ink:#e5e7eb;--mut:#9ca3af;--acc:#60a5fa;--warn:#fde047;--danger:#fb7185;display:flex;flex-direction:column;gap:8px;min-height:0;color:var(--ink)}
#number-hunt-app.ng *{box-sizing:border-box}
#number-hunt-app .ng-hud{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace}
#number-hunt-app .ng-chip{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:5px 9px;border:1px solid var(--line);border-radius:999px;background:var(--panel);color:var(--mut);white-space:nowrap}
#number-hunt-app .ng-chip b{color:var(--ink);font-variant-numeric:tabular-nums}
#number-hunt-app .ng-chip[data-hud="secret"]{color:#fbbf24;border-color:#f59e0b55}
#number-hunt-app .ng-chip[data-hud="status"]{max-width:210px;overflow:hidden;text-overflow:ellipsis}
#number-hunt-app .ng-chip .game-status-dot{width:7px;height:7px;border-radius:50%;background:var(--acc);flex:none}
#number-hunt-app .ng-chip.go .game-status-dot{background:#6ee7b7}
#number-hunt-app .ng-chip.over .game-status-dot{background:var(--danger)}
#number-hunt-app .ng-spacer{flex:1 1 auto}
#number-hunt-app .ng-btn{appearance:none;border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:9px;min-height:36px;padding:0 11px;font:inherit;font-size:11px;font-weight:700;letter-spacing:.04em;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none}
#number-hunt-app .ng-btn:hover:not(:disabled){border-color:var(--acc);color:var(--acc)}
#number-hunt-app .ng-btn:disabled{opacity:.4;cursor:default}
#number-hunt-app .ng-btn.acc{border-color:var(--acc);color:var(--acc)}
#number-hunt-app .ng-btn.on{border-color:var(--warn);color:var(--warn)}
#number-hunt-app .ng-icon-btn{display:inline-flex;align-items:center;gap:6px}
#number-hunt-app .ng-icon-btn svg{flex:none;display:block}
#number-hunt-app.ng.game-fill > .ng-board{position:relative;width:100%;flex:1 1 auto;min-height:320px;aspect-ratio:auto;border:1px solid var(--line);border-radius:12px;background:var(--court);overflow:hidden;padding:0;display:flex;align-items:center;justify-content:center}
#number-hunt-app .ng-wrap{width:min(100%,430px);min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px 12px;text-align:center;overflow:auto;scrollbar-width:none}
#number-hunt-app .ng-wrap::-webkit-scrollbar{display:none}
#number-hunt-app .ng-disp{font-size:clamp(40px,12vw,56px);font-weight:800;color:#fff;line-height:1.1;margin:4px 0 8px;min-height:56px;font-variant-numeric:tabular-nums}
#number-hunt-app .ng-hint{min-height:26px;display:flex;justify-content:center;align-items:center;gap:8px;font-weight:700;font-size:15px;line-height:1.4;color:#e5e7eb}
#number-hunt-app .ng-hint.up{color:#34d399}
#number-hunt-app .ng-hint.down{color:#f87171}
#number-hunt-app .ng-hint.ok{color:#34d399}
#number-hunt-app .ng-range{position:relative;height:26px;border-radius:13px;background:#ffffff14;margin:12px 0 4px;width:100%;overflow:hidden}
#number-hunt-app .ng-range i{position:absolute;top:0;bottom:0;background:linear-gradient(90deg,#0ea5e9,#22d3ee);transition:left .2s,width .2s}
#number-hunt-app .ng-range span{position:absolute;top:0;bottom:0;display:flex;align-items:center;padding:0 8px;font-size:11.5px;font-weight:700;color:#c7d2fe}
#number-hunt-app .ng-tries{display:flex;justify-content:center;gap:6px;margin:12px 0}
#number-hunt-app .ng-tries i{width:12px;height:12px;border-radius:50%;background:#ffffff1c;border:1px solid #ffffff2e}
#number-hunt-app .ng-tries i.used{background:#f59e0b;border-color:#b45309}
#number-hunt-app .ng-hist{display:flex;justify-content:center;flex-wrap:wrap;gap:6px;margin-top:8px;min-height:30px}
#number-hunt-app .ng-hist b{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:999px;background:#ffffff10;font-size:13px;color:#dbe1ea}
#number-hunt-app .ng-pad{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin-top:12px;width:100%}
#number-hunt-app .ng-key{min-height:44px;border:0;border-radius:10px;padding:0;background:#ffffff14;color:#fff;font-weight:800;font-size:16px;cursor:pointer;transition:background .15s}
#number-hunt-app .ng-key:hover{background:#ffffff24}
#number-hunt-app .ng-key:active,#number-hunt-app .ng-key.go{background:#0ea5e9}
#number-hunt-app .ng-key.wide{grid-column:span 2}
#number-hunt-app :is(button):focus-visible{outline:2px solid #7aa7ff;outline-offset:2px}
#number-hunt-app .ng-shake{animation:ng-shake .3s ease}
@keyframes ng-shake{0%,100%{transform:translateX(0)}30%{transform:translateX(-6px)}70%{transform:translateX(6px)}}
#number-hunt-app .ng-ov{position:absolute;inset:0;z-index:4;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(11,16,32,.86);backdrop-filter:blur(3px)}
#number-hunt-app .ng-card{width:min(520px,100%);max-height:100%;display:flex;flex-direction:column;gap:12px;padding:16px;border:1px solid var(--line);border-radius:12px;background:var(--panel);overflow:hidden;text-align:center}
#number-hunt-app .mgp-ov-title{margin:0;font-size:17px}
#number-hunt-app .mgp-win{color:var(--acc)}
#number-hunt-app .mgp-lose{color:var(--danger)}
#number-hunt-app .ng-sub{font-size:12px;line-height:1.55;color:var(--mut);margin:0}
#number-hunt-app .ng-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex:none;text-align:left}
#number-hunt-app .ng-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex:none;text-align:left}
#number-hunt-app .ng-cheats,#number-hunt-app .ng-help{display:grid;gap:8px;flex:1 1 auto;min-height:0;overflow:auto}
#number-hunt-app .ng-cheats{grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}
#number-hunt-app .ng-help{grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;text-align:left}
#number-hunt-app .ng-help b{display:block;margin-bottom:5px;color:var(--mut);font-size:10px;letter-spacing:.1em;text-transform:uppercase}
#number-hunt-app .ng-help ul{margin:0 0 10px;padding-left:16px;color:var(--mut);font-size:12px;line-height:1.6}
#number-hunt-app .ng-kbd{display:inline-block;padding:1px 5px;border:1px solid var(--line);border-bottom-width:2px;border-radius:5px;background:var(--court);color:var(--ink);font:inherit}
#number-hunt-app .ng-note{color:var(--mut);font-size:11px;line-height:1.5}
#number-hunt-app .ng-cheatrow{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--court);font-size:12px;text-align:left}
#number-hunt-app .ng-switch{position:relative;width:40px;height:22px;border-radius:999px;border:1px solid var(--line);background:var(--court);cursor:pointer;flex:none;padding:0}
#number-hunt-app .ng-switch:after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--mut)}
#number-hunt-app .ng-switch[aria-pressed="true"]{border-color:var(--acc);background:rgba(96,165,250,.15)}
#number-hunt-app .ng-switch[aria-pressed="true"]:after{left:20px;background:var(--acc)}
@media (prefers-reduced-motion:reduce){#number-hunt-app *{animation:none!important;transition:none!important}}
/* --- layout redesign overrides (keep last) --- */
#number-hunt-app.ng.game-fill > .ng-board{flex:1 1 auto;min-height:0;aspect-ratio:auto}
#number-hunt-app .ng-board > .gui-board-top{z-index:3}
#number-hunt-app .ng-wrap{padding:18px 12px 16px}
@media (max-width:640px){
#number-hunt-app.ng.game-fill > .ng-board:not(:has(.ng-ov:not([hidden]))){aspect-ratio:4/3;flex:0 0 auto;min-height:min(70dvh,620px)}
#number-hunt-app.ng.game-fill > .ng-board:has(.ng-ov:not([hidden])){aspect-ratio:auto;flex:0 0 auto;min-height:min(70dvh,620px)}
#number-hunt-app .ng-hud{gap:5px}
#number-hunt-app .ng-chip{padding:4px 6px;min-height:0;font-size:9px}
#number-hunt-app .ng-chip[data-hud="status"]{max-width:130px}
#number-hunt-app .ng-btn{min-height:32px;padding:5px 9px;font-size:9px}
#number-hunt-app .ng-icon-btn .ng-btn-label,#number-hunt-app .ng-spacer{display:none}
#number-hunt-app .ng-wrap{padding:10px;justify-content:flex-start;min-height:100%}
#number-hunt-app .ng-disp{font-size:clamp(36px,11vw,52px);min-height:48px}
#number-hunt-app .ng-hint{font-size:13px}
#number-hunt-app .ng-range{margin:10px 0 4px}
#number-hunt-app .ng-tries{margin:10px 0}
#number-hunt-app .ng-hist b{font-size:12px;padding:4px 8px}
#number-hunt-app .ng-pad{gap:6px;margin-top:10px}
#number-hunt-app .ng-key{font-size:15px;min-height:42px}
#number-hunt-app .ng-ov{padding:8px}
#number-hunt-app .ng-card{width:100%;height:100%;max-height:100%;padding:12px;border-radius:12px}
#number-hunt-app .ng-cheats,#number-hunt-app .ng-help{scrollbar-width:none}
#number-hunt-app .ng-cheats::-webkit-scrollbar,#number-hunt-app .ng-help::-webkit-scrollbar{display:none}
#number-hunt-app .ng-foot{position:static;margin:0;padding:10px 0 0;border-top:1px solid var(--line)}
#number-hunt-app .ng-note{display:none}
}
@media (pointer:coarse){
#number-hunt-app.ng .ng-hud .ng-btn{min-height:32px;padding:5px 9px;font-size:9px}
}
`;

export function mount(root, context) {
    const ctx = context || {};
    const onExit = typeof ctx.onExit === "function" ? ctx.onExit : function () {
        const b = typeof document !== "undefined" && document.getElementById
            ? document.getElementById("closeGameButton") : null;
        if (b && typeof b.click === "function") b.click();
    };
    ensureGameStyle(META.id, GAME_CSS);

    const app = document.createElement("div");
    app.id = "number-hunt-app";
    app.className = "game-app ng game-fill";
    root.appendChild(app);

    /* ---------- shell: HUD bar + fill-height board + overlays ---------- */
    app.innerHTML = `
<div class="ng-hud">
  <span class="ng-chip game-status" data-chip="status"><i class="game-status-dot"></i><span data-hud="status">Press Start to play</span></span>
  <span class="ng-chip">LEVEL <b data-hud="level">1</b></span>
  <span class="ng-chip">TRIES <b data-hud="tries">0</b>/<b data-hud="triesMax">${ATTEMPTS}</b></span>
  <span class="ng-chip">LEFT <b data-hud="left">${ATTEMPTS}</b></span>
  <span class="ng-chip">RANGE <b data-hud="range">${MIN}-${MAX}</b></span>
  <span class="ng-chip" data-chip="secret" hidden>SECRET <b data-hud="secret">--</b></span>
  <span class="ng-spacer"></span>
  <button class="ng-btn ng-icon-btn" type="button" data-help aria-label="How to play" title="How to play (H)">${iconSVG("helpCircle", { size: 14 })}<span class="ng-btn-label">Help</span></button>
  <button class="ng-btn ng-icon-btn" type="button" data-cheats aria-label="Cheats" title="Cheats (C)">${iconSVG("wrench", { size: 14 })}<span class="ng-btn-label">Cheats</span></button>
  <button class="ng-btn ng-icon-btn" type="button" data-pause aria-label="Pause" title="Pause (P)">${iconSVG("pause", { size: 14 })}<span class="ng-btn-label" data-label="pause">Pause</span></button>
  <button class="ng-btn ng-icon-btn" type="button" data-restart aria-label="Restart" title="Restart (R)">${iconSVG("refresh", { size: 14 })}<span class="ng-btn-label">Restart</span></button>
  <button class="ng-btn ng-icon-btn" type="button" data-exit aria-label="Exit game" title="Exit game">${iconSVG("logOut", { size: 14 })}<span class="ng-btn-label">Exit</span></button>
</div>
<section class="game-panel ng-board" data-board>
  <div class="ng-wrap" data-wrap>
    <div class="ng-disp" data-disp>--</div>
    <div class="ng-hint" data-hintline>Guess the secret number</div>
    <div class="ng-range" data-bar><i data-fill style="left:0;width:100%"></i><span data-lo style="left:6px">1</span><span data-hi style="right:6px">100</span></div>
    <div class="ng-tries" data-tries></div>
    <div class="ng-hist" data-hist></div>
    <div class="ng-pad" data-pad>
      <button class="ng-key" type="button" data-k="1">1</button><button class="ng-key" type="button" data-k="2">2</button><button class="ng-key" type="button" data-k="3">3</button>
      <button class="ng-key" type="button" data-k="4">4</button><button class="ng-key" type="button" data-k="5">5</button><button class="ng-key" type="button" data-k="6">6</button>
      <button class="ng-key" type="button" data-k="7">7</button><button class="ng-key" type="button" data-k="8">8</button><button class="ng-key" type="button" data-k="9">9</button>
      <button class="ng-key" type="button" data-k="0">0</button><button class="ng-key" type="button" data-k="del">DEL</button><button class="ng-key go" type="button" data-k="ok">OK</button>
    </div>
  </div>
  <div class="ng-ov" data-ov="start">
    <div class="ng-card">
      <div class="ng-head"><h2 class="mgp-ov-title">Number Hunt</h2><span class="ng-note" data-start-note>Level 1 &middot; 1&ndash;15</span></div>
      <p class="ng-sub" data-start-desc>I picked a secret number. Each guess tells you to go higher or lower, and the bar shows every number still possible. Clear 100 handcrafted levels, then continue into endless mode from level 101+.</p>
      <div class="ng-foot"><button class="ng-btn" type="button" data-help>How to play</button><button class="ng-btn acc" type="button" data-act="start">Start level</button></div>
    </div>
  </div>
  <div class="ng-ov" data-ov="over" hidden>
    <div class="ng-card">
      <div class="ng-head"><h2 class="mgp-ov-title" data-ov="title">Game over</h2><span class="ng-note" data-ov="note">Press R to retry</span></div>
      <p class="ng-sub" data-ov="reason"></p>
      <div class="ng-foot"><span class="ng-note">Press H to reopen the guide</span><button class="ng-btn acc" type="button" data-act="next" data-ov-action>Next level</button></div>
    </div>
  </div>
  <div class="ng-ov" data-ov="pause" hidden>
    <div class="ng-card">
      <div class="ng-head"><h3>Paused</h3></div>
      <p class="ng-sub">The game and its timers are frozen. Your guesses and the possible range are kept when you resume.</p>
      <div class="ng-foot"><span class="ng-note">Press P or Esc to resume</span><button class="ng-btn acc" type="button" data-resume>Resume</button></div>
    </div>
  </div>
  <div class="ng-ov" data-ov="cheat" hidden>
    <div class="ng-card">
      <div class="ng-head"><h3>Cheats</h3><button class="ng-btn" type="button" data-close aria-label="Close cheats">${iconSVG("x", { size: 14 })}</button></div>
      <div class="ng-cheats" data-cheatgrid></div>
      <div class="ng-cheats" data-cheatacts></div>
      <div class="ng-foot"><span class="ng-note">Toggles apply immediately</span><button class="ng-btn" type="button" data-close>Done</button></div>
    </div>
  </div>
  <div class="ng-ov" data-ov="help" hidden>
    <div class="ng-card">
      <div class="ng-head"><h3>How to play</h3><button class="ng-btn" type="button" data-help-close aria-label="Close help">${iconSVG("x", { size: 14 })}</button></div>
      <div class="ng-help">
        <div>
          <b>Desktop</b>
          <ul>
            <li>Type <span class="ng-kbd">1</span>&ndash;<span class="ng-kbd">0</span> or press the on-screen keypad, then <span class="ng-kbd">Enter</span> to submit.</li>
            <li><span class="ng-kbd">Backspace</span> deletes the last digit. Start near 50 - every hint halves the possibilities.</li>
            <li><span class="ng-kbd">H</span> help &middot; <span class="ng-kbd">C</span> cheats &middot; <span class="ng-kbd">P</span> pause &middot; <span class="ng-kbd">R</span> restart.</li>
          </ul>
          <b>Mobile</b>
          <ul>
            <li>Tap the number keys and OK. The HUD buttons handle help, cheats, pause, restart and exit.</li>
          </ul>
        </div>
        <div>
          <b>Rules</b>
          <ul>
            <li>Each level gives you a secret number range and a limited number of tries.</li>
            <li>Each wrong guess tells you whether the secret is higher or lower and shrinks the highlighted bar to the numbers still possible.</li>
            <li>Clear 100 handcrafted campaign levels. Level 101+ continues as endless generated scenarios.</li>
          </ul>
          <div class="ng-foot"><span class="ng-note">Press H to reopen this guide</span><button class="ng-btn acc" type="button" data-help-close>Got it</button></div>
        </div>
      </div>
    </div>
  </div>
</section>`;

    /* ---------------- refs ---------------- */
    const $ = (s, r) => (r || app).querySelector(s);
    const dispEl = $("[data-disp]");
    const hintEl = $("[data-hintline]");
    const fillEl = $("[data-fill]");
    const loEl = $("[data-lo]");
    const hiEl = $("[data-hi]");
    const triesEl = $("[data-tries]");
    const histEl = $("[data-hist]");
    const wrapEl = $("[data-wrap]");
    const ov = {
        start: $('[data-ov="start"]'),
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTitle = $('[data-ov="title"]');
    const ovReason = $('[data-ov="reason"]');
    const ovNote = $('[data-ov="note"]');
    const ovAction = $("[data-ov-action]");
    const startNote = $("[data-start-note]");
    const startDesc = $("[data-start-desc]");
    const cheatGrid = $("[data-cheatgrid]");
    const cheatActs = $("[data-cheatacts]");
    const hud = {
        status: $('[data-hud="status"]'),
        level: $('[data-hud="level"]'),
        tries: $('[data-hud="tries"]'),
        triesMax: $('[data-hud="triesMax"]'),
        left: $('[data-hud="left"]'),
        range: $('[data-hud="range"]'),
        secret: $('[data-hud="secret"]'),
    };
    const statusChip = $('[data-chip="status"]');
    const secretChip = $('[data-chip="secret"]');
    const pbtn = $("[data-pause]");
    const cbtn = $("[data-cheats]");
    const pauseLabel = $('[data-label="pause"]');

    const UP = iconSVG("arrowUp", { size: 16, strokeWidth: 3 });
    const DOWN = iconSVG("arrowDown", { size: 16, strokeWidth: 3 });
    const CHECK = iconSVG("check", { size: 16, strokeWidth: 3 });

    /* ---------------- state ---------------- */
    let progress = loadProgress();
    let levelNum = Math.max(1, progress.unlocked || 1);
    let currentLevel = getLevel(levelNum);
    let g = null;
    let running = false,
        wasRunning = false,
        active = false;
    let entry = "";
    let phase = "start"; /* start | play | over */
    let overReady = false,
        resultWin = false,
        nextLevelNum = 1;
    let paused = false,
        cheatsOpen = false,
        helpOpen = false;
    const cheats = { reveal: false, quickNarrow: false };
    const CHEAT_LABELS = {
        reveal: "Reveal the secret number",
        quickNarrow: "Auto-narrow range after each guess",
    };
    const CHEAT_ACTS = [
        ["hint", "Suggest a guess"],
        ["refill", "Refill tries (reset to 0)"],
    ];

    /* pausable timers: pending callbacks keep their remaining time and
       their Date.now() due-anchors are shifted on resume. */
    const timers = new Map(); /* id -> { due, ms, fn, handle } */
    let timerSeq = 0,
        pauseAt = 0,
        isFrozen = false;
    function arm(id) {
        const t = timers.get(id);
        if (!t || t.handle !== null) return;
        t.due = Date.now() + t.ms;
        t.handle = setTimeout(() => {
            timers.delete(id);
            t.handle = null;
            if (active) t.fn();
        }, t.ms);
    }
    function after(ms, fn) {
        const id = ++timerSeq;
        timers.set(id, { due: 0, ms: Math.max(0, ms), fn, handle: null });
        if (!isFrozen) arm(id);
        return id;
    }
    function clearTimers() {
        for (const t of timers.values()) {
            if (t.handle !== null) clearTimeout(t.handle);
        }
        timers.clear();
        isFrozen = false;
        pauseAt = 0;
    }
    function freezeTimers() {
        if (isFrozen) return;
        isFrozen = true;
        pauseAt = Date.now();
        for (const t of timers.values()) {
            if (t.handle !== null) {
                clearTimeout(t.handle);
                t.handle = null;
                t.ms = Math.max(0, t.due - pauseAt);
            }
        }
    }
    function resumeTimers() {
        if (!isFrozen) return;
        const shift = Date.now() - pauseAt; /* skip the paused wall-clock gap */
        isFrozen = false;
        pauseAt = 0;
        for (const [id, t] of timers) {
            t.due += shift;
            t.ms = Math.max(0, t.due - Date.now());
            arm(id);
        }
    }
    function frozen() { return helpOpen || cheatsOpen || paused; }
    function syncFreeze() {
        if (frozen()) freezeTimers();
        else resumeTimers();
    }

    // Show How to play on every game entry so players see rules first.
    helpOpen = true;

    /* ---------------- rendering ---------------- */
    function renderCheats() {
        let h = "";
        for (const k of Object.keys(cheats)) {
            const label = CHEAT_LABELS[k];
            h += '<div class="ng-cheatrow"><span>' + label + '</span><button class="ng-switch" type="button" data-cheat="' + k + '" aria-pressed="' + (cheats[k] ? "true" : "false") + '" aria-label="' + label + '"></button></div>';
        }
        cheatGrid.innerHTML = h;
        let a = "";
        for (const act of CHEAT_ACTS) {
            a += '<button class="ng-btn" type="button" data-cheatact="' + act[0] + '">' + act[1] + "</button>";
        }
        cheatActs.innerHTML = a;
    }

    function syncUI() {
        const lvl = currentLevel || getLevel(levelNum);
        const tries = g ? g.tries : 0;
        const triesMax = g ? g.attempts : lvl.attempts;
        const gMin = g ? g.min : lvl.min;
        const gMax = g ? g.max : lvl.max;
        const range = g ? g.range : [gMin, gMax];
        hud.level.textContent = lvl.id > CAMPAIGN_LEVELS ? `${lvl.id}+` : String(lvl.id);
        hud.level.title = lvl.endless ? `Endless level ${lvl.id}` : `Level ${lvl.id}/${CAMPAIGN_LEVELS}`;
        hud.tries.textContent = String(tries);
        hud.triesMax.textContent = String(triesMax);
        hud.left.textContent = String(Math.max(0, triesMax - tries));
        hud.range.textContent = range[0] + "-" + range[1];
        const span = Math.max(1, gMax - gMin);
        fillEl.style.left = ((range[0] - gMin) / span) * 100 + "%";
        fillEl.style.width = (Math.max(0, range[1] - range[0] + 1) / span) * 100 + "%";
        loEl.textContent = range[0];
        hiEl.textContent = range[1];
        let dots = "";
        for (let i = 0; i < triesMax; i++)
            dots += "<i class='" + (i < tries ? "used" : "") + "'></i>";
        triesEl.innerHTML = dots;
        histEl.innerHTML = g
            ? g.history
                .map(
                    (item) =>
                        "<b>" +
                        item.n +
                        (item.hint === "higher"
                            ? UP
                            : item.hint === "lower"
                                ? DOWN
                                : CHECK) +
                        "</b>",
                )
                .join("")
            : "";

        secretChip.hidden = !cheats.reveal;
        hud.secret.textContent = g ? String(g.secret) : "--";
        const status = paused ? "Paused" : cheatsOpen ? "Cheats open" : helpOpen ? "Guide open"
            : phase === "start" ? `Level ${lvl.id} ready`
                : phase === "over" ? (resultWin ? "Solved" : "Out of tries")
                    : "Guess the number";
        hud.status.textContent = status;
        hud.status.title = status;
        statusChip.className = "ng-chip game-status" +
            (phase === "over" ? " over" : phase === "play" ? " go" : "");

        if (startNote) startNote.textContent = `Level ${lvl.id}${lvl.endless ? " · Endless" : `/${CAMPAIGN_LEVELS}`} · ${lvl.min}–${lvl.max} · ${lvl.attempts} tries`;
        if (startDesc) startDesc.textContent = lvl.id === 1
            ? "I picked a secret number. Each guess tells you to go higher or lower, and the bar shows every number still possible. Clear 100 handcrafted levels, then continue into endless mode from level 101+."
            : `Find the secret number from ${lvl.min} to ${lvl.max} in ${lvl.attempts} tries. ${lvl.endless ? "Endless mode: scenarios keep getting harder." : `Campaign level ${lvl.id} of ${CAMPAIGN_LEVELS}.`}`;
        const startBtn = ov.start.querySelector('[data-act="start"]');
        if (startBtn) startBtn.textContent = (progress.unlocked || 1) > 1 ? `Continue level ${lvl.id}` : "Start level";

        ov.start.hidden = phase !== "start" || cheatsOpen || helpOpen || paused;
        ov.over.hidden = phase !== "over" || !overReady || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        pauseLabel.textContent = paused ? "Resume" : "Pause";
        pbtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        const pauseIcon = pbtn.querySelector("svg");
        if (pauseIcon) pauseIcon.outerHTML = iconSVG(paused ? "play" : "pause", { size: 14 });
        pbtn.disabled = phase !== "play" || !running;
        cbtn.classList.toggle("on", cheats.reveal || cheats.quickNarrow);
        renderCheats();
    }

    function setHint(text, cls) {
        hintEl.className = "ng-hint" + (cls ? " " + cls : "");
        hintEl.innerHTML = text;
    }

    /* ---------------- game flow ---------------- */
    function finish(win, reason) {
        running = false;
        phase = "over";
        resultWin = win;
        overReady = false;
        const clearedId = currentLevel ? currentLevel.id : levelNum;
        if (win) {
            progress.bestLevel = Math.max(progress.bestLevel || 0, clearedId);
            progress.unlocked = Math.max(progress.unlocked || 1, clearedId + 1);
            saveProgress(progress);
            nextLevelNum = clearedId + 1;
        } else {
            nextLevelNum = clearedId;
        }
        ovTitle.textContent = win ? "You got it!" : "Out of tries";
        ovTitle.className = "mgp-ov-title " + (win ? "mgp-win" : "mgp-lose");
        ovReason.textContent = reason;
        if (ovNote) ovNote.textContent = win ? "Press R to restart" : "Press R to retry";
        if (ovAction) {
            if (win) {
                ovAction.textContent = clearedId >= CAMPAIGN_LEVELS ? (clearedId === CAMPAIGN_LEVELS ? "Start Endless" : "Next level") : "Next level";
                ovAction.dataset.act = "next";
            } else {
                ovAction.textContent = "Retry level";
                ovAction.dataset.act = "retry";
            }
        }
        syncUI();
        after(600, () => {
            overReady = true;
            syncUI();
        });
    }

    function submit() {
        if (!running || frozen() || !entry) return;
        const n = parseInt(entry, 10);
        const res = guess(g, n);
        if (res.ev.type === "bad") {
            wrapEl.classList.remove("ng-shake");
            void wrapEl.offsetWidth;
            wrapEl.classList.add("ng-shake");
            setHint(`Pick a whole number from ${g.min} to ${g.max}`, "");
            return;
        }
        g = res.g;
        entry = "";
        dispEl.textContent = n;
        /* cheats only post-process state; the pure guess() rule is untouched */
        if (cheats.quickNarrow && g.range[0] < g.secret && g.range[1] > g.secret) {
            g.range = [
                Math.max(g.min, g.secret - 3),
                Math.min(g.max, g.secret + 3),
            ];
        }
        syncUI();
        if (res.ev.type === "correct") {
            setHint(CHECK + " " + n + " is the secret number!", "ok");
            const clearedMsg = currentLevel && currentLevel.id === CAMPAIGN_LEVELS
                ? `Level 100 cleared! Found ${g.secret} in ${g.tries} ${g.tries === 1 ? "try" : "tries"}. Endless mode unlocked from level 101+.`
                : `Found ${g.secret} in ${g.tries} ${g.tries === 1 ? "try" : "tries"}. Great narrowing!`;
            finish(true, clearedMsg);
        } else if (res.ev.type === "out") {
            const h = g.history[g.history.length - 1].hint;
            setHint(
                (h === "higher" ? UP : DOWN) + " The secret is " + h + " than " + n,
                h === "higher" ? "up" : "down",
            );
            finish(
                false,
                "The secret number was " + g.secret + ". Better first guesses narrow the range faster.",
            );
        } else {
            setHint(
                (res.ev.type === "higher" ? UP : DOWN) + " The secret is " + res.ev.type + " than " + n,
                res.ev.type === "higher" ? "up" : "down",
            );
        }
    }

    function press(k) {
        if (!running || frozen()) return;
        if (k === "ok") {
            submit();
            return;
        }
        if (k === "del") {
            entry = entry.slice(0, -1);
            dispEl.textContent = entry || "--";
            return;
        }
        if (entry.length < 3) {
            entry += k;
            dispEl.textContent = entry;
        }
    }

    function startLevel(num) {
        clearTimers();
        levelNum = Math.max(1, Math.floor(Number(num) || levelNum || 1));
        currentLevel = getLevel(levelNum);
        g = newGame(currentLevel);
        entry = "";
        running = true;
        wasRunning = true;
        phase = "play";
        overReady = false;
        resultWin = false;
        paused = false;
        cheatsOpen = false;
        helpOpen = false;
        dispEl.textContent = "--";
        setHint(`Find ${currentLevel.min}-${currentLevel.max} in ${currentLevel.attempts} tries`, "");
        syncFreeze();
        syncUI();
    }

    function startGame() { startLevel(levelNum); }

    /* ---------------- overlay toggles ---------------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncFreeze();
        syncUI();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) {
            helpOpen = false;
            paused = false;
        }
        syncFreeze();
        syncUI();
    }
    function togglePause(on) {
        if (phase !== "play" || !running) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) {
            helpOpen = false;
            cheatsOpen = false;
        }
        syncFreeze();
        syncUI();
    }
    function cheatAction(key) {
        if (!g) return;
        if (key === "hint") {
            const mid = Math.floor((g.range[0] + g.range[1]) / 2);
            setHint("Try " + mid + " - it splits the remaining range", "");
            return;
        }
        if (key === "refill" && phase === "play") {
            g.tries = 0;
            setHint("Tries refilled - keep guessing", "");
            syncUI();
        }
    }

    /* ---------------- events ---------------- */
    const onKey = (e) => {
        if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = e.target ? e.target.tagName : "";
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        const c = e.code;
        /* priority: help -> cheats -> pause/escape -> restart -> game actions */
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") {
            if (!helpOpen && !paused) toggleCheats();
            e.preventDefault();
            return;
        }
        if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault();
            return;
        }
        if (c === "KeyR") { startGame(); e.preventDefault(); return; }
        if (c === "Enter") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (phase === "start") startLevel(levelNum);
            else if (phase === "over") startLevel(nextLevelNum);
            else press("ok");
            e.preventDefault();
            return;
        }
        if (frozen()) return;
        if (/^[0-9]$/.test(e.key || "")) press(e.key);
        else if (e.key === "Backspace") {
            e.preventDefault();
            press("del");
        }
    };
    app.addEventListener("click", (e) => {
        if (!active) return;
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { startGame(); return; }
        const sw = t.closest("[data-cheat]");
        if (sw) {
            const k = sw.dataset.cheat;
            if (Object.prototype.hasOwnProperty.call(cheats, k)) {
                cheats[k] = !cheats[k];
                syncUI();
            }
            return;
        }
        const ca = t.closest("[data-cheatact]");
        if (ca) { cheatAction(ca.dataset.cheatact); return; }
        const key = t.closest("[data-k]");
        if (key) { press(key.dataset.k); return; }
        const btn = t.closest("[data-act]");
        if (btn) {
            const act = btn.dataset.act;
            if (act === "start") startLevel(levelNum);
            else if (act === "next") startLevel(nextLevelNum);
            else if (act === "retry") startLevel(nextLevelNum || levelNum);
        }
    });

    /* ---------- init ---------- */
    nextLevelNum = levelNum;
    g = newGame(currentLevel);
    syncUI();

    /* ---------- lifecycle ---------- */
    let destroyed = false;
    function destroy() {
        if (destroyed) return;
        destroyed = true;
        active = false;
        wasRunning = running;
        running = false;
        document.removeEventListener("keydown", onKey);
        clearTimers();
        removeGameStyle(META.id);
        app.remove();
    }

    active = true;
    document.addEventListener("keydown", onKey);
    if (phase === "start") helpOpen = true;
    syncFreeze();
    syncUI();

    return { destroy };
}

export const _test = {
    MIN,
    MAX,
    ATTEMPTS,
    CAMPAIGN_LEVELS,
    STORAGE_KEY,
    PROGRESS_SCHEMA,
    LEVELS,
    rng,
    makeSecret,
    hintOf,
    narrow,
    newGame,
    guess,
    getLevel,
    generateEndlessLevel,
    levelGoalText,
    freshProgress,
    loadProgress,
    saveProgress,
};
