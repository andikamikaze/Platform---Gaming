/* ==== GAME: farkle.js ==== */
/*
 * Farkle — push-your-luck dice duel (real Farkle rules).
 * Template: export META + mount(root, context).
 * Setelah menyalin file ini, jalankan: node tools/build-games-manifest.mjs
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- farkle (.fk-) ---- */
.game-app[data-fk]{color:var(--gui-ink);font:600 12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.game-app[data-fk].game-fill>.game-panel.fk-board[data-board]{position:relative;display:flex;flex:1 1 auto;min-height:0;width:100%;padding:0;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.game-app[data-fk].game-fill>.game-panel.fk-board[data-board]>.gui-board-top{z-index:3}
.game-app[data-fk].game-fill>.game-panel.fk-board[data-board]>.gui-ov{z-index:4}
.game-app[data-fk].game-fill>.game-panel.fk-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.fk-layout{display:grid;grid-template-columns:minmax(190px,248px) minmax(0,1fr);flex:1 1 auto;min-width:0;min-height:0;width:100%}
.game-app[data-fk] .fk-board[data-board]:has(.gui-board-top) .fk-layout{padding-top:56px}

/* kartu skor di sisi kiri board */
.fk-side{display:flex;flex-direction:column;gap:10px;min-width:0;min-height:0;padding:14px 12px;border-right:1px solid var(--gui-line);background:var(--gui-surface);overflow:auto}
.fk-side-head{font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--gui-accent)}
.fk-combo-list{display:flex;flex-direction:column;gap:4px}
.fk-combo{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;min-height:30px;padding:4px 6px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface-soft)}
.fk-combo-dice{display:inline-flex;align-items:center;gap:2px}
.fk-mini-die{display:block;width:16px;height:16px;flex:none}
.fk-mini-bg{fill:var(--gui-surface);stroke:var(--gui-line);stroke-width:5}
.fk-mini-pip{fill:var(--gui-ink)}
.fk-combo-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--gui-muted);font-size:11px}
.fk-combo-pts{color:var(--gui-ink);font-size:11px;font-variant-numeric:tabular-nums}
.fk-side-foot{margin-top:auto;padding-top:10px;border-top:1px solid var(--gui-line);color:var(--gui-muted);font-size:10px;line-height:1.5}

/* nampan dadu */
.fk-main{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-width:0;min-height:0;padding:clamp(12px,2vw,22px)}
.fk-tray{position:relative;display:flex;align-items:center;justify-content:center;width:100%;max-width:760px;min-height:220px;padding:clamp(18px,3vw,34px);border:1px solid var(--gui-line);border-radius:14px;background:radial-gradient(ellipse at 50% 38%,color-mix(in srgb,var(--gui-accent-soft) 55%,var(--gui-surface-soft)),var(--gui-surface-soft) 72%);box-shadow:inset 0 2px 0 color-mix(in srgb,var(--gui-surface) 70%,transparent),inset 0 -12px 24px color-mix(in srgb,var(--gui-ink) 7%,transparent)}
.fk-tray::before{content:"";position:absolute;inset:8px;border:1px solid var(--gui-line);border-radius:10px;opacity:.7;pointer-events:none}
.fk-tray::after{content:"";position:absolute;left:8%;right:8%;bottom:8px;height:1px;background:var(--gui-line);opacity:.6;pointer-events:none}
.fk-dice{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:clamp(10px,1.8vw,20px);width:100%;max-width:640px;perspective:800px}
.fk-die{--fk-tilt:rotateX(9deg) rotateZ(-3deg);position:relative;flex:none;width:clamp(52px,7.5vw,76px);height:clamp(56px,8vw,82px);padding:0;border:0;background:none;color:var(--gui-ink);cursor:pointer;transform:var(--fk-tilt);transform-style:preserve-3d;touch-action:manipulation;transition:transform .16s ease,filter .16s ease,opacity .16s ease}
.fk-die svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 7px 5px color-mix(in srgb,var(--gui-ink) 24%,transparent))}
.fk-die-side{fill:color-mix(in srgb,var(--gui-ink) 20%,var(--gui-surface))}
.fk-die-bg{fill:var(--gui-surface);stroke:var(--gui-line);stroke-width:2;transition:fill .15s ease,stroke .15s ease}
.fk-pip{fill:var(--gui-ink);transition:fill .15s ease}
.fk-die:not(.locked):hover{transform:var(--fk-tilt) translateY(-4px)}
.fk-die:not(.locked):hover .fk-die-bg{stroke:var(--gui-accent)}
.fk-die.sel{transform:var(--fk-tilt) translateY(-7px) scale(1.04)}
.fk-die.sel svg{filter:drop-shadow(0 10px 8px color-mix(in srgb,var(--gui-accent) 40%,transparent))}
.fk-die.sel .fk-die-bg{fill:var(--gui-accent-soft);stroke:var(--gui-accent);stroke-width:3}
.fk-die.sel .fk-pip{fill:var(--gui-accent)}
.fk-die.ghost .fk-die-bg{fill:none;stroke:var(--gui-line);stroke-dasharray:5 6}
.fk-die.ghost .fk-die-side{opacity:0}
.fk-die.ghost svg{filter:none;opacity:.7}
.fk-die.off{opacity:.2;filter:grayscale(1);pointer-events:none}
.fk-die.locked{cursor:default}
.fk-die.dead .fk-die-bg{fill:color-mix(in srgb,var(--gui-red) 12%,var(--gui-surface));stroke:var(--gui-red)}
.fk-die.dead .fk-pip{fill:var(--gui-red)}
.fk-die.spent{opacity:.55}
.fk-die.rolling{animation:fkRoll .46s ease-in-out}
@keyframes fkRoll{0%{transform:rotateX(9deg) rotateZ(-3deg) translateY(0)}25%{transform:rotateX(9deg) rotateZ(-11deg) translateY(-9px)}50%{transform:rotateX(9deg) rotateZ(4deg) translateY(-2px)}75%{transform:rotateX(9deg) rotateZ(-7deg) translateY(-7px)}100%{transform:rotateX(9deg) rotateZ(-3deg) translateY(0)}}
.fk-die.nope{animation:fkNope .38s ease-out}
@keyframes fkNope{0%,100%{transform:var(--fk-tilt) translateX(0)}25%{transform:var(--fk-tilt) translateX(-5px)}50%{transform:var(--fk-tilt) translateX(5px)}75%{transform:var(--fk-tilt) translateX(-3px)}}
.fk-note{max-width:min(100%,640px);min-height:1.5em;text-align:center;color:var(--gui-muted);font-size:clamp(11px,1.6vw,13px);letter-spacing:.03em}
.fk-result{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}
.fk-result b{font-size:clamp(22px,4vw,34px);font-weight:800;line-height:1.1}
.fk-result span{color:var(--gui-muted);font-size:12px;font-variant-numeric:tabular-nums}
.fk-result.win b{color:var(--gui-green)}
.fk-result.lose b{color:var(--gui-red)}
.fk-result.draw b{color:var(--gui-amber)}
@media (max-width:640px){
.fk-layout{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);overflow:auto}
.game-app[data-fk] .fk-board[data-board]:has(.gui-board-top) .fk-layout{padding-top:72px}
.fk-side{max-height:228px;padding:10px;border-right:0;border-bottom:1px solid var(--gui-line)}
.fk-combo-list{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.fk-combo{min-height:24px;padding:3px 5px}
.fk-combo-label{font-size:10px}
.fk-combo-pts{font-size:10px}
.fk-main{justify-content:flex-start;padding:12px 8px}
.fk-tray{min-height:160px;padding:16px 10px}
.fk-dice{gap:6px}
.fk-die{width:clamp(44px,13vw,58px);height:clamp(48px,14vw,62px)}
}
@media (prefers-reduced-motion:reduce){.fk-die,.fk-die-bg,.fk-pip{transition:none}.fk-die.rolling,.fk-die.nope{animation:none}}
`;


export const META = {
    id: "farkle", // harus sama dengan nama file (tanpa .js)
    name: "Farkle",
    category: "casino",
    catLabel: "Casino",
    desc: "Push-your-luck dice duel. Bank combos, dodge farkles, race to 10,000.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="21" width="20" height="20" rx="5"/><circle cx="10" cy="28" r="1.7" fill="currentColor" stroke="none"/><circle cx="16" cy="34" r="1.7" fill="currentColor" stroke="none"/><rect x="27" y="3" width="18" height="18" rx="5"/><circle cx="33.5" cy="9.5" r="1.7" fill="currentColor" stroke="none"/><circle cx="36" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="38.5" cy="14.5" r="1.7" fill="currentColor" stroke="none"/><path d="M41 44V27M35 33l6-6 6 6"/></svg>',
    bg: ["#c7d2fe", "#6366f1"],
};

/* ================= campaign + pure rules ================= */

const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "farkleCampaign_v1";
const PROGRESS_SCHEMA = 1;
const DEFAULT_TARGET = 10000;  // classic Farkle target (fallback)
const DEFAULT_FARKLE_LIMIT = 3;        // three consecutive farkles...
const DEFAULT_FARKLE_PENALTY = 1000;   // ...cost 1000 points
const STRAIGHT_PTS = 1500;
const PAIRS_PTS = 1500;
const TWO_TRIPLETS_PTS = 2500;

function mulberry32(seed) {
    let t = (seed >>> 0) || 1;
    return function () {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
function makeRng(seed) {
    const rand = mulberry32(seed);
    return {
        next() { return rand(); },
        int(n) { return (rand() * n) | 0; },
        pick(arr) { return arr[(rand() * arr.length) | 0]; },
    };
}

﻿const LEVELS = [
  { id:1, name:"Warmup Toss", target:1500, startP:0, startR:0, maxTurns:0, seed:2654435761, farkleLimit:3, farklePenalty:1000, ai:0.3 },
  { id:2, name:"Lucky Pair", target:1800, startP:0, startR:0, maxTurns:0, seed:1013904226, farkleLimit:3, farklePenalty:1000, ai:0.32 },
  { id:3, name:"First Bank", target:2000, startP:0, startR:0, maxTurns:0, seed:3668339987, farkleLimit:3, farklePenalty:1000, ai:0.33 },
  { id:4, name:"Dice Diner", target:2200, startP:0, startR:0, maxTurns:0, seed:2027808452, farkleLimit:3, farklePenalty:1000, ai:0.34 },
  { id:5, name:"Corner Bet", target:2500, startP:0, startR:0, maxTurns:0, seed:387276917, farkleLimit:3, farklePenalty:1000, ai:0.35 },
  { id:6, name:"Quick Pot", target:1900, startP:0, startR:0, maxTurns:78, seed:3041712678, farkleLimit:3, farklePenalty:1000, ai:0.38 },
  { id:7, name:"Safe Streak", target:2050, startP:0, startR:0, maxTurns:78, seed:1401181143, farkleLimit:3, farklePenalty:1000, ai:0.38 },
  { id:8, name:"Double Dare", target:2150, startP:0, startR:0, maxTurns:78, seed:4055616904, farkleLimit:3, farklePenalty:1000, ai:0.39 },
  { id:9, name:"Turn Tide", target:2300, startP:0, startR:0, maxTurns:77, seed:2415085369, farkleLimit:3, farklePenalty:1000, ai:0.39 },
  { id:10, name:"Opening Roll", target:3000, startP:0, startR:200, maxTurns:77, seed:774553834, farkleLimit:3, farklePenalty:1000, ai:0.38 },
  { id:11, name:"Coin Chase", target:2500, startP:0, startR:0, maxTurns:77, seed:3428989595, farkleLimit:3, farklePenalty:1000, ai:0.4 },
  { id:12, name:"Chip Stack", target:2650, startP:0, startR:0, maxTurns:77, seed:1788458060, farkleLimit:3, farklePenalty:1000, ai:0.4 },
  { id:13, name:"Small Pot", target:2750, startP:0, startR:0, maxTurns:76, seed:147926525, farkleLimit:3, farklePenalty:1000, ai:0.41 },
  { id:14, name:"Steady Hand", target:2900, startP:0, startR:0, maxTurns:76, seed:2802362286, farkleLimit:3, farklePenalty:1000, ai:0.41 },
  { id:15, name:"Bank Run", target:3000, startP:0, startR:0, maxTurns:76, seed:1161830751, farkleLimit:3, farklePenalty:1000, ai:0.42 },
  { id:16, name:"Risky Roll", target:3100, startP:0, startR:0, maxTurns:66, seed:3816266512, farkleLimit:3, farklePenalty:1000, ai:0.42 },
  { id:17, name:"Hot Streak", target:3250, startP:0, startR:0, maxTurns:65, seed:2175734977, farkleLimit:3, farklePenalty:1000, ai:0.43 },
  { id:18, name:"Side Bet", target:3350, startP:0, startR:0, maxTurns:65, seed:535203442, farkleLimit:3, farklePenalty:1000, ai:0.43 },
  { id:19, name:"Table Heat", target:3500, startP:0, startR:0, maxTurns:65, seed:3189639203, farkleLimit:3, farklePenalty:1000, ai:0.44 },
  { id:20, name:"Lucky Seven", target:4200, startP:0, startR:400, maxTurns:55, seed:1549107668, farkleLimit:3, farklePenalty:1000, ai:0.42 },
  { id:21, name:"Silver Pot", target:3700, startP:0, startR:0, maxTurns:64, seed:4203543429, farkleLimit:3, farklePenalty:1000, ai:0.44 },
  { id:22, name:"Gold Pot", target:3850, startP:0, startR:0, maxTurns:64, seed:2563011894, farkleLimit:3, farklePenalty:1000, ai:0.45 },
  { id:23, name:"Fast Track", target:3950, startP:0, startR:0, maxTurns:64, seed:922480359, farkleLimit:3, farklePenalty:1000, ai:0.45 },
  { id:24, name:"Pressure Pot", target:4100, startP:0, startR:0, maxTurns:63, seed:3576916120, farkleLimit:3, farklePenalty:1000, ai:0.46 },
  { id:25, name:"Combo Hunt", target:5000, startP:0, startR:0, maxTurns:50, seed:1936384585, farkleLimit:3, farklePenalty:1000, ai:0.45 },
  { id:26, name:"Smart Bank", target:4300, startP:0, startR:0, maxTurns:63, seed:295853050, farkleLimit:3, farklePenalty:1000, ai:0.47 },
  { id:27, name:"Narrow Edge", target:4450, startP:0, startR:0, maxTurns:62, seed:2950288811, farkleLimit:3, farklePenalty:1000, ai:0.47 },
  { id:28, name:"Comeback", target:4550, startP:0, startR:0, maxTurns:62, seed:1309757276, farkleLimit:3, farklePenalty:1000, ai:0.48 },
  { id:29, name:"Rival Pace", target:4700, startP:0, startR:0, maxTurns:62, seed:3964193037, farkleLimit:3, farklePenalty:1000, ai:0.48 },
  { id:30, name:"Midway Push", target:5500, startP:0, startR:500, maxTurns:48, seed:2323661502, farkleLimit:3, farklePenalty:1000, ai:0.47 },
  { id:31, name:"High Table", target:4900, startP:0, startR:0, maxTurns:61, seed:683129967, farkleLimit:3, farklePenalty:1000, ai:0.49 },
  { id:32, name:"Dice Storm", target:5050, startP:0, startR:0, maxTurns:61, seed:3337565728, farkleLimit:3, farklePenalty:1000, ai:0.49 },
  { id:33, name:"Bold Bank", target:6000, startP:0, startR:600, maxTurns:46, seed:1697034193, farkleLimit:3, farklePenalty:1000, ai:0.5 },
  { id:34, name:"Tight Turn", target:5300, startP:0, startR:0, maxTurns:60, seed:56502658, farkleLimit:3, farklePenalty:1000, ai:0.5 },
  { id:35, name:"Risk Window", target:5400, startP:0, startR:0, maxTurns:60, seed:2710938419, farkleLimit:3, farklePenalty:1000, ai:0.51 },
  { id:36, name:"Score Chase", target:5500, startP:0, startR:0, maxTurns:60, seed:1070406884, farkleLimit:3, farklePenalty:1000, ai:0.51 },
  { id:37, name:"Momentum", target:5650, startP:0, startR:0, maxTurns:60, seed:3724842645, farkleLimit:3, farklePenalty:1000, ai:0.52 },
  { id:38, name:"Counter Roll", target:5750, startP:0, startR:0, maxTurns:59, seed:2084311110, farkleLimit:3, farklePenalty:1000, ai:0.52 },
  { id:39, name:"Big Pot", target:5900, startP:0, startR:0, maxTurns:59, seed:443779575, farkleLimit:3, farklePenalty:1000, ai:0.53 },
  { id:40, name:"Break Point", target:6500, startP:0, startR:0, maxTurns:44, seed:3098215336, farkleLimit:3, farklePenalty:1000, ai:0.52 },
  { id:41, name:"Hot Table", target:6100, startP:0, startR:0, maxTurns:59, seed:1457683801, farkleLimit:3, farklePenalty:1000, ai:0.53 },
  { id:42, name:"Sharp Edge", target:6250, startP:0, startR:0, maxTurns:58, seed:4112119562, farkleLimit:3, farklePenalty:1000, ai:0.54 },
  { id:43, name:"Deep Stack", target:6350, startP:0, startR:0, maxTurns:58, seed:2471588027, farkleLimit:3, farklePenalty:1000, ai:0.54 },
  { id:44, name:"Last Push", target:6500, startP:0, startR:0, maxTurns:58, seed:831056492, farkleLimit:3, farklePenalty:1000, ai:0.55 },
  { id:45, name:"Farkle Fear", target:6600, startP:0, startR:0, maxTurns:57, seed:3485492253, farkleLimit:3, farklePenalty:1000, ai:0.55 },
  { id:46, name:"Power Turn", target:6700, startP:0, startR:0, maxTurns:57, seed:1844960718, farkleLimit:3, farklePenalty:1000, ai:0.56 },
  { id:47, name:"Grand Pot", target:6850, startP:0, startR:0, maxTurns:57, seed:204429183, farkleLimit:3, farklePenalty:1000, ai:0.56 },
  { id:48, name:"Clutch Roll", target:6950, startP:0, startR:0, maxTurns:57, seed:2858864944, farkleLimit:3, farklePenalty:1000, ai:0.57 },
  { id:49, name:"Rival Surge", target:7100, startP:0, startR:0, maxTurns:56, seed:1218333409, farkleLimit:3, farklePenalty:1000, ai:0.57 },
  { id:50, name:"Halfway Crown", target:7500, startP:0, startR:800, maxTurns:40, seed:3872769170, farkleLimit:3, farklePenalty:1000, ai:0.55 },
  { id:51, name:"Elite Table", target:7350, startP:0, startR:0, maxTurns:56, seed:2232237635, farkleLimit:3, farklePenalty:1000, ai:0.58 },
  { id:52, name:"High Roller", target:7500, startP:0, startR:0, maxTurns:55, seed:591706100, farkleLimit:3, farklePenalty:1000, ai:0.58 },
  { id:53, name:"Dice Master", target:7600, startP:0, startR:0, maxTurns:55, seed:3246141861, farkleLimit:3, farklePenalty:1000, ai:0.59 },
  { id:54, name:"Tension", target:7750, startP:0, startR:0, maxTurns:55, seed:1605610326, farkleLimit:3, farklePenalty:1000, ai:0.59 },
  { id:55, name:"Nerve Test", target:7900, startP:0, startR:0, maxTurns:55, seed:4260046087, farkleLimit:3, farklePenalty:1000, ai:0.6 },
  { id:56, name:"Fast Finish", target:8050, startP:0, startR:0, maxTurns:54, seed:2619514552, farkleLimit:3, farklePenalty:1000, ai:0.6 },
  { id:57, name:"Calculated", target:8150, startP:0, startR:0, maxTurns:54, seed:978983017, farkleLimit:3, farklePenalty:1000, ai:0.61 },
  { id:58, name:"Brink", target:8300, startP:0, startR:0, maxTurns:54, seed:3633418778, farkleLimit:3, farklePenalty:1000, ai:0.61 },
  { id:59, name:"Heavy Pot", target:8450, startP:0, startR:0, maxTurns:53, seed:1992887243, farkleLimit:3, farklePenalty:1000, ai:0.62 },
  { id:60, name:"Final Push", target:8500, startP:0, startR:900, maxTurns:38, seed:352355708, farkleLimit:3, farklePenalty:1000, ai:0.58 },
  { id:61, name:"Champion Heat", target:8700, startP:0, startR:0, maxTurns:53, seed:3006791469, farkleLimit:3, farklePenalty:1000, ai:0.62 },
  { id:62, name:"Master Roll", target:8850, startP:0, startR:0, maxTurns:53, seed:1366259934, farkleLimit:3, farklePenalty:1000, ai:0.63 },
  { id:63, name:"Iron Nerve", target:9000, startP:0, startR:0, maxTurns:52, seed:4020695695, farkleLimit:3, farklePenalty:1000, ai:0.63 },
  { id:64, name:"Big League", target:9150, startP:0, startR:0, maxTurns:52, seed:2380164160, farkleLimit:3, farklePenalty:1000, ai:0.64 },
  { id:65, name:"Risk Master", target:9250, startP:0, startR:0, maxTurns:52, seed:739632625, farkleLimit:3, farklePenalty:1000, ai:0.64 },
  { id:66, name:"Crown Chase", target:9000, startP:200, startR:1200, maxTurns:36, seed:3394068386, farkleLimit:3, farklePenalty:1000, ai:0.65 },
  { id:67, name:"High Stakes", target:9550, startP:0, startR:0, maxTurns:51, seed:1753536851, farkleLimit:3, farklePenalty:1000, ai:0.65 },
  { id:68, name:"Grand Duel", target:9700, startP:0, startR:0, maxTurns:51, seed:113005316, farkleLimit:3, farklePenalty:1000, ai:0.66 },
  { id:69, name:"Pressure Peak", target:9800, startP:0, startR:0, maxTurns:51, seed:2767441077, farkleLimit:3, farklePenalty:1000, ai:0.66 },
  { id:70, name:"Legend Gate", target:9500, startP:0, startR:1000, maxTurns:36, seed:1126909542, farkleLimit:3, farklePenalty:1000, ai:0.62 },
  { id:71, name:"Ace Table", target:10100, startP:0, startR:0, maxTurns:50, seed:3781345303, farkleLimit:3, farklePenalty:1000, ai:0.67 },
  { id:72, name:"Royal Roll", target:10250, startP:0, startR:0, maxTurns:49, seed:2140813768, farkleLimit:3, farklePenalty:1000, ai:0.67 },
  { id:73, name:"Diamond Pot", target:10350, startP:0, startR:0, maxTurns:49, seed:500282233, farkleLimit:3, farklePenalty:1000, ai:0.68 },
  { id:74, name:"Supreme Toss", target:10500, startP:0, startR:0, maxTurns:48, seed:3154717994, farkleLimit:3, farklePenalty:1000, ai:0.68 },
  { id:75, name:"Final Heat", target:10000, startP:300, startR:1200, maxTurns:34, seed:1514186459, farkleLimit:3, farklePenalty:1000, ai:0.64 },
  { id:76, name:"Master Duel", target:10800, startP:0, startR:0, maxTurns:47, seed:4168622220, farkleLimit:3, farklePenalty:1000, ai:0.69 },
  { id:77, name:"Grandmaster", target:10950, startP:0, startR:0, maxTurns:46, seed:2528090685, farkleLimit:3, farklePenalty:1000, ai:0.7 },
  { id:78, name:"Mythic Roll", target:11050, startP:0, startR:0, maxTurns:46, seed:887559150, farkleLimit:3, farklePenalty:1000, ai:0.7 },
  { id:79, name:"Titan Table", target:11200, startP:0, startR:0, maxTurns:45, seed:3541994911, farkleLimit:3, farklePenalty:1000, ai:0.71 },
  { id:80, name:"Oracle Dice", target:10500, startP:300, startR:1000, maxTurns:34, seed:1901463376, farkleLimit:3, farklePenalty:1000, ai:0.66 },
  { id:81, name:"Immortal Pot", target:11500, startP:350, startR:900, maxTurns:44, seed:260931841, farkleLimit:3, farklePenalty:1000, ai:0.71 },
  { id:82, name:"Apex Roll", target:11600, startP:350, startR:950, maxTurns:43, seed:2915367602, farkleLimit:3, farklePenalty:1000, ai:0.72 },
  { id:83, name:"Cosmic Bet", target:11750, startP:350, startR:950, maxTurns:43, seed:1274836067, farkleLimit:3, farklePenalty:1000, ai:0.72 },
  { id:84, name:"Nebula Pot", target:11900, startP:350, startR:950, maxTurns:42, seed:3929271828, farkleLimit:3, farklePenalty:1000, ai:0.73 },
  { id:85, name:"Stellar Chase", target:11000, startP:400, startR:1200, maxTurns:32, seed:2288740293, farkleLimit:3, farklePenalty:1200, ai:0.68 },
  { id:86, name:"Omega Roll", target:12150, startP:350, startR:950, maxTurns:41, seed:648208758, farkleLimit:3, farklePenalty:1200, ai:0.74 },
  { id:87, name:"Infinity Push", target:12300, startP:350, startR:1000, maxTurns:41, seed:3302644519, farkleLimit:3, farklePenalty:1200, ai:0.74 },
  { id:88, name:"Last Stand", target:12450, startP:350, startR:1000, maxTurns:40, seed:1662112984, farkleLimit:3, farklePenalty:1200, ai:0.75 },
  { id:89, name:"Final Vault", target:12600, startP:400, startR:1000, maxTurns:39, seed:21581449, farkleLimit:3, farklePenalty:1200, ai:0.75 },
  { id:90, name:"Century Sprint", target:12000, startP:500, startR:1500, maxTurns:30, seed:2676017210, farkleLimit:3, farklePenalty:1200, ai:0.7 },
  { id:91, name:"Miracle Turn", target:12850, startP:400, startR:1050, maxTurns:38, seed:1035485675, farkleLimit:3, farklePenalty:1200, ai:0.76 },
  { id:92, name:"Perfect Bank", target:13000, startP:400, startR:1050, maxTurns:38, seed:3689921436, farkleLimit:3, farklePenalty:1200, ai:0.76 },
  { id:93, name:"Grand Finale", target:13150, startP:400, startR:1050, maxTurns:37, seed:2049389901, farkleLimit:3, farklePenalty:1200, ai:0.77 },
  { id:94, name:"Legends End", target:13250, startP:400, startR:1050, maxTurns:36, seed:408858366, farkleLimit:3, farklePenalty:1200, ai:0.77 },
  { id:95, name:"Final Boss", target:13000, startP:500, startR:1500, maxTurns:30, seed:3063294127, farkleLimit:3, farklePenalty:1200, ai:0.74 },
  { id:96, name:"All or Nothing", target:13550, startP:400, startR:1100, maxTurns:35, seed:1422762592, farkleLimit:3, farklePenalty:1200, ai:0.78 },
  { id:97, name:"Champion Crown", target:13700, startP:400, startR:1100, maxTurns:35, seed:4077198353, farkleLimit:3, farklePenalty:1200, ai:0.79 },
  { id:98, name:"Farkle Emperor", target:13800, startP:400, startR:1100, maxTurns:34, seed:2436666818, farkleLimit:3, farklePenalty:1200, ai:0.79 },
  { id:99, name:"Thousand Suns", target:14500, startP:0, startR:1000, maxTurns:36, seed:796135283, farkleLimit:3, farklePenalty:1200, ai:0.78 },
  { id:100, name:"Destiny Roll", target:15000, startP:0, startR:0, maxTurns:40, seed:3450571044, farkleLimit:3, farklePenalty:1500, ai:0.8 }
];

const ENDLESS_NAMES = [
    "Endless Vault", "Endless Blaze", "Endless Surge", "Endless Crown", "Endless Orbit",
    "Endless Storm", "Endless Mirage", "Endless Forge", "Endless Apex", "Endless Horizon",
];

function generateEndlessLevel(levelNum) {
    const n = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
    const tier = n - CAMPAIGN_LEVELS;
    const seed = ((n * 1103515245 + 12345) >>> 0);
    const rng = mulberry32(seed ^ 0x9E3779B9);
    const name = ENDLESS_NAMES[(tier - 1) % ENDLESS_NAMES.length] + " " + tier;
    const target = Math.round((15000 + tier * 350 + Math.min(tier, 40) * 50) / 50) * 50;
    const maxTurns = Math.max(24, 42 - Math.floor(tier / 3));
    const startR = Math.round((Math.min(2500, 800 + tier * 60)) / 50) * 50;
    const startP = Math.round((Math.min(1200, Math.floor(tier / 2) * 50)) / 50) * 50;
    const farklePenalty = tier >= 20 ? 1500 : 1200;
    const farkleLimit = 3;
    const ai = +(Math.min(0.88, 0.72 + tier * 0.003)).toFixed(2);
    // small deterministic spice: occasionally tighten/loosen turns slightly
    const turnJitter = ((rng() * 5) | 0) - 2; // -2..2
    return { id: n, name, target, startP, startR, maxTurns: Math.max(20, maxTurns + turnJitter), seed, farkleLimit, farklePenalty, ai, endless: true };
}

function getLevelDef(levelNum) {
    const n = Math.max(1, levelNum | 0);
    if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1];
    return generateEndlessLevel(n);
}

function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
        if (raw && raw.schema === PROGRESS_SCHEMA) {
            return {
                schema: PROGRESS_SCHEMA,
                maxUnlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 999, raw.maxUnlocked | 0 || 1)),
                bestLevel: Math.max(0, raw.bestLevel | 0),
            };
        }
    } catch (_) { /* ignore */ }
    return { schema: PROGRESS_SCHEMA, maxUnlocked: 1, bestLevel: 0 };
}
function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch (_) { /* ignore */ }
}
function clearLegacyProgress() {
    // Versioned key (farkleCampaign_v1) isolates new campaign; remove known legacy keys if any appear later.
    // Farkle previously had no progress key; this is a safe no-op placeholder for explicit reset policy.
}

/* chance a fresh roll of n dice has no scoring combo */
const FARKLE_RISK = { 1: 0.67, 2: 0.44, 3: 0.28, 4: 0.13, 5: 0.08, 6: 0.02 };

/* pip layout on a 60x60 die face */
const PIP = {
    0: [],
    1: [[30, 30]],
    2: [[20, 20], [40, 40]],
    3: [[20, 20], [30, 30], [40, 40]],
    4: [[20, 20], [40, 20], [20, 40], [40, 40]],
    5: [[20, 20], [40, 20], [30, 30], [20, 40], [40, 40]],
    6: [[20, 20], [40, 20], [20, 30], [40, 30], [20, 40], [40, 40]],
};

/* ringkasan skor di panel samping board (sumber aturan tetap kode di atas) */
const COMBOS = [
    { faces: [1], label: "Single 1", pts: "100" },
    { faces: [5], label: "Single 5", pts: "50" },
    { faces: [1, 1, 1], label: "Three 1s", pts: "1,000" },
    { faces: [2, 2, 2], label: "Three 2s", pts: "200" },
    { faces: [3, 3, 3], label: "Three 3s", pts: "300" },
    { faces: [4, 4, 4], label: "Three 4s", pts: "400" },
    { faces: [5, 5, 5], label: "Three 5s", pts: "500" },
    { faces: [6, 6, 6], label: "Three 6s", pts: "600" },
    { faces: [1, 2, 3], label: "Straight", pts: "1,500" },
    { faces: [2, 2, 3], label: "3 pairs", pts: "1,500" },
    { faces: [1, 1, 6], label: "2 triplets", pts: "2,500" },
];

/* mini die untuk kartu skor — dibuat lewat mk(), bukan string HTML */
function appendMiniDie(mk, parent, face) {
    const svg = mk("svg", { viewBox: "0 0 60 60", class: "fk-mini-die", "aria-hidden": "true" }, parent);
    mk("rect", { class: "fk-mini-bg", x: 3, y: 3, width: 54, height: 54, rx: 12 }, svg);
    const g = mk("g", { class: "fk-mini-pips" }, svg);
    (PIP[face] || []).forEach((p) =>
        mk("circle", { class: "fk-mini-pip", cx: p[0], cy: p[1], r: 6 }, g));
}

function rollDice(n, rng) {
    const a = [];
    for (let i = 0; i < n; i++) a.push(1 + (rng ? rng.int(6) : ((Math.random() * 6) | 0)));
    return a;
}

function tally(dice) {
    const c = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < dice.length; i++) {
        const v = dice[i];
        if (v < 1 || v > 6) return null;
        c[v] += 1;
    }
    return c;
}

const tripleVal = (n) => (n === 1 ? 1000 : n * 100);
const oakMult = (k) => Math.pow(2, k - 3); // 4-kind x2, 5-kind x4, 6-kind x8

/* best score using EVERY die in counts c; -1 if they cannot all score */
const memo = new Map();
function bestScore(c) {
    const key = c.join("");
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let total = 0;
    for (let n = 1; n <= 6; n++) total += c[n];
    let best = -1;
    if (total === 0) {
        best = 0;
    } else {
        if (c[1] > 0) {
            c[1] -= 1;
            const s = bestScore(c);
            c[1] += 1;
            if (s >= 0 && 100 + s > best) best = 100 + s;
        }
        if (c[5] > 0) {
            c[5] -= 1;
            const s = bestScore(c);
            c[5] += 1;
            if (s >= 0 && 50 + s > best) best = 50 + s;
        }
        for (let n = 1; n <= 6; n++) {
            if (c[n] < 3) continue;
            for (let k = 3; k <= c[n]; k++) {
                c[n] -= k;
                const s = bestScore(c);
                c[n] += k;
                if (s >= 0) {
                    const p = tripleVal(n) * oakMult(k) + s;
                    if (p > best) best = p;
                }
            }
        }
        if (total === 6) {
            let straight = true, allPairs = true, trips = 0;
            for (let n = 1; n <= 6; n++) {
                if (c[n] !== 1) straight = false;
                if (c[n] % 2 !== 0) allPairs = false;
                if (c[n] === 3) trips += 1;
            }
            if (straight && best < STRAIGHT_PTS) best = STRAIGHT_PTS;
            if (allPairs && best < PAIRS_PTS) best = PAIRS_PTS; // incl. 4-of-a-kind + pair
            if (trips === 2 && best < TWO_TRIPLETS_PTS) best = TWO_TRIPLETS_PTS;
        }
    }
    memo.set(key, best);
    return best;
}

/* points for the selected subset; 0 when the selection is not valid */
function selectionScore(dice, sel) {
    if (!dice || !sel || sel.length === 0) return 0;
    if (!tally(dice)) return 0;
    const sc = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < sel.length; i++) {
        const idx = sel[i];
        if (idx < 0 || idx >= dice.length) return 0;
        sc[dice[idx]] += 1;
    }
    const s = bestScore(sc);
    return s > 0 ? s : 0;
}

/* any scoring die or combo present? (farkle detection) */
function hasAnyScore(dice) {
    const c = tally(dice);
    if (!c) return false;
    if (c[1] > 0 || c[5] > 0) return true;
    for (let n = 1; n <= 6; n++) if (c[n] >= 3) return true;
    if (dice.length === 6) {
        let straight = true, allPairs = true;
        for (let n = 1; n <= 6; n++) {
            if (c[n] !== 1) straight = false;
            if (c[n] % 2 !== 0) allPairs = false;
        }
        if (straight || allPairs) return true;
    }
    return false;
}

/* cheat: a roll that is guaranteed to contain something scoring */
function luckyRoll(n, rng) {
    let d = rollDice(n, rng);
    for (let i = 0; i < 80 && !hasAnyScore(d); i++) d = rollDice(n, rng);
    return d;
}

/* dice the bot sets aside: one clean combo, else combos + all 1s and 5s */
function aiKeepDice(dice) {
    const all = dice.map((v, i) => i);
    if (selectionScore(dice, all) >= 300) return all;
    const c = tally(dice);
    const keep = [];
    for (let n = 1; n <= 6; n++) {
        if (c[n] >= 3)
            for (let i = 0; i < dice.length; i++)
                if (dice[i] === n) keep.push(i);
    }
    for (let i = 0; i < dice.length; i++) {
        if ((dice[i] === 1 || dice[i] === 5) && keep.indexOf(i) < 0) keep.push(i);
    }
    return keep.sort((a, b) => a - b);
}

/* bot decision: bank the turn pot or roll again */
function botPlan(st) {
    const me = st.turn, opp = 1 - me;
    const tp = st.turnPts, n = st.dice.length;
    const target = st.target || DEFAULT_TARGET;
    const ai = typeof st.ai === "number" ? st.ai : 0.5;
    if (st.totals[me] + tp >= target) return "bank";
    if (st.targetBy === opp) {
        /* final turn: nothing to lose, must overtake the leader */
        return st.totals[me] + tp > st.totals[opp] ? "bank" : "roll";
    }
    // turn-limit pressure: if turns are low, play more aggressively when behind
    const _turnsLeft = (st.maxTurns > 0) ? Math.max(0, st.maxTurns - (st.turnsUsed | 0)) : null;
    if (_turnsLeft != null && _turnsLeft <= 4) {
        const behind = st.totals[opp] - (st.totals[me] + tp);
        if (behind > 0 && tp < 350 && n >= 3) return "roll";
        if (tp >= 200) return "bank";
    }
    if (n === 0) return "roll"; // hot dice
    const risk = FARKLE_RISK[n] !== undefined ? FARKLE_RISK[n] : 0.3;
    // higher ai = slightly more willing to bank smartly / protect lead
    const bankThreshold = Math.max(200, Math.round((risk * 900) * (0.85 + (1 - ai) * 0.3)));
    if (tp >= bankThreshold) return "bank";
    if (tp >= 200 && n <= 2) return "bank";
    // when far behind, take a bit more risk
    const deficit = st.totals[opp] - st.totals[me];
    if (deficit > 1500 && tp < 400 && n >= 3) return "roll";
    return "roll";
}

/* ================= mount ================= */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"farkle"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;

    const NAMES = online ? ["Player 1", "Player 2"] : ["You", "Rival"];
    const seatName = (s) => NAMES[s];
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const fmt = (n) => n.toLocaleString("en-US");
    const mySeat = () =>
        online ? (room.isHost ? (state ? state.hostSeat : 0) : state ? 1 - state.hostSeat : 1) : 0;

    /* UI overlay state: help outranks cheats, cheats outranks pause.
     * Panduan internal selalu tampil lebih dulu setiap kali masuk game. */
    let helpOpen = true;
    let cheatsOpen = false;
    let paused = false;

    /* ---------------- shell: shared HUD, board and overlays ---------------- */
    const ui = createGameShell(root, {
      prefix: "fk-game",
      dataKey: "fk",
      category: context.category || META.category,
      boardClass: "fk-board",
      hud: {
        keys: { bet: "pot", score: "score0" },
        hiddenChips: ["best", "turn"],
        values: { pot: "0", score0: "0" },
      },
      info: [
        { raw: '<span class="gui-chip" data-status>Ready</span>' },
        { raw: '<span class="gui-chip">LV <b data-hud="level">1</b></span>' },
        { raw: '<span class="gui-chip" data-hud="level-name">Warmup</span>' },
        { raw: '<span class="gui-chip">TARGET <b data-hud="target">10000</b></span>' },
        { raw: '<span class="gui-chip" data-hud="turns-wrap">TURNS <b data-hud="turns">-</b></span>' },
        { raw: '<span class="gui-chip" data-seat-chip="0"><span data-hud-name="0">You</span> <span class="gui-bar"><i data-hud="bar0"></i></span></span>' },
        { raw: '<span class="gui-chip" data-seat-chip="1"><span data-hud-name="1">Rival</span> <b data-hud="score1">0</b> <span class="gui-bar"><i data-hud="bar1"></i></span></span>' },
        { raw: '<span class="gui-chip" data-hud="streak0" hidden>F×0</span>' },
        { raw: '<span class="gui-chip" data-hud="streak1" hidden>F×0</span>' },
        { raw: '<span class="gui-chip" data-hud="lucky0" hidden>LUCKY You</span>' },
        { raw: '<span class="gui-chip" data-hud="lucky1" hidden>LUCKY Rival</span>' },
        { raw: '<span class="gui-chip">DICE <b data-hud="left">6</b></span>' },
      ],
      controls: [
        { label: "Roll 6 dice", variant: "gui-primary", attrs: ' data-act="roll" title="Space / Enter"' },
        { label: "Bank", attrs: ' data-act="bank" title="B"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const layout = mk("div", { class: "fk-layout" }, board);

          /* kartu skor ringkas di sisi board */
          const side = mk("aside", { class: "fk-side", "aria-label": "Scoring guide" }, layout);
          mk("div", { class: "fk-side-head", text: "SCORING" }, side);
          const list = mk("div", { class: "fk-combo-list" }, side);
          COMBOS.forEach((combo) => {
            const row = mk("div", { class: "fk-combo" }, list);
            const faces = mk("span", { class: "fk-combo-dice", "aria-hidden": "true" }, row);
            combo.faces.forEach((face) => appendMiniDie(mk, faces, face));
            mk("span", { class: "fk-combo-label", text: combo.label }, row);
            mk("b", { class: "fk-combo-pts", text: combo.pts }, row);
          });
          mk("div", { class: "fk-side-foot", text: "First to 10,000 · 3 farkles = −1,000" }, side);

          /* nampan dadu di tengah board */
          const main = mk("div", { class: "fk-main" }, layout);
          const tray = mk("div", { class: "fk-tray" }, main);
          mk("div", { class: "fk-dice", "data-dice": "" }, tray);
          mk("div", { class: "fk-note", "data-note": "" }, main);
        },
      },
      overlays: {
        over: {
          title: "Level Result",
          body: '<div class="fk-result" data-result><b data-result-text></b><span data-result-score></span><span data-result-level style="display:block;margin-top:6px;opacity:.8;font-size:12px"></span></div>',
          note: "R retry · N next (when clear)",
          primary: "Retry", primaryAction: "restart",
          secondary: "Next Level", secondaryAction: "next",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          note: "Press C to toggle this panel",
          cardActions: [
            { key: "cheat", value: "turn500", label: "+500 turn pot" },
            { key: "cheat", value: "score1000", label: "+1,000 score" },
            { key: "cheat", value: "lucky", label: "Lucky next roll (no farkle)" },
            { key: "cheat", value: "straight", label: "Serve a straight (1–6)" },
            { key: "cheat", value: "win", label: "Instant win" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'Click scoring dice, then <span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> to roll again, or <span class="gui-kbd">B</span> to bank.',
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">6</span> select the matching die.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause · <span class="gui-kbd">R</span> retry · <span class="gui-kbd">N</span> next level.',
            ] },
            { title: "Mobile", items: [
              "Tap dice to select them, then tap Roll again or Bank.",
              "Use the HUD icons for help, cheats, pause, restart and exit.",
            ] },
            { title: "Campaign & Rules", items: [
              "100 handcrafted campaign levels, then endless scenarios from level 101+.",
              "Each level sets a target score, starting scores, turn limit, and dice seed.",
              "Score with 1s (100), 5s (50), triples and above, straights (1,500) or three pairs (1,500).",
              "All six scoring dice roll again for free — hot dice.",
              "A farkle loses the turn pot; three in a row cost the level penalty.",
              "Reach the target before turns run out. First to target triggers one final turn for the opponent.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });;
    /* ---------------- refs ---------------- */
    const $ = (sel) => root.querySelector(sel);

    const statusEl = $("[data-status]");
    const diceBox = $("[data-dice]");
    const noteEl = $("[data-note]");
    const potEl = $("[data-hud='pot']");
    const leftEl = $("[data-hud='left']");
    const controlsEl = $(".gui-controls");
    const rollBtn = $('[data-act="roll"]');
    const bankBtn = $('[data-act="bank"]');
    const resultEl = $("[data-result]");
    const resultText = $("[data-result-text]");
    const resultScore = $("[data-result-score]");
    const resultLevel = $("[data-result-level]");
    const levelEl = $("[data-hud='level']");
    const levelNameEl = $("[data-hud='level-name']");
    const targetEl = $("[data-hud='target']");
    const turnsEl = $("[data-hud='turns']");
    const turnsWrapEl = $("[data-hud='turns-wrap']");
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheats"]'),
        help: $('[data-ov="help"]'),
    };
    const hud = {
        name: [0, 1].map((i) => $('[data-hud-name="' + i + '"]')),
        score: [0, 1].map((i) => $('[data-hud="score' + i + '"]')),
        bar: [0, 1].map((i) => $('[data-hud="bar' + i + '"]')),
        seat: [0, 1].map((i) => $('[data-seat-chip="' + i + '"]')),
        streak: [0, 1].map((i) => $('[data-hud="streak' + i + '"]')),
        lucky: [0, 1].map((i) => $('[data-hud="lucky' + i + '"]')),
    };
    const cheatsBtn = $("[data-cheats]");
    const show = (el) => el.removeAttribute("hidden");
    const hide = (el) => el.setAttribute("hidden", "");

    // Ensure a Next Level button exists in the game-over overlay (shell support may vary).
    (function ensureNextBtn(){
        const overOv = ov.over;
        if (!overOv) return;
        if (overOv.querySelector('[data-next]') || overOv.querySelector('[data-act="next"]')) return;
        const host = overOv.querySelector('.gui-ov-actions') || overOv.querySelector('.gui-card') || overOv;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gui-btn gui-primary';
        btn.setAttribute('data-next', '');
        btn.textContent = 'Next Level';
        host.appendChild(btn);
    })();

    /* ---------------- dice elements ---------------- */
    const dieEls = [];
    for (let i = 0; i < 6; i++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "fk-die ghost";
        b.dataset.die = String(i);
        b.setAttribute("aria-label", "Die " + (i + 1));
        b.innerHTML =
            '<svg viewBox="0 0 60 68" aria-hidden="true">' +
            '<rect class="fk-die-side" x="3" y="10" width="54" height="54" rx="12"></rect>' +
            '<rect class="fk-die-bg" x="3" y="2" width="54" height="54" rx="12"></rect>' +
            '<g class="fk-pips"></g></svg>';
        diceBox.appendChild(b);
        dieEls.push(b);
    }
    function setFace(el, v) {
        el.querySelector(".fk-pips").innerHTML = (PIP[v] || [])
            .map((p) => '<circle class="fk-pip" cx="' + p[0] + '" cy="' + p[1] + '" r="5"></circle>')
            .join("");
    }
    function paintFaces() {
        const n = state ? state.dice.length : 0;
        for (let i = 0; i < 6; i++) setFace(dieEls[i], i < n ? state.dice[i] : 0);
    }

    /* ---------------- pause-aware timers ---------------- */
    /* Wall-clock anchors shift on resume: flow, bot steps, FX and the dice
       roll animation never jump forward after help / cheats / pause. */
    const timers = new Set();
    let freezeAt = 0;
    function schedule(ms, fn) {
        const rec = { fn, due: (freezeAt || Date.now()) + ms, id: 0 };
        rec.arm = () => {
            if (rec.id) clearTimeout(rec.id);
            rec.id = setTimeout(() => {
                rec.id = 0;
                if (freezeAt) return;
                timers.delete(rec);
                if (!destroyed) fn();
            }, Math.max(0, rec.due - Date.now()));
        };
        timers.add(rec);
        if (!freezeAt) rec.arm();
        return rec;
    }
    function later(fn, ms) { return schedule(ms, fn); }
    function clearTimers() {
        timers.forEach((rec) => { if (rec.id) clearTimeout(rec.id); });
        timers.clear();
    }
    let flowTimer = null;
    function clearFlow() {
        if (flowTimer) {
            if (flowTimer.id) clearTimeout(flowTimer.id);
            timers.delete(flowTimer);
            flowTimer = null;
        }
    }

    /* ---------------- roll animation (cosmetic, keyed by rollSeq) ---------------- */
    let seenRoll = -1, animTimer = null, animInterval = null, animFrozen = false;
    function startRolling() {
        if (animInterval || !state || !state.dice.length) return;
        const els = dieEls.slice(0, state.dice.length);
        animInterval = setInterval(() => {
            els.forEach((el) => setFace(el, 1 + ((Math.random() * 6) | 0)));
        }, 85);
    }
    function stopAnim() {
        if (animInterval) { clearInterval(animInterval); animInterval = null; }
        if (animTimer) {
            if (animTimer.id) clearTimeout(animTimer.id);
            timers.delete(animTimer);
            animTimer = null;
        }
        animFrozen = false;
        dieEls.forEach((el) => el.classList.remove("rolling"));
    }
    function freezeTimers() {
        if (freezeAt) return;
        freezeAt = Date.now();
        timers.forEach((rec) => { if (rec.id) { clearTimeout(rec.id); rec.id = 0; } });
        if (animInterval) { clearInterval(animInterval); animInterval = null; animFrozen = true; }
    }
    function thawTimers() {
        if (!freezeAt) return;
        const shift = Date.now() - freezeAt;
        freezeAt = 0;
        timers.forEach((rec) => { rec.due += shift; rec.arm(); });
        if (animFrozen) { animFrozen = false; startRolling(); }
    }
    function syncFreeze() {
        if (paused || helpOpen || cheatsOpen) freezeTimers();
        else thawTimers();
    }
    function syncDice() {
        const n = state ? state.dice.length : 0;
        if (!state || n === 0) {
            seenRoll = state ? state.rollSeq : -1;
            stopAnim();
            paintFaces();
            return;
        }
        if (state.rollSeq !== seenRoll) {
            seenRoll = state.rollSeq;
            stopAnim();
            const els = dieEls.slice(0, n);
            els.forEach((el) => el.classList.add("rolling"));
            if (freezeAt) animFrozen = true;
            else startRolling();
            animTimer = later(() => { stopAnim(); paintFaces(); }, 460);
        } else {
            paintFaces();
        }
    }

    /* ---------------- campaign state ---------------- */
    let progress = loadProgress();
    saveProgress(progress);
    let levelNum = Math.max(1, progress.maxUnlocked || 1);
    let levelDef = getLevelDef(levelNum);
    let rng = makeRng((levelDef.seed ^ (levelNum * 97)) >>> 0);

    function freshState(hostSeat, def) {
        const d = def || levelDef || getLevelDef(1);
        return {
            phase: "roll",              // roll | select | farkle | banked | over
            turn: rng.next() < 0.5 ? 0 : 1, // random first player (seeded)
            totals: [d.startP || 0, d.startR || 0],
            turnPts: 0,
            dice: [],
            sel: [],
            rollSeq: 0,
            streak: [0, 0],             // consecutive farkles per seat
            lucky: [false, false],      // cheat: next roll cannot farkle
            targetBy: null,             // seat that reached target -> final round
            winner: null,
            hostSeat,                   // random seat mapping in multiplayer
            note: "",
            // campaign/level
            levelNum: d.id || 1,
            levelName: d.name || "Level",
            target: d.target || DEFAULT_TARGET,
            maxTurns: d.maxTurns || 0,
            turnsUsed: 0,
            farkleLimit: d.farkleLimit || DEFAULT_FARKLE_LIMIT,
            farklePenalty: d.farklePenalty || DEFAULT_FARKLE_PENALTY,
            ai: typeof d.ai === "number" ? d.ai : 0.5,
            seed: d.seed || 1,
            endless: !!d.endless,
            cleared: false,
            failReason: "",
        };
    }
    const selPts = () => (state ? selectionScore(state.dice, state.sel) : 0);
    const turnsLeft = () => (!state || !state.maxTurns) ? null : Math.max(0, state.maxTurns - state.turnsUsed);
    let botKeptFor = -1;

    /* ---------------- authoritative game logic ---------------- */
    function doRoll(seat, n, hot) {
        let d;
        if (state.lucky[seat]) {
            d = luckyRoll(n, rng);
            state.lucky[seat] = false;
        } else {
            d = rollDice(n, rng);
        }
        state.dice = d;
        state.sel = [];
        state.rollSeq += 1;
        if (hasAnyScore(d)) {
            state.phase = "select";
            state.note = hot ? "Hot dice! All six roll again." : seatName(seat) + ": select scoring dice.";
        } else {
            const lost = state.turnPts;
            state.turnPts = 0;
            state.streak[seat] += 1;
            let extra = "";
            const limit = state.farkleLimit || DEFAULT_FARKLE_LIMIT;
            const penalty = state.farklePenalty || DEFAULT_FARKLE_PENALTY;
            if (state.streak[seat] >= limit) {
                state.totals[seat] -= penalty;
                state.streak[seat] = 0;
                extra = " " + limit + " farkles in a row: -" + fmt(penalty) + ".";
            }
            state.phase = "farkle";
            state.note = seatName(seat) + " FARKLED - lost " + fmt(lost) + "." + extra;
        }
        publish();
    }

    function markProgressCleared() {
        if (online) return; // campaign progress is local
        const cleared = state.levelNum | 0;
        const next = cleared + 1;
        const unlockedNext = Math.max(progress.maxUnlocked || 1, Math.min(9999, next));
        if (unlockedNext !== progress.maxUnlocked || cleared > (progress.bestLevel || 0)) {
            progress = { ...progress, maxUnlocked: unlockedNext, bestLevel: Math.max(progress.bestLevel || 0, cleared) };
            saveProgress(progress);
        }
    }

    function finish(winner, reason) {
        if (winner === null || winner === undefined) {
            winner = state.totals[0] === state.totals[1] ? -1
                : state.totals[0] > state.totals[1] ? 0 : 1;
        }
        state.winner = winner;
        state.phase = "over";
        state.sel = [];
        state.failReason = reason || "";
        const me = mySeat();
        const cleared = winner === me;
        state.cleared = cleared;
        if (cleared) {
            markProgressCleared();
            state.note = "Level " + state.levelNum + " clear! " + seatName(winner) + " wins.";
        } else if (winner === -1) {
            state.note = reason ? ("Draw. " + reason) : "Draw!";
        } else {
            state.note = (reason ? (reason + " ") : "") + seatName(winner) + " wins.";
        }
    }

    function endTurn() {
        if (destroyed || !state || state.phase === "over") return;
        state.turnsUsed = (state.turnsUsed | 0) + 1;

        /* the final turn (opponent of the target-reacher) just ended */
        if (state.targetBy !== null && state.turn !== state.targetBy) {
            finish(null);
            publish();
            return;
        }

        // Turn limit reached: compare scores (player must beat rival; tie is not a clear).
        if (state.maxTurns > 0 && state.turnsUsed >= state.maxTurns) {
            const p = state.totals[0], r = state.totals[1];
            if (p === r) finish(-1, "Turn limit reached.");
            else finish(p > r ? 0 : 1, "Turn limit reached.");
            publish();
            return;
        }

        state.turn = 1 - state.turn;
        state.turnPts = 0;
        state.dice = [];
        state.sel = [];
        state.phase = "roll";
        botKeptFor = -1;
        const left = turnsLeft();
        const leftTxt = left == null ? "" : (" (" + left + " turns left)");
        state.note = state.targetBy !== null
            ? "Final turn: " + seatName(state.turn) + " must beat " + fmt(state.totals[state.targetBy]) + "." + leftTxt
            : seatName(state.turn) + " to roll." + leftTxt;
        publish();
    }

    function startLevel(n) {
        stopAnim();
        seenRoll = -1;
        botKeptFor = -1;
        const requested = Math.max(1, n == null ? (progress.maxUnlocked || 1) : (n | 0));
        if (!online) {
            levelNum = clamp(requested, 1, Math.max(progress.maxUnlocked || 1, 1));
            levelDef = getLevelDef(levelNum);
        } else {
            // Room mode: keep campaign definition for display/target, but don't gate by local progress.
            levelNum = Math.max(1, requested | 0);
            levelDef = getLevelDef(levelNum);
        }
        rng = makeRng(((levelDef.seed ^ ((levelNum * 97) >>> 0) ^ (Date.now() & 0xffff)) >>> 0));
        /* random seat mapping for multiplayer, random first turn everywhere */
        state = freshState(online ? (rng.next() < 0.5 ? 0 : 1) : 0, levelDef);
        const left = turnsLeft();
        const leftTxt = left == null ? "" : (" · " + left + " turns");
        state.note = "Level " + state.levelNum + ": " + state.levelName + ". Target " + fmt(state.target) + leftTxt + ". " + seatName(state.turn) + " rolls first.";
        publish();
    }

    function newGame() { startLevel(levelNum || progress.maxUnlocked || 1); }

    function applyAction(action, seat) {
        if (destroyed || !state || !action) return;
        const t = action.type;
        if (t === "restart") { startLevel(state.levelNum || levelNum); return; }
        if (t === "next") {
            const next = (state && state.cleared) ? ((state.levelNum | 0) + 1) : (state ? state.levelNum : levelNum);
            startLevel(next);
            return;
        }
        if (state.phase === "over") return;

        if (t === "toggle") {
            if (seat !== state.turn || state.phase !== "select") return;
            const i = action.index | 0;
            if (i < 0 || i >= state.dice.length) return;
            const at = state.sel.indexOf(i);
            if (at >= 0) {
                state.sel.splice(at, 1);
            } else {
                const trial = state.sel.concat(i);
                if (selectionScore(state.dice, trial) <= 0) return;
                state.sel = trial;
            }
            publish();
            return;
        }

        if (t === "roll") {
            if (seat !== state.turn) return;
            if (state.phase === "roll") { doRoll(seat, 6, false); return; }
            if (state.phase === "select") {
                if (!state.sel.length) return;
                const pts = selectionScore(state.dice, state.sel);
                if (pts <= 0) return;
                state.turnPts += pts;
                const rem = state.dice.filter((v, i) => state.sel.indexOf(i) < 0).length;
                doRoll(seat, rem || 6, rem === 0);
            }
            return;
        }

        if (t === "bank") {
            if (seat !== state.turn || state.phase !== "select" || !state.sel.length) return;
            const pts = selectionScore(state.dice, state.sel);
            if (pts <= 0) return;
            const banked = state.turnPts + pts;
            state.totals[seat] += banked;
            state.turnPts = 0;
            state.sel = [];
            state.streak[seat] = 0;
            const target = state.target || DEFAULT_TARGET;
            if (state.targetBy === null && state.totals[seat] >= target) state.targetBy = seat;
            state.phase = "banked";
            state.note = seatName(seat) + " banked " + fmt(banked) + ".";
            publish();
            return;
        }

        if (t === "cheat") {
            const k = action.kind;
            const myTurn = seat === state.turn;
            const usable = state.phase === "roll" || state.phase === "select";
            if (k === "turn500" && myTurn && usable) {
                state.turnPts += 500;
                state.note = seatName(seat) + ": +500 turn pot.";
            } else if (k === "score1000") {
                state.totals[seat] += 1000;
                state.note = seatName(seat) + ": +1,000 score.";
            } else if (k === "lucky") {
                state.lucky[seat] = true;
                state.note = seatName(seat) + " armed lucky dice.";
            } else if (k === "straight" && myTurn && usable) {
                state.dice = [1, 2, 3, 4, 5, 6];
                state.sel = [];
                state.rollSeq += 1;
                state.phase = "select";
                state.note = seatName(seat) + " served a straight.";
            } else if (k === "win") {
                const target = state.target || DEFAULT_TARGET;
                state.totals[seat] = Math.max(target, state.totals[1 - seat] + 1);
                finish(seat);
            } else {
                return;
            }
            publish();
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, mySeat());
    }

    /* ---------------- host-side flow (transitions + bot) ---------------- */
    function botKeep() {
        if (!state || state.turn !== 1 || state.phase !== "select") return;
        const keep = aiKeepDice(state.dice);
        const pts = selectionScore(state.dice, keep);
        state.sel = keep;
        botKeptFor = state.rollSeq;
        state.note = "Rival keeps " + keep.length + " dice (+" + fmt(pts) + ").";
        publish();
    }
    function botMove() {
        if (!state || state.turn !== 1 || state.phase !== "select") return;
        applyAction({ type: botPlan(state) }, 1);
    }
    function scheduleFlow() {
        clearFlow();
        if (destroyed || !state || state.phase === "over") return;
        if (online && !room.isHost) return;
        if (state.phase === "farkle") { flowTimer = later(endTurn, 1400); return; }
        if (state.phase === "banked") { flowTimer = later(endTurn, 1000); return; }
        if (!online && state.turn === 1) {
            if (state.phase === "roll") flowTimer = later(() => applyAction({ type: "roll" }, 1), 800);
            else if (state.phase === "select") {
                flowTimer = botKeptFor !== state.rollSeq ? later(botKeep, 850) : later(botMove, 700);
            }
        }
    }

    function publish() {
        render();
        if (online) {
            if (room.isHost) room.publishState(state).catch(console.warn);
        }
        scheduleFlow();
    }

    /* ---------------- render ---------------- */
    function render() {
        const me = mySeat();
        const over = Boolean(state && state.phase === "over");
        const myTurn = Boolean(state && !over && state.turn === me);
        const phase = state ? state.phase : "";

        /* status (in the HUD) */
        if (!state) statusEl.textContent = "Waiting for host…";
        else if (over) statusEl.textContent = state.winner === -1 ? "Draw" : state.winner === me ? "You win!" : seatName(state.winner) + " wins";
        else statusEl.textContent = myTurn ? "Your turn" : seatName(state.turn) + "'s turn";

        /* HUD scoreboard */
        for (let i = 0; i < 2; i++) {
            const total = state ? state.totals[i] : 0;
            hud.name[i].textContent = i === me ? "You" : seatName(i);
            hud.score[i].textContent = fmt(total);
            hud.bar[i].style.width = Math.max(0, Math.min(100, (total / TARGET) * 100)) + "%";
            hud.seat[i].classList.toggle("active", Boolean(state && !over && state.turn === i));
            const f = state && state.streak[i] > 0 ? "F×" + state.streak[i] : "";
            hud.streak[i].textContent = f;
            if (f) show(hud.streak[i]); else hide(hud.streak[i]);
            if (state && state.lucky[i]) show(hud.lucky[i]); else hide(hud.lucky[i]);
        }

        /* pot + dice left */
        potEl.textContent = fmt(state ? state.turnPts + selPts() : 0);
        leftEl.textContent = (state && state.dice.length ? state.dice.length : 6) + " dice";
        noteEl.textContent = state ? state.note : "";

        /* level HUD */
        if (levelEl) levelEl.textContent = state ? (state.endless ? ("E" + (state.levelNum - CAMPAIGN_LEVELS)) : String(state.levelNum)) : String(levelNum);
        if (levelNameEl) levelNameEl.textContent = state ? state.levelName : (levelDef ? levelDef.name : "");
        if (targetEl) targetEl.textContent = fmt(state ? (state.target || DEFAULT_TARGET) : (levelDef ? levelDef.target : DEFAULT_TARGET));
        if (turnsEl) {
            const tl = turnsLeft();
            turnsEl.textContent = tl == null ? "∞" : String(tl);
        }
        if (turnsWrapEl) turnsWrapEl.style.opacity = (state && state.maxTurns > 0 && turnsLeft() != null && turnsLeft() <= 6) ? "1" : "";

        /* dice layout */
        const n = state ? state.dice.length : 0;
        for (let i = 0; i < 6; i++) {
            const el = dieEls[i];
            const ghost = n === 0;
            el.classList.toggle("off", !ghost && i >= n);
            el.classList.toggle("ghost", ghost);
            el.classList.toggle("sel", Boolean(state && phase === "select" && state.sel.indexOf(i) >= 0));
            el.classList.toggle("dead", phase === "farkle");
            el.classList.toggle("spent", phase === "banked");
            el.classList.toggle("locked", !(myTurn && phase === "select") || ghost);
        }
        syncDice();

        /* actions */
        controlsEl.hidden = over;
        if (!state || !myTurn) {
            rollBtn.disabled = true;
            bankBtn.disabled = true;
        } else if (phase === "roll") {
            rollBtn.disabled = false;
            bankBtn.disabled = true;
        } else if (phase === "select") {
            rollBtn.disabled = state.sel.length === 0;
            bankBtn.disabled = state.sel.length === 0;
        } else {
            rollBtn.disabled = true;
            bankBtn.disabled = true;
        }
        const setControlLabel = (btn, text) => {
            const label = btn && btn.querySelector(".gui-btn-label");
            if (label) label.textContent = text;
        };
        if (state && phase === "select") {
            const rem = state.dice.length - state.sel.length;
            setControlLabel(rollBtn, rem === 0 ? "Hot dice · Roll 6" : "Roll " + rem + (rem === 1 ? " die" : " dice"));
            setControlLabel(bankBtn, "Bank " + fmt(state.turnPts + selPts()));
        } else {
            setControlLabel(rollBtn, "Roll 6 dice");
            setControlLabel(bankBtn, "Bank");
        }

        /* result overlay */
        if (over) {
            show(resultEl);
            const cleared = !!state.cleared;
            resultEl.className = "gui-body fk-result " + (state.winner === -1 ? "draw" : cleared ? "win" : "lose");
            resultText.textContent = cleared
                ? ("Level " + state.levelNum + " Clear!")
                : (state.winner === -1 ? "Draw!" : (seatName(state.winner) + " wins"));
            resultScore.textContent = NAMES[0] + " " + fmt(state.totals[0]) + " — " + NAMES[1] + " " + fmt(state.totals[1]) + " (target " + fmt(state.target || DEFAULT_TARGET) + ")";
            if (resultLevel) {
                const next = (state.levelNum | 0) + 1;
                const nextDef = getLevelDef(next);
                resultLevel.textContent = cleared
                    ? ("Next: Level " + next + " — " + nextDef.name)
                    : (state.failReason ? state.failReason : "Try this level again.");
            }
            const nextBtn = root.querySelector('[data-next], [data-act="next"]');
            if (nextBtn) nextBtn.style.display = cleared ? "" : "none";
        } else {
            hide(resultEl);
            const nextBtn = root.querySelector('[data-next], [data-act="next"]');
            if (nextBtn) nextBtn.style.display = "none";
        }

        /* cheat availability */
        const usable = Boolean(state && !over && myTurn && (phase === "roll" || phase === "select"));
        const alive = Boolean(state && !over);
        root.querySelector('[data-cheat="turn500"]').disabled = !usable;
        root.querySelector('[data-cheat="straight"]').disabled = !usable;
        root.querySelector('[data-cheat="score1000"]').disabled = !alive;
        root.querySelector('[data-cheat="lucky"]').disabled = !alive;
        root.querySelector('[data-cheat="win"]').disabled = !alive;

        /* overlay priority: help > cheats > pause > result */
        ov.help.hidden = !helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || helpOpen || cheatsOpen;
        ov.over.hidden = !over || helpOpen || cheatsOpen || paused;

        /* ui.setButton uses outerHTML so the SVG is parsed as an element,
           not injected as raw text (Element.replaceWith(string) is a Text node). */
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        cheatsBtn.classList.toggle("on", Boolean(state && (state.lucky[0] || state.lucky[1])));
    }

    /* ---------------- overlay controls ---------------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        syncFreeze();
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        syncFreeze();
        render();
    }
    function restartGame() {
        paused = false; helpOpen = false; cheatsOpen = false;
        syncFreeze();
        submitAction({ type: "restart" });
    }

    /* ---------------- input (mouse / touch / keyboard) ---------------- */
    function flashNope(el) {
        el.classList.remove("nope");
        void el.offsetWidth;
        el.classList.add("nope");
        later(() => el.classList.remove("nope"), 380);
    }
    function toggleDie(i) {
        if (!state || state.phase !== "select" || state.turn !== mySeat()) return;
        if (i < 0 || i >= state.dice.length) return;
        if (state.sel.indexOf(i) >= 0) { submitAction({ type: "toggle", index: i }); return; }
        const trial = state.sel.concat(i);
        if (selectionScore(state.dice, trial) <= 0) { flashNope(dieEls[i]); return; }
        submitAction({ type: "toggle", index: i });
    }
    function tryRoll() {
        if (!state || state.turn !== mySeat()) return;
        if (state.phase === "roll" || (state.phase === "select" && state.sel.length))
            submitAction({ type: "roll" });
    }
    function tryBank() {
        if (!state || state.turn !== mySeat() || state.phase !== "select" || !state.sel.length) return;
        submitAction({ type: "bank" });
    }

    function handleClick(event) {
        if (destroyed) return;
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        if (t.closest("[data-next]") || t.closest('[data-act="next"]')) { submitAction({ type: "next" }); return; }
        const b = t.closest("button");
        if (!b || !root.contains(b) || b.disabled) return;
        if (b.dataset.cheat) {
            if (cheatsOpen && !helpOpen && !paused) submitAction({ type: "cheat", kind: b.dataset.cheat });
            return;
        }
        if (paused || helpOpen || cheatsOpen) return;
        if (b.dataset.act === "roll") { tryRoll(); return; }
        if (b.dataset.act === "bank") { tryBank(); return; }
        if (b.dataset.die !== undefined) toggleDie(+b.dataset.die);
    }

    function onKey(e) {
        if (destroyed || !root.isConnected) return;
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable)) return;
        const code = e.code;

        /* UI priority: help → cheats → pause/Escape → restart → game actions */
        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault(); return;
        }
        if (code === "KeyR") { restartGame(); e.preventDefault(); return; }
        if (code === "KeyN") { if (state && state.cleared) submitAction({ type: "next" }); e.preventDefault(); return; }
        if (helpOpen || cheatsOpen) return;
        if (paused) {
            if (code === "Space" || code === "Enter") { togglePause(false); e.preventDefault(); }
            return;
        }
        if (code === "Space" || code === "Enter") { e.preventDefault(); tryRoll(); }
        else if (code === "KeyB") tryBank();
        else if (code === "KeyN") restartGame();
        else if (/^Digit[1-6]$/.test(code)) toggleDie(+code.slice(5) - 1);
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    /* ---------------- mode wiring ---------------- */
    const unsubs = [];
    const keepUnsub = (u) => { if (typeof u === "function") unsubs.push(u); };

    syncFreeze(); // first-run help must freeze the flow before any timer is armed
    if (online) {
        keepUnsub(room.onRoom((nextRoom) => {
            if (destroyed) return;
            roomData = nextRoom;
            render();
        }));
        if (room.isHost) {
            newGame(); // host writes canonical state
            keepUnsub(room.onAction((action) => {
                if (!destroyed && state) applyAction(action, 1 - state.hostSeat);
            }));
        } else {
            keepUnsub(room.onState((nextState) => {
                if (destroyed || !nextState) return;
                state = nextState;
                render();
            }));
            render();
        }
    } else {
        newGame(); // local AI mode, no room needed
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"farkle"));
            destroyed = true;
            stopAnim();
            clearTimers();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            unsubs.forEach((u) => { try { u(); } catch (_) { /* noop */ } });
        },
    };
}
